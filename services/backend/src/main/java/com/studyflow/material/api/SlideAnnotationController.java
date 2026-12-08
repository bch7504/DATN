package com.studyflow.material.api;

import com.studyflow.common.exception.ApiException;
import com.studyflow.material.application.SlideAnnotationService;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

/** Public Java boundary; student identity always comes from the authenticated JWT. */
@RestController
@RequestMapping("/api/v1/student/materials/{documentId}/pages/{pageNumber}/annotations")
@PreAuthorize("hasRole('STUDENT')")
public class SlideAnnotationController {
    private final SlideAnnotationService annotations;

    /** Args: required application service. Output: controller. Errors/side effects: none. */
    public SlideAnnotationController(SlideAnnotationService annotations) { this.annotations = annotations; }

    /** Args: authenticated JWT, document UUID and 1-based page. Output: 200 typed private marks.
     * Input: current Viewer authorization. Errors: 401/403/404/409/422 standard envelope. */
    @GetMapping
    public PageAnnotations read(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID documentId,
                                @PathVariable int pageNumber) {
        return annotations.read(owner(jwt), documentId, pageNumber);
    }

    /** Args: authenticated JWT, document UUID, page and structured version/revision/marks body.
     * Output: 200 saved marks. Errors: 401/403/404/409/422. Side effect: owner-scoped save. */
    @PutMapping
    public PageAnnotations save(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID documentId,
                                @PathVariable int pageNumber, @RequestBody PageAnnotations.Save body) {
        return annotations.save(owner(jwt), documentId, pageNumber, body);
    }

    /** Args: JWT principal. Output: UUID from subject. Errors: 401 INVALID_SESSION. */
    private static UUID owner(Jwt jwt) {
        try {
            if (jwt == null || jwt.getSubject() == null) throw new IllegalArgumentException();
            return UUID.fromString(jwt.getSubject());
        } catch (IllegalArgumentException error) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "INVALID_SESSION", "Phiên đăng nhập không hợp lệ.");
        }
    }
}
