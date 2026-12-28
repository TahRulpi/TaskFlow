# TaskFlow

A small, production-minded **project & task manager** (Kanban board + project health insights), built as a full-stack portfolio project.

It is deliberately small in features and deliberate in engineering: layered architecture, a separate microservice, both REST and GraphQL, tests at every layer, containers, and CI.

```
┌──────────────┐      /api, /graphql      ┌─────────────────────┐   SQL    ┌────────────┐
│  React + TS  │ ───────────────────────▶ │  API (Node + TS)    │ ───────▶ │ PostgreSQL │
│  (Vite)      │    nginx, same origin    │  Express · GraphQL  │          └────────────┘
└──────────────┘                          │  JWT · Zod          │
                                          └─────────┬───────────┘
                                                    │ HTTP (2s timeout, graceful fallback)
                                          ┌─────────▼───────────┐
                                          │ Analytics (Python)  │  stateless microservice
                                          │ FastAPI · Pydantic  │
                                          └─────────────────────┘
```

## Features

- Sign up / log in (bcrypt-hashed passwords, JWT auth)
- Projects: create, list, delete
- Kanban board per project: add tasks with priority and due date, move them between *To do → In progress → Done*
- Project insights from the analytics service: completion rate, overdue tasks, priority breakdown and a 0–100 health score
- If the analytics service is down, the app keeps working and says so instead of failing
- **Player profile**: completing quests earns XP (Common 10 / Rare 25 / Epic 50) that adds up into levels, a daily streak, and badges such as *First Quest*, *Epic Hunter*, *Perfect Project* and *On Fire*
- **Boss battles**: every project is a boss (the *Procrastination Dragon*, the *Deadline Hydra*...) whose HP is the XP of its quests. Finishing quests deals damage; the final blow is celebrated in the toast
- **AI Quest Helper**: type a goal like "launch my portfolio" and Claude suggests 5–8 quests with priorities and due dates. You tick the ones you want before anything is saved. Without an API key a built-in planner does the same job
- **Weekly XP chart** on the profile, with exact numbers on hover and a table for screen readers
- **Drag-and-drop board**: drag quest cards between columns (the buttons still work for keyboard and touch)
- **Reward shop**: every XP is also a coin. Spend coins on themes (including a dark *Starry Night* theme) and avatar frames

## Tech stack

| Layer | Tech |
|---|---|
| Frontend | React 19, TypeScript, Vite, React Router |
| AI | Claude via the official `@anthropic-ai/sdk`, structured output validated with Zod |
| API | Node.js, TypeScript, Express 5, GraphQL (graphql-yoga), Zod, JWT |
| Microservice | Python 3.12, FastAPI, Pydantic v2 |
| Database | PostgreSQL 16 (enums, FKs with cascade, indexes) |
| Infra | Docker (multi-stage, non-root), Docker Compose, nginx, GitHub Actions CI |
| Tests | Vitest + Supertest (API), pytest (analytics) |

## Run it

### Deploy online (free)

See [DEPLOY.md](DEPLOY.md): Neon for PostgreSQL, Render for the services. `render.yaml` describes all three services.

### Option A: Docker (everything)

```bash
cp .env.example .env        # then set JWT_SECRET
docker compose up --build
```

Open http://localhost:8080. The GraphQL playground (GraphiQL) is at http://localhost:4000/graphql.

### Option B: local dev, no Docker or database needed

```bash
# 1. analytics service
cd services/analytics
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
uvicorn app.main:app --port 8000

# 2. API (uses in-memory storage when DATABASE_URL isn't set, so no Postgres needed)
cd services/api
npm install
npm run dev

# 3. frontend
cd web
npm install
npm run dev                          # http://localhost:5173
```

To use Postgres locally instead, set `DATABASE_URL` (or `STORAGE=postgres`). The schema is created on start-up.

### Tests

```bash
cd services/api && npm test          # 19 tests: auth, ownership, validation, GraphQL, fallback, XP, levels, streaks, badges
cd services/api && npm run test:pg   # the SQL repositories against a real (embedded) PostgreSQL
cd services/analytics && pytest      # 7 tests: metrics, edge cases, HTTP contract
```

## API

### REST

All routes except register and login need `Authorization: Bearer <token>`.

| Method | Path | Description |
|---|---|---|
| POST | `/api/auth/register` | Create account, returns `{ token, user }` |
| POST | `/api/auth/login` | Log in, returns `{ token, user }` |
| GET | `/api/auth/me` | Current user |
| GET / POST | `/api/projects` | List / create projects |
| GET / PATCH / DELETE | `/api/projects/:id` | Read / update / delete a project |
| GET / POST | `/api/projects/:id/tasks?status=done` | List (filterable) / create tasks |
| GET | `/api/projects/:id/insights` | Insights from the analytics service |
| PATCH / DELETE | `/api/tasks/:id` | Update / delete a task. Completing one returns a `reward` (XP, level-up, new badges) |
| GET | `/api/player` | Player profile: level, XP, streaks, badges, XP per day for the last week |
| GET | `/api/shop` | Coins, catalogue (owned / equipped) and current loadout |
| POST | `/api/shop/buy` · `/api/shop/equip` | `{ itemId }`. Prices come from the server, never the request |
| GET | `/api/ai/status` | Whether the Claude planner is configured |
| POST | `/api/ai/plan` | `{ goal }` → suggested quests (nothing saved). Rate-limited to 10 per 10 minutes per player |

Errors share one shape: `{ "error": { "code": "VALIDATION_ERROR", "message": "...", "details": { "title": ["Required"] } } }`.

### GraphQL

The board screen loads a project, its tasks and its insights (from another service) in **one** request:

```graphql
query Board($id: ID!) {
  project(id: $id) {
    name
    tasks { title status priority dueDate }
    insights { completionRate overdue healthScore }
    boss { name maxHp hp defeated }
  }
}
```

**Why both?** REST is used for simple commands (create, update, delete), which are cacheable and easy to reason about. GraphQL is used for read-heavy screens that need nested data from several sources without over-fetching.

## Engineering decisions

**Layered architecture (MVC-style, SOLID)**
```
services/api/src
├── domain/          types, errors, Zod validation, progression rules (levels, streaks, badges)
├── repositories/    interfaces + Postgres and in-memory implementations
├── services/        business rules (Auth, Project, Task, Insights, Player)
├── clients/         AnalyticsClient + QuestPlanner interfaces (HTTP, Claude and built-in versions)
├── http/            Express routes and middleware (thin controllers)
├── graphql/         schema and resolvers that reuse the same services
└── container.ts     composition root: the only place concrete classes are wired up
```

- **Single Responsibility**: routes only translate HTTP, services hold the rules, repositories only do data access.
- **Dependency Inversion**: services depend on `TaskRepository` and `AnalyticsClient` *interfaces*. That is why tests run against in-memory repositories and a fake analytics client, with no database or network.
- **Open/Closed**: adding a MySQL backend means one new class that implements the repository interfaces. No service changes.
- **Design patterns**: Repository, Dependency Injection / Composition Root, Adapter (the analytics client), plus a Strategy-style storage switch (`STORAGE=memory`).
- REST and GraphQL **share the same service layer**, so business rules and authorization live in one place.

**Player progression (XP, levels, badges)**
- **The server decides the reward.** The browser only says "this quest is done"; the API looks up the quest's priority and awards XP itself, so a user can't send themselves 9999 XP.
- **No XP farming.** XP is recorded in an `xp_events` ledger with `UNIQUE(task_id)`. Moving a quest out of *done* and back pays nothing the second time. Because the database enforces it (`INSERT ... ON CONFLICT DO NOTHING`), it also holds if two requests race.
- **Badges are rules (Strategy pattern, Open/Closed).** Each badge is one object with an `isEarned(facts)` function in `domain/player.ts`. Adding a badge means adding one entry; no other code changes.
- **Testable time.** Streaks depend on the date, so the clock is injected. Tests move it forward day by day to check a 7-day streak.
- Levels follow a simple curve: reaching the next level costs 100 × your current level (Lv 2 at 100 XP, Lv 3 at 300, Lv 4 at 600).

**Boss battles, shop and AI**
- **Bosses have no state of their own.** A boss's HP is computed from the project's quests on every read (`domain/boss.ts`), so it can never drift out of sync with the board.
- **Coins can't be double-spent.** Coins are XP earned minus prices paid. On Postgres, a purchase runs in a transaction holding a per-user advisory lock (`pg_advisory_xact_lock`), so two purchases at the same moment can't both pass the balance check. A test fires two purchases at once against real Postgres to prove it. Prices come from the server's catalogue; a `price` in the request is ignored.
- **AI output is untrusted input.** The Claude planner asks for structured output (a Zod schema the API enforces), and then the server validates every field again with stricter rules: 1–8 quests, titles 1–120 characters with control and bidirectional-override characters stripped, known priorities only, due dates 0–60 days out. Anything that fails, and any timeout, rate limit or refusal, falls back to the built-in planner, so the feature never breaks. Suggestions are never saved automatically: the player picks them, and each one goes through the normal validated *create task* endpoint.
- **Cost and abuse controls.** The API key lives only on the server, AI calls have a 25-second timeout and one retry, and `/api/ai/plan` is rate-limited per player. The goal text is wrapped in tags and the system prompt treats it as data, not instructions.
- **Strategy pattern again.** `QuestPlanner` has two implementations (Claude and built-in); the composition root picks one from config.

**Microservice boundary.** Analytics is stateless and CPU-only: it receives task data and returns metrics. It could be scaled, rewritten or redeployed on its own. The API calls it with a 2-second timeout and **degrades gracefully** (insights become `null`) instead of letting one failing service take everything down. Only the fields it needs are sent: no titles or descriptions.

**Security**
- Passwords hashed with bcrypt. Login gives the same error for an unknown email and a wrong password, so it doesn't reveal which accounts exist.
- JWT pinned to `HS256`. The secret is required in production: no silent default.
- Every SQL query is parameterized. Dynamic `UPDATE` columns come from a fixed whitelist.
- Authorization is checked in the service layer. Other users' resources return **404, not 403**, so their IDs can't be probed.
- All input is validated with Zod. Body size is limited, auth routes are rate-limited, `helmet` sets security headers, and internal errors are never leaked to clients.
- Containers run as non-root users. The analytics service is not exposed outside the Docker network.

## How I used AI tools

I used AI assistants (Claude / Copilot) to speed up scaffolding and boilerplate. I treated their output like a pull request from a teammate: **reviewed, tested and hardened, not pasted.** Examples of what I checked and changed:

- **Authorization**: generated CRUD code often checks *that* a record exists but not *who owns it*. I added ownership checks to every service method, and a test where one user tries to read and edit another user's data.
- **SQL injection**: I made sure dynamic `UPDATE` queries build column names from a whitelist and pass values only as parameters.
- **Secrets**: I removed the fallback JWT secret in production, so a missing config fails loudly.
- **JWT**: I pinned the algorithm to block algorithm-confusion attacks.
- **Error leaks**: GraphQL masks unexpected errors, so only domain errors (validation, not-found) reach the client.
- **Resilience**: I added the timeout and fallback around the microservice call, which first drafts didn't have.
- **Race conditions**: a first version of the shop checked the coin balance and then inserted the purchase in two separate steps, so two requests at once could spend the same coins. I moved both into one locked transaction and wrote a test that races two purchases.
- **Trusting AI output**: the AI Quest Helper validates the model's reply like any other user input and keeps working when the model is unavailable.
- **Deployment config**: Render's `fromService.host` gives a *private* hostname, so the live site at first called an address browsers can't reach. I map bare service names to their public `onrender.com` address and log the resolved URLs at startup.

Prompting approach: give the model the interfaces and constraints first (types, repository contracts, error format), ask for one layer at a time, then verify each layer with tests before moving on.

## What I'd add next

- Store XP and quest totals on the user row instead of summing the ledger each time (fine at this size, slower with thousands of quests)
- DataLoader to batch `taskCount` lookups on the projects list (avoids N+1 queries)
- Refresh tokens in httpOnly cookies instead of localStorage
- Versioned migrations (e.g. node-pg-migrate) instead of one idempotent schema file
- Project members and roles, so bosses can be fought as a team
- OpenTelemetry tracing across the API and analytics service
