"""
v1.29.0 Daily Crossword — E2E เบราว์เซอร์จริง ที่ 390 / 820 / 1280 / 1920
  - การ์ดบนหน้าแรก (ธีม · ระดับ · ปุ่มเริ่ม) → หน้า Daily → เลือกระดับ A1–A2
  - พิมพ์: มือถือ/แท็บเล็ต = แป้นพิมพ์บนจอ · คอมพิวเตอร์ = แป้นพิมพ์จริง (ตัวเล็ก/ใหญ่ · ลูกศร · Backspace)
  - ช่องที่เลือกไม่ถูกแผงคำใบ้/แป้นพิมพ์บัง · ช่องที่เลือก ≠ สีคำที่กำลังกรอก
  - ตรวจคำไม่ครบ → "ขาด n ตัว" · ผิด → แก้แล้วตรวจใหม่ได้ทันที · ถูก → ล็อก
  - แตะช่องจุดตัดซ้ำ → สลับแนว · ใบ้เพิ่ม + เปิด 1 ตัว → หน้าสรุปบอกว่าคำไหนใช้ตัวช่วย
  - รีเฟรชกลางด่าน → ตัวที่กรอกยังอยู่ (เล่นต่อ) · จบด่าน → +30 EXP · ความหมาย · ประโยคตัวอย่าง
  - เล่นอีกระดับจนจบ → ไม่ได้ EXP ซ้ำ (exp_awards มีแถวเดียว)
  - ไม่ล้นแนวนอน · ไม่มี JS error · ภาพหน้าจอเก็บไว้ตรวจด้วยตา
"""
import asyncio, json, os, random, subprocess, sys
from playwright.async_api import async_playwright
URL = os.environ.get('EQ_URL', 'http://localhost:3100'); DB = os.environ.get('EQ_DB', 'postgresql://postgres:postgres@localhost:5432/eq_dev')
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
REG = """async (n)=>{const r=await fetch('/api/auth/register',{credentials:'omit',method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:n,email:n+'@gmail.com',password:'password123'})});return r.json()}"""
FAILS = []
def ok(c, m):
  print(('PASS ' if c else 'FAIL ') + m, flush=True)
  if not c: FAILS.append(m)
sql = lambda q: subprocess.run(['psql', DB, '-tAc', q], capture_output=True, text=True).stdout.strip()
CLEAN = "()=>document.querySelectorAll('.modal-overlay').forEach(m=>m.remove())"
NOFLOW = "()=>document.documentElement.scrollWidth<=innerWidth+1"

def cells_of(w):
  return [f"{w['row'] + (k if w['dir'] == 'down' else 0)},{w['col'] + (k if w['dir'] == 'across' else 0)}" for k in range(w['len'])]

async def typ(pg, text, touch):
  for ch in text:
    if touch: await pg.locator(f'.cwg-key[data-key="{ch.lower()}"]').click()
    else: await pg.keyboard.press(f'Key{ch.upper()}' if random.random() < 0.5 else ch)   # ผสม e.code / ตัวพิมพ์เล็ก-ใหญ่
  await pg.wait_for_timeout(60)

async def state(pg):
  return await pg.evaluate("()=>{const s=EQDaily._state;return {sel:s.sel,cur:s.grid&&s.grid.cur(),dir:s.grid&&s.grid.dir(),letters:s.grid?s.grid.letters():{},locked:s.v.progress.locked,solved:s.v.progress.solved}}")

async def pick(pg, w, touch):
  # มือถือ: แตะช่องบนตาราง (แตะซ้ำที่จุดตัดเพื่อสลับแนว) · จอกว้าง: คลิกคำใบ้ในรายการ
  if not touch:
    await pg.locator(f'[data-dcw-w="{w["idx"]}"]').click(); await pg.wait_for_timeout(100); return
  k = cells_of(w)[-1]
  for _ in range(3):
    await pg.locator(f'.cwg-cell[data-k="{k}"]').click(); await pg.wait_for_timeout(80)
    if (await state(pg))['sel'] == w['idx']: return

async def fill_word(pg, w, touch):
  await pick(pg, w, touch)
  if touch:   # แตะช่องว่างแรกของคำ
    st = await state(pg)
    first = next((k for k in cells_of(w) if k not in st['locked'] and not st['letters'].get(k)), None)
    if first and st['cur'] != first: await pg.locator(f'.cwg-cell[data-k="{first}"]').click(); await pg.wait_for_timeout(60)
  st = await state(pg)
  ks = cells_of(w)
  todo = ''.join(w['answer'][i] for i, k in enumerate(ks) if k not in st['locked'] and not st['letters'].get(k))
  await typ(pg, todo, touch)

async def run(b, w, h, tiers):
  tag = f'[{w}]'; touch = w < 1024
  ctx = await b.new_context(viewport={'width': w, 'height': h}, service_workers='block', is_mobile=w < 900, has_touch=w < 1024)
  pg = await ctx.new_page(); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e)))
  await pg.goto(URL, timeout=90000)
  r = await pg.evaluate(REG, 'dc%d' % random.randint(100000, 999999)); uid = r['user']['id']
  await pg.evaluate("t=>{localStorage.setItem('wq_token',t);localStorage.setItem('eq_pwa',JSON.stringify({snoozeUntil:Date.now()+9e8}))}", r['token'])
  await pg.reload(); await pg.wait_for_timeout(3000); await pg.evaluate(CLEAN)
  card = pg.locator('#home-dcw-slot [data-dcw-home]')
  await card.wait_for(timeout=10000)
  txt = await card.inner_text()
  ok('DAILY CROSSWORD' in txt and tiers['A']['theme']['th'] in txt and '30 EXP' in txt, f'{tag} การ์ดหน้าแรก: ธีม/ระดับ/EXP ({txt[:70]!r})')
  if w in (390, 1280): await card.screenshot(path=f'{OUT}/dc_card_{w}.png')
  await card.click(); await pg.wait_for_selector('[data-dcw-tier="A"]', timeout=10000)
  ok(await pg.evaluate(NOFLOW), f'{tag} หน้าเลือกระดับไม่ล้น')
  await pg.locator('[data-dcw-tier="A"]').click(); await pg.wait_for_selector('.cwg-cell', timeout=10000); await pg.wait_for_timeout(500)
  # ไม่มีเฉลยในข้อมูลหน้าเว็บ
  leak = await pg.evaluate("()=>EQDaily._state.v.words.some(w=>'answer' in w||'en' in w||'example' in w)")
  ok(not leak, f'{tag} หน้าเว็บไม่มีเฉลย/คำใบ้เสริมก่อนเปิด')
  ok((await pg.locator('.cwg-kb').count() > 0) == touch, f'{tag} แป้นพิมพ์บนจอ {"มี" if touch else "ไม่มี"} ตามอุปกรณ์')
  words = tiers['A']['words']
  w0 = words[0]
  await pick(pg, w0, touch)
  if (await state(pg))['cur'] != cells_of(w0)[0]: await pg.locator(f'.cwg-cell[data-k="{cells_of(w0)[0]}"]').click()
  # ไม่ครบ
  await typ(pg, w0['answer'][:2], touch)
  await pg.locator('[data-dcw="check"]').click(); await pg.wait_for_timeout(300)
  fb = await pg.locator('[data-dcw="fb"]').inner_text()
  ok(f'ขาดอีก {w0["len"] - 2} ตัว' in fb, f'{tag} ตรวจคำไม่ครบบอกจำนวนที่ขาด ({fb})')
  # ช่องที่เลือกไม่ถูกแผง/แป้นพิมพ์บัง + แยกสีจากคำที่กรอก
  vis = await pg.evaluate("""()=>{const c=document.querySelector('.cwg-cell.is-cur');const p=document.querySelector('.cwp-panel');const r=c.getBoundingClientRect();const pr=p.getBoundingClientRect();
    const w=document.querySelector('.cwg-cell.is-word:not(.is-cur)');return {cb:r.bottom,ct:r.top,pt:pr.top,desk:innerWidth>=1024,
    cur:getComputedStyle(c).backgroundColor,word:w?getComputedStyle(w).backgroundColor:null}}""")
  ok(vis['desk'] or vis['cb'] <= vis['pt'] + 1, f'{tag} ช่องที่เลือกไม่ถูกแผงคำใบ้/แป้นพิมพ์บัง ({vis["cb"]:.0f} ≤ {vis["pt"]:.0f})')
  ok(vis['word'] and vis['cur'] != vis['word'], f'{tag} ช่องที่เลือกสีต่างจากคำที่กำลังกรอก')
  if w in (390, 1280): await pg.screenshot(path=f'{OUT}/dc_play_{w}.png')
  # ผิด → แก้ทันที
  wrong = ''.join('z' if c != 'z' else 'y' for c in w0['answer'][2:])
  await typ(pg, wrong, touch)
  await pg.locator('[data-dcw="check"]').click(); await pg.wait_for_timeout(400)
  fb = await pg.locator('[data-dcw="fb"]').inner_text()
  ok('ยังไม่ถูก' in fb, f'{tag} ตรวจผิดแจ้งให้แก้ ({fb})')
  st = await state(pg)
  ok(st['cur'] == cells_of(w0)[0], f'{tag} หลังผิด เคอร์เซอร์กลับช่องแรกของคำ (กรอกใหม่ได้ทันที)')
  if not touch:
    # Backspace + ลูกศร
    await pg.keyboard.press('ArrowRight'); await pg.keyboard.press('ArrowRight')
    st = await state(pg)
    ok(st['cur'] == cells_of(w0)[2] if w0['dir'] == 'across' else True, f'{tag} ลูกศรขวาเลื่อนช่อง')
    await pg.keyboard.press('Backspace'); st = await state(pg)
    ok(not st['letters'].get(cells_of(w0)[2]) if w0['dir'] == 'across' else True, f'{tag} Backspace ลบตัวอักษร')
    await pg.locator(f'[data-dcw-w="{w0["idx"]}"]').click()
  await pg.locator(f'.cwg-cell[data-k="{cells_of(w0)[0]}"]').click(); await pg.wait_for_timeout(100)
  if (await state(pg))['sel'] != w0['idx']: await pick(pg, w0, touch)
  if (await state(pg))['cur'] != cells_of(w0)[0]: await pg.locator(f'.cwg-cell[data-k="{cells_of(w0)[0]}"]').click()
  await typ(pg, w0['answer'].upper(), touch)
  await pg.locator('[data-dcw="check"]').click(); await pg.wait_for_timeout(500)
  st = await state(pg)
  ok(w0['idx'] in st['solved'], f'{tag} ตรวจถูกหลังแก้ → ล็อกคำ')
  # จุดตัด: แตะช่องเดิมซ้ำ → สลับแนว
  cross = None
  for x in words:
    for y in words:
      if x['dir'] == 'across' and y['dir'] == 'down':
        common = set(cells_of(x)) & set(cells_of(y))
        if common: cross = (sorted(common)[0], x, y); break
    if cross: break
  k = cross[0]
  await pg.locator(f'.cwg-cell[data-k="{k}"]').click(); await pg.wait_for_timeout(80)
  d1 = (await state(pg))['dir']
  await pg.locator(f'.cwg-cell[data-k="{k}"]').click(); await pg.wait_for_timeout(80)
  d2 = (await state(pg))['dir']
  ok(d1 != d2 and {d1, d2} == {'across', 'down'}, f'{tag} แตะจุดตัดซ้ำสลับแนว ({d1} → {d2})')
  # ตัวช่วย: ใบ้เพิ่ม + เปิด 1 ตัว (คำที่ 2)
  solved_now = (await state(pg))['solved']
  w1 = next(x for x in words if x['idx'] not in solved_now)
  await pick(pg, w1, touch)
  await pg.locator('[data-dcw="extra"]').click(); await pg.wait_for_timeout(400)
  clue = await pg.locator('[data-dcw="clue"]').inner_text()
  ok(w1['en'][:20] in clue, f'{tag} ใบ้เพิ่มแสดงนิยามอังกฤษ')
  await pg.locator('[data-dcw="letter"]').click(); await pg.wait_for_timeout(400)
  st = await state(pg)
  opened = [kk for kk in cells_of(w1) if kk in st['locked']]
  ok(len(opened) >= 1 and all(st['letters'][kk] == w1['answer'][cells_of(w1).index(kk)] for kk in opened), f'{tag} เปิด 1 ตัวอักษรถูกตำแหน่ง')
  # กรอกค้างไว้ 1 คำ (ยังไม่ตรวจ) → รีเฟรช → ยังอยู่
  w2 = next(x for x in words if x['idx'] not in st['solved'] and x['idx'] != w1['idx'])
  await fill_word(pg, w2, touch)
  await pg.wait_for_timeout(1300)   # บันทึกอัตโนมัติ (หน่วง 0.8 วินาที)
  before = (await state(pg))['letters']
  await pg.reload(); await pg.wait_for_timeout(2500); await pg.evaluate(CLEAN)
  await pg.evaluate("()=>EQApp.navigateTo('crossword')"); await pg.wait_for_selector('[data-dcw-tier="A"]', timeout=10000)
  st_txt = await pg.locator('[data-dcw-tier="A"]').inner_text()
  ok('เล่นต่อ' in st_txt, f'{tag} กลับมาเห็นปุ่มเล่นต่อ ({st_txt.strip()})')
  await pg.locator('[data-dcw-tier="A"]').click(); await pg.wait_for_selector('.cwg-cell', timeout=10000); await pg.wait_for_timeout(400)
  after = (await state(pg))['letters']
  ok(all(after.get(kk) == before.get(kk) for kk in cells_of(w2)), f'{tag} รีเฟรชแล้วตัวที่กรอกยังอยู่ (เล่นต่อได้)')
  # ไขที่เหลือ
  for x in words:
    st = await state(pg)
    if x['idx'] in st['solved']: continue
    await fill_word(pg, x, touch)
    await pg.locator('[data-dcw="check"]').click(); await pg.wait_for_timeout(450)
    await pg.evaluate(CLEAN)
    if await pg.locator('.dcw-sum').count(): break
  await pg.wait_for_selector('.dcw-sum', timeout=8000)
  sm = await pg.locator('.dcw-sum').inner_text()
  ok('+30 EXP' in sm, f'{tag} หน้าสรุปได้ +30 EXP')
  ok(all(x['answer'].upper() in sm for x in words) and words[0]['th'] in sm, f'{tag} หน้าสรุปมีคำตอบ + ความหมายครบ')
  ok(await pg.locator('.dcw-w-ex mark').count() >= len(words) - 1, f'{tag} หน้าสรุปมีประโยคตัวอย่าง (เน้นคำ)')
  helped = await pg.locator('.dcw-words li.is-helped').all_inner_texts()
  ok(len(helped) == 1 and w1['answer'].upper() in helped[0] and 'ใช้ใบ้เพิ่ม' in helped[0] and 'เปิดตัวอักษร' in helped[0], f'{tag} หน้าสรุปบอกคำที่ใช้ตัวช่วย')
  if w in (390, 1280): await pg.screenshot(path=f'{OUT}/dc_sum_{w}.png', full_page=True)
  ok(await pg.evaluate(NOFLOW), f'{tag} หน้าสรุปไม่ล้น')
  # อีกระดับ → ไม่ได้ EXP ซ้ำ
  await pg.locator('[data-dcw-other="B"]').click(); await pg.wait_for_selector('.cwg-cell', timeout=10000); await pg.wait_for_timeout(300)
  for x in tiers['B']['words']:
    await fill_word(pg, x, touch)
    await pg.locator('[data-dcw="check"]').click(); await pg.wait_for_timeout(400)
    await pg.evaluate(CLEAN)
    if await pg.locator('.dcw-sum').count(): break
  await pg.wait_for_selector('.dcw-sum', timeout=8000)
  sm = await pg.locator('.dcw-sum').inner_text()
  ok('ไม่ได้ EXP เพิ่ม' in sm and '+30 EXP' not in sm, f'{tag} ระดับที่สองไม่ได้ EXP ซ้ำ')
  n = sql(f"SELECT COUNT(*)||':'||COALESCE(SUM(amount),0) FROM exp_awards WHERE user_id={uid} AND award_key LIKE 'dcw:%'")
  ok(n == '1:30', f'{tag} exp_awards มีแถวเดียว 30 EXP ({n})')
  ok(not errs, f'{tag} ไม่มี JS error {errs[:2]}')
  await ctx.close()

async def main():
  os.makedirs(OUT, exist_ok=True)
  today = sql("SELECT to_char(NOW() AT TIME ZONE 'Asia/Bangkok','YYYY-MM-DD')")
  data = json.load(open(os.path.join(os.path.dirname(__file__), '..', '..', 'data', 'daily-crossword', f'{today}.json')))
  sizes = [(int(x.split('x')[0]), int(x.split('x')[1])) for x in os.environ.get('DC_SIZES', '390x844,820x1180,1280x860,1920x1080').split(',')]
  async with async_playwright() as p:
    b = await p.chromium.launch()
    for w, h in sizes: await run(b, w, h, data['tiers'])
    await b.close()
  print('\nRESULT:', 'ALL PASS' if not FAILS else f'{len(FAILS)} FAIL')
  for f in FAILS: print(' -', f)
  sys.exit(1 if FAILS else 0)
asyncio.run(main())
