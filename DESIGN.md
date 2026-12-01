# Taskboard Design System

Visual identity and UI conventions for `@taskboard/web`. See [docs/COLORS.md](docs/COLORS.md) and [docs/COMPONENTS.md](docs/COMPONENTS.md) for token tables.

## Aesthetic & Layout

- **Tone**: Quiet, flat, high-contrast workspace surface with neutral panels and restrained semantic accents. Light and dark modes supported via `src/theme.ts`.
- **Navigation Shell**: Docked floating icon rail on the left edge (desktop) and bottom bar (mobile) in `apps/web/src/components/sidebar.tsx`. Icons show hover titles; no expanded drawer.
- **Primary Views**:
  - **Upcoming (`/`)**: Filter popover, current + next month mini-calendars with dot indicators, container legend, date-grouped entry rows.
  - **Calendar (`/calendar`)**: Month and time-grid views with event popovers and container filtering.
  - **Lists (`/lists`)**: Two-column (`1fr 2fr`) layout — vertical list of lists/projects on the left, selected list's tasks on the right.
  - **People (`/people`)**: Address books and vCard contact list/detail view.
  - **Search (`/search`)**: Centered command-style search with Local (cache) and Deep Search (API) modes.
  - **Settings (`/settings`)**: Account, appearance, containers, integrations (App Passwords, API Tokens, CalDAV/CardDAV, MCP OAuth), and backups/export.

## Tokens & Components

- **Tokens**: Defined in `apps/web/src/styles.css` using shadcn semantic CSS variables (`background`, `foreground`, `card`, `muted`, `muted-foreground`, `primary`, `border`, `destructive`).
- **Styling**: Tailwind CSS v4 utilities combined with custom CSS in `apps/web/src/styles.css`. Prefer semantic tokens over raw hex/rgb values.
- **Components**: Reuse `apps/web/src/components/ui/` (Radix/shadcn primitives) and `apps/web/src/components/patterns/` before introducing new custom CSS classes.
