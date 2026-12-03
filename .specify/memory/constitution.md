# SheetSearch Portal Constitution

## Core Principles

### I. Search-Only Simplicity (YAGNI)
The application strictly delivers **read-only search and inspection** over Google Sheets data. No create, update, delete, authentication walls, or bloated admin panels may be added unless explicitly requested. Every UI control must directly serve finding, filtering, or reading matching records.

### II. Multi-Device Responsive Excellence (Mobile, iPad, Desktop)
Every screen and interaction must adapt natively across:
- **Phone (`< 768px`)**: Touch-first single-column card list, `>= 44×44px` tap targets, `>= 16px` input font to prevent iOS auto-zoom, zero horizontal page overflow.
- **iPad / Tablet (`768px – 1023px`)**: Adaptive 2-column grid or compact split-friendly layout with quick filter chips and comfortable touch spacing (`>= 8px` gap).
- **Desktop (`>= 1024px`)**: High-clarity data table view (with optional card toggle), keyboard shortcuts (`/` to focus search, `Esc` to clear/close detail drawer), and crisp scanning density.

### III. Concurrency & Google Sheets Quota Resilience (8–10 Concurrent Users)
Google Apps Script and Google Sheets impose per-minute read quotas and execution limits. The backend MUST:
- Cache parsed sheet payloads in `CacheService.getScriptCache()` (chunked safely under the 100 KB per-key limit) for configurable TTL (default 60s).
- Use `LockService.getScriptLock()` around cache refresh to prevent thundering-herd / cache-stampede when 8–10 users query simultaneously.
- Support client-side debounced search (200ms) and local in-memory result caching so repeated typing does not spam the Apps Script endpoint.

### IV. Accessibility & Flat UI Discipline (UI-UX Pro Max Alignment)
- Maintain WCAG AA contrast (`>= 4.5:1` for text), visible `:focus-visible` rings, `aria-live` result announcements, and `prefers-reduced-motion` support.
- Use crisp SVG icons only (never raw emoji as UI icons).
- Keep transitions smooth (`150–200ms ease`) without layout-shifting hover effects.

### V. Dynamic Schema & Safe Verification
The Google Apps Script endpoint MUST read column headers dynamically from Row 1 of the configured sheet tab so the user can plug in any Google Sheet without rewriting backend code, while providing a realistic Sample/Demo fallback mode when the Apps Script URL is not yet configured.

## Technical & Security Constraints

- **Read-Only Access**: Apps Script `doGet` exposes read-only search/list actions; no write/mutate endpoints (`doPost` omitted).
- **Spreadsheet Privacy**: Only the deployed Apps Script Web App URL is exposed to the browser; raw Google Drive edit permissions remain private to the owner.
- **No Sensitive Leakage**: Error responses never dump stack traces or internal Drive metadata to end users.

## Governance

- All features must trace back to `specs/001-sheet-search-portal/spec.md` and `tasks.md`.
- Any change to API response shape must update `specs/001-sheet-search-portal/contracts/apps-script-api.md` first.

**Version**: 1.0.0 | **Ratified**: 2026-12-03 | **Last Amended**: 2026-12-03
