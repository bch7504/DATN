# Thiết kế lớp — Giảng viên giao bài tập và xem bài nộp

Ngày đối chiếu code: 30/10/2026. Bản thiết kế luồng chính trình diễn MVP, để dựng trong Visual Paradigm theo ba vùng View – DAO – Entity.

## 1. Phạm vi và quy ước

- Luồng duy nhất: danh sách bài tập → tạo bài tập → lưu nháp → mở chi tiết → công bố → xem thông báo công bố → xem tình trạng nộp → mở xem tệp bài nộp.
- Điều kiện đầu vào: Teacher đã đăng nhập, có lớp đang hoạt động và có Student được duyệt. Đến bước xem bài, Student đã nộp bài có tệp qua luồng Student riêng.
- Lưu nháp là bước lưu dữ liệu bắt buộc trong code trước khi công bố, không phải nhánh chỉnh sửa. Không đưa màn sửa nháp hoặc thao tác cập nhật bài đã tạo vào hình này.
- Sơ đồ chỉ thể hiện đường đi thành công. Sửa/xóa bài, tải tệp về, nộp lại, nhắc hạn, báo hết hạn, xử lý lỗi và retry email nằm ngoài phạm vi trình diễn này. Các tính năng đó trong ứng dụng được giữ nguyên.
- Công bố vẫn tạo thông báo trong ứng dụng và xếp hàng email cho Student đủ điều kiện; vì vậy các lớp thông báo/outbox vẫn tham gia luồng.
- Tên View kết thúc bằng `.view`; tên DAO kết thúc bằng `DAO`; Entity dùng tên nghiệp vụ bình thường.
- Các tên DAO là tên thiết kế ánh xạ tới Repository/Store/Port có thật; không phải các file `...DAO.java` hiện có.
- Lời gọi thật đi qua Java API và application service. Phụ thuộc View → DAO trong mô hình rút gọn không có nghĩa frontend kết nối trực tiếp database.
- `AssignmentService` và `NotificationService` vẫn sở hữu luật nghiệp vụ, kiểm quyền và phối hợp truy cập dữ liệu. Không chuyển các luật này vào DAO chỉ để giống mẫu trình bày.
- Lược getter/setter, constructor JPA, loading/error và chi tiết HTTP trong hình.

**Phạm vi luồng này gồm 5 View, 10 DAO và 10 Entity.** View gồm 3 màn theo route và 2 popup. Enum và DTO không được tính là bảng dữ liệu; thuộc tính Entity giữ để đối chiếu code, còn phương thức chỉ chọn phần tham gia luồng chính.

### Trình tự trình diễn

1. Teacher mở danh sách bài tập và bấm **Giao bài tập**.
2. Chọn lớp hiện có, nhập tiêu đề, hướng dẫn và hạn nộp hợp lệ.
3. Bấm **Lưu bản nháp**; hệ thống lưu bài DRAFT và mở trang chi tiết.
4. Bấm **Công bố**; hệ thống lưu PUBLISHED, tạo thông báo Teacher/Student và xếp hàng email cho Student đủ điều kiện.
5. Teacher mở chuông để xem và đánh dấu đã đọc thông báo công bố.
6. Sau khi Student đã nộp qua luồng riêng, Teacher mở chi tiết bài tập và xem bảng tình trạng nộp. Thông báo bài nộp là sự kiện đầu vào từ luồng Student.
7. Teacher bấm xem tệp của một bài nộp; hệ thống mở popup PDF/ảnh.

## 2. Vùng View

Tên View là tên thiết kế; không khẳng định mỗi View là một class TypeScript hoặc một file riêng.

| View | Màn thực tế | Thuộc tính | Thao tác |
| --- | --- | --- | --- |
| `TeacherAssignments.view` | `/teacher/assignments` | `offerings: CourseOffering[]`; `offeringId: UUID [0..1]`; `items: CourseAssignment[]` | `changeOffering(offeringId: UUID): void`; `openAssignment(item: CourseAssignment): void`; mở màn tạo mới |
| `NewAssignment.view` | `/teacher/assignments/new` | `offerings: CourseOffering[]`; `offeringId: UUID`; `title: String`; `description: String`; `dueAt: DateTime` | `loadEditor(): Promise<void>`; `saveDraft(): Promise<void>` |
| `AssignmentDetail.view` | `/teacher/assignments/{assignmentId}` | `assignment: CourseAssignment`; `offering: CourseOffering`; `report: AssignmentStats [0..1]` | `loadDetail(): Promise<void>`; `publish(): Promise<void>`; `refreshReport(): Promise<void>`; `previewAttachment(studentId: UUID, attachmentId: UUID, fileName: String): Promise<void>` |
| `AssignmentPreview.view` | Popup trong màn chi tiết | `url: String`; `fileName: String`; `contentType: String` | hiển thị PDF/ảnh; `closePreview(): void` |
| `NotificationBell.view` | Chuông và popup dùng chung của Teacher | `userId: UUID`; `notifications: StudentNotification[]`; `unreadOnly: boolean`; `unreadCount: int [0..1]`; `page: int`; `totalPages: int` | `refreshUnreadCount(): Promise<void>`; `loadPage(nextPage: int, append: boolean): Promise<void>`; `markRead(notificationId: UUID): Promise<void>` |

- `NewAssignment.view` dùng component `AssignmentEditor` ở chế độ tạo mới. Chế độ sửa của component không được mô hình hóa trong luồng này.
- Bảng tình trạng nộp nằm trong `AssignmentDetail.view`; hiện không có màn/route độc lập cho danh sách bài nộp.
- `AssignmentPreview.view` là biên giao diện mô hình hóa từ popup nhúng; chưa có component/file riêng. `url` là object URL tạm sau khi Java trả nội dung tệp, không phải storage key hay URL S3 công khai.
- Chuông có tên component `NotificationBell`, dù file vẫn tên `student-notification-bell.tsx`.
- User ID được lấy từ phiên đăng nhập; người dùng không nhập ID để tự nhận quyền.

## 3. Vùng DAO

Service phải kiểm tra Teacher đang hoạt động và quyền sở hữu lớp/bài tập trước khi trả dữ liệu. Các phương thức truy cập dữ liệu không tự cấp quyền.

| DAO thiết kế | Ánh xạ trong code | Phương thức cho phạm vi này |
| --- | --- | --- |
| `UserAccountDAO` | `UserAccountStore` | `findById(id: UUID): UserAccount [0..1]`; `findAllByIdIn(ids: UUID[]): UserAccount[]` |
| `SubjectDAO` | `SubjectRepository` | `findAllById(ids: UUID[]): Subject[]` |
| `SemesterDAO` | `SemesterRepository` | `findAllById(ids: UUID[]): Semester[]` |
| `CourseOfferingDAO` | `CourseOfferingRepository` | `findById(id: UUID): CourseOffering [0..1]`; `findByTeacherId(teacherId: UUID): CourseOffering[]` |
| `CourseEnrollmentDAO` | `CourseEnrollmentRepository` | `findByCourseOfferingIdAndStatus(offeringId: UUID, status: EnrollmentStatus): CourseEnrollment[]` |
| `CourseAssignmentDAO` | `CourseAssignmentRepository` | `findById(id: UUID): CourseAssignment [0..1]`; `findByCourseOfferingIdOrderByCreatedAtDesc(offeringId: UUID): CourseAssignment[]`; `save(item: CourseAssignment): CourseAssignment` |
| `AssignmentSubmissionDAO` | `AssignmentSubmissionRepository` | `findByAssignmentId(assignmentId: UUID): AssignmentSubmission[]`; `findByAssignmentIdAndStudentId(assignmentId: UUID, studentId: UUID): AssignmentSubmission [0..1]` |
| `AssignmentSubmissionAttachmentDAO` | `AssignmentSubmissionAttachmentRepository` | `findBySubmissionIdOrderByCreatedAt(submissionId: UUID): AssignmentSubmissionAttachment[]`; `findByIdAndSubmissionId(id: UUID, submissionId: UUID): AssignmentSubmissionAttachment [0..1]` |
| `NotificationDAO` | `NotificationStore` | Các phương thức tạo sự kiện bên dưới; `findOwned(userId: UUID, unreadOnly: boolean, page: int, size: int): PageResult<StudentNotification>`; `findOwned(notificationId: UUID, userId: UUID): StudentNotification [0..1]`; `save(item: StudentNotification): StudentNotification` |
| `NotificationEmailOutboxDAO` | `NotificationEmailOutbox`, `JdbcNotificationEmailOutbox` | `enqueue(notificationId: UUID, nextAttemptAt: Instant): void` |

Các chữ ký đầy đủ để nhập vào Visual Paradigm:

```text
+createEventIfAbsent(recipientId: UUID, type: NotificationType,
  title: String, message: String, sourceType: String, sourceId: UUID,
  dueAt: Instant [0..1], createdAt: Instant, emailStudent: boolean): boolean
+createAssignmentPublishedIfAbsent(studentId: UUID, assignmentId: UUID,
  assignmentTitle: String, dueAt: Instant, createdAt: Instant): boolean
```

Trong lượt công bố mới của demo, thao tác tạo thông báo trả `true`. Hình chỉ thể hiện việc xếp hàng email khi công bố; quá trình job gửi thư, retry và nhắc hạn không đưa vào luồng này.

## 4. Vùng Entity

Các thuộc tính có visibility private (`-`). UUID tham chiếu giữ theo implementation; các association trong mục 5 mô tả ý nghĩa nghiệp vụ của chúng.

### 4.1 UserAccount — app.users

```text
-id: UUID
-email: String
-username: String
-passwordHash: String
-fullName: String
-timeZone: String
-role: UserRole
-status: UserStatus
-emailVerifiedAt: Instant [0..1]
-createdAt: Instant
-updatedAt: Instant
```

Teacher và Student là hai vai trò `TEACHER`/`STUDENT` của cùng entity. Code không có hai entity con độc lập `Teacher` và `Student`.

### 4.2 Subject — app.subjects

```text
-id: UUID
-code: String
-name: String
-credits: int
-description: String [0..1]
-status: String
-createdAt: Instant
-updatedAt: Instant
```

### 4.3 Semester — app.semesters

```text
-id: UUID
-code: String
-name: String
-academicYear: String
-startDate: LocalDate
-endDate: LocalDate
-status: SemesterStatus
-offeringCreationEnabled: boolean
-createdAt: Instant
-updatedAt: Instant
```

Subject và Semester cung cấp mã/tên môn và học kỳ cho danh sách lớp. Không đưa thao tác quản trị danh mục vào chức năng giao bài tập.

### 4.4 CourseOffering — app.course_offerings

```text
-id: UUID
-subjectId: UUID
-semesterId: UUID
-teacherId: UUID
-code: String
-name: String
-joinCodeHash: String [0..1]
-joinCodeHint: String [0..1]
-joinEnabled: boolean
-status: CourseOfferingStatus
-archivedAt: Instant [0..1]
-lockedAt: Instant [0..1]
-createdAt: Instant
-updatedAt: Instant
+isOwnedBy(teacherId: UUID): boolean
```

Tạo lớp, đổi mã lớp và duyệt ghi danh thuộc chức năng khác.

### 4.5 CourseEnrollment — app.course_enrollments

```text
-id: UUID
-courseOfferingId: UUID
-studentId: UUID
-status: EnrollmentStatus
-requestedAt: Instant
-decidedAt: Instant [0..1]
-decidedBy: UUID [0..1]
-removedAt: Instant [0..1]
-decisionNote: String [0..1]
-createdAt: Instant
-updatedAt: Instant
+isApproved(): boolean
```

Enrollment xác định mọi Student hiện được duyệt, kể cả người chưa có bài nộp. Luồng này chỉ đọc trạng thái, không approve/reject.

### 4.6 CourseAssignment — app.course_assignments

```text
-id: UUID
-courseOfferingId: UUID
-teacherId: UUID
-title: String
-description: String
-dueAt: Instant
-reminderAt: Instant
-reminderSentAt: Instant [0..1]
-expiryNotifiedAt: Instant [0..1]
-status: AssignmentStatus
-publishedAt: Instant [0..1]
-createdAt: Instant
-updatedAt: Instant
+publish(now: Instant): void
```

Chuyển trạng thái duy nhất trong demo: `DRAFT → PUBLISHED`. Các thuộc tính reminder/expiry là dữ liệu hiện có trong entity, không mở thêm nhánh tác vụ trong hình này. Chỉ đưa `publish()` vào ô hành vi; lược thao tác cập nhật và đánh dấu đã phát thông báo hạn.

### 4.7 AssignmentSubmission — app.assignment_submissions

```text
-id: UUID
-assignmentId: UUID
-studentId: UUID
-answerText: String [0..1]
-submittedAt: Instant
-status: SubmissionStatus
-createdAt: Instant
-updatedAt: Instant
```

Code có `SubmissionStatus = {ON_TIME, LATE}`; demo chọn bài đã nộp đúng hạn (`ON_TIME`). Chưa nộp trong bảng báo cáo nghĩa là không có submission tương ứng, không tạo thêm Entity hoặc thao tác riêng.

Không đưa thao tác `resubmit()`/upload của Student vào sơ đồ Teacher. Code nghiệp vụ hiện không expose chấm điểm/nhận xét bài tập; không thêm chức năng này chỉ vì CSDL còn cột lịch sử.

### 4.8 AssignmentSubmissionAttachment — app.assignment_submission_attachments

```text
-id: UUID
-submissionId: UUID
-originalFileName: String
-contentType: String
-sizeBytes: long
-storageKey: String
-createdAt: Instant
```

Đây là metadata. Nội dung tệp được lấy qua `AssignmentAttachmentStorage.get(storageKey)` sau khi Java kiểm quyền; không đưa storage key sang View.

### 4.9 StudentNotification — app.notifications

```text
-id: UUID
-userId: UUID
-type: NotificationType
-title: String
-message: String
-sourceType: String
-sourceId: UUID
-dueAt: Instant [0..1]
-readAt: Instant [0..1]
-createdAt: Instant
+markRead(now: Instant): StudentNotification
```

Record `StudentNotification` hiện được dùng cho cả Teacher và Student. Giữ tên để đối chiếu code, kèm ghi chú “thông báo người dùng”. `sourceType/sourceId` là nguồn sự kiện đa hình, không phải FK cố định luôn trỏ tới CourseAssignment.

### 4.10 NotificationEmailOutbox — app.notification_email_outbox

```text
-notificationId: UUID
-status: String
-attemptCount: int
-nextAttemptAt: Instant
-deliveredAt: Instant [0..1]
```

Tên Entity trong thiết kế ánh xạ tới `NotificationEmailOutboxJpaEntity`. Ở bước công bố, bản ghi được tạo với trạng thái `PENDING`. Khóa chính cũng là FK tới thông báo. Teacher nhận trong ứng dụng; email được xếp hàng cho Student đủ điều kiện. Các thuộc tính phục vụ lần gửi được giữ để đối chiếu entity nhưng quá trình gửi không mở rộng thành luồng phụ trong hình.

## 5. Quan hệ Entity

| Đầu 1 | Quan hệ | Đầu còn lại | Vai trò/ràng buộc |
| --- | --- | --- | --- |
| UserAccount | `1 — 0..*` | CourseOffering | teacherId, người sở hữu có role TEACHER |
| Subject | `1 — 0..*` | CourseOffering | subjectId |
| Semester | `1 — 0..*` | CourseOffering | semesterId |
| CourseOffering | `1 — 0..*` | CourseEnrollment | ghi danh vào lớp |
| UserAccount | `1 — 0..*` | CourseEnrollment | studentId |
| CourseOffering | `1 — 0..*` | CourseAssignment | bài tập thuộc lớp |
| UserAccount | `1 — 0..*` | CourseAssignment | teacherId, người giao bài |
| CourseAssignment | `1 — 0..*` | AssignmentSubmission | bài nộp cho bài tập |
| UserAccount | `1 — 0..*` | AssignmentSubmission | studentId, người nộp |
| AssignmentSubmission | `1 ◆— 0..5` | AssignmentSubmissionAttachment | tệp thuộc riêng bài nộp, không chia sẻ |
| UserAccount | `1 — 0..*` | StudentNotification | userId, người nhận |
| StudentNotification | `1 ◆— 0..1` | NotificationEmailOutbox | hàng đợi email thuộc riêng thông báo |

- Hình thoi đen đặt ở AssignmentSubmission và StudentNotification. Căn cứ là sở hữu riêng và vòng đời; migration V6/V8 cũng đặt FK ON DELETE CASCADE cho hai quan hệ này.
- Cặp `(assignmentId, studentId)` duy nhất: mỗi Student có tối đa một bài nộp hiện tại cho một bài tập.
- Các liên kết còn lại dùng association thường. Không suy ra composition chỉ từ tên FK hoặc giả định xóa cha thì mất con.
- Lược association người duyệt của `CourseEnrollment.decidedBy`; thao tác duyệt ghi danh đã hoàn tất trước khi bắt đầu demo.

## 6. Phụ thuộc giữa các vùng

Lời gọi thật đi qua Java API và application service:

```text
TeacherAssignments.view
  → CourseOfferingDAO, SubjectDAO, SemesterDAO, CourseAssignmentDAO
NewAssignment.view
  → CourseOfferingDAO, CourseAssignmentDAO
AssignmentDetail.view
  → CourseAssignmentDAO, CourseOfferingDAO, CourseEnrollmentDAO,
    UserAccountDAO, AssignmentSubmissionDAO, AssignmentSubmissionAttachmentDAO
AssignmentPreview.view
  → dữ liệu tệp do AssignmentDetail.view lấy từ Java;
    backend dùng AssignmentSubmissionAttachmentDAO và AssignmentAttachmentStorage
NotificationBell.view
  → NotificationDAO
```

Khi công bố, AssignmentService đọc enrollment APPROVED và gọi NotificationStore; store có thể xếp hàng qua NotificationEmailOutbox. Thể hiện bằng dependency có nhãn service/API hoặc ghi chú, không biểu diễn DAO tự quyết định nghiệp vụ.

## 7. Quy tắc đặt cạnh hình

1. Lưu nháp chưa giao bài; công bố tạo thông báo cho Teacher và các Student hiện được duyệt.
2. Báo cáo dựa trên mọi enrollment hiện APPROVED, kể cả người được duyệt sau hạn. Chưa nộp được xác định bằng đối chiếu roster với submission.
3. Student nộp đúng hạn là dữ liệu đầu vào cho bước Teacher xem bài; không vẽ các nhánh muộn, nộp lại, nhắc hạn hoặc hết hạn.
4. Thông báo Teacher nhận khi Student nộp lần đầu là sự kiện đầu vào từ sơ đồ Student nộp bài; không đưa thao tác submit của Student vào View Teacher.
5. AssignmentStats, StudentResult và AttachmentDownload là DTO/projection, không phải bảng/entity riêng.
6. Không có lớp con Teacher/Student trong code hiện tại; thể hiện vai trò trên association tới UserAccount.

## 8. Nguồn đối chiếu

- [Danh sách bài tập](../apps/web/src/app/teacher/assignments/page.tsx), [form tạo bài](../apps/web/src/app/teacher/assignments/assignment-editor.tsx), [chi tiết và popup](../apps/web/src/app/teacher/assignments/[assignmentId]/page.tsx).
- [Chuông thông báo](../apps/web/src/components/layout/student-notification-bell.tsx).
- [AssignmentService](../services/backend/src/main/java/com/studyflow/assignment/application/AssignmentService.java), [DTO bài tập/báo cáo](../services/backend/src/main/java/com/studyflow/assignment/api/AssignmentResponses.java), [Entity và repository bài tập](../services/backend/src/main/java/com/studyflow/assignment/domain/).
- [Lớp học phần](../services/backend/src/main/java/com/studyflow/courseoffering/domain/CourseOffering.java), [ghi danh](../services/backend/src/main/java/com/studyflow/enrollment/domain/CourseEnrollment.java), [người dùng](../services/backend/src/main/java/com/studyflow/user/domain/UserAccount.java).
- [NotificationStore](../services/backend/src/main/java/com/studyflow/notification/application/port/NotificationStore.java), [NotificationEmailOutbox](../services/backend/src/main/java/com/studyflow/notification/application/port/NotificationEmailOutbox.java).
- [API contract](api-plan.md), mục 5.5.
