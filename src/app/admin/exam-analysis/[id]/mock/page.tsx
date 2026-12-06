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
   * 함께 볼 기출 — 같은 학교급(중·고)·같은 학년의 다른 분석 모두(선생님 2026-12-06 「여러 기출이 나와야 하는데 일부만」,
   * 후보는 같은 학년만). 예전엔 최근 12개였고, 학년 칸이 「공통영어1」처럼 잘못 들어간 분석(경민고1)이 빠지고
   * 대원국제중(1학년)이 고1 목록에 섞였다 — 학년은 숫자로 읽고 없으면 학교 이름·시험 이름의 「n학년」에서, 학교급은 학교 이름으로.
   * 화면은 같은 학교를 먼저 보이고 나머지는 「더 보기」로 접는다. 문항을 읽어 오는 양 때문에 30개까지.
   */
  const gradeOf = (x: { grade?: unknown; school_name?: string | null; exam_label?: string | null }) => {
    const g = String(x.grade ?? "").match(/^\s*([1-6])\s*(학년)?\s*$/);
    if (g) return g[1];
    const m = `${x.school_name ?? ""} ${x.exam_label ?? ""}`.match(/(?<!\d)([1-6])\s*학년(?!도)/);
    return m ? m[1] : null;
  };
  const schoolKey = (name: string | null | undefined) => String(name ?? "").replace(/\s*[1-6]학년$/, "").trim();
  const stageOf = (name: string | null | undefined) => (/중학교|중$|국제중/.test(name ?? "") ? "중" : /초등/.test(name ?? "") ? "초" : "고");
  const { data: sib } = await admin
    .from("school_exam_analyses")
    .select("id,school_name,grade,subject,exam_label,created_at")
    .eq("academy_id", academyId)
    .neq("id", id)
    .order("created_at", { ascending: false })
    .limit(200);
  const myGrade = gradeOf(a);
  const siblings = (sib ?? [])
    .filter((x) => stageOf(x.school_name) === stageOf(a.school_name) && (!myGrade || gradeOf(x) === myGrade))
    .slice(0, 30);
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
        label: [String(x.school_name ?? "").replace(/\s*[1-6]학년$/, ""), x.exam_label].filter(Boolean).join(" ") || "다른 기출",
        slots: buildMockSlots(items).slots,
        sameSchool: Boolean(a.school_name && schoolKey(x.school_name) === schoolKey(a.school_name)),
      });
    }
  }
  // 같은 시험을 두 번 분석한 것(발곡고 1학기 2차 둘)은 이름이 같아 분석한 날을 붙여 가른다
  const dupLabels = new Set(refExams.map((r) => r.label).filter((l, i, all) => all.indexOf(l) !== i));
  for (const r of refExams) {
    if (!dupLabels.has(r.label)) continue;
    const d = String(siblings.find((x) => x.id === r.id)?.created_at ?? "").slice(5, 10);
    if (d) r.label = `${r.label} (${d} 분석)`;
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
