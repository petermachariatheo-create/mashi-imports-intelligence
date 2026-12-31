# MashiImports Intelligence

A modern, lightweight, locally deployable AI agent platform for a realistic import business environment. Simulate and support import operations where AI agents monitor operations, analyse documents, compare suppliers, estimate costs, identify discrepancies and recommend business actions.

This platform doubles as a practical demonstration of agentic modelling, prompt engineering, context engineering, token prediction, context management and model evaluation.

## What it demonstrates

- **Configurable, observable, auditable agents** — change prompts, providers, models, parameters, context, input files, tools and output destinations without modifying source code.
- **Long-running agents** — scheduled execution, event triggers, persisted state and execution resumes.
- **Full agent lifecycle** — Prompt Studio with immutable versions and rollbacks, Context Manager with reusable profiles, Model/Provider settings with live model discovery, Tools registry, Execution History, Output Comparison, Audit Explorer, Evaluation and Experiment Reports.

## Tech stack

- **Frontend:** React, TypeScript-free JSX, Vite, Tailwind CSS, Lucide icons, Recharts-ready.
- **Backend:** Node.js, Fastify.
- **Database:** SQLite via Drizzle ORM (`better-sqlite3`).
- **AI:** OpenAI-compatible SDK with configurable provider endpoints. Initial provider: OpenRouter. Initial model: a selectable Nemotron free model.
- **Files:** local filesystem behind a storage abstraction.
- **Validation:** Zod (schemas defined server-side).
- **Scheduling:** lightweight persistent scheduler backed by SQLite.
- **Charts:** Recharts available via the frontend dependency set.

No Kubernetes, Redis, microservices, external databases or complex orchestration frameworks. The entire app runs locally with a simple Node.js process. The frontend is built and served by the backend in production mode.

## Architecture

A modular monolith with clearly separated modules:

- Agent runtime
- Prompt management
- Model providers
- Model configurations
- Context management
- File management
- Document processing
- Tool registry
- Execution management
- Scheduling
- Event handling
- Audit and observability
- Evaluation
- Output management

Key directories:

```
mashi-imports/
  server/src/
    db/            # Drizzle schema, DB client, init, seed
    modules/       # aiProvider, documents, runtime, scheduler
    routes/        # Fastify API routes
    index.js       # Server entrypoint (serves built SPA + API)
  web/src/
    pages/         # One page per navigation route
    components/    # Shared UI kit
    lib/           # API client and formatting helpers
  data/            # SQLite DB and uploaded files (git-ignored)
```

## Navigation

- **Operations:** Command Centre, Imports, Suppliers, Decisions and approvals
- **Agent Workbench:** Agent Profiles, Prompt Studio, Context Manager, Model and Provider Settings, Tools and Capabilities, Schedules and Triggers
- **Observability:** Execution History, Output Comparison, Audit Explorer, Evaluation, Experiment Reports
- **Administration:** Files and Storage, Application Settings

## Getting started

Prerequisites: Node.js 20+ (built and tested with Node 22) and npm.

```bash
cd mashi-imports
npm install
cp .env.example .env      # optionally set OPENROUTER_API_KEY for real model calls
npm run dev               # API on :3001 + Vite dev server on :5173
```

Or build and run a single production process:

```bash
npm run build:web
npm start                 # serves API + built frontend on :3001
```

Open http://localhost:3001 (or the Vite dev URL for hot reload).

## Demo mode (no API key)

If the configured provider has no API key, the agent runtime falls back to a clearly-labelled **simulation fallback** that produces a realistic response referencing the supplied documents and input. This keeps the platform demonstrable end-to-end without credentials. When a key is configured, real OpenAI-compatible model calls are used and tool calling is supported.

## Seed data

On first boot the app seeds **fictional demonstration data**: 5 suppliers, 6 import transactions, 2 pending approvals, 2 prompts with published versions, one OpenRouter provider and Nemotron config, one context profile, one agent profile, 4 tools, one schedule, 4 demonstration documents, and one historical execution. Seed data is editable, removable and clearly identified as fictional demonstration data. Reset with:

```bash
rm -f data/mashi.db data/mashi.db-wal data/mashi.db-shm
npm run db:seed   # not required; seeding is automatic on next start
```

## Security notes

- API keys remain server-side; the API masks provider keys (`****`) in responses.
- Environment variables hold secrets and deployment config (`.env.example` provided).
- Do not hardcode secrets, model names, prompts, output paths, supplier names or business transactions into application logic.
- Protect confidential information: the seeded data is fictional and safe to share.

## Configuration highlights

- Providers: name, provider type (`openai_compatible`), base URL, API key, default model, active flag.
- Model configs: model, temperature, max output tokens, top-p, timeout, retry count. The provider can expose model discovery; manual model IDs are always allowed.
- Every execution records provider, model identifier and parameters, plus the exact prompt version and context file IDs.
- Token counts are estimates, not exact.
- Files support upload/download/preview/search/folders/tags/metadata/versioning/delete/multi-select/classification. Transaction inputs, reusable reference knowledge, generated outputs and audit logs are separated; agents only see explicitly selected files.