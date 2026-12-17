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
 * 그만두는 학생 상세 리포트(A4 두 쪽, PDF로 저장해 보낸다).
 * 인쇄물이라 파란색 없이 검정·회색·빨강만, 색 띠 상자 없이 제목+얇은 밑줄(선생님 규칙).
 */

const INK = "#111111";
const GRAY = "#6b6b6b";
const LINE = "#cfcfcf";
const SOFT = "#efefef";
const RED = "#c62828";

const NELT_AREA_LABEL: Record<FarewellArea, string> = {
  vocabulary: "어휘",
  grammar: "문법",
  reading: "독해",
  listening: "듣기",
};

function todayDot(): string {
  const d = new Date();
  return `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}.`;
}

function SectionTitle({ no, children }: { no: number; children: React.ReactNode }) {
  return (
    <h2
      className="mb-[3mm] mt-[7mm] flex items-baseline gap-[2.5mm] border-b pb-[1.5mm] text-[12.5pt] font-bold"
      style={{ borderColor: INK, color: INK }}
    >
      <span className="tabular-nums" style={{ color: RED }}>
        {String(no).padStart(2, "0")}
      </span>
      {children}
    </h2>
  );
}

function Ladder({ before, after }: { before: string | null; after: string | null }) {
  const b = gradeSpan(before);
  const a = gradeSpan(after);
  return (
    <div className="grid grid-cols-12 gap-[0.6mm]">
      {GRADE_LADDER.map((g, i) => {
        const isAfter = a && i >= a[0] && i <= a[1];
        const isBefore = b && i >= b[0] && i <= b[1];
        const between = b && a && i > b[1] && i < a[0];
        return (
          <div key={g} className="text-center">
            <div
              className="h-[5mm] rounded-[0.6mm]"
              style={{
                background: isAfter ? INK : between ? "#bdbdbd" : isBefore ? "#8a8a8a" : SOFT,
              }}
            />
            <div
              className="mt-[0.8mm] text-[6.5pt] tabular-nums"
              style={{ color: isAfter ? INK : GRAY, fontWeight: isAfter ? 700 : 400 }}
            >
              {g}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function domainOf(s: FarewellNeltSummary | null, area: FarewellArea) {
  return s?.domains.find((d) => d.area === area) ?? null;
}

export function FarewellReportDocument({
  input,
  logoSrc,
}: {
  input: FarewellInput;
  logoSrc?: string;
}) {
  const { studentName, academyName, progress, first, latest, next } = input;
  const names = buildKoreanNameForms(studentName);
  const since = yearMonth(first?.testDate);
  const firstLabel = yearMonth(first?.testDate) ?? "첫 시험";
  const latestLabel = yearMonth(latest?.testDate) ?? "최근 시험";
  const doneRows = FAREWELL_AREAS.filter(({ key }) => progress[key].material.trim());
  const hasNelt = Boolean(first && latest);

  const page =
    "farewell-page mx-auto box-border w-[210mm] h-[297mm] overflow-hidden bg-white px-[17mm] py-[15mm] text-[9.5pt] leading-[1.6] shadow-sm print:shadow-none";

  const header = (
    <div className="flex items-center justify-between text-[8.5pt]" style={{ color: GRAY }}>
      <span className="flex items-center gap-[2mm]">
        {logoSrc ? (
          <Image src={logoSrc} alt="" width={22} height={22} className="h-[6mm] w-auto" unoptimized />
        ) : null}
        <span className="font-semibold" style={{ color: INK }}>
          {academyName}
        </span>
      </span>
      <span>학습 정리 리포트</span>
    </div>
  );

  return (
    <div className="space-y-6 print:space-y-0" style={{ color: INK }}>
      {/* 용지를 A4로 못 박는다 — 빠지면 레터 용지로 잡혀 한 쪽이 두 쪽으로 넘친다 */}
      <style>{`@media print { @page { size: 210mm 297mm; margin: 0; } }`}</style>
      {/* 1쪽 */}
      <article className={page} style={{ breakAfter: "page" }}>
        {header}
        <div className="mt-[9mm]">
          <p className="text-[10pt] font-semibold" style={{ color: RED }}>
            학습 정리 리포트
          </p>
          <h1 className="mt-[1mm] text-[22pt] font-bold leading-tight tracking-tight">
            {studentName} 학생
          </h1>
          <p className="mt-[2mm] text-[9.5pt]" style={{ color: GRAY }}>
            {since ? `${since} 첫 등원 ~ 지금` : "지금까지"} · 작성 {todayDot()}
          </p>
        </div>

        <SectionTitle no={1}>지금까지 마친 학습</SectionTitle>
        <table className="w-full border-collapse text-[9.5pt]">
          <thead>
            <tr style={{ color: GRAY }} className="text-left text-[8.5pt]">
              <th className="w-[16mm] border-b py-[1.5mm] font-semibold" style={{ borderColor: LINE }}>영역</th>
              <th className="border-b py-[1.5mm] font-semibold" style={{ borderColor: LINE }}>교재·진도</th>
              <th className="w-[42mm] border-b py-[1.5mm] font-semibold" style={{ borderColor: LINE }}>지금 수준</th>
              <th className="w-[40mm] border-b py-[1.5mm] font-semibold" style={{ borderColor: LINE }}>비고</th>
            </tr>
          </thead>
          <tbody>
            {doneRows.map(({ key, label }) => (
              <tr key={key}>
                <td className="border-b py-[2.2mm] font-bold" style={{ borderColor: LINE }}>{label}</td>
                <td className="border-b py-[2.2mm]" style={{ borderColor: LINE }}>{progress[key].material}</td>
                <td className="border-b py-[2.2mm] font-semibold" style={{ borderColor: LINE }}>{progress[key].level}</td>
                <td className="border-b py-[2.2mm] text-[8.5pt]" style={{ borderColor: LINE, color: GRAY }}>
                  {progress[key].note}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {hasNelt ? (
          <>
            <SectionTitle no={2}>NELT 영역별 변화</SectionTitle>
            <p className="-mt-[1mm] mb-[3mm] text-[8.5pt]" style={{ color: GRAY }}>
              {firstLabel} 첫 시험({first?.grade ?? ""})과 {latestLabel} 최근 시험({latest?.grade ?? ""})을 영역별로
              견주었습니다. 진한 칸이 최근 수준, 회색 칸이 처음 수준입니다.
            </p>
            <div className="space-y-[4mm]">
              {FAREWELL_AREAS.map(({ key }) => {
                const b = domainOf(first, key);
                const a = domainOf(latest, key);
                if (!b?.level || !a?.level) return null;
                return (
                  <div key={key} className="grid grid-cols-[16mm_44mm_minmax(0,1fr)] items-center gap-[3mm]">
                    <span className="font-bold">{NELT_AREA_LABEL[key]}</span>
                    <span className="text-[10.5pt]">
                      <span style={{ color: GRAY }}>{b.level}</span>
                      <span className="mx-[1.5mm]" style={{ color: GRAY }}>→</span>
                      <span className="font-bold">{a.level}</span>
                    </span>
                    <Ladder before={b.level} after={a.level} />
                  </div>
                );
              })}
            </div>
            {first?.knownWords != null && latest?.knownWords != null ? (
              <div className="mt-[5mm] grid grid-cols-2 gap-[4mm]">
                <div className="border-t pt-[2mm]" style={{ borderColor: LINE }}>
                  <p className="text-[8.5pt]" style={{ color: GRAY }}>아는 필수 어휘(대략)</p>
                  <p className="mt-[0.5mm] text-[13pt] font-bold tabular-nums">
                    <span style={{ color: GRAY }}>{first.knownWords.toLocaleString()}개</span>
                    <span className="mx-[2mm]" style={{ color: GRAY }}>→</span>
                    {latest.knownWords.toLocaleString()}개
                  </p>
                  <p className="text-[7.5pt]" style={{ color: GRAY }}>
                    처음 초등 필수 {first.requiredWords?.toLocaleString()}개 기준, 최근 초중고 필수{" "}
                    {latest.requiredWords?.toLocaleString()}개 기준
                  </p>
                </div>
                {first.csatPercent != null && latest.csatPercent != null ? (
                  <div className="border-t pt-[2mm]" style={{ borderColor: LINE }}>
                    <p className="text-[8.5pt]" style={{ color: GRAY }}>최근 5개년 수능 기출 어휘 중 아는 비율</p>
                    <p className="mt-[0.5mm] text-[13pt] font-bold tabular-nums">
                      <span style={{ color: GRAY }}>{first.csatPercent}%</span>
                      <span className="mx-[2mm]" style={{ color: GRAY }}>→</span>
                      {latest.csatPercent}%
                    </p>
                  </div>
                ) : null}
              </div>
            ) : null}
          </>
        ) : null}

      </article>

      {/* 2쪽 — 내용이 많은 학생은 3쪽으로 넘어가게 높이를 묶지 않는다 */}
      <article className={page.replace("h-[297mm] overflow-hidden", "min-h-[296mm]").replace("py-[15mm]", "pt-[15mm] pb-[10mm]")}>
        {header}
        {latest ? (
          <>
            <SectionTitle no={3}>영역별 세부 결과 ({latestLabel} NELT)</SectionTitle>
            <p className="-mt-[1mm] mb-[2.5mm] text-[8.5pt]" style={{ color: GRAY }}>
              정답률(%)과 같은 레벨 학생 평균. 평균보다 5점 넘게 낮은 곳은 빨간색입니다.
            </p>
            <div className="grid grid-cols-2 items-start gap-x-[6mm] gap-y-[3mm]">
              {FAREWELL_AREAS.map(({ key }) => {
                const d = domainOf(latest, key);
                if (!d) return null;
                return (
                  <table key={key} className="w-full border-collapse text-[8.5pt]">
                    <thead>
                      <tr>
                        <th className="border-b py-[1mm] text-left font-bold" style={{ borderColor: INK }}>
                          {NELT_AREA_LABEL[key]} <span className="font-normal" style={{ color: GRAY }}>· {d.level}</span>
                        </th>
                        <th className="w-[13mm] border-b py-[1mm] text-right font-semibold" style={{ borderColor: INK }}>
                          {names.givenName}
                        </th>
                        <th className="w-[13mm] border-b py-[1mm] text-right font-normal" style={{ borderColor: INK, color: GRAY }}>
                          평균
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {d.subskills.map((s) => {
                        const low = s.student != null && s.average != null && s.student < s.average - 5;
                        return (
                          <tr key={s.name}>
                            <td className="border-b py-[0.6mm]" style={{ borderColor: LINE }}>{s.name}</td>
                            <td
                              className="border-b py-[0.6mm] text-right font-bold tabular-nums"
                              style={{ borderColor: LINE, color: low ? RED : INK }}
                            >
                              {s.student ?? "-"}
                            </td>
                            <td className="border-b py-[0.6mm] text-right tabular-nums" style={{ borderColor: LINE, color: GRAY }}>
                              {s.average ?? "-"}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                );
              })}
            </div>
          </>
        ) : null}
        <SectionTitle no={4}>앞으로 이어 가면 좋은 학습</SectionTitle>
        <div className="space-y-[2.5mm]">
          {FAREWELL_AREAS.map(({ key, label }) => {
            const text = next[key].trim();
            const weak = weakSubskills(key, latest).slice(0, 3);
            if (!text && weak.length === 0) return null;
            return (
              <div key={key} className="grid grid-cols-[16mm_minmax(0,1fr)] gap-[3mm]">
                <span className="text-[11pt] font-bold">{label}</span>
                <div>
                  {progress[key].material.trim() ? (
                    <p className="text-[8.5pt]" style={{ color: GRAY }}>
                      지금까지: {progress[key].material}
                      {progress[key].level ? ` (${progress[key].level})` : ""}
                    </p>
                  ) : null}
                  {weak.length > 0 ? (
                    <p className="mt-[0.5mm] text-[8.5pt]">
                      <span style={{ color: GRAY }}>보완할 곳: </span>
                      {weak.map((w, i) => (
                        <span key={w.name}>
                          {i > 0 ? ", " : ""}
                          {w.name} <span className="font-bold tabular-nums" style={{ color: RED }}>{w.student}</span>
                          <span className="tabular-nums" style={{ color: GRAY }}>/평균 {w.average}</span>
                        </span>
                      ))}
                    </p>
                  ) : null}
                  {key === "grammar" && latest && latest.grammarMissed.length > 0 ? (
                    <p className="mt-[0.5mm] text-[8.5pt]">
                      <span style={{ color: GRAY }}>NELT에서 틀린 문법: </span>
                      {latest.grammarMissed.join(", ")}
                    </p>
                  ) : null}
                  {text ? (
                    <ul className="mt-[1mm] space-y-[0.5mm] text-[9.5pt]">
                      {text
                        .split(/\n|,\s*(?![^()]*\))/)
                        .map((t) => t.trim())
                        .filter(Boolean)
                        .map((t) => (
                          <li key={t} className="flex gap-[2mm]">
                            <span style={{ color: RED }}>-</span>
                            <span>{t}</span>
                          </li>
                        ))}
                    </ul>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-[6mm] border-t pt-[3.5mm] text-[10pt] leading-[1.8]" style={{ borderColor: INK }}>
          <p>{input.closing.trim() || defaultClosing(studentName)}</p>
          <p className="mt-[3mm] text-right font-bold">{academyName} 드림</p>
        </div>
      </article>
    </div>
  );
}
