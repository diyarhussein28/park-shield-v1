"""Episode 2 „Zugeparkt“: timeline, voice track, music bed and sound effects.

Places the ElevenLabs voice lines in voice/*.mp3 at the times below and writes out/final.wav and
out/timeline.json (see ../mixlib.py). „Erledigt!“ and the narrator are the same takes as in episode 1.
Run: python3 mix.py   (needs numpy and ffmpeg on PATH)
"""

import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from mixlib import build, buzz, chirp, ding, engine, steps, tap, thump, tone, whoosh  # noqa: E402

DURATION = 32.1

# (file, speaker, start s, subtitle)
LINES = [
    ("l01", "lena", 0.6, "Nicht dein Ernst … ich muss um neun da sein!"),
    ("l02", "lena", 4.7, "Na super."),
    ("l03", "lena", 8.7, "Einfach antippen …"),
    ("l04", "lena", 11.1, "… zum Glück gibt’s ParkShield."),
    ("m05", "max", 15.6, "Oh – sorry, sorry!"),
    ("m06", "max", 22.4, "Tut mir leid – bin schon weg!"),
    ("l07", "lena", 26.1, "Erledigt!"),
    ("s08", "sprecher", 27.9, "ParkShield. Erreichbar – ohne deine Nummer zu teilen."),
]
# scene cuts: (start, scene id)
CUTS = [
    (0.0, "street"),
    (6.9, "sticker"),
    (8.3, "nfc"),
    (10.6, "scanInsert"),
    (14.4, "bakery"),
    (18.0, "appInsert"),
    (19.6, "webInsert"),
    (21.0, "back"),
    (27.6, "end"),
]
EVENTS = {
    "lenaStop": 0.9,
    "glint": 7.3,
    "nfcRead": 9.3,
    "tapSend": 13.2,
    "buzz": 14.9,
    "tapCome": 19.0,
    "replyShown": 19.8,
    "maxStop": 22.2,
    "doorClose": 25.0,
    "driveOff": 25.3,
}


def sfx(put, ev):
    for t in steps(0.0, ev["lenaStop"], 0.3):
        put(tap() * 0.6, t)
    put(tone(2637, 0.6, 0.001, 0.12, (1,)) * 0.15, ev["glint"])
    put(chirp(), ev["nfcRead"], 1.0)
    put(tap(), ev["tapSend"])
    put(whoosh(0.35), ev["tapSend"] + 0.05, 0.45)
    put(buzz(1.3), ev["buzz"], 0.9)
    put(ding(), ev["buzz"] + 1.4, 0.8)
    put(tap(), ev["tapCome"])
    put(ding(), ev["replyShown"], 0.7)
    for t in steps(21.05, ev["maxStop"], 0.2):
        put(tap() * 0.8, t)
    put(thump(), ev["doorClose"], 0.9)
    put(engine(1.7), ev["driveOff"] - 0.1, 1.0)
    put(tone(2637, 0.6, 0.001, 0.12, (1,)) * 0.15, 26.4)  # wink sparkle


build(HERE, LINES, CUTS, EVENTS, DURATION, "folge2-zugeparkt.mp4", sfx)
