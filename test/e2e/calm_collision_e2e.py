"""v1.43.0 (P0) จุดพักใจ — ตรวจการชนทั้งแมป (เบราว์เซอร์จริง · เซิร์ฟเวอร์ dev :3100)
   1) น้ำตก: เดินจากแอ่งเข้าหาม่านน้ำ (กด D ค้าง / จอย) → หยุดก่อนถึงม่านน้ำ (ไม่ทะลุเข้าไปในน้ำตก/หน้าผา)
   2) ทางเดินทุกเส้น: เดินตามเส้นทางด้วยระบบเดินปกติ (ชนจริง) จากต้นทางถึงปลายทางได้โดยไม่ติด (ไม่มีของขวางทาง)
   3) เดินสุ่ม 45 วิ ที่ลานกางเต็นท์ · บ้านพัก · น้ำตก: ตัวละครไม่จมเข้าไปในวงชนใด ๆ และไม่หลุดออกนอกแมป
   รัน: CALM_SHOTS=<dir> CALM_WIDTHS=1280,390 python3 test/e2e/calm_collision_e2e.py"""
import asyncio, os, random, json, math, re
from playwright.async_api import async_playwright
HERE = os.path.dirname(os.path.abspath(__file__))
ns = {'__file__': os.path.join(HERE, 'calm_lobby_e2e.py')}
_src = open(ns['__file__']).read(); exec(_src[:_src.index('async def main(')], ns)
OUT = os.environ.get('CALM_SHOTS', '/tmp')
SRC = open(os.path.join(HERE, '..', '..', 'public', 'js', 'calm3d.js')).read()
ROUTES = json.loads('[' + ','.join(re.findall(r'^        (\[\[.*\]\]),$', SRC[SRC.index('const routes = ['):SRC.index('];', SRC.index('const routes = ['))], re.M)) + ']')
ME = "()=>{const S=EQCalm._S;const m=S.players.get(S.me);return [(m.x-800)/100,(m.y-645)/100*1.6]}"

async def tp(A, X, Z):
    x, y = X * 100 + 800, 645 + Z / 1.6 * 100
    await A.evaluate(f"()=>{{const S=EQCalm._S;const m=S.players.get(S.me);m.x={x};m.y={y};m.gx={x};m.gy={y};m.vx=0;m.vz=0;m.pose=null;EQApp.rtSend('calm:move',{{x:{x},y:{y}}})}}")
    await A.wait_for_timeout(700)

async def run(b, w):
    ok, fails = 0, []
    def chk(c, m):
        nonlocal ok
        if c: ok += 1
        else: fails.append(f'[{w}] {m}')
    A, uid, errs = await ns['login'](b, w, 'co%d' % random.randint(1, 9999999), touch=(w == 390))
    await A.evaluate("location.hash='#/calm'")
    await A.wait_for_function("()=>window.EQCalm&&EQCalm._S.joined&&EQCalm._S.g3&&EQCalm._S.world", timeout=60000)
    await A.evaluate("()=>{const s=document.querySelector('#cl-safety');if(s)s.hidden=true}")
    # 1) น้ำตก — เดินตรงเข้าหาม่านน้ำ (ทิศ +X) จากกลางแอ่ง 3 แนว
    for dz in (0.6, 1.8, 2.9):
        await tp(A, 32.0, dz)
        await A.evaluate("()=>{EQCalm._S.g3.cam.yaw=-Math.PI/2}")   # กล้องมองไปทาง +X → กดเดินหน้า = +X
        if w == 390:
            await A.evaluate("()=>{EQCalm._S.joy={x:0,y:1}}"); await A.wait_for_timeout(3500); await A.evaluate("()=>{EQCalm._S.joy=null}")
        else:
            await A.focus('#cl-stage'); await A.keyboard.down('KeyW'); await A.wait_for_timeout(3500); await A.keyboard.up('KeyW')
        X, Z = await A.evaluate(ME)
        chk(X < 35.1, f'เดินทะลุเข้าไปในม่านน้ำตก (แนว z={dz}) X={X:.2f}')
        if dz == 1.8: await A.screenshot(path=f'{OUT}/col_fall_{w}.png')
    # 2) ทางเดินทุกเส้น (เดินด้วยระบบเดินปกติผ่านตัวนำทาง)
    for ri, R in enumerate(ROUTES):
        await tp(A, *R[0])
        pts = json.dumps([{'X': x, 'Z': z} for x, z in R[1:]])
        await A.evaluate(f"()=>{{const N=EQCalmNav._N;N.target={{id:'r',th:'route',X:{R[-1][0]},Z:{R[-1][1]}}};N.path={pts};N.i=0;N.walk=true;N.replans=99;N.last=null;N.stuckAt=performance.now()}}")
        L = sum(math.hypot(b2[0] - a[0], b2[1] - a[1]) for a, b2 in zip(R, R[1:]))
        t = 0; st = None
        while t < L / 1.8 + 12:
            await A.wait_for_timeout(1000); t += 1
            st = await A.evaluate("()=>({walk:EQCalmNav._N.walk,t:!!EQCalmNav._N.target})")
            if not st['walk']: break
        X, Z = await A.evaluate(ME)
        d = math.hypot(X - R[-1][0], Z - R[-1][1])
        chk(d < 1.0, f'ทางเดินเส้นที่ {ri} ไปไม่ถึงปลายทาง (ติดอยู่ที่ {X:.1f},{Z:.1f} · ห่าง {d:.1f} ม.)')
        await A.evaluate("()=>{const N=EQCalmNav._N;N.walk=false;N.path=null;N.target=null}")
    # 3) เดินสุ่ม: ไม่จมในวงชน · ไม่หลุดแมป
    sol = await A.evaluate("()=>EQCalm._S.g3.solids.map(s=>[s.x,s.z,s.r])")
    worst = 9; out = 0
    for (X0, Z0) in ((-30.0, 6.0), (26.5, 12.0), (30.0, 1.2), (27.4, 15.0)):
        await tp(A, X0, Z0)
        for k in range(15):
            a = random.random() * 6.28
            await A.evaluate(f"()=>{{EQCalm._S.joy={{x:{math.cos(a):.3f},y:{math.sin(a):.3f}}}}}")
            await A.wait_for_timeout(700)
            X, Z = await A.evaluate(ME)
            for s in sol:
                worst = min(worst, math.hypot(X - s[0], Z - s[1]) - s[2])
            if not (-40.1 < X < 40.1 and -8.7 < Z < 16.9): out += 1
        await A.evaluate("()=>{EQCalm._S.joy=null}")
    chk(worst > 0.12, f'ตัวละครจมเข้าไปในสิ่งของ (ระยะถึงขอบวงชนต่ำสุด {worst:.2f} ม. · รัศมีตัว 0.26)')
    chk(out == 0, f'หลุดออกนอกแมป {out} ครั้ง')
    chk(not errs, f'JS error {errs[:2]}')
    await A.context.close()
    print(f'[{w}] ระยะถึงขอบวงชนต่ำสุดระหว่างเดินสุ่ม {worst:.2f} ม.', flush=True)
    return ok, fails

async def main():
    tot, allf = 0, []
    async with async_playwright() as p:
        b = await p.chromium.launch(args=ns['ARGS'])
        for w in [int(x) for x in os.environ.get('CALM_WIDTHS', '1280,390').split(',')]:
            try: ok, f = await run(b, w)
            except Exception as e: ok, f = 0, [f'[{w}] ล้มกลางทาง: {str(e).splitlines()[0][:200]}']
            tot += ok; allf += f; print(w, ok, f, flush=True)
        await b.close()
    print(f'{tot}/{tot + len(allf)} ผ่าน')
    for f in allf: print('FAIL', f)

asyncio.run(main())
