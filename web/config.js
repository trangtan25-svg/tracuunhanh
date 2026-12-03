/**
 * Cấu hình kết nối Google Apps Script Web App.
 * Sau khi triển khai apps-script/Code.gs, dán URL Web App (/exec) vào APPS_SCRIPT_URL bên dưới
 * để cả 8-10 người dùng đều tự động kết nối Google Sheet khi mở trang.
 */
window.SHEET_SEARCH_CONFIG = {
  // Ví dụ: "https://script.google.com/macros/s/AKfycbx.../exec"
  APPS_SCRIPT_URL: "",
  // Tiêu đề hiển thị trên giao diện
  APP_TITLE: "Tra Cứu Dữ Liệu",
  APP_SUBTITLE: "Tìm kiếm nhanh từ Google Sheet trên Máy tính, iPad và Điện thoại",
  // Số kết quả mỗi trang
  PAGE_SIZE: 24,
  // Thời gian cache cục bộ phía trình duyệt (giây) để giảm tải khi người dùng thao tác liên tục
  CLIENT_CACHE_TTL_SECONDS: 45
};
