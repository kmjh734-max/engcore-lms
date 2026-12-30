import { JEONGSU_CONTACT } from "@/lib/vocab-diagnostic/types";
import { feeTotal, mockBook, PAYMENT, pickedDetail, programName, PROGRAMS, RAMEN_ADDRESS, ramenToAcademy, SEASON_TITLE, SIGNUP_PATH, WORDS_PATH, type PickedProgram } from "./types";
import { wordBook } from "./word-plan";

/** 문자 문구. 화면(미리보기)과 서버가 같이 쓴다. */

/** 신청이 들어올 때 저절로 나가는 문자(접수 안내·원장님 알림). 선생님이 멈추라고 하심(2026-12-30) — 다시 켤 때 true */
export const AUTO_SMS: boolean = false;

export const SITE = "https://www.engcore.co.kr";
export const SMS_SUBJECT = "정수학원 특강 안내";
export const MAX_BYTES = 2000;

export function smsBytes(text: string): number {
  let n = 0;
  for (const ch of text) n += ch.charCodeAt(0) < 128 ? 1 : 2;
  return n;
}

/** 부가세를 넣은 한 통 값(솔라피 단문 18원·장문 45원) */
export function smsCost(text: string): number {
  return smsBytes(text) <= 90 ? 19.8 : 49.5;
}

function payLines(programs: PickedProgram[]): string[] {
  const total = feeTotal(programs.map((p) => p.key));
  if (!total) return [];
  return ["", `참가비 ${total.toLocaleString("ko-KR")}원`, `${PAYMENT.bank} ${PAYMENT.account} (${PAYMENT.holder})`, `입금하실 때 이름은 학생 이름으로 적어 주세요. ${PAYMENT.cash} ${PAYMENT.card}`];
}

/** 단어특강은 돈 대신 라면 2박스를 받는다 — 고른 방법에 맞춰 적는다 */
function ramenLines(programs: PickedProgram[]): string[] {
  const word = programs.find((p) => p.key === "word");
  if (!word) return [];
  const away = ramenToAcademy(word.ramen);
  return [
    "",
    "단어특강은 참가비 대신 라면 2박스를 받아 기부합니다.",
    ...(away
      ? [`${word.ramen === "coupang" ? "쿠팡" : "택배"}으로 보내실 곳: ${RAMEN_ADDRESS}`.replace("택배으로", "택배로"), "보내실 때 학생 이름을 꼭 적어 주세요."]
      : ["학원으로 직접 가져와 주시면 됩니다."]),
  ];
}

/** 신청한 특강마다 필요한 것만: 날짜와 고른 것 → 참가비(있을 때만) → 라면 → 교재 → 단어 계획표 */
function signupLines(programs: PickedProgram[]): string[] {
  const word = programs.find((p) => p.key === "word");
  const book = mockBook(programs);
  return [
    ...programs.flatMap((p) => {
      const detail = pickedDetail(p);
      return [`- ${programName(p.key)}${detail ? `: ${detail}` : ""}`, `  ${PROGRAMS.find((x) => x.key === p.key)?.when ?? ""}`];
    }),
    ...payLines(programs),
    ...ramenLines(programs),
    ...(book ? ["", "모의고사 특강 교재(직접 구매)", `${book.title} (NE능률)`, `교보문고 ${book.kyobo}`, `알라딘 ${book.aladin}`] : []),
    ...(word && wordBook(word.book) ? ["", "날짜별 단어 계획표", `${SITE}${WORDS_PATH}?book=${word.book}`] : []),
  ];
}

/** 신청한 학부모께 바로 가는 접수·입금 안내 */
export function receiptText(name: string, grade: string, programs: PickedProgram[]): string {
  return [
    `[정수학원] ${SEASON_TITLE} 신청이 접수되었습니다.`,
    "",
    `학생: ${name} (${grade})`,
    ...signupLines(programs),
    "",
    `문의 ${JEONGSU_CONTACT}`,
  ].join("\n");
}

/** 원장님 휴대폰으로 가는 새 신청 알림 */
export function alertText(name: string, grade: string, phone: string, programs: PickedProgram[]): string {
  return `[특강 신청] ${name} (${grade})\n${programs.map((p) => programName(p.key)).join(", ")}\n학부모 ${phone}`;
}

export const NOTICE_TEMPLATES = [
  {
    key: "signup",
    label: "특강 안내",
    text: `안녕하세요, 정수학원입니다.\n{이름} 학생 학부모님께 겨울방학 특강을 안내드립니다.\n\n1. 윈터스쿨: 1/11~2/26 평일, 오전 9시~오후 4시, 30만원 (모의고사 특강 한 반 무료)\n2. 모의고사 특강: 1/12~2/25 화·목, 15만원 (고2 최유일 선생님, 고1 김혜린 선생님)\n3. 단어특강: 1/18~2/16 평일, 라면 2박스(기부)\n4. 진로진학특강: 1/23(토) 낮 12시~3시, 무료 (예비고1·2·3 전용)\n\n신청하기\n${SITE}${SIGNUP_PATH}\n\n문의 ${JEONGSU_CONTACT}`,
  },
  {
    key: "pay",
    label: "신청 확인·준비 안내",
    text: `[정수학원] {이름} 학생 겨울방학 특강 신청 내용을 안내드립니다.\n\n{신청내용}\n\n문의 ${JEONGSU_CONTACT}`,
  },
  { key: "free", label: "직접 쓰기", text: `[정수학원] {이름} 학생 학부모님, 안녕하세요.\n\n\n\n문의 ${JEONGSU_CONTACT}` },
] as const;

/** {이름}·{참가비}를 채운다. */
export function fillNotice(text: string, name: string, programs: PickedProgram[]): string {
  const pay = [...payLines(programs), ...ramenLines(programs)].join("\n").trim() || "따로 내실 참가비는 없습니다.";
  return text.replaceAll("{이름}", name).replaceAll("{참가비}", pay).replaceAll("{신청내용}", signupLines(programs).join("\n")).trim();
}
