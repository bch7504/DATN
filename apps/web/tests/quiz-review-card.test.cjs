const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");

// Exercise the real TSX without loading network-bound image or navigation clients.
function load(file, imports = {}) {
  const source = fs.readFileSync(path.resolve(__dirname, "../src/components", file + ".tsx"), "utf8");
  const js = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, esModuleInterop: true,
  } }).outputText;
  const result = {};
  new Function("exports", "require", js)(result, name => imports[name] ?? require(name));
  return result;
}
const math = load("quiz/math-text");
const content = load("personal-documents/assistant-message-content", { "@/components/quiz/math-text": math });
const sources = load("ui/source-citation", {
  "next/link": ({ href, children }) => React.createElement("a", { href }, children),
  "@/components/personal-documents/assistant-message-content": content,
});
const { QuizReviewCard } = load("quiz/quiz-review-card", {
  "./math-text": math, "./quiz-question-image": {}, "@/components/ui/source-citation": sources,
  "@/components/personal-documents/assistant-message-content": content,
});
function render(changes, teacher = false) {
  const review = {
    questionText: "Test", options: [{index:0,text:"AND"}, {index:1,text:"NAND"}],
    selectedOptionIndex: 0, correctOptionIndex: 1, isCorrect: false, explanation: "**Logic**", citations: [], ...changes,
  };
  return renderToStaticMarkup(React.createElement(QuizReviewCard, { review, number: 1, teacher }));
}
test("Answer review distinguishes chosen, correct and skipped answers", () => {
  assert.match(render(), /Bạn chọn.*Đáp án đúng.*Giải thích.*<strong>Logic<\/strong>/);
  assert.match(render({selectedOptionIndex:1,isCorrect:true}), /Bạn chọn đúng/);
  assert.match(render({selectedOptionIndex:null}), /Chưa trả lời/);
  assert.doesNotMatch(render({explanation:" "}), /Giải thích|Xem đoạn trích/);
});
test("Long excerpts are deferred and links preserve document and page even with repeated sources", () => {
  const citation = {documentId:"a/b",pageNumber:4,excerpt:"long excerpt"};
  const html = render({citations:[citation,citation,{...citation,excerpt:""}]});
  assert.equal(html.match(/<details/g).length,2);
  assert.doesNotMatch(html,/long excerpt|<details open/);
  assert.equal(html.match(/materials\/a%2Fb\/viewer\?page=4/g).length,3);
});
test("Source tables, emphasis and math render safely alongside OCR text", () => {
  const text = "[Bảng trang 4.1]\n| Cổng | Công thức |\n| --- | :---: |\n| **AND** | $A \\cdot B$ |\n| A\\|B | $|x|$ |\n## Nhận xét\n- <script>alert(0)</script>";
  const html = renderToStaticMarkup(React.createElement(content.AssistantMessageContent,{text}));
  assert.match(html,/<table /);
  assert.equal(html.match(/<td /g).length,4);
  assert.match(html,/A\|B/);
  assert.match(html,/class="katex"/);
  assert.match(html,/<strong>AND<\/strong>/);
  assert.match(html,/<h3 .*Nhận xét/);
  assert.doesNotMatch(html,/<script>/);
  assert.match(html,/&lt;script&gt;/);
});

test("Teacher review identifies the student and never links into the student-only viewer", () => {
  const html = render({citations:[{documentId:"d", pageNumber:3, excerpt:"source body"}]}, true);
  assert.match(html, /Sinh viên chọn/);
  assert.match(html, /Đáp án đúng/);
  assert.match(html, /Xem đoạn trích/);
  assert.doesNotMatch(html, /source body|\/materials\/|Bạn chọn/);
});
test("Draft and slide sources show available metadata without a hover-only excerpt", () => {
  const source = props => renderToStaticMarkup(React.createElement(sources.SourceCitation, props));
  const html = source({label:"Tài liệu hỗ trợ", documentName:"Logic.pdf", pageNumber:4, excerpt:"raw text"});
  assert.match(html, /Tài liệu hỗ trợ.*Logic.pdf.*Trang 4/);
  assert.match(html, /<summary/);
  assert.doesNotMatch(html, /raw text|title=/);
  assert.doesNotMatch(source({documentName:"a.pdf"}), /Trang |undefined|<details/);
});
