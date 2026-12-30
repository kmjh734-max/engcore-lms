import Link from "next/link";
import { notFound } from "next/navigation";
import { SpecialDaySheet } from "@/components/special-signup/SpecialDaySheet";
import { SpecialPlanEditor } from "@/components/special-signup/SpecialPlanEditor";
import { PageHeader } from "@/components/ui/PageHeader";
import { getSignupStaff } from "@/lib/special-signup/access";
import { PLAN_NAMES, type PlanProgram } from "@/lib/special-signup/plan";
import { loadPlans } from "@/lib/special-signup/plan-server";
import { listStudents } from "@/lib/special-signup/server";
import { koreaToday } from "@/lib/special-signup/word-plan";

export const dynamic = "force-dynamic";

const PROGRAMS: PlanProgram[] = ["word", "winter"];
const pill = (on: boolean) => `inline-flex h-9 items-center rounded-lg border px-3 text-sm font-semibold ${on ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`;

/** 특강 일정표: 날짜마다 통과를 체크하거나, 학생 한 명의 전체 일정을 본다(선생님 2026-12-30) */
export default async function SpecialPlansPage({ searchParams }: { searchParams: Promise<{ p?: string; id?: string; date?: string }> }) {
  const [staff, sp] = await Promise.all([getSignupStaff(), searchParams]);
  if (!staff) notFound();
  const program: PlanProgram = sp.p === "winter" ? "winter" : "word";
  const [plans, students] = await Promise.all([loadPlans(staff.academyId, program), listStudents(staff.academyId)]);
  const one = plans.find((p) => p.signupId === sp.id) ?? null;
  const days = plans[0]?.days ?? [];
  // 고른 날이 없으면 오늘이나 다음 수업 날, 특강이 끝났으면 마지막 날
  const today = koreaToday();
  const day = days.find((d) => d.date === sp.date) ?? days.find((d) => d.date >= today) ?? days.at(-1);
  return (
    <div className="space-y-4">
      <PageHeader title="특강 일정표" description="날짜별로 통과를 체크하고, 학생마다 일정표를 인쇄합니다. 신청이 들어오면 저절로 만들어집니다." />
      <div className="flex flex-wrap items-center gap-2">
        {PROGRAMS.map((k) => (
          <Link key={k} href={`/admin/special-plans?p=${k}`} className={pill(program === k)}>{PLAN_NAMES[k]}</Link>
        ))}
        {plans.length > 0 && (
          <a href={`/api/study-plans/special?p=${program}`} target="_blank" rel="noreferrer" className={`${pill(false)} ml-auto`}>전체 인쇄 ({plans.length}명)</a>
        )}
      </div>
      {!plans.length || !day ? (
        <p className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center text-sm text-slate-500">아직 {PLAN_NAMES[program]}을 신청한 학생이 없습니다.</p>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            <Link href={`/admin/special-plans?p=${program}`} className={pill(!one)}>날짜별 체크</Link>
            {plans.map((p) => (
              <Link key={p.signupId} href={`/admin/special-plans?p=${program}&id=${p.signupId}`} className={pill(one?.signupId === p.signupId)}>{p.name}</Link>
            ))}
          </div>
          {one ? (
            <section className="space-y-2">
              <h2 className="text-lg font-bold text-slate-900">{one.name} <span className="text-sm font-normal text-slate-500">{[one.grade, one.book].filter(Boolean).join(" · ")}</span></h2>
              <SpecialPlanEditor key={one.signupId} plan={one} students={students} />
            </section>
          ) : (
            <SpecialDaySheet key={`${program}-${day.date}`} program={program} plans={plans} date={day.date} />
          )}
        </>
      )}
    </div>
  );
}
