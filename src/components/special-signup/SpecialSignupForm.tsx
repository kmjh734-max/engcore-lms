"use client";

import { useState, type ReactNode } from "react";
import { JEONGSU_CONTACT } from "@/lib/vocab-diagnostic/types";
import {
  GUIDE_PATH,
  checkSignup,
  feeTotal,
  fieldsFor,
  GRADES,
  hasTimeClash,
  KEEP_UNTIL,
  mockBook,
  openTo,
  PAYMENT,
  pickedDetail,
  programName,
  RAMEN_ADDRESS,
  ramenToAcademy,
  PROGRAMS,
  SEASON_TITLE,
  SIGNUP_PATH,
  WORDS_PATH,
  type Choice,
  type PickedProgram,
  type ProgramKey,
} from "@/lib/special-signup/types";
import { bookAdvice, WORD_BOOKS, wordBook } from "@/lib/special-signup/word-plan";

const input = "h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-base focus:border-red-700 focus:outline-none focus:ring-2 focus:ring-red-100";

function Pills({ name, label, choices, value, onPick }: { name: string; label: string; choices: Choice[]; value: string; onPick: (v: string) => void }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-semibold text-slate-800">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {choices.map((c) => (
          <label key={c.value} className={`flex min-h-11 cursor-pointer items-center rounded-lg border px-3.5 text-sm font-semibold focus-within:ring-2 focus-within:ring-red-200 ${value === c.value ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 bg-white text-slate-800"}`}>
            <input type="radio" name={name} className="sr-only" checked={value === c.value} onChange={() => onPick(c.value)} />
            {c.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** 계좌로 낼 특강이 있을 때만 보인다 */
function Payment({ total, name }: { total: number; name: string }) {
  const [copied, setCopied] = useState(false);
  if (!total) return null;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(PAYMENT.account);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  return (
    <section className="mt-9">
      <h2 className="mb-2 text-base font-bold">참가비 입금 안내</h2>
      <div className="border-y border-slate-300 py-3">
        <p className="flex justify-between text-base"><span>입금할 금액</span><b className="tabular-nums">{total.toLocaleString("ko-KR")}원</b></p>
        <div className="mt-2 flex items-center justify-between gap-3">
          <p className="text-lg font-extrabold tabular-nums">{PAYMENT.bank} {PAYMENT.account}<span className="block text-sm font-semibold text-slate-700">예금주 {PAYMENT.holder}</span></p>
          <button type="button" onClick={copy} className="h-11 shrink-0 rounded-lg border border-slate-300 px-3 text-sm font-semibold">{copied ? "복사됨" : "계좌 복사"}</button>
        </div>
      </div>
      <p className="mt-2 text-sm leading-relaxed text-slate-600">입금하실 때 이름은 학생 이름{name ? `(${name})` : ""}으로 적어 주세요. {PAYMENT.cash} {PAYMENT.card}</p>
    </section>
  );
}

function RamenAddress({ way, name }: { way: string | undefined; name: string }) {
  if (!ramenToAcademy(way)) return null;
  return (
    <p className="text-sm leading-relaxed text-slate-700">
      <b className="block text-slate-900">라면 받는 곳</b>
      {RAMEN_ADDRESS}
      <br />
      보내는 사람이나 배송 메모에 학생 이름{name ? `(${name})` : ""}을 꼭 적어 주세요.
    </p>
  );
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto min-h-dvh w-full max-w-lg bg-white px-4 pb-12 pt-5 text-slate-900">
      <header className="mb-6 flex items-center gap-3.5 border-b-2 border-slate-900 pb-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/image/logo-jeongsu.png" alt="정수학원" width={76} height={61} />
        <div>
          <p className="text-sm font-bold text-red-800">정수학원</p>
          <h1 className="text-xl font-extrabold">{SEASON_TITLE} 신청</h1>
        </div>
      </header>
      <a href={GUIDE_PATH} className="mb-6 flex min-h-12 items-center justify-center rounded-xl border border-slate-900 text-base font-bold">안내문·안내영상 보기</a>
      {children}
      <p className="mt-8 border-t border-slate-200 pt-4 text-sm text-slate-600">문의 {JEONGSU_CONTACT}</p>
    </main>
  );
}

export function SpecialSignupForm({ isOpen, closed }: { isOpen: boolean; closed: string[] }) {
  const [picked, setPicked] = useState<Partial<Record<ProgramKey, Record<string, string>>>>({});
  const [f, setF] = useState({ name: "", school: "", grade: "", studentPhone: "", parentPhone: "", memo: "", website: "" });
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<PickedProgram[] | null>(null);
  const set = (k: keyof typeof f) => (v: string) => setF((o) => ({ ...o, [k]: v }));

  const toggle = (key: ProgramKey) =>
    setPicked((o) => {
      const next = { ...o };
      if (next[key]) delete next[key];
      else {
        next[key] = {};
        // 윈터스쿨에는 모의고사 특강 한 반이 들어 있다
        if (key === "winter") delete next.mock;
      }
      return next;
    });

  const send = async () => {
    if (busy) return;
    setError("");
    const programs = PROGRAMS.filter((p) => picked[p.key]).map((p) => ({ key: p.key, ...picked[p.key] }) as PickedProgram);
    const body = { ...f, programs, agree };
    const checked = checkSignup(body);
    if (!checked.ok) return setError(checked.message);
    setBusy(true);
    try {
      const res = await fetch(`/api${SIGNUP_PATH}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = (await res.json()) as { ok: boolean; message?: string };
      if (!data.ok) throw new Error(data.message);
      setDone(checked.value.programs);
      window.scrollTo(0, 0);
    } catch (e) {
      setError(e instanceof Error && e.message && !(e instanceof TypeError) ? e.message : "인터넷 연결을 확인한 뒤 다시 눌러 주세요.");
    } finally {
      setBusy(false);
    }
  };

  if (!isOpen)
    return (
      <Shell>
        <p className="py-10 text-center text-base">신청이 마감되었습니다. 자세한 내용은 학원으로 문의해 주세요.</p>
      </Shell>
    );

  if (done) {
    const book = mockBook(done);
    return (
      <Shell>
        <h2 className="text-2xl font-extrabold">신청이 접수되었습니다</h2>
        <p className="mt-2 text-base text-slate-700">확인한 뒤 학부모님 휴대폰으로 연락드리겠습니다.</p>
        <dl className="mt-6 divide-y divide-slate-200 border-y border-slate-200">
          <div className="flex gap-4 py-3"><dt className="w-24 shrink-0 text-sm text-slate-500">학생</dt><dd className="font-semibold">{f.name} ({f.grade})</dd></div>
          {done.map((p) => (
            <div key={p.key} className="flex gap-4 py-3">
              <dt className="w-24 shrink-0 text-sm text-slate-500">{programName(p.key)}</dt>
              <dd className="font-semibold">{pickedDetail(p)}</dd>
            </div>
          ))}
        </dl>
        {book && (
          <section className="mt-9">
            <h2 className="mb-2 text-base font-bold">모의고사 특강 교재 구매</h2>
            <p className="text-sm leading-relaxed text-slate-700">첫 수업 전까지 아래 책을 직접 구매해 주세요.</p>
            <p className="mt-1 text-base font-bold">{book.title} <span className="text-sm font-normal text-slate-600">(NE능률)</span></p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {[["교보문고", book.kyobo], ["알라딘", book.aladin]].map(([shop, url]) => (
                <a key={shop} href={url} target="_blank" rel="noreferrer" className="flex h-12 items-center justify-center rounded-xl border border-slate-900 text-base font-bold">{shop}에서 사기</a>
              ))}
            </div>
          </section>
        )}
        {wordBook(done.find((p) => p.key === "word")?.book) && (
          <section className="mt-9">
            <h2 className="mb-2 text-base font-bold">단어특강 준비</h2>
            <p className="text-sm leading-relaxed text-slate-700">잉코어를 쓰는 학생은 로그인하면 단어학습 맨 위에 고른 단어책이 보입니다. 보이지 않거나 아직 계정이 없으면 학원에서 확인해 넣어 드립니다.</p>
            <a href={`${WORDS_PATH}?book=${done.find((p) => p.key === "word")?.book}`} className="mt-3 flex h-12 items-center justify-center rounded-xl border border-slate-900 text-base font-bold">날짜별 단어 계획표 보기</a>
          </section>
        )}
        {ramenToAcademy(done.find((p) => p.key === "word")?.ramen) && (
          <div className="mt-6"><RamenAddress way={done.find((p) => p.key === "word")?.ramen} name={f.name} /></div>
        )}
        <Payment total={feeTotal(done.map((p) => p.key))} name={f.name} />
        <p className="mt-5 text-sm text-slate-600">바꿀 내용이 있으면 다시 신청하거나 학원으로 연락해 주세요.</p>
      </Shell>
    );
  }

  return (
    <Shell>
      <section>
        <h2 className="mb-3 text-base font-bold">1. 학생</h2>
        <div className="space-y-4">
          <label className="block"><span className="mb-1 block text-sm font-semibold">이름</span><input className={input} value={f.name} onChange={(e) => set("name")(e.target.value)} maxLength={20} /></label>
          <Pills name="grade" label="2027년 학년" choices={GRADES.map((g) => ({ value: g, label: g }))} value={f.grade} onPick={(v) => { set("grade")(v); if (!openTo("career", v)) setPicked((o) => { const next = { ...o }; delete next.career; return next; }); }} />
          <label className="block"><span className="mb-1 block text-sm font-semibold">학교 <span className="font-normal text-slate-500">(선택)</span></span><input className={input} value={f.school} onChange={(e) => set("school")(e.target.value)} maxLength={30} /></label>
        </div>
      </section>

      <section className="mt-9">
        <h2 className="text-base font-bold">2. 신청할 특강</h2>
        <p className="mb-3 mt-0.5 text-sm text-slate-600">여러 개를 고를 수 있습니다.</p>
        <ul className="space-y-3">
          {PROGRAMS.map((p) => {
            const on = Boolean(picked[p.key]);
            const shut = closed.includes(p.key);
            const inWinter = p.key === "mock" && Boolean(picked.winter);
            const off = shut || inWinter || !openTo(p.key, f.grade);
            return (
              <li key={p.key} className={`rounded-xl border-2 ${on ? "border-red-800" : "border-slate-200"} ${off ? "bg-slate-50" : "bg-white"}`}>
                <label className={`flex gap-3 p-4 ${off ? "" : "cursor-pointer"}`}>
                  <input type="checkbox" className="mt-0.5 h-6 w-6 shrink-0 accent-red-800" checked={on} disabled={off} onChange={() => toggle(p.key)} />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <span className="text-lg font-extrabold">{p.name}</span>
                      <span className="text-base font-bold text-red-800">{shut ? "마감" : p.price}</span>
                    </span>
                    <span className="mt-1 block text-sm font-semibold text-slate-800">{p.when}</span>
                    <span className="mt-1 block text-sm leading-relaxed text-slate-600">{inWinter ? "윈터스쿨에 한 반이 무료로 들어 있습니다. 위에서 반을 골라 주세요." : p.what}</span>
                  </span>
                </label>
                {p.key === "winter" && !shut && (
                  <details className="border-t border-slate-200 px-4">
                    <summary className="flex min-h-12 cursor-pointer items-center text-sm font-bold">미니모의고사 구성과 문제지 보기</summary>
                    <dl className="divide-y divide-slate-200 border-y border-slate-200 text-sm">
                      {[["한 회", "15문항 (듣기 5, 독해 10)"], ["푸는 시간", "20분"], ["횟수", "평일 하루 한 회, 모두 33회"], ["모두", "495문항"], ["출처", "2023~2026년 학력평가 기출, 고1·고2 따로"]].map(([k, v]) => (
                        <div key={k} className="flex gap-3 py-2"><dt className="w-20 shrink-0 font-bold">{k}</dt><dd className="text-slate-700">{v}</dd></div>
                      ))}
                    </dl>
                    <div className="grid grid-cols-2 gap-3 py-4">
                      {["1", "2"].map((g) => (
                        <figure key={g}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={`/image/special/mini-g${g}.webp`} alt={`고${g} 미니모의고사 문제지 첫 쪽`} width={640} height={905} loading="lazy" className="h-auto w-full border border-slate-300" />
                          <figcaption className="mt-1 text-center text-xs font-semibold text-slate-600">고{g} 문제지</figcaption>
                        </figure>
                      ))}
                    </div>
                  </details>
                )}
                {on && (
                  <div className="space-y-4 border-t border-slate-200 p-4">
                    {p.key === "word" && (
                      <div className="text-sm">
                        <p className="mb-1.5 font-semibold text-slate-800">단어책 종류</p>
                        <dl className="divide-y divide-slate-200 border-y border-slate-200">
                          {WORD_BOOKS.map((b) => (
                            <div key={b.key} className="flex gap-3 py-2"><dt className="w-24 shrink-0 font-bold">{b.label}</dt><dd className="text-slate-700">{b.pick && <b className="block text-red-800">{b.pick}</b>}{b.about}</dd></div>
                          ))}
                        </dl>
                        <p className="mt-2 leading-relaxed text-slate-600">{bookAdvice(f.grade)}</p>
                        <a href={`${WORDS_PATH}?book=${picked.word?.book && picked.word.book !== "ask" ? picked.word.book : "m1"}`} target="_blank" rel="noreferrer" className="mt-2.5 flex min-h-11 items-center justify-center rounded-lg border border-slate-900 px-3 font-bold">날짜별 단어 계획표 보기</a>
                      </div>
                    )}
                    {fieldsFor(p.key).map((field) => (
                      <Pills key={field.name} name={`${p.key}-${field.name}`} label={field.label} choices={field.choices} value={picked[p.key]?.[field.name] ?? ""} onPick={(v) => setPicked((o) => ({ ...o, [p.key]: { ...o[p.key], [field.name]: v } }))} />
                    ))}
                    {p.key === "word" && <RamenAddress way={picked.word?.ramen} name={f.name.trim()} />}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        {hasTimeClash(picked as Record<string, Record<string, string>>) && (
          <p className="mt-3 text-sm font-semibold text-red-800">고른 단어시험 시간이 화·목 모의고사 특강(2~4시)과 겹칩니다. 다른 시간을 고르시거나, 그대로 신청하시면 상담 때 맞춰 드립니다.</p>
        )}
      </section>

      <section className="mt-9">
        <h2 className="mb-3 text-base font-bold">3. 연락처</h2>
        <div className="space-y-4">
          <label className="block"><span className="mb-1 block text-sm font-semibold">학부모 휴대폰</span><input className={input} type="tel" inputMode="tel" placeholder="010-0000-0000" value={f.parentPhone} onChange={(e) => set("parentPhone")(e.target.value)} maxLength={16} /></label>
          <label className="block"><span className="mb-1 block text-sm font-semibold">학생 휴대폰</span><input className={input} type="tel" inputMode="tel" placeholder="010-0000-0000" value={f.studentPhone} onChange={(e) => set("studentPhone")(e.target.value)} maxLength={16} /></label>
          <label className="block"><span className="mb-1 block text-sm font-semibold">남기실 말씀 <span className="font-normal text-slate-500">(선택)</span></span><textarea className={`${input} h-24 py-2.5`} value={f.memo} onChange={(e) => set("memo")(e.target.value)} maxLength={300} /></label>
          <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute -left-[9999px] h-0 w-0" value={f.website} onChange={(e) => set("website")(e.target.value)} />
        </div>
      </section>

      <Payment total={feeTotal(Object.keys(picked))} name={f.name.trim()} />

      <section className="mt-9 rounded-xl bg-slate-50 p-4 text-sm leading-relaxed text-slate-700">
        <h2 className="font-bold text-slate-900">개인정보 수집·이용 안내</h2>
        <p className="mt-1.5">정수학원은 특강 신청 확인과 상담·수업 안내를 위해 학생 이름·학년·학교, 학부모·학생 휴대폰 번호, 신청 내용을 받습니다. {KEEP_UNTIL}까지 두었다가 지웁니다. 동의하지 않으실 수 있으며, 그때는 전화로 신청해 주세요.</p>
        <label className="mt-3 flex items-start gap-2.5 font-semibold text-slate-900">
          <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-red-800" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
          <span>학생과 학부모가 함께 확인했으며 위 내용에 동의합니다.</span>
        </label>
      </section>

      {error && <p className="mt-4 text-sm font-semibold text-red-700" role="alert">{error}</p>}
      <button type="button" disabled={busy} onClick={send} className="mt-4 h-14 w-full rounded-xl bg-slate-900 text-base font-bold text-white active:bg-slate-700 disabled:opacity-60">
        {busy ? "보내는 중…" : "신청하기"}
      </button>
    </Shell>
  );
}
