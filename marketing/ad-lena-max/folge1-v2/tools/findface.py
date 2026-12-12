import mediapipe as mp, cv2, numpy as np, json, sys
from mediapipe.tasks.python import vision, BaseOptions
lm=vision.FaceLandmarker.create_from_options(vision.FaceLandmarkerOptions(base_options=BaseOptions(model_asset_path="face_landmarker.task"),num_faces=1,min_face_detection_confidence=0.1,min_face_presence_confidence=0.1))
def detect(img, box, up):
    x0,y0,x1,y1=box; c=img[y0:y1,x0:x1]; c=cv2.resize(c,None,fx=up,fy=up,interpolation=cv2.INTER_CUBIC)
    r=lm.detect(mp.Image(image_format=mp.ImageFormat.SRGB,data=np.ascontiguousarray(cv2.cvtColor(c,cv2.COLOR_BGR2RGB))))
    if not r.face_landmarks: return None
    L=r.face_landmarks[0]; return np.array([[x0+p.x*c.shape[1]/up, y0+p.y*c.shape[0]/up] for p in L])
out={}
for name,f in json.loads(sys.argv[1]).items():
    img=cv2.imread(f"fr/{f:04d}.jpg"); H,W=img.shape[:2]; best=None
    for win in (360,240,160):
      for y in range(0,H-win+1,win//3):
        for x in range(0,W-win+1,win//3):
          P=detect(img,(x,y,x+win,y+win),640/win)
          if P is not None:
            sz=np.ptp(P[:,0]); 
            if best is None or sz>best[0]: best=(sz,P,(x,y,win))
      if best: break
    if best:
        out[name]=best[1].tolist(); P=best[1]
        print(name,f,"face box",P.min(0).round(),P.max(0).round(),"win",best[2])
        im=img.copy()
        for p in P: cv2.circle(im,tuple(int(v) for v in p),1,(0,255,0),-1)
        x0,y0=(P.min(0)-40).astype(int).clip(0); x1,y1=(P.max(0)+40).astype(int)
        cv2.imwrite(f"t/face_{name}.jpg",cv2.resize(im[y0:y1,x0:x1],(300,int(300*(y1-y0)/(x1-x0)))))
    else: print(name,"none")
json.dump(out,open("faces.json","w"))
