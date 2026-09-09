function loadStoredAuth() {
  try { return JSON.parse(sessionStorage.getItem('philosophy-war-auth') || 'null'); } catch { return null; }
}
const storedAuth = loadStoredAuth();
const socket = io({ auth: { token: storedAuth?.authToken } });
const screens = [...document.querySelectorAll('.screen')];
const notice = document.querySelector('#notice');
const connectionStatus = document.querySelector('#connection-status');
const state = { room: null, teams: [], players: [], game: null, playerId: null, isHost: false, ready: false, selected: null, account: storedAuth?.account || null };
let authMode = 'login';
let authReturnScreen = null;

function showScreen(id) { screens.forEach((screen) => { screen.hidden = screen.id !== id; }); }
function tell(message, isError = false) { notice.textContent = message; notice.className = `notice${isError ? ' error' : ''}`; notice.hidden = false; clearTimeout(tell.timer); tell.timer = setTimeout(() => { notice.hidden = true; }, 4200); }
function clearAuthState() { sessionStorage.removeItem('philosophy-war-auth'); socket.auth = {}; state.account = null; state.playerId = null; state.isHost = false; }
function saveAuthState(auth) { state.account = auth.account; socket.auth = { token: auth.authToken }; sessionStorage.setItem('philosophy-war-auth', JSON.stringify(auth)); }
function emit(eventName, data = {}) { return new Promise((resolve) => socket.emit(eventName, data, (response) => { if (!response?.ok) { if (response?.error === 'Vui lòng đăng nhập trước.') { clearAuthState(); renderProfile(); } tell(response?.error || 'Action failed.', true); resolve(null); return; } resolve(response.data); })); }
function teamById(id) { return state.teams.find((team) => team.TeamId === id); }
function teamColor(id) { return teamById(id)?.Color || '#657080'; }
function escapeHtml(value) { const node = document.createElement('span'); node.textContent = value || ''; return node.innerHTML; }
function formatTime(seconds) { return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`; }
function myPlayer() { return state.players.find((player) => player.PlayerId === state.playerId); }
function renderProfile() {
  const button = document.querySelector('#profile-button'); const menu = document.querySelector('#profile-menu');
  button.textContent = state.account ? `👤 ${state.account.Username}` : '👤 Tài khoản';
  menu.innerHTML = state.account ? `<p>Đăng nhập: <strong>${escapeHtml(state.account.Username)}</strong></p><button data-profile-action="logout">Đăng xuất</button>` : '<button data-profile-action="login">Đăng nhập</button><button data-profile-action="register">Đăng ký tài khoản</button>';
  menu.querySelectorAll('[data-profile-action]').forEach((item) => item.addEventListener('click', () => {
    const action = item.dataset.profileAction;
    if (action === 'logout') { socket.emit('auth:logout', () => {}); clearAuthState(); menu.hidden = true; renderProfile(); tell('Đã đăng xuất.'); return; }
    authMode = action; openAuth();
  }));
}
function openAuth(returnScreen = null) {
  authReturnScreen = returnScreen; const modal = document.querySelector('#auth-modal');
  document.querySelector('#auth-title').textContent = authMode === 'register' ? 'Đăng ký tài khoản' : 'Đăng nhập';
  document.querySelector('#auth-submit').textContent = authMode === 'register' ? 'Tạo tài khoản' : 'Đăng nhập';
  document.querySelector('#auth-toggle').textContent = authMode === 'register' ? 'Đã có tài khoản? Đăng nhập' : 'Chưa có tài khoản? Đăng ký';
  modal.hidden = false; document.querySelector('#auth-form [name="username"]').focus();
}
function closeAuth() { document.querySelector('#auth-modal').hidden = true; authReturnScreen = null; }
function requireLogin(screenId) { if (!state.account) { authMode = 'login'; openAuth(screenId); return; } showScreen(screenId); }

function applyRoomState(payload) {
  state.room = payload.room; state.teams = payload.teams; state.players = payload.players;
  if (state.room.Status === 'RUNNING') return;
  renderLobby(); showScreen('lobby-screen');
}

function renderLobby() {
  document.querySelector('#room-code').textContent = state.room.RoomCode;
  document.querySelector('#player-count').textContent = `${state.players.length} players in room`;
  document.querySelector('#lobby-note').textContent = `${state.room.RoomName || 'Phòng chờ'} · 5 đội · ${Math.round(state.room.DurationSeconds / 60)} phút · cần ${state.room.RequiredCorrectAnswers} câu đúng để chiếm đất${state.room.MaxPlayers ? ` · tối đa ${state.room.MaxPlayers} người` : ''}`;
  const readyIds = new Set(state.room.readyPlayerIds || []);
  document.querySelector('#ready-button').textContent = state.ready ? 'Not ready' : 'Ready';
  const grid = document.querySelector('#teams-grid');
  grid.innerHTML = state.teams.map((team) => {
    const members = state.players.filter((player) => player.TeamId === team.TeamId);
    const isMyTeam = members.some((player) => player.PlayerId === state.playerId);
    const membersHtml = members.length ? members.map((player) => `<li><span>${escapeHtml(player.PlayerName)}${player.PlayerId === state.playerId ? ' (you)' : ''}</span>${state.isHost && player.PlayerId !== state.playerId ? `<button class="host-kick" data-kick-player="${player.PlayerId}">Xóa</button>` : `<span class="player-state">${readyIds.has(player.PlayerId) ? 'ready' : 'waiting'}</span>`}</li>`).join('') : '<li class="empty-team">No players yet</li>';
    return `<article class="team-card" style="--team-color:${team.Color}"><div class="team-card-heading"><h3>${escapeHtml(team.TeamName)}</h3><span class="team-count">${members.length} players</span></div><button class="team-choice ${isMyTeam ? 'selected' : ''}" data-team-id="${team.TeamId}" type="button">${isMyTeam ? 'Your team' : 'Choose this team'}</button><ul>${membersHtml}</ul></article>`;
  }).join('');
  grid.querySelectorAll('[data-team-id]').forEach((button) => button.addEventListener('click', async () => { await emit('room:chooseTeam', { teamId: Number(button.dataset.teamId) }); }));
  grid.querySelectorAll('[data-kick-player]').forEach((button) => button.addEventListener('click', async () => { if (confirm('Xóa người chơi này khỏi phòng?')) await emit('room:kickPlayer', { playerId: Number(button.dataset.kickPlayer) }); }));
  document.querySelector('#start-button').hidden = !state.isHost;
}

function hexPoints(row, column) {
  const x = 105 + column * 152 + (row % 2 ? 76 : 0); const y = 88 + row * 112;
  return `${x},${y - 62} ${x + 67},${y - 31} ${x + 67},${y + 31} ${x},${y + 62} ${x - 67},${y + 31} ${x - 67},${y - 31}`;
}

function renderMap(game) {
  const map = document.querySelector('#territory-map');
  const regions = game.territories.map((territory) => {
    const ownerColor = teamColor(territory.OwnerTeamId); const captureColor = teamColor(territory.CapturingTeamId);
    const progressWidth = Math.round((territory.CaptureProgress / territory.RequiredProgress) * 100);
    const centerX = 105 + territory.ColumnIndex * 152 + (territory.RowIndex % 2 ? 76 : 0); const centerY = 88 + territory.RowIndex * 112;
    return `<g class="map-territory ${state.selected?.territory?.TerritoryId === territory.TerritoryId ? 'is-selected' : ''}" data-territory-id="${territory.TerritoryId}"><polygon points="${hexPoints(territory.RowIndex, territory.ColumnIndex)}" fill="${ownerColor}" /><text x="${centerX}" y="${centerY - 5}" text-anchor="middle">${escapeHtml(territory.TerritoryName)}</text>${territory.IsCastle ? `<text class="castle-mark" x="${centerX}" y="${centerY + 19}" text-anchor="middle">${territory.IsDestroyed ? 'DESTROYED' : `CASTLE ${territory.CastleHp}/10`}</text>` : ''}${territory.CaptureProgress ? `<rect class="capture-meter-bg" x="${centerX - 41}" y="${centerY + 35}" width="82" height="6"/><rect class="capture-meter" fill="${captureColor}" x="${centerX - 41}" y="${centerY + 35}" width="${82 * progressWidth / 100}" height="6"/>` : ''}</g>`;
  }).join('');
  map.innerHTML = `<svg viewBox="0 0 1050 650" role="img" aria-label="Territory strategy map"><defs><filter id="shadow"><feDropShadow dx="0" dy="4" stdDeviation="4" flood-opacity=".35" /></filter></defs><rect width="1050" height="650" rx="28" class="map-background" />${regions}</svg>`;
  map.querySelectorAll('[data-territory-id]').forEach((region) => region.addEventListener('click', async () => { const selection = await emit('territory:selected', { territoryId: Number(region.dataset.territoryId) }); if (selection) { state.selected = selection; renderMap(game); renderTerritoryPanel(); } }));
}

function renderTerritoryPanel() {
  const panel = document.querySelector('#territory-panel'); const selection = state.selected;
  if (!selection) { panel.innerHTML = '<h3>Territory details</h3><p>Select a territory to inspect it.</p>'; return; }
  const territory = selection.territory; const owner = selection.owner; const currentTeam = myPlayer()?.TeamId;
  const status = territory.IsCastle ? `Castle HP: ${territory.CastleHp}/10` : `Capture: ${territory.CaptureProgress}/${territory.RequiredProgress}`;
  const contest = state.game?.currentBattle?.territoryId === territory.TerritoryId ? `<p class="contest-state">Contest: ${state.game.currentBattle.status}</p>` : '';
  const attack = selection.canAttack ? `<button id="attack-button" class="button button-primary">${owner ? 'Start territory contest' : 'Attack territory'}</button>` : '<button class="button button-secondary" disabled>Attack unavailable</button>';
  const dev = state.isHost ? `<div class="dev-controls"><h4>DEVELOPMENT TEST CONTROLS</h4>${!territory.IsCastle ? `<button data-dev="capture" class="button button-secondary">TEST +1 CAPTURE</button>` : `<button data-dev="damage1" class="button button-secondary">TEST DAMAGE -1 HP</button><button data-dev="damage5" class="button button-secondary">TEST DAMAGE -5 HP</button>${owner ? `<button data-dev="eliminate" class="button button-secondary">ELIMINATE THIS TEAM</button>` : ''}`}<button data-dev="reset-territory" class="button button-secondary">RESET TERRITORY</button><button data-dev="reset-game" class="button button-secondary">RESET ENTIRE GAME</button></div>` : '';
  panel.innerHTML = `<h3>${escapeHtml(territory.TerritoryName)}</h3><p class="territory-message">${escapeHtml(selection.message)}</p><dl><dt>Owner</dt><dd>${escapeHtml(owner?.TeamName || 'Neutral')}</dd><dt>Status</dt><dd>${status}</dd><dt>Adjacent</dt><dd>${selection.adjacent ? 'Yes' : 'No'}</dd></dl>${contest}${currentTeam ? attack : ''}${dev}`;
  panel.querySelector('#attack-button')?.addEventListener('click', async () => { const result = await emit('territory:attackStarted', { territoryId: territory.TerritoryId }); if (result?.state) renderGame(result.state); });
  panel.querySelector('[data-dev="capture"]')?.addEventListener('click', async () => { const result = await emit('dev:captureIncrement', { territoryId: territory.TerritoryId }); if (result) renderGame(result); });
  panel.querySelector('[data-dev="damage1"]')?.addEventListener('click', async () => { const result = await emit('dev:castleDamage', { territoryId: territory.TerritoryId, amount: 1 }); if (result?.state) renderGame(result.state); });
  panel.querySelector('[data-dev="damage5"]')?.addEventListener('click', async () => { const result = await emit('dev:castleDamage', { territoryId: territory.TerritoryId, amount: 5 }); if (result?.state) renderGame(result.state); });
  panel.querySelector('[data-dev="eliminate"]')?.addEventListener('click', async () => { const result = await emit('dev:eliminateTeam', { teamId: owner?.TeamId }); if (result?.state) renderGame(result.state); });
  panel.querySelector('[data-dev="reset-territory"]')?.addEventListener('click', async () => { const result = await emit('dev:resetTerritory', { territoryId: territory.TerritoryId }); if (result) renderGame(result); });
  panel.querySelector('[data-dev="reset-game"]')?.addEventListener('click', async () => { const result = await emit('dev:resetGame'); if (result) renderGame(result); });
}

function renderGame(game) {
  state.game = game; state.room = { RoomCode: game.roomCode, Status: game.status }; state.teams = game.teams; state.players = game.players;
  document.querySelector('#game-room-label').textContent = `Room ${game.roomCode}`; document.querySelector('#timer-value').textContent = formatTime(game.remainingTime);
  renderMap(game); renderTerritoryPanel();
  document.querySelector('#leaderboard-list').innerHTML = game.leaderboard.map((team, index) => `<li><div class="rank-row"><strong style="color:${team.Color}">${index + 1}. ${escapeHtml(team.TeamName)}</strong><span>${team.territoryCount} land</span></div><span class="rank-meta">Castle ${team.castleHp}/10 · ${team.status === 'ELIMINATED' ? 'ELIMINATED' : 'ACTIVE'}</span></li>`).join('');
  showScreen('game-screen');
}
function renderResults(game) { document.querySelector('#results-list').innerHTML = game.leaderboard.map((team, index) => `<li>${index + 1}. <strong>${escapeHtml(team.TeamName)}</strong> — ${team.territoryCount} territories</li>`).join(''); showScreen('results-screen'); }

document.querySelectorAll('[data-open-screen]').forEach((button) => button.addEventListener('click', () => showScreen(button.dataset.openScreen)));
document.querySelectorAll('[data-route]').forEach((button) => button.addEventListener('click', () => requireLogin(button.dataset.route)));
document.querySelector('#profile-button').addEventListener('click', () => { const menu = document.querySelector('#profile-menu'); menu.hidden = !menu.hidden; });
document.querySelector('#auth-close').addEventListener('click', closeAuth);
document.querySelector('#auth-modal').addEventListener('click', (event) => { if (event.target.id === 'auth-modal') closeAuth(); });
document.querySelector('#auth-toggle').addEventListener('click', () => { authMode = authMode === 'login' ? 'register' : 'login'; openAuth(authReturnScreen); });
document.querySelector('#auth-form').addEventListener('submit', async (event) => { event.preventDefault(); const form = new FormData(event.currentTarget); const auth = await emit(authMode === 'register' ? 'auth:register' : 'auth:login', { username: form.get('username'), password: form.get('password') }); if (!auth) return; saveAuthState(auth); renderProfile(); document.querySelector('#auth-modal').hidden = true; const next = authReturnScreen; authReturnScreen = null; event.currentTarget.reset(); if (next) showScreen(next); tell(`Chào ${auth.account.Username}!`); });
document.querySelector('#create-form').addEventListener('submit', async (event) => {
  event.preventDefault(); if (!state.account) return requireLogin('create-screen'); const form = new FormData(event.currentTarget);
  const result = await emit('room:create', { roomName: form.get('roomName'), durationMinutes: Number(form.get('durationMinutes')), maxPlayers: form.get('maxPlayers'), requiredCorrectAnswers: Number(form.get('requiredCorrectAnswers')), questions: String(form.get('questions') || '').split('\n') });
  if (result) { state.playerId = result.player.PlayerId; state.isHost = true; applyRoomState(result.state); tell(`Đã tạo phòng. Mã phòng: ${result.room.RoomCode}`); }
});
document.querySelector('#join-form').addEventListener('submit', async (event) => {
  event.preventDefault(); if (!state.account) return requireLogin('join-screen'); const form = new FormData(event.currentTarget);
  const result = await emit('room:join', { roomCode: form.get('roomCode') });
  if (result) { state.playerId = result.player.PlayerId; state.isHost = result.isHost; applyRoomState(result.state); }
});
document.querySelector('#ready-button').addEventListener('click', async () => { const result = await emit('player:ready', { ready: !state.ready }); if (result) state.ready = !state.ready; });
document.querySelector('#start-button').addEventListener('click', async () => { const result = await emit('game:start'); if (result) renderGame(result); });
socket.on('connect', () => { connectionStatus.textContent = 'Server connected'; connectionStatus.classList.add('connected'); }); socket.on('disconnect', () => { connectionStatus.textContent = 'Server disconnected'; connectionStatus.classList.remove('connected'); }); socket.on('connect_error', () => { connectionStatus.textContent = 'Unable to connect'; });
socket.on('auth:session', ({ account }) => { if (account) { state.account = account; renderProfile(); return; } if (state.account) { clearAuthState(); renderProfile(); tell('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.', true); } });
socket.on('room:state', applyRoomState); socket.on('room:playerJoined', (player) => tell(`${player.PlayerName} joined.`)); socket.on('room:playerLeft', () => tell('A player left.'));
socket.on('game:start', renderGame); socket.on('game:state', renderGame); socket.on('territory:updated', renderGame); socket.on('territory:captureProgress', renderGame); socket.on('castle:damaged', (result) => renderGame(result.state)); socket.on('castle:destroyed', (result) => renderGame(result.state)); socket.on('game:timer', ({ remainingTime }) => { document.querySelector('#timer-value').textContent = formatTime(remainingTime); }); socket.on('game:end', renderResults);
renderProfile();
