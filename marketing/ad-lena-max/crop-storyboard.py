"""Crop storyboard panels to start frames, blur third-party logos and labels, upscale 2x."""
import sys
from pathlib import Path
from PIL import Image, ImageFilter

U = "/root/.claude/uploads/818b7b31-89e9-5e89-92d5-38bd57c6b1a4/"
R = Path("/home/user/park-shield-v1/marketing/ad-lena-max")
# episode dir: (storyboard, {panel: (x, y, w, h, [blur boxes relative (x, y, w, h)])})
P = {
    "ep9-stadion": ("d208a5a2-image.png", {
        "p1": (0, 88, 543, 278, [(330, 45, 215, 95), (195, 172, 58, 68)]),
        "p2": (548, 88, 538, 278, []),
        "p3": (1092, 88, 580, 278, []),
        "p6": (885, 466, 430, 360, [(185, 22, 215, 75)]),
    }),
    "ep10-batterie": ("1951cddf-image.png", {
        "p1": (0, 78, 572, 262, []),
        "p2": (575, 78, 550, 262, []),
        "p3": (1128, 78, 544, 262, []),
        "p6": (852, 447, 458, 360, []),
    }),
    "ep11-abschleppen": ("503665f0-image.png", {
        "p1": (0, 90, 458, 325, [(8, 0, 85, 44), (280, 78, 178, 55)]),
        "p2": (462, 90, 384, 325, [(6, 0, 82, 44), (160, 98, 120, 45)]),
        "p3": (850, 90, 425, 325, [(8, 0, 92, 44), (25, 185, 85, 32)]),
        "p6": (510, 520, 605, 318, [(8, 4, 100, 44), (350, 48, 160, 45)]),
    }),
    "ep12-kratzer": ("f254d57e-image.png", {
        "p1": (0, 90, 550, 270, [(330, 0, 150, 72)]),
        "p2": (555, 90, 562, 270, [(335, 0, 185, 85)]),
        "p3": (1120, 90, 552, 270, []),
        "p7": (1098, 466, 300, 475, []),
    }),
}
for ep, (sb, panels) in P.items():
    src = Image.open(U + sb).convert("RGB")
    out = R / ep / "ref"
    out.mkdir(parents=True, exist_ok=True)
    for name, (x, y, w, h, boxes) in panels.items():
        im = src.crop((x, y, x + w, y + h))
        for bx, by, bw, bh in boxes:
            region = im.crop((bx, by, bx + bw, by + bh)).filter(ImageFilter.GaussianBlur(9))
            im.paste(region, (bx, by))
        im = im.resize((w * 2, h * 2), Image.LANCZOS)
        im.save(out / f"{name}.png")
        print(ep, name, im.size)
