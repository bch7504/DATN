# Plan and Calendar

Study Plan, task, deadline, duration, status và calendar projection. Form thêm lịch có nhãn lớp tùy chọn khi Java trả về lớp sinh viên đã được duyệt. Nhãn được lưu trong mô tả lịch; không phải liên kết `courseOfferingId` hay kiểm tra quyền lớp khi lưu lịch.

Bài tập giáo viên đã công bố của các lớp `APPROVED` được chiếu từ API Student Assignments vào lịch tuần và danh sách nhiệm vụ, kể cả khi chưa có kế hoạch cá nhân. Thời điểm bắt đầu là lúc tạo bài, hạn do giáo viên đặt; bản nháp không xuất hiện. Mục này chỉ xem và dẫn tới trang nộp bài, trạng thái lấy từ bài nộp thật, không thể sửa/xóa/đánh dấu bằng API task cá nhân. Student vẫn có thể tự thêm nhiệm vụ riêng.

Các form dùng route riêng: `/plan/new`, `/plan/{planId}/edit`, `/plan/{planId}/items/new?type=TASK|STUDY_SESSION&date=YYYY-MM-DD` và `/plan/{planId}/items/{itemId}/edit`. Lưu xong quay về `/plan?planId=...&date=...`, khôi phục đúng kế hoạch và tuần trên lịch khi tải lại. Lịch và danh sách nhiệm vụ dùng chung dữ liệu tuần; chỉ phần danh sách có nút sửa/xóa/hoàn thành.

Form tạo/sửa kế hoạch cho chọn ngày bắt đầu và ngày kết thúc. Form thêm lịch/nhiệm vụ hiển thị khoảng ngày kế hoạch; nếu thời gian vượt phạm vi, Student phải chủ động bấm mở rộng kế hoạch trước khi lưu item. Mở rộng chỉ nới phạm vi, giữ nội dung đang nhập và tải lại metadata kế hoạch trước khi PUT để giữ các trường hiện tại. Phạm vi được tính theo `timeZone` tài khoản từ `/me`, mặc định dùng múi giờ thiết bị nếu response cũ chưa có trường này. Java tiếp tục kiểm tra thời gian, quyền sở hữu và xung đột; frontend không tự sửa kế hoạch chỉ vì người dùng đổi ô nhập thời gian.

Bảng lịch tuần được đặt trước. Khu vực `Chọn kế hoạch cá nhân` nằm ngay dưới bảng lịch và hiển thị nhiều kế hoạch dưới dạng thẻ lựa chọn. Student có thể đổi kế hoạch đang xem, sửa tên/ngày, lưu trữ hoặc tạo kế hoạch khác; mọi thao tác tiếp tục dùng Java API.
Kế hoạch đang chọn xuất hiện trên từng ngày từ `startDate` đến `endDate` (gồm cả hai đầu mốc); lịch/nhiệm vụ cá nhân lọc theo kế hoạch đang chọn. Bài tập giảng viên vẫn hiển thị độc lập trong lịch tuần, với nền tím; kế hoạch và lịch cá nhân dùng nền xanh dương. Trạng thái chưa nộp là chữ đỏ, đã nộp là chữ xanh lá.
