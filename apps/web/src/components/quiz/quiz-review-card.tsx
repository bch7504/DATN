"use client";

import { SourceCitation } from "@/components/ui/source-citation";
import { AssistantMessageContent } from "@/components/personal-documents/assistant-message-content";
import type { QuizQuestionReviewDTO } from "@/types/quiz";
import { MathText } from "./math-text";
import { QuizQuestionImage } from "./quiz-question-image";

/** Display the server's explanation separately from source material. */
export function QuizExplanation({ text }: { text: string }) {
  if (!text?.trim()) return null;
  return (
    <div className="min-w-0 space-y-1 overflow-x-auto rounded-xl bg-slate-50 p-4 text-sm leading-6 text-slate-700 [overflow-wrap:anywhere]">
      <p className="font-bold text-slate-900">Giải thích</p>
      <AssistantMessageContent text={text} />
    </div>
  );
}

/** Shared read-only review for scored assignments and practice attempts. */
export function QuizReviewCard({ review, number, teacher = false }: { review: QuizQuestionReviewDTO; number: number; teacher?: boolean }) {
  const skipped = review.selectedOptionIndex == null;
  const status = skipped ? "Chưa trả lời" : review.isCorrect ? "Đúng" : "Sai";
  const tone = skipped ? "bg-amber-50 text-amber-800" : review.isCorrect ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-700";
  return (
    <article className="min-w-0 space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <h3 className="min-w-0 overflow-x-auto font-bold leading-6 text-slate-900 [overflow-wrap:anywhere]">
          Câu {number}. <MathText text={review.questionText} />
        </h3>
        <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${tone}`}>{status}</span>
      </div>
      {review.image && <QuizQuestionImage image={review.image} />}
      <ul className="space-y-2 text-sm">
        {review.options.map(option => {
          const correct = option.index === review.correctOptionIndex;
          const chosen = option.index === review.selectedOptionIndex;
          return (
            <li key={option.index} className={`flex flex-wrap items-baseline gap-2 rounded-xl border px-3 py-2.5 ${correct ? "border-emerald-200 bg-emerald-50" : chosen ? "border-rose-200 bg-rose-50" : "border-slate-200"}`}>
              <strong>{String.fromCharCode(65 + option.index)}.</strong>
              <span className="min-w-0 flex-[1_1_10rem] overflow-x-auto [overflow-wrap:anywhere]"><MathText text={option.text} /></span>
              {correct && <span className="text-xs font-bold text-emerald-800">{chosen ? (teacher ? "Sinh viên chọn đúng" : "Bạn chọn đúng") : "Đáp án đúng"}</span>}
              {chosen && !correct && <span className="text-xs font-bold text-rose-700">{teacher ? "Sinh viên chọn" : "Bạn chọn"}</span>}
            </li>
          );
        })}
      </ul>
      <QuizExplanation text={review.explanation} />
      {review.citations.map(({ documentId, pageNumber, excerpt }, index) => (
        <SourceCitation
          key={documentId + "-" + pageNumber + "-" + index}
          pageNumber={pageNumber}
          excerpt={excerpt}
          href={teacher ? undefined : "/materials/" + encodeURIComponent(documentId) + "/viewer?page=" + pageNumber}
        />
      ))}
    </article>
  );
}
