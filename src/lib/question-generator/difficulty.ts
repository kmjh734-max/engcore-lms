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
  // 하는 없앴다(2026-12-10 선생님 「변형문제·동형 모두 중·상만」) — 예전 작업·기출 칸의 하도 중으로 만든다
  const level = (levelIn === "하" ? "중" : levelIn) ?? (option.isObjective && isGistChoiceType(option) ? "중" : null);
  if (!level) return "";
  const t = option.type;
  // 2026-12-10 밤 선생님 「보기 길이가 좀 긴 게 중요 — 단어 수준은 낮추지 말고」
  const WORDS = " LENGTH matters most: keep every choice at the long end of its word range (or longer), with joined clauses; keep the vocabulary level as set below — do not lower it, and never shorten a choice to fit a harder word.";
  const common: Record<TargetLevel, string> = {
    상: "TARGET DIFFICULTY 상 (심화 = clearly harder than the school exam: only top 10% students get it). Difficulty comes from COMPLEX STRUCTURE (participle clauses, inversion, stacked relative clauses, inserted clauses, appositives, nominalization) and close distractors — NOT from rare words: about 30% of content words at 고교필수~수능필수 level, never rare academic words (presumably, disposition, intermediary, render, discern, contingent upon, fabricate). Answer must not stand out: no choice alone has extreme words / a contrast frame / a different first word / a different length / the most passage words." + WORDS,
    중: "TARGET DIFFICULTY 중 (학교시험 수준 = our hand-written 직보 final mock level: a 고1 내신 exam at a competitive high school — NOT easy; average students miss some)." + WORDS,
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
    /*
     * 2026-12-10 선생님: 「빈칸도 너무 괜찮게 패러프레이징됐다」 — 호원고1 기말 5·16번이 중(학교 수준), 그보다 어려운 것이 상.
     * 5번: 원문 비유(keep playing the same game)를 비운 뒤 정답을 비유의 뜻(change your environment without addressing the underlying problem)으로.
     * 16번: 정답이 글 뒷부분 논지를 추상적으로 바꿔 말한 것(a matter of institutional responsibility rather than merely an individual concern).
     */
    blank: {
      상: "상 (학교 기출보다 어렵게): blank the passage's abstract central claim, the one the whole passage builds toward, whose support is spread over three or more places in different words. The key states it TWO levels more abstractly as a dense noun phrase or clause (12-18 words) and shares no content word with the passage except the subject noun. ALL FOUR distractors are in the same academic register and use the passage's concepts; at least THREE point the same way as the key and fail only in scope, condition or the direction of one relation (cause↔effect, means↔end, necessary↔sufficient); one fits the sentence right before the blank but contradicts the passage as a whole. A reader who catches only the general direction is left with two or three; exactly one fits; no riddles.",
      중: "중 (학교 기출 수준 = 호원고1 2026 기말 5·16번): blank the passage's abstract central claim whose support is spread over two or more places, each in different words. The key restates it one level more abstractly and shares no content word with the passage except the subject noun (12-16 words). ALL FOUR distractors are attractive: each uses the passage's core concepts and is partly supported, with ONE logic error (cause and effect reversed, scope widened or narrowed, the side the passage rejects); one of them fits the sentence right before the blank but contradicts the passage as a whole. At least TWO distractors point the SAME way as the key and fail only in scope, cause or condition — if all four point the opposite way, the key is found by direction alone (2026-12-10 실제 생성). Exactly one choice fits; no riddles. If the blanked words are a metaphor or idiom, the key is its plain INTERPRETATION in abstract words (keep playing the same game → change your environment without addressing the underlying problem). Distractors are school register too: each is an abstract, reasonable-sounding POSITION someone could seriously hold (a workplace challenge best addressed through improved communication; a psychological condition demanding greater attention to emotional well-being), written as a noun phrase or a clause of the same length and shape as the key — never a plain common-sense or obviously silly statement (not \"If you search longer, the right job will appear\", \"waiting for luck\", \"avoid all future dissatisfaction\") (2026-12-10 실제 생성에서 중 빈칸 오답이 이렇게 쉬웠다).",
      하: "",
    },
    structure: {
      상: "상 (harder than 중): the decisive cue is a meaning link two sentences away (a pronoun or a paraphrased idea that refers back past the next sentence), and the spot right before or after the key looks attractive at first reading but breaks the logic on careful reading — still exactly one position/order must remain coherent; a second plausible place makes the item defective. Never add a connector or phrase that is not in the passage (e.g. a new 'For that reason') to the given sentence or chunks.",
      // 2026-12-10 선생님 「홈페이지 동형도 손으로 쓴 파이널 수준으로」 — 앞 판 상을 중으로 올림
      중: "Choose a spot where the decisive cue is the content flow (what is said before and after) rather than an obvious 'However/For example' giveaway — but exactly one position/order must remain coherent; a second plausible place makes the item defective. Never add a connector or phrase that is not in the passage.",
      하: "Use a spot with clear cues (explicit connector + pronoun reference).",
    },
    grammar: {
      상: "상 (harder than 중): every underlined spot sits in a long embedded sentence (relative clause, participle phrase or inversion inside it); mix points that need the whole sentence structure to judge (the verb's real subject is 8+ words away, what vs. that after a preposition, a dangling participle whose subject differs). The wrong one(s) look natural; at least two correct ones look suspicious at first glance.",
      중: "Test subtle 내신 points in long sentences: long-distance subject–verb agreement, relative vs. what, participle vs. finite verb, parallelism, voice, inversion. The wrong one should look natural at first glance; the correct ones should look suspicious at first glance (e.g. a correct singular verb after a plural-looking phrase).",
      하: "Test clear basic grammar in short sentences; the error is noticeable to careful readers.",
    },
    vocabulary: {
      상: "상 (harder than 중): the wrong word fits its own sentence and even the next one; only the passage's overall logic (two or more sentences away) shows it is reversed. Target 수능필수-level words; the correct underlined words should include ones that look surprising but are right in context.",
      중: "Swap in context-dependent antonyms/near-antonyms that fit the local sentence but break the passage logic; target 고교필수~수능필수 words, not basic ones.",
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
  /*
   * 2026-12-10 선생님: 「학교 수준(호원고1 2026 기말 주제·제목·일치)을 중으로, 이보다 어려운 걸 상으로」.
   * 중 = 호원고 기말 그대로(주제 11~16낱말 명사구·논리 모양을 담은 정답·첫 문장 함정/입장 뒤집기/이웃 화제 오답),
   * 상 = 그보다 한 단계(오답 넷 모두 핵심 개념을 쓰고 논리 하나만 틀림), 하 = 그보다 쉽게.
   */
  /*
   * 2026-12-10 오후 선생님: 「아직도 중이 너무 쉽고 상이 학교 수준이랑 비슷하다」 — 앞 판의 상(오답 넷 모두 핵심 개념·논리 하나만 틀림·추상 명사구)을 중으로 내리고,
   * 상은 그보다 한 단계 더(두 단계 추상·오답이 정답과 같은 방향에서 범위·조건만 틀림·문장 구조 복잡). 하는 없다(중으로 처리).
   */
  byType.gist = {
    상: `${pairStep} 상 (학교 기출보다 확실히 어렵게 — 1등급 변별): the key restates the passage's whole logic TWO levels more abstractly — it names the underlying principle or tension behind the case, not the case itself, as one dense noun phrase with an embedded relation (… of A in B rather than C; … as a means of … at the expense of …), sharing almost no content words with the passage beyond the subject noun. ALL FOUR distractors use the passage's core concepts in the same academic register; at least TWO point the SAME way as the key and fail only in scope, condition or the direction of one relation, one is the opening-sentence trap restated abstractly, one flips the writer's stance with the same concept words. A student who only grasps the general direction must be left with two or three choices; only one survives a precise reading. No metaphors, no rare GRE words; never two choices that both state the whole point. REGISTER: abstract nouns dense (four or more per choice), embedded of-phrases and participles, at most a fifth of content words from the passage.`,
    중: `${pairStep} 중 (학교 기출 수준 = 호원고1 2026 기말 8·15·19번): the key restates the passage's WHOLE logic one level more abstractly than the passage words (cause + result, or concession + claim, in one choice), sharing few words with the passage beyond the subject noun. ALL FOUR distractors are attractive: each uses the passage's core concepts and is mostly right, with ONE decisive logic error (cause and effect reversed, a premise changed, the scope widened or narrowed, the writer's stance flipped). One of them must be the opening-sentence trap (the intro/concession the writer later qualifies, stated as if it were the point). The difference lies in logic; the key still names the subject; never two choices that both state the whole point; no metaphors. REGISTER: the school items' register — abstract academic noun phrases (three or more abstract nouns per choice), at most a quarter of content words shared with the passage.`,
    하: "",
  };


  /*
   * 내용일치·불일치는 「추상적으로 바꿔 쓰고 일부만 맞는 오답」(mcq 상)을 쓰면 판단 불가 보기가 나왔다
   * (2026-10-04 전수조사). 사실을 잇고 가려내는 것으로 어렵게 한다.
   */
  byType.fact = {
    /*
     * 2026-12-10 저녁 선생님 「내용불일치도 너무 쉽다」 — 보기가 지문 문장 하나씩 차례로 바꿔 쓴 꼴이라 문장 하나만 찾으면 풀렸다.
     * 앞 판 상(두 사실 잇기·부정/범위 틀)을 중으로, 상은 21번(추론할 수 없는 것)처럼 지문이 직접 말하지 않은 귀결까지.
     */
    상: "상 (학교 기출보다 어렵게 — 호원고1 21번 「추론」 수준): 28-34 English words (Korean 60-75 characters), at most about 40% of a choice's content words from the passage, no run of 4+ consecutive passage words except names/numbers. TRUE choices are not restatements but what the passage IMPLIES — a general principle, a consequence or a comparison the reader must draw from two or more sentences (\"is not entirely independent of\", \"did not always include\", \"would not work if …\"); at least two use a negative or scope frame. The false choice sounds like the most natural conclusion of the passage but reverses ONE relation the passage depends on (cause↔effect, necessary↔optional, above↔below, already↔not yet, strengthening↔weakening). A student who reads each sentence separately must NOT be able to decide; only a reader who connects the facts can. Still exactly one false choice, decidable from the passage. Never shorter than 28 words — COUNT them (2026-12-10 선생님 「상도 더 길게」).",
    중: "중 (학교 기출 수준 = 호원고1 2026 기말 9·12·21번): 24-30 English words (Korean 50-65 characters), at most about 40% of a choice's content words from the passage, no run of 4+ consecutive passage words except names/numbers. Each choice JOINS two facts from different sentences of the passage into one statement (with while / before / unlike / which / so that), so it must be checked against two places. Two TRUE choices use a negative or scope frame that keeps the meaning (\"is not entirely independent of\", \"is not limited to\"). The false choice is accurate in one half and flips ONE relation in the other half (position, order, cause↔effect, already/not yet, who-to-whom, a necessarily/perfectly-type absolute). Every choice still clearly true or false; position and order words name both things. The false choice must be PLAUSIBLE — it sounds like something the passage would say, consistent with common sense, and is wrong only in that one relation; never an obviously odd statement. Do not write the five choices in passage order, one sentence each.",
    하: "",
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
  /*
   * 2026-12-10 오후 선생님 「중이 너무 쉽다」 — 규칙 글만으로는 모델이 늘 쉬운 꼴로 돌아갔다(세 번 고쳐도 같음). 실제 학교 보기를 본보기로 붙인다.
   * 값은 늘리지 않는다(다시 만들기 없이 입력 몇 줄). 본보기 지문은 다른 지문이라 내용은 베끼지 말고 수준만 맞추게 한다.
   */
  /*
   * 2026-12-10 선생님 「경민고 파이널 문장 수준이 좋다 — 잉코어 안에서 중으로도 저 정도 나오게」: 경민고1 파이널 동형(손으로 쓴 것)
   * 보기를 유형별 본보기로 덧붙인다. 원가는 본보기 몇 줄(입력 낱말 100여 개)뿐, 다시 만들기·모델 바꿈 없음.
   */
  const FINAL_EX: Partial<Record<"gist" | "gistSentence" | "title" | "fact" | "blank", string>> = {
    gistSentence: "TARGET STANDARD (our best hand-written 고1 final mock — match this register, length and distractor logic, never its content): ① People are generally able to tell true statements from false ones once they have evaluated the same statements several times over a period of weeks. ② Statements that are factually accurate gain credibility through repetition, whereas repetition has little influence on how people rate false statements. ③ College students tend to trust general-knowledge statements more than other groups do, because their training requires them to evaluate claims frequently. ④ Repeated exposure to a statement tends to make people judge it as more believable, whether or not the statement is actually true. (key) ⑤ Researchers should repeat their experiments at regular intervals to make sure that the truth-ratings they collect remain consistent over time.",
    title: "TARGET STANDARD (our best hand-written 고1 final mock — match this register, never its content): ① Burnout Reframed: From Personal Weakness to Organizational Responsibility (key) ② Building Individual Resilience: The Surest Key to Preventing Burnout ③ How Clinicians Diagnose and Treat Burnout in Individual Patients ④ The WHO's Global Campaign to Shorten Excessive Working Hours ⑤ Why Economic Growth Inevitably Raises Stress Among Office Employees — distractors = the view the passage rejects / a detail / a neighbouring topic / a cause the passage never gives.",
    fact: "TARGET STANDARD (our best hand-written 고1 final mock — match this register and length, never its content): Classical economics assumes that resources are usually insufficient to satisfy everyone, which is why it relies on markets and pricing to direct goods toward their most beneficial uses. / The abundance of the Star Trek society is not limited to food, as its technology also enables nearly instant long-distance transport and communication across light-years. / The writer argues that generative AI, unlike the technology of Star Trek, is unlikely to make any dimension of our own society abundant in a comparable way. (false — one relation reversed)",
    blank: "TARGET STANDARD (our best hand-written 고1 final mock — match this register and length, never its content): ① is fixed by our genes and remains almost unchanged from one generation to the next ② is less harmonious because humans lack any real capacity for cooperation with others ③ is shaped largely by upbringing and can vary from one generation to the next (key) ④ follows predictable patterns that are triggered by chemical signals such as pheromones ⑤ depends entirely on the size of the group in which people happen to be raised.",
  };
  /*
   * 2026-12-11 선생님 「이걸로 만들자 — 홈페이지도 이 정도 수준을 상으로」: 발곡고2 심화 1회(손으로 쓴 것, 승인본) 보기.
   * 상은 경민고 파이널(FINAL_EX) 대신 이 본보기를 붙인다. 본보기의 쌍둥이 오답(정답과 낱말이 거의 같은 짝)은 「둘 중 하나가 답」이라 애매하다고 하셔서(12-11) 다른 말로 바꿔 둠.
   */
  const SIMHWA_EX: Partial<Record<"gist" | "title" | "fact" | "blank", string>> = {
    gist: "TARGET STANDARD 상 (our approved hand-written 심화 mock, 12-11 final — match this register, length and distractor logic, never its content): ① why idle hours should be regarded not as a chance for reflection but as a risk to be filled with productive tasks ② the detrimental emotions such as despair and irritation that free time tends to provoke in people without stimulating activities ③ how modern civilization has made boredom more prevalent by eliminating danger from most of our routine pursuits ④ the way dangerous circumstances make boredom impossible, implying that security is probably the underlying cause of destructive behavior ⑤ the value of treating unoccupied hours not so much as a burden as a chance to look inward and grow (key) — ① reverses the key in different words and structure, ③④ use the passage's concepts with a wrong link; plain 고교 words, the difficulty is in the structure.",
    title: "TARGET STANDARD 상 (our approved hand-written 심화 mock, 12-11 final — match this register and distractor logic, never its content): ① Too Risky to Continue: Why Virus Research Should Be Suspended Indefinitely ② Gene Therapy: The Only Promising Application of Viruses Today ③ How Viruses Have Already Become Dependable Weapons Against Cancer ④ Partial Knowledge, Vast Potential: Why We Should Keep Studying Viruses (key) ⑤ Why Classifying Every Virus Must Precede Any Viral Treatment — ① takes the key's concepts the opposite way in different wording.",
    fact: "TARGET STANDARD 상 (our approved hand-written 심화 mock — statements to judge, match this register and length, never its content): Scientists' limited knowledge of viruses stems largely from a research focus that, until recently, overlooked the viruses sustaining life. (true) / Since plankton feed on nutrients from bacteria killed by viruses, a decline in viral infections would leave plankton with more to eat. (false — the consequence is reversed) / Having traced the food chain in detail, the writer concludes that viruses regulate every other species as effectively as they do insects. (false — scope widened) — participle openers and embedded clauses; each needs two places in the passage.",
    blank: "TARGET STANDARD 상 (our approved hand-written 심화 mock, 12-11 final — match this register, length and distractor logic, never its content): ① acknowledged how much her own intervention had ruined an otherwise favorable first date ② attributed the failure of the evening not so much to Sai's attitude as to Ellen's abrupt departure ③ treated Sai's rejection of her guidance as a defect to correct rather than a choice to respect (key) ④ tolerated Sai's desire for distance from her and quietly respected his autonomy ⑤ interpreted his irritation as a momentary mood that solitude and relaxation would soon relieve — ④ reverses the key's judgment in different words; ② carries its own contrast frame so the key's frame is not unique.",
  };
  // 12-11 선생님: 정답과 낱말이 거의 같은 짝이 있으면 「둘 중 하나가 답」이 보여 애매하다 — 뒤집은 오답은 다른 말로
  const TWIN = " NO TWIN PAIR (상): no distractor may copy the key's wording or frame (two near-identical choices tell the student the answer is one of them). A distractor that reverses the key's relation must say it in different words and structure, as far from the key on the surface as the other choices are.";
  const SCHOOL_EX: Record<"gist" | "fact" | "blank", string> = {
    gist: "SCHOOL EXAMPLE (real 고1 exam, another passage — match this register and length, never its content): ① the historical development of traditional Korean kitchens and their role in modern housing ② the unique structure and operating principle of a traditional Korean floor-heating system (key) ③ the differences in the materials used to construct traditional houses in Korea and other countries ④ the environmental problems caused by traditional heating systems and possible ways to solve them ⑤ the cultural significance of cooking practices and heating devices in traditional Korean households. Every choice is a 12-15 word noun phrase (the + abstract noun + of …), no how/why clause.",
    fact: "SCHOOL EXAMPLE (real 고1 exam, another passage — match this register and length, never its content): People's understanding of who they are is not entirely independent of the conditions in which they live. / People's identities did not always include a sense of being citizens of nation-states. / The scope of our responsibilities to others is not limited to our immediate communities. / Water purification technology for space is now being developed continuously and has not yet been integrated into our daily lives. / The first water purification system was equipped with cartridges that worked perfectly for all kinds of missions. — 14-20 words, the passage's facts restated with new verbs and frames.",
    blank: "SCHOOL EXAMPLE (real 고1 exam, another passage — match this register and length, never its content): ① an inevitable consequence of modern working conditions ② a clinical matter requiring treatment before organizational reform ③ a workplace challenge best addressed through improved communication ④ a psychological condition demanding greater attention to emotional well-being ⑤ a matter of institutional responsibility rather than merely an individual concern (key). Every distractor is an abstract, reasonable-sounding position someone could hold — never a plain common-sense statement.",
  };
  /*
   * 2026-12-10 모의고사 지문 시험: 거짓 보기의 사실을 참 보기가 그대로 다시 말해(「소수만 로마 태생」 참 + 「다수가 로마 태생」 거짓,
   * 「돌이 통로 위」 참 + 「돌이 통로 아래」 거짓) 두 보기만 견주면 답이 나왔다. 주제는 정답만 how 절이고 나머지는 명사구였다.
   */
  const NO_TWIN = " TWIN CHECK: the fact you flipped in the false choice must NOT appear (true or flipped) in any other choice — no other choice may mention the same pair of things (the same kings, the same stones-and-passage); otherwise comparing two choices gives the answer away.";
  const SAME_FORM = " FORM CHECK: all five choices in ONE grammatical form — all \"the … of …\" noun phrases, or all starting with the SAME wh-word (all how, or all why — never a mix of whether/how/why); never only the key (or only one choice) in a different form. LENGTH CHECK: the key is neither the shortest nor the longest of the five and is as detailed as the others (a short, plain key next to long distractors gives the answer away).";
  // 2026-12-10 밤 경민고1 12번: 정답만 「methods for …」, 하나는 「an examination of …」로 꼴이 달라 답이 보였고, 글이 끝에서 예고만 한 내용(접근성 갖추는 방법)을 주제로 골랐다
  const TOPIC_THE = " Every topic choice begins with the word \"the\" (never methods / ways / an examination of). The key states what the WHOLE passage argues (e.g. why X matters and for whom), not what the last sentence only announces for later.";
  const HARDER = " 상 must be clearly HARDER than that school example: longer, more abstract, and more distractors that are almost right.";
  const gist = option.isObjective && isGistChoiceType(option);
  const group = !option.isObjective
    ? "subjective"
    : gist
      ? "gist"
    : t === "order"
      ? "order"
    : t === "content_true" || t === "content_false" || t === "content_count"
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
  // 제목은 학교 본보기가 시험 지문 하나(19번)뿐이라 붙이지 않는다(주제 본보기를 제목에 쓰면 명사구 제목만 나온다)
  const exKey = group === "gist" ? (t === "title" || option.choiceLanguage !== "english" ? null : "gist") : group === "fact" || group === "blank" ? (option.choiceLanguage === "korean" && group === "fact" ? null : group) : null;
  const example = exKey ? `\n- ${SCHOOL_EX[exKey]}${level === "상" ? HARDER : " 중 = at least this level (longer is fine)."}` : "";
  // 경민고1 파이널 본보기(12-10): 영어 보기 주제류·제목·일치·빈칸. 요지(문장 보기)는 명사구 학교 본보기 대신 문장 본보기를 쓴다.
  const finKey = option.choiceLanguage !== "english" ? null
    : group === "gist" ? (t === "title" ? "title" : t === "summary_mcq" ? "gistSentence" : null)
    : group === "fact" || group === "blank" ? group : null;
  const simKey = level !== "상" || option.choiceLanguage !== "english" ? null
    : group === "gist" ? (t === "title" ? "title" : t === "topic" ? "gist" : null)
    : group === "fact" || group === "blank" ? group : null;
  const finalEx = simKey && SIMHWA_EX[simKey] ? `\n- ${SIMHWA_EX[simKey]}`
    : finKey && FINAL_EX[finKey] ? `\n- ${FINAL_EX[finKey]}${level === "상" ? " 상 must be HARDER than this standard." : " 중 = this standard."}` : "";
  const twin = level === "상" && (group === "gist" || group === "blank" || group === "mcq") ? `\n-${TWIN}` : "";
  const check = group === "fact" && t !== "content_count" ? `\n-${NO_TWIN}` : group === "gist" && t !== "title" ? `\n-${SAME_FORM}${t === "topic" && option.choiceLanguage === "english" ? TOPIC_THE : ""}` : "";
  return `- ${common[level]} ${byType[group]![level]}${length ? `\n- ${length}` : ""}${finKey === "gistSentence" ? "" : example}${finalEx}${twin}${check}`;
}

/** 하·중·상 설계를 받는 대의 파악 유형: 주제·제목·요지 + 함축 의미(영어·한글 문장 보기) */
export function isGistChoiceType(option: QuestionTypeOption): boolean {
  const code = (option as { aingkaCode?: string }).aingkaCode;
  return option.type === "topic" || option.type === "title" || option.type === "summary_mcq" || code === "함축의미추론";
}

/** 선지 길이(영어 낱말) — 2026-12-10 저녁: 중 15~20(학교 기출 12.8낱말보다 길게 — 「연습이 어려워야 실전이 쉽다」) · 상 18~24. 하는 없앰(중과 같게). 제목은 7~10낱말. */
// 2026-12-10 밤 홈페이지 동형(경민고1) vs 손으로 쓴 파이널: 요지 16.6 vs 21.6낱말 — 중을 파이널 길이로 올린다(선생님 「보기 길이가 긴 게 중요」)
export const GIST_WORDS: Record<TargetLevel, [number, number]> = { 하: [18, 24], 중: [18, 24], 상: [20, 26] };

function gistChoiceLength(option: QuestionTypeOption, level: TargetLevel): string {
  if (option.type === "title") return "LENGTH: titles 7–10 words at every level (2 or 3 of the five in the \"Short Head: explanation\" colon form) — the level shows in the distractors, not in longer titles. Every title, the key above all, reads like a real headline (a \"Short Head: explanation\" or a verb-led title such as \"Burnout Reframed: …\" / \"Why …\" / \"How …\") — never a bare stack of nouns and participles like \"Physical Constants Enabling Cosmic Formation and Biological Evolution\".";
  if (option.choiceLanguage !== "english") {
    return "LENGTH: Korean choices grow with the level — 하 short and plain, 중 a bit longer with the relation spelled out, 상 the longest, carrying two linked ideas; all five of similar length. The exam-wide average choice length in [원래 시험지의 수준] mixes every type (word choices, titles) — do NOT shorten these choices to it; only THIS SCHOOL'S ORIGINAL ITEM note, when it gives this item's own choice length, overrides the range.";
  }
  const [lo, hi] = GIST_WORDS[level];
  return `LENGTH: every choice ${lo}–${hi} English words, all five of similar length (the key must not be the longest). The exam-wide average choice length in [원래 시험지의 수준] mixes every type (word choices, titles) — do NOT shorten these choices to it; only THIS SCHOOL'S ORIGINAL ITEM note, when it gives this item's own choice length, overrides the range.`;
}
