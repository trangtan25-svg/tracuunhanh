/**
 * Cấu hình kết nối dữ liệu Google Sheet cho Website Tra Cứu Nhanh.
 */
window.SHEET_SEARCH_CONFIG = {
  APPS_SCRIPT_URL: "",
  VERCEL_API_ENDPOINT: "/api/sheet",
  // GID chính xác của tab "DATA  TASK SEARCH" trong file TRACUUNHANH
  DEFAULT_GID: "146305735",
  APP_TITLE: "DATA TASK SEARCH",
  APP_SUBTITLE: "Phần 1: Trả lời nhanh & tra cứu TASK • Máy tính, iPad, Điện thoại",
  PAGE_SIZE: 24,
  CLIENT_CACHE_TTL_SECONDS: 30
};
