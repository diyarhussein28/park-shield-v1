"""Episode 7 „Zugeparkt“, realistic: timeline, voice track, music bed and sound effects.

The owner's storyboard (two photorealistic characters, Jonas and Sophie) animated into real AI video
clips (Kling 2.5 Turbo via ElevenLabs, start frames in ref/), with the real scan page and app screens in
between. Voices: narrator „Lukas German“, Jonas „Daniel – Conversational“, Sophie „Emily – Natürlich &
Sympathisch“. Writes out/final.wav and out/timeline.json (see ../mixlib.py). Run: python3 mix.py
"""

import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from mixlib import build, buzz, ding, tap, tone  # noqa: E402

DURATION = 36.3

# (file, speaker, start s, subtitle)
LINES = [
    ("m01", "jonas", 0.8, "Na super. Zugeparkt – und ich muss los."),
    ("s02", "sprecher", 5.1, "Zum Glück: ParkShield. Einfach den Aufkleber scannen …"),
    ("s03", "sprecher", 9.6, "… Problem antippen, senden. Ganz ohne Nummer."),
    ("w04", "sophie", 14.4, "Oh! Ich blockiere jemanden – ich bin sofort da."),
    ("s05", "sprecher", 20.6, "Sofort informiert – und schon unterwegs."),
    ("w06", "sophie", 25.0, "Sorry! Und danke fürs Bescheidgeben!"),
    ("m07", "jonas", 27.2, "Kein Problem – gute Fahrt!"),
    ("s08", "sprecher", 31.7, "ParkShield. Dein Auto. Erreichbar. Ohne deine Nummer."),
]
# scene cuts: (start, scene id); c1 … c6 are the AI video clips
CUTS = [
    (0.0, "c1"),
    (4.8, "c2"),
    (9.4, "scanInsert"),
    (13.2, "c3"),
    (17.8, "appInsert"),
    (20.4, "c4"),
    (24.6, "c5"),
    (28.4, "c6"),
    (31.4, "end"),
]
EVENTS = {
    "tapTile": 10.7,
    "tapSend": 11.35,
    "buzz": 13.4,
    "tapCome": 19.0,
}


def sfx(put, ev):
    put(tap(), ev["tapTile"])
    put(tap(), ev["tapSend"])
    put(ding(), ev["tapSend"] + 0.25, 0.7)
    put(buzz(1.0), ev["buzz"], 0.8)
    put(tap(), ev["tapCome"])
    put(ding(), ev["tapCome"] + 0.3, 0.6)
    put(tone(2637, 0.6, 0.001, 0.12, (1,)) * 0.15, 28.6)


if __name__ == "__main__":
    build(HERE, LINES, CUTS, EVENTS, DURATION, "folge7-zugeparkt-real.mp4", sfx)
