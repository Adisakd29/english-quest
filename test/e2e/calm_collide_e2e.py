"""v1.41.4 (แพตช์เดิม) จุดพักใจ: เดินทะลุสิ่งของไม่ได้ + แตะจอไม่เดิน (ใช้จอยสติ๊ก)
   วางตัวละครห่างสิ่งของ 1.3 หน่วย แล้วกดเดินเข้าหาตรง ๆ 2 วิ (ปุ่ม D / จอยสติ๊กบนมือถือ) — วัดทุก 100 ms ว่าไม่เคยอยู่ในวงของสิ่งของ
   ทดสอบ: พุ่มไม้ · โคมไฟ · ม้านั่ง · กองไฟ · ลุกจากม้านั่งแล้วเดินออกได้ · แตะจอไม่เดิน · จอยสติ๊กยังเดินได้
   รัน: CALM_SHOTS=<dir> python3 test/e2e/calm_collide_e2e.py"""
import asyncio, os, random
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ns = {'__file__': os.path.join(HERE, 'calm_lobby_e2e.py')}
exec(open(ns['__file__']).read().replace('asyncio.run(main())', ''), ns)
OUT = os.environ.get('CALM_SHOTS', '/tmp')

# ระยะที่ลึกที่สุดที่ตัวละครเข้าไปในวงของสิ่งของ (ติดลบ = อยู่นอก) · หน่วยฉาก 3D
PEN = """(k)=>{const S=EQCalm._S;const p=S.players.get(S.me);const X=(p.x-800)/100,Z=((p.y-645)/100)*1.6;
  let worst=-9;for(const s of S.g3.solids){const d=Math.hypot(X-s.x,Z-s.z);worst=Math.max(worst,s.r+0.26-d)}return worst}"""


async def joy_hold(A, dx, dy, ms):
    b = await A.locator('#cl-joy').bounding_box()
    cx, cy = b['x'] + b['width'] / 2, b['y'] + b['height'] / 2
    await A.evaluate("""([cx,cy,dx,dy])=>{const j=document.querySelector('#cl-joy');const o={pointerId:7,bubbles:true,clientX:cx,clientY:cy,pointerType:'touch',isPrimary:true};
      j.dispatchEvent(new PointerEvent('pointerdown',o));window.dispatchEvent(new PointerEvent('pointermove',{...o,clientX:cx+dx,clientY:cy+dy}));j.dispatchEvent(new PointerEvent('pointermove',{...o,clientX:cx+dx,clientY:cy+dy}))}""", [cx, cy, dx, dy])
    await A.wait_for_timeout(ms)
    await A.evaluate("""([cx,cy])=>{const j=document.querySelector('#cl-joy');const o={pointerId:7,bubbles:true,clientX:cx,clientY:cy,pointerType:'touch'};j.dispatchEvent(new PointerEvent('pointerup',o));window.dispatchEvent(new PointerEvent('pointerup',o))}""", [cx, cy])


async def run(b, w):
    ok, fails = 0, []
    def chk(c, m):
        nonlocal ok
        if c: ok += 1
        else: fails.append(m)
    touch = w == 390
    A, uid, errs = await ns['login'](b, w, 'cz%d' % random.randint(1, 9999999), touch=touch)
    await A.evaluate("location.hash='#/calm'")
    for _ in range(80):
        if await A.evaluate("()=>!!(window.EQCalm&&EQCalm._S.joined&&EQCalm._S.world&&EQCalm._S.g3&&EQCalm._S.g3.solids.length>20)"): break
        await A.wait_for_timeout(250)
    n = await A.evaluate("()=>EQCalm._S.g3.solids.length")
    chk(n > 40, f'[{w}] สิ่งของชนได้มีแค่ {n}')
    # เลือกเป้าหมาย: พุ่มไม้ (r .36) · โคมไฟ (r .2) · ม้านั่งตรงกลาง (seat, ตัวกลาง) · กองไฟ (r .75) — เอาที่อยู่ในพื้นที่เดินและด้านซ้ายว่าง
    targets = await A.evaluate("""()=>{const S=EQCalm._S;const L=S.g3.solids;const b=S.bounds;
      const inB=(s)=>{const x=s.x*100+800,y=s.z/1.6*100+645;return x-130>b.x0&&x<b.x1&&y>b.y0+60&&y<b.y1-60};
      const free=(s)=>!L.some(o=>o!==s&&Math.hypot(o.x-(s.x-1.3),o.z-s.z)<o.r+0.4&&Math.abs(o.z-s.z)<o.r+0.35&&o.x<s.x-0.05&&o.x>s.x-1.9);
      const pick=(f)=>L.find(s=>f(s)&&inB(s)&&free(s));
      return {bush:pick(s=>Math.abs(s.r-0.36)<1e-6),lamp:pick(s=>Math.abs(s.r-0.2)<1e-6),bench:pick(s=>s.seat&&Math.abs(s.r-0.3)<1e-6),fire:pick(s=>Math.abs(s.r-0.75)<1e-6)}}""")
    for name, s in targets.items():
        if not s: chk(False, f'[{w}] หา{name}ที่ทดสอบได้ไม่เจอ'); continue
        await A.evaluate("(s)=>{const S=EQCalm._S;const p=S.players.get(S.me);p.x=(s.x-(s.r+0.26+0.9))*100+800;p.y=s.z/1.6*100+645;p.vx=0;p.vz=0;S.g3.cam.yaw=0;document.activeElement&&document.activeElement.blur()}", s)
        await A.wait_for_timeout(300)
        worst = -9; x0 = await A.evaluate("()=>{const S=EQCalm._S;return S.players.get(S.me).x}")
        if touch:
            task = asyncio.ensure_future(joy_hold(A, 40, 0, 2000))
        else:
            await A.keyboard.down('d'); task = None
        for _ in range(20):
            worst = max(worst, await A.evaluate(PEN)); await A.wait_for_timeout(100)
        if task: await task
        else: await A.keyboard.up('d')
        x1 = await A.evaluate("()=>{const S=EQCalm._S;return S.players.get(S.me).x}")
        chk(worst < 0.03, f'[{w}] เดินทะลุ{name} (ลึก {worst:.3f})')
        chk(x1 - x0 > (25 if name == 'bench' else 40), f'[{w}] {name}: ไม่ได้เดินเข้าไปหาเลย ({x0:.0f}→{x1:.0f}) — ทดสอบไม่จริง')
        if name == 'bench':
            await A.screenshot(path=f'{OUT}/collide_{w}_bench.png')
        await A.wait_for_timeout(300)
    # v1.41.5 (แพตช์เดิม) เดินชนร้านเบ็ดตรง ๆ ที่คุณภาพต่ำสุด (เฟรมห่าง = ก้าวยาว) — เดิมทะลุไปโผล่หลังเคาน์เตอร์
    await A.evaluate("()=>{const S=EQCalm._S;S.gfx.mode='manual';S.gfx.q=1;S.gfx.fps='auto'}")
    await A.evaluate("()=>{const S=EQCalm._S;S.qNow=1;S.g3.setQuality(1)}")
    shop = await A.evaluate("()=>EQCalm._S.world.shop")
    for side, (dx, dy, key) in {'หน้าร้าน': (0, 170, 'w'), 'หลังร้าน': (0, -140, 's'), 'ข้างร้าน': (-230, 0, 'd')}.items():
        await A.evaluate("([q,dx,dy])=>{const S=EQCalm._S;const p=S.players.get(S.me);p.x=q.x+dx;p.y=q.y+dy;p.vx=0;p.vz=0;S.g3.cam.yaw=0;document.activeElement&&document.activeElement.blur()}", [shop, dx, dy])
        await A.wait_for_timeout(300)
        worst = -9
        if touch:
            jx, jy = {'w': (0, -40), 's': (0, 40), 'd': (40, 0)}[key]
            task = asyncio.ensure_future(joy_hold(A, jx, jy, 2500))
        else:
            await A.keyboard.down(key); task = None
        for _ in range(25):
            worst = max(worst, await A.evaluate(PEN)); await A.wait_for_timeout(100)
        if task: await task
        else: await A.keyboard.up(key)
        end = await A.evaluate("()=>{const S=EQCalm._S;const p=S.players.get(S.me);return [p.x,p.y]}")
        same_side = (end[1] > shop['y'] if dy > 0 else end[1] < shop['y'] if dy < 0 else end[0] < shop['x'])
        chk(worst < 0.03 and same_side, f'[{w}] ร้านเบ็ด{side}: ทะลุ (ลึก {worst:.3f} · ปลาย {end} · ร้าน {shop})')
    await A.evaluate("()=>{const S=EQCalm._S;S.gfx=Object.assign(S.gfx,{mode:'auto'});S.qNow=4;S.g3.setQuality(4)}")
    # แตะจอ = ไม่เดิน
    await A.evaluate("()=>{const S=EQCalm._S;const p=S.players.get(S.me);p.x=800;p.y=1000;p.vx=0;p.vz=0}")
    await A.wait_for_timeout(300)
    st = await A.locator('#cl-stage').bounding_box()
    p0 = await A.evaluate("()=>{const S=EQCalm._S;const p=S.players.get(S.me);return [p.x,p.y]}")
    for fx, fy in ((0.2, 0.55), (0.8, 0.7), (0.5, 0.4)):
        if touch: await A.touchscreen.tap(st['x'] + st['width'] * fx, st['y'] + st['height'] * fy)
        else: await A.mouse.click(st['x'] + st['width'] * fx, st['y'] + st['height'] * fy)
        await A.wait_for_timeout(400)
    p1 = await A.evaluate("()=>{const S=EQCalm._S;const p=S.players.get(S.me);return [p.x,p.y,EQCalm._S.auto]}")
    chk(abs(p1[0] - p0[0]) < 1 and abs(p1[1] - p0[1]) < 1 and p1[2] is None, f'[{w}] แตะจอแล้วเดิน {p0} {p1}')
    # จอยสติ๊กยังเดินได้ (ทุกขนาดจอ)
    if await A.locator('#cl-joy').is_visible():
        await joy_hold(A, 0, -40, 900)
        p2 = await A.evaluate("()=>{const S=EQCalm._S;const p=S.players.get(S.me);return [p.x,p.y]}")
        chk(abs(p2[1] - p1[1]) > 20 or abs(p2[0] - p1[0]) > 20, f'[{w}] จอยสติ๊กไม่เดิน {p1} {p2}')
    elif touch:
        chk(False, f'[{w}] มือถือไม่มีจอยสติ๊ก')
    # ลุกจากม้านั่ง: นั่ง → ลุก → เดินออกได้ (ไม่ติดอยู่ในม้านั่ง)
    seat = await A.evaluate("()=>{const S=EQCalm._S;const q=S.world.seats.find(s=>s.id.startsWith('b')&&!S.taken.has(s.id));const p=S.players.get(S.me);p.x=q.x;p.y=q.y+60;p.vx=0;p.vz=0;S.rest=false;return q.id}")
    await A.wait_for_timeout(9000)   # ส่งตำแหน่งให้เซิร์ฟเวอร์ (เซิร์ฟเวอร์เดินตามด้วยความเร็วปกติ)
    for _ in range(20):
        if await A.locator('#cl-act[data-mode="sit"]').is_visible(): break
        await A.wait_for_timeout(200)
    for _ in range(4):
        await A.click('#cl-act', force=True); await A.wait_for_timeout(900)
        if await A.evaluate("()=>{const S=EQCalm._S;const p=S.players.get(S.me);return !!(p.pose&&p.pose.kind==='sit')}"): break
    sat = await A.evaluate("()=>{const S=EQCalm._S;const p=S.players.get(S.me);return !!(p.pose&&p.pose.kind==='sit')}")
    chk(sat, f'[{w}] นั่งม้านั่ง {seat} ไม่ได้')
    if sat:
        q0 = await A.evaluate("()=>{const S=EQCalm._S;const p=S.players.get(S.me);return [p.x,p.y]}")
        await A.click('#cl-act', force=True); await A.wait_for_timeout(500)   # ลุกขึ้น
        await A.evaluate("()=>{EQCalm._S.g3.cam.yaw=0;document.activeElement&&document.activeElement.blur()}")
        if touch: await joy_hold(A, 0, 40, 1200)
        else:
            await A.keyboard.down('s'); await A.wait_for_timeout(1200); await A.keyboard.up('s')
        q1 = await A.evaluate("()=>{const S=EQCalm._S;const p=S.players.get(S.me);return [p.x,p.y]}")
        chk(abs(q1[1] - q0[1]) > 30, f'[{w}] ลุกแล้วเดินออกจากม้านั่งไม่ได้ {q0} {q1}')
    chk(not errs, f'[{w}] JS error {errs[:2]}')
    await A.context.close()
    return ok, fails


async def main():
    tot, allf = 0, []
    async with async_playwright() as p:
        b = await p.chromium.launch(args=ns['ARGS'])
        for w in [int(x) for x in os.environ.get('CALM_WIDTHS', '390,820,1280,1920').split(',')]:
            ok, f = await run(b, w); tot += ok; allf += f
            print(w, ok, f, flush=True)
        await b.close()
    print('PASS', tot, 'FAIL', len(allf))
    for f in allf: print(' -', f)

asyncio.run(main())
