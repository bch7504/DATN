package com.studyflow.review.application;

import static org.assertj.core.api.Assertions.assertThat;
import com.studyflow.document.domain.CourseMaterialDocument;
import com.studyflow.integration.ai.AiContracts;
import com.studyflow.integration.storage.AssignmentAttachmentStorage;
import java.awt.Color;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.IOException;
import java.time.Instant;
import java.util.UUID;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import javax.imageio.ImageIO;
import org.springframework.beans.factory.support.StaticListableBeanFactory;

/** Synthetic PDF test for Java-owned private Quiz image materialization. */
class QuizImageMaterializerTest {

    /** Args: full page or right crop. Output: original PDF colors preserved; errors: test/PDF failures. */
    @ParameterizedTest
    @ValueSource(booleans = {false, true})
    void copiesExistingPdfDiagramWithoutDrawingNewContent(boolean cropRightHalf) throws Exception {
        byte[] source;
        try (PDDocument pdf = new PDDocument(); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            PDPage page = new PDPage(new PDRectangle(200, 200));
            pdf.addPage(page);
            try (PDPageContentStream content = new PDPageContentStream(pdf, page)) {
                content.setNonStrokingColor(Color.RED);
                content.addRect(0, 0, 100, 200);
                content.fill();
                content.setNonStrokingColor(Color.BLUE);
                content.addRect(100, 0, 100, 200);
                content.fill();
            }
            pdf.save(output);
            source = output.toByteArray();
        }
        FakeStorage storage = new FakeStorage(source);
        StaticListableBeanFactory factory = new StaticListableBeanFactory();
        factory.addBean("storage", storage);
        CourseMaterialDocument document = CourseMaterialDocument.personal(
                UUID.randomUUID(), UUID.randomUUID(), "diagram.pdf", "Existing diagram",
                "personal/diagram.pdf", source.length, 1, "b".repeat(64), Instant.EPOCH);
        document.markReady(1, Instant.EPOCH);
        var reference = new AiContracts.QuizImageReference(document.getId(), 1, 1,
                new AiContracts.NormalizedBoundingBox(cropRightHalf ? 0.5 : 0, 0,
                        cropRightHalf ? 0.5 : 1, 1), "Existing PDF diagram");

        new QuizImageMaterializer(factory.getBeanProvider(AssignmentAttachmentStorage.class))
                .materialize(UUID.randomUUID(), document, reference);

        var image = ImageIO.read(new ByteArrayInputStream(storage.stored));
        assertThat(image.getRGB(image.getWidth() / 4, image.getHeight() / 2))
                .isEqualTo((cropRightHalf ? Color.BLUE : Color.RED).getRGB());
        assertThat(image.getRGB(image.getWidth() * 3 / 4, image.getHeight() / 2))
                .isEqualTo(Color.BLUE.getRGB());
    }

    /** A trusted full-page reference produces a PNG without exposing its object key publicly. */
    @ParameterizedTest
    @ValueSource(ints = {612, 100_000})
    void rendersAuthorizedPdfPageToPrivatePng(int side) throws Exception {
        byte[] pdf = syntheticPdf(side);
        FakeStorage storage = new FakeStorage(pdf);
        StaticListableBeanFactory factory = new StaticListableBeanFactory();
        factory.addBean("storage", storage);
        CourseMaterialDocument document = CourseMaterialDocument.personal(
                UUID.randomUUID(), UUID.randomUUID(), "source.pdf", "Source",
                "personal/source.pdf", pdf.length, 1, "a".repeat(64), Instant.EPOCH);
        document.markReady(1, Instant.EPOCH);
        UUID questionId = UUID.randomUUID();
        var reference = new AiContracts.QuizImageReference(
                document.getId(), 1, 1,
                new AiContracts.NormalizedBoundingBox(0, 0, 1, 1), "Trang PDF tổng hợp");

        var result = new QuizImageMaterializer(factory.getBeanProvider(AssignmentAttachmentStorage.class))
                .materialize(questionId, document, reference);

        assertThat(storage.contentType).isEqualTo("image/png");
        assertThat(storage.stored).startsWith(0x89, 0x50, 0x4E, 0x47);
        assertThat(result.documentId()).isEqualTo(document.getId());
        assertThat(result.pageNumber()).isEqualTo(1);
        assertThat(result.altText()).isEqualTo("Trang PDF tổng hợp");
        var image = ImageIO.read(new ByteArrayInputStream(storage.stored));
        assertThat((long) image.getWidth() * image.getHeight()).isLessThanOrEqualTo(4_000_000L);
        assertThat(image.getWidth()).isLessThanOrEqualTo(4096);
    }

    /** Args: positive page side in PDF points. Output: one synthetic square PDF; errors: PDF serialization. */
    private static byte[] syntheticPdf(int side) throws Exception {
        try (PDDocument document = new PDDocument(); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            document.addPage(new PDPage(new PDRectangle(side, side)));
            document.save(output);
            return output.toByteArray();
        }
    }

    private static final class FakeStorage implements AssignmentAttachmentStorage {
        private final byte[] source;
        private byte[] stored;
        private String contentType;

        private FakeStorage(byte[] source) {
            this.source = source;
        }

        @Override
        public void put(String objectKey, String contentType, InputStream input, long contentLength) throws IOException {
            this.contentType = contentType;
            this.stored = input.readAllBytes();
            assertThat(stored).hasSize((int) contentLength);
        }

        @Override
        public InputStream get(String objectKey) {
            return new ByteArrayInputStream(source);
        }

        @Override
        public void delete(String objectKey) { }
    }
}
