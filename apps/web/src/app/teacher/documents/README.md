# Teacher Resource Library

`/teacher/documents` là trang tổng quan kho chung của Teacher và chỉ hiển thị thẻ kho/lớp. Mỗi Teacher luôn có một kho `DEFAULT` tên **Tài liệu tải lên**; upload không chọn kho khác sẽ tự vào kho này. Teacher tự tạo/xóa kho theo môn học hoặc kho không gắn môn; xóa kho chỉ xóa cách phân loại và không xóa tài nguyên gốc. Mỗi kho có thể chứa liên kết tới Course Material PDF, Quiz do Teacher sinh và bài tập thuộc Teacher.

- `/teacher/documents/libraries/{libraryId}` mở nội dung và thao tác của đúng một kho; trang tổng quan không hiển thị nội dung kho ở bên ngoài.
- `/teacher/documents/upload` tải PDF/PPTX vào kho đang chọn hoặc kho **Tài liệu tải lên**; Java chuẩn hóa PPTX thành PDF.
  Với `SLIDE_PDF`, form có khung kéo thả 0–10 giáo trình PDF đính kèm, danh sách tệp có thể bỏ và tổng dung lượng tối đa 20 MiB cho cả bộ. Đổi sang `REFERENCE_PDF` bỏ lựa chọn đính kèm; lỗi tải giữ các tệp để thử lại. Dùng multipart `supportingFiles` của API hiện có; không thêm bước chọn giáo trình sau upload.
- Kho lớp có route chính `/teacher/course-offerings/{offeringId}/materials` dưới **Lớp học phần**; `/teacher/documents/{offeringId}` cũ chỉ redirect tới đây.
- `/{offeringId}/upload` cũ chỉ redirect tới form tải lên kho Teacher, không tự công bố.
- `/publications/{documentId}` đã bỏ màn chỉnh công bố; link cũ có `offeringId` redirect tới kho lớp, không có đích thì về kho Teacher. Không ghi dữ liệu khi chuyển hướng.
- Kho lớp có tiêu đề **Kho tài liệu lớp**, dưới hiện gọn **Lớp {mã lớp} · {tên lớp}** để phân biệt các nhóm cùng môn; không có nhãn khu vực, khung thông tin lớn/trạng thái/học kỳ/thống kê, nút Danh sách lớp phụ hoặc dòng công bố lặp trên mỗi tài liệu. Giữ thêm từ kho, mở/tải và gỡ khỏi lớp; Java vẫn quản lý publication qua API hiện có.
- `DELETE /api/v1/teacher/documents/{documentId}` xóa học liệu gốc an toàn: thu hồi publication/vector, bỏ liên kết kho, xóa mềm metadata và dọn object sau commit.

Đưa tài liệu, Quiz hoặc bài tập vào kho cá nhân không tự công bố, không tự giao bài và không đổi vòng đời Java của tài nguyên. Chỉ thao tác `Thêm vào lớp` mới tạo publication để tài liệu xuất hiện trong kho lớp; cùng một tài liệu có thể nằm trong nhiều kho lớp mà không sao chép tệp. Teacher không có chatbot cá nhân hoặc AI Tutor; Teacher Quiz Studio vẫn là màn riêng và có thao tác lưu Quiz vào một kho đã chọn.

Teacher Quiz Studio không mặc định nguồn. Sau khi chọn lớp sử dụng Quiz, Teacher chọn nguồn trong lớp hoặc kho giảng viên rồi chủ động chọn từ 1 đến 10 `SLIDE_PDF` đã `READY`. Nguồn trong kho có thể chưa được công bố vào lớp. Khi chọn nhiều tài liệu, khoảng trang áp dụng chung phải hợp lệ với mọi tài liệu được chọn.
