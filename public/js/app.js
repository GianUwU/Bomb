// Bomb Game Client Application
const socket = io();
const t = (key, vars) => (window.I18N ? window.I18N.t(key, vars) : key);
const tReason = (reason) => (window.I18N ? window.I18N.tReason(reason) : reason);

// Persistent guest client ID (used for skill rating, reconnect grace period & duplicate-device check)
function getOrCreateClientId() {
  let id = localStorage.getItem('bomb_client_id');
  if (!id) {
    const cookieMatch = document.cookie.match(/(?:^|;\s*)bomb_device_id=([^;]+)/);
    if (cookieMatch) {
      id = decodeURIComponent(cookieMatch[1]);
    } else if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      id = window.crypto.randomUUID();
    } else {
      id = 'c_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 12);
    }
    localStorage.setItem('bomb_client_id', id);
  }
  document.cookie = `bomb_device_id=${encodeURIComponent(id)}; path=/; max-age=31536000; SameSite=Lax`;
  return id;
}

// Application State
const state = {
  myId: null,
  clientId: getOrCreateClientId(),
  roomCode: null,
  isHost: false,
  roomState: null,
  wasDisconnected: false,
  intentionalLeave: false,
  lastReactionSentAt: 0,
  user: {
    name: localStorage.getItem('bomb_username') || `Player${Math.floor(100 + Math.random() * 900)}`,
    avatar: JSON.parse(localStorage.getItem('bomb_avatar') || 'null') || generateRandomAvatar()
  },
  audioMuted: localStorage.getItem('bomb_muted') === 'true',
  chatOpen: false,
  activeTurnRemaining: 0,
  activeTurnTotal: 10,
  localTimerInterval: null,
  pendingRoomCode: null,
  suggestionTimer: null,
  suggestionIndex: 0,
  currentSuggestions: [],
  currentSuggestionPrompt: '',
  chatUserColors: new Map(),
  isAuthenticated: false,
  lastPublicRooms: []
};

// DOM Elements
const DOM = {
  // Views
  homeView: document.getElementById('home-view'),
  roomView: document.getElementById('room-view'),
  // Nav
  navBrand: document.getElementById('nav-brand'),
  navRoomBadge: document.getElementById('nav-room-badge'),
  navRoomPrivate: document.getElementById('nav-room-private'),
  navRoomCode: document.getElementById('nav-room-code'),
  navRoomLang: document.getElementById('nav-room-lang'),
  btnLeaveRoom: document.getElementById('btn-leave-room'),
  btnUiLang: document.getElementById('btn-ui-lang'),
  btnToggleAudio: document.getElementById('btn-toggle-audio'),
  btnOpenSettings: document.getElementById('btn-open-settings'),
  btnToggleChat: document.getElementById('btn-toggle-chat'),
  chatUnreadBadge: document.getElementById('chat-unread-badge'),
  btnToggleRoster: document.getElementById('btn-toggle-roster'),
  rosterBadge: document.getElementById('roster-badge'),
  // Home elements
  homeUsernameInput: document.getElementById('home-username-input'),
  homeAvatarPreview: document.getElementById('home-avatar-preview'),
  btnSoloTraining: document.getElementById('btn-solo-training'),
  soloTrainingContainer: document.getElementById('solo-training-container'),
  selectSoloLang: document.getElementById('select-solo-lang'),
  btnCreateRoom: document.getElementById('btn-create-room'),
  createRoomVisibility: document.getElementById('create-room-visibility'),
  visToggleIcon: document.getElementById('vis-toggle-icon'),
  visToggleLabel: document.getElementById('vis-toggle-label'),
  btnJoinWithCode: document.getElementById('btn-join-code'),
  inputJoinCode: document.getElementById('input-join-code'),
  publicRoomsList: document.getElementById('public-rooms-list'),
  btnRefreshRooms: document.getElementById('btn-refresh-rooms'),
  authStatusPill: document.getElementById('auth-status-pill'),
  // Arena elements
  arenaCircle: document.getElementById('arena-circle'),
  bombSphere: document.getElementById('bomb-sphere'),
  bombFuseSvg: document.getElementById('bomb-fuse-svg'),
  bombFusePath: document.getElementById('bomb-fuse-path'),
  bombFuseMaskPath: document.getElementById('bomb-fuse-mask-path'),
  bombFuseSpark: document.getElementById('bomb-fuse-spark'),
  bombExplosionLayer: document.getElementById('bomb-explosion-layer'),
  bombRingProgress: document.getElementById('bomb-ring-progress'),
  bombPrompt: document.getElementById('bomb-prompt'),
  bombHeatBadge: document.getElementById('bomb-heat-badge'),
  bombArrowWrapper: document.getElementById('bomb-arrow-wrapper'),
  playersContainer: document.getElementById('players-container'),
  reactionsLayer: document.getElementById('reactions-layer'),
  spectatorReactionsBar: document.getElementById('spectator-reactions-bar'),
  // Controls & Action Dock
  alphabetTrack: document.getElementById('alphabet-track'),
  alphabetCount: document.getElementById('alphabet-count'),
  alphabetLetters: document.getElementById('alphabet-letters'),
  queueControlBar: document.getElementById('queue-control-bar'),
  lobbyRosterSummary: document.getElementById('lobby-roster-summary'),
  lobbyQueueCount: document.getElementById('lobby-queue-count'),
  lobbyPlayerChips: document.getElementById('lobby-player-chips'),
  btnQueue: document.getElementById('btn-queue'),
  countdownBanner: document.getElementById('countdown-banner'),
  countdownSec: document.getElementById('countdown-sec'),
  wordForm: document.getElementById('word-form'),
  wordInput: document.getElementById('word-input'),
  btnSubmitWord: document.getElementById('btn-submit-word'),
  turnStatusHint: document.getElementById('turn-status-hint'),
  soloActiveBar: document.getElementById('solo-active-bar'),
  btnSoloCancelQueue: document.getElementById('btn-solo-cancel-queue'),
  // Toast & Overlays
  feedbackToast: document.getElementById('feedback-toast'),
  victoryOverlay: document.getElementById('victory-overlay'),
  victoryWinnerAvatar: document.getElementById('victory-winner-avatar'),
  victoryWinnerName: document.getElementById('victory-winner-name'),
  confettiCanvas: document.getElementById('confetti-canvas'),
  // Roster Drawer
  rosterDrawer: document.getElementById('roster-drawer'),
  rosterDrawerBadge: document.getElementById('roster-drawer-badge'),
  rosterCloseBtn: document.getElementById('roster-close-btn'),
  rosterQueueStatusText: document.getElementById('roster-queue-status-text'),
  rosterPlayersList: document.getElementById('roster-players-list'),
  // Chat
  chatDrawer: document.getElementById('chat-drawer'),
  chatMessages: document.getElementById('chat-messages'),
  chatInput: document.getElementById('chat-input'),
  chatSendBtn: document.getElementById('chat-send-btn'),
  chatCloseBtn: document.getElementById('chat-close-btn'),
  // Avatar Customizer Modal
  avatarModal: document.getElementById('avatar-modal'),
  avatarModalClose: document.getElementById('avatar-modal-close'),
  avatarCustomizerPreview: document.getElementById('avatar-customizer-preview'),
  btnRandomizeAvatar: document.getElementById('btn-randomize-avatar'),
  btnSaveAvatar: document.getElementById('btn-save-avatar'),
  shapeChoicesContainer: document.getElementById('shape-choices'),
  colorChoicesContainer: document.getElementById('color-choices'),
  faceChoicesContainer: document.getElementById('face-choices'),
  // Settings Modal
  settingsModal: document.getElementById('settings-modal'),
  settingsModalTitle: document.getElementById('settings-modal-title'),
  settingsReadonlyHint: document.getElementById('settings-readonly-hint'),
  settingsModalClose: document.getElementById('settings-modal-close'),
  settingsForm: document.getElementById('settings-form'),
  settingPublicRow: document.getElementById('setting-public-row'),
  settingPublic: document.getElementById('setting-public'),
  settingLives: document.getElementById('setting-lives'),
  settingTurnTime: document.getElementById('setting-turn-time'),
  settingDecayRate: document.getElementById('setting-decay-rate'),
  settingPenalty: document.getElementById('setting-penalty'),
  settingRepeats: document.getElementById('setting-repeats'),
  settingLanguage: document.getElementById('setting-language'),
  settingPlaces: document.getElementById('setting-places'),
  settingNames: document.getElementById('setting-names'),
  settingAutoDifficulty: document.getElementById('setting-auto-difficulty'),
  settingDifficultyRow: document.getElementById('setting-difficulty-row'),
  settingDifficultyDesc: document.getElementById('setting-difficulty-desc'),
  settingDifficulty: document.getElementById('setting-difficulty'),
  settingDifficultyVal: document.getElementById('setting-difficulty-val'),
  settingMaxLength: document.getElementById('setting-max-length'),
  settingMaxPasses: document.getElementById('setting-max-passes'),
  settingSpectatorChat: document.getElementById('setting-spectator-chat'),
  btnSaveSettings: document.getElementById('btn-save-settings'),
  // Join Prompt Modal
  joinPromptModal: document.getElementById('join-prompt-modal'),
  joinPromptRoomCode: document.getElementById('join-prompt-room-code'),
  joinPromptAvatarPreview: document.getElementById('join-prompt-avatar-preview'),
  btnJoinRandomizeAvatar: document.getElementById('btn-join-randomize-avatar'),
  btnJoinEditAvatar: document.getElementById('btn-join-edit-avatar'),
  joinPromptUsernameInput: document.getElementById('join-prompt-username-input'),
  btnJoinCancel: document.getElementById('btn-join-cancel'),
  btnJoinConfirm: document.getElementById('btn-join-confirm'),
  // Invite & Share
  btnShareRoom: document.getElementById('btn-share-room'),
  btnLobbyShare: document.getElementById('btn-lobby-share'),
  inviteModal: document.getElementById('invite-modal'),
  inviteModalCode: document.getElementById('invite-modal-code'),
  inviteLinkInput: document.getElementById('invite-link-input'),
  btnCopyInviteLink: document.getElementById('btn-copy-invite-link'),
  btnShareWhatsapp: document.getElementById('btn-share-whatsapp'),
  btnShareNative: document.getElementById('btn-share-native'),
  // Mobile Nav More Menu
  btnNavMore: document.getElementById('btn-nav-more'),
  navMoreDropdown: document.getElementById('nav-more-dropdown'),
  menuItemShare: document.getElementById('menu-item-share'),
  menuItemSettings: document.getElementById('menu-item-settings'),
  menuItemAudio: document.getElementById('menu-item-audio'),
  menuItemAdmin: document.getElementById('menu-item-admin'),
  menuItemLeave: document.getElementById('menu-item-leave')
};

// Working avatar copy for modal
let tempAvatar = { ...state.user.avatar };

function renderAuthStatusPill() {
  if (!DOM.authStatusPill) return;
  if (state.isAuthenticated) {
    DOM.authStatusPill.className = 'auth-status-pill';
    DOM.authStatusPill.innerHTML = `✓ ${escapeHtml(t('auth_connected_as'))} <strong>${escapeHtml(state.user.name)}</strong> • <a href="/auth/logout" class="auth-sso-link" style="color:var(--accent-red)">${escapeHtml(t('auth_logout'))}</a>`;
  } else {
    DOM.authStatusPill.className = 'auth-status-pill unauthenticated';
    DOM.authStatusPill.innerHTML = `<span>${escapeHtml(t('auth_guest'))}</span> • <a href="/auth/login" class="auth-sso-link">${escapeHtml(t('auth_login_authentik'))}</a>`;
  }
}

function updateUiLangButton() {
  const lang = window.I18N ? window.I18N.lang : 'en';
  if (DOM.btnUiLang) {
    DOM.btnUiLang.textContent = lang === 'de' ? '🇩🇪' : '🇬🇧';
    DOM.btnUiLang.title = t('nav_lang_title');
  }
  if (DOM.selectSoloLang) {
    DOM.selectSoloLang.value = lang;
  }
}

function refreshLocalizedDynamicUi() {
  updateUiLangButton();
  updateAudioIcon();
  renderAuthStatusPill();
  if (typeof renderCreateVisibilityToggle === 'function') renderCreateVisibilityToggle();
  if (state.lastPublicRooms && !state.roomCode) {
    renderPublicRooms(state.lastPublicRooms);
  }
  if (state.roomState) {
    renderArena(state.roomState);
    renderControls(state.roomState);
    renderLobbyRoster(state.roomState);
    applySettingsModalPermissions();
  }
}

if (DOM.btnUiLang) {
  DOM.btnUiLang.addEventListener('click', () => {
    if (!window.I18N) return;
    const nextLang = window.I18N.lang === 'de' ? 'en' : 'de';
    window.I18N.setLang(nextLang);
    refreshLocalizedDynamicUi();
  });
}

// --- INITIALIZATION ---
async function initApp() {
  if (window.I18N) window.I18N.applyTranslations();
  updateUiLangButton();
  updateAudioIcon();
  renderUserHomeAvatar();
  initAvatarModalOptions();

  // Check URL params for SSO redirect result
  const urlParams = new URLSearchParams(window.location.search);
  if (urlParams.get('connected') === '1' && urlParams.get('user')) {
    const ssoUser = urlParams.get('user');
    state.user.name = ssoUser;
    localStorage.setItem('bomb_username', ssoUser);
    localStorage.setItem('bomb_username_customized', 'true');
    DOM.homeUsernameInput.value = ssoUser;
    // Clean up query param
    window.history.replaceState({}, '', window.location.pathname);
  } else if (urlParams.get('auth') === 'no_user') {
    showToast(t('toast_sso_error'), 'error');
    window.history.replaceState({}, '', window.location.pathname);
  }

  // 1. Check Authentic SSO Login
  let isAuthenticated = false;
  try {
    const res = await fetch('/api/auth/me');
    if (res.ok) {
      const auth = await res.json();
      if (auth.authenticated && (auth.nickname || auth.displayName)) {
        isAuthenticated = true;
        state.isAuthenticated = true;
        state.user.name = auth.nickname || auth.displayName;
        localStorage.setItem('bomb_username', state.user.name);
        DOM.homeUsernameInput.value = state.user.name;

        if (auth.avatar) {
          state.user.avatar = auth.avatar;
          localStorage.setItem('bomb_avatar', JSON.stringify(state.user.avatar));
          renderUserHomeAvatar();
        }

        renderAuthStatusPill();
        if (auth.isAdmin) {
          const adminBtn = document.getElementById('nav-btn-admin');
          if (adminBtn) adminBtn.style.display = 'flex';
          if (DOM.menuItemAdmin) DOM.menuItemAdmin.style.display = 'flex';
          if (DOM.soloTrainingContainer) DOM.soloTrainingContainer.style.display = 'block';
        } else {
          const adminBtn = document.getElementById('nav-btn-admin');
          if (adminBtn) adminBtn.style.display = 'none';
          if (DOM.menuItemAdmin) DOM.menuItemAdmin.style.display = 'none';
          if (DOM.soloTrainingContainer) DOM.soloTrainingContainer.style.display = 'none';
        }
      } else {
        state.isAuthenticated = false;
        const adminBtn = document.getElementById('nav-btn-admin');
        if (adminBtn) adminBtn.style.display = 'none';
        if (DOM.menuItemAdmin) DOM.menuItemAdmin.style.display = 'none';
        if (DOM.soloTrainingContainer) DOM.soloTrainingContainer.style.display = 'none';
        renderAuthStatusPill();
      }
    }
  } catch (e) {
    console.warn('Auth check skipped:', e);
  }

  DOM.homeUsernameInput.value = state.user.name;

  // 2. Check URL for room code
  const path = window.location.pathname.replace(/^\//, '').toUpperCase();
  const is4LetterCode = path && path.length === 4 && /^[A-Z0-9]{4}$/.test(path);
  const autoQueue = urlParams.get('autoqueue') === '1';

  if (is4LetterCode) {
    let roomExists = true;
    try {
      const checkRes = await fetch(`/api/rooms/${encodeURIComponent(path)}/exists`);
      if (checkRes.ok) {
        const checkData = await checkRes.json();
        roomExists = Boolean(checkData.exists);
      }
    } catch (_) {}

    if (!roomExists) {
      showHomeView(true);
      window.history.replaceState({}, '', '/');
      loadPublicRooms();
      showToast(t('toast_room_not_found', { code: path }), 'error');
    } else if (isAuthenticated) {
      joinRoom(path);
      if (autoQueue) {
        setTimeout(() => {
          sounds.init();
          socket.emit('toggle_queue');
        }, 500);
      }
    } else {
      showJoinPromptModal(path);
    }
  } else {
    showHomeView();
    loadPublicRooms();
  }

  // Window Active / Focus listener
  const updateWindowState = () => {
    const active = document.visibilityState === 'visible' && document.hasFocus();
    socket.emit('window_state', { active });
  };
  window.addEventListener('visibilitychange', updateWindowState);
  window.addEventListener('focus', updateWindowState);
  window.addEventListener('blur', updateWindowState);

  // Immediately kick & remove player if window is intentionally closed or navigated away
  let unloadBeaconSent = false;
  const handlePageUnload = (e) => {
    // On mobile bfcache/app-switch (pagehide with persisted=true), let reconnect grace period hold seat
    if (e && e.type === 'pagehide' && e.persisted) return;
    if (unloadBeaconSent || !state.roomCode) return;
    unloadBeaconSent = true;
    state.intentionalLeave = true;

    // Reliable HTTP beacon guaranteed to complete even as the browser kills the tab/WebSocket
    if (navigator.sendBeacon && state.myId) {
      try {
        const blob = new Blob(
          [JSON.stringify({ socketId: state.myId, roomCode: state.roomCode })],
          { type: 'application/json' }
        );
        navigator.sendBeacon('/api/leave', blob);
      } catch (_) {}
    }

    if (socket && socket.connected) {
      socket.emit('leave_room');
    }
  };
  window.addEventListener('beforeunload', handlePageUnload);
  window.addEventListener('pagehide', handlePageUnload);

  // Handle browser back button
  window.addEventListener('popstate', () => {
    const path = window.location.pathname.replace(/^\//, '').toUpperCase();
    const is4LetterCode = path && path.length === 4 && /^[A-Z0-9]{4}$/.test(path);
    if (!is4LetterCode && state.roomCode) {
      leaveRoom();
    }
  });

  // Setup Confetti
  initConfetti();
}

// --- NAVIGATION & VIEWS ---
function showHomeView(skipHistory = false) {
  document.body.classList.remove('in-room');
  DOM.homeView.classList.add('active');
  DOM.roomView.classList.remove('active');
  DOM.navRoomBadge.style.display = 'none';
  if (DOM.btnShareRoom) DOM.btnShareRoom.style.display = 'none';
  if (DOM.btnNavMore) DOM.btnNavMore.style.display = 'none';
  if (DOM.navMoreDropdown) DOM.navMoreDropdown.style.display = 'none';
  DOM.btnLeaveRoom.style.display = 'none';
  DOM.btnOpenSettings.style.display = 'none';
  DOM.btnToggleChat.style.display = 'none';
  DOM.btnToggleRoster.style.display = 'none';
  if (DOM.btnUiLang) DOM.btnUiLang.style.display = 'flex';
  DOM.chatDrawer.classList.add('minimized');
  DOM.rosterDrawer.classList.add('minimized');
  clearSuggestionRotation();
  stopLocalCountdown();
  if (DOM.bombArrowWrapper) DOM.bombArrowWrapper.style.display = 'none';
  if (DOM.playersContainer) DOM.playersContainer.innerHTML = '';
  if (DOM.countdownBanner) DOM.countdownBanner.style.display = 'none';
  if (DOM.turnStatusHint) DOM.turnStatusHint.style.display = 'none';
  if (DOM.spectatorReactionsBar) DOM.spectatorReactionsBar.style.display = 'none';
  if (DOM.reactionsLayer) DOM.reactionsLayer.innerHTML = '';
  if (DOM.alphabetTrack) DOM.alphabetTrack.style.display = 'none';
  if (DOM.wordForm) DOM.wordForm.style.display = 'none';
  if (DOM.queueControlBar) DOM.queueControlBar.style.display = 'flex';
  if (DOM.btnQueue) {
    DOM.btnQueue.classList.remove('queued');
    DOM.btnQueue.textContent = t('btn_queue');
  }
  if (DOM.bombPrompt) DOM.bombPrompt.textContent = '💣';
  if (DOM.bombHeatBadge) DOM.bombHeatBadge.style.display = 'none';
  if (DOM.bombSphere) DOM.bombSphere.classList.remove('urgent');
  if (DOM.bombFuseSvg) DOM.bombFuseSvg.classList.remove('urgent');
  if (DOM.bombRingProgress) DOM.bombRingProgress.style.strokeDashoffset = '0';
  updateBombFuse(1, false);
  clearAllFloatingWords();
  state.roomCode = null;
  state.roomState = null;
  state.chatUserColors.clear();
  if (!skipHistory) {
    window.history.pushState({}, '', '/');
  }
}

function showJoinPromptModal(code) {
  state.pendingRoomCode = code;
  if (DOM.joinPromptRoomCode) DOM.joinPromptRoomCode.textContent = code;
  if (DOM.joinPromptUsernameInput) DOM.joinPromptUsernameInput.value = state.user.name || '';
  if (DOM.joinPromptAvatarPreview) DOM.joinPromptAvatarPreview.innerHTML = renderAvatarSvg(state.user.avatar, 64);
  showHomeView(true);
  if (DOM.joinPromptModal) {
    DOM.joinPromptModal.classList.add('open');
    setTimeout(() => {
      if (DOM.joinPromptUsernameInput) {
        DOM.joinPromptUsernameInput.focus();
        DOM.joinPromptUsernameInput.select();
      }
    }, 100);
  }
}

function showRoomView(code) {
  document.body.classList.add('in-room');
  DOM.homeView.classList.remove('active');
  DOM.roomView.classList.add('active');
  DOM.navRoomBadge.style.display = 'flex';
  DOM.navRoomCode.textContent = code;
  if (DOM.btnShareRoom) DOM.btnShareRoom.style.display = 'inline-flex';
  if (DOM.btnNavMore) DOM.btnNavMore.style.display = 'flex';
  DOM.btnLeaveRoom.style.display = 'flex';
  DOM.btnToggleChat.style.display = 'flex';
  DOM.btnToggleRoster.style.display = 'flex';
  if (DOM.btnUiLang) DOM.btnUiLang.style.display = 'none';
  state.roomCode = code;
  window.history.pushState({}, '', `/${code}`);
  window.dispatchEvent(new Event('resize'));
}

function leaveRoom() {
  state.intentionalLeave = true;
  state.wasDisconnected = false;
  if (state.roomCode && socket) {
    socket.emit('leave_room');
    socket.disconnect();
    socket.connect();
  }
  showHomeView();
  setTimeout(() => { state.intentionalLeave = false; }, 500);
}

// --- AVATAR RENDERING & CUSTOMIZER ---
function renderUserHomeAvatar() {
  DOM.homeAvatarPreview.innerHTML = renderAvatarSvg(state.user.avatar, 72);
}

function initAvatarModalOptions() {
  // Shape choices with live visual mini-previews
  DOM.shapeChoicesContainer.innerHTML = AVATAR_SHAPES.map(s => `
    <button type="button" class="choice-btn choice-btn-visual ${tempAvatar.shape === s ? 'selected' : ''}" data-shape="${s}" title="${s}">
      <span class="choice-thumb">${renderAvatarSvg({ shape: s, color: tempAvatar.color, face: tempAvatar.face }, 36)}</span>
      <span class="choice-label">${s}</span>
    </button>
  `).join('');

  // Colors
  DOM.colorChoicesContainer.innerHTML = AVATAR_COLORS.map(c => `
    <div class="color-dot ${tempAvatar.color === c ? 'selected' : ''}" data-color="${c}" style="background-color: ${c}"></div>
  `).join('');

  // Faces with live visual mini-previews
  DOM.faceChoicesContainer.innerHTML = AVATAR_FACES.map(f => `
    <button type="button" class="choice-btn choice-btn-visual ${tempAvatar.face === f ? 'selected' : ''}" data-face="${f}" title="${f}">
      <span class="choice-thumb">${renderAvatarSvg({ shape: tempAvatar.shape, color: tempAvatar.color, face: f }, 36)}</span>
      <span class="choice-label">${f}</span>
    </button>
  `).join('');

  DOM.avatarCustomizerPreview.innerHTML = renderAvatarSvg(tempAvatar, 96);
}

function openAvatarModal() {
  tempAvatar = { ...state.user.avatar };
  initAvatarModalOptions();
  DOM.avatarModal.classList.add('open');
}

function closeAvatarModal() {
  DOM.avatarModal.classList.remove('open');
}

// Crisp minimal inline SVG icons for nav controls
const UI_ICONS = {
  soundOn: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>',
  soundOff: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>',
  settings: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
  rules: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>'
};

// --- AUDIO CONTROLS ---
function updateAudioIcon() {
  DOM.btnToggleAudio.innerHTML = sounds.muted ? UI_ICONS.soundOff : UI_ICONS.soundOn;
  if (DOM.menuItemAudio) {
    DOM.menuItemAudio.textContent = sounds.muted ? t('menu_sound_muted') : t('menu_sound_on');
  }
}

DOM.btnToggleAudio.addEventListener('click', () => {
  sounds.toggleMute();
  updateAudioIcon();
});

// --- MOBILE NAVIGATION MORE MENU ---
function closeNavMore() {
  if (DOM.navMoreDropdown) DOM.navMoreDropdown.style.display = 'none';
}

if (DOM.btnNavMore) {
  DOM.btnNavMore.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!DOM.navMoreDropdown) return;
    const isShowing = DOM.navMoreDropdown.style.display === 'flex';
    DOM.navMoreDropdown.style.display = isShowing ? 'none' : 'flex';
  });
}

document.addEventListener('click', (e) => {
  if (DOM.navMoreDropdown && !DOM.navMoreDropdown.contains(e.target) && e.target !== DOM.btnNavMore) {
    DOM.navMoreDropdown.style.display = 'none';
  }
});

if (DOM.menuItemShare) {
  DOM.menuItemShare.addEventListener('click', () => {
    closeNavMore();
    openInviteModal();
  });
}

if (DOM.menuItemSettings) {
  DOM.menuItemSettings.addEventListener('click', () => {
    closeNavMore();
    openSettingsModal();
  });
}

if (DOM.menuItemAudio) {
  DOM.menuItemAudio.addEventListener('click', () => {
    sounds.toggleMute();
    updateAudioIcon();
  });
}

if (DOM.menuItemLeave) {
  DOM.menuItemLeave.addEventListener('click', () => {
    closeNavMore();
    leaveRoom();
  });
}

// --- LOBBY & ROOM ACTIONS ---
DOM.homeUsernameInput.addEventListener('change', async (e) => {
  const val = e.target.value.trim().slice(0, 20);
  if (val) {
    state.user.name = val;
    localStorage.setItem('bomb_username', val);
    localStorage.setItem('bomb_username_customized', 'true');
    if (state.roomCode) {
      socket.emit('update_profile', { name: val });
    }
    // Sync nickname to Authentik
    fetch('/api/user/profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nickname: val })
    }).catch(() => {});
  }
});

DOM.homeAvatarPreview.addEventListener('click', openAvatarModal);
DOM.avatarModalClose.addEventListener('click', closeAvatarModal);

DOM.shapeChoicesContainer.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-shape]');
  if (btn) {
    tempAvatar.shape = btn.dataset.shape;
    initAvatarModalOptions();
  }
});

DOM.colorChoicesContainer.addEventListener('click', (e) => {
  const dot = e.target.closest('[data-color]');
  if (dot) {
    tempAvatar.color = dot.dataset.color;
    initAvatarModalOptions();
  }
});

DOM.faceChoicesContainer.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-face]');
  if (btn) {
    tempAvatar.face = btn.dataset.face;
    initAvatarModalOptions();
  }
});

DOM.btnRandomizeAvatar.addEventListener('click', () => {
  tempAvatar = generateRandomAvatar();
  initAvatarModalOptions();
});

DOM.btnSaveAvatar.addEventListener('click', () => {
  state.user.avatar = { ...tempAvatar };
  localStorage.setItem('bomb_avatar', JSON.stringify(state.user.avatar));
  renderUserHomeAvatar();
  if (DOM.joinPromptAvatarPreview) {
    DOM.joinPromptAvatarPreview.innerHTML = renderAvatarSvg(state.user.avatar, 64);
  }
  closeAvatarModal();
  if (state.roomCode) {
    socket.emit('update_profile', { avatar: state.user.avatar });
  }
  // Sync avatar to Authentik
  fetch('/api/user/profile', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ avatar: state.user.avatar })
  }).catch(() => {});
});

// Join Prompt Modal Events
if (DOM.btnJoinRandomizeAvatar) {
  DOM.btnJoinRandomizeAvatar.addEventListener('click', () => {
    state.user.avatar = generateRandomAvatar();
    localStorage.setItem('bomb_avatar', JSON.stringify(state.user.avatar));
    renderUserHomeAvatar();
    if (DOM.joinPromptAvatarPreview) {
      DOM.joinPromptAvatarPreview.innerHTML = renderAvatarSvg(state.user.avatar, 64);
    }
  });
}

if (DOM.btnJoinEditAvatar) {
  DOM.btnJoinEditAvatar.addEventListener('click', () => {
    openAvatarModal();
  });
}

function confirmJoinPrompt() {
  const nickname = DOM.joinPromptUsernameInput.value.trim().slice(0, 20);
  if (!nickname) {
    DOM.joinPromptUsernameInput.focus();
    return;
  }
  state.user.name = nickname;
  localStorage.setItem('bomb_username', nickname);
  localStorage.setItem('bomb_username_customized', 'true');
  DOM.homeUsernameInput.value = nickname;

  if (DOM.joinPromptModal) {
    DOM.joinPromptModal.classList.remove('open');
  }
  const codeToJoin = state.pendingRoomCode;
  state.pendingRoomCode = null;
  if (codeToJoin) {
    joinRoom(codeToJoin);
  }
}

if (DOM.btnJoinConfirm) {
  DOM.btnJoinConfirm.addEventListener('click', confirmJoinPrompt);
}

if (DOM.joinPromptUsernameInput) {
  DOM.joinPromptUsernameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      confirmJoinPrompt();
    }
  });
}

if (DOM.btnJoinCancel) {
  DOM.btnJoinCancel.addEventListener('click', () => {
    if (DOM.joinPromptModal) {
      DOM.joinPromptModal.classList.remove('open');
    }
    state.pendingRoomCode = null;
    window.history.replaceState({}, '', '/');
    loadPublicRooms();
  });
}

if (DOM.btnSoloTraining) {
  DOM.btnSoloTraining.addEventListener('click', async () => {
    try {
      const selectedLang = DOM.selectSoloLang ? DOM.selectSoloLang.value : (window.I18N ? window.I18N.lang : 'en');
      DOM.btnSoloTraining.disabled = true;
      DOM.btnSoloTraining.textContent = t('btn_solo_starting', { lang: selectedLang.toUpperCase() });
      const res = await fetch('/api/rooms/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          isPublic: false,
          settings: {
            isSoloTraining: true,
            language: selectedLang,
            lives: 3
          }
        })
      });
      const data = await res.json();
      if (data.code) {
        joinRoom(data.code);
        setTimeout(() => {
          sounds.init();
          socket.emit('toggle_queue');
        }, 400);
      }
    } catch (err) {
      console.error('Failed to create solo room:', err);
    } finally {
      DOM.btnSoloTraining.disabled = false;
      DOM.btnSoloTraining.textContent = t('btn_solo_training');
    }
  });
}

let createRoomIsPublic = true;

function renderCreateVisibilityToggle() {
  if (!DOM.createRoomVisibility) return;
  DOM.createRoomVisibility.classList.toggle('is-public', createRoomIsPublic);
  DOM.createRoomVisibility.classList.toggle('is-private', !createRoomIsPublic);
  DOM.createRoomVisibility.setAttribute('aria-checked', String(createRoomIsPublic));
  if (DOM.visToggleLabel) {
    DOM.visToggleLabel.textContent = createRoomIsPublic ? t('vis_public') : t('vis_private');
  }
}

if (DOM.createRoomVisibility) {
  DOM.createRoomVisibility.addEventListener('click', () => {
    createRoomIsPublic = !createRoomIsPublic;
    renderCreateVisibilityToggle();
  });
}

async function createAndJoinRoom(isPublic) {
  try {
    const uiLang = window.I18N ? window.I18N.lang : 'en';
    const res = await fetch('/api/rooms/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isPublic, settings: { language: uiLang } })
    });
    const data = await res.json();
    if (data.code) {
      joinRoom(data.code);
    }
  } catch (err) {
    console.error('Failed to create room:', err);
  }
}

DOM.btnCreateRoom.addEventListener('click', () => createAndJoinRoom(createRoomIsPublic));

DOM.btnJoinWithCode.addEventListener('click', () => {
  const code = DOM.inputJoinCode.value.trim().toUpperCase();
  if (code.length === 4) {
    joinRoom(code);
  } else {
    showToast(t('toast_enter_valid_code'), 'error');
  }
});

DOM.inputJoinCode.addEventListener('keyup', (e) => {
  if (e.key === 'Enter') {
    DOM.btnJoinWithCode.click();
  }
});

DOM.navBrand.addEventListener('click', () => {
  if (state.roomCode) {
    if (confirm(t('confirm_leave_room'))) {
      leaveRoom();
    }
  } else {
    showHomeView();
  }
});

DOM.btnLeaveRoom.addEventListener('click', () => {
  leaveRoom();
});

// --- ROOM SHARING & INVITE MODAL ---
function openInviteModal() {
  if (!state.roomCode) return;
  if (DOM.inviteModalCode) DOM.inviteModalCode.textContent = state.roomCode;
  const url = `${window.location.origin}/${state.roomCode}`;
  if (DOM.inviteLinkInput) DOM.inviteLinkInput.value = url;
  if (DOM.btnShareNative) {
    DOM.btnShareNative.style.display = navigator.share ? 'flex' : 'none';
  }
  if (DOM.inviteModal) DOM.inviteModal.classList.add('open');
}

if (DOM.btnShareRoom) {
  DOM.btnShareRoom.addEventListener('click', openInviteModal);
}

if (DOM.btnLobbyShare) {
  DOM.btnLobbyShare.addEventListener('click', openInviteModal);
}

DOM.navRoomBadge.addEventListener('click', () => {
  if (state.roomCode) {
    const url = `${window.location.origin}/${state.roomCode}`;
    navigator.clipboard.writeText(url).then(() => {
      showToast(t('toast_link_copied'), 'success');
    });
    openInviteModal();
  }
});

if (DOM.btnCopyInviteLink) {
  DOM.btnCopyInviteLink.addEventListener('click', () => {
    if (DOM.inviteLinkInput) {
      navigator.clipboard.writeText(DOM.inviteLinkInput.value).then(() => {
        showToast(t('toast_link_copied'), 'success');
      });
    }
  });
}

if (DOM.btnShareWhatsapp) {
  DOM.btnShareWhatsapp.addEventListener('click', () => {
    if (!state.roomCode) return;
    const url = `${window.location.origin}/${state.roomCode}`;
    const text = encodeURIComponent(t('share_whatsapp_text', { url }));
    window.open(`https://api.whatsapp.com/send?text=${text}`, '_blank');
  });
}

if (DOM.btnShareNative) {
  DOM.btnShareNative.addEventListener('click', () => {
    if (!state.roomCode) return;
    const url = `${window.location.origin}/${state.roomCode}`;
    if (navigator.share) {
      navigator.share({
        title: t('share_native_title', { code: state.roomCode }),
        text: t('share_native_text', { code: state.roomCode }),
        url: url
      }).catch(() => {});
    }
  });
}

// Refresh Public Rooms
async function loadPublicRooms() {
  try {
    const res = await fetch('/api/rooms');
    const data = await res.json();
    state.lastPublicRooms = data.rooms || [];
    renderPublicRooms(state.lastPublicRooms);
  } catch (err) {
    console.warn('Error loading public rooms:', err);
  }
}

DOM.btnRefreshRooms.addEventListener('click', loadPublicRooms);

function renderPublicRooms(rooms) {
  if (rooms.length === 0) {
    DOM.publicRoomsList.innerHTML = `<div class="empty-lobbies">${escapeHtml(t('empty_lobbies'))}</div>`;
    return;
  }

  DOM.publicRoomsList.innerHTML = rooms.map(r => {
    const diffStr = r.autoDifficulty
      ? t('room_diff_auto', { val: Number(r.targetDifficulty).toFixed(1) })
      : `★${r.targetDifficulty}`;
    const playerLabel = r.playerCount === 1
      ? t('room_player_one', { n: r.playerCount })
      : t('room_player_many', { n: r.playerCount });
    const statusLabel = r.status === 'in_game' ? t('room_status_playing') : t('room_status_waiting');
    return `
      <div class="room-item" onclick="joinRoom('${r.code}')">
        <div>
          <div class="room-item-code">${r.code}</div>
          <div class="room-item-meta">
            <span>${escapeHtml(t('room_host'))} <strong>${escapeHtml(r.hostName)}</strong></span>
            <span>${escapeHtml(t('room_diff'))} ${escapeHtml(diffStr)} • ${r.language.toUpperCase()}</span>
          </div>
        </div>
        <div style="text-align: right">
          <span class="room-item-tag">${escapeHtml(playerLabel)}</span>
          <div style="font-size: 0.75rem; color: var(--text-muted); margin-top: 4px;">
            ${escapeHtml(statusLabel)}
          </div>
        </div>
      </div>
    `;
  }).join('');
}

// Join Room implementation (waits for server joined_room confirmation before entering room view)
function joinRoom(code) {
  const cleanCode = (code || '').trim().toUpperCase();
  if (!cleanCode) return;
  state.intentionalLeave = false;

  socket.emit('join_room', {
    code: cleanCode,
    player: {
      name: state.user.name,
      avatar: state.user.avatar,
      clientId: state.clientId
    }
  });
}

// --- QUEUE & GAMEPLAY ---
DOM.btnQueue.addEventListener('click', () => {
  sounds.init();
  socket.emit('toggle_queue');
});

if (DOM.btnSoloCancelQueue) {
  DOM.btnSoloCancelQueue.addEventListener('click', () => {
    sounds.init();
    socket.emit('toggle_queue');
  });
}

// --- FLOATING LIVE WORD TYPING & STRING COLORING ---
function highlightPromptMatches(text, prompt) {
  if (!text) return '';
  if (!prompt) return escapeHtml(text.toUpperCase());

  const cleanPrompt = prompt.trim().toLowerCase();
  const lowerText = text.toLowerCase();
  const promptLen = cleanPrompt.length;

  if (promptLen === 0) return escapeHtml(text.toUpperCase());

  let result = '';
  let lastIndex = 0;
  let idx = lowerText.indexOf(cleanPrompt, lastIndex);

  while (idx !== -1) {
    if (idx > lastIndex) {
      result += `<span class="char-normal">${escapeHtml(text.substring(lastIndex, idx).toUpperCase())}</span>`;
    }
    result += `<span class="char-match">${escapeHtml(text.substring(idx, idx + promptLen).toUpperCase())}</span>`;
    lastIndex = idx + promptLen;
    idx = lowerText.indexOf(cleanPrompt, lastIndex);
  }

  if (lastIndex < text.length) {
    result += `<span class="char-normal">${escapeHtml(text.substring(lastIndex).toUpperCase())}</span>`;
  }

  return result;
}

// Render floating word directly below active player's icon
function renderFloatingWord(text, prompt, turnIndex) {
  const currentIdx = typeof turnIndex === 'number' ? turnIndex : state.roomState?.currentTurnIndex;
  if (currentIdx === undefined || currentIdx === null) return;

  const targetEl = document.getElementById(`player-floating-word-${currentIdx}`);
  if (!targetEl) return;

  const cleanText = (text || '').trim();
  if (!cleanText) {
    targetEl.innerHTML = '';
    targetEl.style.display = 'none';
    return;
  }

  const promptStr = prompt || state.roomState?.currentPrompt || '';
  targetEl.innerHTML = highlightPromptMatches(cleanText, promptStr);
  targetEl.style.display = 'block';
}

function clearAllFloatingWords() {
  const els = document.querySelectorAll('.player-floating-word');
  els.forEach(el => {
    el.innerHTML = '';
    el.style.display = 'none';
  });
}

// Fast updating live input broadcast (disallowing spaces)
DOM.wordInput.addEventListener('keydown', (e) => {
  if (e.key === ' ' || e.code === 'Space') {
    e.preventDefault();
  }
});

DOM.wordInput.addEventListener('input', (e) => {
  if (!isMyTurn()) return;
  // Disallow any whitespace characters immediately
  const cleanVal = e.target.value.replace(/\s+/g, '');
  if (cleanVal !== e.target.value) {
    e.target.value = cleanVal;
  }
  renderFloatingWord(cleanVal, state.roomState?.currentPrompt, state.roomState?.currentTurnIndex);
  socket.emit('word_typing', { text: cleanVal });
});

// Submit Word Handler (strictly strips spaces)
DOM.wordForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const word = DOM.wordInput.value.replace(/\s+/g, '').trim();
  if (word) {
    socket.emit('submit_word', { word });
    DOM.wordInput.value = '';
    clearAllFloatingWords();
  }
});

// Mobile auto-focus helper: keep keyboard handy when clicking anywhere on arena during turn
DOM.arenaCircle.addEventListener('click', () => {
  if (isMyTurn()) {
    DOM.wordInput.focus();
  }
});

function isMyTurn() {
  if (!state.roomState || state.roomState.status !== 'in_game') return false;
  const activeP = state.roomState.gamePlayers[state.roomState.currentTurnIndex];
  return activeP && activeP.id === state.myId && activeP.isAlive;
}

// --- SOCKET EVENT HANDLERS ---
socket.on('connect', () => {
  state.myId = socket.id;
  if (state.roomCode && state.wasDisconnected && !state.intentionalLeave) {
    state.wasDisconnected = false;
    socket.emit('join_room', {
      code: state.roomCode,
      player: {
        name: state.user.name,
        avatar: state.user.avatar,
        clientId: state.clientId
      }
    });
  }
});

socket.on('disconnect', () => {
  if (state.roomCode && !state.intentionalLeave) {
    state.wasDisconnected = true;
    showToast(t('toast_disconnected'), 'info');
  }
});

socket.on('reconnected_to_room', () => {
  showToast(t('toast_reconnected'), 'success');
});

socket.on('kicked_from_room', ({ reason }) => {
  state.intentionalLeave = true;
  state.wasDisconnected = false;
  showHomeView();
  showToast(reason || t('toast_kicked_default'), 'error');
  setTimeout(() => { state.intentionalLeave = false; }, 500);
});

socket.on('room_closed', ({ reason }) => {
  state.intentionalLeave = true;
  state.wasDisconnected = false;
  showHomeView();
  showToast(reason || t('toast_closed_default'), 'error');
  setTimeout(() => { state.intentionalLeave = false; }, 500);
});

socket.on('join_rejected', ({ reason, notFound, code }) => {
  state.intentionalLeave = true;
  state.wasDisconnected = false;
  if (state.roomCode || document.body.classList.contains('in-room')) {
    showHomeView();
  }
  const msg = notFound
    ? t('toast_room_not_found', { code: code || '' })
    : (reason || t('toast_duplicate_default'));
  showToast(msg, 'error');
  setTimeout(() => { state.intentionalLeave = false; }, 500);
});

socket.on('spectator_reaction', ({ emoji, senderName }) => {
  spawnFloatingReaction(emoji, senderName);
});

socket.on('joined_room', ({ code, playerId }) => {
  state.roomCode = code;
  state.myId = playerId;
  if (!document.body.classList.contains('in-room') || DOM.navRoomCode.textContent !== code) {
    showRoomView(code);
  }
});

socket.on('state_update', (roomState) => {
  state.roomState = roomState;
  state.isHost = roomState.hostId === state.myId;

  if (DOM.navRoomPrivate) {
    DOM.navRoomPrivate.style.display = roomState.isPublic ? 'none' : 'inline';
  }

  // Show Settings button for host (editable) and Match Rules button for non-hosts (view-only)
  DOM.btnOpenSettings.style.display = 'flex';
  DOM.btnOpenSettings.innerHTML = state.isHost ? UI_ICONS.settings : UI_ICONS.rules;
  DOM.btnOpenSettings.title = state.isHost ? t('nav_settings_host_title') : t('nav_settings_rules_title');
  if (DOM.menuItemSettings) {
    DOM.menuItemSettings.style.display = 'flex';
    DOM.menuItemSettings.textContent = state.isHost ? t('menu_settings_host') : t('menu_settings_rules');
  }
  applySettingsModalPermissions();

  if (DOM.navRoomLang) {
    const isDe = roomState.settings?.language === 'de';
    DOM.navRoomLang.textContent = isDe ? '🇩🇪' : '🇬🇧';
    DOM.navRoomLang.title = t('lang_tooltip', { lang: isDe ? t('lang_name_de') : t('lang_name_en') });
  }

  renderArena(roomState);
  renderControls(roomState);
  renderLobbyRoster(roomState);
  syncSettingsModal(roomState.settings);
  updateArrowAndActivePlayer(roomState.currentTurnIndex);
  updateBombHeatBadge(roomState);
  renderAlphabetTrack(roomState);
});

socket.on('countdown_tick', ({ seconds, instant }) => {
  DOM.countdownBanner.style.display = 'flex';
  DOM.countdownSec.textContent = seconds;
  if (seconds <= 3) {
    sounds.tick(0.8);
  }
});

socket.on('countdown_cancelled', () => {
  DOM.countdownBanner.style.display = 'none';
});

socket.on('turn_start', ({ turnIndex, activePlayerId, prompt, turnTime, remaining }) => {
  sounds.init();
  clearSuggestionRotation();
  state.activeTurnTotal = turnTime;
  state.activeTurnRemaining = remaining !== undefined ? remaining : turnTime;

  if (state.roomState) {
    state.roomState.currentTurnIndex = turnIndex;
    state.roomState.currentPrompt = prompt;
  }

  // Syllable animation & instant update on all clients
  DOM.bombPrompt.className = 'bomb-prompt';
  DOM.bombPrompt.textContent = prompt.toUpperCase();
  DOM.bombPrompt.classList.remove('pop');
  void DOM.bombPrompt.offsetWidth; // trigger reflow
  DOM.bombPrompt.classList.add('pop');

  // Rotate arrow immediately towards active player
  updateArrowAndActivePlayer(turnIndex);

  const isMe = activePlayerId === state.myId;
  const activeP = state.roomState?.gamePlayers ? state.roomState.gamePlayers[turnIndex] : null;
  const name = activeP ? activeP.name : (isMe ? state.user.name : 'Opponent');

  clearAllFloatingWords();

  const myGamePlayer = state.roomState?.gamePlayers ? state.roomState.gamePlayers.find(p => p.id === state.myId) : null;
  const isAliveInGame = myGamePlayer && myGamePlayer.isAlive;

  if (isAliveInGame) {
    DOM.queueControlBar.style.display = 'none';
    if (DOM.spectatorReactionsBar) DOM.spectatorReactionsBar.style.display = 'none';
    if (isMe) {
      DOM.wordForm.style.display = 'flex';
      DOM.wordInput.disabled = false;
      DOM.wordInput.value = '';
      DOM.btnSubmitWord.disabled = false;
      DOM.wordInput.placeholder = t('word_placeholder_prompt', { prompt: prompt.toUpperCase() });
      // Programmatically focus input for desktop & mobile
      DOM.wordInput.focus({ preventScroll: true });
      DOM.turnStatusHint.className = 'turn-status-hint my-turn';
      DOM.turnStatusHint.textContent = t('turn_your_turn', { prompt: prompt.toUpperCase() });
    } else {
      DOM.wordForm.style.display = 'none';
      DOM.wordInput.disabled = true;
      DOM.wordInput.value = '';
      DOM.wordInput.blur();
      DOM.btnSubmitWord.disabled = true;
      DOM.turnStatusHint.className = 'turn-status-hint';
      DOM.turnStatusHint.textContent = t('turn_waiting_for', { name });
    }
  } else {
    // Spectator mode: keep input hidden, show spectator status hint & reactions
    DOM.wordForm.style.display = 'none';
    DOM.queueControlBar.style.display = 'flex';
    if (DOM.spectatorReactionsBar) DOM.spectatorReactionsBar.style.display = 'flex';
    DOM.turnStatusHint.className = 'turn-status-hint spectator';
    DOM.turnStatusHint.textContent = t('turn_spectating_active', { name, prompt: prompt.toUpperCase() });
  }

  startLocalCountdown(turnTime, state.activeTurnRemaining);
  updateBombHeatBadge(state.roomState);
  renderAlphabetTrack(state.roomState);
});

// Fast real-time typing synchronization: renders floating text below the active user's icon
socket.on('player_typing', ({ playerId, text }) => {
  if (!state.roomState || state.roomState.status !== 'in_game') return;
  renderFloatingWord(text, state.roomState.currentPrompt, state.roomState.currentTurnIndex);
});

socket.on('turn_time_penalty', ({ remaining, total }) => {
  startLocalCountdown(total, remaining);
  if (DOM.bombRingProgress) {
    DOM.bombRingProgress.style.stroke = 'var(--accent-red)';
    DOM.bombRingProgress.style.filter = 'drop-shadow(0 0 10px #ff4757)';
    setTimeout(() => {
      if (DOM.bombRingProgress) {
        DOM.bombRingProgress.style.stroke = '';
        DOM.bombRingProgress.style.filter = '';
      }
    }, 400);
  }
});

socket.on('word_accepted', ({ playerId, name, word, prompt, nextTurnTime, usedLetters }) => {
  sounds.wordSuccess();
  clearAllFloatingWords();
  showToast(`✓ ${name}: "${word.toUpperCase()}"`, 'success');
  // Visual pulse on bomb
  DOM.bombSphere.style.transform = 'scale(1.1)';
  setTimeout(() => {
    DOM.bombSphere.style.transform = '';
  }, 200);

  if (state.roomState) {
    if (nextTurnTime) state.roomState.currentTurnTime = nextTurnTime;
    if (state.roomState.gamePlayers && usedLetters) {
      const gp = state.roomState.gamePlayers.find(p => p.id === playerId);
      if (gp) gp.usedLetters = usedLetters;
    }
    updateBombHeatBadge(state.roomState);
    renderArena(state.roomState);
  }
});

socket.on('alphabet_completed', ({ playerId, name, lives }) => {
  sounds.bonusHeart();
  fireConfetti();
  showToast(t('toast_alphabet_done', { name }), 'success');

  if (state.roomState?.gamePlayers) {
    const gp = state.roomState.gamePlayers.find(p => p.id === playerId);
    if (gp) {
      gp.lives = lives;
      gp.usedLetters = [];
    }
  }

  if (playerId === state.myId && DOM.alphabetTrack) {
    DOM.alphabetTrack.classList.add('completed-pulse');
    setTimeout(() => {
      DOM.alphabetTrack.classList.remove('completed-pulse');
    }, 1000);
  }

  if (state.roomState) {
    renderArena(state.roomState);
    renderAlphabetTrack(state.roomState);
  }
});

socket.on('word_rejected', ({ word, reason, penalty }) => {
  sounds.wordError();
  const msg = penalty
    ? t('toast_word_rejected_penalty', { word })
    : t('toast_word_rejected', { word, reason: tReason(reason) });
  showToast(msg, 'error');
  // Shake word input
  DOM.wordInput.style.borderColor = 'var(--accent-red)';
  setTimeout(() => {
    DOM.wordInput.style.borderColor = '';
  }, 400);
});

// Spawn layered bomb explosion animation (flash, shockwave, fireball, radial sparks, billowing smoke & camera shake)
function triggerBombExplosion() {
  const layer = DOM.bombExplosionLayer;
  if (layer) {
    layer.innerHTML = '';

    const frag = document.createDocumentFragment();

    // 1. Expanding shockwave ring
    const shockwave = document.createElement('div');
    shockwave.className = 'exp-shockwave';
    frag.appendChild(shockwave);

    // 2. Fiery core fireball
    const fireball = document.createElement('div');
    fireball.className = 'exp-fireball';
    frag.appendChild(fireball);

    // 3. Blinding white-hot center flash
    const flash = document.createElement('div');
    flash.className = 'exp-flash';
    frag.appendChild(flash);

    // 4. Radial flying sparks & glowing embers (22 streaks)
    const sparkColors = ['#fff2a6', '#ffd32a', '#ffa502', '#ff6b2b', '#ff4757'];
    const sparkCount = 22;
    for (let i = 0; i < sparkCount; i++) {
      const angle = (Math.PI * 2 * i) / sparkCount + (Math.random() - 0.5) * 0.28;
      const dist = 95 + Math.random() * 115;
      const dx = Math.cos(angle) * dist;
      const dy = Math.sin(angle) * dist;
      const deg = (angle * 180) / Math.PI;
      const spark = document.createElement('div');
      spark.className = 'exp-spark';
      spark.style.setProperty('--dx', `${dx.toFixed(1)}px`);
      spark.style.setProperty('--dy', `${dy.toFixed(1)}px`);
      spark.style.setProperty('--rot', `${deg.toFixed(1)}deg`);
      spark.style.setProperty('--len', `${(14 + Math.random() * 18).toFixed(0)}px`);
      spark.style.setProperty('--thick', `${(2.6 + Math.random() * 2.4).toFixed(1)}px`);
      spark.style.setProperty('--col', sparkColors[i % sparkColors.length]);
      spark.style.setProperty('--dur', `${(0.38 + Math.random() * 0.34).toFixed(2)}s`);
      spark.style.setProperty('--delay', `${(Math.random() * 0.05).toFixed(2)}s`);
      frag.appendChild(spark);
    }

    // 5. Billowing charcoal smoke puffs drifting outward & slightly upward
    const smokeCount = 7;
    for (let i = 0; i < smokeCount; i++) {
      const angle = (Math.PI * 2 * i) / smokeCount + (Math.random() - 0.5) * 0.45;
      const dist = 42 + Math.random() * 58;
      const dx = Math.cos(angle) * dist;
      const dy = Math.sin(angle) * dist - 18;
      const puff = document.createElement('div');
      puff.className = 'exp-smoke';
      puff.style.setProperty('--dx', `${dx.toFixed(1)}px`);
      puff.style.setProperty('--dy', `${dy.toFixed(1)}px`);
      puff.style.setProperty('--size', `${(56 + Math.random() * 44).toFixed(0)}px`);
      puff.style.setProperty('--scale', `${(1.5 + Math.random() * 0.85).toFixed(2)}`);
      puff.style.setProperty('--dur', `${(0.78 + Math.random() * 0.32).toFixed(2)}s`);
      puff.style.setProperty('--delay', `${(0.06 + Math.random() * 0.1).toFixed(2)}s`);
      frag.appendChild(puff);
    }

    layer.appendChild(frag);
    setTimeout(() => {
      if (layer) layer.innerHTML = '';
    }, 1150);
  }

  // Bomb & fuse recoil animation
  if (DOM.bombSphere) {
    DOM.bombSphere.classList.remove('exploding');
    void DOM.bombSphere.offsetWidth;
    DOM.bombSphere.classList.add('exploding');
    setTimeout(() => DOM.bombSphere?.classList.remove('exploding'), 900);
  }
  if (DOM.bombFuseSvg) {
    DOM.bombFuseSvg.classList.remove('exploding');
    void DOM.bombFuseSvg.offsetWidth;
    DOM.bombFuseSvg.classList.add('exploding');
    setTimeout(() => DOM.bombFuseSvg?.classList.remove('exploding'), 900);
  }

  // Arena impact camera shake
  if (DOM.arenaCircle) {
    DOM.arenaCircle.classList.remove('explosion-shake');
    void DOM.arenaCircle.offsetWidth;
    DOM.arenaCircle.classList.add('explosion-shake');
    setTimeout(() => DOM.arenaCircle?.classList.remove('explosion-shake'), 520);
  }

  // Brief warm blast flash across screen
  const screenFlash = document.createElement('div');
  screenFlash.className = 'explosion-screen-flash';
  document.body.appendChild(screenFlash);
  setTimeout(() => screenFlash.remove(), 450);
}

socket.on('player_exploded', ({ name, remainingLives, isEliminated }) => {
  sounds.explosion();
  clearAllFloatingWords();
  stopLocalCountdown();
  DOM.bombSphere.classList.remove('urgent');
  if (DOM.bombFuseSvg) DOM.bombFuseSvg.classList.remove('urgent');
  updateBombFuse(0, false);
  triggerBombExplosion();

  const msg = isEliminated
    ? t('toast_kaboom_eliminated', { name })
    : t('toast_kaboom_lives', { name, lives: remainingLives });
  showToast(msg, 'error');
});

socket.on('solo_training_over', ({ name, wordsGuessed, message }) => {
  sounds.explosion();
  clearAllFloatingWords();
  stopLocalCountdown();
  if (DOM.bombRingProgress) DOM.bombRingProgress.style.strokeDashoffset = '0';
  DOM.bombSphere.classList.remove('urgent');
  if (DOM.bombFuseSvg) DOM.bombFuseSvg.classList.remove('urgent');
  updateBombFuse(1, false);
  DOM.bombArrowWrapper.style.display = 'none';

  showToast(t('solo_finished_toast', { count: wordsGuessed }), 'info');
  DOM.turnStatusHint.className = 'turn-status-hint';
  DOM.turnStatusHint.textContent = t('solo_finished_hint', { count: wordsGuessed });
});

socket.on('game_won', ({ winnerId, winnerName, avatar, score, lastWordSuggestion }) => {
  sounds.victory();
  fireConfetti();
  clearAllFloatingWords();
  stopLocalCountdown();
  if (DOM.bombRingProgress) DOM.bombRingProgress.style.strokeDashoffset = '0';
  DOM.bombSphere.classList.remove('urgent');
  if (DOM.bombFuseSvg) DOM.bombFuseSvg.classList.remove('urgent');
  updateBombFuse(1, false);
  DOM.bombArrowWrapper.style.display = 'none';

  DOM.victoryWinnerAvatar.innerHTML = renderAvatarSvg(avatar, 110, true);
  DOM.victoryWinnerName.textContent = t('victory_won', { name: winnerName });

  if (state.roomState) {
    state.roomState.status = 'game_over';
    state.roomState.lastWordSuggestion = lastWordSuggestion || null;
  }

  if (lastWordSuggestion) {
    startSuggestionRotation(lastWordSuggestion);
  }

  DOM.victoryOverlay.classList.add('open');

  setTimeout(() => {
    DOM.victoryOverlay.classList.remove('open');
  }, 5500);
});

function stopLocalCountdown() {
  if (state.localTimerInterval) {
    clearInterval(state.localTimerInterval);
    state.localTimerInterval = null;
  }
  if (state.localTimerRaf) {
    cancelAnimationFrame(state.localTimerRaf);
    state.localTimerRaf = null;
  }
}

// Smooth 60fps local timer for bomb ring, burning wick, spark tip & urgent tick sounds
function startLocalCountdown(totalSec, initialRemaining = totalSec) {
  stopLocalCountdown();
  const safeTotal = Math.max(0.1, Number(totalSec) || 15);
  const startRemaining = Math.max(0, Math.min(safeTotal, Number(initialRemaining)));
  const startPerf = performance.now();
  let lastTickSec = Math.ceil(startRemaining);

  state.activeTurnTotal = safeTotal;
  state.activeTurnRemaining = startRemaining;
  updateBombTimerRing(startRemaining, safeTotal);

  const frame = (now) => {
    const elapsedSec = (now - startPerf) / 1000;
    const remaining = Math.max(0, startRemaining - elapsedSec);
    state.activeTurnRemaining = remaining;

    updateBombTimerRing(remaining, safeTotal);

    // Urgent tick sound once per integer second
    const currentSec = Math.ceil(remaining);
    if (currentSec !== lastTickSec && currentSec > 0) {
      lastTickSec = currentSec;
      const urgency = 1 - (remaining / safeTotal);
      sounds.tick(urgency);
    }

    // Urgency shake on bomb & fuse when under 25% time
    const isUrgent = (remaining / safeTotal) < 0.25 && remaining > 0;
    DOM.bombSphere.classList.toggle('urgent', isUrgent);
    if (DOM.bombFuseSvg) DOM.bombFuseSvg.classList.toggle('urgent', isUrgent);

    if (remaining > 0 && state.roomState?.status === 'in_game') {
      state.localTimerRaf = requestAnimationFrame(frame);
    } else {
      state.localTimerRaf = null;
    }
  };

  state.localTimerRaf = requestAnimationFrame(frame);
}

// Update braided fuse burn length and live spark position along the fuse curve
function updateBombFuse(fraction, isLit = false) {
  const clamped = Math.max(0, Math.min(1, Number(fraction) || 0));

  if (DOM.bombFuseMaskPath) {
    // Path goes from cap base (0) to outer tip (100); offset burns from tip down toward cap
    const offset = 100 * (1 - clamped);
    DOM.bombFuseMaskPath.style.strokeDashoffset = offset.toFixed(2);
  }

  if (DOM.bombFuseSpark && DOM.bombFusePath) {
    if (!isLit || clamped <= 0.01) {
      DOM.bombFuseSpark.style.display = 'none';
    } else {
      const totalLen = DOM.bombFusePath.getTotalLength();
      const pt = DOM.bombFusePath.getPointAtLength(totalLen * clamped);
      DOM.bombFuseSpark.setAttribute('transform', `translate(${pt.x.toFixed(1)}, ${pt.y.toFixed(1)})`);
      DOM.bombFuseSpark.style.display = '';
    }
  }
}

// Update SVG timer ring chart & burning wick around the central BOMB
function updateBombTimerRing(remaining, total) {
  if (!state.roomState || state.roomState.status !== 'in_game' || !DOM.bombRingProgress) return;

  const fraction = Math.max(0, Math.min(1, remaining / total));
  const circumference = 641; // 2 * Math.PI * 102
  const offset = circumference * (1 - fraction);

  DOM.bombRingProgress.style.strokeDashoffset = offset;
  if (fraction > 0.5) {
    DOM.bombRingProgress.style.stroke = 'var(--accent-green)';
  } else if (fraction > 0.2) {
    DOM.bombRingProgress.style.stroke = 'var(--accent-orange)';
  } else {
    DOM.bombRingProgress.style.stroke = 'var(--accent-red)';
  }

  updateBombFuse(fraction, true);
}

const ALPHABET_LIST = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

// --- ARENA CIRCLE RENDERING & LAYOUT ---
function renderArena(roomState) {
  const isPlaying = roomState.status === 'in_game';
  const players = isPlaying ? roomState.gamePlayers : roomState.players.filter(p => p.isQueued);
  const total = players.length;

  // Update bomb prompt (preserve rotating missed-word suggestion while waiting/game_over/starting)
  if (isPlaying && roomState.currentPrompt) {
    DOM.bombPrompt.className = 'bomb-prompt';
    DOM.bombPrompt.textContent = roomState.currentPrompt.toUpperCase();
  } else if (roomState.lastWordSuggestion) {
    stopLocalCountdown();
    updateBombFuse(1, false);
    startSuggestionRotation(roomState.lastWordSuggestion);
  } else {
    stopLocalCountdown();
    updateBombFuse(1, false);
    clearSuggestionRotation();
    DOM.bombPrompt.className = 'bomb-prompt';
    DOM.bombPrompt.textContent = '💣';
  }

  // Clear previous player slots
  DOM.playersContainer.innerHTML = '';

  if (total === 0) {
    DOM.bombArrowWrapper.style.display = 'none';
    return;
  }

  // Circle radius math (matching the 86% dashed guide circle around the bomb)
  const arenaRect = DOM.arenaCircle.getBoundingClientRect();
  const radius = Math.round((Math.min(arenaRect.width, arenaRect.height) * 0.86) / 2);

  players.forEach((p, idx) => {
    // Equidistant angle around circle (starts top center, proceeds clockwise)
    const angle = (2 * Math.PI * idx) / total - Math.PI / 2;
    const x = Math.round(radius * Math.cos(angle));
    const y = Math.round(radius * Math.sin(angle));

    const isActive = isPlaying && roomState.currentTurnIndex === idx;
    const isEliminated = isPlaying && !p.isAlive;
    const hasCrown = p.score > 0;

    // Render Hearts
    let heartsHtml = '';
    if (isPlaying) {
      const maxLives = p.maxLives || 3;
      for (let h = 0; h < maxLives; h++) {
        const isLost = h >= p.lives;
        heartsHtml += `<span class="heart-icon ${isLost ? 'lost' : ''}">${isLost ? '🖤' : '❤️'}</span>`;
      }
    } else {
      const winsText = p.score > 0
        ? (p.score === 1 ? t('wins_one') : t('wins_many', { n: p.score }))
        : '';
      heartsHtml = `<span style="font-size: 0.72rem; color: var(--accent-gold); font-weight: 700;">${escapeHtml(winsText)}</span>`;
    }

    // Alphabet: number of letters left to guess, and orbit letters when >= 10 guessed
    const usedLetters = p.usedLetters || [];
    const usedSet = new Set(usedLetters);
    const usedCount = usedLetters.length;
    const lettersLeft = Math.max(0, 26 - usedCount);

    let orbitHtml = '';
    if (isPlaying && usedCount >= 10 && lettersLeft > 0) {
      const remainingLetters = ALPHABET_LIST.filter(ch => !usedSet.has(ch));
      const remTotal = remainingLetters.length;
      const orbitLetters = remainingLetters.map((ch, i) => {
        const theta = (2 * Math.PI * i) / remTotal - Math.PI / 2;
        const ox = Math.round(38 * Math.cos(theta));
        const oy = Math.round(38 * Math.sin(theta));
        return `<span class="avatar-orbit-letter" style="left: calc(50% + ${ox}px); top: calc(50% + ${oy}px);">${ch}</span>`;
      }).join('');
      orbitHtml = `<div class="avatar-orbit-letters">${orbitLetters}</div>`;
    }

    const isBottomThird = Math.sin(angle) >= 0.45;
    const slot = document.createElement('div');
    slot.id = `player-slot-${idx}`;
    slot.className = `player-slot ${isActive ? 'active' : ''} ${isEliminated ? 'eliminated' : ''} ${p.disconnected ? 'disconnected' : ''} ${isBottomThird ? 'word-above' : ''}`;
    slot.style.left = `calc(50% + ${x}px)`;
    slot.style.top = `calc(50% + ${y}px)`;
    if (isActive) {
      slot.style.transform = 'scale(1.18)';
    }

    slot.innerHTML = `
      <div class="player-avatar-ring">
        ${orbitHtml}
        <div class="player-avatar-inner">
          ${hasCrown ? '<div class="player-crown-badge">👑</div>' : ''}
          ${renderAvatarSvg(p.avatar, 54)}
        </div>
        ${p.disconnected ? '<div class="player-disconnected-badge" title="Connection lost — holding seat">📡</div>' : ''}
      </div>
      <div class="player-name-tag">${escapeHtml(p.name)}</div>
      <div class="player-hearts">${heartsHtml}</div>
      ${isPlaying ? `<div class="player-alphabet-badge">${lettersLeft}</div>` : ''}
      <div class="player-floating-word" id="player-floating-word-${idx}" style="display: none;"></div>
    `;

    DOM.playersContainer.appendChild(slot);

    if (isPlaying && roomState.currentTypedText && isActive) {
      renderFloatingWord(roomState.currentTypedText, roomState.currentPrompt, idx);
    }
  });

  // Update arrow direction and active slot
  updateArrowAndActivePlayer(roomState.currentTurnIndex);
  updateBombHeatBadge(roomState);
}

// --- HEAT / SPEED MULTIPLIER & ALPHABET MASTERY ---
function updateBombHeatBadge(roomState) {
  if (!DOM.bombHeatBadge) return;
  if (roomState && roomState.status === 'in_game') {
    const baseTime = roomState.settings?.turnTime || 15;
    const curTime = roomState.currentTurnTime || baseTime;
    // Heat modifier: if player has 10% less time to guess then the round is 1.1x etc.
    const heat = Math.max(1.0, baseTime / curTime);
    DOM.bombHeatBadge.textContent = `${heat.toFixed(1)}x`;
    DOM.bombHeatBadge.style.display = 'block';
    if (heat >= 1.5) {
      DOM.bombHeatBadge.classList.add('high-heat');
    } else {
      DOM.bombHeatBadge.classList.remove('high-heat');
    }
  } else {
    DOM.bombHeatBadge.style.display = 'none';
  }
}

function renderAlphabetTrack(roomState) {
  // Alphabet track bar replaced by in-arena avatar orbit letters
}

// Function to immediately orient the arrow and active player highlight
function updateArrowAndActivePlayer(turnIndex) {
  if (!state.roomState) return;
  const isPlaying = state.roomState.status === 'in_game';
  const players = isPlaying ? state.roomState.gamePlayers : state.roomState.players;
  const total = players ? players.length : 0;

  if (isPlaying && total > 0 && typeof turnIndex === 'number' && turnIndex >= 0) {
    DOM.bombArrowWrapper.style.display = 'block';
    // Pointer SVG points straight UP at 0deg. Player idx is at (360 * idx / total) deg clockwise from top!
    const deg = (360 * turnIndex) / total;
    DOM.bombArrowWrapper.style.transform = `translate(-50%, -50%) rotate(${deg}deg)`;

    // Update active highlight class on player slots
    players.forEach((_, idx) => {
      const slot = document.getElementById(`player-slot-${idx}`);
      if (slot) {
        if (idx === turnIndex) {
          slot.classList.add('active');
        } else {
          slot.classList.remove('active');
        }
      }
    });
  } else {
    DOM.bombArrowWrapper.style.display = 'none';
  }
}

// Adjust circle layout on window resize
window.addEventListener('resize', () => {
  if (state.roomState) {
    renderArena(state.roomState);
  }
});

// Missed Word Suggestions (displayed where the string was, rotating every 10s)
function clearSuggestionRotation() {
  if (state.suggestionTimer) {
    clearInterval(state.suggestionTimer);
    state.suggestionTimer = null;
  }
  state.currentSuggestions = [];
  state.currentSuggestionPrompt = '';
  state.suggestionIndex = 0;
}

function renderCurrentSuggestion(animate = true) {
  if (state.roomState && state.roomState.status === 'in_game') {
    clearSuggestionRotation();
    return;
  }
  const word = state.currentSuggestions[state.suggestionIndex];
  if (!word || !DOM.bombPrompt) return;

  // Scale font size neatly so longer words stay centered inside the circular bomb
  let sizeClass = '';
  if (word.length >= 11) {
    sizeClass = ' len-xl';
  } else if (word.length >= 8) {
    sizeClass = ' len-lg';
  }

  DOM.bombPrompt.className = `bomb-prompt suggestion${sizeClass}`;
  DOM.bombPrompt.innerHTML = highlightPromptMatches(word, state.currentSuggestionPrompt);
  if (animate) {
    DOM.bombPrompt.classList.remove('pop');
    void DOM.bombPrompt.offsetWidth;
    DOM.bombPrompt.classList.add('pop');
  }
}

function startSuggestionRotation(suggestionData) {
  if (!suggestionData || !suggestionData.prompt) {
    clearSuggestionRotation();
    if (state.roomState?.status !== 'in_game' && DOM.bombPrompt) {
      DOM.bombPrompt.className = 'bomb-prompt';
      DOM.bombPrompt.textContent = '💣';
    }
    return;
  }

  const prompt = suggestionData.prompt;
  const list = (suggestionData.suggestions && suggestionData.suggestions.length > 0)
    ? suggestionData.suggestions
    : (suggestionData.word ? [suggestionData.word] : []);

  if (list.length === 0) return;

  // Already cycling this exact prompt — keep timer intact and ensure DOM still shows current word
  const alreadyActive = state.currentSuggestionPrompt === prompt &&
    state.currentSuggestions.length === list.length &&
    (state.suggestionTimer || list.length === 1);
  if (alreadyActive) {
    if (DOM.bombPrompt && !DOM.bombPrompt.classList.contains('suggestion')) {
      renderCurrentSuggestion(false);
    }
    return;
  }

  clearSuggestionRotation();
  state.currentSuggestionPrompt = prompt;
  state.currentSuggestions = list;
  state.suggestionIndex = 0;

  renderCurrentSuggestion(true);

  // Cycle to a new suggestion every 10 seconds while players are queueing up
  if (list.length > 1) {
    state.suggestionTimer = setInterval(() => {
      if (state.roomState && state.roomState.status === 'in_game') {
        clearSuggestionRotation();
        return;
      }
      state.suggestionIndex = (state.suggestionIndex + 1) % state.currentSuggestions.length;
      renderCurrentSuggestion(true);
    }, 10000);
  }
}

// Render Bottom Controls (Queue vs Input)
function renderControls(roomState) {
  const isPlaying = roomState.status === 'in_game';
  const myGamePlayer = roomState.gamePlayers ? roomState.gamePlayers.find(p => p.id === state.myId) : null;
  const isAliveInGame = isPlaying && myGamePlayer && myGamePlayer.isAlive;

  if (!isPlaying) {
    if (DOM.alphabetTrack) DOM.alphabetTrack.style.display = 'none';
    if (DOM.spectatorReactionsBar) DOM.spectatorReactionsBar.style.display = 'none';
    DOM.queueControlBar.style.display = 'flex';
    DOM.wordForm.style.display = 'none';
    DOM.turnStatusHint.style.display = 'none';
    if (DOM.soloActiveBar) DOM.soloActiveBar.style.display = 'none';

    // Show suggestion in bomb prompt if available from last match
    if (roomState.lastWordSuggestion) {
      startSuggestionRotation(roomState.lastWordSuggestion);
    } else {
      clearSuggestionRotation();
      if (DOM.bombPrompt) {
        DOM.bombPrompt.className = 'bomb-prompt';
        DOM.bombPrompt.textContent = '💣';
      }
    }

    // Queue button status
    const myPlayer = roomState.players.find(p => p.id === state.myId);
    const isQueued = myPlayer?.isQueued;

    if (isQueued) {
      DOM.btnQueue.className = 'btn-queue queued';
      DOM.btnQueue.textContent = roomState.isSoloTraining ? t('btn_solo_queued') : t('btn_queued');
    } else {
      DOM.btnQueue.className = 'btn-queue';
      DOM.btnQueue.textContent = roomState.isSoloTraining ? t('btn_solo_start') : t('btn_queue');
    }

    if (roomState.status === 'starting') {
      DOM.countdownBanner.style.display = 'flex';
    } else {
      DOM.countdownBanner.style.display = 'none';
    }
  } else if (isAliveInGame) {
    clearSuggestionRotation();
    if (DOM.spectatorReactionsBar) DOM.spectatorReactionsBar.style.display = 'none';
    DOM.queueControlBar.style.display = 'none';
    const activeP = roomState.gamePlayers ? roomState.gamePlayers[roomState.currentTurnIndex] : null;
    const isMyActiveTurn = activeP && activeP.id === state.myId;
    DOM.wordForm.style.display = isMyActiveTurn ? 'flex' : 'none';
    DOM.turnStatusHint.style.display = 'block';
    renderAlphabetTrack(roomState);
    if (DOM.soloActiveBar) {
      DOM.soloActiveBar.style.display = roomState.isSoloTraining ? 'flex' : 'none';
    }
  } else {
    // Spectating: joined mid-round, was eliminated, or rejoined after leaving/closing
    clearSuggestionRotation();
    if (DOM.alphabetTrack) DOM.alphabetTrack.style.display = 'none';
    if (DOM.spectatorReactionsBar) DOM.spectatorReactionsBar.style.display = 'flex';
    DOM.wordForm.style.display = 'none';
    DOM.queueControlBar.style.display = 'flex';
    DOM.turnStatusHint.style.display = 'block';
    DOM.countdownBanner.style.display = 'none';
    if (DOM.soloActiveBar) DOM.soloActiveBar.style.display = 'none';

    if (myGamePlayer && !myGamePlayer.isAlive) {
      DOM.turnStatusHint.className = 'turn-status-hint spectator';
      DOM.turnStatusHint.textContent = t('turn_eliminated_spectating');
    } else {
      DOM.turnStatusHint.className = 'turn-status-hint spectator';
      DOM.turnStatusHint.textContent = t('turn_spectating_progress');
    }

    const myPlayer = roomState.players.find(p => p.id === state.myId);
    const isQueued = myPlayer?.isQueued;

    if (isQueued) {
      DOM.btnQueue.className = 'btn-queue queued';
      DOM.btnQueue.textContent = t('btn_queued_next');
    } else {
      DOM.btnQueue.className = 'btn-queue';
      DOM.btnQueue.textContent = t('btn_queue');
    }
  }
}

function renderLobbyRoster(roomState) {
  if (!roomState || !roomState.players) return;
  const players = roomState.players;
  const totalCount = players.length;
  const queuedCount = players.filter(p => p.isQueued).length;

  if (DOM.btnToggleRoster) {
    DOM.btnToggleRoster.style.display = 'flex';
  }
  if (DOM.rosterBadge) {
    DOM.rosterBadge.textContent = totalCount;
  }
  if (DOM.rosterDrawerBadge) {
    DOM.rosterDrawerBadge.textContent = totalCount === 1
      ? t('room_player_one', { n: totalCount })
      : t('room_player_many', { n: totalCount });
  }
  if (DOM.rosterQueueStatusText) {
    DOM.rosterQueueStatusText.textContent = t('queued_long', { queued: queuedCount, total: totalCount });
  }
  if (DOM.lobbyQueueCount) {
    DOM.lobbyQueueCount.textContent = t('queued_short', { queued: queuedCount, total: totalCount });
  }

  // Detailed roster in drawer
  if (DOM.rosterPlayersList) {
    DOM.rosterPlayersList.innerHTML = players.map(p => {
      const isMe = p.id === state.myId;
      const safeName = escapeHtml(p.name);
      const isActiveWin = p.activeWindow !== undefined ? p.activeWindow : p.isActiveWindow;
      const activeWindowDot = p.disconnected
        ? `<span class="status-indicator-dot inactive" title="${escapeHtml(t('roster_reconnecting'))}"></span>`
        : isActiveWin
          ? `<span class="status-indicator-dot active" title="${escapeHtml(t('roster_active'))}"></span>`
          : `<span class="status-indicator-dot inactive" title="${escapeHtml(t('roster_away'))}"></span>`;
      const statusText = p.disconnected ? t('roster_reconnecting') : (isActiveWin ? t('roster_active') : t('roster_away'));
      const hostBadge = p.isHost ? ' <span title="Host">👑</span>' : '';
      const meBadge = isMe ? ` <span style="color:var(--accent-orange); font-size:0.75rem;">${escapeHtml(t('you_suffix'))}</span>` : '';
      const statusBadge = p.isQueued
        ? `<span class="roster-status-badge queued">${escapeHtml(t('roster_status_queued'))}</span>`
        : `<span class="roster-status-badge waiting">${escapeHtml(t('roster_status_waiting'))}</span>`;

      return `
        <div class="roster-player-item ${isMe ? 'self' : ''}">
          <div class="roster-player-info">
            <div class="roster-player-avatar">${renderAvatarSvg(p.avatar, 32)}</div>
            <div class="roster-player-meta">
              <div class="roster-player-name">${safeName}${hostBadge}${meBadge}</div>
              <div class="roster-sub-meta">
                ${activeWindowDot}
                <span>${statusText}</span>
                ${p.score > 0 ? `<span>• 🏆 ${p.score}</span>` : ''}
              </div>
            </div>
          </div>
          <div>${statusBadge}</div>
        </div>
      `;
    }).join('');
  }
}

// --- SPECTATOR FLOATING REACTIONS (#11) ---
function spawnFloatingReaction(emoji, senderName) {
  if (!DOM.reactionsLayer) return;
  const el = document.createElement('div');
  el.className = 'floating-reaction';
  const leftPct = 15 + Math.random() * 70;
  const driftX = Math.round((Math.random() - 0.5) * 90);
  const rotDeg = Math.round((Math.random() - 0.5) * 26);
  el.style.left = `${leftPct}%`;
  el.style.setProperty('--rx', `${driftX}px`);
  el.style.setProperty('--rrot', `${rotDeg}deg`);
  el.innerHTML = `
    <span class="floating-reaction-emoji">${escapeHtml(emoji)}</span>
    ${senderName ? `<span class="floating-reaction-name">${escapeHtml(senderName)}</span>` : ''}
  `;
  DOM.reactionsLayer.appendChild(el);
  setTimeout(() => el.remove(), 2300);
}

if (DOM.spectatorReactionsBar) {
  DOM.spectatorReactionsBar.addEventListener('click', (e) => {
    const btn = e.target.closest('.btn-reaction');
    if (!btn) return;
    const now = Date.now();
    if (now - state.lastReactionSentAt < 350) return;
    state.lastReactionSentAt = now;
    const emoji = btn.dataset.emoji;
    if (emoji) {
      socket.emit('spectator_reaction', { emoji });
    }
  });
}

// Roster drawer toggle
if (DOM.btnToggleRoster) {
  DOM.btnToggleRoster.addEventListener('click', () => {
    DOM.rosterDrawer.classList.toggle('minimized');
  });
}
if (DOM.rosterCloseBtn) {
  DOM.rosterCloseBtn.addEventListener('click', () => {
    DOM.rosterDrawer.classList.add('minimized');
  });
}

// --- HOST SETTINGS & NON-HOST MATCH RULES VIEW ---
function applySettingsModalPermissions() {
  const isHost = !!state.isHost;
  if (DOM.settingsModalTitle) {
    DOM.settingsModalTitle.textContent = isHost ? t('settings_host_title') : t('settings_rules_title');
  }
  if (DOM.settingsReadonlyHint) {
    DOM.settingsReadonlyHint.style.display = isHost ? 'none' : 'block';
  }
  if (DOM.btnSaveSettings) {
    DOM.btnSaveSettings.style.display = isHost ? '' : 'none';
  }
  if (DOM.settingsForm) {
    DOM.settingsForm.classList.toggle('readonly-mode', !isHost);
    const controls = DOM.settingsForm.querySelectorAll('input, select');
    controls.forEach(ctrl => {
      if (!isHost) {
        ctrl.disabled = true;
      } else if (ctrl !== DOM.settingDifficulty) {
        ctrl.disabled = false;
      }
    });
  }
  updateDifficultySliderState();
}

function openSettingsModal() {
  if (!state.roomState?.settings) return;
  syncSettingsModal(state.roomState.settings, true);
  applySettingsModalPermissions();
  DOM.settingsModal.classList.add('open');
}

DOM.btnOpenSettings.addEventListener('click', () => {
  openSettingsModal();
});

DOM.settingsModalClose.addEventListener('click', () => {
  DOM.settingsModal.classList.remove('open');
});

DOM.settingDifficulty.addEventListener('input', (e) => {
  DOM.settingDifficultyVal.textContent = e.target.value;
});

function updateDifficultySliderState() {
  const isAuto = !!(DOM.settingAutoDifficulty && DOM.settingAutoDifficulty.checked);
  if (DOM.settingDifficulty) {
    DOM.settingDifficulty.disabled = isAuto || !state.isHost;
  }
  if (DOM.settingDifficultyRow) {
    DOM.settingDifficultyRow.classList.toggle('setting-disabled', isAuto);
  }
  if (isAuto) {
    const eff = state.roomState?.effectiveDifficulty;
    const numVal = typeof eff === 'number' ? eff : parseFloat(DOM.settingDifficulty.value) || 3;
    const valStr = numVal.toFixed(1);
    if (DOM.settingDifficulty) {
      DOM.settingDifficulty.step = '0.1';
      DOM.settingDifficulty.value = valStr;
    }
    DOM.settingDifficultyVal.textContent = valStr;
    if (DOM.settingDifficultyDesc) {
      DOM.settingDifficultyDesc.textContent = t('setting_diff_auto_desc', { val: valStr });
    }
  } else {
    const manualVal = state.roomState?.settings?.targetDifficulty || Math.round(parseFloat(DOM.settingDifficulty.value) || 3);
    if (DOM.settingDifficulty) {
      DOM.settingDifficulty.step = '1';
      DOM.settingDifficulty.value = manualVal;
    }
    DOM.settingDifficultyVal.textContent = manualVal;
    if (DOM.settingDifficultyDesc) {
      DOM.settingDifficultyDesc.textContent = t('setting_diff_desc');
    }
  }
}

if (DOM.settingAutoDifficulty) {
  DOM.settingAutoDifficulty.addEventListener('change', () => {
    updateDifficultySliderState();
  });
}

function syncSettingsModal(s, force = false) {
  if (!s) return;
  // For hosts actively editing the modal, don't overwrite inputs unless forced;
  // for non-hosts viewing Match Rules, keep syncing live as the host changes rules!
  if (!force && state.isHost && DOM.settingsModal && DOM.settingsModal.classList.contains('open')) {
    if (DOM.settingAutoDifficulty?.checked) {
      updateDifficultySliderState();
    }
    return;
  }
  if (DOM.settingPublicRow) {
    DOM.settingPublicRow.style.display = state.roomState?.isSoloTraining ? 'none' : 'flex';
  }
  if (DOM.settingPublic && state.roomState) {
    DOM.settingPublic.checked = !!state.roomState.isPublic;
  }
  DOM.settingLives.value = s.lives;
  DOM.settingTurnTime.value = s.turnTime;
  DOM.settingDecayRate.value = s.decayRate;
  DOM.settingPenalty.checked = !!s.penalty;
  DOM.settingRepeats.checked = !!s.allowRepeats;
  DOM.settingLanguage.value = s.language || 'en';
  DOM.settingPlaces.checked = !!s.allowPlaces;
  DOM.settingNames.checked = !!s.allowNames;
  if (DOM.settingAutoDifficulty) {
    DOM.settingAutoDifficulty.checked = !!s.autoDifficulty;
  }
  DOM.settingDifficulty.value = s.targetDifficulty;
  DOM.settingDifficultyVal.textContent = s.targetDifficulty;
  updateDifficultySliderState();
  DOM.settingMaxLength.value = s.maxPromptLength;
  if (DOM.settingMaxPasses && s.maxPromptPasses !== undefined) {
    DOM.settingMaxPasses.value = s.maxPromptPasses;
  }
  DOM.settingSpectatorChat.checked = !!s.spectatorChat;
}

function getSettingsFromForm() {
  const autoDifficulty = DOM.settingAutoDifficulty ? DOM.settingAutoDifficulty.checked : false;
  const manualDiff = autoDifficulty && state.roomState?.settings?.targetDifficulty
    ? state.roomState.settings.targetDifficulty
    : (parseInt(DOM.settingDifficulty.value) || 3);
  return {
    isPublic: DOM.settingPublic ? DOM.settingPublic.checked : true,
    lives: Math.max(1, Math.min(5, parseInt(DOM.settingLives.value) || 2)),
    turnTime: Math.max(5, Math.min(40, parseInt(DOM.settingTurnTime.value) || 15)),
    decayRate: Math.max(0, Math.min(10, parseInt(DOM.settingDecayRate.value) || 3)),
    penalty: DOM.settingPenalty.checked,
    allowRepeats: DOM.settingRepeats.checked,
    language: DOM.settingLanguage.value === 'de' ? 'de' : 'en',
    allowPlaces: DOM.settingPlaces.checked,
    allowNames: DOM.settingNames.checked,
    autoDifficulty,
    targetDifficulty: Math.max(1, Math.min(10, manualDiff)),
    maxPromptLength: Math.max(2, Math.min(3, parseInt(DOM.settingMaxLength.value) || 3)),
    maxPromptPasses: parseInt(DOM.settingMaxPasses ? DOM.settingMaxPasses.value : 1),
    spectatorChat: DOM.settingSpectatorChat.checked
  };
}

// Auto-sync setting change immediately when any input or select changes
DOM.settingsForm.addEventListener('change', () => {
  if (!state.isHost) return;
  const newSettings = getSettingsFromForm();
  if (state.roomState) {
    state.roomState.settings = { ...state.roomState.settings, ...newSettings };
  }
  socket.emit('update_settings', newSettings);
});

DOM.settingsForm.addEventListener('submit', (e) => {
  e.preventDefault();
  if (!state.isHost) return;

  const newSettings = getSettingsFromForm();
  if (state.roomState) {
    state.roomState.settings = { ...state.roomState.settings, ...newSettings };
  }
  socket.emit('update_settings', newSettings);
  DOM.settingsModal.classList.remove('open');
  showToast(t('toast_settings_saved'), 'success');
});

// --- CHAT SYSTEM ---
DOM.btnToggleChat.addEventListener('click', () => {
  state.chatOpen = !state.chatOpen;
  if (state.chatOpen) {
    DOM.chatDrawer.classList.remove('minimized');
    DOM.chatUnreadBadge.style.display = 'none';
    DOM.chatInput.focus();
  } else {
    DOM.chatDrawer.classList.add('minimized');
  }
});

DOM.chatCloseBtn.addEventListener('click', () => {
  state.chatOpen = false;
  DOM.chatDrawer.classList.add('minimized');
});

DOM.chatSendBtn.addEventListener('click', sendChatMessage);
DOM.chatInput.addEventListener('keyup', (e) => {
  if (e.key === 'Enter') sendChatMessage();
});

function sendChatMessage() {
  const text = DOM.chatInput.value.trim();
  if (text) {
    socket.emit('send_chat', { text });
    DOM.chatInput.value = '';
  }
}

// Per-user chat colors: based on avatar color, brightened for dark backgrounds, guaranteed distinct per user
const CHAT_COLOR_BRIGHTEN_MAP = {
  '#576574': '#A4B0BE', // Brightened Slate
  '#9B59B6': '#C084FC', // Brightened Amethyst
  '#1E90FF': '#4DA6FF'  // Brightened Dodger Blue
};

const CHAT_FALLBACK_PALETTE = [
  '#FF6B81', // Pink
  '#FFA502', // Orange
  '#2ED573', // Mint Green
  '#4DA6FF', // Sky Blue
  '#C084FC', // Purple
  '#00D2D3', // Cyan
  '#FFD32A', // Gold
  '#FF4757', // Coral Red
  '#7BED9F', // Lime
  '#FF9F43', // Tangerine
  '#70A1FF', // Periwinkle
  '#F368E0'  // Magenta
];

function getChatSenderColor(msg) {
  const key = msg.senderId || msg.name || 'anon';
  const rawAvatarColor = msg.avatar?.color ? String(msg.avatar.color).toUpperCase() : null;
  const preferredColor = rawAvatarColor
    ? (CHAT_COLOR_BRIGHTEN_MAP[rawAvatarColor] || rawAvatarColor)
    : null;

  // Collect colors currently claimed by OTHER users in this room
  const usedByOthers = new Set();
  for (const [otherKey, col] of state.chatUserColors.entries()) {
    if (otherKey !== key) usedByOthers.add(col.toUpperCase());
  }

  // If this user already has a color and hasn't changed their avatar to a new free color, keep it
  if (state.chatUserColors.has(key)) {
    const existing = state.chatUserColors.get(key);
    if (!preferredColor || existing.toUpperCase() === preferredColor || usedByOthers.has(preferredColor)) {
      return existing;
    }
  }

  // Prefer their avatar color if nobody else in chat is already using it
  let chosen = null;
  if (preferredColor && !usedByOthers.has(preferredColor)) {
    chosen = preferredColor;
  } else {
    // Pick the first distinct fallback color not used by another user
    chosen = CHAT_FALLBACK_PALETTE.find(c => !usedByOthers.has(c.toUpperCase()));
    if (!chosen) {
      // Deterministic vibrant HSL color if >12 unique chatters
      let hash = 0;
      for (let i = 0; i < key.length; i++) {
        hash = ((hash << 5) - hash + key.charCodeAt(i)) | 0;
      }
      const hue = Math.abs(hash * 137) % 360;
      chosen = `hsl(${hue}, 82%, 68%)`;
    }
  }

  state.chatUserColors.set(key, chosen);
  return chosen;
}

socket.on('chat_message', (msg) => {
  const el = document.createElement('div');
  if (msg.system) {
    el.className = 'chat-msg system';
    el.textContent = msg.text;
  } else {
    el.className = 'chat-msg';
    const senderColor = getChatSenderColor(msg);
    el.innerHTML = `
      <span class="chat-msg-sender" style="color: ${senderColor};">${escapeHtml(msg.name)}:</span>
      <span class="chat-msg-text">${escapeHtml(msg.text)}</span>
    `;
  }

  DOM.chatMessages.appendChild(el);
  DOM.chatMessages.scrollTop = DOM.chatMessages.scrollHeight;

  if (!msg.system) {
    // Detect PC vs Mobile device
    const isPc = window.innerWidth >= 768 && !/Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    // User is in lobby waiting or spectating (not in active turn)
    const isPlayingActiveTurn = state.roomState?.status === 'in_game' && isMyTurn();
    const inLobby = Boolean(state.roomCode) && !isPlayingActiveTurn;

    if (isPc && inLobby) {
      // Automatically open chat for users on PC in the lobby
      state.chatOpen = true;
      DOM.chatDrawer.classList.remove('minimized');
      DOM.chatUnreadBadge.style.display = 'none';
    } else if (!state.chatOpen) {
      // Mobile users or active players: do not open automatically to prevent blocking gameplay; show badge instead
      DOM.chatUnreadBadge.style.display = 'inline-block';
    }
  }
});

socket.on('chat_error', ({ message }) => {
  showToast(message, 'error');
});

// --- TOAST FEEDBACK ---
let toastTimeout = null;
function showToast(text, type = 'success') {
  if (toastTimeout) clearTimeout(toastTimeout);
  DOM.feedbackToast.textContent = text;
  DOM.feedbackToast.className = `feedback-toast show ${type}`;

  toastTimeout = setTimeout(() => {
    DOM.feedbackToast.classList.remove('show');
  }, 2400);
}

// --- CONFETTI PARTICLE SYSTEM ---
let confettiCtx = null;
let particles = [];

function initConfetti() {
  confettiCtx = DOM.confettiCanvas.getContext('2d');
  const resize = () => {
    DOM.confettiCanvas.width = window.innerWidth;
    DOM.confettiCanvas.height = window.innerHeight;
  };
  window.addEventListener('resize', resize);
  resize();
}

function fireConfetti() {
  particles = [];
  const colors = ['#ff4757', '#ffa502', '#2ed573', '#1e90ff', '#ffd32a', '#9b59b6'];
  for (let i = 0; i < 120; i++) {
    particles.push({
      x: window.innerWidth / 2,
      y: window.innerHeight / 2,
      vx: (Math.random() - 0.5) * 18,
      vy: (Math.random() - 0.7) * 22,
      size: Math.random() * 8 + 4,
      color: colors[Math.floor(Math.random() * colors.length)],
      rotation: Math.random() * 360,
      vRot: (Math.random() - 0.5) * 15,
      gravity: 0.45,
      opacity: 1
    });
  }
  requestAnimationFrame(updateConfetti);
}

function updateConfetti() {
  if (!confettiCtx || particles.length === 0) return;
  confettiCtx.clearRect(0, 0, DOM.confettiCanvas.width, DOM.confettiCanvas.height);

  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx;
    p.y += p.vy;
    p.vy += p.gravity;
    p.rotation += p.vRot;
    p.opacity -= 0.008;

    if (p.opacity <= 0 || p.y > DOM.confettiCanvas.height) {
      particles.splice(i, 1);
      continue;
    }

    confettiCtx.save();
    confettiCtx.translate(p.x, p.y);
    confettiCtx.rotate((p.rotation * Math.PI) / 180);
    confettiCtx.globalAlpha = p.opacity;
    confettiCtx.fillStyle = p.color;
    confettiCtx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
    confettiCtx.restore();
  }

  if (particles.length > 0) {
    requestAnimationFrame(updateConfetti);
  } else {
    confettiCtx.clearRect(0, 0, DOM.confettiCanvas.width, DOM.confettiCanvas.height);
  }
}

// Utility: HTML Sanitizer
function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Start App
window.addEventListener('DOMContentLoaded', initApp);
