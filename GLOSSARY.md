# Taskboard Glossary

Canonical domain terms for Taskboard. Use these terms consistently across specs, docs, and code.

## Core Entities

- **Task (Todo)**: Actionable item owned by a user, optionally assigned to a List/Project or Calendar, with optional due date, reminders, checklists, recurrence, and sort order. Stored in `todos`.
- **Event**: Time-bounded calendar entry (start/end or all-day) with optional recurrence, reminders, and CalDAV metadata. Stored in `events`.
- **Entry**: Umbrella term for a Task or Event shown in unified views (Upcoming, Search, Notifications).
- **Container**: Umbrella term for an organizational bucket that groups entries or contacts — specifically a List, Calendar, or Address Book.
- **List**: Task container (`lists` collection). Can optionally carry project metadata (project lists).
- **Calendar**: Event (and optionally task) container (`calendars` collection) exposed via CalDAV and iCalendar import/export.
- **Address Book**: Contact container (`address_books` collection) exposed via CardDAV.
- **Contact**: Person record stored in an Address Book with lossless vCard 3.0/4.0 fidelity.
- **Checklist**: Ordered sub-items attached to a Task (`task_checklists`).
- **Reminder**: Scheduled alert attached to a Task or Event, processed by the reminder scheduler.
- **Notification**: Delivered or historical alert surfaced in the Notifications popover, with optional actions.

## Sync, Integrations & Auth

- **CalDAV / CardDAV**: Standard DAV protocols served by the Go backend for syncing Calendars, Tasks, Events, and Contacts with ETags, recurrence-aware queries, and sync tokens (`caldav_changes`, `carddav_changes`).
- **App Password**: Scoped credential for DAV clients (throttled independently from primary login).
- **API Token**: Revocable bearer token for programmatic API access (`api_tokens`).
- **MCP OAuth**: OAuth-protected Model Context Protocol integration allowing external AI clients to register and invoke Taskboard tools (`mcp_oauth_sessions`).
- **Offline Sync**: Client-side IndexedDB cache and mutation queue in the PWA (`apps/web/src/offline/`) with server conflict handling.
- **Encrypted Backup**: AES-256-GCM encrypted PocketBase archive (`.zip.enc`) or portable JSON data export (`.json.enc`) managed by `taskboard backup`.
