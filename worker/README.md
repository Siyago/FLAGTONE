# FLAGTONE multiplayer room service

This is a separate Cloudflare Worker because Durable Objects must be deployed as a Worker service. It does not replace the static Pages site.

## Deploy

1. In Cloudflare, create a Worker named `flagtone-rooms`.
2. Connect the `Siyago/FLAGTONE` GitHub repository and set the Worker root directory to `worker`.
3. Set the build/deploy command to `npx wrangler deploy`.
4. Keep `worker/wrangler.toml` as the configuration file. It creates the `ROOMS` Durable Object binding and its first SQLite migration.
5. Deploy, then copy the Worker URL (for example, the `workers.dev` URL).

## API

- `POST /api/rooms` with `{ "name": "Player" }` creates a room.
- `POST /api/rooms/{CODE}/join` with `{ "name": "Player" }` joins a waiting room.
- `GET /api/rooms/{CODE}` returns the lobby.
- `GET /api/rooms/{CODE}/ws?playerId=...` opens the room WebSocket.

The room supports up to four players. The host starts a shared round; the Durable Object holds the answer privately and broadcasts it only after everyone submits or the 45-second alarm fires.

## Current integration status

The room service is the multiplayer backend foundation. The static game UI still needs its room-creation/join/lobby controls connected to this Worker URL before players can use online rooms from the game page.
