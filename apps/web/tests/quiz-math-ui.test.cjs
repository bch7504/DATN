const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const mathText = fs.readFileSync(path.join(__dirname, "../src/components/quiz/math-text.tsx"), "utf8");
const studentAssignments = fs.readFileSync(path.join(__dirname, "../src/app/(student)/assignments/[assignmentId]/page.tsx"), "utf8");
const teacherAssignments = fs.readFileSync(path.join(__dirname, "../src/app/teacher/assignments/[assignmentId]/page.tsx"), "utf8");
const studentQuizCreate = fs.readFileSync(path.join(__dirname, "../src/app/(student)/quiz/drafts/[draftId]/page.tsx"), "utf8");
const teacherQuizCreate = fs.readFileSync(path.join(__dirname, "../src/app/teacher/quizzes/[quizId]/page.tsx"), "utf8");

test("Quiz math rendering is safe and shared by Student and Teacher flows", async (t) => {
  await t.test("KaTeX accepts only explicit delimiters and never trusts input HTML", () => {
    assert.match(mathText, /MATH_SEGMENT/);
    assert.match(mathText, /renderToString/);
    assert.match(mathText, /trust:\s*false/);
    assert.match(mathText, /throwOnError:\s*false/);
    assert.match(mathText, /if \(!isDisplay && !isInline\) return <span/);
  });

  await t.test("Student assignment, review and creation views use the shared renderer", () => {
    assert.match(studentAssignments, /<MathText text=\{question\.questionText\}/);
    assert.match(studentAssignments, /<MathText text=\{option\.text\}/);
    assert.match(studentQuizCreate, /<AssistantMessageContent text=\{question\.explanation\}/);
  });

  await t.test("Teacher assignment and draft views use the shared renderer and show the Java score on the 0-100 scale", () => {
    assert.match(teacherAssignments, /<MathText text=\{entry\.questionText\}|<MathText text=\{review\.questionText\}/);
    assert.match(teacherAssignments, /Number\(quizDetail\.result\.score\)\.toFixed\(1\)\}\/100/);
    assert.doesNotMatch(teacherAssignments, /score \/ 10/);
    assert.match(teacherQuizCreate, /<MathText text=\{question\.questionText\}/);
  });
});
