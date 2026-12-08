package com.studyflow.material.api;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Owner/version/page-scoped response; revision=0 and null updatedAt mean no saved marks.
 * Args: authorized IDs/version/page, revision, structured vector marks and update time.
 * Output: JSON DTO only. Errors: validation belongs to the application service. */
public record PageAnnotations(UUID documentId, int documentVersion, int pageNumber,
                              long revision, List<Mark> marks, Instant updatedAt) {
    /** Required PUT body; revision is the last GET/PUT revision, including zero for first save. */
    public record Save(Integer documentVersion, Long revision, List<Mark> marks) { }
    /** One UUID-identified ellipse/highlight/pen; width is a fraction of source page width.
     * Color is #RRGGBB, opacity is 0.15..1, coordinates are normalized; no executable markup. */
    public record Mark(UUID id, String type, String color, double width, double opacity, List<Point> points) { }
    /** Finite x/y in [0,1], measured against the PDF page rather than the current screen. */
    public record Point(Double x, Double y) { }
}
