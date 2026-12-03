/**
 * SheetSearch Portal — Google Apps Script Web App Backend
 * Read-only search API optimized for 8-10+ concurrent users via CacheService + LockService.
 *
 * HƯỚNG DẪN NHANH:
 * 1. Mở Google Sheet của bạn -> Tiện ích mở rộng -> Apps Script.
 * 2. Dán toàn bộ file này vào Code.gs (nếu gắn trực tiếp vào Sheet thì giữ SPREADSHEET_ID = "").
 * 3. (Tùy chọn) Tạo file HTML tên "Index" trong Apps Script và dán nội dung web nếu muốn host trực tiếp trên Google.
 * 4. Nhấn Triển khai (Deploy) -> Triển khai mới -> Loại: Ứng dụng web (Web app):
 *    - Thực thi dưới dạng: Tôi (Me)
 *    - Ai có quyền truy cập: Bất kỳ ai (Anyone) hoặc Bất kỳ ai trong tổ chức (nếu dùng Google Workspace).
 * 5. Sao chép URL Web App (/exec) dán vào web/config.js hoặc ngay trong giao diện Cài đặt của website.
 */

const CONFIG = {
  // Để trống ("") nếu script được tạo từ Tiện ích mở rộng -> Apps Script bên trong chính Google Sheet.
  // Hoặc điền ID Google Sheet (đoạn giữa /d/ và /edit trong URL) nếu chạy script độc lập.
  SPREADSHEET_ID: "",
  // Để trống ("") để tự động lấy tab đầu tiên, hoặc ghi đúng tên tab (vd: "DanhMuc").
  SHEET_NAME: "",
  // Thời gian lưu cache (giây) để phục vụ 8-10 người dùng đồng thời mà không chạm giới hạn Google Sheets.
  CACHE_TTL_SECONDS: 60,
  // Thời gian tối thiểu giữa 2 lần bấm "Làm mới dữ liệu" (?refresh=1).
  REFRESH_COOLDOWN_SECONDS: 10,
  // Kích thước mỗi mảnh cache (ký tự), an toàn dưới mức giới hạn 100KB/key của CacheService.
  CACHE_CHUNK_SIZE: 85000,
  // Số dòng tối đa mỗi trang khi dùng mode=search.
  MAX_PAGE_SIZE: 200
};

const CACHE_KEYS = {
  META: "sheetsearch_meta_v1",
  CHUNK_PREFIX: "sheetsearch_chunk_v1_",
  LAST_REFRESH: "sheetsearch_last_refresh_v1"
};

/**
 * Entry point cho HTTP GET requests.
 * - Nếu gọi kèm ?action=all|search|meta|health -> trả JSON (hoặc JSONP nếu có ?callback=).
 * - Nếu mở trực tiếp URL Web App không có ?action -> trả giao diện Index.html (nếu có trong dự án Apps Script).
 */
function doGet(e) {
  const params = (e && e.parameter) ? e.parameter : {};
  const action = String(params.action || "").trim().toLowerCase();

  if (!action) {
    try {
      return HtmlService.createHtmlOutputFromFile("Index")
        .setTitle("Tra Cứu Dữ Liệu Google Sheet")
        .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
        .addMetaTag("viewport", "width=device-width, initial-scale=1.0, viewport-fit=cover");
    } catch (_noHtmlFile) {
      return buildJsonResponse({
        ok: true,
        message: "SheetSearch API đang hoạt động. Truyền ?action=all để lấy dữ liệu.",
        endpoints: ["?action=all", "?action=search&q=...", "?action=meta", "?action=health"]
      }, params.callback);
    }
  }

  try {
    if (action === "health") {
      const metaRaw = CacheService.getScriptCache().get(CACHE_KEYS.META);
      return buildJsonResponse({
        ok: true,
        status: "healthy",
        cached: Boolean(metaRaw),
        timestamp: new Date().toISOString()
      }, params.callback);
    }

    const forceRefresh = params.refresh === "1" || params.refresh === "true";
    const dataset = getDatasetWithCache_(forceRefresh);

    if (action === "meta") {
      return buildJsonResponse({
        ok: true,
        mode: "meta",
        sheetTitle: dataset.sheetTitle,
        tabName: dataset.tabName,
        headers: dataset.headers,
        totalRows: dataset.totalRows,
        cached: dataset.cached,
        updatedAt: dataset.updatedAt
      }, params.callback);
    }

    if (action === "search") {
      const q = String(params.q || "").trim();
      const col = String(params.col || "all").trim();
      const page = Math.max(1, parseInt(params.page || "1", 10) || 1);
      const pageSize = Math.min(
        CONFIG.MAX_PAGE_SIZE,
        Math.max(1, parseInt(params.pageSize || "50", 10) || 50)
      );

      const matched = filterRows_(dataset.rows, dataset.headers, q, col);
      const startIndex = (page - 1) * pageSize;
      const pagedRows = matched.slice(startIndex, startIndex + pageSize);

      return buildJsonResponse({
        ok: true,
        mode: "search",
        sheetTitle: dataset.sheetTitle,
        tabName: dataset.tabName,
        headers: dataset.headers,
        query: q,
        column: col,
        page: page,
        pageSize: pageSize,
        totalRows: matched.length,
        totalDatasetRows: dataset.totalRows,
        cached: dataset.cached,
        updatedAt: dataset.updatedAt,
        rows: pagedRows
      }, params.callback);
    }

    // Default: action === "all"
    return buildJsonResponse({
      ok: true,
      mode: "all",
      sheetTitle: dataset.sheetTitle,
      tabName: dataset.tabName,
      headers: dataset.headers,
      totalRows: dataset.totalRows,
      cached: dataset.cached,
      updatedAt: dataset.updatedAt,
      rows: dataset.rows
    }, params.callback);
  } catch (err) {
    return buildJsonResponse({
      ok: false,
      error: err && err.message ? String(err.message) : "Lỗi không xác định khi đọc Google Sheet."
    }, params.callback);
  }
}

/**
 * Cho phép Index.html (nếu host trực tiếp trong Apps Script) gọi qua google.script.run.
 */
function getSheetDataForClient(forceRefresh) {
  return getDatasetWithCache_(Boolean(forceRefresh));
}

/**
 * Đọc dữ liệu với CacheService (chia mảnh an toàn) + LockService chống cache stampede.
 */
function getDatasetWithCache_(forceRefresh) {
  const cache = CacheService.getScriptCache();

  if (!forceRefresh) {
    const cachedHit = readChunkedCache_(cache);
    if (cachedHit) {
      cachedHit.cached = true;
      return cachedHit;
    }
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);

  try {
    // Double-check sau khi lấy lock: nếu người dùng khác vừa nạp xong thì dùng luôn
    if (!forceRefresh) {
      const hitAfterLock = readChunkedCache_(cache);
      if (hitAfterLock) {
        hitAfterLock.cached = true;
        return hitAfterLock;
      }
    } else {
      // Bảo vệ Sheet nếu nhiều người cùng bấm Làm mới liên tục
      const lastRefreshMs = Number(cache.get(CACHE_KEYS.LAST_REFRESH) || "0");
      if (lastRefreshMs && (Date.now() - lastRefreshMs) < CONFIG.REFRESH_COOLDOWN_SECONDS * 1000) {
        const recentHit = readChunkedCache_(cache);
        if (recentHit) {
          recentHit.cached = true;
          return recentHit;
        }
      }
    }

    const freshDataset = readSpreadsheetFresh_();
    writeChunkedCache_(cache, freshDataset);
    cache.put(CACHE_KEYS.LAST_REFRESH, String(Date.now()), CONFIG.REFRESH_COOLDOWN_SECONDS);
    freshDataset.cached = false;
    return freshDataset;
  } finally {
    lock.releaseLock();
  }
}

/**
 * Đọc trực tiếp dữ liệu từ Google Sheet (Row 1 = tên cột).
 */
function readSpreadsheetFresh_() {
  const ss = CONFIG.SPREADSHEET_ID
    ? SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID)
    : SpreadsheetApp.getActiveSpreadsheet();

  if (!ss) {
    throw new Error("Không tìm thấy Google Sheet. Hãy gắn script vào Sheet hoặc điền SPREADSHEET_ID.");
  }

  const sheet = CONFIG.SHEET_NAME
    ? ss.getSheetByName(CONFIG.SHEET_NAME)
    : ss.getSheets()[0];

  if (!sheet) {
    throw new Error("Không tìm thấy tab '" + CONFIG.SHEET_NAME + "' trong Google Sheet.");
  }

  const values = sheet.getDataRange().getDisplayValues();
  if (!values || values.length === 0) {
    return {
      sheetTitle: ss.getName(),
      tabName: sheet.getName(),
      headers: [],
      totalRows: 0,
      updatedAt: new Date().toISOString(),
      rows: []
    };
  }

  const rawHeaders = values[0];
  const headers = [];
  const colIndices = [];
  const usedNames = {};

  for (var c = 0; c < rawHeaders.length; c++) {
    var header = String(rawHeaders[c] || "").trim();
    if (!header) continue;
    if (usedNames[header]) {
      usedNames[header] += 1;
      header = header + " (" + usedNames[header] + ")";
    } else {
      usedNames[header] = 1;
    }
    headers.push(header);
    colIndices.push(c);
  }

  const rows = [];
  for (var r = 1; r < values.length; r++) {
    var rowArray = values[r];
    var hasAnyValue = false;
    var rowObj = { _row: r + 1 };

    for (var i = 0; i < headers.length; i++) {
      var cellVal = String(rowArray[colIndices[i]] || "").trim();
      if (cellVal !== "") hasAnyValue = true;
      rowObj[headers[i]] = cellVal;
    }

    if (hasAnyValue) {
      rows.push(rowObj);
    }
  }

  return {
    sheetTitle: ss.getName(),
    tabName: sheet.getName(),
    headers: headers,
    totalRows: rows.length,
    updatedAt: new Date().toISOString(),
    rows: rows
  };
}

function readChunkedCache_(cache) {
  const metaJson = cache.get(CACHE_KEYS.META);
  if (!metaJson) return null;

  try {
    const meta = JSON.parse(metaJson);
    if (!meta || !meta.chunkCount) return null;

    const keys = [];
    for (var i = 0; i < meta.chunkCount; i++) {
      keys.push(CACHE_KEYS.CHUNK_PREFIX + i);
    }

    const chunks = cache.getAll(keys);
    var combined = "";
    for (var j = 0; j < keys.length; j++) {
      if (!chunks[keys[j]]) return null;
      combined += chunks[keys[j]];
    }

    return JSON.parse(combined);
  } catch (_err) {
    return null;
  }
}

function writeChunkedCache_(cache, dataset) {
  try {
    const json = JSON.stringify(dataset);
    const chunkSize = CONFIG.CACHE_CHUNK_SIZE;
    const chunkCount = Math.ceil(json.length / chunkSize);

    // Tránh vượt quá ngưỡng cache thực tế của Apps Script (~50 chunks ~ 4.2MB)
    if (chunkCount > 45) return;

    const payload = {};
    for (var i = 0; i < chunkCount; i++) {
      payload[CACHE_KEYS.CHUNK_PREFIX + i] = json.slice(i * chunkSize, (i + 1) * chunkSize);
    }
    payload[CACHE_KEYS.META] = JSON.stringify({ chunkCount: chunkCount });
    cache.putAll(payload, CONFIG.CACHE_TTL_SECONDS);
  } catch (_err) {
    // Nếu dataset vượt giới hạn cache thì bỏ qua cache, vẫn trả dữ liệu trực tiếp
  }
}

function normalizeVietnamese_(text) {
  return String(text || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .trim();
}

function filterRows_(rows, headers, query, column) {
  const normQuery = normalizeVietnamese_(query);
  if (!normQuery) return rows;

  const tokens = normQuery.split(/\s+/).filter(Boolean);
  const targetCols = (column && column !== "all" && headers.indexOf(column) !== -1)
    ? [column]
    : headers;

  return rows.filter(function (row) {
    var combined = "";
    for (var i = 0; i < targetCols.length; i++) {
      combined += " " + normalizeVietnamese_(row[targetCols[i]]);
    }
    for (var t = 0; t < tokens.length; t++) {
      if (combined.indexOf(tokens[t]) === -1) return false;
    }
    return true;
  });
}

function buildJsonResponse(data, callbackName) {
  const json = JSON.stringify(data);
  const safeCallback = String(callbackName || "").trim();

  if (safeCallback && /^[a-zA-Z_$][0-9a-zA-Z_$.]*$/.test(safeCallback)) {
    return ContentService.createTextOutput(safeCallback + "(" + json + ");")
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }

  return ContentService.createTextOutput(json)
    .setMimeType(ContentService.MimeType.JSON);
}
