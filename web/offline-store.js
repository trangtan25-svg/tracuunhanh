(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.SheetOfflineStore = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var DB_NAME = "tracuunhanh_offline_v1";
  var STORE_NAME = "kv";
  var DB_VERSION = 1;

  // Giữ cache qua cả 1 ca làm việc dài (12 giờ); sau 5 phút nếu có mạng sẽ tự làm mới ngầm
  var SHIFT_TTL_MS = 12 * 60 * 60 * 1000;
  var STALE_REVALIDATE_MS = 5 * 60 * 1000;

  var KEY_PREFIX = "tracuunhanh_kv_";
  var OUTBOX_KEY = "part2_outbox_v1";
  var DRAFT_KEY = "part2_draft_v1";

  var memoryFallback = {};
  var dbPromise = null;

  function openDb() {
    if (typeof indexedDB === "undefined") {
      return Promise.resolve(null);
    }
    if (dbPromise) return dbPromise;

    dbPromise = new Promise(function (resolve) {
      try {
        var req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = function (e) {
          var db = e.target.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME);
          }
        };
        req.onsuccess = function (e) {
          resolve(e.target.result);
        };
        req.onerror = function () {
          dbPromise = null;
          resolve(null);
        };
        req.onblocked = function () {
          resolve(null);
        };
      } catch (_e) {
        resolve(null);
      }
    });

    return dbPromise;
  }

  function lsGet(key) {
    try {
      if (typeof localStorage !== "undefined") {
        var raw = localStorage.getItem(KEY_PREFIX + key);
        return raw ? JSON.parse(raw) : null;
      }
    } catch (_e) { }
    return Object.prototype.hasOwnProperty.call(memoryFallback, key) ? memoryFallback[key] : null;
  }

  function lsSet(key, val) {
    memoryFallback[key] = val;
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(KEY_PREFIX + key, JSON.stringify(val));
        return true;
      }
    } catch (_e) { }
    return false;
  }

  function lsRemove(key) {
    delete memoryFallback[key];
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.removeItem(KEY_PREFIX + key);
      }
    } catch (_e) { }
  }

  function idbGet(key) {
    return openDb().then(function (db) {
      if (!db) return lsGet(key);
      return new Promise(function (resolve) {
        try {
          var tx = db.transaction(STORE_NAME, "readonly");
          var store = tx.objectStore(STORE_NAME);
          var req = store.get(key);
          req.onsuccess = function () {
            resolve(req.result !== undefined ? req.result : lsGet(key));
          };
          req.onerror = function () {
            resolve(lsGet(key));
          };
        } catch (_e) {
          resolve(lsGet(key));
        }
      });
    });
  }

  function idbSet(key, value) {
    memoryFallback[key] = value;
    return openDb().then(function (db) {
      if (!db) {
        lsSet(key, value);
        return true;
      }
      return new Promise(function (resolve) {
        try {
          var tx = db.transaction(STORE_NAME, "readwrite");
          var store = tx.objectStore(STORE_NAME);
          var req = store.put(value, key);
          req.onsuccess = function () {
            // Với các dữ liệu nhỏ (draft/outbox), đồng bộ luôn sang localStorage làm lớp dự phòng kép
            if (key === OUTBOX_KEY || key === DRAFT_KEY) {
              lsSet(key, value);
            }
            resolve(true);
          };
          req.onerror = function () {
            lsSet(key, value);
            resolve(false);
          };
        } catch (_e) {
          lsSet(key, value);
          resolve(false);
        }
      });
    });
  }

  function idbDelete(key) {
    lsRemove(key);
    return openDb().then(function (db) {
      if (!db) return true;
      return new Promise(function (resolve) {
        try {
          var tx = db.transaction(STORE_NAME, "readwrite");
          var req = tx.objectStore(STORE_NAME).delete(key);
          req.onsuccess = function () { resolve(true); };
          req.onerror = function () { resolve(false); };
        } catch (_e) {
          resolve(false);
        }
      });
    });
  }

  function saveTabCache(tabKey, payload) {
    if (!tabKey || !payload || !payload.data) return Promise.resolve(false);
    var record = {
      savedAt: Number(payload.savedAt) || Date.now(),
      url: String(payload.url || ""),
      gid: String(payload.gid || ""),
      tabName: String(payload.tabName || ""),
      data: payload.data
    };
    return idbSet("tab_" + tabKey, record);
  }

  function loadTabCache(tabKey) {
    if (!tabKey) return Promise.resolve(null);
    return idbGet("tab_" + tabKey).then(function (rec) {
      if (!rec || !rec.data) return null;
      return rec;
    });
  }

  function clearTabCache(tabKey) {
    return idbDelete("tab_" + tabKey);
  }

  function isCacheFreshForShift(record, nowMs) {
    if (!record || !record.savedAt) return false;
    var now = Number(nowMs) || Date.now();
    return now - Number(record.savedAt) < SHIFT_TTL_MS;
  }

  function needsBackgroundRevalidate(record, nowMs) {
    if (!record || !record.savedAt) return true;
    var now = Number(nowMs) || Date.now();
    return now - Number(record.savedAt) >= STALE_REVALIDATE_MS;
  }

  function savePart2Draft(draft) {
    if (!draft || typeof draft !== "object") return Promise.resolve(false);
    return idbSet(DRAFT_KEY, Object.assign({}, draft, { updatedAt: Date.now() }));
  }

  function loadPart2Draft() {
    return idbGet(DRAFT_KEY).then(function (d) {
      return d && typeof d === "object" ? d : null;
    });
  }

  function clearPart2Draft() {
    return idbDelete(DRAFT_KEY);
  }

  function loadOutbox() {
    return idbGet(OUTBOX_KEY).then(function (list) {
      return Array.isArray(list) ? list : [];
    });
  }

  function enqueueOutboxItem(payload) {
    return loadOutbox().then(function (list) {
      var item = {
        localId: "q_" + Date.now() + "_" + Math.floor(Math.random() * 10000),
        createdAt: Date.now(),
        payload: payload
      };
      list.push(item);
      return idbSet(OUTBOX_KEY, list).then(function () {
        return { item: item, list: list };
      });
    });
  }

  function removeOutboxItem(localId) {
    return loadOutbox().then(function (list) {
      var next = list.filter(function (x) {
        return x && x.localId !== localId;
      });
      return idbSet(OUTBOX_KEY, next).then(function () {
        return next;
      });
    });
  }

  function formatSavedTime(ts) {
    if (!ts) return "";
    try {
      return new Date(Number(ts)).toLocaleTimeString("vi-VN", {
        hour: "2-digit",
        minute: "2-digit"
      });
    } catch (_e) {
      return "";
    }
  }

  return {
    SHIFT_TTL_MS: SHIFT_TTL_MS,
    STALE_REVALIDATE_MS: STALE_REVALIDATE_MS,
    saveTabCache: saveTabCache,
    loadTabCache: loadTabCache,
    clearTabCache: clearTabCache,
    isCacheFreshForShift: isCacheFreshForShift,
    needsBackgroundRevalidate: needsBackgroundRevalidate,
    savePart2Draft: savePart2Draft,
    loadPart2Draft: loadPart2Draft,
    clearPart2Draft: clearPart2Draft,
    loadOutbox: loadOutbox,
    enqueueOutboxItem: enqueueOutboxItem,
    removeOutboxItem: removeOutboxItem,
    formatSavedTime: formatSavedTime
  };
});
