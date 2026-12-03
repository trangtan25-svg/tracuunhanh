# Feature Specification: SheetSearch Portal — DATA TASK SEARCH (Two-Part Structure)

**Feature Branch**: `001-sheet-search-portal`
**Updated**: 2026-12-03
**Status**: Approved for Implementation
**Input**: Tối ưu hóa giao diện theo dữ liệu thực tế Google Sheet (`TRACUUNHANH` — cấu hình tàu bay `A/C`, `TYPE AC`, `MSN`, `IFE`, `FAK`, `MEDICAL KIT`, `EEL`, `SEAT COVER`, `C-LASS`, `YD-CLASS`, `Y-CLASS`, `OFCR`, `OFAR`, `CONF RÈM`, `CONF THẢM`, `SỐ GHẾ`), chia làm 2 phần rõ ràng:
- **Phần 1: Trả lời nhanh** dựa trên dữ liệu cấu hình đã kết nối.
- **Phần 2: Tra cứu dữ liệu khác** (khung chờ, chưa triển khai chi tiết ở giai đoạn này).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Phần 1: Trả lời nhanh cấu hình theo mã tàu bay / thiết bị (Priority: P1)

Là một trong 8–10 nhân sự kỹ thuật/khai thác dùng Điện thoại, iPad hoặc Máy tính, tôi mở trang là vào thẳng **Phần 1: Trả lời nhanh**, gõ mã tàu bay (vd: `A897`, `B218`, `A323`) hoặc mã thiết bị (`FAK`, `EEL`, `SEAT COVER`, `MSN`), hoặc bấm nhanh chip dòng máy bay (`ATR72`, `A321`, `A350`, `B787`), và nhận ngay **Thẻ Trả Lời Nhanh** gom nhóm thông số dễ đọc trong 2 giây.

**Independent Test**: Nhập `"A897"` hoặc `"B218"` hoặc `"thales"` -> hiện Thẻ Trả Lời Nhanh ở đầu kết quả với 3 nhóm thông số rõ ràng (`Thiết bị & An toàn`, `Nội thất & Ghế`, `Khoang & Khác`) và hỗ trợ sao chép nhanh từng giá trị.

---

### User Story 2 - Chuẩn hóa tiêu đề cột tự động & Nhóm thông số tìm kiếm nhanh (Priority: P1)

Khi dữ liệu Google Sheet có Dòng 1 là số thứ tự (`1..17`) và Dòng 2 là tên cột thật (`A/C`, `TYPE AC`, `MSN`, ...), hệ thống tự động chuẩn hóa để hiển thị đúng tên cột chuyên môn và cung cấp **Bộ lọc nhóm thông số** (`Tất cả`, `FAK & Medical`, `EEL & Seat Cover`, `Ghế & Class`, `Rèm, Thảm & OFCR/OFAR`) giúp màn hình điện thoại/iPad không bị quá tải 17 cột.

---

### User Story 3 - Phần 2: Tạo Task & Lưu vào Google Sheet `creat task` (Priority: P1)

Là một trong 8–10 nhân sự dùng web cùng lúc trên Điện thoại, iPad hoặc Máy tính, tôi chuyển sang **Phần 2: Tạo Task**, nhập mã tàu `AC` (có gợi ý tự động từ `DATA CONF`), `Nội dụng WO`, `Loại công việc`, `Vị trí`, chọn nhanh mã `Tài liệu` (được gợi ý tự động từ `DATA  TASK SEARCH`), tạo sẵn `Nội dung trả lời`, rồi bấm **Lưu vào Google Sheet**. Hệ thống dùng `LockService` để ghi an toàn vào tab `creat task` (`gid=1750926827`) mà không bị ghi đè khi nhiều người tạo cùng lúc, và hiển thị danh sách task vừa tạo để cả nhóm cùng xem.

## Functional Requirements

- **FR-001**: Giao diện chính chia rõ 2 tab/phần: **Phần 1: Trả lời nhanh** (mặc định mở) và **Phần 2: Tra cứu dữ liệu khác** (trạng thái chờ).
- **FR-002**: Hỗ trợ `normalizeDataset()` tự nhận diện khi Dòng 1 của Google Sheet chỉ là số thứ tự (`1, 2, 3...`) và nâng Dòng 2 lên làm tiêu đề cột chuẩn.
- **FR-003**: Trong Phần 1, khi có truy vấn tìm kiếm (hoặc chọn một bản ghi), hiển thị **Thẻ Trả Lời Nhanh (Quick Answer Card)** gom nhóm thông tin quan trọng (`A/C`, `TYPE A/C`, `MSN`, `SỐ GHẾ`, `IFE`, `FAK`, `MEDICAL KIT`, `EEL`, `SEAT COVER`, `C-LASS`, `YD-CLASS`, `Y-CLASS`, `OFCR`, `OFAR`, `CONF RÈM`, `CONF THẢM`).
- **FR-004**: Cung cấp bộ lọc nhanh theo **Dòng tàu bay (`TYPE AC`: `ATR72`, `A321`, `A350`, `B787`)** và **Nhóm thông số hiển thị** để tối ưu đọc trên Điện thoại (`375px`), iPad (`768px–1023px`) và Máy tính (`>=1024px`).
- **FR-005**: Duy trì cơ chế đọc chỉ đọc qua `/api/sheet` (biến môi trường Vercel `APPS_SCRIPT_URL`) + `CacheService` / `LockService` trong `Code.gs` cho 8–10 người dùng đồng thời.
