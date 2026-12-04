import cv2, numpy as np, json, sys
exec(open("findface.py").read().split("out={}")[0])
out=json.load(open("faces.json"))
for name,(f,box) in json.loads(sys.argv[1]).items():
    img=cv2.imread(f"fr/{f:04d}.jpg"); best=None
    X0,Y0,X1,Y1=box
    for win in (200,160,240,120):
      for y in range(Y0,Y1-win+1,win//4):
        for x in range(X0,X1-win+1,win//4):
          P=detect(img,(x,y,x+win,y+win),640/win)
          if P is not None:
            sz=np.ptp(P[:,0]); 
            if best is None or sz>best[0]: best=(sz,P)
    P=best[1]; out[name]=P.tolist(); print(name,P.min(0).round(),P.max(0).round())
    im=img.copy()
    for p in P: cv2.circle(im,tuple(int(v) for v in p),1,(0,255,0),-1)
    x0,y0=(P.min(0)-40).astype(int).clip(0); x1,y1=(P.max(0)+40).astype(int)
    cv2.imwrite(f"t/face_{name}.jpg",cv2.resize(im[y0:y1,x0:x1],(300,int(300*(y1-y0)/(x1-x0)))))
json.dump(out,open("faces.json","w"))
