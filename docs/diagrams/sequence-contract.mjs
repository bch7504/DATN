/**
 * Enumerate displayed report steps without creating extra UML messages.
 * @param {string} source Local sequence PUML with message lines and optional
 * Execution metadata identifying the receiving lifeline and method invocation.
 * @returns {Array<{number:number, kind:"message"|"execution", label:string, from:string, to:string, line:number}>}
 * Ordered, continuously numbered messages and provider execution steps. Empty
 * input returns an empty array; note bodies are ignored. No side effects.
 * @throws {Error} None; validateSequenceContract checks syntax and ownership.
 */
export function getSequenceSteps(source) {
  const steps = [];
  let inNote = false;
  for (const [index, raw] of source.split(/\r?\n/).entries()) {
    const line = raw.trim();
    if (line.startsWith("note ")) { inNote = true; continue; }
    if (inNote) { if (line === "end note") inNote = false; continue; }
    const execution = line.match(/^' Execution: (\w+) (\w+\(.*\))$/);
    if (execution) {
      steps.push({ number: steps.length + 1, kind: "execution", label: execution[2], from: execution[1], to: execution[1], line: index + 1 });
      continue;
    }
    const message = line.match(/^(\w+)\s*(?:->>|-->|->)\s*(\w+)\s*(?:\+\+|--)?\s*:\s*(.+)$/);
    if (message) steps.push({ number: steps.length + 1, kind: "message", label: message[3], from: message[1], to: message[2], line: index + 1 });
  }
  return steps;
}

/**
 * Check the call/return contract of the report's PlantUML sequence subset.
 * @param {string} source Complete local PlantUML source; notes are ignored.
 * @returns {{calls: number, replies: number, events: number, selfCalls: number}} Counts after every
 * synchronous call has returned to its caller and every branch has joined.
 * selfCalls counts local executions with implicit returns: entity constructors
 * and, under InternalReturnPolicy implicit-storage, the four Quiz storage methods.
 * With `ActivationPolicy: full`, both message endpoints must have an execution;
 * explicit roots and asynchronous receivers may span several nested calls.
 * Under EntityPolicy constructor-self-call, a zero-argument entity self-constructor
 * has an implicit local return at its explicit deactivate, while the DAO call remains pending.
 * Under MessageNotation call-return-self, inter-object calls use `call method(args)`,
 * replies use `return value: Type` matching ReturnData metadata, and self-calls use the method name only.
 * ExecutionPolicy provider-only labels execution at the ModelProvider activation.
 * Other calls and entity constructor execution retain their original notation.
 * @throws {Error} Unknown lifeline, wrong continuation/return, incomplete branch,
 * unclosed call, unsupported message syntax, or unbalanced activation.
 * No files, network requests or application data are accessed.
 */
export function validateSequenceContract(source) {
  const participants = new Set([...source.matchAll(/^(?:actor|boundary|control|participant|entity|database|collections|queue)\s+(?:".*?"\s+as\s+)?(\w+)\s*$/gm)].map(match => match[1]));
  const calls = [];
  const frames = [];
  const activations = new Map();
  const fullActivations = source.includes("' ActivationPolicy: full");
  const selfConstructors = source.includes("' EntityPolicy: constructor-self-call");
  const implicitStorage = source.includes("' InternalReturnPolicy: implicit-storage");
  const storageReceivers = new Set([...source.matchAll(/^control "QuizLifecycleDAO" as (\w+)$/gm)].map(match => match[1]));
  const storageMethods = new Set(["saveQuiz", "saveSource", "saveQuestion", "saveQuestionSource"]);
  const explicitNotation = source.includes("' MessageNotation: call-return-self");
  const labelledExecutions = source.includes("' ExecutionPolicy: provider-only");
  const displayedSteps = new Map(getSequenceSteps(source).map(step => [step.line, step.number]));
  const executableReceivers = new Set([...source.matchAll(/^boundary "«external»\\n:(?:ModelProvider|OpenRouterAPI)" as (\w+)$/gm)].map(match => match[1]));
  const entityNames = new Map([...source.matchAll(/^entity ":(\w+)" as (\w+)$/gm)].map(match => [match[2], match[1]]));
  const counts = { calls: 0, replies: 0, events: 0, selfCalls: 0 };
  let inNote = false;
  /** @returns {string} Stable snapshot of pending calls and executions. */
  const state = () => JSON.stringify({ calls, activations: [...activations].sort(([a], [b]) => a.localeCompare(b)) });
  /** @param {number} line Source line. @param {string} reason Failure. @returns {never} @throws {Error} Always. */
  const fail = (line, reason) => { throw new Error(`Sequence line ${line}: ${reason}`); };
  /** @param {string} alias Lifeline. @param {"root"|"call"|"self"} kind Execution origin. @returns {void} */
  const open = (alias, kind) => { activations.set(alias, [...(activations.get(alias) ?? []), kind]); };
  /** @param {string} alias Lifeline. @param {"root"|"call"|"self"} kind Expected origin. @param {number} line Source line. @returns {void} @throws {Error} Mismatched close. */
  const close = (alias, kind, line) => {
    const stack = activations.get(alias) ?? [];
    if (stack.at(-1) !== kind) fail(line, "activation close does not match its execution");
    if (stack.length === 1) activations.delete(alias);
    else activations.set(alias, stack.slice(0, -1));
  };

  const sourceLines = source.split(/\r?\n/);
  for (const [index, raw] of sourceLines.entries()) {
    const line = raw.trim();
    const n = index + 1;
    if (line.startsWith("note ")) { inNote = true; continue; }
    if (inNote) { if (line === "end note") inNote = false; continue; }
    if (labelledExecutions && line.startsWith("' Execution:")) {
      const receiver = line.match(/^' Execution: (\w+) \w+\(.*\)$/)?.[1];
      if (!executableReceivers.has(receiver)) fail(n, "execution labels are restricted to ModelProvider");
    }
    if (!line || line.startsWith("'")) continue;
    const execution = line.match(/^(activate|deactivate)\s+(\w+)$/);
    if (execution) {
      if (!participants.has(execution[2])) fail(n, "unknown execution lifeline");
      if (execution[1] === "activate") open(execution[2], "root");
      else close(execution[2], activations.get(execution[2])?.at(-1) === "self" ? "self" : "root", n);
      continue;
    }
    if (/^(alt|opt|loop)\s/.test(line)) {
      frames.push({ operator: line.split(" ")[0], entry: state() });
      continue;
    }
    if (/^else(?:\s|$)/.test(line)) {
      const frame = frames.at(-1);
      if (!frame || frame.operator !== "alt") fail(n, "else without alt");
      if (state() !== frame.entry) fail(n, "branch leaves a call or activation unfinished");
      continue;
    }
    if (line === "end") {
      const frame = frames.pop();
      if (!frame || state() !== frame.entry) fail(n, "fragment does not restore its entry call/activation state");
      continue;
    }
    const match = line.match(/^(\w+)\s*(->>|-->|->)\s*(\w+)\s*(\+\+|--)?\s*:\s*(.+)$/);
    if (!match) {
      if (/\w\s*(?:-+>|<-+)\s*\w.*:/.test(line)) fail(n, "unsupported message syntax");
      continue;
    }
    const [, from, arrow, to, marker, label] = match;
    const operation = label.match(/^(?:call )?(\w+)\(.*\)$/)?.[1];
    if (labelledExecutions && arrow !== "-->" && from !== to && executableReceivers.has(to) && operation) {
      const executionLabel = label.replace(/^call /, "");
      const executionNumber = displayedSteps.get(n) + 1;
      const expected = [`' Execution: ${to} ${executionLabel}`, `note right of ${to}`, `<font size=18><b>${executionNumber}.</b> ${executionLabel}</font>`, "end note", `autonumber ${executionNumber + 1}`];
      if (expected.some((value, offset) => sourceLines[index + 1 + offset]?.trim() !== value)) {
        fail(n, "method call must show its execution at the receiving activation");
      }
    }
    if (explicitNotation) {
      const returnData = sourceLines[index - 1]?.trim().match(/^' ReturnData: (.+)$/)?.[1];
      if (arrow === "-->" && (!returnData || label !== `return ${returnData}`)) {
        fail(n, "reply must use return with its concrete value and declare matching ReturnData immediately before it");
      }
      if (arrow === "->" && from !== to && !/^call \w+\(.*\)$/.test(label)) {
        fail(n, "inter-object call must use call method(args)");
      }
      if (from === to && arrow === "->" && !/^\w+\(.*\)$/.test(label)) {
        fail(n, "self-call must use method(args) without the call prefix");
      }
      if (arrow === "->") {
        const args = label.match(/\((.*)\)$/)?.[1]?.split(",").map(argument => argument.trim()) ?? [];
        if (args.some(argument => /^[A-Z][A-Za-z0-9]*$/.test(argument))) {
          fail(n, "call arguments must be instances or values, not class names");
        }
      }
      if (arrow === "-->" && !/^return (?:void\b|[a-z]\w*:\s*\w+)/.test(label)) {
        fail(n, "return must identify a result variable and its type, or void");
      }
    }
    if (!participants.has(from) || !participants.has(to)) fail(n, "unknown lifeline");
    const pending = calls.at(-1);
    if (fullActivations && !activations.has(from)) fail(n, `${from} has no sender activation`);
    if (arrow === "-->") {
      if (!pending || pending.to !== from || pending.from !== to) fail(n, `return ${from} -> ${to} does not match the current call`);
      if ((marker === "--") !== pending.active) fail(n, "return must close exactly the activation opened by its call");
      calls.pop();
      if (marker === "--") close(from, "call", n);
      if (fullActivations && !activations.has(to)) fail(n, `${to} has no activation at the return endpoint`);
      counts.replies++;
    } else {
      if (pending && pending.to !== from) fail(n, `${from} continues while ${pending.to} still owes a return`);
      if (implicitStorage && arrow === "->" && from === to && storageReceivers.has(to) && storageMethods.has(operation)) {
        if (!pending || pending.to !== to || pending.from === to || marker !== "++") {
          fail(n, "storage execution needs an active caller and a nested activation");
        }
        open(to, "self");
        counts.selfCalls++;
        continue;
      }
      if (selfConstructors && arrow === "->" && from === to && label === `${entityNames.get(to)}()`) {
        if (!pending || pending.to !== to || pending.from === to || marker !== "++") {
          fail(n, "entity self-constructor needs an active caller and a nested activation");
        }
        open(to, "self");
        counts.selfCalls++;
        continue;
      }
      if (arrow === "->>") {
        if (marker === "--") fail(n, "asynchronous event cannot close a synchronous activation");
        if (marker === "++") open(to, "root");
        if (fullActivations && !activations.has(to)) fail(n, `${to} has no event receiver activation`);
        counts.events++;
      } else {
        if (marker === "--") fail(n, "call cannot close an activation");
        if (marker === "++") {
          open(to, "call");
        }
        if (fullActivations && !activations.has(to)) fail(n, `${to} has no call receiver activation`);
        calls.push({ from, to, active: marker === "++" });
        counts.calls++;
      }
    }
  }
  if (frames.length || calls.length || activations.size || inNote) fail(source.split(/\r?\n/).length, "unclosed fragment, call, activation or note");
  return counts;
}

/**
 * Validate the report's DAO/Entity responsibility convention, not application code.
 * @param {string} source Complete sequence PUML with declared class-role lifelines.
 * @param {string} classSource Corresponding View/DAO/Entity class PUML.
 * @returns {{constructors: number, daoCalls: number}} Checked constructor and DAO call counts.
 * @throws {Error} Unknown class/operation, entity business method, construction by
 * a non-DAO, wrong response assembler, mismatched constructor or missing dependency.
 * Input is local diagram text only; this function has no side effects.
 */
export function validateDaoEntityResponsibilities(source, classSource) {
  const classes = new Map([...classSource.matchAll(/^class (\w+) <<([^>]+)>> \{\r?\n([\s\S]*?)^}/gm)]
    .map(match => [match[1], { stereotype: match[2], body: match[3] }]));
  const participants = new Map([...source.matchAll(/^(boundary|control|entity)\s+"(.*?)"\s+as\s+(\w+)$/gm)]
    .map(match => [match[3], { kind: match[1], name: match[2].replace(/^«.*?»\\n/, "").replace(/^:/, "") }]));
  for (const [name, definition] of classes) {
    if (definition.stereotype !== "entity") continue;
    const methods = [...definition.body.matchAll(/^\s*[+\-#~](\w+)\(([^)]*)\)(?::\s*([^\n]+))?/gm)];
    if (methods.length !== 2 || methods.some(method => method[1] !== name || method[3])) {
      throw new Error(`${name}: entity must declare only its constructor overloads, not business methods`);
    }
    const parameters = methods.map(method => method[2].trim());
    if (!parameters.includes("") || !parameters.includes(`data: ${name}Data`)) {
      throw new Error(`${name}: constructors must accept typed data and a zero-argument initializer`);
    }
  }
  const responseNames = new Set(["AssistantResponse", "AnswerResponse", "QuizDraft", "QuizSummary"]);
  let constructors = 0;
  let daoCalls = 0;
  let inNote = false;
  const lines = source.split(/\r?\n/);
  for (const [index, raw] of lines.entries()) {
    const line = raw.trim();
    if (line.startsWith("note ")) { inNote = true; continue; }
    if (inNote) { if (line === "end note") inNote = false; continue; }
    const match = line.match(/^(\w+)\s*(->>|-->|->)\s*(\w+)\s*(?:\+\+|--)?\s*:\s*(.+)$/);
    if (!match) continue;
    const [, from, arrow, to, label] = match;
    const sender = participants.get(from);
    const receiver = participants.get(to);
    if (sender?.kind === "entity" && arrow !== "-->") {
      if (from !== to || arrow !== "->" || label !== `${sender.name}()`) {
        throw new Error(`${sender.name}: entity cannot perform outgoing business calls`);
      }
      continue;
    }
    if (arrow === "-->" || !receiver) continue;
    const definition = classes.get(receiver.name);
    if (!definition) throw new Error(`Missing class: ${receiver.name}`);
    const operation = label.match(/^(?:call )?(\w+)\((.*)\)$/);
    if (receiver.kind === "entity") {
      if (sender?.kind !== "control" || !sender.name.endsWith("DAO")) {
        throw new Error(`${receiver.name}: only a DAO may construct an entity in this report`);
      }
      if (arrow !== "->" || !operation || operation[1] !== receiver.name) {
        throw new Error(`${receiver.name}: DAO-to-entity message must be its constructor`);
      }
      if (responseNames.has(receiver.name) && sender.name !== `${receiver.name}DAO`) {
        throw new Error(`${receiver.name}: construction belongs to ${receiver.name}DAO`);
      }
      if (!operation[2].trim() || operation[2].includes(",")) {
        throw new Error(`${receiver.name}: DAO constructor call expects one typed data record`);
      }
      if (lines[index + 1]?.trim() !== `${to} -> ${to} ++ : ${receiver.name}()`
        || lines[index + 2]?.trim() !== `deactivate ${to}`) {
        throw new Error(`${receiver.name}: DAO call must be followed by its nested entity self-constructor`);
      }
      constructors++;
    } else if (receiver.kind === "control") {
      if (!operation || !new RegExp(`[+\\-#~]${operation[1]}\\(`).test(definition.body)) {
        throw new Error(`${receiver.name}: called DAO method is absent from the class`);
      }
      daoCalls++;
    }
    if (receiver.kind === "boundary" && ["view", "external"].includes(definition.stereotype)) {
      const role = definition.stereotype === "external" ? "External API" : "View";
      const signatures = new Map([...definition.body.matchAll(/^\s*[+\-#~](\w+)\(([^)]*)\)/gm)]
        .map(method => [method[1], method[2].trim() ? method[2].split(",").length : 0]));
      if (!operation || !signatures.has(operation[1])) throw new Error(`${receiver.name}: called ${role} method is absent from the class`);
      const actual = operation[2].trim() ? operation[2].split(",").length : 0;
      if (actual !== signatures.get(operation[1])) throw new Error(`${role} argument count mismatch: ${receiver.name}.${operation[1]}`);
    }
    if (sender && sender.name !== receiver.name && classes.has(sender.name)) {
      const dependency = new RegExp(`^${sender.name} (?:\\.\\.>|-->) ${receiver.name}(?:\\s|$)`, "m");
      if (!dependency.test(classSource)) {
        throw new Error(`${sender.name} -> ${receiver.name}: missing class dependency`);
      }
    }
  }
  return { constructors, daoCalls };
}

/**
 * Require DAO coverage using the class as the reference. Default scope covers
 * every class DAO/method. Explicit business profiles select high-level operations
 * while preserving the broader class diagram and validating every shown call.
 * @param {string} source Local sequence PUML; notes are not method invocations.
 * @param {string} classSource Matching class PUML with typed DAO signatures.
 * @returns {{daos: number, methods: number}} DAO and distinct method counts.
 * @throws {Error} A class DAO/method is omitted, a sequence DAO/method is unknown,
 * or an invocation supplies a different number of arguments from its signature.
 * No files, network calls or application state are read or modified.
 */
export function validateDaoSequenceCoverage(source, classSource) {
  let classes = new Map([...classSource.matchAll(/^class (\w+) <<DAO>> \{\r?\n([\s\S]*?)^}/gm)]
    .map(match => [match[1], new Map([...match[2].matchAll(/^\s*[+\-#~](\w+)\(([^)]*)\):\s*([^\r\n]+)/gm)]
      .map(operation => [operation[1], operation[2].trim() ? operation[2].split(",").length : 0]))]));
  const scope = source.match(/^' DaoScope:\s*(.+)$/m)?.[1]?.trim() ?? "full";
  const profiles = {
    "personal-reference": [
      ["PersonalAssistantDAO", ["postMessage"]], ["ConversationDAO", ["run"]],
      ["ConversationScopeDAO", ["loadAuthorizedSnapshot", "validateResult"]],
      ["AiGatewayDAO", ["runAssistant"]], ["OrchestratorDAO", ["run"]],
      ["AskDocumentDAO", ["execute"]], ["SummarizeDocumentDAO", ["execute"]],
      ["GenerateQuizDAO", ["execute"]], ["DocumentIndexDAO", ["search"]],
      ["GroundingValidationDAO", ["validate"]], ["AssistantResponseDAO", ["createResponse"]],
      ["QuizDraftDAO", ["createDraft"]], ["QuizStorageDAO", ["saveDraft"]],
    ],
    "tutor-reference": [
      ["StudentMaterialDAO", ["listMaterials", "renderSlide"]], ["PageNoteDAO", ["get", "save"]],
      ["MaterialAccessDAO", ["authorizeView", "authorizeTutor"]], ["CourseMaterialTutorDAO", ["ask"]],
      ["TutorConversationDAO", ["ask"]], ["AiGatewayDAO", ["askCourseMaterial"]],
      ["TutorPipelineDAO", ["run"]], ["DocumentIndexDAO", ["search"]],
      ["GroundingValidationDAO", ["validate"]], ["AnswerResponseDAO", ["createResponse"]],
    ],
    "quiz-reference": [
      ["QuizDAO", ["generate"]],
      ["QuizLifecycleDAO", ["create", "validateQuizOutput", "saveQuiz", "saveSource", "saveQuestion", "saveQuestionSource"]],
      ["QuizAccessDAO", ["authorizeGeneration", "loadDocument"]], ["AiGatewayDAO", ["generate"]],
      ["QuizGeneratorDAO", ["generate"]], ["DocumentIndexDAO", ["search"]],
      ["QuizValidationDAO", ["validate"]], ["QuizDraftDAO", ["createDraft"]],
    ],
    "personal-main": [
      ["PersonalAssistantDAO", ["createConversation", "postMessage"]], ["ConversationDAO", ["create", "run"]],
      ["ConversationScopeDAO", ["loadAuthorizedSnapshot", "validateResult"]],
      ["AiGatewayDAO", ["runAssistant"]], ["OrchestratorDAO", ["run"]],
      ["AskDocumentDAO", ["execute"]], ["SummarizeDocumentDAO", ["execute"]],
      ["GenerateQuizDAO", ["execute"]], ["DocumentIndexDAO", ["search"]],
      ["GroundingValidationDAO", ["validate"]], ["AssistantResponseDAO", ["createResponse"]],
      ["QuizDraftDAO", ["createDraft"]],
      ["QuizStorageDAO", ["saveDraft", "getDraft"]],
    ],
    "tutor-main": [
      ["StudentMaterialDAO", ["listMaterials", "getPage"]], ["PageNoteDAO", ["get", "save"]],
      ["MaterialAccessDAO", ["authorizeView", "authorizeTutor"]],
      ["CourseMaterialTutorDAO", ["ask"]], ["TutorConversationDAO", ["ask"]],
      ["AiGatewayDAO", ["askCourseMaterial"]], ["TutorPipelineDAO", ["run"]],
      ["DocumentIndexDAO", ["search"]], ["GroundingValidationDAO", ["validate"]],
      ["AnswerResponseDAO", ["createResponse"]],
    ],
    "quiz-generation": [
      ["QuizDAO", ["generate"]],
      ["QuizLifecycleDAO", ["create", "saveDraft"]],
      ["QuizAccessDAO", ["authorizeGeneration"]],
      ["AiGatewayDAO", ["generate"]],
      ["QuizGeneratorDAO", ["generate"]],
      ["DocumentIndexDAO", ["search"]],
      ["QuizValidationDAO", ["validate"]],
      ["QuizDraftDAO", ["createDraft"]],
    ],
  };
  if (Object.hasOwn(profiles, scope)) {
    const scoped = new Map();
    for (const [name, methods] of profiles[scope]) {
      const declared = classes.get(name);
      if (!declared) throw new Error(`Profile DAO missing from class: ${name}`);
      for (const method of methods) {
        if (!declared.has(method)) throw new Error(`Profile method missing from class: ${name}.${method}`);
      }
      scoped.set(name, new Map(methods.map(method => [method, declared.get(method)])));
    }
    classes = scoped;
  } else if (scope !== "full") {
    throw new Error(`Unsupported DAO scope: ${scope}`);
  }
  const participants = new Map([...source.matchAll(/^control "([^"]+)" as (\w+)$/gm)]
    .map(match => [match[2], match[1]]));
  const sequenceDaos = new Set(participants.values());
  for (const name of classes.keys()) {
    if (!sequenceDaos.has(name)) throw new Error(`Class DAO missing from sequence: ${name}`);
  }
  for (const name of sequenceDaos) {
    if (!classes.has(name)) throw new Error(`Sequence DAO outside the declared class scope: ${name}`);
  }
  const called = new Set();
  let inNote = false;
  for (const raw of source.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith("note ")) { inNote = true; continue; }
    if (inNote) { if (line === "end note") inNote = false; continue; }
    const match = line.match(/^\w+\s*(?:->>|->)\s*(\w+)\s*(?:\+\+)?\s*:\s*(?:call )?(\w+)\((.*)\)$/);
    if (!match || !participants.has(match[1])) continue;
    const [, target, method, args] = match;
    const name = participants.get(target);
    const expected = classes.get(name).get(method);
    if (expected === undefined) throw new Error(`Unknown class DAO method: ${name}.${method}`);
    const actual = args.trim() ? args.split(",").length : 0;
    if (actual !== expected) throw new Error(`DAO argument count mismatch: ${name}.${method}: ${actual}/${expected}`);
    called.add(`${name}.${method}`);
  }
  for (const [name, methods] of classes) {
    for (const method of methods.keys()) {
      if (!called.has(`${name}.${method}`)) throw new Error(`Class DAO method missing from sequence: ${name}.${method}`);
    }
  }
  return { daos: classes.size, methods: called.size };
}

/**
 * Require participating Entity lifelines and actual constructor interactions.
 * Args: source and classSource are the matching local PUML texts.
 * Personal/Tutor scopes include all class entities; Quiz generation excludes
 * QuizSummary, QuizAttempt and QuizAnswer because decisions/attempts are separate.
 * @param {string} source Sequence PUML with one supported DaoScope.
 * @param {string} classSource Matching View/DAO/Entity class diagram.
 * @returns {{entities: number}} Unique participating entities checked; no side effects.
 * @throws {Error} Unsupported scope, missing/foreign entity or unused entity column.
 */
export function validateSequenceEntityCoverage(source, classSource) {
  const scope = source.match(/^' DaoScope:\s*(.+)$/m)?.[1]?.trim();
  if (!["personal-main", "tutor-main", "quiz-generation", "personal-reference", "tutor-reference", "quiz-reference"].includes(scope)) throw new Error(`Unsupported entity scope: ${scope}`);
  const declared = new Set([...classSource.matchAll(/^class (\w+) <<entity>>/gm)].map(match => match[1]));
  const excluded = scope === "quiz-reference"
    ? new Set(["QuizSummary", "QuizAttempt", "QuizAnswer", "Student", "Teacher", "CourseOffering", "QuizRequest", "McqSingleQuestion"])
    : scope === "quiz-generation" ? new Set(["QuizSummary", "QuizAttempt", "QuizAnswer"]) : new Set();
  const required = new Set([...declared].filter(name => !excluded.has(name)));
  const entities = new Map([...source.matchAll(/^entity ":(\w+)" as (\w+)$/gm)].map(match => [match[2], match[1]]));
  const constructed = new Set();
  for (const match of source.matchAll(/^(\w+) -> (\w+) \+\+ : (?:call )?(\w+)\([^\n]*\)$/gm)) {
    if (match[1] !== match[2] && entities.get(match[2]) === match[3]) constructed.add(match[3]);
  }
  for (const name of required) {
    if (![...entities.values()].includes(name)) throw new Error(`Entity missing from sequence: ${name}`);
    if (!constructed.has(name)) throw new Error(`Entity has no constructor interaction: ${name}`);
  }
  for (const name of entities.values()) {
    if (!required.has(name)) throw new Error(`Entity outside the declared flow scope: ${name}`);
  }
  return { entities: required.size };
}

/**
 * Check explicit provider calls without making any network requests.
 * @param {string} source Local sequence with a supported DaoScope and model-provider lifeline.
 * @param {string} classSource Matching class PUML declaring the external API interface.
 * @returns {{calls: number, embeddingCalls: number, chatCalls: number}} Provider call counts; no side effects.
 * @throws {Error} Missing provider/operation/purpose, wrong signature or a non-Python caller.
 * Request variables represent typed model/input or model/messages/JSON-Schema bodies;
 * provider errors propagate through existing Python/Java contracts.
 */
export function validateOpenRouterCalls(source, classSource) {
  const scope = source.match(/^' DaoScope:\s*(.+)$/m)?.[1]?.trim();
  const requiredPurposes = {
    "personal-reference": ["intentRequest", "embeddingRequest", "rerankRequest", "answerRequest", "summaryRequest", "quizRequest"],
    "tutor-reference": ["contextRequest", "embeddingRequest", "rerankRequest", "answerRequest"],
    "quiz-reference": ["embedding", "rerank", "generateQuiz"],
    "personal-main": ["intentRequest", "embeddingRequest", "rerankRequest", "answerRequest", "summaryRequest", "quizRequest"],
    "tutor-main": ["contextRequest", "embeddingRequest", "rerankRequest", "answerRequest"],
    "quiz-generation": ["embeddingRequest", "rerankRequest", "quizRequest"],
  };
  if (!Object.hasOwn(requiredPurposes, scope)) throw new Error(`Unsupported provider scope: ${scope}`);
  const provider = source.match(/^boundary "«external»\\n:(?:OpenRouterAPI|ModelProvider)" as (\w+)$/m)?.[1];
  if (!provider) throw new Error("OpenRouter API lifeline is missing");
  const definition = classSource.match(/^class (?:OpenRouterAPI|ModelProvider) <<external>> \{\r?\n([\s\S]*?)^}/m)?.[1];
  const logicalQuiz = scope === "quiz-reference";
  const requiredSignatures = logicalQuiz ? [
    "+embedding(query: String): QueryVector",
    "+rerank(query: String, candidates: DocumentChunk[]): RankedEvidence",
    "+generateQuiz(evidence: EvidenceSet, schema: JsonSchema): QuizDraftData",
  ] : ["+createEmbedding(body: EmbeddingRequest): EmbeddingResponse", "+createChatCompletion(body: ChatCompletionRequest): ChatCompletionResponse"];
  if (!definition || requiredSignatures.some(signature => !definition.includes(signature))) {
    throw new Error("OpenRouter API class contract is missing or invalid");
  }
  const pythonDaos = new Set(["DocumentIndexDAO", "OrchestratorDAO", "AskDocumentDAO", "SummarizeDocumentDAO", "GenerateQuizDAO", "TutorPipelineDAO", "QuizGeneratorDAO"]);
  const names = new Map([...source.matchAll(/^control "([^"]+)" as (\w+)$/gm)].map(match => [match[2], match[1]]));
  const purposes = new Set();
  const counts = { calls: 0, embeddingCalls: 0, chatCalls: 0 };
  for (const match of source.matchAll(/^(\w+) -> (\w+) \+\+ : (?:call )?(\w+)\(([^\n]*)\)$/gm)) {
    const [, caller, target, method, request] = match;
    if (target !== provider) continue;
    if (!pythonDaos.has(names.get(caller))) throw new Error(`OpenRouter must be called by Python: ${caller}`);
    if (logicalQuiz) {
      const argumentsByMethod = { embedding: "query", rerank: "query, candidateChunks", generateQuiz: "evidence, schema" };
      if (argumentsByMethod[method] !== request) throw new Error("OpenRouter request uses the wrong operation or arguments");
      purposes.add(method);
    } else {
      if (method !== "createEmbedding" && method !== "createChatCompletion") throw new Error(`Unsupported OpenRouter operation: ${method}`);
      if ((method === "createEmbedding") !== (request === "embeddingRequest")) throw new Error("OpenRouter request uses the wrong operation");
      purposes.add(request);
    }
    counts.calls++;
    if (method === "createEmbedding" || method === "embedding") counts.embeddingCalls++; else counts.chatCalls++;
  }
  for (const purpose of requiredPurposes[scope]) {
    if (!purposes.has(purpose)) throw new Error(`OpenRouter purpose missing: ${purpose}`);
  }
  return counts;
}
