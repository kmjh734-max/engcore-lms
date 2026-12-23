"use client";

import { useEffect, useState } from "react";
import { unitMaterialsAction } from "@/app/admin/study-plans/actions";
import { answersForPicked } from "@/lib/textbooks/answer-pairs";
import type { CumulativeMaterial, UnitMaterial, UnitMaterials } from "@/lib/textbooks/materials";

export type WeekPrintCell = { area: string; textbook: string; index: number; label: string; unitIds: string[] };

const DEFAULT_ON = new Set(["worksheet", "test", "cumulative"]);

/**
 * 이번 주 프린트 — 한 주 칸마다 고른 단원의 학습지·테스트지를 날짜 차례로 모아 PDF 하나로 뽑는다.
 * 정답은 따로 한 묶음. 단어 시험지·어구독은 인쇄 화면이 달라 따로 연다(선생님 2026-12-14 시안 E).
 */
export function WeekPrintModal({
  week,
  weeks,
  cellsOf,
  vocabOf,
  onWeek,
  onClose,
  studentName = "",
}: {
  week: number;
  weeks: number[];
  /** 그 주의 교재 칸(날짜 차례 → 줄 차례) */
  cellsOf: (week: number) => WeekPrintCell[];
  /** 그 주 단어 칸 — 누르면 단어 시험지 창을 연다 */
  vocabOf: (week: number) => { label: string; open: () => void }[];
  onWeek: (week: number) => void;
  onClose: () => void;
  /** 이 일정표 학생 — 파일 이름·어구독 테스트 이름 칸에 미리 넣는다(선생님 2026-12-14) */
  studentName?: string;
}) {
  const cells = cellsOf(week);
  // 칸 목록은 그릴 때마다 새로 만들어지므로 단원 목록을 글자 열쇠로 바꿔 한 번만 읽는다
  const idsKey = [...new Set(cells.flatMap((c) => c.unitIds))].join(",");
  const [units, setUnits] = useState<Map<string, UnitMaterials>>(new Map());
  const [cum, setCum] = useState<CumulativeMaterial[]>([]);
  const [off, setOff] = useState<Set<string>>(new Set());
  const [on, setOn] = useState<Set<string>>(new Set());
  const [copies, setCopies] = useState(1);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let alive = true;
    const unitIds = idsKey ? idsKey.split(",") : [];
    if (unitIds.length === 0) { setUnits(new Map()); setCum([]); return; }
    setLoading(true);
    void unitMaterialsAction({ unitIds }).then((r) => {
      if (!alive) return;
      setLoading(false);
      if (!r.ok) return;
      setUnits(new Map(r.units.map((u) => [u.unitId, u])));
      setCum(r.cumulative);
      setOff(new Set());
      setOn(new Set());
    });
    return () => { alive = false; };
  }, [idsKey]);

  /** 칸 하나에 들어가는 자료(학생용) — 누적 테스트는 범위 끝 단원 칸에 */
  const cellMaterials = (c: WeekPrintCell): UnitMaterial[] => {
    const list: UnitMaterial[] = [];
    const nos: number[] = [];
    for (const id of c.unitIds) {
      const u = units.get(id);
      if (!u) continue;
      list.push(...u.materials.filter((m) => !m.isAnswer));
      const no = Number(u.code.match(/\d+/)?.[0]);
      if (no) nos.push(no);
    }
    const bookIds = new Set(c.unitIds.map((id) => units.get(id)?.textbookId).filter(Boolean));
    list.push(...cum.filter((m) => !m.isAnswer && bookIds.has(m.textbookId) && nos.includes(m.to)));
    return list;
  };
  const isOn = (cellKey: string, m: UnitMaterial) => {
    const k = `${cellKey}|${m.id}`;
    if (off.has(k)) return false;
    return on.has(k) || DEFAULT_ON.has(m.kind);
  };
  const flip = (cellKey: string, m: UnitMaterial) => {
    const k = `${cellKey}|${m.id}`;
    const now = isOn(cellKey, m);
    setOff((p) => { const n = new Set(p); if (now) n.add(k); else n.delete(k); return n; });
    setOn((p) => { const n = new Set(p); if (!now) n.add(k); else n.delete(k); return n; });
  };

  const picked: UnitMaterial[] = [];
  const answerIds: string[] = [];
  for (const c of cells) {
    const key = `${c.area}-${c.index}`;
    for (const m of cellMaterials(c)) if (isOn(key, m)) picked.push(m);
    // 고른 자료의 정답만 붙인다(선생님 2026-12-23)
    const groups: UnitMaterial[][] = c.unitIds.map((id) => units.get(id)?.materials ?? []);
    const nos = c.unitIds.map((id) => Number(units.get(id)?.code.match(/\d+/)?.[0])).filter(Boolean);
    const books = new Set(c.unitIds.map((id) => units.get(id)?.textbookId).filter(Boolean));
    for (const b of books) groups.push(cum.filter((m) => m.textbookId === b && nos.includes(m.to)));
    for (const g of groups) for (const m of answersForPicked(g, (x) => isOn(key, x))) if (!answerIds.includes(m.id)) answerIds.push(m.id);
  }
  // 정답이 학습지 안에 붙은 자료(천일문) — 「정답 묶음」에서 그 쪽만 떼어 뽑는다(2026-12-17)
  const answerOnlyIds = [...answerIds, ...picked.filter((m) => m.label.includes("정답")).map((m) => m.id)].filter((id, i, a) => a.indexOf(id) === i);
  const pages = picked.reduce((a, m) => a + (m.pageCount ?? 0), 0);
  const eogudok = [...units.values()].filter((u) => u.appLink?.kind === "eogudok");
  const vocab = vocabOf(week);

  function open(ids: string[], name: string, n = 1, answers: string[] = [], answersOnly = false) {
    if (ids.length === 0) return;
    const file = studentName.trim() ? `${studentName.trim()} ${name}` : name;
    const q = new URLSearchParams({ ids: ids.join(","), copies: String(n), name: file, student: studentName.trim() });
    if (answersOnly) q.set("only", "answers");
    // 학습지 뒤에 정답을 홀수 쪽부터 붙인다(선생님 2026-12-17)
    if (answers.length) q.set("answers", answers.join(","));
    window.open(`/api/textbook-materials/pdf?${q.toString()}`, "_blank");
  }

  const dates = [...new Map(cells.map((c) => [c.index, c.label])).entries()].sort((a, b) => a[0] - b[0]);
  const areas = [...new Map(cells.map((c) => [c.area, c.textbook])).entries()];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="w-full max-w-5xl overflow-hidden rounded-2xl bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-3 border-b border-slate-200 px-5 py-3">
          <b className="text-slate-900">이번 주 프린트</b>
          <select value={week} onChange={(e) => onWeek(Number(e.target.value))} className="ui-input h-8 w-24 text-sm">
            {weeks.map((w) => <option key={w} value={w}>{w}주차</option>)}
          </select>
          <button type="button" onClick={onClose} className="ml-auto text-slate-400 hover:text-slate-700" aria-label="닫기">✕</button>
        </div>
        <div className="max-h-[68vh] overflow-auto p-5">
          {cells.length === 0 ? (
            <p className="text-sm text-slate-500">이 주에는 목차에서 고른 단원이 없어요. 진도 칸의 「목차」나 「진도 자동 배치」로 먼저 넣어 주세요.</p>
          ) : (
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr>
                  <th className="w-28 border border-slate-200 bg-slate-50 px-2 py-1.5 text-left font-semibold text-slate-600">날짜</th>
                  {areas.map(([a, t]) => (
                    <th key={a} className="border border-slate-200 bg-slate-50 px-2 py-1.5 text-left font-semibold text-slate-600">{a} · <span className="font-normal">{t}</span></th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {dates.map(([index, label]) => (
                  <tr key={index}>
                    <td className="border border-slate-200 px-2 py-1.5 align-top text-slate-700">{label}</td>
                    {areas.map(([a]) => {
                      const c = cells.find((x) => x.area === a && x.index === index);
                      if (!c) return <td key={a} className="border border-slate-200 px-2 py-1.5 text-slate-300">—</td>;
                      const key = `${c.area}-${c.index}`;
                      const ms = cellMaterials(c);
                      return (
                        <td key={a} className="border border-slate-200 px-2 py-1.5 align-top">
                          <div className="mb-1 text-xs font-semibold text-slate-500">{c.unitIds.map((id) => units.get(id)?.code).filter(Boolean).join(" · ")}</div>
                          {ms.map((m) => (
                            <button key={m.id} type="button" onClick={() => flip(key, m)} className="flex w-full items-center gap-1.5 py-0.5 text-left text-xs">
                              <span className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border text-[9px] text-white ${isOn(key, m) ? "border-brand-600 bg-brand-600" : "border-slate-400"}`}>{isOn(key, m) ? "✓" : ""}</span>
                              <span className={isOn(key, m) ? "text-slate-800" : "text-slate-400"}>{m.label}</span>
                            </button>
                          ))}
                          {ms.length === 0 && !loading ? <span className="text-xs text-slate-400">PDF 자료 없음</span> : null}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {vocab.length || eogudok.length ? (
            <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
              <span className="text-slate-500">따로 여는 것</span>
              {vocab.map((v) => (
                <button key={v.label} type="button" onClick={v.open} className="h-8 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50">{v.label} 단어 시험지</button>
              ))}
              {eogudok.map((u) => (
                <a key={u.unitId} target="_blank" rel="noreferrer" href={`/api/eogudok/test?${new URLSearchParams({ g: String(u.appLink!.grade), w: String(u.appLink!.week), name: studentName }).toString()}`} className="h-8 rounded-lg border border-slate-200 px-3 text-xs font-semibold leading-8 text-slate-600 hover:bg-slate-50">어구독 {u.appLink!.grade} {u.code} 주간 테스트</a>
              ))}
            </div>
          ) : null}
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <label className="mr-auto flex items-center gap-2 text-xs text-slate-500">
            부수
            <input type="number" min={1} max={40} value={copies} onChange={(e) => setCopies(Math.min(40, Math.max(1, Number(e.target.value) || 1)))} className="ui-input h-8 w-16 text-sm" />
            {loading ? "자료를 읽는 중…" : `학생용 ${picked.length}개 · ${pages * copies}쪽`}
          </label>
          <button type="button" disabled={answerOnlyIds.length === 0} onClick={() => open(answerOnlyIds, `${week}주차 정답`, 1, [], true)} className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-600 disabled:opacity-40">
            정답만 묶음
          </button>
          <button type="button" disabled={picked.length === 0} onClick={() => open(picked.map((m) => m.id), `${week}주차 학생용`, copies, answerIds)} className="h-9 rounded-lg bg-brand-600 px-4 text-sm font-semibold text-white disabled:opacity-40">
            학생용 묶음 인쇄 / PDF
          </button>
        </div>
      </div>
    </div>
  );
}
