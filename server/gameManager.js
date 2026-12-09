const syllableManager = require('./syllableManager');
const wordValidator = require('./wordValidator');
const wordLog = require('./wordLog');
const skillManager = require('./skillManager');
const botManager = require('./botManager');

const RECONNECT_GRACE_MS = 10000; // 10s reconnect grace window on accidental disconnect
const ALLOWED_REACTIONS = new Set(['🔥', '👏', '💀', '😱', '😂', '💣', '❤️', '🎉']);
const REACTION_COOLDOWN_MS = 350;

// Helper to generate 4-letter uppercase code
function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // Avoid ambiguous chars
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

class GameManager {
  constructor(io) {
    this.io = io;
    this.rooms = new Map(); // code -> room
    this.playerRooms = new Map(); // socketId -> code
    this.gameStartTimestamps = []; // timestamps (ms) of started matches in last hour
    this.totalGamesSinceBoot = 0;

    // Periodic sweeper: ensure no zombie/closed-tab sockets ever linger in rooms
    this.staleSweepTimer = setInterval(() => this.sweepStalePlayers(), 10000);
    if (this.staleSweepTimer.unref) this.staleSweepTimer.unref();
  }

  sweepStalePlayers() {
    if (!this.io?.sockets?.sockets) return;
    for (const room of this.rooms.values()) {
      for (const [socketId, player] of Array.from(room.players.entries())) {
        if (player.disconnected || player.isBot) continue;
        const sock = this.io.sockets.sockets.get(socketId);
        if (!sock || !sock.connected) {
          this.playerRooms.delete(socketId);
          room.removePlayer(socketId);
          this.scheduleRoomExpiryIfEmpty(room);
        }
      }
    }
  }

  // Handle navigator.sendBeacon('/api/leave') when a browser tab/window closes
  forceLeaveByBeacon(socketId, roomCode, { username, deviceId } = {}) {
    const mappedCode = this.playerRooms.get(socketId);
    const targetCode = mappedCode || (roomCode ? String(roomCode).toUpperCase().trim() : null);
    if (!targetCode) return false;

    const room = this.rooms.get(targetCode);
    if (!room) return false;

    const player = room.players.get(socketId);
    if (!player) return false;

    // Verify caller owns this player via SSO account or device cookie
    const accountMatch = username && player.accountKey === `user:${username.toLowerCase()}`;
    const deviceMatch = deviceId && player.deviceKey === `device:${deviceId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64)}`;
    if (!accountMatch && !deviceMatch) return false;

    const sock = this.io?.sockets?.sockets?.get(socketId);
    if (sock) {
      sock.intentionalLeave = true;
      sock.leave(targetCode);
    }

    this.playerRooms.delete(socketId);
    room.removePlayer(socketId);
    this.scheduleRoomExpiryIfEmpty(room);

    if (sock && sock.connected) {
      sock.disconnect(true);
    }
    return true;
  }

  recordGameStart() {
    const now = Date.now();
    this.gameStartTimestamps.push(now);
    this.totalGamesSinceBoot++;
    this.pruneGameTimestamps(now);
  }

  pruneGameTimestamps(now = Date.now()) {
    const cutoff = now - 60 * 60 * 1000;
    while (this.gameStartTimestamps.length > 0 && this.gameStartTimestamps[0] < cutoff) {
      this.gameStartTimestamps.shift();
    }
  }

  getGamesLastHour() {
    this.pruneGameTimestamps();
    return this.gameStartTimestamps.length;
  }

  // Get public room list
  getPublicRooms() {
    const list = [];
    for (const [code, room] of this.rooms.entries()) {
      if (room.isPublic) {
        list.push({
          code,
          hostName: room.getHostName(),
          language: room.settings.language,
          playerCount: room.players.size,
          queuedCount: room.getQueuedPlayers().length,
          status: room.status,
          autoDifficulty: Boolean(room.settings.autoDifficulty),
          targetDifficulty: room.getEffectiveDifficulty()
        });
      }
    }
    return list;
  }

  // Create or get room
  createRoom(hostSocket, { isPublic = true, settings = {} } = {}) {
    let code = generateRoomCode();
    while (this.rooms.has(code)) {
      code = generateRoomCode();
    }

    const room = new Room(code, this.io, isPublic, settings, this);
    this.rooms.set(code, room);
    console.log(`Created room ${code} (public: ${isPublic})`);
    return room;
  }

  getRoom(code) {
    if (!code) return null;
    return this.rooms.get(code.toUpperCase()) || null;
  }

  scheduleRoomExpiryIfEmpty(room) {
    if (!room || room.players.size > 0) return;
    const code = room.code;
    room.scheduleExpiry(() => {
      if (room.players.size === 0) {
        room.destroy();
        this.rooms.delete(code);
        console.log(`Room ${code} expired after 1 hour of inactivity`);
      }
    });
  }

  // Resolve account & device identity keys for a socket
  resolveIdentity(socket, playerData) {
    const accountKey = socket?.authUser?.username
      ? `user:${socket.authUser.username.toLowerCase()}`
      : null;

    let rawClientId = playerData?.clientId || socket?.deviceId || null;
    let deviceKey = null;
    if (rawClientId && typeof rawClientId === 'string') {
      const clean = rawClientId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
      if (clean) deviceKey = `device:${clean}`;
    }

    const skillKey = accountKey || (deviceKey ? `guest:${deviceKey.slice('device:'.length)}` : null);
    return { accountKey, deviceKey, skillKey };
  }

  // Check if this account or device already has an active connected session in any room
  findActiveDuplicate(socket, { accountKey, deviceKey }) {
    if (!accountKey && !deviceKey) return null;

    for (const [roomCode, room] of this.rooms.entries()) {
      for (const [existingSocketId, existingPlayer] of room.players.entries()) {
        if (existingSocketId === socket.id || existingPlayer.isBot) continue;

        const sameAccount = accountKey && existingPlayer.accountKey && existingPlayer.accountKey === accountKey;
        const sameDevice = deviceKey && existingPlayer.deviceKey && existingPlayer.deviceKey === deviceKey;
        if (!sameAccount && !sameDevice) continue;

        // If the existing player is currently disconnected (grace period), it's NOT a live duplicate
        if (existingPlayer.disconnected) {
          continue;
        }

        // Double-check the existing socket is genuinely still connected
        const existingSock = this.io?.sockets?.sockets?.get(existingSocketId);
        if (!existingSock || !existingSock.connected) {
          // Stale ghost socket; clean it up instead of blocking the user
          this.playerRooms.delete(existingSocketId);
          room.removePlayer(existingSocketId);
          this.scheduleRoomExpiryIfEmpty(room);
          continue;
        }

        return {
          roomCode,
          sameAccount: Boolean(sameAccount),
          sameDevice: Boolean(sameDevice)
        };
      }
    }
    return null;
  }

  // If player has a disconnected grace-period seat in ANOTHER room, finalize it before joining a new room
  cleanupDisconnectedInOtherRooms(targetCode, { accountKey, deviceKey }) {
    if (!accountKey && !deviceKey) return;
    for (const [roomCode, room] of this.rooms.entries()) {
      if (roomCode === targetCode) continue;
      for (const [existingSocketId, existingPlayer] of room.players.entries()) {
        if (!existingPlayer.disconnected) continue;
        const sameAccount = accountKey && existingPlayer.accountKey && existingPlayer.accountKey === accountKey;
        const sameDevice = deviceKey && existingPlayer.deviceKey && existingPlayer.deviceKey === deviceKey;
        if (sameAccount || sameDevice) {
          this.playerRooms.delete(existingSocketId);
          room.removePlayer(existingSocketId);
          this.scheduleRoomExpiryIfEmpty(room);
        }
      }
    }
  }

  // Handle player joining (only existing rooms — never auto-create on join)
  joinRoom(socket, code, playerData) {
    const cleanCode = (code || '').toUpperCase().trim();
    const room = this.rooms.get(cleanCode);
    if (!room) {
      return {
        rejected: true,
        notFound: true,
        code: cleanCode,
        reason: `Room "${cleanCode}" does not exist.`
      };
    }

    const identity = this.resolveIdentity(socket, playerData);

    // Block duplicate active sessions on the same account or same device
    const duplicate = this.findActiveDuplicate(socket, identity);
    if (duplicate) {
      const reason = duplicate.sameAccount
        ? `This account is already connected in room ${duplicate.roomCode}. Close the other tab/device first.`
        : `This device is already connected in room ${duplicate.roomCode}. Close the other tab first.`;
      return {
        rejected: true,
        reason,
        existingRoomCode: duplicate.roomCode
      };
    }

    // If they had a disconnected grace-period seat in another room, release it now
    this.cleanupDisconnectedInOtherRooms(cleanCode, identity);

    // Leave any previous DIFFERENT room
    const prevCode = this.playerRooms.get(socket.id);
    if (prevCode && prevCode !== cleanCode) {
      this.leaveCurrentRoom(socket, { intentional: true });
    }

    // If this exact socket is already in this room, just resync state cleanly
    if (room.players.has(socket.id) && !room.players.get(socket.id).disconnected) {
      room.broadcastState();
      return { rejected: false, room };
    }

    // Join socket.io room first so all broadcasts are received
    socket.join(cleanCode);
    this.playerRooms.set(socket.id, cleanCode);
    room.addPlayer(socket, playerData, identity);

    return { rejected: false, room };
  }

  // Handle player leaving
  leaveCurrentRoom(socket, { intentional = true } = {}) {
    const code = this.playerRooms.get(socket.id);
    if (!code) return;

    const room = this.rooms.get(code);
    if (!room) {
      this.playerRooms.delete(socket.id);
      return;
    }

    // On unexpected disconnect, try holding the player's seat for a short grace window
    if (!intentional && room.beginDisconnectGrace(socket.id)) {
      return;
    }

    this.playerRooms.delete(socket.id);
    socket.leave(code);
    room.removePlayer(socket.id);
    this.scheduleRoomExpiryIfEmpty(room);
  }

  handleDisconnect(socket) {
    if (socket.intentionalLeave) return;
    this.leaveCurrentRoom(socket, { intentional: false });
  }

  // Live Admin Operations: Stats & Active Rooms
  getLiveStats() {
    let playersInRooms = 0;
    let activeGamesCount = 0;
    const rooms = [];

    for (const room of this.rooms.values()) {
      playersInRooms += room.players.size;
      if (room.status === 'in_game') activeGamesCount++;

      const lang = room.settings.language || 'en';
      rooms.push({
        code: room.code,
        status: room.status,
        isPublic: room.isPublic,
        isSoloTraining: room.isSoloTraining,
        language: lang,
        autoDifficulty: Boolean(room.settings.autoDifficulty),
        targetDifficulty: room.settings.targetDifficulty,
        effectiveDifficulty: room.getEffectiveDifficulty(),
        settings: {
          ...room.settings,
          isPublic: room.isPublic
        },
        hostName: room.getHostName(),
        playerCount: room.players.size,
        queuedCount: room.getQueuedPlayers().length,
        currentPrompt: room.currentPrompt ? room.currentPrompt.text : null,
        players: Array.from(room.players.values()).map(p => {
          const gp = room.gamePlayers.find(g => g.id === p.id);
          return {
            id: p.id,
            name: p.name,
            isBot: Boolean(p.isBot),
            botDifficulty: p.isBot ? p.botDifficulty : null,
            isHost: p.id === room.hostId,
            isQueued: p.isQueued,
            disconnected: Boolean(p.disconnected),
            inGame: Boolean(gp),
            isAlive: gp ? gp.isAlive : false,
            lives: gp ? gp.lives : null,
            skill: p.isBot ? p.botDifficulty : skillManager.getSkill(p.skillKey, lang),
            score: room.scores.get(p.id) || 0
          };
        })
      });
    }

    // Sort: active games first, then by player count desc
    rooms.sort((a, b) => {
      const aActive = a.status === 'in_game' ? 1 : 0;
      const bActive = b.status === 'in_game' ? 1 : 0;
      if (aActive !== bActive) return bActive - aActive;
      return b.playerCount - a.playerCount;
    });

    const playersOnline = this.io?.engine?.clientsCount || 0;

    return {
      playersOnline,
      playersInRooms,
      activeRoomsCount: this.rooms.size,
      activeGamesCount,
      gamesLastHour: this.getGamesLastHour(),
      totalGamesSinceBoot: this.totalGamesSinceBoot,
      rooms
    };
  }

  // Admin: add a human-like bot to an existing room
  addBot(code, options = {}) {
    const room = this.getRoom(code);
    if (!room) return { ok: false, error: 'Room not found' };
    if (room.isSoloTraining) return { ok: false, error: 'Cannot add bots to solo training rooms' };

    const bot = botManager.createBot(room, options);
    return {
      ok: true,
      code: room.code,
      bot: {
        id: bot.id,
        name: bot.name,
        difficulty: bot.difficulty,
        avatar: bot.avatar
      }
    };
  }

  // Admin: edit any room's settings without needing to be in the room or host
  updateRoomSettingsAsAdmin(code, newSettings) {
    const room = this.getRoom(code);
    if (!room) return { ok: false, error: 'Room not found' };

    room.updateSettings(null, newSettings, { bypassHostCheck: true });
    return {
      ok: true,
      code: room.code,
      isPublic: room.isPublic,
      settings: room.settings
    };
  }

  // Admin: kick a specific player or disconnect a bot from a room
  kickPlayer(code, playerId) {
    const room = this.getRoom(code);
    if (!room) return { ok: false, error: 'Room not found' };

    const player = room.players.get(playerId);
    if (!player) return { ok: false, error: 'Player not found in room' };

    const playerName = player.name;
    const isBot = Boolean(player.isBot);

    if (isBot) {
      botManager.destroyBot(playerId);
      room.removePlayer(playerId, { kicked: false });
      this.scheduleRoomExpiryIfEmpty(room);
      return { ok: true, code: room.code, playerName, isBot: true };
    }

    const sock = this.io.sockets.sockets.get(playerId);
    if (sock) {
      sock.emit('kicked_from_room', {
        code: room.code,
        reason: 'You were removed from the room by an administrator.'
      });
      sock.leave(room.code);
    }

    this.playerRooms.delete(playerId);
    room.removePlayer(playerId, { kicked: true });
    this.scheduleRoomExpiryIfEmpty(room);

    return { ok: true, code: room.code, playerName };
  }

  // Admin: close an entire room
  closeRoom(code) {
    const room = this.getRoom(code);
    if (!room) return { ok: false, error: 'Room not found' };

    const roomCode = room.code;
    this.io.to(roomCode).emit('room_closed', {
      code: roomCode,
      reason: 'This room was closed by an administrator.'
    });

    for (const playerId of room.players.keys()) {
      this.playerRooms.delete(playerId);
      const sock = this.io.sockets.sockets.get(playerId);
      if (sock) sock.leave(roomCode);
    }

    room.destroy();
    this.rooms.delete(roomCode);
    console.log(`Admin closed room ${roomCode}`);
    return { ok: true, code: roomCode };
  }
}

class Room {
  constructor(code, io, isPublic = true, initialSettings = {}, gameManager = null) {
    this.code = code;
    this.io = io;
    this.gameManager = gameManager;
    this.isPublic = isPublic;
    this.isSoloTraining = Boolean(initialSettings.isSoloTraining);
    this.hostId = null;
    this.players = new Map(); // socketId -> Player
    this.scores = new Map(); // socketId -> wins count
    this.expiryTimer = null;
    this.disconnectTimers = new Map(); // reconnectKey -> { timer, socketId }
    this.reactionCooldowns = new Map(); // socketId -> lastTimestamp

    // Room Settings (editable by host)
    this.settings = {
      lives: 2,
      turnTime: 15, // seconds
      decayRate: 3, // % per turn
      penalty: false, // -1.0s penalty for invalid guess
      allowRepeats: false,
      language: 'en',
      allowPlaces: true,
      allowNames: true,
      autoDifficulty: true,
      targetDifficulty: 3,
      maxPromptLength: 3,
      spectatorChat: true,
      maxPromptPasses: 1, // times a string is passed on if player explodes
      ...initialSettings
    };

    // State: 'waiting', 'starting', 'in_game', 'game_over'
    this.status = 'waiting';

    // Queue & Countdown
    this.startCountdownTimer = null;
    this.startCountdownSec = 0;

    // Game state
    this.gamePlayers = []; // In-game circular array
    this.currentTurnIndex = 0;
    this.currentPrompt = null;
    this.currentTurnTime = this.settings.turnTime;
    this.turnTimeRemaining = this.settings.turnTime;
    this.turnTimer = null;
    this.explosionTimer = null;
    this.isExploding = false;
    this.turnStartTimestamp = 0;
    this.usedWords = new Set();
    this.previousPrompts = new Set();
    this.winner = null;
    this.currentTypedText = '';
    this.promptPassCount = 0;
    this.lastFailedWordSuggestion = null; // Word suggestion for the game-ending failed prompt
  }

  getHostName() {
    if (!this.hostId) return 'Nobody';
    const p = this.players.get(this.hostId);
    return p ? p.name : 'Unknown';
  }

  scheduleExpiry(callback) {
    if (this.expiryTimer) clearTimeout(this.expiryTimer);
    // 1 hour room preservation
    this.expiryTimer = setTimeout(() => {
      callback();
    }, 60 * 60 * 1000);
  }

  cancelExpiry() {
    if (this.expiryTimer) {
      clearTimeout(this.expiryTimer);
      this.expiryTimer = null;
    }
  }

  destroy() {
    this.cancelExpiry();
    this.cancelCountdown();
    if (this.turnTimer) {
      clearInterval(this.turnTimer);
      this.turnTimer = null;
    }
    if (this.explosionTimer) {
      clearTimeout(this.explosionTimer);
      this.explosionTimer = null;
    }
    for (const entry of this.disconnectTimers.values()) {
      clearTimeout(entry.timer);
    }
    this.disconnectTimers.clear();
    this.reactionCooldowns.clear();
    botManager.destroyRoomBots(this.code);
  }

  // Effective difficulty: manual slider or average skill of participating/queued players (humans + bots)
  getEffectiveDifficulty() {
    if (!this.settings.autoDifficulty) {
      return this.settings.targetDifficulty;
    }
    const lang = this.settings.language || 'en';
    let participants = [];
    if (this.status === 'in_game' && this.gamePlayers.length > 0) {
      const alive = this.gamePlayers.filter(p => p.isAlive);
      participants = alive.length > 0 ? alive : this.gamePlayers;
    } else {
      const queued = this.getQueuedPlayers();
      if (queued.length > 0) {
        participants = queued;
      } else if (this.players.size > 0) {
        participants = Array.from(this.players.values());
      }
    }

    if (participants.length === 0) {
      return skillManager.getAverageSkill([], lang);
    }

    let sum = 0;
    let count = 0;
    for (const p of participants) {
      if (p.isBot && typeof p.botDifficulty === 'number') {
        sum += p.botDifficulty;
        count++;
      } else if (p.skillKey) {
        sum += skillManager.getEntry(p.skillKey, lang).skill;
        count++;
      }
    }
    if (count === 0) return skillManager.getAverageSkill([], lang);
    return Math.round(Math.max(1, Math.min(10, sum / count)) * 10) / 10;
  }

  // Add a simulated human-like bot player (identical to regular players in all broadcasts)
  addBotPlayer(bot) {
    this.cancelExpiry();

    const isFirst = this.players.size === 0 || !this.hostId;
    const player = {
      id: bot.id,
      name: bot.name,
      avatar: bot.avatar,
      isQueued: false,
      activeWindow: true,
      isBot: true,
      botDifficulty: bot.difficulty,
      accountKey: null,
      deviceKey: null,
      skillKey: null,
      reconnectKey: null,
      disconnected: false,
      disconnectedAt: null,
      reconnectDeadline: null,
      joinedAt: Date.now()
    };

    this.players.set(bot.id, player);
    if (isFirst) {
      this.hostId = bot.id;
    }

    this.broadcastState();
    this.broadcastChat({
      system: true,
      text: `${player.name} joined the room.`
    });
  }

  resolveSkillKey(socket, playerData) {
    if (socket?.authUser?.username) {
      return `user:${socket.authUser.username.toLowerCase()}`;
    }
    if (playerData?.clientId && typeof playerData.clientId === 'string') {
      const clean = playerData.clientId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
      if (clean) return `guest:${clean}`;
    }
    return null;
  }

  addPlayer(socket, playerData, identity = null) {
    this.cancelExpiry();

    const resolved = identity || (this.gameManager ? this.gameManager.resolveIdentity(socket, playerData) : {
      accountKey: null,
      deviceKey: null,
      skillKey: this.resolveSkillKey(socket, playerData)
    });
    const { accountKey, deviceKey, skillKey } = resolved;
    const reconnectKey = skillKey;

    // Check if this player is reconnecting during their grace window
    if (reconnectKey && this.disconnectTimers.has(reconnectKey)) {
      const pending = this.disconnectTimers.get(reconnectKey);
      const oldSocketId = pending.socketId;
      const existingPlayer = this.players.get(oldSocketId);

      if (existingPlayer && existingPlayer.disconnected) {
        clearTimeout(pending.timer);
        this.disconnectTimers.delete(reconnectKey);

        // Migrate player record to the new socket.id
        this.players.delete(oldSocketId);
        existingPlayer.id = socket.id;
        existingPlayer.accountKey = accountKey || existingPlayer.accountKey;
        existingPlayer.deviceKey = deviceKey || existingPlayer.deviceKey;
        existingPlayer.disconnected = false;
        existingPlayer.disconnectedAt = null;
        existingPlayer.reconnectDeadline = null;
        existingPlayer.activeWindow = true;
        if (playerData?.name) existingPlayer.name = playerData.name.slice(0, 20);
        if (playerData?.avatar) existingPlayer.avatar = playerData.avatar;
        this.players.set(socket.id, existingPlayer);

        if (this.gameManager) {
          this.gameManager.playerRooms.delete(oldSocketId);
          this.gameManager.playerRooms.set(socket.id, this.code);
        }

        if (this.hostId === oldSocketId) {
          this.hostId = socket.id;
        }

        if (this.scores.has(oldSocketId)) {
          this.scores.set(socket.id, this.scores.get(oldSocketId));
          this.scores.delete(oldSocketId);
        }

        // Update in-game seat if match is active
        const gp = this.gamePlayers.find(g => g.id === oldSocketId);
        if (gp) {
          gp.id = socket.id;
          gp.disconnected = false;
          gp.name = existingPlayer.name;
          gp.avatar = existingPlayer.avatar;
        }

        this.broadcastState();
        this.checkQueueConditions();

        socket.emit('reconnected_to_room', {
          code: this.code,
          inGame: this.status === 'in_game'
        });

        // Immediately resync active turn timer & prompt for the reconnected client
        if (this.status === 'in_game' && this.currentPrompt) {
          const activePlayer = this.gamePlayers[this.currentTurnIndex];
          socket.emit('turn_start', {
            turnIndex: this.currentTurnIndex,
            activePlayerId: activePlayer ? activePlayer.id : null,
            prompt: this.currentPrompt.text,
            turnTime: this.currentTurnTime,
            remaining: Math.max(0, this.turnTimeRemaining)
          });
        }

        return { reconnected: true };
      }
    }

    const currentHost = this.hostId ? this.players.get(this.hostId) : null;
    const isFirst = this.players.size === 0 || !this.hostId || (currentHost && currentHost.isBot);
    const player = {
      id: socket.id,
      name: (playerData?.name || `Player${Math.floor(100 + Math.random() * 900)}`).slice(0, 20),
      avatar: playerData?.avatar || { shape: 'blob', color: '#ff4757', face: 'happy', hat: 'none' },
      isQueued: false,
      activeWindow: true,
      accountKey,
      deviceKey,
      skillKey,
      reconnectKey,
      disconnected: false,
      disconnectedAt: null,
      reconnectDeadline: null,
      joinedAt: Date.now()
    };

    this.players.set(socket.id, player);

    if (isFirst) {
      this.hostId = socket.id;
    }

    // Broadcast updated lobby
    this.broadcastState();
    this.broadcastChat({
      system: true,
      text: `${player.name} joined the room.`
    });

    return { reconnected: false };
  }

  // Hold a disconnected player's seat for RECONNECT_GRACE_MS on accidental connection drop
  beginDisconnectGrace(socketId) {
    const player = this.players.get(socketId);
    if (!player || !player.reconnectKey) return false;

    // Clear any stale timer for the same key
    if (this.disconnectTimers.has(player.reconnectKey)) {
      clearTimeout(this.disconnectTimers.get(player.reconnectKey).timer);
      this.disconnectTimers.delete(player.reconnectKey);
    }

    player.disconnected = true;
    player.disconnectedAt = Date.now();
    player.reconnectDeadline = Date.now() + RECONNECT_GRACE_MS;

    const gp = this.gamePlayers.find(g => g.id === socketId);
    if (gp) {
      gp.disconnected = true;
    }

    const reconnectKey = player.reconnectKey;
    const timer = setTimeout(() => {
      this.disconnectTimers.delete(reconnectKey);
      if (this.gameManager) {
        this.gameManager.playerRooms.delete(socketId);
      }
      this.removePlayer(socketId);
      if (this.gameManager) {
        this.gameManager.scheduleRoomExpiryIfEmpty(this);
      }
    }, RECONNECT_GRACE_MS);

    this.disconnectTimers.set(reconnectKey, { timer, socketId });

    this.checkQueueConditions();
    this.broadcastState();
    return true;
  }

  // Immediately kick any players still marked disconnected (e.g. at end of round or before starting a new game)
  pruneDisconnectedPlayers() {
    const disconnectedIds = Array.from(this.players.values())
      .filter(p => p.disconnected)
      .map(p => p.id);

    for (const socketId of disconnectedIds) {
      if (this.gameManager) {
        this.gameManager.playerRooms.delete(socketId);
      }
      this.removePlayer(socketId);
    }

    if (disconnectedIds.length > 0 && this.gameManager) {
      this.gameManager.scheduleRoomExpiryIfEmpty(this);
    }
  }

  removePlayer(socketId, { kicked = false } = {}) {
    const player = this.players.get(socketId);
    if (!player) return;

    if (player.reconnectKey && this.disconnectTimers.has(player.reconnectKey)) {
      const pending = this.disconnectTimers.get(player.reconnectKey);
      if (pending.socketId === socketId) {
        clearTimeout(pending.timer);
        this.disconnectTimers.delete(player.reconnectKey);
      }
    }

    if (player.isBot) {
      botManager.destroyBot(socketId);
    }

    this.reactionCooldowns.delete(socketId);
    this.players.delete(socketId);

    // If room is empty, clear active game & countdown
    if (this.players.size === 0) {
      if (this.turnTimer) {
        clearInterval(this.turnTimer);
        this.turnTimer = null;
      }
      if (this.explosionTimer) {
        clearTimeout(this.explosionTimer);
        this.explosionTimer = null;
      }
      this.isExploding = false;
      this.cancelCountdown();
      this.status = 'waiting';
      this.gamePlayers = [];
      this.currentPrompt = null;
      this.currentTypedText = '';
      this.winner = null;
      this.hostId = null;
      return;
    }

    this.broadcastChat({
      system: true,
      text: `${player.name} left the room.`
    });

    // If host left, migrate host to remaining connected human player first (or any remaining player)
    if (this.hostId === socketId) {
      if (this.players.size > 0) {
        const connectedHumans = Array.from(this.players.values()).filter(p => !p.disconnected && !p.isBot).map(p => p.id);
        const connectedIds = Array.from(this.players.values()).filter(p => !p.disconnected).map(p => p.id);
        const pool = connectedHumans.length > 0
          ? connectedHumans
          : (connectedIds.length > 0 ? connectedIds : Array.from(this.players.keys()));
        this.hostId = pool[Math.floor(Math.random() * pool.length)];
      } else {
        this.hostId = null;
      }
    }

    // If game is in progress, eliminate player from match
    if (this.status === 'in_game') {
      const gameIdx = this.gamePlayers.findIndex(p => p.id === socketId);
      if (gameIdx !== -1) {
        const gp = this.gamePlayers[gameIdx];
        const wasAlive = gp.isAlive;
        gp.isAlive = false;
        gp.lives = 0;
        gp.disconnected = false;

        if (wasAlive) {
          this.io.to(this.code).emit('player_exploded', {
            playerId: socketId,
            name: player.name,
            remainingLives: 0,
            isEliminated: true,
            prompt: this.currentPrompt?.text
          });

          // If it was their turn, clear timer & active typing, then advance turn
          if (this.currentTurnIndex === gameIdx) {
            if (this.turnTimer) {
              clearInterval(this.turnTimer);
              this.turnTimer = null;
            }
            if (this.explosionTimer) {
              clearTimeout(this.explosionTimer);
              this.explosionTimer = null;
            }
            this.isExploding = false;
            this.currentTypedText = '';
            this.io.to(this.code).emit('player_typing', {
              playerId: null,
              text: ''
            });
            this.advanceTurn();
          } else {
            this.checkGameWinCondition();
          }
        }
      }
    }

    // Check queue conditions
    this.checkQueueConditions();
    this.broadcastState();
  }

  updatePlayer(socketId, { name, avatar, activeWindow }) {
    const player = this.players.get(socketId);
    if (!player) return;

    if (name) player.name = name.slice(0, 20);
    if (avatar) player.avatar = avatar;
    if (typeof activeWindow === 'boolean') player.activeWindow = activeWindow;

    // Also update in-game player reference if active
    if (this.status === 'in_game') {
      const gp = this.gamePlayers.find(p => p.id === socketId);
      if (gp) {
        if (name) gp.name = player.name;
        if (avatar) gp.avatar = player.avatar;
      }
    }

    this.checkQueueConditions();
    this.broadcastState();
  }

  updateSettings(socketId, newSettings, { bypassHostCheck = false } = {}) {
    if (!bypassHostCheck && this.hostId !== socketId) return { error: 'Only host can change settings' };

    const oldLang = this.settings.language;
    const oldPublic = this.isPublic;
    const { isPublic, ...restSettings } = newSettings || {};

    if (typeof isPublic === 'boolean' && !this.isSoloTraining) {
      this.isPublic = isPublic;
    }

    this.settings = {
      ...this.settings,
      ...restSettings
    };

    // Sanitize & enforce language ('de' or 'en')
    this.settings.language = (this.settings.language === 'de') ? 'de' : 'en';

    // Bounds checking
    this.settings.lives = Math.max(1, Math.min(5, parseInt(this.settings.lives) || 2));
    this.settings.turnTime = Math.max(5, Math.min(40, parseInt(this.settings.turnTime) || 15));
    this.settings.autoDifficulty = Boolean(this.settings.autoDifficulty);
    this.settings.targetDifficulty = Math.max(1, Math.min(10, parseInt(this.settings.targetDifficulty) || 3));
    this.settings.maxPromptLength = Math.max(2, Math.min(3, parseInt(this.settings.maxPromptLength) || 3));
    const parsedDecay = parseInt(this.settings.decayRate);
    this.settings.decayRate = isNaN(parsedDecay) ? 3 : Math.max(0, Math.min(10, parsedDecay));
    const passes = parseInt(this.settings.maxPromptPasses);
    this.settings.maxPromptPasses = isNaN(passes) ? 1 : passes;

    if (oldLang !== this.settings.language) {
      this.lastFailedWordSuggestion = null;
    }

    this.broadcastState();
    return { success: true };
  }

  toggleQueue(socketId) {
    const player = this.players.get(socketId);
    if (!player) return;

    if (this.status === 'in_game') {
      if (this.isSoloTraining) {
        // Stop endless solo training immediately
        player.isQueued = false;
        if (this.turnTimer) clearInterval(this.turnTimer);
        this.status = 'waiting';
        this.gamePlayers = [];
        this.currentPrompt = null;
        this.currentTypedText = '';
        this.io.to(this.code).emit('solo_training_over', {
          name: player.name,
          avatar: player.avatar,
          wordsGuessed: this.usedWords.size,
          message: 'Solo training ended by player.'
        });
        this.broadcastState();
        return;
      }
      // Check if player is actively alive in the running game
      const gp = this.gamePlayers.find(p => p.id === socketId);
      if (gp && gp.isAlive) {
        // Active living player cannot toggle queue mid-round
        return;
      }

      // Spectators or eliminated players can toggle queue for next game!
      player.isQueued = !player.isQueued;
      this.broadcastState();
      return;
    }

    player.isQueued = !player.isQueued;
    this.checkQueueConditions();
    this.broadcastState();
  }

  getQueuedPlayers() {
    return Array.from(this.players.values()).filter(p => p.isQueued);
  }

  // Check queue conditions:
  // 1. If all players in room are queued and have active windows -> immediate start
  // 2. If >= 2 players queued (or 1 if admin solo training) -> start 15s timer
  // 3. If < 2 queued (or < 1 in solo) -> stop timer
  checkQueueConditions() {
    if (this.status === 'in_game') return;

    const queued = this.getQueuedPlayers();
    const totalCount = this.players.size;

    // Solo training is strictly allowed ONLY if room is created as solo training by admin
    const isSolo = this.isSoloTraining && totalCount === 1 && queued.length === 1;

    // Check if 100% of room members are queued and have active window (and connected)
    const minRequired = this.isSoloTraining ? 1 : 2;
    const allQueuedAndActive = totalCount >= minRequired &&
      queued.length === totalCount &&
      queued.every(p => p.activeWindow && !p.disconnected);

    if (allQueuedAndActive) {
      if (this.startCountdownSec > 3 || !this.startCountdownTimer) {
        this.startFastCountdown();
      }
      return;
    }

    if (queued.length >= 2 || isSolo) {
      if (!this.startCountdownTimer) {
        this.start15sCountdown();
      }
    } else {
      this.cancelCountdown();
    }
  }

  startFastCountdown() {
    this.cancelCountdown();
    this.status = 'starting';
    this.startCountdownSec = 3;
    this.io.to(this.code).emit('countdown_tick', { seconds: this.startCountdownSec, instant: true });

    this.startCountdownTimer = setInterval(() => {
      this.startCountdownSec--;
      this.io.to(this.code).emit('countdown_tick', { seconds: this.startCountdownSec, instant: true });

      if (this.startCountdownSec <= 0) {
        this.cancelCountdown();
        this.startGame();
      }
    }, 1000);
  }

  start15sCountdown() {
    this.cancelCountdown();
    this.status = 'starting';
    this.startCountdownSec = 15;
    this.io.to(this.code).emit('countdown_tick', { seconds: this.startCountdownSec });

    this.startCountdownTimer = setInterval(() => {
      this.startCountdownSec--;
      this.io.to(this.code).emit('countdown_tick', { seconds: this.startCountdownSec });

      if (this.startCountdownSec <= 0) {
        this.cancelCountdown();
        this.startGame();
      }
    }, 1000);
  }

  cancelCountdown() {
    if (this.startCountdownTimer) {
      clearInterval(this.startCountdownTimer);
      this.startCountdownTimer = null;
    }
    if (this.status === 'starting') {
      this.status = 'waiting';
      this.io.to(this.code).emit('countdown_cancelled');
    }
  }

  // START MATCH
  startGame() {
    // Drop any players who are still disconnected before starting a new round
    this.pruneDisconnectedPlayers();

    const queued = this.getQueuedPlayers();
    const minRequired = this.isSoloTraining ? 1 : 2;
    if (queued.length < minRequired) {
      this.status = 'waiting';
      this.cancelCountdown();
      this.broadcastState();
      return;
    }

    // Un-queue the players who entered this match
    for (const p of queued) {
      p.isQueued = false;
    }

    this.status = 'in_game';
    this.usedWords.clear();
    this.previousPrompts.clear();
    this.currentTurnTime = this.settings.turnTime;
    this.winner = null;
    this.promptPassCount = 0;
    this.lastFailedWordSuggestion = null;

    // Arrange queued players in randomized circle order
    const shuffled = [...queued].sort(() => Math.random() - 0.5);
    this.gamePlayers = shuffled.map(p => ({
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      isBot: Boolean(p.isBot),
      botDifficulty: p.isBot ? p.botDifficulty : null,
      skillKey: p.skillKey,
      disconnected: Boolean(p.disconnected),
      lives: this.settings.lives,
      maxLives: this.settings.lives,
      isAlive: true,
      usedLetters: new Set()
    }));

    if (this.gameManager) {
      this.gameManager.recordGameStart();
    }

    // Choose random starting player
    this.currentTurnIndex = Math.floor(Math.random() * this.gamePlayers.length);

    this.nextTurn(true);
  }

  nextTurn(isFirst = false, keepPrompt = false) {
    if (this.turnTimer) {
      clearInterval(this.turnTimer);
      this.turnTimer = null;
    }
    if (this.explosionTimer) {
      clearTimeout(this.explosionTimer);
      this.explosionTimer = null;
    }
    this.isExploding = false;

    if (this.checkGameWinCondition()) return;

    // Find next alive player
    if (!isFirst) {
      this.advanceTurnIndex();
    }

    const activePlayer = this.gamePlayers[this.currentTurnIndex];
    if (!activePlayer || !activePlayer.isAlive) {
      this.advanceTurn();
      return;
    }

    if (!keepPrompt || !this.currentPrompt) {
      // Pick new prompt matching effective difficulty (manual or auto-averaged skill) and max length
      const effectiveDifficulty = this.getEffectiveDifficulty();
      const syllable = syllableManager.getRandomSyllable(
        this.settings.language,
        effectiveDifficulty,
        this.settings.maxPromptLength,
        this.previousPrompts
      );

      this.currentPrompt = syllable;
      this.previousPrompts.add(syllable.text);
      if (this.previousPrompts.size > 20) {
        const first = Array.from(this.previousPrompts)[0];
        this.previousPrompts.delete(first);
      }
    }

    this.turnTimeRemaining = this.currentTurnTime;
    this.turnStartTimestamp = Date.now();
    this.currentTypedText = '';

    // Broadcast authoritative state so all clients have identical currentPrompt and turnIndex
    this.broadcastState();

    // Broadcast turn start event for animations and sound effects
    this.io.to(this.code).emit('turn_start', {
      turnIndex: this.currentTurnIndex,
      activePlayerId: activePlayer.id,
      prompt: this.currentPrompt.text,
      turnTime: this.currentTurnTime,
      remaining: this.turnTimeRemaining
    });

    this.io.to(this.code).emit('player_typing', {
      playerId: activePlayer.id,
      text: ''
    });

    // Start tick timer (every 100ms)
    this.turnTimer = setInterval(() => {
      this.turnTimeRemaining -= 0.1;

      // Small latency cushion (-0.25s) so a last-fraction-of-a-second guess is not cut off by network transit
      if (this.turnTimeRemaining <= -0.25) {
        clearInterval(this.turnTimer);
        this.turnTimer = null;
        this.handlePlayerExplode();
      }
    }, 100);

    // If active player is a bot, let it think, type, and play naturally
    if (activePlayer.isBot) {
      botManager.onTurnStart(this, activePlayer);
    }
  }

  advanceTurnIndex() {
    let attempts = 0;
    do {
      this.currentTurnIndex = (this.currentTurnIndex + 1) % this.gamePlayers.length;
      attempts++;
    } while (!this.gamePlayers[this.currentTurnIndex].isAlive && attempts < this.gamePlayers.length);
  }

  handlePlayerExplode() {
    if (this.isExploding) return;
    this.isExploding = true;
    if (this.turnTimer) {
      clearInterval(this.turnTimer);
      this.turnTimer = null;
    }

    const player = this.gamePlayers[this.currentTurnIndex];
    if (!player) {
      this.isExploding = false;
      return;
    }

    // Syllable failed & skill update (only track real human players so bots don't skew analytics)
    if (!player.isBot) {
      syllableManager.recordResult(this.settings.language, this.currentPrompt?.text, false);
      if (player.skillKey && this.currentPrompt) {
        skillManager.recordTurn(player.skillKey, this.settings.language, this.currentPrompt.rating, false);
      }
    }

    if (this.isSoloTraining) {
      // In endless solo mode: player lives replenish so game never ends automatically
      player.lives = this.settings.lives || 3;
      player.isAlive = true;
    } else {
      player.lives = Math.max(0, player.lives - 1);
      if (player.lives <= 0) {
        player.isAlive = false;
      }
    }

    this.currentTypedText = '';
    this.io.to(this.code).emit('player_typing', {
      playerId: null,
      text: ''
    });

    // Broadcast explosion event
    this.io.to(this.code).emit('player_exploded', {
      playerId: player.id,
      name: player.name,
      remainingLives: player.lives,
      isEliminated: !player.isAlive,
      prompt: this.currentPrompt?.text
    });

    botManager.onPlayerExploded(this, player.id, !player.isAlive);

    this.broadcastState();

    // Brief explosion pause (1.2 seconds) before next turn
    let shouldPass = false;
    if (this.isSoloTraining) {
      shouldPass = false;
      this.promptPassCount = 0;
    } else {
      const maxPasses = this.settings.maxPromptPasses !== undefined ? this.settings.maxPromptPasses : 1;
      if (maxPasses === -1) {
        shouldPass = true;
      } else if (this.promptPassCount < maxPasses) {
        shouldPass = true;
        this.promptPassCount++;
      } else {
        shouldPass = false;
        this.promptPassCount = 0;
      }
    }

    this.explosionTimer = setTimeout(() => {
      this.explosionTimer = null;
      if (this.status === 'in_game') {
        this.nextTurn(false, shouldPass);
      }
    }, 1200);
  }

  advanceTurn() {
    this.nextTurn(false);
  }

  // Player guesses a word
  submitWord(socketId, word) {
    if (this.status !== 'in_game') return;
    if (this.isExploding) return;

    const activePlayer = this.gamePlayers[this.currentTurnIndex];
    if (!activePlayer || activePlayer.id !== socketId || !activePlayer.isAlive) {
      return; // Not this player's turn or player already eliminated
    }

    const cleanWord = (word || '').replace(/\s+/g, '').trim().toLowerCase();
    const result = wordValidator.validate(
      cleanWord,
      this.currentPrompt.text,
      this.settings,
      this.usedWords
    );

    // Log every human submitted word (valid or not) for admin dictionary review
    if (!activePlayer.isBot) {
      try {
        const lang = this.settings.language || 'en';
        wordLog.record({
          lang,
          word: cleanWord,
          prompt: this.currentPrompt?.text,
          player: activePlayer.name,
          room: this.code,
          valid: result.valid,
          reason: result.reason,
          inDictionary: result.valid || wordValidator.isInDictionary(cleanWord, lang, { allowPlaces: true, allowNames: true })
        });
      } catch (err) {
        console.error('Failed to log word submission:', err);
      }
    }

    if (!result.valid) {
      // Penalty for wrong word if enabled (-1.0s deduction)
      if (this.settings.penalty) {
        const penaltySeconds = 1.0;
        this.turnTimeRemaining -= penaltySeconds;

        if (this.turnTimeRemaining <= 0) {
          this.turnTimeRemaining = 0;
          if (this.turnTimer) {
            clearInterval(this.turnTimer);
            this.turnTimer = null;
          }
          this.handlePlayerExplode();
          return;
        }

        this.io.to(this.code).emit('turn_time_penalty', {
          remaining: this.turnTimeRemaining,
          total: this.currentTurnTime,
          penaltySeconds: 1.0,
          activePlayerId: activePlayer.id
        });
      }

      this.io.to(socketId).emit('word_rejected', {
        word: cleanWord,
        reason: result.reason,
        penalty: this.settings.penalty
      });
      return;
    }

    // WORD IS VALID!
    if (this.turnTimer) {
      clearInterval(this.turnTimer);
      this.turnTimer = null;
    }
    if (this.explosionTimer) {
      clearTimeout(this.explosionTimer);
      this.explosionTimer = null;
    }
    this.isExploding = false;

    // Record dynamic learning & skill success (only for human players)
    if (!activePlayer.isBot) {
      syllableManager.recordResult(this.settings.language, this.currentPrompt.text, true);
      if (activePlayer.skillKey && this.currentPrompt) {
        skillManager.recordTurn(activePlayer.skillKey, this.settings.language, this.currentPrompt.rating, true);
      }
    }

    if (!this.settings.allowRepeats) {
      this.usedWords.add(cleanWord);
    }

    // Alphabet Mastery: track used letters A-Z for bonus life mechanic
    if (!activePlayer.usedLetters) activePlayer.usedLetters = new Set();
    const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const normalizedWord = cleanWord
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/ß/g, 'ss')
      .toUpperCase();

    const letters = normalizedWord.match(/[A-Z]/g) || [];
    for (const ch of letters) {
      if (ALPHABET.includes(ch)) {
        activePlayer.usedLetters.add(ch);
      }
    }

    let alphabetCompleted = false;
    if (ALPHABET.split('').every(ch => activePlayer.usedLetters.has(ch))) {
      alphabetCompleted = true;
      activePlayer.usedLetters.clear();
      // Reward +1 bonus life (up to 5 max)
      activePlayer.lives = Math.min(5, activePlayer.lives + 1);
      if (activePlayer.lives > activePlayer.maxLives) {
        activePlayer.maxLives = activePlayer.lives;
      }

      this.io.to(this.code).emit('alphabet_completed', {
        playerId: activePlayer.id,
        name: activePlayer.name,
        lives: activePlayer.lives,
        maxLives: activePlayer.maxLives
      });

      botManager.onAlphabetCompleted(this, activePlayer.id);
    }

    // Apply time decay
    const decay = (this.settings.decayRate || 0) / 100;
    this.currentTurnTime = Math.max(3.0, this.currentTurnTime * (1 - decay));
    this.currentTypedText = '';
    this.promptPassCount = 0;

    this.io.to(this.code).emit('word_accepted', {
      playerId: activePlayer.id,
      name: activePlayer.name,
      word: cleanWord,
      prompt: this.currentPrompt.text,
      nextTurnTime: this.currentTurnTime,
      usedLetters: Array.from(activePlayer.usedLetters),
      alphabetCompleted,
      lives: activePlayer.lives,
      maxLives: activePlayer.maxLives
    });

    this.io.to(this.code).emit('player_typing', {
      playerId: null,
      text: ''
    });

    this.broadcastState();

    // Fast turn transition (400ms)
    setTimeout(() => {
      if (this.status === 'in_game') {
        this.nextTurn(false, false);
      }
    }, 400);
  }

  // Check if only 1 player remains alive (multiplayer)
  checkGameWinCondition() {
    if (this.isSoloTraining) {
      // Endless solo training never ends automatically! Runs continuously until user cancels out of queue.
      return false;
    }

    const alivePlayers = this.gamePlayers.filter(p => p.isAlive);

    // If all players left or were eliminated with no survivor
    if (alivePlayers.length === 0) {
      if (this.turnTimer) {
        clearInterval(this.turnTimer);
        this.turnTimer = null;
      }
      const missedPrompt = this.currentPrompt?.text || '';
      if (missedPrompt) {
        const suggestions = wordValidator.getSuggestedWords(missedPrompt, this.settings.language, 20);
        if (suggestions.length > 0) {
          this.lastFailedWordSuggestion = {
            prompt: missedPrompt,
            word: suggestions[0],
            suggestions,
            lang: this.settings.language
          };
        }
      }
      this.status = 'waiting';
      this.gamePlayers = [];
      this.currentPrompt = null;
      this.currentTypedText = '';
      this.promptPassCount = 0;
      this.pruneDisconnectedPlayers();
      this.broadcastState();
      this.checkQueueConditions();
      return true;
    }

    if (alivePlayers.length <= 1 && this.gamePlayers.length > 1) {
      if (this.turnTimer) clearInterval(this.turnTimer);

      const winner = alivePlayers[0];
      this.status = 'game_over';
      this.winner = winner;

      // Extract the prompt the final eliminated player failed on and compute easy, popular suggested words
      const missedPrompt = this.currentPrompt?.text || '';
      const suggestions = wordValidator.getSuggestedWords(missedPrompt, this.settings.language, 20);
      if (missedPrompt && suggestions.length > 0) {
        this.lastFailedWordSuggestion = {
          prompt: missedPrompt,
          word: suggestions[0],
          suggestions: suggestions,
          lang: this.settings.language
        };
      }

      // Add 1 point to lobby score
      const newScore = (this.scores.get(winner.id) || 0) + 1;
      this.scores.set(winner.id, newScore);

      this.io.to(this.code).emit('game_won', {
        winnerId: winner.id,
        winnerName: winner.name,
        avatar: winner.avatar,
        score: newScore,
        lastWordSuggestion: this.lastFailedWordSuggestion
      });

      this.broadcastChat({
        system: true,
        text: `👑 ${winner.name} won! (${newScore} ${newScore === 1 ? 'win' : 'wins'})`
      });

      // Kick any players who are still disconnected at the end of the round
      this.pruneDisconnectedPlayers();

      // Immediately broadcast game_over state with lastWordSuggestion so clients display it right away
      this.broadcastState();

      // Reset to waiting after 6 seconds
      setTimeout(() => {
        this.resetGame();
      }, 6000);

      return true;
    }

    return false;
  }

  resetGame() {
    this.status = 'waiting';
    this.gamePlayers = [];
    this.currentPrompt = null;
    this.winner = null;
    this.currentTypedText = '';
    this.promptPassCount = 0;
    // Kick anyone still disconnected when returning to lobby
    this.pruneDisconnectedPlayers();
    // Note: this.lastFailedWordSuggestion is preserved while players are waiting & queueing up!
    this.io.to(this.code).emit('player_typing', {
      playerId: null,
      text: ''
    });
    this.broadcastState();
    this.checkQueueConditions();
    botManager.onRoomReset(this);
  }

  handleWordTyping(socketId, text) {
    if (this.status !== 'in_game') return;
    const activePlayer = this.gamePlayers[this.currentTurnIndex];
    if (!activePlayer || activePlayer.id !== socketId) return;

    // Disallow spaces in typed text stream
    this.currentTypedText = (text || '').replace(/\s+/g, '').slice(0, 35);
    this.io.to(this.code).emit('player_typing', {
      playerId: socketId,
      text: this.currentTypedText
    });
  }

  handleSpectatorReaction(socketId, emoji) {
    if (this.status !== 'in_game') return;
    if (!ALLOWED_REACTIONS.has(emoji)) return;

    const player = this.players.get(socketId);
    if (!player) return;

    // Only spectators and eliminated players can send floating reactions
    const gp = this.gamePlayers.find(g => g.id === socketId);
    if (gp && gp.isAlive) return;

    const now = Date.now();
    const last = this.reactionCooldowns.get(socketId) || 0;
    if (now - last < REACTION_COOLDOWN_MS) return;
    this.reactionCooldowns.set(socketId, now);

    this.io.to(this.code).emit('spectator_reaction', {
      emoji,
      senderId: socketId,
      senderName: player.name
    });
  }

  broadcastChat({ system = false, senderId, name, avatar, text }) {
    this.io.to(this.code).emit('chat_message', {
      id: Math.random().toString(36).substring(2, 9),
      system,
      senderId,
      name,
      avatar,
      text,
      timestamp: Date.now()
    });
  }

  // Full state broadcast
  broadcastState() {
    const state = {
      code: this.code,
      isPublic: this.isPublic,
      isSoloTraining: this.isSoloTraining,
      hostId: this.hostId,
      status: this.status,
      settings: this.settings,
      effectiveDifficulty: this.getEffectiveDifficulty(),
      players: Array.from(this.players.values()).map(p => ({
        id: p.id,
        name: p.name,
        avatar: p.avatar,
        isQueued: p.isQueued,
        activeWindow: p.activeWindow,
        disconnected: Boolean(p.disconnected),
        isHost: p.id === this.hostId,
        score: this.scores.get(p.id) || 0
      })),
      gamePlayers: this.gamePlayers.map(p => ({
        id: p.id,
        name: p.name,
        avatar: p.avatar,
        lives: p.lives,
        maxLives: p.maxLives,
        isAlive: p.isAlive,
        disconnected: Boolean(p.disconnected),
        score: this.scores.get(p.id) || 0,
        usedLetters: Array.from(p.usedLetters || [])
      })),
      currentTurnIndex: this.currentTurnIndex,
      currentPrompt: this.currentPrompt ? this.currentPrompt.text : null,
      currentPromptRating: this.currentPrompt ? this.currentPrompt.rating : null,
      currentTurnTime: this.currentTurnTime,
      turnTimeRemaining: this.turnTimeRemaining,
      winner: this.winner,
      currentTypedText: this.currentTypedText || '',
      lastWordSuggestion: this.lastFailedWordSuggestion || null
    };

    this.io.to(this.code).emit('state_update', state);
  }
}

module.exports = GameManager;
