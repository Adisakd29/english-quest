"""ตัวช่วยร่วมของ e2e ที่ต้องตั้งนาฬิกาเซิร์ฟเวอร์ (libfaketime) — newyear_e2e.py · calm_daynight_e2e.py · calm_lantern_e2e.py"""
import os, random, subprocess, sys, time, json
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
PORT = 3101; URL = f'http://localhost:{PORT}'; DB = 'postgresql://postgres:postgres@localhost:5432/eq_dev'
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
WIDTHS = [int(x) for x in os.environ.get('NY_SIZES', '390,820,1280,1920').split(',')]
sql = lambda q: subprocess.run(['psql', DB, '-tAc', q], capture_output=True, text=True).stdout.strip()
REG = """async (n)=>{const r=await fetch('/api/auth/register',{credentials:'omit',method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:n,email:n+'@gmail.com',password:'password123'})});return r.json()}"""
CLEAN = "()=>document.querySelectorAll('.modal-overlay').forEach(m=>{if(!m.querySelector('.ev-ch-choices,.ev-res,.hf-dialog'))m.remove()})"
no_overflow = "()=>document.documentElement.scrollWidth<=innerWidth+1"
ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
FAILS = []
def ok(c, m):
  print(('PASS ' if c else 'FAIL ') + m, flush=True)
  if not c: FAILS.append(m)

proc = None
def server(at_utc):
  """เปิดเซิร์ฟเวอร์ :3101 ที่นาฬิกาเริ่มจาก at_utc (เดินต่อตามจริง)"""
  global proc
  stop()
  env = dict(os.environ, DATABASE_URL=DB, JWT_SECRET='devsecret', PORT=str(PORT), PUSH_REMINDERS='off', LEARN_MIN_HUMAN_MS='0', FAKETIME_DONT_RESET='1', TZ='UTC')
  proc = subprocess.Popen(['faketime', '-f', '@' + at_utc, 'node', '--require', './test/helpers/dns-stub.js', 'server.js'], cwd=ROOT, env=env,
                          stdout=open('/tmp/ny_server.log', 'w'), stderr=subprocess.STDOUT, start_new_session=True)
  for _ in range(120):
    try:
      if subprocess.run(['curl', '-s', '-o', '/dev/null', '-w', '%{http_code}', URL + '/api/health'], capture_output=True, text=True).stdout in ('200', '404'): break
    except Exception: pass
    time.sleep(0.5)
  time.sleep(1.5)
def stop():
  global proc
  if proc:
    os.killpg(proc.pid, 15); proc.wait(); proc = None

async def login(b, w, name):
  mob = w < 900
  ctx = await b.new_context(viewport={'width': w, 'height': 860 if w < 1900 else 1080}, service_workers='block', is_mobile=mob, has_touch=mob)
  pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
  await pg.goto(URL, timeout=90000)
  r = await pg.evaluate(REG, name)
  await pg.evaluate("t=>{localStorage.setItem('wq_token',t);localStorage.setItem('eq_pwa',JSON.stringify({snoozeUntil:Date.now()+9e8}))}", r['token'])
  await pg.reload(); await pg.wait_for_timeout(2500); await pg.evaluate(CLEAN)
  return ctx, pg, r['user']['id'], errs

