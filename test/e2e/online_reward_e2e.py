"""
v1.30.0 รางวัลออนไลน์ประจำวัน — หน้าเว็บจริง (390 / 820 / 1280 / 1920)
  - หน้าแรก: เควสต์ "ออนไลน์ครบ 15/30/60 นาที" แสดงในแผงเควสต์ (หน่วย "นาที" · สถานะ "กำลังนับ") · เควสต์เดิมยังอยู่
  - สัญญาณอัตโนมัติ: เปิดแอปแล้วรอจริง ~65 วินาที (เฉพาะ 1280) → เวลาในฐานข้อมูลเพิ่ม ~60 วินาที
  - ถึงขั้น (ตั้งเวลาในฐานข้อมูล = 15 นาที แล้วส่งสัญญาณ) → แจ้งเตือน + การ์ดเปลี่ยนเป็น "รับรางวัล" โดยไม่โหลดหน้าใหม่
  - กดรับ → EXP +10 · Coin +5 ในฐานข้อมูล · การ์ดเป็น "รับแล้ว" · โหลดใหม่ยังเป็นรับแล้ว
  - ไม่ล้นแนวนอน · ไม่มี JS error
"""
import asyncio, os, random, subprocess, sys
from playwright.async_api import async_playwright
URL = os.environ.get('EQ_URL', 'http://localhost:3100'); DB = os.environ.get('EQ_DB', 'postgresql://postgres:postgres@localhost:5432/eq_dev')
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
sql = lambda q: subprocess.run(['psql', DB, '-tAc', q], capture_output=True, text=True).stdout.strip()
REG = """async (n)=>{const r=await fetch('/api/auth/register',{credentials:'omit',method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:n,email:n+'@gmail.com',password:'password123'})});return r.json()}"""
CLEAN = "()=>document.querySelectorAll('.modal-overlay').forEach(m=>m.remove())"
NOANIM = '*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}'
TODAY = "(NOW() AT TIME ZONE 'Asia/Bangkok')::date"
FAILS = []
def ok(c, m):
  print(('PASS ' if c else 'FAIL ') + m, flush=True)
  if not c: FAILS.append(m)

async def run(b, w, h):
  tag = f'[{w}]'
  ctx = await b.new_context(viewport={'width': w, 'height': h}, service_workers='block', is_mobile=w < 900, has_touch=w < 900)
  pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
  await pg.goto(URL, timeout=90000)
  r = await pg.evaluate(REG, 'ol%d' % random.randint(100000, 999999)); uid = r['user']['id']
  await pg.evaluate("t=>{localStorage.setItem('wq_token',t);localStorage.setItem('eq_pwa',JSON.stringify({snoozeUntil:Date.now()+9e8}))}", r['token'])
  await pg.reload(); await pg.add_style_tag(content=NOANIM); await pg.wait_for_timeout(2500); await pg.evaluate(CLEAN)
  await pg.evaluate("()=>EQApp.navigateTo('home')")
  await pg.wait_for_selector('[data-gq="dq:online10"]', timeout=20000)
  ok(await pg.locator('[data-gq^="dq:online"]').count() == 4, f'{tag} เควสต์ออนไลน์ 4 ขั้น')
  ok(await pg.locator('[data-gq="dq:answers"]').count() == 1, f'{tag} เควสต์เดิมยังอยู่')
  # v1.30.0 การ์ดเดียว: หลอด progress + จุดรางวัล 4 ขั้น
  ok(await pg.locator('[data-gq-online]').count() == 1, f'{tag} การ์ดเวลาออนไลน์ใบเดียว')
  card = await pg.locator('[data-gq-online]').inner_text()
  nodes = await pg.locator('[data-gq-online] .ol-node').all_inner_texts()
  ok('กำลังนับ' in card and len(nodes) == 4 and '10 นาที' in nodes[0] and '+15' in nodes[0] and '2 ชม.' in nodes[3] and '+60' in nodes[3], f'{tag} จุดรางวัล 10 นาที–2 ชม. พร้อมรางวัล')
  ok(await pg.locator('[data-gq-online] .ol-bar[role="progressbar"][aria-valuemax="120"]').count() == 1, f'{tag} หลอด progress (aria 0–120 นาที)')
  # สัญญาณแรกเมื่อเปิดแอป (~3 วินาที) สร้างแถวของวันนี้
  started = False
  for _ in range(24):
    if sql(f"SELECT COUNT(*) FROM online_time_daily WHERE user_id={uid} AND day={TODAY}") == '1': started = True; break
    await pg.wait_for_timeout(500)
  ok(started, f'{tag} เปิดแอปแล้วเริ่มนับ (มีแถววันนี้)')

  if w == 1280:   # สัญญาณอัตโนมัติจริง (ไม่จำลองเวลา) — ต้องมีการใช้งานภายใน 3 นาที
    for _ in range(7):
      await pg.mouse.move(300 + random.randint(0, 50), 300); await pg.mouse.wheel(0, 30); await pg.wait_for_timeout(10000)
    s = int(sql(f"SELECT seconds FROM online_time_daily WHERE user_id={uid} AND day={TODAY}") or 0)
    ok(55 <= s <= 75, f'{tag} สัญญาณอัตโนมัติหลังใช้งานจริง ~70 วินาที → นับ {s} วินาที')

  await pg.screenshot(path=f'{OUT}/online_home_{w}.png')
  # ---- สลับไปแอปอื่น: หยุดนับ · ไม่ส่งสัญญาณระหว่างอยู่นอกแอป · กลับมาไม่นับช่วงที่หายไป ----
  await pg.mouse.wheel(0, 10)
  await pg.wait_for_function("()=>EQOnline._state().segment", timeout=15000)
  await pg.wait_for_timeout(5200)   # ให้สัญญาณปิดช่วงส่งได้ (ห่างสัญญาณก่อน ≥ 5 วิ)
  b0 = await pg.evaluate("()=>EQOnline._state().beats")
  if w == 1920:   # เดสก์ท็อป: หน้าต่างอื่นทับ (แท็บยังแสดงอยู่แต่ไม่มี focus)
    await pg.evaluate("()=>{ document.hasFocus=()=>false; window.dispatchEvent(new Event('blur')); }")
    how = 'หน้าต่างอื่น (blur)'
  else:           # มือถือ/แท็บ: แอปถูกซ่อน
    await pg.evaluate("()=>{ Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>'hidden'}); document.hasFocus=()=>false; document.dispatchEvent(new Event('visibilitychange')); }")
    how = 'แอปถูกซ่อน (hidden)'
  await pg.wait_for_timeout(1500)
  st = await pg.evaluate("()=>EQOnline._state()")
  ok(st['segment'] is False and st['beats'] == b0 + 1, f'{tag} {how}: ปิดช่วงและส่งสัญญาณปิดช่วง 1 ครั้ง')
  s_leave = int(sql(f"SELECT seconds FROM online_time_daily WHERE user_id={uid} AND day={TODAY}"))
  sql(f"UPDATE online_time_daily SET last_beat = NOW() - interval '60 seconds' WHERE user_id={uid} AND day={TODAY}")   # อยู่แอปอื่น 60 วิ
  await pg.mouse.wheel(0, 10); await pg.wait_for_timeout(11000)   # ผ่าน 1 รอบ tick ขณะอยู่นอกแอป
  ok(await pg.evaluate("()=>EQOnline._state().beats") == b0 + 1, f'{tag} ระหว่างอยู่นอกแอปไม่ส่งสัญญาณ')
  await pg.evaluate("()=>{ delete document.visibilityState; document.hasFocus=()=>true; document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('focus')); }")
  await pg.wait_for_function(f"()=>EQOnline._state().beats >= {b0 + 2} && EQOnline._state().segment", timeout=10000)
  await pg.wait_for_timeout(800)
  s_back = int(sql(f"SELECT seconds FROM online_time_daily WHERE user_id={uid} AND day={TODAY}"))
  ok(s_back == s_leave, f'{tag} กลับมาแล้วไม่นับ 60 วิที่อยู่แอปอื่น ({s_leave} → {s_back})')
  # ถึง 15 นาที → แจ้งเตือน + การ์ดพร้อมรับ (ไม่โหลดหน้าใหม่)
  sql(f"UPDATE online_time_daily SET seconds = 10*60+2, last_beat = NOW() - interval '30 seconds' WHERE user_id={uid} AND day={TODAY}")
  wait = await pg.evaluate("()=>Math.max(0, 16000-(Date.now()-EQOnline._state().lastBeat))")
  await pg.wait_for_timeout(wait)
  await pg.mouse.wheel(0, 20)   # มีการใช้งาน
  await pg.evaluate("()=>EQOnline._beat()")
  # _beat ใช้ force ที่ต้องห่างสัญญาณก่อน ≥15 วิ — รอจนการ์ดเปลี่ยน
  try:
    await pg.wait_for_selector('[data-gq="dq:online10"] [data-gq-claim]', timeout=20000); ready = True
  except Exception: ready = False
  ok(ready, f'{tag} ครบ 10 นาที → การ์ดเปลี่ยนเป็นปุ่มรับรางวัลทันที')
  toast = await pg.locator('.toast').all_inner_texts()
  ok(any('ออนไลน์ครบ 10 นาที' in t for t in toast), f'{tag} แจ้งเตือนครบ 10 นาที')
  exp0 = int(sql(f'SELECT exp FROM users WHERE id={uid}')); bal0 = int(sql(f'SELECT balance FROM coin_wallets WHERE user_id={uid}') or 0)
  await pg.evaluate(CLEAN)
  await pg.locator('[data-gq="dq:online10"] [data-gq-claim]').click()
  await pg.wait_for_selector('[data-gq="dq:online10"].is-claimed', timeout=10000)
  await pg.wait_for_timeout(1200)   # หลังรับ หน้าแรกโหลดข้อมูลใหม่ (700ms)
  await pg.wait_for_timeout(500)
  ok(int(sql(f'SELECT exp FROM users WHERE id={uid}')) - exp0 == 15, f'{tag} รับแล้ว EXP +15')
  fill = await pg.evaluate("()=>parseFloat(document.querySelector('[data-gq-online] .ol-bar > i').style.width)")
  ok(12 <= fill <= 14, f'{tag} หลอดเติมถึงจุด 10 นาที ({fill}%)')
  ok(int(sql(f'SELECT balance FROM coin_wallets WHERE user_id={uid}')) - bal0 == 10, f'{tag} รับแล้ว Coin +10')
  ok(await pg.evaluate("()=>document.documentElement.scrollWidth<=innerWidth+1"), f'{tag} หน้าแรกไม่ล้นแนวนอน')
  card = pg.locator('[data-gq="dq:online10"]')
  await card.scroll_into_view_if_needed(); await pg.wait_for_timeout(300)
  await pg.screenshot(path=f'{OUT}/online_claimed_{w}.png')
  await pg.reload(); await pg.add_style_tag(content=NOANIM); await pg.wait_for_timeout(2500); await pg.evaluate(CLEAN)
  await pg.evaluate("()=>EQApp.navigateTo('home')"); await pg.wait_for_selector('[data-gq="dq:online10"]', timeout=20000)
  ok(await pg.locator('[data-gq="dq:online10"].is-claimed').count() == 1, f'{tag} โหลดใหม่ยังเป็นรับแล้ว')
  ok(await pg.locator('[data-gq="dq:online30"] [data-gq-claim]').count() == 0, f'{tag} ขั้น 30 นาทียังรับไม่ได้')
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
