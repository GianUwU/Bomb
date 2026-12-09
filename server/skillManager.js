const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');
const SKILLS_FILE = path.join(DATA_DIR, 'player_skills.json');

const DEFAULT_SKILL = 1.0;
const MIN_SKILL = 1.0;
const MAX_SKILL = 10.0;

// Logistic Item Response Theory (1PL Rasch / Elo) parameters:
// At prompt difficulty D == player skill S, expected pass probability is 75%
// (challenging enough to lose hearts and build tension without exploding every other turn).
const SCALE_TAU = 1.5;
const TARGET_PASS_PROB = 0.75;
const OFFSET_BETA = SCALE_TAU * Math.log(TARGET_PASS_PROB / (1 - TARGET_PASS_PROB)); // ~1.648

function normLang(lang) {
  return lang === 'de' ? 'de' : 'en';
}

function clampSkill(val) {
  return Math.max(MIN_SKILL, Math.min(MAX_SKILL, val));
}

class SkillManager {
  constructor() {
    // key -> { en: { skill, turns, passed, updatedAt }, de: { ... } }
    this.players = {};
    this.dirty = false;
    this.saveTimer = null;
  }

  load() {
    try {
      if (fs.existsSync(SKILLS_FILE)) {
        const raw = JSON.parse(fs.readFileSync(SKILLS_FILE, 'utf8'));
        if (raw && typeof raw === 'object') {
          this.players = raw;
        }
      }
    } catch (err) {
      console.error('Failed to load player skills:', err);
      this.players = {};
    }

    this.saveTimer = setInterval(() => {
      if (this.dirty) this.save();
    }, 30000);
    if (this.saveTimer.unref) this.saveTimer.unref();

    console.log(`Loaded skill ratings for ${Object.keys(this.players).length} players`);
  }

  save() {
    try {
      const tmp = `${SKILLS_FILE}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.players, null, 2), 'utf8');
      fs.renameSync(tmp, SKILLS_FILE);
      this.dirty = false;
    } catch (err) {
      console.error('Failed to save player skills:', err);
    }
  }

  getEntry(skillKey, lang) {
    const l = normLang(lang);
    if (!skillKey) {
      return { skill: DEFAULT_SKILL, turns: 0, passed: 0, updatedAt: 0 };
    }
    const record = this.players[skillKey];
    if (!record || !record[l]) {
      return { skill: DEFAULT_SKILL, turns: 0, passed: 0, updatedAt: 0 };
    }
    return record[l];
  }

  getSkill(skillKey, lang) {
    const entry = this.getEntry(skillKey, lang);
    return Math.round(clampSkill(entry.skill) * 10) / 10;
  }

  expectedPassProbability(skill, promptDifficulty) {
    const diff = skill - promptDifficulty + OFFSET_BETA;
    return 1 / (1 + Math.exp(-diff / SCALE_TAU));
  }

  /**
   * Update a player's skill rating after a turn resolves (passed or timed out).
   * @param {string} skillKey Stable player key ('user:<username>' or 'guest:<clientId>')
   * @param {string} lang 'en' | 'de'
   * @param {number} promptDifficulty 1.0 - 10.0
   * @param {boolean} passed
   */
  recordTurn(skillKey, lang, promptDifficulty, passed) {
    if (!skillKey) return null;
    const l = normLang(lang);
    const d = clampSkill(Number(promptDifficulty) || DEFAULT_SKILL);

    if (!this.players[skillKey]) {
      this.players[skillKey] = {};
    }
    if (!this.players[skillKey][l]) {
      this.players[skillKey][l] = {
        skill: DEFAULT_SKILL,
        turns: 0,
        passed: 0,
        updatedAt: Date.now()
      };
    }

    const entry = this.players[skillKey][l];
    const oldSkill = entry.skill;
    const expected = this.expectedPassProbability(oldSkill, d);
    const outcome = passed ? 1 : 0;

    // Higher K-factor for new players so they calibrate within ~2 games, settling at 0.25
    const kFactor = Math.max(0.25, 1.2 / Math.sqrt(1 + entry.turns / 4));
    const updated = clampSkill(oldSkill + kFactor * (outcome - expected));

    entry.skill = Math.round(updated * 100) / 100;
    entry.turns += 1;
    if (passed) entry.passed += 1;
    entry.updatedAt = Date.now();
    this.dirty = true;

    return {
      oldSkill: Math.round(oldSkill * 10) / 10,
      newSkill: Math.round(entry.skill * 10) / 10,
      turns: entry.turns
    };
  }

  getAverageSkill(skillKeys, lang) {
    if (!Array.isArray(skillKeys) || skillKeys.length === 0) {
      return DEFAULT_SKILL;
    }
    let sum = 0;
    for (const key of skillKeys) {
      sum += this.getEntry(key, lang).skill;
    }
    const avg = clampSkill(sum / skillKeys.length);
    return Math.round(avg * 10) / 10;
  }
}

module.exports = new SkillManager();
