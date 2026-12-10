"""
v1.29.1 บทเรียนคำศัพท์: ทุกข้อแบบเลือกตอบมี 5 ตัวเลือก (ผู้ใช้แจ้ง 4 ธ.ค. "ยังมีบั๊ก 4 ตัวเลือกในบางอัน" — ข้อทายคำ C1 มี 4 ตัวเลือก ขณะที่ข้อความหมายมี 5)
  - ผู้ใช้ใหม่ · ตั้งคำ C1 40 คำให้ผ่านแล้วและถึงกำหนดทบทวน (ฐานข้อมูลทดสอบ) → เปิด "ทบทวนคำถึงกำหนด" จากหน้าเว็บ
  - ตอบไปเรื่อย ๆ: ทุกข้อ (ทายคำ / เติมคำ / ความหมาย) มี 5 ตัวเลือก · ตัวเลือกสุดท้ายอยู่ในจอ · ไม่ล้นแนวนอน · ไม่มี JS error
  - 390 / 820 / 1280 / 1920
"""
import asyncio, json, os, random, subprocess, sys
from playwright.async_api import async_playwright
URL = os.environ.get('EQ_URL', 'http://localhost:3100'); DB = os.environ.get('EQ_DB', 'postgresql://postgres:postgres@localhost:5432/eq_dev')
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
sql = lambda q: subprocess.run(['psql', DB, '-tAc', q], capture_output=True, text=True).stdout.strip()
REG = """async (n)=>{const r=await fetch('/api/auth/register',{credentials:'omit',method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:n,email:n+'@gmail.com',password:'password123'})});return r.json()}"""
CLEAN = "()=>document.querySelectorAll('.modal-overlay').forEach(m=>m.remove())"
FAILS = []
def ok(c, m):
  print(('PASS ' if c else 'FAIL ') + m, flush=True)
  if not c: FAILS.append(m)

def c1_ids():
  js = "const ws=require('./utils/wordStore');(async()=>{await ws.ready();console.log(JSON.stringify(ws.getLevelWords('C1').filter(w=>w.thai&&ws.CONTENT_CATEGORIES.has(w.category)).slice(0,40).map(w=>w.id)));process.exit(0)})()"
  out = subprocess.run(['node', '-e', js], cwd=ROOT, capture_output=True, text=True, env={**os.environ, 'DATABASE_URL': DB}).stdout.strip().splitlines()
  return json.loads(out[-1])

async def run(b, w, h, ids):
  tag = f'[{w}]'
  ctx = await b.new_context(viewport={'width': w, 'height': h}, service_workers='block', is_mobile=w < 900, has_touch=w < 900)
  pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
  await pg.goto(URL, timeout=90000)
  r = await pg.evaluate(REG, 'v5%d' % random.randint(100000, 999999)); uid = r['user']['id']
  arr = ','.join("'%s'" % i for i in ids)
  sql(f"""INSERT INTO word_progress (user_id, word_id, level, status, ever_known, srs_reps, srs_interval, srs_ease, srs_due_at, times_seen, times_correct)
    SELECT {uid}, x, 'C1', 'learning', TRUE, 1, 1, 2.5, NOW() - INTERVAL '1 hour', 1, 1 FROM unnest(ARRAY[{arr}]::text[]) x ON CONFLICT DO NOTHING""")
  await pg.evaluate("t=>{localStorage.setItem('wq_token',t);localStorage.setItem('eq_pwa',JSON.stringify({snoozeUntil:Date.now()+9e8}))}", r['token'])
  await pg.reload(); await pg.wait_for_timeout(2500); await pg.evaluate(CLEAN)
  await pg.evaluate("()=>EQApp.openDueReview()"); await pg.wait_for_selector('#quiz-choices button', timeout=15000); await pg.wait_for_timeout(500)
  counts = {}; shot = False; inview = True
  for _ in range(12):
    await pg.evaluate(CLEAN)
    n = await pg.locator('#quiz-choices button').count()
    if n == 0: break   # สะกดคำ (พิมพ์) — ไม่มีตัวเลือก
    body = await pg.locator('#screen-game').inner_text()
    t = 'ทายคำ' if 'ทายคำ' in body else 'เติมคำ' if 'เติมคำ' in body else 'ความหมาย'
    counts.setdefault(t, set()).add(n)
    last = await pg.evaluate("()=>{const b=[...document.querySelectorAll('#quiz-choices button')].pop();b.scrollIntoView({block:'nearest'});const r=b.getBoundingClientRect();return r.bottom<=innerHeight+1&&r.top>=0}")
    inview = inview and last
    if t == 'ทายคำ' and not shot:
      await pg.screenshot(path=f'{OUT}/vocab5_{w}.png'); shot = True
    ok(await pg.evaluate("()=>document.documentElement.scrollWidth<=innerWidth+1"), f'{tag} {t} ไม่ล้นแนวนอน') if not shot or t == 'ทายคำ' else None
    await pg.locator('#quiz-choices button').first.click(); await pg.wait_for_timeout(450)
    nx = pg.locator('#btn-quiz-next')
    if not await nx.is_visible(): break
    await nx.click(); await pg.wait_for_timeout(450)
  summary = {k: sorted(v) for k, v in counts.items()}
  ok('ทายคำ' in counts and all(v == {5} for v in counts.values()), f'{tag} ทุกข้อแบบเลือกตอบมี 5 ตัวเลือก {summary}')
  ok(inview, f'{tag} ตัวเลือกที่ 5 เลื่อนเข้ามาในจอได้')
  ok(not errs, f'{tag} ไม่มี JS error {errs[:2]}')
  await ctx.close()

async def main():
  os.makedirs(OUT, exist_ok=True)
  ids = c1_ids()
  async with async_playwright() as p:
    b = await p.chromium.launch()
    for w, h in [(390, 844), (820, 1180), (1280, 860), (1920, 1080)]: await run(b, w, h, ids)
    await b.close()
  print('\nRESULT:', 'ALL PASS' if not FAILS else f'{len(FAILS)} FAIL')
  for f in FAILS: print(' -', f)
  sys.exit(1 if FAILS else 0)
asyncio.run(main())
