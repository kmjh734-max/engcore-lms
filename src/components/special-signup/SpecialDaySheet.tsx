"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { savePlanDayAction } from "@/app/admin/marketing/special-signups/actions";
import { Button } from "@/components/ui/Button";
import { DONE_WORD, isDone, MINI_TOTAL, wordResultText, type PlanNote, type PlanProgram } from "@/lib/special-signup/plan";
import type { SpecialPlan } from "@/lib/special-signup/plan-server";

const EMPTY: PlanNote = { study: "", score: "", note: "", done: false };

/** 하루치 명단: 그날 특강을 듣는 학생을 한 표에서 점수와 통과를 적는다. */
export function SpecialDaySheet({ program, plans, date }: { program: PlanProgram; plans: SpecialPlan[]; date: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [notes, setNotes] = useState<Record<string, PlanNote>>(() => Object.fromEntries(plans.map((p) => [p.signupId, p.notes[date] ?? EMPTY])));
  const [dirty, setDirty] = useState<Set<string>>(new Set());
  const [msg, setMsg] = useState("");
  const winter = program === "winter";
  const pass = DONE_WORD[program];
  const days = plans[0]!.days;
  const at = days.findIndex((d) => d.date === date);
  const today = days[at]!;

  const set = (id: string, patch: Partial<PlanNote>) => {
    setNotes((o) => ({ ...o, [id]: { ...(o[id] ?? EMPTY), ...patch } }));
    setDirty((o) => new Set(o).add(id));
    setMsg("");
  };
  const go = (d: string | undefined) => {
    if (!d || (dirty.size > 0 && !window.confirm("저장하지 않은 체크가 있습니다. 그냥 넘어갈까요?"))) return;
    router.push(`/admin/special-plans?p=${program}&date=${d}`);
  };
  const save = () =>
    start(async () => {
      const r = await savePlanDayAction(program, date, Object.fromEntries([...dirty].map((id) => [id, notes[id] ?? EMPTY])));
      setMsg(r.ok ? "저장했습니다." : r.error);
      if (r.ok) setDirty(new Set());
      router.refresh();
    });
  // 단어특강은 시험 보는 시간 차례로
  const list = winter ? plans : [...plans].sort((a, b) => Number(a.time || 99) - Number(b.time || 99) || a.name.localeCompare(b.name, "ko"));
  const passed = plans.filter((p) => isDone(notes[p.signupId], p.words[today.no])).length;

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" size="sm" disabled={at <= 0} onClick={() => go(days[at - 1]?.date)}>이전 날</Button>
        <select aria-label="날짜" className="h-9 rounded-md border border-slate-300 bg-white px-2 text-sm font-semibold" value={date} onChange={(e) => go(e.target.value)}>
          {days.map((d) => <option key={d.date} value={d.date}>{d.label} · {winter ? `${d.no}회` : `Day ${d.no}`}</option>)}
        </select>
        <Button variant="secondary" size="sm" disabled={at >= days.length - 1} onClick={() => go(days[at + 1]?.date)}>다음 날</Button>
        <span className="text-sm font-semibold tabular-nums text-slate-700">{pass} {passed}/{plans.length}명</span>
        <span className="ml-auto flex items-center gap-2">
          {msg && <span role="status" className="text-sm font-semibold">{msg}</span>}
          <Button disabled={pending || !dirty.size} onClick={save}>{pending ? "저장 중…" : "저장"}</Button>
        </span>
      </div>
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500">
            <tr>{["학생", winter ? "할 일" : "시험 시간", ...(winter ? [] : ["단어책", "잉코어"]), winter ? `점수(/${MINI_TOTAL})` : "종이 시험", pass, "확인"].map((h) => <th key={h} className="px-3 py-2 font-semibold">{h}</th>)}</tr>
          </thead>
          <tbody>
            {list.map((p) => {
              const n = notes[p.signupId] ?? EMPTY;
              const word = p.words[today.no];
              return (
                <tr key={p.signupId} className="border-t border-slate-100">
                  <td className="whitespace-nowrap px-3 py-1.5"><Link href={`/admin/special-plans?p=${program}&id=${p.signupId}`} className="font-bold text-slate-900 hover:underline">{p.name}</Link> <span className="text-xs text-slate-500">{p.grade}</span></td>
                  <td className="px-3 py-1.5">{winter ? p.days[at]?.todo.join(" · ") : p.timeLabel || "-"}</td>
                  {!winter && <td className="px-3 py-1.5">{p.book}</td>}
                  {!winter && <td className="px-3 py-1.5">{wordResultText(word) || <span className="text-slate-400">아직</span>}</td>}
                  <td className="px-3 py-1.5"><input aria-label={`${p.name} 점수`} maxLength={10} className="h-9 w-16 rounded-md border border-slate-300 px-2 text-sm" value={n.score} onChange={(e) => set(p.signupId, { score: e.target.value })} /></td>
                  <td className="whitespace-nowrap px-3 py-1.5">
                    <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 text-xs text-slate-500">
                      <input type="checkbox" aria-label={`${p.name} ${pass}`} className="h-5 w-5" checked={isDone(n, word)} disabled={Boolean(word?.passed)} onChange={(e) => set(p.signupId, { done: e.target.checked })} />
                      {word?.passed ? "잉코어 합격" : ""}
                    </label>
                  </td>
                  <td className="px-3 py-1.5"><input aria-label={`${p.name} 확인`} maxLength={200} className="h-9 w-full min-w-40 rounded-md border border-slate-300 px-2 text-sm" value={n.note} onChange={(e) => set(p.signupId, { note: e.target.value })} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
