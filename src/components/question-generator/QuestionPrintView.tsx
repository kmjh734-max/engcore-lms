"use client";

import Link from "next/link";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { usePdfPrefetch, usePdfSave } from "@/components/pdf/usePdfSave";
import { collectPrintPages } from "@/lib/pdf/download-sheets-pdf";
import { ListeningPrintQrCode } from "@/components/listening/ListeningPrintQrCode";
import {
  paginatePrintPieces,
  splitPrintUnits,
  parseTableParagraph,
  type PrintPiece,
  type PrintPiecePage,
  type PrintPiecePart,
  type PrintUnit,
} from "@/lib/question-generator/print-split";
import { ACADEMY_NAME, LOGO_SRC } from "@/lib/branding";
import {
  questionNeedsVocabGloss,
  parseHardWordsColumn,
} from "@/lib/question-generator/exam-vocab";
import {
  buildExamVocabUrl,
  buildExamVocabUrlForJob,
} from "@/lib/question-generator/exam-vocab-url";
import { groupQuestionsByPrintType } from "@/lib/question-generator/print-type-groups";
import {
  cleanQuestionText,
  normalizePassage,
  parseGrammarCorrectionBlocks,
  parseReferenceAnswerBlock,
  parseTaggedAnswerBlocks,
  parseSummaryTableBlocks,
  parseSummaryWritingBlocks,
  parseWordOrderBlocks,
  reflowPassageForPrint,
  withBlankRules,
} from "@/lib/question-generator/text-utils";
import { isSetMarkKey } from "@/lib/question-generator/passage-set";
import { mergeMarkedPassages } from "@/lib/question-generator/passage-set-merge";
import { mockSharedRuns } from "@/lib/question-generator/mock-shared-runs";
import { scalePointsTo100 } from "@/lib/exam-analysis/blueprint";
import "./question-print-styles.css";
import "@/components/lesson-materials/material-design.css";
import { MaterialDesignPicker } from "@/components/lesson-materials/MaterialDesignPicker";
import { buildMockHwpx, loadMockFigures, type MockHwpxItem } from "@/lib/question-generator/mock-hwpx";
import { figureSrcOf } from "@/lib/question-generator/figure-mark";
import {
  QUESTION_BASE_STYLE,
  materialDesignClass,
  useMaterialDesign,
  type MaterialDesign,
} from "@/lib/lesson-materials/material-design";

type QuestionRow = {
  id: string;
  /** 동형모의고사: 시험지 번호("1", "서술 1")와 배점 */
  item_no?: string | null;
  points?: number | null;
  instruction: string;
  question_text: string;
  passage_original: string;
  passage_modified: string | null;
  choices: Array<{ number: number; text: string }> | null;
  correct_answer: unknown;
  explanation: string;
  question_type?: string;
  category?: string;
  option_key?: string | null;
  passage_id?: string | null;
  hard_words?: Array<{ word: string; meaning: string }> | null;
  choice_language?: string | null;
  /** 중학교 문제 은행: 보기가 (A)·(B)·(C) 칸으로 나뉜 문항 — 칸 이름, 보기 글은 칸을 탭으로 잇는다 */
  choice_columns?: string[] | null;
  /** 중학교 문제 은행: 문장 넣기 문항의 주어진 문장(지문 위 상자) */
  given_sentence?: string | null;
};

/**
 * 서버에서 불러오지 않고 미리 넣어 주는 문항(중학교 수업자료 문제 은행 — 선생님 2026-10-29 「변형문제 디자인과 같이」).
 * 주면 작업·시험지를 불러오지 않고 보기 단어장 QR도 만들지 않는다.
 */
export type QuestionPrintPreloaded = {
  title: string;
  grade?: string;
  sourceDetail?: string;
  questions: QuestionRow[];
  passages?: Array<{ id: string; source_detail: string | null }>;
};
export type QuestionPrintRow = QuestionRow;

type PrintLayoutMode = "mixed" | "byType" | "byPassage" | "bySet";

type DisplayItem =
  | {
      kind: "q";
      id: string;
      q: QuestionRow;
      num: number;
      /** 지문별 묶음: 지문은 묶음 머리에 한 번 찍었으니 문항에서는 뺀다 */
      hidePassage?: boolean;
    }
  | {
      /** 지문별 묶음 머리: 「[1~3] 다음 글을 읽고, 물음에 답하시오.」와 함께 쓰는 지문 */
      kind: "set";
      id: string;
      head: string;
      passage: string;
      source?: string;
    };

type SheetPage = PrintPiecePage & {
  /** 유형별 출력: 이 페이지가 새 유형의 첫 장일 때 소제목 */
  sectionLabel?: string;
};

const CIRCLED = ["①", "②", "③", "④", "⑤"];

/** A4 본문 열 폭(mm) — 여백·중간 구분선 반영 */
const COL_WIDTH_MM = 88;
const QUESTION_GAP_PX = 14;
const COLUMN_SAFETY_PX = 12;
const BRANDING_STORAGE_KEY = "qg-print-branding";

/*
 * 시험지 모양. 분석지와 같은 시안 셋(A 교재 세리프 · B 깔끔한 산세리프 · C 클래식 인쇄)을
 * 고를 수 있게 했다. 예전 모양(주황 머리선)은 선생님 요청으로 목록에서 뺐고, 처음 여는 사람과
 * 예전에 기본을 골라 둔 사람은 A로 본다. 문항 구성은 같고 글꼴·색·테두리만
 * 바꾼다 — question-print-styles.css의 .qg-style-*.
 */
type QuestionDesignStyle = "base" | "a" | "b" | "c" | "school";
const TYPE_ORDER_KEY = "question-print-type-order";
const SPREAD_KEY = "question-print-spread-passages";

/**
 * 같은 지문 문항이 가까이(한 쪽 안에) 붙지 않게 순서를 벌린다. 앞 window−1문항에 나온 지문은 뒤로 미룬다.
 * 선생님 말씀(2026-10-20): 같은 지문이 다른 유형으로 한 쪽에 겹쳐 나오면 서로 힌트가 된다(어휘 두 문항의
 * 밑줄 낱말을 맞대 보면 답이 보인다). 미룰 문항이 없으면(한 지문뿐) 그대로 둔다.
 */
function spreadByPassage<T extends { passage_id?: string | null }>(list: T[], window = 5): T[] {
  const rest = [...list];
  const out: T[] = [];
  while (rest.length) {
    const recent = new Set(out.slice(-(window - 1)).map((q) => q.passage_id ?? ""));
    let i = rest.findIndex((q) => !q.passage_id || !recent.has(q.passage_id));
    if (i < 0) i = 0;
    out.push(rest.splice(i, 1)[0]!);
  }
  return out;
}
/** A·B·C가 쓰는 글꼴. 기본 모양에서는 불러오지 않는다. */
const DESIGN_FONTS_HREF =
  "/fonts/print/fonts.css";

function designClass(style: QuestionDesignStyle): string {
  if (style === "school") return "qg-school";
  return style === "base" ? "" : `qg-style qg-style-${style}`;
}

/**
 * 동형모의고사(시험 분석으로 만든 작업)의 문제지는 학교 시험지 양식으로 낸다(선생님 2026-11-24 「동형모의고사는 항상 그런 양식으로」).
 * 참고: 참고파일/2026년 1학기 중간고사 10개 — 머리 상자(학년도·학기·정기시험·학년 상자·과목, 반·번호·성명),
 * 안내 상자(문항 수·배점·총점), 2단 세로줄, 바탕체, 「n. 발문 [x.x점]」, 아래 「학년 과목 · 쪽/전체 · 확인란」.
 * 학교 공식 문서처럼 보이지 않게 결재란·학교 저작권 문구는 넣지 않고 「대비 동형모의고사」를 밝힌다.
 */
type SchoolExamMeta = { year: number; semester: number; grade: string; school: string; subject: string; round: string };

function schoolExamMetaOf(rc: Record<string, unknown> | null | undefined, createdAt?: string | null): SchoolExamMeta | null {
  if (!rc || !rc.examAnalysisId) return null;
  const title = String(rc.title ?? "");
  const schoolSrc = String(rc.schoolName ?? "") || title;
  const sm = schoolSrc.match(/(\S+?)(고등학교|중학교|고|중)(?=\s|$|\d)/);
  const school = sm ? `${sm[1]}${sm[2]!.startsWith("고") ? "고" : "중"}` : "";
  const grade = (String(rc.grade ?? "").match(/\d/) ?? title.match(/(\d)\s*학년/) ?? [])[0]?.replace(/\D/g, "") ?? "";
  const subject = (title.match(/(공통영어\s*\d|영어\s*(?:I{1,2}|Ⅰ|Ⅱ|\d)|영어독해와\s*작문|영어)/) ?? [])[1] ?? "영어";
  // 「…1회」로 끝나는 제목도 회차로 — 대원국제중 동형 20회가 「제N회」 없이 찍혔다(선생님 2026-12-03)
  const round = (title.match(/(\d+)\s*[차회]\s*$/) ?? [])[1] ?? "";
  const d = createdAt ? new Date(createdAt) : new Date();
  return { year: d.getFullYear(), semester: d.getMonth() >= 6 ? 2 : 1, grade: grade || "", school, subject: subject.replace(/\s+/g, ""), round };
}

/** 학교 시험지 양식에서 선생님이 고치는 글귀(비우면 인쇄에서 빠짐) — 선생님 2026-11-24 「제목이라든가 이름 등등을 다 수정할 수 있게」 */
type SchoolTexts = {
  t1: string;
  gradeBadge: string;
  subject: string;
  left: string;
  nameLine: string;
  notice: string;
  runLeft: string;
  runRight: string;
  footLeft: string;
  check: string;
};
const SCHOOL_TEXT_FIELDS: Array<{ key: keyof SchoolTexts; label: string; multi?: boolean }> = [
  { key: "t1", label: "맨 위 제목 줄" },
  { key: "subject", label: "큰 제목" },
  { key: "gradeBadge", label: "큰 제목 왼쪽 상자(비우면 없음)" },
  { key: "left", label: "왼쪽 아래(교시)" },
  { key: "nameLine", label: "반·번호·성명 줄" },
  { key: "notice", label: "안내 상자(한 줄에 하나)", multi: true },
  { key: "runLeft", label: "둘째 쪽부터 머리 왼쪽" },
  { key: "runRight", label: "둘째 쪽부터 머리 오른쪽" },
  { key: "footLeft", label: "아래 왼쪽" },
  { key: "check", label: "아래 오른쪽 칸(확인란)" },
];
function schoolTextDefaults(m: SchoolExamMeta, objN: number, subjN: number, total: number): SchoolTexts {
  const g = m.grade ? `${m.grade}학년` : "";
  return {
    // 호원고1 시험지 머리(선생님 2026-11-24 「호원고 양식」「제목은 학교 이름 + 동형모의고사」)
    t1: `${m.year}학년도 ${m.semester}학기 ${m.grade ? `( ${m.grade} )학년 ` : ""}${m.subject}${m.round ? ` 제${m.round}회` : ""} 문제지`,
    gradeBadge: "",
    subject: `${m.school ? `${m.school} ` : ""}동형모의고사`,
    left: "(   )교시",
    nameLine: `${m.grade ? `${m.grade} 학년 ` : ""}(     )반   (     )번   성명 (                )`,
    notice: [
      "○ 답안지에 성명, 학번, 과목명을 정확하게 기입하시오.",
      `○ 문항수: 선다형 ( ${objN} )문항 / 서답형 ( ${subjN} )문항`,
      "○ 문항에 따라 배점이 다르니, 각 물음의 끝에 표시된 배점을 참고하시오.",
      `○ 총   점: ${total ? Math.round(total * 10) / 10 : 100}점`,
      ...(subjN ? ["○ 서답형 답은 답안지 서답형 칸에 검정 볼펜으로 쓰시오."] : []),
    ].join("\n"),
    runLeft: `${g ? `${g} ` : ""}${m.subject}`,
    // 둘째 쪽 머리 오른쪽(학교 이름 대비 …)은 기본으로 비운다 — 윌링 2026-12-01 「학교 이름은 안 나와도 된다」. 칸에 적으면 나온다
    runRight: "",
    footLeft: `${g ? `${g} ` : ""}${m.subject}`,
    check: "",
  };
}

/** 서답형(서술형) 유형인가 — 보기가 지문 안 ①~⑤인 객관식(삽입·어법)은 보기 목록이 비어도 선택형 */
const isSubjectiveKey = (key: string | null | undefined) =>
  /^(writing|summary_short):/.test(String(key ?? "")) || /:(어법오류수정\d|어법문장오류수정)$/.test(String(key ?? ""));

type PrintBranding = {
  headerKicker: string;
  headerTitle: string;
  headerSub: string;
  footerLeft: string;
  footerRight: string;
  showLogo: boolean;
  /**
   * 머리말의 출처, 문항 번호 띠, 그리고 문항 번호 위의 출처를 감춘다.
   * 선생님 요청(2026-09-28): 출처는 답을 알려 주지는 않지만, 어디서 가져온 지문인지
   * 밝히고 싶지 않을 때가 있다.
   * 선생님 요청(2026-09-30): 문항 위에는 지문 제목 대신 출처를 단다. 제목이 곧 답이 되는
   * 문항(요지·주제·제목)이 많아 제목은 빼고, 출처만 이 하나로 켜고 끈다.
   */
  hideOrigin: boolean;
};

function formatAnswer(a: unknown): string {
  if (Array.isArray(a)) return a.join(" / ");
  if (typeof a === "number" && a >= 1 && a <= 5) {
    return CIRCLED[a - 1] ?? String(a);
  }
  return String(a ?? "");
}

/** 빠른 정답 칸 — 객관식은 ①~⑤, 서술형(긴 답)은 「서술형」 */
function quickAnswerText(a: unknown): string {
  const s = formatAnswer(a).trim();
  if (!s) return "-";
  // 「두 개 고르면」(①, ⑤)도 객관식 답이다 — 「서술형」으로 나왔다(구현고2 서비스 회차 2026-11-25)
  if (/^[①-⑤](\s*[/,]\s*[①-⑤])*$/.test(s) || /^\d{1,2}$/.test(s)) return s;
  return "서술형";
}

/** 해설지 맨 앞 빠른 정답 표 — 번호 줄과 정답 줄을 10문항씩 */
function QuickAnswerTable({ items }: { items: { num: number; label?: string; ans: string }[] }) {
  const rows: { num: number; label?: string; ans: string }[][] = [];
  for (let i = 0; i < items.length; i += 10) rows.push(items.slice(i, i + 10));
  return (
    <table className="qg-quick-answers">
      <tbody>
        {rows.map((row, r) => (
          <Fragment key={r}>
            <tr className="qg-quick-answers-no">
              <th>번호</th>
              {row.map((it) => (
                <td key={it.num}>{it.label ?? it.num}</td>
              ))}
            </tr>
            <tr>
              <th>정답</th>
              {row.map((it) => (
                <td key={it.num} className={it.ans === "서술형" ? "qg-quick-answers-sub" : ""}>
                  {it.ans}
                </td>
              ))}
            </tr>
          </Fragment>
        ))}
      </tbody>
    </table>
  );
}

function extractBannerNo(sourceDetail: string): string | null {
  const m = sourceDetail.match(/(\d{1,2})\s*번/);
  return m ? m[1] : null;
}

function padNo(n: number): string {
  return String(n).padStart(2, "0");
}

/** 동형모의고사면 학교 시험지 번호, 아니면 01·02 … */
function qNo(q: QuestionRow, index: number): string {
  return q.item_no?.trim() || padNo(index);
}


/** 발문 「윗글의 …」 → 「다음 글의 …」 — 그 문항 지문이 발문 아래에 따로 찍힐 때 */
function ownPassageStem<T extends string | null | undefined>(stem: T): T {
  return (typeof stem === "string" ? stem.replace(/^(\s*)윗\s?글/, "$1다음 글") : stem) as T;
}

/** 발문 「다음 글의 …」 → 「윗글의 …」 — 「[n~m] 다음 글을 읽고」 묶음 안 문항(지문은 위에 한 번만 찍힌다, 2026-12-03) */
function setPassageStem<T extends string | null | undefined>(stem: T): T {
  return (typeof stem === "string" ? stem.replace(/^(\s*)다음\s?글/, "$1윗글") : stem) as T;
}

function pointsTag(q: QuestionRow): string {
  return typeof q.points === "number" ? ` [${q.points}점]` : "";
}

function questionPassage(q: QuestionRow): string {
  const mod = (q.passage_modified || "").trim();
  const orig = (q.passage_original || "").trim();
  if (mod && normalizePassage(mod) !== normalizePassage(orig)) return mod;
  return orig || mod;
}

function parseBogiLines(text: string): string[] {
  const cleaned = cleanQuestionText(text).trim();
  if (!cleaned) return [];
  const parts = cleaned
    .split(/(?=\(\d+\))/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length >= 2) return parts;
  return cleaned.split(/\n+/).map((s) => s.trim()).filter(Boolean);
}

/** 지문·보기 속 표(첫 줄이 머리, 칸 수가 모자란 줄은 마지막 칸을 넓힌다) */
function PrintTable({ rows }: { rows: string[][] }) {
  const cols = Math.max(...rows.map((r) => r.length));
  return (
    <table className="qg-print-q-table">
      <tbody>
        {rows.map((r, ri) => (
          <tr key={ri} className={ri === 0 ? "qg-print-q-table-head" : undefined}>
            {r.map((c, ci) => (
              <td key={ci} colSpan={ci === r.length - 1 && r.length < cols ? cols - r.length + 1 : undefined}>
                {renderMarkedText(c)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** <u>…</u> 및 일반 텍스트를 인쇄용 노드로 변환 */
/**
 * 긴 빈칸(____ 여러 개)은 줄 끝에서 잘려 다음 줄로 이어지게 한다. 한 덩어리로 두면 줄에 안 들어갈 때 통째로
 * 다음 줄로 넘어가고, 양쪽 맞춤 때문에 앞 줄 낱말 사이가 크게 벌어졌다(「common     goal,     always」, 2026-11-24).
 */
function withBreakableBlanks(text: string, keyBase: string): ReactNode[] {
  // 낱말 하나짜리 빈칸(________, ⓐ__________)은 쪼개지 않는다 — 「_____ / ___.」로 갈렸다(2026-11-24 빈칸 단어). 문장 빈칸만 줄 끝에서 잇는다
  const parts = text.split(/(_{16,})/);
  if (parts.length === 1) return [text];
  return parts.map((part, i) =>
    /^_{16,}$/.test(part) ? (
      <span key={`${keyBase}b${i}`} className="qg-print-blank-run">
        {part}
      </span>
    ) : (
      part
    )
  );
}

function renderMarkedText(text: string): ReactNode[] {
  const table = parseTableParagraph(text);
  if (table) return [<PrintTable key="tb" rows={table} />];
  const nodes: ReactNode[] = [];
  const re = /<u>([\s\S]*?)<\/u>/gi;
  let last = 0;
  let m: RegExpExecArray | null;
  let key = 0;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) {
      nodes.push(
        <span key={`t${key++}`}>{withBreakableBlanks(text.slice(last, m.index), `k${key}`)}</span>
      );
    }
    nodes.push(
      <u key={`u${key++}`} className="qg-print-u">
        {m[1]}
      </u>
    );
    last = m.index + m[0].length;
  }
  if (last < text.length) {
    nodes.push(<span key={`t${key++}`}>{withBreakableBlanks(text.slice(last), `k${key}`)}</span>);
  }
  return nodes.length > 0 ? nodes : [text];
}

/**
 * 지문 조각을 문단별 <p>로 그린다. range가 있으면 그 조각만(단을 넘겨 이어지는 긴 지문).
 * 조각마다 data-qg-u를 달아 쪽 나눔 측정에서 조각 단위로 잘라 볼 수 있게 한다.
 * 같은 문단의 조각은 한 칸 띄워 이어 붙이므로 쪼개지 않은 문단은 예전과 똑같이 보인다.
 */
function PassageUnits({
  units,
  range,
  marked = true,
  pClass = "qg-print-passage-p",
}: {
  units: PrintUnit[];
  range?: { from: number; to: number };
  /** <u>…</u>를 밑줄로 그린다(개수형 지문·해설은 글자 그대로). */
  marked?: boolean;
  pClass?: string;
}) {
  const from = range?.from ?? 0;
  const to = range?.to ?? units.length;
  const paras: { para: number; items: { index: number; text: string; lead: boolean }[] }[] = [];
  for (let i = from; i < to; i++) {
    const u = units[i];
    if (!u) continue;
    const lead = i > 0 && units[i - 1]?.para === u.para;
    const last = paras[paras.length - 1];
    if (last && last.para === u.para) last.items.push({ index: i, text: u.text, lead });
    else paras.push({ para: u.para, items: [{ index: i, text: u.text, lead }] });
  }
  return (
    <>
      {paras.map((p) =>
        p.items.length === 1 && figureSrcOf(p.items[0]!.text) ? (
          // 도표 그림([[FIG:주소]] 한 줄) — 지문 칸의 약 90%, 가운데(선생님 2026-11-26)
          <div key={p.para} className={`${pClass} qg-print-fig`} data-qg-para="" style={{ textAlign: "center", margin: "1.5mm 0" }}>
            <span data-qg-u={p.items[0]!.index}>
              {/* eslint-disable-next-line @next/next/no-img-element -- 인쇄용 그대로 그림 */}
              <img src={figureSrcOf(p.items[0]!.text)!} alt="" style={{ display: "inline-block", width: "90%", height: "auto", verticalAlign: "top" }} />
            </span>
          </div>
        ) : p.items.length === 1 && marked && parseTableParagraph(p.items[0]!.text) ? (
          <div key={p.para} className={pClass} data-qg-para="">
            <span data-qg-u={p.items[0]!.index}>{renderMarkedText(p.items[0]!.text)}</span>
          </div>
        ) : (
        <p key={p.para} className={pClass} data-qg-para="">
          {p.items.map((it) => (
            <span key={it.index} data-qg-u={it.index}>
              {it.lead ? " " : null}
              {marked ? renderMarkedText(it.text) : it.text}
            </span>
          ))}
        </p>
        ),
      )}
    </>
  );
}

function PassageParas({
  units,
  range,
}: {
  units: PrintUnit[];
  range?: { from: number; to: number };
}) {
  if (units.length === 0) return null;
  return (
    <div className="qg-print-passage qg-print-passage-block">
      <PassageUnits units={units} range={range} />
    </div>
  );
}

function WordOrderBoxes({
  blocks,
}: {
  blocks: NonNullable<ReturnType<typeof parseWordOrderBlocks>>;
}) {
  return (
    <div className="qg-print-word-order">
      <div className="qg-print-wo-box">
        <p className="qg-print-wo-label">&lt;조건&gt;</p>
        <div className="qg-print-wo-body">
          {blocks.conditions.split(/\n+/).map((line, i) => (
            <p key={i}>{line}</p>
          ))}
        </div>
      </div>
      <div className="qg-print-wo-box">
        <p className="qg-print-wo-label">
          &lt;보기&gt;
          {blocks.allowExtraWords ? (
            <span className="qg-print-wo-hint"> · 없는 단어 추가 가능</span>
          ) : null}
        </p>
        <div className="qg-print-wo-body qg-print-wo-words">
          {blocks.words}
        </div>
      </div>
      <div className="qg-print-wo-box">
        <p className="qg-print-wo-label">&lt;해석&gt;</p>
        <div className="qg-print-wo-body">{blocks.translation}</div>
      </div>
      <p className="qg-print-wo-answer-line">
        ⓐ : _______________________________________________
      </p>
    </div>
  );
}

function SummaryWritingBoxes({
  blocks,
}: {
  blocks: NonNullable<ReturnType<typeof parseSummaryWritingBlocks>>;
}) {
  const labels =
    blocks.blankLabels.length > 0 ? blocks.blankLabels : ["ⓐ", "ⓑ"];
  return (
    <div className="qg-print-word-order">
      <div className="qg-print-wo-box">
        <p className="qg-print-wo-label">&lt;조건&gt;</p>
        <div className="qg-print-wo-body">
          {blocks.conditions.split(/\n+/).map((line, i) => (
            <p key={i}>{line}</p>
          ))}
        </div>
      </div>
      {blocks.words != null && blocks.words.trim() ? (
        <div className="qg-print-wo-box">
          <p className="qg-print-wo-label">&lt;보기&gt;</p>
          <div className="qg-print-wo-body qg-print-wo-words">
            {blocks.words}
          </div>
        </div>
      ) : null}
      <div className="qg-print-wo-box">
        <p className="qg-print-wo-label">&lt;요약문&gt;</p>
        <div className="qg-print-wo-body qg-print-wo-summary">
          {blocks.summary}
        </div>
      </div>
      {labels.map((lab) => (
        <p key={lab} className="qg-print-wo-answer-line">
          {lab} : _______________________________________________
        </p>
      ))}
    </div>
  );
}

function SummaryTableBoxes({
  blocks,
}: {
  blocks: NonNullable<ReturnType<typeof parseSummaryTableBlocks>>;
}) {
  const [headRow, ...bodyRows] = blocks.rows;
  return (
    <div className="qg-print-word-order">
      <div className="qg-print-wo-box">
        <p className="qg-print-wo-label">&lt;조건&gt;</p>
        <div className="qg-print-wo-body">
          {blocks.conditions.split(/\n+/).map((line, i) => (
            <p key={i}>{line}</p>
          ))}
        </div>
      </div>
      {/* 첫 칸은 그 줄의 이름, 나머지는 내용 (학력평가 모양) */}
      <table className="qg-print-summary-table">
        <thead>
          <tr>
            {(headRow ?? []).map((cell, i) => (
              <th key={i} className={i === 0 ? "qg-print-summary-key" : undefined}>
                {withBlankRules(cell)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {bodyRows.map((row, ri) => (
            <tr key={ri}>
              {row.map((cell, ci) =>
                ci === 0 ? (
                  <th key={ci} scope="row" className="qg-print-summary-key">
                    {cell}
                  </th>
                ) : (
                  <td key={ci}>{withBlankRules(cell)}</td>
                )
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {blocks.blankLabels.map((lab) => (
        <p key={lab} className="qg-print-wo-answer-line">
          {lab} : _____________________
        </p>
      ))}
    </div>
  );
}

function GrammarCorrectionBoxes({
  blocks,
}: {
  blocks: NonNullable<ReturnType<typeof parseGrammarCorrectionBlocks>>;
}) {
  const rows = Array.from({ length: blocks.rowCount }, (_, i) => i);
  return (
    <div className="qg-print-word-order">
      <div className="qg-print-wo-box">
        <p className="qg-print-wo-label">&lt;조건&gt;</p>
        <div className="qg-print-wo-body">
          {blocks.conditions.split(/\n+/).map((line, i) => (
            <p key={i}>{line}</p>
          ))}
        </div>
      </div>
      {/*
       * 선생님 지적(2026-10-01): 칸을 셋 만들어 두면 학생이 세 개인 줄 안다.
       * 한 칸만 크게 둔다 — 몇 개를 쓸지는 학생이 정한다.
       */}
      <table className="qg-print-fix-table">
        <thead>
          <tr>
            <th>어법상 틀린 곳의 기호</th>
            <th>바르게 고친 것</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((i) => (
            <tr key={i} className={rows.length === 1 ? "qg-print-fix-tall" : undefined}>
              <td>&nbsp;</td>
              <td>&nbsp;</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** 쪼갠 문항 부분에 붙이는 카드 class와 지문 범위. 끝 부분이 아니면 아래 구분선을 뺀다. */
function pieceProps(part: PrintPiecePart | undefined) {
  return {
    cardClass: part && !part.last ? " qg-print-card-cont" : "",
    range: part ? { from: part.from, to: part.to } : undefined,
    head: !part || part.first,
    tail: !part || part.last,
  };
}

/**
 * 단을 넘겨 이어 실은 지문 조각 맨 위의 작은 표시. 표시 없이 문장만 옆 단 위에 있으면
 * 새 지문처럼 보여 어색했다(선생님 지적 2026-09-18: "단이 잘리는 건 괜찮은데 이상하게 잘린다").
 */
/** 앞 단에서 이어지는 문항 — 동형모의고사는 시험지 번호(서술 1 등)로(구현고2 서비스 회차에서 「07번」으로 나왔다) */
function ContinuedLabel({ index, itemNo }: { index: number; itemNo?: string | null }) {
  const no = itemNo?.trim();
  return (
    <p className="qg-print-cont-label" data-qg-cont="">
      {no ? (/^\d+$/.test(no) ? `${no}번` : `[${no}]`) : `${padNo(index)}번`} 지문 이어서
    </p>
  );
}

/** 지문별 묶음 머리 — 여러 문항이 함께 쓰는 지문을 한 번 찍는다 */
function SetPassageBlock({
  head,
  passage,
  source,
  part,
}: {
  head: string;
  passage: string;
  source?: string;
  part?: PrintPiecePart;
}) {
  const { cardClass, range, head: isHead } = pieceProps(part);
  const units = splitPrintUnits(reflowPassageForPrint(passage));
  return (
    <section className={`qg-print-card qg-print-set-card${cardClass}`}>
      {isHead ? (
        <div data-qg-head="">
          {source ? <p className="qg-print-q-source">{source}</p> : null}
          <p className="qg-print-q-head qg-print-set-head">{head}</p>
        </div>
      ) : (
        <p className="qg-print-cont-label" data-qg-cont="">
          지문 이어서
        </p>
      )}
      <PassageParas units={units} range={range} />
    </section>
  );
}

function QuestionBlock({
  q,
  index,
  part,
  passageSource,
  hidePassage,
}: {
  q: QuestionRow;
  index: number;
  /** 지문별 묶음: 지문은 묶음 머리에 찍었다 */
  hidePassage?: boolean;
  /** 문항 번호 위에 작게 다는 지문 출처(없거나 감추면 안 단다) */
  passageSource?: string;
  /** 한 단보다 긴 문항을 나눠 실을 때 이 부분(없으면 문항 전체). */
  part?: PrintPiecePart;
}) {
  const { cardClass, range, head, tail } = pieceProps(part);
  const isCount = q.question_type === "content_count";
  const isInsertion = q.question_type === "sentence_insertion";
  const isIrrelevant = q.question_type === "irrelevant_sentence";
  /** 요약문 완성 (A)(B) — 요약문은 지문 아래 상자, 보기는 (A)|(B) 두 칸 표(수능 40번형, 2026-11-23) */
  const isSummaryAB = /:요약완성AB$/.test(String(q.option_key ?? ""));
  const summaryPairs = isSummaryAB
    ? (q.choices ?? []).map((c) => String(c.text ?? "").split(/\s*(?:……|…|\.{2,})\s*/).map((w) => w.trim()))
    : null;
  const summaryColumns = summaryPairs && summaryPairs.every((p) => p.length === 2) ? ["(A)", "(B)"] : null;
  const summaryTable = parseSummaryTableBlocks(q.question_text);
  const summaryWriting = summaryTable
    ? null
    : parseSummaryWritingBlocks(q.question_text);
  const wordOrder =
    summaryTable || summaryWriting ? null : parseWordOrderBlocks(q.question_text);
  const grammarFix =
    summaryTable || summaryWriting || wordOrder
      ? null
      : parseGrammarCorrectionBlocks(q.question_text);
  const referenceAnswer =
    summaryTable || summaryWriting || wordOrder || grammarFix
      ? null
      : parseReferenceAnswerBlock(q.question_text);
  /** 리얼영어 서술형 꼬리표 상자(<조건>/<보기>/<대화>/<개념> + <답란>) */
  const tagged =
    summaryTable || summaryWriting || wordOrder || referenceAnswer || grammarFix
      ? null
      : parseTaggedAnswerBlocks(q.question_text);
  const extra =
    summaryTable || summaryWriting || wordOrder || referenceAnswer || grammarFix || tagged
      ? ""
      : cleanQuestionText(q.question_text);
  const passage = hidePassage ? "" : questionPassage(q);
  // 지문이 발문 아래에 따로 찍히면 「윗글의」가 아니라 「다음 글의」(윌링 신도림고2 2026-12-01 — 원래 시험의 묶음 발문이 따라왔다)
  const stem = passage ? ownPassageStem(q.instruction) : q.instruction;
  const bogiLines = isCount ? parseBogiLines(q.question_text) : [];
  const showChoices =
    !isCount &&
    !isInsertion &&
    !isIrrelevant &&
    !summaryTable &&
    !wordOrder &&
    !summaryWriting &&
    !referenceAnswer &&
    !grammarFix &&
    !tagged &&
    q.choices &&
    q.choices.length > 0 &&
    q.choices.some((c) => String(c.text ?? "").trim().length > 0);

  // 지문 조각(쪽 나눔 측정과 쪼갠 문항이 같은 조각을 쓴다)
  const units = splitPrintUnits(reflowPassageForPrint(passage));

  if (isCount) {
    return (
      <section className={`qg-print-card qg-print-count-card${cardClass}`} data-qg-qid={q.id}>
        {!head ? <ContinuedLabel index={index} itemNo={q.item_no} /> : null}
        {head && passageSource ? <p className="qg-print-q-source" data-qg-head="">{passageSource}</p> : null}
        {head ? (
          <p className="qg-print-q-head" data-qg-head="">
            <span className={`qg-print-q-num qg-print-count-num${qNo(q, index).length > 2 ? " qg-print-q-num--wide" : ""}`}>
              {qNo(q, index)}
            </span>{" "}
            {stem}
            {pointsTag(q)}
          </p>
        ) : null}
        {units.length > 0 && (
          <div className="qg-print-count-box qg-print-passage-block">
            <PassageUnits units={units} range={range} marked={false} />
          </div>
        )}
        {tail ? (
          <div data-qg-tail="">
            <p className="qg-print-bogi-label">&lt;보기&gt;</p>
            <div className="qg-print-count-box qg-print-bogi-box">
              {bogiLines.map((line, i) => (
                <p key={i} className="qg-print-bogi-line">
                  {line}
                </p>
              ))}
            </div>
          </div>
        ) : null}
      </section>
    );
  }

  return (
    <section className={`qg-print-card${cardClass}`} data-qg-qid={q.id}>
      {!head ? <ContinuedLabel index={index} itemNo={q.item_no} /> : null}
      {head ? (
        <div data-qg-head="">
          {passageSource ? <p className="qg-print-q-source">{passageSource}</p> : null}
          <p className="qg-print-q-head">
            <span className={`qg-print-q-num${qNo(q, index).length > 2 ? " qg-print-q-num--wide" : ""}`}>{qNo(q, index)}</span> {stem}
            {pointsTag(q)}
          </p>
          {isInsertion && extra ? (
            <div className="qg-print-given-box">{extra}</div>
          ) : q.given_sentence ? (
            <div className="qg-print-given-box">{renderMarkedText(q.given_sentence)}</div>
          ) : null}
        </div>
      ) : null}
      <PassageParas units={units} range={range} />
      {tail ? (
      <div data-qg-tail="">
      {summaryTable ? <SummaryTableBoxes blocks={summaryTable} /> : null}
      {summaryWriting ? (
        <SummaryWritingBoxes blocks={summaryWriting} />
      ) : null}
      {wordOrder ? <WordOrderBoxes blocks={wordOrder} /> : null}
      {grammarFix ? <GrammarCorrectionBoxes blocks={grammarFix} /> : null}
      {tagged ? <TaggedAnswerBoxes blocks={tagged} /> : null}
      {referenceAnswer
        ? referenceAnswer.labels.map((lab) => (
            <p key={lab} className="qg-print-wo-answer-line">
              {lab} : _______________________________________________
            </p>
          ))
        : null}
      {!isInsertion &&
      !summaryTable &&
      !wordOrder &&
      !summaryWriting &&
      !referenceAnswer &&
      !grammarFix &&
      extra ? (
        q.question_type?.startsWith("ms_") ? (
          // 중학교 문제 은행: 줄(보기 ⓐ~ⓔ, (A)~(C))과 밑줄을 살린다
          extra.split("\n").some((l) => parseTableParagraph(l.trim())) ? (
            <div className="qg-print-extra">
              {extra.split("\n").map((l, i) =>
                parseTableParagraph(l.trim()) ? <div key={i}>{renderMarkedText(l.trim())}</div> : <p key={i}>{renderMarkedText(l)}</p>,
              )}
            </div>
          ) : (
            <p className="qg-print-extra" style={{ whiteSpace: "pre-line" }}>{renderMarkedText(extra)}</p>
          )
        ) : /:답변가능개수$/.test(String(q.option_key ?? "")) || /^\s*<\s*보\s*기\s*>\s*\n/.test(String(q.question_text ?? "")) ? (
          // 답변 가능 개수, 그리고 「<보기>에서 있는 대로 고른 것」 같은 객관식 <보기>(2026-11-25 기말 대비 50문항)
          <div>
            <p className="qg-print-bogi-label">&lt; 보 기 &gt;</p>
            <div className="qg-print-count-box qg-print-bogi-box">
              {String(q.question_text ?? "")
                .replace(/^\s*<\s*보\s*기\s*>\s*\n/, "")
                .split(/\n+/)
                .map((l) => l.trim())
                .filter(Boolean)
                .map((line, i) => (
                  <p key={i} className="qg-print-bogi-line">
                    {line}
                  </p>
                ))}
            </div>
          </div>
        ) : isSummaryAB ? (
          <div className="qg-print-summary-ab">
            <p className="qg-print-summary-ab-arrow">↓</p>
            <div className="qg-print-given-box qg-print-summary-ab-box">
              {renderMarkedText(extra.replace(/\(\s*([AB])\s*\)/g, "<u>  ($1)  </u>"))}
            </div>
          </div>
        ) : (
          <p className="qg-print-extra">{extra}</p>
        )
      ) : null}
      {showChoices && summaryColumns && summaryPairs ? (
        <table className="qg-print-q-table qg-print-choice-table qg-print-summary-ab-choices">
          <tbody>
            <tr className="qg-print-q-table-head">
              <td />
              <td>(A)</td>
              <td />
              <td>(B)</td>
            </tr>
            {q.choices!.map((c, i) => (
              <tr key={c.number}>
                <td className="qg-print-choice-mark">{CIRCLED[c.number - 1] ?? `${c.number}.`}</td>
                <td>{summaryPairs[i]![0]}</td>
                <td className="qg-print-summary-ab-dots">……</td>
                <td>{summaryPairs[i]![1]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : showChoices && q.choice_columns?.length ? (
        <table className="qg-print-q-table qg-print-choice-table">
          <tbody>
            <tr className="qg-print-q-table-head">
              <td />
              {q.choice_columns.map((c, i) => (
                <td key={i}>{c}</td>
              ))}
            </tr>
            {q.choices!.map((c) => (
              <tr key={c.number}>
                <td className="qg-print-choice-mark">{CIRCLED[c.number - 1] ?? `${c.number}.`}</td>
                {c.text.split("\t").map((cell, i) => (
                  <td key={i}>{renderMarkedText(cell)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      ) : showChoices && (
        <ul className="qg-print-choices">
          {q.choices!.map((c) => (
            <li key={c.number}>
              <span className="qg-print-choice-mark">
                {CIRCLED[c.number - 1] ?? `${c.number}.`}
              </span>
              {c.text.trim() ? <span>{renderMarkedText(c.text)}</span> : null}
            </li>
          ))}
        </ul>
      )}
      </div>
      ) : null}
    </section>
  );
}

function AnswerBlock({
  q,
  index,
  part,
  school,
}: {
  q: QuestionRow;
  index: number;
  part?: PrintPiecePart;
  /** 동형모의고사: 한글 해설지와 같은 「n. 정답 ①」, 보기 단어 없음(선생님 2026-12-01) */
  school?: boolean;
}) {
  const { cardClass, range, head, tail } = pieceProps(part);
  // 해설이 한 단보다 길면 문장 단위로 나눠 다음 단에 잇는다.
  // (white-space: normal이라 줄바꿈은 원래도 한 칸으로 보였다)
  // 「▶ 보기 어휘」 줄은 해설 끝에 따로 한 줄(선생님 2026-12-10 「보기에 쓰인 단어를 해설지에도」)
  const [explRaw, choiceVocabRaw] = String(q.explanation ?? "").split("▶ 보기 어휘");
  const explanation = explRaw.replace(/\s+/g, " ").trim();
  const choiceVocab = (choiceVocabRaw ?? "").replace(/\s+/g, " ").trim();
  const units = splitPrintUnits(explanation ? [explanation] : []);
  const hardWords = !school && questionNeedsVocabGloss({
    choices: q.choices,
    questionType: q.question_type,
    optionKey: q.option_key,
    questionText: q.question_text,
    choiceLanguage: q.choice_language,
  })
    ? parseHardWordsColumn(q.hard_words)
    : [];
  return (
    <section className={`qg-print-card qg-print-answer-card${cardClass}`}>
      {head ? (
        <p className="qg-print-answer-head" data-qg-head="">
          <span className={`qg-print-q-num${qNo(q, index).length > 2 ? " qg-print-q-num--wide" : ""}`}>{qNo(q, index)}</span>{" "}
          {school ? <b className="qg-school-ans-label">정답 </b> : null}
          <span className="qg-print-answer-mark">
            {formatAnswer(q.correct_answer)}
          </span>
        </p>
      ) : null}
      {units.length > 0 ? (
        <PassageUnits
          units={units}
          range={range}
          marked={false}
          pClass="qg-print-answer-body"
        />
      ) : (
        <p className="qg-print-answer-body" />
      )}
      {tail && choiceVocab ? (
        <p className="qg-print-answer-body qg-print-answer-vocab" data-qg-tail="">
          <b>▶ 보기 어휘</b> {choiceVocab}
        </p>
      ) : null}
      {tail && hardWords.length > 0 ? (
        <div className="qg-print-hard-words" data-qg-tail="">
          <p className="qg-print-hard-words-label">보기 단어</p>
          <ul className="qg-print-hard-words-list">
            {hardWords.map((w) => (
              <li key={`${w.word}-${w.meaning}`}>
                <span className="qg-print-hw-en">{w.word}</span>
                <span className="qg-print-hw-ko">{w.meaning}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

/** 꼬리말 오른쪽 기본값: 자료 이름(정답지는 뒤에 "정답"). */
function defaultFooterRight(title: string, mode: "exam" | "answers"): string {
  const name = title.trim() || "영어 변형문제";
  return mode === "answers" ? `${name} · 정답` : name;
}

/**
 * 머리말·꼬리말 저장 위치. 학원 이름·로고는 학원마다(한 브라우저로 여러 학원에 들어가도 다른
 * 학원 이름이 남지 않게), 제목·출처·꼬리말은 자료마다 저장한다.
 */
function brandingKey(scope: { academy: string } | { jobId: string }): string {
  return "jobId" in scope
    ? `${BRANDING_STORAGE_KEY}:${scope.jobId}`
    : `${BRANDING_STORAGE_KEY}:academy:${scope.academy}`;
}

function loadStoredBranding(
  scope: { academy: string } | { jobId: string }
): Partial<PrintBranding> | null {
  try {
    const raw = localStorage.getItem(brandingKey(scope));
    if (!raw) return null;
    return JSON.parse(raw) as Partial<PrintBranding>;
  } catch {
    return null;
  }
}

export function QuestionPrintView({
  jobId,
  setId,
  backHref,
  printBaseHref,
  mode = "exam",
  layout: layoutProp = "mixed",
  academyName = ACADEMY_NAME,
  logoSrc = LOGO_SRC,
  embedded = false,
  design,
  preloaded,
}: {
  jobId: string;
  /** 미리 넣어 주는 문항(있으면 불러오지 않는다) */
  preloaded?: QuestionPrintPreloaded;
  /**
   * 골라 묶은 시험지를 찍을 때 그 시험지 id.
   *
   * 선생님 요청(2026-09-30): 유형별로 골라 새 시험지를 조립하고 싶다.
   * 있으면 생성 묶음 대신 이 시험지에 담긴 문항을 담은 차례대로 읽는다.
   */
  setId?: string;
  /** ← 뒤로: 내 자료 목록 */
  backHref: string;
  /** 문제지/해설지 전환용 (…/generations/{id}) */
  printBaseHref: string;
  mode?: "exam" | "answers";
  layout?: PrintLayoutMode;
  /** 학원별 인쇄 브랜딩 */
  academyName?: string;
  logoSrc?: string;
  /** 최종통합자료 안에 쪽만 끼워 넣는다(설정 창 없이). */
  embedded?: boolean;
  /** 최종통합자료가 고른 디자인(주면 이것을 쓴다) */
  design?: MaterialDesign;
}) {
  const [title, setTitle] = useState("영어 변형문제");
  /** PDF로 바로 저장(인쇄 창 없이) */
  const pdf = usePdfSave();
  // 미리 PDF를 만들어 두어 「PDF로 저장」을 누르면 바로 받아진다
  usePdfPrefetch("qg-print-root", ".qg-print-sheet", { enabled: !embedded });
  const [grade, setGrade] = useState("");
  const [sourceDetail, setSourceDetail] = useState("");
  const [questions, setQuestions] = useState<QuestionRow[]>([]);
  /*
   * 만들어 둔 문제 가운데 원하는 유형만 뽑아 낸다.
   *
   * 선생님 요청(2026-09-30): 변형문제에서 만든 문제 중에 내가 원하는 유형만
   * 출제하도록 해 달라. 지금까지는 한 묶음을 통째로 찍을 수밖에 없어서, 유형
   * 하나만 쓰려면 그 유형만 다시 만들어야 했다.
   *
   * 빈 집합은 「다 쓴다」는 뜻이다 (처음 열었을 때).
   */
  const [offTypes, setOffTypes] = useState<Set<string>>(new Set());
  /** 지문 id → 출처(문항 번호 위에 작게 단다) */
  const [passageSources, setPassageSources] = useState<Record<string, string>>({});
  const [printLayout, setPrintLayout] = useState<PrintLayoutMode>(layoutProp);
  const [vocabSetId, setVocabSetId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pages, setPages] = useState<SheetPage[]>([]);
  /** 동형모의고사면 학교 시험지 양식에 쓸 머리 정보 */
  const [examMeta, setExamMeta] = useState<SchoolExamMeta | null>(null);
  /** 학교 시험지 양식 글귀를 선생님이 고친 값(시험지마다 이 브라우저에 저장) */
  const [schoolEdit, setSchoolEdit] = useState<Partial<SchoolTexts>>({});
  const schoolEditKey = `qg-school-form:${setId ?? jobId}`;
  useEffect(() => {
    try {
      const raw = localStorage.getItem(schoolEditKey);
      setSchoolEdit(raw ? (JSON.parse(raw) as Partial<SchoolTexts>) : {});
    } catch {
      setSchoolEdit({});
    }
  }, [schoolEditKey]);
  const patchSchoolEdit = (patch: Partial<SchoolTexts>) =>
    setSchoolEdit((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(schoolEditKey, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  const [branding, setBranding] = useState<PrintBranding>({
    headerKicker: academyName,
    headerTitle: "",
    headerSub: "",
    footerLeft: academyName,
    footerRight: "영어 변형문제",
    showLogo: true,
    hideOrigin: false,
  });
  const [brandingReady, setBrandingReady] = useState(false);
  const measureRef = useRef<HTMLDivElement>(null);
  /** 디자인 — 모든 자료가 하나를 같이 쓴다(material-design.ts, 선생님 2026-10-21). 통합자료는 design으로 준다. */
  const [md, chooseMd] = useMaterialDesign(design);
  const schoolForm = mode === "exam" && examMeta != null;
  /*
   * 동형모의고사(시험 분석으로 만든 작업)는 자료 디자인 A~D를 고르지 않고 학교 시험지 양식 하나로 — 문제지·해설지 모두
   * (선생님 2026-12-01 「동형모의고사 디자인 abcd 하지 말고 하나로 통일」). 해설지가 고른 A~D 디자인을 따라가고 있었다.
   */
  const mockForm = examMeta != null;
  /** 동형모의고사 해설지 — 한글 해설지(.hwpx)와 같은 머리·빠른 정답·「정답 ①」 꼴(선생님 2026-12-01 「해설지도 한글 양식이랑 맞춰」) */
  const mockAnswers = mode === "answers" && mockForm && !embedded;
  const designStyle = (mockForm ? "school" : QUESTION_BASE_STYLE[md]) as QuestionDesignStyle;
  const mdClass = materialDesignClass(mockForm ? "a" : md);
  /*
   * 유형 차례(유형 코드 목록). 빈 목록은 기본 차례다.
   * 선생님 요청(2026-10-20): 유형별 출력에서 유형 순서를 바꿀 수 있게. 한 번 정하면
   * 다른 자료에도 같은 차례로 나오게 학원마다 브라우저에 저장한다.
   */
  const [typeOrder, setTypeOrder] = useState<string[]>([]);
  /** 같은 지문이 한 쪽에 겹치지 않게(기본 켬). 끄면 예전처럼 만든 차례대로 싣는다. */
  const [spreadPassages, setSpreadPassages] = useState(true);
  useEffect(() => {
    try {
      if (window.localStorage.getItem(SPREAD_KEY) === "off") setSpreadPassages(false);
    } catch {
      /* 저장소를 못 쓰면 켠 채로 */
    }
  }, []);
  const chooseSpread = (on: boolean) => {
    setSpreadPassages(on);
    try {
      window.localStorage.setItem(SPREAD_KEY, on ? "on" : "off");
    } catch {
      /* 무시 */
    }
  };
  useEffect(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(`${TYPE_ORDER_KEY}:${academyName}`) ?? "[]");
      if (Array.isArray(saved)) setTypeOrder(saved.filter((c): c is string => typeof c === "string"));
    } catch {
      /* 저장소를 못 쓰면 기본 차례 */
    }
  }, [academyName]);
  const chooseTypeOrder = (order: string[]) => {
    setTypeOrder(order);
    try {
      window.localStorage.setItem(`${TYPE_ORDER_KEY}:${academyName}`, JSON.stringify(order));
    } catch {
      /* 무시 */
    }
  };
  /*
   * 모양을 바꾸면 글꼴이 늦게 들어와 글자 폭이 달라진다. 쪽 나눔은 잰 높이로 하므로
   * 글꼴이 다 들어온 뒤 한 번 더 잰다(안 그러면 쪽이 넘쳐 아래가 잘린다).
   */
  const [fontsTick, setFontsTick] = useState(0);
  useEffect(() => {
    if (designStyle === "base" || typeof document === "undefined" || !document.fonts) return;
    let alive = true;
    const bump = () => alive && setFontsTick((t) => t + 1);
    void document.fonts.ready.then(bump);
    document.fonts.addEventListener?.("loadingdone", bump);
    return () => {
      alive = false;
      document.fonts.removeEventListener?.("loadingdone", bump);
    };
  }, [designStyle]);

  const load = useCallback(async () => {
    const data = preloaded
      ? {
          ok: true,
          job: { request_config: { title: preloaded.title, grade: preloaded.grade, sourceDetail: preloaded.sourceDetail } },
          questions: preloaded.questions,
          passages: preloaded.passages ?? [],
        }
      : await (
          await fetch(setId ? `/api/question-generator/sets/${setId}/print-data` : `/api/question-generator/jobs/${jobId}`)
        ).json();
    if (!data.ok) {
      setError(data.message ?? "불러오기 실패");
      return;
    }
    const job = data.job;
    const nextTitle =
      job?.request_config?.title ||
      job?.english_source_passages?.title ||
      "영어 변형문제";
    const nextGrade =
      job?.request_config?.grade || job?.english_source_passages?.grade || "";
    const nextDetail =
      job?.request_config?.sourceDetail ||
      job?.english_source_passages?.source_detail ||
      "";
    setTitle(nextTitle);
    setGrade(nextGrade);
    setSourceDetail(nextDetail);
    setQuestions(data.questions ?? []);
    setExamMeta(schoolExamMetaOf(job?.request_config ?? null, job?.created_at ?? null));
    // 1지문 다문항으로 만든 작업은 지문별 묶음으로 연다(주소에 배치를 따로 적었으면 그것을 따른다)
    if (job?.request_config?.passageSet && layoutProp === "mixed") setPrintLayout("bySet");
    // 문항 위에는 출처만 단다. 제목은 그 자체가 답이 되는 문항이 많아 싣지 않는다.
    setPassageSources(
      Object.fromEntries(
        ((data.passages ?? []) as Array<{ id: string; source_detail: string | null }>).map((p) => [
          p.id,
          (p.source_detail || "").trim(),
        ])
      )
    );
    setVocabSetId(
      typeof job?.vocab_set_id === "string" ? job.vocab_set_id : null
    );

    // 보기 단어장 동기화 (QR용 vocab_set_id 확보) — 생성 묶음에만 있다
    if (!setId && !preloaded && (data.questions ?? []).length > 0) {
      try {
        const vr = await fetch(
          `/api/question-generator/jobs/${jobId}/exam-vocab`,
          { method: "POST" }
        );
        const vd = (await vr.json()) as {
          ok?: boolean;
          vocabSetId?: string | null;
        };
        if (vd.ok && vd.vocabSetId) {
          setVocabSetId(vd.vocabSetId);
        }
      } catch {
        /* ignore */
      }
    }

    setBranding((prev) => {
      const shared =
        typeof window !== "undefined" ? loadStoredBranding({ academy: academyName }) : null;
      const own = typeof window !== "undefined" ? loadStoredBranding({ jobId }) : null;
      return {
        headerKicker:
          shared?.headerKicker ??
          prev.headerKicker ??
          `${academyName}${nextGrade ? ` · ${nextGrade}` : ""}`,
        headerTitle: own?.headerTitle || nextTitle,
        headerSub: own?.headerSub ?? nextDetail,
        footerLeft: shared?.footerLeft ?? academyName,
        footerRight: own?.footerRight ?? defaultFooterRight(nextTitle, mode),
        showLogo: shared?.showLogo ?? true,
        // 예전에 따로 저장해 둔 값(hideSource·hideTitle)도 출처 감추기로 이어 받는다
        hideOrigin:
          own?.hideOrigin ??
          (own as { hideTitle?: boolean; hideSource?: boolean } | null)?.hideTitle ??
          (own as { hideSource?: boolean } | null)?.hideSource ??
          false,
      };
    });
    setBrandingReady(true);
  }, [jobId, setId, mode, academyName, preloaded]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!brandingReady) return;
    try {
      // 학원 이름·로고는 이 학원의 모든 자료에 같게, 제목·출처·꼬리말은 이 자료에만 저장한다.
      // 예전에는 전부 브라우저에 한 벌이라, 고친 제목이 다음 자료에, 한 학원 이름이 다른
      // 학원 계정의 머리말에 그대로 붙었다.
      const { headerKicker, footerLeft, showLogo, headerTitle, headerSub, footerRight, hideOrigin } =
        branding;
      localStorage.setItem(
        brandingKey({ academy: academyName }),
        JSON.stringify({ headerKicker, footerLeft, showLogo })
      );
      localStorage.setItem(
        brandingKey({ jobId }),
        JSON.stringify({ headerTitle, headerSub, footerRight, hideOrigin })
      );
    } catch {
      /* ignore */
    }
  }, [branding, brandingReady, jobId, academyName]);

  const bannerNo = extractBannerNo(sourceDetail);
  const sheetTitle =
    branding.headerTitle ||
    (mode === "answers" ? `${title} · 해설지` : title);

  /** 이 묶음에 든 유형들 (고르개에 쓴다) */
  const typeGroups = useMemo(
    () => groupQuestionsByPrintType(questions, typeOrder).map((g) => ({ code: g.code, label: g.label, n: g.items.length })),
    [questions, typeOrder]
  );
  /** 유형 하나를 위·아래로 옮긴다. 이 묶음에 없는 유형은 뒤에 그대로 둔다. */
  const moveTypeTo = (from: number, to: number) => {
    const codes = typeGroups.map((t) => t.code);
    if (from === to || from < 0 || to < 0 || from >= codes.length || to >= codes.length) return;
    const [code] = codes.splice(from, 1);
    codes.splice(to, 0, code!);
    chooseTypeOrder([...codes, ...typeOrder.filter((c) => !codes.includes(c))]);
  };
  /*
   * 끌어서 원하는 자리에 놓기. 선생님 요청(2026-10-20): 한 칸씩 옮기는 게 아니라 원하는 곳에 넣게.
   * dragFrom = 끌고 있는 줄, dragOver = 놓일 줄(그 줄 자리로 들어간다).
   */
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);
  /** 끈 유형을 뺀 문항 */
  /*
   * 동형모의고사 배점을 100점으로 환산 — 윌링 2026-12-01 「100점으로 자동 환산되는 기능」.
   * 서답형을 빼거나 못 만든 번호가 있으면 합이 94.6점처럼 모자랐다. 배점 비율은 그대로 두고 0.1점 단위로 맞춘다.
   */
  const [scaleTo100, setScaleTo100] = useState(true);
  const rawTotal = useMemo(
    () => Math.round(questions.reduce((a, q) => a + (typeof q.points === "number" ? q.points : 0), 0) * 10) / 10,
    [questions]
  );
  const scaledQuestions = useMemo(() => {
    if (!examMeta) return questions;
    /*
     * 못 만든 번호가 있으면 번호가 건너뛰었다(신도림고2 「1·2번에서 4번으로」) — 객관식·서답형을 각각 차례대로 다시 매긴다.
     * 빈 번호가 없으면 손대지 않는다.
     */
    const nums = questions.map((q) => String(q.item_no ?? "").trim()).filter((n) => /^\d+$/.test(n)).map(Number);
    const subj = questions.map((q) => String(q.item_no ?? "").trim()).filter((n) => /\d+$/.test(n) && !/^\d+$/.test(n));
    const gap = nums.some((n, i) => n !== i + 1) || subj.some((n, i) => Number(n.match(/(\d+)$/)![1]) !== i + 1);
    let o = 0;
    let sj = 0;
    const renum = gap
      ? questions.map((q) => {
          const no = String(q.item_no ?? "").trim();
          if (/^\d+$/.test(no)) return { ...q, item_no: String(++o) };
          if (/\d+$/.test(no)) return { ...q, item_no: no.replace(/\d+$/, String(++sj)) };
          return q;
        })
      : questions;
    if (!scaleTo100 || rawTotal <= 0 || rawTotal === 100) return renum;
    return scalePointsTo100(renum);
  }, [questions, examMeta, scaleTo100, rawTotal]);
  const shown = useMemo(() => {
    if (offTypes.size === 0) return scaledQuestions;
    return groupQuestionsByPrintType(scaledQuestions, typeOrder)
      .filter((g) => !offTypes.has(g.code))
      .flatMap((g) => g.items);
  }, [scaledQuestions, offTypes, typeOrder]);

  const displayItems: DisplayItem[] = useMemo(() => {
    if (shown.length === 0) return [];
    /*
     * 동형모의고사(시험 분석으로 만든 작업)는 시험지 번호 차례가 곧 문항 차례다 — 같은 지문 떨어뜨리기를 하지 않는다.
     * 구현고2 서비스 회차(2026-11-25): 어휘 1~6번이 같은 지문 칸을 써서 1·7·9…·2·12…로 흩어졌다.
     */
    const spread = spreadPassages && !examMeta;
    /*
     * 동형모의고사 학교 양식: 같은 지문의 어법·빈칸 같은 문항은 표시를 겹친 지문 하나 아래에 「[n~m] 다음 글을 읽고…」로 묶는다.
     */
    if (examMeta && mode === "exam" && printLayout === "mixed") {
      const runs = mockSharedRuns(shown);
      if (runs.length) {
        const items: DisplayItem[] = [];
        let r = 0;
        for (let i = 0; i < shown.length; i++) {
          const run = runs[r];
          if (run && i === run.start) {
            const nos = shown.slice(run.start, run.end).map((q, k) => qNo(q, run.start + k + 1));
            items.push({
              kind: "set",
              id: `mockset:${shown[i]!.id}`,
              head: `[${nos[0]}~${nos[nos.length - 1]}] 다음 글을 읽고, 물음에 답하시오.`,
              passage: run.passage,
            });
          }
          const inRun = run && i >= run.start && i < run.end;
          const q0 = shown[i]!;
          items.push({
            kind: "q",
            id: q0.id,
            q: inRun ? { ...q0, instruction: setPassageStem(q0.instruction) } : q0,
            num: i + 1,
            ...(inRun ? { hidePassage: true } : {}),
          });
          if (run && i === run.end - 1) r++;
        }
        return items;
      }
    }
    /*
     * 지문 순서로 한 바퀴: 지문을 넣은 순서대로 한 문항씩 돌고, 다시 첫 지문으로 돌아온다.
     * (선생님 요청 2026-09-20: "전체 세트가 순서대로 한 바퀴 돌고 다시 18번 문제부터 쭉")
     */
    if (printLayout === "byPassage") {
      const order: string[] = [];
      const byPassage = new Map<string, QuestionRow[]>();
      for (const q of shown) {
        const key = q.passage_id ?? "";
        if (!byPassage.has(key)) {
          byPassage.set(key, []);
          order.push(key);
        }
        byPassage.get(key)!.push(q);
      }
      // 한 지문 안에서는 유형 차례대로 돌아 회차마다 같은 순서가 되게 한다.
      for (const key of order) {
        const list = byPassage.get(key)!;
        byPassage.set(key, groupQuestionsByPrintType(list, typeOrder).flatMap((g) => g.items));
      }
      const rounds = Math.max(...order.map((k) => byPassage.get(k)!.length));
      const items: DisplayItem[] = [];
      let num = 1;
      for (let r = 0; r < rounds; r++) {
        for (const key of order) {
          const q = byPassage.get(key)![r];
          if (!q) continue;
          items.push({ kind: "q", id: q.id, q, num });
          num++;
        }
      }
      return items;
    }
    /*
     * 지문별 묶음(1지문 다문항): 같은 지문 문항을 모아 「[1~3] 다음 글을 읽고…」 아래에 지문을 한 번 찍는다.
     * 원문 그대로 푸는 문항은 그 지문을 함께 쓰고, 빈칸·밑줄을 친 문항이 하나뿐이면 그 지문을 함께 쓴다(41~42번 꼴).
     * 지문을 자르거나 문장을 뺀 문항(삽입·순서 등)과, 표시형이 둘 이상일 때의 표시형 문항은 자기 지문을 따로 찍는다.
     * 해설지는 번호만 묶음 차례를 따른다.
     */
    if (printLayout === "bySet") {
      const order: string[] = [];
      const byPassage = new Map<string, QuestionRow[]>();
      for (const q of shown) {
        const key = q.passage_id ?? q.id;
        if (!byPassage.has(key)) {
          byPassage.set(key, []);
          order.push(key);
        }
        byPassage.get(key)!.push(q);
      }
      const marked = (q: QuestionRow) =>
        normalizePassage(questionPassage(q)) !== normalizePassage((q.passage_original || "").trim());
      const items: DisplayItem[] = [];
      let num = 1;
      /*
       * 지문을 바꾼 문항(무관한 문장·삽입·순서 등 자기 지문을 따로 찍는 문항)은 묶음에서 빼 뒤의 「개별 문항」으로
       * 보낸다. 원문과 한 쪽에 있으면 원문과 맞대 보아 답이 보인다(선생님 지적 2026-10-20).
       * 해설지도 같은 차례로 번호를 매기므로 나누기는 문제지·해설지에서 똑같이 한다.
       */
      const later: QuestionRow[] = [];
      /** 묶음 머리 id → 그 아래 문항 수(동형모의고사 번호를 다시 매길 때 머리를 고쳐 쓴다) */
      const setSizes = new Map<string, number>();
      for (const key of order) {
        const all = byPassage.get(key)!;
        const original0 = all[0]!.passage_original || questionPassage(all[0]!);
        const shareable0 = all.filter((q) => marked(q) && isSetMarkKey(q.option_key ?? ""));
        const sharedOk = shareable0.length > 0 && mergeMarkedPassages(original0, shareable0.map((q) => questionPassage(q))) != null;
        const ownPassage = (q: QuestionRow) => marked(q) && !(sharedOk && shareable0.includes(q));
        const list = spread && all.length > 1 ? all.filter((q) => !ownPassage(q)) : all;
        if (spread && all.length > 1) later.push(...all.filter(ownPassage));
        if (list.length === 0) continue;
        if (mode !== "exam" || list.length < 2) {
          for (const q of list) items.push({ kind: "q", id: q.id, q, num: num++ });
          continue;
        }
        /*
         * 빈칸·밑줄을 친 문항들의 표시를 원문 위에 겹쳐 지문 하나로 찍는다(1지문 다문항은 만들 때 서로 다른 문장에
         * 표시하게 했다). 겹쳐지지 않으면(유형별로 만든 작업 등) 원문을 함께 쓰고 그 문항들만 자기 지문을 찍는다.
         */
        const original = list[0]!.passage_original || questionPassage(list[0]!);
        const shareable = list.filter((q) => marked(q) && isSetMarkKey(q.option_key ?? ""));
        const mergedPassage = shareable.length
          ? mergeMarkedPassages(original, shareable.map((q) => questionPassage(q)))
          : null;
        const shared = new Set(mergedPassage ? shareable : []);
        const sharedPassage = mergedPassage ?? original;
        setSizes.set(`set:${key}`, list.length);
        items.push({
          kind: "set",
          id: `set:${key}`,
          head: `[${num}~${num + list.length - 1}] 다음 글을 읽고, 물음에 답하시오.`,
          passage: sharedPassage,
          // 동형모의고사는 학교 시험지처럼 묶음 위에 자료 폴더·지문 제목을 찍지 않는다(윌링 2026-12-01 「구현1 · 동물 실험…」)
          source: branding.hideOrigin || examMeta ? undefined : passageSources[list[0]!.passage_id ?? ""],
        });
        for (const q of list) {
          /*
           * 찍을 지문이 묶음 지문과 글자까지 같으면 다시 찍지 않는다 — 동형모의고사는 같은 지문 문항을 차례로 만들어
           * 내용 일치 문항도 앞 어법 문항의 ①~⑤ 표시 지문을 그대로 갖고 있어, 같은 지문이 두 번 찍혔다(윌링 2026-12-01).
           */
          const same = normalizePassage(questionPassage(q)) === normalizePassage(sharedPassage);
          items.push({ kind: "q", id: q.id, q, num: num++, hidePassage: !marked(q) || shared.has(q) || same });
        }
      }
      for (const q of spreadByPassage(later)) items.push({ kind: "q", id: q.id, q, num: num++ });
      /*
       * 동형모의고사를 지문별로 묶으면 문항 차례가 바뀐다. 문항에는 원래 시험지 번호(9, 서술 2 …)가, 묶음 머리에는
       * 새 차례 번호([1~3])가 찍혀 서로 어긋났다(윌링 2026-12-01 「1지문 다문항 번호 배치가 비정상」).
       * 바뀐 차례대로 객관식 1, 2 … · 서술형 따로 다시 매기고, 머리도 그 번호로 쓴다. 해설지·한글 파일도 같은 번호.
       */
      if (examMeta) {
        const subjPrefix =
          shown.map((q) => String(q.item_no ?? "").trim()).find((no) => no && !/^\d+$/.test(no))?.replace(/\d+\s*$/, "").trim() || "서술";
        let o = 0;
        let sj = 0;
        const out = items.map((it) =>
          it.kind === "q"
            ? { ...it, q: { ...it.q, item_no: isSubjectiveKey(it.q.option_key) ? `${subjPrefix} ${++sj}` : String(++o) } }
            : it
        );
        for (let i = 0; i < out.length; i++) {
          const it = out[i]!;
          if (it.kind !== "set") continue;
          const nos: string[] = [];
          for (let k = i + 1; k < out.length && out[k]!.kind === "q"; k++) nos.push((out[k] as { q: QuestionRow }).q.item_no ?? "");
          const n = setSizes.get(it.id) ?? nos.length;
          const run = nos.slice(0, n);
          if (run.length) out[i] = { ...it, head: `[${run[0]}~${run[run.length - 1]}] 다음 글을 읽고, 물음에 답하시오.` };
        }
        return out;
      }
      return items;
    }
    if (printLayout !== "byType") {
      return (spread ? spreadByPassage(shown) : shown).map((q, i) => ({
        kind: "q" as const,
        id: q.id,
        q,
        num: i + 1,
      }));
    }
    const groups = groupQuestionsByPrintType(shown, typeOrder);
    const items: DisplayItem[] = [];
    let num = 1;
    for (const g of groups) {
      // 유형 안에서만 벌린다(유형 묶음과 유형별 쪽 나눔은 그대로)
      for (const q of spread ? spreadByPassage(g.items) : g.items) {
        items.push({ kind: "q", id: q.id, q, num });
        num++;
      }
    }
    return items;
  }, [shown, printLayout, mode, passageSources, branding.hideOrigin, typeOrder, spreadPassages, examMeta]);

  /** 유형별: 각 유형 구간 [start, end) — 새 페이지 강제용 */
  const typeRanges = useMemo(() => {
    if (printLayout !== "byType" || shown.length === 0) return [];
    const groups = groupQuestionsByPrintType(shown, typeOrder);
    const ranges: { start: number; end: number; label: string }[] = [];
    let start = 0;
    for (const g of groups) {
      const end = start + g.items.length;
      ranges.push({ start, end, label: g.label });
      start = end;
    }
    return ranges;
  }, [shown, printLayout, typeOrder]);

  useEffect(() => {
    if (displayItems.length === 0) {
      setPages([]);
      return;
    }

    const run = () => {
      const root = measureRef.current;
      if (!root) return;
      // offsetHeight로 잰다. getBoundingClientRect는 화면 배율(CSS zoom)이 곱해진 값이라,
      // 최종통합자료 미리보기(60%) 안에서는 문항이 실제보다 작게 재어져 한 쪽에 너무 많이
      // 담기고 인쇄에서 아래가 잘렸다.
      const heights = displayItems.map((item) => {
        const el = root.querySelector<HTMLElement>(
          `[data-measure-q="${item.id}"]`
        );
        return el ? el.offsetHeight + 1 : 40;
      });

      const mmToPx = (mm: number) => (mm * 96) / 25.4;
      // 학교 시험지 양식: 첫 쪽은 머리·안내 상자가 크고, 다음 쪽은 머리 없이 한 줄
      const quickRows = Math.ceil(displayItems.filter((it) => it.kind === "q").length / 10);
      const firstColMax = mmToPx(
        mockAnswers ? 258 - (30 + 7 + quickRows * 2 * 6.4) : designStyle === "school" ? 206 : 232
      );
      const nextColMax = mmToPx(designStyle === "school" ? 258 : 240);

      /**
       * 한 단보다 긴 문항의 부분 높이: 측정용 문항을 복제해 머리·꼬리·지문 조각을 덜어 낸 뒤 잰다.
       * 실제 쪽의 부분(QuestionBlock part)과 같은 모양이 되게 덜어 낸다.
       */
      const measureEls = displayItems.map((item) =>
        root.querySelector<HTMLElement>(`[data-measure-q="${item.id}"]`)
      );
      const unitCount = (i: number) =>
        measureEls[i]?.querySelectorAll("[data-qg-u]").length ?? 0;
      const measurePart = (i: number, from: number, to: number, first: boolean, last: boolean) => {
        const src = measureEls[i];
        if (!src) return Infinity;
        const clone = src.cloneNode(true) as HTMLElement;
        clone.removeAttribute("data-measure-q");
        if (!first) {
          clone.querySelectorAll("[data-qg-head]").forEach((el) => el.remove());
          const card = clone.querySelector(".qg-print-card");
          if (card) {
            const label = document.createElement("p");
            label.className = "qg-print-cont-label";
            label.textContent = "00번 지문 이어서";
            card.prepend(label);
          }
        }
        if (!last) {
          clone.querySelectorAll("[data-qg-tail]").forEach((el) => el.remove());
          clone.querySelector(".qg-print-card")?.classList.add("qg-print-card-cont");
        }
        clone.querySelectorAll<HTMLElement>("[data-qg-u]").forEach((el) => {
          const u = Number(el.dataset.qgU);
          if (u < from || u >= to) el.remove();
        });
        clone.querySelectorAll("[data-qg-para]").forEach((p) => {
          if (!p.querySelector("[data-qg-u]")) p.remove();
        });
        root.appendChild(clone);
        const h = clone.offsetHeight + 1;
        clone.remove();
        return h;
      };
      const split = {
        unitCount,
        fit: (i: number, from: number, first: boolean, maxPx: number) => {
          const n = unitCount(i);
          const whole = measurePart(i, from, n, first, true);
          if (whole <= maxPx) return { to: n, height: whole };
          // 끝 부분(보기·선택지 포함)이 다 들어가지 않으면 지문만 들어가는 만큼 싣는다.
          let lo = from + 1;
          let hi = n - 1;
          if (lo > hi) return { to: from, height: 0 };
          const firstH = measurePart(i, from, lo, first, false);
          if (firstH > maxPx) return { to: from, height: 0 };
          let best = { to: lo, height: firstH };
          while (lo < hi) {
            const mid = Math.floor((lo + hi + 1) / 2);
            const h = measurePart(i, from, mid, first, false);
            if (h <= maxPx) {
              best = { to: mid, height: h };
              lo = mid;
            } else {
              hi = mid - 1;
            }
          }
          // 옆 단에 지문 한 문장만 달랑 남으면 끊긴 자리가 어색하다. 한 문장을 더 넘긴다.
          if (n - best.to === 1 && best.to - from >= 2) {
            const to = best.to - 1;
            return { to, height: measurePart(i, from, to, first, false) };
          }
          return best;
        },
      };
      const paginate = (slice: number[], offset: number, firstColumnMaxPx: number) =>
        paginatePrintPieces(
          slice,
          {
            firstColumnMaxPx,
            nextColumnMaxPx: nextColMax,
            questionGapPx: QUESTION_GAP_PX,
            columnSafetyPx: COLUMN_SAFETY_PX,
            // 이미 문항이 있는 단에 1/3도 안 남았으면 긴 문항은 다음 단에서 시작한다.
            minStartPx: nextColMax / 3,
            wholeItems: designStyle === "school",
          },
          {
            unitCount: (i) => split.unitCount(i + offset),
            fit: (i, from, first, maxPx) => split.fit(i + offset, from, first, maxPx),
          }
        )
          .filter((p) => p.left.length > 0 || p.right.length > 0)
          .map((p) => {
            const shift = (list: PrintPiece[]) =>
              list.map((piece) => ({ ...piece, item: piece.item + offset }));
            return { left: shift(p.left), right: shift(p.right) };
          });

      if (printLayout === "byType" && typeRanges.length > 0) {
        const all: SheetPage[] = [];
        const bannerReservePx = mmToPx(8); // 유형 소제목 배너
        let isDocFirstSection = true;
        for (const range of typeRanges) {
          if (range.end <= range.start) continue;
          const slice = heights.slice(range.start, range.end);
          const layouts = paginate(
            slice,
            range.start,
            (isDocFirstSection ? firstColMax : nextColMax) - bannerReservePx
          );
          layouts.forEach((layout, i) => {
            all.push({
              sectionLabel: i === 0 ? range.label : undefined,
              left: layout.left,
              right: layout.right,
            });
          });
          isDocFirstSection = false;
        }
        setPages(all);
        return;
      }

      setPages(paginate(heights, 0, firstColMax));
    };

    const t = window.setTimeout(run, 50);
    void document.fonts?.ready?.then(() => {
      window.setTimeout(run, 30);
    });
    // 도표 그림이 늦게 들어오면 높이가 달라지므로 다 들어온 뒤 한 번 더 잰다(그림 없는 작업은 그대로)
    let imgAlive = true;
    const pendingImgs = [...(measureRef.current?.querySelectorAll<HTMLImageElement>(".qg-print-fig img") ?? [])].filter((im) => !im.complete);
    if (pendingImgs.length) {
      void Promise.all(pendingImgs.map((im) => new Promise((r) => { im.addEventListener("load", r, { once: true }); im.addEventListener("error", r, { once: true }); }))).then(() => {
        if (imgAlive) window.setTimeout(run, 30);
      });
    }
    return () => {
      imgAlive = false;
      window.clearTimeout(t);
    };
  }, [
    displayItems,
    mode,
    branding.headerTitle,
    branding.headerSub,
    printLayout,
    typeRanges,
    designStyle,
    fontsTick,
  ]);

  function runPrint() {
    const prev = document.title;
    document.title = sheetTitle;
    // 레이아웃·폰트 반영 후 인쇄 (빈 미리보기 방지)
    requestAnimationFrame(() => {
      window.setTimeout(() => {
        window.print();
        window.setTimeout(() => {
          document.title = prev;
        }, 500);
      }, 50);
    });
  }

  function patchBranding(patch: Partial<PrintBranding>) {
    setBranding((prev) => ({ ...prev, ...patch }));
  }

  function resetBranding() {
    setBranding({
      headerKicker: `${academyName}${grade ? ` · ${grade}` : ""}`,
      headerTitle: title,
      headerSub: sourceDetail,
      footerLeft: academyName,
      footerRight: defaultFooterRight(title, mode),
      showLogo: true,
      hideOrigin: false,
    });
  }

  function renderHeader(compact: boolean, pageIdx: number, totalPages: number) {
    if (schoolForm && examMeta) return renderSchoolHeader(pageIdx, examMeta);
    if (mockAnswers && examMeta) return renderSchoolAnswerHeader(pageIdx, examMeta);
    return renderBrandHeader(compact, pageIdx, totalPages);
  }

  /** 학교 시험지 양식 글귀: 선생님이 고친 값 > 기본값 */
  function schoolTexts(m: SchoolExamMeta): SchoolTexts {
    const objN = displayItems.filter((it) => it.kind === "q" && !isSubjectiveKey(it.q.option_key)).length;
    const subjN = displayItems.filter((it) => it.kind === "q" && isSubjectiveKey(it.q.option_key)).length;
    const total = displayItems.reduce((acc, it) => acc + (it.kind === "q" && typeof it.q.points === "number" ? it.q.points : 0), 0);
    const out = schoolTextDefaults(m, objN, subjN, total);
    for (const f of SCHOOL_TEXT_FIELDS) {
      const v = schoolEdit[f.key];
      if (typeof v === "string") out[f.key] = v;
    }
    return out;
  }

  /** 한글 파일(.hwpx) 받기 — 화면과 같은 글귀·문항 차례로 브라우저에서 바로 만든다(선생님 2026-11-24 「hwp만」) */
  async function downloadHwpx(m: SchoolExamMeta) {
    const t = schoolTexts(m);
    let objI = 0;
    const items: MockHwpxItem[] = displayItems.flatMap((it) => {
      if (it.kind !== "q") return [];
      const q = it.q;
      const sj = isSubjectiveKey(q.option_key);
      if (!sj) objI++;
      const no = String(q.item_no ?? "").trim();
      const label = /^\d+$/.test(no) ? `${no}.` : no ? `[${no}]` : sj ? "[서답형]" : `${objI}.`;
      const qt = cleanQuestionText(q.question_text ?? "").trim();
      const inlineChoices = q.question_type === "sentence_insertion" || q.question_type === "irrelevant_sentence";
      return [
        {
          label,
          stem: q.instruction,
          points: q.points,
          subjective: sj,
          given: q.question_type === "sentence_insertion" ? q.given_sentence || qt : undefined,
          passage: questionPassage(q),
          extra: q.question_type === "sentence_insertion" ? undefined : qt,
          choices: inlineChoices ? [] : (q.choices ?? []).map((c) => String(c.text ?? "")),
        },
      ];
    });
    /*
     * 이어진 문항의 지문이 글자까지 같으면 학교 시험지처럼 「[3~5] 다음 글을 읽고, 물음에 답하시오.」 아래에
     * 지문을 한 번만 찍는다(선생님 2026-11-25 — 같은 지문 문항이 다른 문항 지문에서 답을 보여 주던 문제를
     * 한 지문에 표시를 모아 풀기로 했다). 지문이 다르면 예전처럼 문항마다 찍는다.
     */
    // 같은 지문의 표시형 문항(어법·빈칸 …)은 표시를 겹친 지문 하나로 — 웹 인쇄와 같은 묶음
    const qsForRuns = displayItems.flatMap((it) => (it.kind === "q" ? [it.q] : []));
    const covered = new Set<number>();
    for (const run of mockSharedRuns(qsForRuns)) {
      const nums = items.slice(run.start, run.end).map((x) => x.label.replace(/[.[\]]/g, "").trim());
      items[run.start] = { ...items[run.start]!, passage: run.passage, groupHead: `[${nums[0]}~${nums[nums.length - 1]}] 다음 글을 읽고, 물음에 답하시오.` };
      for (let k = run.start; k < run.end; k++) {
        covered.add(k);
        if (k > run.start) items[k] = { ...items[k]!, passage: undefined };
        items[k] = { ...items[k]!, stem: setPassageStem(items[k]!.stem) };
      }
    }
    const normP = (t?: string) => (t ?? "").replace(/\s+/g, " ").trim();
    for (let i = 0; i < items.length; ) {
      if (covered.has(i)) {
        i++;
        continue;
      }
      const pass = normP(items[i]!.passage);
      let j = i + 1;
      // 삽입 문항도 묶음에 든다 — 주어진 문장 상자는 그 문항 발문 아래에 찍힌다(4차 2026-11-26)
      while (pass && j < items.length && !covered.has(j) && normP(items[j]!.passage) === pass) j++;
      if (j - i >= 2) {
        const nums = items.slice(i, j).map((x) => x.label.replace(/[.[\]]/g, "").trim());
        items[i] = { ...items[i]!, groupHead: `[${nums[0]}~${nums[nums.length - 1]}] 다음 글을 읽고, 물음에 답하시오.` };
        for (let k = i; k < j; k++) items[k] = { ...items[k]!, ...(k > i ? { passage: undefined } : {}), stem: setPassageStem(items[k]!.stem) };
      }
      i = j;
    }
    // 묶음 밖에서 자기 지문을 따로 찍는 문항은 「윗글의」 → 「다음 글의」(화면 QuestionBlock 과 같게)
    for (let k = 0; k < items.length; k++) {
      if (items[k]!.passage && !items[k]!.groupHead) items[k] = { ...items[k]!, stem: ownPassageStem(items[k]!.stem) };
    }
    // 지문 속 도표 그림([[FIG:주소]])은 받아서 한글 파일 안에 넣는다 — 표시가 없으면 아무것도 받지 않는다
    const figures = await loadMockFigures(items);
    const bytes = buildMockHwpx({
      figures,
      t1: t.t1,
      title: [t.gradeBadge, t.subject].filter((x) => x.trim()).join("  "),
      left: t.left,
      nameLine: t.nameLine,
      notice: t.notice.split("\n"),
      footLeft: t.footLeft,
      items,
      closing: "※ 확인 사항 — 답안지에 표기한 답과 문제지의 답이 같은지 확인하시오.",
    });
    const blob = new Blob([bytes as BlobPart], { type: "application/hwp+zip" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${(t.subject || "동형모의고사").replace(/[\\/:*?"<>|]/g, "")}${m.round ? `_${m.round}회` : ""}.hwpx`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  /**
   * 해설지 한글 파일(.hwpx) — 문제지와 같은 머리(맨 위 줄은 「정답 및 해설」), 빠른 정답 표, 문항마다 정답·해설.
   * 윌링 2026-12-01 「해설지도 한글(HWP) 파일로 다운로드」.
   */
  function downloadAnswerHwpx(m: SchoolExamMeta) {
    const t = schoolTexts(m);
    let objI = 0;
    const qs = displayItems.flatMap((it) => (it.kind === "q" ? [it.q] : []));
    const labelOf = (q: QuestionRow) => {
      const sj = isSubjectiveKey(q.option_key);
      if (!sj) objI++;
      const no = String(q.item_no ?? "").trim();
      return no || (sj ? "서답형" : String(objI));
    };
    const labels = qs.map(labelOf);
    const items: MockHwpxItem[] = qs.map((q, i) => ({
      label: /^\d+$/.test(labels[i]!) ? `${labels[i]}.` : `[${labels[i]}]`,
      stem: "",
      answer: formatAnswer(q.correct_answer),
      explanation: String(q.explanation ?? ""),
    }));
    const bytes = buildMockHwpx({
      t1: t.t1.replace(/\s*문제지\s*$/, "") + " 정답 및 해설",
      title: [t.gradeBadge, t.subject].filter((x) => x.trim()).join("  "),
      left: "",
      nameLine: "",
      notice: [],
      footLeft: t.footLeft,
      items,
      answerKey: { quick: qs.map((q, i) => ({ label: labels[i]!, ans: quickAnswerText(q.correct_answer) })) },
    });
    const blob = new Blob([bytes as BlobPart], { type: "application/hwp+zip" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${(t.subject || "동형모의고사").replace(/[\\/:*?"<>|]/g, "")}${m.round ? `_${m.round}회` : ""}_해설지.hwpx`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  function renderSchoolHeader(pageIdx: number, m: SchoolExamMeta) {
    const t = schoolTexts(m);
    if (pageIdx > 0)
      return (
        <header className="qg-school-runhead">
          <span>{t.runLeft}</span>
          <span>{t.runRight}</span>
        </header>
      );
    return (
      <header className="qg-school-head">
        <div className="qg-school-box">
          {t.t1 ? <p className="qg-school-t1">{t.t1}</p> : null}
          <div className="qg-school-t2">
            {t.gradeBadge ? <span className="qg-school-grade">{t.gradeBadge}</span> : <span />}
            <h1>{t.subject}</h1>
            <span />
          </div>
          <div className="qg-school-t3">
            <span>{t.left}</span>
            <span style={{ whiteSpace: "pre" }}>{t.nameLine}</span>
          </div>
        </div>
        {t.notice.trim() ? (
          <div className="qg-school-note">
            {t.notice
              .split("\n")
              .filter((l) => l.trim())
              .map((l, i) => (
                <p key={i}>{l}</p>
              ))}
          </div>
        ) : null}
      </header>
    );
  }

  /** 동형모의고사 해설지 머리 — 한글 해설지와 같이 「… 정답 및 해설」 상자 + 학교 동형모의고사 제목 + 빠른 정답 표 */
  function renderSchoolAnswerHeader(pageIdx: number, m: SchoolExamMeta) {
    const t = schoolTexts(m);
    if (pageIdx > 0)
      return (
        <header className="qg-school-runhead">
          <span>{t.runLeft}</span>
          <span>{t.runRight}</span>
        </header>
      );
    return (
      <header className="qg-school-head">
        <div className="qg-school-box">
          <p className="qg-school-t1">{`${t.t1.replace(/\s*문제지\s*$/, "")} 정답 및 해설`.trim()}</p>
          <div className="qg-school-t2">
            <span />
            <h1>{t.subject}</h1>
            <span />
          </div>
        </div>
        <p className="qg-school-quick-label">빠른 정답</p>
        <QuickAnswerTable
          items={displayItems.flatMap((it) =>
            it.kind === "q" ? [{ num: it.num, label: it.q.item_no?.trim() || undefined, ans: quickAnswerText(it.q.correct_answer) }] : []
          )}
        />
      </header>
    );
  }

  function renderBrandHeader(compact: boolean, pageIdx: number, totalPages: number) {
    /*
     * 보기 단어 QR 은 생성 묶음에 딸린 것이라, 골라 묶은 시험지에는 걸지 않는다.
     * (jobId 가 빈 채로 주소를 만들면 열리지 않는 고리가 된다)
     */
    const showVocabQr =
      mode === "exam" &&
      !compact &&
      pageIdx === 0 &&
      questions.length > 0 &&
      !preloaded &&
      (!setId || Boolean(vocabSetId));
    return (
      <header
        className={`qg-print-header ${compact ? "qg-print-header-compact" : ""} ${
          mode === "answers" ? "qg-print-header-answer-sheet" : ""
        } ${showVocabQr ? "qg-print-header-with-qr" : ""}`}
      >
        <div className="qg-print-header-main">
          {branding.showLogo && logoSrc && (
            <div className="qg-print-logo-box">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={logoSrc}
                alt={academyName}
                className="qg-print-logo-img"
              />
            </div>
          )}
          <div className="qg-print-header-text">
            {branding.headerKicker && (
              <p className="qg-print-kicker">{branding.headerKicker}</p>
            )}
            {!compact && branding.headerTitle && (
              <h1 className="qg-print-title">{branding.headerTitle}</h1>
            )}
            {!compact && !branding.hideOrigin && branding.headerSub && (
              <p className="qg-print-sub">{branding.headerSub}</p>
            )}
            {bannerNo && !compact && !branding.hideOrigin && mode === "exam" && (
              <p className="qg-print-banner">┃3월 {bannerNo}번┃</p>
            )}
            {compact && branding.headerTitle && (
              <p className="qg-print-title qg-print-title-sm">
                {branding.headerTitle}
              </p>
            )}
          </div>
        </div>
        <div className="qg-print-header-aside">
          <div className="qg-print-header-aside-row">
            <div className="qg-print-header-aside-meta">
              <p className="qg-print-meta">
                {questions.length}문항{" "}
                <span className="qg-print-page-no">
                  {pageIdx + 1}/{totalPages}
                </span>
              </p>
            </div>
            {showVocabQr ? (
              <div className="qg-print-vocab-qr">
                <ListeningPrintQrCode
                  url={
                    vocabSetId
                      ? buildExamVocabUrl(vocabSetId)
                      : buildExamVocabUrlForJob(jobId)
                  }
                  sizePx={88}
                />
                <p className="qg-print-vocab-qr-label">
                  보기 단어
                  <br />
                  학습 QR
                </p>
              </div>
            ) : null}
          </div>
        </div>
      </header>
    );
  }

  function renderFooter(pageIdx: number) {
    if ((schoolForm || mockAnswers) && examMeta)
      return (
        <footer className="qg-school-foot">
          <span>{schoolTexts(examMeta).footLeft}</span>
          <span className="qg-school-pno">{pageIdx + 1} / {sheetPages.length}</span>
          {schoolTexts(examMeta).check && !mockAnswers ? <span className="qg-school-chk">{schoolTexts(examMeta).check}</span> : <span />}
        </footer>
      );
    return (
      <footer className="qg-print-footer">
        <div className="qg-print-footer-left">
          {branding.showLogo && logoSrc && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logoSrc}
              alt=""
              className="qg-print-footer-logo"
            />
          )}
          <span>{branding.footerLeft || academyName}</span>
        </div>
        {/* 최종통합자료에 끼울 때는 통합자료가 교재 전체 쪽번호를 찍는다 — 두 번호가 겹치지 않게 뺀다 */}
        <span className="qg-print-footer-page">{embedded ? "" : `- ${pageIdx + 1} -`}</span>
        <span className="qg-print-footer-right">
          {branding.footerRight || "영어 변형문제"}
        </span>
      </footer>
    );
  }

  if (error) return <p className="p-6 text-red-600">{error}</p>;

  const sheetPages =
    pages.length > 0
      ? pages
      : displayItems.length > 0
        ? [
            {
              left: displayItems.map((_, i): PrintPiece => ({ item: i })),
              right: [] as PrintPiece[],
            },
          ]
        : [];

  function renderDisplayItem(item: DisplayItem | undefined, part?: PrintPiecePart) {
    if (!item) return null;
    if (item.kind === "set") {
      return <SetPassageBlock head={item.head} passage={item.passage} source={item.source} part={part} />;
    }
    return mode === "exam" ? (
      <QuestionBlock
        q={item.q}
        index={item.num}
        part={part}
        hidePassage={item.hidePassage}
        passageSource={
          branding.hideOrigin || item.hidePassage || schoolForm ? undefined : passageSources[item.q.passage_id ?? ""]
        }
      />
    ) : (
      <AnswerBlock q={item.q} index={item.num} part={part} school={mockForm} />
    );
  }

  function renderPiece(piece: PrintPiece) {
    const item = displayItems[piece.item];
    return (
      <div key={`${item?.id ?? piece.item}:${piece.part?.from ?? "all"}`}>
        {renderDisplayItem(item, piece.part)}
      </div>
    );
  }

  /** 측정 영역과 인쇄 쪽들. 최종통합자료에 끼워 넣을 때(embedded)도 같은 모양을 쓴다. */
  const printBody = (
    <>
          {designStyle !== "base" ? <link rel="stylesheet" href={DESIGN_FONTS_HREF} /> : null}
          {designStyle === "school" ? <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Serif+KR:wght@400;700;900&family=Tinos:ital,wght@0,400;0,700;1,400;1,700&display=swap" /> : null}
          <div
            ref={measureRef}
            aria-hidden
            className={`qg-print-measure font-print no-print ${designClass(designStyle)} ${mdClass}`}
            style={{ width: `${COL_WIDTH_MM}mm` }}
          >
            {displayItems.map((item) => (
              <div key={item.id} data-measure-q={item.id}>
                {renderDisplayItem(item)}
              </div>
            ))}
          </div>

          <div
            id="qg-print-root"
            className={`max-w-[210mm] px-4 py-6 print:mx-0 print:max-w-none print:px-0 print:py-0 ${designClass(designStyle)} ${mdClass}`}
          >
            {mode === "answers" && !embedded && !mockAnswers ? (
              // 해설지 맨 앞 「빠른 정답」(리얼영어 시험지 모양, 2026-11-23). 쪽 나눔 계산과 엇갈리지 않게 따로 한 쪽.
              <article className="qg-print-page qg-print-sheet qg-print-page-break">
                {renderHeader(false, 0, sheetPages.length)}
                <div className="qg-print-type-banner">
                  <p className="qg-print-type-banner-title">빠른 정답</p>
                </div>
                <QuickAnswerTable
                  items={displayItems.flatMap((it) =>
                    // 동형모의고사는 시험지 번호(서술 1 …)로
                    it.kind === "q" ? [{ num: it.num, label: it.q.item_no?.trim() || undefined, ans: quickAnswerText(it.q.correct_answer) }] : []
                  )}
                />
              </article>
            ) : null}
            {sheetPages.map((page, pageIdx) => (
              <article
                key={pageIdx}
                className={`qg-print-page qg-print-sheet ${
                  pageIdx < sheetPages.length - 1
                    ? "qg-print-page-break"
                    : "qg-print-page-last"
                }`}
              >
                {renderHeader(pageIdx > 0, pageIdx, sheetPages.length)}
                {page.sectionLabel ? (
                  <div className="qg-print-type-banner">
                    <p className="qg-print-type-banner-title">
                      {page.sectionLabel}
                    </p>
                  </div>
                ) : null}
                <div className="qg-print-cols">
                  <div className="qg-print-col">
                    {page.left.map(renderPiece)}
                  </div>
                  <div className="qg-print-col qg-print-col-right">
                    {page.right.map(renderPiece)}
                  </div>
                </div>
                {renderFooter(pageIdx)}
              </article>
            ))}
          </div>
    </>
  );

  if (embedded) return <div className="relative">{printBody}</div>;

  return (
    <div className="qg-print-app min-h-screen bg-slate-200 print:min-h-0 print:bg-white">
      <div className="flex min-h-screen print:block print:min-h-0">
        <aside className="no-print sticky top-0 flex h-screen w-[min(100%,320px)] shrink-0 flex-col gap-3 overflow-y-auto border-r border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Link
              href={backHref}
              className="text-sm text-slate-700 hover:underline"
            >
              ← 뒤로
            </Link>
            <Button type="button" onClick={runPrint}>
              인쇄
            </Button>
          </div>
          <div className="flex flex-col gap-1">
            <Button
              type="button"
              variant="secondary"
              disabled={!!pdf.busy}
              onClick={() =>
                void pdf.save(
                  mode === "answers" ? "해설지" : "문제지",
                  collectPrintPages(document.getElementById("qg-print-root"), ".qg-print-sheet"),
                  [branding.headerTitle || title]
                )
              }
            >
              PDF로 저장 ({mode === "answers" ? "해설지" : "문제지"})
            </Button>
            {pdf.status ? (
              <p className={`text-[11px] font-semibold ${pdf.busy ? "text-brand-700" : "text-rose-600"}`}>{pdf.status}</p>
            ) : null}
          </div>

          <div className="flex flex-col gap-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              보기 전환
            </p>
            <Link
              href={`${printBaseHref}/print?mode=exam${printLayout === "byType" ? "&layout=byType" : ""}`}
              className={`rounded-lg px-3 py-2 text-xs font-semibold ${
                mode === "exam"
                  ? "bg-brand-700 text-white"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              문제지
            </Link>
            <Link
              href={`${printBaseHref}/print?mode=answers`}
              className={`rounded-lg px-3 py-2 text-xs font-semibold ${
                mode === "answers"
                  ? "bg-brand-700 text-white"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              해설지
            </Link>
          </div>

          {mode === "exam" && (
            <div className="flex flex-col gap-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                출력 방식
              </p>
              <button
                type="button"
                className={`rounded-lg px-3 py-2 text-left text-xs font-semibold ${
                  printLayout === "mixed"
                    ? "bg-brand-700 text-white"
                    : "border border-slate-200 bg-white text-slate-700"
                }`}
                onClick={() => setPrintLayout("mixed")}
              >
                종합해서 출력
              </button>
              <button
                type="button"
                className={`rounded-lg px-3 py-2 text-left text-xs font-semibold ${
                  printLayout === "byType"
                    ? "bg-brand-700 text-white"
                    : "border border-slate-200 bg-white text-slate-700"
                }`}
                onClick={() => setPrintLayout("byType")}
              >
                유형별 출력
              </button>
              <button
                type="button"
                className={`rounded-lg px-3 py-2 text-left text-xs font-semibold ${
                  printLayout === "byPassage"
                    ? "bg-brand-700 text-white"
                    : "border border-slate-200 bg-white text-slate-700"
                }`}
                onClick={() => setPrintLayout("byPassage")}
              >
                지문 순서로 한 바퀴
              </button>
              <button
                type="button"
                className={`rounded-lg px-3 py-2 text-left text-xs font-semibold ${
                  printLayout === "bySet"
                    ? "bg-brand-700 text-white"
                    : "border border-slate-200 bg-white text-slate-700"
                }`}
                onClick={() => setPrintLayout("bySet")}
              >
                지문별 묶음 (지문 한 번 + 여러 문항)
              </button>
              <label className="mt-1 flex items-start gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs">
                <input
                  type="checkbox"
                  checked={spreadPassages}
                  onChange={(e) => chooseSpread(e.target.checked)}
                  className="mt-0.5 h-3.5 w-3.5 accent-brand-600"
                />
                <span>
                  <span className="font-semibold text-slate-800">같은 지문 겹치지 않게</span>
                  <span className="block text-[11px] leading-snug text-slate-500">
                    같은 지문 문항을 떨어뜨려 한 쪽에서 서로 힌트가 되지 않게 해요. 지문별 묶음에서는 지문을 바꾼
                    문항(무관한 문장·삽입·순서 등)을 뒤의 개별 문항으로 옮겨요.
                  </span>
                </span>
              </label>
            </div>
          )}

          {typeGroups.length > 1 ? (
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  낼 유형 · 순서
                </p>
                <div className="flex gap-2">
                  {typeOrder.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => chooseTypeOrder([])}
                      className="text-[11px] font-semibold text-brand-700 hover:underline"
                    >
                      기본 순서로
                    </button>
                  ) : null}
                  {offTypes.size > 0 ? (
                    <button
                      type="button"
                      onClick={() => setOffTypes(new Set())}
                      className="text-[11px] font-semibold text-brand-700 hover:underline"
                    >
                      다 켜기
                    </button>
                  ) : null}
                </div>
              </div>
              <div className="space-y-1">
                {typeGroups.map((t, ti) => {
                  const on = !offTypes.has(t.code);
                  return (
                    <label
                      key={t.code}
                      draggable
                      onDragStart={(e) => {
                        setDragFrom(ti);
                        e.dataTransfer.effectAllowed = "move";
                      }}
                      onDragOver={(e) => {
                        if (dragFrom === null) return;
                        e.preventDefault();
                        if (dragOver !== ti) setDragOver(ti);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (dragFrom !== null) moveTypeTo(dragFrom, ti);
                        setDragFrom(null);
                        setDragOver(null);
                      }}
                      onDragEnd={() => {
                        setDragFrom(null);
                        setDragOver(null);
                      }}
                      title="끌어서 원하는 자리에 놓을 수 있습니다"
                      className={`flex cursor-grab items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
                        dragOver === ti && dragFrom !== ti
                          ? "border-brand-500 ring-2 ring-brand-200"
                          : "border-slate-200"
                      } ${dragFrom === ti ? "opacity-40" : ""} ${on ? "bg-white" : "bg-slate-100 text-slate-400"}`}
                    >
                      <span aria-hidden className="shrink-0 select-none text-slate-300">⋮⋮</span>
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={() =>
                          setOffTypes((p) => {
                            const next = new Set(p);
                            if (next.has(t.code)) next.delete(t.code);
                            else next.add(t.code);
                            return next;
                          })
                        }
                        className="h-3.5 w-3.5 accent-brand-600"
                      />
                      <span className="min-w-0 flex-1 truncate font-semibold">{t.label}</span>
                      <span className="shrink-0 tabular-nums text-slate-400">{t.n}</span>
                      <span className="flex shrink-0 gap-0.5">
                        <button
                          type="button"
                          aria-label={`${t.label} 위로`}
                          disabled={ti === 0}
                          onClick={(e) => {
                            e.preventDefault();
                            moveTypeTo(ti, ti - 1);
                          }}
                          className="rounded px-1 text-[10px] text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                        >
                          ▲
                        </button>
                        <button
                          type="button"
                          aria-label={`${t.label} 아래로`}
                          disabled={ti === typeGroups.length - 1}
                          onClick={(e) => {
                            e.preventDefault();
                            moveTypeTo(ti, ti + 1);
                          }}
                          className="rounded px-1 text-[10px] text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                        >
                          ▼
                        </button>
                      </span>
                    </label>
                  );
                })}
              </div>
              {offTypes.size > 0 ? (
                <p className="text-[11px] text-slate-500">
                  {shown.length}문항만 냅니다 (전체 {questions.length}문항).
                </p>
              ) : null}
            </div>
          ) : null}

          {mockForm ? null : <MaterialDesignPicker value={md} onChange={chooseMd} />}

          {mode === "answers" && examMeta ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <button
                type="button"
                className="flex w-full items-center justify-center rounded-lg bg-brand-600 px-3 py-2 text-sm font-semibold text-white hover:bg-brand-700"
                onClick={() => downloadAnswerHwpx(examMeta)}
              >
                한글 파일로 받기 (해설지 .hwpx)
              </button>
              <p className="mt-1 text-[11px] leading-snug text-slate-500">빠른 정답 표와 문항별 정답·해설이 들어갑니다. 제목은 문제지에서 고친 글귀를 따릅니다.</p>
            </div>
          ) : null}

          {schoolForm && examMeta ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slate-700">학교 시험지 양식 글귀</p>
                {rawTotal > 0 && rawTotal !== 100 ? (
                  <label className="flex items-center gap-1.5 text-xs text-slate-700">
                    <input type="checkbox" checked={scaleTo100} onChange={(e) => setScaleTo100(e.target.checked)} />
                    배점 100점으로 환산 <span className="text-slate-500">(지금 합 {rawTotal}점)</span>
                  </label>
                ) : null}
                <button
                  type="button"
                  className="text-xs text-brand-700 hover:underline"
                  onClick={() => {
                    setSchoolEdit({});
                    try {
                      localStorage.removeItem(schoolEditKey);
                    } catch {
                      /* ignore */
                    }
                  }}
                >
                  기본값으로
                </button>
              </div>
              <div className="grid gap-2">
                {SCHOOL_TEXT_FIELDS.map((f) => {
                  const t = schoolTexts(examMeta);
                  return (
                    <label key={f.key} className="block text-xs text-slate-600">
                      {f.label}
                      {f.multi ? (
                        <textarea
                          className="ui-input mt-1 py-1.5 text-sm"
                          rows={5}
                          value={t[f.key]}
                          onChange={(e) => patchSchoolEdit({ [f.key]: e.target.value })}
                        />
                      ) : (
                        <input
                          className="ui-input mt-1 py-1.5 text-sm"
                          value={t[f.key]}
                          onChange={(e) => patchSchoolEdit({ [f.key]: e.target.value })}
                        />
                      )}
                    </label>
                  );
                })}
              </div>
              <p className="mt-2 text-[11px] leading-snug text-slate-500">비운 칸은 인쇄에서 빠집니다. 이 시험지에만 저장됩니다.</p>
              <button
                type="button"
                className="mt-3 flex w-full items-center justify-center rounded-lg bg-brand-600 px-3 py-2 text-sm font-semibold text-white hover:bg-brand-700"
                onClick={() => void downloadHwpx(examMeta)}
              >
                한글 파일로 받기 (.hwpx)
              </button>
              <p className="mt-1 text-[11px] leading-snug text-slate-500">한글에서 바로 열고 고칠 수 있습니다. 위 글귀가 그대로 들어갑니다.</p>
            </div>
          ) : null}
          <div className={`rounded-xl border border-slate-200 bg-slate-50 p-3${schoolForm ? " hidden" : ""}`}>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-700">
                머릿말 · 꼬릿말
              </p>
              <button
                type="button"
                className="text-xs text-brand-700 hover:underline"
                onClick={resetBranding}
              >
                기본값으로
              </button>
            </div>
            <div className="grid gap-2">
              <label className="block text-xs text-slate-600">
                머릿말 상단
                <input
                  className="ui-input mt-1 py-1.5 text-sm"
                  value={branding.headerKicker}
                  onChange={(e) =>
                    patchBranding({ headerKicker: e.target.value })
                  }
                  placeholder={academyName}
                />
              </label>
              <label className="block text-xs text-slate-600">
                머릿말 제목
                <input
                  className="ui-input mt-1 py-1.5 text-sm"
                  value={branding.headerTitle}
                  onChange={(e) =>
                    patchBranding({ headerTitle: e.target.value })
                  }
                  placeholder="자료 제목"
                />
              </label>
              <label className="block text-xs text-slate-600">
                머릿말 부제
                <input
                  className="ui-input mt-1 py-1.5 text-sm"
                  value={branding.headerSub}
                  onChange={(e) => patchBranding({ headerSub: e.target.value })}
                  placeholder="출처·설명"
                />
              </label>
              <label className="block text-xs text-slate-600">
                꼬릿말 왼쪽
                <input
                  className="ui-input mt-1 py-1.5 text-sm"
                  value={branding.footerLeft}
                  onChange={(e) =>
                    patchBranding({ footerLeft: e.target.value })
                  }
                  placeholder={academyName}
                />
              </label>
              <label className="block text-xs text-slate-600">
                꼬릿말 오른쪽
                <input
                  className="ui-input mt-1 py-1.5 text-sm"
                  value={branding.footerRight}
                  onChange={(e) =>
                    patchBranding({ footerRight: e.target.value })
                  }
                  placeholder="영어 변형문제"
                />
              </label>
            </div>
            <label className="mt-2 flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={branding.showLogo}
                onChange={(e) => patchBranding({ showLogo: e.target.checked })}
              />
              학원 로고 표시
            </label>
            <label className="mt-2 flex items-start gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                className="mt-0.5"
                checked={branding.hideOrigin}
                onChange={(e) => patchBranding({ hideOrigin: e.target.checked })}
              />
              <span>
                출처 감추기
                <span className="mt-0.5 block text-[11px] leading-snug text-slate-500">
                  문항 번호 위의 출처와 머리말의 출처(예: 2026년 9월 고1 모의고사),
                  문항 번호 띠를 뺍니다.
                </span>
              </span>
            </label>
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          {printBody}
        </div>
      </div>
    </div>
  );
}

/** 리얼영어 서술형: 꼬리표마다 상자 하나(< 조건 >·< 보기 >·대화·개념), 끝에 답 칸 줄 */
function TaggedAnswerBoxes({ blocks }: { blocks: NonNullable<ReturnType<typeof parseTaggedAnswerBlocks>> }) {
  return (
    // 기존 서술형(제시어 배열·요약문·어법 수정)과 같은 상자 모양 — 상자 안 왼쪽 위에 <조건> 꼬리표(2026-11-23 모양 맞춤)
    <div className="qg-print-word-order">
      {blocks.sections.map((sec, i) => (
        <div key={i} className="qg-print-wo-box">
          <p className="qg-print-wo-label">&lt;{sec.tag}&gt;</p>
          <div className={`qg-print-wo-body${sec.tag === "보기" && !/^[①-⑤]/m.test(sec.body) ? " qg-print-wo-words" : ""}`}>
            {sec.body.split(/\n+/).map((line, k) => (
              <p key={k}>{renderMarkedText(line.replace(/_{3,}/g, "__________"))}</p>
            ))}
          </div>
        </div>
      ))}
      {blocks.answerLabels.map((lab) => (
        <p key={lab} className="qg-print-wo-answer-line">
          {lab} : _______________________________________________
        </p>
      ))}
    </div>
  );
}
