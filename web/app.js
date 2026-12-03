(function () {
  "use strict";

  var Engine = window.SheetSearchEngine;
  var Config = window.SHEET_SEARCH_CONFIG || {};
  var SampleData = window.SHEET_SEARCH_SAMPLE_DATA;

  var STORAGE_KEY_URL = "sheetsearch_gas_url_v1";
  var STORAGE_KEY_VIEW = "sheetsearch_view_mode_v1";
  var CACHE_KEY_DATA = "sheetsearch_cached_dataset_v2";

  // Nhóm thông số tối ưu cho tra cứu cấu hình tàu bay (DATA CONF / DATA TASK SEARCH)
  var FIELD_GROUPS = [
    { id: "all", label: "Tất cả thông số", cols: null },
    {
      id: "safety",
      label: "FAK, Medical & EEL",
      cols: ["A/C", "TYPE A/C", "MSN", "IFE", "FAK", "MEDICAL KIT", "EEL"]
    },
    {
      id: "cabin",
      label: "Ghế & Seat Cover",
      cols: ["A/C", "TYPE A/C", "SỐ GHẾ", "SEAT COVER", "C-LASS", "YD-CLASS", "Y-CLASS"]
    },
    {
      id: "interior",
      label: "Rèm, Thảm & OFCR/OFAR",
      cols: ["A/C", "TYPE A/C", "OFCR", "OFAR", "CONF RÈM", "CONF THẢM"]
    }
  ];

  var state = {
    activePart: "part1", // "part1" | "part2"
    gasUrl: "",
    mode: "demo",
    sheetTitle: "",
    tabName: "",
    headers: [],
    rows: [],
    filteredRows: [],
    updatedAt: "",
    query: "",
    fleetFilter: "all",
    column: "all",
    fieldGroup: "all",
    page: 1,
    pageSize: Config.PAGE_SIZE || 24,
    viewMode: "auto",
    userChoseView: false,
    loading: false,
    error: ""
  };

  var dom = {
    appTitle: document.getElementById("appTitle"),
    appSubtitle: document.getElementById("appSubtitle"),
    tabPart1: document.getElementById("tabPart1"),
    tabPart2: document.getElementById("tabPart2"),
    panelPart1: document.getElementById("panelPart1"),
    panelPart2: document.getElementById("panelPart2"),
    backToPart1Btn: document.getElementById("backToPart1Btn"),
    connectionBtn: document.getElementById("connectionBtn"),
    connectionLabel: document.getElementById("connectionLabel"),
    refreshBtn: document.getElementById("refreshBtn"),
    searchInput: document.getElementById("searchInput"),
    clearSearchBtn: document.getElementById("clearSearchBtn"),
    columnSelect: document.getElementById("columnSelect"),
    fleetChipsRow: document.getElementById("fleetChipsRow"),
    groupChipsRow: document.getElementById("groupChipsRow"),
    noticeBanner: document.getElementById("noticeBanner"),
    noticeText: document.getElementById("noticeText"),
    noticeActionBtn: document.getElementById("noticeActionBtn"),
    quickAnswerSection: document.getElementById("quickAnswerSection"),
    resultsCount: document.getElementById("resultsCount"),
    datasetUpdatedAt: document.getElementById("datasetUpdatedAt"),
    viewTableBtn: document.getElementById("viewTableBtn"),
    viewCardsBtn: document.getElementById("viewCardsBtn"),
    resultsContainer: document.getElementById("resultsContainer"),
    paginationNav: document.getElementById("paginationNav"),
    prevPageBtn: document.getElementById("prevPageBtn"),
    nextPageBtn: document.getElementById("nextPageBtn"),
    pageInfo: document.getElementById("pageInfo"),
    detailModal: document.getElementById("detailModal"),
    detailModalTitle: document.getElementById("detailModalTitle"),
    detailModalBody: document.getElementById("detailModalBody"),
    closeDetailBtn: document.getElementById("closeDetailBtn"),
    settingsModal: document.getElementById("settingsModal"),
    settingsForm: document.getElementById("settingsForm"),
    gasUrlInput: document.getElementById("gasUrlInput"),
    useVercelBtn: document.getElementById("useVercelBtn"),
    saveGasBtn: document.getElementById("saveGasBtn"),
    closeSettingsBtn: document.getElementById("closeSettingsBtn"),
    toast: document.getElementById("toast")
  };

  var debounceTimer = null;
  var toastTimer = null;
  var lastFocusedEl = null;

  function init() {
    if (Config.APP_TITLE) dom.appTitle.textContent = Config.APP_TITLE;
    if (Config.APP_SUBTITLE) dom.appSubtitle.textContent = Config.APP_SUBTITLE;

    var savedUrl = "";
    try {
      savedUrl = localStorage.getItem(STORAGE_KEY_URL) || "";
    } catch (_e) {}

    state.gasUrl = (Config.APPS_SCRIPT_URL || savedUrl || "").trim();

    try {
      var savedView = localStorage.getItem(STORAGE_KEY_VIEW);
      if (savedView === "table" || savedView === "cards") {
        state.viewMode = savedView;
        state.userChoseView = true;
      }
    } catch (_e) {}

    bindEvents();
    updateViewButtons();
    loadData(false);
  }

  function bindEvents() {
    dom.tabPart1.addEventListener("click", function () {
      switchPart("part1");
    });

    dom.tabPart2.addEventListener("click", function () {
      switchPart("part2");
    });

    dom.backToPart1Btn.addEventListener("click", function () {
      switchPart("part1");
      dom.searchInput.focus();
    });

    dom.searchInput.addEventListener("input", function () {
      var val = dom.searchInput.value;
      dom.clearSearchBtn.hidden = val.length === 0;
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(function () {
        state.query = val;
        state.page = 1;
        applyFilterAndRender();
      }, 160);
    });

    dom.clearSearchBtn.addEventListener("click", function () {
      clearSearch();
      dom.searchInput.focus();
    });

    dom.columnSelect.addEventListener("change", function () {
      state.column = dom.columnSelect.value;
      state.page = 1;
      applyFilterAndRender();
    });

    dom.refreshBtn.addEventListener("click", function () {
      loadData(true);
    });

    dom.viewTableBtn.addEventListener("click", function () {
      setViewMode("table");
    });

    dom.viewCardsBtn.addEventListener("click", function () {
      setViewMode("cards");
    });

    dom.prevPageBtn.addEventListener("click", function () {
      if (state.page > 1) {
        state.page -= 1;
        renderResults();
        scrollToTopSmooth();
      }
    });

    dom.nextPageBtn.addEventListener("click", function () {
      state.page += 1;
      renderResults();
      scrollToTopSmooth();
    });

    dom.connectionBtn.addEventListener("click", openSettingsModal);
    dom.closeSettingsBtn.addEventListener("click", closeSettingsModal);
    dom.closeDetailBtn.addEventListener("click", closeDetailModal);

    dom.detailModal.addEventListener("click", function (e) {
      if (e.target === dom.detailModal) closeDetailModal();
    });

    dom.settingsModal.addEventListener("click", function (e) {
      if (e.target === dom.settingsModal) closeSettingsModal();
    });

    dom.useVercelBtn.addEventListener("click", function () {
      dom.gasUrlInput.value = "";
      saveGasUrl("");
      closeSettingsModal();
      loadData(true);
      showToast("Đã chuyển về kết nối mặc định");
    });

    dom.settingsForm.addEventListener("submit", function (e) {
      e.preventDefault();
      var url = dom.gasUrlInput.value.trim();
      if (url && !/^https:\/\/script\.google\.com\/macros\/s\/.+\/exec/i.test(url)) {
        showToast("URL cần có dạng https://script.google.com/macros/s/.../exec");
        return;
      }
      saveGasUrl(url);
      closeSettingsModal();
      loadData(true);
    });

    window.addEventListener("resize", function () {
      if (!state.userChoseView) {
        updateViewButtons();
        renderResults();
      }
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") {
        if (!dom.detailModal.hidden) {
          closeDetailModal();
          return;
        }
        if (!dom.settingsModal.hidden) {
          closeSettingsModal();
          return;
        }
        if (document.activeElement === dom.searchInput && dom.searchInput.value) {
          clearSearch();
        }
      } else if (
        e.key === "/" &&
        state.activePart === "part1" &&
        document.activeElement !== dom.searchInput &&
        dom.detailModal.hidden &&
        dom.settingsModal.hidden &&
        !/input|textarea|select/i.test((document.activeElement || {}).tagName || "")
      ) {
        e.preventDefault();
        dom.searchInput.focus();
      }
    });
  }

  function switchPart(part) {
    state.activePart = part;
    var isPart1 = part === "part1";
    dom.tabPart1.classList.toggle("is-active", isPart1);
    dom.tabPart1.setAttribute("aria-selected", String(isPart1));
    dom.tabPart2.classList.toggle("is-active", !isPart1);
    dom.tabPart2.setAttribute("aria-selected", String(!isPart1));
    dom.panelPart1.hidden = !isPart1;
    dom.panelPart2.hidden = isPart1;
  }

  function saveGasUrl(url) {
    state.gasUrl = url;
    try {
      if (url) {
        localStorage.setItem(STORAGE_KEY_URL, url);
      } else {
        localStorage.removeItem(STORAGE_KEY_URL);
      }
      sessionStorage.removeItem(CACHE_KEY_DATA);
    } catch (_e) {}
  }

  function setViewMode(mode) {
    state.viewMode = mode;
    state.userChoseView = true;
    try {
      localStorage.setItem(STORAGE_KEY_VIEW, mode);
    } catch (_e) {}
    updateViewButtons();
    renderResults();
  }

  function resolveEffectiveView() {
    if (state.userChoseView && (state.viewMode === "table" || state.viewMode === "cards")) {
      return state.viewMode;
    }
    return window.innerWidth >= 1024 ? "table" : "cards";
  }

  function updateViewButtons() {
    var effective = resolveEffectiveView();
    dom.viewTableBtn.classList.toggle("is-active", effective === "table");
    dom.viewTableBtn.setAttribute("aria-pressed", String(effective === "table"));
    dom.viewCardsBtn.classList.toggle("is-active", effective === "cards");
    dom.viewCardsBtn.setAttribute("aria-pressed", String(effective === "cards"));
  }

  function loadData(forceRefresh) {
    state.error = "";

    if (window.google && window.google.script && window.google.script.run) {
      setLoading(true);
      dom.connectionBtn.hidden = true;
      window.google.script.run
        .withSuccessHandler(function (data) {
          if (!data || data.ok === false) {
            state.error = (data && data.error) || "Không thể đọc dữ liệu từ Google Sheet.";
            setLoading(false);
            renderNotice();
            return;
          }
          applyDataset(data, "live");
          if (forceRefresh) showToast("Đã cập nhật dữ liệu mới nhất");
        })
        .withFailureHandler(function (err) {
          state.error = (err && err.message) || "Lỗi khi gọi Google Apps Script.";
          setLoading(false);
          renderNotice();
        })
        .getSheetDataForClient(Boolean(forceRefresh));
      return;
    }

    if (!state.gasUrl) {
      var apiBase = Config.VERCEL_API_ENDPOINT || "/api/sheet";
      if (window.location.protocol === "http:" || window.location.protocol === "https:") {
        tryVercelApi(apiBase, forceRefresh);
        return;
      }
      applyDataset(SampleData, "demo");
      return;
    }

    if (!forceRefresh) {
      try {
        var cachedRaw = sessionStorage.getItem(CACHE_KEY_DATA);
        if (cachedRaw) {
          var cachedObj = JSON.parse(cachedRaw);
          var ttlMs = (Config.CLIENT_CACHE_TTL_SECONDS || 45) * 1000;
          if (cachedObj && cachedObj.url === state.gasUrl && Date.now() - cachedObj.savedAt < ttlMs && cachedObj.data) {
            applyDataset(cachedObj.data, "live");
            return;
          }
        }
      } catch (_e) {}
    }

    setLoading(true);
    var separator = state.gasUrl.indexOf("?") === -1 ? "?" : "&";
    var endpoint = state.gasUrl + separator + "action=all" + (forceRefresh ? "&refresh=1" : "") + "&_t=" + Date.now();

    fetchDataset(endpoint)
      .then(function (data) {
        if (!data || data.ok === false) {
          throw new Error((data && data.error) || "Không thể đọc dữ liệu từ Google Sheet.");
        }
        try {
          sessionStorage.setItem(CACHE_KEY_DATA, JSON.stringify({ url: state.gasUrl, savedAt: Date.now(), data: data }));
        } catch (_e) {}
        applyDataset(data, "live");
        if (forceRefresh) showToast("Đã cập nhật dữ liệu mới nhất");
      })
      .catch(function (err) {
        state.error = err && err.message ? err.message : "Lỗi kết nối Google Apps Script.";
        setLoading(false);
        if (state.rows.length === 0) applyDataset(SampleData, "demo");
        renderNotice();
      });
  }

  function tryVercelApi(apiBase, forceRefresh) {
    if (!forceRefresh) {
      try {
        var cachedRaw = sessionStorage.getItem(CACHE_KEY_DATA);
        if (cachedRaw) {
          var cachedObj = JSON.parse(cachedRaw);
          var ttlMs = (Config.CLIENT_CACHE_TTL_SECONDS || 45) * 1000;
          if (cachedObj && cachedObj.url === apiBase && Date.now() - cachedObj.savedAt < ttlMs && cachedObj.data) {
            applyDataset(cachedObj.data, "live");
            return;
          }
        }
      } catch (_e) {}
    }

    setLoading(true);
    var endpoint = apiBase + "?action=all" + (forceRefresh ? "&refresh=1" : "") + "&_t=" + Date.now();

    fetch(endpoint, { method: "GET" })
      .then(function (res) {
        if (res.status === 404) return { __fallbackDemo: true };
        return res.json().then(function (data) {
          return { status: res.status, data: data };
        });
      })
      .then(function (result) {
        if (result.__fallbackDemo) {
          applyDataset(SampleData, "demo");
          return;
        }
        var data = result.data;
        if (data && data.unconfigured) {
          applyDataset(SampleData, "demo");
          return;
        }
        if (!data || data.ok === false) {
          throw new Error((data && data.error) || "Không thể đọc dữ liệu từ /api/sheet.");
        }
        try {
          sessionStorage.setItem(CACHE_KEY_DATA, JSON.stringify({ url: apiBase, savedAt: Date.now(), data: data }));
        } catch (_e) {}
        applyDataset(data, "live");
        if (forceRefresh) showToast("Đã cập nhật dữ liệu mới nhất từ Google Sheet");
      })
      .catch(function (err) {
        state.error = err && err.message ? err.message : "Lỗi kết nối /api/sheet.";
        setLoading(false);
        if (state.rows.length === 0) applyDataset(SampleData, "demo");
        renderNotice();
      });
  }

  function fetchDataset(url) {
    return fetch(url, { method: "GET", redirect: "follow" })
      .then(function (res) {
        if (!res.ok) throw new Error("Máy chủ Google phản hồi mã " + res.status);
        return res.json();
      })
      .catch(function () {
        return fetchJsonp(url);
      });
  }

  function fetchJsonp(url) {
    return new Promise(function (resolve, reject) {
      var cbName = "__sheetSearchCb_" + Date.now() + "_" + Math.floor(Math.random() * 10000);
      var script = document.createElement("script");
      var timer = setTimeout(function () {
        cleanup();
        reject(new Error("Quá thời gian chờ phản hồi từ Google Apps Script."));
      }, 12000);

      function cleanup() {
        clearTimeout(timer);
        delete window[cbName];
        if (script.parentNode) script.parentNode.removeChild(script);
      }

      window[cbName] = function (data) {
        cleanup();
        resolve(data);
      };

      script.onerror = function () {
        cleanup();
        reject(new Error("Không thể tải dữ liệu từ URL Apps Script."));
      };

      script.src = url + (url.indexOf("?") === -1 ? "?" : "&") + "callback=" + cbName;
      document.head.appendChild(script);
    });
  }

  function applyDataset(rawDataset, mode) {
    setLoading(false);
    var normalized = Engine.normalizeDataset(rawDataset);
    state.mode = mode;
    state.sheetTitle = normalized.sheetTitle || "TRACUUNHANH";
    state.tabName = normalized.tabName || "";
    state.headers = Array.isArray(normalized.headers) ? normalized.headers : [];
    state.rows = Array.isArray(normalized.rows) ? normalized.rows : [];
    state.updatedAt = normalized.updatedAt || "";

    dom.connectionBtn.classList.toggle("is-live", mode === "live");
    dom.connectionLabel.textContent =
      mode === "live"
        ? (state.tabName ? state.tabName : state.sheetTitle)
        : "Dữ liệu mẫu";

    populateColumnOptions();
    buildFleetChips();
    buildGroupChips();
    renderNotice();
    applyFilterAndRender();
  }

  function populateColumnOptions() {
    var prevCol = state.column;
    dom.columnSelect.innerHTML = "";
    var allOpt = document.createElement("option");
    allOpt.value = "all";
    allOpt.textContent = "Tất cả các cột (" + state.headers.length + ")";
    dom.columnSelect.appendChild(allOpt);

    state.headers.forEach(function (header) {
      var opt = document.createElement("option");
      opt.value = header;
      opt.textContent = header;
      dom.columnSelect.appendChild(opt);
    });

    if (prevCol === "all" || state.headers.indexOf(prevCol) !== -1) {
      dom.columnSelect.value = prevCol;
    } else {
      state.column = "all";
      dom.columnSelect.value = "all";
    }
  }

  function detectCategoryColumn() {
    var preferred = ["TYPE AC", "TYPE A/C", "PHÂN LOẠI", "LOẠI", "NHÓM"];
    for (var p = 0; p < preferred.length; p++) {
      if (state.headers.indexOf(preferred[p]) !== -1) return preferred[p];
    }
    for (var c = 0; c < state.headers.length; c++) {
      var colName = state.headers[c];
      var unique = {};
      var count = 0;
      for (var r = 0; r < state.rows.length; r++) {
        var val = String(state.rows[r][colName] || "").trim();
        if (!val || val.length > 24) continue;
        if (!unique[val]) {
          unique[val] = true;
          count += 1;
        }
      }
      if (count >= 2 && count <= 8) return colName;
    }
    return null;
  }

  function buildFleetChips() {
    dom.fleetChipsRow.innerHTML = "";
    if (state.rows.length === 0) return;

    var catCol = detectCategoryColumn();
    if (!catCol) return;

    var seen = {};
    var values = [];
    state.rows.forEach(function (row) {
      var v = String(row[catCol] || "").trim();
      if (v && !seen[v]) {
        seen[v] = true;
        values.push(v);
      }
    });

    if (values.length < 2 || values.length > 10) return;

    var label = document.createElement("span");
    label.className = "chips-label";
    label.textContent = catCol + ":";
    dom.fleetChipsRow.appendChild(label);

    var allBtn = createChipBtn("Tất cả", state.fleetFilter === "all", false);
    allBtn.addEventListener("click", function () {
      state.fleetFilter = "all";
      state.page = 1;
      buildFleetChips();
      applyFilterAndRender();
    });
    dom.fleetChipsRow.appendChild(allBtn);

    values.forEach(function (val) {
      var btn = createChipBtn(val, state.fleetFilter === val, false);
      btn.addEventListener("click", function () {
        state.fleetFilter = state.fleetFilter === val ? "all" : val;
        state.page = 1;
        buildFleetChips();
        applyFilterAndRender();
      });
      dom.fleetChipsRow.appendChild(btn);
    });
  }

  function buildGroupChips() {
    dom.groupChipsRow.innerHTML = "";
    // Chỉ hiển thị nhóm thông số khi sheet có các cột cấu hình tàu bay hoặc nhiều hơn 7 cột
    if (state.headers.length <= 7) return;

    var hasAircraftCols = state.headers.indexOf("FAK") !== -1 || state.headers.indexOf("SEAT COVER") !== -1;
    if (!hasAircraftCols) return;

    var label = document.createElement("span");
    label.className = "chips-label";
    label.textContent = "Nhóm hiển thị:";
    dom.groupChipsRow.appendChild(label);

    FIELD_GROUPS.forEach(function (grp) {
      var btn = createChipBtn(grp.label, state.fieldGroup === grp.id, true);
      btn.addEventListener("click", function () {
        state.fieldGroup = grp.id;
        buildGroupChips();
        renderQuickAnswer();
        renderResults();
      });
      dom.groupChipsRow.appendChild(btn);
    });
  }

  function createChipBtn(text, isActive, isGroup) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "chip" + (isGroup ? " is-group" : "") + (isActive ? " is-active" : "");
    btn.textContent = text;
    return btn;
  }

  function getVisibleHeaders() {
    if (state.fieldGroup !== "all") {
      for (var i = 0; i < FIELD_GROUPS.length; i++) {
        if (FIELD_GROUPS[i].id === state.fieldGroup && FIELD_GROUPS[i].cols) {
          var matched = FIELD_GROUPS[i].cols.filter(function (c) {
            return state.headers.indexOf(c) !== -1;
          });
          if (matched.length > 0) return matched;
        }
      }
    }
    return state.headers;
  }

  function clearSearch() {
    dom.searchInput.value = "";
    dom.clearSearchBtn.hidden = true;
    state.query = "";
    state.page = 1;
    applyFilterAndRender();
  }

  function applyFilterAndRender() {
    var baseRows = state.rows;
    if (state.fleetFilter !== "all") {
      var catCol = detectCategoryColumn();
      if (catCol) {
        baseRows = baseRows.filter(function (r) {
          return String(r[catCol] || "").trim() === state.fleetFilter;
        });
      }
    }

    state.filteredRows = Engine.filterRows(baseRows, state.headers, state.query, state.column);
    renderQuickAnswer();
    renderResults();
  }

  /**
   * Khối "Trả lời nhanh" — hiển thị ngay bản ghi khớp nhất trên cùng khi người dùng gõ từ khóa
   * (hoặc khi lọc còn ít kết quả), gom nhóm thông số gọn gàng với nút sao chép từng giá trị.
   */
  function renderQuickAnswer() {
    dom.quickAnswerSection.innerHTML = "";
    var hasQuery = Engine.tokenizeQuery(state.query).length > 0;
    if (!hasQuery || state.filteredRows.length === 0 || state.loading) {
      dom.quickAnswerSection.hidden = true;
      return;
    }

    // Ưu tiên bản ghi khớp chính xác ở cột đầu tiên (ví dụ mã A/C: A897, B218)
    var normQ = Engine.normalizeVietnamese(state.query);
    var primaryKey = state.headers[0];
    var bestRow = state.filteredRows[0];
    for (var i = 0; i < state.filteredRows.length; i++) {
      if (Engine.normalizeVietnamese(state.filteredRows[i][primaryKey]) === normQ) {
        bestRow = state.filteredRows[i];
        break;
      }
    }

    dom.quickAnswerSection.hidden = false;

    var card = document.createElement("article");
    card.className = "quick-answer-card";

    var header = document.createElement("div");
    header.className = "qa-header";

    var left = document.createElement("div");
    var eyebrow = document.createElement("div");
    eyebrow.className = "qa-eyebrow";
    eyebrow.textContent =
      "Trả lời nhanh" +
      (state.filteredRows.length > 1 ? " • Khớp nhất trong " + state.filteredRows.length + " kết quả" : "");
    left.appendChild(eyebrow);

    var idWrap = document.createElement("div");
    idWrap.className = "qa-identity";

    var title = document.createElement("h2");
    title.className = "qa-title";
    appendHighlightedText(title, bestRow[primaryKey] || "Kết quả khớp nhất", state.query);
    idWrap.appendChild(title);

    var badges = document.createElement("div");
    badges.className = "qa-badges";
    ["TYPE A/C", "MSN", "SỐ GHẾ"].forEach(function (col) {
      if (state.headers.indexOf(col) !== -1 && bestRow[col]) {
        var pill = document.createElement("span");
        pill.className = "qa-pill";
        pill.textContent = (col === "MSN" ? "MSN " : "") + bestRow[col];
        badges.appendChild(pill);
      }
    });
    idWrap.appendChild(badges);
    left.appendChild(idWrap);
    header.appendChild(left);

    var actions = document.createElement("div");
    actions.className = "qa-actions";

    var copySummaryBtn = document.createElement("button");
    copySummaryBtn.type = "button";
    copySummaryBtn.className = "btn btn-secondary";
    copySummaryBtn.textContent = "Sao chép tóm tắt";
    copySummaryBtn.addEventListener("click", function () {
      var visible = getVisibleHeaders();
      var summary = visible
        .filter(function (h) { return bestRow[h]; })
        .map(function (h) { return h + ": " + bestRow[h]; })
        .join("\n");
      copyToClipboard(summary, bestRow[primaryKey] || "tóm tắt");
    });

    var detailBtn = document.createElement("button");
    detailBtn.type = "button";
    detailBtn.className = "btn btn-primary";
    detailBtn.textContent = "Xem đầy đủ";
    detailBtn.addEventListener("click", function () {
      openDetailModal(bestRow);
    });

    actions.appendChild(copySummaryBtn);
    actions.appendChild(detailBtn);
    header.appendChild(actions);
    card.appendChild(header);

    var grid = document.createElement("div");
    grid.className = "qa-grid";

    var visibleCols = getVisibleHeaders().filter(function (h) {
      return h !== primaryKey;
    });

    visibleCols.forEach(function (col) {
      var val = String(bestRow[col] || "").trim();
      if (!val && state.fieldGroup === "all") return; // Rút gọn ô trống khi xem tất cả để đọc siêu nhanh

      var tile = document.createElement("div");
      tile.className = "qa-tile";

      var main = document.createElement("div");
      main.className = "qa-tile-main";

      var lbl = document.createElement("div");
      lbl.className = "qa-tile-label";
      lbl.textContent = col;

      var valEl = document.createElement("div");
      valEl.className = "qa-tile-value";
      appendHighlightedText(valEl, val || "—", state.query);

      main.appendChild(lbl);
      main.appendChild(valEl);
      tile.appendChild(main);

      if (val && val !== "N/A") {
        var cp = document.createElement("button");
        cp.type = "button";
        cp.className = "qa-copy-btn";
        cp.textContent = "Chép";
        cp.setAttribute("aria-label", "Sao chép " + col);
        cp.addEventListener("click", function () {
          copyToClipboard(val, col);
        });
        tile.appendChild(cp);
      }

      grid.appendChild(tile);
    });

    card.appendChild(grid);
    dom.quickAnswerSection.appendChild(card);
  }

  function renderNotice() {
    if (state.error) {
      dom.noticeBanner.hidden = false;
      dom.noticeBanner.classList.add("is-error");
      dom.noticeText.textContent = "Lỗi kết nối Google Sheet: " + state.error + " (Đang hiển thị dữ liệu mẫu)";
      dom.noticeActionBtn.textContent = "Kiểm tra lại";
      dom.noticeActionBtn.onclick = openSettingsModal;
      return;
    }

    if (state.mode === "demo") {
      dom.noticeBanner.hidden = false;
      dom.noticeBanner.classList.remove("is-error");
      dom.noticeText.textContent = "Đang hiển thị dữ liệu mẫu cục bộ. Khi chạy trên Vercel có APPS_SCRIPT_URL sẽ tự lấy dữ liệu thật.";
      dom.noticeActionBtn.textContent = "Cấu hình URL";
      dom.noticeActionBtn.onclick = openSettingsModal;
      return;
    }

    dom.noticeBanner.hidden = true;
  }

  function setLoading(isLoading) {
    state.loading = isLoading;
    dom.resultsContainer.setAttribute("aria-busy", String(isLoading));
    dom.refreshBtn.disabled = isLoading;

    if (isLoading) {
      dom.quickAnswerSection.hidden = true;
      dom.paginationNav.hidden = true;
      var skel = document.createElement("div");
      skel.className = "skeleton-grid";
      for (var i = 0; i < 6; i++) {
        var box = document.createElement("div");
        box.className = "skeleton-card";
        skel.appendChild(box);
      }
      dom.resultsContainer.innerHTML = "";
      dom.resultsContainer.appendChild(skel);
    }
  }

  function renderResults() {
    if (state.loading) return;

    var paged = Engine.paginateRows(state.filteredRows, state.page, state.pageSize);
    state.page = paged.page;

    dom.resultsCount.textContent = paged.total + " / " + state.rows.length + " bản ghi";

    if (state.updatedAt) {
      try {
        var dt = new Date(state.updatedAt);
        dom.datasetUpdatedAt.textContent =
          "• Cập nhật " + dt.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
      } catch (_e) {
        dom.datasetUpdatedAt.textContent = "";
      }
    } else {
      dom.datasetUpdatedAt.textContent = "";
    }

    dom.resultsContainer.innerHTML = "";

    if (paged.total === 0) {
      dom.paginationNav.hidden = true;
      renderEmptyState();
      return;
    }

    var view = resolveEffectiveView();
    if (view === "table") {
      renderTableView(paged.items);
    } else {
      renderCardsView(paged.items);
    }

    if (paged.totalPages > 1) {
      dom.paginationNav.hidden = false;
      dom.pageInfo.textContent = "Trang " + paged.page + " / " + paged.totalPages;
      dom.prevPageBtn.disabled = paged.page <= 1;
      dom.nextPageBtn.disabled = paged.page >= paged.totalPages;
    } else {
      dom.paginationNav.hidden = true;
    }
  }

  function renderTableView(items) {
    var visibleCols = getVisibleHeaders();
    // Nếu đang ở chế độ "Tất cả" và sheet có > 10 cột, ưu tiên hiển thị 9 cột chính để bảng desktop không tràn quá dài
    if (state.fieldGroup === "all" && visibleCols.length > 10) {
      var compact = [
        "A/C", "TYPE A/C", "MSN", "IFE", "FAK", "MEDICAL KIT", "EEL", "SEAT COVER", "SỐ GHẾ"
      ].filter(function (c) {
        return visibleCols.indexOf(c) !== -1;
      });
      if (compact.length >= 4) visibleCols = compact;
    }

    var wrap = document.createElement("div");
    wrap.className = "table-wrap";

    var table = document.createElement("table");
    table.className = "data-table";

    var thead = document.createElement("thead");
    var headRow = document.createElement("tr");
    visibleCols.forEach(function (h) {
      var th = document.createElement("th");
      th.scope = "col";
      th.textContent = h;
      headRow.appendChild(th);
    });
    thead.appendChild(headRow);
    table.appendChild(thead);

    var tbody = document.createElement("tbody");
    items.forEach(function (row) {
      var tr = document.createElement("tr");
      tr.tabIndex = 0;
      tr.setAttribute("role", "button");
      tr.setAttribute("aria-label", "Xem chi tiết " + (row[visibleCols[0]] || "dòng " + row._row));
      tr.addEventListener("click", function () {
        openDetailModal(row);
      });
      tr.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openDetailModal(row);
        }
      });

      visibleCols.forEach(function (h, idx) {
        var td = document.createElement("td");
        if (idx === 0) td.className = "cell-primary";
        appendHighlightedText(td, row[h] || "—", state.query);
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });

    table.appendChild(tbody);
    wrap.appendChild(table);
    dom.resultsContainer.appendChild(wrap);
  }

  function renderCardsView(items) {
    var grid = document.createElement("div");
    grid.className = "cards-grid" + (window.innerWidth >= 1024 ? " is-desktop-grid" : "");

    var visibleCols = getVisibleHeaders();
    var primaryCol = visibleCols[0];
    var badgeCol = visibleCols.indexOf("TYPE A/C") !== -1
      ? "TYPE A/C"
      : (visibleCols.indexOf("TYPE AC") !== -1 ? "TYPE AC" : visibleCols[1]);
    var detailCols = visibleCols.filter(function (h) {
      return h !== primaryCol && h !== badgeCol;
    });

    items.forEach(function (row) {
      var card = document.createElement("button");
      card.type = "button";
      card.className = "record-card";
      card.addEventListener("click", function () {
        openDetailModal(row);
      });

      var header = document.createElement("div");
      header.className = "card-header";

      var title = document.createElement("h3");
      title.className = "card-title";
      appendHighlightedText(title, row[primaryCol] || "Không mã", state.query);
      header.appendChild(title);

      if (badgeCol && row[badgeCol]) {
        var badge = document.createElement("span");
        badge.className = "card-badge";
        appendHighlightedText(badge, row[badgeCol], state.query);
        header.appendChild(badge);
      }

      card.appendChild(header);

      if (detailCols.length > 0) {
        var dl = document.createElement("dl");
        dl.className = "card-fields";
        detailCols.slice(0, 6).forEach(function (col) {
          var val = String(row[col] || "").trim();
          if (!val && state.fieldGroup === "all") return;
          var field = document.createElement("div");
          field.className = "card-field";

          var dt = document.createElement("dt");
          dt.textContent = col;
          var dd = document.createElement("dd");
          appendHighlightedText(dd, val || "—", state.query);

          field.appendChild(dt);
          field.appendChild(dd);
          dl.appendChild(field);
        });
        card.appendChild(dl);
      }

      var footer = document.createElement("div");
      footer.className = "card-footer";
      var footLeft = document.createElement("span");
      footLeft.textContent = row["SỐ GHẾ"] ? "Ghế: " + row["SỐ GHẾ"] : "Dòng #" + (row._row || "-");
      var footRight = document.createElement("span");
      footRight.textContent = "Xem đủ " + state.headers.length + " cột →";
      footer.appendChild(footLeft);
      footer.appendChild(footRight);
      card.appendChild(footer);

      grid.appendChild(card);
    });

    dom.resultsContainer.appendChild(grid);
  }

  function renderEmptyState() {
    var box = document.createElement("div");
    box.className = "state-box";

    box.innerHTML =
      '<div class="state-icon" aria-hidden="true">' +
      '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
      '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/><path d="M8 11h6"/>' +
      "</svg></div>";

    var title = document.createElement("h2");
    title.className = "state-title";
    title.textContent = state.query
      ? 'Không tìm thấy kết quả cho "' + state.query + '"'
      : "Chưa có dữ liệu phù hợp";

    var desc = document.createElement("p");
    desc.className = "state-desc";
    desc.textContent = "Thử bỏ dấu, chọn 'Tất cả' dòng máy bay hoặc chuyển 'Tìm theo cột' sang Tất cả các cột.";

    box.appendChild(title);
    box.appendChild(desc);

    if (state.query || state.column !== "all" || state.fleetFilter !== "all") {
      var resetBtn = document.createElement("button");
      resetBtn.type = "button";
      resetBtn.className = "btn btn-primary";
      resetBtn.textContent = "Đặt lại bộ lọc";
      resetBtn.addEventListener("click", function () {
        state.column = "all";
        state.fleetFilter = "all";
        dom.columnSelect.value = "all";
        buildFleetChips();
        clearSearch();
        dom.searchInput.focus();
      });
      box.appendChild(resetBtn);
    }

    dom.resultsContainer.appendChild(box);
  }

  function appendHighlightedText(container, text, query) {
    var segments = Engine.getHighlightSegments(text, query);
    segments.forEach(function (seg) {
      if (seg.match) {
        var mark = document.createElement("mark");
        mark.className = "search-mark";
        mark.textContent = seg.text;
        container.appendChild(mark);
      } else {
        container.appendChild(document.createTextNode(seg.text));
      }
    });
  }

  function openDetailModal(row) {
    lastFocusedEl = document.activeElement;
    var titleCol = state.headers[0];
    var subCol = state.headers.indexOf("TYPE A/C") !== -1 ? "TYPE A/C" : state.headers[1];
    dom.detailModalTitle.textContent =
      (row[titleCol] || "Chi tiết") + (subCol && row[subCol] ? " — " + row[subCol] : "");

    dom.detailModalBody.innerHTML = "";
    var dl = document.createElement("dl");
    dl.className = "detail-list";

    state.headers.forEach(function (col) {
      var val = String(row[col] || "").trim();
      var item = document.createElement("div");
      item.className = "detail-item";

      var head = document.createElement("div");
      head.className = "detail-item-head";

      var dt = document.createElement("dt");
      dt.className = "detail-label";
      dt.textContent = col;
      head.appendChild(dt);

      if (val) {
        var copyBtn = document.createElement("button");
        copyBtn.type = "button";
        copyBtn.className = "copy-mini-btn";
        copyBtn.textContent = "Sao chép";
        copyBtn.addEventListener("click", function () {
          copyToClipboard(val, col);
        });
        head.appendChild(copyBtn);
      }

      var dd = document.createElement("dd");
      dd.className = "detail-value";

      if (/^https?:\/\/\S+$/i.test(val)) {
        var a = document.createElement("a");
        a.className = "detail-link";
        a.href = val;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.textContent = val;
        dd.appendChild(a);
      } else {
        dd.textContent = val || "—";
      }

      item.appendChild(head);
      item.appendChild(dd);
      dl.appendChild(item);
    });

    dom.detailModalBody.appendChild(dl);
    dom.detailModal.hidden = false;
    dom.closeDetailBtn.focus();
  }

  function closeDetailModal() {
    dom.detailModal.hidden = true;
    if (lastFocusedEl && typeof lastFocusedEl.focus === "function") {
      lastFocusedEl.focus();
    }
  }

  function openSettingsModal() {
    lastFocusedEl = document.activeElement;
    dom.gasUrlInput.value = state.gasUrl;
    dom.settingsModal.hidden = false;
    dom.gasUrlInput.focus();
  }

  function closeSettingsModal() {
    dom.settingsModal.hidden = true;
    if (lastFocusedEl && typeof lastFocusedEl.focus === "function") {
      lastFocusedEl.focus();
    }
  }

  function copyToClipboard(text, label) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        showToast("Đã sao chép " + label);
      });
    } else {
      showToast("Trình duyệt không hỗ trợ sao chép tự động");
    }
  }

  function showToast(msg) {
    dom.toast.textContent = msg;
    dom.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      dom.toast.hidden = true;
    }, 2600);
  }

  function scrollToTopSmooth() {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  init();
})();
