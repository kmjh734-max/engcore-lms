import { NextResponse } from "next/server";
import { PDFDocument } from "pdf-lib";
import { getCurrentProfile } from "@/lib/auth/get-profile";
import { createAdminClient } from "@/lib/supabase/admin";
import { isStudyPlanEnabled } from "@/lib/study-plan/access";
import { MATERIALS_BUCKET } from "@/lib/textbooks/materials";
import { loadNameFont, stampMaterialPages } from "@/lib/textbooks/stamp-name";
import answerStarts from "@/lib/textbooks/answer-starts.json";

/** 자료 파일 → 정답이 시작하는 쪽(0부터) — scripts/curriculum-2027/_find-answer-starts.mts 가 적는다 */
const ANSWER_STARTS = answerStarts as Record<string, number>;

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * 교재 단원 자료 PDF 묶어 받기: ?ids=a,b,c&copies=1&name=…&student=…
 * student 가 있으면 쪽마다 「이름」 칸(없으면 첫 쪽 오른쪽 위)에 학생 이름을 찍는다(선생님 2026-12-14).
 * 고른 차례대로 한 파일로 붙인다. 선생님·관리자만(교재 원본이라 학생에게 열지 않음).
 */
export async function GET(req: Request) {
  const profile = await getCurrentProfile();
  if (!profile?.academy_id || !["admin", "teacher"].includes(profile.role)) return new NextResponse("not found", { status: 404 });
  if (!(await isStudyPlanEnabled(profile.academy_id))) return new NextResponse("not found", { status: 404 });

  const q = new URL(req.url).searchParams;
  const ids = (q.get("ids") ?? "").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 120);
  // 학습지 뒤에 붙일 정답(answers=…) — 한 번만, 홀수 쪽부터(선생님 2026-12-17 「정답지를 따로 누르지 않아도」)
  const answerIds = [...new Set((q.get("answers") ?? "").split(",").map((s) => s.trim()).filter(Boolean))].slice(0, 120);
  const copies = Math.min(40, Math.max(1, Number(q.get("copies")) || 1));
  // only=answers: 정답만 — 따로 된 정답 파일은 통째로, 정답이 붙은 학습지(천일문)는 정답 쪽만 떼어(선생님 2026-12-17)
  const answersOnly = q.get("only") === "answers";
  if (ids.length === 0) return new NextResponse("no ids", { status: 400 });

  const admin = createAdminClient();
  const { data: rows } = await admin.from("textbook_materials").select("id, textbook_id, storage_path, source_path, label, is_answer").in("id", [...new Set([...ids, ...answerIds])]);
  const bookIds = [...new Set((rows ?? []).map((r) => String(r.textbook_id)))];
  const { data: books } = bookIds.length ? await admin.from("textbooks").select("id, academy_id").in("id", bookIds) : { data: [] };
  const own = new Set((books ?? []).filter((b) => b.academy_id === profile.academy_id).map((b) => String(b.id)));
  const byId = new Map((rows ?? []).filter((r) => own.has(String(r.textbook_id))).map((r) => [String(r.id), r]));
  const ordered = ids.map((id) => byId.get(id)).filter((r): r is NonNullable<typeof r> => Boolean(r));
  if (ordered.length === 0) return new NextResponse("not found", { status: 404 });
  const answersAfter = answerIds.map((id) => byId.get(id)).filter((r): r is NonNullable<typeof r> => Boolean(r));

  // 같은 파일을 두 번 받지 않게 먼저 모두 받아 둔다
  const files = await Promise.all(
    [...new Set([...ordered, ...answersAfter].map((r) => String(r.storage_path)))].map(async (p) => {
      const { data, error } = await admin.storage.from(MATERIALS_BUCKET).download(p);
      if (error || !data) throw new Error(`${p}: ${error?.message ?? "없음"}`);
      return [p, await PDFDocument.load(new Uint8Array(await data.arrayBuffer()), { ignoreEncryption: true })] as const;
    }),
  ).catch((e: unknown) => e as Error);
  if (files instanceof Error) {
    console.error("[textbook-materials] download failed", files.message);
    return new NextResponse("자료 파일을 읽지 못했어요.", { status: 502 });
  }
  const docs = new Map(files);

  const out = await PDFDocument.create();
  const student = (q.get("student") ?? "").trim().slice(0, 20);
  const font = student
    ? await loadNameFont(new URL(req.url).origin).catch((e: unknown) => {
        console.error("[textbook-materials] name font failed", e);
        return null;
      })
    : null;
  // 자료마다 홀수 쪽(새 종이 앞면)에서 시작 — 앞 자료가 홀수 쪽으로 끝나면 빈 쪽을 하나 넣는다. 양면으로 뽑아도 자료끼리 안 붙게(선생님 2026-12-23)
  const startOnOddPage = () => {
    const n = out.getPageCount();
    if (n % 2 === 0) return;
    const { width, height } = out.getPage(n - 1).getSize();
    out.addPage([width, height]);
  };
  if (answersOnly) {
    for (const r of ordered) {
      const src = docs.get(String(r.storage_path))!;
      const at = r.is_answer ? 0 : ANSWER_STARTS[String(r.source_path ?? "")];
      if (at === undefined) continue;
      const idx = src.getPageIndices().filter((i) => i >= at);
      startOnOddPage();
      (await out.copyPages(src, idx)).forEach((p) => out.addPage(p));
    }
    if (out.getPageCount() === 0) return new NextResponse("정답이 없어요.", { status: 404 });
  }
  for (let c = 0; c < (answersOnly ? 0 : copies); c++) {
    for (const r of ordered) {
      const src = docs.get(String(r.storage_path))!;
      const pages = await out.copyPages(src, src.getPageIndices());
      // 한 파일 안에 정답이 붙은 자료(천일문)는 정답을 홀수 쪽에서 시작 — 양면으로 뽑아도 정답만 떼어 낼 수 있게(선생님 2026-12-16)
      const ansAt = ANSWER_STARTS[String(r.source_path ?? "")];
      startOnOddPage();
      pages.forEach((p, i) => {
        if (i === ansAt) startOnOddPage();
        out.addPage(p);
      });
      if (font && !r.is_answer) stampMaterialPages(pages, String(r.source_path ?? ""), student, font);
    }
  }
  for (const r of answersAfter) {
    const src = docs.get(String(r.storage_path))!;
    startOnOddPage();
    (await out.copyPages(src, src.getPageIndices())).forEach((p) => out.addPage(p));
  }
  const bytes = await out.save();
  const name = (q.get("name") || ordered.map((r) => r.label).join("+")).slice(0, 80);
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `inline; filename*=UTF-8''${encodeURIComponent(`${name}.pdf`)}`,
      "cache-control": "private, no-store",
    },
  });
}
