# Bomb Party 💣

![Bomb Party Preview](./bomb_ui_preview.jpg)

A fast-paced, real-time multiplayer word party game inspired by JKLM BombParty — playable in **English** and **German** right in the browser with no account required.

Live: **[https://bomb.gian.ink](https://bomb.gian.ink)**

---

## Highlights

### Gameplay & Mechanics
- **Circular Bomb Arena**: Players sit in a circle around a ticking bomb with a live SVG countdown ring, directional pointer arrow, and escalating speed heat multiplier (`1.0x`, `1.2x`, ...).
- **Beat the Timer**: Type a valid word containing the current 2- or 3-letter prompt before the fuse runs out. Hesitate too long and the bomb explodes, costing a heart. Last survivor wins the round and earns a lobby crown.
- **Alphabet Mastery Bonus**: Collect all 26 letters (`A–Z`) across your valid guesses to earn a **+1 bonus heart** (remaining letters orbit your avatar once you're close).
- **Live Typing & Reactions**: Watch active players type in real time with matching prompt letters highlighted; spectators and eliminated players can send floating emoji reactions.
- **Dynamic Word Suggestions**: After a round ends on a tough syllable, the bomb rotates through common valid words that would have saved the turn.

### Lobbies, Rooms & Match Rules
- **Instant Rooms**: Create a **Public** or **Private** room with a one-click visibility toggle and share a 4-letter invite link (e.g. `https://bomb.gian.ink/UVMR`).
- **Smart Queue & Countdown**: Queue up for the next round; once 2+ players are ready a 15-second countdown starts (jumping to a 3-second launch when everyone in the room is ready and focused).
- **Graceful Reconnects & Host Migration**: Dropped connections hold your seat briefly so you can rejoin mid-match, and host control automatically transfers if the host leaves.
- **Customizable Room Rules**: Starting lives (1–5), turn timer (5s–40s), time decay pressure (0%–8%), wrong-guess time penalty (`-1.0s`), repeated-word toggle, language (`EN`/`DE`), place/people name dictionaries, max prompt length (2–3 chars), prompt passes on explosion, and spectator chat.

### Adaptive Difficulty & Dictionaries
- **Bilingual Dictionaries**: Comprehensive English (~476,000 words) and German (~949,000 words) dictionaries with full diacritic support (`ä`, `ö`, `ü`, `ß`, accents), plus optional first-name and world-place dictionaries.
- **Dynamic Syllable Ratings (1–10)**: Syllables start with frequency-based baseline scores and continuously drift harder or easier based on real pass/fail outcomes, with correlated substring/superstring propagation.
- **Auto-Difficulty Skill Matching**: Tracks per-player skill using an Elo/IRT model calibrated to a 75% expected pass rate at equal difficulty, automatically balancing prompts to the average skill of players in the lobby.

### Customization & Polish
- **SVG Avatar Builder**: Mix and match 10 body shapes, 8 colors, and 10 facial expressions, or hit randomize.
- **Bilingual UI (`EN` / `DE`)**: Full English and German interface localization.
- **Mobile & Desktop Friendly**: Responsive circular arena scaling, automatic keyboard focus on your turn, and synthesized Web Audio API sound effects (no external audio assets required).

### Admin Operations Dashboard (`/admin`)
- **Live Room Management**: Inspect active rooms, online players, and games/hour; edit any lobby's settings remotely or close rooms.
- **Realistic Bot Players**: Spawn one or more bots into a lobby with customizable name, avatar, and skill (`1–10`) featuring human-like delayed queueing, natural typing cadence, occasional typos/wrong guesses, and realistic pacing.
- **Dictionary & Syllable Analytics**: Review unrecognized submitted words (one-click add to dictionary or ignore), inspect rating history sparklines, and launch Solo Training mode.

---

## Tech Stack

- **Backend**: Node.js, Express, Socket.IO
- **Frontend**: Vanilla HTML, CSS, JavaScript, custom inline SVG avatars, Web Audio API
- **Persistence**: Lightweight local JSON files in `data/` (dictionaries, syllable ratings, skill ratings, custom words)
- **Auth (Optional)**: ForwardAuth SSO (e.g. Authentik) for admin routes and optional nickname/avatar profile sync
- **Deployment**: Docker & Docker Compose

---

## Getting Started

### Prerequisites
- Node.js 20+ (or Docker & Docker Compose)

### Run Locally

```bash
# Clone the repository
git clone https://github.com/GianUwU/Bomb.git
cd Bomb

# Install dependencies
npm install

# Start the server
npm start
```

Open `http://localhost:3000` in your browser.

### Configuration

Copy `.env.example` to `.env` if you want to customize environment variables:

```env
PORT=3000
NODE_ENV=production
TZ=Europe/Zurich

# Comma-separated SSO usernames granted /admin access (in addition to admin groups)
ADMIN_USERS=admin

# Optional Authentik API sync for player nicknames & avatars
AUTHENTIK_API_URL=
AUTHENTIK_API_TOKEN=
```

### Run with Docker

```bash
docker build -t bomb-party .
docker run -p 3000:3000 -v $(pwd)/data:/app/data bomb-party
```

---

## Project Structure

```text
Bomb/
├── server/
│   ├── server.js           # Express routes, Socket.IO handlers, optional SSO & admin API
│   ├── gameManager.js      # Rooms, turn loop, timers, alphabet mastery & scoring
│   ├── botManager.js       # Human-like bot players
│   ├── wordValidator.js    # Bilingual dictionary validation & word suggestions
│   ├── syllableManager.js  # Dynamic syllable difficulty ratings & sampling
│   ├── skillManager.js     # Per-player IRT/Elo skill tracking
│   ├── wordLog.js          # Unrecognized word tracking & custom dictionary additions
│   └── authentikSync.js    # Optional Authentik profile sync
├── public/
│   ├── index.html          # Main game interface
│   ├── admin.html          # Admin operations & syllable analytics dashboard
│   ├── style.css           # Game UI styling
│   ├── css/admin.css       # Admin dashboard styling
│   └── js/                 # Client game logic, avatars, audio, i18n, admin JS
├── data/                   # English & German dictionaries and baseline syllable ratings
├── Dockerfile
└── docker-compose.yml
```

---

## License

MIT License.
