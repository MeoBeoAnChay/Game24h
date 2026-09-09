const { getPool, sql } = require('../config/database');

async function create({ roomCode, roomName, hostAccountId, maxPlayers, durationSeconds, requiredCorrectAnswers, questions }) {
  const pool = await getPool();
  const result = await pool.request().input('roomCode', sql.Char(6), roomCode).input('roomName', sql.NVarChar(100), roomName)
    .input('hostAccountId', hostAccountId).input('maxPlayers', maxPlayers).input('durationSeconds', durationSeconds)
    .input('requiredCorrectAnswers', requiredCorrectAnswers).input('questions', sql.NVarChar(sql.MAX), JSON.stringify(questions)).query(`
    INSERT INTO GameRooms (RoomCode, RoomName, HostAccountId, MaxPlayers, DurationSeconds, RequiredCorrectAnswers, QuestionListJson)
    OUTPUT INSERTED.* VALUES (@roomCode, @roomName, @hostAccountId, @maxPlayers, @durationSeconds, @requiredCorrectAnswers, @questions)`);
  return result.recordset[0];
}

async function findByCode(roomCode) {
  const pool = await getPool();
  const result = await pool.request().input('roomCode', sql.NVarChar(20), roomCode).query(`
    SELECT RoomId, RoomCode, RoomName, HostAccountId, Status, MaxTeams, MaxPlayers, DurationSeconds, RequiredCorrectAnswers, QuestionListJson, StartedAt, EndedAt
    FROM GameRooms WHERE RoomCode = @roomCode`);
  return result.recordset[0];
}

async function countPlayers(roomId) {
  const pool = await getPool();
  const result = await pool.request().input('roomId', roomId).query('SELECT COUNT(*) AS PlayerCount FROM RoomPlayers WHERE RoomId = @roomId');
  return result.recordset[0].PlayerCount;
}

async function setRunning(roomId) {
  const pool = await getPool();
  await pool.request().input('roomId', roomId).query(`
    UPDATE GameRooms SET Status = 'RUNNING', StartedAt = GETDATE() WHERE RoomId = @roomId`);
}

async function setFinished(roomId) {
  const pool = await getPool();
  await pool.request().input('roomId', roomId).query(`
    UPDATE GameRooms SET Status = 'FINISHED', EndedAt = GETDATE() WHERE RoomId = @roomId`);
}

async function restart(roomId) {
  const pool = await getPool();
  await pool.request().input('roomId', roomId).query(`
    UPDATE GameRooms SET Status = 'RUNNING', StartedAt = GETDATE(), EndedAt = NULL WHERE RoomId = @roomId`);
}

module.exports = { create, findByCode, countPlayers, setRunning, setFinished, restart };
