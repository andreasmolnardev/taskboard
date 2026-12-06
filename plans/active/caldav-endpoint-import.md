---
title: CalDAV Endpoint Import (Discovery, Multi-Calendar Mapping, VEVENT & VTODO)
status: active
created: 2026-12-06
updated: 2026-12-06
draft_completed: true
implementation_approved: true
---

# CalDAV Endpoint Import (Discovery, Multi-Calendar Mapping, VEVENT & VTODO)

## TL;DR
Restore and upgrade CalDAV endpoint import on `main`: replace the missing/broken one-time `POST /api/calendars/import-caldav` flow with a repeatable, two-step **Discover → Map & Import** workflow that discovers remote CalDAV calendars, maps each source calendar to an existing or newly created Taskboard calendar (for `VEVENT`) and/or list (for `VTODO`), and upserts items by UID without storing remote credentials.

## Problem Statement
1. In Settings ([settings-tab.tsx](../../apps/web/src/components/tabs/settings-tab.tsx)), the "Import from CalDAV" form sends `POST /api/calendars/import-caldav`, but the backend route and handler were dropped during merge commit `9358b02`, leaving the feature broken on `main`.
2. The original `9a32672` implementation was overly restrictive: it locked imports to one-time per user (`caldav_imports`), silently dumped events into the first active calendar with no picker, only handled direct single-calendar URLs, and ignored `VTODO` items.

## Goal
Let users reliably import events (`VEVENT`) and tasks (`VTODO`) from any existing CalDAV server (including self-hosted LAN/homelab servers like Nextcloud, Radicale, and Baikal) with repeatable UID-based upserts and per-calendar target mapping.

## Requirements
- **Repeatable Imports (No One-Time Lock)**:
  - Users can run CalDAV imports as many times as needed across one or multiple servers/calendars.
  - Preserve existing applied migration `20261110000001_add_caldav_imports.go` (do not delete or rewrite applied migrations), but remove the one-time-per-owner gate.
- **CalDAV Auto-Discovery (`POST /api/calendars/caldav/discover`)**:
  - Accepts `{ url, username, password }` (authenticated user required).
  - Validates `http`/`https` scheme, non-empty host, and no embedded URL userinfo. Allows LAN/private/loopback hosts for self-hosted homelab endpoints.
  - Performs standard CalDAV discovery:
    1. `PROPFIND` (`Depth: 0`) for `current-user-principal` (with `.well-known/caldav` redirect/fallback if needed).
    2. `PROPFIND` (`Depth: 0`) on principal for `calendar-home-set`.
    3. `PROPFIND` (`Depth: 1`) on `calendar-home-set` to list calendar collections (`resourcetype` contains `calendar`), reading `displayname`, `calendar-color` (if present), and `supported-calendar-component-set` (`VEVENT`, `VTODO`).
    4. **Direct calendar URL fallback**: if the user-supplied URL is already a calendar collection, return it as a single discovered calendar.
  - Returns `{ calendars: [{ url, name, color?, supportsEvents, supportsTodos }] }`.
- **Multi-Calendar Mapping & Import (`POST /api/calendars/import-caldav`)**:
  - Accepts `{ username, password, sources: [...] }` where each source specifies:
    - `url`: discovered remote calendar URL
    - `events`: optional `{ targetCalendarId?: string, createCalendarName?: string, color?: string }`
    - `todos`: optional `{ targetListId?: string, createListName?: string, color?: string }`
  - For each selected source:
    - Creates the new Taskboard `calendars` or `lists` record if requested, or validates ownership of the chosen existing target.
    - Fetches `VEVENT` and/or `VTODO` components via CalDAV `REPORT` (`calendar-query`, `Depth: 1`).
    - Upserts each component using existing `saveImportedEvent` / `saveImportedTodo` (deduplicating by `owner + uid` — updates existing record if UID matches, creates if new).
  - Returns per-source results `{ results: [{ url, name, eventsImported, todosImported, calendarId?, listId?, error? }], totalEvents, totalTodos }`.
- **Credential & Network Safety**:
  - Remote `username` and `password` are used only in memory for the request and **never persisted** to the database or logs.
  - Bounded HTTP client timeout (e.g., 30s per request) and response size limits (`maxCalendarImportSize`).
  - Clear error messages for auth failure (401/403), unreachable host, invalid XML/iCalendar, or empty discovery.
- **Settings UI (`apps/web/src/components/tabs/settings-tab.tsx`)**:
  - Step 1: CalDAV server/calendar URL + Username + Password + **Discover calendars** button.
  - Step 2: List of discovered remote calendars with:
    - Checkbox to include/exclude each calendar.
    - If `supportsEvents`: target selector (`Create new calendar "<name>"` or any existing active Taskboard calendar, or `Skip events`).
    - If `supportsTodos`: target selector (`Create new list "<name>"` or any existing active Taskboard list, or `Skip tasks`).
    - **Import selected** button (and **Back / Reset**).
  - Step 3: Per-calendar import summary (counts of imported events/tasks) and `onChanged?.()` refresh; clear password field after import.

## Non-Goals
- Ongoing/scheduled two-way sync with external CalDAV servers (Taskboard already exposes its own CalDAV server for clients).
- Storing external CalDAV credentials or saved server profiles.
- Deleting local Taskboard events/tasks that no longer exist on the remote server.

## User Stories
- As a user migrating from Nextcloud/Radicale/iCloud, I can enter my CalDAV server URL and credentials, see all my remote calendars, and import each into a matching new or existing Taskboard calendar in one pass.
- As a user with CalDAV task lists (`VTODO`), I can import remote tasks into a new or existing Taskboard list alongside my events.
- As a user who adds new events on an old CalDAV server, I can re-run the import later and have matching UIDs updated without creating duplicates.

## Implementation Decisions
- **Backend placement**: Implement CalDAV client discovery and `REPORT` import in a focused file `apps/server/internal/app/caldav_import.go` (keeping `calendar_io.go` clean), registered in `registerCalendarIORoutes`.
- **Reuse existing upserts**: Call `saveImportedEvent` and `saveImportedTodo` in `calendar_io.go` so recurrence, timezone, reminders, and `dav_data` preservation match `.ics` import 1:1.
- **Migration policy**: Keep `apps/server/pb_migrations/20261110000001_add_caldav_imports.go` untouched; do not add new migrations since no new DB schema is needed.
- **OpenAPI / Client generation**: Run `pnpm generate` if the endpoints are part of the OpenAPI spec (check `apps/server` spec generation).

## Design Decisions
- Follow [DESIGN.md](../../DESIGN.md) and existing Settings section styling (`settings-section`, `calendar-settings`).
- Keep the two-step discover → map UI compact and scannable on both desktop and mobile viewports.

## Testing Decisions
- **Go unit/integration tests (`apps/server/internal/app/caldav_import_test.go`)**:
  - Mock CalDAV server (`httptest.NewServer`) covering:
    - Full discovery (`current-user-principal` → `calendar-home-set` → multiple calendars with `VEVENT` and `VTODO`).
    - Direct calendar URL fallback.
    - Multi-calendar import creating new calendar/list and importing into existing calendar/list.
    - Repeatable re-import updating existing UIDs without duplicates.
    - Auth failure (401), invalid URL/scheme rejection, and oversized response handling.
- **Web tests (`apps/web/src/components/tabs/settings-tab.test.tsx` or equivalent)**:
  - Discover → select/map calendars → import → verify summary and password cleared.
- **Verification**: `make test` (`pnpm test` + `go test ./...`) and `make lint`.

## Vertical Implementation Slices
1. **Slice 1 — Backend CalDAV Discovery & Import**:
   - Add `apps/server/internal/app/caldav_import.go` with `POST /api/calendars/caldav/discover` and `POST /api/calendars/import-caldav`.
   - Register routes in `calendar_io.go`.
   - Add comprehensive `httptest` tests in `apps/server/internal/app/caldav_import_test.go`.
2. **Slice 2 — Settings UI Two-Step Discover & Map Flow**:
   - Update `apps/web/src/components/tabs/settings-tab.tsx` with discover step, per-calendar mapping (existing or new calendar/list for `VEVENT`/`VTODO`), import execution, and summary display.
   - Add/update web tests and run `make test` + `make lint`.

## Acceptance Criteria
- [ ] `POST /api/calendars/caldav/discover` discovers multiple calendars from a CalDAV server URL and falls back cleanly for a direct calendar URL.
- [ ] `POST /api/calendars/import-caldav` imports `VEVENT`s into mapped/new calendars and `VTODO`s into mapped/new lists.
- [ ] Re-running import is allowed and upserts by UID without creating duplicate events or tasks.
- [ ] Remote credentials are never persisted; LAN/homelab `http`/`https` URLs work.
- [ ] Settings UI supports Discover → Map (existing or new calendar/list) → Import with clear feedback.
- [ ] `make test` and `make lint` pass.
