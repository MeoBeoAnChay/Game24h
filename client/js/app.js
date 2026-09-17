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
  if (id === 'create-screen') {
    loadRoomTemplates();
  }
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
  if (state.account) {
    const initial = state.account.Username.charAt(0).toUpperCase();
    button.innerHTML = `<span class="profile-user-badge">${initial}</span> <span>${escapeHtml(state.account.Username)}</span>`;
    menu.innerHTML = `
      <div class="profile-menu-user">
        <strong>${escapeHtml(state.account.Username)}</strong>
        <span>Tài khoản đã đăng nhập</span>
      </div>
      <button data-profile-action="forgot">🔑 Đổi mật khẩu</button>
      <button data-profile-action="logout" class="logout-btn">🚪 Đăng xuất</button>
    `;
  } else {
    button.textContent = '👤 Tài khoản';
    menu.innerHTML = `
      <button data-profile-action="login">🔐 Đăng nhập</button>
      <button data-profile-action="register">✨ Đăng ký tài khoản</button>
      <button data-profile-action="forgot">❓ Quên mật khẩu</button>
    `;
  }

  menu.querySelectorAll('[data-profile-action]').forEach((item) => item.addEventListener('click', () => {
    const action = item.dataset.profileAction;
    menu.hidden = true;
    if (action === 'logout') {
      socket.emit('auth:logout', () => {});
      clearAuthState();
      renderProfile();
      tell('Đã đăng xuất thành công.');
      showScreen('home-screen');
      return;
    }
    setAuthMode(action);
    openAuth();
  }));
}

function setAuthMode(mode) {
  authMode = mode;
  const tabLogin = document.querySelector('#auth-tab-login');
  const tabRegister = document.querySelector('#auth-tab-register');
  const tabForgot = document.querySelector('#auth-tab-forgot');
  const title = document.querySelector('#auth-title');
  const desc = document.querySelector('#auth-desc');
  const submit = document.querySelector('#auth-submit');
  const toggle = document.querySelector('#auth-toggle');
  const passLabel = document.querySelector('#auth-password-label');
  const newPassLabel = document.querySelector('#auth-new-password-label');
  const actionsRow = document.querySelector('#auth-actions-row');

  tabLogin?.classList.toggle('active', mode === 'login');
  tabRegister?.classList.toggle('active', mode === 'register');
  tabForgot?.classList.toggle('active', mode === 'forgot');

  if (mode === 'register') {
    if (title) title.textContent = 'Tạo tài khoản mới';
    if (desc) desc.textContent = 'Đăng ký tài khoản để tham gia các giải đấu triết học';
    if (submit) submit.textContent = 'Tạo tài khoản';
    if (toggle) toggle.textContent = 'Đã có tài khoản? Đăng nhập ngay';
    if (passLabel) {
      passLabel.hidden = false;
      passLabel.querySelector('input').required = true;
    }
    if (newPassLabel) {
      newPassLabel.hidden = true;
      newPassLabel.querySelector('input').required = false;
    }
    if (actionsRow) actionsRow.hidden = true;
  } else if (mode === 'forgot') {
    if (title) title.textContent = 'Khôi phục mật khẩu';
    if (desc) desc.textContent = 'Nhập tên tài khoản và mật khẩu mới để đặt lại';
    if (submit) submit.textContent = 'Đặt lại mật khẩu & Đăng nhập';
    if (toggle) toggle.textContent = 'Đã nhớ mật khẩu? Đăng nhập ngay';
    if (passLabel) {
      passLabel.hidden = true;
      passLabel.querySelector('input').required = false;
    }
    if (newPassLabel) {
      newPassLabel.hidden = false;
      newPassLabel.querySelector('input').required = true;
    }
    if (actionsRow) actionsRow.hidden = true;
  } else {
    if (title) title.textContent = 'Đăng nhập';
    if (desc) desc.textContent = 'Đăng nhập để lưu tiến độ và tham gia các trận chiến';
    if (submit) submit.textContent = 'Đăng nhập';
    if (toggle) toggle.textContent = 'Chưa có tài khoản? Đăng ký ngay';
    if (passLabel) {
      passLabel.hidden = false;
      passLabel.querySelector('input').required = true;
    }
    if (newPassLabel) {
      newPassLabel.hidden = true;
      newPassLabel.querySelector('input').required = false;
    }
    if (actionsRow) actionsRow.hidden = false;
  }
}

function openAuth(returnScreen = null, mode = null) {
  authReturnScreen = returnScreen;
  if (mode) setAuthMode(mode);
  else setAuthMode(authMode || 'login');
  const modal = document.querySelector('#auth-modal');
  modal.hidden = false;
  document.querySelector('#auth-form [name="username"]')?.focus();
}

function closeAuth() {
  document.querySelector('#auth-modal').hidden = true;
  authReturnScreen = null;
}

function requireLogin(screenId) {
  if (!state.account) {
    openAuth(screenId, 'login');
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
  const isMeReady = readyIds.has(state.playerId);
  state.ready = isMeReady;
  document.querySelector('#ready-button').textContent = isMeReady ? '✓ Hủy sẵn sàng' : 'Tôi đã sẵn sàng';
  document.querySelector('#ready-button').className = isMeReady ? 'button button-primary' : 'button button-secondary';
  
  const grid = document.querySelector('#teams-grid');
  grid.innerHTML = state.teams.map((team) => {
    const members = state.players.filter((player) => player.TeamId === team.TeamId);
    const isMyTeam = members.some((player) => player.PlayerId === state.playerId);
    const membersHtml = members.length
      ? members.map((player) => `<li><span>${escapeHtml(player.PlayerName)}${player.PlayerId === state.playerId ? ' (Bạn)' : ''}</span>${state.isHost && player.PlayerId !== state.playerId ? `<button class="host-kick" data-kick-player="${player.PlayerId}">Xóa</button>` : `<span class="player-state ${readyIds.has(player.PlayerId) ? 'is-ready' : ''}">${readyIds.has(player.PlayerId) ? '✓ Sẵn sàng' : 'Chờ...'}</span>`}</li>`).join('')
      : '<li class="empty-team">Chưa có ai tham gia</li>';

    return `
      <article class="team-card" style="--team-color:${team.Color}">
        <div class="team-card-heading">
          <div class="team-title-row">
            <h3 style="color:${teamColor(team.TeamId)}">${escapeHtml(team.TeamName)}</h3>
            ${state.isHost ? `<button class="team-rename-btn" type="button" data-rename-team="${team.TeamId}" data-team-name="${escapeHtml(team.TeamName)}" title="Host: Đổi tên đội">✏️</button>` : ''}
          </div>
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

  grid.querySelectorAll('[data-rename-team]').forEach((button) => button.addEventListener('click', async (e) => {
    e.stopPropagation();
    const teamId = Number(button.dataset.renameTeam);
    const currentName = button.dataset.teamName;
    const newName = prompt(`Host: Đổi tên cho "${currentName}":`, currentName);
    if (newName && newName.trim() && newName.trim() !== currentName) {
      const res = await emit('team:rename', { teamId, newName: newName.trim() });
      if (res) tell(`Đã đổi tên đội thành "${newName.trim()}".`);
    }
  }));

  grid.querySelectorAll('[data-kick-player]').forEach((button) => button.addEventListener('click', async () => {
    if (confirm('Xóa người chơi này khỏi phòng?')) {
      await emit('room:kickPlayer', { playerId: Number(button.dataset.kickPlayer) });
    }
  }));

  // Strict Start Game validation for Host:
  // All players must choose a team, and ALL players must be ready!
  const startBtn = document.querySelector('#start-button');
  startBtn.hidden = !state.isHost;
  if (state.isHost) {
    const total = state.players.length;
    const readyCount = state.players.filter((p) => readyIds.has(p.PlayerId)).length;
    const allHaveTeam = total > 0 && state.players.every((p) => p.TeamId);
    const allReady = total > 0 && readyCount === total && allHaveTeam;

    startBtn.disabled = !allReady;
    if (!allHaveTeam) {
      startBtn.textContent = '⏳ Chờ người chơi chọn đội...';
    } else if (!allReady) {
      startBtn.textContent = `⏳ Chờ người chơi sẵn sàng (${readyCount}/${total})`;
    } else {
      startBtn.textContent = '⚔️ Bắt đầu trận đấu';
    }
  }
}

// -------------------------------------------------------------
// MAP & GAMEPLAY RENDERING
// -------------------------------------------------------------
// -------------------------------------------------------------
// -------------------------------------------------------------
// CONTIGUOUS HEXAGONAL MAP RENDERING (ZERO-GAP TILING)
// -------------------------------------------------------------
function getHexTile(territory) {
  const row = Number(territory.RowIndex);
  const column = Number(territory.ColumnIndex);
  const R = 62;
  const W = Math.sqrt(3) * R; // 107.386
  const dx = W;
  const dy = 1.5 * R; // 93
  const startX = 75;
  const startY = 65;

  const cx = startX + column * dx + (row % 2) * (dx / 2);
  const cy = startY + row * dy;

  const points = Array.from({ length: 6 }, (_, index) => {
    const angle = (Math.PI / 180) * (30 + index * 60);
    return {
      x: +(cx + R * Math.cos(angle)).toFixed(1),
      y: +(cy + R * Math.sin(angle)).toFixed(1)
    };
  });

  return { centroid: { x: cx, y: cy }, points };
}

function teamColor(id) {
  const team = teamById(id);
  if (!team) return '#94a3b8';
  const colorMap = {
    red: '#ef4444',
    blue: '#3b82f6',
    green: '#10b981',
    yellow: '#f59e0b',
    purple: '#8b5cf6'
  };
  return colorMap[team.Color] || team.Color || '#94a3b8';
}

function teamFillColor(id) {
  const team = teamById(id);
  if (!team) return '#ffffff';
  const colorMap = {
    red: '#fee2e2',
    blue: '#dbeafe',
    green: '#d1fae5',
    yellow: '#fef3c7',
    purple: '#ede9fe'
  };
  return colorMap[team.Color] || '#ffffff';
}

function renderTeamsSidebar(game) {
  const container = document.querySelector('#teams-summary-list');
  if (!container) return;
  const isActualHost = Boolean(state.isHost || (state.room && state.account && Number(state.room.HostAccountId) === Number(state.account.AccountId)));
  
  container.innerHTML = game.teams.map((team) => {
    const territoryCount = game.territories.filter((t) => t.OwnerTeamId === team.TeamId).length;
    const castle = game.territories.find((t) => t.IsCastle && t.InitialOwnerTeamId === team.TeamId);
    const members = game.players.filter((p) => p.TeamId === team.TeamId);
    const isMyTeam = members.some((p) => p.PlayerId === state.playerId);

    return `
      <div class="team-summary-item ${team.IsEliminated ? 'is-eliminated' : ''} ${isMyTeam ? 'is-my-team' : ''}" style="--team-color:${teamColor(team.TeamId)}">
        <div class="team-summary-header">
          <span class="team-badge" style="background:${teamColor(team.TeamId)}"></span>
          <strong>${escapeHtml(team.TeamName)}${isMyTeam ? ' (Đội bạn)' : ''}</strong>
          ${isActualHost ? `<button class="team-rename-btn" type="button" data-rename-team="${team.TeamId}" data-team-name="${escapeHtml(team.TeamName)}" title="Host: Đổi tên đội">✏️</button>` : ''}
          <span class="team-summary-count">${territoryCount} ô</span>
        </div>
        <div class="team-summary-meta">
          <span>🏰 Thành: ${castle ? `${castle.CastleHp}/10` : '0/10'}</span>
          <span>👥 ${members.length} người</span>
        </div>
      </div>
    `;
  }).join('');

  if (isActualHost) {
    container.querySelectorAll('[data-rename-team]').forEach((button) => button.addEventListener('click', async (e) => {
      e.stopPropagation();
      const teamId = Number(button.dataset.renameTeam);
      const currentName = button.dataset.teamName;
      const newName = prompt(`Host: Đổi tên cho "${currentName}":`, currentName);
      if (newName && newName.trim() && newName.trim() !== currentName) {
        const res = await emit('team:rename', { teamId, newName: newName.trim() });
        if (res) tell(`Đã đổi tên đội thành "${newName.trim()}".`);
      }
    }));
  }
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

  // Render Contiguous Zero-Gap Hexagonal Cells (Modern Light Strategy)
  const regions = game.territories.map((territory) => {
    const tile = getHexTile(territory);
    const isMyTeam = territory.OwnerTeamId === myTeamId;
    const isSelected = state.selected?.territory?.TerritoryId === territory.TerritoryId;
    const isContested = territory.CapturingTeamId && territory.CaptureProgress > 0;

    let fillColor = '#ffffff';
    let fillOpacity = '1';
    let strokeColor = '#cbd5e1';
    let strokeWidth = '2';

    if (territory.OwnerTeamId) {
      fillColor = teamFillColor(territory.OwnerTeamId);
      fillOpacity = '1';
      strokeColor = teamColor(territory.OwnerTeamId);
      strokeWidth = '2.8';
    }

    const polyString = tile.points.map((p) => `${p.x},${p.y}`).join(' ');
    const cx = tile.centroid.x;
    const cy = tile.centroid.y;

    if (isSelected) {
      strokeColor = '#2563eb';
      strokeWidth = '4.5';
    } else if (isMyTeam) {
      strokeColor = '#10b981';
      strokeWidth = '3.5';
    } else if (territory.IsCastle) {
      strokeColor = teamColor(territory.OwnerTeamId);
      strokeWidth = '3.5';
    }

    let insideContent = '';
    if (territory.IsCastle) {
      const hpText = territory.IsDestroyed ? '💥 ĐÃ HẠ' : `${territory.CastleHp}/10 HP`;
      insideContent = `
        <text class="tile-icon castle" x="${cx}" y="${cy + 2}" text-anchor="middle">🏰</text>
        <text class="tile-badge ${territory.IsDestroyed ? 'destroyed' : 'castle-hp'}" x="${cx}" y="${cy + 22}" text-anchor="middle">${hpText}</text>
      `;
    } else if (territory.CaptureProgress > 0) {
      insideContent = `
        <text class="tile-badge progress" x="${cx}" y="${cy + 5}" text-anchor="middle">⚔️ ${territory.CaptureProgress}/${territory.RequiredProgress}</text>
      `;
    }

    return `
      <g class="map-territory ${isSelected ? 'is-selected' : ''} ${isContested ? 'is-contested' : ''} ${territory.IsCastle ? 'is-castle' : ''}" data-territory-id="${territory.TerritoryId}">
        <polygon points="${polyString}" fill="${fillColor}" fill-opacity="${fillOpacity}" stroke="${strokeColor}" stroke-width="${strokeWidth}" stroke-linejoin="round" />
        ${insideContent}
      </g>
    `;
  }).join('');

  map.innerHTML = `
    <svg viewBox="0 0 750 510" role="img" aria-label="Bản đồ chiến trường lục giác">
      <defs>
        <radialGradient id="map-light-canvas" cx="50%" cy="50%" r="70%">
          <stop offset="0%" stop-color="#ffffff" />
          <stop offset="100%" stop-color="#f1f5f9" />
        </radialGradient>
      </defs>
      <rect width="750" height="510" rx="14" fill="url(#map-light-canvas)" stroke="#e2e8f0" stroke-width="1.5" />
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
    if (territory.IsCastle && owner && owner.TeamId !== currentTeam) {
      actionButton = `<button id="attack-button" class="button button-primary button-block" style="background: linear-gradient(135deg, #dc2626, #b91c1c); border-color: #b91c1c; font-weight: 700;">🏰 CÔNG THÀNH ĐỐI PHƯƠNG (-1 HP/CÂU)</button>`;
    } else if (owner && owner.TeamId !== currentTeam) {
      actionButton = `<button id="attack-button" class="button button-primary button-block">⚔️ Tranh chấp / Đấu 1v1</button>`;
    } else {
      actionButton = `<button id="attack-button" class="button button-primary button-block">🎯 Trả lời câu hỏi chiếm đất</button>`;
    }
  } else {
    if (territory.IsCastle && owner && owner.TeamId !== currentTeam) {
      actionButton = `<button class="button button-secondary button-block" disabled>🔒 Chưa liền kề (Cần chiếm ô đất mở đường)</button>`;
    } else {
      actionButton = `<button class="button button-secondary button-block" disabled>${escapeHtml(selection.message)}</button>`;
    }
  }

  // Strict host verification: host account or isHost flag sees dev controls
  const isActualHost = Boolean(state.isHost || (state.room && state.account && Number(state.room.HostAccountId) === Number(state.account.AccountId)));
  const devControls = isActualHost ? `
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
      <dd><strong style="color:${owner ? teamColor(owner.TeamId) : '#64748b'}">${escapeHtml(owner?.TeamName || 'Đất trung lập')}</strong></dd>
      <dt>Trạng thái</dt>
      <dd>${status}</dd>
      <dt>Liền kề đội bạn</dt>
      <dd>${selection.adjacent ? '✓ Có' : '✗ Không'}</dd>
    </dl>
    ${actionButton}
    ${devControls}
  `;

  panel.querySelector('#attack-button')?.addEventListener('click', async () => {
    if (territory.IsCastle && owner && owner.TeamId !== currentTeam) {
      // Direct castle assault
      await openQuizModal(territory.TerritoryId);
    } else if (owner && owner.TeamId !== currentTeam) {
      // Initiate 1v1 battle match or quiz
      await start1v1OrQuiz(territory.TerritoryId);
    } else {
      // Neutral territory cooperative capture
      await openQuizModal(territory.TerritoryId);
    }
  });

  if (isActualHost) {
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
}

function renderGame(game) {
  state.game = game;
  state.room = {
    ...(state.room || {}),
    RoomCode: game.roomCode,
    Status: game.status,
    HostAccountId: game.hostAccountId || state.room?.HostAccountId
  };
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

  const isCastle = Boolean(questionData.isCastle);
  const modal = document.querySelector('#quiz-modal');
  document.querySelector('#quiz-territory-title').textContent = isCastle ? `🏰 ${questionData.territoryName}` : questionData.territoryName;
  document.querySelector('#quiz-category-tag').textContent = isCastle ? '🏰 CÔNG THÀNH TRÌ ĐỐI PHƯƠNG' : (questionData.category || 'Triết học Mác – Lênin');
  document.querySelector('#quiz-question-text').textContent = questionData.questionText;

  const bar = document.querySelector('#quiz-progress-bar');
  if (isCastle) {
    const hp = questionData.castleHp ?? 10;
    const pct = Math.round((hp / 10) * 100);
    bar.style.width = `${pct}%`;
    bar.style.backgroundColor = '#dc2626';
    document.querySelector('#quiz-goal-label').innerHTML = `🩸 Máu thành đối phương: <strong>${hp}/10 HP</strong> (Mỗi câu đúng -1 HP. Về 0 để san bằng và chiếm thành!)`;
  } else {
    const currentProg = questionData.currentProgress || 0;
    const reqProg = questionData.requiredProgress || 7;
    const pct = Math.round((currentProg / reqProg) * 100);
    bar.style.width = `${pct}%`;
    bar.style.backgroundColor = '';
    document.querySelector('#quiz-goal-label').textContent = `Mục tiêu: Đạt ${reqProg} câu đúng (Hiện tại: ${currentProg}/${reqProg})`;
  }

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
    if (result.isCastle || quiz.isCastle) {
      if (result.castleDestroyed) {
        feedback.innerHTML = `<strong>💥 CHIẾM THÀNH THÀNH CÔNG!</strong><br />Thành trì đối phương đã bị san phẳng hoàn toàn! Đội đối phương bị loại và thành này thuộc về bạn!`;
      } else {
        const remainingHp = result.castleHp ?? Math.max(0, (quiz.castleHp || 10) - 1);
        feedback.innerHTML = `<strong>⚔️ CÔNG THÀNH CHÍNH XÁC!</strong> -1 HP thành đối phương!<br />(Máu thành còn: <strong>${remainingHp}/10 HP</strong>)`;
      }
    } else {
      feedback.innerHTML = `<strong>✓ CHÍNH XÁC!</strong> +1 Câu đúng cho đội bạn! (${result.progress}/${result.requiredProgress})`;
    }
    
    setTimeout(() => {
      document.querySelector('#quiz-modal').hidden = true;
      state.currentQuiz = null;
      if (result.isCaptured) {
        tell(`🎉 Đội bạn đã chiếm thành công ${quiz.territoryName}!`);
      }
    }, 1400);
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

document.querySelector('#auth-tab-login')?.addEventListener('click', () => setAuthMode('login'));
document.querySelector('#auth-tab-register')?.addEventListener('click', () => setAuthMode('register'));
document.querySelector('#auth-tab-forgot')?.addEventListener('click', () => setAuthMode('forgot'));
document.querySelector('#auth-forgot-link')?.addEventListener('click', () => setAuthMode('forgot'));

document.querySelector('#auth-toggle').addEventListener('click', () => {
  if (authMode === 'login') setAuthMode('register');
  else setAuthMode('login');
});

// Quick Join from Home Banner
document.querySelector('#quick-join-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = new FormData(e.currentTarget);
  const roomCode = String(form.get('roomCode') || '').trim();
  const username = String(form.get('username') || '').trim();

  if (!state.account) {
    state.pendingJoinRoomCode = roomCode;
    openAuth(null, 'login');
    const userInput = document.querySelector('#auth-form [name="username"]');
    if (userInput) userInput.value = username;
    tell('Vui lòng đăng nhập hoặc tạo tài khoản để vào phòng thi đấu.', false);
    return;
  }

  const result = await emit('room:join', { roomCode });
  if (result) {
    state.playerId = result.player.PlayerId;
    state.isHost = Boolean(result.isHost);
    applyRoomState(result.state);
  }
});

document.querySelector('#auth-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const username = String(form.get('username') || '').trim();
  let auth = null;

  if (authMode === 'register') {
    const password = String(form.get('password') || '');
    auth = await emit('auth:register', { username, password });
  } else if (authMode === 'forgot') {
    const newPassword = String(form.get('newPassword') || '');
    auth = await emit('auth:resetPassword', { username, newPassword });
    if (auth) tell('Đặt lại mật khẩu thành công!');
  } else {
    const password = String(form.get('password') || '');
    auth = await emit('auth:login', { username, password });
  }

  if (!auth) return;
  saveAuthState(auth);
  renderProfile();
  document.querySelector('#auth-modal').hidden = true;
  event.currentTarget.reset();

  if (state.pendingJoinRoomCode) {
    const code = state.pendingJoinRoomCode;
    state.pendingJoinRoomCode = null;
    const result = await emit('room:join', { roomCode: code });
    if (result) {
      state.playerId = result.player.PlayerId;
      state.isHost = Boolean(result.isHost);
      applyRoomState(result.state);
      tell(`Chào ${auth.account.Username}! Đã vào phòng ${code}.`);
      return;
    }
  }

  const next = authReturnScreen;
  authReturnScreen = null;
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

// -------------------------------------------------------------
// ROOM TEMPLATES & PREPARED GAMES (Kahoot style)
// -------------------------------------------------------------
function switchCreateTab(tabId) {
  document.querySelectorAll('.create-tab-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tabTarget === tabId);
  });
  document.querySelectorAll('.create-tab-content').forEach((content) => {
    content.style.display = content.id === tabId ? 'block' : 'none';
  });
}

document.querySelectorAll('.create-tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => switchCreateTab(btn.dataset.tabTarget));
});

async function loadRoomTemplates() {
  const container = document.querySelector('#room-templates-list');
  const badge = document.querySelector('#template-badge');
  const quickBar = document.querySelector('#quick-templates-bar');
  const quickPills = document.querySelector('#quick-templates-pills');

  if (!container) return;
  if (!state.account) {
    container.innerHTML = '<p class="muted">Vui lòng đăng nhập tài khoản để xem các phòng đã chuẩn bị trước.</p>';
    if (badge) badge.style.display = 'none';
    if (quickBar) quickBar.style.display = 'none';
    return;
  }

  container.innerHTML = '<p class="muted">Đang tải danh sách phòng đã chuẩn bị...</p>';
  const templates = await emit('room:templates');
  if (!templates || !templates.length) {
    container.innerHTML = '<p class="muted">Chưa có phòng nào được lưu trước. Hãy tạo phòng mới để hệ thống tự động ghi nhớ cấu hình cho lần sau!</p>';
    if (badge) badge.style.display = 'none';
    if (quickBar) quickBar.style.display = 'none';
    return;
  }

  // Deduplicate templates by RoomName + DurationSeconds + RequiredCorrectAnswers + QuestionListJson
  const seen = new Set();
  const uniqueTemplates = templates.filter((t) => {
    const key = `${t.RoomName}_${t.DurationSeconds}_${t.RequiredCorrectAnswers}_${t.QuestionListJson}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  if (badge) {
    badge.textContent = uniqueTemplates.length;
    badge.style.display = uniqueTemplates.length > 0 ? 'inline-block' : 'none';
  }

  // Quick Play Bar on Tab 1
  if (quickBar && quickPills && uniqueTemplates.length > 0) {
    quickBar.style.display = 'flex';
    quickPills.innerHTML = uniqueTemplates.slice(0, 3).map((t, idx) => `
      <button type="button" class="quick-pill-btn" data-play-template="${idx}">
        ▶️ ${escapeHtml(t.RoomName)} (${Math.round((t.DurationSeconds || 600) / 60)}p)
      </button>
    `).join('');
  }

  // Full list on Tab 2
  container.innerHTML = uniqueTemplates.map((t, idx) => {
    const durationMin = Math.round((t.DurationSeconds || 600) / 60);
    let questions = [];
    try { questions = JSON.parse(t.QuestionListJson || '[]'); } catch {}
    const qCount = questions.length;
    const dateStr = t.CreatedAt ? new Date(t.CreatedAt).toLocaleDateString('vi-VN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';

    return `
      <div class="template-clean-item" data-template-index="${idx}">
        <div class="template-clean-info">
          <strong class="template-clean-title">${escapeHtml(t.RoomName)}</strong>
          <div class="template-clean-badges">
            <span>⏱️ ${durationMin} phút</span>
            <span>🎯 ${t.RequiredCorrectAnswers || 7} câu đúng/ô</span>
            <span>📝 ${qCount > 0 ? `${qCount} câu hỏi tự soạn` : '10 câu test (1+1=2)'}</span>
            ${dateStr ? `<span>📅 ${dateStr}</span>` : ''}
          </div>
        </div>
        <div class="template-clean-actions">
          <button type="button" class="button button-primary button-sm" data-play-template="${idx}">▶️ Chơi ngay</button>
          <button type="button" class="button button-secondary button-sm" data-edit-template="${idx}">✏️ Sửa</button>
          <button type="button" class="button button-danger button-sm" data-delete-template="${idx}">🗑️ Xóa</button>
        </div>
      </div>
    `;
  }).join('');

  // Quick Play handler (both on quick-pills and clean items)
  document.querySelectorAll('[data-play-template]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const idx = Number(btn.dataset.playTemplate);
      const t = uniqueTemplates[idx];
      if (!t) return;
      const originalText = btn.textContent;
      btn.disabled = true;
      btn.textContent = '⏳ Đang mở phòng...';
      let questions = [];
      try { questions = JSON.parse(t.QuestionListJson || '[]'); } catch {}
      const result = await emit('room:create', {
        roomName: t.RoomName,
        durationMinutes: Math.round((t.DurationSeconds || 600) / 60),
        maxPlayers: t.MaxPlayers,
        requiredCorrectAnswers: t.RequiredCorrectAnswers || 7,
        questions
      });
      btn.disabled = false;
      btn.textContent = originalText;
      if (result) {
        state.playerId = result.player.PlayerId;
        state.isHost = true;
        applyRoomState(result.state);
        tell(`Đã mở phòng "${t.RoomName}". Mã PIN: ${result.room.RoomCode}`);
      }
    });
  });

  // Edit Template handler
  container.querySelectorAll('[data-edit-template]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.editTemplate);
      const t = uniqueTemplates[idx];
      if (!t) return;
      const modal = document.querySelector('#edit-room-modal');
      document.querySelector('#edit-room-id').value = t.RoomId;
      document.querySelector('#edit-room-name').value = t.RoomName || '';
      document.querySelector('#edit-duration').value = Math.round((t.DurationSeconds || 600) / 60);
      document.querySelector('#edit-required-progress').value = t.RequiredCorrectAnswers || 7;
      document.querySelector('#edit-max-players').value = t.MaxPlayers || '';
      let questions = [];
      try { questions = JSON.parse(t.QuestionListJson || '[]'); } catch {}
      document.querySelector('#edit-questions').value = questions.join('\n');
      modal.hidden = false;
    });
  });

  // Delete Template handler
  container.querySelectorAll('[data-delete-template]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const idx = Number(btn.dataset.deleteTemplate);
      const t = uniqueTemplates[idx];
      if (!t) return;
      if (confirm(`Bạn có chắc chắn muốn xóa phòng "${t.RoomName}" không? Thao tác này sẽ xóa phòng khỏi danh sách chuẩn bị.`)) {
        const res = await emit('room:deleteTemplate', { roomId: t.RoomId });
        if (res) {
          tell(`Đã xóa phòng "${t.RoomName}" thành công.`);
          loadRoomTemplates();
        }
      }
    });
  });
}

// Edit room modal events
document.querySelector('#edit-room-close')?.addEventListener('click', () => {
  document.querySelector('#edit-room-modal').hidden = true;
});
document.querySelector('#edit-room-cancel-btn')?.addEventListener('click', () => {
  document.querySelector('#edit-room-modal').hidden = true;
});

document.querySelector('#edit-room-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = new FormData(e.currentTarget);
  const roomId = Number(form.get('roomId'));
  const roomName = String(form.get('roomName') || '').trim();
  const durationMinutes = Number(form.get('durationMinutes'));
  const requiredCorrectAnswers = Number(form.get('requiredCorrectAnswers'));
  const maxPlayers = form.get('maxPlayers');
  const questions = String(form.get('questions') || '').split('\n').filter(Boolean);

  const res = await emit('room:updateTemplate', {
    roomId,
    roomName,
    durationMinutes,
    requiredCorrectAnswers,
    maxPlayers,
    questions
  });
  if (res) {
    document.querySelector('#edit-room-modal').hidden = true;
    tell(`Đã cập nhật phòng "${roomName}" thành công.`);
    loadRoomTemplates();
  }
});

document.querySelector('#refresh-templates-btn')?.addEventListener('click', () => {
  loadRoomTemplates();
});

renderProfile();
