"use client";

import { useEffect, useMemo, useState } from "react";
import { assignCandidatesAction, assignToStudentsAction } from "@/app/admin/study-plans/actions";

type Candidate = { id: string; name: string; className: string | null; sameClass: boolean };

/**
 * 다른 학생에게도 배정 — 이 일정표의 고른 줄을 다른 학생들 같은 달 일정표에 똑같이 넣는다.
 * 학생을 먼저 한 명씩 고르고, 그 아래에서 반 전체를 한꺼번에 고를 수도 있다(선생님 2026-12-14 「학생 배정이 먼저, 반 배정은 그다음」).
 */
export function AssignModal({
  studentId,
  studentName,
  year,
  month,
  areas,
  defaultAreas,
  onClose,
}: {
  studentId: string;
  studentName: string;
  year: number;
  month: number;
  areas: string[];
  defaultAreas: string[];
  onClose: () => void;
}) {
  const [people, setPeople] = useState<Candidate[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [pickedAreas, setPickedAreas] = useState<Set<string>>(new Set(defaultAreas));
  const [mode, setMode] = useState<"empty" | "overwrite">("empty");
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    void assignCandidatesAction({ studentId }).then((r) => {
      if (r.ok) setPeople(r.students);
      else setMsg({ ok: false, text: r.message });
    });
  }, [studentId]);

  const shown = useMemo(() => {
    const k = q.trim();
    return (people ?? []).filter((p) => !k || p.name.includes(k) || (p.className ?? "").includes(k));
  }, [people, q]);
  // 반 이름별 학생 — 학생 목록 아래에서 반 전체를 한꺼번에 고른다
  const groups = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const p of people ?? []) if (p.className) m.set(p.className, [...(m.get(p.className) ?? []), p.id]);
    return [...m.entries()].sort((x, y) => x[0].localeCompare(y[0], "ko"));
  }, [people]);
  const toggle = (id: string) => setPicked((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  async function submit() {
    setBusy(true);
    setMsg(null);
    const r = await assignToStudentsAction({ sourceStudentId: studentId, year, month, areas: [...pickedAreas], studentIds: [...picked], mode });
    setMsg({ ok: r.ok, text: r.message });
    setBusy(false);
  }

  const Row = ({ p }: { p: Candidate }) => (
    <button type="button" onClick={() => toggle(p.id)} className={`flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left text-sm ${picked.has(p.id) ? "bg-brand-50" : "hover:bg-slate-50"}`}>
      <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[10px] text-white ${picked.has(p.id) ? "border-brand-600 bg-brand-600" : "border-slate-400"}`}>{picked.has(p.id) ? "✓" : ""}</span>
      <span className="text-slate-800">{p.name}</span>
      <span className="ml-auto text-xs text-slate-400">{p.className ?? "반 없음"}</span>
    </button>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="w-full max-w-3xl overflow-hidden rounded-2xl bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
          <b className="text-slate-900">다른 학생에게도 배정 · {studentName} {month}월 일정표</b>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-700" aria-label="닫기">✕</button>
        </div>
        <div className="grid max-h-[68vh] gap-5 overflow-y-auto p-5 md:grid-cols-[220px_1fr]">
          <div className="space-y-4">
            <div>
              <p className="mb-1.5 text-sm font-bold text-slate-800">넣을 줄</p>
              {areas.map((a) => (
                <label key={a} className="flex items-center gap-2 py-0.5 text-sm text-slate-700">
                  <input type="checkbox" checked={pickedAreas.has(a)} onChange={() => setPickedAreas((p) => { const n = new Set(p); if (n.has(a)) n.delete(a); else n.add(a); return n; })} />
                  {a}
                </label>
              ))}
            </div>
            <div>
              <p className="mb-1.5 text-sm font-bold text-slate-800">이미 적힌 칸은</p>
              <label className="flex items-center gap-2 py-0.5 text-sm text-slate-700"><input type="radio" checked={mode === "empty"} onChange={() => setMode("empty")} />그대로 두고 빈칸만</label>
              <label className="flex items-center gap-2 py-0.5 text-sm text-slate-700"><input type="radio" checked={mode === "overwrite"} onChange={() => setMode("overwrite")} />지우고 똑같이 덮어쓰기</label>
            </div>
            <ul className="list-disc space-y-0.5 pl-4 text-xs text-slate-500">
              <li>진도·숙제·고른 단원을 넣어요. 출결·숙제 확인·특이사항은 그대로예요.</li>
              <li>수업 날짜가 같으면 같은 날에, 다르면 그 학생 회차 차례대로 넣어요.</li>
              <li>그 달 일정표가 없는 학생은 새로 만들어요.</li>
            </ul>
          </div>
          <div>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="이름·반으로 찾기" className="ui-input mb-2 h-9 text-sm" />
            {!people ? <p className="text-sm text-slate-500">학생 목록을 읽는 중…</p> : null}
            {shown.length ? (
              <div className="mb-3">
                <div className="mb-1 text-xs font-bold text-slate-500">학생</div>
                <div className="max-h-72 overflow-y-auto">{shown.map((p) => <Row key={p.id} p={p} />)}</div>
              </div>
            ) : null}
            {groups.length ? (
              <div>
                <div className="mb-1 text-xs font-bold text-slate-500">반으로 한꺼번에 고르기</div>
                <div className="flex flex-wrap gap-1.5">
                  {groups.map(([name, ids]) => {
                    const all = ids.every((id) => picked.has(id));
                    return (
                      <button key={name} type="button" onClick={() => setPicked((p) => { const n = new Set(p); ids.forEach((id) => (all ? n.delete(id) : n.add(id))); return n; })} className={`rounded-full border px-2.5 py-1 text-xs ${all ? "border-brand-600 bg-brand-50 text-brand-700" : "border-slate-200 text-slate-600 hover:bg-slate-50"}`}>
                        {name} {ids.length}명{all ? " ✓" : ""}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </div>
        </div>
        {msg ? <p className={`border-t border-slate-200 px-5 py-2 text-sm ${msg.ok ? "text-emerald-700" : "text-rose-600"}`}>{msg.text}</p> : null}
        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <span className="mr-auto text-xs text-slate-500">{picked.size}명 · {pickedAreas.size}줄</span>
          <button type="button" onClick={onClose} className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-600">닫기</button>
          <button type="button" disabled={busy || picked.size === 0 || pickedAreas.size === 0} onClick={() => void submit()} className="h-9 rounded-lg bg-brand-600 px-4 text-sm font-semibold text-white disabled:opacity-40">
            {busy ? "넣는 중…" : `${picked.size}명에게 배정`}
          </button>
        </div>
      </div>
    </div>
  );
}
