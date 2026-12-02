# Auth routes

Login, đăng ký Sinh viên qua email `@stu.ptit.edu.vn` và OTP, refresh/session recovery và route guard cho ba role. Trang đăng ký chỉ chuyển sang đăng nhập sau khi mã 6 chữ số được xác minh; gửi lại mã theo thời gian chờ do Java trả về.

Khi request có quyền trả `401`, API client gọi `/auth/refresh` bằng refresh cookie (không gửi bearer token cũ), gộp các request đồng thời thành một lần xoay token rồi thử lại từng request đúng một lần. `401` của form đăng nhập/đăng ký không kích hoạt refresh. Nếu Java từ chối refresh, frontend xóa phiên và chuyển về đăng nhập; lỗi mạng hoặc lỗi server tạm thời không được xem là hết hạn phiên. Thời gian sống tối đa vẫn do Java và refresh cookie quyết định.

Các tab cùng trình duyệt dùng chung cookie đăng nhập. Sau đăng nhập/đăng xuất, Web phát một dấu thay đổi ngẫu nhiên qua localStorage; không lưu tài khoản, vai trò hay token ở đó. Tab nhận dấu, trở lại được focus/hiển thị, hoặc gặp lỗi `403 FORBIDDEN` sẽ xác minh phiên qua Java `/me`. Nếu tài khoản hoặc vai trò đã đổi, Web tải lại trang tổng quan đúng vai trò để xóa trạng thái của tài khoản trước; phiên không còn hợp lệ đưa về đăng nhập. Không tự gửi lại thao tác bị từ chối và không đăng xuất chỉ vì lỗi mạng/5xx khi kiểm tra lại. Đây là đồng bộ phiên chung, không phải đăng nhập độc lập theo tab.
