"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { teacherDocApi, teacherLibraryApi } from "@/lib/api-client";
import type { CourseMaterialType, TeacherResourceLibrary } from "@/types/material";
import { ErrorAlert } from "@/components/ui/error-states";
import { FileDropzone } from "@/components/ui/file-dropzone";

/** Args: none. Input: authenticated Teacher, one owned library and a PDF/PPTX with optional 0–10 supporting PDFs for SLIDE_PDF.
 * Output: React.JSX.Element; submits the <=20 MiB bundle through Java, with removable local file previews.
 * Errors: invalid files/bundle limits and API failures appear inline; selection is retained after a failed upload. */
export default function TeacherPrivateDocumentUploadPage(): React.JSX.Element {
  const router = useRouter();
  const [libraries, setLibraries] = useState<TeacherResourceLibrary[]>([]);
  const [libraryId, setLibraryId] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [supportingFiles, setSupportingFiles] = useState<File[]>([]);
  const [materialType, setMaterialType] = useState<CourseMaterialType>("SLIDE_PDF");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileTitle = file?.name.replace(/\.pptx$/i, ".pdf").trim() ?? "";
  const bundleBytes = (file?.size ?? 0) + supportingFiles.reduce((total, item) => total + item.size, 0);
  const bundleTooLarge = bundleBytes > 20 * 1024 * 1024;

  useEffect(() => {
    teacherLibraryApi.list().then((items) => {
      setLibraries(items);
      const requested = new URLSearchParams(window.location.search).get("libraryId");
      const fallback = items.find((item) => item.libraryType === "DEFAULT") ?? items[0];
      setLibraryId(items.some((item) => item.id === requested) ? requested ?? "" : fallback?.id ?? "");
    }).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Không tải được danh sách kho."));
  }, []);

  /** Args: event (required FormEvent<HTMLFormElement>). Input: owned library, normalized filename title (1..200 chars),
   * one nonempty PDF/PPTX and 0–10 supporting PDFs (SLIDE_PDF only), total <=20 MiB. API client revalidates the bundle.
   * Output: Promise<void>; uploads the bundle once through Java then navigates to its library.
   * Errors: validation/API failures appear inline and retain all selected files; busy calls do not submit again. */
  async function upload(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (busy) return;
    if (!libraryId) {
      setError("Hãy tạo và chọn một kho giảng viên trước khi tải tài liệu.");
      return;
    }
    const lowerName = file?.name.toLowerCase() ?? "";
    if (!file || (!lowerName.endsWith(".pdf") && !lowerName.endsWith(".pptx")) || file.size === 0 || file.size > 20 * 1024 * 1024) {
      setError("Hãy chọn một tệp PDF hoặc PPTX không rỗng, tối đa 20 MB.");
      return;
    }
    if (!fileTitle || fileTitle.length > 200) {
      setError("Tên tệp sau khi chuyển sang PDF phải dài từ 1 đến 200 ký tự. Hãy đổi tên tệp trên máy rồi chọn lại.");
      return;
    }
    if (bundleTooLarge) {
      setError("Tổng slide và tài liệu đính kèm tối đa 20 MB. Hãy bỏ bớt tệp trước khi tải lên.");
      return;
    }
    setBusy(true); setError(null);
    try {
      await teacherDocApi.uploadDocument(file, fileTitle, materialType, libraryId || undefined, supportingFiles);
      router.replace(libraryId ? `/teacher/documents/libraries/${encodeURIComponent(libraryId)}` : "/teacher/documents");
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : "Tải tài liệu thất bại.");
    } finally { setBusy(false); }
  }

  return <main className="mx-auto max-w-2xl space-y-5">
    <Link href="/teacher/documents" className="inline-flex rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold">← Kho tài liệu</Link>
    <header className="sr-only"><h1 className="text-2xl font-extrabold text-slate-900">Tải tài liệu từ máy</h1><p className="mt-2 text-sm text-slate-500">Chọn kho giảng viên để lưu tài liệu. Khi tải slide, có thể đính kèm giáo trình để AI Tutor giải thích sâu hơn. Tệp PPTX được tự động chuyển thành PDF.</p></header>
    {error && <ErrorAlert message={error} />}
    <form onSubmit={(event) => void upload(event)} className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <label className="block text-sm font-semibold">Kho giảng viên<select value={libraryId} disabled={busy} onChange={(event) => setLibraryId(event.target.value)} className="mt-2 w-full rounded-xl border border-slate-300 bg-white p-3 font-normal"><option value="">Tài liệu tải lên (mặc định)</option>{libraries.map((item) => <option key={item.id} value={item.id}>{item.name}{item.libraryType === "DEFAULT" ? " · Mặc định" : item.subjectName ? ` · ${item.subjectName}` : ""}</option>)}</select></label>
      <label className="block text-sm font-semibold">Loại tài liệu<select value={materialType} disabled={busy} onChange={(event) => { setMaterialType(event.target.value as CourseMaterialType); setSupportingFiles([]); setError(null); }} className="mt-2 w-full rounded-xl border border-slate-300 bg-white p-3 font-normal"><option value="SLIDE_PDF">Slide PDF — nguồn chính của AI Tutor</option><option value="REFERENCE_PDF">Tài liệu tham khảo — chỉ tải xuống</option></select></label>
      <FileDropzone label="Tài liệu — PDF hoặc PPTX" hint="Chọn 1 tệp PDF có lớp văn bản hoặc PPTX, tối đa 20 MB."
        accept="application/pdf,.pdf,application/vnd.openxmlformats-officedocument.presentationml.presentation,.pptx"
        extensions={[".pdf", ".pptx"]} files={file ? [file] : []} onChange={(items) => setFile(items[0] ?? null)} disabled={busy} />
      {file && <p className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-700">Tên tài liệu sẽ dùng tên tệp PDF: <strong className="break-all text-slate-900">{fileTitle}</strong></p>}
      {materialType === "SLIDE_PDF" && <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/50 p-4">
        <FileDropzone label="Giáo trình/tài liệu hỗ trợ đính kèm (không bắt buộc)"
          hint="Tài liệu phục vụ cho hỏi đáp slide. AI Tutor tìm thêm trong các tài liệu này khi slide chưa đủ thông tin. Chọn tối đa 10 PDF có lớp văn bản; tài liệu đã xử lý xong sẽ được công bố cùng slide vào lớp."
          accept="application/pdf,.pdf" extensions={[".pdf"]} maxFiles={10}
          files={supportingFiles} onChange={setSupportingFiles} disabled={busy} />
        <p className="text-xs text-slate-500">Đã chọn {supportingFiles.length}/10 tài liệu hỗ trợ.</p>
      </div>}
      <p role="status" className={`rounded-xl px-4 py-3 text-sm ${bundleTooLarge ? "bg-red-50 font-semibold text-red-700" : "bg-slate-50 text-slate-600"}`}>
        Tổng dung lượng: {(bundleBytes / 1024 / 1024).toFixed(2)} / 20 MB{bundleTooLarge ? " — vượt giới hạn, hãy bỏ bớt tệp." : " (tệp chính và tài liệu đính kèm)."}
      </p>
      <p className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs leading-5 text-blue-800">Nếu chọn PPTX: tải lên → chuyển PDF tự động → kiểm tra lớp văn bản → lưu vào kho đã chọn. Hệ thống không giữ tệp PPTX gốc.</p>
      <div className="flex justify-end gap-2"><Link href="/teacher/documents" className="rounded-xl border border-slate-300 px-4 py-2 text-sm">Hủy</Link><button type="submit" disabled={busy || bundleTooLarge} className="rounded-xl bg-red-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{busy ? "Đang tải và xử lý..." : "Tải lên và thêm vào kho"}</button></div>
    </form>
  </main>;
}
