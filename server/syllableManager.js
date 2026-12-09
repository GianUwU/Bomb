const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');

class SyllableManager {
  constructor() {
    this.syllables = {
      en: [],
      de: []
    };
    this.lookup = {
      en: new Map(),
      de: new Map()
    };
    // Precomputed superstrings index for fast O(1) difficulty propagation
    this.superstrings = {
      en: new Map(),
      de: new Map()
    };
    this.recentActivity = [];
    this.dirty = false;
    this.saveTimer = null;
  }

  load() {
    for (const lang of ['en', 'de']) {
      const filePath = path.join(DATA_DIR, `syllables_${lang}.json`);
      if (fs.existsSync(filePath)) {
        try {
          let list = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
          // Enforce max syllable length of 3
          list = list.filter(item => item.len >= 2 && item.len <= 3);
          this.syllables[lang] = list;
          this.superstrings[lang] = new Map();

          for (const item of list) {
            this.lookup[lang].set(item.text, item);

            // Index 3-letter words by their 2-letter subcomponents
            if (item.len === 3) {
              const sub1 = item.text.slice(0, 2);
              const sub2 = item.text.slice(1, 3);
              if (!this.superstrings[lang].has(sub1)) this.superstrings[lang].set(sub1, []);
              this.superstrings[lang].get(sub1).push(item);
              if (sub1 !== sub2) {
                if (!this.superstrings[lang].has(sub2)) this.superstrings[lang].set(sub2, []);
                this.superstrings[lang].get(sub2).push(item);
              }
            }
          }
          console.log(`Loaded ${list.length} syllables (max len 3) for language '${lang}'`);
        } catch (err) {
          console.error(`Error loading syllables for ${lang}:`, err);
          this.syllables[lang] = [];
        }
      }
    }

    // Auto-save modified ratings periodically
    this.saveTimer = setInterval(() => {
      if (this.dirty) {
        this.save();
      }
    }, 60 * 1000);
  }

  save() {
    for (const lang of ['en', 'de']) {
      const filePath = path.join(DATA_DIR, `syllables_${lang}.json`);
      try {
        fs.writeFileSync(filePath, JSON.stringify(this.syllables[lang], null, 2), 'utf-8');
      } catch (err) {
        console.error(`Failed to save syllables for ${lang}:`, err);
      }
    }
    this.dirty = false;
  }

  // Pick a syllable matching host settings (target difficulty 1-10, max length strictly capped at 3)
  getRandomSyllable(lang = 'en', targetDifficulty = 3, maxLen = 3, previousPrompts = new Set()) {
    const list = this.syllables[lang] || this.syllables.en;
    if (!list || list.length === 0) return { text: 'in', rating: 1.0 };

    const effectiveMaxLen = Math.min(3, Math.max(2, maxLen));

    // Filter candidates by length and avoid recently used
    const candidates = list.filter(s => s.len <= effectiveMaxLen && s.len >= 2 && !previousPrompts.has(s.text));
    const pool = candidates.length > 50 ? candidates : list.filter(s => s.len <= effectiveMaxLen);

    if (pool.length === 0) {
      return { text: 'in', rating: 1.0 };
    }

    // Weighted selection centered on targetDifficulty using Gaussian decay
    const sigma = 1.1; // standard deviation
    const target = Math.max(1, Math.min(10, targetDifficulty));

    // Calculate weights
    let totalWeight = 0;
    const weighted = new Array(pool.length);
    for (let i = 0; i < pool.length; i++) {
      const diff = pool[i].rating - target;
      const weight = Math.exp(-(diff * diff) / (2 * sigma * sigma));
      weighted[i] = weight;
      totalWeight += weight;
    }

    // Sample
    let randomVal = Math.random() * totalWeight;
    for (let i = 0; i < pool.length; i++) {
      randomVal -= weighted[i];
      if (randomVal <= 0) {
        return pool[i];
      }
    }

    return pool[Math.floor(Math.random() * pool.length)];
  }

  // Dynamically record player success or failure on a syllable
  // Propagates difficulty to correlated sub/superstrings to accelerate convergence
  recordResult(lang = 'en', text, success) {
    if (!text) return null;
    const lookupMap = this.lookup[lang] || this.lookup.en;
    const item = lookupMap.get(text.toLowerCase());
    if (!item) return null;

    const oldRating = item.rating;
    item.prompted = (item.prompted || 0) + 1;
    if (success) {
      item.passed = (item.passed || 0) + 1;
    } else {
      item.failed = (item.failed || 0) + 1;
    }
    item.lastPromptedAt = Date.now();

    // Adjust rating dynamically
    const failRate = item.failed / item.prompted;
    const expectedFailRate = 0.05 + (item.baseDifficulty - 1) * 0.05;
    const diffDelta = (failRate - expectedFailRate) * 2.0;

    const learningRate = Math.min(0.5, 1.0 / Math.sqrt(item.prompted));
    let newRating = item.rating + diffDelta * learningRate;
    newRating = Math.max(1.0, Math.min(10.0, Math.round(newRating * 10) / 10));

    item.rating = newRating;

    // Record history point for sparklines & progression chart (keep up to 30)
    if (!Array.isArray(item.history)) {
      item.history = [];
    }
    item.history.push({
      t: Date.now(),
      rating: newRating,
      success: Boolean(success)
    });
    if (item.history.length > 30) {
      item.history.shift();
    }

    let propagatedCount = 0;

    // 1. If syllable is FAILED:
    // Any larger superstring that CONTAINS this syllable (e.g. 'eg' failed -> 'egg', 'beg', 'leg')
    // is mathematically strictly harder or equal because Words(egg) is a subset of Words(eg).
    // Propagate upward difficulty bump to all containing superstrings!
    if (!success && item.len === 2) {
      const superstrings = this.superstrings[lang]?.get(item.text) || [];
      for (const superItem of superstrings) {
        if (!superItem || superItem.text === item.text) continue;
        const oldSuperRating = superItem.rating;
        // Bump superstring rating upwards without inflating direct gameplay round counts
        const upwardBump = Math.max(0.1, Math.min(0.4, (newRating - oldSuperRating) * 0.3 + 0.15));
        superItem.rating = Math.max(1.0, Math.min(10.0, Math.round((superItem.rating + upwardBump) * 10) / 10));
        superItem.correlatedUpdates = (superItem.correlatedUpdates || 0) + 1;
        superItem.lastCorrelatedAt = Date.now();

        if (!Array.isArray(superItem.history)) superItem.history = [];
        superItem.history.push({
          t: Date.now(),
          rating: superItem.rating,
          success: false,
          correlatedFrom: item.text
        });
        if (superItem.history.length > 30) superItem.history.shift();
        propagatedCount++;
      }
    }

    // 2. If syllable is PASSED:
    // Any smaller substring CONTAINED WITHIN this syllable (e.g. 'tir' passed -> 'ti', 'ir')
    // is mathematically at least as easy because all valid words for 'tir' also work for 'ti' and 'ir'.
    // Propagate downward difficulty nudge to all contained substrings!
    if (success && item.len === 3) {
      const sub1 = item.text.slice(0, 2);
      const sub2 = item.text.slice(1, 3);
      const targets = [lookupMap.get(sub1), (sub1 !== sub2 ? lookupMap.get(sub2) : null)].filter(Boolean);

      for (const subItem of targets) {
        if (!subItem || subItem.text === item.text) continue;
        const oldSubRating = subItem.rating;
        // Nudge substring rating downwards towards easier without inflating direct gameplay round counts
        const downwardNudge = Math.max(0.1, Math.min(0.4, (oldSubRating - newRating) * 0.3 + 0.15));
        subItem.rating = Math.max(1.0, Math.min(10.0, Math.round((subItem.rating - downwardNudge) * 10) / 10));
        subItem.correlatedUpdates = (subItem.correlatedUpdates || 0) + 1;
        subItem.lastCorrelatedAt = Date.now();

        if (!Array.isArray(subItem.history)) subItem.history = [];
        subItem.history.push({
          t: Date.now(),
          rating: subItem.rating,
          success: true,
          correlatedFrom: item.text
        });
        if (subItem.history.length > 30) subItem.history.shift();
        propagatedCount++;
      }
    }

    // Append to global recent activity log
    const activityItem = {
      id: Date.now() + '-' + Math.random().toString(36).slice(2, 7),
      time: Date.now(),
      lang,
      text: item.text,
      len: item.len,
      success: Boolean(success),
      oldRating,
      newRating,
      delta: Math.round((newRating - item.baseDifficulty) * 10) / 10,
      shift: Math.round((newRating - oldRating) * 10) / 10,
      prompted: item.prompted,
      failRate: Math.round(failRate * 100),
      propagatedCount
    };
    this.recentActivity.unshift(activityItem);
    if (this.recentActivity.length > 100) {
      this.recentActivity.pop();
    }

    this.dirty = true;
    return activityItem;
  }

  formatItemSummary(item) {
    const prompted = item.prompted || 0;
    const passed = item.passed || 0;
    const failed = item.failed || 0;
    const delta = Math.round((item.rating - item.baseDifficulty) * 10) / 10;
    const failRate = prompted > 0 ? Math.round((failed / prompted) * 100) : 0;
    return {
      text: item.text,
      len: item.len,
      words: item.words,
      baseDifficulty: item.baseDifficulty,
      rating: item.rating,
      delta,
      prompted,
      passed,
      failed,
      failRate,
      lastPromptedAt: item.lastPromptedAt || null,
      history: item.history || []
    };
  }

  getAdminStats(lang = 'en') {
    const list = this.syllables[lang] || this.syllables.en || [];
    let totalPrompted = 0;
    let totalPassed = 0;
    let totalFailed = 0;
    let gainingCount = 0;
    let losingCount = 0;
    let playedCount = 0;

    const playedItems = [];

    for (const item of list) {
      const prompted = item.prompted || 0;
      const delta = Math.round((item.rating - item.baseDifficulty) * 10) / 10;
      if (prompted > 0) {
        playedCount++;
        totalPrompted += prompted;
        totalPassed += (item.passed || 0);
        totalFailed += (item.failed || 0);
        playedItems.push(item);
      }
      if (delta > 0.05) gainingCount++;
      else if (delta < -0.05) losingCount++;
    }

    // Top gaining difficulty (highest positive delta first, including correlated shifts)
    const topGaining = [...list]
      .filter(item => (item.rating - item.baseDifficulty) > 0.05)
      .sort((a, b) => (b.rating - b.baseDifficulty) - (a.rating - a.baseDifficulty) || (b.prompted || 0) - (a.prompted || 0))
      .slice(0, 15)
      .map(item => this.formatItemSummary(item));

    // Top losing difficulty (highest negative delta first, including correlated shifts)
    const topLosing = [...list]
      .filter(item => (item.rating - item.baseDifficulty) < -0.05)
      .sort((a, b) => (a.rating - a.baseDifficulty) - (b.rating - b.baseDifficulty) || (b.prompted || 0) - (a.prompted || 0))
      .slice(0, 15)
      .map(item => this.formatItemSummary(item));

    // Most played strings
    const mostPlayed = [...playedItems]
      .sort((a, b) => (b.prompted || 0) - (a.prompted || 0))
      .slice(0, 15)
      .map(item => this.formatItemSummary(item));

    return {
      lang,
      summary: {
        totalSyllables: list.length,
        playedCount,
        totalPrompted,
        totalPassed,
        totalFailed,
        overallFailRate: totalPrompted > 0 ? Math.round((totalFailed / totalPrompted) * 100) : 0,
        gainingCount,
        losingCount,
        stableCount: list.length - gainingCount - losingCount
      },
      topGaining,
      topLosing,
      mostPlayed,
      recentActivity: this.recentActivity.filter(a => a.lang === lang).slice(0, 50)
    };
  }

  getFilteredSyllables(lang = 'en', { q = '', filter = 'all', sort = 'delta_desc', len = null, page = 1, limit = 50 } = {}) {
    const list = this.syllables[lang] || this.syllables.en || [];
    let filtered = list;

    if (q) {
      const cleanQ = q.trim().toLowerCase();
      filtered = filtered.filter(item => item.text.includes(cleanQ));
    }

    if (len) {
      const l = parseInt(len, 10);
      if (l >= 2 && l <= 5) {
        filtered = filtered.filter(item => item.len === l);
      }
    }

    if (filter === 'played') {
      filtered = filtered.filter(item => (item.prompted || 0) > 0);
    } else if (filter === 'gaining') {
      filtered = filtered.filter(item => (item.rating - item.baseDifficulty) > 0.05);
    } else if (filter === 'losing') {
      filtered = filtered.filter(item => (item.rating - item.baseDifficulty) < -0.05);
    } else if (filter === 'changed') {
      filtered = filtered.filter(item => Math.abs(item.rating - item.baseDifficulty) > 0.05);
    }

    // Sort options
    filtered = [...filtered].sort((a, b) => {
      const deltaA = a.rating - a.baseDifficulty;
      const deltaB = b.rating - b.baseDifficulty;
      if (sort === 'delta_desc') return deltaB - deltaA || (b.prompted || 0) - (a.prompted || 0);
      if (sort === 'delta_asc') return deltaA - deltaB || (b.prompted || 0) - (a.prompted || 0);
      if (sort === 'played_desc') return (b.prompted || 0) - (a.prompted || 0) || deltaB - deltaA;
      if (sort === 'rating_desc') return b.rating - a.rating;
      if (sort === 'rating_asc') return a.rating - b.rating;
      if (sort === 'fail_desc') {
        const frA = (a.prompted || 0) > 0 ? (a.failed || 0) / a.prompted : 0;
        const frB = (b.prompted || 0) > 0 ? (b.failed || 0) / b.prompted : 0;
        return frB - frA;
      }
      return 0;
    });

    const total = filtered.length;
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const pageSize = Math.max(10, Math.min(100, parseInt(limit, 10) || 50));
    const start = (pageNum - 1) * pageSize;
    const items = filtered.slice(start, start + pageSize).map(item => this.formatItemSummary(item));

    return {
      total,
      page: pageNum,
      limit: pageSize,
      totalPages: Math.ceil(total / pageSize),
      items
    };
  }

  resetRating(lang = 'en', text) {
    if (!text) return false;
    const lookupMap = this.lookup[lang] || this.lookup.en;
    const item = lookupMap.get(text.toLowerCase());
    if (!item) return false;

    item.rating = item.baseDifficulty;
    item.prompted = 0;
    item.passed = 0;
    item.failed = 0;
    item.history = [];
    delete item.lastPromptedAt;
    this.dirty = true;
    return true;
  }
}

module.exports = new SyllableManager();
