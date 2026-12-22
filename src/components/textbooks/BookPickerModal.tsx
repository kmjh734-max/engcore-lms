"use client";

import { useMemo, useState } from "react";
import type { Textbook } from "@/lib/textbooks";

const CATEGORIES = ["문법", "구문", "독해", "주간지", "초등"] as const;

/**
 * 일정표 교재 칸에서 교재 고르기 — 2027 본수업 교재는 분류 → 시리즈 → 권으로, 직접 올린 교재는 목록으로.
 * 고르면 교재 이름을 돌려준다(일정표 줄은 이름으로 교재와 이어진다).
 */
export function BookPickerModal({
  books,
  area,
  current,
  onPick,
  onClose,
}: {
  books: Textbook[];
  area: string;
  current: string;
  onPick: (title: string) => void;
  onClose: () => void;
}) {
  const catalog = books.filter((b) => b.catalogKey);
  const own = books.filter((b) => !b.catalogKey);
  const currentBook = books.find((b) => b.title === current) ?? null;
  const guess = (currentBook?.category as (typeof CATEGORIES)[number] | undefined) ?? guessCategory(area);
  const [tab, setTab] = useState<"catalog" | "own">(catalog.length ? "catalog" : "own");
  const [cat, setCat] = useState<(typeof CATEGORIES)[number]>(guess);
  const [picked, setPicked] = useState<string | null>(currentBook?.id ?? null);

  /** 시리즈별로 권을 모은다(문법의 정수 → 1·2·3) */
  const series = useMemo(() => {
    const map = new Map<string, Textbook[]>();
    for (const b of catalog.filter((x) => x.category === cat)) {
      const key = b.series ?? b.title;
      map.set(key, [...(map.get(key) ?? []), b]);
    }
    return [...map.entries()];
  }, [catalog, cat]);

  const pickedBook = books.find((b) => b.id === picked) ?? null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="w-full max-w-3xl overflow-hidden rounded-2xl bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
          <b className="text-slate-900">교재 고르기 · {area} 줄</b>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-700" aria-label="닫기">✕</button>
        </div>
        <div className="max-h-[70vh] overflow-y-auto p-5">
          <div className="mb-3 flex gap-1.5">
            {catalog.length ? <Pill on={tab === "catalog"} onClick={() => setTab("catalog")}>2027 본수업</Pill> : null}
            <Pill on={tab === "own"} onClick={() => setTab("own")}>직접 올린 교재 {own.length}</Pill>
          </div>

          {tab === "catalog" ? (
            <>
              <div className="mb-3 flex gap-1.5">
                {CATEGORIES.map((c) => (
                  <Pill key={c} on={cat === c} small onClick={() => setCat(c)}>{c}</Pill>
                ))}
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {series.map(([name, vols]) => {
                  const on = vols.some((v) => v.id === picked);
                  return (
                    <div key={name} className={`rounded-xl border px-3 py-2.5 ${on ? "border-brand-500 bg-brand-50" : "border-slate-200"}`}>
                      <b className="block text-sm text-slate-900">{name}</b>
                      <span className="text-xs text-slate-500">
                        {vols[0]!.unitLabel ?? "단원"} {vols.map((v) => v.units.length).join(" · ")}
                      </span>
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {vols.map((v) => (
                          <button
                            key={v.id}
                            type="button"
                            onClick={() => setPicked(v.id)}
                            className={`rounded-md border px-2 py-0.5 text-xs font-semibold ${
                              v.id === picked ? "border-brand-600 bg-brand-600 text-white" : "border-slate-300 text-slate-600 hover:bg-white"
                            }`}
                          >
                            {volumeLabel(v, name)}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
                {series.length === 0 ? <p className="text-sm text-slate-500">이 분류에 교재가 없어요.</p> : null}
              </div>
            </>
          ) : (
            <ul className="space-y-1.5">
              {own.map((b) => (
                <li key={b.id}>
                  <button
                    type="button"
                    onClick={() => setPicked(b.id)}
                    className={`w-full rounded-xl border px-3 py-2 text-left text-sm ${b.id === picked ? "border-brand-500 bg-brand-50" : "border-slate-200 hover:bg-slate-50"}`}
                  >
                    <b className="text-slate-900">{b.title}</b>
                    <span className="ml-2 text-xs text-slate-500">목차 {b.units.length}줄</span>
                  </button>
                </li>
              ))}
              {own.length === 0 ? <li className="text-sm text-slate-500">직접 올린 교재가 없어요.</li> : null}
            </ul>
          )}
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <span className="mr-auto text-xs text-slate-500">고른 교재는 이 달 모든 주차의 {area} 줄에 들어가요.</span>
          <button type="button" onClick={onClose} className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-600">닫기</button>
          <button
            type="button"
            disabled={!pickedBook}
            onClick={() => pickedBook && onPick(pickedBook.title)}
            className="h-9 rounded-lg bg-brand-600 px-4 text-sm font-semibold text-white disabled:opacity-40"
          >
            {pickedBook ? `${pickedBook.title} 고르기` : "교재를 골라 주세요"}
          </button>
        </div>
      </div>
    </div>
  );
}

function Pill({ on, small, onClick, children }: { on: boolean; small?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full border px-3 ${small ? "py-0.5 text-xs" : "py-1 text-sm"} font-semibold ${
        on ? "border-slate-800 bg-slate-800 text-white" : "border-slate-200 text-slate-600 hover:bg-slate-50"
      }`}
    >
      {children}
    </button>
  );
}

/** 「문법의 정수 2」 → 「2」, 「유형독해 M2-1」 → 「M2-1」 */
function volumeLabel(book: Textbook, series: string): string {
  const rest = book.title.replace(series, "").trim();
  return rest || book.title;
}

function guessCategory(area: string): (typeof CATEGORIES)[number] {
  if (/초등|코어|core|journey|jig|news/i.test(area)) return "초등"; // 서일영어 초등 교재(2026-12-22)
  if (/구문|해석/.test(area)) return "구문";
  if (/독해|리딩|reading/i.test(area)) return "독해";
  if (/주간|어구독/.test(area)) return "주간지";
  return "문법";
}
