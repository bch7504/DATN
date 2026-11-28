const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

/** Loads the actual URL resolver with public synthetic settings only.
 * @param {string | undefined} configuredUrl Configured Java API URL or default.
 * @param {string | undefined} browserHostname Browser hostname; undefined means SSR.
 * @returns {typeof import('../src/lib/env')} Isolated module with no network or writes.
 * @throws {Error} If compilation or an unexpected runtime import fails.
 */
function loadEnv(configuredUrl, browserHostname) {
  const source = fs.readFileSync(path.join(__dirname, "../src/lib/env.ts"), "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  const context = {
    exports,
    URL,
    process: { env: { NEXT_PUBLIC_API_URL: configuredUrl } },
    console: { warn() {} },
    require(name) {
      if (name === "zod") return require("zod");
      throw new Error(`Unexpected runtime import: ${name}`);
    },
  };
  if (browserHostname !== undefined) context.window = { location: { hostname: browserHostname } };
  vm.runInNewContext(compiled, context);
  return exports;
}

for (const [name, configured, browser, expected] of [
  ["default API follows IPv4 browser", undefined, "127.0.0.1", "http://127.0.0.1:8088/api/v1"],
  ["localhost API follows IPv4 browser", "http://localhost:8088/api/v1/", "127.0.0.1", "http://127.0.0.1:8088/api/v1"],
  ["IPv4 API follows localhost browser", "http://127.0.0.1:8088/api/v1", "localhost", "http://localhost:8088/api/v1"],
  ["preserves HTTPS, port and path", "https://localhost:9443/custom/api/", "127.0.0.1", "https://127.0.0.1:9443/custom/api"],
  ["IPv6 loopback browser", "http://localhost:8088/api/v1", "[::1]", "http://[::1]:8088/api/v1"],
  ["IPv6 loopback API", "http://[::1]:8088/api/v1", "localhost", "http://localhost:8088/api/v1"],
  ["SSR preserves configured host", "http://localhost:8088/api/v1/", undefined, "http://localhost:8088/api/v1"],
  ["remote API stays configured", "https://java.example.test/api/v1/", "localhost", "https://java.example.test/api/v1"],
  ["remote browser cannot redirect API", "http://localhost:8088/api/v1", "app.example.test", "http://localhost:8088/api/v1"],
  ["lookalike API host is not loopback", "https://localhost.example.test/api/v1", "127.0.0.1", "https://localhost.example.test/api/v1"],
  ["lookalike browser host is not loopback", "http://localhost:8088/api/v1", "localhost.example.test", "http://localhost:8088/api/v1"],
  ["invalid config uses a same-site safe default", "not-a-url", "127.0.0.1", "http://127.0.0.1:8088/api/v1"],
]) {
  test(`Java cookie origin: ${name}`, () => {
    assert.equal(loadEnv(configured, browser).getApiUrl(), expected);
  });
}
