import type { SupabaseClient } from "@supabase/supabase-js";
import { loadExcludedSetIds } from "@/lib/vocab/exclusions";
import { fetchVocabItemCountsBySetIds } from "@/lib/vocab/vocab-item-counts";
import {
  stage3Completed,
  stage4BestScore,
  stage4LastScore,
  stage4Passed,
} from "@/lib/vocab/stage-progress-fields";
import { synonymStepDone } from "@/lib/vocab/synonym-test";
import type { StudentVocabSetSummary, VocabSet, VocabStageProgress } from "@/types/database";

export async function fetchStudentVocabSummaries(
  supabase: SupabaseClient,
  studentId: string
): Promise<StudentVocabSetSummary[]> {
  const [{ data: classMemberships }, { data: directAssignments }, excluded] =
    await Promise.all([
      supabase
        .from("class_students")
        .select("class_id")
        .eq("student_id", studentId),
      supabase
        .from("vocab_assignments")
        .select("set_id")
        .eq("student_id", studentId),
      loadExcludedSetIds(studentId),
    ]);

  const classIds = (classMemberships ?? []).map((r) => r.class_id);

  const { data: classAssignments } =
    classIds.length > 0
      ? await supabase
          .from("vocab_assignments")
          .select("set_id")
          .in("class_id", classIds)
      : { data: [] as { set_id: string }[] };

  const setIds = [
    ...new Set([
      ...(directAssignments ?? []).map((a) => a.set_id),
      ...(classAssignments ?? []).map((a) => a.set_id),
    ]),
  ].filter((id) => !excluded.has(id));

  if (setIds.length === 0) return [];

  const [{ data: sets }, { data: stageRows }, itemCounts] = await Promise.all([
    supabase
      .from("vocab_sets")
      .select("id, title, created_at, order_index, exam_compact")
      .in("id", setIds),
    supabase
      .from("vocab_stage_progress")
      .select(
        "set_id, stage1_completed, stage2_completed, stage3_completed, stage4_passed, stage4_last_score, stage4_best_score, stage4_attempt_count, stage3_passed, stage3_last_score, stage3_best_score, stage3_attempt_count, stage_syn_passed, stage_syn_skipped, stage_syn_attempt_count"
      )
      .eq("student_id", studentId)
      .in("set_id", setIds),
    fetchVocabItemCountsBySetIds(supabase, setIds),
  ]);

  const publishedSets = (sets ?? []) as VocabSet[];
  if (publishedSets.length === 0) return [];

  const stageBySet = new Map(
    (stageRows ?? []).map((r) => [r.set_id as string, r])
  );

  return publishedSets
    .map((set) => {
      const stage = stageBySet.get(set.id) as VocabStageProgress | undefined;
      const progress: VocabStageProgress =
        stage ??
        ({
          stage1_completed: false,
          stage2_completed: false,
          stage3_completed: false,
          stage4_passed: false,
          stage4_last_score: 0,
          stage4_best_score: 0,
          stage3_passed: false,
          stage3_last_score: 0,
          stage3_best_score: 0,
        } as VocabStageProgress);

      return {
        set,
        itemCount: itemCounts.get(set.id) ?? 0,
        examCompact: Boolean(set.exam_compact),
        stage1Completed: Boolean(progress.stage1_completed),
        stage2Completed: Boolean(progress.stage2_completed),
        stage3Completed: stage3Completed(progress),
        synDone: synonymStepDone(progress),
        stage4Passed: stage4Passed(progress),
        stage4LastScore: stage4LastScore(progress),
        stage4BestScore: stage4BestScore(progress),
      };
    })
    .sort((a, b) => {
      if (a.set.order_index !== b.set.order_index) {
        return a.set.order_index - b.set.order_index;
      }
      // Day 1 < Day 2 < Day 10
      return a.set.title.localeCompare(b.set.title, "ko", { numeric: true });
    });
}
