"""
v1.29.0 คลังข้อสอบ O-NET ม.3 — E2E เบราว์เซอร์จริง 390 / 820 / 1280 / 1920
  - Dropdown มี "O-NET ม.3" ในกลุ่มสอบระดับชาติ · หน้ารวมมี 6 ชุด · หมายเหตุบอกว่าไม่ใช่ข้อสอบจริงของ สทศ.
  - ฝึกส่วน Reading ชุด 1: ข้อเรียงขั้นตอนแสดงขั้น A–F คนละบรรทัด · ตัวเลือกเป็นลำดับ · 4 ตัวเลือก · ตอบทุกข้อได้คำอธิบายภาษาไทย
  - ฝึกส่วน Listening & Speaking / Writing: บทสนทนามีช่องว่าง (1)(2)(3) · Writing มีตาราง/ช่องว่าง
  - สอบจำลองชุด 2 ตอบถูกทุกข้อ → 100/100 · แยก 3 ส่วน
  - ไม่ล้นแนวนอน · ไม่มี JS error · ภาพหน้าจอเก็บไว้ตรวจด้วยตา
"""
import asyncio, json, os, random, sys
from playwright.async_api import async_playwright
URL = os.environ.get('EQ_URL', 'http://localhost:3100')
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
ROOT = os.path.join(os.path.dirname(__file__), '..', '..', 'data', 'tcas', 'onet3')
REG = """async (n)=>{const r=await fetch('/api/auth/register',{credentials:'omit',method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:n,email:n+'@gmail.com',password:'password123'})});return r.json()}"""
NOOVER = "()=>document.documentElement.scrollWidth<=innerWidth+1"
CLEAN = "()=>document.querySelectorAll('.modal-overlay').forEach(m=>m.remove())"
FAILS = []
def ok(c, m):
  print(('PASS ' if c else 'FAIL ') + m, flush=True)
  if not c: FAILS.append(m)
def set_of(sid): return json.load(open(os.path.join(ROOT, sid + '.json')))
def key_of(sid): return {it['id']: it['answer'] for s in set_of(sid)['sections'] for g in s['groups'] for it in g['items']}

async def hub(pg):
  await pg.evaluate(CLEAN)
  await pg.evaluate("()=>EQApp.navigateTo('tcas')"); await pg.wait_for_selector('#tc-exam-sel', timeout=15000)
  await pg.select_option('#tc-exam-sel', 'onet3')
  await pg.wait_for_function("()=>(document.querySelector('#tc-exam-sel')||{}).value==='onet3' && document.querySelector('.tc-set')", timeout=10000)
  await pg.wait_for_timeout(300)

async def tap(pg, sel, force=False):
  """คลิกจริง · ถ้าหน้าต่างเลเวลอัป/Badge เด้งมาบัง ให้ปิดแล้วลองใหม่ (สูงสุด 6 ครั้ง)"""
  for i in range(6):
    await pg.evaluate(CLEAN)
    if '[data-choice' in sel and await pg.locator(sel + '.is-picked').count(): return   # ตอบไปแล้ว (คลิกก่อนหน้าสำเร็จ)
    try:
      await pg.locator(sel).first.click(timeout=2500, force=force); return
    except Exception:
      if '[data-choice' in sel and await pg.locator(sel + '.is-picked').count(): return
      if i == 5: raise
      await pg.wait_for_timeout(300)

async def answer_all(pg, key, slow):
  """ตอบทุกข้อของทุกกลุ่ม (ปุ่ม "ถัดไป") → คืนจำนวนข้อ, จำนวนที่มีคำอธิบายภาษาไทย"""
  n = 0; thai = 0
  for _ in range(20):
    for el in await pg.locator('.tc-item').evaluate_all("els=>els.map(e=>e.id)"):
      await pg.evaluate(CLEAN)
      if slow: await pg.wait_for_timeout(650)   # ระบบตรวจจังหวะตอบ
      await tap(pg, f'#{el} [data-choice="{key[el[4:]]}"]'); n += 1
      if slow:
        try:
          await pg.wait_for_function(f"()=>[...document.querySelectorAll('#{el} .tc-expl')].some(e=>e.offsetParent&&e.textContent.trim())", timeout=8000)
        except Exception:
          print('DEBUG', el, await pg.evaluate(f"()=>[...document.querySelectorAll('#{el}')].map(x=>[x.offsetParent?'vis':'hid',x.closest('.screen')&&x.closest('.screen').id,x.querySelector('.tc-expl')&&x.querySelector('.tc-expl').outerHTML.slice(0,200),[...x.querySelectorAll('[data-choice]')].map(b=>b.className).join(',')])"), location := await pg.evaluate("()=>location.hash"))
          await pg.screenshot(path=f'{OUT}/on3_fail.png'); raise
        txt = await pg.evaluate(f"()=>[...document.querySelectorAll('#{el} .tc-expl')].filter(e=>e.offsetParent).map(e=>e.textContent).join(' ')")
        if any('\u0e00' <= c <= '\u0e7f' for c in txt): thai += 1
      else: await pg.wait_for_timeout(80)
    await pg.wait_for_timeout(250); await pg.evaluate(CLEAN)   # หน้าต่างเลเวลอัป/Badge ที่เด้งระหว่างทำ
    nxt = pg.locator('.tc-nav .btn-primary[data-tc-go]')
    if not await nxt.count(): break
    await tap(pg, '.tc-nav .btn-primary[data-tc-go]'); await pg.wait_for_timeout(300)   # ปุ่มถัดไปมีแอนิเมชันกระพริบหลังตอบครบ (ไม่ "stable" ตามเกณฑ์ Playwright)
  return n, thai

async def practice(pg, sid, section, tag, w, shot, want):
  await hub(pg)
  await pg.locator(f'[data-tc-practice="{sid}"][data-section="{section}"]').click(); await pg.wait_for_selector('.tc-item', timeout=10000)
  first = await pg.locator('.tc-item').first.get_attribute('id')
  ok(await pg.locator(f'#{first} [data-choice]').count() == 4, f'{tag} {section} 4 ตัวเลือก')
  if shot: await pg.screenshot(path=f'{OUT}/on3_{section}_{w}.png')
  n, thai = await answer_all(pg, key_of(sid), True)
  ok(n == want and thai == want, f'{tag} {sid} {section} ตอบครบ {n}/{want} ข้อ มีคำอธิบายภาษาไทย {thai}')
  ok(await pg.evaluate(NOOVER), f'{tag} {section} ไม่ล้นแนวนอน')

async def run(b, w, h):
  tag = f'[{w}]'
  ctx = await b.new_context(viewport={'width': w, 'height': h}, service_workers='block', is_mobile=w < 900, has_touch=w < 900)
  pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
  await pg.goto(URL, timeout=90000)
  tok = (await pg.evaluate(REG, 'o3%d' % random.randint(100000, 999999)))['token']
  await pg.evaluate("t=>{localStorage.setItem('wq_token',t);localStorage.setItem('eq_pwa',JSON.stringify({snoozeUntil:Date.now()+9e8}))}", tok); await pg.reload(); await pg.wait_for_timeout(1500)
  await pg.evaluate("()=>EQApp.api('/changelog/seen',{method:'POST',body:{}}).catch(()=>{})"); await pg.reload(); await pg.wait_for_timeout(1800)
  await pg.evaluate(CLEAN)
  # ปิดแอนิเมชัน (ปุ่มถัดไปกระพริบหลังตอบครบ → Playwright ถือว่า "ไม่นิ่ง") — ไม่ใช้ force click เพราะอาจไปโดนหน้าต่างที่เด้งทับ
  await pg.add_style_tag(content='*,*::before,*::after{animation:none!important;transition:none!important}')
  await pg.evaluate("()=>EQApp.navigateTo('tcas')"); await pg.wait_for_selector('#tc-exam-sel', timeout=15000)
  grp = await pg.evaluate("()=>{const o=document.querySelector('#tc-exam-sel option[value=onet3]');return o?[o.textContent,o.parentElement.label]:null}")
  ok(grp and 'O-NET ม.3' in grp[0] and 'ระดับชาติ' in (grp[1] or ''), f'{tag} Dropdown มี O-NET ม.3 ในกลุ่มสอบระดับชาติ {grp}')
  await hub(pg)
  ok(await pg.locator('.tc-set').count() == 6, f'{tag} หน้ารวม O-NET ม.3 มี 6 ชุด')
  body = await pg.locator('#screen-tcas').inner_text()
  ok('ไม่ใช่ข้อสอบจริง' in body and '32 ข้อ' in body, f'{tag} หน้ารวมบอกว่าแต่งใหม่ ไม่ใช่ข้อสอบจริง + 32 ข้อ')
  ok(await pg.evaluate(NOOVER), f'{tag} หน้ารวมไม่ล้นแนวนอน')
  if w in (390, 1280): await pg.screenshot(path=f'{OUT}/on3_hub_{w}.png', full_page=True)
  # Reading: ข้อเรียงขั้นตอน
  await hub(pg)
  await pg.locator('[data-tc-practice="ON3-S1"][data-section="reading"]').click(); await pg.wait_for_selector('.tc-item', timeout=10000)
  paras = await pg.locator('#tc-passage .tc-text p').all_inner_texts()
  steps = [p for p in paras if len(p) > 2 and p[0] in 'ABCDEF' and p[1] in '.)']
  ok(len(steps) in (5, 6), f'{tag} ขั้นตอนแสดงคนละบรรทัด ({len(steps)} ขั้น)')
  opts = await pg.locator('.tc-item').first.locator('[data-choice]').all_inner_texts()
  ok(all('–' in o or '-' in o for o in opts), f'{tag} ตัวเลือกข้อเรียงขั้นตอนเป็นลำดับ {opts[:1]}')
  if w in (390, 1280): await pg.screenshot(path=f'{OUT}/on3_order_{w}.png')
  await practice(pg, 'ON3-S1', 'reading', tag, w, False, 14)
  if w in (390, 1920):
    await hub(pg)
    await pg.locator('[data-tc-practice="ON3-S3"][data-section="listening_speaking"]').click(); await pg.wait_for_selector('.tc-item', timeout=10000)
    blanks = await pg.locator('#tc-passage .tc-blank').count()
    ok(blanks == 3, f'{tag} บทสนทนามีช่องว่าง (1)(2)(3) ({blanks})')
    await practice(pg, 'ON3-S3', 'listening_speaking', tag, w, True, 9)
    await practice(pg, 'ON3-S5', 'writing', tag, w, True, 9)
  # สอบจำลองชุด 2 ถูกทุกข้อ → 100
  if w in (820, 1280):
    await hub(pg)
    await pg.locator('[data-tc-mock="ON3-S2"]').click()
    try: await pg.wait_for_selector('#tc-timer', timeout=10000)
    except Exception: pass
    if await pg.locator('#tc-timer').count() == 0:
      await pg.locator('[data-tc-start], .tc-start').first.click(); await pg.wait_for_selector('#tc-timer', timeout=10000)
    n, _ = await answer_all(pg, key_of('ON3-S2'), False)
    ok(n == 32, f'{tag} สอบจำลองตอบครบ 32 ข้อ ({n})')
    await pg.evaluate(CLEAN)
    pal = pg.locator('.tc-palette > summary')
    if await pal.count(): await pal.click()
    await tap(pg, '.tc-submit-all'); await pg.wait_for_timeout(300)
    if await pg.locator('#tc-res-title').count() == 0: await tap(pg, '.tc-submit-all')
    await pg.wait_for_selector('#tc-res-title', timeout=10000)
    t = await pg.locator('#tc-res-title').inner_text()
    import re as _re
    nums = _re.findall(r'\d+(?:\.\d+)?', t)
    ok(nums[:1] == ['100'] or '100.00' in t or _re.search(r'\b100(\.00)?\s*/\s*100', t), f'{tag} สอบจำลองตอบถูกทุกข้อ = 100 ({" ".join(t.split())})')
    ok('100.01' not in t, f'{tag} ไม่มีคะแนนเกิน 100 จากการปัดเศษ')
    ok(await pg.locator('.tc-res-sec').count() == 3, f'{tag} คะแนนแยก 3 ส่วน')
    await pg.screenshot(path=f'{OUT}/on3_result_{w}.png', full_page=True)
  ok(not errs, f'{tag} ไม่มี JS error {errs[:2]}')
  await ctx.close()

async def main():
  os.makedirs(OUT, exist_ok=True)
  sizes = [(int(x.split('x')[0]), int(x.split('x')[1])) for x in os.environ.get('O3_SIZES', '390x844,820x1180,1280x860,1920x1080').split(',')]
  async with async_playwright() as p:
    b = await p.chromium.launch()
    for w, h in sizes: await run(b, w, h)
    await b.close()
  print('\nRESULT:', 'ALL PASS' if not FAILS else f'{len(FAILS)} FAIL')
  for f in FAILS: print(' -', f)
  sys.exit(1 if FAILS else 0)
asyncio.run(main())
