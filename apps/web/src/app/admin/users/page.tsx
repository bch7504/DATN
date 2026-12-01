"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { adminApi } from "@/lib/api-client";
import type { AdminPage, AdminUser, AdminUserRole, AdminUserStatus } from "@/types/admin";
import { AdminHeader, adminLabel, AdminPagination, AdminStatus, adminDate, adminErrorMessage, adminInput, adminPrimaryButton, adminSecondaryButton, adminTable, adminTd, adminTh } from "@/components/admin/admin-ui";
import { ErrorAlert } from "@/components/ui/error-states";
import { LoadingSpinner } from "@/components/ui/loading-states";
import { EmptyState } from "@/components/ui/empty-state";

const roles: AdminUserRole[] = ["STUDENT", "TEACHER", "ADMIN"];
const statuses: AdminUserStatus[] = ["ACTIVE", "LOCKED"];

/** Args: none. Input: paginated Admin User API; filters from URL or controls.
 * Output: scrollable account table and links to status/AI editor. Errors: inline; Java enforces permissions. */
export default function AdminUsersPage(): React.JSX.Element {
  const [ready, setReady] = useState(false);
  const [role, setRole] = useState<AdminUserRole | "ALL">("ALL");
  const [status, setStatus] = useState<AdminUserStatus | "ALL">("ALL");
  const [page, setPage] = useState(0);
  const [data, setData] = useState<AdminPage<AdminUser> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const queryRole = new URLSearchParams(window.location.search).get("role");
    if (roles.includes(queryRole as AdminUserRole)) setRole(queryRole as AdminUserRole);
    setReady(true);
  }, []);

  useEffect((): (() => void) => {
    if (!ready) return (): void => {};
    let active = true;
    adminApi.getUsers(page, 20, role === "ALL" ? undefined : role, status === "ALL" ? undefined : status)
      .then((result) => { if (active) { setData(result); setError(null); } })
      .catch((cause: unknown) => { if (active) setError(adminErrorMessage(cause)); })
      .finally(() => { if (active) setLoading(false); });
    return (): void => { active = false; };
  }, [ready, role, status, page, reload]);

  return <div className="min-w-0 space-y-5">
    <AdminHeader title="Người dùng & Vai trò" description="Cấp tài khoản giảng viên, quản lý trạng thái và quyền sử dụng AI." action={<Link href="/admin/users/new" className={adminPrimaryButton}>+ Tạo tài khoản Giảng viên</Link>} />
    <div className="flex flex-wrap gap-3 rounded-2xl border border-slate-200 bg-white p-4">
      <label className="min-w-44 flex-1 text-xs font-semibold text-slate-600">Vai trò<select value={role} onChange={(event) => { setRole(event.target.value as AdminUserRole | "ALL"); setPage(0); setLoading(true); }} className={`mt-1 ${adminInput}`}><option value="ALL">Tất cả</option>{roles.map((item) => <option key={item} value={item}>{adminLabel(item)}</option>)}</select></label>
      <label className="min-w-44 flex-1 text-xs font-semibold text-slate-600">Trạng thái<select value={status} onChange={(event) => { setStatus(event.target.value as AdminUserStatus | "ALL"); setPage(0); setLoading(true); }} className={`mt-1 ${adminInput}`}><option value="ALL">Tất cả</option>{statuses.map((item) => <option key={item} value={item}>{adminLabel(item)}</option>)}</select></label>
    </div>
    {error && <ErrorAlert message={error} onRetry={() => { setError(null); setLoading(true); setReload((value) => value + 1); }} />}
    {loading && !error ? <div className="py-12"><LoadingSpinner size="lg" text="Đang tải người dùng..." /></div> : !error && data && (data.items.length === 0 ? <EmptyState title="Chưa có tài khoản phù hợp" description="Thử đổi bộ lọc để xem tài khoản khác." /> :
      <div role="region" aria-label="Danh sách người dùng" tabIndex={0} className="max-w-full overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm focus-visible:outline-2 focus-visible:outline-red-600">
        <table className={`${adminTable} min-w-[1200px]`}>
          <thead><tr>{["Họ tên", "Email / Tài khoản", "Vai trò", "Môn phụ trách", "Trạng thái", "Quyền AI", "Tạo lúc", "Thao tác"].map(heading => <th className={`${adminTh} whitespace-nowrap`} key={heading}>{heading}</th>)}</tr></thead>
          <tbody>{data.items.map(user => <tr key={user.id}>
            <td className={`${adminTd} min-w-44 align-middle`}><div className="max-w-56 break-words font-medium">{user.fullName || "—"}</div></td>
            <td className={`${adminTd} min-w-64 align-middle`}><div className="max-w-80 break-all" title={user.email}>{user.email}</div>{user.username !== user.email && <div className="mt-1 max-w-80 break-all text-xs text-slate-400">{user.username}</div>}</td>
            <td className={`${adminTd} whitespace-nowrap align-middle`}>{adminLabel(user.role)}</td>
            <td className={`${adminTd} min-w-36 align-middle`}><div className="max-w-56 break-words">{user.subjectName || "—"}</div></td>
            <td className={`${adminTd} whitespace-nowrap align-middle`}><AdminStatus status={user.status} /></td>
            <td className={`${adminTd} whitespace-nowrap align-middle`}>{user.role === "ADMIN" ? <span className="text-slate-400">—</span> : <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${user.aiEnabled ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>{user.aiEnabled ? "Được sử dụng" : "Chưa cấp quyền"}</span>}</td>
            <td className={`${adminTd} whitespace-nowrap align-middle`}><time dateTime={user.createdAt}>{adminDate(user.createdAt)}</time></td>
            <td className={`${adminTd} whitespace-nowrap align-middle`}><Link href={`/admin/users/${encodeURIComponent(user.id)}/edit?page=${page}`} className={`${adminSecondaryButton} inline-flex shrink-0 items-center justify-center whitespace-nowrap`}>Chỉnh sửa</Link></td>
          </tr>)}</tbody>
        </table>
      </div>)}
    {data && !error && !loading && <AdminPagination page={data.page} totalPages={data.totalPages} totalItems={data.totalItems} onChange={(next) => { setPage(next); setLoading(true); }} />}

  </div>;
}
