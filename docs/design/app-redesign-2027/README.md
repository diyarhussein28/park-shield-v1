# App redesign 2027 — canvas sources

The source of the Claude Design canvas „ParkShield App – Redesign 2027“ (2026-12-19), kept here so builders can read
the exact layouts and German copy of every frame. Design: `docs/superpowers/specs/2026-12-19-app-redesign-2027-design.md`.

- `canvas.json` — the frames, their titles („1.1 Willkommen“ …), positions and the Arabic notes per row.
- `*.dc.html` — one file per frame (390 × 844 phone, Konto 390 × 1080). The markup is HTML with the shared classes in
  `ps.css`; read it as a precise spec of spacing, sizes, colours and copy, not as code to port.
- `ps.css` — the shared look: colours, type sizes, radii, buttons, cards, rows, chips, tab bar, demo bar, coach card.

## Images

The frames reference uploaded canvas assets as `/_blob/<id>`. The same images, resized to 1050 px wide, are in
`images/`:

| `/_blob/…` id (prefix) | File | Made with | Used in frames |
| --- | --- | --- | --- |
| `cc6d357f` | `images/hero-car.jpg` | Gemini (Nano Banana 3) | 1.1, 3.1, 3.2, 4.1, 4.6, 4.7, 5.1, 7.1 — **regenerate unbranded before shipping** |
| `c7420628` | `images/headlights-on.jpg` | Gemini | 4.3, 7.4, 7.5, finder photo thumbnails |
| `6aeb06f2` | `images/owner-walking.jpg` | Gemini | 1.3 |
| `2b5310a7` | `images/nfc-tap.jpg` | Gemini, real sticker as reference | 1.2 |
| `ab5372bb` | `images/sticker-apply.jpg` | Gemini, real sticker as reference | 3.5 |
| `7cd5bab1` | `images/sticker-envelope.jpg` | Gemini, real sticker as reference | 3.3, 5.4 |
| `99ba6cf2` | `images/sticker-80x80.png` | `layoutStockSticker({format:'80x80'})` + `renderSvg` | 2.1, 4.7, 5.2, 5.3, 7.2 |

Ids not in the table (`49c43ccb`, `c77900a0`, `d3363d68`, `59189061`, `501a33f1`, `5e9f8562`) are earlier drafts that
no frame uses any more.
