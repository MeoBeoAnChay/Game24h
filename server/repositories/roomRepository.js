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

async function findHistoryByHost(hostAccountId) {
  const pool = await getPool();
  const result = await pool.request()
    .input('hostAccountId', hostAccountId)
    .query(`
      SELECT RoomId, RoomCode, RoomName, HostAccountId, Status, MaxPlayers, DurationSeconds, RequiredCorrectAnswers, QuestionListJson, CreatedAt
      FROM GameRooms
      WHERE HostAccountId = @hostAccountId
      ORDER BY RoomId DESC
    `);
  return result.recordset;
}

async function deleteRoom(roomId, hostAccountId) {
  const pool = await getPool();
  const transaction = new sql.Transaction(pool);
  await transaction.begin();
  try {
    const req = transaction.request();
    req.input('roomId', sql.Int, roomId);
    req.input('hostAccountId', sql.Int, hostAccountId);
    await req.query(`
      DELETE FROM GameEvents WHERE RoomId = @roomId;
      DELETE FROM RoomPlayers WHERE RoomId = @roomId;
      DELETE FROM RoomQuestions WHERE RoomId = @roomId;
      DELETE FROM Battles WHERE RoomId = @roomId;
      DELETE FROM GameRooms WHERE RoomId = @roomId AND HostAccountId = @hostAccountId;
    `);
    await transaction.commit();
    return true;
  } catch (err) {
    await transaction.rollback();
    throw err;
  }
}

async function updateRoom(roomId, hostAccountId, { roomName, durationSeconds, maxPlayers, requiredCorrectAnswers, questions }) {
  const pool = await getPool();
  const transaction = new sql.Transaction(pool);
  await transaction.begin();
  try {
    const req = transaction.request();
    req.input('roomId', sql.Int, roomId);
    req.input('hostAccountId', sql.Int, hostAccountId);
    req.input('roomName', sql.NVarChar(100), roomName);
    req.input('durationSeconds', sql.Int, durationSeconds);
    req.input('maxPlayers', sql.Int, maxPlayers || null);
    req.input('requiredCorrectAnswers', sql.Int, requiredCorrectAnswers);
    req.input('questions', sql.NVarChar(sql.MAX), JSON.stringify(questions || []));
    await req.query(`
      UPDATE GameRooms 
      SET RoomName = @roomName, 
          DurationSeconds = @durationSeconds, 
          MaxPlayers = @maxPlayers, 
          RequiredCorrectAnswers = @requiredCorrectAnswers, 
          QuestionListJson = @questions
      WHERE RoomId = @roomId AND HostAccountId = @hostAccountId;
      DELETE FROM RoomQuestions WHERE RoomId = @roomId;
    `);
    if (questions && questions.length) {
      for (const q of questions) {
        const qReq = transaction.request();
        qReq.input('rId', sql.Int, roomId);
        qReq.input('qText', sql.NVarChar(sql.MAX), q);
        await qReq.query('INSERT INTO RoomQuestions (RoomId, QuestionText) VALUES (@rId, @qText)');
      }
    }
    await transaction.commit();
    return true;
  } catch (err) {
    await transaction.rollback();
    throw err;
  }
}

module.exports = { create, findByCode, countPlayers, setRunning, setFinished, restart, findHistoryByHost, deleteRoom, updateRoom };
