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
   * Lấy giá trị cột trong row một cách linh hoạt (hỗ trợ cả A/C vs AC, TYPE A/C vs TYP AC...).
   */
  function getRowField(row, exactNames, normalizedAliases) {
    if (!row || typeof row !== "object") return "";
    if (Array.isArray(exactNames)) {
      for (var i = 0; i < exactNames.length; i++) {
        var val = row[exactNames[i]];
        if (val !== undefined && val !== null && String(val).trim() !== "") {
          return String(val).trim();
        }
      }
    }
    if (Array.isArray(normalizedAliases) && normalizedAliases.length > 0) {
      var keys = Object.keys(row);
      for (var k = 0; k < keys.length; k++) {
        var key = keys[k];
        var compact = normalizeVietnamese(key).replace(/[^a-z0-9]/g, "");
        if (normalizedAliases.indexOf(compact) !== -1) {
          var v = row[key];
          if (v !== undefined && v !== null && String(v).trim() !== "") {
            return String(v).trim();
          }
        }
      }
    }
    return "";
  }

  function getConfAcCode(row) {
    return getRowField(
      row,
      ["A/C", "AC", "A.C", "Tàu bay", "Aircraft"],
      ["ac", "taubay", "aircraft"]
    );
  }

  function getConfAcType(row) {
    return getRowField(
      row,
      ["TYPE A/C", "TYPE AC", "TYP A/C", "TYP AC", "TYPE", "Loại tàu bay"],
      ["typeac", "typac", "type", "loaitaubay"]
    );
  }

  function getTaskRowAc(row) {
    return getRowField(
      row,
      ["A/C", "AC", "TYPE A/C", "TYPE AC", "TYP A/C", "TYP AC"],
      ["ac", "typeac", "typac"]
    );
  }

  function stripAcPrefix(str) {
    return normalizeVietnamese(str)
      .replace(/^vn[-\s]?/, "")
      .replace(/[^a-z0-9]/g, "");
  }

  function isSameAcTail(acA, acB) {
    var normA = normalizeVietnamese(acA);
    var normB = normalizeVietnamese(acB);
    if (!normA || !normB) return false;
    if (normA === normB) return true;
    var bareA = stripAcPrefix(acA);
    var bareB = stripAcPrefix(acB);
    return bareA.length >= 3 && bareA === bareB;
  }

  function extractAircraftProfile(str) {
    var norm = normalizeVietnamese(str);
    var families = [];
    var re = /(a3\d{2}|a2\d{2}|b7\d{2}|atr\s?\d{2}|e1\d{2})/g;
    var m;
    while ((m = re.exec(norm)) !== null) {
      var fam = m[1].replace(/\s+/g, "");
      if (families.indexOf(fam) === -1) families.push(fam);
    }

    var engineVariant = "";
    if (/\bneo\b|251n|271n/.test(norm)) engineVariant = "neo";
    else if (/\bceo\b/.test(norm)) engineVariant = "ceo";

    var seriesVariant = "";
    var bMatch = norm.match(/b787[-\s]?(8|9|10)\b/);
    if (bMatch) {
      seriesVariant = bMatch[1];
    } else {
      var aMatch = norm.match(/a350[-\s]?(900|941|1000)\b/);
      if (aMatch) {
        seriesVariant = aMatch[1] === "1000" ? "1000" : "900";
      }
    }

    return {
      norm: norm,
      families: families,
      engineVariant: engineVariant,
      seriesVariant: seriesVariant
    };
  }

  function profilesCompatible(pA, pB) {
    if (!pA.families.length || !pB.families.length) return false;
    var shared = false;
    for (var i = 0; i < pA.families.length; i++) {
      if (pB.families.indexOf(pA.families[i]) !== -1) {
        shared = true;
        break;
      }
    }
    if (!shared) return false;
    if (pA.engineVariant && pB.engineVariant && pA.engineVariant !== pB.engineVariant) {
      return false;
    }
    if (pA.seriesVariant && pB.seriesVariant && pA.seriesVariant !== pB.seriesVariant) {
      return false;
    }
    return true;
  }

  /**
   * Đánh giá độ khớp dòng tàu bay giữa DATA TASK SEARCH (cột A/C / AC)
   * với thông tin từ DATA CONF (AC + TYP AC / TYPE A/C).
   * Trả về 0 nếu không cùng loại tàu bay (loại bỏ), > 0 nếu phù hợp.
   */
  function scoreAircraftMatch(rowAcRaw, targetTypeRaw, acCodeRaw, rowHayNorm) {
    var normRowAc = normalizeVietnamese(rowAcRaw);
    var normTarget = normalizeVietnamese(targetTypeRaw);
    var normAcCode = normalizeVietnamese(acCodeRaw);
    if (!normTarget && !normAcCode) return 1;

    var targetProfile = extractAircraftProfile(normTarget || normAcCode);

    if (normRowAc) {
      if (normRowAc === "all" || normRowAc === "common" || normRowAc === "chung") {
        return 1;
      }
      if (normAcCode && isSameAcTail(normRowAc, normAcCode)) {
        return 14;
      }

      var parts = normRowAc.split(/[,;/&]+/).map(function (s) {
        return s.trim();
      }).filter(Boolean);
      if (parts.length === 0) parts = [normRowAc];

      var best = 0;
      for (var i = 0; i < parts.length; i++) {
        var part = parts[i];
        if (normAcCode && isSameAcTail(part, normAcCode)) {
          best = Math.max(best, 14);
          continue;
        }
        if (normTarget && part === normTarget) {
          best = Math.max(best, 12);
          continue;
        }
        var partProfile = extractAircraftProfile(part);
        if (targetProfile.families.length > 0 && partProfile.families.length > 0) {
          if (profilesCompatible(partProfile, targetProfile)) {
            var closeText = normTarget && (part.indexOf(normTarget) !== -1 || normTarget.indexOf(part) !== -1);
            best = Math.max(best, closeText ? 9 : 7);
          }
        } else if (normTarget && (part.indexOf(normTarget) !== -1 || normTarget.indexOf(part) !== -1)) {
          best = Math.max(best, 8);
        }
      }
      return best;
    }

    // Dòng DATA TASK SEARCH để trống cột AC: kiểm tra xem nội dung/TASK có gắn dòng tàu khác không
    var hay = rowHayNorm || "";
    if (normTarget && hay.indexOf(normTarget) !== -1) return 5;
    var hayProfile = extractAircraftProfile(hay);
    if (hayProfile.families.length > 0) {
      return profilesCompatible(hayProfile, targetProfile) ? 4 : 0;
    }
    return 1;
  }

  /**
   * Gợi ý các mã TASK phù hợp nhất từ DATA TASK SEARCH dựa trên dòng tàu (TYP AC / TYPE A/C)
   * hoặc mã tàu bay (AC) và từ khóa trong Nội dụng WO / Vị trí.
   */
  function suggestTasksForWo(taskRows, typeAc, queryText, limit, acCode) {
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

    var scored = [];

    for (var i = 0; i < taskRows.length; i++) {
      var row = taskRows[i];
      if (!row || !row["TASK"]) continue;
      var rowAcRaw = getTaskRowAc(row);
      var haystack = normalizeVietnamese(
        (row["TYPE2"] || "") + " " + (row["CONTENT"] || "") + " " + (row["TASK"] || "") + " " + (row["CAT"] || "")
      );
      var acBoost = scoreAircraftMatch(rowAcRaw, typeAc, acCode, haystack);
      if ((typeAc || acCode) && acBoost === 0) continue;

      var kwScore = 0;
      for (var t = 0; t < tokens.length; t++) {
        if (haystack.indexOf(tokens[t]) !== -1) {
          kwScore += (normalizeVietnamese(row["TYPE2"]).indexOf(tokens[t]) !== -1 ? 3 : 1);
        }
      }
      if (kwScore > 0 || tokens.length === 0) {
        scored.push({ row: row, score: kwScore + acBoost });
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
   * Gợi ý đầy đủ các mã Tài liệu (AMM, CMM, DMC, SD, MNT-SOP...) từ cột TASK
   * trong bảng DATA TASK SEARCH, lọc theo mã AC / loại tàu bay (TYP AC / TYPE A/C) và từ khóa WO/Tài liệu.
   */
  function suggestDocumentsForTask(opts) {
    var taskRows = (opts && opts.taskRows) || [];
    var typeAc = String((opts && opts.typeAc) || "").trim();
    var acCode = String((opts && opts.acCode) || "").trim();
    var queryText = String((opts && opts.queryText) || "").trim();
    var docFilterText = String((opts && opts.docFilterText) || "").trim();
    var limit = Math.max(1, Number((opts && opts.limit) || 10));

    var combinedQuery = (queryText + " " + docFilterText).trim();
    var normDocFilter = normalizeVietnamese(docFilterText);
    var stopWords = {
      check: true, found: true, opened: true, closed: true, for: true,
      the: true, and: true, with: true, at: true, on: true, in: true,
      to: true, of: true, is: true, are: true, replaced: true, repaired: true
    };
    var tokens = tokenizeQuery(combinedQuery).filter(function (t) {
      return t.length >= 2 && !stopWords[t];
    });
    if (tokens.length === 0) {
      tokens = tokenizeQuery(combinedQuery);
    }

    var candidates = [];
    var seen = {};

    for (var i = 0; i < taskRows.length; i++) {
      var tr = taskRows[i];
      if (!tr || !tr["TASK"]) continue;

      var rowAcRaw = getTaskRowAc(tr);
      var taskCode = String(tr["TASK"] || "").trim();
      var contentStr = String(tr["CONTENT"] || "").trim();
      var type2Str = String(tr["TYPE2"] || "").trim();
      var catStr = String(tr["CAT"] || "").trim();

      var rowHay = normalizeVietnamese(taskCode + " " + contentStr + " " + type2Str + " " + catStr);
      var acBoost = scoreAircraftMatch(rowAcRaw, typeAc, acCode, rowHay);
      if ((typeAc || acCode) && acBoost === 0) {
        continue;
      }

      var normTask = normalizeVietnamese(taskCode);
      var kwScore = 0;

      for (var t = 0; t < tokens.length; t++) {
        var tok = tokens[t];
        if (normTask.indexOf(tok) !== -1) {
          kwScore += 5;
        } else if (normalizeVietnamese(type2Str).indexOf(tok) !== -1) {
          kwScore += 4;
        } else if (rowHay.indexOf(tok) !== -1) {
          kwScore += 2;
        }
      }

      if (normDocFilter) {
        if (normTask.indexOf(normDocFilter) !== -1) {
          kwScore += 12;
        } else if (rowHay.indexOf(normDocFilter) !== -1) {
          kwScore += 6;
        }
      }

      // Nếu người dùng đã gõ từ khóa mà dòng không khớp từ nào thì bỏ qua
      if (tokens.length > 0 && kwScore === 0) continue;

      var dedupeKey = taskCode.toLowerCase();
      if (seen[dedupeKey]) continue;
      seen[dedupeKey] = true;

      var isCmm = /\bcmm\b/i.test(taskCode) || /\bcmm\b/i.test(contentStr);
      candidates.push({
        source: isCmm ? "CMM" : "TASK",
        code: taskCode,
        ac: rowAcRaw,
        label: (rowAcRaw ? rowAcRaw + " • " : "") + (type2Str ? "[" + type2Str + "] " : "") + contentStr,
        score: kwScore + acBoost
      });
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

  /**
   * Gộp danh sách chip gợi ý mặc định với các giá trị đã từng nhập (từ Google Sheet & trình duyệt),
   * loại bỏ trùng lặp không phân biệt hoa thường.
   */
  function mergeSuggestionChips(defaults, sheetValues, localValues, maxCount) {
    var result = [];
    var seen = {};
    var limit = Math.max(1, Number(maxCount) || 12);

    function addList(arr) {
      if (!Array.isArray(arr)) return;
      for (var i = 0; i < arr.length; i++) {
        var raw = String(arr[i] || "").trim();
        if (!raw || raw === "___" || raw.length > 40) continue;
        var key = normalizeVietnamese(raw);
        if (!key || seen[key]) continue;
        seen[key] = true;
        result.push(raw);
        if (result.length >= limit) return;
      }
    }

    addList(defaults);
    if (result.length < limit) addList(localValues);
    if (result.length < limit) addList(sheetValues);
    return result;
  }

  /**
   * Tìm dòng cấu hình trong DATA CONF dựa trên mã AC (hỗ trợ cả cột A/C hoặc AC, có hoặc không tiền tố VN-).
   */
  function findAircraftInConf(confRows, acInput) {
    var norm = normalizeVietnamese(acInput);
    if (!norm || !Array.isArray(confRows) || confRows.length === 0) return null;
    for (var i = 0; i < confRows.length; i++) {
      var code = getConfAcCode(confRows[i]);
      if (code && normalizeVietnamese(code) === norm) {
        return confRows[i];
      }
    }
    var strippedInput = stripAcPrefix(acInput);
    if (strippedInput.length >= 3) {
      for (var j = 0; j < confRows.length; j++) {
        var code2 = getConfAcCode(confRows[j]);
        if (code2 && stripAcPrefix(code2) === strippedInput) {
          return confRows[j];
        }
      }
    }
    return null;
  }

  /**
   * Suy ra dòng tàu bay (TYP AC / TYPE A/C) từ DATA CONF hoặc từ chuỗi nhập trực tiếp (vd: A350, A321 NEO).
   */
  function detectAircraftTypeForInput(confRows, acInput) {
    var rawInput = String(acInput || "").trim();
    var confRow = findAircraftInConf(confRows, rawInput);
    if (confRow) {
      return {
        confRow: confRow,
        acCode: getConfAcCode(confRow) || rawInput,
        typeAc: getConfAcType(confRow)
      };
    }

    var normInput = normalizeVietnamese(rawInput);
    if (normInput && Array.isArray(confRows)) {
      for (var i = 0; i < confRows.length; i++) {
        var t = getConfAcType(confRows[i]);
        if (t && normalizeVietnamese(t) === normInput) {
          return { confRow: null, acCode: rawInput, typeAc: t };
        }
      }
    }

    var knownMatch = rawInput.match(/^(A3[0-9]{2}|A2[0-9]{2}|B7[0-9]{2}|ATR\s?72)(?:[\s-]*[A-Z0-9]+)?$/i);
    return {
      confRow: null,
      acCode: rawInput,
      typeAc: knownMatch ? rawInput.toUpperCase() : ""
    };
  }

  /**
   * Lọc nhanh danh sách tàu bay (AC / A/C) từ DATA CONF theo mã AC, TYP AC / TYPE A/C hoặc MSN.
   * Ưu tiên các tàu bắt đầu bằng chuỗi đang gõ.
   */
  function filterAircraftOptions(confRows, queryText, limit) {
    if (!Array.isArray(confRows) || confRows.length === 0) return [];
    var normQ = normalizeVietnamese(queryText);
    var maxItems = Math.max(1, Number(limit) || 15);
    var seen = {};
    var prefixMatches = [];
    var otherMatches = [];

    for (var i = 0; i < confRows.length; i++) {
      var r = confRows[i];
      if (!r) continue;
      var ac = getConfAcCode(r);
      if (!ac) continue;
      var key = ac.toUpperCase();
      if (seen[key]) continue;
      seen[key] = true;

      var normAc = normalizeVietnamese(ac);
      var typeStr = getConfAcType(r);
      var msnStr = getRowField(r, ["MSN"], ["msn"]);
      var hay = normalizeVietnamese(ac + " " + typeStr + " " + msnStr);

      if (!normQ) {
        prefixMatches.push(r);
      } else if (normAc.indexOf(normQ) === 0 || stripAcPrefix(ac).indexOf(stripAcPrefix(queryText)) === 0) {
        prefixMatches.push(r);
      } else if (hay.indexOf(normQ) !== -1) {
        otherMatches.push(r);
      }
    }

    return prefixMatches.concat(otherMatches).slice(0, maxItems);
  }

  /**
   * Trích xuất lịch sử các trường đã nhập từ danh sách "creat task" trên Google Sheet
   * (mới nhất đứng trước) để gợi ý lại cho cả nhóm.
   */
  function extractCreatedTaskHistory(ctRows) {
    var workTypes = [];
    var locations = [];
    var revs = [];
    var items = [];
    var conditions = [];

    if (!Array.isArray(ctRows)) {
      return { workTypes: workTypes, locations: locations, revs: revs, items: items, conditions: conditions };
    }

    for (var i = ctRows.length - 1; i >= 0; i--) {
      var r = ctRows[i];
      if (!r) continue;

      var wt = String(r["Loại công việc"] || "").trim();
      if (wt) workTypes.push(wt);

      var loc = String(r["Vị trí"] || "").trim();
      if (loc) locations.push(loc);

      var reply = String(r["Nội dung trả lời"] || "").trim();
      var revMatch = reply.match(/\bREV\s+([A-Za-z0-9.\-_]+)/i);
      if (revMatch && revMatch[1] && revMatch[1] !== "___") {
        revs.push(revMatch[1]);
      }

      var wo = String(r["Nội dụng WO"] || r["Nội dung WO"] || "").trim();
      if (wo && loc && /^check\s+found\s+/i.test(wo)) {
        var rest = wo.replace(/^check\s+found\s+/i, "").trim();
        var normRest = normalizeVietnamese(rest);
        var normLoc = normalizeVietnamese(loc);
        var locPos = normRest.indexOf(normLoc);
        if (locPos !== -1) {
          var before = rest.slice(0, locPos).trim();
          var after = rest.slice(locPos + loc.length).trim();
          if (before) items.push(before);
          if (after) conditions.push(after);
        }
      }
    }

    return {
      workTypes: workTypes,
      locations: locations,
      revs: revs,
      items: items,
      conditions: conditions
    };
  }

  function getPnRowAc(row) {
    return getRowField(
      row,
      ["A/C type", "A/C TYPE", "AC type", "AC TYPE", "TYPE A/C", "TYPE AC", "TYP A/C", "TYP AC", "A/C", "AC", "MODEL", "AIRCRAFT", "Tàu bay", "Dòng tàu bay", "Loại tàu bay"],
      ["actype", "ac", "typeac", "typac", "model", "aircraft", "taubay", "dongtaubay", "loaitaubay"]
    );
  }

  function extractConfEquipSpecs(confRow) {
    if (!confRow || typeof confRow !== "object") {
      return { acCode: "", typeAc: "", msn: "", items: [] };
    }
    var acCode = getConfAcCode(confRow);
    var typeAc = getConfAcType(confRow);
    var msn = getRowField(confRow, ["MSN"], ["msn"]);
    var skipNorms = {
      _row: true,
      id: true,
      ac: true,
      taubay: true,
      aircraft: true,
      typeac: true,
      typac: true,
      type: true,
      loaitaubay: true,
      msn: true
    };
    var items = [];
    var keys = Object.keys(confRow);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      var compact = normalizeVietnamese(k).replace(/[^a-z0-9]/g, "");
      if (!compact || skipNorms[compact]) continue;
      var val = String(confRow[k] == null ? "" : confRow[k]).trim();
      if (!val || /^(n\/?a|-|—|none)$/i.test(val)) continue;
      items.push({ key: k, label: k, value: val });
    }
    return {
      acCode: acCode,
      typeAc: typeAc,
      msn: msn,
      items: items
    };
  }

  /**
   * Lọc danh sách DATA PN theo mã tàu bay / loại máy bay (từ DATA CONF).
   * Sắp xếp ưu tiên các dòng khớp chính xác tàu bay / dòng tàu lên trước.
   */
  function filterPnRowsByAircraft(rows, visibleHeaders, typeAc, acCode) {
    if (!Array.isArray(rows) || rows.length === 0) return [];
    if (!typeAc && !acCode) return rows.slice();

    var headersList = Array.isArray(visibleHeaders) ? visibleHeaders : [];
    var scored = [];

    for (var i = 0; i < rows.length; i++) {
      var row = rows[i];
      if (!row || typeof row !== "object") continue;
      var rowAcRaw = getPnRowAc(row);
      var combined = "";
      if (headersList.length > 0) {
        for (var c = 0; c < headersList.length; c++) {
          combined += " " + (row[headersList[c]] || "");
        }
      } else {
        var rKeys = Object.keys(row);
        for (var k = 0; k < rKeys.length; k++) {
          if (rKeys[k] !== "_row") combined += " " + (row[rKeys[k]] || "");
        }
      }
      var score = scoreAircraftMatch(rowAcRaw, typeAc, acCode, normalizeVietnamese(combined));
      if (score > 0) {
        scored.push({ row: row, score: score, idx: i });
      }
    }

    scored.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return a.idx - b.idx;
    });

    return scored.map(function (item) {
      return item.row;
    });
  }

  /**
   * Mở rộng từ khóa tiếng Việt -> thuật ngữ hàng không tiếng Anh để Mini-RAG tìm trúng task/P/N
   * ngay cả khi người dùng chat hoàn toàn bằng tiếng Việt còn dữ liệu gốc là tiếng Anh.
   */
  function expandChatKeywords(normQuery, keywords) {
    var synonymGroups = [
      { triggers: ["ghe", "choghe", "ngoi"], terms: ["seat", "cushion", "pax", "dress cover"] },
      { triggers: ["boc", "voghe", "aoghe"], terms: ["cover", "dress cover", "cushion"] },
      { triggers: ["khoa", "chot", "cai"], terms: ["buckle", "latch", "lock", "catch", "striker"] },
      { triggers: ["day", "dayantoan", "antoan"], terms: ["belt", "seatbelt", "seat belt", "buckle", "restraint"] },
      { triggers: ["tayvin", "tuatay", "gactay", "tay"], terms: ["armrest", "armcap", "arm cap"] },
      { triggers: ["ban", "banan", "khay"], terms: ["table", "tray", "tray table"] },
      { triggers: ["nga", "ngaghe", "bat", "ket"], terms: ["recline", "actuator", "cable", "control"] },
      { triggers: ["goidau", "tua", "lung"], terms: ["headrest", "backrest", "recline"] },
      { triggers: ["rem", "man"], terms: ["curtain", "track", "hook", "tieback"] },
      { triggers: ["tham", "san"], terms: ["carpet", "floor"] },
      { triggers: ["den", "bong", "chieusang"], terms: ["light", "lamp", "reading", "led", "ballast", "psu"] },
      { triggers: ["vesinh", "nhavesinh", "toilet", "boncau", "bonrua"], terms: ["lavatory", "lav", "toilet", "faucet", "flush", "sink"] },
      { triggers: ["bep", "tubep", "lo", "xe"], terms: ["galley", "oven", "cart", "trolley", "brew", "water"] },
      { triggers: ["aophao", "phao"], terms: ["life vest", "lifevest", "vest"] },
      { triggers: ["hanhly", "hoc", "bin", "ngan"], terms: ["bin", "stowage", "overhead", "ohsc", "hinge"] },
      { triggers: ["manhinh", "tivi", "giac", "ocam", "sac", "usb"], terms: ["ife", "screen", "monitor", "video", "handset", "usb", "empower", "outlet", "jack"] },
      { triggers: ["cuaso", "cua", "tamche"], terms: ["window", "shade", "door"] },
      { triggers: ["bienbao", "nhan", "tem", "chu"], terms: ["placard", "sign", "marking"] },
      { triggers: ["gattan", "tanthuoc"], terms: ["ash tray", "ashtray"] },
      { triggers: ["tuigiuong", "tui", "tapchi"], terms: ["pocket", "literature"] },
      { triggers: ["thay", "thaythe"], terms: ["replace", "replacement", "install"] },
      { triggers: ["kiemtra", "ktra", "xem"], terms: ["check", "inspect", "inspection", "test"] },
      { triggers: ["sua", "suachua", "chinh"], terms: ["repair", "adjust", "reset"] },
      { triggers: ["hong", "rach", "gay", "vo", "nut", "bung", "long", "mat"], terms: ["broken", "torn", "damaged", "cracked", "loose", "missing", "inop", "worn"] }
    ];

    var expanded = [];
    var seen = {};
    var compactQuery = String(normQuery || "").replace(/\s+/g, "");

    for (var i = 0; i < synonymGroups.length; i++) {
      var grp = synonymGroups[i];
      var hit = false;
      for (var t = 0; t < grp.triggers.length; t++) {
        var trig = grp.triggers[t];
        if (keywords.indexOf(trig) !== -1 || compactQuery.indexOf(trig) !== -1) {
          hit = true;
          break;
        }
      }
      if (hit) {
        for (var s = 0; s < grp.terms.length; s++) {
          var term = grp.terms[s];
          if (!seen[term]) {
            seen[term] = true;
            expanded.push(term);
          }
        }
      }
    }
    return expanded;
  }

  /**
   * Trích xuất Top dữ liệu liên quan nhất (Mini-RAG cục bộ) từ 4 bảng dữ liệu
   * để gửi kèm cho Trợ lý AI Gemini mà không làm nặng payload hay vượt quota Free Tier.
   */
  function buildAiChatContext(opts) {
    var query = String((opts && opts.query) || "").trim();
    var taskRows = Array.isArray(opts && opts.taskRows) ? opts.taskRows : [];
    var pnRows = Array.isArray(opts && opts.pnRows) ? opts.pnRows : [];
    var confRows = Array.isArray(opts && opts.confRows) ? opts.confRows : [];
    var ctRows = Array.isArray(opts && opts.ctRows) ? opts.ctRows : [];
    var fallbackAcCode = String((opts && opts.fallbackAcCode) || "").trim();

    var stopWords = {
      tao: true, wo: true, tim: true, kiem: true, tra: true, cho: true, tau: true,
      bay: true, may: true, viet: true, cau: true, loi: true, giup: true, toi: true,
      la: true, gi: true, co: true, khong: true, voi: true, cua: true, va: true,
      theo: true, trong: true, o: true, tai: true, bi: true, da: true, dang: true,
      check: true, found: true, satis: true, iaw: true, rev: true, task: true,
      pn: true, noi: true, dung: true, soan: true, giup: true, nhap: true, phan: true,
      lien: true, quan: true, goi: true, y: true, ve: true, gi: true, nao: true,
      nhung: true, thong: true, tin: true, du: true, lieu: true, trong: true, bang: true
    };

    var normQuery = normalizeVietnamese(query);
    var rawTokens = tokenizeQuery(query);
    var keywords = rawTokens.filter(function (t) {
      return t.length >= 2 && !stopWords[t];
    });

    // 1. Dò mã tàu bay hoặc dòng tàu bay trong câu hỏi (kể cả nhớ lại tàu ở câu trước khi hỏi tiếp)
    var matchedAircraft = [];
    var detectedType = "";
    var detectedAcCode = "";
    var matchedConfRows = [];
    var seenAc = {};

    for (var i = 0; i < confRows.length; i++) {
      var cr = confRows[i];
      var code = getConfAcCode(cr);
      if (!code) continue;
      var bare = stripAcPrefix(code);
      var hitExact = false;
      for (var t = 0; t < rawTokens.length; t++) {
        var tokBare = stripAcPrefix(rawTokens[t]);
        if (tokBare.length >= 3 && tokBare === bare) {
          hitExact = true;
          break;
        }
      }
      if (hitExact && !seenAc[code.toUpperCase()]) {
        seenAc[code.toUpperCase()] = true;
        matchedConfRows.push(cr);
        matchedAircraft.push(compactRowCopy(cr));
        if (!detectedAcCode) detectedAcCode = code;
        if (!detectedType) detectedType = getConfAcType(cr);
      }
    }

    if (!detectedAcCode && fallbackAcCode) {
      var fbBare = stripAcPrefix(fallbackAcCode);
      for (var f = 0; f < confRows.length; f++) {
        var fcr = confRows[f];
        var fCode = getConfAcCode(fcr);
        if (fCode && stripAcPrefix(fCode) === fbBare) {
          seenAc[fCode.toUpperCase()] = true;
          matchedConfRows.push(fcr);
          matchedAircraft.push(compactRowCopy(fcr));
          detectedAcCode = fCode;
          detectedType = getConfAcType(fcr);
          break;
        }
      }
      if (!detectedAcCode) detectedAcCode = fallbackAcCode;
    }

    if (!detectedType) {
      var famMatch = normQuery.match(/\b(a\s*3\d{2}(?:\s*(?:neo|ceo|-\w+))?|b\s*7\d{2}(?:-\d+)?|atr\s*\d{2})\b/i);
      if (famMatch) {
        detectedType = famMatch[1].replace(/\s+/g, "").toUpperCase();
        for (var j = 0; j < confRows.length && matchedAircraft.length < 4; j++) {
          var cr2 = confRows[j];
          var ac2 = getConfAcCode(cr2);
          if (ac2 && !seenAc[ac2.toUpperCase()] && scoreAircraftMatch(getConfAcType(cr2), detectedType, "", "") > 0) {
            seenAc[ac2.toUpperCase()] = true;
            matchedConfRows.push(cr2);
            matchedAircraft.push(compactRowCopy(cr2));
          }
        }
      }
    }

    var searchKeywords = keywords.filter(function (kw) {
      if (detectedAcCode && stripAcPrefix(kw) === stripAcPrefix(detectedAcCode)) return false;
      if (detectedType && normalizeVietnamese(detectedType).indexOf(kw) !== -1) return false;
      return true;
    });
    var synonymTerms = expandChatKeywords(normQuery, searchKeywords);

    // Từ khóa thông số trang thiết bị của tàu đang tra (vd: model ghế, IFE, thảm, rèm từ DATA CONF)
    var confEquipTokens = [];
    if (matchedConfRows.length > 0) {
      var specs = extractConfEquipSpecs(matchedConfRows[0]);
      for (var sp = 0; sp < specs.items.length; sp++) {
        var spToks = tokenizeQuery(specs.items[sp].value);
        for (var st = 0; st < spToks.length; st++) {
          if (spToks[st].length >= 3 && confEquipTokens.indexOf(spToks[st]) === -1) {
            confEquipTokens.push(spToks[st]);
          }
        }
      }
    }

    // 2. Top DATA TASK SEARCH (quét toàn bộ cột, hỗ trợ đồng nghĩa Việt -> Anh + fallback thông minh)
    var strictTasks = [];
    var acOnlyTasks = [];
    var crossAircraftTasks = [];

    for (var k = 0; k < taskRows.length; k++) {
      var tr = taskRows[k];
      if (!tr || typeof tr !== "object") continue;
      var rowAc = getTaskRowAc(tr);
      var cleanTask = compactRowCopy(tr);
      var hay = normalizeVietnamese(
        Object.keys(cleanTask).map(function (key) { return cleanTask[key]; }).join(" ")
      );
      var normTaskCode = normalizeVietnamese(tr["TASK"] || "");
      var acBoost = (detectedType || detectedAcCode)
        ? scoreAircraftMatch(rowAc, detectedType, detectedAcCode, hay)
        : 1;

      var kwScore = 0;
      for (var w = 0; w < searchKeywords.length; w++) {
        if (hay.indexOf(searchKeywords[w]) !== -1) {
          kwScore += normTaskCode.indexOf(searchKeywords[w]) !== -1 ? 6 : 4;
        }
      }
      var synScore = 0;
      for (var sy = 0; sy < synonymTerms.length; sy++) {
        if (hay.indexOf(synonymTerms[sy]) !== -1) {
          synScore += 3;
        }
      }
      var totalKwScore = kwScore + synScore;

      if (acBoost > 0) {
        if (totalKwScore > 0) {
          strictTasks.push({ row: cleanTask, score: totalKwScore + acBoost });
        } else if (detectedType || detectedAcCode) {
          acOnlyTasks.push({ row: cleanTask, score: acBoost });
        }
      } else if (totalKwScore >= 4) {
        crossAircraftTasks.push({ row: cleanTask, score: totalKwScore });
      }
    }

    strictTasks.sort(function (a, b) { return b.score - a.score; });
    acOnlyTasks.sort(function (a, b) { return b.score - a.score; });
    crossAircraftTasks.sort(function (a, b) { return b.score - a.score; });

    var finalTaskRows = strictTasks.slice(0, 10).map(function (x) { return x.row; });
    if (finalTaskRows.length < 4 && acOnlyTasks.length > 0) {
      for (var at = 0; at < acOnlyTasks.length && finalTaskRows.length < 8; at++) {
        if (finalTaskRows.indexOf(acOnlyTasks[at].row) === -1) finalTaskRows.push(acOnlyTasks[at].row);
      }
    }
    if (finalTaskRows.length === 0 && crossAircraftTasks.length > 0) {
      finalTaskRows = crossAircraftTasks.slice(0, 6).map(function (x) { return x.row; });
    }

    // 3. Top search pn (hỗ trợ đồng nghĩa Việt -> Anh + thông số thiết bị từ DATA CONF)
    var strictParts = [];
    var acOnlyParts = [];
    var crossParts = [];

    for (var p = 0; p < pnRows.length; p++) {
      var pr = pnRows[p];
      if (!pr || typeof pr !== "object") continue;
      var pAc = getPnRowAc(pr);
      var pClean = compactRowCopy(pr);
      var pHay = normalizeVietnamese(Object.keys(pClean).map(function (key) { return pClean[key]; }).join(" "));
      var pAcBoost = (detectedType || detectedAcCode)
        ? scoreAircraftMatch(pAc, detectedType, detectedAcCode, pHay)
        : 1;

      var pScore = 0;
      for (var pw = 0; pw < searchKeywords.length; pw++) {
        if (pHay.indexOf(searchKeywords[pw]) !== -1) pScore += 4;
      }
      for (var psy = 0; psy < synonymTerms.length; psy++) {
        if (pHay.indexOf(synonymTerms[psy]) !== -1) pScore += 3;
      }
      var equipBoost = 0;
      for (var eq = 0; eq < confEquipTokens.length; eq++) {
        if (pHay.indexOf(confEquipTokens[eq]) !== -1) equipBoost += 1;
      }

      if (pAcBoost > 0) {
        if (pScore > 0) {
          strictParts.push({ row: pClean, score: pScore + pAcBoost + Math.min(3, equipBoost) });
        } else if (detectedType || detectedAcCode) {
          acOnlyParts.push({ row: pClean, score: pAcBoost + Math.min(3, equipBoost) });
        }
      } else if (pScore >= 4) {
        crossParts.push({ row: pClean, score: pScore });
      }
    }

    strictParts.sort(function (a, b) { return b.score - a.score; });
    acOnlyParts.sort(function (a, b) { return b.score - a.score; });
    crossParts.sort(function (a, b) { return b.score - a.score; });

    var finalPartRows = strictParts.slice(0, 8).map(function (x) { return x.row; });
    if (finalPartRows.length < 3 && acOnlyParts.length > 0) {
      for (var ap = 0; ap < acOnlyParts.length && finalPartRows.length < 6; ap++) {
        if (finalPartRows.indexOf(acOnlyParts[ap].row) === -1) finalPartRows.push(acOnlyParts[ap].row);
      }
    }
    if (finalPartRows.length === 0 && crossParts.length > 0) {
      finalPartRows = crossParts.slice(0, 5).map(function (x) { return x.row; });
    }

    // 4. Task đã tạo gần đây (creat task) — quét toàn bộ cột kể cả Nội dung trả lời & REV
    var scoredCt = [];
    for (var c = ctRows.length - 1; c >= 0; c--) {
      var ct = ctRows[c];
      if (!ct || typeof ct !== "object") continue;
      var ctAc = String(ct["AC"] || ct["A/C"] || "").trim();
      var ctHay = normalizeVietnamese(
        ctAc + " " + (ct["Tài liệu"] || "") + " " + (ct["Loại công việc"] || "") + " " +
        (ct["Vị trí"] || "") + " " + (ct["Nội dụng WO"] || ct["Nội dung WO"] || "") + " " +
        (ct["Nội dung trả lời"] || "") + " " + (ct["PIC"] || "")
      );
      var cScore = 0;
      if (detectedAcCode && isSameAcTail(ctAc, detectedAcCode)) cScore += 6;
      for (var cw = 0; cw < searchKeywords.length; cw++) {
        if (ctHay.indexOf(searchKeywords[cw]) !== -1) cScore += 3;
      }
      for (var csy = 0; csy < synonymTerms.length; csy++) {
        if (ctHay.indexOf(synonymTerms[csy]) !== -1) cScore += 2;
      }
      if (cScore > 0 || scoredCt.length < 4) {
        scoredCt.push({
          row: {
            ac: ctAc,
            doc: truncateCellText(ct["Tài liệu"], 80),
            workType: truncateCellText(ct["Loại công việc"], 40),
            location: truncateCellText(ct["Vị trí"], 60),
            wo: truncateCellText(ct["Nội dụng WO"] || ct["Nội dung WO"], 200),
            reply: truncateCellText(ct["Nội dung trả lời"], 200)
          },
          score: cScore,
          recency: c
        });
      }
    }
    scoredCt.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return b.recency - a.recency;
    });

    var ctHist = extractCreatedTaskHistory(ctRows);

    return {
      detectedAcCode: detectedAcCode,
      detectedType: detectedType,
      matchedAircraft: matchedAircraft.slice(0, 4),
      tasks: finalTaskRows,
      parts: finalPartRows,
      recentCreatedTasks: scoredCt.slice(0, 6).map(function (x) { return x.row; }),
      historyHints: {
        workTypes: ctHist.workTypes.slice(0, 8),
        revs: ctHist.revs.slice(0, 8)
      }
    };
  }

  function truncateCellText(value, maxLen) {
    var str = String(value == null ? "" : value).replace(/\s+/g, " ").trim();
    if (!maxLen || str.length <= maxLen) return str;
    return str.slice(0, maxLen - 1) + "…";
  }

  function compactRowCopy(row) {
    var out = {};
    if (!row || typeof row !== "object") return out;
    var keys = Object.keys(row);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (k === "_row") continue;
      var comp = normalizeVietnamese(k).replace(/[^a-z0-9]/g, "");
      if (comp === "id" || comp === "docref" || comp.indexOf("issueseat") !== -1) continue;
      var v = truncateCellText(row[k], 160);
      if (v) out[k] = v;
    }
    return out;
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
    findDuplicateTasks: findDuplicateTasks,
    mergeSuggestionChips: mergeSuggestionChips,
    extractCreatedTaskHistory: extractCreatedTaskHistory,
    getConfAcCode: getConfAcCode,
    getConfAcType: getConfAcType,
    getTaskRowAc: getTaskRowAc,
    getPnRowAc: getPnRowAc,
    extractConfEquipSpecs: extractConfEquipSpecs,
    filterPnRowsByAircraft: filterPnRowsByAircraft,
    buildAiChatContext: buildAiChatContext,
    findAircraftInConf: findAircraftInConf,
    detectAircraftTypeForInput: detectAircraftTypeForInput,
    filterAircraftOptions: filterAircraftOptions
  };
});
