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
check("""()=>{
const tracks=[0,1].map(()=>({team:0,f:[],k:[],joints:[]}))
const box=(x,j)=>({x,y:.6,h:.28,w:.07,score:.9,lum:140,
  hist:j?[1,0]:[0,1],shades:j?[0,1]:[1,0]})
associate(tracks,[box(.25,0),box(.75,1)],0,null)
for(let i=1;i<50;i++)associate(tracks,[],i*.1,null)
associate(tracks,[box(.3,1),box(.7,0)],5,null)
return tracks[0].f.length===2 && tracks[0].f[1][1]===70 &&
 tracks[1].f[1][1]===30 && tracks.every(p=>p.gallery.length===2)
}""")

# Exercise project pairing through the file picker and real Skycam renderer.
second=p.evaluate("""()=>{
 const H=[94,0,0,0,50,0,0,0];
 const pose=Array.from({length:17},(_,i)=>[45+(i%2?.5:-.5),24,i<5?6:i<11?5:3]);
 function viewFrom([x,y,h]){
  return pose.map(([u,w,z])=>[(x+(u-x)*h/(h-z))*960/94,(y+(w-y)*h/(h-z))*540/50,.96])
 }
 data.camera=[{t:1,H}];data.auto=true;
 $('player').value='0';
 sel().joints=[[1,viewFrom([10,0,20])]];sel().k=[[1,45,24]];
 $('camA').value='10,0,20';$('camB').value='80,5,22';
 return {camera:data.camera,players:[{joints:[[1,viewFrom([80,5,22])]],k:[[1,45,24],[3,46,24]]}]}
}""")
p.set_input_files('#otherFilm',dict(name="second.json",mimeType="application/json",buffer=json.dumps(second).encode()))
p.wait_for_function("sel().stereo?.length===1",timeout=5000)
check("()=>{sky(1);return $('motion').textContent.includes('1 paired 3D')}")
check("()=>{sky(3);return $('motion').textContent.includes('1 second camera')}")
check("()=>{$('observed').checked=true;sky(1);return $('motion').textContent.includes('17 triangulated joints')}")
check("()=>{sky(3);return $('motion').textContent.startsWith('No triangulated')}")
with p.expect_download() as exported:
 p.evaluate("exportJoints()")
assert len(exported.value.path().read_text().splitlines())==18
check("()=>{undo();return !sel().stereo && !sel().alternate}")

# A correction must target the ball even when a player is selected.
p.evaluate("view(4);v.pause();cal=null")
p.select_option("#mode",label="Correct ball")
before=p.evaluate("JSON.stringify(ps().find(q=>q.team===2))")
p.locator("#ink").click(position={"x":50,"y":50})
check("ps().find(q=>q.team===2).sources.some(s=>s[1]==='manual')")
p.evaluate("undo()")
assert p.evaluate("JSON.stringify(ps().find(q=>q.team===2))")==before
print("Ball correction and undo passed")
p.evaluate("""()=>{
  data.auto=true;
  $('player').value='0';
  data.camera=[{t:0},{t:.2},{t:.4},{t:.6}];
  sel().f=[[0,20,30,.8],[.4,24,33,.1,'partial'],[.6,26,35,.7]];
  jump(0);
}""")
p.click("#reviewGap")
p.wait_for_function("Math.abs(time()-.2)<.001 && !v.seeking")
p.locator("#ink").click(position={"x":100,"y":70})
check("sel().f[1][4]==='manual' && sel().f[1][3]===null")
p.click("#reviewGap")
p.wait_for_function("Math.abs(time()-.4)<.001 && !v.seeking")
with p.expect_download() as trackfile:
 p.evaluate("csv()")
import csv
with trackfile.value.path().open() as stream:
 rows=list(csv.DictReader(stream))
assert {'manual','partial','detector'} <= {row['film_source'] for row in rows}
print("Uncertain tag navigation and CSV provenance passed")
