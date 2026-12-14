import type { StudyPlan } from "@/lib/study-plan";
import { findBookByName, type Textbook } from "@/lib/textbooks";

/**
 * 교재 진도율 — 일정표 칸에 고른 단원으로 「천일문 입문 CH03까지 · 3 / 12」를 만든다.
 * 오늘까지 수업한 칸(날짜 ≤ 오늘)의 단원 중 가장 뒤 단원을 「여기까지」로 본다.
 * 학생 화면과 학부모 리포트가 같은 규칙을 쓴다(선생님 2026-12-14 「학생 화면에도 진도」).
 */
export type BookProgress = {
  area: string;
  title: string;
  /** 오늘까지 온 단원 이름(없으면 null) */
  reached: string | null;
  /** 오늘까지 온 단원 차례(1부터), 교재 전체 단원 수 */
  reachedNo: number;
  total: number;
  /** 이 달 계획 끝 단원 */
  plannedTo: string | null;
};

export function bookProgressOf(plan: StudyPlan, books: Textbook[], todayIso: string): BookProgress[] {
  const out: BookProgress[] = [];
  const areas = [...new Map([...plan.rows].sort((a, b) => a.orderIndex - b.orderIndex).map((r) => [r.area, r.textbook])).entries()];
  for (const [area, textbook] of areas) {
    const book = findBookByName(books, textbook);
    if (!book?.catalogKey || book.units.length === 0) continue;
    let reached = -1;
    let planned = -1;
    for (const r of plan.rows.filter((x) => x.area === area)) {
      r.entries.forEach((e, i) => {
        const date = plan.sessionDates[String(r.week)]?.[i] ?? "";
        for (const id of e.units ?? []) {
          const at = book.units.findIndex((u) => u.id === id);
          if (at < 0) continue;
          planned = Math.max(planned, at);
          if (date && date <= todayIso) reached = Math.max(reached, at);
        }
      });
    }
    if (planned < 0) continue;
    out.push({
      area,
      title: book.title,
      reached: reached >= 0 ? book.units[reached]!.title : null,
      reachedNo: reached + 1,
      total: book.units.length,
      plannedTo: book.units[planned]!.title,
    });
  }
  return out;
}
