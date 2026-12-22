import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * 교재 목차 — 목차를 한 번 올려 두면 학습일정표에서 트리로 골라 쓴다.
 * 올리는 방법: 목차를 그대로 붙여 넣는다. 들여쓰기(공백·탭)로 층을 나눈다.
 */
export type TextbookUnit = {
  id: string;
  parentId: string | null;
  title: string;
  pages: string | null;
  depth: number;
  orderIndex: number;
  /** 2027 본수업 교재 단원의 짧은 이름(「CH03」「Unit 09」「05주」)과 번호 */
  code?: string | null;
  unitNo?: number | null;
  /** 단원에서 배우는 내용(「UNIT 11 can / may · UNIT 12 must / should」) — 진도 칸에 같이 넣는다 */
  detail?: string | null;
  /** 앱 안 자료로 이어지는 단원(어구독 주차 → 주간 시험지) */
  appLink?: { kind: "eogudok"; grade: number; week: number } | null;
};

export type Textbook = {
  id: string;
  title: string;
  subject: string | null;
  units: TextbookUnit[];
  /** 있으면 2027 본수업 교재(드라이브에서 불러온 것) — 목차를 화면에서 고치지 않는다 */
  catalogKey?: string | null;
  series?: string | null;
  /** 문법 · 구문 · 독해 · 주간지 */
  category?: string | null;
  unitLabel?: string | null;
};

/**
 * 일정표에 적힌 교재명을 서가의 책과 맞춘다.
 * 예전에 손으로 적은 「문법의 정수 LEVEL 2」「천일문 기본」도 같은 책으로 본다.
 */
export function normalizeBookName(name: string): string {
  return String(name ?? "")
    .toLowerCase()
    .replace(/개정판|\(고3\)|level|lv\.?/g, "")
    .replace(/[\s·()\[\]_-]+/g, "");
}

export function findBookByName(books: Textbook[], name: string): Textbook | null {
  const key = normalizeBookName(name);
  if (!key) return null;
  return books.find((b) => normalizeBookName(b.title) === key) ?? null;
}

export type ParsedUnit = { title: string; pages: string | null; depth: number };

/**
 * 붙여 넣은 목차를 층으로 나눈다.
 * - 줄 앞 공백 두 칸(또는 탭 하나)이 한 층
 * - 줄 끝의 "p.42~47", "42-47", "(42~47)"은 쪽으로 떼어 낸다
 * - "1과", "Unit 3" 같은 번호는 제목에 그대로 둔다
 */
export function parseTableOfContents(text: string): ParsedUnit[] {
  const out: ParsedUnit[] = [];
  for (const raw of String(text ?? "").split(/\r?\n/)) {
    if (!raw.trim()) continue;
    const indent = raw.match(/^[\t ]*/)?.[0] ?? "";
    const depth = Math.min(3, indent.replace(/\t/g, "  ").length >> 1);
    let title = raw.trim();
    let pages: string | null = null;
    const m = title.match(/[\s(\[]*((?:p\.?\s*)?\d{1,4}\s*(?:[~\-–]\s*\d{1,4})?)\s*(?:쪽|페이지|p)?[)\]]*$/i);
    if (m && /\d/.test(m[1]!) && title.length > m[0].length) {
      pages = m[1]!.replace(/\s+/g, "").replace(/^p\.?/i, "");
      title = title.slice(0, title.length - m[0].length).trim().replace(/[.\-–·]+$/, "").trim();
    }
    if (!title) continue;
    out.push({ title, pages, depth });
  }
  return out;
}

/** 목차를 저장한다(교재 하나 통째로) */
export async function saveTextbook(
  admin: SupabaseClient,
  input: { academyId: string; title: string; subject?: string | null; createdBy?: string | null; units: ParsedUnit[]; textbookId?: string | null }
): Promise<string> {
  let bookId = input.textbookId ?? null;
  if (bookId) {
    await admin.from("textbooks").update({ title: input.title, subject: input.subject ?? null }).eq("id", bookId);
    await admin.from("textbook_units").delete().eq("textbook_id", bookId);
  } else {
    const { data, error } = await admin
      .from("textbooks")
      .insert({ academy_id: input.academyId, title: input.title, subject: input.subject ?? null, created_by: input.createdBy ?? null })
      .select("id")
      .single();
    if (error || !data) throw new Error(error?.message ?? "교재를 저장하지 못했습니다.");
    bookId = data.id as string;
  }

  // 층을 따라 부모를 잡아 가며 넣는다
  const parents: string[] = [];
  let order = 0;
  for (const u of input.units) {
    const parentId = u.depth > 0 ? parents[u.depth - 1] ?? null : null;
    const { data, error } = await admin
      .from("textbook_units")
      .insert({
        textbook_id: bookId,
        parent_id: parentId,
        title: u.title,
        pages: u.pages,
        depth: u.depth,
        order_index: order++,
      })
      .select("id")
      .single();
    if (error || !data) throw new Error(error?.message ?? "목차를 저장하지 못했습니다.");
    parents[u.depth] = data.id as string;
    parents.length = u.depth + 1;
  }
  return bookId;
}

export async function listTextbooks(admin: SupabaseClient, academyId: string): Promise<Textbook[]> {
  const { data: books } = await admin
    .from("textbooks")
    .select("id, title, subject, catalog_key, series, category, unit_label, sort_index, created_at")
    .eq("academy_id", academyId)
    .order("created_at", { ascending: false });
  // 2027 본수업 교재는 정해 둔 차례대로 앞에, 직접 올린 교재는 새것부터 뒤에
  (books ?? []).sort((a, b) => {
    const ca = a.catalog_key ? 0 : 1;
    const cb = b.catalog_key ? 0 : 1;
    if (ca !== cb) return ca - cb;
    if (ca === 0) return Number(a.sort_index ?? 0) - Number(b.sort_index ?? 0);
    return String(b.created_at).localeCompare(String(a.created_at));
  });
  const list = books ?? [];
  if (list.length === 0) return [];

  // 한 번에 1000줄까지만 오므로 1000줄씩 나눠 읽는다(서일 초등 769단원이 더해져 뒤 교재가 잘렸다, 2026-12-22)
  const units: Record<string, unknown>[] = [];
  const bookIds = list.map((b) => b.id as string);
  for (let from = 0; ; from += 1000) {
    const { data } = await admin
      .from("textbook_units")
      .select("id, textbook_id, parent_id, title, pages, depth, order_index, code, unit_no, app_link, detail")
      .in("textbook_id", bookIds)
      .order("textbook_id")
      .order("order_index")
      .order("id")
      .range(from, from + 999);
    units.push(...(data ?? []));
    if ((data?.length ?? 0) < 1000) break;
  }

  return list.map((b) => ({
    id: b.id as string,
    title: String(b.title ?? ""),
    subject: (b.subject as string | null) ?? null,
    catalogKey: (b.catalog_key as string | null) ?? null,
    series: (b.series as string | null) ?? null,
    category: (b.category as string | null) ?? null,
    unitLabel: (b.unit_label as string | null) ?? null,
    units: (units ?? [])
      .filter((u) => u.textbook_id === b.id)
      .map((u) => ({
        id: u.id as string,
        parentId: (u.parent_id as string | null) ?? null,
        title: String(u.title ?? ""),
        pages: (u.pages as string | null) ?? null,
        depth: Number(u.depth ?? 0),
        orderIndex: Number(u.order_index ?? 0),
        code: (u.code as string | null) ?? null,
        unitNo: u.unit_no == null ? null : Number(u.unit_no),
        detail: (u.detail as string | null) ?? null,
        appLink: (u.app_link as TextbookUnit["appLink"]) ?? null,
      })),
  }));
}

/** 진도 칸에 넣을 글자: "3과 Reading (42~47)" */
export function unitLabel(unit: TextbookUnit, parents: TextbookUnit[]): string {
  const path = [...parents.map((p) => p.title), unit.title].join(" ");
  return unit.pages ? `${path} (${unit.pages})` : path;
}
