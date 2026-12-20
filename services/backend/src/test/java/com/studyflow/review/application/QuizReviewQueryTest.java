package com.studyflow.review.application;

import com.studyflow.courseoffering.domain.CourseOffering;
import com.studyflow.enrollment.domain.CourseEnrollment;
import com.studyflow.review.domain.Quiz;
import com.studyflow.review.domain.QuizAttempt;
import com.studyflow.review.domain.QuizRepository;
import java.util.UUID;
import org.hibernate.cfg.Configuration;
import org.junit.jupiter.api.Test;
import org.springframework.data.jpa.repository.Query;

/** Check the actual JPQL and parameter binding even when Docker is unavailable. */
class QuizReviewQueryTest {
    @Test
    void validatesReviewQueryAgainstMappedEntities() throws ReflectiveOperationException {
        String jpql = QuizRepository.class.getMethod("findEnrolledPracticeQuizzes", UUID.class)
                .getAnnotation(Query.class).value();
        var config = new Configuration()
                .addAnnotatedClass(Quiz.class).addAnnotatedClass(QuizAttempt.class)
                .addAnnotatedClass(CourseOffering.class).addAnnotatedClass(CourseEnrollment.class)
                .setProperty("hibernate.boot.allow_jdbc_metadata_access", "false")
                .setProperty("hibernate.dialect", "org.hibernate.dialect.PostgreSQLDialect");
        try (var factory = config.buildSessionFactory(); var session = factory.openSession()) {
            session.createQuery(jpql, Quiz.class).setParameter("studentId", UUID.randomUUID());
        }
    }
}
