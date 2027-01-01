"""v1.41.6 (แพตช์เดิม) เสื้อผ้าพิมพ์ลาย (config/avatarPrints.js) ในร้าน Coin — ผู้เล่นจริงในเบราว์เซอร์ (เซิร์ฟเวอร์ :3100 · ฐานข้อมูล eq_dev)
   ทุกชิ้นอยู่ในธีมของมัน · ภาพย่อจากโมเดลจริงโหลดได้ · ลองสวม (3D ลายขึ้นจริง: นับสีของลายในพื้นที่ตัวละคร) · ซื้อ (หัก Coin ตามราคา) · สวม (ฐานข้อมูล)
   · ไม่ล้นจอ · ไม่มี JS error · ทุกความกว้าง     python3 test/e2e/prints_shop_e2e.py [โฟลเดอร์ภาพ]"""
import asyncio, os, random, sys, json, subprocess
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


PRINTS = json.loads(subprocess.run(['node', '-e', "console.log(JSON.stringify(require('./config/avatarPrints').PRINTS))"], capture_output=True, text=True, cwd=os.path.join(os.path.dirname(__file__), '..', '..')).stdout)

async def run(b, w, h):
  tag = f'[{w}]'
  mob = w < 900
  ctx = await b.new_context(viewport={'width': w, 'height': h}, service_workers='block', is_mobile=mob, has_touch=mob)
  pg, uid, errs = await login(ctx, 'ps%d' % random.randint(100000, 999999))
  await pg.goto(URL + '/#/shop'); await pg.reload()
  await pg.add_style_tag(content=NOANIM); await pg.wait_for_timeout(2500); await pg.evaluate(CLEAN)
  sql(f"UPDATE coin_wallets SET balance = 2000 WHERE user_id = {uid}")
  await pg.evaluate("()=>EQApp.navigateTo('shop')"); await pg.wait_for_timeout(1500)
  for k, p in enumerate(PRINTS):
    await pg.locator(f'#sh-cols [data-collection="{p["collection"]}"]').first.click(); await pg.wait_for_timeout(1200)
    for _ in range(4):
      if await pg.locator(f'[data-preview="{p["id"]}"]').count(): break
      if await pg.locator('[data-more]').count(): await pg.locator('[data-more]').first.click(); await pg.wait_for_timeout(1000)
    ok(await pg.locator(f'[data-preview="{p["id"]}"]').count() >= 1, f'{tag} {p["id"]} อยู่ในธีม {p["collection"]}')
    img = await pg.evaluate(f"""()=>{{const c=document.querySelector('[data-preview="{p["id"]}"]');const card=c&&c.closest('.sh-card');const i=card&&card.querySelector('img');return i?[i.getAttribute('src'),i.complete&&i.naturalWidth>0]:null}}""")
    ok(img and p['id'] in img[0] and img[1], f'{tag} ภาพย่อจากโมเดลจริง {img}')
    if k == 0 or (k == 3 and w >= 900):   # ลองสวม + ซื้อ + สวม (ฮาวาย ทุกจอ · ฮู้ดดี้พลุ จอใหญ่)
      await pg.locator(f'[data-preview="{p["id"]}"]').first.click(); await pg.wait_for_timeout(9000)
      ok(await pg.locator('#sh-try .sh-try').count() == 1, f'{tag} ลองสวม {p["id"]}')
      await pg.locator('#sh-try').scroll_into_view_if_needed(); await pg.wait_for_timeout(600)
      shot = f'{OUT}/prints_{w}_{p["id"]}.png'; await pg.locator('#sh-stage').scroll_into_view_if_needed(); await pg.wait_for_timeout(800); await pg.locator('#sh-stage').screenshot(path=shot)
      # ลายขึ้นจริงบน 3D: ฮาวาย = มีทั้งเขียวเข้มของพื้นลายและแดง/ชมพูของดอกชบา · ฮู้ดดี้ = กรมท่าเข้ม
      from PIL import Image
      im = Image.open(shot).convert('RGB'); im = im.crop((0, 0, im.width, int(im.height * 0.55))); px = list(im.resize((160, int(160 * im.height / im.width))).getdata())   # เฉพาะเวทีตัวละคร (ไม่รวมแผงปุ่มสีเขียวด้านล่าง)
      if p['id'] == 'top_print_hibiscus':
        teal = sum(1 for r, g, b2 in px if g > r + 15 and b2 > r and g < 140); red = sum(1 for r, g, b2 in px if r > 170 and g < 110 and b2 < 120)
        ok(teal > 120 and red > 25, f'{tag} ลายดอกชบาขึ้นบนโมเดล (เขียว {teal} · แดง {red})')
      else:
        navy = sum(1 for r, g, b2 in px if r < 50 and g < 55 and b2 > r + 15 and b2 < 110)
        ok(navy > 150, f'{tag} ลายพลุพื้นกรมท่าขึ้นบนโมเดล ({navy})')
      bal0 = int(sql(f"SELECT balance FROM coin_wallets WHERE user_id = {uid}"))
      await pg.locator(f'#sh-try [data-buy="{p["id"]}"]').click(); await pg.locator('.sh-confirm [data-confirm]').click()
      await pg.wait_for_selector('[data-equip-now]', timeout=10000)
      bal1 = int(sql(f"SELECT balance FROM coin_wallets WHERE user_id = {uid}"))
      ok(bal0 - bal1 == p['price'], f'{tag} หัก Coin {bal0}-{bal1} = ราคา {p["price"]}')
      await pg.locator('[data-equip-now]').click(); await pg.wait_for_timeout(1200)
      ok(sql(f"SELECT top_item_id FROM user_avatar WHERE user_id = {uid}") == p['id'], f'{tag} สวมแล้วบันทึกในฐานข้อมูล')
      await pg.evaluate("()=>EQApp.navigateTo('shop')"); await pg.wait_for_timeout(1200)
  ok(await pg.evaluate(no_overflow), f'{tag} ไม่ล้นแนวนอน')
  await pg.evaluate("()=>EQApp.navigateTo('profile')"); await pg.wait_for_timeout(9000)
  await pg.screenshot(path=f'{OUT}/prints_{w}_profile.png')
  ok(not errs, f'{tag} ไม่มี JS error {errs[:3]}')
  await ctx.close()

async def main():
  async with async_playwright() as p:
    b = await p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    for w, h in [tuple(map(int, x.split('x'))) for x in os.environ.get('PS_SIZES', '390x844,820x1180,1280x800,1920x1080').split(',')]:
      await run(b, w, h)
    await b.close()
  print(f'RESULT: {"ALL PASS" if not FAILS else str(len(FAILS)) + " FAIL"}')
  for f in FAILS: print('FAIL', f)

asyncio.run(main())
