package com.studyflow.courseoffering.presentation;

import com.studyflow.academic.domain.Semester;
import com.studyflow.academic.domain.SemesterRepository;
import com.studyflow.academic.domain.Subject;
import com.studyflow.academic.domain.SubjectRepository;
import com.studyflow.auth.application.port.UserAccountStore;
import com.studyflow.common.exception.ApiException;
import com.studyflow.common.exception.ForbiddenException;
import com.studyflow.courseoffering.application.CourseOfferingService;
import com.studyflow.courseoffering.application.StudentCourseOfferingReadService;
import com.studyflow.courseoffering.domain.CourseOffering;
import com.studyflow.courseoffering.domain.CourseOfferingStatus;
import com.studyflow.courseoffering.dto.StudentCourseOfferingResponse;
import com.studyflow.enrollment.application.CourseEnrollmentService;
import com.studyflow.enrollment.domain.EnrollmentStatus;
import com.studyflow.user.domain.UserAccount;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/student/course-offerings")
@PreAuthorize("hasRole('STUDENT')")
public class StudentCourseOfferingController {

    private final CourseEnrollmentService enrollmentService;
    private final CourseOfferingService offeringService;
    private final SubjectRepository subjectRepository;
    private final SemesterRepository semesterRepository;
    private final UserAccountStore userAccountStore;
    private final StudentCourseOfferingReadService classReader;

    /** Args: required enrollment/detail policies, display repositories and joined class reader.
     * Input: Spring dependencies. Output: initialized controller; errors/side effects: none. */
    public StudentCourseOfferingController(CourseEnrollmentService enrollmentService,
                                           CourseOfferingService offeringService,
                                           SubjectRepository subjectRepository,
                                           SemesterRepository semesterRepository,
                                           UserAccountStore userAccountStore,
                                           StudentCourseOfferingReadService classReader) {
        this.enrollmentService = enrollmentService;
        this.offeringService = offeringService;
        this.subjectRepository = subjectRepository;
        this.semesterRepository = semesterRepository;
        this.userAccountStore = userAccountStore;
        this.classReader = classReader;
    }

    private static UUID userId(Jwt jwt) {
        if (jwt == null || jwt.getSubject() == null) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "INVALID_SESSION", "Phiên đăng nhập không hợp lệ");
        }
        try {
            return UUID.fromString(jwt.getSubject());
        } catch (IllegalArgumentException exception) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "INVALID_SESSION", "Phiên đăng nhập không hợp lệ");
        }
    }

    /**
     * Lists Course Offerings for which the authenticated Student is approved.
     *
     * @param jwt verified Student JWT with UUID subject
     * @param status optional Course Offering lifecycle filter
     * @return HTTP 200 list whose enrollmentStatus is always APPROVED
     * @throws ApiException when the JWT does not contain a valid Student UUID; persistence errors use the common handler
     */
    @GetMapping
    public ResponseEntity<List<StudentCourseOfferingResponse>> getApprovedOfferings(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam(value = "status", required = false) CourseOfferingStatus status) {
        UUID studentId = userId(jwt);
        return ResponseEntity.ok(classReader.list(studentId, status));
    }

    /**
     * Gets one Course Offering after enforcing approved Student enrollment.
     *
     * @param jwt verified Student JWT with UUID subject
     * @param id required Course Offering UUID
     * @return HTTP 200 offering with enrollmentStatus APPROVED
     * @throws ForbiddenException when the Student does not have approved enrollment
     */
    @GetMapping("/{id}")
    public ResponseEntity<StudentCourseOfferingResponse> getOfferingDetail(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable("id") UUID id) {
        UUID studentId = userId(jwt);
        if (!enrollmentService.isStudentApproved(studentId, id)) {
            throw new ForbiddenException("FORBIDDEN", "Bạn chưa được duyệt tham gia lớp học phần này.");
        }

        CourseOffering offering = offeringService.getOfferingById(id);
        Subject subject = subjectRepository.findById(offering.getSubjectId()).orElse(null);
        Semester semester = semesterRepository.findById(offering.getSemesterId()).orElse(null);
        UserAccount teacher = userAccountStore.findById(offering.getTeacherId()).orElse(null);

        StudentCourseOfferingResponse response = StudentCourseOfferingResponse.from(
                offering,
                subject,
                semester,
                teacher != null ? teacher.fullName() : null,
                teacher != null ? teacher.email() : null,
                EnrollmentStatus.APPROVED
        );

        return ResponseEntity.ok(response);
    }
}
