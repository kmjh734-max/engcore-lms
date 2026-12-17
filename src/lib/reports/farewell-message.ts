/**
 * 그만두는 학생 마무리 안내 — 코드로 만든다(모델 호출 없음).
 *
 * 선생님 2026-12-17: 「안내 문구는 간단히, 리포트는 상세히」.
 * - 안내 문자: 인사·감사 → 리포트를 보낸다는 말 → NELT 영역별 한 줄 → 맺음말.
 * - 상세 리포트(A4, FarewellReportDocument): 1 지금까지 마친 학습 →
 *   2 NELT 영역별 변화(종합 레벨은 쓰지 않음) → 3 영역별 세부 결과 →
 *   4 앞으로 이어 가면 좋은 학습(근거 숫자와 함께) → 맺음말.
 * 이모티콘 없이, 인쇄물에 파란색 없이.
 */
import { buildKoreanNameForms } from "@/lib/nelt/korean-name";
import type { NeltExtractedDraft } from "@/lib/nelt/types-draft";

export type FarewellArea = "vocabulary" | "grammar" | "reading" | "listening";

/** 문자에 적는 차례 — 단어·문법·독해·듣기 */
export const FAREWELL_AREAS: { key: FarewellArea; label: string }[] = [
  { key: "vocabulary", label: "단어" },
  { key: "grammar", label: "문법" },
  { key: "reading", label: "독해" },
  { key: "listening", label: "듣기" },
];

export interface FarewellProgressRow {
  /** 교재와 진도 — 「능률VOCA 기본 2회독」 */
  material: string;
  /** 지금 수준 — 「중2 수준」 */
  level: string;
  /** 덧붙일 말 — 「레벨 통과 시험은 아직」 */
  note: string;
}

/** NELT 한 번에서 문자에 쓰는 것만 */
export interface FarewellNeltDomain {
  area: FarewellArea;
  level: string | null;
  subskills: Array<{ name: string; student: number | null; average: number | null }>;
}

export interface FarewellNeltSummary {
  testDate: string | null;
  grade: string | null;
  domains: FarewellNeltDomain[];
  /** 필수 어휘 중 아는 낱말 수(대략) */
  knownWords: number | null;
  /** 필수 어휘 전체(800 / 3,000) */
  requiredWords: number | null;
  /** 최근 5개년 수능 기출 어휘 중 아는 비율 */
  csatPercent: number | null;
  /** 틀린 문법 항목 — 짧게 줄인 이름 */
  grammarMissed: string[];
}

/** 「초등학교 1-2학년」 → 「초1·2」, 「중학교 2학년」 → 「중2」 */
export function shortGradeLabel(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const t = raw.replace(/\s+/g, "");
  const m = t.match(/^(초등학교|중학교|고등학교)(\d)(?:[-~](\d))?학년$/);
  if (!m) return raw.trim();
  const head = m[1] === "초등학교" ? "초" : m[1] === "중학교" ? "중" : "고";
  return m[3] ? `${head}${m[2]}·${m[3]}` : `${head}${m[2]}`;
}

/** 「to부정사를 알맞게 쓸 수 있다.」 → 「to부정사」 */
export function shortGrammarTopic(detail: string): string {
  const t = detail.trim().replace(/\.$/, "");
  const cut = t.search(/(의 |을 |를 )/);
  const head = (cut > 0 ? t.slice(0, cut) : t).trim();
  return head.replace(/^<(.+)>$/, "$1");
}

function readRequiredWords(summary: string | null): { total: number; pct: number } | null {
  if (!summary) return null;
  const m = summary.match(/([\d,]+)개 중 (?:약 )?(\d+)%/);
  if (!m) return null;
  return { total: Number(m[1]!.replace(/,/g, "")), pct: Number(m[2]) };
}

export function summarizeNeltDraft(d: NeltExtractedDraft): FarewellNeltSummary {
  const vocabDomain = d.domains.find((x) => x.domain === "vocabulary");
  const req = readRequiredWords(vocabDomain?.evaluationSummary ?? null);
  const knownWords = req ? Math.round((req.total * req.pct) / 100 / 10) * 10 : null;
  const missed = [
    ...new Set(
      (d.grammar?.items ?? [])
        .filter((i) => i.isCorrect === false)
        .map((i) => shortGrammarTopic(i.detail))
        .filter(Boolean),
    ),
  ];
  return {
    testDate: d.testDate,
    grade: d.studentGradeRaw,
    domains: d.domains.map((x) => ({
      area: x.domain,
      level: shortGradeLabel(x.evaluatedLevel),
      subskills: x.subskills.map((s) => ({
        name: s.name,
        student: s.studentAccuracy,
        average: s.levelAverageAccuracy,
      })),
    })),
    knownWords,
    requiredWords: req?.total ?? null,
    csatPercent: d.vocabulary?.csatVocabularyPercentage ?? null,
    grammarMissed: missed,
  };
}

/** NELT 세부 영역 이름 → 앞으로 할 일 */
const SUBSKILL_ADVICE: Record<FarewellArea, Record<string, string>> = {
  vocabulary: {
    "단어 의미 이해하기": "뜻 외우기를 하루 분량으로 꾸준히 반복하기",
    "단어 이해하고 문맥에서 활용하기": "낱말만 외우지 말고 예문 속에서 뜻 고르기",
    "상관 관계 파악하기": "유의어·반의어를 묶어서 외우기",
    "다의어 이해하기": "한 낱말의 여러 뜻을 예문과 함께 익히기",
    "단어 사용하기": "외운 낱말로 짧은 문장을 직접 써 보기",
  },
  grammar: {
    "어법성 판단하기": "문장에서 틀린 곳 찾기(어법 판단) 문제를 꾸준히 풀기",
    "어법에 맞게 사용하기": "배운 문법으로 문장을 고쳐 쓰고 영작해 보기",
  },
  reading: {
    "대의 파악하기": "글의 주제·제목·요지 찾기 연습",
    "세부 사항 파악하기": "내용 일치 문제에서 근거 문장에 밑줄 긋기",
    "추론하기": "빈칸·함축 의미 추론 문제 연습",
    "논리적 관계 파악하기": "글의 순서·문장 넣기·연결어 문제 집중 연습",
  },
  listening: {
    "대의 파악하기": "대화의 주제·목적 고르기 연습",
    "세부 사항 파악하기": "숫자·시간·장소를 받아 적으며 듣기",
    "추론하기": "말하는 사람의 의도·심정을 고르는 문제 연습",
    "적절한 표현 고르기": "마지막 말에 이어질 알맞은 응답 고르기 연습",
  },
};

export interface WeakSubskill {
  name: string;
  student: number;
  average: number;
  advice: string | null;
}

/** 최근 NELT에서 같은 레벨 평균보다 5점 넘게 낮은 세부 영역(많이 낮은 차례) */
export function weakSubskills(
  area: FarewellArea,
  latest: FarewellNeltSummary | null,
): WeakSubskill[] {
  const dom = latest?.domains.find((d) => d.area === area);
  if (!dom) return [];
  return dom.subskills
    .filter((s) => s.student != null && s.average != null && s.student < s.average - 5)
    .sort((a, b) => a.student! - a.average! - (b.student! - b.average!))
    .map((s) => ({
      name: s.name,
      student: s.student!,
      average: s.average!,
      advice: SUBSKILL_ADVICE[area][s.name] ?? null,
    }));
}

/** 최근 NELT 약한 세부 영역 → 앞으로 할 일(약한 차례, 둘까지) */
export function suggestNextStep(
  area: FarewellArea,
  latest: FarewellNeltSummary | null,
): string {
  if (!latest) return "";
  const parts = [
    ...new Set(
      weakSubskills(area, latest)
        .map((w) => w.advice)
        .filter((x): x is string => Boolean(x)),
    ),
  ].slice(0, 2);
  if (area === "grammar" && latest.grammarMissed.length > 0) {
    parts.push(`헷갈린 단원(${latest.grammarMissed.slice(-3).join(", ")}) 다시 보기`);
  }
  return parts.join(", ");
}

/** 학년 사다리: 초1 … 고3 (12칸) */
export const GRADE_LADDER = [
  "초1", "초2", "초3", "초4", "초5", "초6",
  "중1", "중2", "중3", "고1", "고2", "고3",
];

/** 「초1·2」 → [0,1], 「중2」 → [7,7]. 못 읽으면 null */
export function gradeSpan(label: string | null | undefined): [number, number] | null {
  if (!label) return null;
  const m = label.match(/^(초|중|고)(\d)(?:·(\d))?$/);
  if (!m) return null;
  const base = m[1] === "초" ? 0 : m[1] === "중" ? 6 : 9;
  const a = base + Number(m[2]) - 1;
  const b = m[3] ? base + Number(m[3]) - 1 : a;
  return [a, b];
}

export function yearMonth(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const m = iso.match(/^(\d{4})-(\d{2})/);
  return m ? `${m[1]}년 ${Number(m[2])}월` : null;
}

export interface FarewellInput {
  studentName: string;
  academyName: string;
  progress: Record<FarewellArea, FarewellProgressRow>;
  first: FarewellNeltSummary | null;
  latest: FarewellNeltSummary | null;
  next: Record<FarewellArea, string>;
  /** 맺음말(비우면 기본 문장) */
  closing: string;
  /** 링크를 만든 때(ISO). 링크 화면의 작성일·함께한 시간은 이 날 기준으로 고정 */
  issuedAt?: string;
}

export function defaultClosing(studentName: string): string {
  const call = buildKoreanNameForms(studentName).parentAddressName;
  return `그동안 성실하게 따라와 준 ${call}에게도 고맙습니다. 어디에서 공부하든 지금처럼 꾸준히 이어 가기를 응원하겠습니다.`;
}

/** NELT 영역별 「단어 초4 → 중2」 묶음 */
export function neltChangePairs(input: Pick<FarewellInput, "first" | "latest">): string[] {
  if (!input.first || !input.latest) return [];
  return FAREWELL_AREAS.flatMap(({ key, label }) => {
    const before = input.first!.domains.find((d) => d.area === key)?.level;
    const after = input.latest!.domains.find((d) => d.area === key)?.level;
    return before && after ? [`${label} ${before} → ${after}`] : [];
  });
}

/** 학부모께 보내는 짧은 안내 문자 — 자세한 것은 함께 보내는 리포트(PDF)에 */
export function buildFarewellMessage(input: FarewellInput): string {
  const names = buildKoreanNameForms(input.studentName);
  const call = names.parentAddressName;
  const since = yearMonth(input.first?.testDate);
  const lines: string[] = [
    `[${input.studentName} 학생 학습 정리 리포트]`,
    "",
    `안녕하세요. ${input.academyName}입니다.`,
    `그동안 ${call}를 믿고 맡겨 주셔서 진심으로 감사드립니다.`,
    `${since ? `${since} 첫 등원부터 ` : ""}지금까지 ${names.studentSubjectName} 공부한 내용과 NELT 영역별 변화, 앞으로 이어 가면 좋은 학습을 리포트로 정리해 함께 보내 드립니다.`,
  ];
  const pairs = neltChangePairs(input);
  if (pairs.length > 0) {
    lines.push("", `NELT로 보면 ${pairs.join(", ")} 수준으로 올라왔습니다.`);
  }
  lines.push(
    "",
    input.closing.trim() || defaultClosing(input.studentName),
    "",
    `${input.academyName} 드림`,
  );
  return lines.join("\n");
}
