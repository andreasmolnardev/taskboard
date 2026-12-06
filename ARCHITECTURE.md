# Taskboard Architecture

Concise overview of how Taskboard currently works. For deeper historical and file-level details, see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## System Overview

Taskboard is a single-binary Go + PocketBase application serving a React 19 SPA (`apps/web`), REST/OpenAPI endpoints, PocketBase realtime/CRUD, CalDAV/CardDAV, and OAuth-protected MCP tools.

```text
apps/
├── server/                     Go + PocketBase backend (cmd/taskboard)
│   ├── internal/app/           Composition root, auth, DAV, search, backups, MCP, API
│   ├── internal/calendar/      iCalendar recurrence expansion (go-ical + rrule-go)
│   ├── internal/reminders/     Reminder domain model & batch scheduler
│   └── pb_migrations/          23 PocketBase Go migrations (preserve applied migrations)
└── web/                        React 19 + Vite 7 + TypeScript 5.9 SPA (@taskboard/web)
    └── src/
        ├── api/                PocketBase SDK client + generated OpenAPI client
        ├── components/         App shell, tabs, time-grid, container-manager, patterns, ui
        ├── layouts/            Taskboard layout wrapper
        ├── lib/slopstack/      Slopstack runtime primitives (routing, resources, auth, state)
        ├── offline/            IndexedDB offline cache & sync conflict handling
        ├── routes/             File-based route pages (/, /calendar, /lists, /people, /search, /settings)
        └── views/              Taskboard view wiring
```

## Boundaries & Data Flow

- **Backend (`apps/server`)**: `cmd/taskboard/main.go` loads `TASKBOARD_*` (fallback `SLOPSTACK_*`) env config, boots PocketBase, runs `pb_migrations` + `EnsureCollections` repair hooks, registers HTTP/DAV/MCP/Huma OpenAPI routes, and schedules encrypted backups + reminders.
- **CalDAV Import (`apps/server/internal/app/caldav_import.go`)**: Repeatable manual import (`/api/calendars/caldav/discover`, `/api/calendars/import-caldav`, `/api/calendars/caldav/accounts`) with `VEVENT`/`VTODO` UID upserts and optional saved accounts in `caldav_accounts` (passwords AES-256-GCM encrypted via `TASKBOARD_CALDAV_ENCRYPTION_KEY`).
- **API Contract**: Huma exports `openapi/openapi.json` (`pnpm generate:api`); `@hey-api/openapi-ts` generates `apps/web/src/api/generated/` (`pnpm generate:client`, gitignored — never edit manually).
- **Frontend (`apps/web`)**: Uses TanStack Router (file-based route definitions), TanStack Query, PocketBase JS SDK, and Slopstack runtime primitives. Includes PWA offline sync (`src/offline/`).
- **Persistence**: Embedded SQLite via PocketBase (`apps/server/pb_data/` in dev; `/app/pb_data` mounted on `slopstack-data` volume in Docker).
- **Deployment**: Multi-stage `Dockerfile` + `docker-compose.yml` exposing port `8090` with healthcheck `GET /api/health`. Image: `ghcr.io/andreasmolnardev/taskboard:latest`.
