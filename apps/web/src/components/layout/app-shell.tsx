"use client";

import React, { useEffect, useRef, useState, ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/context/auth-context";
import { parentRoute } from "@/lib/navigation";
import { PtitLogo } from "@/components/ui/ptit-logo";
import { NotificationBell } from "@/components/layout/student-notification-bell";
import { FeedbackButton } from "@/components/layout/feedback-button";
import {
  LayoutDashboard,
  GraduationCap,
  FileText,
  CalendarCheck,
  RotateCcw,
  Users,
  Layers,
  Settings,
  ShieldAlert,
  LogOut,
  Menu,
  X,
  ChevronRight,
  FolderKanban,
  FileClock,
  ListChecks,
  PanelLeftClose,
  PanelLeftOpen,
  ArrowLeft,
} from "lucide-react";
import { UserRole } from "@/types/auth";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
}

const STUDENT_NAV: NavItem[] = [
  { label: "Tổng quan", href: "/dashboard", icon: LayoutDashboard },
  { label: "Lớp học phần", href: "/course-offerings", icon: GraduationCap },
  { label: "Tài liệu cá nhân", href: "/personal-documents", icon: FileText },
  { label: "Kế hoạch & Lịch", href: "/plan", icon: CalendarCheck },
  { label: "Ôn tập", href: "/review", icon: RotateCcw },
];

const TEACHER_NAV: NavItem[] = [
  { label: "Tổng quan", href: "/teacher/dashboard", icon: LayoutDashboard },
  { label: "Lớp học phần", href: "/teacher/course-offerings", icon: GraduationCap },
  { label: "Kho tài liệu", href: "/teacher/documents", icon: FolderKanban },
  { label: "AI Quiz Studio", href: "/teacher/quizzes/create", icon: ListChecks },
];

const ADMIN_NAV: NavItem[] = [
  { label: "Tổng quan hệ thống", href: "/admin/dashboard", icon: LayoutDashboard },
  { label: "Người dùng & Vai trò", href: "/admin/users", icon: Users },
  { label: "Môn học & Học kỳ", href: "/admin/catalog", icon: Layers },
  { label: "Lớp học phần", href: "/admin/course-offerings", icon: GraduationCap },
  { label: "Phản hồi hệ thống", href: "/admin/feedback", icon: ShieldAlert },
  { label: "Nhật ký hệ thống", href: "/admin/audit", icon: FileClock },
  { label: "Cấu hình", href: "/admin/settings", icon: Settings },
];

/** Args: required React children. Input: verified auth context and Next route.
 * Output: role navigation/content shell; feature pages and nested page wrappers use the available width.
 * Errors: child/API errors remain owned by their screens; this component adds no data requests. */
export function AppShell({ children }: { children: ReactNode }): React.JSX.Element {
  const { user, role, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [desktopSidebarCollapsed, setDesktopSidebarCollapsed] = useState(false);
  const currentPath = useRef<string | null>(null);
  const previousPath = useRef<string | null>(null);

  /** Args: pathname from Next navigation. Input: route changes inside this app shell. Output: void; remembers a safe in-app predecessor for the Back button. Errors: none. */
  useEffect(() => {
    if (currentPath.current && currentPath.current !== pathname) previousPath.current = currentPath.current;
    currentPath.current = pathname;
  }, [pathname]);

  /** Args: none. Input: current in-page history marker or previously visited app route. Output: void; returns one history step, or opens the role dashboard when there is no safe predecessor. Errors: none. */
  function goBack(): void {
    if (window.history.state?.studyflowDetail || previousPath.current) { window.history.back(); return; }
    router.push(parentRoute(pathname, role));
  }

  let navItems: NavItem[] = STUDENT_NAV;
  let roleTitle = "HỌC VIÊN";
  let roleBadgeColor = "bg-red-50 text-red-700 border-red-200";

  if (role === "TEACHER") {
    navItems = TEACHER_NAV;
    roleTitle = "GIẢNG VIÊN";
    roleBadgeColor = "bg-amber-50 text-amber-800 border-amber-200";
  } else if (role === "ADMIN") {
    navItems = ADMIN_NAV;
    roleTitle = "QUẢN TRỊ VIÊN";
    roleBadgeColor = "bg-purple-50 text-purple-700 border-purple-200";
  }

  const roleNameMap: Record<UserRole, string> = {
    STUDENT: "Sinh viên",
    TEACHER: "Giảng viên",
    ADMIN: "Quản trị viên",
  };

  return (
    <div className="min-h-screen bg-[#f6f7f9] text-[#172033] flex flex-col antialiased has-[[data-fixed-workspace]]:h-dvh has-[[data-fixed-workspace]]:min-h-0 has-[[data-fixed-workspace]]:overflow-hidden">
      {/* Mobile Drawer Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm lg:hidden transition-opacity"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Sidebar */}
        <aside
          className={`fixed inset-y-0 left-0 z-50 w-68 bg-white border-r border-[#e5e7eb] flex flex-col transition-all duration-200 ease-in-out lg:translate-x-0 ${
            mobileMenuOpen ? "translate-x-0" : "-translate-x-full"
          } lg:static lg:z-auto ${desktopSidebarCollapsed ? "lg:w-20" : "lg:w-68"}`}
        >
          {/* Brand Header */}
          <div className={`p-4 border-b border-[#f1f5f9] flex items-center justify-between ${desktopSidebarCollapsed ? "lg:flex-col lg:gap-3 lg:px-2" : ""}`}>
            <Link
              href="/"
              className="flex items-center gap-3 group focus:outline-none"
              onClick={() => setMobileMenuOpen(false)}
            >
              <div className="w-10 h-10 rounded-full border-2 border-[#d71920] bg-white flex items-center justify-center shadow-sm flex-shrink-0  transition-transform">
                <PtitLogo size={24} />
              </div>
              <div className={`leading-tight ${desktopSidebarCollapsed ? "lg:hidden" : ""}`}>
                <span className="font-extrabold text-[#172033] text-base tracking-tight block">
                  StudyFlow <span className="text-[#d71920]">· PTIT</span>
                </span>
                <span className="text-[10px] uppercase font-bold text-[#64748b] tracking-wider block mt-0.5">
                  Học viện CNBCVT
                </span>
              </div>
            </Link>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="lg:hidden p-1.5 rounded-lg text-slate-400  "
              aria-label="Đóng thanh điều hướng"
            >
              <X className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setDesktopSidebarCollapsed((current) => !current)}
              className="hidden lg:inline-flex p-1.5 rounded-lg text-slate-500  "
              aria-label={desktopSidebarCollapsed ? "Mở rộng thanh điều hướng" : "Thu gọn thanh điều hướng"}
              title={desktopSidebarCollapsed ? "Mở rộng menu" : "Thu gọn menu"}
            >
              {desktopSidebarCollapsed ? <PanelLeftOpen className="w-5 h-5" /> : <PanelLeftClose className="w-5 h-5" />}
            </button>
          </div>

          {/* Role Indicator */}
          <div className={`px-4 py-3 bg-slate-50/70 border-b border-slate-100 flex items-center ${desktopSidebarCollapsed ? "lg:justify-center" : "justify-between"}`}>
            <span
              className={`text-[11px] font-bold tracking-wider uppercase px-2 py-0.5 rounded-md border ${roleBadgeColor}`}
            >
              <span className={desktopSidebarCollapsed ? "lg:hidden" : ""}>{roleTitle}</span>
              <span className={`hidden ${desktopSidebarCollapsed ? "lg:inline" : ""}`}>{roleTitle.slice(0, 2)}</span>
            </span>
          </div>

          {/* Navigation Links */}
          <nav className="flex-1 overflow-y-auto p-3 space-y-1">
            <div className={`px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400 ${desktopSidebarCollapsed ? "lg:hidden" : ""}`}>
              Chức năng
            </div>
            {navItems.map((item) => {
              const Icon = item.icon;
              const isTeacherClassMaterialRoute = /^\/teacher\/documents\/(?!upload(?:\/|$)|libraries(?:\/|$)|publications(?:\/|$))[^/]+(?:\/upload)?\/?$/.test(pathname ?? "");
              const isActive =
                pathname === item.href ||
                (item.href === "/review" && pathname.startsWith("/quiz/")) ||
                (item.href === "/teacher/course-offerings" &&
                  (pathname.startsWith("/teacher/assignments") ||
                    pathname.startsWith("/teacher/enrollments") ||
                    isTeacherClassMaterialRoute)) ||
                (item.href === "/teacher/quizzes/create" && pathname.startsWith("/teacher/quizzes/")) ||
                (item.href !== "/dashboard" &&
                  item.href !== "/teacher/dashboard" &&
                  item.href !== "/admin/dashboard" &&
                  !(item.href === "/teacher/documents" && isTeacherClassMaterialRoute) &&
                  pathname?.startsWith(item.href));

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  title={desktopSidebarCollapsed ? item.label : undefined}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-xl font-medium text-sm transition-colors ${
                    isActive
                      ? "bg-[#fff1f2] text-[#d71920] font-semibold border border-[#fecdd3]"
                      : "text-[#334155]  "
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 flex-shrink-0 ${
                      isActive ? "text-[#d71920]" : "text-[#64748b]"
                    }`}
                  />
                  <span className={`flex-1 truncate ${desktopSidebarCollapsed ? "lg:hidden" : ""}`}>{item.label}</span>
                  {isActive && !desktopSidebarCollapsed && (
                    <ChevronRight className="w-3.5 h-3.5 text-[#d71920]" />
                  )}
                </Link>
              );
            })}
          </nav>

          {/* User Account & Logout in Sidebar Footer */}
          <div className="p-3 border-t border-[#e5e7eb] bg-white">
            <div className={`p-2 rounded-xl bg-slate-50 flex items-center gap-3 ${desktopSidebarCollapsed ? "lg:justify-center" : ""}`}>
              <div className="w-9 h-9 rounded-full bg-red-100 text-red-700 font-bold flex items-center justify-center text-sm border border-red-200 flex-shrink-0">
                {user?.displayName ? user.displayName.charAt(0) : "U"}
              </div>
              <div className={`flex-1 min-w-0 ${desktopSidebarCollapsed ? "lg:hidden" : ""}`}>
                <div className="text-xs font-bold text-slate-800 truncate">
                  {user?.displayName || "Người dùng PTIT"}
                </div>
                <div className="text-[11px] text-slate-500 truncate">
                  {user?.email || "user@ptit.edu.vn"}
                </div>
              </div>
              <button
                type="button"
                onClick={logout}
                className={`p-1.5 rounded-lg text-slate-400   transition ${desktopSidebarCollapsed ? "lg:hidden" : ""}`}
                title="Đăng xuất"
                aria-label="Đăng xuất"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </aside>

        {/* Main Content Area */}
        <div className="flex-1 flex flex-col min-w-0 overflow-y-auto has-[[data-fixed-workspace]]:min-h-0 has-[[data-fixed-workspace]]:overflow-hidden">
          {/* Topbar */}
          <header className="sticky top-0 z-30 shrink-0 bg-white/90 backdrop-blur-md border-b border-[#e5e7eb] px-4 lg:px-8 py-3 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              {pathname !== "/dashboard" && pathname !== "/teacher/dashboard" && pathname !== "/admin/dashboard" && (
                <button type="button" onClick={goBack} aria-label="Quay lại trang trước" title="Quay lại trang trước" className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50">
                  <ArrowLeft className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-2 rounded-lg text-slate-600  focus:outline-none"
                aria-label="Mở thanh điều hướng"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="flex items-center gap-2 text-xs sm:text-sm">
                <span className="font-semibold text-slate-800">
                  {role ? roleNameMap[role] : "Sinh viên"}
                </span>
                <span className="text-slate-300">/</span>
                {(() => {
                  const crumbs: string[] = [];
                  if (pathname?.startsWith("/materials/") && pathname?.includes("/viewer")) {
                    crumbs.push("Lớp học phần", "Xem học liệu PDF");
                  } else if (pathname?.startsWith("/materials/class/")) {
                    crumbs.push("Lớp học phần", "Học liệu của lớp");
                  } else if (pathname?.startsWith("/materials")) {
                    crumbs.push("Lớp học phần", "Học liệu");
                  } else if (pathname === "/dashboard") {
                    crumbs.push("Bảng điều khiển");
                  } else if (pathname?.startsWith("/course-offerings/")) {
                    crumbs.push("Lớp học phần", "Chi tiết lớp");
                  } else if (pathname?.startsWith("/course-offerings")) {
                    crumbs.push("Lớp học phần");
                  } else if (pathname?.startsWith("/assignments/")) {
                    crumbs.push("Bài tập về nhà", "Chi tiết bài tập");
                  } else if (pathname?.startsWith("/assignments")) {
                    crumbs.push("Lớp học phần", "Bài tập về nhà");
                  } else if (pathname?.startsWith("/personal-documents")) {
                    crumbs.push("Tài liệu cá nhân");
                  } else if (pathname?.startsWith("/chat")) {
                    crumbs.push("Tài liệu cá nhân");
                  } else if (pathname?.match(/^\/quiz\/drafts\/[^/]+\/accept$/)) {
                    crumbs.push("Ôn tập", "Chọn nơi lưu Quiz");
                  } else if (pathname?.startsWith("/quiz/drafts/")) {
                    crumbs.push("Ôn tập", "Duyệt bản nháp Quiz");
                  } else if (pathname?.startsWith("/quiz/create")) {
                    crumbs.push("Ôn tập", "Sinh đề thi trắc nghiệm AI");
                  } else if (pathname?.match(/^\/review\/[^/]+\/attempts\/[^/]+\/result$/)) {
                    crumbs.push("Ôn tập", "Kết quả Quiz");
                  } else if (pathname?.match(/^\/review\/[^/]+\/attempts\/[^/]+$/)) {
                    crumbs.push("Ôn tập", "Làm Quiz");
                  } else if (pathname?.match(/^\/review\/[^/]+\/items$/)) {
                    crumbs.push("Ôn tập", "Nội dung cần ôn lại");
                  } else if (pathname?.startsWith("/review/")) {
                    crumbs.push("Ôn tập", "Không gian môn học");
                  } else if (pathname?.startsWith("/review")) {
                    crumbs.push("Ôn tập");
                  } else if (pathname === "/plan/new") {
                    crumbs.push("Kế hoạch & Lịch", "Tạo kế hoạch");
                  } else if (pathname?.match(/^\/plan\/[^/]+\/items\/new$/)) {
                    crumbs.push("Kế hoạch & Lịch", "Thêm lịch / nhiệm vụ");
                  } else if (pathname?.startsWith("/plan/")) {
                    crumbs.push("Kế hoạch & Lịch", "Chỉnh sửa");
                  } else if (pathname?.startsWith("/plan")) {
                    crumbs.push("Kế hoạch & Lịch");
                  } else if (pathname?.startsWith("/notifications")) {
                    crumbs.push("Thông báo học tập");
                  } else if (pathname === "/teacher/dashboard") {
                    crumbs.push("Bảng điều khiển");
                  } else if (pathname === "/teacher/course-offerings/new") {
                    crumbs.push("Lớp học phần", "Yêu cầu mở lớp");
                  } else if (pathname?.startsWith("/teacher/course-offerings")) {
                    crumbs.push("Lớp học phần");
                  } else if (pathname === "/teacher/assignments/new") {
                    crumbs.push("Lớp học phần", "Bài tập", "Bài tập mới");
                  } else if (pathname && /^\/teacher\/assignments\/[^/]+\/edit$/.test(pathname)) {
                    crumbs.push("Lớp học phần", "Bài tập", "Sửa bản nháp");
                  } else if (pathname && /^\/teacher\/assignments\/[^/]+$/.test(pathname)) {
                    crumbs.push("Lớp học phần", "Bài tập", "Chi tiết bài tập");
                  } else if (pathname?.startsWith("/teacher/assignments")) {
                    crumbs.push("Lớp học phần", "Bài tập");
                  } else if (pathname?.startsWith("/teacher/enrollments")) {
                    crumbs.push("Lớp học phần", "Yêu cầu tham gia");
                  } else if (pathname?.startsWith("/teacher/documents/publications/")) {
                    crumbs.push("Kho tài liệu", "Quản lý công bố");
                  } else if (pathname === "/teacher/documents/upload") {
                    crumbs.push("Kho tài liệu", "Thêm tài liệu");
                  } else if (pathname?.match(/^\/teacher\/documents\/libraries\/[^/]+$/)) {
                    crumbs.push("Kho tài liệu", "Chi tiết kho");
                  } else if (pathname?.match(/^\/teacher\/documents\/[^/]+\/upload$/)) {
                    crumbs.push("Lớp học phần", "Kho tài liệu lớp", "Tải tài liệu");
                  } else if (pathname?.match(/^\/teacher\/documents\/[^/]+$/)) {
                    crumbs.push("Lớp học phần", "Kho tài liệu lớp");
                  } else if (pathname?.startsWith("/teacher/documents")) {
                    crumbs.push("Kho tài liệu");
                  } else if (pathname?.match(/^\/teacher\/quizzes\/(?!create$)[^/]+$/)) {
                    crumbs.push("AI Quiz Studio", "Duyệt và công bố Quiz");
                  } else if (pathname?.startsWith("/teacher/quizzes")) {
                    crumbs.push("AI Quiz Studio");
                  } else if (pathname === "/admin/dashboard") {
                    crumbs.push("Bảng điều khiển");
                  } else if (pathname === "/admin/users/new") {
                    crumbs.push("Quản lý người dùng", "Tạo tài khoản Giảng viên");
                  } else if (pathname?.startsWith("/admin/users/")) {
                    crumbs.push("Quản lý người dùng", "Chỉnh sửa tài khoản");
                  } else if (pathname?.startsWith("/admin/users")) {
                    crumbs.push("Quản lý người dùng");
                  } else if (pathname?.startsWith("/admin/catalog")) {
                    crumbs.push(pathname.includes("/semesters") ? "Học kỳ" : "Môn học");
                    if (pathname.endsWith("/new")) crumbs.push("Thêm mới");
                    else if (pathname.endsWith("/edit")) crumbs.push("Chỉnh sửa");
                  } else if (pathname?.startsWith("/admin/course-offerings/")) {
                    crumbs.push("Giám sát Lớp học phần", "Chi tiết lớp");
                  } else if (pathname?.startsWith("/admin/course-offerings")) {
                    crumbs.push("Giám sát Lớp học phần");
                  } else if (pathname?.startsWith("/admin/feedback/")) {
                    crumbs.push("Phản hồi", "Xem và xử lý");
                  } else if (pathname?.startsWith("/admin/feedback")) {
                    crumbs.push("Phản hồi");
                  } else if (pathname?.startsWith("/admin/audit")) {
                    crumbs.push("Nhật ký hệ thống");
                  } else if (pathname?.startsWith("/admin/settings")) {
                    crumbs.push("Cài đặt hệ thống");
                  } else {
                    crumbs.push(
                      navItems.find((n) => pathname?.startsWith(n.href))?.label ||
                        "Bảng điều khiển"
                    );
                  }

                  return crumbs.map((crumb, idx) => (
                    <React.Fragment key={idx}>
                      {idx > 0 && <span className="text-slate-300">/</span>}
                      <span
                        className={
                          idx === crumbs.length - 1
                            ? "text-ptit-red font-bold"
                            : "text-slate-600 font-medium"
                        }
                      >
                        {crumb}
                      </span>
                    </React.Fragment>
                  ));
                })()}
              </div>
            </div>

            <div className="flex items-center gap-3">
              {(role === "STUDENT" || role === "TEACHER") && user?.id && (
                <>
                  <FeedbackButton key={`feedback:${role}:${user.id}`} role={role} />
                  <NotificationBell key={`${role}:${user.id}`} userId={user.id} role={role} />
                </>
              )}

              <button
                type="button"
                onClick={logout}
                className="hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg text-slate-600   border border-slate-200 transition"
              >
                <LogOut className="w-3.5 h-3.5" />
                Đăng xuất
              </button>
            </div>
          </header>

          {/* Page Body */}
          <main data-app-content className="flex-1 min-w-0 w-full max-w-none p-4 lg:p-5 [&_main]:mx-0 [&_main]:w-full [&_main]:max-w-none [&_main]:p-0 has-[[data-fixed-workspace]]:flex has-[[data-fixed-workspace]]:min-h-0 has-[[data-fixed-workspace]]:flex-col has-[[data-fixed-workspace]]:overflow-hidden">
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
