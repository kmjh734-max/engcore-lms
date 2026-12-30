import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SEASON, SEASON_TITLE, SIGNUP_PATH } from "@/lib/special-signup/types";
import { JEONGSU_CONTACT } from "@/lib/vocab-diagnostic/types";

export const metadata: Metadata = {
  title: `정수학원 ${SEASON_TITLE} 안내`,
  robots: { index: false, follow: false },
  openGraph: { title: `정수학원 ${SEASON_TITLE} 안내`, description: "설명 영상과 안내 사진, PDF" },
};

const PDF = "/special/2027-winter-guide.pdf";
/** 원장님 설명 영상(비메오 일부공개, 11분). */
const VIDEO = "https://player.vimeo.com/video/1258733644?h=4c12cc4d52&title=0&byline=0&portrait=0&dnt=1";
const SHEETS = [
  { id: "word", name: "단어특강", files: ["word"] },
  { id: "winter", name: "윈터스쿨", files: ["winter"] },
  { id: "mock", name: "모의고사 특강", files: ["mock"] },
  { id: "coach", name: "원장의 심폐소생술", files: ["coach", "coach-plan"], note: "담당 선생님과 상의한 뒤 신청해 주세요." },
  { id: "career", name: "진로진학특강", files: ["career"] },
];

/** 전체 안내문자에 넣는 링크. 광고지를 휴대폰에서 바로 보고 PDF로 받는다(선생님 2026-12-30). */
export default async function SpecialGuidePage({ params }: { params: Promise<{ season: string }> }) {
  if ((await params).season !== SEASON) notFound();
  return (
    <main className="mx-auto min-h-dvh w-full max-w-lg bg-white px-4 pb-28 pt-5 text-slate-900">
      <header className="mb-4 flex items-center gap-3.5 border-b-2 border-slate-900 pb-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/image/logo-jeongsu.png" alt="정수학원" width={76} height={61} />
        <div>
          <p className="text-sm font-bold text-red-800">정수학원</p>
          <h1 className="text-xl font-extrabold">{SEASON_TITLE} 안내</h1>
        </div>
      </header>
      <section className="mb-5">
        <h2 className="mb-2 text-lg font-extrabold">원장님 설명 영상 (11분)</h2>
        <iframe src={VIDEO} title="2027 겨울방학 특강 설명 영상" allow="fullscreen; picture-in-picture" allowFullScreen className="aspect-video w-full border-0 bg-slate-900" />
      </section>
      <nav aria-label="특강" className="flex flex-wrap gap-2">
        {SHEETS.map((s) => <a key={s.id} href={`#${s.id}`} className="flex min-h-11 items-center rounded-lg border border-slate-300 px-3.5 text-sm font-semibold">{s.name}</a>)}
      </nav>
      <a href={PDF} target="_blank" rel="noreferrer" className="mt-3 flex min-h-12 items-center justify-center rounded-xl border border-slate-900 text-base font-bold">PDF로 보기 (6쪽)</a>
      {SHEETS.map((s, i) => (
        <section key={s.id} id={s.id} className="scroll-mt-4 pt-8">
          <h2 className="text-lg font-extrabold">{s.name}</h2>
          {s.note && <p className="mt-1 text-sm font-semibold text-red-800">{s.note}</p>}
          {s.files.map((f) => (
            <a key={f} href={`/special/2027-${f}.webp`} target="_blank" rel="noreferrer" className="mt-3 block border border-slate-200">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/special/2027-${f}.webp`} alt={`${s.name} 안내${f === "coach-plan" ? " 수업 계획표" : ""}`} width={1240} height={1754} loading={i ? "lazy" : "eager"} className="h-auto w-full" />
            </a>
          ))}
        </section>
      ))}
      <p className="mt-6 text-sm text-slate-600">사진을 누르면 크게 볼 수 있습니다. 문의 {JEONGSU_CONTACT}</p>
      <div className="fixed inset-x-0 bottom-0 border-t border-slate-200 bg-white p-3">
        <Link href={SIGNUP_PATH} className="mx-auto flex min-h-12 max-w-lg items-center justify-center rounded-xl bg-red-800 text-base font-bold text-white">특강 신청하기</Link>
      </div>
    </main>
  );
}
