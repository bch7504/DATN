import { getApiUrl } from "./env";
import type { CreateTeacherInput, AdminAiUsageReport, AiUsageTotals } from "@/types/admin";
import type { FeedbackInput, FeedbackReport, FeedbackReporterRole } from "@/types/feedback";
import type { OpeningRequest, SubmitOpeningRequest, ApproveOpeningRequest } from "@/types/course-opening";
import { User, LoginRequest, RegisterRequest, RegistrationStatusResponse, VerifyRegistrationRequest, ResendVerificationRequest, } from "@/types/auth";
import { ApiErrorEnvelope, PaginatedList } from "@/types/api";
import { Subject, Semester, CourseOffering, CourseEnrollment, CreateOfferingRequest, } from "@/types/course-offering";
import { TeacherDocument, PersonalDocument, CourseMaterialTutorHistory, CourseMaterialTutorResponse, CourseMaterialType, PageNote, SlideTextLayer, TeacherResourceLibrary, TeacherLibraryItemType, TutorSources, } from "@/types/material";
import { ChatConversation, ChatMessage, CreateConversationRequest, SendMessageRequest, } from "@/types/chat";
import { Quiz, QuizDraft, QuizAttempt, CreateQuizDraftRequest, AcceptQuizRequest, SubmitQuizAttemptRequest, StartQuizAttemptResponse, SubmitAttemptResponse, } from "@/types/quiz";
import { ReviewItem, CourseReviewSummary, CourseReviewWorkspace, DailyGoalProgress, DailyGoalConfig, StudyStreak, } from "@/types/review";
import { StudentNotification } from "@/types/notification";
import type { AdminDashboard, AdminUser, AdminUserRole, AdminUserStatus, AdminUserUpdate, AdminSubject, AdminSubjectInput, AdminSemester, AdminSemesterInput, AdminOffering, AdminOfferingStatus, AdminFeedback, AdminFeedbackStatus, AdminFeedbackUpdate, AdminSystemLog, AdminSettings, AdminPage } from "@/types/admin";
export type StudyPlanStatus = "ACTIVE" | "COMPLETED" | "ARCHIVED";
export type StudyPlanItemType = "STUDY_SESSION" | "TASK" | "QUIZ";
export type StudyPlanItemStatus = "TODO" | "OVERDUE" | "COMPLETED" | "CANCELLED" | "DELETED";
export interface StudyPlanRecord {
    id: string;
    title: string;
    description: string | null;
    startDate: string;
    endDate: string;
    status: StudyPlanStatus;
    createdAt: string;
    updatedAt: string;
}
export interface StudyPlanItemRecord {
    id: string;
    planId: string;
    title: string;
    description: string | null;
    type: StudyPlanItemType;
    scheduledStart: string | null;
    scheduledEnd: string | null;
    dueAt: string | null;
    reminderAt: string | null;
    status: StudyPlanItemStatus;
    completedAt: string | null;
    lateCompleted: boolean;
    createdAt: string;
    updatedAt: string;
}
export interface SaveStudyPlanItemInput {
    title: string;
    description?: string;
    type: StudyPlanItemType;
    scheduledStart?: string;
    scheduledEnd?: string;
    dueAt?: string;
    reminderMinutesBefore?: number;
}
/**
 * Standard typed API client error encapsulating the Java backend error envelope.
 */
export class ApiClientError extends Error {
    public readonly code: string;
    public readonly status: number;
    public readonly details?: Record<string, unknown>;
    public readonly traceId?: string;
    constructor(status: number, envelope: ApiErrorEnvelope) {
        super(envelope.message || `Lá»—i API mÃ£ ${status}`);
        this.name = "ApiClientError";
        this.code = envelope.code || "UNKNOWN_ERROR";
        this.status = status;
        this.details = envelope.details;
        this.traceId = envelope.traceId;
    }
}
type BackendTeacherCourseOffering = {
    id: string;
    code: string;
    name: string;
    subjectId: string;
    subjectCode?: string;
    subjectName?: string;
    semesterId: string;
    semesterName?: string;
    teacherId: string;
    teacherName?: string;
    status: CourseOffering["status"];
    rawJoinCode?: string | null;
    joinCode?: string;
    joinCodeHint?: string;
    joinEnabled?: boolean;
    joinCodeActive?: boolean;
    joinCodeEnabled?: boolean;
    enrolledCount?: number;
    pendingCount?: number;
    materialsCount?: number;
    createdAt: string;
};
function mapTeacherCourseOffering(offering: BackendTeacherCourseOffering): CourseOffering {
    return {
        id: offering.id,
        code: offering.code,
        name: offering.name,
        subjectId: offering.subjectId,
        subjectCode: offering.subjectCode || "",
        subjectName: offering.subjectName || "",
        semesterId: offering.semesterId,
        semesterName: offering.semesterName || "",
        teacherId: offering.teacherId,
        teacherName: offering.teacherName || "",
        joinCode: offering.rawJoinCode || offering.joinCode || "",
        joinCodeHint: offering.joinCodeHint,
        joinCodeEnabled: offering.joinEnabled ??
            offering.joinCodeActive ??
            offering.joinCodeEnabled ??
            false,
        status: offering.status,
        enrolledCount: offering.enrolledCount ?? 0,
        pendingCount: offering.pendingCount ?? 0,
        materialsCount: offering.materialsCount ?? 0,
        createdAt: offering.createdAt
    };
}
function mapEnrollment(item: any): CourseEnrollment {
    return {
        id: item.id,
        offeringId: item.courseOfferingId || item.offeringId || "",
        offeringCode: item.courseCode || item.courseOfferingCode || item.offeringCode || "",
        offeringName: item.courseName || item.courseOfferingName || item.offeringName || "",
        subjectName: item.subjectName || "",
        semesterName: item.semesterName || "",
        teacherName: item.teacherName || "",
        studentId: item.studentId || "",
        studentName: item.studentName || "",
        studentEmail: item.studentEmail || "",
        status: item.status,
        requestedAt: item.requestedAt,
        approvedAt: item.decidedAt || item.approvedAt,
        rejectedReason: item.decisionNote || item.decisionReason || item.rejectedReason
    };
}
function mapStudentCourseOffering(item: any): CourseOffering {
    return {
        id: item.id,
        code: item.code,
        name: item.name,
        subjectId: item.subjectId,
        subjectCode: item.subjectCode || "",
        subjectName: item.subjectName || "",
        semesterId: item.semesterId,
        semesterName: item.semesterName || "",
        teacherId: item.teacherId || "",
        teacherName: item.teacherName || "",
        joinCode: "",
        joinCodeEnabled: false,
        status: item.status,
        enrolledCount: item.enrolledCount ?? 0,
        pendingCount: 0,
        materialsCount: item.materialsCount ?? 0,
        createdAt: item.createdAt || new Date().toISOString()
    };
}
// In-memory token storage (persists in session memory without using localStorage)
let inMemoryAccessToken: string | null = null;
let refreshInFlight: Promise<boolean> | null = null;
if (typeof window !== "undefined") {
    try {
        inMemoryAccessToken = window.sessionStorage?.getItem("sf_access_token") || null;
    }
    catch {
    }
}
function setInMemoryToken(token: string | null): void {
    inMemoryAccessToken = token;
    if (typeof window !== "undefined") {
        try {
            if (token) {
                window.sessionStorage?.setItem("sf_access_token", token);
            }
            else {
                window.sessionStorage?.removeItem("sf_access_token");
            }
        }
        catch {
        }
    }
}
/** Args: none. Input: browser refresh cookie issued by Java; no expired bearer token is sent.
 * Output: true and the new access token/cookie after rotation, false for an invalid refresh session.
 * Errors: network/5xx responses propagate so transient outages do not silently log the user out.
 */
async function refreshAccessSession(): Promise<boolean> {
    const response = await requestJava(`${getApiUrl()}/auth/refresh`, {
        method: "POST",
        credentials: "include"
    });
    if (response.status === 401 || response.status === 403) {
        setInMemoryToken(null);
        return false;
    }
    if (!response.ok) {
        throw new ApiClientError(response.status, {
            code: "SESSION_REFRESH_FAILED",
            message: "Không thể làm mới phiên đăng nhập. Vui lòng thử lại."
        });
    }
    if (response.status === 204) {
        setInMemoryToken(null);
        return true;
    }
    const body: unknown = await response.json();
    if (!body || typeof body !== "object") {
        setInMemoryToken(null);
        return true;
    }
    const result = body as {
        accessToken?: unknown;
        token?: unknown;
    };
    const token = typeof result.accessToken === "string" ? result.accessToken
        : typeof result.token === "string" ? result.token : null;
    setInMemoryToken(token);
    return true;
}
/** Args: none. Input: current browser session; calls refresh at most once across concurrent requests.
 * Output: true after rotation or false for an invalid refresh cookie. Errors: network/server errors propagate.
 */
function refreshSessionOnce(): Promise<boolean> {
    if (!refreshInFlight) {
        refreshInFlight = refreshAccessSession().finally(() => { refreshInFlight = null; });
    }
    return refreshInFlight;
}
/** Args: Java URL, request options and refresh permission. Input: one authenticated API request.
 * Output: Java response, retrying exactly once after a 401 and successful refresh.
 * Errors: transport/refresh failures propagate; exhausted sessions notify AuthProvider.
 */
async function requestWithSessionRefresh(url: string, options: RequestInit, allowRefresh: boolean): Promise<Response> {
    let response = await requestJava(url, options);
    if (response.status !== 401 || !allowRefresh)
        return response;
    if (!(await refreshSessionOnce())) {
        if (typeof window !== "undefined")
            window.dispatchEvent(new Event("studyflow:session-expired"));
        return response;
    }
    const headers = new Headers(options.headers);
    if (inMemoryAccessToken)
        headers.set("Authorization", `Bearer ${inMemoryAccessToken}`);
    else
        headers.delete("Authorization");
    response = await requestJava(url, { ...options, headers, credentials: "include" });
    if (response.status === 401) {
        setInMemoryToken(null);
        if (typeof window !== "undefined")
            window.dispatchEvent(new Event("studyflow:session-expired"));
    }
    return response;
}
/**
 * Generic HTTP request helper calling Java backend at /api/v1 with HttpOnly cookie credentials.
 * Args: required relative API endpoint, optional RequestInit. Input: authenticated browser session.
 * Output: parsed T or null for an empty response. Errors: ApiClientError for HTTP/network errors;
 * JSON parse failures propagate. Mutations are never automatically retried.
 */
export async function apiFetch<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const baseUrl = getApiUrl();
    const url = `${baseUrl}${endpoint.startsWith("/") ? endpoint : `/${endpoint}`}`;
    const headers = new Headers(options.headers || {});
    if (!headers.has("Content-Type") && !(options.body instanceof FormData)) {
        headers.set("Content-Type", "application/json");
    }
    if (inMemoryAccessToken && !headers.has("Authorization")) {
        headers.set("Authorization", `Bearer ${inMemoryAccessToken}`);
    }
    const response = await requestWithSessionRefresh(url, {
        ...options,
        headers,
        credentials: "include"
    }, !endpoint.startsWith("/auth/"));
    if (!response.ok) {
        let errorEnvelope: ApiErrorEnvelope = {
            code: "HTTP_ERROR",
            message: `Yêu cầu thất bại với mã trạng thái ${response.status}`
        };
        try {
            const parsed = await response.json();
            if (parsed && typeof parsed === "object") {
                errorEnvelope = {
                    code: parsed.code || "HTTP_ERROR",
                    message: parsed.message || errorEnvelope.message,
                    details: parsed.details,
                    traceId: parsed.traceId
                };
            }
        }
        catch {
        }
        if (response.status === 403 && errorEnvelope.code === "FORBIDDEN" && endpoint !== "/me" && typeof window !== "undefined") {
            // Revalidate the shared cookie after a possible role change in another tab; never retry this request.
            window.dispatchEvent(new Event("studyflow:session-check"));
        }
        throw new ApiClientError(response.status, errorEnvelope);
    }
    if (response.status === 204 || response.headers.get("content-length") === "0") {
        return null as T;
    }
    return response.json();
}
/** Args: Java URL and request options. Output: raw response. Errors: translates network failures without logging data;
 * AbortError propagates unchanged. No retry, no demo fallback, no extra side effects beyond the HTTP call.
 */
async function requestJava(url: string, options: RequestInit): Promise<Response> {
    try {
        return await fetch(url, options);
    }
    catch (error: unknown) {
        if (error instanceof Error && error.name === "AbortError")
            throw error;
        throw new ApiClientError(0, { code: "NETWORK_UNAVAILABLE", message: "Không kết nối được máy chủ. Kiểm tra backend đang chạy, địa chỉ API và kết nối mạng rồi thử lại." });
    }
}
/** Fetches an owner-authorized file through Java and returns it as a browser Blob.
 * @param endpoint Java API download path
 * @returns downloaded file contents
 * @throws ApiClientError when the API rejects the request
 */
export async function apiDownload(endpoint: string): Promise<Blob> {
    const response = await requestWithSessionRefresh(`${getApiUrl()}${endpoint.startsWith("/") ? endpoint : `/${endpoint}`}`, {
        credentials: "include",
        headers: inMemoryAccessToken ? { Authorization: `Bearer ${inMemoryAccessToken}` } : undefined
    }, true);
    if (!response.ok) {
        throw new ApiClientError(response.status, {
            code: "DOWNLOAD_FAILED",
            message: "Không thể tải tệp đính kèm."
        });
    }
    return response.blob();
}
/** Args: list endpoint without pagination. Input: authenticated session; Java page or legacy array.
 * Output: every page in order. Errors: API failures propagate; malformed/repeated page metadata is rejected.
 */
async function fetchAllPages<T>(endpoint: string): Promise<T[]> {
    const items: T[] = [];
    for (let page = 0;; page++) {
        const separator = endpoint.includes("?") ? "&" : "?";
        const result = await apiFetch<PaginatedList<T> | T[]>(`${endpoint}${separator}page=${page}&size=100`);
        if (Array.isArray(result))
            return result;
        if (!Array.isArray(result.items) || result.page !== page || !Number.isInteger(result.totalPages) || result.totalPages < 0) {
            throw new ApiClientError(502, { code: "INVALID_API_RESPONSE", message: "Dữ liệu phân trang không hợp lệ. Vui lòng tải lại." });
        }
        items.push(...result.items);
        if (page + 1 >= result.totalPages)
            return items;
        if (result.items.length === 0)
            throw new ApiClientError(502, { code: "INVALID_API_RESPONSE", message: "Danh sách bị gián đoạn. Vui lòng tải lại." });
    }
}
export type AssignmentAttachment = {
    id: string;
    fileName: string;
    contentType: string;
    sizeBytes: number;
};
export type AssignmentSubmission = {
    id: string;
    answerText: string | null;
    submittedAt: string;
    status: "ON_TIME" | "LATE";
    score?: number | null;
    quizAttemptId: string | null;
    attachments: AssignmentAttachment[];
};
export type CourseAssignment = {
    id: string;
    courseOfferingId: string;
    type: "ESSAY" | "QUIZ";
    quizId: string | null;
    title: string;
    description: string;
    dueAt: string;
    status: "DRAFT" | "PUBLISHED";
    publishedAt: string | null;
    createdAt: string;
    submission?: AssignmentSubmission | null;
};
export type AssignmentStudentResult = {
    studentId: string;
    fullName: string;
    email: string;
    submissionState: "SUBMITTED" | "NOT_SUBMITTED";
    submittedAt: string | null;
    status: "ON_TIME" | "LATE" | null;
    answerText: string | null;
    score?: number | null;
    quizAttemptId: string | null;
    attachments: AssignmentAttachment[];
};
export type AssignmentStats = {
    assignmentId: string;
    title: string;
    type: "ESSAY" | "QUIZ";
    quizId: string | null;
    dueAt: string;
    approvedStudentCount: number;
    submittedCount: number;
    onTimeCount: number;
    lateCount: number;
    notSubmittedCount: number;
    students: AssignmentStudentResult[];
    questionAnalytics: Array<{
        questionId: string;
        questionOrder: number;
        questionText: string;
        submissionCount: number;
        wrongCount: number;
        wrongRatePercent: number;
    }>;
};
/** Assignment API client: all file transfers are proxied by the permission-checking Java API. */
export const assignmentApi = {
    /** Lists assignments for an owned class. @param offeringId class ID @returns assignments @throws ApiClientError */
    listForTeacher: (offeringId: string): Promise<CourseAssignment[]> => apiFetch(`/teacher/course-offerings/${encodeURIComponent(offeringId)}/assignments`),
    /** Creates a draft. @param offeringId class ID @param input title, description, dueAt @returns draft @throws ApiClientError */
    create: (offeringId: string, input: {
        title: string;
        description: string;
        dueAt: string;
        type?: "ESSAY" | "QUIZ";
        quizId?: string | null;
    }): Promise<CourseAssignment> => apiFetch(`/teacher/course-offerings/${encodeURIComponent(offeringId)}/assignments`, { method: "POST", body: JSON.stringify(input) }),
    /** Args: owned draft ID, complete title/description/future dueAt. Output: saved draft. Errors: API validation/ownership/state failures. */
    update: (assignmentId: string, input: {
        title: string;
        description: string;
        dueAt: string;
    }): Promise<CourseAssignment> => apiFetch(`/teacher/assignments/${encodeURIComponent(assignmentId)}`, { method: "PUT", body: JSON.stringify(input) }),
    /** Publishes a draft. @param assignmentId assignment ID @returns published assignment @throws ApiClientError */
    publish: (assignmentId: string): Promise<CourseAssignment> => apiFetch(`/teacher/assignments/${encodeURIComponent(assignmentId)}/publish`, { method: "POST" }),
    /** Reads class submission status. @param assignmentId assignment ID @returns per-student report @throws ApiClientError */
    stats: (assignmentId: string): Promise<AssignmentStats> => apiFetch(`/teacher/assignments/${encodeURIComponent(assignmentId)}/submissions`),
    /** Lists published assignments in approved classes. @returns assignments and own submission @throws ApiClientError */
    listForStudent: (): Promise<CourseAssignment[]> => apiFetch("/student/assignments"),
    /** Starts a published class Quiz assignment and returns questions without answer keys. */
    startQuiz: (assignmentId: string): Promise<StartQuizAttemptResponse> => apiFetch(`/student/assignments/${encodeURIComponent(assignmentId)}/quiz-attempts`, { method: "POST" }),
    /** Submits selected options for an existing assignment attempt; Java calculates the score. */
    submitQuiz: (assignmentId: string, attemptId: string, answers: Record<string, number>): Promise<SubmitAttemptResponse> => apiFetch(`/student/assignments/${encodeURIComponent(assignmentId)}/quiz-submissions`, {
        method: "POST", body: JSON.stringify({ attemptId, answers })
    }),
    /** Uploads a text response and 1-5 attachments. @param assignmentId assignment ID @param answerText optional response @param files selected files @returns saved submission @throws ApiClientError */
    submit: (assignmentId: string, answerText: string, files: File[]): Promise<AssignmentSubmission> => {
        if (files.length === 0) {
            return apiFetch(`/student/assignments/${encodeURIComponent(assignmentId)}/submissions`, {
                method: "POST", body: JSON.stringify({ answerText: answerText.trim() })
            });
        }
        const body = new FormData();
        if (answerText.trim())
            body.append("answerText", answerText.trim());
        files.forEach((file) => body.append("files", file));
        return apiFetch(`/student/assignments/${encodeURIComponent(assignmentId)}/submissions/attachments`, { method: "POST", body });
    },
    /** Downloads a student-owned attachment through Java. @param assignmentId assignment ID @param attachmentId attachment ID @returns Blob @throws ApiClientError */
    downloadForStudent: (assignmentId: string, attachmentId: string): Promise<Blob> => apiDownload(`/student/assignments/${encodeURIComponent(assignmentId)}/submissions/attachments/${encodeURIComponent(attachmentId)}/download`),
    /** Downloads a student attachment as owning teacher. @param assignmentId assignment ID @param studentId student ID @param attachmentId attachment ID @returns Blob @throws ApiClientError */
    downloadForTeacher: (assignmentId: string, studentId: string, attachmentId: string): Promise<Blob> => apiDownload(`/teacher/assignments/${encodeURIComponent(assignmentId)}/submissions/${encodeURIComponent(studentId)}/attachments/${encodeURIComponent(attachmentId)}/download`),
    /** Reads Java-scored question detail for one Student in a Teacher-owned Quiz assignment. */
    quizAttemptDetail: (assignmentId: string, studentId: string): Promise<SubmitAttemptResponse> => apiFetch(`/teacher/assignments/${encodeURIComponent(assignmentId)}/submissions/${encodeURIComponent(studentId)}/quiz-attempt`)
};
/**
 * Args: untrusted JSON from register/resend endpoint. Input: Java OTP timing response.
 * Output: validated pending status with ISO timestamps. Errors: ApiClientError 502 when
 * the server response cannot drive a safe verification/cooldown UI; no side effects.
 */
function parseRegistrationStatus(value: unknown): RegistrationStatusResponse {
    if (value && typeof value === "object") {
        const response = value as Record<string, unknown>;
        if (response.status === "VERIFICATION_REQUIRED" &&
            typeof response.expiresAt === "string" &&
            !Number.isNaN(Date.parse(response.expiresAt)) &&
            typeof response.resendAvailableAt === "string" &&
            !Number.isNaN(Date.parse(response.resendAvailableAt))) {
            return {
                status: "VERIFICATION_REQUIRED",
                expiresAt: response.expiresAt,
                resendAvailableAt: response.resendAvailableAt
            };
        }
    }
    throw new ApiClientError(502, {
        code: "INVALID_REGISTRATION_RESPONSE",
        message: "Máy chủ trả dữ liệu xác minh không hợp lệ. Vui lòng thử lại sau."
    });
}
/** Auth API client implementations. */
export const authApi = {
    async login(credentials: LoginRequest): Promise<User> {
        const res = await apiFetch<{
            accessToken?: string;
            token?: string;
            user?: User;
        }>("/auth/login", {
            method: "POST",
            body: JSON.stringify(credentials)
        });
        if (res?.accessToken) {
            setInMemoryToken(res.accessToken);
        }
        else if (res?.token) {
            setInMemoryToken(res.token);
        }
        if (res?.user) {
            return res.user;
        }
        return await this.getMe();
    },
    /**
     * Args: validated Student name, PTIT email and password.
     * Input: public registration form; Java sends an OTP but does not create an account yet.
     * Output: pending registration status and OTP/cooldown timestamps.
     * Errors: API validation, duplicate account, throttling or network errors propagate.
     */
    async register(data: RegisterRequest): Promise<RegistrationStatusResponse> {
        const response = await apiFetch<unknown>("/auth/register", {
            method: "POST",
            body: JSON.stringify(data)
        });
        return parseRegistrationStatus(response);
    },
    /**
     * Args: pending email and six-digit verification code.
     * Input: code received by the Student via email; Java validates the challenge.
     * Output: void on HTTP 204; the Student account is created by Java.
     * Errors: invalid, expired, exhausted or reused codes propagate as ApiClientError.
     */
    async verifyRegistration(data: VerifyRegistrationRequest): Promise<void> {
        await apiFetch<void>("/auth/verify-registration", {
            method: "POST",
            body: JSON.stringify(data)
        });
    },
    /**
     * Args: email of an unverified registration.
     * Input: Student explicitly requests a new code after the server cooldown.
     * Output: replacement OTP expiry and cooldown timestamps.
     * Errors: missing registration, cooldown, duplicate account or network errors propagate.
     */
    async resendVerification(data: ResendVerificationRequest): Promise<RegistrationStatusResponse> {
        const response = await apiFetch<unknown>("/auth/resend-verification", {
            method: "POST",
            body: JSON.stringify(data)
        });
        return parseRegistrationStatus(response);
    },
    async logout(): Promise<void> {
        setInMemoryToken(null);
        try {
            await apiFetch<void>("/auth/logout", {
                method: "POST"
            });
        }
        catch (err) {
            console.warn("Logout error:", err);
        }
    },
    async getMe(): Promise<User> {
        return apiFetch<User>("/me", { method: "GET" });
    }
};
/** Role-scoped feedback intake through Java; reporter identity stays server-owned. */
export const feedbackApi = {
    /**
     * Args: current Student/Teacher role and required type/title/content (30/200/10000 characters).
     * Input: authenticated browser session; reporter identity is never accepted from the form.
     * Output: persisted OPEN report after Java returns HTTP 201; inserts one feedback report.
     * Errors: 403 for an unsupported role, 422 INVALID_FEEDBACK for invalid fields,
     * 502 INVALID_FEEDBACK_RESPONSE for a malformed success payload,
     * or the Java authentication/validation/network error. No fabricated success or transport retry.
     */
    async submit(role: FeedbackReporterRole, input: FeedbackInput): Promise<FeedbackReport> {
        if (role !== "STUDENT" && role !== "TEACHER") {
            throw new ApiClientError(403, { code: "FORBIDDEN", message: "Chỉ sinh viên và giảng viên được gửi phản hồi tại đây." });
        }
        const payload = {
            type: typeof input?.type === "string" ? input.type.trim() : "",
            title: typeof input?.title === "string" ? input.title.trim() : "",
            content: typeof input?.content === "string" ? input.content.trim() : ""
        };
        if (!payload.type || payload.type.length > 30 || !payload.title || payload.title.length > 200 || !payload.content || payload.content.length > 10000) {
            throw new ApiClientError(422, { code: "INVALID_FEEDBACK", message: "Nhập loại phản hồi, tiêu đề tối đa 200 ký tự và nội dung tối đa 10.000 ký tự." });
        }
        const report = await apiFetch<FeedbackReport>(`/${role.toLowerCase()}/feedback-reports`, {
            method: "POST",
            body: JSON.stringify(payload)
        });
        if (!report || report.status !== "OPEN" || report.resolution !== null ||
            [report.id, report.reporterId, report.type, report.title, report.content, report.createdAt, report.updatedAt]
                .some((value) => typeof value !== "string" || !value.trim())) {
            throw new ApiClientError(502, { code: "INVALID_FEEDBACK_RESPONSE", message: "Chưa xác nhận được phản hồi đã lưu. Vui lòng kiểm tra lại với quản trị viên trước khi gửi lại." });
        }
        return report;
    }
};

/** Shared Catalog API (docs/api-plan.md Section 3). */
export const catalogApi = {
    async getSubjects(): Promise<Subject[]> {
        const res = await apiFetch<PaginatedList<Subject> | Subject[]>("/catalog/subjects?status=ACTIVE");
        return Array.isArray(res) ? res : res.items;
    },
    async getSemesters(): Promise<Semester[]> {
        const res = await apiFetch<PaginatedList<Semester> | Semester[]>("/catalog/semesters");
        return Array.isArray(res) ? res : res.items;
    }
};
/**
 * Student Course Offering & Enrollment API (docs/api-plan.md Section 4.1)
 */
export const studentApi = {
    async joinCourse(joinCode: string): Promise<CourseEnrollment> {
        const cleanCode = joinCode.trim().toUpperCase();
        if (!cleanCode) {
            throw new ApiClientError(422, {
                code: "INVALID_JOIN_CODE",
                message: "Mã tham gia lớp không được để trống."
            });
        }
        const res = await apiFetch<any>("/student/course-enrollments/join", {
            method: "POST",
            body: JSON.stringify({ joinCode: cleanCode })
        });
        return mapEnrollment(res);
    },
    async getEnrollments(): Promise<CourseEnrollment[]> {
        const res = await apiFetch<PaginatedList<any> | any[]>("/student/course-enrollments");
        const items = Array.isArray(res) ? res : (res?.items || []);
        return items.map(mapEnrollment);
    },
    async getOfferings(): Promise<CourseOffering[]> {
        const items = await fetchAllPages<CourseOffering>("/student/course-offerings");
        return items.map(mapStudentCourseOffering);
    },
    async getOfferingDetail(offeringId: string): Promise<CourseOffering> {
        const res = await apiFetch<any>(`/student/course-offerings/${offeringId}`);
        return mapStudentCourseOffering(res);
    }
};
/** Student Course Material PDF library, accessed only through the Java API. */
export const materialApi = {
    /** Args: authorized document UUID, one-based page. Input: Student session.
     * Output: current-version private marks/revision. Errors: Java Viewer/access or network errors. */
    getPageAnnotations(documentId: string, pageNumber: number): Promise<import("@/types/material").PageAnnotations> {
        return apiFetch(`/student/materials/${encodeURIComponent(documentId)}/pages/${pageNumber}/annotations`);
    },
    /** Args: document, page, normalized marks plus last server version/revision.
     * Output: saved revision. Errors: 409 version/concurrency, 422 bounds, auth/network errors.
     * Caller retains draft on failure; never auto-overwrite a conflict. */
    savePageAnnotations(documentId: string, pageNumber: number, body: import("@/types/material").SavePageAnnotations): Promise<import("@/types/material").PageAnnotations> {
        return apiFetch(`/student/materials/${encodeURIComponent(documentId)}/pages/${pageNumber}/annotations`, {
            method: "PUT", body: JSON.stringify(body),
        });
    },
    async getMaterials(offeringId?: string): Promise<TeacherDocument[]> {
        const endpoint = offeringId
            ? `/student/course-offerings/${offeringId}/materials`
            : "/student/materials";
        return fetchAllPages<TeacherDocument>(endpoint);
    },
    /**
     * Downloads one REFERENCE_PDF after Java validates the current Student and enrollment.
     * @param documentId required Course Material identifier classified as REFERENCE_PDF
     * @returns the authorized PDF as a browser Blob
     * @throws ApiClientError for invalid session, scope, type or storage failure
     */
    downloadReference(documentId: string): Promise<Blob> {
        return apiDownload(`/student/materials/${encodeURIComponent(documentId)}/download`);
    },
    /**
     * Loads one 1-based SLIDE_PDF page as PNG through the authenticated Java API.
     * @param documentId required Course Material identifier classified as SLIDE_PDF
     * @param pageNumber required positive 1-based page number
     * @returns PNG bytes for the selected slide
     * @throws ApiClientError for invalid page, session, scope, type or rendering failure
     */
    getSlideImage(documentId: string, pageNumber: number): Promise<Blob> {
        if (!Number.isInteger(pageNumber) || pageNumber < 1) {
            throw new ApiClientError(422, {
                code: "INVALID_PAGE_NUMBER",
                message: "Số slide phải là số nguyên lớn hơn hoặc bằng 1."
            });
        }
        return apiDownload(`/student/materials/${encodeURIComponent(documentId)}/slides/${pageNumber}`);
    },
    /**
     * Loads positioned text for selection over one rendered slide image.
     * @param documentId required authorized SLIDE_PDF identifier
     * @param pageNumber required positive 1-based slide number
     * @returns page dimensions and bounded text runs; never source PDF bytes
     * @throws ApiClientError for invalid page, session, scope or extraction failure
     */
    getSlideTextLayer(documentId: string, pageNumber: number): Promise<SlideTextLayer> {
        return apiFetch<SlideTextLayer>(`/student/materials/${encodeURIComponent(documentId)}/slides/${pageNumber}/text-layer`);
    },
    /** Args: authorized slide and page. Output: own persisted note or empty content. Errors: Java access/API errors. */
    getPageNote(documentId: string, pageNumber: number): Promise<PageNote> {
        return apiFetch<PageNote>(`/student/materials/${encodeURIComponent(documentId)}/pages/${pageNumber}/note`);
    },
    /** Args: authorized slide/page and content <=5,000 chars. Output: saved own note. Errors: Java validation/access errors. */
    savePageNote(documentId: string, pageNumber: number, content: string): Promise<PageNote> {
        if (content.length > 5000) {
            throw new ApiClientError(422, { code: "NOTE_TOO_LONG", message: "Ghi chú không được vượt quá 5.000 ký tự." });
        }
        return apiFetch<PageNote>(`/student/materials/${encodeURIComponent(documentId)}/pages/${pageNumber}/note`, {
            method: "PUT",
            body: JSON.stringify({ content })
        });
    },
    /**
     * Records a verified page view event to accrue Daily Goal and Study Streak in Java backend.
     * @param documentId required Course Material identifier
     * @param pageNumber required 1-based page viewed by Student
     */
    recordPageView(documentId: string, pageNumber: number): Promise<void> {
        if (!Number.isInteger(pageNumber) || pageNumber < 1) {
            return Promise.resolve();
        }
        // Local calendar date (en-CA = YYYY-MM-DD) so the key rolls over at local midnight, matching Java activity dates.
        const idempotencyKey = `view-${documentId}-${pageNumber}-${new Date().toLocaleDateString("en-CA")}`;
        return apiFetch<void>(`/student/materials/${encodeURIComponent(documentId)}/pages/${pageNumber}/view-events`, {
            method: "POST",
            headers: {
                "Idempotency-Key": idempotencyKey
            }
        });
    },
    /**
     * Sends one page-aware question to Java. Java validates enrollment/publication
     * before forwarding the authorized scope to the Python AI service.
     *
     * @param documentId required Course Material PDF identifier
     * @param pageNumber required 1-based page currently viewed by the Student
     * @param question required non-blank question, at most 2,000 characters
     * @returns a grounded answer or NO_EVIDENCE with page citations
     * @throws ApiClientError for validation, access or service failures
     */
    askTutor(documentId: string, pageNumber: number, question: string): Promise<CourseMaterialTutorResponse> {
        if (!Number.isInteger(pageNumber) || pageNumber < 1) {
            throw new ApiClientError(422, {
                code: "INVALID_PAGE_NUMBER",
                message: "Trang tài liệu phải là số nguyên lớn hơn hoặc bằng 1."
            });
        }
        const normalizedQuestion = question.trim();
        if (!normalizedQuestion || normalizedQuestion.length > 2000) {
            throw new ApiClientError(422, {
                code: "INVALID_QUESTION",
                message: "Câu hỏi phải có từ 1 đến 2000 ký tự."
            });
        }
        return apiFetch<CourseMaterialTutorResponse>(`/student/materials/${encodeURIComponent(documentId)}/pages/${pageNumber}/tutor`, { method: "POST", body: JSON.stringify({ question: normalizedQuestion }) });
    },
    /** Args: authorized Course Material ID. Output: Java-owned long-term Tutor history. Errors: access/API failures. */
    getTutorHistory(documentId: string): Promise<CourseMaterialTutorHistory> {
        if (!documentId.trim()) {
            throw new ApiClientError(422, {
                code: "INVALID_DOCUMENT_ID",
                message: "Mã tài liệu không hợp lệ."
            });
        }
        return apiFetch<CourseMaterialTutorHistory>(`/student/materials/${encodeURIComponent(documentId)}/tutor/history`);
    }
};
/**
 * Student Personal Documents API (docs/api-plan.md Section 4.4)
 */
export const personalDocApi = {
    async getDocuments(): Promise<PersonalDocument[]> {
        const res = await apiFetch<PaginatedList<PersonalDocument>>("/personal-documents");
        return res.items;
    },
    async uploadDocument(file: File): Promise<PersonalDocument> {
        // Policy check: only PDF
        if (!file.name.toLowerCase().endsWith(".pdf")) {
            throw new ApiClientError(415, {
                code: "UNSUPPORTED_MEDIA_TYPE",
                message: "Chỉ chấp nhận tệp PDF có lớp văn bản. Không nhận DOCX hoặc PPTX."
            });
        }
        if (file.size > 20 * 1024 * 1024) {
            throw new ApiClientError(413, {
                code: "FILE_TOO_LARGE",
                message: "KÃ­ch thÆ°á»›c tá»‡p vÆ°á»£t quÃ¡ giá»›i háº¡n cho phÃ©p (tá»‘i Ä‘a 20 MB)."
            });
        }
        const formData = new FormData();
        formData.append("file", file);
        return await apiFetch<PersonalDocument>("/personal-documents", {
            method: "POST",
            body: formData
        });
    },
    async deleteDocument(documentId: string): Promise<void> {
        await apiFetch<void>(`/personal-documents/${documentId}`, {
            method: "DELETE"
        });
    }
};
/**
 * Teacher Course Offering & Enrollment Management API (docs/api-plan.md Section 5)
 */
/** Proposal endpoints; Java enforces ownership, Admin decisions and course creation. */
export const openingRequestApi = {
    /** Args: none. Input: Teacher session. Output: assigned canonical subject. Errors: 401/403/409 or HTTP. */
    getAssignedSubject(): Promise<Subject> { return apiFetch<Subject>("/teacher/subject"); },
    /** Args: validated proposal. Output: PENDING metadata without join code. Errors: Java auth/validation. */
    submit(input: SubmitOpeningRequest): Promise<OpeningRequest> {
        return apiFetch("/teacher/course-opening-requests", { method: "POST", body: JSON.stringify(input) });
    },
    /** Args: none. Output: current Teacher's proposals across all pages. Errors: Java auth/transport. */
    own(): Promise<OpeningRequest[]> { return fetchAllPages<OpeningRequest>("/teacher/course-opening-requests"); },
    /** Args: optional status and page>=0 default0. Output: Admin page (size20). Errors: Java auth/validation. */
    adminList(status?: string, page = 0): Promise<PaginatedList<OpeningRequest>> {
        const query = new URLSearchParams({ page: String(page), size: "20" });
        if (status) query.set("status", status);
        return apiFetch(`/admin/course-opening-requests?${query}`);
    },
    /** Args: request ID and canonical fields. Output: approved proposal/course ID. Errors: Java 404/409/422. */
    approve(id: string, input: ApproveOpeningRequest): Promise<OpeningRequest> {
        return apiFetch(`/admin/course-opening-requests/${encodeURIComponent(id)}/approve`, { method: "POST", body: JSON.stringify(input) });
    },
    /** Args: request ID, reason 1..1000. Output: rejected proposal. Errors: Java auth/validation/state. */
    reject(id: string, reason: string): Promise<OpeningRequest> {
        return apiFetch(`/admin/course-opening-requests/${encodeURIComponent(id)}/reject`, { method: "POST", body: JSON.stringify({ reason }) });
    },
};
export const teacherApi = {
    /** Args: owned document/title (1..200). Output: void after metadata rename. Errors: Java 401/403/404/422. */
    renameDocument(documentId: string, title: string): Promise<void> {
        return apiFetch(`/teacher/documents/${encodeURIComponent(documentId)}`, { method: "PATCH", body: JSON.stringify({ title }) });
    },
    /** Args: confirmed owned PDF ID. Output: void after Java revokes/deletes/deindexes. Errors: Java failures. */
    deleteDocument(documentId: string): Promise<void> {
        return apiFetch(`/teacher/documents/${encodeURIComponent(documentId)}`, { method: "DELETE" });
    },
    async getOfferings(): Promise<CourseOffering[]> {
        const items = await fetchAllPages<BackendTeacherCourseOffering>("/teacher/course-offerings");
        return items.map(mapTeacherCourseOffering);
    },
    async createOffering(data: CreateOfferingRequest): Promise<CourseOffering> {
        const response = await apiFetch<BackendTeacherCourseOffering>("/teacher/course-offerings", {
            method: "POST",
            body: JSON.stringify(data)
        });
        return mapTeacherCourseOffering(response);
    },
    async regenerateJoinCode(offeringId: string): Promise<string> {
        const res = await apiFetch<BackendTeacherCourseOffering>(`/teacher/course-offerings/${offeringId}/join-code/regenerate`, { method: "POST" });
        return res.rawJoinCode || res.joinCode || "";
    },
    async toggleJoinCode(offeringId: string, enabled: boolean): Promise<void> {
        await apiFetch<void>(`/teacher/course-offerings/${offeringId}/join-code`, {
            method: "PATCH",
            body: JSON.stringify({ enabled })
        });
    },
    async archiveOffering(offeringId: string): Promise<void> {
        await apiFetch<void>(`/teacher/course-offerings/${offeringId}/archive`, { method: "POST" });
    },
    /** Args: optional class ID/default all; optional owner offerings already fetched by caller/default fetch once.
     * Input: Java-owned class metadata; Java still authorizes each enrollment request.
     * Output: normalized enrollments without fetching the same class list twice. Errors: existing API behavior. */
    async getEnrollments(offeringId?: string, knownOfferings?: readonly CourseOffering[]): Promise<CourseEnrollment[]> {
        const offerings = knownOfferings ?? await this.getOfferings();
        const offeringMap = new Map(offerings.map((o) => [o.id, o]));
        if (offeringId && offeringId !== "ALL") {
            const res = await apiFetch<PaginatedList<any> | any[]>(`/teacher/course-offerings/${offeringId}/enrollments`);
            const items = Array.isArray(res) ? res : (res?.items || []);
            const off = offeringMap.get(offeringId);
            return items.map((item) => {
                const mapped = mapEnrollment(item);
                if (off) {
                    mapped.offeringCode = off.code;
                    mapped.offeringName = off.name;
                    mapped.subjectName = off.subjectName;
                    mapped.semesterName = off.semesterName;
                }
                return mapped;
            });
        }
        const enrollmentPromises = offerings.map(async (off) => {
            try {
                const res = await apiFetch<PaginatedList<any> | any[]>(`/teacher/course-offerings/${off.id}/enrollments`);
                const items = Array.isArray(res) ? res : (res?.items || []);
                return items.map((item) => {
                    const mapped = mapEnrollment(item);
                    mapped.offeringCode = off.code;
                    mapped.offeringName = off.name;
                    mapped.subjectName = off.subjectName;
                    mapped.semesterName = off.semesterName;
                    return mapped;
                });
            }
            catch {
                return [];
            }
        });
        const results = await Promise.all(enrollmentPromises);
        return results.flat();
    },
    async approveEnrollment(enrollmentId: string): Promise<void> {
        await apiFetch<void>(`/teacher/enrollments/${enrollmentId}/approve`, { method: "POST" });
    },
    async rejectEnrollment(enrollmentId: string, reason?: string): Promise<void> {
        await apiFetch<void>(`/teacher/enrollments/${enrollmentId}/reject`, {
            method: "POST",
            body: JSON.stringify({ reason })
        });
    },
    // Teacher Documents & Publications (docs/api-plan.md Section 5.3)
    async getDocuments(): Promise<TeacherDocument[]> {
        return fetchAllPages<TeacherDocument>("/teacher/documents");
    },
    /** Returns the Java route that checks Teacher ownership before streaming the PDF. */
    getDocumentDownloadUrl(documentId: string): string {
        return `${getApiUrl()}/teacher/documents/${encodeURIComponent(documentId)}/download`;
    },
    /**
     * Uploads one Teacher Course Material source through Java.
     * @param file required PDF or PPTX, non-empty and at most 20 MiB
     * @param title required display title validated again by Java
     * @param materialType required SLIDE_PDF or REFERENCE_PDF
     * @param libraryId optional owned destination; Java files into the DEFAULT library when omitted
     * @param supportingFiles optional 0–10 text PDFs attached to a slide at upload; <=20 MiB for the whole bundle
     * @returns normalized PDF metadata; a PPTX source is converted server-side and never stored as PPTX
     * @throws ApiClientError for invalid input, conversion, storage, authentication or authorization errors
     */
    async uploadDocument(file: File, title: string, materialType: CourseMaterialType, libraryId?: string, supportingFiles: File[] = []): Promise<TeacherDocument> {
        const lowerName = file.name.toLowerCase();
        const supported = lowerName.endsWith(".pdf") || lowerName.endsWith(".pptx");
        if (!supported) {
            throw new ApiClientError(415, {
                code: "UNSUPPORTED_MEDIA_TYPE",
                message: "Giảng viên chỉ tải lên học liệu dạng PDF hoặc PPTX."
            });
        }
        if (file.size === 0 || file.size > 20 * 1024 * 1024) {
            throw new ApiClientError(422, { code: "INVALID_FILE_SIZE", message: "Chọn tệp PDF/PPTX không rỗng, tối đa 20 MB." });
        }
        if (materialType === "SUPPORTING_PDF" || supportingFiles.length > 10
            || (supportingFiles.length > 0 && materialType !== "SLIDE_PDF")
            || supportingFiles.some((item) => item.size === 0 || !item.name.toLowerCase().endsWith(".pdf"))) {
            throw new ApiClientError(422, { code: "INVALID_SUPPORTING_FILES", message: "Chỉ đính kèm tối đa 10 giáo trình PDF không rỗng khi tải slide lên." });
        }
        if (file.size + supportingFiles.reduce((total, item) => total + item.size, 0) > 20 * 1024 * 1024) {
            throw new ApiClientError(413, { code: "FILE_TOO_LARGE", message: "Tổng slide và giáo trình đính kèm tối đa 20 MB." });
        }
        const formData = new FormData();
        formData.append("file", file);
        formData.append("title", title);
        formData.append("materialType", materialType);
        if (libraryId) formData.append("libraryId", libraryId);
        supportingFiles.forEach((item) => formData.append("supportingFiles", item));
        return apiFetch<TeacherDocument>("/teacher/documents", {
            method: "POST",
            body: formData
        });
    },
    /** Args: owned PDF UUID. Input: authenticated Teacher and recoverable download failure.
     * Returns: Promise<void> after HTTP 204; Errors: Java error envelope, including 409 when retry is disallowed. */
    retryIndex(documentId: string): Promise<void> {
        return apiFetch(`/teacher/documents/${encodeURIComponent(documentId)}/retry-index`, { method: "POST" });
    },
    async publishDocument(documentId: string, courseOfferingIds: string[]): Promise<void> {
        await apiFetch<void>(`/teacher/documents/${documentId}/publications`, {
            method: "POST",
            body: JSON.stringify({ courseOfferingIds })
        });
    },
    async revokePublication(documentId: string, offeringId: string): Promise<void> {
        await apiFetch<void>(`/teacher/documents/${documentId}/publications?offeringId=${offeringId}`, { method: "DELETE" });
    },
    /** Returns support PDFs configured for one owned slide and class. */
    getTutorSources(documentId: string, courseOfferingId: string): Promise<TutorSources> {
        return apiFetch(`/teacher/documents/${encodeURIComponent(documentId)}/supporting-sources?courseOfferingId=${encodeURIComponent(courseOfferingId)}`);
    },
};

/** Teacher-owned subject/private collections. Source resources keep their Java-owned lifecycle. */
export const teacherLibraryApi = {
    /** Args: owned source/target and 1..100 PDF IDs. Output: void after atomic move of references.
     * Errors: Java ownership/selection/state errors; bytes, index and publication unchanged. */
    moveDocuments(sourceLibraryId: string, targetLibraryId: string, documentIds: string[]): Promise<void> {
        return apiFetch(`/teacher/resource-libraries/${encodeURIComponent(sourceLibraryId)}/move-documents`, {
            method: "POST", body: JSON.stringify({ targetLibraryId, documentIds }),
        });
    },
    /** Args: none. Input: authenticated Teacher. Output: active libraries and safe item summaries. Errors: Java API errors. */
    list(): Promise<TeacherResourceLibrary[]> {
        return apiFetch("/teacher/resource-libraries");
    },
    /** Args: name and optional subject ID. Input: Teacher selection. Output: created collection. Errors: 404/409/422. */
    create(name: string, subjectId?: string): Promise<TeacherResourceLibrary> {
        return apiFetch("/teacher/resource-libraries", {
            method: "POST",
            body: JSON.stringify({ name, subjectId: subjectId || null })
        });
    },
    /** Args: owned library ID. Input: delete confirmation. Output: void; source resources remain. Errors: 404. */
    delete(libraryId: string): Promise<void> {
        return apiFetch(`/teacher/resource-libraries/${encodeURIComponent(libraryId)}`, { method: "DELETE" });
    },
    /** Args: library, resource type and resource ID. Output: refreshed library. Errors: 404/422. */
    addItem(libraryId: string, itemType: TeacherLibraryItemType, itemId: string): Promise<TeacherResourceLibrary> {
        return apiFetch(`/teacher/resource-libraries/${encodeURIComponent(libraryId)}/items`, {
            method: "POST",
            body: JSON.stringify({ itemType, itemId })
        });
    },
    /** Args: library/item-reference IDs. Output: void; source resource remains. Errors: 404. */
    removeItem(libraryId: string, itemReferenceId: string): Promise<void> {
        return apiFetch(`/teacher/resource-libraries/${encodeURIComponent(libraryId)}/items/${encodeURIComponent(itemReferenceId)}`, { method: "DELETE" });
    }
};
/** Args: zero-based page and size 1..100. Input: Admin list query. Output: encoded query; Errors: INVALID_PAGE. */
function adminPagination(page: number, size: number): URLSearchParams {
    if (!Number.isInteger(page) || page < 0 || !Number.isInteger(size) || size < 1 || size > 100) {
        throw new ApiClientError(422, { code: "INVALID_PAGE", message: "Trang hoặc số bản ghi không hợp lệ." });
    }
    return new URLSearchParams({ page: String(page), size: String(size) });
}
/** Args: relative Admin endpoint and validated query. Input: authenticated Admin session. Output: typed page. Errors: Java API error or INVALID_API_RESPONSE. */
async function adminPaged<T>(endpoint: string, query: URLSearchParams): Promise<AdminPage<T>> {
    const result = await apiFetch<AdminPage<T>>(`${endpoint}?${query.toString()}`);
    if (!result || !Array.isArray(result.items) || !Number.isInteger(result.page) || !Number.isInteger(result.size) || !Number.isInteger(result.totalItems) || !Number.isInteger(result.totalPages)) {
        throw new ApiClientError(502, { code: "INVALID_API_RESPONSE", message: "Dữ liệu quản trị trả về không hợp lệ." });
    }
    return result;
}
/** Args: required resource ID. Input: ID from Java response. Output: URL-safe ID. Errors: INVALID_ID. */
function adminId(id: string): string {
    if (!id?.trim()) throw new ApiClientError(422, { code: "INVALID_ID", message: "Thiếu mã đối tượng cần xử lý." });
    return encodeURIComponent(id);
}

/** Public Admin API. All requests use the Java backend and the current Admin session. */
export const adminApi = {
    /** Args: days=7 (1/7/30), optional abort signal, source=LOCAL or OPENROUTER. Input: Admin session.
     * Output: validated local rolling or completed-UTC-day provider aggregates through Java.
     * Errors: invalid period/schema, auth, unavailable service, cancellation. */
    async getAiUsage(days: 1 | 7 | 30 = 7, signal?: AbortSignal, source: "LOCAL" | "OPENROUTER" = "LOCAL"): Promise<AdminAiUsageReport> {
        if (![1, 7, 30].includes(days)) throw new ApiClientError(422, { code: "INVALID_USAGE_PERIOD", message: "Khoảng thời gian không hợp lệ." });
        if (!["LOCAL", "OPENROUTER"].includes(source)) throw new ApiClientError(422, { code: "INVALID_USAGE_SOURCE", message: "Nguồn thống kê không hợp lệ." });
        const raw = await apiFetch<unknown>(`/admin/ai-usage?days=${days}${source === "OPENROUTER" ? "&source=OPENROUTER" : ""}`, { signal, cache: "no-store" });
        if (!raw || typeof raw !== "object") throw invalidAiUsage();
        const value = raw as Partial<AdminAiUsageReport>;
        if (typeof value.from !== "string" || !Number.isFinite(Date.parse(value.from))
            || typeof value.to !== "string" || !Number.isFinite(Date.parse(value.to))
            || Date.parse(value.to) - Date.parse(value.from) !== days * 86400000
            || !(value.recordedSince === null || (typeof value.recordedSince === "string" && Number.isFinite(Date.parse(value.recordedSince))))
            || !validAiUsageTotals(value.totals) || !Array.isArray(value.models)
            || value.models.some((item) => !validAiUsageTotals(item) || typeof item.model !== "string" || !item.model.trim())) throw invalidAiUsage();
        return value as AdminAiUsageReport;
    },
    /** Args: none. Output: operational totals. Errors: HTTP/auth/invalid JSON from Java. */
    getDashboard(): Promise<AdminDashboard> {
        return apiFetch<AdminDashboard>("/admin/dashboard");
    },
    /** Args: page, size, optional role/status filters. Output: matching User page. Errors: INVALID_PAGE/INVALID_FILTER or HTTP. */
    getUsers(page = 0, size = 20, role?: AdminUserRole, status?: AdminUserStatus): Promise<AdminPage<AdminUser>> {
        const query = adminPagination(page, size);
        if (role) query.set("role", role);
        if (status) query.set("status", status);
        return adminPaged<AdminUser>("/admin/users", query);
    },
    /** Args: User ID and status/aiEnabled patch (at least one). Input: Admin session.
     * Output: updated User; AI-only changes keep sessions. Errors: 422 invalid patch/role, 409 account conflict or HTTP. */
    updateUser(id: string, patch: AdminUserUpdate): Promise<AdminUser> {
        if ("role" in patch) throw new ApiClientError(422, { code: "ROLE_CHANGE_NOT_ALLOWED", message: "Không đổi vai trò tài khoản." });
        if ((!patch.status && typeof patch.aiEnabled !== "boolean") ||
            (patch.aiEnabled !== undefined && typeof patch.aiEnabled !== "boolean") ||
            (patch.status !== undefined && !["ACTIVE", "LOCKED"].includes(patch.status))) {
            throw new ApiClientError(422, { code: "INVALID_USER_UPDATE", message: "Chọn trạng thái hoặc quyền sử dụng AI hợp lệ." });
        }
        return apiFetch<AdminUser>(`/admin/users/${adminId(id)}`, { method: "PATCH", body: JSON.stringify({status:patch.status,aiEnabled:patch.aiEnabled}) });
    },
    /** Args: name, email, username, initial password and one subjectId. Input: Admin session.
     * Output: safe TEACHER metadata; errors: 401/403/404/409/422. Password is not persisted by the client. */
    createTeacher(input: CreateTeacherInput): Promise<AdminUser> {
        return apiFetch<AdminUser>("/admin/teachers", { method: "POST", body: JSON.stringify(input) });
    },
    /** Args: class UUID. Input: confirmed Admin action. Output: void after 204; repeated deletion is safe.
     * Side effects: hides class, preserves learning history and Teacher source files. Errors: 401/403/404 or HTTP. */
    async deleteOffering(id: string): Promise<void> {
        await apiFetch<void>(`/admin/course-offerings/${adminId(id)}`, { method: "DELETE" });
    },
    /** Args: page and size. Output: Subject page. Errors: INVALID_PAGE or HTTP. */
    getSubjects(page = 0, size = 20): Promise<AdminPage<AdminSubject>> {
        return adminPaged<AdminSubject>("/admin/subjects", adminPagination(page, size));
    },
    /** Args: complete Subject input. Output: created Subject. Errors: validation, duplicate code or HTTP. */
    createSubject(input: AdminSubjectInput): Promise<AdminSubject> {
        return apiFetch<AdminSubject>("/admin/subjects", { method: "POST", body: JSON.stringify(input) });
    },
    /** Args: Subject ID and allowed patch. Output: updated Subject. Errors: validation, duplicate code, missing ID or HTTP. */
    updateSubject(id: string, patch: Partial<AdminSubjectInput>): Promise<AdminSubject> {
        return apiFetch<AdminSubject>(`/admin/subjects/${adminId(id)}`, { method: "PATCH", body: JSON.stringify(patch) });
    },
    /** Args: Subject ID. Output: void after deletion. Errors: missing/in-use Subject or HTTP. */
    async deleteSubject(id: string): Promise<void> {
        await apiFetch<void>(`/admin/subjects/${adminId(id)}`, { method: "DELETE" });
    },
    /** Args: page and size. Output: Semester page. Errors: INVALID_PAGE or HTTP. */
    getSemesters(page = 0, size = 20): Promise<AdminPage<AdminSemester>> {
        return adminPaged<AdminSemester>("/admin/semesters", adminPagination(page, size));
    },
    /** Args: complete Semester input. Output: created Semester. Errors: validation, duplicate code or HTTP. */
    createSemester(input: AdminSemesterInput): Promise<AdminSemester> {
        return apiFetch<AdminSemester>("/admin/semesters", { method: "POST", body: JSON.stringify(input) });
    },
    /** Args: Semester ID and allowed patch. Output: updated Semester. Errors: validation, active classes, missing ID or HTTP. */
    updateSemester(id: string, patch: Partial<AdminSemesterInput>): Promise<AdminSemester> {
        return apiFetch<AdminSemester>(`/admin/semesters/${adminId(id)}`, { method: "PATCH", body: JSON.stringify(patch) });
    },
    /** Args: Semester ID. Output: void after deletion. Errors: missing/in-use Semester or HTTP. */
    async deleteSemester(id: string): Promise<void> {
        await apiFetch<void>(`/admin/semesters/${adminId(id)}`, { method: "DELETE" });
    },
    /** Args: page, size, optional status. Output: Offering page without join codes. Errors: invalid filter/page or HTTP. */
    getCourseOfferings(page = 0, size = 20, status?: AdminOfferingStatus): Promise<AdminPage<AdminOffering>> {
        const query = adminPagination(page, size);
        if (status) query.set("status", status);
        return adminPaged<AdminOffering>("/admin/course-offerings", query);
    },
    /** Args: Offering ID. Output: one Offering metadata record. Errors: missing Offering or HTTP. */
    getCourseOffering(id: string): Promise<AdminOffering> {
        return apiFetch<AdminOffering>(`/admin/course-offerings/${adminId(id)}`);
    },
    /** Args: active Offering ID. Output: locked Offering. Errors: missing/non-active Offering or HTTP. */
    lockOffering(id: string): Promise<AdminOffering> {
        return apiFetch<AdminOffering>(`/admin/course-offerings/${adminId(id)}/lock`, { method: "POST" });
    },
    /** Args: active Offering ID. Output: archived Offering. Errors: missing/non-active Offering or HTTP. */
    /** Args: LOCKED/ARCHIVED class id. Output: ACTIVE class; join code stays disabled for the Teacher to re-enable.
     * Errors: ApiClientError 404 COURSE_NOT_FOUND, 409 COURSE_ALREADY_ACTIVE|COURSE_DELETED. */
    reopenOffering(id: string): Promise<AdminOffering> {
        return apiFetch<AdminOffering>(`/admin/course-offerings/${adminId(id)}/reopen`, { method: "POST" });
    },
    archiveOffering(id: string): Promise<AdminOffering> {
        return apiFetch<AdminOffering>(`/admin/course-offerings/${adminId(id)}/archive`, { method: "POST" });
    },
    /** Args: page, size, optional status. Output: Feedback page. Errors: invalid filter/page or HTTP. */
    getFeedbackReports(page = 0, size = 20, status?: AdminFeedbackStatus): Promise<AdminPage<AdminFeedback>> {
        const query = adminPagination(page, size);
        if (status) query.set("status", status);
        return adminPaged<AdminFeedback>("/admin/feedback-reports", query);
    },
    /** Args: report ID and status/resolution patch. Output: updated report. Errors: missing report/invalid update or HTTP. */
    updateFeedbackReport(id: string, patch: AdminFeedbackUpdate): Promise<AdminFeedback> {
        return apiFetch<AdminFeedback>(`/admin/feedback-reports/${adminId(id)}`, { method: "PATCH", body: JSON.stringify(patch) });
    },
    /** Args: page and size. Output: safe audit metadata page. Errors: invalid page or HTTP. */
    getSystemLogs(page = 0, size = 20): Promise<AdminPage<AdminSystemLog>> {
        return adminPaged<AdminSystemLog>("/admin/system-logs", adminPagination(page, size));
    },
    /** Args: none. Output: changeable nonsecret settings. Errors: HTTP/auth. */
    getSettings(): Promise<AdminSettings> {
        return apiFetch<AdminSettings>("/admin/system-settings");
    },
    /** Args: registrationEnabled boolean. Output: updated settings. Errors: INVALID_SETTING or HTTP. */
    updateSettings(registrationEnabled: boolean): Promise<AdminSettings> {
        return apiFetch<AdminSettings>("/admin/system-settings", { method: "PATCH", body: JSON.stringify({ registrationEnabled }) });
    }
};

/** Args: unknown Java aggregate. Output: true for complete nonnegative counters/decimal cost.
 * Errors: none; nullable cost is preserved rather than fabricated as zero. */
function validAiUsageTotals(value: unknown): value is AiUsageTotals {
    if (!value || typeof value !== "object") return false;
    const item = value as AiUsageTotals;
    const counts = [item.requestCount, item.inputTokens, item.outputTokens, item.totalTokens, item.unmeasuredRequests, item.unpricedRequests];
    return counts.every((count) => Number.isSafeInteger(count) && count >= 0)
        && item.inputTokens + item.outputTokens === item.totalTokens
        && item.unmeasuredRequests <= item.requestCount && item.unpricedRequests <= item.requestCount
        && (item.costUsd === null ? item.unpricedRequests === item.requestCount
            : typeof item.costUsd === "string" && /^\d+(\.\d+)?$/.test(item.costUsd) && Number.isFinite(Number(item.costUsd)));
}

/** Args: none. Output: safe schema failure. Errors: none; caller throws this error. */
function invalidAiUsage(): ApiClientError {
    return new ApiClientError(502, { code: "INVALID_AI_USAGE_RESPONSE", message: "Dữ liệu thống kê AI không hợp lệ." });
}
export const teacherDocApi = teacherApi;
export interface TeacherQuizGenerationRequest {
    documentIds: string[];
    courseOfferingId: string;
    instruction: string;
    questionCount: number;
    difficulty: "EASY" | "MEDIUM" | "HARD" | "MIXED";
    topic?: string;
    pageFrom: number;
    pageTo: number;
}
/** Teacher AI Quiz API. Browser calls Java only; Java authorizes scope before Python. */
export const teacherQuizApi = {
    /** Required owned READY PDFs, active offering and explicit controls; returns REVIEW_REQUIRED draft. */
    generate(request: TeacherQuizGenerationRequest): Promise<QuizDraft> {
        return apiFetch<QuizDraft>("/teacher/quizzes/generations", {
            method: "POST",
            headers: { "Idempotency-Key": crypto.randomUUID() },
            body: JSON.stringify(request)
        });
    },
    /** Required owner draft ID; Java revalidates class ownership/status before publication. */
    publish(quizId: string): Promise<QuizDraft> {
        return apiFetch<QuizDraft>(`/teacher/quizzes/${encodeURIComponent(quizId)}/publish`, {
            method: "POST"
        });
    }
};
/**
 * Personal RAG Chat API (docs/api-plan.md Section 4.5)
 */
export const chatApi = {
    /** Args: optional browser abort signal. Input: owner session. Output: conversation metadata list.
     * Errors: HTTP/transport/schema errors or AbortError; cancellation does not delete server data. */
    async getConversations(signal?: AbortSignal): Promise<ChatConversation[]> {
        const res = await apiFetch<PaginatedList<ChatConversation>>("/student/chat/conversations", { signal });
        if (!res || !Array.isArray(res.items)) throw new ApiClientError(502, { code: "INVALID_CONVERSATION_LIST", message: "Danh sách hội thoại không hợp lệ. Vui lòng thử lại." });
        return res.items;
    },
    /** Args: owned conversation ID, optional browser abort signal. Output: session with saved messages.
     * Errors: HTTP/transport/AbortError; cancellation only stops waiting and preserves history. */
    async getConversation(id: string, signal?: AbortSignal): Promise<ChatConversation> {
        return await apiFetch<ChatConversation>(`/student/chat/conversations/${id}`, { signal });
    },
    /** Args: selected owner PDF IDs/title and optional abort signal. Output: new conversation.
     * Errors: selection validation, API errors or AbortError; abort stops waiting, not server-side creation. */
    async createConversation(req: CreateConversationRequest, signal?: AbortSignal): Promise<ChatConversation> {
        if (!req.selectedDocumentIds || req.selectedDocumentIds.length === 0) {
            throw new ApiClientError(422, {
                code: "INVALID_DOCUMENT_SELECTION",
                message: "Pháº£i chá»n Ã­t nháº¥t 1 tÃ i liá»‡u nguá»“n (tá»‘i Ä‘a 10 tÃ i liá»‡u)."
            });
        }
        if (req.selectedDocumentIds.length > 10) {
            throw new ApiClientError(422, {
                code: "TOO_MANY_DOCUMENTS",
                message: "Chá»‰ Ä‘Æ°á»£c chá»n tá»‘i Ä‘a 10 tÃ i liá»‡u lÃ m nguá»“n Ä‘á»‘i chiáº¿u."
            });
        }
        return await apiFetch<ChatConversation>("/student/chat/conversations", {
            method: "POST",
            signal,
            body: JSON.stringify(req)
        });
    },
    /** Args: owned conversation ID, 1..4000-char message, optional abort signal. Output: assistant message.
     * Errors: validation/API/AbortError. Abort cancels browser waiting; Java may still complete and save the run. */
    async sendMessage(conversationId: string, req: SendMessageRequest, signal?: AbortSignal): Promise<ChatMessage> {
        const text = req.message?.trim();
        if (!text || text.length === 0) {
            throw new ApiClientError(422, {
                code: "EMPTY_MESSAGE",
                message: "Ná»™i dung cÃ¢u há»i khÃ´ng Ä‘Æ°á»£c Ä‘á»ƒ trá»‘ng."
            });
        }
        if (text.length > 4000) {
            throw new ApiClientError(422, {
                code: "MESSAGE_TOO_LONG",
                message: "Nội dung vượt quá giới hạn cho phép (tối đa 4000 ký tự)."
            });
        }
        return await apiFetch<ChatMessage>(`/student/chat/conversations/${conversationId}/messages`, {
            method: "POST",
            signal,
            body: JSON.stringify(req)
        });
    },
    async deleteConversation(conversationId: string): Promise<void> {
        await apiFetch<void>(`/student/chat/conversations/${conversationId}`, {
            method: "DELETE"
        });
    }
};
/**
 * Quiz & Assessment API (docs/api-plan.md Section 4.6)
 * Java backend owns quiz lifecycle, attempts, and scoring.
 */
export const quizApi = {
    /** Required owner draft id; returns status/draft from Java; rejects ApiClientError for denied/missing/unavailable data. */
    async getDraft(draftId: string): Promise<QuizDraft> {
        return apiFetch<QuizDraft>(`/review/quizzes/${encodeURIComponent(draftId)}`);
    },
    /** Args: 1–10 unique owner PDF IDs, trimmed prompt (1–500 chars), optional AbortSignal and stable operation key. Input: authorized Java session. Output: persisted draft or accepted legacy job. Errors: validation/API/invalid response reject; abort stops browser waiting only. */
    async createDraft(req: CreateQuizDraftRequest, options: { signal?: AbortSignal; idempotencyKey?: string } = {}): Promise<QuizDraft> {
        if (!req.sourceDocumentIds || req.sourceDocumentIds.length === 0 || req.sourceDocumentIds.length > 10 || new Set(req.sourceDocumentIds).size !== req.sourceDocumentIds.length) {
            throw new ApiClientError(422, {
                code: "INVALID_DOCUMENT_SELECTION",
                message: "Hãy chọn từ 1 đến 10 tài liệu nguồn khác nhau."
            });
        }
        if (!req.prompt.trim() || req.prompt.trim().length > 500) {
            throw new ApiClientError(422, { code: "INVALID_QUIZ_PROMPT", message: "Yêu cầu sinh đề phải có từ 1 đến 500 ký tự." });
        }
        const response = await apiFetch<QuizDraft | {
            quizId: string;
            status: "GENERATING";
        }>("/quizzes", {
            method: "POST",
            signal: options.signal,
            headers: { "Idempotency-Key": options.idempotencyKey ?? crypto.randomUUID() },
            body: JSON.stringify({
                selectedDocumentIds: req.sourceDocumentIds,
                prompt: req.prompt.trim()
            })
        });
        if (!response || typeof response !== "object") {
            throw new ApiClientError(502, { code: "INVALID_QUIZ_RESPONSE", message: "Máy chủ trả kết quả Quiz không hợp lệ. Hãy thử lại cùng yêu cầu." });
        }
        if ("quizId" in response && typeof response.quizId === "string" && response.quizId.trim() && response.status === "GENERATING") {
            return { id: response.quizId, status: response.status, prompt: req.prompt.trim(), sourceDocumentIds: req.sourceDocumentIds, questions: [], createdAt: "" };
        }
        if ("id" in response && typeof response.id === "string" && response.id.trim() && response.status === "REVIEW_REQUIRED" && Array.isArray(response.questions) && response.questions.length > 0) return response;
        throw new ApiClientError(502, { code: "INVALID_QUIZ_RESPONSE", message: "Máy chủ trả kết quả Quiz không hợp lệ. Hãy thử lại cùng yêu cầu." });
    },
    /** Required owner draft id and prompt; creates a NEW generation, old draft remains. API errors reject. */
    async regenerateDraft(draftId: string, prompt: string): Promise<QuizDraft> {
        const response = await apiFetch<QuizDraft | {
            quizId: string;
            status: "GENERATING";
        }>(`/review/quizzes/${encodeURIComponent(draftId)}/regenerate`, {
            method: "POST",
            headers: { "Idempotency-Key": crypto.randomUUID() },
            body: JSON.stringify({ prompt })
        });
        return "quizId" in response ? { id: response.quizId, status: response.status, prompt, sourceDocumentIds: [], questions: [], createdAt: "" } : response;
    },
    async acceptQuiz(quizId: string, req: AcceptQuizRequest): Promise<Quiz> {
        return await apiFetch<Quiz>(`/review/quizzes/${quizId}/accept`, {
            method: "POST",
            body: JSON.stringify(req)
        });
    },
    /** Starts a new Java-owned attempt and never exposes answer keys. */
    async startAttempt(quizId: string): Promise<StartQuizAttemptResponse> {
        return apiFetch<StartQuizAttemptResponse>(`/review/quizzes/${encodeURIComponent(quizId)}/attempts`, {
            method: "POST"
        });
    },
    /** Submits indexed choices for Java scoring and returns the persisted result. */
    async submitAttemptToBackend(attemptId: string, answers: Record<string, number>): Promise<SubmitAttemptResponse> {
        return apiFetch<SubmitAttemptResponse>(`/review/attempts/${encodeURIComponent(attemptId)}/submit`, {
            method: "POST",
            body: JSON.stringify({ answers })
        });
    },
    async submitAttempt(req: SubmitQuizAttemptRequest): Promise<QuizAttempt> {
        return await apiFetch<QuizAttempt>(`/review/quizzes/${req.quizId}/attempts`, {
            method: "POST",
            body: JSON.stringify(req)
        });
    }
};
/**
 * Review Hub & Learning Progress API (docs/frontend-implementation-plan.md Section 2 & 4)
 * Client never infers review items or computes Streak/Topic Mastery.
 */
/** One scored attempt returned by GET /review/attempts (score on the Java 0-100 scale). */
interface AttemptHistoryItem {
    attemptId: string;
    quizId: string;
    quizTitle: string;
    teacherQuiz: boolean;
    attemptNumber: number;
    score: number;
    correctAnswersCount: number;
    totalQuestionsCount: number;
    submittedAt: string;
}
/** Args: scope "PERSONAL" or a Course Offering UUID. Output: QuizAttempt rows (score/maxScore = correct/total,
 * percentage = Java score 0-100). Errors: ApiClientError for unapproved class or backend failure. */
async function fetchAttemptHistory(scope: string): Promise<QuizAttempt[]> {
    const query = scope === "PERSONAL" ? "" : `?courseOfferingId=${encodeURIComponent(scope)}`;
    const items = await apiFetch<AttemptHistoryItem[]>(`/review/attempts${query}`);
    return items.map((item) => ({
        id: item.attemptId,
        quizId: item.quizId,
        quizTitle: item.teacherQuiz ? `${item.quizTitle} (bài tập)` : item.quizTitle,
        attemptNumber: item.attemptNumber,
        score: item.correctAnswersCount,
        maxScore: item.totalQuestionsCount,
        percentage: Math.round(Number(item.score) * 10) / 10,
        completedAt: item.submittedAt,
        answers: []
    }));
}
export const reviewApi = {
    /** Args: none. Input: authenticated Student session.
     * Output: personal Quiz group plus only Course Offerings containing the current Student's READY Quiz.
     * Errors: ApiClientError for auth, permission or server failures; no local fallback.
     */
    async getCourseSummaries(): Promise<CourseReviewSummary[]> {
        const [offerings, backendSummaries, personalQuizzes] = await Promise.all([
            studentApi.getOfferings(),
            apiFetch<Array<{ courseOfferingId: string; quizCount: number; averageScore: number | null; latestAttemptAt: string | null }>>("/review/course-offerings"),
            apiFetch<Array<{ id: string }>>("/review/personal-quizzes")
        ]);
        const summaryMap = new Map(backendSummaries.map((summary) => [summary.courseOfferingId, summary]));
        const summaries = offerings.flatMap((offering): CourseReviewSummary[] => {
            const summary = summaryMap.get(offering.id);
            if (!summary || summary.quizCount <= 0)
                return [];
            return [{
                courseOfferingId: offering.id,
                courseCode: offering.code,
                courseName: offering.name,
                teacherName: offering.teacherName,
                isPersonal: false,
                totalQuizzes: summary?.quizCount ?? 0,
                totalAttempts: summary?.latestAttemptAt ? 1 : 0,
                reviewItemsCount: 0,
                averageScore: summary?.averageScore ?? null,
                latestAttemptAt: summary?.latestAttemptAt || undefined,
                quizDataAvailable: true
            }];
        });
        summaries.unshift({
            courseOfferingId: "PERSONAL",
            courseCode: "PERSONAL",
            courseName: "Kho Quiz & Ôn tập cá nhân",
            isPersonal: true,
            totalQuizzes: personalQuizzes.length,
            totalAttempts: 0,
            reviewItemsCount: 0,
            averageScore: null,
            quizDataAvailable: true
        });
        return summaries;
    },
    /** Args: courseOfferingId is a Course Offering UUID or "PERSONAL". Input: authenticated Student session.
     * Output: authorized persisted Quiz workspace and wrong-answer review items from Java.
     * Errors: ApiClientError for a missing/unapproved Course Offering or backend failure; no local fallback.
     */
    /** Args: "PERSONAL" or a Course Offering UUID. Output: the Student's scored attempts, newest first. */
    getAttemptHistory(scope: string): Promise<QuizAttempt[]> {
        return fetchAttemptHistory(scope);
    },
    /** Args: attemptId of the current Student. Output: stored scored result with per-question answers,
     * explanations and citations. Errors: ApiClientError 403/404/422 from Java. */
    getAttemptResult(attemptId: string): Promise<SubmitAttemptResponse> {
        return apiFetch<SubmitAttemptResponse>(`/review/attempts/${encodeURIComponent(attemptId)}`);
    },
    async getCourseWorkspace(courseOfferingId: string): Promise<CourseReviewWorkspace> {
        if (courseOfferingId === "PERSONAL") {
            // History is supplementary: an older backend without GET /review/attempts must not break the workspace.
            const personalAttempts = fetchAttemptHistory("PERSONAL").catch((): QuizAttempt[] => []);
            const quizzesRaw = await apiFetch<Array<{
                id: string;
                title: string;
                questionCount: number;
                createdAt: string;
                attemptCount: number;
                highestScore: number | null;
            }>>("/review/personal-quizzes");
            return {
                courseOfferingId,
                quizzes: quizzesRaw.map((quiz) => ({
                    id: quiz.id,
                    title: quiz.title,
                    isPersonal: true,
                    questionCount: quiz.questionCount,
                    questions: [],
                    createdAt: quiz.createdAt,
                    attemptCount: quiz.attemptCount,
                    highestScore: quiz.highestScore
                })),
                attempts: await personalAttempts,
                reviewItems: [],
                quizDataAvailable: true
            };
        }
        const data = await apiFetch<{
            courseOfferingId: string;
            quizzes: Array<{
                id: string;
                title: string;
                courseOfferingId: string;
                questionCount: number;
                createdAt: string;
                attemptCount: number;
                highestScore: number | null;
            }>;
            reviewItems: Array<{
                questionId: string;
                questionText: string;
                studentSelectedOptionText: string | null;
                correctOptionText: string;
                explanation: string;
                citations: Array<{ documentId: string; documentTitle?: string; pageNumber: number; excerpt: string }>;
                lastAttemptedAt: string;
            }>;
        }>(`/review/course-offerings/${encodeURIComponent(courseOfferingId)}`);
        const reviewItems: ReviewItem[] = data.reviewItems.map((item) => ({
            id: `rev_${item.questionId}`,
            quizId: "",
            quizTitle: "Lớp học phần",
            questionId: item.questionId,
            questionText: item.questionText,
            wrongOptionText: item.studentSelectedOptionText || "Chưa chọn",
            correctOptionText: item.correctOptionText,
            explanation: item.explanation,
            citation: item.citations.length > 0 ? {
                documentId: item.citations[0].documentId,
                documentName: item.citations[0].documentTitle || "Tài liệu học tập",
                pageNumber: item.citations[0].pageNumber,
                excerpt: item.citations[0].excerpt
            } : undefined,
            lastAttemptAt: item.lastAttemptedAt,
            timesWrong: 1
        }));
        return {
            courseOfferingId,
            quizzes: data.quizzes.map((quiz) => ({
                id: quiz.id,
                title: quiz.title,
                courseOfferingId: quiz.courseOfferingId,
                isPersonal: false,
                questionCount: quiz.questionCount,
                questions: [],
                createdAt: quiz.createdAt,
                attemptCount: quiz.attemptCount,
                highestScore: quiz.highestScore
            })),
            attempts: await fetchAttemptHistory(courseOfferingId).catch((): QuizAttempt[] => []),
            reviewItems,
            quizDataAvailable: true
        };
    },
    async getDailyGoalProgress(): Promise<DailyGoalProgress> {
        return await apiFetch<DailyGoalProgress>("/student/daily-goal");
    },
    async updateDailyGoalConfig(config: DailyGoalConfig): Promise<DailyGoalProgress> {
        return await apiFetch<DailyGoalProgress>("/student/daily-goal", {
            method: "PUT",
            body: JSON.stringify(config)
        });
    },
    async getStudyStreak(): Promise<StudyStreak> {
        return await apiFetch<StudyStreak>("/student/streak");
    }
};
export const notificationApi = {
    /**
     * Lists the signed-in Student's in-app notifications.
     *
     * @param unreadOnly when true, requests only unread notifications
     * @param page zero-based page index, default 0
     * @param size page size from 1 to 100, default 20
     * @returns standard paginated notification contract from Java
     * @throws ApiClientError when Java rejects the session or request; no fixture fallback
     */
    async list(unreadOnly = false, page = 0, size = 20): Promise<PaginatedList<StudentNotification>> {
        const query = new URLSearchParams({ unreadOnly: String(unreadOnly), page: String(page), size: String(size) });
        return apiFetch<PaginatedList<StudentNotification>>(`/student/notifications?${query.toString()}`);
    },
    /**
     * Marks one owner-scoped notification as read.
     *
     * @param notificationId required opaque notification identifier
     * @returns updated notification with readAt
     * @throws ApiClientError for invalid session, forbidden access or owner-safe 404
     */
    async markRead(notificationId: string): Promise<StudentNotification> {
        return apiFetch<StudentNotification>(`/student/notifications/${encodeURIComponent(notificationId)}/read`, { method: "PATCH" });
    }
};
/** Teacher-only in-app notifications; all calls use the public Java API and current session. */
export const teacherNotificationApi = {
    /** Args: unreadOnly (default false), page (default 0), size (default 20, 1..100). Input: Teacher session. Output: owner-scoped page. Errors: ApiClientError. */
    async list(unreadOnly = false, page = 0, size = 20): Promise<PaginatedList<StudentNotification>> {
        const query = new URLSearchParams({ unreadOnly: String(unreadOnly), page: String(page), size: String(size) });
        return apiFetch<PaginatedList<StudentNotification>>(`/teacher/notifications?${query.toString()}`);
    },
    /** Args: required notification ID. Input: Teacher session. Output: updated owner-scoped notification. Errors: ApiClientError including owner-safe 404. */
    async markRead(notificationId: string): Promise<StudentNotification> {
        return apiFetch<StudentNotification>(`/teacher/notifications/${encodeURIComponent(notificationId)}/read`, { method: "PATCH" });
    }
};
/**
 * Personal plan and calendar API. All data is owned and validated by Java; this
 * client deliberately has no fixture fallback so failures cannot look persisted.
 */
export const studyPlanApi = {
    /** Args: required nonempty owned plan ID. Input: authenticated Student. Output: persisted StudyPlanRecord. Errors: INVALID_PLAN_ID, 404/ownership or HTTP API errors. */
    getPlan(planId: string): Promise<StudyPlanRecord> {
        if (!planId.trim()) throw new ApiClientError(422, { code: "INVALID_PLAN_ID", message: "Thiếu mã kế hoạch." });
        return apiFetch<StudyPlanRecord>(`/study-plans/${encodeURIComponent(planId)}`);
    },
    /** Args: required owned plan ID; page defaults 0; size defaults 100, both integers with page>=0 and size 1..100. Input: Student session. Output: owner item page. Errors: INVALID_PLAN_ID/INVALID_PAGE or Java auth/ownership/HTTP errors. */
    listItems(planId: string, page = 0, size = 100): Promise<PaginatedList<StudyPlanItemRecord>> {
        if (!planId.trim()) throw new ApiClientError(422, { code: "INVALID_PLAN_ID", message: "Thiếu mã kế hoạch." });
        if (!Number.isInteger(page) || page < 0 || !Number.isInteger(size) || size < 1 || size > 100) throw new ApiClientError(422, { code: "INVALID_PAGE", message: "Phân trang không hợp lệ." });
        return apiFetch<PaginatedList<StudyPlanItemRecord>>(`/study-plans/${encodeURIComponent(planId)}/items?page=${page}&size=${size}`);
    },
    /**
     * Args: optional StudyPlanStatus and page size 1..100. Input: current Student session.
     * Output: page of plans owned by that Student. Errors: ApiClientError for auth/validation failures.
     */
    listPlans(status?: StudyPlanStatus, size = 100): Promise<PaginatedList<StudyPlanRecord>> {
        const query = new URLSearchParams({ page: "0", size: String(size) });
        if (status)
            query.set("status", status);
        return apiFetch<PaginatedList<StudyPlanRecord>>(`/study-plans?${query.toString()}`);
    },
    /**
     * Args: title, optional description, inclusive startDate/endDate. Input: current Student session.
     * Output: newly persisted ACTIVE plan. Errors: ApiClientError for invalid range/content or auth.
     */
    createPlan(input: {
        title: string;
        description?: string;
        startDate: string;
        endDate: string;
    }): Promise<StudyPlanRecord> {
        return apiFetch<StudyPlanRecord>("/study-plans", {
            method: "POST",
            body: JSON.stringify(input)
        });
    },
    /** Args: owned plan ID and full editable fields including status. Input: authenticated Student.
     * Output: saved plan. Errors: Java validation, ownership, archived state or item outside changed dates.
     */
    updatePlan(planId: string, input: {
        title: string;
        description?: string;
        startDate: string;
        endDate: string;
        status: StudyPlanStatus;
    }): Promise<StudyPlanRecord> {
        return apiFetch<StudyPlanRecord>(`/study-plans/${encodeURIComponent(planId)}`, {
            method: "PUT", body: JSON.stringify(input)
        });
    },
    /** Args: owned plan ID. Input: authenticated Student. Output: void, soft archived.
     * Errors: Java auth/owner/state failures. Safe to call again for the same plan.
     */
    archivePlan(planId: string): Promise<void> {
        return apiFetch<void>(`/study-plans/${encodeURIComponent(planId)}`, { method: "DELETE" });
    },
    /**
     * Args: UTC instants `from` inclusive and `to` exclusive, maximum 31 days.
     * Input: current Student session and bounded calendar range. Output: owner-scoped calendar items.
     * Errors: ApiClientError for auth or an invalid/oversized range.
     */
    getCalendar(from: string, to: string): Promise<{
        from: string;
        to: string;
        items: StudyPlanItemRecord[];
    }> {
        const query = new URLSearchParams({ from, to });
        return apiFetch<{
            from: string;
            to: string;
            items: StudyPlanItemRecord[];
        }>(`/calendar?${query.toString()}`);
    },
    /**
     * Args: planId and complete new item fields. Input: current Student session and an owned active plan.
     * Output: persisted TODO plan item. Errors: ApiClientError for ownership, validation or schedule conflicts.
     */
    createItem(planId: string, input: SaveStudyPlanItemInput): Promise<StudyPlanItemRecord> {
        return apiFetch<StudyPlanItemRecord>(`/study-plans/${encodeURIComponent(planId)}/items`, {
            method: "POST",
            body: JSON.stringify(input)
        });
    },
    /** Args: owned plan/item IDs and complete replacement fields. Input: Student session.
     * Output: persisted item. Errors: validation, ownership, archive, schedule conflict or locked late completion.
     */
    updateItem(planId: string, itemId: string, input: SaveStudyPlanItemInput): Promise<StudyPlanItemRecord> {
        return apiFetch<StudyPlanItemRecord>(`/study-plans/${encodeURIComponent(planId)}/items/${encodeURIComponent(itemId)}`, {
            method: "PUT", body: JSON.stringify(input)
        });
    },
    /**
     * Args: planId and itemId. Input: current Student session and an owned plan item.
     * Output: void; side effect marks the item CANCELLED. Errors: ApiClientError for missing/foreign items.
     */
    cancelItem(planId: string, itemId: string): Promise<void> {
        return apiFetch<void>(`/study-plans/${encodeURIComponent(planId)}/items/${encodeURIComponent(itemId)}`, { method: "DELETE" });
    },
    /**
     * Args: owned plan/item IDs. Input: authenticated Student and an existing item.
     * Output: void; hides the item while preserving completion history. Errors: Java auth/owner/archived-plan errors.
     */
    removeItem(planId: string, itemId: string): Promise<void> {
        return apiFetch<void>(`/study-plans/${encodeURIComponent(planId)}/items/${encodeURIComponent(itemId)}/remove`, { method: "DELETE" });
    },
    /** Args: owned plan/item IDs. Input: authenticated Student and an existing item in an active plan.
     * Output: void; permanently deletes the item, completion event and related in-app notifications.
     * Errors: ApiClientError for auth, ownership, missing plan or archived plan. Repeated deletion is safe.
     */
    permanentlyDeleteItem(planId: string, itemId: string): Promise<void> {
        return apiFetch<void>(`/study-plans/${encodeURIComponent(planId)}/items/${encodeURIComponent(itemId)}/permanently`, { method: "DELETE" });
    },
    /**
     * Args: itemId, target TODO|COMPLETED status and an idempotency key for a new completion.
     * Input: current Student session and owner-scoped non-cancelled item. Output: updated item.
     * Errors: ApiClientError for auth, invalid state, missing key or locked late completion.
     * A new COMPLETED transition emits one learning event and may create a late-completion notice.
     */
    changeItemStatus(itemId: string, status: "TODO" | "COMPLETED", idempotencyKey?: string): Promise<StudyPlanItemRecord> {
        const headers = new Headers();
        if (idempotencyKey)
            headers.set("Idempotency-Key", idempotencyKey);
        return apiFetch<StudyPlanItemRecord>(`/study-plan-items/${encodeURIComponent(itemId)}/status`, {
            method: "PATCH",
            headers,
            body: JSON.stringify({ status })
        });
    }
};
