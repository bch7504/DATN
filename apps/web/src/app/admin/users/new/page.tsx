"use client";

import { useEffect, useState, type FormEvent, type ReactElement } from "react";
import Link from "next/link";
import { ArrowLeft, Eye, EyeOff, GraduationCap, ShieldCheck, UserRoundPlus } from "lucide-react";
import { adminApi, catalogApi } from "@/lib/api-client";
import type { Subject } from "@/types/course-offering";
import type { AdminUser } from "@/types/admin";
import { AdminHeader, adminErrorMessage, adminInput, adminPrimaryButton, adminSecondaryButton } from "@/components/admin/admin-ui";

/** Args: none. Input: Admin-entered identity, initial password and ACTIVE Java subject catalog.
 * Output: real TEACHER account confirmation; errors: loading/validation/API inline, no fake success. */
export default function NewTeacherPage(): ReactElement {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState<AdminUser | null>(null);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [aiEnabled, setAiEnabled] = useState(false);
  const [subjectId, setSubjectId] = useState("");
  useEffect(() => {
    let active = true;
    catalogApi.getSubjects().then(items => { if(active) setSubjects(items.filter(item => item.status === "ACTIVE")); })
      .catch((cause: unknown) => { if(active) setError(adminErrorMessage(cause)); })
      .finally(() => { if(active) setLoading(false); });
    return () => { active=false; };
  }, []);
  /** Args: form event. Input: validated account and one subject. Output: Promise<void>, confirmation and cleared password.
   * Errors: UTF-8 password limit or Java validation/duplicate/permission errors appear inline. */
  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();setError("");
    if(new TextEncoder().encode(password).length>72) { setError("Mật khẩu tối đa 72 byte UTF-8.");return; }
    setBusy(true);
    try {
      const loginEmail=email.trim().toLowerCase();
      setCreated(await adminApi.createTeacher({ fullName:fullName.trim(),email:loginEmail,username:loginEmail,password,subjectId,aiEnabled }));
      setPassword("");
      setShowPassword(false);
    } catch(cause: unknown) { setError(adminErrorMessage(cause)); }
    finally { setBusy(false); }
  }
  return <main className="mx-auto max-w-4xl space-y-6">
    <Link href="/admin/users" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-red-700"><ArrowLeft className="h-4 w-4" />Danh sách tài khoản</Link>
    <AdminHeader title="Tạo tài khoản giảng viên" description="Nhập thông tin đăng nhập, phân công môn học và cấp quyền sử dụng AI." />
    {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    {loading ? <p role="status">Đang tải môn học...</p> : created ? <section role="status" className="space-y-3 rounded-2xl border border-green-200 bg-white p-5">
      <h2 className="font-bold">Đã tạo tài khoản Giảng viên</h2><p>{created.fullName} · {created.username}</p>
      <p>Môn phụ trách: {created.subjectName}</p><p className="text-sm text-slate-500">Giảng viên đăng nhập bằng tài khoản vừa cấp và mật khẩu ban đầu.</p>
      <Link href="/admin/users?role=TEACHER" className={adminPrimaryButton}>Xem danh sách Giảng viên</Link>
    </section> : <form onSubmit={event => void submit(event)} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <fieldset disabled={busy} className="space-y-7 p-5 sm:p-7">
        <section className="space-y-4">
          <h2 className="flex items-center gap-2 border-b border-slate-100 pb-3 font-bold text-slate-900"><UserRoundPlus className="h-5 w-5 text-red-600" />Thông tin tài khoản</h2>
          <div className="grid gap-5 sm:grid-cols-2">
            <label className="block text-sm font-semibold text-slate-700">Họ và tên <span className="text-red-600">*</span><input name="fullName" required maxLength={100} value={fullName} onChange={event=>setFullName(event.target.value)} placeholder="Nhập họ và tên giảng viên" className={`mt-2 ${adminInput}`} autoComplete="name" /></label>
            <label className="block text-sm font-semibold text-slate-700">Email đăng nhập <span className="text-red-600">*</span><input name="email" required type="email" maxLength={254} value={email} onChange={event=>setEmail(event.target.value)} placeholder="giangvien@ptit.edu.vn" className={`mt-2 ${adminInput}`} autoComplete="off" /><span className="mt-1.5 block text-xs font-normal text-slate-500">Email này cũng là tên đăng nhập.</span></label>
          </div>
          <div className="max-w-md"><label htmlFor="teacher-password" className="block text-sm font-semibold text-slate-700">Mật khẩu ban đầu <span className="text-red-600">*</span></label><div className="relative mt-2"><input id="teacher-password" name="password" required type={showPassword ? "text" : "password"} minLength={8} maxLength={72} value={password} onChange={event=>setPassword(event.target.value)} placeholder="Nhập mật khẩu ban đầu" className={`${adminInput} pr-12`} autoComplete="new-password" /><button type="button" onClick={()=>setShowPassword(value=>!value)} aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"} aria-pressed={showPassword} className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-slate-500 hover:text-slate-800">{showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button></div><p className="mt-1.5 text-xs text-slate-500">Ít nhất 8 ký tự, tối đa 72 byte UTF-8.</p></div>
        </section>
        <section className="space-y-4">
          <h2 className="flex items-center gap-2 border-b border-slate-100 pb-3 font-bold text-slate-900"><GraduationCap className="h-5 w-5 text-red-600" />Phân công giảng dạy</h2>
          <label className="block text-sm font-semibold text-slate-700">Môn phụ trách <span className="text-red-600">*</span><select name="subjectId" required value={subjectId} onChange={event=>setSubjectId(event.target.value)} className={`mt-2 ${adminInput}`}><option value="">Chọn một môn học</option>{subjects.map(subject=><option key={subject.id} value={subject.id}>{subject.code} · {subject.name}</option>)}</select></label>
          <p className="text-xs leading-5 text-slate-500">Giảng viên được gửi yêu cầu mở các nhóm lớp thuộc môn này. Lớp chỉ hoạt động sau khi quản trị viên duyệt.</p>
          {!subjects.length && <p className="text-sm text-amber-700">Chưa có môn hoạt động. <Link href="/admin/catalog/subjects/new" className="font-semibold underline">Thêm môn học</Link> trước khi cấp tài khoản.</p>}
        </section>
        <section className="space-y-4">
          <h2 className="flex items-center gap-2 border-b border-slate-100 pb-3 font-bold text-slate-900"><ShieldCheck className="h-5 w-5 text-red-600" />Quyền sử dụng AI</h2>
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4"><input name="aiEnabled" type="checkbox" checked={aiEnabled} onChange={event=>setAiEnabled(event.target.checked)} className="mt-1 h-4 w-4 accent-red-600" /><span><span className="block text-sm font-bold text-slate-800">Cho phép sử dụng AI</span><span className="mt-1 block text-xs leading-5 text-slate-500">Cho phép tạo và tạo lại bài trắc nghiệm bằng AI. Có thể thay đổi sau tại phần chỉnh sửa người dùng.</span></span></label>
        </section>
      </fieldset>
      <div className="flex flex-wrap justify-end gap-3 border-t border-slate-100 bg-slate-50/70 px-5 py-4 sm:px-7">{!busy && <Link href="/admin/users" className={adminSecondaryButton}>Hủy</Link>}<button disabled={busy || !subjects.length} className={adminPrimaryButton}><UserRoundPlus className="mr-2 inline h-4 w-4" />{busy ? "Đang tạo..." : "Tạo tài khoản giảng viên"}</button></div>
    </form>}
  </main>;
}
