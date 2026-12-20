"use client";

import { useEffect, useState, type ReactElement } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { reviewApi } from "@/lib/api-client";
import { useAuth } from "@/context/auth-context";
import { readQuizResultSession } from "@/lib/quiz-attempt-session";
import type { SubmitAttemptResponse } from "@/types/quiz";
import { ErrorAlert } from "@/components/ui/error-states";
import { LoadingSpinner } from "@/components/ui/loading-states";
import { MathText } from "@/components/quiz/math-text";
import { QuizQuestionImage } from "@/components/quiz/quiz-question-image";

interface ResultHeader {
  quizTitle: string;
  correct: number;
  total: number;
  /** Java score on the 0–100 scale; never recomputed for grading. */
  score: number;
  completedAt: string;
}

/** Args: none. Input: courseId/attemptId route segments; the stored Java result via GET /review/attempts/{id}
 * (same-tab cache only speeds up the header). Output: score summary plus per-question answers, explanations and
 * source pages. Errors: API failures shown inline; works from any tab once the attempt is scored. */
export default function QuizAttemptResultPage(): ReactElement {
  const { courseId, attemptId } = useParams<{ courseId: string; attemptId: string }>();
  const { user } = useAuth();
  const [header, setHeader] = useState<ResultHeader | null>(null);
  const [detail, setDetail] = useState<SubmitAttemptResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    const cached = readQuizResultSession(user.id, courseId, attemptId);
    if (cached) {
      const result = cached.result;
      setHeader({ quizTitle: cached.quizTitle, correct: result.correctAnswersCount, total: result.totalQuestionsCount, score: result.score, completedAt: result.submittedAt });
    }
    let active = true;
    reviewApi.getAttemptResult(attemptId)
      .then((result) => {
        if (!active) return;
        setDetail(result);
        setHeader((current) => ({
          quizTitle: current?.quizTitle ?? "Bài kiểm tra",
          correct: result.correctAnswersCount,
          total: result.totalQuestionsCount,
          score: Number(result.score),
          completedAt: result.submittedAt,
        }));
      })
      .then(() => (cached ? null : reviewApi.getAttemptHistory(courseId)))
      .then((history) => {
        const title = history?.find((item) => item.id === attemptId)?.quizTitle;
        if (active && title) setHeader((current) => (current ? { ...current, quizTitle: title } : current));
      })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : "Không tải được kết quả."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [courseId, attemptId, user]);

  return <main className="mx-auto max-w-3xl space-y-5">
    <Link href={`/review/${encodeURIComponent(courseId)}`} className="inline-flex rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold">← Kho ôn tập và lịch sử</Link>
    <h1 className="sr-only">Kết quả làm Quiz</h1>
    {error && <ErrorAlert message={error} />}
    {loading && !header && <LoadingSpinner text="Đang tải kết quả..." />}
    {header && <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
      <h2 className="text-xl font-bold text-slate-900">{header.quizTitle}</h2>
      <p className="text-4xl font-extrabold text-red-700">{header.correct}/{header.total}</p>
      <p className="text-lg font-semibold text-slate-700">{header.score.toFixed(1)}/100 điểm</p>
      <p className="text-sm text-slate-500">{new Date(header.completedAt).toLocaleString("vi-VN")}</p>
      <p className="text-sm text-slate-600">Kết quả do máy chủ chấm và ghi nhận. Nội dung cần ôn lại được tổng hợp từ các câu trả lời sai.</p>
      <Link href={`/review/${encodeURIComponent(courseId)}/items`} className="inline-flex rounded-xl bg-red-600 px-4 py-2 text-sm font-bold text-white">Xem nội dung cần ôn lại</Link>
    </section>}
    {loading && header && <LoadingSpinner text="Đang tải chi tiết từng câu..." />}
    {detail && <section className="space-y-4" aria-labelledby="review-title">
      <h2 id="review-title" className="text-lg font-bold text-slate-900">Chi tiết từng câu</h2>
      {detail.questionReviews.map((review, index) => <article key={review.questionId} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-bold text-slate-900">Câu {index + 1}. <MathText text={review.questionText} /></h3>
          <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold ${review.isCorrect ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>{review.isCorrect ? "Đúng" : "Sai"}</span>
        </div>
        {review.image && <QuizQuestionImage image={review.image} />}
        <ul className="space-y-2 text-sm">
          {review.options.map((option) => {
            const isCorrect = option.index === review.correctOptionIndex;
            const isChosen = option.index === review.selectedOptionIndex;
            return <li key={option.index} className={`flex gap-2 rounded-xl border p-3 ${isCorrect ? "border-emerald-200 bg-emerald-50" : isChosen ? "border-rose-200 bg-rose-50" : "border-slate-200"}`}>
              <strong>{String.fromCharCode(65 + option.index)}.</strong>
              <span className="flex-1"><MathText text={option.text} /></span>
              {isCorrect && <span className="text-xs font-bold text-emerald-700">Đáp án đúng</span>}
              {isChosen && !isCorrect && <span className="text-xs font-bold text-rose-700">Bạn chọn</span>}
            </li>;
          })}
        </ul>
        {review.selectedOptionIndex === null && <p className="text-xs font-semibold text-amber-700">Bạn chưa chọn đáp án cho câu này.</p>}
        {review.explanation && <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-700"><strong>Giải thích: </strong><MathText text={review.explanation} /></p>}
        {review.citations.map((citation, citationIndex) => <div key={`${citation.documentId}-${citation.pageNumber}-${citationIndex}`} className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 font-semibold text-blue-800">
            <span>Nguồn: trang {citation.pageNumber}</span>
            <Link href={`/materials/${encodeURIComponent(citation.documentId)}/viewer?page=${citation.pageNumber}`} className="text-red-700 hover:underline">Mở trang nguồn</Link>
          </div>
          {citation.excerpt && <p className="mt-2 line-clamp-4 whitespace-pre-line text-xs text-slate-600">{citation.excerpt}</p>}
        </div>)}
      </article>)}
    </section>}
  </main>;
}
