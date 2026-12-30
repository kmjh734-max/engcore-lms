"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { LessonDoneDialog } from "@/components/progress/LessonDoneDialog";
import { Button } from "@/components/ui/Button";
import {
  SingleKakaoNudgeDialog,
  useKakaoPreload,
  type KakaoNudge,
} from "@/components/learning-status/SequentialKakaoNudgeDialog";
import { toPublicShareUrl } from "@/lib/kakao/share-url";
import {
  buildTodayNudgeMessage,
  todayLabelOf,
  type TodayNudgeHomework,
  type TodayNudgeRecipient,
} from "@/lib/study-plan/build-today-nudge-message";
import { HOMEWORK_CHECK_LABELS, type HomeworkCheck } from "@/lib/study-plan";
import type { PlanDoneState } from "@/lib/study-plan/plan-done";
import { undoneForNudge, type PlanTodayItem } from "@/lib/study-plan/today-plan";

export type { PlanTodayItem } from "@/lib/study-plan/today-plan";
import {
  TODAY_STUDY_KIND_LABELS,
  type TodayStudyKind,
  type TodayStudyItem,
  type TodayStudyState,
  type TodayStudyStatus,
} from "@/lib/study-plan/today-status";

const STATE_LOOK_BASE: Record<TodayStudyState, { text: string; className: string }> = {
  done: { text: "했음", className: "border-emerald-300 bg-emerald-50 text-emerald-700" },
  partial: { text: "덜 함", className: "border-amber-300 bg-amber-50 text-amber-700" },
  missing: { text: "안 함", className: "border-rose-300 bg-rose-50 text-rose-700" },
  none: { text: "할 것 없음", className: "border-slate-200 bg-white text-slate-400" },
};

const PLAN_LOOK: Record<PlanDoneState, { text: string; className: string }> = {
  done: STATE_LOOK_BASE.done,
  partial: STATE_LOOK_BASE.partial,
  missing: STATE_LOOK_BASE.missing,
  upcoming: { text: "할 차례", className: "border-slate-300 bg-white text-slate-600" },
  none: STATE_LOOK_BASE.none,
};

function PlanPill({ item }: { item: PlanTodayItem }) {
  const st = item.match.state;
  const look = st === "upcoming" && item.match.doneCount > 0 ? { text: "하는 중", className: STATE_LOOK_BASE.partial.className } : PLAN_LOOK[st];
  return (
    <span className={`inline-flex h-6 shrink-0 items-center rounded-md border px-1.5 text-[11px] font-semibold ${look.className}`}>
      {look.text}
    </span>
  );
}

/** 진도표 칸 한 줄 — 마우스를 올리면 칸에 적힌 것 하나하나의 기록 */
function PlanLine({ item }: { item: PlanTodayItem }) {
  return (
    <li tabIndex={0} className="group relative flex items-start gap-2 px-3 py-2 text-sm outline-none hover:bg-slate-50 focus:bg-slate-50">
      <span className="w-12 shrink-0 truncate pt-0.5 text-xs font-bold text-slate-500" title={item.area}>
        {item.area}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-slate-800" title={item.progress}>
          {item.progress}
        </span>
        <span className="block text-xs text-slate-500">{item.match.text}</span>
      </span>
      <PlanPill item={item} />
      {item.match.details.length > 0 ? (
        <div
          role="tooltip"
          className="pointer-events-none absolute left-2 right-2 top-full z-20 hidden rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-700 shadow-lg group-hover:block group-focus:block"
        >
          <p className="mb-1 font-bold text-slate-900">
            {item.when} · {item.area}
          </p>
          <ul className="space-y-0.5">
            {item.match.details.map((line, i) => (
              <li key={i} className="flex gap-1.5">
                <span className="text-slate-400">·</span>
                <span className="min-w-0 break-words">{line}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </li>
  );
}

/** 일정표에 적어 둔 이번 회차 숙제 한 줄 — 영역 이름 · 숙제 글 · 선생님이 찍은 확인 */
export interface SessionHomework extends TodayNudgeHomework {
  check: HomeworkCheck;
}

const CHECK_TONE: Record<Exclude<HomeworkCheck, "">, string> = {
  none: "border-rose-300 bg-rose-50 text-rose-700",
  weak: "border-amber-300 bg-amber-50 text-amber-700",
  done: "border-emerald-300 bg-emerald-50 text-emerald-700",
};

function StatePill({ state }: { state: TodayStudyState }) {
  const look = STATE_LOOK_BASE[state];
  return (
    <span className={`inline-flex h-6 shrink-0 items-center rounded-md border px-1.5 text-[11px] font-semibold ${look.className}`}>
      {look.text}
    </span>
  );
}

/**
 * 「오늘 학습 현황」 — 일정표 머리 아래에 붙는다.
 *
 * 선생님 요청(2026-10-23): 오늘 학생 숙제가 제대로 이행됐는지 단어·듣기·강좌 현황이
 * 같이 나오고, 안 했으면 카톡으로 알림을 보낼 수 있게.
 *
 * 왼쪽은 실제 기록(단어·듣기·강좌), 오른쪽은 일정표에 적어 둔 이번 회차 숙제.
 * 알림은 다른 현황 화면과 같은 카카오톡 공유 창을 쓴다 — 받는 분은 선생님이 창에서 고른다.
 */
export function TodayStatusPanel({
  studentId,
  studentName,
  academyName,
  homework,
  sessionLabel,
  plan,
  onLessonsChanged,
}: {
  studentId: string;
  studentName: string;
  academyName?: string;
  /** 일정표에서 오늘이 속한 회차의 숙제 — 회차 날짜가 없으면 null */
  homework: SessionHomework[] | null;
  /** "10/22 (수) 회차" */
  sessionLabel: string | null;
  /**
   * 진도표와 맞춘 것 — 이번 회차 칸들과 지난 회차에 덜 한 칸들(2026-12-16).
   * 있으면 왼쪽은 이것을 먼저 보이고, 진도표에 없는 영역만 「오늘 한 것」으로 붙인다.
   */
  plan?: { current: PlanTodayItem[]; past: PlanTodayItem[] } | null;
  /** 강의를 손으로 완료 표시했다 — 진도표 칸도 기록을 다시 읽는다 */
  onLessonsChanged?: () => void;
}) {
  const [lessonsOpen, setLessonsOpen] = useState(false);
  const [status, setStatus] = useState<TodayStudyStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [recipient, setRecipient] = useState<TodayNudgeRecipient>("student");
  const [open, setOpen] = useState(false);
  useKakaoPreload();

  /** 진도표 칸이 이미 다루는 영역 — 이것은 따로 읽지 않는다(듣기 기록 읽기가 느리다) */
  const planKindsKey = [...new Set((plan?.current ?? []).map((p) => p.kind))].sort().join(",");

  // 서버 함수 대신 보통 주소로 읽는다 — 도는 동안 학생 바꾸기·메뉴 이동이 막히지 않게(2026-12-17)
  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/study-plans/today?student=${encodeURIComponent(studentId)}${planKindsKey ? `&skip=${planKindsKey}` : ""}`,
        { signal, cache: "no-store" },
      );
      const r = (await res.json()) as { ok: true; status: TodayStudyStatus } | { ok: false; message: string };
      if (r.ok) setStatus(r.status);
      else setError(r.message);
    } catch (e) {
      if ((e as { name?: string })?.name === "AbortError") return;
      setError("오늘 현황을 읽지 못했어요.");
    }
    setLoading(false);
  }, [studentId, planKindsKey]);

  useEffect(() => {
    const ctl = new AbortController();
    void load(ctl.signal);
    return () => ctl.abort();
  }, [load]);

  /** 진도표 칸이 이미 다루는 영역(단어·듣기·강좌)은 「오늘 한 것」 줄을 따로 안 띄운다 */
  const planKinds = useMemo(() => new Set((plan?.current ?? []).map((p) => p.kind)), [plan]);
  const looseItems = useMemo(() => (status?.items ?? []).filter((i) => !planKinds.has(i.kind)), [status, planKinds]);
  const undone = useMemo(() => undoneForNudge(plan ?? null, status?.items ?? []), [plan, status]);
  const hwLines = useMemo(() => (homework ?? []).filter((h) => h.homework.trim()), [homework]);

  const nudge = useMemo<KakaoNudge | null>(() => {
    if (!status) return null;
    if (undone.length === 0 && hwLines.length === 0) return null;
    const studyUrl = toPublicShareUrl("/student");
    const day = todayLabelOf(status.todayIso);
    return {
      message: buildTodayNudgeMessage({
        studentName,
        recipient,
        undone,
        homework: hwLines,
        todayIso: status.todayIso,
        studyUrl,
        ...(academyName ? { academyName } : {}),
      }),
      share: {
        studentName,
        periodLabel: day,
        shareUrl: studyUrl,
        feedTitle: `${studentName} 학생 오늘 학습 안내`,
        feedDescription:
          undone.length > 0
            ? `${day} 안 한 학습 ${undone.map((i) => TODAY_STUDY_KIND_LABELS[i.kind]).join("·")}`
            : `${day} 숙제 안내`,
        buttonTitle: "학습 바로가기",
      },
    };
  }, [status, undone, hwLines, studentName, recipient, academyName]);

  const dayLabel = status ? todayLabelOf(status.todayIso) : "오늘";

  return (
    <section className="rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-slate-900">
          오늘 학습 현황 <span className="font-normal text-slate-500">· {dayLabel}</span>
        </h3>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex overflow-hidden rounded-lg border border-slate-200 text-xs font-semibold">
            {(["student", "parent"] as TodayNudgeRecipient[]).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRecipient(r)}
                className={`px-2.5 py-1.5 transition ${
                  recipient === r ? "bg-slate-900 text-white" : "bg-white text-slate-500 hover:bg-slate-50"
                }`}
              >
                {r === "student" ? "학생에게" : "학부모께"}
              </button>
            ))}
          </div>
          <Button variant="secondary" size="sm" onClick={() => void load()} disabled={loading}>
            {loading ? "읽는 중…" : "새로 고침"}
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setLessonsOpen(true)}>
            강의 완료 표시
          </Button>
          <Button size="sm" onClick={() => setOpen(true)} disabled={!status}>
            카카오톡 알림
          </Button>
        </div>
      </div>

      {error ? <p className="mt-2 text-sm text-rose-600">{error}</p> : null}

      <div className="mt-3 grid gap-3 md:grid-cols-2">
        {/* 실제 기록 — 진도표 칸과 맞춘 것이 먼저, 진도표에 없는 영역은 오늘 한 것 */}
        <div className="space-y-2">
          {plan && plan.current.length > 0 ? (
            <div className="rounded-xl border border-slate-200">
              <p className="px-3 pt-2 text-xs font-bold text-slate-500">
                진도표 이번 회차{sessionLabel ? <span className="font-normal"> · {sessionLabel}</span> : null}
              </p>
              <ul className="divide-y divide-slate-100">
                {plan.current.map((p) => (
                  <PlanLine key={p.key} item={p} />
                ))}
              </ul>
            </div>
          ) : null}
          {plan && plan.past.length > 0 ? (
            <div className="rounded-xl border border-slate-200">
              <p className="px-3 pt-2 text-xs font-bold text-rose-600">지난 회차에 덜 한 것</p>
              <ul className="divide-y divide-slate-100">
                {plan.past.map((p) => (
                  <PlanLine key={p.key} item={{ ...p, area: `${p.when} ${p.area}` }} />
                ))}
              </ul>
            </div>
          ) : null}
        {/* 실제 기록 */}
        {looseItems.length > 0 || !status ? (
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
          {plan && plan.current.length > 0 ? <li className="px-3 pt-2 text-xs font-bold text-slate-500">오늘 한 것</li> : null}
          {status
            ? looseItems.map((item: TodayStudyItem) => (
                /*
                 * 마우스를 올리면(또는 탭으로 고르면) 무엇을 어디까지 했는지 자세한 줄이 뜬다.
                 * 선생님 요청(2026-10-23): 요약은 그대로 두고 올리면 구체적으로 보이게.
                 */
                <li
                  key={item.kind}
                  tabIndex={0}
                  className="group relative flex items-start gap-2 px-3 py-2 text-sm outline-none hover:bg-slate-50 focus:bg-slate-50"
                >
                  <span className="w-8 shrink-0 pt-0.5 text-xs font-bold text-slate-500">
                    {TODAY_STUDY_KIND_LABELS[item.kind]}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-slate-800">{item.title}</span>
                    {item.detail ? <span className="block text-xs text-slate-500">{item.detail}</span> : null}
                  </span>
                  <StatePill state={item.state} />
                  {item.details.length > 0 ? (
                    <div
                      role="tooltip"
                      className="pointer-events-none absolute left-2 right-2 top-full z-20 hidden rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-700 shadow-lg group-hover:block group-focus:block"
                    >
                      <p className="mb-1 font-bold text-slate-900">
                        {TODAY_STUDY_KIND_LABELS[item.kind]} · 어디까지 했나
                      </p>
                      <ul className="space-y-0.5">
                        {item.details.map((line, i) => (
                          <li key={i} className="flex gap-1.5">
                            <span className="text-slate-400">·</span>
                            <span className="min-w-0 break-words">{line}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </li>
              ))
            : (["vocab", "listening", "course"] as const).filter((k) => !planKinds.has(k)).map((k) => (
                <li key={k} className="flex items-center gap-2 px-3 py-2 text-sm text-slate-400">
                  <span className="w-8 shrink-0 text-xs font-bold text-slate-500">{TODAY_STUDY_KIND_LABELS[k]}</span>
                  {loading ? "읽는 중…" : "-"}
                </li>
              ))}
        </ul>
        ) : null}
        </div>

        {/* 일정표에 적어 둔 숙제 */}
        <div className="rounded-xl border border-slate-200 px-3 py-2 text-sm">
          <p className="text-xs font-bold text-slate-500">
            일정표 숙제{sessionLabel ? <span className="font-normal"> · {sessionLabel}</span> : null}
          </p>
          {homework === null ? (
            <p className="mt-1 text-xs text-slate-400">회차 날짜를 넣으면 오늘이 속한 회차의 숙제가 여기 보여요.</p>
          ) : homework.length === 0 ? (
            <p className="mt-1 text-xs text-slate-400">이 회차에 적어 둔 숙제가 없어요.</p>
          ) : (
            <ul className="mt-1 space-y-1">
              {homework.map((h) => (
                <li key={h.area} className="flex items-start gap-2">
                  <span className="w-12 shrink-0 truncate text-xs font-semibold text-slate-600" title={h.area}>
                    {h.area}
                  </span>
                  <span className={`min-w-0 flex-1 ${h.homework.trim() ? "text-slate-800" : "text-slate-400"}`}>
                    {h.homework.trim() || "-"}
                  </span>
                  {h.check ? (
                    <span className={`inline-flex h-6 shrink-0 items-center rounded-md border px-1.5 text-[11px] font-semibold ${CHECK_TONE[h.check]}`}>
                      {HOMEWORK_CHECK_LABELS[h.check]}
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {lessonsOpen ? (
        <LessonDoneDialog
          studentId={studentId}
          studentName={studentName}
          onClose={(changed) => {
            setLessonsOpen(false);
            if (!changed) return;
            void load();
            onLessonsChanged?.();
          }}
        />
      ) : null}
      {open ? (
        <SingleKakaoNudgeDialog
          title={recipient === "student" ? `${studentName} 학생에게 알림` : `${studentName} 학부모께 알림`}
          description={
            undone.length > 0
              ? `${dayLabel} 안 한 학습 ${undone.map((i) => TODAY_STUDY_KIND_LABELS[i.kind]).join(" · ")}`
              : `${dayLabel} 온라인 학습은 다 했어요`
          }
          nudge={nudge}
          emptyText={`${dayLabel} 온라인 학습을 다 했고 적어 둔 숙제도 없어요. 보낼 알림이 없어요.`}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </section>
  );
}
