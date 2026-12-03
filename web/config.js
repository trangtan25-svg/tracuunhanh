/**
 * Cấu hình kết nối dữ liệu Google Sheet.
 * - Khi deploy lên Vercel: chỉ cần thêm biến môi trường APPS_SCRIPT_URL trên Vercel Dashboard,
 *   website sẽ tự động gọi qua /api/sheet (giấu URL Apps Script, không cần sửa file này).
 * - Nếu muốn trỏ thẳng URL Apps Script (khi host tĩnh ở nơi khác ngoài Vercel), điền vào APPS_SCRIPT_URL.
 */
window.SHEET_SEARCH_CONFIG = {
  // Để trống ("") nếu dùng biến môi trường APPS_SCRIPT_URL trên Vercel (/api/sheet).
  APPS_SCRIPT_URL: "",
  // Endpoint proxy của Vercel
  VERCEL_API_ENDPOINT: "/api/sheet",
  // Tiêu đề hiển thị trên giao diện
  APP_TITLE: "Tra Cứu Dữ Liệu",
  APP_SUBTITLE: "Tìm kiếm nhanh từ Google Sheet trên Máy tính, iPad và Điện thoại",
  // Số kết quả mỗi trang
  PAGE_SIZE: 24,
  // Thời gian cache cục bộ phía trình duyệt (giây)
  CLIENT_CACHE_TTL_SECONDS: 45
};
