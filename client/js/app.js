function loadStoredAuth() {
  try { return JSON.parse(sessionStorage.getItem('philosophy-war-auth') || 'null'); } catch { return null; }
}

const storedAuth = loadStoredAuth();
const socket = io({ auth: { token: storedAuth?.authToken } });
const screens = [...document.querySelectorAll('.screen')];
const notice = document.querySelector('#notice');
const connectionStatus = document.querySelector('#connection-status');

const state = {
  room: null,
  teams: [],
  players: [],
  game: null,
  playerId: null,
  isHost: false,
  ready: false,
  selected: null,
  account: storedAuth?.account || null,
  currentQuiz: null,
  activeBattle: null,
  cooldownSeconds: 0
};

let authMode = 'login';
let authReturnScreen = null;
let quizTimerInterval = null;
let battleTimerInterval = null;
let cooldownInterval = null;

function showScreen(id) {
  screens.forEach((screen) => {
    screen.hidden = screen.id !== id;
  });
}

function tell(message, isError = false) {
  notice.textContent = message;
  notice.className = `notice${isError ? ' error' : ''}`;
  notice.hidden = false;
  clearTimeout(tell.timer);
  tell.timer = setTimeout(() => { notice.hidden = true; }, 4000);
}

function clearAuthState() {
  sessionStorage.removeItem('philosophy-war-auth');
  socket.auth = {};
  state.account = null;
  state.playerId = null;
  state.isHost = false;
}

function saveAuthState(auth) {
  state.account = auth.account;
  socket.auth = { token: auth.authToken };
  sessionStorage.setItem('philosophy-war-auth', JSON.stringify(auth));
}

function emit(eventName, data = {}) {
  return new Promise((resolve) => {
    socket.emit(eventName, data, (response) => {
      if (!response?.ok) {
        if (response?.error === 'Vui lòng đăng nhập trước.') {
          clearAuthState();
          renderProfile();
        }
        tell(response?.error || 'Thao tác không thành công.', true);
        resolve(null);
        return;
      }
      resolve(response.data);
    });
  });
}

function teamById(id) {
  return state.teams.find((team) => team.TeamId === Number(id));
}

function teamColor(id) {
  return teamById(id)?.Color || '#657080';
}

function escapeHtml(value) {
  const node = document.createElement('span');
  node.textContent = value || '';
  return node.innerHTML;
}

function formatTime(seconds) {
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

function myPlayer() {
  return state.players.find((player) => player.PlayerId === state.playerId);
}

function renderProfile() {
  const button = document.querySelector('#profile-button');
  const menu = document.querySelector('#profile-menu');
  button.textContent = state.account ? `👤 ${state.account.Username}` : '👤 Tài khoản';
  menu.innerHTML = state.account
    ? `<p>Đăng nhập: <strong>${escapeHtml(state.account.Username)}</strong></p><button data-profile-action="logout">Đăng xuất</button>`
    : '<button data-profile-action="login">Đăng nhập</button><button data-profile-action="register">Đăng ký tài khoản</button>';

  menu.querySelectorAll('[data-profile-action]').forEach((item) => item.addEventListener('click', () => {
    const action = item.dataset.profileAction;
    if (action === 'logout') {
      socket.emit('auth:logout', () => {});
      clearAuthState();
      menu.hidden = true;
      renderProfile();
      tell('Đã đăng xuất.');
      return;
    }
    authMode = action;
    openAuth();
  }));
}

function openAuth(returnScreen = null) {
  authReturnScreen = returnScreen;
  const modal = document.querySelector('#auth-modal');
  document.querySelector('#auth-title').textContent = authMode === 'register' ? 'Đăng ký tài khoản' : 'Đăng nhập';
  document.querySelector('#auth-submit').textContent = authMode === 'register' ? 'Tạo tài khoản' : 'Đăng nhập';
  document.querySelector('#auth-toggle').textContent = authMode === 'register' ? 'Đã có tài khoản? Đăng nhập' : 'Chưa có tài khoản? Đăng ký';
  modal.hidden = false;
  document.querySelector('#auth-form [name="username"]').focus();
}

function closeAuth() {
  document.querySelector('#auth-modal').hidden = true;
  authReturnScreen = null;
}

function requireLogin(screenId) {
  if (!state.account) {
    authMode = 'login';
    openAuth(screenId);
    return;
  }
  showScreen(screenId);
}

// -------------------------------------------------------------
// LOBBY RENDERING
// -------------------------------------------------------------
function applyRoomState(payload) {
  state.room = payload.room;
  state.teams = payload.teams;
  state.players = payload.players;
  if (state.room.Status === 'RUNNING') return;
  renderLobby();
  showScreen('lobby-screen');
}

function renderLobby() {
  document.querySelector('#room-code').textContent = state.room.RoomCode;
  document.querySelector('#player-count').textContent = `${state.players.length} người chơi trong phòng`;
  document.querySelector('#lobby-note').textContent = `${state.room.RoomName || 'Phòng chờ'} · 5 đội cố định · ${Math.round(state.room.DurationSeconds / 60)} phút · Mục tiêu: ${state.room.RequiredCorrectAnswers} câu đúng/ô${state.room.MaxPlayers ? ` · Tối đa ${state.room.MaxPlayers} người` : ''}`;
  
  const readyIds = new Set(state.room.readyPlayerIds || []);
  document.querySelector('#ready-button').textContent = state.ready ? 'Hủy sẵn sàng' : 'Tôi đã sẵn sàng';
  
  const grid = document.querySelector('#teams-grid');
  grid.innerHTML = state.teams.map((team) => {
    const members = state.players.filter((player) => player.TeamId === team.TeamId);
    const isMyTeam = members.some((player) => player.PlayerId === state.playerId);
    const membersHtml = members.length
      ? members.map((player) => `<li><span>${escapeHtml(player.PlayerName)}${player.PlayerId === state.playerId ? ' (Bạn)' : ''}</span>${state.isHost && player.PlayerId !== state.playerId ? `<button class="host-kick" data-kick-player="${player.PlayerId}">Xóa</button>` : `<span class="player-state ${readyIds.has(player.PlayerId) ? 'is-ready' : ''}">${readyIds.has(player.PlayerId) ? 'Sẵn sàng' : 'Chờ...'}</span>`}</li>`).join('')
      : '<li class="empty-team">Chưa có ai tham gia</li>';

    return `
      <article class="team-card" style="--team-color:${team.Color}">
        <div class="team-card-heading">
          <h3>${escapeHtml(team.TeamName)}</h3>
          <span class="team-count">${members.length} người</span>
        </div>
        <button class="team-choice ${isMyTeam ? 'selected' : ''}" data-team-id="${team.TeamId}" type="button">
          ${isMyTeam ? '✓ Đội của bạn' : 'Gia nhập đội này'}
        </button>
        <ul>${membersHtml}</ul>
      </article>
    `;
  }).join('');

  grid.querySelectorAll('[data-team-id]').forEach((button) => button.addEventListener('click', async () => {
    await emit('room:chooseTeam', { teamId: Number(button.dataset.teamId) });
  }));

  grid.querySelectorAll('[data-kick-player]').forEach((button) => button.addEventListener('click', async () => {
    if (confirm('Xóa người chơi này khỏi phòng?')) {
      await emit('room:kickPlayer', { playerId: Number(button.dataset.kickPlayer) });
    }
  }));

  document.querySelector('#start-button').hidden = !state.isHost;
}

// -------------------------------------------------------------
// MAP & GAMEPLAY RENDERING
// -------------------------------------------------------------
// -------------------------------------------------------------
// CONTIGUOUS PENTAGONAL MAP RENDERING
// -------------------------------------------------------------
function getHexTile(territory) {
  const row = Number(territory.RowIndex);
  const column = Number(territory.ColumnIndex);
  const radius = 66;
  const x = 100 + (column * 150) + ((row % 2) * 75);
  const y = 95 + (row * 125);
  const points = Array.from({ length: 6 }, (_, index) => {
    const angle = (Math.PI / 180) * (index * 60);
    return {
      x: +(x + radius * Math.cos(angle)).toFixed(1),
      y: +(y + radius * Math.sin(angle)).toFixed(1)
    };
  });

  return { centroid: { x, y }, points };
}

function renderTeamsSidebar(game) {
  const container = document.querySelector('#teams-summary-list');
  if (!container) return;
  
  container.innerHTML = game.teams.map((team) => {
    const territoryCount = game.territories.filter((t) => t.OwnerTeamId === team.TeamId).length;
    const castle = game.territories.find((t) => t.IsCastle && t.InitialOwnerTeamId === team.TeamId);
    const members = game.players.filter((p) => p.TeamId === team.TeamId);
    const isMyTeam = members.some((p) => p.PlayerId === state.playerId);

    return `
      <div class="team-summary-item ${team.IsEliminated ? 'is-eliminated' : ''} ${isMyTeam ? 'is-my-team' : ''}" style="--team-color:${team.Color}">
        <div class="team-summary-header">
          <span class="team-badge" style="background:${team.Color}"></span>
          <strong>${escapeHtml(team.TeamName)}${isMyTeam ? ' (Đội bạn)' : ''}</strong>
          <span class="team-summary-count">${territoryCount} ô</span>
        </div>
        <div class="team-summary-meta">
          <span>🏰 Thành: ${castle ? `${castle.CastleHp}/10` : '0/10'}</span>
          <span>👥 ${members.length} người</span>
        </div>
      </div>
    `;
  }).join('');
}

function getTerrainIcon(territory) {
  if (territory.IsCastle) return '🏰';
  if (territory.TerritoryId === 1) return '🏛️';
  const name = territory.TerritoryName || '';
  if (name.includes('Tiền Đồn')) return '🛡️';
  if (name.includes('Cổng')) return '⛩️';
  if (name.includes('Đài') || name.includes('Đồi') || name.includes('Đỉnh')) return '⚡';
  if (name.includes('Vực') || name.includes('Hồ') || name.includes('Cầu')) return '🔮';
  if (name.includes('Vườn') || name.includes('Rừng')) return '🌲';
  return '⚔️';
}

function renderMap(game) {
  const map = document.querySelector('#territory-map');
  const myTeamId = myPlayer()?.TeamId;

  // Update active contest banner
  const contestWidget = document.querySelector('#active-contest-widget');
  if (contestWidget) {
    if (game.currentBattle) {
      contestWidget.hidden = false;
      const contestedTerritory = game.territories.find((t) => t.TerritoryId === game.currentBattle.territoryId);
      document.querySelector('#contest-label').textContent = `Đang giao tranh tại ${contestedTerritory?.TerritoryName || 'lãnh thổ'}`;
    } else {
      contestWidget.hidden = true;
    }
  }

  // Render Contiguous Polygon Cells
  const regions = game.territories.map((territory) => {
    const tile = getHexTile(territory);

    const isOwner = territory.OwnerTeamId !== null;
    const isMyTeam = territory.OwnerTeamId === myTeamId;
    const isNeutral = territory.OwnerTeamId === null;
    const isCenter = territory.TerritoryId === 1;

    let fillColor = '#1e293b';
    if (territory.OwnerTeamId) {
      fillColor = teamColor(territory.OwnerTeamId);
    } else if (isCenter) {
      fillColor = '#2d250e';
    }

    const captureColor = territory.CapturingTeamId ? teamColor(territory.CapturingTeamId) : '#e74c3c';
    const progressWidth = Math.round((territory.CaptureProgress / territory.RequiredProgress) * 100);
    const isSelected = state.selected?.territory?.TerritoryId === territory.TerritoryId;
    const isContested = territory.CapturingTeamId && territory.CaptureProgress > 0;
    const icon = getTerrainIcon(territory);

    const polyString = tile.points.map((p) => `${p.x},${p.y}`).join(' ');
    const cx = tile.centroid.x;
    const cy = tile.centroid.y;

    let strokeColor = '#0b0f19';
    let strokeWidth = '2.5';

    if (isSelected) {
      strokeColor = '#ffd32a';
      strokeWidth = '5';
    } else if (isMyTeam) {
      strokeColor = '#2ecc71';
      strokeWidth = '3.5';
    } else if (territory.IsCastle) {
      strokeColor = '#fffa65';
      strokeWidth = '3';
    } else if (isCenter) {
      strokeColor = 'rgba(241, 196, 15, 0.6)';
      strokeWidth = '2.5';
    }

    const label = territory.TerritoryName || '';

    return `
      <g class="map-territory ${isSelected ? 'is-selected' : ''} ${isContested ? 'is-contested' : ''} ${territory.IsCastle ? 'is-castle' : ''} ${isCenter ? 'is-center' : ''}" data-territory-id="${territory.TerritoryId}">
        <!-- Main Contiguous Polygon Tile -->
        <polygon points="${polyString}" fill="${fillColor}" stroke="${strokeColor}" stroke-width="${strokeWidth}" stroke-linejoin="round" />

        <!-- Icon -->
        <text class="territory-icon" x="${cx}" y="${cy - 12}" text-anchor="middle">${icon}</text>

        <!-- Name Backdrop Pill -->
        <rect class="label-pill" x="${cx - 52}" y="${cy + 2}" width="104" height="18" rx="9" fill="rgba(8, 12, 20, 0.85)" stroke="rgba(255,255,255,0.18)" stroke-width="0.8" />
        <text class="territory-label" x="${cx}" y="${cy + 15}" text-anchor="middle">${escapeHtml(label)}</text>

        <!-- Health & Capture Meters -->
        ${territory.IsCastle ? `
          <rect class="status-pill" x="${cx - 40}" y="${cy + 23}" width="80" height="15" rx="7.5" fill="rgba(192, 57, 43, 0.92)" />
          <text class="castle-mark" x="${cx}" y="${cy + 34}" text-anchor="middle">${territory.IsDestroyed ? '💥 ĐÃ HẠ' : `MÁU: ${territory.CastleHp}/10`}</text>
        ` : ''}

        ${!territory.IsCastle && territory.CaptureProgress ? `
          <rect class="status-pill" x="${cx - 38}" y="${cy + 23}" width="76" height="15" rx="7.5" fill="rgba(39, 174, 96, 0.92)" />
          <text class="progress-text" x="${cx}" y="${cy + 34}" text-anchor="middle">⚔️ ${territory.CaptureProgress}/${territory.RequiredProgress}</text>
          <rect class="capture-meter-bg" x="${cx - 32}" y="${cy + 40}" width="64" height="4.5" rx="2.2" />
          <rect class="capture-meter" fill="${captureColor}" x="${cx - 32}" y="${cy + 40}" width="${64 * progressWidth / 100}" height="4.5" rx="2.2" />
        ` : ''}
      </g>
    `;
  }).join('');

  map.innerHTML = `
    <svg viewBox="0 0 1000 700" role="img" aria-label="Bản đồ chiến trường lục giác">
      <rect width="1000" height="700" rx="24" fill="#080c14" />
      <g class="contiguous-tiles-group">
        ${regions}
      </g>
    </svg>
  `;

  map.querySelectorAll('[data-territory-id]').forEach((region) => region.addEventListener('click', async () => {
    const territoryId = Number(region.dataset.territoryId);
    const selection = await emit('territory:selected', { territoryId });
    if (selection) {
      state.selected = selection;
      renderMap(game);
      renderTerritoryPanel();
    }
  }));
}


function renderTerritoryPanel() {
  const panel = document.querySelector('#territory-panel');
  const selection = state.selected;
  if (!selection) {
    panel.innerHTML = '<h3>Chi tiết lãnh thổ</h3><p class="muted">Chọn một ô trên bản đồ để xem chi tiết.</p>';
    return;
  }

  const territory = selection.territory;
  const owner = selection.owner;
  const currentTeam = myPlayer()?.TeamId;
  const status = territory.IsCastle ? `Máu lâu đài: ${territory.CastleHp}/10` : `Tiến độ chiếm: ${territory.CaptureProgress}/${territory.RequiredProgress} câu đúng`;
  
  let actionButton = '';
  if (selection.canAttack) {
    if (owner && owner.TeamId !== currentTeam) {
      actionButton = `<button id="attack-button" class="button button-primary button-block">⚔️ Tranh chấp / Đấu 1v1</button>`;
    } else {
      actionButton = `<button id="attack-button" class="button button-primary button-block">🎯 Trả lời câu hỏi chiếm đất</button>`;
    }
  } else {
    actionButton = `<button class="button button-secondary button-block" disabled>${escapeHtml(selection.message)}</button>`;
  }

  const devControls = state.isHost ? `
    <div class="dev-controls">
      <h4>HOST TEST CONTROLS</h4>
      ${!territory.IsCastle ? `<button data-dev="capture" class="button button-secondary">TEST +1 CÂU ĐÚNG</button>` : `<button data-dev="damage1" class="button button-secondary">-1 HP THÀNH</button><button data-dev="damage5" class="button button-secondary">-5 HP THÀNH</button>`}
      ${owner ? `<button data-dev="eliminate" class="button button-secondary">LOẠI ĐỘI NÀY</button>` : ''}
      <button data-dev="reset-territory" class="button button-secondary">RESET Ô NÀY</button>
      <button data-dev="reset-game" class="button button-secondary">RESET TRẬN ĐẤU</button>
    </div>
  ` : '';

  panel.innerHTML = `
    <h3>${escapeHtml(territory.TerritoryName)}</h3>
    <p class="territory-message">${escapeHtml(selection.message)}</p>
    <dl>
      <dt>Sở hữu</dt>
      <dd><strong style="color:${owner?.Color || '#aaa'}">${escapeHtml(owner?.TeamName || 'Đất trung lập')}</strong></dd>
      <dt>Trạng thái</dt>
      <dd>${status}</dd>
      <dt>Liền kề đội bạn</dt>
      <dd>${selection.adjacent ? '✓ Có' : '✗ Không'}</dd>
    </dl>
    ${actionButton}
    ${devControls}
  `;

  panel.querySelector('#attack-button')?.addEventListener('click', async () => {
    if (owner && owner.TeamId !== currentTeam) {
      // Initiate 1v1 battle match or quiz
      await start1v1OrQuiz(territory.TerritoryId);
    } else {
      // Neutral territory cooperative capture
      await openQuizModal(territory.TerritoryId);
    }
  });

  panel.querySelector('[data-dev="capture"]')?.addEventListener('click', async () => {
    const result = await emit('dev:captureIncrement', { territoryId: territory.TerritoryId });
    if (result) renderGame(result);
  });
  panel.querySelector('[data-dev="damage1"]')?.addEventListener('click', async () => {
    const result = await emit('dev:castleDamage', { territoryId: territory.TerritoryId, amount: 1 });
    if (result?.state) renderGame(result.state);
  });
  panel.querySelector('[data-dev="damage5"]')?.addEventListener('click', async () => {
    const result = await emit('dev:castleDamage', { territoryId: territory.TerritoryId, amount: 5 });
    if (result?.state) renderGame(result.state);
  });
  panel.querySelector('[data-dev="eliminate"]')?.addEventListener('click', async () => {
    const result = await emit('dev:eliminateTeam', { teamId: owner?.TeamId });
    if (result?.state) renderGame(result.state);
  });
  panel.querySelector('[data-dev="reset-territory"]')?.addEventListener('click', async () => {
    const result = await emit('dev:resetTerritory', { territoryId: territory.TerritoryId });
    if (result) renderGame(result);
  });
  panel.querySelector('[data-dev="reset-game"]')?.addEventListener('click', async () => {
    const result = await emit('dev:resetGame');
    if (result) renderGame(result);
  });
}

function renderGame(game) {
  state.game = game;
  state.room = { RoomCode: game.roomCode, Status: game.status };
  state.teams = game.teams;
  state.players = game.players;

  document.querySelector('#game-room-label').textContent = `Phòng ${game.roomCode}`;
  document.querySelector('#timer-value').textContent = formatTime(game.remainingTime);

  renderTeamsSidebar(game);
  renderMap(game);
  renderTerritoryPanel();

  document.querySelector('#leaderboard-list').innerHTML = game.leaderboard.map((team, index) => `
    <li>
      <div class="rank-row">
        <strong style="color:${team.Color}">${index + 1}. ${escapeHtml(team.TeamName)}</strong>
        <span>${team.territoryCount} ô</span>
      </div>
      <span class="rank-meta">Thành: ${team.castleHp}/10 · ${team.status === 'ELIMINATED' ? 'ĐÃ BỊ LOẠI' : 'ĐANG THAM CHIẾN'}</span>
    </li>
  `).join('');

  // Check if current player is OUT and trigger overlay if needed
  const me = myPlayer();
  if (me?.isOut && me?.cooldownSeconds > 0 && !cooldownInterval) {
    triggerOutCooldown(me.cooldownSeconds);
  }

  showScreen('game-screen');
}

// -------------------------------------------------------------
// COOPERATIVE QUIZ MODAL
// -------------------------------------------------------------
async function openQuizModal(territoryId) {
  const me = myPlayer();
  if (me?.isOut) {
    tell(`Bạn đang bị OUT! Vui lòng chờ để hồi phục.`, true);
    return;
  }

  const questionData = await emit('quiz:getQuestion', { territoryId });
  if (!questionData) return;

  state.currentQuiz = { ...questionData, territoryId, startTime: Date.now() };

  const modal = document.querySelector('#quiz-modal');
  document.querySelector('#quiz-territory-title').textContent = questionData.territoryName;
  document.querySelector('#quiz-category-tag').textContent = questionData.category || 'Triết học Mác – Lênin';
  document.querySelector('#quiz-question-text').textContent = questionData.questionText;

  const currentProg = questionData.currentProgress || 0;
  const reqProg = questionData.requiredProgress || 7;
  const pct = Math.round((currentProg / reqProg) * 100);
  document.querySelector('#quiz-progress-bar').style.width = `${pct}%`;
  document.querySelector('#quiz-goal-label').textContent = `Mục tiêu: Đạt ${reqProg} câu đúng (Hiện tại: ${currentProg}/${reqProg})`;

  const optionsGrid = document.querySelector('#quiz-options-grid');
  const options = [
    { key: 'A', text: questionData.optionA },
    { key: 'B', text: questionData.optionB },
    { key: 'C', text: questionData.optionC },
    { key: 'D', text: questionData.optionD }
  ].filter((o) => Boolean(o.text));

  optionsGrid.innerHTML = options.map((opt) => `
    <button class="quiz-option-btn" data-option="${opt.key}">
      <span class="opt-badge">${opt.key}</span>
      <span class="opt-text">${escapeHtml(opt.text)}</span>
    </button>
  `).join('');

  document.querySelector('#quiz-feedback').hidden = true;
  modal.hidden = false;

  // Start 15s Timer
  let timeLeft = questionData.timeLimitSeconds || 15;
  document.querySelector('#quiz-timer-text').textContent = `${timeLeft}s`;
  clearInterval(quizTimerInterval);

  quizTimerInterval = setInterval(() => {
    timeLeft -= 1;
    document.querySelector('#quiz-timer-text').textContent = `${timeLeft}s`;
    if (timeLeft <= 0) {
      clearInterval(quizTimerInterval);
      handleQuizAnswerSubmit(null, 15000);
    }
  }, 1000);

  optionsGrid.querySelectorAll('[data-option]').forEach((btn) => btn.addEventListener('click', () => {
    clearInterval(quizTimerInterval);
    const answer = btn.dataset.option;
    const timeMs = Date.now() - state.currentQuiz.startTime;
    handleQuizAnswerSubmit(answer, timeMs);
  }));
}

async function handleQuizAnswerSubmit(answer, timeMs) {
  const quiz = state.currentQuiz;
  if (!quiz) return;

  const buttons = document.querySelectorAll('.quiz-option-btn');
  buttons.forEach((b) => { b.disabled = true; });

  const result = await emit('quiz:submitAnswer', {
    territoryId: quiz.territoryId,
    questionId: quiz.questionId,
    answer,
    timeMs
  });

  const feedback = document.querySelector('#quiz-feedback');
  feedback.hidden = false;

  if (result?.correct) {
    feedback.className = 'quiz-feedback success';
    feedback.innerHTML = `<strong>✓ CHÍNH XÁC!</strong> +1 Câu đúng cho đội bạn! (${result.progress}/${result.requiredProgress})`;
    
    setTimeout(() => {
      document.querySelector('#quiz-modal').hidden = true;
      state.currentQuiz = null;
      if (result.isCaptured) {
        tell(`🎉 Đội bạn đã chiếm thành công ${quiz.territoryName}!`);
      }
    }, 1200);
  } else {
    feedback.className = 'quiz-feedback error';
    feedback.innerHTML = `<strong>✗ SAI RỒI!</strong> Đáp án đúng là <strong>${result?.correctAnswer || ''}</strong>.<br />Bạn bị OUT 15 giây!`;
    
    setTimeout(() => {
      document.querySelector('#quiz-modal').hidden = true;
      state.currentQuiz = null;
      triggerOutCooldown(15);
    }, 1500);
  }
}

// -------------------------------------------------------------
// 1V1 BATTLE CONTEST
// -------------------------------------------------------------
async function start1v1OrQuiz(territoryId) {
  const me = myPlayer();
  if (me?.isOut) {
    tell(`Bạn đang bị OUT! Vui lòng chờ để hồi phục.`, true);
    return;
  }

  tell('Đang tìm đối thủ 1v1 hoặc bắt đầu tấn công...');
  const result = await emit('battle:requestMatch', { territoryId });
  if (result?.matched && result.battle) {
    render1v1Battle(result.battle);
  } else if (result?.queued) {
    tell('Đang chờ đối phương tiếp chiêu... (Bạn có thể trả lời câu hỏi trực tiếp nếu không ai nhận)');
    await openQuizModal(territoryId);
  }
}

function render1v1Battle(battle) {
  state.activeBattle = battle;
  const modal = document.querySelector('#battle-modal');
  
  document.querySelector('#battle-p1-name').textContent = battle.player1.playerName;
  document.querySelector('#battle-p1-team').textContent = battle.player1.teamName;
  document.querySelector('#battle-p1-card').style.borderTopColor = battle.player1.teamColor;
  document.querySelector('#battle-p1-status').textContent = 'Đang trả lời...';

  document.querySelector('#battle-p2-name').textContent = battle.player2.playerName;
  document.querySelector('#battle-p2-team').textContent = battle.player2.teamName;
  document.querySelector('#battle-p2-card').style.borderTopColor = battle.player2.teamColor;
  document.querySelector('#battle-p2-status').textContent = 'Đang trả lời...';

  document.querySelector('#battle-question-text').textContent = battle.question.questionText;

  const optionsGrid = document.querySelector('#battle-options-grid');
  const options = [
    { key: 'A', text: battle.question.optionA },
    { key: 'B', text: battle.question.optionB },
    { key: 'C', text: battle.question.optionC },
    { key: 'D', text: battle.question.optionD }
  ].filter((o) => Boolean(o.text));

  optionsGrid.innerHTML = options.map((opt) => `
    <button class="quiz-option-btn" data-battle-option="${opt.key}">
      <span class="opt-badge">${opt.key}</span>
      <span class="opt-text">${escapeHtml(opt.text)}</span>
    </button>
  `).join('');

  document.querySelector('#battle-result-banner').hidden = true;
  modal.hidden = false;

  const startTime = Date.now();
  let timeLeft = battle.durationSeconds || 15;
  const timerBar = document.querySelector('#battle-timer-bar');
  timerBar.style.width = '100%';

  clearInterval(battleTimerInterval);
  battleTimerInterval = setInterval(() => {
    timeLeft -= 0.1;
    const pct = Math.max(0, (timeLeft / (battle.durationSeconds || 15)) * 100);
    timerBar.style.width = `${pct}%`;
    if (timeLeft <= 0) {
      clearInterval(battleTimerInterval);
    }
  }, 100);

  optionsGrid.querySelectorAll('[data-battle-option]').forEach((btn) => btn.addEventListener('click', async () => {
    optionsGrid.querySelectorAll('button').forEach((b) => { b.disabled = true; });
    const answer = btn.dataset.battleOption;
    const timeMs = Date.now() - startTime;

    // Update self status
    const isP1 = battle.player1.playerId === state.playerId;
    document.querySelector(isP1 ? '#battle-p1-status' : '#battle-p2-status').textContent = '✓ Đã trả lời';

    await emit('battle:submitAnswer', {
      battleId: battle.battleId,
      answer,
      timeMs
    });
  }));
}

function handle1v1BattleResult(result) {
  clearInterval(battleTimerInterval);
  const banner = document.querySelector('#battle-result-banner');
  banner.hidden = false;

  let message = '';
  if (result.winner) {
    const isMeWinner = result.winner.playerId === state.playerId;
    const isMeLoser = result.loser?.playerId === state.playerId;

    message = `
      <h3>👑 ${escapeHtml(result.winner.playerName)} (${result.winner.teamName}) CHIẾN THẮNG!</h3>
      <p>Thời gian: <strong>${result.p1Time} vs ${result.p2Time}</strong> · Đáp án đúng: <strong>${result.correctAnswer}</strong></p>
      <p class="result-highlight">${isMeWinner ? '🎉 Bạn đã thắng lượt tranh chấp này!' : '❌ Bạn đã thua và bị phạt OUT 15s!'}</p>
    `;

    banner.className = `battle-result-banner ${isMeWinner ? 'win' : 'lose'}`;
    banner.innerHTML = message;

    setTimeout(() => {
      document.querySelector('#battle-modal').hidden = true;
      state.activeBattle = null;
      if (isMeLoser) triggerOutCooldown(15);
    }, 2800);
  } else {
    banner.className = 'battle-result-banner draw';
    banner.innerHTML = `<h3>HÒA / CẢ HAI BÊN ĐỀU CHƯA ĐÚNG!</h3><p>Cả hai người chơi đều bị OUT 15s!</p>`;
    setTimeout(() => {
      document.querySelector('#battle-modal').hidden = true;
      state.activeBattle = null;
      triggerOutCooldown(15);
    }, 2500);
  }
}

// -------------------------------------------------------------
// 15S OUT COOLDOWN OVERLAY
// -------------------------------------------------------------
function triggerOutCooldown(seconds = 15) {
  const overlay = document.querySelector('#out-overlay');
  const secondsEl = document.querySelector('#out-seconds');
  let remaining = seconds;

  overlay.hidden = false;
  secondsEl.textContent = `${String(remaining).padStart(2, '0')}s`;

  clearInterval(cooldownInterval);
  cooldownInterval = setInterval(() => {
    remaining -= 1;
    if (remaining <= 0) {
      clearInterval(cooldownInterval);
      cooldownInterval = null;
      overlay.hidden = true;
      tell('⚡ Bạn đã hồi phục! Sẵn sàng chiến đấu tiếp!');
    } else {
      secondsEl.textContent = `${String(remaining).padStart(2, '0')}s`;
    }
  }, 1000);
}

// -------------------------------------------------------------
// PODIUM & RESULTS RENDERING
// -------------------------------------------------------------
function renderResults(game) {
  const podium = document.querySelector('#podium-container');
  const resultsList = document.querySelector('#results-list');
  const sorted = [...game.leaderboard].sort((a, b) => b.territoryCount - a.territoryCount || b.Score - a.Score);

  const top1 = sorted[0];
  const top2 = sorted[1];
  const top3 = sorted[2];

  podium.innerHTML = `
    <div class="podium-stage">
      ${top2 ? `
        <div class="podium-step rank-2" style="--team-color:${top2.Color}">
          <div class="podium-crown">🥈</div>
          <div class="podium-avatar">🛡️</div>
          <strong class="podium-name">${escapeHtml(top2.TeamName)}</strong>
          <span class="podium-score">${top2.territoryCount} ô đất</span>
          <div class="podium-pillar pillar-2">2</div>
        </div>
      ` : ''}
      ${top1 ? `
        <div class="podium-step rank-1" style="--team-color:${top1.Color}">
          <div class="podium-crown gold-crown">👑 1ST</div>
          <div class="podium-avatar">⚔️</div>
          <strong class="podium-name">${escapeHtml(top1.TeamName)}</strong>
          <span class="podium-score">${top1.territoryCount} ô đất</span>
          <div class="podium-pillar pillar-1">1</div>
        </div>
      ` : ''}
      ${top3 ? `
        <div class="podium-step rank-3" style="--team-color:${top3.Color}">
          <div class="podium-crown">🥉</div>
          <div class="podium-avatar">🏹</div>
          <strong class="podium-name">${escapeHtml(top3.TeamName)}</strong>
          <span class="podium-score">${top3.territoryCount} ô đất</span>
          <div class="podium-pillar pillar-3">3</div>
        </div>
      ` : ''}
    </div>
  `;

  resultsList.innerHTML = sorted.map((team, index) => `
    <li>
      <div class="rank-row">
        <strong style="color:${team.Color}">${index + 1}. ${escapeHtml(team.TeamName)}</strong>
        <span><strong>${team.territoryCount} ô</strong> (${team.Score} điểm)</span>
      </div>
      <span class="rank-meta">Thành: ${team.castleHp}/10 · ${team.status === 'ELIMINATED' ? 'Đã bị loại' : 'Còn sống sót'}</span>
    </li>
  `).join('');

  showScreen('results-screen');
}

// -------------------------------------------------------------
// EVENT LISTENERS & SOCKET SUBSCRIPTIONS
// -------------------------------------------------------------
document.querySelectorAll('[data-open-screen]').forEach((button) => button.addEventListener('click', () => showScreen(button.dataset.openScreen)));
document.querySelectorAll('[data-route]').forEach((button) => button.addEventListener('click', () => requireLogin(button.dataset.route)));
document.querySelector('#profile-button').addEventListener('click', () => {
  const menu = document.querySelector('#profile-menu');
  menu.hidden = !menu.hidden;
});
document.querySelector('#auth-close').addEventListener('click', closeAuth);
document.querySelector('#auth-modal').addEventListener('click', (e) => { if (e.target.id === 'auth-modal') closeAuth(); });
document.querySelector('#auth-toggle').addEventListener('click', () => {
  authMode = authMode === 'login' ? 'register' : 'login';
  openAuth(authReturnScreen);
});

// Quick Join from Home Banner
document.querySelector('#quick-join-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = new FormData(e.currentTarget);
  const roomCode = String(form.get('roomCode') || '').trim();
  const username = String(form.get('username') || '').trim();

  if (!state.account || state.account.Username !== username) {
    // Attempt login or register with default password
    let auth = await emit('auth:login', { username, password: '123' });
    if (!auth) {
      auth = await emit('auth:register', { username, password: '123' });
    }
    if (auth) {
      saveAuthState(auth);
      renderProfile();
    } else {
      tell('Không thể xác thực nickname.', true);
      return;
    }
  }

  const result = await emit('room:join', { roomCode });
  if (result) {
    state.playerId = result.player.PlayerId;
    state.isHost = result.isHost;
    applyRoomState(result.state);
  }
});

document.querySelector('#auth-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const auth = await emit(authMode === 'register' ? 'auth:register' : 'auth:login', {
    username: form.get('username'),
    password: form.get('password')
  });
  if (!auth) return;
  saveAuthState(auth);
  renderProfile();
  document.querySelector('#auth-modal').hidden = true;
  const next = authReturnScreen;
  authReturnScreen = null;
  event.currentTarget.reset();
  if (next) showScreen(next);
  tell(`Chào ${auth.account.Username}!`);
});

document.querySelector('#create-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!state.account) return requireLogin('create-screen');
  const form = new FormData(event.currentTarget);
  const result = await emit('room:create', {
    roomName: form.get('roomName'),
    durationMinutes: Number(form.get('durationMinutes')),
    maxPlayers: form.get('maxPlayers'),
    requiredCorrectAnswers: Number(form.get('requiredCorrectAnswers')),
    questions: String(form.get('questions') || '').split('\n').filter(Boolean)
  });
  if (result) {
    state.playerId = result.player.PlayerId;
    state.isHost = true;
    applyRoomState(result.state);
    tell(`Đã tạo phòng. Mã phòng: ${result.room.RoomCode}`);
  }
});

document.querySelector('#join-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!state.account) return requireLogin('join-screen');
  const form = new FormData(event.currentTarget);
  const result = await emit('room:join', { roomCode: form.get('roomCode') });
  if (result) {
    state.playerId = result.player.PlayerId;
    state.isHost = result.isHost;
    applyRoomState(result.state);
  }
});

document.querySelector('#ready-button').addEventListener('click', async () => {
  const result = await emit('player:ready', { ready: !state.ready });
  if (result) state.ready = !state.ready;
});

document.querySelector('#start-button').addEventListener('click', async () => {
  const result = await emit('game:start');
  if (result) renderGame(result);
});

socket.on('connect', () => {
  connectionStatus.textContent = 'Máy chủ đã kết nối';
  connectionStatus.classList.add('connected');
  if (state.room?.RoomCode) {
    emit('room:state').then((res) => {
      if (res) applyRoomState(res);
    });
  }
});

socket.on('disconnect', () => {
  connectionStatus.textContent = 'Mất kết nối máy chủ';
  connectionStatus.classList.remove('connected');
});

socket.on('connect_error', () => {
  connectionStatus.textContent = 'Đang thử kết nối lại…';
  connectionStatus.classList.remove('connected');
});


socket.on('auth:session', ({ account }) => {
  if (account) {
    state.account = account;
    renderProfile();
    return;
  }
  if (state.account) {
    clearAuthState();
    renderProfile();
    tell('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.', true);
  }
});

socket.on('room:state', applyRoomState);
socket.on('room:playerJoined', (player) => tell(`${player.PlayerName} đã tham gia phòng.`));
socket.on('room:playerLeft', () => tell('Một người chơi đã rời phòng.'));

socket.on('game:start', renderGame);
socket.on('game:state', renderGame);
socket.on('territory:updated', renderGame);
socket.on('territory:captureProgress', (result) => {
  if (result?.state) renderGame(result.state);
  else renderGame(result);
});
socket.on('territory:captured', (result) => {
  tell('🚩 Một vùng đất mới đã được chiếm!');
  if (result?.state) renderGame(result.state);
});

socket.on('battle:matched', render1v1Battle);
socket.on('battle:started', render1v1Battle);
socket.on('battle:playerAnswered', ({ playerId }) => {
  if (state.activeBattle) {
    const isP1 = state.activeBattle.player1.playerId === playerId;
    const el = document.querySelector(isP1 ? '#battle-p1-status' : '#battle-p2-status');
    if (el) el.textContent = '✓ Đã trả lời';
  }
});
socket.on('battle:result', handle1v1BattleResult);

socket.on('player:out', ({ cooldownSeconds }) => {
  triggerOutCooldown(cooldownSeconds || 15);
});
socket.on('room:playerOut', ({ playerName, cooldownSeconds }) => {
  tell(`⚠️ Người chơi ${playerName} bị OUT trong ${cooldownSeconds || 15}s.`);
});

socket.on('castle:damaged', (result) => renderGame(result.state));
socket.on('castle:destroyed', (result) => {
  tell('💥 Một thành trì đã bị san phẳng!');
  renderGame(result.state);
});
socket.on('team:eliminated', () => {
  tell('☠️ Một đội đã bị loại khỏi chiến trường!');
});

socket.on('game:timer', ({ remainingTime }) => {
  const timerEl = document.querySelector('#timer-value');
  if (timerEl) timerEl.textContent = formatTime(remainingTime);
});
socket.on('game:end', renderResults);

renderProfile();
