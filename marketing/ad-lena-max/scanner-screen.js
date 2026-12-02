// The ParkShield scan page (apps/web/lib/scanner) redrawn as SVG for the phone inserts of the ads, in German,
// with the page's own texts (packages/i18n `scanner`, alert type labels from the schema). Not a screenshot: no
// real vehicle, no real code. Needs art.js (C, INK, shield) and episode.js (ease, back, caption) loaded first.
/* global C, INK, shield, ease, back, caption */
(function () {
  const W = 536;
  const H = 1060;
  const BLUE = '#2747c9';
  const TXT = '#0f172a';
  const MUTED = '#475569';
  const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const txt = (x, y, s, size, o = {}) =>
    `<text x="${x}" y="${y}" font-size="${size}" font-weight="${o.w || 500}" fill="${o.c || TXT}"${o.a ? ` text-anchor="${o.a}"` : ''}>${esc(s)}</text>`;

  function statusBar() {
    let s = txt(34, 30, '18:42', 19, { w: 700 });
    s += `<g fill="${TXT}">${[0, 1, 2, 3].map((i) => `<rect x="${420 + i * 8}" y="${26 - i * 4}" width="5" height="${6 + i * 4}" rx="1"/>`).join('')}</g>`;
    s += `<rect x="462" y="14" width="34" height="16" rx="4" fill="none" stroke="${TXT}" stroke-width="2"/><rect x="465" y="17" width="22" height="10" rx="2" fill="${TXT}"/>`;
    return s;
  }
  function header() {
    let s = `<g transform="translate(40 76)">${shield(0, 0, 0.42, BLUE)}</g>`;
    s += txt(64, 88, 'ParkShield', 27, { w: 800, c: BLUE });
    s += `<rect x="404" y="58" width="112" height="44" rx="12" fill="#fff" stroke="#cbd5e1" stroke-width="2"/>`;
    s += `<path d="M404 70 a12 12 0 0 1 12 -12 h44 v44 h-44 a12 12 0 0 1 -12 -12z" fill="${BLUE}"/>`;
    s +=
      txt(432, 87, 'DE', 18, { w: 800, c: '#fff', a: 'middle' }) +
      txt(488, 87, 'EN', 18, { w: 800, c: TXT, a: 'middle' });
    return s;
  }
  // small icons in the tiles
  const icon = {
    car: (c) =>
      `<g fill="none" stroke="${c}" stroke-width="3" stroke-linejoin="round"><path d="M-14 4 l3 -9 h22 l3 9 v6 h-28z"/><circle cx="-8" cy="11" r="3"/><circle cx="8" cy="11" r="3"/></g>`,
    light: (c) =>
      `<g fill="none" stroke="${c}" stroke-width="3" stroke-linecap="round"><path d="M-4 -10 a10 10 0 0 0 0 20 z"/><path d="M4 -7 h10 M4 0 h10 M4 7 h10"/></g>`,
    window: (c) =>
      `<g fill="none" stroke="${c}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><rect x="-11" y="-12" width="22" height="24" rx="3"/><path d="M0 -6 v10 M-4 0 l4 4 l4 -4"/></g>`,
    bell: (c) =>
      `<g fill="none" stroke="${c}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M-9 6 v-6 a9 9 0 0 1 18 0 v6 l3 3 h-24z"/><path d="M-3 12 a3 3 0 0 0 6 0"/></g>`,
    tow: (c) =>
      `<g fill="none" stroke="${c}" stroke-width="3" stroke-linejoin="round"><path d="M-12 6 l3 -8 h14 l3 8 v5 h-20z"/><path d="M8 -2 l8 -10"/><circle cx="-6" cy="12" r="2.5"/><circle cx="4" cy="12" r="2.5"/></g>`,
  };
  const TILES = [
    ['car', ['Fahrzeug versperrt', 'Ausfahrt'], true],
    ['light', ['Licht brennt noch'], false],
    ['window', ['Fenster /', 'Schiebedach offen'], false],
    ['car', ['Beschädigung /', 'Parkschaden entdeckt'], true],
    ['bell', ['Alarmanlage', 'ausgelöst'], false],
    ['tow', ['Abschleppen droht'], true],
  ];
  // opt: { vehicle, selected (tile index), send: 'show' | 'press' (the „Warnung senden“ button) }
  function chooseView(pressCustom, opt = {}) {
    let s = header();
    s += txt(20, 170, 'Was ist los?', 36, { w: 800 });
    [
      'Ein Tipp genügt. Der Fahrer wird sofort',
      'benachrichtigt. Niemand sieht Ihre oder',
      'seine Nummer.',
    ].forEach((l, i) => (s += txt(20, 206 + i * 25, l, 18, { c: MUTED })));
    s += `<rect x="20" y="276" width="496" height="54" rx="14" fill="#fff" stroke="#e2e8f0" stroke-width="2"/><g transform="translate(52 302)">${icon.car(BLUE)}</g>`;
    s += txt(82, 310, `„${opt.vehicle || 'Kombi'}“`, 20, { w: 800 });
    s += txt(20, 362, 'Kurze Notiz (freiwillig)', 17, { w: 700 });
    s += `<rect x="20" y="374" width="496" height="52" rx="14" fill="#fff" stroke="#64748b" stroke-width="2"/>`;
    s += txt(52, 407, 'z. B. „Blauer Golf, Parkplatz A“', 18, { c: '#64748b' });
    TILES.forEach(([ic, lines, urgent], i) => {
      const x = 20 + (i % 2) * 256;
      const y = 444 + Math.floor(i / 2) * 156;
      const sel = opt.selected === i;
      s += `<rect x="${x}" y="${y}" width="240" height="144" rx="18" fill="${sel ? '#eef2ff' : urgent ? '#fbf1f1' : '#fff'}" stroke="${sel ? BLUE : urgent ? '#f2a7a7' : '#e2e8f0'}" stroke-width="${sel ? 5 : 2.5}"/>`;
      if (sel)
        s += `<circle cx="${x + 214}" cy="${y + 26}" r="14" fill="${BLUE}"/><path d="M${x + 207} ${y + 26} l5 5 l9 -9" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`;
      s += `<circle cx="${x + 120}" cy="${y + 42}" r="25" fill="${urgent ? '#f9dede' : '#eef2fb'}"/><g transform="translate(${x + 120} ${y + 42})">${icon[ic](urgent ? '#b91c1c' : BLUE)}</g>`;
      lines.forEach(
        (l, k) =>
          (s += txt(x + 120, y + 96 + k * 24 - (lines.length - 1) * 8, l, l.length > 18 ? 17 : 19, {
            w: 800,
            a: 'middle',
          })),
      );
    });
    const by = 920;
    if (opt.send) {
      const pr = opt.send === 'press';
      s += `<g transform="translate(0 ${pr ? 3 : 0})"><rect x="20" y="${by}" width="496" height="76" rx="18" fill="${pr ? '#1e3a8a' : BLUE}"/>`;
      s += txt(268, by + 48, 'Warnung senden', 24, { w: 800, c: '#fff', a: 'middle' }) + '</g>';
      return s;
    }
    s += `<g transform="translate(0 ${pressCustom ? 3 : 0})"><rect x="20" y="${by}" width="496" height="116" rx="20" fill="${pressCustom ? '#1e3a8a' : BLUE}"/>`;
    s += `<rect x="40" y="${by + 26}" width="64" height="64" rx="16" fill="#ffffff" opacity="0.18"/><g transform="translate(72 ${by + 58})" fill="none" stroke="#fff" stroke-width="3"><path d="M-14 -11 h28 v18 h-18 l-7 6 v-6 h-3z"/><path d="M-8 -4 h16 M-8 2 h10"/></g><circle cx="88" cy="${by + 42}" r="5" fill="${C.yellow}"/>`;
    s += txt(124, by + 50, 'Eigene Nachricht', 24, { w: 800, c: '#fff' });
    s += txt(124, by + 78, 'Beschreiben Sie das Problem in', 17, { c: '#dbe4ff' });
    s += txt(124, by + 100, 'eigenen Worten', 17, { c: '#dbe4ff' });
    s += `<path d="M482 ${by + 46} l10 12 l-10 12" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/></g>`;
    return s;
  }
  function wrapLines(text, max) {
    const out = [];
    let line = '';
    for (const w of text.split(' ')) {
      if ((line + ' ' + w).trim().length > max && line) {
        out.push(line);
        line = w;
      } else line = (line + ' ' + w).trim();
    }
    if (line) out.push(line);
    return out;
  }
  function customView(typed, caret, pressSend) {
    let s = header();
    s +=
      `<path d="M28 140 l-8 8 l8 8" fill="none" stroke="${BLUE}" stroke-width="3" stroke-linecap="round"/>` +
      txt(40, 154, 'Zurück', 18, { w: 700, c: BLUE });
    s += txt(20, 212, 'Eigene Nachricht', 34, { w: 800 });
    s += txt(20, 262, 'Ihre Nachricht', 18, { w: 700 });
    s += `<rect x="20" y="276" width="496" height="170" rx="14" fill="#fff" stroke="${BLUE}" stroke-width="3"/>`;
    const lines = wrapLines(typed, 34);
    lines.forEach((l, i) => (s += txt(40, 314 + i * 30, l, 22)));
    if (caret) {
      const last = lines[lines.length - 1] || '';
      const cx = 40 + last.length * 11.3;
      const cy = 314 + Math.max(0, lines.length - 1) * 30;
      s += `<rect x="${cx + 2}" y="${cy - 20}" width="2.5" height="26" fill="${BLUE}"/>`;
    }
    s += txt(516, 474, `${typed.length} von 280 Zeichen`, 15, { c: '#64748b', a: 'end' });
    s += txt(20, 508, 'Höchstens 280 Zeichen. Bitte keine Telefonnummern,', 15, { c: MUTED });
    s += txt(20, 530, 'E-Mail-Adressen, Links oder Beleidigungen.', 15, { c: MUTED });
    s += `<g transform="translate(0 ${pressSend ? 3 : 0})"><rect x="20" y="560" width="496" height="68" rx="16" fill="${pressSend ? '#1e3a8a' : BLUE}"/>`;
    s += txt(268, 602, 'Nachricht senden', 22, { w: 800, c: '#fff', a: 'middle' }) + '</g>';
    return s;
  }
  // steps: number of done steps (1 = Gesendet, 2 = Zugestellt, 3 = Bestätigt)
  function statusView(steps, headline, sub) {
    let s = header();
    s += txt(20, 180, 'Status Ihrer Warnung', 32, { w: 800 });
    s += `<rect x="20" y="206" width="496" height="${sub ? 104 : 80}" rx="18" fill="${steps >= 3 ? '#ecfdf5' : '#eef2fb'}" stroke="${steps >= 3 ? '#6ee7b7' : '#c7d2fe'}" stroke-width="2"/>`;
    s += txt(44, 254, headline, 22, { w: 800, c: steps >= 3 ? '#065f46' : TXT });
    if (sub) s += txt(44, 286, sub, 17, { c: MUTED });
    ['Gesendet', 'Zugestellt', 'Bestätigt'].forEach((l, i) => {
      const y = 360 + i * 64;
      const done = i < steps;
      s += `<circle cx="44" cy="${y}" r="18" fill="${done ? '#16a34a' : '#fff'}" stroke="${done ? '#16a34a' : '#cbd5e1'}" stroke-width="3"/>`;
      if (done)
        s += `<path d="M35 ${y} l6 6 l12 -12" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>`;
      if (i < 2)
        s += `<rect x="42.5" y="${y + 20}" width="3" height="24" fill="${i < steps - 1 ? '#16a34a' : '#e2e8f0'}"/>`;
      s += txt(78, y + 7, l, 20, { w: done ? 800 : 500, c: done ? TXT : '#94a3b8' });
    });
    return s;
  }
  // phone frame with a screen (same frame as art.js bigPhone)
  function phone(screen, sub, scroll = 0) {
    return `<g transform="translate(540 980)">
      <rect x="-300" y="-620" width="600" height="1180" rx="80" fill="#111827" stroke="${INK}" stroke-width="10"/>
      <clipPath id="scr"><rect x="-268" y="-540" width="${W}" height="${H}" rx="40"/></clipPath>
      <g clip-path="url(#scr)"><rect x="-268" y="-540" width="${W}" height="${H}" fill="#f4f6fb"/>
        <g transform="translate(-268 -540)"><g transform="translate(0 ${-scroll})">${screen}</g><rect width="${W}" height="44" fill="#f4f6fb"/>${statusBar()}</g></g>
      <rect x="-90" y="-596" width="180" height="40" rx="20" fill="#000"/>
      ${sub ? `<text x="0" y="530" text-anchor="middle" font-size="28" font-weight="700" fill="#94a3b8">${esc(sub)}</text>` : ''}
    </g>`;
  }
  // a finger tap at screen coordinates
  function tapAt(x, y, k) {
    if (k <= 0 || k >= 1) return '';
    const X = 272 + x;
    const Y = 440 + y;
    return `<circle cx="${X}" cy="${Y}" r="${24 + 70 * k}" fill="none" stroke="${C.yellow}" stroke-width="9" opacity="${1 - k}"/><circle cx="${X}" cy="${Y}" r="22" fill="${C.yellow}" opacity="${0.6 * (1 - k)}"/>`;
  }
  function frame(t, screen, sub, cap, extra = '', scroll = 0) {
    let s = `<rect width="1080" height="1920" fill="#dbeafe"/><circle cx="540" cy="900" r="700" fill="#bfdbfe"/>`;
    const p = back(t / 0.45);
    s += `<g transform="translate(0 ${400 * (1 - p)})">${phone(screen, sub, scroll)}${extra}</g>`;
    s += caption(cap, ease((t - 0.3) / 0.3));
    return s;
  }

  /**
   * Lena's scan: the page, „Eigene Nachricht“, typing the message, „Nachricht senden“, then the status.
   * o: { message, tapCustom, typeFrom, typeTo, tapSend, sub, cap }   (times in the insert's local time)
   */
  window.scanCustomInsert = (t, o) => {
    let screen;
    let extra = '';
    let scroll = 0;
    if (t < o.tapCustom + 0.25) {
      // scroll down so the „Eigene Nachricht“ button sits above the subtitles before it is tapped
      scroll = 340 * ease((t - 0.3) / Math.max(0.2, o.tapCustom - 0.4));
      screen = chooseView(t > o.tapCustom && t < o.tapCustom + 0.2);
      extra = tapAt(268, 978 - scroll, (t - o.tapCustom) / 0.5);
    } else if (t < o.tapSend + 0.25) {
      const n = Math.round(
        o.message.length * Math.max(0, Math.min(1, (t - o.typeFrom) / (o.typeTo - o.typeFrom))),
      );
      const pressing = t > o.tapSend && t < o.tapSend + 0.2;
      screen = customView(o.message.slice(0, n), t < o.tapSend && (t * 2.5) % 1 < 0.6, pressing);
      extra = tapAt(268, 594, (t - o.tapSend) / 0.5);
    } else {
      const delivered = t > o.tapSend + 0.7;
      screen = statusView(
        delivered ? 2 : 1,
        delivered ? 'Fahrzeughalter wurde benachrichtigt.' : 'Ihre Warnung wurde gesendet.',
        '',
      );
    }
    return frame(t, screen, o.sub, o.cap, extra, scroll);
  };

  // ---------- the owner's chat in the app (apps/mobile chat screen, German texts, quick replies from settings)
  const QUICK = [
    ['Ich bin in 2 Minuten am Fahrzeug.'],
    ['Ich komme sofort.', 'Ich kümmere mich darum.'],
    ['Vielen Dank für den Hinweis!'],
  ];
  const chipW = (q) => q.length * 10.2 + 36;
  function bubble(x, y, w, who, text, mine) {
    const lines = wrapLines(text, 30);
    const h = 44 + lines.length * 28;
    let s = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="22" fill="${mine ? BLUE : '#f5f7fa'}" stroke="${mine ? BLUE : '#e2e8f0'}" stroke-width="2"/>`;
    s += txt(x + 20, y + 28, who, 15, { c: mine ? '#dbe4ff' : '#64748b' });
    lines.forEach((l, i) => (s += txt(x + 20, y + 58 + i * 28, l, 21, { c: mine ? '#fff' : TXT })));
    return [s, h];
  }
  function chatView(message, reply, pressed) {
    let s = `<rect x="20" y="60" width="128" height="50" rx="25" fill="#fff" stroke="#eef2f7" stroke-width="2"/>`;
    s +=
      `<path d="M46 75 l-10 10 l10 10" fill="none" stroke="${TXT}" stroke-width="3.5" stroke-linecap="round"/>` +
      txt(62, 93, 'Zurück', 20, { w: 500 });
    s += txt(268, 94, 'Chat', 22, { w: 800, a: 'middle' });
    const [b1, h1] = bubble(20, 140, 360, 'Absender · 18:42', message, false);
    s += b1;
    let y = 140 + h1 + 16;
    if (reply) {
      const [b2, h2] = bubble(196, y, 320, 'Sie · 18:43', reply, true);
      s += b2;
      y += h2 + 14;
      s += txt(516, y + 18, 'Gelesen', 16, { c: '#64748b', a: 'end' });
    }
    s += `<rect x="0" y="590" width="${W}" height="2" fill="#e5e7eb"/>`;
    QUICK.forEach((row, r) => {
      let x = 14;
      row.forEach((q) => {
        const w = chipW(q);
        const on = pressed === q;
        s += `<rect x="${x}" y="${606 + r * 62}" width="${w}" height="52" rx="26" fill="${on ? '#dbe4ff' : '#fff'}" stroke="${BLUE}" stroke-width="2.5"/>`;
        s += txt(x + 17, 638 + r * 62, q, 17, { w: 700, c: BLUE });
        x += w + 8;
      });
    });
    s +=
      `<rect x="14" y="800" width="508" height="54" rx="14" fill="#fff" stroke="#64748b" stroke-width="2.5"/>` +
      txt(32, 834, 'Nachricht …', 19, { c: '#64748b' });
    s += txt(14, 880, '0 / 500', 16, { c: '#64748b' });
    s +=
      `<rect x="14" y="894" width="508" height="58" rx="14" fill="#93a5e6"/>` +
      txt(268, 931, 'Senden', 20, { w: 800, c: '#fff', a: 'middle' });
    s +=
      `<rect x="14" y="964" width="508" height="58" rx="14" fill="#fff" stroke="${BLUE}" stroke-width="2.5"/>` +
      txt(268, 1001, 'Erledigt / Chat schließen', 20, { w: 800, c: BLUE, a: 'middle' });
    return s;
  }
  /** Max answers in the chat with the quick reply „Ich komme sofort.“ at o.tap (local time). */
  window.chatReplyInsert = (t, o) => {
    const reply = 'Ich komme sofort.';
    const pressed = t > o.tap && t < o.tap + 0.2 ? reply : null;
    const extra = tapAt(14 + chipW(reply) / 2, 694, (t - o.tap) / 0.5);
    return frame(
      t,
      chatView(o.message, t > o.tap + 0.15 ? reply : null, pressed),
      o.sub,
      o.cap,
      extra,
    );
  };

  /**
   * Scan with a preset problem: the page, scroll, tap a tile, „Warnung senden“, then the status.
   * o: { tile, vehicle, tapTile, tapSend, sub, cap }   (times in the insert's local time)
   */
  window.scanTileInsert = (t, o) => {
    let screen;
    let extra = '';
    const scroll = 300 * ease((t - 0.25) / Math.max(0.2, o.tapTile - 0.45));
    const tx = 20 + (o.tile % 2) * 256 + 120;
    const ty = 444 + Math.floor(o.tile / 2) * 156 + 72;
    if (t < o.tapSend + 0.25) {
      const picked = t > o.tapTile + 0.12;
      screen = chooseView(false, {
        vehicle: o.vehicle,
        selected: picked ? o.tile : -1,
        send: picked ? (t > o.tapSend && t < o.tapSend + 0.2 ? 'press' : 'show') : null,
      });
      extra =
        tapAt(tx, ty - scroll, (t - o.tapTile) / 0.5) +
        tapAt(268, 958 - scroll, (t - o.tapSend) / 0.5);
      return frame(t, screen, o.sub, o.cap, extra, scroll);
    }
    const delivered = t > o.tapSend + 0.7;
    screen = statusView(
      delivered ? 2 : 1,
      delivered ? 'Fahrzeughalter wurde benachrichtigt.' : 'Ihre Warnung wurde gesendet.',
      '',
    );
    return frame(t, screen, o.sub, o.cap);
  };

  // ---------- the owner's alert in the app (apps/mobile alert detail, German texts)
  function alertView(o, pressed, done) {
    let s = `<rect x="20" y="60" width="160" height="50" rx="25" fill="#fff" stroke="#eef2f7" stroke-width="2"/>`;
    s +=
      `<path d="M46 75 l-10 10 l10 10" fill="none" stroke="${TXT}" stroke-width="3.5" stroke-linecap="round"/>` +
      txt(62, 93, 'Warnungen', 20, { w: 500 });
    s += txt(20, 170, 'Warnung', 34, { w: 800 });
    s += `<rect x="20" y="196" width="496" height="190" rx="22" fill="#fff" stroke="#e2e8f0" stroke-width="2"/>`;
    s += `<circle cx="78" cy="262" r="34" fill="#eef2fb"/><g transform="translate(78 262) scale(1.4)">${icon[o.icon || 'light'](BLUE)}</g>`;
    s += txt(130, 254, o.title, 26, { w: 800 });
    s += txt(130, 286, `„${o.vehicle}“ · ${o.time} Uhr`, 18, { c: MUTED });
    s += txt(44, 350, 'Eine Person an Ihrem Fahrzeug meldet das.', 17, { c: MUTED });
    if (!done) {
      const pr = pressed;
      s += `<g transform="translate(0 ${pr ? 3 : 0})"><rect x="20" y="414" width="496" height="84" rx="20" fill="${pr ? '#1e3a8a' : BLUE}"/>`;
      s += txt(268, 466, 'Ich komme', 26, { w: 800, c: '#fff', a: 'middle' }) + '</g>';
      for (const [i, l] of ['In ca. 30 Min', 'Bin nicht in der Nähe'].entries()) {
        s += `<rect x="20" y="${516 + i * 76}" width="496" height="62" rx="16" fill="#fff" stroke="${BLUE}" stroke-width="2.5"/>`;
        s += txt(268, 556 + i * 76, l, 20, { w: 700, c: BLUE, a: 'middle' });
      }
    } else {
      s += `<rect x="20" y="414" width="496" height="130" rx="20" fill="#ecfdf5" stroke="#6ee7b7" stroke-width="2"/>`;
      s += `<circle cx="64" cy="458" r="18" fill="#16a34a"/><path d="M55 458 l6 6 l12 -12" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>`;
      s += txt(96, 465, 'Sie haben „Ich komme“ gesendet.', 20, { w: 800, c: '#065f46' });
      s += txt(96, 498, 'Die Person am Fahrzeug sieht das.', 18, { c: '#065f46' });
    }
    s += `<rect x="20" y="680" width="496" height="62" rx="16" fill="#fff" stroke="#e2e8f0" stroke-width="2"/>`;
    s += txt(268, 720, 'Rückfrage stellen / Chat öffnen', 19, { w: 700, c: TXT, a: 'middle' });
    return s;
  }
  /** The owner taps „Ich komme“ at o.tap (local time). o: { title, vehicle, time, tap, sub, cap } */
  window.alertReplyInsert = (t, o) => {
    const pressed = t > o.tap && t < o.tap + 0.2;
    const extra = tapAt(268, 456, (t - o.tap) / 0.5);
    return frame(t, alertView(o, pressed, t > o.tap + 0.25), o.sub, o.cap, extra);
  };
  /** The status after the owner tapped „Ich komme“. */
  window.scanReplyInsert = (t, o) =>
    frame(
      t,
      statusView(3, 'Der Fahrzeughalter ist unterwegs.', 'Bestätigt um 18:43'),
      o.sub,
      o.cap,
    );
})();
