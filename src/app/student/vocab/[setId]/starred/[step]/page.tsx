import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth/get-profile";
import { VocabStage1Study } from "@/components/vocab/VocabStage1Study";
import { VocabStage2Spelling } from "@/components/vocab/VocabStage2Spelling";
import { VocabStage3ExampleBlank } from "@/components/vocab/VocabStage3ExampleBlank";
import { VocabStage3Test } from "@/components/vocab/VocabStage3Test";
import { VocabSynonymTest } from "@/components/vocab/VocabSynonymTest";
import { buildStage3Questions } from "@/lib/vocab/build-stage3-questions";
import { loadStarredStudy } from "@/lib/vocab/load-starred-study";
import { toSynonymClientQuestions } from "@/lib/vocab/synonym-test";

interface PageProps {
  params: Promise<{ setId: string; step: string }>;
}

/** 별표 단어만 푸는 1~5단계. 정식 단계 화면을 기록 없는 연습으로 쓴다. */
export default async function StarredVocabStepPage({ params }: PageProps) {
  const [{ setId, step }, profile, supabase] = await Promise.all([
    params,
    getCurrentProfile(),
    createClient(),
  ]);
  const data = await loadStarredStudy(supabase, profile!.id, setId);
  if (!data) notFound();
  const hub = `/student/vocab/${setId}/starred`;
  if (data.items.length === 0) redirect(`/student/vocab/${setId}`);

  const common = {
    setId,
    setTitle: "별표 단어",
    hubHref: hub,
    guestMode: true,
  };
  const storageId = `star:${setId}`;
  const afterBlank = data.synonyms.length > 0 ? 4 : 5;
  const afterSpelling = data.blanks.length > 0 ? 3 : afterBlank;
  const labels: Record<number, string> = {
    3: "3단계 예문 빈칸 시작",
    4: "4단계 동반의어 시작",
    5: "5단계 종합테스트 시작",
  };

  if (step === "1") {
    return (
      <VocabStage1Study
        {...common}
        storageId={storageId}
        items={data.items}
        initialSeenIds={[]}
        stage1Completed={false}
        starredIds={data.starredIds}
        nextHref={`${hub}/2`}
        nextLabel="2단계 스펠링 시작"
      />
    );
  }
  if (step === "2") {
    return (
      <VocabStage2Spelling
        {...common}
        storageId={storageId}
        items={data.items}
        nextHref={`${hub}/${afterSpelling}`}
        nextLabel={labels[afterSpelling]}
      />
    );
  }
  if (step === "3") {
    if (data.blanks.length === 0) redirect(hub);
    return (
      <VocabStage3ExampleBlank
        {...common}
        itemCount={data.items.length}
        questions={data.blanks}
        excludedCount={data.items.length - data.blanks.length}
        nextHref={`${hub}/${afterBlank}`}
        nextLabel={labels[afterBlank]}
      />
    );
  }
  if (step === "4") {
    if (data.synonyms.length === 0) redirect(hub);
    return (
      <VocabSynonymTest
        setId={setId}
        setTitle="별표 단어"
        questions={toSynonymClientQuestions(data.synonyms)}
        attemptNumber={0}
        alreadyPassed={false}
        bestScore={0}
        practice={{
          hubHref: hub,
          answers: Object.fromEntries(data.synonyms.map((q) => [q.itemId, q.answerIndex])),
        }}
      />
    );
  }
  if (step === "5") {
    return (
      <VocabStage3Test
        {...common}
        storageId={storageId}
        questions={buildStage3Questions(data.items)}
        stageNumber={5}
      />
    );
  }
  notFound();
}
