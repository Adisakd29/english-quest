"""
v1.32.0 Collocations + Phrasal Verbs — หน้าเว็บจริง (390 / 820 / 1280 / 1920) · บัญชีจริงบน eq_dev
  - การ์ด 2 ใบในหน้าเส้นทางการเรียน → หน้าเลือกชุด → หน้าเรียน (ฟังเสียง · ตำแหน่งกรรม) → แบบฝึกครบทุกชนิด → ผล → ทบทวนข้อที่ผิด
  - ตอบผิด 1 ข้อโดยตั้งใจ · รีเฟรชกลางรอบแล้วเล่นต่อจากข้อเดิม · EXP ใน users.exp ตรงกับผลรวมที่หน้าเว็บแสดง
  - ไม่ล้นแนวนอน · ไม่มี JS error
"""
import asyncio, json, os, random, subprocess, sys
from playwright.async_api import async_playwright
URL = os.environ.get('EQ_URL', 'http://localhost:3100'); DB = os.environ.get('EQ_DB', 'postgresql://postgres:postgres@localhost:5432/eq_dev')
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
sql = lambda q: subprocess.run(['psql', DB, '-tAc', q], capture_output=True, text=True).stdout.strip()
REG = """async (n)=>{const r=await fetch('/api/auth/register',{credentials:'omit',method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:n,email:n+'@gmail.com',password:'password123'})});return r.json()}"""
CLEAN = "()=>document.querySelectorAll('.modal-overlay').forEach(m=>m.remove())"
NOANIM = '*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}'
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'data', 'phrase-banks')
ITEMS = {}
for f in ('collocations.json', 'phrasal-verbs.json'):
  for s in json.load(open(os.path.join(ROOT, f)))['sets']:
    for it in s['items']: ITEMS[it['id']] = it
FAILS = []
def ok(c, m):
  print(('PASS ' if c else 'FAIL ') + m, flush=True)
  if not c: FAILS.append(m)

async def cur(pg):
  return await pg.evaluate("()=>{const S=EQPhrases._state();return S.ses?{q:S.ses.questions[S.i],i:S.i,n:S.ses.questions.length,sid:S.ses.sessionId}:null}")

async def answer(pg, bank, right):
  """ตอบข้อปัจจุบันผ่าน UI จริง (คลิกตัวเลือก / พิมพ์ / แตะชิ้นคำ)"""
  await pg.evaluate(CLEAN)  # หน้าต่าง "เลเวลอัป!" ของจริงเด้งได้ระหว่างเล่น
  c = await cur(pg); q = c['q']; it = ITEMS[q['itemId']]
  t = q['type']
  if t == 'type':
    await pg.fill('#ph-typed', it['accept'][0] if right else 'zzz'); await click(pg, '[data-ph-typeform] button[type=submit]')
  elif t == 'order':
    seq = it['order']['accept'][0] if right else list(reversed(q['chips']))
    used = set()
    for w in seq:
      k = next(i for i, ch in enumerate(q['chips']) if ch == w and i not in used); used.add(k)
      await click(pg, f'[data-ph-place="{k}"]')
    await click(pg, '[data-ph-check-order]')
  else:
    target = it['th'] if t == 'mean' else (it['accept'][0] if bank == 'collocations' else it['verb'])
    k = q['options'].index(target) if right else next(i for i, o in enumerate(q['options']) if o != target)
    await click(pg, f'[data-ph-opt="{k}"]')
  await pg.wait_for_selector('.wk-fb', timeout=8000)
  return t, (await pg.locator('.wk-fb').get_attribute('class'))

async def click(pg, sel):
  """คลิกจริง · ถ้าหน้าต่างเลเวลอัป (ของจริง) เด้งมาบัง ปิดแล้วคลิกใหม่"""
  for _ in range(4):
    await pg.evaluate(CLEAN)
    try: await pg.locator(sel).first.click(timeout=2500); return
    except Exception: await pg.wait_for_timeout(400)
  await pg.locator(sel).first.click(timeout=5000)

async def overflow(pg):
  return await pg.evaluate("()=>document.documentElement.scrollWidth-window.innerWidth")

async def run(b, w, h):
  tag = f'[{w}]'
  ctx = await b.new_context(viewport={'width': w, 'height': h}, service_workers='block', bypass_csp=True, is_mobile=w < 900, has_touch=w < 900)
  pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
  await pg.goto(URL, timeout=90000)
  r = await pg.evaluate(REG, 'ph%d' % random.randint(100000, 999999)); uid = r['user']['id']
  await pg.evaluate("t=>{localStorage.setItem('wq_token',t);localStorage.setItem('eq_pwa',JSON.stringify({snoozeUntil:Date.now()+9e8}))}", r['token'])
  await pg.reload(); await pg.add_style_tag(content=NOANIM); await pg.wait_for_timeout(2500); await pg.evaluate(CLEAN)
  exp0 = int(sql(f'SELECT exp FROM users WHERE id={uid}'))
  await pg.evaluate("()=>EQApp.navigateTo('learn')"); await pg.wait_for_timeout(800)
  cards = pg.locator('#screen-path [data-ph-open]')
  ok(await cards.count() == 2 and await cards.first.is_visible(), f'{tag} การ์ด Collocations + Phrasal Verbs ในหน้าเส้นทางการเรียน')
  await pg.screenshot(path=f'{OUT}/ph_learn_{w}.png')

  for bank, setid in (('collocations', 'col-daily'), ('phrasal', 'pv-daily')):
    await pg.evaluate(CLEAN)
    if bank == 'collocations': await click(pg, f'#screen-path [data-ph-open="{bank}"]')
    else: await click(pg, '[data-ph-bank="phrasal"]'); await pg.wait_for_timeout(600)
    await pg.wait_for_selector('.ph-set', timeout=10000)
    ok(await pg.locator('.ph-set').count() == 8 and f'#/phrases/{bank}' in pg.url, f'{tag} {bank}: หน้าเลือกชุด 8 ชุด (v1.36.1 ชุดใหม่ 4)')
    if w == 390 or w == 1280: await pg.screenshot(path=f'{OUT}/ph_hub_{bank}_{w}.png', full_page=True)
    await click(pg, f'[data-ph-set="{setid}"]')
    await pg.wait_for_selector('.ph-item', timeout=10000)
    n_items = await pg.locator('.ph-item').count()
    ok(n_items == 10 and await pg.locator('.ph-item [data-ph-say]').count() >= 20, f'{tag} {bank}: หน้าเรียน 10 รายการ + ปุ่มฟังวลีและประโยค')
    if bank == 'phrasal':
      demo = await pg.locator('.ph-demo').first.inner_text()
      ok('turn it down' in (await pg.locator('.ph-items').inner_text()) and 'ผิด' in await pg.locator('.ph-items').inner_text(), f'{tag} phrasal: ตำแหน่งกรรม (turn it down ✓ · turn down it ✗)')
    if w in (390, 1280): await pg.screenshot(path=f'{OUT}/ph_set_{bank}_{w}.png', full_page=False)
    ok(await overflow(pg) <= 1, f'{tag} {bank}: หน้าเรียนไม่ล้นแนวนอน')
    await click(pg, '[data-ph-start]')
    await pg.wait_for_selector('.ph-q', timeout=10000)
    types = set(); wrong_done = False; refreshed = False; shown_exp = 0
    while True:
      c = await cur(pg)
      if not c: break
      nopt = await pg.locator('.ph-q [data-ph-opt]').count()
      ok(nopt == 4 and await pg.locator('#ph-typed, .ph-order').count() == 0, f'{tag} {bank} ข้อ {c["i"]+1}: 4 ตัวเลือก ({nopt}) ไม่มีช่องพิมพ์/เรียงคำ')
      right = not (c['i'] == 1)  # ตอบผิดข้อ 2 โดยตั้งใจ
      t, cls = await answer(pg, bank, right); types.add(t)
      ok(('is-right' in cls) == right, f'{tag} {bank} ข้อ {c["i"]+1} ({t}) ตรวจ{"ถูก" if right else "ผิด"}ถูกต้อง')
      if c['i'] == 1 and w in (390, 1280): await pg.screenshot(path=f'{OUT}/ph_wrong_{bank}_{w}.png')
      if t == 'order' and w in (390, 1280): await pg.screenshot(path=f'{OUT}/ph_order_{bank}_{w}.png')
      ok(await overflow(pg) <= 1, f'{tag} {bank} ข้อ {c["i"]+1}: ไม่ล้นแนวนอน') if c['i'] < 3 else None
      if c['i'] == 3 and not refreshed:
        # รีเฟรชกลางรอบ → เล่นต่อจากข้อ 5
        refreshed = True; await pg.reload(); await pg.add_style_tag(content=NOANIM)
        await pg.wait_for_selector('.ph-q', timeout=15000); await pg.evaluate(CLEAN)
        c2 = await cur(pg)
        ok(c2 and c2['i'] == 4 and c2['sid'] == c['sid'], f'{tag} {bank}: รีเฟรชแล้วเล่นต่อจากข้อ 5 รอบเดิม ({c2 and c2["i"]+1})')
        continue
      await click(pg, '[data-ph-next]')
      if c['i'] + 1 >= c['n']: break
      await pg.wait_for_selector('.ph-q', timeout=8000)
    await pg.wait_for_selector('.tq-score', timeout=10000)
    expected_types = {'pick', 'mean'} if bank == 'collocations' else {'mean', 'fill'}   # v1.36.1 ถาม–ตอบ 4 ตัวเลือกทั้งหมด
    ok(types == expected_types, f'{tag} {bank}: ชนิดข้อ 4 ตัวเลือกครบ {sorted(types)}')
    score = await pg.locator('.tq-score').inner_text()
    lab = await pg.locator('.tq-score-label').inner_text()
    ok('9' in score and '/ 10' in score, f'{tag} {bank}: หน้าสรุป 9/10 ({score.split()})')
    if w in (390, 1280, 1920): await pg.screenshot(path=f'{OUT}/ph_result_{bank}_{w}.png', full_page=True)
    ok(await overflow(pg) <= 1, f'{tag} {bank}: หน้าผลไม่ล้นแนวนอน')
    # ทบทวนข้อที่ผิด
    await click(pg, '[data-ph-review-session]')
    await pg.wait_for_selector('.ph-q', timeout=8000)
    c = await cur(pg)
    ok(c['n'] == 1 and 'ทบทวน' in await pg.locator('#ph-qtitle').inner_text(), f'{tag} {bank}: ทบทวนข้อที่ผิด 1 ข้อ')
    t, cls = await answer(pg, bank, True)
    ok('is-right' in cls, f'{tag} {bank}: ทบทวนตอบถูก ({t})')
    await click(pg, '[data-ph-next]'); await pg.wait_for_selector('.tq-score', timeout=8000)
    await click(pg, '.ph-res-actions [data-ph-hub]'); await pg.wait_for_selector('.ph-set', timeout=8000)
    hub = await pg.locator('.ph-set', has_text='').first.inner_text()
    ok('เรียนผ่าน 10/10' in hub and not await pg.locator('[data-ph-review]').count(), f'{tag} {bank}: ชุดแรกเรียนผ่าน 10/10 · ไม่มีค้างทบทวน')
  exp1 = int(sql(f'SELECT exp FROM users WHERE id={uid}'))
  logged = int(sql(f"SELECT COALESCE(SUM(amount),0) FROM exp_log WHERE user_id={uid} AND reason LIKE 'phrase_%'") or 0)
  # 2 โหมด × (9 ถูก × 15 + ผิด 3) + ทบทวนถูก 15 × 2
  ok(exp1 - exp0 == 2 * (9 * 15 + 3 + 15) and logged == exp1 - exp0, f'{tag} EXP ในบัญชีจริง +{exp1-exp0} (คาด {2*(9*15+3+15)}) · exp_log {logged}')
  prog = sql(f"SELECT bank, COUNT(*) FROM phrase_progress WHERE user_id={uid} GROUP BY bank ORDER BY bank").replace('\n', ' ')
  ok(prog == 'collocations|10 phrasal|10', f'{tag} ความคืบหน้าแยกโหมด ({prog})')
  ok(not errs, f'{tag} ไม่มี JS error {errs[:2]}')
  await ctx.close()

async def main():
  async with async_playwright() as p:
    b = await p.chromium.launch()
    for w, h in ((390, 844), (820, 1180), (1280, 800), (1920, 1080)): await run(b, w, h)
    await b.close()
  print('FAILS', len(FAILS)); [print(' -', f) for f in FAILS]
asyncio.run(main())
