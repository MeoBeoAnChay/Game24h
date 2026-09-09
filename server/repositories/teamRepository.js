const { getPool } = require('../config/database');

async function findAll() {
  const pool = await getPool();
  const result = await pool.request().query(`
    SELECT TeamId, TeamName, Color, Score, IsEliminated
    FROM Teams ORDER BY TeamId`);
  return result.recordset;
}

async function findById(teamId) {
  const pool = await getPool();
  const result = await pool.request().input('teamId', teamId)
    .query('SELECT TeamId, TeamName, Color, Score, IsEliminated FROM Teams WHERE TeamId = @teamId');
  return result.recordset[0];
}

async function eliminate(teamId, transaction) {
  const request = transaction ? transaction.request() : (await getPool()).request();
  await request.input('teamId', teamId)
    .query('UPDATE Teams SET IsEliminated = 1 WHERE TeamId = @teamId');
}

async function incrementScore(teamId, transaction) {
  await transaction.request().input('teamId', teamId)
    .query('UPDATE Teams SET Score = Score + 1 WHERE TeamId = @teamId');
}

async function resetAll(transaction) {
  await transaction.request().query('UPDATE Teams SET Score = 0, IsEliminated = 0');
}

module.exports = { findAll, findById, eliminate, incrementScore, resetAll };
