import type { SupabaseClient } from "@supabase/supabase-js";
import { NO_SHUFFLE_TYPES, shuffleObjectiveChoices } from "@/lib/question-generator/generate-question";

/**
 * 작업이 끝난 뒤 시험지 차례대로 정답 번호를 고르게 — 같은 번호가 셋 이어지거나 한 번호에 몰리지 않게.
 *
 * Jayden 선생님 2026-12-03 「동형모고 답지가 1~4번까지 답이 1번으로 패턴화」. 훑어보니 모델이 만든 동형(윌링·미금)에서
 * 같은 번호 3~4연속(불곡중 「1111」)·한 번호 쏠림(7/5/5/3/1)이 잦았다. 문항마다 정답 자리를 정해 주긴 하지만
 * (balancedAnswerSlot) 어휘·어법 밑줄·삽입·무관·개수 문항은 지문 속 자리라 못 옮기고, 다시 만든 문항·바꾼 유형은
 * 자리가 어긋난다. 그래서 다 만든 뒤 옮길 수 있는 문항(선택지를 섞어도 되는 것)만 골라 자리를 다시 잡는다.
 * 모델을 부르지 않는다. 해설 속 번호도 함께 바뀐다(shuffleObjectiveChoices).
 */
type Row = {
  id: string;
  option_key: string | null;
  correct_answer: unknown;
  choices: Array<{ number: number; text: string }> | null;
  explanation: string | null;
};

/** 정답 차례(숫자, 못 옮기면 고정) → 옮길 문항마다 새 자리. 순수 함수 — 시험 스크립트도 쓴다 */
export function planAnswerSlots(answers: Array<{ answer: number; movable: boolean }>): number[] {
  const counts = [0, 0, 0, 0, 0, 0];
  const out: number[] = [];
  const target = Math.ceil(answers.length / 5);
  for (let i = 0; i < answers.length; i++) {
    const a = answers[i]!;
    if (!a.movable) {
      out.push(a.answer);
      counts[a.answer] = (counts[a.answer] ?? 0) + 1;
      continue;
    }
    const p1 = out[i - 1];
    const p2 = out[i - 2];
    // 다음 문항이 고정이면 그 번호와도 겹치지 않게 본다
    const n1 = answers[i + 1] && !answers[i + 1]!.movable ? answers[i + 1]!.answer : undefined;
    let best = a.answer;
    let bestCost = Infinity;
    for (let t = 1; t <= 5; t++) {
      let cost = 0;
      if (t === p1 && t === p2) cost += 100; // 셋 연속
      if (t === p1) cost += 6;
      if (t === n1) cost += 4;
      if (t === p1 && t === n1) cost += 100;
      cost += Math.max(0, (counts[t] ?? 0) + 1 - target) * 8 + (counts[t] ?? 0);
      if (t === a.answer) cost -= 0.5; // 같으면 그대로 두는 쪽
      if (cost < bestCost) {
        bestCost = cost;
        best = t;
      }
    }
    out.push(best);
    counts[best] = (counts[best] ?? 0) + 1;
  }
  return out;
}

function movable(r: Row): boolean {
  const base = String(r.option_key ?? "").split(":")[0] ?? "";
  if (NO_SHUFFLE_TYPES.has(base)) return false;
  if (!Array.isArray(r.choices) || r.choices.length !== 5) return false;
  const ca = r.correct_answer;
  return Number.isInteger(ca) && (ca as number) >= 1 && (ca as number) <= 5;
}

/** 저장된 작업 문항의 정답 자리를 고르게 다시 잡는다. 바꾼 문항 수를 돌려준다 */
export async function rebalanceJobAnswers(admin: SupabaseClient, jobId: string): Promise<number> {
  const { data } = await admin
    .from("generated_english_questions")
    .select("id,option_key,correct_answer,choices,explanation")
    .eq("generation_job_id", jobId)
    .order("slot_index", { ascending: true })
    .order("created_at", { ascending: true });
  const rows = ((data ?? []) as Row[]).filter((r) => Number.isInteger(r.correct_answer) && (r.correct_answer as number) >= 1 && (r.correct_answer as number) <= 5);
  if (rows.length < 4) return 0;
  const plan = planAnswerSlots(rows.map((r) => ({ answer: r.correct_answer as number, movable: movable(r) })));
  let changed = 0;
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i]!;
    const want = plan[i]!;
    if (!movable(r) || want === r.correct_answer) continue;
    const moved = shuffleObjectiveChoices(r.choices!, r.correct_answer as number, String(r.explanation ?? ""), want);
    if (moved.correctAnswer !== want) continue;
    const { error } = await admin
      .from("generated_english_questions")
      .update({ choices: moved.choices, correct_answer: moved.correctAnswer, explanation: moved.explanation })
      .eq("id", r.id);
    if (!error) changed++;
  }
  return changed;
}
