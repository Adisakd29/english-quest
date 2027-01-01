"""v1.43.0 จุดพักใจ — นำทาง + เข้าบ้าน/เต็นท์จริงจากจุดเกิด (เบราว์เซอร์จริง · เซิร์ฟเวอร์ dev :3100)
   ปุ่มสถานที่ (แถบล่าง) → รายการจากข้อมูลโลกจริง (เต็นท์ 3 · บ้านพัก 2 · น้ำตก · ร้าน · ท่าเรือ · กองไฟ) + ระยะ
   เลือก "บ้านพักหลังที่ 1" → เดินอัตโนมัติด้วยระบบเดินปกติ (ชนจริง ไม่วาร์ป) จนเข้าไปข้างในจริง (insideNow) · เซิร์ฟเวอร์รู้ตำแหน่ง (นั่งโซฟาได้)
   เลือก "เต็นท์สีส้ม" → เข้าไปข้างในจริง → นั่งเบาะได้ · กด W ระหว่างเดินอัตโนมัติ = หยุดทันที · ลูกศรหมุนตามกล้อง · ไม่ล้นจอ · ไม่มี JS error
   รัน: CALM_SHOTS=<dir> python3 test/e2e/calm_nav_e2e.py"""
import asyncio, os, random
from playwright.async_api import async_playwright
HERE = os.path.dirname(os.path.abspath(__file__))
ns = {'__file__': os.path.join(HERE, 'calm_lobby_e2e.py')}
_src = open(ns['__file__']).read(); exec(_src[:_src.index('async def main(')], ns)
OUT = os.environ.get('CALM_SHOTS', '/tmp')


async def ready(A):
    for _ in range(480):   # v1.43.0 (รอบ 7) รอได้ถึง 120 วิ: ผู้เล่นคนที่ 2 โหลดพร้อมคนแรกที่อยู่ในบ้าน (ตอนนี้วาดโลกข้างนอกด้วย) บน swiftshader ช้าลง
        if await A.evaluate("()=>!!(window.EQCalm&&EQCalm._S.open&&EQCalm._S.joined&&EQCalm._S.g3&&EQCalm._S.world)"): return True
        await A.wait_for_timeout(250)
    return False


async def walk_to(A, pid, limit=150):
    await A.evaluate("()=>EQCalmNav.open()"); await A.wait_for_timeout(300)
    for _ in range(3):   # เครื่องทดสอบช้า (2 หน้าต่าง swiftshader): รายการอาจยังไม่ขึ้น — เปิดใหม่แล้วรอ
        try: await A.wait_for_selector(f'[data-nav-go="{pid}"]', state='attached', timeout=10000); break
        except Exception:
            print('nav-retry', await A.evaluate("()=>({n:document.querySelectorAll('[data-nav-go]').length,cls:(document.querySelector('.cl-nav')||{}).className||''})"), flush=True)
            await A.evaluate("()=>EQCalmNav.open()"); await A.wait_for_timeout(500)
    await A.click(f'[data-nav-go="{pid}"]', force=True)
    t = 0; st = None
    while t < limit:
        await A.wait_for_timeout(1000); t += 1
        st = await A.evaluate("()=>{const N=EQCalmNav._N;return {walk:N.walk,target:!!N.target,inside:!!EQCalm._S.g3.insideNow()}}")
        if not st['target']: break
    return st, t


async def run(b, w):
    ok, fails = 0, []
    def chk(c, m):
        nonlocal ok
        if c: ok += 1
        else: fails.append(f'[{w}] {m}')
    A, uid, errs = await ns['login'](b, w, 'nv%d' % random.randint(1, 9999999), touch=(w == 390))
    await A.evaluate("location.hash='#/calm'"); chk(await ready(A), 'เข้าโหมดไม่ได้')
    await A.evaluate("()=>{const s=document.querySelector('#cl-safety');if(s)s.hidden=true}")
    chk(await A.locator('[data-cl="nav"]').is_visible(), 'ไม่เห็นปุ่มสถานที่')
    await A.click('[data-cl="nav"]', force=True); await A.wait_for_timeout(400)
    L = await A.evaluate("()=>[...document.querySelectorAll('[data-nav-go]')].map(b=>({id:b.dataset.navGo,t:b.querySelector('b').textContent,d:b.querySelector('.cl-nav-d').textContent}))")
    ids = [x['id'] for x in L]
    chk(all(k in ids for k in ['tent0', 'tent1', 'tent2', 'cabin0', 'cabin1', 'fall', 'shop', 'seed', 'pier']), f'รายการสถานที่ไม่ครบ {ids}')
    chk(all(x['d'].endswith('ม.') for x in L), f'ไม่มีระยะ {L[:2]}')
    box = await A.evaluate("()=>{const r=document.querySelector('#cl-nav').getBoundingClientRect();return {l:r.left,r:r.right,t:r.top,b:r.bottom,w:innerWidth,h:innerHeight}}")
    chk(box['l'] >= 0 and box['r'] <= box['w'] + 1, f'แผงล้นจอ {box}')
    await A.screenshot(path=f'{OUT}/nav_list_{w}.png')
    await A.evaluate("()=>EQCalmNav.close()")
    # บ้านพัก: เดินอัตโนมัติจากจุดเกิดจนเข้าไปข้างใน
    st, t = await walk_to(A, 'cabin0')
    chk(st and st['inside'], f'นำทางไปบ้านพักแล้วไม่ได้เข้าไปข้างใน {st} ({t} วิ)')
    print(f'[{w}] บ้านพัก {t} วิ', flush=True)
    await A.wait_for_timeout(1200); await A.screenshot(path=f'{OUT}/nav_cabin_{w}.png')
    q = await A.evaluate("()=>EQCalm._S.world.seats.find(x=>x.id==='h0a')")
    lb = await A.evaluate("()=>{const b=document.querySelector('#cl-act');return b&&!b.hidden?b.textContent.trim():''}")
    chk('โซฟา' in lb, f'ถึงแล้วไม่มีปุ่มนั่งโซฟา ({lb!r})')
    await A.click('#cl-act', force=True)
    try:
        await A.wait_for_function("()=>{const m=EQCalm._S.players.get(EQCalm._S.me);return m&&m.pose&&/^h0/.test(m.pose.at)}", timeout=8000); sat = True
    except Exception: sat = False
    chk(sat, 'เซิร์ฟเวอร์ไม่ยอมให้นั่งโซฟา (ตำแหน่งบนเซิร์ฟเวอร์ไม่อยู่ในบ้าน)')
    if w == 1280:   # ผู้เล่นอีกคนนำทางเข้าบ้านหลังเดียวกัน → เห็นกันในโหมดข้างใน · คนข้างนอกไม่โผล่ในห้อง
        B, ub, eb = await ns['login'](b, 1280, 'nw%d' % random.randint(1, 9999999))
        await B.evaluate("location.hash='#/calm'"); await ready(B)
        st_b, tb = await walk_to(B, 'cabin0')
        seen = None
        for _ in range(20):
            seen = await A.evaluate("(u)=>{const S=EQCalm._S;const p=S.players.get(u);if(!p||!p.obj)return null;return {mask:(p.obj.layers.mask&S.g3.camera.layers.mask)!==0,inside:!!S.g3.insideNow()}}", ub)
            if seen and seen['mask']: break
            await A.wait_for_timeout(500)
        chk(st_b and st_b['inside'] and seen and seen['mask'], f'ผู้เล่นสองคนในบ้านหลังเดียวกันไม่เห็นกัน {st_b} {seen}')
        await A.screenshot(path=f'{OUT}/nav_cabin_2p_{w}.png')
        chk(not eb, f'JS error (ผู้เล่น B) {eb[:2]}')
        await B.context.close()
    # เต็นท์: จากในบ้าน (ไกลสุดอีกฝั่งแมป) → เต็นท์สีส้ม
    st, t = await walk_to(A, 'tent0', 200)
    chk(st and st['inside'], f'นำทางไปเต็นท์แล้วไม่ได้เข้าไปข้างใน {st} ({t} วิ)')
    print(f'[{w}] เต็นท์ {t} วิ', flush=True)
    await A.wait_for_timeout(1200); await A.screenshot(path=f'{OUT}/nav_tent_{w}.png')
    lb = await A.evaluate("()=>{const b=document.querySelector('#cl-act');return b&&!b.hidden?b.textContent.trim():''}")
    chk('นั่ง' in lb, f'ถึงแล้วไม่มีปุ่มนั่งในเต็นท์ ({lb!r})')
    await A.click('#cl-act', force=True)
    try:
        await A.wait_for_function("()=>{const m=EQCalm._S.players.get(EQCalm._S.me);return m&&m.pose&&/^t0/.test(m.pose.at)}", timeout=8000); sat = True
    except Exception: sat = False
    chk(sat, 'นั่งเบาะในเต็นท์ไม่ได้หลังนำทาง')
    # กำลังเล่นไพ่ในเต็นท์ → นำทางต้องไม่ขัดจังหวะ (แจ้งเตือน) · ลุกขึ้นแล้วค่อยเดิน
    await A.evaluate("()=>EQCalmNav.open()"); await A.wait_for_timeout(300)
    await A.click('[data-nav-go="fall"]', force=True); await A.wait_for_timeout(800)
    busy = await A.evaluate("()=>!!EQCalm._S.mgOpen")
    if busy: chk(not await A.evaluate("()=>EQCalmNav._N.walk"), 'เดินอัตโนมัติขัดจังหวะมินิเกม')
    for _ in range(3):
        st2 = await A.evaluate("()=>{const m=EQCalm._S.players.get(EQCalm._S.me);return {pose:!!m.pose,mg:!!EQCalm._S.mgOpen}}")
        if not st2['pose'] and not st2['mg']: break
        await A.click('#cl-stop', force=True); await A.wait_for_timeout(1200)
    # กด W ระหว่างเดินอัตโนมัติ = หยุด · ลูกศรหมุนตามกล้อง
    await A.evaluate("()=>EQCalmNav.open()"); await A.wait_for_timeout(300)
    await A.click('[data-nav-go="fall"]', force=True); await A.wait_for_timeout(2500)
    wk = await A.evaluate("()=>{const m=EQCalm._S.players.get(EQCalm._S.me);return {walk:EQCalmNav._N.walk,target:!!EQCalmNav._N.target,pose:m.pose,mg:!!EQCalm._S.mgOpen,quiz:!!EQCalm._S.quiz,lan:!!EQCalm._S.lanUI,toast:[...document.querySelectorAll('.toast')].map(t=>t.textContent).join('|')}}")
    chk(wk['walk'], f'ไม่เริ่มเดินอัตโนมัติ {wk}')
    chk(await A.locator('#cl-navhud').is_visible(), 'ไม่มีแถบลูกศร')
    await A.screenshot(path=f'{OUT}/nav_hud_{w}.png')
    if w != 390:
        await A.focus('#cl-stage'); await A.keyboard.down('KeyW'); await A.wait_for_timeout(300); await A.keyboard.up('KeyW'); await A.wait_for_timeout(300)
        chk(not await A.evaluate("()=>EQCalmNav._N.walk") and await A.evaluate("()=>!!EQCalmNav._N.target"), 'กด W แล้วไม่หยุดเดินอัตโนมัติ (หรือลูกศรหายไปด้วย)')
    else:
        await A.click('[data-nav="pause"]', force=True); await A.wait_for_timeout(300)
        chk(not await A.evaluate("()=>EQCalmNav._N.walk"), 'กดหยุดแล้วไม่หยุด')
    a0 = await A.evaluate("()=>document.querySelector('.cl-navhud-ar').style.transform")
    await A.evaluate("()=>{EQCalm._S.g3.cam.yaw+=1.2}"); await A.wait_for_timeout(500)
    a1 = await A.evaluate("()=>document.querySelector('.cl-navhud-ar').style.transform")
    chk(a0 != a1 and 'rotate' in a1, f'ลูกศรไม่หมุนตามกล้อง {a0} {a1}')
    await A.click('[data-nav="end"]', force=True); await A.wait_for_timeout(300)
    chk(await A.locator('#cl-navhud').count() == 0, 'เลิกนำทางแล้วแถบไม่หาย')
    chk(await A.evaluate("()=>document.documentElement.scrollWidth<=innerWidth+1"), 'ล้นแนวนอน')
    chk(not errs, f'JS error {errs[:2]}')
    await A.context.close()
    return ok, fails


async def main():
    tot, allf = 0, []
    async with async_playwright() as p:
        b = await p.chromium.launch(args=ns['ARGS'])
        for w in [int(x) for x in os.environ.get('CALM_WIDTHS', '390,820,1280,1920').split(',')]:
            try: ok, f = await run(b, w)
            except Exception as e:
                import traceback; traceback.print_exc()
                ok, f = 0, [f'[{w}] ล้มกลางทาง: {str(e).splitlines()[0][:200]}']
            tot += ok; allf += f; print(w, ok, f, flush=True)
        await b.close()
    print(f'{tot}/{tot + len(allf)} ผ่าน')
    for f in allf: print('FAIL', f)

asyncio.run(main())
