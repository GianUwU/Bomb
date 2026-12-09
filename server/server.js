const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const fs = require('fs');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const crypto = require('crypto');

const wordValidator = require('./wordValidator');
const syllableManager = require('./syllableManager');
const GameManager = require('./gameManager');
const authentikSync = require('./authentikSync');
const wordLog = require('./wordLog');
const skillManager = require('./skillManager');

const PORT = process.env.PORT || 3000;

const app = express();
app.set('trust proxy', 1);
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  },
  // Fast dead-tab detection (5-10s instead of Socket.IO's default 45s)
  pingInterval: 5000,
  pingTimeout: 5000
});

// Middleware
app.use(cors());
app.use(cookieParser());
app.use(express.json());

// Dynamic text-only link preview for root URL (WhatsApp, Discord, iMessage, etc.)
app.get('/', (req, res, next) => {
  const userAgent = req.headers['user-agent'] || '';
  if (!isCrawler(userAgent)) return next();

  const live = gameManager.getLiveStats();
  const activeCount = live.playersInRooms || live.playersOnline || 0;
  const roomCount = live.activeRoomsCount || 0;
  const gamesActive = live.activeGamesCount || 0;

  let statusLine = 'No active games right now — create a room to start playing.';
  if (gamesActive > 0) {
    statusLine = `${gamesActive} match${gamesActive === 1 ? '' : 'es'} in progress across ${roomCount} room${roomCount === 1 ? '' : 's'}.`;
  } else if (roomCount > 0) {
    statusLine = `${roomCount} open room${roomCount === 1 ? '' : 's'} waiting for players.`;
  }

  const title = 'Bomb Party';
  const desc = `${activeCount} active player${activeCount === 1 ? '' : 's'} right now. ${statusLine} Word game in English and German.`;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  return res.send(renderLinkPreviewHtml({ url: 'https://bomb.gian.ink/', title, desc }));
});

app.use(express.static(path.join(__dirname, '..', 'public')));

// Initialize dictionaries and syllable ratings
wordValidator.load();
syllableManager.load();

// Load word submission log + admin-approved custom words into the dictionaries
wordLog.load();
for (const lang of ['en', 'de']) {
  const added = wordValidator.addWords(lang, wordLog.getCustomWords(lang));
  if (added) console.log(`Added ${added} custom ${lang} words to dictionary`);
}
skillManager.load();

const gameManager = new GameManager(io);

// Persistent SSO session store
const SESSIONS_FILE = path.join(__dirname, '..', 'data', 'sessions.json');
const ssoSessions = new Map();

function loadSessions() {
  try {
    if (fs.existsSync(SESSIONS_FILE)) {
      const data = JSON.parse(fs.readFileSync(SESSIONS_FILE, 'utf8'));
      for (const [token, user] of Object.entries(data)) {
        ssoSessions.set(token, user);
      }
      console.log(`Loaded ${ssoSessions.size} sessions from persistent store`);
    }
  } catch (err) {
    console.error('Failed to load persistent sessions:', err);
  }
}

function saveSessions() {
  try {
    const obj = {};
    for (const [token, user] of ssoSessions.entries()) {
      obj[token] = user;
    }
    fs.writeFileSync(SESSIONS_FILE, JSON.stringify(obj, null, 2), 'utf8');
  } catch (err) {
    console.error('Failed to save persistent sessions:', err);
  }
}

loadSessions();

// Helper to escape HTML characters
function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const ADMIN_USERS = (process.env.ADMIN_USERS || 'admin,akadmin')
  .split(',')
  .map(u => u.trim().toLowerCase())
  .filter(Boolean);

// Helper to extract Authentik / Authelia SSO identity
function getAuthenticIdentity(req) {
  // 1. Check direct ForwardAuth headers (if request routed via authentik middleware)
  const remoteUser = (req.headers['x-authentik-username'] || req.headers['remote-user'] || '').trim();
  const remoteName = (req.headers['x-authentik-name'] || req.headers['remote-name'] || '').trim();
  const remoteEmail = (req.headers['x-authentik-email'] || req.headers['remote-email'] || '').trim();
  const remoteGroups = (req.headers['x-authentik-groups'] || req.headers['remote-groups'] || '').trim();
  const groups = remoteGroups ? remoteGroups.split(/[|,]/).map(g => g.trim().toLowerCase()).filter(Boolean) : [];

  if (remoteUser || remoteEmail) {
    const username = remoteUser || remoteEmail.split('@')[0];
    const displayName = remoteName || username;
    const isAdmin =
      groups.includes('admins') ||
      groups.includes('authentik admins') ||
      ADMIN_USERS.includes(username.toLowerCase());

    return {
      authenticated: true,
      username,
      displayName,
      email: remoteEmail,
      groups,
      isAdmin
    };
  }

  // 2. Check session cookie
  const sessionToken = req.cookies?.bomb_session;
  if (sessionToken && ssoSessions.has(sessionToken)) {
    return ssoSessions.get(sessionToken);
  }

  return null;
}

// Admin credentials & access validation (Authentik SSO only)
function isAdminAuthorized(req) {
  const auth = getAuthenticIdentity(req);
  if (auth && auth.isAdmin) {
    return { username: auth.username, displayName: auth.displayName, groups: auth.groups };
  }
  return null;
}

// Authentik Admin Authorization Middleware
function requireAuthentikAdmin(req, res, next) {
  const adminUser = isAdminAuthorized(req);
  if (!adminUser) {
    if (req.path.startsWith('/api/')) {
      return res.status(403).json({ error: 'Forbidden: Admin access required' });
    }
    return res.status(403).send(`
      <!DOCTYPE html>
      <html>
      <head><meta charset="UTF-8"><title>403 Forbidden</title><link rel="stylesheet" href="/style.css"></head>
      <body style="display:flex; align-items:center; justify-content:center; min-height:100vh; font-family:sans-serif; background:#0f172a; color:#fff;">
        <div style="text-align:center; padding:30px; background:#1e293b; border-radius:16px; border:1px solid #334155; max-width:420px; box-shadow:0 8px 30px rgba(0,0,0,0.5);">
          <div style="font-size:3rem; margin-bottom:10px;">🔒</div>
          <h1 style="color:#ff4757; margin-bottom:10px; font-size:1.5rem;">403 Forbidden</h1>
          <p style="color:#94a3b8; margin-bottom:20px; line-height:1.5;">Access to the admin console is restricted to administrators via SSO.</p>
          <a href="/" style="display:inline-block; padding:10px 20px; background:#3b82f6; color:#fff; border-radius:8px; text-decoration:none; font-weight:600;">Return to Game</a>
        </div>
      </body>
      </html>
    `);
  }

  req.adminUser = adminUser;
  next();
}

// 1. Auth check endpoint
app.get('/api/auth/me', async (req, res) => {
  const auth = getAuthenticIdentity(req);
  if (auth) {
    try {
      const profile = await authentikSync.getUserProfile(auth.username);
      if (profile) {
        if (profile.nickname) auth.displayName = profile.nickname;
        if (profile.nickname) auth.nickname = profile.nickname;
        if (profile.avatar) auth.avatar = profile.avatar;
      }
    } catch (err) {}
    return res.json(auth);
  }
  return res.json({ authenticated: false });
});

// 2. Authentik SSO trigger route
app.get('/auth/login', async (req, res) => {
  const username = (
    req.headers['x-authentik-username'] ||
    req.headers['remote-user'] ||
    ''
  ).trim();
  const rawDisplayName = (
    req.headers['x-authentik-name'] ||
    req.headers['remote-name'] ||
    username
  ).trim();
  const email = (
    req.headers['x-authentik-email'] ||
    req.headers['remote-email'] ||
    ''
  ).trim();

  let redirectTarget = '/';
  if (req.query.redirect && req.query.redirect.startsWith('/') && !req.query.redirect.startsWith('//')) {
    redirectTarget = req.query.redirect;
  } else if (req.headers.referer) {
    try {
      const refUrl = new URL(req.headers.referer, 'https://bomb.gian.ink');
      if (refUrl.pathname && refUrl.pathname !== '/auth/login') {
        redirectTarget = refUrl.pathname;
      }
    } catch (_) {}
  }

  if (!username) {
    return res.redirect(`${redirectTarget}?auth=no_user`);
  }

  const groupsHeader = (
    req.headers['x-authentik-groups'] ||
    req.headers['remote-groups'] ||
    ''
  ).trim();
  const groups = groupsHeader ? groupsHeader.split(/[|,]/).map(g => g.trim().toLowerCase()).filter(Boolean) : [];
  const isAdmin =
    groups.includes('admins') ||
    groups.includes('authentik admins') ||
    ADMIN_USERS.includes(username.toLowerCase());

  let nickname = rawDisplayName || username;
  let avatar = null;
  try {
    const profile = await authentikSync.getUserProfile(username);
    if (profile) {
      if (profile.nickname) nickname = profile.nickname;
      if (profile.avatar) avatar = profile.avatar;
    }
  } catch (err) {}

  const sessionToken = crypto.randomUUID();
  const userData = {
    authenticated: true,
    username,
    displayName: nickname,
    nickname,
    avatar,
    email,
    groups,
    isAdmin
  };
  ssoSessions.set(sessionToken, userData);
  saveSessions();

  res.cookie('bomb_session', sessionToken, {
    path: '/',
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    maxAge: 365 * 24 * 60 * 60 * 1000
  });

  const sep = redirectTarget.includes('?') ? '&' : '?';
  res.redirect(`${redirectTarget}${sep}connected=1&user=${encodeURIComponent(userData.displayName)}`);
});

// Update user profile endpoint (synced directly to Authentik)
app.post('/api/user/profile', async (req, res) => {
  const auth = getAuthenticIdentity(req);
  if (!auth) {
    return res.status(401).json({ error: 'You must connect with Authentik to sync your profile across games.' });
  }

  const { nickname, avatar } = req.body || {};
  const updated = await authentikSync.updateUserProfile(auth.username, { nickname, avatar });
  if (updated) {
    auth.displayName = updated.nickname;
    auth.nickname = updated.nickname;
    if (avatar !== undefined) auth.avatar = updated.avatar;
    saveSessions();
    return res.json({ ok: true, user: auth });
  }
  return res.status(500).json({ error: 'Failed to update Authentik profile.' });
});

// 3. Logout endpoint
app.get('/auth/logout', (req, res) => {
  const sessionToken = req.cookies?.bomb_session;
  if (sessionToken) {
    ssoSessions.delete(sessionToken);
    saveSessions();
  }
  res.clearCookie('bomb_session', { path: '/' });
  res.redirect('/');
});

// --- ADMIN ROUTES & API (Authentik SSO only) ---
app.get(['/admin', '/admin.html'], requireAuthentikAdmin, (req, res) => {
  if (req.adminUser && !req.cookies?.bomb_session) {
    const sessionToken = crypto.randomUUID();
    ssoSessions.set(sessionToken, {
      authenticated: true,
      username: req.adminUser.username,
      displayName: req.adminUser.displayName || req.adminUser.username,
      groups: req.adminUser.groups || [],
      isAdmin: true
    });
    saveSessions();
    res.cookie('bomb_session', sessionToken, {
      path: '/',
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      maxAge: 365 * 24 * 60 * 60 * 1000
    });
  }
  res.sendFile(path.join(__dirname, '..', 'public', 'admin.html'));
});

// Admin stats summary
app.get('/api/admin/stats', requireAuthentikAdmin, (req, res) => {
  const lang = req.query.lang === 'de' ? 'de' : 'en';
  const data = syllableManager.getAdminStats(lang);
  res.json({
    admin: req.adminUser.username,
    displayName: req.adminUser.displayName,
    ...data
  });
});

// Admin filtered & paginated syllables
app.get('/api/admin/syllables', requireAuthentikAdmin, (req, res) => {
  const lang = req.query.lang === 'de' ? 'de' : 'en';
  const { q, filter, sort, len, page, limit } = req.query;
  const result = syllableManager.getFilteredSyllables(lang, { q, filter, sort, len, page, limit });
  res.json(result);
});

// Admin single syllable detail with sample matching words
app.get('/api/admin/syllable-detail', requireAuthentikAdmin, (req, res) => {
  const lang = req.query.lang === 'de' ? 'de' : 'en';
  const text = (req.query.text || '').trim().toLowerCase();
  if (!text) {
    return res.status(400).json({ error: 'Text query parameter is required' });
  }

  const lookupMap = syllableManager.lookup[lang] || syllableManager.lookup.en;
  const item = lookupMap.get(text);
  if (!item) {
    return res.status(404).json({ error: `Syllable '${text}' not found in ${lang}` });
  }

  const summary = syllableManager.formatItemSummary(item);
  const sampleWords = wordValidator.getSampleWords(lang, text, 20);

  res.json({
    ...summary,
    sampleWords
  });
});

// Admin reset single syllable rating back to base difficulty
app.post('/api/admin/reset-rating', requireAuthentikAdmin, (req, res) => {
  const lang = req.body?.lang === 'de' ? 'de' : 'en';
  const text = (req.body?.text || '').trim().toLowerCase();
  const ok = syllableManager.resetRating(lang, text);
  if (!ok) {
    return res.status(404).json({ error: 'Syllable not found or invalid' });
  }
  res.json({ ok: true, text, message: `Reset '${text}' to base difficulty` });
});

// Admin test simulator (simulates round pass/fail for testing dynamic difficulty shifts)
app.post('/api/admin/simulate', requireAuthentikAdmin, (req, res) => {
  const lang = req.body?.lang === 'de' ? 'de' : 'en';
  const text = (req.body?.text || '').trim().toLowerCase();
  const success = Boolean(req.body?.success);

  if (!text) {
    return res.status(400).json({ error: 'Text required' });
  }

  const activity = syllableManager.recordResult(lang, text, success);
  if (!activity) {
    return res.status(404).json({ error: 'Syllable not found' });
  }

  res.json({ ok: true, activity });
});

// Admin: most submitted words that are not recognized by the dictionary
app.get('/api/admin/unknown-words', requireAuthentikAdmin, (req, res) => {
  const lang = req.query.lang === 'de' ? 'de' : 'en';
  res.json(wordLog.getUnknownWords(lang, { limit: req.query.limit, q: req.query.q }));
});

// Admin: add an unknown word to the dictionary
app.post('/api/admin/unknown-words/add', requireAuthentikAdmin, (req, res) => {
  const lang = req.body?.lang === 'de' ? 'de' : 'en';
  const word = (req.body?.word || '').trim().toLowerCase();
  if (!word) return res.status(400).json({ error: 'Word required' });
  wordLog.addWord(lang, word);
  wordValidator.addWords(lang, [word]);
  res.json({ ok: true, word, lang });
});

// Admin: ignore an unknown word (removes it from the list, it stays invalid)
app.post('/api/admin/unknown-words/ignore', requireAuthentikAdmin, (req, res) => {
  const lang = req.body?.lang === 'de' ? 'de' : 'en';
  const word = (req.body?.word || '').trim().toLowerCase();
  if (!word) return res.status(400).json({ error: 'Word required' });
  wordLog.ignoreWord(lang, word);
  res.json({ ok: true, word, lang });
});

// Admin: Live Operations dashboard (active rooms, players online, games/hour)
app.get('/api/admin/live', requireAuthentikAdmin, (req, res) => {
  res.json(gameManager.getLiveStats());
});

// Admin: Kick player from a room
app.post('/api/admin/rooms/:code/kick', requireAuthentikAdmin, (req, res) => {
  const code = (req.params.code || '').toUpperCase().trim();
  const playerId = req.body?.playerId;
  if (!code || !playerId) {
    return res.status(400).json({ error: 'Room code and playerId are required' });
  }
  const result = gameManager.kickPlayer(code, playerId);
  if (!result.ok) return res.status(404).json(result);
  res.json(result);
});

// Admin: Close an active room
app.post('/api/admin/rooms/:code/close', requireAuthentikAdmin, (req, res) => {
  const code = (req.params.code || '').toUpperCase().trim();
  if (!code) return res.status(400).json({ error: 'Room code is required' });
  const result = gameManager.closeRoom(code);
  if (!result.ok) return res.status(404).json(result);
  res.json(result);
});

// Admin: Add a realistic bot player to a room
app.post('/api/admin/rooms/:code/bots', requireAuthentikAdmin, (req, res) => {
  const code = (req.params.code || '').toUpperCase().trim();
  if (!code) return res.status(400).json({ error: 'Room code is required' });
  const { name, difficulty, avatar } = req.body || {};
  const result = gameManager.addBot(code, { name, difficulty, avatar });
  if (!result.ok) return res.status(400).json(result);
  res.json(result);
});

// Admin: Update settings of any room (without being in it or host)
app.post('/api/admin/rooms/:code/settings', requireAuthentikAdmin, (req, res) => {
  const code = (req.params.code || '').toUpperCase().trim();
  if (!code) return res.status(400).json({ error: 'Room code is required' });
  const result = gameManager.updateRoomSettingsAsAdmin(code, req.body || {});
  if (!result.ok) return res.status(404).json(result);
  res.json(result);
});

// 3. Public room list endpoint
app.get('/api/rooms', (req, res) => {
  const rooms = gameManager.getPublicRooms();
  res.json({ rooms });
});

// 3b. Check whether a room code exists
app.get('/api/rooms/:code/exists', (req, res) => {
  const code = (req.params.code || '').toUpperCase().trim();
  const room = gameManager.getRoom(code);
  res.json({ exists: Boolean(room), code });
});

// 4. Create room endpoint
app.post('/api/rooms/create', (req, res) => {
  const { isPublic = true, settings = {} } = req.body || {};
  const adminUser = isAdminAuthorized(req);
  if (settings.isSoloTraining && !adminUser) {
    settings.isSoloTraining = false;
  }
  const room = gameManager.createRoom(null, { isPublic, settings });
  res.json({ code: room.code });
});

// 5. Health & Stats endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    roomsActive: gameManager.rooms.size,
    timestamp: new Date().toISOString()
  });
});

// 6. Reliable tab-close beacon endpoint (navigator.sendBeacon on unload/pagehide)
app.post('/api/leave', express.text({ type: '*/*' }), (req, res) => {
  try {
    let payload = req.body;
    if (typeof payload === 'string') {
      payload = JSON.parse(payload || '{}');
    }
    const socketId = payload?.socketId;
    const roomCode = payload?.roomCode;
    if (socketId) {
      const sessionToken = req.cookies?.bomb_session;
      const sessionUser = sessionToken && ssoSessions.has(sessionToken) ? ssoSessions.get(sessionToken) : null;
      const deviceId = req.cookies?.bomb_device_id ? decodeURIComponent(req.cookies.bomb_device_id) : null;
      gameManager.forceLeaveByBeacon(socketId, roomCode, {
        username: sessionUser?.username || null,
        deviceId
      });
    }
  } catch (err) {
    // Ignore malformed beacon payloads
  }
  res.status(204).end();
});

// Socket.io Events
io.on('connection', socket => {
  // Extract auth identity and persistent device ID from cookies if present
  let authUser = null;
  let deviceId = null;
  const cookieHeader = socket.handshake.headers.cookie;
  if (cookieHeader) {
    const match = cookieHeader.match(/(?:^|;\s*)bomb_session=([^;]+)/);
    if (match && ssoSessions.has(match[1])) {
      authUser = ssoSessions.get(match[1]);
    }
    const devMatch = cookieHeader.match(/(?:^|;\s*)bomb_device_id=([^;]+)/);
    if (devMatch) {
      deviceId = decodeURIComponent(devMatch[1]);
    }
  }
  socket.authUser = authUser;
  socket.deviceId = deviceId;

  // Join Room
  socket.on('join_room', ({ code, player }) => {
    socket.intentionalLeave = false;
    // If authenticated, ensure player data uses Authentik nickname and avatar if available
    const effectivePlayer = { ...player };
    if (!effectivePlayer.clientId && socket.deviceId) {
      effectivePlayer.clientId = socket.deviceId;
    }
    if (socket.authUser) {
      if (socket.authUser.nickname || socket.authUser.displayName) {
        effectivePlayer.name = socket.authUser.nickname || socket.authUser.displayName;
      }
      if (socket.authUser.avatar) {
        effectivePlayer.avatar = socket.authUser.avatar;
      }
    }
    const result = gameManager.joinRoom(socket, code, effectivePlayer);
    if (result.rejected) {
      socket.emit('join_rejected', {
        reason: result.reason,
        notFound: Boolean(result.notFound),
        code: result.code || code,
        existingRoomCode: result.existingRoomCode
      });
      return;
    }
    socket.emit('joined_room', {
      code: result.room.code,
      playerId: socket.id
    });
  });

  // Profile update (name, avatar)
  socket.on('update_profile', async data => {
    const roomCode = gameManager.playerRooms.get(socket.id);
    if (roomCode) {
      const room = gameManager.getRoom(roomCode);
      if (room) {
        room.updatePlayer(socket.id, data);
      }
    }

    // If authenticated, sync nickname and avatar to Authentik
    if (socket.authUser && (data.name || data.avatar)) {
      try {
        const updated = await authentikSync.updateUserProfile(socket.authUser.username, {
          nickname: data.name,
          avatar: data.avatar
        });
        if (updated) {
          socket.authUser.displayName = updated.nickname;
          socket.authUser.nickname = updated.nickname;
          if (data.avatar) socket.authUser.avatar = updated.avatar;
          saveSessions();
        }
      } catch (err) {
        console.warn('[Socket] Failed to sync profile to Authentik:', err.message);
      }
    }
  });

  // Window active state (Page visibility & focus)
  socket.on('window_state', ({ active }) => {
    const roomCode = gameManager.playerRooms.get(socket.id);
    if (!roomCode) return;
    const room = gameManager.getRoom(roomCode);
    if (room) {
      room.updatePlayer(socket.id, { activeWindow: !!active });
    }
  });

  // Leave Room (intentional)
  socket.on('leave_room', () => {
    socket.intentionalLeave = true;
    gameManager.leaveCurrentRoom(socket, { intentional: true });
  });

  // Toggle Queue for next game
  socket.on('toggle_queue', () => {
    const roomCode = gameManager.playerRooms.get(socket.id);
    if (!roomCode) return;
    const room = gameManager.getRoom(roomCode);
    if (room) {
      room.toggleQueue(socket.id);
    }
  });

  // Update Settings (host only)
  socket.on('update_settings', settings => {
    const roomCode = gameManager.playerRooms.get(socket.id);
    if (!roomCode) return;
    const room = gameManager.getRoom(roomCode);
    if (room) {
      room.updateSettings(socket.id, settings);
    }
  });

  // Submit Word
  socket.on('submit_word', ({ word }) => {
    const roomCode = gameManager.playerRooms.get(socket.id);
    if (!roomCode) return;
    const room = gameManager.getRoom(roomCode);
    if (room) {
      room.submitWord(socket.id, word);
    }
  });

  // Real-time word typing streaming
  socket.on('word_typing', ({ text }) => {
    const roomCode = gameManager.playerRooms.get(socket.id);
    if (!roomCode) return;
    const room = gameManager.getRoom(roomCode);
    if (room) {
      room.handleWordTyping(socket.id, text);
    }
  });

  // Send Chat message
  socket.on('send_chat', ({ text }) => {
    if (!text || typeof text !== 'string') return;
    const cleanText = text.trim().slice(0, 200);
    if (!cleanText) return;

    const roomCode = gameManager.playerRooms.get(socket.id);
    if (!roomCode) return;
    const room = gameManager.getRoom(roomCode);
    if (!room) return;

    const player = room.players.get(socket.id);
    if (!player) return;

    // Check spectator chat setting
    if (room.status === 'in_game' && !room.settings.spectatorChat) {
      const isAlive = room.gamePlayers.some(p => p.id === socket.id && p.isAlive);
      if (!isAlive) {
        socket.emit('chat_error', { message: 'Host has disabled spectator chat during the game.' });
        return;
      }
    }

    room.broadcastChat({
      system: false,
      senderId: socket.id,
      name: player.name,
      avatar: player.avatar,
      text: cleanText
    });
  });

  // Spectator floating emoji reaction
  socket.on('spectator_reaction', ({ emoji }) => {
    const roomCode = gameManager.playerRooms.get(socket.id);
    if (!roomCode) return;
    const room = gameManager.getRoom(roomCode);
    if (room) {
      room.handleSpectatorReaction(socket.id, emoji);
    }
  });

  // Disconnect
  socket.on('disconnect', () => {
    gameManager.handleDisconnect(socket);
  });
});

// User-agents for social media link preview bots / crawlers
const CRAWLER_USER_AGENTS = /bot|crawl|spider|whatsapp|facebookexternalhit|discordbot|twitterbot|slackbot|telegrambot|applebot|linkedinbot|embedly|quora link preview|pinterest/i;

function isCrawler(userAgent = '') {
  return CRAWLER_USER_AGENTS.test(userAgent);
}

function renderLinkPreviewHtml({ url, title, desc }) {
  const safeTitle = escapeHtml(title);
  const safeDesc = escapeHtml(desc);
  const safeUrl = escapeHtml(url);
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>${safeTitle}</title>
  <meta name="description" content="${safeDesc}">
  <meta name="theme-color" content="#ff4757">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Bomb Party">
  <meta property="og:url" content="${safeUrl}">
  <meta property="og:title" content="${safeTitle}">
  <meta property="og:description" content="${safeDesc}">
  <meta name="twitter:card" content="summary">
  <meta name="twitter:title" content="${safeTitle}">
  <meta name="twitter:description" content="${safeDesc}">
</head>
<body>
  <h1>${safeTitle}</h1>
  <p>${safeDesc}</p>
  <a href="${safeUrl}">Open Bomb Party</a>
</body>
</html>`;
}

// Dynamic text-only Open Graph / Twitter Cards for Room links (WhatsApp, Discord, iMessage)
app.get('/:code', (req, res, next) => {
  const rawCode = req.params.code;
  if (!rawCode || !/^[A-Za-z0-9]{4}$/.test(rawCode)) {
    return next();
  }

  const userAgent = req.headers['user-agent'] || '';
  if (!isCrawler(userAgent)) {
    // Regular human browser: serve SPA
    return res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
  }

  const roomCode = rawCode.toUpperCase();
  const room = gameManager.getRoom(roomCode);

  let title = `Bomb Party — Room ${roomCode}`;
  let desc = `Room ${roomCode} is not active right now. Visit bomb.gian.ink to start a game.`;

  if (room) {
    const activePlayers = Array.from(room.players.values()).filter(p => !p.disconnected).length;
    const hostName = room.getHostName();
    const langLabel = (room.settings && room.settings.language === 'de') ? 'German' : 'English';
    const playerText = `${activePlayers} active player${activePlayers === 1 ? '' : 's'}`;

    let stateText = 'Waiting in lobby';
    if (room.status === 'in_game') {
      const aliveCount = room.gamePlayers.filter(p => p.isAlive).length;
      stateText = `Match in progress (${aliveCount} alive)`;
    } else if (room.status === 'starting') {
      stateText = 'Round starting soon';
    } else if (room.status === 'game_over') {
      stateText = 'Round just ended';
    } else {
      const queuedCount = room.getQueuedPlayers().length;
      if (queuedCount > 0) stateText = `Waiting in lobby (${queuedCount} ready)`;
    }

    title = `${hostName}'s Bomb Party Room [${roomCode}]`;
    desc = `${stateText} • ${playerText} right now • ${langLabel} word game.`;
  }

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  return res.send(renderLinkPreviewHtml({
    url: `https://bomb.gian.ink/${roomCode}`,
    title,
    desc
  }));
});

// Single Page Application fallback: serve index.html for any unmatched route
app.use((req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

// Graceful shutdown handling to ensure ratings and sessions are flushed to disk
function gracefulShutdown(signal) {
  console.log(`Received ${signal}, saving syllable metrics and sessions before exit...`);
  try {
    syllableManager.save();
    saveSessions();
    wordLog.save();
    skillManager.save();
    console.log('Successfully flushed and saved database state.');
  } catch (err) {
    console.error('Error during shutdown save:', err);
  }
  process.exit(0);
}
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

server.listen(PORT, () => {
  console.log(`Bomb Game server running on port ${PORT}`);
});
