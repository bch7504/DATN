import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { getSequenceSteps, validateSequenceContract, validateDaoEntityResponsibilities, validateDaoSequenceCoverage, validateSequenceEntityCoverage, validateOpenRouterCalls } from "../sequence-contract.mjs";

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
  assert.deepEqual(validateSequenceContract(source), { calls: 3, replies: 3, events: 3, selfCalls: 0 });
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
  assert.deepEqual(validateSequenceContract(source), { calls: 3, replies: 3, events: 2, selfCalls: 0 });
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
  assert.deepEqual(validateSequenceContract(source), { calls: 1, replies: 1, events: 2, selfCalls: 0 });
});

test("Quiz generation returns to its form and ends with a displayed draft", () => {
  const source = fs.readFileSync(new URL("../chuong-3/sequence-12-quiz.puml", import.meta.url), "utf8");
  validateSequenceContract(source);
  assert.doesNotMatch(source, /QuizGenerationJobDAO|QuizStatusView|AcceptedQuiz\(202\)|poll\(quizId\)/);
  assert.doesNotMatch(source, /QuizAttemptDAO|QuizScoringDAO|QuizAttemptView|QuizResultView|acceptStudent\(|publishTeacher\(|reject\(|getStatus\(/);
  assert.match(source, /Service -> AiClient \+\+ : call generate\(internalRequest\)/);
  const response = source.indexOf("Controller --> CreateForm -- : return");
  const open = source.indexOf("CreateForm ->> ReviewView ++ : showQuestions(savedDraft)");
  const display = source.indexOf("ReviewView ->> User : displayDraft(savedDraft)");
  assert(response >= 0 && response < open && open < display,
    "the completed generation response must lead to the displayed draft");
});

test("Personal RAG displays the opened assistant to Student before accepting a prompt", () => {
  const source = fs.readFileSync(new URL("../chuong-3/sequence-10-personal-rag.puml", import.meta.url), "utf8");
  validateSequenceContract(source);
  const request = source.indexOf("Student -> DocumentsPage ++ : call openAssistant(ids)");
  assert.doesNotMatch(source, /Student ->> DocumentsPage : selectDocuments\(ids\)/,
    "document selection and opening must be represented by a single user action");
  const open = source.indexOf("DocumentsPage -> AssistantPanel ++ : call open(ids)");
  const opened = source.indexOf("AssistantPanel --> DocumentsPage -- : return");
  const displayed = source.indexOf("DocumentsPage --> Student -- : return");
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
  +Thing()
}
View ..> ThingDAO
ThingDAO ..> Thing
`;
const responsibilitySequence = `@startuml
' EntityPolicy: constructor-self-call
boundary "View" as View
control "ThingDAO" as Store
entity ":Thing" as Item
View -> Store : get()
Store -> Store : loadThing()
Store -> Item ++ : Thing(itemData)
Item -> Item ++ : Thing()
deactivate Item
Item --> Store -- : item: Thing
Store --> Store : item: Thing
Store --> View : item: Thing
@enduml`;

test("DAO performs retrieval and wraps data through the entity constructor before returning", () => {
  validateSequenceContract(responsibilitySequence);
  assert.deepEqual(validateDaoEntityResponsibilities(responsibilitySequence, responsibilityClasses),
    { constructors: 1, daoCalls: 2 });
});

test("reference notation distinguishes an inter-object call, a local self-call and a return", () => {
  const source = responsibilitySequence
    .replace("' EntityPolicy: constructor-self-call", "' EntityPolicy: constructor-self-call\n' MessageNotation: call-return-self")
    .replace("View -> Store : get()", "View -> Store : call get()")
    .replace("Store -> Item ++ : Thing(itemData)", "Store -> Item ++ : call Thing(itemData)")
    .replaceAll("Item --> Store -- : item: Thing", "' ReturnData: item: Thing\nItem --> Store -- : return item: Thing")
    .replaceAll("Store --> Store : item: Thing", "' ReturnData: item: Thing\nStore --> Store : return item: Thing")
    .replaceAll("Store --> View : item: Thing", "' ReturnData: item: Thing\nStore --> View : return item: Thing");
  assert.deepEqual(validateSequenceContract(source), { calls: 3, replies: 3, events: 0, selfCalls: 1 });
  validateDaoEntityResponsibilities(source, responsibilityClasses);
  validateDaoSequenceCoverage(source, responsibilityClasses);
  assert.throws(() => validateSequenceContract(source.replace("call get()", "get()")), /inter-object call/);
  assert.throws(() => validateSequenceContract(source.replace("Item --> Store -- : return item: Thing", "Item --> Store -- : item: Thing")), /reply must use return/);
  assert.throws(() => validateSequenceContract(source.replace("Item --> Store -- : return item: Thing", "Item --> Store -- : return")), /concrete value/);
  assert.throws(() => validateSequenceContract(source.replace("Item --> Store -- : return item: Thing", "Item --> Store -- : return other: WrongType")), /matching ReturnData/);
  assert.throws(() => validateSequenceContract(source.replace("Item -> Item ++ : Thing()", "Item -> Item ++ : call Thing()")), /self-call must use/);
  assert.throws(() => validateSequenceContract(source.replace("' ReturnData: item: Thing\nItem", "Item")), /declare matching ReturnData/);
  assert.throws(() => validateSequenceContract(source.replace("call get()", "call get(Thing)")), /instances or values, not class names/);
  assert.throws(() => validateSequenceContract(source.replaceAll("item: Thing", "Thing")), /result variable and its type/);
});

test("DAO responsibility policy rejects a query directed into an entity", () => {
  assert.throws(() => validateDaoEntityResponsibilities(
    responsibilitySequence.replace("Store -> Item ++ : Thing(itemData)", "Store -> Item ++ : readFromDatabase()"), responsibilityClasses),
  /must be its constructor/);
});

test("DAO responsibility policy rejects business methods or outgoing work on an entity", () => {
  assert.throws(() => validateDaoEntityResponsibilities(responsibilitySequence,
    responsibilityClasses.replace("+Thing()", "+Thing()\n  +save(): void")),
  /only its constructor/);
  assert.throws(() => validateDaoEntityResponsibilities(
    responsibilitySequence.replace("Item --> Store -- : item: Thing", "Item -> Store : get()"), responsibilityClasses),
  /entity cannot perform outgoing business calls/);
});

test("entity self-constructor returns implicitly to its outer activation before replying to the DAO", () => {
  const result = validateSequenceContract(responsibilitySequence);
  assert.equal(result.selfCalls, 1);
  assert.equal(result.calls, result.replies);
  assert.throws(() => validateSequenceContract(responsibilitySequence.replace("deactivate Item\n", "")), /activation close/);
  assert.throws(() => validateDaoEntityResponsibilities(
    responsibilitySequence.replace("Item -> Item ++ : Thing()\ndeactivate Item\n", ""), responsibilityClasses),
  /must be followed by its nested entity self-constructor/);
  assert.throws(() => validateDaoEntityResponsibilities(
    responsibilitySequence.replace("Item -> Item ++ : Thing()", "Item -> Item ++ : save()"), responsibilityClasses),
  /self-constructor/);
});

test("Quiz storage self-execution completes after the Entity reply without a duplicate self-return", () => {
  const source = `@startuml
' ActivationPolicy: full
' EntityPolicy: constructor-self-call
' InternalReturnPolicy: implicit-storage
boundary View
control "QuizLifecycleDAO" as Store
entity ":Quiz" as Quiz
activate View
View -> Store ++ : create(actorId, request)
Store -> Store ++ : saveQuiz(quizData)
Store -> Quiz ++ : Quiz(quizData)
Quiz -> Quiz ++ : Quiz()
deactivate Quiz
Quiz --> Store -- : quiz: Quiz
deactivate Store
Store --> View -- : draft: QuizDraft
deactivate View
@enduml`;
  assert.deepEqual(validateSequenceContract(source), { calls: 2, replies: 2, events: 0, selfCalls: 2 });
  assert.throws(() => validateSequenceContract(source.replace("deactivate Store\n", "")), /activation close/);
  assert.throws(() => validateSequenceContract(source.replace("Store -> Store ++ : saveQuiz", "Store -> Store : saveQuiz")), /storage execution needs/);
  const actual = fs.readFileSync(new URL("../chuong-3/sequence-12-quiz.puml", import.meta.url), "utf8");
  assert.equal(getSequenceSteps(actual).length, 54);
  assert.doesNotMatch(actual, /^Service --> Service -- : return (?:quiz|source|question|questionSource):/m);
});

test("DAO construction supplies data while the delegated entity constructor has no arguments", () => {
  assert.throws(() => validateDaoEntityResponsibilities(
    responsibilitySequence.replace("Thing(itemData)", "Thing()"), responsibilityClasses), /one typed data record/);
  assert.throws(() => validateDaoEntityResponsibilities(responsibilitySequence,
    responsibilityClasses.replace("  +Thing(data: ThingData)\n", "")), /constructor overloads/);
});

test("reference workflows preserve every original message and add only entity self-execution", () => {
  for (const [stem, scope] of [["sequence-10-personal-rag", "personal-reference"], ["sequence-11-slide-tutor", "tutor-reference"], ["sequence-12-quiz", "quiz-reference"]]) {
    const text = fs.readFileSync(new URL("../chuong-3/" + stem + ".puml", import.meta.url), "utf8");
    const fixture = JSON.parse(fs.readFileSync(new URL("./fixtures/" + scope + ".json", import.meta.url), "utf8"));
    const entityAliases = new Set([...text.matchAll(/^entity ":\w+" as (\w+)$/gm)].map(match => match[1]));
    const messages = [...text.matchAll(/^(\w+)\s*(->>|-->|->)\s*(\w+)\s*(?:\+\+|--)?\s*:\s*(.+)$/gm)]
      .filter(match => !(match[1] === match[3] && entityAliases.has(match[1])))
      .map(match => ({from:match[1], arrow:match[2], to:match[3], label:match[4].replace(/^(?:call|return) /, "")}));
    const expected = fixture.messages.flatMap((message, index) => fixture.omittedReplies?.includes(index + 1) ? [] : [{...message, label: fixture.labelCorrections?.[index + 1] ?? message.label}]);
    assert.deepEqual(messages, expected, stem + ": original messages, endpoints and order must be preserved; argument/result corrections are explicit");
    assert.doesNotMatch(text, /createConversation\(|getDraft\(|openQuiz\(/);
  }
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
  assert.throws(() => validateDaoSequenceCoverage(source, classes.replace('-saveQuiz(data:', '-removedSaveQuiz(data:')),
    /Profile method missing from class/);
  assert.throws(() => validateDaoSequenceCoverage(source.replace('DaoScope: quiz-reference', 'DaoScope: anything'), classes),
    /Unsupported DAO scope/);
});

test("reference sequences retain declared DAO contracts and their original storage operations", () => {
  for (const [stem, classStem, maxCalls, expected] of [
    ["sequence-10-personal-rag", "class-04-personal-rag", 43, {daos:13,methods:14}],
    ["sequence-11-slide-tutor", "class-05-slide-tutor", 39, {daos:10,methods:13}],
    ["sequence-12-quiz", "class-06-quiz", 23, {daos:8,methods:14}],
  ]) {
    const source=fs.readFileSync(new URL(`../chuong-3/${stem}.puml`,import.meta.url),'utf8');
    const classes=fs.readFileSync(new URL(`../chuong-3/${classStem}.puml`,import.meta.url),'utf8');
    assert.ok(validateSequenceContract(source).calls<=maxCalls);
    validateDaoEntityResponsibilities(source,classes);
    assert.deepEqual(validateDaoSequenceCoverage(source,classes),expected);
    assert.throws(()=>validateDaoEntityResponsibilities(source,classes.replace(/\+search\(/,'+missingSearch(')),/DAO method is absent/);
  }
});

test("sequences preserve participating Entity columns and pair each entity with construction", () => {
  for(const [stem,classStem,expected] of [
    ["sequence-10-personal-rag","class-04-personal-rag",13],
    ["sequence-11-slide-tutor","class-05-slide-tutor",14],
    ["sequence-12-quiz","class-06-quiz",6],
  ]) {
    const source=fs.readFileSync(new URL(`../chuong-3/${stem}.puml`,import.meta.url),'utf8');
    const classes=fs.readFileSync(new URL(`../chuong-3/${classStem}.puml`,import.meta.url),'utf8');
    assert.deepEqual(validateSequenceEntityCoverage(source,classes),{entities:expected});
    const entity = stem === "sequence-12-quiz" ? "Document" : "Student";
    const alias = entity === "Document" ? "Document" : "StudentRecord";
    assert.throws(() => validateSequenceEntityCoverage(source.replace('entity ":' + entity + '" as ' + alias, ""), classes), /Entity missing from sequence/);
    assert.throws(() => validateSequenceEntityCoverage(source.replace(new RegExp('^.* -> ' + alias + ' \\+\\+ : call ' + entity + '\\([^\\n]*\\)\\r?\\n', 'm'), ''), classes), /Entity has no constructor interaction/);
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
    assert.match(source, /ExecutionPolicy: provider-only/);
    assert.equal([...source.matchAll(/^' Execution: Model \w+\(.*\)$/gm)].length, expected.calls);
    assert.throws(() => validateSequenceContract(source.replace(/^' Execution: Model \w+\(.*\)\r?\n/m, "")), /method call must show its execution/);
    assert.throws(() => validateSequenceContract(source.replace(/^note right of Model\r?\n<font size=18><b>\d+\.<\/b> \w+\(.*\)<\/font>\r?\nend note\r?\n/m, "")), /method call must show its execution/);
    assert.throws(() => validateSequenceContract(source.replace(/\n@enduml/, "\n' Execution: AiClient run(request)\n@enduml")), /restricted to ModelProvider/);
    const steps = getSequenceSteps(source);
    assert.equal(steps.length, [...source.matchAll(/^\w+\s*(?:->>|-->|->)\s*\w+\s*(?:\+\+|--)?\s*:/gm)].length + expected.calls);
    for (const step of steps.filter(step => step.kind === "execution")) {
      assert.equal(steps[step.number - 2].label, `call ${step.label}`);
      assert.equal(steps[step.number - 2].to, "Model");
      assert.match(steps[step.number].label, /^return /);
    }
    assert.throws(() => validateSequenceContract(source.replace(/(<font size=18><b>)\d+/, "$1999")), /method call must show its execution/);
    assert.throws(() => validateSequenceContract(source.replace(/^autonumber \d+/m, "autonumber 999")), /method call must show its execution/);
    assert.throws(()=>validateOpenRouterCalls(source.replace('as Model','as RemovedProvider'),classes),/purpose missing/);
    const embeddingCall = stem === "sequence-12-quiz" ? "embedding" : "createEmbedding";
    const completionCall = stem === "sequence-12-quiz" ? "generateQuiz" : "createChatCompletion";
    assert.throws(()=>validateOpenRouterCalls(source.replace('Retriever -> Model ++ : call ' + embeddingCall, 'AiClient -> Model ++ : call ' + embeddingCall), classes), /must be called by Python/);
    assert.throws(()=>validateOpenRouterCalls(source,classes.replace('+' + embeddingCall + '(', '+missingEmbedding(')),/class contract is missing/);
    assert.throws(()=>validateDaoEntityResponsibilities(source.replace(stem === 'sequence-12-quiz' ? 'embedding(query)' : 'createEmbedding(embeddingRequest)', embeddingCall + '(query, extra)'),classes),/External API argument count mismatch/);
    assert.throws(()=>validateDaoEntityResponsibilities(source,classes.replace('+' + completionCall + '(', '+missingCompletion(')),/External API method is absent/);
  }
});
