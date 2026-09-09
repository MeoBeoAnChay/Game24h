const { getPool } = require('../config/database');

async function findAll() {
  const pool = await getPool();
  const result = await pool.request().query('SELECT QuestionId, QuestionText, Difficulty, Category FROM Questions ORDER BY QuestionId');
  return result.recordset;
}

module.exports = { findAll };
