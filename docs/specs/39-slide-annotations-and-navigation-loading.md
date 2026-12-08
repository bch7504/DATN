# SPEC-39: Đánh dấu trên slide và giảm tải khi điều hướng

Ngày: 08/12/2026. Phạm vi: Frontend, Java API, app-schema migration và kiểm thử. Python và model API không thay đổi.

## Yêu cầu và hiện trạng

Viewer có ảnh trang, lớp chữ chọn/copy, ghi chú và Tutor; chưa có lớp nét vẽ hoặc API lưu đánh dấu. Người dùng yêu cầu khoanh tròn, bôi đen và bút vẽ, với thanh công cụ có thể bật/tắt; dấu đã vẽ cần giữ khi tắt thanh, có nút ẩn/hiện riêng. Khi kiểm tra chuyển màn, phát hiện chi tiết lớp Teacher gọi lại danh sách lớp trong nhánh tải enrollment, và kho cá nhân import sẵn toàn bộ phần chat/toán.

## Thay đổi hệ thống

- `SlideCanvas` tách vùng hiển thị ảnh/lớp chữ, thêm thanh công cụ, tô sáng, tẩy, màu/độ dày, hoàn tác/làm lại, xóa trang có xác nhận và zoom 50–250%. Thanh nằm ngoài vùng slide cuộn; tắt thanh trở về chọn chữ, nút ẩn nét không xóa dữ liệu.
- Dấu vẽ có UUID, loại, màu hex, độ dày theo chiều rộng trang, opacity và điểm chuẩn hóa. Không gửi request theo từng pointer-move. Hủy cử chỉ/chuyển trang không lưu nét chưa hoàn tất; không dùng dấu cá nhân làm bằng chứng AI.
- `SlideAnnotationStore` giữ bản riêng từng trang, tự lưu sau 700ms, tuần tự hóa PUT và tiếp tục lưu các chỉnh sửa phát sinh khi PUT trước chưa xong. Đổi trang giữ bản đang sửa/undo; rời route flush các cử chỉ hoàn tất. Cảnh báo khi đóng/tải lại tab trong lúc còn thay đổi chưa lưu.
- API GET/PUT `/student/materials/{documentId}/pages/{pageNumber}/annotations` lấy Student từ JWT và dùng quyền `authorizePage`. V36 lưu JSONB riêng theo owner/document/version/page, dùng revision để chống ghi đè; danh sách rỗng vẫn giữ revision. Giới hạn và lỗi nằm trong `docs/api-plan.md`.
- Xung đột 409 giữ nét cục bộ, khóa ghi đè và yêu cầu xác nhận trước khi tải bản đã lưu. Lỗi mạng có nút thử lưu; lỗi tải dấu không chặn việc xem slide/chọn chữ.
- Chi tiết lớp Teacher tái sử dụng danh sách `owned` khi gọi `getEnrollments`. Kho PDF cá nhân nạp phần hỏi đáp bằng dynamic import khi mở panel. Không thêm cache qua tài khoản hay đổi kiểm tra quyền.
- Tổng quan Ôn tập bỏ vòng lặp đọc enrollment/Quiz/attempt theo từng lớp. `QuizRepository.findEnrolledPracticeQuizzes` lọc owner, STUDENT, READY và enrollment APPROVED trong một truy vấn, có join Course Offering để giữ quy tắc ẩn lớp xóa mềm. Service tải toàn bộ attempt liên quan trong một truy vấn tiếp theo, giữ nguyên cách tính điểm trung bình/latest attempt; không đổi schema API.
- `StudentCourseOfferingReadService` gộp đọc lớp, môn, học kỳ và tên/email Teacher thành một truy vấn có điều kiện enrollment APPROVED, đúng Student và `deleted_at IS NULL`. Giữ bộ lọc trạng thái và schema danh sách lớp hiện có; không cache quyền hoặc dữ liệu qua phiên đăng nhập.
- Lối tắt `docs/runtime/Start-StudyFlow.ps1` trỏ đúng `.env.supabase` như README và cấu hình đã chuẩn bị; trước đó trỏ nhầm `env.supabase` nên không tìm thấy file trên máy này.

## Kiểm tra và triển khai

- Unit Frontend: tọa độ khi zoom/resize, hit-test tẩy, undo/redo, giữ trang, lưu tuần tự, xung đột và lỗi đọc ban đầu. Toàn bộ test Frontend và TypeScript đã qua.
- Java unit/HTTP: schema, dữ liệu hợp lệ/không hợp lệ, quyền và revision; các test Viewer và Security liên quan đã qua.
- PostgreSQL container: V36, JSON round trip, cách ly owner/version và CAS đã qua; chỉ dùng dữ liệu tổng hợp.
- PostgreSQL/JPQL cho truy vấn Ôn tập: loại Quiz của người khác, Teacher, Quiz chưa READY, enrollment chưa duyệt/đã thu hồi và lớp xóa mềm; unit test kiểm tra nhóm điểm của nhiều lớp và số lần gọi repository cố định.
- PostgreSQL/HTTP danh sách lớp: kiểm tra đủ metadata, trạng thái, cách ly Student, enrollment chưa duyệt/đã thu hồi và lớp xóa mềm; request JWT/status không hợp lệ không gọi truy vấn.
- Browser fixture: bật/tắt thanh, khoanh tròn/tô sáng/bút vẽ/tẩy, undo/redo, zoom/resize, đổi trang/tải lại và xung đột đã qua. Ứng dụng cách ly không có `.env`, mọi Java API được chặn và trả fixture.
- Đã build production Next.js thành công và áp dụng Flyway V36 lên Supabase; role `studyflow_app` có SELECT/INSERT/UPDATE/DELETE trên bảng mới. GET đánh dấu trên slide demo trả HTTP 200 đúng schema; phép kiểm tra runtime không ghi nét lên tài liệu thật.
- Browser production: công cụ đánh dấu và hành vi chuyển màn đã qua; hồi quy hội thoại cá nhân vẫn tải lịch sử nền, dừng trả lời và hiển thị trích dẫn đúng.
- Trước tối ưu truy vấn Ôn tập, hai lần đo GET `/review/course-offerings` lần lượt 3755ms và 3522ms; sau khởi động lại Java là 793ms, 802ms, 706ms. Danh sách lớp Student trước tối ưu là 2264ms và 2408ms; các lần đo sau chỉ sửa Ôn tập còn dao động 1892–4317ms, vì vậy bổ sung projection đọc lớp ở trên.
- Sau triển khai cả hai tối ưu, ba lần GET danh sách lớp Student là 874ms, 763ms, 720ms; Ôn tập là 795ms, 775ms, 805ms. API kho cá nhân làm đối chứng ở mức 754–872ms. Các số đo là thời gian từng API local Java kết nối Supabase bằng tài khoản demo, không phải thời gian toàn bộ thao tác chuyển trang hoặc benchmark tải nhiều người dùng.
- Runtime cuối: Web `/login` HTTP 200, Java health UP, AI health READY; worker đang chạy. Ứng dụng hiện ở `http://127.0.0.1:3000/login`. Đã dừng và dọn ứng dụng test cách ly; bản production được giữ chạy.

Không bao gồm chỉnh biểu đồ hoặc báo cáo.

## Lệnh kiểm tra đã chạy

- Web: `node --test --test-reporter=dot tests/*.test.cjs`, `npx tsc --noEmit --incremental false`, ESLint các file thay đổi và `npm run build -- --webpack`.
- Browser fixture trên production: `node tests/browser-navigation.cjs http://127.0.0.1:3000 --slide-annotations-only` và `--loading-performance-only`; hồi quy `--personal-ai-only` đã qua trên ứng dụng test cách ly.
- Java: `SlideAnnotationServiceTest`, `SlideAnnotationControllerTest`, `SlideAnnotationPostgresTest`, `CourseMaterialPageServiceTest`, `StudentCourseMaterialPageControllerTest`, `SecurityConfigTest`, `QuizReviewServiceTest`, `StudentQuizReviewControllerTest`, `QuizReviewBatchRepositoryTest`, `StudentCourseOfferingReadServiceTest`, `StudentCourseOfferingControllerTest` chạy bằng `mvnw.cmd -Dtest=... test -q`. Các test Docker chạy thật trên PostgreSQL container; không bỏ qua.
- PowerShell: parse lối tắt bằng `System.Management.Automation.Language.Parser` sau khi sửa đường dẫn; kiểm tra `git diff --check` cho phạm vi thay đổi.
