package com.studyflow.assignment.domain;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface CourseAssignmentRepository extends JpaRepository<CourseAssignment, UUID> {
    List<CourseAssignment> findByCourseOfferingIdOrderByCreatedAtDesc(UUID courseOfferingId);
    List<CourseAssignment> findByCourseOfferingIdInAndStatusOrderByDueAtAsc(
            Collection<UUID> courseOfferingIds, AssignmentStatus status);
    /** Args: status and current instant. Output: pending reminders of visible classes; errors: DB failure. */
    @Query("select a from CourseAssignment a, CourseOffering o where o.id=a.courseOfferingId and a.status=:status and a.reminderAt<=:now and a.reminderSentAt is null")
    List<CourseAssignment> findByStatusAndReminderAtLessThanEqualAndReminderSentAtIsNull(
            @Param("status") AssignmentStatus status,@Param("now") Instant now);
    /** Args: published status and current instant. Input: unprocessed expired rows. Output: matching assignments; errors: persistence failure. */
    @Query("select a from CourseAssignment a, CourseOffering o where o.id=a.courseOfferingId and a.status=:status and a.dueAt<=:now and a.expiryNotifiedAt is null")
    List<CourseAssignment> findByStatusAndDueAtLessThanEqualAndExpiryNotifiedAtIsNull(
            @Param("status") AssignmentStatus status,@Param("now") Instant now);
}
