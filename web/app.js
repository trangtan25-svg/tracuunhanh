(function () {
  "use strict";

  var Engine = window.SheetSearchEngine;
  var QrCode = window.QrCodeGen || null;
  var OfflineStore = window.SheetOfflineStore || null;
  var Config = window.SHEET_SEARCH_CONFIG || {};
  var SampleData = window.SHEET_SEARCH_SAMPLE_DATA;
  var PnSampleData = window.SHEET_PN_SAMPLE_DATA;
  var ConfSampleData = window.SHEET_CONF_SAMPLE_DATA;
  var ChemSampleData = window.SHEET_CHEM_SAMPLE_DATA;

  var STORAGE_KEY_URL = "sheetsearch_gas_url_v1";
  var CACHE_KEY_DATA = "sheetsearch_cached_dataset_v3";
  var CACHE_KEY_PN = "sheetsearch_pn_cache_v2";

  var state = {
    activePart: "part1",
    gasUrl: "",
    defaultGid: Config.DEFAULT_GID || "146305735",
    confGid: Config.DATA_CONF_GID || "2097957767",
    creatTaskGid: Config.CREAT_TASK_GID || "1750926827",
    pnTabTarget: Config.DATA_PN_TAB || "search pn",
    pnGid: Config.DATA_PN_GID || "",
    chemTabTarget: Config.DATA_CHEM_TAB || "hoa chat",
    chemGid: Config.DATA_CHEM_GID || "",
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
    bgPreloadRunning: false,
    isOnline: typeof navigator === "undefined" ? true : navigator.onLine !== false,
    offlineFallbackAt: 0,
    outboxItems: [],
    outboxSyncing: false,
    confStaleAt: 0,
    pnStaleAt: 0,
    ctStaleAt: 0,
    chemStaleAt: 0,
    activeDetailContext: null,
    recordModalState: null,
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
    replyDetailManualEdited: false,
    docSuggestCollapsed: false,
    selectedDocCode: "",
    // Phần 3: Tra cứu PN (DATA PN)
    pnTabName: "",
    pnHeaders: [],
    pnRows: [],
    pnFilteredRows: [],
    pnUpdatedAt: "",
    pnQuery: "",
    pnColumn: "all",
    pnFilterCol: "",
    pnFilterValue: "all",
    pnCategoryCol: "",
    pnCategoryValue: "all",
    pnPage: 1,
    pnLoading: false,
    pnLoaded: false,
    pnError: "",
    // Phần 4: Tra cứu DATA CONF (dùng chung dữ liệu đã tải sẵn ở confRows)
    confHeaders: [],
    confFilteredRows: [],
    confUpdatedAt: "",
    confQuery: "",
    confColumn: "all",
    confAcFilter: "",
    confAcDropdownOpen: false,
    confAcHighlightIndex: -1,
    confPage: 1,
    confError: "",
    // Phần 5: Tra cứu Hóa chất (hoa chat)
    chemTabName: "",
    chemHeaders: [],
    chemRows: [],
    chemFilteredRows: [],
    chemUpdatedAt: "",
    chemQuery: "",
    chemColumn: "all",
    chemFilterCol: "",
    chemFilterValue: "all",
    chemPage: 1,
    chemLoading: false,
    chemLoaded: false,
    chemError: ""
  };

  var dom = {
    appTitle: document.getElementById("appTitle"),
    appSubtitle: document.getElementById("appSubtitle"),
    activePartLabel: document.getElementById("activePartLabel"),
    appSidebar: document.getElementById("appSidebar"),
    sidebarBackdrop: document.getElementById("sidebarBackdrop"),
    sidebarToggleBtn: document.getElementById("sidebarToggleBtn"),
    sidebarCloseBtn: document.getElementById("sidebarCloseBtn"),
    tabPart1: document.getElementById("tabPart1"),
    tabPart2: document.getElementById("tabPart2"),
    tabPart3: document.getElementById("tabPart3"),
    tabPart4: document.getElementById("tabPart4"),
    tabPart5: document.getElementById("tabPart5"),
    panelPart1: document.getElementById("panelPart1"),
    panelPart2: document.getElementById("panelPart2"),
    panelPart3: document.getElementById("panelPart3"),
    panelPart4: document.getElementById("panelPart4"),
    panelPart5: document.getElementById("panelPart5"),
    part1AddBtn: document.getElementById("part1AddBtn"),
    pnAddBtn: document.getElementById("pnAddBtn"),
    confAddBtn: document.getElementById("confAddBtn"),
    chemSearchInput: document.getElementById("chemSearchInput"),
    chemClearSearchBtn: document.getElementById("chemClearSearchBtn"),
    chemColumnSelect: document.getElementById("chemColumnSelect"),
    chemFilterWrap: document.getElementById("chemFilterWrap"),
    chemFilterLabel: document.getElementById("chemFilterLabel"),
    chemFilterSelect: document.getElementById("chemFilterSelect"),
    chemResetFiltersWrap: document.getElementById("chemResetFiltersWrap"),
    chemResetFiltersBtn: document.getElementById("chemResetFiltersBtn"),
    chemNoticeBanner: document.getElementById("chemNoticeBanner"),
    chemNoticeText: document.getElementById("chemNoticeText"),
    chemNoticeActionBtn: document.getElementById("chemNoticeActionBtn"),
    chemResultsCount: document.getElementById("chemResultsCount"),
    chemUpdatedAt: document.getElementById("chemUpdatedAt"),
    chemAddBtn: document.getElementById("chemAddBtn"),
    chemRefreshBtn: document.getElementById("chemRefreshBtn"),
    chemResultsContainer: document.getElementById("chemResultsContainer"),
    chemPaginationNav: document.getElementById("chemPaginationNav"),
    chemPrevPageBtn: document.getElementById("chemPrevPageBtn"),
    chemNextPageBtn: document.getElementById("chemNextPageBtn"),
    chemPageInfo: document.getElementById("chemPageInfo"),
    confSearchInput: document.getElementById("confSearchInput"),
    confClearSearchBtn: document.getElementById("confClearSearchBtn"),
    confColumnSelect: document.getElementById("confColumnSelect"),
    confAcInput: document.getElementById("confAcInput"),
    confClearAcBtn: document.getElementById("confClearAcBtn"),
    confAcDropdown: document.getElementById("confAcDropdown"),
    confResetFiltersWrap: document.getElementById("confResetFiltersWrap"),
    confResetFiltersBtn: document.getElementById("confResetFiltersBtn"),
    confNoticeBanner: document.getElementById("confNoticeBanner"),
    confNoticeText: document.getElementById("confNoticeText"),
    confNoticeActionBtn: document.getElementById("confNoticeActionBtn"),
    confResultsCount: document.getElementById("confResultsCount"),
    confUpdatedAt: document.getElementById("confUpdatedAt"),
    confRefreshBtn: document.getElementById("confRefreshBtn"),
    confResultsContainer: document.getElementById("confResultsContainer"),
    confPaginationNav: document.getElementById("confPaginationNav"),
    confPrevPageBtn: document.getElementById("confPrevPageBtn"),
    confNextPageBtn: document.getElementById("confNextPageBtn"),
    confPageInfo: document.getElementById("confPageInfo"),
    pnSearchInput: document.getElementById("pnSearchInput"),
    pnClearSearchBtn: document.getElementById("pnClearSearchBtn"),
    pnColumnSelect: document.getElementById("pnColumnSelect"),
    pnFleetFilterWrap: document.getElementById("pnFleetFilterWrap"),
    pnFleetLabel: document.getElementById("pnFleetLabel"),
    pnFleetSelect: document.getElementById("pnFleetSelect"),
    pnCategoryFilterWrap: document.getElementById("pnCategoryFilterWrap"),
    pnCategoryLabel: document.getElementById("pnCategoryLabel"),
    pnCategorySelect: document.getElementById("pnCategorySelect"),
    pnResetFiltersWrap: document.getElementById("pnResetFiltersWrap"),
    pnResetFiltersBtn: document.getElementById("pnResetFiltersBtn"),
    pnNoticeBanner: document.getElementById("pnNoticeBanner"),
    pnNoticeText: document.getElementById("pnNoticeText"),
    pnNoticeActionBtn: document.getElementById("pnNoticeActionBtn"),
    pnResultsCount: document.getElementById("pnResultsCount"),
    pnUpdatedAt: document.getElementById("pnUpdatedAt"),
    pnRefreshBtn: document.getElementById("pnRefreshBtn"),
    pnResultsContainer: document.getElementById("pnResultsContainer"),
    pnPaginationNav: document.getElementById("pnPaginationNav"),
    pnPrevPageBtn: document.getElementById("pnPrevPageBtn"),
    pnNextPageBtn: document.getElementById("pnNextPageBtn"),
    pnPageInfo: document.getElementById("pnPageInfo"),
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
    ctSuggestToggleBtn: document.getElementById("ctSuggestToggleBtn"),
    ctSuggestList: document.getElementById("ctSuggestList"),
    ctReplyDetailInput: document.getElementById("ctReplyDetailInput"),
    ctReplyDetailChips: document.getElementById("ctReplyDetailChips"),
    ctRevInput: document.getElementById("ctRevInput"),
    ctRevChips: document.getElementById("ctRevChips"),
    ctReplyInput: document.getElementById("ctReplyInput"),
    ctDupWarning: document.getElementById("ctDupWarning"),
    ctAutoReplyBtn: document.getElementById("ctAutoReplyBtn"),
    ctCopyReplyBtn: document.getElementById("ctCopyReplyBtn"),
    ctQrReplyBtn: document.getElementById("ctQrReplyBtn"),
    ctScanReplyBtn: document.getElementById("ctScanReplyBtn"),
    ctResetBtn: document.getElementById("ctResetBtn"),
    ctShareAirDropBtn: document.getElementById("ctShareAirDropBtn"),
    ctShareQrBtn: document.getElementById("ctShareQrBtn"),
    ctScanTextBtn: document.getElementById("ctScanTextBtn"),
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
    detailModalActions: document.getElementById("detailModalActions"),
    detailEditBtn: document.getElementById("detailEditBtn"),
    detailDeleteBtn: document.getElementById("detailDeleteBtn"),
    closeDetailBtn: document.getElementById("closeDetailBtn"),
    recordModal: document.getElementById("recordModal"),
    recordModalTitle: document.getElementById("recordModalTitle"),
    closeRecordModalBtn: document.getElementById("closeRecordModalBtn"),
    recordModalForm: document.getElementById("recordModalForm"),
    recordModalBanner: document.getElementById("recordModalBanner"),
    recordModalBannerText: document.getElementById("recordModalBannerText"),
    recordModalFields: document.getElementById("recordModalFields"),
    acConfDatalist: document.getElementById("acConfDatalist"),
    recordCancelBtn: document.getElementById("recordCancelBtn"),
    recordSaveBtn: document.getElementById("recordSaveBtn"),
    settingsModal: document.getElementById("settingsModal"),
    settingsForm: document.getElementById("settingsForm"),
    gasUrlInput: document.getElementById("gasUrlInput"),
    useVercelBtn: document.getElementById("useVercelBtn"),
    saveGasBtn: document.getElementById("saveGasBtn"),
    closeSettingsBtn: document.getElementById("closeSettingsBtn"),
    shareQrModal: document.getElementById("shareQrModal"),
    shareQrModalTitle: document.getElementById("shareQrModalTitle"),
    closeShareQrBtn: document.getElementById("closeShareQrBtn"),
    shareQrBox: document.getElementById("shareQrBox"),
    shareQrHint: document.getElementById("shareQrHint"),
    scanTextModal: document.getElementById("scanTextModal"),
    scanTextModalTitle: document.getElementById("scanTextModalTitle"),
    scanTextModePills: document.getElementById("scanTextModePills"),
    scanFontDownBtn: document.getElementById("scanFontDownBtn"),
    scanFontUpBtn: document.getElementById("scanFontUpBtn"),
    closeScanTextBtn: document.getElementById("closeScanTextBtn"),
    scanTextPaper: document.getElementById("scanTextPaper"),
    aiChatFab: document.getElementById("aiChatFab"),
    aiChatPanel: document.getElementById("aiChatPanel"),
    aiChatCloseBtn: document.getElementById("aiChatCloseBtn"),
    aiChatClearBtn: document.getElementById("aiChatClearBtn"),
    aiChatMessages: document.getElementById("aiChatMessages"),
    aiChatWelcome: document.getElementById("aiChatWelcome"),
    aiChatForm: document.getElementById("aiChatForm"),
    aiChatInput: document.getElementById("aiChatInput"),
    aiChatSendBtn: document.getElementById("aiChatSendBtn"),
    networkStatusPill: document.getElementById("networkStatusPill"),
    networkStatusLabel: document.getElementById("networkStatusLabel"),
    ctOutboxCard: document.getElementById("ctOutboxCard"),
    ctOutboxCount: document.getElementById("ctOutboxCount"),
    ctSyncOutboxBtn: document.getElementById("ctSyncOutboxBtn"),
    ctOutboxList: document.getElementById("ctOutboxList"),
    toast: document.getElementById("toast")
  };

  var debounceTimer = null;
  var part2DraftTimer = null;
  var toastTimer = null;
  var lastFocusedEl = null;

  function formatCacheTime(ts) {
    if (OfflineStore && OfflineStore.formatSavedTime) {
      return OfflineStore.formatSavedTime(ts);
    }
    try {
      return ts ? new Date(Number(ts)).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }) : "";
    } catch (_e) {
      return "";
    }
  }

  function isTransientNetworkError(err) {
    if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
    if (!err) return false;
    return Boolean(
      err.isTimeout ||
      err.status === 502 ||
      err.status === 503 ||
      err.status === 504 ||
      /Failed to fetch|NetworkError|Load failed|Hết thời gian|Không thể kết nối|Không thể gửi/i.test(err.message || "")
    );
  }

  function updateNetworkStatusPill() {
    if (!dom.networkStatusPill || !dom.networkStatusLabel) return;
    var online = typeof navigator === "undefined" ? true : navigator.onLine !== false;
    state.isOnline = online;
    var pendingCount = Array.isArray(state.outboxItems) ? state.outboxItems.length : 0;
    var staleTs = state.offlineFallbackAt || state.confStaleAt || state.pnStaleAt || state.ctStaleAt || state.chemStaleAt || 0;

    dom.networkStatusPill.classList.remove("is-online", "is-stale", "is-offline");
    if (!online) {
      dom.networkStatusPill.classList.add("is-offline");
      var offText = "Offline";
      if (pendingCount > 0) offText += " • " + pendingCount + " chờ";
      else if (staleTs) offText += " • Bản " + formatCacheTime(staleTs);
      dom.networkStatusLabel.textContent = offText;
      return;
    }

    if (pendingCount > 0) {
      dom.networkStatusPill.classList.add("is-stale");
      dom.networkStatusLabel.textContent = "Chờ đồng bộ (" + pendingCount + ")";
      return;
    }

    if (staleTs) {
      dom.networkStatusPill.classList.add("is-stale");
      dom.networkStatusLabel.textContent = "Bản lưu " + formatCacheTime(staleTs);
      return;
    }

    dom.networkStatusPill.classList.add("is-online");
    dom.networkStatusLabel.textContent = "Online";
  }

  function registerServiceWorker() {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    if (window.google && window.google.script) return;
    var proto = window.location && window.location.protocol;
    var host = (window.location && window.location.hostname) || "";
    var isSecureOrLocal = proto === "https:" || host === "localhost" || host === "127.0.0.1";
    if (!isSecureOrLocal) return;
    if (/script\.google\.com|googleusercontent\.com/i.test(host)) return;
    navigator.serviceWorker.register("./sw.js").catch(function () { });
  }

  function persistOfflineTabCache(tabKey, payloadMeta) {
    if (!OfflineStore || !OfflineStore.saveTabCache) return;
    OfflineStore.saveTabCache(tabKey, payloadMeta).catch(function () { });
  }

  function loadOfflineTabRecord(tabKey) {
    if (!OfflineStore || !OfflineStore.loadTabCache) return Promise.resolve(null);
    return OfflineStore.loadTabCache(tabKey).catch(function () { return null; });
  }

  function scheduleSavePart2Draft() {
    if (!OfflineStore || !OfflineStore.savePart2Draft) return;
    clearTimeout(part2DraftTimer);
    part2DraftTimer = setTimeout(function () {
      var draft = {
        ac: dom.ctAcInput ? dom.ctAcInput.value : "",
        workType: dom.ctWorkTypeInput ? dom.ctWorkTypeInput.value : "",
        location: dom.ctLocationInput ? dom.ctLocationInput.value : "",
        woItem: dom.ctWoItemInput ? dom.ctWoItemInput.value : "",
        woCond: dom.ctWoCondInput ? dom.ctWoCondInput.value : "",
        wo: dom.ctWoInput ? dom.ctWoInput.value : "",
        doc: dom.ctDocInput ? dom.ctDocInput.value : "",
        replyDetail: dom.ctReplyDetailInput ? dom.ctReplyDetailInput.value : "",
        rev: dom.ctRevInput ? dom.ctRevInput.value : "",
        reply: dom.ctReplyInput ? dom.ctReplyInput.value : "",
        woManualEdited: state.woManualEdited,
        replyManualEdited: state.replyManualEdited,
        replyDetailManualEdited: state.replyDetailManualEdited
      };
      var hasContent = Boolean(
        draft.ac || draft.workType || draft.location || draft.woItem ||
        draft.woCond || draft.wo || draft.doc || draft.replyDetail || draft.rev || draft.reply
      );
      if (hasContent) {
        OfflineStore.savePart2Draft(draft).catch(function () { });
      } else {
        OfflineStore.clearPart2Draft().catch(function () { });
      }
    }, 250);
  }

  function clearPart2DraftStorage() {
    clearTimeout(part2DraftTimer);
    if (OfflineStore && OfflineStore.clearPart2Draft) {
      OfflineStore.clearPart2Draft().catch(function () { });
    }
  }

  function restorePart2DraftIfEmpty() {
    if (!OfflineStore || !OfflineStore.loadPart2Draft) return Promise.resolve();
    return OfflineStore.loadPart2Draft().then(function (draft) {
      if (!draft || !dom.ctAcInput) return;
      var formAlreadyHasInput = Boolean(
        dom.ctAcInput.value.trim() || dom.ctWoInput.value.trim() || dom.ctReplyInput.value.trim()
      );
      if (formAlreadyHasInput) return;
      if (draft.ac) dom.ctAcInput.value = draft.ac;
      if (draft.workType) dom.ctWorkTypeInput.value = draft.workType;
      if (draft.location) dom.ctLocationInput.value = draft.location;
      if (draft.woItem) dom.ctWoItemInput.value = draft.woItem;
      if (draft.woCond) dom.ctWoCondInput.value = draft.woCond;
      if (draft.wo) dom.ctWoInput.value = draft.wo;
      if (draft.doc) dom.ctDocInput.value = draft.doc;
      if (draft.replyDetail) dom.ctReplyDetailInput.value = draft.replyDetail;
      if (draft.rev) dom.ctRevInput.value = draft.rev;
      if (draft.reply) dom.ctReplyInput.value = draft.reply;
      state.woManualEdited = Boolean(draft.woManualEdited);
      state.replyManualEdited = Boolean(draft.replyManualEdited);
      state.replyDetailManualEdited = Boolean(draft.replyDetailManualEdited);
      updateWorkTypeChipState();
      updateLocationChipState();
      updateWoBuilderChipStates();
      updateReplyDetailChipState();
      updateRevChipState();
      refreshPart2Helpers();
    }).catch(function () { });
  }

  function renderOutboxCard() {
    if (!dom.ctOutboxCard || !dom.ctOutboxList || !dom.ctOutboxCount) return;
    var items = Array.isArray(state.outboxItems) ? state.outboxItems : [];
    dom.ctOutboxCount.textContent = String(items.length);
    if (dom.ctSyncOutboxBtn) {
      dom.ctSyncOutboxBtn.disabled = state.outboxSyncing || items.length === 0;
      dom.ctSyncOutboxBtn.textContent = state.outboxSyncing ? "Đang đồng bộ..." : "Đồng bộ ngay lên Sheet";
    }
    if (items.length === 0) {
      dom.ctOutboxCard.hidden = true;
      dom.ctOutboxList.innerHTML = "";
      updateNetworkStatusPill();
      return;
    }

    dom.ctOutboxCard.hidden = false;
    dom.ctOutboxList.innerHTML = "";
    items.forEach(function (item) {
      var p = item && item.payload ? item.payload : {};
      var row = document.createElement("div");
      row.className = "ct-outbox-item";

      var meta = document.createElement("div");
      meta.className = "ct-outbox-meta";
      var head = document.createElement("div");
      head.innerHTML = "";
      var strong = document.createElement("strong");
      strong.textContent = (p["AC"] || "N/A") + (p["Vị trí"] ? " • " + p["Vị trí"] : "");
      head.appendChild(strong);
      head.appendChild(document.createTextNode(" (" + formatCacheTime(item.createdAt) + ")"));

      var woLine = document.createElement("div");
      woLine.className = "ct-outbox-wo";
      woLine.textContent = p["Nội dụng WO"] || "";

      meta.appendChild(head);
      meta.appendChild(woLine);

      var rmBtn = document.createElement("button");
      rmBtn.type = "button";
      rmBtn.className = "copy-mini-btn";
      rmBtn.textContent = "Xóa";
      rmBtn.addEventListener("click", function () {
        if (!OfflineStore || !OfflineStore.removeOutboxItem) return;
        OfflineStore.removeOutboxItem(item.localId).then(function (next) {
          state.outboxItems = next;
          renderOutboxCard();
        });
      });

      row.appendChild(meta);
      row.appendChild(rmBtn);
      dom.ctOutboxList.appendChild(row);
    });
    updateNetworkStatusPill();
  }

  function syncOutboxItems(isAuto) {
    if (state.outboxSyncing || !OfflineStore || !OfflineStore.loadOutbox) return Promise.resolve();
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      if (!isAuto) showToast("Thiết bị đang Offline — chưa thể đồng bộ lên Sheet");
      return Promise.resolve();
    }

    return OfflineStore.loadOutbox().then(function (items) {
      state.outboxItems = items;
      if (items.length === 0) {
        renderOutboxCard();
        return;
      }

      state.outboxSyncing = true;
      renderOutboxCard();
      var syncedCount = 0;

      function sendNext(index) {
        if (index >= items.length) {
          state.outboxSyncing = false;
          renderOutboxCard();
          if (syncedCount > 0) {
            try { sessionStorage.removeItem(CACHE_KEY_DATA); } catch (_e) { }
            populateCreatedTaskFilters();
            renderCreatedTasksList();
            showToast("Đã đồng bộ " + syncedCount + " task chờ lên Google Sheet");
          }
          return;
        }

        var current = items[index];
        return sendCreateTaskRequest(current.payload)
          .then(function (resData) {
            if (!resData || resData.ok === false) {
              throw new Error((resData && resData.error) || "Lỗi khi đồng bộ task.");
            }
            if (resData.row) {
              state.ctRows.push(resData.row);
            }
            syncedCount += 1;
            return OfflineStore.removeOutboxItem(current.localId).then(function (nextList) {
              state.outboxItems = nextList;
              persistOfflineTabCache("ct", {
                gid: state.creatTaskGid,
                data: { ok: true, headers: state.ctHeaders, rows: state.ctRows }
              });
              return sendNext(index + 1);
            });
          })
          .catch(function (err) {
            state.outboxSyncing = false;
            renderOutboxCard();
            if (!isAuto) {
              showToast("Đồng bộ tạm dừng: " + (err && err.message ? err.message : "Mạng yếu"));
            }
          });
      }

      return sendNext(0);
    });
  }

  function initOfflineSupport() {
    registerServiceWorker();
    updateNetworkStatusPill();

    if (OfflineStore && OfflineStore.loadOutbox) {
      OfflineStore.loadOutbox().then(function (items) {
        state.outboxItems = items;
        renderOutboxCard();
        if ((typeof navigator === "undefined" || navigator.onLine !== false) && items.length > 0) {
          syncOutboxItems(true);
        }
      });
    }

    if (dom.ctSyncOutboxBtn) {
      dom.ctSyncOutboxBtn.addEventListener("click", function () {
        syncOutboxItems(false);
      });
    }

    var formDraftInputs = [
      dom.ctAcInput, dom.ctWorkTypeInput, dom.ctLocationInput, dom.ctWoItemInput,
      dom.ctWoCondInput, dom.ctWoInput, dom.ctDocInput, dom.ctReplyDetailInput,
      dom.ctRevInput, dom.ctReplyInput
    ];
    formDraftInputs.forEach(function (el) {
      if (!el) return;
      el.addEventListener("input", scheduleSavePart2Draft);
      el.addEventListener("change", scheduleSavePart2Draft);
    });

    window.addEventListener("online", function () {
      state.isOnline = true;
      updateNetworkStatusPill();
      showToast("Đã có mạng trở lại — đang kiểm tra đồng bộ...");
      syncOutboxItems(true);
    });

    window.addEventListener("offline", function () {
      state.isOnline = false;
      updateNetworkStatusPill();
      showToast("Mất kết nối mạng — vẫn tra được dữ liệu đã lưu trên máy");
    });
  }

  function init() {
    if (Config.APP_TITLE) dom.appTitle.textContent = Config.APP_TITLE;
    if (Config.APP_SUBTITLE) dom.appSubtitle.textContent = Config.APP_SUBTITLE;

    var savedUrl = "";
    try {
      savedUrl = localStorage.getItem(STORAGE_KEY_URL) || "";
    } catch (_e) { }

    state.gasUrl = (Config.APPS_SCRIPT_URL || savedUrl || "").trim();

    bindEvents();
    initOfflineSupport();
    restorePart2DraftIfEmpty();
    loadData(false);
    setTimeout(handleIncomingShareHash, 40);
  }

  function bindEvents() {
    dom.tabPart1.addEventListener("click", function () {
      switchPart("part1");
    });

    dom.tabPart2.addEventListener("click", function () {
      switchPart("part2");
    });

    if (dom.tabPart3) {
      dom.tabPart3.addEventListener("click", function () {
        switchPart("part3");
      });
    }

    if (dom.tabPart4) {
      dom.tabPart4.addEventListener("click", function () {
        switchPart("part4");
      });
    }

    if (dom.tabPart5) {
      dom.tabPart5.addEventListener("click", function () {
        switchPart("part5");
      });
    }

    if (dom.sidebarToggleBtn) {
      dom.sidebarToggleBtn.addEventListener("click", function () {
        var isOpen = dom.appSidebar && dom.appSidebar.classList.contains("is-open");
        toggleSidebar(!isOpen);
      });
    }
    if (dom.sidebarCloseBtn) {
      dom.sidebarCloseBtn.addEventListener("click", function () {
        toggleSidebar(false);
      });
    }
    if (dom.sidebarBackdrop) {
      dom.sidebarBackdrop.addEventListener("click", function () {
        toggleSidebar(false);
      });
    }

    bindCreateTaskEvents();
    bindPart3Events();
    bindPart4Events();
    bindPart5Events();
    bindRecordCrudEvents();
    bindShareQrEvents();
    bindScanTextEvents();
    bindAiChatEvents();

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
      if (state.activePart === "part5") {
        loadChemData(true);
      } else if (state.activePart === "part4") {
        loadConfData(true);
      } else if (state.activePart === "part3") {
        loadPnData(true);
      } else if (state.activePart === "part2") {
        loadConfData(true);
        loadCreatTaskData(true);
      } else {
        loadData(true);
      }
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
        if (dom.scanTextModal && !dom.scanTextModal.hidden) {
          closeScanTextModal();
          return;
        }
        if (dom.shareQrModal && !dom.shareQrModal.hidden) {
          closeShareModal();
          return;
        }
        if (dom.recordModal && !dom.recordModal.hidden) {
          closeRecordModal();
          return;
        }
        if (dom.appSidebar && dom.appSidebar.classList.contains("is-open")) {
          toggleSidebar(false);
          return;
        }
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
        } else if (dom.pnSearchInput && document.activeElement === dom.pnSearchInput && dom.pnSearchInput.value) {
          clearPnSearch();
        } else if (dom.confSearchInput && document.activeElement === dom.confSearchInput && dom.confSearchInput.value) {
          clearConfSearch();
        } else if (dom.chemSearchInput && document.activeElement === dom.chemSearchInput && dom.chemSearchInput.value) {
          clearChemSearch();
        }
      } else if (
        e.key === "/" &&
        (state.activePart === "part1" || state.activePart === "part3" || state.activePart === "part4" || state.activePart === "part5") &&
        document.activeElement !== dom.searchInput &&
        document.activeElement !== dom.pnSearchInput &&
        document.activeElement !== dom.confSearchInput &&
        document.activeElement !== dom.chemSearchInput &&
        dom.detailModal.hidden &&
        (!dom.scanTextModal || dom.scanTextModal.hidden) &&
        (!dom.shareQrModal || dom.shareQrModal.hidden) &&
        (!dom.recordModal || dom.recordModal.hidden) &&
        dom.settingsModal.hidden &&
        !/input|textarea|select/i.test((document.activeElement || {}).tagName || "")
      ) {
        e.preventDefault();
        if (state.activePart === "part5" && dom.chemSearchInput) {
          dom.chemSearchInput.focus();
        } else if (state.activePart === "part4" && dom.confSearchInput) {
          dom.confSearchInput.focus();
        } else if (state.activePart === "part3" && dom.pnSearchInput) {
          dom.pnSearchInput.focus();
        } else {
          dom.searchInput.focus();
        }
      }
    });
  }

  function toggleSidebar(open) {
    if (!dom.appSidebar) return;
    var shouldOpen = Boolean(open);
    dom.appSidebar.classList.toggle("is-open", shouldOpen);
    if (dom.sidebarBackdrop) {
      dom.sidebarBackdrop.hidden = !shouldOpen;
    }
    if (dom.sidebarToggleBtn) {
      dom.sidebarToggleBtn.setAttribute("aria-expanded", String(shouldOpen));
    }
    if (window.innerWidth < 960) {
      document.body.style.overflow = shouldOpen ? "hidden" : "";
    } else {
      document.body.style.overflow = "";
    }
  }

  function switchPart(part) {
    state.activePart = part;
    var isPart1 = part === "part1";
    var isPart2 = part === "part2";
    var isPart3 = part === "part3";
    var isPart4 = part === "part4";
    var isPart5 = part === "part5";

    var partNames = {
      part1: "Phần 1: Tra cứu Task",
      part2: "Phần 2: Tạo Task",
      part3: "Phần 3: Tra cứu PN",
      part4: "Phần 4: DATA CONF",
      part5: "Phần 5: Hóa chất"
    };
    if (dom.activePartLabel && partNames[part]) {
      dom.activePartLabel.textContent = partNames[part];
    }

    dom.tabPart1.classList.toggle("is-active", isPart1);
    dom.tabPart1.setAttribute("aria-selected", String(isPart1));
    dom.tabPart2.classList.toggle("is-active", isPart2);
    dom.tabPart2.setAttribute("aria-selected", String(isPart2));
    if (dom.tabPart3) {
      dom.tabPart3.classList.toggle("is-active", isPart3);
      dom.tabPart3.setAttribute("aria-selected", String(isPart3));
    }
    if (dom.tabPart4) {
      dom.tabPart4.classList.toggle("is-active", isPart4);
      dom.tabPart4.setAttribute("aria-selected", String(isPart4));
    }
    if (dom.tabPart5) {
      dom.tabPart5.classList.toggle("is-active", isPart5);
      dom.tabPart5.setAttribute("aria-selected", String(isPart5));
    }

    dom.panelPart1.hidden = !isPart1;
    dom.panelPart2.hidden = !isPart2;
    if (dom.panelPart3) {
      dom.panelPart3.hidden = !isPart3;
    }
    if (dom.panelPart4) {
      dom.panelPart4.hidden = !isPart4;
    }
    if (dom.panelPart5) {
      dom.panelPart5.hidden = !isPart5;
    }

    if (window.innerWidth < 960) {
      toggleSidebar(false);
    }

    if (isPart2) {
      ensurePart2DataLoaded();
    } else if (isPart3) {
      ensurePart3DataLoaded();
    } else if (isPart4) {
      ensurePart4DataLoaded();
    } else if (isPart5) {
      ensurePart5DataLoaded();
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
      sessionStorage.removeItem(CACHE_KEY_CONF);
      sessionStorage.removeItem(CACHE_KEY_PN);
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
          var ttlMs = (Config.CLIENT_CACHE_TTL_SECONDS || 120) * 1000;
          if (
            cachedObj &&
            cachedObj.url === state.gasUrl &&
            cachedObj.gid === state.defaultGid &&
            Date.now() - cachedObj.savedAt < ttlMs &&
            cachedObj.data
          ) {
            state.offlineFallbackAt = 0;
            applyDataset(cachedObj.data, "live");
            updateNetworkStatusPill();
            return;
          }
        }
      } catch (_e) { }

      loadOfflineTabRecord("task").then(function (rec) {
        if (
          rec &&
          rec.data &&
          rec.gid === state.defaultGid &&
          OfflineStore &&
          OfflineStore.isCacheFreshForShift(rec)
        ) {
          state.offlineFallbackAt = OfflineStore.needsBackgroundRevalidate(rec) ? rec.savedAt : 0;
          applyDataset(rec.data, "live");
          updateNetworkStatusPill();
          if (state.isOnline && OfflineStore.needsBackgroundRevalidate(rec)) {
            fetchTaskRemote(false, true);
          }
          return;
        }
        fetchTaskRemote(false, false);
      });
      return;
    }

    fetchTaskRemote(Boolean(forceRefresh), false);

    function fetchTaskRemote(isForce, isSilentBg) {
      if (!isSilentBg) setLoading(true);
      var separator = state.gasUrl.indexOf("?") === -1 ? "?" : "&";
      var endpoint =
        state.gasUrl +
        separator +
        "action=all" +
        buildGidQuery() +
        (isForce ? "&refresh=1" : "") +
        "&_t=" +
        Date.now();

      fetchDataset(endpoint)
        .then(function (data) {
          if (!data || data.ok === false) {
            throw new Error((data && data.error) || "Không thể đọc dữ liệu từ Google Sheet.");
          }
          var savedAt = Date.now();
          state.offlineFallbackAt = 0;
          try {
            sessionStorage.setItem(
              CACHE_KEY_DATA,
              JSON.stringify({ url: state.gasUrl, gid: state.defaultGid, savedAt: savedAt, data: data })
            );
          } catch (_e) { }
          persistOfflineTabCache("task", { savedAt: savedAt, url: state.gasUrl, gid: state.defaultGid, data: data });
          applyDataset(data, "live");
          updateNetworkStatusPill();
          if (isForce) showToast("Đã cập nhật dữ liệu mới nhất");
        })
        .catch(function (err) {
          if (isSilentBg) return;
          loadOfflineTabRecord("task").then(function (staleRec) {
            if (staleRec && staleRec.data && staleRec.gid === state.defaultGid) {
              state.offlineFallbackAt = staleRec.savedAt;
              state.error = "";
              applyDataset(staleRec.data, "live");
              updateNetworkStatusPill();
              return;
            }
            state.error = err && err.message ? err.message : "Lỗi kết nối Google Apps Script.";
            setLoading(false);
            if (state.rows.length === 0) applyDataset(SampleData, "demo");
            renderNotice();
            updateNetworkStatusPill();
          });
        });
    }
  }

  function tryVercelApi(apiBase, forceRefresh, attempt) {
    var tryCount = Number(attempt) || 1;
    if (!forceRefresh && tryCount === 1) {
      try {
        var cachedRaw = sessionStorage.getItem(CACHE_KEY_DATA);
        if (cachedRaw) {
          var cachedObj = JSON.parse(cachedRaw);
          var ttlMs = (Config.CLIENT_CACHE_TTL_SECONDS || 120) * 1000;
          if (
            cachedObj &&
            cachedObj.url === apiBase &&
            cachedObj.gid === state.defaultGid &&
            Date.now() - cachedObj.savedAt < ttlMs &&
            cachedObj.data
          ) {
            state.offlineFallbackAt = 0;
            applyDataset(cachedObj.data, "live");
            updateNetworkStatusPill();
            return;
          }
        }
      } catch (_e) { }

      loadOfflineTabRecord("task").then(function (rec) {
        if (
          rec &&
          rec.data &&
          rec.gid === state.defaultGid &&
          OfflineStore &&
          OfflineStore.isCacheFreshForShift(rec)
        ) {
          state.offlineFallbackAt = OfflineStore.needsBackgroundRevalidate(rec) ? rec.savedAt : 0;
          applyDataset(rec.data, "live");
          updateNetworkStatusPill();
          if (state.isOnline && OfflineStore.needsBackgroundRevalidate(rec)) {
            fetchVercelTaskRemote(false, true, 1);
          }
          return;
        }
        fetchVercelTaskRemote(false, false, 1);
      });
      return;
    }

    fetchVercelTaskRemote(Boolean(forceRefresh), false, tryCount);

    function fetchVercelTaskRemote(isForce, isSilentBg, attemptNum) {
      if (!isSilentBg) setLoading(true);
      var endpoint =
        apiBase +
        "?action=all" +
        buildGidQuery() +
        (isForce ? "&refresh=1" : "") +
        "&_t=" +
        Date.now();

      fetchWithTimeout(endpoint, { method: "GET" }, 28000)
        .then(function (res) {
          if (res.status === 404) return { __fallbackDemo: true };
          return res.text().then(function (txt) {
            var parsed = null;
            try {
              parsed = JSON.parse(txt);
            } catch (_parseErr) { }
            if (!res.ok) {
              var errMsg = (parsed && parsed.error) || ("Máy chủ trả về mã lỗi HTTP " + res.status);
              var httpErr = new Error(errMsg);
              httpErr.status = res.status;
              throw httpErr;
            }
            if (!parsed) {
              throw new Error("Phản hồi không hợp lệ từ /api/sheet.");
            }
            return { status: res.status, data: parsed };
          });
        })
        .then(function (result) {
          if (result.__fallbackDemo) {
            if (isSilentBg) return;
            state.apiMissing404 = true;
            applyDataset(SampleData, "demo");
            return;
          }
          state.apiMissing404 = false;
          var data = result.data;
          if (data && data.unconfigured) {
            if (isSilentBg) return;
            state.apiMissing404 = true;
            applyDataset(SampleData, "demo");
            return;
          }
          if (!data || data.ok === false) {
            throw new Error((data && data.error) || "Không thể đọc dữ liệu từ /api/sheet.");
          }
          var savedAt = Date.now();
          state.offlineFallbackAt = 0;
          try {
            sessionStorage.setItem(
              CACHE_KEY_DATA,
              JSON.stringify({ url: apiBase, gid: state.defaultGid, savedAt: savedAt, data: data })
            );
          } catch (_e) { }
          persistOfflineTabCache("task", { savedAt: savedAt, url: apiBase, gid: state.defaultGid, data: data });
          applyDataset(data, "live");
          updateNetworkStatusPill();
          if (isForce) showToast("Đã cập nhật dữ liệu mới nhất từ Google Sheet");
        })
        .catch(function (err) {
          if (isSilentBg) return;
          var isRetryable =
            attemptNum < 3 &&
            (err.isTimeout || err.status === 502 || err.status === 504 || /Failed to fetch|NetworkError/i.test(err.message || ""));
          if (isRetryable && state.isOnline) {
            var retryDelay = attemptNum === 1 ? 1500 : 2500;
            setTimeout(function () {
              fetchVercelTaskRemote(false, false, attemptNum + 1);
            }, retryDelay);
            return;
          }
          loadOfflineTabRecord("task").then(function (staleRec) {
            if (staleRec && staleRec.data && staleRec.gid === state.defaultGid) {
              state.offlineFallbackAt = staleRec.savedAt;
              state.error = "";
              applyDataset(staleRec.data, "live");
              updateNetworkStatusPill();
              return;
            }
            state.error = err && err.message ? err.message : "Lỗi kết nối /api/sheet.";
            setLoading(false);
            if (state.rows.length === 0) applyDataset(SampleData, "demo");
            renderNotice();
            updateNetworkStatusPill();
          });
        });
    }
  }

  function fetchWithTimeout(url, options, timeoutMs) {
    var ms = Number(timeoutMs) || 28000;
    if (typeof AbortController === "undefined") {
      return fetch(url, options);
    }
    var controller = new AbortController();
    var timer = setTimeout(function () {
      controller.abort();
    }, ms);
    var opts = Object.assign({}, options || {}, { signal: controller.signal });
    return fetch(url, opts).then(
      function (res) {
        clearTimeout(timer);
        return res;
      },
      function (err) {
        clearTimeout(timer);
        if (err && err.name === "AbortError") {
          var timeoutErr = new Error("Hết thời gian kết nối (quá " + Math.round(ms / 1000) + " giây). Hãy kiểm tra mạng và thử lại.");
          timeoutErr.isTimeout = true;
          throw timeoutErr;
        }
        throw err;
      }
    );
  }

  function fetchJsonWithRetry(url, options, timeoutMs, maxAttempts) {
    var limit = Math.max(1, Number(maxAttempts) || 3);
    function runAttempt(attempt) {
      return fetchWithTimeout(url, options, timeoutMs).then(function (res) {
        return res.text().then(function (txt) {
          var parsed = null;
          try {
            parsed = JSON.parse(txt);
          } catch (_parseErr) { }
          if (!res.ok) {
            var errMsg = (parsed && parsed.error) || ("HTTP " + res.status);
            var httpErr = new Error(errMsg);
            httpErr.status = res.status;
            throw httpErr;
          }
          if (!parsed) {
            throw new Error("Phản hồi không phải JSON hợp lệ.");
          }
          return parsed;
        });
      }).catch(function (err) {
        var isRetryable =
          attempt < limit &&
          (err.isTimeout || err.status === 502 || err.status === 504 || /Failed to fetch|NetworkError/i.test(err.message || ""));
        if (isRetryable) {
          var retryDelay = attempt === 1 ? 1500 : 2500;
          return new Promise(function (resolve) {
            setTimeout(resolve, retryDelay);
          }).then(function () {
            return runAttempt(attempt + 1);
          });
        }
        throw err;
      });
    }
    return runAttempt(1);
  }

  function fetchDataset(url) {
    return fetchJsonWithRetry(url, { method: "GET", redirect: "follow" }, 28000, 3)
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
      }, 25000);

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

    // Tự động nhận diện GID của tab DATA PN và hoa chat từ availableTabs nếu có
    if (Array.isArray(rawDataset && rawDataset.availableTabs)) {
      detectPnTabFromAvailableTabs(rawDataset.availableTabs);
      detectChemTabFromAvailableTabs(rawDataset.availableTabs);
    }

    // Tải ngầm tuần tự từng tab (nối tiếp Promise) để KHÔNG tranh chấp LockService khi Apps Script cold-start
    if (mode === "live" && !state.bgPreloadRunning) {
      state.bgPreloadRunning = true;
      setTimeout(function () {
        Promise.resolve()
          .then(function () {
            if (!state.confLoaded && !state.confLoading) return loadConfData(false);
          })
          .then(function () {
            if (!state.ctLoaded && !state.ctLoading) return loadCreatTaskData(false);
          })
          .then(function () {
            if (!state.pnLoaded && !state.pnLoading) return loadPnData(false);
          })
          .then(function () {
            if (!state.chemLoaded && !state.chemLoading) return loadChemData(false);
          })
          .catch(function () { })
          .then(function () {
            state.bgPreloadRunning = false;
          });
      }, 300);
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

    if (state.offlineFallbackAt) {
      dom.noticeBanner.hidden = false;
      dom.noticeBanner.classList.remove("is-error");
      dom.noticeText.textContent =
        "Mạng yếu/mất kết nối — đang tra cứu từ bản lưu trên máy lúc " + formatCacheTime(state.offlineFallbackAt) + ".";
      dom.noticeActionBtn.textContent = "Thử cập nhật";
      dom.noticeActionBtn.onclick = function () {
        loadData(true);
      };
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

      var chemMatch = Engine.findChemicalsForTaskRow
        ? Engine.findChemicalsForTaskRow(row, state.chemRows)
        : { linkedValue: "", hasChemical: false, codes: [], groups: [], items: [] };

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
          if (chemMatch.hasChemical && Engine.isChemicalLinkColumn && Engine.isChemicalLinkColumn(h) && row[h] && chemMatch.items.length > 0) {
            var linkTop = chemMatch.items[0];
            var linkSt = linkTop.expiryInfo ? linkTop.expiryInfo.status : "none";
            var stTag = document.createElement("span");
            stTag.className = "task-chem-badge" + (linkSt === "expiring_soon" ? " is-expiring" : (linkSt === "expired" ? " is-expired" : ""));
            stTag.textContent = linkSt === "expired"
              ? "Hết hạn"
              : (linkSt === "expiring_soon" ? "Sắp hết hạn" : "Còn hạn");
            td.appendChild(stTag);
          }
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

  function openDetailModal(row, headersOverride, partKeyOverride) {
    lastFocusedEl = document.activeElement;
    var resolvedPartKey = partKeyOverride || state.activePart || "part1";
    var rawHeaders = Array.isArray(headersOverride)
      ? headersOverride.slice()
      : (Array.isArray(state.headers) ? state.headers.slice() : []);
    if (rawHeaders.length === 0 && row && typeof row === "object") {
      rawHeaders = Object.keys(row).filter(function (k) { return k !== "_row"; });
    }
    state.activeDetailContext = {
      partKey: resolvedPartKey,
      row: row,
      headers: rawHeaders
    };

    var titleMain =
      row["CONTENT"] ||
      row["Nội dụng WO"] ||
      row["Nội dung WO"] ||
      row["TÊN HÓA CHẤT"] ||
      row["DESCRIPTION"] ||
      row["DESC"] ||
      row["TÊN"] ||
      row["NAME"] ||
      row["P/N"] ||
      row["PN"] ||
      row["PART NUMBER"] ||
      row["TASK"] ||
      "Chi tiết";
    var titleAc = row["A/C"] || row["AC"] || "";
    dom.detailModalTitle.textContent = titleMain + (titleAc && titleAc !== titleMain ? " — " + titleAc : "");

    dom.detailModalBody.innerHTML = "";

    var detailShareCtx = buildRowShareContext(row, rawHeaders, resolvedPartKey);
    var shareBar = document.createElement("div");
    shareBar.className = "detail-share-bar";

    var airDropBtn = document.createElement("button");
    airDropBtn.type = "button";
    airDropBtn.className = "btn btn-primary btn-sm";
    airDropBtn.innerHTML =
      '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/>' +
      "</svg><span>AirDrop (.txt)</span>";
    airDropBtn.addEventListener("click", function () {
      triggerNativeShare("file", detailShareCtx);
    });
    shareBar.appendChild(airDropBtn);

    var qrOpenBtn = document.createElement("button");
    qrOpenBtn.type = "button";
    qrOpenBtn.className = "btn btn-secondary btn-sm";
    qrOpenBtn.innerHTML =
      '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3zM17 17h4v4h-4z"/>' +
      "</svg><span>Mã QR</span>";
    qrOpenBtn.addEventListener("click", function () {
      openShareModal(detailShareCtx, "link");
    });
    shareBar.appendChild(qrOpenBtn);

    var scanTextBtn = document.createElement("button");
    scanTextBtn.type = "button";
    scanTextBtn.className = "btn btn-secondary btn-sm";
    scanTextBtn.innerHTML =
      '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><line x1="7" y1="9" x2="17" y2="9"/><line x1="7" y1="13" x2="17" y2="13"/>' +
      "</svg><span>Quét chữ</span>";
    scanTextBtn.addEventListener("click", function () {
      var modes = [{ id: "all", label: "Toàn bộ", text: detailShareCtx.text }];
      if (detailShareCtx.cleanerBlock) {
        modes.unshift({ id: "cleaner", label: "used cleaner", text: detailShareCtx.cleanerBlock });
      }
      openScanTextModal({
        title: detailShareCtx.title || "Quét vào Ghi chú",
        modes: modes,
        defaultModeId: detailShareCtx.cleanerBlock ? "all" : "all"
      });
    });
    shareBar.appendChild(scanTextBtn);

    var copyAllTextBtn = document.createElement("button");
    copyAllTextBtn.type = "button";
    copyAllTextBtn.className = "copy-mini-btn";
    copyAllTextBtn.textContent = "Chép tất cả";
    copyAllTextBtn.addEventListener("click", function () {
      copyToClipboard(detailShareCtx.text, "toàn bộ nội dung");
    });
    shareBar.appendChild(copyAllTextBtn);

    if (resolvedPartKey === "part2_draft" && (!row || !row._row)) {
      var fillFormBtn = document.createElement("button");
      fillFormBtn.type = "button";
      fillFormBtn.className = "btn btn-secondary btn-sm";
      fillFormBtn.textContent = "Điền vào form Tạo Task";
      fillFormBtn.addEventListener("click", function () {
        applySharedPart2Draft(row);
      });
      shareBar.appendChild(fillFormBtn);
    }

    dom.detailModalBody.appendChild(shareBar);

    var dl = document.createElement("dl");
    dl.className = "detail-list";

    var cols = rawHeaders.filter(function (h) { return !isHiddenColumn(h); });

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
      var isMonoField = col === "TASK" || /\b(p\/?n|part|ipc|cmm|amm|dmc)\b/i.test(col);
      dd.className = "detail-value" + (isMonoField ? " cell-mono" : "");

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

      if (resolvedPartKey === "part5" && Engine.isChemicalExpiryHeader && Engine.isChemicalExpiryHeader(col)) {
        var expDetail = Engine.getChemicalExpiryStatus(row);
        if (expDetail.status === "expiring_soon" || expDetail.status === "expired") {
          dd.classList.add(expDetail.status === "expired" ? "is-chem-expired-text" : "is-chem-expiring-text");
          var badge = document.createElement("span");
          badge.className = "chem-exp-badge " + (expDetail.status === "expired" ? "is-expired" : "is-expiring");
          badge.textContent = expDetail.status === "expired"
            ? "Đã hết hạn"
            : (expDetail.daysRemaining === 0 ? "Hết hạn hôm nay" : "Còn " + expDetail.daysRemaining + " ngày");
          dd.appendChild(document.createTextNode(" "));
          dd.appendChild(badge);
        }
      }

      item.appendChild(head);
      item.appendChild(dd);
      dl.appendChild(item);
    });

    dom.detailModalBody.appendChild(dl);

    if (resolvedPartKey === "part1" && Engine.findChemicalsForTaskRow) {
      var taskChem = Engine.findChemicalsForTaskRow(row, state.chemRows);
      if (taskChem.hasChemical) {
        var sec = document.createElement("div");
        sec.className = "detail-chem-section";

        var headRow = document.createElement("div");
        headRow.className = "detail-chem-head-row";
        var hDiv = document.createElement("div");
        hDiv.className = "detail-chem-heading";
        hDiv.textContent = "Liên kết Hóa chất (Phần 5 • " + taskChem.codes.length + " mã):";
        headRow.appendChild(hDiv);

        var headBtns = document.createElement("div");
        headBtns.className = "inline-actions";

        var openAllP5Btn = document.createElement("button");
        openAllP5Btn.type = "button";
        openAllP5Btn.className = "btn btn-secondary btn-sm";
        openAllP5Btn.textContent = taskChem.codes.length > 1
          ? "Mở Phần 5 (Xem tất cả " + taskChem.codes.length + ")"
          : "Mở Phần 5: " + taskChem.codes[0];
        openAllP5Btn.addEventListener("click", function () {
          closeDetailModal();
          openPart5ForChemicalCodes(taskChem.codes);
        });
        headBtns.appendChild(openAllP5Btn);

        if (taskChem.codes.length > 1) {
          var bestSpecsPerCode = [];
          taskChem.groups.forEach(function (grp) {
            var usable = grp.items.find(function (sp) {
              return !sp.expiryInfo || sp.expiryInfo.status !== "expired";
            });
            if (usable) bestSpecsPerCode.push(usable);
          });
          if (bestSpecsPerCode.length > 1) {
            var copyAllBtn = document.createElement("button");
            copyAllBtn.type = "button";
            copyAllBtn.className = "btn btn-primary btn-sm";
            copyAllBtn.textContent = "Chép tất cả used cleaner (" + bestSpecsPerCode.length + ")";
            copyAllBtn.addEventListener("click", function () {
              var fullBlock = Engine.formatUsedCleanerBlock(bestSpecsPerCode);
              if (fullBlock) copyToClipboard(fullBlock, "used cleaner (" + bestSpecsPerCode.length + " hóa chất)");
            });
            headBtns.appendChild(copyAllBtn);

            var qrAllBtn = document.createElement("button");
            qrAllBtn.type = "button";
            qrAllBtn.className = "btn btn-secondary btn-sm";
            qrAllBtn.textContent = "QR / AirDrop cleaner";
            qrAllBtn.addEventListener("click", function () {
              var fullBlock = Engine.formatUsedCleanerBlock(bestSpecsPerCode);
              if (fullBlock) {
                var cleanerRow = { "used cleaner": fullBlock };
                var cleanerUrl = Engine.buildShareableUrl
                  ? Engine.buildShareableUrl(window.location.href, { partKey: "cleaner", row: cleanerRow, headers: ["used cleaner"] })
                  : "";
                openShareModal({
                  title: "used cleaner (" + bestSpecsPerCode.length + " hóa chất)",
                  text: fullBlock,
                  shareUrl: cleanerUrl,
                  row: cleanerRow,
                  headers: ["used cleaner"],
                  partKey: "cleaner",
                  cleanerBlock: fullBlock
                }, "link");
              }
            });
            headBtns.appendChild(qrAllBtn);

            var scanAllCleanerBtn = document.createElement("button");
            scanAllCleanerBtn.type = "button";
            scanAllCleanerBtn.className = "btn btn-secondary btn-sm";
            scanAllCleanerBtn.textContent = "Quét chữ";
            scanAllCleanerBtn.addEventListener("click", function () {
              var fullBlock = Engine.formatUsedCleanerBlock(bestSpecsPerCode);
              if (fullBlock) {
                openScanTextModal({
                  title: "used cleaner (" + bestSpecsPerCode.length + " hóa chất)",
                  modes: [{ id: "cleaner", label: "used cleaner", text: fullBlock }]
                });
              }
            });
            headBtns.appendChild(scanAllCleanerBtn);
          }
        }

        headRow.appendChild(headBtns);
        sec.appendChild(headRow);

        if (!state.chemLoaded && state.chemRows.length === 0) {
          var loadingHint = document.createElement("p");
          loadingHint.className = "ct-cleaner-hint";
          loadingHint.textContent = "Đang tải dữ liệu từ Phần 5 (hoa chat)...";
          sec.appendChild(loadingHint);
        } else {
          taskChem.groups.forEach(function (grp) {
            if (taskChem.groups.length > 1) {
              var grpRow = document.createElement("div");
              grpRow.className = "detail-chem-head-row";
              var grpLbl = document.createElement("span");
              grpLbl.className = "detail-chem-group-label";
              grpLbl.textContent = "P/N: " + grp.code;
              grpRow.appendChild(grpLbl);

              var openOneBtn = document.createElement("button");
              openOneBtn.type = "button";
              openOneBtn.className = "copy-mini-btn";
              openOneBtn.textContent = "Xem ở Phần 5";
              openOneBtn.addEventListener("click", function () {
                closeDetailModal();
                openPart5ForChemicalCodes([grp.code]);
              });
              grpRow.appendChild(openOneBtn);
              sec.appendChild(grpRow);
            }

            if (grp.items.length === 0) {
              var missEl = document.createElement("p");
              missEl.className = "ct-cleaner-hint";
              missEl.textContent = "Chưa tìm thấy '" + grp.code + "' trong bảng hoa chat (Phần 5).";
              sec.appendChild(missEl);
              return;
            }

            grp.items.slice(0, 3).forEach(function (spec) {
              var expSt = spec.expiryInfo ? spec.expiryInfo.status : "none";
              var card = document.createElement("div");
              card.className = "detail-chem-card" + (expSt === "expiring_soon" ? " is-expiring" : (expSt === "expired" ? " is-expired" : ""));

              var top = document.createElement("div");
              top.className = "detail-chem-top";
              var nameEl = document.createElement("span");
              nameEl.className = "detail-chem-name";
              nameEl.textContent = spec.name + (spec.pn && spec.pn !== spec.name ? " • P/N: " + spec.pn : "");
              top.appendChild(nameEl);

              if (spec.expiryDate) {
                var expTag = document.createElement("span");
                expTag.className = "chem-exp-badge " + (expSt === "expired" ? "is-expired" : (expSt === "expiring_soon" ? "is-expiring" : ""));
                expTag.textContent = "EXP: " + spec.expiryDate + (expSt === "expired" ? " (Hết hạn)" : (expSt === "expiring_soon" ? " (Còn " + spec.expiryInfo.daysRemaining + " ngày)" : ""));
                top.appendChild(expTag);
              }
              card.appendChild(top);

              var formattedSyntax = Engine.formatUsedCleanerBlock({
                dc: spec.dc || "",
                pn: spec.pn || grp.code,
                batch: spec.batch || "",
                psl: spec.psl || ""
              });
              var preEl = document.createElement("pre");
              preEl.className = "detail-chem-syntax";
              preEl.textContent = formattedSyntax;
              card.appendChild(preEl);

              var acts = document.createElement("div");
              acts.className = "detail-chem-actions";

              var copyCleanerBtn = document.createElement("button");
              copyCleanerBtn.type = "button";
              copyCleanerBtn.className = expSt === "expired" ? "copy-mini-btn" : "btn btn-primary btn-sm";
              copyCleanerBtn.textContent = expSt === "expired" ? "Đã hết hạn (không nên dùng)" : "Chép cú pháp used cleaner";
              copyCleanerBtn.disabled = expSt === "expired";
              copyCleanerBtn.addEventListener("click", function () {
                copyToClipboard(formattedSyntax, "used cleaner");
              });
              acts.appendChild(copyCleanerBtn);

              if (expSt !== "expired") {
                var shareCleanerBtn = document.createElement("button");
                shareCleanerBtn.type = "button";
                shareCleanerBtn.className = "copy-mini-btn";
                shareCleanerBtn.textContent = "QR / AirDrop";
                shareCleanerBtn.addEventListener("click", function () {
                  var oneCleanerRow = { "used cleaner": formattedSyntax };
                  var oneCleanerUrl = Engine.buildShareableUrl
                    ? Engine.buildShareableUrl(window.location.href, { partKey: "cleaner", row: oneCleanerRow, headers: ["used cleaner"] })
                    : "";
                  openShareModal({
                    title: "used cleaner • " + spec.name,
                    text: formattedSyntax,
                    shareUrl: oneCleanerUrl,
                    row: oneCleanerRow,
                    headers: ["used cleaner"],
                    partKey: "cleaner",
                    cleanerBlock: formattedSyntax
                  }, "link");
                });
                acts.appendChild(shareCleanerBtn);

                var scanOneCleanerBtn = document.createElement("button");
                scanOneCleanerBtn.type = "button";
                scanOneCleanerBtn.className = "copy-mini-btn";
                scanOneCleanerBtn.textContent = "Quét chữ";
                scanOneCleanerBtn.addEventListener("click", function () {
                  openScanTextModal({
                    title: "used cleaner • " + spec.name,
                    modes: [{ id: "cleaner", label: "used cleaner", text: formattedSyntax }]
                  });
                });
                acts.appendChild(scanOneCleanerBtn);
              }

              card.appendChild(acts);
              sec.appendChild(card);
            });
          });
        }
        dom.detailModalBody.appendChild(sec);
      }
    }

    if (resolvedPartKey === "part1" && row && !row._row && row._embeddedCleanerBlock) {
      var sharedCleanerSec = document.createElement("div");
      sharedCleanerSec.className = "detail-chem-section";
      var scHead = document.createElement("div");
      scHead.className = "detail-chem-heading";
      scHead.textContent = "Cú pháp used cleaner được chia sẻ kèm theo:";
      sharedCleanerSec.appendChild(scHead);
      var scPre = document.createElement("pre");
      scPre.className = "detail-chem-syntax";
      scPre.textContent = row._embeddedCleanerBlock;
      sharedCleanerSec.appendChild(scPre);
      var scBtn = document.createElement("button");
      scBtn.type = "button";
      scBtn.className = "btn btn-primary btn-sm";
      scBtn.textContent = "Chép cú pháp used cleaner";
      scBtn.addEventListener("click", function () {
        copyToClipboard(row._embeddedCleanerBlock, "used cleaner");
      });
      sharedCleanerSec.appendChild(scBtn);
      dom.detailModalBody.appendChild(sharedCleanerSec);
    }

    if (dom.detailModalActions) {
      dom.detailModalActions.hidden = !state.activeDetailContext || !row || !row._row;
    }
    dom.detailModal.hidden = false;
    dom.closeDetailBtn.focus();
  }

  function closeDetailModal() {
    dom.detailModal.hidden = true;
    state.activeDetailContext = null;
    if (dom.detailModalActions) {
      dom.detailModalActions.hidden = true;
    }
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
     CHIA SẺ SANG IPAD: AIRDROP (WEB SHARE API) & MÃ QR OFFLINE
     ========================================================= */

  var shareState = {
    ctx: null,
    mode: "text"
  };

  function buildRowShareContext(row, headers, partKey) {
    var formatted = Engine.formatRecordShareText
      ? Engine.formatRecordShareText(row, headers, partKey, state.chemRows)
      : { title: "Tra Cứu Cabin", text: "", cleanerBlock: "" };
    var cleanUrl = "";
    if (Engine.buildShareableUrl) {
      cleanUrl = Engine.buildShareableUrl(window.location.href, {
        partKey: partKey,
        row: row,
        headers: headers,
        cleanerBlock: formatted.cleanerBlock || (row && row._embeddedCleanerBlock) || ""
      });
    }
    return {
      title: formatted.title,
      text: formatted.text,
      shareUrl: cleanUrl,
      row: row,
      headers: headers,
      partKey: partKey,
      cleanerBlock: formatted.cleanerBlock
    };
  }

  function buildPart2ShareContext() {
    var ac = dom.ctAcInput ? dom.ctAcInput.value.trim() : "";
    var workType = dom.ctWorkTypeInput ? dom.ctWorkTypeInput.value.trim() : "";
    var loc = dom.ctLocationInput ? dom.ctLocationInput.value.trim() : "";
    var wo = dom.ctWoInput ? dom.ctWoInput.value.trim() : "";
    var doc = dom.ctDocInput ? dom.ctDocInput.value.trim() : "";
    var rev = dom.ctRevInput ? dom.ctRevInput.value.trim() : "";
    var reply = dom.ctReplyInput ? dom.ctReplyInput.value.trim() : "";

    var draftRow = {};
    if (ac) draftRow["A/C"] = ac;
    if (workType) draftRow["Loại công việc"] = workType;
    if (loc) draftRow["Vị trí"] = loc;
    if (wo) draftRow["Nội dụng WO"] = wo;
    if (doc) draftRow["Tài liệu"] = doc;
    if (rev) draftRow["REV"] = rev;
    if (reply) draftRow["Nội dung trả lời"] = reply;

    if (Object.keys(draftRow).length === 0) {
      showToast("Hãy nhập ít nhất 1 thông tin WO hoặc Trả lời trước khi chia sẻ");
      return null;
    }
    return buildRowShareContext(draftRow, Object.keys(draftRow), "part2_draft");
  }

  function applySharedPart2Draft(row) {
    if (!row || typeof row !== "object") return;
    closeDetailModal();
    switchPart("part2");
    if (dom.ctAcInput && row["A/C"]) dom.ctAcInput.value = row["A/C"];
    if (dom.ctWorkTypeInput && row["Loại công việc"]) dom.ctWorkTypeInput.value = row["Loại công việc"];
    if (dom.ctLocationInput && row["Vị trí"]) dom.ctLocationInput.value = row["Vị trí"];
    if (dom.ctDocInput && row["Tài liệu"]) dom.ctDocInput.value = row["Tài liệu"];
    if (dom.ctRevInput && row["REV"]) dom.ctRevInput.value = row["REV"];
    if (dom.ctWoInput && row["Nội dụng WO"]) {
      dom.ctWoInput.value = row["Nội dụng WO"];
      state.woManualEdited = true;
    }
    if (dom.ctReplyInput && row["Nội dung trả lời"]) {
      dom.ctReplyInput.value = row["Nội dung trả lời"];
      state.replyManualEdited = true;
    }
    updateWorkTypeChipState();
    refreshPart2Helpers();
    scheduleSavePart2Draft();
    showToast("Đã điền Task chia sẻ vào biểu mẫu Phần 2");
  }

  function buildShareTextFile(ctx) {
    var rawTitle = Engine.normalizeVietnamese
      ? Engine.normalizeVietnamese(ctx && ctx.title ? ctx.title : "task-cabin")
      : String((ctx && ctx.title) || "task-cabin");
    var safeTitle = rawTitle
      .replace(/[^a-zA-Z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "task-cabin";
    // UTF-8 BOM (\uFEFF) giúp iPadOS Quick Look hiển thị tiếng Việt có dấu chuẩn xác 100%
    return new File(["\uFEFF" + String((ctx && ctx.text) || "")], safeTitle + ".txt", { type: "text/plain" });
  }

  function triggerNativeShare(kind, ctx) {
    if (!ctx) return;
    var hasNativeShare = typeof navigator !== "undefined" && typeof navigator.share === "function";
    if (!hasNativeShare) {
      if (ctx.shareUrl) {
        openShareModal(ctx);
      } else {
        copyToClipboard(ctx.text || "", "nội dung");
      }
      return;
    }

    var sharePromise;
    try {
      if (kind === "url" && ctx.shareUrl) {
        sharePromise = navigator.share({ title: ctx.title || "Tra Cứu Cabin", url: ctx.shareUrl });
      } else if (kind === "file") {
        var fileObj = buildShareTextFile(ctx);
        if (typeof navigator.canShare === "function" && navigator.canShare({ files: [fileObj] })) {
          sharePromise = navigator.share({ files: [fileObj] });
        } else if (ctx.shareUrl) {
          sharePromise = navigator.share({ title: ctx.title || "Tra Cứu Cabin", url: ctx.shareUrl });
        } else {
          sharePromise = navigator.share({ title: ctx.title || "Tra Cứu Cabin", text: ctx.text || "" });
        }
      } else {
        sharePromise = navigator.share({ title: ctx.title || "Tra Cứu Cabin", text: ctx.text || "" });
      }
    } catch (syncErr) {
      if (ctx.shareUrl) openShareModal(ctx);
      return;
    }

    Promise.resolve(sharePromise).catch(function (err) {
      if (err && err.name === "AbortError") return;
      if (ctx.shareUrl) openShareModal(ctx);
    });
  }

  function buildCompactShareUrlForQr(ctx) {
    if (!ctx || !Engine.buildShareableUrl) return "";
    if (!ctx.row || typeof ctx.row !== "object") return ctx.shareUrl || "";
    var priorityCols = [
      "A/C", "AC", "TASK", "CONTENT", "Nội dụng WO", "Nội dung WO",
      "Tài liệu", "REV", "Nội dung trả lời", "hóa chất", "P/N",
      "TÊN HÓA CHẤT", "SN/BN", "PICKLIP", "EXPIRES DATE", "used cleaner"
    ];
    var compactRow = {};
    priorityCols.forEach(function (col) {
      if (ctx.row[col]) compactRow[col] = String(ctx.row[col]).slice(0, 140);
    });
    if (Object.keys(compactRow).length === 0) {
      Object.keys(ctx.row).slice(0, 4).forEach(function (k) {
        if (k !== "_row" && k !== "_embeddedCleanerBlock" && ctx.row[k]) {
          compactRow[k] = String(ctx.row[k]).slice(0, 100);
        }
      });
    }
    return Engine.buildShareableUrl(window.location.href, {
      partKey: ctx.partKey || "part1",
      row: compactRow,
      headers: Object.keys(compactRow),
      cleanerBlock: String(ctx.cleanerBlock || "").slice(0, 180)
    });
  }

  function renderShareModalQr() {
    if (!dom.shareQrBox || !shareState.ctx) return;
    var ctx = shareState.ctx;
    var linkUrl = ctx.shareUrl || buildCompactShareUrlForQr(ctx);

    if (!linkUrl) {
      dom.shareQrBox.innerHTML = '<p class="share-qr-fallback">Không tạo được đường link mở trực tiếp cho mục này.</p>';
      return;
    }

    if (!QrCode || typeof QrCode.renderSvg !== "function") {
      dom.shareQrBox.innerHTML = '<p class="share-qr-fallback">Chưa tải được bộ tạo mã QR.</p>';
      return;
    }

    var res = QrCode.renderSvg(linkUrl, { level: "M", margin: 4 });
    if (res && res.error) {
      res = QrCode.renderSvg(linkUrl, { level: "L", margin: 4 });
      if (res && res.error) {
        var compactUrl = buildCompactShareUrlForQr(ctx);
        if (compactUrl) {
          res = QrCode.renderSvg(compactUrl, { level: "L", margin: 4 });
        }
      }
    }

    if (!res || res.error || !res.svg) {
      dom.shareQrBox.innerHTML =
        '<p class="share-qr-fallback">' +
        (res && res.error ? res.error : "Nội dung quá dài cho mã QR.") +
        "</p>";
      if (dom.shareQrHint) {
        dom.shareQrHint.textContent = "Bạn hãy dùng nút AirDrop (.txt) để gửi trực tiếp file sang iPad.";
      }
      return;
    }

    dom.shareQrBox.innerHTML = res.svg;
    if (dom.shareQrHint) {
      dom.shareQrHint.textContent = "Đưa Camera iPad vào quét mã → chạm thanh vàng để mở trực tiếp Task này trên Safari.";
    }
  }

  function openShareModal(ctx) {
    if (!ctx || !dom.shareQrModal) return;
    lastFocusedEl = document.activeElement;
    shareState.ctx = ctx;

    if (dom.shareQrModalTitle) {
      dom.shareQrModalTitle.textContent = "Mã QR: " + (ctx.title || "Mở link trực tiếp");
    }

    renderShareModalQr();
    dom.shareQrModal.hidden = false;
    if (dom.closeShareQrBtn) dom.closeShareQrBtn.focus();
  }

  function closeShareModal() {
    if (!dom.shareQrModal) return;
    dom.shareQrModal.hidden = true;
    shareState.ctx = null;
    if (lastFocusedEl && typeof lastFocusedEl.focus === "function") {
      lastFocusedEl.focus();
    }
  }

  function bindShareQrEvents() {
    if (dom.closeShareQrBtn) {
      dom.closeShareQrBtn.addEventListener("click", closeShareModal);
    }
    if (dom.shareQrModal) {
      dom.shareQrModal.addEventListener("click", function (e) {
        if (e.target === dom.shareQrModal) closeShareModal();
      });
    }
    window.addEventListener("hashchange", handleIncomingShareHash);
  }

  /* =========================================================
     CHỮ LỚN NỀN TRẮNG CHO IPAD QUÉT VĂN BẢN (LIVE TEXT / NOTES)
     ========================================================= */

  var scanTextState = {
    modes: [],
    activeModeId: "",
    fontSize: 21
  };

  function renderScanTextModalView() {
    if (!dom.scanTextPaper) return;
    var active = null;
    for (var i = 0; i < scanTextState.modes.length; i += 1) {
      if (scanTextState.modes[i].id === scanTextState.activeModeId) {
        active = scanTextState.modes[i];
        break;
      }
    }
    if (!active && scanTextState.modes.length > 0) {
      active = scanTextState.modes[0];
      scanTextState.activeModeId = active.id;
    }

    dom.scanTextPaper.textContent = active ? active.text : "";
    dom.scanTextPaper.style.fontSize = scanTextState.fontSize + "px";

    if (dom.scanTextModePills) {
      dom.scanTextModePills.innerHTML = "";
      dom.scanTextModePills.hidden = scanTextState.modes.length <= 1;
      if (scanTextState.modes.length > 1) {
        scanTextState.modes.forEach(function (m) {
          var pill = document.createElement("button");
          pill.type = "button";
          pill.className = "scan-mode-pill" + (m.id === scanTextState.activeModeId ? " is-active" : "");
          pill.textContent = m.label;
          pill.addEventListener("click", function () {
            scanTextState.activeModeId = m.id;
            renderScanTextModalView();
          });
          dom.scanTextModePills.appendChild(pill);
        });
      }
    }
  }

  function openScanTextModal(opts) {
    if (!dom.scanTextModal || !opts) return;
    var rawModes = Array.isArray(opts.modes) ? opts.modes.filter(function (m) { return m && String(m.text || "").trim(); }) : [];
    if (rawModes.length === 0) {
      showToast("Chưa có nội dung để hiển thị quét chữ");
      return;
    }
    lastFocusedEl = document.activeElement;
    scanTextState.modes = rawModes;
    scanTextState.activeModeId = opts.defaultModeId || rawModes[0].id;
    if (dom.scanTextModalTitle) {
      dom.scanTextModalTitle.textContent = opts.title || "Chữ lớn — Quét vào Ghi chú";
    }
    renderScanTextModalView();
    dom.scanTextModal.hidden = false;
    if (dom.closeScanTextBtn) dom.closeScanTextBtn.focus();
  }

  function closeScanTextModal() {
    if (!dom.scanTextModal) return;
    dom.scanTextModal.hidden = true;
    if (lastFocusedEl && typeof lastFocusedEl.focus === "function") {
      lastFocusedEl.focus();
    }
  }

  function bindScanTextEvents() {
    if (dom.closeScanTextBtn) {
      dom.closeScanTextBtn.addEventListener("click", closeScanTextModal);
    }
    if (dom.scanFontDownBtn) {
      dom.scanFontDownBtn.addEventListener("click", function () {
        scanTextState.fontSize = Math.max(15, scanTextState.fontSize - 2);
        if (dom.scanTextPaper) dom.scanTextPaper.style.fontSize = scanTextState.fontSize + "px";
      });
    }
    if (dom.scanFontUpBtn) {
      dom.scanFontUpBtn.addEventListener("click", function () {
        scanTextState.fontSize = Math.min(34, scanTextState.fontSize + 2);
        if (dom.scanTextPaper) dom.scanTextPaper.style.fontSize = scanTextState.fontSize + "px";
      });
    }
  }

  function handleIncomingShareHash() {
    var rawHash = String(window.location.hash || "");
    if (!rawHash || rawHash.indexOf("share=") === -1 || !Engine.decodeSharePayload) return;
    var decoded = Engine.decodeSharePayload(rawHash);
    if (!decoded || !decoded.row) return;
    if (decoded.cleanerBlock) {
      decoded.row._embeddedCleanerBlock = decoded.cleanerBlock;
    }
    openDetailModal(decoded.row, decoded.headers, decoded.partKey || "part1");
    showToast("Đã mở Task được chia sẻ từ thiết bị khác");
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
      state.docSuggestCollapsed = false;
      state.selectedDocCode = "";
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
      state.docSuggestCollapsed = false;
      state.selectedDocCode = "";
      applyAutoReplyIfAllowed(false);
      refreshPart2Helpers();
    });

    if (dom.ctSuggestToggleBtn) {
      dom.ctSuggestToggleBtn.addEventListener("click", function () {
        state.docSuggestCollapsed = !state.docSuggestCollapsed;
        refreshPart2Helpers();
      });
    }

    if (dom.ctDocTypeChips) {
      dom.ctDocTypeChips.querySelectorAll("[data-doctype]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var dt = btn.getAttribute("data-doctype") || "";
          dom.ctDocInput.value = dt;
          state.docSuggestCollapsed = false;
          state.selectedDocCode = "";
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

    if (dom.ctQrReplyBtn) {
      dom.ctQrReplyBtn.addEventListener("click", function () {
        var val = dom.ctReplyInput.value.trim();
        if (!val) {
          showToast("Chưa có nội dung trả lời để tạo QR / AirDrop");
          return;
        }
        var acVal = dom.ctAcInput ? dom.ctAcInput.value.trim() : "";
        var replyRow = {};
        if (acVal) replyRow["A/C"] = acVal;
        replyRow["Nội dung trả lời"] = val;
        var replyUrl = Engine.buildShareableUrl
          ? Engine.buildShareableUrl(window.location.href, { partKey: "part2_reply", row: replyRow, headers: Object.keys(replyRow) })
          : "";
        openShareModal({
          title: "Nội dung trả lời" + (acVal ? " • " + acVal : ""),
          text: val,
          shareUrl: replyUrl,
          row: replyRow,
          headers: Object.keys(replyRow),
          partKey: "part2_reply"
        }, "link");
      });
    }

    if (dom.ctShareAirDropBtn) {
      dom.ctShareAirDropBtn.addEventListener("click", function () {
        var ctx = buildPart2ShareContext();
        if (!ctx) return;
        triggerNativeShare("file", ctx);
      });
    }

    if (dom.ctShareQrBtn) {
      dom.ctShareQrBtn.addEventListener("click", function () {
        var ctx = buildPart2ShareContext();
        if (!ctx) return;
        openShareModal(ctx, "link");
      });
    }

    if (dom.ctScanReplyBtn) {
      dom.ctScanReplyBtn.addEventListener("click", function () {
        var replyText = dom.ctReplyInput ? dom.ctReplyInput.value.trim() : "";
        if (!replyText) {
          showToast("Chưa có nội dung trả lời để hiển thị quét chữ");
          return;
        }
        var acVal = dom.ctAcInput ? dom.ctAcInput.value.trim() : "";
        openScanTextModal({
          title: "Quét trả lời" + (acVal ? " • " + acVal : ""),
          modes: [{ id: "reply", label: "Nội dung trả lời", text: replyText }]
        });
      });
    }

    if (dom.ctScanTextBtn) {
      dom.ctScanTextBtn.addEventListener("click", function () {
        var ctx = buildPart2ShareContext();
        if (!ctx) return;
        var woText = dom.ctWoInput ? dom.ctWoInput.value.trim() : "";
        var replyText = dom.ctReplyInput ? dom.ctReplyInput.value.trim() : "";
        var modes = [{ id: "all", label: "Toàn bộ", text: ctx.text }];
        if (replyText) modes.push({ id: "reply", label: "Chỉ Trả lời", text: replyText });
        if (woText) modes.push({ id: "wo", label: "Chỉ WO", text: woText });
        openScanTextModal({
          title: ctx.title || "Quét Task vào Ghi chú",
          modes: modes,
          defaultModeId: "all"
        });
      });
    }

    dom.ctResetBtn.addEventListener("click", function () {
      dom.createTaskForm.reset();
      state.woManualEdited = false;
      state.replyManualEdited = false;
      state.replyDetailManualEdited = false;
      state.docSuggestCollapsed = false;
      state.selectedDocCode = "";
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

  function openPart5ForChemicalCodes(codes) {
    var list = Array.isArray(codes) ? codes.filter(Boolean) : [String(codes || "").trim()].filter(Boolean);
    var queryStr = list.length > 1 ? list.join(" | ") : (list[0] || "");
    switchPart("part5");
    state.chemColumn = "all";
    state.chemFilterValue = "all";
    state.chemQuery = queryStr;
    state.chemPage = 1;
    if (dom.chemColumnSelect) dom.chemColumnSelect.value = "all";
    if (dom.chemFilterSelect) dom.chemFilterSelect.value = "all";
    if (dom.chemSearchInput) dom.chemSearchInput.value = queryStr;
    if (dom.chemClearSearchBtn) dom.chemClearSearchBtn.hidden = queryStr.length === 0;
    if (state.chemLoaded) {
      applyChemFilterAndRender();
    }
    scrollToTopSmooth();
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

  function fetchTabByGid(gid, forceRefresh, tabName) {
    if (window.google && window.google.script && window.google.script.run) {
      return new Promise(function (resolve, reject) {
        window.google.script.run
          .withSuccessHandler(resolve)
          .withFailureHandler(reject)
          .getSheetDataForClient(Boolean(forceRefresh), tabName || "", gid || "");
      });
    }

    var base = state.gasUrl || (Config.VERCEL_API_ENDPOINT || "/api/sheet");
    var sep = base.indexOf("?") === -1 ? "?" : "&";
    var url = base + sep + "action=all";
    if (gid) url += "&gid=" + encodeURIComponent(gid);
    if (tabName) url += "&tab=" + encodeURIComponent(tabName);
    if (forceRefresh) url += "&refresh=1";
    url += "&_t=" + Date.now();

    return fetchJsonWithRetry(url, { method: "GET", redirect: "follow" }, 28000, 3);
  }

  var CACHE_KEY_CONF = "sheetsearch_conf_cache_v2";

  function applyConfDataset(rawDataset) {
    state.confLoading = false;
    var norm = Engine.normalizeDataset(rawDataset);
    var rows = Array.isArray(norm.rows) ? norm.rows : [];
    var headers = Array.isArray(norm.headers) && norm.headers.length > 0
      ? norm.headers
      : (rows.length > 0 ? Object.keys(rows[0]).filter(function (k) { return k !== "_row"; }) : []);
    state.confHeaders = headers;
    state.confRows = rows;
    state.confUpdatedAt = norm.updatedAt || "";
    state.confLoaded = true;
    state.confError = "";

    if (state.acDropdownOpen) renderAcDropdown();
    if (state.confAcDropdownOpen) renderConfAcDropdown();
    refreshPart2Helpers();
    refreshPart3ConfHelpers();
    refreshPart4ConfView();
  }

  function loadConfData(forceRefresh) {
    if (state.confLoading) return Promise.resolve();
    state.confError = "";

    if (!state.gasUrl && (window.location.protocol === "file:" || state.apiMissing404)) {
      if (ConfSampleData) {
        applyConfDataset(ConfSampleData);
      }
      return Promise.resolve();
    }

    if (!forceRefresh) {
      // Kiểm tra cache ngắn hạn (5 phút) để mở lại trang là có ngay danh sách tàu bay
      try {
        var rawCached = sessionStorage.getItem(CACHE_KEY_CONF);
        if (rawCached) {
          var parsed = JSON.parse(rawCached);
          if (parsed && Date.now() - parsed.savedAt < 300000 && Array.isArray(parsed.rows)) {
            var cachedHeaders = Array.isArray(parsed.headers) && parsed.headers.length > 0
              ? parsed.headers
              : (parsed.rows.length > 0 ? Object.keys(parsed.rows[0]).filter(function (k) { return k !== "_row"; }) : []);
            state.confHeaders = cachedHeaders;
            state.confRows = parsed.rows;
            state.confUpdatedAt = parsed.updatedAt || "";
            state.confLoaded = true;
            state.confStaleAt = 0;
            updateNetworkStatusPill();
            if (state.acDropdownOpen) renderAcDropdown();
            refreshPart2Helpers();
            refreshPart3ConfHelpers();
            refreshPart4ConfView();
            return Promise.resolve();
          }
        }
      } catch (_e) { }

      return loadOfflineTabRecord("conf").then(function (rec) {
        if (rec && rec.data && OfflineStore && OfflineStore.isCacheFreshForShift(rec)) {
          state.confStaleAt = OfflineStore.needsBackgroundRevalidate(rec) ? rec.savedAt : 0;
          applyConfDataset(rec.data);
          updateNetworkStatusPill();
          if (state.isOnline && OfflineStore.needsBackgroundRevalidate(rec)) {
            return fetchConfRemote(false, true);
          }
          return;
        }
        return fetchConfRemote(false, false);
      });
    }

    return fetchConfRemote(Boolean(forceRefresh), false);

    function fetchConfRemote(isForce, isSilentBg) {
      if (!isSilentBg) {
        state.confLoading = true;
        renderConfNotice();
        if (state.activePart === "part4") renderConfSkeleton();
        if (state.acDropdownOpen) renderAcDropdown();
      }

      return fetchTabByGid(state.confGid, Boolean(isForce))
        .then(function (raw) {
          if (!raw || raw.ok === false) {
            throw new Error((raw && raw.error) || "Không thể đọc tab DATA CONF.");
          }
          var norm = Engine.normalizeDataset(raw);
          var savedAt = Date.now();
          state.confStaleAt = 0;
          try {
            sessionStorage.setItem(
              CACHE_KEY_CONF,
              JSON.stringify({
                savedAt: savedAt,
                headers: norm.headers || [],
                updatedAt: norm.updatedAt || "",
                rows: norm.rows || []
              })
            );
          } catch (_e) { }
          persistOfflineTabCache("conf", { savedAt: savedAt, gid: state.confGid, data: norm });
          applyConfDataset(norm);
          updateNetworkStatusPill();
          if (isForce) showToast("Đã làm mới dữ liệu DATA CONF");
        })
        .catch(function (err) {
          if (isSilentBg) return;
          return loadOfflineTabRecord("conf").then(function (staleRec) {
            if (staleRec && staleRec.data) {
              state.confStaleAt = staleRec.savedAt;
              state.confError = "";
              applyConfDataset(staleRec.data);
              updateNetworkStatusPill();
              return;
            }
            state.confLoading = false;
            state.confError = err && err.message ? err.message : "Lỗi tải tab DATA CONF.";
            if (state.acDropdownOpen) renderAcDropdown();
            refreshPart4ConfView();
          });
        });
    }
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

  function updateAcHighlight(opts, highlightIdx) {
    var idxVal = highlightIdx !== undefined ? highlightIdx : state.acHighlightIndex;
    for (var i = 0; i < opts.length; i++) {
      var active = i === idxVal;
      opts[i].classList.toggle("is-highlighted", active);
      if (active && opts[i].scrollIntoView) {
        opts[i].scrollIntoView({ block: "nearest" });
      }
    }
  }

  function renderConfAcDropdownList(opts) {
    var inputEl = opts.inputEl;
    var dropdownEl = opts.dropdownEl;
    if (!dropdownEl || !inputEl) return;
    dropdownEl.innerHTML = "";
    dropdownEl.hidden = false;

    if (state.confLoading && state.confRows.length === 0) {
      var loadingEl = document.createElement("div");
      loadingEl.className = "ac-dropdown-status";
      loadingEl.textContent = "Đang tải danh sách tàu bay...";
      dropdownEl.appendChild(loadingEl);
      return;
    }

    var matches = Engine.filterAircraftOptions(state.confRows, inputEl.value, 15);
    if (matches.length === 0) {
      if (inputEl.value.trim()) {
        var emptyEl = document.createElement("div");
        emptyEl.className = "ac-dropdown-status";
        emptyEl.textContent = opts.emptyText || "Không thấy trong DATA CONF — bạn vẫn có thể tự nhập tàu này.";
        dropdownEl.appendChild(emptyEl);
      } else {
        dropdownEl.hidden = true;
      }
      return;
    }

    matches.forEach(function (r, idx) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "ac-option" + (idx === opts.highlightIndex ? " is-highlighted" : "");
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
        opts.onSelect(acCode, r);
      });

      dropdownEl.appendChild(btn);
    });
  }

  function renderAcDropdown() {
    renderConfAcDropdownList({
      inputEl: dom.ctAcInput,
      dropdownEl: dom.ctAcDropdown,
      highlightIndex: state.acHighlightIndex,
      emptyText: "Không thấy trong DATA CONF — bạn vẫn có thể tự nhập tàu này.",
      onSelect: function (acCode) {
        dom.ctAcInput.value = acCode;
        closeAcDropdown();
        refreshPart2Helpers();
        dom.ctLocationInput.focus();
      }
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
    var rawDocFilter = dom.ctDocInput.value.trim();
    var docFilter = (state.selectedDocCode && rawDocFilter === state.selectedDocCode) ? "" : rawDocFilter;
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

    var selectedIdx = -1;
    if (state.selectedDocCode && suggestions.length > 0) {
      var selNorm = Engine.normalizeVietnamese(state.selectedDocCode);
      for (var si = 0; si < suggestions.length; si++) {
        if (Engine.normalizeVietnamese(suggestions[si].code) === selNorm) {
          selectedIdx = si;
          break;
        }
      }
    }
    var isCollapsed = Boolean(state.docSuggestCollapsed && selectedIdx !== -1);

    var suggestTitleEl = dom.ctSuggestBox.querySelector(".suggest-title");
    if (suggestTitleEl) {
      var scopeLabel = detectedType || resolvedAc;
      if (isCollapsed) {
        suggestTitleEl.textContent = "Đã chọn Tài liệu từ gợi ý:";
      } else {
        suggestTitleEl.textContent = scopeLabel
          ? "Gợi ý Tài liệu & CMM cho " + scopeLabel + " (bấm để điền):"
          : "Gợi ý Tài liệu & CMM phù hợp (bấm để điền):";
      }
    }

    if (dom.ctSuggestToggleBtn) {
      if (suggestions.length > 1 && selectedIdx !== -1) {
        dom.ctSuggestToggleBtn.hidden = false;
        dom.ctSuggestToggleBtn.textContent = isCollapsed
          ? "Xem gợi ý khác (" + (suggestions.length - 1) + ")"
          : "Thu gọn gợi ý";
      } else {
        dom.ctSuggestToggleBtn.hidden = true;
      }
    }

    var displayItems = isCollapsed ? [suggestions[selectedIdx]] : suggestions;

    dom.ctSuggestList.innerHTML = "";
    if (displayItems.length > 0) {
      dom.ctSuggestBox.hidden = false;
      displayItems.forEach(function (item) {
        var isSelected = Boolean(
          state.selectedDocCode &&
          Engine.normalizeVietnamese(item.code) === Engine.normalizeVietnamese(state.selectedDocCode)
        );
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "suggest-item" + (isSelected ? " is-selected" : "");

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

        if (isSelected) {
          var pickedBadge = document.createElement("span");
          pickedBadge.className = "suggest-badge";
          pickedBadge.textContent = "Đang chọn";
          topRow.appendChild(pickedBadge);
        }

        var descEl = document.createElement("span");
        descEl.className = "suggest-item-desc";
        descEl.textContent = item.label || "";

        btn.appendChild(topRow);
        btn.appendChild(descEl);
        btn.addEventListener("click", function () {
          dom.ctDocInput.value = item.code || "";
          state.selectedDocCode = item.code || "";
          state.docSuggestCollapsed = true;
          applyAutoReplyIfAllowed(false);
          scheduleSavePart2Draft();
          refreshPart2Helpers();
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

  function applyCtDataset(norm, isStale) {
    if (Array.isArray(norm.headers) && norm.headers.length > 0) {
      state.ctHeaders = norm.headers;
    }
    state.ctRows = Array.isArray(norm.rows) ? norm.rows : [];
    state.ctLoaded = true;
    if (!isStale) state.ctStaleAt = 0;
    renderAllCtSuggestionChips();
    populateCreatedTaskFilters();
    renderCreatedTasksList();
    renderDuplicateWarning();
    updateNetworkStatusPill();
  }

  function loadCreatTaskData(forceRefresh) {
    if (state.ctLoading) return Promise.resolve();

    if (!forceRefresh && !state.ctLoaded) {
      return loadOfflineTabRecord("ct").then(function (rec) {
        if (rec && rec.data && OfflineStore && OfflineStore.isCacheFreshForShift(rec)) {
          state.ctStaleAt = OfflineStore.needsBackgroundRevalidate(rec) ? rec.savedAt : 0;
          applyCtDataset(rec.data, state.ctStaleAt > 0);
          if (state.isOnline && OfflineStore.needsBackgroundRevalidate(rec)) {
            return fetchCtRemote(false, true);
          }
          return;
        }
        return fetchCtRemote(false, false);
      });
    }

    return fetchCtRemote(Boolean(forceRefresh), false);

    function fetchCtRemote(isForce, isSilentBg) {
      if (!isSilentBg) {
        state.ctLoading = true;
        dom.ctRefreshBtn.disabled = true;
        dom.ctListContainer.setAttribute("aria-busy", "true");
        dom.ctNoticeBanner.hidden = true;
      }

      return fetchTabByGid(state.creatTaskGid, Boolean(isForce))
        .then(function (raw) {
          state.ctLoading = false;
          dom.ctRefreshBtn.disabled = false;
          dom.ctListContainer.setAttribute("aria-busy", "false");
          if (!raw || raw.ok === false) {
            throw new Error((raw && raw.error) || "Không thể tải danh sách creat task.");
          }
          var norm = Engine.normalizeDataset(raw);
          persistOfflineTabCache("ct", { savedAt: Date.now(), gid: state.creatTaskGid, data: norm });
          applyCtDataset(norm, false);
          if (isForce) showToast("Đã cập nhật danh sách creat task");
        })
        .catch(function (err) {
          state.ctLoading = false;
          dom.ctRefreshBtn.disabled = false;
          dom.ctListContainer.setAttribute("aria-busy", "false");
          if (isSilentBg) return;
          return loadOfflineTabRecord("ct").then(function (staleRec) {
            if (staleRec && staleRec.data) {
              state.ctStaleAt = staleRec.savedAt;
              applyCtDataset(staleRec.data, true);
              dom.ctNoticeBanner.hidden = false;
              dom.ctNoticeBanner.classList.remove("is-error");
              dom.ctNoticeText.textContent =
                "Mạng yếu/mất kết nối — đang xem danh sách creat task đã lưu lúc " + formatCacheTime(staleRec.savedAt) + ".";
              return;
            }
            dom.ctNoticeBanner.hidden = false;
            dom.ctNoticeBanner.classList.add("is-error");
            dom.ctNoticeText.textContent =
              "Chưa tải được tab 'creat task': " + (err && err.message ? err.message : "Lỗi kết nối");
            renderCreatedTasksList();
          });
        });
    }
  }

  function finishPart2FormAfterAccept(payload) {
    recordLocalCtHistory({
      workTypes: payload["Loại công việc"],
      locations: payload["Vị trí"],
      items: dom.ctWoItemInput.value,
      conditions: dom.ctWoCondInput.value,
      replyDetails: dom.ctReplyDetailInput.value,
      revs: dom.ctRevInput.value
    });
    clearPart2DraftStorage();
    dom.createTaskForm.reset();
    state.woManualEdited = false;
    state.replyManualEdited = false;
    state.replyDetailManualEdited = false;
    state.docSuggestCollapsed = false;
    state.selectedDocCode = "";
    renderAllCtSuggestionChips();
    refreshPart2Helpers();
  }

  function queueTaskForOfflineSync(payload) {
    if (!OfflineStore || !OfflineStore.enqueueOutboxItem) {
      return Promise.reject(new Error("Trình duyệt không hỗ trợ hàng đợi offline."));
    }
    return OfflineStore.enqueueOutboxItem(payload).then(function (res) {
      state.outboxItems = res.list;
      finishPart2FormAfterAccept(payload);
      renderOutboxCard();
      dom.ctNoticeBanner.hidden = false;
      dom.ctNoticeBanner.classList.remove("is-error");
      dom.ctNoticeText.textContent =
        "Mạng yếu/mất kết nối — Task cho " + payload["AC"] + " đã được lưu vào Hàng đợi trên máy và sẽ tự gửi lên Sheet khi có mạng.";
      showToast("Đã lưu vào Hàng đợi chờ gửi khi có sóng");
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

    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      queueTaskForOfflineSync(payload).catch(function () {
        showToast("Thiết bị đang Offline — không thể lưu task lúc này");
      });
      return;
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
        try {
          sessionStorage.removeItem(CACHE_KEY_DATA);
        } catch (_e) { }
        persistOfflineTabCache("ct", {
          savedAt: Date.now(),
          gid: state.creatTaskGid,
          data: { ok: true, headers: state.ctHeaders, rows: state.ctRows }
        });

        finishPart2FormAfterAccept(payload);
        populateCreatedTaskFilters();
        renderCreatedTasksList();
        showToast("Đã lưu Task mới vào bảng 'creat task'");
      })
      .catch(function (err) {
        state.ctSubmitting = false;
        dom.ctSubmitBtn.disabled = false;
        if (isTransientNetworkError(err)) {
          queueTaskForOfflineSync(payload).catch(function () {
            dom.ctNoticeBanner.hidden = false;
            dom.ctNoticeBanner.classList.add("is-error");
            dom.ctNoticeText.textContent = err && err.message ? err.message : "Lỗi khi lưu task.";
            showToast("Lưu thất bại — kiểm tra thông báo phía trên");
          });
          return;
        }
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
    var contentType = state.gasUrl ? "text/plain;charset=utf-8" : "application/json";
    return fetchWithTimeout(
      endpoint,
      {
        method: "POST",
        redirect: "follow",
        headers: { "Content-Type": contentType },
        body: JSON.stringify({
          action: "createTask",
          gid: state.creatTaskGid,
          data: payload
        })
      },
      28000
    ).then(function (res) {
      return res.text().then(function (txt) {
        var data = null;
        try {
          data = JSON.parse(txt);
        } catch (_e) { }
        if (!res.ok && (!data || data.ok === false)) {
          var httpErr = new Error((data && data.error) || "Máy chủ trả về mã " + res.status);
          httpErr.status = res.status;
          throw httpErr;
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

  /* =========================================================
     PHẦN 3: TRA CỨU P/N (DATA PN)
     ========================================================= */

  var pnDebounceTimer = null;

  function bindPart3Events() {
    if (!dom.pnSearchInput) return;

    dom.pnSearchInput.addEventListener("input", function () {
      var val = dom.pnSearchInput.value;
      dom.pnClearSearchBtn.hidden = val.length === 0;
      clearTimeout(pnDebounceTimer);
      pnDebounceTimer = setTimeout(function () {
        state.pnQuery = val;
        state.pnPage = 1;
        applyPnFilterAndRender();
      }, 150);
    });

    dom.pnClearSearchBtn.addEventListener("click", function () {
      clearPnSearch();
      dom.pnSearchInput.focus();
    });

    dom.pnColumnSelect.addEventListener("change", function () {
      state.pnColumn = dom.pnColumnSelect.value;
      state.pnPage = 1;
      applyPnFilterAndRender();
    });

    if (dom.pnFleetSelect) {
      dom.pnFleetSelect.addEventListener("change", function () {
        state.pnFilterValue = dom.pnFleetSelect.value || "all";
        state.pnPage = 1;
        applyPnFilterAndRender();
      });
    }

    if (dom.pnCategorySelect) {
      dom.pnCategorySelect.addEventListener("change", function () {
        state.pnCategoryValue = dom.pnCategorySelect.value;
        state.pnPage = 1;
        applyPnFilterAndRender();
      });
    }

    if (dom.pnResetFiltersBtn) {
      dom.pnResetFiltersBtn.addEventListener("click", function () {
        resetAllPnFilters();
      });
    }

    dom.pnRefreshBtn.addEventListener("click", function () {
      loadPnData(true);
    });

    dom.pnPrevPageBtn.addEventListener("click", function () {
      if (state.pnPage > 1) {
        state.pnPage -= 1;
        renderPnResults();
        scrollToTopSmooth();
      }
    });

    dom.pnNextPageBtn.addEventListener("click", function () {
      state.pnPage += 1;
      renderPnResults();
      scrollToTopSmooth();
    });
  }

  function clearPnSearch() {
    dom.pnSearchInput.value = "";
    dom.pnClearSearchBtn.hidden = true;
    state.pnQuery = "";
    state.pnPage = 1;
    applyPnFilterAndRender();
  }

  function detectPnTabFromAvailableTabs(tabs) {
    if (!Array.isArray(tabs) || tabs.length === 0) return null;
    var exactTarget = Engine.normalizeVietnamese(Config.DATA_PN_TAB || "search pn").replace(/\s+/g, " ");
    var found = null;
    for (var i = 0; i < tabs.length; i++) {
      var t = tabs[i];
      if (!t || !t.name) continue;
      var normName = Engine.normalizeVietnamese(t.name).replace(/\s+/g, " ");
      if (normName === exactTarget || normName.replace(/\s+/g, "") === exactTarget.replace(/\s+/g, "")) {
        found = t;
        break;
      }
    }
    if (!found) {
      for (var j = 0; j < tabs.length; j++) {
        var t2 = tabs[j];
        if (!t2 || !t2.name) continue;
        var norm2 = Engine.normalizeVietnamese(t2.name);
        if (norm2.indexOf("search") !== -1 && norm2.indexOf("pn") !== -1) {
          found = t2;
          break;
        }
      }
    }
    if (found) {
      if (!Config.DATA_PN_GID && found.gid) {
        state.pnGid = String(found.gid);
      }
      state.pnTabTarget = found.name;
    }
    return found;
  }

  function refreshPart3ConfHelpers() {
    if (state.pnLoaded) {
      populatePnFleetSelect();
      applyPnFilterAndRender();
    }
  }

  function resetAllPnFilters() {
    state.pnQuery = "";
    state.pnColumn = "all";
    state.pnFilterValue = "all";
    state.pnCategoryValue = "all";
    state.pnPage = 1;
    if (dom.pnSearchInput) dom.pnSearchInput.value = "";
    if (dom.pnClearSearchBtn) dom.pnClearSearchBtn.hidden = true;
    if (dom.pnColumnSelect) dom.pnColumnSelect.value = "all";
    if (dom.pnFleetSelect) dom.pnFleetSelect.value = "all";
    if (dom.pnCategorySelect) dom.pnCategorySelect.value = "all";
    applyPnFilterAndRender();
  }

  function ensurePart3DataLoaded() {
    if (!state.confLoaded && !state.confLoading) {
      loadConfData();
    }
    if (!state.pnLoaded && !state.pnLoading) {
      loadPnData(false);
    } else if (state.pnLoaded) {
      renderPnNotice();
      applyPnFilterAndRender();
    }
  }

  function applyPnDataset(rawDataset) {
    state.pnLoading = false;
    var norm = Engine.normalizeDataset(rawDataset);
    state.pnTabName = norm.tabName || state.pnTabTarget || "search pn";
    if (norm.gid) state.pnGid = String(norm.gid);
    state.pnHeaders = Array.isArray(norm.headers) ? norm.headers : [];
    state.pnRows = Array.isArray(norm.rows) ? norm.rows : [];
    state.pnUpdatedAt = norm.updatedAt || "";
    state.pnLoaded = true;
    state.pnError = "";

    populatePnColumnOptions();
    populatePnFleetSelect();
    populatePnCategoryFilter();
    renderPnNotice();
    applyPnFilterAndRender();
  }

  function loadPnData(forceRefresh) {
    if (state.pnLoading) return Promise.resolve();
    state.pnError = "";

    if (!state.gasUrl && (window.location.protocol === "file:" || state.apiMissing404)) {
      if (PnSampleData) {
        applyPnDataset(PnSampleData);
      }
      return Promise.resolve();
    }

    if (!forceRefresh) {
      try {
        var rawCached = sessionStorage.getItem(CACHE_KEY_PN);
        if (rawCached) {
          var parsed = JSON.parse(rawCached);
          if (parsed && Date.now() - parsed.savedAt < 300000 && parsed.data) {
            state.pnStaleAt = 0;
            applyPnDataset(parsed.data);
            updateNetworkStatusPill();
            return Promise.resolve();
          }
        }
      } catch (_e) { }

      return loadOfflineTabRecord("pn").then(function (rec) {
        if (rec && rec.data && OfflineStore && OfflineStore.isCacheFreshForShift(rec)) {
          state.pnStaleAt = OfflineStore.needsBackgroundRevalidate(rec) ? rec.savedAt : 0;
          applyPnDataset(rec.data);
          updateNetworkStatusPill();
          if (state.isOnline && OfflineStore.needsBackgroundRevalidate(rec)) {
            return fetchPnRemote(false, true);
          }
          return;
        }
        return fetchPnRemote(false, false);
      });
    }

    return fetchPnRemote(Boolean(forceRefresh), false);

    function fetchPnRemote(isForce, isSilentBg) {
      if (!isSilentBg) {
        state.pnLoading = true;
        renderPnNotice();
        if (state.activePart === "part3") {
          renderPnSkeleton();
        }
      }

      var targetGid = state.pnGid || "";
      var targetTab = state.pnTabTarget || "search pn";

      return fetchTabByGid(targetGid, Boolean(isForce), targetTab)
        .then(function (raw) {
          if (!raw || raw.ok === false) {
            throw new Error((raw && raw.error) || "Không thể đọc tab search pn.");
          }
          var discovered = Array.isArray(raw.availableTabs)
            ? detectPnTabFromAvailableTabs(raw.availableTabs)
            : null;
          var normTab = Engine.normalizeVietnamese(raw.tabName || "");
          var requestedNorm = Engine.normalizeVietnamese(targetTab);
          if (!targetGid && normTab && normTab !== requestedNorm && (normTab.indexOf("search") === -1 || normTab.indexOf("pn") === -1)) {
            if (discovered && discovered.gid) {
              return fetchTabByGid(discovered.gid, Boolean(isForce), discovered.name).then(function (retryRaw) {
                if (!retryRaw || retryRaw.ok === false) {
                  throw new Error((retryRaw && retryRaw.error) || "Không thể đọc tab search pn.");
                }
                var sAt = Date.now();
                state.pnStaleAt = 0;
                try {
                  sessionStorage.setItem(CACHE_KEY_PN, JSON.stringify({ savedAt: sAt, data: retryRaw }));
                } catch (_e) { }
                persistOfflineTabCache("pn", { savedAt: sAt, gid: discovered.gid, tabName: discovered.name, data: retryRaw });
                applyPnDataset(retryRaw);
                updateNetworkStatusPill();
                if (isForce) showToast("Đã làm mới dữ liệu search pn");
              });
            }
            throw new Error("Không tìm thấy tab 'search pn' trong Google Sheet. Hãy kiểm tra đúng tên tab search pn.");
          }
          var savedAt = Date.now();
          state.pnStaleAt = 0;
          try {
            sessionStorage.setItem(CACHE_KEY_PN, JSON.stringify({ savedAt: savedAt, data: raw }));
          } catch (_e) { }
          persistOfflineTabCache("pn", { savedAt: savedAt, gid: targetGid, tabName: targetTab, data: raw });
          applyPnDataset(raw);
          updateNetworkStatusPill();
          if (isForce) showToast("Đã làm mới dữ liệu search pn");
        })
        .catch(function (err) {
          if (isSilentBg) return;
          return loadOfflineTabRecord("pn").then(function (staleRec) {
            if (staleRec && staleRec.data) {
              state.pnStaleAt = staleRec.savedAt;
              state.pnError = "";
              applyPnDataset(staleRec.data);
              updateNetworkStatusPill();
              return;
            }
            state.pnLoading = false;
            state.pnError = err && err.message ? err.message : "Lỗi tải tab search pn.";
            renderPnNotice();
            renderPnResults();
          });
        });
    }
  }

  function isPnTableHiddenColumn(colName) {
    if (isHiddenColumn(colName)) return true;
    var norm = Engine.normalizeVietnamese(colName).replace(/\s+/g, " ").trim();
    var compact = norm.replace(/[^a-z0-9]/g, "");
    if (compact === "docref" || compact === "documentref") return true;
    if (
      norm.indexOf("issue seat cover") !== -1 ||
      compact.indexOf("issueseatcover") !== -1 ||
      norm.indexOf("issue seat") === 0
    ) {
      return true;
    }
    return false;
  }

  function getPnDisplayHeaders() {
    return state.pnHeaders.filter(function (h) {
      return !isHiddenColumn(h);
    });
  }

  function getPnTableHeaders() {
    return state.pnHeaders.filter(function (h) {
      return !isPnTableHiddenColumn(h);
    });
  }

  function populatePnColumnOptions() {
    if (!dom.pnColumnSelect) return;
    var visibleHeaders = getPnTableHeaders();
    var prevCol = state.pnColumn;
    dom.pnColumnSelect.innerHTML = "";

    var allOpt = document.createElement("option");
    allOpt.value = "all";
    allOpt.textContent = "Tất cả các cột (" + visibleHeaders.length + ")";
    dom.pnColumnSelect.appendChild(allOpt);

    visibleHeaders.forEach(function (header) {
      var opt = document.createElement("option");
      opt.value = header;
      opt.textContent = header;
      dom.pnColumnSelect.appendChild(opt);
    });

    if (prevCol === "all" || visibleHeaders.indexOf(prevCol) !== -1) {
      dom.pnColumnSelect.value = prevCol;
    } else {
      state.pnColumn = "all";
      dom.pnColumnSelect.value = "all";
    }
  }

  function detectPnFilterColumn(visibleHeaders) {
    var priority = [
      "A/C type",
      "AC type",
      "TYPE A/C",
      "TYPE AC",
      "TYP A/C",
      "TYP AC",
      "A/C",
      "AC",
      "Dòng tàu bay",
      "Loại tàu bay",
      "MODEL"
    ];
    for (var p = 0; p < priority.length; p++) {
      var targetCompact = Engine.normalizeVietnamese(priority[p]).replace(/[^a-z0-9]/g, "");
      for (var i = 0; i < visibleHeaders.length; i++) {
        var hdrCompact = Engine.normalizeVietnamese(visibleHeaders[i]).replace(/[^a-z0-9]/g, "");
        if (hdrCompact === targetCompact) {
          return visibleHeaders[i];
        }
      }
    }
    return "";
  }

  function detectPnCategoryColumn(visibleHeaders, acCol) {
    var priority = ["Type", "Loại", "CAT", "TYPE2", "ATA", "SYSTEM", "GROUP", "NHÓM", "TÀI LIỆU", "Funtion", "Function"];
    for (var p = 0; p < priority.length; p++) {
      var targetCompact = Engine.normalizeVietnamese(priority[p]).replace(/[^a-z0-9]/g, "");
      for (var i = 0; i < visibleHeaders.length; i++) {
        var h = visibleHeaders[i];
        if (h === acCol) continue;
        var hdrCompact = Engine.normalizeVietnamese(h).replace(/[^a-z0-9]/g, "");
        if (hdrCompact === targetCompact) {
          return h;
        }
      }
    }
    return "";
  }

  function getPnUniqueValues(colName) {
    if (!colName) return [];
    var seen = {};
    var values = [];
    state.pnRows.forEach(function (row) {
      var v = String(row[colName] || "").trim();
      if (v && !seen[v.toUpperCase()]) {
        seen[v.toUpperCase()] = true;
        values.push(v);
      }
    });
    return values;
  }

  function populatePnCategoryFilter() {
    if (!dom.pnCategoryFilterWrap || !dom.pnCategorySelect) return;
    var visibleHeaders = getPnDisplayHeaders();
    var acCol = detectPnFilterColumn(visibleHeaders);
    var catCol = detectPnCategoryColumn(visibleHeaders, acCol);
    state.pnCategoryCol = catCol;

    var values = getPnUniqueValues(catCol);
    if (!catCol || values.length === 0) {
      state.pnCategoryCol = "";
      state.pnCategoryValue = "all";
      dom.pnCategoryFilterWrap.hidden = true;
      return;
    }

    dom.pnCategoryFilterWrap.hidden = false;
    if (dom.pnCategoryLabel) {
      dom.pnCategoryLabel.textContent = "Lọc theo " + catCol;
    }
    dom.pnCategorySelect.innerHTML = "";
    var allOpt = document.createElement("option");
    allOpt.value = "all";
    allOpt.textContent = "Tất cả (" + catCol + ")";
    dom.pnCategorySelect.appendChild(allOpt);

    values.forEach(function (val) {
      var opt = document.createElement("option");
      opt.value = val;
      opt.textContent = val;
      dom.pnCategorySelect.appendChild(opt);
    });

    if (values.indexOf(state.pnCategoryValue) === -1) {
      state.pnCategoryValue = "all";
    }
    dom.pnCategorySelect.value = state.pnCategoryValue;
  }

  function collectPnFleetValues(filterCol) {
    var seen = {};
    var values = [];
    function addVal(raw) {
      var v = String(raw || "").trim();
      if (!v) return;
      var k = v.toUpperCase();
      if (!seen[k]) {
        seen[k] = true;
        values.push(v);
      }
    }
    if (filterCol) {
      state.pnRows.forEach(function (row) {
        addVal(row[filterCol]);
      });
    }
    // Chỉ bổ sung từ DATA CONF nếu bảng DATA PN chưa có giá trị dòng máy bay riêng
    if (values.length === 0) {
      state.confRows.forEach(function (r) {
        var t = Engine.getConfAcType ? Engine.getConfAcType(r) : "";
        if (t) addVal(t);
      });
    }
    return values;
  }

  function populatePnFleetSelect() {
    if (!dom.pnFleetSelect || !dom.pnFleetFilterWrap) return;
    var visibleHeaders = getPnDisplayHeaders();
    var filterCol = detectPnFilterColumn(visibleHeaders);
    state.pnFilterCol = filterCol;

    var values = collectPnFleetValues(filterCol);
    dom.pnFleetSelect.innerHTML = "";

    if (values.length === 0) {
      state.pnFilterValue = "all";
      dom.pnFleetFilterWrap.hidden = true;
      return;
    }

    dom.pnFleetFilterWrap.hidden = false;
    if (dom.pnFleetLabel) {
      dom.pnFleetLabel.textContent = filterCol ? "Lọc theo " + filterCol : "Lọc theo dòng máy bay";
    }
    var allOpt = document.createElement("option");
    allOpt.value = "all";
    allOpt.textContent = filterCol ? "Tất cả (" + filterCol + ")" : "Tất cả dòng máy bay";
    dom.pnFleetSelect.appendChild(allOpt);

    values.forEach(function (val) {
      var opt = document.createElement("option");
      opt.value = val;
      opt.textContent = val;
      dom.pnFleetSelect.appendChild(opt);
    });

    if (values.indexOf(state.pnFilterValue) === -1) {
      state.pnFilterValue = "all";
    }
    dom.pnFleetSelect.value = state.pnFilterValue;
  }

  function applyPnFilterAndRender() {
    var visibleHeaders = getPnDisplayHeaders();
    var baseRows = state.pnRows;

    if (state.pnFilterValue !== "all") {
      if (state.pnFilterCol) {
        var normSelFleet = Engine.normalizeVietnamese(state.pnFilterValue);
        baseRows = baseRows.filter(function (row) {
          return Engine.normalizeVietnamese(row[state.pnFilterCol]) === normSelFleet;
        });
      } else if (Engine.filterPnRowsByAircraft) {
        baseRows = Engine.filterPnRowsByAircraft(baseRows, visibleHeaders, state.pnFilterValue, "");
      }
    }

    if (state.pnCategoryCol && state.pnCategoryValue !== "all") {
      var normSelCat = Engine.normalizeVietnamese(state.pnCategoryValue);
      baseRows = baseRows.filter(function (row) {
        return Engine.normalizeVietnamese(row[state.pnCategoryCol]) === normSelCat;
      });
    }

    state.pnFilteredRows = Engine.filterRows(baseRows, visibleHeaders, state.pnQuery, state.pnColumn);

    if (dom.pnResetFiltersWrap) {
      var hasAnyFilter =
        Boolean(state.pnQuery.trim()) ||
        state.pnColumn !== "all" ||
        state.pnFilterValue !== "all" ||
        state.pnCategoryValue !== "all";
      dom.pnResetFiltersWrap.hidden = !hasAnyFilter;
    }

    renderPnResults();
  }

  function renderPnNotice() {
    if (!dom.pnNoticeBanner) return;
    if (state.pnError) {
      dom.pnNoticeBanner.hidden = false;
      dom.pnNoticeBanner.classList.add("is-error");
      dom.pnNoticeText.innerHTML = "";
      var strong = document.createElement("strong");
      strong.textContent = "Lỗi tải search pn: ";
      dom.pnNoticeText.appendChild(strong);
      dom.pnNoticeText.appendChild(document.createTextNode(state.pnError));
      dom.pnNoticeActionBtn.textContent = "Thử lại";
      dom.pnNoticeActionBtn.onclick = function () {
        loadPnData(true);
      };
      return;
    }

    if (state.pnStaleAt) {
      dom.pnNoticeBanner.hidden = false;
      dom.pnNoticeBanner.classList.remove("is-error");
      dom.pnNoticeText.textContent =
        "Mạng yếu/mất kết nối — đang tra P/N từ bản lưu trên máy lúc " + formatCacheTime(state.pnStaleAt) + ".";
      dom.pnNoticeActionBtn.textContent = "Làm mới PN";
      dom.pnNoticeActionBtn.onclick = function () {
        loadPnData(true);
      };
      return;
    }

    dom.pnNoticeBanner.hidden = true;
    dom.pnNoticeBanner.classList.remove("is-error");
  }

  function renderPnSkeleton() {
    if (!dom.pnResultsContainer) return;
    dom.pnResultsContainer.setAttribute("aria-busy", "true");
    dom.pnResultsContainer.innerHTML = "";
    var grid = document.createElement("div");
    grid.className = "skeleton-grid";
    for (var i = 0; i < 6; i++) {
      var sk = document.createElement("div");
      sk.className = "skeleton-card";
      grid.appendChild(sk);
    }
    dom.pnResultsContainer.appendChild(grid);
  }

  function isPnCodeHeader(h) {
    var compact = Engine.normalizeVietnamese(h).replace(/[^a-z0-9]/g, "");
    return compact === "pn" || compact === "partno" || compact === "partnumber" || /^altpn/.test(compact) || /\b(p\/?n|part|ipc|cmm|amm|dmc|task|ref)\b/i.test(h);
  }

  function isPnPrimaryHeader(h) {
    var compact = Engine.normalizeVietnamese(h).replace(/[^a-z0-9]/g, "");
    return compact === "pn" || compact === "partno" || compact === "partnumber";
  }

  function isPnContentHeader(h) {
    var norm = Engine.normalizeVietnamese(h);
    return /(desc|content|ten|name|mo ta|noi dung|vat tu|item|note|ghi chu|remark)/i.test(norm);
  }

  function isPnCompactHeader(h) {
    var compact = Engine.normalizeVietnamese(h).replace(/[^a-z0-9]/g, "");
    return compact === "ac" || compact === "actype" || compact === "type" || compact === "qty" || compact === "unit" || compact === "dvt" || compact === "ata" || compact === "cat" || compact === "rev";
  }

  function getPnMobileVisibleSet(visibleHeaders) {
    var keep = {};
    if (visibleHeaders.length <= 3) {
      visibleHeaders.forEach(function (h) { keep[h] = true; });
      return keep;
    }

    var picked = [];
    function pickFirst(predicate) {
      for (var i = 0; i < visibleHeaders.length; i++) {
        var h = visibleHeaders[i];
        if (!keep[h] && predicate(h)) {
          keep[h] = true;
          picked.push(h);
          return true;
        }
      }
      return false;
    }

    // Ưu tiên hiển thị trên điện thoại: Mã P/N, Mô tả/Tên, và A/C type (hoặc Type)
    pickFirst(isPnPrimaryHeader) || pickFirst(isPnCodeHeader);
    pickFirst(isPnContentHeader);
    pickFirst(function (h) {
      var c = Engine.normalizeVietnamese(h).replace(/[^a-z0-9]/g, "");
      return c === "actype" || c === "ac" || c === "typeac" || c === "typac";
    }) || pickFirst(isPnCodeHeader) || pickFirst(isPnContentHeader);

    for (var i = 0; i < visibleHeaders.length && picked.length < 3; i++) {
      if (!keep[visibleHeaders[i]]) {
        keep[visibleHeaders[i]] = true;
        picked.push(visibleHeaders[i]);
      }
    }
    return keep;
  }

  function renderPnResults() {
    if (!dom.pnResultsContainer) return;
    dom.pnResultsContainer.setAttribute("aria-busy", "false");

    if (state.pnLoading && state.pnRows.length === 0) {
      renderPnSkeleton();
      return;
    }

    var pageData = Engine.paginateRows(state.pnFilteredRows, state.pnPage, state.pageSize);
    state.pnPage = pageData.page;

    dom.pnResultsCount.textContent =
      pageData.total === state.pnRows.length
        ? pageData.total + " dòng P/N"
        : pageData.total + " / " + state.pnRows.length + " dòng P/N";

    dom.pnUpdatedAt.textContent = state.pnUpdatedAt
      ? "• Đồng bộ " + new Date(state.pnUpdatedAt).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })
      : "";

    dom.pnResultsContainer.innerHTML = "";

    if (pageData.total === 0) {
      var box = document.createElement("div");
      box.className = "state-box";
      box.innerHTML =
        '<div class="state-icon" aria-hidden="true">' +
        '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
        '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/><path d="M8 11h6"/>' +
        "</svg></div>";

      var title = document.createElement("h2");
      title.className = "state-title";
      title.textContent = state.pnQuery
        ? 'Không tìm thấy P/N phù hợp cho "' + state.pnQuery + '"'
        : "Chưa có dữ liệu search pn phù hợp";
      box.appendChild(title);

      var desc = document.createElement("p");
      desc.className = "state-desc";
      desc.textContent = state.pnError
        ? state.pnError
        : "Thử nhập từ khóa khác, chọn 'Tất cả các cột' hoặc bấm Làm mới PN.";
      box.appendChild(desc);

      if (
        state.pnQuery ||
        state.pnColumn !== "all" ||
        state.pnFilterValue !== "all" ||
        state.pnCategoryValue !== "all"
      ) {
        var resetBtn = document.createElement("button");
        resetBtn.type = "button";
        resetBtn.className = "btn btn-primary";
        resetBtn.textContent = "Đặt lại bộ lọc PN";
        resetBtn.addEventListener("click", function () {
          resetAllPnFilters();
          dom.pnSearchInput.focus();
        });
        box.appendChild(resetBtn);
      }

      dom.pnResultsContainer.appendChild(box);
      dom.pnPaginationNav.hidden = true;
      return;
    }

    var visibleHeaders = getPnTableHeaders();
    var mobileKeep = getPnMobileVisibleSet(visibleHeaders);

    var wrap = document.createElement("div");
    wrap.className = "table-wrap";

    var table = document.createElement("table");
    table.className = "data-table";

    var thead = document.createElement("thead");
    var headerRow = document.createElement("tr");
    visibleHeaders.forEach(function (h) {
      var th = document.createElement("th");
      th.scope = "col";
      th.textContent = h;
      if (isPnContentHeader(h)) {
        th.className = "col-content";
      } else if (isPnCodeHeader(h)) {
        th.className = "col-task";
      } else if (isPnCompactHeader(h)) {
        th.className = "cell-compact";
      }
      if (!mobileKeep[h]) {
        th.classList.add("hide-on-mobile");
      }
      headerRow.appendChild(th);
    });
    thead.appendChild(headerRow);
    table.appendChild(thead);

    var tbody = document.createElement("tbody");
    pageData.items.forEach(function (row) {
      var tr = document.createElement("tr");
      tr.tabIndex = 0;
      tr.setAttribute("role", "button");
      tr.addEventListener("click", function () {
        openDetailModal(row, state.pnHeaders);
      });
      tr.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openDetailModal(row, state.pnHeaders);
        }
      });

      visibleHeaders.forEach(function (h) {
        var td = document.createElement("td");
        var cellText = row[h] || "—";

        if (isPnContentHeader(h)) {
          td.className = "col-content";
          td.title = cellText;
          var clampDiv = document.createElement("div");
          clampDiv.className = "cell-content-clamp";
          appendHighlightedText(clampDiv, cellText, state.pnQuery);
          td.appendChild(clampDiv);
        } else {
          if (isPnPrimaryHeader(h)) {
            td.className = "col-task cell-mono cell-primary";
          } else if (isPnCodeHeader(h)) {
            td.className = "col-task cell-mono";
          } else if (isPnCompactHeader(h)) {
            td.className = "cell-compact";
          }
          appendHighlightedText(td, cellText, state.pnQuery);
        }

        if (!mobileKeep[h]) {
          td.classList.add("hide-on-mobile");
        }
        tr.appendChild(td);
      });

      tbody.appendChild(tr);
    });

    table.appendChild(tbody);
    wrap.appendChild(table);
    dom.pnResultsContainer.appendChild(wrap);

    dom.pnPaginationNav.hidden = pageData.totalPages <= 1;
    dom.pnPageInfo.textContent = "Trang " + pageData.page + " / " + pageData.totalPages;
    dom.pnPrevPageBtn.disabled = pageData.page <= 1;
    dom.pnNextPageBtn.disabled = pageData.page >= pageData.totalPages;
  }

  /* =========================================================
     PHẦN 4: TRA CỨU CẤU HÌNH TÀU BAY (DATA CONF)
     Dùng trực tiếp state.confRows đã tải sẵn — không tải trùng.
     ========================================================= */

  var confDebounceTimer = null;

  function bindPart4Events() {
    if (!dom.confSearchInput) return;

    dom.confSearchInput.addEventListener("input", function () {
      var val = dom.confSearchInput.value;
      dom.confClearSearchBtn.hidden = val.length === 0;
      clearTimeout(confDebounceTimer);
      confDebounceTimer = setTimeout(function () {
        state.confQuery = val;
        state.confPage = 1;
        applyConfFilterAndRender();
      }, 150);
    });

    dom.confClearSearchBtn.addEventListener("click", function () {
      clearConfSearch();
      dom.confSearchInput.focus();
    });

    dom.confColumnSelect.addEventListener("change", function () {
      state.confColumn = dom.confColumnSelect.value;
      state.confPage = 1;
      applyConfFilterAndRender();
    });

    if (dom.confAcInput) {
      dom.confAcInput.addEventListener("focus", function () {
        if (!state.confLoaded && !state.confLoading) loadConfData(false);
        openConfAcDropdown();
      });

      dom.confAcInput.addEventListener("click", function () {
        if (!state.confAcDropdownOpen) openConfAcDropdown();
      });

      dom.confAcInput.addEventListener("input", function () {
        state.confAcFilter = dom.confAcInput.value;
        state.confAcHighlightIndex = -1;
        state.confPage = 1;
        if (dom.confClearAcBtn) dom.confClearAcBtn.hidden = state.confAcFilter.length === 0;
        openConfAcDropdown();
        applyConfFilterAndRender();
      });

      dom.confAcInput.addEventListener("keydown", function (e) {
        if (!state.confAcDropdownOpen) {
          if (e.key === "ArrowDown") openConfAcDropdown();
          return;
        }
        var opts = dom.confAcDropdown.querySelectorAll(".ac-option");
        if (e.key === "ArrowDown") {
          e.preventDefault();
          if (opts.length > 0) {
            state.confAcHighlightIndex = (state.confAcHighlightIndex + 1) % opts.length;
            updateAcHighlight(opts, state.confAcHighlightIndex);
          }
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          if (opts.length > 0) {
            state.confAcHighlightIndex = state.confAcHighlightIndex <= 0 ? opts.length - 1 : state.confAcHighlightIndex - 1;
            updateAcHighlight(opts, state.confAcHighlightIndex);
          }
        } else if (e.key === "Enter" && state.confAcHighlightIndex >= 0 && opts[state.confAcHighlightIndex]) {
          e.preventDefault();
          opts[state.confAcHighlightIndex].click();
        } else if (e.key === "Escape") {
          closeConfAcDropdown();
        }
      });

      document.addEventListener("click", function (e) {
        if (!state.confAcDropdownOpen) return;
        if (e.target !== dom.confAcInput && !dom.confAcDropdown.contains(e.target)) {
          closeConfAcDropdown();
        }
      });
    }

    if (dom.confClearAcBtn) {
      dom.confClearAcBtn.addEventListener("click", function () {
        dom.confAcInput.value = "";
        state.confAcFilter = "";
        state.confPage = 1;
        dom.confClearAcBtn.hidden = true;
        closeConfAcDropdown();
        applyConfFilterAndRender();
        dom.confAcInput.focus();
      });
    }

    if (dom.confResetFiltersBtn) {
      dom.confResetFiltersBtn.addEventListener("click", function () {
        resetAllConfFilters();
      });
    }

    dom.confRefreshBtn.addEventListener("click", function () {
      loadConfData(true);
    });

    dom.confPrevPageBtn.addEventListener("click", function () {
      if (state.confPage > 1) {
        state.confPage -= 1;
        renderConfResults();
        scrollToTopSmooth();
      }
    });

    dom.confNextPageBtn.addEventListener("click", function () {
      state.confPage += 1;
      renderConfResults();
      scrollToTopSmooth();
    });
  }

  function clearConfSearch() {
    dom.confSearchInput.value = "";
    dom.confClearSearchBtn.hidden = true;
    state.confQuery = "";
    state.confPage = 1;
    applyConfFilterAndRender();
  }

  function openConfAcDropdown() {
    if (!dom.confAcInput) return;
    state.confAcDropdownOpen = true;
    dom.confAcInput.setAttribute("aria-expanded", "true");
    renderConfAcDropdown();
  }

  function closeConfAcDropdown() {
    if (!dom.confAcInput || !dom.confAcDropdown) return;
    state.confAcDropdownOpen = false;
    state.confAcHighlightIndex = -1;
    dom.confAcInput.setAttribute("aria-expanded", "false");
    dom.confAcDropdown.hidden = true;
  }

  function renderConfAcDropdown() {
    renderConfAcDropdownList({
      inputEl: dom.confAcInput,
      dropdownEl: dom.confAcDropdown,
      highlightIndex: state.confAcHighlightIndex,
      emptyText: "Không thấy mã A/C này trong DATA CONF.",
      onSelect: function (acCode) {
        dom.confAcInput.value = acCode;
        state.confAcFilter = acCode;
        state.confPage = 1;
        if (dom.confClearAcBtn) dom.confClearAcBtn.hidden = false;
        closeConfAcDropdown();
        applyConfFilterAndRender();
      }
    });
  }

  function resetAllConfFilters() {
    state.confQuery = "";
    state.confColumn = "all";
    state.confAcFilter = "";
    state.confPage = 1;
    if (dom.confSearchInput) dom.confSearchInput.value = "";
    if (dom.confClearSearchBtn) dom.confClearSearchBtn.hidden = true;
    if (dom.confColumnSelect) dom.confColumnSelect.value = "all";
    if (dom.confAcInput) dom.confAcInput.value = "";
    if (dom.confClearAcBtn) dom.confClearAcBtn.hidden = true;
    closeConfAcDropdown();
    applyConfFilterAndRender();
  }

  function ensurePart4DataLoaded() {
    if (!state.confLoaded && !state.confLoading) {
      loadConfData(false);
    } else if (state.confLoaded) {
      refreshPart4ConfView();
    } else {
      renderConfNotice();
      renderConfSkeleton();
    }
  }

  function refreshPart4ConfView() {
    if (!dom.confResultsContainer) return;
    populateConfColumnOptions();
    if (state.confAcDropdownOpen) renderConfAcDropdown();
    renderConfNotice();
    applyConfFilterAndRender();
  }

  function isConfTableHiddenColumn(colName) {
    if (isHiddenColumn(colName)) return true;
    var compact = Engine.normalizeVietnamese(colName).replace(/[^a-z0-9]/g, "");
    return (
      compact === "typeac" ||
      compact === "msn" ||
      compact === "ofcr" ||
      compact === "ofar" ||
      compact === "confrem" ||
      compact === "conftham" ||
      compact === "soghe"
    );
  }

  function getConfDisplayHeaders() {
    var src = state.confHeaders;
    if ((!Array.isArray(src) || src.length === 0) && state.confRows.length > 0) {
      src = Object.keys(state.confRows[0]).filter(function (k) {
        return k !== "_row";
      });
    }
    return (src || []).filter(function (h) {
      return !isHiddenColumn(h);
    });
  }

  function getConfTableHeaders() {
    return getConfDisplayHeaders().filter(function (h) {
      return !isConfTableHiddenColumn(h);
    });
  }

  function populateConfColumnOptions() {
    if (!dom.confColumnSelect) return;
    var visibleHeaders = getConfTableHeaders();
    var prevCol = state.confColumn;
    dom.confColumnSelect.innerHTML = "";

    var allOpt = document.createElement("option");
    allOpt.value = "all";
    allOpt.textContent = "Tất cả các cột (" + visibleHeaders.length + ")";
    dom.confColumnSelect.appendChild(allOpt);

    visibleHeaders.forEach(function (header) {
      var opt = document.createElement("option");
      opt.value = header;
      opt.textContent = header;
      dom.confColumnSelect.appendChild(opt);
    });

    if (prevCol === "all" || visibleHeaders.indexOf(prevCol) !== -1) {
      dom.confColumnSelect.value = prevCol;
    } else {
      state.confColumn = "all";
      dom.confColumnSelect.value = "all";
    }
  }

  function applyConfFilterAndRender() {
    var visibleHeaders = getConfDisplayHeaders();
    var baseRows = state.confRows;

    var acFilterText = state.confAcFilter.trim();
    if (acFilterText) {
      var normFilter = Engine.normalizeVietnamese(acFilterText);
      var bareFilter = normFilter.replace(/^vn[-\s]?/, "").replace(/[^a-z0-9]/g, "");
      var exactMatched = baseRows.filter(function (row) {
        var acVal = Engine.getConfAcCode ? Engine.getConfAcCode(row) : (row["A/C"] || row["AC"] || "");
        var normRow = Engine.normalizeVietnamese(acVal);
        var bareRow = normRow.replace(/^vn[-\s]?/, "").replace(/[^a-z0-9]/g, "");
        return normRow === normFilter || (bareFilter.length >= 3 && bareRow === bareFilter);
      });
      if (exactMatched.length > 0) {
        baseRows = exactMatched;
      } else {
        baseRows = baseRows.filter(function (row) {
          var acVal = Engine.getConfAcCode ? Engine.getConfAcCode(row) : (row["A/C"] || row["AC"] || "");
          var normRow = Engine.normalizeVietnamese(acVal);
          var bareRow = normRow.replace(/^vn[-\s]?/, "").replace(/[^a-z0-9]/g, "");
          return (
            normRow.indexOf(normFilter) !== -1 ||
            (bareFilter && bareRow.indexOf(bareFilter) !== -1)
          );
        });
      }
    }

    state.confFilteredRows = Engine.filterRows(baseRows, visibleHeaders, state.confQuery, state.confColumn);

    if (dom.confResetFiltersWrap) {
      var hasAny =
        Boolean(state.confQuery.trim()) ||
        state.confColumn !== "all" ||
        Boolean(acFilterText);
      dom.confResetFiltersWrap.hidden = !hasAny;
    }

    renderConfResults();
  }

  function renderConfNotice() {
    if (!dom.confNoticeBanner) return;
    if (state.confError) {
      dom.confNoticeBanner.hidden = false;
      dom.confNoticeBanner.classList.add("is-error");
      dom.confNoticeText.innerHTML = "";
      var strong = document.createElement("strong");
      strong.textContent = "Lỗi tải DATA CONF: ";
      dom.confNoticeText.appendChild(strong);
      dom.confNoticeText.appendChild(document.createTextNode(state.confError));
      dom.confNoticeActionBtn.textContent = "Thử lại";
      dom.confNoticeActionBtn.onclick = function () {
        loadConfData(true);
      };
      return;
    }
    if (state.confStaleAt) {
      dom.confNoticeBanner.hidden = false;
      dom.confNoticeBanner.classList.remove("is-error");
      dom.confNoticeText.textContent =
        "Mạng yếu/mất kết nối — đang xem DATA CONF từ bản lưu lúc " + formatCacheTime(state.confStaleAt) + ".";
      dom.confNoticeActionBtn.textContent = "Làm mới";
      dom.confNoticeActionBtn.onclick = function () {
        loadConfData(true);
      };
      return;
    }
    dom.confNoticeBanner.hidden = true;
    dom.confNoticeBanner.classList.remove("is-error");
  }

  function renderConfSkeleton() {
    if (!dom.confResultsContainer) return;
    dom.confResultsContainer.setAttribute("aria-busy", "true");
    dom.confResultsContainer.innerHTML = "";
    var grid = document.createElement("div");
    grid.className = "skeleton-grid";
    for (var i = 0; i < 6; i++) {
      var sk = document.createElement("div");
      sk.className = "skeleton-card";
      grid.appendChild(sk);
    }
    dom.confResultsContainer.appendChild(grid);
  }

  function isConfPrimaryAcHeader(h) {
    var c = Engine.normalizeVietnamese(h).replace(/[^a-z0-9]/g, "");
    return c === "ac" || c === "taubay" || c === "aircraft";
  }

  function isConfCompactHeader(h) {
    var c = Engine.normalizeVietnamese(h).replace(/[^a-z0-9]/g, "");
    return c === "ac" || c === "typeac" || c === "typac" || c === "msn" || c === "type";
  }

  function getConfMobileVisibleSet(visibleHeaders) {
    var keep = {};
    if (visibleHeaders.length <= 4) {
      visibleHeaders.forEach(function (h) { keep[h] = true; });
      return keep;
    }

    var picked = [];
    function pickCompact(targetSet) {
      for (var i = 0; i < visibleHeaders.length; i++) {
        var h = visibleHeaders[i];
        var c = Engine.normalizeVietnamese(h).replace(/[^a-z0-9]/g, "");
        if (!keep[h] && targetSet[c]) {
          keep[h] = true;
          picked.push(h);
          return true;
        }
      }
      return false;
    }

    pickCompact({ ac: true, taubay: true, aircraft: true });
    pickCompact({ typac: true, typeac: true, type: true });
    pickCompact({ msn: true });
    for (var i = 0; i < visibleHeaders.length && picked.length < 4; i++) {
      if (!keep[visibleHeaders[i]]) {
        keep[visibleHeaders[i]] = true;
        picked.push(visibleHeaders[i]);
      }
    }
    return keep;
  }

  function renderConfResults() {
    if (!dom.confResultsContainer) return;
    dom.confResultsContainer.setAttribute("aria-busy", "false");

    if (state.confLoading && state.confRows.length === 0) {
      renderConfSkeleton();
      return;
    }

    var pageData = Engine.paginateRows(state.confFilteredRows, state.confPage, state.pageSize);
    state.confPage = pageData.page;

    dom.confResultsCount.textContent =
      pageData.total === state.confRows.length
        ? pageData.total + " tàu bay"
        : pageData.total + " / " + state.confRows.length + " tàu bay";

    dom.confUpdatedAt.textContent = state.confUpdatedAt
      ? "• Đồng bộ " + new Date(state.confUpdatedAt).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })
      : "";

    dom.confResultsContainer.innerHTML = "";

    if (pageData.total === 0) {
      var box = document.createElement("div");
      box.className = "state-box";
      box.innerHTML =
        '<div class="state-icon" aria-hidden="true">' +
        '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
        '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/><path d="M8 11h6"/>' +
        "</svg></div>";

      var title = document.createElement("h2");
      title.className = "state-title";
      title.textContent = state.confQuery
        ? 'Không tìm thấy tàu bay cho "' + state.confQuery + '"'
        : "Chưa có dữ liệu DATA CONF phù hợp";
      box.appendChild(title);

      var desc = document.createElement("p");
      desc.className = "state-desc";
      desc.textContent = state.confError
        ? state.confError
        : "Thử nhập mã AC, MSN, TYP AC khác hoặc bấm Làm mới DATA CONF.";
      box.appendChild(desc);

      if (state.confQuery || state.confColumn !== "all" || state.confAcFilter.trim()) {
        var resetBtn = document.createElement("button");
        resetBtn.type = "button";
        resetBtn.className = "btn btn-primary";
        resetBtn.textContent = "Đặt lại bộ lọc";
        resetBtn.addEventListener("click", function () {
          resetAllConfFilters();
          dom.confSearchInput.focus();
        });
        box.appendChild(resetBtn);
      }

      dom.confResultsContainer.appendChild(box);
      dom.confPaginationNav.hidden = true;
      return;
    }

    var visibleHeaders = getConfTableHeaders();
    var mobileKeep = getConfMobileVisibleSet(visibleHeaders);

    var wrap = document.createElement("div");
    wrap.className = "table-wrap";

    var table = document.createElement("table");
    table.className = "data-table";

    var thead = document.createElement("thead");
    var headerRow = document.createElement("tr");
    visibleHeaders.forEach(function (h) {
      var th = document.createElement("th");
      th.scope = "col";
      th.textContent = h;
      if (isConfCompactHeader(h)) {
        th.className = "cell-compact";
      }
      if (!mobileKeep[h]) {
        th.classList.add("hide-on-mobile");
      }
      headerRow.appendChild(th);
    });
    thead.appendChild(headerRow);
    table.appendChild(thead);

    var modalHeaders = getConfDisplayHeaders();
    var tbody = document.createElement("tbody");
    pageData.items.forEach(function (row) {
      var tr = document.createElement("tr");
      tr.tabIndex = 0;
      tr.setAttribute("role", "button");
      tr.addEventListener("click", function () {
        openDetailModal(row, modalHeaders);
      });
      tr.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openDetailModal(row, modalHeaders);
        }
      });

      visibleHeaders.forEach(function (h) {
        var td = document.createElement("td");
        var cellText = row[h] || "—";
        if (isConfPrimaryAcHeader(h)) {
          td.className = "cell-compact cell-primary";
        } else if (isConfCompactHeader(h)) {
          td.className = "cell-compact";
        }
        appendHighlightedText(td, cellText, state.confQuery);
        if (!mobileKeep[h]) {
          td.classList.add("hide-on-mobile");
        }
        tr.appendChild(td);
      });

      tbody.appendChild(tr);
    });

    table.appendChild(tbody);
    wrap.appendChild(table);
    dom.confResultsContainer.appendChild(wrap);

    dom.confPaginationNav.hidden = pageData.totalPages <= 1;
    dom.confPageInfo.textContent = "Trang " + pageData.page + " / " + pageData.totalPages;
    dom.confPrevPageBtn.disabled = pageData.page <= 1;
    dom.confNextPageBtn.disabled = pageData.page >= pageData.totalPages;
  }

  /* =========================================================
     PHẦN 5: TRA CỨU HÓA CHẤT (hoa chat)
     ========================================================= */

  var chemDebounceTimer = null;

  function detectChemTabFromAvailableTabs(tabs) {
    if (!Array.isArray(tabs) || tabs.length === 0) return null;
    var targetNorm = Engine.normalizeVietnamese(state.chemTabTarget || "hoa chat").replace(/\s+/g, "");
    var found = null;
    for (var i = 0; i < tabs.length; i++) {
      var t = tabs[i];
      if (!t || !t.name) continue;
      var norm = Engine.normalizeVietnamese(t.name).replace(/\s+/g, "");
      if (norm === targetNorm) {
        found = t;
        break;
      }
    }
    if (!found) {
      for (var j = 0; j < tabs.length; j++) {
        var t2 = tabs[j];
        if (!t2 || !t2.name) continue;
        var norm2 = Engine.normalizeVietnamese(t2.name).replace(/\s+/g, "");
        if (norm2.indexOf("hoachat") !== -1) {
          found = t2;
          break;
        }
      }
    }
    if (found) {
      if (!Config.DATA_CHEM_GID && found.gid) {
        state.chemGid = String(found.gid);
      }
      state.chemTabTarget = found.name;
    }
    return found;
  }

  function bindPart5Events() {
    if (!dom.chemSearchInput) return;

    dom.chemSearchInput.addEventListener("input", function () {
      var val = dom.chemSearchInput.value;
      dom.chemClearSearchBtn.hidden = val.length === 0;
      clearTimeout(chemDebounceTimer);
      chemDebounceTimer = setTimeout(function () {
        state.chemQuery = val;
        state.chemPage = 1;
        applyChemFilterAndRender();
      }, 150);
    });

    dom.chemClearSearchBtn.addEventListener("click", function () {
      clearChemSearch();
      dom.chemSearchInput.focus();
    });

    dom.chemColumnSelect.addEventListener("change", function () {
      state.chemColumn = dom.chemColumnSelect.value;
      state.chemPage = 1;
      applyChemFilterAndRender();
    });

    if (dom.chemFilterSelect) {
      dom.chemFilterSelect.addEventListener("change", function () {
        state.chemFilterValue = dom.chemFilterSelect.value;
        state.chemPage = 1;
        applyChemFilterAndRender();
      });
    }

    if (dom.chemResetFiltersBtn) {
      dom.chemResetFiltersBtn.addEventListener("click", function () {
        resetAllChemFilters();
      });
    }

    if (dom.chemRefreshBtn) {
      dom.chemRefreshBtn.addEventListener("click", function () {
        loadChemData(true);
      });
    }

    if (dom.chemPrevPageBtn) {
      dom.chemPrevPageBtn.addEventListener("click", function () {
        if (state.chemPage > 1) {
          state.chemPage -= 1;
          renderChemResults();
          scrollToTopSmooth();
        }
      });
    }

    if (dom.chemNextPageBtn) {
      dom.chemNextPageBtn.addEventListener("click", function () {
        state.chemPage += 1;
        renderChemResults();
        scrollToTopSmooth();
      });
    }
  }

  function clearChemSearch() {
    if (!dom.chemSearchInput) return;
    dom.chemSearchInput.value = "";
    dom.chemClearSearchBtn.hidden = true;
    state.chemQuery = "";
    state.chemPage = 1;
    applyChemFilterAndRender();
  }

  function resetAllChemFilters() {
    state.chemQuery = "";
    state.chemColumn = "all";
    state.chemFilterValue = "all";
    state.chemPage = 1;
    if (dom.chemSearchInput) dom.chemSearchInput.value = "";
    if (dom.chemClearSearchBtn) dom.chemClearSearchBtn.hidden = true;
    if (dom.chemColumnSelect) dom.chemColumnSelect.value = "all";
    if (dom.chemFilterSelect) dom.chemFilterSelect.value = "all";
    applyChemFilterAndRender();
  }

  function ensurePart5DataLoaded() {
    if (!state.chemLoaded && !state.chemLoading) {
      loadChemData(false);
    } else if (state.chemLoaded) {
      renderChemNotice();
      applyChemFilterAndRender();
    }
  }

  function applyChemDataset(rawDataset) {
    state.chemLoading = false;
    var norm = Engine.normalizeDataset(rawDataset);
    state.chemTabName = norm.tabName || state.chemTabTarget || "hoa chat";
    if (norm.gid) state.chemGid = String(norm.gid);
    state.chemHeaders = Array.isArray(norm.headers) ? norm.headers : [];
    state.chemRows = Array.isArray(norm.rows) ? norm.rows : [];
    state.chemUpdatedAt = norm.updatedAt || "";
    state.chemLoaded = true;
    state.chemError = "";

    populateChemColumnOptions();
    populateChemFilterSelect();
    renderChemNotice();
    applyChemFilterAndRender();
    if (state.rows.length > 0 && !state.loading) {
      renderResults();
    }
  }

  function loadChemData(forceRefresh) {
    if (state.chemLoading) return Promise.resolve();
    state.chemError = "";

    if (!state.gasUrl && (window.location.protocol === "file:" || state.apiMissing404)) {
      if (ChemSampleData) {
        applyChemDataset(ChemSampleData);
      }
      return Promise.resolve();
    }

    if (!forceRefresh && !state.chemLoaded) {
      return loadOfflineTabRecord("chem").then(function (rec) {
        if (rec && rec.data && OfflineStore && OfflineStore.isCacheFreshForShift(rec)) {
          state.chemStaleAt = OfflineStore.needsBackgroundRevalidate(rec) ? rec.savedAt : 0;
          applyChemDataset(rec.data);
          updateNetworkStatusPill();
          if (state.isOnline && OfflineStore.needsBackgroundRevalidate(rec)) {
            return fetchChemRemote(false, true);
          }
          return;
        }
        return fetchChemRemote(false, false);
      });
    }

    return fetchChemRemote(Boolean(forceRefresh), false);

    function fetchChemRemote(isForce, isSilentBg) {
      if (!isSilentBg) {
        state.chemLoading = true;
        if (dom.chemRefreshBtn) dom.chemRefreshBtn.disabled = true;
        renderChemSkeleton();
      }

      return fetchTabByGid(state.chemGid, Boolean(isForce), state.chemGid ? "" : state.chemTabTarget)
        .then(function (raw) {
          if (!raw || raw.ok === false) {
            throw new Error((raw && raw.error) || "Không thể tải tab hoa chat.");
          }
          var normName = Engine.normalizeVietnamese(raw.tabName || "").replace(/\s+/g, "");
          if (raw.tabName && normName.indexOf("hoachat") === -1) {
            throw new Error("Không tìm thấy sheet 'hoa chat' trong Google Sheet.");
          }
          state.chemStaleAt = 0;
          if (dom.chemRefreshBtn) dom.chemRefreshBtn.disabled = false;
          persistOfflineTabCache("chem", { savedAt: Date.now(), gid: raw.gid || state.chemGid, data: raw });
          applyChemDataset(raw);
          updateNetworkStatusPill();
          if (isForce) showToast("Đã cập nhật dữ liệu hóa chất");
        })
        .catch(function (err) {
          state.chemLoading = false;
          if (dom.chemRefreshBtn) dom.chemRefreshBtn.disabled = false;
          if (isSilentBg) return;
          return loadOfflineTabRecord("chem").then(function (staleRec) {
            if (staleRec && staleRec.data) {
              state.chemStaleAt = staleRec.savedAt;
              applyChemDataset(staleRec.data);
              updateNetworkStatusPill();
              return;
            }
            state.chemError = (err && err.message) || "Không thể tải sheet 'hoa chat'.";
            renderChemNotice();
            applyChemFilterAndRender();
          });
        });
    }
  }

  function getChemDisplayHeaders() {
    var src = state.chemHeaders;
    if ((!Array.isArray(src) || src.length === 0) && state.chemRows.length > 0) {
      src = Object.keys(state.chemRows[0]).filter(function (k) { return k !== "_row"; });
    }
    return (src || []).filter(function (h) { return !isHiddenColumn(h); });
  }

  function populateChemColumnOptions() {
    if (!dom.chemColumnSelect) return;
    var visibleHeaders = getChemDisplayHeaders();
    var prev = state.chemColumn;
    dom.chemColumnSelect.innerHTML = "";
    var allOpt = document.createElement("option");
    allOpt.value = "all";
    allOpt.textContent = "Tất cả các cột (" + visibleHeaders.length + ")";
    dom.chemColumnSelect.appendChild(allOpt);

    visibleHeaders.forEach(function (h) {
      var opt = document.createElement("option");
      opt.value = h;
      opt.textContent = h;
      dom.chemColumnSelect.appendChild(opt);
    });

    if (prev === "all" || visibleHeaders.indexOf(prev) !== -1) {
      dom.chemColumnSelect.value = prev;
    } else {
      state.chemColumn = "all";
      dom.chemColumnSelect.value = "all";
    }
  }

  function populateChemFilterSelect() {
    if (!dom.chemFilterWrap || !dom.chemFilterSelect) return;
    var headers = getChemDisplayHeaders();
    var candidateCol = "";
    var bestDistinct = [];

    for (var i = 0; i < headers.length; i++) {
      var h = headers[i];
      var normH = Engine.normalizeVietnamese(h);
      if (!/(loai|nhom|group|cat|type|khu vuc|vi tri|hang|tinh trang|ac|a\/c|don vi)/i.test(normH)) continue;
      var seen = {};
      var vals = [];
      for (var r = 0; r < state.chemRows.length; r++) {
        var v = String(state.chemRows[r][h] || "").trim();
        if (v && !seen[v]) {
          seen[v] = true;
          vals.push(v);
        }
      }
      if (vals.length >= 2 && vals.length <= 35) {
        candidateCol = h;
        bestDistinct = vals.sort();
        break;
      }
    }

    state.chemFilterCol = candidateCol;
    if (!candidateCol) {
      dom.chemFilterWrap.hidden = true;
      state.chemFilterValue = "all";
      return;
    }

    dom.chemFilterWrap.hidden = false;
    if (dom.chemFilterLabel) dom.chemFilterLabel.textContent = "Lọc theo " + candidateCol;
    var prevVal = state.chemFilterValue;
    dom.chemFilterSelect.innerHTML = "";
    var allOpt = document.createElement("option");
    allOpt.value = "all";
    allOpt.textContent = "Tất cả";
    dom.chemFilterSelect.appendChild(allOpt);

    bestDistinct.forEach(function (val) {
      var opt = document.createElement("option");
      opt.value = val;
      opt.textContent = val;
      dom.chemFilterSelect.appendChild(opt);
    });

    if (prevVal === "all" || bestDistinct.indexOf(prevVal) !== -1) {
      dom.chemFilterSelect.value = prevVal;
    } else {
      state.chemFilterValue = "all";
      dom.chemFilterSelect.value = "all";
    }
  }

  function applyChemFilterAndRender() {
    var base = state.chemRows.slice();
    if (state.chemFilterCol && state.chemFilterValue !== "all") {
      base = base.filter(function (row) {
        return String(row[state.chemFilterCol] || "").trim() === state.chemFilterValue;
      });
    }
    var visibleHeaders = getChemDisplayHeaders();
    state.chemFilteredRows = Engine.filterChemicalRowsOr
      ? Engine.filterChemicalRowsOr(base, visibleHeaders, state.chemQuery, state.chemColumn)
      : Engine.filterRows(base, visibleHeaders, state.chemQuery, state.chemColumn);

    if (dom.chemResetFiltersWrap) {
      dom.chemResetFiltersWrap.hidden = !(state.chemQuery || state.chemColumn !== "all" || state.chemFilterValue !== "all");
    }
    renderChemResults();
  }

  function renderChemNotice() {
    if (!dom.chemNoticeBanner) return;
    if (state.chemError) {
      dom.chemNoticeBanner.hidden = false;
      dom.chemNoticeBanner.classList.add("is-error");
      dom.chemNoticeText.textContent = "Lỗi tải hoa chat: " + state.chemError;
      dom.chemNoticeActionBtn.textContent = "Thử lại";
      dom.chemNoticeActionBtn.onclick = function () { loadChemData(true); };
      return;
    }
    if (state.chemStaleAt) {
      dom.chemNoticeBanner.hidden = false;
      dom.chemNoticeBanner.classList.remove("is-error");
      dom.chemNoticeText.textContent =
        "Mạng yếu/mất kết nối — đang xem dữ liệu hóa chất đã lưu lúc " + formatCacheTime(state.chemStaleAt) + ".";
      dom.chemNoticeActionBtn.textContent = "Làm mới Hóa chất";
      dom.chemNoticeActionBtn.onclick = function () { loadChemData(true); };
      return;
    }
    dom.chemNoticeBanner.hidden = true;
    dom.chemNoticeBanner.classList.remove("is-error");
  }

  function renderChemSkeleton() {
    if (!dom.chemResultsContainer) return;
    dom.chemResultsContainer.setAttribute("aria-busy", "true");
    dom.chemResultsContainer.innerHTML = "";
    var grid = document.createElement("div");
    grid.className = "skeleton-grid";
    for (var i = 0; i < 6; i++) {
      var sk = document.createElement("div");
      sk.className = "skeleton-card";
      grid.appendChild(sk);
    }
    dom.chemResultsContainer.appendChild(grid);
  }

  function getChemMobileVisibleSet(visibleHeaders) {
    var keep = {};
    if (visibleHeaders.length <= 3) {
      visibleHeaders.forEach(function (h) { keep[h] = true; });
      return keep;
    }
    var count = 0;
    // Luôn ưu tiên giữ cột Hạn sử dụng hiển thị trên điện thoại để thấy cảnh báo đỏ/gạch ngang
    for (var e = 0; e < visibleHeaders.length; e++) {
      if (Engine.isChemicalExpiryHeader && Engine.isChemicalExpiryHeader(visibleHeaders[e])) {
        keep[visibleHeaders[e]] = true;
        count += 1;
        break;
      }
    }
    for (var i = 0; i < visibleHeaders.length && count < 3; i++) {
      if (!keep[visibleHeaders[i]]) {
        keep[visibleHeaders[i]] = true;
        count += 1;
      }
    }
    return keep;
  }

  function formatChemExpiryTag(expInfo) {
    if (!expInfo || expInfo.status === "none" || expInfo.status === "valid") return "";
    if (expInfo.status === "expired") return "Đã hết hạn";
    if (expInfo.daysRemaining === 0) return "Hết hạn hôm nay";
    return "Còn " + expInfo.daysRemaining + " ngày";
  }

  function renderChemResults() {
    if (!dom.chemResultsContainer) return;
    dom.chemResultsContainer.setAttribute("aria-busy", "false");
    if (state.chemLoading && state.chemRows.length === 0) {
      renderChemSkeleton();
      return;
    }

    var expSoonCount = 0;
    var expiredCount = 0;
    if (Engine.getChemicalExpiryStatus) {
      state.chemFilteredRows.forEach(function (r) {
        var st = Engine.getChemicalExpiryStatus(r).status;
        if (st === "expiring_soon") expSoonCount += 1;
        else if (st === "expired") expiredCount += 1;
      });
    }

    var pageData = Engine.paginateRows(state.chemFilteredRows, state.chemPage, state.pageSize);
    state.chemPage = pageData.page;
    var countLabel = pageData.total === state.chemRows.length
      ? pageData.total + " hóa chất"
      : pageData.total + " / " + state.chemRows.length + " hóa chất";
    var statusParts = [];
    if (expSoonCount > 0) statusParts.push(expSoonCount + " sắp hết hạn");
    if (expiredCount > 0) statusParts.push(expiredCount + " đã hết hạn");
    dom.chemResultsCount.textContent = statusParts.length > 0
      ? countLabel + " (" + statusParts.join(", ") + ")"
      : countLabel;
    dom.chemUpdatedAt.textContent = state.chemUpdatedAt
      ? "• Đồng bộ " + new Date(state.chemUpdatedAt).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })
      : "";

    dom.chemResultsContainer.innerHTML = "";
    if (pageData.total === 0) {
      var box = document.createElement("div");
      box.className = "state-box";
      var title = document.createElement("h2");
      title.className = "state-title";
      title.textContent = state.chemQuery
        ? 'Không tìm thấy hóa chất cho "' + state.chemQuery + '"'
        : "Chưa có dữ liệu hóa chất";
      box.appendChild(title);
      var desc = document.createElement("p");
      desc.className = "state-desc";
      desc.textContent = state.chemError
        ? state.chemError
        : "Thử nhập tên/mã hóa chất khác, bấm '+ Thêm Hóa chất' hoặc bấm Làm mới Hóa chất.";
      box.appendChild(desc);
      dom.chemResultsContainer.appendChild(box);
      dom.chemPaginationNav.hidden = true;
      return;
    }

    var visibleHeaders = getChemDisplayHeaders();
    var mobileKeep = getChemMobileVisibleSet(visibleHeaders);
    var wrap = document.createElement("div");
    wrap.className = "table-wrap";
    var table = document.createElement("table");
    table.className = "data-table";

    var thead = document.createElement("thead");
    var headerRow = document.createElement("tr");
    visibleHeaders.forEach(function (h) {
      var th = document.createElement("th");
      th.scope = "col";
      th.textContent = h;
      if (!mobileKeep[h]) th.classList.add("hide-on-mobile");
      headerRow.appendChild(th);
    });
    thead.appendChild(headerRow);
    table.appendChild(thead);

    var tbody = document.createElement("tbody");
    pageData.items.forEach(function (row) {
      var expInfo = Engine.getChemicalExpiryStatus
        ? Engine.getChemicalExpiryStatus(row)
        : { status: "none", column: "", daysRemaining: null };
      var tr = document.createElement("tr");
      tr.tabIndex = 0;
      tr.setAttribute("role", "button");
      if (expInfo.status === "expiring_soon") {
        tr.classList.add("is-chem-expiring");
      } else if (expInfo.status === "expired") {
        tr.classList.add("is-chem-expired");
      }
      tr.addEventListener("click", function () {
        openDetailModal(row, state.chemHeaders, "part5");
      });
      tr.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openDetailModal(row, state.chemHeaders, "part5");
        }
      });

      var expTagText = formatChemExpiryTag(expInfo);
      visibleHeaders.forEach(function (h, idx) {
        var td = document.createElement("td");
        var cellText = row[h] || "—";
        if (idx === 0) td.className = "cell-primary";
        if (!mobileKeep[h]) td.classList.add("hide-on-mobile");
        appendHighlightedText(td, cellText, state.chemQuery);
        if (expTagText && h === expInfo.column) {
          var badge = document.createElement("span");
          badge.className = "chem-exp-badge " + (expInfo.status === "expired" ? "is-expired" : "is-expiring");
          badge.textContent = expTagText;
          td.appendChild(document.createTextNode(" "));
          td.appendChild(badge);
        }
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });

    table.appendChild(tbody);
    wrap.appendChild(table);
    dom.chemResultsContainer.appendChild(wrap);

    dom.chemPaginationNav.hidden = pageData.totalPages <= 1;
    dom.chemPageInfo.textContent = "Trang " + pageData.page + " / " + pageData.totalPages;
    dom.chemPrevPageBtn.disabled = pageData.page <= 1;
    dom.chemNextPageBtn.disabled = pageData.page >= pageData.totalPages;
  }

  /* =========================================================
     THÊM / SỬA / XÓA TRỰC TIẾP TRÊN TẤT CẢ CÁC PHẦN (CRUD)
     ========================================================= */

  function getPartDescriptor(partKey) {
    if (partKey === "part1") {
      return {
        partKey: "part1",
        label: "Phần 1: Task (DATA TASK SEARCH)",
        tabName: state.tabName || "DATA  TASK SEARCH",
        gid: state.defaultGid,
        headers: state.headers,
        rows: state.rows,
        applyLocalChange: function (mode, targetRow, savedRow) {
          applyRowMutationToArray(state.rows, mode, targetRow, savedRow);
          persistOfflineTabCache("task", {
            savedAt: Date.now(),
            gid: state.defaultGid,
            data: { ok: true, tabName: state.tabName, gid: state.defaultGid, headers: state.headers, rows: state.rows }
          });
          populateColumnOptions();
          buildAcChips();
          buildFunctionChips();
          applyFilterAndRender();
          refreshPart2Helpers();
        }
      };
    }
    if (partKey === "part2") {
      return {
        partKey: "part2",
        label: "Phần 2: Task đã tạo (creat task)",
        tabName: "creat task",
        gid: state.creatTaskGid,
        headers: state.ctHeaders,
        rows: state.ctRows,
        applyLocalChange: function (mode, targetRow, savedRow) {
          applyRowMutationToArray(state.ctRows, mode, targetRow, savedRow);
          persistOfflineTabCache("ct", {
            savedAt: Date.now(),
            gid: state.creatTaskGid,
            data: { ok: true, headers: state.ctHeaders, rows: state.ctRows }
          });
          populateCreatedTaskFilters();
          renderCreatedTasksList();
          renderAllCtSuggestionChips();
          renderDuplicateWarning();
        }
      };
    }
    if (partKey === "part3") {
      return {
        partKey: "part3",
        label: "Phần 3: Vật tư P/N (search pn)",
        tabName: state.pnTabName || state.pnTabTarget || "search pn",
        gid: state.pnGid,
        headers: state.pnHeaders,
        rows: state.pnRows,
        applyLocalChange: function (mode, targetRow, savedRow) {
          applyRowMutationToArray(state.pnRows, mode, targetRow, savedRow);
          persistOfflineTabCache("pn", {
            savedAt: Date.now(),
            gid: state.pnGid,
            data: { ok: true, tabName: state.pnTabName, gid: state.pnGid, headers: state.pnHeaders, rows: state.pnRows }
          });
          populatePnColumnOptions();
          populatePnFleetSelect();
          populatePnCategoryFilter();
          applyPnFilterAndRender();
        }
      };
    }
    if (partKey === "part4") {
      return {
        partKey: "part4",
        label: "Phần 4: Cấu hình tàu bay (DATA CONF)",
        tabName: "DATA CONF",
        gid: state.confGid,
        headers: state.confHeaders,
        rows: state.confRows,
        applyLocalChange: function (mode, targetRow, savedRow) {
          applyRowMutationToArray(state.confRows, mode, targetRow, savedRow);
          persistOfflineTabCache("conf", {
            savedAt: Date.now(),
            gid: state.confGid,
            data: { ok: true, tabName: "DATA CONF", gid: state.confGid, headers: state.confHeaders, rows: state.confRows }
          });
          refreshPart2Helpers();
          refreshPart3ConfHelpers();
          refreshPart4ConfView();
        }
      };
    }
    return {
      partKey: "part5",
      label: "Phần 5: Hóa chất (hoa chat)",
      tabName: state.chemTabName || state.chemTabTarget || "hoa chat",
      gid: state.chemGid,
      headers: state.chemHeaders,
      rows: state.chemRows,
      applyLocalChange: function (mode, targetRow, savedRow) {
        applyRowMutationToArray(state.chemRows, mode, targetRow, savedRow);
        persistOfflineTabCache("chem", {
          savedAt: Date.now(),
          gid: state.chemGid,
          data: { ok: true, tabName: state.chemTabName, gid: state.chemGid, headers: state.chemHeaders, rows: state.chemRows }
        });
        populateChemColumnOptions();
        populateChemFilterSelect();
        applyChemFilterAndRender();
      }
    };
  }

  function applyRowMutationToArray(arr, mode, targetRow, savedRow) {
    if (!Array.isArray(arr)) return;
    if (mode === "add") {
      if (savedRow) arr.push(savedRow);
      return;
    }
    var idx = arr.indexOf(targetRow);
    if (idx === -1 && targetRow) {
      for (var i = 0; i < arr.length; i++) {
        if ((targetRow["ID"] && arr[i]["ID"] === targetRow["ID"]) ||
            (targetRow._row && arr[i]._row === targetRow._row)) {
          idx = i;
          break;
        }
      }
    }
    if (mode === "delete") {
      if (idx !== -1) arr.splice(idx, 1);
      return;
    }
    if (mode === "edit" && savedRow) {
      if (idx !== -1) {
        arr[idx] = savedRow;
      } else {
        arr.push(savedRow);
      }
    }
  }

  function bindRecordCrudEvents() {
    if (dom.part1AddBtn) {
      dom.part1AddBtn.addEventListener("click", function () { openRecordModal("add", "part1", null); });
    }
    if (dom.pnAddBtn) {
      dom.pnAddBtn.addEventListener("click", function () { openRecordModal("add", "part3", null); });
    }
    if (dom.confAddBtn) {
      dom.confAddBtn.addEventListener("click", function () { openRecordModal("add", "part4", null); });
    }
    if (dom.chemAddBtn) {
      dom.chemAddBtn.addEventListener("click", function () { openRecordModal("add", "part5", null); });
    }
    if (dom.detailEditBtn) {
      dom.detailEditBtn.addEventListener("click", function () {
        if (!state.activeDetailContext) return;
        var ctx = state.activeDetailContext;
        closeDetailModal();
        openRecordModal("edit", ctx.partKey, ctx.row);
      });
    }
    if (dom.detailDeleteBtn) {
      dom.detailDeleteBtn.addEventListener("click", function () {
        if (!state.activeDetailContext) return;
        handleDeleteDetailRow(state.activeDetailContext);
      });
    }
    if (dom.closeRecordModalBtn) {
      dom.closeRecordModalBtn.addEventListener("click", closeRecordModal);
    }
    if (dom.recordCancelBtn) {
      dom.recordCancelBtn.addEventListener("click", closeRecordModal);
    }
    if (dom.recordModal) {
      dom.recordModal.addEventListener("click", function (e) {
        if (e.target === dom.recordModal) closeRecordModal();
      });
    }
    if (dom.recordModalForm) {
      dom.recordModalForm.addEventListener("submit", function (e) {
        e.preventDefault();
        submitRecordModal();
      });
    }
  }

  function isLongTextHeader(colName) {
    var norm = Engine.normalizeVietnamese(colName);
    return /(content|noi dung|noi dung wo|noi dung tra loi|description|mo ta|ghi chu|note|remark|cong dung|huong dan|canh bao)/i.test(norm);
  }

  function openRecordModal(mode, partKey, row) {
    if (!dom.recordModal || !dom.recordModalFields) return;
    var desc = getPartDescriptor(partKey);
    var headers = Array.isArray(desc.headers) && desc.headers.length > 0
      ? desc.headers.slice()
      : (row ? Object.keys(row).filter(function (k) { return k !== "_row"; }) : []);

    if (headers.length === 0) {
      showToast("Chưa tải xong cột dữ liệu của bảng này — bấm Làm mới rồi thử lại");
      return;
    }

    lastFocusedEl = document.activeElement;
    state.recordModalState = {
      mode: mode,
      partKey: partKey,
      row: row || null,
      headers: headers,
      submitting: false
    };

    dom.recordModalTitle.textContent = (mode === "edit" ? "Chỉnh sửa • " : "Thêm mới • ") + desc.label;
    if (dom.recordModalBanner) dom.recordModalBanner.hidden = true;
    if (dom.recordSaveBtn) {
      dom.recordSaveBtn.disabled = false;
      dom.recordSaveBtn.textContent = mode === "edit" ? "Lưu thay đổi lên Sheet" : "Thêm mới vào Sheet";
    }

    // Gợi ý mã tàu bay từ DATA CONF cho các ô A/C / AC
    if (dom.acConfDatalist) {
      dom.acConfDatalist.innerHTML = "";
      var seenAcOpt = {};
      state.confRows.forEach(function (cr) {
        var code = Engine.getConfAcCode ? Engine.getConfAcCode(cr) : String(cr["A/C"] || cr["AC"] || "").trim();
        var typ = Engine.getConfAcType ? Engine.getConfAcType(cr) : "";
        if (code && !seenAcOpt[code]) {
          seenAcOpt[code] = true;
          var opt1 = document.createElement("option");
          opt1.value = code;
          if (typ) opt1.label = typ;
          dom.acConfDatalist.appendChild(opt1);
        }
        if (typ && !seenAcOpt[typ]) {
          seenAcOpt[typ] = true;
          var opt2 = document.createElement("option");
          opt2.value = typ;
          dom.acConfDatalist.appendChild(opt2);
        }
      });
    }

    dom.recordModalFields.innerHTML = "";
    var isPart1Modal = partKey === "part1";
    var sourceRows = Array.isArray(desc.rows) ? desc.rows : [];
    var firstEditable = null;

    var modalFieldControllers = {};

    function collectSelectedContext() {
      var ctx = {};
      Object.keys(modalFieldControllers).forEach(function (colKey) {
        var ctrl = modalFieldControllers[colKey];
        if (ctrl && ctrl.isSelect) {
          var v = ctrl.select.value === "__CUSTOM__"
            ? ctrl.customInput.value.trim()
            : ctrl.select.value.trim();
          if (v) ctx[colKey] = v;
        }
      });
      return ctx;
    }

    function refreshFieldSuggestion(colKey, autoOpenIfTyped) {
      var ctrl = modalFieldControllers[colKey];
      if (!ctrl || !ctrl.suggestBox || !ctrl.input) return;

      var typed = ctrl.input.value || "";
      var suggestions = [];

      if (isPart1Modal && Engine.suggestPart1ContentAndTask && (colKey.toUpperCase() === "CONTENT" || colKey.toUpperCase() === "TASK")) {
        var selectedCtx = collectSelectedContext();
        var acKey = Object.keys(selectedCtx).find(function (k) { return /^(a\/?c|ac)$/i.test(k); });
        var type2Key = Object.keys(selectedCtx).find(function (k) { return /^type2$/i.test(k); });
        var funKey = Object.keys(selectedCtx).find(function (k) { return /^funt?ion$/i.test(k); });
        var contentCtrl = modalFieldControllers["CONTENT"];
        var taskCtrl = modalFieldControllers["TASK"];
        var p1Sug = Engine.suggestPart1ContentAndTask(sourceRows, {
          ac: acKey ? selectedCtx[acKey] : "",
          type2: type2Key ? selectedCtx[type2Key] : "",
          funtion: funKey ? selectedCtx[funKey] : "",
          contentText: contentCtrl && contentCtrl.input ? contentCtrl.input.value : "",
          taskText: taskCtrl && taskCtrl.input ? taskCtrl.input.value : "",
          limit: 5
        });
        if (colKey.toUpperCase() === "CONTENT") {
          suggestions = p1Sug.contents.map(function (it) {
            return { value: it.content, meta: [it.ac, it.task].filter(Boolean).join(" • ") };
          });
        } else {
          suggestions = p1Sug.tasks.map(function (it) {
            return { value: it.task, meta: [it.ac, it.content].filter(Boolean).join(" • ") };
          });
        }
      } else if (Engine.suggestRecordFieldValues) {
        suggestions = Engine.suggestRecordFieldValues(sourceRows, colKey, {
          selectedValues: collectSelectedContext(),
          typedText: typed,
          limit: 5
        });
      }

      if (ctrl.toggleBtn) {
        ctrl.toggleBtn.hidden = suggestions.length === 0;
        ctrl.toggleBtn.textContent = ctrl.suggestOpen
          ? "Thu gọn"
          : "Gợi ý (" + suggestions.length + ")";
      }

      if (autoOpenIfTyped && typed.trim().length >= 2 && suggestions.length > 0) {
        ctrl.suggestOpen = true;
        if (ctrl.toggleBtn) ctrl.toggleBtn.textContent = "Thu gọn";
      }

      if (!ctrl.suggestOpen || suggestions.length === 0) {
        ctrl.suggestBox.hidden = true;
        return;
      }

      var listEl = ctrl.suggestBox.querySelector(".record-suggest-list");
      listEl.innerHTML = "";
      ctrl.suggestBox.hidden = false;

      suggestions.forEach(function (item) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "suggest-item record-suggest-item";
        btn.title = item.value + (item.meta ? " — " + item.meta : "");

        var mainSpan = document.createElement("span");
        mainSpan.className = "record-suggest-main" + (/\b(task|p\/?n|tai lieu|ma)\b/i.test(Engine.normalizeVietnamese(colKey)) ? " cell-mono" : "");
        mainSpan.textContent = item.value;
        btn.appendChild(mainSpan);

        if (item.meta) {
          var metaSpan = document.createElement("span");
          metaSpan.className = "record-suggest-meta";
          metaSpan.textContent = item.meta;
          btn.appendChild(metaSpan);
        }

        btn.addEventListener("click", function () {
          ctrl.input.value = item.value;
          ctrl.suggestOpen = false;
          refreshAllModalSuggestions(false);
          ctrl.input.focus();
          showToast("Đã điền gợi ý " + colKey);
        });
        listEl.appendChild(btn);
      });
    }

    function refreshAllModalSuggestions(autoOpenCol) {
      Object.keys(modalFieldControllers).forEach(function (k) {
        var ctrl = modalFieldControllers[k];
        if (ctrl && !ctrl.isSelect) {
          refreshFieldSuggestion(k, autoOpenCol === k);
        }
      });
    }

    headers.forEach(function (col, idx) {
      var colUpper = String(col || "").trim().toUpperCase();
      var fieldMode = Engine.getRecordFieldMode
        ? Engine.getRecordFieldMode(sourceRows, col, partKey)
        : (colUpper === "ID" ? "id" : "free");
      if (mode === "add" && fieldMode === "id") return;

      var wrap = document.createElement("div");
      wrap.className = "form-group";
      wrap.setAttribute("data-col-name", col);

      var inputId = "recField_" + idx;
      var val = row && row[col] != null ? String(row[col]) : "";

      if (isPart1Modal && Engine.isChemicalLinkColumn && Engine.isChemicalLinkColumn(col)) {
        var labelRowChem = document.createElement("div");
        labelRowChem.className = "label-with-action";
        var labelChem = document.createElement("label");
        labelChem.className = "form-label";
        labelChem.setAttribute("for", inputId + "_search");
        labelChem.textContent = col + " (chọn được nhiều loại — lưu PN thực tế)";
        labelRowChem.appendChild(labelChem);
        wrap.appendChild(labelRowChem);

        var comboboxWrap = document.createElement("div");
        comboboxWrap.className = "ac-combobox";

        var searchChemInp = document.createElement("input");
        searchChemInp.type = "text";
        searchChemInp.id = inputId + "_search";
        searchChemInp.className = "form-input";
        searchChemInp.placeholder = "Bấm vào đây để tìm & tích chọn nhiều hóa chất...";
        searchChemInp.autocomplete = "off";

        var chemDropdown = document.createElement("div");
        chemDropdown.className = "ac-dropdown chem-picker-dropdown";
        chemDropdown.setAttribute("role", "listbox");
        chemDropdown.hidden = true;

        var chemInp = document.createElement("input");
        chemInp.type = "text";
        chemInp.id = inputId;
        chemInp.name = col;
        chemInp.className = "form-input record-custom-input record-chem-readonly";
        chemInp.setAttribute("data-field-input", "1");
        chemInp.setAttribute("aria-readonly", "true");
        chemInp.readOnly = true;
        chemInp.tabIndex = -1;
        chemInp.placeholder = "Các PN thực tế đã chọn (cách nhau bởi dấu phẩy ,)...";
        chemInp.value = val;

        var multiChipsRow = document.createElement("div");
        multiChipsRow.className = "chips-row record-multi-chips";

        function getSelectedCodesNormSet() {
          var set = {};
          var list = Engine.parseChemicalCodesList ? Engine.parseChemicalCodesList(chemInp.value) : [];
          list.forEach(function (c) { set[Engine.normalizeVietnamese(c)] = true; });
          return set;
        }

        function renderMultiChemChips() {
          multiChipsRow.innerHTML = "";
          var codes = Engine.parseChemicalCodesList ? Engine.parseChemicalCodesList(chemInp.value) : [];
          chemInp.hidden = codes.length === 0;
          multiChipsRow.hidden = codes.length === 0;
          codes.forEach(function (codeStr) {
            var chipBtn = document.createElement("button");
            chipBtn.type = "button";
            chipBtn.className = "record-multi-chip";
            chipBtn.title = "Bấm để bỏ " + codeStr;
            chipBtn.textContent = codeStr + " ×";
            chipBtn.addEventListener("click", function () {
              var next = codes.filter(function (c) { return Engine.normalizeVietnamese(c) !== Engine.normalizeVietnamese(codeStr); });
              chemInp.value = next.join(", ");
              renderMultiChemChips();
              if (!chemDropdown.hidden) renderChemPickerDropdown();
            });
            multiChipsRow.appendChild(chipBtn);
          });
        }

        function toggleChemPnValue(pnToSave) {
          var cleanPn = String(pnToSave || "").trim();
          if (!cleanPn) return;
          var cleanNorm = Engine.normalizeVietnamese(cleanPn);
          var cur = Engine.parseChemicalCodesList ? Engine.parseChemicalCodesList(chemInp.value) : [];
          var exists = cur.some(function (c) { return Engine.normalizeVietnamese(c) === cleanNorm; });
          if (exists) {
            cur = cur.filter(function (c) { return Engine.normalizeVietnamese(c) !== cleanNorm; });
            showToast("Đã bỏ: " + cleanPn);
          } else {
            cur.push(cleanPn);
            showToast("Đã thêm loại thứ " + cur.length + ": " + cleanPn);
          }
          chemInp.value = cur.join(", ");
          renderMultiChemChips();
          renderChemPickerDropdown();
        }

        function renderChemPickerDropdown() {
          chemDropdown.innerHTML = "";

          var pickerHead = document.createElement("div");
          pickerHead.className = "chem-picker-head";
          var headText = document.createElement("span");
          var curList = Engine.parseChemicalCodesList ? Engine.parseChemicalCodesList(chemInp.value) : [];
          headText.textContent = curList.length > 0
            ? "Đã chọn " + curList.length + " loại — bấm thêm hoặc Xong"
            : "Bấm chọn 1 hoặc nhiều hóa chất (lưu PN thực tế)";
          var doneBtn = document.createElement("button");
          doneBtn.type = "button";
          doneBtn.className = "copy-mini-btn chem-picker-done";
          doneBtn.textContent = "Xong ✓";
          doneBtn.addEventListener("mousedown", function (e) { e.preventDefault(); });
          doneBtn.addEventListener("click", function () { chemDropdown.hidden = true; });
          pickerHead.appendChild(headText);
          pickerHead.appendChild(doneBtn);
          chemDropdown.appendChild(pickerHead);

          if (!state.chemLoaded && state.chemRows.length === 0) {
            var loadingDiv = document.createElement("div");
            loadingDiv.className = "ac-dropdown-status";
            loadingDiv.textContent = "Đang tải danh sách từ Phần 5 (hoa chat)...";
            chemDropdown.appendChild(loadingDiv);
            chemDropdown.hidden = false;
            if (!state.chemLoading && typeof loadChemData === "function") {
              loadChemData(false).then(function () {
                if (!chemDropdown.hidden) {
                  renderChemPickerDropdown();
                }
              });
            }
            return;
          }

          var matches = Engine.filterChemicalOptionsForPicker
            ? Engine.filterChemicalOptionsForPicker(state.chemRows, searchChemInp.value, 20)
            : [];
          if (matches.length === 0) {
            var emptyDiv = document.createElement("div");
            emptyDiv.className = "ac-dropdown-status";
            emptyDiv.textContent = searchChemInp.value.trim()
              ? "Không thấy hóa chất phù hợp trong Phần 5 (hoa chat)."
              : "Chưa có dữ liệu hóa chất từ Phần 5.";
            chemDropdown.appendChild(emptyDiv);
            chemDropdown.hidden = false;
            return;
          }

          var selectedSet = getSelectedCodesNormSet();
          chemDropdown.hidden = false;
          matches.forEach(function (item) {
            var saveTargetPn = item.actualPn || item.pn;
            var isPicked = Boolean(selectedSet[Engine.normalizeVietnamese(saveTargetPn)]);
            var optBtn = document.createElement("button");
            optBtn.type = "button";
            optBtn.className = "ac-option" + (isPicked ? " is-picked" : "");
            optBtn.setAttribute("role", "option");
            optBtn.setAttribute("aria-selected", String(isPicked));

            // Hiển thị đầy đủ: PN trong task - PN thực tế - tên (khi bấm chọn chỉ lưu PN thực tế)
            var pnParts = [];
            if (item.taskPn && item.actualPn && Engine.normalizeVietnamese(item.taskPn) !== Engine.normalizeVietnamese(item.actualPn)) {
              pnParts.push(item.taskPn);
              pnParts.push(item.actualPn);
            } else if (item.taskPn && item.actualPn) {
              pnParts.push(item.taskPn);
              pnParts.push(item.actualPn);
            } else {
              pnParts.push(saveTargetPn);
            }
            if (item.name && item.name !== saveTargetPn) {
              pnParts.push(item.name);
            }

            var mainSpan = document.createElement("span");
            mainSpan.className = "ac-option-code";
            mainSpan.textContent = (isPicked ? "✓ " : "") + pnParts.join(" - ");

            var statusMeta = document.createElement("span");
            statusMeta.className = "ac-option-meta";
            statusMeta.textContent =
              (isPicked ? "Đã chọn (" + saveTargetPn + ")" : "Lưu: " + saveTargetPn) +
              (item.status === "expired" ? " • Hết hạn" : (item.status === "expiring_soon" ? " • Sắp hết hạn" : ""));

            optBtn.appendChild(mainSpan);
            optBtn.appendChild(statusMeta);
            optBtn.addEventListener("mousedown", function (e) {
              e.preventDefault();
            });
            optBtn.addEventListener("click", function () {
              toggleChemPnValue(saveTargetPn);
              searchChemInp.value = "";
            });
            chemDropdown.appendChild(optBtn);
          });
        }

        searchChemInp.addEventListener("focus", renderChemPickerDropdown);
        searchChemInp.addEventListener("click", renderChemPickerDropdown);
        searchChemInp.addEventListener("input", renderChemPickerDropdown);
        document.addEventListener("click", function onDocClickCloseChem(e) {
          if (!dom.recordModal || dom.recordModal.hidden) {
            document.removeEventListener("click", onDocClickCloseChem);
            return;
          }
          if (!wrap.contains(e.target)) {
            chemDropdown.hidden = true;
          }
        });
        searchChemInp.addEventListener("keydown", function (e) {
          if (e.key === "Escape") {
            chemDropdown.hidden = true;
          } else if (e.key === "Enter") {
            e.preventDefault();
            var firstOpt = chemDropdown.querySelector(".ac-option");
            if (firstOpt) firstOpt.click();
          }
        });
        renderMultiChemChips();
        comboboxWrap.appendChild(searchChemInp);
        comboboxWrap.appendChild(chemDropdown);
        wrap.appendChild(comboboxWrap);
        wrap.appendChild(chemInp);
        wrap.appendChild(multiChipsRow);
        if (!firstEditable) firstEditable = searchChemInp;
      } else if (fieldMode === "select") {
        var labelSel = document.createElement("label");
        labelSel.className = "form-label";
        labelSel.setAttribute("for", inputId);
        labelSel.textContent = col + " (chọn từ dữ liệu)";
        wrap.appendChild(labelSel);

        var extraVals = [];
        if (/^(a\/?c|ac|typ\s*a\/?c|type\s*a\/?c|a\/?c\s*type)$/i.test(col.trim())) {
          state.confRows.forEach(function (cr) {
            var typ = Engine.getConfAcType ? Engine.getConfAcType(cr) : "";
            if (typ) extraVals.push(typ);
            if (partKey === "part2" || partKey === "part3") {
              var acCodeVal = Engine.getConfAcCode ? Engine.getConfAcCode(cr) : "";
              if (acCodeVal) extraVals.push(acCodeVal);
            }
          });
        }
        if (Engine.isChemicalLinkColumn && Engine.isChemicalLinkColumn(col) && Engine.extractChemicalSpecs) {
          state.chemRows.forEach(function (chr) {
            var sp = Engine.extractChemicalSpecs(chr);
            if (sp.name) extraVals.push(sp.name);
            if (sp.pn) extraVals.push(sp.pn);
          });
        }
        var optionsList = Engine.collectDistinctFieldValues
          ? Engine.collectDistinctFieldValues(sourceRows, col, extraVals)
          : [];
        if (val && optionsList.every(function (o) { return Engine.normalizeVietnamese(o) !== Engine.normalizeVietnamese(val); })) {
          optionsList.unshift(val);
        }

        var selectEl = document.createElement("select");
        selectEl.id = inputId;
        selectEl.className = "form-input record-select";
        selectEl.setAttribute("data-field-select", "1");

        var emptyOpt = document.createElement("option");
        emptyOpt.value = "";
        emptyOpt.textContent = "-- Chọn " + col + " --";
        selectEl.appendChild(emptyOpt);

        optionsList.forEach(function (optVal) {
          var opt = document.createElement("option");
          opt.value = optVal;
          opt.textContent = optVal;
          selectEl.appendChild(opt);
        });

        var customOpt = document.createElement("option");
        customOpt.value = "__CUSTOM__";
        customOpt.textContent = "+ Tự nhập giá trị mới...";
        selectEl.appendChild(customOpt);

        if (val) {
          var matchedOpt = optionsList.find(function (o) {
            return Engine.normalizeVietnamese(o) === Engine.normalizeVietnamese(val);
          });
          selectEl.value = matchedOpt || val;
        }

        var customInput = document.createElement("input");
        customInput.type = "text";
        customInput.className = "form-input record-custom-input";
        customInput.setAttribute("data-field-custom", "1");
        customInput.placeholder = "Nhập " + col + " mới...";
        customInput.hidden = true;

        selectEl.addEventListener("change", function () {
          var isCustom = selectEl.value === "__CUSTOM__";
          customInput.hidden = !isCustom;
          if (isCustom) customInput.focus();
          refreshAllModalSuggestions(null);
        });
        customInput.addEventListener("input", function () {
          refreshAllModalSuggestions(null);
        });

        wrap.appendChild(selectEl);
        wrap.appendChild(customInput);
        modalFieldControllers[col] = { isSelect: true, select: selectEl, customInput: customInput };
        if (!firstEditable) firstEditable = selectEl;
      } else {
        var isIdCol = fieldMode === "id";
        var disableSug = isIdCol || (Engine.shouldDisableRecordSuggestions && Engine.shouldDisableRecordSuggestions(col));
        var labelRow = document.createElement("div");
        labelRow.className = "label-with-action";

        var labelFree = document.createElement("label");
        labelFree.className = "form-label";
        labelFree.setAttribute("for", inputId);
        labelFree.textContent = col + (isIdCol ? " (tự động)" : "");
        labelRow.appendChild(labelFree);

        var toggleBtn = null;
        if (!disableSug) {
          toggleBtn = document.createElement("button");
          toggleBtn.type = "button";
          toggleBtn.className = "copy-mini-btn record-suggest-toggle";
          toggleBtn.hidden = true;
          labelRow.appendChild(toggleBtn);
        }
        wrap.appendChild(labelRow);

        var fieldEl;
        if (isLongTextHeader(col)) {
          fieldEl = document.createElement("textarea");
          fieldEl.className = "form-textarea";
          fieldEl.rows = 2;
        } else {
          fieldEl = document.createElement("input");
          fieldEl.type = "text";
          fieldEl.className = "form-input";
          if (/^(a\/?c|ac|typ\s*a\/?c|type\s*a\/?c)$/i.test(String(col).trim())) {
            fieldEl.setAttribute("list", "acConfDatalist");
          }
        }
        fieldEl.id = inputId;
        fieldEl.name = col;
        fieldEl.setAttribute("data-field-input", "1");
        fieldEl.value = val;
        if (isIdCol) {
          fieldEl.readOnly = true;
          fieldEl.disabled = true;
        } else if (!firstEditable) {
          firstEditable = fieldEl;
        }
        wrap.appendChild(fieldEl);

        if (!isIdCol && /^(task|tai lieu|tài liệu)$/i.test(Engine.normalizeVietnamese(col))) {
          var prefixRow = document.createElement("div");
          prefixRow.className = "chips-row record-prefix-chips";
          ["AMM ", "CMM ", "DMC-", "SD ", "MNT-SOP-"].forEach(function (pfx) {
            var pBtn = document.createElement("button");
            pBtn.type = "button";
            pBtn.className = "chip is-group";
            pBtn.textContent = pfx.trim();
            pBtn.addEventListener("click", function () {
              var cur = fieldEl.value.trim();
              if (!cur) {
                fieldEl.value = pfx;
              } else if (/^(AMM|CMM|DMC|SD|MNT-SOP)[\s-]*/i.test(cur)) {
                fieldEl.value = cur.replace(/^(AMM|CMM|DMC|SD|MNT-SOP)[\s-]*/i, pfx);
              } else {
                fieldEl.value = pfx + cur;
              }
              refreshAllModalSuggestions(null);
              fieldEl.focus();
            });
            prefixRow.appendChild(pBtn);
          });
          wrap.appendChild(prefixRow);
        }

        if (!disableSug) {
          var sugBox = document.createElement("div");
          sugBox.className = "suggest-box record-suggest-box";
          sugBox.hidden = true;
          var sList = document.createElement("div");
          sList.className = "suggest-list record-suggest-list";
          sugBox.appendChild(sList);
          wrap.appendChild(sugBox);

          var ctrlObj = {
            isSelect: false,
            input: fieldEl,
            toggleBtn: toggleBtn,
            suggestBox: sugBox,
            suggestOpen: false
          };
          modalFieldControllers[col] = ctrlObj;

          if (toggleBtn) {
            toggleBtn.addEventListener("click", function () {
              ctrlObj.suggestOpen = !ctrlObj.suggestOpen;
              refreshFieldSuggestion(col, false);
            });
          }
          fieldEl.addEventListener("input", function () {
            refreshAllModalSuggestions(col);
          });
        }
      }

      dom.recordModalFields.appendChild(wrap);
    });

    refreshAllModalSuggestions(null);

    dom.recordModal.hidden = false;
    if (firstEditable) firstEditable.focus();
  }

  function closeRecordModal() {
    if (!dom.recordModal) return;
    dom.recordModal.hidden = true;
    state.recordModalState = null;
    if (lastFocusedEl && typeof lastFocusedEl.focus === "function") {
      lastFocusedEl.focus();
    }
  }

  function sendSheetMutationRequest(action, payloadObj) {
    if (window.google && window.google.script && window.google.script.run) {
      var fnName = action === "updateRow"
        ? "updateRowForClient"
        : (action === "deleteRow" ? "deleteRowForClient" : "addRowForClient");
      return new Promise(function (resolve, reject) {
        window.google.script.run
          .withSuccessHandler(resolve)
          .withFailureHandler(reject)[fnName](payloadObj);
      });
    }

    var endpoint = state.gasUrl || (Config.VERCEL_API_ENDPOINT || "/api/sheet");
    var contentType = state.gasUrl ? "text/plain;charset=utf-8" : "application/json";
    return fetchWithTimeout(
      endpoint,
      {
        method: "POST",
        redirect: "follow",
        headers: { "Content-Type": contentType },
        body: JSON.stringify(Object.assign({ action: action }, payloadObj))
      },
      28000
    ).then(function (res) {
      return res.text().then(function (txt) {
        var data = null;
        try {
          data = JSON.parse(txt);
        } catch (_e) { }
        if (!res.ok && (!data || data.ok === false)) {
          var httpErr = new Error((data && data.error) || "Máy chủ trả về mã lỗi " + res.status);
          httpErr.status = res.status;
          throw httpErr;
        }
        return data;
      });
    });
  }

  function submitRecordModal() {
    var modalState = state.recordModalState;
    if (!modalState || modalState.submitting) return;

    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      dom.recordModalBanner.hidden = false;
      dom.recordModalBannerText.textContent = "Thiết bị đang Offline — cần kết nối mạng để ghi/sửa trực tiếp lên Google Sheet.";
      return;
    }

    var formDataObj = {};
    var hasAnyValue = false;
    dom.recordModalFields.querySelectorAll("[data-col-name]").forEach(function (group) {
      var colName = group.getAttribute("data-col-name");
      if (!colName) return;
      var sel = group.querySelector("[data-field-select]");
      if (sel) {
        var valSel = sel.value === "__CUSTOM__"
          ? (group.querySelector("[data-field-custom]").value || "").trim()
          : sel.value.trim();
        if (valSel) hasAnyValue = true;
        formDataObj[colName] = valSel;
        return;
      }
      var el = group.querySelector("[data-field-input]");
      if (!el || el.disabled) return;
      var v = el.value.trim();
      if (v) hasAnyValue = true;
      formDataObj[colName] = v;
    });

    if (!hasAnyValue) {
      dom.recordModalBanner.hidden = false;
      dom.recordModalBannerText.textContent = "Vui lòng nhập ít nhất một trường thông tin.";
      return;
    }

    var desc = getPartDescriptor(modalState.partKey);
    modalState.submitting = true;
    dom.recordSaveBtn.disabled = true;
    dom.recordSaveBtn.textContent = "Đang lưu lên Google Sheet...";
    dom.recordModalBanner.hidden = true;

    var action = modalState.mode === "edit" ? "updateRow" : "addRow";
    var reqPayload = {
      tab: desc.tabName,
      gid: desc.gid,
      data: formDataObj
    };
    if (modalState.mode === "edit" && modalState.row) {
      reqPayload.rowNumber = modalState.row._row || "";
      reqPayload.idValue = modalState.row["ID"] || "";
      reqPayload.originalRow = modalState.row;
    }

    sendSheetMutationRequest(action, reqPayload)
      .then(function (resData) {
        modalState.submitting = false;
        dom.recordSaveBtn.disabled = false;
        dom.recordSaveBtn.textContent = modalState.mode === "edit" ? "Lưu thay đổi lên Sheet" : "Thêm mới vào Sheet";

        if (!resData || resData.ok === false) {
          throw new Error((resData && resData.error) || "Không thể cập nhật dữ liệu lên Google Sheet.");
        }

        desc.applyLocalChange(modalState.mode, modalState.row, resData.row);
        closeRecordModal();
        showToast(modalState.mode === "edit" ? "Đã cập nhật dòng trên Google Sheet" : "Đã thêm dòng mới lên Google Sheet");
      })
      .catch(function (err) {
        modalState.submitting = false;
        dom.recordSaveBtn.disabled = false;
        dom.recordSaveBtn.textContent = modalState.mode === "edit" ? "Lưu thay đổi lên Sheet" : "Thêm mới vào Sheet";
        dom.recordModalBanner.hidden = false;
        dom.recordModalBannerText.textContent = (err && err.message) || "Không thể ghi lên Google Sheet.";
      });
  }

  function handleDeleteDetailRow(detailCtx) {
    if (!detailCtx || !detailCtx.row) return;
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      showToast("Thiết bị đang Offline — không thể xóa dòng trên Google Sheet");
      return;
    }
    var desc = getPartDescriptor(detailCtx.partKey);
    var preview =
      detailCtx.row["CONTENT"] ||
      detailCtx.row["Nội dụng WO"] ||
      detailCtx.row["TÊN HÓA CHẤT"] ||
      detailCtx.row["P/N"] ||
      detailCtx.row["A/C"] ||
      detailCtx.row["AC"] ||
      "dòng này";
    var ok = window.confirm("Bạn chắc chắn muốn XÓA vĩnh viễn '" + preview + "' khỏi " + desc.label + "?");
    if (!ok) return;

    if (dom.detailDeleteBtn) {
      dom.detailDeleteBtn.disabled = true;
      dom.detailDeleteBtn.textContent = "Đang xóa...";
    }

    sendSheetMutationRequest("deleteRow", {
      tab: desc.tabName,
      gid: desc.gid,
      rowNumber: detailCtx.row._row || "",
      idValue: detailCtx.row["ID"] || "",
      originalRow: detailCtx.row
    })
      .then(function (resData) {
        if (dom.detailDeleteBtn) {
          dom.detailDeleteBtn.disabled = false;
          dom.detailDeleteBtn.textContent = "Xóa dòng";
        }
        if (!resData || resData.ok === false) {
          throw new Error((resData && resData.error) || "Không thể xóa dòng trên Google Sheet.");
        }
        desc.applyLocalChange("delete", detailCtx.row, null);
        closeDetailModal();
        showToast("Đã xóa dòng khỏi Google Sheet");
      })
      .catch(function (err) {
        if (dom.detailDeleteBtn) {
          dom.detailDeleteBtn.disabled = false;
          dom.detailDeleteBtn.textContent = "Xóa dòng";
        }
        showToast((err && err.message) || "Xóa thất bại");
      });
  }

  /* =========================================================
     TRỢ LÝ AI CHATBOX (GEMINI FREE TIER + MINI-RAG CỤC BỘ)
     ========================================================= */

  var aiChatState = {
    open: false,
    sending: false,
    lastAcCode: "",
    history: []
  };

  function bindAiChatEvents() {
    if (!dom.aiChatFab || !dom.aiChatPanel) return;

    dom.aiChatFab.addEventListener("click", function () {
      toggleAiChatPanel(!aiChatState.open);
    });

    dom.aiChatCloseBtn.addEventListener("click", function () {
      toggleAiChatPanel(false);
    });

    dom.aiChatClearBtn.addEventListener("click", function () {
      clearAiChat();
    });

    dom.aiChatPanel.querySelectorAll(".ai-starter-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var promptText = btn.getAttribute("data-prompt") || btn.textContent.trim();
        if (promptText) sendAiChatMessage(promptText);
      });
    });

    dom.aiChatForm.addEventListener("submit", function (e) {
      e.preventDefault();
      var text = (dom.aiChatInput.value || "").trim();
      if (!text || aiChatState.sending) return;
      dom.aiChatInput.value = "";
      dom.aiChatInput.style.height = "auto";
      sendAiChatMessage(text);
    });

    dom.aiChatInput.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        dom.aiChatForm.requestSubmit ? dom.aiChatForm.requestSubmit() : dom.aiChatForm.dispatchEvent(new Event("submit"));
      } else if (e.key === "Escape") {
        toggleAiChatPanel(false);
      }
    });

    dom.aiChatInput.addEventListener("input", function () {
      dom.aiChatInput.style.height = "auto";
      dom.aiChatInput.style.height = Math.min(110, dom.aiChatInput.scrollHeight) + "px";
    });
  }

  function ensureChatDatasetsReady() {
    var tasks = [];
    if (!state.confLoaded && !state.confLoading && typeof loadConfData === "function") {
      tasks.push(loadConfData(false));
    }
    if (!state.pnLoaded && !state.pnLoading && typeof loadPnData === "function") {
      tasks.push(loadPnData(false));
    }
    if (!state.ctLoaded && !state.ctLoading && typeof loadCreatTaskData === "function") {
      tasks.push(loadCreatTaskData(false));
    }
    if (!state.chemLoaded && !state.chemLoading && typeof loadChemData === "function") {
      tasks.push(loadChemData(false));
    }

    var waitInFlight = new Promise(function (resolve) {
      var started = Date.now();
      function check() {
        if (
          (!state.loading && !state.confLoading && !state.pnLoading && !state.ctLoading && !state.chemLoading) ||
          Date.now() - started >= 4500
        ) {
          resolve();
          return;
        }
        setTimeout(check, 120);
      }
      check();
    });

    if (tasks.length === 0) return waitInFlight;
    var allDone = Promise.all(tasks).then(function () { return waitInFlight; });
    var capWait = new Promise(function (resolve) {
      setTimeout(resolve, 4500);
    });
    return Promise.race([allDone, capWait]);
  }

  function toggleAiChatPanel(open) {
    if (!dom.aiChatPanel || !dom.aiChatFab) return;
    aiChatState.open = Boolean(open);
    dom.aiChatPanel.hidden = !aiChatState.open;
    dom.aiChatFab.setAttribute("aria-expanded", String(aiChatState.open));
    if (aiChatState.open) {
      // Đảm bảo dữ liệu cả 4 bảng sẵn sàng cho Mini-RAG
      ensureChatDatasetsReady();
      setTimeout(function () {
        if (dom.aiChatInput) dom.aiChatInput.focus();
      }, 60);
    }
  }

  function clearAiChat() {
    aiChatState.history = [];
    aiChatState.lastAcCode = "";
    if (!dom.aiChatMessages) return;
    dom.aiChatMessages.innerHTML = "";
    if (dom.aiChatWelcome) {
      dom.aiChatWelcome.hidden = false;
      dom.aiChatMessages.appendChild(dom.aiChatWelcome);
    }
  }

  function renderAiInlineContent(parent, text, refCodes) {
    var segments = Engine.parseAiInlineSegments
      ? Engine.parseAiInlineSegments(text, refCodes)
      : [{ type: "text", value: String(text || "") }];

    segments.forEach(function (seg) {
      if (!seg || !seg.value) return;
      if (seg.type === "code") {
        var codeBtn = document.createElement("button");
        codeBtn.type = "button";
        codeBtn.className = "ai-inline-code" + (seg.bold ? " is-bold" : "");
        codeBtn.title = "Bấm để sao chép mã";
        codeBtn.textContent = seg.value;
        codeBtn.addEventListener("click", function () {
          copyToClipboard(seg.value, "Mã");
        });
        parent.appendChild(codeBtn);
      } else if (seg.type === "bold") {
        var strong = document.createElement("strong");
        strong.textContent = seg.value;
        parent.appendChild(strong);
      } else {
        parent.appendChild(document.createTextNode(seg.value));
      }
    });
  }

  function renderAiFormattedBubble(bubble, text, references) {
    var blocks = Engine.parseAiAnswerBlocks ? Engine.parseAiAnswerBlocks(text) : [];
    if (!blocks || blocks.length === 0) {
      bubble.textContent = text;
      return;
    }

    var refCodes = Array.isArray(references)
      ? references.map(function (r) { return r && r.code ? String(r.code).trim() : ""; }).filter(Boolean)
      : [];

    bubble.classList.add("is-rich");
    blocks.forEach(function (block) {
      if (block.type === "heading") {
        var h = document.createElement("div");
        h.className = "ai-msg-heading";
        renderAiInlineContent(h, block.text, refCodes);
        bubble.appendChild(h);
      } else if (block.type === "list") {
        var listEl = document.createElement(block.ordered ? "ol" : "ul");
        listEl.className = "ai-msg-list" + (block.ordered ? " is-ordered" : "");
        (block.items || []).forEach(function (itemText) {
          var li = document.createElement("li");
          renderAiInlineContent(li, itemText, refCodes);
          listEl.appendChild(li);
        });
        bubble.appendChild(listEl);
      } else {
        var p = document.createElement("p");
        p.className = "ai-msg-p";
        renderAiInlineContent(p, block.text, refCodes);
        bubble.appendChild(p);
      }
    });
  }

  function appendAiMessageBubble(role, opts) {
    if (!dom.aiChatMessages) return null;
    if (dom.aiChatWelcome) dom.aiChatWelcome.hidden = true;

    var wrap = document.createElement("div");
    wrap.className = "ai-msg is-" + role + (opts && opts.isError ? " is-error" : "");

    var bubble = document.createElement("div");
    bubble.className = "ai-msg-bubble";
    bubble.textContent = (opts && opts.text) || "";
    var msgText = (opts && opts.text) || "";
    if (role === "assistant" && !(opts && opts.isError) && Engine.parseAiAnswerBlocks) {
      renderAiFormattedBubble(bubble, msgText, opts && opts.references);
    } else {
      bubble.textContent = msgText;
    }
    wrap.appendChild(bubble);

    if (opts && opts.groundingLabel) {
      var groundEl = document.createElement("div");
      groundEl.className = "ai-grounding-note";
      groundEl.textContent = opts.groundingLabel;
      wrap.appendChild(groundEl);
    }

    if (opts && Array.isArray(opts.references) && opts.references.length > 0) {
      var refRow = document.createElement("div");
      refRow.className = "ai-ref-list";
      opts.references.forEach(function (ref) {
        if (!ref || !ref.code) return;
        var chipBtn = document.createElement("button");
        chipBtn.type = "button";
        chipBtn.className = "ai-ref-chip";
        chipBtn.title = (ref.summary || "") + " — Bấm để sao chép";
        chipBtn.textContent = (ref.kind ? ref.kind + ": " : "") + ref.code;
        chipBtn.addEventListener("click", function () {
          copyToClipboard(ref.code, ref.kind || "Mã");
        });
        refRow.appendChild(chipBtn);
      });
      wrap.appendChild(refRow);
    }

    var rawDraft = opts && opts.draftTask;
    var draft = rawDraft && (rawDraft.wo || rawDraft.reply || rawDraft.doc || rawDraft.woItem || rawDraft.workType)
      ? (Engine.normalizeAiDraftForPart2 ? Engine.normalizeAiDraftForPart2(rawDraft, state.confRows) : rawDraft)
      : null;
    if (draft && (draft.wo || draft.reply || draft.doc)) {
      var card = document.createElement("div");
      card.className = "ai-draft-card";

      function addDraftLine(label, val) {
        if (!val) return;
        var line = document.createElement("div");
        line.className = "ai-draft-line";
        var strong = document.createElement("strong");
        strong.textContent = label + ": ";
        line.appendChild(strong);
        line.appendChild(document.createTextNode(val));
        card.appendChild(line);
      }

      addDraftLine("AC", draft.ac);
      addDraftLine("Vị trí", draft.location);
      addDraftLine("Nội dụng WO", draft.wo);
      addDraftLine("Tài liệu", draft.doc);
      addDraftLine("Trả lời", draft.reply);

      var applyBtn = document.createElement("button");
      applyBtn.type = "button";
      applyBtn.className = "btn btn-primary ai-draft-apply-btn";
      applyBtn.textContent = "Điền vào Phần 2 (Tạo Task)";
      applyBtn.addEventListener("click", function () {
        applyAiDraftToPart2(draft);
      });
      card.appendChild(applyBtn);
      wrap.appendChild(card);
    }

    dom.aiChatMessages.appendChild(wrap);
    dom.aiChatMessages.scrollTop = dom.aiChatMessages.scrollHeight;
    return wrap;
  }

  function applyAiDraftToPart2(draft) {
    if (!draft) return;
    var norm = Engine.normalizeAiDraftForPart2
      ? Engine.normalizeAiDraftForPart2(draft, state.confRows)
      : draft;

    // Xóa bản nháp cũ để restorePart2DraftIfEmpty không ghi đè dữ liệu AI vừa điền
    clearPart2DraftStorage();
    switchPart("part2");

    if (dom.createTaskForm) dom.createTaskForm.reset();

    dom.ctAcInput.value = norm.ac ? String(norm.ac).trim() : "";
    dom.ctWorkTypeInput.value = norm.workType ? String(norm.workType).trim() : "";
    dom.ctLocationInput.value = norm.location ? String(norm.location).trim() : "";
    dom.ctWoItemInput.value = norm.woItem ? String(norm.woItem).trim() : "";
    dom.ctWoCondInput.value = norm.woCond ? String(norm.woCond).trim() : "";
    dom.ctDocInput.value = norm.doc ? String(norm.doc).trim() : "";
    dom.ctReplyDetailInput.value = norm.replyDetail ? String(norm.replyDetail).trim() : "";
    dom.ctRevInput.value = norm.rev ? String(norm.rev).trim() : "";
    dom.ctWoInput.value = norm.wo ? String(norm.wo).trim() : "";
    dom.ctReplyInput.value = norm.reply ? String(norm.reply).trim() : "";

    state.woManualEdited = Boolean(norm.woManualLocked);
    state.replyManualEdited = Boolean(norm.replyManualLocked);
    state.replyDetailManualEdited = Boolean(dom.ctReplyDetailInput.value);
    state.selectedDocCode = dom.ctDocInput.value;
    state.docSuggestCollapsed = Boolean(dom.ctDocInput.value);

    updateWorkTypeChipState();
    updateLocationChipState();
    updateWoBuilderChipStates();
    updateReplyDetailChipState();
    updateRevChipState();
    refreshPart2Helpers();
    scheduleSavePart2Draft();

    if (window.innerWidth < 960) {
      toggleAiChatPanel(false);
    }
    showToast("Đã điền bản nháp vào Phần 2 — kiểm tra & sửa lại nếu cần");
    dom.ctWoInput.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function sendAiChatMessage(text) {
    if (aiChatState.sending) return;
    appendAiMessageBubble("user", { text: text });

    var chatEndpoint = Config.VERCEL_CHAT_ENDPOINT || "/api/chat";
    if (window.location.protocol === "file:" || state.apiMissing404) {
      appendAiMessageBubble("assistant", {
        isError: true,
        text: "Chatbox AI chỉ hoạt động khi chạy qua Vercel (/api/chat) có gắn biến môi trường GEMINI_API_KEY."
      });
      return;
    }

    aiChatState.sending = true;
    dom.aiChatSendBtn.disabled = true;
    dom.aiChatInput.disabled = true;

    var loadingEl = appendAiMessageBubble("assistant", { text: "Đang tra cứu dữ liệu & soạn câu trả lời..." });

    var activeScreenAc =
      (dom.ctAcInput && dom.ctAcInput.value.trim()) ||
      (dom.pnAcInput && dom.pnAcInput.value.trim()) ||
      (dom.confAcFilter && dom.confAcFilter.value.trim()) ||
      "";
    var fallbackAc = aiChatState.lastAcCode || activeScreenAc;

    function buildPayloadAndRequest() {
      var contextData = Engine.buildAiChatContext
        ? Engine.buildAiChatContext({
          query: text,
          taskRows: state.rows,
          pnRows: state.pnRows,
          chemRows: state.chemRows,
          confRows: state.confRows,
          ctRows: state.ctRows,
          fallbackAcCode: fallbackAc
        })
        : {};
      if (contextData && contextData.detectedAcCode) {
        aiChatState.lastAcCode = contextData.detectedAcCode;
      }

      var payloadBody = JSON.stringify({
        message: text,
        history: aiChatState.history.slice(-4),
        context: contextData
      });

      function requestAiOnce() {
        return fetchWithTimeout(
          chatEndpoint,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: payloadBody
          },
          26000
        ).then(function (res) {
          return res.text().then(function (txt) {
            var parsed = null;
            try {
              parsed = JSON.parse(txt);
            } catch (_e) { }
            return { ok: res.ok, status: res.status, data: parsed };
          });
        });
      }

      return requestAiOnce().then(function (result) {
        if (result.status === 504 || result.status === 503 || result.status === 429) {
          if (loadingEl) {
            var b = loadingEl.querySelector(".ai-msg-bubble");
            if (b) b.textContent = "Gemini phản hồi chậm/bận, đang tự động thử lại...";
          }
          return new Promise(function (resolve) {
            setTimeout(resolve, 900);
          }).then(requestAiOnce);
        }
        return result;
      }, function (err) {
        if (err && err.isTimeout) {
          if (loadingEl) {
            var b2 = loadingEl.querySelector(".ai-msg-bubble");
            if (b2) b2.textContent = "Quá thời gian phản hồi, đang tự động thử lại...";
          }
          return requestAiOnce();
        }
        throw err;
      });
    }

    ensureChatDatasetsReady()
      .then(buildPayloadAndRequest)
      .then(function (result) {
        if (loadingEl && loadingEl.parentNode) loadingEl.parentNode.removeChild(loadingEl);
        var data = result.data || {};
        if (!result.ok || !data.ok) {
          var errText = data.error || ("Máy chủ trả về mã lỗi " + result.status);
          if (data.unconfigured) {
            errText =
              "Chưa gắn GEMINI_API_KEY trên Vercel.\n" +
              "Cách bật Free Tier (0đ):\n" +
              "1. Vào aistudio.google.com → Create API key.\n" +
              "2. Vào Vercel → Settings → Environment Variables → thêm GEMINI_API_KEY rồi Redeploy.";
          }
          appendAiMessageBubble("assistant", { isError: true, text: errText });
          return;
        }

        var reply = data.reply || {};
        if (reply.draftTask && reply.draftTask.ac) {
          aiChatState.lastAcCode = String(reply.draftTask.ac).trim();
        }
        var g = data.grounding || null;
        var groundingLabel = "";
        if (g) {
          var acInfo = g.detectedAcCode
            ? g.detectedAcCode + (g.detectedType ? " (" + g.detectedType + ")" : "")
            : (g.detectedType || "Toàn bộ tàu");
          groundingLabel =
            "Đang rà soát trên: " + acInfo +
            " • " + (g.taskCount || 0) + " Task" +
            " • " + (g.partCount || 0) + " P/N" +
            (g.chemCount ? " • " + g.chemCount + " Hóa chất" : "") +
            (g.ctCount ? " • " + g.ctCount + " mẫu cũ" : "");
        }
        var answerText = reply.answer || "Đã xử lý xong.";
        aiChatState.history.push({ role: "user", text: text });
        aiChatState.history.push({ role: "assistant", text: answerText });

        appendAiMessageBubble("assistant", {
          text: answerText,
          groundingLabel: groundingLabel,
          references: reply.references || [],
          draftTask: reply.draftTask || null
        });
      })
      .catch(function (err) {
        if (loadingEl && loadingEl.parentNode) loadingEl.parentNode.removeChild(loadingEl);
        appendAiMessageBubble("assistant", {
          isError: true,
          text: (err && err.message) || "Không thể kết nối tới trợ lý AI (/api/chat)."
        });
      })
      .then(function () {
        aiChatState.sending = false;
        dom.aiChatSendBtn.disabled = false;
        dom.aiChatInput.disabled = false;
        if (aiChatState.open && dom.aiChatInput) dom.aiChatInput.focus();
      });
  }

  init();
})();
