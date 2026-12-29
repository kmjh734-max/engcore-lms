"use client";

import { useEffect, useState } from "react";
import { ButtonLink } from "@/components/ui/Button";
import { useVocabStars, VocabStarButton } from "@/components/vocab/VocabStar";
import { Icon } from "@/components/layout/NavIcon";
import {
  isSpeechSupported,
  speakEnglish,
  stopSpeaking,
} from "@/lib/vocab/speak-client";

export interface VocabSetWord {
  id: string;
  word: string;
  meaning: string;
}

const PREVIEW_COUNT = 12;

function WordRow({
  item,
  no,
  first,
  firstOfSecondColumn,
  speechOk,
  star,
}: {
  item: VocabSetWord;
  no: number;
  first: boolean;
  firstOfSecondColumn: boolean;
  speechOk: boolean;
  star?: { on: boolean; toggle: () => void };
}) {
  return (
    <li
      className={`flex min-h-[40px] items-center gap-3 py-0.5 sm:gap-3.5 sm:py-1 ${
        first
          ? firstOfSecondColumn
            ? "border-t border-slate-100 md:border-t-0"
            : ""
          : "border-t border-slate-100"
      }`}
    >
      {star && (
        <VocabStarButton
          word={item.word}
          on={star.on}
          onToggle={star.toggle}
          className="-ml-2 -mr-2 h-10 w-10 sm:h-8 sm:w-8"
        />
      )}
      <span className="w-5 shrink-0 text-xs tabular-nums text-slate-400">
        {no}
      </span>
      <span className="w-28 shrink-0 break-words text-sm font-semibold text-slate-900 sm:w-[150px]">
        {item.word}
      </span>
      <span className="min-w-0 flex-1 break-keep text-[13px] text-slate-500">
        {item.meaning}
      </span>
      {speechOk && (
        <button
          type="button"
          aria-label={`${item.word} 발음 듣기`}
          className="-mr-2 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-slate-400 sm:h-8 sm:w-8 transition hover:bg-brand-50 hover:text-brand-700"
          onClick={() => speakEnglish(item.word)}
        >
          <Icon name="speaker" size={16} />
        </button>
      )}
    </li>
  );
}

/** 단어장 화면의 "이 단어장의 단어" 목록 */
export function VocabSetWordList({
  items,
  setId,
  starredIds,
  title = "이 단어장의 단어",
  studyLink = true,
}: {
  items: VocabSetWord[];
  setId: string;
  /** 넘기면 별표를 칠 수 있고, 별표 단어만 따로 학습할 수 있다 */
  starredIds?: string[];
  title?: string;
  /** 별표 단어 학습 화면 안에서는 고르기·학습하기 줄을 뺀다 */
  studyLink?: boolean;
}) {
  const stars = useVocabStars(setId, starredIds ?? []);
  const [onlyStarred, setOnlyStarred] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [speechOk, setSpeechOk] = useState(false);

  useEffect(() => {
    setSpeechOk(isSpeechSupported());
    return () => stopSpeaking();
  }, []);

  if (items.length === 0) return null;

  const starCount = items.filter((it) => stars.starred.has(it.id)).length;
  const showStarred = Boolean(starredIds) && onlyStarred && starCount > 0;
  const list = showStarred ? items.filter((it) => stars.starred.has(it.id)) : items;
  const noOf = new Map(items.map((it, i) => [it.id, i + 1]));
  const shown = expanded || showStarred ? list : list.slice(0, PREVIEW_COUNT);
  const half = Math.ceil(shown.length / 2);
  const columns = [shown.slice(0, half), shown.slice(half)];

  return (
    <section className="rounded-lg border border-slate-200 bg-white px-4 py-4 shadow-card sm:px-[22px] sm:py-[18px]">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[15px] font-bold text-slate-900">{title}</h2>
        {!showStarred && items.length > PREVIEW_COUNT && (
          <button
            type="button"
            className="-mr-2 inline-flex h-10 items-center rounded-md px-2 text-[13px] font-semibold text-brand-700 transition hover:bg-brand-50 sm:h-8"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
          >
            {expanded ? "접기" : `${items.length}개 모두 보기`}
          </button>
        )}
      </div>
      {starredIds && studyLink && (
        <div className="mt-2.5 flex flex-col gap-2.5 border-b border-slate-100 pb-3 sm:flex-row sm:items-center sm:justify-between">
          {starCount > 0 ? (
            <div className="flex gap-1.5" role="group" aria-label="목록에 보일 단어">
              {([
                [false, `전체 ${items.length}`],
                [true, `별표 ${starCount}`],
              ] as const).map(([value, label]) => (
                <button
                  key={label}
                  type="button"
                  aria-pressed={showStarred === value}
                  onClick={() => setOnlyStarred(value)}
                  className={`h-10 rounded-md border px-3.5 text-[13px] font-semibold tabular-nums transition sm:h-8 ${
                    showStarred === value
                      ? "border-slate-800 bg-slate-800 text-white"
                      : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          ) : (
            <p className="text-[13px] text-slate-500">
              모르는 단어에 별표를 치면 그 단어만 모아 학습할 수 있어요.
            </p>
          )}
          {starCount > 0 && (
            <ButtonLink
              href={`/student/vocab/${setId}/starred`}
              className="h-11 px-4 text-sm sm:h-9"
            >
              별표 단어 {starCount}개 학습하기
            </ButtonLink>
          )}
        </div>
      )}
      {stars.failed && (
        <p className="mt-2 text-[13px] text-rose-700" role="status">
          별표를 저장하지 못했어요. 다시 눌러 주세요.
        </p>
      )}
      <div className="mt-2 grid md:grid-cols-2 md:gap-x-10">
        {columns.map((col, c) =>
          col.length > 0 ? (
            <ul key={c}>
              {col.map((item, i) => (
                <WordRow
                  key={item.id}
                  item={item}
                  no={noOf.get(item.id) ?? c * half + i + 1}
                  star={
                    starredIds
                      ? {
                          on: stars.starred.has(item.id),
                          toggle: () => void stars.toggle(item.id),
                        }
                      : undefined
                  }
                  first={i === 0}
                  firstOfSecondColumn={c === 1}
                  speechOk={speechOk}
                />
              ))}
            </ul>
          ) : null
        )}
      </div>
    </section>
  );
}
