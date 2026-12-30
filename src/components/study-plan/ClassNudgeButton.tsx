"use client";

import { useMemo, useState } from "react";
import { saveLessonDone } from "@/components/progress/LessonDoneDialog";
import { Button } from "@/components/ui/Button";
import {
  KakaoNudgeDialogFrame,
  SequentialKakaoNudgeDialog,
  useKakaoPreload,
  type KakaoNudgeItem,
} from "@/components/learning-status/SequentialKakaoNudgeDialog";
import { toPublicShareUrl } from "@/lib/kakao/share-url";
import { buildTodayNudgeMessage, todayLabelOf, type TodayNudgeRecipient } from "@/lib/study-plan/build-today-nudge-message";
import { TODAY_STUDY_KIND_LABELS } from "@/lib/study-plan/today-status";
import type { ClassNudgeStudent } from "@/lib/study-plan/today-plan";

type Loaded = { todayIso: string; students: ClassNudgeStudent[] };

/** 같은 강의·단어장이 여러 칸에 있으면 한 줄로(선생님 2026-12-23) */
function sameOnce(undone: ClassNudgeStudent["undone"]): ClassNudgeStudent["undone"][] {
  const m = new Map<string, ClassNudgeStudent["undone"]>();
  for (const u of undone) {
    const k = `${u.kind}|${u.title}`;
    m.set(k, [...(m.get(k) ?? []), u]);
  }
  return [...m.values()];
}

function kindsOf(s: ClassNudgeStudent): string {
  return [...new Set(s.undone.map((i) => TODAY_STUDY_KIND_LABELS[i.kind]))].join("·");
}

/**
 * 학습일정표 「반 전체 알림」 — 반 학생 중 오늘까지 할 듣기·단어·강의를 안 한 학생에게 차례로 카톡.
 * 듣기학습 현황의 「알림 보내기」와 같은 창을 쓴다(선생님 2026-12-17).
 */
export function ClassNudgeButton({
  className,
  students,
  academyName,
}: {
  className: string;
  students: { id: string; name: string }[];
  academyName?: string;
}) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<Loaded | null>(null);
  const [recipient, setRecipient] = useState<TodayNudgeRecipient | null>(null);
  useKakaoPreload();

  async function start() {
    setOpen(true);
    setRecipient(null);
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(`/api/study-plans/nudge?students=${students.map((s) => s.id).join(",")}`, { cache: "no-store" });
      const r = (await res.json()) as ({ ok: true } & Loaded) | { ok: false; message: string };
      if (r.ok) setData({ todayIso: r.todayIso, students: r.students });
      else setError(r.message);
    } catch {
      setError("학생 현황을 읽지 못했어요.");
    }
    setLoading(false);
  }

  const [marking, setMarking] = useState<string | null>(null);
  /** 「완료」 — 그 진도표 칸에 완료를 찍고 알림에서 뺀다(선생님 2026-12-23) */
  async function markDone(studentId: string, us: ClassNudgeStudent["undone"]) {
    const plans = us.flatMap((u) => (u.plan ? [u.plan] : []));
    const lessonIds = us.flatMap((u) => (!u.plan && u.lessonId ? [u.lessonId] : []));
    if (plans.length + lessonIds.length === 0) return;
    setMarking(`${studentId}|${us[0]!.kind}|${us[0]!.title}`);
    try {
      for (const id of lessonIds) await saveLessonDone(studentId, id, true);
      for (const plan of plans) {
        const res = await fetch("/api/study-plans/nudge", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(plan),
        });
        const r = (await res.json()) as { ok: boolean; message?: string };
        if (!r.ok) throw new Error(r.message ?? "저장하지 못했어요.");
      }
      setData((d) =>
        d
          ? {
              ...d,
              students: d.students.map((s) =>
                s.id !== studentId
                  ? s
                  : { ...s, undone: s.undone.filter((x) => !us.includes(x)) },
              ),
            }
          : d,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "저장하지 못했어요.");
    }
    setMarking(null);
  }

  function close() {
    setOpen(false);
    setRecipient(null);
  }

  const behind = useMemo(() => (data?.students ?? []).filter((s) => s.undone.length > 0), [data]);
  const allDone = useMemo(() => (data?.students ?? []).filter((s) => s.undone.length === 0 && !s.error), [data]);
  const failed = useMemo(() => (data?.students ?? []).filter((s) => s.error), [data]);

  const items = useMemo<KakaoNudgeItem[]>(() => {
    if (!data || !recipient) return [];
    const studyUrl = toPublicShareUrl("/student");
    const day = todayLabelOf(data.todayIso);
    return behind.map((s) => ({
      id: s.id,
      name: s.name,
      sub: `안 한 것 ${s.undone.length}개 · ${kindsOf(s)}`,
      message: buildTodayNudgeMessage({
        studentName: s.name,
        recipient,
        undone: s.undone,
        homework: s.homework,
        todayIso: data.todayIso,
        studyUrl,
        ...(academyName ? { academyName } : {}),
      }),
      share: {
        studentName: s.name,
        periodLabel: day,
        shareUrl: studyUrl,
        feedTitle: `${s.name} 학생 오늘 학습 안내`,
        feedDescription: `${day} 안 한 학습 ${kindsOf(s)}`,
        buttonTitle: "학습 바로가기",
      },
    }));
  }, [data, recipient, behind, academyName]);

  return (
    <>
      <button
        type="button"
        onClick={() => void start()}
        className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
      >
        반 전체 알림 ({students.length}명)
      </button>

      {open && recipient && items.length > 0 ? (
        <SequentialKakaoNudgeDialog
          groups={[{ items }]}
          onClose={close}
          title={recipient === "student" ? `${className} · 학생에게 알림` : `${className} · 학부모께 알림`}
          description={
            recipient === "student"
              ? "학생마다 따로 보내요. 카카오톡 창에서 그 학생을 골라 보내면 다음 학생으로 넘어가요."
              : "학생마다 따로 보내요. 카카오톡 창에서 그 학생의 학부모를 골라 보내면 다음 학생으로 넘어가요."
          }
        />
      ) : open ? (
        <KakaoNudgeDialogFrame
          title={`${className} · 오늘 학습 알림`}
          description="진도표 칸(듣기·단어·강의)과 실제 기록을 맞춰 안 한 학생만 골랐어요. 했는데 기록이 없으면 「완료」를 눌러 빼 주세요. 보내기 전에 문구도 고칠 수 있어요."
          onClose={close}
          footer={
            behind.length > 0 ? (
              <div className="flex justify-end gap-2">
                <Button variant="secondary" onClick={() => setRecipient("student")}>
                  학생에게 보내기
                </Button>
                <Button onClick={() => setRecipient("parent")}>학부모께 보내기</Button>
              </div>
            ) : (
              <div className="flex justify-end">
                <Button variant="secondary" onClick={close}>
                  닫기
                </Button>
              </div>
            )
          }
        >
          {loading ? (
            <p className="py-6 text-center text-sm text-slate-500">반 학생 {students.length}명의 기록을 읽는 중…</p>
          ) : error ? (
            <p className="py-6 text-center text-sm text-rose-600">{error}</p>
          ) : data ? (
            <div className="space-y-4 text-sm">
              <section>
                <p className="mb-2 text-xs font-semibold text-slate-500">
                  안 한 것이 있는 학생 · {behind.length}명
                </p>
                {behind.length === 0 ? (
                  <p className="text-slate-500">모두 다 했어요. 보낼 알림이 없어요.</p>
                ) : (
                  <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                    {behind.map((s) => (
                      <li key={s.id} className="px-3 py-2">
                        <div className="flex items-center justify-between gap-2">
                          <b className="text-slate-900">{s.name}</b>
                          <span className="text-xs text-rose-600">{kindsOf(s)}</span>
                        </div>
                        <ul className="mt-1 space-y-1 text-xs text-slate-500">
                          {sameOnce(s.undone).map((us, i) => {
                            const u = us[0]!;
                            const k = `${s.id}|${u.kind}|${u.title}`;
                            return (
                              <li key={i} className="flex items-center gap-2">
                                <span className="min-w-0 flex-1 truncate">
                                  · {TODAY_STUDY_KIND_LABELS[u.kind]} — {u.title}
                                  {u.state === "partial" ? " (덜 함)" : " (안 함)"}
                                </span>
                                {us.some((x) => x.plan || x.lessonId) ? (
                                  <button
                                    type="button"
                                    disabled={marking !== null}
                                    onClick={() => void markDone(s.id, us)}
                                    title="한 것으로 체크하고 알림에서 빼요"
                                    className="shrink-0 rounded border border-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                                  >
                                    {marking === k ? "…" : "완료"}
                                  </button>
                                ) : null}
                              </li>
                            );
                          })}
                        </ul>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
              {allDone.length > 0 ? (
                <p className="text-xs text-slate-500">
                  다 한 학생 {allDone.length}명 · {allDone.map((s) => s.name).join(", ")}
                </p>
              ) : null}
              {failed.length > 0 ? (
                <p className="text-xs text-rose-600">
                  기록을 못 읽은 학생 · {failed.map((s) => s.name).join(", ")} (학생 이름을 눌러 따로 확인해 주세요)
                </p>
              ) : null}
            </div>
          ) : null}
        </KakaoNudgeDialogFrame>
      ) : null}
    </>
  );
}
