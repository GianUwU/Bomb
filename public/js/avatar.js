// Kahoot-style customizable SVG avatar system
const AVATAR_SHAPES = ['blob', 'cat', 'bear', 'bunny', 'devil', 'alien', 'robot', 'ghost', 'dino', 'star'];
const AVATAR_COLORS = [
  '#FF4757', // Coral Red
  '#FFA502', // Orange Sun
  '#2ED573', // Emerald Mint
  '#1E90FF', // Electric Dodger
  '#9B59B6', // Royal Amethyst
  '#FF6B81', // Bubblegum Pink
  '#00D2D3', // Bright Cyan
  '#576574'  // Sleek Slate
];
const AVATAR_FACES = ['happy', 'cool', 'wink', 'excited', 'derp', 'fire', 'serious', 'shocked', 'sleepy', 'evil'];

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

function renderAvatarSvg(avatar, size = 64, showCrown = false) {
  const shape = avatar?.shape || 'blob';
  const color = avatar?.color || '#FF4757';
  const face = avatar?.face || 'happy';
  const hat = showCrown ? 'crown' : 'none';

  let bodySvg = '';
  switch (shape) {
    case 'cat':
      bodySvg = `
        <!-- Cat ears -->
        <polygon points="26,24 16,6 36,18" fill="${color}" stroke="#111" stroke-width="2.5" stroke-linejoin="round" />
        <polygon points="24,20 18,10 32,18" fill="#ffccd2" />
        <polygon points="74,24 84,6 64,18" fill="${color}" stroke="#111" stroke-width="2.5" stroke-linejoin="round" />
        <polygon points="76,20 82,10 68,18" fill="#ffccd2" />
        <!-- Head -->
        <circle cx="50" cy="52" r="36" fill="${color}" stroke="#111" stroke-width="3" />
      `;
      break;
    case 'bear':
      bodySvg = `
        <!-- Bear ears -->
        <circle cx="24" cy="24" r="14" fill="${color}" stroke="#111" stroke-width="2.5" />
        <circle cx="24" cy="24" r="7" fill="#ffccd2" />
        <circle cx="76" cy="24" r="14" fill="${color}" stroke="#111" stroke-width="2.5" />
        <circle cx="76" cy="24" r="7" fill="#ffccd2" />
        <!-- Head -->
        <rect x="15" y="24" width="70" height="66" rx="33" fill="${color}" stroke="#111" stroke-width="3" />
      `;
      break;
    case 'bunny':
      bodySvg = `
        <!-- Tall bunny ears -->
        <ellipse cx="35" cy="20" rx="9" ry="18" transform="rotate(-10 35 20)" fill="${color}" stroke="#111" stroke-width="2.5" />
        <ellipse cx="35" cy="21" rx="4.5" ry="12" transform="rotate(-10 35 21)" fill="#ffccd2" />
        <ellipse cx="65" cy="20" rx="9" ry="18" transform="rotate(10 65 20)" fill="${color}" stroke="#111" stroke-width="2.5" />
        <ellipse cx="65" cy="21" rx="4.5" ry="12" transform="rotate(10 65 21)" fill="#ffccd2" />
        <!-- Round bunny head -->
        <circle cx="50" cy="56" r="33" fill="${color}" stroke="#111" stroke-width="3" />
      `;
      break;
    case 'devil':
      bodySvg = `
        <!-- Curved devil horns -->
        <path d="M27,32 Q14,14 22,6 Q28,16 39,24 Z" fill="#2d1a2e" stroke="#111" stroke-width="2.5" stroke-linejoin="round" />
        <path d="M73,32 Q86,14 78,6 Q72,16 61,24 Z" fill="#2d1a2e" stroke="#111" stroke-width="2.5" stroke-linejoin="round" />
        <!-- Cheeky tapered head -->
        <path d="M16,50 C16,26 84,26 84,50 C84,74 68,86 50,86 C32,86 16,74 16,50 Z"
              fill="${color}" stroke="#111" stroke-width="3" />
      `;
      break;
    case 'alien':
      bodySvg = `
        <!-- Antenna -->
        <line x1="50" y1="20" x2="50" y2="8" stroke="#111" stroke-width="3" stroke-linecap="round" />
        <circle cx="50" cy="8" r="6" fill="#f1c40f" stroke="#111" stroke-width="2" />
        <!-- Head -->
        <ellipse cx="50" cy="54" rx="40" ry="32" fill="${color}" stroke="#111" stroke-width="3" />
      `;
      break;
    case 'robot':
      bodySvg = `
        <!-- Antenna -->
        <rect x="47" y="10" width="6" height="12" fill="#111" rx="2" />
        <circle cx="50" cy="9" r="5" fill="#e74c3c" />
        <!-- Head -->
        <rect x="18" y="22" width="64" height="62" rx="14" fill="${color}" stroke="#111" stroke-width="3" />
        <!-- Ear bolts -->
        <rect x="12" y="44" width="6" height="18" rx="2" fill="#7f8c8d" />
        <rect x="82" y="44" width="6" height="18" rx="2" fill="#7f8c8d" />
      `;
      break;
    case 'ghost':
      bodySvg = `
        <!-- Ghost body -->
        <path d="M20,60 C20,30 80,30 80,60 C80,82 72,82 66,76 C60,82 54,82 50,76 C46,82 40,82 34,76 C28,82 20,82 20,60 Z"
              fill="${color}" stroke="#111" stroke-width="3" />
      `;
      break;
    case 'dino':
      bodySvg = `
        <!-- Dino back plates -->
        <polygon points="30,22 36,12 42,22" fill="#f39c12" stroke="#111" stroke-width="2" />
        <polygon points="46,18 52,8 58,18" fill="#f39c12" stroke="#111" stroke-width="2" />
        <polygon points="62,22 68,12 74,22" fill="#f39c12" stroke="#111" stroke-width="2" />
        <!-- Head -->
        <path d="M18,52 C18,28 82,28 82,52 C82,78 74,86 50,86 C26,86 18,78 18,52 Z"
              fill="${color}" stroke="#111" stroke-width="3" />
      `;
      break;
    case 'star':
      bodySvg = `
        <!-- Star body -->
        <polygon points="50,14 61,37 86,41 68,59 72,84 50,72 28,84 32,59 14,41 39,37"
                 fill="${color}" stroke="#111" stroke-width="3" stroke-linejoin="round" />
      `;
      break;
    case 'blob':
    default:
      bodySvg = `
        <!-- Soft round blob -->
        <path d="M50,16 C76,16 88,32 88,54 C88,76 74,86 50,86 C26,86 12,76 12,54 C12,32 24,16 50,16 Z"
              fill="${color}" stroke="#111" stroke-width="3" />
      `;
      break;
  }

  let faceSvg = '';
  switch (face) {
    case 'cool':
      faceSvg = `
        <!-- Sunglasses -->
        <rect x="24" y="44" width="22" height="14" rx="4" fill="#111" />
        <rect x="54" y="44" width="22" height="14" rx="4" fill="#111" />
        <rect x="44" y="47" width="12" height="4" fill="#111" />
        <line x1="28" y1="46" x2="38" y2="56" stroke="rgba(255,255,255,0.6)" stroke-width="2" />
        <line x1="58" y1="46" x2="68" y2="56" stroke="rgba(255,255,255,0.6)" stroke-width="2" />
        <!-- Smirk -->
        <path d="M44,66 Q54,72 62,65" fill="none" stroke="#111" stroke-width="3" stroke-linecap="round" />
      `;
      break;
    case 'wink':
      faceSvg = `
        <!-- Wink eye -->
        <circle cx="34" cy="48" r="5" fill="#111" />
        <circle cx="32" cy="46" r="2" fill="#fff" />
        <path d="M60,50 Q68,42 74,50" fill="none" stroke="#111" stroke-width="3.5" stroke-linecap="round" />
        <!-- Smile -->
        <path d="M42,62 Q50,72 58,62" fill="none" stroke="#111" stroke-width="3" stroke-linecap="round" />
      `;
      break;
    case 'excited':
      faceSvg = `
        <!-- Big starry / excited eyes -->
        <circle cx="34" cy="46" r="7" fill="#111" />
        <circle cx="32" cy="43" r="2.5" fill="#fff" />
        <circle cx="66" cy="46" r="7" fill="#111" />
        <circle cx="64" cy="43" r="2.5" fill="#fff" />
        <!-- Wide open smile with tongue -->
        <path d="M40,60 Q50,78 60,60 Z" fill="#c0392b" stroke="#111" stroke-width="2.5" />
        <path d="M46,67 Q50,74 54,67" fill="#ff7675" />
      `;
      break;
    case 'derp':
      faceSvg = `
        <!-- Goofy eyes looking apart -->
        <circle cx="34" cy="46" r="8" fill="#fff" stroke="#111" stroke-width="2" />
        <circle cx="29" cy="46" r="4" fill="#111" />
        <circle cx="66" cy="46" r="8" fill="#fff" stroke="#111" stroke-width="2" />
        <circle cx="71" cy="46" r="4" fill="#111" />
        <!-- Silly wavy mouth -->
        <path d="M42,66 Q47,62 50,66 Q53,70 58,66" fill="none" stroke="#111" stroke-width="3" stroke-linecap="round" />
      `;
      break;
    case 'fire':
      faceSvg = `
        <!-- Fire eyes -->
        <path d="M30,52 Q35,40 38,52 Q35,46 30,52 Z" fill="#f1c40f" stroke="#e67e22" stroke-width="1.5" />
        <path d="M62,52 Q67,40 70,52 Q67,46 62,52 Z" fill="#f1c40f" stroke="#e67e22" stroke-width="1.5" />
        <!-- Determined grit -->
        <line x1="42" y1="64" x2="58" y2="64" stroke="#111" stroke-width="3" stroke-linecap="round" />
      `;
      break;
    case 'serious':
      faceSvg = `
        <!-- Angry/focused eyebrows -->
        <line x1="28" y1="42" x2="42" y2="47" stroke="#111" stroke-width="3.5" stroke-linecap="round" />
        <line x1="72" y1="42" x2="58" y2="47" stroke="#111" stroke-width="3.5" stroke-linecap="round" />
        <circle cx="35" cy="50" r="4" fill="#111" />
        <circle cx="65" cy="50" r="4" fill="#111" />
        <line x1="44" y1="64" x2="56" y2="64" stroke="#111" stroke-width="3" stroke-linecap="round" />
      `;
      break;
    case 'shocked':
      faceSvg = `
        <!-- Wide shocked eyes -->
        <circle cx="34" cy="46" r="8" fill="#fff" stroke="#111" stroke-width="2.5" />
        <circle cx="34" cy="46" r="3" fill="#111" />
        <circle cx="66" cy="46" r="8" fill="#fff" stroke="#111" stroke-width="2.5" />
        <circle cx="66" cy="46" r="3" fill="#111" />
        <!-- Open O mouth -->
        <ellipse cx="50" cy="67" rx="6.5" ry="8.5" fill="#111" />
        <ellipse cx="50" cy="70" rx="3.5" ry="3.5" fill="#ff7675" />
      `;
      break;
    case 'sleepy':
      faceSvg = `
        <!-- Droopy half-closed sleepy eyes -->
        <path d="M27,48 Q35,54 43,48" fill="none" stroke="#111" stroke-width="3.5" stroke-linecap="round" />
        <path d="M57,48 Q65,54 73,48" fill="none" stroke="#111" stroke-width="3.5" stroke-linecap="round" />
        <!-- Soft blush & tiny yawn -->
        <ellipse cx="26" cy="56" rx="4" ry="2.5" fill="rgba(255, 100, 100, 0.35)" />
        <ellipse cx="74" cy="56" rx="4" ry="2.5" fill="rgba(255, 100, 100, 0.35)" />
        <circle cx="50" cy="66" r="4.2" fill="#111" />
      `;
      break;
    case 'evil':
      faceSvg = `
        <!-- Sharp devious brows & glowing eyes -->
        <line x1="26" y1="40" x2="43" y2="48" stroke="#111" stroke-width="3.5" stroke-linecap="round" />
        <line x1="74" y1="40" x2="57" y2="48" stroke="#111" stroke-width="3.5" stroke-linecap="round" />
        <circle cx="35" cy="51" r="4.5" fill="#111" />
        <circle cx="36" cy="50" r="1.5" fill="#ffd32a" />
        <circle cx="65" cy="51" r="4.5" fill="#111" />
        <circle cx="64" cy="50" r="1.5" fill="#ffd32a" />
        <!-- Wicked toothy grin -->
        <path d="M35,61 Q50,76 65,61 Q50,66 35,61 Z" fill="#fff" stroke="#111" stroke-width="2.5" stroke-linejoin="round" />
      `;
      break;
    case 'happy':
    default:
      faceSvg = `
        <!-- Happy eyes -->
        <circle cx="36" cy="48" r="5" fill="#111" />
        <circle cx="34" cy="46" r="1.5" fill="#fff" />
        <circle cx="64" cy="48" r="5" fill="#111" />
        <circle cx="62" cy="46" r="1.5" fill="#fff" />
        <!-- Cheeks -->
        <ellipse cx="26" cy="54" rx="4" ry="2.5" fill="rgba(255, 100, 100, 0.4)" />
        <ellipse cx="74" cy="54" rx="4" ry="2.5" fill="rgba(255, 100, 100, 0.4)" />
        <!-- Cute curved smile -->
        <path d="M42,60 Q50,70 58,60" fill="none" stroke="#111" stroke-width="3" stroke-linecap="round" />
      `;
      break;
  }

  let hatSvg = '';
  if (hat === 'crown') {
    hatSvg = `
      <!-- Golden Sparkling Crown on Victory -->
      <polygon points="32,22 36,4 50,14 64,4 68,22" fill="#ffd700" stroke="#b8860b" stroke-width="2" stroke-linejoin="round" />
      <circle cx="36" cy="4" r="2.5" fill="#e74c3c" />
      <circle cx="50" cy="14" r="2.5" fill="#3498db" />
      <circle cx="64" cy="4" r="2.5" fill="#2ecc71" />
      <rect x="32" y="19" width="36" height="4" rx="1" fill="#f39c12" />
    `;
  }

  return `
    <svg class="avatar-svg" viewBox="0 0 100 100" width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg">
      <g class="avatar-body">
        ${bodySvg}
        ${faceSvg}
        ${hatSvg}
      </g>
    </svg>
  `;
}
