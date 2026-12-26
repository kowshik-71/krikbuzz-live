# Krikbuzz Live

Real-time cricket match centre with AI commentary, over predictions and fan chat.

**Stack:** Node.js, Express, ws, PostgreSQL (Neon), Groq, plain HTML/CSS/JS.

**Bonus:** installable PWA with offline scorecard, wicket push notifications (needs VAPID keys in `.env`), voice "Ask the match" (Chrome).

## Run locally
1. Node 20.6 or later. In the main folder: `npm install`
2. `cd server`, copy `.env.example` to `.env` and fill it in.
3. `node --env-file=.env server.js`, then open http://localhost:3000

## Tests
From the project root (on Windows PowerShell, `npm.cmd test` also works):

`npm test` runs the cricket rules and unit tests. No database or external API is needed.

`npm run test:contract` checks the API. Start the server first.

## API
| Method and path | Use |
|---|---|
| GET /api/health | Health check |
| POST /api/auth/signup, /api/auth/login | Get a token |
| GET /api/matches, /api/matches/:id/balls?since=seq | Matches and replay |
| GET /api/matches/:id/score, /next-over, /leaderboard, /chat | Read match data |
| POST /api/matches/:id/predictions, /chat, /ask | Fan actions (token) |
| POST /api/matches/:id/simulate | Admin only |
| WS /ws?matchId=demo&since=seq | Live balls, commentary, chat |

## Design notes
**Missed balls:** every ball has a sequence number. A reconnecting client sends the last one. The server buffers live messages while it reads older balls from the database, then sends both in order.

**No invented stats:** the AI only classifies the question. Code calculates the numbers. AI commentary containing digits is replaced by a template.

**At 100,000 fans:** one Node process runs out of memory and CPU for socket fan-out first, then replay queries flood the database when many fans reconnect. Fixes: several WebSocket servers with Redis pub/sub, a separate simulator process, cached recent balls.

## Known limits
- Two instances: set `REDIS_URL` on both and `RUN_SIMULATOR=false` on the second. The chat rate limit is still per instance.
- AI commentary: a fresh line per ball while viewers watch; otherwise AI-written batch lines filled with that ball's players.
- Innings summary: GET /api/matches/:id/summary.
- If Groq is down, chat moderation falls back to a small word list.