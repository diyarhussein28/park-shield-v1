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

from mixlib import build  # noqa: E402

build(HERE, ep5.LINES, ep5.CUTS, ep5.EVENTS, ep5.DURATION, "folge5-kofferraum-offen-3d.mp4", ep5.sfx)
