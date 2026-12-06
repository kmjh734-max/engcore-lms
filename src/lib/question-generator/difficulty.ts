import type { QuestionTypeOption } from "@/lib/question-generator/types";

export type TargetLevel = "상" | "중" | "하";

/**
 * 문항 난이도(상·중·하)를 유형마다 실제로 손댈 수 있는 곳으로 바꿔 알려 준다.
 * 예전에는 "기본/내신/고난도"를 받아도 프롬프트에 쓰지 않아 난이도가 바뀌지 않았다.
 */
export function targetLevelFromOverall(overall: string | null | undefined): TargetLevel | null {
  if (overall === "고난도") return "상";
  if (overall === "내신") return "중";
  // "기본"은 예전 결과를 그대로 둔다
  return null;
}

export function difficultyRule(option: QuestionTypeOption, levelIn: TargetLevel | null | undefined): string {
  // 대의 파악은 유형 지시가 이 규칙을 가리키므로 작업 난이도 「기본」이어도 중으로 준다
  const level = levelIn ?? (option.isObjective && isGistChoiceType(option) ? "중" : null);
  if (!level) return "";
  const t = option.type;
  const common: Record<TargetLevel, string> = {
    상: "TARGET DIFFICULTY 상 (top 20% students separate here).",
    중: "TARGET DIFFICULTY 중 (average 내신 level).",
    하: "TARGET DIFFICULTY 하 (most students should get it right, still not trivial).",
  };
  const byType: Record<string, Record<TargetLevel, string>> = {
    /*
     * 상을 「추상적으로·애매하게」가 아니라 「더 길고 세부가 많게」로 바꾼다(선생님 말씀 2026-10-04: 너무 어렵게 만들려다 애매해진다).
     * 예전 상 문구 「abstract, no shared key words」는 제목 정답이 글감을 감추는 원인이었다(전수조사 17%).
     */
    mcq: {
      상: "Key is reworded (not copied) but still names the passage's subject in plain words; choices are somewhat longer and carry more of the passage's detail than at 하. ≥3 distractors that are partly true, too narrow or too broad, or reverse a relation — each CLEARLY worse than the key for one nameable reason. Never two choices that both state the whole main point. No abstract or metaphorical wording, no rare words. Choice lengths balanced.",
      중: "Correct choice paraphrased; 2 strong distractors that reuse passage words with a meaning shift.",
      하: "Correct choice close to the passage wording; distractors clearly contradict or are off-topic (but not absurd).",
    },
    blank: {
      상: "Blank a key phrase tied to the passage's main point; its clues are elsewhere in the passage in different words (not a repeated word), so the student must read the whole passage. Exactly one choice fits; each distractor is clearly wrong for one nameable reason (opposite, only one part, unrelated detail). Longer choices are fine; no riddles or abstract wording that could fit two ways.",
      중: "Blank a key phrase supported by 1–2 clues elsewhere in the passage.",
      하: "Blank a phrase whose meaning is restated nearby; clue is direct.",
    },
    structure: {
      상: "Choose a spot where the decisive cue is the content flow (what is said before and after) rather than an obvious 'However/For example' giveaway — but exactly one position/order must remain coherent; a second plausible place makes the item defective. Never add a connector or phrase that is not in the passage (e.g. a new 'For that reason') to the given sentence or chunks.",
      중: "Use a normal spot with one clear cue (connector, pronoun, or article).",
      하: "Use a spot with clear cues (explicit connector + pronoun reference).",
    },
    grammar: {
      상: "Test subtle points: long-distance subject–verb agreement, relative vs. what, participle vs. finite verb, parallelism in long sentences, inversion. The wrong one should look natural at first glance.",
      중: "Test core 내신 grammar (tense/voice, relative pronouns, to-V vs -ing, agreement) in medium-length sentences.",
      하: "Test clear basic grammar in short sentences; the error is noticeable to careful readers.",
    },
    vocabulary: {
      상: "Swap in context-dependent antonyms/near-antonyms that fit the local sentence but break the passage logic; target less common words.",
      중: "Swap in a clear antonym that breaks the sentence meaning.",
      하: "Swap in an obviously opposite common word.",
    },
    subjective: {
      상: "Add conditions: word-form change + one added word, or 2 grammar points in one answer; a longer target sentence.",
      중: "One or two conditions (e.g., use all given words, change one form).",
      하: "Simple conditions; short target sentence taken almost directly from the passage.",
    },
  };
  /*
   * 대의 파악(주제·제목·요지·함축) 선지의 하·중·상 — 윌링어학원 피드백(2026-12-06 「선지 난이도를 결정하는 5가지 기준」:
   * 어휘·구문·바꿔 쓰기·논리 판단·오답 매력도)을 그대로 옮긴다. 예전 하는 「오답은 분명히 틀리거나 주제 밖」이라
   * 본문 대조만으로 풀렸고, 하·상 선지 길이가 같았다(최근 주제 영어 하·상 모두 중간값 10낱말).
   * 개념 쌍(실제↔인식, 원인↔결과 …)을 먼저 뽑고 오답마다 하나만 뒤집게 해, 해설의 [왜곡] 줄로 남긴다.
   * 상의 「추상적·애매하게 금지」(선생님 2026-10-04)는 그대로 둔다 — 어렵게 하는 곳은 논리이지 낱말이 아니다.
   */
  const pairStep =
    "CONCEPT PAIRS FIRST: before writing choices, find 2–4 pairs of ideas the passage keeps apart (e.g. actual support ↔ perceived support, cause ↔ effect, personal belief ↔ public expression, action ↔ attitude, part ↔ whole). Build each attractive distractor by flipping or distorting exactly ONE of them, so every wrong choice fails for one nameable reason and only the key survives. In the explanation, give each wrong choice one line that starts 「[왜곡]」 and names the passage's idea and what the choice turned it into (예: [왜곡] 실제 지지도 → 인식된 지지도).";
  byType.gist = {
    상: `${pairStep} 상 (고2·3 상위권·수능 고난도): restate the passage's WHOLE logic from a different angle, combining two or more pieces of information in one choice — not single expressions. The key AND all four distractors use the passage's core concepts (the passage's key topic words belong in every choice; vary everything else — the other words and the sentence frame) — so spotting repeated key words cannot find the answer; all four distractors are attractive — mostly sound, but each has ONE decisive logic error (cause and effect distorted or reversed, a premise changed, the scope widened or narrowed). The difference lies in logic, not in vocabulary. The key still names the passage's subject in plain words; never two choices that both state the whole main point; no overly academic, abstract or metaphorical wording, no rare words.`,
    중: `${pairStep} 중 (고1 심화~고2 내신): paraphrase key expressions with common 수능 synonyms at the phrase level (not one-word swaps); 2–3 attractive distractors, each mixing up one concept pair (cause ↔ effect, actual ↔ perceived, belief ↔ expression, action ↔ attitude), so understanding only part of the passage is not enough.`,
    하: `${pairStep} 하 (고1 기본): one core concept carries the set; keep some of the passage's key words, simple sentences (one relative or adverb clause at most). At least ONE attractive distractor reuses the passage's key words but gets that core concept wrong; the others may be plainer but never off-topic or absurd. Matching words against the passage alone must NOT find the key — the key restates the idea, the trap copies words.`,
  };
  /*
   * 내용일치·불일치는 「추상적으로 바꿔 쓰고 일부만 맞는 오답」(mcq 상)을 쓰면 판단 불가 보기가 나왔다
   * (2026-10-04 전수조사). 사실을 잇고 가려내는 것으로 어렵게 한다.
   */
  byType.fact = {
    /*
     * 선생님 결정(2026-10-04): 상·하는 문장 길이와 담는 세부로 나눈다. 「두 문장 잇기·누가 말했나」로
     * 어렵게 하려다 보니 애매한 보기가 나왔다. 상도 사실 하나만 담되, 그 문장의 조건·수치·이유·대상을
     * 함께 담아 길게 쓰고 문장 구조를 더 바꾼다. 참·거짓은 하와 똑같이 분명해야 한다.
     */
    상: "LONGER choices (roughly 15-22 words in English; Korean about 30-50 characters). Still ONE fact from the passage, but carry that sentence's details with it (the condition, number, reason, place or person the same sentence states), and restructure the sentence somewhat (clause order, active/passive). When false, the one changed element may sit inside those details. Do not link separate sentences or add anything the passage lacks; every choice is as clearly true or false as at 하. A natural, grammatical sentence comes first — never pad, never translate word for word (Korean must read like a native exam sentence, with people or things — not sounds or lines — as the ones who perceive or act).",
    중: "Each choice checks one explicit fact, plainly reworded (roughly 12-16 words in English).",
    하: "SHORTER choices (roughly 8-13 words in English; Korean about 15-30 characters). One explicit fact from one sentence, wording close to the passage; who and what are obvious; a false choice has one clear change. A complete, grammatical sentence comes first — never drop articles or prepositions to make it short.",
  };
  /*
   * 순서추론의 상·하는 지시문(첫 문단)을 바꿔 쓰느냐뿐이다(선생님 말씀 2026-10-04). 유형 규칙에 이미 있으니
   * 단서·자르는 자리는 상·하 같게 둔다 — 「단서를 덜 드러나게」는 순서가 둘이 되는 위험만 키운다.
   */
  byType.order = {
    상: "Only difference from 하: the lead-in is paraphrased (see the type rules). Split points and cues are chosen exactly as at 하; exactly one order must work.",
    중: "Keep the passage wording; exactly one order must work.",
    하: "Keep the passage wording; exactly one order must work.",
  };
  const gist = option.isObjective && isGistChoiceType(option);
  const group = !option.isObjective
    ? "subjective"
    : gist
      ? "gist"
    : t === "order"
      ? "order"
    : t === "content_true" || t === "content_false"
      ? "fact"
    : t === "sentence_blank"
      ? "blank"
      : t === "sentence_insertion" || t === "irrelevant_sentence"
        ? "structure"
        : t === "grammar"
          ? "grammar"
          : t === "vocabulary"
            ? "vocabulary"
            : "mcq";
  const length = gist ? gistChoiceLength(option, level) : "";
  return `- ${common[level]} ${byType[group]![level]}${length ? `\n- ${length}` : ""}`;
}

/** 하·중·상 설계를 받는 대의 파악 유형: 주제·제목·요지 + 함축 의미(영어·한글 문장 보기) */
export function isGistChoiceType(option: QuestionTypeOption): boolean {
  const code = (option as { aingkaCode?: string }).aingkaCode;
  return option.type === "topic" || option.type === "title" || option.type === "summary_mcq" || code === "함축의미추론";
}

/** 선지 길이(영어 낱말) — 피드백 표: 하 12~18 · 중 16~23 · 상 18~28. 제목은 제목 길이 그대로. */
export const GIST_WORDS: Record<TargetLevel, [number, number]> = { 하: [12, 18], 중: [16, 23], 상: [18, 28] };

function gistChoiceLength(option: QuestionTypeOption, level: TargetLevel): string {
  if (option.type === "title") return "LENGTH: titles keep a normal title length at every level — the level shows in the distractors, not in longer titles.";
  if (option.choiceLanguage !== "english") {
    return "LENGTH: Korean choices grow with the level — 하 short and plain, 중 a bit longer with the relation spelled out, 상 the longest, carrying two linked ideas; all five of similar length. The exam-wide average choice length in [원래 시험지의 수준] mixes every type (word choices, titles) — do NOT shorten these choices to it; only THIS SCHOOL'S ORIGINAL ITEM note, when it gives this item's own choice length, overrides the range.";
  }
  const [lo, hi] = GIST_WORDS[level];
  return `LENGTH: every choice ${lo}–${hi} English words, all five of similar length (the key must not be the longest). The exam-wide average choice length in [원래 시험지의 수준] mixes every type (word choices, titles) — do NOT shorten these choices to it; only THIS SCHOOL'S ORIGINAL ITEM note, when it gives this item's own choice length, overrides the range.`;
}
