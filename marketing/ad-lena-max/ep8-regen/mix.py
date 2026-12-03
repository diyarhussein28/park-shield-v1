"""Episode 8 „Fenster offen im Regen“ (realistic, talking): timeline, voices, music and sound effects.

Owner's idea „Rette dein Auto, bevor es zu spät ist“: Ben forgets his window and goes shopping, it starts
to rain, Mia sees the open window, scans the ParkShield sticker and taps „Fenster / Schiebedach offen“; Ben
gets the alert in the mall, comes back and thanks her. Keyframes: gemini-3-pro-image from the owner's
images (ref/); motion shots: Kling 2.5 Turbo; talking shots with lip-sync: OmniHuman 1.5 driven by the
voice lines below (all via ElevenLabs). Voices: narrator „Lukas German“, Ben „Kevin – Young & Optimistic“,
Mia „Simona – German calm social“. Run: python3 mix.py
"""

import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from mixlib import build, buzz, ding, rain, tap, tone  # noqa: E402

DURATION = 30.6

# (file, speaker, start s, subtitle); the talking lines start exactly with their lip-synced clips
LINES = [
    ("s01", "sprecher", 0.6, "Kurz shoppen – und das Fenster vergessen."),
    ("w02", "mia", 4.2, "Oh nein – das Fenster ist offen, und es regnet rein!"),
    ("s03", "sprecher", 8.6, "Zum Glück hat das Auto ParkShield. Scannen, antippen, senden."),
    ("m04", "ben", 15.0, "Was? Mein Fenster ist offen? Ich bin sofort da!"),
    ("m05", "ben", 20.6, "Danke! Sie haben mein Auto gerettet."),
    ("w06", "mia", 23.0, "Gern geschehen – zum Glück gibt's ParkShield!"),
    ("s07", "sprecher", 26.3, "ParkShield. Rette dein Auto – bevor es zu spät ist."),
]
CUTS = [
    (0.0, "c1"),
    (4.2, "c2"),
    (8.4, "c3"),
    (11.2, "scanInsert"),
    (15.0, "c5"),
    (18.2, "appInsert"),
    (20.6, "c6"),
    (23.0, "c7"),
    (26.0, "end"),
]
EVENTS = {
    "tapTile": 12.6,
    "tapSend": 13.3,
    "buzz": 14.6,
    "tapCome": 19.2,
}


def sfx(put, ev):
    put(rain(22.0) * 0.5, 3.2, 1.0)
    put(tap(), ev["tapTile"])
    put(tap(), ev["tapSend"])
    put(ding(), ev["tapSend"] + 0.25, 0.7)
    put(buzz(1.0), ev["buzz"], 0.8)
    put(tap(), ev["tapCome"])
    put(ding(), ev["tapCome"] + 0.3, 0.6)
    put(tone(2637, 0.6, 0.001, 0.12, (1,)) * 0.15, 25.4)


if __name__ == "__main__":
    build(HERE, LINES, CUTS, EVENTS, DURATION, "folge8-fenster-offen-regen.mp4", sfx)
