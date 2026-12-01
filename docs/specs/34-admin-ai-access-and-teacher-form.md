# SPEC-34 — Quyền AI và giao diện quản trị

Ngày: 01/12/2026. Phạm vi: tích hợp Web → Java → PostgreSQL; không đổi Python.

## Yêu cầu và hiện trạng ban đầu

Admin đang có thanh học kỳ dùng chung với Student/Teacher. Form cấp Teacher dài,
yêu cầu username riêng dù Java đã lưu username bằng email. Chưa có quyền dùng AI
theo tài khoản. Lượt này bỏ thanh học kỳ ở Admin, làm gọn form và triển khai quyền AI.

## S34-01 — Giao diện Admin

- AppShell chỉ render SemesterScopeBar cho Student/Teacher. Admin không tải dữ liệu
  catalog cho thanh này; chức năng Môn học & Học kỳ vẫn hoạt động tại menu riêng.
- Danh sách Người dùng có cột Quyền AI: Được sử dụng / Chưa cấp quyền; Admin hiển thị
  dấu gạch vì không có chức năng AI cho vai trò này.
- Chỉnh sửa tài khoản Student/Teacher có checkbox Cho phép sử dụng AI. Lưu qua Java;
  lỗi không báo thành công. Không có thao tác đổi role.

## S34-02 — Tạo tài khoản giảng viên

Thông tin tài khoản → Phân công giảng dạy → Quyền sử dụng AI → Tạo tài khoản.

- Họ tên và email xếp hai cột trên desktop, một cột trên điện thoại.
- Email chuẩn hóa đồng thời là username; không nhập tên đăng nhập riêng.
- Mật khẩu ban đầu có nút hiện/ẩn, kiểm giới hạn UTF-8 72 byte và xóa khỏi state sau
  khi tạo thành công; không đưa vào URL, storage hoặc thông báo kết quả.
- Chọn đúng một môn ACTIVE; thiếu danh mục có đường dẫn thêm môn.
- Checkbox quyền AI mặc định tắt. Tạo tài khoản và cấp quyền (nếu chọn) trong cùng
  transaction. Không đổi luật yêu cầu mở lớp và Admin duyệt hiện có.

## S34-03 — Dữ liệu và kiểm soát quyền

- Migration tiến V34 thêm `app.users.ai_enabled boolean NOT NULL DEFAULT false`;
  giữ true cho tài khoản đã tồn tại trước migration. Không sửa migration cũ.
- Tài khoản Student đăng ký mới hoặc Teacher mới mặc định false. Admin cấp tại màn
  người dùng; Teacher có thể được cấp ngay lúc tạo. Không áp dụng cho ADMIN.
- Java kiểm quyền hiện tại trong DB trước sáu handler: tạo hội thoại Personal
  Assistant, gửi prompt, hỏi Course Tutor, sinh Quiz Student, sinh Quiz Teacher và
  regenerate. Một prompt có thể hỏi/tóm tắt/tạo Quiz/nhập đề, tất cả đều qua cùng gate.
- Tắt quyền trả 403 AI_ACCESS_DISABLED trước side effect/gọi Python. GET lịch sử,
  xem tài liệu, Note, duyệt/công bố Quiz đã có, làm/nộp bài và các quyền lớp không đổi.
- Cấp/thu hồi không đăng xuất, không hủy request AI đã bắt đầu. Request tiếp theo
  kiểm lại DB, không dựa vào claim quyền AI trong JWT. Lỗi DB không cho qua gate.
- Ghi audit USER_AI_GRANTED/USER_AI_REVOKED; gửi lại cùng giá trị không ghi lặp.

## Contract

- `PATCH /api/v1/admin/users/{id}`: UUID target, Admin session, `{status?,aiEnabled?}`,
  ít nhất một trường có giá trị. aiEnabled phải là JSON boolean; null/không gửi giữ
  nguyên; chuỗi/số bị từ chối 422. Output 200 User có `aiEnabled: boolean`.
  Lỗi 401/403/404/409/422; role vẫn bị từ chối. Quyền AI cho ADMIN trả
  AI_ACCESS_NOT_APPLICABLE. Status đổi vẫn thu hồi phiên theo luật cũ.
- `POST /api/v1/admin/teachers`: giữ fullName/email/username/password/subjectId,
  thêm `aiEnabled?` default false. Web gửi username=email. Output 201 safe User,
  không trả password/hash. Lỗi theo API hiện có; quyền và user được lưu nguyên tử.
- GET danh sách Admin trả aiEnabled; không đưa thêm dữ liệu riêng tư. Python wire
  contract, RBAC và public API học tập giữ nguyên. Chi tiết tại `docs/api-plan.md`.

## Kiểm tra

- `npm.cmd test`: 152 test đạt, không bỏ qua; thêm valid/invalid AI patch, false,
  payload allowlist và truyền lỗi quyền Java.
- TypeScript `tsc --noEmit --incremental false`: đạt; ESLint các file Web đổi: đạt.
- Chrome fixture `--admin-users-only`: cấp/thu hồi giữ sau reload, không có thanh
  học kỳ/request catalog tương ứng, form responsive không tràn màn hình điện thoại,
  email làm username, nút mật khẩu và payload môn/quyền chính xác. Đã kiểm ảnh form.
- Java: 22 test đạt, không bỏ qua; gồm AdminServiceTest, AdminControllerTest,
  TeacherAccountServiceTest và 5 kịch bản HTTP/PostgreSQL Testcontainers.
  Kiểm đủ sáu gate khi bị thu hồi, không gọi provider, regrant dùng ngay không login
  lại, RBAC 401/403, boolean sai 422; luồng Tutor/history và Quiz lớp/nộp/thống kê vẫn đạt.
- Không tạo tài khoản thử hoặc thay đổi quyền thật trên Supabase trong kiểm thử.

## Triển khai và bàn giao

Sếp đã cho phép nạp cấu hình Supabase và khởi động lại trong lượt này. Flyway đã áp
dụng V34 trên Supabase, giữ toàn bộ tài khoản/dữ liệu. Backend đã khởi động lại với
cấu hình runtime hiện có: health 200, Admin login 204, GET users 200; tất cả User có
aiEnabled boolean và mọi Student/Teacher hiện có vẫn giữ quyền AI. Kiểm tra live chỉ
đọc danh sách, không in định danh, cookie hoặc mật khẩu và đã logout phiên kiểm tra.

File chính: AppShell, pages Admin users/new/edit/list, Admin types/API client;
AdminModels/AdminService/TeacherAccountService/AdminJdbcStore, RequiresAiAccess,
AiAccessInterceptor, StrictBooleanDeserializer, sáu handler và migration V34.
Không thêm dependency production. Các thay đổi trước của README/SPEC-32 và phản hồi
SPEC-33 được giữ nguyên. Chưa commit/push trong lượt này.
