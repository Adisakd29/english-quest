"""
v1.36.1 เลิกใช้รูปโปรไฟล์ตัวการ์ตูน 2D — หน้าเว็บจริง (390 / 820 / 1280 / 1920) · บัญชีจริงบน eq_dev
  - ปิด WebGL (ระบบจึงถ่ายภาพ 3D อัตโนมัติไม่ได้) → ผู้ใช้ที่เลือก "ใช้ Avatar ของฉัน" แต่ยังไม่มีภาพ 3D
      ต้องเห็นรูปเดิม (ไม่วาด SVG 2D) ที่: HUD · หัวโปรไฟล์ · แชทโลก (ผู้เล่นอื่นเห็น) · โปรไฟล์สาธารณะ · ตัวเลือก "รูปโปรไฟล์ที่ใช้แสดง" (ไอคอนรอ)
  - มีภาพ 3D (อัปโหลดผ่าน API จริง /avatar/thumbnail ตามชุดปัจจุบัน) → ใช้ภาพนั้นทุกที่
  - ค่า avatar_enabled ไม่ถูกเปลี่ยน · ไม่ล้นแนวนอน · ไม่มี JS error
"""
import asyncio, random, subprocess, sys
from playwright.async_api import async_playwright
URL = 'http://localhost:3100'; DB = 'postgresql://postgres:postgres@localhost:5432/eq_dev'
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
sql = lambda q: subprocess.run(['psql', DB, '-tAc', q], capture_output=True, text=True).stdout.strip()
REG = """async (n)=>{const r=await fetch('/api/auth/register',{credentials:'omit',method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:n,email:n+'@gmail.com',password:'password123'})});return r.json()}"""
CLEAN = "()=>document.querySelectorAll('.modal-overlay').forEach(m=>m.remove())"
SVG2D = '.eqav-svg'   # ตัวการ์ตูน 2D (render) มีคลาสนี้เสมอ · รูปสัตว์เดิมเป็น svg.avatar-svg (<use> จาก sprite)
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
async def nav(pg, hashv):
  await pg.evaluate("h=>{location.hash=h}", hashv); await pg.wait_for_timeout(2500); await pg.evaluate(CLEAN)
async def run(b, w, h):
  tag = f'[{w}]'
  actx, apg, aid, aerr = await login(b, w, h, 'ppa%d' % random.randint(10000, 999999))
  vctx, vpg, vid, verr = await login(b, w, h, 'ppv%d' % random.randint(10000, 999999))
  await apg.reload(); await apg.wait_for_timeout(2500); await apg.evaluate(CLEAN)
  r = await apg.evaluate("async()=>EQApp.api('/avatar/display',{method:'PUT',body:{useAvatar:true}})")
  ok(r.get('avatarEnabled') is True, f'{tag} เลือกใช้ Avatar เป็นรูปโปรไฟล์')
  await apg.evaluate("async()=>EQApp.api('/world-chat',{method:'POST',body:{body:'profile pic check'}})")
  await apg.reload(); await apg.wait_for_timeout(5500); await apg.evaluate(CLEAN)   # > 4 วิ: refreshStaleThumb ทำงานแล้ว (ไม่มี WebGL = ถ่ายไม่ได้)
  ok(sql(f"SELECT COALESCE(thumb_version,0) FROM user_avatar WHERE user_id={aid}") in ('0', ''), f'{tag} ไม่มี WebGL → ยังไม่มีภาพ 3D')
  hud = apg.locator('#hud-avatar')
  ok(await hud.locator(SVG2D).count() == 0 and await hud.locator('img, svg').count() >= 1, f'{tag} HUD: รูปเดิม ไม่ใช่การ์ตูน 2D')
  await nav(apg, '#/profile')
  hero = apg.locator('#profile-avatar-lg')
  ok(await hero.locator(SVG2D).count() == 0 and await hero.locator('.pl-legacy').count() == 1, f'{tag} หัวโปรไฟล์: รูปเดิม ไม่ใช่การ์ตูน 2D')
  ok(await apg.locator('.dp-opt .dp-pic-wait').count() == 1 and await apg.locator(f'.dp-opt {SVG2D}').count() == 0, f'{tag} ตัวเลือกรูปโปรไฟล์: ไอคอนรอภาพ 3D (ไม่วาด 2D)')
  ok('ยังไม่มีภาพ' in await apg.locator('.dp-box').inner_text(), f'{tag} บอกว่ายังไม่มีภาพ 3D')
  if w in (390, 1280): await apg.screenshot(path=f'{OUT}/pp_{w}_nothumb_profile.png')
  # ผู้เล่นอื่น: แชทโลก + โปรไฟล์สาธารณะ
  await vpg.reload(); await vpg.wait_for_timeout(3000); await vpg.evaluate(CLEAN)
  await vpg.evaluate("()=>EQWorldChat.open()"); await vpg.wait_for_timeout(2500)
  row = vpg.locator('.gc-msg, li', has_text='profile pic check').last
  ok(await row.count() == 1 and await row.locator(SVG2D).count() == 0, f'{tag} แชทโลก (ผู้เล่นอื่นเห็น): ไม่มีการ์ตูน 2D')
  await vpg.evaluate("()=>EQWorldChat.close && EQWorldChat.close()")
  await apg.evaluate("async()=>EQApp.api('/privacy',{method:'PUT',body:{profile:'public'}})")
  await nav(vpg, f'#/user/{aid}')
  ok(await vpg.locator('.up-pic').count() == 1 and await vpg.locator(f'.up-pic {SVG2D}').count() == 0, f'{tag} โปรไฟล์สาธารณะ: รูปเดิม ไม่ใช่การ์ตูน 2D')
  # มีภาพ 3D (อัปโหลดตามชุดปัจจุบันผ่าน API จริง) → ใช้ภาพนั้น
  up = await apg.evaluate("""async()=>{const me=await EQApp.api('/avatar/me');const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d');
    x.fillStyle='#7fb3e6';x.fillRect(0,0,128,128);x.fillStyle='#f2c9a0';x.beginPath();x.arc(64,58,30,0,7);x.fill();x.fillStyle='#3a5a8a';x.fillRect(24,96,80,32);
    return EQApp.api('/avatar/thumbnail',{method:'POST',body:{image:c.toDataURL('image/png'),outfitHash:me.outfitHash}})}""")
  ok(bool(up.get('url')), f'{tag} อัปโหลดภาพ 3D ตามชุดปัจจุบัน')
  await apg.reload(); await apg.wait_for_timeout(3500); await apg.evaluate(CLEAN)
  ok(await apg.locator('#hud-avatar .eqav-thumb-img').count() == 1, f'{tag} HUD: ใช้ภาพจากตัวละคร 3D')
  await nav(apg, '#/profile')
  ok(await apg.locator('#profile-avatar-lg .pf-hero-thumb').count() == 1 and await apg.locator('#profile-avatar-lg.is-avatar').count() == 1, f'{tag} หัวโปรไฟล์: ภาพจากตัวละคร 3D')
  bb = await apg.locator('#profile-avatar-lg .pf-hero-thumb').bounding_box()
  ok(bb and 100 <= bb['width'] <= 140 and abs(bb['width'] - bb['height']) < 2, f'{tag} ขนาดรูปหัวโปรไฟล์ {bb and round(bb["width"])}px')
  if w in (390, 1280): await apg.screenshot(path=f'{OUT}/pp_{w}_thumb_profile.png')
  await nav(vpg, '#/home'); await nav(vpg, f'#/user/{aid}')
  ok(await vpg.locator('.up-pic img.avatar-img').count() == 1, f'{tag} โปรไฟล์สาธารณะ: ภาพจากตัวละคร 3D')
  ok(sql(f"SELECT avatar_enabled FROM user_avatar WHERE user_id={aid}") == 't', f'{tag} ค่า "ใช้ Avatar" ไม่ถูกเปลี่ยน')
  for pg in (apg, vpg): ok(await pg.evaluate("()=>document.documentElement.scrollWidth<=innerWidth+1"), f'{tag} ไม่ล้นแนวนอน')
  ok(not aerr and not verr, f'{tag} ไม่มี JS error {aerr[:2]} {verr[:2]}')
  await actx.close(); await vctx.close()
async def main():
  async with async_playwright() as p:
    b = await p.chromium.launch(args=['--disable-webgl', '--disable-3d-apis'])
    for w, h in ((390, 844), (820, 1180), (1280, 800), (1920, 1080)):
      try: await run(b, w, h)
      except Exception as e: ok(False, f'[{w}] exception {e!r}'[:300])
    await b.close()
  print('FAILS', len(FAILS))
asyncio.run(main())
