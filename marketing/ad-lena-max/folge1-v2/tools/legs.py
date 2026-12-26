"""Leg cycle for the running shot: cut the legs from the base frame (GrabCut), fill the hole with
an inpainted snow plate, mirror the legs to get the opposite stride, and morph between the two
strides with dense optical flow (blurred in between, as fast legs are)."""
import cv2, numpy as np
B = cv2.imread("fr/0536.jpg")
H, W = B.shape[:2]
CX = 372.0  # mirror axis between the legs
# GrabCut: probable foreground = leg polygon, sure background outside the region
gc = np.full((H, W), cv2.GC_BGD, np.uint8)
gc[760:1110, 250:480] = cv2.GC_PR_BGD
poly = np.array([[292,780],[452,780],[452,870],[440,960],[400,960],[372,890],[362,1000],[362,1080],[275,1080],[285,1000]], np.int32)
cv2.fillPoly(gc, [poly], cv2.GC_PR_FGD)
core = np.array([[305,800],[350,800],[345,1000],[310,1000]], np.int32); cv2.fillPoly(gc, [core], cv2.GC_FGD)
core2 = np.array([[380,800],[430,800],[420,860],[385,860]], np.int32); cv2.fillPoly(gc, [core2], cv2.GC_FGD)
bg = np.zeros((1, 65), np.float64); fg = np.zeros((1, 65), np.float64)
cv2.grabCut(B, gc, None, bg, fg, 6, cv2.GC_INIT_WITH_MASK)
m = np.where((gc == cv2.GC_FGD) | (gc == cv2.GC_PR_FGD), 255, 0).astype(np.uint8)
m[:770] = 0
# keep the biggest blob, close holes
n, lab, st, _ = cv2.connectedComponentsWithStats(m)
if n > 1: m = np.where(lab == 1 + np.argmax(st[1:, cv2.CC_STAT_AREA]), 255, 0).astype(np.uint8)
m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
# top fades in under the jacket
alpha = cv2.GaussianBlur(m, (0, 0), 1.5).astype(np.float32) / 255
ramp = np.clip((np.arange(H) - 770) / 8.0, 0, 1)[:, None]
alpha *= ramp
# clean plate: inpaint the legs (dilated), smooth the patch
hole = cv2.dilate(m, np.ones((15, 15), np.uint8)); hole[:776] = 0
cv2.ellipse(hole, (300, 1080), (95, 38), 0, 0, 360, 255, -1)  # the stance foot's shadow
plate = cv2.inpaint(B, hole, 12, cv2.INPAINT_TELEA)
sm = cv2.GaussianBlur(plate, (0, 0), 14)
hb = cv2.GaussianBlur(hole, (0, 0), 6).astype(np.float32)[..., None] / 255
plate = (plate * (1 - hb) + sm * hb).astype(np.uint8)
plate[:776] = B[:776]
# mirrored stride
Mf = np.float32([[-1, 0, 2*CX], [0, 1, 0]])
legA = B.astype(np.float32); aA = alpha
legB = cv2.warpAffine(B, Mf, (W, H)).astype(np.float32); aB = cv2.warpAffine(alpha, Mf, (W, H))
compA = (plate*(1-aA[..., None]) + legA*aA[..., None]).astype(np.uint8)
compB = (plate*(1-aB[..., None]) + legB*aB[..., None]).astype(np.uint8)
y0, y1, x0, x1 = 740, 1140, 220, 520
dis = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_ULTRAFAST + 2)
gA = cv2.cvtColor(compA[y0:y1, x0:x1], cv2.COLOR_BGR2GRAY); gB = cv2.cvtColor(compB[y0:y1, x0:x1], cv2.COLOR_BGR2GRAY)
FAB = dis.calc(gA, gB, None); FBA = dis.calc(gB, gA, None)
gx, gy = np.meshgrid(np.arange(x1-x0, dtype=np.float32), np.arange(y1-y0, dtype=np.float32))
region = np.clip(cv2.GaussianBlur(np.maximum(cv2.dilate(m, np.ones((21,21),np.uint8)), cv2.warpAffine(cv2.dilate(m, np.ones((21,21),np.uint8)), Mf, (W, H))), (0, 0), 6).astype(np.float32)/255, 0, 1)
region[:772] *= 0

def legs_at(a):
    """Base-frame image with the legs a (0 = original stride, 1 = mirrored stride) of the way."""
    out = compA.copy()
    cA, cB = compA[y0:y1, x0:x1], compB[y0:y1, x0:x1]
    wA = cv2.remap(cA, gx - a*FBA[..., 0], gy - a*FBA[..., 1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    wB = cv2.remap(cB, gx - (1-a)*FAB[..., 0], gy - (1-a)*FAB[..., 1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    mix = cv2.addWeighted(wA, 1-a, wB, a, 0)
    k = int(1 + 10*np.sin(np.pi*a))  # vertical motion blur mid-stride
    if k > 1:
        ker = np.zeros((k, 1), np.float32) + 1.0/k
        mix = cv2.filter2D(mix, -1, ker)
    out[y0:y1, x0:x1] = mix
    return out

if __name__ == "__main__":
    cv2.imwrite("t/legmask.jpg", np.hstack([B[740:1140, 220:520], cv2.cvtColor((alpha[740:1140,220:520]*255).astype(np.uint8), cv2.COLOR_GRAY2BGR), plate[740:1140,220:520]]))
    cv2.imwrite("t/legcycle.jpg", np.hstack([legs_at(a)[740:1140, 220:520] for a in (0, .2, .4, .5, .6, .8, 1)]))
