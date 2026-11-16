package com.studyflow.review.domain;

import java.util.Map;
import java.util.UUID;

/** Image metadata port for Java-authorized Quiz attempts. */
public interface QuizQuestionImageRepository {
    /** Args: authorized Quiz UUID. Output: question-ID map, empty for text-only Quizzes. Errors: database failure; no side effects. */
    Map<UUID, QuizQuestionImage> findByQuizId(UUID quizId);
}
