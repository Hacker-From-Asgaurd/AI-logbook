# VerifyLog (`AI-logbook`)

A private backend logbook API for software engineers to record, verify, search, and analyze AI-assisted coding tasks.

VerifyLog enforces engineering accountability around AI-generated code: any task marked `accepted` or `modified` **must** include at least one concrete verification step, while `rejected` attempts can be logged without verification steps for post-mortem tracking. Every user's logbook is strictly isolated at the query and aggregation layers.

---

## Features and Functionality

- **JWT Authentication & Security**
  - User registration, login, and authenticated profile lookup (`/api/auth/register`, `/api/auth/login`, `/api/auth/me`).
  - Passwords hashed with `bcryptjs` (10 salt rounds) and stripped from JSON responses.
  - Timing-safe login validation returning identical `401 Invalid email or password` responses for unknown emails and wrong passwords.
  - Rate-limited auth endpoints (`20` requests per 15 minutes via `express-rate-limit`), `helmet` security headers, `cors` origin restriction, and `10kb` JSON payload limits.
- **Entry Logbook CRUD (`/api/entries`)**
  - Full create, list, read, partial update (`PATCH`), and delete lifecycle.
  - Strict Zod `.strict()` body validation rejecting unknown fields, empty `PATCH {}` payloads, and client-supplied `user` IDs.
  - Automatic normalization: `tool` and `tags` are trimmed and lowercased, and `tags` are deduplicated (up to 8 unique tags).
  - **Verification Business Rule** (enforced in both Zod schemas and `entry.service.js`): `accepted` and `modified` entries require at least 1 non-empty verification step; `PATCH` evaluates this rule against the **merged document** (stored document + incoming updates).
- **Filtering, Full-Text Search & Pagination**
  - Filter by `outcome`, `tool` (case-insensitive), and `tag` (lowercased), or run MongoDB full-text search via `?q=` across `task`, `prompt`, and `outputSummary`.
  - Coerced integer pagination (`page`, `limit` up to max `50`), sorted by `createdAt` descending, returning `{ data, page, limit, total, totalPages }`.
  - Strict query validation rejects unknown query keys (blocking NoSQL operator injection such as `?tool[$ne]=x`) with `400`.
- **Per-User Privacy Isolation**
  - Every lookup, update, delete, and aggregation scopes by `{ _id, user: req.user.id }`.
  - Requests targeting another user's entry return `404` (never `403`), and malformed IDs fail fast with `400` via `/^[0-9a-fA-F]{24}$/`.
- **Stats Aggregation (`GET /api/entries/stats`)**
  - Single MongoDB `$match` + `$facet` aggregation pipeline returning total entries, total bugs, average bugs (`avgBugs`), outcome counts and percentages (`accepted`, `modified`, `rejected`), per-tool breakdowns (`byTool`), and top 5 tags (`topTags`).
  - Safely returns zeroed metrics for users with no entries.

---

## Technologies Used

| Category | Technology |
| --- | --- |
| Runtime | Node.js (CommonJS) |
| Web Framework | Express 5 (`express` ^5.3.0) |
| Database & ODM | MongoDB, Mongoose (`mongoose` ^9.13.6) |
| Validation | Zod (`zod` ^4.6.7) |
| Authentication & Security | `jsonwebtoken`, `bcryptjs`, `helmet`, `cors`, `express-rate-limit` |
| Configuration & Dev | `dotenv`, `nodemon` |
| Testing | `jest` (^30.5.2), `supertest` (^7.3.2), `mongodb-memory-server` (^12.1.0) |

---

## Application Architecture

The backend follows a layered MVC/service architecture inside `server/src/`:

```text
HTTP Request
   │
   ▼
Express Middleware (helmet, cors, express.json 10kb)
   │
   ▼
Routes (/api/auth, /api/entries) ──▶ auth middleware (JWT) & validate middleware (Zod)
   │
   ▼
Controllers (thin asyncHandler wrappers, HTTP status & response mapping)
   │
   ▼
Services (business rules, merged-PATCH checks, ownership scoping, MongoDB aggregation)
   │
   ▼
Models (Mongoose schemas, pre-save hooks, compound & text indexes)
   │
   ▼
Centralized Error Handler (app.js + ApiError; hides 5xx internal errors)
```

### Project Structure

```text
AI-logbook/
├── .code0/
│   └── tasks/
│       └── 6b27af0218b0984e77144876.md
└── server/
    ├── jest.config.js
    ├── package.json
    ├── .env.example
    ├── src/
    │   ├── app.js                     # Express app, middleware, /api mount, 404 & error handler
    │   ├── server.js                  # Dotenv bootstrap, DB connection, HTTP listen
    │   ├── config/db.js               # Mongoose connection
    │   ├── controllers/
    │   │   ├── auth.controller.js
    │   │   └── entry.controller.js
    │   ├── middleware/
    │   │   ├── auth.js                # Bearer JWT verification -> req.user
    │   │   ├── rateLimiter.js         # Auth rate limiting
    │   │   └── validate.js            # Zod body validation -> 400 { message, errors }
    │   ├── models/
    │   │   ├── User.js                # User schema + bcrypt pre-save hook
    │   │   └── Entry.js               # Entry schema + compound & text indexes
    │   ├── routes/
    │   │   ├── auth.routes.js
    │   │   └── entry.routes.js
    │   ├── services/
    │   │   ├── auth.service.js
    │   │   └── entry.service.js       # CRUD, merged PATCH rule, $facet stats pipeline
    │   ├── utils/
    │   │   ├── ApiError.js
    │   │   ├── asyncHandler.js
    │   │   └── token.js
    │   └── validators/
    │       ├── auth.validator.js
    │       └── entry.validator.js
    └── tests/
        ├── setupEnv.js                # Isolated test env vars
        ├── helpers/
        │   ├── app.js
        │   ├── auth.js
        │   └── db.js                  # In-memory MongoDB + index initialization
        ├── auth.test.js
        ├── entries.test.js
        └── stats.test.js
```

### API Endpoints

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | No | Service health check (`{ "status": "ok" }`) |
| `POST` | `/api/auth/register` | No | Register a new user (`201`) |
| `POST` | `/api/auth/login` | No | Login and receive JWT (`200`) |
| `GET` | `/api/auth/me` | Yes | Get current authenticated user (`200`) |
| `POST` | `/api/entries` | Yes | Create a logbook entry (`201`) |
| `GET` | `/api/entries` | Yes | List/filter/search paginated entries (`200`) |
| `GET` | `/api/entries/stats` | Yes | Aggregated user logbook statistics (`200`) |
| `GET` | `/api/entries/:id` | Yes | Fetch a single entry owned by the user (`200`) |
| `PATCH` | `/api/entries/:id` | Yes | Partially update an entry (`200`) |
| `DELETE` | `/api/entries/:id` | Yes | Delete an entry owned by the user (`204`) |

---

## Setup and Installation

### Prerequisites

- **Node.js** `>= 20` (tested on `v22.19.0`)
- **MongoDB** running locally (e.g. `mongodb://127.0.0.1:27017/ai-logbook`) or a MongoDB Atlas connection string

### Installation

1. Clone the repository and install backend dependencies:
   ```bash
   git clone https://github.com/Hacker-From-Asgaurd/AI-logbook.git
   cd AI-logbook/server
   npm install
   ```

2. Create `server/.env` from `server/.env.example`:
   ```bash
   cp .env.example .env
   ```
   Update `.env` with your values:
   ```env
   PORT=5000
   MONGO_URI=mongodb://127.0.0.1:27017/ai-logbook
   JWT_SECRET=replace-with-a-long-random-secret
   JWT_EXPIRES_IN=1d
   CLIENT_ORIGIN=http://localhost:5173
   ```

---

## Running the Application

From the `server/` directory:

- **Development mode (with auto-reload via nodemon):**
  ```bash
  npm run dev
  ```
- **Production mode:**
  ```bash
  npm start
  ```
- **Run automated test suite (uses `mongodb-memory-server`, does not touch `.env` or local DB):**
  ```bash
  npm test
  ```
- **Run tests with coverage report:**
  ```bash
  npm run test:coverage
  ```

---

## Demonstration

### 1. Live API Verification (PowerShell against `http://localhost:5000/api`)

**Create an entry with `outcome: "accepted"` and empty `verificationSteps` (`400 Bad Request`):**
```json
{
  "message": "Validation failed",
  "errors": [
    {
      "field": "verificationSteps",
      "message": "At least one verification step is required when outcome is accepted or modified"
    }
  ]
}
```

**Create a valid entry (`201 Created`) — `tool` lowercased and `tags` lowercased & deduplicated:**
```json
{
  "user": "6b27beaa426482bf645677e6",
  "task": "Implement VerifyLog entry endpoint",
  "tool": "code0",
  "prompt": "Add entry CRUD with Zod validation",
  "outputSummary": "Created Entry model, validator, service, controller, and routes",
  "verificationSteps": ["Ran unit tests", "Checked curl output"],
  "bugsFound": 1,
  "outcome": "accepted",
  "tags": ["auth", "api"],
  "_id": "6b27beaa426482bf645677e8",
  "createdAt": "2026-12-20T11:40:26.551Z",
  "updatedAt": "2026-12-20T11:40:26.551Z"
}
```

**Filter entries (`GET /api/entries?outcome=accepted&tool=CODE0&tag=auth` -> `200 OK`):**
```json
{
  "data": [
    {
      "_id": "6b27beaa426482bf645677e8",
      "user": "6b27beaa426482bf645677e6",
      "task": "Implement VerifyLog entry endpoint",
      "tool": "code0",
      "prompt": "Add entry CRUD with Zod validation",
      "outputSummary": "Created Entry model, validator, service, controller, and routes",
      "verificationSteps": ["Ran unit tests", "Checked curl output"],
      "bugsFound": 1,
      "outcome": "accepted",
      "tags": ["auth", "api"],
      "createdAt": "2026-12-20T11:40:26.551Z",
      "updatedAt": "2026-12-20T11:40:26.551Z"
    }
  ],
  "page": 1,
  "limit": 10,
  "total": 1,
  "totalPages": 1
}
```

**Cross-user privacy check (`GET /api/entries/:id` as User B -> `404 Not Found`):**
```json
{
  "message": "Entry not found"
}
```

### 2. Automated Test Suite & Coverage (`npm run test:coverage`)

```text
PASS tests/stats.test.js (5.767 s)
PASS tests/entries.test.js (5.081 s)
PASS tests/auth.test.js
----------------------|---------|----------|---------|---------|-------------------
File                  | % Stmts | % Branch | % Funcs | % Lines | Uncovered Line #s
----------------------|---------|----------|---------|---------|-------------------
All files             |   95.16 |    82.92 |   93.87 |    96.5 |
 src                  |   83.87 |    94.11 |   33.33 |    86.2 |
  app.js              |   83.87 |    94.11 |   33.33 |    86.2 | 16,25-27
 src/controllers      |     100 |      100 |     100 |     100 |
 src/middleware       |   93.75 |    78.57 |     100 |   96.55 |
 src/models           |    93.1 |       75 |    87.5 |   96.42 |
 src/routes           |     100 |      100 |     100 |     100 |
 src/services         |   96.26 |    82.53 |     100 |   96.77 |
 src/utils            |   94.73 |    66.66 |     100 |     100 |
 src/validators       |   96.42 |    84.61 |     100 |   96.42 |
----------------------|---------|----------|---------|---------|-------------------

Test Suites: 3 passed, 3 total
Tests:       27 passed, 27 total
```

---

## AI Development Experience (Using Code0)

Development of VerifyLog followed an iterative **plan-first, verify-always** workflow using **Code0** and AI-assisted coding sessions. Rather than generating the entire backend in one pass, each feature was planned upfront, implemented within strict file and architecture boundaries, and verified immediately against either the live local server or an isolated in-memory MongoDB test harness.

Keeping business logic in the service layer and requiring verification steps on every AI-generated change caught subtle edge cases early—for example, realizing that Express 5's default `'simple'` query parser treats `?tool[$ne]=x` as a literal key `'tool[$ne]'` (requiring `.strict()` on the query Zod schema) and resolving `mongodb@7.9.1`'s dynamic `import('os')` conflict inside Jest's VM via `runtimeAdapters: { os }`.

### Specific Tasks Completed with Code0

1. **Express & Mongoose Server Scaffolding (Plan `6b27af0218b0984e77144876`)**
   - Used Code0 to plan and scaffold `server/src/app.js`, `server/src/server.js`, and `server/src/config/db.js` with `helmet`, `cors`, `10kb` JSON body limits, `/api/health`, JSON 404 fallback, and centralized error handling, verified by starting the server and probing `/api/health`.
2. **Entry Feature Design, Zod Validation & Merged-Document PATCH Rule**
   - Used a plan-then-implement workflow to build `Entry.js`, `entry.validator.js`, `entry.service.js`, `entry.controller.js`, and `entry.routes.js`, enforcing the verification-step requirement both in Zod and against the merged stored+incoming document in `PATCH /api/entries/:id`, followed by live endpoint checks on port `5000`.
3. **MongoDB `$facet` Aggregation Stats Endpoint**
   - Planned and implemented `GET /api/entries/stats` in `entry.service.js` using a single `$match` + `$facet` pipeline with `ObjectId` casting, percentage/average rounding, and zero-entry safe defaults, mounted ahead of `/:id`.
4. **Backend Integration Test Suite & Mutation Checks**
   - Built 27 tests across `auth.test.js`, `entries.test.js`, and `stats.test.js` using Jest, Supertest, and `mongodb-memory-server`, then deliberately injected 3 code mutations (removing the service verification rule, dropping the `user` filter in `getEntryById`, and removing the `ObjectId` cast in `getEntryStats`) to verify the suite caught every regression.

---

## Links

- **GitHub Repository:** [https://github.com/Hacker-From-Asgaurd/AI-logbook](https://github.com/Hacker-From-Asgaurd/AI-logbook)
