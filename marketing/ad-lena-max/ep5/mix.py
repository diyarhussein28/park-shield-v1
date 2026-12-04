"""Episode 5 „Kofferraum offen“ (Christmas market): timeline, voice track, music bed and sound effects.

Script: script.md (the owner's 3D script; this is the 2D version in the style of episodes 1–4, owner's
choice 2026-12-01). Places the ElevenLabs voice lines in voice/*.mp3 and writes out/final.wav and
out/timeline.json (see ../mixlib.py). „Erledigt!“ is episode 1's take. Run: python3 mix.py
"""

import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from mixlib import (  # noqa: E402
    build,
    buzz,
    ding,
    sleigh_bells,
    slide_whistle,
    splash,
    steps,
    tap,
    thump,
    tone,
    whoosh,
)

DURATION = 34.3

# (file, speaker, start s, subtitle)
LINES = [
    ("s01", "sprecher", 0.3, "Weihnachtsmarkt. Kofferraum offen. Fahrer: weg."),
    ("l02", "lena", 4.5, "Oh nein … die ganzen Geschenke!"),
    ("l03", "lena", 7.7, "Na gut – ganz klassisch."),
    ("l04", "lena", 12.6, "Moment – ParkShield!"),
    ("l05", "lena", 15.0, "Antippen, auswählen, senden."),
    ("m06", "max", 19.4, "Mein Kofferraum?!"),
    ("m07", "max", 25.6, "Du hast Weihnachten gerettet!"),
    ("l08", "lena", 29.5, "Erledigt!"),
    ("s09", "sprecher", 31.4, "ParkShield. Frohe Weihnachten."),
]
# scene cuts: (start, scene id)
CUTS = [
    (0.0, "market"),
    (7.4, "note"),
    (10.0, "wind"),
    (12.4, "sticker"),
    (14.6, "scanInsert"),
    (18.4, "gluehwein"),
    (21.4, "appInsert"),
    (22.7, "webInsert"),
    (23.8, "back"),
    (31.1, "end"),
]
EVENTS = {
    "lenaIn": 3.4,
    "lenaStop": 4.3,
    "noteTucked": 9.3,
    "gust": 10.2,
    "noteLands": 11.3,
    "tapSend": 17.4,
    "buzz": 18.8,
    "tapCome": 22.2,
    "replyShown": 22.9,
    "maxStop": 25.0,
    "trunkClose": 25.2,
    "heart": 27.4,
}


def sfx(put, ev):
    put(sleigh_bells(7.2), 0.0, 1.0)
    for t in steps(ev["lenaIn"], ev["lenaStop"], 0.3):
        put(tap() * 0.5, t)
    put(whoosh(0.8), ev["gust"], 0.8)
    put(slide_whistle(0.9), ev["gust"] + 0.2, 1.0)
    put(splash(), ev["noteLands"], 1.0)
    put(tone(2637, 0.6, 0.001, 0.12, (1,)) * 0.15, 12.6)  # sparkle on the sticker
    put(tap(), ev["tapSend"])
    put(whoosh(0.35), ev["tapSend"] + 0.05, 0.45)
    put(buzz(1.3), ev["buzz"], 0.9)
    put(ding(), ev["buzz"] + 1.4, 0.8)
    put(tap(), ev["tapCome"])
    put(ding(), ev["replyShown"], 0.7)
    for t in steps(23.85, ev["maxStop"], 0.2):
        put(tap() * 0.8, t)
    put(thump(), ev["trunkClose"], 1.0)
    put(tone(2637, 0.6, 0.001, 0.12, (1,)) * 0.15, ev["heart"])
    put(sleigh_bells(3.0), 31.1, 1.2)


if __name__ == "__main__":
    build(HERE, LINES, CUTS, EVENTS, DURATION, "folge5-kofferraum-offen.mp4", sfx)
