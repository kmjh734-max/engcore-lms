"use client";

import { useEffect, useReducer, useRef, useState, type CSSProperties } from "react";
import { addStroke, CJI_CONSONANTS } from "@/lib/chunjiin";
import { addJamo, removeJamo } from "@/lib/hangul-compose";

/**
 * 휴대폰·태블릿에서 영어 답 칸에 띄우는 자체 영어 자판.
 *
 * 휴대폰 키보드는 추천 단어(자동완성)를 끄라는 표시를 무시해서, 몇 글자만 치고 추천 단어를 누르면
 * 답을 알 수 있었다(선생님 지적 2026-09-18). 답 칸에 inputMode="none"을 걸어 폰 키보드를 열지 않고,
 * 이 자판으로 한 글자씩 넣는다. 추천 단어 줄이 없다. 컴퓨터(마우스·키보드)에서는 뜨지 않는다.
 *
 * 쓰는 법: 답 칸에 {...englishKeypadProps}를 걸고, 학생 화면 어디든 <EnglishKeypad />를 한 번 둔다.
 */
export const englishKeypadProps = {
  inputMode: "none" as const,
  "data-keypad": "en",
};

/** 한글 뜻 칸: 두벌식 자판(글자 조합 포함) */
export const koreanKeypadProps = {
  inputMode: "none" as const,
  "data-keypad": "ko",
};

const ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];
const KO_ROWS = ["ㅂㅈㄷㄱㅅㅛㅕㅑㅐㅔ", "ㅁㄴㅇㄹㅎㅗㅓㅏㅣ", "ㅋㅌㅊㅍㅠㅜㅡ"];
const KO_SHIFT: Record<string, string> = { "ㅂ": "ㅃ", "ㅈ": "ㅉ", "ㄷ": "ㄸ", "ㄱ": "ㄲ", "ㅅ": "ㅆ", "ㅐ": "ㅒ", "ㅔ": "ㅖ" };

/** 천지인: 같은 자음 단추를 이 시간 안에 다시 누르면 다음 소리로 바뀐다 */
const CJI_AGAIN_MS = 900;

const CJI_ROWS = [
  ["ㅣ", "ㆍ", "ㅡ", "back"],
  ["ㄱㅋ", "ㄴㄹ", "ㄷㅌ", "next"],
  ["ㅂㅍ", "ㅅㅎ", "ㅈㅊ", " "],
  [",", "ㅇㅁ", "~", "enter"],
];
/** 단추 글자, 읽어 주는 이름 */
const CJI_LABELS: Record<string, [string, string]> = {
  back: ["⌫", "지우기"],
  next: ["→", "다음 글자"],
  " ": ["띄어쓰기", "띄어쓰기"],
};

/** 학생이 고른 자판 모양 — 이 기기에만 기억한다(선생님 2026-12-24) */
type KeypadPrefs = { ko: "dubeol" | "cheonjiin"; size: "s" | "m" | "l" | "xl" };
const DEFAULT_PREFS: KeypadPrefs = { ko: "dubeol", size: "m" };
const PREFS_KEY = "engcore-keypad-prefs";
const SIZES: Record<KeypadPrefs["size"], { height: number; font: number; width: number }> = {
  s: { height: 36, font: 15, width: 480 },
  m: { height: 44, font: 17, width: 576 },
  l: { height: 52, font: 20, width: 760 },
  xl: { height: 60, font: 24, width: 960 },
};
const PREF_GROUPS: { key: keyof KeypadPrefs; label: string; options: [string, string][] }[] = [
  { key: "size", label: "크기", options: [["s", "작게"], ["m", "보통"], ["l", "크게"], ["xl", "아주 크게"]] },
  { key: "ko", label: "한글 자판", options: [["dubeol", "두벌식"], ["cheonjiin", "천지인"]] },
];

function readPrefs(): KeypadPrefs {
  if (typeof window === "undefined") return DEFAULT_PREFS;
  try {
    const saved = JSON.parse(window.localStorage.getItem(PREFS_KEY) ?? "{}") as Record<string, string>;
    const next: Record<string, string> = { ...DEFAULT_PREFS };
    for (const g of PREF_GROUPS) if (g.options.some(([v]) => v === saved?.[g.key])) next[g.key] = saved[g.key]!;
    return next as KeypadPrefs;
  } catch {
    return DEFAULT_PREFS;
  }
}

function isKeypadInput(el: Element | null): el is HTMLInputElement {
  return (
    el instanceof HTMLInputElement &&
    (el.dataset.keypad === "en" || el.dataset.keypad === "ko") &&
    !el.disabled &&
    !el.readOnly
  );
}

/** React가 알아듣게 값을 바꾸고 input 이벤트를 보낸다 */
function setNativeValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

export function EnglishKeypad() {
  const [target, setTarget] = useState<HTMLInputElement | null>(null);
  const [touch, setTouch] = useState(false);
  const [upper, setUpper] = useState(false);
  const keypadRef = useRef<HTMLDivElement>(null);
  const [prefs, setPrefs] = useState<KeypadPrefs>(readPrefs);
  const [settings, setSettings] = useState(false);
  /** 천지인에서 방금 누른 자음 단추 — 이어 누르면 base 에 다음 소리를 다시 붙인다 */
  const lastTap = useRef<{ key: string; step: number; at: number; base: string; made: string } | null>(null);
  const [, rerender] = useReducer((n: number) => n + 1, 0);

  useEffect(() => {
    const mq = window.matchMedia("(pointer: coarse)");
    const update = () => setTouch(mq.matches);
    update();
    mq.addEventListener("change", update);
    const onFocusIn = (e: FocusEvent) => {
      const el = e.target as Element | null;
      if (isKeypadInput(el)) setTarget(el);
    };
    const onFocusOut = (e: FocusEvent) => {
      const next = e.relatedTarget as Node | null;
      if (next && keypadRef.current?.contains(next)) return;
      // 다른 답 칸으로 옮겨 가는 중이면 focusin이 곧 다시 잡는다
      setTimeout(() => {
        if (!isKeypadInput(document.activeElement)) setTarget(null);
      }, 0);
    };
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    return () => {
      mq.removeEventListener("change", update);
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
    };
  }, []);

  // 같은 칸이 영어 ↔ 한글 문항으로 바뀌면 자판도 바꾼다
  useEffect(() => {
    if (!target) return;
    const mo = new MutationObserver(() => rerender());
    mo.observe(target, { attributes: true, attributeFilter: ["data-keypad", "disabled"] });
    return () => mo.disconnect();
  }, [target]);

  // 채점 중이라 잠겼거나 화면에서 사라진 칸에는 자판을 띄워 두지 않는다
  const shown = touch && target !== null && target.isConnected && !target.disabled;
  // 자판이 떠 있는 동안에는 화면 아래(정답 확인 버튼 등)가 가려지지 않게 여백을 준다
  useEffect(() => {
    if (!shown) return;
    const prev = document.body.style.paddingBottom;
    const el = keypadRef.current;
    const fit = () => {
      document.body.style.paddingBottom = `${(el?.offsetHeight ?? 264) + 8}px`;
    };
    fit();
    // 크기를 바꾸거나 설정을 열면 자판 높이가 달라진다
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(fit);
    if (el) ro?.observe(el);
    return () => {
      ro?.disconnect();
      document.body.style.paddingBottom = prev;
    };
  }, [shown]);

  // 답 칸이 자판이나 위쪽 줄에 가려질 때만 움직인다(칸을 옮길 때마다 화면이 출렁이지 않게)
  useEffect(() => {
    if (!shown || !target) return;
    const top = 72;
    const bottom = window.innerHeight - (keypadRef.current?.offsetHeight ?? 272) - 12;
    const rect = target.getBoundingClientRect();
    if (rect.top >= top && rect.bottom <= bottom) return;
    window.scrollBy({ top: (rect.top + rect.bottom) / 2 - (top + bottom) / 2, behavior: "smooth" });
  }, [shown, target, prefs.size]);

  // 사파리: 빠르게 두 번 누르면 화면이 확대되고, 두 손가락이 겹치면 click이 오지 않아 글자가 빠진다.
  // 글자 단추는 닿는 순간(pointerdown) 넣고 touchstart의 기본 동작을 막는다.
  // (React의 onTouchStart는 passive라 막을 수 없어 직접 건다. 「확인」은 소리 재생에 진짜 click이 필요해 뺀다)
  useEffect(() => {
    const el = keypadRef.current;
    if (!shown || !el) return;
    const stop = (e: TouchEvent) => {
      if ((e.target as Element | null)?.closest("[data-real-click]")) return;
      if (e.cancelable) e.preventDefault();
    };
    el.addEventListener("touchstart", stop, { passive: false });
    return () => el.removeEventListener("touchstart", stop);
  }, [shown]);

  // 사파리는 빈 곳을 눌러도, 답 칸이 화면에서 사라져도 focusout을 안 보낼 때가 있어 자판이 남는다. 직접 닫는다.
  useEffect(() => {
    if (!shown || !target) return;
    const mo = new MutationObserver(() => {
      if (!target.isConnected) setTarget(null);
    });
    mo.observe(document.body, { childList: true, subtree: true });
    // 화면을 밀 때는 pointercancel이 오므로 닫히지 않는다. 듣기 재생 같은 단추를 눌러도 그대로 둔다
    const onUp = (e: PointerEvent) => {
      const el = e.target as Element | null;
      if (!el || keypadRef.current?.contains(el)) return;
      if (el.closest("button, a, input, textarea, select, label, [role=slider]")) return;
      target.blur();
      setTarget(null);
    };
    document.addEventListener("pointerup", onUp);
    return () => {
      mo.disconnect();
      document.removeEventListener("pointerup", onUp);
    };
  }, [shown, target]);

  // 초점이 남은 채 자판만 닫힌 칸을 다시 누르면(focusin이 안 온다) 자판을 다시 연다
  useEffect(() => {
    const reopen = (e: MouseEvent) => {
      const el = e.target as Element | null;
      if (isKeypadInput(el) && el === document.activeElement) setTarget(el);
    };
    document.addEventListener("click", reopen);
    return () => document.removeEventListener("click", reopen);
  }, []);

  if (!shown || !target) return null;

  const korean = target.dataset.keypad === "ko";
  const cheonjiin = korean && prefs.ko === "cheonjiin";
  const size = SIZES[prefs.size];
  const letterRows = korean ? KO_ROWS : ROWS;

  const pick = (key: keyof KeypadPrefs, value: string) => {
    const next = { ...prefs, [key]: value } as KeypadPrefs;
    setPrefs(next);
    setUpper(false);
    lastTap.current = null;
    try {
      window.localStorage.setItem(PREFS_KEY, JSON.stringify(next));
    } catch {
      /* 저장이 막힌 브라우저면 이번 화면에서만 쓴다 */
    }
  };

  const press = (key: string) => {
    const input = target;
    if (!input.isConnected || input.disabled) {
      setTarget(null);
      return;
    }
    if (key === "enter") {
      input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
      return;
    }
    const cur = input.value;
    const tapped = lastTap.current;
    lastTap.current = null;
    if (key === "next") return;
    const sounds = korean ? CJI_CONSONANTS[key] : undefined;
    let made = "";
    if (sounds) {
      const now = Date.now();
      const again = tapped?.key === key && tapped.made === cur && now - tapped.at < CJI_AGAIN_MS;
      const base = again ? tapped.base : cur;
      const step = again ? (tapped.step + 1) % sounds.length : 0;
      made = addJamo(base, sounds[step]!);
      lastTap.current = { key, step, at: now, base, made };
    }
    const next = sounds
      ? made
      : korean
      ? key === "back"
        ? removeJamo(cur)
        : cheonjiin && "ㅣㆍㅡ".includes(key)
          ? addStroke(cur, key)
        : key.length === 1 && /[ㄱ-ㅣ]/.test(key)
          ? addJamo(cur, upper ? (KO_SHIFT[key] ?? key) : key)
          : cur + key
      : key === "back"
        ? cur.slice(0, -1)
        : cur + (upper ? key.toUpperCase() : key);
    setNativeValue(input, next);
    if (upper && key.length === 1) setUpper(false);
    if (document.activeElement !== input) input.focus({ preventScroll: true });
  };

  const release = (e: React.PointerEvent<HTMLButtonElement>) => {
    delete e.currentTarget.dataset.down;
  };
  /** 닿는 순간 넣는 단추. click은 화면 읽기 도구 등 pointerdown 없이 누른 때만 받는다 */
  const tap = (act: () => void) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      if (e.button !== 0) return;
      e.currentTarget.dataset.down = "1";
      act();
    },
    onPointerUp: release,
    onPointerCancel: release,
    onClick: (e: React.MouseEvent<HTMLButtonElement>) => {
      if (e.detail === 0) act();
    },
  });

  // 누를 때 답 칸에서 초점이 빠지지 않게 한다
  const keep = (e: React.PointerEvent | React.MouseEvent) => e.preventDefault();

  const keyCls =
    "flex h-[var(--kh)] min-w-0 flex-1 items-center justify-center rounded-md bg-white text-[length:var(--kf)] font-semibold text-slate-900 shadow-[0_1px_0_rgba(15,23,42,0.25)] active:bg-slate-200 data-[down]:bg-slate-300";

  return (
    <div
      ref={keypadRef}
      className="fixed inset-x-0 bottom-0 z-[60] border-t border-slate-300 touch-manipulation select-none bg-slate-200 px-1 pb-[max(8px,env(safe-area-inset-bottom))] pt-2 [-webkit-touch-callout:none] [-webkit-user-select:none]"
      role="group"
      aria-label={target.dataset.keypad === "ko" ? "한글 자판" : "영어 자판"}
      onPointerDown={keep}
      onMouseDown={keep}
    >
      <div
        className="mx-auto flex flex-col gap-1.5"
        style={{ maxWidth: size.width, "--kh": `${size.height}px`, "--kf": `${size.font}px` } as CSSProperties}
      >
        <div className="-mt-1 flex justify-between">
          <button
            type="button"
            data-real-click
            aria-expanded={settings}
            className="px-3 py-1.5 text-[13px] font-semibold text-slate-600"
            onClick={() => setSettings((v) => !v)}
          >
            {settings ? "설정 마치기" : "자판 설정"}
          </button>
          <button
            type="button"
            data-real-click
            className="px-3 py-1.5 text-[13px] font-semibold text-slate-600"
            onClick={() => {
              setSettings(false);
              target.blur();
              setTarget(null);
            }}
          >
            자판 닫기
          </button>
        </div>
        {settings ? (
          <div className="mb-1 flex flex-col gap-2 rounded-md bg-white p-3">
            {PREF_GROUPS.map((g) => (
              <div key={g.key} className="flex items-center gap-2">
                <span className="w-16 shrink-0 text-[13px] font-semibold text-slate-600">{g.label}</span>
                <div className="flex min-w-0 flex-1 gap-1">
                  {g.options.map(([value, label]) => {
                    const on = prefs[g.key] === value;
                    return (
                      <button
                        key={value}
                        type="button"
                        data-real-click
                        aria-pressed={on}
                        className={`h-10 min-w-0 flex-1 rounded-md border text-[13px] font-semibold ${on ? "border-slate-800 bg-slate-800 text-white" : "border-slate-300 text-slate-700"}`}
                        onClick={() => pick(g.key, value)}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        ) : null}
        {cheonjiin ? (
          CJI_ROWS.map((row) => (
            <div key={row[0]} className="flex gap-1">
              {row.map((k) =>
                k === "enter" ? (
                  <button key={k} type="button" data-real-click className={`${keyCls} !bg-brand-600 text-sm !text-white active:!bg-brand-700`} onClick={() => press("enter")}>
                    확인
                  </button>
                ) : (
                  <button key={k} type="button" aria-label={CJI_LABELS[k]?.[1]} className={`${keyCls} ${k === " " ? "text-sm" : ""}`} {...tap(() => press(k))}>
                    {CJI_LABELS[k]?.[0] ?? k}
                  </button>
                ),
              )}
            </div>
          ))
        ) : (
          <>
        {letterRows.map((row, i) => (
          <div key={row} className={`flex gap-1 ${i === 1 ? "px-[5%]" : ""}`}>
            {i === 2 ? (
              <button type="button" aria-label="대문자" className={`${keyCls} flex-[1.4] text-sm ${upper ? "!bg-slate-700 !text-white" : ""}`} {...tap(() => setUpper((u) => !u))}>
                ⇧
              </button>
            ) : null}
            {row.split("").map((ch) => (
              <button key={ch} type="button" className={keyCls} {...tap(() => press(ch))}>
                {korean ? (upper ? (KO_SHIFT[ch] ?? ch) : ch) : upper ? ch.toUpperCase() : ch}
              </button>
            ))}
            {i === 2 ? (
              <button type="button" aria-label="지우기" className={`${keyCls} flex-[1.4] text-sm`} {...tap(() => press("back"))}>
                ⌫
              </button>
            ) : null}
          </div>
        ))}
        <div className="flex gap-1">
          {(korean ? [",", "~"] : ["'", "-"]).map((ch) => (
            <button key={ch} type="button" className={`${keyCls} flex-[0.8]`} {...tap(() => press(ch))}>
              {ch}
            </button>
          ))}
          <button type="button" className={`${keyCls} flex-[4] text-sm text-slate-500`} {...tap(() => press(" "))}>
            띄어쓰기
          </button>
          <button
            type="button"
            data-real-click
            className={`${keyCls} flex-[1.8] !bg-brand-600 text-sm !text-white active:!bg-brand-700`}
            onClick={() => press("enter")}
          >
            확인
          </button>
        </div>
          </>
        )}
      </div>
    </div>
  );
}
