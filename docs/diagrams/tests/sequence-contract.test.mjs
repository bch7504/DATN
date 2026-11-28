import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { validateSequenceContract, validateDaoEntityResponsibilities, validateDaoSequenceCoverage } from "../sequence-contract.mjs";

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
  const display = source.indexOf("ReviewView ->> User : displayDraft(quiz)");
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
  assert.deepEqual(validateDaoSequenceCoverage(source, classes), { daos: 8, methods: 14 });
  assert.throws(() => validateDaoSequenceCoverage(source.replace('actor "Student / Teacher" as User',
    'control "QuizScoringDAO" as Scoring\nactor "Student / Teacher" as User'), classes), /outside the declared class scope/);
  assert.throws(() => validateDaoSequenceCoverage(source, classes.replace('-saveQuestion(data:', '-removedSaveQuestion(data:')),
    /Generation method missing from class/);
  assert.throws(() => validateDaoSequenceCoverage(source.replace('DaoScope: quiz-generation', 'DaoScope: anything'), classes),
    /Unsupported DAO scope/);
});
