"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { classScheduleAction, createPlanAction, previousUnitsAction, savePlanAction, unitMaterialsAction } from "@/app/admin/study-plans/actions";
import { AssignModal } from "@/components/study-plan/AssignModal";
import { WeekPrintModal, type WeekPrintCell } from "@/components/study-plan/WeekPrintModal";
import { AutoPlanModal, type AutoPlanFill, type AutoPlanLine, type AutoPlanSlot } from "@/components/study-plan/AutoPlanModal";
import { loadAssignedPlan, loadPlanDoneStatus, findVocabSetsForPlanDays } from "@/lib/study-plan/auto-fill";
import {
  monthEnd,
  planAreaKind as autoFillArea,
  plannedDaysOf,
  type PlanDoneArea,
  type PlanDoneState,
} from "@/lib/study-plan/plan-done";
import {
  matchPlanEntry,
  planSlotsOf,
  rowKindOf,
  sortPlanAreas,
  type PlanFacts,
  type PlanMatch,
  type PlanSlot,
} from "@/lib/study-plan/plan-match";
import {
  ATTENDANCE_LABELS,
  emptyEntry,
  HOMEWORK_CHECK_LABELS,
  type Attendance,
  type HomeworkCheck,
  type PlanEntry,
  type StudyPlan,
} from "@/lib/study-plan";
import { WEEKDAY_LABELS, weeksInMonth } from "@/lib/study-plan/weekday-dates";
import { usualDaysPerSession } from "@/lib/study-plan/vocab-continue";
import { hasHolidayTable, holidayNameOf } from "@/lib/study-plan/holidays";
import { UnitPickerModal } from "@/components/textbooks/UnitPickerModal";
import { TodayStatusPanel, type PlanTodayItem, type SessionHomework } from "@/components/study-plan/TodayStatusPanel";
import { computeTodayPlan } from "@/lib/study-plan/today-plan";
import { getTodayIsoKorea } from "@/lib/date/korea-today";
import { findBookByName, type Textbook, type TextbookUnit } from "@/lib/textbooks";
import { BookPickerModal } from "@/components/textbooks/BookPickerModal";
import { CatalogUnitPicker } from "@/components/textbooks/CatalogUnitPicker";
import { MaterialsModal } from "@/components/textbooks/MaterialsModal";

export type PlanStudent = {
  id: string;
  name: string;
  school: string | null;
  schoolGrade: string | null;
  phone: string | null;
  parentPhone: string | null;
  enrolledOn: string | null;
  className: string | null;
  classTime: string | null;
};

type Row = { week: number; area: string; textbook: string; orderIndex: number; entries: PlanEntry[] };

/** "2026-09-21" → "월" */
function weekdayOf(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "";
  const d = new Date(`${iso}T00:00:00Z`);
  return WEEKDAY_LABELS[(d.getUTCDay() + 6) % 7] ?? "";
}

/** 상태별 색 — 「실제」 줄, 칸 바탕, 회차 머리 요약이 같은 색을 쓴다 */
const STATE_LINE: Record<PlanDoneState, string> = {
  done: "border-emerald-300 text-emerald-800",
  partial: "border-amber-300 text-amber-800",
  missing: "border-rose-300 text-rose-800",
  upcoming: "border-slate-200 text-slate-400",
  none: "border-slate-200 text-slate-400",
};
const STATE_CELL: Record<PlanDoneState, string> = {
  done: "bg-emerald-50/70",
  partial: "bg-amber-50/80",
  missing: "bg-rose-50/70",
  upcoming: "",
  none: "",
};
const STATE_PILL: Record<PlanDoneState, string> = {
  done: "border-emerald-300 bg-emerald-50 text-emerald-700",
  partial: "border-amber-300 bg-amber-50 text-amber-700",
  missing: "border-rose-300 bg-rose-50 text-rose-700",
  upcoming: "border-slate-200 bg-white text-slate-400",
  none: "border-slate-200 bg-white text-slate-300",
};
const STATE_MARK: Record<PlanDoneState, string> = { done: "✓", partial: "△", missing: "✗", upcoming: "", none: "" };
const AREA_SHORT: Record<PlanDoneArea, string> = { listening: "듣기", vocab: "단어", course: "강좌" };

/**
 * 「실제」 줄 — 진도(계획) 아래에 실제로 한 것을 적고, 마우스를 올리면 날짜별 상세가 뜬다.
 * 선생님 요청(2026-10-23): 일정표와 실제 학습을 한눈에 비교하고, 올리면 구체적인 내역이 보이게.
 */
function ActualLine({ cell }: { cell: PlanMatch }) {
  const state = cell.state;
  const faint = state === "upcoming" || state === "none";
  return (
    <div tabIndex={0} className="group relative outline-none">
      <div
        className={`flex min-h-8 items-start gap-1.5 rounded-md border bg-white/70 px-2 py-1 text-xs ${faint ? "font-normal" : "font-medium"} ${STATE_LINE[state]}`}
      >
        <span className="shrink-0 text-[10px] font-bold opacity-70">실제</span>
        <span className="min-w-0 flex-1 break-words">{cell.text || "-"}</span>
        {STATE_MARK[state] ? <span className="shrink-0 font-bold">{STATE_MARK[state]}</span> : null}
      </div>
      {cell.details.length > 0 ? (
        <div
          role="tooltip"
          className="pointer-events-none absolute left-0 top-full z-20 hidden w-72 rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-700 shadow-lg group-hover:block group-focus-within:block"
        >
          <p className="mb-1 font-bold text-slate-900">{AREA_SHORT[cell.area]} · 칸에 적힌 것 기록</p>
          <ul className="space-y-0.5">
            {cell.details.map((line, i) => (
              <li key={i} className="flex gap-1.5">
                <span className="text-slate-400">·</span>
                <span className="min-w-0 break-words">{line}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

/** 숙제 확인 네 단계 단추 */
function CheckButtons({
  value,
  auto,
  onPick,
}: {
  value: HomeworkCheck;
  /** 학생이 끝내서 저절로 찍힌 「완료」 */
  auto?: boolean;
  onPick: (next: HomeworkCheck) => void;
}) {
  const tone: Record<Exclude<HomeworkCheck, "">, string> = {
    none: "border-rose-500 bg-rose-50 text-rose-700",
    weak: "border-amber-500 bg-amber-50 text-amber-700",
    done: "border-emerald-500 bg-emerald-50 text-emerald-700",
  };
  return (
    <div className="flex items-center gap-0.5" title={auto ? "학생이 끝내서 저절로 찍힌 완료예요. 누르면 손으로 바꿀 수 있어요." : undefined}>
      {(Object.keys(HOMEWORK_CHECK_LABELS) as Array<Exclude<HomeworkCheck, "">>).map((key) => {
        const on = value === key;
        return (
          <button
            key={key}
            type="button"
            onClick={() => onPick(on ? "" : key)}
            className={`h-6 flex-1 rounded border text-[11px] font-semibold transition ${
              on ? tone[key] : "border-slate-200 bg-white text-slate-400 hover:bg-slate-50"
            }`}
          >
            {HOMEWORK_CHECK_LABELS[key]}
          </button>
        );
      })}
      {auto && value === "done" ? <span className="shrink-0 pl-0.5 text-[10px] font-semibold text-emerald-600">자동</span> : null}
    </div>
  );
}

/**
 * 듣기·단어를 다 한 칸을 저절로 「완료」로 찍고, 진도를 고쳐 조건이 깨진 자동 완료는 다시 비운다.
 *
 * 선생님 요청(2026-09-30): 듣기를 했으면 자동으로 완료가 되게 해 달라.
 * 선생님 지적(2026-12-16): 진도를 고치면 했는지 여부도 따라 바뀌어야 한다 — 칸 내용(Day·문항)으로 본다.
 * 이미 손으로 찍어 둔 칸은 건드리지 않는다 — 선생님이 미흡이라 본 것을 기계가 완료로 덮으면 안 된다.
 */
function applyAutoDone(
  rows: Row[],
  slots: Map<string, PlanSlot>,
  facts: PlanFacts,
): { rows: Row[]; added: number; cleared: number } {
  let added = 0;
  let cleared = 0;
  const next = rows.map((r) => {
    if (!autoFillArea(r.area)) return r;
    let touched = false;
    const entries = r.entries.map((e, i) => {
      if (e.check && !e.auto) return e;
      const ok = matchPlanEntry(r, e, slots.get(`${r.week}-${i}`) ?? null, facts)?.state === "done";
      if (ok && e.check !== "done") {
        touched = true;
        added += 1;
        return { ...e, check: "done" as HomeworkCheck, auto: true };
      }
      if (!ok && e.auto) {
        touched = true;
        cleared += 1;
        const { auto: _drop, ...rest } = e;
        void _drop;
        return { ...rest, check: "" as HomeworkCheck };
      }
      return e;
    });
    return touched ? { ...r, entries } : r;
  });
  return { rows: added + cleared > 0 ? next : rows, added, cleared };
}

/** 밀려온 단원을 원래 있던 단원 앞에 붙인다 */
function joinUnits(moved: string[] | undefined, existing: string[] | undefined): string[] | undefined {
  const list = [...new Set([...(moved ?? []), ...(existing ?? [])])];
  return list.length ? list : undefined;
}

/** 밀려온 진도를 원래 있던 글 앞에 붙인다 */
function joinPushed(moved: string, existing: string): string {
  const a = moved.trim();
  const b = existing.trim();
  if (!a) return existing;
  if (!b) return a;
  if (b.includes(a)) return existing;
  return `${a} / ${b}`;
}

/** 학습일정표 편집 — 주차 × 영역 × 수업 회차 */
export function StudyPlanEditor({
  student,
  year,
  month,
  plan,
  books,
  cumulative = {},
  academyName,
  initialFacts = null,
}: {
  student: PlanStudent;
  year: number;
  month: number;
  plan: StudyPlan | null;
  /** 올려 둔 교재 목차 — 진도 칸을 트리로 고른다 */
  books: Textbook[];
  /** 2027 본수업 교재 id → 누적 테스트 범위(천일문 CH01~03 …) */
  cumulative?: Record<string, { from: number; to: number }[]>;
  /** 알림 문구에 넣을 학원 이름 */
  academyName?: string;
  /** 서버가 화면과 함께 읽어 온 학생 기록 — 있으면 다시 묻지 않는다 */
  initialFacts?: PlanFacts | null;
}) {
  const [sessions, setSessions] = useState(plan?.sessionsPerWeek ?? 3);
  const [rows, setRows] = useState<Row[]>(plan?.rows ?? []);
  const [dates, setDates] = useState<Record<string, string[]>>(plan?.sessionDates ?? {});
  const [attendance, setAttendance] = useState<Record<string, Attendance[]>>(plan?.attendance ?? {});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  /**
   * 단어 칸 「시험지」 — 진도 칸의 Day 와 교재명으로 배정된 단어장을 찾아 시험지 인쇄 화면을 연다.
   * 선생님 요청(2026-12-02): 일정표에서 단어가 Day 1, 2 이면 거기서 바로 1, 2 시험지를 뽑게.
   */
  async function openVocabExam(textbook: string, days: number[]) {
    // 팝업 막힘을 피하려고 누른 순간 창부터 연다
    const win = window.open("about:blank", "_blank");
    const r = await findVocabSetsForPlanDays({ studentId: student.id, textbook, days });
    if (!r.ok) {
      win?.close();
      setMsg({ ok: false, text: r.message });
      return;
    }
    if (r.missing.length > 0) {
      setMsg({ ok: false, text: `Day ${r.missing.join(", ")} 단어장은 이 학생에게 배정된 것이 없어 빼고 뽑았어요.` });
    }
    // 선생님 화면(/teacher/study-plans)에서 열면 선생님 단어 인쇄로
    const base = window.location.pathname.startsWith("/teacher") ? "/teacher" : "/admin";
    // 학생 이름을 시험지 이름 칸에 미리 넣는다(선생님 2026-12-14)
    /*
     * 단어 양과 상관없이 한글 뜻 25(영어 보고 뜻 쓰기) + 영어 25(뜻 보고 단어 쓰기) = 50문항.
     * 한 단어는 한쪽에만 — 단어가 50개보다 적으면 단어 수만큼 반반으로(선생님 2026-12-18).
     */
    const params = new URLSearchParams({
      sets: r.setIds.join(","),
      mode: "exam",
      back: `${base}/study-plans`,
      name: student.name ?? "",
      word_sa: "25",
      meaning_sa: "25",
      exam_reuse: "1",
      // 누를 때마다 다른 단어·다른 순서로(선생님 2026-12-24). 주소에 남아 새로 고침해도 그 시험지·정답지는 그대로다
      exam_seed: String(Date.now()),
    });
    const url = `${base}/vocab/print?${params.toString()}`;
    if (win) win.location.href = url;
    else window.location.href = url;
  }
  /** 목차에서 고르기: 어느 칸에 넣을지 */
  const [picking, setPicking] = useState<{ week: number; area: string; index: number } | null>(null);
  /** 2027 본수업 교재 단원 고르기(여러 개) — 어느 칸에 넣을지 */
  const [unitPicking, setUnitPicking] = useState<{ week: number; area: string; index: number; book: Textbook } | null>(null);
  /** 교재 칸 고르기 — 어느 영역 줄인지 */
  const [bookPicking, setBookPicking] = useState<string | null>(null);
  /** 진도 자동 배치 창 — 교재 줄과 시작 단원 */
  const [autoPlan, setAutoPlan] = useState<AutoPlanLine[] | null>(null);
  /** 다른 학생에게도 배정 창 */
  const [assigning, setAssigning] = useState(false);
  /** 이번 주 프린트 창 — 보고 있는 주차 */
  const [weekPrint, setWeekPrint] = useState<number | null>(null);
  /** 「자료」 창 */
  const [materialsFor, setMaterialsFor] = useState<{ label: string; unitIds: string[] } | null>(null);

  /** 단원 id → 단원(진도 칩 이름을 그린다) */
  const unitById = useMemo(() => {
    const map = new Map<string, TextbookUnit>();
    for (const b of books) for (const u of b.units) map.set(u.id, u);
    return map;
  }, [books]);
  /** 듣기·단어에서 끌어오는 중인 영역 이름 */
  const [filling, setFilling] = useState<string | null>(null);
  /** 단어를 한 회차에 며칠 치씩 볼지 — 0은 지난달만큼 */
  const [vocabDays, setVocabDays] = useState(
    () => usualDaysPerSession((plan?.rows ?? []).filter((r) => autoFillArea(r.area) === "vocab").flatMap((r) => r.entries.map((e) => e.progress))) ?? 0,
  );
  /** 칸과 맞춰 볼 학생 기록(단어장별·듣기 과제별·영상별) — 진도를 고치면 이것으로 바로 다시 맞춘다 */
  const [facts, setFacts] = useState<PlanFacts | null>(initialFacts);
  /** 이 학생이 듣는 강좌 이름 — 교재명과 맞춰 강좌 줄을 찾는다 */
  const courseTitles = facts?.courseTitles ?? [];


  /** 이 달이 달력상 걸치는 주차 — 9월이면 1~5주 */
  const monthWeeks = useMemo(() => weeksInMonth(year, month), [year, month]);

  /**
   * 표에 실제로 그릴 주차.
   *
   * 학생이 달 중간에 들어오면 1·2주차는 쓸 일이 없으니 뺄 수 있게 한다.
   * 저장된 일정표가 있으면 거기 있는 주차를 따르되, 그 뒤로 달력에 더 있는 주차는
   * 붙여 준다(4주로 만들어 둔 표를 5주짜리 달에 열 때).
   */
  const [weeks, setWeeks] = useState<number[]>(() => {
    const stored = [...new Set((plan?.rows ?? []).map((r) => r.week))].sort((a, b) => a - b);
    if (stored.length === 0) return monthWeeks;
    const last = stored[stored.length - 1]!;
    return [...stored, ...monthWeeks.filter((w) => w > last)];
  });

  /** 영역 차례 — 영단어·듣기가 먼저, 나머지는 넣은 차례(선생님 2026-12-16) */
  const areas = sortPlanAreas(rows.filter((r) => r.week === weeks[0]));
  /** 뺐다가 되돌릴 수 있는 주차 */
  const droppedWeeks = monthWeeks.filter((w) => !weeks.includes(w));

  /**
   * 오늘이 속한 회차의 숙제 — 「오늘 학습 현황」 오른쪽 칸에 보여 준다.
   * 이 달을 보고 있을 때만 뜬다. 회차는 「그 수업 날부터 다음 수업 전날까지」(진도를 깔 때와 같은 규칙).
   */
  const todayIso = getTodayIsoKorea();
  const viewingThisMonth = todayIso.startsWith(`${year}-${String(month).padStart(2, "0")}`);
  const todaySession = useMemo(() => {
    if (!viewingThisMonth) return null;
    let best: { week: number; index: number; date: string } | null = null;
    for (const week of weeks) {
      (dates[String(week)] ?? []).slice(0, sessions).forEach((date, index) => {
        if (!date || date > todayIso) return;
        if (!best || date > best.date || (date === best.date && index > best.index)) best = { week, index, date };
      });
    }
    return best as { week: number; index: number; date: string } | null;
  }, [viewingThisMonth, weeks, dates, sessions, todayIso]);
  const todayHomework: SessionHomework[] | null = useMemo(() => {
    if (!todaySession) return null;
    return rows
      .filter((r) => r.week === todaySession.week)
      .sort((a, b) => a.orderIndex - b.orderIndex)
      .map((r) => ({
        area: r.area,
        homework: r.entries[todaySession.index]?.homework ?? "",
        check: r.entries[todaySession.index]?.check ?? "",
      }));
  }, [rows, todaySession]);
  const todaySessionLabel = todaySession
    ? `${Number(todaySession.date.slice(5, 7))}/${Number(todaySession.date.slice(8, 10))} (${weekdayOf(todaySession.date)}) 회차`
    : null;

  /** 표에 있는 주차인데 줄이 없으면 만들어 넣는다 */
  useEffect(() => {
    setRows((prev) => {
      if (prev.length === 0) return prev;
      const have = new Set(prev.map((r) => r.week));
      const missing = weeks.filter((w) => !have.has(w));
      if (missing.length === 0) return prev;
      // 첫 주차를 뺐다 되돌리면 그 주차에는 줄이 없다 — 줄이 있는 첫 주차를 본뜬다
      const from = weeks.find((w) => have.has(w));
      const shape = [...new Map(prev.filter((r) => r.week === from).map((r) => [r.area, r])).values()];
      return [
        ...prev,
        ...missing.flatMap((week) =>
          shape.map((r) => ({
            week,
            area: r.area,
            textbook: r.textbook,
            orderIndex: r.orderIndex,
            entries: Array.from({ length: sessions }, emptyEntry),
          })),
        ),
      ];
    });
  }, [weeks, sessions]);

  /**
   * 공휴일에 걸린 회차를 자동으로 '공휴일'로 둔다.
   *
   * 이미 선생님이 뭔가 찍어 둔 회차는 건드리지 않는다. 손으로 고친 것이
   * 화면을 다시 그릴 때마다 되돌아가면 안 되기 때문이다.
   */
  useEffect(() => {
    if (!hasHolidayTable(year)) return;
    setAttendance((prev) => {
      let touched = false;
      const next = { ...prev };
      for (const week of weeks) {
        const list = [...(next[String(week)] ?? [])];
        while (list.length < sessions) list.push("");
        (dates[String(week)] ?? []).forEach((d, i) => {
          if (!d || i >= sessions) return;
          if (list[i]) return; // 이미 적어 둔 회차는 그대로
          if (!holidayNameOf(d)) return;
          list[i] = "holiday";
          touched = true;
        });
        next[String(week)] = list;
      }
      return touched ? next : prev;
    });
  }, [dates, weeks, sessions, year]);

  /** 뺀 주차의 날짜 — 되돌리면 그대로 돌려놓아야 듣기·단어도 다시 채워진다 */
  const droppedDates = useRef<Record<string, string[]>>({});

  /** 이 주차를 표에서 뺀다 — 달 중간에 들어온 학생의 앞 주차를 지울 때 */
  function removeWeek(week: number) {
    droppedDates.current[String(week)] = dates[String(week)] ?? [];
    setWeeks((prev) => prev.filter((w) => w !== week));
    setRows((prev) => prev.filter((r) => r.week !== week));
    setDates((prev) => {
      const next = { ...prev };
      delete next[String(week)];
      return next;
    });
    setAttendance((prev) => {
      const next = { ...prev };
      delete next[String(week)];
      return next;
    });
  }

  /** 뺐던 주차를 되돌린다 */
  function restoreWeek(week: number) {
    setWeeks((prev) => [...prev, week].sort((a, b) => a - b));
    setDates((prev) => ({ ...prev, [String(week)]: droppedDates.current[String(week)] ?? [] }));
  }

  /** 날짜가 아직 하나도 없으면 반 요일로 알아서 채운다 */
  useEffect(() => {
    if (!plan) return;
    if (Object.values(dates).flat().filter(Boolean).length > 0) return;
    void (async () => {
      const r = await classScheduleAction({ studentId: student.id, year, month });
      if (!r.ok) return;
      changeSessions(r.sessionsPerWeek);
      setDates(r.sessionDates);
    })();
    // 처음 열 때 한 번
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan?.id]);

  /** 저절로 찍을 때 지금 줄을 본다 — 효과가 옛 줄을 들고 있지 않게 */
  const rowsRef = useRef(rows);
  useEffect(() => {
    rowsRef.current = rows;
  });

  /** 칸마다 이 회차 날짜·다음 회차 날짜(기한) — 「주-회차」 열쇠 */
  const slots = useMemo(() => {
    const shown: Record<string, string[]> = {};
    for (const w of weeks) shown[String(w)] = dates[String(w)] ?? [];
    return planSlotsOf(shown, sessions, monthEnd(year, month));
  }, [weeks, dates, sessions, year, month]);

  /** 칸 하나를 실제 기록과 맞춘다 — 진도·숙제 글을 고치면 바로 다시 맞춰진다 */
  const matchAt = (row: Row, i: number): PlanMatch | null =>
    matchPlanEntry(row, row.entries[i] ?? { progress: "", homework: "" }, slots.get(`${row.week}-${i}`) ?? null, facts);

  /** 학생 기록을 읽는다 — 회차 날짜와 상관없이 학생·달마다 한 번 */
  useEffect(() => {
    if (!plan) return;
    if (facts) return;
    let alive = true;
    void (async () => {
      const r = await loadPlanDoneStatus({ studentId: student.id, year, month, sessionDates: {} });
      if (alive && r.ok) setFacts(r.facts);
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan?.id, student.id, year, month]);

  /** 진도·날짜를 고치거나 기록을 읽으면 자동 완료를 다시 맞춘다 */
  useEffect(() => {
    if (!facts) return;
    const auto = applyAutoDone(rows, slots, facts);
    if (auto.added + auto.cleared === 0) return;
    setRows(auto.rows);
    setMsg({
      ok: true,
      text: [
        auto.added ? `칸에 적힌 듣기·단어를 다 한 ${auto.added}칸을 완료로 찍었어요` : "",
        auto.cleared ? `진도가 바뀌어 자동 완료 ${auto.cleared}칸을 비웠어요` : "",
      ]
        .filter(Boolean)
        .join(" · ") + ". 저장을 눌러 주세요.",
    });
  }, [facts, slots, rows]);

  /**
   * 「오늘 학습 현황」에 보일 진도표 칸 — 오늘이 속한 회차의 칸들과, 그 전 회차 중 기한이 지났는데 덜 한 칸들.
   * 선생님 요청(2026-12-16): 오늘 학습 현황도 아래 진도표에 맞게.
   */
  function todayPlan(): { current: PlanTodayItem[]; past: PlanTodayItem[] } | null {
    if (!facts) return null;
    return computeTodayPlan({ rows, weeks, dates, sessions, year, month, facts, todaySession });
  }

  function patch(week: number, area: string, apply: (r: Row) => Row) {
    setRows((prev) => prev.map((r) => (r.week === week && r.area === area ? apply(r) : r)));
  }

  function renameArea(oldName: string, next: string) {
    setRows((prev) => prev.map((r) => (r.area === oldName ? { ...r, area: next } : r)));
  }

  function setTextbook(area: string, textbook: string) {
    setRows((prev) => prev.map((r) => (r.area === area ? { ...r, textbook } : r)));
  }

  function addArea() {
    const name = `새 영역 ${areas.length + 1}`;
    setRows((prev) => [
      ...prev,
      ...weeks.map((week) => ({ week, area: name, textbook: "", orderIndex: areas.length, entries: Array.from({ length: sessions }, emptyEntry) })),
    ]);
  }

  function removeArea(area: string) {
    setRows((prev) => prev.filter((r) => r.area !== area));
  }

  function changeSessions(n: number) {
    setSessions(n);
    setRows((prev) =>
      prev.map((r) => ({
        ...r,
        entries: Array.from({ length: n }, (_, i) => r.entries[i] ?? emptyEntry()),
      }))
    );
  }

  async function create() {
    setBusy(true);
    const r = await createPlanAction({ studentId: student.id, year, month, sessionsPerWeek: sessions });
    setMsg({ ok: r.ok, text: r.message });
    setBusy(false);
  }

  /**
   * 반 수업 요일로 주당 회차 수와 그 달 날짜를 한꺼번에 채운다.
   * 월수금 반이면 3회차가 되고 날짜가 요일에 맞춰 촤르륵 들어간다.
   */
  async function applyClassWeekdays() {
    setFilling("요일");
    setMsg(null);
    try {
      const r = await classScheduleAction({ studentId: student.id, year, month });
      if (!r.ok) {
        setMsg({ ok: false, text: r.message });
        return;
      }
      changeSessions(r.sessionsPerWeek);
      setDates(r.sessionDates);
      const n = Object.values(r.sessionDates).flat().filter(Boolean).length;
      setMsg({ ok: true, text: `${r.label} 반이라 ${r.sessionsPerWeek}회차로 두고 날짜 ${n}개를 넣었어요. 저장을 눌러 주세요.` });
    } finally {
      setFilling(null);
    }
  }

  /** 이 주의 회차 출결 */
  function attendanceAt(week: number, i: number): Attendance {
    return attendance[String(week)]?.[i] ?? "";
  }

  /**
   * 회차 출결을 바꾼다. 결석·공휴일로 바꾸면 그날 적어 둔 진도·숙제를 다음 회차로 밀고,
   * 되돌릴 때는 밀었던 것을 되돌리지 않는다(이미 손으로 고쳤을 수 있다).
   */
  function setAttendanceAt(week: number, i: number, next: Attendance) {
    const before = attendanceAt(week, i);
    setAttendance((prev) => {
      const list = [...(prev[String(week)] ?? [])];
      while (list.length < sessions) list.push("");
      list[i] = next;
      return { ...prev, [String(week)]: list };
    });
    // 수업이 없는 날(결석·공휴일)은 그날 진도를 다음 회차로 넘긴다
    const skips = (a: Attendance) => a === "absent" || a === "holiday";
    if (skips(next) && !skips(before)) pushToNextSession(week, i);
  }

  /** 결석한 회차의 진도·숙제를 다음 회차로 밀어 넣는다 */
  function pushToNextSession(week: number, i: number) {
    setRows((prev) => {
      const flat = weeks.flatMap((w) =>
        Array.from({ length: sessions }, (_, k) => ({ week: w, index: k })),
      );
      const at = flat.findIndex((f) => f.week === week && f.index === i);
      const to = at >= 0 ? flat[at + 1] : undefined;
      if (!to) return prev; // 마지막 회차면 밀 곳이 없다

      return prev.map((r) => {
        const isFrom = r.week === week;
        const isTo = r.week === to.week;
        if (!isFrom && !isTo) return r;

        const from = prev.find((x) => x.week === week && x.area === r.area);
        const moved = from?.entries[i];
        if (!moved || (!moved.progress.trim() && !moved.homework.trim())) return r;

        if (isFrom && isTo) {
          // 같은 주 안에서 다음 회차로
          return {
            ...r,
            entries: r.entries.map((x, k) => {
              if (k === i) return { ...x, progress: "", homework: "", units: undefined };
              if (k === to.index) return { ...x, progress: joinPushed(moved.progress, x.progress), homework: joinPushed(moved.homework, x.homework), units: joinUnits(moved.units, x.units) };
              return x;
            }),
          };
        }
        if (isFrom) {
          return { ...r, entries: r.entries.map((x, k) => (k === i ? { ...x, progress: "", homework: "", units: undefined } : x)) };
        }
        return {
          ...r,
          entries: r.entries.map((x, k) =>
            k === to.index
              ? { ...x, progress: joinPushed(moved.progress, x.progress), homework: joinPushed(moved.homework, x.homework), units: joinUnits(moved.units, x.units) }
              : x,
          ),
        };
      });
    });
  }

  /** 「1/8 (금)」 — 회차 날짜가 없으면 「1주 3회차」 */
  function sessionLabel(week: number, i: number): string {
    const d = dates[String(week)]?.[i];
    return d ? `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))} (${weekdayOf(d)})` : `${week}주 ${i + 1}회차`;
  }

  /** 칸에 단원을 넣는다 — 진도 글자도 단원 이름으로 바꾼다(학생 화면·리포트는 글자를 본다) */
  function setUnitsAt(week: number, area: string, index: number, ids: string[]) {
    const text = describeUnits(ids);
    patch(week, area, (r) => ({
      ...r,
      entries: r.entries.map((x, k) => (k === index ? { ...x, progress: ids.length ? text : x.progress, units: ids.length ? ids : undefined } : x)),
    }));
    if (ids.length) void fillHomework([{ week, area, index, unitIds: ids }]);
  }

  /**
   * 진도 글 — 단원 이름에 배우는 내용을 붙인다: 「CH03 동사에 의미를 더하는 조동사 — UNIT 11 can / may · …」
   * 학생이 일정표만 보고 그날 무엇을 하는지 알 수 있게(선생님 2026-12-14). 선생님이 칸에서 고칠 수 있다.
   */
  function describeUnits(ids: string[]): string {
    return ids
      .map((id) => unitById.get(id))
      .filter((u): u is TextbookUnit => Boolean(u))
      .map((u) => (u.detail ? `${u.title} — ${u.detail}` : u.title))
      .join(" / ");
  }

  /**
   * 숙제 칸이 비어 있으면 그 단원 자료 이름으로 채운다(「해석 연습지+문제집 · 문제지(TB) · CH01~03 누적 테스트」).
   * 이미 적어 둔 숙제는 그대로 둔다.
   */
  async function fillHomework(cells: { week: number; area: string; index: number; unitIds: string[] }[]) {
    const all = [...new Set(cells.flatMap((c) => c.unitIds))];
    if (all.length === 0) return;
    const r = await unitMaterialsAction({ unitIds: all });
    if (!r.ok) return;
    const byUnit = new Map(r.units.map((u) => [u.unitId, u]));
    const hwOf = (ids: string[]) => {
      const labels: string[] = [];
      const nos = new Set<number>();
      for (const id of ids) {
        const u = byUnit.get(id);
        if (!u) continue;
        for (const m of u.materials) if (!m.isAnswer && (m.kind === "worksheet" || m.kind === "test") && !labels.includes(m.label)) labels.push(m.label);
        if (u.appLink?.kind === "eogudok") labels.push("주간지·주간 테스트");
        const no = unitById.get(id)?.unitNo;
        if (no != null) nos.add(no);
      }
      const books = new Set(ids.map((id) => byUnit.get(id)?.textbookId));
      for (const c of r.cumulative) if (!c.isAnswer && books.has(c.textbookId) && nos.has(c.to)) labels.push(c.label);
      return [...new Set(labels)].join(" · ");
    };
    setRows((prev) =>
      prev.map((row) => {
        const mine = cells.filter((c) => c.area === row.area && c.week === row.week);
        if (mine.length === 0) return row;
        return {
          ...row,
          entries: row.entries.map((x, k) => {
            const c = mine.find((m) => m.index === k);
            return c && !x.homework.trim() ? { ...x, homework: hwOf(c.unitIds) } : x;
          }),
        };
      }),
    );
  }

  /** 이 달 같은 줄의 다른 칸에 넣은 단원 → 그 칸 날짜 */
  function unitsUsedElsewhere(area: string, week: number, index: number): Map<string, string> {
    const map = new Map<string, string>();
    for (const r of rows) {
      if (r.area !== area) continue;
      r.entries.forEach((e, k) => {
        if (r.week === week && k === index) return;
        for (const id of e.units ?? []) if (!map.has(id)) map.set(id, sessionLabel(r.week, k));
      });
    }
    return map;
  }

  /** 이 칸 단원에서 끝나는 누적 테스트 — 「누적 1~3」 */
  function cumulativeTags(book: Textbook | null, units: string[] | undefined): string[] {
    if (!book || !units?.length) return [];
    const nos = new Set(units.map((id) => unitById.get(id)?.unitNo).filter((n): n is number => n != null));
    return (cumulative[book.id] ?? []).filter((c) => nos.has(c.to)).map((c) => `누적 ${c.from}~${c.to}`);
  }

  /** 진도 자동 배치를 연다 — 시작 단원은 이번 달에 넣은 단원 다음, 없으면 지난달 마지막 다음 */
  async function openAutoPlan() {
    setFilling("배치");
    try {
      const prev = await previousUnitsAction({ studentId: student.id, year, month });
      const lines: AutoPlanLine[] = [];
      for (const area of areas) {
        if (autoFillArea(area)) continue;
        const textbook = rows.find((r) => r.area === area)?.textbook ?? "";
        const book = findBookByName(books, textbook);
        if (!book?.catalogKey || book.units.length === 0) continue;
        const idx = (ids: string[]) => Math.max(-1, ...ids.map((id) => book.units.findIndex((u) => u.id === id)));
        const here = idx(rows.filter((r) => r.area === area).flatMap((r) => r.entries.flatMap((e) => e.units ?? [])));
        const before = prev.ok ? idx(Object.entries(prev.byTextbook).filter(([t]) => findBookByName(books, t)?.id === book.id).flatMap(([, ids]) => ids)) : -1;
        const last = here >= 0 ? here : before;
        lines.push({
          area,
          book,
          start: Math.min(book.units.length - 1, last + 1),
          startNote:
            here >= 0 ? `이번 달 ${book.units[here]!.title}까지 넣어 둠` : before >= 0 ? `지난달 ${book.units[before]!.title}까지 함` : "처음부터",
        });
      }
      setAutoPlan(lines);
    } finally {
      setFilling(null);
    }
  }

  const autoPlanSlots: AutoPlanSlot[] = weeks.flatMap((w) =>
    Array.from({ length: sessions }, (_, i) => {
      const a = attendanceAt(w, i);
      return { week: w, index: i, label: sessionLabel(w, i), skip: a === "absent" || a === "holiday" ? ATTENDANCE_LABELS[a] : null };
    }),
  );

  /** 그 주 교재 칸 — 날짜 차례, 같은 날은 줄 차례 */
  function weekPrintCells(week: number): WeekPrintCell[] {
    const out: WeekPrintCell[] = [];
    const list = rows.filter((r) => r.week === week && !autoFillArea(r.area)).sort((a, b) => a.orderIndex - b.orderIndex);
    for (let i = 0; i < sessions; i++) {
      for (const r of list) {
        const ids = r.entries[i]?.units ?? [];
        if (ids.length) out.push({ area: r.area, textbook: r.textbook, index: i, label: sessionLabel(week, i), unitIds: ids });
      }
    }
    return out;
  }

  /** 그 주 단어 칸 — Day 가 적힌 칸마다 시험지 단추 */
  function weekVocab(week: number): { label: string; open: () => void }[] {
    const out: { label: string; open: () => void }[] = [];
    for (const r of rows.filter((x) => x.week === week && autoFillArea(x.area) === "vocab")) {
      r.entries.forEach((e, i) => {
        const days = plannedDaysOf(e.progress);
        if (days.length) out.push({ label: `${sessionLabel(week, i)} ${e.progress}`, open: () => void openVocabExam(r.textbook, days) });
      });
    }
    return out;
  }

  function applyAutoPlan(fills: AutoPlanFill[]) {
    setRows((prev) =>
      prev.map((r) => {
        const mine = fills.filter((f) => f.area === r.area && f.week === r.week);
        if (mine.length === 0) return r;
        return {
          ...r,
          entries: r.entries.map((x, k) => {
            const f = mine.find((m) => m.index === k);
            return f ? { ...x, units: f.unitIds, progress: describeUnits(f.unitIds) } : x;
          }),
        };
      }),
    );
    void fillHomework(fills);
    setAutoPlan(null);
    setMsg({ ok: true, text: `${fills.length}칸에 진도를 넣었어요. 저장을 눌러 주세요.` });
  }

  /** "Day 3, 4" → [3, 4] */
  function daysOf(text: string): number[] {
    if (!/^\s*day/i.test(text)) return [];
    return (text.match(/\d+/g) ?? []).map(Number).filter((n) => n > 0);
  }

  /**
   * 진도 칸을 고친다. 단어 줄에서 "Day 3, 4"처럼 고치면, 뒤 회차를 같은 묶음 크기로
   * 5,6 · 7,8 … 이어서 다시 매긴다. 선생님이 한 칸만 옮겨도 나머지가 따라온다.
   */
  function setProgressAt(week: number, area: string, index: number, text: string) {
    const days = daysOf(text);
    setRows((prev) => {
      const flat = weeks.flatMap((w) =>
        Array.from({ length: sessions }, (_, k) => ({ week: w, index: k })),
      );
      const at = flat.findIndex((f) => f.week === week && f.index === index);
      const per = days.length;
      let nextDay = days.length ? Math.max(...days) + 1 : 0;

      return prev.map((r) => {
        if (r.area !== area) return r;
        return {
          ...r,
          entries: r.entries.map((x, k) => {
            if (r.week === week && k === index) return { ...x, progress: text };
            if (per === 0 || at < 0) return x;
            const pos = flat.findIndex((f) => f.week === r.week && f.index === k);
            if (pos <= at) return x;
            // 원래 Day 로 적혀 있던 칸만 다시 매긴다
            if (daysOf(x.progress).length === 0) return x;
            const chunk = Array.from({ length: per }, (_, n) => nextDay + n);
            nextDay += per;
            return { ...x, progress: `Day ${chunk.join(", ")}` };
          }),
        };
      });
    });
  }

  /**
   * 배정된 듣기·단어를 일정표 회차에 깔아 넣는다. 지운 칸·줄도 다시 채운다(선생님 2026-12-24).
   * '듣기'·'영단어' 영역이 없으면 만들어서 넣는다. 단어는 적힌 칸을 두고 빈칸만 앞에 이어 채운다.
   */
  async function pullAssigned(kind: "listening" | "vocab") {
    setFilling(kind);
    setMsg(null);
    const shownDates: Record<string, string[]> = {};
    for (const w of weeks) shownDates[String(w)] = (dates[String(w)] ?? []).slice(0, sessions);
    const vocabArea = rows.find((x) => autoFillArea(x.area) === "vocab")?.area;
    const vocabRows = rows.filter((x) => x.area === vocabArea);
    try {
      const r = await loadAssignedPlan({
        studentId: student.id,
        year,
        month,
        sessionDates: shownDates,
        vocabDaysPerSession: vocabDays,
        kind,
        vocabNow: {
          textbook: vocabRows.find((x) => x.textbook.trim())?.textbook ?? "",
          cells: weeks.flatMap((week) =>
            Array.from({ length: sessions }, (_, index) => ({
              week,
              index,
              text: vocabRows.find((x) => x.week === week)?.entries[index]?.progress ?? "",
              skip: ["absent", "holiday"].includes(attendanceAt(week, index)),
            })),
          ),
        },
      });
      if (!r.ok) {
        setMsg({ ok: false, text: r.message });
        return;
      }

      setRows((prev) => {
        let next = [...prev];
        let order = areas.length;
        for (const fill of r.rows) {
          const target = next.find((row) => autoFillArea(row.area) === kind);
          const name = target?.area ?? fill.area;
          if (!target) {
            next = [
              ...next,
              ...weeks.map((week) => ({
                week,
                area: name,
                textbook: "",
                orderIndex: order,
                entries: Array.from({ length: sessions }, emptyEntry),
              })),
            ];
            order += 1;
          }
          next = next.map((row) => {
            if (row.area !== name) return row;
            return {
              ...row,
              textbook: fill.textbook || row.textbook,
              entries: row.entries.map((e, i) => {
                const cell = fill.cells.find((c) => c.week === row.week && c.index === i);
                return cell && cell.text.trim() ? { ...e, progress: cell.text } : e;
              }),
            };
          });
        }
        return next;
      });

      const filled = r.rows
        .map((f) => ({ area: f.area, n: f.cells.filter((c) => c.text.trim()).length }))
        .filter((f) => f.n > 0)
        .map((f) => `${f.area} ${f.n}칸`);
      setMsg({
        ok: true,
        text: filled.length ? `${filled.join(" · ")}을 채웠어요. 저장을 눌러 주세요.` : "새로 채울 빈칸이 없어요.",
      });
    } finally {
      setFilling(null);
    }
  }

  /** 배정하기 전에 지금 표를 저장한다 — 다른 학생에게는 저장된 표가 들어간다 */
  async function openAssign() {
    if (!plan) return;
    setBusy(true);
    const r = await savePlanAction({ planId: plan.id, sessionsPerWeek: sessions, rows: orderedRows(), sessionDates: dates, attendance });
    setBusy(false);
    if (!r.ok) {
      setMsg({ ok: false, text: r.message });
      return;
    }
    setAssigning(true);
  }

  /** 저장할 때 영역 차례(영단어·듣기 먼저)를 번호로 남긴다 — 리포트·학생 화면·인쇄가 같은 차례를 본다 */
  function orderedRows(): Row[] {
    return rows.map((r) => ({ ...r, orderIndex: Math.max(0, areas.indexOf(r.area)) }));
  }

  async function save() {
    if (!plan) return;
    setBusy(true);
    const r = await savePlanAction({
      planId: plan.id,
      sessionsPerWeek: sessions,
      rows: orderedRows(),
      sessionDates: dates,
      attendance,
    });
    setMsg({ ok: r.ok, text: r.message });
    setBusy(false);
  }

  if (!plan) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <p className="text-base font-bold text-slate-900">
          {year}년 {month}월 일정표가 아직 없어요.
        </p>
        <p className="mt-1 text-sm text-slate-500">지난달 일정표가 있으면 영역과 교재명을 그대로 가져와요.</p>
        <div className="mt-4 flex items-center justify-center gap-2">
          <label className="text-sm text-slate-600">
            주당 수업
            <select value={sessions} onChange={(e) => setSessions(Number(e.target.value))} className="ui-input ml-2 inline-block h-9 w-24">
              {[2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {n}회
                </option>
              ))}
            </select>
          </label>
          <Button onClick={create} disabled={busy}>
            {busy ? "만드는 중…" : "일정표 만들기"}
          </Button>
        </div>
        {msg ? <div className="mt-3"><Alert variant={msg.ok ? "success" : "error"}>{msg.text}</Alert></div> : null}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* 머리: 학생 정보 */}
      <div className="rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-sm">
          <b className="text-base text-slate-900">{student.name}</b>
          <span className="text-slate-600">{[student.school, student.schoolGrade].filter(Boolean).join(" ") || "학교 미입력"}</span>
          <span className="text-slate-600">{student.className ?? "반 없음"}{student.classTime ? ` · ${student.classTime}` : ""}</span>
          <span className="text-slate-500">본인 {student.phone ?? "-"} · 학부모 {student.parentPhone ?? "-"}</span>
          {student.enrolledOn ? <span className="text-slate-500">입학 {student.enrolledOn}</span> : null}
        </div>
      </div>

      {viewingThisMonth ? (
        <TodayStatusPanel
          key={student.id}
          studentId={student.id}
          studentName={student.name}
          academyName={academyName}
          homework={todayHomework}
          sessionLabel={todaySessionLabel}
          plan={todayPlan()}
          onLessonsChanged={() => {
            void loadPlanDoneStatus({ studentId: student.id, year, month, sessionDates: {} }).then((r) => {
              if (r.ok) setFacts(r.facts);
            });
          }}
        />
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-sm text-slate-600">
          주당 수업
          <select value={sessions} onChange={(e) => changeSessions(Number(e.target.value))} className="ui-input ml-2 inline-block h-9 w-24">
            {[2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                {n}회
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" onClick={() => void applyClassWeekdays()} disabled={filling !== null}>
            {filling === "요일" ? "채우는 중…" : "반 요일로 날짜 채우기"}
          </Button>
          <Button variant="secondary" onClick={() => void pullAssigned("listening")} disabled={filling !== null} title="배정된 듣기를 날짜에 맞춰 채워요. 지운 칸도 다시 채워져요.">
            {filling === "listening" ? "채우는 중…" : "듣기 채우기"}
          </Button>
          <div className="flex items-center gap-1">
            <Button variant="secondary" onClick={() => void pullAssigned("vocab")} disabled={filling !== null} title="적힌 칸은 두고 빈칸만 앞에 하던 Day에 이어서 채워요.">
              {filling === "vocab" ? "채우는 중…" : "단어 채우기"}
            </Button>
            <select value={vocabDays} onChange={(e) => setVocabDays(Number(e.target.value))} className="ui-input h-9 w-28" aria-label="단어 한 회차에 며칠 치">
              <option value={0}>지난달만큼</option>
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  회차당 {n}일
                </option>
              ))}
            </select>
          </div>
          <Button variant="secondary" onClick={() => void openAutoPlan()} disabled={filling !== null}>
            {filling === "배치" ? "여는 중…" : "진도 자동 배치"}
          </Button>
          <Button variant="secondary" onClick={() => void openAssign()} disabled={busy}>다른 학생에게도 배정</Button>
          <Button variant="secondary" onClick={() => setWeekPrint(todaySession?.week ?? weeks[0] ?? 1)}>이번 주 프린트</Button>
          <Button variant="secondary" onClick={addArea}>+ 영역 추가</Button>
          <Button onClick={save} disabled={busy}>{busy ? "저장 중…" : "저장"}</Button>
        </div>
      </div>

      {msg ? <Alert variant={msg.ok ? "success" : "error"}>{msg.text}</Alert> : null}

      {droppedWeeks.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600">
          <span>뺀 주차</span>
          {droppedWeeks.map((w) => (
            <button
              key={w}
              type="button"
              onClick={() => restoreWeek(w)}
              className="rounded border border-slate-300 bg-white px-2 py-0.5 text-xs font-semibold text-slate-600 hover:bg-white hover:text-brand-700"
            >
              {w}주 되돌리기
            </button>
          ))}
        </div>
      ) : null}

      {picking ? (
        <UnitPickerModal
          books={books}
          onPick={(text) => {
            patch(picking.week, picking.area, (r) => ({
              ...r,
              entries: r.entries.map((x, k) => (k === picking.index ? { ...x, progress: text } : x)),
            }));
            setPicking(null);
          }}
          onClose={() => setPicking(null)}
        />
      ) : null}

      {bookPicking ? (
        <BookPickerModal
          books={books}
          area={bookPicking}
          current={rows.find((r) => r.area === bookPicking)?.textbook ?? ""}
          onPick={(title) => {
            // 고른 책의 분류(문법·구문·독해·주간지)를 영역 이름으로도 넣는다(선생님 2026-12-14).
            // 같은 이름 영역이 이미 있으면 「독해 2」처럼 붙인다.
            const cat = books.find((b) => b.title === title)?.category ?? null;
            let nextArea = bookPicking;
            if (cat && cat !== bookPicking) {
              const others = new Set(areas.filter((a) => a !== bookPicking));
              nextArea = cat;
              for (let n = 2; others.has(nextArea); n++) nextArea = `${cat} ${n}`;
            }
            setRows((prev) =>
              prev.map((r) => (r.area === bookPicking ? { ...r, area: nextArea, textbook: title } : r)),
            );
            setBookPicking(null);
          }}
          onClose={() => setBookPicking(null)}
        />
      ) : null}

      {unitPicking ? (
        <CatalogUnitPicker
          book={unitPicking.book}
          label={`${sessionLabel(unitPicking.week, unitPicking.index)} · ${unitPicking.area}`}
          selected={rows.find((r) => r.week === unitPicking.week && r.area === unitPicking.area)?.entries[unitPicking.index]?.units ?? []}
          usedElsewhere={unitsUsedElsewhere(unitPicking.area, unitPicking.week, unitPicking.index)}
          onSave={(ids) => {
            setUnitsAt(unitPicking.week, unitPicking.area, unitPicking.index, ids);
            setUnitPicking(null);
          }}
          onClose={() => setUnitPicking(null)}
        />
      ) : null}

      {autoPlan ? (
        <AutoPlanModal
          lines={autoPlan}
          slots={autoPlanSlots}
          sessions={sessions}
          cumulative={cumulative}
          isFilled={(area, week, index) => {
            const e = rows.find((r) => r.area === area && r.week === week)?.entries[index];
            return Boolean(e && (e.progress.trim() || e.units?.length));
          }}
          onApply={applyAutoPlan}
          onClose={() => setAutoPlan(null)}
        />
      ) : null}

      {assigning ? (
        <AssignModal
          studentId={student.id}
          studentName={student.name}
          year={year}
          month={month}
          areas={areas}
          defaultAreas={areas.filter((a) => !autoFillArea(a) && rows.some((r) => r.area === a && r.entries.some((e) => e.progress.trim() || e.units?.length)))}
          onClose={() => setAssigning(false)}
        />
      ) : null}

      {weekPrint !== null ? (
        <WeekPrintModal
          week={weekPrint}
          weeks={weeks}
          cellsOf={weekPrintCells}
          vocabOf={weekVocab}
          studentName={student.name ?? ""}
          onWeek={setWeekPrint}
          onClose={() => setWeekPrint(null)}
        />
      ) : null}

      {materialsFor ? <MaterialsModal label={materialsFor.label} unitIds={materialsFor.unitIds} studentName={student.name ?? ""} onClose={() => setMaterialsFor(null)} /> : null}

      {weeks.map((week) => {
        /** 이 주의 줄마다 실제 기록과 이어지는 영역 — 회차 머리 요약·주차 합계에 쓴다 */
        const linkedRows = rows
          .filter((r) => r.week === week)
          .map((r) => ({ row: r, kind: rowKindOf(r.area, r.textbook, courseTitles) }))
          .filter((x): x is { row: Row; kind: PlanDoneArea } => x.kind !== null)
          .sort((a, b) => areas.indexOf(a.row.area) - areas.indexOf(b.row.area));
        const stateAt = (_kind: PlanDoneArea, row: Row, i: number): PlanDoneState | null => matchAt(row, i)?.state ?? null;
        /** 주차 합계: 지난 회차 중 했음 수 / 본 회차 수 */
        const weekTotals = linkedRows.map(({ row, kind }) => {
          let seen = 0;
          let ok = 0;
          for (let i = 0; i < sessions; i += 1) {
            const st = stateAt(kind, row, i);
            if (!st || st === "upcoming" || st === "none") continue;
            seen += 1;
            if (st === "done") ok += 1;
          }
          return { kind, area: row.area, seen, ok };
        });
        return (
        <section key={week} className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full min-w-[900px] border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 text-left text-xs font-bold text-slate-600">
                <th className="w-20 px-2 py-2">
                  <span className="block">{week}주</span>
                  {weekTotals.some((t) => t.seen > 0) ? (
                    <span className="mt-1 block space-y-0.5 text-[11px] font-normal text-slate-500">
                      {weekTotals
                        .filter((t) => t.seen > 0)
                        .map((t) => (
                          <span key={t.area} className="block whitespace-nowrap">
                            {AREA_SHORT[t.kind]}{" "}
                            <b className={t.ok === t.seen ? "text-emerald-700" : t.ok === 0 ? "text-rose-700" : "text-amber-700"}>
                              {t.ok}/{t.seen}
                            </b>
                          </span>
                        ))}
                    </span>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => removeWeek(week)}
                    title="이 주차를 표에서 뺍니다"
                    className="mt-1 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] font-semibold text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    주차 빼기
                  </button>
                </th>
                <th className="w-32 px-2 py-2">영역</th>
                <th className="w-56 px-2 py-2">교재명</th>
                {Array.from({ length: sessions }, (_, i) => (
                  <th key={i} className="px-2 py-2">
                    <span className="block">
                      {i + 1}회차
                      {weekdayOf(dates[String(week)]?.[i] ?? "") ? (
                        <span className="ml-1 text-brand-600">({weekdayOf(dates[String(week)]?.[i] ?? "")})</span>
                      ) : null}
                      {holidayNameOf(dates[String(week)]?.[i] ?? "") ? (
                        <span className="ml-1 font-normal text-rose-500">
                          {holidayNameOf(dates[String(week)]?.[i] ?? "")}
                        </span>
                      ) : null}
                    </span>
                    <input
                      type="date"
                      value={dates[String(week)]?.[i] ?? ""}
                      onChange={(e) =>
                        setDates((prev) => {
                          const list = [...(prev[String(week)] ?? [])];
                          list[i] = e.target.value;
                          return { ...prev, [String(week)]: list };
                        })
                      }
                      className="ui-input mt-1 h-7 w-[9.5rem] text-xs font-normal"
                    />
                    {linkedRows.some(({ row, kind }) => {
                      const st = stateAt(kind, row, i);
                      return st && st !== "none";
                    }) ? (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {linkedRows.map(({ row, kind }) => {
                          const st = stateAt(kind, row, i);
                          if (!st || st === "none") return null;
                          return (
                            <span key={row.area} className={`rounded-full border px-1.5 py-px text-[10px] font-semibold ${STATE_PILL[st]}`}>
                              {AREA_SHORT[kind]} {STATE_MARK[st] || "·"}
                            </span>
                          );
                        })}
                      </div>
                    ) : null}
                    <div className="mt-1 flex flex-wrap gap-0.5">
                      {(Object.keys(ATTENDANCE_LABELS) as Array<keyof typeof ATTENDANCE_LABELS>).map((key) => {
                        const on = attendanceAt(week, i) === key;
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => setAttendanceAt(week, i, on ? "" : key)}
                            title={
                              key === "absent" || key === "holiday"
                                ? `${ATTENDANCE_LABELS[key]}로 두면 이 회차의 진도·숙제가 다음 회차로 넘어가요`
                                : ATTENDANCE_LABELS[key]
                            }
                            className={`h-6 min-w-[2.6rem] flex-1 rounded border text-[11px] font-semibold transition ${
                              on
                                ? key === "absent"
                                  ? "border-rose-500 bg-rose-50 text-rose-700"
                                  : key === "late"
                                    ? "border-amber-500 bg-amber-50 text-amber-700"
                                    : key === "makeup"
                                      ? "border-violet-500 bg-violet-50 text-violet-700"
                                      : key === "holiday"
                                        ? "border-slate-500 bg-slate-100 text-slate-700"
                                        : "border-emerald-500 bg-emerald-50 text-emerald-700"
                                : "border-slate-200 bg-white text-slate-400 hover:bg-slate-50"
                            }`}
                          >
                            {ATTENDANCE_LABELS[key]}
                          </button>
                        );
                      })}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {areas.map((area) => {
                const row = rows.find((r) => r.week === week && r.area === area);
                if (!row) return null;
                return (
                  <tr key={area} className="border-t border-slate-100 align-top">
                    <td className="px-2 py-2 text-xs text-slate-400">{week === weeks[0] ? "" : ""}</td>
                    <td className="p-1">
                      {week === weeks[0] ? (
                        <div className="flex items-center gap-1">
                          <AreaNameInput
                            value={row.area}
                            taken={areas.filter((a) => a !== area)}
                            onCommit={(next) => renameArea(area, next)}
                          />
                          <button type="button" onClick={() => removeArea(area)} className="px-1 text-slate-300 hover:text-red-600" title="영역 빼기">
                            ✕
                          </button>
                        </div>
                      ) : (
                        <span className="px-1 text-slate-700">{row.area}</span>
                      )}
                    </td>
                    <td className="p-1">
                      {week === weeks[0] ? (
                        <div className="flex items-center gap-1">
                          <input value={row.textbook} onChange={(e) => setTextbook(area, e.target.value)} className="ui-input h-8 min-w-0 flex-1 text-sm" placeholder="교재명" />
                          {autoFillArea(area) ? null : (
                            <button
                              type="button"
                              onClick={() => setBookPicking(area)}
                              title="교재 고르기"
                              className="h-8 shrink-0 rounded-md border border-slate-200 px-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                            >
                              고르기
                            </button>
                          )}
                        </div>
                      ) : (
                        <span className="px-1 text-slate-500">{row.textbook}</span>
                      )}
                    </td>
                    {row.entries.map((entry, i) => {
                      const kind = autoFillArea(area);
                      const book = kind ? null : findBookByName(books, row.textbook);
                      const chosen = kind ? [] : (entry.units ?? []);
                      const tags = cumulativeTags(book, chosen);
                      const linked = kind !== null;
                      // 듣기·단어 영역이면 그 회차에 실제로 했는지, 강좌와 이어진 줄이면 본 영상을 진도 아래에 붙인다
                      const doneKind: PlanDoneArea | null = rowKindOf(area, row.textbook, courseTitles);
                      const doneCell = doneKind ? matchAt(row, i) : null;
                      const cellState = doneCell?.state ?? null;
                      // 강좌 줄은 영상 기록이 없는 게 흔해(수업에서 듣는다) 「안 함」이어도 바탕은 안 칠하고 글만 빨갛게 둔다
                      return (
                      <td key={i} className={`p-1 ${cellState && !(doneKind === "course" && cellState === "missing") ? STATE_CELL[cellState] : ""}`}>
                        <div className="space-y-1">
                          <div className="flex items-center gap-1">
                            {chosen.length > 0 ? (
                              <div className="flex min-h-8 min-w-0 flex-1 flex-wrap items-center gap-1 rounded-md border border-slate-200 bg-white px-1.5 py-1">
                                {chosen.map((id) => (
                                  <span key={id} className="rounded border border-brand-200 bg-brand-50 px-1.5 text-[11px] font-semibold leading-5 text-brand-700">
                                    {unitById.get(id)?.title ?? "지운 단원"}
                                  </span>
                                ))}
                                {tags.map((t) => (
                                  <span key={t} className="rounded border border-amber-300 bg-amber-50 px-1.5 text-[11px] font-bold leading-5 text-amber-700">{t}</span>
                                ))}
                                <button
                                  type="button"
                                  onClick={() => setUnitsAt(week, area, i, [])}
                                  title="단원을 빼고 글자로 적기"
                                  className="ml-auto px-0.5 text-xs text-slate-300 hover:text-rose-600"
                                >
                                  ✕
                                </button>
                              </div>
                            ) : (
                              <input
                                value={entry.progress}
                                onChange={(e) => setProgressAt(week, area, i, e.target.value)}
                                className="ui-input h-8 flex-1 text-sm"
                                placeholder={linked ? "계획" : "학습진도"}
                              />
                            )}
                            {kind === "vocab" && plannedDaysOf(entry.progress).length > 0 ? (
                              <button
                                type="button"
                                onClick={() => openVocabExam(row.textbook, plannedDaysOf(entry.progress))}
                                title={`${entry.progress} 단어 시험지 뽑기`}
                                className="h-8 shrink-0 rounded-md border border-slate-200 px-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                              >
                                시험지
                              </button>
                            ) : null}
                            {linked ? null : (
                              <button
                                type="button"
                                onClick={() =>
                                  book?.catalogKey
                                    ? setUnitPicking({ week, area, index: i, book })
                                    : setPicking({ week, area, index: i })
                                }
                                title="교재 목차에서 고르기"
                                className="h-8 shrink-0 rounded-md border border-slate-200 px-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                              >
                                목차
                              </button>
                            )}
                            {chosen.length > 0 ? (
                              <button
                                type="button"
                                onClick={() => setMaterialsFor({ label: `${sessionLabel(week, i)} · ${area}`, unitIds: chosen })}
                                title="이 단원 테스트지·학습지 뽑기"
                                className="h-8 shrink-0 rounded-md border border-brand-300 bg-brand-50 px-2 text-xs font-semibold text-brand-700 hover:bg-brand-100"
                              >
                                자료
                              </button>
                            ) : null}
                          </div>
                          {chosen.length > 0 ? (
                            /* 단원을 골라도 진도 글은 선생님이 고칠 수 있다 — 학생 화면에 이 글이 그대로 나간다(선생님 2026-12-14) */
                            <textarea
                              value={entry.progress}
                              onChange={(e) =>
                                patch(week, area, (r) => ({
                                  ...r,
                                  entries: r.entries.map((x, k) => (k === i ? { ...x, progress: e.target.value } : x)),
                                }))
                              }
                              rows={3}
                              className="ui-input min-h-[3.5rem] w-full resize-y py-1 text-xs leading-snug"
                              placeholder="학습진도"
                              title="학생 화면에 나가는 진도 글 — 고쳐도 돼요"
                            />
                          ) : null}
                          {doneCell ? <ActualLine cell={doneCell} /> : null}
                          {linked ? null : (
                          <input
                            value={entry.homework}
                            onChange={(e) =>
                              patch(week, area, (r) => ({
                                ...r,
                                entries: r.entries.map((x, k) => (k === i ? { ...x, homework: e.target.value } : x)),
                              }))
                            }
                            className="ui-input h-8 text-sm"
                            placeholder="숙제"
                          />
                          )}
                          <input
                            value={entry.note}
                            onChange={(e) =>
                              patch(week, area, (r) => ({
                                ...r,
                                entries: r.entries.map((x, k) => (k === i ? { ...x, note: e.target.value } : x)),
                              }))
                            }
                            className="ui-input h-8 text-sm"
                            placeholder="특이사항"
                          />
                          <CheckButtons
                            value={entry.check}
                            auto={Boolean(entry.auto)}
                            onPick={(next) =>
                              patch(week, area, (r) => ({
                                ...r,
                                // 선생님이 고른 값은 손으로 찍은 것 — 저절로 바뀌지 않는다
                                entries: r.entries.map((x, k) => (k === i ? { ...x, check: next, auto: false } : x)),
                              }))
                            }
                          />
                        </div>
                      </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
        );
      })}
    </div>
  );
}

/**
 * 영역 이름 칸. 영역 이름이 줄을 가르는 열쇠라 한 글자마다 바꾸면 칸이 다시 그려져
 * 한글이 끊기고 커서가 빠졌다(선생님 2026-12-14). 칸 안에서는 따로 들고 있다가
 * 칸을 벗어나거나 Enter를 누를 때 한 번에 바꾼다. 비우거나 다른 영역과 같은 이름이면 되돌린다.
 */
function AreaNameInput({
  value,
  taken,
  onCommit,
}: {
  value: string;
  taken: string[];
  onCommit: (next: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  const commit = () => {
    let next = draft.trim();
    if (!next || next === value) {
      setDraft(value);
      return;
    }
    // 같은 이름 영역이 있으면 되돌리지 않고 「독해 2」처럼 붙인다 — 되돌리면 입력이 안 되는 것처럼 보였다(선생님 2026-12-14)
    const base = next;
    for (let n = 2; taken.includes(next); n++) next = `${base} ${n}`;
    setDraft(next);
    onCommit(next);
  };
  return (
    <input
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter" && !e.nativeEvent.isComposing) (e.target as HTMLInputElement).blur();
      }}
      className="ui-input h-8 text-sm"
    />
  );
}
