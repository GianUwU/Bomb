const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');

// Normalize diacritics / accents for matching (e.g., café -> cafe, Über -> uber / ueber)
function normalizeText(text) {
  if (!text) return '';
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

// German-specific transliteration fallback (ä -> ae, ö -> oe, ü -> ue, ß -> ss)
function germanTransliterate(text) {
  if (!text) return '';
  return text
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss');
}

class WordValidator {
  constructor() {
    this.wordsEn = new Set();
    this.wordsDe = new Set();
    this.commonEn = [];
    this.commonDe = [];
    this.names = new Set();
    this.places = new Set();
    this.loaded = false;
  }

  load() {
    console.log('Loading word dictionaries into memory...');
    const start = Date.now();

    const enPath = path.join(DATA_DIR, 'words_en.txt');
    if (fs.existsSync(enPath)) {
      const lines = fs.readFileSync(enPath, 'utf-8').split(/\r?\n/);
      for (const w of lines) {
        const clean = w.trim().toLowerCase();
        if (clean) this.wordsEn.add(clean);
      }
    }

    const dePath = path.join(DATA_DIR, 'words_de.txt');
    if (fs.existsSync(dePath)) {
      const lines = fs.readFileSync(dePath, 'utf-8').split(/\r?\n/);
      for (const w of lines) {
        const clean = w.trim().toLowerCase();
        if (clean) this.wordsDe.add(clean);
      }
    }

    // Common/popular words for natural game suggestions
    const commonEnPath = path.join(DATA_DIR, 'common_en.txt');
    if (fs.existsSync(commonEnPath)) {
      const lines = fs.readFileSync(commonEnPath, 'utf-8').split(/\r?\n/);
      for (const w of lines) {
        const clean = w.trim().toLowerCase();
        if (clean && clean.length >= 2 && this.wordsEn.has(clean)) {
          this.commonEn.push(clean);
        }
      }
    }

    const commonDePath = path.join(DATA_DIR, 'common_de.txt');
    if (fs.existsSync(commonDePath)) {
      const lines = fs.readFileSync(commonDePath, 'utf-8').split(/\r?\n/);
      for (const w of lines) {
        const clean = w.trim().toLowerCase();
        if (clean && clean.length >= 2 && this.wordsDe.has(clean)) {
          this.commonDe.push(clean);
        }
      }
    }

    const namesPath = path.join(DATA_DIR, 'names.txt');
    if (fs.existsSync(namesPath)) {
      const lines = fs.readFileSync(namesPath, 'utf-8').split(/\r?\n/);
      for (const w of lines) {
        const clean = w.trim().toLowerCase();
        if (clean) this.names.add(clean);
      }
    }

    const placesPath = path.join(DATA_DIR, 'places.txt');
    if (fs.existsSync(placesPath)) {
      const lines = fs.readFileSync(placesPath, 'utf-8').split(/\r?\n/);
      for (const w of lines) {
        const clean = w.trim().toLowerCase();
        if (clean) this.places.add(clean);
      }
    }

    this.loaded = true;
    console.log(`Dictionaries loaded in ${Date.now() - start}ms:`, {
      english: this.wordsEn.size,
      german: this.wordsDe.size,
      names: this.names.size,
      places: this.places.size
    });
  }

  // Check if string contains prompt (supports exact, diacritic-neutral, and German transliteration)
  containsPrompt(word, prompt) {
    if (!word || !prompt) return false;
    const w = word.toLowerCase();
    const p = prompt.toLowerCase();

    // Direct substring check
    if (w.includes(p)) return true;

    // German umlaut transliteration check (e.g. über matches ueber, März matches maerz)
    const gerW = germanTransliterate(w);
    const gerP = germanTransliterate(p);
    if (gerW.includes(gerP)) return true;

    // Diacritic-stripped check only when prompt doesn't have German umlauts (e.g. café matches cafe, São matches sao)
    if (!/[äöüß]/.test(p)) {
      const normW = normalizeText(w);
      const normP = normalizeText(p);
      if (normW.includes(normP)) return true;
    }

    return false;
  }

  // Validate guessed word
  validate(word, prompt, settings, usedWords = new Set()) {
    if (!word || typeof word !== 'string') {
      return { valid: false, reason: 'Empty word' };
    }

    // Strip all spaces to prevent any whitespace issues
    const cleanWord = word.replace(/\s+/g, '').trim().toLowerCase();
    if (cleanWord.length < 2) {
      return { valid: false, reason: 'Word too short' };
    }

    // Check if word contains prompt
    if (!this.containsPrompt(cleanWord, prompt)) {
      return { valid: false, reason: 'Does not contain letters' };
    }

    // Check if word already used in this round
    if (!settings.allowRepeats && usedWords.has(cleanWord)) {
      return { valid: false, reason: 'Already used this game' };
    }

    // Check dictionary
    const lang = settings.language || 'en';
    const inDict = this.isInDictionary(cleanWord, lang, settings);

    if (!inDict) {
      return { valid: false, reason: 'Not in dictionary' };
    }

    return { valid: true };
  }

  // Dictionary lookup independent of prompt / repeat rules
  // (settings.allowPlaces / allowNames are optional; pass { allowPlaces: true, allowNames: true } for a lenient check)
  isInDictionary(word, lang = 'en', settings = {}) {
    if (!word) return false;
    const cleanWord = word.replace(/\s+/g, '').trim().toLowerCase();
    const dict = lang === 'de' ? this.wordsDe : this.wordsEn;

    if (dict.has(cleanWord)) return true;

    // If not in standard dictionary, check German transliteration/normalization
    if (lang === 'de' && this.wordsDe.has(germanTransliterate(cleanWord))) return true;

    // Check places if allowed
    if (settings.allowPlaces && this.places.has(cleanWord)) return true;

    // Check names if allowed
    if (settings.allowNames && this.names.has(cleanWord)) return true;

    return false;
  }

  // Add admin-approved custom words into the in-memory dictionary
  addWords(lang, words) {
    const dict = lang === 'de' ? this.wordsDe : this.wordsEn;
    let added = 0;
    for (const w of words) {
      const clean = (w || '').trim().toLowerCase();
      if (clean && !dict.has(clean)) {
        dict.add(clean);
        added++;
      }
    }
    return added;
  }

  // Find easy, popular, recognizable words containing the given prompt
  getSuggestedWords(prompt, lang = 'en', limit = 20) {
    if (!prompt) return [];
    const cleanPrompt = prompt.toLowerCase();
    const common = (lang === 'de') ? this.commonDe : this.commonEn;
    const results = [];
    const seen = new Set();

    // 1. Search top common/popular frequency words first (prefer natural length 3 to 10)
    for (const word of common) {
      if (word.length >= 3 && word.length <= 10 && this.containsPrompt(word, cleanPrompt)) {
        if (!seen.has(word)) {
          seen.add(word);
          results.push(word);
          if (results.length >= limit) return results;
        }
      }
    }

    // Common words of any length
    for (const word of common) {
      if (this.containsPrompt(word, cleanPrompt)) {
        if (!seen.has(word)) {
          seen.add(word);
          results.push(word);
          if (results.length >= limit) return results;
        }
      }
    }

    // 2. Fallback: Search full dictionary
    const fullDict = (lang === 'de') ? this.wordsDe : this.wordsEn;
    for (const word of fullDict) {
      if (word.length >= 3 && word.length <= 12 && this.containsPrompt(word, cleanPrompt)) {
        if (!seen.has(word)) {
          seen.add(word);
          results.push(word);
          if (results.length >= limit) return results;
        }
      }
    }

    return results;
  }

  getSuggestedWord(prompt, lang = 'en') {
    const list = this.getSuggestedWords(prompt, lang, 1);
    return list[0] || null;
  }

  getSampleWords(lang = 'en', prompt, limit = 15) {
    if (!prompt) return [];
    const set = (lang === 'de') ? this.wordsDe : this.wordsEn;
    const cleanPrompt = prompt.toLowerCase();
    const matches = [];
    for (const w of set) {
      if (w.includes(cleanPrompt)) {
        matches.push(w);
        if (matches.length >= limit) break;
      }
    }
    return matches;
  }

  // Natural everyday words for bot players, strongly prioritizing short common words (3-6 chars)
  getBotCandidateWords(prompt, lang = 'en', usedWords = new Set(), settings = {}, limit = 50) {
    if (!prompt) return { shortCommon: [], medCommon: [], longCommon: [], rare: [] };
    const cleanPrompt = prompt.toLowerCase();
    const allowRepeats = Boolean(settings.allowRepeats);
    const commonList = lang === 'de' ? this.commonDe : this.commonEn;
    const shortCommon = []; // 3-6 chars (what humans usually type first!)
    const medCommon = [];   // 7-8 chars
    const longCommon = [];  // 9+ chars
    const seen = new Set();

    const matches = (w) => {
      if (seen.has(w)) return false;
      if (!allowRepeats && usedWords.has(w)) return false;
      return this.containsPrompt(w, cleanPrompt);
    };

    const addBucket = (w) => {
      seen.add(w);
      if (w.length <= 6) {
        if (shortCommon.length < limit) shortCommon.push(w);
      } else if (w.length <= 8) {
        if (medCommon.length < limit) medCommon.push(w);
      } else if (w.length <= 12) {
        if (longCommon.length < Math.min(20, limit)) longCommon.push(w);
      }
    };

    // 1. Scan everyday common words in frequency order into length tiers
    for (const w of commonList) {
      if (w.length < 3) continue;
      if (matches(w)) {
        addBucket(w);
        if (shortCommon.length >= limit && medCommon.length >= 20) break;
      }
    }

    // 2. Include allowed short place/people names as natural human words when short pool is small
    if (shortCommon.length < 10) {
      if (settings.allowPlaces !== false) {
        for (const w of this.places) {
          if (w.length >= 3 && w.length <= 8 && matches(w)) addBucket(w);
        }
      }
      if (settings.allowNames !== false) {
        for (const w of this.names) {
          if (w.length >= 3 && w.length <= 8 && matches(w)) addBucket(w);
        }
      }
    }

    // 3. Only touch full dictionary if everyday vocabulary is very sparse
    const rare = [];
    const totalCommon = shortCommon.length + medCommon.length + longCommon.length;
    if (totalCommon < 5) {
      const fullDict = lang === 'de' ? this.wordsDe : this.wordsEn;
      // Reservoir-sample short-to-medium words (3-7 chars first, then 8-9 chars)
      const rareLimit = 25;
      let seenRare = 0;
      for (const w of fullDict) {
        if (w.length < 3 || w.length > 7) continue;
        if (!matches(w)) continue;
        seenRare++;
        if (rare.length < rareLimit) {
          rare.push(w);
        } else {
          const j = Math.floor(Math.random() * seenRare);
          if (j < rareLimit) rare[j] = w;
        }
      }
      if (rare.length < 8) {
        for (const w of fullDict) {
          if (w.length < 8 || w.length > 10) continue;
          if (!matches(w)) continue;
          seenRare++;
          if (rare.length < rareLimit) {
            rare.push(w);
          } else {
            const j = Math.floor(Math.random() * seenRare);
            if (j < rareLimit) rare[j] = w;
          }
        }
      }
      // Last-resort any length if still completely empty
      if (totalCommon === 0 && rare.length === 0) {
        for (const w of fullDict) {
          if (!matches(w)) continue;
          rare.push(w);
          if (rare.length >= 15) break;
        }
      }
    }

    return { shortCommon, medCommon, longCommon, rare };
  }
}

module.exports = new WordValidator();
