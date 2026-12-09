// Illustrated layered SVG avatar system
const AVATAR_SHAPES = ['blob', 'cat', 'bear', 'bunny', 'devil', 'alien', 'robot', 'ghost', 'dino', 'star'];
const AVATAR_COLORS = [
  '#FF4757', // Coral Red
  '#FFA502', // Orange Sun
  '#2ED573', // Emerald Mint
  '#1E90FF', // Electric Blue
  '#9B59B6', // Royal Amethyst
  '#FF6B81', // Bubblegum Pink
  '#00D2D3', // Bright Cyan
  '#576574'  // Sleek Slate
];
const AVATAR_FACES = ['happy', 'cool', 'wink', 'excited', 'derp', 'fire', 'serious', 'shocked', 'sleepy', 'evil'];

let _avatarUid = 0;

function getRandomItem(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function generateRandomAvatar() {
  return {
    shape: getRandomItem(AVATAR_SHAPES),
    color: getRandomItem(AVATAR_COLORS),
    face: getRandomItem(AVATAR_FACES),
    hat: 'none'
  };
}

// Color mixing helpers for soft 3D lighting, gloss highlights & inner shading
function hexToRgb(hex) {
  const clean = String(hex || '#FF4757').replace('#', '').trim();
  const full = clean.length === 3
    ? clean.split('').map(c => c + c).join('')
    : clean.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return { r: 255, g: 71, b: 87 };
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function mixHex(hexA, hexB, ratio) {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const r = Math.round(a.r + (b.r - a.r) * ratio);
  const g = Math.round(a.g + (b.g - a.g) * ratio);
  const bl = Math.round(a.b + (b.b - a.b) * ratio);
  return `#${((1 << 24) + (r << 16) + (g << 8) + bl).toString(16).slice(1)}`;
}

function renderAvatarSvg(avatar, size = 64, showCrown = false) {
  const shape = avatar?.shape || 'blob';
  const color = avatar?.color || '#FF4757';
  const face = avatar?.face || 'happy';
  const hat = showCrown ? 'crown' : 'none';

  const uid = `av${++_avatarUid}`;
  const stroke = '#181a24';
  const lightColor = mixHex(color, '#ffffff', 0.28);
  const softLight = mixHex(color, '#ffffff', 0.44);
  const darkColor = mixHex(color, '#10121c', 0.26);
  const deepDark = mixHex(color, '#0c0e16', 0.42);
  const innerEar = mixHex(color, '#ffd6de', 0.62);

  // Soft cheek color that reads well on warm reds/pinks as well as cool blues/greens
  const rgb = hexToRgb(color);
  const isWarmRed = rgb.r > 200 && rgb.g < 140;
  const cheekFill = isWarmRed ? 'rgba(255, 224, 230, 0.34)' : 'rgba(255, 118, 146, 0.40)';

  const defs = `
    <defs>
      <linearGradient id="${uid}_bg" x1="25%" y1="10%" x2="75%" y2="95%">
        <stop offset="0%" stop-color="${lightColor}" />
        <stop offset="48%" stop-color="${color}" />
        <stop offset="100%" stop-color="${darkColor}" />
      </linearGradient>
      <linearGradient id="${uid}_visor" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="${softLight}" stop-opacity="0.92" />
        <stop offset="100%" stop-color="${lightColor}" stop-opacity="0.78" />
      </linearGradient>
      <linearGradient id="${uid}_crown" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#fff07c" />
        <stop offset="55%" stop-color="#ffc312" />
        <stop offset="100%" stop-color="#e58e26" />
      </linearGradient>
    </defs>
  `;

  let bodySvg = '';
  let faceY = 4;
  let faceScale = 1.0;

  switch (shape) {
    case 'cat': {
      const headPath = 'M50,24 C74,24 88,37 88,58 C88,77 74,88 50,88 C26,88 12,77 12,58 C12,37 26,24 50,24 Z';
      bodySvg = `
        <clipPath id="${uid}_clip"><path d="${headPath}" /></clipPath>
        <!-- Rounded cat ears -->
        <path d="M21,44 Q14,15 24,13 Q35,14 44,30 Z" fill="url(#${uid}_bg)" stroke="${stroke}" stroke-width="3.2" stroke-linejoin="round" />
        <path d="M23,36 Q20,21 25,19 Q32,20 38,30 Z" fill="${innerEar}" />
        <path d="M79,44 Q86,15 76,13 Q65,14 56,30 Z" fill="url(#${uid}_bg)" stroke="${stroke}" stroke-width="3.2" stroke-linejoin="round" />
        <path d="M77,36 Q80,21 75,19 Q68,20 62,30 Z" fill="${innerEar}" />
        <!-- Plump chibi cat head -->
        <path d="${headPath}" fill="url(#${uid}_bg)" />
        <g clip-path="url(#${uid}_clip)">
          <ellipse cx="42" cy="31" rx="22" ry="9" fill="#ffffff" opacity="0.22" transform="rotate(-8 42 31)" />
          <path d="M10,72 Q50,94 90,72 L90,94 L10,94 Z" fill="${deepDark}" opacity="0.24" />
        </g>
        <path d="${headPath}" fill="none" stroke="${stroke}" stroke-width="3.2" stroke-linejoin="round" />
        <!-- Cute whiskers -->
        <g stroke="${stroke}" stroke-width="2.2" stroke-linecap="round" opacity="0.85">
          <line x1="9" y1="56" x2="21" y2="58" />
          <line x1="10" y1="64" x2="21" y2="63" />
          <line x1="91" y1="56" x2="79" y2="58" />
          <line x1="90" y1="64" x2="79" y2="63" />
        </g>
      `;
      faceY = 6;
      faceScale = 0.96;
      break;
    }

    case 'bear': {
      const headPath = 'M50,21 C73,21 86,35 86,57 C86,78 73,88 50,88 C27,88 14,78 14,57 C14,35 27,21 50,21 Z';
      bodySvg = `
        <clipPath id="${uid}_clip"><path d="${headPath}" /></clipPath>
        <!-- Round cozy bear ears -->
        <circle cx="24" cy="25" r="13.5" fill="url(#${uid}_bg)" stroke="${stroke}" stroke-width="3.2" />
        <circle cx="24" cy="25" r="6.8" fill="${innerEar}" />
        <circle cx="76" cy="25" r="13.5" fill="url(#${uid}_bg)" stroke="${stroke}" stroke-width="3.2" />
        <circle cx="76" cy="25" r="6.8" fill="${innerEar}" />
        <!-- Chubby bear head -->
        <path d="${headPath}" fill="url(#${uid}_bg)" />
        <g clip-path="url(#${uid}_clip)">
          <ellipse cx="42" cy="29" rx="20" ry="8.5" fill="#ffffff" opacity="0.22" transform="rotate(-7 42 29)" />
          <path d="M12,73 Q50,94 88,73 L88,94 L12,94 Z" fill="${deepDark}" opacity="0.24" />
        </g>
        <!-- Soft snout oval -->
        <ellipse cx="50" cy="64" rx="16" ry="11.5" fill="#ffffff" opacity="0.24" />
        <path d="${headPath}" fill="none" stroke="${stroke}" stroke-width="3.2" stroke-linejoin="round" />
      `;
      faceY = 5;
      faceScale = 0.96;
      break;
    }

    case 'bunny': {
      const headPath = 'M50,33 C72,33 85,44 85,62 C85,79 72,89 50,89 C28,89 15,79 15,62 C15,44 28,33 50,33 Z';
      bodySvg = `
        <clipPath id="${uid}_clip"><path d="${headPath}" /></clipPath>
        <!-- Tall rounded bunny ears -->
        <g transform="rotate(-11 35 28)">
          <ellipse cx="35" cy="24" rx="9.5" ry="19" fill="url(#${uid}_bg)" stroke="${stroke}" stroke-width="3.2" />
          <ellipse cx="35" cy="25" rx="4.6" ry="12" fill="${innerEar}" />
        </g>
        <g transform="rotate(11 65 28)">
          <ellipse cx="65" cy="24" rx="9.5" ry="19" fill="url(#${uid}_bg)" stroke="${stroke}" stroke-width="3.2" />
          <ellipse cx="65" cy="25" rx="4.6" ry="12" fill="${innerEar}" />
        </g>
        <!-- Plump bunny head -->
        <path d="${headPath}" fill="url(#${uid}_bg)" />
        <g clip-path="url(#${uid}_clip)">
          <ellipse cx="43" cy="40" rx="19" ry="7.5" fill="#ffffff" opacity="0.22" transform="rotate(-6 43 40)" />
          <path d="M12,75 Q50,95 88,75 L88,95 L12,95 Z" fill="${deepDark}" opacity="0.24" />
        </g>
        <path d="${headPath}" fill="none" stroke="${stroke}" stroke-width="3.2" stroke-linejoin="round" />
      `;
      faceY = 12;
      faceScale = 0.92;
      break;
    }

    case 'devil': {
      const headPath = 'M50,23 C73,23 86,36 86,56 C86,74 71,87 50,89 C29,87 14,74 14,56 C14,36 27,23 50,23 Z';
      bodySvg = `
        <clipPath id="${uid}_clip"><path d="${headPath}" /></clipPath>
        <!-- Smooth curved imp horns -->
        <path d="M25,36 Q11,17 20,8 Q28,15 39,26 Z" fill="#2d1c36" stroke="${stroke}" stroke-width="3.2" stroke-linejoin="round" />
        <path d="M22,26 Q18,16 21,12 Q25,16 30,24 Z" fill="#523563" opacity="0.55" />
        <path d="M75,36 Q89,17 80,8 Q72,15 61,26 Z" fill="#2d1c36" stroke="${stroke}" stroke-width="3.2" stroke-linejoin="round" />
        <path d="M78,26 Q82,16 79,12 Q75,16 70,24 Z" fill="#523563" opacity="0.55" />
        <!-- Cheeky rounded head -->
        <path d="${headPath}" fill="url(#${uid}_bg)" />
        <g clip-path="url(#${uid}_clip)">
          <ellipse cx="42" cy="31" rx="20" ry="8.5" fill="#ffffff" opacity="0.22" transform="rotate(-7 42 31)" />
          <path d="M12,73 Q50,95 88,73 L88,95 L12,95 Z" fill="${deepDark}" opacity="0.25" />
        </g>
        <path d="${headPath}" fill="none" stroke="${stroke}" stroke-width="3.2" stroke-linejoin="round" />
      `;
      faceY = 6;
      faceScale = 0.96;
      break;
    }

    case 'alien': {
      const headPath = 'M50,25 C75,25 89,37 88,56 C87,74 73,88 50,88 C27,88 13,74 12,56 C11,37 25,25 50,25 Z';
      bodySvg = `
        <clipPath id="${uid}_clip"><path d="${headPath}" /></clipPath>
        <!-- Glossy antenna with glowing gold orb -->
        <path d="M50,26 Q51,18 50,12" fill="none" stroke="${stroke}" stroke-width="3.4" stroke-linecap="round" />
        <circle cx="50" cy="11" r="6.8" fill="#ffd32a" stroke="${stroke}" stroke-width="2.8" />
        <circle cx="48" cy="9" r="2.1" fill="#ffffff" opacity="0.85" />
        <!-- Plump alien head -->
        <path d="${headPath}" fill="url(#${uid}_bg)" />
        <g clip-path="url(#${uid}_clip)">
          <ellipse cx="42" cy="33" rx="22" ry="8.5" fill="#ffffff" opacity="0.24" transform="rotate(-6 42 33)" />
          <path d="M10,73 Q50,95 90,73 L90,95 L10,95 Z" fill="${deepDark}" opacity="0.24" />
        </g>
        <path d="${headPath}" fill="none" stroke="${stroke}" stroke-width="3.2" stroke-linejoin="round" />
      `;
      faceY = 6;
      faceScale = 0.96;
      break;
    }

    case 'robot': {
      bodySvg = `
        <clipPath id="${uid}_clip"><rect x="16" y="26" width="68" height="60" rx="18" /></clipPath>
        <!-- Top antenna & glowing bobble -->
        <line x1="50" y1="26" x2="50" y2="14" stroke="${stroke}" stroke-width="3.4" stroke-linecap="round" />
        <circle cx="50" cy="12" r="5.5" fill="${lightColor}" stroke="${stroke}" stroke-width="2.8" />
        <circle cx="48.5" cy="10.5" r="1.7" fill="#ffffff" opacity="0.85" />
        <!-- Cute rounded ear-pods -->
        <rect x="8.5" y="45" width="9" height="22" rx="4.5" fill="${darkColor}" stroke="${stroke}" stroke-width="3" />
        <rect x="82.5" y="45" width="9" height="22" rx="4.5" fill="${darkColor}" stroke="${stroke}" stroke-width="3" />
        <!-- Sleek rounded-square robot head -->
        <rect x="16" y="26" width="68" height="60" rx="18" fill="url(#${uid}_bg)" />
        <g clip-path="url(#${uid}_clip)">
          <rect x="20" y="27" width="60" height="10" rx="5" fill="#ffffff" opacity="0.22" />
          <rect x="16" y="76" width="68" height="12" fill="${deepDark}" opacity="0.25" />
        </g>
        <rect x="16" y="26" width="68" height="60" rx="18" fill="none" stroke="${stroke}" stroke-width="3.2" />
        <!-- Recessed rounded face visor -->
        <rect x="24" y="36" width="52" height="40" rx="11" fill="url(#${uid}_visor)" stroke="${stroke}" stroke-width="2.6" />
        <path d="M29,40 L45,40" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" opacity="0.55" />
      `;
      faceY = 6;
      faceScale = 0.86;
      break;
    }

    case 'ghost': {
      const ghostPath = 'M18,54 C18,26 31,15 50,15 C69,15 82,26 82,54 L82,78 C82,84 76,87 71,82 C67,78 63,78 59,83 C54,88 46,88 41,83 C37,78 33,78 29,82 C24,87 18,84 18,78 Z';
      bodySvg = `
        <clipPath id="${uid}_clip"><path d="${ghostPath}" /></clipPath>
        <!-- Plump cute ghost silhouette -->
        <path d="${ghostPath}" fill="url(#${uid}_bg)" />
        <g clip-path="url(#${uid}_clip)">
          <ellipse cx="41" cy="26" rx="17" ry="8" fill="#ffffff" opacity="0.24" transform="rotate(-14 41 26)" />
          <path d="M16,71 Q50,92 84,71 L84,92 L16,92 Z" fill="${deepDark}" opacity="0.24" />
        </g>
        <path d="${ghostPath}" fill="none" stroke="${stroke}" stroke-width="3.2" stroke-linejoin="round" />
      `;
      faceY = 1;
      faceScale = 0.94;
      break;
    }

    case 'dino': {
      const headPath = 'M50,24 C73,24 86,38 86,58 C86,78 73,88 50,88 C27,88 14,78 14,58 C14,38 27,24 50,24 Z';
      bodySvg = `
        <clipPath id="${uid}_clip"><path d="${headPath}" /></clipPath>
        <!-- Rounded playful amber dorsal plates -->
        <path d="M27,29 Q30,13 38,16 Q42,20 41,26 Z" fill="#ffb129" stroke="${stroke}" stroke-width="2.8" stroke-linejoin="round" />
        <path d="M43,25 Q50,8 57,25 Z" fill="#ffb129" stroke="${stroke}" stroke-width="2.8" stroke-linejoin="round" />
        <path d="M59,26 Q58,20 62,16 Q70,13 73,29 Z" fill="#ffb129" stroke="${stroke}" stroke-width="2.8" stroke-linejoin="round" />
        <!-- Plump friendly dino head -->
        <path d="${headPath}" fill="url(#${uid}_bg)" />
        <g clip-path="url(#${uid}_clip)">
          <ellipse cx="42" cy="32" rx="20" ry="8" fill="#ffffff" opacity="0.22" transform="rotate(-7 42 32)" />
          <path d="M12,73 Q50,94 88,73 L88,94 L12,94 Z" fill="${deepDark}" opacity="0.24" />
        </g>
        <path d="${headPath}" fill="none" stroke="${stroke}" stroke-width="3.2" stroke-linejoin="round" />
      `;
      faceY = 6;
      faceScale = 0.96;
      break;
    }

    case 'star': {
      // Puffy, chubby rounded 5-point star (Kirby-style soft curves)
      const starPath = [
        'M50,11',
        'C54,11 58,23 61,32',
        'C70,33 84,33 88,38',
        'C91,42 82,53 74,59',
        'C76,69 80,82 75,86',
        'C70,90 58,82 50,77',
        'C42,82 30,90 25,86',
        'C20,82 24,69 26,59',
        'C18,53 9,42 12,38',
        'C16,33 30,33 39,32',
        'C42,23 46,11 50,11 Z'
      ].join(' ');
      bodySvg = `
        <clipPath id="${uid}_clip"><path d="${starPath}" /></clipPath>
        <path d="${starPath}" fill="url(#${uid}_bg)" />
        <g clip-path="url(#${uid}_clip)">
          <ellipse cx="45" cy="32" rx="18" ry="10" fill="#ffffff" opacity="0.24" transform="rotate(-12 45 32)" />
          <path d="M14,72 Q50,92 86,72 L86,94 L14,94 Z" fill="${deepDark}" opacity="0.24" />
        </g>
        <path d="${starPath}" fill="none" stroke="${stroke}" stroke-width="3.2" stroke-linejoin="round" />
      `;
      faceY = 5;
      faceScale = 0.80;
      break;
    }

    case 'blob':
    default: {
      // Plump gumdrop/slime blob matching Lukas in the preview
      const blobPath = 'M50,17 C67,17 79,30 84,51 C88,69 83,84 68,87 C58,89 42,89 32,87 C17,84 12,69 16,51 C21,30 33,17 50,17 Z';
      bodySvg = `
        <clipPath id="${uid}_clip"><path d="${blobPath}" /></clipPath>
        <path d="${blobPath}" fill="url(#${uid}_bg)" />
        <g clip-path="url(#${uid}_clip)">
          <ellipse cx="42" cy="29" rx="17" ry="8" fill="#ffffff" opacity="0.26" transform="rotate(-14 42 29)" />
          <path d="M12,74 Q50,95 88,74 L88,94 L12,94 Z" fill="${deepDark}" opacity="0.24" />
        </g>
        <path d="${blobPath}" fill="none" stroke="${stroke}" stroke-width="3.2" stroke-linejoin="round" />
      `;
      faceY = 7;
      faceScale = 0.96;
      break;
    }
  }

  // All expressions centered around (50, 50) so per-shape translate/scale centers cleanly
  let faceSvg = '';
  switch (face) {
    case 'cool':
      faceSvg = `
        <!-- Glossy dark shades -->
        <rect x="23" y="40" width="23" height="15" rx="5" fill="#181a24" stroke="#0d0f15" stroke-width="1.5" />
        <rect x="54" y="40" width="23" height="15" rx="5" fill="#181a24" stroke="#0d0f15" stroke-width="1.5" />
        <path d="M45,45 Q50,43 55,45" fill="none" stroke="#181a24" stroke-width="3.4" stroke-linecap="round" />
        <line x1="28" y1="43" x2="36" y2="52" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" opacity="0.45" />
        <line x1="59" y1="43" x2="67" y2="52" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" opacity="0.45" />
        <!-- Confident smirk -->
        <path d="M44,63 Q53,68 61,61" fill="none" stroke="${stroke}" stroke-width="3.2" stroke-linecap="round" />
      `;
      break;

    case 'wink':
      faceSvg = `
        <!-- Left bright glossy eye -->
        <circle cx="35" cy="48" r="5.2" fill="${stroke}" />
        <circle cx="33.2" cy="46.2" r="1.9" fill="#ffffff" />
        <!-- Right cheerful wink arc -->
        <path d="M58,49 Q65,42 72,49" fill="none" stroke="${stroke}" stroke-width="3.5" stroke-linecap="round" />
        <!-- Soft rosy cheeks -->
        <ellipse cx="26" cy="56" rx="4.6" ry="2.8" fill="${cheekFill}" />
        <ellipse cx="74" cy="56" rx="4.6" ry="2.8" fill="${cheekFill}" />
        <!-- Cute smile -->
        <path d="M43,60 Q50,67 57,60" fill="none" stroke="${stroke}" stroke-width="3.2" stroke-linecap="round" />
      `;
      break;

    case 'excited':
      faceSvg = `
        <!-- Sparkling eyes with double catchlights -->
        <circle cx="35" cy="46" r="6.4" fill="${stroke}" />
        <circle cx="32.8" cy="43.8" r="2.3" fill="#ffffff" />
        <circle cx="37.2" cy="48.2" r="1.1" fill="#ffffff" opacity="0.85" />
        <circle cx="65" cy="46" r="6.4" fill="${stroke}" />
        <circle cx="62.8" cy="43.8" r="2.3" fill="#ffffff" />
        <circle cx="67.2" cy="48.2" r="1.1" fill="#ffffff" opacity="0.85" />
        <!-- Rosy cheeks -->
        <ellipse cx="25" cy="55" rx="4.8" ry="2.8" fill="${cheekFill}" />
        <ellipse cx="75" cy="55" rx="4.8" ry="2.8" fill="${cheekFill}" />
        <!-- Big happy open D-mouth with tongue -->
        <path d="M40,57 Q50,74 60,57 Z" fill="#a82834" stroke="${stroke}" stroke-width="2.6" stroke-linejoin="round" />
        <path d="M45,65 Q50,70 55,65 Q50,62 45,65 Z" fill="#ff7988" />
      `;
      break;

    case 'derp':
      faceSvg = `
        <!-- Goofy wide eyes looking outward -->
        <circle cx="34" cy="47" r="7.8" fill="#ffffff" stroke="${stroke}" stroke-width="2.6" />
        <circle cx="30" cy="47" r="3.6" fill="${stroke}" />
        <circle cx="29" cy="45.6" r="1.2" fill="#ffffff" />
        <circle cx="66" cy="47" r="7.8" fill="#ffffff" stroke="${stroke}" stroke-width="2.6" />
        <circle cx="70" cy="47" r="3.6" fill="${stroke}" />
        <circle cx="69" cy="45.6" r="1.2" fill="#ffffff" />
        <!-- Silly wavy mouth + tiny blep tongue -->
        <path d="M49,62 Q52,70 56,62 Z" fill="#ff7988" stroke="${stroke}" stroke-width="2" stroke-linejoin="round" />
        <path d="M40,62 Q45,59 50,62 Q55,65 60,62" fill="none" stroke="${stroke}" stroke-width="3" stroke-linecap="round" />
      `;
      break;

    case 'fire':
      faceSvg = `
        <!-- Determined brows -->
        <line x1="26" y1="37" x2="42" y2="41" stroke="${stroke}" stroke-width="3.2" stroke-linecap="round" />
        <line x1="74" y1="37" x2="58" y2="41" stroke="${stroke}" stroke-width="3.2" stroke-linecap="round" />
        <!-- Layered flame eyes -->
        <path d="M29,54 C28,45 35,38 38,44 C41,49 39,55 34,55 C31,55 29,54 29,54 Z" fill="#ff6b2b" stroke="${stroke}" stroke-width="1.8" stroke-linejoin="round" />
        <path d="M32,53 C32,48 35,45 36.5,48.5 C37.5,51 36,53.5 34,53.5 Z" fill="#ffe047" />
        <path d="M61,54 C60,45 67,38 70,44 C73,49 71,55 66,55 C63,55 61,54 61,54 Z" fill="#ff6b2b" stroke="${stroke}" stroke-width="1.8" stroke-linejoin="round" />
        <path d="M64,53 C64,48 67,45 68.5,48.5 C69.5,51 68,53.5 66,53.5 Z" fill="#ffe047" />
        <!-- Fierce grin -->
        <path d="M41,63 Q50,67 59,63" fill="none" stroke="${stroke}" stroke-width="3.2" stroke-linecap="round" />
      `;
      break;

    case 'serious':
      faceSvg = `
        <!-- Focused brows -->
        <line x1="27" y1="40" x2="42" y2="44" stroke="${stroke}" stroke-width="3.5" stroke-linecap="round" />
        <line x1="73" y1="40" x2="58" y2="44" stroke="${stroke}" stroke-width="3.5" stroke-linecap="round" />
        <!-- Crisp focused eyes -->
        <circle cx="35" cy="49" r="4.6" fill="${stroke}" />
        <circle cx="33.5" cy="47.4" r="1.5" fill="#ffffff" />
        <circle cx="65" cy="49" r="4.6" fill="${stroke}" />
        <circle cx="63.5" cy="47.4" r="1.5" fill="#ffffff" />
        <!-- Flat determined mouth -->
        <path d="M43,62 Q50,60.5 57,62" fill="none" stroke="${stroke}" stroke-width="3.2" stroke-linecap="round" />
      `;
      break;

    case 'shocked':
      faceSvg = `
        <!-- Wide surprised eyes -->
        <circle cx="35" cy="46" r="7.4" fill="#ffffff" stroke="${stroke}" stroke-width="2.6" />
        <circle cx="35" cy="46" r="2.9" fill="${stroke}" />
        <circle cx="33.7" cy="44.8" r="1.1" fill="#ffffff" />
        <circle cx="65" cy="46" r="7.4" fill="#ffffff" stroke="${stroke}" stroke-width="2.6" />
        <circle cx="65" cy="46" r="2.9" fill="${stroke}" />
        <circle cx="63.7" cy="44.8" r="1.1" fill="#ffffff" />
        <!-- Little surprised O mouth -->
        <ellipse cx="50" cy="63" rx="5.5" ry="7" fill="${stroke}" />
        <ellipse cx="50" cy="65.5" rx="3" ry="2.8" fill="#ff7988" />
      `;
      break;

    case 'sleepy':
      faceSvg = `
        <!-- Cozy curved closed eyes -->
        <path d="M27,48 Q35,54 43,48" fill="none" stroke="${stroke}" stroke-width="3.4" stroke-linecap="round" />
        <path d="M57,48 Q65,54 73,48" fill="none" stroke="${stroke}" stroke-width="3.4" stroke-linecap="round" />
        <!-- Soft blush -->
        <ellipse cx="26" cy="56" rx="4.6" ry="2.7" fill="${cheekFill}" />
        <ellipse cx="74" cy="56" rx="4.6" ry="2.7" fill="${cheekFill}" />
        <!-- Tiny peaceful yawn -->
        <ellipse cx="50" cy="62" rx="3.8" ry="4.4" fill="${stroke}" />
      `;
      break;

    case 'evil':
      faceSvg = `
        <!-- Mischievous angled brows -->
        <line x1="26" y1="39" x2="43" y2="45" stroke="${stroke}" stroke-width="3.5" stroke-linecap="round" />
        <line x1="74" y1="39" x2="57" y2="45" stroke="${stroke}" stroke-width="3.5" stroke-linecap="round" />
        <!-- Dark eyes with golden glint -->
        <circle cx="35" cy="50" r="4.8" fill="${stroke}" />
        <circle cx="36.2" cy="48.8" r="1.7" fill="#ffd32a" />
        <circle cx="65" cy="50" r="4.8" fill="${stroke}" />
        <circle cx="63.8" cy="48.8" r="1.7" fill="#ffd32a" />
        <!-- Cheeky toothy grin -->
        <path d="M36,59 Q50,72 64,59 Q50,63.5 36,59 Z" fill="#ffffff" stroke="${stroke}" stroke-width="2.6" stroke-linejoin="round" />
      `;
      break;

    case 'happy':
    default:
      if (shape === 'cat') {
        // Signature cute cat ":3" face matching Lena in the preview!
        faceSvg = `
          <circle cx="35" cy="48" r="5" fill="${stroke}" />
          <circle cx="33.3" cy="46.3" r="1.8" fill="#ffffff" />
          <circle cx="65" cy="48" r="5" fill="${stroke}" />
          <circle cx="63.3" cy="46.3" r="1.8" fill="#ffffff" />
          <ellipse cx="26" cy="56" rx="4.5" ry="2.7" fill="${cheekFill}" />
          <ellipse cx="74" cy="56" rx="4.5" ry="2.7" fill="${cheekFill}" />
          <polygon points="47.5,54 52.5,54 50,57.2" fill="${stroke}" />
          <path d="M43,59 Q46.5,63 50,59 Q53.5,63 57,59" fill="none" stroke="${stroke}" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round" />
        `;
      } else {
        // Signature clean kawaii smile matching Lukas, Noah, and Mia in the preview!
        faceSvg = `
          <circle cx="35" cy="48" r="5.1" fill="${stroke}" />
          <circle cx="33.3" cy="46.2" r="1.85" fill="#ffffff" />
          <circle cx="65" cy="48" r="5.1" fill="${stroke}" />
          <circle cx="63.3" cy="46.2" r="1.85" fill="#ffffff" />
          <ellipse cx="26" cy="56" rx="4.6" ry="2.7" fill="${cheekFill}" />
          <ellipse cx="74" cy="56" rx="4.6" ry="2.7" fill="${cheekFill}" />
          <path d="M44,58 Q50,64 56,58" fill="none" stroke="${stroke}" stroke-width="3.1" stroke-linecap="round" />
        `;
      }
      break;
  }

  // Center the face cleanly on every body shape
  const faceTransform = `translate(50, ${50 + faceY}) scale(${faceScale}) translate(-50, -50)`;

  let hatSvg = '';
  if (hat === 'crown') {
    hatSvg = `
      <g transform="translate(0, -1)">
        <polygon points="31,22 34,5 50,14 66,5 69,22" fill="url(#${uid}_crown)" stroke="${stroke}" stroke-width="2.4" stroke-linejoin="round" />
        <rect x="31" y="19" width="38" height="4.5" rx="2" fill="#f39c12" stroke="${stroke}" stroke-width="2" />
        <circle cx="34" cy="5" r="2.7" fill="#ff4757" stroke="${stroke}" stroke-width="1.4" />
        <circle cx="50" cy="14" r="2.7" fill="#1e90ff" stroke="${stroke}" stroke-width="1.4" />
        <circle cx="66" cy="5" r="2.7" fill="#2ed573" stroke="${stroke}" stroke-width="1.4" />
      </g>
    `;
  }

  return `
    <svg class="avatar-svg" viewBox="0 0 100 100" width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg">
      ${defs}
      <g class="avatar-body">
        ${bodySvg}
        <g transform="${faceTransform}">
          ${faceSvg}
        </g>
        ${hatSvg}
      </g>
    </svg>
  `;
}
