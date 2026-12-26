"""Voice-band (300–3400 Hz) loudness in dB per video frame (25 fps) of a mono 16 kHz wav -> vdb.npy."""
import sys
import numpy as np, scipy.io.wavfile as w, scipy.signal as sg

sr, a = w.read(sys.argv[1]); a = a.astype(float) / 32768
b, c = sg.butter(4, [300, 3400], btype="band", fs=sr); v = sg.filtfilt(b, c, a)
hop = sr // 25
db = np.array([20*np.log10(np.sqrt((v[i*hop:(i+1)*hop]**2).mean()) + 1e-9) for i in range(len(a)//hop)])
np.save("vdb.npy", db)
