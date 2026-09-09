const roomService = require('../services/roomService');
const gameService = require('../services/gameService');
const playerRepository = require('../repositories/playerRepository');
const authService = require('../services/authService');
const crypto = require('crypto');

function registerGameSocket(io) {
  const sessions = new Map();
  const authTokens = new Map();
  const timers = new Map();
  const reply = (acknowledgement, operation) => Promise.resolve(operation())
    .then((data) => acknowledgement?.({ ok: true, data }))
    .catch((error) => acknowledgement?.({ ok: false, error: error.message || 'Unexpected server error.' }));
  const requireHost = (socket) => {
    const session = sessions.get(socket.id);
    if (!session?.isHost) throw new Error('Only the host can use development controls.');
    return session;
  };
  const requireAccount = (socket) => {
    const session = sessions.get(socket.id);
    if (!session?.account) throw new Error('Vui lòng đăng nhập trước.');
    return session;
  };
  const createAuthenticatedSession = (socket, account) => {
    const authToken = crypto.randomBytes(32).toString('hex');
    const prior = sessions.get(socket.id) || {};
    authTokens.set(authToken, account);
    sessions.set(socket.id, { ...prior, account, authToken });
    return { account, authToken };
  };
  async function broadcastRoomState(roomCode) { io.to(roomCode).emit('room:state', await roomService.getRoomState(roomCode)); }
  async function broadcastGameState(roomCode, eventName = 'territory:updated') {
    const state = await gameService.getGameState(roomCode);
    io.to(roomCode).emit('game:state', state);
    io.to(roomCode).emit(eventName, state);
    io.to(roomCode).emit('leaderboard:updated', state.leaderboard);
    return state;
  }
  function stopTimer(roomCode) { const timer = timers.get(roomCode); if (timer) clearInterval(timer); timers.delete(roomCode); }
  function startTimer(roomCode) {
    stopTimer(roomCode);
    timers.set(roomCode, setInterval(async () => {
      try {
        const state = await gameService.getGameState(roomCode);
        if (state.remainingTime > 0 && state.status === 'RUNNING') {
          io.to(roomCode).emit('game:timer', { remainingTime: state.remainingTime });
          return;
        }
        stopTimer(roomCode);
        if (state.status === 'RUNNING') await roomService.endRoom(roomCode);
        const finished = await broadcastGameState(roomCode, 'game:end');
        io.to(roomCode).emit('game:end', finished);
      } catch (error) { stopTimer(roomCode); console.error('Game timer failed:', error.message); }
    }, 1000));
  }

  io.on('connection', (socket) => {
    const authToken = socket.handshake.auth?.token;
    const restoredAccount = authTokens.get(authToken);
    if (restoredAccount) sessions.set(socket.id, { account: restoredAccount, authToken });
    socket.emit('auth:session', { account: restoredAccount || null });
    socket.on('ping', () => socket.emit('pong', { message: 'pong' }));
    socket.on('auth:register', ({ username, password } = {}, acknowledgement) => reply(acknowledgement, async () => {
      const account = await authService.register(username, password);
      return createAuthenticatedSession(socket, account);
    }));
    socket.on('auth:login', ({ username, password } = {}, acknowledgement) => reply(acknowledgement, async () => {
      const account = await authService.login(username, password);
      return createAuthenticatedSession(socket, account);
    }));
    socket.on('auth:logout', (acknowledgement) => reply(acknowledgement, async () => {
      const session = sessions.get(socket.id);
      if (session?.authToken) authTokens.delete(session.authToken);
      sessions.set(socket.id, { ...session, account: null, authToken: null });
      return { loggedOut: true };
    }));
    socket.on('room:create', (settings = {}, acknowledgement) => reply(acknowledgement, async () => {
      const session = requireAccount(socket); const result = await roomService.createRoom(session.account, settings); const roomCode = result.room.RoomCode;
      sessions.set(socket.id, { ...session, roomCode, playerId: result.player.PlayerId, isHost: true }); socket.join(roomCode); await broadcastRoomState(roomCode); return { ...result, isHost: true };
    }));
    socket.on('room:join', ({ roomCode } = {}, acknowledgement) => reply(acknowledgement, async () => {
      const session = requireAccount(socket); const result = await roomService.joinRoom(roomCode, session.account); const canonicalCode = result.room.RoomCode;
      const isHost = result.room.HostAccountId === session.account.AccountId;
      sessions.set(socket.id, { ...session, roomCode: canonicalCode, playerId: result.player.PlayerId, isHost }); socket.join(canonicalCode);
      socket.to(canonicalCode).emit('room:playerJoined', result.player); await broadcastRoomState(canonicalCode); return { ...result, isHost };
    }));
    socket.on('room:state', (acknowledgement) => reply(acknowledgement, async () => { const session = sessions.get(socket.id); if (!session) throw new Error('Join a room first.'); return roomService.getRoomState(session.roomCode); }));
    socket.on('room:chooseTeam', ({ teamId } = {}, acknowledgement) => reply(acknowledgement, async () => {
      const session = sessions.get(socket.id); if (!session) throw new Error('Join a room first.'); const state = await roomService.chooseTeam(session.roomCode, session.playerId, teamId); io.to(session.roomCode).emit('room:state', state); return state;
    }));
    socket.on('room:kickPlayer', ({ playerId } = {}, acknowledgement) => reply(acknowledgement, async () => {
      const session = requireHost(socket); const state = await roomService.kickPlayer(session.roomCode, session.account.AccountId, playerId); io.to(session.roomCode).emit('room:state', state); io.to(session.roomCode).emit('room:playerKicked', { playerId }); return state;
    }));
    socket.on('player:ready', ({ ready = true } = {}, acknowledgement) => reply(acknowledgement, async () => {
      const session = sessions.get(socket.id); if (!session) throw new Error('Join a room first.'); const room = await roomService.findRoomOrFail(session.roomCode); roomService.setReady(room.RoomId, session.playerId, ready); const state = await roomService.getRoomState(session.roomCode); io.to(session.roomCode).emit('room:state', state); return state;
    }));
    socket.on('game:start', (acknowledgement) => reply(acknowledgement, async () => {
      const session = requireHost(socket); await roomService.startRoom(session.roomCode); const state = await broadcastGameState(session.roomCode, 'game:start'); io.to(session.roomCode).emit('game:start', state); startTimer(session.roomCode); return state;
    }));
    socket.on('game:end', (acknowledgement) => reply(acknowledgement, async () => {
      const session = requireHost(socket); stopTimer(session.roomCode); await roomService.endRoom(session.roomCode); const state = await broadcastGameState(session.roomCode, 'game:end'); io.to(session.roomCode).emit('game:end', state); return state;
    }));
    socket.on('territory:selected', ({ territoryId } = {}, acknowledgement) => reply(acknowledgement, async () => {
      const session = sessions.get(socket.id); if (!session) throw new Error('Join a room first.'); const selection = await gameService.selectTerritory(session.roomCode, session.playerId, territoryId); socket.emit('territory:selected', selection); return selection;
    }));
    socket.on('territory:attackStarted', ({ territoryId } = {}, acknowledgement) => reply(acknowledgement, async () => {
      const session = sessions.get(socket.id); if (!session) throw new Error('Join a room first.'); const result = await gameService.startAttack(session.roomCode, session.playerId, territoryId); const eventName = result.type === 'contest' ? 'territory:attackStarted' : 'territory:updated'; io.to(session.roomCode).emit(eventName, result); await broadcastGameState(session.roomCode, eventName); return result;
    }));
    socket.on('dev:captureIncrement', ({ territoryId } = {}, acknowledgement) => reply(acknowledgement, async () => {
      const session = requireHost(socket); const state = await gameService.incrementCapture(session.roomCode, session.playerId, territoryId); io.to(session.roomCode).emit('territory:captureProgress', state); await broadcastGameState(session.roomCode, 'territory:captured'); return state;
    }));
    socket.on('dev:castleDamage', ({ territoryId, amount } = {}, acknowledgement) => reply(acknowledgement, async () => {
      const session = requireHost(socket); if (![1, 5].includes(Number(amount))) throw new Error('Damage amount must be 1 or 5.'); const result = await gameService.damageCastle(session.roomCode, territoryId, Number(amount)); io.to(session.roomCode).emit(result.destroyed ? 'castle:destroyed' : 'castle:damaged', result); if (result.destroyed) io.to(session.roomCode).emit('team:eliminated', { teamId: result.teamId }); await broadcastGameState(session.roomCode); return result;
    }));
    socket.on('dev:resetTerritory', ({ territoryId } = {}, acknowledgement) => reply(acknowledgement, async () => { const session = requireHost(socket); const state = await gameService.resetTerritory(session.roomCode, territoryId); await broadcastGameState(session.roomCode); return state; }));
    socket.on('dev:eliminateTeam', ({ teamId } = {}, acknowledgement) => reply(acknowledgement, async () => { const session = requireHost(socket); const result = await gameService.eliminateTeam(session.roomCode, teamId); io.to(session.roomCode).emit('team:eliminated', { teamId: result.teamId }); await broadcastGameState(session.roomCode); return result; }));
    socket.on('dev:resetGame', (acknowledgement) => reply(acknowledgement, async () => { const session = requireHost(socket); const state = await gameService.resetGame(session.roomCode); startTimer(session.roomCode); await broadcastGameState(session.roomCode); return state; }));
    socket.on('disconnect', async () => { const session = sessions.get(socket.id); sessions.delete(socket.id); if (!session) return; try { await playerRepository.setOnline(session.playerId, false); socket.to(session.roomCode).emit('room:playerLeft', { playerId: session.playerId }); await broadcastRoomState(session.roomCode); } catch (error) { console.error('Could not update disconnected player:', error.message); } });
  });
}

module.exports = { registerGameSocket };
