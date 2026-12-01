"""Episode 1 „Licht an“: timeline, voice track, music bed and sound effects.

Reads the ElevenLabs voice lines in voice/*.mp3, places them at the times below, and writes
out/final.wav (voices + synthesized music + sound effects) and out/timeline.json (line times,
cut times, events and the loudness per video frame for each speaker, which drives the mouths).
Everything except the voices is synthesized here (numpy), so there are no third-party sounds.

Run: python3 mix.py   (needs numpy and ffmpeg on PATH)
"""

import json
import subprocess
import wave
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
OUT = HERE / "out"
SR = 48000
FPS = 30
DURATION = 31.8
rng = np.random.default_rng(7)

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
SPEAKER_NAME = {"lena": "Lena", "max": "Max", "nachbar": "Nachbar", "sprecher": "Sprecher"}


def decode(p: Path) -> np.ndarray:
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(p), "-f", "s16le", "-ac", "1", "-ar", str(SR), "-"],
        check=True,
        capture_output=True,
    ).stdout
    return np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0


def trim(x: np.ndarray) -> np.ndarray:
    loud = np.flatnonzero(np.abs(x) > 0.012)
    if loud.size == 0:
        return x
    return x[max(0, loud[0] - int(0.02 * SR)) : min(x.size, loud[-1] + int(0.08 * SR))]


def env(n, attack, decay):
    t = np.arange(n) / SR
    return np.minimum(1, t / max(attack, 1e-4)) * np.exp(-t / decay)


def tone(freq, dur, attack=0.005, decay=0.3, harmonics=(1, 0.3, 0.1)):
    n = int(dur * SR)
    t = np.arange(n) / SR
    return sum(a * np.sin(2 * np.pi * freq * (i + 1) * t) for i, a in enumerate(harmonics)) * env(n, attack, decay)


def noise(dur, decay, lp=1):
    n = int(dur * SR)
    x = rng.standard_normal(n)
    if lp > 1:
        x = np.convolve(x, np.ones(lp) / lp, mode="same")
    return x * env(n, 0.002, decay)


def whoosh(dur=0.45):
    n = int(dur * SR)
    x = rng.standard_normal(n)
    k = np.linspace(40, 4, n).astype(int)
    c = np.cumsum(np.insert(x, 0, 0))
    idx = np.arange(n)
    a = np.maximum(0, idx - k)
    out = (c[idx + 1] - c[a]) / (idx + 1 - a)
    return out * np.sin(np.pi * np.linspace(0, 1, n)) ** 2 * 0.9


def buzz(dur=1.2):
    n = int(dur * SR)
    t = np.arange(n) / SR
    gate = ((t % 0.4) < 0.25).astype(float)
    return np.sin(2 * np.pi * 160 * t) * np.sign(np.sin(2 * np.pi * 40 * t)) * gate * 0.22


def ding():
    a = tone(1318.5, 1.2, 0.002, 0.35, (1, 0.25, 0.05))
    b = tone(1975.5, 1.2, 0.002, 0.3, (1, 0.2))
    out = np.zeros(int(1.4 * SR))
    out[: a.size] += a * 0.32
    off = int(0.11 * SR)
    out[off : off + b.size] += b * 0.28
    return out


def click():
    return noise(0.05, 0.004, 2) * 0.5 + tone(220, 0.05, 0.001, 0.01) * 0.3


def tap():
    return noise(0.04, 0.008, 3) * 0.35 + tone(1800, 0.04, 0.001, 0.01) * 0.15


def creak(dur=0.5):
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = 300 + 120 * np.sin(2 * np.pi * 3 * t)
    s = np.sign(np.sin(2 * np.pi * np.cumsum(f) / SR)) * (np.sin(2 * np.pi * 23 * t) > 0.3)
    return np.convolve(s, np.ones(8) / 8, mode="same") * np.sin(np.pi * t / dur) * 0.08


def steps(t0, t1, rate=0.3):
    out = []
    t = t0
    while t < t1:
        out.append(t)
        t += rate
    return out


def music(total, end_at):
    """Light ukulele-ish plucks + soft bass, 104 bpm, F – C – Dm – Bb."""
    beat = 60 / 104
    n = int(total * SR)
    out = np.zeros(n + SR * 2)
    chords = [(349.2, 440.0, 523.3), (261.6, 329.6, 392.0), (293.7, 349.2, 440.0), (233.1, 293.7, 349.2)]
    bass = [87.3, 65.4, 73.4, 58.3]
    t, bar = 0.0, 0
    while t < total:
        ch = chords[bar % 4]
        for b in range(8):
            start = int((t + b * beat / 2) * SR)
            if start >= n:
                break
            f = ch[(b * 2) % 3] * (2 if b % 4 == 3 else 1)
            s = tone(f, 0.5, 0.003, 0.16, (1, 0.5, 0.2)) * 0.05
            out[start : start + s.size] += s
            if b in (0, 4):
                k = tone(bass[bar % 4], beat * 1.4, 0.006, 0.3, (1, 0.5)) * 0.12
                out[start : start + k.size] += k
        t += 4 * beat
        bar += 1
    out = out[:n]
    tt = np.arange(n) / SR
    return out * np.clip(tt / 1.0, 0, 1) * np.clip((total - tt) / 1.4, 0, 1) * (1 + 0.6 * np.clip((tt - end_at) / 0.8, 0, 1))


def main():
    OUT.mkdir(exist_ok=True)
    n = int(DURATION * SR)
    voice = np.zeros(n)
    frames = int(np.ceil(DURATION * FPS))
    per = SR // FPS
    levels = {k: np.zeros(frames) for k in SPEAKER_NAME}
    lines = []
    for fid, who, at, text in LINES:
        x = trim(decode(HERE / "voice" / f"{fid}.mp3"))
        i = int(at * SR)
        voice[i : i + x.size] += x
        lines.append({"id": fid, "who": who, "name": SPEAKER_NAME[who], "t0": at, "t1": round(at + x.size / SR, 3), "text": text})
        f0 = i // per
        nf = x.size // per
        rms = np.sqrt((x[: nf * per].reshape(nf, per) ** 2).mean(axis=1))
        levels[who][f0 : f0 + nf] = np.maximum(levels[who][f0 : f0 + nf], rms[: max(0, min(nf, frames - f0))])
    for k, v in levels.items():
        v = np.convolve(v, [0.25, 0.5, 0.25], mode="same")
        ref = np.percentile(v[v > 0.005], 85) if (v > 0.005).any() else 1
        levels[k] = np.clip(v / (ref + 1e-6), 0, 1)

    mix = np.zeros(n + SR * 2)

    def put(sound, at, gain=1.0):
        i = int(max(0, at) * SR)
        j = min(mix.size, i + sound.size)
        mix[i:j] += sound[: j - i] * gain

    end_at = CUTS[-1][0]
    bed = music(DURATION, end_at)
    venv = np.convolve(np.abs(voice), np.ones(int(0.25 * SR)) / int(0.25 * SR), mode="same")
    mix[:n] += bed * (1 - 0.6 * np.clip(venv / 0.04, 0, 1))
    for at, _ in CUTS[1:]:
        put(whoosh(0.4), at - 0.2, 0.35)
    for t in steps(0.0, EVENTS["lenaStop"], 0.28):
        put(tap() * 0.6, t)
    put(creak(), EVENTS["windowOpen"], 1.0)
    put(buzz(1.3), EVENTS["buzz"], 0.9)
    put(ding(), EVENTS["buzz"] + 1.4, 0.8)
    put(tap(), EVENTS["tapCome"])
    put(ding(), EVENTS["replyShown"], 0.7)
    for t in steps(21.7, 23.0, 0.22):
        put(tap() * 0.8, t)
    put(click(), EVENTS["lightsOff"], 1.2)
    put(tone(2637, 0.6, 0.001, 0.12, (1,)) * 0.15, 25.5)  # wink sparkle
    mix[:n] += voice
    mix = mix[:n]
    peak = float(np.max(np.abs(mix)))
    if peak > 0.98:
        mix *= 0.98 / peak
    with wave.open(str(OUT / "final.wav"), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((mix * 32767).astype(np.int16).tobytes())
    timeline = {
        "fps": FPS,
        "duration": DURATION,
        "lines": lines,
        "cuts": [{"t": t, "scene": s} for t, s in CUTS],
        "events": EVENTS,
        "levels": {k: [round(float(x), 3) for x in v] for k, v in levels.items()},
    }
    (OUT / "timeline.json").write_text(json.dumps(timeline, ensure_ascii=False), encoding="utf-8")
    print(f"final.wav {DURATION}s, peak {peak:.2f}")
    for ln in lines:
        print(f"  {ln['t0']:5.2f}-{ln['t1']:5.2f} {ln['name']:8} {ln['text']}")


main()
