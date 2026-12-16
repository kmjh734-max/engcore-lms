import { cache } from "react";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * 강사 계정이 원장님 메뉴(반 만들기·반 넣기·학습일정표·교재·듣기/단어 세트)를 함께 쓰는 학원.
 * 선생님 2026-12-14: 선생님 아이디로도 반 넣기·배정을 다 할 수 있게(정수학원).
 * 선생님 2026-12-16: 다만 학생은 그 선생님 학생만(내 반 학생 + 내가 등록한 학생) — 원장님(관리자)만 전부.
 * 학생 삭제·강사 관리·관리자 계정·크레딧 충전은 그대로 원장님만.
 * (이름은 예전 그대로 둔다: 「원장님 기능을 쓰는 학원인가」. 학생 범위는 teacherOwnStudentIds)
 */
const WHOLE_ACADEMY_SLUGS = ["jeongsu"];

/** 한 요청 안에서는 한 번만 읽는다(레이아웃·페이지·자료 읽기가 여러 번 묻는다) */
export const teacherSeesWholeAcademy = cache(async function teacherSeesWholeAcademy(
  academyId: string | null | undefined,
): Promise<boolean> {
  if (!academyId) return false;
  const { data } = await createAdminClient()
    .from("academies")
    .select("slug")
    .eq("id", academyId)
    .maybeSingle();
  return WHOLE_ACADEMY_SLUGS.includes(String(data?.slug ?? ""));
});

/**
 * 강사의 「내 학생」: 내가 맡은 반(쓰는 중)의 학생 + 내가 등록한 학생(선생님 2026-12-16).
 * 한 요청 안에서는 한 번만 읽는다.
 */
export const teacherOwnStudentIds = cache(async function teacherOwnStudentIds(
  teacherId: string,
  academyId: string | null | undefined,
): Promise<Set<string>> {
  if (!academyId) return new Set();
  const admin = createAdminClient();
  const [{ data: classes }, { data: created }] = await Promise.all([
    admin.from("classes").select("id").eq("academy_id", academyId).eq("teacher_id", teacherId).eq("is_active", true).limit(1000),
    admin.from("profiles").select("id").eq("academy_id", academyId).eq("role", "student").eq("created_by", teacherId).limit(5000),
  ]);
  const ids = new Set<string>((created ?? []).map((r) => String(r.id)));
  const classIds = (classes ?? []).map((c) => String(c.id));
  for (let i = 0; i < classIds.length; i += 100) {
    const { data: members } = await admin
      .from("class_students")
      .select("student_id")
      .in("class_id", classIds.slice(i, i + 100))
      .limit(10000);
    for (const m of members ?? []) ids.add(String(m.student_id));
  }
  return ids;
});
