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
        (N'Thành Trì Đỏ', 0, 0, @red, @red, 1),
        (N'Đất Đỏ', 0, 1, @red, @red, 0),
        (N'Đồi Logos', 0, 2, NULL, NULL, 0),
        (N'Cổng Lý Tính', 0, 3, NULL, NULL, 0),
        (N'Thành Trì Xanh', 0, 4, @blue, @blue, 1),
        (N'Đất Xanh', 0, 5, @blue, @blue, 0),

        (N'Rừng Biện Chứng', 1, 0, NULL, NULL, 0),
        (N'Đồng Thực Tiễn', 1, 1, NULL, NULL, 0),
        (N'Vườn Ý Niệm', 1, 2, NULL, NULL, 0),
        (N'Hồ Hiện Tượng', 1, 3, NULL, NULL, 0),
        (N'Đèo Tự Do', 1, 4, NULL, NULL, 0),
        (N'Bến Nhận Thức', 1, 5, NULL, NULL, 0),

        (N'Quảng Trường', 2, 0, NULL, NULL, 0),
        (N'Vực Mâu Thuẫn', 2, 1, NULL, NULL, 0),
        (N'Thành Trì Tím', 2, 2, @purple, @purple, 1),
        (N'Đất Tím', 2, 3, @purple, @purple, 0),
        (N'Đài Công Lý', 2, 4, NULL, NULL, 0),
        (N'Bờ Hư Vô', 2, 5, NULL, NULL, 0),

        (N'Cầu Lịch Sử', 3, 0, NULL, NULL, 0),
        (N'Pháo Đài Lao Động', 3, 1, NULL, NULL, 0),
        (N'Tảo Nguyên', 3, 2, NULL, NULL, 0),
        (N'Hành Lang Lý Tính', 3, 3, NULL, NULL, 0),
        (N'Mỏ Giá Trị', 3, 4, NULL, NULL, 0),
        (N'Bến Cảm Tính', 3, 5, NULL, NULL, 0),

        (N'Thành Trì Xanh Lá', 4, 0, @green, @green, 1),
        (N'Đất Xanh Lá', 4, 1, @green, @green, 0),
        (N'Đỉnh Siêu Việt', 4, 2, NULL, NULL, 0),
        (N'Cánh Đồng Nhân Sinh', 4, 3, NULL, NULL, 0),
        (N'Thành Trì Vàng', 4, 4, @yellow, @yellow, 1),
        (N'Đất Vàng', 4, 5, @yellow, @yellow, 0);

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
