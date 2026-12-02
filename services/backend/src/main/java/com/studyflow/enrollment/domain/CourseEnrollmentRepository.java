package com.studyflow.enrollment.domain;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface CourseEnrollmentRepository extends JpaRepository<CourseEnrollment, UUID> {

    /** Args: class/Student UUIDs. Output: optional enrollment only for a visible class; errors: persistence failure. */
    @Query("select e from CourseEnrollment e, CourseOffering o where o.id=e.courseOfferingId and e.courseOfferingId=:courseOfferingId and e.studentId=:studentId")
    Optional<CourseEnrollment> findByCourseOfferingIdAndStudentId(@Param("courseOfferingId") UUID courseOfferingId,@Param("studentId") UUID studentId);

    List<CourseEnrollment> findByCourseOfferingIdAndStatus(UUID courseOfferingId, EnrollmentStatus status);

    List<CourseEnrollment> findByCourseOfferingId(UUID courseOfferingId);

    /** Args: Student UUID and status. Output: visible-class enrollments; excludes deleted class history. Errors: DB failure. */
    @Query("select e from CourseEnrollment e, CourseOffering o where o.id=e.courseOfferingId and e.studentId=:studentId and e.status=:status")
    List<CourseEnrollment> findByStudentIdAndStatus(@Param("studentId") UUID studentId,@Param("status") EnrollmentStatus status);

    List<CourseEnrollment> findByStudentIdAndCourseOfferingIdIn(UUID studentId, Collection<UUID> courseOfferingIds);

    List<CourseEnrollment> findByStudentIdAndStatusAndCourseOfferingIdIn(
            UUID studentId, EnrollmentStatus status, Collection<UUID> courseOfferingIds);

    /** Args: Student UUID. Output: enrollments in visible classes only; errors: persistence failure. */
    @Query("select e from CourseEnrollment e, CourseOffering o where o.id=e.courseOfferingId and e.studentId=:studentId")
    List<CourseEnrollment> findByStudentId(@Param("studentId") UUID studentId);

    long countByCourseOfferingIdAndStatus(UUID courseOfferingId, EnrollmentStatus status);
}
