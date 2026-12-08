package com.studyflow.material.application;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.studyflow.common.exception.ApiException;
import com.studyflow.common.exception.ValidationException;
import com.studyflow.document.application.CourseMaterialLibraryService;
import com.studyflow.material.api.PageAnnotations;
import com.studyflow.material.api.PageAnnotations.Mark;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Java-owned private vector marks, separate from text notes and learning events. */
@Service
public class SlideAnnotationService {
    private static final TypeReference<List<Mark>> MARKS_TYPE = new TypeReference<>() { };
    private final CourseMaterialLibraryService materials;
    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;
    private final Clock clock;

    /** Args: required material authorization policy, app-schema JDBC, JSON mapper and clock.
     * Input: Spring dependencies. Output: initialized service. Errors/side effects: none. */
    public SlideAnnotationService(CourseMaterialLibraryService materials, JdbcTemplate jdbc,
                                  ObjectMapper mapper, Clock clock) {
        this.materials = materials;
        this.jdbc = jdbc;
        this.mapper = mapper;
        this.clock = clock;
    }

    /** Args: authenticated Student UUID, document UUID, 1-based page.
     * Input: current authorized READY SLIDE_PDF. Output: private current-version marks, or revision zero.
     * Errors: Viewer authorization errors; corrupt stored JSON is an internal error. Side effects: none. */
    @Transactional(readOnly = true)
    public PageAnnotations read(UUID studentId, UUID documentId, int pageNumber) {
        var scope = materials.authorizePage(studentId, documentId, pageNumber);
        var rows = jdbc.query("""
                SELECT revision, marks_json::text, updated_at
                FROM app.course_material_page_annotations
                WHERE student_id=? AND document_id=? AND document_version=? AND page_number=?
                """, (row, index) -> response(row, documentId, scope.documentVersion(), pageNumber),
                studentId, documentId, scope.documentVersion(), pageNumber);
        return rows.isEmpty() ? new PageAnnotations(documentId, scope.documentVersion(), pageNumber,
                0, List.of(), null) : rows.get(0);
    }

    /** Args: authenticated owner, document, page and required typed Save body.
     * Input: current Viewer scope; <=200 marks, <=20,000 points, valid finite geometry/color.
     * Output: saved marks and incremented revision. Side effects: only this owner's page row is written.
     * Errors: Viewer access errors; 422 INVALID_ANNOTATIONS; 409 DOCUMENT_VERSION_CHANGED or
     * ANNOTATIONS_CHANGED. Caller must retain draft and explicitly reload after a conflict. */
    @Transactional
    public PageAnnotations save(UUID studentId, UUID documentId, int pageNumber, PageAnnotations.Save request) {
        var scope = materials.authorizePage(studentId, documentId, pageNumber);
        validate(request);
        if (scope.documentVersion() != request.documentVersion()) {
            throw new ApiException(HttpStatus.CONFLICT, "DOCUMENT_VERSION_CHANGED",
                    "Tài liệu đã đổi phiên bản. Hãy tải lại trang trước khi đánh dấu.");
        }
        String json;
        try { json = mapper.writeValueAsString(request.marks()); }
        catch (JsonProcessingException error) { throw new IllegalStateException("Cannot encode slide marks", error); }
        var now = Timestamp.from(clock.instant());
        List<PageAnnotations> rows;
        if (request.revision() == 0) {
            rows = jdbc.query("""
                    INSERT INTO app.course_material_page_annotations
                        (student_id,document_id,document_version,page_number,revision,marks_json,updated_at)
                    VALUES (?,?,?,?,1,CAST(? AS jsonb),?)
                    ON CONFLICT DO NOTHING
                    RETURNING revision, marks_json::text, updated_at
                    """, (row, index) -> response(row, documentId, scope.documentVersion(), pageNumber),
                    studentId, documentId, scope.documentVersion(), pageNumber, json, now);
        } else {
            rows = jdbc.query("""
                    UPDATE app.course_material_page_annotations
                    SET marks_json=CAST(? AS jsonb), revision=revision+1, updated_at=?
                    WHERE student_id=? AND document_id=? AND document_version=? AND page_number=? AND revision=?
                    RETURNING revision, marks_json::text, updated_at
                    """, (row, index) -> response(row, documentId, scope.documentVersion(), pageNumber),
                    json, now, studentId, documentId, scope.documentVersion(), pageNumber, request.revision());
        }
        if (rows.isEmpty()) throw new ApiException(HttpStatus.CONFLICT, "ANNOTATIONS_CHANGED",
                "Đánh dấu đã được cập nhật ở phiên khác. Bản đang sửa vẫn được giữ; hãy tải lại bản đã lưu.");
        return rows.get(0);
    }

    /** Args: PUT body. Output: void for bounded valid vector data. Errors: 422 INVALID_ANNOTATIONS.
     * Checks the complete payload before any write; no caller-selected owner or executable SVG. */
    private static void validate(PageAnnotations.Save request) {
        if (request == null || request.documentVersion() == null || request.revision() == null
                || request.documentVersion() < 1 || request.revision() < 0
                || request.marks() == null || request.marks().size() > 200) throw invalid();
        Set<UUID> identifiers = new HashSet<>();
        int pointCount = 0;
        for (Mark mark : request.marks()) {
            if (mark == null || mark.id() == null || !identifiers.add(mark.id())
                    || !Set.of("ellipse", "highlight", "pen").contains(mark.type() == null ? "" : mark.type())
                    || mark.color() == null || !mark.color().matches("#[a-fA-F0-9]{6}")
                    || !Double.isFinite(mark.width()) || mark.width() < 0.0005 || mark.width() > 0.02
                    || !Double.isFinite(mark.opacity()) || mark.opacity() < 0.15 || mark.opacity() > 1
                    || mark.points() == null || mark.points().size() < 2 || mark.points().size() > 1000
                    || (!mark.type().equals("pen") && mark.points().size() != 2)) throw invalid();
            pointCount += mark.points().size();
            if (pointCount > 20_000) throw invalid();
            for (var point : mark.points()) {
                if (point == null || point.x() == null || point.y() == null || !Double.isFinite(point.x()) || !Double.isFinite(point.y())
                        || point.x() < 0 || point.x() > 1 || point.y() < 0 || point.y() > 1) throw invalid();
            }
        }
    }

    /** Args: none. Output: safe validation error without document contents. Side effects: none. */
    private static ValidationException invalid() {
        return new ValidationException("INVALID_ANNOTATIONS", "Dữ liệu đánh dấu không hợp lệ hoặc vượt giới hạn trang.");
    }

    /** Args: persisted row and authorized document/version/page. Output: typed response.
     * Errors: SQL/corrupt JSON failures propagate internally; never log or expose mark contents. */
    private PageAnnotations response(ResultSet row, UUID documentId, int version, int page) throws SQLException {
        try {
            return new PageAnnotations(documentId, version, page, row.getLong("revision"),
                    mapper.readValue(row.getString("marks_json"), MARKS_TYPE), row.getTimestamp("updated_at").toInstant());
        } catch (JsonProcessingException error) { throw new IllegalStateException("Invalid saved slide marks", error); }
    }
}
