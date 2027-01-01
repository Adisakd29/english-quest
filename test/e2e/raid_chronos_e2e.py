"""
v1.43.0 World Raid ช่วงปีใหม่ 2570 — บอสเทศกาล Chronos, Guardian of Time (เบราว์เซอร์จริง · ช่วงกิจกรรมตามค่าเริ่มต้น 30 ธ.ค.–10 ม.ค.)
  - สถานะ Raid บอกโมเดล boss-chronos + ฉาก arena-clocktower + ภาพ 2D chronos.webp · หน้า Raid โหลดไฟล์จริง เล่นท่า 10 คลิป · 4 ความกว้าง
  - (เดิม: ผู้ดูแลเปลี่ยนตระกูลบอสปัจจุบันเป็น shadow ผ่าน API ผู้ดูแลจริง (ต้องใส่เหตุผล · บันทึก Audit Log) → จบแล้วเปลี่ยนกลับ
  - ผู้ใช้ทั่วไปเปลี่ยนไม่ได้ (403)
  - หน้า Raid โหลดโมเดล boss-shadow + ฉาก arena-shadow-tower จริง (WebGL) · ชื่อบอส · Animation ครบ 10 คลิป
  - โหมด 2D สำรองใช้ภาพ shadow.webp ที่มีอยู่จริง
  - 390 · 820 · 1280 · 1920 · ไม่ล้นแนวนอน · ไม่มี JS error · ภาพหน้าจอเก็บไว้ตรวจด้วยตา
"""
import asyncio, json, os, random, subprocess, urllib.request
from playwright.async_api import async_playwright
URL = os.environ.get('EQ_URL', 'http://localhost:3100'); DB = os.environ.get('EQ_DB', 'postgresql://postgres:postgres@localhost:5432/eq_dev')
OUT = os.environ.get('SHOT_DIR', '/tmp')
FAILS = []
def ok(c, m):
  print(('PASS ' if c else 'FAIL ') + m, flush=True)
  if not c: FAILS.append(m)
sql = lambda q: subprocess.run(['psql', DB, '-tAc', q], capture_output=True, text=True).stdout.strip()
def call(method, path, token=None, body=None):
  req = urllib.request.Request(URL + '/api' + path, method=method, data=json.dumps(body).encode() if body is not None else None,
                               headers={'Content-Type': 'application/json', **({'Authorization': f'Bearer {token}'} if token else {})})
  try:
    with urllib.request.urlopen(req, timeout=20) as r: return r.status, json.loads(r.read() or b'null')
  except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b'null')
def user(prefix):
  n = '%s%d' % (prefix, random.randint(100000, 999999))
  st, r = call('POST', '/auth/register', body={'username': n, 'email': n + '@gmail.com', 'password': 'password123'})
  return n, r['token']

async def main():
  nu, tok = user('cr')
  st, s1 = call('GET', '/raid/state', tok)
  a = s1['boss'].get('assets') or {}
  ok(s1['boss'].get('skin') == 'newyear' and 'boss-chronos' in (a.get('boss') or '') and 'arena-clocktower' in (a.get('arena') or '') and a.get('art') == '/img/raid/chronos.webp',
     f"สถานะบอกโมเดล/ฉาก/ภาพของ Chronos ({s1['boss'].get('nameEn')} · {a})")
  async with async_playwright() as p:
    b = await p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    for w, h in [(int(x.split('x')[0]), int(x.split('x')[1])) for x in os.environ.get('CR_SIZES', '390x844,820x1180,1280x800,1920x1080').split(',')]:
      tag = f'[{w}]'
      ctx = await b.new_context(viewport={'width': w, 'height': h}, service_workers='block', is_mobile=w < 900, has_touch=w < 900)
      pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
      await pg.add_init_script(f"localStorage.setItem('wq_token','{tok}');localStorage.setItem('eq_pwa',JSON.stringify({{snoozeUntil:Date.now()+9e8}}))")
      await pg.goto(URL); await pg.wait_for_timeout(3000)
      await pg.evaluate("()=>document.querySelectorAll('.modal-overlay').forEach(m=>m.remove())")
      await pg.evaluate("()=>EQApp.navigateTo('raid')")
      try: await pg.wait_for_function("()=>{const s=EQRaid._state();return s.scene&&s.scene.clip&&s.scene.clip!=='spawn'}", timeout=45000)
      except Exception: pass
      await pg.wait_for_timeout(2500)
      st3 = await pg.evaluate("()=>{const s=EQRaid._state();return {mode:s.mode3d,clip:s.scene&&s.scene.clip,clips:s.scene&&s.scene.clips,title:document.getElementById('rd-title').textContent}}")
      ok('Chronos' in st3['title'], f"{tag} ชื่อบอส: {st3['title']}")
      ok(st3['clip'], f"{tag} ฉาก 3D จริงเล่นท่า {st3['clip']} (mode {st3['mode']})")
      if st3.get('clips') is not None: ok(len(st3['clips']) == 10, f"{tag} Animation ครบ 10 คลิป")
      net = await pg.evaluate("()=>performance.getEntriesByType('resource').map(e=>e.name).filter(n=>/assets\\/raid\\//.test(n)).map(n=>n.split('/').pop())")
      ok(any(n.startswith('boss-chronos.') for n in net) and any(n.startswith('arena-clocktower.') for n in net), f'{tag} โหลดไฟล์โมเดล/ฉากจริง {net}')
      ov = await pg.evaluate("()=>document.documentElement.scrollWidth - window.innerWidth")
      ok(ov <= 1, f'{tag} ไม่ล้นแนวนอน ({ov})')
      await pg.screenshot(path=f'{OUT}/chronos_{w}.png')
      ok(not errs, f'{tag} ไม่มี JavaScript error {errs[:2]}')
      await ctx.close()
    ctx = await b.new_context(); pg = await ctx.new_page()
    r = await pg.goto(URL + '/img/raid/chronos.webp')
    ok(r.status == 200 and 'image/webp' in (r.headers.get('content-type') or ''), f'ภาพ 2D สำรอง chronos.webp ({r.status})')
    await b.close()
  print('\nFAILS', len(FAILS))
  for f in FAILS: print(' -', f)
asyncio.run(main())
