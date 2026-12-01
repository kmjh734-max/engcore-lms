/** 동형모의고사 「유형 맞춤 추천」에 쓰는 지문 특징 — 서버에서만(단원 문법 표를 쓴다). 점수 매기기는 passage-fit.ts */
import { detectUnitGrammar, type UnitGrammarPoint } from "@/lib/grammar/textbook-unit-grammar";
import { ENGLISH_SENTENCE_GAP } from "@/lib/question-generator/text-utils";
import type { PassageFeatures } from "@/lib/exam-analysis/passage-fit";

const CLAIM = /\b(therefore|thus|hence|in short|in sum|to sum up|in conclusion|as a result|consequently|in other words|the key|the point|the lesson|what matters|must|should|need to|have to|it is (?:important|essential|crucial|necessary))\b/gi;
const TURN = /\b(however|but|yet|instead|on the other hand|in contrast|nevertheless|rather|although|while|whereas)\b/gi;
const LINK_START = /^(?:this|these|that|those|such|it|they|he|she|however|but|then|also|for example|for instance|in addition|moreover|furthermore|as a result|therefore|thus|similarly|likewise|instead|still|yet|so|after|later|finally|first|second|another)\b/i;
const GRAMMAR = /\b(which|who|whom|whose|that|what|whether|being|having|been|to [a-z]+)\b|\b[a-z]{3,}(?:ing|ed)\b/gi;

export function passageFeatures(text: string, unitGrammar: UnitGrammarPoint[] = []): PassageFeatures {
  const t = String(text ?? "").replace(/\s+/g, " ").trim();
  const sents = t.split(ENGLISH_SENTENCE_GAP).map((s) => s.trim()).filter(Boolean);
  const words = (t.match(/[A-Za-z][A-Za-z'’-]*/g) ?? []).length;
  const quoted = (t.match(/["“][^"”]{3,}["”]/g) ?? []).join(" ").split(/\s+/).length;
  // 이야기 글: 과거형 서술 동사(designed·selected 같은 형용사형 -ed는 세지 않는다)와 두 번 넘게 나오는 인물 이름
  const past = (t.match(/\b(was|were|had|said|did|went|came|saw|told|thought|felt|looked|asked|smiled|walked|turned|began|knew|took|gave|found|stood|sat|ran|heard|replied|decided|wanted|tried|started|stopped|opened|returned)\b/gi) ?? []).length;
  const nameCount = new Map<string, number>();
  for (const w of t.match(/(?<![.!?"“]\s)(?<!^)\b[A-Z][a-z]{2,}\b/g) ?? []) {
    if (/^(The|This|That|These|Those|It|In|On|At|For|But|And|When|If|As|However|Although|While|What|How|Why|Because|After|Before|Some|Many|Most|One|Our|We|They|He|She|You|Net|Internet|English|American|Korean)$/.test(w)) continue;
    nameCount.set(w, (nameCount.get(w) ?? 0) + 1);
  }
  const names = [...nameCount.values()].filter((n) => n >= 2).length;
  const unitHits = unitGrammar.length ? sents.map((s) => detectUnitGrammar(s, unitGrammar)) : [];
  return {
    words,
    sentences: sents.length,
    quoteShare: words ? Math.min(1, quoted / words) : 0,
    narrative: past / Math.max(1, sents.length) >= 0.6 && names >= 1,
    claimMarks: (t.match(CLAIM) ?? []).length,
    turnMarks: (t.match(TURN) ?? []).length,
    linkStarts: sents.slice(1).filter((s) => LINK_START.test(s)).length,
    numbers: (t.match(/\b\d[\d,.]*%?|\b(percent|half|twice|third)\b/gi) ?? []).length,
    grammarSpots: (t.match(GRAMMAR) ?? []).length,
    unitSentences: unitHits.filter((h) => h.length > 0).length,
    unitTitles: [...new Set(unitHits.flat())],
  };
}

