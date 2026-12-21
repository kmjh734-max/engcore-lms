"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { academyLoginAbsoluteUrl } from "@/lib/tenant/resolve-login-academy";
import {
  ACADEMY_FEATURES,
  type AcademyFeatureKey,
  type AcademyFeatures,
} from "@/lib/academies/features";

export type AcademyListRow = {
  id: string;
  name: string;
  slug: string;
  status: string;
  primary_color: string | null;
  secondary_color?: string | null;
  logo_url: string | null;
  description?: string | null;
  phone?: string | null;
  address?: string | null;
  created_at: string;
  updated_at: string;
  students: number;
  teachers: number;
  courses: number;
  /** 학원회원 / 개인회원 (직접 가입할 때 고른 것. 운영자가 만든 학원은 학원회원) */
  memberType: "academy" | "personal";
  selfSignup: boolean;
  ownerName: string | null;
  contactEmail: string | null;
  /** 이 학원에서 켜 둔 기능 (교과서 지문 불러오기 등) */
  features: AcademyFeatures;
};

type AdminRow = {
  id: string;
  name: string;
  email: string;
  username: string | null;
  is_active: boolean;
  created_at: string;
};

const SITE_URL =
  (typeof process !== "undefined" &&
    process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "")) ||
  "https://engcore.co.kr";

type ManageTab = "profile" | "admins" | "features";

export function SuperAdminAcademiesClient({
  initialRows,
}: {
  initialRows: AcademyListRow[];
}) {
  const router = useRouter();
  const [rows, setRows] = useState(initialRows);
  const [kind, setKind] = useState<"all" | "academy" | "personal">("all");
  const shownRows = kind === "all" ? rows : rows.filter((r) => r.memberType === kind);
  useEffect(() => {
    setRows(initialRows);
  }, [initialRows]);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [syncingCurriculum, setSyncingCurriculum] = useState(false);

  /** 정수학원 교재(잠근 듣기·단어 세트)를 다른 모든 학원에 채운다. */
  async function syncCurriculum() {
    setSyncingCurriculum(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/super-admin/curriculum-sync", { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; message?: string };
      if (!res.ok || !data.ok) setError(data.message ?? "교재를 맞추지 못했습니다.");
      else setMessage(data.message ?? "교재를 맞췄습니다.");
    } catch {
      setError("교재를 맞추지 못했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setSyncingCurriculum(false);
    }
  }
  const [busy, setBusy] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [primaryColor, setPrimaryColor] = useState("#2563EB");

  const [manageId, setManageId] = useState<string | null>(null);
  const [manageTab, setManageTab] = useState<ManageTab>("profile");
  /** 기능 탭에서 켜고 끈 것 (저장 누를 때까지는 화면에만 담아 둔다) */
  const [editFeatures, setEditFeatures] = useState<AcademyFeatures | null>(null);
  const [admins, setAdmins] = useState<AdminRow[]>([]);
  const [adminsLoading, setAdminsLoading] = useState(false);
  const [linkEmail, setLinkEmail] = useState("");
  const [createName, setCreateName] = useState("");
  const [createUsername, setCreateUsername] = useState("");
  const [createPassword, setCreatePassword] = useState("");
  const [inviteHint, setInviteHint] = useState<string | null>(null);
  /*
   * 그 학원 관리자로 바로 들어간다 — 선생님 요청(2026-09-30).
   *
   * 학원마다 무엇이 어떻게 보이는지는 그 학원 관리자 눈으로 봐야 안다.
   * 비밀번호는 건드리지 않고 일회용 로그인 고리를 받아 따라간다.
   * 돌아올 때는 슈퍼관리자 계정으로 다시 로그인하면 된다.
   */
  async function enterAcademy(academyId: string, academyName: string, adminId?: string) {
    if (!window.confirm(`${academyName}의 관리자 화면으로 들어갑니다.
지금 슈퍼관리자에서 나가고, 돌아올 때는 다시 로그인해야 해요.`)) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/super-admin/academies/${academyId}/impersonate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(adminId ? { adminId } : {}),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.message ?? "들어가지 못했습니다.");
        setBusy(false);
        return;
      }
      window.location.href = data.url as string;
    } catch {
      setError("들어가지 못했습니다.");
      setBusy(false);
    }
  }

  /** 관리자 수정 중인 행 */
  const [editAdmin, setEditAdmin] = useState<{
    id: string;
    name: string;
    username: string;
    password: string;
    isActive: boolean;
  } | null>(null);

  const [editName, setEditName] = useState("");
  const [editLogo, setEditLogo] = useState("");
  const [editPrimary, setEditPrimary] = useState("#2563EB");
  const [editSecondary, setEditSecondary] = useState("#2563EB");
  const [editDescription, setEditDescription] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editAddress, setEditAddress] = useState("");
  const [logoUploading, setLogoUploading] = useState(false);
  const [showLogoUrl, setShowLogoUrl] = useState(false);

  const managed = rows.find((r) => r.id === manageId) ?? null;

  useEffect(() => {
    if (!managed) return;
    setEditName(managed.name);
    setEditLogo(managed.logo_url ?? "");
    setEditPrimary(managed.primary_color || "#2563EB");
    setEditSecondary(
      managed.secondary_color || managed.primary_color || "#2563EB"
    );
    setEditDescription(managed.description ?? "");
    setEditPhone(managed.phone ?? "");
    setEditAddress(managed.address ?? "");
  }, [managed]);

  const loadAdmins = useCallback(async (academyId: string) => {
    setAdminsLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/super-admin/academies/${academyId}/admins`);
      const data = await res.json();
      if (!data.ok) {
        setError(data.message ?? "관리자 목록 조회 실패");
        setAdmins([]);
        return;
      }
      setAdmins(data.admins ?? []);
    } catch {
      setError("관리자 목록을 불러오지 못했습니다.");
      setAdmins([]);
    } finally {
      setAdminsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (manageId && manageTab === "admins") void loadAdmins(manageId);
  }, [manageId, manageTab, loadAdmins]);

  function openManage(id: string, tab: ManageTab = "profile") {
    if (manageId === id && manageTab === tab) {
      setManageId(null);
    } else {
      setManageId(id);
      setManageTab(tab);
      setEditFeatures({ ...(rows.find((r) => r.id === id)?.features ?? ({} as AcademyFeatures)) });
    }
    setInviteHint(null);
    setError(null);
    setMessage(null);
  }

  async function createAcademy() {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/super-admin/academies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          slug: slug.trim().toLowerCase(),
          primary_color: primaryColor,
        }),
      });
      const data = await res.json();
      if (!data.ok) {
        setError(data.message ?? "학원 생성 실패");
        return;
      }
      setMessage(
        "학원을 추가했습니다. 듣기·단어 교재는 1~2분 안에 자동으로 채워집니다. 「설정」에서 로고·연락처를 넣고 「관리자」를 연결하세요."
      );
      setShowForm(false);
      setName("");
      setSlug("");
      if (data.academy?.id) {
        setManageId(data.academy.id as string);
        setManageTab("profile");
      }
      router.refresh();
    } catch {
      setError("요청에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }

  function applyAcademyRow(a: AcademyListRow) {
    if (!manageId) return;
    setRows((prev) =>
      prev.map((r) =>
        r.id === manageId
          ? {
              ...r,
              name: a.name,
              logo_url: a.logo_url,
              primary_color: a.primary_color,
              secondary_color: a.secondary_color,
              description: a.description,
              phone: a.phone,
              address: a.address,
            }
          : r
      )
    );
    setEditLogo(a.logo_url ?? "");
  }

  async function uploadLogo(file: File) {
    if (!manageId) return;
    setLogoUploading(true);
    setError(null);
    setMessage(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch(
        `/api/super-admin/academies/${manageId}/logo`,
        { method: "POST", body: form }
      );
      const data = await res.json();
      if (!data.ok) {
        setError(data.message ?? "로고 업로드 실패");
        return;
      }
      const url = (data.logo_url as string) || "";
      setEditLogo(url);
      if (data.academy) {
        applyAcademyRow(data.academy as AcademyListRow);
      } else {
        setRows((prev) =>
          prev.map((r) =>
            r.id === manageId ? { ...r, logo_url: url || null } : r
          )
        );
      }
      setMessage("로고를 업로드했습니다.");
      router.refresh();
    } catch {
      setError("로고 업로드에 실패했습니다.");
    } finally {
      setLogoUploading(false);
    }
  }

  async function saveAcademyProfile() {
    if (!manageId) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch(`/api/super-admin/academies/${manageId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editName.trim(),
          logo_url: editLogo.trim(),
          primary_color: editPrimary,
          secondary_color: editSecondary,
          description: editDescription,
          phone: editPhone,
          address: editAddress,
        }),
      });
      const data = await res.json();
      if (!data.ok) {
        setError(data.message ?? "저장 실패");
        return;
      }
      applyAcademyRow(data.academy as AcademyListRow);
      setMessage("학원 정보를 저장했습니다. 인쇄·리포트에 반영됩니다.");
      router.refresh();
    } catch {
      setError("요청에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }

  /** 기능 켜고 끈 것을 저장한다 */
  async function saveAcademyFeatures() {
    if (!manageId || !editFeatures) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch(`/api/super-admin/academies/${manageId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ features: editFeatures }),
      });
      const data = await res.json();
      if (!data.ok) {
        setError(data.message ?? "저장 실패");
        return;
      }
      const saved = { ...editFeatures };
      setRows((prev) =>
        prev.map((r) => (r.id === manageId ? { ...r, features: saved } : r))
      );
      setMessage("기능을 저장했습니다. 학원 화면에 바로 반영됩니다.");
      router.refresh();
    } catch {
      setError("요청에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }

  async function setStatus(
    id: string,
    status: "active" | "suspended" | "inactive"
  ) {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch(`/api/super-admin/academies/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (!data.ok) {
        setError(data.message ?? "상태 변경 실패");
        return;
      }
      setRows((prev) =>
        prev.map((r) => (r.id === id ? { ...r, status } : r))
      );
      setMessage("상태를 변경했습니다.");
      router.refresh();
    } catch {
      setError("요청에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }

  /** 잘못 가입한 학원 지우기 — 학원 이름을 그대로 쳐야 지운다(학생·결제 기록이 있으면 서버가 막는다) */
  async function deleteAcademy(id: string, name: string) {
    const typed = window.prompt(
      `「${name}」을(를) 지울까요?\n관리자·강사 계정과 학원 설정이 모두 지워지고 되돌릴 수 없어요.\n학생이 있거나 결제 기록이 있으면 지워지지 않아요.\n\n확인하려면 학원 이름을 그대로 적어 주세요.`
    );
    if (typed == null) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch(`/api/super-admin/academies/${id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmName: typed }),
      });
      const data = await res.json();
      if (!data.ok) {
        setError(data.message ?? "지우지 못했어요.");
        return;
      }
      setRows((prev) => prev.filter((r) => r.id !== id));
      setMessage(data.message ?? "지웠어요.");
      router.refresh();
    } catch {
      setError("요청에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }

  async function linkAdmin() {
    if (!manageId) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    setInviteHint(null);
    try {
      const res = await fetch(`/api/super-admin/academies/${manageId}/admins`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "link", email: linkEmail.trim() }),
      });
      const data = await res.json();
      if (!data.ok) {
        setError(data.message ?? "연결 실패");
        return;
      }
      setMessage(data.message ?? "연결했습니다.");
      setInviteHint(
        `로그인: ${academyLoginAbsoluteUrl(managed?.slug ?? "", SITE_URL)}\n이메일: ${linkEmail.trim()}\n→ 로그인 후 /admin 으로 이동합니다.`
      );
      setLinkEmail("");
      await loadAdmins(manageId);
      router.refresh();
    } catch {
      setError("요청에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }

  async function createAdmin() {
    if (!manageId) return;
    const username = createUsername.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (username.length < 3) {
      setError("아이디는 영문 소문자·숫자 3자 이상으로 입력해 주세요.");
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    setInviteHint(null);
    try {
      const res = await fetch(`/api/super-admin/academies/${manageId}/admins`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          name: createName.trim(),
          username,
          password: createPassword,
        }),
      });
      const data = await res.json();
      if (!data.ok) {
        setError(data.message ?? "생성 실패");
        return;
      }
      setMessage(data.message ?? "관리자를 만들었습니다.");
      setInviteHint(
        [
          `로그인: ${academyLoginAbsoluteUrl(managed?.slug ?? "", SITE_URL)}`,
          `아이디: ${username}`,
          `비밀번호: (방금 설정한 값)`,
          `학원: ${managed?.name ?? ""}`,
          `→ 로그인 후 EngCore Admin(/admin)으로 들어갑니다.`,
        ].join("\n")
      );
      setCreateName("");
      setCreateUsername("");
      setCreatePassword("");
      await loadAdmins(manageId);
      router.refresh();
    } catch {
      setError("요청에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }

  function startEditAdmin(a: AdminRow) {
    setError(null);
    setMessage(null);
    setEditAdmin({
      id: a.id,
      name: a.name ?? "",
      username: a.username ?? "",
      password: "",
      isActive: a.is_active,
    });
  }

  async function saveAdmin() {
    if (!manageId || !editAdmin) return;
    const current = admins.find((a) => a.id === editAdmin.id);
    const username = editAdmin.username.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (!editAdmin.name.trim()) {
      setError("이름을 입력해 주세요.");
      return;
    }
    if (username && username.length < 3) {
      setError("아이디는 영문 소문자·숫자 3자 이상으로 입력해 주세요.");
      return;
    }
    if (editAdmin.password && editAdmin.password.length < 6) {
      setError("새 비밀번호는 6자 이상으로 입력해 주세요.");
      return;
    }
    const body: Record<string, unknown> = { adminId: editAdmin.id };
    if (editAdmin.name.trim() !== (current?.name ?? "")) body.name = editAdmin.name.trim();
    if (username && username !== (current?.username ?? "")) body.username = username;
    if (editAdmin.isActive !== current?.is_active) body.is_active = editAdmin.isActive;
    if (editAdmin.password) body.password = editAdmin.password;
    if (Object.keys(body).length === 1) {
      setEditAdmin(null);
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch(`/api/super-admin/academies/${manageId}/admins`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!data.ok) {
        setError(data.message ?? "저장하지 못했어요.");
        return;
      }
      setMessage(data.message ?? "저장했어요.");
      if (body.username || body.password) {
        setInviteHint(
          [
            `로그인: ${academyLoginAbsoluteUrl(managed?.slug ?? "", SITE_URL)}`,
            `아이디: ${username || current?.username || ""}`,
            body.password ? "비밀번호: (방금 바꾼 값)" : "",
            `학원: ${managed?.name ?? ""}`,
          ]
            .filter(Boolean)
            .join("\n")
        );
      }
      setEditAdmin(null);
      await loadAdmins(manageId);
      router.refresh();
    } catch {
      setError("요청에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteAdmin(a: AdminRow) {
    if (!manageId) return;
    const last = a.is_active && admins.filter((x) => x.is_active).length <= 1;
    const warn = last
      ? "\n\n이 학원의 마지막 관리자예요. 삭제하면 새 관리자를 만들기 전까지 학원 관리 화면에 들어갈 사람이 없어요."
      : "";
    const ok = window.confirm(
      `${a.name}(${a.username ?? a.email}) 관리자 계정을 삭제할까요?\n이 계정으로 더 이상 로그인할 수 없고, 되돌릴 수 없어요.${warn}`
    );
    if (!ok) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch(
        `/api/super-admin/academies/${manageId}/admins?adminId=${encodeURIComponent(a.id)}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!data.ok) {
        setError(data.message ?? "삭제하지 못했어요.");
        return;
      }
      setMessage(data.message ?? "삭제했어요.");
      if (editAdmin?.id === a.id) setEditAdmin(null);
      await loadAdmins(manageId);
      router.refresh();
    } catch {
      setError("요청에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }

  async function copyInvite() {
    if (!inviteHint) return;
    try {
      await navigator.clipboard.writeText(inviteHint);
      setMessage("안내 문구를 복사했습니다. 학원 관리자에게 전달하세요.");
    } catch {
      setError("복사에 실패했습니다. 아래 문구를 직접 복사해 주세요.");
    }
  }

  return (
    <div className="space-y-4">
      {error && <Alert variant="error">{error}</Alert>}
      {message && <Alert variant="success">{message}</Alert>}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-slate-900">학원 목록</h2>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="secondary"
            disabled={syncingCurriculum}
            title="정수학원에서 잠근 듣기·단어 세트(교재)를 다른 모든 학원에 채웁니다. 이미 있는 세트는 건너뜁니다."
            onClick={() => void syncCurriculum()}
          >
            {syncingCurriculum ? "교재 맞추는 중…" : "교재를 모든 학원에 맞추기"}
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => setShowForm((v) => !v)}
          >
            {showForm ? "취소" : "+ 학원 추가"}
          </Button>
        </div>
      </div>

      {showForm && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="mb-3 text-xs text-slate-500">
            학원 추가 → 설정(로고·색) → 관리자 연결 순서로 온보딩하세요.
          </p>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block text-xs text-slate-600">
              학원명
              <input
                className="ui-input mt-1"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="예: 새학원"
              />
            </label>
            <label className="block text-xs text-slate-600">
              slug
              <input
                className="ui-input mt-1 font-mono"
                value={slug}
                onChange={(e) =>
                  setSlug(
                    e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "")
                  )
                }
                placeholder="예: new-academy"
              />
            </label>
            <label className="block text-xs text-slate-600">
              대표 색상
              <input
                type="color"
                className="mt-1 h-10 w-full cursor-pointer rounded border border-slate-200"
                value={primaryColor}
                onChange={(e) => setPrimaryColor(e.target.value)}
              />
            </label>
          </div>
          <div className="mt-3">
            <Button
              type="button"
              disabled={busy || !name.trim() || !slug.trim()}
              onClick={() => void createAcademy()}
            >
              {busy ? "저장 중…" : "저장"}
            </Button>
          </div>
        </div>
      )}

      <div className="mb-3 flex gap-1.5">
        {(
          [
            ["all", "전체", rows.length],
            ["academy", "학원회원", rows.filter((r) => r.memberType === "academy").length],
            ["personal", "개인회원", rows.filter((r) => r.memberType === "personal").length],
          ] as const
        ).map(([key, label, n]) => (
          <button
            key={key}
            type="button"
            onClick={() => setKind(key)}
            className={`rounded-full px-3 py-1.5 text-sm font-semibold ${
              kind === key ? "bg-slate-900 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
            }`}
          >
            {label} <span className="tabular-nums opacity-70">{n}</span>
          </button>
        ))}
      </div>
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="ui-table w-full text-sm">
          <thead>
            <tr>
              <th>이름</th>
              <th>구분</th>
              <th>slug</th>
              <th>상태</th>
              <th>학생</th>
              <th>강사</th>
              <th>강좌</th>
              <th>생성일</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {shownRows.map((r) => (
              <tr
                key={r.id}
                className={manageId === r.id ? "bg-brand-50/50" : undefined}
              >
                <td>
                  <div className="flex items-center gap-2">
                    {r.logo_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={r.logo_url}
                        alt=""
                        className="h-6 w-6 rounded object-contain"
                      />
                    ) : (
                      <span
                        className="inline-block h-3 w-3 rounded-full"
                        style={{ background: r.primary_color || "#2563EB" }}
                      />
                    )}
                    <span className="font-medium">{r.name}</span>
                  </div>
                  {r.selfSignup && (r.ownerName || r.contactEmail) ? (
                    <p className="mt-0.5 text-xs text-slate-500">
                      {[r.ownerName, r.contactEmail].filter(Boolean).join(" · ")}
                    </p>
                  ) : null}
                </td>
                <td className="whitespace-nowrap">
                  <span
                    className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      r.memberType === "personal" ? "bg-violet-100 text-violet-800" : "bg-sky-100 text-sky-800"
                    }`}
                  >
                    {r.memberType === "personal" ? "개인" : "학원"}
                  </span>
                  {r.selfSignup ? <span className="ml-1 text-[11px] text-slate-400">직접 가입</span> : null}
                </td>
                <td className="font-mono text-xs text-slate-500">{r.slug}</td>
                <td>
                  <span
                    className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      r.status === "active"
                        ? "bg-emerald-700 text-white"
                        : r.status === "suspended"
                          ? "bg-amber-700 text-white"
                          : "bg-slate-400 text-white"
                    }`}
                  >
                    {r.status}
                  </span>
                </td>
                <td className="tabular-nums">{r.students}</td>
                <td className="tabular-nums">{r.teachers}</td>
                <td className="tabular-nums">{r.courses}</td>
                <td className="whitespace-nowrap text-xs text-slate-600">
                  {new Date(r.created_at).toLocaleDateString("ko-KR")}
                </td>
                <td>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      className="text-xs font-medium text-brand-800 hover:underline"
                      onClick={() => openManage(r.id, "profile")}
                    >
                      {manageId === r.id && manageTab === "profile"
                        ? "닫기"
                        : "설정"}
                    </button>
                    <button
                      type="button"
                      className="text-xs font-medium text-brand-800 hover:underline"
                      onClick={() => openManage(r.id, "admins")}
                    >
                      {manageId === r.id && manageTab === "admins"
                        ? "닫기"
                        : "관리자"}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      className="text-xs font-medium text-slate-700 hover:underline disabled:opacity-40"
                      title="이 학원 관리자 화면으로 들어갑니다"
                      onClick={() => void enterAcademy(r.id, r.name)}
                    >
                      접속
                    </button>
                    {r.status !== "active" && (
                      <button
                        type="button"
                        disabled={busy}
                        className="text-xs text-emerald-800 hover:underline disabled:opacity-40"
                        onClick={() => void setStatus(r.id, "active")}
                      >
                        활성화
                      </button>
                    )}
                    {r.status === "active" && (
                      <button
                        type="button"
                        disabled={busy}
                        className="text-xs text-amber-800 hover:underline disabled:opacity-40"
                        onClick={() => void setStatus(r.id, "suspended")}
                      >
                        중지
                      </button>
                    )}
                    {r.slug !== "jeongsu" && (
                      <button
                        type="button"
                        disabled={busy}
                        className="text-xs text-red-700 hover:underline disabled:opacity-40"
                        title="잘못 가입한 학원을 지웁니다(학생·결제 기록이 있으면 안 지워져요)"
                        onClick={() => void deleteAcademy(r.id, r.name)}
                      >
                        삭제
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {shownRows.length === 0 && (
              <tr>
                <td colSpan={9} className="py-10 text-center text-slate-500">
                  {kind === "personal" ? "가입한 개인회원이 없습니다." : "등록된 학원이 없습니다."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {managed && (
        <div className="rounded-2xl border border-brand-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900">
              {managed.name} · 온보딩
            </h3>
            <div className="flex gap-1 rounded-lg border border-slate-200 bg-slate-50 p-0.5">
              <button
                type="button"
                className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                  manageTab === "profile"
                    ? "bg-white text-brand-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
                onClick={() => setManageTab("profile")}
              >
                1. 학원 정보
              </button>
              <button
                type="button"
                className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                  manageTab === "admins"
                    ? "bg-white text-brand-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
                onClick={() => setManageTab("admins")}
              >
                2. 관리자
              </button>
              <button
                type="button"
                className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                  manageTab === "features"
                    ? "bg-white text-brand-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
                onClick={() => setManageTab("features")}
              >
                3. 기능
              </button>
            </div>
          </div>

          {manageTab === "features" && (
            <div className="mt-4 space-y-4">
              <p className="text-xs text-slate-500">
                켠 학원만 그 기능을 쓸 수 있습니다. 끄면 학원 화면에서 단추가 사라집니다.
              </p>
              <div className="space-y-2">
                {ACADEMY_FEATURES.map((feature) => {
                  const on = editFeatures?.[feature.key as AcademyFeatureKey] === true;
                  return (
                    <label
                      key={feature.key}
                      className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3"
                    >
                      <input
                        type="checkbox"
                        className="mt-0.5 h-4 w-4 accent-brand-600"
                        checked={on}
                        onChange={(e) =>
                          setEditFeatures((prev) => ({
                            ...((prev ?? {}) as AcademyFeatures),
                            [feature.key]: e.target.checked,
                          }))
                        }
                      />
                      <span>
                        <span className="block text-sm font-semibold text-slate-900">
                          {feature.label}
                        </span>
                        <span className="mt-0.5 block text-xs text-slate-500">
                          {feature.hint}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
              <Button
                type="button"
                disabled={busy || !editFeatures}
                onClick={() => void saveAcademyFeatures()}
              >
                {busy ? "저장 중…" : "기능 저장"}
              </Button>
            </div>
          )}

          {manageTab === "profile" && (
            <div className="mt-4 space-y-4">
              <p className="text-xs text-slate-500">
                학원명·로고는 인쇄물·학부모 리포트에 사용됩니다. 로고는 이미지
                파일을 업로드하세요 (PNG/JPG/WEBP, 2MB 이하).
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs text-slate-600 sm:col-span-2">
                  학원명
                  <input
                    className="ui-input mt-1"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                  />
                </label>
                <div className="sm:col-span-2 space-y-2">
                  <p className="text-xs text-slate-600">로고</p>
                  <div className="flex flex-wrap items-center gap-3">
                    {editLogo.trim() ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={editLogo.trim()}
                        alt="로고 미리보기"
                        className="h-14 w-auto max-w-[180px] rounded border border-slate-200 bg-white p-1 object-contain"
                      />
                    ) : (
                      <div className="flex h-14 w-28 items-center justify-center rounded border border-dashed border-slate-300 bg-slate-50 text-[11px] text-slate-400">
                        없음
                      </div>
                    )}
                    <div className="flex flex-col gap-1.5">
                      <label className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50">
                        {logoUploading ? "업로드 중…" : "이미지 선택"}
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                          className="hidden"
                          disabled={logoUploading || busy}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = "";
                            if (f) void uploadLogo(f);
                          }}
                        />
                      </label>
                      {editLogo.trim() ? (
                        <button
                          type="button"
                          className="text-left text-[11px] text-slate-500 hover:text-red-700 hover:underline"
                          disabled={busy || logoUploading}
                          onClick={() => setEditLogo("")}
                        >
                          로고 제거 (저장 시 반영)
                        </button>
                      ) : null}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="text-[11px] text-slate-500 hover:underline"
                    onClick={() => setShowLogoUrl((v) => !v)}
                  >
                    {showLogoUrl
                      ? "URL 직접 입력 숨기기"
                      : "또는 URL 직접 입력"}
                  </button>
                  {showLogoUrl ? (
                    <input
                      className="ui-input font-mono text-xs"
                      value={editLogo}
                      onChange={(e) => setEditLogo(e.target.value)}
                      placeholder="/image/logo-xxx.png 또는 https://…"
                    />
                  ) : null}
                </div>
                <label className="block text-xs text-slate-600">
                  대표 색상
                  <input
                    type="color"
                    className="mt-1 h-10 w-full cursor-pointer rounded border border-slate-200"
                    value={editPrimary}
                    onChange={(e) => setEditPrimary(e.target.value)}
                  />
                </label>
                <label className="block text-xs text-slate-600">
                  보조 색상
                  <input
                    type="color"
                    className="mt-1 h-10 w-full cursor-pointer rounded border border-slate-200"
                    value={editSecondary}
                    onChange={(e) => setEditSecondary(e.target.value)}
                  />
                </label>
                <label className="block text-xs text-slate-600 sm:col-span-2">
                  소개
                  <textarea
                    className="ui-input mt-1 min-h-[72px]"
                    value={editDescription}
                    onChange={(e) => setEditDescription(e.target.value)}
                    placeholder="학원 한 줄 소개"
                  />
                </label>
                <label className="block text-xs text-slate-600">
                  전화
                  <input
                    className="ui-input mt-1"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    placeholder="02-0000-0000"
                  />
                </label>
                <label className="block text-xs text-slate-600">
                  주소
                  <input
                    className="ui-input mt-1"
                    value={editAddress}
                    onChange={(e) => setEditAddress(e.target.value)}
                    placeholder="서울시 …"
                  />
                </label>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  disabled={busy || !editName.trim()}
                  onClick={() => void saveAcademyProfile()}
                >
                  {busy ? "저장 중…" : "학원 정보 저장"}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setManageTab("admins")}
                >
                  다음: 관리자 연결 →
                </Button>
                {managed.slug ? (
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={async () => {
                      const url = academyLoginAbsoluteUrl(
                        managed.slug,
                        SITE_URL
                      );
                      try {
                        await navigator.clipboard.writeText(url);
                        setMessage(
                          `학원 로그인 링크를 복사했습니다: ${url}`
                        );
                      } catch {
                        setInviteHint(`로그인: ${url}`);
                        setMessage("아래 로그인 링크를 복사해 전달하세요.");
                      }
                    }}
                  >
                    로그인 링크 복사
                  </Button>
                ) : null}
              </div>
              {managed.slug ? (
                <p className="text-[11px] text-slate-500">
                  학원 전용 로그인:{" "}
                  <span className="font-mono text-slate-700">
                    {academyLoginAbsoluteUrl(managed.slug, SITE_URL)}
                  </span>
                  {managed.slug ? (
                    <>
                      {" "}
                      · 서브도메인(선택):{" "}
                      <span className="font-mono">
                        https://{managed.slug}.engcore.co.kr/login
                      </span>
                    </>
                  ) : null}
                </p>
              ) : null}
            </div>
          )}

          {manageTab === "admins" && (
            <div className="mt-4 space-y-4">
              <p className="text-xs text-slate-500">
                이 학원의 EngCore Admin(
                <span className="font-mono">/admin</span>)으로 들어갈 계정을
                연결하거나 새로 만듭니다.
              </p>

              {inviteHint && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-emerald-900">
                      관리자 전달용 안내
                    </p>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => void copyInvite()}
                    >
                      복사
                    </Button>
                  </div>
                  <pre className="mt-2 whitespace-pre-wrap text-xs text-emerald-950">
                    {inviteHint}
                  </pre>
                </div>
              )}

              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="ui-table w-full text-sm">
                  <thead>
                    <tr>
                      <th>이름</th>
                      <th>이메일 / 아이디</th>
                      <th>상태</th>
                      <th className="text-right">관리</th>
                    </tr>
                  </thead>
                  <tbody>
                    {adminsLoading && (
                      <tr>
                        <td
                          colSpan={4}
                          className="py-6 text-center text-slate-500"
                        >
                          불러오는 중…
                        </td>
                      </tr>
                    )}
                    {!adminsLoading &&
                      admins.map((a) =>
                        editAdmin?.id === a.id ? (
                          <tr key={a.id} className="bg-brand-50/40">
                            <td colSpan={4}>
                              <div className="grid gap-2 py-1 sm:grid-cols-2 lg:grid-cols-4">
                                <label className="block">
                                  <span className="ui-label">이름</span>
                                  <input
                                    className="ui-input"
                                    value={editAdmin.name}
                                    onChange={(e) => setEditAdmin({ ...editAdmin, name: e.target.value })}
                                  />
                                </label>
                                <label className="block">
                                  <span className="ui-label">아이디</span>
                                  <input
                                    className="ui-input font-mono"
                                    value={editAdmin.username}
                                    onChange={(e) =>
                                      setEditAdmin({
                                        ...editAdmin,
                                        username: e.target.value.toLowerCase().replace(/[^a-z0-9]/g, ""),
                                      })
                                    }
                                    placeholder="영문 소문자·숫자"
                                  />
                                </label>
                                <label className="block">
                                  <span className="ui-label">새 비밀번호 (바꿀 때만)</span>
                                  <input
                                    className="ui-input"
                                    type="text"
                                    autoComplete="new-password"
                                    value={editAdmin.password}
                                    onChange={(e) => setEditAdmin({ ...editAdmin, password: e.target.value })}
                                    placeholder="6자 이상"
                                  />
                                </label>
                                <div className="flex flex-col justify-end gap-2">
                                  <label className="flex items-center gap-2 text-sm text-slate-700">
                                    <input
                                      type="checkbox"
                                      checked={editAdmin.isActive}
                                      onChange={(e) => setEditAdmin({ ...editAdmin, isActive: e.target.checked })}
                                    />
                                    로그인 허용 (활성)
                                  </label>
                                  <div className="flex gap-2">
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => void saveAdmin()}
                                      className="inline-flex h-9 items-center rounded-md bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
                                    >
                                      저장
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => setEditAdmin(null)}
                                      className="inline-flex h-9 items-center rounded-md border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                                    >
                                      취소
                                    </button>
                                  </div>
                                </div>
                              </div>
                            </td>
                          </tr>
                        ) : (
                        <tr key={a.id}>
                          <td className="font-medium">{a.name}</td>
                          <td className="text-xs text-slate-600">
                            {a.email}
                            {a.username ? (
                              <span className="ml-2 font-mono text-slate-400">
                                ({a.username})
                              </span>
                            ) : null}
                          </td>
                          <td>
                            {a.is_active ? (
                              <span className="text-xs text-emerald-700">
                                활성
                              </span>
                            ) : (
                              <span className="text-xs text-slate-400">
                                비활성
                              </span>
                            )}
                          </td>
                          <td className="whitespace-nowrap text-right">
                            <button
                              type="button"
                              disabled={busy || !a.is_active}
                              onClick={() => void enterAcademy(manageId!, managed?.name ?? "이 학원", a.id)}
                              title={a.is_active ? "이 관리자로 들어갑니다" : "비활성 계정으로는 들어갈 수 없어요"}
                              className="rounded-md px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                            >
                              이 계정으로 접속
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => startEditAdmin(a)}
                              className="ml-1 rounded-md px-2.5 py-1 text-xs font-semibold text-brand-700 hover:bg-brand-50 disabled:opacity-50"
                            >
                              수정
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void deleteAdmin(a)}
                              className="ml-1 rounded-md px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                            >
                              삭제
                            </button>
                          </td>
                        </tr>
                        )
                      )}
                    {!adminsLoading && admins.length === 0 && (
                      <tr>
                        <td
                          colSpan={4}
                          className="py-6 text-center text-slate-500"
                        >
                          아직 연결된 학원 관리자가 없습니다.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4">
                  <p className="text-xs font-semibold text-slate-800">
                    기존 계정 연결
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    이미 있는 이메일을 이 학원 admin으로 지정합니다.
                  </p>
                  <label className="mt-3 block text-xs text-slate-600">
                    이메일
                    <input
                      className="ui-input mt-1"
                      value={linkEmail}
                      onChange={(e) => setLinkEmail(e.target.value)}
                      placeholder="admin@example.com"
                    />
                  </label>
                  <Button
                    type="button"
                    className="mt-3"
                    disabled={busy || !linkEmail.includes("@")}
                    onClick={() => void linkAdmin()}
                  >
                    학원 관리자로 연결
                  </Button>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4">
                  <p className="text-xs font-semibold text-slate-800">
                    새 관리자 생성
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    아이디는 영문·숫자만. 생성 후 아래 안내를 복사해 전달하세요.
                  </p>
                  <div className="mt-3 grid gap-2">
                    <input
                      className="ui-input"
                      placeholder="이름"
                      value={createName}
                      onChange={(e) => setCreateName(e.target.value)}
                    />
                    <div>
                      <input
                        className="ui-input font-mono"
                        placeholder="예: jeongmin (영문·숫자)"
                        autoComplete="off"
                        spellCheck={false}
                        value={createUsername}
                        onChange={(e) => setCreateUsername(e.target.value)}
                        onBlur={() =>
                          setCreateUsername((v) =>
                            v.toLowerCase().replace(/[^a-z0-9]/g, "")
                          )
                        }
                      />
                      <p className="mt-1 text-[11px] text-slate-500">
                        영문 소문자·숫자만 (한글·특수문자 불가)
                      </p>
                    </div>
                    <input
                      className="ui-input"
                      type="password"
                      placeholder="비밀번호 (6자 이상)"
                      autoComplete="new-password"
                      value={createPassword}
                      onChange={(e) => setCreatePassword(e.target.value)}
                    />
                  </div>
                  <Button
                    type="button"
                    className="mt-3"
                    disabled={
                      busy ||
                      !createName.trim() ||
                      createUsername.replace(/[^a-zA-Z0-9]/g, "").length <
                        3 ||
                      createPassword.length < 6
                    }
                    onClick={() => void createAdmin()}
                  >
                    관리자 만들기
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
