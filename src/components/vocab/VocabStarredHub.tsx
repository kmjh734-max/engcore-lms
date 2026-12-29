import Link from "next/link";
import { ButtonLink } from "@/components/ui/Button";
import { Icon } from "@/components/layout/NavIcon";
import { VocabSetWordList, type VocabSetWord } from "@/components/vocab/VocabSetWordList";

/** 별표 단어 연습에서 고를 수 있는 단계. 정식 학습과 이름을 맞춘다. */
export interface StarredStep {
  n: number;
  title: string;
  /** 이 단계에 낼 수 있는 단어 수 */
  count: number;
}

/** 별표 단어만 모아 푸는 연습 화면. 순서 없이 아무 단계나 할 수 있고, 정식 진행·점수는 바뀌지 않는다. */
export function VocabStarredHub({
  setId,
  setTitle,
  items,
  steps,
  result,
}: {
  setId: string;
  setTitle: string;
  items: VocabSetWord[];
  steps: StarredStep[];
  result: { score: number; passed: boolean } | null;
}) {
  const base = `/student/vocab/${setId}`;
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2.5">
        <Link
          href={base}
          className="-ml-1 inline-flex min-h-[44px] items-center gap-1 self-start px-1 text-[13px] font-medium text-slate-500 transition hover:text-slate-900 sm:min-h-0"
        >
          <Icon name="left" size={16} />
          {setTitle}
        </Link>
        <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-[22px]">
          별표 단어 {items.length}개
        </h1>
        <p className="text-sm text-slate-500">
          하고 싶은 단계부터 하면 돼요. 연습이라 단어장 진행과 점수는 바뀌지 않아요.
        </p>
      </div>

      {result && (
        <p
          role="status"
          className={`rounded-lg border px-4 py-3 text-[15px] font-bold tabular-nums ${
            result.passed
              ? "border-green-200 bg-green-50 text-green-700"
              : "border-amber-200 bg-amber-50 text-amber-800"
          }`}
        >
          종합테스트 {result.score}점
          <span className="ml-2 text-[13px] font-medium">
            {result.passed ? "잘했어요. 외운 단어는 별표를 지워 보세요." : "조금 더 연습해 보세요."}
          </span>
        </p>
      )}

      <ol className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white shadow-card">
        {steps.map((s) => (
          <li key={s.n} className="flex min-h-[60px] items-center gap-3 px-4 py-2.5 sm:px-5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-sm font-bold tabular-nums text-slate-600">
              {s.n}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-bold text-slate-900">{s.title}</span>
              {s.count < items.length && (
                <span className="block text-xs text-slate-500">
                  {s.count > 0 ? `${s.count}개만 문제로 나와요` : "문제로 낼 수 있는 단어가 없어요"}
                </span>
              )}
            </span>
            {s.count > 0 && (
              <ButtonLink
                href={`${base}/starred/${s.n}`}
                variant={s.n === 1 ? "primary" : "secondary"}
                className="h-11 px-4 text-sm sm:h-9"
              >
                시작하기
              </ButtonLink>
            )}
          </li>
        ))}
      </ol>

      <VocabSetWordList
        items={items}
        setId={setId}
        starredIds={items.map((it) => it.id)}
        title="별표 단어"
        studyLink={false}
      />
    </div>
  );
}
