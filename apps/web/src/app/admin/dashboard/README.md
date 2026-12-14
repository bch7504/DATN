# Admin dashboard

User, role, Subject, Semester và Course Offering operational overview.

Nội dung chính là biểu đồ token đầu vào/đầu ra và token theo model từ Java
`/admin/ai-usage`, có bộ lọc ngày và nguồn LOCAL/OPENROUTER. Chi phí hiển thị cùng
thống kê. Phần vận hành phía dưới dùng biểu đồ vòng cơ cấu người dùng và biểu đồ
thanh các chỉ số lớp/học liệu/yêu cầu/phản hồi, không có phím tắt. Dữ liệu lấy cùng
response `/admin/dashboard`, không gọi thêm API. Mặc định xem 30 ngày OpenRouter đã
hoàn tất; có thể chọn nguồn ghi nhận trong hệ thống để xem hôm nay. Biểu đồ có nhãn
truy cập được, giữ rõ các giá trị 0 và thích ứng mobile. Thống kê AI chỉ đặt ở
Dashboard; trang Cấu hình không còn phần theo dõi token/chi phí.
