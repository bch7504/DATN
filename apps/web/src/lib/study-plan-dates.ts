export interface PlanDateRange {
  startDate: string;
  endDate: string;
}

/** Args: required ISO instant/Date and IANA account zone. Output: account-local YYYY-MM-DDTHH:mm. Errors: RangeError for invalid date/zone; no side effects. */
export function planDateTimeInput(value: string | Date, timeZone: string): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) throw new RangeError("Thời gian không hợp lệ.");
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes): string => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year").padStart(4, "0")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}`;
}

/**
 * Args: required YYYY-MM-DDTHH:mm form value and IANA account zone; optional original Java instant when editing.
 * Input: wall-clock time in the account zone, independent of the browser zone. An unchanged existing value preserves its instant.
 * Output: one UTC ISO instant. Errors: RangeError for invalid dates/zones, a DST gap or ambiguous new wall-clock time;
 * caller retains inputs and asks the user to choose another time. No network/storage or plan mutations.
 */
export function planInputToInstant(value: string, timeZone: string, originalInstant?: string | null): string {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) throw new RangeError("Ngày giờ không hợp lệ.");
  const civil = Date.parse(`${value}:00.000Z`);
  if (!Number.isFinite(civil) || new Date(civil).toISOString().slice(0, 16) !== value) {
    throw new RangeError("Ngày giờ không hợp lệ.");
  }
  if (originalInstant && planDateTimeInput(originalInstant, timeZone) === value) return new Date(originalInstant).toISOString();
  const matches = new Set<number>();
  // Probe both sides of a possible offset transition, then verify every candidate by a full round trip.
  for (const hours of [-36, 0, 36]) {
    const probe = civil + hours * 3_600_000;
    const offset = Date.parse(`${planDateTimeInput(new Date(probe), timeZone)}:00.000Z`) - probe;
    const candidate = civil - offset;
    if (planDateTimeInput(new Date(candidate), timeZone) === value) matches.add(candidate);
  }
  if (matches.size === 0) throw new RangeError("Giờ đã chọn không tồn tại trong múi giờ tài khoản do đổi giờ mùa. Hãy chọn giờ khác.");
  if (matches.size > 1) throw new RangeError("Giờ đã chọn bị trùng do đổi giờ mùa trong múi giờ tài khoản. Hãy chọn giờ khác.");
  return new Date([...matches][0]).toISOString();
}

/**
 * Args: plan with inclusive YYYY-MM-DD startDate/endDate, and a required YYYY-MM-DD calendar date.
 * Input: a validated Java study plan and a local calendar day; no task or learning event is created.
 * Output: true when the day falls within the plan's date range, including both endpoints.
 * Errors: none; malformed or reversed ranges return false.
 */
export function planCoversDate(plan: PlanDateRange, date: string): boolean {
  const isoDate = /^\d{4}-\d{2}-\d{2}$/;
  if (!isoDate.test(plan.startDate) || !isoDate.test(plan.endDate) || !isoDate.test(date) || plan.startDate > plan.endDate) return false;
  return plan.startDate <= date && date <= plan.endDate;
}

/**
 * Args: required existing ISO date range, optional schedule/deadline strings, and required IANA account time zone.
 * Input: an owned plan and timestamps (ISO instants or account-local datetime inputs); no persisted data changes.
 * Output: a new date range covering both the entire existing plan and every supplied timestamp in the account zone.
 * Errors: RangeError for a malformed/reversed plan range, invalid timestamp, or unsupported time zone; caller shows validation.
 */
export function requiredPlanRange(plan: PlanDateRange, times: readonly (string | null | undefined)[], timeZone: string): PlanDateRange {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(plan.startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(plan.endDate) || plan.startDate > plan.endDate) {
    throw new RangeError("Khoảng ngày của kế hoạch không hợp lệ.");
  }
  const formatter = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
  const result = { startDate: plan.startDate, endDate: plan.endDate };
  for (const value of times) {
    if (!value) continue;
    const date = new Date(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) ? planInputToInstant(value, timeZone) : value);
    if (!Number.isFinite(date.getTime())) throw new RangeError("Thời gian của lịch hoặc nhiệm vụ không hợp lệ.");
    const parts = formatter.formatToParts(date);
    const day = ["year", "month", "day"].map((type) => parts.find((part) => part.type === type)?.value).join("-");
    if (day < result.startDate) result.startDate = day;
    if (day > result.endDate) result.endDate = day;
  }
  return result;
}

/** Args: required YYYY-MM-DD date. Input: Java plan date without time zone conversion. Output: DD/MM/YYYY label; no side effects. Errors: none; malformed input is returned unchanged. */
export function planDateLabel(value: string): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value.split("-").reverse().join("/") : value;
}
