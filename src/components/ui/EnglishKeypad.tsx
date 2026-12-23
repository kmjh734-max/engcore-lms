"use client";

import { useEffect, useReducer, useRef, useState } from "react";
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
    document.body.style.paddingBottom = "272px";
    return () => {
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
  }, [shown, target]);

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
    const korean = input.dataset.keypad === "ko";
    const next = korean
      ? key === "back"
        ? removeJamo(cur)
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
    "flex h-11 min-w-0 flex-1 items-center justify-center rounded-md bg-white text-[17px] font-semibold text-slate-900 shadow-[0_1px_0_rgba(15,23,42,0.25)] active:bg-slate-200 data-[down]:bg-slate-300";

  return (
    <div
      ref={keypadRef}
      className="fixed inset-x-0 bottom-0 z-[60] border-t border-slate-300 touch-manipulation select-none bg-slate-200 px-1 pb-[max(8px,env(safe-area-inset-bottom))] pt-2 [-webkit-touch-callout:none] [-webkit-user-select:none]"
      role="group"
      aria-label={target.dataset.keypad === "ko" ? "한글 자판" : "영어 자판"}
      onPointerDown={keep}
      onMouseDown={keep}
    >
      <div className="mx-auto flex max-w-xl flex-col gap-1.5">
        <button
          type="button"
          data-real-click
          className="-mt-1 self-end px-3 py-1.5 text-[13px] font-semibold text-slate-600"
          onClick={() => {
            target.blur();
            setTarget(null);
          }}
        >
          자판 닫기
        </button>
        {(target.dataset.keypad === "ko" ? KO_ROWS : ROWS).map((row, i) => (
          <div key={row} className={`flex gap-1 ${i === 1 ? "px-[5%]" : ""}`}>
            {i === 2 ? (
              <button type="button" aria-label="대문자" className={`${keyCls} flex-[1.4] text-sm ${upper ? "bg-slate-700 text-white" : ""}`} {...tap(() => setUpper((u) => !u))}>
                ⇧
              </button>
            ) : null}
            {row.split("").map((ch) => (
              <button key={ch} type="button" className={keyCls} {...tap(() => press(ch))}>
                {target.dataset.keypad === "ko" ? (upper ? (KO_SHIFT[ch] ?? ch) : ch) : upper ? ch.toUpperCase() : ch}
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
          {(target.dataset.keypad === "ko" ? [",", "~"] : ["'", "-"]).map((ch) => (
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
            className={`${keyCls} flex-[1.8] bg-brand-600 text-sm text-white active:bg-brand-700`}
            onClick={() => press("enter")}
          >
            확인
          </button>
        </div>
      </div>
    </div>
  );
}
