"use client";

import { useState } from "react";
import type { EgMeta } from "@/lib/eogudok/data";
import { EgHwPanel } from "./EgHwPanel";
import type { EgHwCounts } from "@/lib/eogudok/hw-parts";

const ACCENT = { 1: "#3a2fd0", 2: "#0a7f6c", 3: "#c81f66" } as const;

function open(url: string) {
  window.open(url, "_blank", "noopener");
}

export function EogudokHome({ metas, hw, userKey }: { metas: EgMeta[]; hw: Record<number, EgHwCounts>[]; userKey: string }) {
  const [g, setG] = useState<1 | 2 | 3>(1);
  const [picked, setPicked] = useState<number[]>([]);
  const [hwWeek, setHwWeek] = useState<number | null>(null);
  const meta = metas[g - 1];
  const c = ACCENT[g];
  const toggle = (n: number) => setPicked((p) => (p.includes(n) ? p.filter((x) => x !== n) : [...p, n].sort((a, b) => a - b)));
  const book = (mode: string, weeks: number[], front = false) =>
    open(`/api/eogudok/print?g=${g}&mode=${mode}&weeks=${weeks.join(",")}${front ? "&front=1" : ""}`);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {([1, 2, 3] as const).map((x) => (
          <button
            key={x}
            onClick={() => { setG(x); setPicked([]); setHwWeek(null); }}
            className={`rounded-full px-4 py-1.5 text-sm font-semibold ${g === x ? "text-white" : "bg-white text-slate-600 ring-1 ring-slate-200"}`}
            style={g === x ? { background: ACCENT[x] } : undefined}
          >
            어구독 {x}
          </button>
        ))}
        <span className="ml-2 text-xs text-slate-500">12주 한 권 {meta.totalPages}쪽</span>
        <div className="ml-auto flex flex-wrap gap-2">
          <button className="rounded-md bg-white px-3 py-1.5 text-sm ring-1 ring-slate-200" onClick={() => book("student", [], true)}>12주 한 권 · 학생용</button>
          <button className="rounded-md bg-white px-3 py-1.5 text-sm ring-1 ring-slate-200" onClick={() => book("teacher", [], true)}>12주 한 권 · 교사용</button>
          <button className="rounded-md bg-white px-3 py-1.5 text-sm ring-1 ring-slate-200" onClick={() => book("answers", [])}>정답 별책</button>
        </div>
      </div>

      {picked.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm ring-1 ring-slate-200">
          <b>{picked.map((n) => `${n}주`).join(" · ")}</b> 골라 한 번에 뽑기:
          <button className="rounded-md px-3 py-1 text-white" style={{ background: c }} onClick={() => book("student", picked)}>학생용</button>
          <button className="rounded-md bg-white px-3 py-1 ring-1 ring-slate-300" onClick={() => book("teacher", picked)}>교사용</button>
          <button className="rounded-md bg-white px-3 py-1 ring-1 ring-slate-300" onClick={() => book("answers", picked)}>정답</button>
          <button className="ml-auto text-xs text-slate-500" onClick={() => setPicked([])}>선택 지우기</button>
        </div>
      )}

      <div className="overflow-hidden rounded-xl bg-white ring-1 ring-slate-200">
        {meta.weeks.map((w) => (
          <div key={w.n} className="border-b border-slate-100 last:border-0">
            <div className="flex flex-wrap items-center gap-3 px-4 py-3">
              <input type="checkbox" checked={picked.includes(w.n)} onChange={() => toggle(w.n)} className="h-4 w-4" />
              <div className="w-12 text-2xl font-extralight" style={{ color: c }}>{String(w.n).padStart(2, "0")}</div>
              <div className="min-w-[16rem] flex-1">
                <div className="text-sm font-semibold text-slate-900">{w.grammar}</div>
                <div className="text-xs text-slate-500">{w.reading} · {w.src} · p.{w.pages?.[0]}–{w.pages?.[1]}</div>
              </div>
              <div className="flex flex-wrap gap-1.5 text-sm">
                <button className="rounded-md px-2.5 py-1 text-white" style={{ background: c }} onClick={() => book("student", [w.n])}>학생용</button>
                <button className="rounded-md bg-white px-2.5 py-1 ring-1 ring-slate-300" onClick={() => book("teacher", [w.n])}>교사용</button>
                <button className="rounded-md bg-white px-2.5 py-1 ring-1 ring-slate-300" onClick={() => book("answers", [w.n])}>정답</button>
                <button
                  className={`rounded-md px-2.5 py-1 ring-1 disabled:cursor-default disabled:opacity-50 ${hwWeek === w.n ? "bg-sky-50 ring-sky-400" : "bg-white ring-slate-300"}`}
                  disabled={!hw[g - 1]?.[w.n]}
                  onClick={() => setHwWeek(hwWeek === w.n ? null : w.n)}
                >
                  {hw[g - 1]?.[w.n] ? "섹션별 숙제" : "숙제 준비 중"}
                </button>
              </div>
            </div>
            {hwWeek === w.n && hw[g - 1]?.[w.n] && (
              <div className="bg-sky-50/60">
                <EgHwPanel g={g} w={w.n} color={c} max={hw[g - 1][w.n]} userKey={userKey} />
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
