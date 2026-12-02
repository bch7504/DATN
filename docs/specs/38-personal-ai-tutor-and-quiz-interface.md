# SPEC-38 — Giao diện hỏi đáp, AI Tutor và duyệt Quiz

Ngày chốt: 02/12/2026.

## Mục tiêu và hiện trạng ban đầu

Hoàn thiện nhóm giao diện AI đang được chỉnh trong lần thực hiện này: tài liệu không hiện
khi lịch sử hội thoại tải chậm, mã chunk/Markdown lộ trong câu trả lời, trích đoạn PDF khó đọc,
câu hỏi Tutor chưa xuất hiện ngay và trang Quiz cuộn cả trang, luôn lộ đáp án cùng nguồn.

## Thay đổi hệ thống và luồng

- Khung các màn chức năng dùng toàn bộ vùng nội dung sau sidebar, bỏ giới hạn chiều rộng
  và padding lặp ở main con. Khung hỏi đáp cá nhân và tạo/duyệt Quiz vừa viewport;
  nội dung cuộn trong khung, không kéo theo tiêu đề và thanh điều hướng.
- Hỏi đáp cá nhân có cột phiên mới/lịch sử bên trái, tin nhắn ở giữa, chọn nguồn bên phải.
  PDF tải độc lập với lịch sử. Lịch sử chờ nền với nhãn **Đang tải lịch sử hội thoại…**;
  tự thử lại lỗi tạm thời, không dừng do chờ quá 15 giây. Kết quả đến muộn không xóa phiên mới.
  Mobile mở lịch sử/nguồn bằng nút riêng trong khung.
- Dừng trả lời hủy chờ ở browser, giữ khả năng nhập/gửi tiếp và bỏ phản hồi cũ.
  Không tuyên bố đã hủy tác vụ trên Java/Python.
- Câu trả lời hiển thị Markdown và công thức an toàn, ẩn các dạng mã chunk trong nội dung.
  Trích đoạn mở rộng hơn, chia đoạn, nối khoảng trắng trong các âm tiết tiếng Việt đã biết
  và bỏ nguyên khối lặp trùng xác nhận được. Có phần xem nguyên văn; không sửa PDF/index,
  không đoán lại công thức hoặc chữ bị mất từ bước trích xuất.
- AI Tutor hiển thị câu hỏi ngay khi gửi, ẩn hướng dẫn sau lượt hỏi đầu; mỗi phản hồi gắn
  đúng câu hỏi và trang lúc gửi. Lịch sử tải muộn, chuyển trang và lỗi không xóa câu đang hỏi.
  Câu trả lời dùng cùng renderer Markdown/công thức; vẫn có các chip nguồn có cấu trúc.
- Form sinh Quiz chỉ gửi một yêu cầu đang chờ, khóa prompt/PDF đã chọn và hiện trạng thái
  xử lý cho đến khi Java trả kết quả. **Dừng chờ** không cam kết hủy sinh phía server.
  Thử lại cùng payload trong màn hiện tại giữ khóa idempotency; thay đổi payload tạo khóa mới.
- Bản nháp Quiz hiện câu hỏi và 4 lựa chọn trung tính. Dưới từng câu là mục
  **Đáp án và giải thích**, đóng mặc định; mở ra hiện đáp án đúng và lý do chọn.
  Không trình bày nguồn trích dẫn tại màn bản nháp Student. Citation vẫn được Java/Python
  kiểm tra và lưu để bảo đảm grounding, không đổi lifecycle chấp nhận Quiz.
- Danh sách lớp Teacher hiển thị trước khi tải số ghi danh; dùng lại metadata lớp đã tải,
  tránh gọi lại danh sách lớp. Dashboard Student tải lớp độc lập với mục tiêu/streak.

## Contract và phạm vi mã

Frontend và tài liệu thay đổi; đã đọc/đối chiếu Java/Python trong luồng sinh Quiz theo
quyền người dùng cấp. Không thay implementation Backend/AI, migration hoặc cấu hình thật.

- `quizApi.createDraft(req, options = {}): Promise<QuizDraft>`: `req` gồm 1–10 PDF owner
  duy nhất và prompt trim 1–500 ký tự. `options` có `signal?: AbortSignal` và
  `idempotencyKey?: string`; mặc định tạo key nếu caller không cấp. Trả bản nháp Java
  hoặc kết quả job cũ được chuẩn hóa. Input lỗi, HTTP lỗi, response thiếu ID/trạng thái/câu hỏi
  hợp lệ gây lỗi client; abort chỉ dừng chờ, không tự replay POST.
- Payload, endpoint và DTO Java–Python giữ nguyên. Java sinh đồng bộ, Python truy xuất
  bằng chứng rồi sinh/kiểm tra Quiz; ảnh chụp trạng thái đang chờ không đủ để kết luận request
  thật đang lỗi. Chưa đo lại thời gian model/database trên yêu cầu thật của người dùng.
- File chính: Quiz create/draft pages, AppShell, Personal Document Assistant và renderer,
  Slide Viewer/Tutor, Dashboard Student, danh sách lớp/ghi danh Teacher, API client và test Web.
  Contract trình bày/cancel được ghi trong `docs/api-plan.md`.

## Kiểm tra và bàn giao

- `npm test`: 171 test đạt; TypeScript `--noEmit` đạt.
- ESLint các file Quiz create/draft, AppShell và API client: đạt.
- Chrome `--quiz-generation-only`: chặn gửi trùng, khóa input, dừng chờ, giữ key khi thử lại,
  payload mới có key mới, giữ input khi lỗi, chuyển tới bản nháp, ẩn nguồn, đóng/mở đáp án
  và lý do chọn; 12 câu có thanh cuộn nội bộ ở 1366px và 390px. API/Quiz hoàn toàn tổng hợp.
- Chrome `--personal-ai-only` sau khi dùng chung cơ chế cố định viewport với Quiz: đạt;
  lịch sử tiếp tục tải khi chat, thử lại/gộp dữ liệu muộn, dừng trả lời, trích đoạn và mobile.
- Các kiểm tra trước trong cùng đợt: `--slide-tutor-only` xác nhận câu hỏi chờ, lịch sử muộn,
  công thức De Morgan, lỗi và reload; `--loading-performance-only` xác nhận tải lớp độc lập
  và không gọi lặp metadata; các màn rộng đã được kiểm tra bằng fixture.

Không gọi model bằng tài liệu thật, không đọc cấu hình bí mật hoặc thay dữ liệu Supabase
trong bước nghiệm thu này. Không cam kết tăng tốc model từ thay đổi trình bày. Cần đo request
thật riêng nếu vẫn chờ bất thường; không suy luận lỗi server từ nút đang sinh. Bàn giao
toàn bộ thay đổi Frontend, kiểm thử và tài liệu liên quan lên nhánh `develop` theo yêu cầu.
