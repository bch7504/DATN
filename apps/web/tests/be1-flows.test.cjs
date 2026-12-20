const test = require("node:test");
const assert = require("node:assert/strict");
const loadApiClient = require("./helpers/load-api-client.cjs");

const base = "http://java.test/api/v1";
function fixture(payload, status = 200) {
  const calls = [];
  const api = loadApiClient(async (url, options) => {
    calls.push({ path: url.slice(base.length), method: options.method || "GET",
      body: options.body ? JSON.parse(options.body) : undefined, headers: new Headers(options.headers) });
    return new Response(status === 204 ? null : JSON.stringify(payload), {
      status, headers: { "Content-Type": "application/json" },
    });
  }, base);
  return { api, calls };
}

test("join normalizes a code, sends only the code and maps pending enrollment", async () => {
  const { api, calls } = fixture({ id: "e", courseOfferingId: "c", status: "PENDING" }, 201);
  const result = await api.studentApi.joinCourse("  kts-7k2m9p ");
  assert.equal(result.status, "PENDING");
  assert.equal(result.offeringId, "c");
  assert.equal(calls[0].path, "/student/course-enrollments/join");
  assert.equal(calls[0].method, "POST");
  assert.deepEqual(calls[0].body, { joinCode: "KTS-7K2M9P" });
});

test("empty join codes never reach Java and disabled codes retain the conflict", async () => {
  const { api, calls } = fixture({ code: "JOIN_DISABLED", message: "Disabled" }, 409);
  await assert.rejects(api.studentApi.joinCourse(" "), { code: "INVALID_JOIN_CODE" });
  assert.equal(calls.length, 0);
  await assert.rejects(api.studentApi.joinCourse("KTS-7K2M9P"), { code: "JOIN_DISABLED", status: 409 });
});

test("regeneration reads the one-time raw code, toggling sends explicit false", async () => {
  const { api, calls } = fixture({ rawJoinCode: "KTS-ABCDEF", joinCodeHint: "CDEF" });
  assert.equal(await api.teacherApi.regenerateJoinCode("c"), "KTS-ABCDEF");
  await api.teacherApi.toggleJoinCode("c", false);
  assert.equal(calls[0].path, "/teacher/course-offerings/c/join-code/regenerate");
  assert.equal(calls[1].method, "PATCH");
  assert.deepEqual(calls[1].body, { enabled: false });
});

test("admin reopen never enables the join code on the client", async () => {
  const { api, calls } = fixture({ id: "c", status: "ACTIVE", joinEnabled: false });
  const result = await api.adminApi.reopenOffering("c");
  assert.equal(result.joinEnabled, false);
  assert.equal(calls[0].path, "/admin/course-offerings/c/reopen");
  assert.equal(calls[0].method, "POST");
  assert.equal(calls[0].body, undefined);
});

test("slide views reuse the same daily key for a page but not for another page", async () => {
  const { api, calls } = fixture(null, 204);
  for (const page of [0, 1, 1, 2]) await api.materialApi.recordPageView("doc", page);
  assert.equal(calls.length, 3);
  const keys = calls.map(c => c.headers.get("Idempotency-Key"));
  assert.ok(keys[0]);
  assert.equal(keys[0], keys[1]);
  assert.notEqual(keys[0], keys[2]);
  assert.equal(calls[0].path, "/student/materials/doc/pages/1/view-events");
});

test("daily goal preserves zero targets and upper limits", async () => {
  const { api, calls } = fixture({});
  const values = { targetPages: 0, targetQuizQuestions: 200, targetTasks: 50 };
  await api.reviewApi.updateDailyGoalConfig(values);
  assert.equal(calls[0].path, "/student/daily-goal");
  assert.deepEqual(calls[0].body, values);
});

test("attempt history separates class and personal results and keeps Java's 0-100 score", async () => {
  const { api, calls } = fixture([{ attemptId: "a", quizId: "q", quizTitle: "Quiz", teacherQuiz: true,
    score: 75, correctAnswersCount: 3, totalQuestionsCount: 4, attemptNumber: 2, submittedAt: "2026-12-01T00:00:00Z" }]);
  const [row] = await api.reviewApi.getAttemptHistory("class-1");
  assert.equal(row.percentage, 75);
  assert.equal(row.score, 3);
  assert.equal(row.maxScore, 4);
  assert.equal(row.attemptNumber, 2);
  assert.equal(row.completedAt, "2026-12-01T00:00:00Z");
  assert.match(row.quizTitle, /bài tập/);
  await api.reviewApi.getAttemptHistory("PERSONAL");
  assert.deepEqual(calls.map(c => c.path), ["/review/attempts?courseOfferingId=class-1", "/review/attempts"]);
});

test("stored result is read-only and rejects another student's attempt", async () => {
  const { api, calls } = fixture({ code: "FORBIDDEN_ATTEMPT", message: "Forbidden" }, 403);
  await assert.rejects(api.reviewApi.getAttemptResult("other"), { status: 403, code: "FORBIDDEN_ATTEMPT" });
  assert.equal(calls[0].method, "GET");
  assert.equal(calls[0].path, "/review/attempts/other");
});
