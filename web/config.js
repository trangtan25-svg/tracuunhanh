/**
 * Cấu hình kết nối dữ liệu Google Sheet cho Website Tra Cứu Nhanh.
 */
window.SHEET_SEARCH_CONFIG = {
  APPS_SCRIPT_URL: "",
  VERCEL_API_ENDPOINT: "/api/sheet",
  // GID của các tab trong file TRACUUNHANH
  DEFAULT_GID: "146305735",       // DATA  TASK SEARCH
  DATA_CONF_GID: "2097957767",    // DATA CONF
  DATA_PN_GID: "1203416369",      // DATA PN (chứa CMM & DOC REF)
  PN_HAY_DUNG_GID: "131689814",   // PN HAY DÙNG (chứa CMM & DOC REF)
  CREAT_TASK_GID: "1750926827",   // creat task
  APP_TITLE: "DATA TASK SEARCH",
  APP_SUBTITLE: "Tra cứu nhanh & Tạo Task • Máy tính, iPad, Điện thoại",
  PAGE_SIZE: 24,
  CLIENT_CACHE_TTL_SECONDS: 30
};
