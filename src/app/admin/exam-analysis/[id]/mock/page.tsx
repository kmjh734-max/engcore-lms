import { notFound } from "next/navigation";
import { getCurrentProfile } from "@/lib/auth/get-profile";
import { createAdminClient } from "@/lib/supabase/admin";
import { getFeatureCost } from "@/lib/credits";
import { buildMockSlots, type RefExam } from "@/lib/exam-analysis/blueprint";
import type { ExamItemRow } from "@/lib/exam-analysis/types";
import { countExamMocks, loadExamAnalysis, loadMaterialPassages } from "@/lib/exam-analysis/load";
import { ExamMockBuilder } from "@/components/exam-analysis/ExamMockBuilder";
import { isTextbookPassageOpen } from "@/lib/textbooks/shared-passages";

export default async function ExamMockPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ passages?: string }>;
}) {
  const { id } = await params;
  const { passages } = await searchParams;
  const profile = await getCurrentProfile();
  const academyId = profile!.academy_id!;
  const admin = createAdminClient();
  const [data, materials, price, mocks, textbookOpen] = await Promise.all([
    loadExamAnalysis(id, academyId),
    loadMaterialPassages(academyId),
    getFeatureCost(admin, "qg_generate_job"),
    countExamMocks(id, academyId),
    isTextbookPassageOpen(admin, academyId),
  ]);
  if (!data) notFound();
  const { slots, groupCount } = buildMockSlots(data.items);
  const a = data.analysis;
  /*
   * 함께 볼 기출 — 같은 학년의 다른 분석(최근 12개). 같은 학교 것은 처음부터 고른다(선생님 2026-12-02 「여러 기출」).
   * 서술형 꼴만 넓히는 데 쓴다(widenWithReferences) — 번호·배점은 이 시험 그대로.
   */
  const { data: sib } = await admin
    .from("school_exam_analyses")
    .select("id,school_name,grade,subject,exam_label,created_at")
    .eq("academy_id", academyId)
    .neq("id", id)
    .order("created_at", { ascending: false })
    .limit(40);
  const siblings = (sib ?? []).filter((x) => !a.grade || String(x.grade ?? "") === String(a.grade)).slice(0, 12);
  const refExams: (RefExam & { sameSchool: boolean })[] = [];
  if (siblings.length) {
    const { data: refItems } = await admin
      .from("school_exam_items")
      .select("*")
      .in("analysis_id", siblings.map((x) => x.id))
      .order("order_index");
    for (const x of siblings) {
      const items = ((refItems ?? []) as (ExamItemRow & { analysis_id: string })[]).filter((it) => it.analysis_id === x.id);
      if (!items.length) continue;
      refExams.push({
        id: x.id,
        label: [x.school_name, x.exam_label].filter(Boolean).join(" ") || "다른 기출",
        slots: buildMockSlots(items).slots,
        sameSchool: Boolean(a.school_name && x.school_name === a.school_name),
      });
    }
  }
  return (
    <ExamMockBuilder
      analysisId={id}
      examTitle={[a.school_name, a.grade ? `${a.grade}학년` : "", a.subject, a.exam_label].filter(Boolean).join(" ")}
      slots={slots}
      groupCount={groupCount}
      materials={materials}
      backHref={`/admin/exam-analysis/${id}`}
      generationsHref="/admin/question-generator/generations"
      pricePerQuestion={price?.cost ?? 80}
      round={mocks + 1}
      examVocabLevel={a.vocab_level}
      initialPassageIds={(passages ?? "").split(",").filter(Boolean)}
      textbookOpen={textbookOpen}
      refExams={refExams}
    />
  );
}
