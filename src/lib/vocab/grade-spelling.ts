/**
 * Stage 2/3 spelling: ignore case, trim, collapse spaces.
 * 물결표(~ ∼ 〜 ～)는 「be fond of ~」처럼 자리 표시일 뿐이라 치지 않아도 맞게 한다(선생님 2026-11-22).
 */
export function normalizeSpellingAnswer(value: string): string {
  return value
    .replace(/[~∼〜～]/g, " ")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/[-–—]/g, "-");
}

const words = (value: string): string[] => value.split(" ").filter(Boolean);

/** 글자만 남긴다. 기호와 띄어쓰기는 맞고 틀림에 넣지 않는다(선생님 2026-12-30) */
function lettersOnly(value: string): string {
  return value.normalize("NFD").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
}

/** get on[off] → get on, get off */
function expandBracket(value: string): string[] {
  const m = value.match(/^([^[\]]*)\[([^[\]]*)\](.*)$/);
  if (!m) return [value];
  const head = words(m[1]!);
  const alt = words(m[2]!);
  const swapped = [...head.slice(0, Math.max(0, head.length - alt.length)), ...alt].join(" ");
  return [head.join(" "), swapped].flatMap((h) => expandBracket(`${h} ${m[3]!.trim()}`));
}

/** draw on / upon → draw on, draw upon · offense / offence → 둘 다 */
function expandSlash(value: string): string[] {
  const at = value.indexOf("/");
  if (at < 0) return [value];
  const left = words(value.slice(0, at));
  const right = words(value.slice(at + 1));
  if (left.length === 0 || right.length === 0) return [value.replace("/", " ")];
  const out = [
    [...left, ...right.slice(1)].join(" "),
    [...left.slice(0, -1), ...right].join(" "),
  ];
  if (left.length === right.length) out.push(left.join(" "), right.join(" "));
  return out.flatMap(expandSlash);
}

/** 정답으로 받아 주는 표기들(글자만). 괄호 안은 쳐도 되고 안 쳐도 된다: toward(s) → towards, toward */
function acceptedSpellings(correctAnswer: string): Set<string> {
  const base = normalizeSpellingAnswer(correctAnswer);
  const out = new Set<string>([lettersOnly(base)]);
  for (const v of [base, base.replace(/\([^()]*\)/g, "")]) {
    for (const b of expandBracket(v)) for (const s of expandSlash(b)) out.add(lettersOnly(s));
  }
  out.delete("");
  return out;
}

export function gradeSpellingAnswer(
  correctAnswer: string,
  studentAnswer: string
): boolean {
  const typed = lettersOnly(studentAnswer);
  return typed !== "" && acceptedSpellings(correctAnswer).has(typed);
}
