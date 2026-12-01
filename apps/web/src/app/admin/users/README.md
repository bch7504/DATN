# Users and roles

Admin lọc danh sách, cập nhật trạng thái và cấp/thu hồi quyền AI cho Student/Teacher
qua Java. Role chỉ đọc; không nâng Student thành Teacher bằng chỉnh sửa.

`/admin/users/new` tạo Teacher với họ tên, email làm tên đăng nhập, mật khẩu ban đầu,
một môn ACTIVE và checkbox quyền AI (mặc định chưa cấp). Form có bố cục hai cột
trên desktop, một cột trên điện thoại, nút hiện/ẩn mật khẩu và thông báo sau khi lưu.

Danh sách có cột Quyền AI; `/admin/users/{id}/edit` bật/tắt quyền. Java kiểm DB ở
mỗi yêu cầu AI; thay đổi không đăng xuất và không cấm xem tài liệu/làm bài đã có.
Xem [SPEC-34](../../../../../../docs/specs/34-admin-ai-access-and-teacher-form.md).

Bảng có vùng cuộn ngang riêng khi màn hình hẹp. Nhãn trạng thái, quyền AI, ngày tạo
và nút Chỉnh sửa giữ trên một dòng; tên/môn/email dài được ngắt trong cột của chúng.
Email trùng username chỉ hiển thị một lần. Kiểm tra responsive bằng Chrome fixture
`node tests/browser-navigation.cjs http://127.0.0.1:3000 --admin-users-only`.
