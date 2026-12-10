"use client";

/**
 * NELT 성장 리포트 시안 C — 머리 영역(움직임·축하 배경). 2026-12-10 로컬 시안.
 * 숫자 올라가기 · 막대 자라기 · 딱지 튀어나오기 · 꽃가루 · 반짝임.
 * 인쇄와 「동작 줄이기」 설정에서는 처음부터 마지막 모습으로 보인다.
 */

import { useEffect, useRef, useState } from "react";
import { DOMAIN_LABEL } from "@/lib/nelt/compare/build-growth";
import type { NeltGrowthAnalysis } from "@/lib/nelt/compare/types";
import type { NeltDomain } from "@/types/nelt";

const DOMAINS: NeltDomain[] = ["vocabulary", "grammar", "listening", "reading"];
const BAR_COLOR: Record<NeltDomain, string> = {
  vocabulary: "#f7902f",
  grammar: "#4f8be0",
  listening: "#22b07d",
  reading: "#8b5cf6",
};

function shortLevel(level: string | null | undefined) {
  if (!level) return "—";
  return level
    .replace("초등학교 ", "초")
    .replace("중학교 ", "중")
    .replace("고등학교 ", "고")
    .replace("학년", "");
}

/** 「고서준」→「서준이」, 「김지아」→「지아」 */
export function friendlyName(full: string) {
  const name = full.trim();
  const given = name.length === 3 ? name.slice(1) : name;
  const lastCode = given.charCodeAt(given.length - 1) - 0xac00;
  const hasBatchim = lastCode >= 0 && lastCode <= 11171 && lastCode % 28 !== 0;
  return hasBatchim ? `${given}이` : given;
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const m = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(m.matches);
  }, []);
  return reduced;
}

function useCountUp(from: number, to: number, ms: number, delay: number, run: number, off: boolean) {
  const [v, setV] = useState(off ? to : from);
  useEffect(() => {
    if (off) {
      setV(to);
      return;
    }
    setV(from);
    let raf = 0;
    const t0 = performance.now() + delay;
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - t0) / ms));
      const e = 1 - Math.pow(1 - t, 3);
      setV(from + (to - from) * e);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [from, to, ms, delay, run, off]);
  return v;
}

/** 꽃가루: 양쪽 아래에서 쏘아 올려 천천히 떨어진다(한 번). */
function Confetti({ run, off }: { run: number; off: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (off) return;
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = cv.clientWidth;
    const H = cv.clientHeight;
    cv.width = W * dpr;
    cv.height = H * dpr;
    ctx.scale(dpr, dpr);
    const colors = ["#ffb648", "#f2702a", "#2fd39a", "#8b5cf6", "#ffffff", "#ffd27a", "#4f8be0"];
    type P = { x: number; y: number; vx: number; vy: number; r: number; w: number; h: number; c: string; s: number; born: number };
    const ps: P[] = [];
    const burst = (x: number, dir: number, at: number) => {
      for (let i = 0; i < 70; i++) {
        const ang = (-Math.PI / 2) + dir * (0.15 + Math.random() * 0.55);
        const sp = 9 + Math.random() * 9;
        ps.push({
          x, y: H + 10,
          vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
          r: Math.random() * Math.PI, w: 5 + Math.random() * 6, h: 3 + Math.random() * 4,
          c: colors[(Math.random() * colors.length) | 0], s: (Math.random() - 0.5) * 0.35, born: at,
        });
      }
    };
    const t0 = performance.now();
    burst(W * 0.04, 1, t0 + 500);
    burst(W * 0.96, -1, t0 + 500);
    burst(W * 0.5, Math.random() > 0.5 ? 1 : -1, t0 + 1900);
    let raf = 0;
    const step = (now: number) => {
      ctx.clearRect(0, 0, W, H);
      let alive = 0;
      for (const p of ps) {
        if (now < p.born) { alive++; continue; }
        p.vy += 0.32; p.vx *= 0.985; p.vy = Math.min(p.vy, 3.2);
        p.x += p.vx; p.y += p.vy; p.r += p.s;
        if (p.y < H + 20) alive++;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.r);
        ctx.scale(1, Math.cos(p.r * 2));
        ctx.fillStyle = p.c;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
      if (alive > 0 && now - t0 < 9000) raf = requestAnimationFrame(step);
      else ctx.clearRect(0, 0, W, H);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [run, off]);
  if (off) return null;
  return <canvas ref={ref} className="pointer-events-none absolute inset-x-0 -top-44 bottom-0 z-20 h-[calc(100%+11rem)] w-full print:hidden" aria-hidden />;
}

/** 아래로 내리면 스르륵 나타나기 */
export function Reveal({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || !("IntersectionObserver" in window)) { setShown(true); return; }
    const io = new IntersectionObserver(
      (es) => es.forEach((e) => e.isIntersecting && (setShown(true), io.disconnect())),
      { threshold: 0.12 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className={`nelt-reveal ${shown ? "is-in" : ""} ${className}`}>
      {children}
    </div>
  );
}

export const NELT_FX_CSS = `
@keyframes neltGrow { from { transform: scaleY(var(--s0, .1)); } to { transform: scaleY(1); } }
@keyframes neltPop { 0% { transform: scale(0); opacity: 0; } 70% { transform: scale(1.18); opacity: 1; } 100% { transform: scale(1); } }
@keyframes neltFadeUp { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
@keyframes neltShine { 0% { transform: translateX(-120%) skewX(-18deg); } 100% { transform: translateX(260%) skewX(-18deg); } }
@keyframes neltTwinkle { 0%,100% { opacity: .15; transform: scale(.6); } 50% { opacity: .95; transform: scale(1); } }
@keyframes neltDraw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
@keyframes neltGlow { 0%,100% { box-shadow: 0 0 0 rgba(255,182,72,0); } 50% { box-shadow: 0 0 28px rgba(255,182,72,.55); } }
.nelt-fx .grow { transform-origin: bottom; animation: neltGrow 1.3s cubic-bezier(.2,.9,.25,1) both; }
.nelt-fx .pop { animation: neltPop .55s cubic-bezier(.2,.9,.3,1.4) both; }
.nelt-fx .fade-up { animation: neltFadeUp .7s ease-out both; }
.nelt-fx .shine { position: absolute; inset: 0; overflow: hidden; border-radius: inherit; pointer-events: none; }
.nelt-fx .shine::after { content: ""; position: absolute; top: 0; bottom: 0; width: 40%; background: linear-gradient(90deg, transparent, rgba(255,255,255,.55), transparent); animation: neltShine 2.6s ease-in-out 2.2s infinite; }
.nelt-fx .twinkle { animation: neltTwinkle 2.4s ease-in-out infinite; }
.nelt-fx .glow { animation: neltGlow 2.4s ease-in-out 2.4s 2; }
.nelt-draw { stroke-dasharray: 1; animation: neltDraw 1.4s ease-out .2s both; }
.nelt-reveal { opacity: 0; transform: translateY(18px); transition: opacity .7s ease-out, transform .7s ease-out; }
.nelt-reveal.is-in { opacity: 1; transform: none; }
.nelt-reveal .bar-grow { transform: scaleX(0); transform-origin: left; transition: transform 1.1s cubic-bezier(.2,.9,.25,1); }
.nelt-reveal.is-in .bar-grow { transform: scaleX(1); }
@media (prefers-reduced-motion: reduce) {
  .nelt-fx *, .nelt-draw { animation: none !important; }
  .nelt-reveal { opacity: 1; transform: none; transition: none; }
  .nelt-reveal .bar-grow { transform: none; transition: none; }
}
@media print {
  .nelt-fx *, .nelt-draw { animation: none !important; }
  .nelt-fx .shine, .nelt-fx .twinkle { display: none; }
  .nelt-reveal { opacity: 1 !important; transform: none !important; }
  .nelt-reveal .bar-grow { transform: none !important; }
}
`;

const STARS = [
  [6, 18, 3], [14, 64, 2], [23, 30, 2.5], [38, 12, 2], [52, 22, 3], [61, 8, 2],
  [72, 40, 2.5], [83, 14, 2], [91, 52, 3], [96, 26, 2], [45, 48, 2], [30, 58, 2],
];

export function GrowthHeroFx({ analysis }: { analysis: NeltGrowthAnalysis }) {
  const reduced = useReducedMotion();
  const [run, setRun] = useState(0);
  const pts = analysis.trendPoints ?? [];
  const p0 = pts[0];
  const pN = pts[pts.length - 1];
  const v0 = p0?.vocabularySize ?? 0;
  const vN = pN?.vocabularySize ?? 0;
  const pc0 = analysis.start.overallPercentile ?? null;
  const pcN = analysis.end.overallPercentile ?? null;

  const vocab = useCountUp(v0, vN, 1800, 600, run, reduced);
  const pct = useCountUp(pc0 ?? 0, pcN ?? 0, 1800, 900, run, reduced);

  if (!p0 || !pN || pts.length < 2) return null;

  const ratio = v0 > 0 && vN > 0 ? vN / v0 : null;
  const maxOrder = Math.max(
    4,
    ...DOMAINS.flatMap((d) => [p0.domains[d]?.levelOrder ?? 0, pN.domains[d]?.levelOrder ?? 0])
  );
  const BAR_H = 150;
  const hOf = (o: number | null | undefined) => 14 + ((o ?? 0) / (maxOrder + 0.5)) * (BAR_H - 14);
  const lvlUp = p0.overallLevel && pN.overallLevel && p0.overallLevel !== pN.overallLevel;

  const stats: Array<{ key: string; label: string; before: string; after: React.ReactNode; badge: string | null }> = [];
  if (v0 && vN)
    stats.push({
      key: "v",
      label: "어휘량",
      before: `${v0.toLocaleString()}단어`,
      after: <>{Math.round(vocab).toLocaleString()}<small className="ml-0.5 text-[0.55em]">단어</small></>,
      badge: ratio && ratio >= 1.5 ? `×${Number.isInteger(ratio) ? ratio : ratio.toFixed(1)}배` : vN > v0 ? `+${(vN - v0).toLocaleString()}` : null,
    });
  if (p0.overallLevel && pN.overallLevel)
    stats.push({ key: "l", label: "종합 레벨", before: p0.overallLevel, after: pN.overallLevel, badge: lvlUp ? "레벨 UP" : null });
  if (pc0 != null && pcN != null)
    stats.push({
      key: "p",
      label: "같은 학년 안 위치",
      before: `상위 ${pc0}%`,
      after: <><small className="mr-1 text-[0.5em]">상위</small>{Math.round(pct)}%</>,
      badge: pc0 > pcN ? `▲ ${pc0 - pcN}%p` : null,
    });

  return (
    <div key={run} className="nelt-fx relative mt-6">
      <style>{NELT_FX_CSS}</style>
      {/* 반짝이 별 */}
      <div className="pointer-events-none absolute -inset-x-6 -top-28 bottom-0 print:hidden" aria-hidden>
        {STARS.map(([x, y, r], i) => (
          <span
            key={i}
            className="twinkle absolute rounded-full bg-[#ffe3a3]"
            style={{ left: `${x}%`, top: `${y}%`, width: r * 2, height: r * 2, animationDelay: `${(i % 6) * 0.4}s`, boxShadow: "0 0 8px #ffd27a" }}
          />
        ))}
      </div>
      <Confetti run={run} off={reduced} />

      <div className="fade-up relative mb-4 flex items-center gap-2" style={{ animationDelay: ".1s" }}>
        <p className="m-0 bg-gradient-to-r from-[#ffe3a3] via-[#ffb648] to-[#ffe3a3] bg-clip-text text-[16px] font-black leading-snug text-transparent sm:text-[22px]">
          축하합니다! {friendlyName(analysis.studentName)}의 영어가 이만큼 자랐어요
        </p>
        <button
          type="button"
          onClick={() => setRun((r) => r + 1)}
          className="ml-auto shrink-0 rounded-full border border-white/25 bg-white/10 px-2.5 py-1 text-[11px] font-bold text-white/80 hover:bg-white/20 print:hidden"
        >
          ↻ 다시 보기
        </button>
      </div>

      <div className="relative grid grid-cols-3 gap-2 sm:gap-3">
        {stats.map((st, i) => (
          <div
            key={st.key}
            className="fade-up relative overflow-hidden rounded-2xl border border-white/15 bg-white/[0.08] px-3 py-3 backdrop-blur sm:px-5 sm:py-4"
            style={{ animationDelay: `${0.25 + i * 0.15}s` }}
          >
            <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-[11px] font-bold text-white/70 sm:text-[12px]">{st.label}</span>
              {st.badge && (
                <span
                  className="pop glow self-start rounded-full bg-gradient-to-r from-[#ffb648] to-[#f2702a] px-2 py-0.5 text-[11.5px] font-black text-white shadow-[0_4px_14px_rgba(242,112,42,.45)] sm:px-2.5 sm:text-[13px]"
                  style={{ animationDelay: `${2.2 + i * 0.15}s` }}
                >
                  {st.badge}
                </span>
              )}
            </div>
            <div className="mt-1.5 text-[11px] font-semibold text-white/50 line-through decoration-white/30 sm:mt-2 sm:text-[14px]">
              {st.before}
            </div>
            <div className="whitespace-nowrap text-[22px] font-black leading-none tracking-tight text-white tabular-nums sm:text-[36px]">
              {st.after}
            </div>
            <span className="shine" />
          </div>
        ))}
      </div>

      <div
        className="fade-up relative mt-3 rounded-2xl border border-white/15 bg-white/[0.06] px-3 pb-3 pt-4 sm:px-6"
        style={{ animationDelay: ".7s" }}
      >
        <div className="mb-3 flex items-center justify-between">
          <span className="text-[13px] font-extrabold text-white">영역별 학년 수준</span>
          <span className="flex items-center gap-3 text-[11px] text-white/60">
            <span className="inline-flex items-center gap-1">
              <i className="inline-block h-2.5 w-2.5 rounded-sm bg-white/25" /> {p0.label}
            </span>
            <span className="inline-flex items-center gap-1">
              <i className="inline-block h-2.5 w-2.5 rounded-sm bg-[#ffb648]" /> {pN.label}
            </span>
          </span>
        </div>
        <div className="grid grid-cols-4 gap-1 sm:gap-6">
          {DOMAINS.map((d, i) => {
            const a = p0.domains[d];
            const b = pN.domains[d];
            const delta = (b?.levelOrder ?? 0) - (a?.levelOrder ?? 0);
            const up = delta > 0;
            const deltaTxt = Number.isInteger(delta) ? String(delta) : delta.toFixed(1);
            const rangeUp = a?.difficulty && b?.difficulty && a.difficulty !== b.difficulty;
            const h0 = hOf(a?.levelOrder);
            const h1 = hOf(b?.levelOrder);
            return (
              <div key={d} className="flex flex-col items-center">
                <span
                  className={
                    "pop mb-2 whitespace-nowrap rounded-full px-2 py-0.5 text-center leading-tight " +
                    (up ? "bg-[#2fd39a] text-[#07301f]" : "bg-white/15 text-white/85")
                  }
                  style={{ animationDelay: `${1.9 + i * 0.12}s` }}
                >
                  {up ? (
                    <>
                      <b className="text-[13px] font-black sm:text-[14px]">▲ +{deltaTxt}</b>
                      <span className="ml-0.5 text-[10px] font-bold sm:text-[11px]">학년</span>
                    </>
                  ) : (
                    <b className="text-[11px] font-black sm:text-[12px]">{rangeUp ? "범위 UP" : "유지"}</b>
                  )}
                </span>
                <div className="flex items-end gap-1 sm:gap-2" style={{ height: BAR_H + 22 }}>
                  <div className="flex flex-col items-center justify-end">
                    <span className="mb-1 whitespace-nowrap text-[9.5px] font-semibold text-white/50 sm:text-[10px]">
                      {shortLevel(a?.level)}
                    </span>
                    <div className="w-5 rounded-t-md bg-white/20 sm:w-10" style={{ height: h0 }} />
                  </div>
                  <div className="flex flex-col items-center justify-end">
                    <span
                      className="pop mb-1 whitespace-nowrap text-[10.5px] font-black text-white sm:text-[12px]"
                      style={{ animationDelay: `${1.4 + i * 0.12}s` }}
                    >
                      {shortLevel(b?.level)}
                    </span>
                    <div
                      className="grow relative w-5 overflow-hidden rounded-t-md sm:w-10"
                      style={{
                        height: h1,
                        background: `linear-gradient(180deg, #ffd27a, ${BAR_COLOR[d]})`,
                        boxShadow: "0 0 18px rgba(255,190,90,.35)",
                        animationDelay: `${0.9 + i * 0.12}s`,
                        ["--s0" as string]: String(Math.max(0.05, h0 / h1)),
                      }}
                    >
                      <span className="shine" />
                    </div>
                  </div>
                </div>
                <span className="mt-2 border-t border-white/15 pt-1.5 text-[12px] font-extrabold text-white sm:text-[13px]">
                  {DOMAIN_LABEL[d]}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
