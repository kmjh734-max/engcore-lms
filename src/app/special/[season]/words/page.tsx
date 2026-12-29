import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SEASON, SIGNUP_PATH, WORDS_PATH } from "@/lib/special-signup/types";
import { koreaToday, WORD_BOOKS, WORD_DAYS, wordBook } from "@/lib/special-signup/word-plan";
import words from "@/lib/special-signup/words.json";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "정수학원 단어특강 계획표",
  robots: { index: false, follow: false },
};

/** 책마다 날짜별로 외울 단어 50개. 뜻은 단어책과 잉코어에 있다. */
export default async function WordPlanPage({ params, searchParams }: { params: Promise<{ season: string }>; searchParams: Promise<{ book?: string }> }) {
  if ((await params).season !== SEASON) notFound();
  const book = wordBook((await searchParams).book) ?? WORD_BOOKS[0];
  const today = koreaToday();
  return (
    <main className="mx-auto min-h-dvh w-full max-w-lg bg-white px-4 pb-12 pt-5 text-slate-900">
      <header className="mb-5 flex items-center gap-3.5 border-b-2 border-slate-900 pb-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/image/logo-jeongsu.png" alt="정수학원" width={76} height={61} />
        <div>
          <p className="text-sm font-bold text-red-800">정수학원 단어특강</p>
          <h1 className="text-xl font-extrabold">날짜별 단어 계획표</h1>
        </div>
      </header>
      <nav aria-label="단어책" className="flex flex-wrap gap-2">
        {WORD_BOOKS.map((b) => (
          <Link key={b.key} href={`${WORDS_PATH}?book=${b.key}`} aria-current={b.key === book.key ? "page" : undefined} className={`flex min-h-11 items-center rounded-lg border px-3.5 text-sm font-semibold ${b.key === book.key ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 bg-white text-slate-800"}`}>
            {b.label}
          </Link>
        ))}
      </nav>
      <p className="mt-4 text-base font-bold">{book.label}{book.pick ? ` (${book.pick})` : ""} · {book.about}</p>
      <p className="mt-1 text-sm leading-relaxed text-slate-600">평일 20일 동안 하루 50단어씩 외웁니다. 2월 8일과 9일은 설 연휴로 쉽니다. 날짜를 누르면 그날 단어가 나옵니다.</p>
      <div className="mt-4 divide-y divide-slate-200 border-y border-slate-200">
        {WORD_DAYS.map((d) => {
          const list = words[book.key][d.day - 1]!;
          return (
            <details key={d.day} className="group">
              <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 py-2.5 [&::-webkit-details-marker]:hidden">
                <span className="w-14 shrink-0 font-extrabold tabular-nums">Day {d.day}</span>
                <span className="w-16 shrink-0 text-sm font-semibold tabular-nums text-red-800">{d.label}</span>
                <span className="min-w-0 flex-1 truncate text-sm text-slate-600 group-open:invisible">{list.slice(0, 4).join(", ")}</span>
                <span className="shrink-0 text-xs font-semibold text-slate-500">{d.date === today ? "오늘" : <><span className="group-open:hidden">보기</span><span className="hidden group-open:inline">접기</span></>}</span>
              </summary>
              <ol className="grid grid-cols-2 gap-x-4 gap-y-1.5 pb-4 text-sm min-[420px]:grid-cols-3">
                {list.map((w, i) => (
                  <li key={i} className="flex min-w-0 gap-1.5"><span className="w-5 shrink-0 text-right tabular-nums text-slate-400">{i + 1}</span><span className="min-w-0 break-words">{w}</span></li>
                ))}
              </ol>
            </details>
          );
        })}
      </div>
      <Link href={SIGNUP_PATH} className="mt-6 flex h-14 w-full items-center justify-center rounded-xl bg-slate-900 text-base font-bold text-white">특강 신청하러 가기</Link>
    </main>
  );
}
