<div align="center">

<img src="https://raw.githubusercontent.com/LeoFranklin015/tallorder/main/docs/hero.jpg" alt="Tall Order: a daily stacking puzzle on Reddit" width="100%">

# Tall Order

**A daily stacking puzzle that lives inside a Reddit post.**<br>
Load crates onto your truck, clear the low bridges, and get home before your steps run out.<br>
One shared map a day, a subreddit leaderboard and streak flair.

[![Play on Reddit](https://img.shields.io/badge/Play_on-Reddit-FF4500?style=for-the-badge&logo=reddit&logoColor=white)](https://www.reddit.com/r/tall_order_daily_dev)
[![Browser preview](https://img.shields.io/badge/Try_it-in_your_browser-F5A524?style=for-the-badge&logo=vercel&logoColor=white)](https://tallorder-mu.vercel.app/)
[![Demo video](https://img.shields.io/badge/Watch-demo-FF0000?style=for-the-badge&logo=youtube&logoColor=white)](https://www.youtube.com/watch?v=PacsZ0xvNVE)
[![Devpost](https://img.shields.io/badge/Devpost-submission-003E54?style=for-the-badge&logo=devpost&logoColor=white)](https://devpost.com/software/tallorder)

![Devvit Web](https://img.shields.io/badge/Devvit_Web-FF4500?logo=reddit&logoColor=white)
![three.js](https://img.shields.io/badge/three.js-000000?logo=threedotjs&logoColor=white)
![React](https://img.shields.io/badge/React_19-20232A?logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Hono](https://img.shields.io/badge/Hono-E36002?logo=hono&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-DC382D?logo=redis&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?logo=tailwindcss&logoColor=white)

*Built solo for the [Reddit Game of the Day Hackathon](https://redditgameofday2026.devpost.com/).*

</div>

---

## Play it

| | Link |
|---|---|
| 🏁 **Start here (easy map)** | [Community map: Two Bridges](https://www.reddit.com/r/tall_order_daily_dev/comments/1yfu00x/community_map_two_bridges_by_ucomfortable_start993/) |
| 📅 **Daily map** | [r/tall_order_daily_dev](https://www.reddit.com/r/tall_order_daily_dev): the newest pinned post |
| 🌐 **No Reddit account** | [Browser preview](https://tallorder-mu.vercel.app/) (made-up scores) |
| 🎬 **Demo video** | [YouTube](https://www.youtube.com/watch?v=PacsZ0xvNVE) |
| 🧩 **App page** | [developers.reddit.com/apps/tall-order-daily](https://developers.reddit.com/apps/tall-order-daily) |

## Why

Some of the best moments on Reddit are daily game threads: everyone plays the same puzzle, then piles into the comments to compare results, brag about streaks and argue about the best route. Tall Order is built to *live* in that thread instead of being linked from it. The game runs inside the post, and the result comment, streak flair and leaderboard are part of the game.

## How to play

<table>
<tr>
<td width="50%"><img src="https://raw.githubusercontent.com/LeoFranklin015/tallorder/main/docs/1-stack.jpg" alt="Stack your truck"></td>
<td width="50%"><img src="https://raw.githubusercontent.com/LeoFranklin015/tallorder/main/docs/2-bridges.jpg" alt="Mind the bridges"></td>
</tr>
</table>

Three rules, every day:

1. 📦 **Crates:** drive onto a crate to load it. The newest crate goes on top of the stack.
2. 🌉 **Bridges and branches:** each one has a max height, e.g. "max 2 crates". Anything stacked above it gets knocked off.
3. 👣 **Steps:** get home before your steps run out. Spare steps add to your score.

**Score = crate points × 100 + spare steps × 5.** You get 3 stars for the best possible haul and 2 stars for at least 75% of it.

Twist days add one extra rule:

- 🟥 **Fragile:** a fragile red crate breaks anything you try to stack on it.
- 🐦 **Bird:** drive onto a bird and it steals your top crate.
- 🟫 **Mud:** a mud tile costs 2 steps.

Move with the on-screen arrows, by swiping, or with the arrow keys. Undo and Restart are always available. New players get a 2-level tutorial they drive themselves; they can skip it, and replay it from the menu.

### The week

| Day | Theme | Twist |
|---|---|---|
| Mon | Bridge Day | none |
| Tue | Three Bridges | none |
| Wed | Fragile Day | 🟥 Fragile |
| Thu | Bird Day | 🐦 Bird |
| Fri | Market Day: low branches | none |
| Sat | Long Haul: six crates, two bridges | none |
| Sun | Grand Haul: one big board | 🐦 Bird + 🟫 Mud |

## Built for Reddit

<table>
<tr>
<td width="50%"><img src="https://raw.githubusercontent.com/LeoFranklin015/tallorder/main/docs/4-result.jpg" alt="Result card"></td>
<td width="50%"><img src="https://raw.githubusercontent.com/LeoFranklin015/tallorder/main/docs/6-comments.jpg" alt="Results in the comments"></td>
</tr>
<tr>
<td width="50%"><img src="https://raw.githubusercontent.com/LeoFranklin015/tallorder/main/docs/5-daily.jpg" alt="A new map every day"></td>
<td width="50%"><img src="https://raw.githubusercontent.com/LeoFranklin015/tallorder/main/docs/7-builder.jpg" alt="Map builder"></td>
</tr>
</table>

- **Daily post:** a scheduler posts, flairs and pins a new map every day at 00:00 UTC.
- **Pinned recap:** each daily post gets a pinned comment with yesterday's top scores.
- **Result comments:** "Post my result" posts the player's haul from their own account, as a reply under the pinned comment. It's a separate tap, once per player per map, and never required to play.
- **Join:** a separate button subscribes the player, so tomorrow's map shows up in their feed.
- **Streak flair:** finish 2 days or more in a row and your flair shows it, e.g. "🚚 3-day streak".
- **Leaderboards:** a board for each day and each community map, with Snoovatars, plus a weekly board.
- **Community maps:** players build maps in the game. The server solver checks each one before it's posted as a new post with its own leaderboard.
- **Archive:** past days can be replayed as practice. Logged-out visitors can play everything; their scores just aren't saved.

## Fair, solvable maps

<img src="https://raw.githubusercontent.com/LeoFranklin015/tallorder/main/docs/3-route.jpg" alt="Best route" width="100%">

- An exact solver (`src/shared/solver.ts`) proves every map has **exactly one best haul** and several near-best routes.
- On twist days, the obvious "nearest crate first" route can't reach the best haul, and the twist changes the best result.
- An audit (`tools/audit.ts`) flags bridges, trees or mud that don't change the best result, unused crates, and best routes with too much back-and-forth.
- The client sends only the route. The server replays it with the same engine, so **scores can't be faked**.

## How it's built

```
src/client   React feed card + three.js 3D game view (Vite, Tailwind)
src/server   Hono routes on Devvit: Redis scores/streaks/leaderboards, Reddit API, scheduler
src/shared   Deterministic engine, exact solver, daily schedule and maps
tools        Map generator, validator and audit
```

| Piece | Tech |
|---|---|
| Platform | Devvit Web (Reddit Interactive Posts) |
| Game view | three.js, React 19, Tailwind CSS 4 |
| Server | Hono on Devvit's Node runtime |
| Storage | Devvit Redis |
| Reddit | Scheduler, posts, pinned comments, user flair, comments and subscribe as the player |

## Run it locally

Requires Node 24.

```bash
npm install
npm run dev                          # playtest on Reddit
npx vite build --mode preview        # browser preview with a mock server (dist/client/game.html)
npm run test:types && npm run lint   # checks
npx tsx tools/validate.ts <levels.json>               # solver checks for a map file
npx tsx tools/generate.ts <weeks> <seed> <out.json>   # generate new weeks of maps
npm run deploy                       # upload to Devvit
```

## What's next

- More twist days and new vehicles.
- Weekly leagues and subreddit-vs-subreddit challenges.
- Upvoted community maps becoming featured daily maps.

---

<div align="center">

Made by [Leo Franklin](https://github.com/LeoFranklin015) · u/Comfortable_Start993 · Built with [Devvit](https://developers.reddit.com)

</div>
