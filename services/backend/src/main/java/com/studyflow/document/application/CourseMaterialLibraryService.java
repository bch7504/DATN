package com.studyflow.document.application;

import com.studyflow.courseoffering.domain.CourseOffering;
import com.studyflow.courseoffering.domain.CourseOfferingRepository;
import com.studyflow.courseoffering.domain.CourseOfferingStatus;
import com.studyflow.document.api.TeacherDocumentResponse;
import com.studyflow.document.api.TutorSourcesResponse;
import com.studyflow.document.domain.CourseMaterialDocument;
import com.studyflow.document.domain.CourseMaterialDocumentRepository;
import com.studyflow.document.domain.CourseMaterialTutorSourceLink;
import com.studyflow.document.domain.CourseMaterialTutorSourceLinkRepository;
import com.studyflow.document.domain.CourseMaterialType;
import com.studyflow.enrollment.domain.CourseEnrollmentRepository;
import com.studyflow.enrollment.domain.EnrollmentStatus;
import com.studyflow.common.exception.ApiException;
import com.studyflow.common.exception.ForbiddenException;
import com.studyflow.common.exception.ResourceNotFoundException;
import com.studyflow.common.exception.ValidationException;
import com.studyflow.integration.document.PresentationConversionException;
import com.studyflow.integration.document.PresentationToPdfConverter;
import com.studyflow.integration.storage.AssignmentAttachmentStorage;
import com.studyflow.notification.application.port.NotificationStore;
import com.studyflow.notification.domain.NotificationType;
import com.studyflow.publication.domain.DocumentPublication;
import com.studyflow.publication.domain.DocumentPublicationRepository;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.awt.image.BufferedImage;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.HashMap;
import java.util.Set;
import java.util.UUID;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import javax.imageio.ImageIO;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import com.studyflow.common.pdf.BoundedPdfRenderer;
import org.apache.pdfbox.text.PDFTextStripper;
import org.apache.pdfbox.text.TextPosition;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;

/**
 * Owns Course Material upload, publication, and student access decisions.
 * Contract: methods receive authenticated IDs and bounded multipart/request data; outputs are
 * safe metadata or authorized streams; errors are documented per method and no storage key is public.
 */
@Service
public class CourseMaterialLibraryService {
    private static final long MAX_BYTES = 20L * 1024 * 1024;
    private final CourseMaterialDocumentRepository documents;
    private final DocumentPublicationRepository publications;
    private final CourseMaterialTutorSourceLinkRepository tutorSourceLinks;
    private final CourseOfferingRepository offerings;
    private final CourseEnrollmentRepository enrollments;
    private final ObjectProvider<AssignmentAttachmentStorage> storageProvider;
    private final ObjectProvider<PresentationToPdfConverter> converterProvider;
    private final TeacherResourceLibraryService resourceLibraries;
    private final NotificationStore notifications;
    private final Clock clock;

    public CourseMaterialLibraryService(CourseMaterialDocumentRepository documents,
                                        DocumentPublicationRepository publications,
                                        CourseMaterialTutorSourceLinkRepository tutorSourceLinks,
                                        CourseOfferingRepository offerings,
                                        CourseEnrollmentRepository enrollments,
                                        ObjectProvider<AssignmentAttachmentStorage> storageProvider,
                                        ObjectProvider<PresentationToPdfConverter> converterProvider,
                                        TeacherResourceLibraryService resourceLibraries,
                                        NotificationStore notifications,
                                        Clock clock) {
        this.documents = documents;
        this.publications = publications;
        this.tutorSourceLinks = tutorSourceLinks;
        this.offerings = offerings;
        this.enrollments = enrollments;
        this.storageProvider = storageProvider;
        this.converterProvider = converterProvider;
        this.resourceLibraries = resourceLibraries;
        this.notifications = notifications;
        this.clock = clock;
    }

    /**
     * Args: authenticated Teacher, primary PDF/PPTX, title, SLIDE_PDF|REFERENCE_PDF,
     * optional owned library and 0..10 PDF supporting files (default empty).
     * Input: total uploaded bytes <=20 MiB; only slides may have supporting files.
     * Output: primary PDF metadata; atomically stores/indexes each supporting PDF and
     * binds it to this slide at upload time. All files use the same private library.
     * Errors: 422 invalid bundle/type/support PDF, 413 total size, plus primary upload errors.
     * Transaction rollback triggers existing private-object cleanup for each stored file.
     */
    @Transactional
    public CourseMaterialDocument uploadBundle(UUID teacherId, MultipartFile file, String title,
                                               String materialType, UUID libraryId,
                                               List<MultipartFile> supportingFiles) {
        CourseMaterialType primaryType;
        try {
            primaryType = CourseMaterialType.parse(materialType);
        } catch (IllegalArgumentException exception) {
            throw new ValidationException("INVALID_MATERIAL_TYPE", "Loại tài liệu phải là SLIDE_PDF hoặc REFERENCE_PDF.");
        }
        if (supportingFiles != null && supportingFiles.stream().anyMatch(java.util.Objects::isNull)) {
            throw new ValidationException("INVALID_SUPPORTING_FILES", "Giáo trình đính kèm không hợp lệ.");
        }
        List<MultipartFile> supports = supportingFiles == null ? List.of() : List.copyOf(supportingFiles);
        if (supports.size() > 10 || primaryType == CourseMaterialType.SUPPORTING_PDF
                || (!supports.isEmpty() && primaryType != CourseMaterialType.SLIDE_PDF)) {
            throw new ValidationException("INVALID_SUPPORTING_FILES",
                    "Chỉ đính kèm tối đa 10 giáo trình PDF khi tải slide lên.");
        }
        long totalBytes = file == null ? 0 : file.getSize();
        for (MultipartFile support : supports) {
            String name = support.getOriginalFilename();
            if (support.isEmpty() || name == null || !name.toLowerCase(Locale.ROOT).endsWith(".pdf")) {
                throw new ValidationException("INVALID_SUPPORTING_FILES", "Giáo trình đính kèm phải là PDF không rỗng.");
            }
            totalBytes += support.getSize();
        }
        if (totalBytes > MAX_BYTES) {
            throw new ApiException(HttpStatus.PAYLOAD_TOO_LARGE, "FILE_TOO_LARGE",
                    "Tổng slide và giáo trình đính kèm không được vượt quá 20 MB.");
        }
        CourseMaterialDocument primary = upload(teacherId, file, title, primaryType.name(), libraryId);
        List<CourseMaterialTutorSourceLink> links = new ArrayList<>();
        for (MultipartFile support : supports) {
            String name = support.getOriginalFilename();
            String supportTitle = name.substring(0, name.length() - 4);
            if (supportTitle.length() > 200) supportTitle = supportTitle.substring(0, 200);
            CourseMaterialDocument saved = upload(teacherId, support, supportTitle,
                    CourseMaterialType.SUPPORTING_PDF.name(), libraryId);
            links.add(new CourseMaterialTutorSourceLink(UUID.randomUUID(), null, primary.getId(),
                    saved.getId(), teacherId, clock.instant()));
        }
        if (!links.isEmpty()) tutorSourceLinks.saveAll(links);
        return primary;
    }

    /**
     * Args: authenticated teacherId, uploaded PDF/PPTX, and display title (1–200 chars).
     * Input: PDF/PPTX <=20 MiB; normalized PDF must have a readable text layer and at least one page.
     * Output: saved SLIDE_PDF metadata in PENDING_PROCESSING; compatibility overload for tests/callers.
     * Errors: 413 oversized, 415 invalid media/PPTX, 422 invalid/title/textless PDF,
     * 502 converter/storage failure, 503 converter/storage unavailable, 504 conversion timeout.
     * Side effect: stores a private object and inserts its metadata; confirmed transaction rollback
     * attempts object cleanup, including failures during commit. Cleanup failure never hides the DB error.
     */
    @Transactional
    public CourseMaterialDocument upload(UUID teacherId, MultipartFile file, String title) {
        return upload(teacherId, file, title, CourseMaterialType.SLIDE_PDF.name());
    }

    /**
     * Args: authenticated Teacher, PDF/PPTX, title and SLIDE_PDF|SUPPORTING_PDF|REFERENCE_PDF.
     * Input: bounded multipart upload; PPTX is converted internally and the source bytes are not stored.
     * Output: persisted metadata; SLIDE/SUPPORTING start PENDING_PROCESSING, REFERENCE starts READY.
     * Errors: validation/media/storage errors; REFERENCE_PDF never creates an AI job.
     */
    @Transactional
    public CourseMaterialDocument upload(UUID teacherId, MultipartFile file, String title, String materialType) {
        return upload(teacherId, file, title, materialType, null);
    }

    /**
     * Args: authenticated Teacher, PDF/PPTX, title, material type and optional owned library ID.
     * Input: bounded upload. Output: persisted PDF metadata filed into the selected library, or the Teacher's
     * DEFAULT “Tài liệu tải lên” library when libraryId is absent. Errors: upload errors plus 404 foreign library.
     */
    @Transactional
    public CourseMaterialDocument upload(UUID teacherId, MultipartFile file, String title,
                                         String materialType, UUID libraryId) {
        CourseMaterialType parsedMaterialType;
        try {
            parsedMaterialType = CourseMaterialType.parse(materialType);
        } catch (IllegalArgumentException exception) {
            throw new ValidationException("INVALID_MATERIAL_TYPE",
                    "Loại học liệu phải là SLIDE_PDF, SUPPORTING_PDF hoặc REFERENCE_PDF.");
        }
        if (file == null || file.isEmpty()) throw new ValidationException("INVALID_FILE", "Vui lòng chọn tệp PDF hoặc PPTX.");
        if (file.getSize() > MAX_BYTES) throw new ApiException(HttpStatus.PAYLOAD_TOO_LARGE, "FILE_TOO_LARGE", "Tệp vượt giới hạn 20 MB.");
        String originalName = file.getOriginalFilename() == null ? "" : file.getOriginalFilename().trim();
        String lowerName = originalName.toLowerCase(Locale.ROOT);
        boolean pptx = lowerName.endsWith(".pptx");
        if (!pptx && !lowerName.endsWith(".pdf")) {
            throw new ApiException(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "UNSUPPORTED_MEDIA_TYPE", "Chỉ nhận PDF hoặc PPTX.");
        }
        String cleanTitle = title == null ? "" : title.trim();
        if (cleanTitle.isEmpty() || cleanTitle.length() > 200) throw new ValidationException("INVALID_TITLE", "Tiêu đề phải có từ 1 đến 200 ký tự.");
        byte[] uploaded;
        try {
            uploaded = file.getBytes();
        } catch (IOException exception) {
            throw new ValidationException("INVALID_FILE", "Không thể đọc tệp tải lên.");
        }
        if (uploaded.length > MAX_BYTES) throw new ApiException(HttpStatus.PAYLOAD_TOO_LARGE, "FILE_TOO_LARGE", "Tệp vượt giới hạn 20 MB.");
        byte[] content = pptx ? convertPresentation(originalName, uploaded) : uploaded;
        int pageCount = validateNormalizedPdf(content);
        AssignmentAttachmentStorage storage = requireStorage();
        UUID id = UUID.randomUUID();
        String objectKey = "course-materials/" + teacherId + "/" + id + ".pdf";
        try {
            storage.put(objectKey, "application/pdf", new ByteArrayInputStream(content), content.length);
        } catch (IOException | RuntimeException exception) {
            throw new ApiException(HttpStatus.BAD_GATEWAY, "DOCUMENT_STORAGE_FAILED", "Không thể lưu tệp học liệu.");
        }
        boolean cleanupRegistered = registerRollbackCleanup(storage, objectKey);
        Instant now = clock.instant();
        CourseMaterialDocument document = new CourseMaterialDocument(id, teacherId,
                pptx ? normalizedPdfName(originalName) : sanitizeFileName(originalName),
                cleanTitle, objectKey, content.length, pageCount,
                parsedMaterialType, now);
        try {
            CourseMaterialDocument saved = documents.save(document);
            resourceLibraries.fileUploaded(teacherId, libraryId, saved.getId());
            notifications.createEventIfAbsent(teacherId, NotificationType.TEACHER_MATERIAL_UPLOADED,
                    "Đã tải học liệu PDF", "Học liệu “" + cleanTitle + "” đã được lưu vào kho riêng. Chọn lớp để công bố.",
                    "COURSE_MATERIAL", id, null, now, false);
            return saved;
        } catch (RuntimeException exception) {
            if (!cleanupRegistered) deleteAfterFailedUpload(storage, objectKey);
            throw exception;
        }
    }

    /**
     * Args: original PPTX name and bounded bytes. Input: Teacher Course Material upload.
     * Output: converted PDF bytes. Errors: 415 invalid OOXML, 502/503/504 converter failures, 413 output limit.
     */
    private byte[] convertPresentation(String originalName, byte[] uploaded) {
        validatePptxPackage(uploaded);
        PresentationToPdfConverter converter = converterProvider.getIfAvailable();
        if (converter == null) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "PPTX_CONVERTER_NOT_CONFIGURED",
                    "Dịch vụ chuyển PPTX sang PDF chưa được cấu hình.");
        }
        try {
            return converter.convert(sanitizeFileName(originalName), uploaded);
        } catch (PresentationConversionException exception) {
            throw switch (exception.reason()) {
                case OUTPUT_TOO_LARGE -> new ApiException(HttpStatus.PAYLOAD_TOO_LARGE,
                        "PPTX_OUTPUT_TOO_LARGE", "PDF sau chuyển đổi vượt giới hạn cho phép.");
                case TIMEOUT -> new ApiException(HttpStatus.GATEWAY_TIMEOUT,
                        "PPTX_CONVERSION_TIMEOUT", "Chuyển PPTX sang PDF quá thời gian cho phép.");
                case UNAVAILABLE -> new ApiException(HttpStatus.BAD_GATEWAY,
                        "PPTX_CONVERTER_UNAVAILABLE", "Không thể kết nối dịch vụ chuyển PPTX.");
                case FAILED -> new ApiException(HttpStatus.BAD_GATEWAY,
                        "PPTX_CONVERSION_FAILED", "Không thể chuyển PPTX sang PDF.");
            };
        }
    }

    /** Args: bounded upload bytes. Output: void for a valid PPTX OOXML package. Errors: 415 invalid package. */
    private static void validatePptxPackage(byte[] bytes) {
        if (bytes.length < 4 || bytes[0] != 'P' || bytes[1] != 'K') {
            throw new ApiException(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "INVALID_PPTX", "Tệp PPTX không hợp lệ.");
        }
        boolean contentTypes = false;
        boolean presentation = false;
        int entries = 0;
        try (ZipInputStream zip = new ZipInputStream(new ByteArrayInputStream(bytes))) {
            ZipEntry entry;
            while ((entry = zip.getNextEntry()) != null) {
                if (++entries > 10_000) {
                    throw new ApiException(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "INVALID_PPTX", "Tệp PPTX có cấu trúc không hợp lệ.");
                }
                contentTypes |= "[Content_Types].xml".equals(entry.getName());
                presentation |= "ppt/presentation.xml".equals(entry.getName());
                zip.closeEntry();
                if (contentTypes && presentation) break;
            }
        } catch (IOException exception) {
            throw new ApiException(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "INVALID_PPTX", "Tệp PPTX không hợp lệ.");
        }
        if (!contentTypes || !presentation) {
            throw new ApiException(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "INVALID_PPTX", "Tệp không phải bản trình chiếu PPTX hợp lệ.");
        }
    }

    /** Args: candidate normalized PDF bytes. Output: positive page count. Errors: 422 invalid/encrypted/textless PDF. */
    private static int validateNormalizedPdf(byte[] content) {
        if (content.length < 5 || content[0] != '%' || content[1] != 'P' || content[2] != 'D'
                || content[3] != 'F' || content[4] != '-') {
            throw new ValidationException("INVALID_PDF", "Tệp đầu ra không phải PDF hợp lệ.");
        }
        try (PDDocument pdf = Loader.loadPDF(content)) {
            int pageCount = pdf.getNumberOfPages();
            if (pageCount == 0 || new PDFTextStripper().getText(pdf).isBlank()) {
                throw new ValidationException("PDF_TEXT_REQUIRED", "PDF phải có lớp văn bản; không nhận tài liệu chỉ có ảnh.");
            }
            return pageCount;
        } catch (IOException exception) {
            throw new ValidationException("INVALID_PDF", "Không thể đọc PDF đầu ra hoặc tệp đang được bảo vệ bằng mật khẩu.");
        }
    }

    /**
     * Args: configured storage and the new private object key, both required. Input: successful upload.
     * Output: true if rollback cleanup is registered, false outside a Spring transaction. Errors: none
     * during cleanup. Unknown completion leaves the object intact to avoid deleting committed data.
     */
    private static boolean registerRollbackCleanup(AssignmentAttachmentStorage storage, String objectKey) {
        if (!TransactionSynchronizationManager.isSynchronizationActive()) return false;
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            /** Args: Spring completion status. Output: void; deletes only after confirmed rollback. Errors: contained. */
            @Override
            public void afterCompletion(int status) {
                if (status == TransactionSynchronization.STATUS_ROLLED_BACK) {
                    deleteAfterFailedUpload(storage, objectKey);
                }
            }
        });
        return true;
    }

    /** Args: required storage/key of failed upload. Output: void, best-effort deletion. Errors: contained, no sensitive logging. */
    private static void deleteAfterFailedUpload(AssignmentAttachmentStorage storage, String objectKey) {
        try {
            storage.delete(objectKey);
        } catch (RuntimeException ignored) {
            org.slf4j.LoggerFactory.getLogger(CourseMaterialLibraryService.class)
                    .warn("Course material rollback cleanup failed; object reconciliation required.");
        }
    }

    /** Args: authenticated teacherId. Input: none. Output: owned non-deleted documents with active publications. Errors: storage-independent repository failure. */
    @Transactional(readOnly = true)
    public List<TeacherDocumentResponse> listTeacher(UUID teacherId) {
        List<CourseMaterialDocument> owned = documents
                .findByOwnerIdAndDocumentScopeAndDeletedAtIsNullOrderByCreatedAtDesc(teacherId, "COURSE_MATERIAL");
        if (owned.isEmpty()) return List.of();
        Set<UUID> documentIds = owned.stream().map(CourseMaterialDocument::getId)
                .collect(java.util.stream.Collectors.toSet());
        List<DocumentPublication> active = publications.findByDocumentIdInAndStatus(documentIds, "PUBLISHED");
        Map<UUID, List<DocumentPublication>> byDocument = active.stream()
                .collect(java.util.stream.Collectors.groupingBy(DocumentPublication::getDocumentId));
        Map<UUID, CourseOffering> byOffering = new HashMap<>();
        if (!active.isEmpty()) {
            Set<UUID> offeringIds = active.stream().map(DocumentPublication::getCourseOfferingId)
                    .collect(java.util.stream.Collectors.toSet());
            offerings.findAllById(offeringIds).forEach(offering -> byOffering.put(offering.getId(), offering));
        }
        return owned.stream().map(document -> response(document,
                byDocument.getOrDefault(document.getId(), List.of()), byOffering)).toList();
    }

    /**
     * Args: authenticated teacherId, documentId, required selected offering IDs (0–100, no nulls/duplicates).
     * Input: every target offering must be active and owned by this teacher. Output: void.
     * Errors: 403 non-owner, 404 missing document/offering, 409 inactive offering or attached PDF not READY,
     * 422 invalid selection. Ready upload attachments are also published to each selected class.
     * Side effect: validates all targets before updates; publishes selected classes and revokes omitted
     * classes. Repeating an unchanged selection preserves the original publication timestamp.
     */
    @Transactional
    public void setPublications(UUID teacherId, UUID documentId, List<UUID> selectedOfferingIds) {
        CourseMaterialDocument document = requireOwned(teacherId, documentId);
        if (!"READY".equals(document.getProcessingStatus())) {
            throw new ApiException(HttpStatus.CONFLICT, "DOCUMENT_NOT_READY",
                    "Học liệu chưa sẵn sàng để công bố.");
        }
        if (selectedOfferingIds == null || selectedOfferingIds.size() > 100 || selectedOfferingIds.stream().anyMatch(java.util.Objects::isNull)) {
            throw new ValidationException("INVALID_OFFERING_SELECTION", "Danh sách lớp phải có tối đa 100 mã lớp hợp lệ.");
        }
        List<UUID> ids = new ArrayList<>(new LinkedHashSet<>(selectedOfferingIds));
        if (ids.size() != selectedOfferingIds.size()) {
            throw new ValidationException("DUPLICATE_OFFERING", "Không được chọn trùng lớp học phần.");
        }
        Instant now = clock.instant();
        for (UUID offeringId : ids) {
            CourseOffering offering = offerings.findById(offeringId).orElseThrow(() -> new ResourceNotFoundException("COURSE_NOT_FOUND", "Không tìm thấy lớp học phần."));
            if (!offering.isOwnedBy(teacherId)) throw new ForbiddenException("FORBIDDEN", "Bạn không sở hữu lớp học phần đã chọn.");
            if (offering.getStatus() != CourseOfferingStatus.ACTIVE) throw new ApiException(HttpStatus.CONFLICT, "COURSE_NOT_ACTIVE", "Chỉ công bố vào lớp đang hoạt động.");
        }
        List<CourseMaterialDocument> attached = ids.isEmpty() ? List.of() : tutorSourceLinks
                .findByPrimaryDocumentIdAndCourseOfferingIdIsNullOrderByCreatedAtAsc(documentId).stream()
                .map(link -> requireOwned(teacherId, link.getSupportingDocumentId()))
                .toList();
        if (attached.stream().anyMatch(source -> !source.isSupportingPdf()
                || !"READY".equals(source.getProcessingStatus()))) {
            throw new ApiException(HttpStatus.CONFLICT, "SUPPORTING_DOCUMENT_NOT_READY",
                    "Giáo trình đính kèm chưa sẵn sàng. Vui lòng chờ xử lý xong trước khi công bố slide.");
        }
        for (UUID offeringId : ids) {
            var existingPublication = publications.findByDocumentIdAndCourseOfferingId(documentId, offeringId);
            DocumentPublication publication = existingPublication
                    .orElseGet(() -> new DocumentPublication(UUID.randomUUID(), documentId, offeringId, teacherId, now));
            boolean newlyPublished = existingPublication
                    .map(existing -> !"PUBLISHED".equals(existing.getStatus())).orElse(true);
            if (!"PUBLISHED".equals(publication.getStatus())) publication.publish(teacherId, now);
            publications.save(publication);
            if (newlyPublished) notifyPublication(teacherId, document, offeringId, publication, now);
            for (CourseMaterialDocument support : attached) {
                var oldSupport = publications.findByDocumentIdAndCourseOfferingId(support.getId(), offeringId);
                DocumentPublication supportPublication = oldSupport.orElseGet(() -> new DocumentPublication(
                        UUID.randomUUID(), support.getId(), offeringId, teacherId, now));
                boolean publishSupport = oldSupport.map(item -> !"PUBLISHED".equals(item.getStatus())).orElse(true);
                if (publishSupport) supportPublication.publish(teacherId, now);
                publications.save(supportPublication);
                if (publishSupport) notifyPublication(teacherId, support, offeringId, supportPublication, now);
            }
        }
        publications.findByDocumentIdAndStatus(documentId, "PUBLISHED").stream()
                .filter(publication -> !ids.contains(publication.getCourseOfferingId()))
                .forEach(publication -> revokeAndNotify(teacherId, document, publication, now));
    }

    /**
     * Args: authenticated teacherId, owned documentId and offeringId. Input: existing publication.
     * Output: void. Errors: 403 non-owner, 404 missing document/offering/publication.
     * Side effect: marks publication REVOKED so new Student access is denied immediately.
     */
    @Transactional
    public void revokePublication(UUID teacherId, UUID documentId, UUID offeringId) {
        CourseMaterialDocument document = requireOwned(teacherId, documentId);
        DocumentPublication publication = publications.findByDocumentIdAndCourseOfferingId(documentId, offeringId)
                .orElseThrow(() -> new ResourceNotFoundException("PUBLICATION_NOT_FOUND", "Không tìm thấy lượt công bố."));
        if ("PUBLISHED".equals(publication.getStatus())) {
            revokeAndNotify(teacherId, document, publication, clock.instant());
        }
    }

    /**
     * Args: authenticated Teacher UUID and owned PDF UUID.
     * Input: FAILED indexed material whose download URL failed; original bytes remain stored.
     * Output: void; schedules the same PDF version again without upload or duplicate content.
     * Errors: 404 unknown/non-owner PDF; 409 INDEX_RETRY_NOT_ALLOWED for other failures/states.
     */
    @Transactional
    public void retryIndexing(UUID teacherId, UUID documentId) {
        CourseMaterialDocument document = requireOwned(teacherId, documentId);
        if (!"FAILED".equals(document.getProcessingStatus())
                || !"DOCUMENT_DOWNLOAD_FAILED".equals(document.getAiErrorCode())) {
            throw new ApiException(HttpStatus.CONFLICT, "INDEX_RETRY_NOT_ALLOWED",
                    "Chỉ thử lại khi xử lý tệp thất bại do tải tài liệu. Vui lòng kiểm tra trạng thái hiện tại.");
        }
        document.retryDownloadIndex(clock.instant());
    }

    /** Args: authenticated owner, document UUID and title (1..200 chars after trimming).
     * Input: active Teacher-owned document. Output: void; changes display title in all views.
     * Errors: 403/404 ownership, 422 INVALID_TITLE. Bytes/version/index/publication stay unchanged. */
    @Transactional
    public void rename(UUID teacherId, UUID documentId, String title) {
        CourseMaterialDocument document = requireOwned(teacherId, documentId);
        if (title == null || title.isBlank() || title.strip().length() > 200) {
            throw new ValidationException("INVALID_TITLE", "Tên tài liệu phải có từ 1 đến 200 ký tự.");
        }
        document.renameDisplayName(title.strip(), clock.instant());
    }

    /**
     * Args: authenticated Teacher, primary slide and owned Course Offering.
     * Input: existing Teacher-owned slide configuration. Output: currently configured support PDFs.
     * Errors: 403 non-owner, 404 missing resource, 409 when primary is not a slide.
     */
    @Transactional(readOnly = true)
    public TutorSourcesResponse listTutorSources(UUID teacherId, UUID primaryDocumentId, UUID offeringId) {
        CourseMaterialDocument primary = requireTutorPrimary(teacherId, primaryDocumentId, offeringId);
        List<TutorSourcesResponse.Source> sources = tutorSourceLinks
                .findByPrimaryDocumentIdAndCourseOfferingIdIsNullOrderByCreatedAtAsc(primaryDocumentId)
                .stream()
                .map(link -> documents.findByIdAndDeletedAtIsNull(link.getSupportingDocumentId()).orElse(null))
                .filter(java.util.Objects::nonNull)
                .map(document -> new TutorSourcesResponse.Source(document.getId(), document.getDisplayName(),
                        document.getDocumentVersion(), document.getPageCount()))
                .toList();
        return new TutorSourcesResponse(primary.getId(), offeringId, sources);
    }

    /** Validate primary slide ownership, class ownership, readiness and active publication. */
    private CourseMaterialDocument requireTutorPrimary(UUID teacherId, UUID primaryDocumentId, UUID offeringId) {
        CourseMaterialDocument primary = requireOwned(teacherId, primaryDocumentId);
        if (!primary.isSlidePdf()) {
            throw new ApiException(HttpStatus.CONFLICT, "MATERIAL_NOT_TUTORABLE",
                    "Chỉ SLIDE_PDF được dùng làm tài liệu chính của AI Tutor.");
        }
        if (!"READY".equals(primary.getProcessingStatus())) {
            throw new ApiException(HttpStatus.CONFLICT, "DOCUMENT_NOT_READY", "Slide chưa sẵn sàng.");
        }
        CourseOffering offering = offerings.findById(offeringId)
                .orElseThrow(() -> new ResourceNotFoundException("COURSE_NOT_FOUND", "Không tìm thấy lớp học phần."));
        if (!offering.isOwnedBy(teacherId)) {
            throw new ForbiddenException("FORBIDDEN", "Bạn không sở hữu lớp học phần đã chọn.");
        }
        requireActivePublication(primaryDocumentId, offeringId);
        return primary;
    }

    /** Require one active publication without exposing publication metadata. */
    private void requireActivePublication(UUID documentId, UUID offeringId) {
        DocumentPublication publication = publications.findByDocumentIdAndCourseOfferingId(documentId, offeringId)
                .orElseThrow(() -> new ResourceNotFoundException("PUBLICATION_NOT_FOUND",
                        "Tài liệu chưa được công bố trong lớp học phần."));
        if (!"PUBLISHED".equals(publication.getStatus())) {
            throw new ApiException(HttpStatus.CONFLICT, "PUBLICATION_NOT_ACTIVE",
                    "Tài liệu không còn được công bố trong lớp học phần.");
        }
    }

    /**
     * Args: owner, owned PDF, class and active publication with event time. Input: newly published class.
     * Output: void; adds one owner notice and notices/email for currently approved Students.
     * Errors: persistence failure rolls back publication and all notices.
     */
    private void notifyPublication(UUID teacherId, CourseMaterialDocument document, UUID offeringId,
                                   DocumentPublication publication, Instant now) {
        UUID eventId = publicationEventId(publication, "published");
        String title = document.getDisplayName();
        notifications.createEventIfAbsent(teacherId, NotificationType.TEACHER_MATERIAL_PUBLISHED,
                "Đã công bố học liệu", "Học liệu “" + title + "” đã được công bố vào lớp.",
                "DOCUMENT_PUBLICATION", eventId, null, now, false);
        for (var enrollment : enrollments.findByCourseOfferingIdAndStatus(offeringId, EnrollmentStatus.APPROVED)) {
            notifications.createEventIfAbsent(enrollment.getStudentId(), NotificationType.STUDENT_MATERIAL_PUBLISHED,
                    "Học liệu mới", "Giảng viên đã công bố học liệu “" + title + "” trong lớp của bạn.",
                    "DOCUMENT_PUBLICATION", eventId, null, now, true);
        }
    }

    /** Args: owner/PDF/active publication and time. Input: currently visible class. Output: void; revokes and notifies approved users. Errors: persistence rollback. */
    private void revokeAndNotify(UUID teacherId, CourseMaterialDocument document,
                                 DocumentPublication publication, Instant now) {
        publication.revoke(now);
        publications.save(publication);
        UUID eventId = publicationEventId(publication, "revoked:" + now);
        notifications.createEventIfAbsent(teacherId, NotificationType.TEACHER_MATERIAL_REVOKED,
                "Đã thu hồi học liệu", "Học liệu “" + document.getDisplayName() + "” đã được thu hồi khỏi lớp.",
                "DOCUMENT_PUBLICATION", eventId, null, now, false);
        for (var enrollment : enrollments.findByCourseOfferingIdAndStatus(
                publication.getCourseOfferingId(), EnrollmentStatus.APPROVED)) {
            notifications.createEventIfAbsent(enrollment.getStudentId(), NotificationType.STUDENT_MATERIAL_REVOKED,
                    "Học liệu đã thu hồi", "Học liệu “" + document.getDisplayName() + "” không còn được công bố trong lớp.",
                    "DOCUMENT_PUBLICATION", eventId, null, now, true);
        }
    }

    /** Args: publication and event discriminator. Input: persisted publication lifecycle. Output: stable UUID for one event; errors: none. */
    private static UUID publicationEventId(DocumentPublication publication, String event) {
        return UUID.nameUUIDFromBytes((publication.getId() + ":" + publication.getPublishedAt() + ":" + event)
                .getBytes(StandardCharsets.UTF_8));
    }

    /**
     * Args: authenticated studentId and optional offeringId. Input: the requested class, if present,
     * must have an APPROVED enrollment. Output: only PDFs published to the student's approved classes.
     * Errors: 403 enrollment required; 404 unknown class. Side effect: none.
     */
    @Transactional(readOnly = true)
    public List<TeacherDocumentResponse> listStudent(UUID studentId, UUID offeringId) {
        Set<UUID> approvedOfferingIds = new LinkedHashSet<>(enrollments
                .findByStudentIdAndStatus(studentId, EnrollmentStatus.APPROVED).stream()
                .map(enrollment -> enrollment.getCourseOfferingId()).toList());
        if (offeringId != null) {
            CourseOffering offering = offerings.findById(offeringId).orElseThrow(() -> new ResourceNotFoundException("COURSE_NOT_FOUND", "Không tìm thấy lớp học phần."));
            if (!approvedOfferingIds.contains(offeringId)) throw new ForbiddenException("ENROLLMENT_REQUIRED", "Bạn chưa được duyệt vào lớp học phần này.");
            approvedOfferingIds = Set.of(offeringId);
        }
        if (approvedOfferingIds.isEmpty()) return List.of();
        Set<UUID> allowedOfferingIds = approvedOfferingIds;
        List<TeacherDocumentResponse> results = new ArrayList<>();
        for (UUID id : allowedOfferingIds) {
            CourseOffering offering = offerings.findById(id).orElse(null);
            if (offering == null || offering.getStatus() == CourseOfferingStatus.LOCKED) continue;
            for (DocumentPublication publication : publications.findByCourseOfferingIdAndStatus(id, "PUBLISHED")) {
                documents.findByIdAndDeletedAtIsNull(publication.getDocumentId())
                        .ifPresent(document -> results.add(response(document, List.of(publication))));
            }
        }
        return results.stream().collect(java.util.stream.Collectors.toMap(TeacherDocumentResponse::id, item -> item, (first, next) -> {
            List<TeacherDocumentResponse.PublishedOffering> combined = new ArrayList<>(first.publishedOfferings());
            combined.addAll(next.publishedOfferings());
            return new TeacherDocumentResponse(first.id(), first.title(), first.fileName(), first.fileType(),
                    first.materialType(), first.fileSize(), first.status(), first.totalPages(), combined,
                    first.createdAt());
        }, java.util.LinkedHashMap::new)).values().stream().toList();
    }

    /** Args: authenticated teacherId and documentId. Output: file stream owned by that Teacher. Errors: 403/404/503. Side effect: none. */
    @Transactional(readOnly = true)
    public Download downloadForTeacher(UUID teacherId, UUID documentId) {
        return download(requireOwned(teacherId, documentId));
    }

    /** Args: authenticated studentId and documentId. Output: file stream only if an active publication is in an approved class. Errors: 403/404/503. Side effect: none. */
    @Transactional(readOnly = true)
    public Download downloadForStudent(UUID studentId, UUID documentId) {
        CourseMaterialDocument document = documents.findByIdAndDeletedAtIsNull(documentId)
                .orElseThrow(() -> new ResourceNotFoundException("DOCUMENT_NOT_FOUND", "Không tìm thấy học liệu."));
        if (document.isSlidePdf()) {
            throw new ApiException(HttpStatus.CONFLICT, "SLIDE_DOWNLOAD_NOT_ALLOWED",
                    "Slide chỉ được xem trong trình xem của hệ thống, không hỗ trợ tải xuống.");
        }
        Set<UUID> approved = new LinkedHashSet<>(enrollments.findByStudentIdAndStatus(studentId, EnrollmentStatus.APPROVED)
                .stream().map(item -> item.getCourseOfferingId()).toList());
        boolean allowed = publications.findByDocumentIdAndStatus(documentId, "PUBLISHED").stream()
                .map(item -> offerings.findById(item.getCourseOfferingId()).orElse(null))
                .anyMatch(offering -> offering != null && approved.contains(offering.getId()) && offering.getStatus() != CourseOfferingStatus.LOCKED);
        if (!allowed) throw new ForbiddenException("ENROLLMENT_REQUIRED", "Bạn không có quyền xem tài liệu này.");
        return download(document);
    }

    /**
     * Args: authenticated studentId, SLIDE_PDF documentId and required 1-based pageNumber.
     * Input: READY slide PDF published to one ACTIVE Course Offering where the Student has APPROVED enrollment.
     * Output: one PNG slide image plus its page number and total slide count; no source PDF or storage key is exposed.
     * Errors: 403 unauthorized scope, 404 missing document, 409 non-slide/non-ready material,
     * 422 page outside the PDF, 502 unreadable/render failure, 503 storage unavailable. Side effect: none.
     */
    @Transactional(readOnly = true)
    public SlideImage renderStudentSlide(UUID studentId, UUID documentId, int pageNumber) {
        TutorScope scope = authorizeTutor(studentId, documentId, pageNumber);
        CourseMaterialDocument document = documents.findByIdAndDeletedAtIsNull(scope.documentId())
                .orElseThrow(() -> new ResourceNotFoundException("DOCUMENT_NOT_FOUND", "Không tìm thấy học liệu."));
        try (InputStream input = requireStorage().get(document.getStorageKey());
             PDDocument pdf = Loader.loadPDF(input.readAllBytes());
             ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            if (pageNumber > pdf.getNumberOfPages()) {
                throw new ValidationException("INVALID_PAGE", "Trang tài liệu không hợp lệ.");
            }
            BufferedImage image = BoundedPdfRenderer.render(pdf, pageNumber - 1, 144);
            if (!ImageIO.write(image, "png", output)) {
                throw new IOException("No PNG writer is available");
            }
            return new SlideImage(output.toByteArray(), pageNumber, pdf.getNumberOfPages());
        } catch (ValidationException exception) {
            throw exception;
        } catch (IOException | RuntimeException exception) {
            if (exception instanceof ApiException apiException) throw apiException;
            throw new ApiException(HttpStatus.BAD_GATEWAY, "SLIDE_RENDER_FAILED",
                    "Không thể hiển thị trang slide. Vui lòng thử lại.");
        }
    }

    /**
     * Args: authenticated studentId, SLIDE_PDF documentId and required 1-based pageNumber.
     * Input: the same READY, published and enrollment-authorized slide scope used by the image Viewer.
     * Output: page dimensions and positioned text runs used only to provide browser text selection.
     * Errors: 403 unauthorized scope, 404 missing document, 409 non-slide/non-ready material,
     * 422 invalid page, 502 extraction failure, 503 storage unavailable. Side effect: none.
     */
    @Transactional(readOnly = true)
    public SlideTextLayer extractStudentSlideText(UUID studentId, UUID documentId, int pageNumber) {
        TutorScope scope = authorizeTutor(studentId, documentId, pageNumber);
        CourseMaterialDocument document = documents.findByIdAndDeletedAtIsNull(scope.documentId())
                .orElseThrow(() -> new ResourceNotFoundException("DOCUMENT_NOT_FOUND", "Không tìm thấy học liệu."));
        try (InputStream input = requireStorage().get(document.getStorageKey());
             PDDocument pdf = Loader.loadPDF(input.readAllBytes())) {
            var page = pdf.getPage(pageNumber - 1);
            float pageWidth = page.getCropBox().getWidth();
            float pageHeight = page.getCropBox().getHeight();
            if (Math.floorMod(page.getRotation(), 180) != 0) {
                float swap = pageWidth;
                pageWidth = pageHeight;
                pageHeight = swap;
            }
            List<SlideTextItem> items = new ArrayList<>();
            PDFTextStripper stripper = new PDFTextStripper() {
                @Override
                protected void writeString(String text, List<TextPosition> positions) throws IOException {
                    if (text == null || text.isBlank() || positions == null || positions.isEmpty()
                            || items.size() >= 1000) return;
                    float left = Float.MAX_VALUE;
                    float top = Float.MAX_VALUE;
                    float right = 0;
                    float bottom = 0;
                    for (TextPosition position : positions) {
                        float x = position.getXDirAdj();
                        float height = Math.max(1f, position.getHeightDir());
                        float y = position.getYDirAdj() - height;
                        left = Math.min(left, x);
                        top = Math.min(top, y);
                        right = Math.max(right, x + Math.max(1f, position.getWidthDirAdj()));
                        bottom = Math.max(bottom, y + height);
                    }
                    if (left != Float.MAX_VALUE && right > left && bottom > top) {
                        items.add(new SlideTextItem(text, left, Math.max(0, top),
                                right - left, bottom - top));
                    }
                }
            };
            stripper.setStartPage(pageNumber);
            stripper.setEndPage(pageNumber);
            stripper.setSortByPosition(true);
            stripper.getText(pdf);
            return new SlideTextLayer(pageNumber, pageWidth, pageHeight, List.copyOf(items));
        } catch (IOException | RuntimeException exception) {
            if (exception instanceof ApiException apiException) throw apiException;
            throw new ApiException(HttpStatus.BAD_GATEWAY, "SLIDE_TEXT_EXTRACTION_FAILED",
                    "Không thể tạo lớp chữ cho slide. Vui lòng thử lại.");
        }
    }

    /**
     * Args: authenticated Student, published document and 1-based current page.
     * Input: an existing READY PDF with an active publication in one APPROVED, non-locked class.
     * Output: immutable minimum scope for Course Material Tutor. Errors: 403 missing access,
     * 404 missing PDF, 409 non-ready PDF, 422 page outside the original document.
     */
    @Transactional(readOnly = true)
    public TutorScope authorizeTutor(UUID studentId, UUID documentId, int pageNumber) {
        TutorScope scope = authorizePage(studentId, documentId, pageNumber);
        if (offerings.findById(scope.courseOfferingId())
                .map(offering -> offering.getStatus() != CourseOfferingStatus.ACTIVE).orElse(true)) {
            throw new ForbiddenException("ENROLLMENT_REQUIRED", "Lớp học phần không còn hoạt động để hỏi đáp.");
        }
        List<TutorSourceScope> supportSources = tutorSourceLinks
                .findByPrimaryDocumentIdAndCourseOfferingIdIsNullOrderByCreatedAtAsc(scope.documentId()).stream()
                .map(link -> documents.findByIdAndDeletedAtIsNull(link.getSupportingDocumentId()).orElse(null))
                .filter(java.util.Objects::nonNull)
                .filter(CourseMaterialDocument::isSupportingPdf)
                .filter(document -> "READY".equals(document.getProcessingStatus()))
                .filter(document -> publications.findByDocumentIdAndCourseOfferingId(
                                document.getId(), scope.courseOfferingId())
                        .map(publication -> "PUBLISHED".equals(publication.getStatus())).orElse(false))
                .limit(10)
                .map(document -> new TutorSourceScope(document.getId(), document.getDocumentVersion(),
                        document.getOwnerId(), document.getDisplayName(), document.getPageCount(), "SUPPORTING"))
                .toList();
        return new TutorScope(scope.documentId(), scope.documentVersion(), scope.ownerId(),
                scope.documentName(), scope.pageCount(), scope.courseOfferingId(), supportSources);
    }

    /**
     * Args: authenticated Student, primary slide UUID and positive current page.
     * Input: scope being checked after an external AI call.
     * Output: current authorized Tutor scope from a fresh read-only transaction.
     * Errors: the same enrollment/publication/readiness errors as authorizeTutor.
     */
    @Transactional(readOnly = true, propagation = org.springframework.transaction.annotation.Propagation.REQUIRES_NEW)
    public TutorScope reauthorizeTutor(UUID studentId, UUID documentId, int pageNumber) {
        return authorizeTutor(studentId, documentId, pageNumber);
    }

    /**
     * Args: authenticated studentId, course-material documentId and 1-based pageNumber.
     * Input: a READY PDF with a current publication in an APPROVED, non-locked offering.
     * Output: authorized document, owner, page and offering scope; no file content is read.
     * Errors: 404 unknown PDF, 403 missing access, 409 non-ready PDF, 422 invalid page.
     */
    @Transactional(readOnly = true)
    public TutorScope authorizePage(UUID studentId, UUID documentId, int pageNumber) {
        CourseMaterialDocument document = documents.findByIdAndDeletedAtIsNull(documentId)
                .orElseThrow(() -> new ResourceNotFoundException("DOCUMENT_NOT_FOUND", "Không tìm thấy học liệu."));
        if (!"READY".equals(document.getProcessingStatus())) {
            throw new ApiException(HttpStatus.CONFLICT, "DOCUMENT_NOT_READY", "Học liệu chưa sẵn sàng để hỏi đáp.");
        }
        if (!document.isSlidePdf()) {
            throw new ApiException(HttpStatus.CONFLICT, "MATERIAL_NOT_TUTORABLE",
                    "Tài liệu tham khảo chỉ được tải xuống, không hỗ trợ AI Tutor.");
        }
        if (pageNumber < 1 || pageNumber > document.getPageCount()) {
            throw new ValidationException("INVALID_PAGE", "Trang tài liệu không hợp lệ.");
        }
        Set<UUID> approved = new LinkedHashSet<>(enrollments
                .findByStudentIdAndStatus(studentId, EnrollmentStatus.APPROVED).stream()
                .map(item -> item.getCourseOfferingId()).toList());
        UUID offeringId = publications.findByDocumentIdAndStatus(documentId, "PUBLISHED").stream()
                .map(DocumentPublication::getCourseOfferingId)
                .filter(approved::contains)
                .sorted()
                .filter(id -> offerings.findById(id)
                        .map(offering -> offering.getStatus() != CourseOfferingStatus.LOCKED)
                        .orElse(false))
                .findFirst()
                .orElseThrow(() -> new ForbiddenException(
                        "ENROLLMENT_REQUIRED", "Bạn không có quyền hỏi đáp học liệu này."));
        return new TutorScope(document.getId(), document.getDocumentVersion(), document.getOwnerId(),
                document.getDisplayName(), document.getPageCount(), offeringId);
    }

    private Download download(CourseMaterialDocument document) {
        InputStream content = requireStorage().get(document.getStorageKey());
        return new Download(document.getFileName(), document.getMimeType(), document.getFileSize(),
                document.isSlidePdf(), content);
    }

    private AssignmentAttachmentStorage requireStorage() {
        AssignmentAttachmentStorage storage = storageProvider.getIfAvailable();
        if (storage == null) throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "STORAGE_NOT_CONFIGURED", "Chức năng tệp chưa được cấu hình lưu trữ.");
        return storage;
    }

    private CourseMaterialDocument requireOwned(UUID teacherId, UUID documentId) {
        CourseMaterialDocument document = documents.findByIdAndDeletedAtIsNull(documentId)
                .orElseThrow(() -> new ResourceNotFoundException("DOCUMENT_NOT_FOUND", "Không tìm thấy học liệu."));
        if (!document.getOwnerId().equals(teacherId)) {
            throw new ForbiddenException("FORBIDDEN", "Bạn không sở hữu học liệu này.");
        }
        if (!"COURSE_MATERIAL".equals(document.getDocumentScope())) {
            throw new ResourceNotFoundException("DOCUMENT_NOT_FOUND", "Không tìm thấy học liệu.");
        }
        return document;
    }

    /** Args: document and active publications. Input: already authorized document metadata.
     * Output: public DTO with currently resolved classes. Errors: persistence failure. */
    private TeacherDocumentResponse response(CourseMaterialDocument document, List<DocumentPublication> active) {
        Map<UUID, CourseOffering> byOffering = new HashMap<>();
        for (DocumentPublication publication : active) {
            offerings.findById(publication.getCourseOfferingId())
                    .ifPresent(offering -> byOffering.put(offering.getId(), offering));
        }
        return response(document, active, byOffering);
    }

    /** Args: document, active publications and preloaded class map. Input: authorized document metadata.
     * Output: public DTO in publication order. Errors: none; absent classes are omitted. */
    private TeacherDocumentResponse response(CourseMaterialDocument document, List<DocumentPublication> active,
                                              Map<UUID, CourseOffering> byOffering) {
        List<TeacherDocumentResponse.PublishedOffering> offeringDtos = active.stream().map(publication -> {
            CourseOffering offering = byOffering.get(publication.getCourseOfferingId());
            return offering == null ? null : new TeacherDocumentResponse.PublishedOffering(offering.getId(), offering.getCode(), offering.getName(), publication.getPublishedAt());
        }).filter(java.util.Objects::nonNull).toList();
        return new TeacherDocumentResponse(document.getId(), document.getDisplayName(), document.getFileName(), "PDF",
                document.getMaterialType(), document.getFileSize(), document.getProcessingStatus(),
                document.getPageCount(), offeringDtos, document.getCreatedAt());
    }

    private static String sanitizeFileName(String input) {
        String name = input.replaceAll("[\\r\\n\\\\/]+", "_").trim();
        return name.length() <= 255 ? name : name.substring(name.length() - 255);
    }

    /** Args: original PPTX filename. Output: safe filename ending in .pdf. Errors: none. */
    private static String normalizedPdfName(String input) {
        String safe = sanitizeFileName(input);
        String base = safe.toLowerCase(Locale.ROOT).endsWith(".pptx")
                ? safe.substring(0, safe.length() - 5)
                : safe;
        if (base.isBlank()) base = "presentation";
        if (base.length() > 251) base = base.substring(base.length() - 251);
        return base + ".pdf";
    }

    /** Download result returned only after authorization. */
    public record Download(String fileName, String contentType, long sizeBytes, boolean inlineAllowed,
                           InputStream content) { }

    /** Authorized PNG representation of one slide; source PDF bytes are never returned to the Student. */
    public record SlideImage(byte[] content, int pageNumber, int totalSlides) {
        public SlideImage {
            content = content.clone();
        }

        @Override
        public byte[] content() {
            return content.clone();
        }
    }

    /** Positioned selectable text for one authorized slide page. */
    public record SlideTextLayer(int pageNumber, float pageWidth, float pageHeight,
                                 List<SlideTextItem> items) { }

    /** One text run in PDF points relative to the adjusted page coordinate system. */
    public record SlideTextItem(String text, float x, float y, float width, float height) { }

    /** Authorized immutable values used to call Python without exposing storage metadata. */
    public record TutorScope(UUID documentId, int documentVersion, UUID ownerId, String documentName,
                             int pageCount, UUID courseOfferingId, List<TutorSourceScope> supportSources) {
        public TutorScope {
            supportSources = supportSources == null ? List.of() : List.copyOf(supportSources);
        }

        /** Backward-compatible primary-only scope used by existing page/note callers and tests. */
        public TutorScope(UUID documentId, int documentVersion, UUID ownerId, String documentName,
                          int pageCount, UUID courseOfferingId) {
            this(documentId, documentVersion, ownerId, documentName, pageCount, courseOfferingId, List.of());
        }
    }

    /** One authorized supporting PDF included in a Tutor request. */
    public record TutorSourceScope(UUID documentId, int documentVersion, UUID ownerId,
                                   String documentName, int pageCount, String sourceRole) { }
}
