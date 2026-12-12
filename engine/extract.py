"""Optional high resolution inference pass. No network traffic. See README for weights."""
import sys,json,cv2,torch,hashlib,os
from pathlib import Path
from ultralytics import YOLO
import numpy as np,onnxruntime as ort
def run(video,weights,out,hz=5):
 torch.set_num_threads(min(4,os.cpu_count() or 1))
 cap=cv2.VideoCapture(video)
 fps=cap.get(cv2.CAP_PROP_FPS)
 if not fps:raise ValueError("Could not open film")
 models=[]
 for file,sha in [('pose.pt','c6fa93dd1ee4a2c18c900a45c1d864a1c6f7aba75d84f91648a30b7fb641d212'),('ball_detector_2.pt','01e0d38cee7735366f5ba5e5a0ae77adc25006cfa3cd5d364789414cc76398ea'),('court_keypoints_detector_2.pt','f6263105e5c2338fafcfd5a6fefd7d1d441e87364635e918dfdbb849f2df1377')]:
  p=Path(weights)/file
  if not p.exists() and file.startswith('court'):models.append(None);continue
  with open(p,'rb') as f:
   if hashlib.file_digest(f,'sha256').hexdigest()!=sha:raise ValueError('Unexpected model: '+file)
  models.append(YOLO(p))
 opt=ort.SessionOptions();opt.intra_op_num_threads=3
 net=ort.InferenceSession(str(Path(__file__).resolve().parents[1]/'yolov8n.onnx'),sess_options=opt,providers=['CPUExecutionProvider'])
 frames=[];i=0
 while True:
  ok,img=cap.read()
  if not ok:break
  i+=1
  if i-1<round(len(frames)*fps/hz):continue
  h,w=img.shape[:2];r=min(960/w,540/h);a=cv2.resize(img,(round(w*r),round(h*r)));h,w=a.shape[:2]
  img=np.zeros((540,960,3),np.uint8);img[(540-h)//2:(540-h)//2+h,(960-w)//2:(960-w)//2+w]=a
  frame={'t':round((i-1)/fps,5),'boxes':[]}
  for j,model in enumerate(models):
   if model is None or j==2 and len(frames)%3:continue
   res=model(img,imgsz=[800,960,640][j],conf=[.22,.05,.25][j],verbose=False)[0]
   if j==2:
    if len(res.boxes):frame['court']=res.keypoints.data[0].numpy().round(3).tolist()
    continue
   for k,(x,y,u,v,c,cl) in enumerate(res.boxes.data.tolist()):
    if cl!=0:continue
    b=dict(x=(x+u)/1920,y=(y+v)/1080 if j else v/540,w=(u-x)/960,h=(v-y)/540,score=c,ball=bool(j))
    if j==0:
     b['pose']=res.keypoints.data[k].numpy().round(3).tolist()
    frame['boxes'].append(b)
  padded=cv2.copyMakeBorder(cv2.resize(img,(640,360)),140,140,0,0,cv2.BORDER_CONSTANT,value=(114,114,114))
  output=net.run(None,{net.get_inputs()[0].name:cv2.dnn.blobFromImage(padded,1/255,swapRB=True)})[0][0].T
  for entry in output[output[:,4]>.30]:
   x,y,w,h,prob=map(float,entry[:5])
   frame['boxes'].append(dict(x=x/640,y=(y-140+h/2)/360,w=w/640,h=h/360,score=prob,ball=False))
  frames.append(frame)
  if len(frames)%20==0:print(len(frames),'samples',flush=True)
 json.dump(dict(extraction=2,hz=hz,fps=fps,duration=i/fps,frames=frames),open(out,'w'),separators=(',',':'))
if __name__=='__main__':run(*sys.argv[1:4])
