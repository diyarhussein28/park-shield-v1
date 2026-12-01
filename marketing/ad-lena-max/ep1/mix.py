"""Episode 1 „Licht an“: timeline, voice track, music bed and sound effects.

Places the ElevenLabs voice lines in voice/*.mp3 at the times below and writes out/final.wav and
out/timeline.json (see ../mixlib.py). Run: python3 mix.py   (needs numpy and ffmpeg on PATH)
"""

import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from mixlib import build, buzz, click, creak, ding, steps, tap, tone  # noqa: E402

DURATION = 31.8

# (file, speaker, start s, subtitle)
LINES = [
    ("l01", "lena", 0.7, "Hey … das Licht ist ja noch an!"),
    ("l02", "lena", 3.3, "Hallo? Wem gehört das Auto?"),
    ("n03", "nachbar", 5.9, "Ruhe da unten!"),
    ("l04", "lena", 8.0, "Ah – ParkShield!"),
    ("l05", "lena", 10.2, "Scannen, auswählen, fertig."),
    ("m06", "max", 16.3, "Oh nein – mein Licht!"),
    ("m07", "max", 23.4, "Danke dir!"),
    ("l08", "lena", 25.75, "Erledigt!"),
    ("s09", "sprecher", 27.6, "ParkShield. Erreichbar – ohne deine Nummer zu teilen."),
]
# scene cuts: (start, scene id)
CUTS = [
    (0.0, "street"),
    (7.7, "sticker"),
    (12.85, "scanInsert"),
    (14.9, "biergarten"),
    (18.2, "appInsert"),
    (20.0, "webInsert"),
    (21.6, "back"),
    (27.3, "end"),
]
EVENTS = {
    "lenaStop": 0.6,
    "windowOpen": 5.3,
    "phoneIn": 9.4,
    "buzz": 15.6,
    "tapCome": 19.3,
    "replyShown": 20.2,
    "lightsOff": 23.2,
}


def sfx(put, ev):
    for t in steps(0.0, ev["lenaStop"], 0.28):
        put(tap() * 0.6, t)
    put(creak(), ev["windowOpen"], 1.0)
    put(buzz(1.3), ev["buzz"], 0.9)
    put(ding(), ev["buzz"] + 1.4, 0.8)
    put(tap(), ev["tapCome"])
    put(ding(), ev["replyShown"], 0.7)
    for t in steps(21.7, 23.0, 0.22):
        put(tap() * 0.8, t)
    put(click(), ev["lightsOff"], 1.2)
    put(tone(2637, 0.6, 0.001, 0.12, (1,)) * 0.15, 25.5)  # wink sparkle


build(HERE, LINES, CUTS, EVENTS, DURATION, "folge1-licht-an.mp4", sfx)
