/**
 * 문장 표시 분석 만들기. 문장 하나에 호출 하나를 쓰고(정확도가 걸린 자리라 gpt-5.5),
 * 돌아온 것은 코드가 전부 다시 확인한다.
 *
 * 확인하는 것
 *  - 모델이 따온 글자가 문장 안에 그대로 있는가(없으면 그 항목만 버린다)
 *  - 이름표가 고정 어휘에 있는가(analysis-markup.ts)
 *  - 구간이 서로 반쯤 걸치지 않는가(괄호를 칠 수 없는 배치는 버린다)
 *  - 문장성분이 너무 긴 구간에 붙지 않았는가(단어 아래 이름표가 줄을 넘기면 인쇄가 깨진다)
 * 틀린 분석을 찍느니 비우는 편이 낫다는 원칙을 따른다.
 */
import {
  isGpt5FamilyModel,
  isModelUnavailableError,
  isUnsupportedParameterError,
  isUnsupportedTemperatureError,
  studentRecordModelSupportsTemperature,
} from "@/lib/student-records/model";
import {
  ANALYSIS_MARKUP_SCHEMA,
  ANALYSIS_MARKUP_SYSTEM_PROMPT,
  buildAnalysisMarkupUserPrompt,
} from "@/lib/lesson-materials/analysis-markup-prompt";
import {
  canonicalMarkupLabel,
  MARKUP_SENTENCE_TAGS,
  resolveMarkupSpan,
  spansCross,
  type AnalysisSentenceMarkup,
  type MarkupBracket,
  type MarkupBracketKind,
  type MarkupCallout,
  type MarkupNumberedPoint,
  type MarkupRoleCode,
  type MarkupRoleLevel,
  type MarkupRoleMark,
  type MarkupSentenceTag,
  type MarkupSpan,
  type MarkupSpanNote,
  type MarkupTagSpan,
  SPAN_TAGS,
  verifiedChunks,
} from "@/lib/lesson-materials/analysis-markup";
import { openAiFetch } from "@/lib/ai-usage/openai-fetch";
import { normalizeMarkupRoles } from "@/lib/lesson-materials/analysis-markup-roles";
import { labelFitsSpan, raiseRoleLevels } from "@/lib/lesson-materials/analysis-markup-rules";

export type MarkupUsage = { inputTokens: number; outputTokens: number; calls: number };

export const emptyMarkupUsage = (): MarkupUsage => ({
  inputTokens: 0,
  outputTokens: 0,
  calls: 0,
});

/** 한 문장에 둘 수 있는 표시 수. 넘치면 인쇄가 빽빽해져 읽히지 않는다. */
const MAX_ROLES = 12;
const MAX_BRACKETS = 4;
const MAX_NOTES = 4;
const MAX_POINTS = 3;
const MAX_CALLOUTS = 1;
/** 단어 아래 성분 이름표를 붙일 수 있는 최대 길이. 더 길면 괄호로만 묶는다. */
const MAX_ROLE_WORDS = 8;
const MAX_ROLE_CHARS = 64;

/*
 * 문장 성분 표시 모델 (2026-10-01 나란히 재 봄, 문장 22개).
 *   gpt-5.5       11/12 성함 · 문장당 66.0원
 *   gpt-5.6-sol   20/22 성함 · 문장당 62.3원  ← 같은 품질에 더 쌈
 *   gpt-5.6-terra 16/22 성함 · 문장당 31.6원  ← 반값이지만 이름표가 27% 무너진다
 */
export function resolveAnalysisMarkupModel(): string {
  return process.env.OPENAI_MODEL_ANALYSIS_MARKUP?.trim() || "gpt-5.6-sol";
}

/** 문장 표시 사고 수준. 기본 low(OPENAI_ANALYSIS_MARKUP_EFFORT로 바꿔 잰다). */
export function resolveAnalysisMarkupEffort(): "low" | "medium" | "high" {
  const v = process.env.OPENAI_ANALYSIS_MARKUP_EFFORT?.trim().toLowerCase();
  return v === "medium" || v === "high" ? v : "low";
}

type Called = { text: string; inputTokens: number; outputTokens: number };

/**
 * 캐시 데우기(2026-12-02). 문장 표시는 문장마다 12개씩 한꺼번에 부르는데, 캐시가 식어 있으면
 * 첫 12개가 모두 공통 지시문(약 8,500토큰)을 제값에 읽는다(미금 12-02: 그런 호출이 문장당 30원 → 70~94원).
 * 지시문(system)과 응답 꼴만 먼저 한 번 보내 16토큰에서 끊어 두면 뒤 호출들이 캐시로 읽는다.
 * gpt-5.6은 앞 요청 전체가 메시지 단위로 새 요청의 앞부분일 때만 읽으므로 system 하나만 보낸다.
 * 실패해도 분석서 만들기에는 상관없다. 사용량은 openAiFetch가 기록한다.
 */
export async function primeAnalysisMarkupCache(input: { apiKey: string; signal: AbortSignal }): Promise<void> {
  const model = resolveAnalysisMarkupModel();
  const body: Record<string, unknown> = {
    model,
    messages: [{ role: "system", content: ANALYSIS_MARKUP_SYSTEM_PROMPT }],
    prompt_cache_key: "analysis-markup",
    response_format: {
      type: "json_schema",
      json_schema: { name: "analysis_markup", strict: true, schema: ANALYSIS_MARKUP_SCHEMA },
    },
  };
  if (studentRecordModelSupportsTemperature(model)) body.temperature = 0.2;
  if (isGpt5FamilyModel(model)) {
    body.max_completion_tokens = 16;
    body.reasoning_effort = resolveAnalysisMarkupEffort();
  } else {
    body.max_tokens = 16;
  }
  try {
    const res = await openAiFetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${input.apiKey}` },
      signal: input.signal,
      body: JSON.stringify(body),
    });
    await res.text();
  } catch {
    // 데우기는 덤이다
  }
}

async function callMarkup(input: {
  apiKey: string;
  user: string;
  signal: AbortSignal;
}): Promise<Called | null> {
  const configured = resolveAnalysisMarkupModel();
  const candidates = configured === "gpt-5.6-sol" ? ["gpt-5.6-sol", "gpt-5.5"] : [configured];

  for (const model of candidates) {
    let includeTemperature = studentRecordModelSupportsTemperature(model);
    let includeReasoning = isGpt5FamilyModel(model);
    let includeSchema = true;

    for (let attempt = 0; attempt < 5; attempt++) {
      const body: Record<string, unknown> = {
        model,
        messages: [
          { role: "system", content: ANALYSIS_MARKUP_SYSTEM_PROMPT },
          { role: "user", content: input.user },
        ],
        // 문장마다 부르는 호출이라 긴 공통 지시문이 프롬프트 캐시에 걸리게 한다.
        prompt_cache_key: "analysis-markup",
      };
      if (includeSchema) {
        body.response_format = {
          type: "json_schema",
          json_schema: {
            name: "analysis_markup",
            strict: true,
            schema: ANALYSIS_MARKUP_SCHEMA,
          },
        };
      } else {
        body.response_format = { type: "json_object" };
      }
      if (includeTemperature) body.temperature = 0.2;
      if (isGpt5FamilyModel(model)) {
        body.max_completion_tokens = 6_000;
        if (includeReasoning) body.reasoning_effort = resolveAnalysisMarkupEffort();
      } else {
        body.max_tokens = 3_000;
      }

      let res: Response;
      let text: string;
      try {
        res = await openAiFetch("https://api.openai.com/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${input.apiKey}`,
          },
          signal: input.signal,
          body: JSON.stringify(body),
        });
        text = await res.text();
      } catch {
        if (input.signal.aborted) return null;
        await new Promise((r) => setTimeout(r, 1_200 * (attempt + 1)));
        continue;
      }

      if (res.ok) {
        try {
          const envelope = JSON.parse(text) as {
            choices?: { message?: { content?: string } }[];
            usage?: { prompt_tokens?: number; completion_tokens?: number };
          };
          return {
            text: envelope.choices?.[0]?.message?.content ?? "",
            inputTokens: Number(envelope.usage?.prompt_tokens ?? 0),
            outputTokens: Number(envelope.usage?.completion_tokens ?? 0),
          };
        } catch {
          return null;
        }
      }
      if (includeTemperature && isUnsupportedTemperatureError(text)) {
        includeTemperature = false;
        continue;
      }
      if (includeReasoning && isUnsupportedParameterError(text, "reasoning_effort")) {
        includeReasoning = false;
        continue;
      }
      if (includeSchema && isUnsupportedParameterError(text, "response_format")) {
        includeSchema = false;
        continue;
      }
      if (isModelUnavailableError(res.status, text)) break;
      if (res.status === 429 || res.status >= 500) {
        await new Promise((r) => setTimeout(r, 1_500 * (attempt + 1)));
        continue;
      }
      break;
    }
  }
  return null;
}

type RawItem = { text?: unknown; occurrence?: unknown };

function wordCount(s: string): number {
  return s.trim().split(/\s+/).filter(Boolean).length;
}

/** 모델이 따온 글자를 좌표로 바꾼다. 못 찾으면 null(그 항목은 버린다). */
function locate(sentence: string, raw: RawItem): MarkupSpan | null {
  const quote = String(raw.text ?? "").trim();
  if (!quote) return null;
  const occurrence = Math.max(1, Math.floor(Number(raw.occurrence) || 1));
  return (
    resolveMarkupSpan(sentence, quote, occurrence) ??
    // 번째 수가 틀린 경우가 잦아 첫 번째로 한 번 더 찾아 본다.
    (occurrence > 1 ? resolveMarkupSpan(sentence, quote, 1) : null)
  );
}

/**
 * 지침으로 막아도 되풀이되는 이름표 자리 실수(2026-10-22 지문 다섯 개 대조).
 *  - 동격구·동격절을 콜론 뒤 설명에 단다(콜론 뒤는 앞 문장을 풀어 쓴 말이지 명사의 동격이 아니다)
 *  - 문형 이름표(5형식 등)를 문장 전체에 단다(동사~보어 구간이어야 읽힌다)
 */
const PROPORTION = /\b(increases?|rises?|grows?|(gets?|becomes?|grows?) \w+er|more|less|older|higher|lower|deeper)\b/i;

function misplacedNote(sentence: string, label: string, span: MarkupSpan): boolean {
  if (/^동격/.test(label) && /:\s*$/.test(sentence.slice(0, span.start))) return true;
  if (/^[1-5]형식$/.test(label) && span.end - span.start >= sentence.length * 0.8) return true;
  return false;
}

/** 이미 받아들인 구간과 반쯤 걸치면 안 된다(괄호를 칠 수 없는 배치). */
function fits(span: MarkupSpan, accepted: MarkupSpan[]): boolean {
  return !accepted.some((a) => spansCross(a, span));
}

const ROLE_SET: ReadonlySet<string> = new Set(["S", "V", "O", "C", "IO", "DO", "M", "A"]);

export type MarkupDropReason =
  | "span-not-found"
  | "label-unknown"
  | "span-crossing"
  | "role-too-long"
  | "too-many"
  | "empty-text"
  | "label-misplaced"
  | "label-shape";

export type MarkupBuildReport = {
  kept: number;
  dropped: Array<{ kind: string; reason: MarkupDropReason; text: string }>;
};

/**
 * 모델이 낸 것을 검사해 쓸 수 있는 것만 남긴다. 저장·인쇄로 나가는 모든 표시가 이 함수를 지난다.
 */
export function buildVerifiedMarkup(
  sentence: string,
  raw: unknown
): { markup: AnalysisSentenceMarkup; report: MarkupBuildReport; contextNote: string } {
  const text = String(sentence ?? "").replace(/\s+/g, " ").trim();
  const report: MarkupBuildReport = { kept: 0, dropped: [] };
  const drop = (kind: string, reason: MarkupDropReason, t: unknown) => {
    report.dropped.push({ kind, reason, text: String(t ?? "").slice(0, 60) });
  };

  const empty: AnalysisSentenceMarkup = {
    text,
    roles: [],
    brackets: [],
    notes: [],
    points: [],
    callouts: [],
    translation: "",
    tags: [],
  };
  if (!text || !raw || typeof raw !== "object") return { markup: empty, report, contextNote: "" };
  const o = raw as Record<string, unknown>;

  /** 괄호·문장성분만 구간을 감싼다. 서로 반쯤 걸치면 괄호를 칠 수 없어 뒤의 것을 버린다. */
  const accepted: MarkupSpan[] = [];

  // 1) 괄호가 먼저다. 문장의 뼈대라 이것이 어긋나면 나머지가 다 어긋난다.
  const brackets: MarkupBracket[] = [];
  for (const b of Array.isArray(o.brackets) ? o.brackets : []) {
    if (brackets.length >= MAX_BRACKETS) {
      drop("bracket", "too-many", (b as RawItem)?.text);
      continue;
    }
    const row = b as RawItem & { kind?: unknown };
    const kind = String(row.kind ?? "") as MarkupBracketKind;
    if (kind !== "adverbial" && kind !== "nominal" && kind !== "inserted") {
      drop("bracket", "label-unknown", row.text);
      continue;
    }
    const span = locate(text, row);
    if (!span) {
      drop("bracket", "span-not-found", row.text);
      continue;
    }
    if (!fits(span, accepted)) {
      drop("bracket", "span-crossing", row.text);
      continue;
    }
    accepted.push(span);
    brackets.push({ span, kind });
  }

  // 2) 문장성분.
  const roles: MarkupRoleMark[] = [];
  for (const r of Array.isArray(o.roles) ? o.roles : []) {
    if (roles.length >= MAX_ROLES) {
      drop("role", "too-many", (r as RawItem)?.text);
      continue;
    }
    const row = r as RawItem & { role?: unknown; level?: unknown };
    const code = String(row.role ?? "").toUpperCase();
    if (!ROLE_SET.has(code)) {
      drop("role", "label-unknown", row.text);
      continue;
    }
    const quote = String(row.text ?? "").trim();
    if (wordCount(quote) > MAX_ROLE_WORDS || quote.length > MAX_ROLE_CHARS) {
      drop("role", "role-too-long", quote);
      continue;
    }
    const span = locate(text, row);
    if (!span) {
      drop("role", "span-not-found", row.text);
      continue;
    }
    if (roles.some((x) => x.span.start === span.start && x.span.end === span.end)) {
      continue;
    }
    if (!fits(span, accepted)) {
      drop("role", "span-crossing", row.text);
      continue;
    }
    accepted.push(span);
    const level = Math.min(2, Math.max(0, Math.floor(Number(row.level) || 0)));
    roles.push({
      span,
      role: code as MarkupRoleCode,
      level: level as MarkupRoleLevel,
    });
  }

  // 3) 번호 설명 자리. 설명이 실제 내용인 것만.
  const points: MarkupNumberedPoint[] = [];
  for (const p of Array.isArray(o.points) ? o.points : []) {
    if (points.length >= MAX_POINTS) {
      drop("point", "too-many", (p as RawItem)?.text);
      continue;
    }
    const row = p as RawItem & {
      label?: unknown;
      star?: unknown;
      explanation?: unknown;
      rewrite?: unknown;
    };
    const label = canonicalMarkupLabel(row.label);
    if (!label) {
      drop("point", "label-unknown", row.label);
      continue;
    }
    const explanation = String(row.explanation ?? "").replace(/\s+/g, " ").trim();
    if (explanation.length < 15) {
      drop("point", "empty-text", row.text);
      continue;
    }
    const span = locate(text, row);
    if (!span) {
      drop("point", "span-not-found", row.text);
      continue;
    }
    if (!labelFitsSpan(label, text.slice(span.start, span.end), text.slice(Math.max(0, span.start - 24), span.start))) {
      drop("point", "label-shape", `${label}: ${text.slice(span.start, span.end)}`);
      continue;
    }
    // 번호는 구간을 감싸지 않고 시작 자리에만 찍으므로 다른 구간과 걸쳐도 된다.
    const rewrite = String(row.rewrite ?? "").replace(/\s+/g, " ").trim();
    points.push({
      index: 0,
      span,
      label,
      star: row.star === true,
      explanation,
      rewrite: rewrite || undefined,
    });
  }
  points.sort((a, b) => a.span.start - b.span.start);
  points.forEach((p, i) => {
    p.index = i + 1;
  });
  // 별표는 한 문장에 하나만 남긴다.
  let starSeen = false;
  for (const p of points) {
    if (p.star && !starSeen) starSeen = true;
    else p.star = false;
  }

  // 4) 구간 위 이름표. 같은 자리에 번호 설명이 이미 있으면 겹쳐 찍지 않는다.
  const notes: MarkupSpanNote[] = [];
  for (const n of Array.isArray(o.notes) ? o.notes : []) {
    if (notes.length >= MAX_NOTES) {
      drop("note", "too-many", (n as RawItem)?.text);
      continue;
    }
    const row = n as RawItem & { label?: unknown; gloss?: unknown };
    let label = canonicalMarkupLabel(row.label);
    if (!label) {
      drop("note", "label-unknown", row.label);
      continue;
    }
    const span = locate(text, row);
    if (!span) {
      drop("note", "span-not-found", row.text);
      continue;
    }
    // as + 비교·변화(as the water gets warmer)는 「~함에 따라」 — 비례 부사절(규칙서)
    if (label === "시간 부사절" && /^as\s/i.test(text.slice(span.start, span.end)) && PROPORTION.test(text.slice(span.start, span.end))) {
      label = "비례 부사절";
    }
    if (misplacedNote(text, label, span)) {
      drop("note", "label-misplaced", label);
      continue;
    }
    if (!labelFitsSpan(label, text.slice(span.start, span.end), text.slice(Math.max(0, span.start - 24), span.start))) {
      drop("note", "label-shape", `${label}: ${text.slice(span.start, span.end)}`);
      continue;
    }
    if (
      points.some(
        (p) => p.span.start === span.start && p.span.end === span.end && p.label === label
      )
    ) {
      continue;
    }
    const gloss = String(row.gloss ?? "").replace(/\s+/g, " ").trim();
    notes.push({ span, label, gloss: gloss || undefined });
  }

  // 5) 점선 상자.
  const callouts: MarkupCallout[] = [];
  for (const c of Array.isArray(o.callouts) ? o.callouts : []) {
    if (callouts.length >= MAX_CALLOUTS) {
      drop("callout", "too-many", (c as RawItem)?.text);
      continue;
    }
    const row = c as RawItem & { title?: unknown; body?: unknown; tone?: unknown };
    const title = String(row.title ?? "").replace(/\s+/g, " ").trim();
    const body = String(row.body ?? "").replace(/\s+/g, " ").trim();
    if (!title || body.length < 8) {
      drop("callout", "empty-text", row.text);
      continue;
    }
    const span = locate(text, row);
    if (!span) {
      drop("callout", "span-not-found", row.text);
      continue;
    }
    callouts.push({ span, title, body, tone: row.tone === "blue" ? "blue" : "red" });
  }

  const tags: MarkupSentenceTag[] = [];
  for (const t of Array.isArray(o.tags) ? o.tags : []) {
    const tag = String(t ?? "").trim();
    if ((MARKUP_SENTENCE_TAGS as readonly string[]).includes(tag)) {
      if (!tags.includes(tag as MarkupSentenceTag) && tags.length < 2) {
        tags.push(tag as MarkupSentenceTag);
      }
    }
  }

  /*
   * 꼬리표가 가리키는 자리. 빈칸 추론·함축 의미·어휘 추론·어법 빈출은 문장의 한 부분을 두고
   * 붙이는 말이라, 어디를 말하는지 찍어 줘야 한다(선생님 지적: "어디가 그런건지도 써줘야지").
   * 자리를 못 찾은 꼬리표는 붙이지 않는다 — 가리키는 곳 없는 꼬리표는 없느니만 못하다.
   */
  const tagSpans: MarkupTagSpan[] = [];
  for (const t of Array.isArray(o.tagSpans) ? o.tagSpans : []) {
    const row = t as RawItem & { tag?: unknown };
    const tag = String(row.tag ?? "").trim();
    if (!(SPAN_TAGS as readonly string[]).includes(tag)) continue;
    if (!tags.includes(tag as MarkupSentenceTag)) continue;
    if (tagSpans.some((x) => x.tag === tag)) continue;
    const span = locate(text, row);
    if (!span) {
      drop("tagSpan", "span-not-found", row.text);
      continue;
    }
    const paraphrase = String((row as { paraphrase?: unknown }).paraphrase ?? "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 160);
    // 함축 의미는 뜻풀이가 없으면 표시할 값이 없다
    if (tag === "함축 의미" && paraphrase.length < 8) {
      drop("tagSpan", "empty-text", row.text);
      continue;
    }
    tagSpans.push({ tag: tag as MarkupSentenceTag, span, paraphrase: paraphrase || undefined });
  }
  // 자리를 못 받은 부분 꼬리표는 뗀다
  const keptTags = tags.filter(
    (t) => !(SPAN_TAGS as readonly string[]).includes(t) || tagSpans.some((x) => x.tag === t)
  );

  const translation = String(o.translation ?? "").replace(/\s+/g, " ").trim();

  report.kept =
    brackets.length + roles.length + points.length + notes.length + callouts.length;

  // 예전 분석서에 있던 추가 설명(부연설명). 문장에 실어 보낸다.
  const contextNote = String(o.contextNote ?? "").replace(/\s+/g, " ").trim().slice(0, 220);

  return {
    markup: {
      text,
      roles: raiseRoleLevels(text, normalizeMarkupRoles(text, roles, brackets), brackets, notes),
      brackets,
      notes,
      points,
      callouts,
      translation,
      tags: keptTags,
      tagSpans,
      chunks: verifiedChunks(text, o.chunks),
    },
    report,
    contextNote,
  };
}

function parseJsonSafe(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    const s = text.indexOf("{");
    const e = text.lastIndexOf("}");
    if (s >= 0 && e > s) {
      try {
        return JSON.parse(text.slice(s, e + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

/** 문장 하나의 표시 분석. 실패하면 null(그 문장은 표시 없이 나간다). */
export async function generateSentenceMarkup(input: {
  apiKey: string;
  passage: string;
  sentence: string;
  sentenceNumber: number;
  totalSentences: number;
  koreanHint?: string | null;
  signal: AbortSignal;
  usage?: MarkupUsage;
}): Promise<{
  markup: AnalysisSentenceMarkup;
  report: MarkupBuildReport;
  contextNote: string;
} | null> {
  const called = await callMarkup({
    apiKey: input.apiKey,
    user: buildAnalysisMarkupUserPrompt({
      passage: input.passage,
      sentence: input.sentence,
      sentenceNumber: input.sentenceNumber,
      totalSentences: input.totalSentences,
      koreanHint: input.koreanHint,
    }),
    signal: input.signal,
  });
  if (!called) return null;
  if (input.usage) {
    input.usage.calls += 1;
    input.usage.inputTokens += called.inputTokens;
    input.usage.outputTokens += called.outputTokens;
  }
  const raw = parseJsonSafe(called.text);
  if (!raw) return null;
  const built = buildVerifiedMarkup(input.sentence, raw);
  // 해석이 '~합니다/~해요'로 나왔고 선생님 해석이 평서형이면 선생님 해석을 쓴다
  const hint = String(input.koreanHint ?? "").replace(/\s+/g, " ").trim();
  if (/(습니다|세요|해요|예요|에요)[.!?]?$/.test(built.markup.translation) && hint && /다[.!?]?$/.test(hint)) {
    built.markup.translation = hint;
  }
  return built;
}
