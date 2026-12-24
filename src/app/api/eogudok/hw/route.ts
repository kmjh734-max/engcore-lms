import { NextResponse } from "next/server";
import { getCurrentProfile } from "@/lib/auth/get-profile";
import { isEogudokOpen, loadEgHw, loadEgMeta, parseGrade } from "@/lib/eogudok/data";
import { egHwHtml } from "@/lib/eogudok/hw-sheet";
import { EG_HW_PARTS, type EgHwCounts } from "@/lib/eogudok/hw-parts";

/** 어구독 파트별 숙제: ?g=1&w=1&round=1&gl=0(단어 풀이 끔)&voca=30&grammar=25&pattern=0&reading=6&writing=10&translation=12 */
export async function GET(req: Request) {
  const profile = await getCurrentProfile();
  if (!profile?.academy_id || !["admin", "teacher", "super_admin"].includes(profile.role)) return new NextResponse("not found", { status: 404 });
  if (!(await isEogudokOpen(profile.academy_id))) return new NextResponse("not found", { status: 404 });
  const q = new URL(req.url).searchParams;
  const g = parseGrade(q.get("g"));
  const w = Number(q.get("w"));
  if (!g || !(w >= 1 && w <= 12)) return new NextResponse("bad params", { status: 400 });
  const hw = await loadEgHw(g, w);
  if (!hw) return new NextResponse("이 주 숙제는 아직 준비 중입니다.", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
  const counts = Object.fromEntries(
    EG_HW_PARTS.map((p) => [p, Math.max(0, Math.min(hw[p]?.length ?? 0, Number(q.get(p) ?? 0) || 0))]),
  ) as EgHwCounts;
  const round = q.get("round") === "2" ? 2 : 1;
  const name = (q.get("name") ?? "").trim().slice(0, 30);
  const meta = await loadEgMeta(g);
  return new NextResponse(egHwHtml(g, meta.weeks[w - 1], hw, counts, round, name, q.get("gl") !== "0"), {
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "private, no-store" },
  });
}
