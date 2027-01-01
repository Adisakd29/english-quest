"""v1.43.0 (แพตช์เดิม) คุยเสียงในจุดพักใจ — 2 เบราว์เซอร์คุยกันจริง (dev :3100 · eq_dev) ที่ 390 / 820 / 1280 / 1920
   ไมค์ปลอมของ Chrome (--use-fake-device-for-media-stream = เสียงบี๊บ) · WebRTC จริงผ่าน localhost
   1) ปุ่มหูฟัง → กติกา (ครั้งแรก) → เปิดเสียงแบบฟังอย่างเดียว (ยังไม่ขอไมค์) · ปุ่มไมค์ขึ้น · แถบล่างไม่ล้นจอ
   2) A เปิดไมค์ → B เห็นไอคอนไมค์ที่ป้ายชื่อ A · สายต่อ (connected) · B ได้รับเสียงจริง (bytesReceived เพิ่ม) · ไฟ "กำลังพูด"
   3) ความดังตามระยะ: ใกล้ = ดัง · ห่างขึ้น = เบาลง · เกินระยะ = ตัดสายทั้งสองฝั่ง · เดินกลับ = ต่อใหม่
   4) การ์ดผู้เล่น: ปิดเสียงคนนี้ → ความดังเป็น 0 · เลิกปิด → ได้ยิน · ปุ่มรายงานเสียงมี
   5) ปิดไมค์ → ไมค์ของเครื่องหยุดจริง (track ended) · ปิดหูฟัง → สายหลุด สถานะอีกฝั่งหาย
   รัน: VOICE_SHOTS=<dir> python3 test/e2e/calm_voice_e2e.py"""
import asyncio, os, random
from playwright.async_api import async_playwright
HERE = os.path.dirname(os.path.abspath(__file__))
ns = {'__file__': os.path.join(HERE, 'calm_minigames_e2e.py')}
_src = open(ns['__file__']).read(); exec(_src[:_src.index('async def run(')], ns)
login, ready = ns['login'], ns['ready']
OUT = os.environ.get('VOICE_SHOTS', '/tmp'); os.makedirs(OUT, exist_ok=True)
ARGS = ns['ns']['ARGS'] + ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required']

PLACE = "(q)=>{const S=EQCalm._S;const m=S.players.get(S.me);m.x=q.x;m.y=q.y;m.gx=q.x;m.gy=q.y;m.vx=0;m.vz=0;EQApp.rtSend('calm:move',{x:q.x,y:q.y});}"
PEER = """(id)=>{const V=EQCalmVoice._V;const pr=V.peers.get(id);if(!pr)return null;return {st:pr.pc.connectionState,vol:Math.round(pr.vol*100)/100,gain:!!pr.gain}}"""
RX = """async (id)=>{const pr=EQCalmVoice._V.peers.get(id);if(!pr)return -1;const s=await pr.pc.getStats();let n=0;s.forEach(r=>{if(r.type==='inbound-rtp'&&r.kind==='audio')n+=r.bytesReceived||0});return n}"""


async def wait_for(pg, js, arg=None, tries=60, ms=500):
    for _ in range(tries):
        v = await pg.evaluate(js, arg)
        if v: return v
        await pg.wait_for_timeout(ms)
    return await pg.evaluate(js, arg)


async def run(b, w, h):
    ok, fails = 0, []
    def chk(c, m):
        nonlocal ok
        if c: ok += 1
        else: fails.append(f'[{w}] {m}')
    A, ua, ea = await login(b, w, 'va%d' % random.randint(1, 9999999), touch=(w < 900))
    B, ub, eb = await login(b, 1280, 'vb%d' % random.randint(1, 9999999))
    if ua > ub: A, ua, ea, B, ub, eb = B, ub, eb, A, ua, ea   # A = id น้อยกว่า (ฝ่ายโทร) — สลับขนาดจอให้ A เป็นจอที่ทดสอบ
    await A.set_viewport_size({'width': w, 'height': h}); await B.set_viewport_size({'width': 1280, 'height': 800})
    for pg in (A, B):
        await pg.context.grant_permissions(['microphone'], origin='http://localhost:3100')
        await pg.evaluate("location.hash='#/calm'")
    ra = await ready(A); rb = await ready(B)
    chk(ra and rb, f'เข้าจุดพักใจไม่สำเร็จ {ra} {rb}')
    if not (ra and rb): print('DBG', await A.evaluate("()=>({me:EQCalm._S.me,keys:[...EQCalm._S.players.keys()],j:EQCalm._S.joined,h:location.hash})"), await B.evaluate("()=>({me:EQCalm._S.me,keys:[...EQCalm._S.players.keys()],j:EQCalm._S.joined,h:location.hash})"), ea, eb)
    for pg in (A, B): await pg.evaluate("()=>{const s=document.querySelector('#cl-safety');if(s)s.hidden=true}")
    await A.evaluate(PLACE, {'x': 800, 'y': 620}); await B.evaluate(PLACE, {'x': 900, 'y': 620})
    await A.wait_for_timeout(1500)
    # ---------- 1) เปิดเสียง (กติกาครั้งแรก) ----------
    for pg in (A, B):
        await pg.click('[data-cl="voice"]', timeout=90000)
        await pg.wait_for_selector('.cl-vrules', timeout=10000)
    await A.screenshot(path=f'{OUT}/voice_rules_{w}.png')
    for pg in (A, B): await pg.click('.cl-vrules [data-v="1"]')
    on = [await wait_for(pg, "()=>EQCalmVoice.isOn()") for pg in (A, B)]
    chk(all(on), f'เปิดเสียงไม่สำเร็จ {on}')
    st = await A.evaluate("()=>({mic:!document.querySelector('[data-cl=\"mic\"]').hidden,micOn:EQCalmVoice._V.mic,track:!!EQCalmVoice._V.track})")
    chk(st['mic'] and not st['micOn'] and not st['track'], f'เปิดเสียงแล้วต้องฟังอย่างเดียว (ยังไม่ใช้ไมค์) {st}')
    fit = await A.evaluate("()=>{const r=document.querySelector('.cl-bar').getBoundingClientRect();const i=document.querySelector('#cl-input').getBoundingClientRect();const btns=[...document.querySelectorAll('.cl-bar > button:not([hidden])')].every(x=>{const q=x.getBoundingClientRect();return q.right<=innerWidth+1&&q.left>=-1});return {ok:r.right<=innerWidth+1&&btns,input:Math.round(i.width),page:document.documentElement.scrollWidth<=innerWidth+1}}")
    chk(fit['ok'] and fit['page'] and fit['input'] >= 110, f'แถบล่างล้น/ช่องพิมพ์แคบเกิน {fit}')
    # ---------- 2) A เปิดไมค์ → B ได้ยิน ----------
    await A.click('[data-cl="mic"]')
    m = await wait_for(A, "()=>EQCalmVoice._V.mic&&!!EQCalmVoice._V.track")
    chk(m, 'A เปิดไมค์ไม่สำเร็จ')
    tagB = await wait_for(B, f"()=>{{const e=document.querySelector('.cl-p[data-id=\"{ua}\"]');return e&&e.classList.contains('v-mic')&&!!e.querySelector('.cl-vic')}}")
    chk(tagB, 'B ไม่เห็นไอคอนไมค์ที่ป้ายชื่อ A')
    con = await wait_for(B, f"()=>{{const p=({PEER})({ua});return p&&p.st==='connected'&&p.gain?p:null}}", tries=80)
    chk(con, f'สายไม่ต่อ (B→A) {con}')
    rx0 = await B.evaluate(RX, ua); await B.wait_for_timeout(2500); rx1 = await B.evaluate(RX, ua)
    chk(rx1 > rx0 > 0, f'B ไม่ได้รับเสียงจาก A ({rx0} → {rx1} bytes)')
    talk = await wait_for(B, f"()=>document.querySelector('.cl-p[data-id=\"{ua}\"]').classList.contains('v-talk')", tries=40, ms=150)
    chk(talk, 'B ไม่เห็นไฟ "กำลังพูด" ของ A')
    vol_near = (await B.evaluate(PEER, ua) or {}).get('vol')
    chk(vol_near is not None and vol_near >= 0.95, f'ใกล้กันแต่ไม่ดังเต็ม {vol_near}')
    await A.screenshot(path=f'{OUT}/voice_on_{w}.png'); await B.screenshot(path=f'{OUT}/voice_hear_{w}.png')
    # ---------- 3) ระยะ ----------
    await B.evaluate(PLACE, {'x': 800 + 600, 'y': 620}); await B.wait_for_timeout(1200)
    vol_mid = (await B.evaluate(PEER, ua) or {}).get('vol')
    chk(vol_mid is not None and 0.05 < vol_mid < 0.8, f'ห่าง 6 ม. ความดังไม่ลด {vol_mid}')
    await B.evaluate(PLACE, {'x': 800 + 1500, 'y': 620}); await B.wait_for_timeout(2500)
    gone = [await B.evaluate(PEER, ua), await wait_for(A, f"()=>!EQCalmVoice._V.peers.has({ub})", tries=20)]
    chk(gone[0] is None and gone[1], f'เกินระยะแต่สายไม่ตัด {gone}')
    await B.evaluate(PLACE, {'x': 900, 'y': 620})
    back = await wait_for(B, f"()=>{{const p=({PEER})({ua});return p&&p.st==='connected'?p:null}}", tries=60)
    chk(back, 'เดินกลับมาแล้วสายไม่ต่อใหม่')
    # ---------- 4) การ์ด: ปิดเสียงคนนี้ ----------
    await B.evaluate(f"()=>document.querySelector('.cl-p[data-id=\"{ua}\"] .cl-sprite').click()")
    await B.wait_for_selector('[data-cl-vmute]', timeout=8000)
    chk(await B.locator('[data-cl-vrep]').count() == 1, 'ไม่มีปุ่มรายงานเสียง')
    await B.screenshot(path=f'{OUT}/voice_card_1280_for_{w}.png')
    await B.click('[data-cl-vmute]'); await B.wait_for_timeout(900)
    vm = (await B.evaluate(PEER, ua) or {}).get('vol')
    chk(vm == 0, f'ปิดเสียงคนนี้แล้วยังได้ยิน {vm}')
    await B.click('[data-cl-vmute]'); await B.wait_for_timeout(900)
    vu = (await B.evaluate(PEER, ua) or {}).get('vol')
    chk(vu and vu > 0.9, f'เลิกปิดเสียงแล้วยังเงียบ {vu}')
    await B.evaluate("()=>{document.querySelector('#cl-card').hidden=true}")
    # ---------- 5) ปิดไมค์ / ปิดหูฟัง ----------
    tr = await A.evaluate("()=>{window.__t=EQCalmVoice._V.track;return true}")
    await A.click('[data-cl="mic"]'); await A.wait_for_timeout(600)
    ended = await A.evaluate("()=>window.__t&&window.__t.readyState==='ended'&&!EQCalmVoice._V.mic")
    chk(tr and ended, 'ปิดไมค์แล้วไมค์ของเครื่องยังทำงาน')
    nomic = await wait_for(B, f"()=>{{const e=document.querySelector('.cl-p[data-id=\"{ua}\"]');return e&&e.classList.contains('v-on')&&!e.classList.contains('v-mic')}}", tries=20)
    chk(nomic, 'B ยังเห็นว่า A เปิดไมค์')
    await A.click('[data-cl="voice"]')
    left = await wait_for(B, f"()=>!EQCalmVoice._V.peers.has({ua})&&!document.querySelector('.cl-p[data-id=\"{ua}\"]').classList.contains('v-on')", tries=20)
    chk(left, 'A ปิดหูฟังแล้ว B ยังต่อสาย/เห็นสถานะ')
    chk(not ea and not eb, f'JS error {ea[:2]} {eb[:2]}')
    for pg in (A, B): await pg.context.close()
    return ok, fails


async def main():
    tot = 0; allf = []
    async with async_playwright() as p:
        b = await p.chromium.launch(args=ARGS)
        for w, h in [(390, 844), (820, 1180), (1280, 800), (1920, 1080)]:
            if os.environ.get('V_WIDTHS') and str(w) not in os.environ['V_WIDTHS'].split(','): continue
            try:
                ok, f = await run(b, w, h)
            except Exception as e:
                import traceback; tb = [x for x in traceback.extract_tb(e.__traceback__) if x.filename.endswith('calm_voice_e2e.py')][-1]; ok, f = 0, [f'[{w}] ล้มกลางทาง (บรรทัด {tb.lineno}): {str(e).splitlines()[0][:160]}']
            tot += ok; allf += f; print(w, ok, f, flush=True)
        await b.close()
    print(f'{tot}/{tot + len(allf)} ผ่าน'); [print('FAIL', f) for f in allf]

asyncio.run(main())
