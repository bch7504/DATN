# SPEC-41: Khôi phục giáo trình đính kèm phục vụ hỏi đáp slide

Ngày: 08/12/2026. Phạm vi: form tải học liệu Teacher và kiểm thử Frontend. Không thay Java/Python hoặc contract API.

## Hiện trạng và thay đổi

API client và `docs/api-plan.md` đã nhận multipart `supportingFiles` nhưng trang `/teacher/documents/upload` chỉ gửi tệp chính. Khôi phục lựa chọn giáo trình ngay lúc tải `SLIDE_PDF` lên, không thêm bước gắn nguồn sau upload.

- Khung kéo thả PDF có nhãn **Giáo trình/tài liệu hỗ trợ đính kèm (không bắt buộc)**, ghi chú **Tài liệu phục vụ cho hỏi đáp slide**. Giải thích Tutor dùng thêm khi slide chưa đủ thông tin và tài liệu READY được công bố cùng slide vào lớp.
- Chọn 0–10 PDF không rỗng, xem danh sách và bỏ từng tệp. Tổng tệp chính PDF/PPTX và giáo trình tối đa 20 MiB; hiển thị dung lượng, chặn gửi quá giới hạn. Java vẫn kiểm text layer/nội dung tệp.
- Chọn `REFERENCE_PDF` bỏ lựa chọn giáo trình. Khóa các picker/kho/loại khi đang gửi; upload lỗi giữ toàn bộ tệp để thử lại. Upload thành công về kho, chưa tự công bố lớp.
- Hàm `upload(event: FormEvent<HTMLFormElement>): Promise<void>` có contract mô tả input bundle/giới hạn, output điều hướng và lỗi giữ lựa chọn. Gọi `uploadDocument(file,title,materialType,libraryId,supportingFiles)` hiện có; không thêm endpoint hoặc schema mới.
- Khi cập nhật ứng dụng, build mặc định Turbopack trên Windows lỗi tại `globals.css`. Cố định script `build` dùng `next build --webpack`, cùng hướng với script `dev` đã dùng Webpack; không thêm dependency.

## Kiểm tra và bàn giao

- Toàn bộ unit Frontend qua, gồm API client kiểm multipart và lỗi invalid bundle; cập nhật các assertion cũ từng yêu cầu form không có attachments.
- TypeScript, ESLint file form và production build Webpack qua.
- Browser `node tests/browser-navigation.cjs http://127.0.0.1:3000 --teacher-upload-only`: picker, bỏ tệp, đổi loại/xóa selection, quá 10 tệp, tổng quá 20 MiB, actual FormData gửi bởi API client, khóa khi gửi, lỗi giữ tệp/thử lại, về kho và không tràn ngang 390px. Mọi API/tệp dùng fixture, không tải thử lên Supabase.
- Đã khởi động lại giao diện bằng cấu hình hiện có theo quyền người dùng cấp. Không thay dữ liệu tài liệu cũ hoặc tự gắn lại giáo trình cho slide đã tải trước đó.

Phần liên quan đánh dấu/chọn vùng Tutor ở SPEC-40. Không ghi việc biên soạn slide/biểu đồ vào spec này.
