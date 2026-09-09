# Học Triết Hay Mất Đất

Real-time multiplayer strategy game foundation for a university Philosophy presentation. The server owns room state and territory mechanics; no question battle or authentication is implemented.

## Run locally

1. Install dependencies with `npm install`.
2. Create or validate the database schema with `npm run db:setup`.
3. Set the local SQL Server details in `.env`:

   ```env
   PORT=3000
   CLIENT_ORIGIN=http://localhost:3000
   DB_SERVER=localhost
   DB_PORT=1433
   DB_NAME=Game24h
   DB_DATABASE=Game24h
   DB_USER=sa
   DB_PASSWORD=your_strong_password
   DB_ENCRYPT=false
   DB_TRUST_SERVER_CERTIFICATE=true
   ```

4. Start the development server: `npm run dev`.
5. Open [http://localhost:3000](http://localhost:3000).

`GET /api/health` returns `200` only when both Node.js and SQL Server are reachable. It returns `503` with `database: "unavailable"` while SQL Server credentials, service, or database setup are incomplete.

## Demo flow

1. Register or log in with a username and password. A username is the player's displayed name.
2. In tab one, configure and create a room; the host receives a persistent six-digit code.
3. Open more tabs, register or log in, and join using the same code. Every player chooses their own team; they may switch freely while the room is waiting. Teams have no player limit, and the lobby shows the current member count for every team.
4. The host starts the game after every player has selected a team. Team selection is then locked. All tabs receive the same map and leaderboard in real time.
5. Click a territory adjacent to your team’s land. The server validates the player, room, team status, adjacency, and territory before allowing an attack.
6. The host sees **DEVELOPMENT TEST CONTROLS** in the territory panel: capture progress, castle damage, reset territory, eliminate team, and reset game. Regular neutral land changes owner after seven test increments; the server broadcasts every update.
7. Enemy territory attacks create a `WAITING` contest state only. The Philosophy question battle is intentionally not implemented.

## REST API

| Method | Route | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Server and SQL Server health |
| GET | `/api/teams` | Seeded teams |
| GET | `/api/territories` | Territory map |
| GET | `/api/rooms/:roomCode` | Authoritative room/game state |
| POST | `/api/rooms` | Create a room (`playerName`) |
| POST | `/api/rooms/:roomCode/join` | Join a room (`playerName`) |
| POST | `/api/rooms/:roomCode/start` | Start a ready room |

## Main files

```text
client/                         Browser screens, Socket.IO client, map UI
server/config/database.js       mssql connection pool
server/database/                SQL Server schema and seed scripts
server/repositories/            Parameterized data access modules
server/services/                Room and server-authoritative game rules
server/controllers/             REST handlers
server/routes/                  API routing
server/socket/gameSocket.js     Multiplayer Socket.IO event handlers
```
