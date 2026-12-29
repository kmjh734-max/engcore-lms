import { getSignupStaff } from "@/lib/special-signup/access";
import { planPrintHtml } from "@/lib/special-signup/plan-print";
import { loadPlans } from "@/lib/special-signup/plan-server";

export const dynamic = "force-dynamic";

/** 특강 전용 학습일정표 인쇄: ?p=winter|word&id=신청(빼면 신청한 학생 모두) */
export async function GET(request: Request) {
  const staff = await getSignupStaff();
  if (!staff) return new Response("권한이 없습니다.", { status: 403 });
  const q = new URL(request.url).searchParams;
  const program = q.get("p") === "word" ? "word" : "winter";
  const plans = await loadPlans(staff.academyId, program, q.getAll("id").slice(0, 200));
  return new Response(planPrintHtml(plans), { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}
