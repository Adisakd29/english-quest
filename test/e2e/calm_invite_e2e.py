"""v1.42.0 (แพตช์เดิม) ชวนเพื่อนในแชทโลกมาจุดพักใจ — เบราว์เซอร์จริง 2 คน × 4 ความกว้าง (เซิร์ฟเวอร์ dev :3100)
   A อยู่จุดพักใจ → กดปุ่มชวน (ยืนยันก่อน) → B เห็นการ์ดในแชทโลก (จำนวนคนสด) → กด "ไปพักใจด้วยกัน" → อยู่ห้องเดียวกับ A
   รัน: INV_SHOTS=<dir> python3 test/e2e/calm_invite_e2e.py"""
import asyncio, os, random
from playwright.async_api import async_playwright
HERE = os.path.dirname(os.path.abspath(__file__))
ns = {'__file__': os.path.join(HERE, 'calm_minigames_e2e.py')}
_src = open(ns['__file__']).read(); exec(_src[:_src.index('async def run(')], ns)   # ใช้แค่ตัวช่วย login/ready (ไม่รันเทสต์มินิเกม)
OUT = os.environ.get('INV_SHOTS', '/tmp')

async def run(b, w):
    ok, fails = 0, []
    def chk(c, m):
        nonlocal ok
        if c: ok += 1
        else: fails.append(f'[{w}] {m}')
    A, ua, ea = await ns['login'](b, w, 'ia%d' % random.randint(1, 9999999), touch=(w == 390))
    await A.evaluate("location.hash='#/calm'")
    chk(await ns['ready'](A), 'A เข้าจุดพักใจไม่ได้')
    await A.evaluate("()=>{const g=EQCalm._S.g3;if(g&&g.setQuality)g.setQuality(1)}")   # เครื่องทดสอบไม่มีการ์ดจอ: 2 หน้าพร้อมกันลดคุณภาพ (ไม่เกี่ยวกับสิ่งที่ทดสอบ)
    hd = await A.evaluate("()=>{const t=document.querySelector('.cl-top');const b=document.querySelector('[data-cl=\"invite\"]');const r=b.getBoundingClientRect();return {fit:t.scrollWidth<=t.clientWidth+1,btn:r.width>=36&&r.left>=0&&r.right<=innerWidth,page:document.documentElement.scrollWidth<=innerWidth+1}}")
    chk(hd['fit'] and hd['btn'] and hd['page'], f'แถบบนจุดพักใจล้น/ปุ่มชวนไม่อยู่ในจอ {hd}')
    room = await A.evaluate("()=>EQCalm._S.room")
    for _ in range(3):
        await A.click('[data-cl="invite"]', timeout=60000, no_wait_after=True)
        try: await A.wait_for_selector('.modal-overlay [data-v="1"]', timeout=20000); break
        except Exception: pass
    sub = await A.evaluate("()=>{const t=document.querySelector('.cl-title');return t.getBoundingClientRect().width}")
    chk(sub >= 60, f'ชื่อห้องบนแถบบนแคบจนอ่านไม่ได้ ({sub}px)')
    txt = await A.evaluate("()=>document.querySelector('.modal-overlay p').textContent")
    chk(f'ห้อง {room}' in txt and 'แชทโลก' in txt, f'กล่องยืนยันไม่บอกว่าส่งไปแชทโลก {txt!r}')
    await A.screenshot(path=f'{OUT}/inv_confirm_{w}.png', timeout=90000)
    await A.click('.modal-overlay [data-v="1"]', timeout=60000, no_wait_after=True)
    await A.wait_for_timeout(1500)
    toast = await A.evaluate("()=>[...document.querySelectorAll('.toast,[class*=toast]')].map(e=>e.textContent).join(' | ')")
    chk('ส่งคำเชิญในแชทโลกแล้ว' in toast, f'ไม่มีแจ้งว่าส่งแล้ว {toast[:120]!r}')
    # ชวนซ้ำทันที = ต้องรอ
    await A.wait_for_timeout(1200)
    await A.click('[data-cl="invite"]', timeout=60000, no_wait_after=True)
    await A.wait_for_selector('.modal-overlay [data-v="1"]', timeout=30000); await A.click('.modal-overlay [data-v="1"]', timeout=60000, no_wait_after=True)
    await A.wait_for_timeout(1500)
    toast = await A.evaluate("()=>[...document.querySelectorAll('.toast,[class*=toast]')].map(e=>e.textContent).join(' | ')")
    chk('ชวนได้อีกครั้งใน' in toast, f'ชวนซ้ำทันทีไม่ถูกกันไว้ {toast[:160]!r}')
    # B เห็นการ์ดในแชทโลก
    B, ub, eb = await ns['login'](b, w, 'ib%d' % random.randint(1, 9999999), touch=(w == 390))
    await B.bring_to_front()
    await B.evaluate("()=>{const o=document.querySelector('[data-gc-open]');if(o)o.click()}")
    code = f'C{room:03d}'
    card = None
    for _ in range(40):
        card = await B.evaluate("(n)=>{const c=[...document.querySelectorAll('.gc-calm')].filter(x=>x.dataset.gcCalm===String(n)).pop();if(!c)return null;c.scrollIntoView({block:'center'});const r=c.getBoundingClientRect();return {st:c.querySelector('[data-gc-calm-st]').textContent,w:r.width,in:r.left>=0&&r.right<=innerWidth+1,go:c.querySelector('[data-gc-calm-go]').getBoundingClientRect().height}}", room)
        if card and 'อยู่ด้วยกัน' in card['st']:
            await B.wait_for_timeout(800)   # แผงแชทเลื่อนเข้าเสร็จก่อนวัดตำแหน่ง
            card = await B.evaluate("(n)=>{const c=[...document.querySelectorAll('.gc-calm')].filter(x=>x.dataset.gcCalm===String(n)).pop();const r=c.getBoundingClientRect();return {st:c.querySelector('[data-gc-calm-st]').textContent,w:r.width,in:r.left>=0&&r.right<=innerWidth+1,go:c.querySelector('[data-gc-calm-go]').getBoundingClientRect().height,l:r.left,r:r.right}}", room)
            break
        await B.wait_for_timeout(500)
    chk(card is not None, 'B ไม่เห็นการ์ดชวนมาจุดพักใจในแชทโลก')
    if card:
        chk('อยู่ด้วยกัน 1 คน' in card['st'], f'สถานะห้องบนการ์ดไม่ถูก {card}')
        chk(card['in'] and card['go'] >= 44, f'การ์ดล้นจอหรือปุ่มเล็กเกินไป {card}')
        await B.wait_for_timeout(300); await B.screenshot(path=f'{OUT}/inv_card_{w}.png', timeout=90000)
        await B.evaluate("(n)=>{const c=[...document.querySelectorAll('.gc-calm')].filter(x=>x.dataset.gcCalm===String(n)).pop();c.querySelector('[data-gc-calm-go]').click()}", room)
        chk(await ns['ready'](B), 'B กดการ์ดแล้วเข้าจุดพักใจไม่ได้')
        await B.evaluate("()=>{const g=EQCalm._S.g3;if(g&&g.setQuality)g.setQuality(1)}")
        rb = await B.evaluate("()=>EQCalm._S.room")
        chk(rb == room, f'B ไม่ได้เข้าห้องที่ชวน ({rb} ≠ {room})')
        chk(await B.evaluate("(a)=>EQCalm._S.players.has(a)", ua), 'B ไม่เห็น A ในห้อง')
        await A.bring_to_front()
        seen = False
        for _ in range(20):
            if await A.evaluate("(x)=>EQCalm._S.players.has(x)", ub): seen = True; break
            await A.wait_for_timeout(500)
        chk(seen, 'A ไม่เห็น B เข้ามา')
        # ข้อมูลในข้อความแชทโลกไม่มีอีเมล
        raw = await B.evaluate("async()=>JSON.stringify((await EQApp.api('/world-chat')).messages.filter(m=>m.invite&&m.invite.kind==='calm').slice(-1))")
        chk('@' not in raw and 'email' not in raw.lower(), f'ข้อความคำเชิญมีข้อมูลส่วนตัว {raw[:200]}')
        await B.bring_to_front(); await B.screenshot(path=f'{OUT}/inv_joined_{w}.png', timeout=90000)
    chk(not ea and not eb, f'JS error {(ea + eb)[:2]}')
    await A.context.close(); await B.context.close()
    return ok, fails

async def main():
    tot, allf = 0, []
    async with async_playwright() as p:
        b = await p.chromium.launch(args=ns['ns']['ARGS'])
        for w in [int(x) for x in os.environ.get('INV_WIDTHS', '390,820,1280,1920').split(',')]:
            try:
                ok, f = await run(b, w)
            except Exception as e:
                ok, f = 0, [f'[{w}] ล้มกลางทาง: {str(e).splitlines()[0][:200]}']
                try:
                    for c in b.contexts:
                        for pg in c.pages: await pg.screenshot(path=f'{OUT}/inv_fail_{w}_{c.pages.index(pg)}.png', timeout=60000)
                        await c.close()
                except Exception: pass
            tot += ok; allf += f; print(w, ok, f, flush=True)
        await b.close()
    print(f'{tot}/{tot + len(allf)} ผ่าน')
    for f in allf: print('FAIL', f)

asyncio.run(main())
