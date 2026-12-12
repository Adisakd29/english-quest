"""
v1.35.0 Christmas Collection 2569 (ร้าน Coin) — ทดสอบจากหน้าเว็บจริง (390 / 820 / 1280 / 1920)
  - แบนเนอร์อยู่ในร้าน Coin (#/shop) · กดแล้วกรองคอลเลกชัน "คริสต์มาส 2569" → การ์ดอวาตาร์ 19 + ของตกแต่งโปรไฟล์ 5
  - ลองสวม (Preview เดิม) · ซื้อเสื้อ → Coin ลดตรงกับฐานข้อมูล · สวม · โหลดหน้าใหม่ยังสวมอยู่
  - ของตกแต่ง: ลองดูบนหัวโปรไฟล์ · ซื้อฉายา → ใช้ → หน้าโปรไฟล์ของคนอื่นเห็นฉายาทอง (ผู้ใช้อีกบัญชี)
  - ไม่ล้นแนวนอน · ไม่มี JS error · ภาพหน้าจอ
"""
import asyncio, os, random, subprocess, sys
from playwright.async_api import async_playwright
URL = os.environ.get('EQ_URL', 'http://localhost:3100'); DB = os.environ.get('EQ_DB', 'postgresql://postgres:postgres@localhost:5432/eq_dev')
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
sql = lambda q: subprocess.run(['psql', DB, '-tAc', q], capture_output=True, text=True).stdout.strip()
REG = """async (n)=>{const r=await fetch('/api/auth/register',{credentials:'omit',method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:n,email:n+'@gmail.com',password:'password123'})});return r.json()}"""
CLEAN = "()=>document.querySelectorAll('.modal-overlay:not(.xs-keep)').forEach(m=>{if(!m.querySelector('.xs-dialog,.sh-confirm'))m.remove()})"
NOANIM = '*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}'
no_overflow = "()=>document.documentElement.scrollWidth<=innerWidth+1"
FAILS = []
def ok(c, m):
  print(('PASS ' if c else 'FAIL ') + m, flush=True)
  if not c: FAILS.append(m)

async def login(ctx, name):
  pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
  await pg.goto(URL, timeout=90000)
  r = await pg.evaluate(REG, name)
  await pg.evaluate("t=>{localStorage.setItem('wq_token',t);localStorage.setItem('eq_pwa',JSON.stringify({snoozeUntil:Date.now()+9e8}))}", r['token'])
  return pg, r['user']['id'], errs

async def run(b, w, h):
  tag = f'[{w}]'
  mob = w < 900
  ctx = await b.new_context(viewport={'width': w, 'height': h}, service_workers='block', is_mobile=mob, has_touch=mob)
  pg, uid, errs = await login(ctx, 'xs%d' % random.randint(100000, 999999))
  await pg.goto(URL + '/#/shop'); await pg.reload()
  await pg.add_style_tag(content=NOANIM); await pg.wait_for_timeout(2500); await pg.evaluate(CLEAN)
  sql(f"UPDATE coin_wallets SET balance = 2000 WHERE user_id = {uid}")
  await pg.evaluate("()=>EQApp.navigateTo('shop')")
  await pg.wait_for_selector('.xs-banner', timeout=20000)
  ok(await pg.locator('#screen-shop .xs-banner').count() == 1, f'{tag} แบนเนอร์อยู่ในร้าน Coin')
  chips = await pg.locator('#sh-cols').inner_text()
  ok('รางวัลกิจกรรม' not in chips and await pg.locator('#sh-cols [data-collection="christmas26"]').count() == 0, f'{tag} ร้าน Coin ไม่มีชิปของแลกเกล็ดหิมะ')
  bb = await pg.locator('.xs-banner').bounding_box()
  ok(bb and bb['width'] <= w and bb['height'] >= 200, f'{tag} แบนเนอร์ขนาด {bb and int(bb["width"])}×{bb and int(bb["height"])}')
  title_vis = await pg.evaluate("()=>{const t=document.querySelector('.xs-title').getBoundingClientRect();const b=document.querySelector('.xs-banner').getBoundingClientRect();return t.right<=b.right+1&&t.bottom<=b.bottom+1&&t.width>50}")
  ok(title_vis, f'{tag} ชื่อคอลเลกชันอยู่ในแบนเนอร์ครบ')
  await pg.screenshot(path=f'{OUT}/xs_{w}_banner.png')
  await pg.locator('.xs-banner').click()
  await pg.wait_for_selector('.xs-cos-card', timeout=20000)
  n_av = await pg.locator('#sh-grid .sh-card').count()
  n_cos = await pg.locator('.xs-cos-card').count()
  more = await pg.locator('[data-more]').count()
  ok(n_av + (5 if more else 0) >= 19 and n_cos == 5, f'{tag} การ์ดอวาตาร์ {n_av} (+โหลดเพิ่ม={more}) · ของตกแต่ง {n_cos}')
  ok(await pg.locator('.xs-banner.is-active').count() == 1 and await pg.locator('#sh-cols [data-collection="xmas2569"].active').count() == 1, f'{tag} ตัวกรองคอลเลกชันทำงาน (แบนเนอร์ + ชิป)')
  ok(await pg.evaluate(no_overflow), f'{tag} ไม่ล้นแนวนอน (คอลเลกชัน)')
  # ลองสวมเสื้อแมว
  await pg.locator('[data-preview="top_xc69_tee_cat"]').click(); await pg.wait_for_timeout(800)
  ok(await pg.locator('#sh-try .sh-try').count() == 1, f'{tag} ลองสวม (Preview เดิม)')
  await pg.screenshot(path=f'{OUT}/xs_{w}_try.png')
  # ซื้อ
  bal0 = int(sql(f"SELECT balance FROM coin_wallets WHERE user_id = {uid}"))
  await pg.locator('#sh-try [data-buy="top_xc69_tee_cat"]').click()
  await pg.locator('.sh-confirm [data-confirm]').click()
  await pg.wait_for_selector('[data-equip-now]', timeout=10000)
  bal1 = int(sql(f"SELECT balance FROM coin_wallets WHERE user_id = {uid}"))
  price = int(sql("SELECT price FROM avatar_items WHERE id = 'top_xc69_tee_cat'"))
  ok(bal0 - bal1 == price == 250, f'{tag} หัก Coin {bal0}-{bal1} = ราคา {price}')
  await pg.locator('[data-equip-now]').click(); await pg.wait_for_timeout(1200)
  ok(sql(f"SELECT top_item_id FROM user_avatar WHERE user_id = {uid}") == 'top_xc69_tee_cat', f'{tag} สวมแล้วบันทึกในฐานข้อมูล')
  # ของตกแต่ง: ลองดูกรอบ → ปิด · ซื้อฉายา → ใช้
  await pg.locator('[data-xs-try="pf_xc69_lights"]').click(); await pg.wait_for_selector('.xs-dialog .xs-hero.is-big', timeout=8000)
  ok(await pg.locator('.xs-dialog .xs-pf use').count() >= 1, f'{tag} ลองดูกรอบบนหัวโปรไฟล์')
  await pg.screenshot(path=f'{OUT}/xs_{w}_frame_try.png')
  await pg.locator('.xs-dialog [data-xs-close]').click()
  await pg.locator('.xs-cos [data-xs-buy="tt_xc69_spirit"]').click()
  await pg.locator('.xs-dialog [data-xs-ok]').click()
  await pg.wait_for_selector('.xs-dialog [data-xs-equip="tt_xc69_spirit"]', timeout=8000)
  await pg.locator('.xs-dialog [data-xs-equip="tt_xc69_spirit"]').click(); await pg.wait_for_timeout(1200)
  ok(sql(f"SELECT shop_title FROM users WHERE id = {uid}") == 'tt_xc69_spirit', f'{tag} ซื้อ+ใช้ฉายา (ฐานข้อมูล)')
  ok(int(sql(f"SELECT balance FROM coin_wallets WHERE user_id = {uid}")) == bal1 - 300, f'{tag} หัก Coin ฉายา 300')
  await pg.evaluate("()=>window.scrollTo(0,0)")
  await pg.screenshot(path=f'{OUT}/xs_{w}_collection.png', full_page=False)
  cos_top = await pg.evaluate("()=>document.querySelector('#sh-xmas-cos').getBoundingClientRect().top+scrollY")
  await pg.evaluate(f"()=>window.scrollTo(0,{int(cos_top) - 60})"); await pg.wait_for_timeout(400)
  await pg.screenshot(path=f'{OUT}/xs_{w}_cos.png')
  # โหลดหน้าใหม่: ยังสวม/ใช้อยู่
  await pg.reload(); await pg.wait_for_timeout(2500); await pg.evaluate(CLEAN)
  await pg.evaluate("()=>EQApp.navigateTo('profile')"); await pg.wait_for_timeout(2500)
  t = await pg.locator('#screen-profile .pf-title.title-style-xmas').count()
  ok(t == 1, f'{tag} โปรไฟล์ตัวเองแสดงฉายาทองหลังรีโหลด')
  await pg.screenshot(path=f'{OUT}/xs_{w}_profile.png')
  # ผู้เล่นอื่นเห็น
  await pg.evaluate("async()=>{await EQApp.api('/privacy',{method:'PUT',body:{profile:'public'}})}")
  ctx2 = await b.new_context(viewport={'width': w, 'height': h}, service_workers='block', is_mobile=mob, has_touch=mob)
  pg2, uid2, errs2 = await login(ctx2, 'xv%d' % random.randint(100000, 999999))
  await pg2.goto(URL + f'/#/user/{uid}'); await pg2.reload(); await pg2.wait_for_timeout(3500); await pg2.evaluate(CLEAN)
  ok(await pg2.locator('.up-title.title-style-xmas').count() == 1, f'{tag} ผู้เล่นอื่นเห็นฉายา Christmas Spirit')
  await pg2.screenshot(path=f'{OUT}/xs_{w}_other.png')
  ok(await pg.evaluate(no_overflow) and await pg2.evaluate(no_overflow), f'{tag} ไม่ล้นแนวนอน (โปรไฟล์)')
  ok(not errs and not errs2, f'{tag} ไม่มี JS error {errs[:2]} {errs2[:2]}')
  await ctx.close(); await ctx2.close()

async def main():
  async with async_playwright() as p:
    b = await p.chromium.launch()
    for w, h in ((390, 844), (820, 1180), (1280, 800), (1920, 1080)):
      try: await run(b, w, h)
      except Exception as e: ok(False, f'[{w}] exception {e!r}'[:300])
    await b.close()
  print('FAILS', len(FAILS)); [print(' -', f) for f in FAILS]
asyncio.run(main())
