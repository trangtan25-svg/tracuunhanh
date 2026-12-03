# Feature Specification: SheetSearch Portal (Google Sheets Search Website)

**Feature Branch**: `001-sheet-search-portal`
**Created**: 2026-12-03
**Status**: Approved for Implementation
**Input**: Website tìm kiếm dữ liệu dựa trên database Google Sheet, giao diện thân thiện cho máy tính, iPad, điện thoại, chỉ có chức năng tìm kiếm, phù hợp 8–10 người dùng đồng thời, kết nối qua Google Apps Script Web App.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Instant Multi-Field Search Across Google Sheet Data (Priority: P1)

As one of 8–10 concurrent staff/users on phone, iPad, or desktop, I open the website, type a keyword (with or without Vietnamese diacritics), and immediately see matching rows from the Google Sheet without reloading the page.

**Why this priority**: Core purpose of the product — searching Google Sheet records quickly and accurately.

**Independent Test**: Open the site in Demo Mode or connected to an Apps Script URL, enter a keyword (e.g. accented or unaccented Vietnamese text), and verify matching records appear within `< 300ms` (cached) with matched terms highlighted.

**Acceptance Scenarios**:

1. **Given** the user is on the home page, **When** they type a keyword into the search bar, **Then** results filter/fetch automatically (200ms debounce) or on Enter, showing total match count and highlighted text.
2. **Given** a record contains Vietnamese diacritics (e.g., `"Nguyễn Văn An"`), **When** the user types `"nguyen van an"` without accents, **Then** the system matches the record accurately.
3. **Given** no records match the query, **When** search completes, **Then** a helpful empty state appears with quick suggestion chips and a "Xóa bộ lọc" (Clear) action.

---

### User Story 2 - Seamless Responsive Layout on Phone, iPad, and Desktop (Priority: P1)

As a user switching between a smartphone (`375px`), iPad (`768px–1024px`), and desktop (`1280px+`), I see an interface tailored to my screen without horizontal scrolling or tiny buttons.

**Why this priority**: Explicitly required in Requirement #1 ("phù hợp với ipad, máy tính, điện thoại").

**Independent Test**: Render at `375×812`, `768×1024`, `1024×768`, and `1440×900`. Confirm zero horizontal overflow, card layout on phone, 2-column cards on iPad, and structured data table (with card view toggle) on desktop, with all buttons `>= 44px` height on touch viewports.

**Acceptance Scenarios**:

1. **Given** a mobile viewport (`< 768px`), **When** results load, **Then** records display as clean vertical cards with labeled key-value fields and `>= 44px` tap targets.
2. **Given** an iPad viewport (`768px – 1023px`), **When** results load, **Then** cards arrange in a balanced 2-column grid (or user-selected view) with sticky search header.
3. **Given** a desktop viewport (`>= 1024px`), **When** results load, **Then** records display in a scannable table with optional switch to card grid, plus click-to-open detail drawer/modal.

---

### User Story 3 - Column Filter, Detail Inspection & Concurrent Load Caching (Priority: P2)

As a user among 8–10 simultaneous users, I can narrow search to a specific column (or category chip), click any row/card to inspect full record details cleanly, and refresh data manually when needed without overloading Google Sheets.

**Why this priority**: Improves precision on wide sheets while keeping Google Apps Script fast and within quota for 8–10 concurrent users.

**Independent Test**: Simulate 10 concurrent `doGet` / API requests or rapid filter changes; verify cache hit behavior, column-specific search, and full-record detail modal/drawer on click.

**Acceptance Scenarios**:

1. **Given** the Google Sheet has multiple columns, **When** the user selects a specific column from the "Tìm theo cột" dropdown or filter chip, **Then** search restricts matching to that column.
2. **Given** a user taps/clicks a result card or table row, **When** the detail modal/drawer opens, **Then** all fields of that row are readable with copy-value buttons and keyboard `Esc` close support.
3. **Given** 8–10 users query within the same 60-second window, **When** `Code.gs` handles requests, **Then** cached JSON serves responses without re-reading the Sheet API repeatedly, and `LockService` serializes cache rebuilds.

---

### Edge Cases

- **Empty Google Sheet or missing header row**: Backend returns `{ ok: true, headers: [], rows: [], total: 0 }` and UI shows a clear "Chưa có dữ liệu" state.
- **Large sheet (> 100 KB JSON)**: `Code.gs` splits cached payload across chunk keys (`sheet_cache_0`, `sheet_cache_1`, ...) because Apps Script `CacheService` limits each value to 100 KB.
- **Slow or unreachable Apps Script URL**: Frontend shows a friendly status banner with retry button and allows falling back to Sample/Demo mode for testing.
- **Long URLs or multi-line notes in cells**: Clickable URLs open safely (`rel="noopener noreferrer"`), and long text wraps cleanly without breaking mobile card widths.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST provide a search-only web interface (no create/edit/delete forms).
- **FR-002**: System MUST connect to a Google Sheet via a Google Apps Script Web App (`doGet`) JSON API, and ALSO support an optional direct-hosted `Index.html` inside Apps Script as well as standalone static hosting.
- **FR-003**: System MUST dynamically adapt to whatever columns exist in Row 1 of the connected Google Sheet.
- **FR-004**: Search MUST support case-insensitive and Vietnamese diacritic-insensitive matching across all columns or a selected column.
- **FR-005**: Backend (`Code.gs`) MUST implement `CacheService` (with multi-chunk storage for large datasets) + `LockService` to reliably serve 8–10+ concurrent users without hitting Google Sheets read limits.
- **FR-006**: UI MUST be responsive across Mobile (`375px`), iPad (`768px` / `1024px`), and Desktop (`1440px`) with zero horizontal page overflow.
- **FR-007**: Clicking/tapping any record MUST open a responsive Detail Modal / Drawer showing all column values with one-tap Copy buttons.
- **FR-008**: System MUST include a realistic built-in Sample Data mode so the user can preview, test, and inspect the UX immediately before deploying Apps Script, plus a built-in setup modal/panel to paste & test their live Apps Script Web App URL.

### Key Entities

- **SheetDataset**: `{ sheetName: string, updatedAt: string, headers: string[], totalRows: number, rows: SheetRow[] }`
- **SheetRow**: `{ _rowNumber: number, [columnName: string]: string | number | boolean }`
- **SearchQuery**: `{ q: string, column: string, page: number, pageSize: number }`

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Search response on cached dataset completes in `< 50ms` client-side (when preloaded/cached) and `< 500ms` via Apps Script warm cache.
- **SC-002**: Zero horizontal page scroll (`scrollWidth <= innerWidth`) verified at `375px`, `768px`, `1024px`, and `1440px`.
- **SC-003**: All interactive controls meet minimum touch target size (`>= 44px` height on mobile/tablet) and WCAG AA text contrast (`>= 4.5:1`).
- **SC-004**: Unit tests verify Vietnamese diacritic normalization, multi-column search, pagination, and chunked cache logic.

## Assumptions

- The Google Sheet stores column headers in Row 1 and data starting from Row 2.
- Dataset size fits comfortably within standard team lookup sheets (up to ~5,000–10,000 rows; Apps Script `CacheService` chunking handles up to ~1–2 MB JSON cleanly, with server-side filtering fallback if larger).
- Users access the site via modern browsers on Windows/macOS, iPadOS Safari/Chrome, and iOS/Android mobile browsers.
