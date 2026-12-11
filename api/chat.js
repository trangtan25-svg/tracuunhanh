/**
 * Vercel Serverless Function: /api/chat
 * Trợ lý AI sử dụng Google Gemini Free Tier (ưu tiên gemini-3.5-flash-lite nhanh ~1s)
 * Kết hợp Mini-RAG cục bộ từ dữ liệu Google Sheet và mẫu chuẩn WO / Trả lời.
 */

const DEFAULT_MODEL = "gemini-3.5-flash-lite";
const FALLBACK_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.6-flash",
  "gemini-3.1-flash-lite",
  "gemini-3.5-flash"
];
const TOTAL_DEADLINE_MS = 22000;
const PER_ATTEMPT_MAX_MS = 9000;
const RETRYABLE_STATUSES = new Set([404, 429, 500, 502, 503, 504]);

const SYSTEM_INSTRUCTION = [
  "Bạn là Trợ lý Kỹ thuật Cabin Hàng Không hỗ trợ tra cứu và soạn thảo dữ liệu bảo dưỡng.",
  "NGUYÊN TẮC NGHIÊM NGẶT (SAI 1 MÃ LÀ VI PHẠM AN TOÀN):",
  "1. Đọc kỹ DỮ LIỆU HỆ THỐNG gửi kèm (DATA CONF, DATA TASK SEARCH, SEARCH PN, CREAT TASK).",
  "2. CHỈ được trích dẫn đúng nguyên văn mã TASK, AMM, CMM, DMC, SD, MNT-SOP, P/N, ALT P/N, mã tàu (AC), dòng tàu (TYP AC) và thông số có thật trong DỮ LIỆU HỆ THỐNG. TUYỆT ĐỐI KHÔNG tự suy diễn, bịa hoặc lấy mã từ trí nhớ chung ngoài dữ liệu gửi kèm.",
  "3. Nếu DATA TASK SEARCH hoặc SEARCH PN gửi kèm rỗng hoặc không có hạng mục khớp đúng với tàu bay / hạng ghế (Y vs C) được hỏi, PHẢI nói rõ 'Chưa thấy dữ liệu phù hợp trong hệ thống' thay vì ghép nhầm mã của tàu khác hoặc hạng mục khác.",
  "4. TUYỆT ĐỐI KHÔNG tự bịa số REV và KHÔNG lấy REV của tài liệu này gắn cho tài liệu khác. Chỉ điền draftTask.rev nếu trong CREAT TASK có đúng tài liệu đó kèm REV; nếu không có thì để rev là \"\" và dùng \"REV ___\" trong reply.",
  "5. Khi người dùng yêu cầu viết WO, tạo task hoặc ra câu trả lời (hoặc hỏi tìm task để tạo WO), điền draftTask theo đúng hai mẫu tiếng Anh chuẩn:",
  "   - wo: Check found + <woItem> + <location> + <woCond>",
  "   - reply: <workType> + <replyDetail> + <location> + IAW + <doc> + REV <rev hoặc ___> + Check satis",
  "   - workType thường dùng: replaced, checked, repaired, reset, cleaned, adjusted, lubricated...",
  "6. Trả về ĐÚNG 1 JSON object hợp lệ (không bọc markdown), cấu trúc:",
  "{\"answer\":\"...tiếng Việt ngắn gọn, nêu rõ AC & loại tàu đã đối chiếu...\",\"references\":[{\"kind\":\"TASK|AMM|CMM|P/N|AC\",\"code\":\"...\",\"summary\":\"...\"}],\"draftTask\":{\"ac\":\"\",\"workType\":\"\",\"location\":\"\",\"woItem\":\"\",\"woCond\":\"\",\"wo\":\"\",\"doc\":\"\",\"replyDetail\":\"\",\"rev\":\"\",\"reply\":\"\"}}",
  "Nếu chỉ hỏi tra cứu mà không yêu cầu tạo WO/task thì đặt \"draftTask\": null."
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

  if (context.detectedAcCode || context.detectedType) {
    sections.push(
      "TÀU BAY ĐANG HỎI: AC=" + (context.detectedAcCode || "(chưa rõ)") +
      (context.detectedType ? ", TYPE=" + context.detectedType : "")
    );
  }
  if (Array.isArray(context.matchedAircraft) && context.matchedAircraft.length > 0) {
    sections.push("DATA CONF (cấu hình tàu bay):\n" + JSON.stringify(context.matchedAircraft.slice(0, 4)));
  }
  sections.push(
    "DATA TASK SEARCH (tài liệu & task phù hợp cho tàu đang hỏi):\n" +
    (Array.isArray(context.tasks) && context.tasks.length > 0
      ? JSON.stringify(context.tasks.slice(0, 8))
      : "[] (Không có dòng nào khớp trong DATA TASK SEARCH)")
  );
  sections.push(
    "SEARCH PN (vật tư & P/N phù hợp):\n" +
    (Array.isArray(context.parts) && context.parts.length > 0
      ? JSON.stringify(context.parts.slice(0, 6))
      : "[] (Không có dòng nào khớp trong SEARCH PN)")
  );
  if (Array.isArray(context.recentCreatedTasks) && context.recentCreatedTasks.length > 0) {
    sections.push("CREAT TASK (task đã tạo liên quan):\n" + JSON.stringify(context.recentCreatedTasks.slice(0, 5)));
  }
  if (context.historyHints && Array.isArray(context.historyHints.workTypes) && context.historyHints.workTypes.length > 0) {
    sections.push("WORK TYPES MẪU: " + JSON.stringify(context.historyHints.workTypes));
  }

  if (sections.length === 0) return "";
  return "\n\n--- DỮ LIỆU HỆ THỐNG (CHỈ ĐƯỢC TRÍCH DẪN TỪ ĐÂY) ---\n" + sections.join("\n\n");
}

function buildGeminiRequestBody(message, history, context) {
  const contents = [];
  if (Array.isArray(history)) {
    const recent = history.slice(-4);
    for (let i = 0; i < recent.length; i++) {
      const item = recent[i];
      if (!item || !item.text) continue;
      contents.push({
        role: item.role === "assistant" ? "model" : "user",
        parts: [{ text: String(item.text).slice(0, 500) }]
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
      temperature: 0,
      maxOutputTokens: 1000,
      responseMimeType: "application/json"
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

function normGround(str) {
  return String(str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function sanitizeGroundedReply(parsed, context) {
  const ctx = context && typeof context === "object" ? context : {};
  const corpus = normGround(
    JSON.stringify({
      ac: ctx.detectedAcCode || "",
      type: ctx.detectedType || "",
      conf: ctx.matchedAircraft || [],
      tasks: ctx.tasks || [],
      parts: ctx.parts || [],
      ct: ctx.recentCreatedTasks || []
    })
  );

  function codeInCorpus(codeStr) {
    const c = normGround(codeStr);
    if (!c) return false;
    if (corpus.indexOf(c) !== -1) return true;
    // Thử tách phần mã sau tiền tố như "TASK 25-21-01-01" -> "25-21-01-01"
    const stripped = c.replace(/^(task|amm|cmm|dmc|sd|p\/n|pn|ac|rev)\s*[:#-]?\s*/i, "").trim();
    return Boolean(stripped && stripped.length >= 3 && corpus.indexOf(stripped) !== -1);
  }

  let refs = Array.isArray(parsed.references) ? parsed.references.slice(0, 8) : [];
  if (corpus.length > 2) {
    refs = refs.filter((item) => {
      if (typeof item === "string") return codeInCorpus(item);
      if (item && typeof item === "object" && item.code) return codeInCorpus(item.code);
      return false;
    });
  }

  let draft = parsed.draftTask && typeof parsed.draftTask === "object"
    ? Object.assign({}, parsed.draftTask)
    : null;

  if (draft) {
    if (ctx.detectedAcCode && (!draft.ac || !codeInCorpus(draft.ac))) {
      draft.ac = ctx.detectedAcCode;
    }
    if (draft.doc && !codeInCorpus(draft.doc)) {
      draft.doc = "";
    }
    if (draft.rev && !codeInCorpus("REV " + draft.rev) && !codeInCorpus(draft.rev)) {
      const badRev = String(draft.rev).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      draft.rev = "";
      if (draft.reply) {
        draft.reply = String(draft.reply).replace(new RegExp("\\bREV\\s+" + badRev + "\\b", "gi"), "REV ___");
      }
    }
  }

  return {
    answer: String(parsed.answer || "").trim(),
    references: refs,
    draftTask: draft
  };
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

    const sanitized = sanitizeGroundedReply(parsed, body.context);
    const ctxObj = body.context && typeof body.context === "object" ? body.context : {};

    return res.status(200).json({
      ok: true,
      model: usedModel,
      grounding: {
        detectedAcCode: ctxObj.detectedAcCode || "",
        detectedType: ctxObj.detectedType || "",
        taskCount: Array.isArray(ctxObj.tasks) ? ctxObj.tasks.length : 0,
        partCount: Array.isArray(ctxObj.parts) ? ctxObj.parts.length : 0,
        ctCount: Array.isArray(ctxObj.recentCreatedTasks) ? ctxObj.recentCreatedTasks.length : 0
      },
      reply: sanitized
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
module.exports.sanitizeGroundedReply = sanitizeGroundedReply;
