# Admin routes

Dashboard, tài khoản và quyền AI, Subject/Semester, Course Offering monitoring,
feedback, audit và settings. Admin tạo Teacher với một môn phụ trách; không có màn
quản trị vector hoặc đọc nội dung học riêng tư. Admin không hiển thị thanh học kỳ
Student/Teacher. Xem SPEC-34 trong docs/specs.

Khu vực Admin không dùng fixture hoặc số liệu hard-code. Dashboard, người dùng, danh mục, giám sát lớp, phản hồi, nhật ký và cài đặt đều gọi public Java `/api/v1/admin/**`. Các danh sách phân trang theo response của Backend; lỗi API hiển thị rõ ràng và thao tác xóa/khóa/lưu trữ/cài đặt có xác nhận trong ứng dụng.

Tên trang đã có ở thanh điều hướng. AdminHeader chỉ giữ tiêu đề semantic cho trình
đọc màn hình và các nút thao tác; không lặp tiêu đề/mô tả giới thiệu trong nội dung.
Danh mục môn/học kỳ bỏ thêm dòng chú thích chung phía trên bảng, giữ nút Thêm.

Nút dùng chung hiển thị `inline-flex`, giữ nhãn một dòng để khung liên kết có đúng
chiều cao trong luồng trang. Nút quay lại không chồng tiêu đề; trạng thái bảng không
bị bẻ dòng. Trang tài khoản cuộn ngang trong bảng, email dài không đẩy tràn màn hình
và email trùng username không hiển thị hai lần. Không đổi API hoặc quyền nghiệp vụ.

Kiểm tra tám màn form/chi tiết (tài khoản, tạo Teacher, phản hồi, lớp, thêm/sửa môn
và học kỳ) ở 1440/1024/390px bằng `--admin-layout-only` trong browser runner.

Nhãn vai trò, trạng thái, loại phản hồi và các mã nhật ký đã biết được dịch qua
`adminLabel` dùng chung; giá trị enum gửi tới Java giữ nguyên. Bộ lọc hiển thị Sinh
viên/Giảng viên/Quản trị viên, Đang hoạt động/Đã khóa; menu dùng Nhật ký hệ thống.
