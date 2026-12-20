package com.studyflow.review.domain;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface QuizRepository extends JpaRepository<Quiz, UUID> {
    /** Args: required authenticated studentId. Input: current APPROVED enrollment checked in this query.
     * Output: own practice quizzes and scored teacher quizzes across enrolled offerings, newest first.
     * Errors: database failures propagate; no writes, cache or per-offering queries. */
    @Query("""
            SELECT q FROM Quiz q
            WHERE (
                (q.createdBy = :studentId
                 AND q.creatorRole = com.studyflow.review.domain.QuizCreatorRole.STUDENT
                 AND q.status = com.studyflow.review.domain.QuizStatus.READY)
                OR (q.creatorRole = com.studyflow.review.domain.QuizCreatorRole.TEACHER
                    AND q.status = com.studyflow.review.domain.QuizStatus.PUBLISHED
                    AND EXISTS (SELECT a.id FROM QuizAttempt a
                        WHERE a.quizId = q.id AND a.studentId = :studentId
                          AND a.status = com.studyflow.review.domain.QuizAttemptStatus.SCORED))
              )
              AND EXISTS (SELECT e.id FROM CourseEnrollment e, CourseOffering o
                  WHERE o.id = e.courseOfferingId AND e.courseOfferingId = q.courseOfferingId AND e.studentId = :studentId
                    AND e.status = com.studyflow.enrollment.domain.EnrollmentStatus.APPROVED)
            ORDER BY q.createdAt DESC
            """)
    List<Quiz> findEnrolledPracticeQuizzes(@Param("studentId") UUID studentId);

    /** Args: approved offering, authenticated owner, STUDENT role and READY status.
     * Input: Java-authorized review scope. Output: own practice quizzes newest first.
     * Errors: database access failures propagate; no state is changed. */
    List<Quiz> findByCourseOfferingIdAndCreatedByAndCreatorRoleAndStatusOrderByCreatedAtDesc(
            UUID courseOfferingId, UUID createdBy, QuizCreatorRole creatorRole, QuizStatus status);
    List<Quiz> findByCreatedByOrderByCreatedAtDesc(UUID createdBy);
    List<Quiz> findByCreatedByAndCourseOfferingIdIsNullOrderByCreatedAtDesc(UUID createdBy);
    List<Quiz> findByCourseOfferingIdAndStatusInOrderByCreatedAtDesc(UUID courseOfferingId, Collection<QuizStatus> statuses);
    int countByCourseOfferingIdAndStatusIn(UUID courseOfferingId, Collection<QuizStatus> statuses);
    Optional<Quiz> findByIdAndCreatedBy(UUID id, UUID createdBy);
}
