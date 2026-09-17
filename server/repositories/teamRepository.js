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
  const request = transaction ? transaction.request() : (await getPool()).request();
  await request.input('teamId', teamId)
    .query('UPDATE Teams SET Score = Score + 1 WHERE TeamId = @teamId');
}

async function resetAll(transaction) {
  const request = transaction ? transaction.request() : (await getPool()).request();
  await request.query(`
    UPDATE Teams SET Score = 0, IsEliminated = 0;
    UPDATE Teams SET TeamName = N'Đội Đỏ' WHERE TeamId = 1;
    UPDATE Teams SET TeamName = N'Đội Xanh' WHERE TeamId = 2;
    UPDATE Teams SET TeamName = N'Đội Xanh Lá' WHERE TeamId = 3;
    UPDATE Teams SET TeamName = N'Đội Vàng' WHERE TeamId = 4;
    UPDATE Teams SET TeamName = N'Đội Tím' WHERE TeamId = 5;
  `);
}

async function updateName(teamId, teamName) {
  const pool = await getPool();
  await pool.request()
    .input('teamId', teamId)
    .input('teamName', teamName)
    .query('UPDATE Teams SET TeamName = @teamName WHERE TeamId = @teamId');
}

module.exports = { findAll, findById, eliminate, incrementScore, resetAll, updateName };
