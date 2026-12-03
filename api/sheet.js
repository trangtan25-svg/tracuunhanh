/**
 * Vercel Serverless Function: /api/sheet
 * Đọc biến môi trường APPS_SCRIPT_URL trên Vercel để kết nối Google Apps Script an toàn:
 * - Không lộ URL Apps Script ra trình duyệt hoặc GitHub.
 * - Tránh lỗi CORS khi trình duyệt gọi trực tiếp script.google.com.
 * - Cache CDN nhẹ (s-maxage=30s) phục vụ mượt mà 8-10+ người dùng đồng thời.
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

async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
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
