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

  function extractCmmStrings(text) {
    var raw = String(text || "");
    var found = [];
    var regex = /CMM\s*[A-Z0-9\-\/]+(?:\s*\([^)]+\))?/gi;
    var match;
    while ((match = regex.exec(raw)) !== null) {
      found.push(match[0].replace(/\s+/g, " ").trim());
    }
    return found;
  }

  /**
   * Gợi ý đầy đủ cả Tài liệu TASK (AMM/DMC/SD/SOP) lẫn CMM từ:
   * - DATA CONF (C-LASS, YD-CLASS, Y-CLASS, FAK, MEDICAL KIT, EEL của đúng tàu AC)
   * - DATA PN & PN HAY DÙNG (CMM & DOC REF theo dòng tàu & từ khóa)
   * - DATA TASK SEARCH (TASK theo dòng tàu & từ khóa)
   */
  function suggestDocumentsForTask(opts) {
    var taskRows = (opts && opts.taskRows) || [];
    var confRow = (opts && opts.confRow) || null;
    var pnRows = (opts && opts.pnRows) || [];
    var phdRows = (opts && opts.phdRows) || [];
    var typeAc = String((opts && opts.typeAc) || "").trim();
    var queryText = String((opts && opts.queryText) || "").trim();
    var docFilterText = String((opts && opts.docFilterText) || "").trim();
    var limit = Math.max(1, Number((opts && opts.limit) || 8));

    var combinedQuery = (queryText + " " + docFilterText).trim();
    var normDocFilter = normalizeVietnamese(docFilterText);
    var normQuery = normalizeVietnamese(combinedQuery);
    var stopWords = {
      check: true, found: true, opened: true, closed: true, for: true,
      the: true, and: true, with: true, at: true, on: true, in: true,
      to: true, of: true, is: true, are: true, replaced: true, repaired: true
    };
    var tokens = tokenizeQuery(combinedQuery).filter(function (t) {
      return t.length >= 2 && !stopWords[t];
    });

    var candidates = [];
    var seen = {};

    function addCandidate(source, code, label, score) {
      var cleanCode = String(code || "").trim();
      if (!cleanCode || cleanCode === "N/A") return;
      var key = cleanCode.toLowerCase();
      if (seen[key]) return;
      seen[key] = true;

      var boosted = score;
      if (normDocFilter) {
        var normCode = normalizeVietnamese(cleanCode);
        var normLabel = normalizeVietnamese(label);
        if (normCode.indexOf(normDocFilter) !== -1 || normLabel.indexOf(normDocFilter) !== -1) {
          boosted += 10;
        }
      }
      candidates.push({ source: source, code: cleanCode, label: label, score: boosted });
    }

    // 1. Gợi ý CMM trực tiếp từ DATA CONF của tàu AC đang chọn
    if (confRow) {
      var confSpecs = [
        { col: "C-LASS", prefix: "CMM ", hint: "C-CLASS Seat (DATA CONF)", kw: ["seat", "c-class", "class", "cmm", "cushion", "cover", "armrest", "recline"] },
        { col: "YD-CLASS", prefix: "CMM ", hint: "YD-CLASS Seat (DATA CONF)", kw: ["seat", "yd", "deluxe", "class", "cmm"] },
        { col: "Y-CLASS", prefix: "CMM ", hint: "Y-CLASS Seat (DATA CONF)", kw: ["seat", "y-class", "pax", "class", "cmm", "cushion", "cover"] },
        { col: "FAK", prefix: "CMM ", hint: "First Aid Kit - FAK (DATA CONF)", kw: ["fak", "first aid", "cmm"] },
        { col: "MEDICAL KIT", prefix: "CMM ", hint: "Medical Kit (DATA CONF)", kw: ["medical", "kit", "cmm"] },
        { col: "EEL", prefix: "", hint: "EEL Equipment (DATA CONF)", kw: ["eel", "emergency", "vest", "flashlight", "oxygen", "cmm"] }
      ];

      for (var c = 0; c < confSpecs.length; c++) {
        var spec = confSpecs[c];
        var rawVal = String(confRow[spec.col] || "").trim();
        if (!rawVal || rawVal === "N/A") continue;

        var parts = rawVal.split(/\s*\/\s*/).filter(Boolean);
        var baseScore = 2;
        for (var k = 0; k < spec.kw.length; k++) {
          if (normQuery.indexOf(spec.kw[k]) !== -1) {
            baseScore += 5;
          }
        }
        if (normDocFilter === "cmm" && spec.prefix === "CMM ") {
          baseScore += 8;
        }

        for (var p = 0; p < parts.length; p++) {
          var partCode = parts[p].trim();
          var fullCode = (spec.prefix && !/^cmm/i.test(partCode)) ? (spec.prefix + partCode) : partCode;
          addCandidate("CMM", fullCode, spec.hint + " • " + (confRow["A/C"] || ""), baseScore);
        }
      }
    }

    // 2. Gợi ý CMM / DOC REF từ DATA PN & PN HAY DÙNG
    var normType = normalizeVietnamese(typeAc);
    var refSources = [
      { list: pnRows, acKey: "A/C TYPE", tag: "DATA PN" },
      { list: phdRows, acKey: "túi", tag: "PN HAY DÙNG" }
    ];

    for (var rs = 0; rs < refSources.length; rs++) {
      var src = refSources[rs];
      for (var i = 0; i < src.list.length; i++) {
        var pr = src.list[i];
        if (!pr) continue;
        var prAc = normalizeVietnamese(pr[src.acKey]);
        if (normType && prAc && prAc !== normType) continue;

        var docRef = String(pr["DOC REF"] || "").trim();
        var nameStr = String(pr["NAME"] || "").trim();
        var typeStr = String(pr["TYPE"] || "").trim();
        var extracted = extractCmmStrings(docRef + " " + nameStr);
        var hay = normalizeVietnamese(docRef + " " + nameStr + " " + typeStr);

        var score = 0;
        for (var t = 0; t < tokens.length; t++) {
          if (hay.indexOf(tokens[t]) !== -1) score += 3;
        }
        if (normDocFilter === "cmm" && (extracted.length > 0 || /^\d{2}-\d{2}-\d{2}/.test(docRef))) {
          score += 6;
        }
        if (score === 0 && tokens.length > 0) continue;

        if (extracted.length > 0) {
          for (var e = 0; e < extracted.length; e++) {
            addCandidate("CMM", extracted[e], (typeStr ? "[" + typeStr + "] " : "") + nameStr + " (" + src.tag + ")", score + 2);
          }
        } else if (docRef && docRef !== "N/A") {
          var formattedDoc = /^\d{2}-\d{2}-\d{2}/.test(docRef) ? ("CMM " + docRef) : docRef;
          var srcLabel = /^cmm/i.test(formattedDoc) ? "CMM" : "DOC";
          addCandidate(srcLabel, formattedDoc, (typeStr ? "[" + typeStr + "] " : "") + nameStr + " (" + src.tag + ")", score + 1);
        }
      }
    }

    // 3. Gợi ý từ DATA TASK SEARCH
    var taskMatches = suggestTasksForWo(taskRows, typeAc, combinedQuery, limit);
    for (var tm = 0; tm < taskMatches.length; tm++) {
      var tr = taskMatches[tm];
      var tCode = String(tr["TASK"] || "").trim();
      var tSrc = /cmm/i.test(tCode + " " + (tr["CONTENT"] || "")) ? "CMM" : "TASK";
      addCandidate(
        tSrc,
        tCode,
        (tr["A/C"] ? tr["A/C"] + " • " : "") + (tr["TYPE2"] ? "[" + tr["TYPE2"] + "] " : "") + (tr["CONTENT"] || ""),
        6 - tm
      );
    }

    candidates.sort(function (a, b) {
      return b.score - a.score;
    });

    return candidates.slice(0, limit);
  }

  /**
   * Tạo gợi ý cho "Nội dụng WO" theo cú pháp:
   * Check found + (tự điền hạng mục) + vị trí + (tình trạng tự điền)
   */
  function composeWoDraft(fields) {
    var item = String((fields && fields.item) || "").trim();
    var location = String((fields && fields.location) || "").trim();
    var condition = String((fields && fields.condition) || "").trim();
    var parts = ["Check found"];
    if (item) parts.push(item);
    if (location) parts.push(location);
    if (condition) parts.push(condition);
    return parts.join(" ");
  }

  /**
   * Tạo gợi ý cho "Nội dung trả lời" theo cú pháp:
   * Loại công việc + (Tự điền) + vị trí + IAW + Tài Liệu + REV (tự điền) + Check satis
   */
  function composeDraftReply(fields) {
    var workType = String((fields && fields["Loại công việc"]) || "").trim();
    var detail = String((fields && fields.detail) || "").trim();
    var location = String((fields && fields["Vị trí"]) || "").trim();
    var doc = String((fields && fields["Tài liệu"]) || "").trim();
    var rev = String((fields && fields.rev) || "").trim();

    var parts = [];
    parts.push(workType || "___");
    if (detail) parts.push(detail);
    if (location) parts.push(location);
    parts.push("IAW");
    parts.push(doc || "___");
    parts.push("REV");
    parts.push(rev || "___");
    parts.push("Check satis");

    return parts.join(" ");
  }

  /**
   * Kiểm tra trùng lặp hoặc tương tự với các task đã tạo trong tab "creat task".
   * @param {Array<Object>} existingRows
   * @param {Object} draft
   * @returns {{ exact: boolean, matches: Array<{ level: string, row: Object }> }}
   */
  function findDuplicateTasks(existingRows, draft) {
    if (!Array.isArray(existingRows) || existingRows.length === 0 || !draft) {
      return { exact: false, matches: [] };
    }

    var draftAc = normalizeVietnamese(draft["AC"] || draft["A/C"]);
    var draftLoc = normalizeVietnamese(draft["Vị trí"]);
    var draftWo = normalizeVietnamese(draft["Nội dụng WO"] || draft["Nội dung WO"]);
    var draftTokens = tokenizeQuery(draftWo).filter(function (t) {
      return t !== "check" && t !== "found" && t.length >= 2;
    });

    if (!draftAc && !draftWo) {
      return { exact: false, matches: [] };
    }

    var results = [];
    for (var i = 0; i < existingRows.length; i++) {
      var row = existingRows[i];
      if (!row) continue;

      var rowAc = normalizeVietnamese(row["AC"] || row["A/C"]);
      if (draftAc && rowAc && rowAc !== draftAc) continue;
      if (draftAc && !rowAc) continue;

      var rowLoc = normalizeVietnamese(row["Vị trí"]);
      var rowWo = normalizeVietnamese(row["Nội dụng WO"] || row["Nội dung WO"]);

      var sameWo = Boolean(draftWo && rowWo && draftWo === rowWo);
      var sameLoc = Boolean(draftLoc && rowLoc && draftLoc === rowLoc);

      var shared = 0;
      if (draftTokens.length > 0 && rowWo) {
        for (var t = 0; t < draftTokens.length; t++) {
          if (rowWo.indexOf(draftTokens[t]) !== -1) shared += 1;
        }
      }
      var overlapRatio = draftTokens.length > 0 ? shared / draftTokens.length : 0;

      var level = null;
      var score = 0;

      if (sameWo && (sameLoc || !draftLoc || !rowLoc)) {
        level = "exact";
        score = 100;
      } else if (sameLoc && overlapRatio >= 0.5) {
        level = overlapRatio >= 0.85 ? "exact" : "similar";
        score = 80 + Math.round(overlapRatio * 10);
      } else if (sameLoc && !draftWo) {
        level = "similar";
        score = 60;
      } else if (shared >= 2 || (draftTokens.length === 1 && shared === 1)) {
        level = "similar";
        score = 40 + shared * 5;
      }

      if (level) {
        results.push({ level: level, score: score, row: row });
      }
    }

    results.sort(function (a, b) {
      return b.score - a.score;
    });

    var top = results.slice(0, 5).map(function (item) {
      return { level: item.level, row: item.row };
    });

    var hasExact = top.some(function (m) {
      return m.level === "exact";
    });

    return { exact: hasExact, matches: top };
  }

  return {
    normalizeVietnamese: normalizeVietnamese,
    tokenizeQuery: tokenizeQuery,
    normalizeDataset: normalizeDataset,
    filterRows: filterRows,
    paginateRows: paginateRows,
    getHighlightSegments: getHighlightSegments,
    suggestTasksForWo: suggestTasksForWo,
    suggestDocumentsForTask: suggestDocumentsForTask,
    composeWoDraft: composeWoDraft,
    composeDraftReply: composeDraftReply,
    findDuplicateTasks: findDuplicateTasks
  };
});
