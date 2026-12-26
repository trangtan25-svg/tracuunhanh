import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const chatHandler = require("../api/chat.js");

function createMockRes() {
  return {
    statusCode: 200,
    headers: {},
    body: "",
    setHeader(key, value) {
      this.headers[key] = value;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    send(payload) {
      this.body = payload;
      return this;
    },
    json(payload) {
      this.body = JSON.stringify(payload);
      return this;
    }
  };
}

test("chat handler rejects non-POST methods with 405", async () => {
  const req = { method: "GET", headers: {} };
  const res = createMockRes();
  await chatHandler(req, res);
  assert.equal(res.statusCode, 405);
  assert.equal(res.headers.Allow, "POST");
});

test("chat handler returns 503 unconfigured when GEMINI_API_KEY is missing", async () => {
  const prevKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  try {
    const req = { method: "POST", headers: {}, body: { message: "Tìm task A350" } };
    const res = createMockRes();
    await chatHandler(req, res);
    assert.equal(res.statusCode, 503);
    const parsed = JSON.parse(res.body);
    assert.equal(parsed.ok, false);
    assert.equal(parsed.unconfigured, true);
  } finally {
    if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
  }
});

test("chat handler returns 400 when message is empty", async () => {
  const prevKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "test-key";
  try {
    const req = { method: "POST", headers: {}, body: { message: "   " } };
    const res = createMockRes();
    await chatHandler(req, res);
    assert.equal(res.statusCode, 400);
    const parsed = JSON.parse(res.body);
    assert.equal(parsed.ok, false);
  } finally {
    if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevKey;
  }
});

test("chat handler calls Gemini Free Tier API, handles 503/404 model fallback, and parses JSON draft", async () => {
  const originalFetch = globalThis.fetch;
  const prevKey = process.env.GEMINI_API_KEY;
  const prevModel = process.env.GEMINI_MODEL;
  process.env.GEMINI_API_KEY = "test-gemini-key";
  delete process.env.GEMINI_MODEL;

  const requestedUrls = [];
  globalThis.fetch = async (url, init) => {
    requestedUrls.push({ url: String(url), headers: init.headers });
    if (requestedUrls.length === 1) {
      return {
        ok: false,
        status: 503,
        text: async () => JSON.stringify({ error: { message: "Model experiencing high demand" } })
      };
    }
    return {
      ok: true,
      status: 200,
      text: async () =>
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      answer: "Tìm thấy task 25-21-01-01 cho VN-A874.",
                      references: ["TASK 25-21-01-01", "P/N PN-787-GEN"],
                      draftTask: {
                        ac: "VN-A874",
                        wo: "",
                        description: "Replace buckle half assembly EX3 (Task 25-21-01-01)",
                        pic: "",
                        remark: "PN-787-GEN"
                      }
                    })
                  }
                ]
              }
            }
          ]
        })
    };
  };

  try {
    const req = {
      method: "POST",
      headers: {},
      body: {
        message: "Tìm task thay buckle seat tàu VN-A874 và tạo draft",
        context: {
          detectedAcCode: "VN-A874",
          tasks: [{ TASK: "25-21-01-01", AC: "B787" }],
          parts: [{ "P/N": "PN-787-GEN" }]
        }
      }
    };
    const res = createMockRes();
    await chatHandler(req, res);

    assert.equal(res.statusCode, 200);
    assert.equal(requestedUrls.length, 2);
    assert.match(requestedUrls[0].url, /gemini-3\.5-flash-lite:generateContent/);
    assert.match(requestedUrls[1].url, /gemini-3\.6-flash:generateContent/);
    assert.equal(requestedUrls[0].headers["x-goog-api-key"], "test-gemini-key");

    const parsed = JSON.parse(res.body);
    assert.equal(parsed.ok, true);
    assert.equal(parsed.model, "gemini-3.6-flash");
    assert.equal(parsed.reply.draftTask.ac, "VN-A874");
    assert.deepEqual(parsed.reply.references, ["TASK 25-21-01-01", "P/N PN-787-GEN"]);
  } finally {
    globalThis.fetch = originalFetch;
    if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevKey;
    if (prevModel === undefined) delete process.env.GEMINI_MODEL;
    else process.env.GEMINI_MODEL = prevModel;
  }
});

test("chat handler returns 429 rateLimited notice when Gemini Free Tier quota is exceeded", async () => {
  const originalFetch = globalThis.fetch;
  const prevKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "test-gemini-key";

  globalThis.fetch = async () => ({
    ok: false,
    status: 429,
    text: async () => JSON.stringify({ error: { message: "Resource exhausted" } })
  });

  try {
    const req = { method: "POST", headers: {}, body: { message: "Hỏi thử" } };
    const res = createMockRes();
    await chatHandler(req, res);
    assert.equal(res.statusCode, 429);
    const parsed = JSON.parse(res.body);
    assert.equal(parsed.ok, false);
    assert.equal(parsed.rateLimited, true);
  } finally {
    globalThis.fetch = originalFetch;
    if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevKey;
  }
});

test("chat handler returns 503 transientOverload when all fallback models return 503", async () => {
  const originalFetch = globalThis.fetch;
  const prevKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "test-gemini-key";

  const tried = [];
  globalThis.fetch = async (url) => {
    tried.push(String(url));
    return {
      ok: false,
      status: 503,
      text: async () => JSON.stringify({ error: { message: "High demand" } })
    };
  };

  try {
    const req = { method: "POST", headers: {}, body: { message: "Hỏi thử" } };
    const res = createMockRes();
    await chatHandler(req, res);
    assert.equal(res.statusCode, 503);
    assert.equal(tried.length, 4);
    const parsed = JSON.parse(res.body);
    assert.equal(parsed.ok, false);
    assert.equal(parsed.transientOverload, true);
  } finally {
    globalThis.fetch = originalFetch;
    if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevKey;
  }
});

test("sanitizeGroundedReply strips fabricated doc, REV, and references not present in Mini-RAG context", () => {
  const sanitized = chatHandler.sanitizeGroundedReply(
    {
      answer: "Đã tìm thấy task cho VN-A890.",
      references: [
        { kind: "TASK", code: "AMM 25-21-00-710-801", summary: "Real task" },
        { kind: "TASK", code: "AMM 99-99-99-FAKE", summary: "Hallucinated task" }
      ],
      draftTask: {
        ac: "VN-A874",
        workType: "adjusted",
        location: "34C",
        doc: "CMM FAKE-999",
        rev: "99",
        reply: "adjusted seat 34C IAW CMM FAKE-999 REV 99 Check satis"
      }
    },
    {
      detectedAcCode: "VN-A890",
      detectedType: "A350-941",
      tasks: [{ TASK: "AMM 25-21-00-710-801", AC: "A350" }],
      parts: [],
      recentCreatedTasks: []
    }
  );

  assert.equal(sanitized.references.length, 1);
  assert.equal(sanitized.references[0].code, "AMM 25-21-00-710-801");
  assert.equal(sanitized.draftTask.ac, "VN-A890");
  assert.equal(sanitized.draftTask.doc, "");
  assert.equal(sanitized.draftTask.rev, "");
  assert.match(sanitized.draftTask.reply, /REV ___/);
});

test("buildContextPrompt formats tasks and parts as compact TSV tables supporting up to 160 tasks", () => {
  const tasks = Array.from({ length: 165 }, (_, i) => ({
    AC: "A350",
    TASK: "AMM-25-" + i,
    CONTENT: "CABIN CHECK ITEM " + i
  }));
  const prompt = chatHandler.buildContextPrompt({
    detectedAcCode: "VN-A890",
    detectedType: "A350-941",
    tasks,
    parts: [{ "A/C type": "A350", "P/N": "PN-123", DESCRIPTION: "EXTINGUISHER HALON" }],
    recentCreatedTasks: []
  });
  assert.match(prompt, /AC \| TASK \| CONTENT/);
  assert.match(prompt, /AMM-25-0/);
  assert.match(prompt, /AMM-25-159/);
  assert.equal(prompt.includes("AMM-25-160"), false);

  const chemPrompt = chatHandler.buildContextPrompt({
    tasks: [],
    parts: [],
    chemicals: [{ "TÊN HÓA CHẤT": "3M EC-1300L", "MÃ / P/N": "EC-1300L" }],
    recentCreatedTasks: []
  });
  assert.match(chemPrompt, /HOA CHAT/);
  assert.match(chemPrompt, /EC-1300L/);

  const cleanedSanitized = chatHandler.sanitizeGroundedReply(
    {
      answer: "Đã kiểm tra.",
      references: [],
      draftTask: {
        ac: "VN-A890",
        workType: "replaced",
        woItem: "Check found seat cover",
        doc: "IAW AMM 25-21-00 REV 48",
        rev: "REV 48",
        reply: "replaced seat cover 14C IAW AMM 25-21-00 REV 48 Check satis"
      }
    },
    {
      detectedAcCode: "VN-A890",
      tasks: [{ TASK: "AMM 25-21-00", AC: "A350" }],
      recentCreatedTasks: [{ rev: "48" }]
    }
  );
  assert.equal(cleanedSanitized.draftTask.woItem, "seat cover");
  assert.equal(cleanedSanitized.draftTask.doc, "AMM 25-21-00");
  assert.equal(cleanedSanitized.draftTask.rev, "48");
});
