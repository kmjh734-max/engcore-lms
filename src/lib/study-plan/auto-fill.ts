"use server";

import { getCurrentProfile } from "@/lib/auth/get-profile";
import { getTodayIsoKorea } from "@/lib/date/korea-today";
import { createAdminClient } from "@/lib/supabase/admin";
import { isStudyPlanEnabled } from "@/lib/study-plan/access";
import { ensureStudentScheduleDailyTasks } from "@/lib/listening/schedule/today-summary";
import {
  dayNumberOf,
  loadPlanFacts,
  monthEnd,
  one,
  planAreaKind,
  type AutoFillArea,
} from "@/lib/study-plan/plan-done";
import { type PlanFacts } from "@/lib/study-plan/plan-match";
import { loadExcludedSetIds } from "@/lib/vocab/exclusions";
import { continueVocabDays, lastVocabRun } from "@/lib/study-plan/vocab-continue";

/** 일정표 회차 하나에 채워 넣을 한 줄 */
export interface AutoFillCell {
  week: number;
  index: number;
  /** 그 날짜에 실제로 한 것 — 없으면 빈 문자열 */
  text: string;
}


/**
 * 학생이 실제로 한 듣기·단어 기록을 일정표 회차 날짜에 맞춰 돌려준다.
 *
 * 일정표의 '듣기'·'영단어' 줄을 손으로 채우지 않아도 되도록, 회차 날짜마다
 * 그날 한 것을 한 줄로 만들어 준다. 채울지 말지는 화면에서 선생님이 고른다.
 */
export async function loadAutoFill(input: {
  studentId: string;
  area: AutoFillArea;
  /** 주차별 회차 날짜: { "1": ["2026-09-01", …] } */
  sessionDates: Record<string, string[]>;
}): Promise<{ ok: true; cells: AutoFillCell[] } | { ok: false; message: string }> {
  const profile = await getCurrentProfile();
  if (!profile || !["admin", "teacher"].includes(profile.role) || !profile.academy_id) {
    return { ok: false, message: "권한이 없어요." };
  }
  if (!(await isStudyPlanEnabled(profile.academy_id))) {
    return { ok: false, message: "권한이 없어요." };
  }

  const slots: { week: number; index: number; date: string }[] = [];
  for (const [week, list] of Object.entries(input.sessionDates)) {
    (list ?? []).forEach((date, index) => {
      if (date) slots.push({ week: Number(week), index, date });
    });
  }
  if (slots.length === 0) {
    return { ok: false, message: "회차 날짜를 먼저 넣어 주세요." };
  }
  const dates = [...new Set(slots.map((s) => s.date))].sort();
  const first = dates[0]!;
  const last = dates[dates.length - 1]!;

  const admin = createAdminClient();
  const { data: student } = await admin
    .from("profiles")
    .select("id, academy_id")
    .eq("id", input.studentId)
    .maybeSingle();
  if (!student || student.academy_id !== profile.academy_id) {
    return { ok: false, message: "우리 학원 학생이 아니에요." };
  }

  const byDate =
    input.area === "listening"
      ? await listeningByDate(admin, input.studentId, first, last)
      : await vocabByDate(admin, input.studentId, first, last);

  return {
    ok: true,
    cells: slots.map((s) => ({ week: s.week, index: s.index, text: byDate.get(s.date) ?? "" })),
  };
}

/** 날짜마다 그날 끝낸 듣기 세트 이름 */
async function listeningByDate(
  admin: ReturnType<typeof createAdminClient>,
  studentId: string,
  first: string,
  last: string,
): Promise<Map<string, string>> {
  const { data } = await admin
    .from("listening_daily_tasks")
    .select("task_date, status, completed_count, total_count, set:listening_sets(title)")
    .eq("student_id", studentId)
    .gte("task_date", first)
    .lte("task_date", last);

  const out = new Map<string, string[]>();
  for (const r of data ?? []) {
    const title = one(r.set as { title: string } | { title: string }[] | null)?.title ?? "듣기";
    const done = Number(r.completed_count ?? 0);
    const total = Number(r.total_count ?? 0);
    const label =
      r.status === "completed"
        ? title
        : total > 0
          ? `${title} (${done}/${total})`
          : `${title} (안 함)`;
    const list = out.get(String(r.task_date)) ?? [];
    if (!list.includes(label)) list.push(label);
    out.set(String(r.task_date), list);
  }
  return new Map([...out].map(([d, list]) => [d, list.join(", ")]));
}

/** 날짜마다 그날 끝낸 단어장 단계 수 */
async function vocabByDate(
  admin: ReturnType<typeof createAdminClient>,
  studentId: string,
  first: string,
  last: string,
): Promise<Map<string, string>> {
  const fromUtc = new Date(`${first}T00:00:00+09:00`).toISOString();
  const toUtc = new Date(`${last}T23:59:59+09:00`).toISOString();
  const { data } = await admin
    .from("vocab_stage_progress")
    .select(
      "stage1_completed_at, stage2_completed_at, stage3_completed_at, stage4_passed_at, set:vocab_sets(title)",
    )
    .eq("student_id", studentId)
    .gte("updated_at", fromUtc)
    .lte("updated_at", toUtc);

  /** 날짜 → 단어장 이름 → 끝낸 단계 수 */
  const byDate = new Map<string, Map<string, number>>();
  for (const r of data ?? []) {
    const title = one(r.set as { title: string } | { title: string }[] | null)?.title ?? "단어장";
    for (const key of [
      "stage1_completed_at",
      "stage2_completed_at",
      "stage3_completed_at",
      "stage4_passed_at",
    ] as const) {
      const at = (r as unknown as Record<string, string | null>)[key];
      if (!at || at < fromUtc || at > toUtc) continue;
      // UTC 시각을 한국 날짜로
      const iso = new Date(new Date(at).getTime() + 9 * 3600 * 1000).toISOString().slice(0, 10);
      const per = byDate.get(iso) ?? new Map<string, number>();
      per.set(title, (per.get(title) ?? 0) + 1);
      byDate.set(iso, per);
    }
  }

  return new Map(
    [...byDate].map(([d, per]) => [
      d,
      [...per].map(([title, n]) => `${title} ${n}단계`).join(", "),
    ]),
  );
}


/** 이 학생에게 배정된 듣기 세트·단어장 이름 (반 배정 + 개별 배정) */
export async function loadAssignedTitles(
  studentId: string,
): Promise<{ ok: true; listening: string[]; vocab: string[] } | { ok: false; message: string }> {
  const profile = await getCurrentProfile();
  if (!profile || !["admin", "teacher"].includes(profile.role) || !profile.academy_id) {
    return { ok: false, message: "권한이 없어요." };
  }
  if (!(await isStudyPlanEnabled(profile.academy_id))) {
    return { ok: false, message: "권한이 없어요." };
  }

  const admin = createAdminClient();
  const { data: members } = await admin
    .from("class_students")
    .select("class_id")
    .eq("student_id", studentId);
  const classIds = [...new Set((members ?? []).map((m) => String(m.class_id)))];

  const [excluded, listenMine, listenClass, vocabMine, vocabClass] = await Promise.all([
    loadExcludedSetIds(studentId),
    admin.from("listening_assignments").select("set:listening_sets(title)").eq("student_id", studentId),
    classIds.length
      ? admin.from("listening_assignments").select("set:listening_sets(title)").in("class_id", classIds)
      : Promise.resolve({ data: [] as { set: { title: string } | null }[] }),
    admin.from("vocab_assignments").select("set_id, set:vocab_sets(title)").eq("student_id", studentId),
    classIds.length
      ? admin.from("vocab_assignments").select("set_id, set:vocab_sets(title)").in("class_id", classIds)
      : Promise.resolve({ data: [] as { set: { title: string } | null }[] }),
  ]);

  const titles = (...groups: Array<{ data: unknown }>) => {
    const out: string[] = [];
    for (const g of groups) {
      for (const r of (g.data ?? []) as Array<{ set_id?: string; set: unknown }>) {
        if (r.set_id && excluded.has(r.set_id)) continue; // 이 학생에게서만 뺀 단어장
        const t = one(r.set as { title: string } | { title: string }[] | null)?.title;
        if (t && !out.includes(t)) out.push(t);
      }
    }
    return out;
  };

  return {
    ok: true,
    listening: titles(listenClass, listenMine),
    vocab: titles(vocabClass, vocabMine),
  };
}


/** 일정표 한 영역 줄을 통째로 채울 내용 */
export interface PlanFillRow {
  /** 영역 이름 — "듣기" / "영단어" */
  area: string;
  /** 교재명 칸에 넣을 글 */
  textbook: string;
  /** 회차마다 진도 칸에 넣을 글 */
  cells: AutoFillCell[];
}

/** [1,2,3,5,6] → "1~3, 5~6" */
function numberRanges(nums: number[]): string {
  const sorted = [...new Set(nums)].sort((a, b) => a - b);
  const parts: string[] = [];
  let start = sorted[0];
  let prev = sorted[0];
  for (const n of sorted.slice(1)) {
    if (n === prev + 1) {
      prev = n;
      continue;
    }
    parts.push(start === prev ? `${start}` : `${start}~${prev}`);
    start = n;
    prev = n;
  }
  if (start !== undefined) parts.push(start === prev ? `${start}` : `${start}~${prev}`);
  return parts.join(", ");
}


/**
 * 교재명 칸에 넣을 단어장 이름 하나를 고른다.
 *
 * 제목은 "EngCore 중학필수 Day57 주요 필수 단어 ★"처럼 길다. 교재명 칸에는
 * 책 이름만 있으면 되므로 Day 앞까지 자르고, 배정된 것이 여러 개면
 * 낱말 단위로 겹치는 앞머리만 남긴다 → "EngCore 중학필수".
 */
function bookNameOf(titles: string[]): string {
  const names = titles
    .map((t) => {
      const cut = /^(.*?)\s*day\s*0*\d+/i.exec(t);
      return (cut ? cut[1]! : t).trim();
    })
    .filter(Boolean);
  if (names.length === 0) return "";
  if (names.length === 1) return names[0]!;

  const words = names.map((n) => n.split(/\s+/));
  const head: string[] = [];
  for (let i = 0; i < words[0]!.length; i += 1) {
    const w = words[0]![i];
    if (words.every((ws) => ws[i] === w)) head.push(w!);
    else break;
  }
  // 겹치는 앞머리가 없으면 첫 이름을 그대로 쓴다
  return head.length ? head.join(" ") : names[0]!;
}

/**
 * 배정된 듣기·단어를 일정표 회차에 차례대로 깔아 준다.
 *
 * 듣기는 배정할 때 이미 날짜별로 몇 번 문항을 풀지가 정해져 있으므로,
 * 회차 날짜부터 다음 회차 날짜 사이에 풀 것을 "중3 20회 1~5번" 꼴로 모은다.
 * 단어는 적힌 칸을 두고 빈칸만, 앞에 하던 Day 에 이어서 "Day 1, 2" 꼴로 넣는다.
 */
export async function loadAssignedPlan(input: {
  studentId: string;
  /** 이 일정표가 다루는 달 — 이 달을 벗어난 과제는 끌어오지 않는다 */
  year: number;
  month: number;
  /** 주차별 회차 날짜: { "1": ["2026-09-01", …] } */
  sessionDates: Record<string, string[]>;
  /** 단어 한 회차에 며칠 치를 볼지 */
  vocabDaysPerSession: number;
  /** 「듣기 채우기」·「단어 채우기」 — 누른 것만 채운다 */
  kind: AutoFillArea;
  /** 지금 화면의 단어 줄 — 교재명과 적힌 칸(저장 전 것). 지운 칸을 앞에 이어 채우려고 본다 */
  vocabNow?: { textbook: string; cells: { week: number; index: number; text: string; skip?: boolean }[] };
}): Promise<{ ok: true; rows: PlanFillRow[] } | { ok: false; message: string }> {
  const profile = await getCurrentProfile();
  if (!profile || !["admin", "teacher"].includes(profile.role) || !profile.academy_id) {
    return { ok: false, message: "권한이 없어요." };
  }
  if (!(await isStudyPlanEnabled(profile.academy_id))) {
    return { ok: false, message: "권한이 없어요." };
  }

  const slots: { week: number; index: number; date: string }[] = [];
  for (const [week, list] of Object.entries(input.sessionDates)) {
    (list ?? []).forEach((date, index) => {
      if (date) slots.push({ week: Number(week), index, date });
    });
  }
  if (slots.length === 0) {
    return { ok: false, message: "회차 날짜를 먼저 넣어 주세요." };
  }
  slots.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.index - b.index));

  const admin = createAdminClient();
  const { data: student } = await admin
    .from("profiles")
    .select("id, academy_id")
    .eq("id", input.studentId)
    .maybeSingle();
  if (!student || student.academy_id !== profile.academy_id) {
    return { ok: false, message: "우리 학원 학생이 아니에요." };
  }

  if (input.kind === "vocab") {
    const vocab = await vocabPlanRow(admin, input, slots);
    return vocab ? { ok: true, rows: [vocab] } : { ok: false, message: "이 학생에게 배정된 단어장이 아직 없어요." };
  }

  /*
   * 듣기 일일 과제는 학생이 듣기 화면을 열 때 앞으로 30일 치씩 만들어진다. 오늘 배정하고 학생이 아직
   * 열지 않았으면 과제가 하나도 없어 「배정된 것이 없다」고 나왔다(2026-10-05 장하은: 오늘 배정, 과제 0).
   * 일정표가 다루는 달 끝까지 과제를 먼저 만들어 둔다 — 학생 화면이 만들 것과 같은 과제다.
   */
  const lastDay = monthEnd(input.year, input.month);
  const today = getTodayIsoKorea();
  if (lastDay >= today) {
    const days = Math.round((Date.parse(lastDay) - Date.parse(today)) / 86400000);
    try {
      await ensureStudentScheduleDailyTasks(admin, input.studentId, today, { futureDays: Math.max(30, days + 1) });
    } catch {
      /* 못 만들면 있는 과제만으로 채운다 */
    }
  }

  const listening = await listeningPlanRow(admin, input.studentId, slots, lastDay);
  return listening
    ? { ok: true, rows: [listening] }
    : { ok: false, message: "이 달에 배정된 듣기가 아직 없어요." };
}


/**
 * 배정된 듣기를 회차마다 "중3 20회 1~5번"으로.
 *
 * 선생님 지적(2026-09-28): 학생에게 배정된 듣기 일정과 학습일정표가 안 맞는다.
 * 마지막 회차부터 20일 뒤까지를 끌어와 놓고, 그 사이 것을 전부 마지막 회차 한 칸에
 * 몰아넣고 있었다. 9월 일정표인데 10월 20일 치까지 한 칸에 들어갔다.
 * 이제 그 달 안에서만 끌어오고, 회차마다 다음 회차 전날까지만 담는다.
 */
export async function listeningPlanRow(
  admin: ReturnType<typeof createAdminClient>,
  studentId: string,
  slots: { week: number; index: number; date: string }[],
  monthLast: string,
): Promise<PlanFillRow | null> {
  const first = slots[0]!.date;
  const last = monthLast;
  if (last < first) return null;

  const { data: tasks } = await admin
    .from("listening_daily_tasks")
    .select("task_date, set_id, question_ids, assignment_id, set:listening_sets(title)")
    .eq("student_id", studentId)
    .gte("task_date", first)
    .lte("task_date", last)
    .order("task_date");
  if (!tasks || tasks.length === 0) return null;

  /*
   * 하루 몇 문항씩인지(배정의 questions_per_day)를 칸에 함께 적는다.
   * 선생님 말씀(2026-10-21): 듣기를 2개씩 풀기로 배정했는데 일정표에는 그렇게 안 보인다 — 회차 칸은
   * 다음 수업 전날까지 풀 분량을 묶어(수·목 → 1~5번) 하루 양이 안 보였다. 묶음은 두고 하루 양을 덧붙인다.
   */
  const assignmentIds = [...new Set(tasks.map((t) => String(t.assignment_id ?? "")).filter(Boolean))];
  const { data: assignments } = assignmentIds.length
    ? await admin.from("listening_schedule_assignments").select("id, questions_per_day").in("id", assignmentIds)
    : { data: [] as { id: string; questions_per_day: number }[] };
  const perDayOf = new Map((assignments ?? []).map((a) => [String(a.id), Number(a.questions_per_day)]));
  /** 세트 이름 → 하루 문항 수 */
  const perDayByTitle = new Map<string, number>();

  // 문항 id → 문항 번호
  const setIds = [...new Set(tasks.map((t) => String(t.set_id)))];
  const { data: questions } = await admin
    .from("listening_questions")
    .select("id, order_index")
    .in("set_id", setIds);
  const orderOf = new Map((questions ?? []).map((q) => [String(q.id), Number(q.order_index)]));

  /** 회차 → 세트 이름 → 문항 번호들 */
  const perSlot = new Map<string, Map<string, number[]>>();
  const titles: string[] = [];
  for (const t of tasks) {
    const date = String(t.task_date);
    /*
     * 이 날짜가 속하는 회차 = 이 날 이하인 마지막 회차.
     * 회차 칸에는 「그 수업 날부터 다음 수업 전날까지」 할 것만 담는다. 마지막 회차는
     * 그 달 말일까지만 담는다(위에서 이미 달 안으로 잘라 읽었다).
     */
    let slot = -1;
    for (let i = 0; i < slots.length; i += 1) {
      if (slots[i]!.date <= date) slot = i;
    }
    if (slot < 0) continue; // 첫 회차보다 이른 날은 건너뛴다

    const title = one(t.set as { title: string } | { title: string }[] | null)?.title ?? "듣기";
    if (!titles.includes(title)) titles.push(title);
    const perDay = perDayOf.get(String(t.assignment_id ?? ""));
    if (perDay && !perDayByTitle.has(title)) perDayByTitle.set(title, perDay);
    const key = `${slots[slot]!.week}-${slots[slot]!.index}`;
    const per = perSlot.get(key) ?? new Map<string, number[]>();
    const nums = per.get(title) ?? [];
    for (const qid of (t.question_ids ?? []) as string[]) {
      const n = orderOf.get(String(qid));
      if (n) nums.push(n);
    }
    per.set(title, nums);
    perSlot.set(key, per);
  }

  // 교재명은 세트가 든 폴더 이름 하나 — "중3 듣기"
  const { data: folder } = await admin
    .from("listening_sets")
    .select("folder:listening_set_folders(name)")
    .in("id", [...new Set(tasks.map((t) => String(t.set_id)))])
    .limit(1)
    .maybeSingle();
  const folderName = one(folder?.folder as { name: string } | { name: string }[] | null)?.name ?? "";

  return {
    area: "듣기",
    textbook: folderName || bookNameOf(titles),
    cells: slots.map((s) => {
      const per = perSlot.get(`${s.week}-${s.index}`);
      const text = per
        ? [...per]
            .filter(([, nums]) => nums.length > 0)
            .map(([title, nums]) => {
              const perDay = perDayByTitle.get(title);
              return `${title} ${numberRanges(nums)}번${perDay ? ` (하루 ${perDay}문항)` : ""}`;
            })
            .join(" / ")
        : "";
      return { week: s.week, index: s.index, text };
    }),
  };
}

/** 이 달보다 앞선 가장 가까운 일정표의 단어 줄 — 교재명과 마지막 Day */
async function previousVocab(
  admin: ReturnType<typeof createAdminClient>,
  studentId: string,
  year: number,
  month: number,
): Promise<{ textbook: string; lastDay: number; perSession: number | null } | null> {
  const { data: plans } = await admin
    .from("study_plans")
    .select("id, year, month")
    .eq("student_id", studentId)
    .lte("year", year)
    .order("year", { ascending: false })
    .order("month", { ascending: false })
    .limit(14);
  const prev = (plans ?? []).find((p) => Number(p.year) < year || Number(p.month) < month);
  if (!prev) return null;
  const { data: rows } = await admin.from("study_plan_rows").select("week, area, textbook, entries").eq("plan_id", prev.id).order("week");
  let textbook = "";
  const texts: string[] = [];
  for (const r of rows ?? []) {
    if (planAreaKind(String(r.area ?? "")) !== "vocab") continue;
    if (r.textbook) textbook = String(r.textbook);
    for (const e of (Array.isArray(r.entries) ? r.entries : []) as { progress?: string }[]) {
      texts.push(String(e?.progress ?? ""));
    }
  }
  const run = lastVocabRun(texts);
  return { textbook, lastDay: run?.lastDay ?? 0, perSession: run?.perSession ?? null };
}

/** 배정된 단어장으로 빈칸을 앞에 이어 "Day 1, 2"로 — 적힌 칸은 빈 글로 돌려준다(화면이 그대로 둔다) */
async function vocabPlanRow(
  admin: ReturnType<typeof createAdminClient>,
  input: Pick<Parameters<typeof loadAssignedPlan>[0], "studentId" | "year" | "month" | "vocabDaysPerSession" | "vocabNow">,
  slots: { week: number; index: number; date: string }[],
): Promise<PlanFillRow | null> {
  const { studentId } = input;
  const { data: members } = await admin
    .from("class_students")
    .select("class_id")
    .eq("student_id", studentId);
  const classIds = [...new Set((members ?? []).map((m) => String(m.class_id)))];

  const [mine, ofClass] = await Promise.all([
    admin.from("vocab_assignments").select("set_id, set:vocab_sets(title)").eq("student_id", studentId),
    classIds.length
      ? admin.from("vocab_assignments").select("set_id, set:vocab_sets(title)").in("class_id", classIds)
      : Promise.resolve({ data: [] as Array<{ set: unknown }> }),
  ]);

  const excluded = await loadExcludedSetIds(studentId);
  const titles: string[] = [];
  for (const g of [ofClass, mine]) {
    for (const r of (g.data ?? []) as Array<{ set_id?: string; set: unknown }>) {
      if (r.set_id && excluded.has(r.set_id)) continue;
      const t = one(r.set as { title: string } | { title: string }[] | null)?.title;
      if (t && !titles.includes(t)) titles.push(t);
    }
  }
  if (titles.length === 0) return null;

  const nowOf = new Map((input.vocabNow?.cells ?? []).map((c) => [`${c.week}-${c.index}`, c]));
  const all = titles
    .map((title) => ({ title, day: dayNumberOf(title) }))
    .filter((x): x is { title: string; day: number } => x.day !== null)
    .sort((a, b) => a.day - b.day);

  // Day 번호가 없는 단어장은 회차마다 하나씩 그대로 넣는다(적힌 칸과 이미 넣은 단어장은 건너뛴다)
  if (all.length === 0) {
    const written = [...nowOf.values()].map((c) => c.text.trim()).filter(Boolean);
    const left = titles.filter((t) => !written.some((w) => w.includes(t)));
    return {
      area: "영단어",
      textbook: input.vocabNow?.textbook.trim() || bookNameOf(titles),
      cells: slots.map((s) => {
        const now = nowOf.get(`${s.week}-${s.index}`);
        const text = now?.skip || now?.text.trim() ? "" : (left.shift() ?? "");
        return { week: s.week, index: s.index, text };
      }),
    };
  }

  // 책이 여러 권이면 이 줄(없으면 지난 일정표)의 교재명과 맞는 책만 잇는다
  const norm = (t: string) => t.toLowerCase().replace(/\s+/g, "");
  const prev = await previousVocab(admin, studentId, input.year, input.month);
  const nowBook = input.vocabNow?.textbook.trim() ?? "";
  const book = nowBook || prev?.textbook || "";
  const same = book ? all.filter((x) => norm(x.title).includes(norm(book))) : [];
  const withDay = same.length ? same : all;
  const samePrev = prev && (!nowBook || norm(nowBook) === norm(prev.textbook));

  const chunks = continueVocabDays({
    cells: slots.map((s) => nowOf.get(`${s.week}-${s.index}`) ?? { text: "" }),
    days: withDay.map((x) => x.day),
    lastDay: samePrev ? prev.lastDay : 0,
    // 0 = 지난달만큼
    perSession: input.vocabDaysPerSession || prev?.perSession || 2,
  });
  return {
    area: "영단어",
    textbook: same.length ? book : bookNameOf(withDay.map((x) => x.title)),
    cells: slots.map((s, i) => ({
      week: s.week,
      index: s.index,
      text: chunks[i]!.length ? `Day ${chunks[i]!.join(", ")}` : "",
    })),
  };
}

/**
 * 일정표 칸과 맞춰 볼 학생 기록 — 편집 화면용(권한 확인 뒤). 칸 맞추기는 화면이 plan-match.ts 로 한다
 * — 진도 칸을 고치면 서버를 다시 부르지 않고 바로 다시 맞춘다(선생님 2026-12-16).
 */
export async function loadPlanDoneStatus(input: {
  studentId: string;
  year: number;
  month: number;
  /** 주차별 회차 날짜: { "1": ["2026-09-01", …] } */
  sessionDates: Record<string, string[]>;
}): Promise<
  | { ok: true; facts: PlanFacts }
  | { ok: false; message: string }
> {
  const profile = await getCurrentProfile();
  if (!profile || !["admin", "teacher"].includes(profile.role) || !profile.academy_id) {
    return { ok: false, message: "권한이 없어요." };
  }
  if (!(await isStudyPlanEnabled(profile.academy_id))) {
    return { ok: false, message: "권한이 없어요." };
  }
  const admin = createAdminClient();
  const { data: student } = await admin
    .from("profiles")
    .select("id, academy_id")
    .eq("id", input.studentId)
    .maybeSingle();
  if (!student || student.academy_id !== profile.academy_id) {
    return { ok: false, message: "우리 학원 학생이 아니에요." };
  }
  return { ok: true, facts: await loadPlanFacts(admin, input) };
}

/**
 * 일정표 단어 칸의 「Day 1, 2」 → 이 학생에게 배정된 단어장 id 들(시험지 인쇄용).
 *
 * 선생님 요청(2026-12-02): 학습일정표에서 단어가 Day 1, 2 이면 바로 1, 2 시험지를 뽑게.
 * 같은 Day 번호가 여러 책에 있을 수 있어 배정된 단어장만 보고, 교재명 칸과 이름이 맞는 책을 먼저 고른다.
 */
export async function findVocabSetsForPlanDays(input: {
  studentId: string;
  textbook: string;
  days: number[];
}): Promise<{ ok: true; setIds: string[]; missing: number[] } | { ok: false; message: string }> {
  const profile = await getCurrentProfile();
  if (!profile || !["admin", "teacher"].includes(profile.role) || !profile.academy_id) {
    return { ok: false, message: "권한이 없어요." };
  }
  if (!(await isStudyPlanEnabled(profile.academy_id))) {
    return { ok: false, message: "권한이 없어요." };
  }
  const days = [...new Set(input.days.filter((d) => Number.isInteger(d) && d > 0))].slice(0, 60);
  if (days.length === 0) return { ok: false, message: "진도 칸에 Day 번호가 없어요." };

  const admin = createAdminClient();
  const { data: student } = await admin
    .from("profiles")
    .select("id, academy_id")
    .eq("id", input.studentId)
    .maybeSingle();
  if (!student || student.academy_id !== profile.academy_id) {
    return { ok: false, message: "우리 학원 학생이 아니에요." };
  }

  const { data: members } = await admin.from("class_students").select("class_id").eq("student_id", input.studentId);
  const classIds = [...new Set((members ?? []).map((m) => String(m.class_id)))];
  const [mine, ofClass] = await Promise.all([
    admin.from("vocab_assignments").select("set:vocab_sets(id, title)").eq("student_id", input.studentId),
    classIds.length
      ? admin.from("vocab_assignments").select("set:vocab_sets(id, title)").in("class_id", classIds)
      : Promise.resolve({ data: [] as Array<{ set: unknown }> }),
  ]);

  const excluded = await loadExcludedSetIds(input.studentId);
  const sets = new Map<string, string>();
  for (const g of [mine, ofClass]) {
    for (const r of (g.data ?? []) as Array<{ set: unknown }>) {
      const s = one(r.set as { id: string; title: string } | { id: string; title: string }[] | null);
      if (s?.id && !excluded.has(String(s.id))) sets.set(String(s.id), String(s.title ?? ""));
    }
  }

  const norm = (t: string) => t.toLowerCase().replace(/\s+/g, "");
  const book = norm(input.textbook ?? "");
  const setIds: string[] = [];
  const missing: number[] = [];
  for (const day of [...days].sort((a, b) => a - b)) {
    const hits = [...sets]
      .filter(([, title]) => dayNumberOf(title) === day)
      .sort((a, b) => a[1].localeCompare(b[1], "ko"));
    const sameBook = book ? hits.filter(([, title]) => norm(title).includes(book)) : [];
    const pick = sameBook.length ? sameBook : hits;
    if (pick.length === 0) missing.push(day);
    for (const [id] of pick) if (!setIds.includes(id)) setIds.push(id);
  }
  if (setIds.length === 0) {
    return { ok: false, message: `이 학생에게 배정된 Day ${days.join(", ")} 단어장이 없어요.` };
  }
  return { ok: true, setIds, missing };
}
