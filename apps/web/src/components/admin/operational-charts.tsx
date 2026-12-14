import React from "react";
import type { AdminDashboard } from "@/types/admin";

/** Args: actual Java operational aggregates. Input: Admin-authorized metadata only.
 * Output: read-only account-distribution and activity charts, including zero counts.
 * Errors: none for the existing AdminDashboard contract; no API calls or navigation. */
export function OperationalCharts({ data }: { data: AdminDashboard }): React.JSX.Element {
  const roles = [
    { label: "Sinh viên", value: data.students, color: "#d71920" },
    { label: "Giảng viên", value: data.teachers, color: "#f4c300" },
    { label: "Quản trị viên", value: Math.max(0, data.users - data.students - data.teachers), color: "#334155" },
  ];
  const activity = [
    { label: "Lớp đang mở", value: data.activeOfferings, unit: "lớp", color: "bg-red-600" },
    { label: "Học liệu đã công bố", value: data.publishedDocuments, unit: "tài liệu", color: "bg-slate-600" },
    { label: "Yêu cầu tham gia chờ duyệt", value: data.pendingEnrollments, unit: "yêu cầu", color: "bg-amber-500" },
    { label: "Phản hồi chưa xử lý", value: data.openFeedbackReports, unit: "phản hồi", color: "bg-rose-400" },
  ];
  const maximum = Math.max(1, ...activity.map((item) => item.value));

  return <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
    <section aria-labelledby="user-distribution-title" className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h3 id="user-distribution-title" className="font-bold text-slate-900">Cơ cấu người dùng</h3>
      <p className="mt-1 text-sm text-slate-500">Số lượng và tỷ lệ tài khoản theo vai trò.</p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-6">
        <div className="relative h-48 w-48 shrink-0">
          <svg viewBox="0 0 160 160" className="h-full w-full -rotate-90" role="img" aria-label={data.users ? roles.map((item) => `${item.label}: ${item.value}`).join(", ") : "Chưa có người dùng"}>
            <circle cx="80" cy="80" r="62" fill="none" stroke="#f1f5f9" strokeWidth="20" />
            {roles.map((item, index) => {
              const percent = data.users ? item.value / data.users * 100 : 0;
              const offset = data.users ? roles.slice(0, index).reduce((sum, role) => sum + role.value, 0) / data.users * 100 : 0;
              return <circle key={item.label} cx="80" cy="80" r="62" fill="none" stroke={item.color} strokeWidth="20" pathLength="100" strokeDasharray={`${percent} ${100 - percent}`} strokeDashoffset={-offset}><title>{item.label}: {item.value.toLocaleString("vi-VN")}</title></circle>;
            })}
          </svg>
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"><strong className="max-w-32 break-words text-center text-3xl font-extrabold tabular-nums text-slate-900">{data.users.toLocaleString("vi-VN")}</strong><span className="mt-1 text-xs text-slate-500">tổng người dùng</span></div>
        </div>
        <ul className="min-w-40 flex-1 space-y-4">{roles.map((item) => <li key={item.label} className="flex items-center justify-between gap-3"><span className="flex items-center gap-2 text-sm text-slate-600"><span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />{item.label}</span><span className="shrink-0 text-right"><strong className="tabular-nums text-slate-900">{item.value.toLocaleString("vi-VN")}</strong><span className="ml-2 text-xs tabular-nums text-slate-400">{data.users ? (item.value / data.users * 100).toFixed(1) : "0"}%</span></span></li>)}</ul>
      </div>
    </section>
    <section aria-labelledby="operational-activity-title" className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h3 id="operational-activity-title" className="font-bold text-slate-900">Lớp học, học liệu &amp; yêu cầu</h3>
      <p className="mt-1 text-sm text-slate-500">Số lượng hiện tại của từng chỉ số vận hành.</p>
      <ul className="mt-7 space-y-6">{activity.map((item) => <li key={item.label}>
        <div className="mb-2 flex items-start justify-between gap-4 text-sm"><span className="text-slate-600">{item.label}</span><span className="shrink-0 font-bold tabular-nums text-slate-900">{item.value.toLocaleString("vi-VN")} <span className="text-xs font-normal text-slate-400">{item.unit}</span></span></div>
        <div className="h-3 overflow-hidden rounded-full bg-slate-100" role="img" aria-label={`${item.label}: ${item.value} ${item.unit}`}><div className={`h-full rounded-full ${item.color}`} style={{ width: `${item.value / maximum * 100}%` }} /></div>
      </li>)}</ul>
    </section>
  </div>;
}
