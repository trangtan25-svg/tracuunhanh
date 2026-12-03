(function () {
  "use strict";

  var Engine = window.SheetSearchEngine;
  var Config = window.SHEET_SEARCH_CONFIG || {};
  var SampleData = window.SHEET_SEARCH_SAMPLE_DATA;

  var STORAGE_KEY_URL = "sheetsearch_gas_url_v1";
  var CACHE_KEY_DATA = "sheetsearch_cached_dataset_v3";

  var state = {
    activePart: "part1",
    gasUrl: "",
    defaultGid: Config.DEFAULT_GID || "146305735",
    confGid: Config.DATA_CONF_GID || "2097957767",
    creatTaskGid: Config.CREAT_TASK_GID || "1750926827",
    mode: "demo",
    sheetTitle: "",
    tabName: "",
    headers: [],
    rows: [],
    filteredRows: [],
    updatedAt: "",
    query: "",
    acFilter: "all",
    functionFilter: "all",
    column: "all",
    page: 1,
    pageSize: Config.PAGE_SIZE || 24,
    loading: false,
    error: "",
    // Phần 2: Tạo Task & tra cứu chéo DATA CONF / DATA TASK SEARCH
    confRows: [],
    confLoaded: false,
    confLoading: false,
    acDropdownOpen: false,
    acHighlightIndex: -1,
    ctHeaders: ["ID", "AC", "Tài liệu", "Loại công việc", "Vị trí", "Nội dụng WO", "Nội dung trả lời"],
    ctRows: [],
    ctLoaded: false,
    ctLoading: false,
    ctSubmitting: false,
    ctQuery: "",
    ctColumn: "all",
    ctAcFilter: "all",
    woManualEdited: false,
    replyManualEdited: false,
    replyDetailManualEdited: false
  };

  var dom = {
    appTitle: document.getElementById("appTitle"),
    appSubtitle: document.getElementById("appSubtitle"),
    tabPart1: document.getElementById("tabPart1"),
    tabPart2: document.getElementById("tabPart2"),
    panelPart1: document.getElementById("panelPart1"),
    panelPart2: document.getElementById("panelPart2"),
    ctNoticeBanner: document.getElementById("ctNoticeBanner"),
    ctNoticeText: document.getElementById("ctNoticeText"),
    createTaskForm: document.getElementById("createTaskForm"),
    ctAcInput: document.getElementById("ctAcInput"),
    ctAcDropdown: document.getElementById("ctAcDropdown"),
    ctAcContext: document.getElementById("ctAcContext"),
    ctWorkTypeInput: document.getElementById("ctWorkTypeInput"),
    ctWorkTypeChips: document.getElementById("ctWorkTypeChips"),
    ctLocationInput: document.getElementById("ctLocationInput"),
    ctLocationChips: document.getElementById("ctLocationChips"),
    ctDocInput: document.getElementById("ctDocInput"),
    ctDocTypeChips: document.getElementById("ctDocTypeChips"),
    ctAutoWoBtn: document.getElementById("ctAutoWoBtn"),
    ctWoItemInput: document.getElementById("ctWoItemInput"),
    ctWoItemChips: document.getElementById("ctWoItemChips"),
    ctWoCondInput: document.getElementById("ctWoCondInput"),
    ctWoCondChips: document.getElementById("ctWoCondChips"),
    ctWoInput: document.getElementById("ctWoInput"),
    ctSuggestBox: document.getElementById("ctSuggestBox"),
    ctSuggestList: document.getElementById("ctSuggestList"),
    ctReplyDetailInput: document.getElementById("ctReplyDetailInput"),
    ctReplyDetailChips: document.getElementById("ctReplyDetailChips"),
    ctRevInput: document.getElementById("ctRevInput"),
    ctRevChips: document.getElementById("ctRevChips"),
    ctReplyInput: document.getElementById("ctReplyInput"),
    ctDupWarning: document.getElementById("ctDupWarning"),
    ctAutoReplyBtn: document.getElementById("ctAutoReplyBtn"),
    ctCopyReplyBtn: document.getElementById("ctCopyReplyBtn"),
    ctResetBtn: document.getElementById("ctResetBtn"),
    ctSubmitBtn: document.getElementById("ctSubmitBtn"),
    ctListCount: document.getElementById("ctListCount"),
    ctSearchInput: document.getElementById("ctSearchInput"),
    ctClearSearchBtn: document.getElementById("ctClearSearchBtn"),
    ctColumnSelect: document.getElementById("ctColumnSelect"),
    ctAcChipsRow: document.getElementById("ctAcChipsRow"),
    ctRefreshBtn: document.getElementById("ctRefreshBtn"),
    ctListContainer: document.getElementById("ctListContainer"),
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
    resultsCount: document.getElementById("resultsCount"),
    datasetUpdatedAt: document.getElementById("datasetUpdatedAt"),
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
    } catch (_e) { }

    state.gasUrl = (Config.APPS_SCRIPT_URL || savedUrl || "").trim();

    bindEvents();
    loadData(false);
  }

  function bindEvents() {
    dom.tabPart1.addEventListener("click", function () {
      switchPart("part1");
    });

    dom.tabPart2.addEventListener("click", function () {
      switchPart("part2");
    });

    bindCreateTaskEvents();

    dom.searchInput.addEventListener("input", function () {
      var val = dom.searchInput.value;
      dom.clearSearchBtn.hidden = val.length === 0;
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(function () {
        state.query = val;
        state.page = 1;
        applyFilterAndRender();
      }, 150);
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

    if (!isPart1) {
      ensurePart2DataLoaded();
    }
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
    } catch (_e) { }
  }

  function isHiddenColumn(colName) {
    return String(colName || "").trim().toUpperCase() === "ID";
  }

  function getDisplayHeaders() {
    return state.headers.filter(function (h) {
      return !isHiddenColumn(h);
    });
  }

  function buildGidQuery() {
    return state.defaultGid ? "&gid=" + encodeURIComponent(state.defaultGid) : "";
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
        .getSheetDataForClient(Boolean(forceRefresh), "", state.defaultGid);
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
          var ttlMs = (Config.CLIENT_CACHE_TTL_SECONDS || 30) * 1000;
          if (
            cachedObj &&
            cachedObj.url === state.gasUrl &&
            cachedObj.gid === state.defaultGid &&
            Date.now() - cachedObj.savedAt < ttlMs &&
            cachedObj.data
          ) {
            applyDataset(cachedObj.data, "live");
            return;
          }
        }
      } catch (_e) { }
    }

    setLoading(true);
    var separator = state.gasUrl.indexOf("?") === -1 ? "?" : "&";
    var endpoint =
      state.gasUrl +
      separator +
      "action=all" +
      buildGidQuery() +
      (forceRefresh ? "&refresh=1" : "") +
      "&_t=" +
      Date.now();

    fetchDataset(endpoint)
      .then(function (data) {
        if (!data || data.ok === false) {
          throw new Error((data && data.error) || "Không thể đọc dữ liệu từ Google Sheet.");
        }
        try {
          sessionStorage.setItem(
            CACHE_KEY_DATA,
            JSON.stringify({ url: state.gasUrl, gid: state.defaultGid, savedAt: Date.now(), data: data })
          );
        } catch (_e) { }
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
          var ttlMs = (Config.CLIENT_CACHE_TTL_SECONDS || 30) * 1000;
          if (
            cachedObj &&
            cachedObj.url === apiBase &&
            cachedObj.gid === state.defaultGid &&
            Date.now() - cachedObj.savedAt < ttlMs &&
            cachedObj.data
          ) {
            applyDataset(cachedObj.data, "live");
            return;
          }
        }
      } catch (_e) { }
    }

    setLoading(true);
    var endpoint =
      apiBase +
      "?action=all" +
      buildGidQuery() +
      (forceRefresh ? "&refresh=1" : "") +
      "&_t=" +
      Date.now();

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
          sessionStorage.setItem(
            CACHE_KEY_DATA,
            JSON.stringify({ url: apiBase, gid: state.defaultGid, savedAt: Date.now(), data: data })
          );
        } catch (_e) { }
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
    state.tabName = normalized.tabName || "DATA  TASK SEARCH";
    state.headers = Array.isArray(normalized.headers) ? normalized.headers : [];
    state.rows = Array.isArray(normalized.rows) ? normalized.rows : [];
    state.updatedAt = normalized.updatedAt || "";

    dom.connectionBtn.classList.toggle("is-live", mode === "live");
    dom.connectionLabel.textContent =
      mode === "live"
        ? (state.tabName || state.sheetTitle)
        : "Dữ liệu mẫu";

    populateColumnOptions();
    buildAcChips();
    buildFunctionChips();
    renderNotice();
    applyFilterAndRender();
    refreshPart2Helpers();

    // Tải ngầm DATA CONF & creat task ngay khi web vừa mở để phần Tạo Task mở ra là có gợi ý tức thì
    if (mode === "live") {
      setTimeout(function () {
        if (!state.confLoaded && !state.confLoading) loadConfData();
        if (!state.ctLoaded && !state.ctLoading) loadCreatTaskData(false);
      }, 60);
    }
  }

  function populateColumnOptions() {
    var visibleHeaders = getDisplayHeaders();
    var prevCol = state.column;
    dom.columnSelect.innerHTML = "";
    var allOpt = document.createElement("option");
    allOpt.value = "all";
    allOpt.textContent = "Tất cả các cột (" + visibleHeaders.length + ")";
    dom.columnSelect.appendChild(allOpt);

    visibleHeaders.forEach(function (header) {
      var opt = document.createElement("option");
      opt.value = header;
      opt.textContent = header;
      dom.columnSelect.appendChild(opt);
    });

    if (prevCol === "all" || visibleHeaders.indexOf(prevCol) !== -1) {
      dom.columnSelect.value = prevCol;
    } else {
      state.column = "all";
      dom.columnSelect.value = "all";
    }
  }

  function getUniqueValuesForCol(colName) {
    if (state.headers.indexOf(colName) === -1) return [];
    var seen = {};
    var values = [];
    state.rows.forEach(function (row) {
      var v = String(row[colName] || "").trim();
      if (v && !seen[v]) {
        seen[v] = true;
        values.push(v);
      }
    });
    return values;
  }

  function buildAcChips() {
    dom.fleetChipsRow.innerHTML = "";
    var acCol = state.headers.indexOf("A/C") !== -1 ? "A/C" : null;
    if (!acCol) return;

    var values = getUniqueValuesForCol(acCol);
    if (values.length < 2 || values.length > 10) return;

    var label = document.createElement("span");
    label.className = "chips-label";
    label.textContent = "Tàu bay (A/C):";
    dom.fleetChipsRow.appendChild(label);

    var allBtn = createChipBtn("Tất cả", state.acFilter === "all", false);
    allBtn.addEventListener("click", function () {
      state.acFilter = "all";
      state.page = 1;
      buildAcChips();
      applyFilterAndRender();
    });
    dom.fleetChipsRow.appendChild(allBtn);

    values.forEach(function (val) {
      var btn = createChipBtn(val, state.acFilter === val, false);
      btn.addEventListener("click", function () {
        state.acFilter = state.acFilter === val ? "all" : val;
        state.page = 1;
        buildAcChips();
        applyFilterAndRender();
      });
      dom.fleetChipsRow.appendChild(btn);
    });
  }

  function buildFunctionChips() {
    dom.groupChipsRow.innerHTML = "";
    var fnCol = state.headers.indexOf("Funtion") !== -1
      ? "Funtion"
      : (state.headers.indexOf("Function") !== -1 ? "Function" : null);
    if (!fnCol) return;

    var values = getUniqueValuesForCol(fnCol);
    if (values.length < 2 || values.length > 8) return;

    var label = document.createElement("span");
    label.className = "chips-label";
    label.textContent = "Phân hệ:";
    dom.groupChipsRow.appendChild(label);

    var allBtn = createChipBtn("Tất cả", state.functionFilter === "all", true);
    allBtn.addEventListener("click", function () {
      state.functionFilter = "all";
      state.page = 1;
      buildFunctionChips();
      applyFilterAndRender();
    });
    dom.groupChipsRow.appendChild(allBtn);

    values.forEach(function (val) {
      var btn = createChipBtn(val, state.functionFilter === val, true);
      btn.addEventListener("click", function () {
        state.functionFilter = state.functionFilter === val ? "all" : val;
        state.page = 1;
        buildFunctionChips();
        applyFilterAndRender();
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

  function clearSearch() {
    dom.searchInput.value = "";
    dom.clearSearchBtn.hidden = true;
    state.query = "";
    state.page = 1;
    applyFilterAndRender();
  }

  function applyFilterAndRender() {
    var baseRows = state.rows;

    if (state.acFilter !== "all" && state.headers.indexOf("A/C") !== -1) {
      baseRows = baseRows.filter(function (r) {
        return String(r["A/C"] || "").trim() === state.acFilter;
      });
    }

    var fnCol = state.headers.indexOf("Funtion") !== -1
      ? "Funtion"
      : (state.headers.indexOf("Function") !== -1 ? "Function" : null);
    if (state.functionFilter !== "all" && fnCol) {
      baseRows = baseRows.filter(function (r) {
        return String(r[fnCol] || "").trim() === state.functionFilter;
      });
    }

    state.filteredRows = Engine.filterRows(baseRows, state.headers, state.query, state.column);
    renderResults();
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

    renderTableView(paged.items);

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
    var visibleHeaders = getDisplayHeaders();
    var wrap = document.createElement("div");
    wrap.className = "table-wrap";

    var table = document.createElement("table");
    table.className = "data-table";

    var thead = document.createElement("thead");
    var headRow = document.createElement("tr");
    visibleHeaders.forEach(function (h) {
      var th = document.createElement("th");
      th.scope = "col";
      th.textContent = h;
      if (h === "CONTENT") th.className = "col-content";
      else if (h === "TASK") th.className = "col-task";
      else if (h === "TYPE2") th.className = "col-type2 hide-on-mobile";
      else if (h === "CAT") th.className = "col-cat hide-on-mobile";
      else if (h === "Funtion" || h === "Function") th.className = "cell-compact hide-on-mobile";
      else if (h === "A/C") th.className = "cell-compact";
      headRow.appendChild(th);
    });
    thead.appendChild(headRow);
    table.appendChild(thead);

    var tbody = document.createElement("tbody");
    items.forEach(function (row) {
      var tr = document.createElement("tr");
      tr.tabIndex = 0;
      tr.setAttribute("role", "button");
      tr.setAttribute("aria-label", "Xem chi tiết " + (row["CONTENT"] || row["TASK"] || "dòng " + row._row));
      tr.addEventListener("click", function () {
        openDetailModal(row);
      });
      tr.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openDetailModal(row);
        }
      });

      visibleHeaders.forEach(function (h) {
        var td = document.createElement("td");
        var cellText = row[h] || "—";

        if (h === "CONTENT") {
          td.className = "col-content";
          td.title = cellText;
          var clampDiv = document.createElement("div");
          clampDiv.className = "cell-content-clamp";
          appendHighlightedText(clampDiv, cellText, state.query);
          td.appendChild(clampDiv);
        } else {
          if (h === "A/C") {
            td.className = "cell-compact cell-primary";
          } else if (h === "Funtion" || h === "Function") {
            td.className = "cell-compact hide-on-mobile";
          } else if (h === "TASK") {
            td.className = "col-task cell-mono";
          } else if (h === "TYPE2") {
            td.className = "col-type2 hide-on-mobile";
          } else if (h === "CAT") {
            td.className = "col-cat hide-on-mobile";
          }
          appendHighlightedText(td, cellText, state.query);
        }

        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });

    table.appendChild(tbody);
    wrap.appendChild(table);
    dom.resultsContainer.appendChild(wrap);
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
    desc.textContent = "Thử bỏ dấu, chọn 'Tất cả' dòng tàu bay/phân hệ hoặc bấm Làm mới để đồng bộ dòng mới từ Google Sheet.";

    box.appendChild(title);
    box.appendChild(desc);

    if (state.query || state.column !== "all" || state.acFilter !== "all" || state.functionFilter !== "all") {
      var resetBtn = document.createElement("button");
      resetBtn.type = "button";
      resetBtn.className = "btn btn-primary";
      resetBtn.textContent = "Đặt lại bộ lọc";
      resetBtn.addEventListener("click", function () {
        state.column = "all";
        state.acFilter = "all";
        state.functionFilter = "all";
        dom.columnSelect.value = "all";
        buildAcChips();
        buildFunctionChips();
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

  function openDetailModal(row, headersOverride) {
    lastFocusedEl = document.activeElement;
    dom.detailModalTitle.textContent =
      (row["CONTENT"] || row["Nội dụng WO"] || row["TASK"] || "Chi tiết") +
      ((row["A/C"] || row["AC"]) ? " — " + (row["A/C"] || row["AC"]) : "");

    dom.detailModalBody.innerHTML = "";
    var dl = document.createElement("dl");
    dl.className = "detail-list";

    var cols = Array.isArray(headersOverride)
      ? headersOverride.filter(function (h) { return !isHiddenColumn(h); })
      : getDisplayHeaders();

    cols.forEach(function (col) {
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
      dd.className = "detail-value" + (col === "TASK" ? " cell-mono" : "");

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

  /* =========================================================
     PHẦN 2: TẠO TASK (creat task) + GỢI Ý DATA CONF / TASK
     ========================================================= */

  var CT_HISTORY_KEY = "sheetsearch_ct_history_v1";
  var DEFAULT_WORK_TYPES = ["replaced", "checked", "repaired", "reset", "cleaned"];
  var DEFAULT_WO_ITEMS = ["fak", "medical kit", "eel", "seat cover", "att seat"];
  var DEFAULT_WO_CONDS = ["opened", "missing", "damaged", "expired", "torn"];

  function readLocalCtHistory() {
    try {
      var raw = localStorage.getItem(CT_HISTORY_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") return parsed;
      }
    } catch (_e) { }
    return { workTypes: [], locations: [], items: [], conditions: [], replyDetails: [], revs: [] };
  }

  function recordLocalCtHistory(entries) {
    var hist = readLocalCtHistory();
    Object.keys(entries).forEach(function (k) {
      var val = String(entries[k] || "").trim();
      if (!val || val === "___" || val.length > 40) return;
      var arr = Array.isArray(hist[k]) ? hist[k] : [];
      var normVal = Engine.normalizeVietnamese(val);
      arr = arr.filter(function (x) {
        return Engine.normalizeVietnamese(x) !== normVal;
      });
      arr.unshift(val);
      hist[k] = arr.slice(0, 12);
    });
    try {
      localStorage.setItem(CT_HISTORY_KEY, JSON.stringify(hist));
    } catch (_e) { }
  }

  function renderDynamicChipBar(container, values, currentValue, onSelect, hideWhenEmpty) {
    if (!container) return;
    container.innerHTML = "";
    if (!values || values.length === 0) {
      if (hideWhenEmpty) container.hidden = true;
      return;
    }
    container.hidden = false;
    var normCur = Engine.normalizeVietnamese(currentValue);

    values.forEach(function (val) {
      var btn = document.createElement("button");
      btn.type = "button";
      var isAct = normCur !== "" && normCur === Engine.normalizeVietnamese(val);
      btn.className = "chip is-group" + (isAct ? " is-active" : "");
      btn.textContent = val;
      btn.addEventListener("click", function () {
        onSelect(val);
      });
      container.appendChild(btn);
    });
  }

  function renderAllCtSuggestionChips() {
    var sheetHist = Engine.extractCreatedTaskHistory(state.ctRows);
    var localHist = readLocalCtHistory();

    var workTypes = Engine.mergeSuggestionChips(DEFAULT_WORK_TYPES, sheetHist.workTypes, localHist.workTypes, 12);
    renderDynamicChipBar(dom.ctWorkTypeChips, workTypes, dom.ctWorkTypeInput.value, function (val) {
      dom.ctWorkTypeInput.value = val;
      updateWorkTypeChipState();
      applyAutoReplyIfAllowed(false);
      refreshPart2Helpers();
    }, false);

    var locations = Engine.mergeSuggestionChips([], sheetHist.locations, localHist.locations, 10);
    renderDynamicChipBar(dom.ctLocationChips, locations, dom.ctLocationInput.value, function (val) {
      dom.ctLocationInput.value = val;
      updateLocationChipState();
      applyAutoWoIfAllowed(false);
      applyAutoReplyIfAllowed(false);
      refreshPart2Helpers();
    }, true);

    var woItems = Engine.mergeSuggestionChips(DEFAULT_WO_ITEMS, sheetHist.items, localHist.items, 12);
    renderDynamicChipBar(dom.ctWoItemChips, woItems, dom.ctWoItemInput.value, function (val) {
      dom.ctWoItemInput.value = val;
      if (!state.replyDetailManualEdited) {
        dom.ctReplyDetailInput.value = val;
      }
      updateWoBuilderChipStates();
      applyAutoWoIfAllowed(true);
      applyAutoReplyIfAllowed(false);
      refreshPart2Helpers();
    }, false);

    var woConds = Engine.mergeSuggestionChips(DEFAULT_WO_CONDS, sheetHist.conditions, localHist.conditions, 12);
    renderDynamicChipBar(dom.ctWoCondChips, woConds, dom.ctWoCondInput.value, function (val) {
      dom.ctWoCondInput.value = val;
      updateWoBuilderChipStates();
      applyAutoWoIfAllowed(true);
      refreshPart2Helpers();
    }, false);

    var replyDetails = Engine.mergeSuggestionChips([], sheetHist.items, localHist.replyDetails, 10);
    renderDynamicChipBar(dom.ctReplyDetailChips, replyDetails, dom.ctReplyDetailInput.value, function (val) {
      dom.ctReplyDetailInput.value = val;
      state.replyDetailManualEdited = true;
      updateReplyDetailChipState();
      applyAutoReplyIfAllowed(false);
    }, true);

    var revs = Engine.mergeSuggestionChips([], sheetHist.revs, localHist.revs, 10);
    renderDynamicChipBar(dom.ctRevChips, revs, dom.ctRevInput.value, function (val) {
      dom.ctRevInput.value = val;
      updateRevChipState();
      applyAutoReplyIfAllowed(false);
    }, true);
  }

  function bindCreateTaskEvents() {
    if (!dom.createTaskForm) return;

    renderAllCtSuggestionChips();

    dom.ctWoItemInput.addEventListener("input", function () {
      if (!state.replyDetailManualEdited) {
        dom.ctReplyDetailInput.value = dom.ctWoItemInput.value;
      }
      updateWoBuilderChipStates();
      applyAutoWoIfAllowed(false);
      applyAutoReplyIfAllowed(false);
      refreshPart2Helpers();
    });

    dom.ctWoCondInput.addEventListener("input", function () {
      updateWoBuilderChipStates();
      applyAutoWoIfAllowed(false);
      refreshPart2Helpers();
    });

    dom.ctWorkTypeInput.addEventListener("input", function () {
      updateWorkTypeChipState();
      applyAutoReplyIfAllowed(false);
      refreshPart2Helpers();
    });

    dom.ctAcInput.addEventListener("focus", function () {
      if (!state.confLoaded && !state.confLoading) loadConfData();
      openAcDropdown();
    });

    dom.ctAcInput.addEventListener("click", function () {
      if (!state.acDropdownOpen) openAcDropdown();
    });

    dom.ctAcInput.addEventListener("input", function () {
      state.acHighlightIndex = -1;
      openAcDropdown();
      refreshPart2Helpers();
    });

    dom.ctAcInput.addEventListener("keydown", function (e) {
      if (!state.acDropdownOpen) {
        if (e.key === "ArrowDown") {
          openAcDropdown();
        }
        return;
      }
      var opts = dom.ctAcDropdown.querySelectorAll(".ac-option");
      if (e.key === "ArrowDown") {
        e.preventDefault();
        if (opts.length > 0) {
          state.acHighlightIndex = (state.acHighlightIndex + 1) % opts.length;
          updateAcHighlight(opts);
        }
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        if (opts.length > 0) {
          state.acHighlightIndex = state.acHighlightIndex <= 0 ? opts.length - 1 : state.acHighlightIndex - 1;
          updateAcHighlight(opts);
        }
      } else if (e.key === "Enter" && state.acHighlightIndex >= 0 && opts[state.acHighlightIndex]) {
        e.preventDefault();
        opts[state.acHighlightIndex].click();
      } else if (e.key === "Escape") {
        closeAcDropdown();
      }
    });

    document.addEventListener("click", function (e) {
      if (!state.acDropdownOpen) return;
      if (e.target !== dom.ctAcInput && !dom.ctAcDropdown.contains(e.target)) {
        closeAcDropdown();
      }
    });

    dom.ctLocationInput.addEventListener("input", function () {
      updateLocationChipState();
      applyAutoWoIfAllowed(false);
      applyAutoReplyIfAllowed(false);
      refreshPart2Helpers();
    });

    dom.ctDocInput.addEventListener("input", function () {
      applyAutoReplyIfAllowed(false);
      refreshPart2Helpers();
    });

    if (dom.ctDocTypeChips) {
      dom.ctDocTypeChips.querySelectorAll("[data-doctype]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var dt = btn.getAttribute("data-doctype") || "";
          dom.ctDocInput.value = dt;
          applyAutoReplyIfAllowed(false);
          refreshPart2Helpers();
          dom.ctDocInput.focus();
        });
      });
    }

    dom.ctReplyDetailInput.addEventListener("input", function () {
      state.replyDetailManualEdited = dom.ctReplyDetailInput.value.trim() !== "";
      updateReplyDetailChipState();
      applyAutoReplyIfAllowed(false);
    });

    dom.ctRevInput.addEventListener("input", function () {
      updateRevChipState();
      applyAutoReplyIfAllowed(false);
    });

    dom.ctWoInput.addEventListener("input", function () {
      state.woManualEdited = dom.ctWoInput.value.trim() !== "";
      refreshPart2Helpers();
    });

    dom.ctReplyInput.addEventListener("input", function () {
      state.replyManualEdited = dom.ctReplyInput.value.trim() !== "";
    });

    dom.ctAutoWoBtn.addEventListener("click", function () {
      state.woManualEdited = false;
      applyAutoWoIfAllowed(true);
      refreshPart2Helpers();
      dom.ctWoInput.focus();
    });

    dom.ctAutoReplyBtn.addEventListener("click", function () {
      state.replyManualEdited = false;
      applyAutoReplyIfAllowed(true);
      dom.ctReplyInput.focus();
    });

    dom.ctCopyReplyBtn.addEventListener("click", function () {
      var val = dom.ctReplyInput.value.trim();
      if (!val) {
        showToast("Chưa có nội dung trả lời để sao chép");
        return;
      }
      copyToClipboard(val, "nội dung trả lời");
    });

    dom.ctResetBtn.addEventListener("click", function () {
      dom.createTaskForm.reset();
      state.woManualEdited = false;
      state.replyManualEdited = false;
      state.replyDetailManualEdited = false;
      updateWorkTypeChipState();
      updateWoBuilderChipStates();
      refreshPart2Helpers();
      dom.ctAcInput.focus();
    });

    dom.createTaskForm.addEventListener("submit", function (e) {
      e.preventDefault();
      submitCreateTask();
    });

    dom.ctSearchInput.addEventListener("input", function () {
      state.ctQuery = dom.ctSearchInput.value;
      dom.ctClearSearchBtn.hidden = state.ctQuery.length === 0;
      renderCreatedTasksList();
    });

    dom.ctClearSearchBtn.addEventListener("click", function () {
      dom.ctSearchInput.value = "";
      dom.ctClearSearchBtn.hidden = true;
      state.ctQuery = "";
      renderCreatedTasksList();
      dom.ctSearchInput.focus();
    });

    dom.ctColumnSelect.addEventListener("change", function () {
      state.ctColumn = dom.ctColumnSelect.value;
      renderCreatedTasksList();
    });

    dom.ctRefreshBtn.addEventListener("click", function () {
      loadCreatTaskData(true);
      loadData(true);
    });
  }

  function applyAutoWoIfAllowed(force) {
    if (!force && state.woManualEdited) return;
    var item = dom.ctWoItemInput.value.trim();
    var loc = dom.ctLocationInput.value.trim();
    var cond = dom.ctWoCondInput.value.trim();
    if (!force && !item && !loc && !cond) return;
    dom.ctWoInput.value = Engine.composeWoDraft({
      item: item,
      location: loc,
      condition: cond
    });
  }

  function applyAutoReplyIfAllowed(force) {
    if (!force && state.replyManualEdited) return;
    var wt = dom.ctWorkTypeInput.value.trim();
    var detail = dom.ctReplyDetailInput.value.trim();
    var loc = dom.ctLocationInput.value.trim();
    var doc = dom.ctDocInput.value.trim();
    var rev = dom.ctRevInput.value.trim();
    if (!force && !wt && !detail && !doc && !rev) return;
    dom.ctReplyInput.value = Engine.composeDraftReply({
      "Loại công việc": wt,
      detail: detail,
      "Vị trí": loc,
      "Tài liệu": doc,
      rev: rev
    });
  }

  function syncChipActiveClass(container, inputEl) {
    if (!container || !inputEl) return;
    var cur = Engine.normalizeVietnamese(inputEl.value);
    container.querySelectorAll(".chip").forEach(function (btn) {
      var v = Engine.normalizeVietnamese(btn.textContent);
      btn.classList.toggle("is-active", cur !== "" && cur === v);
    });
  }

  function updateWoBuilderChipStates() {
    syncChipActiveClass(dom.ctWoItemChips, dom.ctWoItemInput);
    syncChipActiveClass(dom.ctWoCondChips, dom.ctWoCondInput);
  }

  function updateWorkTypeChipState() {
    syncChipActiveClass(dom.ctWorkTypeChips, dom.ctWorkTypeInput);
  }

  function updateLocationChipState() {
    syncChipActiveClass(dom.ctLocationChips, dom.ctLocationInput);
  }

  function updateReplyDetailChipState() {
    syncChipActiveClass(dom.ctReplyDetailChips, dom.ctReplyDetailInput);
  }

  function updateRevChipState() {
    syncChipActiveClass(dom.ctRevChips, dom.ctRevInput);
  }

  function ensurePart2DataLoaded() {
    if (!state.confLoaded) {
      loadConfData();
    }
    if (!state.ctLoaded) {
      loadCreatTaskData(false);
    }
  }

  function fetchTabByGid(gid, forceRefresh) {
    if (window.google && window.google.script && window.google.script.run) {
      return new Promise(function (resolve, reject) {
        window.google.script.run
          .withSuccessHandler(resolve)
          .withFailureHandler(reject)
          .getSheetDataForClient(Boolean(forceRefresh), "", gid);
      });
    }

    var base = state.gasUrl || (Config.VERCEL_API_ENDPOINT || "/api/sheet");
    var sep = base.indexOf("?") === -1 ? "?" : "&";
    var url =
      base +
      sep +
      "action=all&gid=" +
      encodeURIComponent(gid) +
      (forceRefresh ? "&refresh=1" : "") +
      "&_t=" +
      Date.now();

    return fetch(url, { method: "GET", redirect: "follow" }).then(function (res) {
      if (!res.ok) throw new Error("HTTP " + res.status);
      return res.json();
    });
  }

  var CACHE_KEY_CONF = "sheetsearch_conf_cache_v1";

  function loadConfData() {
    if (state.confLoading) return;
    if (state.mode === "demo" && !state.gasUrl && window.location.protocol === "file:") return;

    // Kiểm tra cache ngắn hạn (5 phút) để mở lại trang là có ngay danh sách tàu bay
    try {
      var rawCached = sessionStorage.getItem(CACHE_KEY_CONF);
      if (rawCached) {
        var parsed = JSON.parse(rawCached);
        if (parsed && Date.now() - parsed.savedAt < 300000 && Array.isArray(parsed.rows)) {
          state.confRows = parsed.rows;
          state.confLoaded = true;
          if (state.acDropdownOpen) renderAcDropdown();
          refreshPart2Helpers();
          return;
        }
      }
    } catch (_e) {}

    state.confLoading = true;
    if (state.acDropdownOpen) renderAcDropdown();

    fetchTabByGid(state.confGid, false)
      .then(function (raw) {
        state.confLoading = false;
        if (!raw || raw.ok === false) return;
        var norm = Engine.normalizeDataset(raw);
        state.confRows = norm.rows || [];
        state.confLoaded = true;
        try {
          sessionStorage.setItem(
            CACHE_KEY_CONF,
            JSON.stringify({ savedAt: Date.now(), rows: state.confRows })
          );
        } catch (_e) {}
        if (state.acDropdownOpen) renderAcDropdown();
        refreshPart2Helpers();
      })
      .catch(function () {
        state.confLoading = false;
        if (state.acDropdownOpen) renderAcDropdown();
      });
  }

  function openAcDropdown() {
    state.acDropdownOpen = true;
    dom.ctAcInput.setAttribute("aria-expanded", "true");
    renderAcDropdown();
  }

  function closeAcDropdown() {
    state.acDropdownOpen = false;
    state.acHighlightIndex = -1;
    dom.ctAcInput.setAttribute("aria-expanded", "false");
    dom.ctAcDropdown.hidden = true;
  }

  function updateAcHighlight(opts) {
    for (var i = 0; i < opts.length; i++) {
      var active = i === state.acHighlightIndex;
      opts[i].classList.toggle("is-highlighted", active);
      if (active && opts[i].scrollIntoView) {
        opts[i].scrollIntoView({ block: "nearest" });
      }
    }
  }

  function renderAcDropdown() {
    if (!dom.ctAcDropdown) return;
    dom.ctAcDropdown.innerHTML = "";
    dom.ctAcDropdown.hidden = false;

    if (state.confLoading && state.confRows.length === 0) {
      var loadingEl = document.createElement("div");
      loadingEl.className = "ac-dropdown-status";
      loadingEl.textContent = "Đang tải danh sách tàu bay...";
      dom.ctAcDropdown.appendChild(loadingEl);
      return;
    }

    var matches = Engine.filterAircraftOptions(state.confRows, dom.ctAcInput.value, 15);
    if (matches.length === 0) {
      if (dom.ctAcInput.value.trim()) {
        var emptyEl = document.createElement("div");
        emptyEl.className = "ac-dropdown-status";
        emptyEl.textContent = "Không thấy trong DATA CONF — bạn vẫn có thể tự nhập tàu này.";
        dom.ctAcDropdown.appendChild(emptyEl);
      } else {
        dom.ctAcDropdown.hidden = true;
      }
      return;
    }

    matches.forEach(function (r, idx) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "ac-option" + (idx === state.acHighlightIndex ? " is-highlighted" : "");
      btn.setAttribute("role", "option");

      var acCode = Engine.getConfAcCode ? Engine.getConfAcCode(r) : String(r["A/C"] || r["AC"] || "").trim();
      var codeSpan = document.createElement("span");
      codeSpan.className = "ac-option-code";
      codeSpan.textContent = acCode;

      var metaSpan = document.createElement("span");
      metaSpan.className = "ac-option-meta";
      var typeText = Engine.getConfAcType ? Engine.getConfAcType(r) : (r["TYPE A/C"] || r["TYPE AC"] || r["TYP AC"] || "");
      metaSpan.textContent = typeText + (r["MSN"] ? " • MSN " + r["MSN"] : "");

      btn.appendChild(codeSpan);
      btn.appendChild(metaSpan);

      // Dùng mousedown preventDefault để chạm trên iPhone/iPad không bị blur trước khi chọn
      btn.addEventListener("mousedown", function (e) {
        e.preventDefault();
      });
      btn.addEventListener("click", function () {
        dom.ctAcInput.value = acCode;
        closeAcDropdown();
        refreshPart2Helpers();
        dom.ctLocationInput.focus();
      });

      dom.ctAcDropdown.appendChild(btn);
    });
  }

  function findConfRowForAc(acInput) {
    if (Engine.findAircraftInConf) {
      return Engine.findAircraftInConf(state.confRows, acInput);
    }
    var norm = Engine.normalizeVietnamese(acInput);
    if (!norm || state.confRows.length === 0) return null;
    for (var i = 0; i < state.confRows.length; i++) {
      if (Engine.normalizeVietnamese(state.confRows[i]["A/C"] || state.confRows[i]["AC"]) === norm) {
        return state.confRows[i];
      }
    }
    return null;
  }

  function refreshPart2Helpers() {
    var acVal = dom.ctAcInput.value.trim();
    var resolved = Engine.detectAircraftTypeForInput
      ? Engine.detectAircraftTypeForInput(state.confRows, acVal)
      : { confRow: findConfRowForAc(acVal), acCode: acVal, typeAc: "" };
    var confRow = resolved.confRow;
    var detectedType = resolved.typeAc || "";
    var resolvedAc = resolved.acCode || acVal;

    if (confRow) {
      dom.ctAcContext.hidden = false;
      var specs = [
        detectedType,
        confRow["MSN"] ? "MSN " + confRow["MSN"] : "",
        confRow["IFE"] && confRow["IFE"] !== "N/A" ? "IFE: " + confRow["IFE"] : "",
        confRow["FAK"] && confRow["FAK"] !== "N/A" ? "FAK: " + confRow["FAK"] : "",
        confRow["EEL"] && confRow["EEL"] !== "N/A" ? "EEL: " + confRow["EEL"] : "",
        confRow["SEAT COVER"] && confRow["SEAT COVER"] !== "N/A" ? "Seat: " + confRow["SEAT COVER"] : ""
      ].filter(Boolean);
      dom.ctAcContext.textContent = "Cấu hình " + resolvedAc + ": " + specs.join(" • ");
    } else if (detectedType) {
      dom.ctAcContext.hidden = false;
      dom.ctAcContext.textContent = "Loại tàu bay: " + detectedType + " • Gợi ý tài liệu đúng dòng tàu này";
    } else {
      dom.ctAcContext.hidden = true;
      dom.ctAcContext.textContent = "";
    }

    var woQuery = (dom.ctWoInput.value + " " + dom.ctWoItemInput.value + " " + dom.ctLocationInput.value).trim();
    var docFilter = dom.ctDocInput.value.trim();
    var suggestions = (woQuery || docFilter || detectedType || resolvedAc)
      ? Engine.suggestDocumentsForTask({
        taskRows: state.rows,
        typeAc: detectedType,
        acCode: resolvedAc,
        queryText: woQuery,
        docFilterText: docFilter,
        limit: 10
      })
      : [];

    var suggestTitleEl = dom.ctSuggestBox.querySelector(".suggest-title");
    if (suggestTitleEl) {
      var scopeLabel = detectedType || resolvedAc;
      suggestTitleEl.textContent = scopeLabel
        ? "Gợi ý Tài liệu & CMM cho " + scopeLabel + " (bấm để điền):"
        : "Gợi ý Tài liệu & CMM phù hợp (bấm để điền):";
    }

    dom.ctSuggestList.innerHTML = "";
    if (suggestions.length > 0) {
      dom.ctSuggestBox.hidden = false;
      suggestions.forEach(function (item) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "suggest-item";

        var topRow = document.createElement("div");
        topRow.className = "suggest-item-top";

        var badge = document.createElement("span");
        badge.className = "suggest-badge" + (item.source === "CMM" ? " is-cmm" : "");
        badge.textContent = item.source;

        var codeEl = document.createElement("span");
        codeEl.className = "suggest-item-code";
        codeEl.textContent = item.code;

        topRow.appendChild(badge);
        topRow.appendChild(codeEl);

        var descEl = document.createElement("span");
        descEl.className = "suggest-item-desc";
        descEl.textContent = item.label || "";

        btn.appendChild(topRow);
        btn.appendChild(descEl);
        btn.addEventListener("click", function () {
          dom.ctDocInput.value = item.code || "";
          applyAutoReplyIfAllowed(false);
          showToast("Đã điền Tài liệu: " + (item.code || ""));
        });
        dom.ctSuggestList.appendChild(btn);
      });
    } else {
      dom.ctSuggestBox.hidden = true;
    }

    renderDuplicateWarning();
  }

  function renderDuplicateWarning() {
    if (!dom.ctDupWarning) return;
    var draft = {
      "AC": dom.ctAcInput.value.trim(),
      "Vị trí": dom.ctLocationInput.value.trim(),
      "Nội dụng WO": dom.ctWoInput.value.trim()
    };

    var check = Engine.findDuplicateTasks(state.ctRows, draft);
    dom.ctDupWarning.innerHTML = "";
    if (!check || check.matches.length === 0) {
      dom.ctDupWarning.hidden = true;
      dom.ctDupWarning.classList.remove("is-exact");
      return;
    }

    dom.ctDupWarning.hidden = false;
    dom.ctDupWarning.classList.toggle("is-exact", check.exact);

    var head = document.createElement("div");
    head.className = "dup-warning-head";

    var title = document.createElement("span");
    title.textContent = check.exact
      ? "Cảnh báo trùng lặp cao: Đã có task giống hệt trong 'creat task' (" + check.matches.length + ")"
      : "Lưu ý: Phát hiện " + check.matches.length + " task tương tự đã tạo trên tàu " + (draft["AC"] || "").toUpperCase();

    var filterBtn = document.createElement("button");
    filterBtn.type = "button";
    filterBtn.className = "copy-mini-btn";
    filterBtn.textContent = "Lọc xem ở danh sách dưới";
    filterBtn.addEventListener("click", function () {
      var filterVal = draft["AC"] || draft["Vị trí"] || draft["Nội dụng WO"];
      dom.ctSearchInput.value = filterVal;
      dom.ctClearSearchBtn.hidden = filterVal.length === 0;
      state.ctQuery = filterVal;
      renderCreatedTasksList();
      dom.ctSearchInput.scrollIntoView({ behavior: "smooth", block: "center" });
    });

    head.appendChild(title);
    head.appendChild(filterBtn);
    dom.ctDupWarning.appendChild(head);

    var list = document.createElement("div");
    list.className = "dup-warning-list";
    check.matches.slice(0, 3).forEach(function (m) {
      var r = m.row;
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "dup-item-btn";
      btn.addEventListener("click", function () {
        openDetailModal(r, state.ctHeaders);
      });

      var meta = document.createElement("span");
      meta.className = "dup-item-meta";
      meta.textContent =
        (m.level === "exact" ? "[Trùng khớp] " : "[Tương tự] ") +
        (r["AC"] || "") +
        (r["Vị trí"] ? " • " + r["Vị trí"] : "") +
        (r["Tài liệu"] ? " • " + r["Tài liệu"] : "");

      var wo = document.createElement("span");
      wo.className = "dup-item-wo";
      wo.textContent =
        "WO: " + (r["Nội dụng WO"] || "—") +
        (r["Nội dung trả lời"] ? " | Trả lời: " + r["Nội dung trả lời"] : "");

      btn.appendChild(meta);
      btn.appendChild(wo);
      list.appendChild(btn);
    });
    dom.ctDupWarning.appendChild(list);
  }

  function loadCreatTaskData(forceRefresh) {
    state.ctLoading = true;
    dom.ctRefreshBtn.disabled = true;
    dom.ctListContainer.setAttribute("aria-busy", "true");
    dom.ctNoticeBanner.hidden = true;

    fetchTabByGid(state.creatTaskGid, forceRefresh)
      .then(function (raw) {
        state.ctLoading = false;
        dom.ctRefreshBtn.disabled = false;
        dom.ctListContainer.setAttribute("aria-busy", "false");
        if (!raw || raw.ok === false) {
          throw new Error((raw && raw.error) || "Không thể tải danh sách creat task.");
        }
        var norm = Engine.normalizeDataset(raw);
        if (Array.isArray(norm.headers) && norm.headers.length > 0) {
          state.ctHeaders = norm.headers;
        }
        state.ctRows = Array.isArray(norm.rows) ? norm.rows : [];
        state.ctLoaded = true;
        renderAllCtSuggestionChips();
        populateCreatedTaskFilters();
        renderCreatedTasksList();
        renderDuplicateWarning();
        if (forceRefresh) showToast("Đã cập nhật danh sách creat task");
      })
      .catch(function (err) {
        state.ctLoading = false;
        dom.ctRefreshBtn.disabled = false;
        dom.ctListContainer.setAttribute("aria-busy", "false");
        dom.ctNoticeBanner.hidden = false;
        dom.ctNoticeBanner.classList.add("is-error");
        dom.ctNoticeText.textContent =
          "Chưa tải được tab 'creat task': " + (err && err.message ? err.message : "Lỗi kết nối");
        renderCreatedTasksList();
      });
  }

  function submitCreateTask() {
    if (state.ctSubmitting) return;

    var payload = {
      "AC": dom.ctAcInput.value.trim().toUpperCase(),
      "Tài liệu": dom.ctDocInput.value.trim(),
      "Loại công việc": dom.ctWorkTypeInput.value.trim(),
      "Vị trí": dom.ctLocationInput.value.trim(),
      "Nội dụng WO": dom.ctWoInput.value.trim(),
      "Nội dung trả lời": dom.ctReplyInput.value.trim()
    };

    if (!payload["AC"] || !payload["Nội dụng WO"]) {
      showToast("Vui lòng nhập Mã tàu bay (AC) và Nội dụng WO");
      return;
    }

    var dupCheck = Engine.findDuplicateTasks(state.ctRows, payload);
    if (dupCheck.exact) {
      var okConfirm = window.confirm(
        "Cảnh báo trùng lặp: Đã có task giống hệt cho tàu " +
        payload["AC"] +
        " trong bảng 'creat task'.\nBạn vẫn muốn lưu thêm không?"
      );
      if (!okConfirm) return;
    }

    state.ctSubmitting = true;
    dom.ctSubmitBtn.disabled = true;
    dom.ctNoticeBanner.hidden = true;

    sendCreateTaskRequest(payload)
      .then(function (resData) {
        state.ctSubmitting = false;
        dom.ctSubmitBtn.disabled = false;

        if (!resData || resData.ok === false) {
          throw new Error((resData && resData.error) || "Không thể lưu task lên Google Sheet.");
        }

        if (resData.row) {
          state.ctRows.push(resData.row);
        }
        recordLocalCtHistory({
          workTypes: payload["Loại công việc"],
          locations: payload["Vị trí"],
          items: dom.ctWoItemInput.value,
          conditions: dom.ctWoCondInput.value,
          replyDetails: dom.ctReplyDetailInput.value,
          revs: dom.ctRevInput.value
        });
        try {
          sessionStorage.removeItem(CACHE_KEY_DATA);
        } catch (_e) { }

        populateCreatedTaskFilters();
        renderCreatedTasksList();
        dom.createTaskForm.reset();
        state.woManualEdited = false;
        state.replyManualEdited = false;
        state.replyDetailManualEdited = false;
        renderAllCtSuggestionChips();
        refreshPart2Helpers();
        showToast("Đã lưu Task mới vào bảng 'creat task'");
      })
      .catch(function (err) {
        state.ctSubmitting = false;
        dom.ctSubmitBtn.disabled = false;
        dom.ctNoticeBanner.hidden = false;
        dom.ctNoticeBanner.classList.add("is-error");
        dom.ctNoticeText.textContent = err && err.message ? err.message : "Lỗi khi lưu task.";
        showToast("Lưu thất bại — kiểm tra thông báo phía trên");
      });
  }

  function sendCreateTaskRequest(payload) {
    if (window.google && window.google.script && window.google.script.run) {
      return new Promise(function (resolve, reject) {
        window.google.script.run
          .withSuccessHandler(resolve)
          .withFailureHandler(reject)
          .createTaskForClient(payload);
      });
    }

    var endpoint = state.gasUrl || (Config.VERCEL_API_ENDPOINT || "/api/sheet");
    return fetch(endpoint, {
      method: "POST",
      redirect: "follow",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "createTask",
        gid: state.creatTaskGid,
        data: payload
      })
    }).then(function (res) {
      return res.json().then(function (data) {
        if (!res.ok && (!data || data.ok === false)) {
          throw new Error((data && data.error) || "Máy chủ trả về mã " + res.status);
        }
        return data;
      });
    });
  }

  function populateCreatedTaskFilters() {
    var visibleHeaders = state.ctHeaders.filter(function (h) {
      return !isHiddenColumn(h);
    });

    if (dom.ctColumnSelect) {
      var prev = state.ctColumn;
      dom.ctColumnSelect.innerHTML = "";
      var allOpt = document.createElement("option");
      allOpt.value = "all";
      allOpt.textContent = "Tất cả các cột (" + visibleHeaders.length + ")";
      dom.ctColumnSelect.appendChild(allOpt);

      visibleHeaders.forEach(function (h) {
        var opt = document.createElement("option");
        opt.value = h;
        opt.textContent = h;
        dom.ctColumnSelect.appendChild(opt);
      });

      if (prev === "all" || visibleHeaders.indexOf(prev) !== -1) {
        dom.ctColumnSelect.value = prev;
      } else {
        state.ctColumn = "all";
        dom.ctColumnSelect.value = "all";
      }
    }

    if (dom.ctAcChipsRow) {
      dom.ctAcChipsRow.innerHTML = "";
      var seen = {};
      var acList = [];
      state.ctRows.forEach(function (r) {
        var ac = String(r["AC"] || "").trim();
        if (ac && !seen[ac]) {
          seen[ac] = true;
          acList.push(ac);
        }
      });

      if (acList.length >= 2) {
        var lbl = document.createElement("span");
        lbl.className = "chips-label";
        lbl.textContent = "Lọc tàu bay đã tạo:";
        dom.ctAcChipsRow.appendChild(lbl);

        var allBtn = createChipBtn("Tất cả", state.ctAcFilter === "all", false);
        allBtn.addEventListener("click", function () {
          state.ctAcFilter = "all";
          populateCreatedTaskFilters();
          renderCreatedTasksList();
        });
        dom.ctAcChipsRow.appendChild(allBtn);

        acList.slice(0, 12).forEach(function (ac) {
          var btn = createChipBtn(ac, state.ctAcFilter === ac, false);
          btn.addEventListener("click", function () {
            state.ctAcFilter = state.ctAcFilter === ac ? "all" : ac;
            populateCreatedTaskFilters();
            renderCreatedTasksList();
          });
          dom.ctAcChipsRow.appendChild(btn);
        });
      }
    }
  }

  function renderCreatedTasksList() {
    var visibleHeaders = state.ctHeaders.filter(function (h) {
      return !isHiddenColumn(h);
    });
    // Hiển thị mới nhất lên đầu
    var ordered = state.ctRows.slice().reverse();
    if (state.ctAcFilter !== "all") {
      ordered = ordered.filter(function (r) {
        return String(r["AC"] || "").trim() === state.ctAcFilter;
      });
    }
    var filtered = Engine.filterRows(ordered, visibleHeaders, state.ctQuery, state.ctColumn);

    dom.ctListCount.textContent = filtered.length + " / " + state.ctRows.length + " task";
    dom.ctListContainer.innerHTML = "";

    if (filtered.length === 0) {
      var empty = document.createElement("div");
      empty.className = "state-box";
      empty.innerHTML =
        '<h3 class="state-title">Chưa có task nào phù hợp</h3>' +
        '<p class="state-desc">Điền form phía trên để tạo task mới vào bảng creat task.</p>';
      dom.ctListContainer.appendChild(empty);
      return;
    }

    var wrap = document.createElement("div");
    wrap.className = "table-wrap";

    var table = document.createElement("table");
    table.className = "data-table";

    var thead = document.createElement("thead");
    var hr = document.createElement("tr");
    visibleHeaders.forEach(function (h) {
      var th = document.createElement("th");
      th.scope = "col";
      th.textContent = h;
      var isContentCol = h === "Nội dụng WO" || h === "Nội dung WO" || h === "Nội dung trả lời";
      var showOnMobile = h === "AC" || isContentCol;
      if (h === "AC") th.className = "cell-compact";
      else if (isContentCol) th.className = "col-content";
      if (!showOnMobile) th.classList.add("hide-on-mobile");
      headRowAppend(hr, th);
    });
    thead.appendChild(hr);
    table.appendChild(thead);

    var tbody = document.createElement("tbody");
    filtered.forEach(function (row) {
      var tr = document.createElement("tr");
      tr.tabIndex = 0;
      tr.setAttribute("role", "button");
      tr.addEventListener("click", function () {
        openDetailModal(row, state.ctHeaders);
      });
      tr.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openDetailModal(row, state.ctHeaders);
        }
      });

      visibleHeaders.forEach(function (h) {
        var td = document.createElement("td");
        var text = row[h] || "—";
        var isContentCol = h === "Nội dụng WO" || h === "Nội dung WO" || h === "Nội dung trả lời";
        var showOnMobile = h === "AC" || isContentCol;
        if (isContentCol) {
          td.className = "col-content";
          td.title = text;
          var clamp = document.createElement("div");
          clamp.className = "cell-content-clamp";
          appendHighlightedText(clamp, text, state.ctQuery);
          td.appendChild(clamp);
        } else {
          if (h === "AC") td.className = "cell-compact cell-primary";
          else if (h === "Tài liệu") td.className = "col-task cell-mono";
          appendHighlightedText(td, text, state.ctQuery);
        }
        if (!showOnMobile) td.classList.add("hide-on-mobile");
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });

    table.appendChild(tbody);
    wrap.appendChild(table);
    dom.ctListContainer.appendChild(wrap);
  }

  function headRowAppend(tr, th) {
    tr.appendChild(th);
  }

  init();
})();
