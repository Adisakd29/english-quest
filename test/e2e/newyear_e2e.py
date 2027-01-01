"""v1.42.0 กิจกรรมปีใหม่ 2570 · Wish Lanterns — ผู้เล่นจริงในเบราว์เซอร์ บนเซิร์ฟเวอร์ที่ตั้งนาฬิกาเป็นวันในกิจกรรม (libfaketime)
   เซิร์ฟเวอร์ทดสอบ :3101 (ฐานข้อมูล eq_dev) — สคริปต์เปิด/ปิดเองทีละช่วงเวลา:
     A) 31 ธ.ค. 2569 23:59:35 เวลาไทย : หน้าโคม = นับถอยหลัง + โคมล็อกทุกดวง · จุดพักใจ = ป้ายนับถอยหลัง → ข้ามเที่ยงคืนแล้วพลุขึ้นจริง (นับพิกเซลสีบนฟ้า) + ข้อความสวัสดีปีใหม่
     B) 2 ม.ค. 2570 10:00 : 4 ความกว้าง — แถวโคม (พร้อม 2 · ล็อก 5) · กดโคมดวงที่ 1 → ตอบ 6 ข้อจริง → โคมติด → รับ 15 Coin · แบนเนอร์ปีใหม่อันแรก · ร้าน: แถบปีใหม่ 3 ชิ้น
     C) 9 ม.ค. 2570 20:00 (ช่วงเก็บตก) : จุดครบ 7 ดวงผ่านหน้าเว็บ → รับกรอบ + ฉายา → ใส่ฉายาแล้วเห็นบนโปรไฟล์ · กรอบอยู่ในตู้
   ทุกช่วง: ไม่ล้นแนวนอน · ไม่มี JS error      python3 test/e2e/newyear_e2e.py [โฟลเดอร์ภาพ]"""
import asyncio, os, random, subprocess, sys, time, json
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from newyear_e2e_lib import *
import newyear_e2e_lib as L
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
async def festival(pg):
  await pg.evaluate("()=>EQApp.navigateTo('festival')"); await pg.wait_for_timeout(300)
  await pg.evaluate("()=>EQFestival.open('newyear-2027')"); await pg.wait_for_selector('.ny-lans', timeout=20000); await pg.wait_for_timeout(600)

async def play_lantern(pg, uid, n, tag):
  """กดโคมดวงที่ n บนหน้าเว็บ → ตอบทุกข้อถูก (เฉลยจากฐานข้อมูล) → ส่ง"""
  await pg.locator(f'.ny-lan:nth-child({n}) .ny-lan-btn').click()
  await pg.wait_for_selector('.ev-ch-choices,.ev-spell-in', timeout=20000)
  qs = json.loads(sql(f"SELECT questions FROM event_challenge_attempts WHERE user_id = {uid} AND event_id = 'newyear-2027' AND finished_at IS NULL ORDER BY id DESC LIMIT 1"))
  ok(len(qs) == 6, f'{tag} ดวง {n}: 6 ข้อ')
  for i, q in enumerate(qs):
    if q['kind'] == 'spell': await pg.fill('.ev-spell-in', q['answer'])
    else: await pg.locator(f'.ev-ch-choice[data-k="{q["correctIndex"]}"]').click()
    await pg.locator('[data-ch="next"],[data-ch="submit"]').first.click(); await pg.wait_for_timeout(150)
  await pg.wait_for_selector('.ev-res', timeout=20000)
  ok(await pg.locator('.ev-res.pass').count() == 1, f'{tag} ดวง {n}: ผ่านด่าน')
  await pg.locator('[data-res="map"]').click(); await pg.wait_for_timeout(1200)

async def sky_pixels(pg):
  """นับพิกเซลสีสด (พลุ) ในครึ่งบนของฉาก 3D"""
  png = await pg.locator('#cl-stage').screenshot()
  from PIL import Image; import io
  im = Image.open(io.BytesIO(png)).convert('RGB'); w, h = im.size
  im = im.crop((0, int(h * 0.18), w, int(h * 0.62))).resize((240, 100))
  n = 0
  for r, g, b in im.getdata():
    mx, mn = max(r, g, b), min(r, g, b)
    if mx > 200 and mx - mn > 110: n += 1
  return n

async def scenario_a(b):
  server('2026-12-31 16:59:05')   # = 31 ธ.ค. 23:59:05 เวลาไทย (เผื่อเวลาสมัคร+โหลดหน้าในเครื่องไม่มี GPU)
  ctx, pg, uid, errs = await login(b, 1280, 'nya%d' % random.randint(100000, 999999))
  await festival(pg)
  ok(await pg.locator('[data-ny-count]').count() == 1, '[A] หน้าโคมมีนาฬิกานับถอยหลัง')
  txt = await pg.locator('[data-ny-count]').inner_text()
  ok(txt.startswith('00:00:'), f'[A] นับถอยหลังจากเวลาเซิร์ฟเวอร์ ({txt})')
  ok(await pg.locator('.ny-lan.ny-locked').count() == 7, '[A] 31 ธ.ค.: โคมล็อกครบ 7 ดวง')
  await pg.screenshot(path=f'{OUT}/ny_countdown_page.png')
  await pg.evaluate("()=>EQApp.navigateTo('calm')"); await pg.wait_for_selector('#cl-ny:not([hidden])', timeout=30000)
  await pg.evaluate("()=>{window.__nyhi=false;const el=document.querySelector('#cl-nyhi');new MutationObserver(()=>{if(!el.hidden)window.__nyhi=true}).observe(el,{attributes:true,attributeFilter:['hidden']})}")   # จดว่าข้อความขึ้น (ขึ้น 6 วิ — ไม่ต้องจับให้ทันตอนตรวจ)
  pill = await pg.locator('#cl-ny').inner_text()
  ok('ปีใหม่ 2570 ในอีก' in pill, f'[A] จุดพักใจ: ป้ายนับถอยหลัง ({pill.strip()})')
  await pg.wait_for_timeout(2500)
  before = await sky_pixels(pg)
  await pg.screenshot(path=f'{OUT}/ny_calm_before.png')
  await pg.wait_for_function("()=>{const e=document.querySelector('#cl-ny');return e&&e.textContent.includes('พลุฉลองปีใหม่')}", timeout=60000)
  ok(True, '[A] ข้ามเที่ยงคืน (เวลาไทย) → ป้ายเปลี่ยนเป็นพลุฉลองปีใหม่')
  ok(await pg.evaluate("()=>window.__nyhi===true"), '[A] ข้อความ สวัสดีปีใหม่ 2570 ขึ้น')
  await pg.wait_for_timeout(3500)   # กล้องค่อย ๆ เงยมองฟ้า
  await pg.screenshot(path=f'{OUT}/ny_calm_fireworks.png')
  # เทียบภาพเดียวกัน: หยุดการแสดงที่วินาทีเดียวกัน (มีพลุ) กับเวลาก่อนเริ่ม (ไม่มีพลุ) — กล้อง/ฉากเหมือนกันทุกอย่าง
  await pg.evaluate("()=>{const S=EQCalm._S; S._nyKeep=S.ny; S.ny=null;}")
  diffs = []
  for t in (6.2, 9.7, 13.1):
    await pg.evaluate(f"()=>EQCalm._S.g3.setFireworks(true,{t})"); await pg.wait_for_timeout(400); on = await pg.locator('#cl-stage').screenshot()
    await pg.evaluate("()=>EQCalm._S.g3.setFireworks(true,-100)"); await pg.wait_for_timeout(400); off = await pg.locator('#cl-stage').screenshot()
    from PIL import Image, ImageChops; import io
    a1 = Image.open(io.BytesIO(on)).convert('RGB'); a0 = Image.open(io.BytesIO(off)).convert('RGB')
    d = ImageChops.difference(a1, a0).convert('L').point(lambda v: 255 if v > 40 else 0)
    diffs.append(sum(1 for v in d.getdata() if v)); 
    if t == 9.7: a1.save(f'{OUT}/ny_calm_fireworks_frame.png')
  await pg.evaluate("()=>{const S=EQCalm._S; S.ny=S._nyKeep;}")
  ok(min(diffs) > 400, f'[A] พลุขึ้นบนฟ้าจริง (พิกเซลที่ต่างเมื่อมี/ไม่มีพลุ: {diffs})')
  ok(not errs, f'[A] ไม่มี JS error {errs[:2]}')
  await ctx.close()

async def scenario_b(b):
  server('2027-01-02 03:00:00')   # = 2 ม.ค. 10:00 เวลาไทย
  for w in WIDTHS:
    tag = f'[B {w}]'
    ctx, pg, uid, errs = await login(b, w, 'nyb%d' % random.randint(100000, 999999))
    # แบนเนอร์อันแรก
    evs = await pg.evaluate("async()=>(await EQApp.api('/lobby/events')).events.slice(0, 2)")   # v1.43.0: เทศกาลปีใหม่ 2570 (new-year-2570) อยู่อันดับ 1 · โคม 7 ดวงอันดับ 2
    first = next((e for e in evs if e['id'] == 'newyear-2027'), None)
    ok(first is not None and first['cta']['label'] == 'จุดโคมวันนี้', f'{tag} แบนเนอร์โคมปีใหม่อยู่ 2 อันแรก · ปุ่ม "จุดโคมวันนี้" ({[e["id"] for e in evs]})')
    await festival(pg)
    st = await pg.evaluate("()=>[...document.querySelectorAll('.ny-lan')].map(x=>x.className.replace('ny-lan ',''))")
    ok(st == ['ny-ready', 'ny-ready'] + ['ny-locked'] * 5, f'{tag} แถวโคม: พร้อม 2 · ล็อก 5 ({st})')
    ok(await pg.locator('.ny-lan:nth-child(3) .ny-lan-btn[disabled]').count() == 1, f'{tag} โคมที่ยังไม่ถึงวันกดไม่ได้')
    ok(await pg.evaluate(no_overflow), f'{tag} หน้าโคมไม่ล้นแนวนอน')
    await pg.screenshot(path=f'{OUT}/ny_page_{w}.png', full_page=False)
    await play_lantern(pg, uid, 1, tag)
    await pg.wait_for_selector('.ny-lan:nth-child(1).ny-lit', timeout=15000)
    ok(True, f'{tag} โคมดวงที่ 1 ติดแล้ว')
    bal0 = int(sql(f"SELECT COALESCE((SELECT balance FROM coin_wallets WHERE user_id={uid}),0)"))
    await pg.locator('.ny-lan:nth-child(1) .ny-lan-btn[data-hf-qclaim]').click(); await pg.wait_for_timeout(1500)
    tx = sql(f"SELECT amount FROM coin_transactions WHERE user_id={uid} AND type='EVENT_QUEST'")
    ok(tx == '15', f'{tag} กดโคมที่ติดแล้ว → รับ 15 Coin (บันทึกจริง: {tx})')
    ok(await pg.locator('.ny-lan:nth-child(1) .ny-lan-st').inner_text() == 'จุดแล้ว', f'{tag} สถานะเปลี่ยนเป็น "จุดแล้ว"')
    if w == WIDTHS[-1] or w == 390: await pg.screenshot(path=f'{OUT}/ny_page_lit_{w}.png')
    # ร้าน
    await pg.evaluate("()=>EQApp.navigateTo('shop')"); await pg.wait_for_selector('#sh-cols .sh-col-ny', timeout=20000)
    ok(await pg.evaluate("()=>document.querySelector('#sh-cols .chip-btn').classList.contains('sh-col-ny')"), f'{tag} ร้าน: แถบ ปีใหม่ 2570 อยู่หน้าสุด')
    await pg.locator('#sh-cols .sh-col-ny').click(); await pg.wait_for_timeout(1500)
    ids = await pg.evaluate("()=>[...document.querySelectorAll('#sh-grid [data-preview]')].map(b=>b.dataset.preview)")
    ok(ids == ['top_print_fireworks', 'top_print_lantern', 'top_print_confetti'], f'{tag} แถบปีใหม่มี 3 ชิ้น ({ids})')
    ok(await pg.evaluate(no_overflow), f'{tag} ร้านไม่ล้นแนวนอน')
    if w in (390, 1280): await pg.screenshot(path=f'{OUT}/ny_shop_{w}.png')
    ok(not errs, f'{tag} ไม่มี JS error {errs[:2]}')
    await ctx.close()

async def scenario_c(b):
  server('2027-01-09 13:00:00')   # = 9 ม.ค. 20:00 (ช่วงเก็บตก)
  ctx, pg, uid, errs = await login(b, 390, 'nyc%d' % random.randint(100000, 999999))
  await festival(pg)
  ok(await pg.locator('.ny-lan.ny-ready').count() == 7, '[C] 9 ม.ค.: จุดย้อนหลังได้ครบ 7 ดวง')
  for n in range(1, 8): await play_lantern(pg, uid, n, '[C]')
  ok(await pg.locator('.ny-lan.ny-lit').count() == 7, '[C] โคมติดครบ 7 ดวง')
  await pg.locator('[data-hf-qclaim="champion"]').click(); await pg.wait_for_timeout(2000)
  own = sql(f"SELECT string_agg(item_id, ',' ORDER BY item_id) FROM user_cosmetics WHERE user_id={uid}")
  ok(own == 'pf_ny27_lantern,tt_ny27_spark', f'[C] ได้กรอบ + ฉายา ({own})')
  ok(sql(f"SELECT 1 FROM user_achievements WHERE user_id={uid} AND achievement_id='newyear_lanterns_2027'") == '1', '[C] ได้ป้าย Achievement')
  await pg.evaluate(CLEAN)
  await pg.screenshot(path=f'{OUT}/ny_complete_390.png')
  r = await pg.evaluate("async()=>{await EQApp.api('/cosmetics/equip',{method:'POST',body:{kind:'title',itemId:'tt_ny27_spark'}});await EQApp.api('/cosmetics/equip',{method:'POST',body:{kind:'pframe',itemId:'pf_ny27_lantern'}});return (await EQApp.api('/cosmetics')).equipped}")
  ok(r.get('title') == 'tt_ny27_spark' and r.get('pframe') == 'pf_ny27_lantern', f'[C] สวมกรอบ + ฉายาได้ ({r})')
  await pg.evaluate("()=>EQApp.navigateTo('profile')"); await pg.wait_for_timeout(2500)
  ok(await pg.locator('.eq-title.title-style-newyear').count() >= 1, '[C] ฉายา New Year Spark แสดงบนโปรไฟล์ (สไตล์ปีใหม่)')
  await pg.screenshot(path=f'{OUT}/ny_profile_390.png')
  ok(not errs, f'[C] ไม่มี JS error {errs[:2]}')
  await ctx.close()

async def main():
  async with async_playwright() as p:
    b = await p.chromium.launch(args=ARGS)
    try:
      for sc in (scenario_a, scenario_b, scenario_c):
        if os.environ.get('NY_ONLY') and sc.__name__[-1] not in os.environ['NY_ONLY']: continue
        await sc(b)
    finally:
      stop(); await b.close()
  print('ALL PASS' if not FAILS else f'FAILED {len(FAILS)}: {FAILS}')
  sys.exit(1 if FAILS else 0)

asyncio.run(main())
