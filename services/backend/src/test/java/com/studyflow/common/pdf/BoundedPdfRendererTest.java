package com.studyflow.common.pdf;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.io.IOException;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.junit.jupiter.api.Test;

/** Synthetic in-memory PDFs only; large pages exercise the guard without allocating their native raster size. */
class BoundedPdfRendererTest {
    @Test
    void preservesNormalPageResolution() throws Exception {
        try (PDDocument pdf = new PDDocument()) {
            pdf.addPage(new PDPage(new PDRectangle(300, 200)));
            var image = BoundedPdfRenderer.render(pdf, 0, 144);
            assertThat(image.getWidth()).isEqualTo(600);
            assertThat(image.getHeight()).isEqualTo(400);
        }
    }

    @Test
    void largeSquareIsBoundedBeforeAllocation() throws Exception {
        try (PDDocument pdf = new PDDocument()) {
            pdf.addPage(new PDPage(new PDRectangle(100_000, 100_000)));
            var image = BoundedPdfRenderer.render(pdf, 0, 144);
            assertThat((long) image.getWidth() * image.getHeight()).isLessThanOrEqualTo(BoundedPdfRenderer.MAX_PIXELS);
            assertThat(image.getWidth()).isEqualTo(image.getHeight()).isBetween(1999, 2000);
        }
    }

    @Test
    void boundsLongSideAndPreservesRotatedAspectRatio() throws Exception {
        try (PDDocument pdf = new PDDocument()) {
            PDPage page = new PDPage(new PDRectangle(100_000, 1000));
            page.setRotation(90);
            pdf.addPage(page);
            var image = BoundedPdfRenderer.render(pdf, 0, 144);
            assertThat(image.getHeight()).isLessThanOrEqualTo(BoundedPdfRenderer.MAX_DIMENSION);
            assertThat(image.getHeight() / (double) image.getWidth()).isBetween(99.0, 103.0);
        }
    }

    @Test
    void rejectsInvalidRequestsBeforeRendering() throws Exception {
        try (PDDocument pdf = new PDDocument()) {
            pdf.addPage(new PDPage(new PDRectangle(0, 200)));
            assertThatThrownBy(() -> BoundedPdfRenderer.render(pdf, 0, 144)).isInstanceOf(IOException.class);
            assertThatThrownBy(() -> BoundedPdfRenderer.render(pdf, -1, 144)).isInstanceOf(IOException.class);
            assertThatThrownBy(() -> BoundedPdfRenderer.render(pdf, 1, 144)).isInstanceOf(IOException.class);
            assertThatThrownBy(() -> BoundedPdfRenderer.render(pdf, 0, Float.NaN)).isInstanceOf(IOException.class);
        }
    }
}
