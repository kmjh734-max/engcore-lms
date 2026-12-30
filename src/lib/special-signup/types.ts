/** 방학 특강 신청 — 특강 내용과 고를 것. 공개 신청 화면·관리 화면·서버 확인이 모두 이 표를 쓴다. */

import { WORD_BOOKS } from "./word-plan";

export const SEASON = "2027-winter";
export const SEASON_TITLE = "2027 겨울방학 특강";
export const SIGNUP_PATH = `/special/${SEASON}`;
/** 신청을 받는 학원 */
export const SIGNUP_ACADEMY_SLUG = "jeongsu";
/** 신청 내용을 두는 기간 안내 */
export const KEEP_UNTIL = "2027년 8월 31일";
/** 단어특강 날짜별 단어 계획표 */
export const WORDS_PATH = `${SIGNUP_PATH}/words`;
/** 안내 사진과 PDF */
export const GUIDE_PATH = `${SIGNUP_PATH}/guide`;
/** 참가비 내는 방법 */
export const PAYMENT = {
  bank: "케이뱅크",
  account: "100-101-512345",
  holder: "최정민",
  cash: "현금영수증 발행이 가능합니다.",
  card: "카드 결제는 따로 문의하신 뒤 원장님께 직접 오셔서 하시면 됩니다.",
};

export type ProgramKey = "winter" | "mock" | "word" | "career";

export type Choice = { value: string; label: string };
export type ProgramField = { name: string; label: string; choices: Choice[]; hint?: string };

export type Program = {
  key: ProgramKey;
  name: string;
  price: string;
  /** 계좌로 낼 금액(원). 없으면 0 */
  fee: number;
  when: string;
  what: string;
};

export const PROGRAMS: Program[] = [
  { key: "winter", name: "윈터스쿨", price: "30만원", fee: 300000, when: "1월 11일(월) ~ 2월 26일(금) 평일 · 오전 9시 ~ 오후 4시", what: "오전 미니모의고사(하루 15문항, 33회 모두 495문항)와 해설 강의, 오후 자습과 학습계획 관리. 모의고사 특강 한 반을 무료로 들을 수 있습니다." },
  { key: "mock", name: "모의고사 특강", price: "15만원", fee: 150000, when: "1월 12일(화) ~ 2월 25일(목) 화·목 13회", what: "고2 올라가는 반 오후 2~4시(최유일 선생님), 고1 올라가는 반 오후 5~7시(김혜린 선생님). 교재는 학생이 따로 구매합니다." },
  { key: "word", name: "단어특강", price: "라면 2박스(기부)", fee: 0, when: "1월 18일(월) ~ 2월 16일(화) 평일 20일", what: "하루 50단어씩 1000단어. 잉코어로 학습한 뒤 고른 시간에 학원에서 시험을 봅니다. 1등 장학금 30만원" },
  { key: "career", name: "진로진학특강", price: "무료", fee: 0, when: "1월 23일(토) 낮 12시 ~ 오후 3시", what: "예비고1·예비고2·예비고3 전용. 2028 대입과 고교학점제, 생활기록부 준비" },
];

/** 진로진학특강은 새 학년 고1·고2·고3(예비고1·2·3)만 받는다. 학년을 아직 안 골랐으면 막지 않는다. */
export function openTo(key: ProgramKey, grade: string): boolean {
  return key !== "career" || !grade.startsWith("중");
}

export const GRADES = ["중1", "중2", "중3", "고1", "고2", "고3"] as const;
export type Grade = (typeof GRADES)[number];

const MOCK_CLASSES: Choice[] = [
  { value: "g2", label: "고2 반(최유일 선생님) · 화목 2~4시" },
  { value: "g1", label: "고1 반(김혜린 선생님) · 화목 5~7시" },
];
/** 모의고사 특강 교재. 학생이 직접 산다. 신청을 마친 화면과 접수 문자에 살 곳을 알려 준다. */
const MOCK_BOOKS: Record<string, { title: string; kyobo: string; aladin: string }> = {
  g1: { title: "수능 SYNC MINI 미니 모의고사 1", kyobo: "https://product.kyobobook.co.kr/detail/S000221581582", aladin: "https://www.aladin.co.kr/shop/wproduct.aspx?ItemId=404157121" },
  g2: { title: "수능 SYNC MINI 미니 모의고사 3", kyobo: "https://product.kyobobook.co.kr/detail/S000221581579", aladin: "https://www.aladin.co.kr/shop/wproduct.aspx?ItemId=404156329" },
};
/** 이 신청에 필요한 모의고사 특강 교재. 윈터스쿨의 무료 반도 같은 책을 쓴다. */
export function mockBook(programs: PickedProgram[]) {
  const cls = programs.find((p) => p.key === "mock")?.class ?? programs.find((p) => p.key === "winter")?.mock ?? "";
  return MOCK_BOOKS[cls] ?? null;
}
export const WORD_TIMES: Choice[] = [
  { value: "9", label: "오전 9시" },
  { value: "10", label: "오전 10시" },
  { value: "11", label: "오전 11시" },
  { value: "13", label: "오후 1시" },
  { value: "14", label: "오후 2시" },
  { value: "15", label: "오후 3시" },
];

const RAMEN_WAYS: Choice[] = [
  { value: "bring", label: "직접 가져오기" },
  { value: "parcel", label: "택배로 보내기" },
  { value: "coupang", label: "쿠팡으로 보내기" },
];
/** 라면을 택배·쿠팡으로 보낼 때 받는 곳 */
export const RAMEN_ADDRESS = "경기도 의정부시 발곡로 30 우리프라자 5층 정수학원 (010-8851-1196)";

/** 택배·쿠팡을 골랐으면 받는 주소를 보여 준다 */
export function ramenToAcademy(way: string | undefined): boolean {
  return way === "parcel" || way === "coupang";
}

/** 특강마다 더 고를 것 */
export function fieldsFor(key: ProgramKey): ProgramField[] {
  if (key === "winter") return [{ name: "mock", label: "무료 모의고사 특강", choices: [...MOCK_CLASSES, { value: "none", label: "듣지 않음" }] }];
  if (key === "mock") return [{ name: "class", label: "반", choices: MOCK_CLASSES }];
  if (key === "word")
    return [
      { name: "book", label: "단어책", choices: [...WORD_BOOKS.map((b) => ({ value: b.key, label: b.label })), { value: "ask", label: "상담 후 결정" }] },
      { name: "time", label: "시험 볼 시간", choices: WORD_TIMES },
      { name: "ramen", label: "라면 2박스 내는 방법", choices: RAMEN_WAYS },
    ];
  return [{ name: "with", label: "참석", choices: [{ value: "student", label: "학생만" }, { value: "parent", label: "학부모만" }, { value: "both", label: "학생과 학부모" }] }];
}

export type PickedProgram = { key: ProgramKey } & Record<string, string>;

export function programName(key: string): string {
  return PROGRAMS.find((p) => p.key === key)?.name ?? key;
}

/** 고른 것을 한 줄로: 「오전 9시 · 고등필수종합」 */
export function pickedDetail(p: PickedProgram): string {
  const parts = fieldsFor(p.key).map((f) => {
    const label = f.choices.find((c) => c.value === p[f.name])?.label ?? "";
    return p.key === "winter" && label ? (p[f.name] === "none" ? "모의고사 특강 안 들음" : `무료 모의고사 특강 ${label}`) : label;
  });
  return parts.filter(Boolean).join(" · ");
}

/** 고2 반(화목 2~4시)과 오후 2·3시 단어시험이 겹치는지 */
export function hasTimeClash(picked: Record<string, Record<string, string>>): boolean {
  const g2 = picked.mock?.class === "g2" || picked.winter?.mock === "g2";
  return g2 && ["14", "15"].includes(picked.word?.time ?? "");
}

export const STATUSES = [
  { value: "new", label: "새 신청" },
  { value: "contacted", label: "연락함" },
  { value: "confirmed", label: "등록 확정" },
  { value: "canceled", label: "취소" },
] as const;
export type SignupStatus = (typeof STATUSES)[number]["value"];

export type SignupRow = {
  id: string;
  student_name: string;
  school: string;
  grade: string;
  student_phone: string;
  parent_phone: string;
  programs: PickedProgram[];
  memo: string;
  status: SignupStatus;
  staff_memo: string;
  /** 단어특강을 넣은 학생 계정과 책. 못 넣었으면 word_note 에 까닭 */
  word_student_id: string | null;
  word_book: string;
  word_note: string;
  created_at: string;
};

/** 계좌로 낼 금액 합계 */
export function feeTotal(keys: string[]): number {
  return PROGRAMS.filter((p) => keys.includes(p.key)).reduce((n, p) => n + p.fee, 0);
}

export type SignupInput = {
  name: string;
  school: string;
  grade: string;
  studentPhone: string;
  parentPhone: string;
  programs: PickedProgram[];
  memo: string;
};

const clip = (v: unknown, n: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);

/** 01012345678 → 010-1234-5678. 휴대폰 번호가 아니면 빈 값 */
export function cleanPhone(v: unknown): string {
  const d = String(v ?? "").replace(/\D/g, "");
  return /^01[016789]\d{7,8}$/.test(d) ? d.replace(/^(\d{3})(\d{3,4})(\d{4})$/, "$1-$2-$3") : "";
}

/** 신청 내용 확인. 화면과 서버가 같은 것으로 본다. */
export function checkSignup(raw: Record<string, unknown>): { ok: true; value: SignupInput } | { ok: false; message: string } {
  const no = (message: string) => ({ ok: false as const, message });
  const name = clip(raw.name, 20);
  // 이름은 안내 문자에 그대로 들어가므로 글자만 받는다
  if (!/^[가-힣a-zA-Z ]{2,20}$/.test(name)) return no("학생 이름을 한글이나 영문으로 적어 주세요.");
  const grade = clip(raw.grade, 4);
  if (!(GRADES as readonly string[]).includes(grade)) return no("2027년 학년을 골라 주세요.");
  const parentPhone = cleanPhone(raw.parentPhone);
  if (!parentPhone) return no("학부모 휴대폰 번호를 확인해 주세요.");
  const studentPhone = cleanPhone(raw.studentPhone);
  if (!studentPhone) return no("학생 휴대폰 번호를 확인해 주세요.");
  const list = Array.isArray(raw.programs) ? (raw.programs as Record<string, unknown>[]) : [];
  const programs: PickedProgram[] = [];
  for (const p of PROGRAMS) {
    const got = list.find((x) => x?.key === p.key);
    if (!got) continue;
    if (p.key === "mock" && list.some((x) => x?.key === "winter")) return no("윈터스쿨에 모의고사 특강 한 반이 들어 있습니다. 둘 중 윈터스쿨만 골라 주세요.");
    if (!openTo(p.key, grade)) return no("진로진학특강은 예비고1·예비고2·예비고3 전용입니다.");
    const one: PickedProgram = { key: p.key };
    for (const f of fieldsFor(p.key)) {
      const v = String(got[f.name] ?? "");
      if (!f.choices.some((c) => c.value === v)) return no(`${p.name}의 「${f.label}」을 골라 주세요.`);
      one[f.name] = v;
    }
    programs.push(one);
  }
  if (programs.length === 0) return no("신청할 특강을 하나 이상 골라 주세요.");
  if (raw.agree !== true) return no("개인정보 수집·이용에 동의해 주세요.");
  return { ok: true, value: { name, school: clip(raw.school, 30), grade, studentPhone, parentPhone, programs, memo: clip(raw.memo, 300) } };
}
