"""
v1.33.0 Christmas Wonderland 2026 — ตรวจจริงบนเบราว์เซอร์ (390 / 820 / 1280 / 1920) บน eq_dev
  A แยกจากธีมมืดได้ชัด: สัดส่วนพิกเซลสีสน/แดง/ทอง (ภาพหน้าจอจริง) ทั้งเปิดและ "ปิดหิมะ+เอฟเฟกต์" เทียบกับธีมมืดในหน้าเดียวกัน
  B Design tokens แยก (ไม่ใช่ค่าของธีมมืด) · ไม่มีพื้นผิวเทา/ดำของธีมมืดหลงเหลือในส่วนประกอบหลัก
  C ฉากหลายชั้น 4 ชั้น + ภาพโหลดจริง (WebP/AVIF) · Parallax ขยับตามการเลื่อน · หน้าบทเรียน = ฉากสงบ
  D ระดับเอฟเฟกต์ ต่ำ/กลาง/สูง ทำงาน · ลดการเคลื่อนไหว = ภาพนิ่ง · ปิดเอฟเฟกต์ = ภาพนิ่ง
  E เปลี่ยนธีมโดยไม่รีเฟรช + ทรานซิชัน · เปลี่ยนกลับ = ฉากหาย · บันทึกธีมลงบัญชี (เปิดเครื่องใหม่ยังเป็นคริสต์มาส)
  F ความคมชัดตัวอักษร (คำนวณจากสีจริงของส่วนประกอบ) · ไม่ล้นจอ · ไม่มี JS error
"""
import asyncio, os, random, subprocess, sys, colorsys
from playwright.async_api import async_playwright
from PIL import Image
URL = os.environ.get('EQ_URL', 'http://localhost:3100')
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/xw'
os.makedirs(OUT, exist_ok=True)
REG = """async (n)=>{const r=await fetch('/api/auth/register',{credentials:'omit',method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:n,email:n+'@gmail.com',password:'password123'})});return r.json()}"""
CLEAN = "()=>document.querySelectorAll('.modal-overlay:not(.xmb-modal),.lvup-overlay').forEach(m=>m.remove())"
FAILS = []; PASSES = [0]
def ok(c, m):
  print(('PASS ' if c else 'FAIL ') + m, flush=True)
  if c: PASSES[0] += 1
  else: FAILS.append(m)

def festive_ratio(path):
  im = Image.open(path).convert('RGB').resize((240, 240)); raw = im.tobytes(); px = [tuple(raw[i:i + 3]) for i in range(0, len(raw), 3)]; n = 0
  for r, g, b in px:
    h, l, s = colorsys.rgb_to_hls(r / 255, g / 255, b / 255); h *= 360
    if s > 0.28 and 0.12 < l < 0.85 and ((95 <= h <= 175) or h >= 340 or h <= 12 or (36 <= h <= 52)): n += 1
  return n / len(px)

def lum(hexs):
  hexs = hexs.strip().lstrip('#'); r, g, b = [int(hexs[i:i + 2], 16) / 255 for i in (0, 2, 4)]
  f = lambda c: c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
def cr(a, b):
  la, lb = sorted([lum(a), lum(b)], reverse=True); return (la + 0.05) / (lb + 0.05)

async def mode(pg, m):
  if m == 'dark': await pg.evaluate("()=>{localStorage.setItem('eq_fest_theme','off');localStorage.setItem('eq_fest_season','christmas');localStorage.removeItem('eq_fest_fx');localStorage.removeItem('eq_snow')}")
  else: await pg.evaluate("()=>{localStorage.removeItem('eq_fest_theme')}")
  if m == 'xmas-off': await pg.evaluate("()=>{localStorage.setItem('eq_fest_fx','off');localStorage.setItem('eq_snow','off')}")
  if m == 'xmas': await pg.evaluate("()=>{localStorage.removeItem('eq_fest_fx');localStorage.removeItem('eq_snow')}")
  await pg.evaluate("t=>EQApp.applyTheme(t)", 'dark' if m == 'dark' else 'christmas-2026')
  await pg.evaluate("()=>{window.EQSnowFx&&EQSnowFx.refresh();window.EQWonderland&&EQWonderland.refresh()}")
  await pg.wait_for_timeout(500)

PAGES = [('lobby', 'home'), ('dashboard', 'dashboard'), ('lesson', 'path'), ('ranking', 'leaderboard'), ('profile', 'profile'), ('chat', 'chat'), ('shop', 'shop'), ('inventory', 'wardrobe'), ('event', 'christmas')]

async def run(b, w, h):
  ctx = await b.new_context(viewport={'width': w, 'height': h}, service_workers='block', is_mobile=w < 700, has_touch=w < 700)
  pg = await ctx.new_page(); errs = []; imgs = {}
  pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.on('response', lambda r: imgs.__setitem__(r.url.split('/')[-1].split('?')[0], r.status) if '/img/christmas/wonderland/' in r.url else None)
  await pg.goto(URL, timeout=90000)
  a = await pg.evaluate(REG, 'Xw%d' % random.randint(100000, 999999))
  await pg.evaluate("t=>{localStorage.setItem('wq_token',t);localStorage.setItem('eq_pwa',JSON.stringify({snoozeUntil:Date.now()+9e8}))}", a['token'])
  await pg.reload(); await pg.wait_for_timeout(4500); await pg.evaluate(CLEAN)
  pages = PAGES if w in (390, 1280) else PAGES[:1]
  for label, route in pages:
    ratios = {}
    for m in ('dark', 'xmas', 'xmas-off'):
      await mode(pg, m)
      await pg.evaluate("()=>{window.EQWorldChat&&EQWorldChat.close()}")
      if route == 'chat': await pg.evaluate("()=>EQApp.navigateTo('home')"); await pg.wait_for_timeout(700); await pg.evaluate("()=>EQWorldChat.open()")
      else: await pg.evaluate("r=>EQApp.navigateTo(r)", route)
      await pg.wait_for_timeout(2300); await pg.evaluate(CLEAN)
      p = f'{OUT}/{label}_{m}_{w}.png'; await pg.screenshot(path=p); ratios[m] = festive_ratio(p)
    await pg.evaluate("()=>{window.EQWorldChat&&EQWorldChat.close()}")
    # หน้ากิจกรรมคริสต์มาสใช้สีคริสต์มาสของกิจกรรมเองในทุกธีม (เนื้อหาเป็นของกิจกรรม) → ส่วนต่างมาจากกรอบ/ฉาก/เมนู จึงใช้เกณฑ์ต่ำกว่า
    need = (0.1, 0.08) if label == 'event' else (0.18, 0.15)
    ok(ratios['xmas'] > ratios['dark'] + need[0] and ratios['xmas-off'] > ratios['dark'] + need[1],
       f'{w} {label}: แยกจากธีมมืดชัด (สัดส่วนสีเทศกาล มืด {ratios["dark"]:.2f} · คริสต์มาส {ratios["xmas"]:.2f} · ปิดเอฟเฟกต์ {ratios["xmas-off"]:.2f})')
  await mode(pg, 'xmas'); await pg.evaluate("()=>EQApp.navigateTo('home')"); await pg.wait_for_timeout(1500); await pg.evaluate(CLEAN)
  # B tokens
  tk = await pg.evaluate("()=>{const cs=getComputedStyle(document.documentElement);return ['--color-surface','--color-bg','--color-primary','--color-text','--color-text-muted','--xw-red','--xw-gold'].map(k=>cs.getPropertyValue(k).trim())}")
  ok(tk[0].lower() == '#174b36' and tk[1].lower() not in ('#12141f', '#0b1830') and tk[5].lower() == '#b52b3c' and tk[6].lower() == '#ebc77d', f'{w}: Design tokens ของ Wonderland แยกจากธีมมืด {tk[:3]}')
  grey = await pg.evaluate("""()=>{let n=[];for(const el of document.querySelectorAll('.home-card,.hl-panel,.card,.hl-chip,#hud,#bottom-nav,.btn-secondary,.modal-card,.evc-slide')){const c=getComputedStyle(el).backgroundColor.match(/[\\d.]+/g);if(!c)continue;const [r,g,b,a]=c.map(Number);if(a!==undefined&&a<0.5)continue;const mx=Math.max(r,g,b),mn=Math.min(r,g,b);if(mx<80&&mx-mn<14)n.push(el.className||el.id)}return n}""")
  ok(not grey, f'{w}: ไม่มีพื้นผิวเทา/ดำแบบธีมมืดหลงเหลือ {grey[:3]}')
  # C scene
  sc = await pg.evaluate("()=>{const s=document.getElementById('xw-scene');if(!s)return null;return [...s.querySelectorAll('.xw-l')].map(e=>[e.className,getComputedStyle(e).backgroundImage.slice(0,60)])}")
  ok(bool(sc) and sum(1 for c, bg in sc if 'url(' in bg) >= 4, f'{w}: ฉากหลายชั้น (ท้องฟ้า/หมู่บ้าน/ต้นไม้/ชั้นหน้า) มีภาพครบ')
  loaded = [k for k, v in imgs.items() if v == 200]
  ok(any(k.endswith('.avif') or k.endswith('.webp') for k in loaded) and not [k for k, v in imgs.items() if v >= 400], f'{w}: ภาพฉากโหลดได้ (WebP/AVIF) {sorted(loaded)[:4]}')
  await pg.evaluate("()=>window.scrollTo(0, 600)"); await pg.wait_for_timeout(400)
  tr = await pg.evaluate("()=>[getComputedStyle(document.querySelector('#xw-scene .xw-front')).transform, getComputedStyle(document.querySelector('#xw-scene .xw-sky')).transform]")
  ok(tr[0] != 'none' and tr[0] != tr[1], f'{w}: Parallax — ชั้นหน้าขยับมากกว่าท้องฟ้าเมื่อเลื่อนหน้า')
  await pg.evaluate("()=>window.scrollTo(0, 0)")
  await pg.evaluate("()=>EQApp.navigateTo('path')"); await pg.wait_for_timeout(1500)
  q = await pg.evaluate("()=>[document.documentElement.dataset.xwScene, getComputedStyle(document.querySelector('#xw-scene .xw-tree')).display]")
  ok(q == ['quiet', 'none'], f'{w}: หน้าเรียน = ฉากสงบ (ไม่รบกวนการอ่าน) {q}')
  await pg.evaluate("()=>EQApp.navigateTo('home')"); await pg.wait_for_timeout(1200)
  ok(not await pg.evaluate("()=>document.documentElement.scrollWidth>innerWidth+1"), f'{w}: ไม่ล้นจอแนวนอน')
  # F contrast (สีจริงของส่วนประกอบ)
  if w == 1280:
    c1 = cr(tk[3], tk[0]); c2 = cr(tk[4], tk[0]); c3 = cr(tk[2], tk[0]); c4 = cr('#FFF8EC', '#B52B3C'); c5 = cr('#3A2406', '#EBC77D')
    ok(c1 >= 7 and c2 >= 4.5 and c3 >= 4.5 and c4 >= 4.5 and c5 >= 4.5, f'ความคมชัด: ข้อความ {c1:.1f} · ตัวรอง {c2:.1f} · ทอง {c3:.1f} · ปุ่มแดง {c4:.1f} · ปุ่มทอง {c5:.1f} (≥4.5)')
    btn = await pg.evaluate("()=>{const b=[...document.querySelectorAll('.btn-primary, .hl-act:not(.hl-act-ghost)')].find(x=>x.offsetParent&&!x.disabled);if(!b)return null;const cs=getComputedStyle(b);return [cs.color, cs.borderTopColor, cs.backgroundImage.slice(0,40)]}")
    ok(bool(btn) and 'gradient' in btn[2] and btn[1].replace(' ', '') in ('rgb(235,199,125)',), f'ปุ่มหลัก: แดง + ขอบทอง {btn}')
  # D levels
  if w == 1280:
    await pg.evaluate("()=>{location.hash='#/profile/settings'}"); await pg.wait_for_timeout(1800)
    vis = await pg.evaluate("()=>{const b=document.getElementById('xw-level');return b&&!b.hidden}")
    ok(vis, 'ตั้งค่า: มีตัวเลือกระดับเอฟเฟกต์คริสต์มาส')
    await pg.evaluate("()=>document.querySelector('[data-xw-level=low]').click()"); await pg.wait_for_timeout(300)
    await pg.evaluate("()=>EQApp.navigateTo('home')"); await pg.wait_for_timeout(800)
    await pg.evaluate("()=>window.scrollTo(0, 500)"); await pg.wait_for_timeout(300)
    lo = await pg.evaluate("()=>[document.documentElement.dataset.xwlvl, getComputedStyle(document.querySelector('#xw-scene .xw-front')).transform, getComputedStyle(document.querySelector('.xw-bauble')).animationName]")
    ok(lo[0] == 'low' and lo[1] in ('none', 'matrix(1, 0, 0, 1, 0, 0)') and lo[2] == 'none', f'ระดับต่ำ: ฉากไม่ขยับ ไฟ/ลูกบอลนิ่ง {lo}')
    await pg.evaluate("()=>{window.scrollTo(0,0);document.querySelector('[data-xw-level=high]').click()}"); await pg.wait_for_timeout(200)
    await pg.mouse.move(100, 100); await pg.mouse.move(1100, 700, steps=6); await pg.wait_for_timeout(300)
    hi = await pg.evaluate("()=>[document.documentElement.dataset.xwlvl, getComputedStyle(document.querySelector('#xw-scene .xw-front')).transform, getComputedStyle(document.querySelector('.xw-bauble')).animationName]")
    ok(hi[0] == 'high' and hi[1] not in ('none', 'matrix(1, 0, 0, 1, 0, 0)') and hi[2] == 'xw-swing', f'ระดับสูง: ฉากขยับตามเมาส์ + ลูกบอลแกว่ง {hi[:1]}')
    await pg.evaluate("()=>document.querySelector('[data-xw-level=medium]').click()"); await pg.wait_for_timeout(200)
    # sleigh
    await pg.evaluate("()=>document.querySelector('.hl-center').scrollIntoView({block:'start'})"); await pg.wait_for_timeout(500)
    await pg.evaluate("()=>EQWonderland.flySleigh()"); await pg.wait_for_timeout(1500)
    sl = await pg.evaluate("()=>{const s=document.querySelector('.xw-sleigh');return s&&[s.classList.contains('is-flying'),+getComputedStyle(s).opacity]}")
    ok(bool(sl) and sl[0] and sl[1] > 0.5, 'ซานตาคลอส+รถเลื่อนเคลื่อนผ่านท้องฟ้าในล็อบบี้')
    await pg.screenshot(path=f'{OUT}/lobby_sleigh_{w}.png')
    # E switch without reload
    await pg.evaluate("()=>window.scrollTo(0,0)")
    await mode(pg, 'dark')
    ok(not await pg.evaluate("()=>!!document.getElementById('xw-scene')"), 'เปลี่ยนเป็นธีมมืด → ฉากคริสต์มาสถูกถอดออก (ธีมอื่นไม่เสีย)')
    nav0 = await pg.evaluate("()=>performance.getEntriesByType('navigation').length+':'+performance.timeOrigin")
    await pg.evaluate("()=>EQApp.applyTheme('christmas-2026',{celebrate:true})"); await pg.wait_for_timeout(250)
    sw = await pg.evaluate("()=>[!!document.querySelector('.xw-switch'), !!document.getElementById('xw-scene'), document.documentElement.dataset.skin, performance.getEntriesByType('navigation').length+':'+performance.timeOrigin]")
    ok(sw[0] and sw[1] and sw[2] == 'christmas' and sw[3] == nav0, f'เปลี่ยนเป็นคริสต์มาส: ทรานซิชันเกล็ดหิมะ/แสงทอง + ทุกส่วนเปลี่ยนโดยไม่รีเฟรช {sw[:3]}')
    await pg.wait_for_timeout(300); await pg.screenshot(path=f'{OUT}/switch_transition_{w}.png')
  ok(not errs, f'{w}: ไม่มี JS error {errs[:2]}')
  await ctx.close()

async def persistence(b):
  """ธีมถาวร christmas-2026 (ได้จาก Magic Words) บันทึกลงบัญชี → เครื่องใหม่ (ปิดธีมเทศกาล) ยังเป็นคริสต์มาส"""
  ctx = await b.new_context(viewport={'width': 1280, 'height': 800}, service_workers='block'); pg = await ctx.new_page()
  await pg.goto(URL); a = await pg.evaluate(REG, 'Xp%d' % random.randint(100000, 999999)); tok = a['token']
  await pg.evaluate("t=>{localStorage.setItem('wq_token',t);localStorage.setItem('eq_pwa',JSON.stringify({snoozeUntil:Date.now()+9e8}));localStorage.setItem('eq_fest_theme','off');localStorage.setItem('eq_fest_season','christmas')}", tok)
  await pg.reload(); await pg.wait_for_timeout(4000)
  r = await pg.evaluate("async t=>{const x=await fetch('/api/world-chat',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+t},body:JSON.stringify({body:'Merry Christmas from the wonderland test!'})});return x.json()}", tok)
  ok(bool(r.get('magic', {}).get('granted')), 'ได้ธีมถาวรจาก Magic Words (เงื่อนไขเดิมยังทำงาน)')
  await pg.evaluate("async()=>{await EQApp.syncThemes(); EQApp.applyTheme('christmas-2026',{save:true})}"); await pg.wait_for_timeout(1200)
  await ctx.close()
  ctx = await b.new_context(viewport={'width': 1280, 'height': 800}, service_workers='block'); pg = await ctx.new_page()
  await pg.goto(URL)
  await pg.evaluate("t=>{localStorage.setItem('wq_token',t);localStorage.setItem('eq_pwa',JSON.stringify({snoozeUntil:Date.now()+9e8}));localStorage.setItem('eq_fest_theme','off');localStorage.setItem('eq_fest_season','christmas')}", tok)
  await pg.reload(); await pg.wait_for_timeout(5000)
  st = await pg.evaluate("()=>[document.documentElement.dataset.skin, localStorage.getItem('eq_theme'), !!document.getElementById('xw-scene')]")
  ok(st[0] == 'christmas' and st[1] == 'christmas-2026' and st[2], f'บันทึกธีมลงบัญชี: เครื่องใหม่ (ปิดธีมเทศกาล) ยังเป็น Christmas Wonderland {st}')
  await ctx.close()

async def reduced(b):
  ctx = await b.new_context(viewport={'width': 1280, 'height': 800}, service_workers='block', reduced_motion='reduce'); pg = await ctx.new_page()
  await pg.goto(URL); a = await pg.evaluate(REG, 'Xr%d' % random.randint(100000, 999999))
  await pg.evaluate("t=>{localStorage.setItem('wq_token',t);localStorage.setItem('eq_pwa',JSON.stringify({snoozeUntil:Date.now()+9e8}))}", a['token'])
  await pg.reload(); await pg.wait_for_timeout(4500)
  await pg.evaluate("()=>window.scrollTo(0,500)"); await pg.wait_for_timeout(300)
  r = await pg.evaluate("()=>[document.documentElement.dataset.xwStill, getComputedStyle(document.querySelector('.xw-bauble')).animationName, getComputedStyle(document.querySelector('#xw-scene .xw-front')).transform, getComputedStyle(document.getElementById('hud'),'::before').animationName]")
  ok(r[0] == '1' and r[1] == 'none' and r[2] in ('none', 'matrix(1, 0, 0, 1, 0, 0)') and r[3] == 'none', f'ลดการเคลื่อนไหว: ทุกอย่างนิ่ง {r}')
  await pg.evaluate("()=>EQApp.applyTheme('christmas-2026',{celebrate:true})"); await pg.wait_for_timeout(200)
  ok(not await pg.evaluate("()=>!!document.querySelector('.xw-switch')"), 'ลดการเคลื่อนไหว: ไม่มีทรานซิชัน')
  await ctx.close()

async def fps(b):
  ctx = await b.new_context(viewport={'width': 1280, 'height': 800}, service_workers='block'); pg = await ctx.new_page()
  await pg.goto(URL); a = await pg.evaluate(REG, 'Xf%d' % random.randint(100000, 999999))
  await pg.evaluate("t=>{localStorage.setItem('wq_token',t);localStorage.setItem('eq_pwa',JSON.stringify({snoozeUntil:Date.now()+9e8}))}", a['token'])
  await pg.reload(); await pg.wait_for_timeout(5000); await pg.evaluate(CLEAN)
  F = "()=>new Promise(r=>{let n=0,t0=performance.now();const f=t=>{n++;if(t-t0<2500)requestAnimationFrame(f);else r(Math.round(n*1000/(t-t0)))};requestAnimationFrame(f)})"
  res = {}
  for m in ('dark', 'xmas'):
    await mode(pg, m); await pg.evaluate("()=>window.scrollTo(0,0)"); await pg.wait_for_timeout(800)
    res[m] = [await pg.evaluate(F) for _ in range(2)]
  print(f'   fps (headless ไม่มี GPU · ใช้เทียบเท่านั้น) หน้าแรก 1280: ธีมมืด {res["dark"]} · คริสต์มาส {res["xmas"]}')
  await ctx.close()

async def main():
  async with async_playwright() as p:
    b = await p.chromium.launch()
    for w, h in [(390, 844), (820, 1180), (1280, 800), (1920, 1080)]: await run(b, w, h)
    await persistence(b); await reduced(b); await fps(b)
    await b.close()
  print(f'\n{PASSES[0]} PASS, {len(FAILS)} FAIL'); [print('  -', f) for f in FAILS]
  sys.exit(1 if FAILS else 0)
asyncio.run(main())
