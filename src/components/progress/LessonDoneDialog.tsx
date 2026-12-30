"use client";

import { useEffect, useState } from "react";
import { KakaoNudgeDialogFrame } from "@/components/learning-status/SequentialKakaoNudgeDialog";
import { Button } from "@/components/ui/Button";

type LessonRow = { id: string; title: string; done: boolean; percent: number };
type CourseRow = { id: string; title: string; lessons: LessonRow[] };

/** 강의 하나를 완료로(또는 완료를 풀어) 저장한다 — 실패하면 까닭을 던진다 */
export async function saveLessonDone(studentId: string, lessonId: string, done: boolean): Promise<void> {
  const res = await fetch("/api/lesson-done", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ studentId, lessonId, done }),
  });
  const r = (await res.json().catch(() => null)) as { ok: boolean; message?: string } | null;
  if (!r?.ok) throw new Error(r?.message ?? "저장하지 못했어요.");
}

/** 학생이 듣는 강좌의 강의를 체크해서 완료로 표시하는 창 */
export function LessonDoneDialog({
  studentId,
  studentName,
  onClose,
}: {
  studentId: string;
  studentName: string;
  /** 바꾼 것이 있으면 true */
  onClose: (changed: boolean) => void;
}) {
  const [courses, setCourses] = useState<CourseRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const [changed, setChanged] = useState(false);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const res = await fetch(`/api/lesson-done?student=${studentId}`, { cache: "no-store" });
        const r = (await res.json()) as { ok: true; courses: CourseRow[] } | { ok: false; message: string };
        if (!alive) return;
        if (r.ok) setCourses(r.courses);
        else setError(r.message);
      } catch {
        if (alive) setError("강의 목록을 읽지 못했어요.");
      }
    })();
    return () => {
      alive = false;
    };
  }, [studentId]);

  async function toggle(lesson: LessonRow) {
    setSaving(lesson.id);
    setError(null);
    try {
      await saveLessonDone(studentId, lesson.id, !lesson.done);
      setChanged(true);
      setCourses(
        (cs) =>
          cs?.map((c) => ({ ...c, lessons: c.lessons.map((l) => (l.id === lesson.id ? { ...l, done: !lesson.done } : l)) })) ?? null,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "저장하지 못했어요.");
    }
    setSaving(null);
  }

  const close = () => onClose(changed);
  return (
    <KakaoNudgeDialogFrame
      title={`${studentName} · 강의 완료 표시`}
      description="들은 강의를 체크하면 바로 저장되고 알림에서 빠져요. 잘못 눌렀으면 다시 눌러 풀어 주세요."
      onClose={close}
      footer={
        <div className="flex justify-end">
          <Button variant="secondary" onClick={close}>
            닫기
          </Button>
        </div>
      }
    >
      {error ? <p className="mb-2 text-sm text-rose-600">{error}</p> : null}
      {!courses ? (
        error ? null : <p className="py-6 text-center text-sm text-slate-500">읽는 중…</p>
      ) : courses.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-500">듣고 있는 강좌가 없어요.</p>
      ) : (
        <div className="space-y-3">
          {courses.map((c, i) => (
            <details key={c.id} open={courses.length === 1 || i === 0} className="rounded-lg border border-slate-200">
              <summary className="cursor-pointer px-3 py-2 text-sm font-bold text-slate-900">
                {c.title}{" "}
                <span className="font-normal text-slate-500">
                  {c.lessons.filter((l) => l.done).length}/{c.lessons.length}강
                </span>
              </summary>
              <ul className="divide-y divide-slate-100 border-t border-slate-100">
                {c.lessons.map((l) => (
                  <li key={l.id}>
                    <label className="flex cursor-pointer items-center gap-2 px-3 py-2 text-sm text-slate-800 hover:bg-slate-50">
                      <input type="checkbox" checked={l.done} disabled={saving !== null} onChange={() => void toggle(l)} className="h-4 w-4 shrink-0" />
                      <span className="min-w-0 flex-1">{l.title}</span>
                      <span className="shrink-0 text-xs text-slate-500">
                        {saving === l.id ? "저장 중…" : l.done ? "완료" : l.percent > 0 ? `${l.percent}%` : ""}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </div>
      )}
    </KakaoNudgeDialogFrame>
  );
}
