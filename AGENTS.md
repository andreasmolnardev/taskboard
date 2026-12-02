# Taskboard Agent Rules

Read `README.md` and `PATCH.md` before making changes.

## Project Knowledge (Load Progressively)

- `GLOSSARY.md` — Canonical domain terms. Consult when naming entities, routes, or fields.
- `ARCHITECTURE.md` (and `docs/ARCHITECTURE.md`) — System layout, boundaries, and data flows.
- `DESIGN.md` (and `docs/COLORS.md`, `docs/COMPONENTS.md`) — Visual tokens, layout shell, and UI conventions. Consult before UI work.
- `docs/adr/` — Architectural decision records (when present).
- `plans/active/` and `plans/archive/` — Canonical specs for substantial work.

## Core Rules

- Use the smallest readable change.
- Preserve applied PocketBase migrations; add new migrations for schema changes.
- Add or update tests with behavior changes.
- Run API and client generation after API changes (`pnpm generate`).
- Do not manually edit `apps/web/src/api/generated`.
- Use Caveman communication: short words, direct facts, no needless ceremony.
- Code should always be human readable and well-formatted and well-structured.

## Commands

- Dev: `pnpm dev` (or `make dev`) — runs Go server (`air`, port 8090) + Vite web (port 5173)
- Build: `make build` (or `pnpm build && go build ./apps/server/cmd/taskboard`)
- Test: `make test` (`pnpm test` + `go test ./...`); browser E2E: `pnpm --filter @taskboard/web test:browser`
- Lint: `make lint` (`pnpm lint` + `gofmt -d apps/server`)
- Generate API/client: `pnpm generate` (`pnpm generate:api && pnpm generate:client`)
- Migrations: `make migrate`
- Docker / Health: `make docker`, healthcheck `GET http://127.0.0.1:8090/api/health`
