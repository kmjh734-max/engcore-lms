"use client";

import { useMemo, useState } from "react";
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
          description="진도표 칸(듣기·단어·강의)과 실제 기록을 맞춰 안 한 학생만 골랐어요."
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
                        <ul className="mt-0.5 space-y-0.5 text-xs text-slate-500">
                          {s.undone.slice(0, 4).map((u, i) => (
                            <li key={i} className="truncate">
                              · {TODAY_STUDY_KIND_LABELS[u.kind]} — {u.title}
                              {u.state === "partial" ? " (덜 함)" : " (안 함)"}
                            </li>
                          ))}
                          {s.undone.length > 4 ? <li>· 그 밖에 {s.undone.length - 4}개</li> : null}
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
