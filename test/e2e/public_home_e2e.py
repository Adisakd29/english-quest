"""
v1.40.0 หน้าแรกสาธารณะ + บทเรียนแกรมม่า — หน้าเว็บจริง (390 / 820 / 1280 / 1920) · เซิร์ฟเวอร์ dev :3100
  ผู้ยังไม่ล็อกอิน: หน้าแรกเห็นฟอร์มเข้าสู่ระบบ + เนื้อหาสาธารณะ (คำอธิบาย ตัวอย่างบทเรียน ลิงก์บทเรียน) · กดลิงก์ไปหน้าบทเรียนได้
  หน้าบทเรียน: ไม่ล้นแนวนอน · ตารางเห็นครบทุกคอลัมน์ (จอแคบเป็นการ์ด) · ปุ่ม "ดูเฉลย" เปิดได้
  ผู้ที่ล็อกอินแล้ว: ไม่เห็นเนื้อหาสาธารณะ (อยู่ในหน้าเข้าสู่ระบบที่ซ่อนแล้ว)
  ไม่มี JS error · ภาพหน้าจอ OUT/home_<w>.png, OUT/topic_<w>.png
"""
import asyncio, random, sys
from playwright.async_api import async_playwright
URL = 'http://localhost:3100'
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
REG = """async (n)=>{const r=await fetch('/api/auth/register',{credentials:'omit',method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:n,email:n+'@gmail.com',password:'password123'})});return r.json()}"""
FAILS = []; PASSN = [0]
def ok(c, m):
  print(('PASS ' if c else 'FAIL ') + m, flush=True)
  if c: PASSN[0] += 1
  else: FAILS.append(m)
noflow = "()=>document.documentElement.scrollWidth<=innerWidth+1"

async def run(b, w, h):
  tag = f'[{w}]'; mob = w < 900
  ctx = await b.new_context(viewport={'width': w, 'height': h}, service_workers='block', is_mobile=mob, has_touch=mob)
  pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
  await pg.goto(URL); await pg.wait_for_load_state('networkidle'); await pg.wait_for_timeout(800)
  vis = await pg.evaluate("()=>{const a=document.querySelector('#screen-auth .auth-card');const p=document.getElementById('public-home');return [!!a&&a.offsetParent!==null,!!p&&p.offsetParent!==null]}")
  ok(vis[0] and vis[1], f'{tag} หน้าแรก: ฟอร์มเข้าสู่ระบบ + เนื้อหาสาธารณะแสดงทั้งคู่ {vis}')
  n = await pg.evaluate("()=>document.querySelectorAll('#public-home a[href^=\"/learn/grammar/\"]').length")
  ok(n >= 74, f'{tag} ลิงก์บทเรียนแกรมม่าบนหน้าแรก {n} ลิงก์ (ครบ 74 หัวข้อ + ลิงก์ตัวอย่าง)')
  ok(await pg.evaluate(noflow), f'{tag} หน้าแรกไม่ล้นแนวนอน')
  top = await pg.evaluate("()=>{const f=document.querySelector('#screen-auth .auth-card').getBoundingClientRect();const p=document.getElementById('public-home').getBoundingClientRect();return [Math.round(f.top),Math.round(p.top)]}")
  ok(top[1] > top[0], f'{tag} เนื้อหาสาธารณะอยู่ใต้ฟอร์ม (ฟอร์มยังอยู่ด้านบน {top})')
  await pg.screenshot(path=f'{OUT}/home_{w}.png')
  await pg.click('#public-home .ph-sample a[href^="/learn/grammar/"]'); await pg.wait_for_load_state('networkidle')
  ok(pg.url.endswith('/learn/grammar/a1-present-simple'), f'{tag} กดลิงก์ตัวอย่างบทเรียน → {pg.url[len(URL):]}')
  await pg.goto(URL + '/learn/grammar/a2-going-to'); await pg.wait_for_load_state('networkidle')
  ok(await pg.evaluate(noflow), f'{tag} หน้าบทเรียนไม่ล้นแนวนอน')
  cells = await pg.evaluate("""()=>[...document.querySelectorAll('.pp-table td')].map(td=>{const r=td.getBoundingClientRect();return r.width>40&&r.left>=0&&r.right<=innerWidth+1}).every(Boolean)""")
  ok(cells, f'{tag} ตารางเห็นครบทุกช่อง (ไม่ถูกตัดขอบ)')
  await pg.click('.pp-quiz details summary'); await pg.wait_for_timeout(200)
  ok(await pg.evaluate("()=>document.querySelector('.pp-quiz details').open"), f'{tag} ปุ่ม "ดูเฉลย" เปิดได้')
  await pg.screenshot(path=f'{OUT}/topic_{w}.png')
  ok(not errs, f'{tag} ไม่มี JS error (ผู้ยังไม่ล็อกอิน) {errs[:2]}')
  await ctx.close()
  # ผู้ที่ล็อกอินแล้ว
  ctx = await b.new_context(viewport={'width': w, 'height': h}, service_workers='block', is_mobile=mob, has_touch=mob)
  pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
  await pg.goto(URL); await pg.wait_for_load_state('networkidle')
  r = await pg.evaluate(REG, 'phe%d%d' % (w, random.randint(1000, 99999)))
  await pg.evaluate("t=>{localStorage.setItem('wq_token',t);localStorage.setItem('eq_pwa',JSON.stringify({snoozeUntil:Date.now()+9e8}))}", r['token'])
  await pg.reload(); await pg.wait_for_function('()=>window.EQApp && !document.getElementById("app-shell").classList.contains("hidden")', timeout=30000)
  ok(await pg.evaluate("()=>{const p=document.getElementById('public-home');return !p||p.offsetParent===null}"), f'{tag} ล็อกอินแล้ว: ไม่เห็นเนื้อหาสาธารณะ')
  ok(not errs, f'{tag} ไม่มี JS error (ล็อกอินแล้ว) {errs[:2]}')
  await ctx.close()

async def main():
  async with async_playwright() as p:
    b = await p.chromium.launch()
    for w, h in [(390, 844), (820, 1180), (1280, 900), (1920, 1080)]:
      await run(b, w, h)
    await b.close()
  print(f'\nPASS {PASSN[0]} FAIL {len(FAILS)}')
  sys.exit(1 if FAILS else 0)
asyncio.run(main())
