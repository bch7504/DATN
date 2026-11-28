# SPEC-31 — Sửa phiên đăng nhập khi khác hostname local

Ngày thực hiện: 28/11/2026. Trạng thái: **đã sửa Frontend, kiểm thử và nghiệm thu trình duyệt đạt**.

## Hiện trạng và nguyên nhân

Trang Web mở bằng `http://127.0.0.1:3000` trong khi Java API được cấu hình/mặc định
bằng `http://localhost:8088/api/v1`. Hai hostname là hai site khác nhau đối với cookie.
Java đăng nhập thành công HTTP 204 nhưng trình duyệt không gửi cookie SameSite đúng
phiên cho yêu cầu `/me` tiếp theo, nên form hiện “Bạn cần đăng nhập để thực hiện thao
tác này”. Đã tái hiện đúng thông báo trên trình duyệt trước khi sửa. Kiểm tra HTTP
trực tiếp cho cả Teacher C và Student Local trả login 204, profile 200, đúng vai trò.

## Thay đổi và luồng sau sửa

- Sửa `apps/web/src/lib/env.ts`: chỉ khi cả API lẫn Web dùng hostname loopback
  `localhost`, `127.0.0.1` hoặc `[::1]`, đồng bộ hostname API theo hostname đang mở Web.
  Giữ giao thức, cổng và đường dẫn API. SSR và API/Web từ xa giữ đích cấu hình.
- Không đọc/sửa `.env`, cookie Java, CORS, mật khẩu, dữ liệu Supabase hoặc chính sách
  phân quyền. Không đưa token vào URL hoặc bỏ HttpOnly/SameSite.
- Người dùng gửi form → Java cấp cookie → Web gọi `/me` với credentials include và
  cùng hostname local → nhận profile → mở Dashboard đúng vai trò. F5 vẫn khôi phục
  phiên từ cookie. Đăng xuất và đổi sang tài khoản vai trò khác hoạt động bình thường.

## Contract

`getApiUrl(): string` không có args. Input là biến public NEXT_PUBLIC_API_URL đã
được xác thực và hostname trình duyệt nếu có. Output là Java API URL không có dấu
gạch chéo cuối, chỉ thay hostname theo điều kiện loopback ở trên; không có side effect.
Cấu hình URL không hợp lệ dùng mặc định an toàn. Không đổi API request/response,
HTTP status, schema, vai trò hoặc luật kiểm tra phiên của Java.

## Kiểm tra và bàn giao

- `node --test tests/api-origin.test.cjs tests/auth-session-refresh.test.cjs`:
  **16 test đạt**. Kiểm tra cả hai chiều localhost/IPv4, IPv6, SSR, đích từ xa,
  hostname giả dạng loopback, URL sai và đăng nhập cookie-only HTTP 204.
- `npm.cmd test`: **145 test đạt**, không bỏ qua test nào.
- ESLint cho source `src/lib/env.ts`: đạt; các test CJS nằm ngoài phạm vi lint theo
  cấu hình repository và đã được thực thi bằng Node test runner.
- `npm.cmd exec tsc -- --noEmit --incremental false`: đạt.
- Trình duyệt thật tại `127.0.0.1:3000`: Teacher C vào `/teacher/dashboard`, F5 giữ
  phiên; đăng xuất rồi Student Local vào `/dashboard`, F5 giữ phiên. Không sao chép
  nội dung PDF, ghi chú hoặc hội thoại để kiểm thử. Tab được để ở Dashboard sinh viên.
- `git diff --check`: đạt. Không sửa Backend hoặc Python, không chạy migration/seed.

Bản sửa đã được dev server nạp lại. Chưa commit/push trong lần sửa lỗi này.
