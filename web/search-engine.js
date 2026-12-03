/**
 * Pure Search Engine for SheetSearch Portal.
 * Supports:
 * - Automatic promotion of Row 2 real headers when Row 1 contains numeric column indices (1, 2, 3...)
 * - Vietnamese diacritic-insensitive matching, multi-token AND search
 * - Column scoping, pagination, and safe match-segment extraction
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.SheetSearchEngine = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function normalizeVietnamese(text) {
    return String(text == null ? "" : text)
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .trim();
  }

  function tokenizeQuery(query) {
    var norm = normalizeVietnamese(query);
    if (!norm) return [];
    return norm.split(/\s+/).filter(Boolean);
  }

  function isNumericHeaderRow(headers) {
    if (!Array.isArray(headers) || headers.length < 3) return false;
    for (var i = 0; i < headers.length; i++) {
      if (!/^\d+$/.test(String(headers[i] || "").trim())) {
        return false;
      }
    }
    return true;
  }

  /**
   * Normalize dataset from Apps Script:
   * If headers are ["1","2",...] and rows[0] holds the real text headers (e.g. "A/C", "TYPE AC"),
   * promote rows[0] into headers and remap all data rows accordingly.
   */
  function normalizeDataset(dataset) {
    if (!dataset || typeof dataset !== "object") {
      return { headers: [], rows: [] };
    }
    var rawHeaders = Array.isArray(dataset.headers) ? dataset.headers.slice() : [];
    var rawRows = Array.isArray(dataset.rows) ? dataset.rows.slice() : [];

    if (!isNumericHeaderRow(rawHeaders) || rawRows.length === 0) {
      return Object.assign({}, dataset, {
        headers: rawHeaders,
        rows: rawRows
      });
    }

    var candidateRow = rawRows[0];
    var textCount = 0;
    for (var i = 0; i < rawHeaders.length; i++) {
      var val = String((candidateRow && candidateRow[rawHeaders[i]]) || "").trim();
      if (val && !/^\d+$/.test(val)) {
        textCount += 1;
      }
    }

    if (textCount < 2) {
      return Object.assign({}, dataset, {
        headers: rawHeaders,
        rows: rawRows
      });
    }

    var newHeaders = [];
    var used = {};
    for (var j = 0; j < rawHeaders.length; j++) {
      var key = rawHeaders[j];
      var name = String((candidateRow && candidateRow[key]) || "").trim() || ("Cột " + key);
      if (used[name]) {
        used[name] += 1;
        name = name + " (" + used[name] + ")";
      } else {
        used[name] = 1;
      }
      newHeaders.push(name);
    }

    var remappedRows = [];
    for (var r = 1; r < rawRows.length; r++) {
      var src = rawRows[r] || {};
      var dst = { _row: src._row != null ? src._row : r + 2 };
      var hasVal = false;
      for (var c = 0; c < rawHeaders.length; c++) {
        var cell = String(src[rawHeaders[c]] == null ? "" : src[rawHeaders[c]]).trim();
        if (cell !== "") hasVal = true;
        dst[newHeaders[c]] = cell;
      }
      if (hasVal) remappedRows.push(dst);
    }

    return Object.assign({}, dataset, {
      headers: newHeaders,
      rows: remappedRows,
      totalRows: remappedRows.length
    });
  }

  function filterRows(rows, headers, query, column) {
    if (!Array.isArray(rows)) return [];
    var tokens = tokenizeQuery(query);
    if (tokens.length === 0) return rows.slice();

    var safeHeaders = Array.isArray(headers) ? headers : [];
    var targetCols =
      column && column !== "all" && safeHeaders.indexOf(column) !== -1
        ? [column]
        : safeHeaders;

    return rows.filter(function (row) {
      if (!row || typeof row !== "object") return false;
      var combined = "";
      for (var i = 0; i < targetCols.length; i++) {
        combined += " " + normalizeVietnamese(row[targetCols[i]]);
      }
      for (var t = 0; t < tokens.length; t++) {
        if (combined.indexOf(tokens[t]) === -1) {
          return false;
        }
      }
      return true;
    });
  }

  function paginateRows(rows, page, pageSize) {
    var total = Array.isArray(rows) ? rows.length : 0;
    var safeSize = Math.max(1, Number(pageSize) || 24);
    var totalPages = Math.max(1, Math.ceil(total / safeSize));
    var safePage = Math.min(totalPages, Math.max(1, Number(page) || 1));
    var start = (safePage - 1) * safeSize;
    return {
      items: rows.slice(start, start + safeSize),
      page: safePage,
      pageSize: safeSize,
      total: total,
      totalPages: totalPages,
      startIndex: total === 0 ? 0 : start + 1,
      endIndex: Math.min(total, start + safeSize)
    };
  }

  function getHighlightSegments(text, query) {
    var raw = String(text == null ? "" : text);
    var tokens = tokenizeQuery(query);
    if (!raw || tokens.length === 0) {
      return [{ text: raw, match: false }];
    }

    var normChars = [];
    var origMap = [];
    for (var i = 0; i < raw.length; i++) {
      var decomposed = raw[i]
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/đ/g, "d");
      for (var k = 0; k < decomposed.length; k++) {
        normChars.push(decomposed[k]);
        origMap.push(i);
      }
    }
    var normStr = normChars.join("");

    var ranges = [];
    for (var t = 0; t < tokens.length; t++) {
      var token = tokens[t];
      if (!token) continue;
      var searchFrom = 0;
      while (searchFrom < normStr.length) {
        var foundIdx = normStr.indexOf(token, searchFrom);
        if (foundIdx === -1) break;
        var startOrig = origMap[foundIdx];
        var endOrig = origMap[foundIdx + token.length - 1] + 1;
        while (
          endOrig < raw.length &&
          /[\u0300-\u036f]/.test(raw[endOrig].normalize("NFD"))
        ) {
          endOrig += 1;
        }
        ranges.push([startOrig, endOrig]);
        searchFrom = foundIdx + token.length;
      }
    }

    if (ranges.length === 0) {
      return [{ text: raw, match: false }];
    }

    ranges.sort(function (a, b) {
      return a[0] - b[0] || a[1] - b[1];
    });

    var merged = [ranges[0]];
    for (var r = 1; r < ranges.length; r++) {
      var last = merged[merged.length - 1];
      if (ranges[r][0] <= last[1]) {
        last[1] = Math.max(last[1], ranges[r][1]);
      } else {
        merged.push(ranges[r]);
      }
    }

    var segments = [];
    var cursor = 0;
    for (var m = 0; m < merged.length; m++) {
      var segStart = merged[m][0];
      var segEnd = merged[m][1];
      if (segStart > cursor) {
        segments.push({ text: raw.slice(cursor, segStart), match: false });
      }
      segments.push({ text: raw.slice(segStart, segEnd), match: true });
      cursor = segEnd;
    }
    if (cursor < raw.length) {
      segments.push({ text: raw.slice(cursor), match: false });
    }
    return segments;
  }

  /**
   * Gợi ý các mã TASK phù hợp nhất từ DATA TASK SEARCH dựa trên dòng tàu (TYPE AC)
   * và từ khóa trong Nội dụng WO / Vị trí.
   */
  function suggestTasksForWo(taskRows, typeAc, queryText, limit) {
    if (!Array.isArray(taskRows) || taskRows.length === 0) return [];
    var stopWords = {
      check: true, found: true, opened: true, closed: true, for: true,
      the: true, and: true, with: true, at: true, on: true, in: true,
      to: true, of: true, is: true, are: true, replaced: true, repaired: true
    };
    var rawTokens = tokenizeQuery(queryText);
    var tokens = rawTokens.filter(function (t) {
      return t.length >= 2 && !stopWords[t];
    });
    if (tokens.length === 0) tokens = rawTokens;

    var normType = normalizeVietnamese(typeAc);
    var scored = [];

    for (var i = 0; i < taskRows.length; i++) {
      var row = taskRows[i];
      if (!row || !row["TASK"]) continue;
      var rowAc = normalizeVietnamese(row["A/C"]);
      if (normType && rowAc && rowAc !== normType) continue;

      var haystack = normalizeVietnamese(
        (row["TYPE2"] || "") + " " + (row["CONTENT"] || "") + " " + (row["TASK"] || "") + " " + (row["CAT"] || "")
      );
      var score = 0;
      for (var t = 0; t < tokens.length; t++) {
        if (haystack.indexOf(tokens[t]) !== -1) {
          score += (normalizeVietnamese(row["TYPE2"]).indexOf(tokens[t]) !== -1 ? 3 : 1);
        }
      }
      if (score > 0 || tokens.length === 0) {
        scored.push({ row: row, score: score });
      }
    }

    scored.sort(function (a, b) {
      return b.score - a.score;
    });

    var maxItems = Math.max(1, Number(limit) || 4);
    return scored.slice(0, maxItems).map(function (item) {
      return item.row;
    });
  }

  /**
   * Tạo câu gợi ý cho "Nội dung trả lời" từ thông tin form và dữ liệu DATA CONF (nếu có).
   */
  function composeDraftReply(fields, confRow) {
    var workType = String((fields && fields["Loại công việc"]) || "checked").trim();
    var location = String((fields && fields["Vị trí"]) || "").trim();
    var doc = String((fields && fields["Tài liệu"]) || "").trim();
    var wo = String((fields && fields["Nội dụng WO"]) || "").trim();
    var normWo = normalizeVietnamese(wo + " " + location);

    var parts = [];
    var actionWord = workType ? workType.charAt(0).toUpperCase() + workType.slice(1) : "Performed";
    parts.push(actionWord + (location ? " at " + location : ""));

    if (confRow) {
      if (normWo.indexOf("fak") !== -1 && confRow["FAK"] && confRow["FAK"] !== "N/A") {
        parts.push("FAK (" + confRow["FAK"] + ")");
      } else if (normWo.indexOf("medical") !== -1 && confRow["MEDICAL KIT"] && confRow["MEDICAL KIT"] !== "N/A") {
        parts.push("Medical Kit (" + confRow["MEDICAL KIT"] + ")");
      } else if (normWo.indexOf("eel") !== -1 && confRow["EEL"] && confRow["EEL"] !== "N/A") {
        parts.push("EEL (" + confRow["EEL"] + ")");
      } else if (normWo.indexOf("seat") !== -1 && confRow["SEAT COVER"] && confRow["SEAT COVER"] !== "N/A") {
        parts.push("Seat Cover (" + confRow["SEAT COVER"] + ")");
      } else if (normWo.indexOf("ife") !== -1 && confRow["IFE"] && confRow["IFE"] !== "N/A") {
        parts.push("IFE (" + confRow["IFE"] + ")");
      }
    }

    if (doc) {
      parts.push("i.a.w " + doc);
    }

    return parts.join(" ") + ". Ops check normal.";
  }

  return {
    normalizeVietnamese: normalizeVietnamese,
    tokenizeQuery: tokenizeQuery,
    normalizeDataset: normalizeDataset,
    filterRows: filterRows,
    paginateRows: paginateRows,
    getHighlightSegments: getHighlightSegments,
    suggestTasksForWo: suggestTasksForWo,
    composeDraftReply: composeDraftReply
  };
});
