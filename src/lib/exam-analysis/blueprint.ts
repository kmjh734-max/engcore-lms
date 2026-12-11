import { findOptionByKey } from "@/lib/question-generator/question-types";
import type { BlueprintSlot } from "@/lib/question-generator/types";
import { typeNameFromKey, type ExamItemRow, type ExamLevel } from "@/lib/exam-analysis/types";

/**
 * 분석한 시험지 → 동형모의고사 설계도.
 * 문항마다 변형문제 유형(선택지 key)·난이도·배점을 정하고, 같은 지문에 달린 문항끼리 묶는다.
 * 변형문제로 아직 못 만드는 유형은 가장 가까운 유형으로 대신하고 표시한다.
 */

export type MockSlot = BlueprintSlot & {
  /** 원래 시험지 유형 이름 */
  sourceType: string;
  /** 만들 유형 이름 */
  typeLabel: string;
  /** 비슷한 유형으로 대신했는가 */
  substituted: boolean;
  /** 같은 지문 묶음 번호 */
  group: number;
  /** 원래 시험지가 이 문항 지문을 바꿔 써서 냈는가(원문 대조) — 「지문 바꿔 쓰기」 기본값을 정한다 */
  passageRewritten?: boolean;
  /** 원래 시험지 이 문항 지문이 교과서였는지 모의고사·외부였는지 — 지문 배정 비율을 맞춘다 */
  sourceKind?: "textbook" | "mock" | null;
  /** 원래 문항 정답이 본문 그대로/바꿔 말함 — 설계도 화면에 보인다 */
  answerStyle?: "verbatim" | "paraphrase" | "partial" | null;
  /** 함께 본 다른 기출에서 꼴을 가져왔으면 그 시험 이름·번호(「2026 1학기 중간 서술 3」) */
  fromRef?: string;
};

/**
 * 지문이 짧아 그 유형으로 낼 수 없으면 같은 난이도의 다른 유형 — 선생님 2026-12-02 「지문이 너무 짧으면 순서 문제 같은 데
 * 적합하지 않으니 다른 문항으로」. 지문은 그대로 두고 유형만 바꾼다(예전엔 다른 긴 지문으로 옮겨 같은 지문이 두 번 나왔다).
 * 삽입·무관 문장은 6문장, 순서 배열은 5문장이 있어야 한다. 바꿀 필요 없으면 null.
 */
export function shortPassageFallback(optionKey: string, sentences: number, level: "상" | "중" | "하"): string | null {
  const tier = level === "상" ? "high" : "low";
  if (/^(sentence_insertion|irrelevant_sentence):/.test(optionKey) && sentences < 6) {
    return sentences >= 5 ? `order:na:${tier}:순서추론` : `sentence_blank:en:${tier}:빈칸추론`;
  }
  if (/^order:/.test(optionKey) && sentences < 5) return `sentence_blank:en:${tier}:빈칸추론`;
  /*
   * 요약은 글 전체를 묶어야 하는데 5문장짜리 조각이면 일부분 요약이 된다(윌링 신도림고1 동형 2번, 64낱말 마무리 단락
   * 2026-12-03 「요약문이 일부분」). 6문장이 안 되면 객관식은 빈칸추론, 서술형은 제시어 배열로.
   */
  if (/요약/.test(optionKey) && !/^summary_mcq:/.test(optionKey) && sentences < 6) {
    return /^summary_short:|^writing:/.test(optionKey)
      ? level === "하" ? "writing:na:default:제시어배열기본" : "writing:na:default:제시어배열어형변화"
      : `sentence_blank:en:${tier}:빈칸추론`;
  }
  return null;
}

/** 함께 볼 기출 하나 — 같은 학교 다른 학기·다른 해 시험 */
export type RefExam = { id: string; label: string; slots: MockSlot[] };

/**
 * 틀은 이번(최신) 기출, 유형 꼴은 여러 기출에서 — 선생님 2026-12-02 「여러 기출을 입력할 수 있게」, 고른 방식
 * 「틀은 최신, 유형은 여러 기출」, 2026-12-06 「여러 기출을 반영해서 동형을 할 수 있도록」(객관식까지).
 * 번호·배점·난이도·지문 묶음은 이번 시험 그대로 두고, 앞 칸과 유형이 겹치는 칸만 함께 본 기출에 나왔는데 이번 시험에
 * 없는 꼴(조건·발문 메모까지)로 바꾼다 — 객관식은 객관식으로, 서술형은 서술형으로, 꼴마다 한 번, 여러 기출에 자주 나온 꼴부터.
 * 이번 시험 유형은 하나씩은 꼭 남는다(겹친 둘째 칸부터 바꾼다). 순서·삽입·무관은 지문 길이·묶음 규칙이 있어 바꾸지도, 넣지도 않는다.
 * 객관식 꼴은 칸 난이도에 맞는 상·하 버전으로 넣는다. 화면과 서버가 같은 함수를 쓴다.
 */
export function widenWithReferences(main: MockSlot[], refs: RefExam[]): MockSlot[] {
  if (!refs.length) return main;
  const subj = (k: string) => isSubjectiveOptionKey(k);
  const structural = (k: string) => /^(order|sentence_insertion|irrelevant_sentence):/.test(k);
  // 난이도 버전(low·high)과 선지 말(영어·한글)을 뺀 유형 이름 — 「주제 하」와 「주제 상」, 「내용 불일치 영어」와 「한글」은 같은 꼴
  const idOf = (k: string) => {
    const [b, , , c] = k.split(":");
    return `${b}:${c}`;
  };
  // 다른 기출에서 가져온 객관식은 되도록 영어 선지로(선생님 2026-12-06 「웬만하면 영어로 다 나오게」)
  const toEnglish = (k: string) => {
    const [b, l, d, c] = k.split(":");
    if (l !== "ko" || !/^(topic|title|content_true|content_false|content_count|summary_mcq)$/.test(b!)) return k;
    return b === "summary_mcq" ? `summary_mcq:en:default:${c}` : `${b}:en:${d}:${c}`;
  };
  const swappable = (k: string) => subj(k) || !structural(k);
  const mainIds = new Set(main.map((m) => idOf(m.optionKey)));
  const pool: { slot: MockSlot; label: string; freq: number }[] = [];
  const freq = new Map<string, number>();
  for (const r of refs) {
    for (const id of new Set(r.slots.map((x) => idOf(x.optionKey)))) freq.set(id, (freq.get(id) ?? 0) + 1);
  }
  for (const r of refs) {
    for (const x of r.slots) {
      const id = idOf(x.optionKey);
      if (!swappable(x.optionKey) || mainIds.has(id) || pool.some((p) => idOf(p.slot.optionKey) === id)) continue;
      pool.push({ slot: x, label: `${r.label} ${x.no}`.trim(), freq: freq.get(id) ?? 0 });
    }
  }
  pool.sort((a, b) => b.freq - a.freq);
  const seen = new Set<string>();
  const usedRef = new Set<string>();
  return main.map((s) => {
    const id = idOf(s.optionKey);
    if (!swappable(s.optionKey) || !seen.has(id)) {
      seen.add(id);
      return s;
    }
    const sameGroup = new Set(main.filter((m) => m.group === s.group && m.no !== s.no).map((m) => idOf(m.optionKey)));
    const cand = pool.find(
      (p) => subj(p.slot.optionKey) === subj(s.optionKey) && !usedRef.has(idOf(p.slot.optionKey)) && !sameGroup.has(idOf(p.slot.optionKey))
    );
    if (!cand) return s;
    usedRef.add(idOf(cand.slot.optionKey));
    const [b, l, d, c] = (subj(cand.slot.optionKey) ? cand.slot.optionKey : toEnglish(cand.slot.optionKey)).split(":");
    const optionKey = !subj(cand.slot.optionKey) && (d === "low" || d === "high") ? `${b}:${l}:${s.level === "상" ? "high" : "low"}:${c}` : `${b}:${l}:${d}:${c}`;
    return {
      ...s,
      optionKey,
      typeLabel: cand.slot.typeLabel,
      sourceType: cand.slot.sourceType,
      substituted: cand.slot.substituted,
      schoolNote: cand.slot.schoolNote,
      answerStyle: cand.slot.answerStyle ?? null,
      fromRef: cand.label,
    };
  });
}

type Pick = { key: string; substituted?: boolean };

/** 문항표 유형 이름 → 변형문제 유형. 상이면 상 버전, 아니면 하 버전을 고른다 */
function pickByName(name: string, level: ExamLevel, isSubjective: boolean): Pick {
  const [plain, langPart] = name.split(" · ");
  const lang = langPart?.includes("한글") ? "ko" : "en";
  const hi = level === "상" ? "high" : "low";
  const table: Record<string, Pick> = {
    주제: { key: `topic:${lang}:${hi}:주제추론` },
    제목: { key: `title:${lang}:${hi}:제목추론` },
    요지: { key: lang === "en" ? "summary_mcq:en:default:요지추론" : `summary_mcq:ko:${hi}:요지추론` },
    주장: { key: `summary_mcq:ko:${hi}:요지추론`, substituted: true },
    목적: { key: "underlined_inference:en:default:목적추론" },
    "심경·분위기": { key: "underlined_inference:en:default:심경추론" },
    "내용 일치": { key: `content_true:${lang}:${hi}:내용일치` },
    "내용 불일치": { key: `content_false:${lang}:${hi}:내용불일치` },
    "일치 개수": { key: `content_count:${lang}:${hi}:일치개수` },
    // 객관식 지칭은 변형문제에 없어 밑줄 의미로(내용 일치보다 가깝다), 서답형은 지칭 서술
    "지칭 대상": isSubjective ? { key: "writing:na:default:지칭대명사서술" } : { key: "underlined_inference:en:default:함축의미추론", substituted: true },
    "빈칸 추론": { key: `sentence_blank:en:${hi}:빈칸추론` },
    "순서 배열": { key: `order:na:${hi}:순서추론` },
    "문장 삽입": { key: `sentence_insertion:na:${hi}:문장삽입` },
    "무관한 문장": { key: `irrelevant_sentence:na:${hi}:무관한문장` },
    "밑줄 의미": { key: "underlined_inference:en:default:함축의미추론" },
    // 요약문 완성 객관식을 따로 만든다(윌링 2026-11-23 「객관식 요약문이 없다」)
    "요약문 완성": { key: level === "상" ? "sentence_blank:en:high:요약완성AB" : "sentence_blank:en:mid:요약완성AB" },
    연결어: { key: "sentence_blank:en:default:연결어빈칸" },
    "어법 판단": { key: "grammar:na:default:어법추론" },
    "어법 (개수)": { key: "grammar:na:default:어법개수" },
    "어휘 판단": { key: "vocabulary:na:default:어휘추론" },
    "어휘 (개수)": { key: "vocabulary:na:default:어휘개수" },
    영영풀이: { key: "vocabulary:na:default:어휘추론", substituted: true },
    "조건 영작(배열)": { key: level === "하" ? "writing:na:default:제시어배열기본" : "writing:na:default:제시어배열어형변화" },
    "요약문 영작": { key: "summary_short:na:default:요약문빈칸영작" },
    "어법 오류 수정": { key: level === "상" ? "grammar:na:default:어법오류수정3" : "grammar:na:default:어법오류수정2" },
    "우리말 조건 영작": { key: isSubjective ? "writing:na:default:문법조건영작" : "writing:na:default:제시어배열단어추가", substituted: true },
    "빈칸 영작": { key: "summary_short:na:default:요약문빈칸2단어", substituted: true },
    "본문 찾아 쓰기": { key: "summary_short:na:default:요약문빈칸3단어", substituted: true },
    "요약표 수정": { key: "summary_short:na:default:요약표빈칸단어", substituted: true },
    "의미 설명": { key: "writing:na:default:특정표현의미서술" },
    "제목 쓰기": { key: "writing:na:default:주제문작성", substituted: true },
    "주제 쓰기": { key: "writing:na:default:주제문작성" },
    "답할 수 있는 질문": { key: "sentence_blank:en:default:답변가능개수" },
    "개념 적용": { key: "sentence_blank:en:default:사례분류" },
    "사례 선택": { key: "sentence_blank:en:default:사례분류" },
  };
  const nm = plain?.trim() ?? "";
  const hit = table[nm] ?? table[NAME_ALIAS[nm] ?? ""] ?? table[NAME_ALIAS[nm.replace(/\s+/g, "")] ?? ""];
  if (hit) return hit;
  return isSubjective
    ? { key: "writing:na:default:제시어배열어형변화", substituted: true }
    : { key: `content_true:en:${hi}:내용일치`, substituted: true };
}

/** 분석이 준 key가 그대로 쓸 수 있으면 난이도에 맞는 버전으로 바꿔 쓴다 */
function pickByKey(typeKey: string, level: ExamLevel): Pick | null {
  if (!findOptionByKey(typeKey)) return null;
  const [base, lang, diff, code] = typeKey.split(":");
  if (diff === "low" || diff === "high") {
    const want = `${base}:${lang}:${level === "상" ? "high" : "low"}:${code}`;
    if (findOptionByKey(want)) return { key: want };
  }
  return { key: typeKey };
}

/**
 * 발문을 보고 유형을 바로잡는다 — 분석이 준 유형 키·이름보다 먼저(선생님 2026-11-24 「올린 시험지 유형을 제대로 반영」).
 * 올라온 829문항 대조: 「한 문장으로 요약 … (A), (B)」 50문항이 「요지(영)」 키를 받아 동형에서 영어 요지 다섯 문장 고르기로
 * 바뀌었다. 「답할 수 있는 질문」「예시로 적절한」「가리키는」도 이름이 표와 달라 내용 일치로 대신됐다.
 */
function pickByStem(it: ExamItemRow): Pick | null {
  const stem = String(it.stem ?? "").replace(/\s+/g, " ");
  const hi = it.level === "상" ? "high" : "low";
  if (!stem) return null;
  if (!it.is_subjective) {
    // 요약문 완성(객관식): 한 문장으로 요약 + 빈칸 (A)(B)
    if (/요약/.test(stem) && /\(A\)|빈칸/.test(stem))
      return { key: it.level === "상" ? "sentence_blank:en:high:요약완성AB" : "sentence_blank:en:mid:요약완성AB" };
    // 구현고2 대조(선생님 2026-11-24 「분석 유형과 다르게 나온다」「어법과 어휘 구분이 안 된다」)
    // 빈칸 여럿 (a)~(e) 중 「적절하지 않은」 말 — 한 빈칸 고르기가 아니라 낱말 쓰임 판단에 가깝다
    if (/빈칸\s*\(?[a-eA-Eⓐ①]/.test(stem) && /적절하지 않은|어색한|들어갈 수 없는/.test(stem))
      return { key: "vocabulary:na:default:어휘추론", substituted: true };
    // 빈칸에 들어갈 말(낱말) 고르기 — 짧은 글 여러 개를 묶은 [1~6] 꼴 포함
    if (/빈칸에\s*(가장\s*)?(적절한|알맞은)\s*(말|낱말|단어)/.test(stem) && /^\[\s*\d+\s*[~∼-]/.test(stem))
      return { key: "sentence_blank:en:default:빈칸단어" };
    // 상황에 맞게 영작한 문장 (a)~(e)의 적절성 — 문장 단위 어법 판단
    if (/영작/.test(stem) && /적절하지 않은|틀린/.test(stem)) return { key: "grammar:na:default:어법통문장", substituted: true };
    // 문장 통째로 밑줄 친 어법(「밑줄 친 문장 중 어법상 틀린 문장은?」「틀린 문장을 모두 고르면」) — 어법(통문장)으로.
    // 낱말 밑줄 어법추론으로 나왔다(Jayden 선생님 2026-12-03 「문법 전체 밑줄 유형이 동형에서는 안 될까요」, 기출 23문항이 이 꼴).
    // 개수형(문장 (a)~(g) 중 옳은 문장의 개수)은 문장 단위 개수 유형이 없어 그대로 둔다
    if (/어법/.test(stem) && /문장/.test(stem) && /(틀린|적절하지 않은|어색한)\s*(것이 포함된\s*)?문장/.test(stem) && !/개수|갯수|고쳐|수정|영작|배열|변형|합/.test(stem))
      return { key: "grammar:na:default:어법통문장", substituted: /모두|있는 대로|두\s*개|2\s*개/.test(stem) };
    if (/답할 수 있는 질문/.test(stem)) return { key: "sentence_blank:en:default:답변가능개수" };
    if (/(예시|사례)로?.*(적절|부합|해당)/.test(stem)) return { key: "sentence_blank:en:default:사례분류" };
    // 「두 개 고르면」은 변형문제에 없어 같은 갈래(어법/어휘)의 개수형으로
    if (/어법/.test(stem) && /두\s*개|2\s*개/.test(stem)) return { key: "grammar:na:default:어법개수", substituted: true };
    if (/(낱말|어휘|단어)의?\s*쓰임/.test(stem) && /두\s*개|2\s*개/.test(stem)) return { key: "vocabulary:na:default:어휘개수", substituted: true };
    if (/어법상\s*(틀린|어색한|적절하지 않은)\s*것은\?/.test(stem)) return { key: "grammar:na:default:어법추론" };
    if (/(낱말|어휘|단어)의?\s*쓰임이\s*적절하지 않은\s*것은\?/.test(stem)) return { key: "vocabulary:na:default:어휘추론" };
    if (/답할 수 있는 질문/.test(stem)) return { key: "sentence_blank:en:default:답변가능개수" };
    if (/(예시|사례)로?.*(적절|부합|해당)/.test(stem)) return { key: "sentence_blank:en:default:사례분류" };
    // 밑줄이 가리키는 대상(객관식 지칭)은 변형문제에 객관식이 없어 밑줄 의미로 가장 가깝게
    if (/가리키는/.test(stem)) return { key: "underlined_inference:en:default:함축의미추론", substituted: true };
    if (/필자가 주장하는|필자의 주장/.test(stem)) return { key: `summary_mcq:ko:${hi}:요지추론`, substituted: true };
    // 대화 (A)~(E) 중 흐름에 맞지 않는 말 — 흐름과 무관한 문장 고르기가 가장 가깝다(내용 일치로 갔다)
    if (/흐름/.test(stem) && /(적절하지 않은|어색한|어울리지 않는)/.test(stem) && !/순서/.test(stem))
      return { key: `irrelevant_sentence:na:${hi}:무관한문장`, substituted: true };
    return pickByEnglishStem(stem, hi);
  }
  // 어법상 틀린 것 n개를 골라 고쳐 쓰기 — 3개 이상이면 3개형
  if (/어법/.test(stem) && /고쳐|수정/.test(stem) && !/순서|요약/.test(stem)) {
    const n = Number((stem.match(/([2-9])\s*개/) ?? [])[1] ?? 0);
    return { key: n >= 3 ? "grammar:na:default:어법오류수정3" : "grammar:na:default:어법오류수정2", substituted: n > 3 };
  }
  // 가리키는 대상을 지문에서 찾아 쓰기 — 지칭 서술(조건 영작으로 잘못 고쳐 둔 이름보다 발문이 맞다)
  if (/가리키는/.test(stem) && /(찾아|쓰시오)/.test(stem)) return { key: "writing:na:default:지칭대명사서술" };
  // 우리말에 맞게 빈칸에 한 단어 쓰기 — 낱말 하나를 쓰는 서술형으로
  if (/우리말/.test(stem) && /빈칸/.test(stem) && /한\s*(단어|낱말)/.test(stem)) return { key: "writing:na:default:어휘빈칸공통", substituted: true };
  if (/주제를.*(영어|조건)|주제문/.test(stem)) return { key: "writing:na:default:주제문작성" };
  if (/제목을.*(영어|조건)/.test(stem)) return { key: "writing:na:default:주제문작성", substituted: true };
  if (/영영\s*풀이/.test(stem)) return { key: "writing:na:default:어휘빈칸공통", substituted: true };
  if (/표/.test(stem) && /\(A\)/.test(stem) && /(찾아|본문|글에서)/.test(stem)) return { key: "summary_short:na:default:요약표빈칸단어" };
  if (/요약/.test(stem) && /(찾아|본문에서|글에서)/.test(stem)) return { key: summaryKeyByConditions(it) };
  const cond = String(it.conditions ?? "");
  // 어법 고쳐 쓰기·빈칸 쓰기가 섞인 묶음 문항은 이름 표대로 둔다(배열·요약으로 잘못 가지 않게)
  const mixed = /어법|고쳐|틀린/.test(stem);
  // 요약문 빈칸: <보기> 표현을 쓰면 보기 배열형, 아니면 조건(한 단어씩·2·3단어)으로 가른다
  // (신도림고2 서술 4·5 「각각 한 단어」가 2단어형으로 가 ⓐ가 두 단어였다, 2026-12-02)
  if (/요약/.test(stem) && /빈칸/.test(stem) && !mixed) {
    if (/보기/.test(`${stem} ${cond}`)) return { key: "summary_short:na:default:요약문빈칸영작" };
    return { key: summaryKeyByConditions(it) };
  }
  // 배열 영작: 조건 글귀로 기본·어형변화·단어 추가를 가른다(난이도로만 가르니 「어형 변화 없이」도 어형변화형이 나왔다)
  // 「<보기>에서 골라 쓰시오」「찾아 쓰시오」는 배열이 아니라 낱말 고르기다(구현고2 서술 3 재구성 빈칸) — 이름 표로 넘긴다
  if (
    /<보기>|보기의|제시어|배열/.test(`${stem} ${cond}`) &&
    /(영작|완성|배열|활용)/.test(stem) &&
    !/요약|골라|에서 찾아|재구성/.test(stem) &&
    !mixed
  ) {
    const add = /(단어|낱말|변형|변화)\s*[·,]?\s*추가|추가\s*(가능|하여|해서)|한\s*(단어|낱말)\s*추가|필요한\s*(단어|낱말)/.test(cond) && !negatedIn(cond, "추가");
    const change = /어형|변형|변화|형태/.test(cond) && !negatedIn(cond, "(?:어형|변형|변화|형태)");
    if (add) return { key: "writing:na:default:제시어배열단어추가" };
    if (change) return { key: "writing:na:default:제시어배열어형변화" };
    return { key: "writing:na:default:제시어배열기본" };
  }
  return null;
}

/**
 * 영어로 쓴 발문(대원국제중 꼴 「Among ⓐ~ⓔ … grammatically INCORRECT?」) — 이름 표에 없는 이름(「어법 — 틀린 것」
 * 「글의 순서」)이라 모두 내용 일치로 떨어졌다(2026-12-03 기출 882문항 대조: 영어 발문 31문항). 같은 유형이 변형문제에 있으면 그리로.
 */
function pickByEnglishStem(stem: string, hi: "high" | "low"): Pick | null {
  if ((stem.match(/\b[A-Za-z]{4,}\b/g) ?? []).length < 5) return null;
  if (/grammatically\s+(INCORRECT|incorrect|wrong|not correct)/.test(stem)) return { key: "grammar:na:default:어법추론" };
  if (/grammatically\s+correct/i.test(stem)) return { key: "grammar:na:default:어법추론", substituted: true };
  if (/order of (the )?paragraphs|logical order/i.test(stem)) return { key: `order:na:${hi}:순서추론` };
  if (/underlined words?.*(INAPPROPRIATE|NOT appropriate|inappropriate)/.test(stem)) return { key: "vocabulary:na:default:어휘추론" };
  if (/summary of the passage/i.test(stem) && /blank/i.test(stem))
    return { key: hi === "high" ? "sentence_blank:en:high:요약완성AB" : "sentence_blank:en:mid:요약완성AB" };
  if (/\(X\),?\s*\(Y\)/.test(stem)) return { key: "sentence_blank:en:default:빈칸단어", substituted: true };
  if (/fits? (in )?the blank/i.test(stem)) return { key: `sentence_blank:en:${hi}:빈칸추론` };
  if (/author'?s purpose|purpose (for|of) (writing|using)/i.test(stem)) return { key: "underlined_inference:en:default:목적추론" };
  if (/can (best )?be inferred/i.test(stem)) return { key: `content_true:en:${hi}:내용일치` };
  if (/TWO .*true/.test(stem)) return { key: `content_true:en:${hi}:내용일치`, substituted: true };
  if (/NOT true|false\b/i.test(stem)) return { key: `content_false:en:${hi}:내용불일치` };
  if (/\btrue\b/i.test(stem) && /according to/i.test(stem)) return { key: `content_true:en:${hi}:내용일치` };
  // 영영풀이(낱말 뜻 고르기)는 변형문제에 없어 낱말 쓰임 판단으로 — 내용 일치보다 가깝다
  if (/meanings?.*(match|use of the word)/i.test(stem)) return { key: "vocabulary:na:default:어휘추론", substituted: true };
  if (/what does it mean|best meaning|mean by/i.test(stem)) return { key: "underlined_inference:en:default:함축의미추론" };
  return null;
}

/**
 * 조건 글귀에서 그 말이 막혀 있는가 — 「변형·추가 금지」「단어 추가 없음」「중복·추가·어형 변화 없이」.
 * 그 말 뒤 열 글자 안에 없이·금지·없음·하지 않·불가가 오면 막힌 것이다(쉼표·세미콜론을 넘지 않는다).
 */
function negatedIn(cond: string, word: string): boolean {
  return new RegExp(`${word}[^,;]{0,10}?(없이|금지|없음|하지\\s*않|불가)`).test(cond);
}

/** 요약문 서술형: 조건이 「각각 한 단어」면 한 단어씩 형, 「세 단어」면 3단어형, 아니면 ⓐ 2단어형 */
function summaryKeyByConditions(it: ExamItemRow): string {
  const t = `${it.stem ?? ""} ${it.conditions ?? ""}`;
  if (/각각\s*(본문에서\s*)?한\s*(단어|낱말)|한\s*(단어|낱말)씩|각\s*(칸|빈칸)?\s*한\s*(단어|낱말)/.test(t)) return "summary_short:na:default:요약문빈칸단어";
  if (/세\s*(단어|낱말)|3\s*단어/.test(t)) return "summary_short:na:default:요약문빈칸3단어";
  return "summary_short:na:default:요약문빈칸2단어";
}

/** 유형 이름을 표에서 찾을 때 「추론」·띄어쓰기 차이는 같게 본다(주장추론=주장, 지칭추론=지칭 대상) */
const NAME_ALIAS: Record<string, string> = {
  주장추론: "주장",
  지칭추론: "지칭 대상",
  "지칭 추론": "지칭 대상",
  요약문빈칸: "요약문 완성",
  "요약문 어휘추론": "요약문 완성",
  "대화문 빈칸": "빈칸 추론",
  대화문빈칸: "빈칸 추론",
  "문맥상 동의어": "어휘 판단",
  어법오류수정5: "어법 오류 수정",
  "요약문 빈칸 본문 단어": "본문 찾아 쓰기",
};

/**
 * 시험지 문항 하나가 어떤 변형문제 유형에 해당하는지 — 적중 대조(hit-report)도 같은 길을 쓴다.
 * 동형모의고사를 만들 때와 같은 잣대라야 「유형이 같다」는 말이 같은 뜻이 된다.
 */
export function examTypeToOptionKey(it: ExamItemRow): { key: string; substituted: boolean } {
  // 발문이 가장 정확하다 — 이름을 고친 문항도 발문부터 본다(구현고2: 고친 이름 「어휘 판단」이 빈칸 고르기 발문을 덮어 어색한 낱말 고르기로 나왔다)
  const pick =
    pickByStem(it) ??
    (!it.edited && it.type_key ? pickByKey(it.type_key, it.level) : null) ??
    pickByName(it.type_name, it.level, it.is_subjective);
  return { key: pick.key, substituted: pick.substituted === true };
}

const passageHead = (s: string | null) =>
  (s ?? "")
    .toLowerCase()
    .replace(/[^a-z\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 8)
    .join(" ");

/**
 * 원래 시험지 그 번호 문항을 「어떻게 냈는지」 — 만드는 모델에게 그 번호에만 넘긴다.
 *
 * 선생님 지적(2026-11-25): 「유형과 개수만 맞추면 안 돼. 하나하나 기출을 분석해서 제대로 해야 해」.
 * 발곡고 빈칸 3문항은 하나가 본문 그대로, 둘이 바꿔 말하기였는데 우리는 전부 바꿔 말하기로 냈다.
 * 보기 길이·어휘·오답 만드는 법·지문 변형·난이도 근거까지 문항마다 넘긴다.
 * 예전 분석(값 없음)은 아무것도 넘기지 않는다 — 지어내지 않는다.
 */
export function schoolItemNote(it: ExamItemRow, opts: { passageRewrite?: boolean } = {}): string {
  const lines: string[] = [];
  if (it.stem?.trim()) lines.push(`- 원래 발문: ${it.stem.trim().slice(0, 160)}`);
  if (it.answer_style === "verbatim") {
    lines.push(
      "- 정답 꼴: 이 학교는 이 문항 정답을 **지문 속 표현 그대로** 냈다. 정답 선지는 비운 자리의 원문 어구를 그대로 쓴다(바꿔 말하지 않는다). 이 줄이 위의 「바꿔 말하라(reword/paraphrase)」 규칙보다 먼저다."
    );
  } else if (it.answer_style === "paraphrase") {
    lines.push("- 정답 꼴: 이 학교는 이 문항 정답을 지문 표현을 **바꿔 말해** 냈다. 원문 어구를 그대로 옮기지 않는다.");
  } else if (it.answer_style === "partial") {
    lines.push("- 정답 꼴: 이 학교는 이 문항 정답에 지문 낱말을 일부만 살리고 나머지는 바꿔 말했다.");
  }
  const choice: string[] = [];
  if (it.choice_lang === "en") choice.push("영어");
  else if (it.choice_lang === "ko") choice.push("한글");
  else if (it.choice_lang === "mixed") choice.push("영어·한글 섞임");
  if (typeof it.choice_avg_words === "number" && it.choice_avg_words > 0) choice.push(`평균 ${it.choice_avg_words}낱말 — 동형은 이보다 2~4낱말 길게(같으면 쉽다: 호원고 2026 2학기 기말 대조, 선생님 12-10 「항상 어려운 수준으로」)`);
  if (it.vocab_level?.trim()) choice.push(`어휘 수준 ${it.vocab_level.trim()}`);
  if (choice.length) lines.push(`- 선택지: ${choice.join(", ")}`);
  if (it.level_reason?.trim()) lines.push(`- 선택지 난이도: ${it.level_reason.trim().slice(0, 200)} — 이 수준 이상으로(매력 오답을 더 많이, 낱말을 더 어렵게).`);
  if (it.distractor_method?.trim()) lines.push(`- 오답 만드는 법: ${it.distractor_method.trim().slice(0, 120)}`);
  if (it.passage_change?.trim()) {
    const pc = it.passage_change.trim();
    lines.push(
      `- 지문 변형: ${
        pc.startsWith("none")
          ? "원문 그대로 냈다(문항에 필요한 표시 말고는 지문을 바꾸지 않는다)"
          : pc.startsWith("heavy")
            ? `이 학교는 지문을 바꿔 써서 냈다(${pc.replace(/^heavy:?\s*/, "").slice(0, 140)}).${
                opts.passageRewrite ? " 지문(passageModified)도 위 바꿔 쓰기 규칙 안에서 같은 정도로 바꿔 쓴다 — 뜻·흐름·정답 근거는 지킨다." : ""
              }`
            : `이 학교는 지문을 조금 바꿔 냈다(${pc.replace(/^light:?\s*/, "").slice(0, 140)}).${
                opts.passageRewrite ? " 지문 낱말 몇 개를 같은 뜻 다른 말로 바꾼다." : ""
              }`
      }`
    );
  }
  if (it.difficulty_reason?.trim()) lines.push(`- 난이도(${it.level}): ${it.difficulty_reason.trim().slice(0, 200)} — 이보다 쉽게 만들지 않는다.`);
  /*
   * 서술형은 기출의 조건·문법·답 꼴을 늘 넘긴다 — 객관식용 칸(정답 꼴·선택지)이 비어 있다고 통째로 안 넘겨
   * 동형 서술형이 기출과 다른 꼴로 단조롭게 나왔다(윌링 신도림고2 2026-12-02 「서술형이 두 가지로만」).
   * 문법은 이번 시험 범위 단원 문법이 있으면 그것이 먼저다(지난 시험 문법을 그대로 쓰지 않는다).
   */
  if (it.is_subjective) {
    if (it.conditions?.trim()) lines.push(`- 원래 조건: ${it.conditions.trim().slice(0, 200)} — 단어 수·어형 변화 여부·추가 여부 같은 조건 꼴을 그대로 따른다(유형 형식 규칙과 부딪히면 유형 형식 규칙이 먼저).`);
    if (it.grammar_point?.trim()) lines.push(`- 원래 문항 문법: ${it.grammar_point.trim().slice(0, 120)} — 참고만 한다. 이번 시험 범위 단원 문법이 주어지면 그것으로 낸다.`);
    if (it.answer_guess?.trim()) lines.push(`- 원래 정답 꼴(내용은 베끼지 말고 길이·꼴만 참고): ${it.answer_guess.trim().slice(0, 160)}`);
  }
  // 발문·난이도만 있는 예전 분석은 넘기지 않는다(유형 규칙이 이미 다룬다) — 서술형은 조건·문법·답 꼴이 있으면 넘긴다
  const hasStyle =
    it.answer_style || it.choice_lang || it.choice_avg_words || it.level_reason || it.distractor_method || it.passage_change ||
    (it.is_subjective && (it.conditions?.trim() || it.grammar_point?.trim() || it.answer_guess?.trim()));
  if (!hasStyle) return "";
  return `이 문항은 원래 시험지 ${it.item_no}번을 따라 만든다. 그 문항을 이렇게 냈다 — 유형 규칙은 그대로 지키고, 아래와 같게 만든다.\n${lines.join("\n")}`;
}

/**
 * 「지문 학교처럼 고쳐 쓰기」를 켠 동형 — 문항마다 지문을 얼마나·어떻게 고쳐 쓸지.
 *
 * 호원고1 2026 2학기 기말 대조(12-10): 학교는 문장 14.7%를 새로 쓰고 문맥 어휘 밑줄을 동의어로 바꿨는데
 * 우리 동형은 1~2%라 본문을 외운 기억만으로 풀렸다(선생님 「동형이 너무 쉬웠다」). 원래 문항이 바꿔 쓰지 않았어도
 * 켰으면 모든 문항에 넘긴다. 지문을 그대로 찍는 유형(주제·제목·일치 등)은 지문이 바뀌지 않으니 넘기지 않는다.
 */
export function mockRewriteNote(optionKey: string, level?: string | null): string {
  const t = optionKey.split(":")[0] ?? "";
  // 2026-12-11 선생님 「심화 1회 수준을 홈페이지 동형 상으로」 — 손으로 쓴 심화는 문장 40% 남짓을 구문을 바꿔 다시 썼다
  const hi = level === "상";
  const pct = hi
    ? "문장 30~40%(지문 6~9문장이면 2~3문장, 10문장 이상이면 3~4문장)를 구문까지 바꿔(절↔구·분사구문·도치·삽입절) 다시 쓴다"
    : "문장 10~15%(지문 6~9문장이면 1문장, 10문장 이상이면 2문장)를 같은 뜻 다른 말로 다시 쓴다";
  const common =
    "뜻·흐름·정답 근거는 원문 그대로 지키고, 고친 문장도 그 학년 교과서 수준의 자연스러운 영어로 쓴다. 문장 수와 차례는 원문과 같게 둔다.";
  if (t === "grammar") {
    return `- 지문 고쳐 쓰기(학교처럼): 밑줄 자리 말고도 문장 ${hi ? "2~3" : "1~2"}개를 구조를 바꿔 다시 쓴다(능동↔수동, 절↔구, 낱말 순서). 밑줄 하나 이상은 그렇게 다시 쓴 문장 안에 둔다. ${common}`;
  }
  if (t === "vocabulary") {
    return `- 지문 고쳐 쓰기(학교처럼): 맞는 밑줄 ${hi ? "3~4" : "2~3"}곳은 원문 낱말 대신 같은 뜻 다른 낱말(동의어·바꿔 말하기)로 바꿔 둔다 — 본문을 외운 학생이 「원문과 다르니 틀렸다」로 풀지 못하게. 밑줄 밖 문장 하나도 낱말을 바꿔 다시 쓴다. ${common}`;
  }
  if (t === "sentence_blank") {
    return `- 지문 고쳐 쓰기(학교처럼): 빈칸 문장 밖에서 ${pct}. 정답 근거가 되는 문장은 그대로 두지 말고 바꿔 말해, 원문 낱말을 기억해 빈칸을 채울 수 없게 한다. ${common}`;
  }
  if (t === "order" || t === "sentence_insertion") {
    return `- 지문 고쳐 쓰기(학교처럼): ${pct}. 차례를 정하는 단서(대명사·지시어·연결어·관사)는 다른 말로 바꾸지 말고 그대로 살린다. ${common}`;
  }
  if (t === "irrelevant_sentence" || t === "underlined_inference") {
    return `- 지문 고쳐 쓰기(학교처럼): ${pct}. ${common}`;
  }
  return "";
}

/** 원래 문항 지문의 갈래: 선생님이 정한 것 먼저, 아니면 대조 결과 */
export function itemSourceKind(it: ExamItemRow): "textbook" | "mock" | null {
  if (it.source_kind === "textbook") return "textbook";
  if (it.source_kind === "mock" || it.source_kind === "outside") return "mock";
  if (it.matched_textbook_id) return "textbook";
  if (it.matched_mock_id) return "mock";
  return null;
}

export function buildMockSlots(
  items: ExamItemRow[],
  opts: { passageRewrite?: boolean } = {}
): { slots: MockSlot[]; groupCount: number } {
  let group = -1;
  let lastHead = "__none__";
  let lastKey = "";
  const slots = items.map((it) => {
    const head = passageHead(it.passage_excerpt);
    const pick = examTypeToOptionKey(it);
    // 지문을 잘라 쓰는 문항(순서·삽입·무관)은 묶음에 넣지 않는다 — 같은 지문의 다른 문항이 원문을 한 번 더 찍어
    // 순서 답이 보였다(호원고1 동형 실제 생성 2026-12-03 10번 순서 + 서술 3, 13번 무관 + 서술 4). 원래 시험이 묶었어도 따로 지문을 준다
    const isCut = (k: string) => /^(order|sentence_insertion|irrelevant_sentence):/.test(k);
    const afterCut = group >= 0 && (isCut(lastKey) || isCut(pick.key));
    lastKey = pick.key;
    // 지문 앞부분이 같으면 같은 지문. 지문이 비어 있으면(서술형 등) 앞 문항 지문에 붙인다.
    // 앞에 지문 있는 문항이 아직 없으면 붙일 곳이 없으니 따로 — 지문 칸이 빈 분석(대원국제중 30문항)이 한 묶음이 됐다(2026-12-03)
    if (group < 0 || (head && head !== lastHead) || (!head && lastHead === "__none__") || afterCut) {
      group += 1;
      if (head) lastHead = head;
    }
    return {
      no: it.item_no,
      passageIndex: group,
      optionKey: pick.key,
      level: it.level,
      points: it.points,
      sourceType: it.type_name,
      typeLabel: typeNameFromKey(pick.key, it.is_subjective).name,
      substituted: pick.substituted,
      group,
      schoolNote: schoolItemNote(it, opts) || undefined,
      passageRewritten: String(it.passage_change ?? "").startsWith("heavy"),
      sourceKind: itemSourceKind(it),
      answerStyle: it.answer_style ?? null,
    } satisfies MockSlot;
  });
  return { slots, groupCount: group + 1 };
}

/**
 * 동형모의고사 한 번에 받는 지문 수(서버가 이만큼에서 자른다). 30이던 때 폴더 「전체 선택」 42지문을 고르면
 * 화면은 31번째 뒤 지문도 배정했는데 서버가 버려 그 자리에 앞 지문이 또 들어갔다(윌링 신도림고2 2026-12-01).
 */
export const MAX_MOCK_PASSAGES = 60;

/**
 * 문항마다 몇 번째 지문 자리(단위)에 들어가는지 — 화면(ExamMockBuilder)과 서버(mock route)가 같이 쓴다.
 *
 * 고른 지문이 원래 시험 지문 수보다 많으면 묶음을 풀어 남는 지문도 다 쓰게 한다. 예전에는 묶음을 전부 풀어
 * 문항마다 한 자리씩 줬는데, 그러면 「원래 25지문·32문항」 시험에 지문 30개를 고를 때 자리가 32개라 지문 둘은
 * 반드시 두 번 쓰였고(같은 지문이 2번·14번에 변형만 되어 나옴), 갈래 맞추기와 겹쳐 다섯 지문이 남았다
 * (윌링 신도림고2 2026-12-01). 이제는 고른 지문 수만큼만 묶음을 푼다 — 남은 묶음은 원래 시험처럼
 * 같은 지문 이어진 문항으로 나온다. 원문을 바꿔 보이는 문항끼리 묶인 것, 큰 묶음부터 푼다.
 *
 * 2026-12-03 선생님: 「원래 기출에 1지문 다문항이 있으면 동형도 다문항으로」(교과서 긴 지문에 많다, 윌링에서도).
 * 시험 범위 지문은 거의 늘 기출 지문 수보다 많아 다문항 묶음이 먼저 풀려 사라졌다(호원고1 4묶음 → 0).
 * 이제 묶음은 풀지 않는다 — 남는 지문은 여러 회차를 만들 때 다음 회차에 쓴다(서버가 안 쓴 지문부터 준다).
 * passageCount 는 예전 호출과 맞추려고 남겨 둔다.
 * removed: 뺀 번호 — 세지 않고 자기 묶음 자리에 그대로 둔다.
 */
export function mockUnitIndex(
  slots: { group: number; optionKey: string }[],
  groupCount: number,
  passageCount: number,
  removed: boolean[] = []
): number[] {
  const byGroup: number[][] = Array.from({ length: groupCount }, () => []);
  slots.forEach((s, i) => {
    if (!removed[i]) byGroup[s.group]?.push(i);
  });
  void passageCount;
  const units = byGroup.filter((u) => u.length > 0);
  const out = slots.map(() => -1);
  units.forEach((u, k) => u.forEach((i) => (out[i] = k)));
  // 뺀 번호는 같은 묶음의 살아 있는 문항 자리로, 없으면 뒤에 따로 자리를 둔다(지문은 배정하지 않는다)
  let extra = units.length;
  const groupUnit = new Map<number, number>();
  slots.forEach((s, i) => {
    if (out[i]! >= 0 && !groupUnit.has(s.group)) groupUnit.set(s.group, out[i]!);
  });
  slots.forEach((s, i) => {
    if (out[i]! >= 0) return;
    if (!groupUnit.has(s.group)) groupUnit.set(s.group, extra++);
    out[i] = groupUnit.get(s.group)!;
  });
  return out;
}

/** 서답형(서술형) 유형인가 — 인쇄(QuestionPrintView)와 같은 잣대 */
export const isSubjectiveOptionKey = (key: string | null | undefined) =>
  /^(writing|summary_short):/.test(String(key ?? "")) || /:(어법오류수정\d|어법문장오류수정)$/.test(String(key ?? ""));

export type MockSlotEdit = {
  optionKey?: string;
  level?: "상" | "중" | "하";
  points?: number | null;
  /** 이 번호를 만들지 않는다(윌링 2026-12-01 「이번 시험은 객관식만 — 서답형을 삭제」) */
  removed?: boolean;
  /**
   * 지문 묶기: prev = 앞 번호와 같은 지문(1지문 다문항으로 묶기), own = 앞 번호와 다른 지문(묶음에서 떼기).
   * 없으면 원래 시험대로(선생님 2026-12-03 「동형에서도 손으로 다문항을 만들 수 있게」)
   */
  passageLink?: "prev" | "own";
};

/**
 * 선생님이 묶거나 뗀 번호대로 지문 묶음(group)을 다시 매긴다 — 화면(ExamMockBuilder)과 서버(mock route)가 같이 쓴다.
 * edits 는 원래 번호(slot.no)로 찾는다.
 */
export function regroupSlots<T extends { no: string; group: number }>(
  slots: T[],
  edits: Record<string, MockSlotEdit> | null | undefined
): { slots: T[]; groupCount: number } {
  let g = -1;
  const out = slots.map((s, i) => {
    const link = edits?.[s.no]?.passageLink;
    const samePrev = i > 0 && (link === "prev" || (link !== "own" && s.group === slots[i - 1]!.group));
    if (!samePrev) g += 1;
    return { ...s, group: g };
  });
  return { slots: out, groupCount: g + 1 };
}

/**
 * 서답형 유형 → 가장 가까운 객관식 유형. 이번 시험에 서답형이 없는 학교에서 「모두 객관식으로」 할 때 쓴다
 * (윌링 2026-12-01 — 지난 시험지로 설계도를 만들어 서답형이 그대로 따라왔다).
 */
export function objectiveKeyFor(key: string, level: "상" | "중" | "하"): string {
  if (!isSubjectiveOptionKey(key)) return key;
  const code = key.split(":").pop() ?? "";
  const hi = level === "상" ? "high" : "low";
  if (/오류수정|제시어배열|문법조건영작|구문변환/.test(code)) return "grammar:na:default:어법추론";
  if (/^요약/.test(code)) return level === "상" ? "sentence_blank:en:high:요약완성AB" : "sentence_blank:en:mid:요약완성AB";
  if (code === "주제문작성") return `topic:en:${hi}:주제추론`;
  if (/지칭|특정표현/.test(code)) return "underlined_inference:en:default:함축의미추론";
  if (code === "어휘빈칸공통") return "vocabulary:na:default:어휘추론";
  return `content_true:en:${hi}:내용일치`;
}

/**
 * 선생님이 바꾼 유형·난이도·배점을 설계도에 입힌다 — 만들기 화면과 서버가 같은 함수를 쓴다.
 *
 * 윌링 피드백(2026-11-26): 「서술형을 객관식으로 바꿔도 주관식으로 만들어짐」「객관식으로 바꿨는데 유형은
 * 서술형 유지가 되어 배점이 6점」. 문항은 객관식으로 만들어졌지만 번호가 「서술 4」, 배점이 원래 서술형 6점으로
 * 남아 시험지에서 서술형처럼 보였다.
 *  - 객관식↔서술형이 바뀐 칸이 있으면 번호를 차례대로 다시 매긴다(객관식 1, 2 … / 서술 1, 2 …).
 *  - 배점은 선생님이 적은 값이 먼저, 갈래가 바뀌었으면 원래 시험지에서 그 갈래 문항의 가운데 배점, 아니면 원래 배점.
 */
export function applySlotEdits(
  slots: { no: string; optionKey: string; level: "상" | "중" | "하"; points?: number | null }[],
  edits: Record<string, MockSlotEdit> | null | undefined,
  validKey: (key: string) => boolean = () => true
): { no: string; optionKey: string; level: "상" | "중" | "하"; points: number | null; kindChanged: boolean; removed: boolean }[] {
  const isNumNo = (no: string) => /^\d+$/.test(no.trim());
  const subjPrefix = (slots.find((s) => !isNumNo(s.no))?.no.replace(/\d+\s*$/, "") || "서술 ").replace(/\s*$/, " ");
  const median = (xs: number[]) => {
    if (!xs.length) return null;
    const a = [...xs].sort((x, y) => x - y);
    return a[Math.floor((a.length - 1) / 2)]!;
  };
  const origSubj = (s: (typeof slots)[number]) => !isNumNo(s.no) || isSubjectiveOptionKey(s.optionKey);
  const pts = (subj: boolean) =>
    median(slots.filter((s) => origSubj(s) === subj && typeof s.points === "number").map((s) => s.points as number));
  const objPts = pts(false);
  const subjPts = pts(true);
  const rows = slots.map((s) => {
    const e = edits?.[s.no] ?? {};
    const optionKey = e.optionKey && validKey(e.optionKey) ? e.optionKey : s.optionKey;
    const subj = isSubjectiveOptionKey(optionKey);
    const kindChanged = subj !== isSubjectiveOptionKey(s.optionKey);
    const manual = typeof e.points === "number" && Number.isFinite(e.points) && e.points >= 0 ? Math.round(e.points * 10) / 10 : null;
    const points = manual ?? (kindChanged ? ((subj ? subjPts : objPts) ?? s.points ?? null) : (s.points ?? null));
    return { no: s.no, optionKey, level: (e.level ?? s.level) as "상" | "중" | "하", points, kindChanged, subj, removed: e.removed === true };
  });
  // 갈래가 바뀌었거나 뺀 번호가 있으면 남은 문항만 차례대로 다시 매긴다(뺀 번호는 원래 번호 그대로 둔다)
  if (rows.some((r) => r.kindChanged || r.removed)) {
    let o = 0;
    let q = 0;
    for (const r of rows) if (!r.removed) r.no = r.subj ? `${subjPrefix}${++q}` : String(++o);
  }
  return rows.map(({ subj: _s, ...r }) => r);
}

/**
 * 동형 둘째 회차부터의 지문 배정(서버 mock route) — 앞 회차에 안 나온 지문부터 쓰고,
 * 기출의 1지문 다문항 자리(문항 2개 이상)에는 고른 지문 가운데 긴 것을 준다(2026-12-03).
 * 묶음을 풀지 않게 되어(mockUnitIndex) 한 회차에 다 못 들어간 지문은 다음 회차에서 먼저 나와야 회차를 거듭하면 모두 쓰인다.
 * 예전엔 아무렇게나 섞어 짧은 지문이 다문항 자리에 오기도 했다.
 * unitSizes: 자리마다 문항 수, passageSentences: 지문마다 문장 수
 */
export function nextRoundAssignment(
  unitCount: number,
  passageCount: number,
  usedPassages: Set<number>,
  unitSizes: number[],
  passageSentences: number[],
  random: () => number = Math.random
): number[] {
  const shuffle = <T>(a: T[]) => {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [a[i], a[j]] = [a[j]!, a[i]!];
    }
    return a;
  };
  const all = Array.from({ length: passageCount }, (_, i) => i);
  const out = Array.from({ length: unitCount }, () => -1);
  const taken = new Set<number>();
  // 1) 다문항 자리(문항 많은 자리부터): 긴 지문 먼저 — 앞 회차에 안 나온 지문은 문장 5개만큼 더 쳐 준다
  const multi = shuffle(Array.from({ length: unitCount }, (_, u) => u).filter((u) => (unitSizes[u] ?? 0) >= 2)).sort(
    (a, b) => (unitSizes[b] ?? 0) - (unitSizes[a] ?? 0)
  );
  const longScore = (p: number) => (passageSentences[p] ?? 0) + (usedPassages.has(p) ? 0 : 5) + random();
  const byLong = [...all].sort((a, b) => longScore(b) - longScore(a));
  for (const u of multi) {
    const p = byLong.find((x) => !taken.has(x));
    if (p === undefined) break;
    out[u] = p;
    taken.add(p);
  }
  // 2) 나머지 자리: 앞 회차에 안 나온 지문부터 섞어서 — 지문이 모자라면 돌려 쓴다
  const rest = [...shuffle(all.filter((i) => !taken.has(i) && !usedPassages.has(i))), ...shuffle(all.filter((i) => !taken.has(i) && usedPassages.has(i)))];
  const again = shuffle([...all]);
  let k = 0;
  let m = 0;
  for (let u = 0; u < unitCount; u++) {
    if (out[u]! >= 0) continue;
    out[u] = k < rest.length ? rest[k++]! : again[m++ % again.length]!;
  }
  return out;
}

/** 배점 합을 100점으로(인쇄 화면·동형 설계도 같이 씀) — 비율대로 0.1점 단위, 반올림 차이는 배점이 가장 큰 문항에 더한다 */
export function scalePointsTo100<T extends { points?: number | null }>(qs: T[]): T[] {
  const total = qs.reduce((a, q) => a + (typeof q.points === "number" ? q.points : 0), 0);
  if (total <= 0) return qs;
  const out = qs.map((q) => (typeof q.points === "number" ? { ...q, points: Math.round((q.points * 1000) / total) / 10 } : q));
  const sum = out.reduce((a, q) => a + (typeof q.points === "number" ? q.points : 0), 0);
  const diff = Math.round((100 - sum) * 10) / 10;
  if (diff !== 0) {
    let big = -1;
    out.forEach((q, i) => {
      if (typeof q.points === "number" && (big < 0 || q.points > (out[big]!.points as number))) big = i;
    });
    if (big >= 0) out[big] = { ...out[big]!, points: Math.round(((out[big]!.points as number) + diff) * 10) / 10 };
  }
  return out;
}
