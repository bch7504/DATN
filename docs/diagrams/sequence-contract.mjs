/**
 * Check the call/return contract of the report's PlantUML sequence subset.
 * @param {string} source Complete local PlantUML source; notes are ignored.
 * @returns {{calls: number, replies: number, events: number}} Counts after every
 * synchronous call has returned to its caller and every branch has joined.
 * With `ActivationPolicy: full`, both message endpoints must have an execution;
 * explicit roots and asynchronous receivers may span several nested calls.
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
  const counts = { calls: 0, replies: 0, events: 0 };
  let inNote = false;
  /** @returns {string} Stable snapshot of pending calls and executions. */
  const state = () => JSON.stringify({ calls, activations: [...activations].sort(([a], [b]) => a.localeCompare(b)) });
  /** @param {number} line Source line. @param {string} reason Failure. @returns {never} @throws {Error} Always. */
  const fail = (line, reason) => { throw new Error(`Sequence line ${line}: ${reason}`); };
  /** @param {string} alias Lifeline. @param {"root"|"call"} kind Execution origin. @returns {void} */
  const open = (alias, kind) => { activations.set(alias, [...(activations.get(alias) ?? []), kind]); };
  /** @param {string} alias Lifeline. @param {"root"|"call"} kind Expected origin. @param {number} line Source line. @returns {void} @throws {Error} Mismatched close. */
  const close = (alias, kind, line) => {
    const stack = activations.get(alias) ?? [];
    if (stack.at(-1) !== kind) fail(line, "activation close does not match its execution");
    if (stack.length === 1) activations.delete(alias);
    else activations.set(alias, stack.slice(0, -1));
  };

  for (const [index, raw] of source.split(/\r?\n/).entries()) {
    const line = raw.trim();
    const n = index + 1;
    if (line.startsWith("note ")) { inNote = true; continue; }
    if (inNote) { if (line === "end note") inNote = false; continue; }
    if (!line || line.startsWith("'")) continue;
    const execution = line.match(/^(activate|deactivate)\s+(\w+)$/);
    if (execution) {
      if (!participants.has(execution[2])) fail(n, "unknown execution lifeline");
      if (execution[1] === "activate") open(execution[2], "root");
      else close(execution[2], "root", n);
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
    const [, from, arrow, to, marker] = match;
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
 * a non-DAO, wrong response assembler, missing typed data or missing dependency.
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
    if (methods.length !== 1 || methods[0][1] !== name) {
      throw new Error(`${name}: entity must declare only its constructor, not business methods`);
    }
    if (methods[0][2] !== `data: ${name}Data` || methods[0][3]) {
      throw new Error(`${name}: constructor must receive typed ${name}Data and have no return declaration`);
    }
  }
  const responseNames = new Set(["AssistantResponse", "AnswerResponse", "QuizDraft", "QuizSummary"]);
  let constructors = 0;
  let daoCalls = 0;
  let inNote = false;
  for (const raw of source.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith("note ")) { inNote = true; continue; }
    if (inNote) { if (line === "end note") inNote = false; continue; }
    const match = line.match(/^(\w+)\s*(->>|-->|->)\s*(\w+)\s*(?:\+\+|--)?\s*:\s*(.+)$/);
    if (!match) continue;
    const [, from, arrow, to, label] = match;
    const sender = participants.get(from);
    const receiver = participants.get(to);
    if (sender?.kind === "entity" && arrow !== "-->") {
      throw new Error(`${sender.name}: entity cannot perform outgoing business calls`);
    }
    if (arrow === "-->" || !receiver || to === "Model") continue;
    const definition = classes.get(receiver.name);
    if (!definition) throw new Error(`Missing class: ${receiver.name}`);
    const operation = label.match(/^(\w+)\((.*)\)$/);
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
        throw new Error(`${receiver.name}: constructor expects one typed data record`);
      }
      constructors++;
    } else if (receiver.kind === "control") {
      if (!operation || !new RegExp(`[+\\-#~]${operation[1]}\\(`).test(definition.body)) {
        throw new Error(`${receiver.name}: called DAO method is absent from the class`);
      }
      daoCalls++;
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
 * every class DAO/method; `DaoScope: quiz-generation` covers the explicit Quiz
 * generation contract only, while preserving the broader class diagram.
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
  if (scope === "quiz-generation") {
    const required = new Map([
      ["QuizDAO", ["generate"]],
      ["QuizLifecycleDAO", ["create", "validateQuizOutput", "saveQuiz", "saveSource", "saveQuestion", "saveQuestionSource"]],
      ["QuizAccessDAO", ["authorizeGeneration", "loadDocument"]],
      ["AiGatewayDAO", ["generate"]],
      ["QuizGeneratorDAO", ["generate"]],
      ["DocumentIndexDAO", ["search"]],
      ["QuizValidationDAO", ["validate"]],
      ["QuizDraftDAO", ["createDraft"]],
    ]);
    const scoped = new Map();
    for (const [name, methods] of required) {
      const declared = classes.get(name);
      if (!declared) throw new Error(`Generation DAO missing from class: ${name}`);
      for (const method of methods) {
        if (!declared.has(method)) throw new Error(`Generation method missing from class: ${name}.${method}`);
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
    const match = line.match(/^\w+\s*(?:->>|->)\s*(\w+)\s*(?:\+\+)?\s*:\s*(\w+)\((.*)\)$/);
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
