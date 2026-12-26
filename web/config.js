/**
 * Cấu hình kết nối dữ liệu Google Sheet cho Website Tra Cứu Nhanh.
 */
window.SHEET_SEARCH_CONFIG = {
  APPS_SCRIPT_URL: "",
  VERCEL_API_ENDPOINT: "/api/sheet",
  VERCEL_CHAT_ENDPOINT: "/api/chat",
  // GID của các tab trong file TRACUUNHANH
  DEFAULT_GID: "146305735",       // DATA  TASK SEARCH
  DATA_CONF_GID: "2097957767",    // DATA CONF (tra dòng tàu bay cho AC)
  CREAT_TASK_GID: "1750926827",   // creat task
  DATA_PN_TAB: "search pn",       // Tên tab tra cứu Part Number
  DATA_PN_GID: "",                // Tự động nhận diện từ availableTabs (hoặc điền tay GID nếu muốn)
  DATA_CHEM_TAB: "hoa chat",      // Tên tab tra cứu hóa chất
  DATA_CHEM_GID: "",              // Tự động nhận diện từ availableTabs (hoặc điền tay GID nếu muốn)
  APP_TITLE: "DATA TASK SEARCH",
  APP_SUBTITLE: "Tra cứu nhanh & Tạo Task • Máy tính, iPad, Điện thoại",
  PAGE_SIZE: 24,
  CLIENT_CACHE_TTL_SECONDS: 120
};
