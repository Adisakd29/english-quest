"""v1.41.5 (แพตช์เดิม) ตั้งค่ากราฟิกแบบ Roblox ในจุดพักใจ
   ปุ่มเปิดแผง · ค่าเริ่ม = อัตโนมัติ (แถบกดไม่ได้) · ด้วยตัวเอง: กดแถบ/−/+ แล้วฉากเปลี่ยนจริง (ความละเอียด · เงา · หญ้า · เฟรมเรตวัดจริง)
   จำค่าหลังโหลดหน้าใหม่ · สถิติ FPS · อัตโนมัติลดระดับเองเมื่อเครื่องช้า (เครื่องทดสอบไม่มี GPU = ช้าจริง) · ไม่ล้นจอ · ไม่มี JS error
   รัน: CALM_SHOTS=<dir> python3 test/e2e/calm_gfx_e2e.py"""
import asyncio, os, random
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ns = {'__file__': os.path.join(HERE, 'calm_lobby_e2e.py')}
exec(open(ns['__file__']).read().replace('asyncio.run(main())', ''), ns)
OUT = os.environ.get('CALM_SHOTS', '/tmp')
ST = "()=>{const g=EQCalm._S.g3;return {q:EQCalm._S.qNow,gq:g.getQuality(),pr:g.renderer.getPixelRatio(),sh:g.renderer.shadowMap.enabled,soft:g.renderer.shadowMap.type,grass:g.scene.children.filter(o=>o.isInstancedMesh&&o.geometry.attributes.position.count===7&&o.geometry.index.count===15).reduce((a,o)=>a+o.count,0),mode:EQCalm._S.gfx.mode}}"


async def ready(A):
    for _ in range(100):
        if await A.evaluate("()=>!!(window.EQCalm&&EQCalm._S.open&&EQCalm._S.joined&&EQCalm._S.g3)"): return True
        await A.wait_for_timeout(250)
    return False


async def run(b, w):
    ok, fails = 0, []
    def chk(c, m):
        nonlocal ok
        if c: ok += 1
        else: fails.append(f'[{w}] {m}')
    A, uid, errs = await ns['login'](b, w, 'gx%d' % random.randint(1, 9999999), touch=(w == 390))
    await A.evaluate("()=>{try{localStorage.removeItem('eq_calm_gfx')}catch(_){}}")
    await A.evaluate("location.hash='#/calm'"); chk(await ready(A), 'เข้าโหมดไม่ได้')
    st0 = await A.evaluate(ST)
    chk(st0['mode'] == 'auto' and st0['q'] == st0['gq'], f'ค่าเริ่มไม่ใช่อัตโนมัติ {st0}')
    chk(st0['q'] == (4 if w == 390 else 7) or st0['q'] < (4 if w == 390 else 7), f'ระดับเริ่ม {st0}')
    # ปุ่ม + แผง
    chk(await A.locator('[data-cl="gfx"]').first.is_visible(), 'ไม่เห็นปุ่มตั้งค่ากราฟิก')
    title_ok = await A.evaluate("()=>{const b=document.querySelector('.cl-title b');return b.scrollHeight<=b.clientHeight+2}")
    chk(title_ok, 'ชื่อโหมดตกบรรทัด')
    await A.click('.cl-top [data-cl="gfx"]', force=True); await A.wait_for_timeout(400)
    chk(await A.locator('#cl-gfx').is_visible(), 'แผงไม่เปิด')
    # v1.41.5 (แพตช์เดิม) เมนูเปิดที่แท็บผู้ใช้ก่อน (แบบ Roblox) → ไปแท็บการตั้งค่า
    chk(await A.evaluate("()=>document.querySelector('[data-cl-mtab=\"users\"]').getAttribute('aria-selected')==='true'&&document.querySelectorAll('.cl-user').length>=1"), 'เมนูไม่เปิดที่แท็บผู้ใช้')
    await A.click('[data-cl-mtab="settings"]', force=True); await A.wait_for_timeout(300)
    chk(await A.locator('[data-cl-gfxseg]').count() == 10, 'แถบไม่ครบ 10 ช่อง')
    chk(await A.evaluate("()=>[...document.querySelectorAll('[data-cl-gfxseg]')].every(b=>b.disabled)"), 'อัตโนมัติแต่แถบกดได้')
    box = await A.evaluate("()=>{const r=document.querySelector('#cl-gfx').getBoundingClientRect();return {l:r.left,r:r.right,t:r.top,b:r.bottom,w:innerWidth,h:innerHeight}}")
    chk(box['l'] >= 0 and box['r'] <= box['w'] + 1 and box['b'] <= box['h'] + 1, f'แผงล้นจอ {box}')
    await A.screenshot(path=f'{OUT}/gfx_{w}_auto.png')
    # ด้วยตัวเอง → ระดับ 2 (ต่ำ)
    await A.click('[data-cl-gfxmode="manual"]', force=True); await A.wait_for_timeout(300)
    await A.click('[data-cl-gfxseg="2"]', force=True); await A.wait_for_timeout(600)
    lo = await A.evaluate(ST)
    chk(lo['q'] == 2 and lo['gq'] == 2 and not lo['sh'] and lo['pr'] <= 0.66, f'ระดับ 2 ไม่ได้ผล {lo}')
    # เฟรมเรตจริงที่ระดับ 2 (เพดาน 24 · ขยับเมาส์ตลอดให้ไม่นับว่ายืนนิ่ง)
    await A.evaluate("()=>{window.__fc=0;const f=()=>{window.__fc++;window.__raf=requestAnimationFrame(f)};f();window.__d0=EQCalm._S.lastDraw;window.__dn=0;const o=EQCalm._S;window.__iv=setInterval(()=>{o.activeAt=performance.now()},100)}")
    d0 = await A.evaluate("()=>{window.__draws=0;const S=EQCalm._S;let last=S.lastDraw;window.__mon=setInterval(()=>{if(S.lastDraw!==last){window.__draws++;last=S.lastDraw}},4);return 0}")
    await A.wait_for_timeout(2000)
    draws = await A.evaluate("()=>{clearInterval(window.__mon);clearInterval(window.__iv);cancelAnimationFrame(window.__raf);return window.__draws}")
    chk(draws <= 2 * 24 + 4, f'ระดับ 2 วาด {draws} ครั้ง/2 วิ (เพดาน 24/วิ)')
    # ปุ่ม + → ระดับ 3 · แถบช่อง 10 → สูงสุด
    await A.click('[data-cl-gfxq="1"]', force=True); await A.wait_for_timeout(400)
    chk((await A.evaluate(ST))['q'] == 3, 'ปุ่ม + ไม่เพิ่มระดับ')
    await A.click('[data-cl-gfxseg="10"]', force=True); await A.wait_for_timeout(800)
    hi = await A.evaluate(ST)
    chk(hi['q'] == 10 and hi['sh'] and hi['grass'] > lo['grass'] * 4 and hi['pr'] >= lo['pr'], f'ระดับ 10 ไม่ได้ผล {hi} vs {lo}')
    # สถิติ FPS
    await A.click('[data-cl-gfxstats="1"]', force=True); await A.wait_for_timeout(1600)
    stt = await A.evaluate("()=>{const e=document.querySelector('#cl-stats');return e.hidden?null:e.textContent}")
    chk(bool(stt) and 'FPS' in stt and 'คุณภาพ 10' in stt, f'สถิติ {stt}')
    await A.click('[data-cl-gfxseg="5"]', force=True); await A.wait_for_timeout(600)
    await A.screenshot(path=f'{OUT}/gfx_{w}_manual.png')
    # อัตราเฟรมสูงสุด: ค่าเริ่มต้น / 30 / 60 / 120 (จำค่า)
    chk(await A.locator('[data-cl-gfxfps]').count() == 4, 'ตัวเลือกอัตราเฟรมไม่ครบ 4')
    await A.click('[data-cl-gfxfps="120"]', force=True); await A.wait_for_timeout(300)
    chk(await A.evaluate("()=>EQCalm._S.gfx.fps===120&&document.querySelector('[data-cl-gfxfps=\"120\"]').classList.contains('on')"), 'เลือก 120 ไม่ได้')
    await A.click('[data-cl-gfxfps="60"]', force=True); await A.wait_for_timeout(300)
    chk(await A.evaluate("()=>EQCalm._S.gfx.fps===60"), 'เลือก 60 ไม่ได้')
    # จำค่าหลังโหลดใหม่
    await A.reload(); await A.wait_for_timeout(800)
    await A.evaluate("location.hash='#/calm'"); await ready(A); await A.wait_for_timeout(800)
    rl = await A.evaluate(ST)
    chk(rl['mode'] == 'manual' and rl['q'] == 5 and rl['gq'] == 5, f'โหลดใหม่แล้วไม่จำค่า {rl}')
    chk(await A.evaluate("()=>EQCalm._S.gfx.fps===60"), 'โหลดใหม่แล้วไม่จำอัตราเฟรม')
    chk(await A.evaluate("()=>!document.querySelector('#cl-stats').hidden"), 'โหลดใหม่แล้วสถิติหาย')
    # อัตโนมัติ: เครื่องทดสอบไม่มี GPU (ช้าจริง) → ต้องลดระดับเอง
    await A.click('.cl-top [data-cl="gfx"]', force=True); await A.wait_for_timeout(300)
    await A.click('[data-cl-mtab="settings"]', force=True); await A.wait_for_timeout(300)
    await A.click('[data-cl-gfxfps="auto"]', force=True); await A.wait_for_timeout(200)
    await A.click('[data-cl-gfxmode="auto"]', force=True)
    await A.evaluate("()=>{window.__iv2=setInterval(()=>{EQCalm._S.activeAt=performance.now()},100)}")
    q0 = (await A.evaluate(ST))['q']; qs = [q0]
    for _ in range(14):
        await A.wait_for_timeout(1500); qs.append((await A.evaluate(ST))['q'])
    await A.evaluate("()=>clearInterval(window.__iv2)")
    chk(min(qs) < q0 or q0 == 1, f'อัตโนมัติไม่ลดระดับเมื่อเครื่องช้า {qs}')
    print(f'[{w}] อัตโนมัติ: {qs}')
    # v1.42.0 (แพตช์เดิม) จำระดับที่อัตโนมัติเรียนได้ (เฉพาะเครื่องนี้) → โหลดใหม่เริ่มที่ระดับนั้น ไม่กลับไปเริ่มใหม่
    qa = await A.evaluate("()=>JSON.parse(localStorage.getItem('eq_calm_gfx')||'{}').qa")
    qn = (await A.evaluate(ST))['q']
    chk(qa == qn, f'อัตโนมัติไม่จำระดับที่เรียนได้ (บันทึก {qa} · ตอนนี้ {qn})')
    await A.reload(); await A.wait_for_load_state('load'); await A.wait_for_timeout(2500)
    await A.evaluate("location.hash='#/calm'"); await ready(A); await A.wait_for_timeout(500)
    ra = await A.evaluate(ST)
    chk(ra['mode'] == 'auto' and ra['gq'] == ra['q'] and abs(ra['q'] - qa) <= 1, f'โหลดใหม่แล้วไม่เริ่มที่ระดับที่จำไว้ ({qa}) {ra}')
    await A.click('.cl-top [data-cl="gfx"]', force=True); await A.wait_for_timeout(400)   # แผงปิดไปตอนโหลดใหม่ → เปิดกลับให้ส่วนถัดไป
    # แท็บผู้ใช้: อีกคนเข้าห้อง → เห็นชื่อ + ภาพตัวละครจริง · แตะ = การ์ดผู้เล่น
    B, ub, eb = await ns['login'](b, 1280, 'gy%d' % random.randint(1, 9999999))
    await B.evaluate("location.hash='#/calm'"); await ready(B)
    await A.click('[data-cl-mtab="users"]', force=True)
    got = None
    for _ in range(60):
        got = await A.evaluate("(u)=>{const c=document.querySelector('[data-cl-user=\"'+u+'\"]');if(!c)return null;const i=c.querySelector('img');return {n:document.querySelectorAll('.cl-user').length,img:i.complete&&i.naturalWidth>0,real:i.src.startsWith('data:image/png')||i.src.startsWith('data:image/webp'),name:c.querySelector('b').textContent}}", ub)
        if got and got['real'] and got['img']: break
        await A.wait_for_timeout(500)
    chk(bool(got) and got['n'] >= 2 and got['img'], f'แท็บผู้ใช้ไม่เห็นอีกคน {got}')
    chk(bool(got) and got['real'], f'แท็บผู้ใช้ไม่ใช่ภาพตัวละครจริง {got}')
    # เต็มตัว: ภาพตัดขอบแล้ว (สูงกว่ากว้าง · เล็กกว่าเฟรมดิบ) และไม่ถูกขยายจนหัว/เท้าล้นกรอบ
    fb = None
    for _ in range(20):
        fb = await A.evaluate("(u)=>{const c=document.querySelector('[data-cl-user=\"'+u+'\"]');const i=c&&c.querySelector('img');if(!i)return null;const r=i.getBoundingClientRect(),f=i.parentElement.getBoundingClientRect();return {w:i.naturalWidth,h:i.naturalHeight,raw:EQCalm._S.players.get(u).frames[0]===i.src,tf:getComputedStyle(i).transform,inside:r.top>=f.top-1&&r.bottom<=f.bottom+1}}", ub)
        if fb and not fb['raw'] and fb['inside']: break
        await A.wait_for_timeout(300)
    chk(bool(fb) and not fb['raw'] and fb['h'] > fb['w'] * 1.3 and fb['tf'] in ('none', 'matrix(1, 0, 0, 1, 0, 0)') and fb['inside'], f'ภาพผู้ใช้ไม่เต็มตัว {fb}')
    await A.screenshot(path=f'{OUT}/menu_{w}_users.png')
    await A.click(f'[data-cl-user="{ub}"]', force=True); await A.wait_for_timeout(500)
    card = await A.evaluate("()=>{const c=document.querySelector('#cl-card');return c.hidden?null:c.innerText}")
    chk(bool(card) and 'รายงาน' in card or bool(card) and 'บล็อก' in card, f'แตะผู้เล่นแล้วไม่มีการ์ด {card}')
    chk(not await A.evaluate("(e)=>document.body.innerText.includes('@')", None), 'มีอีเมลโผล่ในหน้า')
    await B.context.close()
    ov = await A.evaluate("()=>document.documentElement.scrollWidth<=innerWidth+1")
    chk(ov, 'ล้นแนวนอน')
    chk(not errs, f'JS error {errs[:2]}')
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
