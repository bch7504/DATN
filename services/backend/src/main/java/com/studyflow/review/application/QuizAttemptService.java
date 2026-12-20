package com.studyflow.review.application;

import com.studyflow.common.exception.ApiException;
import com.studyflow.enrollment.domain.CourseEnrollmentRepository;
import com.studyflow.enrollment.domain.EnrollmentStatus;
import com.studyflow.progress.application.LearningEventService;
import com.studyflow.progress.application.RecordLearningEventCommand;
import com.studyflow.progress.domain.EventType;
import com.studyflow.review.domain.Quiz;
import com.studyflow.review.domain.QuizCreatorRole;
import com.studyflow.review.domain.QuizAnswer;
import com.studyflow.review.domain.QuizAnswerRepository;
import com.studyflow.review.domain.QuizAttempt;
import com.studyflow.review.domain.QuizAttemptRepository;
import com.studyflow.review.domain.QuizAttemptStatus;
import com.studyflow.review.domain.QuizQuestion;
import com.studyflow.review.domain.QuizQuestionRepository;
import com.studyflow.review.domain.QuizQuestionSource;
import com.studyflow.review.domain.QuizQuestionSourceRepository;
import com.studyflow.review.domain.QuizRepository;
import com.studyflow.review.domain.QuizQuestionImage;
import com.studyflow.review.domain.QuizQuestionImageRepository;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Application service for executing quiz attempts and scoring with Java.
 */
@Service
public class QuizAttemptService {

    private final QuizRepository quizRepository;
    private final QuizQuestionRepository quizQuestionRepository;
    private final QuizQuestionSourceRepository quizQuestionSourceRepository;
    private final QuizAttemptRepository quizAttemptRepository;
    private final QuizAnswerRepository quizAnswerRepository;
    private final CourseEnrollmentRepository enrollmentRepository;
    private final LearningEventService learningEventService;
    private final Clock clock;
    private final QuizQuestionImageRepository questionImages;

    /** Args: required repositories, learning-event service, safe image reader and clock. Output: attempt service; no side effects. */
    public QuizAttemptService(
            QuizRepository quizRepository,
            QuizQuestionRepository quizQuestionRepository,
            QuizQuestionSourceRepository quizQuestionSourceRepository,
            QuizAttemptRepository quizAttemptRepository,
            QuizAnswerRepository quizAnswerRepository,
            CourseEnrollmentRepository enrollmentRepository,
            LearningEventService learningEventService,
            QuizQuestionImageRepository questionImages,
            Clock clock
    ) {
        this.quizRepository = quizRepository;
        this.quizQuestionRepository = quizQuestionRepository;
        this.quizQuestionSourceRepository = quizQuestionSourceRepository;
        this.quizAttemptRepository = quizAttemptRepository;
        this.quizAnswerRepository = quizAnswerRepository;
        this.enrollmentRepository = enrollmentRepository;
        this.learningEventService = learningEventService;
        this.clock = clock;
        this.questionImages = questionImages;
    }

    /**
     * Args: ready personal Quiz UUID and authenticated Student UUID.
     * Input: a Student-owned personal Quiz, including one filed under a Course Offering;
     * class enrollment never grants access to another Student's Quiz. Teacher Quiz is rejected here.
     * Output: a new IN_PROGRESS attempt with questions but no answer key.
     * Errors: 403 wrong owner/Teacher Quiz, 404 missing Quiz, 422 invalid state or empty Quiz.
     */
    @Transactional
    public StartQuizAttemptResult startAttempt(UUID quizId, UUID studentId) {
        return startAttempt(quizId, studentId, false);
    }

    /**
     * Args: Teacher Quiz UUID and approved Student UUID supplied by QuizAssignmentService.
     * Input: a PUBLISHED Teacher Quiz already authorized through a published assignment.
     * Output: a new IN_PROGRESS attempt without exposing the answer key.
     * Errors: 403 wrong Quiz kind/enrollment, 404 missing Quiz, 422 invalid state or empty Quiz.
     */
    @Transactional
    public StartQuizAttemptResult startAssignmentAttempt(UUID quizId, UUID studentId) {
        return startAttempt(quizId, studentId, true);
    }

    private StartQuizAttemptResult startAttempt(UUID quizId, UUID studentId, boolean assignmentContext) {
        Quiz quiz = requireQuiz(quizId);

        if (assignmentContext && quiz.getCreatorRole() != QuizCreatorRole.TEACHER) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "ASSIGNMENT_QUIZ_REQUIRED",
                    "Bài tập trắc nghiệm phải sử dụng Quiz của giảng viên.");
        }
        if (!assignmentContext && quiz.getCreatorRole() == QuizCreatorRole.TEACHER) {
            throw new ApiException(HttpStatus.FORBIDDEN, "TEACHER_QUIZ_REQUIRES_ASSIGNMENT",
                    "Quiz của giảng viên chỉ được làm từ bài tập đã giao.");
        }

        // If quiz is attached to a course offering, verify student enrollment
        if (quiz.getCourseOfferingId() != null) {
            boolean approved = enrollmentRepository
                    .findByCourseOfferingIdAndStudentId(quiz.getCourseOfferingId(), studentId)
                    .map(e -> e.getStatus() == EnrollmentStatus.APPROVED)
                    .orElse(false);
            if (!approved && !quiz.getCreatedBy().equals(studentId)) {
                throw new ApiException(HttpStatus.FORBIDDEN, "FORBIDDEN_QUIZ", "Bạn không có quyền làm quiz này.");
            }
        } else if (!quiz.getCreatedBy().equals(studentId)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "FORBIDDEN_QUIZ", "Quiz cá nhân không thuộc về bạn.");
        }
        requirePersonalQuizOwner(quiz, studentId);

        if (!quiz.canAttempt()) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "QUIZ_NOT_READY", "Quiz chưa sẵn sàng để làm bài.");
        }

        List<QuizQuestion> questions = quizQuestionRepository.findByQuizIdOrderByQuestionOrderAsc(quizId);
        if (questions.isEmpty()) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "EMPTY_QUIZ", "Quiz không có câu hỏi.");
        }

        Instant now = Instant.now(clock);
        UUID attemptId = UUID.randomUUID();
        QuizAttempt attempt = QuizAttempt.start(attemptId, quizId, studentId, questions.size(), now);
        quizAttemptRepository.save(attempt);

        Map<UUID, QuizQuestionImage> images = questionImages.findByQuizId(quizId);
        List<QuizQuestionTakingDTO> takingQuestions = questions.stream()
                .map(q -> new QuizQuestionTakingDTO(
                        q.getId(),
                        q.getQuestionOrder(),
                        q.getQuestionText(),
                        List.of(
                                new QuestionOptionDTO(0, q.getOptionA()),
                                new QuestionOptionDTO(1, q.getOptionB()),
                                new QuestionOptionDTO(2, q.getOptionC()),
                                new QuestionOptionDTO(3, q.getOptionD())
                        ), imageDescriptor(images.get(q.getId()))
                ))
                .toList();

        return new StartQuizAttemptResult(
                attemptId,
                quizId,
                quiz.getTitle(),
                now,
                questions.size(),
                takingQuestions
        );
    }

    /**
     * Args: required command with attempt UUID, authenticated Student UUID and selected answers.
     * Input: an IN_PROGRESS personal attempt owned by the Student; the Quiz must also belong to
     * that Student, including attempts created before ownership enforcement was introduced.
     * Output: scored result with answer reviews; saves answers, score and one completion event.
     * Errors: 404 missing attempt/Quiz, 403 wrong owner or Teacher Quiz outside assignment context,
     * 422 already submitted. Caller must not disclose questions or citations after denial.
     */
    @Transactional
    public SubmitQuizAttemptResult submitAttempt(SubmitQuizAttemptCommand command) {
        return submitAttempt(command, false);
    }

    /**
     * Args: required attempt/Student UUIDs and selected answers in command.
     * Input: Teacher Quiz attempt already authorized by QuizAssignmentService for a published assignment.
     * Output: Java score and reviews; caller saves the assignment submission in the same transaction.
     * Errors: 403 wrong owner, 404 missing attempt/Quiz, 422 non-Teacher Quiz or already submitted.
     */
    @Transactional
    public SubmitQuizAttemptResult submitAssignmentAttempt(SubmitQuizAttemptCommand command) {
        return submitAttempt(command, true);
    }

    /** Args: typed command and trusted assignment flag. Output: score and completion event. Errors: owner/kind/state checks before writes. */
    private SubmitQuizAttemptResult submitAttempt(SubmitQuizAttemptCommand command, boolean assignmentContext) {
        QuizAttempt attempt = quizAttemptRepository.findById(command.attemptId())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "ATTEMPT_NOT_FOUND", "Không tìm thấy lượt làm bài."));

        if (!attempt.getStudentId().equals(command.studentId())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "FORBIDDEN_ATTEMPT", "Lượt làm bài không thuộc về bạn.");
        }
        Quiz quiz = requireQuiz(attempt.getQuizId());
        requirePersonalQuizOwner(quiz, command.studentId());
        if (!assignmentContext && quiz.getCreatorRole() == QuizCreatorRole.TEACHER) {
            throw new ApiException(HttpStatus.FORBIDDEN, "TEACHER_QUIZ_REQUIRES_ASSIGNMENT",
                    "Quiz của giảng viên chỉ được nộp từ bài tập đã giao.");
        }
        if (assignmentContext && quiz.getCreatorRole() != QuizCreatorRole.TEACHER) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "ASSIGNMENT_QUIZ_REQUIRED",
                    "Bài tập trắc nghiệm phải sử dụng Quiz của giảng viên.");
        }

        if (attempt.getStatus() != QuizAttemptStatus.IN_PROGRESS) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "ATTEMPT_ALREADY_SUBMITTED", "Bài quiz đã được nộp trước đó.");
        }

        List<QuizQuestion> questions = quizQuestionRepository.findByQuizIdOrderByQuestionOrderAsc(attempt.getQuizId());
        Map<UUID, QuizQuestionImage> images = questionImages.findByQuizId(attempt.getQuizId());
        List<UUID> questionIds = questions.stream().map(QuizQuestion::getId).toList();
        List<QuizQuestionSource> sources = quizQuestionSourceRepository.findByQuestionIdIn(questionIds);
        Map<UUID, List<QuizQuestionSource>> sourcesByQuestion = sources.stream()
                .collect(Collectors.groupingBy(QuizQuestionSource::getQuestionId));

        Instant now = Instant.now(clock);
        int correctCount = 0;
        List<QuizAnswer> answersToSave = new ArrayList<>();
        List<QuizQuestionReviewDTO> reviews = new ArrayList<>();

        Map<UUID, Integer> submittedAnswers = command.selectedAnswers() != null ? command.selectedAnswers() : Map.of();

        for (QuizQuestion q : questions) {
            Integer selectedIndex = submittedAnswers.get(q.getId());
            boolean isCorrect = q.isCorrect(selectedIndex);
            if (isCorrect) {
                correctCount++;
            }

            BigDecimal questionScore = isCorrect ? BigDecimal.ONE : BigDecimal.ZERO;
            QuizAnswer answer = QuizAnswer.of(
                    UUID.randomUUID(),
                    attempt.getId(),
                    q.getId(),
                    selectedIndex,
                    isCorrect,
                    questionScore,
                    now
            );
            answersToSave.add(answer);

            List<QuizCitationSourceDTO> citations = sourcesByQuestion.getOrDefault(q.getId(), List.of()).stream()
                    .map(s -> new QuizCitationSourceDTO(s.getDocumentId(), s.getPageNumber(), s.getExcerpt()))
                    .toList();

            reviews.add(new QuizQuestionReviewDTO(
                    q.getId(),
                    q.getQuestionOrder(),
                    q.getQuestionText(),
                    List.of(
                            new QuestionOptionDTO(0, q.getOptionA()),
                            new QuestionOptionDTO(1, q.getOptionB()),
                            new QuestionOptionDTO(2, q.getOptionC()),
                            new QuestionOptionDTO(3, q.getOptionD())
                    ),
                    selectedIndex,
                    q.getCorrectOptionIndex(),
                    isCorrect,
                    q.getExplanation(),
                    citations, imageDescriptor(images.get(q.getId()))
            ));
        }

        quizAnswerRepository.saveAll(answersToSave);

        attempt.score(correctCount, now);
        quizAttemptRepository.save(attempt);

        // Record QUIZ_COMPLETED event to increment Daily Goal actual and update Streak
        learningEventService.recordEvent(new RecordLearningEventCommand(
                command.studentId(),
                EventType.QUIZ_COMPLETED,
                "QUIZ_ATTEMPT",
                attempt.getId(),
                questions.size(),
                "quiz-attempt-" + attempt.getId()
        ));

        return new SubmitQuizAttemptResult(
                attempt.getId(),
                attempt.getQuizId(),
                attempt.getScore(),
                attempt.getCorrectAnswersCount(),
                attempt.getTotalQuestionsCount(),
                now,
                reviews
        );
    }

    /**
     * Args: scored attemptId and expectedStudentId, both required UUIDs.
     * Input: persisted attempt owned by that Student; a personal Quiz must also belong to them.
     * Output: saved score and per-question review.
     * Errors: 404 missing attempt/Quiz, 403 different attempt or personal Quiz owner,
     * 422 attempt not scored; no side effects.
     */
    @Transactional(readOnly = true)
    public SubmitQuizAttemptResult getScoredAttempt(UUID attemptId, UUID expectedStudentId) {
        QuizAttempt attempt = quizAttemptRepository.findById(attemptId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "ATTEMPT_NOT_FOUND", "Không tìm thấy lượt làm bài."));
        if (!attempt.getStudentId().equals(expectedStudentId)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "FORBIDDEN_ATTEMPT", "Lượt làm bài không thuộc sinh viên này.");
        }
        requirePersonalQuizOwner(requireQuiz(attempt.getQuizId()), expectedStudentId);
        if (attempt.getStatus() != QuizAttemptStatus.SCORED) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "ATTEMPT_NOT_SCORED", "Lượt làm bài chưa được chấm.");
        }
        List<QuizQuestion> questions = quizQuestionRepository.findByQuizIdOrderByQuestionOrderAsc(attempt.getQuizId());
        Map<UUID, QuizQuestionImage> images = questionImages.findByQuizId(attempt.getQuizId());
        Map<UUID, QuizAnswer> answers = quizAnswerRepository.findByAttemptId(attemptId).stream()
                .collect(Collectors.toMap(QuizAnswer::getQuestionId, answer -> answer));
        List<QuizQuestionSource> sources = quizQuestionSourceRepository.findByQuestionIdIn(
                questions.stream().map(QuizQuestion::getId).toList());
        Map<UUID, List<QuizQuestionSource>> sourcesByQuestion = sources.stream()
                .collect(Collectors.groupingBy(QuizQuestionSource::getQuestionId));
        List<QuizQuestionReviewDTO> reviews = questions.stream().map(question -> {
            QuizAnswer answer = answers.get(question.getId());
            Integer selected = answer == null ? null : answer.getSelectedOptionIndex();
            return new QuizQuestionReviewDTO(question.getId(), question.getQuestionOrder(),
                    question.getQuestionText(), List.of(
                    new QuestionOptionDTO(0, question.getOptionA()),
                    new QuestionOptionDTO(1, question.getOptionB()),
                    new QuestionOptionDTO(2, question.getOptionC()),
                    new QuestionOptionDTO(3, question.getOptionD())), selected,
                    question.getCorrectOptionIndex(), question.isCorrect(selected), question.getExplanation(),
                    sourcesByQuestion.getOrDefault(question.getId(), List.of()).stream()
                            .map(source -> new QuizCitationSourceDTO(source.getDocumentId(), source.getPageNumber(), source.getExcerpt()))
                            .toList(), imageDescriptor(images.get(question.getId())));
        }).toList();
        return new SubmitQuizAttemptResult(attempt.getId(), attempt.getQuizId(), attempt.getScore(),
                attempt.getCorrectAnswersCount(), attempt.getTotalQuestionsCount(), attempt.getSubmittedAt(), reviews);
    }

    /** Args: optional trusted metadata. Output: safe Java descriptor or null. Errors: none; no storage access. */
    private static QuizQuestionImageDTO imageDescriptor(QuizQuestionImage image) {
        return image == null ? null : new QuizQuestionImageDTO(
                image.id(), "/api/v1/quiz-images/" + image.id(), image.altText());
    }

    /** Args: required Quiz UUID. Output: persisted Quiz. Errors: 404 when missing; no side effects. */
    private Quiz requireQuiz(UUID quizId) {
        return quizRepository.findById(quizId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "QUIZ_NOT_FOUND", "Không tìm thấy bài Quiz."));
    }

    /**
     * Args: persisted Quiz and authenticated/expected Student UUID, both required.
     * Input: class filing is organizational metadata, not permission to share a Student Quiz.
     * Output: void; Teacher Quiz authorization remains with the assignment caller.
     * Errors: 403 FORBIDDEN_QUIZ for another Student's personal Quiz; no side effects.
     */
    private static void requirePersonalQuizOwner(Quiz quiz, UUID studentId) {
        if (quiz.getCreatorRole() == QuizCreatorRole.STUDENT && !quiz.getCreatedBy().equals(studentId)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "FORBIDDEN_QUIZ", "Quiz cá nhân không thuộc về bạn.");
        }
    }
}
