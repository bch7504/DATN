const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const filename=path.join(__dirname,'../src/lib/slide-tutor-selection.ts');
const compiled=ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}});
const loaded=new Module(filename);loaded._compile(compiled.outputText,filename);
const {extractTutorSelection,composeTutorQuestion,validSelectionBounds,normalizeSelectionText,slideHighlightOpacity}=loaded.exports;
const scope={documentId:'fixture-slide',documentVersion:3,pageNumber:2};
const selection={...scope,selectionId:'fixture-region',kind:'highlight',bounds:{x:.2,y:.2,width:.6,height:.5},text:'A + B = B + A',state:'ready'};
const layer={pageNumber:2,pageWidth:1000,pageHeight:500,items:[
  {text:'dòng hai',x:250,y:200,width:110,height:20},
  {text:'bên phải',x:450,y:110,width:100,height:20},
  {text:'bên trái',x:250,y:110,width:100,height:20},
  {text:'bên trái',x:250,y:110,width:100,height:20},
  {text:'ngoài vùng',x:850,y:50,width:100,height:20},
]};

test('region extraction sorts lines/columns, deduplicates identical items and keeps Vietnamese',()=>{
  assert.deepEqual(extractTutorSelection(layer,selection.bounds,'highlight',2),{state:'ready',text:'bên trái bên phải\ndòng hai'});
});
test('ellipse excludes bounding-box corners but includes central intersecting text',()=>{
  const input={...layer,items:[{text:'corner',x:200,y:100,width:15,height:15},{text:'center',x:480,y:200,width:40,height:20}]};
  assert.equal(extractTutorSelection(input,selection.bounds,'ellipse',2).text,'center');
  assert.match(extractTutorSelection(input,selection.bounds,'highlight',2).text,/corner/);
});
test('invalid/missing/mismatched regions never fall back to all text',()=>{
  for(const bounds of [{x:NaN,y:0,width:1,height:1},{x:0,y:0,width:0,height:1},{x:.8,y:0,width:.4,height:1}]) {
    assert.equal(validSelectionBounds(bounds),false);
    assert.deepEqual(extractTutorSelection(layer,bounds,'highlight',2),{state:'empty',text:''});
  }
  assert.equal(extractTutorSelection(null,selection.bounds,'highlight',2).state,'unavailable');
  assert.equal(extractTutorSelection(layer,selection.bounds,'highlight',1).state,'unavailable');
  assert.equal(extractTutorSelection({...layer,items:[]},selection.bounds,'highlight',2).state,'empty');
});
test('composition uses existing question contract, adds context only on explicit send, preserves notation',()=>{
  assert.deepEqual(composeTutorQuestion(' Giải thích ',null,scope),{valid:true,question:'Giải thích'});
  const result=composeTutorQuestion('Giải thích',selection,scope);
  assert.equal(result.valid,true);
  assert.equal(result.question,'Nội dung được chọn trên trang 2:\nA + B = B + A\n\nCâu hỏi: Giải thích');
  assert.equal(selection.text,'A + B = B + A');
  assert.equal(normalizeSelectionText('  Định\t lý\n A²  + B² \u0000 '),'Định lý\nA² + B²');
});
test('stale document/version/page, unfinished selection and blank question are rejected',()=>{
  for(const changed of [{documentId:'other'},{pageNumber:1},{documentVersion:4},{documentVersion:0},{state:'loading'},{state:'error'},{state:'empty'},{text:' '}]) {
    assert.equal(composeTutorQuestion('Giải thích',{...selection,...changed},scope).valid,false);
  }
  assert.equal(composeTutorQuestion(' ',selection,scope).valid,false);
});
test('2,000-character combined limit is enforced without silent truncation',()=>{
  assert.equal(composeTutorQuestion('x'.repeat(2000),null,scope).valid,true);
  assert.equal(composeTutorQuestion('x'.repeat(2001),null,scope).valid,false);
  const base=composeTutorQuestion('x',selection,scope).question.length;
  assert.equal(composeTutorQuestion('x'.repeat(2001-base),selection,scope).question.length,2000);
  assert.equal(composeTutorQuestion('x'.repeat(2002-base),selection,scope).valid,false);
});
test('highlight opacity remains within annotation contract and dark colors are softer',()=>{
  assert.equal(slideHighlightOpacity('#eab308'),.18);
  assert.equal(slideHighlightOpacity('#172033'),.15);
  assert.equal(slideHighlightOpacity('#000000'),.15);
});
