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

IF NOT EXISTS (SELECT 1 FROM dbo.Questions)
BEGIN
  INSERT INTO dbo.Questions (QuestionText, OptionA, OptionB, OptionC, OptionD, CorrectAnswer, Category) VALUES
  (N'Theo quan điểm của triết học Mác – Lênin, thực tiễn là gì?', N'Là sự phản ánh hiện thực vào ý thức', N'Là toàn bộ hoạt động vật chất có mục đích, mang tính lịch sử - xã hội của con người', N'Là quá trình vận động của thế giới vật chất', N'Là sự thống nhất thuần túy giữa lý luận và ý niệm', 'B', N'Nhận thức luận'),
  (N'Định nghĩa vật chất kinh điển của V.I. Lênin được nêu trong tác phẩm nào?', N'Biện chứng của tự nhiên', N'Chủ nghĩa duy vật và chủ nghĩa kinh nghiệm phê phán', N'Tuyên ngôn của Đảng Cộng sản', N'Bút ký triết học', 'B', N'CNDV biện chứng'),
  (N'Vấn đề cơ bản lớn của mọi triết học, đặc biệt là triết học hiện đại là gì?', N'Vấn đề mối quan hệ giữa tư duy và tồn tại (ý thức và vật chất)', N'Vấn đề nguồn gốc xuất hiện của vũ trụ', N'Vấn đề vị trí của con người trong thế giới động vật', N'Vấn đề phát triển của các nền văn minh', 'A', N'Khái luận Triết học'),
  (N'Theo quan điểm duy vật biện chứng, nguồn gốc tự nhiên của ý thức gồm:', N'Bộ óc người và sự tác động của thế giới khách quan lên bộ óc người', N'Lao động sản xuất và ngôn ngữ giao tiếp', N'Giới tự nhiên và linh hồn vũ trụ', N'Cảm giác chủ quan của cá nhân', 'A', N'Vật chất & Ý thức'),
  (N'Nguồn gốc xã hội trực tiếp và quan trọng nhất quyết định sự ra đời của ý thức là:', N'Lao động và ngôn ngữ', N'Bộ óc người hoàn thiện', N'Hoạt động nghệ thuật và tôn giáo', N'Ý niệm tuyệt đối tha hóa', 'A', N'Vật chất & Ý thức'),
  (N'Quy luật nào vạch ra NGUỒN GỐC và ĐỘNG LỰC cơ bản của sự vận động, phát triển?', N'Quy luật chuyển hóa từ những sự thay đổi về lượng thành những thay đổi về chất', N'Quy luật thống nhất và đấu tranh của các mặt đối lập (Quy luật mâu thuẫn)', N'Quy luật phủ định của phủ định', N'Quy luật quan hệ sản xuất phù hợp với trình độ phát triển của lực lượng sản xuất', 'B', N'Phép biện chứng'),
  (N'Quy luật nào chỉ ra CÁCH THỨC của sự vận động và phát triển trong thế giới?', N'Quy luật chuyển hóa từ những sự thay đổi về lượng thành những sự thay đổi về chất và ngược lại', N'Quy luật mâu thuẫn', N'Quy luật phủ định của phủ định', N'Quy luật cơ sở hạ tầng quyết định kiến trúc thượng tầng', 'A', N'Phép biện chứng'),
  (N'Quy luật nào chỉ ra KHUYNH HƯỚNG tiến lên theo đường xoáy ốc của sự phát triển?', N'Quy luật phủ định của phủ định', N'Quy luật lượng - chất', N'Quy luật mâu thuẫn đối lập', N'Quy luật đấu tranh giai cấp', 'A', N'Phép biện chứng'),
  (N'Hình thức vận động nào là cao nhất và phức tạp nhất trong 5 hình thức vận động cơ bản của vật chất?', N'Vận động sinh học', N'Vận động xã hội', N'Vận động hóa học', N'Vận động cơ học', 'B', N'Vật chất & Ý thức'),
  (N'Mối quan hệ biện chứng giữa vật chất và ý thức theo triết học Mác – Lênin là:', N'Ý thức quyết định vật chất và sinh ra vật chất', N'Vật chất quyết định ý thức; ý thức có tính độc lập tương đối và tác động trở lại vật chất thông qua hoạt động thực tiễn', N'Vật chất và ý thức hoàn toàn độc lập, không tác động qua lại', N'Ý thức tồn tại trước và chi phối giới tự nhiên', 'B', N'Vật chất & Ý thức'),
  (N'Phạm trù nào dùng để chỉ những mối liên hệ bản chất, tất nhiên, phổ biến và lặp lại giữa các mặt, các yếu tố?', N'Quy luật', N'Hiện tượng', N'Khả năng', N'Ngẫu nhiên', 'A', N'Phép biện chứng'),
  (N'Theo phép biện chứng duy vật, cái riêng và cái chung quan hệ với nhau như thế nào?', N'Cái riêng chỉ tồn tại trong mối liên hệ với cái chung; cái chung chỉ tồn tại trong cái riêng và thông qua cái riêng', N'Cái chung tồn tại độc lập bên ngoài cái riêng', N'Cái riêng sinh ra cái chung một cách ngẫu nhiên', N'Cái riêng và cái chung không có mối liên hệ bản chất', 'A', N'Cặp phạm trù'),
  (N'Thực tiễn đóng vai trò gì đối với quá trình nhận thức của con người?', N'Là cơ sở, động lực, mục đích của nhận thức và là tiêu chuẩn kiểm tra chân lý', N'Chỉ là kết quả thụ động sau khi đã có nhận thức', N'Không liên quan đến giai đoạn nhận thức lý tính', N'Là công cụ thuần túy để giải trí', 'A', N'Nhận thức luận'),
  (N'Giai đoạn nhận thức cảm tính bao gồm các hình thức cơ bản nào?', N'Cảm giác, tri giác, biểu tượng', N'Khái niệm, phán đoán, suy lý', N'Cảm giác, khái niệm, thực nghiệm', N'Tri giác, phán đoán, giả thuyết', 'A', N'Nhận thức luận'),
  (N'Giai đoạn nhận thức lý tính (tư duy trừu tượng) bao gồm các hình thức nào?', N'Khái niệm, phán đoán, suy lý (suy luận)', N'Cảm giác, tri giác, biểu tượng', N'Trực giác, cảm giác, biểu tượng', N'Quan sát, biểu tượng, phán đoán', 'A', N'Nhận thức luận'),
  (N'Lực lượng sản xuất trong phương thức sản xuất bao gồm những yếu tố cơ bản nào?', N'Tư liệu sản xuất và Người lao động với kỹ năng, kinh nghiệm', N'Quan hệ sở hữu và Quan hệ phân phối sản phẩm', N'Công cụ lao động và Cơ sở hạ tầng', N'Nhà máy, xí nghiệp và Cơ quan quản lý', 'A', N'CNDV Lịch sử'),
  (N'Yếu tố nào đóng vai trò năng động nhất, cách mạng nhất trong lực lượng sản xuất?', N'Công cụ lao động', N'Đối tượng lao động', N'Phương tiện vận chuyển', N'Nhà kho bến bãi', 'A', N'CNDV Lịch sử'),
  (N'Yếu tố nào giữ vai trò quyết định hàng đầu trong lực lượng sản xuất?', N'Người lao động', N'Công cụ lao động hiện đại', N'Nguồn tài nguyên thiên nhiên', N'Khoa học công nghệ thuần túy', 'A', N'CNDV Lịch sử'),
  (N'Quan hệ sản xuất gồm 3 mặt: quan hệ sở hữu đối với TLSX, quan hệ tổ chức quản lý và:', N'Quan hệ phân phối sản phẩm lao động', N'Quan hệ chính trị - xã hội', N'Quan hệ ngoại giao quốc tế', N'Quan hệ tư tưởng giai cấp', 'A', N'CNDV Lịch sử'),
  (N'Cơ sở hạ tầng của xã hội theo CNDV lịch sử là:', N'Toàn bộ những quan hệ sản xuất hợp thành cơ cấu kinh tế của một xã hội nhất định', N'Toàn bộ hệ thống giao thông, điện đường trường trạm', N'Toàn bộ các tư tưởng chính trị và pháp quyền', N'Nhà nước và các tổ chức tôn giáo', 'A', N'CNDV Lịch sử'),
  (N'Kiến trúc thượng tầng của xã hội bao gồm:', N'Hệ thống các hình thái ý thức xã hội cùng các thiết chế chính trị - xã hội tương ứng (Nhà nước, đảng phái...)', N'Các công trình kiến trúc xây dựng và đô thị', N'Toàn bộ cơ sở vật chất kỹ thuật của xã hội', N'Cơ cấu giai cấp và tầng lớp lao động', 'A', N'CNDV Lịch sử'),
  (N'Trong kiến trúc thượng tầng của xã hội có giai cấp đối kháng, yếu tố nào có quyền lực mạnh nhất?', N'Nhà nước', N'Tôn giáo', N'Nghệ thuật', N'Tổ chức công đoàn', 'A', N'CNDV Lịch sử'),
  (N'Đấu tranh giai cấp giữ vai trò là động lực trực tiếp phát triển của:', N'Các xã hội có đối kháng giai cấp', N'Mọi hình thái kinh tế - xã hội trong lịch sử', N'Chỉ riêng trong chủ nghĩa tư bản', N'Xã hội cộng sản nguyên thủy', 'A', N'CNDV Lịch sử'),
  (N'Nguyên nhân sâu xa dẫn đến sự ra đời của Nhà nước là:', N'Sự phát triển của LLSX dẫn đến xuất hiện chế độ tư hữu và phân hóa giai cấp đối kháng', N'Do ý muốn chủ quan của những vĩ nhân', N'Do khế ước xã hội tự nguyện giữa các công dân', N'Do mệnh lệnh của đấng tối cao', 'A', N'CNDV Lịch sử'),
  (N'Theo C. Mác, trong tính hiện thực của nó, bản chất con người là:', N'Tổng hòa những quan hệ xã hội', N'Một thực thể sinh học tự nhiên thuần túy', N'Sự tha hóa của ý niệm tuyệt đối', N'Tập hợp của các bản năng sinh tồn', 'A', N'CNDV Lịch sử'),
  (N'Lực lượng nào là chủ thể sáng tạo chân chính ra lịch sử nhân loại?', N'Quần chúng nhân dân', N'Các bậc vua chúa và tướng lĩnh', N'Các nhà tư tưởng kiệt xuất', N'Tầng lớp quý tộc', 'A', N'CNDV Lịch sử'),
  (N'Mối quan hệ giữa Tồn tại xã hội và Ý thức xã hội là:', N'Tồn tại xã hội quyết định ý thức xã hội; ý thức xã hội phản ánh và tác động trở lại tồn tại xã hội', N'Ý thức xã hội quyết định hoàn toàn tồn tại xã hội', N'Ý thức xã hội không có tính độc lập tương đối', N'Tồn tại xã hội luôn luôn đi sau ý thức xã hội', 'A', N'CNDV Lịch sử'),
  (N'Hình thái kinh tế - xã hội là một phạm trù của CNDVLS chỉ xã hội ở từng giai đoạn lịch sử nhất định với:', N'Một kiểu QHSX đặc trưng phù hợp với trình độ LLSX nhất định và một KTTT tương ứng', N'Một chế độ chính trị bất biến qua các thời kỳ', N'Một trình độ kỹ thuật công nghệ biệt lập', N'Một phong tục tập quán truyền thống', 'A', N'CNDV Lịch sử'),
  (N'Sự phát triển của các hình thái kinh tế - xã hội được V.I. Lênin khẳng định là một quá trình:', N'Lịch sử - tự nhiên', N'Hoàn toàn ngẫu nhiên và hỗn loạn', N'Tuân theo ý muốn chủ quan của người đứng đầu', N'Sắp đặt tiền định của thần linh', 'A', N'CNDV Lịch sử'),
  (N'Mục tiêu và giá trị nhân văn cao cả cốt lõi của chủ nghĩa Mác – Lênin là:', N'Giải phóng giai cấp, giải phóng xã hội và giải phóng toàn diện con người', N'Xây dựng trật tự phong kiến vững chắc', N'Tối đa hóa lợi nhuận cho giai cấp tư sản', N'Phát triển chủ nghĩa cá nhân vị kỷ', 'A', N'Khái luận Triết học');
END;
GO

