package com.studyflow.courseoffering.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatNullPointerException;

import com.studyflow.courseoffering.domain.CourseOfferingStatus;
import com.studyflow.enrollment.domain.EnrollmentStatus;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/** Executes the actual projection SQL in disposable PostgreSQL with synthetic class metadata only. */
@Testcontainers(disabledWithoutDocker = true)
class StudentCourseOfferingReadServiceTest {
    @Container static final PostgreSQLContainer<?> DATABASE = new PostgreSQLContainer<>("postgres:16-alpine");

    /** No args; verifies field mapping, status filter and isolation for pending/removed/deleted/other-owner classes. */
    @Test
    void listsOnlyCurrentApprovedVisibleClassesWithDisplayMetadata() {
        var jdbc = new JdbcTemplate(new DriverManagerDataSource(DATABASE.getJdbcUrl(), DATABASE.getUsername(), DATABASE.getPassword()));
        jdbc.execute("CREATE SCHEMA app");
        jdbc.execute("CREATE TABLE app.users(id uuid PRIMARY KEY, full_name text, email text)");
        jdbc.execute("CREATE TABLE app.subjects(id uuid PRIMARY KEY, code text, name text, credits integer)");
        jdbc.execute("CREATE TABLE app.semesters(id uuid PRIMARY KEY, name text)");
        jdbc.execute("CREATE TABLE app.course_offerings(id uuid PRIMARY KEY, subject_id uuid, semester_id uuid, teacher_id uuid, code text, name text, status text, deleted_at timestamptz, created_at timestamptz DEFAULT now())");
        jdbc.execute("CREATE TABLE app.course_enrollments(id uuid PRIMARY KEY, course_offering_id uuid, student_id uuid, status text)");
        UUID student = UUID.randomUUID(), teacher = UUID.randomUUID(), subject = UUID.randomUUID(), semester = UUID.randomUUID();
        jdbc.update("INSERT INTO app.users VALUES (?, 'Synthetic Teacher', 'synthetic@ptit.edu.vn')", teacher);
        jdbc.update("INSERT INTO app.subjects VALUES (?, 'SYN', 'Synthetic subject', 3)", subject);
        jdbc.update("INSERT INTO app.semesters VALUES (?, 'Synthetic semester')", semester);
        UUID active = insertClass(jdbc, student, teacher, subject, semester, "ACTIVE", "APPROVED", false);
        UUID archived = insertClass(jdbc, student, teacher, subject, semester, "ARCHIVED", "APPROVED", false);
        insertClass(jdbc, student, teacher, subject, semester, "ACTIVE", "PENDING", false);
        insertClass(jdbc, student, teacher, subject, semester, "ACTIVE", "REMOVED", false);
        insertClass(jdbc, student, teacher, subject, semester, "ACTIVE", "APPROVED", true);
        insertClass(jdbc, UUID.randomUUID(), teacher, subject, semester, "ACTIVE", "APPROVED", false);
        var reader = new StudentCourseOfferingReadService(jdbc);
        var all = reader.list(student, null);
        assertThat(all).extracting(item -> item.id()).containsExactlyInAnyOrder(active, archived);
        assertThat(all).allSatisfy(item -> {
            assertThat(item.enrollmentStatus()).isEqualTo(EnrollmentStatus.APPROVED);
            assertThat(item.subjectCode()).isEqualTo("SYN");
            assertThat(item.credits()).isEqualTo(3);
            assertThat(item.semesterName()).isEqualTo("Synthetic semester");
            assertThat(item.teacherName()).isEqualTo("Synthetic Teacher");
            assertThat(item.teacherEmail()).isEqualTo("synthetic@ptit.edu.vn");
        });
        assertThat(reader.list(student, CourseOfferingStatus.ACTIVE)).extracting(item -> item.id()).containsExactly(active);
        assertThat(reader.list(UUID.randomUUID(), null)).isEmpty();
        assertThatNullPointerException().isThrownBy(() -> reader.list(null, null));
    }

    /** Args: test JDBC, synthetic metadata and lifecycle flags. Returns: inserted class ID; writes only fixture DB. */
    private static UUID insertClass(JdbcTemplate jdbc, UUID student, UUID teacher, UUID subject, UUID semester,
                                    String status, String enrollment, boolean deleted) {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO app.course_offerings(id,subject_id,semester_id,teacher_id,code,name,status,deleted_at) VALUES (?,?,?,?,'SYN','Synthetic class',?,CASE WHEN ? THEN now() ELSE NULL END)",
                id, subject, semester, teacher, status, deleted);
        jdbc.update("INSERT INTO app.course_enrollments VALUES (?,?,?,?)", UUID.randomUUID(), id, student, enrollment);
        return id;
    }
}
