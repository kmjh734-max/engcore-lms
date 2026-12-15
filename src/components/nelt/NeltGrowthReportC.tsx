"use client";

/**
 * NELT 성장 리포트 — 시안 C (2026-12-10, 로컬 시안 전용)
 * 지금 디자인(남색 머리·색 카드)을 살리고, 겹치는 큰 그래프·중복 칸만 고친다.
 */

import { useMemo } from "react";
import { computeDramaticYRange } from "@/components/nelt/NeltTrendCharts";
import { DOMAIN_LABEL } from "@/lib/nelt/compare/build-growth";
import {
  buildDomainSections,
  buildParentOverallSummary,
} from "@/lib/nelt/compare/domain-sections";
import type { NeltGrowthAnalysis } from "@/lib/nelt/compare/types";
import {
  applyAiNarratives,
  type NeltAiNarratives,
} from "@/lib/nelt/generate-report-narratives";
import type { NeltDomain } from "@/types/nelt";
import { GrowthHeroFx, Reveal } from "@/components/nelt/NeltGrowthHeroFx";

const DOMAINS: NeltDomain[] = ["vocabulary", "grammar", "listening", "reading"];
const COLOR: Record<NeltDomain, string> = {
  vocabulary: "#f28c28",
  grammar: "#244a78",
  listening: "#168f62",
  reading: "#7c3aed",
};
const DEEP: Record<NeltDomain, string> = {
  vocabulary: "#d4621a",
  grammar: "#16325a",
  listening: "#0e6b49",
  reading: "#5b21b6",
};
const TINT: Record<NeltDomain, string> = {
  vocabulary: "#fde3c8",
  grammar: "#d3deec",
  listening: "#cdebdf",
  reading: "#e4d8fb",
};

function dots(iso: string | null | undefined) {
  return iso ? iso.replaceAll("-", ".") : "—";
}
function shortLevel(level: string | null | undefined) {
  if (!level) return "—";
  return level
    .replace("초등학교 ", "초")
    .replace("중학교 ", "중")
    .replace("고등학교 ", "고")
    .replace("학년", "");
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="mb-3.5 flex items-center gap-2 text-lg font-bold text-[#172033]">
      <span className="inline-block h-5 w-1.5 rounded-lg bg-[#f28c28]" />
      {children}
    </h3>
  );
}

function MiniLevelChart({
  domain,
  values,
  labels,
  xLabels,
  yMin,
  yMax,
}: {
  domain: NeltDomain;
  values: Array<number | null>;
  labels: string[];
  xLabels: string[];
  yMin: number;
  yMax: number;
}) {
  const w = 260;
  const h = 132;
  const pad = { t: 24, r: 26, b: 22, l: 26 };
  const iw = w - pad.l - pad.r;
  const ih = h - pad.t - pad.b;
  const n = values.length;
  const span = yMax - yMin || 1;
  const pts = values.map((v, i) => {
    const x = pad.l + (n === 1 ? iw / 2 : (i / (n - 1)) * iw);
    const vv = Math.max(yMin, Math.min(yMax, v ?? yMin));
    const y = pad.t + ih - ((vv - yMin) / span) * ih;
    return [x, y] as const;
  });
  const c = COLOR[domain];
  const line = pts.map((p, i) => `${i ? "L" : "M"}${p[0]},${p[1]}`).join(" ");
  const area = `${line} L${pts[pts.length - 1][0]},${pad.t + ih} L${pts[0][0]},${pad.t + ih} Z`;
  const gid = `g-${domain}`;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-auto w-full">
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={c} stopOpacity={0.22} />
          <stop offset="100%" stopColor={c} stopOpacity={0} />
        </linearGradient>
      </defs>
      <line x1={pad.l} x2={w - pad.r} y1={pad.t + ih} y2={pad.t + ih} stroke="#e6eaf1" />
      <path d={area} fill={`url(#${gid})`} />
      <path d={line} pathLength={1} className="nelt-draw" fill="none" stroke={c} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />
      {pts.map((p, i) => {
        const isLast = i === pts.length - 1;
        return (
          <g key={i}>
            <circle cx={p[0]} cy={p[1]} r={isLast ? 5.5 : 4} fill={isLast ? c : "#fff"} stroke={c} strokeWidth={2.2} />
            <text
              x={p[0]}
              y={p[1] - 10}
              textAnchor="middle"
              fontSize={isLast ? 12 : 10.5}
              fontWeight={isLast ? 800 : 600}
              fill={isLast ? c : "#68748a"}
            >
              {labels[i]}
            </text>
            <text x={p[0]} y={h - 5} textAnchor="middle" fontSize={10} fontWeight={700} fill="#98a2b3">
              {xLabels[i]}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function NeltGrowthReportC({
  analysis,
  academyName,
  logoUrl,
}: {
  analysis: NeltGrowthAnalysis;
  academyName?: string;
  logoUrl?: string;
}) {
  const ai: NeltAiNarratives | null = analysis.aiNarratives ?? null;
  const display = useMemo(
    () => (ai ? applyAiNarratives(analysis, ai) : analysis),
    [analysis, ai]
  );
  const summaryHtml = ai?.overallSummary?.trim() || buildParentOverallSummary(analysis);
  const sections = useMemo(
    () =>
      buildDomainSections(analysis, {
        explanations: ai?.domainExplanations,
        plans: ai?.domainPlans,
      }),
    [analysis, ai]
  );

  const attempts = [...analysis.attempts].sort((a, b) => a.attemptNumber - b.attemptNumber);
  const first = attempts[0];
  const last = attempts[attempts.length - 1];
  const points = analysis.trendPoints ?? [];
  const xLabels = points.map((p) => p.label);

  const { yMin, yMax } = computeDramaticYRange(
    points.flatMap((p) =>
      DOMAINS.map((d) => p.domains[d]?.levelOrder).filter(
        (v): v is number => v != null && Number.isFinite(v)
      )
    ),
    { absMin: 0, absMax: 13 }
  );

  // 머리 큰 숫자·막대와 겹치는 카드(어휘량·영역 수준)는 뺀다
  const highlights = analysis.highlights.filter(
    (h) => h.parentVisible && h.key !== "vocab_size" && !/^domain_(vocabulary|grammar|listening|reading)$/.test(h.key)
  );

  return (
    <div id="nelt-print-root" className="nelt-proto">
      <article className="overflow-hidden rounded-[22px] border border-[#dce3ed] bg-white shadow-[0_14px_38px_rgba(21,45,79,0.10)]">
        {/* 머리 */}
        <header
          className="relative overflow-hidden px-4 pb-7 pt-6 text-white sm:px-9"
          style={{
            background:
              "radial-gradient(circle at 87% 16%, rgba(242,140,40,.26), transparent 32%), linear-gradient(135deg, #122844, #244b79)",
          }}
        >
          <div className="flex items-center gap-2.5">
            {logoUrl && (
              <span className="inline-flex h-8 items-center rounded-lg bg-white px-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={logoUrl} alt="" className="h-6 w-auto" />
              </span>
            )}
            <span className="text-sm font-bold opacity-90">{academyName}</span>
            <span className="ml-auto text-[11px] font-bold tracking-[0.12em] opacity-60">
              NELT LEARNING REPORT
            </span>
          </div>
          <div className="mt-6 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
            <div>
              <h2 className="m-0 text-[30px] font-extrabold leading-tight sm:text-[34px]">
                NELT 영어 성장 리포트
              </h2>
              <p className="m-0 mt-1.5 text-sm opacity-75">
                {analysis.attemptCount}번의 결과로 성장한 지점과 다음 학습 방향을 정리했습니다.
              </p>
            </div>
            <div className="min-w-[220px] rounded-[14px] border border-white/20 bg-white/10 px-4 py-3">
              <strong className="block text-xl">{analysis.studentName}</strong>
              <span className="block text-sm opacity-80">
                {dots(first.testDate)} — {dots(last.testDate)}
              </span>
              {analysis.end.studentGradeRaw && (
                <span className="mt-0.5 block text-xs opacity-70">{analysis.end.studentGradeRaw}</span>
              )}
            </div>
          </div>
          <GrowthHeroFx analysis={analysis} />
        </header>

        <div className="space-y-8 px-5 py-7 sm:px-8 sm:py-9">
          {/* 요약 */}
          <section>
            <SectionTitle>전체 성장 요약</SectionTitle>
            <div className="rounded-[17px] border border-[#e6eaf1] bg-gradient-to-br from-[#f8fbff] to-[#fff8f0] px-5 py-4">
              <p
                className="m-0 text-[15px] leading-[1.8] text-[#172033] [&_strong]:text-[#152d4f]"
                dangerouslySetInnerHTML={{ __html: summaryHtml }}
              />
            </div>
          </section>

          {/* 핵심 성장 */}
          {highlights.length > 0 && <section className="break-inside-avoid">
            <SectionTitle>그 밖의 성장</SectionTitle>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {highlights.map((h) => (
                <article
                  key={h.key}
                  className="relative overflow-hidden rounded-[15px] border border-[#dce3ed] bg-white px-4 py-3.5"
                >
                  <div className="absolute -right-6 -top-7 h-[74px] w-[74px] rounded-full bg-[#fff3e5]" />
                  <div className="relative">
                    <div className="text-xs font-extrabold text-[#68748a]">{h.title}</div>
                    <div className="mt-2 text-[13px] font-semibold text-[#98a2b3]">
                      {shortLevel(h.beforeLabel)} <span className="text-[#f28c28]">➜</span>
                    </div>
                    <div className="text-[23px] font-black leading-tight tracking-tight text-[#152d4f]">
                      {shortLevel(h.afterLabel)}
                    </div>
                    {h.deltaLabel && (
                      <span className="mt-2 inline-block rounded-full bg-[#eaf8f2] px-2.5 py-0.5 text-[12px] font-extrabold text-[#168f62]">
                        ▲ {h.deltaLabel}
                      </span>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </section>}

          {/* 영역별 수준 변화: 겹치던 한 장 그래프 → 영역마다 한 장 */}
          <section className="break-inside-avoid">
            <SectionTitle>전체 영역 수준 변화</SectionTitle>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {DOMAINS.map((d) => {
                const vals = points.map((p) => p.domains[d]?.levelOrder ?? null);
                const labs = points.map((p) => shortLevel(p.domains[d]?.level));
                const sec = sections.find((s) => s.domain === d);
                return (
                  <div key={d} className="rounded-2xl border border-[#dce3ed] px-3.5 pb-2 pt-3">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-[#172033]">
                        <i className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: COLOR[d] }} />
                        {DOMAIN_LABEL[d]}
                      </span>
                      {sec && (
                        <span
                          className="rounded-full px-2 py-0.5 text-[10.5px] font-extrabold"
                          style={{ background: TINT[d], color: COLOR[d] === "#f28c28" ? "#b86a12" : COLOR[d] }}
                        >
                          {sec.badge}
                        </span>
                      )}
                    </div>
                    <MiniLevelChart
                      domain={d}
                      values={vals}
                      labels={labs}
                      xLabels={xLabels}
                      yMin={yMin}
                      yMax={yMax}
                    />
                  </div>
                );
              })}
            </div>
            <p className="mb-0 mt-2 text-[11px] text-[#98a2b3]">
              네 영역 모두 같은 학년 수준 기준으로 그렸습니다.
            </p>

            {(analysis.attemptSteps?.length ?? 0) > 0 && (
              <div className="mt-4 grid gap-3 md:grid-cols-3">
                {(analysis.attemptSteps ?? []).map((step) => (
                  <div
                    key={`${step.fromAttempt}-${step.toAttempt}`}
                    className="rounded-2xl border border-[#dce3ed] bg-[#f8fbff] px-4 py-3"
                  >
                    <p className="m-0 text-sm font-extrabold text-[#152d4f]">
                      {step.fromAttempt}차 → {step.toAttempt}차
                    </p>
                    <ul className="m-0 mt-2 list-none space-y-1 p-0">
                      {step.domainLines.map((l) => {
                        const up = l.status === "major_growth" || l.status === "growth";
                        return (
                          <li key={l.domain} className="flex items-center gap-2 text-[13px]">
                            <i className="inline-block h-2 w-2 rounded-full" style={{ background: COLOR[l.domain as NeltDomain] }} />
                            <span className="w-8 font-bold text-[#172033]">{l.label}</span>
                            <span className={up ? "font-bold text-[#168f62]" : "text-[#68748a]"}>
                              {l.status === "major_growth" ? "크게 성장" : up ? "성장" : l.status === "focus_needed" ? "다지는 중" : "유지"}
                            </span>
                          </li>
                        );
                      })}
                      {step.vocabDelta != null && step.vocabDelta > 0 && (
                        <li className="pt-1 text-[12px] font-bold text-[#b86a12]">
                          어휘량 +{step.vocabDelta.toLocaleString()}단어
                        </li>
                      )}
                    </ul>
                  </div>
                ))}
                {analysis.attemptCount >= 3 && (
                  <div className="rounded-2xl border border-[#f3dcc0] bg-[#fff8ef] px-4 py-3">
                    <p className="m-0 text-sm font-extrabold text-[#152d4f]">
                      1차 → {analysis.attemptCount}차 누적
                    </p>
                    <ul className="m-0 mt-2 list-none space-y-1 p-0">
                      {DOMAINS.map((d) => (
                        <li key={d} className="flex items-center gap-2 text-[13px]">
                          <i className="inline-block h-2 w-2 rounded-full" style={{ background: COLOR[d] }} />
                          <span className="w-8 font-bold text-[#172033]">{DOMAIN_LABEL[d]}</span>
                          <span className="text-[#98a2b3]">{shortLevel(points[0]?.domains[d]?.level)}</span>
                          <span className="text-[#f28c28]">➜</span>
                          <span className="font-extrabold text-[#152d4f]">
                            {shortLevel(points[points.length - 1]?.domains[d]?.level)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* 영역별 */}
          <div className="pt-2">
            <SectionTitle>영역별 자세히 보기</SectionTitle>
          </div>
          {sections.map((section) => {
            const d = section.domain as NeltDomain;
            const c = COLOR[d];
            const deep = DEEP[d];
            const firstD = first.domains.find((x) => x.domain === d);
            const lastD = last.domains.find((x) => x.domain === d);
            const p0 = points[0]?.domains[d];
            const pN = points[points.length - 1]?.domains[d];
            const delta = (pN?.levelOrder ?? 0) - (p0?.levelOrder ?? 0);
            const rangeUp = p0?.difficulty && pN?.difficulty && p0.difficulty !== pN.difficulty;
            const skills = (lastD?.subskills ?? []).map((s) => ({
              name: s.name,
              before: firstD?.subskills.find((f) => f.name === s.name)?.studentAccuracy ?? null,
              after: s.studentAccuracy ?? 0,
              avg: s.levelAverageAccuracy,
            }));
            const pc0 = firstD?.percentile ?? null;
            const pcN = lastD?.percentile ?? null;
            return (
              <Reveal key={d}>
                <section className="break-inside-avoid overflow-hidden rounded-[22px] border border-[#dce3ed] bg-white shadow-[0_10px_30px_rgba(21,45,79,0.08)]">
                  {/* 색 띠 머리 */}
                  <header
                    className="relative overflow-hidden px-5 pb-5 pt-5 text-white sm:px-7"
                    style={{
                      background: `radial-gradient(circle at 92% 0%, rgba(255,255,255,.28), transparent 38%), linear-gradient(120deg, ${deep}, ${c})`,
                    }}
                  >
                    <span
                      className="pointer-events-none absolute -right-2 -top-6 select-none text-[120px] font-black leading-none text-white/10"
                      aria-hidden
                    >
                      {section.icon}
                    </span>
                    <div className="relative flex flex-wrap items-end justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-lg font-black shadow-md" style={{ color: deep }}>
                          {section.icon}
                        </div>
                        <div>
                          <h3 className="m-0 text-[24px] font-black leading-tight">{section.label}</h3>
                          <p className="m-0 text-[12px] font-semibold text-white/75">{section.subtitle}</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="flex items-center justify-end gap-2">
                          <span className="text-[14px] font-bold text-white/60 line-through decoration-white/40">
                            {shortLevel(p0?.level)}
                          </span>
                          <span className="text-[18px] text-white/80">➜</span>
                          <span className="text-[28px] font-black leading-none sm:text-[32px]">{shortLevel(pN?.level)}</span>
                        </div>
                        <div className="mt-2 flex flex-wrap justify-end gap-1.5">
                          {delta > 0 ? (
                            <span className="rounded-full bg-white px-3 py-1 text-[13px] font-black shadow" style={{ color: deep }}>
                              ▲ +{Number.isInteger(delta) ? delta : delta.toFixed(1)}학년 수준
                            </span>
                          ) : (
                            <span className="rounded-full bg-white/20 px-3 py-1 text-[12px] font-extrabold">
                              {rangeUp ? `더 어려운 범위 도전 (${p0?.difficulty}→${pN?.difficulty})` : section.badge}
                            </span>
                          )}
                          {pc0 != null && pcN != null && pc0 > pcN && (
                            <span className="rounded-full bg-white/20 px-3 py-1 text-[12px] font-extrabold">
                              학년 안 상위 {pc0}% → {pcN}%
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    {/* 회차 길 */}
                    <div className="relative mt-5 flex items-center gap-y-2">
                      {section.stages.map((stage, i) => {
                        const isLast = i === section.stages.length - 1;
                        return (
                          <div key={stage.attempt} className="flex flex-1 items-center last:flex-none">
                            <div
                              className={
                                "shrink-0 rounded-full px-2 py-1 text-center text-[11px] font-bold whitespace-nowrap sm:px-3 sm:text-[12px] " +
                                (isLast ? "bg-white shadow" : "bg-white/15 text-white/85")
                              }
                              style={isLast ? { color: deep } : undefined}
                            >
                              <span className="mr-0.5 text-[9px] opacity-70 sm:mr-1 sm:text-[10px]">{stage.attempt}차</span>
                              {shortLevel(stage.level)}
                            </div>
                            {!isLast && <div className="mx-0.5 h-[2px] min-w-[4px] flex-1 rounded bg-white/35 sm:mx-1.5" />}
                          </div>
                        );
                      })}
                    </div>
                  </header>

                  <div className="grid gap-5 px-4 py-5 sm:px-6 lg:grid-cols-[1.1fr_1fr]">
                    {/* 세부 역량: 큰 숫자 + 자라는 막대 */}
                    <div>
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <h4 className="m-0 text-[15px] font-extrabold text-[#172033]">세부 역량 정답률</h4>
                        <span className="flex items-center gap-2.5 text-[10.5px] text-[#68748a]">
                          <span className="inline-flex items-center gap-1">
                            <i className="inline-block h-2 w-3 rounded-sm" style={{ background: TINT[d] }} />
                            {first.attemptNumber}차
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <i className="inline-block h-2 w-3 rounded-sm" style={{ background: c }} />
                            {last.attemptNumber}차
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <i className="inline-block h-3 w-[2px] bg-[#172033]" />
                            같은 수준 평균
                          </span>
                        </span>
                      </div>
                      <div className="space-y-3">
                        {skills.map((s, i) => {
                          const gain = s.before != null ? s.after - s.before : null;
                          return (
                            <div key={s.name} className="rounded-xl border border-[#eef1f5] bg-[#fbfcfe] px-3 py-2.5">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[13px] font-bold text-[#172033]">{s.name}</span>
                                <span className="flex items-baseline gap-1.5 tabular-nums">
                                  {gain != null && gain > 0 && (
                                    <span className="rounded-full bg-[#eaf8f2] px-1.5 py-0.5 text-[11px] font-black text-[#168f62]">
                                      +{gain}%p
                                    </span>
                                  )}
                                  {s.before != null && <span className="text-[12px] text-[#98a2b3]">{s.before}% ➜</span>}
                                  <strong className="text-[20px] font-black leading-none" style={{ color: deep }}>
                                    {s.after}%
                                  </strong>
                                </span>
                              </div>
                              <div className="relative mt-2 h-3.5 overflow-hidden rounded-full bg-[#e9edf3]">
                                {s.before != null && (
                                  <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.max(s.before, 2)}%`, background: TINT[d] }} />
                                )}
                                <div
                                  className="bar-grow absolute left-0 top-[3px] h-2 rounded-full"
                                  style={{
                                    width: `${Math.max(s.after, 2)}%`,
                                    background: `linear-gradient(90deg, ${c}, ${deep})`,
                                    transitionDelay: `${0.2 + i * 0.12}s`,
                                  }}
                                />
                              </div>
                              {s.avg != null && (
                                <div className="relative h-0">
                                  <div className="absolute -top-[17px] h-[18px] w-[2px] rounded bg-[#172033]" style={{ left: `calc(${s.avg}% - 1px)` }} />
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                      {section.keyPoints.length > 0 && (
                        <div className="mt-3 grid grid-cols-2 gap-2">
                          {section.keyPoints.slice(0, 2).map((kp) => (
                            <div key={kp.label} className="rounded-xl px-3 py-2" style={{ background: TINT[d] + "80" }}>
                              <small className="block text-[11px] font-bold text-[#5b6678]">{kp.label}</small>
                              <strong className="block text-[13px] font-extrabold" style={{ color: deep }}>{kp.value}</strong>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="space-y-3">
                      <div className="rounded-2xl border border-[#cbeadc] bg-gradient-to-br from-[#eaf8f2] to-white px-4 py-3.5">
                        <p className="m-0 flex items-center gap-1.5 text-[13px] font-black text-[#168f62]">
                          이렇게 성장했어요
                        </p>
                        <p className="m-0 mt-1.5 text-[14px] leading-relaxed text-[#172033]">{section.explanation}</p>
                      </div>
                      <div className="rounded-2xl border border-[#f3dcc0] bg-gradient-to-br from-[#fff8ef] to-white px-4 py-3.5">
                        <p className="m-0 flex items-center gap-1.5 text-[13px] font-black text-[#b86a12]">
                          다음 수업에서는
                        </p>
                        <p className="m-0 mt-1.5 text-[14px] leading-relaxed text-[#172033]">{section.plan}</p>
                      </div>
                    </div>
                  </div>

                  {d === "grammar" &&
                    ((analysis.newlyCorrectGrammar?.length ?? 0) > 0 || (analysis.focusGrammar?.length ?? 0) > 0) && (
                      <div className="grid gap-4 border-t border-[#edf0f5] bg-[#fbfcfe] px-4 py-4 sm:px-6 md:grid-cols-2">
                        <div>
                          <p className="m-0 mb-2 flex items-center gap-2 text-[13px] font-black text-[#168f62]">
                            <span className="rounded-full bg-[#168f62] px-2 py-0.5 text-[12px] text-white">{analysis.newlyCorrectGrammar.length}개</span>
                            새로 맞힌 문법
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {analysis.newlyCorrectGrammar.slice(0, 10).map((g, i) => (
                              <span key={i} title={g.detail} className="rounded-full border border-[#cbeadc] bg-white px-2.5 py-1 text-[12px] font-bold text-[#11694a]">
                                ✓ {g.category}
                              </span>
                            ))}
                          </div>
                        </div>
                        <div>
                          <p className="m-0 mb-2 text-[13px] font-black text-[#b86a12]">수업에서 다시 다질 문법</p>
                          <div className="flex flex-wrap gap-1.5">
                            {[...new Set(analysis.focusGrammar.map((g) => g.category).filter(Boolean))].slice(0, 8).map((cat) => (
                              <span key={cat} className="rounded-full border border-[#f3dcc0] bg-white px-2.5 py-1 text-[12px] font-bold text-[#9a5a10]">
                                {cat}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                </section>
              </Reveal>
            );
          })}

          {/* 종합 */}
          <div className="grid gap-3.5 break-inside-avoid md:grid-cols-2">
            <section className="rounded-2xl border border-[#cbeadc] bg-[#eaf8f2] p-4">
              <h4 className="m-0 mb-2 font-bold text-[#152d4f]">종합 성장 평가</h4>
              <p className="m-0 text-sm leading-relaxed text-[#172033]">
                {[display.strengthsNarrative, display.stableNarrative].filter((t) => t?.trim()).join(" ")}
              </p>
            </section>
            <section className="rounded-2xl border border-[#f3dcc0] bg-[#fff8ef] p-4">
              <h4 className="m-0 mb-2 font-bold text-[#152d4f]">향후 지도 계획</h4>
              <p className="m-0 text-sm leading-relaxed text-[#172033]">{display.nextGoalsNarrative}</p>
            </section>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#edf0f5] pt-4">
            <span className="text-[11px] text-[#98a2b3]">
              {academyName ? `${academyName} · ` : ""}NELT 영어 성장 리포트
            </span>
            <span className="flex flex-wrap gap-2 print:hidden">
              {attempts.map((a) =>
                a.sourceUrl ? (
                  <a
                    key={a.id}
                    href={a.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-[10px] bg-[#edf4ff] px-3 py-1.5 text-xs font-bold text-[#244a78] no-underline"
                  >
                    {a.attemptNumber}차 원본 열기
                  </a>
                ) : null
              )}
            </span>
          </div>
        </div>
      </article>
    </div>
  );
}
