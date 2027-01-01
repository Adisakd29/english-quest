"""
v1.39.1 เล่นโหมดไหนก็ได้ เติมไฟ — หน้าเว็บจริง (390 / 820 / 1280 / 1920) · เซิร์ฟเวอร์ dev :3100
  ผู้เล่นใหม่ (ยังไม่ตอบคำถามโหมดเรียนเลย):
  1) เริ่ม "ทายศัพท์ไม่รู้จบ" แล้วออกทันที (ไม่ได้ตอบ) → ไฟวันนี้ยังไม่ติด
  2) เล่นจริงจนหัวใจหมด (เรียก API เดียวกับหน้าเกม) → ออกจากหน้าเกม → ข้อความ "เติมไฟแล้ว! Streak 1 วัน — จาก ทายศัพท์ไม่รู้จบ" ครั้งเดียว
     · ชิปไฟบนหน้าแรกติด (is-done) · หน้ารายละเอียด Streak บอก "เติมไฟวันนี้แล้ว · เล่น ทายศัพท์ไม่รู้จบ" + กติกาใหม่
  3) ผู้เล่นอีกคนที่ยังไม่เล่น → ปุ่ม "ไปเรียนต่อ" + "ไปเล่นเกม" · ปุ่มไปเล่นเกมพาไปหน้าเล่น
  ไม่ล้นแนวนอน · ไม่มี JS error · ภาพหน้าจอ OUT/streak_<w>.png
"""
import asyncio, random, sys
from playwright.async_api import async_playwright
URL = 'http://localhost:3100'
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
REG = """async (n)=>{const r=await fetch('/api/auth/register',{credentials:'omit',method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:n,email:n+'@gmail.com',password:'password123'})});return r.json()}"""
TOASTS = "window.__toasts=[];document.addEventListener('DOMContentLoaded',()=>new MutationObserver(ms=>{for(const x of ms)for(const n of x.addedNodes)if(n.classList&&n.classList.contains('toast'))window.__toasts.push(n.textContent)}).observe(document.body,{childList:true,subtree:true}))"
FAILS = []; PASSN = [0]
def ok(c, m):
  print(('PASS ' if c else 'FAIL ') + m, flush=True)
  if c: PASSN[0] += 1
  else: FAILS.append(m)
noflow = "()=>document.documentElement.scrollWidth<=innerWidth+1"

async def login(b, w, h, prefix):
  mob = w < 900
  ctx = await b.new_context(viewport={'width': w, 'height': h}, service_workers='block', is_mobile=mob, has_touch=mob)
  pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
  await pg.add_init_script(TOASTS)
  await pg.goto(URL); await pg.wait_for_load_state('networkidle')
  r = await pg.evaluate(REG, '%s%d%d' % (prefix, w, random.randint(1000, 99999)))
  await pg.evaluate("t=>{localStorage.setItem('wq_token',t);localStorage.setItem('eq_pwa',JSON.stringify({snoozeUntil:Date.now()+9e8}))}", r['token'])
  await pg.reload(); await pg.wait_for_function('()=>window.EQApp && window.EQStreak && EQStreak._state().data', timeout=30000)
  await pg.evaluate("()=>EQApp.api('/changelog/seen',{method:'POST',body:{}}).catch(()=>{})")
  await pg.keyboard.press('Escape'); await pg.wait_for_timeout(300)
  return ctx, pg, errs

# ออกจากหน้าเกมแบบผู้เล่น: ไปหน้าเล่น แล้วกลับหน้าแรก (หน้าเว็บดึงสถานะใหม่เมื่อเปลี่ยนหน้า — เว้นระยะ 15 วิ; การทดสอบรีเซ็ตเวลาที่ดึงล่าสุดแทนการรอ)
async def leave_game(pg):
  await pg.evaluate("()=>{EQStreak._state().at=0;EQApp.navigateTo('play')}")
  await pg.wait_for_timeout(2500)
  await pg.evaluate("()=>EQApp.navigateTo('home')"); await pg.wait_for_timeout(1500)

async def run(b, w, h):
  tag = f'[{w}]'
  ctx, pg, errs = await login(b, w, h, 'spe')
  d0 = await pg.evaluate("()=>EQStreak._state().data")
  ok(d0['doneToday'] is False and d0['progress']['answers'] == 0, f'{tag} ผู้เล่นใหม่: ไฟวันนี้ยังไม่ติด')
  # 1) เริ่มแล้วออกทันที
  await pg.evaluate("async()=>{await EQApp.api('/endless/start',{method:'POST',body:{}});await EQApp.api('/endless/quit',{method:'POST',body:{}})}")
  await leave_game(pg)
  d1 = await pg.evaluate("()=>EQStreak._state().data")
  ok(d1['doneToday'] is False, f'{tag} เริ่ม Endless แล้วออกทันที (ไม่ได้ตอบ) → ไม่นับ')
  # 2) เล่นจริงจนหัวใจหมด
  n = await pg.evaluate("""async()=>{let s=await EQApp.api('/endless/start',{method:'POST',body:{}});let q=s.q,n=0;
      while(q&&n<20){const r=await EQApp.api('/endless/answer',{method:'POST',body:{key:q.key,choice:-1}});n++;if(r.over)return n;q=r.next;}return -n}""")
  ok(n > 0, f'{tag} เล่น Endless จนจบรอบ ({n} ข้อ · หัวใจหมด)')
  await leave_game(pg)
  d2 = await pg.evaluate("()=>EQStreak._state().data")
  ok(d2['doneToday'] is True and d2['current'] == 1 and d2['progress']['played'] == ['endless'],
     f'{tag} ไฟวันนี้ติดจากการเล่นจบรอบ (current={d2["current"]}, played={d2["progress"]["played"]}, ตอบโหมดเรียน {d2["progress"]["answers"]} ข้อ)')
  ts = [t for t in await pg.evaluate("()=>window.__toasts") if 'เติมไฟแล้ว' in t]
  ok(len(ts) == 1 and 'ทายศัพท์ไม่รู้จบ' in ts[0], f'{tag} แจ้ง "{ts[0] if ts else "-"}" ครั้งเดียว')
  chip = await pg.evaluate("()=>{const c=document.getElementById('hl-streak');return c?[c.classList.contains('is-done'),c.textContent.replace(/\\s+/g,' ').trim()]:null}")
  ok(chip and chip[0], f'{tag} ชิปไฟหน้าแรกติด ({chip})')
  await leave_game(pg)   # เปลี่ยนหน้าอีกครั้ง: ไฟติดแล้ว ไม่ดึงซ้ำ/ไม่แจ้งซ้ำ
  ok(len([t for t in await pg.evaluate("()=>window.__toasts") if 'เติมไฟแล้ว' in t]) == 1, f'{tag} เปลี่ยนหน้าอีกครั้ง ไม่แจ้งซ้ำ')
  await pg.evaluate("()=>EQStreak.open()"); await pg.wait_for_selector('.stk-sheet .stk-hero', timeout=10000); await pg.wait_for_timeout(600)
  hero = await pg.inner_text('.stk-sheet .stk-hero'); rules = await pg.inner_text('.stk-sheet .stk-rules')
  ok('เติมไฟวันนี้แล้ว' in hero and 'ทายศัพท์ไม่รู้จบ' in hero, f'{tag} หน้า Streak: {hero.splitlines()[-1].strip()}')
  ok('เล่นจบอย่างน้อย 1 รอบในโหมดไหนก็ได้' in rules, f'{tag} กติกาใหม่แสดงในหน้า Streak')
  ok(await pg.evaluate(noflow), f'{tag} หน้า Streak ไม่ล้นแนวนอน')
  await pg.screenshot(path=f'{OUT}/streak_{w}.png')
  ok(not errs, f'{tag} ไม่มี JS error {errs[:2]}')
  await ctx.close()
  # 3) ผู้เล่นที่ยังไม่เล่น: ปุ่มไปเรียน/ไปเล่นเกม
  ctx, pg, errs = await login(b, w, h, 'spf')
  await pg.evaluate("()=>EQStreak.open()"); await pg.wait_for_selector('.stk-sheet [data-stk-play]', timeout=10000)
  hero = await pg.inner_text('.stk-sheet .stk-hero')
  ok('เล่นจบ 1 รอบในโหมดไหนก็ได้' in hero, f'{tag} ยังไม่เล่น: "{hero.splitlines()[-1].strip()}"')
  ok(await pg.evaluate(noflow), f'{tag} ปุ่มสองปุ่มไม่ล้นแนวนอน')
  await pg.screenshot(path=f'{OUT}/streak_todo_{w}.png')
  await pg.click('.stk-sheet [data-stk-play]'); await pg.wait_for_timeout(800)
  ok(await pg.evaluate("()=>!document.querySelector('.stk-sheet') && !document.getElementById('screen-play').classList.contains('hidden')"), f'{tag} ปุ่ม "ไปเล่นเกม" พาไปหน้าเล่น')
  ok(not errs, f'{tag} ไม่มี JS error {errs[:2]}')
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
