"use client";

import QRCode from "qrcode";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { assignWordAction, deleteSignupAction, setOpenAction, updateSignupAction } from "@/app/admin/marketing/special-signups/actions";
import { SpecialSignupEdit } from "./SpecialSignupEdit";
import { Button } from "@/components/ui/Button";
import { pickedDetail, programName, PROGRAMS, SEASON_TITLE, SIGNUP_PATH, STATUSES, type SignupRow } from "@/lib/special-signup/types";
import { WORD_BOOKS, wordBook } from "@/lib/special-signup/word-plan";

function when(iso: string): string {
  return new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));
}

const statusLabel = (v: string) => STATUSES.find((s) => s.value === v)?.label ?? v;

/** 엑셀에서 바로 열리는 CSV. 수식으로 읽힐 수 있는 첫 글자는 막는다. */
function toCsv(rows: SignupRow[]): string {
  const cell = (v: string) => `"${(/^[=+\-@\t\r]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
  const head = ["신청 시각", "상태", "학생", "학년", "학교", "학부모 휴대폰", "학생 휴대폰", ...PROGRAMS.map((p) => p.name), "남긴 말", "메모"];
  const body = rows.map((r) => [
    when(r.created_at), statusLabel(r.status), r.student_name, r.grade, r.school, r.parent_phone, r.student_phone,
    ...PROGRAMS.map((p) => { const x = r.programs.find((y) => y.key === p.key); return x ? pickedDetail(x) || "신청" : ""; }),
    r.memo, r.staff_memo,
  ]);
  return "\uFEFF" + [head, ...body].map((l) => l.map(cell).join(",")).join("\r\n");
}

type Student = { id: string; name: string; grade: string };

/** 단어특강 배정 상태. 자동으로 못 넣은 신청은 학생과 책을 골라 배정한다. */
function WordAssign({ row, students, pending, onAssign }: { row: SignupRow; students: Student[]; pending: boolean; onAssign: (studentId: string, book: string) => void }) {
  const same = students.filter((s) => s.name.replace(/\s/g, "") === row.student_name.replace(/\s/g, ""));
  const picked = row.programs.find((p) => p.key === "word")?.book ?? "";
  const [open, setOpen] = useState(false);
  const [student, setStudent] = useState(row.word_student_id ?? (same.length === 1 ? same[0]!.id : ""));
  const [book, setBook] = useState(row.word_book || (wordBook(picked) ? picked : ""));
  const box = "h-8 rounded-md border border-slate-300 bg-white px-1.5 text-xs";
  const got = wordBook(row.word_book);
  const owner = students.find((s) => s.id === row.word_student_id);
  return (
    <div className="mt-1 text-xs">
      {got ? <span className="font-semibold text-emerald-700">잉코어 배정됨 · {owner?.name ?? "학생"} · {got.label}</span> : <span className="font-semibold text-amber-700">배정 안 됨 · {row.word_note || "배정해 주세요."}</span>}
      {!open ? (
        <button type="button" className="ml-2 font-semibold text-brand-700 hover:underline" onClick={() => setOpen(true)}>{got ? "바꾸기" : "배정하기"}</button>
      ) : (
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <select aria-label="배정할 학생" className={box} value={student} onChange={(e) => setStudent(e.target.value)}>
            <option value="">학생 고르기</option>
            {students.map((s) => <option key={s.id} value={s.id}>{s.name}{s.grade ? ` (${s.grade})` : ""}</option>)}
          </select>
          <select aria-label="배정할 단어책" className={box} value={book} onChange={(e) => setBook(e.target.value)}>
            <option value="">단어책 고르기</option>
            {WORD_BOOKS.map((b) => <option key={b.key} value={b.key}>{b.label}</option>)}
          </select>
          <Button size="sm" disabled={pending || !student || !book} onClick={() => { if (window.confirm("이 책을 배정할까요? 이 학생에게 다른 단어특강 책이 있으면 이 책으로 바뀝니다.")) { onAssign(student, book); setOpen(false); } }}>배정</Button>
        </div>
      )}
    </div>
  );
}

export function SpecialSignupAdmin({ rows, students, isOpen, closed }: { rows: SignupRow[]; students: Student[]; isOpen: boolean; closed: string[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [program, setProgram] = useState("all");
  const [status, setStatus] = useState("all");
  const [url, setUrl] = useState("");
  const [qr, setQr] = useState("");
  const [toast, setToast] = useState("");
  const [editing, setEditing] = useState<SignupRow | null>(null);

  useEffect(() => {
    const u = `${window.location.origin}${SIGNUP_PATH}`;
    setUrl(u);
    QRCode.toDataURL(u, { width: 720, margin: 2, errorCorrectionLevel: "M" }).then(setQr).catch(() => setQr(""));
  }, []);

  const say = (t: string) => { setToast(t); window.setTimeout(() => setToast(""), 2500); };
  const act = (work: () => Promise<{ ok: true } | { ok: false; error: string }>, okText: string) =>
    start(async () => { const r = await work(); say(r.ok ? okText : r.error); router.refresh(); });
  const copy = async (text: string) => { try { await navigator.clipboard.writeText(text); say("복사했습니다."); } catch { window.prompt("복사해 주세요", text); } };

  const active = rows.filter((r) => r.status !== "canceled");
  const count = (key: string) => active.filter((r) => r.programs.some((p) => p.key === key)).length;
  const shown = rows.filter((r) => (program === "all" || r.programs.some((p) => p.key === program)) && (status === "all" || r.status === status));
  // 같은 학생이 다시 신청하면 두 줄이 된다. 어느 줄이 겹치는지 알려 준다.
  const who = (r: SignupRow) => `${r.student_name}|${r.parent_phone}`;
  const times = new Map<string, number>();
  for (const r of active) times.set(who(r), (times.get(who(r)) ?? 0) + 1);

  const download = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([toCsv(shown)], { type: "text/csv;charset=utf-8" }));
    a.download = `${SEASON_TITLE} 신청.csv`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const select = "h-9 rounded-md border border-slate-300 bg-white px-2 text-sm";

  return (
    <div className="space-y-4">
      <section className="flex flex-wrap items-start gap-5 rounded-xl border border-slate-200 bg-white p-4">
        <div className="min-w-0 flex-1 space-y-3">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            신청 링크
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${isOpen ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>{isOpen ? "받는 중" : "멈춤"}</span>
          </h2>
          <p className="break-all rounded-md bg-slate-50 px-3 py-2 font-mono text-xs text-slate-700">{url}</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => copy(url)}>링크 복사</Button>
            <Button size="sm" variant="secondary" onClick={() => copy(`[정수학원] ${SEASON_TITLE} 신청\n${PROGRAMS.map((p) => p.name).join(" · ")}\n아래 링크에서 신청해 주세요.\n${url}`)}>문자용 안내 복사</Button>
            <a href={SIGNUP_PATH} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center rounded-md border border-slate-300 px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50">열어 보기</a>
            <Button size="sm" variant="secondary" disabled={pending} onClick={() => act(() => setOpenAction("all", !isOpen), isOpen ? "신청을 멈췄습니다." : "신청을 다시 받습니다.")}>{isOpen ? "전체 멈추기" : "다시 받기"}</Button>
          </div>
          <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {PROGRAMS.map((p) => {
              const shut = closed.includes(p.key);
              return (
                <li key={p.key} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2">
                  <span className="text-sm"><b className="block text-slate-900">{p.name}</b><span className="tabular-nums text-slate-600">{count(p.key)}명{shut ? " · 마감" : ""}</span></span>
                  <Button size="sm" variant="secondary" disabled={pending} onClick={() => act(() => setOpenAction(p.key, shut), shut ? "다시 받습니다." : "마감했습니다.")}>{shut ? "다시 받기" : "마감"}</Button>
                </li>
              );
            })}
          </ul>
        </div>
        {qr && (
          <div className="flex flex-col items-center gap-1.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qr} alt="신청 링크 QR 코드" width={132} height={132} className="rounded-md ring-1 ring-slate-200" />
            <a href={qr} download="특강신청-QR.png" className="text-xs font-semibold text-brand-700 hover:underline">QR 내려받기</a>
          </div>
        )}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 p-3">
          <h2 className="mr-auto text-base font-bold text-slate-900">신청 <span className="tabular-nums">{shown.length}</span>건</h2>
          <select aria-label="특강" className={select} value={program} onChange={(e) => setProgram(e.target.value)}>
            <option value="all">모든 특강</option>
            {PROGRAMS.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}
          </select>
          <select aria-label="상태" className={select} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="all">모든 상태</option>
            {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
          {(["winter", "word"] as const).map((k) => count(k) > 0 && <a key={k} href={`/api/study-plans/special?p=${k}`} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center rounded-md border border-slate-300 px-3 text-sm font-semibold text-slate-800 hover:bg-slate-50">{programName(k)} 일정표 모두 인쇄</a>)}
          <Button variant="secondary" disabled={shown.length === 0} onClick={download}>엑셀로 받기</Button>
        </div>
        {shown.length === 0 ? (
          <p className="px-4 py-12 text-center text-sm text-slate-500">{rows.length ? "조건에 맞는 신청이 없습니다." : "아직 들어온 신청이 없습니다."}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500"><tr>{["신청", "학생", "연락처", "특강", "상태", "메모", ""].map((h, i) => <th key={i} className="px-3 py-2 font-semibold">{h}</th>)}</tr></thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.id} className={`border-t border-slate-100 align-top ${r.status === "canceled" ? "text-slate-400" : "text-slate-800"}`}>
                    <td className="whitespace-nowrap px-3 py-3 text-xs tabular-nums">{when(r.created_at)}</td>
                    <td className="px-3 py-3"><b className="block">{r.student_name}</b><span className="text-xs text-slate-500">{[r.grade, r.school].filter(Boolean).join(" · ")}</span>{r.status !== "canceled" && (times.get(who(r)) ?? 0) > 1 && <span className="mt-0.5 block text-xs font-semibold text-amber-700">여러 번 신청</span>}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-xs tabular-nums"><a className="block hover:underline" href={`tel:${r.parent_phone}`}>학부모 {r.parent_phone}</a>{r.student_phone && <a className="block hover:underline" href={`tel:${r.student_phone}`}>학생 {r.student_phone}</a>}</td>
                    <td className="px-3 py-3"><ul className="space-y-1">{r.programs.map((p) => <li key={p.key}><b>{programName(p.key)}</b> <span className="text-xs text-slate-600">{pickedDetail(p)}</span>{(p.key === "winter" || p.key === "word") && r.status !== "canceled" && <Link href={`/admin/marketing/special-signups/plan?id=${r.id}&p=${p.key}`} className="ml-2 text-xs font-semibold text-brand-700 hover:underline">학습일정표</Link>}{p.key === "word" && r.status !== "canceled" && <WordAssign key={`${r.word_student_id}${r.word_book}`} row={r} students={students} pending={pending} onAssign={(s, b) => act(() => assignWordAction(r.id, s, b), "배정했습니다.")} />}</li>)}</ul>{r.memo && <p className="mt-1.5 max-w-xs whitespace-pre-wrap text-xs text-slate-600">남긴 말: {r.memo}</p>}</td>
                    <td className="px-3 py-3"><select aria-label={`${r.student_name} 상태`} className={select} value={r.status} disabled={pending} onChange={(e) => { const v = e.target.value; act(() => updateSignupAction(r.id, { status: v }), "상태를 바꿨습니다."); }}>{STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</select></td>
                    <td className="px-3 py-3"><input key={r.staff_memo} aria-label={`${r.student_name} 메모`} className="h-9 w-40 rounded-md border border-slate-300 px-2 text-sm" defaultValue={r.staff_memo} maxLength={500} onBlur={(e) => { const v = e.target.value; if (v !== r.staff_memo) act(() => updateSignupAction(r.id, { staffMemo: v }), "메모를 저장했습니다."); }} /></td>
                    <td className="px-3 py-3"><div className="flex w-[84px] flex-col gap-1.5"><Button size="sm" variant="secondary" disabled={pending} onClick={() => setEditing(r)}>수정</Button>
                      {r.status === "canceled"
                        ? <Button size="sm" variant="secondary" disabled={pending} onClick={() => act(() => updateSignupAction(r.id, { status: "new" }), "취소를 되돌렸습니다.")}>되돌리기</Button>
                        : <Button size="sm" variant="secondary" disabled={pending} onClick={() => { if (window.confirm(`${r.student_name} 학생의 신청을 취소할까요? 배정된 단어특강 책도 빠집니다. 나중에 되돌릴 수 있습니다.`)) act(() => updateSignupAction(r.id, { status: "canceled" }), "신청을 취소했습니다."); }}>신청 취소</Button>}
                      <Button size="sm" variant="danger" disabled={pending} onClick={() => { if (window.confirm(`${r.student_name} 학생의 신청을 지울까요? 되돌릴 수 없습니다.`)) act(() => deleteSignupAction(r.id), "지웠습니다."); }}>지우기</Button></div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {editing && <SpecialSignupEdit key={editing.id} row={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); say("신청을 고쳤습니다."); router.refresh(); }} />}
      {toast && <div role="status" className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-slate-900 px-4 py-2 text-sm text-white shadow-lg">{toast}</div>}
    </div>
  );
}
