/**
 * 동형모의고사 「유형 맞춤 추천」 — 새 지문마다 어떤 유형이 잘 맞는지 재서, 원래 시험의 칸(유형)에 지문을 짝짓는다.
 * 선생님 2026-12-02: 「무조건 랜덤 배정이 아니라 새 지문이 각각 어떤 유형이 유력한지 파악하고 매칭 — 추천 버튼으로,
 * 사용자가 수정·선택하게」. 모델을 부르지 않고 글의 생김새(문장 수·길이·연결어·대화·숫자·단원 문법)만 본다.
 */
// 글의 특징은 서버에서 잰다(passage-features.ts — 단원 문법 표가 커서 화면에 싣지 않는다)

export type PassageFeatures = {
  words: number;
  sentences: number;
  /** 따옴표 대화·인용이 차지하는 몫(0~1) */
  quoteShare: number;
  /** 이야기 글(과거 시제·인물 이름)로 보이는가 */
  narrative: boolean;
  /** 결론·주장 표지(therefore, thus, in short, must, the key …) 수 */
  claimMarks: number;
  /** 대조·전환 연결어(however, but, instead, on the other hand …) 수 */
  turnMarks: number;
  /** 앞 문장을 받는 지시어·연결어로 시작하는 문장 수(순서·삽입 단서) */
  linkStarts: number;
  /** 숫자·퍼센트·연도 */
  numbers: number;
  /** 어법 자리가 될 만한 구조(관계사·분사·to부정사·수동) 수 */
  grammarSpots: number;
  /** 이번 시험 범위 단원 문법이 쓰인 문장 수와 그 문법 이름 */
  unitSentences: number;
  unitTitles: string[];
};

/** 한 칸(유형 키)에 이 지문이 얼마나 맞는지 — 점수(높을수록 잘 맞음)와 까닭 한두 마디 */
export function slotFit(optionKey: string, f: PassageFeatures): { score: number; why: string[] } {
  const code = optionKey.split(":").pop() ?? "";
  const type = optionKey.split(":")[0] ?? "";
  const why: string[] = [];
  let s = 0;
  const longEnough = f.sentences >= 6;
  // 길이: 너무 짧은 지문은 대부분 유형에서 깎는다
  if (f.words < 90) s -= 2;

  if (/^(sentence_insertion|irrelevant_sentence)$/.test(type) || code === "순서추론") {
    if (!longEnough) s -= 8;
    else {
      s += 2 + Math.min(4, f.linkStarts);
      why.push(`문장 ${f.sentences}개`);
      if (f.linkStarts >= 2) why.push("앞뒤를 잇는 말이 많음");
    }
    if (f.quoteShare > 0.3) s -= 2;
  } else if (/제시어배열|문법조건영작/.test(code)) {
    if (f.unitSentences > 0) {
      s += 8;
      why.push(`단원 문법(${f.unitTitles.join("·")})`);
    }
    if (f.claimMarks > 0) s += 1;
  } else if (type === "grammar") {
    s += Math.min(5, Math.floor(f.grammarSpots / 6));
    if (f.unitSentences > 0) {
      s += 2;
      why.push(`단원 문법(${f.unitTitles.join("·")})`);
    }
    if (f.words >= 130) s += 1;
    if (f.grammarSpots >= 18) why.push("어법 자리가 많음");
    if (f.quoteShare > 0.4) s -= 2;
  } else if (type === "vocabulary") {
    if (f.words >= 130) {
      s += 2;
      why.push("내용어가 넉넉함");
    }
    if (f.turnMarks >= 2) {
      s += 2;
      why.push("대조 흐름");
    }
    if (f.quoteShare > 0.4) s -= 2;
  } else if (/^(content_true|content_false|content_count)$/.test(type)) {
    if (f.narrative) {
      s += 4;
      why.push("이야기·사실이 많음");
    }
    if (f.numbers >= 2) {
      s += 3;
      why.push("숫자·사실 정보");
    }
    if (f.claimMarks >= 2 && !f.narrative) s -= 1;
  } else if (/^(title|topic|summary_mcq)$/.test(type) || /요약완성|요약문|요약표|주제문/.test(code)) {
    if (f.claimMarks > 0) {
      s += 2 + Math.min(3, f.claimMarks);
      why.push("주장·결론 문장이 있음");
    }
    if (f.turnMarks >= 1) s += 1;
    if (f.narrative) {
      s -= 3;
      why.push("이야기 글이라 요지가 흐림");
    }
    if (f.quoteShare > 0.4) s -= 2;
  } else if (type === "sentence_blank") {
    if (f.claimMarks > 0) {
      s += 2 + Math.min(2, f.claimMarks);
      why.push("핵심 문장이 분명함");
    }
    if (f.turnMarks >= 1) {
      s += 2;
      why.push("대조 흐름");
    }
    if (f.narrative && !/빈칸단어/.test(code)) s -= 2;
  } else if (type === "underlined_inference" || /지칭|특정표현/.test(code)) {
    if (f.quoteShare > 0.1) {
      s += 2;
      why.push("인용·비유 표현");
    }
    if (f.narrative && /심경/.test(code)) {
      s += 4;
      why.push("이야기 글");
    }
    if (f.claimMarks > 0) s += 1;
  }
  return { score: s, why: why.slice(0, 2) };
}

/**
 * 한 지문 여러 문항(원래 시험에서 같은 지문으로 2문항 이상 낸 자리) — 길고 문장이 많은 지문(교과서 긴 본문 등)이
 * 맞는다. 짧은 지문에 여러 문항을 붙이면 표시가 겹치고 답이 서로 드러난다(선생님 2026-12-02 「긴 지문은 다문항」).
 */
export function multiFit(questions: number, f: PassageFeatures): { score: number; why: string[] } {
  if (questions < 2) return { score: 0, why: [] };
  const long = f.words >= 200 || f.sentences >= 10;
  const short = f.words < 140 || f.sentences < 7;
  const score = (long ? 4 : 0) + (f.words >= 260 ? 2 : 0) - (short ? 6 : 0);
  return { score: score * (questions - 1), why: long ? [`긴 지문(${f.sentences}문장) · ${questions}문항`] : [] };
}

/**
 * 칸 묶음(단위)마다 지문을 하나씩 — 점수 합이 가장 크게(헝가리안). 지문이 칸보다 적으면 null(예전 배정을 쓴다).
 * unitKeys[u] = 그 단위 문항들의 유형 키, unitKinds[u]·passageKinds[p] = 교과서/모의 갈래(같으면 더 준다),
 * fixed[u] = 선생님이 손으로 정한 지문(그대로 둔다). 빈 단위(뺀 문항만)는 -1.
 */
export function recommendAssignment(
  unitKeys: string[][],
  features: PassageFeatures[],
  opts: { unitKinds?: (string | null)[]; passageKinds?: (string | null)[]; fixed?: (number | null)[]; jitter?: number } = {}
): { assignment: number[]; reasons: string[] } | null {
  const units = unitKeys.map((keys, u) => ({ u, keys })).filter((x) => x.keys.length > 0 && opts.fixed?.[x.u] == null);
  const taken = new Set((opts.fixed ?? []).filter((x): x is number => x != null && x >= 0));
  const free = features.map((_, p) => p).filter((p) => !taken.has(p));
  if (units.length > free.length) return null;
  const score = (u: number, p: number) => {
    let s = unitKeys[u]!.reduce((a, k) => a + slotFit(k, features[p]!).score, 0);
    const uk = opts.unitKinds?.[u];
    const pk = opts.passageKinds?.[p];
    if (uk && pk) s += uk === pk ? 3 : -3;
    s += multiFit(unitKeys[u]!.length, features[p]!).score;
    // 350낱말 넘는 긴 지문(합친 교과서 본문 등)은 한 문항 자리보다 다문항 자리로(2026-12-03 「1지문 다문항은 길어도 된다」)
    if (unitKeys[u]!.length < 2 && features[p]!.words > 350) s -= 8;
    return s;
  };
  // 헝가리안(최소 비용) — 행 = 단위, 열 = 남은 지문
  const n = units.length;
  const m = free.length;
  // jitter: 잘 맞는 것들 사이에서 섞기(「유형 맞춤 다시 섞기」) — 점수에 0~jitter 를 더한다
  const j = opts.jitter ?? 0;
  const cost = units.map(({ u }) => free.map((p) => -(score(u, p) + (j > 0 ? Math.random() * j : 0))));
  const INF = 1e9;
  const uPot = new Array(n + 1).fill(0);
  const vPot = new Array(m + 1).fill(0);
  const way = new Array(m + 1).fill(0);
  const match = new Array(m + 1).fill(0); // match[j] = 행(1-based)
  for (let i = 1; i <= n; i++) {
    match[0] = i;
    let j0 = 0;
    const minv = new Array(m + 1).fill(INF);
    const used = new Array(m + 1).fill(false);
    do {
      used[j0] = true;
      const i0 = match[j0];
      let delta = INF;
      let j1 = 0;
      for (let j = 1; j <= m; j++) {
        if (used[j]) continue;
        const cur = cost[i0 - 1]![j - 1]! - uPot[i0] - vPot[j];
        if (cur < minv[j]) {
          minv[j] = cur;
          way[j] = j0;
        }
        if (minv[j] < delta) {
          delta = minv[j];
          j1 = j;
        }
      }
      for (let j = 0; j <= m; j++) {
        if (used[j]) {
          uPot[match[j]] += delta;
          vPot[j] -= delta;
        } else minv[j] -= delta;
      }
      j0 = j1;
    } while (match[j0] !== 0);
    do {
      const j1 = way[j0];
      match[j0] = match[j1];
      j0 = j1;
    } while (j0);
  }
  const assignment = unitKeys.map((_, u) => opts.fixed?.[u] ?? -1);
  for (let j = 1; j <= m; j++) if (match[j] > 0) assignment[units[match[j] - 1]!.u] = free[j - 1]!;
  const reasons = unitKeys.map((keys, u) => {
    const p = assignment[u]!;
    if (p < 0 || !keys.length) return "";
    const multi = multiFit(keys.length, features[p]!).why;
    const why = [...new Set([...multi, ...keys.flatMap((k) => slotFit(k, features[p]!).why)])].slice(0, 2);
    return why.join(" · ");
  });
  return { assignment, reasons };
}
