# Developer Matrix

A local developer dashboard with resizable, draggable module widgets that integrate with developer tools. Runs on your machine, stores data in SQLite3, and provides a unified interface for monitoring and interacting with your development workflow.

## Architecture Overview

```
┌─────────────────────────────────────────────────────────┐
│                    Browser (React + TS)                  │
│  ┌───────────┐ ┌───────────┐ ┌───────────┐             │
│  │  Agent     │ │  GitHub   │ │  Future   │  Draggable/ │
│  │  Tracker   │ │  PR       │ │  Module   │  Resizable  │
│  │  Widget    │ │  Widget   │ │  Widget   │  Grid       │
│  └─────┬─────┘ └─────┬─────┘ └─────┬─────┘             │
│        └──────────┬───┴─────────────┘                   │
│              SSE Client + REST                          │
└──────────────┬──────────────────────────────────────────┘
               │
       ┌───────┴───────┐
       │  Node.js API   │
       │  ┌───────────┐ │    ┌──────────────────┐
       │  │ Module     │ │◄───│ External Hooks    │
       │  │ Router     │ │    │ (Claude Code,etc) │
       │  ├───────────┤ │    └──────────────────┘
       │  │ SSE Hub   │ │
       │  ├───────────┤ │
       │  │ Scheduler │ │
       │  ├───────────┤ │
       │  │ Command   │ │
       │  │ Bus       │ │
       │  └───────────┘ │
       └───────┬───────┘
               │
       ┌───────┴───────┐
       │    SQLite3     │
       └───────────────┘
```

### Tech Stack

- **Frontend**: React + TypeScript, react-grid-layout
- **Backend**: Node.js with Express/Fastify
- **Database**: SQLite3 via Knex
- **Real-time**: Server-Sent Events (SSE) for backend-to-browser push
- **External integration**: REST API + command bus for hooks and external tools

## Module System

Every feature is a module. The platform provides plumbing (routing, database, SSE, scheduling); modules provide the logic.

### Module Definition

Each module registers:

| Concern | Description |
|---|---|
| **Routes** | HTTP handlers mounted under `/api/modules/:name/*` |
| **Migrations** | Versioned schema changes for module-owned tables (prefixed `mod_<name>_`) |
| **Widget** | React component for the dashboard, with size constraints (min/max width and height in grid units) |
| **Config schema** | JSON Schema describing what settings/tokens the module needs |
| **Poll handler** | Optional scheduled function (e.g., fetch GitHub PRs every 5 minutes) |
| **Commands** | Optional command types the module accepts via the command bus |

### Module Context

Each module receives an injected context providing:

- **db** — Knex instance scoped to the module's prefixed tables
- **sse** — Emitter for publishing events to connected browsers
- **config** — Reader for the module's configuration values
- **logger** — Namespaced logger
- **scheduler** — Handle for adjusting poll intervals at runtime

## API Design

All routes are module-scoped. The platform owns a small set of top-level routes; each module gets a namespace.

### Platform Routes

```
GET    /api/modules                          List registered modules + widget constraints
GET    /api/modules/:name/config             Get module configuration (secrets redacted)
PUT    /api/modules/:name/config             Update module configuration
POST   /api/modules/:name/poll               Trigger an immediate poll cycle
GET    /api/dashboard/layout                 Get widget layout (positions, sizes)
PUT    /api/dashboard/layout                 Save widget layout
GET    /api/events                           SSE stream (all modules publish here)
```

### Command Bus

```
POST   /api/modules/:name/commands           Submit a command
GET    /api/modules/:name/commands/:id       Poll for command result
```

### Module Routes

```
*      /api/modules/:name/*                  Delegated to module's registerRoutes
```

## Command Bus

The command bus is the core mechanism for external systems (hooks, CLI tools, other services) to interact with modules. It supports two patterns:

### Fire-and-Forget

External system POSTs a command, receives 202 Accepted, done.

### Request-Reply

External system POSTs a command, receives a `commandId`, then polls for the result. This is how the agent input flow works:

```
Claude Code hook fires
  → POST /api/modules/agent-tracker/commands
    { type: "request-input", payload: { sessionId, prompt, context } }
    ← 201 { commandId: "cmd-abc" }

Hook polls GET /api/modules/agent-tracker/commands/cmd-abc
    ← { status: "pending" }
    ... keeps polling ...

User sees input request in dashboard (pushed via SSE)
User types response, submits via REST

Hook polls GET /api/modules/agent-tracker/commands/cmd-abc
    ← { status: "completed", result: { userInput: "approve the deploy" } }

Hook returns result to Claude Code via stdout
```

### Command Lifecycle

```
Status: pending → completed | failed | cancelled
```

Stored in the `commands` table: `id, module, type, payload, status, result, created_at, completed_at`.

## SSE Hub

Single endpoint (`GET /api/events`), namespaced events. The browser opens one connection; events are dispatched client-side to the relevant widget.

```json
{ "module": "agent-tracker", "type": "session-updated", "data": { ... } }
```

Modules emit events via `ctx.sse.emit(type, data)` — the platform wraps it with the module name and broadcasts.

## Polling Scheduler

Platform-level scheduler that calls each module's poll handler on a configurable interval.

- Default interval defined per module, overridable in module config
- `POST /api/modules/:name/poll` triggers an immediate cycle
- Modules can adjust their interval at runtime via `ctx.scheduler`
- Scheduler respects module enabled/disabled state

## Database

### Platform Tables

```sql
modules            (name PK, enabled, registered_at)
module_configs     (module, key, value, is_secret, updated_at)
commands           (id PK, module, type, payload, status, result, created_at, completed_at)
dashboard_layout   (id PK, layout JSON, updated_at)
platform_migrations (module, version, name, applied_at)
```

### Module Tables

Prefixed with `mod_<moduleName>_` and enforced by a scoped Knex wrapper.

### Migration System

Each module provides versioned migrations (sequential integer versions). On startup, the platform:

1. Queries the last applied version per module from `platform_migrations`
2. Runs pending `up()` migrations in order, each within a transaction
3. Records applied migrations in the tracking table

Modules cannot access each other's tables or platform tables — the scoped Knex wrapper enforces the `mod_<moduleName>_` prefix.

## Integration Configuration

Each module declares a `configSchema` (JSON Schema). The platform provides:

- A settings UI per module (auto-generated from schema or module-provided custom component)
- Secret values stored encrypted in `module_configs` with `is_secret=true`
- Config accessible to backend via `ctx.config.get("key")`

## Initial Modules

### Agent Tracker

Tracks software development agent sessions (starting with Claude Code). Shows session cards with status, provides a text input for sending responses back to agents that need input.

**Tables**: `mod_agent_tracker_sessions`

**Key routes**: Session CRUD, plus commands of type `request-input` via the command bus.

**Hook integration**: Claude Code hooks POST to the command bus when input is needed, then poll for the user's response.

### GitHub PR Tracker

Monitors open pull requests created by or assigned to the user. Shows PR status, CI checks, last comment/review date, and links to GitHub.

**Tables**: `mod_github_pr_tracker_pulls`

**Config**: GitHub personal access token, username, repos to track, poll interval.

**Polling**: Fetches PR state from the GitHub API on a configurable interval (default 5 minutes).

## Project Structure

```
developer-matrix/
  server/
    index.ts                    App entrypoint, startup, migration runner
    platform/
      moduleLoader.ts           Discovers and registers modules
      commandBus.ts             Command submission + polling logic
      sseHub.ts                 SSE connection manager + broadcast
      scheduler.ts              Poll scheduling
      db.ts                     SQLite3 connection + Knex setup
      config.ts                 Module config read/write (encryption)
    modules/
      agent-tracker/
        index.ts                ModuleDefinition export
        routes.ts               Module-specific route handlers
        migrations.ts           Versioned migration definitions
      github-pr-tracker/
        index.ts
        routes.ts
        migrations.ts
  client/
    app/
      Dashboard.tsx             react-grid-layout container
      SSEProvider.tsx            Single EventSource, React context
      ModuleRegistry.ts         Maps module name → widget component
    modules/
      agent-tracker/
        AgentTrackerWidget.tsx
        components/             SessionCard, InputPrompt, etc.
        hooks/                  useAgentSessions, useInputRequests
        api.ts                  REST calls to /api/modules/agent-tracker/*
      github-pr-tracker/
        GitHubPRWidget.tsx
        components/             PRCard, StatusBadge, etc.
        hooks/                  usePullRequests
        api.ts
    shared/
      WidgetFrame.tsx           Common widget chrome (title bar, resize handle)
      types.ts
  hooks/
    claude-code/
      notification.sh           Hook script: POSTs to command bus + polls
  package.json
  tsconfig.json
```
