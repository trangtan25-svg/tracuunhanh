# Implementation Plan: SheetSearch Portal

**Branch**: `001-sheet-search-portal` | **Date**: 2026-12-03 | **Spec**: [spec.md](./spec.md)

## Summary

Build a search-only responsive web application backed by a Google Sheet via **Google Apps Script Web App (`Code.gs`)**. To handle 8–10 concurrent users smoothly without hitting Google Sheets API/Apps Script quotas, `Code.gs` uses `LockService` + multi-chunk `CacheService` (60s TTL) and supports both server-side filtered queries and full-dataset cached sync for instant client-side Vietnamese accent-insensitive search. The UI strictly follows the generated UI-UX Pro Max `MASTER.md` design system (Flat Design, Emerald/Slate palette, `Inter` font, SVG icons, `>= 44px` touch targets).

## Technical Context

**Language/Version**: Google Apps Script (V8 / ES6+) for backend; Semantic HTML5, Modern CSS3 (Design Tokens + Flexbox/Grid), Vanilla ES6+ JavaScript for frontend (zero build-step required, runs both standalone & inside Apps Script `HtmlService`).
**Primary Dependencies**: None at runtime (zero external npm lock-in; optional Google Font `Inter` with system font fallback; Node.js built-in `node:test` for automated verification tests).
**Storage**: Google Sheets (via `SpreadsheetApp` + `CacheService` chunking).
**Testing**: Node.js `node:test` unit tests for search engine & normalization + local HTTP server browser/viewport verification.
**Target Platform**: Desktop (`>= 1024px`), iPad (`768px–1023px`), Smartphone (`320px–767px`).
**Project Type**: Static Web Frontend + Google Apps Script Web App Backend (`apps-script/` + `web/`).
**Performance Goals**: `< 50ms` client search filter latency, `< 500ms` warm Apps Script cache fetch, 0 layout shift (`CLS < 0.1`).
**Constraints**: Read-only search; 8–10 concurrent users; zero horizontal overflow; WCAG AA contrast (`>= 4.5:1`).

## Constitution Check

- **I. Search-Only Simplicity**: Verified — no write/edit/delete UI or endpoints.
- **II. Multi-Device Responsive Excellence**: Verified — dedicated CSS breakpoints (`< 768px` mobile cards, `768px–1023px` tablet 2-col grid, `>= 1024px` desktop table + grid toggle).
- **III. Concurrency & Quota Resilience**: Verified — `LockService.getScriptLock()` + chunked `CacheService` + 200ms search debounce + client-side session cache.
- **IV. Accessibility & Flat UI Discipline**: Verified — `#047857` / `#064E3B` / `#FFFFFF` accessible contrast, SVG icons only, visible `:focus-visible`, `aria-live`, `prefers-reduced-motion`.
- **V. Dynamic Schema**: Verified — headers read dynamically from Row 1.

## Project Structure

### Documentation

```text
.specify/memory/constitution.md
design-system/sheetsearch/MASTER.md
specs/001-sheet-search-portal/
├── spec.md
├── plan.md
├── data-model.md
├── contracts/
│   └── apps-script-api.md
└── tasks.md
```

### Source Code

```text
sheet-search-portal/
├── apps-script/
│   ├── Code.gs              # Google Apps Script Web App backend (CacheService + LockService + search)
│   └── Index.html           # Optional self-contained GAS HtmlService view
├── web/
│   ├── index.html           # Responsive Search Portal (Desktop, iPad, Phone)
│   ├── styles.css           # Flat Design tokens from UI-UX Pro Max MASTER.md + responsive breakpoints
│   ├── search-engine.js     # Pure Vietnamese diacritic-insensitive search, highlight & filter engine
│   ├── sample-data.js       # Realistic sample dataset for immediate preview before Sheet connection
│   ├── config.js            # Configurable Apps Script Web App URL & app settings
│   └── app.js               # UI controller, keyboard nav, detail drawer, API & cache client
├── tests/
│   └── search-engine.test.mjs  # Automated unit tests using node:test
└── README.md                # Hướng dẫn triển khai Google Apps Script & cấu hình chi tiết
```

**Structure Decision**: Keeping `apps-script/Code.gs` and `web/` modular allows the user to either host `web/` anywhere (local, Vercel, Cloudflare Pages, Netlify, GitHub Pages) pointing to their `Code.gs` Web App URL, OR deploy directly inside Google Apps Script. Separating `search-engine.js` makes all search/normalization logic 100% unit-testable with Node.js.
