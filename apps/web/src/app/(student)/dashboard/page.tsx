"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  Flame,
  GraduationCap,
  RotateCcw,
  Settings,
  Target,
} from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { materialApi, reviewApi, studentApi } from "@/lib/api-client";
import { countMaterialsByOffering } from "@/lib/course-material-counts";
import type { CourseOffering } from "@/types/course-offering";
import type { DailyGoalProgress, StudyStreak } from "@/types/review";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorAlert } from "@/components/ui/error-states";
import { LoadingSpinner } from "@/components/ui/loading-states";
import { StatusBadge } from "@/components/ui/status-badge";

/** Args: none. Input: authenticated Student's APPROVED classes from Java, goals and streak.
 * Output: own active classes and distinct enrolled-subject totals; no shared catalog counts.
 * Material totals use the same authorized publication list as class cards.
 * Errors: failed class/material loading stays unavailable, optional aggregates fail independently. */
export default function StudentDashboardPage(): React.JSX.Element {
  const { user } = useAuth();
  const [offerings, setOfferings] = useState<CourseOffering[]>([]);
  const [offeringsAvailable, setOfferingsAvailable] = useState(false);
  const [materialCounts, setMaterialCounts] = useState<Record<string, number> | null>(null);
  const [materialsUnavailable, setMaterialsUnavailable] = useState(false);
  const [dailyGoal, setDailyGoal] = useState<DailyGoalProgress | null>(null);
  const [streak, setStreak] = useState<StudyStreak | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [goalUnavailable, setGoalUnavailable] = useState(false);
  const [goalLoading, setGoalLoading] = useState(true);
  const [streakLoading, setStreakLoading] = useState(true);
  const [isGoalModalOpen, setIsGoalModalOpen] = useState(false);
  const [targetPages, setTargetPages] = useState(8);
  const [targetQuiz, setTargetQuiz] = useState(10);
  const [targetTasks, setTargetTasks] = useState(2);
  const [isSavingGoal, setIsSavingGoal] = useState(false);

  useEffect(() => {
    let active = true;

    /**
     * Args: none.
     * Input: authenticated Student session and public Java APIs.
     * Output: void; stores each independently available dashboard section.
     * Errors: a failed optional aggregate never hides successfully loaded Course Offerings.
     */
    async function loadDashboard(): Promise<void> {
      const classes = studentApi.getOfferings().then((items) => {
        if (!active) return;
        setOfferings(items.filter((item) => item.status === "ACTIVE"));
        setOfferingsAvailable(true);
      }).catch((reason: unknown) => {
        if (active) setLoadError(reason instanceof Error ? reason.message : "Không thể tải lớp học phần.");
      }).finally(() => { if (active) setIsLoading(false); });
      const goal = reviewApi.getDailyGoalProgress().then((result) => {
        if (!active) return;
        setDailyGoal(result);
        setTargetPages(result.targetPages);
        setTargetQuiz(result.targetQuizQuestions);
        setTargetTasks(result.targetTasks);
      }).catch(() => { if (active) setGoalUnavailable(true); })
        .finally(() => { if (active) setGoalLoading(false); });
      const streak = reviewApi.getStudyStreak().then((result) => {
        if (active) setStreak(result);
      }).catch(() => { /* A failed optional statistic must not hold up classes. */ })
        .finally(() => { if (active) setStreakLoading(false); });
      await Promise.all([classes, goal, streak]);
    }

    void loadDashboard();
    return () => {
      active = false;
    };
  }, []);

  /** Args: active approved classes already loaded from Java.
   * Input: current Student's authorized published-material metadata, fetched once for all classes.
   * Output: void; updates material counts independently, so classes remain usable while materials load.
   * Errors: unavailable counts show an error state, never a fabricated zero. Late unmounted results are ignored. */
  useEffect(() => {
    if (!offeringsAvailable) return;
    let active = true;
    setMaterialCounts(null);
    setMaterialsUnavailable(false);
    if (offerings.length === 0) {
      setMaterialCounts({});
      return;
    }
    materialApi.getMaterials().then((documents) => {
      if (active) setMaterialCounts(countMaterialsByOffering(documents));
    }).catch(() => {
      if (active) setMaterialsUnavailable(true);
    });
    return () => { active = false; };
  }, [offerings, offeringsAvailable]);

  const materialCount = useMemo(
    () => materialCounts ? offerings.reduce((total, offering) => total + (materialCounts[offering.id] ?? 0), 0) : null,
    [offerings, materialCounts],
  );
  const subjectCount = useMemo(() => new Set(offerings.map(offering => offering.subjectId)).size, [offerings]);

  /**
   * Args: form submit event.
   * Input: non-negative integer targets with at least one positive value.
   * Output: void; replaces displayed goal with Java's computed response.
   * Errors: keeps the modal open and shows the returned API message.
   */
  async function saveGoal(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (targetPages + targetQuiz + targetTasks === 0) return;
    setIsSavingGoal(true);
    setLoadError(null);
    try {
      const updated = await reviewApi.updateDailyGoalConfig({
        targetPages,
        targetQuizQuestions: targetQuiz,
        targetTasks,
      });
      setDailyGoal(updated);
      setGoalUnavailable(false);
      setIsGoalModalOpen(false);
    } catch (error: unknown) {
      setLoadError(error instanceof Error ? error.message : "Không thể cập nhật mục tiêu ngày.");
    } finally {
      setIsSavingGoal(false);
    }
  }

  if (isLoading) {
    return <div className="flex min-h-[60vh] items-center justify-center"><LoadingSpinner size="lg" text="Đang tải tổng quan học tập..." /></div>;
  }

  return (
    <div className="space-y-6 pb-12">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-red-700 via-red-600 to-red-500 p-6 text-white shadow-sm lg:p-8">
        <div className="absolute -right-16 -top-20 h-64 w-64 rounded-full bg-white/10" />
        <div className="relative max-w-3xl">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-red-100">Tổng quan học tập</p>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight lg:text-3xl">Xin chào, {user?.displayName ?? "Sinh viên PTIT"}</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-red-50">
            {!offeringsAvailable ? "Chưa tải được danh sách lớp học phần của bạn." : offerings.length === 0
              ? "Bạn chưa tham gia lớp học phần nào. Nhập mã lớp do giảng viên cung cấp và chờ duyệt để bắt đầu học."
              : `Bạn đang học ${subjectCount} môn trong ${offerings.length} lớp học phần đã được duyệt. Theo dõi tài liệu, bài trắc nghiệm và hoạt động học tập của bạn tại đây.`}
          </p>
          <div className="mt-5 flex flex-wrap gap-2.5">
            <Link href="/course-offerings" className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-red-700 shadow-sm">
              <GraduationCap className="h-4 w-4" /> {offerings.length ? "Mở lớp học phần" : "Tham gia lớp học phần"}
            </Link>
            <Link href="/review" className="inline-flex items-center gap-2 rounded-xl border border-white/40 bg-red-800/30 px-4 py-2.5 text-xs font-bold text-white">
              <RotateCcw className="h-4 w-4" /> Không gian ôn tập
            </Link>
          </div>
        </div>
      </section>

      {loadError && <ErrorAlert message={loadError} onRetry={() => window.location.reload()} />}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Số liệu học tập">
        <MetricCard icon={BookOpen} label="Môn đang học" value={offeringsAvailable ? `${subjectCount} môn` : "Chưa tải được"} detail="Theo các lớp đã được duyệt tham gia" />
        <MetricCard icon={GraduationCap} label="Đã tham gia" value={offeringsAvailable ? `${offerings.length} lớp` : "Chưa tải được"} detail="Lớp học phần đã được duyệt" />
        <MetricCard icon={CalendarDays} label="Học liệu đã công bố" value={!offeringsAvailable || materialsUnavailable ? "Chưa tải được" : materialCount === null ? "Đang tải…" : `${materialCount} PDF`} detail="Trong các lớp đang tham gia" />
        <MetricCard icon={Flame} label="Chuỗi ngày học" value={streakLoading ? "Đang tải…" : streak ? `${streak.currentStreak} ngày` : "Chưa tải được"} detail={streak ? `Kỷ lục ${streak.longestStreak} ngày` : "Theo dữ liệu hoạt động học tập"} />
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">Lớp học phần đang tham gia</h2>
              <p className="mt-1 text-xs text-slate-500">Chỉ hiển thị lớp thật mà tài khoản hiện tại đã được duyệt.</p>
            </div>
            <Link href="/course-offerings" className="inline-flex items-center gap-1.5 text-xs font-bold text-red-600">Quản lý lớp <ArrowRight className="h-3.5 w-3.5" /></Link>
          </div>

          {!offeringsAvailable ? <p className="text-sm text-slate-500">Không thể hiển thị danh sách lớp. Vui lòng thử tải lại.</p> : offerings.length === 0 ? (
            <EmptyState title="Chưa tham gia lớp học phần" description="Nhập mã lớp do giảng viên cung cấp. Lớp sẽ xuất hiện sau khi yêu cầu tham gia được duyệt." />
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {offerings.map((offering) => (
                <article key={offering.id} className="rounded-2xl border border-slate-200 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <span className="rounded-lg bg-red-50 px-2.5 py-1 font-mono text-xs font-bold text-red-700">{offering.code}</span>
                    <StatusBadge status="APPROVED" size="sm" />
                  </div>
                  <h3 className="mt-3 text-sm font-extrabold text-slate-900">{offering.name}</h3>
                  <p className="mt-1 text-xs text-slate-500">Giảng viên: {offering.teacherName || "Chưa cập nhật"}</p>
                  <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                    <span className="text-slate-500">{materialsUnavailable ? "Chưa tải được học liệu" : materialCounts ? `${materialCounts[offering.id] ?? 0} tài liệu PDF` : "Đang tải học liệu…"}</span>
                    <Link href={`/course-offerings/${encodeURIComponent(offering.id)}`} className="inline-flex items-center gap-1 font-bold text-red-600">Mở lớp học phần <ArrowRight className="h-3.5 w-3.5" /></Link>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <aside className="space-y-4">
          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2"><Target className="h-4 w-4 text-red-600" /><h2 className="text-sm font-extrabold text-slate-900">Mục tiêu ngày</h2></div>
              {!goalUnavailable && !goalLoading && <button type="button" onClick={() => setIsGoalModalOpen(true)} className="rounded-lg border border-red-200 p-1.5 text-red-600" aria-label="Cài đặt mục tiêu ngày"><Settings className="h-3.5 w-3.5" /></button>}
            </div>
            {dailyGoal ? (
              <div className="mt-4 space-y-3">
                <GoalLine label="Đọc PDF" actual={dailyGoal.actualPages} target={dailyGoal.targetPages} percentage={dailyGoal.pagesPercentage} />
                <GoalLine label="Câu trắc nghiệm" actual={dailyGoal.actualQuizQuestions} target={dailyGoal.targetQuizQuestions} percentage={dailyGoal.quizPercentage} />
                <GoalLine label="Nhiệm vụ" actual={dailyGoal.actualTasks} target={dailyGoal.targetTasks} percentage={dailyGoal.tasksPercentage} />
              </div>
            ) : (
              <p className="mt-4 rounded-xl bg-slate-50 p-3 text-xs leading-5 text-slate-600">{goalLoading ? "Đang tải mục tiêu ngày…" : "Chưa tải được mục tiêu ngày. Vui lòng thử lại sau."}</p>
            )}
          </section>

          <section className="rounded-3xl border border-red-100 bg-red-50 p-5">
            <div className="flex items-center gap-2 text-sm font-extrabold text-red-800"><RotateCcw className="h-4 w-4" /> Ôn tập có nguồn</div>
            <p className="mt-2 text-xs leading-5 text-slate-600">Mở bài trắc nghiệm đã duyệt và xem nội dung cần ôn lại từ các câu trả lời sai.</p>
            <Link href="/review" className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-xs font-bold text-white">Mở Ôn tập <ArrowRight className="h-3.5 w-3.5" /></Link>
          </section>
        </aside>
      </div>

      {isGoalModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4" role="dialog" aria-modal="true" aria-labelledby="goal-dialog-title">
          <form onSubmit={saveGoal} className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl">
            <h2 id="goal-dialog-title" className="text-lg font-extrabold text-slate-900">Cấu hình mục tiêu ngày</h2>
            <p className="mt-1 text-xs text-slate-500">Đặt ít nhất một chỉ tiêu lớn hơn 0. Tối đa 100 trang, 200 câu và 50 nhiệm vụ.</p>
            <div className="mt-5 grid gap-4 sm:grid-cols-3">
              <GoalInput label="Trang PDF" max={100} value={targetPages} onChange={setTargetPages} />
              <GoalInput label="Câu trắc nghiệm" max={200} value={targetQuiz} onChange={setTargetQuiz} />
              <GoalInput label="Nhiệm vụ" max={50} value={targetTasks} onChange={setTargetTasks} />
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" onClick={() => setIsGoalModalOpen(false)} className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700">Hủy</button>
              <button type="submit" disabled={isSavingGoal || targetPages + targetQuiz + targetTasks === 0} className="rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white disabled:opacity-50">{isSavingGoal ? "Đang lưu..." : "Lưu mục tiêu"}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

interface MetricCardProps {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  detail: string;
}

/** Args: typed metric presentation values. Input: Java-derived dashboard state. Output: one stat card. Errors: none. */
function MetricCard({ icon: Icon, label, value, detail }: MetricCardProps): React.JSX.Element {
  return <div className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><span className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600"><Icon className="h-5 w-5" /></span><span className="min-w-0"><span className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">{label}</span><strong className="block text-xl text-slate-900">{value}</strong><span className="block truncate text-[11px] text-slate-500">{detail}</span></span></div>;
}

interface GoalLineProps {
  label: string;
  actual: number;
  target: number;
  percentage: number;
}

/** Args: server-computed actual, target and percentage. Input: DailyGoalProgress. Output: progress row. Errors: none. */
function GoalLine({ label, actual, target, percentage }: GoalLineProps): React.JSX.Element {
  return <div><div className="mb-1 flex justify-between text-xs text-slate-600"><span>{label}</span><strong>{actual}/{target}</strong></div><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-red-600" style={{ width: `${Math.max(0, Math.min(100, percentage))}%` }} /></div></div>;
}

interface GoalInputProps {
  max: number;
  label: string;
  value: number;
  onChange: (value: number) => void;
}

/** Args: goal label/value/change handler. Input: bounded non-negative integer field. Output: controlled input. Errors: browser validation enforces the limits of each metric. */
function GoalInput({ label, value, max, onChange }: GoalInputProps): React.JSX.Element {
  return <label className="text-xs font-bold text-slate-700">{label}<input required type="number" min={0} max={max} value={value} onChange={(event) => onChange(Number(event.target.value))} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal outline-none focus:border-red-500" /></label>;
}
