"""Contact sheet of an episode's stills: python3 sheet.py <episode dir> <out.jpg>"""
import sys
from pathlib import Path
from PIL import Image
fs = sorted(Path(sys.argv[1], "out", "stills").glob("*.png"), key=lambda p: float(p.stem))
s = Image.new("RGB", (360 * len(fs), 640))
for i, f in enumerate(fs):
    s.paste(Image.open(f).convert("RGB").resize((360, 640)), (i * 360, 0))
s.save(sys.argv[2], quality=80)
