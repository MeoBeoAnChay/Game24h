const { getPool, sql } = require('../config/database');
const roomService = require('./roomService');
const teamRepository = require('../repositories/teamRepository');
const playerRepository = require('../repositories/playerRepository');
const territoryRepository = require('../repositories/territoryRepository');
const eventRepository = require('../repositories/gameEventRepository');
const questionRepository = require('../repositories/questionRepository');
const { AppError } = require('../models/appError');

const battlesByRoom = new Map();
const activeBattles = new Map(); // battleId -> battle
const territoryWaitQueues = new Map(); // `${roomId}_${territoryId}` -> Map<teamId, Array<{ playerId, playerName, socketId }>>
const playerCooldowns = new Map(); // playerId -> timestamp

function isNeighbor(first, second) {
  const firstRow = Number(first?.RowIndex);
  const firstColumn = Number(first?.ColumnIndex);
  const secondRow = Number(second?.RowIndex);
  const secondColumn = Number(second?.ColumnIndex);

  if (![firstRow, firstColumn, secondRow, secondColumn].every(Number.isInteger)) return false;
  if (firstRow === secondRow) return Math.abs(firstColumn - secondColumn) === 1;
  if (Math.abs(firstRow - secondRow) !== 1) return false;

  // Odd rows are shifted half a cell right in the rendered hexagonal board.
  const firstX = firstColumn + ((firstRow % 2) * 0.5);
  const secondX = secondColumn + ((secondRow % 2) * 0.5);
  return Math.abs(firstX - secondX) <= 0.5;
}

async function isAdjacent(teamId, territoryId) {
  const territories = await territoryRepository.findAll();
  const target = territories.find((territory) => territory.TerritoryId === Number(territoryId));
  if (!target) return false;
  return territories.some((territory) => territory.OwnerTeamId === Number(teamId) && isNeighbor(territory, target));
}

function getRemainingTime(room) {
  if (room.Status !== 'RUNNING' || !room.StartedAt) return room.DurationSeconds;
  const elapsed = Math.floor((Date.now() - new Date(room.StartedAt).getTime()) / 1000);
  return Math.max(0, room.DurationSeconds - elapsed);
}

function isPlayerOut(playerId) {
  const expiry = playerCooldowns.get(Number(playerId));
  if (!expiry) return false;
  if (Date.now() >= expiry) {
    playerCooldowns.delete(Number(playerId));
    playerRepository.clearOut(playerId).catch(() => {});
    return false;
  }
  return true;
}

function getPlayerCooldownSeconds(playerId) {
  const expiry = playerCooldowns.get(Number(playerId));
  if (!expiry) return 0;
  const remaining = Math.ceil((expiry - Date.now()) / 1000);
  if (remaining <= 0) {
    playerCooldowns.delete(Number(playerId));
    playerRepository.clearOut(playerId).catch(() => {});
    return 0;
  }
  return remaining;
}

async function setPlayerCooldown(playerId, seconds = 15) {
  const outUntil = new Date(Date.now() + seconds * 1000);
  playerCooldowns.set(Number(playerId), outUntil.getTime());
  try {
    await playerRepository.setOut(playerId, outUntil);
  } catch (error) {
    console.warn('Could not persist player cooldown in DB:', error.message);
  }
  return seconds;
}

function clearPlayerCooldown(playerId) {
  playerCooldowns.delete(Number(playerId));
  playerRepository.clearOut(playerId).catch(() => {});
}

function buildLeaderboard(teams, territories) {
  return teams.map((team) => {
    const territoryCount = territories.filter((territory) => territory.OwnerTeamId === team.TeamId).length;
    const castle = territories.find((territory) => territory.IsCastle && territory.InitialOwnerTeamId === team.TeamId);
    return {
      ...team,
      territoryCount,
      castleHp: castle?.CastleHp ?? 0,
      status: team.IsEliminated ? 'ELIMINATED' : 'ACTIVE'
    };
  }).sort((a, b) => b.territoryCount - a.territoryCount || b.Score - a.Score);
}

async function getGameState(roomCode) {
  const { room, teams, players } = await roomService.getRoomState(roomCode);
  const territories = await territoryRepository.findAll();
  
  const playersWithStatus = players.map((p) => ({
    ...p,
    isOut: isPlayerOut(p.PlayerId),
    cooldownSeconds: getPlayerCooldownSeconds(p.PlayerId)
  }));

  return {
    roomId: room.RoomId,
    roomCode: room.RoomCode,
    status: room.Status,
    hostAccountId: room.HostAccountId,
    remainingTime: getRemainingTime(room),
    teams,
    players: playersWithStatus,
    territories,
    currentBattle: battlesByRoom.get(room.RoomId) || null,
    leaderboard: buildLeaderboard(teams, territories),
    readyPlayerIds: room.readyPlayerIds
  };
}

async function getActionContext(roomCode, playerId, territoryId, transaction) {
  const room = await roomService.findRoomOrFail(roomCode);
  if (room.Status !== 'RUNNING' || getRemainingTime(room) === 0) throw new AppError('Trận đấu chưa bắt đầu hoặc đã kết thúc.');
  
  if (isPlayerOut(playerId)) {
    const remaining = getPlayerCooldownSeconds(playerId);
    throw new AppError(`Bạn đang bị OUT! Vui lòng chờ ${remaining}s để hồi phục.`);
  }

  const player = await playerRepository.findById(playerId);
  const roomPlayers = await playerRepository.findByRoom(room.RoomId);
  if (!player || !roomPlayers.some((roomPlayer) => roomPlayer.PlayerId === player.PlayerId)) throw new AppError('Người chơi không ở trong phòng này.', 403);
  if (!player.TeamId) throw new AppError('Vui lòng chọn đội trước khi tham gia.');
  
  const team = await teamRepository.findById(player.TeamId);
  if (!team || team.IsEliminated) throw new AppError('Đội của bạn đã bị loại.');
  
  const target = await territoryRepository.findById(territoryId, transaction);
  if (!target) throw new AppError('Lãnh thổ không hợp lệ.', 404);
  if (target.IsDestroyed) throw new AppError('Thành trì này đã bị phá hủy hoàn toàn.');
  
  return { room, player, team, target };
}

async function selectTerritory(roomCode, playerId, territoryId) {
  const context = await getActionContext(roomCode, playerId, territoryId);
  const adjacent = await isAdjacent(context.team.TeamId, territoryId);
  const owner = context.target.OwnerTeamId ? await teamRepository.findById(context.target.OwnerTeamId) : null;
  let message = '⚔️ Tấn công lãnh thổ';
  if (context.target.OwnerTeamId === context.team.TeamId) {
    message = context.target.IsCastle ? '🏰 Đây là thành trì của đội bạn. Hãy bảo vệ thành!' : 'Đây là lãnh thổ của đội bạn.';
  } else if (!adjacent) {
    message = context.target.IsCastle
      ? '⚠️ Cần chiếm các ô đất liền kề để mở đường tiến đánh thành đối phương!'
      : 'Bạn chỉ có thể tấn công lãnh thổ liền kề.';
  } else {
    message = context.target.IsCastle
      ? `⚔️ Đã tiếp cận thành ${owner?.TeamName || 'đối phương'}! Sẵn sàng công thành (-1 HP/câu đúng).`
      : '⚔️ Sẵn sàng tấn công chiếm lãnh thổ.';
  }
  
  return {
    territory: context.target,
    owner,
    adjacent,
    message,
    canAttack: adjacent && context.target.OwnerTeamId !== context.team.TeamId,
    isCooldown: isPlayerOut(playerId),
    cooldownSeconds: getPlayerCooldownSeconds(playerId)
  };
}

async function getQuestionForTerritory(roomCode, playerId, territoryId) {
  const context = await getActionContext(roomCode, playerId, territoryId);
  if (context.target.OwnerTeamId === context.team.TeamId) throw new AppError('Lãnh thổ này đã thuộc về đội của bạn.');
  if (!(await isAdjacent(context.team.TeamId, territoryId))) throw new AppError('Bạn chỉ có thể tấn công lãnh thổ liền kề.');

  const question = await questionRepository.getRandomQuestion();
  return {
    questionId: question.QuestionId,
    questionText: question.QuestionText,
    optionA: question.OptionA,
    optionB: question.OptionB,
    optionC: question.OptionC,
    optionD: question.OptionD,
    category: question.Category,
    territoryId: context.target.TerritoryId,
    territoryName: context.target.TerritoryName,
    currentProgress: context.target.CaptureProgress,
    requiredProgress: context.target.RequiredProgress,
    isCastle: Boolean(context.target.IsCastle),
    castleHp: context.target.CastleHp ?? 10,
    timeLimitSeconds: 15
  };
}

async function submitCaptureAnswer(roomCode, playerId, territoryId, questionId, selectedAnswer, timeMs = 5000) {
  const context = await getActionContext(roomCode, playerId, territoryId);
  const question = await questionRepository.findById(questionId);
  if (!question) throw new AppError('Câu hỏi không tồn tại.');

  const isCorrect = String(selectedAnswer || '').trim().toUpperCase() === String(question.CorrectAnswer || '').trim().toUpperCase();

  if (!isCorrect) {
    // Player is OUT for 15 seconds
    await setPlayerCooldown(playerId, 15);
    await eventRepository.create({
      roomId: context.room.RoomId,
      playerId,
      teamId: context.team.TeamId,
      eventType: 'PLAYER_OUT_COOLDOWN',
      eventData: JSON.stringify({ territoryId, questionId, cooldownSeconds: 15 })
    });

    return {
      correct: false,
      correctAnswer: question.CorrectAnswer,
      isOut: true,
      cooldownSeconds: 15,
      territoryId,
      isCastle: Boolean(context.target.IsCastle),
      castleHp: context.target.CastleHp,
      state: await getGameState(roomCode)
    };
  }

  // Answer is Correct! Handle progress or Castle damage
  const pool = await getPool();
  const transaction = new sql.Transaction(pool);
  await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);

  let isCaptured = false;
  let castleDestroyed = false;
  let nextProgress = 0;
  let currentCastleHp = 10;

  try {
    const target = await territoryRepository.findById(territoryId, transaction);

    if (target.IsCastle) {
      const nextHp = Math.max(0, target.CastleHp - 1);
      currentCastleHp = nextHp;
      castleDestroyed = nextHp === 0;
      if (castleDestroyed) {
        const formerOwner = target.OwnerTeamId || target.InitialOwnerTeamId;
        await territoryRepository.conquerCastle(target.TerritoryId, context.team.TeamId, transaction);
        if (formerOwner) {
          await teamRepository.eliminate(formerOwner, transaction);
          await territoryRepository.neutralizeTeamTerritories(formerOwner, transaction);
        }
        await teamRepository.incrementScore(context.team.TeamId, transaction);
        isCaptured = true;
      } else {
        await territoryRepository.damageCastle(target.TerritoryId, nextHp, false, transaction);
      }
      nextProgress = nextHp;
    } else {
      nextProgress = target.CapturingTeamId === context.team.TeamId ? target.CaptureProgress + 1 : 1;
      if (nextProgress >= target.RequiredProgress) {
        isCaptured = true;
        await territoryRepository.capture(target.TerritoryId, context.team.TeamId, transaction);
        await teamRepository.incrementScore(context.team.TeamId, transaction);
      } else {
        await territoryRepository.updateCapture(target.TerritoryId, context.team.TeamId, nextProgress, transaction);
      }
    }

    await transaction.commit();
  } catch (error) {
    await transaction.rollback();
    throw error;
  }

  await eventRepository.create({
    roomId: context.room.RoomId,
    playerId,
    teamId: context.team.TeamId,
    eventType: isCaptured ? 'TERRITORY_CAPTURED' : (context.target.IsCastle ? 'CASTLE_DAMAGED' : 'CAPTURE_PROGRESS'),
    eventData: JSON.stringify({ territoryId, progress: nextProgress, isCaptured, castleDestroyed, castleHp: currentCastleHp })
  });

  return {
    correct: true,
    correctAnswer: question.CorrectAnswer,
    isCaptured,
    castleDestroyed,
    isCastle: Boolean(context.target.IsCastle),
    castleHp: currentCastleHp,
    progress: nextProgress,
    requiredProgress: context.target.RequiredProgress,
    territoryId,
    state: await getGameState(roomCode)
  };
}

// 1v1 Battle Contest Matchmaking & Execution
async function initiate1v1Contest(roomCode, player1Id, player2Id, territoryId) {
  const room = await roomService.findRoomOrFail(roomCode);
  const [p1, p2, territory] = await Promise.all([
    playerRepository.findById(player1Id),
    playerRepository.findById(player2Id),
    territoryRepository.findById(territoryId)
  ]);

  if (!p1 || !p2 || !territory) throw new AppError('Thông tin trận đối kháng không hợp lệ.');
  const [t1, t2] = await Promise.all([
    teamRepository.findById(p1.TeamId),
    teamRepository.findById(p2.TeamId)
  ]);

  const question = await questionRepository.getRandomQuestion();
  const battleId = `battle_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;

  const battle = {
    battleId,
    roomId: room.RoomId,
    roomCode: room.RoomCode,
    territoryId,
    territoryName: territory.TerritoryName,
    player1: {
      playerId: p1.PlayerId,
      playerName: p1.PlayerName,
      teamId: p1.TeamId,
      teamName: t1?.TeamName,
      teamColor: t1?.Color,
      answered: false,
      isCorrect: null,
      answer: null,
      timeMs: 0
    },
    player2: {
      playerId: p2.PlayerId,
      playerName: p2.PlayerName,
      teamId: p2.TeamId,
      teamName: t2?.TeamName,
      teamColor: t2?.Color,
      answered: false,
      isCorrect: null,
      answer: null,
      timeMs: 0
    },
    question: {
      questionId: question.QuestionId,
      questionText: question.QuestionText,
      optionA: question.OptionA,
      optionB: question.OptionB,
      optionC: question.OptionC,
      optionD: question.OptionD,
      category: question.Category,
      correctAnswer: question.CorrectAnswer
    },
    startTime: Date.now(),
    durationSeconds: 15,
    status: 'ACTIVE'
  };

  activeBattles.set(battleId, battle);
  battlesByRoom.set(room.RoomId, battle);

  return battle;
}

async function submit1v1Answer(battleId, playerId, selectedAnswer, timeMs) {
  const battle = activeBattles.get(battleId);
  if (!battle) throw new AppError('Trận đối đầu không tồn tại hoặc đã kết thúc.');

  const isPlayer1 = battle.player1.playerId === Number(playerId);
  const isPlayer2 = battle.player2.playerId === Number(playerId);
  if (!isPlayer1 && !isPlayer2) throw new AppError('Người chơi không thuộc trận đấu này.');

  const targetPlayer = isPlayer1 ? battle.player1 : battle.player2;
  const isCorrect = String(selectedAnswer || '').trim().toUpperCase() === String(battle.question.correctAnswer || '').trim().toUpperCase();

  targetPlayer.answered = true;
  targetPlayer.answer = selectedAnswer;
  targetPlayer.isCorrect = isCorrect;
  targetPlayer.timeMs = Math.max(100, Number(timeMs) || 5000);

  // Check if both players answered
  if (battle.player1.answered && battle.player2.answered) {
    return resolve1v1Contest(battleId);
  }

  return {
    battleStatus: 'WAITING_OPPONENT',
    battle: getSanitizedBattle(battle)
  };
}

async function resolve1v1Contest(battleId) {
  const battle = activeBattles.get(battleId);
  if (!battle) return null;

  battle.status = 'FINISHED';

  const p1 = battle.player1;
  const p2 = battle.player2;

  let winner = null;
  let loser = null;
  let isDraw = false;

  if (p1.isCorrect && !p2.isCorrect) {
    winner = p1;
    loser = p2;
  } else if (!p1.isCorrect && p2.isCorrect) {
    winner = p2;
    loser = p1;
  } else if (p1.isCorrect && p2.isCorrect) {
    if (p1.timeMs < p2.timeMs) {
      winner = p1;
      loser = p2;
    } else if (p2.timeMs < p1.timeMs) {
      winner = p2;
      loser = p1;
    } else {
      isDraw = true;
    }
  } else {
    // Both wrong
    isDraw = true;
  }

  // Apply penalties & rewards
  if (loser) {
    await setPlayerCooldown(loser.playerId, 15);
  }
  if (isDraw && !winner) {
    await setPlayerCooldown(p1.playerId, 15);
    await setPlayerCooldown(p2.playerId, 15);
  }

  // Winner advances territory progress or deals castle damage
  if (winner) {
    const pool = await getPool();
    const transaction = new sql.Transaction(pool);
    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
    try {
      const target = await territoryRepository.findById(battle.territoryId, transaction);
      if (target.IsCastle) {
        const nextHp = Math.max(0, target.CastleHp - 1);
        const destroyed = nextHp === 0;
        if (destroyed) {
          const formerOwner = target.OwnerTeamId || target.InitialOwnerTeamId;
          await territoryRepository.conquerCastle(target.TerritoryId, winner.teamId, transaction);
          if (formerOwner) {
            await teamRepository.eliminate(formerOwner, transaction);
            await territoryRepository.neutralizeTeamTerritories(formerOwner, transaction);
          }
          await teamRepository.incrementScore(winner.teamId, transaction);
        } else {
          await territoryRepository.damageCastle(target.TerritoryId, nextHp, false, transaction);
        }
      } else {
        const nextProgress = target.CapturingTeamId === winner.teamId ? target.CaptureProgress + 1 : 1;
        if (nextProgress >= target.RequiredProgress) {
          await territoryRepository.capture(target.TerritoryId, winner.teamId, transaction);
          await teamRepository.incrementScore(winner.teamId, transaction);
        } else {
          await territoryRepository.updateCapture(target.TerritoryId, winner.teamId, nextProgress, transaction);
        }
      }
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
    }
  }

  activeBattles.delete(battleId);
  battlesByRoom.delete(battle.roomId);

  const gameState = await getGameState(battle.roomCode);

  return {
    battleId,
    winner,
    loser,
    isDraw,
    p1Time: (p1.timeMs / 1000).toFixed(1) + 's',
    p2Time: (p2.timeMs / 1000).toFixed(1) + 's',
    correctAnswer: battle.question.correctAnswer,
    state: gameState
  };
}

function getSanitizedBattle(battle) {
  return {
    battleId: battle.battleId,
    territoryId: battle.territoryId,
    territoryName: battle.territoryName,
    player1: {
      playerId: battle.player1.playerId,
      playerName: battle.player1.playerName,
      teamId: battle.player1.teamId,
      teamName: battle.player1.teamName,
      teamColor: battle.player1.teamColor,
      answered: battle.player1.answered
    },
    player2: {
      playerId: battle.player2.playerId,
      playerName: battle.player2.playerName,
      teamId: battle.player2.teamId,
      teamName: battle.player2.teamName,
      teamColor: battle.player2.teamColor,
      answered: battle.player2.answered
    },
    question: {
      questionId: battle.question.questionId,
      questionText: battle.question.questionText,
      optionA: battle.question.optionA,
      optionB: battle.question.optionB,
      optionC: battle.question.optionC,
      optionD: battle.question.optionD,
      category: battle.question.category
    },
    durationSeconds: battle.durationSeconds,
    status: battle.status
  };
}

async function startAttack(roomCode, playerId, territoryId) {
  const context = await getActionContext(roomCode, playerId, territoryId);
  if (context.target.OwnerTeamId === context.team.TeamId) throw new AppError('Lãnh thổ này đã thuộc về đội của bạn.');
  if (!(await isAdjacent(context.team.TeamId, territoryId))) throw new AppError('Bạn chỉ có thể tấn công lãnh thổ liền kề.');
  
  return getQuestionForTerritory(roomCode, playerId, territoryId);
}

async function incrementCapture(roomCode, playerId, territoryId) {
  const pool = await getPool();
  const transaction = new sql.Transaction(pool);
  await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
  let event;
  try {
    const { room, team, target } = await getActionContext(roomCode, playerId, territoryId, transaction);
    if (target.OwnerTeamId) throw new AppError('Chỉ có đất trung lập mới dùng tính năng test capture.');
    if (!(await isAdjacent(team.TeamId, territoryId))) throw new AppError('Bạn chỉ có thể tấn công lãnh thổ liền kề.');
    const progress = target.CapturingTeamId === team.TeamId ? target.CaptureProgress + 1 : 1;
    if (progress >= target.RequiredProgress) {
      await territoryRepository.capture(target.TerritoryId, team.TeamId, transaction);
      await teamRepository.incrementScore(team.TeamId, transaction);
      event = { roomId: room.RoomId, playerId, teamId: team.TeamId, eventType: 'TERRITORY_CAPTURED', eventData: JSON.stringify({ territoryId }) };
    } else {
      await territoryRepository.updateCapture(target.TerritoryId, team.TeamId, progress, transaction);
      event = { roomId: room.RoomId, playerId, teamId: team.TeamId, eventType: 'CAPTURE_PROGRESS', eventData: JSON.stringify({ territoryId, progress }) };
    }
    await transaction.commit();
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
  await eventRepository.create(event);
  return getGameState(roomCode);
}

async function damageCastle(roomCode, territoryId, amount, conquerTeamId = null) {
  const room = await roomService.findRoomOrFail(roomCode);
  if (room.Status !== 'RUNNING' || getRemainingTime(room) === 0) throw new AppError('Trận đấu chưa nhận thao tác.');
  const pool = await getPool();
  const transaction = new sql.Transaction(pool);
  await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
  let destroyed = false;
  let teamId;
  try {
    const castle = await territoryRepository.findById(territoryId, transaction);
    if (!castle?.IsCastle) throw new AppError('Vui lòng chọn thành trì để gây sát thương.');
    if (castle.IsDestroyed) throw new AppError('Thành trì này đã bị phá hủy.');
    teamId = castle.InitialOwnerTeamId;
    const nextHp = Math.max(0, castle.CastleHp - amount);
    destroyed = nextHp === 0;
    if (destroyed) {
      const conquerId = conquerTeamId || 1;
      await territoryRepository.conquerCastle(castle.TerritoryId, conquerId, transaction);
      await teamRepository.incrementScore(conquerId, transaction);
      await teamRepository.eliminate(teamId, transaction);
      await territoryRepository.neutralizeTeamTerritories(teamId, transaction);
    } else {
      await territoryRepository.damageCastle(castle.TerritoryId, nextHp, false, transaction);
    }
    await transaction.commit();
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
  await eventRepository.create({ roomId: room.RoomId, teamId, eventType: destroyed ? 'CASTLE_DESTROYED' : 'CASTLE_DAMAGED', eventData: JSON.stringify({ territoryId, amount }) });
  return { destroyed, teamId, state: await getGameState(roomCode) };
}

async function resetTerritory(roomCode, territoryId) {
  const room = await roomService.findRoomOrFail(roomCode);
  const pool = await getPool();
  const transaction = new sql.Transaction(pool);
  await transaction.begin();
  try { await territoryRepository.resetTerritory(territoryId, transaction); await transaction.commit(); } catch (error) { await transaction.rollback(); throw error; }
  await eventRepository.create({ roomId: room.RoomId, eventType: 'TERRITORY_RESET', eventData: JSON.stringify({ territoryId }) });
  return getGameState(roomCode);
}

async function resetGame(roomCode) {
  const room = await roomService.findRoomOrFail(roomCode);
  const pool = await getPool();
  const transaction = new sql.Transaction(pool);
  await transaction.begin();
  try { await territoryRepository.resetAll(transaction); await teamRepository.resetAll(transaction); await transaction.commit(); } catch (error) { await transaction.rollback(); throw error; }
  battlesByRoom.delete(room.RoomId);
  playerCooldowns.clear();
  await roomService.restartRoom(roomCode);
  await eventRepository.create({ roomId: room.RoomId, eventType: 'GAME_RESET' });
  return getGameState(roomCode);
}

async function eliminateTeam(roomCode, teamId) {
  const territories = await territoryRepository.findAll();
  const castle = territories.find((territory) => territory.IsCastle && territory.InitialOwnerTeamId === Number(teamId));
  if (!castle) throw new AppError('Thành trì không hợp lệ.');
  return damageCastle(roomCode, castle.TerritoryId, 10);
}

function clearBattle(roomId) { battlesByRoom.delete(roomId); }

module.exports = {
  getGameState,
  getRemainingTime,
  isAdjacent,
  isPlayerOut,
  getPlayerCooldownSeconds,
  setPlayerCooldown,
  clearPlayerCooldown,
  selectTerritory,
  startAttack,
  getQuestionForTerritory,
  submitCaptureAnswer,
  initiate1v1Contest,
  submit1v1Answer,
  resolve1v1Contest,
  getSanitizedBattle,
  incrementCapture,
  damageCastle,
  resetTerritory,
  resetGame,
  eliminateTeam,
  clearBattle
};
