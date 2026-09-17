require('dotenv').config();

const { getPool } = require('../config/database');

// This intentionally replaces the incompatible 21-cell pentagon data with
// the original 5 x 6 hexagonal board. It is only run through the explicit npm
// script because it deletes existing battle and territory state.
async function restoreHexMap() {
  const pool = await getPool();
  await pool.request().batch(`
    BEGIN TRY
      BEGIN TRANSACTION;

      DELETE FROM dbo.BattleAnswers;
      DELETE FROM dbo.Battles;
      DELETE FROM dbo.Territories;
      DBCC CHECKIDENT ('dbo.Territories', RESEED, 0);

      DECLARE @red INT = (SELECT TeamId FROM dbo.Teams WHERE Color = N'red');
      DECLARE @blue INT = (SELECT TeamId FROM dbo.Teams WHERE Color = N'blue');
      DECLARE @green INT = (SELECT TeamId FROM dbo.Teams WHERE Color = N'green');
      DECLARE @yellow INT = (SELECT TeamId FROM dbo.Teams WHERE Color = N'yellow');
      DECLARE @purple INT = (SELECT TeamId FROM dbo.Teams WHERE Color = N'purple');

      INSERT INTO dbo.Territories
        (TerritoryName, RowIndex, ColumnIndex, OwnerTeamId, InitialOwnerTeamId, IsCastle)
      VALUES
        -- Row 0
        (N'Thành Trì Đỏ', 0, 0, @red, @red, 1),
        (N'Ô đất (0, 1)', 0, 1, NULL, NULL, 0),
        (N'Ô đất (0, 2)', 0, 2, NULL, NULL, 0),
        (N'Ô đất (0, 3)', 0, 3, NULL, NULL, 0),
        (N'Thành Trì Xanh', 0, 4, @blue, @blue, 1),
        (N'Ô đất (0, 5)', 0, 5, NULL, NULL, 0),

        -- Row 1
        (N'Ô đất (1, 0)', 1, 0, NULL, NULL, 0),
        (N'Ô đất (1, 1)', 1, 1, NULL, NULL, 0),
        (N'Ô đất (1, 2)', 1, 2, NULL, NULL, 0),
        (N'Ô đất (1, 3)', 1, 3, NULL, NULL, 0),
        (N'Ô đất (1, 4)', 1, 4, NULL, NULL, 0),
        (N'Ô đất (1, 5)', 1, 5, NULL, NULL, 0),

        -- Row 2
        (N'Ô đất (2, 0)', 2, 0, NULL, NULL, 0),
        (N'Ô đất (2, 1)', 2, 1, NULL, NULL, 0),
        (N'Ô đất (2, 2)', 2, 2, NULL, NULL, 0),
        (N'Ô đất (2, 3)', 2, 3, NULL, NULL, 0),
        (N'Ô đất (2, 4)', 2, 4, NULL, NULL, 0),
        (N'Thành Trì Vàng', 2, 5, @yellow, @yellow, 1),

        -- Row 3
        (N'Thành Trì Tím', 3, 0, @purple, @purple, 1),
        (N'Ô đất (3, 1)', 3, 1, NULL, NULL, 0),
        (N'Ô đất (3, 2)', 3, 2, NULL, NULL, 0),
        (N'Ô đất (3, 3)', 3, 3, NULL, NULL, 0),
        (N'Ô đất (3, 4)', 3, 4, NULL, NULL, 0),
        (N'Ô đất (3, 5)', 3, 5, NULL, NULL, 0),

        -- Row 4
        (N'Ô đất (4, 0)', 4, 0, NULL, NULL, 0),
        (N'Ô đất (4, 1)', 4, 1, NULL, NULL, 0),
        (N'Ô đất (4, 2)', 4, 2, NULL, NULL, 0),
        (N'Thành Trì Xanh Lá', 4, 3, @green, @green, 1),
        (N'Ô đất (4, 4)', 4, 4, NULL, NULL, 0),
        (N'Ô đất (4, 5)', 4, 5, NULL, NULL, 0);

      UPDATE dbo.Teams SET Score = 0, IsEliminated = 0;
      COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
      IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
      THROW;
    END CATCH;
  `);

  console.log('Restored the 30-cell hexagonal map.');
}

if (require.main === module) {
  restoreHexMap()
    .then(() => process.exit(0))
    .catch((error) => {
      console.error('Could not restore the hexagonal map:', error.message);
      process.exit(1);
    });
}

module.exports = { restoreHexMap };
