"""v1.41.5 บัค "ออกจากโหมดแล้วเข้าใหม่ / พับแอป แล้วตอบคำถามไม่ได้"
   แต่ละช่วง: ตกปลา → ได้โจทย์ → ตอบถูกผ่านปุ่มจริง → ต้องได้ปลา (การ์ดผล) ทุกครั้ง · และกด 1 ครั้ง = ทำงาน 1 ครั้ง
   ช่วง: (1) เข้าครั้งแรก (2) ออกไปหน้าเล่นแล้วเข้าใหม่ 2 รอบ (3) พับแอป (หน้าซ่อน + การเชื่อมต่อหลุดแล้วต่อใหม่)
   รัน: CALM_WIDTHS=390,1280 python3 test/e2e/calm_reenter_e2e.py"""
import asyncio, os, random
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ns = {'__file__': os.path.join(HERE, 'calm_lobby_e2e.py')}
exec(open(ns['__file__']).read().replace('asyncio.run(main())', ''), ns)

# socket ผี (แบบ iOS พับแอป): หน้าเว็บยังเห็น OPEN แต่ส่งไม่ออก รับไม่เข้า · ทำเฉพาะ socket ที่ถูกทำเครื่องหมาย __z (socket ใหม่หลังต่อใหม่ใช้ได้ปกติ)
WRAP_WS = """(()=>{const W=window.WebSocket;window.__ws=[];window.WebSocket=function(u,p){const s=p?new W(u,p):new W(u);window.__ws.push(s);
  const send=s.send.bind(s);s.send=(d)=>{if(s.__z)return;return send(d)};s.addEventListener('message',(e)=>{if(s.__z)e.stopImmediatePropagation()});return s};
  window.WebSocket.prototype=W.prototype;Object.assign(window.WebSocket,{CONNECTING:0,OPEN:1,CLOSING:2,CLOSED:3})})()"""


async def ready(A):
    for _ in range(100):
        if await A.evaluate("()=>!!(window.EQCalm&&EQCalm._S.open&&EQCalm._S.joined&&EQCalm._S.world&&EQCalm._S.g3)"): return True
        await A.wait_for_timeout(250)
    return False


async def to_spot(A):
    await A.evaluate("()=>{const S=EQCalm._S;const q=S.world.spots.find(s=>s.id==='s3');const me_=S.players.get(S.me);me_.x=q.x;me_.y=q.y;me_.vx=0;me_.vz=0;S.rest=false}")
    await A.wait_for_timeout(9000)
    await A.evaluate("()=>{if(window.__hooked===EQCalm.onMessage)return;window.__fr=window.__fr||[];const o=EQCalm.onMessage;EQCalm.onMessage=(m)=>{o(m);if(m.type==='calm:bite')document.querySelector('#cl-act').click();if(m.type==='calm:fishres')window.__fr.push(m)};window.__hooked=EQCalm.onMessage}")


async def fish_and_answer(A, tag, chk, n=4):
    kinds = []
    for attempt in range(n * 3):
        if len(kinds) >= n: break
        for _ in range(60):
            if await A.locator('#cl-act[data-mode="fish"]').is_visible(): break
            await A.wait_for_timeout(200)
        await A.evaluate("()=>{document.querySelector('#cl-catch').hidden=true;document.querySelector('#cl-act').click()}")
        qz = None
        for _ in range(80):
            qz = await A.evaluate("()=>EQCalm._S.quiz&&!EQCalm._S.quiz.sent?EQCalm._S.quiz.q:null")
            if qz: break
            await A.wait_for_timeout(200)
        if not qz: continue
        if not ns['solve'](qz) or (qz['kind'] == 'match' and None in ns['solve'](qz)): await A.wait_for_timeout(20000); continue   # คำที่ไม่มีในพจนานุกรมทดสอบ
        await A.wait_for_timeout(700)
        k = qz['kind']
        sol = ns['solve'](qz)
        if k in ('spell', 'match') and not (k == 'spell' and qz['pattern'].count('_') < 2):   # กด 1 ครั้ง = 1 ผล (คำที่เว้นแค่ตัวเดียว: กดแล้วส่งเลย → ข้าม)
            if k == 'spell':
                await A.click('[data-cl-tile="0"]', force=True); await A.wait_for_timeout(150)
                nfill = await A.evaluate("()=>EQCalm._S.quiz.fill.length"); chk(nfill == 1, f'{tag} เติมคำ: กด 1 ครั้งลง {nfill} ตัว')
                await A.click('[data-cl-undo]', force=True); await A.wait_for_timeout(150)
            else:
                await A.click('[data-cl-ml="0"]', force=True); await A.wait_for_timeout(150)
                sel = await A.evaluate("()=>EQCalm._S.quiz.selL"); chk(sel == 0, f'{tag} จับคู่: กดคำแล้วไม่ถูกเลือก (selL={sel})')
                await A.click('[data-cl-ml="0"]', force=True); await A.wait_for_timeout(150)
        n0 = await A.evaluate("()=>window.__fr.length")
        await ns['answer'](A, qz, True)
        res = None
        for _ in range(30):
            res = await A.evaluate("(n)=>window.__fr.length>n?window.__fr[window.__fr.length-1]:null", n0)
            if res: break
            await A.wait_for_timeout(200)
        # สิ่งที่ผู้ใช้เจอ = กดแล้วไม่มีอะไรเกิดขึ้น → ต้องส่งคำตอบถึงเซิร์ฟเวอร์และได้ผลกลับทุกครั้ง (ถูก/ผิดขึ้นกับพจนานุกรมทดสอบ)
        sent = await A.evaluate("()=>!!(EQCalm._S.quiz===null||EQCalm._S.quiz.sent)")
        chk(bool(res) and res.get('reason') not in ('late', 'early', 'timeout', 'stale'), f'{tag} {k}: กดตอบแล้วไม่ได้ผลจากเซิร์ฟเวอร์ ({res}, sent={sent})')
        if res and not res.get('ok'): print(f'  ({tag} {k}: ตอบผิดตามพจนานุกรมทดสอบ {res.get("reason")})')
        kinds.append(k)
        await A.wait_for_timeout(1500)
    chk(len(kinds) >= 2, f'{tag}: ตอบได้แค่ {len(kinds)} ข้อ')
    return kinds


async def run(b, w):
    ok, fails = 0, []
    def chk(c, m):
        nonlocal ok
        if c: ok += 1
        else: fails.append(f'[{w}] {m}')
    A, uid, errs = await ns['login'](b, w, 're%d' % random.randint(1, 9999999), touch=(w == 390))
    await A.add_init_script(WRAP_WS); await A.reload(); await A.wait_for_timeout(1500)
    seen = []
    await A.evaluate("location.hash='#/calm'"); chk(await ready(A), 'เข้าครั้งแรกไม่ได้')
    await to_spot(A); seen += await fish_and_answer(A, 'เข้าครั้งแรก', chk, 3)
    for i in range(2):
        await A.evaluate("location.hash='#/play'"); await A.wait_for_timeout(1200)
        await A.evaluate("location.hash='#/calm'"); chk(await ready(A), f'เข้าใหม่รอบ {i + 1} ไม่ได้')
        await to_spot(A); seen += await fish_and_answer(A, f'เข้าใหม่รอบ {i + 1}', chk, 3)
    # พับแอปแบบ iOS (กลางโจทย์): หน้าซ่อน → socket กลายเป็นผี (ไม่ปิด ไม่มีเหตุการณ์ใด ๆ) → กลับมา → ต้องรู้ตัวเอง ต่อใหม่ ได้โจทย์เดิมคืน แล้วตอบได้
    for phase in ('พับแอปกลางโจทย์', 'ตอบตอนเน็ตตาย'):
        for _ in range(60):
            if await A.locator('#cl-act[data-mode="fish"]').is_visible(): break
            await A.wait_for_timeout(200)
        await A.evaluate("()=>{document.querySelector('#cl-catch').hidden=true;document.querySelector('#cl-act').click()}")
        qz = None
        for _ in range(80):
            qz = await A.evaluate("()=>EQCalm._S.quiz&&!EQCalm._S.quiz.sent?EQCalm._S.quiz.q:null")
            if qz: break
            await A.wait_for_timeout(200)
        chk(bool(qz), f'{phase}: ไม่ได้โจทย์'); 
        if not qz: continue
        key = qz['key']
        await A.evaluate("()=>{(window.__ws||[]).forEach(s=>{s.__z=true})}")
        if phase == 'พับแอปกลางโจทย์':
            await A.evaluate("()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'))}")
            await A.wait_for_timeout(1500)
            await A.evaluate("()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>false});document.dispatchEvent(new Event('visibilitychange'))}")
        else:
            await A.wait_for_timeout(800); await ns['answer'](A, qz, True)   # ตอบไปแล้วแต่ไม่ถึงเซิร์ฟเวอร์
        back = None
        for _ in range(60):   # ต้องต่อใหม่ + ได้โจทย์เดิมคืน (key เดิม · ยังไม่ส่ง)
            back = await A.evaluate("(k)=>{const q=EQCalm._S.quiz;const fresh=(window.__ws||[]).some(s=>!s.__z&&s.readyState===1);return fresh&&EQApp.rtConnected&&q&&!q.sent&&q.key===k&&!document.querySelector('#cl-quiz').hidden}", key)
            if back: break
            await A.wait_for_timeout(250)
        chk(back, f'{phase}: ไม่ต่อใหม่/ไม่ได้โจทย์เดิมคืน')
        if not back: continue
        await A.wait_for_timeout(700)
        n0 = await A.evaluate("()=>window.__fr.length")
        await ns['answer'](A, qz, True)
        res = None
        for _ in range(30):
            res = await A.evaluate("(n)=>window.__fr.length>n?window.__fr[window.__fr.length-1]:null", n0)
            if res: break
            await A.wait_for_timeout(200)
        chk(bool(res) and res.get('reason') not in ('late', 'early', 'timeout', 'stale'), f'{phase}: ต่อใหม่แล้วตอบไม่ได้ผล ({res})')
        await A.wait_for_timeout(1500)
    seen += await fish_and_answer(A, 'หลังต่อใหม่', chk, 2)
    print(f'[{w}] แบบที่ตอบ: {seen}')
    chk(not errs, f'JS error {errs[:2]}')
    await A.context.close()
    return ok, fails


async def main():
    tot, allf = 0, []
    async with async_playwright() as p:
        b = await p.chromium.launch(args=ns['ARGS'])
        for w in [int(x) for x in os.environ.get('CALM_WIDTHS', '390,1280').split(',')]:
            ok, f = await run(b, w); tot += ok; allf += f
            print(w, ok, f, flush=True)
        await b.close()
    print('PASS', tot, 'FAIL', len(allf))
    for f in allf: print(' -', f)

asyncio.run(main())
