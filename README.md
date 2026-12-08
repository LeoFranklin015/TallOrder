# Tall Order

A daily route-and-stacking puzzle for Reddit, built on Devvit Web.

Every day the whole subreddit gets the same small farm map. Drive the truck around it, load crates and bring them home before the steps run out. The puzzle is choosing which crates to take, and in which order, so the right ones are still on the stack when you get home.

**Play it**

- Daily map: https://www.reddit.com/r/tall_order_daily_dev/comments/1yfinan/tall_order_15_tue_three_bridges/
- Easy community map to start with: https://www.reddit.com/r/tall_order_daily_dev/comments/1yfu00x/community_map_two_bridges_by_ucomfortable_start993/
- Test subreddit: https://www.reddit.com/r/tall_order_daily_dev
- Browser preview, no Reddit account needed (made-up scores): https://tallorder-mu.vercel.app/
- Code: https://github.com/LeoFranklin015/tallorder

## How to play

Move with the arrows around the truck, by swiping, or with the arrow keys. Undo and Restart are always available.

**Three core rules (every day)**

1. **Crates:** drive onto a crate to load it. The newest crate goes on top of the stack.
2. **Bridges and branches:** each has a max height, e.g. "max 2 crates". Driving under it knocks off every crate above that number.
3. **Steps:** get home before your steps run out. Spare steps add to your score.

**Extra rules (only on the days that use them)**

- **Fragile:** while the red crate is on top, other crates break instead of loading.
- **Bird:** drive onto a bird and it steals your top crate.
- **Mud:** a mud tile costs 2 steps.

**Score:** crate points × 100 + spare steps × 5. You get 3 stars for the best possible haul and 2 stars for at least 75% of it.

## The week

| Day | Theme | Extra rule |
|---|---|---|
| Mon | Bridge Day | none |
| Tue | Three Bridges | none |
| Wed | Fragile Day | Fragile |
| Thu | Bird Day | Bird |
| Fri | Market Day: low branches | none |
| Sat | Long Haul: six crates, two bridges | none |
| Sun | Grand Haul: one big board | Bird and Mud |

New players start with a 2-level tutorial they drive themselves. They can skip it, and once skipped or finished it doesn't show again. It can be replayed from the menu at any time.

## Reddit features

- **Daily post:** a scheduler posts, flairs and pins a new map every day at 00:00 UTC.
- **Pinned recap:** each daily post gets a pinned comment with yesterday's top scores.
- **Result comments:** after a run, "Post my result" posts the player's haul from their own account, as a reply under the pinned comment (the daily recap, or a stickied prompt on community maps). It's a separate tap, once per player per map, and never required to keep playing.
- **Join:** a separate button on the result card subscribes the player to the subreddit, so tomorrow's map shows up in their feed.
- **Streaks:** every day finished counts. Streaks of 2 days or more show as user flair, e.g. "🚚 3-day streak".
- **Leaderboard:** each day and each community map has its own board with Snoovatars, plus a weekly board. Scores are replayed on the server.
- **Logged out:** visitors can play the full map; their score just isn't saved.
- **Make a map:** players build their own map in the game. The server solver checks that it can be solved, then publishes it as a new post.
- **Archive:** past days can be played as practice.

## Fair play

Every map is checked by an exact solver (`src/shared/solver.ts`). A map is kept only if it has one best haul, several near-best routes, a "nearest crate first" route can't reach the best haul, and its extra rule changes the best result. The server replays every submitted route, so scores can't be faked.

## Development

Requires Node 24.

- `npm run dev`: playtest on Reddit
- `npx vite build --mode preview`: browser preview with a mock server (`dist/client/game.html`)
- `npm run test:types`, `npm run lint`: checks
- `npx tsx tools/validate.ts <levels.json>`: solver checks for a map file
- `npx tsx tools/generate.ts <weeks> <seed> <out.json>`: generate new weeks of maps
- `npm run deploy` / `npm run launch`: upload / publish

Code: `src/client` (React + three.js game and feed card), `src/server` (Hono routes, Redis, Reddit API), `src/shared` (engine, solver, levels).
