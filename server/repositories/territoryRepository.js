const { getPool } = require('../config/database');

function enrichTerritory(t) {
  return t;
}

async function findAll() {
  const pool = await getPool();
  const result = await pool.request().query(`
    SELECT TerritoryId, TerritoryName, RowIndex, ColumnIndex, OwnerTeamId, InitialOwnerTeamId, CapturingTeamId,
      CaptureProgress, RequiredProgress, IsCastle, CastleHp, IsDestroyed
    FROM Territories ORDER BY TerritoryId`);
  return result.recordset.map(enrichTerritory);
}

async function findById(territoryId, transaction) {
  const request = transaction ? transaction.request() : (await getPool()).request();
  const result = await request.input('territoryId', territoryId).query(`
    SELECT TerritoryId, TerritoryName, RowIndex, ColumnIndex, OwnerTeamId, InitialOwnerTeamId, CapturingTeamId,
      CaptureProgress, RequiredProgress, IsCastle, CastleHp, IsDestroyed
    FROM Territories WITH (UPDLOCK) WHERE TerritoryId = @territoryId`);
  return enrichTerritory(result.recordset[0]);
}

async function updateCapture(territoryId, capturingTeamId, progress, transaction) {
  await transaction.request().input('territoryId', territoryId).input('capturingTeamId', capturingTeamId).input('progress', progress)
    .query(`UPDATE Territories SET CapturingTeamId = @capturingTeamId, CaptureProgress = @progress WHERE TerritoryId = @territoryId`);
}

async function beginCapture(territoryId, capturingTeamId, transaction) {
  await transaction.request().input('territoryId', territoryId).input('capturingTeamId', capturingTeamId)
    .query(`UPDATE Territories SET CapturingTeamId = @capturingTeamId, CaptureProgress = 0 WHERE TerritoryId = @territoryId`);
}

async function capture(territoryId, teamId, transaction) {
  await transaction.request().input('territoryId', territoryId).input('teamId', teamId)
    .query(`UPDATE Territories SET OwnerTeamId = @teamId, CapturingTeamId = NULL, CaptureProgress = 0 WHERE TerritoryId = @territoryId`);
}

async function damageCastle(territoryId, castleHp, isDestroyed, transaction) {
  await transaction.request().input('territoryId', territoryId).input('castleHp', castleHp).input('isDestroyed', isDestroyed)
    .query('UPDATE Territories SET CastleHp = @castleHp, IsDestroyed = @isDestroyed WHERE TerritoryId = @territoryId');
}

async function neutralizeTeamTerritories(teamId, transaction) {
  await transaction.request().input('teamId', teamId).query(`
    UPDATE Territories SET OwnerTeamId = NULL, CapturingTeamId = NULL, CaptureProgress = 0 WHERE OwnerTeamId = @teamId`);
}

async function resetTerritory(territoryId, transaction) {
  await transaction.request().input('territoryId', territoryId).query(`
    UPDATE Territories SET OwnerTeamId = InitialOwnerTeamId, CapturingTeamId = NULL,
      CaptureProgress = 0, CastleHp = 10, IsDestroyed = 0 WHERE TerritoryId = @territoryId`);
}

async function resetAll(transaction) {
  await transaction.request().query(`
    UPDATE Territories SET OwnerTeamId = InitialOwnerTeamId, CapturingTeamId = NULL,
      CaptureProgress = 0, CastleHp = 10, IsDestroyed = 0`);
}

async function setRequiredProgress(requiredProgress) {
  const pool = await getPool();
  await pool.request().input('requiredProgress', requiredProgress)
    .query('UPDATE Territories SET RequiredProgress = @requiredProgress WHERE IsCastle = 0');
}

module.exports = { findAll, findById, beginCapture, updateCapture, capture, damageCastle, neutralizeTeamTerritories, resetTerritory, resetAll, setRequiredProgress };
