const roomRepository = require('../repositories/roomRepository');
const playerRepository = require('../repositories/playerRepository');
const teamRepository = require('../repositories/teamRepository');
const eventRepository = require('../repositories/gameEventRepository');
const roomQuestionRepository = require('../repositories/roomQuestionRepository');
const territoryRepository = require('../repositories/territoryRepository');
const { AppError } = require('../models/appError');

const readyPlayersByRoom = new Map();

function cleanName(playerName) {
  const value = String(playerName || '').trim();
  if (value.length < 2 || value.length > 100) throw new AppError('Player name must contain 2–100 characters.');
  return value;
}

function cleanCode(roomCode) {
  return String(roomCode || '').trim().toUpperCase();
}

function generateCode() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

function normalizeRoomSettings(settings = {}) {
  const roomName = String(settings.roomName || '').trim();
  if (roomName.length < 3 || roomName.length > 100) throw new AppError('Tên phòng cần từ 3 đến 100 ký tự.');
  const durationMinutes = Number(settings.durationMinutes || 10);
  if (!Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > 120) throw new AppError('Thời lượng phải từ 1 đến 120 phút.');
  const requiredCorrectAnswers = Number(settings.requiredCorrectAnswers || 7);
  if (!Number.isInteger(requiredCorrectAnswers) || requiredCorrectAnswers < 1 || requiredCorrectAnswers > 100) throw new AppError('Số câu đúng cần từ 1 đến 100.');
  const maxPlayers = settings.maxPlayers === '' || settings.maxPlayers == null ? null : Number(settings.maxPlayers);
  if (maxPlayers !== null && (!Number.isInteger(maxPlayers) || maxPlayers < 2 || maxPlayers > 500)) throw new AppError('Giới hạn thành viên phải từ 2 đến 500.');
  const questions = Array.isArray(settings.questions) ? settings.questions.map((question) => String(question).trim()).filter(Boolean) : [];
  return { roomName, durationSeconds: durationMinutes * 60, requiredCorrectAnswers, maxPlayers, questions };
}

async function findRoomOrFail(roomCode) {
  const room = await roomRepository.findByCode(cleanCode(roomCode));
  if (!room) throw new AppError('Room code is invalid.', 404);
  return room;
}

async function getRoomState(roomCode) {
  const room = await findRoomOrFail(roomCode);
  const [teams, players] = await Promise.all([teamRepository.findAll(), playerRepository.findByRoom(room.RoomId)]);
  return {
    room: { ...room, readyPlayerIds: [...(readyPlayersByRoom.get(room.RoomId) || [])] },
    teams,
    players
  };
}

async function getOrCreatePlayer(accountId, username) {
  const current = await playerRepository.findByAccountId(accountId);
  if (current) {
    await playerRepository.setOnline(current.PlayerId, true);
    return current;
  }
  return playerRepository.create(accountId, username);
}

async function createRoom(account, settings) {
  const normalizedSettings = normalizeRoomSettings(settings);
  let room;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      room = await roomRepository.create({ roomCode: generateCode(), hostAccountId: account.AccountId, ...normalizedSettings });
      break;
    } catch (error) {
      if (attempt === 4) throw error;
    }
  }
  const player = await getOrCreatePlayer(account.AccountId, account.Username);
  await playerRepository.addToRoom(room.RoomId, player.PlayerId, true);
  await roomQuestionRepository.createMany(room.RoomId, normalizedSettings.questions);
  const host = { room, player, state: await getRoomState(room.RoomCode) };
  await eventRepository.create({ roomId: room.RoomId, playerId: host.player.PlayerId, eventType: 'ROOM_CREATED' });
  return host;
}

async function joinRoom(roomCode, account) {
  const room = await findRoomOrFail(roomCode);
  if (room.Status !== 'WAITING') throw new AppError('This game has already started.');
  const currentCount = await roomRepository.countPlayers(room.RoomId);
  if (room.MaxPlayers && currentCount >= room.MaxPlayers) throw new AppError('Phòng đã đủ số thành viên được host thiết lập.');
  const player = await getOrCreatePlayer(account.AccountId, account.Username);
  const duplicate = (await playerRepository.findByRoom(room.RoomId)).find((roomPlayer) => roomPlayer.PlayerId === player.PlayerId);
  if (duplicate) return { room, player, state: await getRoomState(room.RoomCode) };
  await playerRepository.addToRoom(room.RoomId, player.PlayerId);
  await eventRepository.create({ roomId: room.RoomId, playerId: player.PlayerId, eventType: 'PLAYER_JOINED' });
  return { room, player, state: await getRoomState(room.RoomCode) };
}

async function chooseTeam(roomCode, playerId, teamId) {
  const room = await findRoomOrFail(roomCode);
  if (room.Status !== 'WAITING') throw new AppError('Teams cannot be changed after the game starts.');
  const [players, team] = await Promise.all([playerRepository.findByRoom(room.RoomId), teamRepository.findById(teamId)]);
  if (!players.some((player) => player.PlayerId === Number(playerId))) throw new AppError('Player is not in this room.', 404);
  if (!team) throw new AppError('The selected team is invalid.');
  if (team.IsEliminated) throw new AppError('This team has been eliminated.');
  await playerRepository.setTeam(playerId, teamId);
  await eventRepository.create({ roomId: room.RoomId, playerId, teamId, eventType: 'TEAM_CHOSEN' });
  return getRoomState(room.RoomCode);
}

async function startRoom(roomCode) {
  const room = await findRoomOrFail(roomCode);
  if (room.Status !== 'WAITING') throw new AppError('Phòng này đã bắt đầu rồi.');
  const players = await playerRepository.findByRoom(room.RoomId);
  if (!players.length) throw new AppError('Cần ít nhất 1 người chơi trong phòng để bắt đầu.');
  if (players.some((player) => !player.TeamId)) {
    throw new AppError('Tất cả người chơi cần chọn đội trước khi bắt đầu.');
  }
  const readyIds = readyPlayersByRoom.get(room.RoomId) || new Set();
  const unready = players.filter((player) => !readyIds.has(player.PlayerId));
  if (unready.length > 0) {
    throw new AppError(`Còn ${unready.length} người chơi chưa sẵn sàng. Tất cả mọi người phải sẵn sàng mới có thể bắt đầu trận đấu.`);
  }

  // Reset all territories, castles and teams cleanly for a new game
  await territoryRepository.resetAll();
  await teamRepository.resetAll();
  await territoryRepository.setRequiredProgress(room.RequiredCorrectAnswers || 7);
  await roomRepository.setRunning(room.RoomId);
  await eventRepository.create({ roomId: room.RoomId, eventType: 'GAME_STARTED' });
  return getRoomState(room.RoomCode);
}


async function kickPlayer(roomCode, hostAccountId, playerId) {
  const room = await findRoomOrFail(roomCode);
  if (room.Status !== 'WAITING') throw new AppError('Không thể xóa người chơi khi trận đã bắt đầu.');
  if (room.HostAccountId !== Number(hostAccountId)) throw new AppError('Chỉ host có thể xóa người chơi.', 403);
  const player = await playerRepository.findById(playerId);
  if (!player) throw new AppError('Không tìm thấy người chơi.', 404);
  const roomPlayers = await playerRepository.findByRoom(room.RoomId);
  if (!roomPlayers.some((item) => item.PlayerId === player.PlayerId)) throw new AppError('Người chơi không thuộc phòng này.', 404);
  await playerRepository.removeFromRoom(room.RoomId, player.PlayerId);
  await playerRepository.setOnline(player.PlayerId, false);
  await eventRepository.create({ roomId: room.RoomId, playerId, eventType: 'PLAYER_KICKED' });
  return getRoomState(room.RoomCode);
}

async function endRoom(roomCode) {
  const room = await findRoomOrFail(roomCode);
  if (room.Status !== 'RUNNING') throw new AppError('Only a running game can end.');
  await roomRepository.setFinished(room.RoomId);
  await eventRepository.create({ roomId: room.RoomId, eventType: 'GAME_ENDED' });
  return getRoomState(room.RoomCode);
}

async function restartRoom(roomCode) {
  const room = await findRoomOrFail(roomCode);
  await territoryRepository.resetAll();
  await teamRepository.resetAll();
  await territoryRepository.setRequiredProgress(room.RequiredCorrectAnswers || 7);
  await roomRepository.restart(room.RoomId);
  return getRoomState(room.RoomCode);
}

function setReady(roomId, playerId, ready) {
  const ids = readyPlayersByRoom.get(roomId) || new Set();
  if (ready) ids.add(Number(playerId));
  else ids.delete(Number(playerId));
  readyPlayersByRoom.set(roomId, ids);
}

module.exports = { cleanCode, findRoomOrFail, getRoomState, createRoom, joinRoom, chooseTeam, startRoom, endRoom, restartRoom, kickPlayer, setReady };
