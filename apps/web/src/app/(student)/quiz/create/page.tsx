"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactElement } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Sparkles, FileText, Search } from "lucide-react";
import { personalDocApi, quizApi } from "@/lib/api-client";
import type { PersonalDocument } from "@/types/material";
import { ErrorAlert } from "@/components/ui/error-states";
import { LoadingSpinner } from "@/components/ui/loading-states";

/** Args: none. Input: owner READY PDFs and Student prompt. Output: dedicated generation form; successful creation opens the persisted draft route. Errors: shown inline. */
export default function StudentQuizCreatePage(): ReactElement {
  const router = useRouter();
  const [documents, setDocuments] = useState<PersonalDocument[]>([]);
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);
  const [prompt, setPrompt] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stopped, setStopped] = useState(false);
  const pending = useRef<AbortController | null>(null);
  const operation = useRef<{ fingerprint: string; key: string } | null>(null);
  useEffect(() => {
    let active = true;
    personalDocApi.getDocuments()
      .then((items) => { if (active) setDocuments(items.filter((item) => item.status === "READY")); })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : "Không tải được tài liệu nguồn."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; pending.current?.abort(); pending.current = null; };
  }, []);

  /** Args: required READY document ID. Input: current owner source selection. Output: void; toggles up to ten documents. Errors: displays selection limit. */
  function toggleDocument(id: string): void {
    if (pending.current) return;
    if (selectedDocIds.includes(id)) setSelectedDocIds((current) => current.filter((value) => value !== id));
    else if (selectedDocIds.length >= 10) setError("Chỉ được chọn tối đa 10 tài liệu nguồn.");
    else setSelectedDocIds((current) => [...current, id]);
  }

  /** Args: submit event. Input: 1–10 READY PDFs and trimmed prompt, 1–500 chars. Output: Promise<void>; one pending POST, same key on unchanged retries. Errors: retains inputs; abort only stops browser waiting. */
  async function handleGenerate(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (pending.current) return;
    if (!selectedDocIds.length || !prompt.trim()) { setError("Hãy chọn tài liệu nguồn và nhập yêu cầu sinh Quiz."); return; }
    const request = { prompt: prompt.trim(), sourceDocumentIds: [...selectedDocIds] };
    const fingerprint = JSON.stringify({ ...request, sourceDocumentIds: [...selectedDocIds].sort() });
    if (operation.current?.fingerprint !== fingerprint) operation.current = { fingerprint, key: crypto.randomUUID() };
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true); setStopped(false); setError(null);
    try {
      const draft = await quizApi.createDraft(request, { signal: controller.signal, idempotencyKey: operation.current.key });
      if (!controller.signal.aborted && pending.current === controller) router.push(`/quiz/drafts/${encodeURIComponent(draft.id)}`);
    } catch (cause) {
      if (!controller.signal.aborted && pending.current === controller) setError(cause instanceof Error ? cause.message : "Không thể sinh Quiz.");
    } finally {
      if (pending.current === controller) { pending.current = null; setBusy(false); }
    }
  }

  /** Args: none. Input: pending request. Output: void; stops browser waiting and retains retry key. Errors: none; Java may continue processing. */
  function stopWaiting(): void {
    pending.current?.abort(); pending.current = null; setBusy(false); setStopped(true);
  }

  const filtered = documents.filter((item) => `${item.title} ${item.fileName}`.toLocaleLowerCase().includes(search.toLocaleLowerCase()));
  return <main data-fixed-workspace className="flex h-full min-h-0 flex-col gap-4 overflow-hidden">
    <Link href="/review" className="inline-flex shrink-0 self-start rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold">← Ôn tập & Quiz</Link>
    <header className="shrink-0"><h1 className="text-2xl font-extrabold text-slate-900">Sinh đề thi trắc nghiệm AI</h1><p className="mt-2 text-sm text-slate-500">Chọn PDF cá nhân và nhập yêu cầu. Bạn sẽ duyệt bộ câu hỏi trước khi chấp nhận vào kho ôn tập.</p></header>
    {error && <div className="max-h-32 shrink-0 overflow-y-auto"><ErrorAlert message={error} onRetry={() => setError(null)} /></div>}
    {loading ? <LoadingSpinner text="Đang tải tài liệu nguồn..." /> : <form aria-label="Yêu cầu sinh Quiz" onSubmit={(event) => void handleGenerate(event)} className="grid min-h-0 flex-1 gap-4 overflow-y-auto overscroll-contain lg:grid-cols-2 lg:overflow-hidden">
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain"><label htmlFor="quiz-prompt" className="block font-bold text-slate-800">1. Yêu cầu sinh bộ câu hỏi</label><textarea id="quiz-prompt" required disabled={busy} rows={6} maxLength={500} value={prompt} onChange={(event) => setPrompt(event.target.value)} placeholder="Ví dụ: Tạo 10 câu hỏi mức độ vận dụng về hệ nhị phân, kèm đáp án và giải thích..." className="w-full rounded-xl border border-slate-300 p-3 text-sm" /><p className="text-right text-xs text-slate-400">{prompt.length}/500</p><p className="rounded-xl bg-red-50 p-3 text-xs leading-5 text-slate-600">Mỗi câu có 4 lựa chọn, một đáp án đúng và giải thích dựa trên PDF đã chọn.</p><button type="submit" disabled={busy || !selectedDocIds.length || !prompt.trim()} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-3 text-sm font-bold text-white disabled:opacity-50"><Sparkles className="h-4 w-4" />{busy ? "Đang sinh bộ câu hỏi..." : "Sinh bản nháp Quiz"}</button>{busy && <div className="space-y-3"><p role="status" className="text-sm text-slate-600">AI đang xử lý tài liệu và sinh bộ câu hỏi. Kết quả sẽ tự mở khi hoàn tất.</p><button type="button" onClick={stopWaiting} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold">Dừng chờ</button></div>}{stopped && <p role="status" className="text-sm text-slate-600">Đã dừng chờ. Máy chủ có thể vẫn đang xử lý; gửi lại cùng yêu cầu sẽ dùng lại thao tác trước.</p>}</section>
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain"><h2 className="font-bold text-slate-800">2. Chọn tài liệu PDF nguồn ({selectedDocIds.length}/10)</h2><label className="flex items-center gap-2 rounded-xl border border-slate-300 px-3"><Search className="h-4 w-4 text-slate-400" /><input aria-label="Tìm tài liệu nguồn" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tìm theo tên tài liệu..." className="w-full py-2.5 text-sm outline-none" /></label>{!documents.length && <p className="text-sm text-slate-500">Chưa có PDF sẵn sàng. <Link href="/personal-documents" className="text-red-700 underline">Mở tài liệu cá nhân</Link></p>}<div aria-label="Danh sách PDF nguồn" className="space-y-2">{filtered.map((item) => <label key={item.id} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 ${selectedDocIds.includes(item.id) ? "border-red-300 bg-red-50" : "border-slate-200"}`}><input type="checkbox" disabled={busy} checked={selectedDocIds.includes(item.id)} onChange={() => toggleDocument(item.id)} className="mt-1 accent-red-600" /><FileText className="mt-0.5 h-4 w-4 shrink-0 text-red-600" /><span className="min-w-0 break-words"><span className="block text-sm font-semibold text-slate-800">{item.title}</span><span className="mt-1 block text-xs text-slate-500">{item.fileName}</span></span></label>)}</div></section>
    </form>}
  </main>;
}
