package com.studyflow.review.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.studyflow.enrollment.domain.CourseEnrollment;
import com.studyflow.enrollment.domain.EnrollmentStatus;
import com.studyflow.courseoffering.domain.CourseOffering;
import com.studyflow.review.domain.Quiz;
import com.studyflow.review.domain.QuizAttempt;
import com.studyflow.review.domain.QuizAttemptStatus;
import java.math.BigDecimal;
import com.studyflow.review.domain.QuizCreatorRole;
import com.studyflow.review.domain.QuizGenerationType;
import com.studyflow.review.domain.QuizRepository;
import com.studyflow.review.domain.QuizStatus;
import java.time.Instant;
import java.util.UUID;
import org.hibernate.cfg.Configuration;
import org.junit.jupiter.api.Test;
import org.springframework.data.jpa.repository.support.JpaRepositoryFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/** Real JPQL/PostgreSQL check with synthetic entities only; no application config or shared DB is loaded. */
@Testcontainers(disabledWithoutDocker = true)
class QuizReviewBatchRepositoryTest {
    @Container static final PostgreSQLContainer<?> DATABASE = new PostgreSQLContainer<>("postgres:16-alpine");

    /** No args; validates batch scope excludes another owner, pending/revoked enrollment and teacher quizzes without a scored attempt. */
    @Test
    void filtersCurrentEnrollmentOwnerAndQuizLifecycleInOneQuery() {
        new JdbcTemplate(new DriverManagerDataSource(DATABASE.getJdbcUrl(), DATABASE.getUsername(), DATABASE.getPassword()))
                .execute("CREATE SCHEMA app");
        var configuration = new Configuration()
                .addAnnotatedClass(QuizAttempt.class).addAnnotatedClass(Quiz.class).addAnnotatedClass(CourseEnrollment.class).addAnnotatedClass(CourseOffering.class)
                .setProperty("hibernate.connection.url", DATABASE.getJdbcUrl())
                .setProperty("hibernate.connection.username", DATABASE.getUsername())
                .setProperty("hibernate.connection.password", DATABASE.getPassword())
                .setProperty("hibernate.hbm2ddl.auto", "create-drop");
        try (var factory = configuration.buildSessionFactory(); var session = factory.openSession()) {
            session.beginTransaction();
            UUID student = UUID.randomUUID(), approvedClass = UUID.randomUUID(), pendingClass = UUID.randomUUID();
            session.persist(new CourseOffering(approvedClass, UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(),
                    "APPROVED", "Synthetic class", null, null));
            session.persist(new CourseOffering(pendingClass, UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(),
                    "PENDING", "Synthetic class", null, null));
            var approved = new CourseEnrollment(UUID.randomUUID(), approvedClass, student);
            approved.approve(UUID.randomUUID());
            session.persist(approved);
            session.persist(new CourseEnrollment(UUID.randomUUID(), pendingClass, student));
            var allowed = quiz(student, approvedClass, QuizCreatorRole.STUDENT, QuizStatus.READY);
            session.persist(allowed);
            var assigned = quiz(UUID.randomUUID(), approvedClass, QuizCreatorRole.TEACHER, QuizStatus.PUBLISHED);
            session.persist(assigned);
            var now = Instant.parse("2030-01-02T00:00:00Z");
            session.persist(QuizAttempt.start(UUID.randomUUID(), assigned.getId(), student, 4, now));
            session.persist(new QuizAttempt(UUID.randomUUID(), assigned.getId(), UUID.randomUUID(),
                    QuizAttemptStatus.SCORED, BigDecimal.TEN, 1, 4, now, now, now, now));
            session.persist(quiz(UUID.randomUUID(), approvedClass, QuizCreatorRole.STUDENT, QuizStatus.READY));
            session.persist(quiz(student, approvedClass, QuizCreatorRole.TEACHER, QuizStatus.READY));
            session.persist(quiz(student, approvedClass, QuizCreatorRole.STUDENT, QuizStatus.REVIEW_REQUIRED));
            session.persist(quiz(student, pendingClass, QuizCreatorRole.STUDENT, QuizStatus.READY));
            session.persist(quiz(student, UUID.randomUUID(), QuizCreatorRole.STUDENT, QuizStatus.READY));
            session.persist(quiz(student, null, QuizCreatorRole.STUDENT, QuizStatus.READY));
            session.flush();
            session.clear();
            var repository = new JpaRepositoryFactory(session).getRepository(QuizRepository.class);
            assertThat(repository.findEnrolledPracticeQuizzes(student)).extracting(Quiz::getId).containsExactly(allowed.getId());
            assertThat(repository.findEnrolledPracticeQuizzes(UUID.randomUUID())).isEmpty();
            session.persist(new QuizAttempt(UUID.randomUUID(), assigned.getId(), student,
                    QuizAttemptStatus.SCORED, new BigDecimal("75.00"), 3, 4, now, now, now, now));
            session.flush();
            session.clear();
            assertThat(repository.findEnrolledPracticeQuizzes(student)).extracting(Quiz::getId)
                    .containsExactlyInAnyOrder(allowed.getId(), assigned.getId());
            session.createNativeMutationQuery("UPDATE app.course_offerings SET deleted_at = now() WHERE id = :id")
                    .setParameter("id", approvedClass).executeUpdate();
            session.clear();
            assertThat(repository.findEnrolledPracticeQuizzes(student)).isEmpty();
            session.createNativeMutationQuery("UPDATE app.course_offerings SET deleted_at = null WHERE id = :id")
                    .setParameter("id", approvedClass).executeUpdate();
            session.createMutationQuery("UPDATE CourseEnrollment e SET e.status = :status WHERE e.id = :id")
                    .setParameter("status", EnrollmentStatus.REMOVED).setParameter("id", approved.getId()).executeUpdate();
            session.clear();
            assertThat(repository.findEnrolledPracticeQuizzes(student)).isEmpty();
            session.getTransaction().rollback();
        }
    }

    /** Args: synthetic owner, nullable offering, role and status. Returns: unsaved fixture with 4 questions; no side effects. */
    private static Quiz quiz(UUID owner, UUID offering, QuizCreatorRole role, QuizStatus status) {
        Instant now = Instant.parse("2030-01-01T00:00:00Z");
        return new Quiz(UUID.randomUUID(), owner, role, offering, "Synthetic quiz", null, null,
                QuizGenerationType.PERSONAL_STUDENT, status, 4, null, now, now);
    }
}
