"use client";

import { useEffect, useState, type FormEvent, type ReactElement } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { adminApi } from "@/lib/api-client";
import { findAdminRecord } from "@/lib/admin-detail";
import type { AdminUser, AdminUserStatus } from "@/types/admin";
import { AdminHeader, adminLabel, adminErrorMessage, adminInput, adminPrimaryButton, adminSecondaryButton } from "@/components/admin/admin-ui";
import { ErrorAlert } from "@/components/ui/error-states";
import { LoadingSpinner } from "@/components/ui/loading-states";

/** Args: none. Input: userId route segment and authorized Admin API. Output: dedicated account editor. Errors: API and missing-record errors appear in-page. */
export default function AdminUserEditPage(): ReactElement {
  const { userId } = useParams<{ userId: string }>();
  const [user, setUser] = useState<AdminUser | null>(null);
  const [status, setStatus] = useState<AdminUserStatus>("ACTIVE");
  const [aiEnabled, setAiEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    let active = true;
    const preferredPage = Math.max(0, Number.parseInt(new URLSearchParams(window.location.search).get("page") ?? "0", 10) || 0);
    findAdminRecord(userId, (page) => adminApi.getUsers(page, 20), preferredPage)
      .then((record) => {
        if (!active) return;
        setUser(record);
        if (record) { setStatus(record.status); setAiEnabled(record.aiEnabled === true); }
        else setError("Không tìm thấy tài khoản.");
      })
      .catch((cause: unknown) => { if (active) setError(adminErrorMessage(cause)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [userId]);

  /** Args: form event. Input: status and Student/Teacher AI grant, authorized Admin.
   * Output: Promise<void>; persists settings through Java. Errors: validation/RBAC inline, no success on failure. */
  async function save(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!user) return;
    setBusy(true); setError(null); setSuccess(false);
    try { setUser(await adminApi.updateUser(user.id, { status, ...(user.role !== "ADMIN" ? {aiEnabled} : {}) })); setSuccess(true); }
    catch (cause: unknown) { setError(adminErrorMessage(cause)); }
    finally { setBusy(false); }
  }

  return <main className="mx-auto max-w-2xl space-y-5">
    <Link href="/admin/users" className={adminSecondaryButton}>← Danh sách tài khoản</Link>
    <AdminHeader title="Chỉnh sửa tài khoản" description="Quản lý trạng thái và quyền sử dụng AI của tài khoản." />
    {loading && <LoadingSpinner size="lg" text="Đang tải tài khoản..." />}
    {error && <ErrorAlert message={error} />}
    {success && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">Đã cập nhật tài khoản.</p>}
    {!loading && user && <form onSubmit={(event) => void save(event)} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="border-b border-slate-100 pb-4"><h2 className="break-words font-bold text-slate-900">{user.fullName || user.username}</h2><p className="mt-1 break-all text-sm text-slate-500">{user.email}</p></div>
      <p className="text-sm text-slate-600">Vai trò: {adminLabel(user.role)}{user.subjectName ? ` · Môn phụ trách: ${user.subjectName}` : ""}</p>
      <label className="block text-sm font-semibold text-slate-700">Trạng thái<select disabled={busy} value={status} onChange={(event) => setStatus(event.target.value as AdminUserStatus)} className={`mt-1 ${adminInput}`}><option value="ACTIVE">Đang hoạt động</option><option value="LOCKED">Đã khóa</option></select></label>
      <p className="text-xs text-slate-500">Đổi trạng thái sẽ thu hồi phiên đăng nhập hiện tại của tài khoản này.</p>
      {user.role !== "ADMIN" && <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
        <input type="checkbox" checked={aiEnabled} disabled={busy} onChange={event => setAiEnabled(event.target.checked)} className="mt-1 h-4 w-4 accent-red-600" />
        <span><span className="block text-sm font-bold text-slate-800">Cho phép sử dụng AI</span><span className="mt-1 block text-xs leading-5 text-slate-500">{user.role === "TEACHER" ? "Tạo và tạo lại bài trắc nghiệm bằng AI." : "Hỏi đáp, tóm tắt tài liệu, trợ giảng AI và tạo bài trắc nghiệm."} Tắt quyền AI vẫn cho phép xem tài liệu và làm bài tập. Thay đổi có hiệu lực ở lần gọi AI tiếp theo.</span></span>
      </label>}
      <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4"><Link href="/admin/users" className={adminSecondaryButton}>Về danh sách</Link><button disabled={busy} className={adminPrimaryButton}>{busy ? "Đang lưu..." : "Lưu thay đổi"}</button></div>
    </form>}
  </main>;
}
