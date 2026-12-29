import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth/get-profile";
import { VocabStarredHub } from "@/components/vocab/VocabStarredHub";
import { loadStarredStudy } from "@/lib/vocab/load-starred-study";

interface PageProps {
  params: Promise<{ setId: string }>;
  searchParams: Promise<{ score?: string; passed?: string }>;
}

export default async function StarredVocabPage({ params, searchParams }: PageProps) {
  const [{ setId }, query, profile, supabase] = await Promise.all([
    params,
    searchParams,
    getCurrentProfile(),
    createClient(),
  ]);
  const data = await loadStarredStudy(supabase, profile!.id, setId);
  if (!data) notFound();
  const n = data.items.length;
  if (n === 0) redirect(`/student/vocab/${setId}`);

  const score = Number(query.score);
  return (
    <VocabStarredHub
      setId={setId}
      setTitle={data.title}
      items={data.items.map((it) => ({ id: it.id, word: it.word, meaning: it.meaning }))}
      steps={[
        { n: 1, title: "뜻 익히기", count: n },
        { n: 2, title: "스펠링", count: n },
        { n: 3, title: "예문 빈칸", count: data.blanks.length },
        { n: 4, title: "동반의어", count: data.synonyms.length },
        { n: 5, title: "종합테스트", count: n },
      ]}
      result={
        query.score && Number.isFinite(score)
          ? { score: Math.max(0, Math.min(100, Math.round(score))), passed: query.passed === "1" }
          : null
      }
    />
  );
}
