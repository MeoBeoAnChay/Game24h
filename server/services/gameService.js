const { getPool, sql } = require('../config/database');
const roomService = require('./roomService');
const teamRepository = require('../repositories/teamRepository');
const playerRepository = require('../repositories/playerRepository');
const territoryRepository = require('../repositories/territoryRepository');
const eventRepository = require('../repositories/gameEventRepository');
const { AppError } = require('../models/appError');

const battlesByRoom = new Map();

function isNeighbor(first, second) {
  return Math.abs(first.RowIndex - second.RowIndex) + Math.abs(first.ColumnIndex - second.ColumnIndex) === 1;
}

async function isAdjacent(teamId, territoryId) {
  const territories = await territoryRepository.findAll();
  const target = territories.find((territory) => territory.TerritoryId === Number(territoryId));
  return Boolean(target && territories.some((territory) => territory.OwnerTeamId === Number(teamId) && isNeighbor(territory, target)));
}

function getRemainingTime(room) {
  if (room.Status !== 'RUNNING' || !room.StartedAt) return room.DurationSeconds;
  const elapsed = Math.floor((Date.now() - new Date(room.StartedAt).getTime()) / 1000);
  return Math.max(0, room.DurationSeconds - elapsed);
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
  return {
    roomId: room.RoomId,
    roomCode: room.RoomCode,
    status: room.Status,
    remainingTime: getRemainingTime(room),
    teams,
    players,
    territories,
    currentBattle: battlesByRoom.get(room.RoomId) || null,
    leaderboard: buildLeaderboard(teams, territories),
    readyPlayerIds: room.readyPlayerIds
  };
}

async function getActionContext(roomCode, playerId, territoryId, transaction) {
  const room = await roomService.findRoomOrFail(roomCode);
  if (room.Status !== 'RUNNING' || getRemainingTime(room) === 0) throw new AppError('The game is not accepting actions.');
  const player = await playerRepository.findById(playerId);
  const roomPlayers = await playerRepository.findByRoom(room.RoomId);
  if (!player || !roomPlayers.some((roomPlayer) => roomPlayer.PlayerId === player.PlayerId)) throw new AppError('Player is not in this room.', 403);
  if (!player.TeamId) throw new AppError('Choose a team before taking an action.');
  if (player.IsOut) throw new AppError('This player is currently OUT.');
  const team = await teamRepository.findById(player.TeamId);
  if (!team || team.IsEliminated) throw new AppError('Eliminated teams cannot take actions.');
  const target = await territoryRepository.findById(territoryId, transaction);
  if (!target) throw new AppError('Territory is invalid.', 404);
  if (target.IsDestroyed) throw new AppError('This castle has already been destroyed.');
  return { room, player, team, target };
}

async function selectTerritory(roomCode, playerId, territoryId) {
  const context = await getActionContext(roomCode, playerId, territoryId);
  const adjacent = await isAdjacent(context.team.TeamId, territoryId);
  const owner = context.target.OwnerTeamId ? await teamRepository.findById(context.target.OwnerTeamId) : null;
  let message = '⚔️ Tấn công lãnh thổ';
  if (context.target.OwnerTeamId === context.team.TeamId) message = 'Đây là lãnh thổ của đội bạn.';
  if (!adjacent && context.target.OwnerTeamId !== context.team.TeamId) message = 'Bạn chỉ có thể tấn công lãnh thổ liền kề.';
  if (context.target.IsCastle) message = context.target.IsDestroyed ? 'Lâu đài đã bị phá hủy.' : `🏰 ${owner?.TeamName || 'Lâu đài'}`;
  return { territory: context.target, owner, adjacent, message, canAttack: adjacent && context.target.OwnerTeamId !== context.team.TeamId };
}

async function startAttack(roomCode, playerId, territoryId) {
  const context = await getActionContext(roomCode, playerId, territoryId);
  if (context.target.OwnerTeamId === context.team.TeamId) throw new AppError('This is already your team territory.');
  if (!(await isAdjacent(context.team.TeamId, territoryId))) throw new AppError('Bạn chỉ có thể tấn công lãnh thổ liền kề.');
  if (context.target.IsCastle || context.target.OwnerTeamId) {
    const battle = { territoryId: context.target.TerritoryId, attackingTeamId: context.team.TeamId, defendingTeamId: context.target.OwnerTeamId, status: 'WAITING' };
    battlesByRoom.set(context.room.RoomId, battle);
    await eventRepository.create({ roomId: context.room.RoomId, playerId, teamId: context.team.TeamId, eventType: 'TERRITORY_CONTEST_STARTED', eventData: JSON.stringify(battle) });
    return { type: 'contest', battle, state: await getGameState(roomCode) };
  }
  const pool = await getPool();
  const transaction = new sql.Transaction(pool);
  await transaction.begin();
  try {
    await territoryRepository.beginCapture(context.target.TerritoryId, context.team.TeamId, transaction);
    await transaction.commit();
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
  await eventRepository.create({ roomId: context.room.RoomId, playerId, teamId: context.team.TeamId, eventType: 'TERRITORY_ATTACK_STARTED', eventData: JSON.stringify({ territoryId }) });
  return { type: 'capture', state: await getGameState(roomCode) };
}

async function incrementCapture(roomCode, playerId, territoryId) {
  const pool = await getPool();
  const transaction = new sql.Transaction(pool);
  await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
  let event;
  try {
    const { room, team, target } = await getActionContext(roomCode, playerId, territoryId, transaction);
    if (target.OwnerTeamId) throw new AppError('Only neutral territories use the temporary capture test.');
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

async function damageCastle(roomCode, territoryId, amount) {
  const room = await roomService.findRoomOrFail(roomCode);
  if (room.Status !== 'RUNNING' || getRemainingTime(room) === 0) throw new AppError('The game is not accepting actions.');
  const pool = await getPool();
  const transaction = new sql.Transaction(pool);
  await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
  let destroyed = false;
  let teamId;
  try {
    const castle = await territoryRepository.findById(territoryId, transaction);
    if (!castle?.IsCastle) throw new AppError('Select a castle to damage.');
    if (castle.IsDestroyed) throw new AppError('This castle has already been destroyed.');
    teamId = castle.InitialOwnerTeamId;
    const nextHp = Math.max(0, castle.CastleHp - amount);
    destroyed = nextHp === 0;
    await territoryRepository.damageCastle(castle.TerritoryId, nextHp, destroyed, transaction);
    if (destroyed) {
      await teamRepository.eliminate(teamId, transaction);
      await territoryRepository.neutralizeTeamTerritories(teamId, transaction);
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
  await roomService.restartRoom(roomCode);
  await eventRepository.create({ roomId: room.RoomId, eventType: 'GAME_RESET' });
  return getGameState(roomCode);
}

async function eliminateTeam(roomCode, teamId) {
  const territories = await territoryRepository.findAll();
  const castle = territories.find((territory) => territory.IsCastle && territory.InitialOwnerTeamId === Number(teamId));
  if (!castle) throw new AppError('Team castle is invalid.');
  return damageCastle(roomCode, castle.TerritoryId, 10);
}

function clearBattle(roomId) { battlesByRoom.delete(roomId); }

module.exports = { getGameState, getRemainingTime, isAdjacent, selectTerritory, startAttack, incrementCapture, damageCastle, resetTerritory, resetGame, eliminateTeam, clearBattle };
