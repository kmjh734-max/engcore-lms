"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { linkStudentAction, savePlanAction } from "@/app/admin/marketing/special-signups/actions";
import { Button } from "@/components/ui/Button";
import { DONE_WORD, isDone, MINI_TOTAL, wordResultText, type PlanNote } from "@/lib/special-signup/plan";
import type { SpecialPlan } from "@/lib/special-signup/plan-server";

const EMPTY: PlanNote = { study: "", score: "", note: "", done: false };

/** 특강 학습일정표에 자습 계획·점수·확인을 적는다. 학생 화면에 그대로 보인다. */
export function SpecialPlanEditor({ plan, students }: { plan: SpecialPlan; students: { id: string; name: string; grade: string }[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [notes, setNotes] = useState(plan.notes);
  const [dirty, setDirty] = useState<Set<string>>(new Set());
  const [student, setStudent] = useState("");
  const [msg, setMsg] = useState("");
  const winter = plan.program === "winter";
  const set = (date: string, key: keyof PlanNote, v: string | boolean) => {
    setNotes((o) => ({ ...o, [date]: { ...(o[date] ?? EMPTY), [key]: v } }));
    setDirty((o) => new Set(o).add(date));
    setMsg("");
  };
  const save = () =>
    start(async () => {
      const r = await savePlanAction(plan.signupId, plan.program, Object.fromEntries([...dirty].map((d) => [d, notes[d] ?? EMPTY])));
      setMsg(r.ok ? "저장했습니다." : r.error);
      if (r.ok) setDirty(new Set());
      router.refresh();
    });
  const link = () =>
    start(async () => {
      const r = await linkStudentAction(plan.signupId, student);
      setMsg(r.ok ? "학생 계정에 연결했습니다." : r.error);
      router.refresh();
    });
  const input = (date: string, key: "study" | "score" | "note", label: string, width: string) => (
    <input aria-label={`${date} ${label}`} className={`h-9 rounded-md border border-slate-300 px-2 text-sm ${width}`} maxLength={key === "score" ? 10 : 200} value={notes[date]?.[key] ?? ""} onChange={(e) => set(date, key, e.target.value)} />
  );
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button disabled={pending || !dirty.size} onClick={save}>{pending ? "저장 중…" : "저장"}</Button>
        <a href={`/api/study-plans/special?p=${plan.program}&id=${plan.signupId}`} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center rounded-md border border-slate-300 px-3 text-sm font-semibold text-slate-800 hover:bg-slate-50">인쇄</a>
        {msg && <span role="status" className="text-sm font-semibold">{msg}</span>}
        {dirty.size > 0 && <span className="text-sm text-amber-700">저장하지 않은 줄 {dirty.size}개</span>}
      </div>
      {!plan.studentId && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-semibold text-amber-700">학생 계정과 연결되지 않아 학생 화면에는 보이지 않습니다.</span>
          <select aria-label="연결할 학생" className="h-9 rounded-md border border-slate-300 bg-white px-2 text-sm" value={student} onChange={(e) => setStudent(e.target.value)}>
            <option value="">학생 고르기</option>
            {students.map((s) => <option key={s.id} value={s.id}>{s.name}{s.grade ? ` (${s.grade})` : ""}</option>)}
          </select>
          <Button size="sm" disabled={pending || !student} onClick={link}>연결</Button>
        </div>
      )}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full min-w-[820px] text-left text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500"><tr>{(winter ? ["회", "날짜", "할 일", "오후 자습 계획", `점수(/${MINI_TOTAL})`, "완료", "확인"] : ["Day", "날짜", "할 일", "잉코어", "종이 시험", DONE_WORD.word, "확인"]).map((h) => <th key={h} className="px-3 py-2 font-semibold">{h}</th>)}</tr></thead>
          <tbody>
            {plan.days.map((d, i) => (
              <tr key={d.date} className={i > 0 && plan.days[i - 1]!.week !== d.week ? "border-t-2 border-slate-400" : "border-t border-slate-100"}>
                <td className="px-3 py-1.5 font-bold tabular-nums">{d.no}</td>
                <td className="whitespace-nowrap px-3 py-1.5 tabular-nums">{d.label}</td>
                <td className="px-3 py-1.5">{d.todo.join(" · ")}</td>
                <td className="px-3 py-1.5">{winter ? input(d.date, "study", "자습 계획", "w-56") : wordResultText(plan.words[d.no]) || <span className="text-slate-400">아직</span>}</td>
                <td className="px-3 py-1.5">{input(d.date, "score", "점수", "w-16")}</td>
                <td className="whitespace-nowrap px-3 py-1.5">
                  <label className="inline-flex h-9 items-center gap-1.5 text-xs text-slate-500">
                    <input type="checkbox" aria-label={`${d.date} ${DONE_WORD[plan.program]}`} className="h-5 w-5" checked={isDone(notes[d.date], plan.words[d.no])} disabled={Boolean(plan.words[d.no]?.passed)} onChange={(e) => set(d.date, "done", e.target.checked)} />
                    {plan.words[d.no]?.passed ? "자동" : ""}
                  </label>
                </td>
                <td className="px-3 py-1.5">{input(d.date, "note", "확인", "w-40")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
