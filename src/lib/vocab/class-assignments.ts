import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { clearExclusions } from "@/lib/vocab/exclusions";
import {
  InsufficientCreditsError,
  debitMonthlyStudentSeat,
} from "@/lib/credits";

export async function assertStudentInClass(
  supabase: SupabaseClient,
  classId: string,
  studentId: string
): Promise<{ ok: true } | { ok: false; message: string }> {
  const { data, error } = await supabase
    .from("class_students")
    .select("id")
    .eq("class_id", classId)
    .eq("student_id", studentId)
    .maybeSingle();

  if (error) return { ok: false, message: error.message };
  if (!data) {
    return { ok: false, message: "이 반에 등록된 학생이 아닙니다." };
  }
  return { ok: true };
}

export async function assignVocabSetToStudent(
  supabase: SupabaseClient,
  setId: string,
  studentId: string,
  classId: string,
  assignedBy: string,
  academyId?: string | null
): Promise<{ ok: true } | { ok: false; message: string }> {
  const memberCheck = await assertStudentInClass(supabase, classId, studentId);
  if (!memberCheck.ok) return memberCheck;

  return assignVocabSetDirect(
    supabase,
    setId,
    studentId,
    assignedBy,
    // 반 id를 적으면 반 전체 배정이 된다 — 이 학생에게만 준다
    null,
    academyId
  );
}

/** 반 없이 학생에게 직접 배정 (class_id null) 또는 반 소속 기록 */
export async function assignVocabSetDirect(
  supabase: SupabaseClient,
  setId: string,
  studentId: string,
  assignedBy: string,
  classId?: string | null,
  academyId?: string | null
): Promise<{ ok: true } | { ok: false; message: string }> {
  if (classId) {
    const memberCheck = await assertStudentInClass(
      supabase,
      classId,
      studentId
    );
    if (!memberCheck.ok) return memberCheck;
  }

  const { data: existing } = await supabase
    .from("vocab_assignments")
    .select("id")
    .eq("set_id", setId)
    .eq("student_id", studentId)
    .maybeSingle();

  // 이 학생에게서만 뺐던 단어장이면 다시 보이게 한다
  const restored = await clearExclusions([studentId], [setId]);

  if (existing) {
    if (restored > 0) return { ok: true };
    return { ok: false, message: "이 학생에게 이미 배정된 단어장입니다." };
  }

  if (academyId) {
    try {
      const admin = createAdminClient();
      await debitMonthlyStudentSeat(admin, {
        academyId,
        studentId,
        kind: "vocab",
        actorId: assignedBy,
      });
    } catch (e) {
      if (e instanceof InsufficientCreditsError) {
        return { ok: false, message: e.message };
      }
      return {
        ok: false,
        message: e instanceof Error ? e.message : "크레딧 차감 실패",
      };
    }
  }

  const { error } = await supabase.from("vocab_assignments").insert({
    set_id: setId,
    student_id: studentId,
    class_id: classId ?? null,
    assigned_by: assignedBy,
  });

  if (error) {
    if (error.code === "23505") {
      return { ok: false, message: "이 학생에게 이미 배정된 단어장입니다." };
    }
    return { ok: false, message: error.message };
  }

  return { ok: true };
}

export async function removeVocabAssignment(
  supabase: SupabaseClient,
  assignmentId: string
): Promise<{ ok: true } | { ok: false; message: string }> {
  const { error } = await supabase
    .from("vocab_assignments")
    .delete()
    .eq("id", assignmentId);

  if (error) return { ok: false, message: error.message };
  return { ok: true };
}

/** 배정 여러 개를 한 번에 해제 (반 배정은 학생마다 줄이 있어 한꺼번에 지운다) */
export async function removeVocabAssignmentsByIds(
  supabase: SupabaseClient,
  assignmentIds: string[]
): Promise<{ ok: true } | { ok: false; message: string }> {
  const ids = [...new Set(assignmentIds)];
  for (let i = 0; i < ids.length; i += 100) {
    const { error } = await supabase
      .from("vocab_assignments")
      .delete()
      .in("id", ids.slice(i, i + 100));
    if (error) return { ok: false, message: error.message };
  }
  return { ok: true };
}
