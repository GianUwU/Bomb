const wordValidator = require('./wordValidator');
const skillManager = require('./skillManager');

const AVATAR_SHAPES = ['blob', 'cat', 'bear', 'bunny', 'devil', 'alien', 'robot', 'ghost', 'dino', 'star'];
const AVATAR_COLORS = ['#FF4757', '#FFA502', '#2ED573', '#1E90FF', '#9B59B6', '#FF6B81', '#00D2D3', '#576574'];
const AVATAR_FACES = ['happy', 'cool', 'wink', 'excited', 'derp', 'fire', 'serious', 'shocked', 'sleepy', 'evil'];

const REALISTIC_NAMES = [
  'Lukas', 'mira', 'tobi99', 'noah', 'jana', 'finn', 'sara', 'benji',
  'lena', 'max_w', 'elena', 'nico', 'paul', 'klara', 'tim', 'jonas',
  'leo', 'hannah', 'felix', 'mia', 'alex', 'david', 'nina', 'chris',
  'emily', 'sam', 'julian', 'lisa', 'jan', 'marvin', 'sophie', 'robin',
  'fabio', 'laura', 'luca', 'anna', 'marc', 'celine', 'dario', 'kevin'
];

// Adjacent keyboard neighbors (QWERTY / QWERTZ friendly) for realistic typos
const KEY_NEIGHBORS = {
  a: 'sqwz', b: 'vghn', c: 'xdfv', d: 'serfcx', e: 'wsdr', f: 'drtgvc',
  g: 'ftyhbv', h: 'gyujnb', i: 'ujko', j: 'huikmn', k: 'jiolm', l: 'kop',
  m: 'njk', n: 'bhjm', o: 'iklp', p: 'ol', q: 'wa', r: 'edft',
  s: 'awedxz', t: 'rfgy', u: 'yhji', v: 'cfgb', w: 'qase', x: 'zsdc',
  y: 'tghu', z: 'asx'
};

function rand(min, max) {
  return min + Math.random() * (max - min);
}

function randInt(min, max) {
  return Math.floor(rand(min, max + 1));
}

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function neighborKey(ch) {
  const lower = (ch || '').toLowerCase();
  const n = KEY_NEIGHBORS[lower];
  if (n && n.length > 0) {
    return n[Math.floor(Math.random() * n.length)];
  }
  return 'e';
}

function makePlausibleWrongGuess(targetWord, prompt, room) {
  const usedList = Array.from(room.usedWords || []);
  // 1. Occasionally repeat an already-used valid word (classic human mistake!)
  if (!room.settings.allowRepeats && usedList.length > 0 && Math.random() < 0.3) {
    const matchingUsed = usedList.filter(w => wordValidator.containsPrompt(w, prompt));
    if (matchingUsed.length > 0) {
      return pick(matchingUsed);
    }
  }

  // 2. Otherwise mangle a real candidate slightly so it looks like a genuine typo or short fake inflection
  const base = (targetWord || prompt || 'word').toLowerCase();
  const strategies = [];

  if (base.length >= 4) {
    // Swap two adjacent letters
    const idx = randInt(1, base.length - 2);
    strategies.push(base.slice(0, idx) + base[idx + 1] + base[idx] + base.slice(idx + 2));
    // Wrong neighbor letter
    strategies.push(base.slice(0, idx) + neighborKey(base[idx]) + base.slice(idx + 1));
    // Drop a letter
    strategies.push(base.slice(0, idx) + base.slice(idx + 1));
    // Double a letter (only if still reasonably short)
    if (base.length <= 7) {
      strategies.push(base.slice(0, idx) + base[idx] + base.slice(idx));
    }
  }
  // Short plausible fake ending (avoid making overly long words)
  if (base.length <= 6) {
    const suffixes = room.settings.language === 'de' ? ['er', 'en', 'ig', 'te', 's'] : ['ed', 'er', 'es', 'ly', 's'];
    strategies.push(base + pick(suffixes));
  } else {
    strategies.push(base.slice(0, -1) + neighborKey(base[base.length - 1]));
  }

  // Pick first variant that is NOT actually valid in the dictionary
  for (const candidate of strategies.sort(() => Math.random() - 0.5)) {
    const check = wordValidator.validate(candidate, prompt, room.settings, room.usedWords);
    if (!check.valid) return candidate;
  }
  return base.slice(0, 7) + 's';
}

class BotManager {
  constructor() {
    this.bots = new Map(); // botId -> BotInstance
  }

  generateRandomName(existingNames = new Set()) {
    const lowerUsed = new Set(Array.from(existingNames).map(n => String(n).toLowerCase()));
    const available = REALISTIC_NAMES.filter(n => !lowerUsed.has(n.toLowerCase()));
    if (available.length > 0) return pick(available);
    return `${pick(REALISTIC_NAMES)}${randInt(10, 99)}`;
  }

  generateRandomAvatar() {
    return {
      shape: pick(AVATAR_SHAPES),
      color: pick(AVATAR_COLORS),
      face: pick(AVATAR_FACES),
      hat: 'none'
    };
  }

  createBot(room, { name, difficulty, avatar } = {}) {
    const existingNames = new Set(Array.from(room.players.values()).map(p => p.name));
    const botId = `bot_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    const cleanName = (name && String(name).trim())
      ? String(name).trim().slice(0, 20)
      : this.generateRandomName(existingNames);
    const diff = Math.max(1, Math.min(10, Number(difficulty) || 4));
    const botAvatar = {
      shape: AVATAR_SHAPES.includes(avatar?.shape) ? avatar.shape : pick(AVATAR_SHAPES),
      color: AVATAR_COLORS.includes(avatar?.color) ? avatar.color : pick(AVATAR_COLORS),
      face: AVATAR_FACES.includes(avatar?.face) ? avatar.face : pick(AVATAR_FACES),
      hat: 'none'
    };

    const bot = {
      id: botId,
      roomCode: room.code,
      name: cleanName,
      difficulty: diff,
      avatar: botAvatar,
      timers: new Set(),
      turnToken: 0,
      removed: false
    };

    this.bots.set(botId, bot);

    // Join the room as a completely normal player (with isBot internal flag, never broadcast to clients)
    room.addBotPlayer(bot);

    // Queue up after a natural human delay (not instant!)
    this.scheduleQueue(room, bot, randInt(1600, 4500));

    return bot;
  }

  setBotTimeout(bot, fn, delayMs) {
    if (!bot || bot.removed) return null;
    const timer = setTimeout(() => {
      bot.timers.delete(timer);
      if (!bot.removed) fn();
    }, Math.max(10, Math.round(delayMs)));
    bot.timers.add(timer);
    return timer;
  }

  clearTurnTimers(bot) {
    if (!bot) return;
    bot.turnToken++;
  }

  destroyBot(botId) {
    const bot = this.bots.get(botId);
    if (!bot) return;
    bot.removed = true;
    bot.turnToken++;
    for (const timer of bot.timers) {
      clearTimeout(timer);
    }
    bot.timers.clear();
    this.bots.delete(botId);
  }

  destroyRoomBots(roomCode) {
    for (const [botId, bot] of Array.from(this.bots.entries())) {
      if (bot.roomCode === roomCode) {
        this.destroyBot(botId);
      }
    }
  }

  // Schedule a realistic delayed queue toggle
  scheduleQueue(room, bot, delayMs = null) {
    if (!bot || bot.removed) return;
    const player = room.players.get(bot.id);
    if (!player || player.isQueued) return;

    // Slightly quicker if others are already waiting or countdown is running
    const hasQueued = room.getQueuedPlayers().length > 0;
    const wait = delayMs !== null
      ? delayMs
      : (hasQueued ? randInt(1200, 3200) : randInt(2000, 5200));

    this.setBotTimeout(bot, () => {
      const p = room.players.get(bot.id);
      if (!p || p.isQueued) return;
      if (room.status === 'in_game') {
        const gp = room.gamePlayers.find(g => g.id === bot.id);
        if (gp && gp.isAlive) return; // Alive in game, can't queue mid-round
      }
      room.toggleQueue(bot.id);
    }, wait);
  }

  // Called by Room whenever a round ends and returns to lobby
  onRoomReset(room) {
    for (const bot of this.bots.values()) {
      if (bot.roomCode !== room.code || bot.removed) continue;
      this.clearTurnTimers(bot);
      // Natural staggered re-queue between 1.8s and 5.2s
      this.scheduleQueue(room, bot, randInt(1800, 5200));
    }
  }

  // Called when a player explodes (bots spectating may occasionally react, and eliminated bot queues for next round)
  onPlayerExploded(room, explodedPlayerId, isEliminated) {
    for (const bot of this.bots.values()) {
      if (bot.roomCode !== room.code || bot.removed) continue;

      if (explodedPlayerId === bot.id) {
        this.clearTurnTimers(bot);
        if (isEliminated) {
          // Queue for next match after a realistic pause
          this.scheduleQueue(room, bot, randInt(2500, 6500));
        }
        continue;
      }

      // If this bot is spectating / eliminated, occasionally react naturally
      const gp = room.gamePlayers.find(g => g.id === bot.id);
      const isSpectating = !gp || !gp.isAlive;
      if (isSpectating && room.status === 'in_game' && Math.random() < 0.3) {
        const emoji = isEliminated ? pick(['💀', '😱', '💣']) : pick(['😱', '😂', '🔥', '💣']);
        this.setBotTimeout(bot, () => {
          if (room.status === 'in_game') {
            room.handleSpectatorReaction(bot.id, emoji);
          }
        }, randInt(600, 1800));
      }
    }
  }

  onAlphabetCompleted(room, playerId) {
    for (const bot of this.bots.values()) {
      if (bot.roomCode !== room.code || bot.removed || bot.id === playerId) continue;
      const gp = room.gamePlayers.find(g => g.id === bot.id);
      const isSpectating = !gp || !gp.isAlive;
      if (isSpectating && room.status === 'in_game' && Math.random() < 0.4) {
        this.setBotTimeout(bot, () => {
          if (room.status === 'in_game') {
            room.handleSpectatorReaction(bot.id, pick(['👏', '🔥', '🎉', '❤️']));
          }
        }, randInt(700, 1900));
      }
    }
  }

  // Helper: type a string character-by-character with human cadence & occasional live backspace typo
  typeWordNaturally(room, bot, token, word, charSpeedMs, allowMidTypo, onDone) {
    const chars = word.split('');
    let built = '';
    let idx = 0;
    const typoIndex = (allowMidTypo && chars.length >= 4 && Math.random() < 0.28)
      ? randInt(1, chars.length - 2)
      : -1;
    let didTypo = false;

    const isStillMyTurn = () => {
      if (bot.removed || bot.turnToken !== token) return false;
      if (room.status !== 'in_game' || room.isExploding) return false;
      const active = room.gamePlayers[room.currentTurnIndex];
      return Boolean(active && active.id === bot.id && active.isAlive);
    };

    const step = () => {
      if (!isStillMyTurn()) return;

      if (idx === typoIndex && !didTypo) {
        didTypo = true;
        const wrongChar = neighborKey(chars[idx]);
        room.handleWordTyping(bot.id, built + wrongChar);
        // Pause noticing the typo, then backspace it
        this.setBotTimeout(bot, () => {
          if (!isStillMyTurn()) return;
          room.handleWordTyping(bot.id, built);
          this.setBotTimeout(bot, step, randInt(80, 160));
        }, randInt(170, 340));
        return;
      }

      if (idx < chars.length) {
        built += chars[idx];
        idx++;
        room.handleWordTyping(bot.id, built);
        const jitter = rand(0.65, 1.45);
        // Occasional tiny human micro-hesitation mid-word
        const extraPause = (idx > 2 && Math.random() < 0.08) ? randInt(140, 280) : 0;
        this.setBotTimeout(bot, step, charSpeedMs * jitter + extraPause);
      } else {
        // Brief pause before hitting Enter
        this.setBotTimeout(bot, () => {
          if (!isStillMyTurn()) return;
          onDone();
        }, randInt(90, 230));
      }
    };

    step();
  }

  // Pick a natural, mostly short everyday word matching the bot's skill & alphabet needs
  pickBotWord(room, bot, prompt) {
    const lang = room.settings.language || 'en';
    const { shortCommon, medCommon, longCommon, rare } = wordValidator.getBotCandidateWords(
      prompt, lang, room.usedWords, room.settings, 50
    );

    const isValid = (w) => wordValidator.validate(w, prompt, room.settings, room.usedWords).valid;
    const validShort = shortCommon.filter(isValid); // 3-6 chars
    const validMed = medCommon.filter(isValid);     // 7-8 chars
    const validLong = longCommon.filter(isValid);   // 9-12 chars

    // Choose length tier like a real human: strongly prefer short 3-6 letter words,
    // occasionally 7-8 letter words, and almost never 9+ letter words unless forced
    let candidates = [];
    const r = Math.random();
    const shortPref = bot.difficulty <= 5 ? 0.84 : 0.72;
    const medPref = bot.difficulty <= 5 ? 0.98 : 0.94;

    if (validShort.length > 0 && (r < shortPref || (validMed.length === 0 && validLong.length === 0))) {
      candidates = validShort;
    } else if (validMed.length > 0 && (r < medPref || validLong.length === 0)) {
      candidates = validMed;
    } else if (validLong.length > 0) {
      candidates = validLong;
    } else if (validShort.length > 0) {
      candidates = validShort;
    } else if (validMed.length > 0) {
      candidates = validMed;
    } else {
      const validRare = rare.filter(isValid);
      if (validRare.length === 0) return null;
      // Casual/beginner bots rarely know obscure non-common dictionary words
      if (bot.difficulty <= 4 && Math.random() < 0.65) return null;
      // Prefer shorter rare words too
      validRare.sort((a, b) => a.length - b.length);
      candidates = validRare;
    }

    // Lower-skill bots draw from the most common words at the top; higher-skill bots know broader vocabulary
    const poolSize = Math.min(candidates.length, Math.max(4, Math.round(bot.difficulty * 3.5)));
    const pool = candidates.slice(0, poolSize);

    // Subtle alphabet-letter preference (stronger for skilled bots, occasional for casual bots)
    const gp = room.gamePlayers.find(g => g.id === bot.id);
    const usedLetters = gp?.usedLetters || new Set();
    if (usedLetters.size >= 10 && Math.random() < (0.20 + bot.difficulty * 0.04)) {
      const scored = pool.map(w => {
        const norm = w.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
        let newCount = 0;
        const seen = new Set();
        for (const ch of norm) {
          if (ch >= 'A' && ch <= 'Z' && !usedLetters.has(ch) && !seen.has(ch)) {
            seen.add(ch);
            newCount++;
          }
        }
        return { w, newCount };
      }).sort((a, b) => b.newCount - a.newCount || a.w.length - b.w.length);
      const top = scored.slice(0, Math.min(4, scored.length));
      return pick(top).w;
    }

    // Weight strongly toward earlier (more everyday) words
    const weightedIdx = Math.floor(Math.pow(Math.random(), 1.6) * pool.length);
    return pool[weightedIdx];
  }

  // Called by Room.nextTurn() when it is a bot's turn
  onTurnStart(room, activePlayer) {
    const bot = this.bots.get(activePlayer.id);
    if (!bot || bot.removed) return;

    const token = ++bot.turnToken;
    const promptObj = room.currentPrompt;
    if (!promptObj) return;

    const promptText = promptObj.text;
    const promptDiff = Number(promptObj.rating) || 3.0;
    const turnTimeMs = Math.max(3000, (room.currentTurnTime || 15) * 1000);

    const targetWord = this.pickBotWord(room, bot, promptText);

    // Probability of solving this turn based on bot skill vs string difficulty
    // Matches skillManager: 75% pass / 25% fail when promptDiff === bot.difficulty
    const expectedPass = skillManager.expectedPassProbability(bot.difficulty, promptDiff);
    const willSolve = Boolean(targetWord) && (Math.random() < expectedPass);

    // Human typing speed scaled by skill: diff 1 -> ~175ms/char, diff 5 -> ~125ms/char, diff 10 -> ~75ms/char
    const baseCharMs = Math.max(72, 186 - bot.difficulty * 11.2);
    // Speed up slightly when timer is short (high heat urgency)
    const urgencyScale = Math.min(1.0, Math.max(0.6, turnTimeMs / 10000));
    const charSpeedMs = baseCharMs * urgencyScale;

    const isStillMyTurn = () => {
      if (bot.removed || bot.turnToken !== token) return false;
      if (room.status !== 'in_game' || room.isExploding) return false;
      const active = room.gamePlayers[room.currentTurnIndex];
      return Boolean(active && active.id === bot.id && active.isAlive);
    };

    if (!willSolve) {
      // Bot is stumped! Struggle realistically across the full turn instead of going silent early
      const wave1Delay = rand(turnTimeMs * 0.22, turnTimeMs * 0.44);
      this.setBotTimeout(bot, () => {
        if (!isStillMyTurn()) return;
        const fakeGuess1 = makePlausibleWrongGuess(targetWord, promptText, room);

        const scheduleWave2 = () => {
          const remainingMs = Math.max(0, (room.turnTimeRemaining || 0) * 1000);
          if (remainingMs < 2400 || !isStillMyTurn()) return;
          const wave2Delay = rand(remainingMs * 0.28, remainingMs * 0.56);
          this.setBotTimeout(bot, () => {
            if (!isStillMyTurn()) return;
            const fakeGuess2 = makePlausibleWrongGuess(targetWord, promptText, room);
            if (Math.random() < 0.55) {
              // Second desperate wrong guess late in the turn
              this.typeWordNaturally(room, bot, token, fakeGuess2, charSpeedMs * 0.95, false, () => {
                room.submitWord(bot.id, fakeGuess2);
                // Maybe start typing half a word right before explosion
                if (room.turnTimeRemaining > 1.6 && Math.random() < 0.5) {
                  this.setBotTimeout(bot, () => {
                    if (!isStillMyTurn()) return;
                    room.handleWordTyping(bot.id, '');
                    this.setBotTimeout(bot, () => {
                      const partial = promptText.slice(0, Math.max(2, promptText.length));
                      this.typeWordNaturally(room, bot, token, partial, charSpeedMs * 1.1, false, () => {});
                    }, randInt(250, 500));
                  }, randInt(450, 850));
                }
              });
            } else {
              // Type partial letters frantically near the end until bomb blows
              const partial = fakeGuess2.slice(0, Math.min(fakeGuess2.length, randInt(3, 5)));
              this.typeWordNaturally(room, bot, token, partial, charSpeedMs * 1.15, false, () => {});
            }
          }, wave2Delay);
        };

        if (Math.random() < 0.5) {
          // Wave 1: submit a wrong guess, pause, clear, then try again later
          this.typeWordNaturally(room, bot, token, fakeGuess1, charSpeedMs * 1.05, false, () => {
            room.submitWord(bot.id, fakeGuess1);
            this.setBotTimeout(bot, () => {
              if (!isStillMyTurn()) return;
              room.handleWordTyping(bot.id, '');
              scheduleWave2();
            }, randInt(500, 950));
          });
        } else {
          // Wave 1: type a few letters, hesitate, backspace/clear, keep thinking
          const partial = fakeGuess1.slice(0, Math.min(fakeGuess1.length, randInt(2, 4)));
          this.typeWordNaturally(room, bot, token, partial, charSpeedMs * 1.15, false, () => {
            this.setBotTimeout(bot, () => {
              if (!isStillMyTurn()) return;
              room.handleWordTyping(bot.id, '');
              scheduleWave2();
            }, randInt(600, 1250));
          });
        }
      }, wave1Delay);
      return;
    }

    // Bot WILL attempt to solve — spread response times realistically across the full turn timer!
    const relDiff = promptDiff - bot.difficulty; // negative = easy, 0 = at skill, positive = hard
    const isShortWord = targetWord.length <= 5;
    const isLongWord = targetWord.length >= 7;

    // On short everyday words (<= 5 chars), allow occasional very fast "instant recognition" snaps
    const snapChance = isShortWord
      ? Math.max(0.12, Math.min(0.45, 0.25 - relDiff * 0.08 + (bot.difficulty - 5) * 0.03))
      : 0;
    if (isShortWord && Math.random() < snapChance) {
      const snapThinkMs = Math.min(
        Math.max(380, turnTimeMs * 0.22),
        rand(420, Math.max(780, 1450 - bot.difficulty * 75)) * urgencyScale
      );
      const snapCharMs = Math.max(48, charSpeedMs * 0.75);
      this.setBotTimeout(bot, () => {
        if (!isStillMyTurn()) return;
        this.typeWordNaturally(room, bot, token, targetWord, snapCharMs, false, () => {
          room.submitWord(bot.id, targetWord);
        });
      }, snapThinkMs);
      return;
    }

    // Longer words take slightly more deliberate typing; never snap-fired
    const solveCharMs = isLongWord ? charSpeedMs * 1.08 : charSpeedMs;
    const estRealTypingMs = targetWord.length * solveCharMs + 500;
    const penaltyReserveMs = room.settings.penalty ? 1300 : 0;
    const wrongGuessChance = Math.max(0.12, 0.32 - bot.difficulty * 0.02);
    const doWrongGuessFirst = Math.random() < wrongGuessChance && (turnTimeMs > estRealTypingMs + penaltyReserveMs + 4200);

    // Reserve enough tail time so the winning word finishes cleanly before explosion
    const safetyBufferMs = Math.min(1100, turnTimeMs * 0.12);
    const maxThinkWindowMs = Math.max(700, turnTimeMs - estRealTypingMs - safetyBufferMs);

    // Pick a natural pacing archetype based on prompt difficulty relative to bot skill & word length
    const quickChance = isLongWord
      ? 0.05
      : Math.max(0.08, Math.min(0.42, 0.22 - relDiff * 0.09 + (bot.difficulty - 5) * 0.02));
    const lateClutchChance = Math.max(
      0.16,
      Math.min(0.62, (isLongWord ? 0.40 : 0.30) + relDiff * 0.11 - (bot.difficulty - 5) * 0.02)
    );
    const roll = Math.random();

    let targetThinkFraction;
    if (roll < quickChance) {
      // Quick spark: recognizes a word relatively fast (16% - 34% of available time)
      targetThinkFraction = rand(0.16, 0.34);
    } else if (roll < quickChance + lateClutchChance) {
      // Late clutch / brain-freeze: thinks most of the turn and clutches near the end (66% - 88%)
      targetThinkFraction = rand(0.66, 0.88);
    } else {
      // Normal human thinking pace (38% - 66% of available time)
      targetThinkFraction = rand(0.38, 0.66);
    }

    // Minimum realistic reaction floor (higher for long words so they never appear unrealistically fast)
    const baseFloor = isLongWord
      ? Math.max(2200, (3100 - bot.difficulty * 85) * urgencyScale)
      : Math.max(900, (1650 - bot.difficulty * 65) * urgencyScale);
    const reactionFloorMs = Math.min(maxThinkWindowMs, baseFloor);
    const totalThinkMs = Math.max(reactionFloorMs, Math.min(maxThinkWindowMs, maxThinkWindowMs * targetThinkFraction));

    if (doWrongGuessFirst) {
      // Make a plausible wrong guess partway through thinking, react & think again, then type the real word
      const wrongWord = makePlausibleWrongGuess(targetWord, promptText, room);
      const estWrongTypingMs = wrongWord.length * charSpeedMs + 350;
      const firstDelay = Math.max(
        Math.min(maxThinkWindowMs, Math.max(900, (1650 - bot.difficulty * 65) * urgencyScale)),
        Math.min(turnTimeMs * 0.45, totalThinkMs * rand(0.38, 0.58))
      );

      this.setBotTimeout(bot, () => {
        if (!isStillMyTurn()) return;
        this.typeWordNaturally(room, bot, token, wrongWord, charSpeedMs, false, () => {
          room.submitWord(bot.id, wrongWord);
          // Pause reacting to rejection, clear input
          this.setBotTimeout(bot, () => {
            if (!isStillMyTurn()) return;
            room.handleWordTyping(bot.id, '');
            // Think a realistic second beat before typing the winning word (capped so it still fits in remaining time)
            const remainingMs = Math.max(0, (room.turnTimeRemaining || 0) * 1000);
            const maxSecondWait = Math.max(250, remainingMs - estRealTypingMs - safetyBufferMs);
            const desiredSecondWait = Math.max(500, totalThinkMs - firstDelay - estWrongTypingMs);
            const secondWait = Math.min(maxSecondWait, rand(desiredSecondWait * 0.5, desiredSecondWait * 0.95));
            const fasterCharMs = remainingMs < 4500 ? solveCharMs * 0.8 : solveCharMs * 0.92;

            this.setBotTimeout(bot, () => {
              if (!isStillMyTurn()) return;
              this.typeWordNaturally(room, bot, token, targetWord, fasterCharMs, true, () => {
                room.submitWord(bot.id, targetWord);
              });
            }, Math.max(220, secondWait));
          }, randInt(480, 900));
        });
      }, firstDelay);
      return;
    }

    // Optional realistic false-start when thinking for a while (type 2-3 letters, delete, keep thinking, then solve)
    const doFalseStart = totalThinkMs > 4200 && Math.random() < 0.35;
    if (doFalseStart) {
      const falseStartAt = totalThinkMs * rand(0.32, 0.52);
      const falseFrag = makePlausibleWrongGuess(targetWord, promptText, room).slice(0, randInt(2, 4));
      this.setBotTimeout(bot, () => {
        if (!isStillMyTurn()) return;
        this.typeWordNaturally(room, bot, token, falseFrag, charSpeedMs * 1.1, false, () => {
          this.setBotTimeout(bot, () => {
            if (!isStillMyTurn()) return;
            room.handleWordTyping(bot.id, '');
            const remainingMs = Math.max(0, (room.turnTimeRemaining || 0) * 1000);
            const maxRest = Math.max(250, remainingMs - estRealTypingMs - safetyBufferMs);
            const restWait = Math.min(maxRest, Math.max(450, totalThinkMs - falseStartAt - 1200));
            const finalCharMs = remainingMs < 4500 ? solveCharMs * 0.82 : solveCharMs;

            this.setBotTimeout(bot, () => {
              if (!isStillMyTurn()) return;
              this.typeWordNaturally(room, bot, token, targetWord, finalCharMs, true, () => {
                room.submitWord(bot.id, targetWord);
              });
            }, restWait);
          }, randInt(420, 820));
        });
      }, falseStartAt);
      return;
    }

    // Standard single-attempt solve after realistic thinking time
    this.setBotTimeout(bot, () => {
      if (!isStillMyTurn()) return;
      const remainingMs = Math.max(0, (room.turnTimeRemaining || 0) * 1000);
      const finalCharMs = remainingMs < 4500 ? solveCharMs * 0.82 : solveCharMs;
      this.typeWordNaturally(room, bot, token, targetWord, finalCharMs, true, () => {
        room.submitWord(bot.id, targetWord);
      });
    }, totalThinkMs);
  }
}

module.exports = new BotManager();
