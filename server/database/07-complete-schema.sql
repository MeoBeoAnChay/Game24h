/*
  Game24h - complete clean schema
  - No user account, player, room, question, or game data is inserted.
  - Only the five required teams and the starter map are seeded.
  - Safe to run repeatedly: existing objects are preserved.
*/
IF DB_ID(N'Game24h') IS NULL CREATE DATABASE Game24h;
GO
USE Game24h;
GO

IF OBJECT_ID(N'dbo.Accounts', N'U') IS NULL
CREATE TABLE dbo.Accounts (
  AccountId INT IDENTITY(1,1) PRIMARY KEY,
  Username NVARCHAR(50) NOT NULL UNIQUE,
  PasswordHash NVARCHAR(256) NOT NULL,
  PasswordSalt NVARCHAR(128) NOT NULL,
  CreatedAt DATETIME2 NOT NULL DEFAULT GETDATE()
);

IF OBJECT_ID(N'dbo.Teams', N'U') IS NULL
CREATE TABLE dbo.Teams (
  TeamId INT IDENTITY(1,1) PRIMARY KEY,
  TeamName NVARCHAR(100) NOT NULL UNIQUE,
  Color NVARCHAR(30) NOT NULL,
  Score INT NOT NULL DEFAULT 0,
  IsEliminated BIT NOT NULL DEFAULT 0,
  CreatedAt DATETIME2 NOT NULL DEFAULT GETDATE()
);

IF OBJECT_ID(N'dbo.GameRooms', N'U') IS NULL
CREATE TABLE dbo.GameRooms (
  RoomId INT IDENTITY(1,1) PRIMARY KEY,
  RoomCode CHAR(6) NOT NULL UNIQUE,
  RoomName NVARCHAR(100) NOT NULL,
  HostAccountId INT NOT NULL,
  Status NVARCHAR(30) NOT NULL DEFAULT N'WAITING',
  MaxTeams INT NOT NULL DEFAULT 5 CHECK (MaxTeams = 5),
  MaxPlayers INT NULL CHECK (MaxPlayers IS NULL OR MaxPlayers > 0),
  DurationSeconds INT NOT NULL DEFAULT 600 CHECK (DurationSeconds BETWEEN 60 AND 7200),
  RequiredCorrectAnswers INT NOT NULL DEFAULT 7 CHECK (RequiredCorrectAnswers BETWEEN 1 AND 100),
  QuestionListJson NVARCHAR(MAX) NOT NULL DEFAULT N'[]',
  StartedAt DATETIME2 NULL,
  EndedAt DATETIME2 NULL,
  CreatedAt DATETIME2 NOT NULL DEFAULT GETDATE(),
  CONSTRAINT FK_GameRooms_Host FOREIGN KEY (HostAccountId) REFERENCES dbo.Accounts(AccountId),
  CONSTRAINT CK_GameRooms_Status CHECK (Status IN (N'WAITING', N'RUNNING', N'FINISHED'))
);

IF OBJECT_ID(N'dbo.Players', N'U') IS NULL
CREATE TABLE dbo.Players (
  PlayerId INT IDENTITY(1,1) PRIMARY KEY,
  AccountId INT NOT NULL UNIQUE,
  PlayerName NVARCHAR(100) NOT NULL,
  TeamId INT NULL,
  IsOnline BIT NOT NULL DEFAULT 0,
  IsOut BIT NOT NULL DEFAULT 0,
  OutUntil DATETIME2 NULL,
  CreatedAt DATETIME2 NOT NULL DEFAULT GETDATE(),
  CONSTRAINT FK_Players_Account FOREIGN KEY (AccountId) REFERENCES dbo.Accounts(AccountId),
  CONSTRAINT FK_Players_Team FOREIGN KEY (TeamId) REFERENCES dbo.Teams(TeamId)
);

IF OBJECT_ID(N'dbo.RoomPlayers', N'U') IS NULL
CREATE TABLE dbo.RoomPlayers (
  RoomId INT NOT NULL,
  PlayerId INT NOT NULL,
  IsHost BIT NOT NULL DEFAULT 0,
  JoinedAt DATETIME2 NOT NULL DEFAULT GETDATE(),
  CONSTRAINT PK_RoomPlayers PRIMARY KEY (RoomId, PlayerId),
  CONSTRAINT FK_RoomPlayers_Room FOREIGN KEY (RoomId) REFERENCES dbo.GameRooms(RoomId),
  CONSTRAINT FK_RoomPlayers_Player FOREIGN KEY (PlayerId) REFERENCES dbo.Players(PlayerId)
);

IF OBJECT_ID(N'dbo.QuestionSets', N'U') IS NULL
CREATE TABLE dbo.QuestionSets (
  QuestionSetId INT IDENTITY(1,1) PRIMARY KEY,
  Name NVARCHAR(150) NOT NULL,
  Description NVARCHAR(MAX) NULL,
  CreatedByAccountId INT NULL,
  CreatedAt DATETIME2 NOT NULL DEFAULT GETDATE(),
  CONSTRAINT FK_QuestionSets_Account FOREIGN KEY (CreatedByAccountId) REFERENCES dbo.Accounts(AccountId)
);

IF OBJECT_ID(N'dbo.Questions', N'U') IS NULL
CREATE TABLE dbo.Questions (
  QuestionId INT IDENTITY(1,1) PRIMARY KEY,
  QuestionSetId INT NULL,
  QuestionText NVARCHAR(MAX) NOT NULL,
  OptionA NVARCHAR(500) NULL,
  OptionB NVARCHAR(500) NULL,
  OptionC NVARCHAR(500) NULL,
  OptionD NVARCHAR(500) NULL,
  CorrectAnswer CHAR(1) NULL CHECK (CorrectAnswer IN ('A','B','C','D')),
  Difficulty NVARCHAR(30) NULL,
  Category NVARCHAR(100) NULL,
  CreatedAt DATETIME2 NOT NULL DEFAULT GETDATE(),
  CONSTRAINT FK_Questions_Set FOREIGN KEY (QuestionSetId) REFERENCES dbo.QuestionSets(QuestionSetId)
);

IF OBJECT_ID(N'dbo.RoomQuestions', N'U') IS NULL
CREATE TABLE dbo.RoomQuestions (
  RoomQuestionId INT IDENTITY(1,1) PRIMARY KEY,
  RoomId INT NOT NULL,
  QuestionText NVARCHAR(MAX) NOT NULL,
  CreatedAt DATETIME2 NOT NULL DEFAULT GETDATE(),
  CONSTRAINT FK_RoomQuestions_Room FOREIGN KEY (RoomId) REFERENCES dbo.GameRooms(RoomId)
);

IF OBJECT_ID(N'dbo.Territories', N'U') IS NULL
CREATE TABLE dbo.Territories (
  TerritoryId INT IDENTITY(1,1) PRIMARY KEY,
  TerritoryName NVARCHAR(100) NOT NULL,
  RowIndex INT NOT NULL,
  ColumnIndex INT NOT NULL,
  OwnerTeamId INT NULL,
  InitialOwnerTeamId INT NULL,
  CapturingTeamId INT NULL,
  CaptureProgress INT NOT NULL DEFAULT 0,
  RequiredProgress INT NOT NULL DEFAULT 7,
  IsCastle BIT NOT NULL DEFAULT 0,
  CastleHp INT NOT NULL DEFAULT 10,
  IsDestroyed BIT NOT NULL DEFAULT 0,
  CONSTRAINT UQ_Territories_Position UNIQUE(RowIndex, ColumnIndex),
  CONSTRAINT FK_Territories_Owner FOREIGN KEY (OwnerTeamId) REFERENCES dbo.Teams(TeamId),
  CONSTRAINT FK_Territories_Initial FOREIGN KEY (InitialOwnerTeamId) REFERENCES dbo.Teams(TeamId),
  CONSTRAINT FK_Territories_Capturing FOREIGN KEY (CapturingTeamId) REFERENCES dbo.Teams(TeamId)
);

IF OBJECT_ID(N'dbo.Battles', N'U') IS NULL
CREATE TABLE dbo.Battles (
  BattleId INT IDENTITY(1,1) PRIMARY KEY,
  RoomId INT NOT NULL,
  TerritoryId INT NOT NULL,
  AttackingTeamId INT NOT NULL,
  DefendingTeamId INT NULL,
  Status NVARCHAR(30) NOT NULL DEFAULT N'WAITING',
  StartedAt DATETIME2 NULL,
  EndedAt DATETIME2 NULL,
  CONSTRAINT FK_Battles_Room FOREIGN KEY (RoomId) REFERENCES dbo.GameRooms(RoomId),
  CONSTRAINT FK_Battles_Territory FOREIGN KEY (TerritoryId) REFERENCES dbo.Territories(TerritoryId),
  CONSTRAINT FK_Battles_Attacker FOREIGN KEY (AttackingTeamId) REFERENCES dbo.Teams(TeamId),
  CONSTRAINT FK_Battles_Defender FOREIGN KEY (DefendingTeamId) REFERENCES dbo.Teams(TeamId),
  CONSTRAINT CK_Battles_Status CHECK (Status IN (N'WAITING',N'ACTIVE',N'FINISHED',N'CANCELLED'))
);

IF OBJECT_ID(N'dbo.BattleAnswers', N'U') IS NULL
CREATE TABLE dbo.BattleAnswers (
  BattleAnswerId INT IDENTITY(1,1) PRIMARY KEY,
  BattleId INT NOT NULL,
  PlayerId INT NOT NULL,
  QuestionId INT NULL,
  Answer CHAR(1) NULL,
  IsCorrect BIT NULL,
  ResponseMilliseconds INT NULL,
  CreatedAt DATETIME2 NOT NULL DEFAULT GETDATE(),
  CONSTRAINT FK_BattleAnswers_Battle FOREIGN KEY (BattleId) REFERENCES dbo.Battles(BattleId),
  CONSTRAINT FK_BattleAnswers_Player FOREIGN KEY (PlayerId) REFERENCES dbo.Players(PlayerId),
  CONSTRAINT FK_BattleAnswers_Question FOREIGN KEY (QuestionId) REFERENCES dbo.Questions(QuestionId)
);

IF OBJECT_ID(N'dbo.GameEvents', N'U') IS NULL
CREATE TABLE dbo.GameEvents (
  EventId INT IDENTITY(1,1) PRIMARY KEY,
  RoomId INT NOT NULL,
  PlayerId INT NULL,
  TeamId INT NULL,
  EventType NVARCHAR(50) NOT NULL,
  EventData NVARCHAR(MAX) NULL,
  CreatedAt DATETIME2 NOT NULL DEFAULT GETDATE(),
  CONSTRAINT FK_GameEvents_Room FOREIGN KEY (RoomId) REFERENCES dbo.GameRooms(RoomId),
  CONSTRAINT FK_GameEvents_Player FOREIGN KEY (PlayerId) REFERENCES dbo.Players(PlayerId),
  CONSTRAINT FK_GameEvents_Team FOREIGN KEY (TeamId) REFERENCES dbo.Teams(TeamId)
);

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name=N'IX_GameRooms_Code' AND object_id=OBJECT_ID(N'dbo.GameRooms')) CREATE INDEX IX_GameRooms_Code ON dbo.GameRooms(RoomCode);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name=N'IX_RoomPlayers_Room' AND object_id=OBJECT_ID(N'dbo.RoomPlayers')) CREATE INDEX IX_RoomPlayers_Room ON dbo.RoomPlayers(RoomId);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name=N'IX_RoomQuestions_Room' AND object_id=OBJECT_ID(N'dbo.RoomQuestions')) CREATE INDEX IX_RoomQuestions_Room ON dbo.RoomQuestions(RoomId);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name=N'IX_Battles_Room' AND object_id=OBJECT_ID(N'dbo.Battles')) CREATE INDEX IX_Battles_Room ON dbo.Battles(RoomId);
GO

IF NOT EXISTS (SELECT 1 FROM dbo.Teams)
INSERT INTO dbo.Teams (TeamName, Color) VALUES
(N'Đội Đỏ',N'red'),(N'Đội Xanh',N'blue'),(N'Đội Xanh Lá',N'green'),(N'Đội Vàng',N'yellow'),(N'Đội Tím',N'purple');
GO

IF NOT EXISTS (SELECT 1 FROM dbo.Territories)
BEGIN
  DECLARE @red INT=(SELECT TeamId FROM dbo.Teams WHERE Color=N'red'), @blue INT=(SELECT TeamId FROM dbo.Teams WHERE Color=N'blue'), @green INT=(SELECT TeamId FROM dbo.Teams WHERE Color=N'green'), @yellow INT=(SELECT TeamId FROM dbo.Teams WHERE Color=N'yellow'), @purple INT=(SELECT TeamId FROM dbo.Teams WHERE Color=N'purple');
  INSERT INTO dbo.Territories (TerritoryName,RowIndex,ColumnIndex,OwnerTeamId,InitialOwnerTeamId,IsCastle) VALUES
  (N'Thành Trì Đỏ',0,0,@red,@red,1),(N'Đất Đỏ',0,1,@red,@red,0),(N'Đồi Logos',0,2,NULL,NULL,0),(N'Cổng Lý Tính',0,3,NULL,NULL,0),(N'Thành Trì Xanh',0,4,@blue,@blue,1),(N'Đất Xanh',0,5,@blue,@blue,0),
  (N'Rừng Biện Chứng',1,0,NULL,NULL,0),(N'Đồng Thực Tiễn',1,1,NULL,NULL,0),(N'Vườn Ý Niệm',1,2,NULL,NULL,0),(N'Hồ Hiện Tượng',1,3,NULL,NULL,0),(N'Đèo Tự Do',1,4,NULL,NULL,0),(N'Bến Nhận Thức',1,5,NULL,NULL,0),
  (N'Quảng Trường',2,0,NULL,NULL,0),(N'Vực Mâu Thuẫn',2,1,NULL,NULL,0),(N'Thành Trì Tím',2,2,@purple,@purple,1),(N'Đất Tím',2,3,@purple,@purple,0),(N'Đài Công Lý',2,4,NULL,NULL,0),(N'Bờ Hư Vô',2,5,NULL,NULL,0),
  (N'Cầu Lịch Sử',3,0,NULL,NULL,0),(N'Pháo Đài Lao Động',3,1,NULL,NULL,0),(N'Thảo Nguyên',3,2,NULL,NULL,0),(N'Hành Lang Lý Tính',3,3,NULL,NULL,0),(N'Mỏ Giá Trị',3,4,NULL,NULL,0),(N'Bến Cảm Tính',3,5,NULL,NULL,0),
  (N'Thành Trì Xanh Lá',4,0,@green,@green,1),(N'Đất Xanh Lá',4,1,@green,@green,0),(N'Đỉnh Siêu Việt',4,2,NULL,NULL,0),(N'Cánh Đồng Nhân Sinh',4,3,NULL,NULL,0),(N'Thành Trì Vàng',4,4,@yellow,@yellow,1),(N'Đất Vàng',4,5,@yellow,@yellow,0);
END;
GO
