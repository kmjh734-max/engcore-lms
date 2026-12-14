import { createAdminClient } from "@/lib/supabase/admin";

/**
 * 강사 계정이 「내 반·내 학생」이 아니라 학원 학생 전부를 다루는 학원.
 * 선생님 2026-12-14: 선생님 아이디로도 반 넣기·배정을 다 할 수 있게(정수학원).
 * 학생 삭제·강사 관리·관리자 계정·크레딧 충전은 그대로 원장님만.
 */
const WHOLE_ACADEMY_SLUGS = ["jeongsu"];

export async function teacherSeesWholeAcademy(academyId: string | null | undefined): Promise<boolean> {
  if (!academyId) return false;
  const { data } = await createAdminClient()
    .from("academies")
    .select("slug")
    .eq("id", academyId)
    .maybeSingle();
  return WHOLE_ACADEMY_SLUGS.includes(String(data?.slug ?? ""));
}
