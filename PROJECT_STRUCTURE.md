# Cấu trúc repository StudyFlow

Đây là bản đồ mã nguồn hiện có của StudyFlow, được đối chiếu với các thư mục trong repository ngày 01/12/2026. Web, Java Backend và Python AI đều có runtime, API và kiểm thử; cây dưới đây chỉ liệt kê các khu vực chính, không phải danh sách đầy đủ từng file. Đặc tả nghiệp vụ và contract hiện hành nằm trong `docs/specification.md`, `docs/architecture.md` và `docs/api-plan.md`.

```text
DATN/
├── index.html
├── README.md
├── AGENTS.md
├── PROJECT_STRUCTURE.md
├── apps/
│   └── web/
│       ├── README.md
│       ├── public/
│       ├── src/
│       │   ├── app/
│       │   │   ├── (auth)/
│       │   │   ├── (student)/
│       │   │   │   ├── dashboard/
│       │   │   │   ├── course-offerings/
│       │   │   │   ├── materials/
│       │   │   │   ├── personal-documents/
│       │   │   │   ├── chat/
│       │   │   │   ├── quiz/
│       │   │   │   ├── plan/
│       │   │   │   └── review/
│       │   │   ├── teacher/
│       │   │   │   ├── dashboard/
│       │   │   │   ├── course-offerings/
│       │   │   │   ├── enrollments/
│       │   │   │   ├── documents/
│       │   │   │   ├── assignments/
│       │   │   │   └── quizzes/
│       │   │   └── admin/
│       │   │       ├── dashboard/
│       │   │       ├── users/
│       │   │       ├── catalog/
│       │   │       ├── course-offerings/
│       │   │       ├── feedback/
│       │   │       ├── audit/
│       │   │       └── settings/
│       │   ├── components/
│       │   ├── lib/
│       │   └── types/
│       └── tests/
├── services/
│   ├── backend/
│   │   ├── README.md
│   │   ├── src/main/java/com/studyflow/
│   │   │   ├── auth/
│   │   │   ├── user/
│   │   │   ├── academic/
│   │   │   ├── admin/
│   │   │   ├── assignment/
│   │   │   ├── audit/
│   │   │   ├── classroom/
│   │   │   ├── conversation/
│   │   │   ├── courseoffering/
│   │   │   ├── enrollment/
│   │   │   ├── document/
│   │   │   ├── publication/
│   │   │   ├── material/
│   │   │   ├── note/
│   │   │   ├── notification/
│   │   │   ├── progress/
│   │   │   ├── study/
│   │   │   ├── review/
│   │   │   ├── feedback/
│   │   │   ├── settings/
│   │   │   ├── slide/
│   │   │   ├── subject/
│   │   │   └── integration/
│   │   │       ├── ai/
│   │   │       └── storage/
│   │   ├── src/main/resources/db/migration/
│   │   └── src/test/java/com/studyflow/
│   └── ai/
│       ├── app/
│       │   ├── api/routes/      # internal health, document jobs, Assistant, Tutor, Quiz
│       │   ├── core/
│       │   ├── services/        # orchestration, retrieval, generation, reranking
│       │   ├── schemas/
│       │   ├── repositories/
│       │   ├── pipelines/
│       │   ├── workers/
│       │   └── clients/
│       ├── migrations/
│       ├── evals/
│       └── tests/
├── docs/
│   ├── bao-cao/Ke_hoach_do_an_tot_nghiep_chot_flow_MVP_v1.md  # SUPERSEDED
│   ├── bao-cao/Ke_hoach_do_an_tot_nghiep_MVP_v2_PDF_Single_Agent_Teacher_Quiz.md
│   ├── architecture.md
│   ├── low-level-design.md
│   ├── backend-implementation-plan.md
│   ├── database-plan.md
│   ├── api-plan.md
│   ├── tech-stack.md
│   └── demo-flow.md
├── infrastructure/
│   ├── docker/
│   └── github/workflows/
└── scripts/
```

Script hạ tầng local hiện có: `database.ps1` cho PostgreSQL/pgvector, `storage.ps1` cho Object
Storage S3-compatible, `backend-e2e.ps1` cho kiểm thử Backend và các script Supabase trong
`scripts/`. Các service ứng dụng được khởi động riêng; Compose hiện có phục vụ database và
Mailpit, chưa phải launcher thống nhất cho toàn bộ hệ thống.

## Ranh giới

| Vùng | Trách nhiệm |
|---|---|
| Web | UI ba vai trò; chỉ gọi Java |
| Java `academic` | Subject và Semester do Admin quản lý |
| Java `courseoffering/enrollment` | Teacher gửi yêu cầu mở lớp; Admin duyệt để tạo Course Offering; Teacher quản lý join code và duyệt Enrollment |
| Java `document/publication` | Kho tài liệu, ownership, public/revoke |
| Java `material/note` | Course Material PDF/page access, Page Note và `VIEW_PAGE` event |
| Java `progress/study/review` | Dashboard/Streak/Daily Goal, Kế hoạch & Lịch tuần, Quiz destination, attempt/scoring và wrong-answer review |
| Python `pipelines` | Personal PDF và Course Material PDF parsing/indexing theo trang |
| Python `services` | Single Agent, retrieval/RAG, Course Material AI Tutor, citation theo trang và sinh Quiz draft |
| PostgreSQL `app` | Dữ liệu nghiệp vụ do Java sở hữu |
| PostgreSQL `ai` | Job/chunk/vector do Python sở hữu |

Không tạo module Topic, Mastery, Exam/Mock Exam hoặc Recommendation trong MVP hiện tại. Teacher Quiz là một mode của module Quiz chung, không phải chatbot/Tutor riêng cho Teacher.
