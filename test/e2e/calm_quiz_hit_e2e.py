"""v1.41.4 (แพตช์เดิม) บัค "กดตอบคำถามไม่ได้": ทุกปุ่มคำตอบของ 4 แบบคำถาม ต้องกดโดนจริง (elementFromPoint) ที่ 6 ขนาดจอ รวมมือถือแนวนอน
   รัน: python3 test/e2e/calm_quiz_hit_e2e.py"""
import asyncio, random
from playwright.async_api import async_playwright
import os
HERE = os.path.dirname(os.path.abspath(__file__))
ns={'__file__':os.path.join(HERE,'calm_lobby_e2e.py')}
exec(open(ns['__file__']).read().replace('asyncio.run(main())',''),ns)
HIT="""()=>{const out=[];document.querySelectorAll('#cl-quiz button').forEach(b=>{const r=b.getBoundingClientRect();if(!r.width)return;const x=r.left+r.width/2,y=r.top+r.height/2;const e=document.elementFromPoint(x,y);const ok=e&&(e===b||b.contains(e));if(!ok||y>innerHeight||y<0)out.push({btn:(b.textContent||'').trim().slice(0,12),y:Math.round(y),vh:innerHeight,hit:e?(e.id||e.className||e.tagName).toString().slice(0,40):null})});return {bad:out,n:document.querySelectorAll('#cl-quiz button').length,kind:EQCalm._S.quiz&&EQCalm._S.quiz.type}}"""
async def m():
    async with async_playwright() as p:
        b=await p.chromium.launch(args=ns['ARGS'])
        A,uid,errs=await ns['login'](b,390,'qh%d'%random.randint(1,9999999),touch=True)
        await A.evaluate("location.hash='#/calm'")
        for _ in range(80):
            if await A.evaluate("()=>!!(window.EQCalm&&EQCalm._S.joined&&EQCalm._S.world&&EQCalm._S.g3)"): break
            await A.wait_for_timeout(250)
        await A.evaluate("()=>{const S=EQCalm._S;const q=S.world.spots.find(s=>s.id==='s3');const me_=S.players.get(S.me);me_.x=q.x;me_.y=q.y;S.rest=false}")
        await A.wait_for_timeout(9000)
        await A.evaluate("()=>{const o=EQCalm.onMessage;EQCalm.onMessage=(m)=>{o(m);if(m.type==='calm:bite')document.querySelector('#cl-act').click()}}")
        seen=set(); fails=[]; checks=[]
        for attempt in range(16):
            if await A.locator('#cl-act[data-mode="fish"]').is_visible(): await A.evaluate("()=>document.querySelector('#cl-act').click()")
            for _ in range(60):
                if await A.evaluate("()=>!!EQCalm._S.quiz&&!document.querySelector('#cl-quiz').hidden"): break
                await A.wait_for_timeout(250)
            else: continue
            kind = await A.evaluate("()=>EQCalm._S.quiz.type")
            if kind in seen and len(seen)<4: 
                await A.wait_for_timeout(16000); continue
            seen.add(kind)
            for (w,h) in [(390,844),(390,664),(375,560),(360,600),(844,390),(667,375)]:
                await A.set_viewport_size({'width':w,'height':h}); await A.wait_for_timeout(500)
                r = await A.evaluate(HIT)
                print(kind,(w,h),r['n'],r['bad'][:4])
                fails.extend([f'{kind} {w}x{h} {x}' for x in r['bad']]); checks.append(1)
            await A.set_viewport_size({'width':390,'height':844})
            await A.wait_for_timeout(16000)
            if len(seen)>=4: break
        if errs: fails.append(f'JS error {errs[:2]}')
        if len(seen) < 4: fails.append(f'ได้คำถามไม่ครบ 4 แบบ {seen}')
        print('PASS', len(checks) - len(set(f.split(" ")[0]+f.split(" ")[1] for f in fails if " " in f)), 'FAIL', len(fails))
        for f in fails: print(' -', f)
asyncio.run(m())
