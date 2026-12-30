import Link from "next/link";
import { getKoreaYearMonth, getTodayIsoKorea } from "@/lib/date/korea-today";
import { listTextbooks } from "@/lib/textbooks";
import { bookProgressOf } from "@/lib/study-plan/book-progress";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/PageHeader";
import { StudentSpecialPlan } from "@/components/special-signup/StudentSpecialPlan";
import { loadStudentPlans } from "@/lib/special-signup/plan-server";
import { getCurrentProfile } from "@/lib/auth/get-profile";
import { createAdminClient } from "@/lib/supabase/admin";
import { ensureContinuedPlanQuietly } from "@/lib/study-plan/continue-month";
import { HOMEWORK_CHECK_LABELS, listStudyPlans, loadStudyPlan, type HomeworkCheck } from "@/lib/study-plan";
import { weeksInMonth } from "@/lib/study-plan/weekday-dates";
import { isStudyPlanEnabled } from "@/lib/study-plan/access";
import { loadPlanFacts, monthEnd, type PlanDoneState } from "@/lib/study-plan/plan-done";
import { matchPlanEntry, planSlotsOf, sortPlanAreas, type PlanMatch } from "@/lib/study-plan/plan-match";

/** 「실제」 줄 색 — 선생님 편집 화면과 같은 뜻 */
const ACTUAL_TONE: Record<PlanDoneState, string> = {
  done: "text-emerald-700",
  partial: "text-amber-700",
  missing: "text-rose-600",
  upcoming: "text-slate-400",
  none: "text-slate-400",
};

/** 듣기·단어 칸 아래 「실제: …」 — 학생도 계획과 실제 한 것을 나란히 본다(선생님 2026-12-02) */
function ActualText({ cell }: { cell: PlanMatch | null }) {
  if (!cell) return null;
  const state = cell.state;
  // 아직 기한 전이고 손도 안 댄 칸은 비워 둔다 — 「안 함」이 미리 보이면 학생이 헷갈린다
  if (state === "none" || (state === "upcoming" && cell.doneCount === 0)) return null;
  return (
    <p className={`mt-1 text-xs ${ACTUAL_TONE[state]}`}>
      <span className="font-semibold">실제</span> {cell.text}
    </p>
  );
}

interface PageProps {
  searchParams: Promise<{ year?: string; month?: string; special?: string }>;
}

/** 선생님이 찍어 둔 숙제 확인 — 아직 안 찍은 회차는 아무것도 안 보인다 */
function CheckMark({ check }: { check: HomeworkCheck }) {
  if (!check) return null;
  const tone: Record<Exclude<HomeworkCheck, "">, string> = {
    none: "border-rose-200 bg-rose-50 text-rose-700",
    weak: "border-amber-200 bg-amber-50 text-amber-700",
    done: "border-emerald-200 bg-emerald-50 text-emerald-700",
  };
  return (
    <span className={`mt-1 inline-block rounded-full border px-2 py-0.5 text-[11px] font-semibold ${tone[check]}`}>
      {HOMEWORK_CHECK_LABELS[check]}
    </span>
  );
}

/** 그 달이 걸치는 주 + 일정표에 실제로 적힌 주. 둘을 합쳐 빠짐없이 보여 준다. */
function weeksOf(year: number, month: number, rowWeeks: number[]): number[] {
  return [...new Set([...weeksInMonth(year, month), ...rowWeeks])].sort((a, b) => a - b);
}

/** 학생이 보는 내 학습일정표 */
export default async function StudentPlanPage({ searchParams }: PageProps) {
  const [profile, sp] = await Promise.all([getCurrentProfile(), searchParams]);
  if (!(await isStudyPlanEnabled(profile?.academy_id))) notFound();
  const admin = createAdminClient();
  // 서버는 UTC라 매달 1일 0~9시에 지난달이 보였다 — 한국 날짜로
  const now = getKoreaYearMonth();
  const year = Number(sp.year) || now.year;
  const month = Number(sp.month) || now.month;

  if (profile?.academy_id) await ensureContinuedPlanQuietly(admin, { academyId: profile.academy_id, studentId: profile.id, year, month });
  const [plan, months, specials] = await Promise.all([
    loadStudyPlan(admin, profile!.id, year, month),
    listStudyPlans(admin, profile!.id),
    // 특강 일정표를 못 읽어도 이번 달 일정표는 보여 준다
    loadStudentPlans(profile!.id).catch((e) => {
      console.error("[special-plan]", e instanceof Error ? e.message : e);
      return [];
    }),
  ]);
  const special = specials.find((s) => s.program === sp.special) ?? (!plan && !sp.year ? specials[0] : undefined);
  // 칸에 적힌 Day·문항·Unit 을 실제로 했는지 — 못 읽어도 일정표는 보여 준다(2026-12-16 날짜 말고 칸 내용으로)
  const facts = plan ? await loadPlanFacts(admin, { studentId: profile!.id, year, month }).catch(() => null) : null;
  const slots = plan ? planSlotsOf(plan.sessionDates, plan.sessionsPerWeek, monthEnd(year, month)) : new Map();
  // 교재 진도 — 「천일문 입문 CH03까지 · 3 / 12」
  const books = plan && profile?.academy_id ? await listTextbooks(admin, profile.academy_id) : [];
  const progress = plan ? bookProgressOf(plan, books, getTodayIsoKorea()) : [];
  const areaOrder = plan ? sortPlanAreas(plan.rows) : [];

  return (
    <div>
      <PageHeader title="내 학습일정표" description="선생님이 적어 준 이번 달 계획이에요." />

      {specials.length ? (
        <nav aria-label="일정표 종류" className="mb-3 flex flex-wrap gap-1.5">
          {[{ key: "", name: "이번 달 일정표" }, ...specials.map((s) => ({ key: s.program as string, name: s.title }))].map((t) => {
            const on = t.key === (special?.program ?? "");
            return (
              <Link key={t.key} href={t.key ? `/student/plan?special=${t.key}` : `/student/plan?year=${year}&month=${month}`} aria-current={on ? "page" : undefined} className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${on ? "bg-slate-900 text-white" : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"}`}>
                {t.name}
              </Link>
            );
          })}
        </nav>
      ) : null}
      {special ? <StudentSpecialPlan plan={special} /> : null}

      {!special && months.length > 1 ? (
        <div className="mb-3 flex flex-wrap gap-1.5">
          {months.map((m) => {
            const on = m.year === year && m.month === month;
            return (
              <Link
                key={`${m.year}-${m.month}`}
                href={`/student/plan?year=${m.year}&month=${m.month}`}
                className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${on ? "bg-brand-600 text-white" : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"}`}
              >
                {m.year}.{m.month}
              </Link>
            );
          })}
        </div>
      ) : null}

      {special ? null : !plan ? (
        <p className="rounded-2xl border border-slate-200 bg-white px-5 py-10 text-center text-sm text-slate-500">
          {year}년 {month}월 일정표가 아직 없어요.
        </p>
      ) : (
        <div className="space-y-3">
          {progress.length ? (
            <section className="rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
              <h2 className="text-sm font-bold text-slate-900">교재 진도</h2>
              <ul className="mt-2 grid gap-2 sm:grid-cols-2">
                {progress.map((p) => (
                  <li key={p.area} className="rounded-xl border border-slate-200 px-3 py-2">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-sm text-slate-800">
                        <b>{p.area}</b> · {p.title}
                      </span>
                      <span className="shrink-0 text-sm font-bold text-brand-700">
                        {p.reachedNo} / {p.total}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full rounded-full bg-brand-500" style={{ width: `${Math.round((p.reachedNo / p.total) * 100)}%` }} />
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {p.reached ? `${p.reached}까지 했어요` : "이번 달 아직 시작 전"} · 이번 달 목표 {p.plannedTo}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {/*
            9월처럼 5주에 걸치는 달이 있다. 고정값 [1,2,3,4]를 쓰다가 5주차 줄이 통째로
            안 보였다(선생님 지적 2026-09-28). 달력이 걸치는 주를 그대로 쓴다.
            일정표에 적힌 주차가 그보다 넘어가도 빠뜨리지 않게 합쳐 준다.
          */}
          {weeksOf(year, month, plan.rows.map((r) => r.week)).map((week) => {
            const rows = plan.rows
              .filter((r) => r.week === week)
              .sort((a, b) => areaOrder.indexOf(a.area) - areaOrder.indexOf(b.area));
            if (rows.length === 0) return null;
            return (
              <section key={week} className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
                <table className="w-full min-w-[720px] border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-50 text-left text-xs font-bold text-slate-600">
                      <th className="w-16 px-3 py-2">{week}주</th>
                      <th className="w-24 px-2 py-2">영역</th>
                      <th className="w-36 px-2 py-2">교재</th>
                      {Array.from({ length: plan.sessionsPerWeek }, (_, i) => {
                        const d = plan.sessionDates?.[String(week)]?.[i] ?? "";
                        return (
                          <th key={i} className="px-2 py-2">
                            {i + 1}회차
                            {d ? <span className="ml-1 font-normal text-slate-400">{d.slice(5).replace("-", "/")}</span> : null}
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={`${r.week}-${r.area}`} className="border-t border-slate-100 align-top">
                        <td className="px-3 py-2" />
                        <td className="px-2 py-2 font-semibold text-slate-800">{r.area}</td>
                        <td className="px-2 py-2 text-slate-600">{r.textbook}</td>
                        {r.entries.map((e, i) => (
                          <td key={i} className="px-2 py-2">
                            {e.progress ? <p className="text-slate-800">{e.progress}</p> : null}
                            {e.homework ? <p className="text-brand-700">숙제: {e.homework}</p> : null}
                            {e.note ? <p className="text-xs text-slate-500">{e.note}</p> : null}
                            <ActualText cell={matchPlanEntry(r, e, slots.get(`${r.week}-${i}`) ?? null, facts)} />
                            <CheckMark check={e.check} />
                            {!e.progress && !e.homework && !e.note && !e.check ? (
                              <span className="text-slate-300">–</span>
                            ) : null}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
