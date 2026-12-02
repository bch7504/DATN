# Frontend library

Java API client, auth session, query keys, formatter và helpers. Không chứa Python/vector/storage client.

`teacherApi.getEnrollments(offeringId?, knownOfferings?)` nhận tùy chọn metadata lớp đã tải để tránh đọc danh sách lớp hai lần trong cùng luồng. Nếu không truyền, client tự lấy như trước; Java vẫn kiểm quyền ở mỗi request. Không thêm cache quyền/tài liệu hoặc dependency để đổi lấy tốc độ.
- `quizApi.createDraft` nhận tùy chọn AbortSignal và khóa idempotency do màn tạo giữ trong bộ nhớ. Hủy chỉ dừng chờ ở browser; retry cùng payload dùng cùng khóa, không tự replay POST khi lỗi mạng. Kết quả thiếu ID/trạng thái/câu hỏi bị từ chối thay vì điều hướng tới bản nháp không hợp lệ.
