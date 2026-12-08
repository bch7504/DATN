package com.studyflow.courseoffering.presentation;

import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.studyflow.academic.domain.SemesterRepository;
import com.studyflow.academic.domain.SubjectRepository;
import com.studyflow.auth.application.port.UserAccountStore;
import com.studyflow.common.api.GlobalExceptionHandler;
import com.studyflow.courseoffering.application.CourseOfferingService;
import com.studyflow.courseoffering.application.StudentCourseOfferingReadService;
import com.studyflow.courseoffering.domain.CourseOfferingStatus;
import com.studyflow.courseoffering.dto.StudentCourseOfferingResponse;
import com.studyflow.enrollment.application.CourseEnrollmentService;
import com.studyflow.enrollment.domain.EnrollmentStatus;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.core.MethodParameter;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.support.WebDataBinderFactory;
import org.springframework.web.context.request.NativeWebRequest;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.method.support.ModelAndViewContainer;

/** Existing HTTP response contract is preserved when switching the class list to the joined read model. */
class StudentCourseOfferingControllerTest {
    private final StudentCourseOfferingReadService reader = mock(StudentCourseOfferingReadService.class);

    /** Args: synthetic JWT subject. Output: standalone MVC; errors: none; no real accounts/config are loaded. */
    private MockMvc mvc(String subject) {
        var resolver = new HandlerMethodArgumentResolver() {
            /** Args: MVC parameter. Output: true only for Jwt; no side effects. */
            @Override public boolean supportsParameter(MethodParameter parameter) { return parameter.getParameterType() == Jwt.class; }
            /** Args: MVC context. Output: fixed fixture JWT; no caller-controlled owner or errors. */
            @Override public Object resolveArgument(MethodParameter parameter, ModelAndViewContainer container,
                    NativeWebRequest request, WebDataBinderFactory binder) {
                return Jwt.withTokenValue("synthetic").header("alg", "none").subject(subject).build();
            }
        };
        return MockMvcBuilders.standaloneSetup(new StudentCourseOfferingController(mock(CourseEnrollmentService.class),
                mock(CourseOfferingService.class), mock(SubjectRepository.class), mock(SemesterRepository.class),
                mock(UserAccountStore.class), reader)).setControllerAdvice(new GlobalExceptionHandler())
                .setCustomArgumentResolvers(resolver).build();
    }

    /** No args; valid status/identity produce the unchanged flat list/enum/display response schema. */
    @Test void validRequestRetainsResponseSchema() throws Exception {
        UUID student = UUID.randomUUID(), offering = UUID.randomUUID();
        var response = new StudentCourseOfferingResponse(offering, UUID.randomUUID(), "SYN", "Subject", 3,
                UUID.randomUUID(), "Semester", UUID.randomUUID(), "Teacher", "synthetic@ptit.edu.vn",
                "CLASS", "Synthetic class", CourseOfferingStatus.ACTIVE, EnrollmentStatus.APPROVED);
        when(reader.list(student, CourseOfferingStatus.ACTIVE)).thenReturn(List.of(response));
        mvc(student.toString()).perform(get("/api/v1/student/course-offerings?status=ACTIVE"))
                .andExpect(status().isOk()).andExpect(jsonPath("$[0].id").value(offering.toString()))
                .andExpect(jsonPath("$[0].enrollmentStatus").value("APPROVED"))
                .andExpect(jsonPath("$[0].credits").value(3)).andExpect(jsonPath("$[0].teacherName").value("Teacher"));
        verify(reader).list(student, CourseOfferingStatus.ACTIVE);
    }

    /** No args; malformed identity and status fail before a class query. */
    @Test void invalidInputsDoNotReadClasses() throws Exception {
        mvc("invalid").perform(get("/api/v1/student/course-offerings"))
                .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("INVALID_SESSION"));
        mvc(UUID.randomUUID().toString()).perform(get("/api/v1/student/course-offerings?status=UNKNOWN"))
                .andExpect(status().isUnprocessableEntity());
        verifyNoInteractions(reader);
    }
}
