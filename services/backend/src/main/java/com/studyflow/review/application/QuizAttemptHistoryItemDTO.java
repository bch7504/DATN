package com.studyflow.review.application;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/**
 * One scored Quiz attempt in a Student's history (never an in-progress attempt).
 *
 * @param attemptId           attempt UUID, usable with GET /api/v1/review/attempts/{attemptId}
 * @param quizId              Quiz UUID
 * @param quizTitle           Quiz title at read time
 * @param teacherQuiz         true for a Teacher Quiz taken through an assignment, false for own practice
 * @param attemptNumber       1-based chronological number among this Student's scored attempts of the Quiz
 * @param score               Java score on the 0–100 scale
 * @param correctAnswersCount correct answers
 * @param totalQuestionsCount questions in the attempt
 * @param submittedAt         submission time
 */
public record QuizAttemptHistoryItemDTO(
        UUID attemptId,
        UUID quizId,
        String quizTitle,
        boolean teacherQuiz,
        int attemptNumber,
        BigDecimal score,
        int correctAnswersCount,
        int totalQuestionsCount,
        Instant submittedAt
) {}
