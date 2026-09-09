const { getPool, sql } = require('../config/database');

async function createMany(roomId, questions) {
  if (!questions.length) return;
  const pool = await getPool();
  const transaction = new sql.Transaction(pool);
  await transaction.begin();
  try {
    for (const question of questions) {
      await transaction.request().input('roomId', roomId).input('questionText', sql.NVarChar(sql.MAX), question)
        .query('INSERT INTO RoomQuestions (RoomId, QuestionText) VALUES (@roomId, @questionText)');
    }
    await transaction.commit();
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
}

async function countByRoom(roomId) {
  const pool = await getPool();
  const result = await pool.request().input('roomId', roomId).query('SELECT COUNT(*) AS QuestionCount FROM RoomQuestions WHERE RoomId = @roomId');
  return result.recordset[0].QuestionCount;
}

module.exports = { createMany, countByRoom };
