---
title: Task & Event Editor Upgrade (TipTap Markdown, Subtasks & @Mentions)
status: in-progress
created: 2026-12-01
updated: 2026-12-02
draft_completed: true
implementation_approved: true
---

# Task & Event Editor Upgrade (TipTap Markdown, Subtasks & @Mentions)

## TL;DR
Upgrade task and calendar event editing with a dedicated **slide-over sheet** for tasks (desktop + mobile) and **dialog (desktop) / sheet (mobile)** for events, full **Delete** support (including recurring occurrence vs series), minimal Notion/Markdown-styled structured subtasks (`todos.checklist`), and a lazy-loaded **TipTap WYSIWYG Markdown editor** for `description` with inline **`@task` mention autocomplete**.

## Problem Statement
1. Editing tasks and events currently shares a cramped modal (`CreateComposer`) with a raw `<textarea>` Markdown editor and no **Delete** action when editing an existing entry.
2. Structured subtasks (`todos.checklist`) look like a generic form of inputs + up/down buttons rather than a clean, fast Markdown/Notion-style checklist.
3. Users cannot link or reference related tasks inline while writing task notes.

## Goal
Deliver a fast, cohesive editing experience for tasks and calendar events that preserves 100% compatibility with PocketBase schemas, offline PWA sync, CalDAV `DESCRIPTION` round-trip, and MCP tools—without requiring any backend schema migration.

## Requirements
- **Editing Surfaces**:
  - **Tasks**: Slide-over sheet on desktop and bottom/full sheet on mobile.
  - **Events**: Centered dialog on desktop and sheet on mobile.
- **Full CRUD including Delete**:
  - Editing an existing task or event includes a **Delete** button with confirmation (and single-occurrence vs series handling for recurring items).
- **Structured Subtasks (`todos.checklist`)**:
  - Keep `todos.checklist` (`{ id, title, completed }[]`) as the structured backing store.
  - Restyle as a minimal Notion/Markdown-like inline checklist (clean checkboxes, borderless inline text editing, Enter to add next item, Backspace on empty to remove, drag or compact reorder).
- **Rich Markdown Note (`description`) via TipTap**:
  - Upgrade `description` (no new DB column; 1:1 with CalDAV `DESCRIPTION`, search, and offline sync) using TipTap (`@tiptap/react`, `@tiptap/starter-kit`, `@tiptap/extension-mention`, `@tiptap/suggestion`, Markdown serialization).
  - Lazy-load TipTap so initial app bundle stays fast.
  - Support standard GFM formatting (headings, bold, italic, strikethrough, links, bullet/ordered lists, code blocks).
- **`@task` Mention Autocomplete**:
  - Typing `@` in the Markdown note opens an inline floating suggestion popover filtered against the user's tasks (keyboard navigation: Up/Down/Enter/Escape, click to select).
  - Serializes in Markdown as standard link syntax `[@Task title](task:<id>)` so external CalDAV clients remain human-readable.
  - Clicking a rendered `@task` mention in Taskboard opens that task's edit sheet.

## Non-Goals
- Adding a separate `note` database column (decided: `description` is the single Markdown note).
- Bidirectional sync between Markdown `- [ ]` lines and `todos.checklist`.
- Multi-user `@user` mentions or collaborative real-time editing.
- MCP checklist CRUD (tracked separately in `docs/MCP.md`).

## User Stories
- As a user, I can open any task in a slide-over sheet, edit its title, metadata, structured subtasks, and rich Markdown note, or delete it cleanly.
- As a user, I can open any calendar event in a desktop dialog (or mobile sheet), edit its timing/recurrence/reminders/notes, or delete a single occurrence or series.
- As a user, I can type `@` in a task note, pick another task from an inline suggestion list, and later click that mention to jump to the referenced task.

## Implementation Decisions
- **Data Model**: Reuse `todos.description` / `events.description` (plain Markdown string) and `todos.checklist` (structured JSON array). Zero PocketBase migrations needed.
- **Editor Library**: TipTap (`@tiptap/react`, `@tiptap/starter-kit`, `@tiptap/extension-mention`, `@tiptap/suggestion`, `tiptap-markdown`) loaded via `React.lazy` inside the editor surface.
- **Mention Serialization**: `[@Title](task:<id>)` in Markdown; custom TipTap mention node + `MarkdownContent` link interceptor (`href.startsWith('task:')`) to open the referenced task.
- **Offline Compatibility**: All edits and deletes continue routing through `offlineCollection` / `offlineRecurrence`.

## Design Decisions
- Follow [DESIGN.md](../../DESIGN.md) tokens (`--background`, `--card`, `--soft`, `--border`, `--primary`, `--destructive`) and flat, understated aesthetic.
- Desktop task sheet: right-edge slide-over (`~480–540px` wide) with sticky header (checkbox + title + Delete + Close) and scrollable body (metadata row, minimal checklist, TipTap note).
- Desktop event dialog: centered modal (`~520px` wide) with event timing, calendar picker, recurrence, reminders, TipTap note, and Delete.
- Mobile (`< 768px`): both tasks and events open as a clean full-width bottom sheet.

## Testing Decisions
- **Unit tests (Vitest)**:
  - TipTap Markdown round-trip serialization including `[@Title](task:<id>)` mentions.
  - Mention suggestion filtering and keyboard selection.
  - Delete flow (regular task/event + recurring occurrence cancellation).
  - Checklist keyboard interactions (Enter adds item, Backspace on empty removes).
- **Build & Lint**: `pnpm lint && pnpm test && pnpm build` must pass with 0 errors.
- **Visual Verification**: Capture desktop & mobile screenshots (guest login) of Task sheet, Event dialog, and `@mention` popover.

## Implementation Slices
1. **Slice 1 — Responsive Surfaces & Delete Support**: Split Task sheet (desktop + mobile) and Event dialog (desktop) / sheet (mobile), and add Delete (with recurring scope) to the editor.
2. **Slice 2 — Minimal Notion/Markdown Checklist**: Restyle `ChecklistEditor` with inline borderless rows, Enter-to-add, Backspace-to-delete, and compact progress indicator.
3. **Slice 3 — Lazy-Loaded TipTap Markdown Editor**: Install TipTap packages, build `RichMarkdownEditor` with GFM serialization/deserialization for `description`, and replace the raw `<textarea>` editor.
4. **Slice 4 — `@task` Mention Autocomplete & Navigation**: Add TipTap Mention extension + floating suggestion popover backed by local tasks, serialize as `[@Title](task:<id>)`, and wire click-to-open in both editor and `MarkdownContent`.

## Acceptance Criteria
- [ ] Tasks open in a slide-over sheet on desktop and sheet on mobile; Events open in a dialog on desktop and sheet on mobile.
- [ ] Existing tasks and events can be deleted from the editor (including single-occurrence cancellation for recurring entries).
- [ ] Structured subtasks (`todos.checklist`) support inline editing, Enter to add, and Backspace on empty to remove.
- [ ] `description` edits in TipTap WYSIWYG and round-trips cleanly as Markdown (preserving CalDAV compatibility).
- [ ] Typing `@` in the editor opens a keyboard-navigable task suggestion popover, inserts a mention chip, serializes as `[@Title](task:<id>)`, and clicking a mention opens that task.
- [ ] `pnpm lint`, `pnpm test`, and `pnpm build` pass; screenshots verified.

## Progress
- [ ] Slice 1: Responsive Surfaces & Delete Support
- [ ] Slice 2: Minimal Notion/Markdown Checklist
- [ ] Slice 3: Lazy-Loaded TipTap Markdown Editor
- [ ] Slice 4: `@task` Mention Autocomplete & Navigation

## Delivery
- Target branch: new feature branch (or after PR #10 merges).
- References: [GLOSSARY.md](../../GLOSSARY.md), [ARCHITECTURE.md](../../ARCHITECTURE.md), [DESIGN.md](../../DESIGN.md).
