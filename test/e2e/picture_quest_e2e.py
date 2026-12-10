"""
v1.30.0 Picture Quest — หน้าเว็บจริง (390 / 820 / 1280 / 1920)
  - ล็อบบี้: การ์ด Picture Quest ในหมวดกิจกรรม · หน้าเล่น: การ์ดเข้าโหมด
  - ภาพเรนเดอร์สมจริง (Blender) โหลดได้ · ทุกวัตถุทั้ง 8 ฉาก (96 ชิ้น): แตะที่จุดทดสอบบนจอจริงแล้วเลือกได้ถูกชิ้น (มือถือซูมก่อนแตะ)
  - ไฮไลต์เฉพาะชิ้นที่เลือก · ผิด → ลองใหม่ · สะกดใกล้เคียง → บอกแต่ไม่นับ · ใบ้ตัวแรก · ข้ามไปชิ้นอื่น · หาชิ้นที่เหลือ
  - ถูก → เครื่องหมายถูก + คำศัพท์บนภาพ + EXP ชิ้นละ 3 · รีเฟรชแล้วเล่นต่อ · ครบ → หน้าสรุป (คำ คำแปล ประโยค ใช้คำใบ้) · โบนัสจบด่านครั้งแรกเท่านั้น
  - มือถือ/แท็บเล็ต: พิมพ์ด้วยแป้นพิมพ์บนจอ (แตะปุ่มจริง) · คีย์บอร์ด (คอมพิวเตอร์): Tab ไปที่วัตถุ + Enter เลือก · ไม่ล้นแนวนอน · ไม่มี JS error
"""
import asyncio, json, os, random, subprocess, sys
from playwright.async_api import async_playwright
URL = os.environ.get('EQ_URL', 'http://localhost:3100'); DB = os.environ.get('EQ_DB', 'postgresql://postgres:postgres@localhost:5432/eq_dev')
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SC = {k: json.load(open(os.path.join(ROOT, 'data', 'picture-quest', f'{k}.json'))) for k in ['classroom', 'kitchen', 'bedroom', 'bathroom', 'living-room', 'garden', 'office', 'workbench']}
sql = lambda q: subprocess.run(['psql', DB, '-tAc', q], capture_output=True, text=True).stdout.strip()
REG = """async (n)=>{const r=await fetch('/api/auth/register',{credentials:'omit',method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:n,email:n+'@gmail.com',password:'password123'})});return r.json()}"""
CLEAN = "()=>document.querySelectorAll('.modal-overlay').forEach(m=>m.remove())"
NOANIM = '*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}'
FAILS = []
def ok(c, m):
  print(('PASS ' if c else 'FAIL ') + m, flush=True)
  if not c: FAILS.append(m)
no_overflow = "()=>document.documentElement.scrollWidth<=innerWidth+1"
# จุดในพิกัด viewBox → จุดบนจอ (ผ่าน getScreenCTM ของ SVG จริง = รวม transform ย่อ/ขยาย/เลื่อน)
TO_SCREEN = """([x,y])=>{const s=document.querySelector('.pq-svg');const p=s.createSVGPoint();p.x=x;p.y=y;const q=p.matrixTransform(s.getScreenCTM());return [q.x,q.y]}"""

async def run(b, w, h):
  tag = f'[{w}]'
  ctx = await b.new_context(viewport={'width': w, 'height': h}, service_workers='block', is_mobile=w < 900, has_touch=w < 900)
  pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
  await pg.goto(URL, timeout=90000)
  r = await pg.evaluate(REG, 'pq%d' % random.randint(100000, 999999)); uid = r['user']['id']
  await pg.evaluate("t=>{localStorage.setItem('wq_token',t);localStorage.setItem('eq_pwa',JSON.stringify({snoozeUntil:Date.now()+9e8}))}", r['token'])
  await pg.reload(); await pg.add_style_tag(content=NOANIM); await pg.wait_for_timeout(2500); await pg.evaluate(CLEAN)
  # ล็อบบี้ + หน้าเล่น
  await pg.evaluate("()=>EQApp.navigateTo('home')"); await pg.wait_for_selector('[data-pq-home]', timeout=15000)
  ok('PICTURE QUEST' in (await pg.locator('#home-pq-slot').inner_text()).upper(), f'{tag} การ์ดในหมวดกิจกรรมของล็อบบี้')
  await pg.evaluate("()=>EQApp.navigateTo('play')"); await pg.wait_for_timeout(600)
  ok(await pg.locator('.play-card.pq-entry').count() == 1, f'{tag} การ์ดในหน้าเล่น')
  await pg.evaluate(CLEAN); await pg.locator('.play-card.pq-entry').click()
  await pg.wait_for_selector('[data-pq-open]', timeout=15000)
  ok(await pg.locator('[data-pq-open]').count() == 8, f'{tag} 8 ด่าน')
  if w in (390, 1280): await pg.screenshot(path=f'{OUT}/pq_hub_{w}.png')

  # ---- ทุกวัตถุ: แตะบนจอจริงแล้วเลือกถูกชิ้น · กรอบภาพที่วาดอยู่ในพื้นที่แตะ ----
  for sid, s in SC.items():
    await pg.evaluate(f"()=>EQPicQuest.open('{sid}')"); await pg.wait_for_selector('.pq-hit', timeout=15000); await pg.wait_for_timeout(200)
    bad = []
    for i, o in enumerate(s['objects']):
      await pg.evaluate("()=>{const S=EQPicQuest._state();S.sel=null;S.z={s:1,x:0,y:0}}"); await pg.locator('[data-pq-fit]').click()
      if w < 900:   # มือถือ/แท็บเล็ต: ซูมเข้าที่วัตถุก่อน (แบบที่ผู้เล่นทำ) แล้วแตะ
        await pg.evaluate(f"()=>{{const S=EQPicQuest._state();const o=S.d.objects[{i}];const b=document.getElementById('pq-stage').getBoundingClientRect();const u=b.width/S.d.view[0];S.z.s={2 if w < 500 else 1.4};S.z.x=b.width/2-{o['tap'][0]}*u*S.z.s;S.z.y=b.height/2-{o['tap'][1]}*u*S.z.s;document.getElementById('pq-world').style.transform='';}}")
        await pg.evaluate("()=>{const w=document.getElementById('pq-world');const S=EQPicQuest._state();w.style.transform=`translate(${S.z.x}px, ${S.z.y}px) scale(${S.z.s})`}")
      x, y = await pg.evaluate(TO_SCREEN, o['tap'])
      if w < 900: await pg.touchscreen.tap(x, y)
      else: await pg.mouse.click(x, y)
      await pg.wait_for_timeout(80)
      sel = await pg.evaluate("()=>EQPicQuest._state().sel")
      if sel != o['id']: bad.append(f"{o['word']}→{sel}")
    ok(not bad, f'{tag} {sid}: แตะทุกชิ้นแล้วเลือกถูกชิ้น ({len(s["objects"])} ชิ้น) {bad}')
    # ภาพเรนเดอร์จริงโหลดสำเร็จ (ขนาดตรงกับข้อมูลด่าน) — ความตรงของพื้นที่แตะกับภาพตรวจตอนสร้าง (build_photos.py จากพิกเซลที่มองเห็นจริง)
    loaded = await pg.evaluate("""async (src)=>{const i=new Image();i.src=src;await i.decode().catch(()=>{});return [i.naturalWidth,i.naturalHeight]}""", s['photo'])
    ok(loaded == s['view'], f'{tag} {sid}: ภาพจริงโหลดได้ {loaded}')
  await pg.evaluate("()=>EQPicQuest.open('kitchen')"); await pg.wait_for_selector('.pq-hit', timeout=15000)

  # ---- ห้องครัว: ผิด/ใกล้เคียง/ใบ้/ข้าม/หาชิ้นที่เหลือ/ถูก ----
  K = SC['kitchen']['objects']
  async def pick(i):
    await pg.evaluate("()=>{const S=EQPicQuest._state();S.z={s:1,x:0,y:0}}"); await pg.locator('[data-pq-fit]').click()
    x, y = await pg.evaluate(TO_SCREEN, K[i]['tap'])
    if w < 900: await pg.touchscreen.tap(x, y)
    else: await pg.mouse.click(x, y)
    await pg.wait_for_timeout(120)
  async def typed(text):
    if w < 900:   # มือถือ/แท็บเล็ต: พิมพ์ด้วยแป้นพิมพ์บนจอ (แตะจริงที่ปุ่ม) แล้วกด "ตรวจคำตอบ"
      await pg.locator('[data-pq-key="clear"]').tap()
      for ch in text.lower():
        await pg.locator(f'[data-pq-key="{"space" if ch == " " else ch}"]').tap()
      await pg.locator('[data-pq-key="go"]').tap()
    else:
      await pg.fill('#pq-input', text); await pg.locator('#pq-send').click()
  async def answer(text):
    await typed(text); await pg.wait_for_timeout(500)
    return await pg.locator('#pq-fb').inner_text()
  await pick(0)
  ok(await pg.locator('.pq-obj.is-sel').count() == 1 and await pg.locator('.pq-badge').count() == 1, f'{tag} ไฮไลต์เฉพาะชิ้นที่เลือก + หมายเลข')
  ok('วัตถุที่ 1' in await pg.locator('#pq-sel-label').inner_text(), f'{tag} ช่องตอบบอกหมายเลขวัตถุ')
  t = await answer('microwave'); ok('ยังไม่ถูก' in t and await pg.locator('.pq-obj.is-found').count() == 0, f'{tag} ตอบผิด → ลองใหม่')
  t = await answer('refrigerater'); ok('ใกล้แล้ว' in t and await pg.locator('.pq-obj.is-found').count() == 0, f'{tag} สะกดใกล้เคียง → บอกแต่ไม่นับ')
  await pg.locator('[data-pq-hint]').click(); await pg.wait_for_timeout(400)
  ok('R' in await pg.locator('#pq-hint').inner_text(), f'{tag} ใบ้ตัวอักษรแรก')
  if w == 390: await pg.screenshot(path=f'{OUT}/pq_play_{w}.png')
  t = await answer('Fridge'); ok('ถูกต้อง' in t and 'ตู้เย็น' in t, f'{tag} คำเรียกอื่น (fridge) ถูก')
  ok(await pg.locator('.pq-obj.is-found .pq-mark').count() == 1, f'{tag} ขึ้นเครื่องหมายถูก')
  ok('+3 EXP' in t, f'{tag} ทายถูกแต่ละชิ้น = +3 EXP ทันที ({t.strip()[:60]})')
  lab = await pg.evaluate("()=>{const t=document.querySelector('.pq-label text');if(!t)return null;const r=t.getBoundingClientRect();const s=document.getElementById('pq-stage').getBoundingClientRect();return [t.textContent,Math.round(r.height),r.left>=s.left-1&&r.right<=s.right+1]}")
  ok(lab and lab[0] == 'refrigerator' and lab[1] >= 10 and lab[2], f'{tag} ตอบถูก → คำศัพท์ขึ้นบนภาพตรงวัตถุ อ่านออก (สูง ≥10px) และอยู่ในภาพ {lab}')
  inp = await pg.evaluate("()=>{const i=document.getElementById('pq-input');return [i.readOnly,i.getAttribute('inputmode'),document.querySelectorAll('[data-pq-key]').length,Math.min(...[...document.querySelectorAll('.pq-key')].map(b=>b.getBoundingClientRect().height))]}")
  if w < 900: ok(inp[0] and inp[1] == 'none' and inp[2] == 30 and inp[3] >= 40 and await pg.input_value('#pq-input') == '', f'{tag} แป้นพิมพ์บนจอ (แบบ Raid) · ไม่เปิดคีย์บอร์ดเครื่อง · ปุ่มสูง ≥40px {inp}')
  else: ok(not inp[0] and not await pg.locator('.pq-kb').is_visible(), f'{tag} คอมพิวเตอร์: พิมพ์ด้วยคีย์บอร์ดจริง (ไม่แสดงแป้นบนจอ) {inp}')
  bar = await pg.evaluate("()=>{const b=document.getElementById('pq-ans').getBoundingClientRect();return [Math.round(b.top),Math.round(b.bottom),innerHeight]}")
  ok(bar[1] <= bar[2] + 1, f'{tag} แผงตอบ + แป้นพิมพ์อยู่ในจอ {bar}')
  await pg.locator('[data-pq-find]').click(); await pg.wait_for_timeout(300)
  s1 = await pg.evaluate("()=>EQPicQuest._state().sel")
  ok(s1 and s1 != 'o1', f'{tag} หาชิ้นที่เหลือ → เลือกชิ้นที่ยังไม่ตอบ ({s1})')
  await pg.locator('[data-pq-next]').click(); await pg.wait_for_timeout(200)
  s2 = await pg.evaluate("()=>EQPicQuest._state().sel")
  ok(s2 and s2 != s1 and s2 != 'o1', f'{tag} ข้ามไปชิ้นอื่น ({s1}→{s2})')
  ok(await pg.evaluate(no_overflow), f'{tag} ไม่ล้นแนวนอน')
  if w in (820, 1280, 1920): await pg.screenshot(path=f'{OUT}/pq_play_{w}.png')
  # รีเฟรช → เล่นต่อ
  await pg.reload(); await pg.add_style_tag(content=NOANIM); await pg.wait_for_timeout(2500); await pg.evaluate(CLEAN)
  await pg.evaluate("()=>EQPicQuest.open('kitchen')"); await pg.wait_for_selector('.pq-hit', timeout=15000)
  ok(await pg.locator('.pq-obj.is-found').count() == 1 and '1/12' in await pg.locator('#pq-count').inner_text(), f'{tag} รีเฟรชแล้วเล่นต่อ (1/12)')
  # คีย์บอร์ด (คอมพิวเตอร์)
  if w >= 1280:
    await pg.locator('.pq-hit').nth(2).focus(); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(150)
    ok(await pg.evaluate("()=>EQPicQuest._state().sel") == 'o3' and await pg.evaluate("()=>document.activeElement.id") == 'pq-input', f'{tag} คีย์บอร์ด: Tab ไปวัตถุ + Enter เลือก → โฟกัสช่องตอบ')
  # ตอบให้ครบ → สรุป · EXP ครั้งเดียว
  exp0 = int(sql(f'SELECT exp FROM users WHERE id={uid}'))
  for i, o in enumerate(K[1:], start=1):
    await pick(i); await typed(o['word']); await pg.wait_for_timeout(250)
  await pg.wait_for_selector('.pq-sum', timeout=10000)
  items = await pg.locator('.pq-sum li').all_inner_texts()
  ok(len(items) == 12 and any('ใช้คำใบ้' in x for x in items) and 'refrigerator' in items[0] and 'ตู้เย็น' in items[0], f'{tag} หน้าสรุป: คำ คำแปล ประโยค + ป้ายใช้คำใบ้')
  gained = int(sql(f'SELECT exp FROM users WHERE id={uid}')) - exp0
  ok(gained == 11 * 3 + 10 and 'โบนัสจบด่าน +10 EXP' in await pg.locator('.pq-hero').inner_text(), f'{tag} อีก 11 ชิ้น ×3 + โบนัสจบด่าน 10 = +{gained} EXP')
  if w in (390, 1280): await pg.screenshot(path=f'{OUT}/pq_sum_{w}.png', full_page=True)
  await pg.locator('[data-pq-replay]').click(); await pg.wait_for_selector('.pq-hit', timeout=10000)
  for i, o in enumerate(K):
    await pick(i); await typed(o['word']); await pg.wait_for_timeout(200)
  await pg.wait_for_selector('.pq-sum', timeout=10000)
  ok(int(sql(f'SELECT exp FROM users WHERE id={uid}')) - exp0 == 43 and 'รับ EXP ไปแล้ว' in await pg.locator('.pq-hero').inner_text(), f'{tag} เล่นซ้ำไม่ได้ EXP เพิ่ม')
  ok(await pg.evaluate(no_overflow), f'{tag} หน้าสรุปไม่ล้น')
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
