"""Wav2Lip on our own tracked face boxes: regenerate only the mouth area and blend it back."""
import os, sys, cv2, numpy as np, torch
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "w2l"))
import audio as w2a
from models import Wav2Lip

class LipSync:
    def __init__(self, wav, ckpt, fps=25):
        self.model = Wav2Lip()
        sd = torch.load(ckpt, map_location="cpu", weights_only=False)["state_dict"]
        self.model.load_state_dict({k.replace("module.", ""): v for k, v in sd.items()})
        self.model.eval(); torch.set_num_threads(4)
        self.mel = w2a.melspectrogram(w2a.load_wav(wav, 16000)); self.fps = fps

    def chunk(self, i):
        s = int(i * 80. / self.fps)
        if s + 16 > self.mel.shape[1]: s = self.mel.shape[1] - 16
        return self.mel[:, s:s+16]

    def apply(self, img, pts, i, weight=1.0):
        """pts: face mesh points in frame coords (468x2). Blends the generated mouth with `weight`."""
        if weight <= 0.01: return
        x1, y1 = pts.min(0); x2, y2 = pts.max(0)
        h = y2 - y1; y2 = y2 + 0.10*h
        cx = (x1+x2)/2; w = max(x2-x1, (y2-y1)*0.9); x1, x2 = cx - w/2, cx + w/2
        x1, y1, x2, y2 = [int(round(v)) for v in (x1, y1, x2, y2)]
        x1 = max(x1, 0); y1 = max(y1, 0); x2 = min(x2, img.shape[1]); y2 = min(y2, img.shape[0])
        face = cv2.resize(img[y1:y2, x1:x2], (96, 96), interpolation=cv2.INTER_AREA)
        masked = face.copy(); masked[48:] = 0
        inp = np.concatenate([masked, face], 2)[None] / 255.
        x = torch.FloatTensor(inp.transpose(0, 3, 1, 2))
        m = torch.FloatTensor(self.chunk(i)[None, None])
        with torch.no_grad(): p = self.model(m, x)[0].numpy().transpose(1, 2, 0) * 255.
        p = cv2.resize(p.clip(0, 255).astype(np.uint8), (x2-x1, y2-y1), interpolation=cv2.INTER_CUBIC)
        # mouth-only feathered mask around the lips
        mouth = (pts[13] + pts[14]) / 2 - [x1, y1]
        mw = np.linalg.norm(pts[291] - pts[61])
        mk = np.zeros((y2-y1, x2-x1), np.float32)
        cv2.ellipse(mk, (int(mouth[0]), int(mouth[1] + 0.12*mw)), (int(0.95*mw), int(0.75*mw)), 0, 0, 360, 1.0, -1, cv2.LINE_AA)
        mk = cv2.GaussianBlur(mk, (0, 0), max(1.5, 0.22*mw))
        # keep the original colour: shift the generated patch's mean to the original one inside the mask
        roi = img[y1:y2, x1:x2].astype(np.float32); pf = p.astype(np.float32)
        wsum = mk.sum() + 1e-6
        for c in range(3):
            pf[..., c] += (roi[..., c]*mk).sum()/wsum - (pf[..., c]*mk).sum()/wsum
        a = (mk*weight)[..., None]
        img[y1:y2, x1:x2] = (roi*(1-a) + pf.clip(0, 255)*a).astype(np.uint8)
