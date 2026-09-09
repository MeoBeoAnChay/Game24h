const { getPool, sql } = require('../config/database');

async function create({ roomId, playerId = null, teamId = null, eventType, eventData = null }) {
  const pool = await getPool();
  await pool.request()
    .input('roomId', roomId).input('playerId', playerId).input('teamId', teamId)
    .input('eventType', sql.NVarChar(50), eventType).input('eventData', sql.NVarChar(sql.MAX), eventData)
    .query(`INSERT INTO GameEvents (RoomId, PlayerId, TeamId, EventType, EventData)
      VALUES (@roomId, @playerId, @teamId, @eventType, @eventData)`);
}

module.exports = { create };
