import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const Engine = require("../web/search-engine.js");
const QrCode = require("../web/qr-code.js");

const SAMPLE_HEADERS = ["Mã mục", "Tên", "Phân loại", "Ghi chú"];
const SAMPLE_ROWS = [
  {
    _row: 2,
    "Mã mục": "VT-101",
    "Tên": "Cảm biến áp suất thủy lực",
    "Phân loại": "Thiết bị đo",
    "Ghi chú": "Nguyễn Văn An phụ trách"
  },
  {
    _row: 3,
    "Mã mục": "TL-204",
    "Tên": "Quy trình kiểm tra định kỳ",
    "Phân loại": "Tài liệu SOP",
    "Ghi chú": "Đỗ Ngọc Linh duyệt"
  },
  {
    _row: 4,
    "Mã mục": "VT-125",
    "Tên": "Đồng hồ vạn năng Fluke 87V",
    "Phân loại": "Thiết bị đo",
    "Ghi chú": "Kho B - Tủ D3"
  }
];

test("normalizeVietnamese removes accents and maps đ -> d", () => {
  assert.equal(Engine.normalizeVietnamese("Nguyễn Văn Đạt"), "nguyen van dat");
  assert.equal(Engine.normalizeVietnamese("  Đồng Hồ Áp Suất  "), "dong ho ap suat");
});

test("filterRows supports Vietnamese diacritic-insensitive multi-token search", () => {
  const res = Engine.filterRows(SAMPLE_ROWS, SAMPLE_HEADERS, "cam bien thuy luc", "all");
  assert.equal(res.length, 1);
  assert.equal(res[0]["Mã mục"], "VT-101");

  const resMulti = Engine.filterRows(SAMPLE_ROWS, SAMPLE_HEADERS, "thiet bi do", "all");
  assert.equal(resMulti.length, 2);

  const resD = Engine.filterRows(SAMPLE_ROWS, SAMPLE_HEADERS, "dong ho", "all");
  assert.equal(resD.length, 1);
  assert.equal(resD[0]["Mã mục"], "VT-125");
});

test("filterRows scopes properly when a specific column is selected", () => {
  const inAll = Engine.filterRows(SAMPLE_ROWS, SAMPLE_HEADERS, "Kho B", "all");
  assert.equal(inAll.length, 1);

  const inWrongCol = Engine.filterRows(SAMPLE_ROWS, SAMPLE_HEADERS, "Kho B", "Tên");
  assert.equal(inWrongCol.length, 0);

  const inRightCol = Engine.filterRows(SAMPLE_ROWS, SAMPLE_HEADERS, "Kho B", "Ghi chú");
  assert.equal(inRightCol.length, 1);
});

test("paginateRows calculates pages and bounds safely", () => {
  const p1 = Engine.paginateRows(SAMPLE_ROWS, 1, 2);
  assert.equal(p1.items.length, 2);
  assert.equal(p1.totalPages, 2);
  assert.equal(p1.startIndex, 1);
  assert.equal(p1.endIndex, 2);

  const p2 = Engine.paginateRows(SAMPLE_ROWS, 2, 2);
  assert.equal(p2.items.length, 1);
  assert.equal(p2.startIndex, 3);
  assert.equal(p2.endIndex, 3);

  const overflowPage = Engine.paginateRows(SAMPLE_ROWS, 99, 2);
  assert.equal(overflowPage.page, 2);
});

test("getHighlightSegments preserves original Vietnamese diacritics per token", () => {
  const segs = Engine.getHighlightSegments("Đồng hồ vạn năng Fluke", "dong ho");
  assert.deepEqual(segs, [
    { text: "Đồng", match: true },
    { text: " ", match: false },
    { text: "hồ", match: true },
    { text: " vạn năng Fluke", match: false }
  ]);

  const noMatch = Engine.getHighlightSegments("Cảm biến", "xyz");
  assert.deepEqual(noMatch, [{ text: "Cảm biến", match: false }]);
});

test("normalizeDataset promotes Row 2 real headers when Row 1 is numeric indices", () => {
  const raw = {
    headers: ["1", "2", "3", "4"],
    rows: [
      { _row: 2, "1": "A/C", "2": "TYPE AC", "3": "MSN", "4": "SỐ GHẾ" },
      { _row: 3, "1": "B218", "2": "ATR72", "3": "877", "4": "68W" },
      { _row: 4, "1": "A897", "2": "A350", "3": "197", "4": "29J/36W/240Y" }
    ]
  };

  const normalized = Engine.normalizeDataset(raw);
  assert.deepEqual(normalized.headers, ["A/C", "TYPE AC", "MSN", "SỐ GHẾ"]);
  assert.equal(normalized.rows.length, 2);
  assert.equal(normalized.rows[0]["A/C"], "B218");
  assert.equal(normalized.rows[1]["SỐ GHẾ"], "29J/36W/240Y");

  const found = Engine.filterRows(normalized.rows, normalized.headers, "a897", "all");
  assert.equal(found.length, 1);
  assert.equal(found[0]["MSN"], "197");
});

test("normalizeDataset leaves normal text headers untouched", () => {
  const raw = {
    headers: ["A/C", "TYPE AC", "MSN"],
    rows: [{ _row: 2, "A/C": "A323", "TYPE AC": "A321", "MSN": "4669" }]
  };
  const normalized = Engine.normalizeDataset(raw);
  assert.deepEqual(normalized.headers, ["A/C", "TYPE AC", "MSN"]);
  assert.equal(normalized.rows.length, 1);
});

test("filterRows finds DATA TASK SEARCH records by Vietnamese text, TASK code, and new rows", () => {
  const headers = ["ID", "Funtion", "TYPE2", "A/C", "CONTENT", "TASK", "CAT"];
  const rows = [
    { _row: 584, ID: "520", Funtion: "CAB", TYPE2: "NÔI", "A/C": "B787", CONTENT: "THAY THẾ NÔI", TASK: "MNT-SOP-P58.4", CAT: "CAB-LV1" },
    { _row: 586, ID: "531", Funtion: "CAB", TYPE2: "test liên kết", "A/C": "A350", CONTENT: "test content", TASK: "1234567", CAT: "" }
  ];

  assert.equal(Engine.filterRows(rows, headers, "thay the noi", "all").length, 1);
  assert.equal(Engine.filterRows(rows, headers, "MNT-SOP-P58.4", "TASK").length, 1);
  assert.equal(Engine.filterRows(rows, headers, "test lien ket", "all").length, 1);
  assert.equal(Engine.filterRows(rows, headers, "1234567", "all").length, 1);
});

test("suggestTasksForWo filters by aircraft TYPE AC and ranks matching tasks", () => {
  const tasks = [
    { "A/C": "B787", TYPE2: "ATT SEAT", CONTENT: "Cabin Attendant Seat", TASK: "DMC-B787-ATT" },
    { "A/C": "A350", TYPE2: "FAK", CONTENT: "First Aid Kit inspection", TASK: "MP-A350-FAK" },
    { "A/C": "B787", TYPE2: "FAK", CONTENT: "First Aid Kit replacement door 1L", TASK: "AMM-B787-FAK-1L" }
  ];
  const res = Engine.suggestTasksForWo(tasks, "B787", "Check found fak door 1L opened", 4);
  assert.equal(res.length, 1);
  assert.equal(res[0]["TASK"], "AMM-B787-FAK-1L");
});

test("composeWoDraft builds Check found + item + location + condition syntax", () => {
  assert.equal(
    Engine.composeWoDraft({ item: "fak", location: "door 1l", condition: "opened" }),
    "Check found fak door 1l opened"
  );
  assert.equal(
    Engine.composeWoDraft({ item: "", location: "seat 12A", condition: "missing" }),
    "Check found seat 12A missing"
  );
});

test("composeDraftReply builds exact workType + detail + location + IAW + doc + REV + Check satis", () => {
  const reply = Engine.composeDraftReply({
    "Loại công việc": "replaced",
    detail: "fak",
    "Vị trí": "door 1l",
    "Tài liệu": "AMM 25-60-00",
    rev: "48"
  });
  assert.equal(
    reply,
    "replaced fak door 1l IAW AMM 25-60-00 REV 48 Check satis"
  );

  const partial = Engine.composeDraftReply({
    "Loại công việc": "checked",
    detail: "",
    "Vị trí": "door 1l",
    "Tài liệu": "AMM",
    rev: ""
  });
  assert.equal(partial, "checked door 1l IAW AMM REV ___ Check satis");
});

test("findDuplicateTasks detects exact and similar existing tasks for the same AC", () => {
  const existing = [
    {
      ID: "1",
      AC: "A874",
      "Tài liệu": "AMM",
      "Loại công việc": "replaced",
      "Vị trí": "door 1l",
      "Nội dụng WO": "Check found fak door 1L opened",
      "Nội dung trả lời": "replaced fak door 1l IAW AMM REV 48 Check satis"
    },
    {
      ID: "2",
      AC: "B218",
      "Tài liệu": "AMM",
      "Loại công việc": "checked",
      "Vị trí": "door 1l",
      "Nội dụng WO": "Check found fak door 1L opened"
    }
  ];

  const exactRes = Engine.findDuplicateTasks(existing, {
    AC: "a874",
    "Vị trí": "door 1L",
    "Nội dụng WO": "Check found fak door 1l opened"
  });
  assert.equal(exactRes.exact, true);
  assert.equal(exactRes.matches.length, 1);
  assert.equal(exactRes.matches[0].row.ID, "1");

  const similarRes = Engine.findDuplicateTasks(existing, {
    AC: "A874",
    "Vị trí": "door 1l",
    "Nội dụng WO": "Check found fak missing"
  });
  assert.equal(similarRes.exact, false);
  assert.equal(similarRes.matches.length, 1);
  assert.equal(similarRes.matches[0].level, "similar");

  const otherAc = Engine.findDuplicateTasks(existing, {
    AC: "A897",
    "Vị trí": "door 1l",
    "Nội dụng WO": "Check found fak door 1L opened"
  });
  assert.equal(otherAc.exact, false);
  assert.equal(otherAc.matches.length, 0);
});

test("suggestDocumentsForTask suggests TASK and CMM entries strictly from DATA TASK SEARCH", () => {
  const res = Engine.suggestDocumentsForTask({
    taskRows: [
      { "A/C": "A350", TYPE2: "PAX SEAT", CONTENT: "ADjust cable ghế Y and YD", TASK: "CMM 25-20-27 SUBTASK 2A page 8001" },
      { "A/C": "A350", TYPE2: "ATT SEAT", CONTENT: "Cabin Attendant Seat", TASK: "SD A350-A-25-22-XX-01001-04CA-A" },
      { "A/C": "A321", TYPE2: "EEL", CONTENT: "REPLACE BATTERY OF FLASH LIGHT", TASK: "CMM 25-60-02 TASK REPAIR B PAGE 35" }
    ],
    typeAc: "A350",
    queryText: "adjust cable",
    docFilterText: "cmm",
    limit: 10
  });

  const codes = res.map((r) => r.code);
  assert.ok(codes.includes("CMM 25-20-27 SUBTASK 2A page 8001"));
  assert.ok(!codes.includes("CMM 25-60-02 TASK REPAIR B PAGE 35"));
  assert.equal(res[0].source, "CMM");
});

test("extractCreatedTaskHistory and mergeSuggestionChips include previous values like adjusted", () => {
  const ctRows = [
    {
      ID: "1",
      AC: "A874",
      "Loại công việc": "adjusted",
      "Vị trí": "door 1l",
      "Nội dụng WO": "Check found seat belt door 1l twisted",
      "Nội dung trả lời": "adjusted seat belt door 1l IAW AMM REV 48 Check satis"
    }
  ];

  const hist = Engine.extractCreatedTaskHistory(ctRows);
  assert.deepEqual(hist.workTypes, ["adjusted"]);
  assert.deepEqual(hist.locations, ["door 1l"]);
  assert.deepEqual(hist.revs, ["48"]);
  assert.deepEqual(hist.items, ["seat belt"]);
  assert.deepEqual(hist.conditions, ["twisted"]);

  const mergedWt = Engine.mergeSuggestionChips(
    ["replaced", "checked"],
    hist.workTypes,
    ["Adjusted", "lubricated"],
    10
  );
  assert.deepEqual(mergedWt, ["replaced", "checked", "Adjusted", "lubricated"]);
});

test("filterAircraftOptions ranks prefix AC matches first and matches TYPE/MSN", () => {
  const conf = [
    { "A/C": "B218", "TYPE A/C": "ATR72", MSN: "877" },
    { "A/C": "A323", "TYPE A/C": "A321-R", MSN: "4669" },
    { "A/C": "A874", "TYPE A/C": "B787-10", MSN: "60290" },
    { "A/C": "A897", "TYPE A/C": "A350-B", MSN: "197" }
  ];

  const byPrefix = Engine.filterAircraftOptions(conf, "a8", 10);
  assert.deepEqual(byPrefix.map((r) => r["A/C"]), ["A874", "A897"]);

  const byType = Engine.filterAircraftOptions(conf, "787", 10);
  assert.deepEqual(byType.map((r) => r["A/C"]), ["A874"]);

  const allTop = Engine.filterAircraftOptions(conf, "", 2);
  assert.equal(allTop.length, 2);
});

test("detectAircraftTypeForInput & suggestDocumentsForTask match DATA CONF (AC/TYP AC) with DATA TASK SEARCH (AC)", () => {
  const confRows = [
    { AC: "VN-A874", "TYP AC": "B787-10", MSN: "60290" },
    { AC: "A323", "TYP AC": "A321-R", MSN: "4669" },
    { "A/C": "A897", "TYPE A/C": "A350-B", MSN: "197" },
    { AC: "A601", "TYP AC": "A321 NEO", MSN: "9001" }
  ];

  // Tìm được cả khi thiếu tiền tố VN- hoặc khác tên cột (AC / TYP AC)
  const resolved787 = Engine.detectAircraftTypeForInput(confRows, "A874");
  assert.equal(resolved787.acCode, "VN-A874");
  assert.equal(resolved787.typeAc, "B787-10");

  const resolved321R = Engine.detectAircraftTypeForInput(confRows, "A323");
  assert.equal(resolved321R.typeAc, "A321-R");

  const taskRows = [
    { AC: "B787", TYPE2: "PAX SEAT", CONTENT: "Seat cushion B787 common", TASK: "DMC-B787-A-25-20-00" },
    { "A/C": "B787-9", TYPE2: "PAX SEAT", CONTENT: "Only B787-9 task", TASK: "DMC-B787-9-ONLY" },
    { "A/C": "A321", TYPE2: "PAX SEAT", CONTENT: "Seat belt check A321", TASK: "AMM 25-21-00-200-001" },
    { "A/C": "A321 CEO", TYPE2: "PAX SEAT", CONTENT: "Only CEO seat", TASK: "AMM 25-21-CEO-ONLY" },
    { AC: "A350", TYPE2: "ATT SEAT", CONTENT: "Attendant seat A350", TASK: "SD A350-A-25-22" },
    { AC: "VN-A874", TYPE2: "GALLEY", CONTENT: "Tail-specific latch", TASK: "AMM 25-30-A874" }
  ];

  // Với A874 (TYP AC = B787-10): gợi ý B787 chung và VN-A874, loại B787-9, A321, A350
  const docs787 = Engine.suggestDocumentsForTask({
    taskRows,
    typeAc: resolved787.typeAc,
    acCode: resolved787.acCode,
    limit: 10
  });
  const codes787 = docs787.map((d) => d.code);
  assert.ok(codes787.includes("AMM 25-30-A874"));
  assert.ok(codes787.includes("DMC-B787-A-25-20-00"));
  assert.ok(!codes787.includes("DMC-B787-9-ONLY"));
  assert.ok(!codes787.includes("AMM 25-21-00-200-001"));
  assert.ok(!codes787.includes("SD A350-A-25-22"));

  // Với A323 (TYP AC = A321-R): gợi ý A321, loại A350 và B787
  const docs321R = Engine.suggestDocumentsForTask({
    taskRows,
    typeAc: resolved321R.typeAc,
    acCode: resolved321R.acCode,
    limit: 10
  });
  assert.deepEqual(
    docs321R.map((d) => d.code),
    ["AMM 25-21-00-200-001", "AMM 25-21-CEO-ONLY"]
  );

  // Với A601 (TYP AC = A321 NEO): gợi ý A321 chung, loại A321 CEO
  const resolvedNeo = Engine.detectAircraftTypeForInput(confRows, "A601");
  const docsNeo = Engine.suggestDocumentsForTask({
    taskRows,
    typeAc: resolvedNeo.typeAc,
    acCode: resolvedNeo.acCode,
    limit: 10
  });
  assert.deepEqual(docsNeo.map((d) => d.code), ["AMM 25-21-00-200-001"]);
});

test("extractConfEquipSpecs & filterPnRowsByAircraft filter DATA PN from DATA CONF AC selection", () => {
  const confRow = {
    AC: "VN-A874",
    "TYP AC": "B787-10",
    MSN: "60290",
    IFE: "EX3",
    FAK: "N/A",
    EEL: "EMPOWER"
  };
  const specs = Engine.extractConfEquipSpecs(confRow);
  assert.equal(specs.acCode, "VN-A874");
  assert.equal(specs.typeAc, "B787-10");
  assert.equal(specs.msn, "60290");
  assert.deepEqual(
    specs.items.map((x) => `${x.label}:${x.value}`),
    ["IFE:EX3", "EEL:EMPOWER"]
  );

  const pnRows = [
    { "A/C type": "A350", Type: "SEAT", "P/N": "PN-350-1", DESCRIPTION: "Attendant seat belt" },
    { "A/C type": "B787", Type: "SEAT", "P/N": "PN-787-GEN", DESCRIPTION: "Buckle Half Assembly EX3" },
    { "A/C type": "B787-9", Type: "SEAT", "P/N": "PN-787-9", DESCRIPTION: "Only B787-9 part" },
    { AC: "VN-A874", Type: "IFE", "P/N": "PN-A874-SP", DESCRIPTION: "Special EMPOWER box" },
    { "A/C type": "ALL", Type: "HARDWARE", "P/N": "PN-ALL-01", DESCRIPTION: "Common screw" }
  ];
  assert.equal(Engine.getPnRowAc({ "A/C type": "B787", Type: "SEAT" }), "B787");
  assert.equal(Engine.getPnRowAc({ Type: "SEAT" }), "");

  const headers = ["A/C type", "Type", "P/N", "DESCRIPTION"];
  const matched = Engine.filterPnRowsByAircraft(pnRows, headers, specs.typeAc, specs.acCode);

  assert.deepEqual(
    matched.map((r) => r["P/N"]),
    ["PN-A874-SP", "PN-787-GEN", "PN-ALL-01"]
  );
});

test("buildAiChatContext detects aircraft from DATA CONF and gathers matching tasks & PNs without doc ref", () => {
  const confRows = [
    { AC: "VN-A874", "TYPE AC": "B787-9", "TYPE A/C": "B787", MSN: "35151", Config: "C28Y283" }
  ];
  const taskRows = [
    {
      TASK: "25-21-01-01",
      AC: "B787",
      TYPE2: "AMM 25-21-01",
      CONTENT: "Replace cabin seat buckle half assembly EX3",
      CAT: "SEAT"
    },
    {
      TASK: "32-41-01-01",
      AC: "A350",
      TYPE2: "AMM 32-41-01",
      CONTENT: "Main wheel brake replacement",
      CAT: "LG"
    }
  ];
  const pnRows = [
    {
      "A/C type": "B787",
      Type: "SEAT",
      "P/N": "PN-787-GEN",
      DESCRIPTION: "Buckle Half Assembly EX3",
      "doc ref": "IPC 25-21-01",
      "Issue seat cover / remarks": "Should be omitted"
    },
    {
      "A/C type": "A350",
      Type: "SEAT",
      "P/N": "PN-350-SKIP",
      DESCRIPTION: "Buckle Half Assembly EX3 A350"
    }
  ];

  const ctx = Engine.buildAiChatContext({
    query: "Tìm task và P/N buckle seat cho tàu VN-A874",
    taskRows,
    pnRows,
    confRows,
    ctRows: [
      {
        AC: "VN-A874",
        "Tài liệu": "AMM 25-21-01",
        "Loại công việc": "Replace",
        "Vị trí": "12A",
        "Nội dụng WO": "Seat buckle check",
        "Nội dung trả lời": "Replaced buckle EX3 IAW AMM"
      }
    ]
  });

  assert.equal(ctx.detectedAcCode, "VN-A874");
  assert.equal(ctx.detectedType, "B787");
  assert.equal(ctx.matchedAircraft.length, 1);
  assert.equal(ctx.matchedAircraft[0].AC, "VN-A874");
  assert.equal(ctx.tasks.length, 1);
  assert.equal(ctx.tasks[0].TASK, "25-21-01-01");
  assert.equal(ctx.parts.length, 1);
  assert.equal(ctx.parts[0]["P/N"], "PN-787-GEN");
  assert.equal(ctx.parts[0]["doc ref"], undefined);
  assert.equal(ctx.parts[0]["Issue seat cover / remarks"], undefined);
  assert.equal(ctx.recentCreatedTasks.length, 1);
  assert.equal(ctx.recentCreatedTasks[0].ac, "VN-A874");

  // Follow-up turn without repeating AC should keep scoping to fallbackAcCode
  const followUp = Engine.buildAiChatContext({
    query: "Viết lại câu trả lời thay ở ghế 14C",
    taskRows,
    pnRows,
    confRows,
    ctRows: [],
    fallbackAcCode: ctx.detectedAcCode
  });
  assert.equal(followUp.detectedAcCode, "VN-A874");
  assert.equal(followUp.detectedType, "B787");
  assert.equal(followUp.matchedAircraft.length, 1);

  // Pure Vietnamese query must match English aviation rows via Vietnamese->English expansion
  const viQueryCtx = Engine.buildAiChatContext({
    query: "Tìm task khóa dây an toàn ghế bị hỏng cho tàu VN-A874",
    taskRows,
    pnRows,
    confRows,
    ctRows: []
  });
  assert.equal(viQueryCtx.tasks.length, 1);
  assert.equal(viQueryCtx.tasks[0].TASK, "25-21-01-01");
  assert.equal(viQueryCtx.parts.length, 1);
  assert.equal(viQueryCtx.parts[0]["P/N"], "PN-787-GEN");
});

test("buildAiChatContext detects 3-digit tail (tau 890 -> VN-A890), ranks Y seat above C seat, and avoids unrelated padding", () => {
  const confRows = [
    { "A/C": "VN-A890", "TYPE A/C": "A350-941", MSN: "205" },
    { "A/C": "VN-A874", "TYPE A/C": "B787-10", MSN: "60290" }
  ];
  const taskRows = [
    { AC: "A350", TYPE2: "PAX SEAT Y", CONTENT: "ADJUST Y CLASS PASSENGER SEAT RECLINE", TASK: "AMM 25-21-00-710-801", CAT: "CAB" },
    { AC: "A350", TYPE2: "PAX SEAT C", CONTENT: "ADJUST BUSINESS CLASS C SEAT ACTUATOR", TASK: "AMM 25-21-05-710-802", CAT: "CAB" },
    { AC: "A350", TYPE2: "LAVATORY", CONTENT: "CHECK LAVATORY FAUCET", TASK: "AMM 25-40-00", CAT: "CAB" },
    { AC: "B787", TYPE2: "PAX SEAT", CONTENT: "ADJUST Y SEAT BACKREST", TASK: "DMC-B787-25-21-01", CAT: "CAB" }
  ];
  const ctRows = [
    { AC: "VN-A323", "Tài liệu": "CMM 25-20-99", "Loại công việc": "replaced", "Vị trí": "12A", "Nội dụng WO": "Check found fak", "Nội dung trả lời": "replaced fak IAW CMM 25-20-99 REV 48 Check satis" }
  ];

  const ctx = Engine.buildAiChatContext({
    query: "Tìm giúp task adjust ghế y trên tàu 890",
    taskRows,
    pnRows: [],
    confRows,
    ctRows,
    fallbackAcCode: "VN-A874"
  });

  assert.equal(ctx.detectedAcCode, "VN-A890");
  assert.equal(ctx.detectedType, "A350-941");
  // Must NOT include wrong fleet B787
  assert.equal(ctx.tasks.some((t) => t.AC === "B787"), false);
  // Must rank exact Y-class adjust task first, while keeping rest of A350 catalog for Gemini semantic Vietnamese lookup
  assert.equal(ctx.tasks[0].TASK, "AMM 25-21-00-710-801");
  assert.equal(ctx.tasks.some((t) => t.TASK === "AMM 25-40-00"), true);
  // Must NOT include unrelated VN-A323 FAK creat task noise
  assert.equal(ctx.recentCreatedTasks.length, 0);
  // Must NOT include global REVs that could mislead AI
  assert.equal(ctx.historyHints.revs, undefined);

  // Unknown explicit tail (tau 999) must NOT silently fall back to VN-A874
  const unknownCtx = Engine.buildAiChatContext({
    query: "Tìm task ghế trên tàu 999",
    taskRows,
    pnRows: [],
    confRows,
    ctRows,
    fallbackAcCode: "VN-A874"
  });
  assert.equal(unknownCtx.detectedAcCode, "");
});

test("buildAiChatContext expands VI<->EN bidirectionally and prioritizes bilingual matches on short broad queries", () => {
  const seatRows = [
    { AC: "A350", TYPE2: "PAX SEAT", CONTENT: "REPLACE SEAT CUSHION Y/C", TASK: "AMM 25-20-00", CAT: "CAB" },
    { AC: "A350", TYPE2: "GHẾ KHÁCH", CONTENT: "THAY THẾ BỌC GHẾ HẠNG THƯƠNG GIA", TASK: "AMM 25-21-00", CAT: "CAB" },
    { AC: "A350", TYPE2: "PAX SEAT", CONTENT: "ADJUST RECLINE BACKREST", TASK: "AMM 25-22-00", CAT: "CAB" },
    { AC: "A350", TYPE2: "GHẾ KHÁCH", CONTENT: "SỬA CHỮA TỰA LƯNG GHẾ BỊ KẸT", TASK: "AMM 25-23-00", CAT: "CAB" },
    { AC: "A350", TYPE2: "PAX SEAT", CONTENT: "REPAIR ARMREST LID J/C", TASK: "AMM 25-24-00", CAT: "CAB" },
    { AC: "A350", TYPE2: "GHẾ KHÁCH", CONTENT: "BÔI TRƠN RAY TRƯỢT TÌ TAY", TASK: "AMM 25-25-00", CAT: "CAB" },
    { AC: "A350", TYPE2: "PAX SEAT", CONTENT: "REPLACE TRAY TABLE LATCH", TASK: "AMM 25-26-00", CAT: "CAB" },
    { AC: "A350", TYPE2: "GHẾ KHÁCH", CONTENT: "KIỂM TRA BÀN ĂN KHÁCH", TASK: "AMM 25-27-00", CAT: "CAB" },
    { AC: "A350", TYPE2: "PAX SEAT", CONTENT: "REPAIR FOOTREST DAMPER", TASK: "AMM 25-28-00", CAT: "CAB" },
    { AC: "A350", TYPE2: "GHẾ KHÁCH", CONTENT: "THAY DÂY ĐAI AN TOÀN GHẾ", TASK: "AMM 25-29-00", CAT: "CAB" },
    { AC: "A350", TYPE2: "IFE", CONTENT: "IFE MONITOR SCREEN BLANK", TASK: "AMM 23-30-00", CAT: "IFE" },
    { AC: "A350", TYPE2: "PAX SEAT", CONTENT: "REPLACE SEATBELT BUCKLE", TASK: "AMM 25-30-00", CAT: "CAB" }
  ];
  const noiseRows = Array.from({ length: 180 }, (_, idx) => ({
    AC: "A350",
    TYPE2: "LAVATORY",
    CONTENT: `LAVATORY FAUCET VALVE REPAIR ${idx}`,
    TASK: `AMM 38-10-${String(idx).padStart(2, "0")}`,
    CAT: "CAB"
  }));
  const allRows = [...noiseRows, ...seatRows];

  const viQueryCtx = Engine.buildAiChatContext({
    query: "task ghế A350",
    taskRows: allRows,
    pnRows: [],
    confRows: [],
    ctRows: []
  });
  const enQueryCtx = Engine.buildAiChatContext({
    query: "seat A350",
    taskRows: allRows,
    pnRows: [],
    confRows: [],
    ctRows: []
  });

  // 10+ strict seat matches trigger taskMaxTotal = 80 cap instead of 160 padding
  assert.ok(viQueryCtx.tasks.length <= 80);
  assert.ok(enQueryCtx.tasks.length <= 80);

  const viTasks = viQueryCtx.tasks.slice(0, 11).map((r) => r.TASK);
  const enTasks = enQueryCtx.tasks.slice(0, 11).map((r) => r.TASK);
  // Both VI ("THAY THẾ BỌC GHẾ...") and EN ("REPLACE SEAT CUSHION...") rows appear for either query
  for (const expectedTask of ["AMM 25-20-00", "AMM 25-21-00", "AMM 25-22-00", "AMM 25-23-00", "AMM 25-29-00", "AMM 25-30-00"]) {
    assert.ok(viTasks.includes(expectedTask), `VI query missing ${expectedTask}`);
    assert.ok(enTasks.includes(expectedTask), `EN query missing ${expectedTask}`);
  }
});

test("parseAiAnswerBlocks splits structured and inline-packed AI replies into readable blocks", () => {
  const structured = [
    "Tìm thấy các task ghế cho tàu A350:",
    "",
    "**Nhóm Đệm & Bọc ghế:**",
    "- **AMM 25-20-00** — Thay thế đệm ghế Y/C",
    "- **AMM 25-21-00** — Thay thế bọc ghế thương gia",
    "",
    "Hãy cho biết vị trí ghế cụ thể nếu muốn soạn WO."
  ].join("\n");

  const blocks = Engine.parseAiAnswerBlocks(structured);
  assert.deepEqual(blocks.map((b) => b.type), ["paragraph", "heading", "list", "paragraph"]);
  assert.equal(blocks[1].text, "Nhóm Đệm & Bọc ghế:");
  assert.equal(blocks[2].ordered, false);
  assert.equal(blocks[2].items.length, 2);

  // Legacy single-line packed output gets automatically split into list items
  const packed = "Tìm thấy các task cho VN-A890: - AMM 25-20-00 thay đệm ghế; CMM 25-21-99 sửa tựa lưng; TASK 25-29-00 thay dây đai";
  const packedBlocks = Engine.parseAiAnswerBlocks(packed);
  assert.equal(packedBlocks[0].type, "heading");
  assert.equal(packedBlocks[1].type, "list");
  assert.equal(packedBlocks[1].items.length, 3);
});

test("parseAiInlineSegments extracts bold spans and highlights aviation codes", () => {
  const segs = Engine.parseAiInlineSegments(
    "**AMM 25-20-00** — Thay đệm ghế cho VN-A890 dùng P/N ABC-123",
    ["ABC-123"]
  );
  const codes = segs.filter((s) => s.type === "code").map((s) => s.value);
  assert.ok(codes.includes("AMM 25-20-00"));
  assert.ok(codes.includes("VN-A890"));
  assert.ok(codes.some((c) => c.includes("ABC-123")));
});

test("normalizeAiDraftForPart2 repairs missing subfields, strips duplicate prefixes, and prevents ___ overwrite", () => {
  const confRows = [{ "A/C": "VN-A890", "TYPE A/C": "A350-941", MSN: "123" }];

  // Trường hợp 1: AI chỉ điền location + wo/reply đầy đủ, để trống woItem/woCond/replyDetail/doc/rev -> không được đè thành ___
  const reversed = Engine.normalizeAiDraftForPart2({
    ac: "A890",
    workType: "replaced",
    location: "14C",
    woItem: "",
    woCond: "",
    wo: "Check found seat cover 14C torn",
    doc: "",
    replyDetail: "",
    rev: "",
    reply: "replaced seat cover 14C IAW CMM 25-20-99 REV 48 Check satis"
  }, confRows);

  assert.equal(reversed.ac, "VN-A890");
  assert.equal(reversed.woItem, "seat cover");
  assert.equal(reversed.woCond, "torn");
  assert.equal(reversed.doc, "CMM 25-20-99");
  assert.equal(reversed.rev, "48");
  assert.equal(reversed.replyDetail, "seat cover");
  assert.equal(reversed.wo, "Check found seat cover 14C torn");
  assert.equal(reversed.reply, "replaced seat cover 14C IAW CMM 25-20-99 REV 48 Check satis");

  // Trường hợp 2: AI lặp tiền tố "Check found", "IAW", "REV"
  const deduped = Engine.normalizeAiDraftForPart2({
    ac: "VN-A890",
    workType: "adjusted",
    location: "34C",
    woItem: "Check found backrest",
    woCond: "recline inop",
    doc: "IAW AMM 25-21-00 REV 12",
    replyDetail: "adjusted backrest Check satis",
    rev: "REV 12"
  }, confRows);

  assert.equal(deduped.woItem, "backrest");
  assert.equal(deduped.doc, "AMM 25-21-00");
  assert.equal(deduped.rev, "12");
  assert.equal(deduped.replyDetail, "backrest");
  assert.equal(deduped.wo, "Check found backrest 34C recline inop");
  assert.equal(deduped.reply, "adjusted backrest 34C IAW AMM 25-21-00 REV 12 Check satis");
});

test("buildAiChatContext indexes chemical rows from hoa chat tab", () => {
  const ctx = Engine.buildAiChatContext({
    query: "Tìm keo dán EC-1300L trong hóa chất",
    taskRows: [],
    pnRows: [],
    chemRows: [
      { "TÊN HÓA CHẤT": "3M EC-1300L", "MÃ / P/N": "EC-1300L", "LOẠI / NHÓM": "Keo dán" },
      { "TÊN HÓA CHẤT": "Mỡ bôi trơn Aeroshell", "MÃ / P/N": "AS-33", "LOẠI / NHÓM": "Grease" }
    ],
    confRows: [],
    ctRows: []
  });

  assert.ok(ctx.chemicals.length >= 1);
  assert.equal(ctx.chemicals[0]["MÃ / P/N"], "EC-1300L");
});

test("collectDistinctFieldValues and suggestPart1ContentAndTask support Part 1 dropdowns and CONTENT/TASK hints", () => {
  const rows = [
    { "A/C": "A350", Funtion: "CAB", TYPE2: "PAX SEAT", CONTENT: "Thay thế bọc ghế Y", TASK: "AMM 25-21-00", CAT: "CAB-LV1" },
    { "A/C": "A350", Funtion: "CAB", TYPE2: "PAX SEAT", CONTENT: "Replace seat cushion", TASK: "AMM 25-20-00", CAT: "CAB-LV1" },
    { "A/C": "B787", Funtion: "CAB", TYPE2: "NÔI", CONTENT: "Thay thế nôi em bé", TASK: "MNT-SOP-P58.4", CAT: "CAB-LV2" }
  ];

  const type2Opts = Engine.collectDistinctFieldValues(rows, "TYPE2");
  assert.equal(type2Opts[0], "PAX SEAT");
  assert.ok(type2Opts.includes("NÔI"));

  const acOpts = Engine.collectDistinctFieldValues(rows, "A/C", ["A321", "A350"]);
  assert.equal(acOpts[0], "A350");
  assert.ok(acOpts.includes("A321"));

  const sug = Engine.suggestPart1ContentAndTask(rows, {
    ac: "A350",
    type2: "PAX SEAT",
    contentText: "boc ghe",
    taskText: "",
    limit: 5
  });
  assert.ok(sug.contents.length >= 1);
  assert.equal(sug.contents[0].content, "Thay thế bọc ghế Y");
  assert.ok(sug.tasks.some((t) => t.task === "AMM 25-21-00"));
});

test("getRecordFieldMode and suggestRecordFieldValues work across Parts 2-5 with compact suggestions", () => {
  // Part 2 (creat task)
  assert.equal(Engine.getRecordFieldMode([], "AC", "part2"), "select");
  assert.equal(Engine.getRecordFieldMode([], "Loại công việc", "part2"), "select");
  assert.equal(Engine.getRecordFieldMode([], "Nội dụng WO", "part2"), "free");

  // Part 3 (search pn)
  assert.equal(Engine.getRecordFieldMode([], "A/C", "part3"), "select");
  assert.equal(Engine.getRecordFieldMode([], "P/N", "part3"), "free");
  assert.equal(Engine.getRecordFieldMode([], "DESCRIPTION", "part3"), "free");

  // Part 4 (DATA CONF): A/C & MSN are unique per aircraft -> free; TYPE A/C, IFE, FAK, EEL -> select
  assert.equal(Engine.getRecordFieldMode([], "A/C", "part4"), "free");
  assert.equal(Engine.getRecordFieldMode([], "MSN", "part4"), "free");
  assert.equal(Engine.getRecordFieldMode([], "TYPE A/C", "part4"), "select");
  assert.equal(Engine.getRecordFieldMode([], "IFE", "part4"), "select");

  // Part 5 (hoa chat)
  assert.equal(Engine.getRecordFieldMode([], "LOẠI / NHÓM", "part5"), "select");
  assert.equal(Engine.getRecordFieldMode([], "TÊN HÓA CHẤT", "part5"), "free");

  const pnRows = [
    { "A/C": "A350", DESCRIPTION: "Cabin Attendant Seat Belt", "P/N": "502985-401" },
    { "A/C": "B787", DESCRIPTION: "Buckle Half Assembly", "P/N": "801417-01" },
    { "A/C": "A350", DESCRIPTION: "Seat Cushion Cover Y/C", "P/N": "350-SC-01" }
  ];
  const sug = Engine.suggestRecordFieldValues(pnRows, "DESCRIPTION", {
    selectedValues: { "A/C": "A350" },
    typedText: "seat",
    limit: 5
  });
  assert.ok(sug.length >= 1);
  assert.equal(sug[0].meta, "A350");
  assert.ok(sug.some((x) => x.value.includes("Seat")));
});

test("getChemicalExpiryStatus classifies expired (<today), expiring_soon (<=1 month), valid, and flexible date formats", () => {
  const refNow = new Date(2026, 11, 26, 15, 0, 0); // 26/12/2026

  const expiredRow = { "TÊN HÓA CHẤT": "Keo A", "HẠN SỬ DỤNG": "25/12/2026" };
  const expSoonRow = { "TÊN HÓA CHẤT": "Dung môi B", HSD: "15/01/2027" };
  const exactMonthRow = { "TÊN HÓA CHẤT": "Sơn C", "Ngày hết hạn": "2027-01-26" };
  const validRow = { "TÊN HÓA CHẤT": "Mỡ D", "HẠN SỬ DỤNG": "01/03/2027" };
  const monthOnlyRow = { "TÊN HÓA CHẤT": "Chất E", EXP: "12/2026" };
  const textOnlyRow = { "TÊN HÓA CHẤT": "Chất F", "HẠN SỬ DỤNG": "Theo nhãn lon" };

  assert.equal(Engine.getChemicalExpiryStatus(expiredRow, refNow).status, "expired");
  assert.equal(Engine.getChemicalExpiryStatus(expiredRow, refNow).daysRemaining, -1);

  const soon = Engine.getChemicalExpiryStatus(expSoonRow, refNow);
  assert.equal(soon.status, "expiring_soon");
  assert.equal(soon.daysRemaining, 20);

  assert.equal(Engine.getChemicalExpiryStatus(exactMonthRow, refNow).status, "expiring_soon");
  assert.equal(Engine.getChemicalExpiryStatus(validRow, refNow).status, "valid");
  assert.equal(Engine.getChemicalExpiryStatus(monthOnlyRow, refNow).status, "expiring_soon"); // 31/12/2026 <= 26/01/2027
  assert.equal(Engine.getChemicalExpiryStatus(textOnlyRow, refNow).status, "none");

  // Hỗ trợ đúng tên cột "EXPIRES DATE" và các kiểu viết ngày tiếng Anh / rút gọn năm
  assert.equal(Engine.isChemicalExpiryHeader("EXPIRES DATE"), true);
  assert.equal(Engine.getChemicalExpiryStatus({ "EXPIRES DATE": "15/01/2027" }, refNow).status, "expiring_soon");
  assert.equal(Engine.getChemicalExpiryStatus({ "EXPIRES DATE": "20-Dec-26" }, refNow).status, "expired");
  assert.equal(Engine.getChemicalExpiryStatus({ "EXPIRES DATE": "Jan-27" }, refNow).status, "valid"); // 31/01/2027 > 26/01/2027
  assert.equal(Engine.getChemicalExpiryStatus({ "EXPIRES DATE": "Dec-26" }, refNow).status, "expiring_soon"); // 31/12/2026
  assert.equal(Engine.getChemicalExpiryStatus({ "EXPIRES DATE": "15/Jan/2027" }, refNow).status, "expiring_soon");
  assert.equal(Engine.getChemicalExpiryStatus({ "EXPIRES DATE": "Jan 10, 2027" }, refNow).status, "expiring_soon");
  assert.equal(Engine.getRecordFieldMode([], "EXPIRES DATE", "part5"), "free");
});

test("findChemicalsForTaskRow only links rows with chemical column, supports multiple P/Ns and OR filtering", () => {
  const refNow = new Date(2026, 11, 26, 15, 0, 0);
  const chemRows = [
    { "TÊN HÓA CHẤT": "Celeste Sani", "P/N": "CEL-100", "SN/BN": "OLD-01", PICKLIP: "PSL-09", "EXPIRES DATE": "01/12/2026" },
    { "TÊN HÓA CHẤT": "Celeste Sani", "P/N": "CEL-100", "SN/BN": "NEW-02", PICKLIP: "PSL-12", "EXPIRES DATE": "01/08/2027" },
    { "TÊN HÓA CHẤT": "3M EC-1300L", "P/N": "EC-1300L", "SN/BN": "B99", PICKLIP: "PSL-03", "EXPIRES DATE": "15/01/2027" }
  ];

  // Cột hóa chất trống -> KHÔNG gợi ý liên kết (dù CONTENT có chữ clean)
  const emptyColRes = Engine.findChemicalsForTaskRow(
    { CONTENT: "Clean cabin carpet stain", TASK: "AMM 25-20-00" },
    chemRows,
    refNow
  );
  assert.equal(emptyColRes.hasChemical, false);
  assert.equal(emptyColRes.items.length, 0);

  // Có nhiều P/N phân cách bằng dấu phẩy trong cột "hóa chất" -> tách từng nhóm và ưu tiên còn hạn
  const multiRes = Engine.findChemicalsForTaskRow(
    { CONTENT: "Vệ sinh và dán thảm", TASK: "AMM 25-20-00", "hóa chất": "CEL-100, EC-1300L" },
    chemRows,
    refNow
  );
  assert.equal(multiRes.hasChemical, true);
  assert.deepEqual(multiRes.codes, ["CEL-100", "EC-1300L"]);
  assert.equal(multiRes.groups.length, 2);
  assert.equal(multiRes.groups[0].items[0].dc, "Celeste Sani");
  assert.equal(multiRes.groups[0].items[0].batch, "NEW-02");
  assert.equal(multiRes.groups[0].items[0].psl, "PSL-12");
  assert.equal(multiRes.groups[0].items[1].expiryInfo.status, "expired");
  assert.equal(multiRes.groups[1].items[0].pn, "EC-1300L");
  assert.equal(multiRes.groups[1].items[0].dc, "3M EC-1300L");

  // Lọc OR khi mở Phần 5 từ task có nhiều P/N
  const orFiltered = Engine.filterChemicalRowsOr(
    chemRows,
    ["TÊN HÓA CHẤT", "P/N", "SN/BATCHNO"],
    "CEL-100 | EC-1300L",
    "all"
  );
  assert.equal(orFiltered.length, 3);

  // Format nhiều hóa chất trong cú pháp used cleaner
  const multiBlock = Engine.formatUsedCleanerBlock([
    { dc: "2026-08", pn: "CEL-100", batch: "NEW-02", psl: "PSL-12" },
    { dc: "2026-02", pn: "EC-1300L", batch: "B99", psl: "PSL-03" }
  ]);
  assert.equal(
    multiBlock,
    "used cleaner:\nD/C: 2026-08 P/N: CEL-100 SN/BATCHNO: NEW-02 PSL: PSL-12\nD/C: 2026-02 P/N: EC-1300L SN/BATCHNO: B99 PSL: PSL-03"
  );
});

test("filterChemicalOptionsForPicker searches by name or P/N while returning P/N, and PICKLIP disables suggestions", () => {
  const chemRows = [
    { "TÊN HÓA CHẤT": "Keo dán thảm 3M", "P/N": "EC-1300L", "SN/BN": "B1", PICKLIP: "PK-01" },
    { "TÊN HÓA CHẤT": "Dung dịch vệ sinh Celeste", "P/N": "CEL-100", "SN/BN": "B2", PICKLIP: "PK-02" }
  ];

  // Tìm theo tên ("keo dan" hoặc "celeste") vẫn trả về đúng P/N
  const byName = Engine.filterChemicalOptionsForPicker(chemRows, "keo dan", 10);
  assert.equal(byName.length, 1);
  assert.equal(byName[0].pn, "EC-1300L");
  assert.equal(byName[0].name, "Keo dán thảm 3M");

  // Tìm theo P/N
  const byPn = Engine.filterChemicalOptionsForPicker(chemRows, "cel-100", 10);
  assert.equal(byPn.length, 1);
  assert.equal(byPn[0].pn, "CEL-100");

  // Cột PICKLIP ở Phần 5 nhập tự do và tắt gợi ý
  assert.equal(Engine.getRecordFieldMode(chemRows, "PICKLIP", "part5"), "free");
  assert.equal(Engine.shouldDisableRecordSuggestions("PICKLIP"), true);
  assert.equal(Engine.shouldDisableRecordSuggestions("SN/BN"), false);

  // Sheet Phần 5 có đủ "PN TRONG TASK", "PN THỰC TẾ", "TÊN" -> tìm theo 1 trong 3 nhưng chọn chỉ lưu "PN thực tế"
  const dualPnRows = [
    { "PN TRONG TASK": "AMM-CLN-01", "PN THỰC TẾ": "REAL-EC1300", "TÊN": "Keo 3M EC1300L", "SN/BN": "LOT-9", PICKLIP: "PK-9" }
  ];
  const byTaskPn = Engine.filterChemicalOptionsForPicker(dualPnRows, "AMM-CLN-01", 10);
  assert.equal(byTaskPn.length, 1);
  assert.equal(byTaskPn[0].taskPn, "AMM-CLN-01");
  assert.equal(byTaskPn[0].actualPn, "REAL-EC1300");
  assert.equal(byTaskPn[0].pn, "REAL-EC1300"); // chỉ lưu PN thực tế!
  assert.equal(byTaskPn[0].name, "Keo 3M EC1300L");

  const linkedDual = Engine.findChemicalsForTaskRow(
    { CONTENT: "Clean", TASK: "AMM 25", "hóa chất": "REAL-EC1300" },
    dualPnRows
  );
  assert.equal(linkedDual.items.length, 1);
  assert.equal(linkedDual.items[0].pn, "REAL-EC1300");

  // Tên cột P/N có chứa chữ "hóa chất" hoặc "sử dụng" không được bị cướp thành name
  const mixedHeaderRows = [
    { "TÊN HÓA CHẤT": "Dung môi MEK", "P/N TASK": "TASK-MEK", "P/N HÓA CHẤT THỰC TẾ": "REAL-MEK-99", "SN/BN": "L1" }
  ];
  const mixedPicker = Engine.filterChemicalOptionsForPicker(mixedHeaderRows, "mek", 10);
  assert.equal(mixedPicker[0].taskPn, "TASK-MEK");
  assert.equal(mixedPicker[0].actualPn, "REAL-MEK-99");
  assert.equal(mixedPicker[0].pn, "REAL-MEK-99");
  assert.equal(mixedPicker[0].name, "Dung môi MEK");
});

test("findChemicalsForTaskRow prioritizes usable batch expiring soonest (FEFO)", () => {
  const samePnDifferentLots = [
    {
      "TÊN HÓA CHẤT": "Cleaner Multi-Lot",
      "P/N": "CL-LOT-01",
      "SN/BN": "LOT-FAR",
      PICKLIP: "PSL-FAR",
      "EXPIRES DATE": "20/11/2027"
    },
    {
      "TÊN HÓA CHẤT": "Cleaner Multi-Lot",
      "P/N": "CL-LOT-01",
      "SN/BN": "LOT-EXPIRED",
      PICKLIP: "PSL-OLD",
      "EXPIRES DATE": "01/01/2024"
    },
    {
      "TÊN HÓA CHẤT": "Cleaner Multi-Lot",
      "P/N": "CL-LOT-01",
      "SN/BN": "LOT-SOON",
      PICKLIP: "PSL-SOON",
      "EXPIRES DATE": "15/05/2026"
    },
    {
      "TÊN HÓA CHẤT": "Cleaner Multi-Lot",
      "P/N": "CL-LOT-01",
      "SN/BN": "LOT-MID",
      PICKLIP: "PSL-MID",
      "EXPIRES DATE": "10/02/2027"
    }
  ];
  const refDate = new Date(2026, 4, 1); // 01/05/2026
  const ordered = Engine.findChemicalsForTaskRow({ "hóa chất": "CL-LOT-01" }, samePnDifferentLots, refDate);
  assert.deepEqual(
    ordered.items.map((x) => x.batch),
    ["LOT-SOON", "LOT-MID", "LOT-FAR", "LOT-EXPIRED"]
  );
});

test("formatRecordShareText & encodeSharePayload / decodeSharePayload round-trip Vietnamese tasks and cleaner", () => {
  const chemRows = [
    {
      "TÊN HÓA CHẤT": "Celeste Sani",
      "P/N": "CEL-100",
      "SN/BN": "SN-77",
      PICKLIP: "PSL-09",
      "EXPIRES DATE": "20/12/2027"
    }
  ];
  const row = {
    _row: 15,
    "A/C": "A350",
    TASK: "AMM 25-20-00",
    CONTENT: "Vệ sinh khay bàn ăn & ghế Y",
    "hóa chất": "CEL-100"
  };
  const headers = ["A/C", "TASK", "CONTENT", "hóa chất"];
  const formatted = Engine.formatRecordShareText(row, headers, "part1", chemRows);
  assert.match(formatted.text, /A\/C: A350/);
  assert.match(formatted.text, /Vệ sinh khay bàn ăn/);
  assert.match(formatted.cleanerBlock, /D\/C: Celeste Sani P\/N: CEL-100 SN\/BATCHNO: SN-77 PSL: PSL-09/);
  assert.match(formatted.text, /used cleaner:/);

  const url = Engine.buildShareableUrl("https://tracuunhanh.vercel.app/?from=cache#oldhash", {
    partKey: "part1",
    row,
    headers,
    cleanerBlock: formatted.cleanerBlock
  });
  assert.ok(url.startsWith("https://tracuunhanh.vercel.app/#share="));

  const decoded = Engine.decodeSharePayload(url);
  assert.equal(decoded.partKey, "part1");
  assert.equal(decoded.row._row, undefined);
  assert.equal(decoded.row["CONTENT"], "Vệ sinh khay bàn ăn & ghế Y");
  assert.equal(decoded.cleanerBlock, formatted.cleanerBlock);
  assert.equal(Engine.decodeSharePayload("invalid-token-###"), null);
});

test("QrCode generator renders valid Model 2 SVG offline including Version >= 7 and UTF-8 Vietnamese", () => {
  assert.equal(QrCode.computeFormatBits("M", 0), 0x5412);
  assert.equal(QrCode.computeFormatBits("L", 0), 0x77c4);
  assert.equal(QrCode.computeVersionBits(7), 0x7c94);

  const shortQr = QrCode.renderSvg("Check satis IAW AMM 25-20-00 REV 48");
  assert.ok(shortQr.svg.startsWith("<svg "));
  assert.ok(shortQr.version >= 1 && shortQr.version <= 6);
  assert.equal(shortQr.size, shortQr.version * 4 + 17);

  // Longer Vietnamese + #share= payload forces Version >= 7 (tests alignment & 18-bit version info)
  const longPayload =
    "https://tracuunhanh.vercel.app/#share=" +
    "A".repeat(220);
  const v7Mat = QrCode.generateMatrix("X".repeat(110), { level: "M" });
  assert.equal(v7Mat.version, 7);
  // Version 7 alignment pattern centered at (6, 22) must be intact (not skipped by timing strip)
  assert.equal(v7Mat.modules[6][22], 1);
  assert.equal(v7Mat.modules[4][20], 1);
  assert.equal(v7Mat.modules[5][21], 0);
  assert.equal(v7Mat.modules[22][6], 1);
  assert.equal(v7Mat.modules[20][4], 1);
  assert.equal(v7Mat.modules[21][5], 0);

  const bigQr = QrCode.renderSvg(longPayload, { level: "M", margin: 4 });
  assert.ok(bigQr.version >= 7);
  assert.ok(bigQr.svg.includes('fill="#0f172a"'));

  const tooBig = QrCode.renderSvg("X".repeat(900));
  assert.ok(tooBig.error);
});
