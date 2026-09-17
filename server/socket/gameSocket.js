const roomService = require('../services/roomService');
const gameService = require('../services/gameService');
const playerRepository = require('../repositories/playerRepository');
const teamRepository = require('../repositories/teamRepository');
const roomRepository = require('../repositories/roomRepository');
const authService = require('../services/authService');
const crypto = require('crypto');

function registerGameSocket(io) {
  const sessions = new Map();
  const authTokens = new Map();
  const timers = new Map();
  const contestQueues = new Map(); // `${roomCode}_${territoryId}` -> Array<{ playerId, socketId, teamId, playerName }>

  const getAck = (args) => {
    for (let i = args.length - 1; i >= 0; i -= 1) {
      if (typeof args[i] === 'function') return args[i];
    }
    return null;
  };

  const reply = (acknowledgement, operation) => Promise.resolve()
    .then(() => operation())
    .then((data) => {
      if (typeof acknowledgement === 'function') {
        acknowledgement({ ok: true, data });
      }
      return data;
    })
    .catch((error) => {
      if (typeof acknowledgement === 'function') {
        acknowledgement({ ok: false, error: error.message || 'Unexpected server error.' });
      } else {
        console.warn('Socket error (no callback):', error.message);
      }
    });




  const requireHost = (socket) => {
    const session = sessions.get(socket.id);
    if (!session?.isHost) throw new Error('Chỉ có host mới có quyền thực hiện thao tác này.');
    return session;
  };

  const requireAccount = (socket) => {
    const session = sessions.get(socket.id);
    if (!session?.account) throw new Error('Vui lòng đăng nhập trước.');
    return session;
  };

  const requireRoom = (socket) => {
    const session = sessions.get(socket.id);
    if (!session?.roomCode) throw new Error('Vui lòng tham gia phòng trước.');
    return session;
  };

  const createAuthenticatedSession = (socket, account) => {
    const authToken = crypto.randomBytes(32).toString('hex');
    const prior = sessions.get(socket.id) || {};
    authTokens.set(authToken, account);
    sessions.set(socket.id, { ...prior, account, authToken });
    return { account, authToken };
  };

  async function broadcastRoomState(roomCode) {
    io.to(roomCode).emit('room:state', await roomService.getRoomState(roomCode));
  }

  async function broadcastGameState(roomCode, eventName = 'territory:updated') {
    const state = await gameService.getGameState(roomCode);
    io.to(roomCode).emit('game:state', state);
    io.to(roomCode).emit(eventName, state);
    io.to(roomCode).emit('leaderboard:updated', state.leaderboard);
    return state;
  }

  function stopTimer(roomCode) {
    const timer = timers.get(roomCode);
    if (timer) clearInterval(timer);
    timers.delete(roomCode);
  }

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
      } catch (error) {
        stopTimer(roomCode);
        console.error('Game timer failed:', error.message);
      }
    }, 1000));
  }

  io.on('connection', (socket) => {
    const authToken = socket.handshake.auth?.token;
    const restoredAccount = authTokens.get(authToken);
    if (restoredAccount) sessions.set(socket.id, { account: restoredAccount, authToken });
    socket.emit('auth:session', { account: restoredAccount || null });

    socket.on('ping', () => socket.emit('pong', { message: 'pong' }));

    socket.on('auth:register', ({ username, password } = {}, ...args) => reply(getAck(args), async () => {
      const account = await authService.register(username, password);
      return createAuthenticatedSession(socket, account);
    }));

    socket.on('auth:login', ({ username, password } = {}, ...args) => reply(getAck(args), async () => {
      const account = await authService.login(username, password);
      return createAuthenticatedSession(socket, account);
    }));

    socket.on('auth:resetPassword', ({ username, newPassword } = {}, ...args) => reply(getAck(args), async () => {
      const account = await authService.resetPassword(username, newPassword);
      return createAuthenticatedSession(socket, account);
    }));

    socket.on('auth:logout', (...args) => reply(getAck(args), async () => {
      const session = sessions.get(socket.id);
      if (session?.authToken) authTokens.delete(session.authToken);
      sessions.set(socket.id, { ...session, account: null, authToken: null });
      return { loggedOut: true };
    }));

    socket.on('room:create', (settings = {}, ...args) => reply(getAck(args), async () => {
      const session = requireAccount(socket);
      const result = await roomService.createRoom(session.account, settings);
      const roomCode = result.room.RoomCode;
      sessions.set(socket.id, { ...session, roomCode, playerId: result.player.PlayerId, isHost: true });
      socket.join(roomCode);
      await broadcastRoomState(roomCode);
      return { ...result, isHost: true };
    }));

    socket.on('room:join', ({ roomCode } = {}, ...args) => reply(getAck(args), async () => {
      const session = requireAccount(socket);
      const result = await roomService.joinRoom(roomCode, session.account);
      const canonicalCode = result.room.RoomCode;
      const isHost = Number(result.room.HostAccountId) === Number(session.account.AccountId);
      sessions.set(socket.id, { ...session, roomCode: canonicalCode, playerId: result.player.PlayerId, isHost });
      socket.join(canonicalCode);
      socket.to(canonicalCode).emit('room:playerJoined', result.player);
      await broadcastRoomState(canonicalCode);
      return { ...result, isHost };
    }));

    socket.on('room:state', (...args) => reply(getAck(args), async () => {
      const session = requireRoom(socket);
      return roomService.getRoomState(session.roomCode);
    }));

    socket.on('room:chooseTeam', ({ teamId } = {}, ...args) => reply(getAck(args), async () => {
      const session = requireRoom(socket);
      const state = await roomService.chooseTeam(session.roomCode, session.playerId, teamId);
      io.to(session.roomCode).emit('room:state', state);
      return state;
    }));

    socket.on('room:kickPlayer', ({ playerId } = {}, ...args) => reply(getAck(args), async () => {
      const session = requireHost(socket);
      const state = await roomService.kickPlayer(session.roomCode, session.account.AccountId, playerId);
      io.to(session.roomCode).emit('room:state', state);
      io.to(session.roomCode).emit('room:playerKicked', { playerId });
      return state;
    }));

    socket.on('player:ready', ({ ready = true } = {}, ...args) => reply(getAck(args), async () => {
      const session = requireRoom(socket);
      const room = await roomService.findRoomOrFail(session.roomCode);
      roomService.setReady(room.RoomId, session.playerId, ready);
      const state = await roomService.getRoomState(session.roomCode);
      io.to(session.roomCode).emit('room:state', state);
      return state;
    }));

    socket.on('team:rename', ({ teamId, newName } = {}, ...args) => reply(getAck(args), async () => {
      const session = requireHost(socket);
      const name = String(newName || '').trim();
      if (!name || name.length > 50) throw new Error('Tên đội cần từ 1 đến 50 ký tự.');
      await teamRepository.updateName(teamId, name);
      const roomState = await roomService.getRoomState(session.roomCode);
      io.to(session.roomCode).emit('room:state', roomState);
      if (roomState.room.Status === 'RUNNING') {
        const gameState = await gameService.getGameState(session.roomCode);
        io.to(session.roomCode).emit('game:state', gameState);
      }
      return { success: true, teamId, teamName: name };
    }));

    socket.on('room:templates', (...args) => reply(getAck(args), async () => {
      const session = requireAccount(socket);
      return roomRepository.findHistoryByHost(session.account.AccountId);
    }));

    socket.on('room:deleteTemplate', ({ roomId } = {}, ...args) => reply(getAck(args), async () => {
      const session = requireAccount(socket);
      if (!roomId) throw new Error('Mã phòng không hợp lệ.');
      await roomRepository.deleteRoom(Number(roomId), session.account.AccountId);
      return { success: true, roomId };
    }));

    socket.on('room:updateTemplate', ({ roomId, roomName, durationMinutes, maxPlayers, requiredCorrectAnswers, questions } = {}, ...args) => reply(getAck(args), async () => {
      const session = requireAccount(socket);
      if (!roomId) throw new Error('Mã phòng không hợp lệ.');
      const name = String(roomName || '').trim();
      if (name.length < 3 || name.length > 100) throw new Error('Tên phòng cần từ 3 đến 100 ký tự.');
      const dur = Number(durationMinutes || 10);
      if (!Number.isInteger(dur) || dur < 1 || dur > 120) throw new Error('Thời lượng phải từ 1 đến 120 phút.');
      const reqProg = Number(requiredCorrectAnswers || 7);
      if (!Number.isInteger(reqProg) || reqProg < 1 || reqProg > 100) throw new Error('Số câu đúng cần từ 1 đến 100.');
      const maxP = maxPlayers === '' || maxPlayers == null ? null : Number(maxPlayers);
      if (maxP !== null && (!Number.isInteger(maxP) || maxP < 2 || maxP > 500)) throw new Error('Giới hạn thành viên phải từ 2 đến 500.');
      const qList = Array.isArray(questions) ? questions.map((q) => String(q).trim()).filter(Boolean) : [];

      await roomRepository.updateRoom(Number(roomId), session.account.AccountId, {
        roomName: name,
        durationSeconds: dur * 60,
        maxPlayers: maxP,
        requiredCorrectAnswers: reqProg,
        questions: qList
      });
      return { success: true, roomId };
    }));

    socket.on('game:start', (...args) => reply(getAck(args), async () => {
      const session = requireHost(socket);
      await roomService.startRoom(session.roomCode);
      const state = await broadcastGameState(session.roomCode, 'game:start');
      io.to(session.roomCode).emit('game:start', state);
      startTimer(session.roomCode);
      return state;
    }));

    socket.on('game:end', (...args) => reply(getAck(args), async () => {
      const session = requireHost(socket);
      stopTimer(session.roomCode);
      await roomService.endRoom(session.roomCode);
      const state = await broadcastGameState(session.roomCode, 'game:end');
      io.to(session.roomCode).emit('game:end', state);
      return state;
    }));

    socket.on('territory:selected', ({ territoryId } = {}, ...args) => reply(getAck(args), async () => {
      const session = requireRoom(socket);
      const selection = await gameService.selectTerritory(session.roomCode, session.playerId, territoryId);
      socket.emit('territory:selected', selection);
      return selection;
    }));

    // Cooperative Quiz Question Fetching
    socket.on('quiz:getQuestion', ({ territoryId } = {}, ...args) => reply(getAck(args), async () => {
      const session = requireRoom(socket);
      return gameService.getQuestionForTerritory(session.roomCode, session.playerId, territoryId);
    }));

    // Cooperative Quiz Answer Submission
    socket.on('quiz:submitAnswer', ({ territoryId, questionId, answer, timeMs } = {}, ...args) => reply(getAck(args), async () => {
      const session = requireRoom(socket);
      const result = await gameService.submitCaptureAnswer(session.roomCode, session.playerId, territoryId, questionId, answer, timeMs);
      
      if (result.correct) {
        const eventName = result.isCaptured ? 'territory:captured' : 'territory:captureProgress';
        io.to(session.roomCode).emit(eventName, result);
        await broadcastGameState(session.roomCode, eventName);
      } else {
        socket.emit('player:out', { playerId: session.playerId, cooldownSeconds: 15 });
        io.to(session.roomCode).emit('room:playerOut', {
          playerId: session.playerId,
          playerName: session.account?.Username,
          cooldownSeconds: 15
        });
        await broadcastGameState(session.roomCode);
      }
      return result;
    }));

    // 1v1 Battle Matchmaking
    socket.on('battle:requestMatch', ({ territoryId } = {}, ...args) => reply(getAck(args), async () => {
      const session = requireRoom(socket);
      const player = await playerRepository.findById(session.playerId);
      if (!player || !player.TeamId) throw new Error('Vui lòng chọn đội trước.');
      if (gameService.isPlayerOut(session.playerId)) {
        throw new Error(`Bạn đang bị OUT! Chờ ${gameService.getPlayerCooldownSeconds(session.playerId)}s.`);
      }

      const queueKey = `${session.roomCode}_${territoryId}`;
      const queue = contestQueues.get(queueKey) || [];

      // Find an opponent from another team
      const opponentIndex = queue.findIndex((item) => item.teamId !== player.TeamId && item.playerId !== player.PlayerId);

      if (opponentIndex !== -1) {
        const opponent = queue.splice(opponentIndex, 1)[0];
        contestQueues.set(queueKey, queue);

        const battle = await gameService.initiate1v1Contest(session.roomCode, opponent.playerId, player.PlayerId, territoryId);
        const sanitized = gameService.getSanitizedBattle(battle);

        // Notify both players and room
        io.to(session.roomCode).emit('battle:started', sanitized);
        io.to(opponent.socketId).emit('battle:matched', sanitized);
        socket.emit('battle:matched', sanitized);

        return { matched: true, battle: sanitized };
      }

      // No opponent yet -> add to queue
      queue.push({
        playerId: player.PlayerId,
        playerName: player.PlayerName,
        teamId: player.TeamId,
        socketId: socket.id
      });
      contestQueues.set(queueKey, queue);

      return { matched: false, queued: true, territoryId };
    }));

    // 1v1 Battle Answer Submission
    socket.on('battle:submitAnswer', ({ battleId, answer, timeMs } = {}, ...args) => reply(getAck(args), async () => {
      const session = requireRoom(socket);
      const result = await gameService.submit1v1Answer(battleId, session.playerId, answer, timeMs);

      if (result.winner || result.loser || result.isDraw) {
        io.to(session.roomCode).emit('battle:result', result);
        await broadcastGameState(session.roomCode, 'territory:updated');
      } else {
        io.to(session.roomCode).emit('battle:playerAnswered', {
          battleId,
          playerId: session.playerId
        });
      }
      return result;
    }));

    // Development Controls (Host)
    socket.on('dev:captureIncrement', ({ territoryId } = {}, ...args) => reply(getAck(args), async () => {
      const session = requireHost(socket);
      const state = await gameService.incrementCapture(session.roomCode, session.playerId, territoryId);
      io.to(session.roomCode).emit('territory:captureProgress', state);
      await broadcastGameState(session.roomCode, 'territory:captured');
      return state;
    }));

    socket.on('dev:castleDamage', ({ territoryId, amount } = {}, ...args) => reply(getAck(args), async () => {
      const session = requireHost(socket);
      if (![1, 5].includes(Number(amount))) throw new Error('Damage amount must be 1 or 5.');
      const result = await gameService.damageCastle(session.roomCode, territoryId, Number(amount));
      io.to(session.roomCode).emit(result.destroyed ? 'castle:destroyed' : 'castle:damaged', result);
      if (result.destroyed) io.to(session.roomCode).emit('team:eliminated', { teamId: result.teamId });
      await broadcastGameState(session.roomCode);
      return result;
    }));

    socket.on('dev:resetTerritory', ({ territoryId } = {}, ...args) => reply(getAck(args), async () => {
      const session = requireHost(socket);
      const state = await gameService.resetTerritory(session.roomCode, territoryId);
      await broadcastGameState(session.roomCode);
      return state;
    }));

    socket.on('dev:eliminateTeam', ({ teamId } = {}, ...args) => reply(getAck(args), async () => {
      const session = requireHost(socket);
      const result = await gameService.eliminateTeam(session.roomCode, teamId);
      io.to(session.roomCode).emit('team:eliminated', { teamId: result.teamId });
      await broadcastGameState(session.roomCode);
      return result;
    }));

    socket.on('dev:resetGame', (...args) => reply(getAck(args), async () => {
      const session = requireHost(socket);
      const state = await gameService.resetGame(session.roomCode);
      startTimer(session.roomCode);
      await broadcastGameState(session.roomCode);
      return state;
    }));


    socket.on('disconnect', async () => {
      const session = sessions.get(socket.id);
      sessions.delete(socket.id);
      if (!session) return;
      try {
        await playerRepository.setOnline(session.playerId, false);
        socket.to(session.roomCode).emit('room:playerLeft', { playerId: session.playerId });
        await broadcastRoomState(session.roomCode);
      } catch (error) {
        console.error('Could not update disconnected player:', error.message);
      }
    });
  });
}

module.exports = { registerGameSocket };

