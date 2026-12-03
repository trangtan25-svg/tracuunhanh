/**
 * Pure Search Engine for SheetSearch Portal.
 * Supports Vietnamese diacritic-insensitive matching, multi-token AND search,
 * column scoping, pagination, and safe match-segment extraction (no innerHTML injection).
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

  /**
   * Filter rows by query tokens and optional column restriction.
   * @param {Array<Object>} rows
   * @param {Array<string>} headers
   * @param {string} query
   * @param {string} column - "all" or an exact header name
   * @returns {Array<Object>}
   */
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

  /**
   * Slice rows for pagination.
   */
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

  /**
   * Split text into plain vs highlighted segments using diacritic-insensitive matching.
   * Safe for DOM textContent construction (prevents XSS).
   * @param {string} text
   * @param {string} query
   * @returns {Array<{ text: string, match: boolean }>}
   */
  function getHighlightSegments(text, query) {
    var raw = String(text == null ? "" : text);
    var tokens = tokenizeQuery(query);
    if (!raw || tokens.length === 0) {
      return [{ text: raw, match: false }];
    }

    // Build mapping from normalized char index back to original string index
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

    // Collect match ranges [startOrig, endOrigExclusive]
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
        // Include any trailing combining marks attached to the last matched character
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

    // Merge overlapping intervals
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

  return {
    normalizeVietnamese: normalizeVietnamese,
    tokenizeQuery: tokenizeQuery,
    filterRows: filterRows,
    paginateRows: paginateRows,
    getHighlightSegments: getHighlightSegments
  };
});
