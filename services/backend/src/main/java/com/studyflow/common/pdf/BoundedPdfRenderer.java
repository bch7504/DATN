package com.studyflow.common.pdf;

import java.awt.image.BufferedImage;
import java.io.IOException;
import java.util.Objects;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.rendering.ImageType;
import org.apache.pdfbox.rendering.PDFRenderer;

/** Bounds raster allocation before PDFBox sees a page; page geometry never determines an unbounded bitmap. */
public final class BoundedPdfRenderer {
    public static final long MAX_PIXELS = 4_000_000;
    public static final int MAX_DIMENSION = 4096;

    /** Args: none. Output: utility cannot be instantiated. Errors: none. */
    private BoundedPdfRenderer() {}

    /**
     * Args: open PDF, zero-based page index and positive finite preferred DPI, all required.
     * Input: an authorized PDF; caller retains ownership and must close it.
     * Output: RGB raster at preferred resolution or proportionally reduced to at most four million
     * pixels and 4096 pixels per side. Embedded-image subsampling is enabled. No file/storage writes.
     * Errors: IOException for invalid page/index/DPI or PDFBox render failure; null document is rejected.
     */
    public static BufferedImage render(PDDocument document, int pageIndex, float preferredDpi) throws IOException {
        Objects.requireNonNull(document, "document");
        if (pageIndex < 0 || pageIndex >= document.getNumberOfPages()
                || !Float.isFinite(preferredDpi) || preferredDpi <= 0) {
            throw new IOException("Invalid PDF render request");
        }
        PDRectangle box = document.getPage(pageIndex).getCropBox();
        float width = box.getWidth(), height = box.getHeight();
        if (!Float.isFinite(width) || !Float.isFinite(height) || width <= 0 || height <= 0) {
            throw new IOException("Invalid PDF page dimensions");
        }
        double scaleLimit = Math.min(preferredDpi / 72.0,
                Math.min(MAX_DIMENSION / (double) Math.max(width, height),
                        Math.sqrt(MAX_PIXELS / ((double) width * height))));
        float scale = (float) scaleLimit;
        // Match PDFBox's float multiplication/floor and correct upward float rounding before allocation.
        while (scale > 0) {
            long rasterWidth = Math.max(1, (long) Math.floor(width * scale));
            long rasterHeight = Math.max(1, (long) Math.floor(height * scale));
            if (rasterWidth <= MAX_DIMENSION && rasterHeight <= MAX_DIMENSION
                    && rasterWidth * rasterHeight <= MAX_PIXELS) break;
            scale = Math.nextDown(scale);
        }
        if (scale <= 0) throw new IOException("PDF page cannot be rendered within the image budget");
        PDFRenderer renderer = new PDFRenderer(document);
        renderer.setSubsamplingAllowed(true);
        return renderer.renderImage(pageIndex, scale, ImageType.RGB);
    }
}
