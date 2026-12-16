"use client";

import { useLinkStatus } from "next/link";

/**
 * 학습일정표 고르기 단추 안에 넣는다 — 누르면 다음 화면이 올 때까지 작은 돌림표를 보인다.
 * 전에는 눌러도 아무 표시 없이 옛 화면이 멈춰 있어 더 느리게 느껴졌다(선생님 2026-12-16).
 */
export function PickerPending() {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  return (
    <span
      aria-label="불러오는 중"
      className="ml-1.5 inline-block h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent align-[-1px]"
    />
  );
}
