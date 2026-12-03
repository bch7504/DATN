package com.studyflow.document.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.doThrow;

import com.studyflow.common.exception.ApiException;
import com.studyflow.common.exception.ValidationException;
import com.studyflow.courseoffering.domain.CourseOfferingRepository;
import com.studyflow.courseoffering.domain.CourseOffering;
import com.studyflow.document.domain.CourseMaterialDocument;
import com.studyflow.document.domain.CourseMaterialDocumentRepository;
import com.studyflow.document.domain.CourseMaterialType;
import com.studyflow.document.domain.CourseMaterialTutorSourceLinkRepository;
import com.studyflow.enrollment.domain.CourseEnrollmentRepository;
import com.studyflow.integration.document.PresentationToPdfConverter;
import com.studyflow.integration.storage.AssignmentAttachmentStorage;
import com.studyflow.publication.domain.DocumentPublicationRepository;
import com.studyflow.publication.domain.DocumentPublication;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

class CourseMaterialLibraryServiceTest {
    private CourseMaterialDocumentRepository documents;
    private DocumentPublicationRepository publications;
    private CourseOfferingRepository offerings;
    private CourseMaterialTutorSourceLinkRepository sourceLinks;
    private AssignmentAttachmentStorage storage;
    private PresentationToPdfConverter converter;
    private com.studyflow.notification.application.port.NotificationStore notifications;
    private CourseMaterialLibraryService service;

    @SuppressWarnings("unchecked")
    @BeforeEach
    void setUp() {
        documents = org.mockito.Mockito.mock(CourseMaterialDocumentRepository.class);
        sourceLinks = org.mockito.Mockito.mock(CourseMaterialTutorSourceLinkRepository.class);
        publications = org.mockito.Mockito.mock(DocumentPublicationRepository.class);
        offerings = org.mockito.Mockito.mock(CourseOfferingRepository.class);
        CourseEnrollmentRepository enrollments = org.mockito.Mockito.mock(CourseEnrollmentRepository.class);
        notifications = org.mockito.Mockito.mock(
                com.studyflow.notification.application.port.NotificationStore.class);
        ObjectProvider<AssignmentAttachmentStorage> storageProvider = org.mockito.Mockito.mock(ObjectProvider.class);
        ObjectProvider<PresentationToPdfConverter> converterProvider = org.mockito.Mockito.mock(ObjectProvider.class);
        storage = org.mockito.Mockito.mock(AssignmentAttachmentStorage.class);
        converter = org.mockito.Mockito.mock(PresentationToPdfConverter.class);
        when(storageProvider.getIfAvailable()).thenReturn(storage);
        when(converterProvider.getIfAvailable()).thenReturn(converter);
        service = new CourseMaterialLibraryService(documents, publications,
                sourceLinks, offerings, enrollments,
                storageProvider, converterProvider, org.mockito.Mockito.mock(TeacherResourceLibraryService.class), notifications,
                Clock.fixed(Instant.parse("2026-10-15T00:00:00Z"), ZoneOffset.UTC));
    }

    @Test
    void listsTeacherDocumentsWithBatchedPublicationAndOfferingQueries() {
        UUID teacherId = UUID.randomUUID();
        UUID firstId = UUID.randomUUID();
        UUID secondId = UUID.randomUUID();
        UUID offeringId = UUID.randomUUID();
        Instant now = Instant.parse("2026-10-15T00:00:00Z");
        CourseMaterialDocument first = new CourseMaterialDocument(firstId, teacherId,
                "first.pdf", "First", "teacher/first", 100, 2, now);
        CourseMaterialDocument second = new CourseMaterialDocument(secondId, teacherId,
                "second.pdf", "Second", "teacher/second", 100, 2, now);
        DocumentPublication publication = new DocumentPublication(UUID.randomUUID(), firstId,
                offeringId, teacherId, now);
        CourseOffering offering = new CourseOffering(offeringId, UUID.randomUUID(), UUID.randomUUID(),
                teacherId, "CLASS-1", "Class One", null, null);
        when(documents.findByOwnerIdAndDocumentScopeAndDeletedAtIsNullOrderByCreatedAtDesc(
                teacherId, "COURSE_MATERIAL")).thenReturn(List.of(first, second));
        when(publications.findByDocumentIdInAndStatus(any(), eq("PUBLISHED")))
                .thenReturn(List.of(publication));
        when(offerings.findAllById(any())).thenReturn(List.of(offering));

        var result = service.listTeacher(teacherId);

        assertEquals(List.of(firstId, secondId), result.stream().map(item -> item.id()).toList());
        assertEquals("Class One", result.get(0).publishedOfferings().get(0).offeringName());
        assertEquals(List.of(), result.get(1).publishedOfferings());
        verify(publications).findByDocumentIdInAndStatus(any(), eq("PUBLISHED"));
        verify(publications, never()).findByDocumentIdAndStatus(any(), any());
        verify(offerings).findAllById(any());
        verify(offerings, never()).findById(any());
    }

    /** Synthetic PDFs are saved in one transaction and linked before publication. */
    @Test
    void attachesSupportingPdfAtUpload() throws Exception {
        UUID teacherId = UUID.randomUUID();
        when(documents.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
        var primary = service.uploadBundle(teacherId,
                new MockMultipartFile("file", "slide.pdf", "application/pdf", pdfWithText("Slide")),
                "Slide", "SLIDE_PDF", null, java.util.List.of(
                        new MockMultipartFile("supportingFiles", "book.pdf", "application/pdf", pdfWithText("Book"))));
        verify(documents, org.mockito.Mockito.times(2)).save(any());
        verify(sourceLinks).saveAll(org.mockito.ArgumentMatchers.argThat(links -> {
            var link = links.iterator().next();
            return link.getPrimaryDocumentId().equals(primary.getId()) && link.getCourseOfferingId() == null;
        }));
        assertEquals("PENDING_PROCESSING", primary.getProcessingStatus());
    }

    /** Non-slide or malformed bundles fail before storing any bytes. */
    @Test
    void rejectsAttachmentsForReferenceAndNullSupport() throws Exception {
        var file = new MockMultipartFile("file", "ref.pdf", "application/pdf", pdfWithText("Reference"));
        assertEquals("INVALID_SUPPORTING_FILES", assertThrows(ValidationException.class,
                () -> service.uploadBundle(UUID.randomUUID(), file, "Reference", "REFERENCE_PDF", null,
                        java.util.List.of(file))).getCode());
        assertEquals("INVALID_SUPPORTING_FILES", assertThrows(ValidationException.class,
                () -> service.uploadBundle(UUID.randomUUID(), file, "Book", " supporting_pdf ", null,
                        java.util.List.of())).getCode());
        assertEquals("INVALID_SUPPORTING_FILES", assertThrows(ValidationException.class,
                () -> service.uploadBundle(UUID.randomUUID(), file, "Slide", "SLIDE_PDF", null,
                        java.util.Arrays.asList((org.springframework.web.multipart.MultipartFile) null))).getCode());
        verify(storage, never()).put(any(), any(), any(), any(Long.class));
    }

    /** An owner can requeue a failed download without creating another PDF. */
    @Test
    void retriesOwnedDocumentDownloadFailure() {
        UUID teacherId = UUID.randomUUID();
        UUID documentId = UUID.randomUUID();
        Instant now = Instant.parse("2026-10-15T00:00:00Z");
        CourseMaterialDocument document = new CourseMaterialDocument(
                documentId, teacherId, "slide.pdf", "Slide", "synthetic-key", 100, 2, now);
        document.markFailed("DOCUMENT_DOWNLOAD_FAILED", now);
        when(documents.findByIdAndDeletedAtIsNull(documentId)).thenReturn(java.util.Optional.of(document));

        service.retryIndexing(teacherId, documentId);

        assertEquals("PENDING_PROCESSING", document.getProcessingStatus());
        assertEquals(1, document.getDocumentVersion());
        assertEquals(null, document.getAiErrorCode());
    }

    /** A retry request cannot reopen a non-download failure or a ready document. */
    @Test
    void rejectsRetryForAnUnrelatedIndexFailure() {
        UUID teacherId = UUID.randomUUID();
        UUID documentId = UUID.randomUUID();
        CourseMaterialDocument document = new CourseMaterialDocument(
                documentId, teacherId, "slide.pdf", "Slide", "synthetic-key", 100, 2,
                Instant.parse("2026-10-15T00:00:00Z"));
        document.markFailed("PDF_TEXT_REQUIRED", Instant.parse("2026-10-15T00:00:00Z"));
        when(documents.findByIdAndDeletedAtIsNull(documentId)).thenReturn(java.util.Optional.of(document));

        ApiException error = assertThrows(ApiException.class, () -> service.retryIndexing(teacherId, documentId));

        assertEquals("INDEX_RETRY_NOT_ALLOWED", error.code());
        assertEquals("FAILED", document.getProcessingStatus());
    }

    @Test
    void acceptsAndPersistsTextPdf() throws Exception {
        UUID teacherId = UUID.randomUUID();
        byte[] pdfBytes = pdfWithText("StudyFlow course material");
        MockMultipartFile file = new MockMultipartFile("file", "lesson.pdf", "application/pdf", pdfBytes);
        when(documents.save(any(CourseMaterialDocument.class))).thenAnswer(invocation -> invocation.getArgument(0));

        CourseMaterialDocument saved = service.upload(teacherId, file, "Lesson 1");

        assertEquals("Lesson 1", saved.getDisplayName());
        assertEquals(1, saved.getPageCount());
        assertEquals(CourseMaterialType.SLIDE_PDF.name(), saved.getMaterialType());
        assertEquals("PENDING_PROCESSING", saved.getProcessingStatus());
        verify(storage).put(eq("course-materials/" + teacherId + "/" + saved.getId() + ".pdf"),
                eq("application/pdf"), any(), eq((long) pdfBytes.length));
        verify(notifications).createEventIfAbsent(eq(teacherId),
                eq(com.studyflow.notification.domain.NotificationType.TEACHER_MATERIAL_UPLOADED),
                any(), any(), eq("COURSE_MATERIAL"), eq(saved.getId()), eq(null), any(), eq(false));
        verify(notifications, never()).createEventIfAbsent(any(),
                eq(com.studyflow.notification.domain.NotificationType.STUDENT_MATERIAL_PUBLISHED),
                any(), any(), any(), any(), any(), any(), org.mockito.ArgumentMatchers.anyBoolean());
    }

    /** A reference PDF is ready for download immediately and never enters the AI indexing queue. */
    @Test
    void storesReferencePdfAsDownloadOnlyReadyMaterial() throws Exception {
        UUID teacherId = UUID.randomUUID();
        byte[] pdfBytes = pdfWithText("Reference handout");
        MockMultipartFile file = new MockMultipartFile(
                "file", "reference.pdf", "application/pdf", pdfBytes);
        when(documents.save(any(CourseMaterialDocument.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        CourseMaterialDocument saved = service.upload(
                teacherId, file, "Reference", CourseMaterialType.REFERENCE_PDF.name());

        assertEquals(CourseMaterialType.REFERENCE_PDF.name(), saved.getMaterialType());
        assertEquals("READY", saved.getProcessingStatus());
        assertEquals(1, saved.getPageCount());
    }

    /** Unsupported material types fail before writing the object or document metadata. */
    @Test
    void rejectsUnsupportedMaterialTypeBeforeStorageWrite() throws Exception {
        MockMultipartFile file = new MockMultipartFile(
                "file", "lesson.pdf", "application/pdf", pdfWithText("Lesson"));

        ValidationException error = assertThrows(ValidationException.class,
                () -> service.upload(UUID.randomUUID(), file, "Lesson", "PPTX"));

        assertEquals("INVALID_MATERIAL_TYPE", error.getCode());
        verify(storage, never()).put(any(), any(), any(), any(Long.class));
    }

    @Test
    void rejectsScannedPdfBeforeStorageWrite() throws Exception {
        byte[] scannedPdf = pdfWithText("");
        MockMultipartFile file = new MockMultipartFile("file", "scan.pdf", "application/pdf", scannedPdf);

        ValidationException error = assertThrows(ValidationException.class,
                () -> service.upload(UUID.randomUUID(), file, "Scanned handout"));

        assertEquals("PDF_TEXT_REQUIRED", error.getCode());
        verify(storage, never()).put(any(), any(), any(), any(Long.class));
    }

    @Test
    void rejectsNonPdfBeforeStorageWrite() throws Exception {
        MockMultipartFile file = new MockMultipartFile("file", "slides.pptx", "application/octet-stream", new byte[] {1, 2, 3});
        ApiException error = assertThrows(ApiException.class,
                () -> service.upload(UUID.randomUUID(), file, "Slides"));
        assertEquals("INVALID_PPTX", error.code());
        verify(storage, never()).put(any(), any(), any(), any(Long.class));
    }

    /** A valid Teacher PPTX is normalized to PDF before metadata and object storage are written. */
    @Test
    void convertsPptxAndPersistsOnlyNormalizedPdf() throws Exception {
        UUID teacherId = UUID.randomUUID();
        byte[] pptxBytes = pptxPackage();
        byte[] pdfBytes = pdfWithText("Converted presentation");
        when(converter.convert(eq("lesson.pptx"), any())).thenReturn(pdfBytes);
        when(documents.save(any(CourseMaterialDocument.class))).thenAnswer(invocation -> invocation.getArgument(0));

        CourseMaterialDocument saved = service.upload(teacherId, new MockMultipartFile(
                "file", "lesson.pptx",
                "application/vnd.openxmlformats-officedocument.presentationml.presentation", pptxBytes),
                "Lesson from PPTX");

        assertEquals("lesson.pdf", saved.getFileName());
        assertEquals("application/pdf", saved.getMimeType());
        assertEquals(1, saved.getPageCount());
        verify(converter).convert(eq("lesson.pptx"), eq(pptxBytes));
        verify(storage).put(eq("course-materials/" + teacherId + "/" + saved.getId() + ".pdf"),
                eq("application/pdf"), any(), eq((long) pdfBytes.length));
    }

    /** A valid PPTX fails explicitly when the internal converter is disabled; no object is written. */
    @Test
    void rejectsPptxWhenConverterIsNotConfigured() throws Exception {
        ObjectProvider<AssignmentAttachmentStorage> storageProvider = org.mockito.Mockito.mock(ObjectProvider.class);
        ObjectProvider<PresentationToPdfConverter> converterProvider = org.mockito.Mockito.mock(ObjectProvider.class);
        when(storageProvider.getIfAvailable()).thenReturn(storage);
        when(converterProvider.getIfAvailable()).thenReturn(null);
        CourseMaterialLibraryService withoutConverter = new CourseMaterialLibraryService(
                documents,
                org.mockito.Mockito.mock(DocumentPublicationRepository.class),
                org.mockito.Mockito.mock(CourseMaterialTutorSourceLinkRepository.class),
                org.mockito.Mockito.mock(CourseOfferingRepository.class),
                org.mockito.Mockito.mock(CourseEnrollmentRepository.class),
                storageProvider,
                converterProvider,
                org.mockito.Mockito.mock(TeacherResourceLibraryService.class),
                notifications,
                Clock.fixed(Instant.parse("2026-10-15T00:00:00Z"), ZoneOffset.UTC));

        ApiException error = assertThrows(ApiException.class, () -> withoutConverter.upload(
                UUID.randomUUID(), new MockMultipartFile("file", "lesson.pptx", null, pptxPackage()), "Lesson"));

        assertEquals("PPTX_CONVERTER_NOT_CONFIGURED", error.code());
        verify(storage, never()).put(any(), any(), any(), any(Long.class));
    }

    /** Converted image-only output is rejected by the same text-layer policy as a direct PDF. */
    @Test
    void rejectsConvertedPdfWithoutTextLayer() throws Exception {
        when(converter.convert(any(), any())).thenReturn(pdfWithText(""));

        ValidationException error = assertThrows(ValidationException.class, () -> service.upload(
                UUID.randomUUID(), new MockMultipartFile("file", "lesson.pptx", null, pptxPackage()), "Lesson"));

        assertEquals("PDF_TEXT_REQUIRED", error.getCode());
        verify(storage, never()).put(any(), any(), any(), any(Long.class));
    }

    /** No args; synthetic PDF upload followed by late rollback must delete its object; assertion failure signals regression. */
    @Test
    void cleansObjectWhenTransactionRollsBackAfterSaveReturns() throws Exception {
        TransactionSynchronizationManager.initSynchronization();
        try {
            when(documents.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
            CourseMaterialDocument saved = service.upload(UUID.randomUUID(),
                    new MockMultipartFile("file", "lesson.pdf", "application/pdf", pdfWithText("Lesson")), "Lesson");
            verify(storage, never()).delete(any());

            TransactionSynchronizationManager.getSynchronizations().forEach(
                    synchronization -> synchronization.afterCompletion(TransactionSynchronization.STATUS_ROLLED_BACK));

            verify(storage).delete(saved.getStorageKey());
        } finally {
            TransactionSynchronizationManager.clearSynchronization();
        }
    }

    /** Args: committed/unknown Spring status; synthetic upload keeps its object; output void, assertion on regression. */
    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.ValueSource(ints = {TransactionSynchronization.STATUS_COMMITTED, TransactionSynchronization.STATUS_UNKNOWN})
    void retainsObjectUnlessRollbackIsConfirmed(int completionStatus) throws Exception {
        TransactionSynchronizationManager.initSynchronization();
        try {
            when(documents.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
            service.upload(UUID.randomUUID(),
                    new MockMultipartFile("file", "lesson.pdf", "application/pdf", pdfWithText("Lesson")), "Lesson");
            TransactionSynchronizationManager.getSynchronizations().forEach(
                    synchronization -> synchronization.afterCompletion(completionStatus));
            verify(storage, never()).delete(any());
        } finally {
            TransactionSynchronizationManager.clearSynchronization();
        }
    }

    /** No args; failed DB write and failed cleanup preserve original DB exception. Output void; synthetic storage only. */
    @Test
    void cleanupFailureDoesNotReplaceDatabaseFailure() throws Exception {
        RuntimeException databaseError = new IllegalStateException("Synthetic database failure");
        when(documents.save(any())).thenThrow(databaseError);
        doThrow(new IllegalStateException("Synthetic storage failure")).when(storage).delete(any());
        MockMultipartFile file = new MockMultipartFile("file", "lesson.pdf", "application/pdf", pdfWithText("Lesson"));

        RuntimeException actual = assertThrows(RuntimeException.class,
                () -> service.upload(UUID.randomUUID(), file, "Lesson"));

        assertSame(databaseError, actual);
        verify(storage).delete(any());
    }

    private static byte[] pdfWithText(String text) throws Exception {
        try (PDDocument document = new PDDocument(); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            document.addPage(new PDPage());
            if (!text.isBlank()) {
                try (PDPageContentStream stream = new PDPageContentStream(document, document.getPage(0))) {
                    stream.beginText();
                    stream.setFont(new PDType1Font(Standard14Fonts.FontName.HELVETICA), 12);
                    stream.newLineAtOffset(40, 700);
                    stream.showText(text);
                    stream.endText();
                }
            }
            document.save(output);
            return output.toByteArray();
        }
    }

    /** Builds the minimum synthetic OOXML package required by the upload boundary. */
    private static byte[] pptxPackage() throws Exception {
        try (ByteArrayOutputStream output = new ByteArrayOutputStream();
             ZipOutputStream zip = new ZipOutputStream(output)) {
            zip.putNextEntry(new ZipEntry("[Content_Types].xml"));
            zip.write("<Types/>".getBytes(StandardCharsets.UTF_8));
            zip.closeEntry();
            zip.putNextEntry(new ZipEntry("ppt/presentation.xml"));
            zip.write("<p:presentation xmlns:p=\"urn:test\"/>".getBytes(StandardCharsets.UTF_8));
            zip.closeEntry();
            zip.finish();
            return output.toByteArray();
        }
    }
}
