require('dotenv').config();
const { getPool } = require('../config/database');

async function migratePentagonMap() {
  const pool = await getPool();

  console.log('Migrating database to Pentagonal Map (21 Territories)...');

  // Check if UQ_Territories_Position constraint exists and drop it if needed
  try {
    await pool.request().query(`
      IF EXISTS (SELECT * FROM sys.indexes WHERE name = 'UQ_Territories_Position' AND object_id = OBJECT_ID('dbo.Territories'))
      BEGIN
        ALTER TABLE dbo.Territories DROP CONSTRAINT UQ_Territories_Position;
      END
    `);
  } catch (err) {
    console.warn('Note about UQ constraint:', err.message);
  }

  // Delete existing battles & territories
  await pool.request().query(`
    DELETE FROM dbo.BattleAnswers;
    DELETE FROM dbo.Battles;
    DELETE FROM dbo.Territories;
    DBCC CHECKIDENT ('dbo.Territories', RESEED, 0);

    DECLARE @red INT = (SELECT TeamId FROM dbo.Teams WHERE Color=N'red');
    DECLARE @blue INT = (SELECT TeamId FROM dbo.Teams WHERE Color=N'blue');
    DECLARE @green INT = (SELECT TeamId FROM dbo.Teams WHERE Color=N'green');
    DECLARE @yellow INT = (SELECT TeamId FROM dbo.Teams WHERE Color=N'yellow');
    DECLARE @purple INT = (SELECT TeamId FROM dbo.Teams WHERE Color=N'purple');

    -- Center (1)
    INSERT INTO dbo.Territories (TerritoryName, RowIndex, ColumnIndex, OwnerTeamId, InitialOwnerTeamId, IsCastle, CastleHp, RequiredProgress)
    VALUES (N'Thánh Địa Triết Học (Đỉnh Logos)', 0, 0, NULL, NULL, 0, 10, 7);

    -- Red (2, 3, 4)
    INSERT INTO dbo.Territories (TerritoryName, RowIndex, ColumnIndex, OwnerTeamId, InitialOwnerTeamId, IsCastle, CastleHp, RequiredProgress)
    VALUES (N'Thành Trì Đỏ', 1, 0, @red, @red, 1, 10, 7),
           (N'Tiền Đồn Duy Vật', 1, 1, @red, @red, 0, 10, 7),
           (N'Cổng Biện Chứng Đỏ', 1, 2, NULL, NULL, 0, 10, 7);

    -- Blue (5, 6, 7)
    INSERT INTO dbo.Territories (TerritoryName, RowIndex, ColumnIndex, OwnerTeamId, InitialOwnerTeamId, IsCastle, CastleHp, RequiredProgress)
    VALUES (N'Thành Trì Xanh', 2, 0, @blue, @blue, 1, 10, 7),
           (N'Tiền Đồn Khách Quan', 2, 1, @blue, @blue, 0, 10, 7),
           (N'Cổng Nhận Thức Xanh', 2, 2, NULL, NULL, 0, 10, 7);

    -- Yellow (8, 9, 10)
    INSERT INTO dbo.Territories (TerritoryName, RowIndex, ColumnIndex, OwnerTeamId, InitialOwnerTeamId, IsCastle, CastleHp, RequiredProgress)
    VALUES (N'Thành Trì Vàng', 3, 0, @yellow, @yellow, 1, 10, 7),
           (N'Tiền Đồn Lực Lượng SX', 3, 1, @yellow, @yellow, 0, 10, 7),
           (N'Cổng Thực Tiễn Vàng', 3, 2, NULL, NULL, 0, 10, 7);

    -- Green (11, 12, 13)
    INSERT INTO dbo.Territories (TerritoryName, RowIndex, ColumnIndex, OwnerTeamId, InitialOwnerTeamId, IsCastle, CastleHp, RequiredProgress)
    VALUES (N'Thành Trì Xanh Lá', 4, 0, @green, @green, 1, 10, 7),
           (N'Tiền Đồn Lịch Sử', 4, 1, @green, @green, 0, 10, 7),
           (N'Cổng Lý Tính Xanh Lá', 4, 2, NULL, NULL, 0, 10, 7);

    -- Purple (14, 15, 16)
    INSERT INTO dbo.Territories (TerritoryName, RowIndex, ColumnIndex, OwnerTeamId, InitialOwnerTeamId, IsCastle, CastleHp, RequiredProgress)
    VALUES (N'Thành Trì Tím', 5, 0, @purple, @purple, 1, 10, 7),
           (N'Tiền Đồn Ý Thức', 5, 1, @purple, @purple, 0, 10, 7),
           (N'Cổng Tồn Tại Tím', 5, 2, NULL, NULL, 0, 10, 7);

    -- Border Zones (17, 18, 19, 20, 21)
    INSERT INTO dbo.Territories (TerritoryName, RowIndex, ColumnIndex, OwnerTeamId, InitialOwnerTeamId, IsCastle, CastleHp, RequiredProgress)
    VALUES (N'Đài Giao Thoa Đỏ - Xanh', 6, 0, NULL, NULL, 0, 10, 7),
           (N'Đồi Mâu Thuẫn Xanh - Vàng', 6, 1, NULL, NULL, 0, 10, 7),
           (N'Vực Biến Dịch Vàng - Xanh Lá', 6, 2, NULL, NULL, 0, 10, 7),
           (N'Cầu Phủ Định Xanh Lá - Tím', 6, 3, NULL, NULL, 0, 10, 7),
           (N'Vườn Siêu Việt Tím - Đỏ', 6, 4, NULL, NULL, 0, 10, 7);

    -- Reset all teams
    UPDATE dbo.Teams SET IsEliminated = 0, Score = 0;
  `);

  const res = await pool.request().query('SELECT TerritoryId, TerritoryName, OwnerTeamId, InitialOwnerTeamId, IsCastle FROM dbo.Territories ORDER BY TerritoryId');
  console.log('Successfully seeded 21 territories:');
  console.table(res.recordset);
}

if (require.main === module) {
  migratePentagonMap()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Migration failed:', err);
      process.exit(1);
    });
}

module.exports = { migratePentagonMap };

