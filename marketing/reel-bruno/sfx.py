"""Mixes the final audio of the Bruno reel: voice + a quiet synthesized music bed + small sound effects.

Reads out/voice.wav and out/events.json (written by `node render.mjs --events`), writes out/final.wav.
Everything is synthesized here (numpy), so there are no third-party sound files to license.
"""

import json
import wave
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
OUT = HERE / "out"
SR = 48000
rng = np.random.default_rng(3)


def read_wav(p: Path) -> np.ndarray:
    with wave.open(str(p)) as w:
        assert w.getframerate() == SR and w.getnchannels() == 1
        return np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768.0


def env(n: int, attack: float, decay: float) -> np.ndarray:
    t = np.arange(n) / SR
    return np.minimum(1, t / max(attack, 1e-4)) * np.exp(-t / decay)


def tone(freq: float, dur: float, attack=0.005, decay=0.3, harmonics=(1, 0.3, 0.1)) -> np.ndarray:
    n = int(dur * SR)
    t = np.arange(n) / SR
    s = sum(a * np.sin(2 * np.pi * freq * (i + 1) * t) for i, a in enumerate(harmonics))
    return s * env(n, attack, decay)


def noise(dur: float, decay: float, lp: int = 1) -> np.ndarray:
    n = int(dur * SR)
    x = rng.standard_normal(n)
    if lp > 1:
        x = np.convolve(x, np.ones(lp) / lp, mode="same")
    return x * env(n, 0.002, decay)


def pop() -> np.ndarray:
    n = int(0.12 * SR)
    t = np.arange(n) / SR
    f = 900 * np.exp(-t * 25) + 300
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, 0.001, 0.035) * 0.5


def tap() -> np.ndarray:
    return noise(0.04, 0.008, 3) * 0.35 + tone(1800, 0.04, 0.001, 0.01) * 0.15


def whoosh(dur=0.45) -> np.ndarray:
    n = int(dur * SR)
    x = rng.standard_normal(n)
    # sweep a moving-average low-pass from dark to bright and back
    out = np.zeros(n)
    k = np.linspace(40, 4, n).astype(int)
    c = np.cumsum(np.insert(x, 0, 0))
    for i in range(n):
        a = max(0, i - k[i])
        out[i] = (c[i + 1] - c[a]) / (i + 1 - a)
    shape = np.sin(np.pi * np.linspace(0, 1, n)) ** 2
    return out * shape * 0.9


def ding() -> np.ndarray:
    a = tone(1318.5, 1.2, 0.002, 0.35, (1, 0.25, 0.05))
    b = tone(1975.5, 1.2, 0.002, 0.3, (1, 0.2))
    out = np.zeros(int(1.4 * SR))
    out[: a.size] += a * 0.35
    off = int(0.11 * SR)
    out[off : off + b.size] += b * 0.3
    return out


def click() -> np.ndarray:
    return noise(0.05, 0.004, 2) * 0.5 + tone(220, 0.05, 0.001, 0.01) * 0.3


def scribble(dur: float) -> np.ndarray:
    n = int(dur * SR)
    x = rng.standard_normal(n)
    x = x - np.convolve(x, np.ones(6) / 6, mode="same")  # high-pass-ish
    t = np.arange(n) / SR
    am = 0.55 + 0.45 * np.sin(2 * np.pi * 7 * t) ** 2
    return x * am * 0.06


def music(total: float, end_at: float) -> np.ndarray:
    """Soft electric-piano chords + a light pulse, 92 bpm, C – Am – F – G."""
    bpm = 92
    beat = 60 / bpm
    n = int(total * SR)
    out = np.zeros(n + SR * 2)
    chords = [(261.6, 329.6, 392.0), (220.0, 261.6, 329.6), (174.6, 220.0, 261.6), (196.0, 246.9, 293.7)]
    bass = [65.4, 55.0, 43.7, 49.0]
    t = 0.0
    bar = 0
    while t < total:
        ch = chords[bar % 4]
        for b in range(4):
            start = int((t + b * beat) * SR)
            if start >= n:
                break
            for f in ch:
                s = tone(f, beat * 1.6, 0.01, 0.55, (1, 0.18, 0.06)) * 0.05
                out[start : start + s.size] += s
            if b in (0, 2):
                k = tone(bass[bar % 4] * 2, beat * 1.2, 0.005, 0.25, (1, 0.4)) * 0.09
                out[start : start + k.size] += k
            h = noise(0.05, 0.012, 1) * 0.012
            off = start + int(beat * 0.5 * SR)
            out[off : off + h.size] += h
        t += 4 * beat
        bar += 1
    out = out[:n]
    tt = np.arange(n) / SR
    fade_in = np.clip(tt / 1.5, 0, 1)
    fade_out = np.clip((total - tt) / 1.6, 0, 1)
    swell = 1 + 0.7 * np.clip((tt - end_at) / 1.0, 0, 1)
    return out * fade_in * fade_out * swell


def main() -> None:
    voice = read_wav(OUT / "voice.wav")
    ev = json.loads((OUT / "events.json").read_text(encoding="utf-8"))
    n = voice.size
    total = n / SR
    mix = np.zeros(n + SR * 2)

    def put(sound: np.ndarray, at: float, gain=1.0):
        i = int(max(0, at) * SR)
        j = min(mix.size, i + sound.size)
        mix[i:j] += sound[: j - i] * gain

    # Music bed, ducked under the voice.
    bed = music(total, ev["end"])
    venv = np.convolve(np.abs(voice), np.ones(int(0.25 * SR)) / int(0.25 * SR), mode="same")
    duck = 1 - 0.55 * np.clip(venv / 0.05, 0, 1)
    mix[:n] += bed * duck

    for k in ("tagLight", "tagWin", "tagWho", "chip1", "chip2", "chip3", "camPill"):
        put(pop(), ev[k], 0.8)
    put(scribble(ev["pencilDrop"] - ev["pawWrite"]), ev["pawWrite"])
    put(tone(520, 0.25, 0.001, 0.06, (1, 0.5)) * 0.25, ev["pencilDrop"] + 0.35)  # pencil hits the ground
    put(tone(2637, 0.6, 0.001, 0.12, (1,)) * 0.18, ev["glint"])  # sparkle on the decal
    put(whoosh(0.5), ev["phoneIn"], 0.5)
    put(tap(), ev["tapLight"])
    put(tap(), ev["tapSend"])
    put(whoosh(0.35), ev["tapSend"] + 0.05, 0.45)
    put(tone(880, 0.3, 0.002, 0.08, (1, 0.2)) * 0.2, ev["sent"])
    put(ding(), ev["reply"])
    put(whoosh(0.45), ev["phoneOut"], 0.4)
    put(click(), ev["lightsOff"])
    put(whoosh(0.6), ev["end"], 0.35)

    mix[:n] += voice
    mix = mix[:n]
    peak = np.max(np.abs(mix))
    if peak > 0.98:
        mix *= 0.98 / peak
    with wave.open(str(OUT / "final.wav"), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((mix * 32767).astype(np.int16).tobytes())
    print(f"final.wav {total:.2f}s, peak {peak:.2f}")


main()
