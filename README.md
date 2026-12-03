# SheetSearch Portal — Website Tìm Kiếm Dữ Liệu Từ Google Sheet

Website tìm kiếm dữ liệu nhẹ, thân thiện người dùng, tối ưu cho **Máy tính**, **iPad**, và **Điện thoại**, phục vụ ổn định **8–10 người dùng đồng thời** dựa trên **Google Apps Script Web App (`Code.gs`)**.

Dự án được xây dựng theo quy trình **Spec-Kit** (`.specify/memory/constitution.md`, `specs/001-sheet-search-portal/`) và chuẩn giao diện **UI-UX Pro Max** (`design-system/sheetsearch/MASTER.md`).

---

## Tính năng chính

- **Chỉ tập trung vào tìm kiếm (Search-only)**: Tìm kiếm tức thì (hỗ trợ gõ tiếng Việt **có dấu hoặc không dấu**), chọn lọc theo **từng cột** hoặc **chip gợi ý nhanh**, tô sáng từ khóa khớp, và bấm vào từng dòng/thẻ để xem chi tiết + sao chép nhanh.
- **Tương thích mọi thiết bị**:
  - **Điện thoại (`< 768px`)**: Bố cục thẻ dọc, nút bấm chạm tối thiểu `44×44px`, chữ `>= 16px` không bị Safari tự phóng to khi gõ.
  - **iPad (`768px – 1023px`)**: Lưới 2 cột cân đối, thanh tìm kiếm ghim cố định.
  - **Máy tính (`>= 1024px`)**: Bảng dữ liệu rõ ràng (có nút chuyển sang dạng thẻ), hỗ trợ phím tắt `/` để tìm nhanh và `Esc` để đóng chi tiết.
- **Tối ưu cho 8–10 người dùng đồng thời**:
  - `Code.gs` dùng `CacheService` (tự động chia nhỏ dữ liệu dưới giới hạn 100 KB/key) kết hợp `LockService.getScriptLock()` chống nghẽn khi nhiều người truy vấn cùng lúc.
  - Tự động nhận diện các cột từ **Dòng 1** của Google Sheet.

---

## Hướng dẫn triển khai Google Sheet (Cách A — Google Apps Script)

### Bước 1: Gắn Apps Script vào Google Sheet của bạn
1. Mở Google Sheet chứa dữ liệu của bạn (đảm bảo **Dòng 1** là tên các cột).
2. Trên thanh menu, chọn **Tiện ích mở rộng (Extensions)** → **Apps Script**.
3. Xóa code mặc định trong `Code.gs` và dán toàn bộ nội dung từ file [`apps-script/Code.gs`](./apps-script/Code.gs).
   - Nếu dữ liệu nằm ở tab khác tab đầu tiên, sửa `SHEET_NAME: "TênTabCủaBạn"` ở đầu file `Code.gs`.

### Bước 2: Chọn 1 trong 2 cách chạy website

#### Phương án 1 — Chạy trực tiếp 100% trên Google Apps Script (Không cần host web ngoài)
1. Trong trình soạn thảo Apps Script, nhấn nút **+** bên cạnh mục *Tệp* → chọn **HTML**, đặt tên chính xác là `Index` (tạo ra `Index.html`).
2. Dán toàn bộ nội dung file [`apps-script/Index.html`](./apps-script/Index.html) vào `Index.html` và lưu (`Ctrl + S`).
3. Nhấn **Triển khai (Deploy)** → **Triển khai mới (New deployment)** → chọn loại **Ứng dụng web (Web app)**:
   - **Thực thi dưới dạng (Execute as)**: `Tôi (Me)`
   - **Ai có quyền truy cập (Who has access)**: `Bất kỳ ai (Anyone)` (hoặc `Bất kỳ ai trong tổ chức` nếu dùng Google Workspace nội bộ).
4. Chia sẻ link `/exec` cho 8–10 thành viên dùng trực tiếp trên máy tính, iPad và điện thoại!

#### Phương án 2 — Deploy lên Vercel + dùng Biến môi trường `APPS_SCRIPT_URL` (Khuyên dùng)
Dự án đã có sẵn [`vercel.json`](./vercel.json) (`"outputDirectory": "web"`) và Serverless Function [`api/sheet.js`](./api/sheet.js):
1. Triển khai `apps-script/Code.gs` trong Google Sheet (*Tiện ích mở rộng → Apps Script → Triển khai → Ứng dụng web*) để lấy URL `/exec`.
2. Vào **Vercel Dashboard** → Import repo **`tracuunhanh`**.
3. Vào **Settings → Environment Variables** của dự án trên Vercel, thêm biến:
   - **Name**: `APPS_SCRIPT_URL`
   - **Value**: dán link `https://script.google.com/macros/s/.../exec` của bạn
4. Bấm **Deploy** (hoặc **Redeploy** nếu đã deploy trước đó). Toàn bộ 8–10 người dùng truy cập domain Vercel sẽ tự động lấy dữ liệu Google Sheet qua `/api/sheet` mà không bị lộ URL Apps Script ra trình duyệt!

---

## Kiểm thử cục bộ

```bash
node --test tests/search-engine.test.mjs
```

Chạy xem thử giao diện `web/` trên máy:
```bash
python -m http.server 8080 --directory web
```
Sau đó mở `http://localhost:8080` trên trình duyệt.
