import { notFound } from "next/navigation";
import { getCurrentProfile } from "@/lib/auth/get-profile";
import { teacherSeesWholeAcademy } from "@/lib/auth/teacher-scope";
import { StudyPlansScreen, type StudyPlansSearchParams } from "@/components/study-plan/StudyPlansScreen";

/** 선생님 학습일정표 — 학원 학생 전부를 다루는 학원(정수학원)에서만(선생님 2026-12-14) */
export default async function TeacherStudyPlansPage({ searchParams }: { searchParams: StudyPlansSearchParams }) {
  const profile = await getCurrentProfile();
  if (!(await teacherSeesWholeAcademy(profile?.academy_id))) notFound();
  return <StudyPlansScreen searchParams={searchParams} base="/teacher" />;
}
