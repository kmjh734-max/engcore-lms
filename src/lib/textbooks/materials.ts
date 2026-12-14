import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * 교재 단원 자료 — 2027 본수업 교재 단원마다 붙은 PDF(본교재·학습지·테스트지·정답·누적 테스트).
 * 파일은 비공개 버킷 textbook-materials 에 있고, 내려받기는 /api/textbook-materials/pdf 가 묶어서 준다.
 */
export const MATERIALS_BUCKET = "textbook-materials";

export type MaterialKind = "book" | "worksheet" | "test" | "cumulative" | "answer";

export type UnitMaterial = {
  id: string;
  kind: MaterialKind;
  label: string;
  isAnswer: boolean;
  pageCount: number | null;
};

export type UnitMaterials = {
  unitId: string;
  textbookId: string;
  code: string;
  title: string;
  materials: UnitMaterial[];
  /** 앱 안에서 그리는 자료(어구독 주차) */
  appLink: { kind: "eogudok"; grade: number; week: number } | null;
};

export type CumulativeMaterial = UnitMaterial & { textbookId: string; from: number; to: number };

/** 학생에게 나가는 차례: 본교재 → 학습지 → 테스트지 → 누적 → (정답은 따로) */
const KIND_ORDER: Record<MaterialKind, number> = { book: 0, worksheet: 1, test: 2, cumulative: 3, answer: 4 };

function toMaterial(m: Record<string, unknown>): UnitMaterial {
  return {
    id: String(m.id),
    kind: m.kind as MaterialKind,
    label: String(m.label ?? ""),
    isAnswer: Boolean(m.is_answer),
    pageCount: m.page_count == null ? null : Number(m.page_count),
  };
}

/**
 * 고른 단원들의 자료와, 그 단원에서 끝나는 누적 테스트.
 * 천일문은 CH03 을 고르면 「CH01~03 누적 테스트」가 같이 나온다.
 */
export async function loadUnitMaterials(
  admin: SupabaseClient,
  academyId: string,
  unitIds: string[],
): Promise<{ bookTitle: string; units: UnitMaterials[]; cumulative: CumulativeMaterial[] } | null> {
  const ids = [...new Set(unitIds)].slice(0, 120);
  if (ids.length === 0) return null;
  const { data: units } = await admin
    .from("textbook_units")
    .select("id, textbook_id, title, code, unit_no, app_link, order_index")
    .in("id", ids);
  if (!units?.length) return null;
  const bookIds = [...new Set(units.map((u) => String(u.textbook_id)))];
  const { data: books } = await admin.from("textbooks").select("id, title, academy_id").in("id", bookIds);
  const ownBooks = new Map((books ?? []).filter((b) => b.academy_id === academyId).map((b) => [String(b.id), String(b.title)]));
  const own = units.filter((u) => ownBooks.has(String(u.textbook_id))).sort((a, b) => Number(a.order_index) - Number(b.order_index));
  if (own.length === 0) return null;

  const { data: mats } = await admin
    .from("textbook_materials")
    .select("id, unit_id, kind, label, is_answer, page_count, order_index")
    .in("unit_id", own.map((u) => String(u.id)))
    .order("order_index");

  const nos = own.map((u) => Number(u.unit_no)).filter((n) => Number.isFinite(n));
  const { data: cum } = nos.length
    ? await admin
        .from("textbook_materials")
        .select("id, textbook_id, kind, label, is_answer, page_count, unit_from, unit_to, order_index")
        .in("textbook_id", [...new Set(own.map((u) => String(u.textbook_id)))])
        .is("unit_id", null)
        .in("unit_to", nos)
        .order("order_index")
    : { data: [] };

  return {
    bookTitle: [...new Set(own.map((u) => ownBooks.get(String(u.textbook_id))!))].join(" · "),
    units: own.map((u) => ({
      unitId: String(u.id),
      textbookId: String(u.textbook_id),
      code: String(u.code ?? ""),
      title: String(u.title ?? ""),
      appLink: (u.app_link as UnitMaterials["appLink"]) ?? null,
      materials: (mats ?? [])
        .filter((m) => m.unit_id === u.id)
        .map(toMaterial)
        .sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind]),
    })),
    // 누적 테스트는 그 교재에서 고른 단원 번호로 끝나는 것만(여러 교재를 함께 물어도 섞이지 않게)
    cumulative: (cum ?? [])
      .filter((m) => own.some((u) => String(u.textbook_id) === String(m.textbook_id) && Number(u.unit_no) === Number(m.unit_to)))
      .map((m) => ({ ...toMaterial(m), textbookId: String(m.textbook_id), from: Number(m.unit_from), to: Number(m.unit_to) })),
  };
}

/** 교재 하나의 누적 테스트 범위 — 일정표 칸에 「누적 1~3」 꼬리표를 붙일 때 */
export async function loadCumulativeRanges(
  admin: SupabaseClient,
  textbookIds: string[],
): Promise<Record<string, { from: number; to: number }[]>> {
  if (textbookIds.length === 0) return {};
  const { data } = await admin
    .from("textbook_materials")
    .select("textbook_id, unit_from, unit_to")
    .in("textbook_id", textbookIds)
    .eq("kind", "cumulative");
  const out: Record<string, { from: number; to: number }[]> = {};
  for (const r of data ?? []) {
    const k = String(r.textbook_id);
    (out[k] ??= []).push({ from: Number(r.unit_from), to: Number(r.unit_to) });
  }
  return out;
}

/**
 * 교재마다 붙은 자료 수와 자료가 빈 단원 수 — 교재 목차 화면.
 * 한 번에 읽으면 1000줄에서 잘려 뒤 교재가 비어 보였다(12-14) — 교재마다 따로 센다.
 */
export async function countMaterialsByBook(
  admin: SupabaseClient,
  textbookIds: string[],
): Promise<Record<string, { files: number; emptyUnits: number }>> {
  const out: Record<string, { files: number; emptyUnits: number }> = {};
  await Promise.all(
    textbookIds.map(async (id) => {
      const [{ data: mats }, { data: units }] = await Promise.all([
        admin.from("textbook_materials").select("unit_id").eq("textbook_id", id).limit(2000),
        admin.from("textbook_units").select("id, app_link").eq("textbook_id", id).limit(2000),
      ]);
      const withFiles = new Set((mats ?? []).map((m) => String(m.unit_id)));
      out[id] = {
        files: mats?.length ?? 0,
        emptyUnits: (units ?? []).filter((u) => !u.app_link && !withFiles.has(String(u.id))).length,
      };
    }),
  );
  return out;
}
