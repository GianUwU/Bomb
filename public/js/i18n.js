// Client-side i18n (English & German) with browser auto-detection
(function () {
  const TRANSLATIONS = {
    en: {
      // Nav & Header
      nav_title: 'BOMB PARTY',
      nav_room_badge_title: 'Click to copy or share room link',
      nav_admin_title: 'Admin console',
      nav_share_title: 'Invite friends',
      nav_roster_title: 'Room players',
      nav_audio_title: 'Toggle sound',
      nav_settings_host_title: 'Room settings',
      nav_settings_rules_title: 'Match rules',
      nav_chat_title: 'Room chat',
      nav_leave_title: 'Leave room',
      nav_more_title: 'More',
      nav_lang_title: 'Language: English (click to switch to German)',
      menu_share: 'Invite friends',
      menu_settings_host: 'Room settings',
      menu_settings_rules: 'Match rules',
      menu_sound_on: 'Sound: On',
      menu_sound_muted: 'Sound: Muted',
      menu_admin: 'Admin',
      menu_leave: 'Leave room',

      // Home View
      card_character: 'Character',
      avatar_click_hint: 'Customize avatar',
      label_nickname: 'Nickname',
      placeholder_nickname: 'Your name...',
      auth_guest: 'Guest',
      auth_login_sso: 'Sign in with SSO',
      auth_login_authentik: 'Sign in',
      auth_connected_as: 'Signed in as',
      auth_logout: 'Sign out',
      btn_customize_char: 'Customize character',
      card_play: 'Play',
      solo_lang_title: 'Training language',
      btn_solo_training: 'Solo training',
      btn_solo_starting: 'Starting {lang}...',
      btn_create_room: 'Create room',
      vis_public: 'Public',
      vis_private: 'Private',
      or_join_by_code: 'or join with code',
      placeholder_code: 'CODE',
      btn_join_room: 'Join',
      card_public_lobbies: 'Public lobbies',
      btn_refresh_lobbies_title: 'Refresh',
      loading_lobbies: 'Loading lobbies...',
      empty_lobbies: 'No public rooms open right now.',
      room_host: 'Host:',
      room_diff: 'Diff:',
      room_diff_auto: 'Auto {val}',
      room_player_one: '{n} player',
      room_player_many: '{n} players',
      room_status_playing: 'In game',
      room_status_waiting: 'Waiting',

      // Arena & Controls
      waiting_next_turn: 'Waiting for next turn...',
      lobby_players_title: 'Lobby',
      queued_short: '{queued}/{total} ready',
      queued_long: '{queued} / {total} ready for next round',
      btn_queue: 'Join next round',
      btn_queued: 'Ready (click to leave queue)',
      btn_queued_next: 'Ready for next round (cancel)',
      btn_solo_start: 'Start solo training',
      btn_solo_queued: 'Starting... (cancel)',
      btn_lobby_share: 'Invite',
      btn_lobby_share_title: 'Invite friends',
      countdown_starts_in: 'Starting in',
      word_placeholder_default: 'Type a word...',
      word_placeholder_prompt: 'Word with "{prompt}"...',
      btn_submit_word: 'Send',
      btn_solo_stop: 'Stop training',
      turn_your_turn: "Your turn — use '{prompt}'",
      turn_waiting_for: "{name}'s turn",
      turn_spectating_active: "Spectating — {name} ('{prompt}')",
      turn_eliminated_spectating: 'Eliminated — queue up for the next round',
      turn_spectating_progress: 'Match in progress — queue up for the next round',
      solo_finished_hint: 'Training ended: {count} words solved.',
      solo_finished_toast: 'Training ended ({count} words)',
      wins_one: '1 win',
      wins_many: '{n} wins',
      you_suffix: '(you)',
      chip_queued_title: 'Ready',
      chip_waiting_title: 'Waiting',

      // Roster & Chat Drawers
      roster_title: 'Players',
      roster_active: 'Online',
      roster_away: 'Away',
      roster_reconnecting: 'Reconnecting...',
      roster_status_queued: 'Ready',
      roster_status_waiting: 'Waiting',
      chat_title: 'Chat',
      chat_placeholder: 'Message...',
      chat_send: 'Send',

      // Join Prompt Modal
      join_modal_title: 'Join room',
      join_modal_subtitle: 'Pick a nickname and character to join.',
      btn_randomize: 'Randomize',
      btn_customize: 'Customize',
      join_sso_prompt: 'Have an account?',
      join_sso_link: 'Sign in with SSO',
      btn_cancel: 'Cancel',
      btn_join_game: 'Join game',

      // Avatar Modal
      avatar_modal_title: 'Customize character',
      label_body_shape: 'Shape',
      label_color: 'Color',
      label_face: 'Expression',
      btn_save_char: 'Save',

      // Settings / Match Rules Modal
      settings_host_title: 'Room settings',
      settings_rules_title: 'Match rules',
      settings_readonly_hint: 'View only — only the host can change rules',
      setting_public: 'Public lobby',
      setting_public_desc: 'Show this room in the public list',
      setting_lives: 'Starting lives',
      setting_lives_desc: 'Hearts each player starts with',
      setting_turn_time: 'Turn timer',
      setting_turn_time_desc: 'Starting seconds per turn',
      opt_5s: '5s (Hyper)',
      opt_6s: '6s (Fast)',
      opt_15s: '15s (Default)',
      opt_30s: '30s (Relaxed)',
      opt_40s: '40s (Casual)',
      setting_decay: 'Speed-up per turn',
      setting_decay_desc: 'How much shorter each turn gets',
      opt_decay_0: '0% (Off)',
      opt_decay_2: '2% (Mild)',
      opt_decay_3: '3% (Normal)',
      opt_decay_5: '5% (Fast)',
      opt_decay_8: '8% (Extreme)',
      setting_penalty: 'Wrong guess penalty',
      setting_penalty_desc: '-1s on invalid words',
      setting_repeats: 'Allow repeats',
      setting_repeats_desc: 'Allow reusing words in the same match',
      setting_language: 'Dictionary language',
      setting_language_desc: 'Word list & prompt strings',
      opt_lang_en: 'English',
      opt_lang_de: 'German',
      setting_places: 'Place names',
      setting_places_desc: 'Allow countries, cities & regions',
      setting_names: 'First names',
      setting_names_desc: 'Allow common first names',
      setting_auto_diff: 'Automatic difficulty',
      setting_auto_diff_desc: 'Match average skill of queued players',
      setting_diff: 'Difficulty',
      setting_diff_desc: 'Target string difficulty (1–10)',
      setting_diff_auto_desc: 'Auto-matched to queued players ({val})',
      setting_max_len: 'Max string length',
      setting_max_len_desc: 'Prompt length (2 or 3 letters)',
      opt_len_2: '2 letters',
      opt_len_3: '3 letters',
      setting_passes: 'Passes after explosion',
      setting_passes_desc: 'Times a string carries over after a fail',
      opt_pass_0: '0 (Never)',
      opt_pass_1: '1 pass',
      opt_pass_2: '2 passes',
      opt_pass_3: '3 passes',
      opt_pass_5: '5 passes',
      opt_pass_inf: 'Unlimited',
      setting_spec_chat: 'Spectator chat',
      setting_spec_chat_desc: 'Allow spectators to chat mid-round',
      btn_save_settings: 'Save settings',

      // Invite Modal
      invite_title: 'Invite friends',
      invite_desc: 'Share the code or link below to play together.',
      invite_code_label: 'ROOM CODE',
      invite_code_hint: 'Enter this code on the home screen',
      btn_copy: 'Copy',
      btn_whatsapp: 'WhatsApp',
      btn_share_native: 'Share...',
      share_whatsapp_text: 'Join my Bomb Party room:\n{url}',
      share_native_title: 'Bomb Party [{code}]',
      share_native_text: 'Join my Bomb Party room {code}',

      // Victory & Toasts
      victory_title: 'WINNER',
      victory_won: '{name} won!',
      confirm_leave_room: 'Leave this room?',
      toast_sso_error: 'Sign-in failed. Please try again.',
      toast_link_copied: 'Room link copied',
      toast_settings_saved: 'Settings saved',
      toast_disconnected: 'Connection lost — reconnecting...',
      toast_reconnected: 'Reconnected',
      toast_kicked_default: 'Removed from room by admin.',
      toast_closed_default: 'Room was closed by admin.',
      toast_duplicate_default: 'Already connected in another tab or device.',
      toast_room_not_found: 'Room "{code}" does not exist.',
      toast_enter_valid_code: 'Enter a 4-character room code.',
      nav_private_title: 'Private room (join by code or link)',
      toast_alphabet_done: '{name} finished the alphabet (+1 ❤️)',
      toast_word_rejected_penalty: '"{word}" — invalid (-1s)',
      toast_word_rejected: '"{word}" — {reason}',
      toast_kaboom_eliminated: '{name} exploded — eliminated!',
      toast_kaboom_lives: '{name} exploded ({lives} ❤️ left)',
      lang_name_en: 'English',
      lang_name_de: 'German',
      lang_tooltip: 'Dictionary: {lang}',

      // Validator rejection reasons
      reason_empty: 'empty word',
      reason_short: 'too short',
      reason_no_letters: 'missing letters',
      reason_used: 'already used',
      reason_not_in_dict: 'not in dictionary'
    },

    de: {
      // Nav & Header
      nav_title: 'BOMB PARTY',
      nav_room_badge_title: 'Klicken zum Kopieren oder Teilen',
      nav_admin_title: 'Admin-Bereich',
      nav_share_title: 'Freunde einladen',
      nav_roster_title: 'Spieler im Raum',
      nav_audio_title: 'Ton ein/aus',
      nav_settings_host_title: 'Raum-Einstellungen',
      nav_settings_rules_title: 'Spielregeln',
      nav_chat_title: 'Raum-Chat',
      nav_leave_title: 'Raum verlassen',
      nav_more_title: 'Mehr',
      nav_lang_title: 'Sprache: Deutsch (klicken für Englisch)',
      menu_share: 'Freunde einladen',
      menu_settings_host: 'Raum-Einstellungen',
      menu_settings_rules: 'Spielregeln',
      menu_sound_on: 'Ton: Ein',
      menu_sound_muted: 'Ton: Aus',
      menu_admin: 'Admin',
      menu_leave: 'Raum verlassen',

      // Home View
      card_character: 'Charakter',
      avatar_click_hint: 'Avatar anpassen',
      label_nickname: 'Spitzname',
      placeholder_nickname: 'Dein Name...',
      auth_guest: 'Gast',
      auth_login_sso: 'Mit SSO anmelden',
      auth_login_authentik: 'Anmelden',
      auth_connected_as: 'Angemeldet als',
      auth_logout: 'Abmelden',
      btn_customize_char: 'Charakter anpassen',
      card_play: 'Spielen',
      solo_lang_title: 'Trainingssprache',
      btn_solo_training: 'Solo-Training',
      btn_solo_starting: 'Starte {lang}...',
      btn_create_room: 'Raum erstellen',
      vis_public: 'Öffentlich',
      vis_private: 'Privat',
      or_join_by_code: 'oder mit Code beitreten',
      placeholder_code: 'CODE',
      btn_join_room: 'Beitreten',
      card_public_lobbies: 'Öffentliche Lobbys',
      btn_refresh_lobbies_title: 'Aktualisieren',
      loading_lobbies: 'Lobbys werden geladen...',
      empty_lobbies: 'Gerade keine öffentlichen Räume offen.',
      room_host: 'Host:',
      room_diff: 'Schw.:',
      room_diff_auto: 'Auto {val}',
      room_player_one: '{n} Spieler',
      room_player_many: '{n} Spieler',
      room_status_playing: 'Im Spiel',
      room_status_waiting: 'Wartend',

      // Arena & Controls
      waiting_next_turn: 'Warte auf nächsten Zug...',
      lobby_players_title: 'Lobby',
      queued_short: '{queued}/{total} bereit',
      queued_long: '{queued} / {total} bereit für die nächste Runde',
      btn_queue: 'Nächste Runde mitspielen',
      btn_queued: 'Bereit (klicken zum Abbrechen)',
      btn_queued_next: 'Bereit für nächste Runde (Abbrechen)',
      btn_solo_start: 'Solo-Training starten',
      btn_solo_queued: 'Startet... (Abbrechen)',
      btn_lobby_share: 'Einladen',
      btn_lobby_share_title: 'Freunde einladen',
      countdown_starts_in: 'Startet in',
      word_placeholder_default: 'Wort eingeben...',
      word_placeholder_prompt: 'Wort mit "{prompt}"...',
      btn_submit_word: 'Senden',
      btn_solo_stop: 'Training beenden',
      turn_your_turn: "Du bist dran — '{prompt}'",
      turn_waiting_for: '{name} ist dran',
      turn_spectating_active: "Zuschauen — {name} ('{prompt}')",
      turn_eliminated_spectating: 'Ausgeschieden — melde dich für die nächste Runde an',
      turn_spectating_progress: 'Runde läuft — melde dich für die nächste Runde an',
      solo_finished_hint: 'Training beendet: {count} Wörter gelöst.',
      solo_finished_toast: 'Training beendet ({count} Wörter)',
      wins_one: '1 Sieg',
      wins_many: '{n} Siege',
      you_suffix: '(du)',
      chip_queued_title: 'Bereit',
      chip_waiting_title: 'Wartend',

      // Roster & Chat Drawers
      roster_title: 'Spieler',
      roster_active: 'Online',
      roster_away: 'Abwesend',
      roster_reconnecting: 'Verbindet neu...',
      roster_status_queued: 'Bereit',
      roster_status_waiting: 'Wartend',
      chat_title: 'Chat',
      chat_placeholder: 'Nachricht...',
      chat_send: 'Senden',

      // Join Prompt Modal
      join_modal_title: 'Raum beitreten',
      join_modal_subtitle: 'Wähle einen Namen und Charakter.',
      btn_randomize: 'Zufällig',
      btn_customize: 'Anpassen',
      join_sso_prompt: 'Hast du ein Konto?',
      join_sso_link: 'Mit SSO anmelden',
      btn_cancel: 'Abbrechen',
      btn_join_game: 'Beitreten',

      // Avatar Modal
      avatar_modal_title: 'Charakter anpassen',
      label_body_shape: 'Form',
      label_color: 'Farbe',
      label_face: 'Ausdruck',
      btn_save_char: 'Speichern',

      // Settings / Match Rules Modal
      settings_host_title: 'Raum-Einstellungen',
      settings_rules_title: 'Spielregeln',
      settings_readonly_hint: 'Nur Ansicht — nur der Host kann Regeln ändern',
      setting_public: 'Öffentliche Lobby',
      setting_public_desc: 'Raum in der öffentlichen Liste anzeigen',
      setting_lives: 'Startleben',
      setting_lives_desc: 'Herzen zu Rundenbeginn',
      setting_turn_time: 'Zugzeit',
      setting_turn_time_desc: 'Anfangssekunden pro Zug',
      opt_5s: '5s (Hyper)',
      opt_6s: '6s (Schnell)',
      opt_15s: '15s (Standard)',
      opt_30s: '30s (Entspannt)',
      opt_40s: '40s (Locker)',
      setting_decay: 'Beschleunigung',
      setting_decay_desc: 'Wie viel kürzer jeder Zug wird',
      opt_decay_0: '0% (Aus)',
      opt_decay_2: '2% (Mild)',
      opt_decay_3: '3% (Normal)',
      opt_decay_5: '5% (Schnell)',
      opt_decay_8: '8% (Extrem)',
      setting_penalty: 'Zeitstrafe',
      setting_penalty_desc: '-1s bei ungültigen Wörtern',
      setting_repeats: 'Wiederholungen',
      setting_repeats_desc: 'Gleiche Wörter pro Runde erlauben',
      setting_language: 'Wörterbuch-Sprache',
      setting_language_desc: 'Wörterbuch & Silben',
      opt_lang_en: 'Englisch',
      opt_lang_de: 'Deutsch',
      setting_places: 'Ortsnamen',
      setting_places_desc: 'Länder, Städte & Regionen erlauben',
      setting_names: 'Vornamen',
      setting_names_desc: 'Bekannte Vornamen erlauben',
      setting_auto_diff: 'Automatische Schwierigkeit',
      setting_auto_diff_desc: 'An Durchschnitt der Spieler anpassen',
      setting_diff: 'Schwierigkeit',
      setting_diff_desc: 'Ziel-Schwierigkeit (1–10)',
      setting_diff_auto_desc: 'Automatisch nach Spielern ({val})',
      setting_max_len: 'Max. Länge',
      setting_max_len_desc: 'Buchstabenfolge (2 oder 3 Zeichen)',
      opt_len_2: '2 Zeichen',
      opt_len_3: '3 Zeichen',
      setting_passes: 'Weitergeben bei Explosion',
      setting_passes_desc: 'Wie oft eine Folge übernommen wird',
      opt_pass_0: '0 (Nie)',
      opt_pass_1: '1×',
      opt_pass_2: '2×',
      opt_pass_3: '3×',
      opt_pass_5: '5×',
      opt_pass_inf: 'Unbegrenzt',
      setting_spec_chat: 'Zuschauer-Chat',
      setting_spec_chat_desc: 'Zuschauern Chat im Spiel erlauben',
      btn_save_settings: 'Speichern',

      // Invite Modal
      invite_title: 'Freunde einladen',
      invite_desc: 'Teile den Code oder Link zum Mitspielen.',
      invite_code_label: 'RAUMCODE',
      invite_code_hint: 'Code auf der Startseite eingeben',
      btn_copy: 'Kopieren',
      btn_whatsapp: 'WhatsApp',
      btn_share_native: 'Teilen...',
      share_whatsapp_text: 'Spiel Bomb Party mit mir:\n{url}',
      share_native_title: 'Bomb Party [{code}]',
      share_native_text: 'Komm in meinen Bomb Party Raum {code}',

      // Victory & Toasts
      victory_title: 'GEWINNER',
      victory_won: '{name} hat gewonnen!',
      confirm_leave_room: 'Diesen Raum verlassen?',
      toast_sso_error: 'Anmeldung fehlgeschlagen. Bitte erneut versuchen.',
      toast_link_copied: 'Raumlink kopiert',
      toast_settings_saved: 'Einstellungen gespeichert',
      toast_disconnected: 'Verbindung verloren — verbinde neu...',
      toast_reconnected: 'Wieder verbunden',
      toast_kicked_default: 'Von einem Admin entfernt.',
      toast_closed_default: 'Raum wurde von einem Admin geschlossen.',
      toast_duplicate_default: 'Bereits in einem anderen Tab oder Gerät verbunden.',
      toast_room_not_found: 'Raum „{code}“ existiert nicht.',
      toast_enter_valid_code: 'Bitte 4-stelligen Raumcode eingeben.',
      nav_private_title: 'Privater Raum (Beitritt per Code oder Link)',
      toast_alphabet_done: '{name} hat das Alphabet geschafft (+1 ❤️)',
      toast_word_rejected_penalty: '„{word}“ — ungültig (-1s)',
      toast_word_rejected: '„{word}“ — {reason}',
      toast_kaboom_eliminated: '{name} explodiert — ausgeschieden!',
      toast_kaboom_lives: '{name} explodiert ({lives} ❤️ übrig)',
      lang_name_en: 'Englisch',
      lang_name_de: 'Deutsch',
      lang_tooltip: 'Wörterbuch: {lang}',

      // Validator rejection reasons
      reason_empty: 'leeres Wort',
      reason_short: 'zu kurz',
      reason_no_letters: 'Buchstaben fehlen',
      reason_used: 'bereits verwendet',
      reason_not_in_dict: 'nicht im Wörterbuch'
    }
  };

  const REASON_MAP = {
    'Empty word': 'reason_empty',
    'Word too short': 'reason_short',
    'Does not contain letters': 'reason_no_letters',
    'Already used this game': 'reason_used',
    'Not in dictionary': 'reason_not_in_dict'
  };

  function detectInitialLanguage() {
    const saved = localStorage.getItem('bomb_ui_lang');
    if (saved === 'de' || saved === 'en') return saved;
    const langs = (Array.isArray(navigator.languages) && navigator.languages.length > 0)
      ? navigator.languages
      : [navigator.language || navigator.userLanguage || 'en'];
    for (const l of langs) {
      if (String(l).toLowerCase().startsWith('de')) return 'de';
    }
    return 'en';
  }

  let currentLang = detectInitialLanguage();
  document.documentElement.lang = currentLang;

  function t(key, vars = null) {
    const dict = TRANSLATIONS[currentLang] || TRANSLATIONS.en;
    let str = dict[key] !== undefined ? dict[key] : (TRANSLATIONS.en[key] !== undefined ? TRANSLATIONS.en[key] : key);
    if (vars) {
      for (const [k, v] of Object.entries(vars)) {
        str = str.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
      }
    }
    return str;
  }

  function tReason(reason) {
    const key = REASON_MAP[reason];
    return key ? t(key) : reason;
  }

  function applyTranslations() {
    document.documentElement.lang = currentLang;
    document.querySelectorAll('[data-i18n]').forEach(el => {
      const key = el.getAttribute('data-i18n');
      if (key) el.textContent = t(key);
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
      const key = el.getAttribute('data-i18n-placeholder');
      if (key) el.setAttribute('placeholder', t(key));
    });
    document.querySelectorAll('[data-i18n-title]').forEach(el => {
      const key = el.getAttribute('data-i18n-title');
      if (key) el.setAttribute('title', t(key));
    });
  }

  function setLang(lang) {
    currentLang = lang === 'de' ? 'de' : 'en';
    localStorage.setItem('bomb_ui_lang', currentLang);
    applyTranslations();
  }

  window.I18N = {
    get lang() { return currentLang; },
    t,
    tReason,
    setLang,
    applyTranslations
  };
})();
