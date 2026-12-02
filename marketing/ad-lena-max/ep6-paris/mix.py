"""Episode 6 „Licht an in Paris“ (3D): timeline, voice track, music bed and sound effects.

New cast: Noah (passer-by with a baguette) and Clara (the owner, at a café on the quai). Evening on a Seine
quai with the Eiffel Tower across the river; Clara's car still has its headlights on. Noah scans the
sticker and taps „Licht brennt noch“, Clara answers „Ich komme“ in the app and switches the lights off.
Voices: ElevenLabs (narrator „Lukas German“, Noah „Luca – Funny & Warm“, Clara „Merle – Fresh and
Natural“). Writes out/final.wav and out/timeline.json (see ../mixlib.py). Run: python3 mix.py
"""

import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from mixlib import build, buzz, chirp, ding, steps, tap, tone  # noqa: E402

DURATION = 33.0

# (file, speaker, start s, subtitle)
LINES = [
    ("s01", "sprecher", 0.4, "Paris am Abend. Das Auto steht – und das Licht brennt noch."),
    ("n02", "noah", 6.1, "Oh, die Scheinwerfer sind noch an. Morgen ist die Batterie leer!"),
    ("s03", "sprecher", 9.8, "Zum Glück hat es ParkShield."),
    ("s04", "sprecher", 12.0, "Scannen. Antippen. Senden."),
    ("c05", "clara", 16.6, "Mein Licht? Ach du Schreck – ich komme!"),
    ("c06", "clara", 24.3, "Merci! Sie haben meine Batterie gerettet."),
    ("n07", "noah", 26.8, "De rien!"),
    ("s08", "sprecher", 28.5, "ParkShield. Erreichbar – ohne deine Nummer zu teilen."),
]
# scene cuts: (start, scene id)
CUTS = [
    (0.0, "paris"),
    (5.6, "noah"),
    (9.6, "sticker"),
    (11.6, "scanInsert"),
    (15.4, "cafe"),
    (18.9, "appInsert"),
    (20.8, "webInsert"),
    (22.1, "back"),
    (28.2, "end"),
]
EVENTS = {
    "noahStop": 7.0,
    "tapTile": 12.9,
    "tapSend": 13.7,
    "buzz": 15.8,
    "tapCome": 19.9,
    "replyShown": 21.0,
    "lightsOff": 23.8,
    "thumb": 26.8,
}


def sfx(put, ev):
    for t in steps(5.6, ev["noahStop"], 0.32):
        put(tap() * 0.45, t)
    put(tap(), ev["tapTile"])
    put(tap(), ev["tapSend"])
    put(ding(), ev["tapSend"] + 0.25, 0.7)
    put(buzz(1.3), ev["buzz"], 0.9)
    put(tap(), ev["tapCome"])
    put(ding(), ev["replyShown"], 0.7)
    for t in steps(22.1, 23.5, 0.26):
        put(tap() * 0.5, t)
    put(chirp(), ev["lightsOff"], 0.8)
    put(tone(2637, 0.6, 0.001, 0.12, (1,)) * 0.15, ev["thumb"])


if __name__ == "__main__":
    build(HERE, LINES, CUTS, EVENTS, DURATION, "folge6-paris-licht-an.mp4", sfx)
