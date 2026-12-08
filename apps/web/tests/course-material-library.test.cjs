const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const client = fs.readFileSync(path.join(root, "src/lib/api-client.ts"), "utf8");
const teacherPage = fs.readFileSync(path.join(root, "src/app/teacher/documents/document-library.tsx"), "utf8");
const studentPage = fs.readFileSync(path.join(root, "src/app/(student)/materials/material-library.tsx"), "utf8");
const viewerPage = fs.readFileSync(path.join(root, "src/app/(student)/materials/[documentId]/viewer/page.tsx"), "utf8");
const slideCanvas = fs.readFileSync(path.join(root, "src/components/materials/slide-canvas.tsx"), "utf8");
const teacherUpload = fs.readFileSync(path.join(root, "src/app/teacher/documents/upload/page.tsx"), "utf8");
const legacyClassUpload = fs.readFileSync(path.join(root, "src/app/teacher/documents/[offeringId]/upload/page.tsx"), "utf8");
const teacherPublication = fs.readFileSync(path.join(root, "src/app/teacher/documents/publications/[documentId]/page.tsx"), "utf8");
const teacherQuizStudio = fs.readFileSync(path.join(root, "src/app/teacher/quizzes/create/page.tsx"), "utf8");

test("Course Material library uses persisted Java files without fixtures", async (t) => {
  await t.test("Teacher upload, publication, revoke, and preview use backend routes", () => {
    assert.match(client, /getDocuments\(\): Promise<TeacherDocument\[]>[\s\S]*?\/teacher\/documents/);
    assert.match(client, /uploadDocument\([\s\S]*?return apiFetch<TeacherDocument>\("\/teacher\/documents"/);
    assert.match(client, /publishDocument\([\s\S]*?await apiFetch<void>\(`\/teacher\/documents\/\$\{documentId\}\/publications`/);
    assert.match(client, /revokePublication\([\s\S]*?\/teacher\/documents\/\$\{documentId\}\/publications\?offeringId=/);
    assert.match(teacherUpload, /teacherDocApi\.uploadDocument/);
    assert.match(teacherPublication, /redirect\(/);
    assert.doesNotMatch(teacherPublication, /teacherDocApi\.publishDocument/);
    assert.match(teacherPage, /getDocumentDownloadUrl/);
    assert.doesNotMatch(client, /demoTeacherDocs|DEMO_MATERIAL_PAGES|demoPageNotes/);
  });

  await t.test("Teacher libraries bulk-publish while slide upload accepts supporting PDFs", () => {
    assert.match(teacherPage, /Kho chung của giảng viên/);
    assert.match(teacherPage, /Tài liệu tải lên/);
    assert.match(teacherPage, /teacher\/documents\/libraries\//);
    assert.match(teacherPage, /Kho tài liệu của lớp|Tài liệu của lớp/);
    assert.match(teacherPage, /addSelectedDocumentsToClass/);
    assert.match(teacherPage, /selectedDocumentIds/);
    assert.match(teacherPage, />STT</);
    assert.match(teacherPage, />Loại tài liệu</);
    assert.match(teacherPage, /new Set\(document\.publishedOfferings\.map/);
    assert.match(teacherPage, /publicationIds\.add\(bulkTargetOfferingId\)/);
    assert.match(teacherPage, /teacherDocApi\.publishDocument\(document\.id, Array\.from\(publicationIds\)\)/);
    assert.doesNotMatch(teacherPage, /setTutorSources|getTutorSources|sourceEditor|<dialog/);
    assert.doesNotMatch(client, /setTutorSources/);
    assert.match(teacherUpload, /files=\{supportingFiles\} onChange=\{setSupportingFiles\}/);
    assert.match(teacherUpload, /maxFiles=\{10\}/);
    assert.doesNotMatch(teacherUpload, /option value="SUPPORTING_PDF"/);
    assert.match(teacherPage, /Thêm vào lớp/);
    assert.match(teacherPage, /Mở kho giảng viên/);
    assert.doesNotMatch(teacherPage, /Thêm tài liệu vào kho lớp/);
    assert.doesNotMatch(teacherPage, /selectedOffering\.id\)\}\/upload/);
    assert.match(legacyClassUpload, /redirect\("\/teacher\/documents\/upload"\)/);
    assert.ok(fs.existsSync(path.join(root, "src/app/teacher/documents/libraries/[libraryId]/page.tsx")));
  });

  await t.test("Student sees PDFs and asks the Python-backed Tutor through Java", () => {
    assert.match(client, /\/student\/course-offerings\/\$\{offeringId\}\/materials/);
    assert.match(client, /\/student\/materials\/\$\{encodeURIComponent\(documentId\)\}\/download/);
    assert.match(studentPage, /materialApi\.getMaterials/);
    assert.match(client, /getSlideImage\(documentId: string, pageNumber: number\): Promise<Blob>/);
    assert.match(client, /getSlideTextLayer\(documentId: string, pageNumber: number\): Promise<SlideTextLayer>/);
    assert.match(client, /getPageNote\(documentId: string, pageNumber: number\): Promise<PageNote>/);
    assert.match(client, /savePageNote\(documentId: string, pageNumber: number, content: string\): Promise<PageNote>/);
    assert.match(client, /\/student\/materials\/\$\{encodeURIComponent\(documentId\)\}\/slides\/\$\{pageNumber\}/);
    assert.match(viewerPage, /materialApi\.getSlideImage/);
    assert.match(studentPage, /materialApi\.downloadReference/);
    assert.match(client, /askTutor\(documentId: string, pageNumber: number, question: string\)/);
    assert.match(client, /\/student\/materials\/\$\{encodeURIComponent\(documentId\)\}\/pages\/\$\{pageNumber\}\/tutor/);
    assert.match(viewerPage, /materialApi\.askTutor/);
    assert.match(viewerPage, /AI Tutor/);
    assert.match(viewerPage, /citation\.sourceRole === "SUPPORTING"/);
    assert.match(viewerPage, /<SlideCanvas/);
    assert.match(slideCanvas, /<img/);
    assert.match(viewerPage, /isTutorOpen/);
    assert.match(viewerPage, /setIsTutorOpen/);
    assert.match(slideCanvas, /textLayer\.items\.map/);
    assert.match(viewerPage, /startNoteResize/);
    assert.match(viewerPage, /materialApi\.savePageNote/);
    assert.doesNotMatch(viewerPage, /downloadUrl|Tải PDF|<iframe/);
  });

  await t.test("Frontend delegates authorization and publication to Java without directly reading backend implementation", () => {
    assert.match(teacherUpload, /accept="application\/pdf,\.pdf,application\/vnd\.openxmlformats-officedocument\.presentationml\.presentation,\.pptx"/);
    assert.match(teacherPage, /teacherApi\.getOfferings\(\)/);
    assert.match(studentPage, /studentApi\.getOfferings\(\)/);
    assert.doesNotMatch(`${teacherUpload}\n${teacherPublication}\n${studentPage}`, /services\/backend|pgvector|postgresql:\/\//);
  });

  await t.test("Teacher Quiz Studio explicitly selects one to ten published Slide PDFs", () => {
    assert.match(teacherQuizStudio, /documentIds: string\[\]/);
    assert.match(teacherQuizStudio, /documentIds: \[\]/);
    assert.match(teacherQuizStudio, /document\.materialType === "SLIDE_PDF"/);
    assert.match(teacherQuizStudio, /publication\.offeringId === form\.courseOfferingId/);
    assert.match(teacherQuizStudio, /type="checkbox"/);
    assert.match(teacherQuizStudio, /documentIds: form\.documentIds/);
    assert.doesNotMatch(teacherQuizStudio, /documentIds: \[form\.documentId\]/);
  });
});
