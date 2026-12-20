"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/auth-context";
import { saveQuizAttemptSession } from "@/lib/quiz-attempt-session";
import {
  quizApi,
  reviewApi,
  studentApi,
} from "@/lib/api-client";
import { Quiz, QuizAttempt } from "@/types/quiz";
import {
  ReviewItem,
} from "@/types/review";
import { CourseOffering } from "@/types/course-offering";
import { LoadingSpinner } from "@/components/ui/loading-states";
import { ErrorAlert } from "@/components/ui/error-states";
import { EmptyState } from "@/components/ui/empty-state";
import {
  ArrowLeft,
  GraduationCap,
  Layers,
  RotateCcw,
  Sparkles,
  BookOpen,
  CheckCircle2,
  AlertCircle,
  FileText,
  Clock,
  ExternalLink,
  ChevronRight,
  Play,
  Check,
  X,
  ShieldCheck,
  Award,
} from "lucide-react";

/** Args: required courseId and optional section (QUIZZES by default). Input: Java-authorized review workspace. Output: quiz/history or wrong-answer review screen. Errors: displayed inline. */
export default function ReviewWorkspace({ courseId, section = "QUIZZES" }: { courseId: string; section?: "QUIZZES" | "REVIEW_ITEMS" }): React.JSX.Element {
  const isPersonal = courseId === "PERSONAL";

  const router = useRouter();
  const { user } = useAuth();
  const activeTab = section;

  // Data states
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [attempts, setAttempts] = useState<QuizAttempt[]>([]);
  const [reviewItems, setReviewItems] = useState<ReviewItem[]>([]);
  const [courseOffering, setCourseOffering] = useState<CourseOffering | null>(null);
  const [quizDataAvailable, setQuizDataAvailable] = useState<boolean | null>(null);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [isStartingQuiz, setIsStartingQuiz] = useState<string | null>(null);

  const loadData = async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const [workspace, offerings] = await Promise.all([
        reviewApi.getCourseWorkspace(courseId),
        !isPersonal ? studentApi.getOfferings() : Promise.resolve([]),
      ]);

      setQuizzes(workspace.quizzes);
      setAttempts(workspace.attempts);
      setReviewItems(workspace.reviewItems);
      setQuizDataAvailable(workspace.quizDataAvailable !== false);

      if (!isPersonal) {
        const found = offerings.find((o) => o.id === courseId);
        if (found) setCourseOffering(found);
      }
    } catch (err: unknown) {
      setErrorMessage("Không thể tải thông tin ôn tập của môn học.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseId]);

  /** Args: selected quiz summary. Input: authenticated Student and Java-owned Quiz. Output: Promise<void>; creates one attempt, stores recovery DTO, then opens its route. Errors: API/storage failures shown inline. */
  const handleStartQuiz = async (quiz: Quiz): Promise<void> => {
    if (!user || isStartingQuiz) return;
    setIsStartingQuiz(quiz.id); setErrorMessage(null);
    try {
      const attempt = await quizApi.startAttempt(quiz.id);
      saveQuizAttemptSession(user.id, courseId, attempt);
      router.push(`/review/${encodeURIComponent(courseId)}/attempts/${encodeURIComponent(attempt.attemptId)}`);
    } catch (cause: unknown) {
      setErrorMessage(cause instanceof Error ? cause.message : "Không thể bắt đầu lượt làm Quiz.");
    } finally { setIsStartingQuiz(null); }
  };

  const courseDisplayName = isPersonal
    ? "Kho Quiz & Ôn tập cá nhân"
    : courseOffering
    ? `${courseOffering.code} - ${courseOffering.name}`
    : "Không gian môn học";

  return (
    <div className="space-y-6 pb-12">
      {/* Top Breadcrumb */}
      <div className="flex items-center gap-2 text-xs text-slate-500">
        <Link href="/review" className=" flex items-center gap-1 font-semibold">
          <ArrowLeft className="w-3.5 h-3.5" /> Danh sách môn học
        </Link>
        <span>/</span>
        <span className="text-slate-800 font-bold">{courseDisplayName}</span>
      </div>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 bg-white rounded-3xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-lg bg-red-100 text-ptit-red font-mono font-bold text-xs">
              {isPersonal ? "PERSONAL" : courseOffering?.code || "COURSE"}
            </span>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 font-display">
              {courseDisplayName}
            </h1>
          </div>
          {!isPersonal && courseOffering?.teacherName && (
            <p className="text-xs text-slate-500">
              Giảng viên phụ trách: <span className="font-semibold text-slate-700">{courseOffering.teacherName}</span> • Học kỳ: {courseOffering.semesterName}
            </p>
          )}
          {isPersonal && (
            <p className="text-xs text-slate-500">
              Không gian quản lý các bài trắc nghiệm độc lập do bạn tự tạo từ PDF cá nhân.
            </p>
          )}
        </div>

        {quizDataAvailable === true ? (
          <Link
            href="/quiz/create"
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-ptit-red text-white rounded-xl text-xs font-bold shadow-sm transition flex-shrink-0 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>Tạo Quiz mới từ PDF</span>
          </Link>
        ) : quizDataAvailable === false ? (
          <span className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500 flex-shrink-0">
            <Sparkles className="w-4 h-4" />
            <span>Quiz chưa khả dụng</span>
          </span>
        ) : null}
      </div>

      {quizDataAvailable === false && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          Backend chưa triển khai lưu Quiz và lịch sử ôn tập. Quyền truy cập lớp học đã được xác thực, nhưng hiện chưa có dữ liệu Quiz để hiển thị.
        </div>
      )}

      {errorMessage && (
        <ErrorAlert message={errorMessage} onRetry={() => loadData()} />
      )}

      {/* Review is limited to Quiz history and wrong-answer sources. Course progress belongs on Dashboard. */}
      <div className="flex items-center gap-2 border-b border-slate-200">
        <button
          onClick={() => router.push(`/review/${encodeURIComponent(courseId)}`)}
          className={`pb-3 px-4 text-xs font-bold transition-all border-b-2 flex items-center gap-2 cursor-pointer ${
            activeTab === "QUIZZES"
              ? "border-ptit-red text-ptit-red"
              : "border-transparent text-slate-500 "
          }`}
        >
          <Sparkles className="w-4 h-4" />
          <span>1. Quản lý Quiz & Lịch sử ({quizzes.length})</span>
        </button>

        <button
          onClick={() => router.push(`/review/${encodeURIComponent(courseId)}/items`)}
          className={`pb-3 px-4 text-xs font-bold transition-all border-b-2 flex items-center gap-2 cursor-pointer ${
            activeTab === "REVIEW_ITEMS"
              ? "border-ptit-red text-ptit-red"
              : "border-transparent text-slate-500 "
          }`}
        >
          <AlertCircle className="w-4 h-4" />
          <span>2. Nội dung cần ôn lại ({reviewItems.length})</span>
        </button>

      </div>

      {/* SUB-TAB CONTENTS */}
      {isLoading ? (
        <div className="py-16 flex justify-center">
          <LoadingSpinner size="lg" text="Đang tải dữ liệu môn học..." />
        </div>
      ) : (
        <div>
          {/* ======================================================== */}
          {/* SUB-TAB 1: QUẢN LÝ QUIZ & LỊCH SỬ LÀM BÀI KHÔNG GHI ĐÈ    */}
          {/* ======================================================== */}
          {activeTab === "QUIZZES" && (
            <div className="space-y-6">
              {/* Quiz list */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-3">
                  Danh sách bài Quiz trong môn học:
                </h3>
                {quizzes.length === 0 ? (
                  <EmptyState
                    title={quizDataAvailable !== false ? "Chưa có bài Quiz nào" : "Dữ liệu Quiz chưa khả dụng"}
                    description={quizDataAvailable !== false
                      ? "Môn học này chưa có bài thi ôn tập nào."
                      : "Backend hiện chưa cung cấp chức năng lưu Quiz cho lớp học phần này."}
                  />
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {quizzes.map((quiz) => (
                      <div
                        key={quiz.id}
                        className="p-5 rounded-2xl bg-white border border-slate-200  shadow-2xs transition flex flex-col justify-between"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <span className="px-2 py-0.5 rounded bg-red-50 text-ptit-red text-[11px] font-bold">
                              {quiz.questionCount || quiz.questions.length} câu trắc nghiệm
                            </span>
                            <span className="text-[11px] text-slate-400">
                              Tạo ngày: {new Date(quiz.createdAt).toLocaleDateString("vi-VN")}
                            </span>
                          </div>
                          <h4 className="font-bold text-slate-900 text-sm mb-2">
                            {quiz.title}
                          </h4>
                        </div>

                        <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                          <span className="text-xs text-slate-500">
                            Loại: {quiz.isPersonal ? "Quiz cá nhân" : "Lớp học phần"}
                          </span>
                          <button
                            onClick={() => handleStartQuiz(quiz)}
                            disabled={isStartingQuiz === quiz.id}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-ptit-red text-white rounded-xl text-xs font-bold shadow-xs transition cursor-pointer disabled:opacity-50"
                          >
                            {isStartingQuiz === quiz.id ? (
                              <LoadingSpinner size="sm" />
                            ) : (
                              <Play className="w-3.5 h-3.5" />
                            )}
                            <span>Làm bài thi</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Attempt History Table (Never Overwrites History) */}
              <div className="pt-4 border-t border-slate-200">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Bảng Lịch sử làm bài (Attempt History - Không ghi đè):
                  </h3>
                  <span className="text-xs text-slate-500">
                    Tổng số lượt làm: <b>{attempts.length} lần</b>
                  </span>
                </div>

                {attempts.length === 0 ? (
                  <div className="p-6 bg-slate-50 rounded-2xl border border-slate-200 text-center text-xs text-slate-500">
                    Bạn chưa hoàn thành lượt làm bài nào. Hãy bấm &quot;Làm bài thi&quot; ở trên để kiểm tra kiến thức.
                  </div>
                ) : (
                  <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px]">
                        <tr>
                          <th className="py-3 px-4">Lần làm</th>
                          <th className="py-3 px-4">Tên bài Quiz</th>
                          <th className="py-3 px-4">Số câu đúng</th>
                          <th className="py-3 px-4">Điểm (thang 100)</th>
                          <th className="py-3 px-4">Thời gian hoàn thành</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-slate-700">
                        {attempts.map((att) => (
                          <tr key={att.id} className=" transition">
                            <td className="py-3 px-4 font-bold text-slate-900">
                              Lần {att.attemptNumber}
                            </td>
                            <td className="py-3 px-4 font-medium text-slate-800">
                              <Link href={`/review/${encodeURIComponent(courseId)}/attempts/${encodeURIComponent(att.id)}/result`} className="text-red-700 hover:underline">{att.quizTitle}</Link>
                            </td>
                            <td className="py-3 px-4">
                              <span className="font-extrabold text-slate-900">
                                {att.score}/{att.maxScore}
                              </span>
                            </td>
                            <td className="py-3 px-4">
                              <span
                                className={`px-2 py-0.5 rounded-full font-bold text-[11px] ${
                                  att.percentage >= 80
                                    ? "bg-emerald-100 text-emerald-800"
                                    : att.percentage >= 50
                                    ? "bg-amber-100 text-amber-800"
                                    : "bg-red-100 text-red-800"
                                }`}
                              >
                                {att.percentage}/100
                              </span>
                            </td>
                            <td className="py-3 px-4 text-slate-400">
                              {new Date(att.completedAt).toLocaleString("vi-VN")}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ======================================================== */}
          {/* SUB-TAB 2: NỘI DUNG CẦN ÔN LẠI TỔNG HỢP TỪ CÂU SAI        */}
          {/* ======================================================== */}
          {activeTab === "REVIEW_ITEMS" && (
            <div className="space-y-4">
              <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-2xl text-xs text-amber-900 flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-amber-700 flex-shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">Cơ chế tổng hợp ôn tập chính xác:</span> Danh sách dưới đây chỉ được tổng hợp từ các phương án trả lời sai trong các lần làm Quiz, không dùng AI suy đoán điểm yếu. Citation luôn trỏ tới đúng trang PDF nguồn.
                </div>
              </div>

              {reviewItems.length === 0 ? (
                <div className="p-12 text-center bg-white rounded-3xl border border-slate-200">
                  <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto mb-3" />
                  <h3 className="text-base font-bold text-slate-800">Không có câu hỏi nào cần ôn lại!</h3>
                  <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                    Chúc mừng bạn đã trả lời chính xác tất cả các câu hỏi trong các lần làm bài, hoặc chưa phát sinh câu trả lời sai nào.
                  </p>
                </div>
              ) : (
                reviewItems.map((item) => (
                  <div
                    key={item.id}
                    className="p-5 bg-white rounded-2xl border border-slate-200 shadow-2xs space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                          Từ bài Quiz: {item.quizTitle}
                        </span>
                        <h4 className="font-bold text-slate-900 text-sm mt-0.5">
                          {item.questionText}
                        </h4>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-red-50 text-ptit-red text-[11px] font-bold border border-red-200 flex-shrink-0">
                        Sai {item.timesWrong} lần
                      </span>
                    </div>

                    {/* Wrong vs Correct Answer Box */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-900 space-y-1">
                        <div className="text-[10px] font-bold uppercase text-red-500 flex items-center gap-1">
                          <X className="w-3.5 h-3.5" /> Đáp án bạn đã chọn (Sai):
                        </div>
                        <p className="font-semibold line-through decoration-red-500">
                          {item.wrongOptionText}
                        </p>
                      </div>

                      <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 space-y-1">
                        <div className="text-[10px] font-bold uppercase text-emerald-600 flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" /> Đáp án chính xác:
                        </div>
                        <p className="font-semibold">{item.correctOptionText}</p>
                      </div>
                    </div>

                    {/* Explanation */}
                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-600">
                      <span className="font-bold text-slate-800">Giải thích chi tiết: </span>
                      {item.explanation}
                    </div>

                    {/* Source Link Jump Button */}
                    {item.citation && (
                      <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-t border-slate-100">
                        <div className="text-xs text-slate-500 flex items-center gap-1.5">
                          <FileText className="w-3.5 h-3.5 text-ptit-red" />
                          <span>
                            Nguồn: <b>{item.citation.documentName}</b>{" "}
                            {item.citation.pageNumber ? `(Trang ${item.citation.pageNumber})` : ""}
                          </span>
                        </div>

                        {courseId !== "PERSONAL" ? (
                          <Link
                            href={`/materials/${item.citation.documentId}/viewer`}
                            className="inline-flex items-center gap-1 px-3 py-1.5 bg-red-50  text-ptit-red rounded-xl text-xs font-bold transition self-start sm:self-auto cursor-pointer"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span>Mở PDF tại trang {item.citation.pageNumber}</span>
                          </Link>
                        ) : (
                          <Link
                            href="/quiz/create"
                            className="inline-flex items-center gap-1 px-3 py-1.5 bg-slate-100  text-slate-700 rounded-xl text-xs font-bold transition self-start sm:self-auto cursor-pointer"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Mở hỏi AI về tài liệu</span>
                          </Link>
                        )}
                      </div>
                    )}
                    {item.citation?.excerpt && (
                      <div className="p-2.5 bg-amber-50/70 rounded-xl border border-amber-200/60 text-[11px] text-amber-900 italic">
                        &ldquo;{item.citation.excerpt}&rdquo;
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

        </div>
      )}

    </div>
  );
}
