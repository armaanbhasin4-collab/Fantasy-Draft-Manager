# 2026 Fantasy Draft Assistant

Local decision-support app for a live 14-team Fantasy Football snake draft on August 27, 2026. The live room is fixed to Olave garden at slot 4.

The app is manual-first: player search, pick tracking, roster boards, recommendations, undo/edit/reset, and simulations all work without ESPN sync or paid services. External data refreshes improve the board when credentials or free data are available, but the draft room keeps running from cached/local data if those calls fail.

## Setup

```bash
npm install --cache /tmp/fantasy-draft-manager-npm-cache
npm run build
npm run start
```

Open [http://localhost:3000](http://localhost:3000).

## Verification

```bash
npm test
npm run typecheck
npm run lint
npm run build
```

## Environment

Copy `.env.example` to `.env` and fill only the values you want to use locally.

```bash
cp .env.example .env
```

`.env` is ignored by git. Do not commit real FantasyPros keys, ESPN cookies, league IDs, headers, or session values.

## FantasyPros API

Set:

```bash
FANTASYPROS_API_KEY=your_key_here
```

The server-side refresh route uses the official FantasyPros public API base URL:

```bash
FANTASYPROS_BASE_URL=https://api.fantasypros.com/public/v2/json
```

Refreshes attempt 2026 NFL preseason projections and draft consensus rankings by position, then write a local JSON cache under `data/cache/`.

## Local Data Imports

The bundled fallback player board is always available. To override ADP, create:

```text
data/imports/adp.csv
```

Use this format:

```csv
name,position,team,adp,source
Ja'Marr Chase,WR,CIN,1.8,manual-import
```

The refresh route also attempts nflverse 2025 regular-season player stats and merges matching rows into the board.

## ESPN

Set these only in local `.env`:

```bash
ESPN_LEAGUE_ID=
ESPN_SWID=
ESPN_S2=
```

League ID is visible in ESPN Fantasy URLs for your league. `SWID` and `espn_s2` are browser cookies from an authenticated ESPN session. They are sensitive session credentials; treat them like passwords, keep them out of screenshots and source control, and rotate/log out if exposed.

ESPN sync is optional and isolated from the recommendation engine. If it fails or cannot reconcile picks, use manual mode.

## Draft Day Checklist

1. Refresh data.
2. Verify league settings.
3. Confirm Olave garden is locked at slot 4.
4. Run simulations.
5. Attempt ESPN sync.
6. Keep manual mode on as fallback.
7. Start draft.

## What It Does

- Calculates the full 14-team, 16-round, 224-pick snake draft and the exact Olave garden selections.
- Tracks every drafted player and infers drafting team by pick.
- Recommends top available players with an explainable 0-100 draft score.
- Separates best available value from best pick now using next-pick availability.
- Accounts for roster need, replacement level, ADP/ECR, scarcity, opponent demand, and positional runs.
- Shows expected alternatives if waiting.
- Displays all team rosters and a round-by-round draft board.
- Supports undo, edit pick, destructive reset confirmation, and browser local persistence.
- Runs lightweight ADP-variance simulations for next-pick availability.
- Keeps FantasyPros, nflverse, ADP CSV, local fallback, and ESPN status visible.

## Draft-Day Risk

FantasyPros requires a valid API key and may vary available 2026 endpoint data by account access. ESPN private API behavior can change without notice and is not required for the draft workflow. The safest live path is to refresh data beforehand, run simulations, and rely on the fast manual entry flow during the draft.
