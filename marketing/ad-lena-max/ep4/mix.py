"""Episode 4 „Bin gleich zurück“: timeline, voice track, music bed and sound effects.

Places the ElevenLabs voice lines in voice/*.mp3 at the times below and writes out/final.wav and
out/timeline.json (see ../mixlib.py). „Erledigt!“ and the closing narrator are the same takes as in episode 1.
Run: python3 mix.py   (needs numpy and ffmpeg on PATH)
"""

import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from mixlib import build, buzz, ding, engine, steps, tap, thump, tone  # noqa: E402

DURATION = 31.1

# (file, speaker, start s, subtitle)
LINES = [
    ("m01", "max", 0.5, "Nur ganz kurz einladen …"),
    ("m02", "max", 5.0, "… und Bescheid geben."),
    ("l03", "lena", 10.6, "Hm?"),
    ("l04", "lena", 13.4, "Okay – ich warte."),
    ("m05", "max", 19.6, "Bin schon da – danke fürs Warten!"),
    ("l06", "lena", 24.9, "Erledigt!"),
    ("s07", "sprecher", 26.9, "ParkShield. Erreichbar – ohne deine Nummer zu teilen."),
]
# scene cuts: (start, scene id)
CUTS = [
    (0.0, "load"),
    (4.6, "statusInsert"),
    (9.4, "lena"),
    (12.2, "scanInsert"),
    (16.2, "pushInsert"),
    (18.8, "back"),
    (26.6, "end"),
]
EVENTS = {
    "maxStop": 2.0,
    "boxIn": 2.8,
    "tapActivate": 7.6,
    "lenaStop": 10.3,
    "tapWait": 14.8,
    "buzz": 16.4,
    "tapCome": 17.9,
    "boxIn2": 22.6,
    "doorClose": 23.2,
    "driveOff": 23.5,
}


def sfx(put, ev):
    for t in steps(0.3, ev["maxStop"], 0.35):
        put(tap() * 0.6, t)
    put(thump(), ev["boxIn"], 0.6)
    put(tap(), ev["tapActivate"])
    put(ding(), ev["tapActivate"] + 0.3, 0.5)
    for t in steps(9.4, ev["lenaStop"], 0.3):
        put(tap() * 0.6, t)
    put(tap(), ev["tapWait"])
    put(buzz(1.0), ev["buzz"], 0.9)
    put(ding(), ev["buzz"] + 0.4, 0.7)
    put(tap(), ev["tapCome"])
    put(thump(), ev["boxIn2"], 0.6)
    put(thump(), ev["doorClose"], 0.9)
    put(engine(1.7), ev["driveOff"] - 0.1, 1.0)
    put(tone(2637, 0.6, 0.001, 0.12, (1,)) * 0.15, 25.2)  # sparkle


build(HERE, LINES, CUTS, EVENTS, DURATION, "folge4-bin-gleich-zurueck.mp4", sfx)
