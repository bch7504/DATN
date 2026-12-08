# Course Offering Monitoring

Admin xem yêu cầu mở lớp ngay trong Lớp học phần, chọn môn chuẩn có sẵn hoặc chuẩn hóa mã/tên/tín chỉ được đề xuất rồi duyệt; từ chối cần lý do. Java tạo lớp cho đúng Teacher trong một transaction và ghi audit. Phần lớp đang hoạt động vẫn có giám sát, khóa và lưu trữ.

Danh sách và chi tiết có **Xóa lớp**, áp dụng cả lớp đã lưu trữ/khóa. Cần xác nhận
trước DELETE; chỉ 204 mới đóng dialog và tải lại/trở về danh sách. Lỗi giữ dialog.
Đây là xóa mềm: lớp biến mất khỏi các vai trò, mã tham gia tắt; bài nộp, điểm, Note
và tài liệu gốc Teacher vẫn được giữ. Xem SPEC-36, không nhầm Xóa với Lưu trữ.

Thanh điều hướng và tiêu đề chi tiết dùng **Lớp {mã lớp}** từ API đã tải; không có nút Danh sách lớp lặp trong nội dung. Metadata không được dùng lại cho lớp khác khi chuyển route.

