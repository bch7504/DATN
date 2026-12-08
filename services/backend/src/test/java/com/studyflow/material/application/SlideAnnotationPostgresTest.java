package com.studyflow.material.application;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.studyflow.document.application.CourseMaterialLibraryService;
import com.studyflow.document.application.CourseMaterialLibraryService.TutorScope;
import com.studyflow.material.api.PageAnnotations;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.jdbc.datasource.init.ScriptUtils;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** Isolated PostgreSQL migration/CAS/JSON/owner/version integration; only synthetic rows are inserted. */
@Testcontainers(disabledWithoutDocker = true)
class SlideAnnotationPostgresTest {
    @Container static final PostgreSQLContainer<?> DATABASE = new PostgreSQLContainer<>("postgres:16-alpine");
    private final UUID student = UUID.randomUUID(), other = UUID.randomUUID(), document = UUID.randomUUID();
    private CourseMaterialLibraryService materials;
    private SlideAnnotationService service;

    /** No args; creates parent fixture tables and executes the actual forward migration in an ephemeral DB. */
    @BeforeEach void setup() {
        var datasource = new DriverManagerDataSource(DATABASE.getJdbcUrl(), DATABASE.getUsername(), DATABASE.getPassword());
        var jdbc = new JdbcTemplate(datasource);
        jdbc.execute("CREATE SCHEMA IF NOT EXISTS app");
        jdbc.execute("CREATE TABLE IF NOT EXISTS app.users(id UUID PRIMARY KEY)");
        jdbc.execute("CREATE TABLE IF NOT EXISTS app.documents(id UUID PRIMARY KEY)");
        jdbc.execute("DROP TABLE IF EXISTS app.course_material_page_annotations");
        jdbc.execute("CREATE ROLE studyflow_app NOLOGIN");
        var migration = new ResourceDatabasePopulator(new ClassPathResource("db/migration/V36__create_slide_page_annotations.sql"));
        migration.setSeparator(ScriptUtils.EOF_STATEMENT_SEPARATOR);
        migration.execute(datasource);
        for (String privilege : List.of("SELECT", "INSERT", "UPDATE", "DELETE")) {
            assertThat(jdbc.queryForObject("SELECT has_table_privilege('studyflow_app', 'app.course_material_page_annotations', ?)",
                    Boolean.class, privilege)).isTrue();
        }
        jdbc.update("INSERT INTO app.users(id) VALUES (?),(?)", student, other);
        jdbc.update("INSERT INTO app.documents(id) VALUES (?)", document);
        materials = mock(CourseMaterialLibraryService.class);
        when(materials.authorizePage(any(), eq(document), eq(1))).thenReturn(
                new TutorScope(document, 1, other, "Synthetic slide", 2, UUID.randomUUID()));
        service = new SlideAnnotationService(materials, jdbc, new ObjectMapper(),
                Clock.fixed(Instant.parse("2030-01-01T00:00:00Z"), ZoneOffset.UTC));
    }

    /** No args; proves PostgreSQL first insert, JSON round trip, owner isolation and compare-and-swap on clear. */
    @Test void persistsAndRejectsStaleRevisionsWithoutCrossOwnerReads() {
        var mark = new PageAnnotations.Mark(UUID.randomUUID(), "ellipse", "#d71920", .003, 1,
                List.of(new PageAnnotations.Point(.1, .1), new PageAnnotations.Point(.5, .5)));
        var saved = service.save(student, document, 1, new PageAnnotations.Save(1, 0L, List.of(mark)));
        assertThat(saved.revision()).isEqualTo(1);
        assertThat(saved.marks()).containsExactly(mark);
        assertThat(service.read(student, document, 1).marks()).containsExactly(mark);
        assertThat(service.read(other, document, 1).marks()).isEmpty();
        var cleared = service.save(student, document, 1, new PageAnnotations.Save(1, 1L, List.of()));
        assertThat(cleared.revision()).isEqualTo(2);
        assertThat(cleared.marks()).isEmpty();
        assertThatThrownBy(() -> service.save(student, document, 1, new PageAnnotations.Save(1, 0L, List.of(mark))))
                .extracting("code").isEqualTo("ANNOTATIONS_CHANGED");
        assertThatThrownBy(() -> service.save(student, document, 1, new PageAnnotations.Save(1, 1L, List.of(mark))))
                .extracting("code").isEqualTo("ANNOTATIONS_CHANGED");
        assertThat(service.read(student, document, 1).marks()).isEmpty();
        when(materials.authorizePage(student, document, 1)).thenReturn(
                new TutorScope(document, 2, other, "Synthetic slide", 2, UUID.randomUUID()));
        assertThat(service.read(student, document, 1).revision()).isZero();
    }
}
