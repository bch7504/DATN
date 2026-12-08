import type { UserRole } from "@/types/auth";

const PAGE_BREADCRUMBS: ReadonlyArray<{ pattern: RegExp; labels: readonly string[] }> = [
  { pattern: /^\/teacher\/course-offerings\/[^/]+\/materials$/, labels: ["Lớp học phần", "Kho tài liệu lớp"] },
  { pattern: /^\/teacher\/course-offerings\/new$/, labels: ["Lớp học phần", "Yêu cầu mở lớp học phần"] },
  { pattern: /^\/teacher\/course-offerings\/[^/]+$/, labels: ["Lớp học phần", "Chi tiết lớp học phần"] },
  { pattern: /^\/teacher\/course-offerings$/, labels: ["Lớp học phần"] },
  { pattern: /^\/teacher\/documents\/upload$/, labels: ["Kho tài liệu", "Tải tài liệu từ máy"] },
  { pattern: /^\/teacher\/documents\/libraries\/[^/]+$/, labels: ["Kho tài liệu", "Chi tiết kho tài liệu"] },
  { pattern: /^\/teacher\/documents\/publications\//, labels: ["Lớp học phần", "Kho tài liệu lớp"] },
  { pattern: /^\/teacher\/documents\/[^/]+$/, labels: ["Lớp học phần", "Kho tài liệu lớp"] },
  { pattern: /^\/teacher\/documents$/, labels: ["Kho tài liệu"] },
  { pattern: /^\/teacher\/assignments\/new$/, labels: ["Lớp học phần", "Bài tập về nhà", "Giao bài tập mới"] },
  { pattern: /^\/teacher\/assignments\/[^/]+\/edit$/, labels: ["Lớp học phần", "Bài tập về nhà", "Sửa bản nháp"] },
  { pattern: /^\/teacher\/assignments\/[^/]+$/, labels: ["Lớp học phần", "Bài tập về nhà", "Chi tiết bài tập"] },
  { pattern: /^\/teacher\/assignments$/, labels: ["Lớp học phần", "Bài tập về nhà"] },
  { pattern: /^\/teacher\/enrollments$/, labels: ["Lớp học phần", "Phê duyệt yêu cầu tham gia lớp"] },
  { pattern: /^\/teacher\/quizzes\/create$/, labels: ["AI Quiz Studio", "Tạo Quiz sau buổi học"] },
  { pattern: /^\/teacher\/quizzes\/[^/]+$/, labels: ["AI Quiz Studio", "Duyệt bộ câu hỏi Quiz"] },
  { pattern: /^\/teacher\/dashboard$/, labels: ["Tổng quan"] },
  { pattern: /^\/admin\/dashboard$/, labels: ["Tổng quan hệ thống"] },
  { pattern: /^\/admin\/users\/new$/, labels: ["Người dùng & Vai trò", "Tạo tài khoản giảng viên"] },
  { pattern: /^\/admin\/users\/[^/]+\/edit$/, labels: ["Người dùng & Vai trò", "Chỉnh sửa tài khoản"] },
  { pattern: /^\/admin\/users$/, labels: ["Người dùng & Vai trò"] },
  { pattern: /^\/admin\/catalog\/subjects\/new$/, labels: ["Danh mục môn học", "Thêm môn học"] },
  { pattern: /^\/admin\/catalog\/subjects\/[^/]+\/edit$/, labels: ["Danh mục môn học", "Sửa môn học"] },
  { pattern: /^\/admin\/catalog\/subjects$/, labels: ["Danh mục môn học"] },
  { pattern: /^\/admin\/catalog\/semesters\/new$/, labels: ["Danh mục học kỳ", "Thêm học kỳ"] },
  { pattern: /^\/admin\/catalog\/semesters\/[^/]+\/edit$/, labels: ["Danh mục học kỳ", "Sửa học kỳ"] },
  { pattern: /^\/admin\/catalog\/semesters$/, labels: ["Danh mục học kỳ"] },
  { pattern: /^\/admin\/catalog$/, labels: ["Môn học & Học kỳ"] },
  { pattern: /^\/admin\/course-offerings\/[^/]+$/, labels: ["Giám sát lớp học phần", "Chi tiết lớp học phần"] },
  { pattern: /^\/admin\/course-offerings$/, labels: ["Giám sát lớp học phần"] },
  { pattern: /^\/admin\/feedback\/[^/]+$/, labels: ["Phản hồi hệ thống", "Xem và xử lý phản hồi"] },
  { pattern: /^\/admin\/feedback$/, labels: ["Phản hồi hệ thống"] },
  { pattern: /^\/admin\/audit$/, labels: ["Nhật ký hệ thống"] },
  { pattern: /^\/admin\/settings$/, labels: ["Cấu hình hệ thống"] },
  { pattern: /^\/materials\/[^/]+\/viewer$/, labels: ["Lớp học phần", "Xem học liệu PDF"] },
  { pattern: /^\/materials(?:\/class\/[^/]+)?$/, labels: ["Lớp học phần", "Học liệu PDF"] },
  { pattern: /^\/course-offerings\/[^/]+$/, labels: ["Lớp học phần", "Chi tiết lớp học phần"] },
  { pattern: /^\/course-offerings$/, labels: ["Lớp học phần"] },
  { pattern: /^\/assignments\/[^/]+$/, labels: ["Lớp học phần", "Bài tập về nhà", "Chi tiết bài tập"] },
  { pattern: /^\/assignments$/, labels: ["Lớp học phần", "Bài tập về nhà"] },
  { pattern: /^\/(?:personal-documents|chat)$/, labels: ["Tài liệu cá nhân"] },
  { pattern: /^\/quiz\/drafts\/[^/]+\/accept$/, labels: ["Ôn tập", "Chọn nơi lưu Quiz"] },
  { pattern: /^\/quiz\/drafts\/[^/]+$/, labels: ["Ôn tập", "Duyệt bản nháp Quiz"] },
  { pattern: /^\/quiz\/create$/, labels: ["Ôn tập", "Sinh đề thi trắc nghiệm AI"] },
  { pattern: /^\/review\/[^/]+\/attempts\/[^/]+\/result$/, labels: ["Ôn tập", "Kết quả làm Quiz"] },
  { pattern: /^\/review\/[^/]+\/attempts\/[^/]+$/, labels: ["Ôn tập", "Làm Quiz"] },
  { pattern: /^\/review\/[^/]+\/items$/, labels: ["Ôn tập", "Nội dung cần ôn lại"] },
  { pattern: /^\/review\/[^/]+$/, labels: ["Ôn tập", "Kho Quiz"] },
  { pattern: /^\/review$/, labels: ["Kho Quiz & Ôn tập cá nhân"] },
  { pattern: /^\/plan\/new$/, labels: ["Kế hoạch & Lịch học cá nhân", "Tạo kế hoạch mới"] },
  { pattern: /^\/plan\/[^/]+\/items\/new$/, labels: ["Kế hoạch & Lịch học cá nhân", "Thêm lịch / nhiệm vụ"] },
  { pattern: /^\/plan\/[^/]+\/items\/[^/]+\/edit$/, labels: ["Kế hoạch & Lịch học cá nhân", "Sửa lịch / nhiệm vụ"] },
  { pattern: /^\/plan\/[^/]+\/edit$/, labels: ["Kế hoạch & Lịch học cá nhân", "Sửa kế hoạch"] },
  { pattern: /^\/plan$/, labels: ["Kế hoạch & Lịch học cá nhân"] },
  { pattern: /^\/notifications$/, labels: ["Thông báo học tập"] },
  { pattern: /^\/dashboard$/, labels: ["Tổng quan"] },
];

/** Args: required internal Next pathname, optional authenticated role (no default).
 * Input: route only; query/fragment and trailing slashes are ignored. Output: fresh ordered Vietnamese page labels.
 * Errors: unknown routes fall back to that role's overview; no network, role eyebrow or other side effects. */
export function pageBreadcrumbs(pathname: string, role?: UserRole | null): string[] {
  const normalized = pathname.split(/[?#]/, 1)[0].replace(/\/+$/, "") || "/";
  const page = PAGE_BREADCRUMBS.find((entry) => entry.pattern.test(normalized));
  return page ? [...page.labels] : [role === "ADMIN" ? "Tổng quan hệ thống" : "Tổng quan"];
}

/** Args: pathname (required app path), optional role. Input: trusted Next pathname without query. Output: safe in-app parent for direct visits; no side effects. Errors: unknown paths use the role dashboard. */
export function parentRoute(pathname: string, role?: UserRole | null): string {
  if (/^\/teacher\/assignments\/[^/]+\/edit$/.test(pathname)) return pathname.slice(0, -5);
  if (/^\/teacher\/assignments\/[^/]+$/.test(pathname)) return "/teacher/assignments";
  if (pathname === "/teacher/course-offerings/new") return "/teacher/course-offerings";
  if (/^\/teacher\/course-offerings\/[^/]+\/materials$/.test(pathname)) return pathname.slice(0, -10);
  if (/^\/teacher\/course-offerings\/[^/]+$/.test(pathname)) return "/teacher/course-offerings";
  if (pathname === "/teacher/documents/upload") return "/teacher/documents";
  if (/^\/teacher\/documents\/libraries\/[^/]+$/.test(pathname)) return "/teacher/documents";
  if (/^\/teacher\/documents\/publications\/[^/]+$/.test(pathname)) return "/teacher/documents";
  if (/^\/teacher\/documents\/[^/]+\/upload$/.test(pathname)) return pathname.slice(0, -7);
  const teacherClassDocuments = pathname.match(/^\/teacher\/documents\/([^/]+)$/);
  if (teacherClassDocuments) return `/teacher/course-offerings/${encodeURIComponent(teacherClassDocuments[1])}`;
  if (/^\/teacher\/quizzes\/[^/]+$/.test(pathname)) return pathname.endsWith("/create") ? "/teacher/dashboard" : "/teacher/quizzes/create";
  if (/^\/materials\//.test(pathname)) return "/materials";
  if (/^\/assignments\//.test(pathname)) return "/assignments";
  if (/^\/course-offerings\//.test(pathname)) return "/course-offerings";
  const result = pathname.match(/^(\/review\/[^/]+)\/attempts\/[^/]+\/result$/);
  if (result) return result[1];
  const taking = pathname.match(/^(\/review\/[^/]+)\/attempts\/[^/]+$/);
  if (taking) return taking[1];
  const items = pathname.match(/^(\/review\/[^/]+)\/items$/);
  if (items) return items[1];
  if (/^\/review\//.test(pathname)) return "/review";
  if (/^\/quiz\/drafts\/[^/]+\/accept$/.test(pathname)) return pathname.slice(0, -7);
  if (/^\/quiz\/drafts\//.test(pathname)) return "/quiz/create";
  if (pathname === "/quiz/create") return "/review";
  const plan = pathname.match(/^\/plan\/([^/]+)\//);
  if (plan) return `/plan?planId=${encodeURIComponent(plan[1])}`;
  if (pathname === "/plan/new") return "/plan";
  if (/^\/admin\/users\//.test(pathname)) return "/admin/users";
  if (/^\/admin\/feedback\//.test(pathname)) return "/admin/feedback";
  if (/^\/admin\/course-offerings\//.test(pathname)) return "/admin/course-offerings";
  const catalog = pathname.match(/^\/admin\/catalog\/(subjects|semesters)\//);
  if (catalog) return `/admin/catalog/${catalog[1]}`;
  return role === "TEACHER" ? "/teacher/dashboard" : role === "ADMIN" ? "/admin/dashboard" : "/dashboard";
}
