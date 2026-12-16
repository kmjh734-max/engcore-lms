import type { SupabaseClient } from "@supabase/supabase-js";
import { getTodayIsoKorea } from "@/lib/date/korea-today";
import { fitEntries, type PlanEntry } from "@/lib/study-plan";
import { loadPlanFacts, monthEnd, planAreaKind } from "@/lib/study-plan/plan-done";
import { matchPlanEntry, planSlotsOf } from "@/lib/study-plan/plan-match";

/**
 * 학생이 듣기·단어를 끝내면 학습일정표의 그 회차 칸에 「완료」를 저절로 찍는다.
 *
 * 선생님 요청(2026-12-02): 「듣기학습에서 학습이 이뤄지면 자동으로 학습일정표도 학습했다고
 * 나오게, 단어학습도 마찬가지」. 예전에는 편집 화면을 열고 저장해야만 남아서 학생 화면·
 * 학부모 리포트에는 빈칸이었다.
 *
 * 규칙(선생님 확정 2026-12-02)
 * - 저절로 찍는 것은 「완료」뿐. 미흡·미실시는 선생님 몫.
 * - 듣기: 칸에 적힌 문항(「고1 1회 1~10번」)이 든 듣기 과제를 모두 끝냄.
 * - 단어: 진도 칸의 Day 가 모두 종합테스트 합격. Day 가 안 적힌 칸(오리엔테이션 등)은 찍지 않는다(2026-12-16).
 * - 선생님이 손으로 찍은 칸은 건드리지 않는다. 저절로 찍은 칸(auto)은 조건이 깨지면(진도를 바꿈 등) 다시 비운다.
 *
 * 줄을 지웠다 넣지 않고 바뀐 줄만 고친다 — 선생님 저장(지웠다 넣기)과 겹쳐도 저장 뒤에 다시 부르므로 맞춰진다.
 */
export async function syncStudyPlanAutoChecks(
  admin: SupabaseClient,
  studentId: string,
  /** 이 날짜들이 든 달의 일정표를 본다 — 빼면 오늘 */
  dates?: string[],
): Promise<number> {
  const today = getTodayIsoKorea();
  const months = new Set<string>();
  for (const d of [...(dates ?? []), today]) {
    if (/^\d{4}-\d{2}/.test(d)) months.add(d.slice(0, 7));
  }

  let changed = 0;
  for (const ym of months) {
    const year = Number(ym.slice(0, 4));
    const month = Number(ym.slice(5, 7));
    const { data: plan } = await admin
      .from("study_plans")
      .select("id, session_dates, sessions_per_week")
      .eq("student_id", studentId)
      .eq("year", year)
      .eq("month", month)
      .maybeSingle();
    if (!plan) continue;
    changed += await syncPlan(admin, {
      planId: String(plan.id),
      studentId,
      year,
      month,
      sessionDates: (plan.session_dates ?? {}) as Record<string, string[]>,
      sessions: Number(plan.sessions_per_week) || 3,
    });
  }
  return changed;
}

/** 일정표 하나를 맞춘다 — 저장 직후에도 부른다 */
export async function syncPlan(
  admin: SupabaseClient,
  p: {
    planId: string;
    studentId: string;
    year: number;
    month: number;
    sessionDates: Record<string, string[]>;
    sessions: number;
  },
): Promise<number> {
  const { data: rows } = await admin
    .from("study_plan_rows")
    .select("id, week, area, textbook, entries")
    .eq("plan_id", p.planId);
  const linked = (rows ?? []).filter((r) => planAreaKind(String(r.area ?? "")));
  if (linked.length === 0) return 0;

  const facts = await loadPlanFacts(admin, { studentId: p.studentId, year: p.year, month: p.month });
  const slots = planSlotsOf(p.sessionDates, p.sessions, monthEnd(p.year, p.month));
  if (slots.size === 0) return 0;

  let changed = 0;
  for (const r of linked) {
    const entries = fitEntries(r.entries, p.sessions);
    let touched = false;
    const next: PlanEntry[] = entries.map((e, i) => {
      if (e.check && !e.auto) return e; // 선생님이 찍은 칸
      // 칸에 적힌 Day·문항을 다 끝냈을 때만(2026-12-16 — 날짜 사이에 한 것이 아니라 칸 내용으로)
      const m = matchPlanEntry({ area: String(r.area), textbook: String(r.textbook ?? "") }, e, slots.get(`${Number(r.week)}-${i}`) ?? null, facts);
      const ok = m?.state === "done";
      if (ok && e.check !== "done") {
        touched = true;
        return { ...e, check: "done", auto: true };
      }
      if (!ok && e.auto) {
        touched = true;
        const { auto: _drop, ...rest } = e;
        void _drop;
        return { ...rest, check: "" };
      }
      return e;
    });
    if (!touched) continue;
    const { error } = await admin.from("study_plan_rows").update({ entries: next }).eq("id", r.id);
    if (!error) changed += 1;
  }
  return changed;
}

/** 학생 활동 뒤에 부른다 — 실패해도 학생 쪽 저장을 막지 않는다 */
export function syncStudyPlanAutoChecksQuietly(admin: SupabaseClient, studentId: string, dates?: string[]): Promise<void> {
  return syncStudyPlanAutoChecks(admin, studentId, dates).then(
    () => undefined,
    (e) => {
      console.error("[study-plan] auto check failed", e);
    },
  );
}
