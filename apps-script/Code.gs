/**
 * SheetSearch Portal — Google Apps Script Web App Backend
 * Read-only search API optimized for 8-10+ concurrent users via CacheService + LockService.
 *
 * Hỗ trợ:
 * - Chọn tab theo GID (mặc định gid=1276301646 cho DATA TASK SEARCH) hoặc tên tab (?tab= / ?gid=).
 * - Tự động nhận diện Dòng tiêu đề thật (bỏ qua dòng đánh số 1, 2, 3... nếu có).
 * - CacheService chia mảnh + LockService phục vụ 8-10+ người dùng đồng thời.
 */

const CONFIG = {
  // Để trống ("") nếu script được tạo từ Tiện ích mở rộng -> Apps Script bên trong chính Google Sheet.
  SPREADSHEET_ID: "",
  // GID mặc định của tab DATA  TASK SEARCH (lấy từ danh sách availableTabs).
  DEFAULT_GID: "146305735",
  // Tên tab dự phòng nếu không tìm thấy theo GID (so khớp linh hoạt, bỏ qua khoảng trắng thừa).
  SHEET_NAME: "DATA TASK SEARCH",
  // Tab được phép ghi mới khi tạo Task (bảo vệ các tab dữ liệu gốc không bị ghi nhầm).
  WRITABLE_TASK_GID: "1750926827",
  WRITABLE_TASK_TAB: "creat task",
  // Thời gian lưu cache (giây) cho các tab đọc (5 phút để tránh hết cache gây cold-start).
  CACHE_TTL_SECONDS: 300,
  // Thời gian lưu cache riêng cho tab creat task (ngắn hơn để cập nhật nhanh).
  CREAT_TASK_CACHE_TTL_SECONDS: 45,
  // Thời gian tối thiểu giữa 2 lần bấm "Làm mới dữ liệu" (?refresh=1).
  REFRESH_COOLDOWN_SECONDS: 10,
  // Kích thước mỗi mảnh cache (ký tự), an toàn dưới mức 100KB/key của CacheService.
  CACHE_CHUNK_SIZE: 85000,
  // Số dòng tối đa mỗi trang khi dùng mode=search.
  MAX_PAGE_SIZE: 200
};

/**
 * Entry point cho HTTP GET requests.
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
        endpoints: ["?action=all", "?action=search&q=...", "?action=meta", "?action=tabs", "?action=health"]
      }, params.callback);
    }
  }

  try {
    if (action === "health") {
      return buildJsonResponse({
        ok: true,
        status: "healthy",
        timestamp: new Date().toISOString()
      }, params.callback);
    }

    if (action === "tabs") {
      const ss = openTargetSpreadsheet_();
      return buildJsonResponse({
        ok: true,
        mode: "tabs",
        sheetTitle: ss.getName(),
        tabs: listSpreadsheetTabs_(ss)
      }, params.callback);
    }

    const requestedTab = String(params.tab || "").trim();
    const requestedGid = String(params.gid || "").trim();
    const forceRefresh = params.refresh === "1" || params.refresh === "true";
    const dataset = getDatasetWithCache_(requestedTab, requestedGid, forceRefresh);

    if (action === "meta") {
      return buildJsonResponse({
        ok: true,
        mode: "meta",
        sheetTitle: dataset.sheetTitle,
        tabName: dataset.tabName,
        gid: dataset.gid,
        availableTabs: dataset.availableTabs,
        headerRowIndex: dataset.headerRowIndex,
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
        gid: dataset.gid,
        availableTabs: dataset.availableTabs,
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

    return buildJsonResponse({
      ok: true,
      mode: "all",
      sheetTitle: dataset.sheetTitle,
      tabName: dataset.tabName,
      gid: dataset.gid,
      availableTabs: dataset.availableTabs,
      headerRowIndex: dataset.headerRowIndex,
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

function getSheetDataForClient(forceRefresh, tabName, gid) {
  return getDatasetWithCache_(String(tabName || ""), String(gid || ""), Boolean(forceRefresh));
}

function createTaskForClient(payload) {
  return appendRowSafe_(CONFIG.WRITABLE_TASK_TAB, CONFIG.WRITABLE_TASK_GID, payload || {}, "createTask");
}

function addRowForClient(payload) {
  var req = payload && typeof payload === "object" ? payload : {};
  return appendRowSafe_(req.tab || "", req.gid || "", req.data || {}, "addRow");
}

function updateRowForClient(payload) {
  var req = payload && typeof payload === "object" ? payload : {};
  return updateRowSafe_(req);
}

function deleteRowForClient(payload) {
  var req = payload && typeof payload === "object" ? payload : {};
  return deleteRowSafe_(req);
}

/**
 * Entry point cho HTTP POST requests (hỗ trợ Thêm mới / Sửa / Xóa an toàn cho mọi tab).
 * Dùng LockService để 8-10 người dùng thao tác đồng thời không đè dữ liệu hoặc trùng ID.
 */
function doPost(e) {
  try {
    var raw = (e && e.postData && e.postData.contents) ? String(e.postData.contents) : "";
    var body = raw ? JSON.parse(raw) : {};
    var action = String(body.action || "createTask").trim();

    if (action === "createTask") {
      return buildJsonResponse(
        appendRowSafe_(CONFIG.WRITABLE_TASK_TAB, CONFIG.WRITABLE_TASK_GID, body.data || body, "createTask")
      );
    }
    if (action === "addRow") {
      return buildJsonResponse(
        appendRowSafe_(body.tab || "", body.gid || "", body.data || {}, "addRow")
      );
    }
    if (action === "updateRow") {
      return buildJsonResponse(updateRowSafe_(body));
    }
    if (action === "deleteRow") {
      return buildJsonResponse(deleteRowSafe_(body));
    }

    return buildJsonResponse({
      ok: false,
      error: "Hành động không được hỗ trợ: " + action
    });
  } catch (err) {
    return buildJsonResponse({
      ok: false,
      error: err && err.message ? String(err.message) : "Không thể ghi dữ liệu vào Google Sheet."
    });
  }
}

function readSheetHeaderLayout_(sheet) {
  var lastRow = Math.max(1, sheet.getLastRow());
  var lastCol = Math.max(1, sheet.getLastColumn());
  var sampleRows = Math.min(2, lastRow);
  var sampleValues = sheet.getRange(1, 1, sampleRows, lastCol).getDisplayValues();
  var headerIdx = detectHeaderRowIndex_(sampleValues);
  var rawHeaders = sampleValues[headerIdx] || [];
  var headers = [];
  var colIndices = [];
  var usedNames = {};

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

  return {
    headerRowNum: headerIdx + 1,
    lastRow: lastRow,
    lastCol: lastCol,
    headers: headers,
    colIndices: colIndices
  };
}

function invalidateSheetCache_(cache, sheetId) {
  try {
    var prefix = getCachePrefix_(sheetId);
    var metaJson = cache.get(prefix + "_meta");
    if (metaJson) {
      try {
        var meta = JSON.parse(metaJson);
        if (meta && meta.chunkCount) {
          var keys = [prefix + "_meta", prefix + "_last_refresh"];
          for (var i = 0; i < meta.chunkCount; i++) {
            keys.push(prefix + "_c_" + i);
          }
          cache.removeAll(keys);
          return;
        }
      } catch (_e) { }
    }
    cache.remove(prefix + "_meta");
    cache.remove(prefix + "_last_refresh");
  } catch (_err) { }
}

function rowMatchesFingerprint_(sheetRowVals, headers, colIndices, idValue, originalRow) {
  var idIdx = headers.indexOf("ID");
  if (idIdx !== -1 && idValue) {
    var cellId = String(sheetRowVals[colIndices[idIdx]] || "").trim();
    if (cellId && cellId === String(idValue).trim()) return true;
    if (cellId && cellId !== String(idValue).trim()) return false;
  }

  if (!originalRow || typeof originalRow !== "object") return false;
  var compared = 0;
  var matched = 0;
  for (var i = 0; i < headers.length; i++) {
    var h = headers[i];
    if (h === "ID") continue;
    if (originalRow[h] === undefined) continue;
    var expected = String(originalRow[h] || "").trim();
    var actual = String(sheetRowVals[colIndices[i]] || "").trim();
    if (!expected && !actual) continue;
    compared += 1;
    if (expected === actual) matched += 1;
  }
  return compared > 0 && matched === compared;
}

function locateTargetSheetRow_(sheet, layout, rowNumber, idValue, originalRow) {
  var dataStartRow = layout.headerRowNum + 1;
  if (layout.lastRow < dataStartRow) {
    throw new Error("Bảng '" + sheet.getName() + "' hiện chưa có dòng dữ liệu nào.");
  }

  var parsedRowNum = parseInt(rowNumber, 10);
  if (!isNaN(parsedRowNum) && parsedRowNum >= dataStartRow && parsedRowNum <= layout.lastRow) {
    var directVals = sheet.getRange(parsedRowNum, 1, 1, layout.lastCol).getDisplayValues()[0];
    if (rowMatchesFingerprint_(directVals, layout.headers, layout.colIndices, idValue, originalRow)) {
      return parsedRowNum;
    }
  }

  // Nếu số dòng bị dịch do người khác vừa thêm/xóa trước đó, dò tìm lại theo ID hoặc dữ liệu gốc
  var numDataRows = layout.lastRow - dataStartRow + 1;
  var allData = sheet.getRange(dataStartRow, 1, numDataRows, layout.lastCol).getDisplayValues();
  for (var r = 0; r < allData.length; r++) {
    if (rowMatchesFingerprint_(allData[r], layout.headers, layout.colIndices, idValue, originalRow)) {
      return dataStartRow + r;
    }
  }

  throw new Error(
    "Dữ liệu dòng này trên Google Sheet vừa thay đổi bởi người khác. Hãy bấm 'Làm mới' rồi thử sửa lại."
  );
}

function getFieldValueFromPayload_(data, colName) {
  if (!data || typeof data !== "object") return undefined;
  if (data[colName] !== undefined && data[colName] !== null) return String(data[colName]).trim();
  if (colName === "Nội dụng WO" && data["Nội dung WO"] !== undefined && data["Nội dung WO"] !== null) {
    return String(data["Nội dung WO"]).trim();
  }
  if (colName === "Nội dung WO" && data["Nội dụng WO"] !== undefined && data["Nội dụng WO"] !== null) {
    return String(data["Nội dụng WO"]).trim();
  }
  return undefined;
}

function appendRowSafe_(requestedTab, requestedGid, data, modeName) {
  var isCreateTask = modeName === "createTask";
  if (isCreateTask) {
    var ac = String((data && data["AC"]) || "").trim();
    var woContent = String((data && (data["Nội dụng WO"] || data["Nội dung WO"])) || "").trim();
    if (!ac && !woContent) {
      throw new Error("Vui lòng nhập ít nhất mã AC hoặc Nội dụng WO.");
    }
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(15000);

  try {
    var ss = openTargetSpreadsheet_();
    var sheet = resolveTargetSheet_(ss, String(requestedTab || ""), String(requestedGid || ""));
    var sheetId = String(sheet.getSheetId());

    if (
      isCreateTask &&
      sheetId !== CONFIG.WRITABLE_TASK_GID &&
      normalizeTabName_(sheet.getName()) !== normalizeTabName_(CONFIG.WRITABLE_TASK_TAB)
    ) {
      throw new Error("Không tìm thấy tab 'creat task' để lưu dữ liệu.");
    }

    var layout = readSheetHeaderLayout_(sheet);
    if (layout.headers.length === 0) {
      throw new Error("Tab '" + sheet.getName() + "' chưa có dòng tiêu đề hợp lệ.");
    }

    var hasAnyField = false;
    for (var f = 0; f < layout.headers.length; f++) {
      var fv = getFieldValueFromPayload_(data, layout.headers[f]);
      if (layout.headers[f] !== "ID" && fv) {
        hasAnyField = true;
        break;
      }
    }
    if (!hasAnyField) {
      throw new Error("Vui lòng nhập ít nhất một trường thông tin trước khi lưu.");
    }

    // Tìm ID lớn nhất hiện tại (bắt đầu sau dòng tiêu đề thực tế) để tự tăng an toàn
    var idHeaderIdx = layout.headers.indexOf("ID");
    var nextId = 1;
    var dataStartRow = layout.headerRowNum + 1;
    if (idHeaderIdx !== -1 && layout.lastRow >= dataStartRow) {
      var idColNumber = layout.colIndices[idHeaderIdx] + 1;
      var idValues = sheet.getRange(dataStartRow, idColNumber, layout.lastRow - dataStartRow + 1, 1).getDisplayValues();
      var maxId = 0;
      for (var i = 0; i < idValues.length; i++) {
        var parsed = parseInt(String(idValues[i][0] || "").trim(), 10);
        if (!isNaN(parsed) && parsed > maxId) {
          maxId = parsed;
        }
      }
      nextId = maxId > 0 ? maxId + 1 : (layout.lastRow - layout.headerRowNum + 1);
    }

    var newRowArray = [];
    for (var p = 0; p < layout.lastCol; p++) {
      newRowArray.push("");
    }
    var targetRowNum = layout.lastRow + 1;
    var newRowObj = { _row: targetRowNum };

    for (var c = 0; c < layout.headers.length; c++) {
      var colName = layout.headers[c];
      var colIdx = layout.colIndices[c];
      var val = "";
      if (colName === "ID") {
        val = String(nextId);
      } else {
        var payloadVal = getFieldValueFromPayload_(data, colName);
        val = payloadVal !== undefined ? payloadVal : "";
      }
      newRowArray[colIdx] = val;
      newRowObj[colName] = val;
    }

    sheet.getRange(targetRowNum, 1, 1, layout.lastCol).setValues([newRowArray]);
    SpreadsheetApp.flush();

    invalidateSheetCache_(CacheService.getScriptCache(), sheetId);

    return {
      ok: true,
      mode: modeName || "addRow",
      tabName: sheet.getName(),
      gid: sheetId,
      row: newRowObj
    };
  } finally {
    lock.releaseLock();
  }
}

function updateRowSafe_(req) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);

  try {
    var ss = openTargetSpreadsheet_();
    var sheet = resolveTargetSheet_(ss, String(req.tab || ""), String(req.gid || ""));
    var sheetId = String(sheet.getSheetId());
    var layout = readSheetHeaderLayout_(sheet);
    if (layout.headers.length === 0) {
      throw new Error("Tab '" + sheet.getName() + "' chưa có dòng tiêu đề hợp lệ.");
    }

    var targetRowNum = locateTargetSheetRow_(
      sheet,
      layout,
      req.rowNumber,
      req.idValue,
      req.originalRow
    );

    var currentVals = sheet.getRange(targetRowNum, 1, 1, layout.lastCol).getDisplayValues()[0];
    var data = req.data && typeof req.data === "object" ? req.data : {};
    var updatedRowObj = { _row: targetRowNum };

    for (var c = 0; c < layout.headers.length; c++) {
      var colName = layout.headers[c];
      var colIdx = layout.colIndices[c];
      var oldVal = String(currentVals[colIdx] || "").trim();

      if (colName === "ID") {
        updatedRowObj[colName] = oldVal;
        continue;
      }

      var newVal = getFieldValueFromPayload_(data, colName);
      if (newVal === undefined) {
        updatedRowObj[colName] = oldVal;
        continue;
      }

      if (newVal !== oldVal) {
        sheet.getRange(targetRowNum, colIdx + 1).setValue(newVal);
      }
      updatedRowObj[colName] = newVal;
    }

    SpreadsheetApp.flush();
    invalidateSheetCache_(CacheService.getScriptCache(), sheetId);

    return {
      ok: true,
      mode: "updateRow",
      tabName: sheet.getName(),
      gid: sheetId,
      row: updatedRowObj
    };
  } finally {
    lock.releaseLock();
  }
}

function deleteRowSafe_(req) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);

  try {
    var ss = openTargetSpreadsheet_();
    var sheet = resolveTargetSheet_(ss, String(req.tab || ""), String(req.gid || ""));
    var sheetId = String(sheet.getSheetId());
    var layout = readSheetHeaderLayout_(sheet);
    if (layout.headers.length === 0) {
      throw new Error("Tab '" + sheet.getName() + "' chưa có dòng tiêu đề hợp lệ.");
    }

    var targetRowNum = locateTargetSheetRow_(
      sheet,
      layout,
      req.rowNumber,
      req.idValue,
      req.originalRow
    );

    sheet.deleteRow(targetRowNum);
    SpreadsheetApp.flush();
    invalidateSheetCache_(CacheService.getScriptCache(), sheetId);

    return {
      ok: true,
      mode: "deleteRow",
      tabName: sheet.getName(),
      gid: sheetId,
      rowNumber: targetRowNum
    };
  } finally {
    lock.releaseLock();
  }
}

function openTargetSpreadsheet_() {
  const ss = CONFIG.SPREADSHEET_ID
    ? SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID)
    : SpreadsheetApp.getActiveSpreadsheet();

  if (!ss) {
    throw new Error("Không tìm thấy Google Sheet. Hãy gắn script vào Sheet hoặc điền SPREADSHEET_ID.");
  }
  return ss;
}

function normalizeTabName_(name) {
  return String(name || "").trim().replace(/\s+/g, " ").toLowerCase();
}

function listSpreadsheetTabs_(ss) {
  return ss.getSheets().map(function (s) {
    return {
      name: s.getName(),
      gid: String(s.getSheetId())
    };
  });
}

function resolveTargetSheet_(ss, requestedTab, requestedGid) {
  const sheets = ss.getSheets();
  if (!sheets || sheets.length === 0) {
    throw new Error("Google Sheet không có tab nào.");
  }

  const gidToFind = requestedGid || (!requestedTab ? CONFIG.DEFAULT_GID : "");
  if (gidToFind) {
    for (var i = 0; i < sheets.length; i++) {
      if (String(sheets[i].getSheetId()) === String(gidToFind)) {
        return sheets[i];
      }
    }
  }

  const nameToFind = requestedTab || CONFIG.SHEET_NAME;
  if (nameToFind) {
    var exact = ss.getSheetByName(nameToFind);
    if (exact) return exact;

    var targetNorm = normalizeTabName_(nameToFind);
    for (var j = 0; j < sheets.length; j++) {
      if (normalizeTabName_(sheets[j].getName()) === targetNorm) {
        return sheets[j];
      }
    }
    for (var k = 0; k < sheets.length; k++) {
      if (normalizeTabName_(sheets[k].getName()).indexOf(targetNorm) !== -1) {
        return sheets[k];
      }
    }
  }

  return sheets[0];
}

function getCachePrefix_(sheetId) {
  return "sheetsearch_v2_" + String(sheetId);
}

function getDatasetWithCache_(requestedTab, requestedGid, forceRefresh) {
  const ss = openTargetSpreadsheet_();
  const sheet = resolveTargetSheet_(ss, requestedTab, requestedGid);
  const sheetId = String(sheet.getSheetId());
  const prefix = getCachePrefix_(sheetId);
  const cache = CacheService.getScriptCache();

  if (!forceRefresh) {
    const cachedHit = readChunkedCache_(cache, prefix);
    if (cachedHit) {
      cachedHit.cached = true;
      return cachedHit;
    }
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);

  try {
    if (!forceRefresh) {
      const hitAfterLock = readChunkedCache_(cache, prefix);
      if (hitAfterLock) {
        hitAfterLock.cached = true;
        return hitAfterLock;
      }
    } else {
      const lastRefreshMs = Number(cache.get(prefix + "_last_refresh") || "0");
      if (lastRefreshMs && (Date.now() - lastRefreshMs) < CONFIG.REFRESH_COOLDOWN_SECONDS * 1000) {
        const recentHit = readChunkedCache_(cache, prefix);
        if (recentHit) {
          recentHit.cached = true;
          return recentHit;
        }
      }
    }

    const freshDataset = readSpreadsheetFresh_(ss, sheet);
    const isWritableTab =
      sheetId === CONFIG.WRITABLE_TASK_GID ||
      normalizeTabName_(sheet.getName()) === normalizeTabName_(CONFIG.WRITABLE_TASK_TAB);
    const ttl = isWritableTab ? (CONFIG.CREAT_TASK_CACHE_TTL_SECONDS || 45) : CONFIG.CACHE_TTL_SECONDS;
    writeChunkedCache_(cache, prefix, freshDataset, ttl);
    cache.put(prefix + "_last_refresh", String(Date.now()), CONFIG.REFRESH_COOLDOWN_SECONDS);
    freshDataset.cached = false;
    return freshDataset;
  } finally {
    lock.releaseLock();
  }
}

/**
 * Tự động nhận diện nếu Dòng 1 chỉ là số thứ tự cột (1, 2, 3...) thì dùng Dòng 2 làm tên cột thật.
 */
function detectHeaderRowIndex_(values) {
  if (values.length < 2) return 0;

  var row0 = values[0];
  var row1 = values[1];
  var row0NonEmpty = 0;
  var row0NumericOnly = 0;
  var row1TextCount = 0;

  for (var i = 0; i < row0.length; i++) {
    var v0 = String(row0[i] || "").trim();
    if (v0 !== "") {
      row0NonEmpty += 1;
      if (/^\d+$/.test(v0)) {
        row0NumericOnly += 1;
      }
    }
    var v1 = String(row1[i] || "").trim();
    if (v1 !== "" && !/^\d+$/.test(v1)) {
      row1TextCount += 1;
    }
  }

  if (row0NonEmpty >= 3 && row0NumericOnly === row0NonEmpty && row1TextCount >= 2) {
    return 1;
  }
  return 0;
}

function readSpreadsheetFresh_(ss, sheet) {
  const availableTabs = listSpreadsheetTabs_(ss);
  const lastRow = sheet.getLastRow();
  const lastCol = sheet.getLastColumn();
  const values = (lastRow > 0 && lastCol > 0)
    ? sheet.getRange(1, 1, lastRow, lastCol).getDisplayValues()
    : [];
  if (!values || values.length === 0) {
    return {
      sheetTitle: ss.getName(),
      tabName: sheet.getName(),
      gid: String(sheet.getSheetId()),
      availableTabs: availableTabs,
      headerRowIndex: 1,
      headers: [],
      totalRows: 0,
      updatedAt: new Date().toISOString(),
      rows: []
    };
  }

  const headerIdx = detectHeaderRowIndex_(values);
  const rawHeaders = values[headerIdx];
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
  for (var r = headerIdx + 1; r < values.length; r++) {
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
    gid: String(sheet.getSheetId()),
    availableTabs: availableTabs,
    headerRowIndex: headerIdx + 1,
    headers: headers,
    totalRows: rows.length,
    updatedAt: new Date().toISOString(),
    rows: rows
  };
}

function readChunkedCache_(cache, prefix) {
  const metaJson = cache.get(prefix + "_meta");
  if (!metaJson) return null;

  try {
    const meta = JSON.parse(metaJson);
    if (!meta || !meta.chunkCount) return null;

    const keys = [];
    for (var i = 0; i < meta.chunkCount; i++) {
      keys.push(prefix + "_c_" + i);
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

function writeChunkedCache_(cache, prefix, dataset, ttlSeconds) {
  try {
    const json = JSON.stringify(dataset);
    const chunkSize = CONFIG.CACHE_CHUNK_SIZE;
    const chunkCount = Math.ceil(json.length / chunkSize);
    if (chunkCount > 45) return;

    const payload = {};
    for (var i = 0; i < chunkCount; i++) {
      payload[prefix + "_c_" + i] = json.slice(i * chunkSize, (i + 1) * chunkSize);
    }
    payload[prefix + "_meta"] = JSON.stringify({ chunkCount: chunkCount });
    cache.putAll(payload, ttlSeconds || CONFIG.CACHE_TTL_SECONDS);
  } catch (_err) {
    // Bỏ qua cache nếu vượt ngưỡng giới hạn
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
