"use client";

import { useEffect, useState } from "react";
import { EG_HW_DEFAULT, EG_HW_DESC, EG_HW_LABEL, EG_HW_PARTS, egHwTitle, type EgHwCounts, type EgHwPart } from "@/lib/eogudok/hw-parts";

/**
 * 파트별 숙제 — 파트마다 숙제 양(문항 수)을 정해 뽑는다. 0이면 그 파트는 빠진다.
 * 정한 양은 선생님(로그인 사용자)마다 학년별로 기억해 다음에도 그대로 나온다(선생님 2026-12-21).
 */
export function EgHwPanel({ g, w, color, max, userKey }: { g: number; w: number; color: string; max: EgHwCounts; userKey: string }) {
  const storeKey = `eg-hw:${userKey}:g${g}`;
  const [counts, setCounts] = useState<EgHwCounts>(EG_HW_DEFAULT);
  const [saved, setSaved] = useState(false);
  const glKey = `eg-hw-gl:${userKey}`;
  const [gloss, setGloss] = useState(true);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storeKey);
      if (raw) setCounts({ ...EG_HW_DEFAULT, ...(JSON.parse(raw) as Partial<EgHwCounts>) });
    } catch {
      /* 기억한 값이 없거나 깨졌으면 기본값 */
    }
    try {
      setGloss(localStorage.getItem(glKey) !== "0");
    } catch {
      /* */
    }
  }, [storeKey, glKey]);

  const set = (p: EgHwPart, v: number) => {
    const next = { ...counts, [p]: Math.max(0, Math.min(200, Math.round(v) || 0)) };
    setCounts(next);
    try {
      localStorage.setItem(storeKey, JSON.stringify(next));
      setSaved(true);
    } catch {
      /* 저장 못 해도 이번 뽑기는 된다 */
    }
  };

  const eff = (p: EgHwPart, c: EgHwCounts) => Math.min(c[p], max[p] ?? 0);
  const url = (round: 1 | 2, only?: EgHwPart) => {
    const qs = EG_HW_PARTS.map((p) => `${p}=${only && only !== p ? 0 : eff(p, counts)}`).join("&");
    return `/api/eogudok/hw?g=${g}&w=${w}&round=${round}${gloss ? "" : "&gl=0"}&${qs}`;
  };
  const total = EG_HW_PARTS.reduce((a, p) => a + eff(p, counts), 0);

  return (
    <div className="space-y-3 px-4 py-3 text-sm">
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {EG_HW_PARTS.map((p) => (
          <div key={p} className={`rounded-lg bg-white p-3 ring-1 ${counts[p] > 0 ? "ring-slate-300" : "ring-slate-200 opacity-60"}`}>
            <div className="flex items-baseline justify-between">
              <span><b className="tracking-wide text-slate-900">{egHwTitle(p)}</b> <span className="text-xs text-slate-500">{EG_HW_LABEL[p]}</span></span>
              <span className="text-xs text-slate-400">은행 {max[p] ?? 0}문항</span>
            </div>
            <div className="mt-0.5 text-xs text-slate-500">{EG_HW_DESC[p]}</div>
            <div className="mt-2 flex items-center gap-2">
              <input
                type="number"
                min={0}
                max={max[p] ?? 0}
                value={counts[p]}
                onChange={(e) => set(p, Number(e.target.value))}
                className="w-20 rounded border px-2 py-1"
              />
              <span className="text-xs text-slate-500">문항{counts[p] > (max[p] ?? 0) ? ` → ${max[p] ?? 0}개만` : ""}</span>
              <button
                className="ml-auto rounded-md bg-white px-2 py-1 text-xs ring-1 ring-slate-300 disabled:opacity-40"
                disabled={eff(p, counts) === 0}
                onClick={() => window.open(url(1, p), "_blank", "noopener")}
              >
                이 섹션만
              </button>
            </div>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button className="rounded-md px-3 py-1.5 font-semibold text-white disabled:opacity-40" style={{ background: color }} disabled={total === 0} onClick={() => window.open(url(1), "_blank", "noopener")}>
          숙제 뽑기 · {total}문항
        </button>
        <button className="rounded-md bg-white px-3 py-1.5 ring-1 ring-slate-300 disabled:opacity-40" disabled={total === 0} onClick={() => window.open(url(2), "_blank", "noopener")}>
          재숙제 뽑기 (다른 문항)
        </button>
        <label className="flex items-center gap-1.5 text-xs text-slate-700">
          <input
            type="checkbox"
            checked={gloss}
            onChange={(e) => {
              setGloss(e.target.checked);
              try { localStorage.setItem(glKey, e.target.checked ? "1" : "0"); } catch { /* */ }
            }}
          />
          문장 밑에 단어 풀이 달기
        </label>
        <button className="text-xs text-slate-500 underline" onClick={() => { setCounts(EG_HW_DEFAULT); try { localStorage.removeItem(storeKey); } catch { /* */ } setSaved(false); }}>
          기본 양으로
        </button>
        <span className="text-xs text-slate-500">
          섹션마다 새 쪽에서 시작하고 정답은 맨 뒤에 붙습니다. 0으로 두면 그 섹션은 빠집니다.{saved ? " 정한 양은 다음에도 그대로 나옵니다." : ""}
        </span>
      </div>
    </div>
  );
}
