import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { validateSequenceContract, validateDaoEntityResponsibilities, validateDaoSequenceCoverage, validateSequenceEntityCoverage, validateOpenRouterCalls } from "../sequence-contract.mjs";

const header = "@startuml\nactor User\nboundary View\ncontrol Service\ncontrol Worker\nentity Data\n";

test("nested calls return before the caller continues; events do not require replies", () => {
  const source = header + `User ->> View : click
View -> Service : load()
alt allowed
Service -> Data ++ : read
Data --> Service -- : snapshot
Service ->> Worker : background task
else denied
note right of Service
set access error
end note
end
Service --> View : result or error
View ->> User : display
Worker -> Data ++ : write
Data --> Worker -- : saved
@enduml`;
  assert.deepEqual(validateSequenceContract(source), { calls: 3, replies: 3, events: 3 });
});

test("rejects missing return instead of silently drawing a continuing caller", () => {
  assert.throws(() => validateSequenceContract(header + "View -> Service : load()\nView -> Data : next"), /still owes a return/);
});

test("rejects return to the wrong caller and orphan return", () => {
  assert.throws(() => validateSequenceContract(header + "View -> Service : load()\nService --> User : result"), /does not match/);
  assert.throws(() => validateSequenceContract(header + "Service --> View : result"), /does not match/);
});

test("rejects call left open at a branch boundary or the end of source", () => {
  assert.throws(() => validateSequenceContract(header + "alt valid\nView -> Service : load()\nelse invalid\nend"), /branch leaves/);
  assert.throws(() => validateSequenceContract(header + "View -> Service : load()"), /unclosed/);
});

test("rejects closing the wrong activation and a return marker on an event", () => {
  assert.throws(() => validateSequenceContract(header + "View -> Service ++ : load()\nService --> View : result"), /close exactly/);
  assert.throws(() => validateSequenceContract(header + "View ->> Worker -- : execute()"), /asynchronous event/);
});

test("full activation policy covers nested calls, returns and UI events", () => {
  const source = header + `' ActivationPolicy: full
activate User
activate View
User ->> View : click
View -> Service ++ : load()
Service -> Service ++ : prepare()
Service --> Service -- : prepared
Service -> Data ++ : read
Data --> Service -- : snapshot
Service --> View -- : result
View ->> User : display
deactivate View
deactivate User
@enduml`;
  assert.deepEqual(validateSequenceContract(source), { calls: 3, replies: 3, events: 2 });
});

test("full activation policy rejects a missing receiver bar on a call or event", () => {
  const prefix = header + "' ActivationPolicy: full\nactivate View\n";
  assert.throws(() => validateSequenceContract(prefix + "View -> Service : load()"), /no call receiver activation/);
  assert.throws(() => validateSequenceContract(prefix + "View ->> Worker : task"), /no event receiver activation/);
});

test("full activation policy rejects a return whose caller bar ended too early", () => {
  const source = header + "' ActivationPolicy: full\nactivate View\nView -> Service ++ : load()\ndeactivate View\nService --> View -- : result";
  assert.throws(() => validateSequenceContract(source), /no activation at the return endpoint/);
});

test("an asynchronous receiver may start a root execution and continue without a synchronous reply", () => {
  const source = header + `' ActivationPolicy: full
activate User
User ->> View ++ : click
View -> Service ++ : load()
Service --> View -- : result
View ->> User : display
deactivate View
deactivate User
@enduml`;
  assert.deepEqual(validateSequenceContract(source), { calls: 1, replies: 1, events: 2 });
});

test("Quiz generation returns to its form and ends with a displayed draft", () => {
  const source = fs.readFileSync(new URL("../chuong-3/sequence-12-quiz.puml", import.meta.url), "utf8");
  validateSequenceContract(source);
  assert.doesNotMatch(source, /QuizGenerationJobDAO|QuizStatusView|AcceptedQuiz\(202\)|poll\(quizId\)/);
  assert.doesNotMatch(source, /QuizAttemptDAO|QuizScoringDAO|QuizAttemptView|QuizResultView|acceptStudent\(|publishTeacher\(|reject\(|getStatus\(/);
  assert.match(source, /Service -> AiClient \+\+ : generate\(InternalQuizRequest\)/);
  const response = source.indexOf("Controller --> CreateForm -- : HTTP 200 QuizDraft");
  const open = source.indexOf("CreateForm ->> ReviewView ++ : showQuestions(quiz)");
  const display = source.indexOf("ReviewView ->> User : display quiz questions");
  assert(response >= 0 && response < open && open < display,
    "the completed generation response must lead to the displayed draft");
});

test("Personal RAG displays the opened assistant to Student before accepting a prompt", () => {
  const source = fs.readFileSync(new URL("../chuong-3/sequence-10-personal-rag.puml", import.meta.url), "utf8");
  validateSequenceContract(source);
  const request = source.indexOf("Student -> DocumentsPage ++ : openAssistant(ids)");
  assert.doesNotMatch(source, /Student ->> DocumentsPage : selectDocuments\(ids\)/,
    "document selection and opening must be represented by a single user action");
  const open = source.indexOf("DocumentsPage -> AssistantPanel ++ : open(ids)");
  const opened = source.indexOf("AssistantPanel --> DocumentsPage -- : void");
  const displayed = source.indexOf("DocumentsPage --> Student -- : void - assistant displayed");
  const prompt = source.indexOf("Student ->> AssistantPanel ++ : submitPrompt(message)");
  assert(request >= 0 && request < open && open < opened && opened < displayed && displayed < prompt,
    "opening the assistant must return to Student before a new prompt is submitted");
});

const responsibilityClasses = `class View <<view>> {
  +load(): void
}
class ThingDAO <<DAO>> {
  +get(): Thing
  -loadThing(): Thing
}
class Thing <<entity>> {
  -id: UUID
  +Thing(data: ThingData)
}
View ..> ThingDAO
ThingDAO ..> Thing
`;
const responsibilitySequence = `@startuml
boundary "View" as View
control "ThingDAO" as Store
entity ":Thing" as Item
View -> Store : get()
Store -> Store : loadThing()
Store -> Item ++ : Thing(itemData)
Item --> Store -- : item: Thing
Store --> Store : item: Thing
Store --> View : item: Thing
@enduml`;

test("DAO performs retrieval and wraps data through the entity constructor before returning", () => {
  validateSequenceContract(responsibilitySequence);
  assert.deepEqual(validateDaoEntityResponsibilities(responsibilitySequence, responsibilityClasses),
    { constructors: 1, daoCalls: 2 });
});

test("DAO responsibility policy rejects a query directed into an entity", () => {
  assert.throws(() => validateDaoEntityResponsibilities(
    responsibilitySequence.replace("Thing(itemData)", "readFromDatabase()"), responsibilityClasses),
  /must be its constructor/);
});

test("DAO responsibility policy rejects business methods or outgoing work on an entity", () => {
  assert.throws(() => validateDaoEntityResponsibilities(responsibilitySequence,
    responsibilityClasses.replace("+Thing(data: ThingData)", "+Thing(data: ThingData)\n  +save(): void")),
  /only its constructor/);
  assert.throws(() => validateDaoEntityResponsibilities(
    responsibilitySequence.replace("Item --> Store -- : item: Thing", "Item -> Store : get()"), responsibilityClasses),
  /entity cannot perform outgoing business calls/);
});

test("a class dependency and a matching DAO operation are required for each call", () => {
  assert.throws(() => validateDaoEntityResponsibilities(responsibilitySequence,
    responsibilityClasses.replace("ThingDAO ..> Thing", "")), /missing class dependency/);
  assert.throws(() => validateDaoEntityResponsibilities(responsibilitySequence,
    responsibilityClasses.replace("-loadThing(): Thing", "")), /DAO method is absent/);
});

test("AssistantResponse is constructed by its response DAO, not by the conversation DAO", () => {
  const source = responsibilitySequence.replaceAll("ThingDAO", "ConversationDAO")
    .replaceAll("Thing", "AssistantResponse");
  const classes = responsibilityClasses.replaceAll("ThingDAO", "ConversationDAO")
    .replaceAll("Thing", "AssistantResponse");
  assert.throws(() => validateDaoEntityResponsibilities(source, classes),
    /construction belongs to AssistantResponseDAO/);
});

test("sequence covers the class DAO set and every DAO method in both directions", () => {
  assert.deepEqual(validateDaoSequenceCoverage(responsibilitySequence, responsibilityClasses), { daos: 1, methods: 2 });
  assert.throws(() => validateDaoSequenceCoverage(responsibilitySequence,
    responsibilityClasses + "\nclass OtherDAO <<DAO>> {\n  +read(): void\n}\n"), /Class DAO missing from sequence/);
  assert.throws(() => validateDaoSequenceCoverage(responsibilitySequence,
    responsibilityClasses.replace("+get(): Thing", "+get(): Thing\n  +unused(): void")), /method missing from sequence/);
  assert.throws(() => validateDaoSequenceCoverage(responsibilitySequence.replace("get()", "get(unexpected)"),
    responsibilityClasses), /argument count mismatch/);
});

test("generation-only scope requires all generation methods and rejects out-of-scope DAOs", () => {
  const source = fs.readFileSync(new URL("../chuong-3/sequence-12-quiz.puml", import.meta.url), "utf8");
  const classes = fs.readFileSync(new URL("../chuong-3/class-06-quiz.puml", import.meta.url), "utf8");
  assert.deepEqual(validateDaoSequenceCoverage(source, classes), { daos: 8, methods: 9 });
  assert.throws(() => validateDaoSequenceCoverage(source.replace('actor "Student / Teacher" as User',
    'control "QuizScoringDAO" as Scoring\nactor "Student / Teacher" as User'), classes), /outside the declared class scope/);
  assert.throws(() => validateDaoSequenceCoverage(source, classes.replace('-saveDraft(actorId:', '-removedSaveDraft(actorId:')),
    /Profile method missing from class/);
  assert.throws(() => validateDaoSequenceCoverage(source.replace('DaoScope: quiz-generation', 'DaoScope: anything'), classes),
    /Unsupported DAO scope/);
});

test("business sequences retain their contracts with fewer calls and no internal CRUD expansion", () => {
  for (const [stem, classStem, maxCalls, expected] of [
    ["sequence-10-personal-rag", "class-04-personal-rag", 43, {daos:13,methods:14}],
    ["sequence-11-slide-tutor", "class-05-slide-tutor", 39, {daos:10,methods:13}],
    ["sequence-12-quiz", "class-06-quiz", 23, {daos:8,methods:9}],
  ]) {
    const source=fs.readFileSync(new URL(`../chuong-3/${stem}.puml`,import.meta.url),'utf8');
    const classes=fs.readFileSync(new URL(`../chuong-3/${classStem}.puml`,import.meta.url),'utf8');
    assert.ok(validateSequenceContract(source).calls<=maxCalls);
    validateDaoEntityResponsibilities(source,classes);
    assert.deepEqual(validateDaoSequenceCoverage(source,classes),expected);
    assert.doesNotMatch(source,/^\w+ -> \w+ \+\+ : (?:loadDocument|loadIndex|loadEnrollment|loadPublication|findChunks|saveSource|saveQuestion|saveQuestionSource)\(/m);
    assert.throws(()=>validateDaoEntityResponsibilities(source,classes.replace(/\+search\(/,'+missingSearch(')),/DAO method is absent/);
  }
});

test("sequences preserve participating Entity columns and pair each entity with construction", () => {
  for(const [stem,classStem,expected] of [
    ["sequence-10-personal-rag","class-04-personal-rag",13],
    ["sequence-11-slide-tutor","class-05-slide-tutor",14],
    ["sequence-12-quiz","class-06-quiz",11],
  ]) {
    const source=fs.readFileSync(new URL(`../chuong-3/${stem}.puml`,import.meta.url),'utf8');
    const classes=fs.readFileSync(new URL(`../chuong-3/${classStem}.puml`,import.meta.url),'utf8');
    assert.deepEqual(validateSequenceEntityCoverage(source,classes),{entities:expected});
    assert.throws(()=>validateSequenceEntityCoverage(source.replace(/^entity ":Student" as StudentRecord\r?\n/m,''),classes),/Entity missing from sequence: Student/);
    assert.throws(()=>validateSequenceEntityCoverage(source.replace(/^\w+ -> StudentRecord \+\+ : Student\(studentData\)\r?\n/m,''),classes),/Entity has no constructor interaction: Student/);
  }
});

test("View calls also require a declared class method with matching arity", () => {
  const source='boundary "View" as Panel\nactor User\nUser -> Panel : load()';
  validateDaoEntityResponsibilities(source,responsibilityClasses);
  assert.throws(()=>validateDaoEntityResponsibilities(source.replace('load()','load(unexpected)'),responsibilityClasses),/View argument count mismatch/);
  assert.throws(()=>validateDaoEntityResponsibilities(source.replace('load()','invented()'),responsibilityClasses),/View method is absent/);
});

test("OpenRouter calls are explicit, typed, paired and originate only in Python", () => {
  for(const [stem,classStem,expected] of [
    ["sequence-10-personal-rag","class-04-personal-rag",{calls:8,embeddingCalls:2,chatCalls:6}],
    ["sequence-11-slide-tutor","class-05-slide-tutor",{calls:4,embeddingCalls:1,chatCalls:3}],
    ["sequence-12-quiz","class-06-quiz",{calls:3,embeddingCalls:1,chatCalls:2}],
  ]) {
    const source=fs.readFileSync(new URL(`../chuong-3/${stem}.puml`,import.meta.url),'utf8');
    const classes=fs.readFileSync(new URL(`../chuong-3/${classStem}.puml`,import.meta.url),'utf8');
    validateSequenceContract(source);
    validateDaoEntityResponsibilities(source,classes);
    assert.deepEqual(validateOpenRouterCalls(source,classes),expected);
    assert.throws(()=>validateOpenRouterCalls(source.replace('as OpenRouter','as RemovedProvider'),classes),/purpose missing/);
    assert.throws(()=>validateOpenRouterCalls(source.replace('Retriever -> OpenRouter ++ : createEmbedding','AiClient -> OpenRouter ++ : createEmbedding'),classes),/must be called by Python/);
    assert.throws(()=>validateOpenRouterCalls(source,classes.replace('+createEmbedding(','+missingEmbedding(')),/class contract is missing/);
    assert.throws(()=>validateDaoEntityResponsibilities(source.replace('createEmbedding(embeddingRequest)','createEmbedding(embeddingRequest, extra)'),classes),/External API argument count mismatch/);
    assert.throws(()=>validateDaoEntityResponsibilities(source,classes.replace('+createChatCompletion(','+missingCompletion(')),/External API method is absent/);
  }
});
