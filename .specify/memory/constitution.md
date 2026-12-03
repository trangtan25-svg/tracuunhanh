# SheetSearch Portal Constitution

## Core Principles

### I. Focused Lookup & Safe Task Creation
The application serves two operational modules:
1. **Phần 1 — Trả lời nhanh**: Read-only search over `DATA  TASK SEARCH` (`gid=146305735`) in clean table view with `ID` hidden.
2. **Phần 2 — Tạo Task (`creat task`)**: Concurrent-safe creation & shared list stored in `creat task` (`gid=1750926827`), assisted by cross-sheet suggestions from `DATA CONF` and `DATA  TASK SEARCH`.

### II. Multi-Device Responsive Excellence (Mobile, iPad, Desktop)
Every screen and interaction must adapt natively across:
- **Phone (`< 768px`)**: Touch-first single-column card list, `>= 44×44px` tap targets, `>= 16px` input font to prevent iOS auto-zoom, zero horizontal page overflow.
- **iPad / Tablet (`768px – 1023px`)**: Adaptive 2-column grid or compact split-friendly layout with quick filter chips and comfortable touch spacing (`>= 8px` gap).
- **Desktop (`>= 1024px`)**: High-clarity data table view (with optional card toggle), keyboard shortcuts (`/` to focus search, `Esc` to clear/close detail drawer), and crisp scanning density.

### III. Concurrency & Google Sheets Quota Resilience (8–10 Concurrent Users)
Google Apps Script and Google Sheets impose per-minute read quotas and concurrent write risks. The backend MUST:
- Cache parsed sheet payloads in `CacheService.getScriptCache()` (chunked safely under the 100 KB per-key limit) for configurable TTL (default 60s).
- Use `LockService.getScriptLock()` around BOTH cache rebuilds (`doGet`) AND row creation (`doPost`) so simultaneous writes by 8–10 users never overwrite rows or collide on auto-incremented `ID`s.
- Invalidate the target tab's cache immediately upon successful write.

### IV. Accessibility & Flat UI Discipline (UI-UX Pro Max Alignment)
- Maintain WCAG AA contrast (`>= 4.5:1` for text), visible `:focus-visible` rings, `aria-live` result announcements, and `prefers-reduced-motion` support.
- Use crisp SVG icons only (never raw emoji as UI icons).
- Keep transitions smooth (`150–200ms ease`) without layout-shifting hover effects.

### V. Dynamic Schema & Safe Verification
The Google Apps Script endpoint MUST read column headers dynamically from Row 1 of the configured sheet tab so the user can plug in any Google Sheet without rewriting backend code, while providing a realistic Sample/Demo fallback mode when the Apps Script URL is not yet configured.

## Technical & Security Constraints

- **Scoped Write Access**: Read actions (`doGet`) work across configured lookup tabs; write actions (`doPost`) MUST ONLY append to the designated `creat task` tab (`gid=1750926827`) and never mutate read-only reference tabs.
- **Spreadsheet Privacy**: Only the deployed Apps Script Web App URL is exposed to the browser; raw Google Drive edit permissions remain private to the owner.
- **No Sensitive Leakage**: Error responses never dump stack traces or internal Drive metadata to end users.

## Governance

- All features must trace back to `specs/001-sheet-search-portal/spec.md` and `tasks.md`.
- Any change to API response shape must update `specs/001-sheet-search-portal/contracts/apps-script-api.md` first.

**Version**: 1.0.0 | **Ratified**: 2026-12-03 | **Last Amended**: 2026-12-03
