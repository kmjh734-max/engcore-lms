"use client";

import { useMemo, useState } from "react";
import type { Textbook } from "@/lib/textbooks";

export type AutoPlanSlot = { week: number; index: number; label: string; skip: string | null };
export type AutoPlanLine = { area: string; book: Textbook; start: number; startNote: string };
export type AutoPlanFill = { area: string; week: number; index: number; unitIds: string[] };

/**
 * 진도 자동 배치 — 교재 줄마다 시작 단원·한 회 분량·쓰는 회차를 정하면 그 달 빈칸에 단원을 차례로 채운다.
 * 결석·공휴일 회차는 건너뛰고, 이미 적힌 칸은 그대로 둔다(선생님 2026-12-14 시안 C).
 */
export function AutoPlanModal({
  lines,
  slots,
  sessions,
  isFilled,
  cumulative,
  onApply,
  onClose,
}: {
  lines: AutoPlanLine[];
  slots: AutoPlanSlot[];
  /** 주당 회차 수 — 「이 회차만」 고르기 */
  sessions: number;
  isFilled: (area: string, week: number, index: number) => boolean;
  cumulative: Record<string, { from: number; to: number }[]>;
  onApply: (fills: AutoPlanFill[]) => void;
  onClose: () => void;
}) {
  const [conf, setConf] = useState(() =>
    Object.fromEntries(
      lines.map((l) => [l.area, { on: true, start: l.start, per: 1, mask: Array.from({ length: sessions }, () => true) }]),
    ) as Record<string, { on: boolean; start: number; per: number; mask: boolean[] }>,
  );
  const [view, setView] = useState(lines[0]?.area ?? "");

  /** 줄마다 채울 칸 */
  const plan = useMemo(() => {
    const out: Record<string, { slot: AutoPlanSlot; unitIds: string[]; kept: boolean }[]> = {};
    for (const l of lines) {
      const c = conf[l.area]!;
      const list: { slot: AutoPlanSlot; unitIds: string[]; kept: boolean }[] = [];
      let at = c.start;
      for (const slot of slots) {
        if (!c.mask[slot.index]) continue;
        if (slot.skip) { list.push({ slot, unitIds: [], kept: false }); continue; }
        if (isFilled(l.area, slot.week, slot.index)) { list.push({ slot, unitIds: [], kept: true }); continue; }
        const ids = l.book.units.slice(at, at + c.per).map((u) => u.id);
        at += c.per;
        list.push({ slot, unitIds: ids, kept: false });
      }
      out[l.area] = list;
    }
    return out;
  }, [lines, slots, conf, isFilled]);

  const fills: AutoPlanFill[] = lines
    .filter((l) => conf[l.area]!.on)
    .flatMap((l) => plan[l.area]!.filter((p) => p.unitIds.length).map((p) => ({ area: l.area, week: p.slot.week, index: p.slot.index, unitIds: p.unitIds })));

  const set = (area: string, patch: Partial<{ on: boolean; start: number; per: number; mask: boolean[] }>) =>
    setConf((p) => ({ ...p, [area]: { ...p[area]!, ...patch } }));

  const viewLine = lines.find((l) => l.area === view) ?? null;
  const unitTitle = (book: Textbook, id: string) => book.units.find((u) => u.id === id)?.title ?? "";
  const tagOf = (book: Textbook, ids: string[]) => {
    const nos = new Set(ids.map((id) => book.units.find((u) => u.id === id)?.unitNo));
    return (cumulative[book.id] ?? []).filter((c) => nos.has(c.to)).map((c) => `누적 ${c.from}~${c.to}`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="w-full max-w-5xl overflow-hidden rounded-2xl bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
          <b className="text-slate-900">진도 자동 배치</b>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-700" aria-label="닫기">✕</button>
        </div>
        {lines.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">2027 본수업 교재를 고른 줄이 없어요. 교재 칸의 「고르기」로 먼저 교재를 골라 주세요.</p>
        ) : (
          <div className="grid max-h-[70vh] gap-5 overflow-y-auto p-5 lg:grid-cols-[1.25fr_1fr]">
            <div className="space-y-2">
              {lines.map((l) => {
                const c = conf[l.area]!;
                return (
                  <div key={l.area} className={`rounded-xl border p-3 ${view === l.area ? "border-brand-400" : "border-slate-200"} ${c.on ? "" : "opacity-50"}`} onClick={() => setView(l.area)}>
                    <div className="flex items-center gap-2">
                      <input type="checkbox" checked={c.on} onChange={(e) => set(l.area, { on: e.target.checked })} />
                      <b className="text-sm text-slate-900">{l.area}</b>
                      <span className="text-sm text-slate-500">{l.book.title}</span>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-slate-600">
                      <label className="flex items-center gap-1">
                        시작
                        <select value={c.start} onChange={(e) => set(l.area, { start: Number(e.target.value) })} className="ui-input h-8 w-44 text-sm">
                          {l.book.units.map((u, i) => (
                            <option key={u.id} value={i}>{u.title}</option>
                          ))}
                        </select>
                      </label>
                      <label className="flex items-center gap-1">
                        한 회에
                        <select value={c.per} onChange={(e) => set(l.area, { per: Number(e.target.value) })} className="ui-input h-8 w-16 text-sm">
                          {[1, 2, 3].map((n) => <option key={n} value={n}>{n}</option>)}
                        </select>
                        {l.book.unitLabel ?? "단원"}
                      </label>
                      <span className="flex items-center gap-1">
                        회차
                        {c.mask.map((m, i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() => set(l.area, { mask: c.mask.map((x, k) => (k === i ? !x : x)) })}
                            className={`h-7 w-7 rounded border text-xs font-semibold ${m ? "border-brand-600 bg-brand-600 text-white" : "border-slate-300 text-slate-400"}`}
                          >
                            {i + 1}
                          </button>
                        ))}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-400">{l.startNote}</p>
                  </div>
                );
              })}
              <ul className="list-disc space-y-0.5 pl-5 text-xs text-slate-500">
                <li>결석·공휴일 회차는 건너뛰어요.</li>
                <li>이미 진도가 적힌 칸은 그대로 두고 빈칸만 채워요.</li>
                <li>「회차」 단추를 끄면 그 회차에는 넣지 않아요(독해는 주 2회처럼).</li>
              </ul>
            </div>
            <div>
              <div className="mb-1.5 text-sm font-bold text-slate-800">미리보기 · {view}</div>
              {viewLine ? (
                <div className="overflow-hidden rounded-xl border border-slate-200 text-sm">
                  {plan[view]!.map((p, k) => (
                    <div key={k} className="grid grid-cols-[96px_1fr] gap-2 border-t border-slate-100 px-3 py-1.5 first:border-t-0">
                      <span className={p.slot.skip ? "text-slate-400 line-through" : "text-slate-600"}>{p.slot.label}</span>
                      <span>
                        {p.slot.skip ? <span className="text-slate-400">{p.slot.skip} · 건너뜀</span>
                          : p.kept ? <span className="text-slate-400">이미 적힘 · 그대로</span>
                          : p.unitIds.length ? (
                            <>
                              {p.unitIds.map((id) => unitTitle(viewLine.book, id)).join(" · ")}
                              {tagOf(viewLine.book, p.unitIds).map((t) => (
                                <span key={t} className="ml-1 rounded border border-amber-300 bg-amber-50 px-1 text-[11px] font-bold text-amber-700">{t}</span>
                              ))}
                            </>
                          ) : <span className="text-slate-400">교재 끝</span>}
                      </span>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        )}
        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <span className="mr-auto text-xs text-slate-500">{fills.length}칸을 채워요</span>
          <button type="button" onClick={onClose} className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-600">닫기</button>
          <button type="button" disabled={fills.length === 0} onClick={() => onApply(fills)} className="h-9 rounded-lg bg-brand-600 px-4 text-sm font-semibold text-white disabled:opacity-40">
            빈칸 채우기
          </button>
        </div>
      </div>
    </div>
  );
}
