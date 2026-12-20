package com.studyflow.tests;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.studyflow.academic.domain.*;
import com.studyflow.auth.application.port.UserAccountStore;
import com.studyflow.auth.application.port.VerificationCodeSender;
import com.studyflow.assignment.application.AssignmentAttachmentCleanupJob;
import com.studyflow.document.domain.CourseMaterialDocumentRepository;
import com.studyflow.integration.ai.AiContracts.IndexArtifact;
import com.studyflow.integration.ai.AiContracts.JobAcceptedResponse;
import com.studyflow.integration.ai.AiContracts.JobResponse;
import com.studyflow.integration.ai.AiContracts.JobStatus;
import com.studyflow.integration.ai.AiContracts;
import com.studyflow.integration.ai.AiServiceClient;
import com.studyflow.integration.storage.AssignmentAttachmentStorage;
import com.studyflow.user.domain.*;
import java.io.*;
import java.net.URI;
import java.net.http.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.*;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;
import javax.sql.DataSource;
import org.apache.pdfbox.pdmodel.*;
import org.apache.pdfbox.pdmodel.font.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/**
 * Real socket HTTP audit: real controllers/security/services/JPA, isolated PostgreSQL database.
 * Only outbound email and object storage are test doubles. No production accounts, files or SMTP.
 * Run: mvnw.cmd -Dtest=RealHttpApiTest test. Nonzero exit means a contract/scenario failed.
 * Tests have no args and return void; HTTP/JSON errors and failed expectations fail the test.
 * Console output contains method/path/status only, never cookies, passwords, OTPs or file contents.
 * This validates Flyway migrations and HTTP contracts, but not S3, SMTP or browser UI.
 */
@Testcontainers(disabledWithoutDocker = true)
@org.springframework.test.annotation.DirtiesContext(classMode = org.springframework.test.annotation.DirtiesContext.ClassMode.AFTER_CLASS)
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "spring.profiles.active=qa-http",
        "server.address=127.0.0.1",
        "spring.datasource.driver-class-name=org.postgresql.Driver",
        "spring.jpa.hibernate.ddl-auto=validate", "spring.jpa.show-sql=false",
        "spring.flyway.enabled=true", "spring.sql.init.mode=never",
        "spring.mail.host=127.0.0.1", "spring.mail.port=1",
        "spring.mail.username=qa", "spring.mail.password=qa-not-real",
        "management.health.mail.enabled=false", "studyflow.storage.enabled=false",
        "studyflow.auth.jwt-secret=qa-only-signing-key-never-use-outside-tests-123456789",
        "studyflow.auth.mail-from=qa@example.invalid", "studyflow.auth.cookie-secure=false",
        "studyflow.auth.allowed-email-domain=stu.ptit.edu.vn", "studyflow.auth.resend-cooldown=60s",
        "studyflow.cors.allowed-origins=http://localhost:3000",
        "studyflow.notifications.reminder-scan-delay=3600000",
        "studyflow.notifications.email-scan-delay=3600000",
        "studyflow.assignments.attachment-cleanup-delay=3600000",
        "studyflow.ai.allow-insecure-local-storage-url=true",
        "studyflow.ai.document-scheduling-enabled=false",
        "studyflow.ai.document-scan-delay=3600000",
        "logging.level.root=ERROR", "spring.main.banner-mode=off"
})
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
@org.springframework.context.annotation.Import(RealHttpApiTest.Diagnostics.class)
class RealHttpApiTest {
    @Container
    private static final PostgreSQLContainer<?> DATABASE = new PostgreSQLContainer<>("postgres:16-alpine")
            .withDatabaseName("studyflow_qa")
            .withInitScript("postgres-schema.sql");

    /**
     * Starts the isolated PostgreSQL container before Spring resolves the test connection.
     *
     * @param registry required Spring registry; receives URL, username and password
     * @return void; starts the container if needed and registers test connection properties
     * @throws IllegalStateException if the PostgreSQL container cannot start
     */
    @DynamicPropertySource
    static void databaseProperties(DynamicPropertyRegistry registry) {
        DATABASE.start();
        registry.add("spring.datasource.url", () -> {
            String jdbcUrl = DATABASE.getJdbcUrl();
            return jdbcUrl + (jdbcUrl.contains("?") ? "&" : "?") + "currentSchema=app";
        });
        registry.add("spring.datasource.username", DATABASE::getUsername);
        registry.add("spring.datasource.password", DATABASE::getPassword);
    }

    private static final String PASSWORD = "Qa12345678!";
    private static final String MISSING_ID = "00000000-0000-0000-0000-000000000001";
    @LocalServerPort private int port;
    @Autowired private UserAccountStore users;
    @Autowired private PasswordEncoder passwords;
    @Autowired private org.springframework.jdbc.core.JdbcTemplate jdbc;
    @Autowired private DataSource dataSource;
    @Autowired private SubjectRepository subjects;
    @Autowired private SemesterRepository semesters;
    @Autowired private com.studyflow.notification.application.port.NotificationStore notifications;
    @Autowired private org.springframework.transaction.PlatformTransactionManager transactions;
    @Autowired private AssignmentAttachmentCleanupJob attachmentCleanupJob;
    @Autowired private CourseMaterialDocumentRepository documents;
    @Autowired private ObjectMapper json;
    @Autowired @Qualifier("requestMappingHandlerMapping") private RequestMappingHandlerMapping mappings;
    @MockBean(reset = org.springframework.boot.test.mock.mockito.MockReset.NONE) private VerificationCodeSender mail;
    @MockBean(reset = org.springframework.boot.test.mock.mockito.MockReset.NONE) private AssignmentAttachmentStorage storage;
    @MockBean(reset = org.springframework.boot.test.mock.mockito.MockReset.NONE) private AiServiceClient ai;
    private final HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
    private final Map<String, String> codes = new ConcurrentHashMap<>();
    private final Map<String, byte[]> objects = new ConcurrentHashMap<>();
    private final List<AiContracts.CourseMaterialAskRequest> tutorRequests =
            Collections.synchronizedList(new ArrayList<>());
    private final Set<String> called = new TreeSet<>();
    private String teacher, student, admin, otherTeacher, otherStudent;
    private UUID studentId, subjectId, semesterId;

    /** No args. Input: isolated synthetic accounts, PDF and approved class passed to Node through stdin.
     * Output: void; runs four actual frontend API-client scenarios against this Java HTTP server.
     * Opt-in: -Dstudyflow.web.contract=true; requires Node and installed frontend test dependencies.
     * Errors: child timeout/nonzero exit fails test; cookies stay in memory and are never printed.
     */
    @Test
    @org.junit.jupiter.api.condition.EnabledIfSystemProperty(named = "studyflow.web.contract", matches = "true")
    void actualFrontendClientAgainstJavaHttp() throws Exception {
        String offeringId = approvedCourse();
        byte[] pdf = syntheticPdf();
        UUID readyDocumentId = seedReadyCourseMaterial(pdf);
        Process process = new ProcessBuilder("node", "tests/java-integration.cjs")
                .directory(Path.of("../../apps/web").toFile()).redirectErrorStream(true).start();
        try {
            try (OutputStream input = process.getOutputStream()) {
                json.writeValue(input, Map.of("baseUrl", "http://127.0.0.1:" + port + "/api/v1",
                        "teacher", teacher, "student", student, "studentId", studentId,
                        "offeringId", offeringId, "readyDocumentId", readyDocumentId,
                        "pdfBase64", Base64.getEncoder().encodeToString(pdf)));
            }
            assertThat(process.waitFor(60, java.util.concurrent.TimeUnit.SECONDS)).as("Frontend client timeout").isTrue();
            String output = new String(process.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
            output.lines().filter(line -> line.startsWith("WEB_JAVA_")).forEach(System.out::println);
            assertThat(process.exitValue()).as("Actual frontend client integration (see WEB_JAVA status)").isZero();
            assertThat(output.lines().filter(line -> line.startsWith("WEB_JAVA_PASS")).count()).isEqualTo(4);
        } finally {
            if (process.isAlive()) process.destroyForcibly();
        }
    }

    /**
     * Args: none.
     * Input: isolated PostgreSQL schema initialized by the complete Flyway migration chain.
     * Output: void; seeds synthetic external adapter doubles; Flyway alone owns migration execution.
     * Errors: missing or invalid migration resources abort the test setup before any HTTP scenario runs.
     */
    @BeforeAll
    void prepareIsolatedFixtures() throws Exception {
        doAnswer(call -> { codes.put(call.getArgument(0), call.getArgument(2)); return null; })
                .when(mail).send(any(), any(), any(), any());
        doAnswer(call -> {
            InputStream input = call.getArgument(2);
            objects.put(call.getArgument(0), input.readAllBytes());
            return null;
        }).when(storage).put(any(), any(), any(), org.mockito.ArgumentMatchers.anyLong());
        when(storage.get(any())).thenAnswer(call -> new ByteArrayInputStream(
                Objects.requireNonNull(objects.get(call.getArgument(0)), "Missing synthetic object")));
        doAnswer(call -> { objects.remove(call.getArgument(0)); return null; }).when(storage).delete(any());
        when(storage.presignGet(any(), any())).thenAnswer(call -> URI.create(
                "http://127.0.0.1:8333/" + call.<String>getArgument(0)));
        when(ai.indexDocument(any(), any(), any())).thenAnswer(call -> {
            String requestId = call.getArgument(1);
            return new JobAcceptedResponse(requestId, UUID.randomUUID(), JobStatus.PENDING);
        });
        when(ai.getJob(any(), any())).thenAnswer(call -> {
            UUID jobId = call.getArgument(0);
            String requestId = call.getArgument(1);
            return new JobResponse(requestId, jobId, JobStatus.SUCCEEDED, 1, null,
                    new IndexArtifact(1, 1, "openai/text-embedding-3-large", 1024, "pdf-v1"));
        });
        when(ai.askCourseMaterial(any(), any())).thenAnswer(call -> {
            AiContracts.CourseMaterialAskRequest request = call.getArgument(0);
            String requestId = call.getArgument(1);
            tutorRequests.add(request);
            AiContracts.AuthorizedDocument document = request.documents().stream()
                    .filter(item -> item.documentId().equals(request.currentDocumentId()))
                    .findFirst().orElseThrow();
            return new AiContracts.CourseMaterialAskResponse(requestId,
                    new AiContracts.GroundedAnswerResult(AiContracts.AnswerStatus.ANSWERED,
                            "Câu trả lời tổng hợp từ trang đang xem.",
                            List.of(new AiContracts.Citation(document.documentId(),
                                    document.documentVersion(), request.currentPageNumber(),
                                    "Trích đoạn kiểm thử tổng hợp."))));
        });
        when(ai.generateQuiz(any(), any(), any())).thenAnswer(call -> {
            AiContracts.QuizGenerationRequest request = call.getArgument(0);
            String requestId = call.getArgument(1);
            AiContracts.AuthorizedDocument document = request.documents().get(0);
            int pageNumber = document.allowedPages() == null || document.allowedPages().isEmpty()
                    ? 1 : document.allowedPages().get(0);
            List<AiContracts.QuizQuestionDraft> questions = java.util.stream.IntStream
                    .range(0, request.generationArgs().questionCount())
                    .mapToObj(index -> new AiContracts.QuizQuestionDraft(
                            "Câu hỏi tổng hợp số " + (index + 1) + "?",
                            List.of("Phương án A", "Phương án B", "Phương án C", "Phương án D"),
                            1,
                            "Phương án B đúng theo tài liệu tổng hợp.",
                            List.of(new AiContracts.Citation(
                                    document.documentId(), document.documentVersion(), pageNumber,
                                    "Trích đoạn nguồn tổng hợp cho câu " + (index + 1) + "."))))
                    .toList();
            return new AiContracts.QuizGenerationResponse(
                    requestId,
                    AiContracts.QuizGenerationStatus.DRAFT_CREATED,
                    new AiContracts.QuizDraft(
                            "MCQ_SINGLE", AiContracts.QuizDraftSource.PDF_GROUNDED,
                            "Quiz Kỹ thuật số tổng hợp", questions));
        });
        when(ai.runPersonalAssistant(any(), any())).thenAnswer(call -> {
            String requestId = call.getArgument(1);
            var question = new AiContracts.QuizQuestionDraft(
                    "Theo nội dung người học nhập, 2 + 2 bằng bao nhiêu?",
                    List.of("3", "4", "5", "6"),
                    1,
                    "Văn bản người học cung cấp đánh dấu phương án 4.",
                    List.of());
            var quiz = new AiContracts.QuizDraft(
                    "MCQ_SINGLE",
                    AiContracts.QuizDraftSource.IMPORTED_TEXT,
                    "Bộ câu hỏi nhập từ văn bản",
                    List.of(question));
            var result = new AiContracts.AssistantRunResult(
                    AiContracts.AssistantTool.IMPORT_QUIZ_FROM_TEXT,
                    AiContracts.AssistantRunStatus.QUIZ_CREATED,
                    null,
                    List.of(),
                    quiz,
                    null);
            return new AiContracts.PersonalAssistantRunResponse(requestId, result);
        });
        teacher = seedAndLogin("qa-teacher", UserRole.TEACHER);
        student = seedAndLogin("qa-student", UserRole.STUDENT);
        admin = seedAndLogin("qa-admin", UserRole.ADMIN);
        otherTeacher = seedAndLogin("qa-teacher-other", UserRole.TEACHER);
        otherStudent = seedAndLogin("qa-student-other", UserRole.STUDENT);
        studentId = users.findByIdentifier("qa-student").orElseThrow().id();
        subjectId = subjects.save(new Subject(UUID.randomUUID(), "QA-HTTP", "Synthetic subject", 3, "QA only", "ACTIVE")).getId();
        jdbc.update("UPDATE app.users SET teacher_subject_id=? WHERE username IN ('qa-teacher','qa-teacher-other')",subjectId);
        semesterId = semesters.save(new Semester(UUID.randomUUID(), "QA-HTTP", "Synthetic semester", "QA",
                LocalDate.now().minusDays(10), LocalDate.now().plusDays(120), SemesterStatus.ACTIVE, true)).getId();
    }

    @Test
    void healthAndAuthenticationOverRealHttp() throws Exception {
        expect(send("GET", "/actuator/health", null, null), 200);
        expect(send("GET", "/api/v1/me", null, null), 401);
        JsonNode me = expect(send("GET", "/api/v1/me", student, null), 200);
        assertThat(me.path("role").asText()).isEqualTo("STUDENT");
        assertThat(me.has("passwordHash")).isFalse();
        expect(send("GET", "/api/v1/teacher/documents", student, null), 403);
        expect(send("GET", "/api/v1/student/materials", teacher, null), 403);
        expect(send("GET", "/api/v1/study-plans", teacher, null), 403);
        expect(send("POST", "/api/v1/auth/login", null,
                Map.of("identifier", "qa-student", "password", "invalid-password")), 401);
        expect(send("PATCH", "/api/v1/me", student, Map.of("displayName", "QA Updated", "timeZone", "Asia/Ho_Chi_Minh")), 200);
        expect(send("PATCH", "/api/v1/me", student, Map.of("role", "ADMIN")), 422);
    }

    @Test
    void registrationOtpAndRefreshLifecycleOverHttp() throws Exception {
        String email = "qa-registration@stu.ptit.edu.vn";
        expect(send("POST", "/api/v1/auth/register", null,
                Map.of("displayName", "QA Registration", "email", "qa@example.invalid", "password", PASSWORD)), 422);
        expect(send("POST", "/api/v1/auth/register", null,
                Map.of("displayName", "QA Registration", "email", "qa-registration@ptit.edu.vn", "password", PASSWORD)), 422);
        expect(send("POST", "/api/v1/auth/register", null,
                Map.of("displayName", "QA Registration", "email", "qa-registration@mail.stu.ptit.edu.vn", "password", PASSWORD)), 422);
        expect(send("POST", "/api/v1/auth/register", null,
                Map.of("displayName", "QA Registration", "email", email, "password", PASSWORD)), 202);
        expect(send("POST", "/api/v1/auth/resend-verification", null, Map.of("email", email)), 429);
        assertThat(codes.containsKey(email)).isTrue();
        expect(send("POST", "/api/v1/auth/verify-registration", null,
                Map.of("email", email, "verificationCode", codes.get(email))), 204);
        var login = send("POST", "/api/v1/auth/login", null, Map.of("identifier", email, "password", PASSWORD));
        expect(login, 204);
        String session = cookies(login);
        expect(send("GET", "/api/v1/me", session, null), 200);
        var refresh = send("POST", "/api/v1/auth/refresh", session, null);
        expect(refresh, 204);
        expect(send("POST", "/api/v1/auth/refresh", session, null), 401);
        String rotated = cookies(refresh);
        expect(send("POST", "/api/v1/auth/logout", rotated, null), 204);
        expect(send("POST", "/api/v1/auth/refresh", rotated, null), 401);
    }

    @Test
    void catalogCourseAndEnrollmentHappyPath() throws Exception {
        expect(send("GET", "/api/v1/catalog/subjects?status=ACTIVE", teacher, null), 200);
        expect(send("GET", "/api/v1/catalog/semesters?status=ACTIVE", teacher, null), 200);
        String offering = approvedCourse();
        expect(send("GET", "/api/v1/teacher/course-offerings", teacher, null), 200);
        expect(send("GET", "/api/v1/teacher/course-offerings/" + offering, teacher, null), 200);
        expect(send("PATCH", "/api/v1/teacher/course-offerings/" + offering, teacher,
                Map.of("code", "QA-" + UUID.randomUUID().toString().substring(0, 8), "name", "Updated synthetic course")), 200);
        expect(send("GET", "/api/v1/student/course-enrollments", student, null), 200);
        expect(send("GET", "/api/v1/student/course-offerings", student, null), 200);
        expect(send("GET", "/api/v1/student/course-offerings/" + offering, student, null), 200);
        expect(send("GET", "/api/v1/teacher/course-offerings/" + offering + "/enrollments", teacher, null), 200);
        expect(send("POST", "/api/v1/teacher/course-offerings/" + offering + "/join-code/regenerate", teacher, null), 200);
        expect(send("POST", "/api/v1/teacher/course-offerings/" + offering + "/archive", teacher, null), 200);
    }

    @Test
    void assignmentTextSubmissionStatisticsAndNotification() throws Exception {
        String offering = approvedCourse();
        Map<String, String> draft = Map.of("title", "QA assignment", "description", "Synthetic task",
                "dueAt", Instant.now().plusSeconds(86400 * 3).toString());
        String id = expect(send("POST", "/api/v1/teacher/course-offerings/" + offering + "/assignments", teacher, draft), 201).path("id").asText();
        expect(send("PUT", "/api/v1/teacher/assignments/" + id, teacher, draft), 200);
        expect(send("GET", "/api/v1/teacher/course-offerings/" + offering + "/assignments", teacher, null), 200);
        expect(send("POST", "/api/v1/teacher/assignments/" + id + "/publish", teacher, null), 200);
        assertThat(expect(send("GET", "/api/v1/teacher/notifications?size=100", teacher, null), 200)
                .path("items").findValuesAsText("type")).contains("TEACHER_ASSIGNMENT_PUBLISHED");
        expect(send("GET", "/api/v1/student/assignments", student, null), 200);
        JsonNode before = expect(send("GET", "/api/v1/teacher/assignments/" + id + "/submissions", teacher, null), 200);
        assertThat(before.path("notSubmittedCount").asInt()).isEqualTo(1);
        expect(send("POST", "/api/v1/student/assignments/" + id + "/submissions", student, Map.of("answerText", "Synthetic answer")), 200);
        JsonNode after = expect(send("GET", "/api/v1/teacher/assignments/" + id + "/submissions", teacher, null), 200);
        assertThat(after.path("submittedCount").asInt()).isEqualTo(1);
        assertThat(after.path("onTimeCount").asInt()).isEqualTo(1);
        assertThat(after.path("lateCount").asInt()).isZero();
        assertThat(after.path("students").get(0).has("score")).isFalse();
        expect(send("POST", "/api/v1/teacher/assignments/" + id + "/submissions/" + studentId + "/review", teacher,
                Map.of("score", 80)), 404);
        JsonNode notices = expect(send("GET", "/api/v1/student/notifications", student, null), 200);
        assertThat(notices.path("items").size()).isPositive();
        assertThat(notices.path("items").findValuesAsText("type"))
                .contains("ASSIGNMENT_PUBLISHED", "STUDENT_ASSIGNMENT_SUBMITTED");
        String notification = notices.path("items").get(0).path("id").asText();
        expect(send("PATCH", "/api/v1/student/notifications/" + notification + "/read", student, null), 200);
        expect(send("GET", "/api/v1/student/notifications?unreadOnly=true", student, null), 200);
    }

    @Test
    void assignmentFileUploadAndDownloadThroughHttp() throws Exception {
        String id = assignmentPublishedBeforeEnrollment();
        byte[] pdf = syntheticPdf();
        Set<String> keysBefore = new HashSet<>(objects.keySet());
        JsonNode result = expect(multipart("/api/v1/student/assignments/" + id + "/submissions/attachments", student, "files", pdf, null), 200);
        String attachment = result.path("attachments").get(0).path("id").asText();
        Set<String> firstUploadKeys = new HashSet<>(objects.keySet());
        firstUploadKeys.removeAll(keysBefore);
        assertThat(firstUploadKeys).hasSize(1);
        String oldKey = firstUploadKeys.iterator().next();
        var downloaded = send("GET", "/api/v1/student/assignments/" + id + "/submissions/attachments/" + attachment + "/download", student, null);
        assertThat(downloaded.statusCode()).isEqualTo(200);
        assertThat(downloaded.body()).isEqualTo(pdf);
        var teacherDownload = send("GET", "/api/v1/teacher/assignments/" + id + "/submissions/" + studentId + "/attachments/" + attachment + "/download", teacher, null);
        assertThat(teacherDownload.statusCode()).isEqualTo(200);
        assertThat(teacherDownload.body()).isEqualTo(pdf);
        JsonNode replacement = expect(multipart("/api/v1/student/assignments/" + id + "/submissions/attachments", student, "files", pdf, null), 200);
        assertThat(replacement.path("id").asText()).isEqualTo(result.path("id").asText());
        assertThat(replacement.has("score")).isFalse();
        assertThat(replacement.has("teacherFeedback")).isFalse();
        assertThat(replacement.path("attachments").size()).isEqualTo(1);
        String replacementId = replacement.path("attachments").get(0).path("id").asText();
        assertThat(replacementId).isNotEqualTo(attachment);
        expect(send("GET", "/api/v1/student/assignments/" + id + "/submissions/attachments/" + attachment + "/download", student, null), 404);
        expect(send("GET", "/api/v1/teacher/assignments/" + id + "/submissions/" + studentId + "/attachments/" + attachment + "/download", teacher, null), 404);
        assertThat(send("GET", "/api/v1/student/assignments/" + id + "/submissions/attachments/" + replacementId + "/download", student, null).statusCode()).isEqualTo(200);
        attachmentCleanupJob.deletePending();
        assertThat(objects).doesNotContainKey(oldKey);

        JsonNode textOnly = expect(send("POST", "/api/v1/student/assignments/" + id + "/submissions", student,
                Map.of("answerText", "Final synthetic answer")), 200);
        assertThat(textOnly.path("attachments").size()).isZero();
        expect(send("GET", "/api/v1/student/assignments/" + id + "/submissions/attachments/" + replacementId + "/download", student, null), 404);
        attachmentCleanupJob.deletePending();
    }

    /**
     * Args: none.
     * Input: one synthetic published Teacher Quiz image backed by the in-memory storage double.
     * Output: void; proves owner and APPROVED Student can stream the PNG while unrelated actors cannot.
     * Errors: any wrong status, body or security header fails the HTTP contract test.
     */
    @Test
    void quizImageDownloadEnforcesOwnerAndEnrollmentOverHttp() throws Exception {
        String offeringId = approvedCourse();
        QuizImageFixture fixture = seedPublishedTeacherQuizImage(UUID.fromString(offeringId));

        HttpResponse<byte[]> teacherDownload = send(
                "GET", "/api/v1/quiz-images/" + fixture.imageId(), teacher, null);
        assertThat(teacherDownload.statusCode()).isEqualTo(200);
        assertThat(teacherDownload.body()).isEqualTo(fixture.png());
        assertThat(teacherDownload.headers().firstValue("Content-Type")).contains("image/png");
        assertThat(teacherDownload.headers().firstValue("Content-Disposition")).contains("inline");
        assertThat(teacherDownload.headers().firstValue("Cache-Control")).contains("no-store");
        assertThat(teacherDownload.headers().firstValue("X-Content-Type-Options")).contains("nosniff");

        HttpResponse<byte[]> studentDownload = send(
                "GET", "/api/v1/quiz-images/" + fixture.imageId(), student, null);
        assertThat(studentDownload.statusCode()).isEqualTo(200);
        assertThat(studentDownload.body()).isEqualTo(fixture.png());

        expect(send("GET", "/api/v1/quiz-images/" + fixture.imageId(), otherStudent, null), 404);
        expect(send("GET", "/api/v1/quiz-images/" + fixture.imageId(), otherTeacher, null), 404);
        expect(send("GET", "/api/v1/quiz-images/" + fixture.imageId(), admin, null), 404);
        expect(send("GET", "/api/v1/quiz-images/" + fixture.imageId(), null, null), 401);
    }

    /**
     * Args: none.
     * Input: one synthetic READY Personal PDF and a synthetic structured AI response sourced from pasted text.
     * Output: void; proves HTTP import creates a REVIEW_REQUIRED draft without PDF citation or image metadata.
     * Errors: malformed provenance, options, lifecycle or persistence fails the scenario.
     */
    @Test
    void importedTextQuizBecomesReviewDraftOverHttp() throws Exception {
        UUID documentId = seedReadyPersonalDocument(studentId);
        JsonNode conversation = expect(send(
                "POST",
                "/api/v1/student/chat/conversations",
                student,
                Map.of("selectedDocumentIds", List.of(documentId), "title", "Synthetic import")),
                201);
        String conversationId = conversation.path("id").asText();
        JsonNode response = expect(send(
                "POST",
                "/api/v1/student/chat/conversations/" + conversationId + "/messages",
                student,
                Map.of("message", "Nhập câu hỏi: 2 + 2 bằng bao nhiêu? A. 3 B. 4 C. 5 D. 6. Đáp án B.")),
                200);

        assertThat(response.path("status").asText()).isEqualTo("QUIZ_CREATED");
        assertThat(response.path("capability").asText()).isEqualTo("IMPORT_QUIZ_FROM_TEXT");
        assertThat(response.path("content").asText()).contains("chưa được kiểm chứng");
        assertThat(response.path("citations").size()).isZero();
        assertThat(response.path("quizDraft").path("status").asText()).isEqualTo("REVIEW_REQUIRED");
        String quizId = response.path("quizDraft").path("quizId").asText();
        assertThat(quizId).isNotBlank();

        JsonNode review = expect(send("GET", "/api/v1/review/quizzes/" + quizId, student, null), 200);
        assertThat(review.path("status").asText()).isEqualTo("REVIEW_REQUIRED");
        assertThat(review.path("questions").size()).isEqualTo(1);
        assertThat(review.path("questions").get(0).path("options").size()).isEqualTo(4);
        assertThat(jdbc.queryForObject(
                "SELECT COUNT(*) FROM app.ai_quiz_citations citation "
                        + "JOIN app.ai_quiz_questions question ON question.id = citation.question_id "
                        + "WHERE question.quiz_id = ?",
                Integer.class,
                UUID.fromString(quizId))).isZero();
        assertThat(jdbc.queryForObject(
                "SELECT COUNT(*) FROM app.ai_quiz_question_images image "
                        + "JOIN app.ai_quiz_questions question ON question.id = image.question_id "
                        + "WHERE question.quiz_id = ?",
                Integer.class,
                UUID.fromString(quizId))).isZero();
    }

    /**
     * Args: none.
     * Input: an owned READY SLIDE_PDF, an APPROVED Student and a synthetic grounded Python response.
     * Output: void; proves Teacher generation/publication is attachable to an Assignment, Java scores the
     * Student attempt, and Teacher statistics/detail expose the current result and per-question wrong rate.
     * Errors: any authorization, lifecycle, four-option, answer-key secrecy, score or citation mismatch fails.
     */
    @Test
    void teacherQuizAssignmentRunsFromGenerationThroughTeacherReportOverHttp() throws Exception {
        String offeringId = approvedCourse();
        UUID documentId = seedReadyCourseMaterial();
        JsonNode draft = expect(send(
                "POST",
                "/api/v1/teacher/quizzes/generations",
                teacher,
                Map.of(
                        "documentIds", List.of(documentId),
                        "courseOfferingId", UUID.fromString(offeringId),
                        "instruction", "Tạo một câu hỏi về nội dung tổng hợp.",
                        "questionCount", 1,
                        "difficulty", "MEDIUM",
                        "topic", "Kỹ thuật số",
                        "pageFrom", 1,
                        "pageTo", 1),
                Map.of("Idempotency-Key", "qa-teacher-quiz-" + UUID.randomUUID())),
                200);
        assertThat(draft.path("status").asText()).isEqualTo("REVIEW_REQUIRED");
        assertThat(draft.path("questions").size()).isEqualTo(1);
        assertThat(draft.path("questions").get(0).path("options").size()).isEqualTo(4);
        String quizId = draft.path("id").asText();

        JsonNode publishedQuiz = expect(send(
                "POST", "/api/v1/teacher/quizzes/" + quizId + "/publish", teacher, null), 200);
        assertThat(publishedQuiz.path("status").asText()).isEqualTo("PUBLISHED");

        JsonNode assignment = expect(send(
                "POST",
                "/api/v1/teacher/course-offerings/" + offeringId + "/assignments",
                teacher,
                Map.of(
                        "title", "Quiz Kỹ thuật số tổng hợp",
                        "description", "Bài tập Quiz tổng hợp dùng cho kiểm thử HTTP.",
                        "dueAt", Instant.now().plusSeconds(86400).toString(),
                        "type", "QUIZ",
                        "quizId", UUID.fromString(quizId))),
                201);
        String assignmentId = assignment.path("id").asText();
        assertThat(assignment.path("quizId").asText()).isEqualTo(quizId);
        expect(send("POST", "/api/v1/teacher/assignments/" + assignmentId + "/publish", teacher, null), 200);

        expect(send("POST", "/api/v1/student/assignments/" + assignmentId + "/quiz-attempts",
                otherStudent, null), 403);
        JsonNode attempt = expect(send(
                "POST", "/api/v1/student/assignments/" + assignmentId + "/quiz-attempts",
                student, null), 201);
        assertThat(attempt.path("totalQuestions").asInt()).isEqualTo(1);
        JsonNode takingQuestion = attempt.path("questions").get(0);
        assertThat(takingQuestion.path("options").size()).isEqualTo(4);
        assertThat(takingQuestion.has("correctOptionIndex")).isFalse();
        assertThat(takingQuestion.has("explanation")).isFalse();
        String attemptId = attempt.path("attemptId").asText();
        String questionId = takingQuestion.path("id").asText();

        JsonNode result = expect(send(
                "POST",
                "/api/v1/student/assignments/" + assignmentId + "/quiz-submissions",
                student,
                Map.of(
                        "attemptId", UUID.fromString(attemptId),
                        "answers", Map.of(UUID.fromString(questionId), 0))),
                200);
        assertThat(result.path("score").decimalValue()).isEqualByComparingTo("0.00");
        assertThat(result.path("correctAnswersCount").asInt()).isZero();
        assertThat(result.path("totalQuestionsCount").asInt()).isEqualTo(1);
        JsonNode review = result.path("questionReviews").get(0);
        assertThat(review.path("selectedOptionIndex").asInt()).isZero();
        assertThat(review.path("correctOptionIndex").asInt()).isEqualTo(1);
        assertThat(review.path("correct").asBoolean()).isFalse();
        assertThat(review.path("citations").get(0).path("documentId").asText())
                .isEqualTo(documentId.toString());
        assertThat(review.path("citations").get(0).path("pageNumber").asInt()).isEqualTo(1);

        JsonNode statistics = expect(send(
                "GET", "/api/v1/teacher/assignments/" + assignmentId + "/submissions",
                teacher, null), 200);
        assertThat(statistics.path("submittedCount").asInt()).isEqualTo(1);
        assertThat(statistics.path("questionAnalytics").get(0).path("submissionCount").asInt()).isEqualTo(1);
        assertThat(statistics.path("questionAnalytics").get(0).path("wrongCount").asInt()).isEqualTo(1);
        assertThat(statistics.path("questionAnalytics").get(0).path("wrongRatePercent").asDouble())
                .isEqualTo(100.0);

        JsonNode teacherDetail = expect(send(
                "GET",
                "/api/v1/teacher/assignments/" + assignmentId + "/submissions/" + studentId
                        + "/quiz-attempt",
                teacher,
                null),
                200);
        assertThat(teacherDetail.path("attemptId").asText()).isEqualTo(attemptId);
        assertThat(teacherDetail.path("score").decimalValue()).isEqualByComparingTo("0.00");
        // Admin deletion hides the class but retains the Java-scored attempt and submission.
        expect(send("DELETE","/api/v1/admin/course-offerings/"+offeringId,admin,null),204);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM app.quiz_attempts WHERE id=? AND status='SCORED' AND score=0",
                Long.class,UUID.fromString(attemptId))).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM app.assignment_submissions WHERE assignment_id=? AND quiz_attempt_id=?",
                Long.class,UUID.fromString(assignmentId),UUID.fromString(attemptId))).isEqualTo(1);
        expect(send("POST","/api/v1/student/assignments/"+assignmentId+"/quiz-attempts",student,null),403);
    }

    @Test
    void submissionWorksWithPrepublishedAssignmentFixture() throws Exception {
        String id = assignmentPublishedBeforeEnrollment();
        expect(send("POST", "/api/v1/student/assignments/" + id + "/submissions", student, Map.of("answerText", "Synthetic answer")), 200);
        JsonNode stats = expect(send("GET", "/api/v1/teacher/assignments/" + id + "/submissions", teacher, null), 200);
        assertThat(stats.path("submittedCount").asInt()).isEqualTo(1);
        assertThat(stats.path("onTimeCount").asInt()).isEqualTo(1);
    }

    @Test
    void notificationReadWorksWithSyntheticNotificationFixture() throws Exception {
        UUID id = UUID.randomUUID();
        notifications.save(new com.studyflow.notification.domain.StudentNotification(id, studentId,
                com.studyflow.notification.domain.NotificationType.STUDY_PLAN_DEADLINE,
                "QA reminder", "Synthetic notification", "STUDY_PLAN_ITEM", UUID.randomUUID(),
                Instant.now().plusSeconds(3600), null, Instant.now()));
        expect(send("GET", "/api/v1/student/notifications?unreadOnly=true", student, null), 200);
        expect(send("PATCH", "/api/v1/student/notifications/" + id + "/read", student, null), 200);
        expect(send("PATCH", "/api/v1/student/notifications/" + id + "/read", otherStudent, null), 404);
    }

    @Test
    void repeatedJoinKeepsOnePendingRequestAndReviewRequiresApproval() throws Exception {
        JsonNode course = createCourse();
        String id = course.path("id").asText();
        String join = "/api/v1/student/course-enrollments/join";
        var request = Map.of("joinCode", "  " + course.path("rawJoinCode").asText().toLowerCase(java.util.Locale.ROOT) + "  ");
        JsonNode pending = expect(send("POST", join, student, request), 201);
        assertThat(pending.path("status").asText()).isEqualTo("PENDING");
        String enrollmentId = pending.path("id").asText();
        assertThat(expect(send("POST", join, student, request), 201).path("id").asText()).isEqualTo(enrollmentId);
        String history = "/api/v1/review/attempts?courseOfferingId=" + id;
        expect(send("GET", history, student, null), 403);
        expect(send("POST", "/api/v1/teacher/enrollments/" + enrollmentId + "/approve", teacher, null), 200);
        expect(send("POST", join, student, request), 409);
        assertThat(expect(send("GET", history, student, null), 200).isEmpty()).isTrue();
        expect(send("GET", history, otherStudent, null), 403);
    }

    @Test
    void reopenRequiresAdminAndKeepsInvitationsDisabled() throws Exception {
        JsonNode course = createCourse();
        String id = course.path("id").asText();
        String path = "/api/v1/admin/course-offerings/" + id;
        var request = Map.of("joinCode", course.path("rawJoinCode").asText());
        String join = "/api/v1/student/course-enrollments/join";
        expect(send("POST", path + "/lock", admin, null), 200);
        expect(send("POST", join, student, request), 409);
        expect(send("POST", path + "/reopen", teacher, null), 403);
        assertThat(expect(send("POST", path + "/reopen", admin, null), 200).path("status").asText()).isEqualTo("ACTIVE");
        expect(send("POST", path + "/reopen", admin, null), 409);
        expect(send("POST", join, student, request), 409);
        expect(send("PATCH", "/api/v1/teacher/course-offerings/" + id + "/join-code", teacher, Map.of("enabled", true)), 200);
        expect(send("POST", join, student, request), 201);
    }

    @Test
    void dailyGoalUsesWebFieldsAndPreservesConfigAfterInvalidUpdates() throws Exception {
        String path = "/api/v1/student/daily-goal";
        var valid = Map.of("targetPages", 0, "targetQuizQuestions", 200, "targetTasks", 50);
        expect(send("PUT", path, student, valid), 200);
        expect(send("PUT", path, student, Map.of("targetPages", 0, "targetQuizQuestions", 0, "targetTasks", 0)), 422);
        expect(send("PUT", path, student, Map.of("targetPages", 101, "targetQuizQuestions", 1, "targetTasks", 1)), 422);
        JsonNode saved = expect(send("GET", path, student, null), 200);
        valid.forEach((key, value) -> assertThat(saved.path(key).asInt(-1)).isEqualTo(value.intValue()));
    }

    @Test
    void implementedEnrollmentDecisionAndToggleRoutes() throws Exception {
        JsonNode course = createCourse();
        String offering = course.path("id").asText();
        String enrollment = expect(send("POST", "/api/v1/student/course-enrollments/join", otherStudent,
                Map.of("joinCode", course.path("rawJoinCode").asText())), 201).path("id").asText();
        expect(send("POST", "/api/v1/teacher/enrollments/" + enrollment + "/reject", teacher, Map.of("reason", "Synthetic reason")), 200);
        expect(send("POST", "/api/v1/student/course-enrollments/join", otherStudent,
                Map.of("joinCode", course.path("rawJoinCode").asText())), 201);
        expect(send("POST", "/api/v1/teacher/enrollments/approve-batch", teacher,
                Map.of("courseOfferingId", offering, "enrollmentIds", List.of(enrollment))), 200);
        expect(send("POST", "/api/v1/teacher/enrollments/" + enrollment + "/remove", teacher, Map.of("reason", "Synthetic removal")), 200);
        expect(send("PATCH", "/api/v1/teacher/course-offerings/" + offering + "/join-code/toggle", teacher, Map.of("enabled", false)), 200);
    }

    @Test
    void privatePdfPublicationAndStudentDownloadThroughHttp() throws Exception {
        String offering = approvedCourse();
        byte[] pdf = syntheticPdf();
        String doc = expect(multipart("/api/v1/teacher/documents", teacher, "file", pdf,
                "Synthetic PDF", "REFERENCE_PDF"), 201).path("id").asText();
        assertThat(expect(send("GET", "/api/v1/teacher/notifications?size=100", teacher, null), 200)
                .path("items").findValuesAsText("type")).contains("TEACHER_MATERIAL_UPLOADED");
        expect(send("GET", "/api/v1/teacher/documents", teacher, null), 200);
        var own = send("GET", "/api/v1/teacher/documents/" + doc + "/download", teacher, null);
        assertThat(own.statusCode()).isEqualTo(200);
        assertThat(own.body()).isEqualTo(pdf);
        var publicationRequest = send("POST", "/api/v1/teacher/documents/" + doc + "/publications", teacher,
                Map.of("courseOfferingIds", List.of(offering)));
        assertThat(publicationRequest.statusCode()).isIn(204, 409);
        if (publicationRequest.statusCode() == 409) {
            new org.springframework.transaction.support.TransactionTemplate(transactions).executeWithoutResult(status ->
                    documents.findById(UUID.fromString(doc)).orElseThrow().markReady(1, Instant.now()));
            expect(send("POST", "/api/v1/teacher/documents/" + doc + "/publications", teacher,
                    Map.of("courseOfferingIds", List.of(offering))), 204);
        }
        assertThat(expect(send("GET", "/api/v1/student/notifications?size=100", student, null), 200)
                .path("items").findValuesAsText("type")).contains("STUDENT_MATERIAL_PUBLISHED");
        expect(send("GET", "/api/v1/student/materials", student, null), 200);
        JsonNode visible = expect(send("GET", "/api/v1/student/course-offerings/" + offering + "/materials", student, null), 200);
        assertThat(visible.path("items").size()).isEqualTo(1);
        var downloaded = send("GET", "/api/v1/student/materials/" + doc + "/download?download=true", student, null);
        assertThat(downloaded.statusCode()).isEqualTo(200);
        assertThat(downloaded.body()).isEqualTo(pdf);
        assertThat(downloaded.headers().firstValue("content-disposition").orElse("")).startsWith("attachment");
        expect(send("DELETE", "/api/v1/teacher/documents/" + doc + "/publications?offeringId=" + offering, teacher, null), 204);
        assertThat(expect(send("GET", "/api/v1/student/notifications?size=100", student, null), 200)
                .path("items").findValuesAsText("type")).contains("STUDENT_MATERIAL_REVOKED");
        expect(send("GET", "/api/v1/student/materials/" + doc + "/download", student, null), 403);
    }

    /** No args. Input: isolated Admin/Student sessions and synthetic catalog/report data.
     * Output: verifies Admin mutations, audit, settings enforcement and stale-token rejection through HTTP.
     * Errors: any contract or persistence failure fails the scenario. */
    @Test
    void adminCatalogFeedbackSettingsAndAccountLifecycleOverHttp() throws Exception {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        String subject = expect(send("POST", "/api/v1/admin/subjects", admin,
                Map.of("code", "QA-S-" + suffix, "name", "Synthetic Admin Subject", "credits", 3)), 201)
                .path("id").asText();
        assertThat(expect(send("GET", "/api/v1/admin/subjects", admin, null), 200)
                .path("items").findValuesAsText("id")).contains(subject);
        expect(send("PATCH", "/api/v1/admin/subjects/" + subject, admin,
                Map.of("name", "Updated synthetic subject")), 200);
        expect(send("DELETE", "/api/v1/admin/subjects/" + subject, admin, null), 204);

        String semester = expect(send("POST", "/api/v1/admin/semesters", admin,
                Map.of("code", "QA-M-" + suffix, "name", "Synthetic semester", "academicYear", "2026-2027",
                        "startDate", "2026-09-01", "endDate", "2027-01-31", "status", "ACTIVE",
                        "offeringCreationEnabled", true)), 201).path("id").asText();
        expect(send("PATCH", "/api/v1/admin/semesters/" + semester, admin,
                Map.of("name", "Updated synthetic semester")), 200);
        expect(send("DELETE", "/api/v1/admin/semesters/" + semester, admin, null), 204);

        String report = expect(send("POST", "/api/v1/student/feedback-reports", student,
                Map.of("type", "BUG", "title", "Synthetic feedback", "content", "Isolated test")), 201)
                .path("id").asText();
        JsonNode teacherReport = expect(send("POST", "/api/v1/teacher/feedback-reports", teacher,
                Map.of("type", "SUGGESTION", "title", "Synthetic Teacher feedback", "content", "Isolated Teacher test")), 201);
        assertThat(teacherReport.path("status").asText()).isEqualTo("OPEN");
        assertThat(teacherReport.path("reporterId").asText())
                .isEqualTo(expect(send("GET", "/api/v1/me", teacher, null), 200).path("id").asText());
        JsonNode queue = expect(send("GET", "/api/v1/admin/feedback-reports?status=OPEN", admin, null), 200);
        assertThat(queue.path("items").findValuesAsText("id"))
                .contains(report, teacherReport.path("id").asText());
        expect(send("POST", "/api/v1/teacher/feedback-reports", student,
                Map.of("type", "BUG", "title", "Wrong role", "content", "Isolated test")), 403);
        expect(send("GET", "/api/v1/admin/feedback-reports", teacher, null), 403);
        expect(send("POST", "/api/v1/student/feedback-reports", null,
                Map.of("type", "BUG", "title", "No session", "content", "Isolated test")), 401);
        expect(send("POST", "/api/v1/student/feedback-reports", student,
                Map.of("type", "BUG", "title", " ", "content", "Isolated test")), 422);
        JsonNode resolvedReport = expect(send("PATCH", "/api/v1/admin/feedback-reports/" + report, admin,
                Map.of("status", "RESOLVED", "resolution", "Synthetic resolution")), 200);
        assertThat(resolvedReport.path("status").asText()).isEqualTo("RESOLVED");
        assertThat(resolvedReport.path("resolution").asText()).isEqualTo("Synthetic resolution");
        assertThat(expect(send("GET", "/api/v1/admin/system-logs", admin, null), 200)
                .path("totalItems").asLong()).isGreaterThan(0);

        try {
            expect(send("PATCH", "/api/v1/admin/system-settings", admin,
                    Map.of("registrationEnabled", false)), 200);
            expect(send("POST", "/api/v1/auth/register", null,
                    Map.of("displayName", "QA Registration", "email", "qa-new@stu.ptit.edu.vn",
                            "password", PASSWORD)), 403);
        } finally {
            expect(send("PATCH", "/api/v1/admin/system-settings", admin,
                    Map.of("registrationEnabled", true)), 200);
        }

        String temporarySession = seedAndLogin("qa-lock-" + suffix, UserRole.STUDENT);
        UUID temporaryId = users.findByIdentifier("qa-lock-" + suffix).orElseThrow().id();
        expect(send("PATCH", "/api/v1/admin/users/" + temporaryId, admin,
                Map.of("status", "LOCKED")), 200);
        expect(send("GET", "/api/v1/me", temporarySession, null), 401);
    }

    /** No args. Input: one approved class and published synthetic one-page PDF.
     * Output: verifies saved notes, deduplicated VIEW_PAGE and dashboard aggregates on migrated PostgreSQL.
     * Errors: access/SQL/schema mismatch fails the scenario. */
    @Test
    void pageNoteViewAndDashboardOverHttp() throws Exception {
        String offering = approvedCourse();
        String doc = expect(multipart("/api/v1/teacher/documents", teacher, "file", syntheticPdf(),
                "Synthetic page activity PDF"), 201).path("id").asText();
        new org.springframework.transaction.support.TransactionTemplate(transactions).executeWithoutResult(status ->
                documents.findById(UUID.fromString(doc)).orElseThrow().markReady(1, Instant.now()));
        expect(send("POST", "/api/v1/teacher/documents/" + doc + "/publications", teacher,
                Map.of("courseOfferingIds", List.of(offering))), 204);
        String page = "/api/v1/student/materials/" + doc + "/pages/1";
        assertThat(expect(send("GET", page + "/note", student, null), 200)
                .path("content").asText()).isEmpty();
        assertThat(expect(send("PUT", page + "/note", student,
                Map.of("content", "Synthetic page note")), 200).path("content").asText())
                .isEqualTo("Synthetic page note");
        expect(send("POST", page + "/view-events", student, null,
                Map.of("Idempotency-Key", "qa-view-1")), 204);
        expect(send("POST", page + "/view-events", student, null,
                Map.of("Idempotency-Key", "qa-view-1")), 204);
        assertThat(jdbc.queryForObject("""
                SELECT COUNT(*) FROM app.course_material_page_views
                WHERE student_id = ? AND document_id = ? AND page_number = 1
                """, Long.class, studentId, UUID.fromString(doc))).isEqualTo(1L);
        UUID pageSource = UUID.nameUUIDFromBytes((doc + ":1").getBytes(StandardCharsets.UTF_8));
        assertThat(jdbc.queryForObject("""
                SELECT COUNT(*) FROM app.learning_events
                WHERE student_id = ? AND event_type = 'VIEW_PAGE' AND source_id = ?
                """, Long.class, studentId, pageSource)).isEqualTo(1L);
        JsonNode dashboard = expect(send("GET", "/api/v1/student/dashboard", student, null), 200);
        assertThat(dashboard.path("overview").path("viewedPages").asInt()).isGreaterThanOrEqualTo(1);
        assertThat(dashboard.path("dailyGoal").path("pageActual").asInt()).isGreaterThanOrEqualTo(1);
        assertThat(dashboard.path("activeCourseOfferings").findValuesAsText("courseOfferingId"))
                .contains(offering);
    }

    @Test
    void unpublishedAndForeignDocumentsReturn403Not500() throws Exception {
        String doc = expect(multipart("/api/v1/teacher/documents", teacher, "file", syntheticPdf(),
                "Private PDF", "REFERENCE_PDF"), 201).path("id").asText();
        var deniedStudent = send("GET", "/api/v1/student/materials/" + doc + "/download", student, null);
        var deniedTeacher = send("GET", "/api/v1/teacher/documents/" + doc + "/download", otherTeacher, null);
        org.assertj.core.api.SoftAssertions softly = new org.assertj.core.api.SoftAssertions();
        softly.assertThat(deniedStudent.statusCode()).as("unpublished document student access").isEqualTo(403);
        softly.assertThat(deniedTeacher.statusCode()).as("other teacher document access").isEqualTo(403);
        softly.assertAll();
    }

    @Test
    void courseMaterialTutorPersistsAndReusesConversationHistoryOverHttp() throws Exception {
        String offering = approvedCourse();
        String doc = expect(multipart("/api/v1/teacher/documents", teacher, "file", syntheticPdf(),
                "Tutor slide PDF", "SLIDE_PDF"), 201).path("id").asText();
        new org.springframework.transaction.support.TransactionTemplate(transactions).executeWithoutResult(status ->
                documents.findById(UUID.fromString(doc)).orElseThrow().markReady(1, Instant.now()));
        expect(send("POST", "/api/v1/teacher/documents/" + doc + "/publications", teacher,
                Map.of("courseOfferingIds", List.of(offering))), 204);

        JsonNode first = expect(send("POST", "/api/v1/student/materials/" + doc + "/pages/1/tutor", student,
                Map.of("question", "Khái niệm chính của trang này là gì?")), 200);
        assertThat(first.path("status").asText()).isEqualTo("ANSWERED");
        assertThat(first.path("citations").get(0).path("pageNumber").asInt()).isEqualTo(1);

        JsonNode firstHistory = expect(send("GET", "/api/v1/student/materials/" + doc + "/tutor/history",
                student, null), 200);
        assertThat(firstHistory.path("conversationId").asText()).isNotBlank();
        assertThat(firstHistory.path("messages").size()).isEqualTo(2);
        assertThat(firstHistory.path("messages").get(0).path("role").asText()).isEqualTo("USER");
        assertThat(firstHistory.path("messages").get(1).path("role").asText()).isEqualTo("ASSISTANT");

        expect(send("POST", "/api/v1/student/materials/" + doc + "/pages/1/tutor", student,
                Map.of("question", "Ý đó có ứng dụng gì?")), 200);
        JsonNode continuedHistory = expect(send("GET", "/api/v1/student/materials/" + doc + "/tutor/history",
                student, null), 200);
        assertThat(continuedHistory.path("messages").size()).isEqualTo(4);
        assertThat(tutorRequests).hasSizeGreaterThanOrEqualTo(2);
        assertThat(tutorRequests.get(tutorRequests.size() - 2).history()).isEmpty();
        assertThat(tutorRequests.get(tutorRequests.size() - 1).history()).hasSize(2);
    }

    @Test
    void studyPlanCalendarAndItemLifecycle() throws Exception {
        String offering = approvedCourse();
        LocalDate today = LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh"));
        Map<String, String> plan = Map.of("title", "QA plan", "startDate", today.toString(), "endDate", today.plusDays(7).toString());
        String id = expect(send("POST", "/api/v1/study-plans", student, plan), 201).path("id").asText();
        expect(send("GET", "/api/v1/study-plans", student, null), 200);
        expect(send("GET", "/api/v1/study-plans/" + id, student, null), 200);
        expect(send("GET", "/api/v1/study-plans/" + id, otherStudent, null), 404);
        Map<String, String> update = new HashMap<>(plan);
        update.put("status", "ACTIVE");
        expect(send("PUT", "/api/v1/study-plans/" + id, student, update), 200);
        Map<String, String> task = Map.of("title", "Synthetic task", "type", "TASK",
                "dueAt", Instant.now().plusSeconds(7200).toString(), "courseOfferingId", offering);
        expect(send("POST", "/api/v1/study-plans/" + id + "/items", student,
                Map.of("title", "Foreign class task", "type", "TASK",
                        "dueAt", Instant.now().plusSeconds(7200).toString(),
                        "courseOfferingId", UUID.randomUUID().toString())), 403);
        JsonNode created = expect(send("POST", "/api/v1/study-plans/" + id + "/items", student, task), 201);
        String item = created.path("id").asText();
        assertThat(created.path("courseOfferingId").asText()).isEqualTo(offering);
        expect(send("GET", "/api/v1/study-plans/" + id + "/items", student, null), 200);
        expect(send("PUT", "/api/v1/study-plans/" + id + "/items/" + item, student, task), 200);
        expect(send("PATCH", "/api/v1/study-plan-items/" + item + "/status", student, Map.of("status", "COMPLETED"),
                Map.of("Idempotency-Key", "qa-complete-" + item)), 200);
        expect(send("GET", "/api/v1/calendar?from=" + Instant.now().minusSeconds(60) + "&to=" + Instant.now().plusSeconds(86400), student, null), 200);
        expect(send("DELETE", "/api/v1/study-plans/" + id + "/items/" + item + "/remove", student, null), 204);
        JsonNode afterRemoval = expect(send("GET", "/api/v1/study-plans/" + id + "/items", student, null), 200);
        assertThat(afterRemoval.path("items").toString()).doesNotContain(item);
        UUID itemId = UUID.fromString(item);
        List<UUID> relatedNoticeIds = jdbc.query(
                "SELECT id FROM app.notifications WHERE user_id = ? AND source_type = 'STUDY_PLAN_ITEM' AND source_id = ?",
                (result, row) -> result.getObject("id", UUID.class), studentId, itemId);
        assertThat(relatedNoticeIds).isNotEmpty();
        assertThat(jdbc.queryForObject(
                "SELECT count(*) FROM app.learning_events WHERE student_id = ? AND event_type = 'STUDY_TASK_COMPLETED' AND source_type = 'STUDY_PLAN_ITEM' AND source_id = ?",
                Long.class, studentId, itemId)).isEqualTo(1L);
        assertThat(jdbc.queryForObject(
                "SELECT count(*) FROM app.notification_email_outbox WHERE notification_id = ?",
                Long.class, relatedNoticeIds.get(0))).isEqualTo(1L);
        expect(send("DELETE", "/api/v1/study-plans/" + id + "/items/" + item + "/permanently", student, null), 204);
        expect(send("DELETE", "/api/v1/study-plans/" + id + "/items/" + item + "/permanently", student, null), 204);
        assertThat(jdbc.queryForObject(
                "SELECT count(*) FROM app.study_plan_items WHERE id = ?", Long.class, itemId)).isZero();
        assertThat(jdbc.queryForObject(
                "SELECT count(*) FROM app.learning_events WHERE student_id = ? AND event_type = 'STUDY_TASK_COMPLETED' AND source_type = 'STUDY_PLAN_ITEM' AND source_id = ?",
                Long.class, studentId, itemId)).isZero();
        assertThat(jdbc.queryForObject(
                "SELECT count(*) FROM app.notifications WHERE user_id = ? AND source_type = 'STUDY_PLAN_ITEM' AND source_id = ?",
                Long.class, studentId, itemId)).isZero();
        assertThat(jdbc.queryForObject(
                "SELECT count(*) FROM app.notification_email_outbox WHERE notification_id = ?",
                Long.class, relatedNoticeIds.get(0))).isZero();
        String cancelled = expect(send("POST", "/api/v1/study-plans/" + id + "/items", student,
                Map.of("title", "Cancelled task", "type", "TASK", "dueAt", Instant.now().plusSeconds(9000).toString())), 201)
                .path("id").asText();
        expect(send("DELETE", "/api/v1/study-plans/" + id + "/items/" + cancelled, student, null), 204);
        JsonNode afterCancel = expect(send("GET", "/api/v1/study-plans/" + id + "/items", student, null), 200);
        assertThat(afterCancel.path("items").toString()).contains(cancelled);
        expect(send("DELETE", "/api/v1/study-plans/" + id, student, null), 204);
    }

    @Test
    void browserCorsPreflightPermitsConfiguredFrontend() throws Exception {
        var result = send("OPTIONS", "/api/v1/auth/login", null, null, Map.of(
                "Origin", "http://localhost:3000", "Access-Control-Request-Method", "POST",
                "Access-Control-Request-Headers", "content-type"));
        assertThat(result.statusCode()).as("login CORS preflight").isBetween(200, 299);
        assertThat(result.headers().firstValue("access-control-allow-origin")).contains("http://localhost:3000");
        assertThat(result.headers().firstValue("access-control-allow-credentials")).contains("true");
    }

    @Test
    void documentedJoinTogglePathExists() throws Exception {
        String offering = approvedCourse();
        expect(send("PATCH", "/api/v1/teacher/course-offerings/" + offering + "/join-code", teacher, Map.of("enabled", false)), 200);
    }

    @Test
    void documentedEnrollmentDeletePathExists() throws Exception {
        expect(send("DELETE", "/api/v1/teacher/enrollments/" + MISSING_ID, teacher, null), 404);
        JsonNode course = createCourse();
        String enrollment = expect(send("POST", "/api/v1/student/course-enrollments/join", student,
                Map.of("joinCode", course.path("rawJoinCode").asText())), 201).path("id").asText();
        expect(send("POST", "/api/v1/teacher/enrollments/" + enrollment + "/approve", teacher, null), 200);
        expect(send("DELETE", "/api/v1/teacher/enrollments/" + enrollment, otherTeacher, null), 403);
        assertThat(expect(send("DELETE", "/api/v1/teacher/enrollments/" + enrollment, teacher, null), 200)
                .path("status").asText()).isEqualTo("REMOVED");
    }

    @Test
    void unknownResourceHas404EnvelopeNotInternalError() throws Exception {
        JsonNode error = expect(send("GET", "/api/v1/qa-nonexistent-route", student, null), 404);
        assertThat(error.path("code").asText()).isEqualTo("NOT_FOUND");
        assertThat(error.path("details").isArray()).isTrue();
        assertThat(error.path("traceId").asText()).isNotBlank();
        expect(send("GET", "/api/v1/teacher/documents/" + MISSING_ID + "/download", teacher, null), 404);
    }

    @Test
    void corsRejectsUntrustedOriginsAndStillRequiresSession() throws Exception {
        var denied = send("OPTIONS", "/api/v1/auth/login", null, null, Map.of(
                "Origin", "https://untrusted.example.invalid", "Access-Control-Request-Method", "POST"));
        assertThat(denied.statusCode()).isEqualTo(403);
        assertThat(denied.headers().firstValue("access-control-allow-origin")).isEmpty();
        var allowedOriginButAnonymous = send("GET", "/api/v1/me", null, null, Map.of("Origin", "http://localhost:3000"));
        expect(allowedOriginButAnonymous, 401);
        assertThat(allowedOriginButAnonymous.headers().firstValue("access-control-allow-origin")).contains("http://localhost:3000");
        var preflight = send("OPTIONS", "/api/v1/study-plan-items/" + MISSING_ID + "/status", null, null,
                Map.of("Origin", "http://localhost:3000", "Access-Control-Request-Method", "PATCH",
                        "Access-Control-Request-Headers", "content-type,idempotency-key"));
        assertThat(preflight.statusCode()).isBetween(200, 299);
    }

    @Test
    void notificationRetriesPreserveReadStateAndAreConcurrentSafe() throws Exception {
        UUID source = UUID.randomUUID();
        Instant now = Instant.now();
        var transaction = new org.springframework.transaction.support.TransactionTemplate(transactions);
        var executor = java.util.concurrent.Executors.newFixedThreadPool(4);
        try {
            List<java.util.concurrent.Callable<Boolean>> writes = java.util.stream.IntStream.range(0, 8)
                    .mapToObj(index -> (java.util.concurrent.Callable<Boolean>) () -> transaction.execute(status ->
                            notifications.createDeadlineReminderIfAbsent(studentId, source, "QA concurrency", "Synthetic", now.plusSeconds(3600), now)))
                    .toList();
            int inserted = 0;
            for (var result : executor.invokeAll(writes)) if (Boolean.TRUE.equals(result.get(15, java.util.concurrent.TimeUnit.SECONDS))) inserted++;
            assertThat(inserted).isEqualTo(1);
        } finally {
            executor.shutdownNow();
        }
        var found = notifications.findOwned(studentId, false, 0, 100).items().stream()
                .filter(item -> item.sourceId().equals(source)).toList();
        assertThat(found).hasSize(1);
        UUID notice = found.get(0).id();
        JsonNode read = expect(send("PATCH", "/api/v1/student/notifications/" + notice + "/read", student, null), 200);
        assertThat(Instant.parse(read.path("readAt").asText())).isNotNull();
        Instant storedReadAt = notifications.findOwned(notice, studentId).orElseThrow().readAt();
        assertThat(storedReadAt).isNotNull();
        assertThat(transaction.<Boolean>execute(status -> notifications.createDeadlineReminderIfAbsent(studentId, source,
                "Changed title", "Changed message", now.plusSeconds(7200), now.plusSeconds(1)))).isFalse();
        var preserved = notifications.findOwned(notice, studentId).orElseThrow();
        assertThat(preserved.title()).isEqualTo("QA concurrency");
        assertThat(preserved.readAt()).isEqualTo(storedReadAt);
        assertThat(transaction.<Boolean>execute(status -> notifications.createAssignmentPublishedIfAbsent(studentId, source,
                "QA task", now.plusSeconds(3600), now))).isTrue();
        assertThat(transaction.<Boolean>execute(status -> notifications.createAssignmentPublishedIfAbsent(studentId, source,
                "QA task", now.plusSeconds(3600), now))).isFalse();
        assertThat(transaction.<Boolean>execute(status -> notifications.createAssignmentDeadlineReminderIfAbsent(studentId, source,
                "QA task", now.plusSeconds(3600), now))).isTrue();
        assertThat(transaction.<Boolean>execute(status -> notifications.createAssignmentDeadlineReminderIfAbsent(studentId, source,
                "QA task", now.plusSeconds(3600), now))).isFalse();
    }

    @Test
    void invalidPdfHas422NotInternalError() throws Exception {
        expect(multipart("/api/v1/teacher/documents", teacher, "file", "not-pdf".getBytes(StandardCharsets.UTF_8), "Invalid fixture"), 422);
    }

    @Test
    void authenticatedReadEndpointsDoNotCrash() throws Exception {
        org.assertj.core.api.SoftAssertions softly = new org.assertj.core.api.SoftAssertions();
        for (String path : actualRoutes().stream().filter(route -> route.startsWith("GET ")).map(route -> route.substring(4)).toList()) {
            String concrete = path.replaceAll("\\{[^}]+}", MISSING_ID);
            if (concrete.endsWith("/calendar")) concrete += "?from=" + Instant.now() + "&to=" + Instant.now().plusSeconds(86400);
            String session = path.contains("/teacher/") ? teacher : path.contains("/admin/") ? admin : student;
            var result = send("GET", concrete, session, null);
            softly.assertThat(result.statusCode()).as("GET %s", path).isLessThan(500);
        }
        softly.assertAll();
    }

    @Test
    void auditDocumentedRouteAvailability() throws Exception {
        String contract = Files.readString(Path.of("../../docs/api-plan.md"));
        Set<String> documented = new TreeSet<>();
        var inline = Pattern.compile("(GET|POST|PUT|PATCH|DELETE)(?:/(GET|POST|PUT|PATCH|DELETE))? (/api/v1/[^`\\s]+)").matcher(contract);
        while (inline.find()) {
            documented.add(normalize(inline.group(1) + " " + inline.group(3)));
            if (inline.group(2) != null) documented.add(normalize(inline.group(2) + " " + inline.group(3)));
        }
        var table = Pattern.compile("\\| (GET|POST|PUT|PATCH|DELETE)(?:/(GET|POST|PUT|PATCH|DELETE))? \\| `(/api/v1/[^`]+)`").matcher(contract);
        while (table.find()) {
            documented.add(normalize(table.group(1) + " " + table.group(3)));
            if (table.group(2) != null) documented.add(normalize(table.group(2) + " " + table.group(3)));
        }
        Set<String> actual = actualRoutes();
        Set<String> normalized = new TreeSet<>();
        actual.forEach(route -> normalized.add(normalize(route)));
        actual.forEach(route -> System.out.println("QA_REGISTERED " + route));
        int missing = 0;
        for (String route : documented) {
            if (!normalized.contains(route)) {
                missing++;
                System.out.println("QA_MISSING " + route);
                String method = route.substring(0, route.indexOf(' '));
                String path = route.substring(route.indexOf(' ') + 1).replace("{id}", MISSING_ID);
                // Send only absent-route probes against the isolated application, never a production target.
                String session = path.contains("/teacher/") ? teacher : path.contains("/admin/") ? admin : student;
                send(method, path, session, method.equals("GET") || method.equals("DELETE") ? null : Map.of());
            }
        }
        System.out.printf("QA_INVENTORY registered=%d documentedExplicit=%d missing=%d%n", actual.size(), documented.size(), missing);
        assertThat(actual).isNotEmpty(); // Inventory is diagnostic, not a claim that missing APIs work.
    }

    /** No args; reports exercised method/template pairs. Output void, no files/secrets written. */
    @AfterAll
    void reportCoverage() {
        Set<String> actual = actualRoutes();
        Set<String> normalized = new TreeSet<>();
        actual.forEach(route -> normalized.add(normalize(route)));
        Set<String> exercised = new TreeSet<>(called);
        exercised.retainAll(normalized);
        normalized.removeAll(called);
        normalized.forEach(route -> System.out.println("QA_NOT_EXERCISED " + route));
        System.out.printf("QA_COVERAGE exercisedRegistered=%d notExercised=%d%n", exercised.size(), normalized.size());
    }

    /** Args: synthetic username and role. Input: isolated database. Output: real HTTP session cookies; errors fail setup. */
    private String seedAndLogin(String username, UserRole role) throws Exception {
        Instant now = Instant.now();
        users.save(new UserAccount(UUID.randomUUID(), username + "@ptit.edu.vn", username,
                passwords.encode(PASSWORD), "QA " + role.name(), "Asia/Ho_Chi_Minh", role, UserStatus.ACTIVE, now, now, now));
        // Explicit fixture grant; production registration keeps the migration default false.
        jdbc.update("UPDATE app.users SET ai_enabled=true WHERE username=?",username);
        var response = send("POST", "/api/v1/auth/login", null, Map.of("identifier", username, "password", PASSWORD));
        expect(response, 204);
        return cookies(response);
    }

    /** No args; creates class and approves fixture student using HTTP. Output: class UUID; errors fail scenario. */
    private String approvedCourse() throws Exception {
        JsonNode course = createCourse();
        String id = course.path("id").asText();
        String enrollment = expect(send("POST", "/api/v1/student/course-enrollments/join", student,
                Map.of("joinCode", course.path("rawJoinCode").asText())), 201).path("id").asText();
        expect(send("POST", "/api/v1/teacher/enrollments/" + enrollment + "/approve", teacher, null), 200);
        return id;
    }

    /** No args. Output: fresh class response created through HTTP; failures abort only current scenario. */
    private JsonNode createCourse() throws Exception {
        JsonNode request = expect(send("POST", "/api/v1/teacher/course-opening-requests", teacher,
                Map.of("subjectCode", "QA-HTTP", "subjectName", "Synthetic subject", "credits", 3,
                        "semesterId", semesterId, "code", "QA-" + UUID.randomUUID().toString().substring(0, 8), "name", "QA course")), 201);
        JsonNode approved = expect(send("POST", "/api/v1/admin/course-opening-requests/" + request.path("id").asText() + "/approve", admin,
                Map.of("subjectId", subjectId)), 200);
        return expect(send("POST", "/api/v1/teacher/course-offerings/" + approved.path("courseOfferingId").asText() + "/join-code/regenerate", teacher, null), 200);
    }

    /** Synthetic HTTP scenario: free subject proposal, role isolation, normalization, single approval/rejection. */
    @Test
    void adminApprovalIsRequiredBeforeACourseExists() throws Exception {
        String code = "NEW-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT);
        Map<String,Object> proposal = Map.of("subjectCode", "QA-HTTP", "subjectName", "Synthetic subject", "credits", 3,
                "semesterId", semesterId, "code", code + "-01");
        expect(send("POST", "/api/v1/teacher/course-opening-requests", student, proposal), 403);
        expect(send("POST", "/api/v1/teacher/course-opening-requests", teacher, Map.of("subjectCode", code)), 422);
        JsonNode request = expect(send("POST", "/api/v1/teacher/course-opening-requests", teacher, proposal), 201);
        assertThat(request.path("status").asText()).isEqualTo("PENDING");
        assertThat(request.path("courseOfferingId").isNull()).isTrue();
        assertThat(request.has("rawJoinCode")).isFalse();
        assertThat(subjects.findByCode(code)).isEmpty();
        String id = request.path("id").asText();
        expect(send("POST", "/api/v1/teacher/course-opening-requests", teacher, proposal), 409);
        JsonNode foreignList = expect(send("GET", "/api/v1/teacher/course-opening-requests", otherTeacher, null), 200);
        assertThat(foreignList.path("items").toString()).doesNotContain(id);
        expect(send("POST", "/api/v1/admin/course-opening-requests/" + id + "/approve", teacher, Map.of()), 403);
        JsonNode approved = expect(send("POST", "/api/v1/admin/course-opening-requests/" + id + "/approve", admin,
                Map.of("subjectId", subjectId)), 200);
        assertThat(approved.path("status").asText()).isEqualTo("APPROVED");
        assertThat(subjects.findById(subjectId).orElseThrow().getName()).isEqualTo("Synthetic subject");
        expect(send("GET", "/api/v1/teacher/course-offerings/" + approved.path("courseOfferingId").asText(), teacher, null), 200);
        expect(send("POST", "/api/v1/admin/course-opening-requests/" + id + "/approve", admin, Map.of()), 409);
        expect(send("POST", "/api/v1/teacher/course-offerings", teacher,
                Map.of("subjectId", subjectId, "semesterId", semesterId, "code", code + "-BYPASS")), 409);
        JsonNode rejected = expect(send("POST", "/api/v1/teacher/course-opening-requests", teacher,
                Map.of("subjectCode", "QA-HTTP", "subjectName", "Synthetic subject", "credits", 3,
                        "semesterId", semesterId, "code", "REJECT-" + code)), 201);
        String rejectPath = "/api/v1/admin/course-opening-requests/" + rejected.path("id").asText() + "/reject";
        expect(send("POST", rejectPath, admin, Map.of("reason", " ")), 422);
        assertThat(expect(send("POST", rejectPath, admin, Map.of("reason", "Need clarification")), 200).path("status").asText()).isEqualTo("REJECTED");
        assertThat(subjects.findByCode("DECLINED")).isEmpty();
    }

    /** Real isolated PostgreSQL + HTTP: provisioning, BCrypt login, RBAC, immutable role and subject scope. */
    @Test void adminCreatesTeacherAndSubjectCannotBeBypassed() throws Exception {
        String username="new-teacher-"+UUID.randomUUID().toString().substring(0,8);
        Map<String,Object> input=Map.of("fullName","Synthetic Teacher","email",username+"@example.test","username",username,"password",PASSWORD,"subjectId",subjectId);
        expect(send("POST","/api/v1/admin/teachers",null,input),401);
        expect(send("POST","/api/v1/admin/teachers",student,input),403);
        expect(send("POST","/api/v1/admin/teachers",teacher,input),403);
        JsonNode created=expect(send("POST","/api/v1/admin/teachers",admin,input),201);
        assertThat(created.path("role").asText()).isEqualTo("TEACHER");
        assertThat(created.path("username").asText()).isEqualTo(username+"@example.test");
        assertThat(created.path("subjectId").asText()).isEqualTo(subjectId.toString());
        assertThat(created.path("aiEnabled").isBoolean()).isTrue();
        assertThat(created.path("aiEnabled").asBoolean()).isFalse();
        assertThat(created.has("password")).isFalse();assertThat(created.has("passwordHash")).isFalse();
        expect(send("POST","/api/v1/admin/teachers",admin,input),409);
        expect(send("POST","/api/v1/admin/teachers",admin,Map.of("fullName","T","email","invalid","username","x","password","short","subjectId",subjectId)),422);
        HttpResponse<byte[]> login=send("POST","/api/v1/auth/login",null,Map.of("identifier",username+"@example.test","password",PASSWORD));
        expect(login,204);String session=login.headers().allValues("set-cookie").stream().map(value->value.split(";",2)[0]).collect(java.util.stream.Collectors.joining("; "));
        assertThat(expect(send("GET","/api/v1/teacher/subject",session,null),200).path("id").asText()).isEqualTo(subjectId.toString());
        expect(send("PATCH","/api/v1/admin/users/"+created.path("id").asText(),admin,Map.of("role","ADMIN","status","ACTIVE")),422);
        expect(send("POST","/api/v1/teacher/course-opening-requests",session,Map.of("subjectCode","OTHER","subjectName","Other","credits",3,"semesterId",semesterId,"code","OTHER-01")),403);
        JsonNode proposal=expect(send("POST","/api/v1/teacher/course-opening-requests",session,Map.of("subjectCode","QA-HTTP","subjectName","Synthetic subject","credits",3,"semesterId",semesterId,"code",username.toUpperCase(Locale.ROOT))),201);
        expect(send("POST","/api/v1/admin/course-opening-requests/"+proposal.path("id").asText()+"/approve",admin,Map.of("subjectId",UUID.randomUUID())),403);
        expect(send("POST","/api/v1/admin/course-opening-requests/"+proposal.path("id").asText()+"/approve",admin,Map.of("subjectId",subjectId)),200);
    }

    /** Args: none. Input: synthetic Student/Teacher sessions and isolated PostgreSQL.
     * Output: void; verifies live grant/revocation, six AI gates, unchanged learning/history and audit.
     * Errors: any unexpected response, provider side effect or identity leak fails the scenario. */
    @Test void adminAiGrantsApplyImmediatelyWithoutBlockingStudy() throws Exception {
        String fresh=seedAndLogin("qa-ai-"+UUID.randomUUID().toString().substring(0,8),UserRole.STUDENT);
        UUID id=UUID.fromString(expect(send("GET","/api/v1/me",fresh,null),200).path("id").asText());
        UUID teacherId=UUID.fromString(expect(send("GET","/api/v1/me",teacher,null),200).path("id").asText());
        UUID adminId=UUID.fromString(expect(send("GET","/api/v1/me",admin,null),200).path("id").asText());
        UUID doc=seedReadyPersonalDocument(id);
        String conversation=expect(send("POST","/api/v1/student/chat/conversations",fresh,
                Map.of("selectedDocumentIds",List.of(doc))),201).path("id").asText();
        String userPath="/api/v1/admin/users/"+id;
        expect(send("PATCH",userPath,null,Map.of("aiEnabled",false)),401);
        expect(send("PATCH",userPath,fresh,Map.of("aiEnabled",true)),403);
        expect(send("PATCH",userPath,teacher,Map.of("aiEnabled",true)),403);
        expect(send("PATCH",userPath,admin,Map.of()),422);
        expect(send("PATCH",userPath,admin,Map.of("aiEnabled","invalid")),422);
        expect(send("PATCH",userPath,admin,Map.of("aiEnabled","true")),422);
        expect(send("PATCH",userPath,admin,Map.of("aiEnabled",1)),422);
        expect(send("PATCH","/api/v1/admin/users/"+adminId,admin,Map.of("aiEnabled",true)),422);
        JsonNode revoked=expect(send("PATCH",userPath,admin,Map.of("aiEnabled",false)),200);
        assertThat(revoked.path("aiEnabled").isBoolean()).isTrue();
        assertThat(revoked.path("aiEnabled").asBoolean()).isFalse();
        int calls=org.mockito.Mockito.mockingDetails(ai).getInvocations().size();
        for(String path:List.of("/api/v1/student/chat/conversations",
                "/api/v1/student/chat/conversations/"+conversation+"/messages",
                "/api/v1/student/materials/"+doc+"/pages/1/tutor",
                "/api/v1/quizzes","/api/v1/review/quizzes/"+UUID.randomUUID()+"/regenerate")) {
            assertThat(expect(send("POST",path,fresh,Map.of()),403).path("code").asText()).isEqualTo("AI_ACCESS_DISABLED");
        }
        assertThat(org.mockito.Mockito.mockingDetails(ai).getInvocations().size()).isEqualTo(calls);
        expect(send("GET","/api/v1/me",fresh,null),200);
        expect(send("GET","/api/v1/personal-documents",fresh,null),200);
        expect(send("GET","/api/v1/student/chat/conversations/"+conversation,fresh,null),200);
        JsonNode granted=expect(send("PATCH",userPath,admin,Map.of("aiEnabled",true)),200);
        assertThat(granted.path("aiEnabled").asBoolean()).isTrue();
        expect(send("POST","/api/v1/student/chat/conversations",fresh,Map.of("selectedDocumentIds",List.of(doc))),201);
        assertThat(expect(send("GET","/api/v1/admin/users?role=STUDENT&size=100",admin,null),200)
                .path("items").findValuesAsText("id")).contains(id.toString());
        try {
            expect(send("PATCH","/api/v1/admin/users/"+teacherId,admin,Map.of("aiEnabled",false)),200);
            assertThat(expect(send("POST","/api/v1/teacher/quizzes/generations",teacher,Map.of()),403)
                    .path("code").asText()).isEqualTo("AI_ACCESS_DISABLED");
            expect(send("GET","/api/v1/teacher/course-offerings",teacher,null),200);
        } finally {
            expect(send("PATCH","/api/v1/admin/users/"+teacherId,admin,Map.of("aiEnabled",true)),200);
        }
        assertThat(expect(send("GET","/api/v1/admin/system-logs?action=USER_AI_REVOKED",admin,null),200)
                .path("totalItems").asLong()).isGreaterThan(0);
    }

    /** Args: none. Input: synthetic approved classes, publication and submitted essay, isolated PostgreSQL.
     * Output: void; verifies deletion/RBAC/idempotency, hidden read surfaces and retained history/files.
     * Errors: any exposure, missing retained record or unexpected HTTP response fails this scenario. */
    @Test void adminSoftDeletesClassWithoutErasingHistory() throws Exception {
        String offering=approvedCourse();
        UUID courseId=UUID.fromString(offering);
        UUID doc=seedReadyCourseMaterial(syntheticPdf());
        expect(send("POST","/api/v1/teacher/documents/"+doc+"/publications",teacher,
                Map.of("courseOfferingIds",List.of(offering))),204);
        String assignment=expect(send("POST","/api/v1/teacher/course-offerings/"+offering+"/assignments",teacher,
                Map.of("title","Retained essay","description","Synthetic history","dueAt",Instant.now().plusSeconds(86400).toString())),201).path("id").asText();
        expect(send("POST","/api/v1/teacher/assignments/"+assignment+"/publish",teacher,null),200);
        expect(send("POST","/api/v1/student/assignments/"+assignment+"/submissions",student,Map.of("answerText","Retained answer")),200);
        expect(send("PUT","/api/v1/student/materials/"+doc+"/pages/1/note",student,Map.of("content","Retained note")),200);
        String code=expect(send("POST","/api/v1/teacher/course-offerings/"+offering+"/join-code/regenerate",teacher,null),200).path("rawJoinCode").asText();
        String path="/api/v1/admin/course-offerings/"+offering;
        expect(send("DELETE",path,null,null),401);
        expect(send("DELETE",path,teacher,null),403);
        expect(send("DELETE",path,student,null),403);
        expect(send("DELETE","/api/v1/admin/course-offerings/"+UUID.randomUUID(),admin,null),404);
        expect(send("DELETE",path,admin,null),204);
        expect(send("DELETE",path,admin,null),204);
        expect(send("GET",path,admin,null),404);
        assertThat(expect(send("GET","/api/v1/admin/course-offerings?size=100",admin,null),200).toString()).doesNotContain(offering);
        assertThat(expect(send("GET","/api/v1/teacher/course-offerings",teacher,null),200).toString()).doesNotContain(offering);
        assertThat(expect(send("GET","/api/v1/student/course-offerings",student,null),200).toString()).doesNotContain(offering);
        assertThat(expect(send("GET","/api/v1/student/course-enrollments",student,null),200).toString()).doesNotContain(offering);
        assertThat(expect(send("GET","/api/v1/review/course-offerings",student,null),200).toString()).doesNotContain(offering);
        assertThat(expect(send("GET","/api/v1/student/assignments",student,null),200).toString()).doesNotContain(assignment);
        assertThat(expect(send("GET","/api/v1/teacher/course-opening-requests?size=100",teacher,null),200).toString()).doesNotContain(offering);
        expect(send("GET","/api/v1/teacher/course-offerings/"+offering,teacher,null),404);
        assertThat(send("GET","/api/v1/student/course-offerings/"+offering,student,null).statusCode()).isIn(403,404);
        assertThat(send("GET","/api/v1/student/materials/"+doc+"/tutor/history",student,null).statusCode()).isIn(403,404);
        assertThat(send("POST","/api/v1/student/assignments/"+assignment+"/submissions",student,Map.of("answerText","Blocked update")).statusCode()).isIn(403,404);
        expect(send("POST","/api/v1/student/course-enrollments/join",otherStudent,Map.of("joinCode",code)),404);
        JsonNode ownedDocs=expect(send("GET","/api/v1/teacher/documents",teacher,null),200);
        assertThat(ownedDocs.toString()).contains(doc.toString()).doesNotContain(offering);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM app.course_enrollments WHERE course_offering_id=?",Long.class,courseId)).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM app.assignment_submissions WHERE assignment_id=?",Long.class,UUID.fromString(assignment))).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM app.page_notes WHERE document_id=? AND student_id=?",Long.class,doc,studentId)).isEqualTo(1);
        assertThat(send("GET","/api/v1/teacher/documents/"+doc+"/download",teacher,null).statusCode()).isEqualTo(200);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM app.course_offerings WHERE id=? AND deleted_at IS NOT NULL AND status='LOCKED' AND NOT join_enabled",Long.class,courseId)).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM app.system_logs WHERE target_id=? AND action='COURSE_DELETED'",Long.class,courseId)).isEqualTo(1);
        // Deletion must also work for previously archived/locked classes, not only ACTIVE.
        for(String transition:List.of("archive","lock")) {
            String extra=createCourse().path("id").asText();
            expect(send("POST","/api/v1/admin/course-offerings/"+extra+"/"+transition,admin,null),200);
            expect(send("DELETE","/api/v1/admin/course-offerings/"+extra,admin,null),204);
        }
    }

    /** Synthetic PDF management preserves bytes/index identity and enforces owner-scoped atomic moves. */
    @Test
    void teacherCanRenameMoveAndDeleteDocuments() throws Exception {
        JsonNode doc = expect(multipart("/api/v1/teacher/documents", teacher, "file", syntheticPdf(), "Original title", "REFERENCE_PDF"), 201);
        String documentId = doc.path("id").asText();
        JsonNode libraries = expect(send("GET", "/api/v1/teacher/resource-libraries", teacher, null), 200);
        String source = "";
        for (JsonNode library : libraries) if (library.path("libraryType").asText().equals("DEFAULT")) source = library.path("id").asText();
        expect(send("POST", "/api/v1/teacher/resource-libraries", teacher, Map.of("name", "Retired subject folder", "subjectId", subjectId)), 422);
        String target = expect(send("POST", "/api/v1/teacher/resource-libraries", teacher, Map.of("name", "Target private folder")), 201).path("id").asText();
        String path = "/api/v1/teacher/resource-libraries/" + source + "/move-documents";
        expect(send("PATCH", "/api/v1/teacher/documents/" + documentId, teacher, Map.of("title", " ")), 422);
        expect(send("PATCH", "/api/v1/teacher/documents/" + documentId, otherTeacher, Map.of("title", "Foreign")), 403);
        expect(send("PATCH", "/api/v1/teacher/documents/" + documentId, teacher, Map.of("title", "Renamed")), 204);
        expect(send("POST", path, teacher, Map.of("targetLibraryId", target, "documentIds", List.of(documentId, MISSING_ID))), 404);
        expect(send("POST", path, otherTeacher, Map.of("targetLibraryId", target, "documentIds", List.of(documentId))), 404);
        expect(send("POST", path, teacher, Map.of("targetLibraryId", target, "documentIds", List.of(documentId))), 204);
        JsonNode moved = expect(send("GET", "/api/v1/teacher/resource-libraries", teacher, null), 200);
        for (JsonNode library : moved) {
            if (library.path("id").asText().equals(source)) assertThat(library.path("items").toString()).doesNotContain(documentId);
            if (library.path("id").asText().equals(target)) {
                assertThat(library.path("items").toString()).contains(documentId).contains("Renamed");
            }
        }
        assertThat(send("GET", "/api/v1/teacher/documents/" + documentId + "/download", teacher, null).statusCode()).isEqualTo(200);
        expect(send("DELETE", "/api/v1/teacher/documents/" + documentId, teacher, null), 204);
        expect(send("GET", "/api/v1/teacher/documents/" + documentId + "/download", teacher, null), 404);
    }

    /**
     * Args: offeringId of a class owned by the synthetic Teacher with an APPROVED synthetic Student.
     * Input: isolated app schema and in-memory storage double; no user or production document is read.
     * Output: identifiers and bytes for one published Teacher Quiz image fixture.
     * Side effects: inserts synthetic document/Quiz/question/image rows and stores one valid 1x1 PNG.
     * Errors: missing fixture accounts, constraint violations or storage setup failures abort the test.
     */
    private QuizImageFixture seedPublishedTeacherQuizImage(UUID offeringId) {
        UUID teacherId = users.findByIdentifier("qa-teacher").orElseThrow().id();
        Instant now = Instant.now();
        UUID documentId = UUID.randomUUID();
        UUID quizId = UUID.randomUUID();
        UUID questionId = UUID.randomUUID();
        UUID imageId = UUID.randomUUID();
        String objectKey = "qa/quiz-images/" + imageId + ".png";
        java.sql.Timestamp timestamp = java.sql.Timestamp.from(now);
        byte[] png = Base64.getDecoder().decode(
                "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=");

        jdbc.update("""
                INSERT INTO app.documents
                    (id, owner_id, owner_role, document_scope, file_name, display_name, file_type,
                     mime_type, file_size, storage_key, processing_status, document_version,
                     page_count, created_at, updated_at)
                VALUES (?, ?, 'TEACHER', 'COURSE_MATERIAL', ?, ?, 'PDF', 'application/pdf', ?, ?,
                        'READY', 1, 1, ?, ?)
                """, documentId, teacherId, "synthetic-quiz-source.pdf", "Synthetic Quiz Source",
                128L, "qa/documents/" + documentId + ".pdf", timestamp, timestamp);
        jdbc.update("""
                INSERT INTO app.ai_quiz_drafts
                    (id, owner_id, mode, prompt, title, status, destination_type,
                     course_offering_id, created_at, accepted_at)
                VALUES (?, ?, 'COURSE_TEACHER', ?, ?, 'PUBLISHED', 'COURSE_OFFERING', ?, ?, ?)
                """, quizId, teacherId, "Synthetic image question", "Synthetic published Quiz",
                offeringId, timestamp, timestamp);
        jdbc.update("""
                INSERT INTO app.ai_quiz_questions
                    (id, quiz_id, position, question_text, explanation, correct_option_index)
                VALUES (?, ?, 0, ?, ?, 0)
                """, questionId, quizId, "Synthetic image question?", "Synthetic explanation.");
        jdbc.update("""
                INSERT INTO app.ai_quiz_question_images
                    (id, question_id, document_id, document_version, page_number,
                     bbox_x, bbox_y, bbox_width, bbox_height, object_key, alt_text, created_at)
                VALUES (?, ?, ?, 1, 1, 0.1, 0.1, 0.5, 0.5, ?, ?, ?)
                """, imageId, questionId, documentId, objectKey, "Synthetic diagram", timestamp);
        objects.put(objectKey, png);
        return new QuizImageFixture(imageId, png);
    }

    /** Immutable output contract for the synthetic private Quiz image fixture. */
    private record QuizImageFixture(UUID imageId, byte[] png) { }

    /**
     * Args: ownerId of the isolated synthetic Student.
     * Input: app schema only; no file content or production upload is read.
     * Output: UUID of one READY Personal PDF metadata fixture.
     * Side effects: inserts one synthetic document row. Errors: database constraints abort the test.
     */
    private UUID seedReadyPersonalDocument(UUID ownerId) {
        UUID documentId = UUID.randomUUID();
        java.sql.Timestamp timestamp = java.sql.Timestamp.from(Instant.now());
        jdbc.update("""
                INSERT INTO app.documents
                    (id, owner_id, owner_role, document_scope, file_name, display_name, file_type,
                     mime_type, file_size, storage_key, processing_status, document_version,
                     page_count, created_at, updated_at)
                VALUES (?, ?, 'STUDENT', 'PERSONAL', ?, ?, 'PDF', 'application/pdf', ?, ?,
                        'READY', 1, 1, ?, ?)
                """, documentId, ownerId, "synthetic-personal.pdf", "Synthetic Personal PDF",
                128L, "qa/personal/" + documentId + ".pdf", timestamp, timestamp);
        return documentId;
    }

    /**
     * Args: none.
     * Input: isolated synthetic Teacher account and repository; no external or user file is read.
     * Output: UUID of one READY version-1 SLIDE_PDF with one page.
     * Side effects: stores only synthetic Course Material metadata. Errors: repository failures abort setup.
     */
    private UUID seedReadyCourseMaterial() {
        return seedReadyCourseMaterial(new byte[] { 1 });
    }

    /**
     * Args: synthetic PDF bytes to expose through the in-memory storage double.
     * Input: isolated Teacher account only. Output: READY SLIDE_PDF UUID backed by those exact bytes.
     * Side effects: stores synthetic metadata and bytes. Errors: repository failures abort setup.
     */
    private UUID seedReadyCourseMaterial(byte[] content) {
        UUID teacherId = users.findByIdentifier("qa-teacher").orElseThrow().id();
        UUID documentId = UUID.randomUUID();
        Instant now = Instant.now();
        String objectKey = "qa/course-materials/" + documentId + ".pdf";
        var document = new com.studyflow.document.domain.CourseMaterialDocument(
                documentId,
                teacherId,
                "synthetic-digital-technique.pdf",
                "Synthetic Digital Technique Slides",
                objectKey,
                content.length,
                1,
                com.studyflow.document.domain.CourseMaterialType.SLIDE_PDF,
                now);
        document.markReady(1, now);
        documents.save(document);
        objects.put(objectKey, Arrays.copyOf(content, content.length));
        return documentId;
    }

    /**
     * No args. Output: published assignment ID with student subsequently approved, using HTTP only.
     * Separate downstream fixture avoids blocking submission tests on the known publication-notification failure.
     * Does not assert that publication with existing students succeeds. Errors abort scenario.
     */
    private String assignmentPublishedBeforeEnrollment() throws Exception {
        JsonNode course = createCourse();
        String offering = course.path("id").asText();
        String assignment = expect(send("POST", "/api/v1/teacher/course-offerings/" + offering + "/assignments", teacher,
                Map.of("title", "QA prepublished task", "description", "Synthetic task", "dueAt", Instant.now().plusSeconds(86400).toString())), 201).path("id").asText();
        expect(send("POST", "/api/v1/teacher/assignments/" + assignment + "/publish", teacher, null), 200);
        String enrollment = expect(send("POST", "/api/v1/student/course-enrollments/join", student,
                Map.of("joinCode", course.path("rawJoinCode").asText())), 201).path("id").asText();
        expect(send("POST", "/api/v1/teacher/enrollments/" + enrollment + "/approve", teacher, null), 200);
        return assignment;
    }

    /** Test-only exception observer. Leaves application handling unchanged; never prints exception messages or SQL. */
    @org.springframework.boot.test.context.TestConfiguration(proxyBeanMethods = false)
    static class Diagnostics implements org.springframework.web.servlet.config.annotation.WebMvcConfigurer {
        /** Args: mutable resolver chain. Output void; observes exception class/SQL state and delegates unchanged. Errors: none. */
        @Override
        public void extendHandlerExceptionResolvers(List<org.springframework.web.servlet.HandlerExceptionResolver> resolvers) {
            resolvers.add(0, (request, response, handler, exception) -> {
                Throwable root = exception;
                while (root.getCause() != null && root.getCause() != root) root = root.getCause();
                String state = root instanceof java.sql.SQLException sql ? sql.getSQLState() : "none";
                System.out.printf("QA_EXCEPTION %s %s type=%s root=%s sqlState=%s%n", request.getMethod(),
                        normalize(request.getRequestURI()), exception.getClass().getSimpleName(), root.getClass().getSimpleName(), state);
                return null;
            });
        }
    }

    /** Args: method/path, optional session/JSON fixture. Output: real response; network/JSON exceptions fail test. */
    private HttpResponse<byte[]> send(String method, String path, String session, Object body) throws Exception {
        return send(method, path, session, body, Map.of());
    }

    /** Args: method/path/session/JSON body and extra headers. Output: response; logs only safe route/status. Errors: I/O. */
    private HttpResponse<byte[]> send(String method, String path, String session, Object body, Map<String, String> headers) throws Exception {
        HttpRequest.Builder request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path)).timeout(Duration.ofSeconds(20));
        if (session != null) request.header("Cookie", session);
        headers.forEach(request::header);
        if (body != null) request.header("Content-Type", "application/json");
        request.method(method, body == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofByteArray(json.writeValueAsBytes(body)));
        var response = client.send(request.build(), HttpResponse.BodyHandlers.ofByteArray());
        recordCall(method, path, response.statusCode());
        return response;
    }

    /** Args: upload path/session, file part name and synthetic bytes, optional title. Output: HTTP response; errors fail test. */
    private HttpResponse<byte[]> multipart(String path, String session, String field, byte[] bytes, String title) throws Exception {
        return multipart(path, session, field, bytes, title, "SLIDE_PDF");
    }

    /**
     * Args: upload path/session, file part name, synthetic bytes, optional title and material type.
     * Input: materialType is used only by the teacher document endpoint and must be a supported enum value.
     * Output: raw HTTP response. Side effects: sends one multipart request to the test server.
     * Errors: request construction or transport failures propagate to the test.
     */
    private HttpResponse<byte[]> multipart(String path, String session, String field, byte[] bytes, String title,
                                           String materialType) throws Exception {
        String boundary = "qa-" + UUID.randomUUID();
        ByteArrayOutputStream body = new ByteArrayOutputStream();
        if (title != null) body.write(("--" + boundary + "\r\nContent-Disposition: form-data; name=\"title\"\r\n\r\n" + title + "\r\n").getBytes(StandardCharsets.UTF_8));
        if (path.equals("/api/v1/teacher/documents")) {
            body.write(("--" + boundary + "\r\nContent-Disposition: form-data; name=\"materialType\"\r\n\r\n" + materialType + "\r\n")
                    .getBytes(StandardCharsets.UTF_8));
        }
        body.write(("--" + boundary + "\r\nContent-Disposition: form-data; name=\"" + field + "\"; filename=\"synthetic.pdf\"\r\nContent-Type: application/pdf\r\n\r\n").getBytes(StandardCharsets.UTF_8));
        body.write(bytes);
        body.write(("\r\n--" + boundary + "--\r\n").getBytes(StandardCharsets.UTF_8));
        var request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path)).timeout(Duration.ofSeconds(20))
                .header("Cookie", session).header("Content-Type", "multipart/form-data; boundary=" + boundary)
                .POST(HttpRequest.BodyPublishers.ofByteArray(body.toByteArray())).build();
        var response = client.send(request, HttpResponse.BodyHandlers.ofByteArray());
        recordCall("POST", path, response.statusCode());
        return response;
    }

    /** Args: method/path/status. Output void; records only safe path without identifiers/query/body. Errors: none. */
    private void recordCall(String method, String path, int status) {
        String route = normalize(method + " " + path);
        called.add(route);
        System.out.println("QA_HTTP " + route + " -> " + status);
    }

    /** Args: response and expected status. Output: parsed JSON or empty object; mismatch/invalid JSON fails test. */
    private JsonNode expect(HttpResponse<byte[]> response, int expected) throws Exception {
        assertThat(response.statusCode()).as("HTTP %s %s", response.request().method(), normalize(response.uri().getPath())).isEqualTo(expected);
        return response.body().length == 0 ? json.createObjectNode() : json.readTree(response.body());
    }

    /** Args: login/refresh response. Output: cookie header held in memory only. Errors: missing cookies fail test. */
    private static String cookies(HttpResponse<byte[]> response) {
        List<String> values = response.headers().allValues("set-cookie");
        assertThat(values.size()).isGreaterThanOrEqualTo(2);
        return String.join("; ", values.stream().map(value -> value.split(";", 2)[0]).toList());
    }

    /** No args. Output: real registered method/path set; side effects/errors: none. */
    private Set<String> actualRoutes() {
        Set<String> routes = new TreeSet<>();
        mappings.getHandlerMethods().keySet().forEach(mapping -> mapping.getPatternValues().stream()
                .filter(path -> path.startsWith("/api/v1/")).forEach(path -> mapping.getMethodsCondition().getMethods()
                        .forEach(method -> routes.add(method.name() + " " + path))));
        return routes;
    }

    /** Args: method/path or path. Output: query-free normalized route; no mutation or errors. */
    private static String normalize(String route) {
        return route.split("\\?", 2)[0].replaceAll("\\{[^}]+}", "{id}")
                .replaceAll("[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}", "{id}");
    }

    /** No args. Output: one-page text PDF bytes entirely synthetic; errors: PDFBox I/O fails test. */
    private static byte[] syntheticPdf() throws Exception {
        try (PDDocument pdf = new PDDocument(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            pdf.addPage(new PDPage());
            try (PDPageContentStream page = new PDPageContentStream(pdf, pdf.getPage(0))) {
                page.beginText();
                page.setFont(new PDType1Font(Standard14Fonts.FontName.HELVETICA), 12);
                page.newLineAtOffset(40, 700);
                page.showText("Synthetic StudyFlow HTTP test document");
                page.endText();
            }
            pdf.save(out);
            return out.toByteArray();
        }
    }
}
