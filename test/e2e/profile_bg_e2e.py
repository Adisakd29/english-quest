"""
v1.32.0 พื้นหลังโปรไฟล์ — หน้าเว็บจริง (390 / 820 / 1280 / 1920) · บัญชีจริงบน eq_dev
  - หน้าโปรไฟล์: ปุ่ม "เปลี่ยนพื้นหลัง" → ตัวอย่างบนหัวโปรไฟล์จริง → ซื้อ (ยืนยัน) → "ไว้ทีหลัง" ไม่ใส่ให้เอง → "ใช้พื้นหลังนี้"
  - รีเฟรช/อุปกรณ์อื่น (context ใหม่ ล็อกอินบัญชีเดียวกัน) เห็นเหมือนกัน · "คืนค่าเริ่มต้น"
  - ร้าน #/frames แท็บ "พื้นหลังโปรไฟล์": สถานะ ซื้อแล้ว/กำลังใช้งาน · ซื้อ → "ใช้เลย" · ดับเบิลคลิกซื้อหัก Coin ครั้งเดียว
  - คนอื่นเปิดโปรไฟล์ (สิทธิ์ทุกคน) เห็นพื้นหลัง · ตั้งเป็นส่วนตัวแล้วไม่เห็น
  - ชื่อ/เลเวล/อวตารยังเด่น (ตัวหนังสือสีขาวบนชั้นเงา) · ไม่ล้นแนวนอน · ไม่มี JS error
"""
import asyncio, os, random, subprocess, sys
from playwright.async_api import async_playwright
URL = os.environ.get('EQ_URL', 'http://localhost:3100'); DB = os.environ.get('EQ_DB', 'postgresql://postgres:postgres@localhost:5432/eq_dev')
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
sql = lambda q: subprocess.run(['psql', DB, '-tAc', q], capture_output=True, text=True).stdout.strip()
REG = """async (n)=>{const r=await fetch('/api/auth/register',{credentials:'omit',method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:n,email:n+'@gmail.com',password:'password123'})});return r.json()}"""
LOGIN = """async (e)=>{const r=await fetch('/api/auth/login',{credentials:'omit',method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({identifier:e,password:'password123'})});return r.json()}"""
CLEAN = "()=>document.querySelectorAll('.modal-overlay:not(:has(.pbg-dialog))').forEach(m=>m.remove())"
NOANIM = '*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}'
FAILS = []
def ok(c, m):
  print(('PASS ' if c else 'FAIL ') + m, flush=True)
  if not c: FAILS.append(m)
PRICE = {'pb_night_library': 300, 'pb_neon_city': 700, 'pb_above_clouds': 120}

async def click(pg, sel):
  for _ in range(4):
    await pg.evaluate(CLEAN)
    try: await pg.locator(sel).first.click(timeout=2500); return
    except Exception: await pg.wait_for_timeout(400)
  await pg.locator(sel).first.click(timeout=5000)

async def login_ctx(b, w, h, token):
  ctx = await b.new_context(viewport={'width': w, 'height': h}, service_workers='block', bypass_csp=True, is_mobile=w < 900, has_touch=w < 900)
  pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
  await pg.goto(URL, timeout=90000)
  await pg.evaluate("t=>{localStorage.setItem('wq_token',t);localStorage.setItem('eq_pwa',JSON.stringify({snoozeUntil:Date.now()+9e8}))}", token)
  await pg.reload(); await pg.add_style_tag(content=NOANIM); await pg.wait_for_timeout(2500); await pg.evaluate(CLEAN)
  return ctx, pg, errs

async def hero_bg(pg, sel='#screen-profile .pf-hero'):
  return await pg.evaluate(f"()=>{{const h=document.querySelector('{sel}');return h?[h.getAttribute('data-pbg'),getComputedStyle(h).backgroundImage]:null}}")

async def overflow(pg):
  return await pg.evaluate("()=>document.documentElement.scrollWidth-window.innerWidth")

async def run(b, w, h):
  tag = f'[{w}]'
  ctx0 = await b.new_context(service_workers='block', bypass_csp=True); p0 = await ctx0.new_page(); await p0.goto(URL, timeout=90000)
  name = 'pb%d' % random.randint(100000, 999999); vname = 'pv%d' % random.randint(100000, 999999)
  r = await p0.evaluate(REG, name); v = await p0.evaluate(REG, vname); await ctx0.close()
  uid = r['user']['id']
  ctx, pg, errs = await login_ctx(b, w, h, r['token'])
  sql(f'UPDATE coin_wallets SET balance = 1000 WHERE user_id = {uid}') or sql(f"INSERT INTO coin_wallets (user_id, balance) VALUES ({uid}, 1000) ON CONFLICT (user_id) DO UPDATE SET balance = 1000")
  if sql(f'SELECT balance FROM coin_wallets WHERE user_id={uid}') != '1000': sql(f"INSERT INTO coin_wallets (user_id, balance) VALUES ({uid}, 1000) ON CONFLICT (user_id) DO UPDATE SET balance = 1000")
  await pg.evaluate("()=>EQApp.navigateTo('profile')"); await pg.wait_for_selector('[data-pbg-open]', timeout=15000); await pg.wait_for_timeout(600)
  hb = await hero_bg(pg)
  ok(hb[0] is None and 'village' in hb[1], f'{tag} เริ่มต้น = พื้นหลังฟรี (หมู่บ้าน)')
  if w in (390, 1280): await pg.screenshot(path=f'{OUT}/pbg_default_{w}.png')
  await click(pg, '[data-pbg-open]'); await pg.wait_for_selector('#pbg-panel .pbg-card', timeout=8000)
  cards = await pg.locator('#pbg-panel .pbg-card:not(.pbg-upload)').count()   # v1.33.0 ไม่นับช่องอัปโหลดภาพ
  ok(cards == 7 and 'กำลังใช้งาน' in await pg.locator('#pbg-panel').inner_text(), f'{tag} แถบเลือก: ค่าเริ่มต้น + 6 ในร้าน ({cards}) · ป้ายกำลังใช้งาน')   # v1.35.0 + Christmas Village · Cozy Christmas
  # ตัวอย่างบนหัวโปรไฟล์จริง
  await click(pg, '[data-pbg-pick="pb_night_library"]')
  hb = await hero_bg(pg)
  ok(hb[0] == 'pb_night_library' and 'pb_night_library' in hb[1], f'{tag} แตะแล้วหัวโปรไฟล์จริงเปลี่ยนเป็นตัวอย่าง ({hb[1][-60:]})')
  ok(sql(f'SELECT profile_bg FROM users WHERE id={uid}') == '', f'{tag} ดูตัวอย่างยังไม่บันทึก')
  if w in (390, 820, 1280, 1920): await pg.screenshot(path=f'{OUT}/pbg_preview_{w}.png')
  # ชื่ออ่านง่าย: สีขาว + มีเงา · ปุ่มไม่ทับชื่อ
  st = await pg.evaluate("""()=>{const n=document.getElementById('profile-name'),b=document.querySelector('[data-pbg-open]'),a=document.getElementById('profile-avatar-lg');
    const r1=n.getBoundingClientRect(),r2=b.getBoundingClientRect(),r3=a.getBoundingClientRect();
    const hit=(p,q)=>!(p.right<=q.left||q.right<=p.left||p.bottom<=q.top||q.bottom<=p.top);
    return {c:getComputedStyle(n).color,ts:getComputedStyle(n).textShadow!=='none',over:hit(r1,r2)||hit(r3,r2),aw:r3.width}}""")
  ok(st['c'] == 'rgb(255, 255, 255)' and st['ts'] and not st['over'] and st['aw'] >= 90, f'{tag} ชื่อสีขาวมีเงา · ปุ่มไม่ทับชื่อ/อวตาร · อวตารกว้าง {st["aw"]:.0f}px')
  # ซื้อ: ดับเบิลคลิกปุ่มยืนยัน → หักครั้งเดียว · ไว้ทีหลัง = ไม่ใส่
  await click(pg, '[data-pbg-buy]'); await pg.wait_for_selector('.pbg-dialog', timeout=5000)
  await pg.locator('[data-pbgd-buy]').dblclick()
  await pg.wait_for_selector('[data-pbgd-later]', timeout=8000)
  ok(sql(f'SELECT balance FROM coin_wallets WHERE user_id={uid}') == str(1000 - PRICE['pb_night_library']), f'{tag} ดับเบิลคลิกซื้อ หัก Coin ครั้งเดียว')
  ok(sql(f"SELECT COUNT(*) FROM coin_transactions WHERE user_id={uid} AND type='COSMETIC_PURCHASE'") == '1', f'{tag} ธุรกรรมซื้อ 1 รายการ')
  if w in (390, 1280): await pg.screenshot(path=f'{OUT}/pbg_bought_{w}.png')
  await pg.locator('[data-pbgd-later]').click(); await pg.wait_for_timeout(400)
  ok(sql(f'SELECT profile_bg FROM users WHERE id={uid}') == '', f'{tag} "ไว้ทีหลัง" → ไม่ใส่ให้อัตโนมัติ')
  ok('ซื้อแล้ว' in await pg.locator('[data-pbg-pick="pb_night_library"]').inner_text(), f'{tag} การ์ดแสดง "ซื้อแล้ว"')
  await click(pg, '[data-pbg-use]'); await pg.wait_for_timeout(600)
  ok(sql(f'SELECT profile_bg FROM users WHERE id={uid}') == 'pb_night_library', f'{tag} "ใช้พื้นหลังนี้" → บันทึกที่บัญชี')
  ok(await overflow(pg) <= 1, f'{tag} หน้าโปรไฟล์ไม่ล้นแนวนอน')
  # รีเฟรช
  await pg.reload(); await pg.add_style_tag(content=NOANIM); await pg.wait_for_timeout(2000); await pg.evaluate(CLEAN)
  await pg.evaluate("()=>EQApp.navigateTo('profile')"); await pg.wait_for_timeout(1500)
  ok((await hero_bg(pg))[0] == 'pb_night_library', f'{tag} รีเฟรชแล้วพื้นหลังยังอยู่')
  if w in (390, 820, 1280, 1920): await pg.screenshot(path=f'{OUT}/pbg_applied_{w}.png')
  # อุปกรณ์อื่น (ล็อกอินใหม่)
  ctx2, pg2, errs2 = await login_ctx(b, 390 if w > 390 else 1280, 844 if w > 390 else 800, (await pg.evaluate(LOGIN, name + '@gmail.com'))['token'])
  await pg2.evaluate("()=>EQApp.navigateTo('profile')"); await pg2.wait_for_timeout(2000)
  ok((await hero_bg(pg2))[0] == 'pb_night_library', f'{tag} อีกอุปกรณ์เห็นพื้นหลังเดียวกัน')
  await ctx2.close()
  # ร้าน: แท็บพื้นหลังโปรไฟล์
  await pg.evaluate("()=>{EQCos._state.tab='pbg';EQApp.navigateTo('frames')}"); await pg.wait_for_selector('#cos-tab-pbg[aria-selected="true"]', timeout=10000)
  shop = await pg.locator('#cos-panel').inner_text()
  ok('กำลังใช้งาน' in shop and 'ห้องสมุดยามค่ำคืน' in shop and 'เมืองนีออน' in shop and 'ท้องฟ้าเหนือเมฆ' in shop, f'{tag} ร้าน "พื้นหลังโปรไฟล์": ชื่อ/ราคา/สถานะ')
  await click(pg, '[data-cos-pick="pb_above_clouds"]')
  pv = await pg.evaluate("()=>document.querySelector('.cos-pbg-prev').getAttribute('data-pbg')")
  ok(pv == 'pb_above_clouds', f'{tag} ร้าน: ตัวอย่างหัวโปรไฟล์')
  if w in (390, 1280, 1920): await pg.screenshot(path=f'{OUT}/pbg_shop_{w}.png', full_page=True)
  await click(pg, '[data-cos-buy="pb_above_clouds"]'); await pg.wait_for_selector('[data-pbgd-buy]', timeout=5000)
  await pg.locator('[data-pbgd-buy]').click(); await pg.wait_for_selector('[data-pbgd-use]', timeout=8000)
  ok(sql(f'SELECT profile_bg FROM users WHERE id={uid}') == 'pb_night_library', f'{tag} ร้าน: ซื้อแล้วยังไม่เปลี่ยนจนกด "ใช้เลย"')
  await pg.locator('[data-pbgd-use]').click(); await pg.wait_for_timeout(900)
  ok(sql(f'SELECT profile_bg FROM users WHERE id={uid}') == 'pb_above_clouds', f'{tag} ร้าน: "ใช้เลย" → ใช้งาน')
  shop = await pg.locator('#cos-panel').inner_text()
  ok(shop.count('ซื้อแล้ว') >= 1 and 'กำลังใช้งาน' in shop, f'{tag} ร้าน: ห้องสมุด=ซื้อแล้ว · ท้องฟ้า=กำลังใช้งาน')
  ok(sql(f'SELECT balance FROM coin_wallets WHERE user_id={uid}') == str(1000 - 300 - 120), f'{tag} ยอด Coin ถูกต้อง')
  ok(await overflow(pg) <= 1, f'{tag} ร้านไม่ล้นแนวนอน')
  # คนอื่นเปิดดู (ตั้งสิทธิ์โปรไฟล์ = ทุกคน)
  await pg.evaluate("async()=>EQApp.api('/privacy',{method:'PUT',body:{profile:'public'}})")
  ctx3, pg3, errs3 = await login_ctx(b, w, h, v['token'])
  await pg3.evaluate(f"()=>{{location.hash='#/user/{uid}'}}"); await pg3.wait_for_timeout(2500); await pg3.evaluate(CLEAN)
  hv = await hero_bg(pg3, '.up-head')
  ok(hv and hv[0] == 'pb_above_clouds', f'{tag} คนอื่นเห็นพื้นหลัง (สิทธิ์ทุกคน) {hv and hv[0]}')
  if w in (390, 1280): await pg3.screenshot(path=f'{OUT}/pbg_other_{w}.png')
  await pg.evaluate("async()=>EQApp.api('/privacy',{method:'PUT',body:{profile:'private'}})")
  await pg3.reload(); await pg3.wait_for_timeout(2500); await pg3.evaluate(CLEAN)
  hv = await hero_bg(pg3, '.up-head')
  ok(hv is None or hv[0] is None, f'{tag} ตั้งเป็นส่วนตัว → คนอื่นไม่เห็นพื้นหลัง')
  await ctx3.close()
  # คืนค่าเริ่มต้น
  await pg.evaluate("()=>EQApp.navigateTo('profile')"); await pg.wait_for_selector('[data-pbg-open]', timeout=8000); await pg.wait_for_timeout(800)
  await click(pg, '[data-pbg-open]'); await pg.wait_for_selector('[data-pbg-reset]', timeout=5000)
  await click(pg, '[data-pbg-reset]'); await pg.wait_for_timeout(700)
  ok(sql(f'SELECT profile_bg FROM users WHERE id={uid}') == '' and (await hero_bg(pg))[0] is None, f'{tag} คืนค่าเริ่มต้น')
  ok(sql(f"SELECT COUNT(*) FROM user_cosmetics WHERE user_id={uid} AND item_id LIKE 'pb_%'") == '2', f'{tag} คืนค่าแล้วของยังอยู่ในคลัง')
  # ธีมเว็บยังทำงาน
  await pg.evaluate("()=>document.documentElement.setAttribute('data-theme','light')"); await pg.wait_for_timeout(200)
  ok(not errs and not errs2 and not errs3, f'{tag} ไม่มี JS error {(errs+errs2+errs3)[:2]}')
  await ctx.close()

async def main():
  async with async_playwright() as p:
    b = await p.chromium.launch()
    for w, h in ((390, 844), (820, 1180), (1280, 800), (1920, 1080)): await run(b, w, h)
    await b.close()
  print('FAILS', len(FAILS)); [print(' -', f) for f in FAILS]
asyncio.run(main())
