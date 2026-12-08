package com.studyflow.material.application;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.studyflow.common.exception.ApiException;
import com.studyflow.document.application.CourseMaterialLibraryService;
import com.studyflow.document.application.CourseMaterialLibraryService.TutorScope;
import com.studyflow.material.api.PageAnnotations;
import com.studyflow.material.api.PageAnnotations.Mark;
import com.studyflow.material.api.PageAnnotations.Point;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** Synthetic private mark/version/concurrency cases; no database, PDF or external service. */
class SlideAnnotationServiceTest {
    private final UUID student = UUID.randomUUID(), document = UUID.randomUUID();
    private final CourseMaterialLibraryService materials = mock(CourseMaterialLibraryService.class);
    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    private final Instant now = Instant.parse("2030-01-01T00:00:00Z");
    private SlideAnnotationService service;

    /** No args; supplies an authorized synthetic slide and fixed clock. */
    @BeforeEach void setup() {
        when(materials.authorizePage(student, document, 2)).thenReturn(
                new TutorScope(document, 3, UUID.randomUUID(), "Synthetic PDF", 5, UUID.randomUUID()));
        service = new SlideAnnotationService(materials, jdbc, new ObjectMapper(), Clock.fixed(now, ZoneOffset.UTC));
    }

    /** No args; valid immutable two-corner mark fixture. No effects/errors. */
    private Mark mark() {
        return new Mark(UUID.randomUUID(), "ellipse", "#d71920", 0.002, 1,
                List.of(new Point(0.1, 0.2), new Point(0.6, 0.7)));
    }

    /** No args; absent row must return only the current authorized owner's version. */
    @Test void returnsEmptyCurrentVersionAfterAuthorization() {
        when(jdbc.query(anyString(), org.mockito.ArgumentMatchers.<RowMapper<PageAnnotations>>any(), any(Object[].class)))
                .thenReturn(List.of());
        var response = service.read(student, document, 2);
        assertThat(response.documentId()).isEqualTo(document);
        assertThat(response.documentVersion()).isEqualTo(3);
        assertThat(response.revision()).isZero();
        assertThat(response.updatedAt()).isNull();
        assertThat(response.marks()).isEmpty();
        verify(materials).authorizePage(student, document, 2);
    }

    /** No args; a valid first save returns revision one and typed mark geometry. */
    @Test void savesValidMarksAndEmptyListsWithRevisionProtection() {
        var marks = List.of(mark());
        var expected = new PageAnnotations(document, 3, 2, 1, marks, now);
        when(jdbc.query(anyString(), org.mockito.ArgumentMatchers.<RowMapper<PageAnnotations>>any(), any(Object[].class)))
                .thenReturn(List.of(expected));
        assertThat(service.save(student, document, 2, new PageAnnotations.Save(3, 0L, marks))).isEqualTo(expected);
        verify(jdbc).query(contains("ON CONFLICT DO NOTHING"),
                org.mockito.ArgumentMatchers.<RowMapper<PageAnnotations>>any(), any(Object[].class));
        service.save(student, document, 2, new PageAnnotations.Save(3, 1L, List.of()));
        verify(jdbc).query(contains("AND revision=?"),
                org.mockito.ArgumentMatchers.<RowMapper<PageAnnotations>>any(), any(Object[].class));
    }

    /** No args; stale revision cannot overwrite another tab's persisted marks. */
    @Test void rejectsConcurrentChange() {
        when(jdbc.query(anyString(), org.mockito.ArgumentMatchers.<RowMapper<PageAnnotations>>any(), any(Object[].class)))
                .thenReturn(List.of());
        assertThatThrownBy(() -> service.save(student, document, 2, new PageAnnotations.Save(3, 1L, List.of(mark()))))
                .isInstanceOf(ApiException.class).extracting("code").isEqualTo("ANNOTATIONS_CHANGED");
    }

    /** No args; outdated document or invalid geometry never reaches persistence. */
    @Test void rejectsVersionMismatchAndInvalidVectors() {
        assertThatThrownBy(() -> service.save(student, document, 2, new PageAnnotations.Save(2, 0L, List.of(mark()))))
                .isInstanceOf(ApiException.class).extracting("code").isEqualTo("DOCUMENT_VERSION_CHANGED");
        var invalid = new Mark(UUID.randomUUID(), "pen", "javascript:bad", .002, 1,
                List.of(new Point(-1d, 0d), new Point(1d, 1d)));
        assertThatThrownBy(() -> service.save(student, document, 2, new PageAnnotations.Save(3, 0L, List.of(invalid))))
                .extracting("code").isEqualTo("INVALID_ANNOTATIONS");
        var duplicate = mark();
        assertThatThrownBy(() -> service.save(student, document, 2,
                new PageAnnotations.Save(3, 0L, List.of(duplicate, duplicate))))
                .extracting("code").isEqualTo("INVALID_ANNOTATIONS");
        verifyNoInteractions(jdbc);
    }

    /** No args; revocation fails before any private-row lookup or write. */
    @Test void deniedOwnerCannotReadOrSave() {
        when(materials.authorizePage(student, document, 2)).thenThrow(
                new ApiException(org.springframework.http.HttpStatus.FORBIDDEN, "ENROLLMENT_REQUIRED", "Denied"));
        assertThatThrownBy(() -> service.read(student, document, 2)).isInstanceOf(ApiException.class);
        assertThatThrownBy(() -> service.save(student, document, 2,
                new PageAnnotations.Save(3, 0L, List.of(mark())))).isInstanceOf(ApiException.class);
        verifyNoInteractions(jdbc);
    }
}
