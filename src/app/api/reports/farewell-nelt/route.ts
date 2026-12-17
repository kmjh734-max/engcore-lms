import { NextResponse } from "next/server";
import { getCurrentProfile } from "@/lib/auth/get-profile";
import { summarizeNeltDraft } from "@/lib/reports/farewell-message";
import { resolveNeltUrl } from "@/lib/nelt/url/adapters";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * 마무리 안내용 NELT 결과 링크 읽기 — 관리자만.
 * 결과 화면 HTML을 코드로 읽을 뿐 저장하지 않는다(모델 호출 없음).
 */
export async function POST(request: Request) {
  const profile = await getCurrentProfile();
  if (!profile || profile.role !== "admin") {
    return NextResponse.json({ ok: false, message: "권한이 없습니다." }, { status: 403 });
  }
  let body: { url?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, message: "요청이 올바르지 않습니다." }, { status: 400 });
  }
  const url = body.url?.trim();
  if (!url) {
    return NextResponse.json({ ok: false, message: "링크를 넣어 주세요." }, { status: 400 });
  }
  const r = await resolveNeltUrl(url);
  if (!r.ok) {
    return NextResponse.json({ ok: false, message: r.message }, { status: 422 });
  }
  return NextResponse.json({
    ok: true,
    studentName: r.draft.studentName,
    summary: summarizeNeltDraft(r.draft),
  });
}
