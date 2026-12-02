import { generateAnalysisTopic } from "@/lib/lesson-materials/analysis-topic";
import {
  isGpt5FamilyModel,
  isModelUnavailableError,
  isUnsupportedParameterError,
  isUnsupportedTemperatureError,
  studentRecordModelSupportsTemperature,
} from "@/lib/student-records/model";
import {
  ANALYSIS_REPORT_SYSTEM_PROMPT,
  buildAnalysisReportUserPrompt,
} from "@/lib/lesson-materials/analysis-report-grammar-prompt";
import {
  formatCheonilmunClassification,
  resolveCheonilmunUnit,
  type CheonilmunClassification,
} from "@/lib/lesson-materials/cheonilmun-basic-taxonomy";
import {
  hasAnyMarkup,
  isHeadingLine,
  type AnalysisSentenceMarkup,
} from "@/lib/lesson-materials/analysis-markup";
import {
  emptyMarkupUsage,
  generateSentenceMarkup,
  primeAnalysisMarkupCache,
  type MarkupUsage,
} from "@/lib/lesson-materials/generate-analysis-markup";
import { verifyAnalysisMarkups } from "@/lib/lesson-materials/analysis-markup-verify";
import { runWithConcurrency } from "@/lib/run-with-concurrency";
import { openAiFetch } from "@/lib/ai-usage/openai-fetch";

export type AnalysisChunkRole =
  | "s"
  | "v"
  | "o"
  | "c"
  | "M"
  | "a"
  | "io"
  | "do"
  | "other";

export type AnalysisEnChunk = {
  text: string;
  role: AnalysisChunkRole;
};

export type AnalysisGrammarPoint = {
  /** Accurate grammar term (Cheonilmun-preferred) */
  title: string;
  /** Structure analysis (or legacy combined text) */
  detail: string;
  /** Target expression from the original sentence */
  example?: string;
  category?: string;
  sentenceStructure?: string;
  senseGroups?: string;
  sentencePattern?: string;
  innerStructure?: string;
  bookTerms?: string[];
  primaryClassification?: CheonilmunClassification;
  relatedUnits?: CheonilmunClassification[];
  decisionRule?: string;
  classificationLabel?: string;
  /** @deprecated kept for older saved reports */
  priority?: string;
  restoredStructure?: string;
  wrongForms?: string[];
  wrongReasons?: string[];
  translationConnection?: string;
  studentSummary?: string;
  teacherExplanation?: string;
  /** 이 문장에서 이 문법이 어떻게 쓰였는지 짧은 설명(학생용, 1~2문장) */
  explanation?: string;
};

export type AnalysisImportantConstruction = {
  itemId?: string;
  originalSentence: string;
  targetConstruction: string;
  structure: string;
  restoredElements?: string;
  translation?: string;
  readingTip?: string;
};

export type AnalysisSentence = {
  itemId: string;
  enChunks: AnalysisEnChunk[];
  koChunks: string[];
  /** @deprecated prefer contextNote; kept for older saved reports */
  easyUnderstanding?: string;
  /** Passage-role / meaning note (not translation, not grammar) */
  contextNote?: string;
  discourseRole?: string;
  connectionType?: string;
  grammarPoints: AnalysisGrammarPoint[];
  /**
   * 내신 분석지 방식 문장 표시(성분·괄호·이름표·번호 설명·해석·꼬리표).
   * 검증을 통과한 것만 들어 있고, 못 만든 문장은 비어 있다.
   */
  markup?: AnalysisSentenceMarkup;
  /** 선생님이 분석지에서 직접 고친 문장. 지문 전체 다시 만들기에서도 그대로 둔다. */
  teacherEdited?: boolean;
  /** 처음 고치기 전의 표시(「원래대로」로 되돌릴 때 쓴다) */
  originalMarkup?: AnalysisSentenceMarkup;
};

/**
 * 저장된 분석서를 그대로 쓸 수 있는지 가르는 형식 버전. 출력 항목이 바뀌면(예: 문법 설명
 * explanation 추가) 올려서, 옛 형식 분석서는 제작 때 한 번 새로 만들게 한다.
 */
export const ANALYSIS_REPORT_FORMAT_VERSION = "ar-3-markup";

export type AnalysisReportData = {
  /** 만들 때의 영어 원문 해시. 원문이 그대로면 제작을 눌러도 다시 만들지 않는다. */
  sourceHash?: string;
  formatVersion?: string;
  headerLabel: string;
  sentences: AnalysisSentence[];
  analysisSummary?: string;
  importantConstructions?: AnalysisImportantConstruction[];
  noPointMessage?: string;
  /** 머리에 싣는 영어 제목·주제문(선생님 요청). 예전 분석서에는 없다. */
  titleEn?: string;
  topicEn?: string;
  topicKo?: string;
  updatedAt?: string;
};

type InputLine = {
  id: string;
  english: string;
  korean?: string | null;
};

function parseJsonSafe<T>(text: string): T | null {
  try {
    return JSON.parse(text) as T;
  } catch {
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(text.slice(start, end + 1)) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}

function normRole(raw: unknown): AnalysisChunkRole {
  const r = String(raw ?? "")
    .trim()
    .toLowerCase();
  if (r === "s" || r === "subject") return "s";
  if (r === "v" || r === "verb") return "v";
  if (r === "o" || r === "object") return "o";
  if (r === "c" || r === "complement") return "c";
  if (r === "m" || r === "modifier" || r === "mod") return "M";
  if (r === "a" || r === "adverbial") return "a";
  if (r === "io" || r === "indirect") return "io";
  if (r === "do" || r === "direct") return "do";
  return "other";
}

function stripPriorityLabel(text: string): string {
  return text
    .replace(/^(최우선|핵심|중요\s*구문)\s*[·•\-–—:]\s*/u, "")
    .trim();
}

function toStringList(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.map((x) => String(x ?? "").trim()).filter(Boolean);
}

function mapClassification(raw: unknown): CheonilmunClassification | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const unitNumber = o.unitNumber;
  const unitTitle = String(o.unitTitle ?? "").trim();
  const resolved = resolveCheonilmunUnit(unitNumber, unitTitle);
  if (resolved) return resolved;
  if (unitTitle.includes("목차 외") || unitNumber == null) {
    return {
      partNumber: 0,
      partTitle: "",
      chapterNumber: 0,
      chapterTitle: "",
      unitNumber: null,
      unitTitle: unitTitle || "목차 외 보충",
      isOffCatalog: true,
    };
  }
  return null;
}

function mapRawGrammarPoint(raw: {
  priority?: unknown;
  category?: unknown;
  originalSentence?: unknown;
  targetExpression?: unknown;
  sentenceStructure?: unknown;
  outerStructure?: unknown;
  senseGroups?: unknown;
  sentencePattern?: unknown;
  innerStructure?: unknown;
  restoredStructure?: unknown;
  decisionRule?: unknown;
  correctReason?: unknown;
  contextualExplanation?: unknown;
  wrongForms?: unknown;
  wrongReasons?: unknown;
  translationConnection?: unknown;
  studentSummary?: unknown;
  teacherExplanation?: unknown;
  title?: unknown;
  detail?: unknown;
  example?: unknown;
  bookTerms?: unknown;
  primaryClassification?: unknown;
  relatedUnits?: unknown;
  explanation?: unknown;
}): AnalysisGrammarPoint | null {
  const category = stripPriorityLabel(String(raw.category ?? "").trim());
  const targetExpression = String(
    raw.targetExpression ?? raw.example ?? ""
  ).trim();
  const primaryClassification = mapClassification(raw.primaryClassification);
  const relatedUnits = Array.isArray(raw.relatedUnits)
    ? raw.relatedUnits
        .map((u) => mapClassification(u))
        .filter((u): u is CheonilmunClassification => !!u)
        .slice(0, 3)
    : [];

  const title =
    stripPriorityLabel(String(raw.title ?? "").trim()) ||
    category ||
    targetExpression ||
    "어법";

  const sentenceStructureRaw = String(
    raw.sentenceStructure ?? raw.outerStructure ?? ""
  ).trim();
  const sentenceStructure = compactStructureLine(sentenceStructureRaw);
  const decisionRule = String(
    raw.decisionRule ?? raw.correctReason ?? raw.contextualExplanation ?? ""
  ).trim();
  const bookTerms = toStringList(raw.bookTerms);

  // Prefer the short one-line structure only (no 문형/의미단위/내부/판단 dump)
  const detail =
    sentenceStructure ||
    compactStructureLine(String(raw.detail ?? "").trim()) ||
    "";

  if (!title && !detail && !targetExpression) {
    return null;
  }

  const classificationLabel = primaryClassification
    ? formatCheonilmunClassification(primaryClassification)
    : undefined;

  return {
    title,
    detail,
    example: targetExpression || undefined,
    category: category || undefined,
    sentenceStructure: detail || undefined,
    senseGroups: undefined,
    sentencePattern: String(raw.sentencePattern ?? "").trim() || undefined,
    innerStructure: undefined,
    bookTerms: bookTerms.length ? bookTerms : undefined,
    primaryClassification: primaryClassification || undefined,
    relatedUnits: relatedUnits.length ? relatedUnits : undefined,
    decisionRule: decisionRule || undefined,
    classificationLabel,
    explanation: String(raw.explanation ?? "").trim() || undefined,
  };
}

function compactStructureLine(raw: string): string {
  let s = raw.trim();
  if (!s) return "";
  // Drop verbose labeled sections often concatenated with " · "
  s = s
    .replace(/(?:^|\s*·\s*)문형\s+[A-Z/]+/giu, " · ")
    .replace(/(?:^|\s*·\s*)의미\s*단위\s*:[^·]*/giu, " · ")
    .replace(/(?:^|\s*·\s*)내부\s*:[^·]*/giu, " · ")
    .replace(/(?:^|\s*·\s*)판단\s*:[^·]*(?:·|$)/giu, " · ")
    .replace(/(?:^|\s*·\s*)복원\s*:[^·]*/giu, " · ");
  s = s
    .replace(/^\s*·\s*/u, "")
    .replace(/\s*·\s*$/u, "")
    .replace(/\s*·\s*·\s*/gu, " · ")
    .trim();
  // Prefer the clause starting with 주절: if present amid leftover noise
  const ju = s.match(/주절\s*:[^\n]+/u);
  if (ju && s.length > 180) return ju[0].trim();
  if (s.length > 220) {
    const cut = s.slice(0, 220);
    const last = Math.max(cut.lastIndexOf(" + "), cut.lastIndexOf(" · "));
    return (last > 80 ? cut.slice(0, last) : cut).trim() + "…";
  }
  return s;
}

type RawAnalysisSentence = {
  itemId?: string;
  enChunks?: Array<{ text?: string; role?: string }>;
  koChunks?: unknown;
  easyUnderstanding?: string;
  contextNote?: string;
  discourseRole?: string;
  connectionType?: string;
  grammarPoints?: Array<{
    title?: string;
    detail?: string;
    example?: string;
    category?: string;
    sentenceStructure?: string;
  }>;
};

type RawSentenceNote = {
  sentenceId?: string;
  sentenceNumber?: number;
  discourseRole?: string;
  connectionType?: string;
  contextNote?: string;
};

type RawAnalysisResponse = {
  sentences?: RawAnalysisSentence[];
  sentenceNotes?: RawSentenceNote[];
  hasKeyGrammarPoints?: boolean;
  analysisSummary?: string;
  grammarPoints?: Array<{
    priority?: string;
    category?: string;
    itemId?: string;
    sentenceNumber?: number;
    originalSentence?: string;
    targetExpression?: string;
    sentenceStructure?: string;
    outerStructure?: string;
    senseGroups?: string;
    sentencePattern?: string;
    innerStructure?: string;
    restoredStructure?: string;
    decisionRule?: string;
    correctReason?: string;
    contextualExplanation?: string;
    bookTerms?: unknown;
    primaryClassification?: unknown;
    relatedUnits?: unknown;
    wrongForms?: unknown;
    wrongReasons?: unknown;
    translationConnection?: string;
    studentSummary?: string;
    teacherExplanation?: string;
    explanation?: string;
    title?: string;
    detail?: string;
    example?: string;
  }>;
  importantConstructions?: Array<{
    itemId?: string;
    originalSentence?: string;
    targetConstruction?: string;
    structure?: string;
    restoredElements?: string;
    translation?: string;
    readingTip?: string;
  }>;
  noPointMessage?: string;
};

/** Whole-report deadline; the route allows 300s and still has to save. */
const REPORT_DEADLINE_MS = 240_000;
/** Each call is tried at most this many times. */
const CALL_ATTEMPTS = 2;

class ReportDeadlineError extends Error {}

type ReasoningEffort = "low" | "medium";
/**
 * 어법 포인트 선정 호출은 low로도 같은 것을 고르고 분류했다(medium 24~56초 → low 15~18초).
 * 문장별 표시 분석은 generate-analysis-markup.ts가 따로 부른다.
 */
const GRAMMAR_EFFORT: ReasoningEffort = "low";
/**
 * See requestHedged. Normal calls finish in 11-19s (grammar at low 15-18s).
 * OpenAI bills the aborted loser in full (non-streaming), so the hedge only
 * fires for calls that are really stuck: at 30s it doubled the cost of every
 * merely slow call. At 90s a duplicate (~20s) still lands well before
 * REPORT_DEADLINE_MS (240s).
 */
const HEDGE_AFTER_MS = 90_000;

/** 이긴 쪽이 나온 뒤 지는 쪽을 얼마나 더 두고 볼지. 사용량만 받아 적으려고 둔다. */
const HEDGE_DRAIN_MS = 30_000;

/**
 * 문장 표시 분석을 한 지문 안에서 동시에 부르는 수. 보통 지문(7~12문장)이 한 번에 나가도록 연다.
 * 6이면 12문장 지문이 두 번에 나뉘어 기다리는 시간이 곱절이 됐다(선생님 지적: 너무 오래 걸린다).
 */
const MARKUP_CONCURRENCY = 12;

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new ReportDeadlineError("aborted"));
      return;
    }
    const t = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(t);
      reject(new ReportDeadlineError("aborted"));
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

function isTransientStatus(status: number): boolean {
  return status === 408 || status === 409 || status === 429 || status >= 500;
}

function retryDelayMs(res: Response, attempt: number): number {
  const header = Number(res.headers.get("retry-after"));
  if (Number.isFinite(header) && header > 0) {
    return Math.min(20_000, header * 1000);
  }
  return Math.min(20_000, 1500 * 2 ** attempt + Math.floor(Math.random() * 500));
}

/**
 * One chat-completions call with the same model / parameter fallbacks as
 * before (temperature, reasoning_effort, response_format, unavailable model),
 * plus a couple of waits on rate-limit / server errors before falling through.
 * Returns the message content.
 */
async function requestAnalysisContent(
  apiKey: string,
  userContent: string,
  signal: AbortSignal,
  effort: ReasoningEffort
): Promise<string> {
  /*
   * 지문분석서 모델 (2026-10-01 나란히 재 봄, 지문 6개·문장 22개).
   *   gpt-5.5       11/12 성함 · 문장당 66.0원
   *   gpt-5.6-sol   20/22 성함 · 문장당 62.3원  ← 같은 품질에 더 쌈
   *   gpt-5.6-terra 16/22 성함 · 문장당 31.6원  ← 반값이지만 성분 이름표가 27% 무너진다
   * 되살리기는 sol이 안 되면 5.5로 간다.
   */
  const configured = process.env.OPENAI_MODEL_ANALYSIS_REPORT?.trim();
  const candidates = configured ? [configured, "gpt-5.5"] : ["gpt-5.6-sol", "gpt-5.5"];

  let bodyText = "";
  let lastErr = "";
  let ok = false;

  for (const model of candidates) {
    let includeTemperature = studentRecordModelSupportsTemperature(model);
    let includeReasoningEffort = isGpt5FamilyModel(model);
    let includeJsonMode = true;
    let transientRetries = 0;

    for (let attempt = 0; attempt < 6; attempt++) {
      const body: Record<string, unknown> = {
        model,
        messages: [
          { role: "system", content: ANALYSIS_REPORT_SYSTEM_PROMPT },
          { role: "user", content: userContent },
        ],
      };
      // 분석서 호출끼리 같은 서버로 가게 해 긴 공통 지시문이 프롬프트 캐시에 걸리게 한다.
      body.prompt_cache_key = "analysis-report";
      if (includeJsonMode) {
        body.response_format = { type: "json_object" };
      }
      if (includeTemperature) {
        body.temperature = 0.25;
      } else {
        delete body.temperature;
      }
      if (isGpt5FamilyModel(model)) {
        body.max_completion_tokens = 16_384;
        if (includeReasoningEffort) body.reasoning_effort = effort;
        else delete body.reasoning_effort;
      } else {
        body.max_tokens = 8192;
      }

      let res: Response;
      try {
        res = await openAiFetch("https://api.openai.com/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
          signal,
          body: JSON.stringify(body),
        });
        bodyText = await res.text();
      } catch (e) {
        if (signal.aborted) throw new ReportDeadlineError("aborted");
        // Dropped connection: wait briefly and try the same model again.
        lastErr = e instanceof Error ? e.message : String(e);
        if (transientRetries < 2) {
          transientRetries++;
          await sleep(1500 * transientRetries, signal);
          continue;
        }
        break;
      }
      if (res.ok) {
        ok = true;
        break;
      }
      if (includeTemperature && isUnsupportedTemperatureError(bodyText)) {
        includeTemperature = false;
        continue;
      }
      if (
        includeReasoningEffort &&
        isUnsupportedParameterError(bodyText, "reasoning_effort")
      ) {
        includeReasoningEffort = false;
        continue;
      }
      if (
        includeJsonMode &&
        isUnsupportedParameterError(bodyText, "response_format")
      ) {
        includeJsonMode = false;
        continue;
      }
      if (isModelUnavailableError(res.status, bodyText)) {
        lastErr = bodyText.slice(0, 200);
        break;
      }
      lastErr = bodyText.slice(0, 200);
      if (isTransientStatus(res.status) && transientRetries < 2) {
        await sleep(retryDelayMs(res, transientRetries), signal);
        transientRetries++;
        continue;
      }
      break;
    }
    if (ok) break;
  }

  if (!ok) {
    throw new Error(
      `분석서 생성 실패${lastErr ? `: ${lastErr}` : ""}`.slice(0, 180)
    );
  }

  const envelope = parseJsonSafe<{
    choices?: { message?: { content?: string } }[];
  }>(bodyText);
  return envelope?.choices?.[0]?.message?.content ?? bodyText;
}

/**
 * Grammar points stay a single passage-wide call so selection (count, one
 * representative per principle) is judged over the whole passage. Its output
 * is kept short: PART/CHAPTER are rebuilt from the UNIT number by
 * mapClassification, and itemId replaces the copied original sentence.
 */
function buildGrammarScopePrompt(baseUserContent: string): string {
  return `${baseUserContent}

<output_scope>
이번 응답은 지문 전체의 grammarPoints 선정·분석만 담당한다. 문장별 enChunks·koChunks·contextNote는 따로 작성되므로 쓰지 않는다.
- "sentences"는 []로 둔다.
- grammarPoints는 지문 전체를 기준으로 선별한다(권장 3∼6개, 최대 8개, 문장당 독립 포인트 최대 2개, 동일 원리 반복 시 대표만). 각 항목에 itemId·sentenceNumber를 넣고 originalSentence는 생략한다.
- 각 항목에 explanation(학생이 바로 이해할 한국어 1∼2문장 설명, ～한다체)을 반드시 쓴다.
- primaryClassification·relatedUnits의 각 분류는 {"unitNumber", "unitTitle"}만 쓴다. PART·CHAPTER는 UNIT 번호로 채워진다. 목차 외 보충이면 unitNumber는 null.
- 강조할 어법이 없으면 grammarPoints는 [], hasKeyGrammarPoints는 false로 두고 noPointMessage를 쓴다.
- JSON은 들여쓰기·줄바꿈 없이 한 줄로 출력한다.
</output_scope>`;
}

/**
 * requestAnalysisContent with a hedge: when the answer has not come back after
 * HEDGE_AFTER_MS, the same request is sent once more and whichever answers
 * first wins (the other is aborted). Now and then one call takes several
 * times longer than its siblings and the whole report waits on it.
 */
function requestHedged(
  apiKey: string,
  userContent: string,
  signal: AbortSignal,
  effort: ReasoningEffort
): Promise<string> {
  return new Promise((resolve, reject) => {
    const children: AbortController[] = [];
    let settled = false;
    let failures = 0;
    const abortChildren = () => {
      for (const c of children) c.abort();
    };
    signal.addEventListener("abort", abortChildren, { once: true });
    const finish = () => {
      settled = true;
      clearTimeout(hedgeTimer);
      signal.removeEventListener("abort", abortChildren);
    };
    const launch = () => {
      const child = new AbortController();
      children.push(child);
      requestAnalysisContent(apiKey, userContent, child.signal, effort).then(
        (content) => {
          if (settled) return;
          finish();
          /*
           * 선생님 물음(2026-10-01): 새는 곳은 없는가. 여기가 한 자리였다.
           * 지는 쪽을 끊어도 OpenAI는 만든 값을 다 받는데, 끊으면 응답이 오지 않아
           * 우리 기록에는 한 줄도 안 남았다. 값은 나갔고 원가에는 없는 꼴이다.
           * 끊지 않고 두어 사용량만 받아 적고 내용은 버린다. 답은 이미 냈으므로
           * 선생님이 기다리는 시간은 그대로다.
           */
          const losers = children.filter((c) => c !== child);
          if (losers.length > 0) {
            const drain = setTimeout(() => {
              for (const c of losers) c.abort();
            }, HEDGE_DRAIN_MS);
            (drain as unknown as { unref?: () => void }).unref?.();
          }
          resolve(content);
        },
        (e) => {
          if (settled) return;
          failures++;
          // The other request is still running: wait for it.
          if (failures < children.length) return;
          finish();
          reject(signal.aborted ? new ReportDeadlineError("aborted") : e);
        }
      );
    };
    const hedgeTimer = setTimeout(() => {
      if (!settled && failures === 0 && children.length === 1) launch();
    }, HEDGE_AFTER_MS);
    launch();
  });
}

/**
 * Runs one call, parses it and checks it with `score` (0 = unusable).
 * Retries once when the answer is unusable or incomplete, keeping the better
 * of the two; throws only when nothing usable came back.
 */
async function runScopedCall(
  apiKey: string,
  userContent: string,
  signal: AbortSignal,
  effort: ReasoningEffort,
  score: (parsed: RawAnalysisResponse) => { value: number; complete: boolean }
): Promise<RawAnalysisResponse> {
  let best: { parsed: RawAnalysisResponse; value: number } | null = null;
  let lastError: unknown = null;
  for (let attempt = 0; attempt < CALL_ATTEMPTS; attempt++) {
    let content: string;
    try {
      content = await requestHedged(apiKey, userContent, signal, effort);
    } catch (e) {
      if (e instanceof ReportDeadlineError || signal.aborted) throw e;
      lastError = e;
      continue;
    }
    const parsed = parseJsonSafe<RawAnalysisResponse>(content);
    if (!parsed || typeof parsed !== "object") continue;
    const s = score(parsed);
    if (s.value > 0 && (!best || s.value > best.value)) {
      best = { parsed, value: s.value };
    }
    if (s.value > 0 && s.complete) break;
  }
  if (best) return best.parsed;
  if (lastError instanceof Error) throw lastError;
  throw new Error("분석서 생성 실패: 응답을 읽지 못했습니다.");
}

/**
 * 별표는 지문에서 정말 중요한 몇 자리에만 남긴다. 문장마다 하나씩 붙이면(문장별로 만들다 보니
 * 그렇게 된다) 분석지가 온통 별표가 되어 강조가 사라진다. 설명이 많은 문장을 먼저 남긴다.
 */
/**
 * 한 지문에 함축 의미 꼬리표는 많아야 하나만 남긴다.
 * 실제 시험도 지문 하나에 한 문항이고, 여기저기 붙으면 진짜 함축적인 자리가 묻힌다
 * (선생님 지적: "함축의미추론이 좀 나올 만한 문장을 만들어야지 이상한 걸 만들면 어떻게").
 * 남길 것은 뜻풀이(paraphrase)를 가장 충실히 적은 것으로 고른다.
 */
export function capImplyTags(
  markups: Array<AnalysisSentenceMarkup | null>
): Array<AnalysisSentenceMarkup | null> {
  const withImply = markups
    .map((m, i) => ({ i, m, span: m?.tagSpans?.find((t) => t.tag === "함축 의미") }))
    .filter((x) => x.span);
  if (withImply.length <= 1) return markups;
  const keepIndex = [...withImply].sort(
    (a, b) => (b.span!.paraphrase ?? "").length - (a.span!.paraphrase ?? "").length
  )[0]!.i;
  return markups.map((m, i) => {
    if (!m || i === keepIndex) return m;
    if (!m.tagSpans?.some((t) => t.tag === "함축 의미")) return m;
    return {
      ...m,
      tags: m.tags.filter((t) => t !== "함축 의미"),
      tagSpans: m.tagSpans.filter((t) => t.tag !== "함축 의미"),
    };
  });
}

export function capMarkupStars(
  markups: Array<AnalysisSentenceMarkup | null>
): Array<AnalysisSentenceMarkup | null> {
  const starred = markups
    .map((m, i) => ({ i, m }))
    .filter(({ m }) => m?.points.some((p) => p.star));
  const limit = Math.max(1, Math.ceil(markups.length / 3));
  if (starred.length <= limit) return markups;
  const keep = new Set(
    [...starred]
      .sort((a, b) => (b.m!.points.length - a.m!.points.length) || (a.i - b.i))
      .slice(0, limit)
      .map(({ i }) => i)
  );
  return markups.map((m, i) => {
    if (!m || keep.has(i) || !m.points.some((p) => p.star)) return m;
    return { ...m, points: m.points.map((p) => ({ ...p, star: false })) };
  });
}

export async function generateAnalysisReport(input: {
  lines: InputLine[];
  title?: string;
  headerLabel?: string;
}): Promise<AnalysisReportData> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) throw new Error("OPENAI_API_KEY가 설정되어 있지 않습니다.");

  const lines = input.lines.filter((l) => l.english.trim());
  if (lines.length === 0) {
    return {
      headerLabel: input.headerLabel?.trim() || "26년도 1학기 중간고사 대비",
      sentences: [],
      updatedAt: new Date().toISOString(),
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REPORT_DEADLINE_MS);

  try {
    // 두 갈래를 함께 부른다. 하나는 지문 전체를 보고 어법 포인트를 고르는 호출(워크북 어법
    // 설계도가 이 결과를 쓴다), 다른 하나는 문장마다 하나씩 도는 표시 분석이다. 표시 분석이
    // 인쇄에 나가는 본문이고, 어법 포인트는 데이터로만 남는다.
    const baseUserContent = buildAnalysisReportUserPrompt({
      title: input.title,
      lines,
    });

    // 머리에 싣는 영어 제목·주제문. 다른 호출과 함께 띄우고, 실패해도 분석지는 그대로 만든다.
    const topicTask = generateAnalysisTopic({
      apiKey,
      passage: lines.map((l) => l.english.trim()).join(" "),
      signal: controller.signal,
    }).catch(() => null);

    const grammarTask = runScopedCall(
      apiKey,
      buildGrammarScopePrompt(baseUserContent),
      controller.signal,
      GRAMMAR_EFFORT,
      (p) => {
        const said =
          Array.isArray(p.grammarPoints) ||
          !!String(p.noPointMessage ?? "").trim() ||
          p.hasKeyGrammarPoints === false;
        return { value: said ? 1 : 0, complete: said };
      }
    );

    // 문장 표시 분석: 문장마다 호출 하나(정확도가 걸린 자리). 지문 전체를 문맥으로 주되
    // 분석·표시·해석은 그 문장 하나에 대해서만 한다. 실패한 문장은 표시 없이 나간다.
    const passageText = lines.map((l) => l.english.trim()).join(" ");
    const markupUsage: MarkupUsage = emptyMarkupUsage();
    /** 문장별 부연 설명. 표시 분석 호출이 같이 받아 온다(예전 분석서의 추가 설명 자리). */
    const markupNotes: string[] = [];
    // 12개를 한꺼번에 띄우기 전에 공통 지시문을 한 번 데운다(primeAnalysisMarkupCache 설명).
    const markupTask = primeAnalysisMarkupCache({ apiKey, signal: controller.signal }).then(() => runWithConcurrency(
      lines,
      MARKUP_CONCURRENCY,
      async (line, i) => {
        // 영어가 없는 줄(「이미지 속 텍스트는…」)·번호만 있는 줄(「4.」)은 분석하지 않는다
        const en = line.english.trim();
        if (!/[A-Za-z]{2,}/.test(en) || /^[\d.\-–()[\]\s]+$/.test(en) || isHeadingLine(en)) return null;
        try {
          const built = await generateSentenceMarkup({
            apiKey,
            passage: passageText,
            sentence: line.english.trim(),
            sentenceNumber: i + 1,
            totalSentences: lines.length,
            koreanHint: line.korean,
            signal: controller.signal,
            usage: markupUsage,
          });
          if (built?.contextNote) markupNotes[i] = built.contextNote;
          return built?.markup ?? null;
        } catch {
          return null;
        }
      }
    ));

    let grammarPart: RawAnalysisResponse;
    let markups: Array<AnalysisSentenceMarkup | null>;
    try {
      [grammarPart, markups] = await Promise.all([grammarTask, markupTask]);
    } catch (e) {
      // Stop the sibling calls; the caller shows the error and offers a retry.
      controller.abort();
      if (e instanceof ReportDeadlineError) {
        throw new Error(
          "분석서 생성 시간이 초과되었습니다. 잠시 후 다시 시도해 주세요."
        );
      }
      throw e;
    }

    // 값싼 모델로 번호 설명과 해석을 한 번 더 확인한다. 검수가 실패해도 만든 것은 그대로 쓴다.
    try {
      const verified = await verifyAnalysisMarkups({
        apiKey,
        markups,
        references: lines.map((l) => l.korean),
        signal: controller.signal,
      });
      markups = verified.markups;
    } catch {
      /* 검수 실패는 넘어간다 */
    }

    markups = capImplyTags(capMarkupStars(markups));

    const parsed: RawAnalysisResponse = {
      sentences: [],
      sentenceNotes: [],
      hasKeyGrammarPoints: grammarPart.hasKeyGrammarPoints,
      grammarPoints: Array.isArray(grammarPart.grammarPoints)
        ? grammarPart.grammarPoints
        : [],
      noPointMessage: grammarPart.noPointMessage,
    };

    const byId = new Map(
      (parsed?.sentences ?? []).map((s) => [String(s.itemId ?? ""), s] as const)
    );

    const notesById = new Map<
      string,
      { contextNote: string; discourseRole?: string; connectionType?: string }
    >();
    for (const n of parsed?.sentenceNotes ?? []) {
      let id = String(n.sentenceId ?? "").trim();
      if (!id && typeof n.sentenceNumber === "number") {
        id = lines[Math.max(0, Math.floor(n.sentenceNumber) - 1)]?.id ?? "";
      }
      if (!id) continue;
      const note = String(n.contextNote ?? "").trim();
      if (!note) continue;
      notesById.set(id, {
        contextNote: note,
        discourseRole: String(n.discourseRole ?? "").trim() || undefined,
        connectionType: String(n.connectionType ?? "").trim() || undefined,
      });
    }

    const grammarByItemId = new Map<string, AnalysisGrammarPoint[]>();
    const passageGrammar = (parsed?.grammarPoints ?? []).slice(0, 8);

    for (const raw of passageGrammar) {
      const mapped = mapRawGrammarPoint(raw);
      if (!mapped) continue;

      let itemId = String(raw.itemId ?? "").trim();
      if (!itemId && typeof raw.sentenceNumber === "number") {
        const idx = Math.max(0, Math.floor(raw.sentenceNumber) - 1);
        itemId = lines[idx]?.id ?? "";
      }
      if (!itemId) {
        const orig = String(raw.originalSentence ?? "").trim().toLowerCase();
        if (orig) {
          const hit = lines.find(
            (l) => l.english.trim().toLowerCase() === orig
          );
          itemId = hit?.id ?? "";
        }
      }
      if (!itemId) continue;

      const list = grammarByItemId.get(itemId) ?? [];
      if (list.length >= 2) continue;
      list.push(mapped);
      grammarByItemId.set(itemId, list);
    }

    const sentences: AnalysisSentence[] = lines.map((line, index) => {
      const raw = byId.get(line.id);
      const markup = markups[index] ?? undefined;
      const noteExtra = notesById.get(line.id);
      const enChunks = (raw?.enChunks ?? [])
        .map((c) => ({
          text: String(c.text ?? "").trim(),
          role: normRole(c.role),
        }))
        .filter((c) => c.text.length > 0);

      let koChunks: string[] = [];
      if (Array.isArray(raw?.koChunks)) {
        koChunks = raw!.koChunks.map((k) => String(k ?? "").trim());
      }

      if (enChunks.length === 0) {
        enChunks.push({ text: line.english.trim(), role: "other" });
      }
      while (koChunks.length < enChunks.length) koChunks.push("");
      if (koChunks.length > enChunks.length) {
        koChunks = koChunks.slice(0, enChunks.length);
      }
      // 해석은 표시 분석이 낸 것을 쓴다(옛 저장본은 koChunks 그대로).
      if (!koChunks.some((k) => k)) {
        const ko = markup?.translation || String(line.korean ?? "").trim();
        if (ko) koChunks = enChunks.map((_, i) => (i === 0 ? ko : ""));
      }

      let grammarPoints = grammarByItemId.get(line.id) ?? [];
      if (grammarPoints.length === 0 && passageGrammar.length === 0) {
        grammarPoints = (raw?.grammarPoints ?? [])
          .map((g) => mapRawGrammarPoint(g))
          .filter((g): g is AnalysisGrammarPoint => !!g)
          .slice(0, 2);
      }

      const contextNote =
        String(raw?.contextNote ?? "").trim() ||
        (markupNotes[index] ?? "").trim() ||
        noteExtra?.contextNote ||
        String(raw?.easyUnderstanding ?? "").trim() ||
        "";

      return {
        itemId: line.id,
        enChunks,
        koChunks,
        easyUnderstanding: contextNote,
        contextNote,
        discourseRole:
          String(raw?.discourseRole ?? "").trim() ||
          noteExtra?.discourseRole ||
          undefined,
        connectionType:
          String(raw?.connectionType ?? "").trim() ||
          noteExtra?.connectionType ||
          undefined,
        grammarPoints,
        markup: markup && hasAnyMarkup(markup) ? markup : undefined,
      };
    });

    const hasAnyGrammar = sentences.some((s) => s.grammarPoints.length > 0);
    const noPointMessage = !hasAnyGrammar
      ? String(parsed?.noPointMessage ?? "").trim() ||
        "이 지문에는 별도로 강조할 만한 고등학교 핵심 어법이 없습니다."
      : undefined;

    const topic = await topicTask;
    return {
      headerLabel: input.headerLabel?.trim() || "26년도 1학기 중간고사 대비",
      sentences,
      noPointMessage,
      titleEn: topic?.titleEn || undefined,
      topicEn: topic?.topicEn || undefined,
      topicKo: topic?.topicKo || undefined,
      updatedAt: new Date().toISOString(),
    };
  } finally {
    clearTimeout(timer);
  }
}

export function hasAnalysisReport(json: unknown): boolean {
  if (!json || typeof json !== "object") return false;
  const report = json as { sentences?: unknown };
  return Array.isArray(report.sentences) && report.sentences.length > 0;
}
