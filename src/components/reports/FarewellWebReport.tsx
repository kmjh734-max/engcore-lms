import Image from "next/image";
import { buildKoreanNameForms } from "@/lib/nelt/korean-name";
import {
  defaultClosing,
  FAREWELL_AREAS,
  GRADE_LADDER,
  gradeSpan,
  weakSubskills,
  yearMonth,
  type FarewellArea,
  type FarewellInput,
  type FarewellNeltSummary,
} from "@/lib/reports/farewell-message";

/**
 * 그만두는 학생 학습 정리 리포트 — 학부모가 휴대폰으로 여는 웹 화면.
 * 선생님 2026-12-17 「온라인으로 보낸다·너무 AI스럽다」: 색 카드·배지·이모티콘 없이,
 * 큰 숫자와 넉넉한 여백, 가는 선으로만 나눈다. 글꼴은 고딕(Pretendard).
 */

/** 시안 A(먹색 표지)로 확정 — 선생님 2026-12-17 */
export type FarewellTheme = "ink";

const THEMES: Record<
  FarewellTheme,
  {
    page: string;
    coverBg: string;
    coverInk: string;
    coverSub: string;
    ink: string;
    sub: string;
    line: string;
    track: string;
    before: string;
    accent: string;
    weak: string;
  }
> = {
  // A: 먹색 표지 + 흰 본문, 포인트는 따뜻한 금색 하나
  ink: {
    page: "#ffffff",
    coverBg: "#16181d",
    coverInk: "#ffffff",
    coverSub: "rgba(255,255,255,0.55)",
    ink: "#16181d",
    sub: "#80838a",
    line: "#e6e6e3",
    track: "#efefec",
    before: "#c9c9c4",
    accent: "#a8834a",
    weak: "#b4442e",
  },

};

const NELT_LABEL: Record<FarewellArea, string> = {
  vocabulary: "어휘",
  grammar: "문법",
  reading: "독해",
  listening: "듣기",
};
const EN_LABEL: Record<FarewellArea, string> = {
  vocabulary: "VOCABULARY",
  grammar: "GRAMMAR",
  reading: "READING",
  listening: "LISTENING",
};

function monthsBetween(a: string | null | undefined, b: Date): number | null {
  if (!a) return null;
  const d = new Date(a);
  if (Number.isNaN(d.getTime())) return null;
  return (b.getFullYear() - d.getFullYear()) * 12 + (b.getMonth() - d.getMonth());
}

function periodLabel(months: number | null): string | null {
  if (months == null || months <= 0) return null;
  const y = Math.floor(months / 12);
  const m = months % 12;
  return [y > 0 ? `${y}년` : "", m > 0 ? `${m}개월` : ""].filter(Boolean).join(" ");
}

function dom(s: FarewellNeltSummary | null, area: FarewellArea) {
  return s?.domains.find((d) => d.area === area) ?? null;
}

export function FarewellWebReport({
  input,
  logoSrc,
  theme = "ink",
}: {
  input: FarewellInput;
  logoSrc?: string;
  theme?: FarewellTheme;
}) {
  const t = THEMES[theme];
  const { studentName, academyName, progress, first, latest, next } = input;
  const names = buildKoreanNameForms(studentName);
  const now = input.issuedAt ? new Date(input.issuedAt) : new Date();
  const since = yearMonth(first?.testDate);
  const period = periodLabel(monthsBetween(first?.testDate, now));
  const doneRows = FAREWELL_AREAS.filter(({ key }) => progress[key].material.trim());
  const hasNelt = Boolean(first && latest);

  const kicker = (no: string, title: string) => (
    <div className="mb-6">
      <p className="text-[11px] font-semibold tracking-[0.18em]" style={{ color: t.accent }}>
        {no}
      </p>
      <h2 className="mt-2 text-[22px] font-bold leading-tight tracking-[-0.02em]" style={{ color: t.ink }}>
        {title}
      </h2>
    </div>
  );

  return (
    <div
      className="w-full font-sans antialiased"
      style={{ background: t.page, color: t.ink, fontFamily: "'Pretendard Variable', Pretendard, sans-serif" }}
    >
      {/* 표지 */}
      <header className="px-7 pb-12 pt-10" style={{ background: t.coverBg, color: t.coverInk }}>
        <div className="flex items-center gap-2">
          {logoSrc ? (
            <span
              className="flex h-7 w-7 items-center justify-center overflow-hidden rounded-full"
              style={{ background: "#fff" }}
            >
              <Image src={logoSrc} alt="" width={22} height={22} className="h-5 w-auto" unoptimized />
            </span>
          ) : null}
          <span className="text-[13px] font-semibold">{academyName}</span>
        </div>
        <p className="mt-16 text-[11px] font-semibold tracking-[0.22em]" style={{ color: t.coverSub }}>
          LEARNING REPORT
        </p>
        <h1 className="mt-3 text-[34px] font-extrabold leading-[1.15] tracking-[-0.035em]">
          {studentName}
          <span className="block text-[20px] font-semibold tracking-[-0.02em]" style={{ color: t.coverSub }}>
            학습 정리 리포트
          </span>
        </h1>
        <div className="mt-10 flex gap-8 border-t pt-5 text-[12px]" style={{ borderColor: "rgba(255,255,255,0.14)" }}>
          {since ? (
            <div>
              <p style={{ color: t.coverSub }}>첫 등원</p>
              <p className="mt-1 text-[14px] font-semibold">{since}</p>
            </div>
          ) : null}
          {period ? (
            <div>
              <p style={{ color: t.coverSub }}>함께한 시간</p>
              <p className="mt-1 text-[14px] font-semibold">{period}</p>
            </div>
          ) : null}
          <div>
            <p style={{ color: t.coverSub }}>작성</p>
            <p className="mt-1 text-[14px] font-semibold">
              {now.getFullYear()}.{String(now.getMonth() + 1).padStart(2, "0")}.{String(now.getDate()).padStart(2, "0")}
            </p>
          </div>
        </div>
      </header>

      {/* 한눈에: 영역별 처음 → 지금 */}
      {hasNelt ? (
        <section className="px-7 pb-4 pt-12">
          {kicker("SUMMARY", `${names.studentSubjectName} 걸어온 길`)}
          <div className="grid grid-cols-2 gap-x-6 gap-y-8">
            {FAREWELL_AREAS.map(({ key }) => {
              const b = dom(first, key)?.level;
              const a = dom(latest, key)?.level;
              if (!b || !a) return null;
              return (
                <div key={key}>
                  <p className="text-[12px] font-medium" style={{ color: t.sub }}>
                    {NELT_LABEL[key]}
                  </p>
                  <p className="mt-2 flex items-baseline gap-1.5 leading-none tracking-[-0.04em]">
                    <span className="text-[19px] font-semibold" style={{ color: t.sub }}>{b}</span>
                    <span className="text-[15px]" style={{ color: t.accent }}>→</span>
                    <span className="text-[30px] font-extrabold">{a}</span>
                  </p>
                </div>
              );
            })}
          </div>
          <p className="mt-8 text-[12px] leading-relaxed" style={{ color: t.sub }}>
            NELT {yearMonth(first?.testDate)} 첫 시험과 {yearMonth(latest?.testDate)} 최근 시험 기준
          </p>
        </section>
      ) : null}

      {/* 01 마친 학습 */}
      {doneRows.length > 0 ? (
        <section className="px-7 pt-14">
          {kicker("01", "지금까지 마친 학습")}
          <ul>
            {doneRows.map(({ key, label }) => (
              <li key={key} className="border-t py-5" style={{ borderColor: t.line }}>
                <p className="text-[11px] font-semibold tracking-[0.16em]" style={{ color: t.sub }}>
                  {label} · {EN_LABEL[key]}
                </p>
                <p className="mt-2 text-[17px] font-semibold leading-snug tracking-[-0.02em]">
                  {progress[key].material}
                </p>
                {progress[key].level ? (
                  <p className="mt-1 text-[14px]" style={{ color: t.accent }}>
                    {progress[key].level}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* 02 NELT 영역별 변화 */}
      {hasNelt ? (
        <section className="px-7 pt-14">
          {kicker("02", "NELT 영역별 변화")}
          <div className="space-y-8">
            {FAREWELL_AREAS.map(({ key }) => {
              const b = dom(first, key)?.level ?? null;
              const a = dom(latest, key)?.level ?? null;
              const bs = gradeSpan(b);
              const as = gradeSpan(a);
              if (!bs || !as) return null;
              const n = GRADE_LADDER.length;
              const left = (bs[0] / n) * 100;
              const right = ((as[1] + 1) / n) * 100;
              const beforeEnd = ((bs[1] + 1) / n) * 100;
              return (
                <div key={key}>
                  <div className="flex items-baseline justify-between">
                    <p className="text-[15px] font-semibold">{NELT_LABEL[key]}</p>
                    <p className="text-[14px] tabular-nums">
                      <span style={{ color: t.sub }}>{b}</span>
                      <span className="mx-2" style={{ color: t.sub }}>→</span>
                      <span className="font-bold">{a}</span>
                    </p>
                  </div>
                  <div className="relative mt-3 h-[6px] rounded-full" style={{ background: t.track }}>
                    <div
                      className="absolute inset-y-0 rounded-full"
                      style={{ left: `${left}%`, width: `${right - left}%`, background: t.ink }}
                    />
                    <div
                      className="absolute inset-y-0 rounded-full"
                      style={{ left: `${left}%`, width: `${beforeEnd - left}%`, background: t.before }}
                    />
                  </div>
                  <div className="relative mt-1.5 h-3 text-[10px] tabular-nums" style={{ color: t.sub }}>
                    {(["초1", "초6", "중3", "고3"] as const).map((g) => (
                      <span
                        key={g}
                        className="absolute -translate-x-1/2 whitespace-nowrap"
                        style={{ left: `${((GRADE_LADDER.indexOf(g) + 0.5) / n) * 100}%` }}
                      >
                        {g}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          {first?.knownWords != null && latest?.knownWords != null ? (
            <div className="mt-12 grid grid-cols-2 gap-6 border-t pt-6" style={{ borderColor: t.line }}>
              <div>
                <p className="text-[12px]" style={{ color: t.sub }}>아는 필수 어휘(대략)</p>
                <p className="mt-2 flex items-baseline gap-1.5 leading-none tracking-[-0.04em] tabular-nums">
                  <span className="text-[17px] font-semibold" style={{ color: t.sub }}>{first.knownWords.toLocaleString()}</span>
                  <span className="text-[14px]" style={{ color: t.accent }}>→</span>
                  <span className="text-[28px] font-extrabold">{latest.knownWords.toLocaleString()}</span>
                  <span className="text-[14px] font-semibold">개</span>
                </p>
              </div>
              {first.csatPercent != null && latest.csatPercent != null ? (
                <div>
                  <p className="text-[12px]" style={{ color: t.sub }}>수능 기출 어휘</p>
                  <p className="mt-2 flex items-baseline gap-1.5 leading-none tracking-[-0.04em] tabular-nums">
                    <span className="text-[17px] font-semibold" style={{ color: t.sub }}>{first.csatPercent}%</span>
                    <span className="text-[14px]" style={{ color: t.accent }}>→</span>
                    <span className="text-[28px] font-extrabold">{latest.csatPercent}</span>
                    <span className="text-[14px] font-semibold">%</span>
                  </p>
                </div>
              ) : null}
            </div>
          ) : null}
        </section>
      ) : null}

      {/* 03 세부 결과 */}
      {latest ? (
        <section className="px-7 pt-14">
          {kicker("03", "영역별 세부 결과")}
          <p className="-mt-3 mb-6 text-[12px] leading-relaxed" style={{ color: t.sub }}>
            {yearMonth(latest.testDate)} NELT 정답률. 세로 눈금은 같은 레벨 학생 평균입니다.
          </p>
          <div className="space-y-9">
            {FAREWELL_AREAS.map(({ key }) => {
              const d = dom(latest, key);
              if (!d) return null;
              return (
                <div key={key}>
                  <p className="mb-3 text-[15px] font-semibold">
                    {NELT_LABEL[key]}
                    <span className="ml-2 text-[12px] font-normal" style={{ color: t.sub }}>
                      {d.level}
                    </span>
                  </p>
                  <ul className="space-y-3">
                    {d.subskills.map((s) => {
                      const low = s.student != null && s.average != null && s.student < s.average - 5;
                      return (
                        <li key={s.name}>
                          <div className="flex items-baseline justify-between text-[13px]">
                            <span>{s.name}</span>
                            <span className="tabular-nums">
                              <span className="font-bold" style={{ color: low ? t.weak : t.ink }}>
                                {s.student ?? "-"}
                              </span>
                              <span className="ml-1.5 text-[11px]" style={{ color: t.sub }}>
                                평균 {s.average ?? "-"}
                              </span>
                            </span>
                          </div>
                          <div className="relative mt-1.5 h-[4px] rounded-full" style={{ background: t.track }}>
                            <div
                              className="absolute inset-y-0 left-0 rounded-full"
                              style={{ width: `${Math.max(0, Math.min(100, s.student ?? 0))}%`, background: low ? t.weak : t.ink }}
                            />
                            {s.average != null ? (
                              <div
                                className="absolute -top-[3px] h-[10px] w-[2px]"
                                style={{ left: `calc(${s.average}% - 1px)`, background: t.sub }}
                              />
                            ) : null}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* 04 앞으로 */}
      <section className="px-7 pt-14">
        {kicker("04", "앞으로 이어 가면 좋은 학습")}
        <div>
          {FAREWELL_AREAS.map(({ key, label }) => {
            const text = next[key].trim();
            const weak = weakSubskills(key, latest).slice(0, 3);
            if (!text && weak.length === 0) return null;
            const items = text
              .split(/\n|,\s*(?![^()]*\))/)
              .map((x) => x.trim())
              .filter(Boolean);
            return (
              <div key={key} className="border-t py-6" style={{ borderColor: t.line }}>
                <p className="text-[11px] font-semibold tracking-[0.16em]" style={{ color: t.sub }}>
                  {label} · {EN_LABEL[key]}
                </p>
                <ol className="mt-3 space-y-2.5">
                  {items.map((it, i) => (
                    <li key={it} className="flex gap-3 text-[15px] leading-snug">
                      <span className="w-4 shrink-0 font-bold tabular-nums" style={{ color: t.accent }}>
                        {i + 1}
                      </span>
                      <span className="font-medium">{it}</span>
                    </li>
                  ))}
                </ol>
                {weak.length > 0 ? (
                  <p className="mt-3 pl-7 text-[12px] leading-relaxed" style={{ color: t.sub }}>
                    근거 ·{" "}
                    {weak.map((w, i) => (
                      <span key={w.name}>
                        {i > 0 ? ", " : ""}
                        {w.name} {w.student}점(평균 {w.average})
                      </span>
                    ))}
                  </p>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>

      {/* 맺음말 */}
      <footer className="px-7 pb-14 pt-10">
        <div className="border-t pt-8" style={{ borderColor: t.ink }}>
          <p className="text-[15px] leading-[1.8]">{input.closing.trim() || defaultClosing(studentName)}</p>
          <p className="mt-8 text-[14px] font-bold">{academyName} 드림</p>
        </div>
      </footer>
    </div>
  );
}
