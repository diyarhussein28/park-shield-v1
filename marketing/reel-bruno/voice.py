"""Voice track for the Bruno reel.

Speaks every segment of script.json with a German neural voice (edge-tts), joins them with the pauses
from the script into out/voice.wav and writes out/timeline.json: the start and end of every segment
and word, plus the loudness per video frame (drives Bruno's mouth).

Run with a Python that has edge-tts, imageio-ffmpeg and numpy (see README.md).
"""

import asyncio
import json
import subprocess
import wave
from pathlib import Path

import edge_tts
import imageio_ffmpeg
import numpy as np

HERE = Path(__file__).resolve().parent
OUT = HERE / "out"
RATE = 48000
FPS = 30
FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()


async def speak(text: str, cfg: dict, mp3: Path) -> list[dict]:
    """Writes the mp3 and returns the word boundaries (seconds, relative to the segment)."""
    comm = edge_tts.Communicate(
        text, cfg["voice"], rate=cfg["rate"], pitch=cfg["pitch"], boundary="WordBoundary"
    )
    words = []
    with mp3.open("wb") as f:
        async for chunk in comm.stream():
            if chunk["type"] == "audio":
                f.write(chunk["data"])
            elif chunk["type"] == "WordBoundary":
                start = chunk["offset"] / 1e7
                words.append({"w": chunk["text"], "t0": start, "t1": start + chunk["duration"] / 1e7})
    return words


def decode(mp3: Path) -> np.ndarray:
    raw = subprocess.run(
        [FFMPEG, "-v", "error", "-i", str(mp3), "-f", "s16le", "-ac", "1", "-ar", str(RATE), "-"],
        check=True,
        capture_output=True,
    ).stdout
    return np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0


def trim(samples: np.ndarray) -> tuple[np.ndarray, float]:
    """Cuts leading and trailing silence; returns the samples and the seconds cut at the start."""
    loud = np.flatnonzero(np.abs(samples) > 0.01)
    if loud.size == 0:
        return samples, 0.0
    a = max(0, loud[0] - int(0.02 * RATE))
    b = min(samples.size, loud[-1] + int(0.06 * RATE))
    return samples[a:b], a / RATE


async def main() -> None:
    cfg = json.loads((HERE / "script.json").read_text(encoding="utf-8"))
    (OUT / "voice").mkdir(parents=True, exist_ok=True)

    track = [np.zeros(int(cfg["leadIn"] * RATE), dtype=np.float32)]
    cursor = cfg["leadIn"]
    segments = []
    for seg in cfg["segments"]:
        mp3 = OUT / "voice" / f"{seg['id']}.mp3"
        words = await speak(seg["text"], cfg, mp3)
        samples, cut = trim(decode(mp3))
        dur = samples.size / RATE
        segments.append(
            {
                "id": seg["id"],
                "scene": seg["scene"],
                "text": seg["text"],
                "t0": round(cursor, 3),
                "t1": round(cursor + dur, 3),
                "words": [
                    {"w": w["w"], "t0": round(cursor + w["t0"] - cut, 3), "t1": round(cursor + w["t1"] - cut, 3)}
                    for w in words
                ],
            }
        )
        track.append(samples)
        track.append(np.zeros(int(seg["pause"] * RATE), dtype=np.float32))
        cursor += dur + seg["pause"]

    track.append(np.zeros(int(cfg["tail"] * RATE), dtype=np.float32))
    audio = np.concatenate(track)
    total = audio.size / RATE

    # Loudness per frame, smoothed and normalised to 0..1, for the mouth.
    per = RATE // FPS
    frames = int(np.ceil(total * FPS))
    padded = np.pad(audio, (0, frames * per - audio.size))
    rms = np.sqrt((padded.reshape(frames, per) ** 2).mean(axis=1))
    rms = np.convolve(rms, [0.25, 0.5, 0.25], mode="same")
    level = np.clip(rms / (np.percentile(rms[rms > 0.005], 90) + 1e-6), 0, 1)

    with wave.open(str(OUT / "voice.wav"), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes((np.clip(audio, -1, 1) * 32767).astype(np.int16).tobytes())

    timeline = {
        "fps": FPS,
        "duration": round(total, 3),
        "segments": segments,
        "mouth": [round(float(x), 3) for x in level],
    }
    (OUT / "timeline.json").write_text(json.dumps(timeline, ensure_ascii=False), encoding="utf-8")
    print(f"voice.wav {total:.2f}s, {len(segments)} segments, {frames} frames")
    for s in segments:
        print(f"  {s['id']} {s['t0']:6.2f}-{s['t1']:6.2f} {s['scene']:8} {s['text']}")


asyncio.run(main())
