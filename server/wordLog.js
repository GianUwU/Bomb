const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');
// Raw append-only log of every submitted word (valid or not), one JSON object per line
const LOG_FILE = path.join(DATA_DIR, 'word_submissions.jsonl');
// Aggregated counts of submitted words that are NOT in the dictionary (per language)
const UNKNOWN_FILE = path.join(DATA_DIR, 'unknown_words.json');
// Admin decisions: words added to the dictionary / words ignored (per language)
const CUSTOM_FILE = path.join(DATA_DIR, 'custom_words.json');
const IGNORED_FILE = path.join(DATA_DIR, 'ignored_words.json');

const LANGS = ['en', 'de'];
const MAX_PLAYERS_TRACKED = 20;
const MAX_PROMPTS_TRACKED = 10;

function readJson(file, fallback) {
  try {
    if (fs.existsSync(file)) {
      return JSON.parse(fs.readFileSync(file, 'utf8'));
    }
  } catch (err) {
    console.error(`Failed to read ${path.basename(file)}:`, err);
  }
  return fallback;
}

function writeJson(file, data) {
  try {
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data), 'utf8');
    fs.renameSync(tmp, file);
  } catch (err) {
    console.error(`Failed to write ${path.basename(file)}:`, err);
  }
}

function normLang(lang) {
  return lang === 'de' ? 'de' : 'en';
}

class WordLog {
  constructor() {
    this.unknown = { en: {}, de: {} };
    this.custom = { en: new Set(), de: new Set() };
    this.ignored = { en: new Set(), de: new Set() };
    this.totals = { en: { submitted: 0, valid: 0, invalid: 0 }, de: { submitted: 0, valid: 0, invalid: 0 } };
    this.dirty = false;
    this.logBuffer = [];
    this.flushTimer = null;
  }

  load() {
    const unknown = readJson(UNKNOWN_FILE, {});
    const custom = readJson(CUSTOM_FILE, {});
    const ignored = readJson(IGNORED_FILE, {});

    for (const lang of LANGS) {
      this.unknown[lang] = (unknown.words && unknown.words[lang]) || {};
      if (unknown.totals && unknown.totals[lang]) {
        this.totals[lang] = { ...this.totals[lang], ...unknown.totals[lang] };
      }
      this.custom[lang] = new Set(Array.isArray(custom[lang]) ? custom[lang] : []);
      this.ignored[lang] = new Set(Array.isArray(ignored[lang]) ? ignored[lang] : []);
    }

    // Periodically flush aggregated stats and raw log lines to disk
    this.flushTimer = setInterval(() => this.save(), 15000);
    if (this.flushTimer.unref) this.flushTimer.unref();

    console.log(`Word log loaded: ${Object.keys(this.unknown.en).length} unknown EN, ${Object.keys(this.unknown.de).length} unknown DE, ${this.custom.en.size + this.custom.de.size} custom words`);
  }

  getCustomWords(lang) {
    return this.custom[normLang(lang)];
  }

  /**
   * Record a submitted word.
   * @param {object} entry { lang, word, prompt, player, valid, reason, inDictionary, room }
   */
  record({ lang, word, prompt, player, valid, reason, inDictionary, room }) {
    lang = normLang(lang);
    if (!word || typeof word !== 'string') return;
    const w = word.toLowerCase().slice(0, 60);
    if (!w) return;

    this.totals[lang].submitted++;
    if (valid) this.totals[lang].valid++;
    else this.totals[lang].invalid++;

    this.logBuffer.push(JSON.stringify({
      t: new Date().toISOString(),
      lang,
      room: room || null,
      player: player || null,
      word: w,
      prompt: prompt || null,
      valid: Boolean(valid),
      reason: valid ? null : (reason || null)
    }));

    // Track words that are not recognized as dictionary words (candidates for adding)
    if (!inDictionary && w.length >= 2 && /^[\p{L}'-]+$/u.test(w) && !this.ignored[lang].has(w) && !this.custom[lang].has(w)) {
      const now = Date.now();
      const item = this.unknown[lang][w] || { count: 0, players: [], prompts: [], firstAt: now, lastAt: now };
      item.count++;
      item.lastAt = now;
      if (player && !item.players.includes(player)) {
        item.players.push(player);
        if (item.players.length > MAX_PLAYERS_TRACKED) item.players.shift();
      }
      if (prompt && !item.prompts.includes(prompt)) {
        item.prompts.push(prompt);
        if (item.prompts.length > MAX_PROMPTS_TRACKED) item.prompts.shift();
      }
      this.unknown[lang][w] = item;
    }

    this.dirty = true;
  }

  getUnknownWords(lang, { limit = 100, q = '' } = {}) {
    lang = normLang(lang);
    const query = (q || '').toLowerCase().trim();
    const list = Object.entries(this.unknown[lang])
      .filter(([w]) => !query || w.includes(query))
      .map(([word, item]) => ({
        word,
        count: item.count,
        playerCount: item.players.length,
        players: item.players,
        prompts: item.prompts,
        firstAt: item.firstAt,
        lastAt: item.lastAt
      }))
      .sort((a, b) => b.count - a.count || b.playerCount - a.playerCount || b.lastAt - a.lastAt);

    return {
      lang,
      total: list.length,
      totals: this.totals[lang],
      customCount: this.custom[lang].size,
      ignoredCount: this.ignored[lang].size,
      words: list.slice(0, Math.max(1, Math.min(500, Number(limit) || 100)))
    };
  }

  addWord(lang, word) {
    lang = normLang(lang);
    const w = (word || '').toLowerCase().trim();
    if (!w) return false;
    this.custom[lang].add(w);
    this.ignored[lang].delete(w);
    delete this.unknown[lang][w];
    this.dirty = true;
    this.saveDecisions();
    this.save();
    return true;
  }

  ignoreWord(lang, word) {
    lang = normLang(lang);
    const w = (word || '').toLowerCase().trim();
    if (!w) return false;
    this.ignored[lang].add(w);
    delete this.unknown[lang][w];
    this.dirty = true;
    this.saveDecisions();
    this.save();
    return true;
  }

  saveDecisions() {
    writeJson(CUSTOM_FILE, { en: [...this.custom.en].sort(), de: [...this.custom.de].sort() });
    writeJson(IGNORED_FILE, { en: [...this.ignored.en].sort(), de: [...this.ignored.de].sort() });
  }

  save() {
    if (this.logBuffer.length > 0) {
      try {
        fs.appendFileSync(LOG_FILE, this.logBuffer.join('\n') + '\n', 'utf8');
        this.logBuffer = [];
      } catch (err) {
        console.error('Failed to append word submission log:', err);
      }
    }
    if (this.dirty) {
      writeJson(UNKNOWN_FILE, { words: this.unknown, totals: this.totals });
      this.dirty = false;
    }
  }
}

module.exports = new WordLog();
