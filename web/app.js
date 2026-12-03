(function () {
  "use strict";

  var Engine = window.SheetSearchEngine;
  var Config = window.SHEET_SEARCH_CONFIG || {};
  var SampleData = window.SHEET_SEARCH_SAMPLE_DATA;

  var STORAGE_KEY_URL = "sheetsearch_gas_url_v1";
  var STORAGE_KEY_VIEW = "sheetsearch_view_mode_v1";
  var CACHE_KEY_DATA = "sheetsearch_cached_dataset_v1";

  var state = {
    gasUrl: "",
    mode: "demo", // "demo" | "live"
    sheetTitle: "",
    tabName: "",
    headers: [],
    rows: [],
    filteredRows: [],
    updatedAt: "",
    query: "",
    column: "all",
    page: 1,
    pageSize: Config.PAGE_SIZE || 24,
    viewMode: "auto", // "auto" | "table" | "cards"
    userChoseView: false,
    loading: false,
    error: ""
  };

  var dom = {
    appTitle: document.getElementById("appTitle"),
    appSubtitle: document.getElementById("appSubtitle"),
    connectionBtn: document.getElementById("connectionBtn"),
    connectionLabel: document.getElementById("connectionLabel"),
    refreshBtn: document.getElementById("refreshBtn"),
    searchInput: document.getElementById("searchInput"),
    clearSearchBtn: document.getElementById("clearSearchBtn"),
    columnSelect: document.getElementById("columnSelect"),
    quickChipsRow: document.getElementById("quickChipsRow"),
    noticeBanner: document.getElementById("noticeBanner"),
    noticeText: document.getElementById("noticeText"),
    noticeActionBtn: document.getElementById("noticeActionBtn"),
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
    useDemoBtn: document.getElementById("useDemoBtn"),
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
    dom.searchInput.addEventListener("input", function () {
      var val = dom.searchInput.value;
      dom.clearSearchBtn.hidden = val.length === 0;
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(function () {
        state.query = val;
        state.page = 1;
        applyFilterAndRender();
      }, 180);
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

    dom.useDemoBtn.addEventListener("click", function () {
      dom.gasUrlInput.value = "";
      saveGasUrl("");
      closeSettingsModal();
      loadData(false);
      showToast("Đã chuyển sang chế độ Dữ liệu mẫu");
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

    // Nếu chạy trực tiếp trong Google Apps Script HtmlService (Index.html)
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
          if (forceRefresh) {
            showToast("Đã cập nhật dữ liệu mới nhất từ Google Sheet");
          }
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
      // Nếu chạy qua HTTP/HTTPS (ví dụ Vercel), thử gọi Serverless proxy /api/sheet dùng biến môi trường APPS_SCRIPT_URL
      var apiBase = Config.VERCEL_API_ENDPOINT || "/api/sheet";
      if (window.location.protocol === "http:" || window.location.protocol === "https:") {
        tryVercelApi(apiBase, forceRefresh);
        return;
      }
      applyDataset(SampleData, "demo");
      return;
    }

    // Kiểm tra sessionStorage cache ngắn hạn cho trải nghiệm tức thì
    if (!forceRefresh) {
      try {
        var cachedRaw = sessionStorage.getItem(CACHE_KEY_DATA);
        if (cachedRaw) {
          var cachedObj = JSON.parse(cachedRaw);
          var ttlMs = (Config.CLIENT_CACHE_TTL_SECONDS || 45) * 1000;
          if (
            cachedObj &&
            cachedObj.url === state.gasUrl &&
            Date.now() - cachedObj.savedAt < ttlMs &&
            cachedObj.data
          ) {
            applyDataset(cachedObj.data, "live");
            return;
          }
        }
      } catch (_e) {}
    }

    setLoading(true);
    var separator = state.gasUrl.indexOf("?") === -1 ? "?" : "&";
    var endpoint =
      state.gasUrl +
      separator +
      "action=all" +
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
            JSON.stringify({ url: state.gasUrl, savedAt: Date.now(), data: data })
          );
        } catch (_e) {}
        applyDataset(data, "live");
        if (forceRefresh) {
          showToast("Đã cập nhật dữ liệu mới nhất từ Google Sheet");
        }
      })
      .catch(function (err) {
        state.error = err && err.message ? err.message : "Lỗi kết nối Google Apps Script.";
        setLoading(false);
        if (state.rows.length === 0) {
          applyDataset(SampleData, "demo");
        }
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
          if (
            cachedObj &&
            cachedObj.url === apiBase &&
            Date.now() - cachedObj.savedAt < ttlMs &&
            cachedObj.data
          ) {
            applyDataset(cachedObj.data, "live");
            return;
          }
        }
      } catch (_e) {}
    }

    setLoading(true);
    var endpoint =
      apiBase +
      "?action=all" +
      (forceRefresh ? "&refresh=1" : "") +
      "&_t=" +
      Date.now();

    fetch(endpoint, { method: "GET" })
      .then(function (res) {
        if (res.status === 404) {
          // Đang chạy static local server không có Vercel Functions -> dùng dữ liệu mẫu êm đẹp
          return { __fallbackDemo: true };
        }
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
          // Chưa đặt biến môi trường APPS_SCRIPT_URL trên Vercel -> dùng dữ liệu mẫu kèm nhắc nhở nhẹ
          applyDataset(SampleData, "demo");
          return;
        }
        if (!data || data.ok === false) {
          throw new Error((data && data.error) || "Không thể đọc dữ liệu từ /api/sheet.");
        }
        try {
          sessionStorage.setItem(
            CACHE_KEY_DATA,
            JSON.stringify({ url: apiBase, savedAt: Date.now(), data: data })
          );
        } catch (_e) {}
        applyDataset(data, "live");
        if (forceRefresh) {
          showToast("Đã cập nhật dữ liệu mới nhất từ Google Sheet");
        }
      })
      .catch(function (err) {
        state.error = err && err.message ? err.message : "Lỗi kết nối /api/sheet.";
        setLoading(false);
        if (state.rows.length === 0) {
          applyDataset(SampleData, "demo");
        }
        renderNotice();
      });
  }

  function fetchDataset(url) {
    return fetch(url, { method: "GET", redirect: "follow" })
      .then(function (res) {
        if (!res.ok) {
          throw new Error("Máy chủ Google phản hồi mã " + res.status);
        }
        return res.json();
      })
      .catch(function () {
        // Fallback JSONP nếu trình duyệt bị chặn CORS khi redirect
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
        reject(new Error("Không thể tải dữ liệu từ URL Apps Script. Hãy kiểm tra quyền truy cập Web App ('Anyone')."));
      };

      script.src = url + (url.indexOf("?") === -1 ? "?" : "&") + "callback=" + cbName;
      document.head.appendChild(script);
    });
  }

  function applyDataset(dataset, mode) {
    setLoading(false);
    state.mode = mode;
    state.sheetTitle = dataset.sheetTitle || "Google Sheet";
    state.tabName = dataset.tabName || "";
    state.headers = Array.isArray(dataset.headers) ? dataset.headers : [];
    state.rows = Array.isArray(dataset.rows) ? dataset.rows : [];
    state.updatedAt = dataset.updatedAt || "";

    dom.connectionBtn.classList.toggle("is-live", mode === "live");
    dom.connectionLabel.textContent =
      mode === "live"
        ? "Đã kết nối: " + state.sheetTitle
        : "Dữ liệu mẫu";

    populateColumnOptions();
    buildQuickChips();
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

  /**
   * Tự động tạo tối đa 6 chip gợi ý lọc nhanh từ cột có giá trị lặp lại nhiều (vd: Phân loại / Trạng thái).
   */
  function buildQuickChips() {
    dom.quickChipsRow.innerHTML = "";
    if (state.rows.length === 0 || state.headers.length === 0) return;

    var bestCol = null;
    var bestUnique = [];

    for (var c = 0; c < state.headers.length; c++) {
      var colName = state.headers[c];
      var counts = {};
      var order = [];
      for (var r = 0; r < state.rows.length; r++) {
        var val = String(state.rows[r][colName] || "").trim();
        if (!val || val.length > 32) continue;
        if (!counts[val]) {
          counts[val] = 0;
          order.push(val);
        }
        counts[val] += 1;
      }
      if (order.length >= 2 && order.length <= 8) {
        bestCol = colName;
        bestUnique = order.slice(0, 6);
        break;
      }
    }

    if (!bestCol || bestUnique.length === 0) return;

    var label = document.createElement("span");
    label.className = "chips-label";
    label.textContent = bestCol + ":";
    dom.quickChipsRow.appendChild(label);

    var allChip = createChipButton("Tất cả", "", state.query === "");
    allChip.addEventListener("click", function () {
      clearSearch();
    });
    dom.quickChipsRow.appendChild(allChip);

    bestUnique.forEach(function (val) {
      var isActive = Engine.normalizeVietnamese(state.query) === Engine.normalizeVietnamese(val);
      var chip = createChipButton(val, val, isActive);
      chip.addEventListener("click", function () {
        if (Engine.normalizeVietnamese(state.query) === Engine.normalizeVietnamese(val)) {
          clearSearch();
        } else {
          dom.searchInput.value = val;
          dom.clearSearchBtn.hidden = false;
          state.query = val;
          state.column = "all";
          dom.columnSelect.value = "all";
          state.page = 1;
          applyFilterAndRender();
        }
      });
      dom.quickChipsRow.appendChild(chip);
    });
  }

  function createChipButton(label, _val, isActive) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "chip" + (isActive ? " is-active" : "");
    btn.textContent = label;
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
    state.filteredRows = Engine.filterRows(
      state.rows,
      state.headers,
      state.query,
      state.column
    );
    buildQuickChips();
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
      dom.noticeText.textContent =
        "Đang hiển thị dữ liệu mẫu để bạn xem trước giao diện. Bấm Kết nối để gắn Google Sheet thật của bạn.";
      dom.noticeActionBtn.textContent = "Gắn Google Sheet";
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

    dom.resultsCount.textContent =
      paged.total + " / " + state.rows.length + " kết quả";

    if (state.updatedAt) {
      try {
        var dt = new Date(state.updatedAt);
        dom.datasetUpdatedAt.textContent =
          "• Cập nhật " +
          dt.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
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
    var wrap = document.createElement("div");
    wrap.className = "table-wrap";

    var table = document.createElement("table");
    table.className = "data-table";

    var thead = document.createElement("thead");
    var headRow = document.createElement("tr");
    state.headers.forEach(function (h) {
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
      tr.setAttribute("aria-label", "Xem chi tiết dòng " + (row._row || ""));
      tr.addEventListener("click", function () {
        openDetailModal(row);
      });
      tr.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openDetailModal(row);
        }
      });

      state.headers.forEach(function (h, idx) {
        var td = document.createElement("td");
        if (idx === 0 || idx === 1) td.className = "cell-primary";
        appendHighlightedText(td, row[h] || "—", state.query);
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });

    table.appendChild(tbody);
    wrap.appendChild(wrapTableAccessibility(table));
    dom.resultsContainer.appendChild(wrap);
  }

  function wrapTableAccessibility(table) {
    return table;
  }

  function renderCardsView(items) {
    var grid = document.createElement("div");
    grid.className = "cards-grid" + (window.innerWidth >= 1024 ? " is-desktop-grid" : "");

    var primaryCol = state.headers[1] || state.headers[0];
    var badgeCol = state.headers[0] !== primaryCol ? state.headers[0] : null;
    var detailCols = state.headers.filter(function (h) {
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
      appendHighlightedText(title, row[primaryCol] || "Không tiêu đề", state.query);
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
        detailCols.slice(0, 4).forEach(function (col) {
          var field = document.createElement("div");
          field.className = "card-field";

          var dt = document.createElement("dt");
          dt.textContent = col;
          var dd = document.createElement("dd");
          appendHighlightedText(dd, row[col] || "—", state.query);

          field.appendChild(dt);
          field.appendChild(dd);
          dl.appendChild(field);
        });
        card.appendChild(dl);
      }

      var footer = document.createElement("div");
      footer.className = "card-footer";
      footer.innerHTML =
        '<span>Dòng #' + (row._row || "-") + '</span>' +
        '<span>Xem chi tiết &rarr;</span>';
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
      : "Chưa có dữ liệu hiển thị";

    var desc = document.createElement("p");
    desc.className = "state-desc";
    desc.textContent = state.query
      ? "Thử gõ từ khóa ngắn gọn hơn, bỏ dấu hoặc chọn tìm ở Tất cả các cột."
      : "Google Sheet hiện chưa có dòng dữ liệu nào.";

    box.appendChild(title);
    box.appendChild(desc);

    if (state.query || state.column !== "all") {
      var resetBtn = document.createElement("button");
      resetBtn.type = "button";
      resetBtn.className = "btn btn-primary";
      resetBtn.textContent = "Xóa bộ lọc tìm kiếm";
      resetBtn.addEventListener("click", function () {
        state.column = "all";
        dom.columnSelect.value = "all";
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
    var titleCol = state.headers[1] || state.headers[0];
    dom.detailModalTitle.textContent =
      (titleCol && row[titleCol]) || "Chi tiết bản ghi #" + (row._row || "");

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
