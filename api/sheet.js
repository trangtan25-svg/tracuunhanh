/**
 * Vercel Serverless Function: /api/sheet
 * - GET: đọc dữ liệu từ Google Apps Script qua biến môi trường APPS_SCRIPT_URL (có cache CDN nhẹ).
 * - POST: gửi yêu cầu tạo Task mới vào tab "creat task" (không cache, truyền tiếp JSON an toàn).
 */

const ALLOWED_ACTIONS = new Set(["all", "search", "meta", "tabs", "health"]);

function buildTargetUrl(baseUrl, query) {
  const url = new URL(baseUrl);
  const rawAction = String((query && query.action) || "all").trim().toLowerCase();
  const action = ALLOWED_ACTIONS.has(rawAction) ? rawAction : "all";
  url.searchParams.set("action", action);

  if (query && query.tab) url.searchParams.set("tab", String(query.tab));
  if (query && query.gid) url.searchParams.set("gid", String(query.gid));
  if (query && query.q) url.searchParams.set("q", String(query.q));
  if (query && query.col) url.searchParams.set("col", String(query.col));
  if (query && query.page) url.searchParams.set("page", String(query.page));
  if (query && query.pageSize) url.searchParams.set("pageSize", String(query.pageSize));
  if (query && (query.refresh === "1" || query.refresh === "true")) {
    url.searchParams.set("refresh", "1");
  }

  return url.toString();
}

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

async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ ok: false, error: "Method Not Allowed" });
  }

  const appsScriptUrl = String(process.env.APPS_SCRIPT_URL || "").trim();
  if (!appsScriptUrl) {
    res.setHeader("Cache-Control", "no-store");
    return res.status(503).json({
      ok: false,
      unconfigured: true,
      error: "Chưa cấu hình biến môi trường APPS_SCRIPT_URL trên Vercel."
    });
  }

  if (req.method === "POST") {
    res.setHeader("Cache-Control", "no-store");
    let body;
    try {
      body = parseRequestBody(req);
    } catch (_err) {
      return res.status(400).json({ ok: false, error: "Dữ liệu JSON gửi lên không hợp lệ." });
    }

    try {
      const upstream = await fetch(appsScriptUrl, {
        method: "POST",
        redirect: "follow",
        headers: {
          "Content-Type": "text/plain;charset=utf-8",
          Accept: "application/json"
        },
        body: JSON.stringify(body)
      });

      if (!upstream.ok) {
        return res.status(502).json({
          ok: false,
          error: "Google Apps Script phản hồi mã lỗi HTTP " + upstream.status
        });
      }

      const text = await upstream.text();
      let payload;
      try {
        payload = JSON.parse(text);
      } catch (_parseErr) {
        return res.status(502).json({
          ok: false,
          error:
            "Apps Script chưa hỗ trợ POST (doPost). Hãy dán Code.gs mới nhất và triển khai Phiên bản mới trên Apps Script."
        });
      }

      return res.status(payload && payload.ok === false ? 400 : 200).json(payload);
    } catch (_err) {
      return res.status(502).json({
        ok: false,
        error: "Không thể gửi dữ liệu tạo task tới Google Apps Script."
      });
    }
  }

  // GET handler
  let targetUrl;
  try {
    targetUrl = buildTargetUrl(appsScriptUrl, req.query || {});
  } catch (_err) {
    res.setHeader("Cache-Control", "no-store");
    return res.status(500).json({
      ok: false,
      error: "Biến môi trường APPS_SCRIPT_URL không đúng định dạng URL hợp lệ."
    });
  }

  try {
    const upstream = await fetch(targetUrl, {
      method: "GET",
      redirect: "follow",
      headers: { Accept: "application/json" }
    });

    if (!upstream.ok) {
      res.setHeader("Cache-Control", "no-store");
      return res.status(502).json({
        ok: false,
        error: "Google Apps Script phản hồi mã lỗi HTTP " + upstream.status
      });
    }

    const text = await upstream.text();
    let payload;
    try {
      payload = JSON.parse(text);
    } catch (_parseErr) {
      res.setHeader("Cache-Control", "no-store");
      return res.status(502).json({
        ok: false,
        error: "Phản hồi từ Google Apps Script không phải JSON. Hãy kiểm tra quyền truy cập Web App ('Anyone')."
      });
    }

    const isRefresh = req.query && (req.query.refresh === "1" || req.query.refresh === "true");
    res.setHeader(
      "Cache-Control",
      isRefresh ? "no-store" : "public, s-maxage=30, stale-while-revalidate=60"
    );
    return res.status(200).json(payload);
  } catch (_fetchErr) {
    res.setHeader("Cache-Control", "no-store");
    return res.status(502).json({
      ok: false,
      error: "Không thể kết nối tới Google Apps Script từ máy chủ Vercel."
    });
  }
}

module.exports = handler;
module.exports.buildTargetUrl = buildTargetUrl;
