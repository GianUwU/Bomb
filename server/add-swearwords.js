const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');

const englishSwearWords = [
  'fuck', 'fucks', 'fucker', 'fuckers', 'fucking', 'fucked', 'fuckhead', 'fuckface', 'fuckwit', 'fuckup', 'motherfucker', 'motherfuckers',
  'shit', 'shits', 'shitter', 'shitters', 'shitting', 'shitted', 'shat', 'shithead', 'shitface', 'bullshit', 'horseshit', 'dipshit',
  'bitch', 'bitches', 'bitching', 'bitched', 'bitchy', 'sonofabitch',
  'cunt', 'cunts', 'cunting',
  'ass', 'asses', 'asshole', 'assholes', 'dumbass', 'badass', 'jackass', 'smartass', 'fatass', 'kissass',
  'hoe', 'hoes', 'whore', 'whores', 'whoring', 'whored',
  'slut', 'sluts', 'slutty',
  'dick', 'dicks', 'dickhead', 'dickheads',
  'cock', 'cocks', 'cocksucker', 'cocksuckers',
  'pussy', 'pussies',
  'bastard', 'bastards',
  'damn', 'damns', 'damned', 'damning', 'goddamn', 'goddamned',
  'wank', 'wanks', 'wanker', 'wankers', 'wanking', 'wanked',
  'piss', 'pisses', 'pissed', 'pissing', 'pisshead',
  'twat', 'twats',
  'prick', 'pricks',
  'crap', 'craps', 'crappy', 'crapped', 'crapping',
  'arse', 'arses', 'arsehole', 'arseholes',
  'bugger', 'buggers', 'buggered', 'buggering',
  'bollocks', 'tits', 'boobs', 'dildo', 'dildos'
];

const germanSwearWords = [
  'arsch', 'ärsche', 'arschloch', 'arschlöcher', 'arschgeige', 'arschgesicht', 'arschkarte',
  'fick', 'ficke', 'ficken', 'fickend', 'gefickt', 'ficker', 'fickfehler',
  'scheiße', 'scheisse', 'scheiss', 'scheiß', 'scheißdreck', 'scheissdreck', 'scheißen', 'scheissen', 'bescheißen', 'bescheissen',
  'hure', 'huren', 'hurensohn', 'hurensöhne', 'hurerei',
  'schlampe', 'schlampen', 'schlampig',
  'wichser', 'wichsen', 'gewichst', 'abwichsen',
  'nutte', 'nutten',
  'fotze', 'fotzen',
  'kacke', 'kacken', 'kackwurst', 'abkacken',
  'mistkerl', 'mistkerle', 'miststück', 'drecksau', 'drecksack', 'saukerl',
  'depp', 'deppen', 'deppert', 'trottel', 'vollidiot', 'vollidioten', 'schwachkopf', 'spasti', 'spast'
];

function updateWords() {
  const enPath = path.join(DATA_DIR, 'words_en.txt');
  const dePath = path.join(DATA_DIR, 'words_de.txt');

  const enSet = new Set(fs.readFileSync(enPath, 'utf-8').split(/\r?\n/).map(w => w.trim().toLowerCase()).filter(Boolean));
  for (const w of englishSwearWords) enSet.add(w.toLowerCase());
  fs.writeFileSync(enPath, Array.from(enSet).sort().join('\n'), 'utf-8');
  console.log(`Updated words_en.txt: ${enSet.size} words.`);

  const deSet = new Set(fs.readFileSync(dePath, 'utf-8').split(/\r?\n/).map(w => w.trim().toLowerCase()).filter(Boolean));
  for (const w of germanSwearWords) deSet.add(w.toLowerCase());
  fs.writeFileSync(dePath, Array.from(deSet).sort().join('\n'), 'utf-8');
  console.log(`Updated words_de.txt: ${deSet.size} words.`);
}

updateWords();
