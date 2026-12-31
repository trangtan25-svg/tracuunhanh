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
   * Mở rộng từ khóa HAI CHIỀU (Việt <-> Anh + viết tắt hàng không) để Mini-RAG tìm trúng
   * cả dòng tiếng Anh lẫn dòng tiếng Việt trong DATA TASK SEARCH và search pn.
   */
  function expandChatKeywords(normQuery, keywords) {
    var synonymGroups = [
      { triggers: ["ghey", "hangy", "khoangy", "yclass", "yc", "economy"], terms: ["y class", "y/c", "economy", "ey", "y seat", "seat y", "pax seat", "ghe y", "hang y"] },
      { triggers: ["ghec", "hangc", "khoangc", "cclass", "cc", "thuonggia", "business"], terms: ["c class", "c/c", "business", "bc", "c seat", "seat c", "ghe c", "hang c"] },
      { triggers: ["ghe", "choghe", "ngoi", "seat", "pax"], terms: ["seat", "cushion", "pax", "dress cover", "att seat", "ghe", "dem ghe"] },
      { triggers: ["dem", "demghe", "nem", "cushion"], terms: ["cushion", "foam", "bottom", "backrest", "dem", "ghe"] },
      { triggers: ["boc", "voghe", "aoghe", "cover", "dress"], terms: ["cover", "dress cover", "cushion", "boc ghe", "ao ghe", "vo ghe"] },
      { triggers: ["khoa", "chot", "cai", "buckle", "latch"], terms: ["buckle", "latch", "lock", "catch", "striker", "khoa", "chot"] },
      { triggers: ["day", "dayantoan", "antoan", "belt", "seatbelt"], terms: ["belt", "seatbelt", "seat belt", "buckle", "restraint", "day an toan", "day dai"] },
      { triggers: ["tayvin", "tuatay", "gactay", "tay", "armrest", "armcap"], terms: ["armrest", "armcap", "arm cap", "tay vin", "tua tay"] },
      { triggers: ["gacchan", "chan", "dechan", "footrest", "legrest"], terms: ["footrest", "legrest", "foot rest", "leg rest", "gac chan"] },
      { triggers: ["ban", "banan", "khay", "table", "tray"], terms: ["table", "tray", "tray table", "ban an", "khay"] },
      { triggers: ["nga", "ngaghe", "bat", "ket", "recline", "actuator"], terms: ["recline", "actuator", "cable", "control", "nga ghe"] },
      { triggers: ["goidau", "tua", "lung", "headrest", "backrest"], terms: ["headrest", "backrest", "recline", "goi dau", "tua lung"] },
      { triggers: ["rem", "man", "curtain"], terms: ["curtain", "track", "hook", "tieback", "rem"] },
      { triggers: ["tham", "san", "carpet", "floor"], terms: ["carpet", "floor", "tham", "san"] },
      { triggers: ["den", "bong", "chieusang", "light", "lamp", "reading"], terms: ["light", "lamp", "reading", "led", "ballast", "psu", "den"] },
      { triggers: ["nhavesinh", "toilet", "boncau", "bonrua", "lavatory", "lav"], terms: ["lavatory", "lav", "toilet", "faucet", "flush", "sink", "ve sinh", "bon cau"] },
      { triggers: ["bep", "tubep", "lo", "xe", "galley", "oven", "cart", "trolley"], terms: ["galley", "oven", "cart", "trolley", "brew", "water", "bep", "lo nuong"] },
      { triggers: ["aophao", "phao", "vest", "lifevest"], terms: ["life vest", "lifevest", "vest", "ao phao"] },
      { triggers: ["hanhly", "hoc", "bin", "ngan", "overhead", "ohsc", "stowage"], terms: ["bin", "stowage", "overhead", "ohsc", "hinge", "hoc hanh ly"] },
      { triggers: ["manhinh", "tivi", "giac", "ocam", "sac", "usb", "ife", "monitor", "empower"], terms: ["ife", "screen", "monitor", "video", "handset", "usb", "empower", "outlet", "jack", "man hinh", "o cam"] },
      { triggers: ["cuaso", "cua", "tamche", "window", "shade", "door"], terms: ["window", "shade", "door", "cua so", "cua"] },
      { triggers: ["bienbao", "nhan", "tem", "chu", "placard"], terms: ["placard", "sign", "marking", "bien bao", "nhan"] },
      { triggers: ["gattan", "tanthuoc", "ashtray"], terms: ["ash tray", "ashtray", "gat tan"] },
      { triggers: ["tuigiuong", "tui", "tapchi", "pocket"], terms: ["pocket", "literature", "tui"] },
      { triggers: ["binhchuachay", "chuachay", "cuuhoa", "halon", "extinguisher"], terms: ["extinguisher", "halon", "fire", "binh chua chay", "cuu hoa"] },
      { triggers: ["matna", "oxy", "duongkhi", "oxygen", "mask"], terms: ["oxygen", "mask", "o2", "psu", "mat na", "oxy"] },
      { triggers: ["nutgoi", "goitiepvien", "nut", "call"], terms: ["call", "attnd", "psu", "fap", "nut goi"] },
      { triggers: ["bangdieukhien", "fap", "ptp", "camung"], terms: ["fap", "panel", "ptp", "cids", "man hinh"] },
      { triggers: ["noi", "noiembe", "embe", "basinet", "bassinet", "cot"], terms: ["bassinet", "cot", "infant", "noi"] },
      { triggers: ["thungrac", "rac", "waste", "trash"], terms: ["waste", "trash", "disposal", "thung rac"] },
      { triggers: ["guong", "kinh", "mirror"], terms: ["mirror", "glass", "guong"] },
      { triggers: ["voinuoc", "voirua", "nuocnong", "faucet"], terms: ["faucet", "tap", "heater", "water", "voi nuoc"] },
      { triggers: ["buathoathiem", "bua", "axe"], terms: ["crash axe", "axe", "bua"] },
      { triggers: ["loa", "micro", "megaphone", "handset"], terms: ["megaphone", "handset", "pa", "loa"] },
      { triggers: ["thoat", "truot", "raft", "slide"], terms: ["slide", "raft", "escape", "thoat hiem"] },
      { triggers: ["vachngan", "vach", "partition", "bulkhead"], terms: ["partition", "bulkhead", "divider", "vach"] },
      { triggers: ["socuu", "yte", "thuoc", "fak", "emk"], terms: ["fak", "first aid", "emk", "medical kit", "upk", "so cuu", "y te"] },
      { triggers: ["thay", "thaythe", "replace", "rpl", "install"], terms: ["replace", "replacement", "rpl", "install", "thay", "thay the"] },
      { triggers: ["kiemtra", "ktra", "xem", "check", "inspect", "tst"], terms: ["check", "inspect", "inspection", "test", "chk", "kiem tra"] },
      { triggers: ["sua", "suachua", "chinh", "adjust", "repair"], terms: ["adjust", "adjustment", "adj", "repair", "reset", "sua", "chinh"] },
      { triggers: ["vesinh", "lamsach", "clean"], terms: ["clean", "cleaning", "lavatory", "ve sinh", "lam sach"] },
      { triggers: ["hoachat", "keo", "dungmoi", "son", "tay", "boitron", "chemical", "glue", "adhesive", "solvent", "sealant", "grease", "lubricant", "paint", "cleaner"], terms: ["hoa chat", "keo", "dung moi", "tay", "boi tron", "adhesive", "solvent", "sealant", "grease", "lubricant", "paint", "cleaner", "3m", "ec-1300", "mek", "isopropyl"] },
      { triggers: ["hong", "rach", "gay", "vo", "nut", "bung", "long", "mat", "broken", "torn", "damaged"], terms: ["broken", "torn", "damaged", "cracked", "loose", "missing", "inop", "worn", "hong", "rach"] }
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

  function hasWholeToken(haystackNorm, token) {
    if (!haystackNorm || !token) return false;
    var escaped = token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    var re = new RegExp("(^|[^a-z0-9])" + escaped + "([^a-z0-9]|$)");
    return re.test(haystackNorm);
  }

  /**
   * Trích xuất Top dữ liệu liên quan nhất (Mini-RAG cục bộ) từ 4 bảng dữ liệu
   * với lọc nghiêm ngặt theo tàu bay & từ khóa (không trộn tàu khác, không nhồi dữ liệu nhiễu).
   */
  function buildAiChatContext(opts) {
    var query = String((opts && opts.query) || "").trim();
    var taskRows = Array.isArray(opts && opts.taskRows) ? opts.taskRows : [];
    var pnRows = Array.isArray(opts && opts.pnRows) ? opts.pnRows : [];
    var chemRows = Array.isArray(opts && opts.chemRows) ? opts.chemRows : [];
    var confRows = Array.isArray(opts && opts.confRows) ? opts.confRows : [];
    var ctRows = Array.isArray(opts && opts.ctRows) ? opts.ctRows : [];
    var fallbackAcCode = String((opts && opts.fallbackAcCode) || "").trim();

    var stopWords = {
      tao: true, wo: true, tim: true, kiem: true, tra: true, cho: true, tau: true,
      bay: true, may: true, viet: true, cau: true, loi: true, giup: true, toi: true,
      la: true, gi: true, co: true, khong: true, voi: true, cua: true, va: true,
      theo: true, trong: true, o: true, tai: true, bi: true, da: true, dang: true,
      check: true, found: true, satis: true, iaw: true, rev: true, task: true,
      pn: true, noi: true, dung: true, soan: true, nhap: true, phan: true,
      lien: true, quan: true, goi: true, ve: true, nao: true, nhanh: true,
      nhung: true, thong: true, tin: true, du: true, lieu: true, bang: true,
      tren: true, duoi: true, nay: true, kia: true, thu: true, xem: true,
      nhe: true, nha: true, can: true, muon: true, hoi: true, loai: true, dong: true,
      duoc: true, hay: true, chi: true, cac: true, nhieu: true, nhat: true
    };

    var normQuery = normalizeVietnamese(query);
    var rawTokens = tokenizeQuery(query);
    var compactQuery = normQuery.replace(/\s+/g, "");

    // Phát hiện trước dòng tàu (vd: A350, B787, A321, ATR 72) để tránh nhầm số hiệu dòng tàu thành đuôi tàu
    var famMatch = normQuery.match(/\b(a\s*3\d{2}(?:\s*(?:neo|ceo|-\w+))?|b\s*7\d{2}(?:-\d+)?|atr\s*\d{2})\b/i);
    var explicitFamily = famMatch ? famMatch[1].replace(/\s+/g, "").toUpperCase() : "";

    var keywords = rawTokens.filter(function (t) {
      if ((t === "y" || t === "c") && /\b(?:ghe|hang|khoang|seat|class)\s+[yc]\b|\b[yc]\s+(?:class|seat)\b/i.test(normQuery)) {
        return true;
      }
      return t.length >= 2 && !stopWords[t];
    });

    // 1. Dò mã tàu bay trong câu hỏi (hỗ trợ cả "VN-A890", "A890" và chỉ số đuôi "890")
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

    // Thử khớp theo 3–4 chữ số đuôi tàu bay (vd: người dùng gõ "tàu 890" -> khớp "VN-A890" hoặc "A890")
    var explicitTailDigits = [];
    for (var td = 0; td < rawTokens.length; td++) {
      var rawTok = rawTokens[td];
      if (/^\d{3,4}$/.test(rawTok)) {
        var isFamilyNum = explicitFamily && explicitFamily.indexOf(rawTok) !== -1;
        if (!isFamilyNum) explicitTailDigits.push(rawTok);
      }
    }

    if (!detectedAcCode && explicitTailDigits.length > 0) {
      for (var d = 0; d < explicitTailDigits.length; d++) {
        var digits = explicitTailDigits[d];
        for (var ci = 0; ci < confRows.length; ci++) {
          var crNum = confRows[ci];
          var acNum = getConfAcCode(crNum);
          if (!acNum) continue;
          var bareNum = stripAcPrefix(acNum);
          if (new RegExp("^[a-z]{0,2}" + digits + "$").test(bareNum)) {
            if (!seenAc[acNum.toUpperCase()]) {
              seenAc[acNum.toUpperCase()] = true;
              matchedConfRows.push(crNum);
              matchedAircraft.push(compactRowCopy(crNum));
            }
            if (!detectedAcCode) detectedAcCode = acNum;
            if (!detectedType) detectedType = getConfAcType(crNum);
          }
        }
      }
    }

    // Chỉ dùng lại tàu cũ (fallbackAcCode) khi câu hỏi hiện tại KHÔNG hề nhắc tới tàu/dòng tàu nào khác
    var hasExplicitAcReference = Boolean(
      detectedAcCode ||
      explicitFamily ||
      explicitTailDigits.length > 0 ||
      /\b(?:tau|ac)\s+[a-z0-9-]{3,}/i.test(normQuery)
    );

    if (!hasExplicitAcReference && fallbackAcCode) {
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

    if (!detectedType && explicitFamily) {
      detectedType = explicitFamily;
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

    var searchKeywords = keywords.filter(function (kw) {
      if (detectedAcCode && (stripAcPrefix(kw) === stripAcPrefix(detectedAcCode) || explicitTailDigits.indexOf(kw) !== -1)) {
        return false;
      }
      if (detectedType && kw.length >= 2 && normalizeVietnamese(detectedType).indexOf(kw) !== -1) {
        return false;
      }
      return true;
    });
    var synonymTerms = expandChatKeywords(normQuery, searchKeywords);

    var askedYClass = /\b(?:ghe|hang|khoang|seat|class)\s+y\b|\by\s+(?:class|seat)\b|y\/c/.test(normQuery) || compactQuery.indexOf("ghey") !== -1;
    var askedCClass = /\b(?:ghe|hang|khoang|seat|class)\s+c\b|\bc\s+(?:class|seat)\b|c\/c|thuonggia/.test(normQuery) || compactQuery.indexOf("ghec") !== -1;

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

    function scoreTextRelevance(hayNorm, codeNorm) {
      var exactCount = 0;
      var synCount = 0;
      var pts = 0;

      for (var w = 0; w < searchKeywords.length; w++) {
        var kw = searchKeywords[w];
        var hit = kw.length === 1 ? hasWholeToken(hayNorm, kw) : hayNorm.indexOf(kw) !== -1;
        if (hit) {
          exactCount += 1;
          pts += (codeNorm && codeNorm.indexOf(kw) !== -1) ? 10 : 6;
        }
      }
      for (var sy = 0; sy < synonymTerms.length; sy++) {
        var st = synonymTerms[sy];
        var syHit = st.length <= 2 ? hasWholeToken(hayNorm, st) : hayNorm.indexOf(st) !== -1;
        if (syHit) {
          synCount += 1;
          pts += 3;
        }
      }

      // Phạt nặng nếu hỏi ghế hạng Y nhưng dòng ghi rõ Business / C-class (hoặc ngược lại)
      if (askedYClass && !askedCClass) {
        if (/\bbusiness\b|\bc\/c\b|\bseat\s*c\b|\bc\s*seat\b|\bc\s+class\b/.test(hayNorm) &&
            !/\beconomy\b|\by\/c\b|\bseat\s*y\b|\by\s*seat\b|\by\s+class\b/.test(hayNorm)) {
          pts -= 10;
        } else if (/\beconomy\b|\by\/c\b|\bseat\s*y\b|\by\s*seat\b|\by\s+class\b/.test(hayNorm)) {
          pts += 8;
        }
      } else if (askedCClass && !askedYClass) {
        if (/\beconomy\b|\by\/c\b|\bseat\s*y\b|\by\s*seat\b|\by\s+class\b/.test(hayNorm) &&
            !/\bbusiness\b|\bc\/c\b|\bseat\s*c\b|\bc\s*seat\b|\bc\s+class\b/.test(hayNorm)) {
          pts -= 10;
        } else if (/\bbusiness\b|\bc\/c\b|\bseat\s*c\b|\bc\s*seat\b|\bc\s+class\b/.test(hayNorm)) {
          pts += 8;
        }
      }

      return { pts: pts, matchedConcepts: exactCount + Math.min(2, synCount) };
    }

    // 2. DATA TASK SEARCH — lọc NGHIÊM NGẶT theo tàu bay; gửi cả từ khóa khớp hàng đầu + toàn bộ danh mục cùng tàu (tối đa 160)
    // để Gemini tự dịch ngữ nghĩa tiếng Việt tự nhiên sang thuật ngữ/viết tắt hàng không tiếng Anh.
    var strictTasks = [];
    var acOnlyTasks = [];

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

      if ((detectedType || detectedAcCode) && acBoost === 0) continue;

      var rel = scoreTextRelevance(hay, normTaskCode);
      if (rel.pts > 0) {
        strictTasks.push({
          row: cleanTask,
          score: rel.pts + rel.matchedConcepts * 8 + acBoost
        });
      } else {
        acOnlyTasks.push({ row: cleanTask, score: acBoost });
      }
    }

    strictTasks.sort(function (a, b) { return b.score - a.score; });
    acOnlyTasks.sort(function (a, b) { return b.score - a.score; });

    var taskMaxTotal = strictTasks.length >= 10 ? 80 : 160;
    var finalTaskRows = strictTasks.slice(0, taskMaxTotal).map(function (x) { return x.row; });
    for (var at = 0; at < acOnlyTasks.length && finalTaskRows.length < taskMaxTotal; at++) {
      finalTaskRows.push(acOnlyTasks[at].row);
    }

    // 3. search pn — lọc NGHIÊM NGẶT theo tàu bay; giữ ưu tiên khớp từ khóa + phần còn lại của tàu (tối đa 80)
    var strictParts = [];
    var acOnlyParts = [];

    for (var p = 0; p < pnRows.length; p++) {
      var pr = pnRows[p];
      if (!pr || typeof pr !== "object") continue;
      var pAc = getPnRowAc(pr);
      var pClean = compactRowCopy(pr);
      var pHay = normalizeVietnamese(Object.keys(pClean).map(function (key) { return pClean[key]; }).join(" "));
      var pAcBoost = (detectedType || detectedAcCode)
        ? scoreAircraftMatch(pAc, detectedType, detectedAcCode, pHay)
        : 1;

      if ((detectedType || detectedAcCode) && pAcBoost === 0) continue;

      var pRel = scoreTextRelevance(pHay, normalizeVietnamese(pClean["P/N"] || ""));
      var equipBoost = 0;
      for (var eq = 0; eq < confEquipTokens.length; eq++) {
        if (pHay.indexOf(confEquipTokens[eq]) !== -1) equipBoost += 2;
      }

      if (pRel.pts > 0) {
        strictParts.push({
          row: pClean,
          score: pRel.pts + pRel.matchedConcepts * 6 + pAcBoost + Math.min(4, equipBoost)
        });
      } else {
        acOnlyParts.push({ row: pClean, score: pAcBoost + Math.min(4, equipBoost) });
      }
    }

    strictParts.sort(function (a, b) { return b.score - a.score; });
    acOnlyParts.sort(function (a, b) { return b.score - a.score; });

    var finalPartRows = strictParts.slice(0, 80).map(function (x) { return x.row; });
    for (var ap = 0; ap < acOnlyParts.length && finalPartRows.length < 80; ap++) {
      finalPartRows.push(acOnlyParts[ap].row);
    }

    var hasSpecificQuery = searchKeywords.length > 0 || synonymTerms.length > 0;

    // 4. Task đã tạo gần đây (creat task) — CHỈ giữ dòng thực sự liên quan (không nhồi dòng rác của tàu khác)
    var scoredCt = [];
    for (var c = ctRows.length - 1; c >= 0; c--) {
      var ct = ctRows[c];
      if (!ct || typeof ct !== "object") continue;
      var ctAc = String(ct["AC"] || ct["A/C"] || "").trim();
      var ctHay = normalizeVietnamese(
        ctAc + " " + (ct["Tài liệu"] || "") + " " + (ct["Loại công việc"] || "") + " " +
        (ct["Vị trí"] || "") + " " + (ct["Nội dụng WO"] || ct["Nội dung WO"] || "") + " " +
        (ct["Nội dung trả lời"] || "")
      );
      var ctSameAc = Boolean(detectedAcCode && isSameAcTail(ctAc, detectedAcCode));
      var ctRel = scoreTextRelevance(ctHay, normalizeVietnamese(ct["Tài liệu"] || ""));

      var cScore = 0;
      if (ctSameAc) cScore += 8;
      if (ctRel.pts > 0) cScore += ctRel.pts;

      // Chỉ giữ dòng nếu: cùng tàu đang hỏi, HOẶC (chưa xác định tàu cụ thể và khớp từ khóa >= 6)
      if ((ctSameAc && (!hasSpecificQuery || ctRel.pts > 0)) || (!detectedAcCode && ctRel.pts >= 6)) {
        scoredCt.push({
          row: {
            ac: ctAc,
            doc: truncateCellText(ct["Tài liệu"], 80),
            workType: truncateCellText(ct["Loại công việc"], 40),
            location: truncateCellText(ct["Vị trí"], 60),
            wo: truncateCellText(ct["Nội dụng WO"] || ct["Nội dung WO"], 220),
            reply: truncateCellText(ct["Nội dung trả lời"], 220)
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

    // 5. Hóa chất (hoa chat) — lọc theo từ khóa hoặc giữ tối đa 40 dòng
    var scoredChem = [];
    for (var ch = 0; ch < chemRows.length; ch++) {
      var chr = chemRows[ch];
      if (!chr || typeof chr !== "object") continue;
      var chClean = compactRowCopy(chr);
      var chHay = normalizeVietnamese(Object.keys(chClean).map(function (k) { return chClean[k]; }).join(" "));
      var chRel = scoreTextRelevance(chHay, chHay);
      if (chRel.pts > 0) {
        scoredChem.push({ row: chClean, score: chRel.pts + chRel.matchedConcepts * 6 });
      }
    }
    scoredChem.sort(function (a, b) { return b.score - a.score; });

    var ctHist = extractCreatedTaskHistory(ctRows);

    return {
      detectedAcCode: detectedAcCode,
      detectedType: detectedType,
      matchedAircraft: matchedAircraft.slice(0, 4),
      tasks: finalTaskRows,
      parts: finalPartRows,
      chemicals: scoredChem.slice(0, 40).map(function (x) { return x.row; }),
      recentCreatedTasks: scoredCt.slice(0, 5).map(function (x) { return x.row; }),
      historyHints: {
        workTypes: ctHist.workTypes.slice(0, 6)
      }
    };
  }

  /**
   * Chuẩn hóa và khôi phục các trường con của draftTask từ AI trước khi điền vào Phần 2,
   * tránh lỗi mất Tài liệu / lặp tiền tố ("Check found check found", "REV REV") / đè thành "___".
   */
  function normalizeAiDraftForPart2(rawDraft, confRows) {
    var d = rawDraft && typeof rawDraft === "object" ? rawDraft : {};
    var ac = String(d.ac || "").trim();
    if (ac && Array.isArray(confRows) && confRows.length > 0) {
      var confMatch = findAircraftInConf(confRows, ac);
      if (confMatch) {
        ac = getConfAcCode(confMatch) || ac;
      }
    }

    var workType = String(d.workType || "").trim();
    var location = String(d.location || "").trim();
    var woItem = String(d.woItem || "").replace(/^\s*check\s+found\s+/i, "").trim();
    var woCond = String(d.woCond || "").trim();
    var doc = String(d.doc || "").replace(/^\s*IAW\s+/i, "").trim();
    var rev = String(d.rev || "").replace(/^\s*REV(?:ISION)?\s*[:#-]?\s*/i, "").trim();
    if (rev === "___" || /^_+$/.test(rev)) rev = "";

    if (doc) {
      var docRevMatch = doc.match(/\bREV(?:ISION)?\s*[:#-]?\s*([A-Z0-9._-]+)\b/i);
      if (docRevMatch) {
        if (!rev && docRevMatch[1] !== "___") rev = docRevMatch[1].trim();
        doc = doc.replace(docRevMatch[0], "").replace(/[\s,;|/]+$/, "").trim();
      }
    }

    var rawWo = String(d.wo || "").replace(/\b(check\s+found)\s+\1\b/gi, "$1").trim();
    var rawReply = String(d.reply || "").replace(/\bREV\s+REV\b/gi, "REV").trim();

    // Tách ngược workType / detail / doc / rev từ rawReply nếu AI chưa điền đủ trường con
    var replyDetail = String(d.replyDetail || "").replace(/\s+check\s+satis\s*$/i, "").trim();
    if (workType && replyDetail.toLowerCase().indexOf(workType.toLowerCase() + " ") === 0) {
      replyDetail = replyDetail.slice(workType.length + 1).trim();
    }

    if (rawReply) {
      var replyMatch = rawReply.match(/^([a-zA-Z]+)\s+(.+?)\s+IAW\s+(.+?)(?:\s+REV\s+(\S+))?(?:\s+Check\s+satis)?\s*$/i);
      if (replyMatch) {
        if (!workType) workType = replyMatch[1].trim().toLowerCase();
        var middleSeg = replyMatch[2].trim();
        var parsedDoc = replyMatch[3].trim();
        var parsedRev = replyMatch[4] ? replyMatch[4].trim() : "";
        if (!doc && parsedDoc && parsedDoc !== "___") doc = parsedDoc;
        if (!rev && parsedRev && parsedRev !== "___" && !/^_+$/.test(parsedRev)) rev = parsedRev;
        if (!replyDetail && middleSeg) {
          if (location) {
            var locEsc = location.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            replyDetail = middleSeg.replace(new RegExp("\\s*" + locEsc + "\\s*$", "i"), "").trim();
          } else {
            replyDetail = middleSeg;
          }
        }
      }
    }

    // Tách ngược woItem / woCond từ rawWo nếu AI bỏ trống woItem hoặc woCond
    if (rawWo && (!woItem || !woCond)) {
      var woMatch = rawWo.match(/^Check\s+found\s+(.+)$/i);
      if (woMatch) {
        var woRest = woMatch[1].trim();
        if (location) {
          var locIdx = woRest.toLowerCase().lastIndexOf(location.toLowerCase());
          if (locIdx !== -1) {
            var beforeLoc = woRest.slice(0, locIdx).trim();
            var afterLoc = woRest.slice(locIdx + location.length).trim();
            if (!woItem && beforeLoc && beforeLoc !== "___") woItem = beforeLoc;
            if (!woCond && afterLoc && afterLoc !== "___") woCond = afterLoc;
          }
        }
        if (!woItem && !woCond) {
          var condTail = woRest.match(/\s+(torn|missing|damaged|broken|opened|expired|loose|cracked|inop|dirty|stained|leak|leaking|scratched|stuck|detached|worn|unserviceable)\s*$/i);
          if (condTail) {
            woCond = condTail[1].trim();
            woItem = woRest.slice(0, condTail.index).trim();
          } else if (!woItem) {
            woItem = woRest;
          }
        }
      }
    }

    if (!replyDetail && woItem) replyDetail = woItem;

    var hasUsableWoParts = Boolean(woItem && (location || woCond));
    var rawWoHasPlaceholder = rawWo.indexOf("___") !== -1;
    var finalWo = (hasUsableWoParts && (!rawWo || rawWoHasPlaceholder || (woItem && woCond)))
      ? composeWoDraft({ item: woItem, location: location, condition: woCond })
      : (rawWo || composeWoDraft({ item: woItem, location: location, condition: woCond }));

    var hasUsableReplyParts = Boolean(workType && (doc || replyDetail));
    var rawReplyHasPlaceholder = rawReply.indexOf("___") !== -1;
    var composedReply = composeDraftReply({
      "Loại công việc": workType,
      detail: replyDetail,
      "Vị trí": location,
      "Tài liệu": doc,
      rev: rev
    });
    var finalReply = (hasUsableReplyParts && (!rawReply || rawReplyHasPlaceholder || Boolean(doc)))
      ? composedReply
      : (rawReply || composedReply);

    return {
      ac: ac,
      workType: workType,
      location: location,
      woItem: woItem,
      woCond: woCond,
      wo: finalWo,
      doc: doc,
      replyDetail: replyDetail,
      rev: rev,
      reply: finalReply,
      woManualLocked: !hasUsableWoParts && Boolean(rawWo),
      replyManualLocked: !hasUsableReplyParts && Boolean(rawReply)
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
      var v = truncateCellText(row[k], 220);
      if (v) out[k] = v;
    }
    return out;
  }

  function expandInlineListBreaks(text) {
    var s = String(text == null ? "" : text).replace(/\r\n?/g, "\n").trim();
    if (!s) return "";

    var rawLines = s.split("\n");
    var outLines = [];
    for (var i = 0; i < rawLines.length; i++) {
      var line = rawLines[i];
      // Chỉ tự ngắt dòng thông minh nếu một dòng dài bị gom nhiều mục kỹ thuật trên cùng 1 dòng
      if (line.length > 70 && line.indexOf("\n") === -1) {
        line = line
          .replace(/\s*[•●]\s+/g, "\n- ")
          .replace(/;\s*(?=[-*•]?\s*(?:\*\*)?(?:AMM|CMM|DMC|TASK|MNT-SOP|SD|SRM|IPC|P\/N|PN|AC|VN-))/gi, "\n- ")
          .replace(/:\s+-\s+/g, ":\n- ")
          .replace(/(?:^|[.;])\s*(\d{1,2})\.\s+(?=[A-ZÀ-ỸĐ*]|(?:AMM|CMM|DMC|TASK|P\/N))/g, function (m, num) {
            return (m.charAt(0) === "." || m.charAt(0) === ";" ? m.charAt(0) : "") + "\n" + num + ". ";
          });
      }
      outLines.push(line);
    }
    return outLines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  }

  function parseAiAnswerBlocks(rawText) {
    var normalized = expandInlineListBreaks(rawText);
    if (!normalized) return [];

    var lines = normalized.split("\n");
    var blocks = [];
    var currentPara = [];
    var currentList = null;

    function flushPara() {
      if (currentPara.length === 0) return;
      blocks.push({ type: "paragraph", text: currentPara.join(" ").trim() });
      currentPara = [];
    }

    function flushList() {
      if (!currentList || currentList.items.length === 0) {
        currentList = null;
        return;
      }
      blocks.push(currentList);
      currentList = null;
    }

    for (var i = 0; i < lines.length; i++) {
      var trimmed = lines[i].trim();
      if (!trimmed) {
        flushPara();
        flushList();
        continue;
      }

      var bulletMatch = trimmed.match(/^[-*•+]\s+(.+)$/);
      if (bulletMatch) {
        flushPara();
        if (!currentList || currentList.ordered) {
          flushList();
          currentList = { type: "list", ordered: false, items: [] };
        }
        currentList.items.push(bulletMatch[1].trim());
        continue;
      }

      var orderedMatch = trimmed.match(/^(\d{1,2})[.)]\s+(.+)$/);
      if (orderedMatch) {
        flushPara();
        if (!currentList || !currentList.ordered) {
          flushList();
          currentList = { type: "list", ordered: true, items: [] };
        }
        currentList.items.push(orderedMatch[2].trim());
        continue;
      }

      var mdHeadingMatch = trimmed.match(/^#{1,4}\s+(.+)$/);
      if (mdHeadingMatch) {
        flushPara();
        flushList();
        blocks.push({ type: "heading", text: mdHeadingMatch[1].trim() });
        continue;
      }

      var boldHeadingMatch = trimmed.match(/^\*\*([^*]{2,70})\*\*\s*:?$/);
      if (boldHeadingMatch) {
        flushPara();
        flushList();
        blocks.push({ type: "heading", text: boldHeadingMatch[1].trim().replace(/:$/, "") + ":" });
        continue;
      }

      var colonHeading =
        trimmed.length <= 72 &&
        /:$/.test(trimmed) &&
        !/[.!?]\s+/.test(trimmed.slice(0, -1)) &&
        !/^(?:lưu ý|gợi ý)\b/i.test(trimmed) &&
        i + 1 < lines.length &&
        /^[-*•+\d]/.test(lines[i + 1].trim());
      if (colonHeading) {
        flushPara();
        flushList();
        blocks.push({ type: "heading", text: trimmed });
        continue;
      }

      flushList();
      currentPara.push(trimmed);
    }

    flushPara();
    flushList();
    return blocks;
  }

  function escapeRegexLiteral(str) {
    return String(str || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function parseAiInlineSegments(text, extraCodes) {
    var src = String(text == null ? "" : text);
    if (!src) return [];

    // Tách bold **...** trước, sau đó highlight mã kỹ thuật bên trong từng phần
    var boldSplit = [];
    var boldRegex = /\*\*([^*]+)\*\*/g;
    var lastIdx = 0;
    var bm;
    while ((bm = boldRegex.exec(src)) !== null) {
      if (bm.index > lastIdx) {
        boldSplit.push({ bold: false, value: src.slice(lastIdx, bm.index) });
      }
      boldSplit.push({ bold: true, value: bm[1] });
      lastIdx = boldRegex.lastIndex;
    }
    if (lastIdx < src.length) {
      boldSplit.push({ bold: false, value: src.slice(lastIdx) });
    }

    var codePatterns = [
      "(?:AMM|CMM|DMC|MNT-SOP|TASK|SRM|IPC)\\s+[A-Z0-9][A-Z0-9./-]{2,}",
      "P\\/N\\s*:?\\s*[A-Z0-9][A-Z0-9./-]{2,}",
      "VN-[A-Z0-9]{2,5}",
      "\\d{2}-\\d{2}-\\d{2}(?:-\\d{2,3})*"
    ];

    if (Array.isArray(extraCodes) && extraCodes.length > 0) {
      var seenCode = {};
      var cleanExtra = [];
      for (var c = 0; c < extraCodes.length; c++) {
        var codeVal = String(extraCodes[c] || "").trim();
        if (codeVal.length < 3) continue;
        var key = codeVal.toLowerCase();
        if (!seenCode[key]) {
          seenCode[key] = true;
          cleanExtra.push(codeVal);
        }
      }
      cleanExtra.sort(function (a, b) { return b.length - a.length; });
      for (var ec = 0; ec < cleanExtra.length; ec++) {
        codePatterns.unshift(escapeRegexLiteral(cleanExtra[ec]));
      }
    }

    var codeRegex = new RegExp("(" + codePatterns.join("|") + ")", "g");
    var segments = [];

    for (var s = 0; s < boldSplit.length; s++) {
      var chunk = boldSplit[s];
      var str = chunk.value;
      var pos = 0;
      var cm;
      codeRegex.lastIndex = 0;
      while ((cm = codeRegex.exec(str)) !== null) {
        if (cm.index > pos) {
          segments.push({
            type: chunk.bold ? "bold" : "text",
            value: str.slice(pos, cm.index)
          });
        }
        segments.push({
          type: "code",
          bold: chunk.bold,
          value: cm[0]
        });
        pos = codeRegex.lastIndex;
      }
      if (pos < str.length) {
        segments.push({
          type: chunk.bold ? "bold" : "text",
          value: str.slice(pos)
        });
      }
    }

    return segments;
  }

  /**
   * Gom danh sách giá trị duy nhất từ dữ liệu có sẵn cho các cột lựa chọn (Funtion, TYPE2, A/C, CAT...),
   * sắp xếp theo độ phổ biến giảm dần rồi theo bảng chữ cái.
   */
  function collectDistinctFieldValues(rows, colName, extraValues) {
    var counts = {};
    var displayByKey = {};

    function addVal(raw) {
      var str = String(raw == null ? "" : raw).trim();
      if (!str || str === "—") return;
      var key = normalizeVietnamese(str);
      if (!key) return;
      counts[key] = (counts[key] || 0) + 1;
      if (!displayByKey[key]) displayByKey[key] = str;
    }

    if (Array.isArray(rows) && colName) {
      for (var i = 0; i < rows.length; i++) {
        var r = rows[i];
        if (!r || typeof r !== "object") continue;
        addVal(r[colName]);
      }
    }

    if (Array.isArray(extraValues)) {
      for (var e = 0; e < extraValues.length; e++) {
        var eStr = String(extraValues[e] || "").trim();
        if (!eStr || eStr === "—") continue;
        var eKey = normalizeVietnamese(eStr);
        if (eKey && !displayByKey[eKey]) {
          displayByKey[eKey] = eStr;
          counts[eKey] = 0;
        }
      }
    }

    var keys = Object.keys(displayByKey);
    keys.sort(function (a, b) {
      var diff = (counts[b] || 0) - (counts[a] || 0);
      if (diff !== 0) return diff;
      return displayByKey[a].localeCompare(displayByKey[b]);
    });

    return keys.map(function (k) { return displayByKey[k]; });
  }

  /**
   * Gợi ý điền nhanh cho mục CONTENT và TASK ở Phần 1 dựa trên các lựa chọn (A/C, TYPE2, Funtion)
   * và từ khóa người dùng đang gõ vào ô CONTENT / TASK.
   */
  function suggestPart1ContentAndTask(taskRows, opts) {
    var rows = Array.isArray(taskRows) ? taskRows : [];
    var o = opts && typeof opts === "object" ? opts : {};
    var acNorm = normalizeVietnamese(o.ac || "");
    var type2Norm = normalizeVietnamese(o.type2 || "");
    var funNorm = normalizeVietnamese(o.funtion || "");
    var contentQ = String(o.contentText || "").trim();
    var taskQ = String(o.taskText || "").trim();
    var limit = Math.max(1, Number(o.limit) || 8);

    var combinedTokens = tokenizeQuery((contentQ + " " + taskQ).trim());
    var expandedTerms = combinedTokens.length > 0
      ? expandChatKeywords(normalizeVietnamese(contentQ), combinedTokens)
      : [];

    var scored = [];
    for (var i = 0; i < rows.length; i++) {
      var row = rows[i];
      if (!row || typeof row !== "object") continue;

      var rowContent = String(row["CONTENT"] || "").trim();
      var rowTask = String(row["TASK"] || "").trim();
      if (!rowContent && !rowTask) continue;

      var rowAc = normalizeVietnamese(getTaskRowAc(row));
      var rowType2 = normalizeVietnamese(row["TYPE2"] || "");
      var rowFun = normalizeVietnamese(row["Funtion"] || row["Function"] || "");

      var score = 0;
      if (acNorm && acNorm !== "__custom__") {
        if (rowAc && (rowAc === acNorm || rowAc.indexOf(acNorm) !== -1 || acNorm.indexOf(rowAc) !== -1)) {
          score += 8;
        } else if (rowAc) {
          score -= 3;
        }
      }
      if (type2Norm && type2Norm !== "__custom__") {
        if (rowType2 === type2Norm) score += 10;
        else if (rowType2.indexOf(type2Norm) !== -1) score += 6;
      }
      if (funNorm && funNorm !== "__custom__" && rowFun === funNorm) {
        score += 4;
      }

      var contentNorm = normalizeVietnamese(rowContent);
      var taskNorm = normalizeVietnamese(rowTask);
      var hay = contentNorm + " " + taskNorm + " " + rowType2;

      for (var t = 0; t < combinedTokens.length; t++) {
        var tok = combinedTokens[t];
        if (tok.length < 2) continue;
        if (taskNorm.indexOf(tok) !== -1) score += 8;
        if (contentNorm.indexOf(tok) !== -1) score += 6;
      }
      for (var e = 0; e < expandedTerms.length; e++) {
        if (hay.indexOf(normalizeVietnamese(expandedTerms[e])) !== -1) {
          score += 3;
        }
      }

      if (combinedTokens.length === 0 || score > 0) {
        scored.push({
          row: row,
          content: rowContent,
          task: rowTask,
          ac: getTaskRowAc(row),
          type2: String(row["TYPE2"] || "").trim(),
          score: score
        });
      }
    }

    scored.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return a.content.localeCompare(b.content);
    });

    var contentSuggestions = [];
    var seenContent = {};
    var taskSuggestions = [];
    var seenTask = {};

    for (var s = 0; s < scored.length; s++) {
      var item = scored[s];
      if (item.content && contentSuggestions.length < limit) {
        var cKey = normalizeVietnamese(item.content);
        if (!seenContent[cKey]) {
          seenContent[cKey] = true;
          contentSuggestions.push({
            content: item.content,
            task: item.task,
            ac: item.ac,
            type2: item.type2
          });
        }
      }
      if (item.task && taskSuggestions.length < limit) {
        var tKey = normalizeVietnamese(item.task);
        if (!seenTask[tKey]) {
          seenTask[tKey] = true;
          taskSuggestions.push({
            task: item.task,
            content: item.content,
            ac: item.ac,
            type2: item.type2
          });
        }
      }
      if (contentSuggestions.length >= limit && taskSuggestions.length >= limit) break;
    }

    return {
      contents: contentSuggestions,
      tasks: taskSuggestions
    };
  }

  /**
   * Xác định chế độ nhập liệu cho từng cột ở mọi Phần (1..5):
   * - "id": cột ID tự động
   * - "select": các cột phân loại/cấu hình lặp lại (chọn từ dữ liệu có sẵn + cho phép tự nhập thêm)
   * - "free": các cột nội dung, tên, mã P/N, vị trí, tài liệu (tự điền + gợi ý điền)
   */
  function getRecordFieldMode(rows, colName, partKey) {
    var colRaw = String(colName || "").trim();
    var colUpper = colRaw.toUpperCase();
    if (colUpper === "ID") return "id";

    var normCol = normalizeVietnamese(colRaw);
    var compactCol = normCol.replace(/[^a-z0-9]/g, "");

    if (partKey === "part1") {
      return (colUpper === "CONTENT" || colUpper === "TASK") ? "free" : "select";
    }

    // Các cột luôn là tự điền + gợi ý điền
    if (
      /^(content|task|msn|pn|partno|partnumber|altpn|description|desc|ten|tenhoachat|ma|mapn|tailieu|vitri|noidungwo|noidungtraloi|ghichu|note|remark|congdung|hansudung|hsd|expiresdate|expiredate|expirydate|expdate|expirationdate|picklip|pickslip|rev)$/.test(compactCol) ||
      /(noi dung|description|mo ta|ghi chu|cong dung|han su dung|expir|part number|alt p\/n|pntask|pntrongtask|pnthucte|actualpn|tai lieu|vi tri|ten hoa chat|picklip|pickslip)/.test(normCol) ||
      (/(pn|part)/.test(compactCol) && /(task|thucte|actual|real|kho|moi|cu)/.test(compactCol))
    ) {
      return "free";
    }

    // Ở DATA CONF (part4), A/C (số đăng ký tàu bay) luôn là giá trị mới riêng từng chiếc -> cho phép tự điền + gợi ý
    if (partKey === "part4" && (compactCol === "ac")) {
      return "free";
    }

    // Các cột phân loại / thông số lặp lại rõ ràng -> chọn từ dữ liệu trước
    if (
      /^(ac|actype|typeac|typac|type|type2|funtion|function|cat|loaicongviec|nhom|loai|loainhom|ife|fak|eel|seatcover|ofcr|ofar|confrem|conftham|soghe|khuvuc|hang|donvi|dvt|unit|tinhtrang|status)$/.test(compactCol) ||
      /(loai|nhom|funtion|function|type|cat|ife|fak|eel|seat cover|khu vuc|tinh trang|don vi)/.test(normCol)
    ) {
      return "select";
    }

    // Fallback theo dữ liệu thật của bảng: nếu giá trị ngắn và có độ lặp lại cao -> select
    if (Array.isArray(rows) && rows.length >= 4) {
      var distinct = collectDistinctFieldValues(rows, colRaw);
      if (distinct.length >= 1 && distinct.length <= 35) {
        var totalLen = 0;
        for (var i = 0; i < distinct.length; i++) totalLen += distinct[i].length;
        if (totalLen / distinct.length <= 30) {
          return "select";
        }
      }
    }

    return "free";
  }

  /**
   * Gợi ý điền nhanh gọn nhẹ cho bất kỳ cột tự điền nào ở Phần 1..5,
   * lọc theo các giá trị đã chọn ở biểu mẫu và từ khóa đang gõ.
   */
  function suggestRecordFieldValues(rows, colName, opts) {
    var list = Array.isArray(rows) ? rows : [];
    var col = String(colName || "").trim();
    if (!col || list.length === 0) return [];

    var o = opts && typeof opts === "object" ? opts : {};
    var selectedValues = o.selectedValues && typeof o.selectedValues === "object" ? o.selectedValues : {};
    var typedText = String(o.typedText || "").trim();
    var limit = Math.max(1, Number(o.limit) || 5);

    var tokens = tokenizeQuery(typedText);
    var expanded = tokens.length > 0 ? expandChatKeywords(normalizeVietnamese(typedText), tokens) : [];
    var selKeys = Object.keys(selectedValues);

    var counts = {};
    var bestItemByVal = {};

    for (var i = 0; i < list.length; i++) {
      var row = list[i];
      if (!row || typeof row !== "object") continue;
      var val = String(row[col] == null ? "" : row[col]).trim();
      if (!val || val === "—") continue;

      var valNorm = normalizeVietnamese(val);
      var score = 1;

      for (var s = 0; s < selKeys.length; s++) {
        var sCol = selKeys[s];
        var sVal = normalizeVietnamese(selectedValues[sCol] || "");
        if (!sVal || sVal === "__custom__") continue;
        var rowS = normalizeVietnamese(row[sCol] || "");
        if (rowS && rowS === sVal) score += 8;
        else if (rowS && (rowS.indexOf(sVal) !== -1 || sVal.indexOf(rowS) !== -1)) score += 5;
        else if (rowS) score -= 2;
      }

      if (tokens.length > 0) {
        var tokHits = 0;
        for (var t = 0; t < tokens.length; t++) {
          if (tokens[t].length < 2) continue;
          if (valNorm.indexOf(tokens[t]) !== -1) {
            score += 8;
            tokHits += 1;
          }
        }
        for (var e = 0; e < expanded.length; e++) {
          if (valNorm.indexOf(normalizeVietnamese(expanded[e])) !== -1) {
            score += 3;
            tokHits += 1;
          }
        }
        if (tokHits === 0) continue;
      }

      counts[valNorm] = (counts[valNorm] || 0) + 1;

      // Gom thông tin ngữ cảnh ngắn gọn (1-2 cột liên quan) để dễ phân biệt
      var metaParts = [];
      for (var mk = 0; mk < selKeys.length && metaParts.length < 2; mk++) {
        var mv = String(row[selKeys[mk]] || "").trim();
        if (mv && mv !== "—" && mv !== val) metaParts.push(mv);
      }
      if (!bestItemByVal[valNorm] || score > bestItemByVal[valNorm].score) {
        bestItemByVal[valNorm] = {
          value: val,
          meta: metaParts.join(" • "),
          score: score
        };
      }
    }

    var results = Object.keys(bestItemByVal).map(function (k) {
      var item = bestItemByVal[k];
      return {
        value: item.value,
        meta: item.meta,
        score: item.score + Math.min(4, counts[k] || 0)
      };
    });

    results.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return a.value.localeCompare(b.value);
    });

    return results.slice(0, limit).map(function (x) {
      return { value: x.value, meta: x.meta };
    });
  }

  function isChemicalExpiryHeader(colName) {
    var norm = normalizeVietnamese(colName);
    var comp = norm.replace(/[^a-z0-9]/g, "");
    return (
      comp === "hsd" ||
      comp === "exp" ||
      comp === "expdate" ||
      comp === "ngayhh" ||
      /^expir/.test(comp) ||
      /(han su dung|ngay het han|het han|expir|shelf life|exp date)/.test(norm)
    );
  }

  function parseFlexibleDate(rawStr) {
    var s = String(rawStr == null ? "" : rawStr).trim();
    if (!s || s === "—" || s === "-") return null;

    // Bỏ tiền tố/hậu tố ghi chú nếu có (vd: "HSD: 15/01/2027", "2027-01-15 00:00:00")
    s = s.replace(/^(?:hsd|exp(?:ires?)?(?:\s*date)?|ngay\s*het\s*han)\s*[:#-]?\s*/i, "").trim();
    s = s.replace(/\s+\d{1,2}:\d{2}(?::\d{2})?.*$/, "").trim();

    function makeValidDate(y, m, d) {
      if (y < 1990 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
      var dt = new Date(y, m - 1, d);
      if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
      return dt;
    }

    // 1. YYYY-MM-DD hoặc YYYY/MM/DD hoặc YYYY.MM.DD
    var isoMatch = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
    if (isoMatch) {
      return makeValidDate(parseInt(isoMatch[1], 10), parseInt(isoMatch[2], 10), parseInt(isoMatch[3], 10));
    }

    // 2. DD/MM/YYYY hoặc DD-MM-YYYY hoặc DD.MM.YYYY (ưu tiên chuẩn VN; fallback MM/DD nếu phần giữa > 12)
    var dmyMatch = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
    if (dmyMatch) {
      var p1 = parseInt(dmyMatch[1], 10);
      var p2 = parseInt(dmyMatch[2], 10);
      var yrRaw = parseInt(dmyMatch[3], 10);
      var yr = yrRaw < 100 ? 2000 + yrRaw : yrRaw;
      if (p2 > 12 && p1 <= 12) {
        return makeValidDate(yr, p1, p2);
      }
      return makeValidDate(yr, p2, p1);
    }

    // 3. MM/YYYY hoặc MM-YYYY hoặc MM/YY (tính đến ngày cuối cùng của tháng đó)
    var myMatch = s.match(/^(\d{1,2})[-/.](\d{2}|\d{4})$/);
    if (myMatch) {
      var mo = parseInt(myMatch[1], 10);
      var y4Raw = parseInt(myMatch[2], 10);
      var y4 = y4Raw < 100 ? 2000 + y4Raw : y4Raw;
      if (mo >= 1 && mo <= 12 && y4 >= 1990 && y4 <= 2100) {
        return new Date(y4, mo, 0);
      }
    }

    // 4. YYYY-MM hoặc YYYY/MM
    var ymMatch = s.match(/^(\d{4})[-/.](\d{1,2})$/);
    if (ymMatch) {
      var yIso = parseInt(ymMatch[1], 10);
      var mIso = parseInt(ymMatch[2], 10);
      if (mIso >= 1 && mIso <= 12 && yIso >= 1990 && yIso <= 2100) {
        return new Date(yIso, mIso, 0);
      }
    }

    // 5. Định dạng tháng chữ tiếng Anh: 31 Dec 2026 / 31/DEC/2026 / 31-Dec-26 / Dec 31, 2026 / Dec-26 / Dec 2026
    var monthMap = {
      jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3,
      apr: 4, april: 4, may: 5, jun: 6, june: 6, jul: 7, july: 7,
      aug: 8, august: 8, sep: 9, sept: 9, september: 9,
      oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12
    };
    var dMonY = s.match(/^(\d{1,2})[\s/-]+([a-zA-Z]+)[\s/-]+(\d{2,4})$/);
    if (dMonY) {
      var monNum = monthMap[dMonY[2].toLowerCase()];
      var yParsed = parseInt(dMonY[3], 10);
      if (yParsed < 100) yParsed += 2000;
      if (monNum) return makeValidDate(yParsed, monNum, parseInt(dMonY[1], 10));
    }
    var monDY = s.match(/^([a-zA-Z]+)[\s/-]+(\d{1,2}),?\s+(\d{2,4})$/);
    if (monDY) {
      var monNumMd = monthMap[monDY[1].toLowerCase()];
      var yParsedMd = parseInt(monDY[3], 10);
      if (yParsedMd < 100) yParsedMd += 2000;
      if (monNumMd) return makeValidDate(yParsedMd, monNumMd, parseInt(monDY[2], 10));
    }
    var monY = s.match(/^([a-zA-Z]+)[\s/-]+(\d{2}|\d{4})$/);
    if (monY) {
      var monNum2 = monthMap[monY[1].toLowerCase()];
      var yParsed2Raw = parseInt(monY[2], 10);
      var yParsed2 = yParsed2Raw < 100 ? 2000 + yParsed2Raw : yParsed2Raw;
      if (monNum2 && yParsed2 >= 1990 && yParsed2 <= 2100) {
        return new Date(yParsed2, monNum2, 0);
      }
    }

    return null;
  }

  /**
   * Đánh giá trạng thái hạn sử dụng của một dòng hóa chất (Phần 5):
   * - "expired": đã quá hạn (ngày hết hạn < đầu ngày hôm nay) -> gạch ngang + làm mờ
   * - "expiring_soon": trong vòng 1 tháng kể từ hôm nay -> cảnh báo chữ đỏ
   * - "valid": còn hạn > 1 tháng
   * - "none": không có ngày hợp lệ
   */
  function getChemicalExpiryStatus(row, nowInput) {
    if (!row || typeof row !== "object") {
      return { status: "none", column: "", dateStr: "", daysRemaining: null };
    }
    var keys = Object.keys(row);
    var expCol = "";
    var expVal = "";
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (k === "_row") continue;
      if (isChemicalExpiryHeader(k)) {
        expCol = k;
        expVal = String(row[k] == null ? "" : row[k]).trim();
        break;
      }
    }

    if (!expCol || !expVal) {
      return { status: "none", column: expCol, dateStr: expVal, daysRemaining: null };
    }

    var parsedDate = parseFlexibleDate(expVal);
    if (!parsedDate) {
      return { status: "none", column: expCol, dateStr: expVal, daysRemaining: null };
    }

    var now = nowInput ? new Date(nowInput) : new Date();
    var todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var expStart = new Date(parsedDate.getFullYear(), parsedDate.getMonth(), parsedDate.getDate());
    var oneMonthLater = new Date(todayStart.getFullYear(), todayStart.getMonth() + 1, todayStart.getDate());

    var msPerDay = 24 * 60 * 60 * 1000;
    var daysRemaining = Math.round((expStart.getTime() - todayStart.getTime()) / msPerDay);

    if (daysRemaining < 0) {
      return { status: "expired", column: expCol, dateStr: expVal, daysRemaining: daysRemaining };
    }
    if (expStart.getTime() <= oneMonthLater.getTime()) {
      return { status: "expiring_soon", column: expCol, dateStr: expVal, daysRemaining: daysRemaining };
    }
    return { status: "valid", column: expCol, dateStr: expVal, daysRemaining: daysRemaining };
  }

  function isChemicalLinkColumn(colName) {
    var comp = normalizeVietnamese(colName).replace(/[^a-z0-9]/g, "");
    return comp === "hoachat" || comp === "cleaner" || comp === "usedcleaner";
  }

  /**
   * Trích xuất thông số chuẩn hóa của một dòng trong sheet "hoa chat":
   * name, dc (D/C), pn (P/N), batch (SN/BATCHNO), psl (PSL), expiry + expiryStatus.
   */
  function extractChemicalSpecs(chemRow, nowInput) {
    if (!chemRow || typeof chemRow !== "object") {
      return { name: "", dc: "", pn: "", taskPn: "", actualPn: "", batch: "", psl: "", expiryDate: "", expiryInfo: { status: "none" }, row: chemRow };
    }
    var keys = Object.keys(chemRow);
    var name = "";
    var dc = "";
    var taskPn = "";
    var actualPn = "";
    var genericPn = "";
    var batch = "";
    var psl = "";

    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (k === "_row") continue;
      var val = String(chemRow[k] == null ? "" : chemRow[k]).trim();
      if (!val || val === "—") continue;
      var norm = normalizeVietnamese(k);
      var comp = norm.replace(/[^a-z0-9]/g, "");

      if (!psl && (comp === "picklip" || comp === "pickslip" || comp === "psl" || comp === "pslno")) {
        psl = val;
      } else if (!batch && (comp === "snbn" || comp === "snbatchno" || comp === "snbatch" || comp === "batchno" || comp === "batch" || comp === "lot" || comp === "lotno" || comp === "sn")) {
        batch = val;
      } else if (!taskPn && /(pn|part)/.test(comp) && /(task|amm|doc|tailieu|cu|old|ref|goc)/.test(comp)) {
        taskPn = val;
      } else if (!actualPn && /(pn|part)/.test(comp) && /(thucte|thuc|actual|real|kho|stock|moi|new|sudung|dangdung|dung|hientai|hienco|thaythe|alt|sub)/.test(comp)) {
        actualPn = val;
      } else if (!genericPn && (comp === "pn" || comp === "partno" || comp === "partnumber" || comp === "mapn" || comp === "ma" || comp === "sopn" || comp === "mahang" || (/(pn|part)/.test(comp) && !/(snbn|picklip|pickslip)/.test(comp)))) {
        genericPn = val;
      } else if (!dc && (comp === "dc" || comp === "datecode" || comp === "mfg" || comp === "ngaysx")) {
        dc = val;
      } else if (!name && !isChemicalExpiryHeader(k) && /(ten hoa chat|hoa chat|chemical|cleaner|ten|name|description|desc)/.test(norm)) {
        name = val;
      }
    }

    if (!name) {
      for (var j = 0; j < keys.length; j++) {
        var k2 = keys[j];
        if (k2 === "_row" || String(k2).trim().toUpperCase() === "ID") continue;
        var norm2 = normalizeVietnamese(k2);
        var comp2 = norm2.replace(/[^a-z0-9]/g, "");
        if (
          isChemicalExpiryHeader(k2) ||
          /^(picklip|pickslip|psl|pslno|snbn|snbatchno|snbatch|batchno|batch|lot|lotno|sn|pn|partno|partnumber|mapn|ma|sopn|mahang|dc)$/.test(comp2) ||
          /(pn|part)/.test(comp2)
        ) {
          continue;
        }
        var v2 = String(chemRow[k2] == null ? "" : chemRow[k2]).trim();
        if (v2 && v2 !== "—") {
          name = v2;
          break;
        }
      }
    }

    var resolvedActualPn = actualPn || genericPn || "";
    var primaryPn = resolvedActualPn || taskPn || "";
    var expInfo = getChemicalExpiryStatus(chemRow, nowInput);
    var resolvedName = name || primaryPn || "";
    return {
      name: resolvedName,
      dc: name || dc,
      pn: primaryPn,
      taskPn: taskPn,
      actualPn: resolvedActualPn,
      batch: batch,
      psl: psl,
      expiryDate: expInfo.dateStr || "",
      expiryInfo: expInfo,
      row: chemRow
    };
  }

  function formatUsedCleanerBlock(specsOrList) {
    var list = Array.isArray(specsOrList) ? specsOrList : [specsOrList];
    var lines = [];
    for (var i = 0; i < list.length; i++) {
      var specs = list[i];
      if (!specs || typeof specs !== "object") continue;
      var dc = String(specs.dc || "").trim();
      var pn = String(specs.pn || "").trim();
      var batch = String(specs.batch || "").trim();
      var psl = String(specs.psl || "").trim();
      if (!dc && !pn && !batch && !psl) continue;
      lines.push(
        "D/C: " + (dc || "___") +
        " P/N: " + (pn || "___") +
        " SN/BATCHNO: " + (batch || "___") +
        " PSL: " + (psl || "___")
      );
    }
    if (lines.length === 0) return "";
    return "used cleaner:\n" + lines.join("\n");
  }

  function parseChemicalCodesList(rawValue) {
    var raw = String(rawValue == null ? "" : rawValue).trim();
    if (!raw || raw === "—") return [];
    var parts = raw.split(/[,;\r\n|]+/);
    var out = [];
    var seen = {};
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i].trim();
      if (!p || p === "—") continue;
      var k = normalizeVietnamese(p);
      if (k && !seen[k]) {
        seen[k] = true;
        out.push(p);
      }
    }
    return out;
  }

  function getTaskRowChemicalLink(taskRow) {
    if (!taskRow || typeof taskRow !== "object") return "";
    var keys = Object.keys(taskRow);
    for (var i = 0; i < keys.length; i++) {
      if (isChemicalLinkColumn(keys[i])) {
        var v = String(taskRow[keys[i]] == null ? "" : taskRow[keys[i]]).trim();
        if (v && v !== "—") return v;
      }
    }
    return "";
  }

  function isCleanOrChemicalTaskRow(taskRow) {
    return Boolean(getTaskRowChemicalLink(taskRow));
  }

  /**
   * Liên kết cột "hóa chất" / "hoa chat" từ Phần 1 (DATA TASK SEARCH) sang Phần 5 (hoa chat):
   * - CHỈ hoạt động khi cột hóa chất của dòng task có dữ liệu (cột trống -> không gợi ý).
   * - Hỗ trợ 1 hoặc nhiều P/N (ngăn cách bằng dấu phẩy, chấm phẩy hoặc xuống dòng).
   * - Ưu tiên so khớp chính xác theo P/N / MÃ, sau đó tới tên hóa chất; xếp còn hạn lên đầu.
   */
  function findChemicalsForTaskRow(taskRow, chemRows, nowInput) {
    var linkedValue = getTaskRowChemicalLink(taskRow);
    if (!linkedValue) {
      return { linkedValue: "", hasChemical: false, codes: [], groups: [], items: [] };
    }

    var codes = parseChemicalCodesList(linkedValue);
    var statusOrder = { valid: 0, none: 1, expiring_soon: 2, expired: 3 };
    var allChem = Array.isArray(chemRows) ? chemRows : [];

    function matchSingleCode(codeStr) {
      var codeNorm = normalizeVietnamese(codeStr);
      var codeComp = codeNorm.replace(/[^a-z0-9]/g, "");
      var matched = [];

      for (var i = 0; i < allChem.length; i++) {
        var cr = allChem[i];
        if (!cr || typeof cr !== "object") continue;
        var specs = extractChemicalSpecs(cr, nowInput);
        var pnNorm = normalizeVietnamese(specs.pn);
        var pnComp = pnNorm.replace(/[^a-z0-9]/g, "");
        var taskPnNorm = normalizeVietnamese(specs.taskPn || "");
        var taskPnComp = taskPnNorm.replace(/[^a-z0-9]/g, "");
        var nameNorm = normalizeVietnamese(specs.name);

        var score = 0;
        if ((pnNorm && pnNorm === codeNorm) || (taskPnNorm && taskPnNorm === codeNorm)) score = 100;
        else if ((pnComp && codeComp && pnComp === codeComp) || (taskPnComp && codeComp && taskPnComp === codeComp)) score = 95;
        else if (
          (pnNorm && codeNorm.length >= 3 && (pnNorm.indexOf(codeNorm) !== -1 || codeNorm.indexOf(pnNorm) !== -1)) ||
          (taskPnNorm && codeNorm.length >= 3 && (taskPnNorm.indexOf(codeNorm) !== -1 || codeNorm.indexOf(taskPnNorm) !== -1))
        ) score = 70;
        else if (nameNorm && nameNorm === codeNorm) score = 60;
        else if (nameNorm && codeNorm.length >= 3 && nameNorm.indexOf(codeNorm) !== -1) score = 40;
        else {
          var hay = normalizeVietnamese(Object.keys(cr).filter(function (k) { return k !== "_row"; }).map(function (k) { return cr[k]; }).join(" "));
          if (codeNorm.length >= 3 && hay.indexOf(codeNorm) !== -1) score = 20;
        }

        if (score > 0) {
          var isExpiredLot = specs.expiryInfo && specs.expiryInfo.status === "expired";
          var hasExpiryDays = specs.expiryInfo && typeof specs.expiryInfo.daysRemaining === "number";
          matched.push({
            specs: specs,
            score: score,
            statusRank: isExpiredLot ? 2 : (hasExpiryDays ? 0 : 1),
            daysRemaining: hasExpiryDays ? specs.expiryInfo.daysRemaining : Number.POSITIVE_INFINITY
          });
        }
      }

      matched.sort(function (a, b) {
        if (a.statusRank !== b.statusRank) return a.statusRank - b.statusRank;
        if (b.score !== a.score) return b.score - a.score;
        if (a.daysRemaining !== b.daysRemaining) return a.daysRemaining - b.daysRemaining;
        return a.specs.name.localeCompare(b.specs.name);
      });

      return matched.map(function (m) { return m.specs; });
    }

    var groups = [];
    var combinedItems = [];
    var seenRows = [];

    for (var c = 0; c < codes.length; c++) {
      var codeItems = matchSingleCode(codes[c]);
      groups.push({ code: codes[c], items: codeItems });
      for (var k = 0; k < codeItems.length; k++) {
        if (seenRows.indexOf(codeItems[k].row) === -1) {
          seenRows.push(codeItems[k].row);
          combinedItems.push(codeItems[k]);
        }
      }
    }

    return {
      linkedValue: linkedValue,
      hasChemical: true,
      codes: codes,
      groups: groups,
      items: combinedItems
    };
  }

  /**
   * Lọc Phần 5 hỗ trợ thêm toán tử OR bằng dấu "|" khi liên kết từ task có nhiều P/N (vd: "EC-1300L | CEL-100").
   */
  function filterChemicalRowsOr(rows, visibleHeaders, query, column) {
    var qStr = String(query == null ? "" : query).trim();
    if (!qStr || qStr.indexOf("|") === -1 || (column && column !== "all")) {
      return filterRows(rows, visibleHeaders, qStr, column);
    }
    var branches = qStr.split("|").map(function (b) { return b.trim(); }).filter(Boolean);
    if (branches.length <= 1) {
      return filterRows(rows, visibleHeaders, branches[0] || "", column);
    }
    var result = [];
    var seen = [];
    for (var b = 0; b < branches.length; b++) {
      var matched = filterRows(rows, visibleHeaders, branches[b], "all");
      for (var m = 0; m < matched.length; m++) {
        if (seen.indexOf(matched[m]) === -1) {
          seen.push(matched[m]);
          result.push(matched[m]);
        }
      }
    }
    return result;
  }

  function shouldDisableRecordSuggestions(colName) {
    var comp = normalizeVietnamese(colName).replace(/[^a-z0-9]/g, "");
    return comp === "picklip" || comp === "pickslip";
  }

  /**
   * Lọc danh sách hóa chất từ Phần 5 cho ô tìm kiếm cột "hóa chất" ở Phần 1:
   * - Cho phép tìm theo cả TÊN hóa chất hoặc P/N (hỗ trợ tiếng Việt không dấu).
   * - Mỗi mục trả về P/N chuẩn để lưu riêng P/N khi người dùng chọn.
   */
  function filterChemicalOptionsForPicker(chemRows, query, limit) {
    var rows = Array.isArray(chemRows) ? chemRows : [];
    var maxItems = Math.max(1, Number(limit) || 15);
    var statusRank = { valid: 0, none: 1, expiring_soon: 2, expired: 3 };
    var byKey = {};

    for (var i = 0; i < rows.length; i++) {
      var cr = rows[i];
      if (!cr || typeof cr !== "object") continue;
      var sp = extractChemicalSpecs(cr);
      var actualPn = String(sp.actualPn || sp.pn || "").trim();
      var taskPn = String(sp.taskPn || "").trim();
      var saveVal = actualPn || taskPn || sp.name;
      if (!saveVal) continue;
      var key = normalizeVietnamese(taskPn + "|" + saveVal + "|" + sp.name);
      var st = sp.expiryInfo ? sp.expiryInfo.status : "none";
      var rank = statusRank[st] !== undefined ? statusRank[st] : 1;

      if (!byKey[key] || rank < byKey[key].rank) {
        byKey[key] = {
          pn: saveVal,
          actualPn: actualPn,
          taskPn: taskPn,
          hasExplicitPn: Boolean(actualPn || taskPn),
          name: sp.name || saveVal,
          expiryDate: sp.expiryDate || "",
          status: st,
          rank: rank
        };
      }
    }

    var all = Object.keys(byKey).map(function (k) { return byKey[k]; });
    var tokens = tokenizeQuery(query);
    if (tokens.length === 0) {
      all.sort(function (a, b) {
        if (a.rank !== b.rank) return a.rank - b.rank;
        return a.pn.localeCompare(b.pn);
      });
      return all.slice(0, maxItems);
    }

    var normQ = normalizeVietnamese(query);
    var scored = [];
    for (var j = 0; j < all.length; j++) {
      var item = all[j];
      var pnNorm = normalizeVietnamese(item.pn);
      var taskPnNorm = normalizeVietnamese(item.taskPn);
      var nameNorm = normalizeVietnamese(item.name);
      var hay = pnNorm + " " + taskPnNorm + " " + nameNorm;
      var ok = true;
      for (var t = 0; t < tokens.length; t++) {
        if (hay.indexOf(tokens[t]) === -1) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      var score = 0;
      if (pnNorm === normQ || taskPnNorm === normQ) score += 100;
      else if ((pnNorm && pnNorm.indexOf(normQ) === 0) || (taskPnNorm && taskPnNorm.indexOf(normQ) === 0)) score += 60;
      else if (nameNorm.indexOf(normQ) !== -1) score += 40;
      else score += 10;
      scored.push({ item: item, score: score });
    }

    scored.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      if (a.item.rank !== b.item.rank) return a.item.rank - b.item.rank;
      return a.item.pn.localeCompare(b.item.pn);
    });

    return scored.slice(0, maxItems).map(function (x) { return x.item; });
  }

  /**
   * Formats a row (and optional FEFO used cleaner block) into clean plain text for AirDrop / QR / Clipboard.
   */
  function formatRecordShareText(row, headers, partKey, chemRows) {
    var r = row && typeof row === "object" ? row : {};
    var cols = Array.isArray(headers) && headers.length > 0
      ? headers.slice()
      : Object.keys(r);
    var seen = {};
    var lines = [];

    cols.forEach(function (col) {
      var k = String(col || "").trim();
      if (!k || k === "_row" || k === "_embeddedCleanerBlock" || seen[k]) return;
      seen[k] = true;
      var val = String(r[k] != null ? r[k] : "").trim();
      if (!val || val === "—") return;
      lines.push(k + ": " + val);
    });

    var cleanerBlock = "";
    if (partKey === "part1" && Array.isArray(chemRows) && chemRows.length > 0) {
      var taskChem = findChemicalsForTaskRow(r, chemRows);
      if (taskChem && taskChem.hasChemical && Array.isArray(taskChem.groups)) {
        var bestList = [];
        taskChem.groups.forEach(function (grp) {
          var usable = grp.items.find(function (sp) {
            return !sp.expiryInfo || sp.expiryInfo.status !== "expired";
          });
          if (usable) bestList.push(usable);
        });
        if (bestList.length > 0) {
          cleanerBlock = formatUsedCleanerBlock(bestList);
        }
      }
    }

    var title = String(
      r["CONTENT"] ||
      r["Nội dụng WO"] ||
      r["Nội dung WO"] ||
      r["TÊN HÓA CHẤT"] ||
      r["P/N"] ||
      r["TASK"] ||
      r["A/C"] ||
      "Tra Cứu Cabin"
    ).trim();
    if (title.length > 80) title = title.slice(0, 77) + "...";

    var fullText = lines.join("\n");
    if (cleanerBlock) {
      fullText = (fullText ? fullText + "\n\n" : "") + cleanerBlock;
    }

    return {
      title: title || "Tra Cứu Cabin",
      text: fullText,
      cleanerBlock: cleanerBlock
    };
  }

  function utf8StringToBase64Url(str) {
    var input = String(str || "");
    var binary = "";
    if (typeof TextEncoder !== "undefined") {
      var bytes = new TextEncoder().encode(input);
      for (var i = 0; i < bytes.length; i += 1) {
        binary += String.fromCharCode(bytes[i]);
      }
    } else {
      binary = unescape(encodeURIComponent(input));
    }
    var b64 = typeof btoa === "function"
      ? btoa(binary)
      : Buffer.from(binary, "binary").toString("base64");
    return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function base64UrlToUtf8String(token) {
    var b64 = String(token || "").replace(/-/g, "+").replace(/_/g, "/");
    while (b64.length % 4 !== 0) b64 += "=";
    var binary = typeof atob === "function"
      ? atob(b64)
      : Buffer.from(b64, "base64").toString("binary");
    if (typeof TextDecoder !== "undefined") {
      var bytes = new Uint8Array(binary.length);
      for (var i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i);
      }
      return new TextDecoder().decode(bytes);
    }
    return decodeURIComponent(escape(binary));
  }

  /**
   * Encodes a shared task/record payload into a compact URL-safe token (#share=...).
   */
  function encodeSharePayload(payload) {
    var p = payload && typeof payload === "object" ? payload : {};
    var srcRow = p.row && typeof p.row === "object" ? p.row : {};
    var compactRow = {};
    var keys = Array.isArray(p.headers) && p.headers.length > 0
      ? p.headers
      : Object.keys(srcRow);

    keys.forEach(function (k) {
      var key = String(k || "").trim();
      if (!key || key === "_row" || key === "_embeddedCleanerBlock") return;
      var val = String(srcRow[key] != null ? srcRow[key] : "").trim();
      if (val && val !== "—") {
        compactRow[key] = val;
      }
    });

    var compact = {
      v: 1,
      p: String(p.partKey || "part1"),
      r: compactRow
    };
    if (p.cleanerBlock) {
      compact.c = String(p.cleanerBlock).trim();
    }
    return utf8StringToBase64Url(JSON.stringify(compact));
  }

  /**
   * Decodes a #share=... hash or token back into { partKey, row, headers, cleanerBlock }.
   */
  function decodeSharePayload(rawHashOrToken) {
    var raw = String(rawHashOrToken || "").trim();
    if (!raw) return null;
    var match = raw.match(/(?:^|[#?&])share=([^&#]+)/);
    var token = match ? match[1] : raw.replace(/^#/, "");
    if (!token) return null;

    try {
      var jsonStr = base64UrlToUtf8String(token);
      var parsed = JSON.parse(jsonStr);
      if (!parsed || typeof parsed !== "object" || !parsed.r || typeof parsed.r !== "object" || Array.isArray(parsed.r)) {
        return null;
      }
      var cleanRow = {};
      var headers = [];
      Object.keys(parsed.r).forEach(function (k) {
        var key = String(k || "").trim();
        if (!key) return;
        headers.push(key);
        cleanRow[key] = String(parsed.r[k] != null ? parsed.r[k] : "");
      });
      if (headers.length === 0 && !parsed.c) return null;
      return {
        partKey: String(parsed.p || "part1"),
        row: cleanRow,
        headers: headers,
        cleanerBlock: String(parsed.c || "")
      };
    } catch (_e) {
      return null;
    }
  }

  function buildShareableUrl(baseHref, payload) {
    var cleanBase = String(baseHref || "").split("#")[0].split("?")[0];
    var token = encodeSharePayload(payload);
    return cleanBase + "#share=" + token;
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
    normalizeAiDraftForPart2: normalizeAiDraftForPart2,
    parseAiAnswerBlocks: parseAiAnswerBlocks,
    parseAiInlineSegments: parseAiInlineSegments,
    collectDistinctFieldValues: collectDistinctFieldValues,
    suggestPart1ContentAndTask: suggestPart1ContentAndTask,
    getRecordFieldMode: getRecordFieldMode,
    shouldDisableRecordSuggestions: shouldDisableRecordSuggestions,
    suggestRecordFieldValues: suggestRecordFieldValues,
    filterChemicalOptionsForPicker: filterChemicalOptionsForPicker,
    isChemicalExpiryHeader: isChemicalExpiryHeader,
    parseFlexibleDate: parseFlexibleDate,
    getChemicalExpiryStatus: getChemicalExpiryStatus,
    isChemicalLinkColumn: isChemicalLinkColumn,
    parseChemicalCodesList: parseChemicalCodesList,
    extractChemicalSpecs: extractChemicalSpecs,
    formatUsedCleanerBlock: formatUsedCleanerBlock,
    getTaskRowChemicalLink: getTaskRowChemicalLink,
    isCleanOrChemicalTaskRow: isCleanOrChemicalTaskRow,
    findChemicalsForTaskRow: findChemicalsForTaskRow,
    filterChemicalRowsOr: filterChemicalRowsOr,
    findAircraftInConf: findAircraftInConf,
    detectAircraftTypeForInput: detectAircraftTypeForInput,
    filterAircraftOptions: filterAircraftOptions,
    formatRecordShareText: formatRecordShareText,
    encodeSharePayload: encodeSharePayload,
    decodeSharePayload: decodeSharePayload,
    buildShareableUrl: buildShareableUrl
  };
});
