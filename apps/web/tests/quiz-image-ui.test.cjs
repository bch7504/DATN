const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const loadClient = require("./helpers/load-api-client.cjs");

const root = path.resolve(__dirname, "..");

test("Quiz image uses authenticated Java download and revokes private blob URLs", () => {
  const source = fs.readFileSync(path.join(root, "src/components/quiz/quiz-question-image.tsx"), "utf8");
  assert.match(source, /apiDownload\(image\.url\)/);
  assert.match(source, /URL\.createObjectURL/);
  assert.match(source, /URL\.revokeObjectURL/);
  assert.doesNotMatch(source, /storageKey|STORAGE_|s3:/i);
});

test("Student and Teacher Quiz review render the optional grounded image", () => {
  const student = fs.readFileSync(path.join(root, "src/app/(student)/quiz/drafts/[draftId]/page.tsx"), "utf8");
  const teacher = fs.readFileSync(path.join(root, "src/app/teacher/quizzes/[quizId]/page.tsx"), "utf8");
  assert.match(student, /question\.image && <QuizQuestionImage image=\{question\.image\}/);
  assert.match(teacher, /question\.image && <QuizQuestionImage image=\{question\.image\}/);
});

test("Assignment attempt and scored response retain optional private image descriptors", async () => {
  const image = { id: "image-1", url: "/api/v1/quiz-images/image-1", altText: "Sơ đồ mạch logic" };
  const question = { id: "q-1", questionOrder: 1, questionText: "Dựa vào sơ đồ", options: [], image };
  const calls = [];
  const client = loadClient(async (url, options) => {
    calls.push({ url, method: options.method });
    if (url.endsWith("/quiz-attempts")) return Response.json({ attemptId: "attempt-1", questions: [question] });
    if (url.endsWith("/quiz-submissions")) return Response.json({ attemptId: "attempt-1", questionReviews: [{ ...question, questionId: "q-1" }] });
    throw new Error("Unexpected transport request");
  }, "http://java.test/api/v1");

  const attempt = await client.assignmentApi.startQuiz("assignment-1");
  const result = await client.assignmentApi.submitQuiz("assignment-1", "attempt-1", { "q-1": 0 });
  assert.equal(attempt.questions[0].image.id, image.id);
  assert.equal(result.questionReviews[0].image.url, image.url);
  assert.equal(result.questionReviews[0].image.altText, image.altText);
  assert.equal(calls.length, 2);
  assert.ok(calls.every((call) => call.url.startsWith("http://java.test/api/v1/student/assignments/") && call.method === "POST"));
});
