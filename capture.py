"""From the root, python verify.py capture.py after building the renderer. Requires FFmpeg."""
import subprocess,base64
p.evaluate("""async()=>{await document.fonts.ready; view(0);window.points=[];window.shoot=async i=>{
 let t=i/25;sky(t);return $('webgl').toDataURL('image/jpeg',.95).split(',')[1]
}}""")
with subprocess.Popen(['ffmpeg','-loglevel','error','-y','-f','image2pipe','-framerate','25','-i','pipe:0','-pix_fmt','yuv420p','-vcodec','libx264','-crf','18','-movflags','faststart','sideline.mp4'],stdin=subprocess.PIPE) as proc:
 for i in range(501):
  frame=base64.b64decode(p.evaluate("shoot("+str(i)+")"))
  if i%100==0:
   print(i,flush=True);Path('/tmp/frame%d.jpg'%i).write_bytes(frame)
  proc.stdin.write(frame)
 proc.stdin.close()
 if proc.wait():raise RuntimeError('Render encode failed')
Path('projection.json').write_text(json.dumps(p.evaluate('window.points'),separators=(',',':')))
