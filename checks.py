def check(js):assert p.evaluate(js),js
check("!!window.drawArena")
check("JSON.stringify(match([[8,1,7],[2,10,5],[9,6,1]]))==='[1,0,2]'")
check("""()=>{let tracks=[0,1].map(i=>({team:0,k:[],f:[],joints:[]}))
for(let i=0;i<10;i++){
let boxes=[0,1].map(j=>({x:j?.77-i*.057:.23+i*.057,y:.54,score:.9,w:.06,h:.3,lum:132,hist:j?[.05,.95]:[.95,.05]}))
if(i===4)boxes.shift();if(i%2)boxes.reverse()
associate(tracks,boxes,i*.2,null)}
return tracks[0].f.length===9&&tracks[1].f.length===10&&tracks[0].f.at(-1)[1]>70&&tracks[1].f.at(-1)[1]<30}""")
check("""()=>{let x=new cv.Mat(360,640,cv.CV_8UC1,new cv.Scalar(0)),y=x.clone()
for(let j=0;j<150;j++){
let u=45+(j*673)%520,v=32+(j*137)%280
cv.circle(x,new cv.Point(u,v),3,new cv.Scalar(236),-1);cv.circle(y,new cv.Point(u+13,v-5),3,new cv.Scalar(236),-1)}
let m=align(x,y,[]);x.delete();y.delete();if(!m)return false;let a=project(m.H,.5,.5);return Math.abs(a[0]*640-307)<1.5&&Math.abs(a[1]*360-185)<1.5}""")
check("""()=>{let I=[1,0,0,0,1,0,0,0],A=[94,0,0,0,50,0,0,0],B=[94,0,2,0,50,0,0,0]
let cam=[{source:'manual',t:0,H:A},{source:'motion',t:.2,H:A,step:I},{source:'manual',t:.4,H:B,step:I}]
refineCamera(cam,[]);return cam[1].H[2]===1&&cam[0].H[2]===0&&cam[2].H[2]===2}""")
check("""()=>{let arc=Array.from({length:13},(_,k)=>[[100+8*k,22+(k-6)**2,24,30]])
let pan=Array.from({length:20},(_,k)=>[[420-12*k,65,20,22]])
return Flight.paths(arc).length>=10&&Flight.paths(pan).length===0}""")
print('Assignment, crossing, occlusion and motion passed',flush=True)
p.evaluate('view(1);jump(3.2)')
p.wait_for_timeout(1000)
check("ps().length===11&&ps().at(-1).f.length===501")
p.screenshot(path='Review.png',full_page=True)
p.evaluate('acb("acb");view(1);jump(4)')
p.wait_for_timeout(900)
p.screenshot(path='Vision.png',full_page=True)
for i in range(5):
 p.evaluate(f'view({i})');p.wait_for_timeout(220)
 if i==2:assert p.locator('tbody tr').count()==10
 if i==3:assert p.locator('#report canvas').count()==10
p.set_viewport_size({'width':390,'height':844})
for i in range(5):
 p.evaluate(f'view({i})');p.wait_for_timeout(160)
 check('document.body.scrollWidth<=390')
print('Views passed')

check('''()=>{const h=[{t:0,x:.3,y:.5},{t:.2,x:.4,y:.4}]
const [x,y]=predictBall(h,.4,[1,0,-.1,0,1,0,0,0])
return Math.abs(x-.565)<1e-6&&Math.abs(y-.335)<1e-6&&predictBall(h,.8,null)===null}''')
check("""()=>{
const pose=Array.from({length:17},()=>[50,50,.9])
pose[5]=[50,30,.9];pose[9]=[70,50,.9]
const box={x:.1,y:.2,h:.3,pose}
if(Motion.angles(pose)[0]!==90 || !Motion.nearHand({x:70/960,y:50/540},[box]))return false
if(Motion.mismatch(box,{...box,x:.2})<=Motion.mismatch(box,box))return false
pose[9][2]=.1
return Motion.angles(pose)[0]===null &&
 !Motion.distributed(Array.from({length:20},(_,i)=>[i/20,i/20])) &&
 Motion.distributed([[0,0],[1,0],[1,1],[0,1]]) &&
 new Set([...document.querySelectorAll('[id]')].map(el=>el.id)).size===document.querySelectorAll('[id]').length
}""")
check("Motion.cameraAt([{t:0},{t:.1}],.09).t===.1 && Motion.cameraAt([{t:0}],.2)===null")
check("""()=>{
 const track=()=>({team:0,k:[],f:[],joints:[]})
 const tracks=[track(),track()]
 const box=(x,side,score=.85)=>({x,y:.6,h:.25,w:.08,lum:130,hist:[1],
    shades:side?[1,0]:[0,1],score})
 associate(tracks,[box(.4,0),box(.6,1)],0,null)
 associate(tracks,[box(.46,0),box(.54,1)],.1,null)
 // Both disappear while crossing. Observations return in reverse order.
 for(let i=2;i<=7;i++)associate(tracks,[],i/10,null)
 associate(tracks,[box(.29,1),box(.71,0)],.8,null)
 if(tracks[0].f.at(-1)[1]!==71||Math.abs(tracks[1].f.at(-1)[1]-29)>1e-6)return false
 const lone=track()
 associate([lone],[box(.3,0,.18)],0,null)
 if(lone.f.length)return false
 associate([lone],[box(.3,0)],.1,null)
 associate([lone],[box(.31,0,.18)],.2,null)
 associate([lone],[box(.78,0,.18)],.3,null)
 return lone.f.length===2
}""")
