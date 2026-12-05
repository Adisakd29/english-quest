"""
v1.29.0 Crossword เล่นกับเพื่อน (Co-op) — E2E เบราว์เซอร์จริง 2 ผู้ใช้ ที่ 390 / 820 / 1280 / 1920
  - A กับ B เป็นเพื่อนกัน (ตั้งในฐานข้อมูลทดสอบ) · A เปิดหน้าเล่น → การ์ด Crossword → สร้างห้อง → ชวน B ผ่านหน้าต่างชวนเพื่อน
  - B เห็นคำเชิญ (toast สด / รายการคำเชิญ) → เข้าร่วม
  - ไม่มีคำตอบของคำที่ยังไม่ไขในข้อมูลที่หน้าเว็บได้รับ
  - A ตอบผิด 1 ครั้ง (ข้อความแจ้ง) → ตอบถูกผ่านช่องพิมพ์ → B เห็นคำที่ A ไขบนกระดาน (สด) ภายใน 6 วินาที
  - ผลัดกันไขจนครบ → ทั้งคู่เห็นหน้าสรุป "ไขครบกระดานแล้ว" · EXP ถูกบันทึก (reason crossword)
  - ไม่ล้นแนวนอน · กระดานอยู่ในจอ · ไม่มี JS error · ภาพหน้าจอเก็บไว้ตรวจด้วยตา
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
CLEAN = "()=>document.querySelectorAll('.modal-overlay:not(.cw-modal)').forEach(m=>m.remove())"
NOFLOW = "()=>document.documentElement.scrollWidth<=innerWidth+1"

async def user(b, w, h, prefix):
  ctx = await b.new_context(viewport={'width': w, 'height': h}, service_workers='block', is_mobile=w < 900, has_touch=w < 900)
  pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
  await pg.goto(URL, timeout=90000)
  r = await pg.evaluate(REG, '%s%d' % (prefix, random.randint(100000, 999999)))
  await pg.evaluate("t=>{localStorage.setItem('wq_token',t);localStorage.setItem('eq_pwa',JSON.stringify({snoozeUntil:Date.now()+9e8}))}", r['token'])
  return ctx, pg, errs, r['user']

def cells_of(w):
  return [f"{w['row'] + (k if w['dir'] == 'down' else 0)},{w['col'] + (k if w['dir'] == 'across' else 0)}" for k in range(w['len'])]

async def gst(pg):
  return await pg.evaluate(
    "()=>{const s=document.querySelector('.cwg-cell.is-cur');return {cur:s?s.dataset.k:null,locked:[...document.querySelectorAll('.cwg-cell.is-locked')].map(b=>b.dataset.k),"
    "letters:Object.fromEntries([...document.querySelectorAll('.cwg-cell')].map(b=>[b.dataset.k,b.textContent.replace(/[0-9]/g,'').trim().toLowerCase()]))}}")

async def pick(pg, w):
  # มือถือ/แท็บเล็ต: แตะช่องบนตาราง (แตะซ้ำที่จุดตัด = สลับแนว) · จอกว้าง: คลิกคำใบ้ในรายการ
  touch = await pg.evaluate("()=>innerWidth<1024")
  if not touch:
    await pg.locator(f'[data-cw-w="{w["idx"]}"]').click(); await pg.wait_for_timeout(80); return touch
  k = cells_of(w)[-1]
  for _ in range(3):
    await pg.locator(f'.cwg-cell[data-k="{k}"]').click(); await pg.wait_for_timeout(80)
    if await pg.locator(f'[data-cw-w="{w["idx"]}"].is-sel').count(): break
  return touch

async def typeans(pg, w, word):
  """เลือกคำ → ลบของเดิม → พิมพ์ลงช่อง (มือถือ: แป้นบนจอ · จอกว้าง: แป้นพิมพ์จริง) → ส่งคำ"""
  touch = await pick(pg, w)
  st = await gst(pg)
  ks = cells_of(w); free = [k for k in ks if k not in st['locked']]
  if free:
    if st['cur'] != free[0]: await pg.locator(f'.cwg-cell[data-k="{free[0]}"]').click(); await pg.wait_for_timeout(50)
    for i, k in enumerate(ks):
      if k in st['locked']: continue
      ch = word[i].lower()
      if touch: await pg.locator(f'.cwg-key[data-key="{ch}"]').click()
      else: await pg.keyboard.press(ch)
  await pg.locator('[data-cw="submit"]').click()

async def run(b, w, h):
  tag = f'[{w}]'
  ca, A, ea, ua = await user(b, w, h, 'cwa')
  cb, B, eb, ub = await user(b, w, h, 'cwb')
  sql(f"INSERT INTO friendships (requester_id, addressee_id, status) VALUES ({ua['id']}, {ub['id']}, 'accepted')")
  for pg in (A, B):
    await pg.reload(); await pg.wait_for_timeout(2500); await pg.evaluate(CLEAN)
  # A: หน้าเล่น → การ์ด Crossword
  await A.evaluate("()=>EQApp.navigateTo('play')"); await A.wait_for_timeout(600); await A.evaluate(CLEAN)
  card = A.locator('#screen-play [data-nav-to="crossword"]')
  ok(await card.count() == 1 and await card.is_visible(), f'{tag} การ์ด Crossword ในหน้าเล่น')
  await card.click(); await A.wait_for_selector('[data-cw-tab="friends"]', timeout=10000)
  await A.locator('[data-cw-tab="friends"]').click(); await A.wait_for_selector('[data-cw="create"]', timeout=10000)
  if w in (390, 1280): await A.screenshot(path=f'{OUT}/cw_lobby_{w}.png', full_page=True)
  ok(await A.evaluate(NOFLOW), f'{tag} ล็อบบี้ไม่ล้นแนวนอน')
  await A.locator('[data-cw-lv="A1"]').click()
  await A.locator('[data-cw="create"]').click()
  await A.wait_for_selector('.cwg-board .cwg-cell', timeout=15000); await A.wait_for_timeout(400)
  code = (await A.locator('.cw-chip-code').inner_text()).strip()
  ok(len(code) == 6, f'{tag} สร้างห้อง รหัส {code}')
  st = await A.evaluate(f"()=>EQApp.api('/crossword/rooms/{code}')")
  pz = json.loads(sql(f"SELECT puzzle FROM crossword_rooms WHERE code='{code}'"))
  answers = [x['answer'] for x in pz['words']]
  leak = any('answer' in x for x in st['words']) or any(a in json.dumps(st['letters']) for a in answers if len(a) > 3)
  ok(not leak, f'{tag} หน้าเว็บไม่ได้รับคำตอบของคำที่ยังไม่ไข')
  ok(st['level'] == 'A1' and len(st['words']) >= 8, f"{tag} กระดาน A1 {len(st['words'])} คำ")
  # กระดานอยู่ในความกว้างจอ
  bx = await A.evaluate("()=>{const r=document.querySelector('.cwg-board').getBoundingClientRect();return [r.left,r.right,innerWidth]}")
  ok(bx[0] >= 0 and bx[1] <= bx[2] + 1, f'{tag} กระดานอยู่ในจอ {bx}')
  # ชวน B ผ่านหน้าต่าง
  await A.locator('[data-cw="invite"]').click()
  await A.wait_for_selector(f'[data-cw-inv="{ub["id"]}"]', timeout=8000)
  await A.locator(f'[data-cw-inv="{ub["id"]}"]').click(); await A.wait_for_timeout(600)
  ok('ส่งแล้ว' in await A.locator(f'[data-cw-inv="{ub["id"]}"]').inner_text(), f'{tag} ส่งคำเชิญแล้ว')
  await A.evaluate("()=>document.querySelectorAll('.cw-modal').forEach(m=>m.remove())")
  # B: เห็นคำเชิญ (toast สด) → หน้า Crossword มีรายการคำเชิญ
  toast = await B.evaluate("()=>[...document.querySelectorAll('.toast')].map(t=>t.innerText).join('|')")
  ok('Crossword' in toast, f'{tag} B ได้รับแจ้งคำเชิญสด ({toast[:60]})')
  await B.evaluate("()=>EQApp.navigateTo('crossword')"); await B.wait_for_selector('[data-cw-tab="friends"]', timeout=10000)
  await B.locator('[data-cw-tab="friends"]').click(); await B.wait_for_selector(f'[data-cw-join="{code}"]', timeout=10000)
  await B.locator(f'.cw-invites [data-cw-join="{code}"]').click()
  await B.wait_for_selector('.cwg-board .cwg-cell', timeout=10000); await B.wait_for_timeout(500)
  ok(await B.locator('.cw-mem').count() >= 2, f'{tag} B อยู่ในห้อง เห็นสมาชิก 2 คน')
  await A.wait_for_timeout(1500)
  ok('2' and await A.locator('.cw-mem:not(.cw-mem-add)').count() == 2, f'{tag} A เห็น B เข้าห้อง (สด)')
  # A ตอบผิด แล้วตอบถูกผ่านหน้าเว็บ
  words = pz['words']
  w0 = words[0]
  await typeans(A, w0, ('z' if w0['answer'][0] != 'z' else 'y') * w0['len']); await A.wait_for_timeout(700)
  ok('ยังไม่ใช่' in await A.locator('[data-cw="fb"]').inner_text(), f'{tag} ตอบผิดได้ข้อความแจ้ง')
  await typeans(A, w0, w0['answer'].upper()); await A.wait_for_timeout(900)
  ok(await A.locator(f'[data-cw-w="{w0["idx"]}"].is-solved').count() == 1, f'{tag} A ไขข้อแรกได้')
  await B.wait_for_function(f"()=>document.querySelector('[data-cw-w=\"{w0['idx']}\"]')?.classList.contains('is-solved')", timeout=7000)
  ok(True, f'{tag} B เห็นคำที่ A ไขบนกระดาน (สด)')
  if w in (390, 1280):
    await A.screenshot(path=f'{OUT}/cw_room_A_{w}.png', full_page=False); await B.screenshot(path=f'{OUT}/cw_room_B_{w}.png', full_page=True)
  ok(await A.evaluate(NOFLOW) and await B.evaluate(NOFLOW), f'{tag} หน้าห้องไม่ล้นแนวนอน')
  # คำใบ้จากหน้าเว็บ (B)
  w1 = words[1]
  await pick(B, w1); await B.locator('[data-cw="hint"]').click(); await B.wait_for_timeout(800)
  fbt = await B.locator("[data-cw=\"fb\"]").inner_text(); ok("เปิดตัวอักษร" in fbt, f"{tag} ใช้คำใบ้ได้ ({fbt})")
  # ผลัดกันไขที่เหลือ (ผ่านหน้าเว็บ)
  for i, x in enumerate(words[1:]):
    pg = B if i % 2 == 0 else A
    await pg.evaluate(CLEAN)
    await typeans(pg, x, x['answer']); await pg.wait_for_timeout(450)
  await A.wait_for_timeout(1500); await B.wait_for_timeout(1500)
  for nm, pg in (('A', A), ('B', B)):
    await pg.wait_for_selector('.cw-finish', timeout=8000)
    ok('ไขครบกระดานแล้ว' in await pg.locator('.cw-finish').inner_text(), f'{tag} {nm} เห็นหน้าสรุปไขครบ')
  if w in (390, 1280): await B.screenshot(path=f'{OUT}/cw_done_B_{w}.png', full_page=False)
  e = sql(f"SELECT COUNT(DISTINCT user_id) FROM exp_log WHERE reason='crossword' AND user_id IN ({ua['id']},{ub['id']})")
  ok(e == '2', f'{tag} EXP บันทึกให้ทั้งสองคน')
  ok(not ea and not eb, f'{tag} ไม่มี JS error {(ea + eb)[:2]}')
  await ca.close(); await cb.close()

async def main():
  os.makedirs(OUT, exist_ok=True)
  async with async_playwright() as p:
    b = await p.chromium.launch()
    for w, h in [(int(x.split("x")[0]), int(x.split("x")[1])) for x in os.environ.get("CW_SIZES", "390x844,820x1180,1280x860,1920x1080").split(",")]: await run(b, w, h)
    await b.close()
  print('\nRESULT:', 'ALL PASS' if not FAILS else f'{len(FAILS)} FAIL')
  for f in FAILS: print(' -', f)
  sys.exit(1 if FAILS else 0)
asyncio.run(main())
