import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/PageHeader";
import { getCurrentProfile } from "@/lib/auth/get-profile";
import { createAdminClient } from "@/lib/supabase/admin";
import { findBookByName, listTextbooks } from "@/lib/textbooks";
import { countMaterialsByBook } from "@/lib/textbooks/materials";
import { isStudyPlanEnabled } from "@/lib/study-plan/access";
import { TextbookBoard } from "@/components/textbooks/TextbookBoard";

/** 교재 목차 — 한 번 올려 두면 학습일정표에서 트리로 골라 쓴다 */
export default async function TextbooksPage() {
  const profile = await getCurrentProfile();
  if (!(await isStudyPlanEnabled(profile?.academy_id))) notFound();
  const admin = createAdminClient();
  const books = profile?.academy_id ? await listTextbooks(admin, profile.academy_id) : [];
  const catalogIds = books.filter((b) => b.catalogKey).map((b) => b.id);
  const counts = await countMaterialsByBook(admin, catalogIds);
  /*
   * 교재마다 쓰는 학생 수 — 일정표 줄의 교재명을 서가 책과 맞춰 센다(이번 달·지난달 일정표).
   * 일정표는 학원당 수십 장이라 줄 이름만 읽는다.
   */
  const now = new Date();
  const ym = [
    { y: now.getFullYear(), m: now.getMonth() + 1 },
    now.getMonth() === 0 ? { y: now.getFullYear() - 1, m: 12 } : { y: now.getFullYear(), m: now.getMonth() },
  ];
  const { data: planRows } = profile?.academy_id
    ? await admin
        .from("study_plan_rows")
        .select("textbook, study_plans!inner(academy_id, student_id, year, month)")
        .eq("study_plans.academy_id", profile.academy_id)
        .in("study_plans.year", [...new Set(ym.map((x) => x.y))])
        .in("study_plans.month", [...new Set(ym.map((x) => x.m))])
        .limit(3000)
    : { data: [] };
  const students: Record<string, number> = {};
  const seen = new Set<string>();
  for (const r of planRows ?? []) {
    const book = findBookByName(books, String(r.textbook ?? ""));
    const plan = (Array.isArray(r.study_plans) ? r.study_plans[0] : r.study_plans) as { student_id?: string } | null;
    if (!book || !plan?.student_id) continue;
    const k = `${book.id}|${plan.student_id}`;
    if (seen.has(k)) continue;
    seen.add(k);
    students[book.id] = (students[book.id] ?? 0) + 1;
  }
  return (
    <div>
      <PageHeader
        title="교재 목차"
        description="교재 목차를 올려 두면 학습일정표에서 단원을 골라 진도를 적을 수 있어요."
      />
      <TextbookBoard books={books} counts={counts} students={students} />
    </div>
  );
}
