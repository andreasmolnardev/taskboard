---
title: Inline Task Adding in Lists
status: in_progress
branch: feat/inline-list-task-add
draft_completed: true
implementation_approved: true
---

# Inline Task Adding in Lists

## Problem Statement

Adding a quick task while viewing a list in the Lists tab currently requires opening the global composer or switching views, creating unnecessary friction for rapid task capture. Users also need a seamless way to promote an inline draft into the full task creation modal when they want to add due dates, descriptions, recurrence, checklists, or other fields.

## Goal

Add an inline task-creation row as the first item of the active task list in the Lists tab (List view), supporting instant title-only task creation via Enter or a submit button, plus an expand action that opens the full task composer modal pre-filled with the typed title and target list. Also add a user setting for a default/fallback list so inline adding works in the "All lists" view when configured.

## Requirements

### 1. Inline Add-Task Row (Lists Tab — List View)
- **Visibility**:
  - Always shown in List view when a specific list is selected (`selected !== ''`).
  - Shown in the "All lists" view (`selected === ''`) **only** when a valid, active (non-archived) default/fallback list is configured in Settings.
  - Hidden when no lists exist, when in "All lists" with no valid default list configured, or when in Project Board view (`projectView === 'board'`).
  - Shown even when the selected list currently has zero tasks (replacing/appearing above the empty state so users can add the first task directly).
- **Placement**:
  - Rendered as the first row of the active tasks list (`.list-entries`), positioned below the collapsible "Completed" section toggle when completed tasks exist.
- **Row Layout & Controls**:
  - Styled consistently with `EntryRow` (`.entry-row` / semantic tokens from `DESIGN.md`).
  - **Left**: `+` (`Plus`) icon.
  - **Center**: Single-line text input for the task title (e.g., placeholder `"Add a task..."`, accessible `aria-label`).
  - **Right (ordered left-to-right)**:
    1. **Expand button** (e.g., `Maximize2` or `Expand` icon, `aria-label="Open full task form"`): opens the full `CreateComposer` modal in `task` mode with the current inline input value pre-filled as `title` and the target list (`selected` or configured default list) pre-selected. Clears the inline input on expand.
    2. **Save button** (e.g., `CornerDownLeft` or `ArrowRight` icon, `aria-label="Add task"`): submits the inline task. Disabled when trimmed title is empty or while saving.
- **Keyboard & Submit Behavior**:
  - Pressing `Enter` in the input saves the task (same as clicking the save button; no-op if trimmed title is empty or busy).
  - Creates a `todos` record via `offlineCollection('todos').create(...)` with `title` (trimmed), `list` (target list ID), `completed: false`, `status: 'NEEDS-ACTION'`, and calls `onChanged()` to refresh the list.
  - Clears the input and keeps focus in the input after a successful save so users can rapidly add multiple tasks.
  - Displays an inline error message (`role="alert"`) if creation fails, preserving the typed text.

### 2. Full Composer Modal Pre-fill (`CreateComposer` & `App`)
- Extend `CreateComposer` props (and `TaskboardViewBindings` / `App` state) to accept optional initial task draft values:
  - `initialTitle?: string | null`
  - `initialListId?: string | null`
- When opening the composer from the inline expand button:
  - Opens in `task` mode (`type="task"`, `taskEventOnly={true}`, `listOnly={false}`, `editing={null}`).
  - Pre-fills the task title with the inline input's current text.
  - Pre-selects the target list (`selected` or configured default list) in `TaskListField`.
- Resets `initialTitle` and `initialListId` when the composer closes or completes creation.

### 3. Default / Fallback List Setting
- Add a per-user `localStorage` preference (e.g. `taskboard-default-list-${userId}`) with helper functions in `apps/web/src/data.ts` (matching the existing `weekStart` / `accent` / `fontSize` pattern).
- Add a "Default list" `<select>` control in `SettingsTab` (under the Lists/Calendar management section):
  - Options: `"None"` (empty value, default) plus all active (non-archived) task lists.
  - Persists immediately on change and notifies listeners (or triggers `onChanged`) so `ListsTab` reflects the update without reload.
- If the configured default list is later archived or deleted, treat it as unset until a valid active list is chosen.

## Non-Goals

- Inline task adding in Project Board view columns.
- Inline editing of due dates, descriptions, priority, or checklists within the inline row.
- Backend schema changes or PocketBase migrations (the default list preference is client-side `localStorage`, consistent with `weekStart`, `accent`, and `fontSize`).

## User Stories

1. **Quick capture in a list**: As a user viewing a specific list, I can type a task title into the first row and press Enter (or click the arrow/enter button) to immediately add it to that list and keep typing the next task.
2. **Promote draft to full modal**: As a user who started typing a task title inline, I can click the expand icon to open the full Add Task modal with my title and current list already filled in.
3. **Quick capture from "All lists"**: As a user who configured a default list in Settings, I can use the inline add row while viewing "All lists" and have tasks saved to my default list (or pre-selected when expanding).
4. **Safe default on "All lists"**: As a user who has not configured a default list, I do not see the inline add row on "All lists", avoiding accidental saves to an unexpected list.

## Implementation & Design Decisions

- **Target list resolution**: `const targetListId = selected || (activeDefaultListId ?? '')`. Inline row renders when `Boolean(targetListId)` and `!(current.isProject && projectView === 'board')`.
- **Icons**: Use `lucide-react` icons already in the project: `Plus` (left), `Maximize2` (expand, left of save), `ArrowRight` or `CornerDownLeft` (save, right).
- **Styling**: Reuse `.entry-row` visual rhythm and semantic CSS variables (`--card`, `--border`, `--foreground`, `--muted-foreground`, `--primary`) in `apps/web/src/styles.css`.
- **Composer wiring**: Add `onExpandAddTask?: (draft: { title: string; listId: string }) => void` to `TaskboardViewBindings` and `ListsTab` props, wired in `App` to set `initialTitle`, `initialListId`, `createType = 'task'`, `taskEventOnlyComposer = true`, and `composerOpen = true`.

## Testing Decisions

- **Unit / Component tests (Vitest + Testing Library)**:
  - `ListsTab` inline add row:
    - Renders at top of active list (below Completed toggle) for a selected list and for empty lists.
    - Hidden on "All lists" when no default list is set; shown on "All lists" when a valid default list is set.
    - Hidden in Project Board view.
    - Submitting via `Enter` and via Save button calls `offlineCollection('todos').create` with `{ title, list, completed: false, status: 'NEEDS-ACTION' }`, clears input, and calls `onChanged`.
    - Ignores empty/whitespace-only submit.
    - Clicking Expand calls `onExpandAddTask({ title, listId })` and clears the inline input.
  - `CreateComposer`:
    - Pre-fills title and list when `initialTitle` and `initialListId` are passed.
  - `SettingsTab` / default list helper:
    - Persists and reads default list preference; ignores archived/missing list IDs.

## Vertical Implementation Slices

1. **Slice 1 — Default list setting**: Add storage helpers in `apps/web/src/data.ts` and the "Default list" selector in `apps/web/src/components/tabs/settings-tab.tsx`.
2. **Slice 2 — Composer pre-fill support**: Add `initialTitle` and `initialListId` to `CreateComposer`, `App`, and `TaskboardViewBindings`.
3. **Slice 3 — Inline add-task row in `ListsTab`**: Implement the inline row UI, styling in `apps/web/src/styles.css`, submit/Enter/expand behavior, and unit tests.

## Acceptance Criteria

- [x] On a specific list in List view, the inline add row appears as the first item of the active tasks list (below Completed toggle if present), including when the list is empty.
- [x] Row displays `+` icon on the left, title input in the middle, expand icon to the left of the save icon, and enter/arrow-right save icon on the right.
- [x] Pressing Enter or clicking Save creates the task in the target list, clears the input, and refreshes the list.
- [x] Clicking Expand opens the full Add Task modal with the typed title and target list pre-filled.
- [x] Settings includes a "Default list" selector; when set to an active list, the inline row also appears on "All lists" and targets that list.
- [x] Inline row is hidden on "All lists" when no valid default list is set, and hidden in Project Board view.
- [x] `make test` and `make lint` pass.
