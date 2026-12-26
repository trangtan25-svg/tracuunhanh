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

test("api/sheet rejects non-GET/POST methods with 405", async () => {
  const res = createMockRes();
  await handler({ method: "DELETE", query: {} }, res);
  assert.equal(res.result.statusCode, 405);
  assert.equal(res.result.headers.allow, "GET, POST");
});

test("api/sheet POST forwards createTask JSON and disables caching", async () => {
  const prevUrl = process.env.APPS_SCRIPT_URL;
  const prevFetch = globalThis.fetch;
  process.env.APPS_SCRIPT_URL = "https://script.google.com/macros/s/DEMO_ID/exec";

  let sentMethod = "";
  let sentBody = "";
  globalThis.fetch = async (_url, opts) => {
    sentMethod = opts.method;
    sentBody = opts.body;
    return {
      ok: true,
      status: 200,
      async text() {
        return JSON.stringify({
          ok: true,
          mode: "createTask",
          row: { _row: 3, ID: "2", AC: "A874" }
        });
      }
    };
  };

  try {
    const res = createMockRes();
    await handler(
      {
        method: "POST",
        body: { action: "createTask", data: { AC: "A874", "Nội dụng WO": "Check FAK" } }
      },
      res
    );
    assert.equal(sentMethod, "POST");
    assert.match(sentBody, /createTask/);
    assert.equal(res.result.statusCode, 200);
    assert.equal(res.result.body.ok, true);
    assert.equal(res.result.body.row.ID, "2");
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

test("api/sheet POST returns clear 502 error if Apps Script returns HTML without doPost", async () => {
  const prevUrl = process.env.APPS_SCRIPT_URL;
  const prevFetch = globalThis.fetch;
  process.env.APPS_SCRIPT_URL = "https://script.google.com/macros/s/DEMO_ID/exec";

  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    async text() {
      return "<!DOCTYPE html><html>Script function not found: doPost</html>";
    }
  });

  try {
    const res = createMockRes();
    await handler({ method: "POST", body: { action: "createTask", data: { AC: "A874" } } }, res);
    assert.equal(res.result.statusCode, 502);
    assert.equal(res.result.body.ok, false);
    assert.match(res.result.body.error, /doPost/);
  } finally {
    globalThis.fetch = prevFetch;
    if (prevUrl !== undefined) {
      process.env.APPS_SCRIPT_URL = prevUrl;
    } else {
      delete process.env.APPS_SCRIPT_URL;
    }
  }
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
    assert.match(res.result.headers["cache-control"], /s-maxage=120/);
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

test("api/sheet disables CDN cache for writable creat task tab and returns 504 on timeout", async () => {
  const prevUrl = process.env.APPS_SCRIPT_URL;
  const prevFetch = globalThis.fetch;
  process.env.APPS_SCRIPT_URL = "https://script.google.com/macros/s/DEMO_ID/exec";

  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    async text() {
      return JSON.stringify({ ok: true, tabName: "creat task", headers: ["ID", "AC"], rows: [] });
    }
  });

  try {
    const res1 = createMockRes();
    await handler({ method: "GET", query: { action: "all", gid: "1750926827" } }, res1);
    assert.equal(res1.result.statusCode, 200);
    assert.equal(res1.result.headers["cache-control"], "no-store");

    const res2 = createMockRes();
    await handler({ method: "GET", query: { action: "all", tab: "creat task" } }, res2);
    assert.equal(res2.result.statusCode, 200);
    assert.equal(res2.result.headers["cache-control"], "no-store");

    globalThis.fetch = async () => {
      const abortErr = new Error("Aborted");
      abortErr.name = "AbortError";
      throw abortErr;
    };
    const resTimeout = createMockRes();
    await handler({ method: "GET", query: { action: "all", gid: "146305735" } }, resTimeout);
    assert.equal(resTimeout.result.statusCode, 504);
    assert.equal(resTimeout.result.body.ok, false);
  } finally {
    globalThis.fetch = prevFetch;
    if (prevUrl !== undefined) {
      process.env.APPS_SCRIPT_URL = prevUrl;
    } else {
      delete process.env.APPS_SCRIPT_URL;
    }
  }
});

test("api/sheet POST forwards addRow, updateRow, and deleteRow actions cleanly", async () => {
  const prevUrl = process.env.APPS_SCRIPT_URL;
  const prevFetch = globalThis.fetch;
  process.env.APPS_SCRIPT_URL = "https://script.google.com/macros/s/DEMO_ID/exec";

  const capturedPayloads = [];
  globalThis.fetch = async (_url, opts) => {
    capturedPayloads.push(JSON.parse(opts.body));
    return {
      ok: true,
      status: 200,
      async text() {
        return JSON.stringify({ ok: true, mode: "ok", row: { _row: 5, ID: "10", "TÊN HÓA CHẤT": "EC-1300L" } });
      }
    };
  };

  try {
    for (const action of ["addRow", "updateRow", "deleteRow"]) {
      const res = createMockRes();
      await handler({
        method: "POST",
        body: { action, tab: "hoa chat", rowNumber: 5, data: { "TÊN HÓA CHẤT": "EC-1300L" } }
      }, res);
      assert.equal(res.result.statusCode, 200);
      assert.equal(res.result.headers["cache-control"], "no-store");
    }
    assert.deepEqual(capturedPayloads.map((p) => p.action), ["addRow", "updateRow", "deleteRow"]);
    assert.equal(capturedPayloads[0].tab, "hoa chat");
  } finally {
    globalThis.fetch = prevFetch;
    if (prevUrl !== undefined) {
      process.env.APPS_SCRIPT_URL = prevUrl;
    } else {
      delete process.env.APPS_SCRIPT_URL;
    }
  }
});
