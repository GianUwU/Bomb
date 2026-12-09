const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');

// 1. Fetch & parse baby names for English and German names
async function generateNamesAndPlaces() {
  console.log('Generating names and places lists...');
  const namesSet = new Set();
  const placesSet = new Set();

  // Try reading baby names if available or downloading
  try {
    const res = await fetch('https://raw.githubusercontent.com/hadley/data-baby-names/master/baby-names.csv');
    if (res.ok) {
      const csvText = await res.text();
      const lines = csvText.split('\n');
      for (let i = 1; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;
        const match = line.match(/^"[^"]*","([^"]+)"/);
        if (match && match[1]) {
          namesSet.add(match[1].toLowerCase());
        }
      }
    }
  } catch (err) {
    console.warn('Could not fetch baby names csv:', err.message);
  }

  // Curated German and international first names
  const extraNames = [
    'hans', 'peter', 'klaus', 'wolfgang', 'dieter', 'uwe', 'jörg', 'frank', 'jürgen', 'bernd',
    'werner', 'heinrich', 'friedrich', 'otto', 'wilhelm', 'karl', 'franz', 'ludwig', 'walter',
    'kurt', 'erich', 'herbert', 'ernst', 'rudolf', 'helmut', 'heinz', 'gerhard', 'horst',
    'günter', 'manfred', 'siegfried', 'gerd', 'rolf', 'stefan', 'thomas', 'andreas', 'markus',
    'martin', 'michael', 'alexander', 'christian', 'matthias', 'oliver', 'tobias', 'florian',
    'sebastian', 'johannes', 'fabian', 'simon', 'moritz', 'lukas', 'maximilian', 'elias', 'felix',
    'jonas', 'paul', 'noah', 'leon', 'ben', 'finn', 'david', 'julian', 'emil', 'anton', 'niklas',
    'tim', 'jan', 'philipp', 'lennard', 'liam', 'robin', 'jonathan', 'daniel', 'erik', 'nils',
    'mats', 'hannah', 'mia', 'emma', 'sophia', 'emilia', 'lina', 'marie', 'mila', 'lea', 'ella',
    'clara', 'mathilda', 'ida', 'frieda', 'charlotte', 'anna', 'luisa', 'laura', 'nele', 'maja',
    'johanna', 'romy', 'leni', 'greta', 'lara', 'lia', 'sarah', 'lotta', 'amelie', 'emily',
    'melina', 'julia', 'leonie', 'zoe', 'elena', 'pia', 'victoria', 'lisa', 'franziska',
    'katharina', 'sandra', 'nicole', 'stefanie', 'melanie', 'andrea', 'claudia', 'susanne',
    'sabine', 'petra', 'birgit', 'monika', 'karin', 'renate', 'helga', 'ursula', 'gisela',
    'ingrid', 'erika', 'christa', 'ilse', 'hildegard', 'gertrud', 'elisabeth', 'maria', 'gian',
    'alessandro', 'luca', 'marco', 'matteo', 'giulia', 'chiara', 'sofia', 'valentin', 'leopold'
  ];
  for (const n of extraNames) namesSet.add(n.toLowerCase());

  // Places: Countries, Capitals, World Cities, German/Swiss/Austrian places
  const places = [
    // Countries (English & German & Native)
    'afghanistan', 'albania', 'albanien', 'algeria', 'algerien', 'andorra', 'angola', 'argentina', 'argentinien',
    'armenia', 'armenien', 'australia', 'australien', 'austria', 'österreich', 'azerbaijan', 'aserbaidschan',
    'bahamas', 'bahrain', 'bangladesh', 'barbados', 'belarus', 'weissrussland', 'weißrussland', 'belgium', 'belgien',
    'belize', 'benin', 'bhutan', 'bolivia', 'bolivien', 'bosnia', 'bosnien', 'botswana', 'brazil', 'brasilien',
    'bulgaria', 'bulgarien', 'cambodia', 'kambodscha', 'cameroon', 'kamerun', 'canada', 'kanada', 'chile', 'china',
    'colombia', 'kolumbien', 'croatia', 'kroatien', 'cuba', 'kuba', 'cyprus', 'zypern', 'czechia', 'tschechien',
    'denmark', 'dänemark', 'dominica', 'ecuador', 'egypt', 'ägypten', 'estonia', 'estland', 'ethiopia', 'äthiopien',
    'finland', 'finnland', 'france', 'frankreich', 'georgia', 'georgien', 'germany', 'deutschland', 'ghana',
    'greece', 'griechenland', 'greenland', 'grönland', 'guatemala', 'haiti', 'honduras', 'hungary', 'ungarn',
    'iceland', 'island', 'india', 'indien', 'indonesia', 'indonesien', 'iran', 'iraq', 'irak', 'ireland', 'irland',
    'israel', 'italy', 'italien', 'jamaica', 'jamaika', 'japan', 'jordan', 'jordanien', 'kazakhstan', 'kasachstan',
    'kenya', 'kenia', 'kosovo', 'kuwait', 'latvia', 'lettland', 'lebanon', 'libanon', 'libya', 'libyen',
    'liechtenstein', 'lithuania', 'litauen', 'luxembourg', 'luxemburg', 'madagascar', 'madagaskar', 'malaysia',
    'maldives', 'malediven', 'mali', 'malta', 'mexico', 'mexiko', 'moldova', 'moldawien', 'monaco', 'mongolia',
    'mongolei', 'montenegro', 'morocco', 'marokko', 'mozambique', 'namibia', 'nepal', 'netherlands', 'niederlande',
    'new zealand', 'neuseeland', 'nicaragua', 'nigeria', 'north macedonia', 'nordmazedonien', 'norway', 'norwegen',
    'oman', 'pakistan', 'palestine', 'palästina', 'panama', 'paraguay', 'peru', 'philippines', 'philippinen',
    'poland', 'polen', 'portugal', 'qatar', 'romania', 'rumänien', 'russia', 'russland', 'rwanda', 'san marino',
    'saudi arabia', 'saudi-arabien', 'scotland', 'schottland', 'senegal', 'serbia', 'serbien', 'singapore', 'singapur',
    'slovakia', 'slowakei', 'slovenia', 'slowenien', 'somalia', 'south africa', 'südafrika', 'south korea', 'südkorea',
    'spain', 'spanien', 'sri lanka', 'sudan', 'sweden', 'schweden', 'switzerland', 'schweiz', 'syria', 'syrien',
    'taiwan', 'tanzania', 'thailand', 'tunisia', 'tunesien', 'turkey', 'türkei', 'uganda', 'ukraine',
    'united arab emirates', 'united kingdom', 'united states', 'uruguay', 'uzbekistan', 'usbekistan',
    'vatican', 'vatikan', 'venezuela', 'vietnam', 'wales', 'yemen', 'zambia', 'zimbabwe',
    // Major World & European Cities
    'amsterdam', 'athens', 'athen', 'bangkok', 'barcelona', 'basel', 'beijing', 'peking', 'belgrade', 'belgrad',
    'bergen', 'berlin', 'bern', 'birmingham', 'bogota', 'bologna', 'bonn', 'boston', 'bratislava', 'bremen',
    'bristol', 'brussels', 'brüssel', 'bucharest', 'bukarest', 'budapest', 'buenos aires', 'cairo', 'kairo',
    'calgary', 'cape town', 'kapstadt', 'chicago', 'cologne', 'köln', 'copenhagen', 'kopenhagen', 'dallas',
    'delhi', 'dortmund', 'dresden', 'dubai', 'dublin', 'düsseldorf', 'edinburgh', 'florence', 'florenz',
    'frankfurt', 'geneva', 'genf', 'genoa', 'genua', 'glasgow', 'gothenburg', 'göteborg', 'graz', 'hague', 'den haag',
    'hamburg', 'hannover', 'helsinki', 'hong kong', 'houston', 'innsbruck', 'istanbul', 'jakarta', 'jerusalem',
    'johannesburg', 'kiev', 'kiew', 'krakow', 'krakau', 'kyoto', 'lausanne', 'leipzig', 'lima', 'lisbon', 'lissabon',
    'liverpool', 'london', 'los angeles', 'lucerne', 'luzern', 'lyon', 'madrid', 'manchester', 'manila', 'marseille',
    'melbourne', 'milan', 'mailand', 'montreal', 'moscow', 'moskau', 'mumbai', 'munich', 'münchen', 'nairobi',
    'naples', 'neapel', 'new york', 'nice', 'nizza', 'nuremberg', 'nürnberg', 'osaka', 'oslo', 'ottawa', 'oxford',
    'palermo', 'paris', 'philadelphia', 'phoenix', 'prague', 'prag', 'reykjavik', 'rio de janeiro', 'rome', 'rom',
    'rotterdam', 'salzburg', 'san francisco', 'santiago', 'seattle', 'seoul', 'seville', 'sevilla', 'shanghai',
    'singapore', 'sofia', 'stockholm', 'strasbourg', 'strassburg', 'stuttgart', 'sydney', 'taipei', 'tallinn',
    'tel aviv', 'tokyo', 'toronto', 'turin', 'valencia', 'vancouver', 'venice', 'venedig', 'vienna', 'wien',
    'vilnius', 'warsaw', 'warschau', 'washington', 'zurich', 'zürich',
    // Swiss Cantons & German States
    'aargau', 'appenzell', 'basel-stadt', 'basel-landschaft', 'glarus', 'graubünden', 'jura', 'luzern',
    'neuchatel', 'nidwalden', 'obwalden', 'schaffhausen', 'schwyz', 'solothurn', 'st. gallen', 'tessin', 'ticino',
    'thurgau', 'uri', 'waadt', 'valais', 'wallis', 'zug', 'zürich',
    'baden-württemberg', 'bayern', 'brandenburg', 'hessen', 'mecklenburg-vorpommern', 'niedersachsen',
    'nordrhein-westfalen', 'rheinland-pfalz', 'saarland', 'sachsen', 'sachsen-anhalt', 'schleswig-holstein', 'thüringen'
  ];
  for (const p of places) placesSet.add(p.toLowerCase());

  fs.writeFileSync(path.join(DATA_DIR, 'names.txt'), Array.from(namesSet).sort().join('\n'), 'utf-8');
  fs.writeFileSync(path.join(DATA_DIR, 'places.txt'), Array.from(placesSet).sort().join('\n'), 'utf-8');
  console.log(`Saved ${namesSet.size} names and ${placesSet.size} places.`);
}

// 2. Generate syllable ratings for a dictionary
function generateSyllablesForLang(lang, wordFile, outFile) {
  console.log(`Computing syllable ratings for ${lang}...`);
  const rawWords = fs.readFileSync(wordFile, 'utf-8')
    .split(/\r?\n/)
    .map(w => w.trim().toLowerCase())
    .filter(w => w.length >= 2 && !/[^a-zäöüß]/i.test(w));

  const uniqueWords = Array.from(new Set(rawWords));
  console.log(`Loaded ${uniqueWords.length} valid words for ${lang}`);

  // Count occurrences of n-grams (lengths 2 to 3)
  // An n-gram is counted once per word
  const ngramCounts = new Map();

  for (const word of uniqueWords) {
    const wordLen = word.length;
    const seenInThisWord = new Set();
    for (let len = 2; len <= Math.min(3, wordLen); len++) {
      for (let i = 0; i <= wordLen - len; i++) {
        const sub = word.substring(i, i + len);
        if (!seenInThisWord.has(sub)) {
          seenInThisWord.add(sub);
          ngramCounts.set(sub, (ngramCounts.get(sub) || 0) + 1);
        }
      }
    }
  }

  // Minimum occurrences per length to guarantee viable words exist
  const minWordsByLen = {
    2: 25,
    3: 10
  };

  const ngramsByLen = { 2: [], 3: [] };
  const maxCounts = { 2: 0, 3: 0 };

  for (const [sub, count] of ngramCounts.entries()) {
    const len = sub.length;
    const minNeeded = minWordsByLen[len] || 10;
    if (count >= minNeeded) {
      if (count > maxCounts[len]) maxCounts[len] = count;
      ngramsByLen[len].push({ sub, count, len });
    }
  }

  console.log(`Viable syllables by length (max 3): len2=${ngramsByLen[2].length}, len3=${ngramsByLen[3].length}`);

  // Base difficulty ranges per length (lengths capped at 3):
  // len 2: 1.0 to 4.5
  // len 3: 4.0 to 10.0
  const rangeByLen = {
    2: { minDiff: 1.0, maxDiff: 4.5 },
    3: { minDiff: 4.0, maxDiff: 10.0 }
  };

  const results = [];

  for (let len = 2; len <= 3; len++) {
    const list = ngramsByLen[len];
    const minCount = minWordsByLen[len];
    const maxCount = maxCounts[len] || minCount + 1;
    const lnMin = Math.log(minCount);
    const lnMax = Math.log(maxCount > minCount ? maxCount : minCount + 1);
    const { minDiff, maxDiff } = rangeByLen[len];

    for (const { sub, count } of list) {
      const ratio = (Math.log(count) - lnMin) / (lnMax - lnMin);
      const clampedRatio = Math.max(0, Math.min(1, ratio));
      // Highest frequency -> minDiff, lowest frequency -> maxDiff
      let diff = minDiff + (1.0 - clampedRatio) * (maxDiff - minDiff);
      diff = Math.round(diff * 10) / 10;
      if (diff < 1.0) diff = 1.0;
      if (diff > 10.0) diff = 10.0;

      results.push({
        text: sub,
        len,
        words: count,
        baseDifficulty: diff,
        rating: diff,
        prompted: 0,
        passed: 0,
        failed: 0
      });
    }
  }

  // Sort by rating ascending, then count descending
  results.sort((a, b) => a.rating - b.rating || b.words - a.words);

  // Write JSON
  fs.writeFileSync(outFile, JSON.stringify(results, null, 2), 'utf-8');
  console.log(`Saved ${results.length} syllables to ${outFile}`);
}

async function main() {
  await generateNamesAndPlaces();
  generateSyllablesForLang('en', path.join(DATA_DIR, 'words_en.txt'), path.join(DATA_DIR, 'syllables_en.json'));
  generateSyllablesForLang('de', path.join(DATA_DIR, 'words_de.txt'), path.join(DATA_DIR, 'syllables_de.json'));
  console.log('Data generation complete!');
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
