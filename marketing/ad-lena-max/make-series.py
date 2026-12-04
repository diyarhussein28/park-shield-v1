"""Writes mix.py, scene.html and .gitignore of the series episodes 2–6 (ep9 … ep13) from one config.

The owner's storyboards „ParkShield Advertising Episodes“ (Stadion, Batterie, Abschleppen, Kratzer). Each
episode: three Kling 2.5 Turbo shots started from the storyboard panels (ref/), the real scan page and app
screen (scanner-screen.js), one OmniHuman 1.5 lip-sync shot and the end card. Episode 1 („Zugeparkt“) is
ep7-real. Run after the clips' frames exist (out/frames/cN): python3 make-series.py, then python3 mix.py and
node ../render-episode.mjs in each episode folder.
"""

import json
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent

EPISODES = {
    "ep9-stadion": {
        "title": "Folge 2 – Fenster offen im Stadion",
        "output": "folge2-stadion-fenster.mp4",
        "duration": 29.6,
        "voices": "narrator „Lukas German“, Alex „Jonas Falk“, Mia „Merle“",
        "lines": [
            ("s01", "sprecher", 0.4, "Spieltag. Alex parkt – und das Fenster bleibt einen Spalt offen."),
            ("s02", "sprecher", 5.9, "Dann kommt der Regen."),
            ("w03", "mia", 8.0, "Oh nein, sein Fenster ist offen!"),
            ("s04", "sprecher", 11.0, "Aufkleber scannen, „Fenster offen“ antippen, senden. Ohne App, ohne Nummer."),
            ("s05", "sprecher", 18.6, "Alex bekommt die Warnung sofort in der App."),
            ("m06", "alex", 21.8, "Du hast meinen Tag gerettet. Danke!"),
            ("s07", "sprecher", 24.8, "ParkShield. Kleine Geste. Großer Schutz."),
        ],
        "cuts": [(0.0, "c1"), (5.2, "c2"), (7.8, "c3"), (10.8, "scanInsert"), (18.4, "appInsert"), (21.8, "c4"), (24.4, "end")],
        "events": {"tapTile": 13.4, "tapSend": 14.3, "buzz": 18.4, "tapCome": 20.6},
        "clips": {
            "c1": (9 / 16, 0.5, "Spieltag."),
            "c2": (4 / 5, 0.5, "Fenster offen – und es regnet."),
            "c3": (4 / 5, 0.5, "Mia sieht es."),
            "c4": (1, 0.5, "Tag gerettet."),
        },
        "scan": {"tile": 2, "sub": "Mias Handy · Demo-Fahrzeug"},
        "app": {"title": "Fenster offen", "icon": "window", "time": "18:42", "sub": "Alex' Handy · Demo-Konto"},
        "rain": (5.0, 17.0),
    },
    "ep10-batterie": {
        "title": "Folge 3 – Licht an, Batterie gerettet",
        "output": "folge3-batterie-licht.mp4",
        "duration": 29.4,
        "voices": "narrator „Lukas German“, Thomas „Hans“, Sara „Emily“",
        "lines": [
            ("s01", "sprecher", 0.6, "Thomas parkt – und das Licht bleibt an."),
            ("w02", "sara", 4.4, "Die Scheinwerfer sind ja noch an!"),
            ("s03", "sprecher", 7.0, "Einfach das Handy an den Aufkleber halten – per NFC oder QR-Code."),
            ("s04", "sprecher", 12.4, "„Licht brennt noch“ antippen, senden. Ohne App, ohne Nummer."),
            ("s05", "sprecher", 19.1, "Thomas wird sofort informiert."),
            ("m06", "thomas", 21.3, "Gut, dass Sie das gesehen haben! Vielen Dank."),
            ("s07", "sprecher", 24.6, "ParkShield. Ein Tipp kann deinen Tag retten."),
        ],
        "cuts": [(0.0, "c1"), (3.8, "c2"), (6.8, "c3"), (12.2, "scanInsert"), (18.9, "appInsert"), (21.3, "c4"), (24.2, "end")],
        "events": {"tapTile": 14.0, "tapSend": 15.0, "buzz": 18.9, "tapCome": 20.4},
        "clips": {
            "c1": (4 / 5, 0.5, "Licht vergessen."),
            "c2": (4 / 5, 0.5, "Sara bemerkt es."),
            "c3": (4 / 5, 0.5, "NFC oder QR-Code."),
            "c4": (1, 0.5, "Batterie gerettet."),
        },
        "scan": {"tile": 1, "sub": "Saras Handy · Demo-Fahrzeug"},
        "app": {"title": "Licht brennt noch", "icon": "light", "time": "17:05", "sub": "Thomas' Handy · Demo-Konto"},
        "rain": None,
    },
    "ep11-abschleppen": {
        "title": "Folge 4 – Abschleppen droht",
        "output": "folge4-abschleppen.mp4",
        "duration": 29.4,
        "voices": "narrator „Lukas German“, Karim „Luca“, Julia „Simona“",
        "lines": [
            ("s01", "sprecher", 0.5, "Julia muss schnell in die Klinik – und parkt in der Abschleppzone."),
            ("s02", "sprecher", 4.8, "Kurz darauf: Der Abschleppwagen ist da."),
            ("k03", "karim", 8.4, "Ich kann der Fahrerin Bescheid geben."),
            ("s04", "sprecher", 11.1, "„Abschleppen droht“ antippen, senden. Ohne App, ohne Nummer."),
            ("s05", "sprecher", 16.7, "Julia ist sofort informiert."),
            ("j06", "julia", 19.1, "Danke für die Warnung! Ich fahre sofort weg."),
            ("s07", "sprecher", 23.1, "ParkShield. Eine kleine Nachricht. Ein großer Unterschied."),
        ],
        "cuts": [(0.0, "c1"), (4.6, "c2"), (8.1, "c3"), (10.9, "scanInsert"), (16.5, "appInsert"), (19.1, "c4"), (22.8, "end")],
        "events": {"tapTile": 12.4, "tapSend": 13.4, "buzz": 16.5, "tapCome": 18.0},
        "clips": {
            "c1": (4 / 5, 0.5, "Nur kurz in die Klinik."),
            "c2": (4 / 5, 0.5, "Der Abschleppwagen ist da."),
            "c3": (4 / 5, 0.5, "Karim gibt Bescheid."),
            "c4": (1, 0.5, "Rechtzeitig informiert."),
        },
        "scan": {"tile": 5, "sub": "Karims Handy · Demo-Fahrzeug"},
        "app": {"title": "Abschleppen droht", "icon": "tow", "time": "10:17", "sub": "Julias Handy · Demo-Konto"},
        "rain": None,
    },
    "ep12-kratzer": {
        "title": "Folge 5 – Kratzer auf dem Parkplatz",
        "output": "folge5-kratzer.mp4",
        "duration": 28.8,
        "voices": "narrator „Lukas German“, Daniel „Daniel“, Claudia „Sabine“",
        "lines": [
            ("s01", "sprecher", 0.5, "Ein Kratzer – und der Verursacher fährt einfach weiter."),
            ("d02", "daniel", 4.7, "Schau mal, Emma – das sagen wir dem Besitzer."),
            ("d03", "daniel", 6.9, "Zum Glück hat das Auto ParkShield."),
            ("s04", "sprecher", 10.8, "„Parkschaden entdeckt“ antippen, senden. Ohne App, ohne Nummer."),
            ("s05", "sprecher", 16.3, "Claudia erfährt es sofort – noch beim Einkaufen."),
            ("c06", "claudia", 20.0, "Danke, dass Sie mir Bescheid gesagt haben!"),
            ("s07", "sprecher", 23.1, "ParkShield. Auch wenn du nicht da bist, denkt jemand an dich."),
        ],
        "cuts": [(0.0, "c1"), (4.4, "c2"), (8.9, "c3"), (10.6, "scanInsert"), (16.1, "appInsert"), (20.0, "c4"), (22.8, "end")],
        "events": {"tapTile": 12.2, "tapSend": 13.2, "buzz": 16.1, "tapCome": 18.6},
        "clips": {
            "c1": (4 / 5, 0.5, "Ein Kratzer – und weg."),
            "c2": (4 / 5, 0.5, "Daniel und Emma sehen es."),
            "c3": (4 / 5, 0.5, "Scannen."),
            "c4": (1088 / 1920, 0.5, "Sofort Bescheid."),
        },
        "scan": {"tile": 3, "sub": "Daniels Handy · Demo-Fahrzeug"},
        "app": {"title": "Parkschaden entdeckt", "icon": "car", "time": "11:38", "sub": "Claudias Handy · Demo-Konto"},
        "rain": None,
    },
    "ep13-alarm": {
        "title": "Folge 6 – Alarmanlage in der Altstadt",
        "output": "folge6-alarmanlage.mp4",
        "duration": 28.8,
        "voices": "narrator „Lukas German“, Jonas „Felix“, Leonie „Paula“",
        "lines": [
            ("s01", "sprecher", 0.4, "Jonas trifft Freunde zum Abendessen. Sein Auto parkt direkt vor der Tür."),
            ("l02", "leonie", 5.6, "Die Alarmanlage geht schon ewig – und keiner kommt?"),
            ("s03", "sprecher", 9.0, "Aufkleber scannen, „Alarmanlage ausgelöst“ antippen, senden. Ohne App, ohne Nummer."),
            ("s04", "sprecher", 16.6, "Jonas bekommt die Warnung sofort – mitten im Restaurant."),
            ("j05", "jonas", 20.4, "Danke dir! Da drinnen hätte ich das nie gehört."),
            ("s06", "sprecher", 24.2, "ParkShield. Wenn dein Auto Alarm schlägt, weißt du es sofort."),
        ],
        "cuts": [(0.0, "c1"), (5.0, "c2"), (8.6, "c3"), (10.8, "scanInsert"), (16.4, "appInsert"), (20.4, "c4"), (23.8, "end")],
        "events": {"tapTile": 12.2, "tapSend": 13.1, "buzz": 16.4, "tapCome": 19.0},
        "clips": {
            "c1": (4 / 5, 0.5, "Abendessen mit Freunden."),
            "c2": (4 / 5, 0.5, "Die Alarmanlage geht los."),
            "c3": (4 / 5, 0.5, "Leonie gibt Bescheid."),
            "c4": (1, 0.5, "Gerade noch rechtzeitig."),
        },
        "scan": {"tile": 4, "sub": "Leonies Handy · Demo-Fahrzeug"},
        "app": {"title": "Alarmanlage ausgelöst", "icon": "bell", "time": "20:14", "sub": "Jonas' Handy · Demo-Konto"},
        "rain": None,
        "alarm": [(5.0, 3.9, 0.8), (8.7, 8.0, 0.3)],
    },
}

MIX = '''"""{title} (series episode, realistic, talking): timeline, voices, music and sound effects.

Generated by ../make-series.py (edit the config there). Voices: {voices}. Run: python3 mix.py
"""

import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from mixlib import build, buzz, car_alarm, ding, rain, tap, tone  # noqa: E402

DURATION = {duration}

# (file, speaker, start s, subtitle); the talking line starts exactly with its lip-synced clip c4
LINES = {lines}
CUTS = {cuts}
EVENTS = {events}


def sfx(put, ev):
{rain}    put(tap(), ev["tapTile"])
    put(tap(), ev["tapSend"])
    put(ding(), ev["tapSend"] + 0.25, 0.7)
    put(buzz(1.0), ev["buzz"], 0.8)
    put(tap(), ev["tapCome"])
    put(ding(), ev["tapCome"] + 0.3, 0.6)
    put(tone(2637, 0.6, 0.001, 0.12, (1,)) * 0.15, CUTS[-1][0] + 0.9)


if __name__ == "__main__":
    build(HERE, LINES, CUTS, EVENTS, DURATION, "{output}", sfx)
'''


def pylist(items):
    return "[\n" + "".join(f"    {json.dumps(list(x), ensure_ascii=False)[1:-1].join('()')},\n" for x in items) + "]"


def main(names):
    template = (HERE / "ep8-regen" / "scene.html").read_text(encoding="utf-8")
    for name, c in EPISODES.items():
        if names and name not in names:
            continue
        d = HERE / name
        frames = {k: len(list((d / "out" / "frames" / k).glob("*.jpg"))) for k in c["clips"]}
        rain = f"    put(rain({c['rain'][1]}) * 0.5, {c['rain'][0]}, 1.0)\n" if c["rain"] else ""
        for start, dur, vol in c.get("alarm", []):
            rain += f"    put(car_alarm({dur}) * {vol}, {start}, 1.0)\n"
        (d / "mix.py").write_text(
            MIX.format(
                title=c["title"],
                voices=c["voices"],
                duration=c["duration"],
                lines=pylist(c["lines"]),
                cuts=pylist(c["cuts"]),
                events=json.dumps(c["events"]),
                rain=rain,
                output=c["output"],
            ),
            encoding="utf-8",
        )
        scan_t0 = next(t for t, s in c["cuts"] if s == "scanInsert")
        app_t0 = next(t for t, s in c["cuts"] if s == "appInsert")
        clip_js = "\n".join(
            f"        {k}: ['{k}', {a:.4f}, {cx}, {json.dumps(cap, ensure_ascii=False)}]," for k, (a, cx, cap) in c["clips"].items()
        )
        sc, ap = c["scan"], c["app"]
        html = template.replace("<title>Folge 8 – Fenster offen im Regen (real)</title>", f"<title>{c['title']}</title>")
        html = html.replace(
            "// Episode 7 „Zugeparkt“ (realistic).", f"// {c['title']} (series, realistic; generated by ../make-series.py)."
        )
        html = html.replace("const FRAMES = { c1: 211, c2: 176, c3: 211, c5: 148, c6: 124, c7: 143 };", f"const FRAMES = {json.dumps(frames)};")
        start = html.index("        c1: ['c1'")
        end = html.index("      };", start)
        html = html[:start] + clip_js + "\n" + html[end:]
        scan_old = html[html.index("        scanInsert: (t) =>") : html.index("        end: (t) => sEnd(t),")]
        scan_new = f"""        scanInsert: (t) =>
          scanTileInsert(t, {{
            tile: {sc['tile']},
            vehicle: 'Mein Auto',
            tapTile: EV.tapTile - {scan_t0},
            tapSend: EV.tapSend - {scan_t0},
            sub: {json.dumps(sc['sub'], ensure_ascii=False)},
            cap: 'Scannen. Antippen. Senden.',
          }}),
        appInsert: (t) =>
          alertReplyInsert(t, {{
            title: {json.dumps(ap['title'], ensure_ascii=False)},
            icon: '{ap['icon']}',
            vehicle: 'Mein Auto',
            time: '{ap['time']}',
            tap: EV.tapCome - {app_t0},
            sub: {json.dumps(ap['sub'], ensure_ascii=False)},
            cap: 'Antwort mit einem Tipp.',
          }}),
"""
        html = html.replace(scan_old, scan_new)
        (d / "scene.html").write_text(html, encoding="utf-8")
        (d / ".gitignore").write_text("out/stills/\nout/final.wav\nout/frames/\nclips/\n__pycache__/\n", encoding="utf-8")
        print(name, frames)
    # the repository's formatter (CI checks it)
    subprocess.run(["npx", "-y", "prettier@3.9.10", "--write", *[f"{n}/scene.html" for n in (names or EPISODES)]], cwd=HERE, check=True)


if __name__ == "__main__":
    main(sys.argv[1:])
