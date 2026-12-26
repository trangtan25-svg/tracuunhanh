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
  "Bạn là Trợ lý Kỹ thuật Cabin Hàng Không hỗ trợ tra cứu tiếng Việt tự nhiên và soạn thảo dữ liệu bảo dưỡng.",
  "NGUYÊN TẮC NGHIÊM NGẶT:",
  "1. ĐỌC HẾT TẤT CẢ CÁC DÒNG TỪ ĐẦU ĐẾN CUỐI trong toàn bộ bảng DATA TASK SEARCH và SEARCH PN (mục cần tìm có thể nằm ở cuối bảng, TUYỆT ĐỐI KHÔNG dừng lại hay kết luận 'không thấy' sau vài dòng đầu!).",
  "2. Người dùng hỏi bằng tiếng Việt tự nhiên (vd: 'bình chữa cháy', 'nút gọi tiếp viên', 'tấm che nắng cửa sổ', 'màn hình FAP', 'nôi em bé', 'mặt nạ oxy', 'bộ sơ cứu', 'tủ bếp', 'tay vịn', 'rèm', 'thảm', 'ghế Y'...). Hãy TỰ DỊCH & ĐỐI CHIẾU NGỮ NGHĨA sang các dòng tiếng Anh hoặc viết tắt hàng không (RPL, ASY, CHK, ADJ, FAP, PSU, OHSC, FAK, EMK, HALON, EXTINGUISHER, WINDOW SHADE, BASSINET, SEAT...) trong bảng.",
  "3. CHỈ trích dẫn mã TASK, AMM, CMM, DMC, SD, MNT-SOP, P/N, ALT P/N, AC, TYP AC có thật nguyên văn trong DỮ LIỆU HỆ THỐNG gửi kèm. TUYỆT ĐỐI KHÔNG tự bịa mã hoặc trộn mã của dòng tàu bay khác.",
  "4. Chỉ sau khi đã rà toàn bộ các dòng từ đầu đến cuối bảng mà thực sự KHÔNG có hạng mục nào liên quan, mới nói rõ 'Chưa thấy trong dữ liệu của tàu bay này'.",
  "5. TUYỆT ĐỐI KHÔNG tự bịa số REV và KHÔNG lấy REV của tài liệu này gắn cho tài liệu khác. Chỉ điền draftTask.rev nếu trong CREAT TASK có đúng tài liệu đó kèm REV; nếu không có thì để rev là \"\" và dùng \"REV ___\" trong reply.",
  "6. PHÂN BIỆT 2 LOẠI CÂU HỎI:",
  "   - Nếu câu hỏi NGẮN / CHUNG CHUNG chỉ tra danh mục (vd: 'task ghế A350', 'P/N rèm B787', 'tài liệu đèn A321', chưa nêu lỗi hay vị trí cụ thể): KHÔNG được báo lỗi hay từ chối. Hãy phân nhóm & liệt kê rõ các task/tài liệu nổi bật tìm thấy (gồm cả dòng tiếng Việt và tiếng Anh), đưa nhiều mã vào references (tối đa 12), đặt \"draftTask\": null, và cuối câu trả lời gợi ý người dùng cho biết thêm hạng mục/lỗi/vị trí cụ thể nếu muốn soạn WO.",
  "   - Nếu câu hỏi CÓ TÌNH HUỐNG LỖI / YÊU CẦU SOẠN WO / TRẢ LỜI: điền draftTask theo ĐÚNG hai mẫu tiếng Anh kỹ thuật chuẩn:",
  "     + wo: Check found <woItem> <location> <woCond>  (KHÔNG tự bịa mã 'WO-...')",
  "     + reply: <workType> <replyDetail> <location> IAW <doc> REV <rev hoặc ___> Check satis",
  "     + LƯU Ý CÁC TRƯỜNG CON CỦA draftTask ĐỂ KHÔNG BỊ LỖI KHI ĐIỀN SANG FORM:",
  "       * workType: CHỈ 1 động từ quá khứ tiếng Anh (replaced, checked, repaired, reset, cleaned, adjusted, lubricated).",
  "       * woItem & replyDetail: CHỈ ghi tên hạng mục tiếng Anh ngắn (vd: 'seat cover', 'fak'), KHÔNG lặp chữ 'Check found' hay 'replaced'.",
  "       * woCond: CHỈ ghi tình trạng tiếng Anh ngắn (vd: 'torn', 'missing', 'damaged', 'opened', 'inop').",
  "       * doc: CHỈ ghi mã tài liệu chuẩn có thật trong bảng (vd: 'AMM 25-21-00', 'CMM 25-20-99'), KHÔNG kèm 'IAW' và KHÔNG kèm 'REV ...'.",
  "       * rev: CHỈ ghi số/ký hiệu REV nếu thấy trong CREAT TASK (vd: '48'), KHÔNG kèm chữ 'REV', nếu chưa rõ thì để \"\".",
  "7. ĐỊNH DẠNG BẮT BUỘC CHO TRƯỜNG \"answer\" (RẤT QUAN TRỌNG ĐỂ DỄ ĐỌC TRÊN ĐIỆN THOẠI):",
  "   - TUYỆT ĐỐI KHÔNG viết dồn tất cả thành một đoạn văn bản dài liền tù tì.",
  "   - Phải dùng ký tự xuống dòng \\n trong chuỗi JSON để tách rõ từng phần:",
  "     + Dòng mở đầu: 1 câu kết luận ngắn (ghi rõ AC / dòng tàu bay nếu có).",
  "     + Ngăn cách bằng \\n\\n, chia theo từng nhóm tiêu đề ngắn (vd: **Nhóm Đệm / Bọc ghế:**), mỗi mục nằm trên 1 DÒNG RIÊNG bắt đầu bằng '- ' theo mẫu: - **MÃ_TASK_HOẶC_PN** — Mô tả ngắn gọn.",
  "     + Dòng cuối (nếu có gợi ý hoặc nhắc kiểm tra REV): ngăn cách bằng \\n\\n để tách riêng khỏi danh sách.",
  "8. Trả về ĐÚNG 1 JSON object hợp lệ (không bọc markdown):",
  "{\"answer\":\"Câu mở đầu ngắn.\\n\\n**Nhóm hạng mục:**\\n- **AMM 25-XX-XX** — Mô tả ngắn\\n- **CMM 25-XX-XX** — Mô tả ngắn\\n\\nGợi ý tiếp theo...\",\"references\":[{\"kind\":\"TASK|AMM|CMM|P/N|AC\",\"code\":\"...\",\"summary\":\"...\"}],\"draftTask\":{\"ac\":\"\",\"workType\":\"\",\"location\":\"\",\"woItem\":\"\",\"woCond\":\"\",\"wo\":\"\",\"doc\":\"\",\"replyDetail\":\"\",\"rev\":\"\",\"reply\":\"\"}}"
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

function formatCompactTable(rows, maxRows, maxChars) {
  if (!Array.isArray(rows) || rows.length === 0) return "[]";
  const slice = rows.slice(0, maxRows);
  const cols = [];
  const seen = new Set();
  for (let i = 0; i < slice.length; i++) {
    const r = slice[i];
    if (!r || typeof r !== "object") continue;
    const keys = Object.keys(r);
    for (let k = 0; k < keys.length; k++) {
      if (!seen.has(keys[k])) {
        seen.add(keys[k]);
        cols.push(keys[k]);
      }
    }
  }
  if (cols.length === 0) return "[]";
  const lines = [cols.join(" | ")];
  let totalLen = lines[0].length;
  for (let i = 0; i < slice.length; i++) {
    const r = slice[i] || {};
    const line = cols.map((c) => String(r[c] == null ? "" : r[c]).replace(/[\r\n|]+/g, " ").trim()).join(" | ");
    if (totalLen + line.length + 1 > maxChars) break;
    lines.push(line);
    totalLen += line.length + 1;
  }
  return lines.join("\n");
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
    sections.push("DATA CONF (cấu hình tàu bay):\n" + formatCompactTable(context.matchedAircraft, 4, 2000));
  }
  sections.push(
    "DATA TASK SEARCH (toàn bộ task/tài liệu phù hợp để AI tự đối chiếu ngữ nghĩa Việt-Anh):\n" +
    (Array.isArray(context.tasks) && context.tasks.length > 0
      ? formatCompactTable(context.tasks, 160, 22000)
      : "[] (Không có dòng nào khớp trong DATA TASK SEARCH)")
  );
  sections.push(
    "SEARCH PN (vật tư & P/N phù hợp):\n" +
    (Array.isArray(context.parts) && context.parts.length > 0
      ? formatCompactTable(context.parts, 80, 12000)
      : "[] (Không có dòng nào khớp trong SEARCH PN)")
  );
  if (Array.isArray(context.chemicals) && context.chemicals.length > 0) {
    sections.push("HOA CHAT (hóa chất liên quan):\n" + formatCompactTable(context.chemicals, 40, 6000));
  }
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
      maxOutputTokens: 1400,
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
      chemicals: ctx.chemicals || [],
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

  function cleanDocCandidate(rawDoc) {
    let s = String(rawDoc || "").trim();
    if (!s) return { doc: "", rev: "" };
    let revOut = "";
    const revMatch = s.match(/\bREV(?:ISION)?\s*[:#-]?\s*([A-Z0-9._-]+)\b/i);
    if (revMatch) {
      revOut = revMatch[1].trim();
      s = s.replace(revMatch[0], "").trim();
    }
    s = s.replace(/^\s*IAW\s+/i, "").replace(/[\s,;|/]+$/, "").trim();
    return { doc: s, rev: revOut };
  }

  let refs = Array.isArray(parsed.references) ? parsed.references.slice(0, 12) : [];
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

    // Làm sạch các tiền tố bị AI lặp trong trường con
    if (draft.woItem) draft.woItem = String(draft.woItem).replace(/^\s*check\s+found\s+/i, "").trim();
    if (draft.workType) draft.workType = String(draft.workType).trim().split(/\s+/)[0].toLowerCase();
    if (draft.replyDetail) draft.replyDetail = String(draft.replyDetail).replace(/\s+check\s+satis\s*$/i, "").trim();

    if (draft.doc) {
      const cleanedDoc = cleanDocCandidate(draft.doc);
      draft.doc = cleanedDoc.doc;
      if (!draft.rev && cleanedDoc.rev) draft.rev = cleanedDoc.rev;
    }

    if (draft.doc && !codeInCorpus(draft.doc)) {
      // Thử cứu mã tài liệu hợp lệ bên trong chính draft.doc (vd khi dính chữ thừa), nếu không có thì xóa để tránh bịa mã
      const docToken = String(draft.doc).match(/\b(?:AMM|CMM|DMC|MNT-SOP|TASK|SD|SRM|IPC)\s*[A-Z0-9./-]{3,}/i);
      draft.doc = (docToken && codeInCorpus(docToken[0])) ? docToken[0].trim() : "";
    }

    if (draft.rev) {
      draft.rev = String(draft.rev).replace(/^\s*REV(?:ISION)?\s*[:#-]?\s*/i, "").trim();
      if (draft.rev === "___" || /^_+$/.test(draft.rev)) draft.rev = "";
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
        chemCount: Array.isArray(ctxObj.chemicals) ? ctxObj.chemicals.length : 0,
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
