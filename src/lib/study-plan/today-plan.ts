import { monthEnd } from "@/lib/study-plan/plan-done";
import { matchPlanEntry, planSlotsOf, rowKindOf, sortPlanAreas, type PlanFacts, type PlanMatch } from "@/lib/study-plan/plan-match";
import { WEEKDAY_LABELS, weeksInMonth } from "@/lib/study-plan/weekday-dates";
import type { HomeworkCheck, PlanEntry } from "@/lib/study-plan";
import type { TodayStudyItem, TodayStudyKind } from "@/lib/study-plan/today-status";

/**
 * 「오늘 학습 현황」이 보는 진도표 칸 계산 — 일정표 화면(한 학생)과 반 전체 알림(여러 학생)이 같이 쓴다.
 * 선생님 요청(2026-12-16 「오늘 학습 현황도 아래 진도표에 맞게」, 2026-12-17 「학습일정표에서도 안 했으면 리마인드 연락」).
 */

/** 일정표 칸 하나를 실제 기록과 맞춘 것 */
export interface PlanTodayItem {
  key: string;
  /** "이번 회차" · "12/14 (월)" */
  when: string;
  area: string;
  kind: TodayStudyKind;
  progress: string;
  match: PlanMatch;
  /** 이 칸이 있는 일정표 줄 id·회차 — 알림 창에서 「완료」를 누르면 이 칸에 완료를 찍는다 */
  rowId?: string;
  index: number;
}

/** 일정표에 적어 둔 이번 회차 숙제 한 줄 */
export interface SessionHomeworkLine {
  area: string;
  homework: string;
  check: HomeworkCheck;
}

type PlanRowLike = { id?: string; week: number; area: string; textbook: string; orderIndex: number; entries: PlanEntry[] };

/** "2026-09-21" → "월" */
export function weekdayOf(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "";
  const d = new Date(`${iso}T00:00:00Z`);
  return WEEKDAY_LABELS[(d.getUTCDay() + 6) % 7] ?? "";
}

/** 저장된 일정표의 주차 — 저장된 주차 뒤로 달력에 더 있는 주차는 붙인다(화면과 같은 규칙) */
export function planWeeksOf(rows: { week: number }[], year: number, month: number): number[] {
  const monthWeeks = weeksInMonth(year, month);
  const stored = [...new Set(rows.map((r) => r.week))].sort((a, b) => a - b);
  if (stored.length === 0) return monthWeeks;
  const last = stored[stored.length - 1]!;
  return [...stored, ...monthWeeks.filter((w) => w > last)];
}

/** 오늘이 속한 회차 — 「그 수업 날부터 다음 수업 전날까지」 */
export function todaySessionOf(
  weeks: number[],
  dates: Record<string, string[]>,
  sessions: number,
  todayIso: string,
): { week: number; index: number; date: string } | null {
  let best: { week: number; index: number; date: string } | null = null;
  for (const week of weeks) {
    (dates[String(week)] ?? []).slice(0, sessions).forEach((date, index) => {
      if (!date || date > todayIso) return;
      if (!best || date > best.date || (date === best.date && index > best.index)) best = { week, index, date };
    });
  }
  return best;
}

export function sessionLabelOf(dates: Record<string, string[]>, week: number, i: number): string {
  const d = dates[String(week)]?.[i];
  return d ? `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))} (${weekdayOf(d)})` : `${week}주 ${i + 1}회차`;
}

/** 이번 회차 칸들과, 그 전 회차 중 기한이 지났는데 덜 한 칸들 */
export function computeTodayPlan(input: {
  rows: PlanRowLike[];
  weeks: number[];
  dates: Record<string, string[]>;
  sessions: number;
  year: number;
  month: number;
  facts: PlanFacts;
  todaySession: { week: number; index: number; date: string } | null;
}): { current: PlanTodayItem[]; past: PlanTodayItem[] } | null {
  const { rows, weeks, dates, sessions, year, month, facts, todaySession } = input;
  if (!todaySession) return null;
  const shown: Record<string, string[]> = {};
  for (const w of weeks) shown[String(w)] = dates[String(w)] ?? [];
  const slots = planSlotsOf(shown, sessions, monthEnd(year, month));
  const areas = sortPlanAreas(rows.filter((r) => r.week === weeks[0]));
  const courseTitles = facts.courseTitles ?? [];
  const current: PlanTodayItem[] = [];
  const past: PlanTodayItem[] = [];
  for (const area of areas) {
    for (const week of weeks) {
      const row = rows.find((r) => r.week === week && r.area === area);
      if (!row) continue;
      row.entries.forEach((e, i) => {
        const slot = slots.get(`${week}-${i}`);
        if (!slot || slot.date > todaySession.date) return;
        const m0 = matchPlanEntry(row, row.entries[i] ?? { progress: "", homework: "" }, slot, facts);
        // 선생님이 「완료」를 찍은 칸은 기록과 상관없이 한 것으로 본다(선생님 2026-12-23)
        const m = m0 && e.check === "done" && m0.state !== "none" ? { ...m0, state: "done" as const } : m0;
        const kind = rowKindOf(area, row.textbook, courseTitles);
        if (!m || !kind || m.state === "none") return;
        const item = { key: `${week}-${i}-${area}`, area, kind, progress: e.progress, match: m, ...(row.id ? { rowId: row.id } : {}), index: i };
        if (week === todaySession.week && i === todaySession.index) current.push({ ...item, when: "이번 회차" });
        else if (m.state === "partial" || m.state === "missing") past.push({ ...item, when: sessionLabelOf(dates, week, i) });
      });
    }
  }
  return { current, past: past.slice(-8) };
}

/** 이번 회차 숙제 줄 */
export function todayHomeworkOf(
  rows: PlanRowLike[],
  todaySession: { week: number; index: number } | null,
): SessionHomeworkLine[] | null {
  if (!todaySession) return null;
  return rows
    .filter((r) => r.week === todaySession.week)
    .sort((a, b) => a.orderIndex - b.orderIndex)
    .map((r) => ({
      area: r.area,
      homework: r.entries[todaySession.index]?.homework ?? "",
      check: r.entries[todaySession.index]?.check ?? "",
    }));
}

/** 진도표 칸을 알림 문구용 한 줄로 */
export function planToStudyItem(p: PlanTodayItem): TodayStudyItem {
  return {
    kind: p.kind,
    state: p.match.doneCount > 0 || p.match.state === "partial" ? "partial" : "missing",
    title: `${p.when === "이번 회차" ? "" : `${p.when} `}${p.area} ${p.progress}`.trim(),
    detail: p.match.text,
    details: p.match.details,
    area: p.area,
    ...(p.rowId ? { plan: { rowId: p.rowId, index: p.index } } : {}),
  };
}

/** 알림에 넣을 안 한 것 — 지난 회차 덜 한 칸, 이번 회차 안 끝난 칸, 진도표에 없는 영역 중 안 한 것 */
export function undoneForNudge(
  plan: { current: PlanTodayItem[]; past: PlanTodayItem[] } | null,
  todayItems: TodayStudyItem[],
): TodayStudyItem[] {
  const planKinds = new Set((plan?.current ?? []).map((p) => p.kind));
  return [
    ...(plan?.past ?? []).map(planToStudyItem),
    ...(plan?.current ?? []).filter((p) => p.match.state !== "done").map(planToStudyItem),
    ...todayItems.filter((i) => !planKinds.has(i.kind)).filter((i) => i.state === "missing" || i.state === "partial"),
  ];
}

/** 반 전체 알림 — 학생 한 명 몫 */
export type ClassNudgeStudent = {
  id: string;
  name: string;
  /** 진도표 칸·오늘 기록 중 안 했거나 덜 한 것 */
  undone: TodayStudyItem[];
  /** 이번 회차에 적어 둔 숙제(글이 있는 것만) */
  homework: SessionHomeworkLine[];
  /** 읽다 실패했으면 까닭 */
  error?: string;
};
