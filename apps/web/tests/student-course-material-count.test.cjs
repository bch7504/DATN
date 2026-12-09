const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");
const filename = path.join(__dirname, "../src/lib/course-material-counts.ts");
const compiled = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
});
const loaded = new Module(filename);
loaded._compile(compiled.outputText, filename);
const { countMaterialsByOffering } = loaded.exports;

test("published material counts deduplicate documents per class and include every PDF type", () => {
  const shared = { id: "slide", materialType: "SLIDE_PDF", publishedOfferings: [
    { offeringId: "class1" }, { offeringId: "class1" }, { offeringId: "class2" },
  ] };
  assert.deepEqual(countMaterialsByOffering([
    shared, shared,
    { id: "book", materialType: "SUPPORTING_PDF", publishedOfferings: [{ offeringId: "class1" }] },
    { id: "reference", materialType: "REFERENCE_PDF", publishedOfferings: [{ offeringId: "class2" }] },
    { id: "private", materialType: "SLIDE_PDF", publishedOfferings: [] },
  ]), { class1: 2, class2: 2 });
  assert.deepEqual(countMaterialsByOffering([]), {});
});

test("student course cards show counts derived from published materials", () => {
  const page = fs.readFileSync(
    path.join(__dirname, "../src/app/(student)/course-offerings/course-workspace.tsx"),
    "utf8"
  );

  assert.match(page, /const documents = await materialApi\.getMaterials\(\)/);
  assert.match(page, /setMaterialCounts\(countMaterialsByOffering\(documents\)\)/);
  assert.match(page, /materialCounts\[offering\.id\] \?\? 0/);
  assert.doesNotMatch(page, /offering\.materialsCount \|\| 4/);
});
