# SPEC-36 — Admin xóa mềm lớp học phần

Ngày: 01/12/2026. Phạm vi: tích hợp giao diện → Java → PostgreSQL.

## Yêu cầu

Khóa/lưu trữ không phải xóa. Admin cần xóa được lớp đang hoạt động, đã khóa hoặc
đã lưu trữ, kể cả lớp có sinh viên/bài nộp, để lớp không còn xuất hiện trong giao
diện. Lịch sử học tập và tài liệu gốc vẫn phải được giữ.

## Luồng và contract

1. Admin vào Lớp học phần, nhấn Xóa lớp ở danh sách hoặc chi tiết.
2. Dialog nói rõ lớp bị ẩn khỏi giảng viên/sinh viên, mã tham gia bị tắt; lịch sử
   bài nộp/điểm và tài liệu riêng của giảng viên giữ nguyên. Hủy không gọi API.
3. Xác nhận gọi `DELETE /api/v1/admin/course-offerings/{id}` bằng session Admin,
   UUID bắt buộc, không body. Chỉ sau 204 mới bỏ lớp khỏi danh sách/trở về danh sách.
4. Backend đánh dấu deleted_at, chuyển trạng thái nội bộ LOCKED, tắt join_enabled
   và ghi COURSE_DELETED trong một transaction. Lặp DELETE trả 204, không audit lặp;
   chưa từng có UUID trả 404 COURSE_NOT_FOUND, thiếu/sai role trả 401/403.
5. Lỗi API giữ dialog và hiển thị lỗi, không giả thành công. Xóa từ danh sách về
   trang đầu để tránh trang cuối rỗng sau khi bỏ phần tử cuối.

## Dữ liệu, quyền và phạm vi

- V35 thêm app.course_offerings.deleted_at và constraint lớp đã xóa phải LOCKED,
  join_enabled=false. Migration tiến, không đổi migration cũ hoặc enum public.
- Hibernate CourseOffering loại deleted_at khác null khỏi mọi lần tìm/list qua ORM.
  Trường deleted_at không cho ORM ghi, tránh lưu entity cũ làm mất dấu xóa.
- Admin JDBC list/detail/count và danh sách yêu cầu mở lớp bỏ lớp đã xóa.
- Các truy vấn enrollment Student gắn với lớp còn hiện, chặn quyền truy cập thông
  qua enrollment cũ. Danh sách lớp/ôn tập/bài tập và link cũ không cấp lại quyền.
- Reminder/expiry job chỉ chọn bài tập thuộc lớp còn hiện. Mã lớp cũ tiếp tục giữ
  trong DB; không giải phóng mã để tạo lớp khác dùng lại lịch sử.
- Không xóa bản ghi lớp/enrollment, bài tập/bài nộp, Quiz/lượt làm/điểm, Note,
  publication hoặc PDF/vector. Publication của lớp đã xóa không cấp quyền Student;
  tài liệu trong kho Teacher vẫn được xem/sử dụng theo quyền sở hữu.
- Không đổi Python hoặc thuật toán chấm điểm; không có tính năng khôi phục trong UI.

## Kiểm tra

- npm test: 153 test Frontend đạt, gồm DELETE không body, output void và lỗi API.
- TypeScript và ESLint các file đổi: đạt.
- Chrome --class-delete-only: xóa lớp ARCHIVED từ danh sách/chi tiết; xác nhận/hủy,
  giữ dialog khi lỗi, nhận 204 rồi ẩn lớp, reload không làm lớp hiện lại.
- Java AdminServiceTest/AdminControllerTest và ba kịch bản RealHttpApiTest dùng
  PostgreSQL Testcontainers: xóa ACTIVE/LOCKED/ARCHIVED, 401/403/404, lặp an toàn,
  ẩn ở Admin/Teacher/Student/enrollment/review/assignment/opening requests;
  chặn link/mã cũ, giữ bài nộp/Note/PDF/lượt Quiz đã chấm và một audit xóa.
- Kiểm thử dùng dữ liệu tổng hợp, không tạo lớp thử trên Supabase.

## Triển khai và file

Sếp đã cho phép nạp cấu hình Supabase, áp dụng migration và khởi động lại Backend
trong lượt này. Đã áp dụng V35, khởi động lại Backend và xác nhận health 200.

Đã xóa mềm đúng lớp thử KTS-TEST-NAM-153856 bằng Admin API (204), sau khi đối chiếu
mã/trạng thái ARCHIVED. Admin/Teacher list không còn lớp, link cũ trả 404; Student
list không còn lớp, link cũ trả 403. Lớp Kỹ thuật số đang ACTIVE vẫn còn; Teacher C
vẫn có đủ chín PDF, gồm Slide Chương 2. Không tạo dữ liệu thử trong Supabase.
Kiểm tra không in cookie, mật khẩu hoặc nội dung PDF; các phiên kiểm tra đã logout.

Bàn giao lên `develop` cùng SPEC-37 trong đợt commit/push tiếp theo.

File chính: AdminController/AdminService/AdminJdbcStore, CourseOffering,
CourseEnrollmentRepository, CourseAssignmentRepository, OpeningRequestStore,
V35; Admin course-offerings list/detail, API client, nhãn nhật ký và kiểm thử.
Contract cập nhật tại docs/api-plan.md; không thêm dependency production.
