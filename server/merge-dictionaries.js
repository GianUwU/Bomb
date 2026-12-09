const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');
const TEMP_DIR = path.join(__dirname, '..', 'temp_dict');

// Helper to remove diacritics for English
function stripDiacritics(str) {
  return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

// Curated extra English words (slang, colloquial, verb inflections, abbreviations requested by user)
const EXTRA_EN = [
  'ran', 'run', 'running', 'runing', 'overran', 'overrunning', 'bj', 'bjs', 'sexily',
  'idk', 'irl', 'tbh', 'btw', 'cringe', 'cringy', 'cringing', 'simp', 'simping', 'simped', 'simps',
  'rizz', 'rizzer', 'rizzing', 'rizzler', 'yeet', 'yeeted', 'yeeting', 'yeets',
  'chad', 'chads', 'giga', 'gigachad', 'gigachads', 'cum', 'cums', 'cumming', 'cummed',
  'dick', 'dicks', 'cock', 'cocks', 'pussy', 'pussies', 'blowjob', 'blowjobs', 'handjob', 'handjobs',
  'nsfw', 'fubar', 'lmao', 'omg', 'noob', 'noobs', 'nerf', 'nerfed', 'nerfing', 'nerfs',
  'buff', 'buffed', 'buffing', 'buffs', 'sus', 'bussin', 'cap', 'nocap', 'vibe', 'vibing', 'vibes', 'vibed',
  'thicc', 'uwu', 'owo', 'kek', 'pog', 'poggers', 'based', 'boomer', 'boomers', 'zoomer', 'zoomers',
  'dox', 'doxxed', 'doxxing', 'ghosting', 'ghosted', 'glazing', 'glazed', 'npc', 'npcs',
  'ratio', 'ratiod', 'ratioed', 'clout', 'clouty', 'drip', 'drippy', 'fam', 'fleek', 'flex', 'flexing', 'flexed',
  'goat', 'goats', 'gucci', 'hundo', 'hype', 'hyped', 'karen', 'karens', 'lit', 'lowkey', 'highkey',
  'mid', 'mood', 'salty', 'savage', 'shook', 'slay', 'slayed', 'slaying', 'slays', 'snack', 'snacks',
  'squad', 'stan', 'stanned', 'stanning', 'stans', 'swag', 'tea', 'thirsty', 'toxic', 'turnt', 'woke', 'yolo',
  'afaik', 'omw', 'brb', 'gtg', 'thx', 'pls', 'plz', 'ty', 'gg', 'wp', 'glhf', 'rofl', 'smh', 'tldr', 'fwiw',
  'imo', 'imho', 'afk', 'wtf', 'wth', 'stfu', 'milf', 'milfs', 'dilf', 'dilfs', 'gilf', 'gilfs',
  'bdsm', 'kink', 'kinks', 'kinky', 'horny', 'boob', 'boobs', 'boobie', 'boobies', 'tits', 'titties',
  'ass', 'asses', 'badass', 'jackass', 'smartass', 'badassery', 'asshole', 'assholes', 'bitch', 'bitches',
  'bitching', 'bitched', 'bastard', 'bastards', 'crap', 'crappy', 'damn', 'damned', 'dammit',
  'douche', 'douchebag', 'douchebags', 'fag', 'fags', 'faggot', 'faggots', 'fart', 'farts', 'farting',
  'motherfucker', 'motherfuckers', 'motherfucking', 'slut', 'sluts', 'slutty', 'twat', 'twats',
  'whore', 'whores', 'wank', 'wanks', 'wanker', 'wankers', 'wanking', 'piss', 'pissed', 'pissing',
  'shat', 'shite', 'bullshit', 'horseshit', 'dipshit', 'shitload', 'batshit',
  'fuck', 'fucks', 'fucking', 'fucked', 'fucker', 'fuckers', 'fuckup', 'fuckups', 'unfuck',
  'brainrot', 'skibidi', 'fanum', 'tax', 'gyatt', 'mewing', 'looksmaxxing', 'edging'
];

// Curated extra German words (slang, colloquial, youth words, inflected verbs)
const EXTRA_DE = [
  'bj', 'bjs', 'geil', 'geiles', 'geiler', 'geilste', 'geilsten', 'geilem', 'geilheit',
  'chillen', 'chillt', 'chillte', 'gechillt', 'chille', 'chillst',
  'ficken', 'gefickt', 'fick', 'fickt', 'fickte', 'ficker',
  'arsch', 'ärsche', 'arschloch', 'arschlöcher', 'arschkriecher',
  'scheisse', 'scheiße', 'scheiss', 'scheiß', 'scheissdreck', 'scheißdreck',
  'digger', 'digga', 'diggi', 'bro', 'bros',
  'krass', 'krasse', 'krasser', 'krasses', 'krassem', 'krassen',
  'lost', 'safe', 'cringe', 'random',
  'gönnen', 'gönn', 'gegönnt', 'gönnst', 'gönnt', 'gönnung',
  'ehrenmann', 'ehrenfrau', 'alman', 'almans',
  'wallah', 'mashallah', 'habibi', 'shisha', 'yolo', 'swag', 'basiert',
  'saugen', 'gesaugt', 'saugt', 'blasen', 'bläst', 'geblasen',
  'wichsen', 'gewichst', 'wichser', 'wichst', 'wichste',
  'nutte', 'nutten', 'hure', 'huren', 'hurensohn', 'schlampe', 'schlampen',
  'penis', 'penisse', 'vagina', 'vaginen', 'muschi', 'muschis',
  'titten', 'schwanz', 'schwänze', 'sau', 'säue', 'sauerei',
  'verpiss', 'verpissen', 'verpisst', 'abfuck', 'abfucken', 'abgefuckt',
  'kotzen', 'gekotzt', 'kotzt', 'assi', 'assis', 'asozial', 'asoziale', 'asozialer', 'asozialen',
  'vollidiot', 'vollidioten', 'spasti', 'spastis', 'mongo', 'mongos',
  'opfer', 'lauch', 'lauchs', 'penner', 'depp', 'deppen', 'trottel', 'dummkopf', 'dummköpfe',
  'mist', 'kacke', 'kacken', 'gekackt', 'pipi', 'kaka', 'po', 'popo',
  'bumsen', 'gebumst', 'bumst', 'vögeln', 'gevögelt', 'vögelt', 'voegeln', 'gevoegelt',
  'poppen', 'gepoppt', 'knattern', 'geknattert', 'nageln', 'genagelt',
  'petzen', 'gepetzt', 'zocken', 'gezockt', 'zocker', 'zockt', 'suchti', 'suchtis',
  'nerd', 'nerds', 'noob', 'noobs', 'boomer', 'zoomer', 'rizz', 'skibidi', 'gyatt', 'mewing',
  'babo', 'babos', 'chabo', 'chabos', 'sheesh', 'slay', 'sus', 'wyld', 'wild',
  'akkurat', 'auflockern', 'durchdrehen', 'ausrasten', 'ausgerastet',
  'feier', 'feiern', 'gefeiert', 'feiert', 'labern', 'gelabert', 'laberst', 'labert', 'laberei',
  'mucken', 'aufmucken', 'rumhängen', 'abhangen', 'abhängen', 'abgehangen', 'abhaengen'
];

function processEnglish() {
  console.log('Processing English dictionaries...');
  const enSources = [
    path.join(DATA_DIR, 'words_en.txt'),
    path.join(TEMP_DIR, 'jklm_en.txt'),
    path.join(TEMP_DIR, 'buddy_en.txt'),
    path.join(TEMP_DIR, 'dwyl_en.txt')
  ];

  const words = new Set();

  for (const src of enSources) {
    if (!fs.existsSync(src)) {
      console.warn('Source file missing:', src);
      continue;
    }
    const content = fs.readFileSync(src, 'utf-8');
    const lines = content.split(/\r?\n/);
    for (const line of lines) {
      let w = line.trim().toLowerCase();
      if (!w || w.length < 2) continue;

      // Add direct
      if (/^[a-z]+$/.test(w)) {
        words.add(w);
      } else {
        // Strip hyphens, spaces, apostrophes
        const cleanAlpha = w.replace(/[-'’\s]/g, '');
        if (cleanAlpha.length >= 2 && /^[a-z]+$/.test(cleanAlpha)) {
          words.add(cleanAlpha);
        }
        // Normalize accents (e.g. café -> cafe)
        const noDiacritics = stripDiacritics(w).replace(/[-'’\s]/g, '');
        if (noDiacritics.length >= 2 && /^[a-z]+$/.test(noDiacritics)) {
          words.add(noDiacritics);
        }
      }
    }
  }

  for (const w of EXTRA_EN) {
    words.add(w.toLowerCase().trim());
  }

  const sortedList = Array.from(words).sort();
  fs.writeFileSync(path.join(DATA_DIR, 'words_en.txt'), sortedList.join('\n'), 'utf-8');
  console.log(`Saved ${sortedList.length} unique English words to words_en.txt`);
}

function processGerman() {
  console.log('Processing German dictionaries...');
  const deSources = [
    path.join(DATA_DIR, 'words_de.txt'),
    path.join(TEMP_DIR, 'buddy_de.txt')
  ];

  const words = new Set();

  for (const src of deSources) {
    if (!fs.existsSync(src)) {
      console.warn('Source file missing:', src);
      continue;
    }
    const content = fs.readFileSync(src, 'utf-8');
    const lines = content.split(/\r?\n/);
    for (const line of lines) {
      let w = line.trim().toLowerCase();
      if (!w || w.length < 2) continue;

      if (/^[a-zäöüß]+$/i.test(w)) {
        words.add(w);
      } else {
        const clean = w.replace(/[-'’\s]/g, '');
        if (clean.length >= 2 && /^[a-zäöüß]+$/i.test(clean)) {
          words.add(clean);
        }
      }

      // Also add transliterated version if umlaut present (ä -> ae, ö -> oe, ü -> ue, ß -> ss)
      if (/[äöüß]/.test(w)) {
        const translit = w
          .replace(/ä/g, 'ae')
          .replace(/ö/g, 'oe')
          .replace(/ü/g, 'ue')
          .replace(/ß/g, 'ss')
          .replace(/[-'’\s]/g, '');
        if (translit.length >= 2 && /^[a-z]+$/.test(translit)) {
          words.add(translit);
        }
      }
    }
  }

  for (const w of EXTRA_DE) {
    const clean = w.toLowerCase().trim();
    words.add(clean);
    if (/[äöüß]/.test(clean)) {
      const translit = clean
        .replace(/ä/g, 'ae')
        .replace(/ö/g, 'oe')
        .replace(/ü/g, 'ue')
        .replace(/ß/g, 'ss');
      words.add(translit);
    }
  }

  const sortedList = Array.from(words).sort();
  fs.writeFileSync(path.join(DATA_DIR, 'words_de.txt'), sortedList.join('\n'), 'utf-8');
  console.log(`Saved ${sortedList.length} unique German words to words_de.txt`);
}

processEnglish();
processGerman();
