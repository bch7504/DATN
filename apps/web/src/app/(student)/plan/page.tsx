"use client";

import { useEffect, useMemo, useState, type ReactElement } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  Clock,
  Plus,
  Pencil,
  Trash2,
  X,
} from "lucide-react";
import { ErrorAlert } from "@/components/ui/error-states";
import { LoadingSpinner } from "@/components/ui/loading-states";
import { useAuth } from "@/context/auth-context";
import { planCoversDate, planDateLabel, planDateTimeInput, planInputToInstant } from "@/lib/study-plan-dates";
import {
  ApiClientError,
  StudyPlanItemRecord,
  StudyPlanRecord,
  CourseAssignment,
  assignmentApi,
  studyPlanApi,
} from "@/lib/api-client";

const WEEKDAY_NAMES = ["Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7", "Chủ nhật"];

type PlanConfirmation =
  | { kind: "ARCHIVE_PLAN"; planId: string; planTitle: string }
  | { kind: "DELETE_ITEM"; item: StudyPlanItemRecord };

/** Args: UTC calendar carrier, not an instant. Output: Monday carrier. Errors: none for valid input. */
function startOfWeek(date: Date): Date {
  const result = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const mondayOffset = (result.getUTCDay() + 6) % 7;
  result.setUTCDate(result.getUTCDate() - mondayOffset);
  return result;
}

/** Args: calendar carrier and whole-day offset. Output: new carrier without device-zone/DST arithmetic. Errors: none for valid input. */
function addDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

/** Args: calendar carrier. Output: YYYY-MM-DD for links/grid. Errors: none for valid input. */
function dateInputValue(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Args: calendar carrier. Output: Vietnamese day/month. Errors: none for valid input. */
function formatDate(date: Date): string {
  return date.toLocaleDateString("vi-VN", { timeZone: "UTC", day: "2-digit", month: "2-digit" });
}

/** Args: valid Java instant and account zone. Output: account-local timestamp label. Errors: RangeError for invalid input. */
function formatDateTime(value: string, timeZone: string): string {
  return new Date(value).toLocaleString("vi-VN", {
    timeZone,
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Args: optional Java instant and account zone. Output: HH:mm or empty. Errors: invalid nonempty instant/zone. */
function localTime(value: string | null, timeZone: string): string {
  if (!value) return "";
  return planDateTimeInput(value, timeZone).slice(11);
}

/** Args: Java instant/Date and account zone. Output: account civil date/time represented as a UTC grid carrier. Errors: invalid instant/zone. */
function calendarDate(value: string | Date, timeZone: string): Date {
  return new Date(`${planDateTimeInput(value, timeZone)}:00Z`);
}

/** Args: Java calendar item, selected Monday carrier and required IANA account zone. Input: item returned for this week.
 * Output: account-local scheduled/deadline carrier, or Monday for a session spanning into this week.
 * Errors: none; Java validates saved timestamps and calendar overlap before returning them.
 */
function displayDateInWeek(item: StudyPlanItemRecord, weekStart: Date, timeZone: string): Date {
  const weekEnd = addDays(weekStart, 7);
  const scheduledStart = item.scheduledStart ? calendarDate(item.scheduledStart, timeZone) : null;
  if (scheduledStart && scheduledStart >= weekStart && scheduledStart < weekEnd) return scheduledStart;
  const dueAt = item.dueAt ? calendarDate(item.dueAt, timeZone) : null;
  if (dueAt && dueAt >= weekStart && dueAt < weekEnd) return dueAt;
  return weekStart;
}

/** Args: published approved-class assignment, Monday carrier and IANA account zone. Input: Java-owned creation/deadline.
 * Output: deadline day when due this week, otherwise creation day or Monday for a spanning assignment.
 * Errors: none; assignments with invalid timestamps are filtered before this function is called.
 */
function assignmentDisplayDate(assignment: CourseAssignment, weekStart: Date, timeZone: string): Date {
  const weekEnd = addDays(weekStart, 7);
  const due = calendarDate(assignment.dueAt, timeZone);
  if (due >= weekStart && due < weekEnd) return due;
  const created = calendarDate(assignment.createdAt, timeZone);
  if (created >= weekStart && created < weekEnd) return created;
  return weekStart;
}

/** Args: one Java-authorized assignment and current epoch milliseconds. Input: server submission/deadline.
 * Output: student-facing submission status; no personal task is marked complete. Errors: none.
 */
function assignmentStateLabel(assignment: CourseAssignment, now: number): string {
  if (assignment.submission) return assignment.submission.status === "LATE" ? "Đã nộp muộn" : "Đã nộp";
  return Date.parse(assignment.dueAt) <= now ? "Quá hạn · Chưa nộp" : "Chưa nộp";
}

/** Args: none. Input: authenticated Student and Java plan/calendar DTOs. Output: personal planning page. Errors: API errors are shown without local fixture fallback. */
export default function StudentPlanPage(): ReactElement {
  const router = useRouter();
  const { user } = useAuth();
  const timeZone = user?.timeZone || "Asia/Ho_Chi_Minh";

  const [activePlan, setActivePlan] = useState<StudyPlanRecord | null>(null);
  const [plans, setPlans] = useState<StudyPlanRecord[]>([]);
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  const [items, setItems] = useState<StudyPlanItemRecord[]>([]);
  const [assignments, setAssignments] = useState<CourseAssignment[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const [weekOffset, setWeekOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingConfirmation, setPendingConfirmation] = useState<PlanConfirmation | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const today = planDateTimeInput(new Date(now), timeZone).slice(0, 10);


  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const planId = query.get("planId");
    if (planId) setSelectedPlanId(planId);
    const focusDate = query.get("date");
    if (focusDate) {
      const focus = new Date(`${focusDate}T12:00:00Z`);
      if (Number.isFinite(focus.getTime())) setWeekOffset(Math.round((startOfWeek(focus).getTime() - startOfWeek(new Date(`${today}T12:00:00Z`)).getTime()) / 604800000));
    }
  }, [today]);

  const weekStart = useMemo(
    () => addDays(startOfWeek(new Date(`${today}T00:00:00Z`)), weekOffset * 7),
    [weekOffset, today]
  );
  const weekDays = useMemo(
    () => WEEKDAY_NAMES.map((name, index) => ({ date: addDays(weekStart, index), name })),
    [weekStart]
  );
  const weekWindow = useMemo(() => ({
    from: planInputToInstant(`${dateInputValue(weekStart)}T00:00`, timeZone),
    to: planInputToInstant(`${dateInputValue(addDays(weekStart, 7))}T00:00`, timeZone),
  }), [weekStart, timeZone]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!pendingConfirmation) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape" && !saving) {
        setPendingConfirmation(null);
        setError(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pendingConfirmation, saving]);

  useEffect(() => {
    let cancelled = false;
    /** Args: none. Input: active Student session, owned plans/calendar and approved-class assignments.
     * Output: void; loads both personal and teacher-assigned items for the selected week.
     * Errors: personal API failures show an error; assignment failures keep the personal calendar available.
     */
    async function load(): Promise<void> {
      setLoading(true);
      setError(null);
      try {
        const [plansResult, calendarResult, assignmentsResult] = await Promise.allSettled([
          studyPlanApi.listPlans("ACTIVE"),
          studyPlanApi.getCalendar(weekWindow.from, weekWindow.to),
          assignmentApi.listForStudent(),
        ]);
        if (plansResult.status === "rejected") throw plansResult.reason;
        if (calendarResult.status === "rejected") throw calendarResult.reason;
        const plans = plansResult.value;
        const plan = plans.items.find((item) => item.id === selectedPlanId) ?? plans.items[0] ?? null;
        if (cancelled) return;
        setPlans(plans.items);
        setItems(calendarResult.value.items);
        setAssignments(assignmentsResult.status === "fulfilled" ? assignmentsResult.value : []);
        if (assignmentsResult.status === "rejected") setError("Không tải được bài tập giáo viên giao. Vui lòng thử lại.");
        setActivePlan(plan);
      } catch (loadError: unknown) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : "Không tải được kế hoạch học tập.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => { cancelled = true; };
  }, [weekWindow, reloadKey, selectedPlanId]);

  const weekItems = items
    .filter((item) => item.planId === activePlan?.id && item.status !== "CANCELLED" && (item.scheduledStart || item.dueAt))
    .sort((left, right) => Date.parse(left.scheduledStart ?? left.dueAt ?? "") - Date.parse(right.scheduledStart ?? right.dueAt ?? ""));
  const weekAssignments = assignments.filter((assignment) => {
    if (assignment.status !== "PUBLISHED" || !assignment.publishedAt) return false;
    const created = Date.parse(assignment.createdAt);
    const due = Date.parse(assignment.dueAt);
    return Number.isFinite(created) && Number.isFinite(due) && created < Date.parse(weekWindow.to) && due >= Date.parse(weekWindow.from);
  });

  /** Args: none. Input: account-zone week window. Output: refreshed Java calendar state. Errors: API failure propagated to the action caller. */
  async function refreshCurrentWeek(): Promise<void> {
    const calendar = await studyPlanApi.getCalendar(weekWindow.from, weekWindow.to);
    setItems(calendar.items);
  }

  /** Args: none. Input: selected owned plan. Output: void; opens the in-app archive confirmation.
   * Errors: no mutation occurs until the user confirms.
   */
  function requestArchivePlan(): void {
    if (!activePlan || saving) return;
    setError(null);
    setPendingConfirmation({ kind: "ARCHIVE_PLAN", planId: activePlan.id, planTitle: activePlan.title });
  }

  /** Args: local calendar date. Input: active owned plan. Output: void; opens dedicated schedule creation route. Errors: ignored when no plan is selected. */
  function openSchedule(date: Date): void {
    if (activePlan) router.push(`/plan/${encodeURIComponent(activePlan.id)}/items/new?type=STUDY_SESSION&date=${dateInputValue(date)}`);
  }

  /** Args: none. Input: active plan and visible week. Output: void; opens dedicated task creation route. Errors: ignored without an active plan. */
  function openTask(): void {
    if (activePlan) router.push(`/plan/${encodeURIComponent(activePlan.id)}/items/new?type=TASK&date=${dateInputValue(weekOffset === 0 ? new Date(`${today}T12:00:00Z`) : weekStart)}`);
  }

  /** Args: one active Student-owned plan ID. Input: the visible plan selector.
   * Output: void; updates the selected plan and mirrors it in the URL for refresh/back navigation.
   * Errors: none; Java ownership is revalidated when the page reloads plan data.
   */
  function selectPlan(planId: string): void {
    setSelectedPlanId(planId);
    router.replace(`/plan?planId=${encodeURIComponent(planId)}&date=${encodeURIComponent(dateInputValue(weekStart))}`);
  }

  /** Args: owned visible plan item. Input: current server status and lateCompleted flag.
   * Output: void; updates status through Java, then refreshes calendar and bell.
   * Errors: locked late completions are ignored; API errors are shown without changing local state.
   */
  async function toggleTask(item: StudyPlanItemRecord): Promise<void> {
    if (saving || item.lateCompleted) return;
    setSaving(true);
    setError(null);
    try {
      await studyPlanApi.changeItemStatus(
        item.id,
        item.status === "COMPLETED" ? "TODO" : "COMPLETED",
        item.status === "COMPLETED" ? undefined : `study-plan-${item.id}-${crypto.randomUUID()}`
      );
      window.dispatchEvent(new Event("studyflow:notifications-updated"));
      await refreshCurrentWeek();
    } catch (statusError: unknown) {
      setError(statusError instanceof Error ? statusError.message : "Không cập nhật được trạng thái.");
    } finally { setSaving(false); }
  }

  /** Args: one visible owned plan item. Input: selected item awaiting confirmation.
   * Output: void; opens the in-app permanent-delete confirmation. Errors: no mutation occurs until confirmed.
   */
  function requestDeleteItem(item: StudyPlanItemRecord): void {
    if (saving) return;
    setError(null);
    setPendingConfirmation({ kind: "DELETE_ITEM", item });
  }

  /** Args: none. Input: pending owner-confirmed archive/delete action and Java public API.
   * Output: Promise<void>; archives a plan or permanently deletes an item and its history, then reloads the view.
   * Errors: API/ownership errors stay visible in the confirmation dialog; failed actions remain retryable.
   */
  async function confirmPendingAction(): Promise<void> {
    const confirmation = pendingConfirmation;
    if (!confirmation || saving) return;
    setSaving(true);
    setError(null);
    try {
      if (confirmation.kind === "ARCHIVE_PLAN") {
        await studyPlanApi.archivePlan(confirmation.planId);
        setPendingConfirmation(null);
        setSelectedPlanId(null);
        setReloadKey((value) => value + 1);
      } else {
        await studyPlanApi.permanentlyDeleteItem(confirmation.item.planId, confirmation.item.id);
        setPendingConfirmation(null);
        await refreshCurrentWeek();
      }
    } catch (actionError: unknown) {
      if (confirmation.kind === "DELETE_ITEM" && actionError instanceof ApiClientError && actionError.status === 404) {
        setError("Backend chưa nhận API xóa nhiệm vụ mới. Hãy khởi động lại backend rồi thử lại.");
      } else {
        setError(actionError instanceof Error ? actionError.message : "Không thể hoàn tất thao tác.");
      }
    } finally {
      setSaving(false);
    }
  }

  /** Args: owned plan item. Input: Java late-completion lock. Output: void; opens dedicated item editor. Errors: locked items are ignored. */
  function openEdit(item: StudyPlanItemRecord): void {
    if (!item.lateCompleted) router.push(`/plan/${encodeURIComponent(item.planId)}/items/${encodeURIComponent(item.id)}/edit`);
  }

  const weekLabel = `${formatDate(weekStart)} – ${formatDate(addDays(weekStart, 6))}/${addDays(weekStart, 6).getUTCFullYear()}`;

  return (
    <main className="space-y-6 pb-12">
      <header className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <span className="rounded-xl bg-red-50 p-2 text-red-700"><CalendarCheck className="h-5 w-5" /></span>
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900">Kế hoạch &amp; Lịch học cá nhân</h1>
            <p className="mt-1 text-sm text-slate-500">Lịch và nhiệm vụ được lưu trong tài khoản của bạn.</p>
          </div>
        </div>
        {activePlan && <button type="button" onClick={() => openSchedule(weekOffset === 0 ? new Date(`${today}T12:00:00Z`) : weekDays[0].date)} className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-red-800"><Plus className="h-4 w-4" />Thêm lịch học</button>}
      </header>

      {error && <ErrorAlert message={error} onRetry={() => setReloadKey((value) => value + 1)} />}

      {loading ? (
        <div className="flex justify-center py-16"><LoadingSpinner size="lg" text="Đang tải kế hoạch..." /></div>
      ) : <>
          <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-col justify-between gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:p-5">
              <div>
                <h2 className="font-bold text-slate-900">{activePlan?.title ?? "Bài tập được giao"}</h2>
                <p className="mt-1 text-xs text-slate-500">Tuần {weekLabel}</p>
              </div>
              <nav aria-label="Chuyển tuần" className="flex items-center gap-2">
                <button type="button" onClick={() => setWeekOffset((offset) => offset - 1)} className="rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-50" aria-label="Tuần trước"><ChevronLeft className="h-4 w-4" /></button>
                <button type="button" onClick={() => setWeekOffset(0)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">Tuần này</button>
                <button type="button" onClick={() => setWeekOffset((offset) => offset + 1)} className="rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-50" aria-label="Tuần sau"><ChevronRight className="h-4 w-4" /></button>
              </nav>
            </div>

            <p className="px-4 pt-3 text-xs text-slate-500">Chọn ngày và giờ bất kỳ khi thêm lịch. Múi giờ tài khoản: {timeZone}.</p>
            <div className="flex flex-wrap gap-2 px-4 pt-2 text-xs font-semibold">
              <span className="rounded-full border border-sky-200 bg-sky-50 px-2.5 py-1 text-sky-800">Kế hoạch cá nhân</span>
              <span className="rounded-full border border-violet-200 bg-violet-50 px-2.5 py-1 text-violet-800">Bài tập giảng viên giao</span>
            </div>
            <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-7">
              {weekDays.map(({ date, name }) => {
                const dayItems = weekItems.filter((item) => dateInputValue(displayDateInWeek(item, weekStart, timeZone)) === dateInputValue(date));
                const dayAssignments = weekAssignments.filter((assignment) => dateInputValue(assignmentDisplayDate(assignment, weekStart, timeZone)) === dateInputValue(date));
                const dayPlan = activePlan && planCoversDate(activePlan, dateInputValue(date)) ? activePlan : null;
                return <section key={name} className="flex min-h-48 flex-col rounded-2xl border border-slate-200 bg-slate-50/60 p-3">
                  <h3 className="font-bold text-slate-800">{name} <span className="font-normal text-slate-500">{formatDate(date)}</span></h3>
                  <div className="mt-3 flex flex-1 flex-col gap-2">
                    {!dayPlan && dayItems.length === 0 && dayAssignments.length === 0 && <p className="py-4 text-center text-xs text-slate-400">Chưa có lịch</p>}
                    {dayPlan && <article className="rounded-xl border border-sky-300 bg-sky-100 p-2.5 text-xs">
                      <p className="font-bold text-sky-950">{dayPlan.title}</p>
                      <p className="mt-1 font-semibold text-sky-800">Kế hoạch cá nhân</p>
                      <p className="mt-1 text-sky-800">{planDateLabel(dayPlan.startDate)} – {planDateLabel(dayPlan.endDate)}</p>
                    </article>}
                    {dayItems.map((item) => <article key={item.id} className="rounded-xl border border-sky-200 bg-sky-50 p-2.5 text-xs">
                      <p className="font-bold text-slate-800">{item.title}</p>
                      {item.description && <p className="mt-1 text-slate-600">{item.description}</p>}
                      <p className="mt-1 text-slate-600">{item.type === "TASK" ? `Hạn ${localTime(item.dueAt, timeZone)} · Nhiệm vụ` : `${localTime(item.scheduledStart, timeZone)}–${localTime(item.scheduledEnd, timeZone)} · ${item.type === "QUIZ" ? "Ôn Quiz" : "Tự học"}`}</p>
                      <p className="mt-1 text-slate-500">{item.lateCompleted ? "Hoàn thành muộn" : item.status === "COMPLETED" ? "Đã hoàn thành" : item.status === "OVERDUE" ? "Quá hạn · Chưa hoàn thành" : "Chưa hoàn thành"}</p>
                    </article>)}
                    {dayAssignments.map((assignment) => <article key={`assignment-${assignment.id}`} className="rounded-xl border border-violet-200 bg-violet-50 p-2.5 text-xs">
                      <p className="font-bold text-slate-800">{assignment.title}</p>
                      <p className="mt-1 text-violet-700">Bài tập giáo viên giao</p>
                      <p className="mt-1 text-slate-600">Bắt đầu {formatDateTime(assignment.createdAt, timeZone)}</p>
                      <p className="mt-1 text-slate-600">Hạn nộp {formatDateTime(assignment.dueAt, timeZone)}</p>
                      <p className={`mt-1 font-semibold ${assignment.submission ? "text-emerald-700" : "text-red-700"}`}>{assignmentStateLabel(assignment, now)}</p>
                      <Link href={`/assignments/${encodeURIComponent(assignment.id)}`} className="mt-1 inline-block font-semibold text-violet-700 underline">Xem và nộp bài</Link>
                    </article>)}
                  </div>
                  {activePlan && <button type="button" onClick={() => openSchedule(date)} className="mt-3 rounded-xl border border-dashed border-slate-300 px-2 py-2 text-xs font-semibold text-red-700 hover:border-red-300 hover:bg-red-50">+ Thêm lịch</button>}
                </section>;
              })}
            </div>
          </section>

          <section aria-labelledby="plan-selector-title" className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <h2 id="plan-selector-title" className="font-bold text-slate-900">Chọn kế hoạch cá nhân</h2>
                <p className="mt-1 text-xs text-slate-500">Chọn một kế hoạch bên dưới để xem và quản lý lịch của kế hoạch đó.</p>
              </div>
              <span className="text-xs font-semibold text-slate-500">{plans.length} kế hoạch đang hoạt động</span>
            </div>

            {plans.length > 0 ? <div role="radiogroup" aria-label="Các kế hoạch cá nhân" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {plans.map((plan) => {
                const selected = plan.id === activePlan?.id;
                return <button key={plan.id} type="button" role="radio" aria-checked={selected} disabled={saving} onClick={() => selectPlan(plan.id)} className={`rounded-2xl border p-4 text-left ${selected ? "border-red-700 bg-red-50 ring-1 ring-red-700" : "border-slate-200 bg-white"}`}>
                  <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold ${selected ? "bg-red-700 text-white" : "bg-slate-100 text-slate-600"}`}>{selected ? "Đang chọn" : "Chọn kế hoạch"}</span>
                  <span className="mt-2 block text-sm font-bold text-slate-900">{plan.title}</span>
                  <span className="mt-1 block text-xs text-slate-500">Ngày kế hoạch: {planDateLabel(plan.startDate)}</span>
                </button>;
              })}
            </div> : <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-5 text-center">
              <CalendarCheck className="mx-auto h-8 w-8 text-slate-400" />
              <p className="mt-2 text-sm font-bold text-slate-800">Bạn chưa có kế hoạch cá nhân</p>
              <p className="mt-1 text-xs text-slate-500">Tạo kế hoạch đầu tiên để thêm lịch tự học, ôn Quiz và nhiệm vụ.</p>
              <Link href="/plan/new" className="mt-4 inline-flex rounded-xl bg-red-700 px-4 py-2.5 text-sm font-bold text-white">Tạo kế hoạch cá nhân</Link>
            </div>}

            <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
              <Link href="/plan/new" className="rounded-xl bg-red-700 px-4 py-2 text-sm font-bold text-white">Tạo kế hoạch mới</Link>
              {activePlan && <Link href={`/plan/${encodeURIComponent(activePlan.id)}/edit`} className="rounded-xl border border-red-300 px-4 py-2 text-sm font-semibold text-red-700">Sửa kế hoạch đang chọn</Link>}
              {activePlan && <button type="button" disabled={saving} onClick={requestArchivePlan} className="rounded-xl border border-red-300 px-4 py-2 text-sm font-semibold text-red-700 disabled:opacity-50">Lưu trữ kế hoạch</button>}
            </div>
          </section>

          <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div><h2 className="font-bold text-slate-900">Danh sách nhiệm vụ ({weekItems.filter((item) => item.status === "COMPLETED").length + weekAssignments.filter((assignment) => !!assignment.submission).length}/{weekItems.length + weekAssignments.length} hoàn thành)</h2><p className="mt-1 text-xs text-slate-500">Tuần {weekLabel} · Gồm lịch cá nhân và bài tập giáo viên giao.</p></div>
              {activePlan && <button type="button" onClick={openTask} className="inline-flex items-center gap-2 rounded-xl border border-red-200 px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50"><Plus className="h-4 w-4" />Thêm nhiệm vụ</button>}
            </div>
            {weekItems.length === 0 && weekAssignments.length === 0 ? <p className="rounded-xl bg-slate-50 p-5 text-center text-sm text-slate-500">Tuần này chưa có lịch học hoặc nhiệm vụ.</p> : <div className="grid gap-3 md:grid-cols-2">
              {weekItems.map((item) => <article key={item.id} className={`flex items-start gap-3 rounded-2xl border p-3.5 ${item.status === "COMPLETED" ? "border-slate-200 bg-slate-50" : "border-slate-200 bg-white"}`}>
                <input type="checkbox" disabled={saving || item.lateCompleted} checked={item.status === "COMPLETED"} onChange={() => void toggleTask(item)} className="mt-1 h-4 w-4 accent-red-700" aria-label={`Đánh dấu ${item.title} ${item.status === "COMPLETED" ? "chưa hoàn thành" : "hoàn thành"}`} />
                <div className="min-w-0 flex-1"><p className={`text-sm font-semibold ${item.status === "COMPLETED" ? "text-slate-400 line-through" : "text-slate-800"}`}>{item.title}</p><p className="mt-1 text-xs text-slate-500">{item.type === "QUIZ" ? "Ôn Quiz" : item.type === "STUDY_SESSION" ? "Tự học" : "Nhiệm vụ"}{item.description ? ` · ${item.description}` : ""}</p><p className="mt-1 inline-flex items-center gap-1 text-xs text-slate-500"><Clock className="h-3 w-3" />{item.scheduledStart ? "Bắt đầu" : "Hạn"}: {formatDateTime(item.scheduledStart ?? item.dueAt ?? "", timeZone)}</p>{item.lateCompleted && <p className="mt-1 text-xs font-semibold text-amber-700">Hoàn thành muộn · chỉ có thể xóa</p>}{item.status === "OVERDUE" && <p className="mt-1 text-xs font-semibold text-red-700">Quá hạn · chưa hoàn thành</p>}</div>
                {!item.lateCompleted && <button type="button" disabled={saving} onClick={() => openEdit(item)} className="rounded p-1 text-slate-400 hover:text-red-700" aria-label={`Sửa nhiệm vụ ${item.title}`}><Pencil className="h-4 w-4" /></button>}
                <button type="button" disabled={saving} onClick={() => requestDeleteItem(item)} className="rounded p-1 text-slate-400 hover:text-red-700" aria-label={`Xóa nhiệm vụ ${item.title}`}><Trash2 className="h-4 w-4" /></button>
              </article>)}
              {weekAssignments.map((assignment) => <article key={`assignment-${assignment.id}`} className="rounded-2xl border border-violet-200 bg-violet-50 p-3.5">
                <p className="text-sm font-semibold text-slate-800">{assignment.title}</p>
                <p className="mt-1 text-xs font-semibold text-violet-700">Bài tập giáo viên giao · Chỉ xem</p>
                {assignment.description && <p className="mt-1 text-xs text-slate-600">{assignment.description}</p>}
                <p className="mt-1 text-xs text-slate-600">Bắt đầu: {formatDateTime(assignment.createdAt, timeZone)}</p>
                <p className="mt-1 text-xs text-slate-600">Hạn nộp: {formatDateTime(assignment.dueAt, timeZone)}</p>
                <p className={`mt-1 text-xs font-semibold ${assignment.submission ? "text-emerald-700" : "text-red-700"}`}>{assignmentStateLabel(assignment, now)}</p>
                <Link href={`/assignments/${encodeURIComponent(assignment.id)}`} className="mt-2 inline-block text-xs font-semibold text-violet-700 underline">Xem và nộp bài</Link>
              </article>)}
            </div>}
          </section>
      </>}

      {pendingConfirmation && <div
        className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
        onClick={(event) => {
          if (event.target === event.currentTarget && !saving) {
            setPendingConfirmation(null);
            setError(null);
          }
        }}
      >
        <section role="alertdialog" aria-modal="true" aria-labelledby="plan-confirmation-title" aria-describedby="plan-confirmation-description" className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl">
          <div className="flex items-start gap-4">
            <span className="rounded-2xl bg-red-50 p-3 text-red-700"><AlertTriangle className="h-5 w-5" aria-hidden="true" /></span>
            <div className="min-w-0 flex-1">
              <h2 id="plan-confirmation-title" className="font-bold text-slate-900">
                {pendingConfirmation.kind === "ARCHIVE_PLAN" ? "Lưu trữ kế hoạch?" : "Xóa nhiệm vụ?"}
              </h2>
              <p id="plan-confirmation-description" className="mt-2 text-sm leading-6 text-slate-600">
                {pendingConfirmation.kind === "ARCHIVE_PLAN"
                  ? `Lưu trữ kế hoạch “${pendingConfirmation.planTitle}”?`
                  : `Nhiệm vụ “${pendingConfirmation.item.title}”, lịch sử hoàn thành và thông báo liên quan sẽ bị xóa. Streak/thống kê học tập có thể thay đổi; thao tác này không thể hoàn tác.`}
              </p>
            </div>
            <button type="button" disabled={saving} onClick={() => { setPendingConfirmation(null); setError(null); }} aria-label="Đóng hộp xác nhận" className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"><X className="h-4 w-4" /></button>
          </div>
          {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          <div className="mt-6 flex justify-end gap-2 border-t border-slate-100 pt-4">
            <button type="button" autoFocus disabled={saving} onClick={() => { setPendingConfirmation(null); setError(null); }} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">Hủy</button>
            <button type="button" disabled={saving} onClick={() => void confirmPendingAction()} className="rounded-xl bg-red-700 px-4 py-2 text-sm font-bold text-white hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-50">
              {saving ? "Đang xử lý..." : pendingConfirmation.kind === "ARCHIVE_PLAN" ? "Lưu trữ kế hoạch" : "Xóa nhiệm vụ"}
            </button>
          </div>
        </section>
      </div>}
    </main>
  );
}
