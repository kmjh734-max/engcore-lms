import { createAdminClient } from "@/lib/supabase/admin";

/**
 * 듣기 교재는 원본 하나만 둔다(2026-12-22, migration 220).
 * 정수학원(jeongsu)의 잠긴 세트 = 모든 학원이 함께 보는 교재. 다른 학원은 읽기·배정만 하고,
 * 고치기·음성 만들기·지우기는 정수학원만. 예전처럼 학원마다 600세트를 복사하지 않는다.
 */
export const LISTENING_TEMPLATE_ACADEMY_SLUG = "jeongsu";

let cachedTemplateId: string | null = null;

export async function getListeningTemplateAcademyId(): Promise<string | null> {
  if (cachedTemplateId) return cachedTemplateId;
  const admin = createAdminClient();
  const { data } = await admin
    .from("academies")
    .select("id")
    .eq("slug", LISTENING_TEMPLATE_ACADEMY_SLUG)
    .maybeSingle();
  cachedTemplateId = (data?.id as string | undefined) ?? null;
  return cachedTemplateId;
}

type SetLike = {
  academy_id?: string | null;
  is_locked?: boolean | null;
  description?: string | null;
};

function lockedRow(row: SetLike): boolean {
  return row.is_locked === true || (row.description ?? "").includes("curriculum_locked");
}

/** 함께 보는 교재 세트인가 (정수학원의 잠긴 세트) */
export function isSharedListeningSetRow(row: SetLike, templateAcademyId: string | null): boolean {
  return !!templateAcademyId && row.academy_id === templateAcademyId && lockedRow(row);
}

/**
 * 이 학원 사람이 세트를 「볼」 수 있는가: 자기 학원 세트이거나 함께 보는 교재.
 * 고치기 권한은 아니다 — 고치기는 늘 자기 학원 세트만.
 */
export function academyCanReadListeningSet(
  row: SetLike,
  academyId: string | null | undefined,
  templateAcademyId: string | null
): boolean {
  if (academyId && row.academy_id && row.academy_id === academyId) return true;
  return isSharedListeningSetRow(row, templateAcademyId);
}

/** 정수학원이 아닌 학원이면 함께 보는 교재를 목록에 더해야 한다 */
export async function sharedCurriculumAcademyFor(
  academyId: string | null | undefined
): Promise<string | null> {
  const templateId = await getListeningTemplateAcademyId();
  if (!templateId || !academyId || academyId === templateId) return null;
  return templateId;
}
