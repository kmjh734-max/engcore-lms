import { addJamo } from "@/lib/hangul-compose";

/** 천지인 자판 — ㅣ ㆍ ㅡ 로 모음을 만든다. 아직 모음이 안 된 점은 글자열 끝에 「ㆍ」로 남긴다. */
const DOT = "ㆍ";

/** 앞 모음 + 획 → 새 모음 */
const STROKES: Record<string, string> = {
  "ㅣㆍ": "ㅏ", "ㅏㆍ": "ㅑ", "ㅏㅣ": "ㅐ", "ㅑㅣ": "ㅒ", "ㅓㅣ": "ㅔ", "ㅕㅣ": "ㅖ",
  "ㅗㅣ": "ㅚ", "ㅚㆍ": "ㅘ", "ㅘㅣ": "ㅙ", "ㅡㆍ": "ㅜ", "ㅜㆍ": "ㅠ", "ㅜㅣ": "ㅟ",
  "ㅠㅣ": "ㅝ", "ㅝㅣ": "ㅞ", "ㅡㅣ": "ㅢ",
};
const DOTTED: Record<string, string> = { "ㆍㅣ": "ㅓ", "ㆍㆍㅣ": "ㅕ", "ㆍㅡ": "ㅗ", "ㆍㆍㅡ": "ㅛ" };
const JUNG = "ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ";

export function addStroke(text: string, stroke: string): string {
  const dots = /ㆍ+$/.exec(text)?.[0] ?? "";
  if (dots) {
    if (stroke === DOT) return dots.length >= 2 ? text : text + DOT;
    return addJamo(text.slice(0, -dots.length), DOTTED[dots.slice(0, 2) + stroke] ?? stroke);
  }
  const last = text.slice(-1);
  const head = text.slice(0, -1);
  const code = last ? last.charCodeAt(0) - 0xac00 : -1;
  if (code >= 0 && code <= 11171 && code % 28 === 0) {
    const v = Math.floor(code / 28) % 21;
    const next = STROKES[JUNG[v]! + stroke];
    if (next) return head + String.fromCharCode(0xac00 + code + (JUNG.indexOf(next) - v) * 28);
  } else if (last && STROKES[last + stroke]) {
    return head + STROKES[last + stroke];
  }
  return stroke === DOT ? text + DOT : addJamo(text, stroke);
}

/** 자음 단추 — 이어서 누르면 다음 소리로 바뀐다 */
export const CJI_CONSONANTS: Record<string, string> = {
  "ㄱㅋ": "ㄱㅋㄲ", "ㄴㄹ": "ㄴㄹ", "ㄷㅌ": "ㄷㅌㄸ", "ㅂㅍ": "ㅂㅍㅃ", "ㅅㅎ": "ㅅㅎㅆ", "ㅈㅊ": "ㅈㅊㅉ", "ㅇㅁ": "ㅇㅁ",
};
