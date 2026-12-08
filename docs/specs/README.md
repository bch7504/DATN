# StudyFlow Feature Specifications

Thư mục này mô tả chức năng, luồng sử dụng và các lần thay đổi mã nguồn, API, dữ liệu hoặc cấu hình của hệ thống. Bắt đầu từ [`../specification.md`](../specification.md) để đọc phạm vi, kiến trúc và release criteria.

## Thứ tự đọc

1. [`00-functional-catalog.md`](00-functional-catalog.md) — danh mục F-01…F-27, mô tả từ màn hình chung đến màn chi tiết
2. [`01-auth-and-access.md`](01-auth-and-access.md)
3. [`02-student-learning.md`](02-student-learning.md)
4. [`03-personal-ai-and-quiz.md`](03-personal-ai-and-quiz.md)
5. [`04-plan-progress-review.md`](04-plan-progress-review.md) — Dashboard, Study Streak, Daily Goal, Kế hoạch & Lịch và Quiz review
6. [`05-teacher-content.md`](05-teacher-content.md)
7. [`06-admin-operations.md`](06-admin-operations.md)
8. [`07-non-functional.md`](07-non-functional.md)
9. [`08-traceability.md`](08-traceability.md)
10. [`09-current-project-status.md`](09-current-project-status.md) — ảnh chụp hiện trạng dự án tại ngày 11/11/2026
11. [`10-course-material-supporting-sources.md`](10-course-material-supporting-sources.md) — bảng chọn nhiều học liệu và luồng Slide Tutor dùng nguồn hỗ trợ
12. [`11-course-tutor-live-completion.md`](11-course-tutor-live-completion.md) — hoàn thiện fallback tuần tự, kiểm quyền sau AI và nghiệm thu tài liệu Kỹ thuật số thật
13. [`12-course-opening-approval-and-library-management.md`](12-course-opening-approval-and-library-management.md) — lịch sử lần 13/11: duyệt mở lớp và quản lý tài liệu; quy tắc tự nhập môn được thay bởi SPEC-13
14. [`13-admin-teacher-accounts-and-subject-assignment.md`](13-admin-teacher-accounts-and-subject-assignment.md) — Admin tạo Giảng viên, phân công một môn, bỏ đổi role; thay quy tắc nhập môn tự do của lần trước
15. [`14-supabase-shared-data-plan.md`](14-supabase-shared-data-plan.md) — phương án PostgreSQL/pgvector và Storage dùng chung qua Supabase; chưa triển khai, để thực hiện lần sau
16. [`15-supabase-shared-data-implementation.md`](15-supabase-shared-data-implementation.md) — triển khai ngày 16/11: đã chuyển dữ liệu/tệp, tách role và chạy local với Supabase; kết quả kiểm tra và phần còn lại
17. [`16-full-email-account-usernames.md`](16-full-email-account-usernames.md) — Student/Teacher dùng email đầy đủ làm username, V33 và kiểm tra xác thực Backend
18. [`17-cleanup-unused-demo-accounts.md`](17-cleanup-unused-demo-accounts.md) — xóa 11 tài khoản cũ/kiểm thử không cần, giữ 17 demo mới, sinh viên Local có dữ liệu và Admin hiện dùng
19. [`18-google-calendar-integration-plan.md`](18-google-calendar-integration-plan.md) — phương án Student kết nối Google Calendar và đồng bộ lịch một chiều; chưa triển khai
20. [`19-review-fixes-quiz-pdf-and-plan-timezone.md`](19-review-fixes-quiz-pdf-and-plan-timezone.md) — sửa sáu lỗi sau review, commit riêng từng lỗi; quyền Quiz, ảnh, khóa lớp, giới hạn raster PDF và múi giờ lịch; ghi rõ test SQL còn chờ Docker

21. [`30-quiz-existing-pdf-visuals-only.md`](30-quiz-existing-pdf-visuals-only.md) — Quiz chỉ dùng hình/biểu đồ có sẵn trong PDF; chặn ảnh nhúng, ảnh ngoài và mã vẽ do model trả về; kiểm tra PNG trích từ nguồn

22. [`31-local-login-cookie-hostname.md`](31-local-login-cookie-hostname.md) — sửa cookie đăng nhập khi mở Web bằng 127.0.0.1 còn Java API dùng localhost; giữ phiên sau tải lại trang

23. [`32-local-and-supabase-run-guides.md`](32-local-and-supabase-run-guides.md) — tách README thành hai quy trình chạy local và dùng dữ liệu Supabase; chuẩn bị, khởi động, kiểm tra và dừng từng service

24. [`33-system-feedback-and-academic-catalog.md`](33-system-feedback-and-academic-catalog.md) — biểu tượng gửi phản hồi cho Student/Teacher, Admin tiếp nhận/xử lý; làm rõ tác vụ Môn học, Học kỳ và Lớp học phần

25. [`34-admin-ai-access-and-teacher-form.md`](34-admin-ai-access-and-teacher-form.md) — bỏ thanh học kỳ ở Admin, thiết kế lại form tạo giảng viên và cấp/thu hồi quyền AI theo người dùng

26. [`35-admin-layout-localization-and-student-dashboard.md`](35-admin-layout-localization-and-student-dashboard.md) — sửa bố cục/Việt hóa Admin, bỏ thanh học kỳ và đếm môn sinh viên theo lớp đã tham gia; xử lý liên kết Slide chương 2

27. [`36-admin-soft-delete-course-offerings.md`](36-admin-soft-delete-course-offerings.md) — Admin xóa mềm lớp ở mọi trạng thái; ẩn khỏi các vai trò và giữ bài nộp, điểm, ghi chú, tài liệu gốc

28. [`37-shared-session-tab-synchronization.md`](37-shared-session-tab-synchronization.md) — đồng bộ giao diện theo phiên cookie chung khi đổi tài khoản, quay lại tab hoặc gặp lỗi quyền; không tự gửi lại thao tác

29. [`38-personal-ai-tutor-and-quiz-interface.md`](38-personal-ai-tutor-and-quiz-interface.md) — tải nền lịch sử, trình bày câu trả lời/trích đoạn, câu hỏi Tutor hiện ngay, khung cuộn riêng và đáp án/giải thích Quiz mở-đóng

30. [`39-slide-annotations-and-navigation-loading.md`](39-slide-annotations-and-navigation-loading.md) — thanh công cụ slide bật/tắt, lưu đánh dấu riêng bằng Java/V36 và loại request/tải mã thừa khi điều hướng

31. [`40-slide-selection-to-tutor-plan.md`](40-slide-selection-to-tutor-plan.md) — kế hoạch và triển khai tô sáng nhạt, đưa chữ trong vùng khoanh/chọn vào thẻ ngữ cảnh AI Tutor; dùng API hiện có

32. [`41-restore-slide-supporting-upload.md`](41-restore-slide-supporting-upload.md) — khôi phục khung giáo trình đính kèm phục vụ hỏi đáp slide, giới hạn cả bộ và giữ tệp khi tải lỗi

33. [`42-class-material-routing-and-page-labels.md`](42-class-material-routing-and-page-labels.md) — chuyển kho lớp về Lớp học phần, bỏ màn công bố/khung lặp và đồng bộ tên trang ba vai trò

## Quy ước sử dụng

- `specification.md` chốt product scope và quyết định xuyên module.
- `00-functional-catalog.md` giải thích chức năng bằng ngôn ngữ người dùng và luồng điều hướng chung → chi tiết.
- Các feature spec `01`–`08` chốt behavior, input/output/error, quyền và acceptance criteria cho implementation/test.
- `api-plan.md` là danh mục contract API tổng hợp.
- `database-plan.md` là nguồn schema/data ownership.
- Khi một quyết định thay đổi, cập nhật feature spec, API/database liên quan và traceability trong cùng task.

## Quy ước spec theo lần thực hiện

- Các file `00`–`08` là bộ đặc tả nền, mô tả chức năng và quy tắc ổn định của hệ thống.
- Từ `09` trở đi, mỗi file spec tương ứng với **một lần triển khai hoặc một nhóm thay đổi có cùng mục tiêu**; không dùng file mới để chép lại toàn bộ đặc tả nền.
- Chỉ ghi nhận thay đổi hệ thống: mã nguồn, API/contract, dữ liệu, cấu hình, kiểm thử và luồng chức năng. Không tạo spec hoặc chèn lịch sử chỉnh biểu đồ, cỡ ảnh, ký pháp UML hay cách trình bày báo cáo. Số hiệu spec hệ thống đã có được giữ ổn định khi loại các mục ngoài phạm vi.
- Mỗi spec theo lần thực hiện phải ghi ngày chốt, mục tiêu, hiện trạng ban đầu, phạm vi thay đổi, kết quả kiểm tra, phần chưa hoàn thành và việc bàn giao tiếp theo.
- Trạng thái `Đã có mã` không đồng nghĩa với `Đã nghiệm thu`. Chỉ ghi `Đã kiểm tra` khi có lệnh, endpoint hoặc kịch bản kiểm thử cụ thể trong chính lần thực hiện đó.
- Khi bắt đầu một lần thay đổi mới, tạo spec số tiếp theo thay vì sửa lịch sử của lần trước; chỉ sửa spec cũ để đính chính sai sót thực tế.
- Quyết định hiện hành về tài khoản Teacher, môn phụ trách và kho riêng nằm trong SPEC-13; các spec nền `00`, `01`, `05`, `06`, `08` đã đồng bộ theo quyết định này. Kết quả kiểm tra và việc còn lại được ghi riêng trong SPEC-13.
