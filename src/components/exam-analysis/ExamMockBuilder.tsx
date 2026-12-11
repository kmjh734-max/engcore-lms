"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Icon } from "@/components/layout/NavIcon";
import { applySlotEdits, isSubjectiveOptionKey, MAX_MOCK_PASSAGES, mockUnitIndex, objectiveKeyFor, regroupSlots, scalePointsTo100, shortPassageFallback, widenWithReferences, type RefExam, type MockSlot, type MockSlotEdit } from "@/lib/exam-analysis/blueprint";
import { passageKindFromLabel } from "@/lib/exam-analysis/passage-kind";
import { reduceAnswerLeaks } from "@/lib/exam-analysis/passage-leak";
import { recommendAssignment, type PassageFeatures } from "@/lib/exam-analysis/passage-fit";
import { billingFeatureFor } from "@/lib/question-generator/billing-buckets";
import { QUESTION_TYPE_GROUPS } from "@/lib/question-generator/question-types";
import type { MaterialPassage } from "@/lib/exam-analysis/load";
import { MockPassagePickerModal, type PickedMockPassage } from "@/components/mock-passages/MockPassagePickerModal";
import { askCreditConfirm } from "@/lib/credits/confirm-store";

/*
 * 지문 이름은 출처를 앞세운다 — 선생님 요청(2026-09-30).
 * 설계도에서 어느 교과서 몇 과인지가 한눈에 보여야 한다. 출처를 안 적어 둔
 * 자료는 예전처럼 폴더·제목으로 보여 준다.
 */
function passageLabel(m: { project: string; title: string; source?: string }): string {
  const src = String(m.source ?? "").trim();
  return src ? `${src} · ${m.title}` : `${m.project} · ${m.title}`;
}

type Chosen =
  | { kind: "material"; id: string; label: string; words: number }
  | { kind: "text"; key: string; title: string; text: string };

const LV: Record<string, string> = { 하: "bg-[#f1e3c6] text-[#6b5f4b]", 중: "bg-[#f3a712] text-white", 상: "bg-[#e4572e] text-white" };

/** 동형모의고사 만들기: 시험 범위 지문을 고르고, 원래 시험의 지문 묶음마다 새 지문을 배정한다 */
export function ExamMockBuilder({
  analysisId,
  examTitle,
  slots: baseSlots,
  groupCount: examGroupCount,
  materials,
  backHref,
  generationsHref,
  pricePerQuestion,
  round,
  examVocabLevel = null,
  initialPassageIds = [],
  refExams = [],
  textbookOpen = false,
}: {
  analysisId: string;
  examTitle: string;
  slots: MockSlot[];
  groupCount: number;
  materials: MaterialPassage[];
  backHref: string;
  generationsHref: string;
  pricePerQuestion: number;
  /** 교과서 본문을 열어 준 학원인지 — 아니면 교과서 단추를 아예 안 보인다 */
  textbookOpen?: boolean;
  /** 이번에 만들 회차(이 시험으로 만든 동형모의고사 수 + 1) */
  round: number;
  /** 원래 시험지의 어휘 수준(우리 단어장 기준). 지문을 고를 때 견줘 볼 수 있게 보여 준다 */
  examVocabLevel?: string | null;
  /** 수업자료에서 골라 들어온 지문(수업자료 id) — 고른 순서대로 미리 넣어 둔다 */
  initialPassageIds?: string[];
  /** 함께 볼 기출(같은 학년 다른 분석) — 객관식·서술형 꼴을 넓힌다 */
  refExams?: (RefExam & { sameSchool: boolean })[];
}) {
  const router = useRouter();
  /*
   * 함께 볼 기출: 틀(번호·배점)은 이 시험, 유형 꼴은 여러 기출에서(선생님 2026-12-02, 12-06 객관식까지). 처음엔 아무것도 켜지 않는다(선생님 2026-12-06 「같은 학교 기출을 처음부터 체크하지는 말고」) — 기본은 이 시험 그대로.
   * 서버(mock route)도 refAnalysisIds 로 같은 widenWithReferences 를 돌려 화면과 같은 설계도로 만든다.
   */
  const [refOn, setRefOn] = useState<Set<string>>(() => new Set());
  const [refMoreOpen, setRefMoreOpen] = useState(false);
  const [refQuery, setRefQuery] = useState("");
  const refKey = [...refOn].sort().join(",");
  const slots = useMemo(
    () => widenWithReferences(baseSlots, refExams.filter((r) => refOn.has(r.id))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [baseSlots, refExams, refKey]
  );
  const [tab, setTab] = useState<"material" | "paste">(materials.length ? "material" : "paste");
  const [mockOpen, setMockOpen] = useState(false);
  /** 지문 고르기 창을 열 때 모의고사·교과서 중 어느 쪽부터 보일지 */
  const [pickerSource, setPickerSource] = useState<"mock" | "textbook">("mock");
  const [query, setQuery] = useState("");
  const [openFolders, setOpenFolders] = useState<Set<string>>(new Set());
  const [chosen, setChosen] = useState<Chosen[]>(() =>
    initialPassageIds
      .map((id) => materials.find((m) => m.id === id))
      .filter((m): m is MaterialPassage => Boolean(m))
      .map((m) => ({ kind: "material", id: m.id, label: passageLabel(m), words: m.words }))
  );
  const [draft, setDraft] = useState({ title: "", text: "" });
  const [override, setOverride] = useState<Record<number, number>>({});
  /** 한 번에 만들 회차 수 — 선생님 요청(2026-10-10). 2회차부터는 지문·유형 짝을 새로 섞는다 */
  const [rounds, setRounds] = useState(1);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  /*
   * 「유형 맞춤 추천」 — 지문마다 어떤 유형이 잘 맞는지 재서 칸에 짝짓는다(선생님 2026-12-02). 추천한 지문과
   * 그 까닭을 기억해 두고, 선생님이 그 칸을 바꾸면 까닭은 지운다(바꾼 지문은 추천이 아니다).
   */
  const [rec, setRec] = useState<{ assignment: number[]; reasons: string[] } | null>(null);
  /** 추천 때 서버가 잰 지문별 문장 수(없으면 낱말 수로 어림) — 짧은 지문 칸 안내에 쓴다 */
  const [sentenceCounts, setSentenceCounts] = useState<number[] | null>(null);
  const [recBusy, setRecBusy] = useState(false);

  /*
   * 고른 지문이 원래 시험의 지문 묶음보다 많으면 묶음을 푼다.
   *
   * 선생님 지적(2026-09-30): 지문을 다 골랐는데 고른 지문이 다 안 들어간다.
   * 묶음은 원래 시험에서 같은 지문을 쓴 문항끼리 묶은 것이라, 여덟 묶음짜리
   * 시험에 열일곱 지문을 고르면 여덟 개만 쓰였다. 묶음을 풀어 문항마다 지문을
   * 주면 문항 수만큼은 반드시 쓰인다 (24문항에 17지문이면 17개 다 들어간다).
   */
  /*
   * 변형문제 화면에 있던 만들기 설정을 여기에도 둔다.
   * 선생님 요청(2026-09-30): 동형모의고사 문항설계도에도 난이도·재진술 같은
   * 설정을 넣어 달라. 지금까지는 난이도가 「내신」으로 박혀 있었다.
   */
  // 동형은 문항별 난이도(아래 「문항 난이도」)가 정한다 — 작업 전체 난이도는 예전 값 그대로 보낸다
  const overallDifficulty = "내신";
  /*
   * 원래 시험지가 지문을 바꿔 써서 냈으면 바꿔 쓰기를 켠 채로 연다 — 선생님 지적(2026-11-25)
   * 「패러프레이징한 게 있으면 동형 만들 때도 그렇게 해야 해」. 셋에 하나 이상이면 켜던 것을, 하나라도 있으면 켠다
   * (호원고1 2026 2학기 기말 대조 12-10: 학교는 문장 14.7%를 바꿔 썼는데 동형은 원문 그대로라 너무 쉬웠다).
   */
  const rewrittenCount = slots.filter((s) => s.passageRewritten).length;
  const [paraphraseGV, setParaphraseGV] = useState(rewrittenCount > 0);
  const [wordOrderMode, setWordOrderMode] = useState<"passage" | "paraphrase">("passage");
  /** 순서 배열 지문 — 문항 난이도대로 / 본문 그대로 / 주어진 글만 바꿔 쓰기 / 지문 일부만(Jayden 선생님 제안 2026-11-24) */
  const [orderMode, setOrderMode] = useState<"level" | "original" | "paraphrase" | "excerpt">("level");
  const [grammarWritingMode, setGrammarWritingMode] = useState<"passage" | "paraphrase">("paraphrase");

  /*
   * 칸마다 유형·난이도를 바꾼다.
   *
   * 선생님 요청(2026-09-30): 동형모의고사에도 변형문제처럼 난이도·유형 조절을
   * 넣어 달라. 지금까지는 원래 시험에서 읽은 유형과 난이도를 그대로 쓸 수밖에
   * 없어, 그 지문에 안 맞는 유형이어도 바꿀 수가 없었다.
   */
  /*
   * 유형 목록 이름 — 갈래(어법/어휘/내용 일치 …)를 앞에, 무엇을 묻는지를 뒤에.
   * 선생님 2026-11-24(윌링): 「어법과 어휘가 함께 있는데 구분이 잘 안 된다」「대의파악 영·상이 2개씩 있는데 차이가 있는지」.
   * 전에는 「어법·어휘 · 어색한 것 고르기」처럼 어법인지 어휘인지, 「대의 파악 · (영) 상」처럼 제목인지 주제인지가 안 보였다.
   */
  const typeChoices = useMemo(() => {
    const fam = (o: { key: string; isObjective: boolean }) => {
      const [base] = o.key.split(":");
      // <보기> 불일치 개수는 객관식(개수 고르기)인데 isObjective 가 false 라 서술형에 섞였다 — 갈래를 먼저 본다
      if (base === "content_true" || base === "content_false" || base === "content_count") return "세부 정보(내용 일치)";
      if (base === "writing" || base === "summary_short" || /오류수정/.test(o.key) || !o.isObjective) return "서술형";
      if (base === "grammar") return "어법";
      if (base === "vocabulary") return "어휘";
      if (base === "title" || base === "topic" || base === "summary_mcq" || /요약완성AB/.test(o.key)) return "대의 파악(제목·주제·요지·요약)";
      return "추론(빈칸·순서·삽입 등)";
    };
    const NAME: Record<string, string> = {
      어법추론: "어법 · 밑줄 중 틀린 것 고르기",
      어법개수: "어법 · 틀린 것의 개수",
      어법통문장: "어법 · 틀린 문장 고르기",
      어휘추론: "어휘 · 낱말 쓰임이 어색한 것 고르기",
      어휘개수: "어휘 · 어색한 낱말의 개수",
      내용일치: "내용 일치",
      내용불일치: "내용 불일치",
      일치개수: "<보기> 진술 중 불일치 개수",
      제목추론: "제목",
      주제추론: "주제",
      요지추론: "요지",
      요약완성AB: "요약문 (A)(B) 낱말 고르기",
      순서추론: "순서 배열",
      빈칸추론: "빈칸(문장·어구)",
      빈칸단어: "빈칸(낱말 하나)",
      문장삽입: "문장 삽입",
      무관한문장: "무관한 문장",
      함축의미추론: "밑줄 함축 의미",
      목적추론: "글의 목적",
      심경추론: "심경 변화",
      연결어빈칸: "연결어 (A)(B)",
      답변가능개수: "답할 수 있는 질문 개수",
      사례분류: "사례 분류(성격이 다른 하나)",
      비유대응: "비유 표현 대응",
      // 서술형 — 무엇을 쓰는지가 보이게(윌링 「서술형 구문변환 등 어떤 식으로 출제되는지」)
      구문변환: "구문 변환 · 밑줄 문장을 <조건>대로 바꿔 쓰기(능동↔수동·분사구문·관계사절 등)",
      제시어배열기본: "제시어 배열 · 기본(우리말에 맞게 낱말 배열, 형태 그대로)",
      제시어배열어형변화: "제시어 배열 · 어형변화(배열하며 필요한 낱말 형태 바꾸기)",
      제시어배열단어추가: "제시어 배열 · 단어추가(낱말 더하기·형태 바꾸기)",
      문법조건영작: "제시어 배열 · 지정 문법(정해진 문법을 써서 문장 완성)",
      요약문빈칸영작: "요약문 빈칸 · <보기> 낱말 배열해 쓰기",
      요약문빈칸2단어: "요약문 빈칸 · 본문에서 2단어 찾아 쓰기",
      요약문빈칸3단어: "요약문 빈칸 · 본문에서 3단어 찾아 쓰기",
      요약문빈칸단어: "요약문 빈칸 · 본문에서 찾아 한 단어씩",
      요약표빈칸단어: "요약표 빈칸 · 본문 낱말 찾아 쓰기",
      주제문작성: "주제문 작성 · <보기> 낱말로 주제 명사구 쓰기",
      어휘빈칸공통: "어휘 빈칸 · 공통으로 들어갈 영어 한 단어 쓰기",
      대화문완성: "대화문 완성 · 대화 빈칸을 본문 어구로 채우기",
      내용매칭: "내용 매칭 · 개념에 맞는 예시 번호 쓰기",
      지칭대명사서술: "지칭 · 대명사·지시사가 가리키는 말 찾아 쓰기",
      특정표현의미서술: "지칭 · 밑줄 표현의 뜻을 본문에서 찾아 쓰기",
      어법오류수정2: "어법 수정 · 틀린 곳 2개 찾아 고쳐 쓰기",
      어법오류수정3: "어법 수정 · 틀린 곳 3개 찾아 고쳐 쓰기",
      어법문장오류수정: "어법 수정 · 틀린 문장 찾아 고쳐 쓰기",
    };
    const lv = (o: { choiceLanguage?: string | null; difficulty?: string }) =>
      [o.choiceLanguage === "english" ? "영어 선택지" : o.choiceLanguage === "korean" ? "한글 선택지" : "", o.difficulty === "high" ? "난이도 상" : o.difficulty === "low" ? "난이도 중" : ""]
        .filter(Boolean)
        .join(" · ");
    return QUESTION_TYPE_GROUPS.flatMap((g) =>
      g.options.map((o) => {
        const code = o.key.split(":").pop() ?? "";
        const name = NAME[code];
        const extra = lv(o as { choiceLanguage?: string | null; difficulty?: string });
        const label = name ? `${name}${extra ? ` (${extra})` : ""}` : `${o.label} — ${o.preview}`;
        return { key: o.key, label, family: fam(o as { key: string; isObjective: boolean }) };
      })
    );
  }, []);
  const typeFamilies = useMemo(() => [...new Set(typeChoices.map((t) => t.family))], [typeChoices]);
  const [slotEdit, setSlotEdit] = useState<Record<string, MockSlotEdit>>({});
  const editOf = (no: string) => slotEdit[no] ?? {};
  const setEdit = (no: string, patch: MockSlotEdit) => setSlotEdit((p) => ({ ...p, [no]: { ...p[no], ...patch } }));
  /** 문항 난이도 일괄: 「school」 학교 기출 그대로(문항마다 기출 난이도) · 상 · 중 · 하 */
  const [levelMode, setLevelMode] = useState<"school" | "상" | "중" | "하">("school");
  const setAllLevels = (mode: "school" | "상" | "중" | "하") => {
    setLevelMode(mode);
    setSlotEdit((p) => {
      const next = { ...p };
      for (const s of slots) {
        const e = p[s.no] ?? {};
        if (e.removed) continue;
        const level = mode === "school" ? s.level : mode;
        // 다른 갈래로 바꾼 유형(서답형 바꾸기 등)은 그대로, 같은 갈래면 원래 유형에서 상·하 버전만 고른다(칸 하나 고칠 때와 같은 규칙)
        const changedFamily = !!e.optionKey && e.optionKey.split(":")[0] !== s.optionKey.split(":")[0];
        const [b, l, d, c] = (changedFamily ? e.optionKey! : s.optionKey).split(":");
        let optionKey: string | undefined = changedFamily ? e.optionKey : undefined;
        // 하는 없앴다(2026-12-10): 중 = low 판(학교 기출 수준), 상 = high 판
        if (d === "low" || d === "high" || d === "mid") {
          const want = `${b}:${l}:${level === "상" ? "high" : "low"}:${c}`;
          if (typeChoices.some((t) => t.key === want) && want !== s.optionKey) optionKey = want;
        }
        next[s.no] = { ...e, level: level === s.level ? undefined : level, optionKey };
      }
      return next;
    });
  };
  /** 바꾼 유형·배점을 입힌 번호·배점 — 서버와 같은 함수(객관식↔서술형이 바뀌면 번호를 다시 매김) */
  const editedSlots = useMemo(() => {
    const valid = new Set(typeChoices.map((t) => t.key));
    const rows = applySlotEdits(slots, slotEdit, (k) => valid.has(k));
    return new Map(slots.map((s, i) => [s.no, rows[i]!]));
  }, [slots, slotEdit, typeChoices]);

  /** 만들 문항 수 — 뺀 번호는 세지 않는다 */
  const makeCount = slots.filter((s) => !slotEdit[s.no]?.removed).length;
  /** 값 받는 갈래별 문항 수. 바꿔 둔 유형이 있으면 그것으로 센다(서버와 같은 잣대) */
  const mockBilling = useMemo(() => {
    const sum: Record<string, number> = {};
    for (const s of slots) {
      if (slotEdit[s.no]?.removed) continue;
      const key = slotEdit[s.no]?.optionKey ?? s.optionKey;
      const feature = billingFeatureFor(key);
      sum[feature] = (sum[feature] ?? 0) + 1;
    }
    return sum;
  }, [slots, slotEdit]);

  /** 선생님이 묶거나 뗀 지문 묶음(서버와 같은 regroupSlots) — 묶기만 바뀐 값으로 다시 센다 */
  const linkKey = slots.map((s) => slotEdit[s.no]?.passageLink ?? "").join(",");
  const linked = useMemo(
    () => regroupSlots(slots, Object.fromEntries(slots.map((s) => [s.no, { passageLink: slotEdit[s.no]?.passageLink }]))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [slots, linkKey]
  );
  const groupCount = linked.groupCount;
  const perSlot = chosen.length > groupCount;
  /** 문항마다 지문 자리 — 고른 지문 수만큼만 묶음을 푼다(서버와 같은 mockUnitIndex, 윌링 2026-12-01) */
  const removedKey = slots.map((s) => (slotEdit[s.no]?.removed ? 1 : 0)).join("");
  const unitIdx = useMemo(
    () => mockUnitIndex(linked.slots, groupCount, Math.min(chosen.length, MAX_MOCK_PASSAGES), removedKey.split("").map((c) => c === "1")),
    [linked, groupCount, chosen.length, removedKey]
  );
  /*
   * 묶음이 풀리고 다시 묶이면 손으로 바꿔 둔 자리의 번호 뜻이 달라진다
   * (묶음 번호 ↔ 문항 번호). 엉뚱한 지문이 붙지 않게 비운다.
   */
  const unitSig = unitIdx.join(",");
  useEffect(() => {
    setOverride({});
  }, [unitSig]);
  const groups = useMemo(() => {
    const out: MockSlot[][] = [];
    slots.forEach((s, i) => (out[unitIdx[i]!] ??= []).push(s));
    return out.filter(Boolean);
  }, [slots, unitIdx]);
  /** 원래 시험의 1지문 다문항 묶음 수(뺀 번호 빼고 2문항 이상) — 동형도 그대로 묶어 낸다(2026-12-03) */
  const multiGroupCount = groups.filter((gs) => gs.filter((x) => !slotEdit[x.no]?.removed).length >= 2).length;
  /** 뺀 번호만 든 자리 — 지문을 주지 않는다 */
  const liveGroup = groups.map((gs) => gs.some((s) => !slotEdit[s.no]?.removed));
  /*
   * 교과서·모의고사 지문 비율을 원래 시험지에 맞춘다 — 선생님 지적(2026-11-25)
   * 「교과서·모의고사 지문의 비율도 맞춰서 실제 동형도 그렇게 맞춰야 해」.
   * 원래 문항이 모의고사(외부) 지문이면 고른 모의고사 지문을, 교과서면 교과서 지문을 먼저 붙인다.
   * 갈래를 모르는 묶음·지문은 예전처럼 차례로 붙인다.
   */
  const chosenKinds = useMemo(
    () => chosen.map((c) => passageKindFromLabel(c.kind === "material" ? c.label : c.title)),
    [chosen]
  );
  const groupKinds = groups.map((gs) => {
    const t = gs.filter((x) => x.sourceKind === "textbook").length;
    const m = gs.filter((x) => x.sourceKind === "mock").length;
    return t > m ? "textbook" : m > t ? "mock" : null;
  });
  const defaultAssignment = useMemo(() => {
    const n = chosen.length;
    if (!n) return groups.map(() => -1);
    const pools = {
      textbook: chosen.map((_, i) => i).filter((i) => chosenKinds[i] === "textbook"),
      mock: chosen.map((_, i) => i).filter((i) => chosenKinds[i] === "mock"),
    };
    const turn = { textbook: round - 1, mock: round - 1 };
    let live = 0;
    const base = groups.map((_, g) => {
      if (!liveGroup[g]) return -1;
      const k = groupKinds[g];
      const pool = k ? pools[k] : [];
      // 같은 갈래 지문이 있으면 그 안에서 돌려 쓴다. 없으면 예전처럼 차례로
      if (pool.length) return pool[turn[k!]++ % pool.length]!;
      return (live++ + round - 1) % n;
    });
    /*
     * 갈래 안에서만 돌리면 한 갈래 지문은 두 번 쓰이고 다른 지문은 남는다(신도림고2 2026-12-01: 7개 두 번·5개 남음).
     * 두 번째로 쓰인 자리는 안 쓴 지문으로 바꾼다 — 같은 갈래 먼저, 없으면 아무 지문이나.
     */
    const used = new Set<number>();
    const dupAt: number[] = [];
    base.forEach((p, g) => {
      if (p < 0) return;
      if (used.has(p)) dupAt.push(g);
      else used.add(p);
    });
    const unused = chosen.map((_, i) => i).filter((i) => !used.has(i));
    for (const g of dupAt) {
      if (!unused.length) break;
      const k = groupKinds[g];
      const at = Math.max(0, unused.findIndex((i) => k && chosenKinds[i] === k));
      base[g] = unused.splice(at, 1)[0]!;
    }
    return base;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chosen.length, chosenKinds, groups, round, groupKinds.join(","), liveGroup.join(",")]);
  /** 묶음마다 문항 유형 키(바꿔 둔 유형이 있으면 그것) — 한 지문을 두 문항이 쓸 때 답이 드러나는지 가린다 */
  const unitKeys = useMemo(
    () => groups.map((gs) => gs.map((s) => slotEdit[s.no]?.optionKey ?? s.optionKey)),
    [groups, slotEdit]
  );
  const assignment = useMemo(() => {
    const base = groups.map((_, g) => {
      const o = override[g];
      // 회차마다 한 칸씩 밀어 같은 지문이 같은 번호에 다시 오지 않게 한다
      return chosen.length ? (o !== undefined && o < chosen.length ? o : defaultAssignment[g]!) : -1;
    });
    // 지문이 모자라 두 번 쓰는 지문은 원문을 그대로 보이는 유형끼리 나눠 쓰게 한다(손으로 정한 자리는 그대로, 2026-11-28)
    return reduceAnswerLeaks(base, unitKeys, {
      fixed: groups.map((_, g) => override[g] !== undefined && override[g]! < chosen.length),
      passageKinds: chosenKinds,
    });
  }, [groups, override, chosen.length, defaultAssignment, unitKeys, chosenKinds]);
  /*
   * 처음부터 유형 맞춤으로 배정하고, 버튼을 다시 누르면 맞춤 안에서 섞는다(선생님 2026-12-02 「애초부터 유형 맞춤으로,
   * 버튼을 누르면 랜덤으로 맞추게」). 지문 특징은 고른 지문이 같으면 한 번만 받아 둔다.
   */
  const chosenKey = chosen.map((c) => (c.kind === "material" ? c.id : c.key)).join("|");
  const [featureCache, setFeatureCache] = useState<{ key: string; list: PassageFeatures[] } | null>(null);
  async function loadFeatures(): Promise<PassageFeatures[]> {
    if (featureCache?.key === chosenKey) return featureCache.list;
    const res = await fetch(`/api/exam-analysis/${analysisId}/mock/recommend`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        passages: chosen.map((c) => (c.kind === "material" ? { materialItemId: c.id } : { text: c.text, title: c.title })),
      }),
    });
    const data = (await res.json().catch(() => ({}))) as { ok?: boolean; message?: string; features?: PassageFeatures[] };
    if (!res.ok || !data.features) throw new Error(data.message ?? "추천하지 못했어요.");
    setFeatureCache({ key: chosenKey, list: data.features });
    return data.features;
  }
  /** jitter 0 = 가장 잘 맞는 배정, 크면 잘 맞는 것들 사이에서 섞는다. quiet = 저절로 할 때(안내를 띄우지 않는다) */
  async function recommend(jitter = 0, quiet = false) {
    if (!chosen.length || recBusy) return;
    setRecBusy(true);
    if (!quiet) setMessage(null);
    try {
      const features = await loadFeatures();
      const live = groups.map((gs) => gs.filter((x) => !slotEdit[x.no]?.removed));
      const got = recommendAssignment(
        live.map((gs) => gs.map((x) => slotEdit[x.no]?.optionKey ?? x.optionKey)),
        features,
        { unitKinds: groupKinds, passageKinds: chosenKinds, jitter }
      );
      setSentenceCounts(features.map((f) => f.sentences));
      if (!got) {
        // 지문이 자리보다 적으면 맞춤을 못 한다 — 섞기만 하거나(버튼) 예전 배정 그대로(저절로)
        if (jitter > 0) reshuffleAssignment();
        if (!quiet) setMessage(`고른 지문(${chosen.length}개)이 지문 자리(${live.filter((g) => g.length).length}곳)보다 적어 유형 맞춤 없이 섞었어요. 지문을 더 고르면 맞춰 드려요.`);
        return;
      }
      setRec(got);
      setOverride(Object.fromEntries(got.assignment.map((p, g) => [g, p] as const).filter(([, p]) => p >= 0)));
    } catch (e) {
      if (!quiet) setMessage(e instanceof Error ? e.message : "추천하지 못했어요.");
    } finally {
      setRecBusy(false);
    }
  }
  // 지문을 새로 고르거나 묶음이 바뀌면 추천도 버린다(자리 번호 뜻이 달라진다)
  useEffect(() => {
    setRec(null);
    setSentenceCounts(null);
  }, [unitSig, chosen.length]);
  // 지문을 고르거나 묶음이 바뀌면 잠깐 뒤 저절로 유형 맞춤(가장 잘 맞는 배정)
  useEffect(() => {
    if (!chosen.length) return;
    const t = setTimeout(() => void recommend(0, true), 700);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chosenKey, unitSig]);
  /** 고른 지문 i 의 문장 수(추천 때 잰 값, 없으면 낱말 17개에 한 문장으로 어림) */
  const sentencesOf = (i: number): number | null => {
    if (i < 0 || !chosen[i]) return null;
    if (sentenceCounts?.[i] != null) return sentenceCounts[i]!;
    const c = chosen[i]!;
    const words = c.kind === "material" ? c.words : c.text.split(/\s+/).filter(Boolean).length;
    return Math.round(words / 17);
  };

  /** 원래 시험지와 지금 배정의 교과서·모의 문항 수 */
  const sourceMix = useMemo(() => {
    const orig = { textbook: 0, mock: 0 };
    const now = { textbook: 0, mock: 0 };
    groups.forEach((gs, g) => {
      for (const x of gs) {
        if (x.sourceKind) orig[x.sourceKind]++;
        const k = chosenKinds[assignment[g] ?? -1];
        if (k) now[k]++;
      }
    });
    return { orig, now };
  }, [groups, chosenKinds, assignment]);

  /*
   * 최다빈 선생님 요청(2026-09-29):
   * "동형 모고 만들때 어떤 지문이 안쓰였는지 미사용 지문을 알 수 있는 표시가 따로 있을까요?"
   * "동형 모고에서 각 지문에 배정되는 문제 유형을 다시 섞이는 기능 부탁드려도 될까용?"
   *
   * 고른 지문이 묶음 수보다 많으면 남는 지문이 생기는데 그 표시가 없었다.
   * 배정도 회차마다 한 칸씩 미는 것뿐이라 손으로 바꾸는 수밖에 없었다.
   */
  const usedPassages = useMemo(() => new Set(assignment.filter((a) => a >= 0)), [assignment]);
  const unusedCount = chosen.length - usedPassages.size;

  /** 문항 묶음에 들어갈 지문을 다시 섞는다. 고른 지문은 그대로 두고 배정만 바꾼다. */
  function reshuffleAssignment() {
    if (chosen.length < 2) return;
    const order = chosen.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [order[j]!, order[i]!];
    }
    const shuffled = reduceAnswerLeaks(
      groups.map((_, g) => order[g % order.length]!),
      unitKeys,
      { passageKinds: chosenKinds }
    );
    const next: Record<number, number> = {};
    groups.forEach((_, g) => {
      next[g] = shuffled[g]!;
    });
    setOverride(next);
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return materials.filter((m) => !q || `${m.source} ${m.project} ${m.title} ${m.preview}`.toLowerCase().includes(q)).slice(0, 200);
  }, [materials, query]);
  const byProject = useMemo(() => {
    const map = new Map<string, MaterialPassage[]>();
    for (const m of filtered) map.set(m.project, [...(map.get(m.project) ?? []), m]);
    return [...map.entries()];
  }, [filtered]);

  const isChosen = (id: string) => chosen.some((c) => c.kind === "material" && c.id === id);
  function toggleMaterial(m: MaterialPassage) {
    setChosen((prev) =>
      isChosen(m.id)
        ? prev.filter((c) => !(c.kind === "material" && c.id === m.id))
        : [...prev, { kind: "material", id: m.id, label: passageLabel(m), words: m.words }]
    );
  }
  function addText() {
    const words = draft.text.trim().split(/\s+/).filter(Boolean).length;
    if (words < 40) {
      setMessage("영어 지문 전체(40단어 이상)를 붙여 넣어 주세요.");
      return;
    }
    setMessage(null);
    setChosen((prev) => [...prev, { kind: "text", key: `t${Date.now()}`, title: draft.title.trim() || `붙여 넣은 지문 ${prev.length + 1}`, text: draft.text.trim() }]);
    setDraft({ title: "", text: "" });
  }
  function addMock(list: PickedMockPassage[]) {
    setChosen((prev) => [
      ...prev,
      ...list
        .filter((m) => !prev.some((c) => c.kind === "text" && c.key === `m${m.id}`))
        .map((m) => ({ kind: "text" as const, key: `m${m.id}`, title: m.label, text: m.text })),
    ]);
    setMockOpen(false);
  }
  function move(i: number, d: -1 | 1) {
    setChosen((prev) => {
      const next = [...prev];
      const j = i + d;
      if (j < 0 || j >= next.length) return prev;
      [next[i], next[j]] = [next[j]!, next[i]!];
      return next;
    });
  }
  const labelOf = (c: Chosen) => (c.kind === "material" ? c.label : c.title);

  async function create() {
    // 만들면 문항 수만큼 크레딧이 나간다. 고른 지문이 맞는지 보고 한 번 더 묻는다.
    if (!(await askCreditConfirm({
      title: "동형모의고사",
      description: "분석해 둔 학교 시험과 같은 번호·유형·난이도·배점으로 새 시험지를 만듭니다.",
      subject:
        rounds > 1
          ? `고른 지문 ${chosen.length}개 · ${round}차~${round + rounds - 1}차 ${rounds}회 · 문항 ${makeCount * rounds}개`
          : `고른 지문 ${chosen.length}개 · 문항 ${makeCount}개`,
      /*
       * 갈래마다 값이 다른데 지문 수로 한 갈래만 세고 있었다 — 보신 금액과 빠져나간
       * 금액이 달랐다(2026-10-01 선생님 지적). 서버가 차감할 때와 같은 잣대로 센다.
       */
      items: Object.entries(mockBilling)
        .filter(([, q]) => q > 0)
        .map(([feature, quantity]) => ({ feature, quantity: quantity * rounds })),
      sample: "exam_mock_paper",
    }))) return;
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/exam-analysis/${analysisId}/mock`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          passages: chosen.map((c) => (c.kind === "material" ? { materialItemId: c.id } : { text: c.text, title: c.title })),
          assignment,
          perSlot,
          refAnalysisIds: [...refOn],
          slotEdit,
          overallDifficulty,
          paraphraseGrammarVocab: paraphraseGV,
          wordOrderMode,
          grammarWritingMode,
          orderMode,
          round,
          rounds,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; message?: string; jobId?: string; jobIds?: string[] };
      if (!res.ok || !data.ok || !data.jobId) throw new Error(data.message ?? "만들지 못했어요.");
      // 여러 회차면 만든 문제 목록으로, 한 회차면 그 시험지로 간다
      router.push((data.jobIds?.length ?? 1) > 1 ? generationsHref : `${generationsHref}/${data.jobId}`);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "만들지 못했어요.");
      setBusy(false);
    }
  }

  // 뺀 번호는 총점에 넣지 않는다
  const total = slots.reduce((s, x) => s + (slotEdit[x.no]?.removed ? 0 : (editedSlots.get(x.no)?.points ?? x.points ?? 0)), 0);
  const totalR = Math.round(total * 10) / 10;
  /** 배점을 비율대로 100점에 맞춘다(Jayden 선생님 2026-12-03 「총 배점 맞추는 것도」) — 인쇄 화면과 같은 함수 */
  function fitTo100() {
    const live = slots.filter((x) => !slotEdit[x.no]?.removed).map((x) => ({ no: x.no, points: editedSlots.get(x.no)?.points ?? x.points ?? null }));
    const scaled = scalePointsTo100(live);
    setSlotEdit((p) => {
      const next = { ...p };
      for (const q of scaled) if (typeof q.points === "number") next[q.no] = { ...next[q.no], points: q.points };
      return next;
    });
  }
  const substituted = slots.filter((s) => s.substituted).length;

  return (
    <div className="space-y-5">
      <div>
        <Link href={backHref} className="inline-flex items-center gap-1 text-[13px] font-medium text-slate-500 hover:text-slate-900">
          <Icon name="left" size={16} />
          분석 보고서
        </Link>
        <h1 className="mt-2 text-xl font-bold tracking-tight text-slate-900 sm:text-[22px]">동형모의고사 만들기</h1>
        <p className="mt-1 text-sm text-slate-500">
          {examTitle}와 같은 번호·유형·난이도·배점으로 새 시험지를 만들어요. 시험 범위 지문만 골라 주세요.
        </p>
        <div className="mt-3 flex flex-wrap gap-2 text-xs">
          <span className={`rounded-full px-2.5 py-1 font-semibold ${totalR === 100 ? "bg-slate-100 text-slate-700" : "bg-amber-50 text-amber-800"}`}>
            {makeCount}문항 · 총점 {totalR}점
          </span>
          {totalR !== 100 && totalR > 0 ? (
            <button
              type="button"
              onClick={fitTo100}
              title="배점을 지금 비율대로 늘리거나 줄여 합이 100점이 되게 해요(0.1점 단위)"
              className="rounded-full border border-amber-300 bg-white px-2.5 py-1 font-semibold text-amber-800 hover:bg-amber-50"
            >
              지금 100점으로 맞춰 보기
            </button>
          ) : null}
          {totalR !== 100 && totalR > 0 ? (
            <span className="px-1 py-1 text-[11px] text-amber-800">만들 때 비율대로 100점에 맞춰 저장해요</span>
          ) : null}
          <span className="rounded-full bg-slate-100 px-2.5 py-1 font-semibold text-slate-700">원래 시험 지문 {examGroupCount}개</span>
          {multiGroupCount > 0 ? (
            <span
              className="rounded-full bg-slate-100 px-2.5 py-1 font-semibold text-slate-700"
              title="원래 시험처럼 한 지문에 여러 문항을 내요. 긴 지문을 이 자리에 먼저 줘요."
            >
              한 지문 여러 문항 {multiGroupCount}묶음
            </span>
          ) : null}
          {substituted ? (
            <span className="rounded-full bg-amber-50 px-2.5 py-1 font-semibold text-amber-800">비슷한 유형으로 만드는 문항 {substituted}</span>
          ) : null}
        </div>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        {/* 1. 지문 고르기 */}
        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">1. 시험 범위 지문</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            {perSlot
              ? liveGroup.filter(Boolean).length < chosen.length
                ? `지문 자리 ${liveGroup.filter(Boolean).length}곳에 고른 지문을 하나씩 넣어요(같은 지문 두 번 없음). 남는 ${chosen.length - liveGroup.filter(Boolean).length}개는 여러 회차를 만들 때 다음 회차에 써요.`
                : `고른 ${chosen.length}개 지문이 한 번씩 다 들어가요.`
              : `원래 시험처럼 지문 ${groupCount}개를 고르면 한 지문씩 배정돼요. 적게 고르면 돌아가며 여러 번 써요.`}
          </p>
          <div className="mt-3 space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
            <p className="text-xs font-bold text-slate-700">만들기 설정</p>
{(() => {
              /*
               * 문항 난이도 — 기본은 학교 기출 그대로(문항마다 기출에서 읽은 상·중·하), 바꾸고 싶으면 모두 상·중·하로
               * (선생님 2026-12-06 「상중하가 낫지 않나, 상중하가 뭔지를 해 주면 좋겠고, 학교 기출을 반영하되 사용자가 조정 가능하게」).
               * 예전 「전체 난이도」(내신·기본·심화·수능)는 동형에서 문항별 난이도에 가려 효과가 없었다. 고른 뒤에도 칸마다 다시 고칠 수 있다.
               * 설명은 difficulty.ts 규칙(윌링 하·중·상 기준)을 선생님 말로 줄인 것 — 규칙을 바꾸면 같이 고친다.
               */
              const live = slots.filter((s) => !editOf(s.no).removed);
              const count = (lv: string) => live.filter((s) => (editOf(s.no).level ?? s.level) === lv).length;
              const LEVEL_HELP: [string, string][] = [
                ["상", "심화 — 학교 시험보다 확실히 어렵게. 지문 문장 30~40%를 복잡한 구문으로 다시 쓰고, 선지가 길고 추상적이며 오답 넷이 모두 핵심어를 쓰고 관계 하나만 틀려요. 정답과 거의 같은 짝 오답은 두지 않아요."],
                ["중", "학교시험 수준 — 정수학원 직보 파이널 동형과 같은 수준. 본문을 바꿔 말한 긴 선지(주제·요지 18~24·일치 24~30낱말), 첫 문장·입장 뒤집기 같은 그럴듯한 오답. 지문 일부만 알면 헷갈려요."],
              ];
              return (
                <div className="space-y-1">
                  <label className="flex items-center gap-2 text-xs text-slate-700">
                    <span className="w-20 shrink-0 font-semibold">문항 난이도</span>
                    <select
                      value={levelMode}
                      onChange={(e) => setAllLevels(e.target.value as "school" | "상" | "중" | "하")}
                      className="ui-input h-8 flex-1 text-xs"
                    >
                      <option value="school">학교 기출 그대로 (문항마다)</option>
                      <option value="상">모두 상 (심화)</option>
                      <option value="중">모두 중 (학교시험 수준)</option>
                    </select>
                  </label>
                  {live.length ? (
                    <p className="pl-[5.5rem] text-[11px] text-slate-500">
                      지금 상 <b className="text-slate-700">{count("상")}</b> · 중{" "}
                      <b className="text-slate-700">{count("중") + count("하")}</b>문항 — 아래 칸에서 문항마다 다시 고칠 수 있어요.
                    </p>
                  ) : null}
                  <dl className="space-y-0.5 pl-[5.5rem] text-[11px] leading-snug text-slate-500">
                    {LEVEL_HELP.map(([lv, text]) => (
                      <div key={lv} className="flex gap-1.5">
                        <dt className="shrink-0 font-bold text-slate-700">{lv}</dt>
                        <dd>{text}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              );
            })()}
            <label className="flex items-start gap-2 text-[11px] text-slate-700">
              <input
                type="checkbox"
                checked={paraphraseGV}
                onChange={(e) => setParaphraseGV(e.target.checked)}
                className="mt-0.5 h-3.5 w-3.5 accent-brand-600"
              />
              <span>
                <b className="block text-slate-800">지문 학교처럼 고쳐 쓰기</b>
                꺼 두면 지문이 원문 그대로 나옵니다. 켜면 학교 시험처럼 문장 일부를 같은 뜻 다른 말로 다시 쓰고,
                문맥 어휘의 맞는 밑줄 몇 곳은 동의어로 바꿉니다(어법·어휘·빈칸·순서·삽입·무관 문장). 본문을 외운
                기억만으로는 풀 수 없게 됩니다.
                {rewrittenCount > 0 ? (
                  <span className="mt-0.5 block text-brand-700">
                    원래 시험지는 {slots.length}문항 중 {rewrittenCount}문항의 지문을 바꿔 써서 냈습니다(원문 대조).
                  </span>
                ) : null}
              </span>
            </label>
            {slots.some((s) => (slotEdit[s.no]?.optionKey ?? s.optionKey).startsWith("order:")) ? (
              <label className="flex items-center gap-2 text-xs text-slate-700">
                <span className="w-20 shrink-0 font-semibold">순서 배열</span>
                <select
                  value={orderMode}
                  onChange={(e) => setOrderMode(e.target.value as "level" | "original" | "paraphrase" | "excerpt")}
                  className="ui-input h-8 flex-1 text-xs"
                >
                  <option value="level">문항 난이도대로 (하: 본문 그대로 · 상: 주어진 글 바꿔 쓰기)</option>
                  <option value="original">본문 그대로</option>
                  <option value="paraphrase">일부 변형 (주어진 글만 바꿔 쓰기)</option>
                  <option value="excerpt">일부 내용만 (지문에서 이어진 7문장, (A)(B)(C) 두 문장씩)</option>
                </select>
              </label>
            ) : null}
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <span className="w-20 shrink-0 font-semibold">제시어 배열</span>
              <select
                value={wordOrderMode}
                onChange={(e) => setWordOrderMode(e.target.value as "passage" | "paraphrase")}
                className="ui-input h-8 flex-1 text-xs"
              >
                <option value="passage">지문 문장 그대로</option>
                <option value="paraphrase">고쳐 써서 내기</option>
              </select>
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <span className="w-20 shrink-0 font-semibold">지정 문법</span>
              <select
                value={grammarWritingMode}
                onChange={(e) =>
                  setGrammarWritingMode(e.target.value as "passage" | "paraphrase")
                }
                className="ui-input h-8 flex-1 text-xs"
              >
                <option value="paraphrase">문장을 그 문법으로 고쳐 쓰기</option>
                <option value="passage">그 문법이 이미 있는 문장으로만</option>
              </select>
            </label>
          </div>

          <div className="mt-3 flex gap-1 rounded-lg bg-slate-100 p-1 text-sm font-semibold">
            {(
              [
                ["material", `수업자료에서 고르기 ${materials.length ? `(${materials.length})` : ""}`],
                ["paste", "모의고사 · 붙여 넣기"],
              ] as const
            ).map(([k, l]) => (
              <button key={k} type="button" onClick={() => setTab(k)} className={`flex-1 rounded-md py-1.5 ${tab === k ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"}`}>
                {l}
              </button>
            ))}
          </div>

          {tab === "material" ? (
            materials.length ? (
              <div className="mt-3">
                <input id="mock-search" className="ui-input h-9 text-sm" placeholder="자료 이름·지문으로 찾기" value={query} onChange={(e) => setQuery(e.target.value)} />
                <ul className="mt-2 max-h-[440px] space-y-1.5 overflow-y-auto pr-1">
                  {byProject.map(([folder, list]) => {
                    // 찾는 중이면 맞는 폴더를 모두 펼친다
                    const open = openFolders.has(folder) || query.trim().length > 0;
                    const picked = list.filter((m) => isChosen(m.id)).length;
                    const all = picked === list.length;
                    return (
                      <li key={folder} className="rounded-lg border border-slate-200">
                        <div className="flex items-center gap-2 px-2.5 py-2">
                          <input
                            type="checkbox"
                            aria-label={`${folder} 전체 선택`}
                            className="h-4 w-4 accent-brand-600"
                            checked={all}
                            ref={(el) => {
                              if (el) el.indeterminate = picked > 0 && !all;
                            }}
                            onChange={() =>
                              setChosen((prev) => {
                                const rest = prev.filter((c) => !(c.kind === "material" && list.some((m) => m.id === c.id)));
                                return all
                                  ? rest
                                  : [...rest, ...list.map((m) => ({ kind: "material" as const, id: m.id, label: passageLabel(m), words: m.words }))];
                              })
                            }
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setOpenFolders((prev) => {
                                const next = new Set(prev);
                                if (next.has(folder)) next.delete(folder);
                                else next.add(folder);
                                return next;
                              })
                            }
                            className="flex min-w-0 flex-1 items-center gap-2 text-left text-sm"
                          >
                            <Icon name="folder" size={16} className="shrink-0 text-slate-400" />
                            <b className="truncate font-semibold text-slate-900">{folder}</b>
                            <span className="shrink-0 text-xs text-slate-400">
                              {picked ? `${picked}/` : ""}
                              {list.length}
                            </span>
                            <span className={`ml-auto shrink-0 text-slate-400 transition ${open ? "rotate-180" : ""}`}>
                              <Icon name="down" size={14} />
                            </span>
                          </button>
                        </div>
                        {open ? (
                          <ul className="space-y-1 border-t border-slate-100 px-2 py-2">
                            {list.map((m) => (
                              <li key={m.id}>
                                <label className={`flex cursor-pointer gap-2 rounded-md px-2 py-1.5 text-sm ${isChosen(m.id) ? "bg-brand-50" : "hover:bg-slate-50"}`}>
                                  <input type="checkbox" className="mt-0.5 h-4 w-4 accent-brand-600" checked={isChosen(m.id)} onChange={() => toggleMaterial(m)} />
                                  <span className="min-w-0">
                                    {m.source ? (
                                      <b className="font-semibold text-slate-900">{m.source}</b>
                                    ) : (
                                      <b className="font-semibold text-slate-900">{m.title}</b>
                                    )}
                                    <span className="ml-1.5 text-xs text-slate-400">{m.words}단어</span>
                                    {m.level ? (
                                      <span
                                        className={`ml-1.5 rounded px-1.5 py-0.5 text-[11px] font-semibold ${
                                          examVocabLevel && m.level === examVocabLevel
                                            ? "bg-emerald-100 text-emerald-800"
                                            : "bg-slate-100 text-slate-600"
                                        }`}
                                        title={examVocabLevel ? `시험지 수준: ${examVocabLevel}` : undefined}
                                      >
                                        {m.level}
                                      </span>
                                    ) : null}
                                    <span className="block truncate text-xs text-slate-500">
                                      {m.source ? `${m.title} · ` : ""}
                                      {m.preview}…
                                    </span>
                                  </span>
                                </label>
                              </li>
                            ))}
                          </ul>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : (
              <p className="mt-3 rounded-lg bg-slate-50 px-3 py-4 text-sm text-slate-500">아직 수업자료가 없어요. 지문을 직접 붙여 넣어 주세요.</p>
            )
          ) : (
            <div className="mt-3 space-y-2">
              <button
                type="button"
                onClick={() => {
                  setPickerSource("mock");
                  setMockOpen(true);
                }}
                className="flex h-10 w-full items-center justify-center rounded-lg border border-brand-300 bg-white text-sm font-semibold text-brand-700 hover:bg-brand-50"
              >
                모의고사 지문 불러오기
              </button>
              {textbookOpen ? (
                <button
                  type="button"
                  onClick={() => {
                    setPickerSource("textbook");
                    setMockOpen(true);
                  }}
                  className="flex h-10 w-full items-center justify-center rounded-lg border border-brand-300 bg-white text-sm font-semibold text-brand-700 hover:bg-brand-50"
                >
                  교과서 지문 불러오기
                </button>
              ) : null}
              <p className="pt-1 text-xs font-semibold text-slate-500">또는 직접 붙여 넣기</p>
              <input id="mock-paste-title" className="ui-input h-9 text-sm" placeholder="지문 이름 (예: 3과 본문)" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
              <textarea id="mock-paste-text" rows={7} className="ui-input text-sm" placeholder="영어 지문 전체를 붙여 넣으세요" value={draft.text} onChange={(e) => setDraft({ ...draft, text: e.target.value })} />
              <button type="button" onClick={addText} className="h-9 rounded-lg border border-brand-300 bg-brand-50 px-3.5 text-sm font-semibold text-brand-700 hover:bg-brand-100">
                + 이 지문 추가
              </button>
            </div>
          )}

          <div className="mt-4">
            <p className="text-sm font-bold text-slate-900">
              고른 지문 {chosen.length}
              {unusedCount > 0 ? (
                <span className="ml-1.5 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                  이번 회차에 안 쓰는 지문 {unusedCount}
                </span>
              ) : null}
            </p>
            {sourceMix.orig.textbook + sourceMix.orig.mock > 0 ? (
              <p className="mt-0.5 text-[11px] text-slate-500">
                원래 시험지 교과서 {sourceMix.orig.textbook} · 모의고사·외부 {sourceMix.orig.mock}문항 → 지금 배정 교과서{" "}
                {sourceMix.now.textbook} · 모의고사 {sourceMix.now.mock}문항
                {sourceMix.orig.mock > 0 && sourceMix.now.mock === 0 ? " (모의고사 지문을 고르면 그 번호에 붙습니다)" : ""}
              </p>
            ) : null}
            {chosen.length ? (
              <ol className="mt-1.5 space-y-1">
                {chosen.map((c, i) => (
                  <li key={c.kind === "material" ? c.id : c.key} className="flex items-center gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-sm">
                    <span className="w-5 text-xs font-bold text-slate-400">{i + 1}</span>
                    <span className="min-w-0 flex-1 truncate">{labelOf(c)}</span>
                    {usedPassages.has(i) ? null : (
                      <span className="shrink-0 rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                        안 씀
                      </span>
                    )}
                    <button type="button" aria-label="위로" onClick={() => move(i, -1)} className="text-[10px] text-slate-400 hover:text-slate-700">▲</button>
                    <button type="button" aria-label="아래로" onClick={() => move(i, 1)} className="text-[10px] text-slate-400 hover:text-slate-700">▼</button>
                    <button type="button" aria-label="빼기" onClick={() => setChosen((p) => p.filter((_, k) => k !== i))} className="text-slate-400 hover:text-red-600">
                      <Icon name="x" size={14} />
                    </button>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-1 text-xs text-slate-400">위에서 지문을 골라 주세요.</p>
            )}
          </div>
        </section>

        {/* 2. 설계도 */}
        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900">2. 문항 설계도</h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void recommend(4)}
                disabled={chosen.length < 2 || recBusy}
                title="지문마다 잘 맞는 유형을 지키면서 다른 조합으로 섞어요. 칸마다 손으로 바꿀 수도 있어요."
                className="h-8 rounded-lg bg-brand-600 px-3 text-[13px] font-semibold text-white hover:bg-brand-700 disabled:opacity-40"
              >
                {recBusy ? "맞추는 중…" : "유형 맞춤 다시 섞기"}
              </button>

              {chosen.length ? (
                <button
                  type="button"
                  onClick={() => void recommend(0)}
                  className="h-8 rounded-lg px-2.5 text-[13px] font-semibold text-slate-500 hover:text-slate-800"
                >
                  처음대로
                </button>
              ) : null}
            </div>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            원래 시험의 지문 묶음마다 새 지문이 들어가요. 문항마다 난이도와 유형도 바꿀 수 있어요.
          </p>
          {refExams.length ? (() => {
            /*
             * 함께 볼 기출 — 같은 학교를 먼저 보이고, 다른 학교는 「더 보기」로 접는다(선생님 2026-12-06 「너무 많아지면 목록이 길어지니」,
             * 고른 방식 「추천 먼저 + 더 보기」). 같은 학교가 없으면 최근 4개를 먼저. 고른 기출은 위에 이름표로 남아 접혀 있어도 보인다.
             */
            const toggle = (rid: string, on: boolean) => {
              const next = new Set(refOn);
              if (on) next.add(rid);
              else next.delete(rid);
              setRefOn(next);
            };
            const same = refExams.filter((r) => r.sameSchool);
            const first = same.length ? same : refExams.slice(0, 4);
            const rest = refExams.filter((r) => !first.includes(r));
            const q = refQuery.trim().toLowerCase();
            const restShown = q ? rest.filter((r) => r.label.toLowerCase().includes(q)) : rest;
            const picked = refExams.filter((r) => refOn.has(r.id));
            const row = (r: (typeof refExams)[number]) => (
              <label key={r.id} className="flex items-center gap-1.5 text-[12px] text-slate-700">
                <input
                  type="checkbox"
                  className="h-3.5 w-3.5 accent-brand-600"
                  checked={refOn.has(r.id)}
                  onChange={(e) => toggle(r.id, e.target.checked)}
                />
                {r.label}
                <span className="text-slate-400">({r.slots.length}문항 · 서술형 {r.slots.filter((x) => isSubjectiveOptionKey(x.optionKey)).length})</span>
              </label>
            );
            return (
              <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5">
                <p className="text-xs font-bold text-slate-700">
                  함께 볼 기출 <span className="font-normal text-slate-400">같은 학년 {refExams.length}개</span>
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  번호·배점·난이도는 이 시험 그대로 두고, 같은 유형이 두 번 이상 나온 칸을 고른 기출에만 있는 유형으로 바꿔요(객관식은 객관식, 서술형은 서술형끼리). 여러 개 고를수록 다양해져요.
                </p>
                {(() => {
                  /*
                   * 같은 학교 다른 시험에는 있는데 지금 틀에 없는 유형 — 호원고1 2026 2학기 기말 대조(12-10): 1차 시험 틀로 만든 동형에
                   * 2차 시험의 빈칸·추론·삽입(17.1점)이 하나도 없었다. 고르지 않은 같은 학교 기출만 본다.
                   */
                  const have = new Set(slots.map((s) => s.typeLabel));
                  const missing = new Map<string, string[]>();
                  for (const r of same.filter((x) => !refOn.has(x.id))) {
                    for (const x of r.slots) {
                      if (have.has(x.typeLabel)) continue;
                      const at = missing.get(x.typeLabel) ?? [];
                      if (!at.includes(r.label)) at.push(r.label);
                      missing.set(x.typeLabel, at);
                    }
                  }
                  if (!missing.size) return null;
                  return (
                    <p className="mt-1.5 rounded border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] text-amber-900">
                      <b>같은 학교 다른 시험에 나왔는데 이번 틀에 없는 유형:</b>{" "}
                      {[...missing.entries()].map(([t, at]) => `${t}(${at.join(", ")})`).join(" · ")}. 아래에서 그 시험을 고르면
                      겹친 칸이 그 유형으로 바뀌어요.
                    </p>
                  );
                })()}
                {picked.length ? (
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {picked.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => toggle(r.id, false)}
                        className="rounded-full border border-slate-300 bg-white px-2 py-0.5 text-[11px] text-slate-700 hover:bg-slate-100"
                        title="빼기"
                      >
                        {r.label} ×
                      </button>
                    ))}
                  </div>
                ) : null}
                <p className="mt-2 text-[11px] font-semibold text-slate-500">{same.length ? "같은 학교" : "최근 기출"}</p>
                <div className="mt-0.5 space-y-0.5">{first.map(row)}</div>
                {rest.length ? (
                  refMoreOpen ? (
                    <div className="mt-2">
                      <div className="flex items-center gap-2">
                        <p className="text-[11px] font-semibold text-slate-500">{same.length ? "다른 학교" : "그 밖의 기출"}</p>
                        {rest.length > 6 ? (
                          <input
                            value={refQuery}
                            onChange={(e) => setRefQuery(e.target.value)}
                            placeholder="학교·시험 이름으로 찾기"
                            className="ui-input h-7 flex-1 text-[11px]"
                          />
                        ) : null}
                        <button
                          type="button"
                          onClick={() => setRefMoreOpen(false)}
                          className="text-[11px] font-semibold text-slate-500 hover:text-slate-800"
                        >
                          접기
                        </button>
                      </div>
                      <div className="mt-0.5 max-h-56 space-y-0.5 overflow-y-auto">
                        {restShown.length ? restShown.map(row) : <p className="text-[11px] text-slate-400">맞는 기출이 없어요.</p>}
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setRefMoreOpen(true)}
                      className="mt-1.5 text-[11px] font-semibold text-slate-600 hover:text-slate-900"
                    >
                      ▸ {same.length ? "다른 학교" : "그 밖의"} 기출 {rest.length}개 더 보기
                    </button>
                  )
                ) : null}
              </div>
            );
          })() : null}
          {slots.some((s) => /^(sentence_insertion|irrelevant_sentence):/.test(s.optionKey)) ? (
            <p className="mt-1 text-xs text-slate-500">
              문장 삽입·무관한 문장은 6문장, 순서 배열은 5문장 이상인 지문에서 만들어요. 배정한 지문이 짧으면 지문은 그대로 두고 같은 난이도의 순서 배열·빈칸으로 바꿔 만들어요.
            </p>
          ) : null}
          {[...editedSlots.values()].some((r) => r.kindChanged || r.removed) ? (
            <p className="mt-1 text-xs text-slate-500">
              객관식↔서술형을 바꾸거나 뺀 문항이 있어 번호를 다시 매겼어요(객관식 1, 2 … · 서술형 따로). 배점은 칸에서 고칠 수 있어요.
            </p>
          ) : null}
          {(() => {
            /*
             * 이번 시험에 서답형이 없는 학교 — 지난 시험지로 만든 설계도라 서답형이 그대로 따라온다(윌링 2026-12-01).
             * 한 번에 객관식으로 바꾸거나 빼고, 칸마다 다시 고칠 수 있다.
             */
            const subj = slots.filter((s) => isSubjectiveOptionKey(s.optionKey));
            if (!subj.length) return null;
            const touched = subj.some((s) => slotEdit[s.no]?.removed || (slotEdit[s.no]?.optionKey && slotEdit[s.no]!.optionKey !== s.optionKey));
            const btn = "h-7 rounded-lg border border-slate-300 bg-white px-2.5 text-[12px] font-semibold text-slate-700 hover:bg-slate-50";
            return (
              <div className="mt-2 flex flex-wrap items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-2 text-[12px] text-slate-600">
                <span className="mr-1">
                  원래 시험지 서답형 <b>{subj.length}</b>문항 — 이번 시험이 객관식만이면
                </span>
                <button
                  type="button"
                  className={btn}
                  onClick={() =>
                    setSlotEdit((p) => {
                      const next = { ...p };
                      for (const s of subj) {
                        const level = p[s.no]?.level ?? s.level;
                        next[s.no] = { ...p[s.no], removed: undefined, points: undefined, optionKey: objectiveKeyFor(s.optionKey, level) };
                      }
                      return next;
                    })
                  }
                >
                  모두 객관식으로 바꾸기
                </button>
                <button
                  type="button"
                  className={btn}
                  onClick={() =>
                    setSlotEdit((p) => {
                      const next = { ...p };
                      for (const s of subj) next[s.no] = { ...p[s.no], optionKey: undefined, removed: true };
                      return next;
                    })
                  }
                >
                  모두 빼기
                </button>
                {touched ? (
                  <button
                    type="button"
                    className="h-7 px-1.5 text-[12px] font-semibold text-slate-500 hover:text-slate-800"
                    onClick={() =>
                      setSlotEdit((p) => {
                        const next = { ...p };
                        for (const s of subj) next[s.no] = { ...p[s.no], optionKey: undefined, removed: undefined, points: undefined };
                        return next;
                      })
                    }
                  >
                    서답형 되돌리기
                  </button>
                ) : null}
              </div>
            );
          })()}
          <ul className="mt-3 space-y-2">
            {groups.map((g, gi) => (
              <li key={gi} className="rounded-lg border border-slate-200 p-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-500">
                    지문 {gi + 1}
                    {g.filter((x) => !slotEdit[x.no]?.removed).length >= 2 ? (
                      <span className="ml-1.5 font-semibold text-brand-700">한 지문 {g.filter((x) => !slotEdit[x.no]?.removed).length}문항</span>
                    ) : null}
                  </span>
                  <select
                    id={`assign-${gi}`}
                    className="ui-input h-8 max-w-[260px] py-0 text-[13px]"
                    value={assignment[gi] ?? -1}
                    disabled={!chosen.length}
                    onChange={(e) => setOverride({ ...override, [gi]: Number(e.target.value) })}
                  >
                    {!chosen.length ? <option value={-1}>지문을 먼저 골라 주세요</option> : null}
                    {chosen.map((c, i) => (
                      <option key={i} value={i}>
                        {i + 1}. {labelOf(c)}
                      </option>
                    ))}
                  </select>
                </div>
                {(() => {
                  // 지문을 잘라 쓰는 유형(순서·삽입·무관)이 묶음에 끼면 그 문항은 지문을 따로 찍는다 — 같은 글이 두 번 보인다
                  const live = g.filter((x) => !slotEdit[x.no]?.removed);
                  const cut = live.filter((x) => /^(order|sentence_insertion|irrelevant_sentence):/.test(slotEdit[x.no]?.optionKey ?? x.optionKey));
                  if (live.length < 2 || !cut.length) return null;
                  return (
                    <p className="mt-1 text-[11px] text-amber-700">
                      {cut.map((x) => editedSlots.get(x.no)?.no ?? x.no).join("·")}번은 지문을 잘라 쓰는 유형이라 시험지에 지문이 따로 한 번 더 찍혀요. 한
                      지문에 한 번만 찍으려면 다른 유형으로 바꾸거나 떼어 주세요.
                    </p>
                  );
                })()}
                {rec && rec.assignment[gi] === assignment[gi] && rec.reasons[gi] ? (
                  <p className="mt-1 text-[11px] text-brand-700">추천 · {rec.reasons[gi]}</p>
                ) : null}
                <ul className="mt-1.5 space-y-1">
                  {g.map((s) => (
                    <li key={s.no} className={`flex flex-wrap items-center gap-1.5 text-[13px]${editOf(s.no).removed ? " opacity-40" : ""}`}>
                      <b className="w-10 shrink-0" title={editedSlots.get(s.no)?.no !== s.no ? `원래 시험지 ${s.no}번` : undefined}>
                        {editOf(s.no).removed ? <s>{s.no}</s> : (editedSlots.get(s.no)?.no ?? s.no)}
                      </b>
                      <select
                        aria-label={`${s.no}번 난이도`}
                        className={`h-7 shrink-0 rounded border px-1 text-[11px] font-bold ${LV[(editOf(s.no).level ?? s.level) === "하" ? "중" : (editOf(s.no).level ?? s.level)]}`}
                        value={(editOf(s.no).level ?? s.level) === "하" ? "중" : (editOf(s.no).level ?? s.level)}
                        onChange={(e) => {
                          // 난이도를 바꾸면 상·하 버전이 있는 유형은 그 버전으로 같이 바꾼다(유형 이름의 「난이도 상/하」와 어긋나지 않게)
                          const level = e.target.value as "상" | "중" | "하";
                          const cur = editOf(s.no).optionKey ?? s.optionKey;
                          const [b, l, d, c] = cur.split(":");
                          let optionKey: string | undefined;
                          if (d === "low" || d === "high" || d === "mid") {
                            const want = `${b}:${l}:${level === "상" ? "high" : "low"}:${c}`;
                            if (typeChoices.some((t) => t.key === want)) optionKey = want;
                          }
                          setEdit(s.no, optionKey ? { level, optionKey } : { level });
                        }}
                      >
                        <option value="상">상</option>
                        <option value="중">중</option>
                      </select>
                      <select
                        aria-label={`${s.no}번 유형`}
                        className="ui-input h-7 min-w-0 flex-1 py-0 text-[12px]"
                        value={editOf(s.no).optionKey ?? s.optionKey}
                        onChange={(e) => setEdit(s.no, { optionKey: e.target.value })}
                      >
                        {typeChoices.some((t) => t.key === (editOf(s.no).optionKey ?? s.optionKey)) ? null : (
                          <option value={s.optionKey}>{s.typeLabel}</option>
                        )}
                        {typeFamilies.map((f) => (
                          <optgroup key={f} label={f}>
                            {typeChoices
                              .filter((t) => t.family === f)
                              .map((t) => (
                                <option key={t.key} value={t.key}>
                                  {t.label}
                                </option>
                              ))}
                          </optgroup>
                        ))}
                      </select>
                      {/* 배점 — 선생님이 고칠 수 있게(윌링 2026-11-26 「배점 수정도 가능하게」) */}
                      <label className="flex shrink-0 items-center gap-0.5 text-slate-500">
                        <input
                          type="number"
                          inputMode="decimal"
                          step="0.1"
                          min="0"
                          max="100"
                          aria-label={`${s.no}번 배점`}
                          className="h-7 w-14 rounded border border-slate-300 px-1 text-right text-[12px] tabular-nums"
                          value={editOf(s.no).points ?? editedSlots.get(s.no)?.points ?? ""}
                          onChange={(e) => {
                            const v = e.target.value.trim();
                            setEdit(s.no, { points: v === "" ? undefined : Number(v) });
                          }}
                        />
                        점
                      </label>
                      {(() => {
                        // 지문 묶기·떼기 — 앞 번호와 같은 지문으로 묶어 1지문 다문항을 만들거나, 묶음에서 떼어 따로 지문을 준다(2026-12-03)
                        const i = slots.findIndex((x) => x.no === s.no);
                        if (i <= 0) return null;
                        const origSame = slots[i]!.group === slots[i - 1]!.group;
                        const nowSame = linked.slots[i]!.group === linked.slots[i - 1]!.group;
                        const want = nowSame ? "own" : "prev";
                        return (
                          <button
                            type="button"
                            aria-label={nowSame ? `${s.no}번 지문 떼기` : `${s.no}번 위 지문에 묶기`}
                            title={
                              nowSame
                                ? "위 번호와 다른 지문을 줘요(묶음에서 떼기)"
                                : "위 번호와 같은 지문으로 내요 — 한 지문 여러 문항([n~m] 다음 글을 읽고)"
                            }
                            onClick={() => setEdit(s.no, { passageLink: (want === "prev") === origSame ? undefined : want })}
                            className="h-7 shrink-0 rounded px-1.5 text-[11px] font-semibold text-slate-500 hover:bg-slate-100 hover:text-brand-700"
                          >
                            {nowSame ? "떼기" : "↑ 묶기"}
                          </button>
                        );
                      })()}
                      <button
                        type="button"
                        aria-label={editOf(s.no).removed ? `${s.no}번 다시 넣기` : `${s.no}번 빼기`}
                        title={editOf(s.no).removed ? "다시 넣기" : "이 번호는 만들지 않기"}
                        onClick={() => setEdit(s.no, { removed: editOf(s.no).removed ? undefined : true })}
                        className="h-7 shrink-0 rounded px-1.5 text-[11px] font-semibold text-slate-500 hover:bg-slate-100 hover:text-red-600"
                      >
                        {editOf(s.no).removed ? "다시 넣기" : "빼기"}
                      </button>
                      <span className={`w-full pl-11 text-[11px] ${s.substituted ? "text-amber-700" : "text-slate-400"}`}>
                        {(() => {
                          const n = sentencesOf(assignment[gi] ?? -1);
                          const key = editOf(s.no).optionKey ?? s.optionKey;
                          const fb = n != null ? shortPassageFallback(key, n, editOf(s.no).level ?? s.level) : null;
                          if (!fb) return null;
                          return (
                            <b className="mr-1 font-semibold text-amber-700">
                              지문이 짧아(약 {n}문장) {/빈칸/.test(fb) ? "빈칸으로" : "순서 배열로"} 만들어요 ·
                            </b>
                          );
                        })()}
                        {s.fromRef ? <b className="mr-1 font-semibold text-brand-700">다른 기출({s.fromRef})의 꼴 ·</b> : null}
                        원래 시험지: {s.sourceType}
                        {s.sourceKind ? ` · ${s.sourceKind === "textbook" ? "교과서" : "모의고사·외부"} 지문` : ""}
                        {s.answerStyle
                          ? ` · 정답 ${s.answerStyle === "verbatim" ? "본문 그대로" : s.answerStyle === "paraphrase" ? "바꿔 말하기" : "일부 본문 표현"}`
                          : ""}
                        {s.passageRewritten ? " · 지문 바꿔 씀" : ""}
                        {s.substituted ? " → 똑같은 유형이 없어 가장 가까운 유형으로 만들어요" : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="sticky bottom-3 flex flex-wrap items-center justify-end gap-3 rounded-xl border border-slate-200 bg-white/95 px-4 py-3 shadow-lg backdrop-blur">
        {message ? <span className="text-sm text-red-600">{message}</span> : null}
        <label className="flex items-center gap-1.5 text-sm text-slate-700">
          <span className="font-semibold">회차</span>
          <select
            aria-label="한 번에 만들 회차 수"
            value={rounds}
            onChange={(e) => setRounds(Number(e.target.value))}
            className="ui-input h-9 w-auto py-0 text-sm"
          >
            {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n === 1 ? `${round}차 1회` : `${round}차~${round + n - 1}차 ${n}회`}
              </option>
            ))}
          </select>
        </label>
        {rounds > 1 ? (
          <span className="text-xs text-slate-500">2회차부터는 지문마다 유형을 새로 섞어요</span>
        ) : null}
        <span className="text-sm text-slate-500">
          {makeCount * rounds}문항 · 약 {(makeCount * rounds * pricePerQuestion).toLocaleString("ko-KR")}크레딧 (만든 문항 수만큼)
        </span>
        <button
          type="button"
          onClick={create}
          disabled={busy || chosen.length === 0}
          className="h-10 rounded-lg bg-brand-600 px-5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
        >
          {busy ? "만드는 중…" : rounds > 1 ? `동형모의고사 ${rounds}회 만들기` : "동형모의고사 만들기"}
        </button>
      </div>
      {mockOpen ? (
        <MockPassagePickerModal
          initialSource={pickerSource}
          allowTextbook={textbookOpen}
          onPick={addMock}
          onClose={() => setMockOpen(false)}
        />
      ) : null}
    </div>
  );
}
