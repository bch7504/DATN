package com.studyflow.review.infrastructure;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import com.studyflow.review.domain.QuizQuestionImage;
import java.sql.ResultSet;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.ResultSetExtractor;

/** Synthetic JDBC mapping tests; no external database/storage, fixtures contain no user data. */
class QuizQuestionImageReaderTest {
    @Test
    void readsOnlyOpaqueImageMetadataForRequestedQuiz() throws Exception {
        UUID quizId = UUID.randomUUID(), questionId = UUID.randomUUID(), imageId = UUID.randomUUID();
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        ResultSet rows = mock(ResultSet.class);
        when(rows.next()).thenReturn(true, false);
        when(rows.getObject("question_id", UUID.class)).thenReturn(questionId);
        when(rows.getObject("id", UUID.class)).thenReturn(imageId);
        when(rows.getString("alt_text")).thenReturn("Sơ đồ");
        when(jdbc.query(anyString(), any(ResultSetExtractor.class), eq(quizId))).thenAnswer(call ->
                call.<ResultSetExtractor<Map<UUID, QuizQuestionImage>>>getArgument(1).extractData(rows));

        Map<UUID, QuizQuestionImage> result = new QuizQuestionImageReader(jdbc).findByQuizId(quizId);

        assertThat(result).containsOnlyKeys(questionId);
        assertThat(result.get(questionId)).isEqualTo(new QuizQuestionImage(imageId, "Sơ đồ"));
        verify(jdbc).query(contains("WHERE question.quiz_id = ?"), any(ResultSetExtractor.class), eq(quizId));
        assertThatThrownBy(() -> result.clear()).isInstanceOf(UnsupportedOperationException.class);
    }

    @Test
    void textOnlyQuizHasEmptyMetadata() throws Exception {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        ResultSet rows = mock(ResultSet.class);
        when(jdbc.query(anyString(), any(ResultSetExtractor.class), any(UUID.class))).thenAnswer(call ->
                call.<ResultSetExtractor<Map<UUID, QuizQuestionImage>>>getArgument(1).extractData(rows));
        assertThat(new QuizQuestionImageReader(jdbc).findByQuizId(UUID.randomUUID())).isEmpty();
    }

    @Test
    void rejectsMissingQuizBeforeQuerying() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        assertThatThrownBy(() -> new QuizQuestionImageReader(jdbc).findByQuizId(null))
                .isInstanceOf(NullPointerException.class);
        verifyNoInteractions(jdbc);
    }
}
