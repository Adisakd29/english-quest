"""v1.42.0 (แพตช์เดิม) จุดพักใจ: ลอยโคมคืนที่ 31 ธ.ค. + สะพาน + แมปขยาย — ผู้เล่นจริงในเบราว์เซอร์ บนเซิร์ฟเวอร์ตั้งนาฬิกา (libfaketime)
   A) 31 ธ.ค. 20:00 เวลาไทย (4 ความกว้าง): ร้านโคมแสดง · เดินไปร้าน → ปุ่ม "รับโคมลอย" → ตอบผิด 1 ข้อ (ได้ข้อใหม่) → ตอบถูก → ป้ายถือโคม
      → เดินบนสะพานจริงด้วยปุ่ม W (ตกน้ำข้างสะพานไม่ได้) → ปลายสะพาน "ปล่อยโคม" → เลือกคำอธิษฐาน → โคมลอยขึ้น · อีกคนในห้องเห็นโคม (1280)
      · ฉากเป็นกลางคืน · ไม่ล้นแนวนอน · ไม่มี JS error
   B) 1 ม.ค. 00:00:30 (เลยวันแล้ว): ร้านโคมหายจากแมป · ยืนตรงร้านไม่มีปุ่ม · เซิร์ฟเวอร์ปฏิเสธ
   python3 test/e2e/calm_lantern_e2e.py [โฟลเดอร์ภาพ]"""
import asyncio, os, random, sys, json
sys.path.insert(0, os.path.dirname(__file__))
from newyear_e2e_lib import server, stop, login, ok, FAILS, ARGS, ROOT
from playwright.async_api import async_playwright
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
WIDTHS = [int(x) for x in os.environ.get('LAN_SIZES', '390,820,1280,1920').split(',')]
TH = dict(json.load(open(os.path.join(ROOT, 'data/events/newyear2027_words.json'))))
no_overflow = "()=>document.documentElement.scrollWidth<=innerWidth+1"

async def enter_calm(pg):
  await pg.evaluate("()=>EQApp.navigateTo('calm')")
  await pg.wait_for_function("()=>window.EQCalm&&EQCalm._S.joined&&EQCalm._S.g3&&EQCalm._S.world", timeout=40000)
  await pg.wait_for_timeout(1500)
async def goto(pg, x, y, wait=9000):
  await pg.evaluate(f"()=>{{const S=EQCalm._S;const m=S.players.get(S.me);m.x={x};m.y={y};m.gx={x};m.gy={y};m.vx=0;m.vz=0;S.rest=false}}")
  await pg.wait_for_timeout(wait)
async def act_label(pg):
  return await pg.evaluate("()=>{const b=document.querySelector('#cl-act');return b&&!b.hidden?b.textContent.trim():''}")

async def scenario_a(br):
  server('2026-12-31 13:00:00')   # 20:00 เวลาไทย
  watcher = None
  for w in WIDTHS:
    tag = f'[A {w}]'
    ctx, pg, uid, errs = await login(br, w, 'lan%d' % random.randint(100000, 999999))
    if w == 1280:
      wctx, wpg, wuid, werrs = await login(br, 1280, 'law%d' % random.randint(100000, 999999)); await enter_calm(wpg); await wpg.evaluate("()=>{window.requestAnimationFrame=(cb)=>setTimeout(()=>cb(performance.now()),1000)}"); watcher = (wctx, wpg)   # ผู้เฝ้าดู: ลดเหลือ ~1 เฟรม/วิ (ซอฟต์แวร์เรนเดอร์ 2 ฉากพร้อมกันหนักเกิน) — การรับข้อความ/นับโคมไม่ขึ้นกับเฟรม
    await enter_calm(pg); await pg.bring_to_front()   # มี 2 หน้าต่าง: หน้าที่ไม่อยู่ด้านหน้าถูกลดเฟรม
    ok(await pg.evaluate("()=>EQCalm._S.g3.dayK.phase") == 'night', f'{tag} 20:00 = ฉากกลางคืน')
    ok(await pg.evaluate("()=>EQCalm._S.g3.lanternStallOpen()") is True, f'{tag} ร้านโคมลอยแสดงในแมป')
    await goto(pg, 600, 700)
    lb = await act_label(pg); ok('รับโคมลอย' in lb, f'{tag} ยืนหน้าร้าน → ปุ่ม "รับโคมลอย" ({lb})')
    await pg.locator('#cl-act').click(timeout=90000, no_wait_after=True); await pg.wait_for_selector('#cl-lan:not([hidden]) [data-lan-ans]', timeout=60000)
    en = await pg.locator('#cl-lan .cl-quiz-p').inner_text(); right = TH[en.strip()]
    ch = await pg.evaluate("()=>[...document.querySelectorAll('#cl-lan [data-lan-ans] span')].map(s=>s.textContent)")
    ok(len(ch) == 4 and right in ch, f'{tag} โจทย์ "{en}" มี 4 ตัวเลือก (มีคำตอบถูก)')
    wrong = next(i for i, c in enumerate(ch) if c != right)
    await pg.locator(f'#cl-lan [data-lan-ans="{wrong}"]').click(timeout=90000, no_wait_after=True)
    await pg.wait_for_selector('#cl-lan .cl-lan-was', timeout=60000)
    ok(True, f'{tag} ตอบผิด → เฉลย + ข้อใหม่')
    if w in (390, 1280): await pg.screenshot(path=f'{OUT}/lan_quiz_{w}.png')
    en = await pg.locator('#cl-lan .cl-quiz-p').inner_text(); right = TH[en.strip()]
    ch = await pg.evaluate("()=>[...document.querySelectorAll('#cl-lan [data-lan-ans] span')].map(s=>s.textContent)")
    await pg.locator(f'#cl-lan [data-lan-ans="{ch.index(right)}"]').click(timeout=90000, no_wait_after=True)
    await pg.wait_for_selector('#cl-lanhint:not([hidden])', timeout=60000)
    ok(await pg.locator('#cl-lan').is_hidden(), f'{tag} ตอบถูก → ปิดแผง · ป้ายถือโคมขึ้น')
    # เดินบนสะพานจริงด้วยปุ่ม W (กล้องหันไปทางทะเลสาบ)
    await goto(pg, 950, 420, 6000)
    await pg.evaluate("()=>{EQCalm._S.g3.cam.yaw=0}")
    await pg.keyboard.down('w'); await pg.wait_for_timeout(2200); await pg.keyboard.up('w')
    y1 = await pg.evaluate("()=>EQCalm._S.players.get(EQCalm._S.me).y")
    ok(y1 < 330, f'{tag} เดินออกไปบนสะพานได้ (y {y1:.0f} < 430 = เหนือน้ำ)')
    await pg.keyboard.down('a'); await pg.wait_for_timeout(1500); await pg.keyboard.up('a')
    x1 = await pg.evaluate("()=>EQCalm._S.players.get(EQCalm._S.me).x")
    ok(900 <= x1 <= 1000, f'{tag} เดินออกข้างสะพานไม่ได้ (x {x1:.0f} อยู่บนสะพาน)')
    await goto(pg, 950, 170)
    lb = await act_label(pg); ok(lb.startswith('ปล่อยโคม'), f'{tag} ปลายสะพาน → ปุ่ม "ปล่อยโคม" ({lb})')
    await pg.locator('#cl-act').click(timeout=90000, no_wait_after=True); await pg.wait_for_selector('#cl-lan [data-lan-wish]', timeout=60000)
    ok(await pg.locator('#cl-lan [data-lan-wish]').count() == 10, f'{tag} คำอธิษฐาน 10 แบบให้เลือก (ไม่ต้องพิมพ์)')
    ok(await pg.evaluate(no_overflow), f'{tag} แผงคำอธิษฐานไม่ล้นแนวนอน')
    if w in (390, 1280): await pg.screenshot(path=f'{OUT}/lan_wish_{w}.png')
    n0 = await pg.evaluate("()=>EQCalm._S.g3.skyLanternCount()")
    wn0 = await watcher[1].evaluate("()=>EQCalm._S.g3.skyLanternCount()") if (watcher and w == 1280) else 0
    await pg.locator('#cl-lan [data-lan-wish="w5"]').click(timeout=90000, no_wait_after=True)
    await pg.wait_for_function("()=>document.querySelector('#cl-lanhint').hidden", timeout=60000)
    await pg.wait_for_timeout(800)
    n1 = await pg.evaluate("()=>EQCalm._S.g3.skyLanternCount()")
    ok(n1 == n0 + 1, f'{tag} ปล่อยแล้ว โคมลอยขึ้นฟ้า ({n0} → {n1})')
    left = await pg.evaluate("()=>EQCalm._S.lan.left"); ok(left == 2, f'{tag} เหลืออีก 2 ดวง')
    if watcher and w == 1280:
      await watcher[1].wait_for_timeout(500)
      wn1 = await watcher[1].evaluate("()=>EQCalm._S.g3.skyLanternCount()")
      ok(wn1 == wn0 + 1, f'{tag} ผู้เล่นอีกคนในห้องเห็นโคมลอยขึ้น ({wn0} → {wn1})')
    await pg.evaluate("()=>{const c=EQCalm._S.g3.cam;c.pitch=0.13;c.zoom=1.2}")
    await pg.wait_for_timeout(7000)
    await pg.screenshot(path=f'{OUT}/lan_sky_{w}.png')
    ok(not errs, f'{tag} ไม่มี JS error {errs[:2]}')
    await ctx.close()
    if watcher: await watcher[0].close(); watcher = None

async def scenario_b(br):
  server('2026-12-31 17:00:30')   # 1 ม.ค. 00:00:30 เวลาไทย
  ctx, pg, uid, errs = await login(br, 1280, 'lab%d' % random.randint(100000, 999999))
  await enter_calm(pg)
  ok(await pg.evaluate("()=>EQCalm._S.g3.lanternStallOpen()") is False, '[B] เลยเที่ยงคืน: ร้านโคมหายจากแมป')
  await goto(pg, 600, 700)
  lb = await act_label(pg); ok('โคม' not in lb, f'[B] ยืนตรงที่เคยเป็นร้าน ไม่มีปุ่มรับโคม ({lb or "ไม่มีปุ่ม"})')
  await pg.evaluate("()=>EQApp.rtSend('calm:lan:take')"); await pg.wait_for_timeout(1500)
  await pg.screenshot(path=f'{OUT}/lan_closed_1280.png')
  ok(not errs, f'[B] ไม่มี JS error {errs[:2]}')
  await ctx.close()

async def scenario_c(br):
  # v1.43.0 (รอบ 8) เช้าวันที่ 31 (ก่อนเปิด 17:00): ร้านตั้งรออยู่ในแมป มีป้าย "เปิด 17:00" · ปุ่มบอกเวลาเปิด (ยังรับโคมไม่ได้) · อยู่ในรายการสถานที่
  server('2026-12-31 01:30:00')   # 08:30 เวลาไทย
  for w in (390, 1280):
    ctx, pg, uid, errs = await login(br, w, 'lac%d' % random.randint(100000, 999999))
    await enter_calm(pg)
    ok(await pg.evaluate("()=>EQCalm.lanState()") == 'soon', f'[C {w}] เช้า: สถานะร้าน = รอเปิด')
    ok(await pg.evaluate("()=>EQCalm._S.g3.lanternStallOpen()") is True, f'[C {w}] เช้า: เห็นร้านโคมในแมป')
    await goto(pg, 600, 700)
    lb = await act_label(pg); ok('เปิด 17:00' in lb, f'[C {w}] ปุ่มบอกเวลาเปิด ({lb})')
    await pg.evaluate("()=>EQApp.rtSend('calm:lan:take')"); await pg.wait_for_timeout(1200)
    ok(await pg.evaluate("()=>!EQCalm._S.lanHold"), f'[C {w}] ก่อนเวลา: เซิร์ฟเวอร์ไม่ให้รับโคม')
    await pg.evaluate("()=>EQCalmNav.open()"); await pg.wait_for_timeout(500)
    ok(await pg.evaluate("()=>!!document.querySelector('[data-nav-go=\"lantern\"]')"), f'[C {w}] มีร้านโคมในรายการสถานที่')
    await pg.evaluate("()=>EQCalmNav.open()")
    await pg.screenshot(path=f'{OUT}/lan_soon_{w}.png')
    ok(not errs, f'[C {w}] ไม่มี JS error {errs[:2]}')
    await ctx.close()

async def main():
  async with async_playwright() as p:
    br = await p.chromium.launch(args=ARGS)
    try:
      for sc in (scenario_a, scenario_b, scenario_c):
        if os.environ.get('LAN_ONLY') and sc.__name__[-1] not in os.environ['LAN_ONLY']: continue
        await sc(br)
    finally:
      stop(); await br.close()
  print('ALL PASS' if not FAILS else f'FAILED {len(FAILS)}: {FAILS}')
  sys.exit(1 if FAILS else 0)

asyncio.run(main())
