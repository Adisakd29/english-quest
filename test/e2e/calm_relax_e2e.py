"""v1.43.0 จุดพักใจ — กิจกรรมผ่อนคลาย (calm-relax.js)
   ปุ่มพักผ่อนเห็นได้ · แผงไม่ล้นจอ · หายใจผ่อนคลายนับจริงและหยุดได้ · ชมดาว: กล้องเงยขึ้นจริงและเลิกได้ (ปุ่ม/ขยับ)
   เสียงธรรมชาติ: สร้าง AudioContext จริง + จำค่า · Reflect & Reset: เก็บใน localStorage เท่านั้น (ไม่มี request ไปเซิร์ฟเวอร์) + ลบได้
   ไม่ล้นแนวนอน · ไม่มี JS error · รัน: CALM_SHOTS=<dir> python3 test/e2e/calm_relax_e2e.py"""
import asyncio, os, random
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ns = {'__file__': os.path.join(HERE, 'calm_lobby_e2e.py')}
exec(open(ns['__file__']).read().replace('asyncio.run(main())', ''), ns)
OUT = os.environ.get('CALM_SHOTS', '/tmp')


async def ready(A):
    for _ in range(120):
        if await A.evaluate("()=>!!(window.EQCalm&&EQCalm._S.open&&EQCalm._S.joined&&EQCalm._S.g3)"): return True
        await A.wait_for_timeout(250)
    return False


async def run(b, w):
    ok, fails = 0, []
    def chk(c, m):
        nonlocal ok
        if c: ok += 1
        else: fails.append(f'[{w}] {m}')
    A, uid, errs = await ns['login'](b, w, 'rx%d' % random.randint(1, 9999999), touch=(w == 390))
    await A.evaluate("()=>{['eq_calm_nature','eq_calm_reflect_note','eq_calm_reflect_learn'].forEach(k=>localStorage.removeItem(k))}")
    await A.evaluate("location.hash='#/calm'"); chk(await ready(A), 'เข้าโหมดไม่ได้')
    btn = A.locator('[data-cl="relax"]')
    chk(await btn.is_visible(), 'ไม่เห็นปุ่มพักผ่อน')
    bb = await btn.bounding_box()
    chk(bb and bb['width'] >= 28 and bb['height'] >= 28, f'ปุ่มเล็กเกินไป {bb}')
    for _ in range(3):
        await btn.click(); await A.wait_for_timeout(500)
        if await A.locator('#cl-relax').is_visible(): break
        print('retry open', await A.evaluate("()=>({root:!!EQCalmRelax._R.root,g3:!!EQCalmRelax._R.g3})"))
    chk(await A.locator('#cl-relax').is_visible(), 'แผงไม่เปิด')
    box = await A.evaluate("()=>{const r=document.querySelector('#cl-relax').getBoundingClientRect();return {l:r.left,r:r.right,t:r.top,b:r.bottom,w:innerWidth,h:innerHeight}}")
    chk(box['l'] >= 0 and box['r'] <= box['w'] + 1 and box['t'] >= 0, f'แผงล้นจอ {box}')
    chk(await A.locator('#cl-relax .cl-rx-item').count() == 4, 'ตัวเลือกไม่ครบ 4')
    await A.screenshot(path=f'{OUT}/relax_{w}_panel.png')
    # หายใจ
    await A.click('[data-rx="breath"]', force=True); await A.wait_for_timeout(1500)
    t1 = await A.evaluate("()=>{const o=document.querySelector('.cl-breath');return o?{t:o.querySelector('.cl-breath-t').textContent,n:o.querySelector('.cl-breath-n').textContent}:null}")
    chk(bool(t1) and 'หายใจเข้า' in t1['t'] and 'Breathe in' in t1['t'] and 'รอบ 1/5' in t1['n'], f'หายใจไม่เริ่ม {t1}')
    await A.wait_for_timeout(4200)
    t2 = await A.evaluate("()=>document.querySelector('.cl-breath-t').textContent")
    chk('ค้างไว้' in t2 or 'หายใจออก' in t2, f'ไม่เปลี่ยนจังหวะ {t2}')
    await A.screenshot(path=f'{OUT}/relax_{w}_breath.png')
    await A.click('[data-rx="breath-x"]', force=True); await A.wait_for_timeout(300)
    chk(await A.locator('.cl-breath').count() == 0, 'หยุดหายใจไม่ได้')
    # ชมดาว
    p0 = await A.evaluate("()=>{const c=EQCalm._S.g3.camera;const v=new EQCalm._S.g3.T.Vector3();c.getWorldDirection(v);return v.y}")
    await A.evaluate('()=>EQCalmRelax.open()'); await A.wait_for_timeout(300)
    await A.click('[data-rx="gaze"]', force=True); await A.wait_for_timeout(3500)
    p1 = await A.evaluate("()=>{const c=EQCalm._S.g3.camera;const v=new EQCalm._S.g3.T.Vector3();c.getWorldDirection(v);return v.y}")
    chk(p1 > 0.2 and p0 < 0, f'กล้องไม่เงยขึ้น {p0:.2f} → {p1:.2f}')
    chk(await A.locator('#cl-gaze-x').is_visible(), 'ไม่มีปุ่มเลิกชมดาว')
    await A.evaluate('()=>{EQCalm._S.dayAt=1e15;EQCalm._S.g3.setDayTime(22)}'); await A.wait_for_timeout(600)   # ภาพกลางคืน (เวลาจริงจะกลับเองตามรอบ)
    await A.screenshot(path=f'{OUT}/relax_{w}_stars.png')
    await A.evaluate('()=>{EQCalm._S.dayAt=0}')
    await A.click('#cl-gaze-x', force=True); await A.wait_for_timeout(3500)
    p2 = await A.evaluate("()=>{const c=EQCalm._S.g3.camera;const v=new EQCalm._S.g3.T.Vector3();c.getWorldDirection(v);return v.y}")
    chk(p2 < 0 and await A.locator('#cl-gaze-x').count() == 0, f'เลิกชมดาวไม่ได้ {p2:.2f}')
    if w != 390:
        await A.evaluate('()=>EQCalmRelax.open()'); await A.wait_for_timeout(300)
        await A.click('[data-rx="gaze"]', force=True); await A.wait_for_timeout(500)
        await A.keyboard.down('KeyW'); await A.wait_for_timeout(200); await A.keyboard.up('KeyW'); await A.wait_for_timeout(300)
        chk(not await A.evaluate("()=>EQCalm._S.g3.gazing()"), 'ขยับแล้วไม่เลิกชมดาว')
    # เสียงธรรมชาติ
    await A.evaluate('()=>EQCalmRelax.open()'); await A.wait_for_timeout(300)
    await A.click('[data-rx="nature"]', force=True); await A.wait_for_timeout(600)
    na = await A.evaluate("()=>{const a=EQCalmRelax._R.audio;return {on:!!(a&&a.on),st:a&&a.ctx.state,ls:localStorage.getItem('eq_calm_nature'),sw:document.querySelector('[data-rx=\"nature\"]').getAttribute('aria-checked'),vol:!document.querySelector('.cl-rx-vol').hidden}}")
    chk(na['on'] and na['ls'] == 'on' and na['sw'] == 'true' and na['vol'], f'เปิดเสียงไม่ได้ {na}')
    await A.click('[data-rx="nature"]', force=True); await A.wait_for_timeout(300)
    nb = await A.evaluate("()=>({on:!!(EQCalmRelax._R.audio&&EQCalmRelax._R.audio.on),ls:localStorage.getItem('eq_calm_nature')})")
    chk(not nb['on'] and nb['ls'] is None, f'ปิดเสียงไม่ได้ {nb}')
    # Reflect & Reset — ห้ามมี request ไปเซิร์ฟเวอร์
    reqs = []
    A.on('request', lambda r: reqs.append(r.url) if r.method != 'GET' else None)
    await A.click('[data-rx="reflect"]', force=True); await A.wait_for_timeout(300)
    chk(await A.locator('[data-rx-note]').count() == 6, 'ประโยคไม่ครบ 6')
    await A.click('[data-rx-note="1"]', force=True); await A.wait_for_timeout(200)
    await A.fill('#cl-rx-learn', 'I want to <b>speak</b> English every day.')
    await A.click('[data-rx="learn-save"]', force=True); await A.wait_for_timeout(300)
    st = await A.evaluate("()=>({n:localStorage.getItem('eq_calm_reflect_note'),l:localStorage.getItem('eq_calm_reflect_learn'),on:document.querySelector('[data-rx-note=\"1\"]').getAttribute('aria-checked')})")
    chk(st['n'] == '1' and st['on'] == 'true' and 'speak' in (st['l'] or ''), f'บันทึกไม่ได้ {st}')
    await A.screenshot(path=f'{OUT}/relax_{w}_reflect.png')
    await A.click('[data-rx="back"]', force=True); await A.wait_for_timeout(200)
    await A.click('[data-rx="reflect"]', force=True); await A.wait_for_timeout(200)
    chk(await A.evaluate("()=>document.querySelector('#cl-rx-learn').value.includes('<b>speak</b>')&&!document.querySelector('#cl-relax b b')"), 'ข้อความไม่ถูก escape / ไม่จำ')
    await A.click('[data-rx="reflect-clear"]', force=True); await A.wait_for_timeout(200)
    st2 = await A.evaluate("()=>[localStorage.getItem('eq_calm_reflect_note'),localStorage.getItem('eq_calm_reflect_learn')]")
    chk(st2 == [None, None], f'ลบไม่ได้ {st2}')
    calm_posts = [u for u in reqs if '/api/' in u and ('calm' in u or 'reflect' in u)]
    chk(not calm_posts, f'มี request ส่งออก {calm_posts}')
    await A.wait_for_timeout(3500)   # รอ toast หาย (บนจอแคบ toast ทับหัวแผง)
    await A.click('[data-rx="back"]'); await A.wait_for_timeout(200); await A.click('[data-rx="close"]'); await A.wait_for_timeout(200)
    chk(not await A.locator('#cl-relax').is_visible(), 'ปิดแผงไม่ได้')
    ov = await A.evaluate("()=>document.documentElement.scrollWidth<=innerWidth+1")
    chk(ov, 'ล้นแนวนอน')
    # ออกจากโหมด = หยุดทุกอย่าง
    await A.evaluate("location.hash='#/home'"); await A.wait_for_timeout(600)
    chk(await A.evaluate("()=>!(EQCalmRelax._R.audio&&EQCalmRelax._R.audio.on)&&!EQCalmRelax._R.gaze&&!EQCalmRelax._R.breath"), 'ออกแล้วยังทำงานค้าง')
    chk(not errs, f'JS error {errs[:2]}')
    await A.context.close()
    return ok, fails


async def main():
    tot, allf = 0, []
    async with async_playwright() as p:
        b = await p.chromium.launch(args=ns['ARGS'] + ['--autoplay-policy=no-user-gesture-required'])
        for w in [int(x) for x in os.environ.get('CALM_WIDTHS', '390,820,1280,1920').split(',')]:
            ok, f = await run(b, w); tot += ok; allf += f
            print(w, ok, f, flush=True)
        await b.close()
    print('PASS', tot, 'FAIL', len(allf))
    for f in allf: print(' -', f)

asyncio.run(main())
