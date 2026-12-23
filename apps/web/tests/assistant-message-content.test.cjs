const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

/** Args: repository component path. Input: actual TSX implementation with approved imports.
 * Returns: compiled exports; no network/config. Throws: unknown imports or compilation/runtime errors. */
function loadComponent(relativePath) {
  const source = fs.readFileSync(path.join(process.cwd(), relativePath), 'utf8');
  const compiled = ts.transpileModule(source, {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
  const exports = {};
  vm.runInNewContext(compiled, {exports,require(name) {
    if (name === './assistant-message-content') return loadComponent('src/components/personal-documents/assistant-message-content.tsx');
    if (name === '@/components/quiz/math-text') return loadComponent('src/components/quiz/math-text.tsx');
    if (['react/jsx-runtime','katex'].includes(name)) return require(name);
    throw new Error(`Unexpected import: ${name}`);
  }});
  return exports;
}
const { AssistantMessageContent } = loadComponent('src/components/personal-documents/assistant-message-content.tsx');
const { CitationExcerpt, excerptParagraphs, cleanExcerptText } = loadComponent('src/components/personal-documents/citation-excerpt.tsx');
/** Args: untrusted answer text. Returns: static markup from the actual React renderer. Throws: rendering failures. */
function render(text) { return renderToStaticMarkup(React.createElement(AssistantMessageContent,{text})); }

test('Assistant answer renders headings, emphasis, lists and inline/display formulas', () => {
  const html=render('## Hệ nhị phân\n\nDùng **0 và 1**, gọi là *bit* và $2^0$. [chunk:15][chunk:16]\n\n$$N=\\sum_{i=0}^{n-1}a_i2^i$$\n\n- 4 bit\n- 8 bit\n\n1. Bước đầu\n2. Bước sau');
  assert.match(html,/<h3[^>]*>Hệ nhị phân<\/h3>/);
  assert.match(html,/<strong>0 và 1<\/strong>/);
  assert.match(html,/<em>bit<\/em>/);
  assert.match(html,/katex-display/);
  assert.match(html,/<math/);
  assert.match(html,/<ul/);assert.match(html,/<ol/);
  assert.doesNotMatch(html,/\[chunk:/);
});

test('Assistant renderer escapes HTML/code and refuses trusted TeX HTML commands', () => {
  const html=render('<img src=x onerror=alert(1)>\n\n```html\n<script>alert(1)</script>\n```\n\n$\\href{javascript:alert(1)}{click}$');
  assert.match(html,/&lt;img/);assert.match(html,/&lt;script/);
  assert.doesNotMatch(html,/<img|<script|href="javascript:/);
});

test('Assistant hides provider citation envelopes, including grouped chunk IDs, without losing answer text or math', () => {
  for (const marker of ['[chunk:13]', '【chunk:15】【chunk:16】【chunk:13】', '［chunk:15］', '\uE200cite\uE202chunk:13\uE201', '\uE200cite\uE202chunk:15\uE202chunk:16\uE201', '\uE200cite\uE202chunk:document-abc:24\uE201']) {
    const html=render(`**Hệ nhị phân** chỉ dùng $0$ và $1$. ${marker} Nội dung tiếp theo.`);
    assert.match(html,/<strong>Hệ nhị phân<\/strong>/);
    assert.match(html,/katex/);
    assert.match(html,/Nội dung tiếp theo/);
    assert.doesNotMatch(html,/chunk:|[\uE200\uE201\uE202]/);
  }
  const html=render('Nguồn thứ nhất. \uE200cite\uE202chunk:13\uE201 \uE200cite\uE202chunk:15\uE201 Nguồn thứ hai.');
  assert.match(html,/Nguồn thứ nhất/);assert.match(html,/Nguồn thứ hai/);
  assert.doesNotMatch(html,/chunk:|[\uE200\uE201\uE202]/);
});

test('Assistant supports alternate math delimiters and malformed/empty input without crashing', () => {
  assert.match(render('\\[2^3=8\\]\n\n\\(a_i\\)'),/katex-display/);
  assert.match(render('$$\\frac{$$'),/katex-error/);
  assert.doesNotThrow(()=>render(''));
});

test('Assistant renders a compact Markdown truth table as table cells', () => {
  const html=render('Bảng trạng thái của cổng NOT là:\n| $A$ | $f$ |\n|--|--|\n| 0 | 1 |\n| 1 | 0 |');
  assert.match(html,/<table/);
  assert.match(html,/<thead/);
  assert.match(html,/<th[^>]*scope="col"/);
  assert.equal((html.match(/<tr/g)||[]).length,3);
  assert.match(html,/<td[^>]*>0<\/td>/);
  assert.match(html,/<td[^>]*>1<\/td>/);
  assert.match(html,/katex/);
  assert.doesNotMatch(html,/\|--\|--\|/);
});

test('Assistant escapes untrusted HTML inside Markdown table cells', () => {
  const html=render('| Tên | Giá trị |\n|---|---|\n| <img src=x onerror=alert(1)> | 1 |');
  assert.match(html,/<table/);
  assert.match(html,/&lt;img/);
  assert.doesNotMatch(html,/<img/);
});

test('De Morgan Tutor answer renders both overline formulas and preserves separated numbered list starts',()=>{
  const answer='Định lý De Morgan gồm hai quy tắc:\n\n1. Phủ định của một tích logic:\n$$\\overline{A\\cdot B}=\\overline{A}+\\overline{B}$$\n\n2. Phủ định của một tổng logic:\n$$\\overline{A+B}=\\overline{A}\\cdot\\overline{B}$$\n\nĐổi **AND thành OR** và **OR thành AND**.';
  const html=render(answer);
  assert.equal((html.match(/class="katex-display"/g)||[]).length,2);
  assert.match(html,/<ol[^>]*start="1"/);assert.match(html,/<ol[^>]*start="2"/);
  assert.match(html,/<strong>AND thành OR<\/strong>/);assert.match(html,/<strong>OR thành AND<\/strong>/);
});

test('Citation layout splits long excerpts without changing letters, numbers or punctuation', () => {
  const excerpt='CH ƯƠ NG 1.  Đoạn trích mô phỏng thứ nhất.\nPhần tiếp theo nói về cơ số 2. Nội dung kiểm tra thứ tư giữ số 2.5 và các ký hiệu.\n\nĐoạn sau vẫn giữ nguyên $a_i$.';
  const paragraphs=excerptParagraphs(excerpt);
  assert.ok(paragraphs.length>=2);
  assert.equal(paragraphs.join('').replace(/\s/g,''),excerpt.normalize('NFC').replace(/\s/g,''));
  const html=renderToStaticMarkup(React.createElement(CitationExcerpt,{text:excerpt}));
  assert.match(html,/aria-label="Đoạn trích từ tài liệu"/);
  assert.match(html,/Văn bản trích xuất gốc/);
  assert.doesNotMatch(html,/<details[^>]*\bopen/);
  assert.match(html,/CH ƯƠ NG/);
});

test('Citation empty text and untrusted HTML are rendered safely',()=>{
  assert.equal(excerptParagraphs(' \n ').length,0);
  const html=renderToStaticMarkup(React.createElement(CitationExcerpt,{text:'<script>alert(1)</script>'}));
  assert.match(html,/&lt;script/);assert.doesNotMatch(html,/<script>/);
});

test('Citation display joins known Vietnamese PDF fragments but preserves math and unknown words',()=>{
  const original='Tr ọng số t ương ứng. Ưu đi ểm c ủa hệ l à r ất dễ thể hi ện bằng thiết bị cơ, đi ện. Như ợc điểm c ủa mô phỏng l à bi ểu diễn d ài, th ời gian vi ết và đ ọc d ài.';
  assert.equal(cleanExcerptText(original),'Trọng số tương ứng. Ưu điểm của hệ là rất dễ thể hiện bằng thiết bị cơ, điện. Nhược điểm của mô phỏng là biểu diễn dài, thời gian viết và đọc dài.');
  assert.equal(cleanExcerptText('a i + b i = c i; 2 1 0 1 2 2 \uF02D \uF0AE; h ị; tênriêngtổnghợp'),'a i + b i = c i; 2 1 0 1 2 2 − →; h ị; tênriêngtổnghợp');
  const html=renderToStaticMarkup(React.createElement(CitationExcerpt,{text:original}));
  assert.match(html,/Trọng số tương ứng/);
  assert.ok(html.includes(original),'Verbatim source must remain in the expandable original');
});

test('Citation marks a cut-off source and joins verified PDF word fragments',()=>{
  const original='ịnh tuyến trong việc truyền dẫn. Căn c ứ vào đ ặc điểm và ch ức năng của mạch t ổ hợp';
  const cleaned=cleanExcerptText(original);
  assert.match(cleaned,/Căn cứ vào đặc điểm và chức năng của mạch tổ hợp/);
  assert.ok(cleaned.startsWith('ịnh tuyến'));
  const html=renderToStaticMarkup(React.createElement(CitationExcerpt,{text:original}));
  assert.match(html,/… ịnh tuyến/);
  assert.match(html,/hợp …/);
  assert.ok(html.includes(original),'The expandable original remains unchanged');
});

test('Citation removes an exact repeated passage separated by a glued page footer, not similar unique sentences',()=>{
  const passage='Tr ọng số của mô phỏng tương ứng với dữ liệu kiểm tra. Ưu đi ểm c ủa hệ mô phỏng được dùng để kiểm tra giao diện. Như ợc điểm của ví dụ là dòng bị tách khi đọc. Đây là đoạn kiểm thử tổng hợp đủ dài để nhận diện phần lặp nguyên khối.';
  const once=cleanExcerptText(passage);
  assert.equal(cleanExcerptText(`${passage}\nPTIT${passage}\nPTIT`),once);
  assert.equal(cleanExcerptText(`${passage} ${passage}`),once);
  const distinct=cleanExcerptText(`${passage} Đoạn thứ hai có nội dung khác. ${passage}`);
  assert.ok(distinct.includes('Đoạn thứ hai có nội dung khác.'));
  assert.equal((distinct.match(/Trọng số của mô phỏng/g)||[]).length,2);
  assert.equal(cleanExcerptText('Học viện PTIT có dữ liệu mô phỏng.'),'Học viện PTIT có dữ liệu mô phỏng.');
});

test("Personal citations keep the table, equation, and verbatim source available", () => {
  const text = "## Kết quả\nCổng | Đầu ra\n--- | ---\nAND | $A \\cdot B$\n\n- **Đọc lại**";
  const html = renderToStaticMarkup(React.createElement(CitationExcerpt, { text }));
  assert.match(html, /<table /);
  assert.match(html, /class="katex"/);
  assert.match(html, /<strong>Đọc lại<\/strong>/);
  assert.ok(html.includes(text));
});
