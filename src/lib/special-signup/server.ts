import { createAdminClient } from "@/lib/supabase/admin";
import { autoAssignWordBook, findStudent } from "./word-assign";
import { SEASON, SIGNUP_ACADEMY_SLUG, programName, type SignupInput, type SignupRow } from "./types";

/** 서버 전용. 두 표 모두 RLS 정책이 없어 브라우저는 직접 읽고 쓸 수 없다. */

export type SignupSettings = { isOpen: boolean; closed: string[] };

export async function loadSettings(academyId: string): Promise<SignupSettings> {
  const { data, error } = await createAdminClient()
    .from("special_signup_settings")
    .select("is_open, closed_programs")
    .eq("academy_id", academyId)
    .eq("season", SEASON)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return { isOpen: data?.is_open ?? true, closed: (data?.closed_programs as string[] | undefined) ?? [] };
}

export async function signupAcademyId(): Promise<string | null> {
  const { data } = await createAdminClient().from("academies").select("id").eq("slug", SIGNUP_ACADEMY_SLUG).maybeSingle();
  return (data?.id as string | undefined) ?? null;
}

/** 신청 저장. 받지 않는 특강이거나 같은 번호로 짧은 사이 너무 많이 들어오면 까닭을 돌려준다. */
export async function saveSignup(input: SignupInput): Promise<{ ok: true; id: string; academyId: string } | { ok: false; message: string }> {
  const academyId = await signupAcademyId();
  if (!academyId) return { ok: false, message: "지금은 신청을 받지 않습니다." };
  const settings = await loadSettings(academyId);
  if (!settings.isOpen) return { ok: false, message: "신청이 마감되었습니다. 학원으로 문의해 주세요." };
  const shut = input.programs.find((p) => settings.closed.includes(p.key));
  if (shut) return { ok: false, message: `${programName(shut.key)} 신청이 마감되었습니다.` };

  const admin = createAdminClient();
  const since = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
  const [mine, all] = await Promise.all([
    admin.from("special_signups").select("id", { count: "exact", head: true }).eq("academy_id", academyId).eq("season", SEASON).eq("parent_phone", input.parentPhone).gte("created_at", since(60)),
    admin.from("special_signups").select("id", { count: "exact", head: true }).eq("academy_id", academyId).eq("season", SEASON).gte("created_at", since(10)),
  ]);
  if ((mine.count ?? 0) >= 6 || (all.count ?? 0) >= 100) return { ok: false, message: "잠시 뒤 다시 신청해 주세요." };

  const { data: saved, error } = await admin.from("special_signups").insert({
    academy_id: academyId,
    season: SEASON,
    student_name: input.name,
    school: input.school,
    grade: input.grade,
    student_phone: input.studentPhone,
    parent_phone: input.parentPhone,
    programs: input.programs,
    memo: input.memo,
  }).select("id").single();
  if (error) throw new Error(error.message);
  // 배정이 안 되어도 신청은 받은 것이다. 까닭은 신청 줄에 남아 관리 화면에서 배정한다.
  const word = input.programs.find((p) => p.key === "word");
  if (word) await autoAssignWordBook(academyId, saved.id as string, input, word.book);
  // 특강 학습일정표가 학생 화면에 보이도록 계정과 잇는다. 못 이으면 일정표 화면에서 고른다.
  try {
    const studentId = await findStudent(academyId, input);
    if (studentId) await admin.from("special_signups").update({ student_id: studentId }).eq("id", saved.id);
  } catch (e) {
    console.error("[special-signup] link", e instanceof Error ? e.message : e);
  }
  return { ok: true, id: saved.id as string, academyId };
}

export async function listSignups(academyId: string): Promise<SignupRow[]> {
  const { data, error } = await createAdminClient()
    .from("special_signups")
    .select("id, student_name, school, grade, student_phone, parent_phone, programs, memo, status, staff_memo, word_student_id, word_book, word_note, created_at")
    .eq("academy_id", academyId)
    .eq("season", SEASON)
    .order("created_at", { ascending: false })
    .limit(1000);
  if (error) throw new Error(error.message);
  return (data ?? []) as SignupRow[];
}

/** 관리 화면에서 단어특강을 배정할 학생 고르기 목록 */
export async function listStudents(academyId: string): Promise<{ id: string; name: string; grade: string }[]> {
  const { data, error } = await createAdminClient()
    .from("profiles")
    .select("id, name, school_grade")
    .eq("academy_id", academyId)
    .eq("role", "student")
    .eq("is_active", true)
    .order("name")
    .limit(1000);
  if (error) throw new Error(error.message);
  return (data ?? []).map((s) => ({ id: s.id as string, name: s.name as string, grade: (s.school_grade as string | null) ?? "" }));
}
