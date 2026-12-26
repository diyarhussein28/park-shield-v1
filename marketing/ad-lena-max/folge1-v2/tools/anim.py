"""Local 2.5D character animation for Folge 1 v2: lip-sync to the existing voices, blinks, brows,
head and body motion, breath vapour, phone buzz. Every shot is a still with a camera move, so the
animation is defined on the shot's base frame and carried to every frame by a tracked affine."""
import json, math, sys, os
import cv2, numpy as np

FR = "fr"; OUT = "fo"; FPS = 25
os.makedirs(OUT, exist_ok=True)
N = len(os.listdir(FR))
faces = {k: np.array(v) for k, v in json.load(open("faces.json")).items()}
vdb = np.load("vdb.npy")
from lipsync import LipSync
LS = LipSync("up1/audio.wav", "w2l/checkpoints/wav2lip_gan.pth")

def gate(windows, i, ramp=0.12):
    t = i / FPS
    return max([float(np.clip(min((t-s)/ramp + 1, (e-t)/ramp + 1), 0, 1)) for s, e in windows] + [0.0])

def mesh(P, M, rig):
    return to_frame(M, P, rig)

def frame(i):  # 0-based
    return cv2.imread(f"{FR}/{i+1:04d}.jpg")

# ---------- tracking: affine from base frame to every frame of the shot ----------
def track(f0, f1, base, box):
    g = lambda i: cv2.cvtColor(frame(i), cv2.COLOR_BGR2GRAY)
    x0, y0, x1, y1 = [int(v) for v in box]
    mask = np.zeros((1280, 720), np.uint8); mask[max(y0,0):y1, max(x0,0):x1] = 255
    gb = g(base)
    pts0 = cv2.goodFeaturesToTrack(gb, 400, 0.01, 6, mask=mask)
    A = {base: np.eye(2, 3)}
    for direction in (1, -1):
        prev, pp, bp = gb, pts0.copy(), pts0.copy()
        i = base + direction
        while f0 <= i < f1:
            cur = g(i)
            np_, st, _ = cv2.calcOpticalFlowPyrLK(prev, cur, pp.astype(np.float32), None, winSize=(21, 21), maxLevel=3)
            ok = st[:, 0] == 1
            pp, bp = np_[ok], bp[ok]
            M, inl = cv2.estimateAffinePartial2D(bp, pp, ransacReprojThreshold=1.5) if len(pp) >= 6 else (None, None)
            if M is None: M = A[i - direction]
            A[i] = M
            keep = inl[:, 0] == 1 if inl is not None else np.ones(len(pp), bool)
            pp, bp = pp[keep].reshape(-1, 1, 2), bp[keep].reshape(-1, 1, 2)
            if len(pp) < 40:  # refresh features
                Minv = cv2.invertAffineTransform(M)
                mk = cv2.warpAffine(mask, M, (720, 1280))
                newp = cv2.goodFeaturesToTrack(cur, 400, 0.005, 6, mask=mk)
                if newp is not None and len(newp) >= 10:
                    pp = newp.astype(np.float32); bp = cv2.transform(pp, Minv)
            prev = cur; i += direction
    # smooth parameters
    ks = sorted(A); P = np.array([A[k].ravel() for k in ks])
    k = 5; Ps = np.array([P[max(0, j-k):j+k+1].mean(0) for j in range(len(P))])
    return {kk: Ps[j].reshape(2, 3) for j, kk in enumerate(ks)}

# ---------- warp ----------
class Rig:
    def __init__(self):
        self.h = []  # (cx, cy, r, dx, dy)
    def add(self, c, r, d, side=None, mask=None):
        """side=(origin, normal): weight only on the side the normal points to (soft edge)."""
        if abs(d[0]) + abs(d[1]) > 1e-3: self.h.append((c[0], c[1], r, d[0], d[1], side, mask))
    def disp(self, q):  # q: (...,2) base coords
        D = np.zeros_like(q, dtype=np.float32)
        for cx, cy, r, dx, dy, side, mask in self.h:
            w = np.exp(-((q[..., 0]-cx)**2 + (q[..., 1]-cy)**2) / (2*r*r))
            if side is not None:
                (ox, oy), (nx, ny) = side
                sd = (q[..., 0]-ox)*nx + (q[..., 1]-oy)*ny
                w = w / (1 + np.exp(-np.clip((sd - 0.6) / 0.7, -50, 50)))
            if mask is not None:
                w = w * cv2.remap(mask, q[..., 0].astype(np.float32), q[..., 1].astype(np.float32), cv2.INTER_LINEAR, borderValue=0).reshape(w.shape)
            D[..., 0] += w*dx; D[..., 1] += w*dy
        return D

def apply_warp(img, rig, M):
    if not rig.h: return img
    xs = [h[0] for h in rig.h]; ys = [h[1] for h in rig.h]; rs = [h[2] for h in rig.h]
    pts = np.array([[min(x-3*r for x, r in zip(xs, rs)), min(y-3*r for y, r in zip(ys, rs))],
                    [max(x+3*r for x, r in zip(xs, rs)), max(y+3*r for y, r in zip(ys, rs))]], np.float32)
    corners = cv2.transform(np.array([[[pts[0,0],pts[0,1]],[pts[1,0],pts[0,1]],[pts[0,0],pts[1,1]],[pts[1,0],pts[1,1]]]],np.float32), M)[0]
    X0, Y0 = np.floor(corners.min(0)).astype(int).clip(0); X1, Y1 = np.ceil(corners.max(0)).astype(int)
    X1 = min(X1, 720); Y1 = min(Y1, 1280)
    if X1 <= X0 or Y1 <= Y0: return img
    gx, gy = np.meshgrid(np.arange(X0, X1, dtype=np.float32), np.arange(Y0, Y1, dtype=np.float32))
    Minv = cv2.invertAffineTransform(M)
    q = np.stack([Minv[0,0]*gx + Minv[0,1]*gy + Minv[0,2], Minv[1,0]*gx + Minv[1,1]*gy + Minv[1,2]], -1)
    D = rig.disp(q); L = M[:, :2]
    sx = gx - (L[0,0]*D[...,0] + L[0,1]*D[...,1]); sy = gy - (L[1,0]*D[...,0] + L[1,1]*D[...,1])
    out = img.copy()
    out[Y0:Y1, X0:X1] = cv2.remap(img, sx.astype(np.float32), sy.astype(np.float32), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)
    return out

def to_frame(M, q, rig):
    q = np.asarray(q, np.float32)
    return cv2.transform((q + rig.disp(q)).reshape(-1, 1, 2), M).reshape(-1, 2)

def blend_poly(img, polys, color, feather, alpha=1.0, ss=4):
    H, W = img.shape[:2]
    allp = np.concatenate(polys)
    x0, y0 = np.floor(allp.min(0) - 3*feather - 4).astype(int).clip(0)
    x1, y1 = np.ceil(allp.max(0) + 3*feather + 4).astype(int); x1 = min(x1, W); y1 = min(y1, H)
    if x1 <= x0 or y1 <= y0: return
    m = np.zeros(((y1-y0)*ss, (x1-x0)*ss), np.uint8)
    for p in polys:
        cv2.fillPoly(m, [np.round((p - [x0, y0]) * ss).astype(np.int32)], 255, cv2.LINE_AA)
    m = cv2.resize(m, (x1-x0, y1-y0), interpolation=cv2.INTER_AREA).astype(np.float32)/255
    if feather > 0: m = cv2.GaussianBlur(m, (0, 0), feather)
    m = (m*alpha)[..., None]
    roi = img[y0:y1, x0:x1].astype(np.float32)
    col = np.array(color, np.float32) if np.ndim(color) == 1 else color[y0:y1, x0:x1]
    img[y0:y1, x0:x1] = (roi*(1-m) + col*m).clip(0, 255).astype(np.uint8)

# ---------- landmark sets (MediaPipe face mesh) ----------
EYE_A = [33,246,161,160,159,158,157,173,133,155,154,153,145,144,163,7]
EYE_B = [362,398,384,385,386,387,388,466,263,249,390,373,374,380,381,382]
EYE_A_UP = [33,246,161,160,159,158,157,173,133]; EYE_A_LO = [33,7,163,144,145,153,154,155,133]
EYE_B_UP = [362,398,384,385,386,387,388,466,263]; EYE_B_LO = [362,382,381,380,374,373,390,249,263]
BROW_A = [70,63,105,66,107]; BROW_B = [300,293,334,296,336]  # outer -> inner
IN_UP = [78,191,80,81,82,13,312,311,310,415,308]
IN_LO = [78,95,88,178,87,14,317,402,318,324,308]

def face_rig(rig, P, t, mouth=0.0, smile=0.0, brow=0.0, worry=0.0, frown=0.0, head=(0, 0), tilt=0.0):
    fw = np.ptp(P[:, 0]); c = P.mean(0)
    # head motion (translation + tilt about the neck)
    neck = P[152] + [0, 0.35*fw]
    for idx in range(0, 468, 6):
        pass
    rig.add(c, 0.75*fw, (head[0], head[1]))
    if tilt:
        for k in (10, 234, 454, 152):
            v = P[k] - neck; rig.add(P[k], 0.45*fw, (-v[1]*tilt, v[0]*tilt))
    # jaw / mouth
    if mouth > 0:
        mid = (P[13] + P[14]) / 2; dn = P[152] - mid; dn = dn / np.linalg.norm(dn)
        lo = (mid, dn); hi = (mid, -dn); D = dn * fw
        rig.add(P[14], 0.13*fw, D*0.10*mouth, lo)
        rig.add(P[17], 0.18*fw, D*0.08*mouth, lo)
        rig.add(P[152], 0.30*fw, D*0.05*mouth, lo)
        rig.add(P[13], 0.08*fw, -D*0.015*mouth, hi)
        for k in (61, 291):
            v = (mid - P[k]); v = v / np.linalg.norm(v)
            rig.add(P[k], 0.06*fw, v*0.015*fw*mouth + D*0.01*mouth)
    if smile:
        for k, sgn in ((61, -1), (291, 1)):
            rig.add(P[k], 0.07*fw, (sgn*0.022*fw*smile, -0.03*fw*smile))
        for k in (205, 425):
            rig.add(P[k], 0.12*fw, (0, -0.015*fw*smile))
    for B in (BROW_A, BROW_B):
        for j, k in enumerate(B):
            inner = j / 4.0
            dy = -0.035*fw*brow - 0.04*fw*worry*inner + 0.015*fw*worry*(1-inner) + 0.03*fw*frown*inner
            rig.add(P[k], 0.06*fw, (0, dy))

def face_overlays(img, P, rig, M, mouth, blink, teeth=False, fill=True):
    fw = np.ptp(P[:, 0])
    s = math.hypot(M[0, 0], M[0, 1])
    if fill and mouth > 0.08:
        up = to_frame(M, P[IN_UP], rig); lo = to_frame(M, P[IN_LO], rig)
        poly = np.concatenate([up, lo[::-1]])
        blend_poly(img, [poly], (38, 36, 92), 0.9*s, 0.8*min(1, mouth/0.4))
        if teeth and mouth > 0.35:
            lo2 = up + (lo - up) * 0.28
            blend_poly(img, [np.concatenate([up[2:-2], lo2[2:-2][::-1]])], (205, 212, 222), 0.5*s, 0.55*min(1, (mouth-0.35)/0.3))
    if blink > 0.02:
        for U, Lo, Bk in ((EYE_A_UP, EYE_A_LO, 105), (EYE_B_UP, EYE_B_LO, 334)):
            u = to_frame(M, P[U], rig); l = to_frame(M, P[Lo], rig)
            # widen a little: stylised eyes are bigger than the mesh
            cen = np.concatenate([u, l]).mean(0); u = cen + (u-cen)*1.25; l = cen + (l-cen)*1.25
            lid = u + (l - u) * blink
            # skin colour sampled between eye and brow
            bk = to_frame(M, P[[Bk]], rig)[0]; tp = u.mean(0)
            sp = (tp*0.45 + bk*0.55).astype(int); r = max(2, int(0.02*fw*s))
            patch = img[sp[1]-r:sp[1]+r, sp[0]-r:sp[0]+r].reshape(-1, 3)
            col = np.median(patch, 0) * 0.92
            blend_poly(img, [np.concatenate([u, lid[::-1]])], col, 0.7*s, 1.0)
            if blink > 0.3:
                for a, b in zip(lid[:-1], lid[1:]):
                    cv2.line(img, tuple(np.round(a*16).astype(int)), tuple(np.round(b*16).astype(int)), (30, 25, 30), max(1, int(0.012*fw*s)), cv2.LINE_AA, shift=4)

def vapor(img, origin, t, period, s, direction=(-0.4, -1)):
    """Breath clouds puffing from the mouth every `period` seconds."""
    ph = (t % period) / period
    if ph > 0.75: return
    k = ph / 0.75
    d = np.array(direction, np.float32); d /= np.linalg.norm(d)
    for j in range(5):
        off = origin + d * (8 + 70*k) * s + np.array([math.sin(j*2.1+t)*10*k, -j*4*k]) * s
        r = (6 + 22*k + j*2) * s
        alpha = 0.22 * (1-k) * (1 - j*0.12)
        overlay = img.copy()
        cv2.circle(overlay, tuple(int(v) for v in off), int(r), (235, 238, 245), -1, cv2.LINE_AA)
        x0, y0 = int(max(off[0]-2*r, 0)), int(max(off[1]-2*r, 0)); x1, y1 = int(min(off[0]+2*r, 720)), int(min(off[1]+2*r, 1280))
        if x1 <= x0 or y1 <= y0: continue
        o = cv2.GaussianBlur(overlay[y0:y1, x0:x1], (0, 0), r*0.5)
        m = np.zeros((y1-y0, x1-x0), np.float32); cv2.circle(m, (int(off[0]-x0), int(off[1]-y0)), int(r), 1.0, -1, cv2.LINE_AA)
        m = cv2.GaussianBlur(m, (0, 0), r*0.5)[..., None] * alpha
        img[y0:y1, x0:x1] = (img[y0:y1, x0:x1]*(1-m) + o*m).astype(np.uint8)

# ---------- explicit lip line (for closed stylised mouths) ----------
def face_mask(P, shrink=2.0, blur=3.0):
    m = np.zeros((1280, 720), np.float32)
    cv2.fillConvexPoly(m, cv2.convexHull(P.astype(np.int32)), 1.0)
    m = cv2.erode(m, np.ones((int(2*shrink)+1,)*2, np.uint8))
    return cv2.GaussianBlur(m, (0, 0), blur)

def lip_line(left, mid, right, n=17):
    u = np.linspace(0, 1, n)[:, None]
    ctrl = 2*np.array(mid) - (np.array(left)+np.array(right))/2  # bezier through mid
    return (1-u)**2*np.array(left) + 2*u*(1-u)*ctrl + u**2*np.array(right), u[:, 0]

class LipMouth:
    def __init__(self, P, left, mid, right, open_=0.06, up=0.012):
        self.P = P; self.fw = np.ptp(P[:, 0]); self.line, self.u = lip_line(left, mid, right)
        d = np.array(right) - np.array(left); n = np.array([-d[1], d[0]]); n /= np.linalg.norm(n)
        if n[1] < 0: n = -n
        self.n = n; self.mid = np.array(mid, float); self.mask = face_mask(P)
        self.open = open_; self.up = up; self.prof = np.sin(np.pi*self.u)**0.85
    def rig(self, rig, m):
        if m <= 0.01: return
        fw, n = self.fw, self.n; low = self.open*fw*m
        for k in range(2, len(self.line)-2, 2):
            rig.add(self.line[k] + n*2, 0.06*fw, n*low*self.prof[k], (self.mid, n), self.mask)
        rig.add(self.mid + n*0.12*fw, 0.16*fw, n*low*0.55, (self.mid, n), self.mask)
        rig.add(self.mid + n*0.32*fw, 0.22*fw, n*low*0.35, (self.mid, n), self.mask)
        rig.add(self.mid - n*2, 0.05*fw, -n*self.up*fw*m, (self.mid, -n), self.mask)
    def draw(self, img, M, m):
        if m <= 0.06: return
        fw, n = self.fw, self.n; low = self.open*fw*m
        upper = self.line - n[None]*(self.up*fw*m*self.prof)[:, None]
        lower = self.line + n[None]*(low*0.92*self.prof)[:, None]
        poly = np.concatenate([upper, lower[::-1]]).reshape(-1, 1, 2).astype(np.float32)
        poly = cv2.transform(poly, M).reshape(-1, 2)
        s = math.hypot(M[0, 0], M[0, 1])
        blend_poly(img, [poly], (42, 30, 78), 0.45*s, min(1, m/0.25)*0.95)
        if m > 0.4:  # a hint of the tongue in the lower part
            t2 = self.line + n[None]*(low*0.55*self.prof)[:, None]
            tp = cv2.transform(np.concatenate([t2[3:-3], lower[3:-3][::-1]]).reshape(-1, 1, 2).astype(np.float32), M).reshape(-1, 2)
            blend_poly(img, [tp], (80, 70, 150), 0.6*s, 0.5*min(1, (m-0.4)/0.3))

# ---------- mouth signal from the voice band ----------
def mouth_curve(windows):
    m = np.zeros(N, np.float32)
    for s, e in windows:
        for i in range(int(s*FPS), min(int(e*FPS)+1, N)):
            m[i] = np.clip((vdb[i] + 33) / 17, 0, 1)
    out = np.zeros_like(m); v = 0
    for i in range(N):  # fast attack, slower release
        v = v + (m[i]-v) * (0.75 if m[i] > v else 0.45); out[i] = v
    return out

def blink_at(t, times, dur=0.18):
    for b in times:
        x = (t - b) / dur
        if 0 <= x <= 1: return math.sin(math.pi * x) ** 0.7
    return 0.0

def env(t, a, b, ramp=0.25):  # 0..1 inside [a,b] with ramps
    return float(np.clip(min((t-a)/ramp, (b-t)/ramp), 0, 1))

# ---------- shots ----------
def fi(t): return int(round(t*FPS))
SHOTS = []

def shot(f0, f1, base, box):
    def deco(fn): SHOTS.append((f0, f1, base, box, fn)); return fn
    return deco

# A: Lena in the garage door, seen from behind: breathing, weight shift, small head turn
@shot(fi(0), fi(2.4), fi(1.0), (0, 380, 330, 1280))
def lena_back(rig, img, M, t, i):
    br = math.sin(2*math.pi*t/2.6)
    rig.add((175, 660), 120, (0, -2.2*br))           # shoulders rise
    rig.add((170, 900), 260, (2.0*math.sin(2*math.pi*t/3.2), 0))  # sway
    rig.add((175, 500), 70, (3.0*env(t, 0.6, 2.4, 0.6), 0.6*br))   # head turns towards the car
    return img

MB = mouth_curve([(2.72, 4.1)])
LIP_B = LipMouth(faces["lenaB"], (360.5, 551.8), (375.5, 553.8), (388.5, 554.5), open_=0.055)
@shot(fi(2.4), fi(4.88), fi(2.5), None)
def lena_frustrated(rig, img, M, t, i):
    P = faces["lenaB"]; m = MB[i]
    shake = 2.5*math.sin(2*math.pi*2.4*(t-2.7)) * env(t, 2.75, 3.4, 0.15)
    sigh = -3.0*env(t, 3.9, 4.88, 0.4)
    face_rig(rig, P, t, frown=0.7, worry=0.25, head=(shake, 1.0*m + sigh), tilt=0.015*math.sin(t*1.3))

    rig.add(P[152] + [0, 0.9*np.ptp(P[:, 0])], 90, (0, -1.5*math.sin(2*math.pi*t/2.4)))
    def ov(im):
        face_overlays(im, P, rig, M, 0, blink_at(t, [2.55, 4.35]))
        LS.apply(im, mesh(P, M, rig), i, gate([(2.72, 4.1)], i))
    return ov

# E: Jonas asleep, the phone buzzes on the table (buzz in the audio at 12.1 s)
@shot(fi(11.68), fi(13.88), fi(12.8), (60, 300, 720, 1100))
def jonas_sleep(rig, img, M, t, i):
    br = math.sin(2*math.pi*t/3.4)
    rig.add((330, 560), 150, (0, -2.5*br))                    # shoulder and blanket breathe
    rig.add((200, 470), 80, (0.8*br, -1.2*br - 3.5*env(t, 12.25, 13.88, 0.35)))  # head stirs after the buzz
    buzz = 12.12 <= t <= 13.1
    if buzz:
        rig.add((380, 950), 95, (2.8*(1 if i % 2 else -1), 1.2*(1 if (i//2) % 2 else -1)))
    def ov(im):
        if t >= 12.1:
            g = env(t, 12.1, 13.88, 0.15) * (0.55 + 0.45*math.sin(t*9)**2)
            c = to_frame(M, [[380, 945]], rig)[0]
            blend_poly(im, [cv2.ellipse2Poly((int(c[0]), int(c[1])), (150, 70), -12, 0, 360, 10).astype(np.float32)], (255, 235, 200), 30, 0.18*g)
    return ov

# F: Jonas runs towards the camera. The legs are a 2D puppet cycle (legs2.py): each leg is cut out,
# its opposite pose is the mirrored other leg, and it swings between straight and bent. A slight
# push-in with zoom blur on the background adds speed.
import legs2
@shot(fi(21.28), fi(23.48), fi(21.4), None)
def jonas_run(rig, img, M, t, i):
    P = faces["jonasF"]; fw = np.ptp(P[:, 0])
    face_rig(rig, P, t, brow=0.45, worry=0.3)
    ph = 2*math.pi*1.35*(t - 21.28)
    bob = -4.0*abs(math.sin(ph))                                   # up in the flight phase
    rig.add((372, 620), 260, (1.5*math.sin(ph), bob))               # torso rides on the stride
    rig.add((300, 640), 60, (0, -6*math.sin(ph)))                   # fists pump against the legs
    rig.add((515, 700), 60, (0, 6*math.sin(ph)))
    def ov(im):
        C = legs2.legs_at(t - 21.28)
        Cw = cv2.warpAffine(C, M, (720, 1280), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
        Rw = cv2.warpAffine(legs2.REGION, M, (720, 1280))[..., None]
        im[:] = (im*(1 - Rw) + Cw*Rw).clip(0, 255).astype(np.uint8)
        s = math.hypot(M[0, 0], M[0, 1])
        vapor(im, to_frame(M, P[[14]], rig)[0], t, 0.55, s, (0.5, -1))
        k = (t - 21.28) / 2.2
        zoom = 1.0 + 0.08 * k**1.4
        c = to_frame(M, [P.mean(0) + [0, 0.8*fw]], rig)[0]
        T = cv2.getRotationMatrix2D((float(c[0]), float(c[1])), 0, zoom)
        base = cv2.warpAffine(im, T, (720, 1280), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)
        acc = base.astype(np.float32); n = 1
        for d in (0.006, 0.012, 0.018):
            T2 = cv2.getRotationMatrix2D((float(c[0]), float(c[1])), 0, zoom*(1 + d*(0.4 + k)))
            acc += cv2.warpAffine(im, T2, (720, 1280), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT); n += 1
        blur = acc / n
        body = to_frame(M, [P.mean(0) + [0.2*fw, 2.6*fw]], rig)[0]
        bc = T @ np.array([body[0], body[1], 1.0]); sc = s*zoom
        mk = np.zeros((1280, 720), np.float32)
        cv2.ellipse(mk, (int(bc[0]), int(bc[1])), (int(1.55*fw*sc), int(3.6*fw*sc)), 0, 0, 360, 1.0, -1)
        mk = cv2.GaussianBlur(mk, (0, 0), 25)[..., None]
        im[:] = (base*mk + blur*(1-mk)).clip(0, 255).astype(np.uint8)
    return ov

MG = mouth_curve([(23.6, 27.7)])
@shot(fi(23.48), fi(27.88), fi(23.6), None)
def jonas_sorry(rig, img, M, t, i):
    P = faces["jonasG"]; m = MG[i]; fw = np.ptp(P[:, 0])
    nod = 2.2*math.sin(2*math.pi*1.6*t) * env(t, 23.6, 27.7)
    face_rig(rig, P, t, worry=0.85, brow=0.2, head=(1.2*math.sin(t*1.1), nod), tilt=0.03*math.sin(t*0.9))
    rig.add(P.mean(0) + [0, 2.0*fw], 1.6*fw, (0, -2.0*math.sin(2*math.pi*t/2.2)))  # still out of breath
    sm = 0.35*env(t, 26.9, 27.88, 0.4)
    if sm: face_rig(rig, P, t, smile=sm)
    def ov(im):
        face_overlays(im, P, rig, M, 0, blink_at(t, [25.15, 27.0]), fill=False)
        LS.apply(im, mesh(P, M, rig), i, gate([(23.6, 27.7)], i))
        s = math.hypot(M[0, 0], M[0, 1])
        if t < 25.1 or t > 27.6: vapor(im, to_frame(M, P[[14]], rig)[0], t, 1.3, s, (-0.6, -1))
    return ov

MH = mouth_curve([(28.1, 29.2), (29.65, 30.65)])
LIP_H = LipMouth(faces["lenaH"], (281.5, 537.3), (301.0, 539.6), (320.8, 538.0), open_=0.06)
@shot(fi(27.88), fi(30.68), fi(28.0), None)
def lena_reply(rig, img, M, t, i):
    P = faces["lenaH"]; m = MH[i]; fw = np.ptp(P[:, 0])
    smile = 0.25 + 0.75*env(t, 29.3, 30.68, 0.5)
    nod = -3.0*env(t, 29.25, 29.75, 0.22)
    face_rig(rig, P, t, smile=smile, brow=0.25*env(t, 29.3, 30.6), frown=0.3*env(t, 27.88, 28.6, 0.2),
             head=(0.8*math.sin(t*1.2), nod), tilt=-0.025*env(t, 29.2, 30.68, 0.5))
    rig.add(P.mean(0) + [0, 2.0*fw], 1.4*fw, (0, -1.2*math.sin(2*math.pi*t/2.8)))
    def ov(im):
        face_overlays(im, P, rig, M, 0, blink_at(t, [28.95, 30.45]))
        LS.apply(im, mesh(P, M, rig), i, gate([(28.1, 29.2), (29.65, 30.65)], i))
    return ov

MJ = mouth_curve([(43.65, 45.95)])
@shot(fi(43.08), fi(46.48), fi(43.2), None)
def old_man(rig, img, M, t, i):
    P = faces["oldJ"]; m = MJ[i]
    raise_ = env(t, 43.5, 46.48, 0.35)
    face_rig(rig, P, t, brow=0.6*raise_, smile=0.55*env(t, 45.0, 46.48, 0.4),
             head=(0.6*math.sin(t*1.4), -1.2*env(t, 44.2, 44.6, 0.15)), tilt=0.03*raise_)
    def ov(im):
        face_overlays(im, P, rig, M, 0, blink_at(t, [44.25, 46.0]))
        LS.apply(im, mesh(P, M, rig), i, gate([(43.65, 45.95)], i))
    return ov

# ---------- run ----------
def main(only=None):
    done = set()
    for f0, f1, base, box, fn in SHOTS:
        if only and fn.__name__ not in only: continue
        if box is None:
            name = {"lena_frustrated": "lenaB", "jonas_run": "jonasF", "jonas_sorry": "jonasG", "lena_reply": "lenaH", "old_man": "oldJ"}[fn.__name__]
            P = faces[name]; fw = np.ptp(P[:, 0]); c = P.mean(0)
            box = (c[0]-1.3*fw, c[1]-1.0*fw, c[0]+1.3*fw, c[1]+1.6*fw)
        A = track(f0, f1, base, box)
        for i in range(f0, f1):
            t = i / FPS; img = frame(i); M = A[i]
            rig = Rig(); ov = fn(rig, img, M, t, i)
            out = apply_warp(img, rig, M)
            if callable(ov): ov(out)
            cv2.imwrite(f"{OUT}/{i+1:04d}.jpg", out, [cv2.IMWRITE_JPEG_QUALITY, 95])
            done.add(i)
        print(fn.__name__, f0, f1, flush=True)
    if not only:
        for i in range(N):
            if i not in done:
                os.link(f"{FR}/{i+1:04d}.jpg", f"{OUT}/{i+1:04d}.jpg") if not os.path.exists(f"{OUT}/{i+1:04d}.jpg") else None

if __name__ == "__main__":
    main(sys.argv[1:] or None)
