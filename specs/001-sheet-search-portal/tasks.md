# Tasks: SheetSearch Portal

**Input**: Design documents from `specs/001-sheet-search-portal/` and `design-system/sheetsearch/MASTER.md`

## Phase 1: Setup & Specification
- [x] T001 Generate UI-UX Pro Max Design System (`design-system/sheetsearch/MASTER.md`)
- [x] T002 Create Spec-Kit governance & specification (`constitution.md`, `spec.md`, `plan.md`, `data-model.md`, `contracts/apps-script-api.md`)

## Phase 2: Backend — Google Apps Script (`apps-script/`)
- [x] T003 Implement `apps-script/Code.gs` with `doGet`, dynamic Row 1 headers, Vietnamese diacritic-insensitive search, chunked `CacheService` (60s TTL), `LockService` stampede protection, refresh cooldown, and optional JSONP fallback
- [x] T004 [P] Create `apps-script/Index.html` wrapper option for direct Google Apps Script hosting

## Phase 3: Frontend — Responsive Search Website (`web/`)
- [x] T005 Implement `web/search-engine.js` with pure Vietnamese normalization, multi-token AND search, column filtering, pagination, and safe match-segment highlighting
- [x] T006 [P] Create `web/sample-data.js` and `web/config.js` with realistic demo records and easy GAS Web App URL configuration
- [x] T007 Implement `web/styles.css` applying UI-UX Pro Max `MASTER.md` tokens, Flat Design, WCAG AA contrast, `>= 44px` touch targets, and breakpoints for Phone (`<768px`), iPad (`768px–1023px`), and Desktop (`>=1024px`)
- [x] T008 Implement `web/index.html` and `web/app.js` with instant search, column selector, quick filter chips, desktop table / mobile-tablet card views, full-record detail modal/drawer with copy actions, GAS connection settings modal, keyboard shortcuts (`/`, `Esc`), and offline/retry handling

## Phase 4: Verification & Documentation
- [x] T009 Write and run `tests/search-engine.test.mjs` covering search, diacritics, column filters, pagination, and escaping
- [ ] T010 Verify live rendering via local HTTP server across Desktop (`1440px`), iPad (`768px` & `1024px`), and Mobile (`375px`) viewports (Blocked in headless Chrome DevTools: `DevToolsActivePort` not open; local preview server running at `http://127.0.0.1:8091`)
- [x] T011 Write `README.md` with step-by-step Vietnamese deployment instructions for Google Apps Script (`Code.gs`) and frontend hosting
