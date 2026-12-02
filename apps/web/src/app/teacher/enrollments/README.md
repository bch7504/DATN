# Teacher Enrollment Management

Owner xem request `PENDING`, approve/reject và xem danh sách Student approved.

Mỗi lượt tải lấy metadata lớp một lần rồi dùng lại khi đọc enrollment; không gọi lại danh sách lớp bên trong `getEnrollments`. API Java vẫn kiểm quyền từng lớp.

