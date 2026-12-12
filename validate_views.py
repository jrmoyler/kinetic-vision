"""Run the checked-in model on the Pose2Sim single-person calibration demo."""
import json
from pathlib import Path
import subprocess
import sys
import xml.etree.ElementTree as ET
import cv2
import numpy as np
import onnxruntime as ort

root = Path(sys.argv[1])
options = ort.SessionOptions()
options.intra_op_num_threads = 3
model = ort.InferenceSession("dist/pose.onnx", options, providers=["CPUExecutionProvider"])
views = []
for camera in ET.parse(root/"Calib.qca.txt").findall(".//camera"):
    intr = {k:float(v) for k,v in camera.find("intrinsic").attrib.items()}
    trans = {k:float(v) for k,v in camera.find("transform").attrib.items()}
    center = np.array([trans[k] for k in "xyz"])/304.8 + [47,25,0]
    R = np.diag([1,-1,-1]) @ np.array([[trans[f"r{i}{j}"] for j in (1,2,3)] for i in (1,2,3)])
    K = np.array([[intr["focalLengthU"],0,intr["centerPointU"]],
                  [0,intr["focalLengthV"],intr["centerPointV"]],[0,0,64]])/64
    D = np.array([intr[k] for k in ("radialDistortion1","radialDistortion2","tangentalDistortion1","tangentalDistortion2")])
    video = cv2.VideoCapture(str(root/(camera.get("serial")+".mp4")))
    w,h = (video.get(k) for k in (3,4))
    scale = min(960/w,540/h)
    stage = np.array([[scale,0,480-scale*w/2],[0,scale,270-scale*h/2],[0,0,1]])
    P = stage @ K @ R @ np.column_stack((np.eye(3),-center))
    H = np.linalg.inv(P[:,[0,1,3]]) @ np.diag([960,540,1])
    H = (H/H[2,2]).flatten()[:8].tolist()
    frames = []
    for index in range(100):
        ok,frame = video.read()
        assert ok
        if index%5: continue
        rgb = cv2.cvtColor(cv2.resize(frame,(360,640)),cv2.COLOR_BGR2RGB)
        padded = np.pad(rgb,((0,0),(140,140),(0,0)),constant_values=114)
        inp = padded.transpose(2,0,1)[None].astype(np.float32)/255
        result = model.run(None,{model.get_inputs()[0].name:inp})[0][0]
        candidate = result[:,result[4].argmax()]
        pose = candidate[5:].reshape(17,3).astype(float)
        xy = (pose[:,:2]-[140,0])*3
        pose[:,:2] = cv2.undistortPoints(xy,K,D,P=stage@K).reshape(-1,2)
        frames.append([index/video.get(5),pose.tolist()])
    video.release()
    views.append(dict(center=center.tolist(),P=P.tolist(),joints=frames,
                      camera=[dict(t=t,H=H) for t,_ in frames]))
output = subprocess.check_output(["node","--input-type=module","-e", """
import {reconstruct} from './stereo.mjs';
import fs from 'node:fs';
const [a,b]=JSON.parse(fs.readFileSync(0,'utf8'));
console.log(JSON.stringify(reconstruct(a,b,a,b,a.center,b.center,0)));
"""],input=json.dumps(views).encode())
pairs = dict(json.loads(output))
print("Paired frames",len(pairs))
assert len(pairs)>=15
for view in views[2:]:
    errors=[]
    for t,pose in view["joints"]:
        if t not in pairs: continue
        for q,p in zip(pose,pairs[t]):
            if p is None or q[2]<.55:continue
            x,y,z=np.array(view["P"]) @ [*p[:3],1]
            errors.append(np.linalg.norm([x/z-q[0],y/z-q[1]]))
    assert len(errors)>=150 and np.median(errors)<20
    print("Held-out joint count",len(errors),"median and P90 stage pixels",np.percentile(errors,[50,90]) if errors else "none")

# Simulate complete loss of camera 1 over the middle half of the recording.
output = subprocess.check_output(["node","--input-type=module","-e", """
import {combineViews} from './stereo.mjs';
import fs from 'node:fs';
const [a,b,c]=JSON.parse(fs.readFileSync(0,'utf8'));
a.joints.splice(5,10);
console.log(JSON.stringify(combineViews([a,b,c])));
"""],input=json.dumps(views).encode())
recovered = dict(json.loads(output))
middle = [t for t,_ in views[0]["joints"][5:15]]
errors=[]
for t,pose in views[3]["joints"]:
    if t not in middle or t not in recovered: continue
    for q,p in zip(pose,recovered[t]):
        if p is None or q[2]<.55: continue
        x,y,z=np.array(views[3]["P"]) @ [*p[:3],1]
        errors.append(np.linalg.norm([x/z-q[0],y/z-q[1]]))
print("Camera 1 masked. Recovered frames",sum(t in recovered for t in middle),
      "of 10. Held-out camera 4",len(errors),"joints",
      np.percentile(errors,[50,90]) if errors else "none")

assert sum(t in recovered for t in middle)>=8 and len(errors)>=75 and np.median(errors)<20
