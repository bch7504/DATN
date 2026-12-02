# Teacher Course Offerings

Teacher tự nhập môn và gửi yêu cầu mở lớp theo học kỳ; theo dõi Chờ duyệt/Đã duyệt/Từ chối ngay trong Lớp học phần. Admin chuẩn hóa và duyệt trước khi lớp hoạt động. Mã tham gia và các thao tác quản lý chỉ có ở lớp đã mở.

Danh sách lớp hiện ngay sau API lớp; thống kê ghi danh tải tiếp ở nền. Dùng lại metadata lớp đã nhận khi gọi `getEnrollments`, tránh gọi lại cùng danh sách lớp chỉ để gắn mã/tên cho enrollment. Không cache kết quả quyền hoặc dữ liệu lớp qua các lần đăng nhập.

