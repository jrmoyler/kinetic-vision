from serve import FilmHandler
from playwright.sync_api import sync_playwright
from pathlib import Path
import threading, http.server,functools,sys,json
class Serve(FilmHandler):
 def log_message(self,*a):pass
http=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Serve,directory='dist'))
threading.Thread(target=http.serve_forever,daemon=True).start()
with sync_playwright() as a:
 b=a.chromium.launch(executable_path=__import__('os').environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'])
 p=b.new_page(viewport={'width':1440,'height':1050})
 errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.on('console',lambda e:print(e.text[:250],flush=True) if e.type=='error' else None)
 p.goto('http://127.0.0.1:'+str(http.server_port)+('/?capture' if sys.argv[1]=='capture.py' else '') if len(sys.argv)<3 else Path(sys.argv[2]).resolve().as_uri(),timeout=90000)
 p.wait_for_function('!!window.drawArena && !!window.cv?.Mat', timeout=60000)
 assert sys.argv[1] in ('checks.py','inference.py','capture.py','broadcast.py','director_check.py')
 exec(Path(sys.argv[1]).read_text())

 assert not errors,errors
