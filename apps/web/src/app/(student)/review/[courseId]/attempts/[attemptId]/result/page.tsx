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
import { QuizReviewCard } from "@/components/quiz/quiz-review-card";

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
      {detail.questionReviews.map((review, index) => (
        <QuizReviewCard key={review.questionId} review={review} number={index + 1} />
      ))}
    </section>}
  </main>;
}
