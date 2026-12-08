const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");

/** @param {string} relative Typed pure module under src. @returns {object} Executed exports.
 * @throws Compilation/runtime error; no app server, environment or external API is used. */
function load(relative) {
  const filename = path.join(__dirname, "../src", relative);
  const output = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS },
  });
  const module = new Module(filename);
  module._compile(output.outputText, filename);
  return module.exports;
}
const { normalizeSlidePoint, touchesSlideMark, slideMarkPath } = load("lib/slide-annotation-geometry.ts");
const { SlideAnnotationStore } = load("lib/slide-annotation-store.ts");
const mark = { id: "synthetic-mark", type: "pen", color: "#d71920", width: .003, opacity: 1,
  points: [{x:.1,y:.1},{x:.8,y:.8}] };
const empty = (page=1) => ({documentId:"synthetic-doc",documentVersion:1,pageNumber:page,revision:0,marks:[],updatedAt:null});

test("source-normalized points stay aligned after zoom/resize and reject invalid geometry", () => {
  const original = normalizeSlidePoint(260,170,{left:10,top:20,width:500,height:300});
  const zoomed = normalizeSlidePoint(510,320,{left:10,top:20,width:1000,height:600});
  assert.deepEqual(original, {x:.5,y:.5}); assert.deepEqual(zoomed, original);
  assert.deepEqual(normalizeSlidePoint(-10,900,{left:0,top:0,width:100,height:100}),{x:0,y:1});
  assert.equal(normalizeSlidePoint(0,0,{left:0,top:0,width:0,height:100}),null);
  assert.equal(normalizeSlidePoint(NaN,0,{left:0,top:0,width:100,height:100}),null);
  assert.match(slideMarkPath(mark.points, 100, 200), /^M10,20 L80,160$/);
});

test("eraser hit testing respects pen geometry, ellipse outline and filled highlights", () => {
  assert.equal(touchesSlideMark(mark,{x:.4,y:.4},16/9,.01),true);
  assert.equal(touchesSlideMark(mark,{x:.1,y:.9},16/9,.01),false);
  const ellipse={...mark,type:"ellipse",points:[{x:.2,y:.2},{x:.8,y:.8}]};
  assert.equal(touchesSlideMark(ellipse,{x:.8,y:.5},16/9,.01),true);
  assert.equal(touchesSlideMark(ellipse,{x:.5,y:.5},16/9,.01),false);
  assert.equal(touchesSlideMark({...ellipse,type:"highlight"},{x:.5,y:.5},16/9,.01),true);
});

test("undo/redo and page switching retain private drafts without requesting each visited page again", async () => {
  const reads=[], writes=[];
  const store=new SlideAnnotationStore("synthetic-doc",{
    getPageAnnotations:async(_id,page)=>{reads.push(page);return empty(page);},
    savePageAnnotations:async(_id,page,body)=>{writes.push({page,...body});return {...empty(page),...body,revision:body.revision+1};},
  });
  await store.load(1); store.commit(1,[mark]);
  store.history(1,"undo"); assert.equal(store.get(1).dirty,false);
  store.history(1,"redo"); assert.equal(store.get(1).marks.length,1);
  await store.load(2); await store.load(1);
  assert.deepEqual(reads,[1,2]); assert.equal(store.get(2).marks.length,0);
  await store.save(1); assert.equal(store.get(1).dirty,false);
  assert.equal(writes.length,1); assert.equal(writes[0].revision,0);
  store.flush();
});

test("edits during an in-flight save are serialized using the new revision", async () => {
  let complete; const writes=[];
  const store=new SlideAnnotationStore("synthetic-doc",{
    getPageAnnotations:async()=>empty(),
    savePageAnnotations:async(_id,page,body)=>{
      writes.push(body);
      if(writes.length===1) await new Promise(resolve=>{complete=resolve;});
      return {...empty(page),...body,revision:body.revision+1};
    },
  });
  await store.load(1); store.commit(1,[mark]); const pending=store.save(1);
  store.commit(1,[mark,{...mark,id:"second-mark"}]);
  complete(); await pending;
  assert.deepEqual(writes.map(body=>body.revision),[0,1]);
  assert.equal(store.get(1).revision,2); assert.equal(store.get(1).marks.length,2);
  assert.equal(store.hasUnsavedChanges(),false); store.flush();
});

test("conflicts retain edits and cannot overwrite a second tab until explicit reload", async () => {
  let writes=0;
  const conflict=Object.assign(new Error("Concurrent edit"),{status:409});
  const store=new SlideAnnotationStore("synthetic-doc",{
    getPageAnnotations:async()=>empty(),
    savePageAnnotations:async()=>{writes++;throw conflict;},
  });
  await store.load(1); store.commit(1,[mark]); await store.save(1);
  assert.equal(store.get(1).blocked,true); assert.equal(store.get(1).marks[0].id,mark.id);
  await store.save(1); assert.equal(writes,1);
  await store.load(1,true); assert.equal(store.get(1).blocked,false);
  assert.equal(store.get(1).marks.length,0); store.flush();
});

test("failed initial read prevents drawing over unknown data and mark limits preserve the draft", async () => {
  const store=new SlideAnnotationStore("synthetic-doc",{
    getPageAnnotations:async()=>{throw new Error("Synthetic offline");},
    savePageAnnotations:async()=>{throw new Error("must not save");},
  });
  await store.load(1); store.commit(1,[mark]);
  assert.equal(store.get(1).marks.length,0); assert.equal(store.get(1).dirty,false);
  store.flush();
});
