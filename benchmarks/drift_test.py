"""Browser regression for optical flow on a generated sequence with known motion."""
from functools import partial
from http.server import ThreadingHTTPServer
import os
from threading import Thread
import unittest

from playwright.sync_api import sync_playwright

if __package__:
    from .camera import Quiet, ROOT
else:
    from camera import Quiet, ROOT


# This scene uses no broadcast frames, calibration marks or detector outputs.
# A known pan, roll and zoom change both axes of a seeded texture. A static
# score ribbon intentionally contributes strong, misleading corner features.
SEQUENCE = r"""overlay => {
  const canvas = () => Object.assign(document.createElement('canvas'), {width:640,height:360});
  const texture=canvas(), b=texture.getContext('2d');
  let state=111;
  const random=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296);
  b.fillStyle='#333';b.fillRect(0,0,640,360);
  for (let i=0;i<570;i++) {
    b.fillStyle=random()>.5?'#aaa':'#ddd';
    b.fillRect(random()*640, random()*360, 3+random()*11, 3+random()*10);
  }
  const c=canvas().getContext('2d',{willReadFrequently:true});
  function frame(i) {
    c.save();
    c.fillStyle='#222';c.fillRect(0,0,640,360);
    c.translate(320-3.2*i,180+1.1*i);
    c.rotate(-0.002*i);
    c.scale(1+.003*i,1+.003*i);
    c.translate(-320,-180);
    const world=c.getTransform();
    c.drawImage(texture,0,0);
    c.restore();
    if (overlay) {
      c.fillStyle='black'; c.fillRect(0,0,640,53);
      c.fillStyle='white';
      // Geometric symbols keep this deterministic across font installations.
      for(let x=12;x<630;x+=18) {
        c.fillRect(x,7,8,13);
        c.fillRect(x,32,10,7);
      }
    }
    const source=cv.matFromImageData(c.getImageData(0,0,640,360));
    const gray=new cv.Mat();
    cv.cvtColor(source,gray,cv.COLOR_RGBA2GRAY);source.delete();
    return {gray,world};
  }
  let old=frame(0), H=[1,0,0,0,1,0,0,0], errors=[];
  for(let i=1;i<=24;i++){
    const next=frame(i);
    const step=align(old.gray,next.gray,[]);
    old.gray.delete();old=next;
    if(!step) throw new Error('Lost transform at step '+i);
    H=compose(H,step.H);
    for(const x of [150,320,510])for(const y of [90,180,270]){
      const p=next.world.transformPoint({x,y});
      const [u,v]=project(H,p.x/640,p.y/360);
      errors.push(Math.hypot(640*u-x,360*v-y));
    }
  }
  old.gray.delete();
  errors.sort((a,b)=>a-b);
  return {count:errors.length,median:(errors[107]+errors[108])/2,worst:errors.at(-1)};
}"""


class DriftTest(unittest.TestCase):
    def test_generated_camera_motion(self):
        handler = partial(Quiet, directory=str(ROOT / "dist"))
        with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as pw:
            Thread(target=server.serve_forever, daemon=True).start()
            try:
                browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"),
                                             args=["--enable-unsafe-swiftshader"])
                page = browser.new_page()
                page.goto(f"http://127.0.0.1:{server.server_port}")
                page.wait_for_function("!!window.cv?.Mat && !!window.align", timeout=60000)
                for overlay in [False, True]:
                    with self.subTest(overlay=overlay):
                        result = page.evaluate(SEQUENCE, overlay)
                        print("Synthetic motion, overlay", overlay, result)
                        self.assertEqual(result["count"], 216)
                        self.assertLess(result["median"], 1.0)
                        self.assertLess(result["worst"], 2.0)
                browser.close()
            finally:
                server.shutdown()


if __name__ == "__main__":
    unittest.main()
