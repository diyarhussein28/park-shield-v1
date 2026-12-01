"""Episode 3 „Fenster offen“ (shows the photo feature): timeline, voice track, music bed and sound effects.

Places the ElevenLabs voice lines in voice/*.mp3 at the times below and writes out/final.wav and
out/timeline.json (see ../mixlib.py). „Erledigt!“ and the closing narrator are the same takes as in episode 1.
Run: python3 mix.py   (needs numpy and ffmpeg on PATH)
"""

import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from mixlib import build, buzz, ding, motor, rain, shutter, steps, tap, tone, whoosh  # noqa: E402

DURATION = 31.4

# (file, speaker, start s, subtitle)
LINES = [
    ("s01", "sprecher", 0.4, "Regen in drei, zwei …"),
    ("l02", "lena", 3.9, "Oh oh – das Fenster ist offen!"),
    ("l03", "lena", 9.2, "Mit Foto – dann weiß er sofort Bescheid."),
    ("m04", "max", 15.6, "Mist – das Fenster!"),
    ("m05", "max", 22.8, "Du hast mein Auto gerettet!"),
    ("l06", "lena", 25.1, "Erledigt!"),
    ("s07", "sprecher", 27.2, "ParkShield. Erreichbar – ohne deine Nummer zu teilen."),
]
# scene cuts: (start, scene id)
CUTS = [
    (0.0, "street"),
    (6.9, "sticker"),
    (8.6, "photoInsert"),
    (14.4, "office"),
    (18.2, "appInsert"),
    (20.4, "back"),
    (26.9, "end"),
]
EVENTS = {
    "rainStart": 3.0,
    "lenaStop": 3.8,
    "shutter": 11.0,
    "tapSend": 13.2,
    "buzz": 14.9,
    "tapCome": 19.6,
    "maxStop": 21.6,
    "windowUp": 22.0,
}


def sfx(put, ev):
    put(rain(ev["buzz"] - 0.5 - ev["rainStart"]), ev["rainStart"], 1.0)
    for t in steps(2.8, ev["lenaStop"], 0.3):
        put(tap() * 0.5, t)
    put(shutter(), ev["shutter"], 1.0)
    put(tap(), ev["tapSend"])
    put(whoosh(0.35), ev["tapSend"] + 0.05, 0.45)
    put(buzz(1.3), ev["buzz"], 0.9)
    put(ding(), ev["buzz"] + 1.4, 0.8)
    put(tap(), ev["tapCome"])
    put(rain(6.6, 0.3), 20.4, 1.0)
    for t in steps(20.45, ev["maxStop"], 0.2):
        put(tap() * 0.8, t)
    put(motor(0.5), ev["windowUp"], 1.0)
    put(tone(2637, 0.6, 0.001, 0.12, (1,)) * 0.15, 25.4)  # sparkle


build(HERE, LINES, CUTS, EVENTS, DURATION, "folge3-fenster-offen.mp4", sfx)
