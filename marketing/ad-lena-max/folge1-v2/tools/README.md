# Folge 1 v2: local character animation

`anim.py` animates the stylised 3D stills of `../source.mp4` without any AI credits:

- lip-sync with **Wav2Lip** (`lipsync.py`, GAN checkpoint `wav2lip_gan.pth` from
  `github.com/justinjohn0306/Wav2Lip/releases/download/models/`), run on our own tracked face boxes and blended
  back on the mouth only, gated to each character's speech;
- blinks, brows (frustrated, worried, surprised), a smile, nods and head tilts;
- breathing, a 2D puppet leg cycle for running Jonas (`legs.py` cuts the legs and builds the snow plate, `legs2.py` swings each leg between straight and bent, its opposite pose being the mirrored other leg), torso bob and fist pump, a slight push-in with zoom blur, breath clouds in the cold, and the phone buzzing next to sleeping Jonas.

Each shot is a still with a camera move. The face landmarks come from MediaPipe Face Landmarker
(`findface*.py`, stored in `faces.npz`), the camera move from optical-flow tracking. The warp
(Gaussian handles) is defined on the shot's base frame and carried to every frame.

Run it from a scratch folder that holds the frames of the source in `fr/%04d.jpg` (1-based) and
`vdb.npy` (voice-band loudness per frame, 25 fps). The result goes to `fo/`. Encode it with the
source audio:

```bash
ffmpeg -framerate 25 -i fo/%04d.jpg -i source.mp4 -map 0:v -map 1:a -c:v libx264 -crf 21 -pix_fmt yuv420p -c:a copy out.mp4
```

Needs `mediapipe opencv-python-headless numpy scipy torch librosa`, `libegl1` on Linux, and a clone of
`github.com/Rudrabha/Wav2Lip` as `w2l/` next to the scripts (in `w2l/audio.py` call `librosa.filters.mel` with
keyword arguments) with the checkpoint in `w2l/checkpoints/`. The weights are not in this repository.
