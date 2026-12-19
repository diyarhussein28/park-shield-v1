"""Leg cycle for the running shot (2D puppet). The base frame shows one straight stance leg (left)
and one leg bent back (right). Each leg is cut out on its own; the opposite pose of a leg is the
mirror image of the other leg. A leg moves between straight and bent by scaling it vertically from
the hip and cross-fading the two cut-outs where their heights match, with motion blur mid-swing."""
import cv2, numpy as np
exec(open("legs.py").read().split("# mirrored stride")[0])
CX, HIP = 372, 780
Mf = np.float32([[-1, 0, 2*CX], [0, 1, 0]])
mir = lambda a: cv2.warpAffine(a, Mf, (W, H))
xs = np.arange(W)[None, :]
aL = alpha * (xs < CX + 4); aR = alpha * (xs >= CX - 4)
Bf = B.astype(np.float32)
LAYERS = {  # (image, alpha, bottom y) per leg and pose
    ("L", "straight"): (Bf, aL, 1089), ("L", "bent"): (mir(Bf), mir(aR), 954),
    ("R", "straight"): (mir(Bf), mir(aL), 1089), ("R", "bent"): (Bf, aR, 954)}
ss = lambda a, b, x: float(np.clip((x - a) / (b - a), 0, 1))**2 * (3 - 2*float(np.clip((x - a) / (b - a), 0, 1)))

def scaled(img, a, bottom, h):
    s = h / (bottom - HIP)
    T = np.float32([[1, 0, 0], [0, s, HIP*(1 - s)]])
    return cv2.warpAffine(img, T, (W, H), flags=cv2.INTER_LINEAR), cv2.warpAffine(a, T, (W, H))

def leg(side, e, speed):
    """e = 1 straight (stance), 0 bent; returns premultiplied colour and alpha."""
    h = 174 + (309 - 174) * e
    w = ss(0.35, 0.65, e)
    col = np.zeros((H, W, 3), np.float32); al = np.zeros((H, W), np.float32)
    for pose, k in (("straight", w), ("bent", 1 - w)):
        if k < 1e-3: continue
        im, a, bot = LAYERS[(side, pose)]
        im2, a2 = scaled(im, a, bot, h)
        col += im2 * (a2 * k)[..., None]; al += a2 * k
    if speed > 0.15:  # vertical motion blur while the leg swings
        n = int(2 + 14 * speed); ker = np.full((n, 1), 1.0 / n, np.float32)
        col = cv2.filter2D(col, -1, ker); al = cv2.filter2D(al, -1, ker)
    return col, np.clip(al, 0, 1)

def legs_at(t, f=1.35):
    ph = 2*np.pi*f*t
    eL = 0.5 + 0.5*np.cos(ph); speed = abs(np.sin(ph))
    out = plate.astype(np.float32)
    # the leg further back (more bent) is drawn first
    order = sorted((("L", eL), ("R", 1 - eL)), key=lambda s: s[1])
    for side, e in order:
        c, a = leg(side, e, speed)
        out = out * (1 - a[..., None]) + c
    return out.clip(0, 255).astype(np.uint8)

REGION = np.clip(cv2.GaussianBlur(cv2.dilate(((np.maximum(alpha, mir(alpha)) > 0.02) | (hole > 0)).astype(np.uint8)*255, np.ones((25, 25), np.uint8)), (0, 0), 5).astype(np.float32) / 255, 0, 1)
REGION[:770] = 0

if __name__ == "__main__":
    cv2.imwrite("t/legcycle2.jpg", np.hstack([legs_at(t)[740:1140, 220:520] for t in np.linspace(0, 0.74, 9)]))
