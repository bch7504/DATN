package com.studyflow.courseoffering.application;

import com.studyflow.courseoffering.domain.CourseOfferingStatus;
import com.studyflow.courseoffering.dto.StudentCourseOfferingResponse;
import com.studyflow.enrollment.domain.EnrollmentStatus;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Java read projection for the Student class list; one app-schema query, no cache or writes. */
@Service
public class StudentCourseOfferingReadService {
    private final JdbcTemplate jdbc;

    /** Args: required app-schema JDBC dependency. Output: initialized reader; errors: none. */
    public StudentCourseOfferingReadService(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    /** Args: required authenticated Student UUID and optional class status (null means all visible states).
     * Input: app enrollment, class and display metadata; authorization stays inside the SQL predicate.
     * Output: current APPROVED classes only, with the existing public response fields; no side effects.
     * Errors: null studentId is invalid; persistence failures propagate to the existing API handler. */
    @Transactional(readOnly = true)
    public List<StudentCourseOfferingResponse> list(UUID studentId, CourseOfferingStatus status) {
        Objects.requireNonNull(studentId, "studentId is required");
        String sql = """
                SELECT o.id, o.subject_id, s.code AS subject_code, s.name AS subject_name, s.credits,
                       o.semester_id, sem.name AS semester_name, o.teacher_id,
                       t.full_name AS teacher_name, t.email AS teacher_email, o.code, o.name, o.status
                FROM app.course_offerings o
                JOIN app.course_enrollments e ON e.course_offering_id = o.id
                LEFT JOIN app.subjects s ON s.id = o.subject_id
                LEFT JOIN app.semesters sem ON sem.id = o.semester_id
                LEFT JOIN app.users t ON t.id = o.teacher_id
                WHERE e.student_id = ? AND e.status = 'APPROVED' AND o.deleted_at IS NULL
                """;
        List<Object> parameters = new java.util.ArrayList<>();
        parameters.add(studentId);
        if (status != null) { sql += " AND o.status = ?"; parameters.add(status.name()); }
        return jdbc.query(sql + " ORDER BY o.created_at DESC, o.id", (row, index) ->
                new StudentCourseOfferingResponse(row.getObject("id", UUID.class), row.getObject("subject_id", UUID.class),
                        row.getString("subject_code"), row.getString("subject_name"), row.getInt("credits"),
                        row.getObject("semester_id", UUID.class), row.getString("semester_name"),
                        row.getObject("teacher_id", UUID.class), row.getString("teacher_name"), row.getString("teacher_email"),
                        row.getString("code"), row.getString("name"), CourseOfferingStatus.valueOf(row.getString("status")),
                        EnrollmentStatus.APPROVED), parameters.toArray());
    }
}
