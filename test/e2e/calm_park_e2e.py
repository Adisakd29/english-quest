"""v1.42.0 (แพตช์เดิม) จุดพักใจ: โซนอุทยาน + ร้านใหม่ + เอฟเฟกต์ตัวละครเล่นสด — ผู้เล่นจริงในเบราว์เซอร์ (เซิร์ฟเวอร์ตั้งนาฬิกา 12:00 เวลาไทย)
   4 ความกว้าง: ลานกางเต็นท์ (นั่งขอนไม้กองไฟจริง) · เดินชนเต็นท์/บ้านพักแล้วไม่ทะลุ · แอ่งน้ำตก (ตัวจม · ระลอกน้ำ · ปุ่ม "สาดน้ำ" → น้ำกระเซ็น)
   · ผู้เล่นอีกคนเห็นน้ำกระเซ็นเมื่อเรากระโดดในแอ่ง (1280) · เอฟเฟกต์ fx_xc69_snow_aura เป็นอนุภาคสด (เวลาเดิน) · ไม่ล้น · ไม่มี JS error
   python3 test/e2e/calm_park_e2e.py [โฟลเดอร์ภาพ]"""
import asyncio, os, random, sys
sys.path.insert(0, os.path.dirname(__file__))
from newyear_e2e_lib import server, stop, login, ok, FAILS, ARGS, sql
from playwright.async_api import async_playwright
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
WIDTHS = [int(x) for x in os.environ.get('PARK_SIZES', '390,820,1280,1920').split(',')]
no_overflow = "()=>document.documentElement.scrollWidth<=innerWidth+1"
tm = lambda X, Z: (round(X * 100 + 800), round(645 + Z / 1.6 * 100))

async def enter_calm(pg):
  await pg.evaluate("()=>EQApp.navigateTo('calm')")
  await pg.wait_for_function("()=>window.EQCalm&&EQCalm._S.joined&&EQCalm._S.g3&&EQCalm._S.world", timeout=40000)
  await pg.evaluate("()=>{const s=document.querySelector('#cl-safety');if(s)s.hidden=true}")
  await pg.wait_for_timeout(1200)
async def goto(pg, x, y, wait=7000):
  # ย้ายตัวละครในเครื่อง + ส่งตำแหน่งให้เซิร์ฟเวอร์ แล้วรอจนเซิร์ฟเวอร์เดินถึงจริง (ความเร็ว 260 หน่วย/วิ)
  far = await pg.evaluate(f"()=>{{const S=EQCalm._S;const m=S.players.get(S.me);const d=Math.hypot(m.x-({x}),m.y-({y}));m.x={x};m.y={y};m.gx={x};m.gy={y};m.vx=0;m.vz=0;m.pose=null;EQApp.rtSend('calm:move',{{x:{x},y:{y}}});return d}}")
  await pg.wait_for_timeout(max(wait, int(far / 260 * 1000) + 1500))
async def act_label(pg):
  return await pg.evaluate("()=>{const b=document.querySelector('#cl-act');return b&&!b.hidden?b.textContent.trim():''}")
me = "()=>{const S=EQCalm._S;const m=S.players.get(S.me);return {x:m.x,y:m.y,pose:m.pose&&m.pose.kind,sy:m.obj.userData.sprite.position.y}}"

async def main():
  server('2026-12-28 05:00:00')   # 12:00 เวลาไทย
  async with async_playwright() as p:
    br = await p.chromium.launch(args=ARGS)
    try:
      for w in WIDTHS:
        tag = f'[{w}]'
        ctx, pg, uid, errs = await login(br, w, 'pk%d' % random.randint(100000, 999999))
        if w == 1280:   # ใส่เอฟเฟกต์เพื่อตรวจอนุภาคสด
          sql(f"INSERT INTO user_avatar (user_id, body_item_id, face_item_id, hair_item_id, top_item_id, bottom_item_id, shoes_item_id, effect_item_id) SELECT {uid}, body_item_id, face_item_id, hair_item_id, top_item_id, bottom_item_id, shoes_item_id, 'fx_xc69_snow_aura' FROM user_avatar WHERE top_item_id IS NOT NULL LIMIT 1 ON CONFLICT (user_id) DO UPDATE SET effect_item_id = 'fx_xc69_snow_aura'")
          wctx, wpg, wuid, werrs = await login(br, 1280, 'pw%d' % random.randint(100000, 999999)); await enter_calm(wpg)
          await wpg.evaluate("()=>{window.requestAnimationFrame=(cb)=>setTimeout(()=>cb(performance.now()),1000)}")
        await enter_calm(pg); await pg.bring_to_front()
        if w == 1280: await pg.wait_for_function("()=>{const m=EQCalm._S.players.get(EQCalm._S.me);return m&&m.frames&&m.frames.fx}", timeout=180000)   # อบเฟรมโมเดลเอฟเฟกต์เสร็จก่อน (ซอฟต์แวร์เรนเดอร์ช้า)
        # ลานกางเต็นท์: นั่งขอนไม้รอบกองไฟ
        fx, fy = tm(-31, 7.5)
        await goto(pg, fx + 170, fy + 106)
        lb = await act_label(pg); ok(lb.startswith('นั่งข้างกองไฟ'), f'{tag} ลานกางเต็นท์: ยืนข้างขอนไม้ → ปุ่ม "{lb}"')
        await pg.locator('#cl-act').click(timeout=90000, no_wait_after=True); await pg.wait_for_timeout(1500)
        st = await pg.evaluate(me); ok(st['pose'] == 'sit', f'{tag} นั่งขอนไม้รอบกองไฟได้จริง ({st["pose"]})')
        await pg.screenshot(path=f'{OUT}/park_camp_{w}.png')
        await pg.keyboard.press('w'); await pg.wait_for_timeout(600)
        # ชนเต็นท์ไม่ทะลุ: เริ่มทางตะวันตกของเต็นท์ แล้วเดินไปทางตะวันออก (+X)
        tx, tz = -27, 3
        await goto(pg, *tm(tx - 2.6, tz), 5000)
        await pg.evaluate("()=>{EQCalm._S.g3.cam.yaw=0}")
        await pg.keyboard.down('d'); await pg.wait_for_timeout(2600); await pg.keyboard.up('d')
        st = await pg.evaluate(me); X = (st['x'] - 800) / 100; Z = (st['y'] - 645) / 100 * 1.6
        ok(not (abs(X - tx) < 0.8 and abs(Z - tz) < 1.0), f'{tag} เดินชนเต็นท์แล้วไม่ทะลุเข้าไปข้างใน (X {X:.2f}, Z {Z:.2f})')
        # บ้านพัก: ชนแล้วไม่ทะลุ
        cx, cz = 28, 10.2
        await goto(pg, *tm(cx - 3.4, cz), 5000)
        await pg.keyboard.down('d'); await pg.wait_for_timeout(2600); await pg.keyboard.up('d')
        st = await pg.evaluate(me); X = (st['x'] - 800) / 100; Z = (st['y'] - 645) / 100 * 1.6
        ok(not (abs(X - cx) < 1.4 and abs(Z - cz) < 1.0), f'{tag} เดินชนบ้านพักแล้วไม่ทะลุ (X {X:.2f}, Z {Z:.2f})')
        await goto(pg, *tm(29.5, 6.8), 5000)
        await pg.evaluate("()=>{const c=EQCalm._S.g3.cam;c.yaw=2.6;c.zoom=0.95}"); await pg.wait_for_timeout(1500)
        if w in (390, 1280): await pg.screenshot(path=f'{OUT}/park_lodge_{w}.png')
        # แอ่งน้ำตก: ลุยน้ำ
        await goto(pg, *tm(30.2, 1.6))
        wd = await pg.evaluate("()=>{const m=EQCalm._S.players.get(EQCalm._S.me);const r=m.obj.userData.wade;return {w:m.wading,ring:!!(r&&r[0].visible)}}")
        ok(wd['w'] is True and wd['ring'], f'{tag} อยู่ในแอ่งน้ำ → ลุยน้ำ (ตัวจมถึงเข่า + ระลอกน้ำ) {wd}')
        lb = await act_label(pg); ok(lb.startswith('สาดน้ำ'), f'{tag} ในแอ่งน้ำ → ปุ่ม "สาดน้ำ" ({lb})')
        n0 = await pg.evaluate("()=>EQCalm._S.g3.splashCount()")
        wn0 = await wpg.evaluate("()=>EQCalm._S.g3.splashCount()") if w == 1280 else 0
        await pg.locator('#cl-act').click(timeout=90000, no_wait_after=True)
        for _ in range(20):   # v1.42.0 (แพตช์เดิม) สาดน้ำ: ก้มวักก่อน น้ำพุ่งหลัง 0.26 วิ (เครื่องทดสอบเฟรมช้า → รอได้ถึง 4 วิ)
            await pg.wait_for_timeout(200)
            n1 = await pg.evaluate("()=>EQCalm._S.g3.splashCount()")
            if n1 > n0: break
        ok(n1 > n0, f'{tag} กด "สาดน้ำ" → น้ำกระเซ็น ({n0} → {n1})')
        if w == 1280:
          await wpg.evaluate(f"()=>{{const S=EQCalm._S;const m=S.players.get(S.me);m.x={tm(29.0,2.5)[0]};m.y={tm(29.0,2.5)[1]}}}")
          await pg.locator('#cl-act').click(timeout=90000, no_wait_after=True)
          seen = False
          for _ in range(16):
            await wpg.wait_for_timeout(500)
            if await wpg.evaluate("()=>EQCalm._S.g3.splashCount()") > wn0: seen = True; break
          ok(seen, f'{tag} ผู้เล่นอีกคนเห็นน้ำกระเซ็นเมื่อเรากระโดดในแอ่ง')
          live = await pg.evaluate("()=>{const L=EQCalm._S.players.get(EQCalm._S.me).obj.userData.live;return L&&L.grp?{n:L.mats.length,t:L.t}:null}")
          await pg.wait_for_timeout(1500)
          live2 = await pg.evaluate("()=>{const L=EQCalm._S.players.get(EQCalm._S.me).obj.userData.live;return L&&L.grp?L.t:null}")
          ok(live and live['n'] == 3 and live2 and live2 > live['t'], f'{tag} เอฟเฟกต์หิมะคริสตัล = อนุภาคสด 3 ชั้น เวลาเดินต่อเนื่อง ({live} → {live2})')
        await pg.evaluate("()=>{const c=EQCalm._S.g3.cam;c.yaw=-1.25;c.zoom=0.8;c.pitch=0.16}"); await pg.wait_for_timeout(2500)
        await pg.screenshot(path=f'{OUT}/park_fall_{w}.png')
        ok(await pg.evaluate(no_overflow), f'{tag} ไม่ล้นแนวนอน')
        ok(not errs, f'{tag} ไม่มี JS error {errs[:2]}')
        await ctx.close()
        if w == 1280: await wctx.close()
    finally:
      stop(); await br.close()
  print('ALL PASS' if not FAILS else f'FAILED {len(FAILS)}: {FAILS}')
  sys.exit(1 if FAILS else 0)

asyncio.run(main())
