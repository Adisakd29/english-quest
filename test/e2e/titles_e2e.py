"""
v1.36.0–1.36.1 ระบบฉายา (+ ฉายาขั้นตามเลเวล) — ทดสอบจากหน้าเว็บจริง (390 / 820 / 1280 / 1920)
  - แอดมินพิมพ์ในแชทโลก → ผู้เล่นอีกคนเห็นฉายา "Admin" หลังชื่อ (แผงแชทเต็ม + แชทย่อ)
  - หน้าโปรไฟล์ของฉัน: ปุ่ม "เปลี่ยนฉายา" → กล่องเลือก → เลือก "ไม่แสดงฉายา" → แชทไม่มีฉายา · เลือกกลับ → มีฉายา
  - ผู้ใช้ทั่วไปไม่มีตัวเลือกฉายาผู้ดูแลระบบ · ไม่ล้นแนวนอน · ไม่มี JS error
"""
import asyncio, random, subprocess, sys
from playwright.async_api import async_playwright
URL = 'http://localhost:3100'; DB = 'postgresql://postgres:postgres@localhost:5432/eq_dev'
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
sql = lambda q: subprocess.run(['psql', DB, '-tAc', q], capture_output=True, text=True).stdout.strip()
REG = """async (n)=>{const r=await fetch('/api/auth/register',{credentials:'omit',method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:n,email:n+'@gmail.com',password:'password123'})});return r.json()}"""
NOANIM = '*,*::before,*::after{animation:none!important;transition:none!important}'
CLEAN = "()=>document.querySelectorAll('.modal-overlay').forEach(m=>{if(!m.querySelector('.tp-card'))m.remove()})"
FAILS = []
def ok(c, m):
  print(('PASS ' if c else 'FAIL ') + m, flush=True)
  if not c: FAILS.append(m)
async def login(b, w, h, name):
  mob = w < 900
  ctx = await b.new_context(viewport={'width': w, 'height': h}, service_workers='block', is_mobile=mob, has_touch=mob)
  pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
  await pg.goto(URL); r = await pg.evaluate(REG, name)
  await pg.evaluate("t=>{localStorage.setItem('wq_token',t);localStorage.setItem('eq_pwa',JSON.stringify({snoozeUntil:Date.now()+9e8}))}", r['token'])
  return ctx, pg, r['user']['id'], errs
async def run(b, w, h):
  tag = f'[{w}]'
  an = 'adm%d' % random.randint(10000, 999999); vn = 'viw%d' % random.randint(10000, 999999)
  actx, apg, aid, aerr = await login(b, w, h, an)
  sql(f"UPDATE users SET role = 'admin' WHERE id = {aid}")
  vctx, vpg, vid, verr = await login(b, w, h, vn)
  await apg.reload(); await apg.add_style_tag(content=NOANIM); await apg.wait_for_timeout(2500); await apg.evaluate(CLEAN)
  msg = 'ทดสอบฉายา %d' % random.randint(100, 999)
  r = await apg.evaluate("async(t)=>{const r=await EQApp.api('/world-chat',{method:'POST',body:{body:t}});return r.message.user.title}", msg)
  ok(r == {'name': 'Admin', 'style': 'admin'}, f'{tag} แอดมินส่งข้อความ: ฉายา {r}')
  await vpg.reload(); await vpg.add_style_tag(content=NOANIM); await vpg.wait_for_timeout(3000); await vpg.evaluate(CLEAN)
  await vpg.evaluate("()=>EQWorldChat.open()"); await vpg.wait_for_timeout(2000)
  row = vpg.locator('.gc-msg, li', has_text=msg).last
  chip = row.locator('.gc-title.title-style-admin')
  ok(await chip.count() == 1 and 'Admin' in await chip.inner_text(), f'{tag} ผู้เล่นอื่นเห็นฉายาหลังชื่อในแชทโลก')
  order = await row.evaluate("(el)=>{const n=el.querySelector('.gc-name'),t=el.querySelector('.gc-title');return !!(n&&t&&(n.compareDocumentPosition(t)&Node.DOCUMENT_POSITION_FOLLOWING))}")
  ok(order, f'{tag} ฉายาอยู่หลังชื่อ')
  bb = await chip.bounding_box(); meta = await row.locator('.gc-meta').bounding_box()
  ok(bb and meta and bb['x'] + bb['width'] <= meta['x'] + meta['width'] + 1, f'{tag} ฉายาไม่ล้นแถบชื่อ')
  await chip.scroll_into_view_if_needed(); await vpg.screenshot(path=f'{OUT}/title_{w}_chat.png')
  ok(await vpg.evaluate("()=>document.documentElement.scrollWidth<=innerWidth+1"), f'{tag} ไม่ล้นแนวนอน (แชท)')
  # แอดมิน: หน้าโปรไฟล์ → เปลี่ยนฉายา → ไม่แสดง
  await apg.evaluate("()=>EQApp.navigateTo('profile')"); await apg.wait_for_timeout(2500)
  ok(await apg.locator('#screen-profile .pf-title.title-style-admin').count() == 1, f'{tag} โปรไฟล์แอดมินแสดงฉายาผู้ดูแลระบบ')
  await apg.screenshot(path=f'{OUT}/title_{w}_profile.png')
  await apg.locator('[data-pf-title-edit]').click(); await apg.wait_for_selector('.tp-card', timeout=8000)
  opts = await apg.evaluate("()=>[...document.querySelectorAll('.tp-card input[name=tp]')].map(i=>i.value)")
  ok(opts[0] == 'auto' and 'admin' in opts and opts[-1] == 'none', f'{tag} ตัวเลือก: {opts}')
  await apg.screenshot(path=f'{OUT}/title_{w}_picker.png')
  await apg.locator('.tp-card input[value=none]').check(); await apg.locator('[data-tp-ok]').click(); await apg.wait_for_timeout(1500)
  ok(sql(f"SELECT title_pref FROM users WHERE id = {aid}") == 'none' and await apg.locator('#screen-profile .pf-title').count() == 0, f'{tag} ไม่แสดงฉายา (บันทึก + หน้าโปรไฟล์)')
  hist = await vpg.evaluate("async(id)=>{const h=await EQApp.api('/world-chat');const m=h.messages.filter(x=>x.user.id===id).pop();return m&&m.user.title}", aid)
  ok(hist is None, f'{tag} แชทไม่มีฉายาหลังซ่อน')
  await apg.locator('[data-pf-title-edit]').click(); await apg.wait_for_selector('.tp-card')
  await apg.locator('.tp-card input[value=admin]').check(); await apg.locator('[data-tp-ok]').click(); await apg.wait_for_timeout(1500)
  ok(await apg.locator('#screen-profile .pf-title.title-style-admin').count() == 1, f'{tag} เลือกฉายาผู้ดูแลระบบกลับมา')
  # ผู้ใช้ทั่วไป: ไม่มีตัวเลือกแอดมิน
  await vpg.evaluate("()=>EQWorldChat.close && EQWorldChat.close()")
  # v1.36.1 ฉายาขั้นตามเลเวล: ผู้เล่นเลเวล 30 = "Expert" หลังชื่อในแชท · เลือกขั้นต่ำกว่าได้ · ไม่มีตัวเลือกแอดมิน
  sql(f"UPDATE users SET exp = 33930 WHERE id = {vid}")
  vmsg = 'ขั้นเลเวล %d' % random.randint(100, 999)
  await vpg.evaluate("async(t)=>EQApp.api('/world-chat',{method:'POST',body:{body:t}})", vmsg)
  await apg.evaluate("()=>EQWorldChat.open()"); await apg.wait_for_timeout(2500)
  vrow = apg.locator('.gc-msg, li', has_text=vmsg).last
  vchip = vrow.locator('.gc-title.title-style-rank5')
  ok(await vchip.count() == 1 and 'Expert' in await vchip.inner_text(), f'{tag} แอดมินเห็นฉายา "Expert" หลังชื่อผู้เล่น Lv30')
  await vchip.scroll_into_view_if_needed(); await apg.screenshot(path=f'{OUT}/title_{w}_chat_level.png')
  await apg.evaluate("()=>EQWorldChat.close && EQWorldChat.close()")
  await vpg.evaluate("()=>EQApp.navigateTo('home')"); await vpg.wait_for_timeout(800)
  await vpg.evaluate("()=>EQApp.navigateTo('profile')"); await vpg.wait_for_timeout(2500)
  ok(await vpg.locator('#screen-profile .pf-title.title-style-rank5').count() == 1, f'{tag} โปรไฟล์แสดงฉายาขั้น Expert')
  await vpg.locator('[data-pf-title-edit]').click(); await vpg.wait_for_selector('.tp-card', timeout=8000)
  vopts = await vpg.evaluate("()=>[...document.querySelectorAll('.tp-card input[name=tp]')].map(i=>i.value)")
  ok(vopts == ['auto', 'level:lv30', 'level:lv20', 'level:lv10', 'level:lv05', 'level:lv01', 'none'], f'{tag} ผู้ใช้ทั่วไป: {vopts}')
  nxt = await vpg.locator('.tp-next').inner_text()
  ok('Master' in nxt and '45' in nxt, f'{tag} บอกฉายาขั้นถัดไป: {nxt!r}')
  await vpg.screenshot(path=f'{OUT}/title_{w}_picker_level.png')
  await vpg.locator('.tp-card input[value="level:lv01"]').check(); await vpg.locator('[data-tp-ok]').click(); await vpg.wait_for_timeout(1500)
  ok(await vpg.locator('#screen-profile .pf-title.title-style-rank1').count() == 1 and sql(f"SELECT title_pref FROM users WHERE id = {vid}") == 'level:lv01', f'{tag} เลือกขั้น Beginner ได้')
  ok(await vpg.evaluate("()=>document.documentElement.scrollWidth<=innerWidth+1") and await apg.evaluate("()=>document.documentElement.scrollWidth<=innerWidth+1"), f'{tag} ไม่ล้นแนวนอน (โปรไฟล์)')
  ok(not aerr and not verr, f'{tag} ไม่มี JS error {aerr[:2]} {verr[:2]}')
  sql(f"UPDATE users SET role = 'user' WHERE id = {aid}")
  await actx.close(); await vctx.close()
async def main():
  async with async_playwright() as p:
    b = await p.chromium.launch()
    for w, h in ((390, 844), (820, 1180), (1280, 800), (1920, 1080)):
      try: await run(b, w, h)
      except Exception as e: ok(False, f'[{w}] exception {e!r}'[:300])
    await b.close()
  print('FAILS', len(FAILS))
asyncio.run(main())
