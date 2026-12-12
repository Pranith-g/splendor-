# Gemcrest

A 3D online gem-trading, engine-building card game for 2–4 players, playable in the browser
with friends (share a room link) or against computer opponents.

Gemcrest plays like the classic Splendor-style engine builder: collect gems, buy cards that give
permanent discounts, attract patrons, and be the first to reach 15 prestige. The name, artwork,
card list and rules text are all original. **Gemcrest is an independent fan-made game and is not
affiliated with or endorsed by any board game publisher.**

## Features

- Real-time online rooms: create a table, share the `/r/CODE` link, 2–4 seats
- Computer opponents (Easy / Normal) to fill empty seats
- Full 3D table (react-three-fiber): faceted gem chips, cards that fly when bought or reserved, deck refills, patrons
- Three views, switched from the top bar or with <kbd>V</kbd>:
  - **2D**: a flat board with large upright cards, the easiest to read
  - **3D**: the table, with an enlarged preview of any card you point at
  - **Cinematic**: a low camera with spotlight lighting and a slow drift
- Keyboard play: <kbd>1</kbd>–<kbd>5</kbd> pick gems, <kbd>Enter</kbd> takes them, <kbd>Esc</kbd> cancels
- Respects the system "reduce motion" setting
- All card and patron art is drawn procedurally at runtime: no image files
- Each browser tab is its own player, so two people can share one computer
- Reconnect: reload or drop out and you get your seat back; a bot plays your turns while you're away (after 60 s)
- Server-authoritative rules: hidden information (deck order, other players' blind reserves) never reaches the browser
- Rematch, game log, rules page, synthesized sound effects, mobile layout

## Rules in one minute

On your turn do **one** thing:

1. Take 3 gems of different colours, or
2. take 2 gems of one colour (only from a pile of 4 or more), or
3. reserve a card (from the table or blind from a deck) and take 1 gold (wild), max 3 reserved, or
4. buy a card from the table or your reserve.

Every card you own is a permanent 1-gem discount of its colour. You may hold at most 10 gems.
A patron visits automatically when your cards meet their wishes (3 prestige). When someone reaches
15 prestige the round is finished; most prestige wins, ties go to the player with fewer cards.

## Project layout

```
packages/engine   Pure TypeScript rules engine, card table, bot AI, Socket.IO protocol types
apps/server       Node + Express + Socket.IO: rooms, bots, reconnects; serves the built client
apps/client       Vite + React client: 3D table (react-three-fiber), 2D board, browser-only mode
```

## Develop

Requires Node 20+.

```bash
npm install
npm run dev        # server on :3001 + client on http://localhost:5173
npm test           # engine unit tests + online integration test
npm run simulate -- 1000   # 1000 bot-vs-bot games: crash check + balance stats
npm run typecheck
```

## Production

```bash
npm install
npm run build      # builds apps/client/dist
npm start          # one server on $PORT (default 3001) serves the game and the sockets
```

Any always-on Node host works (Render, Railway, Fly.io, a VPS). Rooms live in server memory, so
run a single instance.

### Static hosting (Vercel)

Vercel can't run the always-on Socket.IO server, so a build on Vercel (`vercel.json` is included)
runs the table in the browser instead: you play against computer opponents, and online tables with
friends are hidden. To keep online play, run the server on an always-on host and set
`VITE_SERVER_URL` (for example `https://gemcrest.example.com`) on the Vercel project; the client
then connects there. `GEMCREST_LOCAL=1` or `GEMCREST_LOCAL=0` forces either mode in any build.

## Environment variables

| Variable | Where | Purpose |
|---|---|---|
| `PORT` | server | Port the server listens on (default `3001`) |
| `VITE_SERVER_URL` | client build | Socket.IO server to connect to, e.g. when the client is hosted statically |
| `GEMCREST_LOCAL` | client build | `1` forces browser-only mode, `0` forces online mode, in any build |
