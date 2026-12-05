# Sportz

A real-time sports match and live commentary backend built with **Node.js (ES Modules)**, **Express 5**, **Drizzle ORM**, **PostgreSQL**, **WebSockets (`ws`)**, **Zod**, and **Arcjet**.

It provides REST endpoints for managing matches and match commentary alongside a WebSocket server (`/ws`) that broadcasts new matches globally and streams live commentary events per match via pub/sub subscriptions.

---

## Tech Stack

- **Runtime:** Node.js (`"type": "module"`)
- **HTTP Server:** Express `^5.3.0`
- **Database & ORM:** PostgreSQL (`pg ^8.23.1`), Drizzle ORM `^0.45.4`, Drizzle Kit `^0.31.11`
- **Validation:** Zod `^4.6.7`
- **Real-Time Transport:** `ws ^8.23.1`
- **Security & Rate Limiting:** `@arcjet/node ^1.17.0`, `@arcjet/inspect ^1.17.0`
- **Environment Config:** `dotenv ^18.0.10`

---

## Project Structure

```text
sportz/
├── drizzle/
│   ├── 0000_narrow_sumo.sql        # Initial PostgreSQL migration
│   └── meta/                       # Drizzle Kit migration journal & snapshot
├── src/
│   ├── db/
│   │   ├── db.js                   # pg Pool + Drizzle ORM client setup
│   │   └── schema.js               # PostgreSQL tables, enums, indexes, relations
│   ├── routes/
│   │   ├── matches.js              # GET/POST /matches
│   │   └── commentary.js           # GET/POST /matches/:id/commentary (mergeParams)
│   ├── utils/
│   │   └── match-status.js         # Match lifecycle status calculation helpers
│   ├── validation/
│   │   ├── matches.js              # Zod schemas for matches & matchId params
│   │   └── commetary.js            # Zod schemas for commentary list/create
│   ├── ws/
│   │   └── server.js               # WebSocket server (/ws) & per-match pub/sub
│   ├── arcjet.js                   # Arcjet HTTP & WebSocket protection rules
│   ├── index.js                    # App bootstrap, middleware, routes, WS server
│   └── .env                        # Local environment variables (gitignored)
├── drizzle.config.js               # Drizzle Kit configuration
└── package.json
```

---

## Environment Variables

`dotenv` automatically loads from `.env.local`, `.env`, or `src/.env` (in that order).

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `DATABASE_URL` | Yes | — | PostgreSQL connection string used by `pg.Pool` |
| `DATABASE_URL_UNPOOLED` | No | `DATABASE_URL` | Unpooled PostgreSQL URL preferred by `drizzle.config.js` for migrations |
| `ARCJET_KEY` | Yes | — | Arcjet site/project key (app throws at startup if missing) |
| `ARCJET_ENV` | No | `LIVE` | Set to `DRY_RUN` to log Arcjet rules without blocking; any other value (including `development`) runs in `LIVE` mode |
| `PORT` | No | `8000` | HTTP and WebSocket server port |
| `HOST` | No | `0.0.0.0` | Host interface to bind |
| `NEON_API_KEY` | No | — | Optional Neon API key for Neon CLI/workflows |

Example `.env` / `src/.env`:

```env
DATABASE_URL=postgresql://user:password@host:5432/sportz?sslmode=require
ARCJET_KEY=ajkey_...
ARCJET_ENV=DRY_RUN
PORT=8000
HOST=0.0.0.0
```

---

## Getting Started

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Configure environment variables**

   Create `.env` or `src/.env` with `DATABASE_URL` and `ARCJET_KEY` (see above).

3. **Apply the database schema**

   Using Drizzle Kit migrations (from `drizzle/0000_narrow_sumo.sql`) or schema push:

   ```bash
   npx drizzle-kit migrate
   # or
   npx drizzle-kit push
   ```

4. **Start the server**

   - **Development (watch mode):**
     ```bash
     npm run dev
     ```
   - **Production:**
     ```bash
     npm start
     ```

   By default, the server starts at:
   - HTTP: `http://localhost:8000`
   - WebSocket: `ws://localhost:8000/ws`

---

## Database Schema

Defined in `src/db/schema.js`:

### `match_status` Enum
`'scheduled' | 'live' | 'finished'`

### `matches` Table
| Column | Type | Constraints / Default |
| --- | --- | --- |
| `id` | `serial` | Primary key |
| `sport` | `text` | Not null |
| `home_team` | `text` | Not null |
| `away_team` | `text` | Not null |
| `status` | `match_status` | Not null, default `'scheduled'` |
| `start_time` | `timestamptz` | Not null |
| `end_time` | `timestamptz` | Nullable |
| `home_score` | `integer` | Not null, default `0` |
| `away_score` | `integer` | Not null, default `0` |
| `created_at` | `timestamptz` | Not null, default `now()` |

- **Index:** `matches_status_start_time_idx` on `(status, start_time)`

### `commentary` Table
| Column | Type | Constraints / Default |
| --- | --- | --- |
| `id` | `serial` | Primary key |
| `match_id` | `integer` | Not null, FK → `matches.id` (`ON DELETE CASCADE`) |
| `minute` | `integer` | Nullable |
| `sequence` | `integer` | Not null |
| `period` | `text` | Nullable |
| `event_type` | `text` | Not null |
| `actor` | `text` | Nullable |
| `team` | `text` | Nullable |
| `message` | `text` | Not null |
| `metadata` | `jsonb` | Nullable |
| `tags` | `text[]` | Nullable |
| `created_at` | `timestamptz` | Not null, default `now()` |

- **Indexes:**
  - `commentary_match_sequence_idx` on `(match_id, sequence)`
  - `commentary_match_created_at_idx` on `(match_id, created_at)`

---

## REST API

All routes (except `GET /`) pass through `securityMiddleware()` from `src/arcjet.js`.

### Health Check

- **`GET /`**
  - **Response (`200`):** `"Hello from Express server!"`

---

### Matches (`/matches`)

#### `GET /matches`
Lists matches ordered by `createdAt` descending (newest first).

- **Query Parameters:**
  - `limit` *(optional)*: Coerced positive integer (`1`–`100`). Defaults to `50` (`MAX_LIMIT = 100`).
- **Response (`200`):**
  ```json
  {
    "data": [
      {
        "id": 1,
        "sport": "football",
        "homeTeam": "Arsenal",
        "awayTeam": "Chelsea",
        "status": "scheduled",
        "startTime": "2026-12-10T18:00:00.000Z",
        "endTime": "2026-12-10T20:00:00.000Z",
        "homeScore": 0,
        "awayScore": 0,
        "createdAt": "2026-12-05T10:00:00.000Z"
      }
    ]
  }
  ```

#### `POST /matches`
Creates a match, computes its initial `status` from `startTime` and `endTime` (`scheduled`, `live`, or `finished`), and broadcasts `match_created` to all connected WebSocket clients.

- **Request Body:**
  ```json
  {
    "sport": "football",
    "homeTeam": "Arsenal",
    "awayTeam": "Chelsea",
    "startTime": "2026-12-10T18:00:00Z",
    "endTime": "2026-12-10T20:00:00Z",
    "homeScore": 0,
    "awayScore": 0
  }
  ```
  - `startTime` and `endTime` must be ISO 8601 date-time strings with a timezone offset (`Z` or `±HH:MM`), and `endTime` must be after `startTime`.
  - `homeScore` and `awayScore` are optional non-negative integers (default `0`).
- **Response (`201`):** `{ "data": { ...createdMatch } }`
- **Errors:** `400` on validation failure, `500` on DB error.

---

### Commentary (`/matches/:id/commentary`)

Nested router mounted with `Router({ mergeParams: true })`.

#### `GET /matches/:id/commentary`
Lists commentary entries for a specific match, ordered by `createdAt` descending (newest first).

- **Path Parameters:**
  - `id`: Coerced positive integer match ID.
- **Query Parameters:**
  - `limit` *(optional)*: Coerced positive integer (`1`–`100`). Defaults to `100` (`MAX_LIMIT = 100`).
- **Response (`200`):** `{ "data": [ ... ] }`
- **Errors:** `400` on invalid match ID or query parameters, `500` on DB error.

#### `POST /matches/:id/commentary`
Creates a commentary entry for a match and broadcasts it to WebSocket clients subscribed to that `matchId`.

- **Path Parameters:**
  - `id`: Coerced positive integer match ID.
- **Request Body:**
  ```json
  {
    "minutes": 42,
    "sequence": 1,
    "period": "1H",
    "eventType": "goal",
    "actor": "Bukayo Saka",
    "team": "Arsenal",
    "message": "Curled finish into the top corner!",
    "metadata": { "xg": 0.34 },
    "tags": ["goal", "highlight"]
  }
  ```
  - **Required:** `minutes` (coerced non-negative integer; stored in the `minute` DB column), `message` (trimmed non-empty string).
  - **Optional:** `sequence` (default `0`), `period`, `eventType` (default `'commentary'`), `actor`, `team`, `metadata` (`Record<string, unknown>`), `tags` (`string[]`).
- **Response (`201`):** `{ "data": { ...createdCommentary } }`
- **Errors:**
  - `400`: Invalid match ID or commentary payload.
  - `404`: `{ "error": "Match not found" }` (PostgreSQL foreign-key violation `23503`).
  - `500`: Unexpected server/database error.

---

## WebSocket Server (`/ws`)

Implemented in `src/ws/server.js` using `ws` with a `1 MB` max payload and a `30s` ping/pong heartbeat to terminate stale connections.

### Connection URL
```text
ws://localhost:8000/ws
```

### Client → Server Messages

| Message | Behavior |
| --- | --- |
| `{"type":"subscribe","matchId":1}` | Subscribes the socket to commentary events for match `1` (`matchId` must be a JSON integer) |
| `{"type":"unsubscribe","matchId":1}` | Unsubscribes the socket from match `1` |

### Server → Client Messages

| Event | Scope | Example Payload |
| --- | --- | --- |
| `welcome` | Connecting socket | `{"type":"welcome"}` |
| `subscribed` | Subscribing socket | `{"type":"subscribed","matchId":1}` |
| `unsubscribed` | Unsubscribing socket | `{"type":"unsubscribed","matchId":1}` |
| `match_created` | **All** open clients | `{"type":"match_created","data":{...}}` |
| `commentary` | **Subscribers** of `matchId` | `{"type":"commentary","data":{...}}` |
| `error` | Sending socket | `{"type":"error","message":"Invalid Json"}` |

### Testing with Browser DevTools

Wait for `{ type: "welcome" }` before sending `subscribe` (the server runs `await wsArcjet.protect(req)` before attaching the socket `'message'` listener):

```js
const fanA = new WebSocket("ws://localhost:8000/ws");

fanA.onmessage = (e) => {
  const msg = JSON.parse(e.data);
  console.log("[Fan A - Match 1]", msg);

  if (msg.type === "welcome") {
    fanA.send(JSON.stringify({ type: "subscribe", matchId: 1 }));
  }
};
```

### Testing with `wscat`

```bash
wscat -c ws://localhost:8000/ws
# Wait for {"type":"welcome"}, then send:
{"type":"subscribe","matchId":1}
```

> **Windows PowerShell note:** If `ExecutionPolicy` is `Restricted`, run `wscat.cmd -c ws://localhost:8000/ws` instead of `wscat`. Also set `ARCJET_ENV=DRY_RUN` during local CLI testing so `wsArcjet` bot detection does not reject non-browser clients.

---

## Security & Rate Limiting (`src/arcjet.js`)

- **HTTP Middleware (`httpArcjet`):**
  - `shield` protection
  - `slidingWindow` rate limit (`max: 50` requests per `10s`)
  - Returns `429` (`Too many requests`), `403` (`Forbidden`), or `503` (`Service unavailable`) on failure.
- **WebSocket Protection (`wsArcjet`):**
  - `shield` protection
  - `detectBot` (allows `CATEGORY:SEARCH_ENGINE` and `CATEGORY:PREVIEW`)
  - `slidingWindow` rate limit (`max: 5` connections per `2s`)
  - Closes rejected connections with `1013 Rate limit exceeded`, `1008 Access denied`, or `1011 Server security error`.

---

## Additional Implementation Notes

- **Unwired helpers ready for future routes:**
  - `updateScoreSchema` in `src/validation/matches.js`
  - `syncMatchStatus` in `src/utils/match-status.js`
- **Validation filename:** `src/validation/commetary.js` (missing the `n` in `commentary`) is imported as-is by `src/routes/commentary.js`.
