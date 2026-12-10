"""
v1.33.0 กรอบรูป · ผู้เข้าชมโปรไฟล์ · หัวโปรไฟล์แบบแบนเนอร์ — หน้าเว็บจริง 2 บัญชี (390 / 820 / 1280 / 1920) บน eq_dev
  1 A ใส่กรอบผ่านหน้าร้าน → กรอบขึ้นหน้าโปรไฟล์ (หัวโปรไฟล์) · HUD · อันดับ · รายชื่อเพื่อน · แชทโลก
  2 ไม่มีช่องอัปโหลดภาพ · ซื้อ+ใช้พื้นหลังจากร้าน
  3 B เปิดโปรไฟล์ A เห็นพื้นหลัง + กรอบ
  4–7 A เห็น B ในผู้เข้าชม · เข้าซ้ำไม่ซ้ำ · ล่าสุด 3 คนถูกลำดับ · ดูทั้งหมดโหลดหน้า 2 ได้
  8 B ดูประวัติผู้เข้าชมของ A ไม่ได้ · 9 ล็อกอินอุปกรณ์อื่นข้อมูลยังอยู่ · 12 คืนค่าพื้นหลังเริ่มต้นได้
  (10 รีสตาร์ตเซิร์ฟเวอร์แล้วข้อมูลยังอยู่: รันด้วย --restart-check <id> หลังรอบหลัก)
"""
import asyncio, json, os, random, subprocess, sys, time, urllib.request
from playwright.async_api import async_playwright
URL = os.environ.get('EQ_URL', 'http://localhost:3100'); DB = os.environ.get('EQ_DB', 'postgresql://postgres:postgres@localhost:5432/eq_dev')
OUT = sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith('--') else '/tmp'
sql = lambda q: subprocess.run(['psql', DB, '-tAc', q], capture_output=True, text=True).stdout.strip()
REG = """async (n)=>{const r=await fetch('/api/auth/register',{credentials:'omit',method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:n,email:n+'@gmail.com',password:'password123'})});return r.json()}"""
LOGIN = """async (e)=>{const r=await fetch('/api/auth/login',{credentials:'omit',method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({identifier:e,password:'password123'})});return r.json()}"""
CLEAN = "()=>document.querySelectorAll('.modal-overlay:not(.vis-overlay):not(:has(.pbg-dialog))').forEach(m=>m.remove())"
NOANIM = '*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}'
FAILS = []; PASSES = [0]
def ok(c, m):
  print(('PASS ' if c else 'FAIL ') + m, flush=True)
  if c: PASSES[0] += 1
  else: FAILS.append(m)

async def ctx_for(b, w, h, token):
  ctx = await b.new_context(viewport={'width': w, 'height': h}, service_workers='block', bypass_csp=True, is_mobile=w < 900, has_touch=w < 900)
  pg = await ctx.new_page(); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e)))
  await pg.goto(URL, timeout=90000)
  await pg.evaluate("t=>{localStorage.setItem('wq_token',t);localStorage.setItem('eq_pwa',JSON.stringify({snoozeUntil:Date.now()+9e8}))}", token)
  await pg.reload(); await pg.add_style_tag(content=NOANIM); await pg.wait_for_timeout(2500); await pg.evaluate(CLEAN)
  return ctx, pg, errs
async def click(pg, sel):
  for _ in range(4):
    await pg.evaluate(CLEAN)
    try: await pg.locator(sel).first.click(timeout=2500); return
    except Exception: await pg.wait_for_timeout(400)
  await pg.locator(sel).first.click(timeout=5000)
async def nav(pg, route):
  await pg.evaluate(f"()=>EQApp.navigateTo('{route}')"); await pg.wait_for_timeout(1800); await pg.evaluate(CLEAN)
async def frame_of(pg, sel):
  return await pg.evaluate(f"""()=>{{const els=[...document.querySelectorAll('{sel}')].filter(e=>e.getBoundingClientRect().width>0);
    return els.map(e=>{{const o=e.querySelector(':scope > .pf-ov');return o?o.firstChild.getAttribute('href'):null}})}}""")
async def overflow(pg): return await pg.evaluate("()=>document.documentElement.scrollWidth-window.innerWidth")

async def run(b, w, h):
  tag = f'[{w}]'
  c0 = await b.new_context(service_workers='block', bypass_csp=True); p0 = await c0.new_page(); await p0.goto(URL, timeout=90000)
  A = await p0.evaluate(REG, 'ma%d' % random.randint(100000, 999999)); B = await p0.evaluate(REG, 'mb%d' % random.randint(100000, 999999)); await c0.close()
  ia, ib = A['user']['id'], B['user']['id']
  ctx, pg, errs = await ctx_for(b, w, h, A['token'])
  sql(f"INSERT INTO coin_wallets (user_id, balance) VALUES ({ia}, 2000) ON CONFLICT (user_id) DO UPDATE SET balance = 2000")
  await pg.evaluate("async()=>EQApp.api('/privacy',{method:'PUT',body:{profile:'public',level:'public',rank:'public'}})")
  # ---- 1 กรอบรูป: ซื้อ+ใส่ผ่านหน้าร้านจริง ----
  await nav(pg, 'frames'); await pg.wait_for_selector('[data-cos-pick]', timeout=10000)
  fid = await pg.evaluate("()=>{const b=[...document.querySelectorAll('[data-cos-pick]')].find(x=>/^pf_cute_cat$/.test(x.dataset.cosPick));return b?b.dataset.cosPick:null}")
  ok(fid == 'pf_cute_cat', f'{tag} 1 ร้านกรอบแสดงกรอบ')
  await click(pg, '[data-cos-pick="pf_cute_cat"]'); await click(pg, '[data-cos-buy="pf_cute_cat"]'); await pg.wait_for_timeout(1500)
  await pg.evaluate(CLEAN)
  ok(sql(f'SELECT profile_frame FROM users WHERE id={ia}') == 'pf_cute_cat', f'{tag} 1 ซื้อแล้วใส่กรอบ (บันทึก Equipped Frame)')
  await nav(pg, 'profile'); await pg.wait_for_selector('#profile-avatar-lg', timeout=8000); await pg.wait_for_timeout(800)
  hero = await frame_of(pg, '#profile-avatar-lg'); hud = await frame_of(pg, '#hud-avatar, .hud-avatar')
  ok(hero == ['#pf_cute_cat'], f'{tag} 1 กรอบขึ้นที่หัวโปรไฟล์ (บั๊กเดิม) {hero}')
  ok('#pf_cute_cat' in hud, f'{tag} 1 กรอบที่ HUD {hud}')
  vis = await pg.evaluate("""()=>{const o=document.querySelector('#profile-avatar-lg > .pf-ov');const r=o.getBoundingClientRect();const h=document.querySelector('#screen-profile .pf-hero').getBoundingClientRect();
     const el=document.elementFromPoint(r.left+r.width/2, r.top+4);return {w:r.width, inside:r.top>=h.top-1&&r.left>=h.left-1, z:getComputedStyle(o).zIndex}}""")
  ok(vis['w'] > 80 and vis['inside'], f'{tag} 1 กรอบไม่ถูกตัด/อยู่ในแบนเนอร์ ({vis})')
  await pg.screenshot(path=f'{OUT}/pm_frame_{w}.png')
  # อันดับ + เพื่อน + แชทโลก
  await nav(pg, 'leaderboard'); await pg.wait_for_timeout(1500)
  await pg.evaluate("()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='ตลอดกาล'); if(b) b.click()}"); await pg.wait_for_timeout(1500)
  lb = await frame_of(pg, '#screen-leaderboard .leaderboard-avatar, #screen-leaderboard .lbp-photo, #screen-leaderboard .lb-me-av')
  ok('#pf_cute_cat' in lb, f'{tag} 1 กรอบในอันดับผู้เล่น ({len(lb)} รูป)')
  fr = await pg.evaluate(f"async()=>EQApp.api('/friends/request',{{method:'POST',body:{{userId:{ib}}}}}).catch(e=>e.message)")
  fid2 = sql(f"SELECT id FROM friendships WHERE requester_id={ia} AND addressee_id={ib}")
  # ---- B ----
  ctxb, pb, errsb = await ctx_for(b, w, h, B['token'])
  if fid2: await pb.evaluate(f"async()=>EQApp.api('/friends/{fid2}/accept',{{method:'POST',body:{{}}}})")
  sql(f"INSERT INTO user_cosmetics (user_id, item_id, via) VALUES ({ib}, 'pf_cute_bunny', 'purchase') ON CONFLICT DO NOTHING")
  await pb.evaluate("async()=>EQApp.api('/cosmetics/equip',{method:'POST',body:{kind:'pframe',itemId:'pf_cute_bunny'}})")
  await nav(pb, 'friends'); await pb.wait_for_timeout(1500)
  ok('#pf_cute_cat' in await frame_of(pb, '.friend-avatar'), f'{tag} 1 กรอบของ A ในรายชื่อเพื่อนของ B')
  await pg.evaluate("async()=>EQApp.api('/world-chat',{method:'POST',body:{body:'hello from A'}}).catch(()=>null)")
  await pb.evaluate("()=>{const b=document.querySelector('[data-gc-open]'); if(b) b.click()}"); await pb.wait_for_timeout(2500)
  gc = await frame_of(pb, '.gc-av')
  ok('#pf_cute_cat' in gc, f'{tag} 1 กรอบของ A ในแชทโลก ({len(gc)} รูป)')
  await pb.evaluate("()=>{location.hash='#/home'}"); await pb.keyboard.press('Escape'); await pb.wait_for_timeout(500)
  # ---- 2 พื้นหลังจากร้าน (ไม่มีอัปโหลดภาพเอง) ----
  await nav(pg, 'profile'); await pg.wait_for_selector('[data-pbg-open]', timeout=8000); await pg.wait_for_timeout(600)
  await click(pg, '[data-pbg-open]'); await pg.wait_for_selector('[data-pbg-pick="pb_night_library"]', timeout=5000)
  ok(await pg.locator('[data-pbg-file], .pbg-upload').count() == 0, f'{tag} 2 ไม่มีช่องอัปโหลดภาพเอง')
  await click(pg, '[data-pbg-pick="pb_night_library"]'); await click(pg, '[data-pbg-buy]'); await pg.wait_for_selector('[data-pbgd-buy]', timeout=5000)
  await pg.locator('[data-pbgd-buy]').click(); await pg.wait_for_selector('[data-pbgd-use]', timeout=6000); await pg.locator('[data-pbgd-use]').click(); await pg.wait_for_timeout(1000)
  ok(sql(f'SELECT profile_bg FROM users WHERE id={ia}') == 'pb_night_library', f'{tag} 2 ซื้อ+ใช้พื้นหลังจากร้าน')
  await click(pg, '[data-pbg-close]'); await pg.wait_for_timeout(300)
  await pg.evaluate(CLEAN)
  if w in (390, 820, 1280, 1920): await pg.screenshot(path=f'{OUT}/pv_hero_{w}.png')
  # ---- 3 B เปิดโปรไฟล์ A ----
  await pb.evaluate(f"()=>{{location.hash='#/user/{ia}'}}"); await pb.wait_for_selector('.up-banner', timeout=10000); await pb.wait_for_timeout(1500); await pb.evaluate(CLEAN)
  ub = await pb.evaluate("()=>{const h=document.querySelector('.up-banner');return [h.getAttribute('data-pbg')==='pb_night_library' && getComputedStyle(h).backgroundImage.includes('pb_night_library'), !!h.querySelector('.up-pic > .pf-ov use[href=\"#pf_cute_cat\"]'), !!document.querySelector('.up-visit-note')]}")
  ok(ub == [True, True, True], f'{tag} 3 B เห็นพื้นหลังจากร้าน + กรอบของ A + แจ้งว่าอาจถูกบันทึก {ub}')
  if w in (390, 1280): await pb.screenshot(path=f'{OUT}/pm_b_sees_a_{w}.png')
  ok(await overflow(pb) <= 1, f'{tag} 3 หน้าโปรไฟล์ผู้เล่นไม่ล้นจอ')
  # ---- 5 เข้าซ้ำ ----
  await pb.reload(); await pb.wait_for_timeout(2500)
  await pb.evaluate(f"()=>{{location.hash='#/home'}}"); await pb.wait_for_timeout(500); await pb.evaluate(f"()=>{{location.hash='#/user/{ia}'}}"); await pb.wait_for_timeout(1500)
  ok(sql(f'SELECT COUNT(*)||\'/\'||MAX(visit_count) FROM profile_visits WHERE owner_id={ia} AND visitor_id={ib}') == '1/1', f'{tag} 5 เข้าซ้ำไม่เพิ่มแถว/ไม่ปั๊มจำนวน')
  # ---- 8 B ดูของ A ไม่ได้ ----
  leak = await pb.evaluate(f"async()=>{{const r=await EQApp.api('/profile/visitors?owner={ia}');return r.visitors.map(v=>v.id)}}")
  ok(ib not in leak and ia not in leak, f'{tag} 8 B เรียกประวัติผู้เข้าชมของ A ไม่ได้ (ได้ของตัวเอง {leak})')
  # ---- 6/7 ผู้เข้าชมคนอื่น ๆ (บัญชีจริงในฐานข้อมูล) ----
  others = [int(x) for x in sql(f"SELECT id FROM users WHERE id NOT IN ({ia},{ib}) ORDER BY id DESC LIMIT 24").split()]
  for k, uid in enumerate(others):
    sql(f"INSERT INTO profile_visits (owner_id, visitor_id, first_at, last_at) VALUES ({ia},{uid}, NOW()-INTERVAL '{k+10} hours', NOW()-INTERVAL '{k+2} hours') ON CONFLICT DO NOTHING")
  await pg.reload(); await pg.add_style_tag(content=NOANIM); await pg.wait_for_timeout(2000); await pg.evaluate(CLEAN)
  await nav(pg, 'profile'); await pg.wait_for_selector('#vis-card [data-vis-all]', timeout=10000); await pg.wait_for_timeout(1200)
  stack = await pg.evaluate("()=>[...document.querySelectorAll('#vis-card .vis-stack .eqav')].map(e=>Number(e.dataset.eqav))")
  ok(stack == [ib, others[0], others[1]], f'{tag} 4/6 ล่าสุด 3 คน (B ก่อน) {stack}')
  sf = await frame_of(pg, '#vis-card .vis-stack .vis-av')
  ok(sf[:1] == ['#pf_cute_bunny'], f'{tag} 6 รูปผู้เข้าชมแสดงกรอบที่ B สวม {sf[:1]}')
  newc = await pg.locator('#vis-card .vis-new').inner_text()
  ok('ใหม่' in newc, f'{tag} 4 จุดแจ้งผู้เข้าชมใหม่ ({newc})')
  if w in (390, 1280): await pg.screenshot(path=f'{OUT}/pm_visitors_{w}.png')
  await click(pg, '[data-vis-all]'); await pg.wait_for_selector('.vis-item .vis-item-name', timeout=8000); await pg.wait_for_timeout(600)
  n1 = await pg.locator('.vis-item:not(.vis-skel-item)').count()
  first = await pg.locator('.vis-item .vis-item-name').first.inner_text()
  ok(n1 == 20 and first == B['user']['username'], f'{tag} 7 ดูทั้งหมด: หน้าแรก 20 คน เริ่มจาก B ({n1})')
  sheet_box = await pg.evaluate("()=>{const r=document.querySelector('.vis-sheet').getBoundingClientRect();return [Math.round(r.bottom), Math.round(r.width)]}")
  ok((sheet_box[0] >= h - 2) if w < 700 else (sheet_box[1] <= 560), f'{tag} 7 {"Bottom Sheet" if w < 700 else "Modal"} ตามขนาดจอ {sheet_box}')
  await pg.evaluate("()=>{const s=document.querySelector('.vis-sheet');s.scrollTop=s.scrollHeight}"); await pg.wait_for_timeout(1500)
  if await pg.locator('.vis-item:not(.vis-skel-item)').count() == 20 and await pg.locator('[data-vis-more]').count(): await click(pg, '[data-vis-more]'); await pg.wait_for_timeout(1200)
  n2 = await pg.locator('.vis-item:not(.vis-skel-item)').count()
  ok(n2 == 25, f'{tag} 7 โหลดเพิ่ม (Infinite Scroll/ปุ่ม) ครบ 25 คน ({n2})')
  if w in (390, 1280): await pg.screenshot(path=f'{OUT}/pm_sheet_{w}.png')
  ok(sql(f'SELECT visitors_seen_at IS NOT NULL FROM users WHERE id={ia}') == 't', f'{tag} 4 เปิดดูแล้วบันทึกว่ารับทราบ')
  await click(pg, '[data-vis-go]'); await pg.wait_for_timeout(1500)
  ok('#/user/' in pg.url and await pg.locator('.vis-overlay').count() == 0, f'{tag} 5 ปุ่มดูโปรไฟล์ผู้เข้าชมทำงาน')
  # ---- 9 รีเฟรช/ล็อกอินใหม่ ----
  tok2 = (await pg.evaluate(LOGIN, A['user']['username'] + '@gmail.com')).get('token')
  ctx3, p3, errs3 = await ctx_for(b, 390 if w > 390 else 1280, 844 if w > 390 else 800, tok2)
  await nav(p3, 'profile'); await p3.wait_for_timeout(2000)
  bg3 = await p3.evaluate("()=>document.querySelector('#screen-profile .pf-hero').getAttribute('data-pbg')==='pb_night_library'")
  ok(bg3 and await frame_of(p3, '#profile-avatar-lg') == ['#pf_cute_cat'] and await p3.locator('#vis-card .vis-stack .vis-av').count() == 3, f'{tag} 9 ล็อกอินอุปกรณ์อื่น: พื้นหลัง+กรอบ+ผู้เข้าชมยังอยู่')
  await ctx3.close()
  # ---- 12 ระบบเดิม: คืนค่าพื้นหลังเริ่มต้น ----
  await nav(pg, 'profile'); await pg.wait_for_selector('[data-pbg-open]'); await pg.wait_for_timeout(500)
  await click(pg, '[data-pbg-open]'); await pg.wait_for_selector('[data-pbg-reset]', timeout=5000)
  await click(pg, '[data-pbg-reset]'); await pg.wait_for_timeout(800)
  ok(sql(f"SELECT COALESCE(profile_bg,'-') FROM users WHERE id={ia}") == '-' and sql(f"SELECT COUNT(*) FROM user_cosmetics WHERE user_id={ia} AND item_id='pb_night_library'") == '1', f'{tag} 12 คืนค่าเริ่มต้นได้ ของยังอยู่ในคลัง')
  ok(not errs and not errsb, f'{tag} ไม่มี JS error {(errs + errsb)[:2]}')
  await ctxb.close(); await ctx.close()
  return ia

async def main():
  if '--restart-check' in sys.argv:
    ia = int(sys.argv[-1])
    ok(int(sql(f'SELECT COUNT(*) FROM profile_visits WHERE owner_id={ia}') or 0) >= 25 and sql(f'SELECT profile_frame FROM users WHERE id={ia}') == 'pf_cute_cat', f'10 หลังรีสตาร์ตเซิร์ฟเวอร์ ประวัติผู้เข้าชม/กรอบยังอยู่')
    print('FAILS', len(FAILS)); return
  async with async_playwright() as p:
    b = await p.chromium.launch()
    last = None
    sizes = [(390, 844), (820, 1180), (1280, 800), (1920, 1080)]
    only = os.environ.get('EQ_WIDTHS')
    if only: sizes = [x for x in sizes if str(x[0]) in only.split(',')]
    for w, h in sizes: last = await run(b, w, h)
    await b.close()
  print('LAST_A', last)
  print('PASSES', PASSES[0], 'FAILS', len(FAILS)); [print(' -', f) for f in FAILS]
asyncio.run(main())
