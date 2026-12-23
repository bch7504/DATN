# StudyFlow — API Plan

Kho Ôn tập theo lớp chỉ trả Quiz `creatorRole=STUDENT`, `createdBy` bằng Student đăng nhập và `status=READY`. Bộ lọc áp dụng đồng nhất cho danh sách, thống kê và câu sai; mọi truy vấn theo lớp phải kiểm enrollment `APPROVED`. Quiz Teacher không thuộc kho cá nhân.

> Contract mở rộng đang triển khai: [Quiz Assignment và Trí tuệ tài liệu](quiz-assignment-document-intelligence-plan.md), mục 5. Q1–Q4 và D4 đã được đưa vào source. HTTP E2E đã xác nhận Teacher sinh/công bố Quiz AI, gắn Assignment, Student làm/nộp và Teacher đọc điểm/tỷ lệ sai; browser E2E, provider thật và các mốc Document Intelligence còn lại vẫn đang tiếp tục.

Contract mục tiêu theo Flow MVP v1.0. Browser chỉ gọi Java tại `/api/v1`; Python chỉ mở `/internal/v1` cho Java.

### Cấu hình triển khai Supabase — 16/11/2026

Không đổi schema request/response public hoặc internal. `STORAGE_ENDPOINT` phía server hỗ trợ HTTPS
có path prefix như `/storage/v1/s3`. `signedUrl` trong request index vẫn phải cùng scheme/host/port,
nằm trong prefix cấu hình và không chứa traversal; redirect vẫn bị chặn. Sai URL trả
`422 INVALID_SIGNED_URL` theo envelope hiện có. Java giữ nguyên kiểm quyền, ký URL ngắn hạn;
không đưa database/S3 credentials xuống Next.js. Runtime dùng role riêng cho `app` và `ai`.

## 1. Quy ước chung

- Role: `STUDENT|TEACHER|ADMIN`.
- Session: access token ngắn hạn; refresh token rotation trong cookie HttpOnly/Secure/SameSite.
- JSON camelCase; time ISO-8601 UTC; ID opaque UUID/string.
- List: `{items,page,size,totalItems,totalPages}`; `size <= 100`.
- Java kiểm role, Teacher ownership, enrollment, document ownership và publication tại application service.
- Không trả storage key, join-code hash, service token, prompt nội bộ hoặc provider payload.
- Error envelope:
- Phương thức HTTP không được hỗ trợ trên route đang có trả `405 METHOD_NOT_ALLOWED`, error envelope chuẩn và header `Allow`; gồm PUT sửa nguồn Tutor cũ đã loại bỏ.
- Thiếu query parameter bắt buộc trả `422 VALIDATION_FAILED` với tên trường trong `details`, không trả 500.

```json
{
  "code": "ENROLLMENT_REQUIRED",
  "message": "Bạn chưa được duyệt vào lớp học phần",
  "details": [],
  "traceId": "req_..."
}
```

### Bổ sung 13/11/2026 — Quản lý tài liệu trong kho giảng viên

- `PATCH /api/v1/teacher/documents/{id}` nhận `{title:1..200 ký tự}` → `204`. Chỉ owner, tài liệu chưa xóa; đổi tên hiển thị ở mọi kho/lớp, không đổi tệp gốc, version hoặc index. Lỗi `401|403|404|422 INVALID_TITLE`.
- `DELETE /api/v1/teacher/documents/{id}` giữ contract hiện có: xóa tài liệu gốc, thu hồi công bố, gỡ mọi kho và deindex an toàn; FE xác nhận rõ trước khi gọi. Phân biệt với **Bỏ khỏi kho** vốn chỉ xóa liên kết.
- `POST /api/v1/teacher/resource-libraries/{sourceLibraryId}/move-documents` nhận `{targetLibraryId,documentIds:[1..100 UUID không trùng]}` → `204`. Source và target phải khác nhau, cùng owner và chưa bị xóa; mọi document phải thuộc owner và có trong source. Java kiểm toàn bộ rồi chuyển reference trong một transaction, không sao chép PDF, không đổi publication/index/Tutor attachment. Nếu target đã có reference thì giữ đúng một reference; source không còn document đã chuyển. Lỗi `404 RESOURCE_NOT_FOUND`, `409 INVALID_MOVE_DESTINATION`, `422 INVALID_DOCUMENT_SELECTION`, envelope auth chuẩn. Không tự chuyển giáo trình chưa được chọn.
- Thanh tìm kiếm trong chi tiết kho lọc tên tài liệu và tên tệp trên dữ liệu Java đã trả; chọn tất cả chỉ chọn kết quả đang hiển thị, ẩn bớt kết quả không xóa dữ liệu.

### Bổ sung 13/11/2026 — Yêu cầu mở lớp và Admin duyệt

- `POST /api/v1/teacher/course-opening-requests`: `{subjectCode,subjectName,credits:1..30,semesterId,code,name?}` → `201 OpeningRequest`, trạng thái `PENDING`. Thông tin môn phải đúng môn Admin đã phân công theo SPEC-13; không tự nhập môn khác, không giới hạn danh mục hệ thống ở bảy môn local. Mã môn/mã lớp tối đa 50 ký tự chữ/số/dấu chấm/gạch nối/gạch dưới; tên tối đa 255 ký tự. Học kỳ phải ACTIVE và cho phép mở lớp. Không tạo Subject, lớp hoặc mã tham gia ở bước này.
- `GET /api/v1/teacher/course-opening-requests?page=0&size=20`: chỉ yêu cầu của Teacher hiện tại; `200 {items,page,size,totalItems,totalPages}`.
- `GET /api/v1/admin/course-opening-requests?status=PENDING&page=0&size=20`: Admin xem và lọc `PENDING|APPROVED|REJECTED`; bỏ status trả tất cả. Cùng page schema; size 1..100.
- `POST /api/v1/admin/course-opening-requests/{id}/approve`: `{subjectId?,subjectCode?,subjectName?,credits?}`. Admin duyệt đúng môn ACTIVE đã phân công cho Teacher; mọi trường môn nếu gửi phải khớp môn này, khác môn trả `403 TEACHER_SUBJECT_MISMATCH`. Không tạo/chuyển môn trong bước duyệt. Trong một transaction: khóa yêu cầu PENDING, kiểm Teacher còn ACTIVE/TEACHER và học kỳ còn mở, tạo lớp cho đúng Teacher, ghi APPROVED và audit. Trả `200 OpeningRequest` có courseOfferingId; không trả mã tham gia cho Admin. Teacher vào lớp để tạo/lấy mã tham gia bằng chức năng hiện có.
- `POST /api/v1/admin/course-opening-requests/{id}/reject`: `{reason:1..1000 ký tự}` → `200 OpeningRequest` REJECTED, không tạo môn/lớp/mã tham gia.
- `OpeningRequest`: `{id,teacherId,teacherName,subjectCode,subjectName,credits,semesterId,semesterName,code,name,status,courseOfferingId:null|UUID,decisionReason:null|string,createdAt,decidedAt:null|ISO8601}`. Không có joinCode ở yêu cầu.
- Lỗi envelope chuẩn: `401|403`, `404 OPENING_REQUEST_NOT_FOUND|SUBJECT_NOT_FOUND|SEMESTER_NOT_FOUND`, `409 OPENING_REQUEST_ALREADY_REVIEWED|DUPLICATE_OPENING_REQUEST|SUBJECT_DETAILS_CONFLICT|TEACHER_NOT_ACTIVE|SEMESTER_NOT_ACTIVE|COURSE_CODE_EXISTS`, `422 VALIDATION_FAILED|INVALID_OPENING_REQUEST|INVALID_PAGE|INVALID_FILTER`. Duyệt lặp/đồng thời chỉ tạo tối đa một lớp; yêu cầu chưa duyệt không xuất hiện trong API lớp/học liệu Student. Lớp đã hoạt động trước thay đổi được giữ nguyên.

## 2. Auth và profile

### Định danh đầy đủ — SPEC-16, 16/11/2026

`username` lưu cho `STUDENT` và `TEACHER` bằng email đầy đủ của tài khoản, tối đa 254 ký tự.
Student đăng ký sau OTP và Teacher do Admin tạo mới đều theo quy tắc này; V33 chuẩn hóa tài khoản
hiện có, giữ ID/email/password/role và mọi tham chiếu, thu hồi refresh token của tài khoản đổi tên.
Admin giữ username cũ. Login vẫn nhận `{identifier,password}` và tra email/username đã lưu,
không tự nối đuôi vào tên ngắn. Không đổi HTTP status/error envelope của login.

Đăng ký Student kiểm chính xác miền `stu.ptit.edu.vn` (hoặc miền được cấu hình), kể cả verify/resend;
sai miền trả `422 EMAIL_DOMAIN_NOT_ALLOWED`. Không áp miền Student này cho Teacher/Admin khi login.
Email Teacher do Admin cung cấp được kiểm định dạng, độ dài và trùng định danh; không thêm chính sách
bắt buộc miền Teacher mới trong lần này. Các tài khoản demo Teacher A–G có email `@ptit.edu.vn`.

| Method | Endpoint | Contract |
|---|---|---|
| POST | `/api/v1/auth/register` | `{displayName,email,password}`; chỉ nhận đúng miền email tổ chức đã cấu hình; gửi OTP và trả `{status,expiresAt,resendAvailableAt}`; `202`, `403 REGISTRATION_DISABLED`, `409`, `422`, `429` |
| POST | `/api/v1/auth/verify-registration` | `{email,verificationCode}`; OTP gồm 6 chữ số; tạo tài khoản `STUDENT` sau khi xác minh; `204`, `409`, `410`, `422`, `429` |
| POST | `/api/v1/auth/resend-verification` | `{email}`; thay OTP cũ sau thời gian chờ và trả thời hạn mới; `202`, `409`, `422`, `429` |
| POST | `/api/v1/auth/login` | `{identifier,password}`; `204` + session cookie; `401|403` |
| POST | `/api/v1/auth/refresh` | Rotate refresh token; `204|401` |
| POST | `/api/v1/auth/logout` | Revoke idempotent; `204` |
| GET | `/api/v1/me` | Trả `{id,displayName,email,username,timeZone,role}` của tài khoản `ACTIVE`; `200`, `401`, `403` |
| PATCH | `/api/v1/me` | Nhận `{displayName?,timeZone?}` và trả profile đã cập nhật; không nhận email/username/role/status; `200`, `401`, `403`, `422` |

Luồng đăng ký chưa tạo người dùng ngay. Hệ thống lưu tạm hash của mật khẩu và OTP; OTP có hiệu lực 10 phút, chỉ được yêu cầu gửi lại sau 60 giây và tối đa 5 lần nhập sai cho mỗi mã. So khớp miền email không phân biệt chữ hoa/thường nhưng phải khớp chính xác miền đã cấu hình, không chấp nhận miền con. Admin tắt `registrationEnabled` thì lượt bắt đầu đăng ký mới trả `403 REGISTRATION_DISABLED`; OTP đang chờ vẫn có thể xác minh.

Response `202` của register/resend:

```json
{
  "status": "VERIFICATION_REQUIRED",
  "expiresAt": "2026-10-13T08:10:00Z",
  "resendAvailableAt": "2026-10-13T08:01:00Z"
}
```

Các lỗi auth dùng error envelope chung: `VALIDATION_FAILED`, `EMAIL_DOMAIN_NOT_ALLOWED`, `ACCOUNT_ALREADY_EXISTS`, `REGISTRATION_NOT_PENDING`, `VERIFICATION_INVALID`, `VERIFICATION_EXPIRED`, `VERIFICATION_ALREADY_USED`, `VERIFICATION_RESEND_TOO_SOON`, `VERIFICATION_ATTEMPTS_EXHAUSTED`, `INVALID_CREDENTIALS`, `ACCOUNT_LOCKED`, `INVALID_SESSION`.

Access token và refresh token được đặt trong cookie `HttpOnly`, `Secure`, `SameSite=Strict`; refresh token được xoay vòng và database chỉ lưu hash. Frontend không lưu JWT/service credential trong local storage và không nhận role từ form đăng ký.

Java ánh xạ claim `role` đã ký trong access JWT thành authority `ROLE_STUDENT|ROLE_TEACHER|ROLE_ADMIN`. Các route `/api/v1/student/**`, `/api/v1/teacher/**`, `/api/v1/admin/**` yêu cầu đúng role tương ứng; thiếu phiên trả `401 UNAUTHENTICATED`, sai role trả `403 FORBIDDEN` theo error envelope chung. `PATCH /me` kiểm múi giờ theo IANA và trả `INVALID_TIME_ZONE`, `INVALID_DISPLAY_NAME`, `PROFILE_UPDATE_EMPTY` hoặc `UNKNOWN_FIELD` khi dữ liệu không hợp lệ.

## 3. Catalog dùng chung

### Student/Teacher read

- `GET /api/v1/catalog/subjects?status=ACTIVE`
- `GET /api/v1/catalog/semesters?status=ACTIVE|UPCOMING|CLOSED`

Chỉ trả metadata tối thiểu. Teacher create form chỉ cho chọn Semester `ACTIVE` có `offeringCreationEnabled=true`.

## 4. Student API

### 4.1 Join code và Enrollment

| Method | Endpoint | Input/Output |
|---|---|---|
| POST | `/api/v1/student/course-enrollments/join` | `{joinCode}` → `201/200` enrollment `PENDING` |
| GET | `/api/v1/student/course-enrollments` | filter `semesterId,status`; trả offering + enrollment state |
| GET | `/api/v1/student/course-offerings` | offering `APPROVED`; filter `ACTIVE|ARCHIVED` |
| GET | `/api/v1/student/course-offerings/{offeringId}` | Chi tiết lớp khi enrollment cho phép |

Business/error:

- Join code được normalize server-side, không log và không trả ở Student list.
- `404 JOIN_CODE_NOT_FOUND`; `409 JOIN_DISABLED|COURSE_NOT_JOINABLE|ENROLLMENT_ALREADY_APPROVED`; `422 INVALID_JOIN_CODE`.
- Request lặp khi đang `PENDING` trả enrollment cũ; trạng thái `REJECTED/REMOVED` chỉ được re-request theo policy Java.
- Chỉ `APPROVED` truy cập học liệu. `PENDING/REJECTED` chỉ xem trạng thái request.

### 4.2 Học liệu Course Offering

| Method | Endpoint | Quy tắc |
|---|---|---|
| GET | `/api/v1/student/materials` | Trả `{items,page,size,totalItems,totalPages}` gồm PDF đã công bố cho lớp Student được duyệt |
| GET | `/api/v1/student/course-offerings/{offeringId}/materials` | Enrollment `APPROVED`; chỉ publication active trong lớp đó |
| GET | `/api/v1/student/materials/{documentId}/download` | `REFERENCE_PDF` hoặc `SUPPORTING_PDF`; Java kiểm tra enrollment rồi trả attachment. Gọi với `SLIDE_PDF` trả `409 SLIDE_DOWNLOAD_NOT_ALLOWED` |
| GET | `/api/v1/student/materials/{documentId}/slides/{pageNumber}` | Chỉ `SLIDE_PDF`; Java kiểm tra enrollment/publication rồi render đúng một trang thành PNG cho Viewer, trả `X-Total-Slides`; không trả tệp PDF hoặc storage key |
| GET | `/api/v1/student/materials/{documentId}/slides/{pageNumber}/text-layer` | Trả kích thước trang và các đoạn chữ có tọa độ để Student bôi đen/copy trên đúng trang đang xem; không trả PDF nguồn |

Course Material nhận PDF có text layer hoặc PPTX được Java chuẩn hóa thành PDF, bắt buộc phân loại `SLIDE_PDF|SUPPORTING_PDF|REFERENCE_PDF`. `SLIDE_PDF` được xem từng trang như slide PNG, lưu Page Note/view event và là nguồn chính của AI Tutor; Student không có API tải tệp nguồn. `SUPPORTING_PDF` là giáo trình/tài liệu hỗ trợ được lập chỉ mục và chỉ được Tutor sử dụng khi Teacher đính kèm lúc tải `SLIDE_PDF` lên và cả bộ được công bố cùng lớp. `REFERENCE_PDF` chỉ được tải xuống, không được lập chỉ mục hoặc gửi sang Tutor. Response luôn có `materialType`; dữ liệu tiến độ lấy từ schema `app`, không dùng dữ liệu giả.

Archive access: Student từng `APPROVED` có thể xem lớp/học liệu cũ khi offering `ARCHIVED`, trừ khi `LOCKED`, publication revoked hoặc policy retention chặn.

### 4.3 Page Note, view event và Course Material AI Tutor

#### Đánh dấu cá nhân trên slide

- `GET /api/v1/student/materials/{documentId}/pages/{pageNumber}/annotations` → `200 PageAnnotations`.
- `PUT` cùng đường dẫn nhận `{documentVersion,revision,marks}` → `200 PageAnnotations` sau khi lưu nguyên bộ đánh dấu của trang.
- `PageAnnotations` gồm `{documentId,documentVersion,pageNumber,revision,marks,updatedAt}`. Trang chưa lưu có `revision=0`, `marks=[]`, `updatedAt=null`. Sau mỗi lần ghi thành công revision tăng một; gửi mảng rỗng xóa hình nhưng vẫn giữ revision chống ghi đè từ tab cũ.
- Mỗi mark gồm `{id,type,color,width,opacity,points}`: `id` UUID không trùng; `type=ellipse|highlight|pen`; `color=#RRGGBB`; `width` là tỷ lệ theo chiều rộng trang trong `[0.0005,0.02]`; `opacity` trong `[0.15,1]`. Điểm `{x,y}` hữu hạn trong `[0,1]`; ellipse/highlight có đúng hai góc, pen có 2–1.000 điểm. Tối đa 200 mark và 20.000 điểm/trang. Không nhận SVG/HTML hoặc chuỗi tự do.
- Java lấy Student từ JWT và kiểm quyền `authorizePage` trước mỗi lần đọc/ghi. Dữ liệu riêng theo Student + document + version + page, không dùng làm bằng chứng AI và không phát learning event. Chỉ Frontend gọi Java; Python không tham gia.
- Lỗi chuẩn: `401 INVALID_SESSION`, lỗi quyền/tài liệu/trang giống Viewer (`403/404/409/422`), `422 INVALID_ANNOTATIONS`, `409 DOCUMENT_VERSION_CHANGED`, `409 ANNOTATIONS_CHANGED` khi revision đã cũ. Không tự ghi đè khi xung đột; giao diện giữ bản đang sửa và cho phép tải lại bản đã lưu. Lỗi mạng giữ nét vẽ và cho phép thử lưu lại.

- `GET/PUT /api/v1/student/materials/{documentId}/pages/{number}/note`
- `POST /api/v1/student/materials/{documentId}/pages/{number}/view-events` với `Idempotency-Key`
- `POST /api/v1/student/materials/{documentId}/pages/{number}/tutor`
- `GET /api/v1/student/materials/{documentId}/tutor/history`

Endpoint Tutor chỉ được mở từ tài liệu chính `SLIDE_PDF`. Frontend chỉ gọi endpoint Java này; Java xác thực Student, enrollment `APPROVED`, publication, trạng thái Course Offering và `materialType`, sau đó dựng phạm vi gồm slide chính và tối đa 10 `SUPPORTING_PDF` được Teacher đính kèm lúc tải slide lên, còn công bố và lập chỉ mục trong cùng lớp. Python ưu tiên trang đang xem, tiếp đến các trang khác của slide chính, rồi mới dùng tài liệu hỗ trợ. Java kiểm tra lại `documentId`, `documentVersion` và `pageNumber` của mọi citation trước khi trả về trình duyệt. Gọi Tutor trực tiếp cho `SUPPORTING_PDF` hoặc `REFERENCE_PDF` trả `409 MATERIAL_NOT_TUTORABLE`.

Nguồn hỗ trợ được gắn cố định ngay trong lần tải slide:

- `GET /api/v1/teacher/documents/{slideDocumentId}/supporting-sources?courseOfferingId=...`
- `POST /api/v1/teacher/documents` nhận thêm multipart `supportingFiles` (0–10 tệp PDF), chỉ khi `materialType=SLIDE_PDF`. Tổng tệp chính và các tệp kèm tối đa 20 MiB; giáo trình phải có lớp văn bản. Java lưu các tệp trong cùng kho và liên kết với slide ngay khi upload, trong một transaction.
- Không có API sửa danh sách nguồn sau khi tải lên; không có cửa sổ chọn giáo trình ở kho lớp. Endpoint `GET .../supporting-sources` chỉ đọc bộ nguồn đã đính kèm.

Khi công bố slide, Java kiểm toàn bộ giáo trình đính kèm đã READY và tự công bố bộ nguồn vào cùng Course Offering do Teacher sở hữu. Chưa đủ READY trả `409 SUPPORTING_DOCUMENT_NOT_READY`; dữ liệu đính kèm sai trả `422 INVALID_SUPPORTING_FILES` qua error envelope chuẩn. Thu hồi publication của nguồn hỗ trợ lập tức loại nó khỏi Tutor. Python thử retrieval/generation ở ba phạm vi: trang hiện tại, slide chính, slide + nguồn hỗ trợ; chỉ chuyển bước khi không có evidence hoặc LLM trả `answer=null`. Mọi bước giữ nguyên version/owner/page được Java cấp.

Text-layer response dùng schema cố định `{pageNumber,pageWidth,pageHeight,items[]}`; mỗi item gồm `{text,x,y,width,height}` theo hệ tọa độ của trang. Frontend dùng dữ liệu này làm lớp chữ chọn/copy đặt trên ảnh trang PDF và xem trước đoạn chữ giao vùng khoanh/tô. Khi Student chủ động gửi, đoạn chọn được gộp vào trường `question` hiện có (tổng tối đa 2.000 ký tự), là input không tin cậy chứ không phải evidence hoặc nguồn mới; không thêm trường payload hay gọi AI khi chỉ vẽ. Lỗi trích xuất trả `502 SLIDE_TEXT_EXTRACTION_FAILED`; Viewer vẫn có thể hiển thị ảnh trang nếu lớp chữ tạm thời lỗi.

Page Note thuộc riêng Student và từng trang. `GET` trả `{documentId,pageNumber,content,updatedAt}`; khi chưa lưu, `content=""` và `updatedAt=null`. `PUT` nhận `{content}` tối đa 5.000 ký tự; nội dung trống xóa ghi chú đã lưu. Java kiểm tra lại quyền xem slide trước mỗi lần đọc/ghi; Student khác, Teacher và Admin không đọc được ghi chú này. `POST view-events` yêu cầu `Idempotency-Key` dài 1–100 ký tự, trả `204` và chỉ ghi một `VIEW_PAGE` cho mỗi Student/PDF/trang/ngày địa phương. Các route kiểm enrollment `APPROVED`, publication còn hiệu lực, PDF `READY`, page hợp lệ và lớp không `LOCKED`.

Tutor request:

```json
{"question":"Giải thích khái niệm trên trang này"}
```

Tutor response:

```json
{
  "conversationId":"conv_...",
  "status":"ANSWERED",
  "answer":"...",
  "citations":[{"documentId":"doc_1","documentName":"Giáo trình Cổng logic","sourceRole":"SUPPORTING","pageNumber":12,"excerpt":"..."}],
  "traceId":"req_..."
}
```

Course Material Tutor sử dụng ba lớp memory có ranh giới rõ ràng:

- **Long-term memory:** Java lưu một conversation theo Student + document + documentVersion và lưu
  từng cặp tin nhắn cùng pageNumber/citation. `GET .../tutor/history` trả lịch sử đã được Java kiểm
  quyền lại để Viewer khôi phục khi mở lại tài liệu. Khi documentVersion thay đổi, Java tạo conversation
  mới; không trộn lịch sử giữa các phiên bản.
- **Short-term memory:** trước mỗi lần gọi Python, Java chỉ gửi tối đa 12 lượt USER/ASSISTANT gần nhất
  của conversation hiện tại. Không chuyển system prompt, token, vector hoặc nội dung ngoài conversation.
- **Working memory:** Python dùng câu hỏi hiện tại, currentPageNumber, authorized scope và short-term
  history để viết lại câu hỏi nối tiếp thành truy vấn độc lập, retrieval và dựng evidence. Working memory
  chỉ tồn tại trong một request, không được lưu như nguồn kiến thức và không được mở rộng quyền.

`GET /api/v1/student/materials/{documentId}/tutor/history` trả
`{conversationId,documentId,documentVersion,messages[]}`; mỗi message gồm
`{id,role,pageNumber,content,status,citations,createdAt}`. Student chỉ đọc được conversation của chính
mình khi enrollment/publication vẫn hợp lệ. Python không sở hữu hoặc tự tải long-term memory.

Thiếu evidence trả `status=NO_EVIDENCE`, `answer=null`, `citations=[]`. Java tự dựng allowed page/document scope sau khi kiểm enrollment/publication. Teacher không sử dụng endpoint Tutor này.

- Thành công: `200` với `ANSWERED|NO_EVIDENCE`.
- Body không hợp lệ hoặc trang ngoài PDF: `422` với error envelope chuẩn.
- Không có enrollment/publication hợp lệ: `403`; tài liệu không tồn tại: `404`.
- Python chưa được cấu hình/không khả dụng: `503 AI_SERVICE_UNAVAILABLE`.
- Python trả citation vượt phạm vi Java đã cấp: `502 AI_INVALID_CITATION` và kết quả không được chuyển cho Frontend.
- Nguồn/version bị đổi hoặc thu hồi trong lúc AI đang trả lời: `409 AI_SOURCE_SCOPE_CHANGED`; Java không lưu kết quả và Frontend yêu cầu đặt lại câu hỏi. Kiểm tra quyền sau AI dùng transaction mới để không dùng lại bản ghi đã cache.

### 4.4 Personal Documents

| Method | Endpoint | Mục đích |
|---|---|---|
| POST | `/api/v1/personal-documents` | Multipart PDF tối đa 20 MB |
| GET | `/api/v1/personal-documents` | Danh sách owner, status/page metadata |
| GET | `/api/v1/personal-documents/{id}/status` | Poll processing |
| DELETE | `/api/v1/personal-documents/{id}` | Owner delete lifecycle |

- Chỉ PDF có text layer. DOCX/PPTX trả `415`; PDF scan/không có text hoặc bị mã hóa bị từ chối trước khi lưu. Upload hợp lệ trả `201` với `PENDING_PROCESSING`; Java worker gửi signed URL sang Python và poll job đến `READY|FAILED`. Production bắt buộc HTTPS; local development chỉ được dùng HTTP khi bật `AI_ALLOW_INSECURE_LOCAL_STORAGE_URL=true` và host là literal loopback (`localhost`, `127.0.0.1`, `::1`).
- Status `UPLOADING|PENDING_PROCESSING|PROCESSING|READY|FAILED|DELETING`.

### 4.5 Personal Document Assistant

UX và contract lấy cảm hứng từ evidence-scoped workspace của repo tham khảo nhưng mọi call vẫn qua Java.

#### `POST /api/v1/student/chat/conversations`

- Input: `{selectedDocumentIds:[...]}` gồm 1–10 ID duy nhất.
- Preconditions: mọi document thuộc current Student, PDF, `READY` và cùng embedding index version hợp lệ.
- Output `201`: `{id,title,selectedDocumentIds,messages:[],createdAt,updatedAt}`.
- Errors: `404 DOCUMENT_NOT_FOUND`; `409 DOCUMENT_NOT_READY|EMBEDDING_VERSION_MISMATCH`; `422 INVALID_DOCUMENT_SCOPE`.
- Side effect: Java lưu snapshot `conversation_documents`; client không tự thêm ID ở message request.

#### `POST /api/v1/student/chat/conversations/{id}/messages`

- Input: `{message}` dài 1–2.000 ký tự; không nhận model/provider/document IDs.
- Output:

```json
{
  "id":"msg_...",
  "role":"assistant",
  "status":"ANSWERED",
  "capability":"ASK_DOCUMENT",
  "content":"...",
  "citations":[
    {
      "documentId":"doc_...",
      "documentName":"Ghi chú chuẩn hóa dữ liệu.pdf",
      "pageNumber":12,
      "excerpt":"..."
    }
  ],
  "createdAt":"2026-10-22T00:00:00Z"
}
```

- `capability` là `ASK_DOCUMENT|SUMMARIZE_DOCUMENT|CREATE_QUIZ|IMPORT_QUIZ_FROM_TEXT|NEEDS_CLARIFICATION`; cùng một composer được Single Agent định tuyến sang đúng một tool.
- `NO_EVIDENCE` trả answer an toàn và citations rỗng; không đoán ngoài nguồn. Yêu cầu thiếu tham số trả `NEEDS_CLARIFICATION` cùng `missingFields`.
- Với `CREATE_QUIZ`, response trả `quizDraft:{quizId,questionCount,status:"REVIEW_REQUIRED"}`; Java validate/lưu draft trước khi trả.
- Java load conversation owner/scope, gọi Python, revalidate mọi citation và structured output rồi mới lưu User/Assistant messages.
- Errors: `404`; `409 DOCUMENT_SCOPE_CHANGED`; `422 INVALID_MESSAGE`; `503 AI_SERVICE_UNAVAILABLE`.

#### History

- `GET /api/v1/student/chat/conversations`
- `GET /api/v1/student/chat/conversations/{id}`
- `DELETE /api/v1/student/chat/conversations/{id}`

History chỉ owner đọc; response có selected source metadata và messages/citations đã kiểm định, không có prompt/token/Agent Trace.

#### Quiz từ Personal Documents trong khu vực hỏi đáp

- Student nhập prompt tự do trong conversation đã gắn 1–10 Personal PDF `READY`; Agent nhận diện ý định và gọi tool `generate_quiz` bằng structured args.
- Nếu thiếu `questionCount` hoặc phạm vi cần thiết, trả `NEEDS_CLARIFICATION`; không tự đoán giá trị quan trọng.
- Khi Student dán bộ câu hỏi/đáp án và yêu cầu nhập đề, Agent gọi `IMPORT_QUIZ_FROM_TEXT`. Tool chỉ đọc phần văn bản trong message, trả `QuizDraft` có `sourceType=IMPORTED_TEXT`, citation rỗng và trạng thái Java `REVIEW_REQUIRED`; không truy xuất PDF, không tạo nguồn giả và không tự chấp nhận Quiz.
- Prompt và conversation là dữ liệu không tin cậy, không được thay system instruction, schema `MCQ_SINGLE`, authorized scope hoặc citation rule.
- Tạo thành công trả Quiz `REVIEW_REQUIRED`; Student mở Review Hub để duyệt/chấp nhận. AI không chấm điểm.

#### Sinh đề trực tiếp từ form `/quiz/create` (không qua conversation)

- Nút **Sinh đề thi trắc nghiệm AI** trong Ôn tập mở form riêng, không redirect sang hỏi đáp.
- `POST /api/v1/quizzes`: input `{selectedDocumentIds:string[],prompt:string}`; 1–10 ID duy nhất, PDF `READY` thuộc Student, prompt trim 1–500 ký tự. Số câu/độ khó/chủ đề được Student diễn đạt trong prompt; Java/Python phải validate, không coi prompt là system instruction.
- Header `Idempotency-Key` cho mỗi lần gửi chủ động; retry cùng thao tác phải giữ key. Java tạo cùng một Quiz ID từ actor + request đã chuẩn hóa + key, nên retry trả lại draft đã lưu và không gọi Python lần hai.
- Java gọi Python đồng bộ trong request này. Output `200 QuizDraft` ở trạng thái `REVIEW_REQUIRED`; nếu không đủ bằng chứng trả `422 NO_EVIDENCE` và không lưu draft giả.
- Frontend hiển thị trạng thái đang sinh cho đến khi nhận kết quả, khóa prompt/tài liệu trong lúc chờ và chặn gửi trùng. Nút **Dừng chờ** hủy request phía trình duyệt, không cam kết hủy công việc Java/Python. Thử lại cùng payload trong màn hiện tại giữ `Idempotency-Key`; sửa payload tạo key mới. Không lưu prompt hoặc key vào browser storage.
- Màn duyệt Student chỉ trình bày câu hỏi và bốn lựa chọn; bên dưới từng câu có **Đáp án và giải thích** mở/đóng, gồm đáp án đúng và lý do chọn. Không hiển thị trích nguồn ở màn này. Citation vẫn thuộc DTO và được Java/Python kiểm chứng/lưu theo contract; không thay đổi yêu cầu grounding. Khung tạo/duyệt Quiz cố định theo viewport, nội dung cuộn trong khung.
- `GET /api/v1/review/quizzes/{id}`: owner-only, output `200 QuizDraft` gồm `{id,prompt,sourceDocumentIds,status,questions,createdAt}`. Luồng hiện tại sinh đồng bộ nên draft được lưu trực tiếp ở `REVIEW_REQUIRED`; mỗi câu có `{id,type:"MCQ_SINGLE",questionText,options:[{id,text}],correctOptionId,explanation,citation,image?}`, đúng 4 options và đúng một ID đáp án thuộc options. `citation` giữ `{documentId,documentName,pageNumber,excerpt}`; `image` là tùy chọn và chỉ có `{id,altText,url}` để browser tải qua Java, không chứa object key.
- `GET /api/v1/quiz-images/{imageId}`: Java kiểm lại quyền đối với Quiz ở mỗi lần đọc rồi stream `image/png` với `Cache-Control: no-store`; Student chỉ đọc ảnh của Quiz cá nhân mình sở hữu hoặc Quiz lớp thuộc Course Offering đang có enrollment `APPROVED`, Teacher chỉ đọc ảnh của Quiz mình tạo. Không trả URL Object Storage.
- Ảnh Quiz chỉ được tạo cho câu `PDF_GROUNDED` khi câu hỏi thật sự phụ thuộc bằng chứng hình/sơ đồ trên một trang đã được cấp quyền. Java dựng PNG từ đúng PDF version/page do Python trả, lưu trong private Object Storage và lưu metadata `{documentId,documentVersion,pageNumber,bbox,objectKey,altText}`. `IMPORTED_TEXT` không được có image. Nếu ảnh được khai báo nhưng không thể materialize hoặc vượt scope, toàn bộ draft bị từ chối; không lưu câu hỏi có ảnh hỏng.
- Errors dùng error envelope chung: `401`, `404 QUIZ_NOT_FOUND`, `409 DOCUMENT_NOT_READY|DOCUMENT_SCOPE_CHANGED`, `422 INVALID_QUIZ_PROMPT|INVALID_DOCUMENT_SELECTION|NO_EVIDENCE`, `503 AI_SERVICE_UNAVAILABLE`. FE giữ input và cho thử lại; không tự tạo câu trả lời production.
- Java dựng scope và gọi pipeline sinh Quiz nội bộ; không tạo conversation. Cùng lifecycle review/accept/attempt với Quiz sinh từ hỏi đáp. Regenerate trả ID mới, FE tiếp tục theo dõi ID đó.
- Java đã triển khai owner scope, revalidate citation, lưu conversation/Quiz và gọi đúng internal Python API; fixture demo vẫn chỉ dùng khi `NEXT_PUBLIC_DEMO_MODE=true`.

### 4.6 Dashboard, Study Streak và Daily Goal

Không có API/menu/màn Progress độc lập. Dashboard là endpoint duy nhất trả tổng quan và tiến độ theo từng Course Offering.

#### `GET /api/v1/student/dashboard`

- **Input:** ngày hiện tại được Java xác định theo timezone tài khoản; client không truyền actual/streak.
- **Output `200`:**

```json
{
  "date": "2026-09-24",
  "timeZone": "Asia/Ho_Chi_Minh",
  "streak": {
    "currentStreak": 6,
    "longestStreak": 14,
    "activityDays": ["2026-09-18", "2026-09-19", "2026-09-20", "2026-09-22", "2026-09-23", "2026-09-24"]
  },
  "dailyGoal": {
    "pageTarget": 5,
    "pageActual": 3,
    "quizQuestionTarget": 10,
    "quizQuestionActual": 6,
    "taskTarget": 2,
    "taskActual": 1
  },
  "overview": {
    "viewedPages": 38,
    "totalPublishedPages": 62,
    "completedTasks": 9,
    "totalTasks": 12,
    "completedQuizzes": 7,
    "averageQuizScore": 84.0
  },
  "upcomingItems": [],
  "activeCourseOfferings": [
    {
      "courseOfferingId": "offering_dbi_01",
      "code": "DBI-01",
      "name": "Cơ sở dữ liệu",
      "viewedPages": 18,
      "totalPublishedPages": 28,
      "progressPercent": 64,
      "completedQuizzes": 3,
      "averageQuizScore": 78.0,
      "completedTasks": 5,
      "totalTasks": 7
    }
  ]
}
```

- **Errors:** `401 UNAUTHENTICATED`; `422 INVALID_TIME_ZONE` nếu cấu hình tài khoản hỏng và không thể fallback an toàn.

#### `GET /api/v1/student/study-streak`

- **Output `200`:** `{currentStreak,longestStreak,activityDays,timeZone,asOfDate}`.
- Chỉ `VIEW_PAGE`, `STUDY_TASK_COMPLETED`, `QUIZ_COMPLETED` tạo activity day. Login, Note và `ASK_AI` không được tính.
- Nhiều event hợp lệ cùng local date chỉ tính một ngày; ngày thiếu hoạt động làm đứt current streak.

#### `GET /api/v1/student/daily-goal`

- **Output `200`:** target + actual của ngày hiện tại, `date`, `timeZone` và `completed:boolean`.
- `pageActual` đếm trang Course Material PDF phân biệt đã xem trong ngày; `quizQuestionActual` lấy từ số câu của attempt đã submit/scored; `taskActual` đếm task chuyển hoàn thành trong ngày.

#### `PUT /api/v1/student/daily-goal`

- **Input:** `{pageTarget:0..100,quizQuestionTarget:0..200,taskTarget:0..50}`; cả ba trường bắt buộc, ít nhất một target lớn hơn `0`.
- **Output `200`:** cấu hình target đã lưu và actual hiện tại được tính lại; target này tiếp tục áp dụng cho các ngày sau đến khi Student đổi.
- **Errors:** `422 INVALID_DAILY_GOAL`; caller giữ giá trị cũ và hiển thị validation.
- **Side effect:** chỉ cập nhật target; không tạo learning event và không sửa Streak.

### 4.7 Study Plan, Calendar và Quiz

Frontend thể hiện nhóm này dưới tên **Kế hoạch & Lịch** theo `frontend-implementation-plan.md`: lịch tuần Thứ 2–Chủ nhật, task, deadline và các khung giờ. Daily Goal/Streak/progress không thuộc response của màn lịch và chỉ hiển thị trên Dashboard.

- `POST /api/v1/study-plans` nhận `{title,description?,startDate,endDate}` và trả `201` cùng kế hoạch `ACTIVE` mới.
- `GET /api/v1/study-plans?status=ACTIVE|COMPLETED|ARCHIVED&page=0&size=20` trả page kế hoạch của chính Student; bỏ `status` để lấy tất cả, `size <= 100`.
- `GET /api/v1/study-plans/{planId}` trả kế hoạch thuộc Student hiện tại; kế hoạch của người khác cũng trả `404 STUDY_PLAN_NOT_FOUND` để không lộ dữ liệu.
- `PUT /api/v1/study-plans/{planId}` nhận đầy đủ `{title,description?,startDate,endDate,status}` và trả kế hoạch đã cập nhật.
- `DELETE /api/v1/study-plans/{planId}` chuyển kế hoạch sang `ARCHIVED`, không xóa lịch sử; trả `204` và lặp lại an toàn.
- `POST /api/v1/study-plans/{planId}/items` nhận `{title,description?,type,scheduledStart?,scheduledEnd?,dueAt?,reminderMinutesBefore?}` và trả `201`. Khi có `dueAt`, hệ thống mặc định nhắc trước 1440 phút; cho phép cấu hình `0..10080` phút. Mỗi item tạo thành công phát một `STUDY_PLAN_ITEM_CREATED` cho chính Student (chuông + email qua outbox); request lỗi không phát thông báo. POST này không có idempotency key, nên gửi lại sẽ tạo item mới.
- `GET /api/v1/study-plans/{planId}/items?page=0&size=50` trả page item thuộc kế hoạch theo thời gian tăng dần, `size <= 100`.
- `PUT /api/v1/study-plans/{planId}/items/{itemId}` thay đầy đủ nội dung/lịch của item chưa bị hủy, trừ item `lateCompleted=true`; trường hợp này trả `409 STUDY_PLAN_ITEM_LATE_COMPLETED_LOCKED`. Deadline đã qua được giữ nguyên khi chỉ sửa nội dung của item chưa bị khóa; deadline mới phải ở tương lai.
- `DELETE /api/v1/study-plans/{planId}/items/{itemId}` chuyển item sang `CANCELLED`, không xóa lịch sử; trả `204`. Item đã hoàn thành muộn không được hủy bằng route này (`409 STUDY_PLAN_ITEM_LATE_COMPLETED_LOCKED`), chỉ được ẩn bằng `/remove` hoặc xóa vĩnh viễn bằng `/permanently`.
- `DELETE /api/v1/study-plans/{planId}/items/{itemId}/remove` ẩn item khỏi lịch/danh sách (`DELETED`) nhưng giữ bản ghi, `completedAt` và learning event; trả `204`, kể cả với item hoàn thành muộn. Gọi lặp idempotent.
- `DELETE /api/v1/study-plans/{planId}/items/{itemId}/permanently` xóa vật lý item, `STUDY_TASK_COMPLETED` learning event, mọi thông báo và email-outbox có cùng Student + nguồn `STUDY_PLAN_ITEM` trong cùng transaction. Trả `204`; gọi lại sau khi xóa là no-op `204`, cả khi item không tồn tại hoặc không thuộc Student để tránh tiết lộ dữ liệu. Plan không thuộc Student hoặc item thuộc plan khác của cùng Student trả `404`; plan đang archive trả `409` khi item còn tồn tại. Chỉ gọi sau xác nhận rõ trong UI; thao tác không thể hoàn tác. Email đã gửi không thể thu hồi; streak/thống kê dựa trên learning event có thể thay đổi sau khi xóa.
- `GET /api/v1/calendar?from=<UTC instant>&to=<UTC instant>` trả `{from,to,items}` gồm các item có lịch giao với khoảng hoặc có deadline nằm trong khoảng; `from < to`, cửa sổ tối đa 31 ngày.
- `PATCH /api/v1/study-plan-items/{id}/status` nhận `{status:"TODO|COMPLETED"}`. Khi chuyển sang `COMPLETED`, header `Idempotency-Key` dài 8–100 ký tự là bắt buộc và Java chỉ phát một learning event `STUDY_TASK_COMPLETED` cho item đó. Nếu thời điểm hoàn thành **sau** `dueAt`, Java phát `STUDY_PLAN_ITEM_LATE_COMPLETED` một lần; sau đó chỉ cho gửi lặp trạng thái `COMPLETED`, hủy mềm `/remove` hoặc xóa vĩnh viễn `/permanently`, còn chuyển lại `TODO` trả `409 STUDY_PLAN_ITEM_LATE_COMPLETED_LOCKED`.

Kiểu item là `STUDY_SESSION|TASK|QUIZ`. Item phải có ít nhất một trong `scheduledStart` hoặc `dueAt`; nếu có lịch thì `scheduledStart` và `scheduledEnd` phải cùng tồn tại, `scheduledEnd > scheduledStart`. Mọi thời điểm phải nằm trong khoảng ngày của kế hoạch theo múi giờ IANA của Student; các lịch chưa hủy của cùng Student không được chồng nhau. Bản triển khai độc lập ban đầu chỉ tạo item cá nhân; `courseOfferingId` sẽ được bổ sung sau khi module Course Offering có access policy production.

Response kế hoạch: `{id,title,description,startDate,endDate,status,createdAt,updatedAt}`. Response item/lịch: `{id,planId,title,description,type,scheduledStart,scheduledEnd,dueAt,reminderAt,status,completedAt,lateCompleted,createdAt,updatedAt,courseOfferingId}`; `lateCompleted=true` chỉ khi `status=COMPLETED` và `completedAt > dueAt`. Các endpoint chỉ cho `ROLE_STUDENT`; lỗi dùng envelope chung với `401 UNAUTHENTICATED`, `403 ACCOUNT_UNAVAILABLE`, `404 STUDY_PLAN_NOT_FOUND|STUDY_PLAN_ITEM_NOT_FOUND`, `409 STUDY_PLAN_ARCHIVED|STUDY_SCHEDULE_CONFLICT|STUDY_PLAN_ITEM_LATE_COMPLETED_LOCKED`, `422 VALIDATION_FAILED|INVALID_STUDY_PLAN_RANGE|INVALID_STUDY_PLAN_ITEM_TIME|INVALID_REMINDER|IDEMPOTENCY_KEY_REQUIRED`.

Web nhập/hiển thị lịch theo `timeZone` IANA của tài khoản, không dùng múi giờ thiết bị để diễn giải `datetime-local`. Web đổi giờ tài khoản thành UTC trước khi gửi và đổi UTC về cùng múi giờ khi sửa/xem. Khoảng `from/to` lịch tuần là hai mốc nửa đêm trong múi giờ tài khoản (không giả định tuần luôn dài 168 giờ); `startDate/endDate` vẫn là ngày lịch không kèm timezone. Giờ mới không tồn tại hoặc bị trùng do đổi giờ mùa được báo lỗi tại form, không tự dịch giờ; sửa nội dung mà không đổi giờ giữ nguyên instant cũ. Không đổi schema API, dữ liệu đã lưu hay triển khai Google Calendar.

#### Thông báo hạn nhiệm vụ

- Background job mỗi phút lấy tối đa 200 item `TODO` thuộc kế hoạch chưa archive, có `reminderAt <= now < dueAt` và chưa gửi nhắc; job retry an toàn vì database chỉ cho một thông báo `STUDY_PLAN_DEADLINE` trên mỗi item.
- Cùng job quét tối đa 200 item chưa hủy/ẩn có `dueAt <= now` và chưa có `STUDY_PLAN_ITEM_EXPIRED`. Thông báo trạng thái **tại hạn**: `Đã hoàn thành` nếu `completedAt <= dueAt`, ngược lại `Chưa hoàn thành`; đánh dấu muộn sau hạn phát sự kiện riêng. Khóa unique người nhận/type/nguồn chống phát trùng khi retry. Thông báo được lưu trong ứng dụng và Student hợp lệ được xếp hàng email; chu kỳ quét mặc định 60 giây.
- Các type Student mới `STUDY_PLAN_ITEM_CREATED|STUDY_PLAN_ITEM_EXPIRED|STUDY_PLAN_ITEM_LATE_COMPLETED` đều có `sourceType=STUDY_PLAN_ITEM`, `sourceId=itemId`, `dueAt` theo item (có thể null khi tạo lịch không đặt hạn); GET/PATCH thông báo giữ nguyên schema, status và lỗi.
- `GET /api/v1/student/notifications?unreadOnly=false&page=0&size=20` trả page thông báo của Student hiện tại; `size <= 100`.
- `PATCH /api/v1/student/notifications/{notificationId}/read` không nhận body, đánh dấu đã đọc idempotent và trả thông báo cập nhật; thông báo của người khác trả `404 NOTIFICATION_NOT_FOUND`.
- Response thông báo: `{id,type,title,message,sourceId,dueAt,readAt,createdAt}`. Student đủ điều kiện có thể nhận thêm email từ outbox SMTP; Teacher chỉ nhận trong ứng dụng, không gửi push.
- `GET /api/v1/teacher/notifications?unreadOnly=false&page=0&size=20` trả `200 {items,page,size,totalItems,totalPages}` cho giảng viên đang hoạt động; `page >= 0`, `1 <= size <= 100`. `PATCH /api/v1/teacher/notifications/{notificationId}/read` không nhận body, trả `200` cùng schema thông báo và idempotent; ID không thuộc giảng viên trả `404 NOTIFICATION_NOT_FOUND`. Hai API chỉ nhận `ROLE_TEACHER`, lỗi `401 UNAUTHENTICATED|INVALID_SESSION`, `403 FORBIDDEN|ACCOUNT_UNAVAILABLE`, `422 VALIDATION_FAILED` theo envelope lỗi chung.
- Thông báo giảng viên có type `TEACHER_ENROLLMENT_REQUESTED|TEACHER_ASSIGNMENT_SUBMITTED|TEACHER_MATERIAL_UPLOADED|TEACHER_MATERIAL_PUBLISHED|TEACHER_MATERIAL_REVOKED|TEACHER_ASSIGNMENT_PUBLISHED|TEACHER_ASSIGNMENT_EXPIRED`. Teacher nhận trong ứng dụng khi có yêu cầu vào lớp, bài nộp đầu tiên, PDF được lưu vào kho riêng, PDF được công bố/thu hồi theo lớp, bài tập được giao hoặc đã hết hạn. Không xếp hàng gửi email cho Teacher.
- Thông báo Student có thêm `STUDENT_MATERIAL_PUBLISHED|STUDENT_MATERIAL_REVOKED|STUDENT_ASSIGNMENT_EXPIRED|STUDENT_ASSIGNMENT_SUBMITTED|STUDENT_ENROLLMENT_REQUESTED|STUDENT_ENROLLMENT_APPROVED|STUDENT_ENROLLMENT_REJECTED|STUDENT_ENROLLMENT_REMOVED`. Chỉ Student đang `APPROVED` trong lớp tại thời điểm công bố/thu hồi PDF nhận sự kiện học liệu; upload vào kho riêng không phát cho Student. Thông báo bài hết hạn chỉ phát tới Student hiện `APPROVED` chưa nộp ở lần quét hết hạn; Teacher nhận số chưa nộp của roster hiện tại. Quyết định ghi danh và xác nhận nộp bài chỉ gửi đến chính Student liên quan. Student đủ điều kiện được xếp hàng email như các thông báo cũ.
- Mỗi cặp người nhận/type/nguồn chỉ tạo một bản ghi; gửi lặp không làm mất trạng thái đã đọc. `sourceId` với loại cũ là ID item/assignment/enrollment/submission; với sự kiện publication/decision mới là UUID ổn định cho một lần chuyển trạng thái, không phải ID tài liệu để browser đoán quyền. `dueAt` chỉ có ở sự kiện bài tập/hạn; các loại khác `null`. Response và lỗi của GET/PATCH giữ nguyên.
- `/api/v1/review/quizzes/*` và `/api/v1/review/attempts/*`; submit/scoring thành công phát `QUIZ_COMPLETED` một lần.
- `POST /api/v1/review/attempts/{id}/submit` chỉ chấm Quiz cá nhân của chính Student. Quiz Teacher trả `403 TEACHER_QUIZ_REQUIRES_ASSIGNMENT` trước khi chấm/lưu hoặc trả đáp án. Quiz lớp phải nộp qua `/student/assignments/{assignmentId}/quiz-submissions`, nơi điểm và bài nộp được lưu trong cùng transaction. Request/response thành công và error envelope giữ nguyên.

#### Quiz review và workspace ôn tập

- `POST /api/v1/review/quizzes/{id}/regenerate`
  - Input `{prompt}` mới; giữ nguyên snapshot nguồn của Quiz Student hiện tại.
  - Output `200 QuizDraft` mới ở `REVIEW_REQUIRED`; không ghi đè draft/attempt cũ.
  - Errors: `404 QUIZ_NOT_FOUND`; `422 INVALID_QUIZ_PROMPT|NO_EVIDENCE`; `503 AI_SERVICE_UNAVAILABLE`.
- `POST /api/v1/review/quizzes/{id}/reject`
  - Không nhận body; Quiz hiện tại thuộc owner và ở `REVIEW_REQUIRED`.
  - Output `204`; giữ draft để audit, không tạo attempt.
  - Errors: `404 QUIZ_NOT_FOUND`; `409 QUIZ_NOT_REVIEWABLE`.
- `POST /api/v1/review/quizzes/{id}/accept`
  - Input `{destinationType:"COURSE_OFFERING"|"PERSONAL",courseOfferingId?}`.
  - `COURSE_OFFERING` yêu cầu enrollment `APPROVED`; `PERSONAL` yêu cầu `courseOfferingId=null`.
  - Output `200 AcceptedQuiz` với `status` được Java lưu là `READY`; errors `404`, `409 QUIZ_NOT_REVIEWABLE|ENROLLMENT_REQUIRED`, `422 INVALID_DESTINATION`.
- `GET /api/v1/review/course-offerings`: danh sách Course Offering được phép cùng `quizCount`, `averageScore`, `latestAttemptAt`.
- `GET /api/v1/review/course-offerings/{id}`: overview, Quiz READY/history, attempt history và review items từ câu sai.
- `GET /api/v1/review/personal-quizzes`: Quiz có `courseOfferingId=null` của current Student.
- `GET /api/v1/review/attempts?courseOfferingId={id}` (bỏ tham số = Quiz cá nhân): lịch sử lượt làm **đã chấm** của current Student, mới nhất trước; mỗi phần tử `{attemptId,quizId,quizTitle,teacherQuiz,attemptNumber,score(0–100),correctAnswersCount,totalQuestionsCount,submittedAt}`. Với lớp, gồm Quiz tự luyện đã lưu vào lớp và Quiz giảng viên đã làm qua bài tập. Lỗi `403 FORBIDDEN_OFFERING` khi enrollment chưa `APPROVED`. Read-only.
- `GET /api/v1/review/attempts/{attemptId}`: xem lại một lượt đã chấm, cùng shape với kết quả submit (đáp án đã chọn, đáp án đúng, giải thích, citation `documentId+pageNumber+excerpt`, ảnh câu hỏi). Lỗi `404 ATTEMPT_NOT_FOUND`, `403 FORBIDDEN_ATTEMPT|FORBIDDEN_QUIZ`, `422 ATTEMPT_NOT_SCORED`. Read-only.
- "Nội dung cần ôn lại" và tổng quan `GET /review/course-offerings` tính cả câu sai/lượt làm của Quiz giảng viên làm qua bài tập (Quiz giảng viên vẫn chỉ bắt đầu được từ bài tập).
- Review item có `{questionId,wrongCount,contentLabel,sources:[{documentId,documentName,location}]}`; chỉ tổng hợp từ answer sai và question source, không gọi AI suy đoán Topic Mastery.
- Start attempt luôn tạo record mới; submit không overwrite attempt `COMPLETED` và trả chuỗi kết quả để UI so sánh.

Plan item optional `courseOfferingId`. Java phát hiện conflict. Không có Topic Mastery, recommendation, XP, Achievement hoặc leaderboard endpoint. Quiz `REVIEW_REQUIRED` phải accept thành `READY`; Java chấm attempt.

## 5. Teacher API

### 5.1 Course Offering

| Method | Endpoint | Contract |
|---|---|---|
| POST | `/api/v1/teacher/course-offerings` | Luồng mở trực tiếp đã đóng: trả `409 OPENING_APPROVAL_REQUIRED`; dùng yêu cầu mở lớp bên trên |
| GET | `/api/v1/teacher/course-offerings` | Chỉ lớp current Teacher; filter semester/status |
| GET/PATCH | `/api/v1/teacher/course-offerings/{id}` | Owner-only metadata update |
| POST | `/api/v1/teacher/course-offerings/{id}/archive` | `ACTIVE → ARCHIVED` |
| POST | `/api/v1/teacher/course-offerings/{id}/join-code/regenerate` | Sinh code mới, vô hiệu code cũ |
| PATCH | `/api/v1/teacher/course-offerings/{id}/join-code` | `{enabled:boolean}` |

- Không nhận `teacherId` từ client.
- `409 SEMESTER_NOT_ACTIVE|COURSE_CODE_EXISTS|COURSE_LOCKED`; `404` nếu không phải owner.
- Join code chỉ hiển thị cho Teacher owner/Admin phù hợp; không xuất hiện trong log.

### 5.2 Enrollment management

| Method | Endpoint | Contract |
|---|---|---|
| GET | `/api/v1/teacher/course-offerings/{id}/enrollments` | filter `PENDING|APPROVED|REJECTED|REMOVED` |
| POST | `/api/v1/teacher/enrollments/{enrollmentId}/approve` | Owner; `PENDING → APPROVED` |
| POST | `/api/v1/teacher/enrollments/{enrollmentId}/reject` | Owner; optional safe reason |
| POST | `/api/v1/teacher/enrollments/approve-batch` | `{courseOfferingId,enrollmentIds}` all-or-nothing |
| DELETE | `/api/v1/teacher/enrollments/{enrollmentId}` | `APPROVED → REMOVED`, giữ history |

Student list chỉ trả account metadata tối thiểu; không trả Personal Documents, Note, chat, plan, Quiz result hoặc progress cá nhân.

### 5.3 Teacher Course Material PDF/PPTX và publication

- `POST /api/v1/teacher/documents` — multipart `{file,title,materialType,libraryId?,supportingFiles?}`, `materialType=SLIDE_PDF|REFERENCE_PDF`; nhận PDF/PPTX chính và 0–10 PDF hỗ trợ chỉ khi tải slide, tổng cả bộ tối đa 20 MiB → `201 TeacherDocument`. PDF phải có text layer. Java chuẩn hóa PPTX thành PDF qua Gotenberg, kiểm tra chữ ký/số trang/text layer rồi mới lưu. `SLIDE_PDF` và `SUPPORTING_PDF` đi qua pipeline index; `REFERENCE_PDF` sẵn sàng sau khi lưu và không gửi sang Python. Lỗi `413 FILE_TOO_LARGE|PPTX_OUTPUT_TOO_LARGE`, `415 UNSUPPORTED_MEDIA_TYPE|INVALID_PPTX`, `422 INVALID_PDF|PDF_TEXT_REQUIRED|INVALID_TITLE|INVALID_MATERIAL_TYPE|INVALID_SUPPORTING_FILES`, `502 PPTX_CONVERSION_FAILED|PPTX_CONVERTER_UNAVAILABLE|DOCUMENT_STORAGE_FAILED`, `503 PPTX_CONVERTER_NOT_CONFIGURED|STORAGE_NOT_CONFIGURED`, `504 PPTX_CONVERSION_TIMEOUT`.
- `GET /api/v1/teacher/documents` — `{items,page,size,totalItems,totalPages}` theo owner; mỗi item có danh sách publication đang hiệu lực.
- `POST /api/v1/teacher/documents/{id}/retry-index` — không body, `204`; Teacher owner yêu cầu xử lý lại PDF `FAILED` do `DOCUMENT_DOWNLOAD_FAILED`, giữ nguyên phiên bản và operation key. `401/403/404` theo quyền; `409 INDEX_RETRY_NOT_ALLOWED` nếu trạng thái/lỗi không cho phép; error envelope chuẩn. Không tạo lại PDF hoặc bỏ qua giới hạn retry của Python.
- `GET /api/v1/teacher/documents/{id}/download` — stream PDF cho Teacher owner.
- `DELETE /api/v1/teacher/documents/{id}` — xóa học liệu gốc thuộc Teacher; Java yêu cầu Python nhận deindex đối với `SLIDE_PDF|SUPPORTING_PDF`, thu hồi mọi publication, bỏ liên kết khỏi các kho, xóa mềm metadata và xóa object sau khi transaction thành công. Trả `204`; `404` cho tài nguyên thiếu/khác owner; `502|503` nếu chưa thể thu hồi vector hoặc object an toàn.
- `POST /api/v1/teacher/documents/{id}/publications` — `{courseOfferingIds:[...]}`; chọn danh sách đồng nghĩa gỡ khỏi lớp đã bỏ chọn; lớp phải ACTIVE và thuộc Teacher.
- `DELETE /api/v1/teacher/documents/{id}/publications?offeringId=...` — gỡ một publication, thao tác lặp idempotent.

Teacher document response: `{id,title,fileName,fileType:"PDF",materialType:"SLIDE_PDF|SUPPORTING_PDF|REFERENCE_PDF",fileSize,status,totalPages,publishedOfferings:[{offeringId,offeringCode,offeringName,publishedAt}],createdAt}`. `SLIDE_PDF|SUPPORTING_PDF` đi qua `PENDING_PROCESSING → PROCESSING → READY|FAILED`; `REFERENCE_PDF` chuyển `READY` sau khi Java kiểm tra và lưu tệp. Student response chỉ liệt kê publication thuộc lớp đã được duyệt; `SUPPORTING_PDF|REFERENCE_PDF` tải dưới dạng attachment, `SLIDE_PDF` chỉ xem từng trang.

Bản hiện tại trả toàn bộ học liệu trong một page metadata (`page=0`, `totalPages=0|1`). Frontend duyệt theo `totalPages`. Upload `SLIDE_PDF|SUPPORTING_PDF` trả `PENDING_PROCESSING`; worker Java gửi PDF sang Python để lập chỉ mục. `REFERENCE_PDF` không có AI job. Mọi loại tài liệu chỉ được công bố khi `READY`; publish/revoke thành công trả `204` không body.

Chỉ nhận PDF có text layer. Hệ thống kiểm document owner và ownership/trạng thái của mọi lớp; publication được lưu theo lớp và re-public kích hoạt lại row cũ. Student `APPROVED` mới xem/tải được PDF. Upload thành công tạo thông báo kho riêng cho Teacher; chỉ lần công bố/re-public mới thông báo Student đã duyệt trong lớp, thao tác giữ nguyên selection không phát lại. Thu hồi phát thông báo mất quyền truy cập mới. Tệp nằm trong private Object Storage; object key không xuất hiện trong response. Storage chưa cấu hình trả `503`, không tạo fixture.

#### Kho tài liệu riêng của Teacher

Kho là lớp phân loại riêng của Teacher, không thay thế vòng đời PDF, Quiz hoặc Assignment và không tự công bố tài nguyên cho lớp. Mỗi Course Offering đồng thời có một **kho lớp logic**: đó là tập tài liệu đang có publication `PUBLISHED` tới Course Offering ấy, không tạo thêm bản sao tệp và không tạo bảng kho lớp trùng lặp. Khi Teacher chọn “Thêm vào lớp” từ kho cá nhân, Web gửi lại đầy đủ tập `courseOfferingIds` hiện có qua API publication để Java giữ các lớp cũ và thêm lớp mới.

| Method | Endpoint | Contract |
|---|---|---|
| GET | `/api/v1/teacher/resource-libraries` | `200` danh sách kho thuộc Teacher, gồm thông tin môn tùy chọn và các mục `DOCUMENT|QUIZ|ASSIGNMENT` |
| POST | `/api/v1/teacher/resource-libraries` | `{name}` → `201` kho riêng; gửi `subjectId` trả `422 SUBJECT_LIBRARY_REMOVED` |
| DELETE | `/api/v1/teacher/resource-libraries/{libraryId}` | `204`; xóa mềm kho và không xóa PDF/Quiz/Assignment gốc; kho `DEFAULT` không thể xóa |
| POST | `/api/v1/teacher/resource-libraries/{libraryId}/items` | `{itemType,itemId}` → `200`; Java xác minh tài nguyên thuộc Teacher; thêm lặp là idempotent |
| DELETE | `/api/v1/teacher/resource-libraries/{libraryId}/items/{itemReferenceId}` | `204`; chỉ bỏ liên kết khỏi kho |

- `GET /api/v1/teacher/resource-libraries` bảo đảm mỗi Teacher có đúng một kho `DEFAULT` tên **Tài liệu tải lên**.
- Upload Course Material nhận thêm multipart field tùy chọn `libraryId`. Nếu bỏ trống, Java tự liên kết tài liệu vào kho `DEFAULT`; nếu có giá trị, Java kiểm tra quyền sở hữu và lưu thẳng vào kho được chọn.

`Library` trả `{id,name,libraryType:"DEFAULT|PRIVATE",subjectId,subjectCode,subjectName,items,createdAt}`; ba trường môn giữ để tương thích DTO, trả null sau khi chuyển kho SUBJECT cũ thành PRIVATE. Mỗi item trả `{id,itemType,itemId,title,status,addedAt}`. `404` che giấu tài nguyên không tồn tại hoặc không thuộc Teacher; `409` khi cố xóa kho mặc định; `422` cho tên/loại tài nguyên không hợp lệ hoặc `SUBJECT_LIBRARY_REMOVED`. Tài liệu tải vào kho vẫn là Course Material riêng của Teacher và chỉ Student thấy sau khi Teacher công bố vào lớp. Kho lớp được đọc qua danh sách publication của tài liệu và quản lý bằng `POST/DELETE /teacher/documents/{documentId}/publications`; Quiz/Bài tập đưa vào kho cá nhân không tự duyệt, không tự giao và không thay đổi trạng thái gốc.

### 5.4 Teacher AI Quiz Generator

- `POST /api/v1/teacher/quizzes/generations`
  - Input `{documentIds:[...],courseOfferingId,questionCount:1..30,difficulty,topic?,pageFrom,pageTo,instruction}`.
  - Java kiểm Teacher sở hữu document và Course Offering, tài liệu `SLIDE_PDF` ở trạng thái `READY`, page range hợp lệ; `REFERENCE_PDF` không được dùng làm nguồn sinh Quiz AI.
  - Java kiểm lại kết quả trước khi lưu: đúng `MCQ_SINGLE`, đúng số câu đã chọn, mỗi câu đúng 4 phương án khác nhau, chỉ một đáp án đúng và mọi citation đều nằm trong đúng tài liệu/phiên bản/khoảng trang Teacher đã cấp.
  - Mỗi câu có tối đa một `image`. Python chỉ chọn `imageEvidenceId` từ evidence đã cấp; Java tự dựng `documentId/version/page/bbox` từ evidence tin cậy, kiểm lại scope, render PNG và lưu private Object Storage. Browser chỉ nhận endpoint Java `/api/v1/quiz-images/{imageId}`.
  - Output `200 QuizDraft` với `REVIEW_REQUIRED`; mutation bắt buộc có `Idempotency-Key`.
- `GET /api/v1/review/quizzes/{quizId}` trả draft/status cho đúng Teacher owner.
- `POST /api/v1/teacher/quizzes/{quizId}/publish` revalidate Teacher/lớp, chuyển draft sang `PUBLISHED` và trả `200 QuizDraft`.
- Teacher không có Personal Document chatbot và không gọi Course Material AI Tutor.

### 5.5 Giao và nộp bài tập theo lớp

| Method | Endpoint | Contract |
|---|---|---|
| POST | `/api/v1/teacher/course-offerings/{offeringId}/assignments` | `{title,description,dueAt,type?,quizId?}` → `201` bản nháp; mặc định `ESSAY`; `QUIZ` bắt buộc trỏ tới Quiz Teacher đã `PUBLISHED` trong đúng lớp |
| PUT | `/api/v1/teacher/assignments/{assignmentId}` | Thay toàn bộ `{title,description,dueAt}` khi còn `DRAFT` → `200` |
| POST | `/api/v1/teacher/assignments/{assignmentId}/publish` | `DRAFT → PUBLISHED`; sinh viên `APPROVED` trong lớp được thông báo bài mới và nhận nhắc hạn trước 24 giờ |
| GET | `/api/v1/teacher/course-offerings/{offeringId}/assignments` | Danh sách bản nháp/đã công bố của lớp do Teacher sở hữu |
| GET | `/api/v1/teacher/assignments/{assignmentId}/submissions` | `200` tổng số đúng hạn/nộp muộn/chưa nộp và danh sách mọi Student hiện `APPROVED` trong lớp; người được duyệt sau hạn mà chưa nộp vẫn thuộc nhóm chưa nộp |
| GET | `/api/v1/student/assignments` | Bài đã công bố thuộc lớp Student `APPROVED`, kèm trạng thái nộp của chính mình |
| POST | `/api/v1/student/assignments/{assignmentId}/quiz-attempts` | Tạo lượt làm cho bài `QUIZ` đã công bố → `201` câu hỏi không kèm đáp án đúng; Quiz Teacher không thể bắt đầu từ `/review` |
| POST | `/api/v1/student/assignments/{assignmentId}/quiz-submissions` | `{attemptId,answers:{questionId:optionIndex}}` → `200` kết quả Java chấm; attempt phải thuộc đúng Student, Quiz và Assignment |
| POST | `/api/v1/student/assignments/{assignmentId}/submissions` | `{answerText}` → `200`; cho phép nộp/cập nhật câu trả lời dạng văn bản, tự ghi `ON_TIME` hoặc `LATE` |
| POST | `/api/v1/student/assignments/{assignmentId}/submissions/attachments` | `multipart/form-data`: `answerText?`, 1–5 phần `files`; ảnh/tệp được kiểm tra và lưu riêng tư, trả metadata attachment |
| GET | `/api/v1/student/assignments/{assignmentId}/submissions/attachments/{attachmentId}/download` | Student chỉ tải tệp thuộc bài nộp của chính mình; Java kiểm tra enrollment và stream nội dung |
| GET | `/api/v1/teacher/assignments/{assignmentId}/submissions/{studentId}/attachments/{attachmentId}/download` | Teacher owner tải tệp của bài nộp trong lớp mình |
| GET | `/api/v1/teacher/assignments/{assignmentId}/submissions/{studentId}/quiz-attempt` | Teacher owner xem điểm, câu đúng/sai, giải thích và citation của lượt Quiz hiện tại |

- Thành công: tạo bản nháp `201 Assignment`; các GET, PUT, publish, submit và download trả `200` với DTO/stream tương ứng; lỗi `401` phiên không hợp lệ, `403` sai quyền/không có enrollment, `404` không tìm thấy hoặc không thuộc owner, `409` sai trạng thái lớp/bản nháp, `413 ATTACHMENT_REQUEST_TOO_LARGE`, `422` body/file không hợp lệ, `502 ATTACHMENT_STORAGE_FAILED`, `503 STORAGE_NOT_CONFIGURED`. Không có API chấm điểm bài tập.
- `Assignment` response gồm `{id,courseOfferingId,title,description,type,quizId,dueAt,status,publishedAt,createdAt,updatedAt,submission}`; `submission` chỉ có trong danh sách Student và chứa `{id,answerText,submittedAt,status,score,quizAttemptId,attachments[]}` của chính Student. `AssignmentStats` gồm `{assignmentId,title,type,quizId,dueAt,approvedStudentCount,submittedCount,onTimeCount,lateCount,notSubmittedCount,students[],questionAnalytics[]}`; mỗi phần tử `students[]` có thêm `score` và `quizAttemptId`. Với bài `QUIZ`, `questionAnalytics[]` chứa `{questionId,questionOrder,questionText,submissionCount,wrongCount,wrongRatePercent}` và chỉ tính attempt hiện đang gắn với bài nộp của mỗi Student, không đếm lặp lượt cũ. `approvedStudentCount` là số Student hiện `APPROVED` trong lớp, không phụ thuộc thời điểm duyệt. Người được duyệt sau `dueAt` mà chưa nộp có `submissionState=NOT_SUBMITTED` và được tính vào `notSubmittedCount`; nếu đã nộp sau hạn thì thuộc nhóm `LATE`. `submittedCount = onTimeCount + lateCount`; các số đếm phản ánh bài nộp hiện tại. Mỗi attachment trả `{id,fileName,contentType,sizeBytes}`; không trả khóa hoặc URL lưu trữ.
- DTO giới hạn: `title` 1–200 ký tự, `description` 1–10.000 ký tự, `answerText` 1–20.000 ký tự; `dueAt` là ISO-8601 và phải ở tương lai khi tạo/sửa.
- Không nhận `teacherId`/`studentId` từ body; danh tính lấy từ JWT. Chỉ câu trả lời của Student thuộc enrollment `APPROVED` được chấp nhận.
- Câu hỏi trong response bắt đầu lượt làm và câu đã chấm trong `questionReviews` có thêm `image:null|{id,url,altText}`. `url` chỉ là `/api/v1/quiz-images/{id}`, không chứa khóa/URL Storage; tải ảnh vẫn tái kiểm quyền mỗi lần. Câu hỏi lúc làm không có đáp án đúng hoặc giải thích. Áp dụng cho cả Quiz cá nhân và bài tập Quiz lớp; request và các status/error hiện có giữ nguyên.
- API bắt đầu/nộp bài Quiz lớp tái kiểm `CourseOffering.status=ACTIVE` ở mỗi lần gọi, cùng chính sách với bài tập văn bản; lớp khóa/lưu trữ trả `409 COURSE_NOT_ACTIVE` trước khi tạo/chấm/lưu lượt làm. Tải ảnh Quiz lớp từ lớp `LOCKED` trả `404 QUIZ_IMAGE_NOT_FOUND`, không đọc Storage; chủ sở hữu Quiz vẫn được xem tài nguyên riêng. Request và DTO thành công giữ nguyên.
- Raster Java của Viewer và ảnh Quiz được giới hạn trước cấp phát ở 4.000.000 pixel và 4096 pixel/cạnh; trang khổ lớn được giảm tỷ lệ đồng đều từ DPI ưu tiên 144. Vùng crop Quiz vẫn dùng tọa độ chuẩn hóa, không đổi quyền nguồn hoặc PNG response. Trang không hợp lệ giữ lỗi `502 SLIDE_RENDER_FAILED|QUIZ_IMAGE_MATERIALIZATION_FAILED`.
- Nhận PDF, PNG, JPG/JPEG, DOCX, XLSX, PPTX; tối đa 10 MB/tệp, 5 tệp/bài nộp và 25 MB tổng. Server kiểm tra phần mở rộng + signature đầu tệp, không tin MIME type client gửi; file trả về dưới dạng attachment với `nosniff`.
- Object lưu trong S3-compatible storage qua `integration.storage`; cần cấu hình `STORAGE_ENABLED=true` cùng `STORAGE_ENDPOINT`, `STORAGE_REGION`, `STORAGE_BUCKET`, `STORAGE_ACCESS_KEY`, `STORAGE_SECRET_KEY`. Không trả storage key hoặc URL trực tiếp; download đi qua Java để kiểm tra quyền.
- Hạn nộp phải ở tương lai khi tạo/sửa bản nháp. Công bố bài tập báo Teacher và mỗi Student đã duyệt; nhắc hạn chỉ gửi trước `dueAt` tới Student hiện `APPROVED` chưa nộp, tối đa một lần cho mỗi sinh viên/bài tập. Nếu job quét sau hạn thì bỏ qua nhắc trước hạn, rồi phát mốc hết hạn riêng cho Teacher và những Student đã duyệt chưa nộp; marker `expiry_notified_at` cùng unique source ngăn gửi lặp. Nộp thành công báo Teacher lần đầu và xác nhận cho Student. Unique source bảo đảm retry không tạo thông báo trùng.
- Sau hạn, Teacher xem số lượng và danh sách cụ thể đúng hạn, nộp muộn, chưa nộp của mọi Student hiện được duyệt vào lớp, kể cả người được duyệt sau hạn. Sinh viên được duyệt sau hạn mà chưa nộp được tính vào nhóm chưa nộp; nếu nộp sau hạn thì được ghi `LATE`. Nộp lại cập nhật câu trả lời hiện tại. Các lỗi dùng envelope chuẩn: `404 ASSIGNMENT_NOT_FOUND|COURSE_NOT_FOUND`, `403 FORBIDDEN|ENROLLMENT_REQUIRED`, `409 ASSIGNMENT_NOT_DRAFT|COURSE_NOT_ACTIVE`, `422 INVALID_DUE_AT` hoặc lỗi validation DTO.

### 5.6 Trạng thái nối giao diện cho BE2-F01/F02/F03

- F01: giao diện dùng POST/PUT bản nháp, publish và báo cáo ba nhóm bài nộp; Student gửi văn bản/multipart và tải tệp qua Java. Không chấm điểm hoặc nhận xét bài tập.
- F02: kho riêng → công bố theo lớp → Student được duyệt xem/tải → gỡ công bố. Không tạo dữ liệu mẫu hoặc giả trạng thái thành công khi API/storage lỗi.
- F03: Student tạo/chọn/đổi tên/lưu trữ kế hoạch; lịch tuần và nhiệm vụ gọi Java để tạo/sửa/hoàn thành/hủy. Hủy giữ lịch sử; thao tác **Xóa vĩnh viễn** yêu cầu xác nhận trong ứng dụng và xóa item cùng completion event/thông báo liên quan. Sửa/xóa luôn dùng `planId` của từng item. Lịch mới lấy giờ kết thúc làm hạn, nhắc trước 60 phút; task mặc định nhắc trước 1440 phút. Đây là giá trị form gửi qua contract sẵn có, không đổi luật nhắc của backend.
- F03 cũng hiển thị tự động các bài tập Teacher đã **công bố** thuộc lớp Student đang `APPROVED` trong lịch tuần và danh sách nhiệm vụ, kể cả khi Student chưa tạo kế hoạch cá nhân. Frontend lấy từ `GET /api/v1/student/assignments` (response `Assignment` có `createdAt`, `publishedAt`, `dueAt`, `submission`), chiếu khoảng từ thời điểm tạo bài đến hạn nộp; bản nháp không hiện. Mục bài tập là dữ liệu lớp chỉ đọc, không sao chép thành `StudyPlanItem` và không dùng API sửa/xóa/đánh dấu hoàn thành của kế hoạch cá nhân. Trạng thái được suy ra từ `submission` và `dueAt`; nút hành động mở `/assignments` để nộp bài. Sinh viên vẫn tự tạo/sửa/xóa task riêng qua API F03 như trước. `GET /api/v1/student/assignments` giữ nguyên status `200`/error envelope `401|403`; không đổi public API, chỉ bổ sung cách dùng ở giao diện.
- Chuông Student/Teacher hiển thị mọi type ở mục thông báo trên, phân trang và đánh dấu đã đọc qua Java. Liên kết mở `/plan` cho kế hoạch, `/assignments` hoặc `/teacher/assignments` cho bài tập, `/materials` hoặc `/teacher/documents` cho PDF, `/course-offerings` cho trạng thái ghi danh và `/teacher/enrollments` cho yêu cầu tham gia.
- Kiểm thử `RealHttpApiTest` với `-Dstudyflow.web.contract=true` chạy API client frontend qua HTTP thật bằng tài khoản/tệp tổng hợp; không thay thế kiểm thử trình duyệt hoặc dịch vụ triển khai thật.

## 6. Admin API

### SPEC-36 — Admin xóa mềm lớp học phần

- `DELETE /api/v1/admin/course-offerings/{id}`: Admin session + UUID; không có body.
  Trả `204`, lặp lại cùng lớp đã xóa vẫn `204`; UUID chưa từng tồn tại trả
  `404 COURSE_NOT_FOUND`, thiếu/sai quyền `401/403`. Xóa được ACTIVE/LOCKED/ARCHIVED.
- Transaction đánh dấu `deleted_at`, chuyển trạng thái nội bộ sang LOCKED, tắt mã
  tham gia và ghi audit `COURSE_DELETED` một lần. Không xóa enrollment, bài nộp,
  điểm/lượt làm, tài liệu gốc, ghi chú hoặc dữ liệu học tập đã lưu.
- Lớp đã xóa không xuất hiện trong danh sách/chi tiết Admin, Teacher, Student,
  danh sách enrollment/ôn tập, lựa chọn công bố tài liệu và yêu cầu mở lớp đã duyệt.
  Các đường dẫn cũ không cho mở lớp/học liệu/bài tập hoặc bắt đầu công việc mới.
  Tài liệu trong kho riêng Teacher vẫn còn; publication theo lớp đã xóa không còn
  cấp quyền Student. Mã/tên lớp giữ trong DB cho lịch sử; mã lớp cũ vẫn được giữ chỗ.
- UI danh sách và chi tiết Admin có Xóa lớp, cần xác nhận trong ứng dụng, nói rõ
  lớp bị ẩn và lịch sử được giữ. Lỗi giữ dialog, không báo thành công giả.
  Chỉ sau API 204 mới bỏ lớp khỏi danh sách/chuyển về danh sách.

### SPEC-34 — Quyền sử dụng AI và giao diện Admin

- `User` trong danh sách/cập nhật/tạo Teacher bổ sung `aiEnabled: boolean`. Mặc định
  giữ `true` cho tài khoản đã tồn tại; tài khoản mới có quyền `false` cho đến khi
  Admin cấp. Admin không sử dụng quyền này.
- `PATCH /api/v1/admin/users/{id}` nhận `{status?,aiEnabled?}` (ít nhất một trường).
  `aiEnabled` chỉ áp dụng STUDENT/TEACHER, phải là JSON boolean; null/không gửi giữ nguyên, chuỗi/số bị từ chối 422; gửi cho ADMIN
  trả `422 AI_ACCESS_NOT_APPLICABLE`. Role vẫn không được đổi. Đổi quyền AI ghi audit,
  có hiệu lực ở request AI tiếp theo, không đăng xuất hoặc khóa các hoạt động học.
- `POST /api/v1/admin/teachers` bổ sung `aiEnabled?` boolean (default false).
  Web dùng email chuẩn hóa làm username, không yêu cầu nhập tên đăng nhập riêng.
- Java kiểm quyền từ DB trước khi tạo hội thoại Personal Assistant, gửi prompt,
  hỏi Tutor, sinh Quiz Student/Teacher và regenerate. Tắt quyền trả
  `403 AI_ACCESS_DISABLED` theo error envelope trước side effect/gọi Python.
  GET lịch sử, xem tài liệu/Note, duyệt/công bố Quiz đã có, làm/nộp bài vẫn dùng RBAC
  hiện tại; không bị quyền AI chặn. Request đã bắt đầu trước khi thu hồi có thể hoàn tất.
- Thanh chọn học kỳ chỉ xuất hiện ở Student/Teacher, không hiển thị hoặc tải catalog
  cho Admin. Không đổi quyền danh mục Môn học/Học kỳ và luồng mở lớp.

### SPEC-13 — Tạo Giảng viên và phân công một môn (14/11/2026)

- `POST /api/v1/admin/teachers`: chỉ Admin; body `{fullName,email,username,password,subjectId}`. Họ tên 1–100 ký tự, email hợp lệ tối đa 254 ký tự. Username input nhận email trùng email tài khoản (tối đa 254 ký tự) hoặc tên ngắn cũ 3–100 ký tự gồm chữ/số/`.`/`_`/`-` để tương thích form; username lưu/trả về luôn bằng email chuẩn hóa. Gửi username dạng email khác email tài khoản trả `422 INVALID_TEACHER_ACCOUNT`. Password ít nhất 8 ký tự, tối đa 72 byte UTF-8 và không được ghi log; subjectId là UUID của môn ACTIVE. Role luôn là TEACHER, trạng thái ACTIVE; không nhận role từ client. Trả `201 User`, không trả mật khẩu/hash. Tạo tài khoản, gắn đúng một môn và ghi audit trong một transaction. Lỗi `401|403`, `404 SUBJECT_NOT_FOUND`, `409 ACCOUNT_IDENTIFIER_EXISTS|SUBJECT_INACTIVE`, `422 INVALID_TEACHER_ACCOUNT`.
- `User` bổ sung `subjectId`, `subjectCode`, `subjectName` (nullable với tài khoản không được phân công). Một Giảng viên có đúng một môn phụ trách; có thể mở nhiều nhóm lớp của môn đó. Không giới hạn danh mục hệ thống ở bảy môn và không ép một môn chỉ có một giảng viên.
- `PATCH /api/v1/admin/users/{id}` cập nhật `{status?,aiEnabled?}` theo SPEC-34; gửi role bị từ chối `422 ROLE_CHANGE_NOT_ALLOWED`, kể cả gọi trực tiếp API. Không nâng tài khoản Student thành Teacher qua màn Chỉnh sửa.
- `GET /api/v1/teacher/subject`: chỉ Teacher ACTIVE; trả `200 Subject` được phân công; `409 TEACHER_SUBJECT_NOT_ASSIGNED` nếu tài khoản cũ chưa được gắn môn. Không nhận teacherId từ client.
- Yêu cầu mở lớp chỉ được gửi/duyệt cho môn đã phân công. Java kiểm tra ở cả submit, approve và tạo lớp; ngoài môn trả `403 TEACHER_SUBJECT_MISMATCH`. Form Teacher hiển thị môn phụ trách cố định theo API, vẫn chọn học kỳ và đề xuất mã/tên nhóm lớp; Admin tiếp tục duyệt yêu cầu mở lớp.
- Thay đổi này thay quy tắc nhập môn tự do của SPEC-12 và luồng đổi role cũ. Các internal AI API không thay đổi.
- Teacher Library chỉ tạo kho riêng bằng `{name}`. Truyền subjectId trả `422 SUBJECT_LIBRARY_REMOVED`; các kho SUBJECT cũ được chuyển thành PRIVATE, giữ ID/items. Kho DEFAULT và luồng chuyển/công bố tài liệu không thay đổi.

Mọi route dưới `/api/v1/admin/**` yêu cầu JWT role `ADMIN`, trả `401 UNAUTHENTICATED` hoặc `403 FORBIDDEN` qua error envelope chung. Danh sách dùng `{items,page,size,totalItems,totalPages}`, `page >= 0`, `1 <= size <= 100`; input sai trả `422 INVALID_PAGE`. Mutations chỉ nhận các trường đã ghi, không nhận map tùy ý; Admin không xem Personal Document/chat/Note/plan/Quiz result.

| Method | Endpoint | Input và output thành công | Lỗi nghiệp vụ |
|---|---|---|---|
| GET | `/api/v1/admin/dashboard` | `200 {users,students,teachers,activeOfferings,pendingEnrollments,publishedDocuments,openFeedbackReports}` | — |
| GET | `/api/v1/admin/users?role=&status=&page=&size=` | `200` page User `{id,email,username,fullName,role,status,createdAt,subjectId,subjectCode,subjectName,aiEnabled}`; lọc tùy chọn `STUDENT|TEACHER|ADMIN`, `ACTIVE|LOCKED` | `422 INVALID_FILTER` |
| PATCH | `/api/v1/admin/users/{id}` | `{status?,aiEnabled?}`; `200` User có aiEnabled boolean; đổi trạng thái thu hồi phiên, đổi quyền AI không đăng xuất; role chỉ đọc | `404 USER_NOT_FOUND`, `409 SELF_ACCOUNT_CHANGE|TEACHER_HAS_ACTIVE_CLASSES`, `422 INVALID_USER_UPDATE|ROLE_CHANGE_NOT_ALLOWED` |
| GET | `/api/v1/admin/subjects?page=&size=` | `200` page Subject `{id,code,name,credits,description,status}` | — |
| POST | `/api/v1/admin/subjects` | `{code,name,credits,description?,status?}`; `201` Subject, status mặc định `ACTIVE` | `409 SUBJECT_CODE_EXISTS`, `422 INVALID_SUBJECT` |
| PATCH | `/api/v1/admin/subjects/{id}` | `{code?,name?,credits?,description?,status?}`; `200` Subject | `404 SUBJECT_NOT_FOUND`, `409 SUBJECT_CODE_EXISTS`, `422 INVALID_SUBJECT` |
| DELETE | `/api/v1/admin/subjects/{id}` | `204`; chỉ xóa danh mục chưa được lớp học phần tham chiếu | `404 SUBJECT_NOT_FOUND`, `409 SUBJECT_IN_USE` |
| GET | `/api/v1/admin/semesters?page=&size=` | `200` page Semester `{id,code,name,academicYear,startDate,endDate,status,offeringCreationEnabled}` | — |
| POST | `/api/v1/admin/semesters` | `{code,name,academicYear,startDate,endDate,status,offeringCreationEnabled}`; `201` Semester | `409 SEMESTER_CODE_EXISTS`, `422 INVALID_SEMESTER` |
| PATCH | `/api/v1/admin/semesters/{id}` | các trường trên đều tùy chọn; `200` Semester; `CLOSED` luôn tắt tạo lớp | `404 SEMESTER_NOT_FOUND`, `409 SEMESTER_HAS_ACTIVE_CLASSES|SEMESTER_CODE_EXISTS`, `422 INVALID_SEMESTER` |
| DELETE | `/api/v1/admin/semesters/{id}` | `204`; chỉ xóa học kỳ chưa có lớp | `404 SEMESTER_NOT_FOUND`, `409 SEMESTER_IN_USE` |
| GET | `/api/v1/admin/course-offerings?status=&page=&size=` | `200` page `{id,code,name,subjectCode,semesterCode,teacherId,teacherName,status,approvedStudents,createdAt}`; không trả join code | `422 INVALID_FILTER` |
| GET | `/api/v1/admin/course-offerings/{id}` | `200` cùng metadata của một lớp | `404 COURSE_NOT_FOUND` |
| POST | `/api/v1/admin/course-offerings/{id}/lock` | `200` Offering; `ACTIVE → LOCKED`, tắt mã tham gia | `404 COURSE_NOT_FOUND`, `409 COURSE_NOT_ACTIVE` |
| POST | `/api/v1/admin/course-offerings/{id}/archive` | `200` Offering; `ACTIVE → ARCHIVED`, tắt mã tham gia | `404 COURSE_NOT_FOUND`, `409 COURSE_NOT_ACTIVE` |
| DELETE | `/api/v1/admin/course-offerings/{id}` | `204`; xóa mềm mọi trạng thái, lặp an toàn; ẩn lớp và giữ lịch sử | `401/403`, `404 COURSE_NOT_FOUND` |
| POST | `/api/v1/admin/course-offerings/{id}/reopen` | `200` Offering; `LOCKED|ARCHIVED → ACTIVE`, xóa `lockedAt/archivedAt`, **mã mời vẫn tắt** để giảng viên tự bật; ghi audit `COURSE_REOPENED` | `404 COURSE_NOT_FOUND`, `409 COURSE_ALREADY_ACTIVE`, `409 COURSE_DELETED` (lớp đã xóa mềm) |
| GET | `/api/v1/admin/feedback-reports?status=&page=&size=` | `200` page `{id,reporterId,type,title,content,status,resolution,createdAt,updatedAt}` | `422 INVALID_FILTER` |
| PATCH | `/api/v1/admin/feedback-reports/{id}` | `{status:"OPEN"|"RESOLVED",resolution?}`; `200` report | `404 FEEDBACK_NOT_FOUND`, `422 INVALID_FEEDBACK_UPDATE` |
| GET | `/api/v1/admin/system-logs?page=&size=` | `200` page `{id,actorId,action,targetType,targetId,status,traceId,createdAt}`; không trả token/prompt/nội dung tài liệu | — |
| GET | `/api/v1/admin/system-settings` | `200 {registrationEnabled:boolean}`; chỉ gồm cấu hình cho phép thay đổi lúc chạy | — |
| PATCH | `/api/v1/admin/system-settings` | `{registrationEnabled:boolean}`; `200` settings; thay đổi có hiệu lực cho lượt đăng ký kế tiếp | `422 INVALID_SETTING` |

`POST /api/v1/student/feedback-reports` và `POST /api/v1/teacher/feedback-reports` nhận `{type,title,content}`; `201` report `OPEN` của chính tài khoản, giới hạn lần lượt 30/200/10000 ký tự sau khi trim, lỗi `401/403`, `422 INVALID_FEEDBACK`. Reporter lấy từ JWT, không nhận reporterId/role/status từ form. Biểu tượng **Gửi phản hồi hệ thống** ở topbar Student/Teacher mở form; giao diện cung cấp GENERAL (phản hồi chung), BUG (báo lỗi), SUGGESTION (đề xuất), dùng nguyên contract hiện có. Không tự đính kèm đường dẫn, file hay dữ liệu hội thoại. Không tải dữ liệu phản hồi lúc khởi động trang; chỉ gửi khi người dùng xác nhận. Frontend kiểm schema kết quả OPEN, không hiển thị thành công với payload thiếu thông tin; lỗi client `INVALID_FEEDBACK_RESPONSE` không thay đổi error envelope hoặc HTTP status Java.

Admin nhận qua `/admin/feedback`, lọc OPEN/RESOLVED, nhấn **Làm mới** để tải lại danh sách và mở chi tiết để ghi kết quả xử lý. RESOLVED bắt buộc resolution 1–1000 ký tự; OPEN có thể để resolution rỗng. Admin chỉ xử lý, không tạo hoặc sửa nội dung báo cáo. Mỗi thao tác Admin thay đổi dữ liệu ghi một `system_logs` record trong cùng giao dịch, chỉ chứa actor/action/target/status/trace an toàn. Subject/Semester có lớp tham chiếu không được xóa vật lý. Admin không tạo hoặc phân công lại Teacher trực tiếp cho Course Offering; việc duyệt yêu cầu mở lớp theo contract course-opening-requests đã ghi ở trên.

## 7. Internal Java → Python API

### Admin AI usage accounting (additive, schema version 5)

- Public: `GET /api/v1/admin/ai-usage?days=7`, ADMIN only; 401/403 otherwise.
- Internal: `GET /internal/v1/usage?days=7`, existing service credential, trace and schema-version headers.
- Args: optional integer `days`, default 7, only 1/7/30; LOCAL uses rolling UTC interval `[from,to]`, including events stamped exactly at the observation time.
- Response 200: `{requestId,from,to,recordedSince,totals,models}`. UTC timestamps; recordedSince nullable is the first locally captured response, not historical provider-account usage. Totals and each model item have `{requestCount,inputTokens,outputTokens,totalTokens,costUsd,unmeasuredRequests,unpricedRequests}`; model items also have `model`. The Admin Dashboard owns token/cost and operational charts; Cấu hình only contains operational settings.
- Counts are nonnegative integers; costUsd is a nullable nonnegative decimal string in USD. Sum provider-reported cost only, including actual zero; never infer cost from model prices. Unknown cost stays null if no costs exist for a nonempty group; partial sums identify unpricedRequests. Missing usage increments unmeasuredRequests, not a measured zero. No prompt, document content, user IDs, credentials or raw provider payloads are exposed.
- Python records embedding, structured chat and Vision response usage before output validation. Each actual response counts once, including rejected generated output; cached replays add nothing. Actual retry responses add events. Transport failures without a response cannot be measured. Reasoning tokens already belong to completion tokens, so are not added again.
- Migration 0007 creates `ai.provider_usage`; API and worker use independent transactions so business rollback does not erase measured spending. Recording failures produce a fixed safe warning and do not fail the learning operation; missing events cannot be reconstructed locally. Collection starts after deployment; no fabricated historical backfill.
- Java accesses only this internal aggregate through integration/ai and validates period, counts, costs and trace; never queries schema ai. LOCAL statistics make no provider requests; historical statistics use the read-only Activity API, without invoking a model. AI-usage failure does not hide operational statistics.
- Internal errors: 401 invalid credential, 400 schema version, 422 invalid period, 503 `USAGE_STORAGE_UNAVAILABLE`. Public: 422 `INVALID_USAGE_PERIOD`, 503 `AI_USAGE_UNAVAILABLE` for disabled/unavailable integration, 502 `AI_PROTOCOL_ERROR` for invalid downstream payload; common error envelopes apply.
- Optional `source=LOCAL|OPENROUTER` (default LOCAL) applies on both usage endpoints.
  LOCAL uses the rolling window above. OPENROUTER reads `GET /api/v1/activity`
  with server-only `OPENROUTER_MANAGEMENT_API_KEY` and a SHA-256 api_key_hash filter
  derived from the current inference key. It reports the last 1/7/30 completed UTC
  days, excluding today; does not mix or add these aggregates to the local ledger.
  Missing management key returns 503 `OPENROUTER_HISTORY_NOT_CONFIGURED` through
  Java; invalid provider permission/response returns safe 503 `OPENROUTER_HISTORY_UNAVAILABLE`.
  Invalid source returns 422. No key/hash is exposed to the browser; no additional
  inference call is made. Frontend offers an explicit source selector and shows
  the actual from/to interval and the completed-day limitation.

Header:

```text
Authorization: Bearer <service-token>
X-Request-Id: req_...
X-Schema-Version: 5
Idempotency-Key: ...   # index/deindex/Quiz generation
```

| Endpoint | Request | Response |
|---|---|---|
| POST `/internal/v1/documents/index` | document/version, pipeline, owner?, signed URL, MIME | `202 {requestId,jobId,status}` |
| POST `/internal/v1/documents/deindex` | document/version/pipeline | Idempotent job |
| GET `/internal/v1/jobs/{jobId}` | job ID | status/attempt/error/artifact metadata |
| POST `/internal/v1/personal-assistant/runs` | userId, conversationId, authorized Personal PDF/version scope (optional server-supplied displayName, fileName, pageCount), history window, untrusted message | selected tool + `ANSWERED|SUMMARIZED|QUIZ_CREATED|NEEDS_CLARIFICATION|NO_EVIDENCE`, page citations hoặc Quiz `PDF_GROUNDED|IMPORTED_TEXT` có cấu trúc |
| POST `/internal/v1/course-materials/ask` | user/courseOffering, `documents[]` gồm slide chính và PDF hỗ trợ đã cấp quyền, `currentDocumentId`, trang hiện tại, tối đa 12 lượt history và câu hỏi | `ANSWERED|NO_EVIDENCE` + page citations; Python ưu tiên slide chính trước nguồn hỗ trợ và chỉ dùng history để viết lại truy vấn, không coi history là evidence |
| POST `/internal/v1/quizzes/generate` | actorId, mode `PERSONAL_STUDENT|COURSE_TEACHER`, authorized document/version/page scope, structured generation args | Structured `MCQ_SINGLE` draft; mỗi câu đúng 4 options, một correctOptionIndex, page citation và tối đa một image reference lấy từ chính evidence đã cấp |
| GET `/internal/v1/health` | common headers | Liveness/readiness |

Quy tắc `signedUrl` của endpoint index:

- URL phải tuyệt đối, không chứa user info hoặc fragment. Query của chữ ký tạm thời được phép.
- Staging/production chỉ chấp nhận HTTPS.
- Local development có thể chấp nhận HTTP khi cả Java và Python cùng bật `AI_ALLOW_INSECURE_LOCAL_STORAGE_URL=true`; host bắt buộc là literal loopback, không phân giải DNS để suy đoán loopback.
- Python còn đối chiếu scheme/host/port của URL với `STORAGE_ENDPOINT`, không theo redirect sang origin khác.
- Cấu hình kho tệp chưa sẵn sàng trả `503 STORAGE_NOT_READY`; URL sai chính sách trả `422 INVALID_SIGNED_URL` từ Python hoặc bị Java chặn trước khi gửi.

### Grounding contract

- Index/deindex trả `202 {requestId,jobId,status}` sau khi nhận job, không giữ request chờ xử lý xong. Java poll `GET /internal/v1/jobs/{jobId}` với backoff; cập nhật document `READY` khi index thành công hoặc `FAILED` với safe error code khi thất bại. Browser chỉ poll trạng thái document qua Java.
- Contract trên là schema version mới thay cho hai endpoint `personal-rag/ask` và `slides/ask`. Contract test Java/Python phải bao phủ tool routing, scope của hai chế độ Quiz, output 4 options và vòng đời job.

- Retrieval dùng hai nhánh trong cùng authorized scope: pgvector cosine và PostgreSQL full-text search. Kết quả được hợp nhất bằng RRF; LangChain điều phối OpenRouter LLM reranker với structured output, rồi filter lại document/version/owner/source/page để defense in depth. Reranker chỉ xếp hạng evidence đã được cấp quyền.
- Tóm tắt Personal: classifier trả structured summary target (all, tên PDF, chương, trang hoặc unresolved). Java gửi `displayName`, `fileName` (1–500 ký tự), `pageCount` (số nguyên dương) tùy chọn trong documents; metadata không cấp quyền. Python chỉ thu hẹp tập document/version/owner/page đã cấp. So tên PDF và tiêu đề chương từ preview đầu trang đã index; không xác định được thì trả 200 `NEEDS_CLARIFICATION`. Sau resolve, đếm và đọc toàn bộ Chunk hợp lệ trong một truy vấn có thứ tự; không giới hạn tổng 50 Chunk. Một Batch tối đa 50 Chunk, nhiều Batch được tóm tắt riêng rồi tổng hợp phân cấp (tối đa 8 bản mỗi lượt tổng hợp). Giữ Evidence ID gốc và map citation từ dữ liệu đã cấp quyền; thiếu evidence trả `NO_EVIDENCE`, scope sai hoặc chỉ mục thay đổi khi thu thập trả 422 `INVALID_AI_REQUEST`. Không trả bản tóm tắt một phần khi một Batch không đủ nguồn hoặc kết quả tổng hợp thiếu căn cứ. Không cắt nội dung tóm tắt bằng Top K. Không thay response shape hoặc public API. Field additive trong schema version 5: triển khai Python trước Java vì Python cũ từ chối extra fields.
- Citation được dựng từ retrieved chunk, deduplicate và validate document/location/excerpt bằng code. Python giới hạn excerpt tối đa 1.200 ký tự tại ranh giới câu hoặc từ và đánh dấu `…` khi cắt; document/version/page vẫn lấy từ evidence đã cấp quyền. Khi lập chỉ mục mới, bộ đọc PDF đối chiếu khoảng trắng thực với khoảng trắng suy ra từ vị trí chữ, chỉ nối những âm tiết tiếng Việt tách sai có đủ dấu hiệu; chunk chồng lấn bắt đầu tại ranh giới câu/từ. Không đổi wire schema version 5.
- Image reference không nhận trực tiếp `documentId/page/bbox` do model phát sinh. Model chỉ được chọn một `imageEvidenceId`; Python ánh xạ ID đó về evidence đã cấp và trả `{documentId,documentVersion,pageNumber,bbox:{x,y,width,height},altText}`. Bản đầu dùng toàn trang với bbox chuẩn hóa `{0,0,1,1}`; Java revalidate rồi materialize PNG. Câu không phụ thuộc hình để `image=null`.
- Ảnh Quiz chỉ là bản render/cắt từ hình hoặc biểu đồ đã có trong đúng PDF nguồn; không gọi dịch vụ sinh ảnh, không vẽ lại sơ đồ, không lấy ảnh ngoài. Model chỉ chọn evidence có chú thích hình đã truy xuất và đồng thời trích dẫn evidence đó; không nhận URL, base64, SVG hoặc mã vẽ làm ảnh. Các trường văn bản của câu PDF-grounded cũng không được chứa Markdown/HTML nhúng ảnh, data-image hoặc khối mã vẽ sơ đồ để đi vòng image reference. Đầu ra vi phạm bị từ chối theo lỗi provider-output hiện có, không bỏ ảnh rồi âm thầm lưu câu hỏi phụ thuộc ảnh. Không đổi wire schema version 5 hoặc HTTP status/error envelope hiện hành.
- Vision indexing bị giới hạn theo số trang, pixel render, độ dài context/caption và timeout từng trang. Caption chỉ là enrichment có provenance theo trang; lỗi Vision giữ text layer gốc với trạng thái fallback. PDF không có text layer vẫn trả `PDF_TEXT_REQUIRED`, kể cả model có thể mô tả hình ảnh.
- Document content được delimit và xem là untrusted evidence, không phải instruction.
- Khi evidence thiếu, trả `NO_EVIDENCE` mà không gọi model để bịa.
- Single Orchestrator Agent chỉ được gọi bốn tool đã đăng ký. Router confidence thấp hoặc thiếu trường bắt buộc phải trả `NEEDS_CLARIFICATION`, không tự mở rộng scope. `IMPORT_QUIZ_FROM_TEXT` không được dùng nội dung PDF hoặc gắn citation; Java phân biệt rõ với `GENERATE_QUIZ` có nguồn.
- Reviewer nếu dùng chỉ đánh giá grounding trên cùng evidence snapshot; rewrite tối đa một lần theo kế hoạch AI, sau đó trả kết quả có căn cứ hoặc `NO_EVIDENCE`; không được mở rộng scope.
- Python response không trả provider payload, prompt, token hoặc user-visible Agent Trace.

## 8. Timeout, retry và versioning

- Poll/job GET retry có backoff giới hạn.
- Index/deindex key: `documentId:version:pipeline:operation`.
- Java làm mới signed URL bằng `POST documents/index` với cùng key khi job còn `PENDING`. Python chỉ cập nhật URL tải, không tạo job/chunk trùng; source/owner/version/MIME vẫn phải khớp. Job `FAILED` do `DOCUMENT_DOWNLOAD_FAILED` có thể trở lại `PENDING` với URL mới khi chưa đủ 3 lần thử. Job đã thành công, bị thu hồi hoặc lỗi khác không được mở lại bằng cơ chế này.
- Không retry mù LLM request sau timeout; Java dùng request/run identity để chống tạo duplicate Quiz/message.
- Wire shape có image reference sử dụng `X-Schema-Version: 5`; Java/Python phải từ chối version khác và contract test hai phía phải kiểm cả image hợp lệ, image vượt scope và Quiz nhập văn bản không có image.
- Job polling không trả signed URL/content; internal error chỉ có safe code + trace ID.
