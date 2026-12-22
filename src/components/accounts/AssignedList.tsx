"use client";

import Link from "next/link";
import { useState } from "react";
import type { StudentDetailAssignment } from "@/lib/accounts/student-detail";

/** 한 번에 보여 줄 줄 수. 나머지는 접어 둔다. */
const FIRST = 5;

/**
 * 학생 서랍의 단어·듣기 칸.
 *
 * 선생님 요청(2026-09-28): 여기서 새로 배정하지는 않는다. 배정은 단어학습·듣기학습 세트 목록과 반 상세에서 한다.
 * 선생님 요청(2026-12-22): 배정된 것은 여기서 골라(전체 선택) 빼거나, 고치러 갈 수 있게.
 * 반에서 따라온 것은 「반」 딱지 — 이 학생만 뺄 수 없어서 고르지 못하게 하고 반 상세에서 뺀다.
 *
 * 반에 교재를 통째로 배정하면 수십 개가 따라오므로, 처음에는 몇 줄만 보여 주고
 * 나머지는 접어 둔다(선생님 지적: 예순 줄이 줄줄이 나와 알아볼 수 없었다).
 */
export function AssignedList({
  title,
  items,
  emptyText,
  onRemove,
  removeWarning,
  editHref,
  editLabel = "수정하러 가기",
}: {
  title: string;
  items: StudentDetailAssignment[] | null;
  emptyText: string;
  /** 고른 줄 빼기 — 키(setId)들을 받는다. 없으면 보기만 */
  onRemove?: (keys: string[]) => Promise<boolean>;
  /** 빼기 전에 묻는 말 */
  removeWarning?: string;
  /** 고치는 화면 주소 */
  editHref?: string;
  editLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);

  if (items === null) {
    return (
      <section className="flex flex-col gap-2">
        <h3 className="text-[15px] font-bold text-slate-900">{title}</h3>
        <div className="h-[46px] animate-pulse rounded-lg bg-slate-100" aria-hidden />
      </section>
    );
  }

  const fromClass = items.filter((a) => a.fromClass).length;
  const removable = onRemove ? items.filter((a) => !a.fromClass) : [];
  const allPicked = removable.length > 0 && removable.every((a) => picked.has(a.setId));
  const shown = open ? items : items.slice(0, FIRST);
  const hidden = items.length - shown.length;

  const toggle = (key: string) =>
    setPicked((p) => {
      const n = new Set(p);
      if (n.has(key)) n.delete(key);
      else n.add(key);
      return n;
    });

  async function remove() {
    if (!onRemove || picked.size === 0) return;
    const names = items!.filter((a) => picked.has(a.setId)).map((a) => `「${a.title}」`);
    const list = names.length > 3 ? `${names.slice(0, 3).join(", ")} 외 ${names.length - 3}개` : names.join(", ");
    if (!window.confirm(`${list}를 이 학생에게서 뺄까요?${removeWarning ? `\n${removeWarning}` : ""}`)) return;
    setBusy(true);
    const ok = await onRemove([...picked]);
    setBusy(false);
    if (ok) setPicked(new Set());
  }

  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-[15px] font-bold text-slate-900">
          {title} · {items.length}
        </h3>
        <span className="flex items-baseline gap-2">
          {fromClass > 0 ? <span className="text-[11px] text-slate-400">반에서 {fromClass}개</span> : null}
          {editHref ? (
            <Link href={editHref} className="text-[12px] font-semibold text-brand-700 hover:underline">
              {editLabel}
            </Link>
          ) : null}
        </span>
      </div>

      {items.length === 0 ? (
        <p className="rounded-lg bg-slate-50 px-3 py-4 text-center text-[13px] text-slate-500">
          {emptyText}
        </p>
      ) : (
        <>
          {removable.length > 0 ? (
            <div className="flex items-center justify-between gap-2 text-[12px]">
              <label className="flex cursor-pointer items-center gap-1.5 font-semibold text-slate-600">
                <input
                  type="checkbox"
                  checked={allPicked}
                  onChange={() => {
                    setPicked(allPicked ? new Set() : new Set(removable.map((a) => a.setId)));
                    if (!allPicked) setOpen(true);
                  }}
                />
                전체 선택{picked.size > 0 ? ` (${picked.size})` : ""}
              </label>
              <button
                type="button"
                onClick={() => void remove()}
                disabled={busy || picked.size === 0}
                className="rounded-md border border-rose-200 px-2 py-1 font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-40"
              >
                {busy ? "빼는 중…" : "고른 것 빼기"}
              </button>
            </div>
          ) : null}
          {shown.map((a) => {
            const canPick = Boolean(onRemove) && !a.fromClass;
            return (
              <label
                key={a.setId}
                className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 ${
                  picked.has(a.setId) ? "border-rose-300 bg-rose-50" : "border-slate-200"
                } ${canPick ? "cursor-pointer" : ""}`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  {canPick ? (
                    <input type="checkbox" checked={picked.has(a.setId)} onChange={() => toggle(a.setId)} />
                  ) : null}
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-[13px] font-semibold text-slate-900">{a.title}</span>
                    {a.note ? <span className="truncate text-[11px] text-slate-400">{a.note}</span> : null}
                  </span>
                </span>
                {a.fromClass ? (
                  <span
                    title="반에 배정된 것 — 반 상세에서 빼요"
                    className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-500"
                  >
                    반
                  </span>
                ) : null}
              </label>
            );
          })}
          {items.length > FIRST ? (
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              className="self-start text-[13px] font-semibold text-brand-700 hover:underline"
            >
              {open ? "접기" : `${hidden}개 더 보기`}
            </button>
          ) : null}
        </>
      )}
    </section>
  );
}
