const sql = require('mssql');

const config = {
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  server: process.env.DB_SERVER || 'localhost',
  database: process.env.DB_DATABASE || process.env.DB_NAME || 'PhilosophyWar',
  port: Number(process.env.DB_PORT || 1433),
  options: {
    encrypt: process.env.DB_ENCRYPT === 'true',
    trustServerCertificate: process.env.DB_TRUST_SERVER_CERTIFICATE !== 'false'
  },
  pool: {
    max: 10,
    min: 0,
    idleTimeoutMillis: 30000
  }
};

let poolPromise;

function getPool() {
  if (!poolPromise) {
    poolPromise = new sql.ConnectionPool(config).connect().catch((error) => {
      poolPromise = undefined;
      throw error;
    });
  }

  return poolPromise;
}

async function checkDatabaseConnection() {
  const pool = await getPool();
  await pool.request().query('SELECT 1 AS connected');
}

async function ensureRoomPlayersTable() {
  const pool = await getPool();
  await pool.request().query(`
    IF OBJECT_ID(N'dbo.RoomPlayers', N'U') IS NULL
    BEGIN
      CREATE TABLE dbo.RoomPlayers (
        RoomId INT NOT NULL,
        PlayerId INT NOT NULL,
        JoinedAt DATETIME2 NOT NULL CONSTRAINT DF_RoomPlayers_JoinedAt DEFAULT GETDATE(),
        CONSTRAINT PK_RoomPlayers PRIMARY KEY (RoomId, PlayerId),
        CONSTRAINT FK_RoomPlayers_Rooms FOREIGN KEY (RoomId) REFERENCES dbo.GameRooms(RoomId),
        CONSTRAINT FK_RoomPlayers_Players FOREIGN KEY (PlayerId) REFERENCES dbo.Players(PlayerId)
      );
      CREATE INDEX IX_RoomPlayers_RoomId ON dbo.RoomPlayers(RoomId);
      CREATE INDEX IX_RoomPlayers_PlayerId ON dbo.RoomPlayers(PlayerId);
    END`);
}

module.exports = { sql, getPool, checkDatabaseConnection, ensureRoomPlayersTable };
