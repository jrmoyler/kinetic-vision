import cv2 as c,numpy as np,json
a=json.load(open('game.json'))
out=c.VideoWriter('raw.mp4',c.VideoWriter_fourcc(*'mp4v'),25,(940,530))
for i in range(501):
 im=np.full((530,940,3),(19,25,21),np.uint8)
 for x in range(0,940,47):c.line(im,(x,0),(x,530),(28,40,30))
 for y in range(0,530,47):c.line(im,(0,y),(940,y),(28,40,30))
 co=(79,110,82)
 c.rectangle(im,(1,15),(938,515),co,2);c.line(im,(470,15),(470,515),co,2);c.circle(im,(470,265),60,co,2)
 for x,d in [(0,1),(939,-1)]:
  c.rectangle(im,(x,185),(x+d*190,345),co,2);c.circle(im,(x+d*190,265),60,co,2);c.circle(im,(x+d*50,265),230,co,2)
 for p in a['players']:
  color=[(82,243,99),(235,240,237),(57,144,255)][p['team']]
  path=np.array([[x*10,y*10+15] for t,x,y,*_ in p['k'][max(i-45,0):i+1]],np.int32)
  c.polylines(im,[path],False,tuple(j//2 for j in color),5,c.LINE_AA)
  x,y=path[-1]
  if p['team']==2:c.circle(im,(x,y),10,color,-1);continue
  c.circle(im,(x,y),22,color,-1,c.LINE_AA)
  c.putText(im,p['n'],(x-7*len(p['n']),y+7),0,.69,(10,20,10),2,c.LINE_AA)
 c.putText(im,'ACB   /   Q1    +%.2f s     SKILLCORNER    /    188630'%(i/25),(20,49),0,.58,(205,231,214),1,c.LINE_AA)
 out.write(im)
out.release()
