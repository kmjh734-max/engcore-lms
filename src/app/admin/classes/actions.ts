"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentProfile } from "@/lib/auth/get-profile";
import {
  addStudentToClass,
  assignCourseToClass,
  removeCourseFromClass,
  removeStudentFromClass,
  type ClassActionResult,
} from "@/lib/classes/class-assignments";
import {
  assignVocabSetToStudent,
  removeVocabAssignment,
} from "@/lib/vocab/class-assignments";
import { revalidateVocabPaths } from "@/lib/vocab/revalidate";
import { teacherSeesWholeAcademy } from "@/lib/auth/teacher-scope";

async function requireAdmin(): Promise<
  | { ok: true; profileId: string; academyId: string }
  | { ok: false; message: string }
> {
  const profile = await getCurrentProfile();
  if (!profile || profile.role !== "admin") {
    return { ok: false, message: "관리자 권한이 필요합니다." };
  }
  if (!profile.academy_id) {
    return {
      ok: false,
      message:
        "소속 학원 정보가 없습니다. EngCore Admin에서 학원 관리자로 연결해 주세요.",
    };
  }
  return { ok: true, profileId: profile.id, academyId: profile.academy_id };
}

function revalidateClassPaths(classId?: string) {
  revalidatePath("/admin/classes");
  revalidatePath("/admin/students");
  revalidatePath("/student");
  if (classId) {
    revalidatePath(`/admin/classes/${classId}`);
  }
}

export async function createClass(input: {
  name: string;
  description?: string;
  teacherId?: string;
  isActive?: boolean;
}): Promise<ClassActionResult & { classId?: string }> {
  // 정수학원 선생님도 반을 만든다 — 담당은 늘 그 선생님 본인(선생님 2026-12-16)
  const me = await getCurrentProfile();
  const asTeacher =
    me?.role === "teacher" && me.is_active !== false && Boolean(me.academy_id) && (await teacherSeesWholeAcademy(me.academy_id));
  const auth = asTeacher
    ? ({ ok: true, profileId: me!.id, academyId: me!.academy_id! } as const)
    : await requireAdmin();
  if (!auth.ok) return { ok: false, message: auth.message };
  if (asTeacher) input = { ...input, teacherId: me!.id };

  const name = input.name?.trim();
  if (!name) {
    return { ok: false, message: "반 이름을 입력해 주세요." };
  }

  // 인증 후 service role로 삽입 — RLS academy 헬퍼 불일치로 생성이 깨지지 않게
  const admin = createAdminClient();

  if (input.teacherId) {
    const { data: teacher } = await admin
      .from("profiles")
      .select("id, role, academy_id")
      .eq("id", input.teacherId)
      .maybeSingle();
    if (!teacher || teacher.role !== "teacher") {
      return { ok: false, message: "담당 강사 정보가 올바르지 않습니다." };
    }
    if (
      teacher.academy_id != null &&
      teacher.academy_id !== auth.academyId
    ) {
      return { ok: false, message: "다른 학원 강사는 지정할 수 없습니다." };
    }
    if (teacher.academy_id == null) {
      await admin
        .from("profiles")
        .update({ academy_id: auth.academyId })
        .eq("id", teacher.id)
        .is("academy_id", null);
    }
  }

  const { data, error } = await admin
    .from("classes")
    .insert({
      name,
      description: input.description?.trim() || null,
      teacher_id: input.teacherId || null,
      created_by: auth.profileId,
      is_active: input.isActive ?? true,
      academy_id: auth.academyId,
    })
    .select("id")
    .single();

  if (error || !data) {
    const msg = error?.message ?? "반 생성에 실패했습니다.";
    const lower = msg.toLowerCase();
    return {
      ok: false,
      message:
        lower.includes("row-level security") || lower.includes("rls")
          ? "권한 문제로 반을 만들 수 없습니다. 소속 학원 연결을 확인해 주세요."
          : lower.includes("academy")
            ? "학원 정보가 없어 반을 만들 수 없습니다. EngCore Admin에서 학원 관리자로 연결해 주세요."
            : msg,
    };
  }

  revalidateClassPaths(data.id);
  if (asTeacher) revalidatePath("/teacher/classes");
  return { ok: true, message: "반이 생성되었습니다.", classId: data.id };
}

export async function updateClass(
  classId: string,
  input: {
    name?: string;
    description?: string;
    teacherId?: string;
    isActive?: boolean;
    /** 수업 요일(0=월 … 6=일) */
    weekdays?: number[];
    /** 수업 시간 (학습일정표 머리에 그대로 들어간다) */
    startTime?: string;
    endTime?: string;
    room?: string;
  }
): Promise<ClassActionResult> {
  // 정수학원 선생님은 내 반 정보와 쓰는 중 여부(보관 되살리기)를 고친다 — 담당 강사 바꾸기는 원장님만(2026-12-23)
  const me = await getCurrentProfile();
  const asTeacher =
    me?.role === "teacher" && me.is_active !== false && Boolean(me.academy_id) && (await teacherSeesWholeAcademy(me.academy_id));
  const auth = asTeacher
    ? ({ ok: true, profileId: me!.id, academyId: me!.academy_id! } as const)
    : await requireAdmin();
  if (!auth.ok) return { ok: false, message: auth.message };
  if (asTeacher) {
    const { data: mine } = await createAdminClient()
      .from("classes")
      .select("id")
      .eq("id", classId)
      .eq("academy_id", auth.academyId)
      .eq("teacher_id", me!.id)
      .maybeSingle();
    if (!mine) return { ok: false, message: "담당 반만 고칠 수 있습니다." };
    input = { ...input, teacherId: undefined };
  }

  const payload: Record<string, unknown> = {};
  if (input.name !== undefined) payload.name = input.name.trim();
  if (input.description !== undefined) {
    payload.description = input.description.trim() || null;
  }
  if (input.teacherId !== undefined) {
    payload.teacher_id = input.teacherId || null;
  }
  if (input.isActive !== undefined) payload.is_active = input.isActive;
  if (input.weekdays !== undefined) {
    const days = [...new Set(input.weekdays.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort();
    payload.weekdays = days.length ? days : null;
  }
  const timeOf = (v: string | undefined) => (/^\d{2}:\d{2}$/.test(String(v ?? "")) ? `${v}:00` : null);
  if (input.startTime !== undefined) payload.start_time = timeOf(input.startTime);
  if (input.endTime !== undefined) payload.end_time = timeOf(input.endTime);
  if (input.room !== undefined) payload.room = input.room.trim() || null;

  const admin = createAdminClient();
  if (input.teacherId) {
    // 이 학원 강사만 담당으로 지정할 수 있다
    const { data: teacher } = await admin
      .from("profiles")
      .select("id")
      .eq("id", input.teacherId)
      .eq("academy_id", auth.academyId)
      .in("role", ["teacher", "admin"])
      .maybeSingle();
    if (!teacher) return { ok: false, message: "이 학원 강사만 담당으로 지정할 수 있습니다." };
  }
  const { error } = await admin
    .from("classes")
    .update(payload)
    .eq("id", classId)
    .eq("academy_id", auth.academyId);

  if (error) {
    return { ok: false, message: error.message };
  }

  revalidateClassPaths(classId);
  if (asTeacher) revalidatePath(`/teacher/classes/${classId}`);
  return { ok: true, message: "반 정보가 저장되었습니다." };
}

/** 다른 학원 반을 건드리지 못하게: 이 학원 반인지 확인 */
async function classInAcademy(
  admin: ReturnType<typeof createAdminClient>,
  classId: string,
  academyId: string
): Promise<boolean> {
  const { data } = await admin
    .from("classes")
    .select("id")
    .eq("id", classId)
    .eq("academy_id", academyId)
    .maybeSingle();
  return Boolean(data);
}

export async function deleteClass(classId: string): Promise<ClassActionResult> {
  const auth = await requireAdmin();
  if (!auth.ok) return { ok: false, message: auth.message };

  const admin = createAdminClient();

  const { data: existing } = await admin
    .from("classes")
    .select("id, name")
    .eq("id", classId)
    .eq("academy_id", auth.academyId)
    .maybeSingle();

  if (!existing) {
    return { ok: false, message: "반을 찾을 수 없습니다." };
  }

  const { error } = await admin
    .from("classes")
    .update({ is_active: false })
    .eq("id", classId)
    .eq("academy_id", auth.academyId);

  if (error) {
    return { ok: false, message: error.message };
  }

  revalidateClassPaths();
  return {
    ok: true,
    message: `「${existing.name}」 반이 비활성화되었습니다.`,
  };
}

/**
 * 반 완전 삭제를 할 수 있는 사람: 원장님은 학원 반 모두, 정수학원 선생님은 담당 반만(선생님 2026-12-23)
 */
async function requirePurgeAccess(classId: string) {
  const me = await getCurrentProfile();
  const asTeacher =
    me?.role === "teacher" && me.is_active !== false && Boolean(me.academy_id) && (await teacherSeesWholeAcademy(me.academy_id));
  if (!asTeacher) return requireAdmin();
  const { data: mine } = await createAdminClient()
    .from("classes")
    .select("id")
    .eq("id", classId)
    .eq("academy_id", me!.academy_id!)
    .eq("teacher_id", me!.id)
    .maybeSingle();
  if (!mine) return { ok: false as const, message: "담당 반만 지울 수 있습니다." };
  return { ok: true as const, profileId: me!.id, academyId: me!.academy_id! };
}

/** 반 하나가 지워질 때 함께 사라지는 것들 — 지우기 전에 보여 준다 */
export async function countClassLinks(classId: string): Promise<{
  ok: boolean;
  message?: string;
  name?: string;
  students?: number;
  courses?: number;
  assignments?: number;
}> {
  const auth = await requirePurgeAccess(classId);
  if (!auth.ok) return { ok: false, message: auth.message };

  const admin = createAdminClient();
  const { data: existing } = await admin
    .from("classes")
    .select("id, name")
    .eq("id", classId)
    .eq("academy_id", auth.academyId)
    .maybeSingle();
  if (!existing) return { ok: false, message: "반을 찾을 수 없습니다." };

  const count = async (table: string, column: string) => {
    const { count: n } = await admin
      .from(table)
      .select("id", { count: "exact", head: true })
      .eq(column, classId);
    return n ?? 0;
  };
  const [students, courses, listening, vocab, schedules] = await Promise.all([
    count("class_students", "class_id"),
    count("class_courses", "class_id"),
    count("listening_assignments", "class_id"),
    count("vocab_assignments", "class_id"),
    count("listening_schedule_assignments", "target_class_id"),
  ]);

  return {
    ok: true,
    name: existing.name as string,
    students,
    courses,
    assignments: listening + vocab + schedules,
  };
}

/**
 * 반을 아주 지운다.
 *
 * 반에 딸린 것(학생 연결·강좌 연결·듣기/단어 배정)은 함께 사라진다. 학생 계정과
 * 학습 기록은 학생 쪽에 남으므로 그대로다. 되돌릴 수 없으니 화면에서 반 이름을
 * 받아 적게 한 뒤에만 부른다.
 */
export async function purgeClass(
  classId: string,
  typedName: string
): Promise<ClassActionResult> {
  const auth = await requirePurgeAccess(classId);
  if (!auth.ok) return { ok: false, message: auth.message };

  const admin = createAdminClient();
  const { data: existing } = await admin
    .from("classes")
    .select("id, name")
    .eq("id", classId)
    .eq("academy_id", auth.academyId)
    .maybeSingle();
  if (!existing) return { ok: false, message: "반을 찾을 수 없습니다." };

  if ((typedName ?? "").trim() !== (existing.name as string).trim()) {
    return { ok: false, message: "반 이름이 다릅니다. 그대로 적어 주세요." };
  }

  const { error } = await admin
    .from("classes")
    .delete()
    .eq("id", classId)
    .eq("academy_id", auth.academyId);
  if (error) return { ok: false, message: error.message };

  revalidateClassPaths();
  revalidatePath("/teacher/classes");
  return { ok: true, message: `「${existing.name}」 반을 지웠습니다.` };
}

export async function adminAddStudentToClass(
  classId: string,
  studentId: string
): Promise<ClassActionResult> {
  const auth = await requireAdmin();
  if (!auth.ok) return { ok: false, message: auth.message };

  const admin = createAdminClient();
  const result = await addStudentToClass(admin, {
    classId,
    studentId,
    assignedBy: auth.profileId,
    academyId: auth.academyId,
  });

  if (result.ok) revalidateClassPaths(classId);
  return result;
}

export async function adminRemoveStudentFromClass(
  classId: string,
  studentId: string
): Promise<ClassActionResult> {
  const auth = await requireAdmin();
  if (!auth.ok) return { ok: false, message: auth.message };

  const admin = createAdminClient();
  if (!(await classInAcademy(admin, classId, auth.academyId))) {
    return { ok: false, message: "반을 찾을 수 없습니다." };
  }
  const result = await removeStudentFromClass(admin, classId, studentId);

  if (result.ok) revalidateClassPaths(classId);
  return result;
}

export async function adminAssignCourseToClass(
  classId: string,
  courseId: string
): Promise<ClassActionResult> {
  const auth = await requireAdmin();
  if (!auth.ok) return { ok: false, message: auth.message };

  const admin = createAdminClient();
  const result = await assignCourseToClass(admin, {
    classId,
    courseId,
    assignedBy: auth.profileId,
    allowAnyCourse: true,
    academyId: auth.academyId,
  });

  if (result.ok) revalidateClassPaths(classId);
  return result;
}

export async function adminRemoveCourseFromClass(
  classId: string,
  courseId: string
): Promise<ClassActionResult> {
  const auth = await requireAdmin();
  if (!auth.ok) return { ok: false, message: auth.message };

  const admin = createAdminClient();
  if (!(await classInAcademy(admin, classId, auth.academyId))) {
    return { ok: false, message: "반을 찾을 수 없습니다." };
  }
  const result = await removeCourseFromClass(admin, classId, courseId);

  if (result.ok) revalidateClassPaths(classId);
  return result;
}

export async function adminAssignVocabSetToStudent(
  classId: string,
  studentId: string,
  setId: string
): Promise<ClassActionResult> {
  const auth = await requireAdmin();
  if (!auth.ok) return { ok: false, message: auth.message };

  const supabase = await createClient();
  const result = await assignVocabSetToStudent(
    supabase,
    setId,
    studentId,
    classId,
    auth.profileId,
    auth.academyId
  );

  if (result.ok) {
    revalidateClassPaths(classId);
    revalidateVocabPaths("admin", { classId });
  }
  return result.ok
    ? { ok: true, message: "학생에게 단어장이 배정되었습니다." }
    : { ok: false, message: result.message };
}

export async function adminRemoveVocabSetFromStudent(
  classId: string,
  assignmentId: string
): Promise<ClassActionResult> {
  const auth = await requireAdmin();
  if (!auth.ok) return { ok: false, message: auth.message };

  const supabase = await createClient();
  const result = await removeVocabAssignment(supabase, assignmentId);

  if (result.ok) {
    revalidateClassPaths(classId);
    revalidateVocabPaths("admin", { classId });
  }
  return result.ok
    ? { ok: true, message: "단어장 배정이 해제되었습니다." }
    : { ok: false, message: result.message };
}
