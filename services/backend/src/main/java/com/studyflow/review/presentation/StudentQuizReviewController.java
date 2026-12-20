package com.studyflow.review.presentation;

import com.studyflow.common.exception.ApiException;
import com.studyflow.review.application.QuizAttemptService;
import com.studyflow.review.application.QuizAttemptHistoryItemDTO;
import com.studyflow.review.application.QuizReviewService;
import com.studyflow.review.application.QuizSummaryDTO;
import com.studyflow.review.application.StartQuizAttemptResult;
import com.studyflow.review.application.SubmitQuizAttemptCommand;
import com.studyflow.review.application.SubmitQuizAttemptResult;
import com.studyflow.review.application.WrongAnswerReviewItemDTO;
import com.studyflow.review.dto.CourseOfferingReviewOverviewResponse;
import com.studyflow.review.dto.CourseOfferingReviewSummaryDTO;
import com.studyflow.review.dto.SubmitQuizAttemptRequest;
import jakarta.validation.Valid;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * REST controller for Student Quiz review, attempt scoring, and citation aggregate.
 */
@RestController
@RequestMapping("/api/v1/review")
@PreAuthorize("hasRole('STUDENT')")
public class StudentQuizReviewController {

    private final QuizReviewService quizReviewService;
    private final QuizAttemptService quizAttemptService;

    public StudentQuizReviewController(QuizReviewService quizReviewService, QuizAttemptService quizAttemptService) {
        this.quizReviewService = quizReviewService;
        this.quizAttemptService = quizAttemptService;
    }

    private static UUID userId(Jwt jwt) {
        if (jwt == null || jwt.getSubject() == null) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "INVALID_SESSION", "Phiên đăng nhập không hợp lệ");
        }
        try {
            return UUID.fromString(jwt.getSubject());
        } catch (IllegalArgumentException exception) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "INVALID_SESSION", "Phiên đăng nhập không hợp lệ");
        }
    }

    /**
     * Starts a new attempt for a READY or PUBLISHED quiz. Questions are returned without answer keys.
     */
    @PostMapping("/quizzes/{id}/attempts")
    public ResponseEntity<StartQuizAttemptResult> startAttempt(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable("id") UUID quizId
    ) {
        UUID studentId = userId(jwt);
        StartQuizAttemptResult result = quizAttemptService.startAttempt(quizId, studentId);
        return ResponseEntity.status(HttpStatus.CREATED).body(result);
    }

    /**
     * Submits student answers, calculates score, records QUIZ_COMPLETED event, and returns answers with citations.
     */
    @PostMapping("/attempts/{id}/submit")
    public ResponseEntity<SubmitQuizAttemptResult> submitAttempt(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable("id") UUID attemptId,
            @Valid @RequestBody SubmitQuizAttemptRequest request
    ) {
        UUID studentId = userId(jwt);
        SubmitQuizAttemptCommand command = new SubmitQuizAttemptCommand(
                attemptId,
                studentId,
                request.answers() != null ? request.answers() : Map.of()
        );
        SubmitQuizAttemptResult result = quizAttemptService.submitAttempt(command);
        return ResponseEntity.ok(result);
    }

    /**
     * Returns Course Offering review overview: available quizzes and wrong-answer review items with citations.
     */
    @GetMapping("/course-offerings/{id}")
    public ResponseEntity<CourseOfferingReviewOverviewResponse> getCourseOfferingReview(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable("id") UUID courseOfferingId
    ) {
        UUID studentId = userId(jwt);
        List<QuizSummaryDTO> quizzes = quizReviewService.getCourseQuizzes(courseOfferingId, studentId);
        List<WrongAnswerReviewItemDTO> reviewItems = quizReviewService.getWrongAnswerReviewItems(courseOfferingId, studentId);
        return ResponseEntity.ok(new CourseOfferingReviewOverviewResponse(courseOfferingId, quizzes, reviewItems));
    }

    /**
     * Returns list of Student's personal quizzes (courseOfferingId == null).
     */
    @GetMapping("/personal-quizzes")
    public ResponseEntity<List<QuizSummaryDTO>> getPersonalQuizzes(
            @AuthenticationPrincipal Jwt jwt
    ) {
        UUID studentId = userId(jwt);
        List<QuizSummaryDTO> quizzes = quizReviewService.getPersonalQuizzes(studentId);
        return ResponseEntity.ok(quizzes);
    }

    /**
     * Returns enrolled Course Offerings review summary for review dashboard.
     */
    @GetMapping("/course-offerings")
    public ResponseEntity<List<CourseOfferingReviewSummaryDTO>> getCourseOfferingsReview(
            @AuthenticationPrincipal Jwt jwt
    ) {
        UUID studentId = userId(jwt);
        List<CourseOfferingReviewSummaryDTO> summaries = quizReviewService.getEnrolledCourseOfferingsReview(studentId);
        return ResponseEntity.ok(summaries);
    }

    /**
     * Args: Student JWT; optional courseOfferingId (omitted = personal Quizzes).
     * Output: 200 scored attempts newest first ({attemptId, quizId, quizTitle, teacherQuiz, attemptNumber,
     * score 0-100, correctAnswersCount, totalQuestionsCount, submittedAt}).
     * Errors: 403 FORBIDDEN_OFFERING when the enrollment is not APPROVED.
     */
    @GetMapping("/attempts")
    public ResponseEntity<List<QuizAttemptHistoryItemDTO>> getAttemptHistory(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam(name = "courseOfferingId", required = false) UUID courseOfferingId
    ) {
        return ResponseEntity.ok(quizReviewService.getAttemptHistory(courseOfferingId, userId(jwt)));
    }

    /**
     * Args: Student JWT and attempt UUID. Output: 200 the stored scored result with per-question answers,
     * explanations and citations (same shape as submit). Errors: 404 ATTEMPT_NOT_FOUND, 403 FORBIDDEN_ATTEMPT
     * or FORBIDDEN_QUIZ, 422 ATTEMPT_NOT_SCORED. Read-only.
     */
    @GetMapping("/attempts/{id}")
    public ResponseEntity<SubmitQuizAttemptResult> getScoredAttempt(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable("id") UUID attemptId
    ) {
        return ResponseEntity.ok(quizAttemptService.getScoredAttempt(attemptId, userId(jwt)));
    }
}
