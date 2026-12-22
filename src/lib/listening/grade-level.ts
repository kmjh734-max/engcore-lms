/** 듣기 세트·출제 대상 학년 */
export type ListeningGradeLevel =
  | "elem4"
  | "elem5"
  | "elem6"
  | "middle1"
  | "middle2"
  | "middle3"
  | "high1"
  | "high2"
  | "high3";

export const LISTENING_GRADE_OPTIONS: Array<{
  value: ListeningGradeLevel;
  label: string;
  description: string;
}> = [
  {
    value: "elem4",
    label: "초등학교 4학년",
    description: "초4 영어듣기 20문항 4지선다",
  },
  {
    value: "elem5",
    label: "초등학교 5학년",
    description: "초5 영어듣기 20문항 4지선다",
  },
  {
    value: "elem6",
    label: "초등학교 6학년",
    description: "초6 영어듣기 20문항 4지선다",
  },
  {
    value: "middle1",
    label: "중학교 1학년",
    description: "전국 중1 영어듣기능력평가 20유형",
  },
  {
    value: "middle2",
    label: "중학교 2학년",
    description: "전국 중2 영어듣기능력평가 20유형",
  },
  {
    value: "middle3",
    label: "중학교 3학년",
    description: "전국 중3 영어듣기능력평가 20유형",
  },
  {
    value: "high1",
    label: "고등학교 1학년",
    description: "고1 전국연합(수능형) 듣기 17유형",
  },
  {
    value: "high2",
    label: "고등학교 2학년",
    description: "고2 전국연합(수능형) 듣기 17유형",
  },
  {
    value: "high3",
    label: "고등학교 3학년",
    description: "고3 전국연합(수능형) 듣기 17유형",
  },
];

const GRADE_LABELS: Record<ListeningGradeLevel, string> = {
  elem4: "초등학교 4학년",
  elem5: "초등학교 5학년",
  elem6: "초등학교 6학년",
  middle1: "중학교 1학년",
  middle2: "중학교 2학년",
  middle3: "중학교 3학년",
  high1: "고등학교 1학년",
  high2: "고등학교 2학년",
  high3: "고등학교 3학년",
};

const GRADE_SHORT: Record<ListeningGradeLevel, string> = {
  elem4: "초4",
  elem5: "초5",
  elem6: "초6",
  middle1: "중1",
  middle2: "중2",
  middle3: "중3",
  high1: "고1",
  high2: "고2",
  high3: "고3",
};

export function parseListeningGradeLevel(raw: unknown): ListeningGradeLevel {
  if (raw === "elem4") return "elem4";
  if (raw === "elem5") return "elem5";
  if (raw === "elem6") return "elem6";
  if (raw === "middle2") return "middle2";
  if (raw === "middle3") return "middle3";
  if (raw === "high1") return "high1";
  if (raw === "high2") return "high2";
  if (raw === "high3") return "high3";
  return "middle1";
}

export function gradeLevelLabel(grade: ListeningGradeLevel): string {
  return GRADE_LABELS[grade];
}

export function gradeLevelShort(grade: ListeningGradeLevel): string {
  return GRADE_SHORT[grade];
}

/** 중1이 아닌 학년 — 난이도·대본 길이 검증 적용 */
export function usesStrictScriptRules(grade: ListeningGradeLevel): boolean {
  return grade !== "middle1";
}

/** 초4·초5·초6 — 20문항·4지선다 (2026-12-22) */
export function isElementaryListeningGrade(
  grade: ListeningGradeLevel | undefined
): boolean {
  return grade === "elem4" || grade === "elem5" || grade === "elem6";
}

/** 선택지 개수 — 초등 4개, 중고등 5개 */
export function choiceCountForGrade(
  grade: ListeningGradeLevel | undefined
): number {
  return isElementaryListeningGrade(grade) ? 4 : 5;
}

/** 고1·고2·고3 수능형 듣기 (중등 20유형과 별개) */
export function isHighSchoolListeningGrade(
  grade: ListeningGradeLevel | undefined
): boolean {
  return grade === "high1" || grade === "high2" || grade === "high3";
}

/** 고등 전체 세트 문항 수 */
export function defaultQuestionCountForGrade(
  grade: ListeningGradeLevel
): number {
  return isHighSchoolListeningGrade(grade) ? 17 : 20;
}

export function questionCountOptionsForGrade(
  grade: ListeningGradeLevel
): number[] {
  return isHighSchoolListeningGrade(grade)
    ? [5, 10, 15, 17]
    : [5, 10, 15, 20];
}
