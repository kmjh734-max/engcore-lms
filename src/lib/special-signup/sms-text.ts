import { JEONGSU_CONTACT } from "@/lib/vocab-diagnostic/types";
import { feeTotal, GUIDE_PATH, mockBook, PAYMENT, pickedDetail, programName, PROGRAMS, RAMEN_ADDRESS, ramenToAcademy, SEASON_TITLE, SIGNUP_PATH, WORDS_PATH, type PickedProgram } from "./types";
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
    text: `안녕하세요, 정수학원입니다.\n방학 동안 매일 할 일을 정해 주고 학원에서 확인하는 겨울방학 특강을 안내드립니다.\n\n[1] 단어특강 (중1~고3)\n- 1/18(월)~2/16(화) 평일 20일\n- 하루 50단어, 모두 1000단어\n- 잉코어로 외우고 학원에서 매일 종이시험\n- 시험 시간: 오전 9·10·11시, 오후 1·2·3시 중 선택\n- 참가비 대신 라면 2박스 (모아서 기부)\n- 1등 장학금 30만원\n\n[2] 윈터스쿨\n- 1/11(월)~2/26(금) 평일 오전 9시~오후 4시\n- 오전 영어 미니모의고사와 해설 강의, 오후 계획표대로 자습\n- 중간에 다른 학원 수업을 다녀와도 됩니다\n- 30만원 (모의고사 특강 한 반 무료)\n\n[3] 모의고사 특강\n- 1/12(화)~2/25(목) 화·목 13회\n- 예비고2: 오후 2~4시, 최유일 선생님\n- 예비고1: 오후 5~7시, 김혜린 선생님\n- 15만원 (교재 별도)\n\n[4] 원장의 심폐소생술 (예비고1·2·3)\n- 영어 기초가 부족한 학생을 위한 천일문 기본 1:1 코칭\n- 1/11(월)~2/26(금) 월·수·금 오후 1시~2시 30분\n- 최정민 원장 직접 지도, 무료\n- 담당 선생님과 상의한 뒤 신청\n\n[5] 진로진학특강 (예비고1·2·3)\n- 1/23(토) 낮 12시~3시, 무료\n- 2028 대입, 고교학점제, 생활기록부\n\n* 2/8(월), 2/9(화)은 설 연휴로 쉽니다.\n\n[안내 사진·PDF 보기]\n${SITE}${GUIDE_PATH}\n\n[신청하기]\n${SITE}${SIGNUP_PATH}\n4번 원장의 심폐소생술은 담당 선생님과 먼저 상의해 주세요.\n\n이미 신청하신 분은 다시 신청하지 않으셔도 됩니다.\n참가비와 준비물은 신청하신 특강에 맞춰 따로 안내드리겠습니다.\n\n문의 ${JEONGSU_CONTACT}\n정수학원 드림`,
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
