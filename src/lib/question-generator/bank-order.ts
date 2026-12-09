import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * 서술형 <보기> 낱말이 정답 차례 그대로 나가지 않게.
 *
 * 이근찬 선생님 2026-12-04 「동형모의고사에서 서술형이 보기가 답이랑 똑같은 순서로 배열된 게 많다」.
 * 보기를 섞는 코드(normalizeWordOrderQuestionText)는 <해석> 칸이 있는 문항만 손대서, 학교 양식(<보기>·<조건>·<문장>)
 * 서술형과 손으로 써 넣은 50문항·동형은 정답 차례 그대로였다. 작업이 끝난 뒤 문항 글의 보기 줄을 모두 보고,
 * 정답 차례와 절반 넘게 같으면 다시 섞는다. 모델을 부르지 않는다.
 */

// <보기> · <1-2 보기> · <A 보기> · <가 보기> (2026-12-09 의정부고2 11~20회 <A 보기>·<가 보기>가 그대로 나감)
const BANK_HEAD = /^(<(?:(\d+-\d+|[A-Z]|[가-힣])\s*)?보기>)\s*(.*)$/;

function words(s: string): string[] {
  return s
    .replace(/[ⓐ-ⓩ]\s*[:：]?/g, " ")
    .replace(/[^A-Za-z'’\- ]/g, " ")
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
}

// 보기는 원형, 정답은 바뀐 꼴(be → is, will → would)
const IRREG: Record<string, string[]> = {
  be: ["is", "are", "was", "were", "been", "being", "am"], have: ["has", "had", "having"], do: ["does", "did", "done", "doing"],
  will: ["would"], can: ["could"], may: ["might"], shall: ["should"], get: ["got", "gotten"], make: ["made"], take: ["took", "taken"],
  give: ["gave", "given"], find: ["found"], think: ["thought"], bring: ["brought"], keep: ["kept"], lead: ["led"], leave: ["left"],
  feel: ["felt"], hold: ["held"], know: ["knew", "known"], grow: ["grew", "grown"], show: ["shown"], see: ["saw", "seen"],
  go: ["went", "gone"], come: ["came"], become: ["became"], begin: ["began", "begun"], choose: ["chose", "chosen"], win: ["won"],
  lose: ["lost"], tell: ["told"], say: ["said"], pay: ["paid"], build: ["built"], spend: ["spent"], send: ["sent"], teach: ["taught"],
  buy: ["bought"], catch: ["caught"], fall: ["fell", "fallen"], write: ["wrote", "written"], speak: ["spoke", "spoken"], drive: ["drove", "driven"],
};

/** 보기 조각 차례가 정답 속 차례와 얼마나 같은가(이웃한 두 조각이 정답에서도 앞뒤인 비율) */
export function bankOrderRatio(bank: string[], answer: string): number {
  const ans = words(answer);
  const used = new Array(ans.length).fill(false);
  const pos = bank.map((chunk) => {
    const cw = words(chunk);
    const first = cw[0];
    if (!first) return -1;
    // 여러 낱말 조각은 조각 전체가 이어서 나오는 자리부터(「the votes」를 첫 「the」에 붙이지 않게)
    if (cw.length > 1) {
      const at = ans.findIndex((_, i) => cw.every((w, j) => !used[i + j] && ans[i + j] === w));
      if (at >= 0) {
        for (let j = 0; j < cw.length; j++) used[at + j] = true;
        return at;
      }
    }
    // 어형이 바뀐 보기(decide→decided, do→doing, simple→simplest)도 짝을 찾는다
    let k = ans.findIndex((a, i) => !used[i] && a === first);
    if (k < 0 && IRREG[first]) k = ans.findIndex((a, i) => !used[i] && IRREG[first]!.includes(a));
    if (k < 0) {
      const stem = first.length > 4 ? first.slice(0, -1) : first;
      k = ans.findIndex((a, i) => !used[i] && a.startsWith(stem));
    }
    if (k >= 0) used[k] = true;
    return k;
  });
  let good = 0;
  let pairs = 0;
  for (let i = 1; i < pos.length; i++) {
    if (pos[i - 1]! < 0 || pos[i]! < 0) continue;
    pairs++;
    if (pos[i]! > pos[i - 1]!) good++;
  }
  // 맞춰 볼 이웃이 둘도 안 되면(어형 보기 「bring / let / start …」처럼 낱말 꼴이 다른 것) 보지 않는다.
  // 12-09: 셋으로 두었더니 「the FPTP method / be / the / simple / of the three methods」 같은 짧은 보기가 정답 차례 그대로 남았다
  return pairs >= 2 ? good / pairs : 0;
}

/** 정답 글에서 그 소문항(1-2 등)의 답만 */
function answerPart(answer: string, label: string | undefined): string {
  if (!label) return answer;
  if (!/-/.test(label)) {
    // (A) … (B) … / (가) … (나) …
    const m = answer.match(new RegExp(`\\(${label}\\)\\s*([\\s\\S]*?)(?=\\s*\\([A-Z가-힣]\\)|\\s*/\\s*\\d+-\\d+\\s|$)`));
    return m?.[1] ?? answer;
  }
  const re = new RegExp(`${label.replace("-", "\\-")}\\s*([\\s\\S]*?)(?=\\s*/\\s*\\d+-\\d+\\s|$)`);
  return answer.match(re)?.[1] ?? answer;
}

function shuffle<T>(arr: T[], rnd: () => number): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/** 아무렇게나 섞어도 이웃 절반은 앞뒤가 맞는다(0.5). 넷 중 셋 넘게 맞으면 정답 차례를 따른 것 */
// 0.75에선 「whichever option / be / prefer / to both … / would / be / consider / the winner」(0.71)처럼 거의 정답 차례가 빠져 0.65로(12-09)
export const BANK_ORDER_LIMIT = 0.6;

/**
 * 문항 글의 보기 줄 가운데 정답 차례를 따르는 것을 섞은 글. 바꿀 것이 없으면 null.
 * 섞은 뒤 비율이 0.25~0.6(거꾸로 차례도 피함)이고 첫 조각이 정답 첫 낱말이 아닐 때까지 다시 섞는다.
 */
export function unscrambleWordBanks(
  questionText: string,
  correctAnswer: string,
  rnd: () => number = Math.random,
): string | null {
  const lines = String(questionText ?? "").split("\n");
  let changed = false;
  for (let i = 0; i < lines.length; i++) {
    const head = lines[i]!.trim().match(BANK_HEAD);
    if (!head) continue;
    // 보기가 태그와 같은 줄에 있으면 그 줄부터, 아니면 다음 줄부터. 여러 줄로 이어지면 다음 < 태그·빈 줄 앞까지 모두
    const sameLine = head[3]!.trim() !== "";
    const at = sameLine ? i : i + 1;
    if (at >= lines.length) continue;
    let end = at + 1;
    while (end < lines.length && lines[end]!.trim() !== "" && !lines[end]!.trim().startsWith("<")) end++;
    const rows = [sameLine ? head[3]! : lines[at]!, ...lines.slice(at + 1, end)];
    const line = rows.join(" / ");
    if (!line.includes(" / ")) continue;
    const bank = line.split(/\s*\/\s*/).map((w) => w.trim()).filter(Boolean);
    if (bank.length < 3) continue;
    const ans = answerPart(String(correctAnswer ?? ""), head[2]);
    if (bankOrderRatio(bank, ans) < BANK_ORDER_LIMIT) continue;
    const firstAns = words(ans)[0];
    // 정답과 같은 앞뒤 짝이 절반 이하이고 첫 조각이 정답 첫 낱말이 아닐 때까지(12-09 「영작 보기 순서가 똑같다」 — 짧은 보기도 끝까지)
    let best = bank;
    let bestR = Infinity;
    for (let t = 0; t < 400; t++) {
      const cand = shuffle(bank, rnd);
      const r = bankOrderRatio(cand, ans);
      const firstSame = words(cand[0]!)[0] === firstAns;
      const score = (r > 0.5 ? r : 0) + (firstSame ? 0.6 : 0) + Math.abs(r - 0.35) * 0.1;
      if (score < bestR) {
        bestR = score;
        best = cand;
      }
      if (r <= 0.5 && r >= 0.2 && !firstSame) break;
    }
    // 줄 수는 그대로 두고 조각을 고르게 나눠 담는다
    const n = rows.length;
    const per = Math.ceil(best.length / n);
    const out: string[] = [];
    for (let r = 0; r < n; r++) out.push(best.slice(r * per, (r + 1) * per).join(" / ") + (r < n - 1 && (r + 1) * per < best.length ? " /" : ""));
    const kept = out.filter((x) => x.trim() !== "");
    if (sameLine) kept[0] = `${head[1]} ${kept[0]}`;
    lines.splice(at, end - at, ...kept);
    i = at + kept.length - 1;
    changed = true;
  }
  return changed ? lines.join("\n") : null;
}

/** 저장된 작업 문항의 보기 줄을 정답 차례에서 떼어 놓는다. 바꾼 문항 수를 돌려준다 */
export async function unscrambleJobWordBanks(admin: SupabaseClient, jobId: string): Promise<number> {
  const { data } = await admin
    .from("generated_english_questions")
    .select("id,question_text,correct_answer")
    .eq("generation_job_id", jobId);
  let changed = 0;
  for (const r of (data ?? []) as Array<{ id: string; question_text: string | null; correct_answer: unknown }>) {
    if (!/보기>/.test(String(r.question_text ?? ""))) continue;
    if (typeof r.correct_answer !== "string") continue;
    const next = unscrambleWordBanks(String(r.question_text), r.correct_answer);
    if (!next) continue;
    const { error } = await admin.from("generated_english_questions").update({ question_text: next }).eq("id", r.id);
    if (!error) changed++;
  }
  return changed;
}
