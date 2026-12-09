# Student dashboard

Tiến độ tổng quan, Study Streak, Daily Goal, việc cần làm, lịch học gần và Quiz cần duyệt. Java trả actual/phần trăm; client chỉ gửi target khi Student chỉnh mục tiêu.

Tổng môn và lớp lấy từ `GET /student/course-offerings` (Java chỉ trả enrollment
APPROVED), giữ các lớp ACTIVE và đếm môn duy nhất theo subjectId. Không đọc danh mục
môn/học kỳ dùng chung để suy ra môn của Student. Tài khoản chưa có lớp được duyệt
hiện 0 môn/0 lớp và hướng dẫn nhập mã lớp; nhiều nhóm cùng môn chỉ đếm một môn.
API lớp lỗi hiển thị chưa tải được, không giả thành 0 lớp. Mục tiêu và chuỗi ngày
học vẫn được tải độc lập. Không có thanh học kỳ chung trên Student/Teacher.

Danh sách lớp được hiển thị ngay khi API lớp trả về, không chờ API mục tiêu ngày
hoặc chuỗi ngày học. Các thống kê phụ có trạng thái đang tải riêng và tự cập nhật;
lỗi/thời gian chờ của chúng không khóa Dashboard.

Số học liệu ở thẻ tổng và từng lớp lấy từ danh sách publication hiện hành của
`GET /student/materials`, cùng nguồn với trang lớp. Dùng `countMaterialsByOffering`
để đếm mỗi PDF một lần trong từng lớp, gồm slide, giáo trình đính kèm và PDF tham
khảo. Tổng chỉ cộng các lớp ACTIVE đang tham gia. Không dùng `materialsCount` tùy
chọn của DTO lớp làm nguồn đếm. Trong khi tải hiện đang tải, khi API lỗi hiện
chưa tải được. Tải học liệu riêng sau danh sách lớp nên không chặn mở lớp.

Kiểm tra: `node tests/browser-navigation.cjs http://127.0.0.1:3000 --student-dashboard-only`
dùng fixtures mới/chung môn/lưu trữ/lỗi; không đọc hoặc ghi dữ liệu thật.
