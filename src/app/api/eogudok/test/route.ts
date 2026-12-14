import { NextResponse } from "next/server";
import { getCurrentProfile } from "@/lib/auth/get-profile";
import { isEogudokOpen, loadEgMeta, loadEgTest, parseGrade } from "@/lib/eogudok/data";
import { egTestHtml, parsePick } from "@/lib/eogudok/test-sheet";

/** 조교 1:1 주간 테스트 시안: ?g=1&w=3&form=A&en=10&ko=10&gram=10&pass=85 */
export async function GET(req: Request) {
  const profile = await getCurrentProfile();
  if (!profile?.academy_id || !["admin", "teacher", "super_admin"].includes(profile.role)) return new NextResponse("not found", { status: 404 });
  if (!(await isEogudokOpen(profile.academy_id))) return new NextResponse("not found", { status: 404 });
  const q = new URL(req.url).searchParams;
  const g = parseGrade(q.get("g"));
  const w = Number(q.get("w"));
  if (!g || !(w >= 1 && w <= 12)) return new NextResponse("bad params", { status: 400 });
  const num = (k: string, d: number, max: number) => Math.max(0, Math.min(max, Number(q.get(k) ?? d) || 0));
  const form = (["A", "B", "C"].includes(q.get("form") ?? "") ? q.get("form") : "A") as "A" | "B" | "C";
  const meta = await loadEgMeta(g);
  const html = egTestHtml(g, meta.weeks[w - 1], await loadEgTest(g, w), {
    form,
    en2ko: num("en", 15, 30),
    ko2en: num("ko", 15, 30),
    gram: num("gram", 15, 30),
    arr: num("arr", 6, 15),
    tr: num("tr", 6, 15),
    pick: parsePick(q.get("pick")),
    passPct: num("pass", 85, 100) || 85,
  });
  // 학습일정표에서 열면 학생 이름을 이름 칸에 미리 넣는다(선생님 2026-12-14)
  const student = (q.get("name") ?? "").trim().slice(0, 30).replace(/[<>&"]/g, "");
  const filled = student ? html.replace('<td class="k">이름</td><td></td>', `<td class="k">이름</td><td style="font-weight:900;font-size:17pt;line-height:1.1">${student}</td>`) : html;
  return new NextResponse(filled, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "private, no-store" } });
}
