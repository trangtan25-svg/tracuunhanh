import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const handler = require("../api/sheet.js");

function createMockRes() {
  const headers = {};
  let statusCode = 200;
  let body = null;
  return {
    setHeader(k, v) {
      headers[k.toLowerCase()] = v;
    },
    status(code) {
      statusCode = code;
      return this;
    },
    json(data) {
      body = data;
      return { statusCode, headers, body };
    },
    get result() {
      return { statusCode, headers, body };
    }
  };
}

test("api/sheet rejects non-GET methods with 405", async () => {
  const res = createMockRes();
  await handler({ method: "POST", query: {} }, res);
  assert.equal(res.result.statusCode, 405);
  assert.equal(res.result.headers.allow, "GET");
});

test("api/sheet returns 503 unconfigured when APPS_SCRIPT_URL is missing", async () => {
  const prev = process.env.APPS_SCRIPT_URL;
  delete process.env.APPS_SCRIPT_URL;
  try {
    const res = createMockRes();
    await handler({ method: "GET", query: {} }, res);
    assert.equal(res.result.statusCode, 503);
    assert.equal(res.result.body.ok, false);
    assert.equal(res.result.body.unconfigured, true);
  } finally {
    if (prev !== undefined) process.env.APPS_SCRIPT_URL = prev;
  }
});

test("api/sheet forwards query params cleanly and sets CDN cache header", async () => {
  const prevUrl = process.env.APPS_SCRIPT_URL;
  const prevFetch = globalThis.fetch;
  process.env.APPS_SCRIPT_URL = "https://script.google.com/macros/s/DEMO_ID/exec";

  let capturedUrl = "";
  globalThis.fetch = async (url) => {
    capturedUrl = url;
    return {
      ok: true,
      status: 200,
      async text() {
        return JSON.stringify({ ok: true, headers: ["Mã"], rows: [{ _row: 2, "Mã": "A1" }] });
      }
    };
  };

  try {
    const res = createMockRes();
    await handler({ method: "GET", query: { action: "search", q: "A1", gid: "1276301646", tab: "DATA TASK SEARCH" } }, res);
    assert.equal(res.result.statusCode, 200);
    assert.equal(res.result.body.ok, true);
    assert.match(capturedUrl, /action=search/);
    assert.match(capturedUrl, /q=A1/);
    assert.match(capturedUrl, /gid=1276301646/);
    assert.match(capturedUrl, /tab=DATA\+TASK\+SEARCH/);
    assert.match(res.result.headers["cache-control"], /s-maxage=30/);
  } finally {
    globalThis.fetch = prevFetch;
    if (prevUrl !== undefined) {
      process.env.APPS_SCRIPT_URL = prevUrl;
    } else {
      delete process.env.APPS_SCRIPT_URL;
    }
  }
});

test("api/sheet disables cache when refresh=1", async () => {
  const prevUrl = process.env.APPS_SCRIPT_URL;
  const prevFetch = globalThis.fetch;
  process.env.APPS_SCRIPT_URL = "https://script.google.com/macros/s/DEMO_ID/exec";

  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    async text() {
      return JSON.stringify({ ok: true, headers: [], rows: [] });
    }
  });

  try {
    const res = createMockRes();
    await handler({ method: "GET", query: { action: "all", refresh: "1" } }, res);
    assert.equal(res.result.statusCode, 200);
    assert.equal(res.result.headers["cache-control"], "no-store");
  } finally {
    globalThis.fetch = prevFetch;
    if (prevUrl !== undefined) {
      process.env.APPS_SCRIPT_URL = prevUrl;
    } else {
      delete process.env.APPS_SCRIPT_URL;
    }
  }
});
