"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import type { StudentDetailAssignment } from "@/lib/accounts/student-detail";

/** 한 번에 보여 줄 줄 수. 나머지는 접어 둔다. */
const FIRST = 5;

/** 묶음 이름이 없는 단어장 */
const NO_GROUP = "묶음 없는 단어장";

/**
 * 학생 서랍의 단어·듣기 칸.
 *
 * 선생님 요청(2026-09-28): 여기서 새로 배정하지는 않는다. 배정은 단어학습·듣기학습 세트 목록과 반 상세에서 한다.
 * 선생님 요청(2026-12-22): 배정된 것은 여기서 골라(전체 선택) 빼거나, 고치러 갈 수 있게.
 * 선생님 요청(2026-12-31): 반에서 따라온 단어장도 이 학생에게서만 빼고(classRemovable),
 * 「고교필수」 같은 묶음째로도 하나씩도 고른다. 듣기의 반 과제는 전처럼 여기서 못 고른다.
 *
 * 반에 교재를 통째로 배정하면 수십 개가 따라오므로, 처음에는 몇 줄만 보여 주고
 * 나머지는 접어 둔다(선생님 지적: 예순 줄이 줄줄이 나와 알아볼 수 없었다).
 */
export function AssignedList({
  title,
  items,
  emptyText,
  onRemove,
  classRemovable = false,
  removeWarning,
  editHref,
  editLabel = "수정하러 가기",
  action,
}: {
  title: string;
  items: StudentDetailAssignment[] | null;
  emptyText: string;
  /** 고른 줄 빼기 — 키(setId)들을 받는다. 없으면 보기만 */
  onRemove?: (keys: string[]) => Promise<boolean>;
  /** 반에서 따라온 것도 이 학생에게서만 뺄 수 있는지 */
  classRemovable?: boolean;
  /** 빼기 전에 묻는 말 */
  removeWarning?: string;
  /** 고치는 화면 주소 */
  editHref?: string;
  editLabel?: string;
  /** 제목 오른쪽 단추 */
  action?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState<Set<string>>(new Set());
  const [pickedRaw, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);

  if (items === null) {
    return (
      <section className="flex flex-col gap-2">
        <h3 className="text-[15px] font-bold text-slate-900">{title}</h3>
        <div className="h-[46px] animate-pulse rounded-lg bg-slate-100" aria-hidden />
      </section>
    );
  }

  const canPick = (a: StudentDetailAssignment) => Boolean(onRemove) && (classRemovable || !a.fromClass);
  const fromClass = items.filter((a) => a.fromClass).length;
  const removable = items.filter(canPick);
  // 목록이 새로 바뀌면 사라진 줄은 고른 것에서 뺀다
  const picked = new Set(removable.filter((a) => pickedRaw.has(a.setId)).map((a) => a.setId));
  const allPicked = removable.length > 0 && picked.size === removable.length;
  const shown = open ? items : items.slice(0, FIRST);

  const groups = new Map<string, StudentDetailAssignment[]>();
  if (items.some((a) => a.group)) {
    for (const a of items) {
      const name = a.group || NO_GROUP;
      const list = groups.get(name);
      if (list) list.push(a);
      else groups.set(name, [a]);
    }
  }
  const grouped = groups.size > 0;

  const pick = (keys: string[], on: boolean) => {
    const next = new Set(picked);
    for (const k of keys) {
      if (on) next.add(k);
      else next.delete(k);
    }
    setPicked(next);
  };

  /** 「고교필수」 전체 50개, 「Day 3」 */
  const describePicked = (): string => {
    const parts: string[] = [];
    const singles: string[] = [];
    for (const [name, list] of grouped ? groups : new Map([["", items]])) {
      const on = list.filter((a) => picked.has(a.setId));
      if (name && list.length > 1 && on.length === list.length) parts.push(`「${name}」 전체 ${list.length}개`);
      else singles.push(...on.map((a) => `「${a.title}」`));
    }
    if (singles.length > 3) parts.push(`${singles.slice(0, 3).join(", ")} 외 ${singles.length - 3}개`);
    else parts.push(...singles);
    return parts.join(", ");
  };

  async function remove() {
    if (!onRemove || picked.size === 0) return;
    if (!window.confirm(`이 학생에게서 뺄까요?\n${describePicked()}${removeWarning ? `\n\n${removeWarning}` : ""}`)) return;
    setBusy(true);
    try {
      if (await onRemove([...picked])) setPicked(new Set());
    } catch {
      window.alert("빼지 못했어요. 잠시 뒤 다시 해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  const row = (a: StudentDetailAssignment) => (
    <label
      key={a.setId}
      className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 ${
        picked.has(a.setId) ? "border-rose-300 bg-rose-50" : "border-slate-200"
      } ${canPick(a) ? "cursor-pointer" : ""}`}
    >
      <span className="flex min-w-0 items-center gap-2">
        {canPick(a) ? (
          <input
            type="checkbox"
            checked={picked.has(a.setId)}
            disabled={busy}
            onChange={(e) => pick([a.setId], e.target.checked)}
          />
        ) : null}
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-[13px] font-semibold text-slate-900">{a.title}</span>
          {a.note ? <span className="truncate text-[11px] text-slate-400">{a.note}</span> : null}
        </span>
      </span>
      {a.fromClass ? (
        <span
          title={classRemovable ? "반에 배정된 것 — 빼면 이 학생에게서만 빠져요" : "반에 배정된 것 — 반 상세에서 빼요"}
          className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-500"
        >
          반
        </span>
      ) : null}
    </label>
  );

  const groupBox = ([name, list]: [string, StudentDetailAssignment[]]) => {
    const keys = list.filter(canPick).map((a) => a.setId);
    const on = keys.filter((k) => picked.has(k)).length;
    const isOpen = openGroups.has(name);
    return (
      <div key={name} className="flex flex-col gap-1.5">
        <div
          className={`flex items-center gap-2 rounded-lg border px-3 py-2.5 ${
            on > 0 ? "border-rose-300 bg-rose-50" : "border-slate-200 bg-slate-50"
          }`}
        >
          {keys.length > 0 ? (
            <input
              type="checkbox"
              aria-label={`${name} 묶음 고르기`}
              checked={on === keys.length}
              disabled={busy}
              ref={(el) => {
                if (el) el.indeterminate = on > 0 && on < keys.length;
              }}
              onChange={() => pick(keys, on < keys.length)}
            />
          ) : null}
          <button
            type="button"
            aria-expanded={isOpen}
            onClick={() =>
              setOpenGroups((p) => {
                const n = new Set(p);
                if (!n.delete(name)) n.add(name);
                return n;
              })
            }
            className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left"
          >
            <span className="truncate text-[13px] font-bold text-slate-900">{name}</span>
            <span className="shrink-0 text-[12px] font-semibold text-slate-500">
              {on > 0 ? `${on}/${list.length}개` : `${list.length}개`} · {isOpen ? "접기" : "펼치기"}
            </span>
          </button>
        </div>
        {isOpen ? <div className="flex flex-col gap-1.5 pl-4">{list.map(row)}</div> : null}
      </div>
    );
  };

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
          {action}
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
          {grouped ? [...groups].map(groupBox) : shown.map(row)}
          {!grouped && items.length > FIRST ? (
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              className="self-start text-[13px] font-semibold text-brand-700 hover:underline"
            >
              {open ? "접기" : `${items.length - shown.length}개 더 보기`}
            </button>
          ) : null}
        </>
      )}
    </section>
  );
}
