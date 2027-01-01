"""v1.41.1 จุดพักใจ — ตกปลาซ้ำจนเจอคำถามครบ 4 แบบ (เลือกความหมาย · เลือกคำอังกฤษ · เติมคำ · จับคู่) ในเบราว์เซอร์จริง
   ตอบถูกผ่านปุ่มจริงทุกข้อ (หาคำตอบจากคลัง Oxford แบบคนรู้ศัพท์) · ตรวจ EXP เลเวลหลักตามแบบ · การ์ดปลา + ภาพ
   ใช้ฟังก์ชันจาก calm_lobby_e2e.py · รัน: python3 test/e2e/calm_fish_quiz_e2e.py (เซิร์ฟเวอร์ dev ที่ :3100)"""
import asyncio, os, random
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ns = {'__file__': os.path.join(HERE, 'calm_lobby_e2e.py')}
exec(open(ns['__file__']).read().replace('asyncio.run(main())', ''), ns)
OUT = os.environ.get('CALM_SHOTS', '/tmp')
WANT = {'en2th': 0, 'th2en': 0, 'spell': 1, 'match': 2}


async def run(b, w, touch):
    ok, fails = 0, []
    def chk(c, m):
        nonlocal ok
        if c: ok += 1
        else: fails.append(m)
    A, ida, errs = await ns['login'](b, w, 'fq%d' % random.randint(1, 9999999), touch=touch)
    await A.evaluate("location.hash='#/calm'")
    for _ in range(60):
        if await A.evaluate("()=>!!(window.EQCalm&&EQCalm._S.joined&&EQCalm._S.world)"): break
        await A.wait_for_timeout(250)
    await A.evaluate("()=>{const o=EQCalm.onMessage;EQCalm.onMessage=(m)=>{o(m);if(m.type==='calm:bite'){window.__bite=1;document.querySelector('#cl-act').click()}}}")
    await A.evaluate("()=>{const S=EQCalm._S;const q=S.world.spots.find(s=>s.id==='s3');const me_=S.players.get(S.me);me_.x=q.x;me_.y=q.y;me_.vx=0;me_.vz=0;S.rest=false}")
    await A.wait_for_timeout(9000)   # เดินอัตโนมัติถูกถอดออก (แตะไม่เดิน) → วางตัวละครแล้วรอเซิร์ฟเวอร์เดินตามทัน
    for _ in range(150):
        if await A.locator('#cl-act[data-mode="fish"]').is_visible(): break
        await A.wait_for_timeout(200)
    seen = set()
    for attempt in range(14):
        if seen >= set(WANT): break
        await A.evaluate("()=>{window.__bite=0}")
        for _ in range(60):
            if await A.locator('#cl-act[data-mode="fish"]').is_visible(): break
            await A.wait_for_timeout(200)
        await A.click('#cl-act')
        qz = None
        for _ in range(80):
            qz = await A.evaluate("()=>EQCalm._S.quiz&&!EQCalm._S.quiz.sent?EQCalm._S.quiz.q:null")
            if qz: break
            await A.wait_for_timeout(200)
        if not qz: chk(False, f'[{w}] รอบ {attempt}: ไม่ได้โจทย์'); continue
        k = qz['kind']
        if k in seen and attempt < 12:   # แบบที่เคยตอบแล้ว: ตอบถูกเร็ว ๆ แล้วตกใหม่
            await A.wait_for_timeout(700); await ns['answer'](A, qz, True); await A.wait_for_timeout(1800); continue
        seen.add(k)
        await A.screenshot(path=f'{OUT}/quiz_{k}_{w}.png')
        e0 = await A.evaluate("async()=>(await EQApp.api('/auth/me')).user.exp")
        await A.wait_for_timeout(700)
        await ns['answer'](A, qz, True)
        if k == 'spell': await A.wait_for_timeout(250); await A.screenshot(path=f'{OUT}/quiz_{k}_filled_{w}.png')
        cat = None
        for _ in range(25):
            cat = await A.evaluate("()=>{const c=document.querySelector('#cl-catch');return c.hidden?null:c.textContent}")
            if cat: break
            await A.wait_for_timeout(200)
        chk(cat and 'EXP เลเวลหลัก' in cat, f'[{w}] {k}: ตอบถูกแต่ไม่ได้ปลา/EXP {cat}')
        e1 = await A.evaluate("async()=>(await EQApp.api('/auth/me')).user.exp")
        chk(e1 - e0 == 3 + WANT[k], f'[{w}] {k}: EXP หลัก {e0}->{e1} (ควร +{3 + WANT[k]})')
        await A.screenshot(path=f'{OUT}/quiz_{k}_done_{w}.png')
        await A.wait_for_timeout(1800)
    chk(seen >= set(WANT), f'[{w}] เจอไม่ครบ 4 แบบ: {sorted(seen)}')
    chk(not errs, f'[{w}] JS error {errs[:2]}')
    await A.context.close()
    return ok, fails, seen


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=ns['ARGS'])
        tot, allf = 0, []
        for w, t in ((390, True), (1280, False)):
            o, f, seen = await run(b, w, t)
            tot += o; allf += f
            print(f'[{w}] แบบที่ทดสอบ: {sorted(seen)}')
        await b.close()
    print(f'{tot}/{tot + len(allf)} ผ่าน'); [print('FAIL', f) for f in allf]

asyncio.run(main())
