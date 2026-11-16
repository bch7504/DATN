# SPEC-19 — Sửa lỗi sau review: Quiz, PDF và múi giờ lịch

Ngày chốt: 17/11/2026. Sếp yêu cầu sửa từng lỗi, kiểm thử rồi commit riêng trước khi chuyển lỗi tiếp theo. Không review/sửa diagram hoặc `bao_cao`.

## 1. Phạm vi và hiện trạng ban đầu

Review chỉ đọc phát hiện sáu lỗi: truy cập Quiz cá nhân của bạn cùng lớp; đường nộp Quiz lớp đi qua API cá nhân; mất ảnh khi làm Quiz; thiếu kiểm tra trạng thái khóa lớp; raster PDF không có giới hạn cấp phát; và trộn giờ thiết bị với giờ tài khoản khi lập lịch.

Lần này sửa Java, Web và contract tương ứng. Không thay đổi schema DB, thuật toán AI, dữ liệu Supabase, tài khoản hoặc tài liệu người dùng. Không thêm dependency production.

## 2. Kết quả theo từng lỗi

| STT | Thay đổi | Kiểm tra và commit riêng |
|---|---|---|
| 1 | Quiz `creatorRole=STUDENT` luôn yêu cầu đúng chủ sở hữu, kể cả khi gắn vào lớp. Chặn cả nộp/xem kết quả từ lượt làm trái phép đã tồn tại. | Ba ca hồi quy thất bại trước sửa; 26 test liên quan đạt sau sửa. `066759b` |
| 2 | API `/review/attempts/{id}/submit` từ chối Quiz Teacher bằng `403 TEACHER_QUIZ_REQUIRES_ASSIGNMENT`. API bài tập dùng đường chấm riêng để điểm và bài nộp cùng một transaction. | 24 test đạt, gồm chặn đường sai và chấm/lưu qua đúng bài tập. `e522563` |
| 3 | DTO làm/chấm Quiz có ảnh tùy chọn `{id,url,altText}` từ metadata tin cậy. Giữ ảnh qua khôi phục lượt làm; hiển thị ở màn làm Quiz cá nhân, Quiz lớp và xem bài lớp của hai vai trò. | 27 test Java, 8 test Web liên quan, TypeScript và lint đạt. `fca7297` |
| 4 | Bắt đầu/nộp Quiz lớp yêu cầu lớp `ACTIVE`, giống bài tập văn bản. Ảnh Quiz lớp không tải được cho Student khi lớp `LOCKED`; Teacher vẫn xem được ảnh thuộc mình. | 19 test đạt; một test SQL PostgreSQL bị bỏ qua vì Docker không khả dụng. `856f0f5` |
| 5 | Viewer và ảnh Quiz dùng chung raster có giới hạn trước cấp phát: tối đa 4.000.000 pixel, 4096 pixel/cạnh, giảm tỷ lệ đồng đều từ DPI ưu tiên 144 và bật subsampling ảnh nhúng. | 35 test đạt, gồm trang vuông rất lớn, trang dài/xoay, trang thường, input sai và PNG Quiz khổ lớn. `a09924d` |
| 6 | Form tạo/sửa, ngày mặc định, lịch tuần, giờ hiển thị và khoảng API `from/to` đều dùng múi giờ IANA tài khoản. Web chuyển sang UTC trước khi gửi Java; không đổi các instant đã lưu. | 132 test Web đạt; TypeScript và lint kiểm tra source thay đổi. Commit riêng cùng SPEC-19. |

## 3. Contract và hành vi cần giữ

1. Gắn Quiz cá nhân vào lớp chỉ sắp xếp nơi ôn tập, không chia sẻ Quiz hoặc nguồn PDF riêng với bạn cùng lớp.
2. Quiz Teacher chỉ chấm từ bài tập đã giao; một lần chấm hợp lệ lưu đồng thời điểm, bài nộp và learning event trong transaction Java.
3. Ảnh chỉ trả descriptor và URL Java `/api/v1/quiz-images/{id}`. Mỗi lần tải bytes vẫn kiểm quyền; không đưa storage key hoặc URL S3 xuống Web. Quiz không có hình giữ `image=null` và vẫn làm bình thường.
4. API Quiz lớp từ chối lớp không `ACTIVE` bằng `409 COURSE_NOT_ACTIVE`. Tải ảnh từ lớp bị khóa trả `404 QUIZ_IMAGE_NOT_FOUND`; lịch sử/read policy của lớp lưu trữ được giữ cho ảnh.
5. PDF khổ lớn được giảm tỷ lệ trước render; bbox Quiz vẫn chuẩn hóa theo trang. Giới hạn raster không thay thế toàn bộ ngân sách CPU/bộ nhớ hoặc rate limiting của triển khai.
6. `startDate/endDate` vẫn là ngày lịch; thời điểm API vẫn là UTC ISO-8601. Lịch tuần tính hai mốc nửa đêm tại múi giờ tài khoản, kể cả tuần 167/169 giờ do đổi giờ mùa. Giờ mới trùng/không tồn tại được báo lỗi tại form; sửa giờ không đổi giữ instant gốc.

Chi tiết được đồng bộ trong `docs/api-plan.md`; chưa triển khai Google Calendar trong lần này.

## 4. Kiểm tra và giới hạn nghiệm thu

- Java: Maven offline với output riêng `.codex-maven-output/review-quiz-ownership`, dùng fixtures tổng hợp. Các nhóm đã chạy: `QuizAttemptServiceTest`, `QuizAssignmentServiceTest`, `QuizReviewServiceTest`, `StudentQuizReviewControllerTest`, `QuizQuestionImageReaderTest`, `BoundedPdfRendererTest`, `QuizImageMaterializerTest`, `CourseMaterialAccessTest`, `CourseMaterialLibraryServiceTest`.
- Lượt kiểm tra kết hợp sau các bản sửa: 69 test Java, trong đó 68 đạt, 1 bỏ qua do Docker; không có failure/error.
- SQL quyền ảnh: `QuizImageAccessIntegrationTest` dùng PostgreSQL container riêng và Storage giả, không mở Spring/.env hoặc DB ứng dụng. Test được viết nhưng chưa chạy được do Docker không khả dụng; không ghi đã nghiệm thu SQL này.
- Web: `npm test` đạt 132 test; chạy `tsc --noEmit --incremental false` và ESLint cho các source thay đổi. Các test ngày giờ gồm UTC/Tokyo/Los Angeles trên thiết bị, giờ tài khoản Việt Nam/Nepal/New York, DST gap/fold và tuần đổi giờ mùa.
- `git diff --check` kiểm tra trước mỗi commit. Mỗi lỗi có commit riêng trên `develop`; việc commit không đồng nghĩa đã push hoặc runtime đang chạy mã mới.
- Chưa chạy browser E2E, live Supabase, LLM hoặc đọc tài liệu thật. Cần Docker để chạy lại test SQL quyền ảnh và nghiệm thu UI trên runtime sau khi khởi động lại.

## 5. Bàn giao

- Sáu bản sửa mã đã được tách theo lỗi. Sau khi có Docker, chạy `QuizImageAccessIntegrationTest` rồi kiểm tra thao tác làm/nộp và tải ảnh trước/sau khi khóa lớp.
- Khởi động lại Backend/Web bằng cấu hình triển khai hiện có trước khi nghiệm thu giao diện thật. Không tự đổi DB hoặc tạo lại dữ liệu mẫu để kiểm tra.
