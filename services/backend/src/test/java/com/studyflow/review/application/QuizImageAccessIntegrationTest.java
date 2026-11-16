package com.studyflow.review.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;

import com.studyflow.common.exception.ResourceNotFoundException;
import com.studyflow.integration.storage.AssignmentAttachmentStorage;
import java.io.ByteArrayInputStream;
import java.util.UUID;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/** Executes the access SQL in an isolated container with synthetic metadata and fake Storage; no Spring/env loading. */
@Testcontainers(disabledWithoutDocker = true)
class QuizImageAccessIntegrationTest {
    @Container private static final PostgreSQLContainer<?> DATABASE = new PostgreSQLContainer<>("postgres:16-alpine");
    private static JdbcTemplate jdbc;

    /** Args: none. Input: disposable test container. Output: minimal query tables; no application database is accessed. */
    @BeforeAll
    static void schema() {
        jdbc = new JdbcTemplate(new DriverManagerDataSource(DATABASE.getJdbcUrl(), DATABASE.getUsername(), DATABASE.getPassword()));
        jdbc.execute("CREATE SCHEMA app");
        jdbc.execute("CREATE TABLE app.course_offerings(id uuid PRIMARY KEY,status text)");
        jdbc.execute("CREATE TABLE app.ai_quiz_drafts(id uuid PRIMARY KEY,owner_id uuid,course_offering_id uuid,mode text,status text)");
        jdbc.execute("CREATE TABLE app.ai_quiz_questions(id uuid PRIMARY KEY,quiz_id uuid)");
        jdbc.execute("CREATE TABLE app.ai_quiz_question_images(id uuid PRIMARY KEY,question_id uuid,object_key text,alt_text text)");
        jdbc.execute("CREATE TABLE app.course_enrollments(id uuid PRIMARY KEY,course_offering_id uuid,student_id uuid,status text)");
    }

    @Test
    void lockedClassBlocksStudentBytesButKeepsOwnersPrivateAccess() {
        UUID owner = UUID.randomUUID(), student = UUID.randomUUID(), offering = UUID.randomUUID();
        UUID quiz = UUID.randomUUID(), question = UUID.randomUUID(), image = UUID.randomUUID();
        jdbc.update("INSERT INTO app.course_offerings VALUES (?,'ACTIVE')", offering);
        jdbc.update("INSERT INTO app.ai_quiz_drafts VALUES (?,?,?,'COURSE_TEACHER','PUBLISHED')", quiz, owner, offering);
        jdbc.update("INSERT INTO app.ai_quiz_questions VALUES (?,?)", question, quiz);
        jdbc.update("INSERT INTO app.ai_quiz_question_images VALUES (?,?,'synthetic.png','Sơ đồ test')", image, question);
        jdbc.update("INSERT INTO app.course_enrollments VALUES (?,?,?,'APPROVED')", UUID.randomUUID(), offering, student);
        AssignmentAttachmentStorage storage = mock(AssignmentAttachmentStorage.class);
        @SuppressWarnings("unchecked") ObjectProvider<AssignmentAttachmentStorage> provider = mock(ObjectProvider.class);
        when(provider.getIfAvailable()).thenReturn(storage);
        when(storage.get("synthetic.png")).thenAnswer(call -> new ByteArrayInputStream(new byte[]{1, 2, 3}));
        QuizImageAccessService service = new QuizImageAccessService(jdbc, provider);

        assertThat(service.get(student, image).altText()).isEqualTo("Sơ đồ test");
        clearInvocations(storage);
        jdbc.update("UPDATE app.course_offerings SET status='LOCKED' WHERE id=?", offering);
        assertThatThrownBy(() -> service.get(student, image)).isInstanceOf(ResourceNotFoundException.class);
        verifyNoInteractions(storage);
        assertThat(service.get(owner, image).altText()).isEqualTo("Sơ đồ test");
        assertThatThrownBy(() -> service.get(UUID.randomUUID(), image)).isInstanceOf(ResourceNotFoundException.class);
        jdbc.update("UPDATE app.course_offerings SET status='ARCHIVED' WHERE id=?", offering);
        assertThat(service.get(student, image).altText()).isEqualTo("Sơ đồ test");
    }
}
