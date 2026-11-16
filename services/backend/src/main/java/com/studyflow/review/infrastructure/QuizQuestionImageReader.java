package com.studyflow.review.infrastructure;

import com.studyflow.review.domain.QuizQuestionImage;
import com.studyflow.review.domain.QuizQuestionImageRepository;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/** Reads image descriptors for an already authorized practice Quiz; private bytes have a separate access gate. */
@Repository
public class QuizQuestionImageReader implements QuizQuestionImageRepository {
    private final JdbcTemplate jdbc;

    /** Args: required app-schema JDBC. Output: reader. Errors: null dependency. */
    public QuizQuestionImageReader(JdbcTemplate jdbc) {
        this.jdbc = Objects.requireNonNull(jdbc, "jdbc");
    }

    /**
     * Args: required Quiz UUID already authorized by the caller.
     * Input: shared question IDs in the AI draft and scoring projection.
     * Output: immutable question-ID map of safe descriptors, empty for text-only/legacy Quizzes.
     * Errors: null ID or database failure; no storage access or side effects.
     */
    @Override
    public Map<UUID, QuizQuestionImage> findByQuizId(UUID quizId) {
        Objects.requireNonNull(quizId, "quizId");
        return jdbc.query("""
                SELECT image.question_id, image.id, image.alt_text
                FROM app.ai_quiz_question_images image
                JOIN app.ai_quiz_questions question ON question.id = image.question_id
                WHERE question.quiz_id = ?
                """, rows -> {
            Map<UUID, QuizQuestionImage> images = new LinkedHashMap<>();
            while (rows.next()) {
                UUID imageId = rows.getObject("id", UUID.class);
                images.put(rows.getObject("question_id", UUID.class), new QuizQuestionImage(
                        imageId, rows.getString("alt_text")));
            }
            return Map.copyOf(images);
        }, quizId);
    }
}
