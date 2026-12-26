# Krikbuzz Live: Architecture

```mermaid
flowchart LR
  C[Web client / PWA] -- REST --> A[Express API]
  C <-- WebSocket /ws --> H[WebSocket hub]
  S[Ball simulator] --> D[(PostgreSQL, Neon)]
  S --> H
  A --> D
  A --> G[Groq LLM]
  S --> G
  H <-. optional .-> R[(Redis pub/sub)]
```

API, hub and simulator run in one Node process.

## Ball flow
1. The simulator bowls a ball every 2 seconds (plus insert time).
2. The ball is saved with the next `seq`. The primary key `(match_id, seq)` prevents duplicates.
3. The hub broadcasts it to every fan in the match.
4. Commentary, wicket push and innings summary run afterwards, so the feed never waits for them.

A second-innings chase ends when the target is reached. The demo then starts the next match, so it loops forever. Odd innings are India, even innings are New Zealand. Each wicket stores how the batter was out (bowled, caught or lbw).

## Reconnect and replay
The client sends its last `seq`. The server adds the socket to the room first, buffers live messages while it reads older balls, then sends the older balls followed by the buffer. Balls already sent are skipped.

## Data
| Table | Holds |
|---|---|
| users | email, password hash, name, role |
| matches, balls | match and every delivery with commentary and dismissal |
| predictions | one per fan per over (primary key) |
| chat_messages | accepted messages |
| summaries, push_subs | innings summaries, push subscriptions |

Leaderboard points are calculated from balls when requested, so nothing is scored twice.

## Web client
Plain JavaScript with no build step. Files load in this order and each adds one layer:

| File | Adds |
|---|---|
| index.html | login, feed, predictions, chat, ask, WebSocket connection |
| board.js | stored balls, player cards, over strips |
| extras.js | wicket alerts, voice, push, offline snapshot, summary |
| theme.js, theme.css | side menu, dashboard grid, search, stats |
| teams.js | flags, jerseys, umpire signals |
| scorecard.js | two-team scorecard |
| pro.js, pro.css | icons, chase tracker, innings comparison, offline fallback |
| sw.js, manifest.json | installable app, cached files, push |

Chase figures, comparison and statistics are calculated in the browser from stored balls.

## Security
bcrypt password hashes, JWT bearer tokens, role check on the server, parameterised SQL, secrets in environment variables.

## AI guardrails
- **Ask:** keywords, then the LLM, only choose what is being asked. Code calculates every number. Other questions are refused.
- **Commentary:** lines containing digits are rejected. During rate limits, pre-generated or fixed lines are used.
- **Moderation:** a word list plus the LLM. If the LLM is unavailable, only the word list applies.

## Scaling
With `REDIS_URL` set, instances share messages through Redis. Run the simulator on one instance only (`RUN_SIMULATOR=false` on the others).

At 100,000 fans, socket fan-out in one process and replay queries after mass reconnects break first. Next steps: more hub instances, a separate simulator worker, a cache of recent balls.

## Trade-offs
| Choice | Why | Cost |
|---|---|---|
| One Node process | simple to run and explain | limited fan-out until more instances are added |
| Plain JavaScript client | no build step, fast to load | layers that extend each other are harder to maintain |
| Points calculated on read | cannot be scored twice | query grows with the number of balls |
| Rules choose the number, AI words it | no invented statistics | fewer kinds of questions answered |
| Free hosting and database | no cost | cold starts and usage limits |

## Known limits
The chat rate limit is per instance. Login attempts are not rate limited.
