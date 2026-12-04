/**
 * Vercel Serverless Function: /api/chat
 * Trợ lý AI sử dụng Google Gemini Free Tier (mặc định gemini-3.1-flash-lite)
 * Kết hợp Mini-RAG cục bộ từ dữ liệu Google Sheet và mẫu chuẩn WO / Trả lời.
 */

const DEFAULT_MODEL = "gemini-3.1-flash-lite";
const FALLBACK_MODELS = [
  "gemini-3.1-flash-lite",
  "gemini-3.5-flash-lite",
  "gemini-3.6-flash",
  "gemini-3.5-flash"
];
const TOTAL_DEADLINE_MS = 8800;
const PER_ATTEMPT_MAX_MS = 6200;
const RETRYABLE_STATUSES = new Set([404, 429, 500, 502, 503, 504]);

const RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    answer: {
      type: "string",
      description: "Câu trả lời ngắn gọn, rõ ràng bằng tiếng Việt."
    },
    references: {
      type: "array",
      description: "Danh sách mã TASK, CMM, AMM, DMC, P/N hoặc AC trích xuất đúng từ dữ liệu được cung cấp.",
      items: {
        type: "object",
        properties: {
          kind: { type: "string" },
          code: { type: "string" },
          summary: { type: "string" }
        },
        required: ["kind", "code", "summary"]
      }
    },
    draftTask: {
      type: "object",
      description: "Bản nháp để điền vào Phần 2 (Tạo Task) nếu người dùng yêu cầu viết WO, câu trả lời hoặc tạo task.",
      properties: {
        ac: { type: "string" },
        workType: { type: "string" },
        location: { type: "string" },
        woItem: { type: "string" },
        woCond: { type: "string" },
        wo: { type: "string" },
        doc: { type: "string" },
        replyDetail: { type: "string" },
        rev: { type: "string" },
        reply: { type: "string" }
      }
    }
  },
  required: ["answer"]
};

const SYSTEM_INSTRUCTION = [
  "Bạn là Trợ lý Kỹ thuật Cabin Hàng Không hỗ trợ tra cứu và soạn thảo dữ liệu bảo dưỡng.",
  "NGUYÊN TẮC BẮT BUỘC:",
  "1. Chỉ trích dẫn mã TASK, AMM, CMM, DMC, SD, MNT-SOP, P/N, ALT P/N, mã tàu (AC), dòng tàu (TYP AC) và thông số cấu hình có thật trong phần DỮ LIỆU HỆ THỐNG gửi kèm.",
  "2. TUYỆT ĐỐI KHÔNG tự bịa mã tài liệu, số P/N hoặc số REV. Nếu dữ liệu không có số REV, để rev là \"\" và dùng \"REV ___\" trong câu trả lời nháp.",
  "3. Nếu câu hỏi không tìm thấy trong dữ liệu gửi kèm, nói rõ chưa thấy trong dữ liệu đang tải và gợi ý từ khóa/tàu bay cần kiểm tra lại.",
  "4. Khi người dùng yêu cầu viết WO, tạo task hoặc ra câu trả lời, điền đầy đủ đối tượng draftTask theo đúng hai mẫu tiếng Anh kỹ thuật chuẩn:",
  "   - Mẫu Nội dụng WO (wo): Check found + <woItem> + <location> + <woCond>",
  "   - Mẫu Nội dung trả lời (reply): <workType> + <replyDetail> + <location> + IAW + <doc> + REV <rev hoặc ___> + Check satis",
  "   - workType thường dùng: replaced, checked, repaired, reset, cleaned, adjusted, lubricated...",
  "5. Trả lời bằng tiếng Việt ngắn gọn, đi thẳng vào trọng tâm; giữ nguyên thuật ngữ kỹ thuật tiếng Anh ở phần WO, Reply, mã TASK, P/N."
].join("\n");

function parseRequestBody(req) {
  if (req.body && typeof req.body === "object" && !Buffer.isBuffer(req.body)) {
    return req.body;
  }
  if (typeof req.body === "string" && req.body.trim()) {
    return JSON.parse(req.body);
  }
  if (Buffer.isBuffer(req.body) && req.body.length > 0) {
    return JSON.parse(req.body.toString("utf8"));
  }
  return {};
}

function buildContextPrompt(context) {
  if (!context || typeof context !== "object") return "";
  const sections = [];

  if (Array.isArray(context.matchedAircraft) && context.matchedAircraft.length > 0) {
    sections.push("DATA CONF (cấu hình tàu bay):\n" + JSON.stringify(context.matchedAircraft.slice(0, 5)));
  }
  if (Array.isArray(context.tasks) && context.tasks.length > 0) {
    sections.push("DATA TASK SEARCH (tài liệu & task phù hợp):\n" + JSON.stringify(context.tasks.slice(0, 10)));
  }
  if (Array.isArray(context.parts) && context.parts.length > 0) {
    sections.push("SEARCH PN (vật tư & P/N phù hợp):\n" + JSON.stringify(context.parts.slice(0, 8)));
  }
  if (Array.isArray(context.recentCreatedTasks) && context.recentCreatedTasks.length > 0) {
    sections.push("CREAT TASK (task đã tạo tham khảo/kiểm tra trùng):\n" + JSON.stringify(context.recentCreatedTasks.slice(0, 5)));
  }

  if (sections.length === 0) return "";
  return "\n\n--- DỮ LIỆU HỆ THỐNG (CHỈ ĐƯỢC TRÍCH DẪN TỪ ĐÂY) ---\n" + sections.join("\n\n");
}

function buildGeminiRequestBody(message, history, context) {
  const contents = [];
  if (Array.isArray(history)) {
    const recent = history.slice(-6);
    for (let i = 0; i < recent.length; i++) {
      const item = recent[i];
      if (!item || !item.text) continue;
      contents.push({
        role: item.role === "assistant" ? "model" : "user",
        parts: [{ text: String(item.text).slice(0, 1200) }]
      });
    }
  }

  const contextBlock = buildContextPrompt(context);
  contents.push({
    role: "user",
    parts: [{ text: String(message || "").trim().slice(0, 1500) + contextBlock }]
  });

  return {
    systemInstruction: {
      parts: [{ text: SYSTEM_INSTRUCTION }]
    },
    contents: contents,
    generationConfig: {
      temperature: 0.2,
      maxOutputTokens: 1200,
      responseMimeType: "application/json",
      responseSchema: RESPONSE_SCHEMA
    }
  };
}

function extractJsonResponse(geminiPayload) {
  const candidates = geminiPayload && Array.isArray(geminiPayload.candidates) ? geminiPayload.candidates : [];
  const first = candidates[0];
  const parts = first && first.content && Array.isArray(first.content.parts) ? first.content.parts : [];
  const rawText = parts.map((p) => (p && p.text) || "").join("").trim();
  if (!rawText) return null;

  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch (_err) {
    return { answer: rawText, references: [] };
  }
}

function getModelCandidates() {
  const configured = String(process.env.GEMINI_MODEL || DEFAULT_MODEL).trim() || DEFAULT_MODEL;
  const list = [configured];
  for (let i = 0; i < FALLBACK_MODELS.length; i++) {
    if (!list.includes(FALLBACK_MODELS[i])) {
      list.push(FALLBACK_MODELS[i]);
    }
  }
  return list;
}

async function callGeminiModel(model, apiKey, body, timeoutMs) {
  const url =
    "https://generativelanguage.googleapis.com/v1beta/models/" +
    encodeURIComponent(model) +
    ":generateContent";
  const effectiveTimeout = Math.max(1500, Number(timeoutMs) || PER_ATTEMPT_MAX_MS);
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), effectiveTimeout) : null;

  try {
    const fetchOpts = {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey
      },
      body: JSON.stringify(body)
    };
    if (controller) fetchOpts.signal = controller.signal;
    const res = await fetch(url, fetchOpts);
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch (_e) { }
    return { ok: res.ok, status: res.status, json: json, text: text };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ ok: false, error: "Method Not Allowed" });
  }

  const apiKey = String(process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) {
    return res.status(503).json({
      ok: false,
      unconfigured: true,
      error: "Chưa cấu hình biến môi trường GEMINI_API_KEY trên Vercel."
    });
  }

  let body;
  try {
    body = parseRequestBody(req);
  } catch (_parseErr) {
    return res.status(400).json({ ok: false, error: "Dữ liệu JSON gửi lên không hợp lệ." });
  }

  const message = String((body && body.message) || "").trim();
  if (!message) {
    return res.status(400).json({ ok: false, error: "Vui lòng nhập nội dung câu hỏi cho trợ lý AI." });
  }

  const requestBody = buildGeminiRequestBody(message, body.history, body.context);
  const models = getModelCandidates();
  const startedAt = Date.now();

  try {
    let lastResult = null;
    let lastNetworkError = null;
    let usedModel = models[0];

    for (let i = 0; i < models.length; i++) {
      const elapsed = Date.now() - startedAt;
      const remaining = TOTAL_DEADLINE_MS - elapsed;
      if (remaining < 1500) break;

      usedModel = models[i];
      lastNetworkError = null;
      const attemptTimeout = i < models.length - 1 ? Math.min(PER_ATTEMPT_MAX_MS, remaining) : remaining;
      try {
        lastResult = await callGeminiModel(usedModel, apiKey, requestBody, attemptTimeout);
        if (lastResult.ok) break;
        // Chuyển sang model dự phòng nếu model hiện tại không khả dụng (404), quá tải (503) hoặc chạm rate limit (429)
        if (!RETRYABLE_STATUSES.has(lastResult.status)) break;
      } catch (attemptErr) {
        lastNetworkError = attemptErr;
        // Nếu timeout hoặc lỗi mạng tạm thời và vẫn còn thời gian trong budget, thử model kế tiếp
        if (Date.now() - startedAt >= TOTAL_DEADLINE_MS - 1500) break;
      }
    }

    if (lastNetworkError && (!lastResult || !lastResult.ok)) {
      throw lastNetworkError;
    }

    if (!lastResult || !lastResult.ok) {
      const status = (lastResult && lastResult.status) || 502;
      const upstreamMsg =
        (lastResult && lastResult.json && lastResult.json.error && lastResult.json.error.message) || "";

      if (status === 429) {
        return res.status(429).json({
          ok: false,
          rateLimited: true,
          error: "Gemini Free Tier đang chạm giới hạn lượt/phút hoặc ngày. Hãy đợi khoảng 30–60 giây rồi thử lại."
        });
      }
      if (status === 503) {
        return res.status(503).json({
          ok: false,
          transientOverload: true,
          error: "Các model Gemini Free Tier đang quá tải tạm thời (503). Vui lòng đợi vài giây rồi gửi lại."
        });
      }
      if (status === 400 || status === 401 || status === 403) {
        return res.status(status).json({
          ok: false,
          error: upstreamMsg
            ? "Lỗi cấu hình/API key Gemini (" + status + "): " + upstreamMsg
            : "GEMINI_API_KEY không hợp lệ hoặc bị hạn chế quyền truy cập."
        });
      }
      return res.status(502).json({
        ok: false,
        error: upstreamMsg ? "Lỗi từ Gemini API: " + upstreamMsg : "Không nhận được phản hồi hợp lệ từ Gemini API."
      });
    }

    const parsed = extractJsonResponse(lastResult.json);
    if (!parsed || !parsed.answer) {
      return res.status(502).json({
        ok: false,
        error: "Gemini không trả về nội dung câu trả lời."
      });
    }

    return res.status(200).json({
      ok: true,
      model: usedModel,
      reply: {
        answer: String(parsed.answer || "").trim(),
        references: Array.isArray(parsed.references) ? parsed.references.slice(0, 8) : [],
        draftTask: parsed.draftTask && typeof parsed.draftTask === "object" ? parsed.draftTask : null
      }
    });
  } catch (err) {
    if (err && err.name === "AbortError") {
      return res.status(504).json({
        ok: false,
        error: "Gemini phản hồi quá 9 giây. Hãy rút gọn câu hỏi và thử lại."
      });
    }
    return res.status(502).json({
      ok: false,
      error: "Lỗi kết nối từ Vercel tới Gemini API."
    });
  }
}

module.exports = handler;
module.exports.buildGeminiRequestBody = buildGeminiRequestBody;
module.exports.extractJsonResponse = extractJsonResponse;
module.exports.buildContextPrompt = buildContextPrompt;
