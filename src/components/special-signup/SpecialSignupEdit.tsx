"use client";

import { useState, useTransition } from "react";
import { editSignupAction } from "@/app/admin/marketing/special-signups/actions";
import { Button } from "@/components/ui/Button";
import { fieldsFor, GRADES, openTo, PROGRAMS, type ProgramKey, type SignupRow } from "@/lib/special-signup/types";

const box = "h-10 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm";

/** 들어온 신청 고치기 */
export function SpecialSignupEdit({ row, onClose, onSaved }: { row: SignupRow; onClose: () => void; onSaved: () => void }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [f, setF] = useState({ name: row.student_name, grade: row.grade, school: row.school, parentPhone: row.parent_phone, studentPhone: row.student_phone, memo: row.memo });
  const [picked, setPicked] = useState<Record<string, Record<string, string>>>(() => Object.fromEntries(row.programs.map((p) => [p.key, { ...p }])));
  const set = (k: keyof typeof f, v: string) => setF((o) => ({ ...o, [k]: v }));

  const toggle = (key: ProgramKey) =>
    setPicked((o) => {
      const n = { ...o };
      if (n[key]) delete n[key];
      else {
        n[key] = {};
        // 윈터스쿨에는 모의고사 특강 한 반이 들어 있어 둘을 함께 고르지 않는다
        if (key === "winter") delete n.mock;
        if (key === "mock") delete n.winter;
      }
      return n;
    });

  const save = () =>
    start(async () => {
      setError("");
      const programs = PROGRAMS.filter((p) => picked[p.key]).map((p) => ({ ...picked[p.key], key: p.key }));
      const r = await editSignupAction(row.id, { ...f, programs });
      if (r.ok) onSaved();
      else setError(r.error);
    });

  const text = (k: "name" | "school" | "parentPhone" | "studentPhone", label: string, max: number) => (
    <label className="block text-sm"><span className="mb-1 block font-semibold text-slate-700">{label}</span><input className={box} value={f[k]} maxLength={max} onChange={(e) => set(k, e.target.value)} /></label>
  );

  return (
    <div className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-slate-900/40 p-4 sm:py-10" onKeyDown={(e) => { if (e.key === "Escape") onClose(); }}>
      <div role="dialog" aria-modal="true" aria-labelledby="signup-edit-title" className="w-full max-w-xl rounded-xl bg-white p-5 shadow-xl">
        <h2 id="signup-edit-title" className="text-lg font-bold text-slate-900">신청 수정</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {text("name", "학생 이름", 20)}
          <label className="block text-sm"><span className="mb-1 block font-semibold text-slate-700">2027년 학년</span><select className={box} value={f.grade} onChange={(e) => set("grade", e.target.value)}>{GRADES.map((g) => <option key={g}>{g}</option>)}</select></label>
          {text("parentPhone", "학부모 휴대폰", 16)}
          {text("studentPhone", "학생 휴대폰", 16)}
          {text("school", "학교", 30)}
        </div>
        <fieldset className="mt-4 divide-y divide-slate-200 border-y border-slate-200">
          <legend className="pb-1 text-sm font-semibold text-slate-700">특강</legend>
          {PROGRAMS.map((p) => {
            const on = Boolean(picked[p.key]);
            return (
              <div key={p.key} className="py-2.5">
                <label className="flex items-center gap-2 text-sm font-bold text-slate-900"><input type="checkbox" className="h-4 w-4" checked={on} disabled={!on && !openTo(p.key, f.grade)} onChange={() => toggle(p.key)} />{p.name}<span className="font-normal text-slate-500">{p.price}</span></label>
                {on && (
                  <div className="mt-2 grid gap-2 pl-6 sm:grid-cols-2">
                    {fieldsFor(p.key).map((d) => (
                      <label key={d.name} className="block text-xs text-slate-600">{d.label}
                        <select className={`${box} mt-1`} value={picked[p.key]?.[d.name] ?? ""} onChange={(e) => { const v = e.target.value; setPicked((o) => ({ ...o, [p.key]: { ...o[p.key], [d.name]: v } })); }}>
                          <option value="">고르기</option>
                          {d.choices.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                        </select>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </fieldset>
        <label className="mt-4 block text-sm"><span className="mb-1 block font-semibold text-slate-700">남긴 말</span><textarea className={`${box} h-16 py-2`} value={f.memo} maxLength={300} onChange={(e) => set("memo", e.target.value)} /></label>
        {error && <p role="alert" className="mt-3 text-sm font-semibold text-rose-700">{error}</p>}
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="secondary" disabled={pending} onClick={onClose}>닫기</Button>
          <Button disabled={pending} onClick={save}>{pending ? "저장하는 중" : "저장"}</Button>
        </div>
      </div>
    </div>
  );
}
