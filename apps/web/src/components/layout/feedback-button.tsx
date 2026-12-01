"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type ReactElement } from "react";
import { CheckCircle2, LoaderCircle, MessageSquarePlus, Send, X } from "lucide-react";
import { feedbackApi } from "@/lib/api-client";
import type { FeedbackReporterRole, FeedbackType } from "@/types/feedback";

/**
 * Args: required authenticated Student/Teacher role; AppShell keys the component by account.
 * Input: explicit user-entered feedback; sends no route, files or telemetry automatically.
 * Output: header icon and native modal with Java-confirmed success, validation or error state.
 * Errors: failed submissions preserve the draft for retry; no request occurs before submit.
 */
export function FeedbackButton({ role }: { role: FeedbackReporterRole }): ReactElement {
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<FeedbackType>("GENERAL");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const sendingRef = useRef(false);
  const dialogId = useId();
  const titleId = useId();

  useEffect((): void => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  /** Args: none. Input: explicit click. Output: void; opens the form, clearing prior result only. Errors: none. */
  function openForm(): void {
    setSent(false);
    setError(null);
    setOpen(true);
  }

  /** Args: submit event. Input: bounded text fields and role. Output: Promise<void>; saves one report.
   * Errors: shows Java/validation failure without clearing unsent text; concurrent submits are ignored.
   */
  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (sendingRef.current) return;
    sendingRef.current = true;
    setBusy(true);
    setError(null);
    try {
      await feedbackApi.submit(role, { type, title, content });
      setSent(true);
      setTitle("");
      setContent("");
      setType("GENERAL");
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : "Không thể gửi phản hồi. Vui lòng thử lại.");
    } finally {
      sendingRef.current = false;
      setBusy(false);
    }
  }

  return <>
    <button
      type="button"
      onClick={openForm}
      aria-label="Gửi phản hồi hệ thống"
      title="Gửi phản hồi hệ thống"
      aria-haspopup="dialog"
      aria-controls={dialogId}
      className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-slate-200 bg-white p-2.5 text-slate-600 transition hover:border-red-200 hover:bg-red-50 hover:text-red-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
    >
      <MessageSquarePlus className="h-5 w-5" aria-hidden="true" />
      <span className="hidden text-sm font-semibold sm:inline">Phản hồi</span>
    </button>
    <dialog
      id={dialogId}
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(event) => { event.preventDefault(); if (!busy) setOpen(false); }}
      onClose={() => setOpen(false)}
      onClick={(event) => { if (event.target === event.currentTarget && !busy) setOpen(false); }}
      className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/40"
    >
      <div className="p-5 sm:p-6">
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2 id={titleId} className="text-xl font-extrabold">Gửi phản hồi hệ thống</h2>
            <p className="mt-1 text-sm text-slate-500">Báo lỗi hoặc góp ý để quản trị viên tiếp nhận và xử lý.</p>
          </div>
          <button type="button" aria-label="Đóng phản hồi" disabled={busy} onClick={() => setOpen(false)} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-50"><X className="h-5 w-5" aria-hidden="true" /></button>
        </div>
        {sent ? <div className="space-y-5">
          <div role="status" className="flex gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
            <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
            <p>Đã gửi phản hồi cho quản trị viên. Cảm ơn bạn đã góp ý!</p>
          </div>
          <div className="flex justify-end"><button type="button" onClick={() => setOpen(false)} className="rounded-xl bg-red-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-red-700">Hoàn tất</button></div>
        </div> : <form onSubmit={(event) => void submit(event)} className="space-y-4">
          <label className="block text-sm font-semibold">Loại phản hồi
            <select value={type} disabled={busy} onChange={(event) => setType(event.target.value as FeedbackType)} className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-normal focus:border-red-500 focus:outline-none">
              <option value="GENERAL">Phản hồi chung</option>
              <option value="BUG">Báo lỗi hệ thống</option>
              <option value="SUGGESTION">Đề xuất cải tiến</option>
            </select>
          </label>
          <label className="block text-sm font-semibold">Tiêu đề
            <input required maxLength={200} value={title} disabled={busy} onChange={(event) => setTitle(event.target.value)} placeholder="Tóm tắt vấn đề hoặc góp ý" className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2.5 font-normal focus:border-red-500 focus:outline-none" />
          </label>
          <label className="block text-sm font-semibold">Nội dung
            <textarea required rows={5} maxLength={10000} value={content} disabled={busy} onChange={(event) => setContent(event.target.value)} placeholder="Mô tả vấn đề, thao tác gặp lỗi hoặc điều bạn muốn cải thiện..." className="mt-1 block w-full resize-y rounded-xl border border-slate-300 px-3 py-2.5 font-normal focus:border-red-500 focus:outline-none" />
          </label>
          <p className="text-right text-xs text-slate-400">{content.length.toLocaleString("vi-VN")}/10.000 ký tự</p>
          {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <button type="button" disabled={busy} onClick={() => setOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50">Hủy</button>
            <button type="submit" disabled={busy || !title.trim() || !content.trim()} className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-slate-300">
              {busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Send className="h-4 w-4" aria-hidden="true" />}
              {busy ? "Đang gửi..." : "Gửi phản hồi"}
            </button>
          </div>
        </form>}
      </div>
    </dialog>
  </>;
}
