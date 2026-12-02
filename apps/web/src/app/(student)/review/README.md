# Ôn tập và quản lý Quiz

Student chọn Course Offering hoặc Quiz cá nhân, tạo Quiz từ Personal Documents bằng prompt tự do, review/regenerate, chọn nơi lưu khi accept, làm Quiz `READY`, xem câu sai kèm citation và so sánh lịch sử attempt.

Frontend không tự chấm điểm; kết quả submit lấy từ Java public API.

Form `/quiz/create` và màn bản nháp giữ khung trong một viewport, cuộn nội dung bên trong.
Trong khi Java/Python sinh Quiz, khóa prompt và PDF đã chọn, chặn gửi trùng và hiện trạng thái xử lý.
**Dừng chờ** chỉ hủy chờ ở browser; server có thể tiếp tục. Thử lại cùng payload trong màn hiện tại
giữ khóa idempotency, thay đổi yêu cầu tạo khóa mới. Không lưu prompt/khóa vào browser storage.

Bản nháp hiển thị câu hỏi và bốn lựa chọn trung tính. Mục **Đáp án và giải thích** dưới từng câu
đóng mặc định; mở ra để xem đáp án đúng và lý do chọn, hỗ trợ Markdown/công thức.
Không hiển thị trích nguồn trong màn này; Java vẫn lưu và kiểm tra citation cho Quiz từ PDF.
