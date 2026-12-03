const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");
const { spawnSync } = require("node:child_process");

const source = fs.readFileSync(path.join(__dirname, "../src/lib/study-plan-dates.ts"), "utf8");
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const api = {};
vm.runInNewContext(compiled, { exports: api, Intl, Date, RangeError });

test("plan containment preserves an existing range without changing its input", () => {
  const plan = Object.freeze({ startDate: "2026-10-20", endDate: "2026-11-05" });
  const result = api.requiredPlanRange(plan, ["2026-10-31T02:00:00Z", "2026-11-02T13:08:00Z", null, undefined, ""], "Asia/Ho_Chi_Minh");
  assert.equal(result.startDate, plan.startDate);
  assert.equal(result.endDate, plan.endDate);
  assert.notEqual(result, plan);
});

test("a one-day plan can explicitly expand to contain a multi-day schedule and deadline", () => {
  const result = api.requiredPlanRange({ startDate: "2026-10-31", endDate: "2026-10-31" }, ["2026-10-31T02:00:00Z", "2026-11-02T13:08:00Z", "2026-11-02T13:08:00Z"], "Asia/Ho_Chi_Minh");
  assert.equal(result.startDate, "2026-10-31");
  assert.equal(result.endDate, "2026-11-02");
});

test("earlier schedules and later task deadlines extend both ends without shrinking the plan", () => {
  const result = api.requiredPlanRange({ startDate: "2026-10-20", endDate: "2026-10-31" }, ["2026-10-18T02:00:00Z", "2026-11-03T14:00:00Z"], "Asia/Ho_Chi_Minh");
  assert.equal(result.startDate, "2026-10-18");
  assert.equal(result.endDate, "2026-11-03");
});

test("calendar bounds use the account IANA zone rather than UTC dates", () => {
  const plan = { startDate: "2026-10-31", endDate: "2026-10-31" };
  const times = ["2026-11-01T00:30:00Z"];
  assert.equal(api.requiredPlanRange(plan, times, "America/Los_Angeles").endDate, "2026-10-31");
  assert.equal(api.requiredPlanRange(plan, times, "Asia/Ho_Chi_Minh").endDate, "2026-11-01");
  assert.equal(api.requiredPlanRange(plan, ["2026-10-31T00:30:00Z"], "America/Los_Angeles").startDate, "2026-10-30");
});

test("malformed inputs fail before a misleading plan range is returned", () => {
  assert.throws(() => api.requiredPlanRange({ startDate: "2026-11-02", endDate: "2026-10-31" }, [], "UTC"), RangeError);
  assert.throws(() => api.requiredPlanRange({ startDate: "31/10/2026", endDate: "2026-11-02" }, [], "UTC"), RangeError);
  const plan = { startDate: "2026-10-31", endDate: "2026-10-31" };
  assert.throws(() => api.requiredPlanRange(plan, ["invalid"], "UTC"), RangeError);
  assert.throws(() => api.requiredPlanRange(plan, [], "Invalid/Zone"), RangeError);
});

test("plan date labels keep the original calendar date without UTC conversion", () => {
  assert.equal(api.planDateLabel("2026-10-31"), "31/10/2026");
  assert.equal(api.planDateLabel(""), "");
});

test("account wall clock converts and round trips independently from the device zone", () => {
  const instant = api.planInputToInstant("2026-11-17T21:00", "Asia/Ho_Chi_Minh");
  assert.equal(instant, "2026-11-17T14:00:00.000Z");
  assert.equal(api.planDateTimeInput(instant, "Asia/Ho_Chi_Minh"), "2026-11-17T21:00");
  assert.equal(api.requiredPlanRange({ startDate: "2026-11-17", endDate: "2026-11-17" }, ["2026-11-17T21:00"], "Asia/Ho_Chi_Minh").endDate, "2026-11-17");
  assert.equal(api.planInputToInstant("2026-11-17T21:00", "Asia/Kathmandu"), "2026-11-17T15:15:00.000Z");
});

test("calendar week windows use account midnight and include DST-shortened weeks", () => {
  assert.equal(api.planInputToInstant("2026-11-16T00:00", "Asia/Ho_Chi_Minh"), "2026-11-15T17:00:00.000Z");
  const start = api.planInputToInstant("2026-03-02T00:00", "America/New_York");
  const end = api.planInputToInstant("2026-03-09T00:00", "America/New_York");
  assert.equal((Date.parse(end) - Date.parse(start)) / 3_600_000, 167);
});

test("invalid civil dates and DST gaps/folds are rejected instead of silently shifted", () => {
  for (const value of ["2026-02-30T10:00", "2026-11-17T24:30", "bad"]) {
    assert.throws(() => api.planInputToInstant(value, "UTC"), RangeError);
  }
  assert.throws(() => api.planInputToInstant("2026-03-08T02:30", "America/New_York"), /không tồn tại/);
  assert.throws(() => api.planInputToInstant("2026-11-01T01:30", "America/New_York"), /bị trùng/);
  assert.equal(api.planInputToInstant("2026-11-01T01:30", "America/New_York", "2026-11-01T06:30:15Z"), "2026-11-01T06:30:15.000Z");
  assert.throws(() => api.planInputToInstant("2026-11-17T21:00", "Invalid/Zone"), RangeError);
});

test("the same account input produces the same instant on UTC, Tokyo and Los Angeles devices", () => {
  const program = `const vm=require('node:vm'); const api={}; vm.runInNewContext(${JSON.stringify(compiled)}, {exports:api,Intl,Date,RangeError}); process.stdout.write(api.planInputToInstant('2026-11-17T21:00','Asia/Ho_Chi_Minh'));`;
  for (const zone of ["UTC", "Asia/Tokyo", "America/Los_Angeles"]) {
    const result = spawnSync(process.execPath, ["-e", program], { encoding: "utf8", env: { ...process.env, TZ: zone } });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, "2026-11-17T14:00:00.000Z");
  }
});

test("a plan appears on every day from its start through its end, including later weeks", () => {
  const plan = { startDate: "2026-12-02", endDate: "2026-12-16" };
  for (const date of ["2026-12-02", "2026-12-06", "2026-12-07", "2026-12-13", "2026-12-16"]) {
    assert.equal(api.planCoversDate(plan, date), true);
  }
  assert.equal(api.planCoversDate(plan, "2026-12-01"), false);
  assert.equal(api.planCoversDate(plan, "2026-12-17"), false);
  assert.equal(api.planCoversDate(plan, "invalid"), false);
});
