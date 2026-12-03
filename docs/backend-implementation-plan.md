# StudyFlow — Kế hoạch triển khai Java Backend

> SPEC-12 (13/11/2026): V31 lưu yêu cầu mở lớp PENDING; Admin duyệt có khóa dòng, chuẩn hóa Subject và tạo lớp/audit trong một transaction. Chặn POST tự mở trực tiếp. Bổ sung metadata rename và atomic move reference trong kho tài liệu; không đổi contract Python.

> Cập nhật 12/11/2026: [SPEC-11](specs/11-course-tutor-live-completion.md) bổ sung upload cả bộ slide + 0–10 giáo trình PDF (tổng 20 MiB), migration V30 giữ liên kết cũ, công bố bộ tài liệu khi tất cả READY và tái kiểm quyền sau Tutor. API sửa nguồn sau upload đã được bỏ; GET chỉ đọc.

> Đợt đang triển khai: [Quiz Assignment và Trí tuệ tài liệu](quiz-assignment-document-intelligence-plan.md), mốc Q0–Q4. Source đã liên kết Quiz AI được Teacher công bố sang Quiz giao bài bằng cùng ID, giữ câu hỏi/citation, tách endpoint bắt đầu/nộp Quiz lớp, giữ Java làm nơi chấm điểm và trả báo cáo đúng/sai/tỷ lệ sai. Ca HTTP xuyên suốt và toàn bộ 25 kiểm thử HTTP đã đạt trên PostgreSQL Testcontainers; còn browser E2E.

**Vai trò thực hiện:** `BACKEND_AGENT` theo `AGENTS.md`  
**Trạng thái cập nhật 05/11/2026:** Backend đã có source và test cho Auth, lớp học phần, Assignment/Quiz, Course Material Tutor, chuyển PPTX sang PDF và migration V21–V26. Bộ test sau khi hợp nhất chạy 292 ca, không có lỗi; 32 ca tích hợp dùng Docker được bỏ qua vì môi trường kiểm thử không kết nối được Docker. Luồng Teacher AI Quiz → Assignment → Student submit → Teacher report đã có test nghiệp vụ; kiểm thử HTTP thật cần chạy lại khi Docker sẵn sàng cho Testcontainers.
**Baseline nghiệp vụ:** `Semester → Course Offering → Course Enrollment`

## 1. Mục tiêu và boundary

Java Spring Boot là public API duy nhất cho Web và system of record của toàn bộ nghiệp vụ:

- auth/session/RBAC và account status;
- Subject, Semester, Course Offering, join code, Course Enrollment;
- Teacher Course Material PDF, publication, page metadata, Note;
- Personal Document metadata và conversation history;
- Quiz prompt/lifecycle, destination, validation, attempt/scoring và wrong-answer review projection;
- Dashboard aggregate, Content Progress, Study Streak, Daily Goal và dữ liệu Kế hoạch & Lịch tuần;
- feedback, audit, settings;
- authorization trước khi cấp signed URL hoặc gọi Python.

Java không parse/chunk/embed, không đọc/ghi vector và không sinh nội dung AI. Tích hợp AI chỉ qua internal contract trong `docs/api-plan.md`.

## 2. Công nghệ dự kiến

- Java 21 LTS, Spring Boot 3.x, Maven Wrapper.
- Spring Web, Validation, Security, Data JPA, Actuator.
- PostgreSQL schema `app`; Flyway chỉ chạy migration của Java.
- JWT access ngắn hạn + refresh session rotate/reuse detection.
- Object Storage qua adapter S3-compatible; Python AI qua HTTP client có timeout.
- OpenAPI cho public API; Testcontainers PostgreSQL/MinIO và WireMock/fake AI cho integration test.

Dependency version được khóa khi scaffold. Không thêm message broker trong MVP; async outbox/database job chỉ dùng khi có yêu cầu tải thực tế.

## 3. Target file structure

Mỗi business module dùng cấu trúc `api → application → domain → infrastructure`; domain không phụ thuộc controller/JPA/provider.

```text
services/backend/
├── pom.xml
├── mvnw
├── mvnw.cmd
├── README.md
├── src/main/java/com/studyflow/
│   ├── StudyFlowApplication.java
│   ├── common/
│   │   ├── api/              # ErrorEnvelope, pagination, request context
│   │   ├── config/           # Jackson, clock, security-safe config
│   │   ├── exception/        # typed business/validation exceptions
│   │   └── persistence/      # shared ID/audit base types, không chứa domain rule
│   ├── auth/
│   │   ├── api/              # AuthController, request/response DTO
│   │   ├── application/      # Login, register, refresh, logout use cases
│   │   ├── domain/           # RefreshSession, token contracts
│   │   └── infrastructure/   # SecurityFilterChain, JWT/password adapters
│   ├── user/
│   ├── academic/             # Subject, Semester
│   ├── courseoffering/       # CourseOffering, join-code lifecycle
│   ├── enrollment/           # request/approve/reject/access policy
│   ├── document/             # Teacher/Personal metadata và upload lifecycle
│   ├── publication/          # document ↔ Course Offering
│   ├── material/             # PDF page metadata, signed access, view event
│   ├── note/                 # Student + PDF page note
│   ├── conversation/         # Personal Assistant conversation/history/citation/tool result
│   ├── review/               # Quiz draft/review/attempt/scoring
│   ├── progress/             # Dashboard aggregate, Content Progress, Streak, Daily Goal
│   ├── study/                # Kế hoạch/Task/Session/Calendar projection theo tuần
│   ├── feedback/
│   ├── audit/
│   ├── settings/
│   └── integration/
│       ├── ai/
│       │   ├── AiClient.java
│       │   ├── HttpAiClient.java
│       │   ├── dto/          # Java ↔ Python DTO; current wire schema version 5
│       │   └── AiClientConfiguration.java
│       └── storage/
│           ├── ObjectStorage.java
│           ├── S3ObjectStorage.java
│           └── StorageConfiguration.java
├── src/main/resources/
│   ├── application.yml       # chỉ placeholder/env binding, không secret
│   └── db/migration/         # migration tiến của schema app
└── src/test/java/com/studyflow/
    ├── contract/             # public/internal contract tests
    ├── integration/          # Testcontainers + fake AI/storage
    └── <module>/             # unit/application/domain tests theo module
```

Trong mỗi module, file mẫu:

```text
courseoffering/
├── api/
│   ├── TeacherCourseOfferingController.java
│   ├── AdminCourseOfferingController.java
│   └── dto/{CreateCourseOfferingRequest,CourseOfferingResponse}.java
├── application/
│   ├── CourseOfferingService.java
│   └── CourseOfferingAccessPolicy.java
├── domain/
│   ├── CourseOffering.java
│   ├── CourseOfferingStatus.java
│   └── CourseOfferingRepository.java
└── infrastructure/persistence/
    ├── CourseOfferingJpaEntity.java
    ├── SpringDataCourseOfferingRepository.java
    └── JpaCourseOfferingRepository.java
```

## 4. Quy tắc implementation

- Controller chỉ parse/validate DTO và gọi application service.
- Application service mở transaction, kiểm authorization và điều phối port.
- Domain giữ state transition; repository interface nằm phía domain/application.
- JPA entity không được trả trực tiếp ra API.
- Public/application method có kiểu đầy đủ và Javadoc ghi `args`, input/precondition, output/side effect, errors.
- Không dùng `Object`/map không schema tại boundary.
- Clock, ID generator, token, storage và AI client đều qua interface để test xác định.

## 5. Domain và state transition

### Course Offering/Enrollment

```text
Course Offering: ACTIVE → LOCKED | ARCHIVED
Enrollment:      PENDING → APPROVED | REJECTED
```

- Teacher gửi yêu cầu mở lớp; Admin chuẩn hóa Subject và duyệt khi Semester còn mở. Lớp chỉ được tạo sau khi duyệt, không còn POST tự mở trực tiếp.
- Join code được normalize, lưu hash/hint, unique và rotate nguyên tử.
- Teacher owner duyệt Enrollment; Admin không duyệt từng request.
- `APPROVED` là điều kiện để cấp Course Material PDF/page/Tutor, trừ historical policy đã định nghĩa.
- Archive/lock không hard-delete enrollment, learning history hoặc Note.

### Document/Quiz

```text
Document: UPLOADING → PENDING_PROCESSING → PROCESSING → READY | FAILED → DELETING
Student Quiz: GENERATING → REVIEW_REQUIRED → READY | REJECTED → ARCHIVED
Teacher Quiz: GENERATING → REVIEW_REQUIRED → PUBLISHED | REJECTED → ARCHIVED
          GENERATING → GENERATION_FAILED
```

- Chỉ Course Material `SLIDE_PDF` và Personal PDF gọi pipeline AI theo `sourceType`; `REFERENCE_PDF` chỉ lưu/tải xuống, không index, Viewer/Tutor/AI Quiz hoặc page progress. Teacher Course Material nhận PDF/PPTX; Java chuyển PPTX thành PDF trước khi lưu/index. Personal Document không nhận PPTX; toàn hệ thống không nhận DOCX.
- Java kiểm lại mọi citation/source/Quiz output trước khi lưu.
- Quiz submit/scoring là transaction và không nhận score từ client/LLM.
- Student Quiz có thể được yêu cầu qua Personal Assistant; Teacher Quiz dùng form có cấu trúc. Java vẫn khóa authorized source, mode, schema và validation.
- Student accept gắn Quiz vào Course Offering `APPROVED` hoặc để `courseOfferingId=null` cho Quiz cá nhân; Teacher publish chỉ gắn vào Course Offering mình sở hữu. Source generation không thay đổi theo destination.
- Regenerate tạo generation/draft mới có liên kết, không overwrite Quiz hoặc attempt cũ.
- Review content được project từ answer sai và question source; không gọi AI để suy luận năng lực.

### Dashboard, Study Streak và Daily Goal

- Không có API Progress độc lập cho Web; `progress` cung cấp một Dashboard projection gồm aggregate và tiến độ theo từng Course Offering.
- Java chốt `activityDate` từ `occurredAt + users.timeZone`; client không được gửi ngày dùng tính Streak.
- Chỉ `VIEW_PAGE`, `STUDY_TASK_COMPLETED`, `QUIZ_COMPLETED` duy trì Streak; distinct local date quyết định current/longest streak.
- Daily Goal chỉ lưu target. Actual lấy từ trang Course Material PDF phân biệt đã xem, số câu trong attempt đã chấm và task hoàn thành trong ngày.
- Retry view/task/Quiz dùng idempotency key và không tăng actual hai lần. Daily Goal completion độc lập với Streak.

## 6. Security và integration

- Endpoint dùng deny-by-default, role guard và resource-level access policy.
- Không lộ sự tồn tại của resource ngoài scope; không trả storage key/internal AI metadata.
- AI request có service credential, `X-Request-Id`, `X-Schema-Version: 5`, timeout và authorized document/version/location scope.
- Job mutation có `Idempotency-Key`; retry chỉ cho thao tác an toàn/idempotent.
- Upload kiểm extension, MIME thực, size và filename; signed URL tối đa 5 phút.
- Log/audit không chứa document, prompt, answer, Note, password, token hoặc secret.

## 7. Migration dự kiến

Migration chỉ tiến, không sửa migration đã chạy:

1. schema/extension cần cho `app`, users/roles/refresh sessions;
2. subjects, semesters;
3. course_offerings, join-code hash/hint/index;
4. course_enrollments và unique Student–Offering;
5. documents, publications, processing jobs metadata;
6. PDF pages, notes, learning progress/events và daily goals;
7. conversations/messages/citations;
8. quizzes (prompt/destination/regeneration), questions/options/sources/attempts/answers;
9. study plans/tasks/sessions;
10. feedback/audit/settings.

Chi tiết bảng/constraint tại `docs/database-plan.md`. Không tạo bảng vector trong schema `app`.

## 8. Milestone

| Mốc | Nội dung | Điều kiện hoàn thành |
|---|---|---|
| BE-M0 | Maven scaffold, config validation, error envelope, health | Build/test; không có secret mặc định |
| BE-M1 | Auth/session/RBAC/User | login/refresh/logout/role guard đạt |
| BE-M2 | Subject/Semester/Course Offering/join code | Teacher self-create, Admin catalog/monitor đúng |
| BE-M3 | Enrollment authorization | request/approve/reject và access policy đạt |
| BE-M4 | PDF Document/publication/storage/index handoff | file policy, owner scope, async status đạt |
| BE-M5 | Page/Note/Personal Assistant + AI adapter | Single Agent contract, citation revalidation, clarification và NO_EVIDENCE đạt |
| BE-M6 | Student/Teacher Quiz lifecycle/scoring/review/publish | Hai mode generation, REVIEW_REQUIRED, owner/destination scope và Java scoring đạt |
| BE-M7 | Dashboard/Streak/Daily Goal/Kế hoạch & Lịch | event idempotent, timezone/day boundary, calendar projection và no Topic Mastery đạt |
| BE-M8 | Admin/audit/hardening/E2E | demo flow, performance/security đạt |

## 9. Test strategy

- Domain unit test cho mọi state transition và policy.
- MVC contract: valid input, invalid input, output/error schema cho từng public boundary.
- Repository integration với PostgreSQL; unique/FK/check/index được kiểm chứng.
- Access matrix: Student `PENDING/REJECTED`, Teacher khác owner, Admin privacy.
- AI adapter với fake server: timeout, malformed JSON, wrong schema, citation ngoài scope, `NO_EVIDENCE`.
- Storage test: MIME/size, signed URL, delete/retry idempotent.
- Quiz test: prompt injection, option trùng, answer index sai, destination ngoài enrollment, regenerate không overwrite, client gửi score giả, submit lặp và attempt history.
- Review test: chỉ answer sai sinh review item; citation đúng page; không có AI mastery inference.
- Dashboard test: cùng page trong ngày không đếm lặp, ba loại event hợp lệ duy trì Streak, login/Note/ASK_AI không tính, goal chưa đủ vẫn giữ Streak.
- Daily Goal test: target bounds, actual server-side, rollover theo timezone và client không thể sửa actual/currentStreak.
- E2E dùng seed tổng hợp theo `docs/demo-flow.md`.

## 10. Dependency và bàn giao

- FE phụ thuộc public contract; Python phụ thuộc internal contract, không phụ thuộc Java entity.
- Trước khi đổi wire shape phải cập nhật `docs/api-plan.md` và contract test hai phía.
- Docker chỉ thuộc kế hoạch toàn dự án; không chạy/triển khai container trong mốc lập kế hoạch này.
- Kết thúc mỗi mốc báo file đổi, migration, test command, contract ảnh hưởng và việc còn lại.
