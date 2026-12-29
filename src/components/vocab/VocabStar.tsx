"use client";

import { useCallback, useRef, useState } from "react";
import { setVocabStar } from "@/app/student/vocab/star-actions";

/**
 * 이 창에서 방금 바꾼 별표. 뒤로 가기처럼 전에 받아 둔 화면을 다시 보여 줄 때도 맞게 보이도록 겹쳐 쓴다.
 * 브라우저에서만 쓴다(서버에서는 늘 비어 있다).
 */
const recentStars = new Map<string, boolean>();

function withRecent(ids: string[]): Set<string> {
  const s = new Set(ids.filter((id) => recentStars.get(id) !== false));
  recentStars.forEach((on, id) => {
    if (on) s.add(id);
  });
  return s;
}

/** 별표 상태. 누르면 바로 바뀌고, 저장하지 못하면 되돌린다. */
export function useVocabStars(setId: string, initialIds: string[]) {
  const [starred, setStarred] = useState<Set<string>>(() => withRecent(initialIds));
  const [failed, setFailed] = useState(false);
  /** 저장하는 중인 단어 — 같은 단어를 연달아 눌러 순서가 뒤바뀌지 않게 */
  const busy = useRef(new Set<string>());

  const toggle = useCallback(
    async (itemId: string) => {
      if (busy.current.has(itemId)) return;
      busy.current.add(itemId);
      const next = !starred.has(itemId);
      const apply = (on: boolean) =>
        setStarred((prev) => {
          const s = new Set(prev);
          if (on) s.add(itemId);
          else s.delete(itemId);
          return s;
        });
      apply(next);
      setFailed(false);
      const res = await setVocabStar(setId, itemId, next).catch(() => ({ ok: false }));
      if (res.ok) {
        recentStars.set(itemId, next);
      } else {
        apply(!next);
        setFailed(true);
      }
      busy.current.delete(itemId);
    },
    [setId, starred]
  );

  return { starred, toggle, failed };
}

export function VocabStarButton({
  word,
  on,
  onToggle,
  size = 18,
  className = "",
}: {
  word: string;
  on: boolean;
  onToggle: () => void;
  size?: number;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={on ? `${word} 별표 지우기` : `${word} 별표하기`}
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      className={`inline-flex shrink-0 items-center justify-center rounded-md transition hover:bg-amber-50 ${
        on ? "text-amber-400" : "text-slate-300 hover:text-amber-400"
      } ${className}`}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill={on ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth={1.75}
        strokeLinejoin="round"
        aria-hidden
      >
        <path d="m12 3 2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8l-5.4 2.9 1.1-6.1L3.2 9.4l6.1-.8z" />
      </svg>
    </button>
  );
}
