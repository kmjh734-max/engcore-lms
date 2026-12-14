import { notFound } from "next/navigation";
import { getCurrentProfile } from "@/lib/auth/get-profile";
import { teacherSeesWholeAcademy } from "@/lib/auth/teacher-scope";
import TextbooksPage from "@/app/admin/textbooks/page";

/** 선생님 교재 목차 — 정수학원만(선생님 2026-12-14) */
export default async function TeacherTextbooksPage() {
  const profile = await getCurrentProfile();
  if (!(await teacherSeesWholeAcademy(profile?.academy_id))) notFound();
  return <TextbooksPage />;
}
