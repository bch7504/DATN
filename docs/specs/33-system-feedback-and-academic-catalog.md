# SPEC-33 — Gửi phản hồi hệ thống và vai trò danh mục đào tạo

Ngày thực hiện: 01/12/2026. Trạng thái: **đã có mã, kiểm thử Frontend, trình duyệt và HTTP/PostgreSQL cách ly đạt**.

## Mục tiêu và hiện trạng

Người dùng yêu cầu thêm biểu tượng phản hồi cho Sinh viên/Giảng viên để Admin nhận
được và hỏi tác vụ của phần Môn học, Lớp học phần, Học kỳ. Backend đã có intake
Student/Teacher và hàng đợi Admin, nhưng chưa có nút/form gửi trên giao diện hai
vai trò. Màn Admin đã có danh sách và lưu kết quả xử lý.

## S33-01 — Gửi phản hồi

1. Student/Teacher đã đăng nhập nhấn biểu tượng hội thoại cạnh chuông trên topbar.
2. Modal hiển thị loại (phản hồi chung, báo lỗi, đề xuất), tiêu đề và nội dung.
3. Người dùng nhập và xác nhận gửi. Form không có request nền khi chưa gửi; không
   tự kèm đường dẫn, screenshot, PDF hoặc nội dung hội thoại.
4. Frontend trim và kiểm giới hạn, gửi tới public Java API đúng role. Không nhận
   reporterId/role/status từ form; Java lấy danh tính từ JWT.
5. Java lưu report OPEN. Frontend kiểm schema output trước khi báo thành công;
   thất bại giữ nội dung để sửa/gửi lại, chặn submit đồng thời. Khi đang gửi không
   đóng modal. Modal native quản lý focus/keyboard; mobile giữ biểu tượng gọn.

## S33-02 — Admin nhận và xử lý

Admin vào **Phản hồi hệ thống** → lọc OPEN/RESOLVED hoặc nhấn **Làm mới** → xem chi
tiết → ghi cách xử lý → lưu. RESOLVED cần nội dung xử lý 1–1000 ký tự. Không sửa
title/content người dùng đã gửi. Không bổ sung polling hoặc thông báo realtime
cho Admin trong lượt này; danh sách được lấy khi mở/lọc/làm mới.

## S33-03 — Các tác vụ danh mục hiện có

| Phần | Tác vụ và vai trò |
|---|---|
| Môn học | Admin tạo/sửa mã, tên, tín chỉ, mô tả, ACTIVE/INACTIVE; làm danh mục phân công một môn cho Teacher và gắn lớp học phần. Chỉ xóa khi chưa được tham chiếu. |
| Học kỳ | Admin quản lý mã, tên, năm học, ngày bắt đầu/kết thúc, UPCOMING/ACTIVE/CLOSED và bật/tắt mở lớp. CLOSED tắt quyền mở lớp; không xóa học kỳ đang được lớp tham chiếu. |
| Lớp học phần | Một nhóm lớp của một môn, do một Teacher phụ trách trong một học kỳ. Teacher gửi yêu cầu, Admin duyệt/từ chối; khi đã tạo, Admin xem metadata, khóa hoặc lưu trữ. Teacher quản lý ghi danh, kho lớp và bài tập. |

Ví dụ: môn Kỹ thuật số + Học kỳ 1 + Giảng viên C → nhóm lớp KTS-01. Môn/học kỳ là
danh mục, nhóm lớp mới chứa danh sách sinh viên, học liệu công bố và bài tập.
Lần này chỉ làm rõ tài liệu của các chức năng danh mục; không đổi luật nghiệp vụ.

## Contract và file

- `feedbackApi.submit(role: STUDENT|TEACHER, input: FeedbackInput): Promise<FeedbackReport>`.
  Args bắt buộc; input gồm type 1–30, title 1–200, content 1–10000 ký tự sau trim,
  không có default ở boundary. UI cung cấp GENERAL/BUG/SUGGESTION; backend giữ contract
  type string hiện có. Output HTTP 201 report OPEN có UUID người gửi và timestamps;
  side effect là insert app.feedback_reports. Client loại bỏ trường ngoài allowlist.
- Lỗi: 401/403 từ Java; client 403 cho role không hỗ trợ; 422 INVALID_FEEDBACK khi
  input sai; 502 INVALID_FEEDBACK_RESPONSE phía client nếu success payload thiếu
  schema. Khi chưa xác nhận được kết quả, không báo thành công hoặc tự retry mạng.
- Giữ nguyên GET/PATCH Admin và error envelope. Không đổi schema DB/migration,
  Python, role, API wire shape hoặc source production Java. Chỉ bổ sung kiểm thử Java.
- Mã: types/feedback.ts, lib/api-client.ts, layout/feedback-button.tsx và app-shell.tsx,
  Admin feedback page; kiểm thử client, Chrome runner và RealHttpApiTest.
- Đồng bộ docs/api-plan.md, danh mục F-25/F-27, đặc tả Admin và README Web/tests.

## Kiểm tra và giới hạn

- `npm.cmd test`: **151 test đạt**, gồm sáu test feedback về hai role, payload/
  danh tính, input lỗi, lỗi mạng/Java, output sai schema và Admin xử lý.
- TypeScript `tsc --noEmit --incremental false`: đạt.
- ESLint trên component phản hồi, AppShell, trang Admin, types và API client: đạt.
- `node tests/browser-navigation.cjs http://127.0.0.1:3000 --feedback-only`: đạt với
  fixture chặn mọi API. Student gửi lỗi rồi thử lại giữ draft, Teacher gửi, Admin
  nhận cả hai và lưu RESOLVED; không có browser runtime error hoặc request ngoài fixture.
- Maven `RealHttpApiTest#adminCatalogFeedbackSettingsAndAccountLifecycleOverHttp`
  trên PostgreSQL Testcontainers riêng: **1 scenario đạt, không bỏ qua**. Cả hai
  role gửi 201, Admin đọc/giải quyết 200, wrong-role 403, thiếu phiên 401, input sai
  422; danh tính Teacher khớp session. Cũng kiểm CRUD Môn học/Học kỳ hiện có.
- Không tạo phản hồi kiểm thử trong Supabase. Web dev server nạp mã mới; Java runtime
  đã có API nên không cần restart hoặc migration cho chức năng này.

Chưa commit/push trong lượt này. Giữ nguyên README/SPEC-32 đang chờ từ lượt trước.
