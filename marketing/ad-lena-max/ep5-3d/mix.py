"""Episode 5 „Kofferraum offen“, 3D version: the same timeline, voices and sounds as ../ep5 (one source).

Writes out/final.wav and out/timeline.json for the 3D scene. Run: python3 mix.py
"""

import importlib.util
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
spec = importlib.util.spec_from_file_location("ep5mix", HERE.parent / "ep5" / "mix.py")
ep5 = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ep5)

from mixlib import build, chirp, engine, thump  # noqa: E402


def sfx(put, ev):
    ep5.sfx(put, ev)
    put(engine(3.0)[::-1] * 0.8, 0.1, 0.7)  # the car arrives and slows down
    put(thump() * 0.7, 3.3, 0.6)  # Max shuts the driver's door
    put(chirp(), ev["trunkClose"] + 0.8, 0.8)  # the car locks


build(HERE, ep5.LINES, ep5.CUTS, ep5.EVENTS, ep5.DURATION, "folge5-kofferraum-offen-3d.mp4", sfx)
