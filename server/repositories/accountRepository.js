const { getPool, sql } = require('../config/database');

async function create(username, passwordHash, passwordSalt) {
  const pool = await getPool();
  const result = await pool.request()
    .input('username', sql.NVarChar(50), username).input('passwordHash', sql.NVarChar(256), passwordHash).input('passwordSalt', sql.NVarChar(128), passwordSalt)
    .query(`INSERT INTO Accounts (Username, PasswordHash, PasswordSalt)
      OUTPUT INSERTED.AccountId, INSERTED.Username, INSERTED.CreatedAt
      VALUES (@username, @passwordHash, @passwordSalt)`);
  return result.recordset[0];
}

async function findByUsername(username) {
  const pool = await getPool();
  const result = await pool.request().input('username', sql.NVarChar(50), username)
    .query('SELECT AccountId, Username, PasswordHash, PasswordSalt FROM Accounts WHERE Username = @username');
  return result.recordset[0];
}

async function updatePassword(accountId, passwordHash, passwordSalt) {
  const pool = await getPool();
  await pool.request()
    .input('accountId', sql.Int, accountId)
    .input('passwordHash', sql.NVarChar(256), passwordHash)
    .input('passwordSalt', sql.NVarChar(128), passwordSalt)
    .query('UPDATE Accounts SET PasswordHash = @passwordHash, PasswordSalt = @passwordSalt WHERE AccountId = @accountId');
}

async function updatePasswordByUsername(username, passwordHash, passwordSalt) {
  const pool = await getPool();
  const result = await pool.request()
    .input('username', sql.NVarChar(50), username)
    .input('passwordHash', sql.NVarChar(256), passwordHash)
    .input('passwordSalt', sql.NVarChar(128), passwordSalt)
    .query(`UPDATE Accounts SET PasswordHash = @passwordHash, PasswordSalt = @passwordSalt
      OUTPUT INSERTED.AccountId, INSERTED.Username, INSERTED.CreatedAt
      WHERE Username = @username`);
  return result.recordset[0];
}

module.exports = { create, findByUsername, updatePassword, updatePasswordByUsername };
