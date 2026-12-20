"use client";

import { useCallback, useEffect, useMemo, useState, type ReactElement } from "react";
import { useParams, useRouter } from "next/navigation";
import { adminApi } from "@/lib/api-client";
import type { AdminOffering } from "@/types/admin";
import { AdminConfirmDialog, AdminHeader, AdminStatus, adminDate, adminErrorMessage, adminSecondaryButton } from "@/components/admin/admin-ui";
import { ErrorAlert } from "@/components/ui/error-states";
import { LoadingSpinner } from "@/components/ui/loading-states";
import { usePageBreadcrumbs } from "@/context/page-breadcrumb-context";

/** Args: none. Input: offeringId route segment and authorized Admin API. Output: standalone class detail and control screen. Errors: shown in-page. */
export default function AdminCourseOfferingDetailPage(): ReactElement {
  const { offeringId } = useParams<{ offeringId: string }>();
  const router = useRouter();
  const [offering, setOffering] = useState<AdminOffering | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [action, setAction] = useState<"lock" | "archive" | "delete" | "reopen" | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const currentClassCode = offering?.id === offeringId ? offering.code : null;
  const breadcrumbs = useMemo(
    () => currentClassCode ? ["Giám sát lớp học phần", `Lớp ${currentClassCode}`] : null,
    [currentClassCode],
  );
  usePageBreadcrumbs(breadcrumbs);

  /** Args: none. Input: class ID and authorized Admin API. Output: Promise<void>; loads class metadata. Errors: displays API failure. */
  const load = useCallback(async (): Promise<void> => {
    setLoading(true);
    try { setOffering(await adminApi.getCourseOffering(offeringId)); setError(""); }
    catch (cause) { setError(adminErrorMessage(cause)); }
    finally { setLoading(false); }
  }, [offeringId]);
  useEffect(() => { void load(); }, [load]);

  /** Args: none. Input: confirmed lock/archive/delete and current class. Output: Promise<void>;
   * refreshes transitions or returns to list after DELETE 204. Errors: retains dialog and shows Java failure. */
  async function runAction(): Promise<void> {
    if (!offering || !action) return;
    setBusy(true); setActionError(null);
    try {
      if (action === "lock") await adminApi.lockOffering(offering.id);
      else if (action === "archive") await adminApi.archiveOffering(offering.id);
      else if (action === "reopen") await adminApi.reopenOffering(offering.id);
      else await adminApi.deleteOffering(offering.id);
      setAction(null);
      if (action === "delete") { setOffering(null); router.replace("/admin/course-offerings"); }
      else await load();
    } catch (cause) { setActionError(adminErrorMessage(cause)); }
    finally { setBusy(false); }
  }

  return <main className="mx-auto max-w-3xl space-y-5">
    <AdminHeader title={currentClassCode ? `Lớp ${currentClassCode}` : "Lớp học phần"} description="Thông tin lớp và trạng thái quản lý." />
    {error && <ErrorAlert message={error} onRetry={() => void load()} />}
    {loading && <LoadingSpinner size="lg" text="Đang tải lớp học phần..." />}
    {!loading && offering && <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3"><div><p className="text-sm font-bold text-red-700">{offering.code}</p><h2 className="text-xl font-bold text-slate-900">{offering.name}</h2></div><AdminStatus status={offering.status} /></div>
      <dl className="grid gap-4 text-sm sm:grid-cols-2"><div><dt className="text-slate-500">Môn học</dt><dd>{offering.subjectCode}</dd></div><div><dt className="text-slate-500">Học kỳ</dt><dd>{offering.semesterCode}</dd></div><div><dt className="text-slate-500">Giảng viên</dt><dd>{offering.teacherName}</dd></div><div><dt className="text-slate-500">Sinh viên đã duyệt</dt><dd>{offering.approvedStudents}</dd></div><div><dt className="text-slate-500">Tạo lúc</dt><dd>{adminDate(offering.createdAt)}</dd></div></dl>
      <div className="mt-6 flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">{offering.status !== "ACTIVE" && <button type="button" onClick={() => setAction("reopen")} className={adminSecondaryButton}>Mở lại lớp</button>}{offering.status === "ACTIVE" && <><button type="button" onClick={() => setAction("lock")} className={adminSecondaryButton}>Khóa lớp</button><button type="button" onClick={() => setAction("archive")} className={adminSecondaryButton}>Lưu trữ</button></>}<button type="button" onClick={() => setAction("delete")} className={`${adminSecondaryButton} border-red-200 text-red-700`}>Xóa lớp</button></div>
    </section>}
    {action && offering && <AdminConfirmDialog title={action === "reopen" ? "Mở lại lớp học phần?" : action === "delete" ? "Xóa lớp học phần?" : action === "lock" ? "Khóa lớp học phần?" : "Lưu trữ lớp học phần?"} message={action === "reopen" ? `Lớp ${offering.code} sẽ hoạt động trở lại. Mã tham gia vẫn tắt cho đến khi giảng viên bật lại.` : action === "delete" ? `Lớp ${offering.code} sẽ bị xóa khỏi giao diện của giảng viên và sinh viên, mã tham gia bị tắt. Lịch sử bài nộp, điểm và tài liệu gốc của giảng viên vẫn được giữ lại.` : `Lớp ${offering.code} sẽ chuyển khỏi trạng thái đang mở; mã tham gia bị tắt.`} confirmLabel={action === "reopen" ? "Mở lại lớp" : action === "delete" ? "Xóa lớp" : action === "lock" ? "Khóa lớp" : "Lưu trữ lớp"} onCancel={() => setAction(null)} onConfirm={() => void runAction()} busy={busy} error={actionError} />}
  </main>;
}
