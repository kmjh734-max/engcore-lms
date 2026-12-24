/** 어구독 파트별 숙제 — 화면·서버가 같이 쓰는 파트 목록과 기본 문항 수 (선생님 2026-12-21 「파트별로 숙제양을 정할 수 있게」) */

/** 책 차례 그대로(01 GRAMMAR · 02 VOCA · 04 PATTERN · 05 READING · 06 WRITING · 07 TRANSLATION) */
export const EG_HW_PARTS = ["grammar", "voca", "pattern", "reading", "writing", "translation"] as const;
export type EgHwPart = (typeof EG_HW_PARTS)[number];

export type EgHwItem = {
  k: "meaning" | "spell" | "context" | "pick" | "ox" | "mcq" | "chunk" | "arrange" | "fix" | "tr";
  q?: string; ans: string; hint?: string; ko?: string; bogi?: string; change?: boolean;
  passage?: string; pid?: number; src?: string; choices?: string[];
  /** 문장 속 어려운 낱말 풀이 [낱말, 문맥 뜻] — 이번 주 VOCA 낱말·어법에서 묻는 낱말은 넣지 않는다 */
  gl?: [string, string][];
};
export type EgHw = Record<EgHwPart, EgHwItem[]>;
export type EgHwCounts = Record<EgHwPart, number>;

export const EG_HW_LABEL: Record<EgHwPart, string> = {
  voca: "단어",
  grammar: "어법",
  pattern: "패턴",
  reading: "독해",
  writing: "서술형",
  translation: "한줄해석",
};

/** 책의 섹션 이름과 번호 (선생님 2026-12-22 「섹션 이름 그대로, 번호도」) */
export const EG_HW_NAME: Record<EgHwPart, string> = {
  grammar: "GRAMMAR",
  voca: "VOCA",
  pattern: "PATTERN",
  reading: "READING",
  writing: "WRITING",
  translation: "TRANSLATION",
};
export const EG_HW_NO: Record<EgHwPart, string> = { grammar: "01", voca: "02", pattern: "04", reading: "05", writing: "06", translation: "07" };
export const egHwTitle = (p: EgHwPart) => `${EG_HW_NO[p]} ${EG_HW_NAME[p]}`;

export const EG_HW_DESC: Record<EgHwPart, string> = {
  voca: "뜻 쓰기 · 철자 쓰기 · 문장 빈칸",
  grammar: "두 칸 고르기 · O/X 고치기 · 틀린 것 고르기",
  pattern: "끊어 읽기 · 패턴 배열",
  reading: "이번 주 지문 변형 문제",
  writing: "배열 영작 · 어법 고쳐 쓰기",
  translation: "이번 주 지문 문장 해석",
};

/** 처음 쓰는 선생님의 기본 문항 수(A4 한 장 안팎씩). 바꾸면 선생님마다 기억한다. */
export const EG_HW_DEFAULT: EgHwCounts = { voca: 30, grammar: 25, pattern: 9, reading: 6, writing: 9, translation: 8 };
