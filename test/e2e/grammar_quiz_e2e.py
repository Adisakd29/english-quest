"""
v1.28.1 แบบทดสอบท้ายบทแกรมม่า (4 ตัวเลือก 10 ข้อ ง่าย → ยาก) — E2E เบราว์เซอร์จริง 390 / 820 / 1280 / 1920
  - ผู้ใช้ใหม่เรียนถึงขั้นสุดท้าย (ตั้ง current_step ในฐานข้อมูลทดสอบ) → เปิดบทเรียนจริง
  - ขั้นสุดท้ายชื่อ "Final Quiz" · 10 ข้อ · ข้อละ 4 ตัวเลือก · ป้ายระดับเรียง ง่าย×3 → ปานกลาง×4 → ยาก×3
  - ตอบทุกข้อผ่านหน้าเว็บ (เลือกตัวเลือกที่ถูกจากคลัง — ตำแหน่งที่เห็นถูกสลับ) → ได้คำอธิบายภาษาไทย → หน้าสรุปบอกผลแยกตามระดับ → จบบท
  - ไม่ล้นแนวนอน · ไม่มี JS error · ภาพหน้าจอเก็บไว้ตรวจด้วยตา
"""
import asyncio, json, os, random, subprocess, sys
from playwright.async_api import async_playwright
URL = os.environ.get('EQ_URL', 'http://localhost:3100'); DB = os.environ.get('EQ_DB', 'postgresql://postgres:postgres@localhost:5432/eq_dev')
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
T = os.environ.get('GQ_TOPIC', 'a1-verb-to-be')
REG = """async (n)=>{const r=await fetch('/api/auth/register',{credentials:'omit',method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:n,email:n+'@gmail.com',password:'password123'})});return r.json()}"""
FAILS = []
def ok(c, m):
  print(('PASS ' if c else 'FAIL ') + m, flush=True)
  if not c: FAILS.append(m)
sql = lambda q: subprocess.run(['psql', DB, '-tAc', q], capture_output=True, text=True).stdout.strip()
QUIZ = {q['id']: q for q in json.load(open(os.path.join(ROOT, 'data', 'grammar-curriculum', 'topics', T + '.json')))['quiz']}

async def run(b, w, h):
  tag = f'[{w}]'
  ctx = await b.new_context(viewport={'width': w, 'height': h}, service_workers='block', is_mobile=w < 900, has_touch=w < 900)
  pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
  await pg.goto(URL, timeout=90000)
  r = await pg.evaluate(REG, 'gq%d' % random.randint(100000, 999999))
  uid = r['user']['id']
  await pg.evaluate("t=>{localStorage.setItem('wq_token',t);localStorage.setItem('eq_pwa',JSON.stringify({snoozeUntil:Date.now()+9e8}))}", r['token'])
  sql(f"INSERT INTO grammar_lessons (user_id, topic_id, current_step, run_no) VALUES ({uid}, '{T}', 11, 1) ON CONFLICT (user_id, topic_id) DO UPDATE SET current_step = 11")
  await pg.reload(); await pg.wait_for_timeout(2500)
  await pg.evaluate("()=>document.querySelectorAll('.modal-overlay').forEach(m=>m.remove())")
  await pg.evaluate(f"()=>EQGrammar.open('lesson','{T}')")
  await pg.wait_for_selector('.lk-item', timeout=15000); await pg.wait_for_timeout(400)
  step = await pg.evaluate(f"()=>EQApp.api('/gl/lessons/{T}/steps/11')")
  head = await pg.evaluate("()=>document.querySelector('#screen-gl-lesson').innerText")
  ok('Final Quiz' in head or 'แบบทดสอบท้ายบท' in head, f'{tag} ขั้นสุดท้ายเป็นแบบทดสอบท้ายบท')
  levels = []; expl = 0
  for i in range(10):
    meta = await pg.locator('.lk-item .gl-item-meta').inner_text()
    ok(f'ข้อ {i + 1}/10' in meta, f'{tag} ข้อ {i + 1}/10') if i in (0, 9) else None
    levels.append((await pg.locator('.lk-item .gl-qlv').inner_text()).strip())
    choices = await pg.locator('.lk-item .gl-choice').all_inner_texts()
    if i == 0: ok(len(choices) == 4, f'{tag} 4 ตัวเลือก ({len(choices)})')
    if i == 0: await pg.screenshot(path=f'{OUT}/gq_q1_{w}.png', full_page=False)
    await pg.evaluate("()=>document.querySelectorAll('.modal-overlay').forEach(m=>m.remove())")   # หน้าต่างเลเวลอัป/Badge ที่เด้งระหว่างทำ
    x = step['content']['items'][i]; item = QUIZ[x['id']]
    shown = x['choices'].index(item['choices'][item['answer']])
    await pg.locator(f'.lk-item .gl-choice[data-k="{shown}"]').click()
    await pg.locator('.lk-item [data-submit]').click()
    await pg.wait_for_selector('.lk-item [data-fb] *', timeout=8000)
    fb = await pg.locator('.lk-item [data-fb]').inner_text()
    if any('฀' <= ch <= '๿' for ch in fb): expl += 1
    if i == 9: await pg.screenshot(path=f'{OUT}/gq_q10_{w}.png', full_page=False)
    ok(await pg.evaluate("()=>document.documentElement.scrollWidth<=innerWidth+1"), f'{tag} ข้อ {i + 1} ไม่ล้นแนวนอน') if i in (0, 9) else None
    await pg.evaluate("()=>document.querySelectorAll('.modal-overlay').forEach(m=>m.remove())")
    await pg.locator('[data-lk-go]').click(); await pg.wait_for_timeout(500)
  ok(levels == ['ง่าย'] * 3 + ['ปานกลาง'] * 4 + ['ยาก'] * 3, f'{tag} ระดับเรียงง่าย → ยาก {levels}')
  ok(expl == 10, f'{tag} มีคำอธิบายภาษาไทยหลังตอบครบ ({expl}/10)')
  await pg.wait_for_timeout(1200)
  body = await pg.evaluate("()=>document.querySelector('#screen-gl-lesson').innerText")
  ok('ผ่าน' in body or 'ถูก' in body, f'{tag} หน้าสรุป/ผลบทเรียน')
  await pg.screenshot(path=f'{OUT}/gq_done_{w}.png', full_page=False)
  ok(not errs, f'{tag} ไม่มี JS error {errs[:2]}')
  await ctx.close()

async def main():
  os.makedirs(OUT, exist_ok=True)
  async with async_playwright() as p:
    b = await p.chromium.launch()
    for w, h in [(390, 844), (820, 1180), (1280, 860), (1920, 1080)]: await run(b, w, h)
    await b.close()
  print('\nRESULT:', 'ALL PASS' if not FAILS else f'{len(FAILS)} FAIL')
  for f in FAILS: print(' -', f)
  sys.exit(1 if FAILS else 0)
asyncio.run(main())
