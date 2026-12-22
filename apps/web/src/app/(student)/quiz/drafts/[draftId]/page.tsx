"use client";

import { useCallback, useEffect, useState, type ReactElement } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { quizApi } from "@/lib/api-client";
import type { QuizDraft } from "@/types/quiz";
import { ErrorAlert } from "@/components/ui/error-states";
import { LoadingSpinner } from "@/components/ui/loading-states";
import { MathText } from "@/components/quiz/math-text";
import { QuizQuestionImage } from "@/components/quiz/quiz-question-image";
import { SourceCitation } from "@/components/ui/source-citation";
import { AssistantMessageContent } from "@/components/personal-documents/assistant-message-content";

const statusLabels: Record<QuizDraft["status"], string> = { GENERATING: "Đang sinh câu hỏi", REVIEW_REQUIRED: "Chờ duyệt", READY: "Sẵn sàng", PUBLISHED: "Đã công bố", REJECTED: "Đã từ chối", GENERATION_FAILED: "Sinh câu hỏi thất bại" };

/** Args: none. Input: owner draftId from route. Output: persisted Quiz draft review screen. Errors: inline; no generated data is fabricated. */
export default function StudentQuizDraftPage(): ReactElement {
  const { draftId } = useParams<{ draftId: string }>();
  const router = useRouter();
  const [draft, setDraft] = useState<QuizDraft | null>(null);
  const [prompt, setPrompt] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Args: none. Input: authorized draft ID. Output: Promise<void>; reloads Java draft/status and generation prompt. Errors: displays API failure. */
  const load = useCallback(async (): Promise<void> => {
    setLoading(true);
    try { const result = await quizApi.getDraft(draftId); setDraft(result); setPrompt(result.prompt); setError(null); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Không tải được bản nháp."); }
    finally { setLoading(false); }
  }, [draftId]);
  useEffect(() => { void load(); }, [load]);
  /** Args: none. Input: reviewed draft and revised prompt. Output: Promise<void>; creates a new generation, then opens its route. Errors: retains current draft and shows API error. */
  async function regenerate(): Promise<void> {
    if (!draft || !prompt.trim()) return;
    setBusy(true); setError(null);
    try { const result = await quizApi.regenerateDraft(draft.id, prompt.trim()); router.push(`/quiz/drafts/${encodeURIComponent(result.id)}`); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Không tạo lại được Quiz."); }
    finally { setBusy(false); }
  }
  return <main data-fixed-workspace className="flex h-full min-h-0 flex-col gap-4 overflow-hidden">
    <Link href="/quiz/create" className="inline-flex shrink-0 self-start rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold">← Tạo Quiz mới</Link>
    <header className="sr-only"><h1 className="text-2xl font-extrabold text-slate-900">Duyệt bản nháp Quiz</h1><p className="mt-2 text-sm text-slate-500">Kiểm tra câu hỏi. Mở đáp án và giải thích bên dưới từng câu trước khi lưu vào kho ôn tập.</p></header>
    {error && <div className="max-h-32 shrink-0 overflow-y-auto"><ErrorAlert message={error} onRetry={() => void load()} /></div>}
    {loading && <LoadingSpinner text="Đang tải bản nháp..." />}
    {!loading && draft && <>
      <section className="max-h-[30dvh] shrink-0 space-y-3 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4"><div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm font-semibold">{draft.questions.length} câu · {statusLabels[draft.status]}</p><button type="button" onClick={() => void load()} className="rounded-xl border border-slate-300 px-3 py-2 text-sm">Cập nhật trạng thái</button></div>{draft.status === "GENERATING" && <p role="status" className="text-sm text-slate-500">AI đang sinh bộ câu hỏi. Bấm cập nhật trạng thái để xem kết quả.</p>}{draft.status === "GENERATION_FAILED" && <p role="alert" className="text-sm text-red-700">Không tạo được bộ câu hỏi. Bạn có thể điều chỉnh yêu cầu và tạo lại.</p>}{draft.status === "REVIEW_REQUIRED" && <Link href={`/quiz/drafts/${encodeURIComponent(draft.id)}/accept`} className="inline-flex rounded-xl bg-red-600 px-4 py-2 text-sm font-bold text-white">Chấp nhận và chọn nơi lưu →</Link>}{(draft.status === "READY" || draft.status === "PUBLISHED") && <Link href="/review" className="text-sm font-semibold text-emerald-700 underline">Quiz đã được chấp nhận · Mở kho ôn tập</Link>}</section>
      <div role="region" aria-label="Bộ câu hỏi đã sinh" tabIndex={0} className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain rounded-2xl">
      {draft.questions.map((question, index) => <article key={question.id} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-bold text-slate-900">Câu {index + 1}. <MathText text={question.questionText} /></h2>
        {question.image && <QuizQuestionImage image={question.image} />}
        <div className="grid gap-2 sm:grid-cols-2">{question.options.map((option) => <p key={option.id} className="rounded-xl border border-slate-200 p-3 text-sm text-slate-700"><strong>{option.id}.</strong> <MathText text={option.text} /></p>)}</div>
        <details className="rounded-xl border border-emerald-200 bg-emerald-50">
          <summary className="cursor-pointer px-4 py-3 text-sm font-bold text-emerald-800">Đáp án và giải thích</summary>
          <div className="space-y-2 border-t border-emerald-200 px-4 py-3 text-sm">
            <p className="font-semibold text-emerald-900">Đáp án đúng: {question.correctOptionId}. <MathText text={question.options.find((option) => option.id === question.correctOptionId)?.text ?? ""} /></p>
            {question.explanation?.trim() && (
              <div className="min-w-0 overflow-x-auto rounded-xl bg-white p-3 leading-6 text-slate-700 [overflow-wrap:anywhere]">
                <p className="mb-2 font-semibold">Vì sao chọn đáp án này:</p>
                <AssistantMessageContent text={question.explanation} />
              </div>
            )}
            {question.citation && <SourceCitation {...question.citation} />}
          </div>
        </details>
      </article>)}
      {draft.status !== "GENERATING" && <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5"><label className="block text-sm font-semibold">Điều chỉnh yêu cầu để tạo một bản nháp khác<textarea value={prompt} maxLength={500} onChange={(event) => setPrompt(event.target.value)} rows={3} className="mt-2 w-full rounded-xl border border-slate-300 p-3 font-normal" /></label><button type="button" disabled={busy || !prompt.trim()} onClick={() => void regenerate()} className="rounded-xl border border-red-200 px-4 py-2 text-sm font-bold text-red-700 disabled:opacity-50">{busy ? "Đang tạo lại..." : "Tạo lại bộ câu hỏi"}</button></section>}
      </div>
    </>}
  </main>;
}
