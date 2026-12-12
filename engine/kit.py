"""Cut the ball side of the CC0 source and mirror its empty hand for a neutral bind pose."""
import numpy as np,trimesh,sys
m=trimesh.load(sys.argv[1]).to_geometry()
a=np.column_stack([m.vertices,m.vertex_normals,m.visual.uv])
faces=[]
for face in m.faces:
 p=a[face];poly=[]
 for i,b in enumerate(p):
  c=p[i-1]
  if (b[0]>=0)!=(c[0]>=0):poly.append(c+(b-c)*(-c[0]/(b[0]-c[0])))
  if b[0]>=0:poly.append(b)
 for i in range(2,len(poly)):
  tri=np.array([poly[0],poly[i-1],poly[i]])
  faces.extend([tri,tri[::-1]*[-1,1,1,-1,1,1,1,1]])
v,idx=np.unique(np.array(faces,dtype='<f4').reshape(-1,8),axis=0,return_inverse=True)
np.array([len(v)],'<u4').tofile('body.bin')
with open('body.bin','ab') as f:v.tofile(f);idx.astype('<u2').tofile(f)
m.visual.material.baseColorTexture.convert('RGB').resize((1024,1024)).save('kit.jpg',quality=94)
print(len(v),len(faces))
