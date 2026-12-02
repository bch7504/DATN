# SPEC-37 — Đồng bộ phiên giữa các tab

Ngày chốt: 02/12/2026.

## Mục tiêu và hiện trạng ban đầu

Các tab cùng trình duyệt dùng chung cookie. AuthProvider trước đây chỉ lấy `/me`
khi khởi tạo, nên tab cũ có thể còn giao diện Student sau khi tab khác đăng nhập
Teacher/Admin. Thao tác trên giao diện cũ bị Java từ chối bằng 403. Đã tái hiện
trường hợp này bằng fixture trình duyệt; không đọc cookie thực của người dùng để
kết luận đây là nguyên nhân duy nhất cho mọi lỗi 403.

## Thay đổi và luồng

1. Đăng nhập/đăng xuất hoàn tất phát dấu ngẫu nhiên `studyflow:session-change`
   qua localStorage. Dấu này không chứa danh tính, vai trò, mật khẩu hoặc token.
2. Tab nhận sự kiện storage, được focus/hiển thị lại hoặc nhận tín hiệu kiểm tra
   sau `403 FORBIDDEN` sẽ gọi Java `/me` bằng cookie hiện tại.
3. Java trả tài khoản/vai trò khác: tải lại toàn trang tổng quan đúng vai trò,
   xóa trạng thái component của tài khoản cũ, kể cả khi đổi sang người cùng vai trò.
4. `/me` trả 401/403: xóa trạng thái phiên và về đăng nhập. Lỗi mạng/5xx khi kiểm
   tra lại giữ trạng thái hiện tại để tránh đăng xuất nhầm.
5. Không tự gửi lại thao tác bị 403; không dùng thông tin localStorage làm bằng
   chứng đăng nhập. Lỗi nghiệp vụ như `AI_ACCESS_DISABLED` không kích hoạt cơ chế này.

Kiểm tra focus/hiển thị được gộp trong khoảng hai giây. Kiểm tra bắt buộc được
gộp khi đang có request, sau đó chạy lại một lần. Revision phiên ngăn phản hồi
khởi tạo/kiểm tra cũ ghi đè đăng nhập/đăng xuất mới. Khi refresh bị từ chối trong
khởi tạo, kết thúc trạng thái loading để không kẹt màn xác thực.

## Contract và phạm vi

- Không đổi public/internal API, schema DB hoặc Python. Java `/me` tiếp tục là
  nguồn xác minh danh tính; cookie HttpOnly tiếp tục dùng chung giữa các tab.
- `signalSessionChange(): void`: không tham số; phát dấu sau thay đổi phiên;
  lỗi storage được bỏ qua vì vẫn có kiểm tra focus/hiển thị.
- `sessionHome(user: User): string`: nhận user đã được Java xác minh; trả route
  tổng quan theo vai trò, không side effect.
- `revalidate(force: boolean = false): Promise<void>`: đọc cookie qua `/me`;
  cập nhật/điều hướng khi danh tính đổi hoặc hết quyền; bắt lỗi API/mạng như trên.
- API client vẫn ném `ApiClientError` cho caller sau khi phát sự kiện kiểm tra
  phiên với 403 chung; không replay request nghiệp vụ.

File chính: `apps/web/src/context/auth-context.tsx`, `apps/web/src/lib/api-client.ts`,
`apps/web/tests/browser-navigation.cjs` và README xác thực/kiểm thử.

## Kết quả kiểm tra

- `npm test`: 153 test đạt.
- TypeScript `--noEmit` và ESLint các file Frontend thay đổi: đạt.
- Chrome `--session-sync-only`: tái hiện Student UI với phiên Teacher sau 403,
  xác nhận POST tham gia chỉ gửi một lần; đổi người cùng vai trò tải lại trang;
  5xx giữ phiên; dấu đăng xuất về login không kẹt loading; focus xác minh vai trò
  khi không có tín hiệu storage. Toàn bộ API dùng dữ liệu tổng hợp.

## Giới hạn và bàn giao

Không triển khai tài khoản độc lập theo tab. Muốn demo đồng thời hai tài khoản,
dùng hai hồ sơ trình duyệt hoặc cửa sổ thường và ẩn danh. Kiểm thử hiện mô phỏng
thay đổi phía server và sự kiện storage/focus trong Chrome; chưa kiểm thử hai tab
đăng nhập thật đồng thời. Không cần nạp cấu hình Supabase hoặc đổi Backend cho
SPEC-37. Bàn giao cùng thay đổi xóa mềm lớp của SPEC-36 lên `develop`.
