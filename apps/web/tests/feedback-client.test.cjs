const test = require("node:test");
const assert = require("node:assert/strict");
const loadApiClient = require("./helpers/load-api-client.cjs");

const base = "https://java.test/api/v1";
const timestamp = "2030-01-01T00:00:00Z";
const input = { type: "BUG", title: "Synthetic issue", content: "Synthetic reproduction steps" };

for (const role of ["STUDENT", "TEACHER"]) {
  test(`${role} feedback uses its Java endpoint and never submits reporter identity`, async () => {
    const report = { ...input, id: "report-1", reporterId: "session-owned-id", status: "OPEN", resolution: null, createdAt: timestamp, updatedAt: timestamp };
    const calls = [];
    const client = loadApiClient(async (url, options) => {
      calls.push({ url, method: options.method, body: JSON.parse(options.body) });
      assert.equal(options.credentials, "include");
      return Response.json(report, { status: 201 });
    }, base);
    const result = await client.feedbackApi.submit(role, { type: " BUG ", title: ` ${input.title} `, content: ` ${input.content} `, reporterId: "forged", status: "RESOLVED", role: "ADMIN" });
    assert.deepEqual(calls, [{ url: `${base}/${role.toLowerCase()}/feedback-reports`, method: "POST", body: input }]);
    assert.deepEqual(result, report);
    assert.equal(result.status, "OPEN");
    assert.equal(typeof result.id, "string");
    assert.equal(typeof result.createdAt, "string");
  });
}

test("feedback rejects missing, blank or oversized fields and unsupported roles before HTTP", async () => {
  const client = loadApiClient(() => { throw new Error("Must not call Java"); }, base);
  for (const value of [null, {}, { ...input, type: " " }, { ...input, type: "x".repeat(31) }, { ...input, title: " " }, { ...input, title: "x".repeat(201) }, { ...input, content: " " }, { ...input, content: "x".repeat(10001) }]) {
    await assert.rejects(client.feedbackApi.submit("STUDENT", value), { status: 422, code: "INVALID_FEEDBACK" });
  }
  await assert.rejects(client.feedbackApi.submit("ADMIN", input), { status: 403, code: "FORBIDDEN" });
});

test("feedback transport and Java validation errors remain visible without a fake success", async () => {
  let attempts = 0;
  const client = loadApiClient(async () => {
    attempts++;
    return Response.json({ code: "INVALID_FEEDBACK", message: "Synthetic validation error" }, { status: 422 });
  }, base);
  await assert.rejects(client.feedbackApi.submit("TEACHER", input), { status: 422, code: "INVALID_FEEDBACK", message: "Synthetic validation error" });
  assert.equal(attempts, 1);
  const offlineClient = loadApiClient(async () => { throw new TypeError("Synthetic outage"); }, base);
  await assert.rejects(offlineClient.feedbackApi.submit("STUDENT", input), { code: "NETWORK_UNAVAILABLE" });
});

test("feedback never confirms a malformed successful response as a saved report", async () => {
  for (const value of [null, {}, { ...input, id: "report-1", status: "OPEN" }]) {
    const client = loadApiClient(async () => Response.json(value, { status: 201 }), base);
    await assert.rejects(client.feedbackApi.submit("STUDENT", input), { status: 502, code: "INVALID_FEEDBACK_RESPONSE" });
  }
});

test("Student and Teacher reports reach the Admin queue and can be resolved through Java contracts", async () => {
  const reports = [];
  const client = loadApiClient(async (url, options) => {
    const endpoint = new URL(url).pathname.replace("/api/v1", "");
    const body = options.body ? JSON.parse(options.body) : null;
    if (options.method === "POST") {
      const role = endpoint.startsWith("/teacher/") ? "TEACHER" : "STUDENT";
      const report = { ...body, id: `report-${reports.length + 1}`, reporterId: `fixture-${role}`, status: "OPEN", resolution: null, createdAt: timestamp, updatedAt: timestamp };
      reports.push(report);
      return Response.json(report, { status: 201 });
    }
    if (options.method === "PATCH") {
      const report = reports.find((item) => endpoint.endsWith(`/${item.id}`));
      Object.assign(report, body);
      return Response.json(report);
    }
    return Response.json({ items: reports, page: 0, size: 20, totalItems: reports.length, totalPages: 1 });
  }, base);
  await client.feedbackApi.submit("STUDENT", input);
  await client.feedbackApi.submit("TEACHER", { ...input, title: "Synthetic Teacher issue" });
  const queue = await client.adminApi.getFeedbackReports(0, 20, "OPEN");
  assert.equal(queue.totalItems, 2);
  assert.deepEqual(queue.items.map((report) => report.reporterId), ["fixture-STUDENT", "fixture-TEACHER"]);
  const resolved = await client.adminApi.updateFeedbackReport(queue.items[0].id, { status: "RESOLVED", resolution: "Synthetic fix" });
  assert.equal(resolved.status, "RESOLVED");
  assert.equal(resolved.resolution, "Synthetic fix");
});
