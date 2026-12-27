# Krikbuzz Live

Real-time cricket match centre with AI: live scores, ball-by-ball commentary, over predictions, fan chat and "Ask the match". The demo is a **simulated** India v New Zealand T20 that loops forever. Player names are real; every score is simulated.

**Live link:** https://krikbuzz-live-cwhr.onrender.com (free hosting: the first visit after a quiet spell takes about a minute)

## Test logins
| Role | Email | Password |
|---|---|---|
| Fan | demo.fan@krikbuzz.app | DemoFan@2026 |
| Admin | demo.admin@krikbuzz.app | DemoAdmin@2026 |

These are demo accounts only. The admin can bowl one extra ball through `/simulate`.

**Stack:** Node.js, Express, ws, PostgreSQL (Neon), Groq, optional Redis, plain HTML/CSS/JavaScript.

## Features
- **Live:** scoreboard, run rate, projected score, last 6 balls, partnership, runs-per-over chart, batter and bowler cards
- **Match flow:** target, chase tracker with required rate, result, innings comparison, AI innings summary with 3 highlights
- **Scorecard:** both playing XIs, Batting / Out / Yet to bat, dismissal details, bowling figures
- **Fans:** sign up and log in, predictions (10 points exact, 3 for the next bucket), leaderboard, moderated chat (5 messages per 10 seconds)
- **AI:** a commentary line for every ball, grounded answers that refuse what the data cannot answer
- **Extras:** installable PWA, offline score copy, wicket push alerts, voice questions, umpire signals, player search, mobile layout

## Run locally
1. Node 20.6 or later. In the main folder: `npm install`
2. `cd server`, copy `.env.example` to `.env` and fill it in (see below).
3. `node --env-file=.env server.js`, then open http://localhost:3000

| Variable | Needed | Use |
|---|---|---|
| DATABASE_URL | yes | PostgreSQL connection string |
| JWT_SECRET | yes | signs login tokens |
| GROQ_API_KEY | for AI | without it, fixed lines and keyword matching are used |
| VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY | for push | `npx web-push generate-vapid-keys` |
| REDIS_URL | optional | shares live messages between instances |
| RUN_SIMULATOR | optional | `false` on every extra instance |
| PORT, GROQ_MODEL, COMMENTARY_MODEL | optional | overrides |

Admin: sign up, then run `UPDATE users SET role = 'admin' WHERE email = '...';` and log in again.

## Tests
From the main folder (in Windows PowerShell use `npm.cmd`):

| Command | Checks |
|---|---|
| `npm test` | cricket rules, unit, live feed and scorecard tests |
| `npm run test:contract` | API contract; start the server first |

In `server`, with the server running: `node load-test.js` (50 fans, every ball within 1 second). Set `BASE` to test a live link.

## API
| Method and path | Use |
|---|---|
| GET /api/health | health check |
| POST /api/auth/signup, /api/auth/login | get a token |
| GET /api/me | current user (token) |
| GET /api/matches | list matches |
| GET /api/matches/:id/balls?since=seq | replay |
| GET /api/matches/:id/score, /next-over, /leaderboard, /chat, /summary | read match data |
| POST /api/matches/:id/predictions, /chat, /ask | fan actions (token) |
| POST /api/matches/:id/simulate | admin only |
| GET /api/push/key, POST /api/push/subscribe | wicket alerts |
| WS /ws?matchId=demo&since=seq | balls, commentary, chat, summaries |

Without `since`, the WebSocket sends live messages only.

## Deploy (Render)
Build: `npm install`. Start: `node server/server.js`. Add the variables above in the dashboard. Do not run a second copy against the same database unless it has `RUN_SIMULATOR=false`.

## Walkthrough answers
- **Missed balls:** the client sends its last `seq`; the server buffers live messages, sends the older balls, then the buffer.
- **No invented stats:** code calculates every number. The AI only works out what is asked and words the commentary.
- **At 100,000 fans:** socket fan-out in one process breaks first, then replay queries after mass reconnects. Fix with more instances, Redis and a cache of recent balls.

## Feature status
| Requirement | Status |
|---|---|
| M1 auth and roles, M2 live feed, M3 WebSocket replay | Done |
| M4 predictions and leaderboard, M5 moderated chat | Done |
| M6 AI commentary and Ask the match | Done, with fallbacks on Groq limits |
| M7 responsive UI and accessibility basics | Done; not fully tested with a screen reader |
| G1 Redis fan-out | Code done, tested locally with 2 instances; off unless REDIS_URL is set |
| G2 innings summary | Done |
| Bonus: PWA offline score, wicket push, voice ask | Done; behaviour depends on browser support |

## AI usage log
I built this project with AI assistance and directed it from setup to testing.

**My work**
- Set up Node, the Neon database, the Groq key and GitHub.
- Decided the product direction: dashboard layout, navy theme, India v New Zealand match, team scorecard, umpire signals.
- Ran each step and reported failures that led to fixes: voice input cutting off, repeated spoken replies, missing wicket notifications, leftover old team names, and a chase that never produced a result.
- Cross-checked the work against the problem statement with a second AI tool.
- Deployed it on Render and ran the live tests.

**AI help**
- Claude (Anthropic): wrote most of the code, tests and documents, and helped debug.
- Codex (OpenAI): reviewed the project against the requirements and added tests.

**AI inside the app**
- Groq models write commentary and innings summaries, classify questions and moderate chat.

## Known limits
- The chat rate limit is per instance, and login attempts are not limited.
- If Groq is unavailable, moderation uses a small word list only.
- On Groq rate limits, commentary uses pre-written AI or fixed lines.

See [ARCHITECTURE.md](ARCHITECTURE.md).