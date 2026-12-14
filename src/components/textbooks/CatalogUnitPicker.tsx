"use client";

import { useState } from "react";
import type { Textbook } from "@/lib/textbooks";

/**
 * 2027 본수업 교재 단원 고르기 — 한 칸에 여러 단원을 고를 수 있다.
 * 이 달 다른 칸에 이미 넣은 단원은 흐리게 보여 준다(겹쳐 넣지 않게).
 */
export function CatalogUnitPicker({
  book,
  label,
  selected,
  usedElsewhere,
  onSave,
  onClose,
}: {
  book: Textbook;
  /** 「1/8 (금) · 구문」 */
  label: string;
  selected: string[];
  /** 단원 id → 그 단원을 넣은 다른 칸 이름(「1/6」) */
  usedElsewhere: Map<string, string>;
  onSave: (unitIds: string[]) => void;
  onClose: () => void;
}) {
  const [ids, setIds] = useState<string[]>(selected);
  const toggle = (id: string) => setIds((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const ordered = (list: string[]) => book.units.filter((u) => list.includes(u.id)).map((u) => u.id);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
          <div>
            <b className="text-slate-900">{book.title}</b>
            <span className="ml-2 text-sm text-slate-500">{label}</span>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-700" aria-label="닫기">✕</button>
        </div>
        <ul className="max-h-[60vh] overflow-y-auto py-1">
          {book.units.map((u) => {
            const on = ids.includes(u.id);
            const used = usedElsewhere.get(u.id);
            return (
              <li key={u.id}>
                <button
                  type="button"
                  onClick={() => toggle(u.id)}
                  className={`flex w-full items-start gap-2.5 px-5 py-1.5 text-left text-sm ${on ? "bg-brand-50" : "hover:bg-slate-50"}`}
                >
                  <span className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[10px] text-white ${on ? "border-brand-600 bg-brand-600" : "border-slate-400"}`}>
                    {on ? "✓" : ""}
                  </span>
                  <span className="min-w-0">
                    <span className={`block ${used && !on ? "text-slate-400" : "text-slate-800"}`}>{u.title}</span>
                    {u.detail ? <span className="block text-xs leading-snug text-slate-400">{u.detail}</span> : null}
                  </span>
                  {used ? <span className="ml-auto shrink-0 text-xs text-slate-400">{used}에 있음</span> : null}
                </button>
              </li>
            );
          })}
        </ul>
        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <span className="mr-auto text-xs text-slate-500">{ids.length}개 고름</span>
          <button type="button" onClick={onClose} className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-600">닫기</button>
          <button type="button" onClick={() => onSave(ordered(ids))} className="h-9 rounded-lg bg-brand-600 px-4 text-sm font-semibold text-white">
            넣기
          </button>
        </div>
      </div>
    </div>
  );
}
