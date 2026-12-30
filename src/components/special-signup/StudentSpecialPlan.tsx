import Link from "next/link";
import { DONE_WORD, isDone, MINI_TOTAL, wordResultText } from "@/lib/special-signup/plan";
import type { SpecialPlan } from "@/lib/special-signup/plan-server";
import { koreaToday } from "@/lib/special-signup/word-plan";

/** 학생 화면: 특강 전용 학습일정표. 오늘 줄을 표시한다. */
export function StudentSpecialPlan({ plan }: { plan: SpecialPlan }) {
  const today = koreaToday();
  const winter = plan.program === "winter";
  const count = plan.days.filter((d) => isDone(plan.notes[d.date], plan.words[d.no])).length;
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-bold text-slate-900">{plan.title} 학습일정표{plan.book ? ` · ${plan.book}` : ""} <span className="ml-1 text-sm font-semibold tabular-nums text-emerald-700">{DONE_WORD[plan.program]} {count}/{plan.days.length}일</span></h2>
        {!winter && <Link href="/student/vocab" className="text-sm font-semibold text-brand-700 hover:underline">단어 학습하러 가기</Link>}
      </div>
      <ol className="mt-2">
        {plan.days.map((d, i) => {
          const n = plan.notes[d.date];
          const word = wordResultText(plan.words[d.no]);
          const now = d.date === today;
          return (
            <li key={d.date} aria-current={now ? "date" : undefined} className={`flex gap-3 px-2 py-2.5 text-sm ${i > 0 && plan.days[i - 1]!.week !== d.week ? "border-t-2 border-slate-300" : "border-t border-slate-100"} ${now ? "bg-amber-50" : ""}`}>
              <div className="w-16 shrink-0">
                <b className="block tabular-nums">{winter ? `${d.no}회` : `Day ${d.no}`}</b>
                <span className="text-xs tabular-nums text-slate-500">{d.label}</span>
                {now && <span className="block text-xs font-bold text-red-700">오늘</span>}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-slate-800">{d.todo.join(" · ")}</p>
                {n?.study && <p className="text-slate-800">오후 자습: {n.study}</p>}
                {n?.note && <p className="text-xs text-slate-500">{n.note}</p>}
              </div>
              <div className="shrink-0 text-right text-xs">
                {isDone(n, plan.words[d.no]) && <p className="text-sm font-bold text-emerald-700">{DONE_WORD[plan.program]}</p>}
                {word && <p className="font-semibold text-emerald-700">잉코어 {word}</p>}
                {n?.score && <p className="font-semibold text-slate-800">{winter ? `${n.score} / ${MINI_TOTAL}` : `시험 ${n.score}`}</p>}
              </div>
            </li>
          );
        })}
      </ol>
      <p className="mt-2 text-xs text-slate-500">2월 8일과 9일은 설 연휴로 쉽니다.</p>
    </section>
  );
}
