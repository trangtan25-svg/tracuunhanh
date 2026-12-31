/**
 * Zero-dependency QR Code Model 2 generator (Byte mode UTF-8, Versions 1..20, ECC M/L).
 * Designed to run 100% offline in browsers (PWA + Apps Script) and Node tests.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  root.QrCodeGen = api;
})(typeof globalThis !== "undefined" ? globalThis : window, function () {
  "use strict";

  // Galois Field GF(256) with primitive polynomial 0x11D
  var GF_EXP = new Array(512);
  var GF_LOG = new Array(256);
  (function initGf() {
    var x = 1;
    for (var i = 0; i < 255; i += 1) {
      GF_EXP[i] = x;
      GF_LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (var j = 255; j < 512; j += 1) {
      GF_EXP[j] = GF_EXP[j - 255];
    }
    GF_LOG[0] = 0;
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return GF_EXP[GF_LOG[a] + GF_LOG[b]];
  }

  function rsGeneratorPoly(ecLen) {
    var poly = [1];
    for (var i = 0; i < ecLen; i += 1) {
      var factor = [1, GF_EXP[i]];
      var next = new Array(poly.length + 1);
      for (var k = 0; k < next.length; k += 1) next[k] = 0;
      for (var p = 0; p < poly.length; p += 1) {
        next[p] ^= gfMul(poly[p], factor[0]);
        next[p + 1] ^= gfMul(poly[p], factor[1]);
      }
      poly = next;
    }
    return poly;
  }

  function rsComputeEc(dataBytes, ecLen) {
    var gen = rsGeneratorPoly(ecLen);
    var res = new Array(dataBytes.length + ecLen);
    for (var i = 0; i < dataBytes.length; i += 1) res[i] = dataBytes[i];
    for (var j = dataBytes.length; j < res.length; j += 1) res[j] = 0;
    for (var d = 0; d < dataBytes.length; d += 1) {
      var coef = res[d];
      if (coef !== 0) {
        for (var g = 0; g < gen.length; g += 1) {
          res[d + g] ^= gfMul(gen[g], coef);
        }
      }
    }
    return res.slice(dataBytes.length);
  }

  // Alignment pattern centers for Versions 1..20 (ISO/IEC 18004 Table E.1)
  var ALIGNMENT_POS = [
    [],
    [6, 18],
    [6, 22],
    [6, 26],
    [6, 30],
    [6, 34],
    [6, 22, 38],
    [6, 24, 42],
    [6, 26, 46],
    [6, 28, 50],
    [6, 30, 54],
    [6, 32, 58],
    [6, 34, 62],
    [6, 26, 46, 66],
    [6, 26, 48, 70],
    [6, 26, 50, 74],
    [6, 30, 54, 78],
    [6, 30, 56, 82],
    [6, 30, 58, 86],
    [6, 34, 62, 90]
  ];

  // ISO/IEC 18004 Table 9 RS blocks for versions 1..20
  // Each entry: [ecPerBlock, g1Count, g1Data, g2Count, g2Data]
  var EC_TABLE = {
    L: [
      [7, 1, 19, 0, 0],
      [10, 1, 34, 0, 0],
      [15, 1, 55, 0, 0],
      [20, 1, 80, 0, 0],
      [26, 1, 108, 0, 0],
      [18, 2, 68, 0, 0],
      [20, 2, 78, 0, 0],
      [24, 2, 97, 0, 0],
      [30, 2, 116, 0, 0],
      [18, 2, 68, 2, 69],
      [20, 4, 81, 0, 0],
      [24, 2, 92, 2, 93],
      [26, 4, 107, 0, 0],
      [30, 3, 115, 1, 116],
      [22, 5, 87, 1, 88],
      [24, 5, 98, 1, 99],
      [28, 1, 107, 5, 108],
      [30, 5, 120, 1, 121],
      [28, 3, 113, 4, 114],
      [28, 3, 107, 5, 108]
    ],
    M: [
      [10, 1, 16, 0, 0],
      [16, 1, 28, 0, 0],
      [26, 1, 44, 0, 0],
      [18, 2, 32, 0, 0],
      [24, 2, 43, 0, 0],
      [16, 4, 27, 0, 0],
      [18, 4, 31, 0, 0],
      [22, 2, 38, 2, 39],
      [22, 3, 36, 2, 37],
      [26, 4, 43, 1, 44],
      [30, 1, 50, 4, 51],
      [22, 6, 36, 2, 37],
      [22, 8, 37, 1, 38],
      [24, 4, 40, 5, 41],
      [24, 5, 41, 5, 42],
      [28, 7, 45, 3, 46],
      [28, 10, 46, 1, 47],
      [26, 9, 43, 4, 44],
      [26, 3, 44, 11, 45],
      [26, 3, 41, 13, 42]
    ]
  };

  var ECC_FORMAT_BITS = { M: 0, L: 1 };

  function encodeUtf8Bytes(str) {
    var input = String(str == null ? "" : str);
    if (typeof TextEncoder !== "undefined") {
      return Array.prototype.slice.call(new TextEncoder().encode(input));
    }
    var encoded = unescape(encodeURIComponent(input));
    var out = new Array(encoded.length);
    for (var i = 0; i < encoded.length; i += 1) {
      out[i] = encoded.charCodeAt(i);
    }
    return out;
  }

  function getTotalDataBytes(entry) {
    return entry[1] * entry[2] + entry[3] * entry[4];
  }

  function selectVersionAndLevel(byteLen, preferredLevel) {
    var level = preferredLevel === "L" ? "L" : "M";
    var list = EC_TABLE[level];
    for (var v = 1; v <= 20; v += 1) {
      var entry = list[v - 1];
      var countBits = v <= 9 ? 8 : 16;
      var headerBits = 4 + countBits;
      var neededBytes = Math.ceil((headerBits + byteLen * 8) / 8);
      if (neededBytes <= getTotalDataBytes(entry)) {
        return { version: v, level: level, entry: entry };
      }
    }
    // Fallback to level L if M overflows
    if (level !== "L") {
      var fallbackList = EC_TABLE.L;
      for (var v2 = 1; v2 <= 20; v2 += 1) {
        var entry2 = fallbackList[v2 - 1];
        var countBits2 = v2 <= 9 ? 8 : 16;
        var neededBytes2 = Math.ceil((4 + countBits2 + byteLen * 8) / 8);
        if (neededBytes2 <= getTotalDataBytes(entry2)) {
          return { version: v2, level: "L", entry: entry2 };
        }
      }
    }
    return null;
  }

  function buildDataCodewords(bytes, version, totalDataBytes) {
    var bitBuf = [];
    function pushBits(val, len) {
      for (var i = len - 1; i >= 0; i -= 1) {
        bitBuf.push((val >> i) & 1);
      }
    }

    // Mode indicator: Byte (0100)
    pushBits(4, 4);
    pushBits(bytes.length, version <= 9 ? 8 : 16);
    for (var i = 0; i < bytes.length; i += 1) {
      pushBits(bytes[i] & 0xff, 8);
    }

    var capacityBits = totalDataBytes * 8;
    var terminator = Math.min(4, capacityBits - bitBuf.length);
    for (var t = 0; t < terminator; t += 1) bitBuf.push(0);
    while (bitBuf.length % 8 !== 0) bitBuf.push(0);

    var codewords = [];
    for (var b = 0; b < bitBuf.length; b += 8) {
      var byteVal = 0;
      for (var k = 0; k < 8; k += 1) {
        byteVal = (byteVal << 1) | bitBuf[b + k];
      }
      codewords.push(byteVal);
    }

    var pad = [0xec, 0x11];
    var pi = 0;
    while (codewords.length < totalDataBytes) {
      codewords.push(pad[pi % 2]);
      pi += 1;
    }
    return codewords;
  }

  function interleaveBlocks(dataCodewords, entry) {
    var ecLen = entry[0];
    var blocks = [];
    var ecBlocks = [];
    var offset = 0;
    var i;

    for (i = 0; i < entry[1]; i += 1) {
      var blk1 = dataCodewords.slice(offset, offset + entry[2]);
      offset += entry[2];
      blocks.push(blk1);
      ecBlocks.push(rsComputeEc(blk1, ecLen));
    }
    for (i = 0; i < entry[3]; i += 1) {
      var blk2 = dataCodewords.slice(offset, offset + entry[4]);
      offset += entry[4];
      blocks.push(blk2);
      ecBlocks.push(rsComputeEc(blk2, ecLen));
    }

    var maxDataLen = entry[3] > 0 ? Math.max(entry[2], entry[4]) : entry[2];
    var out = [];
    var col, r;
    for (col = 0; col < maxDataLen; col += 1) {
      for (r = 0; r < blocks.length; r += 1) {
        if (col < blocks[r].length) out.push(blocks[r][col]);
      }
    }
    for (col = 0; col < ecLen; col += 1) {
      for (r = 0; r < ecBlocks.length; r += 1) {
        out.push(ecBlocks[r][col]);
      }
    }
    return out;
  }

  function computeFormatBits(level, maskPattern) {
    var data = (ECC_FORMAT_BITS[level] << 3) | (maskPattern & 7);
    var v = data << 10;
    for (var i = 14; i >= 10; i -= 1) {
      if ((v >> i) & 1) v ^= 0x537 << (i - 10);
    }
    return ((data << 10) | v) ^ 0x5412;
  }

  function computeVersionBits(version) {
    var v = version << 12;
    for (var i = 17; i >= 12; i -= 1) {
      if ((v >> i) & 1) v ^= 0x1f25 << (i - 12);
    }
    return (version << 12) | v;
  }

  function createEmptyMatrix(size) {
    var modules = new Array(size);
    var isFunc = new Array(size);
    for (var r = 0; r < size; r += 1) {
      modules[r] = new Array(size);
      isFunc[r] = new Array(size);
      for (var c = 0; c < size; c += 1) {
        modules[r][c] = 0;
        isFunc[r][c] = false;
      }
    }
    return { size: size, modules: modules, isFunc: isFunc };
  }

  function setFuncModule(m, r, c, dark) {
    m.modules[r][c] = dark ? 1 : 0;
    m.isFunc[r][c] = true;
  }

  function drawFinderAndSeparators(m, topR, leftC) {
    var size = m.size;
    for (var dr = -1; dr <= 7; dr += 1) {
      for (var dc = -1; dc <= 7; dc += 1) {
        var r = topR + dr;
        var c = leftC + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        var inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        var dist = Math.max(Math.abs(dr - 3), Math.abs(dc - 3));
        var dark = inOuter && (dist === 3 || dist === 1 || dist === 0);
        setFuncModule(m, r, c, dark);
      }
    }
  }

  function drawAlignmentPattern(m, centerR, centerC) {
    for (var dr = -2; dr <= 2; dr += 1) {
      for (var dc = -2; dc <= 2; dc += 1) {
        var dist = Math.max(Math.abs(dr), Math.abs(dc));
        setFuncModule(m, centerR + dr, centerC + dc, dist !== 1);
      }
    }
  }

  function placeFunctionPatterns(m, version) {
    var size = m.size;
    drawFinderAndSeparators(m, 0, 0);
    drawFinderAndSeparators(m, 0, size - 7);
    drawFinderAndSeparators(m, size - 7, 0);

    // Timing patterns
    for (var i = 8; i < size - 8; i += 1) {
      var dark = i % 2 === 0;
      setFuncModule(m, 6, i, dark);
      setFuncModule(m, i, 6, dark);
    }

    // Alignment patterns (skip only the 3 corners overlapping Finder patterns; draw along timing strips!)
    var centers = ALIGNMENT_POS[version - 1] || [];
    var lastCenterIdx = centers.length - 1;
    for (var ai = 0; ai < centers.length; ai += 1) {
      for (var aj = 0; aj < centers.length; aj += 1) {
        if (
          (ai === 0 && aj === 0) ||
          (ai === 0 && aj === lastCenterIdx) ||
          (ai === lastCenterIdx && aj === 0)
        ) {
          continue;
        }
        drawAlignmentPattern(m, centers[ai], centers[aj]);
      }
    }

    // Reserve format areas + dark module
    setFuncModule(m, size - 8, 8, true);
    for (var fi = 0; fi <= 8; fi += 1) {
      if (!m.isFunc[8][fi]) setFuncModule(m, 8, fi, false);
      if (!m.isFunc[fi][8]) setFuncModule(m, fi, 8, false);
    }
    for (var fj = 0; fj < 8; fj += 1) {
      setFuncModule(m, 8, size - 1 - fj, false);
      if (fj < 7) setFuncModule(m, size - 1 - fj, 8, false);
    }

    // Reserve / write version info for V >= 7
    if (version >= 7) {
      var vBits = computeVersionBits(version);
      for (var vi = 0; vi < 18; vi += 1) {
        var bit = ((vBits >> vi) & 1) === 1;
        var a = Math.floor(vi / 3);
        var b = vi % 3;
        setFuncModule(m, a, size - 11 + b, bit);
        setFuncModule(m, size - 11 + b, a, bit);
      }
    }
  }

  function placeCodewords(m, allBytes) {
    var size = m.size;
    var bitIdx = 0;
    var totalBits = allBytes.length * 8;
    var upward = true;

    for (var rightCol = size - 1; rightCol >= 1; rightCol -= 2) {
      if (rightCol === 6) rightCol = 5;
      for (var step = 0; step < size; step += 1) {
        var r = upward ? size - 1 - step : step;
        for (var dx = 0; dx < 2; dx += 1) {
          var c = rightCol - dx;
          if (!m.isFunc[r][c]) {
            var bit = 0;
            if (bitIdx < totalBits) {
              bit = (allBytes[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1;
              bitIdx += 1;
            }
            m.modules[r][c] = bit;
          }
        }
      }
      upward = !upward;
    }
  }

  function maskBit(maskIdx, r, c) {
    switch (maskIdx) {
      case 0: return ((r + c) % 2) === 0;
      case 1: return (r % 2) === 0;
      case 2: return (c % 3) === 0;
      case 3: return ((r + c) % 3) === 0;
      case 4: return ((Math.floor(r / 2) + Math.floor(c / 3)) % 2) === 0;
      case 5: return (((r * c) % 2) + ((r * c) % 3)) === 0;
      case 6: return ((((r * c) % 2) + ((r * c) % 3)) % 2) === 0;
      case 7: return ((((r + c) % 2) + ((r * c) % 3)) % 2) === 0;
      default: return false;
    }
  }

  function writeFormatBits(modules, size, level, maskIdx) {
    var fmt = computeFormatBits(level, maskIdx);
    var i, bit;
    for (i = 0; i <= 5; i += 1) {
      bit = (fmt >> (14 - i)) & 1;
      modules[8][i] = bit;
    }
    modules[8][7] = (fmt >> 8) & 1;
    modules[8][8] = (fmt >> 7) & 1;
    modules[7][8] = (fmt >> 6) & 1;
    for (i = 0; i <= 5; i += 1) {
      modules[5 - i][8] = (fmt >> (5 - i)) & 1;
    }
    for (i = 0; i < 7; i += 1) {
      modules[size - 1 - i][8] = (fmt >> (14 - i)) & 1;
    }
    for (i = 0; i < 8; i += 1) {
      modules[8][size - 8 + i] = (fmt >> (7 - i)) & 1;
    }
    modules[size - 8][8] = 1;
  }

  function scoreMaskPenalty(modules, size) {
    var penalty = 0;
    var r, c, run, prev;

    // Rule 1: 5+ same-color in row or col
    for (r = 0; r < size; r += 1) {
      run = 0;
      prev = -1;
      for (c = 0; c < size; c += 1) {
        if (modules[r][c] === prev) {
          run += 1;
          if (run === 5) penalty += 3;
          else if (run > 5) penalty += 1;
        } else {
          prev = modules[r][c];
          run = 1;
        }
      }
    }
    for (c = 0; c < size; c += 1) {
      run = 0;
      prev = -1;
      for (r = 0; r < size; r += 1) {
        if (modules[r][c] === prev) {
          run += 1;
          if (run === 5) penalty += 3;
          else if (run > 5) penalty += 1;
        } else {
          prev = modules[r][c];
          run = 1;
        }
      }
    }

    // Rule 2: 2x2 same-color blocks
    for (r = 0; r < size - 1; r += 1) {
      for (c = 0; c < size - 1; c += 1) {
        var v = modules[r][c];
        if (v === modules[r][c + 1] && v === modules[r + 1][c] && v === modules[r + 1][c + 1]) {
          penalty += 3;
        }
      }
    }

    // Rule 3: Finder-like 1:1:3:1:1 patterns
    function checkFinderPatternLine(getter) {
      for (var idx = 0; idx <= size - 11; idx += 1) {
        var p0 = getter(idx), p1 = getter(idx + 1), p2 = getter(idx + 2), p3 = getter(idx + 3);
        var p4 = getter(idx + 4), p5 = getter(idx + 5), p6 = getter(idx + 6), p7 = getter(idx + 7);
        var p8 = getter(idx + 8), p9 = getter(idx + 9), p10 = getter(idx + 10);
        if (
          (p0 === 1 && p1 === 0 && p2 === 1 && p3 === 1 && p4 === 1 && p5 === 0 && p6 === 1 && p7 === 0 && p8 === 0 && p9 === 0 && p10 === 0) ||
          (p0 === 0 && p1 === 0 && p2 === 0 && p3 === 0 && p4 === 1 && p5 === 0 && p6 === 1 && p7 === 1 && p8 === 1 && p9 === 0 && p10 === 1)
        ) {
          penalty += 40;
        }
      }
    }
    for (r = 0; r < size; r += 1) {
      checkFinderPatternLine(function (colIdx) { return modules[r][colIdx]; });
    }
    for (c = 0; c < size; c += 1) {
      checkFinderPatternLine(function (rowIdx) { return modules[rowIdx][c]; });
    }

    // Rule 4: Dark ratio deviation from 50%
    var darkCount = 0;
    for (r = 0; r < size; r += 1) {
      for (c = 0; c < size; c += 1) {
        if (modules[r][c] === 1) darkCount += 1;
      }
    }
    var percent = (darkCount * 100) / (size * size);
    var prev5 = Math.floor(Math.abs(percent - 50) / 5);
    penalty += prev5 * 10;
    return penalty;
  }

  function applyBestMask(baseMatrix, level) {
    var size = baseMatrix.size;
    var bestMask = 0;
    var bestPenalty = Number.POSITIVE_INFINITY;
    var bestGrid = null;

    for (var mIdx = 0; mIdx < 8; mIdx += 1) {
      var candidate = new Array(size);
      for (var r = 0; r < size; r += 1) {
        candidate[r] = new Array(size);
        for (var c = 0; c < size; c += 1) {
          var bit = baseMatrix.modules[r][c];
          if (!baseMatrix.isFunc[r][c] && maskBit(mIdx, r, c)) {
            bit ^= 1;
          }
          candidate[r][c] = bit;
        }
      }
      writeFormatBits(candidate, size, level, mIdx);
      var pen = scoreMaskPenalty(candidate, size);
      if (pen < bestPenalty) {
        bestPenalty = pen;
        bestMask = mIdx;
        bestGrid = candidate;
      }
    }

    return { modules: bestGrid, maskPattern: bestMask };
  }

  /**
   * Encodes UTF-8 string into a QR matrix object { version, level, size, modules, byteLength }.
   * Returns { error } if payload exceeds Version 20 Byte capacity (858 bytes).
   */
  function generateMatrix(text, options) {
    var opts = options || {};
    var bytes = encodeUtf8Bytes(text);
    var choice = selectVersionAndLevel(bytes.length, opts.level || "M");
    if (!choice) {
      return {
        error: "Nội dung quá dài cho mã QR (" + bytes.length + " bytes, tối đa 858 bytes).",
        byteLength: bytes.length
      };
    }

    var version = choice.version;
    var level = choice.level;
    var entry = choice.entry;
    var size = version * 4 + 17;

    var dataCodewords = buildDataCodewords(bytes, version, getTotalDataBytes(entry));
    var interleaved = interleaveBlocks(dataCodewords, entry);

    var matrix = createEmptyMatrix(size);
    placeFunctionPatterns(matrix, version);
    placeCodewords(matrix, interleaved);

    var masked = applyBestMask(matrix, level);
    return {
      version: version,
      level: level,
      size: size,
      modules: masked.modules,
      maskPattern: masked.maskPattern,
      byteLength: bytes.length
    };
  }

  /**
   * Renders a crisp SVG string for embedding directly into a QR modal.
   */
  function renderSvg(text, options) {
    var res = generateMatrix(text, options);
    if (!res || res.error) return res;
    var margin = typeof (options && options.margin) === "number" ? options.margin : 4;
    var total = res.size + margin * 2;
    var parts = [
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + total + " " + total + '" shape-rendering="crispEdges" role="img" aria-label="Mã QR">',
      '<rect width="' + total + '" height="' + total + '" fill="#ffffff"/>',
      '<path fill="#0f172a" d="'
    ];
    for (var r = 0; r < res.size; r += 1) {
      var c = 0;
      while (c < res.size) {
        if (res.modules[r][c] === 1) {
          var runStart = c;
          while (c < res.size && res.modules[r][c] === 1) c += 1;
          parts.push("M" + (runStart + margin) + "," + (r + margin) + "h" + (c - runStart) + "v1h-" + (c - runStart) + "z");
        } else {
          c += 1;
        }
      }
    }
    parts.push('"/></svg>');
    return {
      svg: parts.join(""),
      version: res.version,
      level: res.level,
      size: res.size,
      byteLength: res.byteLength
    };
  }

  return {
    EC_TABLE: EC_TABLE,
    ALIGNMENT_POS: ALIGNMENT_POS,
    computeFormatBits: computeFormatBits,
    computeVersionBits: computeVersionBits,
    generateMatrix: generateMatrix,
    renderSvg: renderSvg
  };
});
