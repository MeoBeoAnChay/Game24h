const { getPool, sql } = require('../config/database');

async function create(accountId, playerName) {
  const pool = await getPool();
  const result = await pool.request().input('accountId', accountId).input('playerName', sql.NVarChar(100), playerName).query(`
    INSERT INTO Players (AccountId, PlayerName, IsOnline)
    OUTPUT INSERTED.PlayerId, INSERTED.PlayerName, INSERTED.TeamId, INSERTED.IsOnline
    VALUES (@accountId, @playerName, 1)`);
  return result.recordset[0];
}

async function findByAccountId(accountId) {
  const pool = await getPool();
  const result = await pool.request().input('accountId', accountId).query(`
    SELECT PlayerId, PlayerName, TeamId, IsOnline, IsOut, OutUntil FROM Players WHERE AccountId = @accountId`);
  return result.recordset[0];
}

async function findInRoomByName(roomId, playerName) {
  const pool = await getPool();
  const result = await pool.request()
    .input('roomId', roomId).input('playerName', sql.NVarChar(100), playerName)
    .query(`SELECT p.PlayerId FROM Players p JOIN RoomPlayers rp ON rp.PlayerId = p.PlayerId
      WHERE rp.RoomId = @roomId AND p.PlayerName = @playerName`);
  return result.recordset[0];
}

async function addToRoom(roomId, playerId, isHost = false) {
  const pool = await getPool();
  await pool.request().input('roomId', roomId).input('playerId', playerId)
    .input('isHost', isHost).query('INSERT INTO RoomPlayers (RoomId, PlayerId, IsHost) VALUES (@roomId, @playerId, @isHost)');
}

async function removeFromRoom(roomId, playerId) {
  const pool = await getPool();
  await pool.request().input('roomId', roomId).input('playerId', playerId)
    .query('DELETE FROM RoomPlayers WHERE RoomId = @roomId AND PlayerId = @playerId');
}

async function findById(playerId) {
  const pool = await getPool();
  const result = await pool.request().input('playerId', playerId).query(`
    SELECT PlayerId, PlayerName, TeamId, IsOnline, IsOut, OutUntil FROM Players WHERE PlayerId = @playerId`);
  return result.recordset[0];
}

async function findByRoom(roomId) {
  const pool = await getPool();
  const result = await pool.request().input('roomId', roomId).query(`
    SELECT p.PlayerId, p.PlayerName, p.TeamId, p.IsOnline, p.IsOut, p.OutUntil
    FROM Players p JOIN RoomPlayers rp ON rp.PlayerId = p.PlayerId
    WHERE rp.RoomId = @roomId ORDER BY p.PlayerName`);
  return result.recordset;
}

async function setTeam(playerId, teamId) {
  const pool = await getPool();
  await pool.request().input('playerId', playerId).input('teamId', teamId)
    .query('UPDATE Players SET TeamId = @teamId WHERE PlayerId = @playerId');
}

async function setOnline(playerId, isOnline) {
  const pool = await getPool();
  await pool.request().input('playerId', playerId).input('isOnline', isOnline)
    .query('UPDATE Players SET IsOnline = @isOnline WHERE PlayerId = @playerId');
}

async function setOut(playerId, outUntil) {
  const pool = await getPool();
  await pool.request().input('playerId', playerId).input('outUntil', outUntil)
    .query('UPDATE Players SET IsOut = 1, OutUntil = @outUntil WHERE PlayerId = @playerId');
}

async function clearOut(playerId) {
  const pool = await getPool();
  await pool.request().input('playerId', playerId)
    .query('UPDATE Players SET IsOut = 0, OutUntil = NULL WHERE PlayerId = @playerId');
}

module.exports = { create, findByAccountId, findInRoomByName, addToRoom, removeFromRoom, findById, findByRoom, setTeam, setOnline, setOut, clearOut };


