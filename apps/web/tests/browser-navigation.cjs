/**
 * CLI args: optional frontend origin (default http://localhost:3001); --feedback-only tests just feedback.
 * Input: a running Next dev server, installed Chrome, and synthetic API fixtures below.
 * Output: route/Back/reload/form smoke results; exit 0 on success, 1 on failure.
 * All /api/v1 requests are intercepted; no real accounts, files, database writes or environment files are used.
 * Errors: missing Chrome/server, unexpected API request, browser exception or failed assertion fails the run.
 */
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const origin = process.argv[2] || "http://localhost:3001";
const feedbackOnly = process.argv.includes("--feedback-only");
const adminUsersOnly = process.argv.includes("--admin-users-only");
const adminLayoutOnly = process.argv.includes("--admin-layout-only");
const adminInsightsOnly = process.argv.includes("--admin-insights-only");
const pageIntrosOnly = process.argv.includes("--page-intros-only");
let usageDays = 7;
let usageUnavailable = false;
let usageEmpty = false;
const studentDashboardOnly = process.argv.includes("--student-dashboard-only");
const classDeleteOnly = process.argv.includes("--class-delete-only");
const sessionSyncOnly = process.argv.includes("--session-sync-only");
const personalAiOnly = process.argv.includes("--personal-ai-only");
const wideLayoutOnly = process.argv.includes("--wide-layout-only");
const loadingPerformanceOnly = process.argv.includes("--loading-performance-only");
const slideTutorOnly = process.argv.includes("--slide-tutor-only");
const slideAnnotationsOnly = process.argv.includes("--slide-annotations-only");
const teacherUploadOnly = process.argv.includes("--teacher-upload-only");
const teacherQuizSourcesOnly = process.argv.includes("--teacher-quiz-sources-only");
const teacherQuizRequests=[];
const heldTeacherQuizRequests=[];
const classLibraryOnly = process.argv.includes("--class-library-only");
const classLibraryWrites = [];
const slideSelectionOnly = process.argv.includes("--slide-selection-only");
let holdSelectionText = true;
const heldSelectionText = [];
const selectionTextLayer = {pageNumber:1,pageWidth:800,pageHeight:600,items:[
  {text:'A + B = B + A',x:170,y:120,width:250,height:22},
  {text:'Đại số Boole',x:170,y:170,width:250,height:22},
  {text:'Ngoài vùng chọn',x:600,y:450,width:150,height:22},
]};
const heldTeacherUploads = [];
const savedAnnotations = new Map();
let rejectAnnotationOnce = false;
const quizGenerationOnly = process.argv.includes("--quiz-generation-only");
const heldQuizRequests = [];
const quizGenerationRequests = [];
let holdTutorHistory=true;
const heldTutorHistoryRequests=[];
const heldTutorAnswerRequests=[];
const tutorQuestionRequests=[];
const pageNoteFixtures=new Map();
let rejectTutorQuestion=false;
const deMorganAnswer='Định lý De Morgan gồm hai quy tắc:\n\n1. Phủ định của một tích logic:\n$$\\overline{A\\cdot B}=\\overline{A}+\\overline{B}$$\n\n2. Phủ định của một tổng logic:\n$$\\overline{A+B}=\\overline{A}\\cdot\\overline{B}$$\n\nĐổi **AND thành OR** và **OR thành AND**. 【chunk:15】';
const tutorReply={conversationId:'tutor-conversation',status:'ANSWERED',answer:deMorganAnswer,citations:[{documentId:'doc1',pageNumber:1,sourceRole:'SLIDE',excerpt:'Synthetic Boolean algebra evidence'}]};
let tutorHistoryFixture={conversationId:'tutor-conversation',documentId:'doc1',documentVersion:1,messages:[]};
const performanceRequests=[];
const heldDashboardRequests=[];
const heldEnrollmentRequests=[];
let holdDashboardStats=true;
let holdEnrollments=true;
let holdChatHistory = true;
let holdChatAnswer = true;
let holdConversationDetails = false;
const heldConversationDetailsRequests = [];
let failPersonalDocuments = false;
const heldChatHistoryRequests = [];
const heldChatAnswerRequests = [];
let chatMessageCalls = 0;
const chromePath = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const port = 9234;
const timestamp = "2030-01-07T02:00:00Z";
let role = "TEACHER";
let fixtureActorId="fixture-actor";
let sessionValid=true;
let meUnavailable=false;
const sessionRequests=[];
let starts = 0;
const unexpected = [];
const runtimeErrors = [];
const offering = { id: "off1", code: "FIX101", name: "Fixture course", subjectId: "sub1", subjectCode: "FIX101", subjectName: "Fixture subject", semesterId: "sem1", semesterName: "Fixture semester", teacherId: "fixture-actor", teacherName: "Fixture teacher", status: "ACTIVE", joinCodeEnabled: true, joinCodeHint: "TEST", createdAt: timestamp };
let studentOfferingFixtures=[offering];
let failStudentOfferingLoad=false;
let dashboardMaterialFixtures=[];
let holdDashboardMaterials=false;
let failDashboardMaterials=false;
const heldDashboardMaterials=[];
const deletedOfferings=new Set();
let rejectClassDeleteOnce=false;
let classDeleteCalls=0;
const subject = { id: "sub1", code: "FIX101", name: "Fixture subject", credits: 3, description: "Synthetic catalog", status: "ACTIVE" };
const semester = { id: "sem1", code: "SEM1", name: "Fixture semester", academicYear: "2030-2031", startDate: "2030-01-01", endDate: "2030-06-30", status: "ACTIVE", offeringCreationEnabled: true };
const document = { id: "doc1", title: "Fixture PDF", fileName: "fixture.pdf", fileType: "PDF", materialType: "SLIDE_PDF", fileSize: 100, status: "READY", totalPages: 2, publishedOfferings: [{ offeringId: "off1", offeringCode: "FIX101", offeringName: "Fixture course", publishedAt: timestamp }], createdAt: timestamp };
const teacherQuizDocuments=[
  document,
  ...Array.from({length:11},(_,index)=>({...document,id:`private-${index}`,title:`Library slide ${index}`,totalPages:8,publishedOfferings:[]})),
  {...document,id:'reference-source',title:'Reference source',materialType:'REFERENCE_PDF',publishedOfferings:[]},
  {...document,id:'processing-source',title:'Processing source',status:'PROCESSING',publishedOfferings:[]},
];
const personalDocuments = Array.from({length:4},(_,index)=>({...document,id:`doc${index+1}`,title:`Personal PDF ${index+1}`,fileName:`personal-${index+1}.pdf`,pageCount:10,uploadedAt:timestamp}));
let personalConversation = {id:"conversation1",title:"Synthetic conversation",selectedDocumentIds:["doc1"],messages:[],createdAt:timestamp,updatedAt:timestamp};
const richAnswer = {id:"answer1",role:"assistant",content:"## Hệ nhị phân\n\nDùng **0 và 1**, gọi là *bit*: $2^0$. [chunk:15][chunk:16] \uE200cite\uE202chunk:13\uE201 \uE200cite\uE202chunk:15\uE202chunk:16\uE201\n\n$$N=\\sum_{i=0}^{n-1} a_i2^i$$\n\n- 4 bit\n- 8 bit\n\n<img src=x onerror=alert(1)>",citations:[{documentId:"doc1",documentName:"Personal PDF 1",pageNumber:1,excerpt:"Synthetic evidence"}],createdAt:timestamp};
const citationSample='Tr ọng số của tài liệu mô phỏng dùng để kiểm tra giao diện. Ưu đi ểm của dữ liệu mô phỏng là có thể đối chiếu kết quả. Như ợc điểm của ví dụ là dòng bị tách khi đọc. Đây là đoạn kiểm thử tổng hợp đủ dài để nhận diện phần lặp nguyên khối.';
richAnswer.citations[0].excerpt=`${citationSample}\nPTIT${citationSample}\nPTIT`;
const assignment = { id: "a1", courseOfferingId: "off1", title: "Fixture assignment", description: "Fixture instructions", dueAt: "2030-01-08T10:00:00Z", status: "DRAFT", publishedAt: null, createdAt: timestamp, updatedAt: timestamp, submission: null };
const assignments = [assignment];
const question = { id: "qst1", type: "MCQ_SINGLE", questionText: "Fixture question", options: ["A", "B", "C", "D"].map((id) => ({ id, text: `Option ${id}` })), correctOptionId: "B", explanation: "Fixture explanation", citation: { documentId: "doc1", documentName: "Fixture PDF", pageNumber: 1, excerpt: "Synthetic evidence" } };
const draft = { id: "q1", prompt: "Fixture prompt", sourceDocumentIds: ["doc1"], status: "REVIEW_REQUIRED", questions: [question], createdAt: timestamp };
const plan = { id: "plan1", title: "Fixture plan", description: null, startDate: "2030-01-07", endDate: "2030-01-07", status: "ACTIVE", createdAt: timestamp, updatedAt: timestamp };
const plans = [plan];
const planWrites = [];
const itemWrites = [];
let rejectPlanUpdate = false;
const items = [{ id: "item1", planId: "plan1", title: "Fixture task", description: null, type: "TASK", scheduledStart: null, scheduledEnd: null, dueAt: "2030-01-07T14:00:00Z", reminderAt: "2030-01-06T14:00:00Z", status: "TODO", completedAt: null, lateCompleted: false, createdAt: timestamp, updatedAt: timestamp }];
const adminUser = { id: "user1", email: "synthetic.long.student12345@stu.ptit.edu.vn", username: "synthetic.long.student12345@stu.ptit.edu.vn", fullName: "Fixture user", role: "STUDENT", status: "ACTIVE", aiEnabled: true, createdAt: timestamp };
const teacherCreations=[];
const catalogReads=[];
const feedback = { id: "report1", reporterId: "user1", title: "Fixture report", content: "Synthetic report content", type: "GENERAL", status: "OPEN", resolution: null, createdAt: timestamp, updatedAt: timestamp };
const feedbackReports = [feedback];
let rejectFeedbackOnce = false;

/** @param {unknown[]} records Synthetic records. @returns {object} Documented paginated response. */
function page(records) { return { items: records, page: 0, size: 100, totalItems: records.length, totalPages: records.length ? 1 : 0 }; }
/** @param {string} endpoint API path. @param {string} method HTTP method. @param {object} body JSON request. @returns {unknown} Synthetic API response; records unexpected endpoints. */
function fixture(endpoint, method, body) {
  if (endpoint === "/admin/dashboard") return {users:120,students:100,teachers:18,activeOfferings:12,pendingEnrollments:8,publishedDocuments:45,openFeedbackReports:3};
  if (endpoint === "/admin/system-settings") return {registrationEnabled:true};
  if (endpoint === "/admin/ai-usage") {
    if (usageUnavailable) return null;
    const totals = {requestCount:usageEmpty?0:4,inputTokens:usageEmpty?0:3000,outputTokens:usageEmpty?0:500,totalTokens:usageEmpty?0:3500,costUsd:usageEmpty?"0":"0.012345",unmeasuredRequests:usageEmpty?0:1,unpricedRequests:usageEmpty?0:1};
    return {from:new Date(Date.parse(timestamp)-usageDays*86400000).toISOString(),to:timestamp,recordedSince:usageEmpty?null:timestamp,totals,models:usageEmpty?[]:[{model:'synthetic/model',...totals}]};
  }
  if (endpoint === "/me") return { id: fixtureActorId, displayName: "Fixture actor", email: "actor@example.test", role, timeZone: "Asia/Ho_Chi_Minh" };
  if (endpoint.includes("/notifications")) return page([]);
  if (endpoint === "/catalog/subjects") { catalogReads.push(endpoint); return page([subject]); }
  if (endpoint === "/catalog/semesters") { catalogReads.push(endpoint); return page([semester]); }
  if (endpoint === "/teacher/subject") return subject;
  if (/^\/(student|teacher)\/feedback-reports$/.test(endpoint) && method === "POST") {
    assert.deepEqual(Object.keys(body).sort(), ["content", "title", "type"]);
    const report = { ...feedback, ...body, id: `feedback-${feedbackReports.length + 1}`, reporterId: `fixture-${role}` };
    feedbackReports.push(report);
    return report;
  }
  if (endpoint === "/teacher/course-offerings") return page(teacherQuizSourcesOnly ? [offering,{...offering,id:'off2',code:'FIX102'}] : [offering]);
  if (endpoint === "/teacher/course-opening-requests") return page([]);
  if (endpoint === "/student/course-offerings") return page(studentOfferingFixtures);
  if (endpoint === "/student/daily-goal") return {date:"2030-01-07",targetPages:8,actualPages:0,pagesPercentage:0,targetQuizQuestions:10,actualQuizQuestions:0,quizPercentage:0,targetTasks:2,actualTasks:0,tasksPercentage:0,isCompleted:false};
  if (endpoint === "/student/streak") return {currentStreak:0,longestStreak:0,lastActiveDate:null,weeklyActivity:[]};
  if (endpoint.endsWith("/enrollments") || endpoint === "/student/course-enrollments") return page([{ id: "enr1", courseOfferingId: "off1", offeringId: "off1", studentId: "user1", studentName: "Fixture student", studentEmail: "student@example.test", status: "APPROVED", requestedAt: timestamp }]);
  if (endpoint === "/teacher/resource-libraries") return [{ id: "library1", name: "Tài liệu tải lên", libraryType: "DEFAULT", subjectId: null, subjectCode: null, subjectName: null, items: classLibraryOnly ? [{id:'library-item',itemId:document.id,itemType:'DOCUMENT',title:document.fileName,status:'READY',addedAt:timestamp}] : [], createdAt: timestamp }];
  if (endpoint === "/teacher/documents" && method === "POST") return document;
  if (teacherQuizSourcesOnly && endpoint === '/teacher/documents') return page(teacherQuizDocuments);
  if (studentDashboardOnly && endpoint === '/student/materials') return page(dashboardMaterialFixtures);
  if (studentDashboardOnly && /^\/student\/course-offerings\/[^/]+\/materials$/.test(endpoint)) {
    const offeringId=endpoint.split('/')[3];
    return page(dashboardMaterialFixtures.filter(item=>item.publishedOfferings.some(publication=>publication.offeringId===offeringId)));
  }
  if (endpoint === "/teacher/documents" || endpoint === "/student/materials" || endpoint.endsWith("/materials")) return page([document]);
  if (/^\/student\/materials\/doc1\/slides\/\d+\/text-layer$/.test(endpoint)) return {pageNumber:Number(endpoint.split('/')[5]),pageWidth:800,pageHeight:600,items:slideSelectionOnly?selectionTextLayer.items:[]};
  if (/^\/student\/materials\/doc1\/pages\/\d+\/annotations$/.test(endpoint)) {
    const pageNumber=Number(endpoint.split('/')[5]);
    const current=savedAnnotations.get(pageNumber) ?? {documentId:'doc1',documentVersion:1,pageNumber,revision:0,marks:[],updatedAt:null};
    if(method==='PUT') { const next={...current,...body,revision:current.revision+1,updatedAt:timestamp}; savedAnnotations.set(pageNumber,next); return next; }
    return current;
  }
  if (/^\/student\/materials\/doc1\/pages\/\d+\/note$/.test(endpoint)) {
    const pageNumber=Number(endpoint.split('/')[5]);
    if(method==='PUT') pageNoteFixtures.set(pageNumber,{documentId:'doc1',pageNumber,content:body.content,updatedAt:timestamp});
    return pageNoteFixtures.get(pageNumber) ?? {documentId:'doc1',pageNumber,content:'',updatedAt:null};
  }
  if (endpoint === '/student/materials/doc1/tutor/history') return tutorHistoryFixture;
  if (endpoint === "/personal-documents") return page(personalAiOnly || quizGenerationOnly ? personalDocuments : [{ ...document, status: "READY" }]);
  if (endpoint === "/student/chat/conversations") {
    if(method==="POST") personalConversation={...personalConversation,...body};
    return method==="POST" ? personalConversation : page([personalConversation]);
  }
  if (endpoint === "/student/chat/conversations/conversation1") return personalConversation;
  if (endpoint === "/student/chat/conversations/conversation1/messages") return richAnswer;
  if (endpoint.includes("/publications")) {
    if(classLibraryOnly && ['POST','DELETE'].includes(method)) {
      classLibraryWrites.push({method,body});
      document.publishedOfferings=method==='DELETE'?[]:body.courseOfferingIds.map(id=>({offeringId:id,offeringCode:offering.code,offeringName:offering.name,publishedAt:timestamp}));
    }
    return null;
  }
  if (endpoint === "/teacher/course-offerings/off1/assignments") {
    if (method === "POST") { const record = { ...assignment, ...body, id: "a2" }; assignments.push(record); return record; }
    return assignments;
  }
  if (/^\/teacher\/assignments\/[^/]+\/publish$/.test(endpoint)) { const record = assignments.find((item) => endpoint.includes(`/${item.id}/`)); record.status = "PUBLISHED"; record.publishedAt = timestamp; return record; }
  if (/^\/teacher\/assignments\/[^/]+\/submissions$/.test(endpoint)) return { assignmentId: "a1", title: "Fixture assignment", dueAt: assignment.dueAt, approvedStudentCount: 1, submittedCount: 0, onTimeCount: 0, lateCount: 0, notSubmittedCount: 1, students: [] };
  if (/^\/teacher\/assignments\/[^/]+$/.test(endpoint)) { const record = assignments.find((item) => endpoint.endsWith(`/${item.id}`)); Object.assign(record, body); return record; }
  if (endpoint === "/student/assignments") return assignments.map((item) => ({ ...item, status: "PUBLISHED", publishedAt: timestamp }));
  if (/^\/student\/assignments\/[^/]+\/submissions$/.test(endpoint)) { assignment.submission = { id: "submission1", answerText: "Fixture answer", status: "ON_TIME", submittedAt: timestamp, attachments: [] }; return assignment.submission; }
  if (endpoint === "/teacher/quizzes/generations" || endpoint === "/quizzes") return draft;
  if (endpoint.endsWith("/regenerate")) return { ...draft, id: "q2" };
  if (/^\/review\/quizzes\/[^/]+\/accept$/.test(endpoint)) return { id: "q1", title: "Fixture Quiz", courseOfferingId: body.courseOfferingId || null, status: "READY" };
  if (endpoint === "/teacher/quizzes/q1/publish") return { ...draft, status: "PUBLISHED" };
  if (/^\/review\/quizzes\/[^/]+\/attempts$/.test(endpoint)) { starts += 1; return { attemptId: "attempt1", quizId: "q1", quizTitle: "Fixture Quiz", startedAt: timestamp, totalQuestions: 1, questions: [{ id: "qst1", questionOrder: 1, questionText: "Fixture question", options: [0, 1, 2, 3].map((index) => ({ index, text: `Option ${index}` })) }] }; }
  if (endpoint === "/review/attempts/attempt1/submit") return { attemptId: "attempt1", quizId: "q1", score: 100, correctAnswersCount: 1, totalQuestionsCount: 1, submittedAt: timestamp };
  if (/^\/review\/quizzes\/[^/]+$/.test(endpoint)) return quizGenerationOnly ? { ...draft, questions: Array.from({length:12},(_,i)=>({...question,id:`q${i}`,questionText:`Synthetic question ${i+1}: $2^2$`,explanation:'**Synthetic reasoning** with $2^2=4$. 【chunk:15】'})) } : draft;
  if (endpoint === "/review/personal-quizzes") return [{ id: "q1", title: "Fixture Quiz", questionCount: 1, createdAt: timestamp, attemptCount: 0, highestScore: null }];
  if (endpoint === "/review/course-offerings/off1") return { courseOfferingId: "off1", quizzes: [], reviewItems: [], attempts: [] };
  if (endpoint === "/calendar") return { from: timestamp, to: timestamp, items };
  if (endpoint === "/study-plans") { if (method === "POST") { const record = { ...plan, ...body, id: `plan${plans.length + 1}` }; planWrites.push({ method, ...body }); plans.push(record); return record; } return page(plans); }
  if (/^\/study-plans\/plan\d+$/.test(endpoint)) { const record = plans.find((entry) => endpoint.endsWith(`/${entry.id}`)); if (method === "PUT") { planWrites.push({ method, ...body }); Object.assign(record, body); } return record; }
  if (endpoint === "/study-plans/plan1/items") { if (method === "POST") { itemWrites.push(body); const record = { ...items[0], ...body, id: `item${items.length + 1}` }; items.push(record); return record; } return page(items); }
  if (endpoint === "/study-plans/plan1/items/item1") { Object.assign(items[0], body); return items[0]; }
  if (endpoint === "/admin/users") return page([adminUser]);
  if (endpoint === "/admin/teachers" && method === "POST") {
    teacherCreations.push(body);
    return {...adminUser,...body,id:"teacher1",role:"TEACHER",subjectName:subject.name};
  }
  if (endpoint === "/admin/users/user1") { Object.assign(adminUser, body); return adminUser; }
  if (endpoint === "/admin/feedback-reports") return page(feedbackReports);
  if (endpoint.startsWith("/admin/feedback-reports/")) { const report=feedbackReports.find((item)=>endpoint.endsWith(`/${item.id}`)); Object.assign(report, body); return report; }
  if (endpoint === "/admin/course-opening-requests") return page([]);
  if (endpoint === "/admin/course-offerings") return page(deletedOfferings.has(offering.id)?[]:[{ ...offering, approvedStudents: 1, semesterCode: "SEM1" }]);
  if (endpoint === "/admin/course-offerings/off1") {
    if(method==="DELETE") {classDeleteCalls++;deletedOfferings.add("off1");return null;}
    return { ...offering, approvedStudents: 1, semesterCode: "SEM1" };
  }
  if (endpoint === "/admin/subjects") return page([subject]);
  if (endpoint === "/admin/semesters") return page([semester]);
  unexpected.push(`${method} ${endpoint}`);
  return { code: "FIXTURE_NOT_CONFIGURED", message: "Unexpected fixture API" };
}

let sequence = 0;
const pending = new Map();
let socket;
/** @param {string} method CDP method. @param {object} params CDP arguments. @returns {Promise<object>} CDP result. @throws {Error} Protocol error or timeout. */
function command(method, params = {}) {
  const id = ++sequence;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(`CDP timeout: ${method}`)); }, 30000);
    pending.set(id, { resolve, reject, timer }); socket.send(JSON.stringify({ id, method, params }));
  });
}
/** @param {string} expression Browser JavaScript expression. @returns {Promise<unknown>} JSON-compatible result. @throws {Error} JavaScript exception. */
async function evaluate(expression) {
  const result = await command("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
  return result.result.value;
}
/** @param {string} expression Boolean browser expression. @param {number} timeout Maximum milliseconds. @returns {Promise<void>} Resolves on success. @throws {Error} Failed browser condition. */
async function waitFor(expression, timeout = 45000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) { if (await evaluate(expression)) return; await new Promise((resolve) => setTimeout(resolve, 150)); }
  throw new Error(`Browser condition timed out: ${expression}\n${await evaluate("document.body.innerText.slice(-1800)")}`);
}
/** @param {string} pathname App route. @param {string} actor Role fixture. @returns {Promise<void>} Navigates and waits for route/form content. @throws {Error} Route compile/render failure. */
async function visit(pathname, actor = role) {
  if(actor!==role) {
    // Tear down the previous fixture account before changing the synthetic shared-cookie identity.
    await command("Page.navigate",{url:"about:blank"});
    await waitFor("location.href==='about:blank'");
  }
  role = actor;
  await command("Page.navigate", { url: origin + pathname });
  await waitFor(`location.pathname === ${JSON.stringify(new URL(pathname, origin).pathname)} && !!document.querySelector('h1') && !document.body.innerText.includes('Build Error')`);
  await new Promise((resolve) => setTimeout(resolve, 350));
  console.log(`PASS direct ${actor} ${pathname}`);
}
/** @param {string} selector CSS selector. @returns {Promise<void>} Clicks after render. @throws {Error} Missing element. */
async function click(selector) { await waitFor(`!!document.querySelector(${JSON.stringify(selector)})`); await evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`); }

/** Args: enabled fixture control selector. Input: rendered browser layout. Output: Promise<void>;
 * scrolls into view and uses actual pointer dispatch, checking hit testing instead of bypassing overlays.
 * Errors: disabled/covered controls and browser failures fail the synthetic test. */
async function pointerClick(selector) {
  await waitFor(`!!document.querySelector(${JSON.stringify(selector)}) && !document.querySelector(${JSON.stringify(selector)}).disabled`);
  const point=await evaluate(`(() => { const node=document.querySelector(${JSON.stringify(selector)});node.scrollIntoView({block:'center'});const r=node.getBoundingClientRect();const x=r.x+r.width/2,y=r.y+r.height/2;return {x,y,hit:node.contains(document.elementFromPoint(x,y))};})()`);
  assert.ok(point.hit,`Control is covered: ${selector}`);
  await command('Input.dispatchMouseEvent',{type:'mousePressed',x:point.x,y:point.y,button:'left',clickCount:1});
  await command('Input.dispatchMouseEvent',{type:'mouseReleased',x:point.x,y:point.y,button:'left',clickCount:1});
}
/** @param {string} selector CSS selector. @param {string} value Controlled field value. @returns {Promise<void>} Dispatches a React-compatible input event. @throws {Error} Missing field. */
async function fill(selector, value) {
  await waitFor(`!!document.querySelector(${JSON.stringify(selector)})`);
  await evaluate(`(() => { const element=document.querySelector(${JSON.stringify(selector)}); const prototype=element.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:element.tagName==='SELECT'?HTMLSelectElement.prototype:HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(prototype,'value').set.call(element,${JSON.stringify(value)}); element.dispatchEvent(new Event(element.tagName==='SELECT'?'change':'input',{bubbles:true})); })()`);
}

/** Args: none. Input: real feedback UI and intercepted synthetic Java responses only.
 * Output: Promise<void>; tests both senders, failed-send retry, Admin receipt and resolution.
 * Errors: assertion/browser/API mismatch; no live database or feedback messages are used.
 */
async function runFeedbackFlow() {
  for (const actor of ["STUDENT", "TEACHER"]) {
    await visit(actor === "STUDENT" ? "/course-offerings" : "/teacher/dashboard", actor);
    await click('button[aria-label="Gửi phản hồi hệ thống"]');
    await waitFor("!!document.querySelector('dialog[open]')");
    assert.equal(await evaluate("document.querySelector('dialog[open] button[type=submit]').disabled"), true);
    const title = `Fixture feedback ${actor}`;
    await fill("dialog[open] select", "BUG");
    await fill("dialog[open] input", title);
    await fill("dialog[open] textarea", "Synthetic issue steps; no real user data.");
    rejectFeedbackOnce = actor === "STUDENT";
    await click("dialog[open] button[type=submit]");
    if (actor === "STUDENT") {
      await waitFor("!!document.querySelector('dialog[open] [role=alert]')");
      assert.equal(await evaluate("document.querySelector('dialog[open] input').value"), title);
      await click("dialog[open] button[type=submit]");
    }
    await waitFor("document.querySelector('dialog[open] [role=status]')?.textContent.includes('Đã gửi phản hồi')");
    assert.equal(feedbackReports.filter((report) => report.title === title).length, 1);
    await evaluate("Array.from(document.querySelectorAll('dialog[open] button')).find(button => button.textContent === 'Hoàn tất').click()");
    await waitFor("!document.querySelector('dialog[open]')");
    console.log(`PASS ${actor} feedback form, bounded fields and confirmed submit`);
  }
  await visit("/admin/feedback", "ADMIN");
  await waitFor("document.body.innerText.includes('Fixture feedback STUDENT') && document.body.innerText.includes('Fixture feedback TEACHER')");
  assert.equal(await evaluate("!!document.querySelector('button[aria-label=\"Gửi phản hồi hệ thống\"]')"), false);
  const submitted = feedbackReports.find((report) => report.title === "Fixture feedback STUDENT");
  await click(`main a[href^="/admin/feedback/${submitted.id}"]`);
  await waitFor("!!document.querySelector('main form select')");
  await fill("main form select", "RESOLVED");
  await fill("main form textarea", "Synthetic resolution recorded by Admin.");
  await click("main form button");
  await waitFor("document.body.innerText.includes('Đã cập nhật phản hồi.')");
  assert.equal(submitted.status, "RESOLVED");
  console.log("PASS Admin receives both roles and resolves feedback");
  assert.deepEqual(unexpected, [], "Unconfigured API requests");
  assert.deepEqual(runtimeErrors, [], "Browser runtime errors");
}

/** Args: none. Input: Admin fixtures only. Output: Promise<void>; verifies grant persistence,
 * subject-bound Teacher form, responsive layout and absent Admin semester strip; errors fail CLI. */
async function runAdminUsersFlow() {
  await command("Emulation.setDeviceMetricsOverride",{width:1440,height:1040,deviceScaleFactor:1,mobile:false});
  await visit("/admin/users","ADMIN");
  await waitFor("document.body.innerText.includes('Fixture user')");
  const filters=await evaluate("Array.from(document.querySelectorAll('main select')).map(select=>Array.from(select.options).map(option=>({value:option.value,label:option.label})))");
  assert.deepEqual(filters,[
    [{value:"ALL",label:"Tất cả"},{value:"STUDENT",label:"Sinh viên"},{value:"TEACHER",label:"Giảng viên"},{value:"ADMIN",label:"Quản trị viên"}],
    [{value:"ALL",label:"Tất cả"},{value:"ACTIVE",label:"Đang hoạt động"},{value:"LOCKED",label:"Đã khóa"}],
  ]);
  assert.equal(await evaluate("document.querySelector('tbody tr').cells[2].textContent"),"Sinh viên");
  assert.equal(await evaluate("!!Array.from(document.querySelectorAll('aside a, nav a')).find(link=>link.textContent.includes('Logs & Audit'))"),false);
  for (const width of [1440,1024,390]) {
    await command("Emulation.setDeviceMetricsOverride",{width,height:1040,deviceScaleFactor:1,mobile:width<500});
    const geometry=await evaluate(`(() => {
      const region=document.querySelector('[aria-label="Danh sách người dùng"]');
      const row=region.querySelector('tbody tr');
      const targets=[row.cells[4].querySelector('span'),row.cells[5].querySelector('span'),row.cells[7].querySelector('a')];
      return {pageFits:document.documentElement.scrollWidth<=innerWidth,scrolls:region.scrollWidth>region.clientWidth,
        unbroken:targets.every(element=>{const range=document.createRange();range.selectNodeContents(element);return range.getClientRects().length===1;}),
        actionContained:row.cells[7].querySelector('a').getBoundingClientRect().right<=row.getBoundingClientRect().right};
    })()`);
    assert.equal(geometry.pageFits,true,`No page overflow at ${width}px`);
    assert.equal(geometry.unbroken,true,`Status/AI/action labels must stay on one line at ${width}px`);
    assert.equal(geometry.actionContained,true,`Edit button must stay inside its row at ${width}px`);
    if(width<1100) assert.equal(geometry.scrolls,true,"Only the table scrolls on narrow screens");
  }
  await command("Emulation.setDeviceMetricsOverride",{width:1440,height:1040,deviceScaleFactor:1,mobile:false});
  const tableImage=await command("Page.captureScreenshot",{format:"png",captureBeyondViewport:false});
  const tableArtifact=path.resolve(__dirname,"../../../.runtime/admin-users-table.png");
  fs.mkdirSync(path.dirname(tableArtifact),{recursive:true});fs.writeFileSync(tableArtifact,Buffer.from(tableImage.data,"base64"));
  console.log("PASS long-email users table at desktop/tablet/mobile: unbroken labels and contained action button");
  assert.deepEqual(catalogReads,[],"Admin list must not fetch semester/subject strip data");
  assert.equal(await evaluate("document.body.innerText.includes('Học kỳ đang hoạt động')"),false);
  await click('a[href^="/admin/users/user1/edit"]');
  await waitFor("!!document.querySelector('main form input[type=checkbox]')");
  assert.equal(await evaluate("document.querySelector('main form input[type=checkbox]').checked"),true);
  await click('main form input[type=checkbox]');
  await click('main form button:not([type=button])');
  await waitFor("document.body.innerText.includes('Đã cập nhật tài khoản.')");
  assert.equal(adminUser.aiEnabled,false);
  await command("Page.reload");
  await waitFor("!!document.querySelector('main form input[type=checkbox]')");
  assert.equal(await evaluate("document.querySelector('main form input[type=checkbox]').checked"),false);
  await click('main form input[type=checkbox]');
  await click('main form button:not([type=button])');
  await waitFor("document.body.innerText.includes('Đã cập nhật tài khoản.')");
  assert.equal(adminUser.aiEnabled,true);
  console.log("PASS Admin AI revoke/grant persists across reload; no semester strip/catalog fetch");
  await visit("/admin/users/new","ADMIN");
  await waitFor("!!document.querySelector('select[name=subjectId] option[value=sub1]')");
  assert.equal(await evaluate("!!document.querySelector('input[name=username]')"),false);
  assert.equal(await evaluate("document.querySelector('input[name=aiEnabled]').checked"),false);
  const screenshot=await command("Page.captureScreenshot",{format:"png",captureBeyondViewport:false});
  const artifact=path.resolve(__dirname,"../../../.runtime/admin-teacher-form.png");
  fs.mkdirSync(path.dirname(artifact),{recursive:true});fs.writeFileSync(artifact,Buffer.from(screenshot.data,"base64"));
  await command("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:true});
  assert.equal(await evaluate("document.documentElement.scrollWidth<=window.innerWidth"),true,"Form must fit mobile viewport");
  await command("Emulation.setDeviceMetricsOverride",{width:1440,height:1040,deviceScaleFactor:1,mobile:false});
  await fill('input[name=fullName]',"Synthetic Teacher");
  await fill('input[name=email]',"teacher.new@ptit.edu.vn");
  await fill('input[name=password]',"Synthetic123!");
  await click('button[aria-label="Hiện mật khẩu"]');
  assert.equal(await evaluate("document.querySelector('input[name=password]').type"),"text");
  await fill('select[name=subjectId]',"sub1");
  await click('input[name=aiEnabled]');
  await click('main form button:not([type=button])');
  await waitFor("document.body.innerText.includes('Đã tạo tài khoản Giảng viên')");
  assert.equal(teacherCreations.length,1);
  assert.deepEqual(teacherCreations[0],{fullName:"Synthetic Teacher",email:"teacher.new@ptit.edu.vn",username:"teacher.new@ptit.edu.vn",password:"Synthetic123!",subjectId:"sub1",aiEnabled:true});
  assert.equal(await evaluate("!!document.querySelector('input[name=password]')"),false);
  assert.deepEqual([...new Set(catalogReads)],["/catalog/subjects"]);
  assert.deepEqual(unexpected,[]);assert.deepEqual(runtimeErrors,[]);
  console.log("PASS responsive Teacher form, email login, password toggle, subject and explicit AI grant");
}

/** Args: none. Input: eight Admin detail/form routes, synthetic API metadata.
 * Output: Promise<void>; verifies real rendered back-link/title separation, button wrapping and viewport fit.
 * Errors: overlap, page overflow, runtime errors or unexpected requests fail the CLI. No writes. */
async function runAdminLayoutFlow() {
  const routes=["/admin/users/user1/edit","/admin/users/new","/admin/feedback/report1","/admin/course-offerings/off1",
    "/admin/catalog/subjects/new","/admin/catalog/subjects/sub1/edit","/admin/catalog/semesters/new","/admin/catalog/semesters/sem1/edit"];
  for(const route of routes) {
    await command("Emulation.setDeviceMetricsOverride",{width:1440,height:1040,deviceScaleFactor:1,mobile:false});
    await visit(route,"ADMIN");
    await waitFor("!!document.querySelector('main form, main section') && !document.querySelector('main [role=alert]')");
    for(const width of [1440,1024,390]) {
      await command("Emulation.setDeviceMetricsOverride",{width,height:1040,deviceScaleFactor:1,mobile:width<500});
      const geometry=await evaluate(`(() => {
        const heading=document.querySelector('h1');const screen=heading.closest('main');
        const back=screen.querySelector(':scope > a');const box=back?.getBoundingClientRect();
        const content=screen.querySelector('form,section');
        return {pageFits:document.documentElement.scrollWidth<=innerWidth,gap:box ? content.getBoundingClientRect().top-box.bottom : null,
          backHeight:box?.height ?? null,buttonsFit:[...screen.querySelectorAll('form a, form button')].every(element=>{
            const range=document.createRange();range.selectNodeContents(element);const rects=[...range.getClientRects()];
            return rects.every(rect=>rect.top>=element.getBoundingClientRect().top && rect.bottom<=element.getBoundingClientRect().bottom);
          })};
      })()`);
      assert.equal(geometry.pageFits,true,`${route} must fit ${width}px`);
      if (geometry.gap!==null) assert.ok(geometry.gap>=12,`${route}: back link overlaps content or lacks gap (${geometry.gap}px) at ${width}px`);
      if (geometry.backHeight!==null) assert.ok(geometry.backHeight>=20,`${route}: back link has no layout box`);
      assert.equal(geometry.buttonsFit,true,`${route}: button label escapes border at ${width}px`);
    }
    if(route==="/admin/users/user1/edit") {
      await command("Emulation.setDeviceMetricsOverride",{width:1440,height:1040,deviceScaleFactor:1,mobile:false});
      const shot=await command("Page.captureScreenshot",{format:"png",captureBeyondViewport:false});
      const artifact=path.resolve(__dirname,"../../../.runtime/admin-user-edit-layout.png");
      fs.mkdirSync(path.dirname(artifact),{recursive:true});fs.writeFileSync(artifact,Buffer.from(shot.data,"base64"));
    }
    console.log(`PASS Admin detail layout desktop/tablet/mobile ${route}`);
  }
  assert.deepEqual(unexpected,[]);assert.deepEqual(runtimeErrors,[]);
}

/** Args: none. Input: intercepted synthetic Admin API fixtures only. Output: Promise<void>;
 * verifies real charts, period controls, retry/empty/unknown-cost states and responsive layout.
 * Errors: unexpected requests, runtime errors or failed assertions fail this CLI. */
async function runAdminInsightsFlow() {
  for (const route of ['/admin/dashboard','/admin/settings']) {
    usageDays=route.endsWith('dashboard')?30:7;
    await visit(route,'ADMIN');
    await waitFor(route.endsWith('dashboard') ? "!!document.querySelector('#token-chart-title') && !!document.querySelector('#user-distribution-title')" : "document.body.innerText.includes('Đăng ký tài khoản mới')");
    for (const width of [1440,1024,390]) {
      await command('Emulation.setDeviceMetricsOverride',{width,height:1040,deviceScaleFactor:1,mobile:width<500});
      assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true,`${route} overflow at ${width}px`);
      if (width===1440) {
        const shot=await command('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
        const artifact=path.resolve(__dirname,`../../../.runtime/admin-${route.endsWith('settings')?'usage':'overview'}-preview.png`);
        fs.mkdirSync(path.dirname(artifact),{recursive:true});fs.writeFileSync(artifact,Buffer.from(shot.data,'base64'));
        if (route.endsWith('dashboard')) {
          await evaluate("document.querySelector('#operational-stats-title').scrollIntoView({block:'start'})");
          const operationalShot=await command('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
          fs.writeFileSync(path.resolve(__dirname,'../../../.runtime/admin-operational-preview.png'),Buffer.from(operationalShot.data,'base64'));
          await evaluate('window.scrollTo(0,0)');
        }
      }
    }
    if (route.endsWith('dashboard')) {
      assert.equal(await evaluate("document.querySelector('#token-chart-title').closest('section').querySelectorAll('svg circle').length"),3);
      assert.equal(await evaluate("document.querySelector('#user-distribution-title').closest('section').querySelectorAll('svg circle').length"),4);
      assert.equal(await evaluate("document.querySelector('#operational-activity-title').closest('section').querySelectorAll('[role=img]').length"),4);
      assert.equal(await evaluate("document.querySelectorAll('main a').length"),0,'Dashboard must show statistics, not shortcuts');
    } else {
      assert.equal(await evaluate("document.querySelector('#ai-usage-title')===null"),true,'Settings must not contain AI tracking');
    }
  }
  usageDays=30;
  await visit('/admin/dashboard','ADMIN');
  await waitFor("!!document.querySelector('#token-chart-title')");
  assert.equal(await evaluate("document.body.innerText.includes('Số liệu chưa đầy đủ')"),true);
  usageDays=7; await fill('#ai-usage-period','7');
  await waitFor("!!document.querySelector('#token-chart-title') && document.querySelector('#ai-usage-period').value==='7'");
  usageUnavailable=true;
  await evaluate("document.querySelector('section[aria-labelledby=ai-usage-title] button').click()");
  await waitFor("!!document.querySelector('section[aria-labelledby=ai-usage-title] [role=alert]')");
  assert.equal(await evaluate("!!document.querySelector('#operational-activity-title')"),true);
  usageUnavailable=false; usageEmpty=true;
  await evaluate("document.querySelector('section[aria-labelledby=ai-usage-title] button').click()");
  await waitFor("document.body.innerText.includes('Chưa có lượt sử dụng AI được ghi nhận')");
  assert.deepEqual(unexpected,[]);assert.deepEqual(runtimeErrors,[]);
  console.log('PASS Admin charts/settings: filters, explicit incomplete usage, retry, empty state and 1440/1024/390px layouts');
}

/** Args: none. Input: synthetic Admin/Teacher/Student pages. Output: Promise<void>;
 * verifies duplicate intro titles are screen-reader-only while controls remain usable.
 * Errors: hidden controls, viewport overflow, runtime errors or unexpected API requests fail CLI. */
async function runPageIntrosFlow() {
  for (const [route, actor, control] of [
    ['/admin/catalog/subjects','ADMIN','main a[href="/admin/catalog/subjects/new"]'],
    ['/admin/catalog/semesters','ADMIN','main a[href="/admin/catalog/semesters/new"]'],
    ['/admin/users','ADMIN','main a[href="/admin/users/new"]'],
    ['/teacher/course-offerings','TEACHER','main a[href="/teacher/course-offerings/new"]'],
    ['/teacher/documents/upload','TEACHER','main input[type=file]'],
    ['/personal-documents','STUDENT','main label[for=personal-pdf-upload]'],
    ['/quiz/create','STUDENT','main textarea'],
  ]) {
    await command('Emulation.setDeviceMetricsOverride',{width:1440,height:1040,deviceScaleFactor:1,mobile:false});
    await visit(route,actor);
    await waitFor(`!!document.querySelector(${JSON.stringify(control)})`);
    assert.equal(await evaluate("!!document.querySelector('main h1').closest('.sr-only')"),true,route+' still shows a duplicate heading');
    if (route==='/admin/catalog/subjects') {
      assert.equal(await evaluate("document.querySelector('main').innerText.includes('Môn học được giảng viên chọn khi mở lớp.')"),false);
      const shot=await command('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
      fs.writeFileSync(path.resolve(__dirname,'../../../.runtime/admin-subjects-no-intro.png'),Buffer.from(shot.data,'base64'));
    }
    for (const width of [1440,390]) {
      await command('Emulation.setDeviceMetricsOverride',{width,height:1040,deviceScaleFactor:1,mobile:width<500});
      assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true,route+' overflows '+width);
    }
  }
  assert.deepEqual(unexpected,[]);assert.deepEqual(runtimeErrors,[]);
  console.log('PASS page introductions removed across three roles; actions and mobile layout retained');
}

/** Args: none. Input: fresh/enrolled/error Student fixtures and Teacher route.
 * Output: Promise<void>; proves own-subject totals, no catalog leak and removed semester bars.
 * Errors: wrong totals, fake empty state after failure or unexpected requests fail CLI. */
async function runStudentDashboardFlow() {
  studentOfferingFixtures=[];
  await visit("/dashboard","STUDENT");
  await waitFor("!!document.querySelector('section[aria-label=\"Số liệu học tập\"]')");
  assert.deepEqual(await evaluate("Array.from(document.querySelectorAll('section[aria-label=\"Số liệu học tập\"] strong')).map(node=>node.textContent)"),["0 môn","0 lớp","0 PDF","0 ngày"]);
  assert.equal(await evaluate("document.body.innerText.includes('Chưa tham gia lớp học phần')"),true);
  assert.deepEqual(catalogReads,[],"Fresh Student must not fetch the global subject/semester catalog");
  studentOfferingFixtures=[{...offering},{...offering,id:"off2",code:"FIX102",name:"Second class of same subject",materialsCount:99},
    {...offering,id:"archived",name:"Archived class",subjectId:"archived-subject",status:"ARCHIVED",materialsCount:20}];
  const publication={...document.publishedOfferings[0],offeringId:'off2'};
  dashboardMaterialFixtures=[
    {...document,publishedOfferings:[...document.publishedOfferings,...document.publishedOfferings,publication]},
    {...document,id:'supporting',materialType:'SUPPORTING_PDF'},
    {...document,id:'reference',materialType:'REFERENCE_PDF',publishedOfferings:[publication]},
    {...document,id:'second-slide',publishedOfferings:[publication]},
    {...document,id:'archived-document',publishedOfferings:[{...publication,offeringId:'archived'}]},
  ];
  holdDashboardMaterials=true;
  await command("Page.reload");
  await waitFor("document.body.innerText.includes('Bạn đang học 1 môn trong 2 lớp')");
  await waitFor("document.querySelectorAll('section[aria-label=\"Số liệu học tập\"] strong')[2]?.textContent==='Đang tải…'");
  assert.equal(await evaluate("document.body.innerText.includes('0 tài liệu PDF')"),false);
  for(let attempt=0;attempt<40 && heldDashboardMaterials.length===0;attempt++) await new Promise(resolve=>setTimeout(resolve,50));
  assert.ok(heldDashboardMaterials.length>0,'Material metadata must load independently of class cards');
  holdDashboardMaterials=false;
  for(const requestId of heldDashboardMaterials.splice(0)) await releaseChatRequest(requestId,200,page(dashboardMaterialFixtures));
  await waitFor("document.querySelectorAll('section[aria-label=\"Số liệu học tập\"] strong')[2]?.textContent==='5 PDF'");
  assert.deepEqual(await evaluate("Array.from(document.querySelectorAll('section[aria-label=\"Số liệu học tập\"] strong')).map(node=>node.textContent)"),["1 môn","2 lớp","5 PDF","0 ngày"]);
  assert.deepEqual(await evaluate("[...document.querySelectorAll('article')].map(node=>node.innerText.match(/\\d+ tài liệu PDF/)[0])"),['2 tài liệu PDF','3 tài liệu PDF']);
  assert.equal(await evaluate("document.body.innerText.includes('Archived class')"),false);
  await click('article a[href="/course-offerings/off1"]');
  await waitFor("document.body.innerText.includes('Học liệu (2)')");
  failDashboardMaterials=true;
  await visit('/dashboard','STUDENT');
  await waitFor("document.querySelectorAll('section[aria-label=\"Số liệu học tập\"] strong')[2]?.textContent==='Chưa tải được'");
  assert.equal(await evaluate("document.querySelectorAll('article').length"),2);
  assert.equal(await evaluate("document.body.innerText.includes('0 tài liệu PDF')"),false);
  failDashboardMaterials=false;
  dashboardMaterialFixtures=dashboardMaterialFixtures.filter(item=>item.id!=='supporting');
  await command('Page.reload');
  await waitFor("document.querySelectorAll('section[aria-label=\"Số liệu học tập\"] strong')[2]?.textContent==='4 PDF'");
  failStudentOfferingLoad=true;
  await command("Page.reload");
  await waitFor("document.body.innerText.includes('Synthetic class load failure')");
  assert.equal(await evaluate("document.body.innerText.includes('Chưa tham gia lớp học phần')"),false,"Failed API must not claim Student has zero classes");
  assert.equal(await evaluate("document.querySelector('section[aria-label=\"Số liệu học tập\"] strong').textContent"),"Chưa tải được");
  failStudentOfferingLoad=false;
  await visit("/teacher/assignments","TEACHER");
  await waitFor("document.body.innerText.includes('Fixture assignment')");
  assert.deepEqual(catalogReads,[],"Student/Teacher topbars must not fetch semester/subject catalog");
  assert.deepEqual(unexpected,[]);assert.deepEqual(runtimeErrors,[]);
  console.log("PASS Dashboard matches class materials despite missing/stale counts; async loading, failure, republishing, archived exclusion and fresh Student 0/0");
}

/** Args: none. Input: synthetic owned published/unpublished READY slides and an owned destination class.
 * Output: Promise<void>; checks source switching, exclusions, 10-source limit, range and generation payload.
 * Errors: hidden selections, invalid sources, lost limits or browser/API mismatch fail the CLI. */
async function runTeacherQuizSourcesFlow() {
  await visit('/teacher/quizzes/create?offeringId=off2','TEACHER');
  await waitFor("document.body.innerText.includes('Lớp chưa có slide PDF sẵn sàng')");
  assert.equal(await evaluate("document.querySelectorAll('input[type=checkbox]').length"),0);
  await click('input[name=sourceLocation][value=LIBRARY]');
  await waitFor("document.querySelectorAll('input[type=checkbox]').length===12");
  assert.equal(await evaluate("[...document.querySelectorAll('input[type=checkbox]')].some(node=>/Reference|Processing/.test(node.getAttribute('aria-label')))"),false);
  assert.equal(await evaluate("document.querySelectorAll('input[type=checkbox]:checked').length"),0);
  for(let index=0;index<11;index++) await click(`input[aria-label="Library slide ${index}"]`);
  await waitFor("document.body.innerText.includes('Chỉ được chọn tối đa 10 tài liệu')");
  assert.equal(await evaluate("document.querySelectorAll('input[type=checkbox]:checked').length"),10);
  await click('input[name=sourceLocation][value=CLASS]');
  await click('input[name=sourceLocation][value=LIBRARY]');
  assert.equal(await evaluate("document.querySelectorAll('input[type=checkbox]:checked').length"),0);
  await click('input[aria-label="Library slide 0"]');
  await click('input[aria-label="Fixture PDF"]');
  assert.equal(await evaluate("[...document.querySelectorAll('input[type=number]')].at(-1).value"),'2','Common page range must fit every selected slide');
  assert.equal(await evaluate("document.querySelector('form:has(input[name=sourceLocation]) select').value"),'off2');
  await fill('form:has(input[name=sourceLocation]) select','off1');
  assert.equal(await evaluate("document.querySelector('form:has(input[name=sourceLocation]) select').value"),'off1');
  await waitFor("document.querySelectorAll('input[type=checkbox]:checked').length===0");
  await click('input[name=sourceLocation][value=CLASS]');
  await waitFor("document.querySelectorAll('input[type=checkbox]').length===1");
  await click('input[name=sourceLocation][value=LIBRARY]');
  await click('input[aria-label="Library slide 0"]');
  await pointerClick('form:has(input[name=sourceLocation]) button[type=submit]');
  await waitFor("document.querySelector('form:has(input[name=sourceLocation]) button[type=submit]').disabled");
  for(let attempt=0;attempt<40 && heldTeacherQuizRequests.length===0;attempt++) await new Promise(resolve=>setTimeout(resolve,50));
  assert.equal(teacherQuizRequests.length,1);
  assert.deepEqual(teacherQuizRequests[0].documentIds,['private-0']);
  assert.equal(teacherQuizRequests[0].courseOfferingId,'off1');
  assert.equal(teacherQuizRequests[0].pageTo,8);
  assert.equal(await evaluate("document.querySelector('input[value=CLASS]').disabled || document.querySelector('input[value=CLASS]').closest('fieldset').disabled"),true);
  await releaseChatRequest(heldTeacherQuizRequests.shift(),200,{...draft,sourceDocumentIds:['private-0'],questions:[{...question,citation:{...question.citation,documentId:'private-0'}}]});
  await waitFor("location.pathname==='/teacher/quizzes/q1'");
  await visit('/teacher/quizzes/create?documentId=private-0&offeringId=off1','TEACHER');
  await waitFor("document.querySelector('input[value=LIBRARY]')?.checked && document.querySelector('input[aria-label=\"Library slide 0\"]')?.checked");
  assert.deepEqual(unexpected,[]);assert.deepEqual(runtimeErrors,[]);
  console.log('PASS Teacher Quiz class/library sources, unpublished owned slides, exclusions, max 10, shared page range, reset and generation payload');
}

/** Args: none. Input: synthetic archived class and rejecting/accepting Java responses.
 * Output: Promise<void>; checks list/detail delete confirmation, cancellation, failure and success navigation.
 * Errors: mutation without confirmation, fake success or missing delete on archive fails CLI. */
async function runClassDeleteFlow() {
  offering.status="ARCHIVED";
  await visit("/admin/course-offerings","ADMIN");
  await waitFor("!!document.querySelector('tbody') && document.body.innerText.includes('Fixture course')");
  await evaluate("Array.from(document.querySelectorAll('tbody button')).find(button=>button.textContent==='Xóa lớp').click()");
  await waitFor("!!document.querySelector('[role=dialog]')");
  assert.equal(classDeleteCalls,0);
  assert.equal(await evaluate("document.querySelector('[role=dialog]').textContent.includes('Lịch sử bài nộp, điểm và tài liệu gốc')"),true);
  await evaluate("Array.from(document.querySelectorAll('[role=dialog] button')).find(button=>button.textContent==='Hủy').click()");
  await waitFor("!document.querySelector('[role=dialog]')");
  assert.equal(classDeleteCalls,0);
  await visit("/admin/course-offerings/off1","ADMIN");
  await waitFor("!!document.querySelector('main section')");
  await evaluate("Array.from(document.querySelectorAll('main section button')).find(button=>button.textContent==='Xóa lớp').click()");
  rejectClassDeleteOnce=true;
  await evaluate("Array.from(document.querySelectorAll('[role=dialog] button')).find(button=>button.textContent==='Xóa lớp').click()");
  await waitFor("document.body.innerText.includes('Synthetic deletion failure')");
  assert.equal(classDeleteCalls,0);assert.equal(deletedOfferings.size,0);
  assert.equal(await evaluate("!!document.querySelector('[role=dialog]')"),true);
  await evaluate("Array.from(document.querySelectorAll('[role=dialog] button')).find(button=>button.textContent==='Xóa lớp').click()");
  await waitFor("location.pathname==='/admin/course-offerings' && document.body.innerText.includes('Không có lớp phù hợp')");
  assert.equal(classDeleteCalls,1);assert.equal(deletedOfferings.has("off1"),true);
  await command("Page.reload");await waitFor("document.body.innerText.includes('Không có lớp phù hợp')");
  // The list action also removes the row only after the real 204 contract is fulfilled.
  deletedOfferings.clear();await command("Page.reload");await waitFor("document.body.innerText.includes('Fixture course')");
  await evaluate("Array.from(document.querySelectorAll('tbody button')).find(button=>button.textContent==='Xóa lớp').click()");
  await evaluate("Array.from(document.querySelectorAll('[role=dialog] button')).find(button=>button.textContent==='Xóa lớp').click()");
  await waitFor("document.body.innerText.includes('Đã xóa lớp học phần.') && document.body.innerText.includes('Không có lớp phù hợp')");
  assert.equal(classDeleteCalls,2);assert.deepEqual(unexpected,[]);assert.deepEqual(runtimeErrors,[]);
  console.log("PASS archived class delete from list/detail: confirmation/cancel, retained dialog on failure, 204 and hidden row after reload");
}

/** Args: none. Input: simulated shared-cookie identities, storage/focus signals and server denials.
 * Output: Promise<void>; proves stale roles clear, same-role account changes reload, logout syncs and failures do not replay writes.
 * Errors: stale UI, role bypass, extra join attempts or false logout on 5xx fail this fixture-only CLI. */
async function runSessionSyncFlow() {
  await visit("/course-offerings","STUDENT");
  await waitFor("document.body.innerText.includes('Lớp học phần của bạn')");
  role="TEACHER"; // The server cookie has changed; the mounted tab still has its Student context.
  await fill('main input[placeholder*="mã"]',"JOIN-SYN123");
  await evaluate("Array.from(document.querySelectorAll('main button')).find(button=>button.textContent.includes('Tham gia')).click()");
  await waitFor("location.pathname==='/teacher/dashboard' && !!document.querySelector('h1')");
  assert.equal(sessionRequests.filter(x=>x==='POST /student/course-enrollments/join').length,1,"A denied join must never be replayed");
  assert.equal(await evaluate("document.body.innerText.includes('Lớp học phần của bạn')"),false);
  console.log("PASS stale Student tab detects Teacher cookie after generic 403; no mutation retry");
  await visit("/course-offerings","STUDENT");
  await waitFor("document.body.innerText.includes('Lớp học phần của bạn')");
  meUnavailable=true;
  const readsBefore=sessionRequests.filter(x=>x==='GET /me').length;
  await evaluate("window.dispatchEvent(new Event('studyflow:session-check'))");
  await waitFor(`${JSON.stringify(true)} && document.body.innerText.includes('Lớp học phần của bạn')`);
  for(let attempt=0;attempt<30 && sessionRequests.filter(x=>x==='GET /me').length===readsBefore;attempt++) await new Promise(resolve=>setTimeout(resolve,50));
  assert.ok(sessionRequests.filter(x=>x==='GET /me').length>readsBefore);
  assert.equal(await evaluate("location.pathname"),"/course-offerings","Temporary /me failure must not log out");
  meUnavailable=false;
  fixtureActorId="second-student";
  await evaluate("window.dispatchEvent(new StorageEvent('storage',{key:'studyflow:session-change',newValue:'opaque-change-marker'}))");
  await waitFor("location.pathname==='/dashboard' && document.body.innerText.includes('Xin chào')");
  console.log("PASS same-role account change reloads to clear previous account state; 5xx retains session");
  sessionValid=false;
  await evaluate("window.dispatchEvent(new StorageEvent('storage',{key:'studyflow:session-change',newValue:'logout-marker'}))");
  await waitFor("location.pathname==='/login' && !!document.querySelector('input[type=password]')");
  assert.equal(await evaluate("document.body.innerText.includes('Đang xác thực quyền truy cập')"),false);
  console.log("PASS cross-tab logout reaches login without a stuck initial spinner");
  sessionValid=true;fixtureActorId="fixture-actor";
  await visit("/course-offerings","STUDENT");await waitFor("document.body.innerText.includes('Lớp học phần của bạn')");
  role="TEACHER";
  await evaluate("window.dispatchEvent(new Event('focus'))");
  await waitFor("location.pathname==='/teacher/dashboard' && !!document.querySelector('h1')");
  assert.deepEqual(unexpected,[]);assert.deepEqual(runtimeErrors,[]);
  console.log("PASS returning focus revalidates role even without storage signals");
}

/** Args: intercepted request id and HTTP result. Returns: void after synthetic response.
 * Errors: protocol failures propagate unless the browser already canceled that request. No network/real data. */
async function releaseChatRequest(requestId, responseCode, result) {
  try {
    await command("Fetch.fulfillRequest",{requestId,responseCode,responseHeaders:[{name:"Content-Type",value:"application/json"},{name:"Access-Control-Allow-Origin",value:origin},{name:"Access-Control-Allow-Credentials",value:"true"}],body:Buffer.from(JSON.stringify(result)).toString("base64")});
  } catch(error) { if(!/Invalid InterceptionId|Invalid requestId|not found/i.test(error.message)) throw error; }
}

/** Args: none. Input: owner PDF fixtures plus delayed/failed history and delayed AI response.
 * Returns: void; verifies independent source rendering, stop/resend, Markdown/math/citation and retry.
 * Errors: missing/unsafe UI, late answer or unexpected request fails CLI. No live AI or user content. */
async function runPersonalAiFlow() {
  await command('Emulation.setDeviceMetricsOverride',{width:1440,height:1100,deviceScaleFactor:1,mobile:false});
  await visit("/personal-documents#personal-ai-assistant","STUDENT");
  const historyWaitStarted=Date.now();
  await waitFor("document.querySelectorAll('main aside button strong').length===4");
  await waitFor("document.querySelector('nav[aria-label=\"Lịch sử hội thoại\"]').textContent.includes('Đang tải lịch sử')");
  assert.equal(await evaluate("document.querySelector('nav[aria-label=\"Lịch sử hội thoại\"]').getBoundingClientRect().right <= document.querySelector('section[aria-label=\"Nội dung hỏi đáp\"]').getBoundingClientRect().left+1"),true);
  assert.ok(heldChatHistoryRequests.length>0);
  await evaluate("document.querySelector('main aside button strong').closest('button').click()");
  assert.equal(await evaluate("document.querySelectorAll('main aside button strong').length"),4);
  await fill('main textarea','Synthetic first prompt');await click('[aria-label="Gửi yêu cầu"]');
  await waitFor("!!document.querySelector('[aria-label=\"Dừng trả lời\"]')");
  for(let attempt=0;attempt<40 && heldChatAnswerRequests.length===0;attempt++) await new Promise(resolve=>setTimeout(resolve,50));
  assert.equal(chatMessageCalls,1);
  await click('[aria-label="Dừng trả lời"]');
  await waitFor("document.body.innerText.includes('Đã dừng chờ phản hồi') && !!document.querySelector('[aria-label=\"Gửi yêu cầu\"]')");
  await waitFor("document.querySelector('main textarea').value==='Synthetic first prompt'");
  assert.equal(await evaluate("document.body.innerText.includes('Không kết nối được máy chủ')"),false);
  holdChatAnswer=false;
  await fill('main textarea','Synthetic second prompt');await click('[aria-label="Gửi yêu cầu"]');
  await waitFor("!!document.querySelector('main .katex-display') && !!document.querySelector('main h3')");
  for(const requestId of heldChatAnswerRequests.splice(0)) {
    try { await releaseChatRequest(requestId,200,{...richAnswer,content:'STALE_CANCELED_ANSWER'}); }
    catch(error) { if(!/Invalid InterceptionId|Invalid requestId|not found/i.test(error.message)) throw error; }
  }
  assert.equal(chatMessageCalls,2);
  assert.equal(await evaluate("document.body.innerText.includes('STALE_CANCELED_ANSWER') || document.body.innerText.includes('chunk:') || /[\\uE200\\uE201\\uE202]/.test(document.body.innerText)"),false);
  assert.equal(await evaluate("!!document.querySelector('main section strong') && !!document.querySelector('main section em') && !!document.querySelector('main section ul li')"),true);
  assert.equal(await evaluate("!!document.querySelector('main img[src=x]')"),false);
  // Keep history pending past the former 15-second cutoff while a new chat completes normally.
  await new Promise(resolve=>setTimeout(resolve,Math.max(0,16000-(Date.now()-historyWaitStarted))));
  assert.equal(await evaluate("document.querySelector('nav[aria-label=\"Lịch sử hội thoại\"]').textContent.includes('Đang tải lịch sử') && !document.body.innerText.includes('Tải lịch sử hội thoại quá lâu')"),true);
  for(const requestId of heldChatHistoryRequests.splice(0)) await releaseChatRequest(requestId,503,{code:"SERVICE_UNAVAILABLE",message:"Synthetic history failure"});
  for(let attempt=0;attempt<60 && heldChatHistoryRequests.length===0;attempt++) await new Promise(resolve=>setTimeout(resolve,150));
  assert.ok(heldChatHistoryRequests.length>0,'Temporary history failure must retry in the background');
  assert.equal(await evaluate("document.body.innerText.includes('Synthetic history failure')"),false);
  holdChatHistory=false;
  const oldConversation={...personalConversation,id:'historical-conversation',title:'Previously saved history'};
  for(const requestId of heldChatHistoryRequests.splice(0)) await releaseChatRequest(requestId,200,page([oldConversation]));
  await waitFor("document.querySelector('nav[aria-label=\"Lịch sử hội thoại\"]').textContent.includes('Previously saved history') && !document.querySelector('nav[aria-label=\"Lịch sử hội thoại\"]').textContent.includes('Đang tải lịch sử')");
  assert.equal(await evaluate("document.querySelector('nav[aria-label=\"Lịch sử hội thoại\"]').textContent.includes('Synthetic first prompt') && !!document.querySelector('main .katex-display') && document.querySelector('main aside').textContent.includes('1/10')"),true);
  await command('Emulation.setDeviceMetricsOverride',{width:1920,height:1100,deviceScaleFactor:1,mobile:false});
  assert.equal(await evaluate("document.querySelector('main').getBoundingClientRect().width>1280 && parseFloat(getComputedStyle(document.querySelector('main')).paddingLeft)<=24"),true);
  const preview=await command('Page.captureScreenshot',{format:'png',captureBeyondViewport:true});
  const previewDirectory=path.resolve(process.cwd(),'../../.runtime');
  fs.mkdirSync(previewDirectory,{recursive:true});
  fs.writeFileSync(path.join(previewDirectory,'personal-ai-smoke.png'),Buffer.from(preview.data,'base64'));
  await evaluate("Array.from(document.querySelectorAll('main button')).find(button=>button.textContent.trim()==='Trang 1').click()");
  await waitFor("!!document.querySelector('[aria-label=\"Chi tiết trích dẫn\"]')");
  assert.equal(await evaluate("document.querySelector('[aria-label=\"Chi tiết trích dẫn\"] aside').getBoundingClientRect().width>=700"),true);
  assert.equal(await evaluate("parseFloat(getComputedStyle(document.querySelector('[aria-label=\"Đoạn trích từ tài liệu\"]')).fontSize)>=16"),true);
  assert.equal(await evaluate("document.querySelector('[aria-label=\"Chi tiết trích dẫn\"] details').open"),false);
  const cleanedExcerpt=await evaluate("document.querySelector('[aria-label=\"Đoạn trích từ tài liệu\"]').textContent");
  assert.match(cleanedExcerpt,/Trọng số/);assert.match(cleanedExcerpt,/Ưu điểm/);assert.match(cleanedExcerpt,/Nhược điểm/);
  assert.equal((cleanedExcerpt.match(/Trọng số/g)||[]).length,1);
  assert.doesNotMatch(cleanedExcerpt,/Tr ọng|đi ểm|Như ợc|PTIT/);
  assert.equal(await evaluate("document.querySelector('[aria-label=\"Chi tiết trích dẫn\"] details p').textContent.includes('Tr ọng')"),true);
  const citationPreview=await command('Page.captureScreenshot',{format:'png'});
  fs.writeFileSync(path.join(previewDirectory,'personal-citation-clean.png'),Buffer.from(citationPreview.data,'base64'));
  await click('[aria-label="Đóng chi tiết trích dẫn"]');
  failPersonalDocuments=true;
  await command("Page.reload");
  await waitFor("document.body.innerText.includes('Synthetic PDF load failure')");
  failPersonalDocuments=false;
  await evaluate("Array.from(document.querySelectorAll('main aside button')).find(button=>button.textContent==='Thử tải lại tài liệu').click()");
  await waitFor("document.querySelectorAll('main aside button strong').length===4");
  await waitFor("document.querySelector('nav[aria-label=\"Lịch sử hội thoại\"] button[aria-current=\"true\"]')!==null");
  holdConversationDetails=true;
  await click('nav[aria-label="Lịch sử hội thoại"] button[aria-current="true"]');
  await waitFor("document.querySelector('nav[aria-label=\"Lịch sử hội thoại\"]').textContent.includes('Đang tải…')");
  for(let attempt=0;attempt<40 && heldConversationDetailsRequests.length===0;attempt++) await new Promise(resolve=>setTimeout(resolve,50));
  assert.ok(heldConversationDetailsRequests.length>0);
  holdConversationDetails=false;
  for(const requestId of heldConversationDetailsRequests.splice(0)) await releaseChatRequest(requestId,200,{...personalConversation,messages:[{...richAnswer,content:richAnswer.content.repeat(16)}]});
  await waitFor("!!document.querySelector('main .katex-display') && !document.querySelector('nav[aria-label=\"Lịch sử hội thoại\"]').textContent.includes('Đang tải…')");
  await waitFor("document.querySelector('[aria-label=\"Tin nhắn hội thoại\"]').scrollHeight>document.querySelector('[aria-label=\"Tin nhắn hội thoại\"]').clientHeight");
  assert.equal(await evaluate("document.documentElement.scrollHeight<=innerHeight+1 && document.querySelector('main textarea').getBoundingClientRect().bottom<=innerHeight"),true,'Chat must stay in one viewport with the composer visible');
  const composerTop=await evaluate("document.querySelector('main textarea').getBoundingClientRect().top");
  await evaluate("(() => {const log=document.querySelector('[aria-label=\"Tin nhắn hội thoại\"]');log.scrollTop=log.scrollHeight;})()");
  assert.equal(await evaluate("document.querySelector('main textarea').getBoundingClientRect().top"),composerTop,'Scrolling messages must not move the composer');
  await command('Emulation.setDeviceMetricsOverride',{width:1366,height:768,deviceScaleFactor:1,mobile:false});
  assert.equal(await evaluate("document.documentElement.scrollHeight<=innerHeight+1 && document.querySelector('main textarea').getBoundingClientRect().bottom<=innerHeight"),true,'Short desktop viewport must keep the composer visible');
  await command('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  assert.equal(await evaluate("document.documentElement.scrollWidth<=window.innerWidth+1"),true);
  assert.equal(await evaluate("document.documentElement.scrollHeight<=innerHeight+1 && document.querySelector('main textarea').getBoundingClientRect().bottom<=innerHeight"),true,'Mobile chat must also fit one viewport');
  await click('[aria-label="Mở nguồn tài liệu"]');
  assert.equal(await evaluate("getComputedStyle(document.querySelector('aside[aria-label=\"Nguồn tài liệu\"]')).display!=='none'"),true);
  await click('[aria-label="Đóng nguồn tài liệu"]');
  await click('[aria-label="Mở lịch sử hội thoại"]');
  assert.equal(await evaluate("getComputedStyle(document.querySelector('nav[aria-label=\"Lịch sử hội thoại\"]')).display!=='none'"),true);
  await click('[aria-label="Đóng lịch sử hội thoại"]');
  await evaluate("Array.from(document.querySelectorAll('main button')).find(button=>button.textContent.includes('Quay lại kho tài liệu')).click()");
  await waitFor("!document.getElementById('personal-ai-assistant') && document.body.innerText.includes('Kho Tài liệu Cá nhân')");
  assert.equal(await evaluate("getComputedStyle(document.querySelector('main[data-app-content]')).overflowY!=='hidden'"),true,'Returning to the library must restore normal page scrolling');
  assert.deepEqual(unexpected,[]);assert.deepEqual(runtimeErrors,[]);
  console.log('PASS Personal AI: history stays loading past 15s during chat, retries/merges without losing new session; full-width layout, stop, citations and mobile fit');
}

/** Args: none. Input: held synthetic optional statistics/enrollment responses.
 * Output: void; verifies class content renders before optional results and class metadata is not refetched.
 * Errors: blocking page render, duplicated list reads or runtime/API mismatch fail CLI. */
async function runLoadingPerformanceFlow() {
  await visit('/dashboard','STUDENT');
  await waitFor("document.body.innerText.includes('Fixture course') && document.body.innerText.includes('Đang tải mục tiêu ngày')");
  assert.ok(heldDashboardRequests.length>0,'Optional statistics must still be pending when classes render');
  holdDashboardStats=false;
  for(const held of heldDashboardRequests.splice(0)) await releaseChatRequest(held.requestId,200,fixture(held.endpoint,'GET',{}));
  await waitFor("!document.body.innerText.includes('Đang tải mục tiêu ngày')");
  await visit('/teacher/course-offerings','TEACHER');
  await waitFor("document.body.innerText.includes('Fixture course') && document.body.innerText.includes('Mở không gian lớp')");
  assert.ok(heldEnrollmentRequests.length>0,'Class cards should render before enrollment counts finish');
  const listReads=performanceRequests.filter(endpoint=>endpoint==='/teacher/course-offerings').length;
  assert.ok(listReads<=2,`Each Strict Mode mount should fetch the class list once, got ${listReads}`);
  holdEnrollments=false;
  for(const held of heldEnrollmentRequests.splice(0)) await releaseChatRequest(held.requestId,200,fixture(held.endpoint,'GET',{}));
  assert.deepEqual(unexpected,[]);assert.deepEqual(runtimeErrors,[]);
  console.log('PASS classes render before optional statistics/enrollment counts, with one class-list request per load');
}

/** Args: none. Input: three-role synthetic fixtures and representative lists/forms/details.
 * Output: void; verifies page wrappers fill desktop space and stay within the mobile viewport.
 * Errors: narrow page, duplicated outer padding, horizontal overflow or fixture failure fail the CLI. */
async function runWideLayoutFlow() {
  const routes=[
    ['ADMIN','/admin/users'],['ADMIN','/admin/users/user1/edit'],['ADMIN','/admin/users/new'],
    ['ADMIN','/admin/catalog/subjects/new'],['ADMIN','/admin/catalog/semesters/new'],['ADMIN','/admin/feedback/report1'],
    ['TEACHER','/teacher/assignments'],['TEACHER','/teacher/assignments/new?offeringId=off1'],
    ['TEACHER','/teacher/documents/upload'],['TEACHER','/teacher/course-offerings/new'],
    ['STUDENT','/assignments'],['STUDENT','/quiz/create'],['STUDENT','/plan/new']
  ];
  const selectedRole=process.argv.find(argument=>argument.startsWith('--wide-role='))?.split('=')[1];
  assert.ok(!selectedRole || ['STUDENT','TEACHER','ADMIN'].includes(selectedRole),'Unknown wide-layout role');
  const selectedRoutes=selectedRole ? routes.filter(([actor])=>actor===selectedRole) : routes;
  for(const [actor,route] of selectedRoutes) {
    await command('Emulation.setDeviceMetricsOverride',{width:1920,height:1080,deviceScaleFactor:1,mobile:false});
    await visit(route,actor);
    await waitFor("!!document.querySelector('main[data-app-content]')");
    const dimensions=await evaluate("(() => { const shell=document.querySelector('main[data-app-content]'); const inner=shell.querySelector('main'); const css=getComputedStyle(shell); return {width:shell.getBoundingClientRect().width,available:shell.clientWidth-parseFloat(css.paddingLeft)-parseFloat(css.paddingRight),inner:inner?.getBoundingClientRect().width,padding:inner?parseFloat(getComputedStyle(inner).paddingLeft):0}; })()");
    assert.ok(dimensions.width>1280,`${actor} ${route}: outer content is capped`);
    if(dimensions.inner!==undefined) assert.ok(Math.abs(dimensions.inner-dimensions.available)<=2,`${actor} ${route}: nested page remains narrow ${JSON.stringify(dimensions)}`);
    assert.equal(dimensions.padding,0,`${actor} ${route}: duplicate nested padding`);
    await command('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
    assert.equal(await evaluate("document.documentElement.scrollWidth<=innerWidth+1"),true,`${actor} ${route}: mobile overflow`);
  }
  assert.deepEqual(unexpected,[]);assert.deepEqual(runtimeErrors,[]);
  console.log(`PASS ${selectedRoutes.length} ${selectedRole || 'Student/Teacher/Admin'} feature pages fill desktop width and fit mobile without duplicate page padding`);
}

/** Args: none. Input: held page-aware Tutor/history responses and safe PNG fixture.
 * Output: void; proves immediate question visibility, hidden intro, captured page, math and failure/reload behavior.
 * Errors: missing/duplicated question, raw formatting, lost composer draft or API mismatch fail CLI. */
async function runSlideTutorFlow() {
  await command('Emulation.setDeviceMetricsOverride',{width:1440,height:1100,deviceScaleFactor:1,mobile:false});
  await visit('/materials/doc1/viewer','STUDENT');
  await waitFor("!!document.querySelector('aside[aria-label=\"AI Tutor theo slide\"]')");
  const noteSelector='section[aria-label="Ghi chú trang 1"]';
  await waitFor(`!!document.querySelector('${noteSelector} textarea')`);
  assert.equal(await evaluate(`document.querySelector('${noteSelector} button:last-child').disabled`),true,'Unchanged note must not be saved');
  await fill(`${noteSelector} textarea`,'Synthetic saved note');
  await pointerClick(`${noteSelector} div:last-child button`);
  await waitFor(`document.querySelector('${noteSelector} textarea').value==='Synthetic saved note' && document.querySelector('${noteSelector} div:last-child button').disabled`);
  assert.equal(pageNoteFixtures.get(1)?.content,'Synthetic saved note');
  await click('aside[aria-label="AI Tutor theo slide"] button[aria-expanded]');
  await waitFor("document.body.innerText.includes('Đang tải lịch sử AI Tutor')");
  const asked='Định lý De Morgan là gì?';
  await fill('#tutor-question',asked);
  await pointerClick('aside[aria-label="AI Tutor theo slide"] button[type="submit"]');
  await waitFor("!!document.querySelector('[data-testid=\"tutor-question\"]') && document.querySelector('[data-testid=\"tutor-scroll-region\"]').textContent.includes('AI Tutor đang trả lời theo trang 1')");
  assert.equal(await evaluate("document.querySelector('#tutor-question').value"),'');
  assert.equal(await evaluate("document.querySelector('[data-testid=\"tutor-scroll-region\"]').textContent.includes('Đặt câu hỏi về slide đang xem')"),false);
  assert.equal(await evaluate("document.querySelectorAll('[data-testid=\"tutor-question\"]').length"),1);
  holdTutorHistory=false;
  for(const requestId of heldTutorHistoryRequests.splice(0)) await releaseChatRequest(requestId,200,tutorHistoryFixture);
  await click('[aria-label="Slide sau"]');
  assert.equal(await evaluate("document.querySelector('[data-testid=\"tutor-question\"]').textContent.includes('Hỏi tại trang 1')"),true);
  await fill('#tutor-question','Synthetic next draft');
  for(let attempt=0;attempt<40 && heldTutorAnswerRequests.length===0;attempt++) await new Promise(resolve=>setTimeout(resolve,50));
  assert.equal(tutorQuestionRequests.length,1);
  assert.equal(tutorQuestionRequests[0].endpoint,'/student/materials/doc1/pages/1/tutor');
  tutorHistoryFixture.messages=[{id:'user1',role:'USER',pageNumber:1,content:asked,status:null,citations:[],createdAt:timestamp},{id:'assistant1',role:'ASSISTANT',pageNumber:1,content:deMorganAnswer,status:'ANSWERED',citations:tutorReply.citations,createdAt:timestamp}];
  for(const requestId of heldTutorAnswerRequests.splice(0)) await releaseChatRequest(requestId,200,tutorReply);
  await waitFor("document.querySelectorAll('[data-testid=\"tutor-answer\"] .katex-display').length===2");
  assert.equal(await evaluate("document.querySelector('#tutor-question').value"),'Synthetic next draft');
  assert.equal(await evaluate("document.querySelector('[data-testid=\"tutor-answer\"] ol[start=\"2\"]')!==null"),true);
  assert.equal(await evaluate("document.querySelector('[data-testid=\"tutor-answer\"]').innerText.includes('chunk:')"),false);
  assert.equal(await evaluate("document.querySelector('[data-testid=\"tutor-answer\"] strong').textContent"),'AND thành OR');
  assert.equal(await evaluate("document.querySelectorAll('[data-testid=\"tutor-question\"]').length"),1);
  await waitFor("(() => {const question=document.querySelector('[data-testid=\"tutor-question\"]').getBoundingClientRect();const region=document.querySelector('[data-testid=\"tutor-scroll-region\"]').getBoundingClientRect();return question.top>=region.top && question.bottom<=region.bottom;})()");
  const preview=await command('Page.captureScreenshot',{format:'png',captureBeyondViewport:true});
  const previewDirectory=path.resolve(process.cwd(),'../../.runtime');fs.mkdirSync(previewDirectory,{recursive:true});
  fs.writeFileSync(path.join(previewDirectory,'slide-tutor-question-math.png'),Buffer.from(preview.data,'base64'));
  rejectTutorQuestion=true;
  await evaluate("document.querySelector('#tutor-question').closest('form').requestSubmit()");
  await waitFor("document.querySelector('[data-testid=\"tutor-scroll-region\"]').textContent.includes('Synthetic Tutor failure')");
  assert.equal(await evaluate("document.querySelectorAll('[data-testid=\"tutor-question\"]').length"),2);
  assert.equal(await evaluate("document.querySelector('#tutor-question').value"),'Synthetic next draft');
  assert.equal(await evaluate("document.querySelector('[data-testid=\"tutor-scroll-region\"]').textContent.includes('Đặt câu hỏi về slide đang xem')"),false);
  await command('Page.reload');
  await waitFor("!!document.querySelector('aside[aria-label=\"AI Tutor theo slide\"]')");
  await waitFor("document.querySelector('section[aria-label=\"Ghi chú trang 1\"] textarea')?.value==='Synthetic saved note'");
  await click('aside[aria-label="AI Tutor theo slide"] button[aria-expanded]');
  await waitFor("document.querySelectorAll('[data-testid=\"tutor-answer\"] .katex-display').length===2");
  assert.equal(await evaluate("document.querySelectorAll('[data-testid=\"tutor-question\"]').length"),1);
  assert.equal(await evaluate("document.querySelector('[data-testid=\"tutor-scroll-region\"]').textContent.includes('Đặt câu hỏi về slide đang xem')"),false);
  assert.deepEqual(unexpected,[]);assert.deepEqual(runtimeErrors,[]);
  console.log('PASS actual pointer Send/Save, persisted page note, Tutor pending/history, captured page, De Morgan math, failure and reload');
}

/** Args: none. Input: synthetic slide and versioned private annotation API.
 * Output: void; exercises real pointer gestures, toggle/hide, history, zoom/resize, page/reload and conflict.
 * Errors: missing geometry, lost marks, incorrect persistence or unexpected HTTP fails CLI. */
async function runSlideAnnotationsFlow() {
  await command('Emulation.setDeviceMetricsOverride',{width:1440,height:1100,deviceScaleFactor:1,mobile:false});
  await visit('/materials/doc1/viewer','STUDENT');
  await waitFor("!!document.querySelector('[data-testid=\"slide-mark-overlay\"]') && document.body.innerText.includes('Đã đồng bộ đánh dấu')");
  assert.equal(await evaluate("document.querySelector('#slide-mark-toolbar')===null"),true);
  await click('[aria-controls="slide-mark-toolbar"]');
  /** @param {string} label Tool label. @returns {Promise<void>} Clicks that tool; errors propagate. */
  const tool=async(label)=>{await evaluate(`Array.from(document.querySelectorAll('#slide-mark-toolbar button')).find(button=>button.textContent===${JSON.stringify(label)}).click()`);};
  /** @param {number[]} from Normalized start. @param {number[]} to Normalized end.
   * @returns {Promise<void>} Real captured mouse gesture on SVG. @throws Browser/protocol error. */
  const draw=async(from,to)=>{
    await evaluate("document.querySelector('[data-testid=\"slide-mark-overlay\"]').scrollIntoView({block:'center'})");
    const rect=await evaluate("(() => {const rect=document.querySelector('[data-testid=\"slide-mark-overlay\"]').getBoundingClientRect();return {x:rect.x,y:rect.y,w:rect.width,h:rect.height};})()");
    const x=rect.x+rect.w*from[0],y=rect.y+rect.h*from[1];
    await command('Input.dispatchMouseEvent',{type:'mouseMoved',x,y});
    await command('Input.dispatchMouseEvent',{type:'mousePressed',x,y,button:'left',buttons:1,clickCount:1});
    for(let i=1;i<=8;i++) await command('Input.dispatchMouseEvent',{type:'mouseMoved',x:rect.x+rect.w*(from[0]+(to[0]-from[0])*i/8),y:rect.y+rect.h*(from[1]+(to[1]-from[1])*i/8),buttons:1});
    await command('Input.dispatchMouseEvent',{type:'mouseReleased',x:rect.x+rect.w*to[0],y:rect.y+rect.h*to[1],button:'left',buttons:0,clickCount:1});
  };
  await tool('Khoanh tròn'); await draw([.2,.2],[.6,.6]);
  await waitFor("document.querySelectorAll('[data-mark-id]').length===1 && document.body.innerText.includes('Đã đồng bộ đánh dấu')");
  assert.equal(savedAnnotations.get(1).marks[0].type,'ellipse');
  const geometry=await evaluate("document.querySelector('[data-mark-id] ellipse').outerHTML");
  await click('[aria-label="Phóng to slide"]');
  assert.equal(await evaluate("document.querySelector('[data-mark-id] ellipse').outerHTML"),geometry);
  await command('Emulation.setDeviceMetricsOverride',{width:1000,height:900,deviceScaleFactor:1,mobile:false});
  assert.equal(await evaluate("document.querySelector('[data-mark-id] ellipse').outerHTML"),geometry);
  await click('[aria-controls="slide-mark-toolbar"]');
  assert.equal(await evaluate("document.querySelector('#slide-mark-toolbar')===null && document.querySelectorAll('[data-mark-id]').length===1 && document.querySelector('[data-testid=\"slide-mark-overlay\"]').style.pointerEvents==='none'"),true);
  await evaluate("Array.from(document.querySelectorAll('button')).find(button=>button.textContent==='Ẩn đánh dấu').click()");
  assert.equal(await evaluate("document.querySelectorAll('[data-mark-id]').length"),0);
  await evaluate("Array.from(document.querySelectorAll('button')).find(button=>button.textContent==='Hiện đánh dấu').click()");
  await click('[aria-controls="slide-mark-toolbar"]');
  await click('[aria-label="Hoàn tác đánh dấu"]');
  await waitFor("document.querySelectorAll('[data-mark-id]').length===0");
  await click('[aria-label="Làm lại đánh dấu"]');
  await waitFor("document.querySelectorAll('[data-mark-id]').length===1 && document.body.innerText.includes('Đã đồng bộ đánh dấu')");
  await click('[aria-label="Slide sau"]');
  await waitFor("document.querySelectorAll('[data-mark-id]').length===0 && document.body.innerText.includes('Đã đồng bộ đánh dấu')");
  await tool('Tô sáng'); await draw([.15,.25],[.5,.35]);
  await tool('Bút vẽ'); await draw([.3,.5],[.7,.6]);
  await waitFor("document.querySelectorAll('[data-mark-id]').length===2 && document.body.innerText.includes('Đã đồng bộ đánh dấu')");
  assert.deepEqual(savedAnnotations.get(2).marks.map(mark=>mark.type),['highlight','pen']);
  await tool('Tẩy'); await draw([.3,.3],[.35,.3]);
  await waitFor("document.querySelectorAll('[data-mark-id]').length===1 && document.body.innerText.includes('Đã đồng bộ đánh dấu')");
  await click('[aria-label="Slide trước"]');
  await waitFor("document.querySelectorAll('[data-mark-id]').length===1 && !!document.querySelector('[data-mark-id] ellipse')");
  await command('Page.reload');
  await waitFor("document.querySelectorAll('[data-mark-id]').length===1 && document.body.innerText.includes('Đã đồng bộ đánh dấu')");
  assert.equal(await evaluate("document.querySelector('#slide-mark-toolbar')===null"),true);
  await click('[aria-controls="slide-mark-toolbar"]'); await tool('Bút vẽ');
  await command('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth+1'),true,'Annotation toolbar must fit mobile');
  const screenshot=await command('Page.captureScreenshot',{format:'png'});
  const screenshotPath=path.join(__dirname,'../../../tmp/slide-annotation-mobile.png');
  fs.mkdirSync(path.dirname(screenshotPath),{recursive:true});fs.writeFileSync(screenshotPath,Buffer.from(screenshot.data,'base64'));
  await command('Emulation.setDeviceMetricsOverride',{width:1440,height:1100,deviceScaleFactor:1,mobile:false});
  rejectAnnotationOnce=true; await draw([.3,.7],[.6,.8]);
  await waitFor("document.body.innerText.includes('Synthetic concurrent annotation edit')");
  assert.equal(await evaluate("document.querySelectorAll('[data-mark-id]').length"),2);
  assert.equal(savedAnnotations.get(1).marks.length,1,'A conflict must retain the new local mark without overwriting the server');
  assert.deepEqual(unexpected,[]); assert.deepEqual(runtimeErrors,[]);
  console.log('PASS annotation toggle, circle/highlight/pen/eraser, undo/redo, zoom/resize, page/reload persistence and conflict protection');
}

/** Args: none. Input: held synthetic Quiz requests. Output: Promise<void>; verifies cancellation/idempotency, answer disclosure and viewport scrolling. Errors: assertion/API mismatch fails run. */
async function runQuizGenerationFlow() {
  await command('Emulation.setDeviceMetricsOverride',{width:1366,height:768,deviceScaleFactor:1,mobile:false});
  await visit('/quiz/create','STUDENT');
  await waitFor("document.querySelectorAll('form input[type=checkbox]').length===4");
  await click('form[aria-label="Yêu cầu sinh Quiz"] input[type=checkbox]');
  await fill('#quiz-prompt','Tạo 10 câu mức độ khó');
  await evaluate("document.querySelector('form[aria-label=\"Yêu cầu sinh Quiz\"]').requestSubmit();document.querySelector('form[aria-label=\"Yêu cầu sinh Quiz\"]').requestSubmit()");
  await waitFor("document.body.innerText.includes('AI đang xử lý tài liệu')");
  for(let i=0;i<40 && quizGenerationRequests.length<1;i++) await new Promise(resolve=>setTimeout(resolve,50));
  assert.equal(quizGenerationRequests.length,1,'Duplicate submits must send one POST');
  assert.equal(await evaluate("document.querySelector('#quiz-prompt').disabled && [...document.querySelectorAll('form input[type=checkbox]')].every(input=>input.disabled)"),true);
  assert.equal(await evaluate("document.documentElement.scrollHeight<=innerHeight+1"),true,'Create page stays in viewport');
  const stopSelector='form[aria-label="Yêu cầu sinh Quiz"] button[type=button]';
  await click(stopSelector);
  await waitFor("document.body.innerText.includes('Đã dừng chờ')");
  assert.equal(await evaluate("document.querySelector('#quiz-prompt').value"),'Tạo 10 câu mức độ khó');
  await click('form[aria-label="Yêu cầu sinh Quiz"] button[type=submit]');
  for(let i=0;i<40 && quizGenerationRequests.length<2;i++) await new Promise(resolve=>setTimeout(resolve,50));
  assert.equal(quizGenerationRequests.length,2);
  assert.equal(quizGenerationRequests[1].key,quizGenerationRequests[0].key,'Unchanged retry retains operation key');
  await releaseChatRequest(heldQuizRequests[1],503,{code:'AI_SERVICE_UNAVAILABLE',message:'Synthetic Quiz service failure'});
  await waitFor("document.body.innerText.includes('Synthetic Quiz service failure')");
  await fill('#quiz-prompt','Tạo 12 câu mức độ khó');
  await click('form[aria-label="Yêu cầu sinh Quiz"] button[type=submit]');
  for(let i=0;i<40 && quizGenerationRequests.length<3;i++) await new Promise(resolve=>setTimeout(resolve,50));
  assert.equal(quizGenerationRequests.length,3);
  assert.notEqual(quizGenerationRequests[2].key,quizGenerationRequests[1].key,'Changed request starts new operation');
  await releaseChatRequest(heldQuizRequests[2],200,draft);
  await waitFor("location.pathname==='/quiz/drafts/q1' && document.querySelectorAll('article').length===12");
  assert.equal(await evaluate("document.querySelectorAll('article details[open]').length"),0);
  assert.equal(await evaluate("document.querySelector('article').innerText.includes('Đáp án đúng:')"),false);
  assert.equal(await evaluate("document.querySelector('article').innerText.includes('✓')"),false);
  assert.equal(await evaluate("document.querySelectorAll('article:first-child .grid > p > strong').length"),4);
  assert.equal(await evaluate("document.querySelector('article').textContent.includes('Synthetic evidence')"),false,'No source citation displayed');
  await click('article summary');
  await waitFor("document.querySelector('article').innerText.includes('Đáp án đúng: B. Option B') && !!document.querySelector('article .katex')");
  assert.equal(await evaluate("document.querySelector('article').innerText.includes('Vì sao chọn đáp án này:')"),true);
  assert.equal(await evaluate("document.querySelector('article').innerText.includes('chunk:')"),false);
  await click('article summary');
  assert.equal(await evaluate("document.querySelector('article details').open"),false);
  for(const width of [1366,390]) {
    await command('Emulation.setDeviceMetricsOverride',{width,height:width===390?844:768,deviceScaleFactor:1,mobile:width===390});
    const geometry=await evaluate(`(() => {const region=document.querySelector('[aria-label="Bộ câu hỏi đã sinh"]'); const title=document.querySelector('h1').getBoundingClientRect().top;region.scrollTop=500;return {pageFits:document.documentElement.scrollHeight<=innerHeight+1 && document.documentElement.scrollWidth<=innerWidth+1,scrolled:region.scrollTop>0,titleUnchanged:document.querySelector('h1').getBoundingClientRect().top===title};})()`);
    assert.deepEqual(geometry,{pageFits:true,scrolled:true,titleUnchanged:true},'Only the question region scrolls');
  }
  await command('Emulation.setDeviceMetricsOverride',{width:1366,height:768,deviceScaleFactor:1,mobile:false});
  await evaluate("document.querySelector('[aria-label=\"Bộ câu hỏi đã sinh\"]').scrollTop=0");
  await click('article summary');
  const preview=await command('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  const directory=path.resolve(process.cwd(),'../../.runtime');fs.mkdirSync(directory,{recursive:true});
  fs.writeFileSync(path.join(directory,'quiz-answer-review.png'),Buffer.from(preview.data,'base64'));
  await visit('/quiz/create','STUDENT');
  await waitFor("document.querySelectorAll('form input[type=checkbox]').length===4");
  await command('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  assert.equal(await evaluate("(() => {const form=document.querySelector('form[aria-label=\"Yêu cầu sinh Quiz\"]');form.scrollTop=1000;return document.documentElement.scrollHeight<=innerHeight+1 && document.documentElement.scrollWidth<=innerWidth+1 && form.scrollTop>0;})()"),true,'Mobile form scrolls inside frame');
  assert.deepEqual(unexpected,[]);assert.deepEqual(runtimeErrors,[]);
  console.log('PASS Quiz pending/cancel/retry keys, error recovery, hidden sources, per-question answer/reason toggle and fixed desktop/mobile frames');
}

/** Args: none. Input: synthetic owned class/library and intercepted publication API.
 * Returns: Promise<void>; verifies canonical/legacy routes, Back/reload, clean class cards, add/remove and labels for three roles.
 * Errors: assertion or browser/API mismatch fails CLI; never changes actual class publications. */
async function runClassLibraryFlow() {
  document.title=document.fileName;
  await command('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
  await visit('/teacher/course-offerings/off1','TEACHER');
  await waitFor("document.querySelector('nav[aria-label=\"Đường dẫn trang\"]')?.textContent.includes('Lớp FIX101')");
  assert.equal(await evaluate("!!document.querySelector('main a[href=\"/teacher/course-offerings\"]')"),false,'Use only the top Back control in the class workspace');
  await click('a[href="/teacher/course-offerings/off1/materials"]');
  await waitFor("location.pathname==='/teacher/course-offerings/off1/materials' && document.querySelector('h1')?.textContent==='Kho tài liệu lớp' && document.body.innerText.includes('fixture.pdf')");
  assert.equal(await evaluate("document.querySelector('h1').nextElementSibling.textContent.trim()"),'Lớp FIX101 · Fixture course','Class header must distinguish the specific class by code and name');
  assert.equal(await evaluate("document.querySelector('a[href=\"/teacher/course-offerings\"]').getAttribute('aria-current')"),'page');
  assert.equal(await evaluate("document.querySelector('a[href=\"/teacher/documents\"]').getAttribute('aria-current')"),null);
  assert.equal(await evaluate("/Quản lý công bố|Đã công bố cho lớp|Khu vực giảng viên|tài liệu trong lớp/.test(document.body.innerText)"),false);
  assert.equal(await evaluate("[...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='Danh sách lớp')"),false);
  assert.match(await evaluate("document.querySelector('nav[aria-label=\"Đường dẫn trang\"]').textContent"),/Lớp học phần.*Lớp FIX101.*Kho tài liệu lớp/);
  assert.equal(classLibraryWrites.length,0);
  await click('button[aria-label="Quay lại trang trước"]');
  await waitFor("location.pathname==='/teacher/course-offerings/off1'");
  await command('Page.navigate',{url:origin+'/teacher/documents/off1'});
  await waitFor("location.pathname==='/teacher/course-offerings/off1/materials' && !!document.querySelector('h1')");
  await command('Page.reload');
  await waitFor("document.querySelector('h1')?.textContent==='Kho tài liệu lớp' && document.body.innerText.includes('fixture.pdf')");
  for(const suffix of ['', '?offeringId=off1&offeringId=other']) {
    await command('Page.navigate',{url:origin+'/teacher/documents/publications/doc1'+suffix});
    await waitFor("location.pathname==='/teacher/documents' && document.querySelector('h1')?.textContent==='Kho tài liệu'");
  }
  await command('Page.navigate',{url:origin+'/teacher/documents/publications/doc1?offeringId=off1'});
  await waitFor("location.pathname==='/teacher/course-offerings/off1/materials' && document.body.innerText.includes('fixture.pdf')");
  assert.equal(classLibraryWrites.length,0,'Legacy publication routes must only navigate');
  await evaluate("window.confirm=()=>true;[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Gỡ khỏi lớp')).click()");
  await waitFor("!document.body.innerText.includes('fixture.pdf') && document.body.innerText.toLowerCase().includes('chưa có')");
  assert.equal(classLibraryWrites.length,1);assert.equal(classLibraryWrites[0].method,'DELETE');
  await click('a[href*="targetOfferingId=off1"]');
  await waitFor("location.pathname==='/teacher/documents/libraries/library1' && !!document.querySelector('input[aria-label=\"Chọn fixture.pdf\"]')");
  assert.equal(await evaluate("document.querySelector('h1').textContent"),'Tài liệu tải lên');
  await click('input[aria-label="Chọn fixture.pdf"]');
  await evaluate("[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Thêm vào lớp').click()");
  await waitFor("document.body.innerText.includes('Đã thêm 1 tài liệu mới')");
  assert.deepEqual(classLibraryWrites[1],{method:'POST',body:{courseOfferingIds:['off1']}});
  await evaluate('history.back()');
  await waitFor("location.pathname==='/teacher/course-offerings/off1/materials' && document.body.innerText.includes('fixture.pdf')");
  for(const width of [1440,390]) {
    await command('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:width===390});
    assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth+1'),true,'Class material page must fit');
  }
  await command('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
  const shot=await command('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  const target=path.resolve(__dirname,'../../../tmp/class-materials-clean.png');fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,Buffer.from(shot.data,'base64'));
  for(const [route,actor] of [['/course-offerings/off1','STUDENT'],['/admin/course-offerings/off1','ADMIN']]) {
    await visit(route,actor);
    await waitFor("document.querySelector('h1')?.textContent==='Lớp FIX101' && document.querySelector('nav[aria-label=\"Đường dẫn trang\"]')?.textContent.includes('Lớp FIX101')");
    assert.equal(await evaluate("/Quay lại danh sách lớp|← Danh sách lớp học phần/.test(document.querySelector('main[data-app-content]').innerText)"),false);
    await click('button[aria-label="Quay lại trang trước"]');
    await waitFor(`location.pathname===${JSON.stringify(actor==='ADMIN'?'/admin/course-offerings':'/course-offerings')}`);
    await waitFor("!document.querySelector('nav[aria-label=\"Đường dẫn trang\"]')?.textContent.includes('Lớp FIX101')");
  }
  for(const [route,actor,title] of [
    ['/quiz/create','STUDENT','Sinh đề thi trắc nghiệm AI'],
    ['/plan/plan1/edit','STUDENT','Sửa kế hoạch'],
    ['/admin/users/new','ADMIN','Tạo tài khoản giảng viên'],
    ['/admin/catalog/semesters/new','ADMIN','Thêm học kỳ'],
    ['/admin/feedback/report1','ADMIN','Xem và xử lý phản hồi'],
  ]) {
    await visit(route,actor);
    await waitFor(`document.querySelector('h1')?.textContent===${JSON.stringify(title)}`);
    const breadcrumb=await evaluate("document.querySelector('nav[aria-label=\"Đường dẫn trang\"]').textContent");
    assert.ok(breadcrumb.includes(title),`Correct page label for ${route}`);
    assert.equal(await evaluate("/Khu vực (giảng viên|sinh viên|quản trị viên)/i.test(document.body.innerText)"),false);
  }
  assert.deepEqual(unexpected,[]);assert.deepEqual(runtimeErrors,[]);
  console.log('PASS class-owned materials route, legacy redirects, sidebar/Back/reload, clean class header/cards, add/remove and Vietnamese page labels across three roles');
}

/** Args: none. Input: authorized synthetic text layer/annotations and captured Tutor requests.
 * Returns: Promise<void>; verifies delayed extraction, region context, cancellation, native selection and scope.
 * Errors: assertion/browser/API mismatch fails CLI. No PDF/user prompt/model request is sent to real services. */
async function runSlideSelectionFlow() {
  await command('Emulation.setDeviceMetricsOverride',{width:1440,height:1100,deviceScaleFactor:1,mobile:false});
  await visit('/materials/doc1/viewer','STUDENT');
  await waitFor("!!document.querySelector('[data-testid=\"slide-mark-overlay\"]') && document.body.innerText.includes('Đã đồng bộ đánh dấu')");
  await click('[aria-controls="slide-mark-toolbar"]');
  /** @param {string} label Required tool label. @returns {Promise<void>} Selects a tool; browser errors propagate. */
  const tool=async(label)=>{await evaluate(`Array.from(document.querySelectorAll('#slide-mark-toolbar button')).find(b=>b.textContent===${JSON.stringify(label)}).click()`);};
  /** @param {number[]} from Normalized start. @param {number[]} to Normalized finish.
   * @returns {Promise<void>} Draws a real pointer gesture. @throws Browser/protocol error. */
  const draw=async(from,to)=>{
    await evaluate("document.querySelector('[data-testid=\"slide-mark-overlay\"]').scrollIntoView({block:'center'})");
    const r=await evaluate("(() => {const r=document.querySelector('[data-testid=\"slide-mark-overlay\"]').getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height};})()");
    await command('Input.dispatchMouseEvent',{type:'mousePressed',x:r.x+r.w*from[0],y:r.y+r.h*from[1],button:'left',buttons:1,clickCount:1});
    await command('Input.dispatchMouseEvent',{type:'mouseMoved',x:r.x+r.w*to[0],y:r.y+r.h*to[1],buttons:1});
    await command('Input.dispatchMouseEvent',{type:'mouseReleased',x:r.x+r.w*to[0],y:r.y+r.h*to[1],button:'left',buttons:0,clickCount:1});
  };
  await tool('Khoanh tròn');await draw([.15,.1],[.7,.4]);
  await waitFor("document.body.innerText.includes('Đang lấy nội dung đã chọn…')");
  assert.equal(tutorQuestionRequests.length,0,'Selecting a region must not call AI');
  holdSelectionText=false;
  for(const pending of heldSelectionText.splice(0))await releaseChatRequest(pending,200,selectionTextLayer);
  await waitFor("document.querySelector('[aria-label=\"Nội dung được chọn trên slide\"]')?.value.includes('A + B = B + A')");
  const quote=await evaluate("document.querySelector('[aria-label=\"Nội dung được chọn trên slide\"]').value");
  assert.match(quote,/Đại số Boole/);assert.doesNotMatch(quote,/Ngoài vùng/);
  await click('[aria-label="Phóng to slide"]');
  assert.equal(await evaluate("document.querySelector('[aria-label=\"Nội dung được chọn trên slide\"]').value"),quote);
  await click('button[title="Vừa khung"]');
  await fill('[aria-label="Nội dung được chọn trên slide"]','x'.repeat(2001));
  await fill('#tutor-question','Giải thích');
  await pointerClick('aside form button[type="submit"]');
  await waitFor("!document.querySelector('aside form button[type=submit]').disabled && document.body.innerText.includes('vượt 2.000 ký tự')");
  assert.equal(tutorQuestionRequests.length,0);
  await fill('[aria-label="Nội dung được chọn trên slide"]',quote);
  await fill('#tutor-question','Giải thích công thức này');
  const selectionPreview=await command('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  const selectionPreviewPath=path.resolve(__dirname,'../../../tmp/slide-selection-tutor.png');
  fs.mkdirSync(path.dirname(selectionPreviewPath),{recursive:true});fs.writeFileSync(selectionPreviewPath,Buffer.from(selectionPreview.data,'base64'));
  await click('aside form button[type=submit]');
  for(let i=0;i<40&&!heldTutorAnswerRequests.length;i++)await new Promise(resolve=>setTimeout(resolve,50));
  assert.match(tutorQuestionRequests[0].body.question,/Nội dung được chọn trên trang 1/);
  assert.match(tutorQuestionRequests[0].body.question,/A \+ B = B \+ A/);
  await releaseChatRequest(heldTutorAnswerRequests.shift(),503,{code:'AI_SERVICE_UNAVAILABLE',message:'Synthetic selected-region failure'});
  await waitFor("document.querySelector('#tutor-question').value==='Giải thích công thức này' && !!document.querySelector('[aria-label=\"Nội dung được chọn trên slide\"]')");
  await click('aside form button[type=submit]');
  for(let i=0;i<40&&!heldTutorAnswerRequests.length;i++)await new Promise(resolve=>setTimeout(resolve,50));
  await releaseChatRequest(heldTutorAnswerRequests.shift(),200,tutorReply);
  await waitFor("!document.querySelector('[aria-label=\"Nội dung đã chọn cho AI Tutor\"]')");
  await tool('Tô sáng');await draw([.18,.18],[.65,.34]);
  await waitFor("!!document.querySelector('[aria-label=\"Nội dung đã chọn cho AI Tutor\"]')");
  assert.equal(await evaluate("Number(document.querySelector('[data-mark-id] rect').getAttribute('opacity'))<=.18"),true);
  await click('[aria-label="Hoàn tác đánh dấu"]');
  await waitFor("!document.querySelector('[aria-label=\"Nội dung đã chọn cho AI Tutor\"]')");
  await tool('Bôi đen / chọn chữ');
  await evaluate("(() => {const el=document.querySelector('[aria-label=\"Lớp chữ có thể bôi đen\"] text');const range=window.document.createRange();range.selectNodeContents(el);const selected=window.getSelection();selected.removeAllRanges();selected.addRange(range);})()");
  await waitFor("document.querySelector('[aria-label=\"Nội dung được chọn trên slide\"]')?.value==='A + B = B + A'");
  await fill('#tutor-question','Giữ câu hỏi đang nhập');
  await click('[aria-label="Slide sau"]');
  await waitFor("!document.querySelector('[aria-label=\"Nội dung đã chọn cho AI Tutor\"]') && document.querySelector('#tutor-question').value==='Giữ câu hỏi đang nhập'");
  await waitFor("!!document.querySelector('img[alt^=\"Trang 2:\"]') && !!document.querySelector('[data-testid=\"slide-mark-overlay\"]') && document.body.innerText.includes('Đã đồng bộ đánh dấu')");
  await tool('Khoanh tròn');await draw([.72,.4],[.94,.55]);
  await waitFor("document.body.innerText.includes('Vùng này chưa có chữ')",10000);
  await evaluate("Array.from(document.querySelectorAll('aside form button')).find(b=>b.textContent==='Bỏ chọn').click()");
  await waitFor("document.body.innerText.includes('Đã đồng bộ đánh dấu')");
  rejectAnnotationOnce=true;
  await draw([.18,.18],[.65,.34]);
  await waitFor("document.body.innerText.includes('Synthetic concurrent annotation edit') && !document.querySelector('[aria-label=\"Nội dung đã chọn cho AI Tutor\"]')");
  assert.equal(tutorQuestionRequests.length,2,'Only explicit submits call AI');
  assert.deepEqual(unexpected,[]);assert.deepEqual(runtimeErrors,[]);
  console.log('PASS Slide selection: delayed text, automatic preview, no automatic AI, prompt payload/retry, pale highlight, undo, native text, page scope and empty region');
}

/** Args: none. Input: synthetic browser File objects and intercepted Java API only.
 * Output: Promise<void>; verifies supporting-file picker, limits, type switch, actual multipart and failed-upload retry.
 * Errors: assertion/API/browser mismatch fails the CLI; no uploads reach the real backend. */
async function runTeacherUploadFlow() {
  document.title=document.fileName;
  await command('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
  await visit('/teacher/documents/upload','TEACHER');
  await waitFor("document.querySelector('main select').value==='library1' && document.querySelectorAll('main input[type=file]').length===2");
  /** @param {number} index Required picker position. @param {{name:string,size?:number}[]} files Synthetic nonempty file definitions.
   * @returns {Promise<void>} Dispatches one local file selection. @throws {Error} Missing picker/browser failure. */
  async function pick(index,files) {
    await evaluate(`(() => { const input=document.querySelectorAll('main input[type=file]')[${index}];const transfer=new DataTransfer();
      for(const f of ${JSON.stringify(files)})transfer.items.add(new File([f.size ? new Uint8Array(f.size) : 'synthetic PDF text'],f.name,{type:'application/pdf'}));
      input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true})); })()`);
  }
  await pick(0,[{name:'slides.pdf'}]);
  await pick(1,[{name:'book.pdf'},{name:'handout.pdf'}]);
  await waitFor("document.body.innerText.includes('Đã chọn 2/10')");
  await click('button[aria-label="Bỏ tệp handout.pdf"]');
  await pick(1,[{name:'wrong.pptx'}]);
  await waitFor("document.body.innerText.includes('Chỉ nhận tệp .PDF.')");
  assert.equal(await evaluate("document.body.innerText.includes('Đã chọn 1/10')"),true);
  await pick(1,Array.from({length:11},(_,i)=>({name:`extra-${i}.pdf`})));
  await waitFor("document.body.innerText.includes('Chọn tối đa 10 tệp')");
  await pick(1,[{name:'large.pdf',size:20*1024*1024}]);
  await waitFor("document.querySelector('main button[type=submit]').disabled && document.body.innerText.includes('vượt giới hạn')");
  assert.equal(heldTeacherUploads.length,0);
  await click('button[aria-label="Bỏ tệp large.pdf"]');
  await fill('main label:nth-child(2) select','REFERENCE_PDF');
  await waitFor("document.querySelectorAll('main input[type=file]').length===1");
  await fill('main label:nth-child(2) select','SLIDE_PDF');
  await waitFor("document.querySelectorAll('main input[type=file]').length===2 && document.body.innerText.includes('Đã chọn 0/10')");
  await pick(1,[{name:'book.pdf'}]);
  await evaluate(`(() => {const originalFetch=window.fetch.bind(window);window.__teacherUploadBundles=[];
    window.fetch=(url,options)=>{if(options?.body instanceof FormData)window.__teacherUploadBundles.push({file:options.body.get('file')?.name,
      title:options.body.get('title'),materialType:options.body.get('materialType'),libraryId:options.body.get('libraryId'),
      supportingFiles:options.body.getAll('supportingFiles').map(file=>file.name)});return originalFetch(url,options);};})()`);
  await click('main button[type=submit]');
  await waitFor("document.body.innerText.includes('Đang tải và xử lý...')");
  for(let i=0;i<40&&!heldTeacherUploads.length;i++)await new Promise(resolve=>setTimeout(resolve,50));
  assert.equal(heldTeacherUploads.length,1);
  assert.equal(await evaluate("[...document.querySelectorAll('main input[type=file],main select')].every(el=>el.disabled)"),true);
  const expected={file:'slides.pdf',title:'slides.pdf',materialType:'SLIDE_PDF',libraryId:'library1',supportingFiles:['book.pdf']};
  assert.deepEqual(await evaluate('window.__teacherUploadBundles[0]'),expected);
  await releaseChatRequest(heldTeacherUploads[0],503,{code:'STORAGE_NOT_READY',message:'Synthetic upload failure'});
  await waitFor("document.body.innerText.includes('Synthetic upload failure') && !document.querySelector('main button[type=submit]').disabled");
  assert.equal(await evaluate("document.body.innerText.includes('book.pdf') && document.body.innerText.includes('Đã chọn 1/10')"),true);
  await command('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await evaluate("document.querySelector('button[aria-label=\"Đóng thanh điều hướng\"]')?.click()");
  await waitFor("document.querySelector('button[aria-label=\"Đóng thanh điều hướng\"]').closest('aside').getBoundingClientRect().right<=1");
  assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth+1'),true);
  const preview=await command('Page.captureScreenshot',{format:'png',captureBeyondViewport:true});
  const previewPath=path.resolve(__dirname,'../../../tmp/teacher-upload-supporting-mobile.png');
  fs.mkdirSync(path.dirname(previewPath),{recursive:true});fs.writeFileSync(previewPath,Buffer.from(preview.data,'base64'));
  await click('main button[type=submit]');
  for(let i=0;i<40&&heldTeacherUploads.length<2;i++)await new Promise(resolve=>setTimeout(resolve,50));
  assert.equal(heldTeacherUploads.length,2);
  assert.deepEqual(await evaluate('window.__teacherUploadBundles[1]'),expected);
  await releaseChatRequest(heldTeacherUploads[1],200,{...document,id:'new-slide',status:'PENDING_PROCESSING'});
  await waitFor("location.pathname==='/teacher/documents/libraries/library1'");
  assert.deepEqual(unexpected,[]);assert.deepEqual(runtimeErrors,[]);
  console.log('PASS Teacher slide supporting PDFs, removal/type reset, 10-file/20-MB limits, multipart, busy lock, error retry and mobile layout');
}

/** Args: none. Input: synthetic role fixtures and running Next app. Output: Promise<void>; exercises route separation, browser history, reload and write payloads. Errors: assertion/protocol/API mismatch fails the CLI. */
async function run() {
  assert.ok(fs.existsSync(chromePath), "Chrome is required");
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "studyflow-route-smoke-"));
  const chrome = spawn(chromePath, ["--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check", "--remote-allow-origins=*", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "about:blank"], { windowsHide: true, stdio: ["ignore", "ignore", "pipe"] });
  let diagnostics = "";
  chrome.stderr.on("data", (chunk) => { diagnostics += chunk.toString(); });
  try {
    let targets;
    for (let attempt = 0; attempt < 100; attempt += 1) { try { targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); break; } catch { await new Promise((resolve) => setTimeout(resolve, 200)); } }
    assert.ok(targets?.length, `Chrome debugging target unavailable: ${diagnostics.slice(0, 800)}`);
    socket = new WebSocket(targets.find((target) => target.type === "page").webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { socket.addEventListener("open", resolve, { once: true }); socket.addEventListener("error", reject, { once: true }); });
    socket.addEventListener("message", async (event) => {
      const message = JSON.parse(event.data);
      if (message.id) { const task = pending.get(message.id); if (task) { pending.delete(message.id); clearTimeout(task.timer); if (message.error) task.reject(new Error(message.error.message)); else task.resolve(message.result); } }
      if (message.method === "Runtime.exceptionThrown") runtimeErrors.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
      if (message.method === "Fetch.requestPaused") {
        const { requestId, request } = message.params;
        const endpoint = new URL(request.url).pathname.replace(/^.*\/api\/v1/, "");
        if(studentDashboardOnly && request.method==='GET' && endpoint==='/student/materials') {
          if(holdDashboardMaterials) {heldDashboardMaterials.push(requestId);return;}
          if(failDashboardMaterials) {await releaseChatRequest(requestId,503,{code:'SERVICE_UNAVAILABLE',message:'Synthetic materials unavailable'});return;}
        }
        let body = {}; try { body = JSON.parse(request.postData || "{}"); } catch { /* Multipart form contents are irrelevant to navigation fixtures. */ }
        if(teacherQuizSourcesOnly && request.method==='POST' && endpoint==='/teacher/quizzes/generations') {
          teacherQuizRequests.push(body);heldTeacherQuizRequests.push(requestId);return;
        }
        if(teacherUploadOnly && request.method==='POST' && endpoint==='/teacher/documents') {heldTeacherUploads.push(requestId);return;}
        if(slideSelectionOnly && holdSelectionText && request.method==='GET' && endpoint.endsWith('/text-layer')) {heldSelectionText.push(requestId);return;}
        if(quizGenerationOnly && request.method==='POST' && endpoint==='/quizzes') {
          const key=Object.entries(request.headers).find(([name])=>name.toLowerCase()==='idempotency-key')?.[1];
          quizGenerationRequests.push({key,body});heldQuizRequests.push(requestId);return;
        }
        if((slideTutorOnly || slideAnnotationsOnly || slideSelectionOnly) && request.method==='GET' && /^\/student\/materials\/doc1\/slides\/\d+$/.test(endpoint)) {
          await command('Fetch.fulfillRequest',{requestId,responseCode:200,responseHeaders:[{name:'Content-Type',value:'image/png'},{name:'Access-Control-Allow-Origin',value:origin},{name:'Access-Control-Allow-Credentials',value:'true'}],body:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aZKkAAAAASUVORK5CYII='}).catch(error=>{if(!/Invalid InterceptionId/i.test(error.message)) throw error;});return;
        }
        if((slideAnnotationsOnly || slideSelectionOnly) && rejectAnnotationOnce && request.method==='PUT' && endpoint.endsWith('/annotations')) {
          rejectAnnotationOnce=false;
          await releaseChatRequest(requestId,409,{code:'ANNOTATIONS_CHANGED',message:'Synthetic concurrent annotation edit'});return;
        }
        if(slideTutorOnly && request.method==='GET' && endpoint==='/student/materials/doc1/tutor/history' && holdTutorHistory) {heldTutorHistoryRequests.push(requestId);return;}
        if((slideTutorOnly || slideSelectionOnly) && request.method==='POST' && /^\/student\/materials\/doc1\/pages\/\d+\/tutor$/.test(endpoint)) {
          tutorQuestionRequests.push({endpoint,body});
          if(rejectTutorQuestion) await releaseChatRequest(requestId,503,{code:'AI_SERVICE_UNAVAILABLE',message:'Synthetic Tutor failure'});
          else heldTutorAnswerRequests.push(requestId);
          return;
        }
        if(loadingPerformanceOnly && request.method==='GET') {
          performanceRequests.push(endpoint);
          if(holdDashboardStats && ['/student/daily-goal','/student/streak'].includes(endpoint)) {heldDashboardRequests.push({requestId,endpoint});return;}
          if(holdEnrollments && /^\/teacher\/course-offerings\/[^/]+\/enrollments$/.test(endpoint)) {heldEnrollmentRequests.push({requestId,endpoint});return;}
        }
        if(personalAiOnly && request.method==="GET" && endpoint==="/student/chat/conversations" && holdChatHistory) {heldChatHistoryRequests.push(requestId);return;}
        if(personalAiOnly && request.method==="GET" && endpoint==="/student/chat/conversations/conversation1" && holdConversationDetails) {heldConversationDetailsRequests.push(requestId);return;}
        if(personalAiOnly && request.method==="POST" && endpoint.endsWith('/messages')) {chatMessageCalls++;if(holdChatAnswer){heldChatAnswerRequests.push(requestId);return;}}
        if(personalAiOnly && request.method==="GET" && endpoint==="/personal-documents" && failPersonalDocuments) {await releaseChatRequest(requestId,503,{code:"SERVICE_UNAVAILABLE",message:"Synthetic PDF load failure"});return;}
        const denyExpansion = rejectPlanUpdate && request.method === "PUT" && endpoint === "/study-plans/plan1";
        const feedbackPost = request.method === "POST" && /^\/(student|teacher)\/feedback-reports$/.test(endpoint);
        const denyFeedback = feedbackPost && rejectFeedbackOnce;
        const denyStudentOfferings = failStudentOfferingLoad && endpoint === "/student/course-offerings";
        const classDelete=request.method==="DELETE" && /^\/admin\/course-offerings\/[^/]+$/.test(endpoint);
        const denyClassDelete=classDelete && rejectClassDeleteOnce;
        if(sessionSyncOnly) sessionRequests.push(`${request.method} ${endpoint}`);
        const invalidSession=request.method!=="OPTIONS" && sessionSyncOnly && !sessionValid && (endpoint==='/me' || endpoint==='/auth/refresh');
        const unavailableMe=request.method!=="OPTIONS" && sessionSyncOnly && meUnavailable && endpoint==='/me';
        const wrongStudentRole=request.method!=="OPTIONS" && sessionSyncOnly && role!=="STUDENT" && endpoint.startsWith('/student/');
        if(denyClassDelete) rejectClassDeleteOnce=false;
        if (denyFeedback) rejectFeedbackOnce = false;
        const result = request.method === "OPTIONS" ? null : invalidSession ? {code:"UNAUTHENTICATED",message:"Synthetic expired session"} : unavailableMe ? {code:"SERVICE_UNAVAILABLE",message:"Synthetic session service unavailable"} : wrongStudentRole ? {code:"FORBIDDEN",message:"Bạn không có quyền thực hiện thao tác này"} : denyClassDelete ? {code:"DELETE_FAILED",message:"Synthetic deletion failure"} : denyStudentOfferings ? {code:"SERVICE_UNAVAILABLE",message:"Synthetic class load failure"} : denyExpansion ? { code: "FIXTURE_RANGE_REJECTED", message: "Fixture range update rejected" } : denyFeedback ? { code: "INVALID_FEEDBACK", message: "Synthetic feedback validation failure" } : fixture(endpoint, request.method, body);
        await command("Fetch.fulfillRequest", { requestId, responseCode: invalidSession ? 401 : unavailableMe ? 503 : wrongStudentRole ? 403 : denyClassDelete || denyStudentOfferings ? 503 : classDelete ? 204 : denyExpansion || denyFeedback ? 422 : feedbackPost ? 201 : 200, responseHeaders: [{ name: "Content-Type", value: "application/json" }, { name: "Access-Control-Allow-Origin", value: origin }, { name: "Access-Control-Allow-Credentials", value: "true" }, { name: "Access-Control-Allow-Methods", value: "GET, POST, PUT, PATCH, DELETE, OPTIONS" }, { name: "Access-Control-Allow-Headers", value: "Content-Type, Authorization, Idempotency-Key" }], ...(classDelete && !denyClassDelete ? {} : {body: Buffer.from(JSON.stringify(result)).toString("base64")}) }).catch((error)=>{if(!/Invalid InterceptionId|Invalid requestId/i.test(error.message)) throw error;});
      }
    });
    await command("Runtime.enable"); await command("Page.enable"); await command("Fetch.enable", { patterns: [{ urlPattern: "*/api/v1/*", requestStage: "Request" }] });
    await command("Emulation.setTimezoneOverride", { timezoneId: "Asia/Ho_Chi_Minh" });

    if (feedbackOnly) { await runFeedbackFlow(); return; }
    if (teacherUploadOnly) { await runTeacherUploadFlow(); return; }
    if (teacherQuizSourcesOnly) { await runTeacherQuizSourcesFlow(); return; }
    if (classLibraryOnly) { await runClassLibraryFlow(); return; }
    if (slideSelectionOnly) { await runSlideSelectionFlow(); return; }
    if (adminUsersOnly) { await runAdminUsersFlow(); return; }
    if (adminLayoutOnly) { await runAdminLayoutFlow(); return; }
    if (adminInsightsOnly) { await runAdminInsightsFlow(); return; }
    if (pageIntrosOnly) { await runPageIntrosFlow(); return; }
    if (studentDashboardOnly) { await runStudentDashboardFlow(); return; }
    if (classDeleteOnly) { await runClassDeleteFlow(); return; }
    if (sessionSyncOnly) { await runSessionSyncFlow(); return; }
    if (personalAiOnly) { await runPersonalAiFlow(); return; }
    if (wideLayoutOnly) { await runWideLayoutFlow(); return; }
    if (loadingPerformanceOnly) { await runLoadingPerformanceFlow(); return; }
    if (slideTutorOnly) { await runSlideTutorFlow(); return; }
    if (slideAnnotationsOnly) { await runSlideAnnotationsFlow(); return; }
    if (quizGenerationOnly) { await runQuizGenerationFlow(); return; }

    await visit("/teacher/assignments");
    await waitFor("document.body.innerText.includes('Fixture assignment')");
    await evaluate("Array.from(document.querySelectorAll('main button')).find(element=>element.innerText.includes('Fixture assignment')).click()");
    await waitFor("location.pathname === '/teacher/assignments/a1'");
    await command("Page.reload"); await waitFor("document.body.innerText.includes('Fixture instructions')");
    assert.equal(await evaluate("Array.from(document.querySelectorAll('h2')).some(element=>element.textContent==='Danh sách bài tập')"), false);
    await evaluate("history.back()"); await waitFor("location.pathname === '/teacher/assignments'");
    console.log("PASS teacher assignment detail/reload/Back without duplicate list");
    await visit("/teacher/assignments/new?offeringId=off1");
    await fill('main input:not([type])', "Fixture created assignment"); await fill('main input[type="datetime-local"]', "2030-01-08T17:00"); await fill("main textarea", "Fixture new instructions"); await click('main button:not([type="button"])');
    await waitFor("location.pathname === '/teacher/assignments/a2'");
    console.log("PASS assignment create/save opens detail route");
    for (const route of ["/teacher/assignments/a1/edit", "/teacher/course-offerings/new", "/teacher/documents", "/teacher/course-offerings/off1/materials", "/teacher/documents/upload", "/teacher/quizzes/create", "/teacher/quizzes/q1"]) await visit(route);
    await visit("/teacher/quizzes/create");
    await click('main input[type="checkbox"]');
    await click('main form button[type="submit"], form button[type="submit"]');
    await waitFor("location.pathname === '/teacher/quizzes/q1'");
    console.log("PASS teacher generation opens separate review screen");

    for (const route of ["/admin/users", "/admin/users/user1/edit", "/admin/feedback/report1", "/admin/course-offerings/off1", "/admin/catalog/subjects", "/admin/catalog/subjects/new", "/admin/catalog/subjects/sub1/edit", "/admin/catalog/semesters", "/admin/catalog/semesters/new", "/admin/catalog/semesters/sem1/edit"]) await visit(route, "ADMIN");

    for (const route of ["/assignments", "/assignments/a1", "/materials", "/materials/class/off1", "/course-offerings", "/course-offerings/off1", "/plan", "/plan/new", "/plan/plan1/edit", "/plan/plan1/items/new?type=STUDY_SESSION&date=2030-01-07", "/plan/plan1/items/new?type=TASK&date=2030-01-07", "/plan/plan1/items/item1/edit", "/quiz/create", "/quiz/drafts/q1", "/quiz/drafts/q1/accept"]) await visit(route, "STUDENT");
    await visit("/assignments/a1", "STUDENT");
    await fill("main textarea", "Fixture answer");
    await evaluate("Array.from(document.querySelectorAll('main button')).find(element=>element.innerText.includes('Nộp bài')).click()");
    await waitFor("document.querySelector('[role=status]')?.innerText.includes('Đã lưu bài nộp')");
    await visit("/plan/plan1/items/new?type=TASK&date=2030-01-07", "STUDENT");
    await fill("main form input:not([type])", "Fixture created task"); await click('main form button:not([type="button"])');
    await waitFor("location.pathname === '/plan' && document.body.innerText.includes('Fixture created task')");
    await command("Page.reload"); await waitFor("document.body.innerText.includes('Fixture created task')");
    console.log("PASS task create returns to saved calendar week and survives reload");
    const createdBeforeExpansion = itemWrites.length;
    await visit("/plan/plan1/items/new?type=STUDY_SESSION&date=2030-01-07", "STUDENT");
    await fill("main form input:not([type])", "Fixture multi-day schedule");
    await fill('main input[name="scheduledEnd"]', "2030-01-09T20:08");
    await waitFor("document.querySelector('main [role=status]')?.innerText.includes('09/01/2030') && document.querySelector('main form button:not([type=button])').disabled");
    assert.equal(planWrites.length, 0, "Changing schedule inputs must not silently mutate the plan");
    await evaluate("document.querySelector('main form').requestSubmit()");
    await waitFor("document.body.innerText.includes('Hãy mở rộng khoảng ngày')");
    assert.equal(itemWrites.length, createdBeforeExpansion, "Out-of-range schedules must not be posted");
    // A fresh GET before expansion must preserve changed metadata instead of overwriting it from form-load state.
    plan.title = "Fixture plan updated elsewhere";
    plan.description = "Fixture preserved description";
    rejectPlanUpdate = true;
    await click('main form button[type="button"]');
    await waitFor("document.body.innerText.includes('Fixture range update rejected') && !document.querySelector('main form button[type=button]').disabled");
    assert.equal(await evaluate("document.querySelector('main form input:not([type])').value"), "Fixture multi-day schedule");
    assert.equal(await evaluate("document.querySelector('main input[name=scheduledEnd]').value"), "2030-01-09T20:08");
    assert.equal(plan.endDate, "2030-01-07", "Failed expansion must retain the persisted range");
    assert.equal(itemWrites.length, createdBeforeExpansion, "Failed expansion must not create an item");
    rejectPlanUpdate = false;
    await click('main form button[type="button"]');
    await waitFor("!document.querySelector('main form button[type=button]') && !document.querySelector('main form button:not([type=button])').disabled");
    assert.equal(plan.endDate, "2030-01-09");
    assert.equal(planWrites[0].startDate, "2030-01-07");
    assert.equal(planWrites[0].title, "Fixture plan updated elsewhere");
    assert.equal(planWrites[0].description, "Fixture preserved description");
    assert.equal(await evaluate("document.querySelector('main form input:not([type])').value"), "Fixture multi-day schedule");
    await click('main form button:not([type="button"])');
    await waitFor("location.pathname === '/plan' && document.body.innerText.includes('Fixture multi-day schedule')");
    assert.equal(itemWrites.at(-1).scheduledEnd, "2030-01-09T13:08:00.000Z");
    assert.equal(itemWrites.at(-1).dueAt, "2030-01-09T13:08:00.000Z");
    console.log("PASS out-of-range validation, explicit expansion/failure/retry and retained schedule inputs");
    await visit("/plan/plan1/edit", "STUDENT");
    assert.equal(await evaluate("document.querySelector('main input[name=endDate]').value"), "2030-01-09");
    await fill("main form input:not([type])", "Fixture renamed multi-day plan");
    await click("main form button");
    await waitFor("location.pathname === '/plan' && document.body.innerText.includes('Fixture renamed multi-day plan')");
    assert.equal(plan.endDate, "2030-01-09", "Renaming a plan must preserve its entire range");
    await visit("/plan/new", "STUDENT");
    await fill("main form input:not([type])", "Fixture new multi-day plan");
    await fill('main input[name="startDate"]', "2030-01-07");
    await fill('main input[name="endDate"]', "2030-01-10");
    await click("main form button");
    await waitFor("location.pathname === '/plan' && new URLSearchParams(location.search).get('planId') === 'plan2'");
    assert.equal(planWrites.at(-1).method, "POST");
    assert.equal(planWrites.at(-1).startDate, "2030-01-07");
    assert.equal(planWrites.at(-1).endDate, "2030-01-10");
    console.log("PASS create/edit plan with independent dates and preserved end date");
    await visit("/quiz/create", "STUDENT");
    await click('main input[type="checkbox"]'); await fill("#quiz-prompt", "Fixture generation prompt"); await click("main form button");
    await waitFor("location.pathname === '/quiz/drafts/q1'");
    await command("Page.reload"); await waitFor("document.body.innerText.includes('Fixture question')");
    await click('main a[href="/quiz/drafts/q1/accept"]'); await waitFor("location.pathname.endsWith('/accept')");
    await click("main form button"); await waitFor("location.pathname === '/review/PERSONAL'");
    console.log("PASS Student generate/review/reload/accept routes");
    await visit("/review/PERSONAL", "STUDENT");
    await waitFor("document.body.innerText.includes('Fixture Quiz')");
    await evaluate("Array.from(document.querySelectorAll('button')).find(element=>element.innerText.includes('Làm bài thi')).click()");
    await waitFor("location.pathname === '/review/PERSONAL/attempts/attempt1' && !!document.querySelector('input[type=radio]')");
    await click('input[type="radio"]');
    await command("Page.reload"); await waitFor("!!document.querySelector('input[type=radio]:checked')");
    assert.equal(starts, 1, "Reload must not create another attempt");
    await evaluate("Array.from(document.querySelectorAll('main button')).find(element=>element.innerText.includes('Nộp bài')).click()");
    await waitFor("location.pathname.endsWith('/result') && document.body.innerText.includes('100%')");
    await command("Page.reload"); await waitFor("document.body.innerText.includes('100%')");
    console.log("PASS quiz taking/reload/submit/result/reload with one Java attempt");
    assert.deepEqual(unexpected, [], "Unexpected fixture API calls");
    assert.deepEqual(runtimeErrors, [], "Browser runtime errors");
    console.log("PASS all route smoke checks; API data was synthetic test data only");
  } finally { socket?.close(); chrome.kill(); }
}
run().catch((error) => { console.error(error); process.exitCode = 1; });
