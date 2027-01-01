"""v1.42.0 (แพตช์เดิม) มินิเกมจุดพักใจ — เบราว์เซอร์จริง 4 ความกว้าง (เซิร์ฟเวอร์ dev :3100 · ฐานข้อมูล eq_dev)
   ปาหินแฉลบ (หินแฉลบในฉาก 3 มิติ) · จับหิ่งห้อย (สะกด 4 คำ ผิด 1 คำ) · แข่งเรือกระดาษ (บังคับได้ · 390 แข่งจนจบ) · XO กับบอทจนจบเกม · XO 2 คน (1280: ชวน/ยอมรับ/ลุกหนี)
   คำตอบของจับหิ่งห้อย: หาจากความหมายไทยในคลังคำเดียวกับเซิร์ฟเวอร์ (/home/claude/work/mg/lookup.js) — ไม่แอบดูสถานะเซิร์ฟเวอร์
   รัน: MG_SHOTS=<dir> python3 test/e2e/calm_minigames_e2e.py"""
import asyncio, os, random, json, subprocess, math
from playwright.async_api import async_playwright
HERE = os.path.dirname(os.path.abspath(__file__))
ns = {'__file__': os.path.join(HERE, 'calm_lobby_e2e.py')}
exec(open(ns['__file__']).read().replace('asyncio.run(main())', ''), ns)
OUT = os.environ.get('MG_SHOTS', '/tmp')
ONLY = set(filter(None, os.environ.get('MG_ONLY', '').split(',')))   # ทดสอบเฉพาะส่วน (skip,fly,boat,xo,pvp) — ว่าง = ทั้งหมด
want = lambda k: not ONLY or k in ONLY
LOOKUP = os.environ.get('MG_LOOKUP', '/home/claude/work/mg/lookup.js')

def lookup(th, letters, n):
    r = subprocess.run(['node', LOOKUP, th, letters, str(n)], capture_output=True, text=True, cwd=os.path.dirname(HERE))
    try: return json.loads(r.stdout.strip().splitlines()[-1])
    except Exception: return []

async def login(b, w, name, touch=False):
    """ล็อกอิน + รอ Service Worker ติดตั้งเสร็จ (โปรไฟล์ใหม่: SW ใหม่ทำงาน → app.js รีโหลดหน้าครั้งเดียว — รอให้จบก่อนค่อยเล่น)"""
    for attempt in range(3):
        try:
            A, uid, errs = await ns['login'](b, w, name + ('' if not attempt else str(attempt)), touch=touch)
            for _ in range(20):
                c = await A.evaluate("()=>!!(navigator.serviceWorker&&navigator.serviceWorker.controller)")
                if c: break
                await A.wait_for_timeout(500)
            await A.wait_for_timeout(1500); await A.wait_for_load_state('load')
            await A.evaluate("()=>document.readyState")
            return A, uid, errs
        except Exception as e:
            if 'Execution context was destroyed' not in str(e) or attempt == 2: raise
            await asyncio.sleep(2)

async def ready(A):
    for _ in range(90):
        if await A.evaluate("()=>!!(window.EQCalm&&EQCalm._S.joined&&EQCalm._S.g3&&EQCalm._S.world&&EQCalm._S.world.mg)"): return True
        await A.wait_for_timeout(1000)
    return False

async def goto(A, pt, dy=20):
    """ย้ายตัวละครไปที่จุด (ส่งเป้าหมายให้เซิร์ฟเวอร์ แล้วรอเดินถึงตามความเร็วจริง)"""
    d = await A.evaluate("(q)=>{const S=EQCalm._S;const m=S.players.get(S.me);const d=Math.hypot(m.x-q.x,(m.y-q.y)*1.6);m.x=q.x;m.y=q.y;m.gx=q.x;m.gy=q.y;m.vx=0;m.vz=0;EQApp.rtSend('calm:move',{x:q.x,y:q.y});return d}", {'x': pt['x'], 'y': pt['y'] + dy})
    await A.wait_for_timeout(int(d / 260 * 1000) + 1500)

async def act(A):
    for _ in range(40):
        a = await A.evaluate("()=>{const b=document.querySelector('#cl-act');return b&&!b.hidden?{mode:b.dataset.mode,txt:b.textContent}:null}")
        if a: return a
        await A.wait_for_timeout(300)
    return None

FIT = "()=>{const e=document.querySelector('#cl-mg');if(!e||e.hidden)return null;const r=e.getBoundingClientRect();return {ok:r.left>=-1&&r.right<=innerWidth+1&&r.top>=-1&&r.bottom<=innerHeight+1,page:document.documentElement.scrollWidth<=innerWidth+1,w:Math.round(r.width),h:Math.round(r.height)}}"

async def run(b, w):
    ok, fails = 0, []
    def chk(c, m):
        nonlocal ok
        if c: ok += 1
        else: fails.append(f'[{w}] {m}')
    A, uid, errs = await login(b, w, 'mg%d' % random.randint(1, 9999999), touch=(w == 390))
    await A.evaluate("location.hash='#/calm'")
    chk(await ready(A), 'เข้าจุดพักใจไม่ได้')
    P = await A.evaluate("()=>EQCalm._S.world.mg.places")
    # ---------------- ปาหินแฉลบ ----------------
    async def sec_skip():
        nonlocal ok
        await goto(A, P['skip'])
        a = await act(A); chk(a and a['mode'] == 'mg' and 'ปาหินแฉลบ' in a['txt'], f'ปุ่มกิจกรรมที่ลานหิน {a}')
        await A.click('#cl-act', timeout=90000, no_wait_after=True)
        await A.wait_for_selector('.cl-mg-skip [data-mg="skip-go"]', timeout=30000)
        f = await A.evaluate(FIT); chk(f and f['ok'] and f['page'], f'แผงปาหินล้นจอ {f}')
        chk(await A.evaluate("()=>EQCalm._S.g3.cam.yaw===0"), 'กล้องไม่หันไปทางทะเลสาบ')
        await A.wait_for_timeout(700)
        await A.click('[data-mg="skip-go"]', timeout=90000, no_wait_after=True); await A.wait_for_timeout(600)
        await A.click('[data-mg="skip-go"]', timeout=90000, no_wait_after=True)
        saw = False
        for _ in range(40):
            if await A.evaluate("()=>EQCalm._S.g3.stoneCount()>0"): saw = True; break
            await A.wait_for_timeout(150)
        chk(saw, 'ไม่เห็นหินลอยในฉาก')
        await A.wait_for_selector('.cl-mg-res .cl-mg-title', timeout=60000)
        res = await A.evaluate("()=>document.querySelector('.cl-mg-res').innerText")
        chk(('แฉลบ' in res or 'จ๋อม' in res) and 'ระยะ' in res, f'ผลปาหิน {res!r}')
        await A.screenshot(path=f'{OUT}/mg_skip_{w}.png')
        # Space = ปา (คอม)
        if w != 390:
            await A.wait_for_timeout(2300)
            await A.keyboard.press('Space'); await A.wait_for_timeout(400)
            chk(await A.evaluate("()=>EQCalmMG._M.skip&&EQCalmMG._M.skip.step===1"), 'Space ไม่หยุดแถบแรง')
        await A.click('#cl-mg [data-mg="close"]', timeout=90000, no_wait_after=True); await A.wait_for_timeout(400)
        chk(await A.evaluate("()=>!EQCalm._S.mgOpen&&document.querySelector('#cl-mg').hidden"), 'ปิดแผงปาหินไม่ได้')

    if want('skip'): await sec_skip()
    # ---------------- จับหิ่งห้อย ----------------
    async def sec_fly():
        nonlocal ok
        await goto(A, P['fly'])
        a = await act(A); chk(a and 'จับหิ่งห้อย' in a['txt'], f'ปุ่มกิจกรรมที่ทุ่งหิ่งห้อย {a}')
        await A.click('#cl-act', timeout=90000, no_wait_after=True)
        await A.evaluate("()=>{window.__rev=[];const o=EQCalmMG.onMsg;EQCalmMG.onMsg=(m)=>{if(m.reveal)window.__rev.push(m.reveal.ok);o(m)}}")
        await A.wait_for_selector('.cl-mg-field .cl-mgfly', timeout=30000)
        solved = 0
        for rnd in range(5):
            await A.wait_for_function("(r)=>EQCalmMG._M.fly&&EQCalmMG._M.fly.round===r&&document.querySelectorAll('.cl-mgfly').length>0", arg=rnd + 1, timeout=30000)
            fl = await A.evaluate("()=>{const f=EQCalmMG._M.fly;return {th:f.th,len:f.len,letters:f.letters.map(l=>l.c).join('')}}")
            if rnd == 0:
                ff = await A.evaluate(FIT); chk(ff and ff['ok'] and ff['page'], f'แผงหิ่งห้อยล้นจอ {ff}')
                if os.environ.get('MG_DEBUG'): print('FLYDBG', await A.evaluate("()=>{const F=document.querySelector('.cl-mg-field');return {W:F.clientWidth,H:F.clientHeight,reduce:matchMedia('(prefers-reduced-motion: reduce)').matches,raf:EQCalmMG._M.raf,tf:[...document.querySelectorAll('.cl-mgfly')].slice(0,3).map(b=>b.style.transform+'|'+b.dataset.mgFly),ids:EQCalmMG._M.fly.letters.slice(0,3).map(l=>l.i+':'+typeof l.i),xs:EQCalmMG._M.fly.letters.slice(0,3).map(l=>[Math.round(l.x),Math.round(l.y)])}}"), flush=True)
                inside = await A.evaluate("()=>{const F=document.querySelector('.cl-mg-field').getBoundingClientRect();return [...document.querySelectorAll('.cl-mgfly')].every(b=>{const r=b.getBoundingClientRect();return r.left>=F.left-2&&r.right<=F.right+2&&r.top>=F.top-2&&r.bottom<=F.bottom+2})}")
                chk(inside, 'หิ่งห้อยหลุดนอกกรอบ')
                await A.screenshot(path=f'{OUT}/mg_fly_{w}.png')
            cands = [] if rnd == 2 else lookup(fl['th'], fl['letters'], fl['len'])
            if cands:
                word = cands[0]
                for ch in word: await A.keyboard.press(ch); await A.wait_for_timeout(160)
                solved += 1
            else:   # คำที่ 3 (หรือหาคำไม่เจอ): กดตัวลวง 3 ครั้ง → ผ่านไป
                dec = [c for c in fl['letters'] if fl['letters'].count(c) == 1][:0]
                word_letters = await A.evaluate("()=>EQCalmMG._M.fly.letters.map(l=>l.c)")
                for _ in range(3):
                    # ตัวที่ไม่น่าจะถูก: ลองแตะหิ่งห้อยตัวท้ายที่ยังไม่ถูกใช้ (ถ้าบังเอิญถูกก็ไม่เป็นไร — นับจากผลจริง)
                    await A.evaluate("()=>{const f=EQCalmMG._M.fly;if(!f)return;const l=[...f.letters].reverse().find(x=>!x.used&&!x.pending);const b=l&&document.querySelector(`[data-mg-fly=\"${l.i}\"]`);if(b)b.click()}")
                    await A.wait_for_timeout(200)
            await A.wait_for_timeout(1600)
        await A.wait_for_selector('#cl-mg .cl-mg-end', timeout=40000)
        endt = await A.evaluate("()=>document.querySelector('#cl-mg .cl-mg-end').innerText")
        chk('สะกดได้' in endt and 'คะแนน' in endt, f'สรุปจับหิ่งห้อย {endt!r}')
        got = int(endt.split('สะกดได้')[1].split('/')[0].strip()) if 'สะกดได้' in endt else -1
        revs = await A.evaluate("()=>window.__rev")
        chk(len(revs) == 5 and got == sum(1 for r in revs if r), f'สรุปไม่ตรงกับผลรายคำจากเซิร์ฟเวอร์ {got} {revs}')
        chk(got >= 3, f'สะกดได้แค่ {got} คำ (ตอบจากคลัง {solved} — บางความหมายมีหลายคำ)')
        chk('EXP' in endt, 'ไม่แสดง EXP ใจสงบ')
        await A.screenshot(path=f'{OUT}/mg_fly_end_{w}.png')
        await A.click('#cl-mg [data-mg="close"]', timeout=90000, no_wait_after=True); await A.wait_for_timeout(300)

    if want('fly'): await sec_fly()
    # ---------------- แข่งเรือกระดาษ ----------------
    async def sec_boat():
        nonlocal ok
        await goto(A, P['boat'])
        a = await act(A); chk(a and 'แข่งเรือกระดาษ' in a['txt'], f'ปุ่มกิจกรรมที่ท่าเรือ {a}')
        await A.click('#cl-act', timeout=90000, no_wait_after=True)
        await A.wait_for_selector('.cl-mg-canvas canvas', timeout=30000); await A.wait_for_timeout(600)
        ff = await A.evaluate(FIT); chk(ff and ff['ok'] and ff['page'], f'แผงเรือล้นจอ {ff}')
        await A.wait_for_function("()=>EQCalmMG._M.boat&&EQCalmMG._M.boat.s.t>10", timeout=60000)
        x0 = await A.evaluate("()=>EQCalmMG._M.boat.s.x")
        if w == 390:   # จอสัมผัส: กดค้างปุ่มขวา
            bb = await A.locator('[data-mg-steer="1"]').bounding_box()
            await A.mouse.move(bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2); await A.mouse.down(); await A.wait_for_timeout(1500); await A.mouse.up()
        else:
            await A.keyboard.down('d'); await A.wait_for_timeout(1500); await A.keyboard.up('d')
        x1 = await A.evaluate("()=>EQCalmMG._M.boat?EQCalmMG._M.boat.s.x:999")
        chk(x1 > x0 + 3, f'บังคับเรือไปทางขวาไม่ได้ {x0} → {x1}')
        await A.screenshot(path=f'{OUT}/mg_boat_{w}.png')
        if w == 390:   # แข่งจนจบ → เซิร์ฟเวอร์เล่นซ้ำแล้วให้ผล
            await A.wait_for_selector('#cl-mg .cl-mg-end', timeout=400000)
            bt = await A.evaluate("()=>document.querySelector('#cl-mg .cl-mg-end').innerText")
            chk('คะแนน' in bt and 'เวลา' in bt, f'ผลแข่งเรือ {bt!r}')
            await A.screenshot(path=f'{OUT}/mg_boat_end_{w}.png')
        await A.click('#cl-mg [data-mg="close"]', timeout=90000, no_wait_after=True); await A.wait_for_timeout(300)
        chk(await A.evaluate("()=>!EQCalm._S.mgOpen&&!EQCalmMG._M.boat"), 'ปิดเกมเรือไม่ได้')

    if want('boat'): await sec_boat()
    # ---------------- XO กับบอท ----------------
    async def sec_xo():
        nonlocal ok
        g0 = await A.evaluate("()=>EQCalm._S.world.seats.find(q=>q.id==='g0')")
        await goto(A, g0, dy=0)
        a = await act(A); chk(a and a['mode'] == 'sit', f'ปุ่มนั่งที่โต๊ะ {a}')
        await A.click('#cl-act', timeout=90000, no_wait_after=True)
        await A.wait_for_selector('.cl-mg-xo [data-mg="xo-bot"]', timeout=30000)
        ff = await A.evaluate(FIT); chk(ff and ff['ok'], f'แผง XO ล้นจอ {ff}')
        await A.click('[data-mg="xo-bot"]', timeout=90000, no_wait_after=True)
        await A.wait_for_selector('.xo-grid .xo-cell', timeout=30000)
        shot = False
        for _ in range(120):
            st = await A.evaluate("()=>{const x=EQCalmMG._M.xo;return x&&x.game?{my:x.game.myTurn,q:!!x.q,res:x.game.result,picked:x.picked}:null}")
            if not st: await A.wait_for_timeout(500); continue
            if st['res']: break
            if st['my'] and not st['q']:
                await A.evaluate("()=>{const b=[...document.querySelectorAll('.xo-cell')].find(c=>!c.disabled);if(b)b.click()}")
            elif st['q'] and st['picked'] is None:
                if not shot: await A.screenshot(path=f'{OUT}/mg_xo_q_{w}.png'); shot = True
                await A.evaluate("()=>{const b=document.querySelector('[data-mg-ans]:not(:disabled)');if(b)b.click()}")
            await A.wait_for_timeout(700)
        res = await A.evaluate("()=>{const x=EQCalmMG._M.xo;return x&&x.game&&x.game.result}")
        chk(res in ('win', 'lose', 'draw'), f'XO กับบอทไม่จบเกม {res}')
        endt = await A.evaluate("()=>{const e=document.querySelector('.cl-mg-xo .cl-mg-end');return e?e.innerText:''}")
        chk(any(t in endt for t in ('ชนะ', 'แพ้', 'เสมอ')), f'หน้าจบ XO {endt!r}')
        await A.screenshot(path=f'{OUT}/mg_xo_{w}.png')
        await A.click('[data-mg="xo-lobby"]', timeout=90000, no_wait_after=True); await A.wait_for_timeout(300)
        # v1.42.0 (แพตช์เดิม) ปิดแผงเกมแล้วต้องมีปุ่ม "ลุกขึ้น" ให้กดลุกได้
        await A.evaluate("()=>{const b=document.querySelector('#cl-mg [data-mg=\"close\"]');if(b)b.click()}"); await A.wait_for_timeout(600)
        sb = await A.evaluate("()=>{const b=document.getElementById('cl-stop');return b?{h:b.hidden,t:b.innerText}:null}")
        chk(sb and not sb['h'] and 'ลุกขึ้น' in sb['t'], f'นั่งเล่นมินิเกมแล้วไม่มีปุ่มลุก {sb}')
        await A.click('#cl-stop', timeout=90000, no_wait_after=True); await A.wait_for_timeout(1200)
        chk(await A.evaluate("()=>{const m=EQCalm._S.players.get(EQCalm._S.me);return !(m.pose&&m.pose.kind==='sit')}"), 'กดลุกจากโต๊ะ XO ไม่ได้')
        chk(await A.evaluate("()=>document.getElementById('cl-stop').hidden"), 'ลุกแล้วปุ่มลุกยังค้าง')

    if want('xo'): await sec_xo()
    # ---------------- XO 2 คน (1280) ----------------
    async def sec_pvp():
        nonlocal ok
        if w == 1280:
            if not await A.evaluate("()=>{const me=EQCalm._S.players.get(EQCalm._S.me);return !!(me&&me.pose&&me.pose.at==='g0')}"):
                g0 = await A.evaluate("()=>EQCalm._S.world.seats.find(q=>q.id==='g0')")
                await goto(A, g0, dy=0); await A.evaluate("()=>EQApp.rtSend('calm:seat',{seat:'g0'})"); await A.wait_for_timeout(1500)
            # 2 หน้าเรนเดอร์ WebGL แบบซอฟต์แวร์บนเครื่องทดสอบ (ไม่มี GPU) = เธรดหลักค้างหลายวินาที/เฟรม → ข้อความ WebSocket ถึงช้าเกินเวลาชวน 20 วิ
            # ตั้งกราฟิกต่ำสุดทั้งสองหน้าในส่วนนี้ (ไม่เกี่ยวกับตัวเกม — บนเครื่องจริงข้อความถึงทันที)
            LOW = "()=>{try{localStorage.setItem('eq_calm_gfx',JSON.stringify({mode:'manual',q:1,fps:30}))}catch(_){}EQCalm._S.gfx={mode:'manual',q:1,fps:30,stats:false};EQCalm._S.g3.setQuality(1);EQCalm._S.qNow=1}"
            await A.evaluate(LOW)
            B, ub, eb = await login(b, 1280, 'mh%d' % random.randint(1, 9999999))
            await B.evaluate("()=>localStorage.setItem('eq_calm_gfx',JSON.stringify({mode:'manual',q:1,fps:30}))")
            await B.evaluate("location.hash='#/calm'"); await ready(B); await B.evaluate(LOW)
            g1 = await B.evaluate("()=>EQCalm._S.world.seats.find(q=>q.id==='g1')")
            await goto(B, g1, dy=0)
            await B.evaluate("()=>EQApp.rtSend('calm:seat',{seat:'g1'})"); await B.wait_for_timeout(1500)
            await A.evaluate("()=>EQCalmMG.open('xo')"); await A.wait_for_timeout(500)
            inv = A.locator('[data-mg="xo-invite"]')
            chk(await inv.count() == 1, 'ไม่มีปุ่มชวนคนฝั่งตรงข้าม')
            await B.evaluate("()=>{window.__mg=[];const o=EQCalmMG.onMsg;EQCalmMG.onMsg=(m)=>{window.__mg.push(m.type);o(m)}}")
            await A.evaluate("()=>{window.__err=[];const o=EQCalmMG.onError;EQCalmMG.onError=(m)=>{window.__err.push(m.code);o(m)};const q=EQCalmMG.onMsg;EQCalmMG.onMsg=(m)=>{window.__err.push(m.type);q(m)}}")
            await A.bring_to_front()
            await A.evaluate("()=>document.querySelector('[data-mg=\"xo-invite\"]').click()"); await A.wait_for_timeout(800)
            await B.bring_to_front()   # หน้าเบื้องหลังของเบราว์เซอร์ทดสอบหยุดวาด → ดึงมาด้านหน้าก่อนตรวจ
            if os.environ.get('MG_DEBUG'):
                for _ in range(8):
                    print('POLL', await B.evaluate("()=>{const e=document.querySelector('#cl-mg-inv');const me=EQCalm._S.players.get(EQCalm._S.me);return {t:Math.round(performance.now()),inv:e?[e.hidden,e.innerHTML.length]:null,mg:EQCalm._S.mgOpen,pose:me&&me.pose&&me.pose.at,msgs:window.__mg}}"))
                    await B.wait_for_timeout(1000)
            try:
                await B.wait_for_selector('#cl-mg-inv:not([hidden]) [data-mg="xo-yes"]', timeout=15000)
            except Exception:
                print('DEBUG B msgs', await B.evaluate("()=>window.__mg"), 'A errs', await A.evaluate("()=>window.__err"), 'rooms', await A.evaluate("()=>EQCalm._S.room"), await B.evaluate("()=>EQCalm._S.room"),
                      'taken A', await A.evaluate("()=>[...EQCalm._S.taken]"), 'inv', await B.evaluate("()=>{const e=document.querySelector('#cl-mg-inv');if(!e)return 'none';const r=e.getBoundingClientRect();return {hidden:e.hidden,html:e.innerHTML.slice(0,80),r:[r.x,r.y,r.width,r.height],disp:getComputedStyle(e).display,parent:e.parentElement.id||e.parentElement.className}}"))
                raise
            txt = await B.evaluate("()=>document.querySelector('#cl-mg-inv').innerText")
            chk('ชวนเล่น XO' in txt and '@' not in txt, f'คำชวน {txt!r}')
            await B.screenshot(path=f'{OUT}/mg_xo_invite_{w}.png')
            await B.click('#cl-mg-inv [data-mg="xo-yes"]', timeout=90000, no_wait_after=True)
            await A.bring_to_front()
            await A.wait_for_function("()=>EQCalmMG._M.xo&&EQCalmMG._M.xo.game&&EQCalmMG._M.xo.game.myTurn&&!EQCalmMG._M.xo.game.bot", timeout=30000)
            await B.wait_for_function("()=>EQCalmMG._M.xo&&EQCalmMG._M.xo.game&&EQCalmMG._M.xo.game.me==='O'", timeout=30000)
            await A.evaluate("()=>document.querySelector('.xo-cell[data-mg-cell=\"4\"]').click()")
            await B.wait_for_function("()=>EQCalmMG._M.xo.game.thinking===4", timeout=30000)
            chk(True, 'อีกฝ่ายเห็นว่ากำลังตอบช่องกลาง')
            await A.bring_to_front(); await A.screenshot(path=f'{OUT}/mg_xo_pvp_{w}.png')
            await A.evaluate("()=>{const b=document.querySelector('[data-mg-ans]');if(b)b.click()}"); await A.wait_for_timeout(2000)
            # A ลุกหนีกลางเกม → B ชนะ
            await A.evaluate("()=>{EQCalmMG.close(false);const me=EQCalm._S.players.get(EQCalm._S.me);EQApp.rtSend('calm:move',{x:me.x+200,y:me.y+150})}")
            await B.bring_to_front()
            await B.wait_for_function("()=>EQCalmMG._M.xo&&EQCalmMG._M.xo.game&&EQCalmMG._M.xo.game.result==='win'", timeout=30000)
            await B.screenshot(path=f'{OUT}/mg_xo_forfeit_{w}.png')
            chk(True, 'อีกฝ่ายลุกหนี → ชนะ')
            chk(not eb, f'JS error (B) {eb[:2]}')
            await B.context.close(); await A.bring_to_front()

    if want('pvp'): await sec_pvp()
    # ---------------- สาดน้ำ (แอ่งน้ำตก): ก้มวัก + น้ำพุ่งไปข้างหน้า · ไม่กระโดด ----------------
    async def sec_splash():
        pool = await A.evaluate("()=>EQCalm._S.world.park.fall.pool")
        await goto(A, {'x': pool['x'] - 150, 'y': pool['y']}, dy=0)
        a = await act(A); chk(a and a['mode'] == 'splash', f'ปุ่มสาดน้ำในแอ่ง {a}')
        j0 = await A.evaluate("()=>EQCalm._S.players.get(EQCalm._S.me).jumpAt||0")
        await A.click('#cl-act', timeout=90000, no_wait_after=True)
        saw = False
        for _ in range(30):
            if await A.evaluate("()=>EQCalm._S.g3.splashCount()>0"): saw = True; break
            await A.wait_for_timeout(100)
        chk(saw, 'ไม่เห็นน้ำกระเซ็น')
        chk(await A.evaluate("(j)=>(EQCalm._S.players.get(EQCalm._S.me).jumpAt||0)===j", j0), 'สาดน้ำแล้วกลายเป็นกระโดด')
        chk(await A.evaluate("()=>!!EQCalm._S.players.get(EQCalm._S.me).splashAt"), 'ไม่มีท่าก้มวักน้ำ')
        await A.wait_for_timeout(250); await A.screenshot(path=f'{OUT}/mg_splash_{w}.png')
    if want('splash'): await sec_splash()
    # ---------------- บ้านพัก: เข้าไปข้างใน → หลังคาหาย/ผนังจาง · พื้นยก · นั่งโซฟา ----------------
    async def sec_house():
        q = await A.evaluate("()=>EQCalm._S.world.seats.find(x=>x.id==='h0a')")
        await goto(A, {'x': q['x'] - 60, 'y': q['y'] + 15}, dy=0)
        await A.wait_for_timeout(1500)
        st = await A.evaluate("()=>{const g=EQCalm._S.g3;const m=EQCalm._S.players.get(EQCalm._S.me);return {inside:!!g.insideNow(),fades:g.fadeState(),floor:g.floorAt(EQCalm._S.g3.cam.tx,EQCalm._S.g3.cam.tz)}}")
        chk(st['inside'] and min(st['fades']) < 0.2, f'อยู่ในบ้านแล้วหลังคาไม่หาย {st}')
        vis = await A.evaluate("()=>{const S=EQCalm._S;let out=0;for(const p of S.players.values()){if(p.id!==S.me&&p.el&&!p.el.hidden)out++}return {out,mask:S.g3.camera.layers.mask}}")
        # v1.43.0 (รอบ 7) ตั้งใจเปลี่ยน: ในบ้านเห็นโลกข้างนอกด้วย (หน้าต่าง/ผนังที่ตัด) — กล้องเปิดทั้งเลเยอร์ห้องและเลเยอร์ 0 · ชื่อคนข้างนอกยังซ่อน
        chk((vis['mask'] & 1) == 1 and vis['mask'] != 1 and vis['out'] == 0, f'โหมดข้างใน: ต้องเห็นห้อง+โลกข้างนอก และซ่อนชื่อคนข้างนอก {vis}')
        chk(abs(st['floor'] - 0.33) < 0.01, f'พื้นบ้านไม่ยก {st}')
        sd = await A.evaluate("()=>EQCalm._S.g3.sideState()")
        chk(sd and sum(1 for d in sd if d['vis'] and d['cut'] > 0.95) >= 2 and any(d['cut'] < 0.5 for d in sd), f'ในบ้าน: ต้องเห็นผนังเต็มอย่างน้อย 2 ด้าน และตัดเฉพาะด้านฝั่งกล้อง {sd}')
        await A.screenshot(path=f'{OUT}/house_inside_{w}.png')
        a = await act(A); chk(a and a['mode'] == 'sit' and 'โซฟา' in a['txt'], f'ปุ่มนั่งโซฟา {a}')
        await A.click('#cl-act', timeout=90000, no_wait_after=True)
        await A.wait_for_function("()=>{const m=EQCalm._S.players.get(EQCalm._S.me);return m&&m.pose&&m.pose.at==='h0a'}", timeout=30000)
        await A.wait_for_timeout(800); await A.screenshot(path=f'{OUT}/house_sofa_{w}.png')
        await A.click('#cl-act', timeout=90000, no_wait_after=True); await A.wait_for_timeout(800)   # ลุกขึ้น
        await goto(A, {'x': q['x'], 'y': q['y'] + 600}, dy=0); await A.wait_for_timeout(1200)
        out = await A.evaluate("()=>({inside:!!EQCalm._S.g3.insideNow(),fades:EQCalm._S.g3.fadeState()})")
        chk(not out['inside'], f'ออกมาข้างนอกแล้วยังนับว่าอยู่ข้างใน {out}')
    if want('house'): await sec_house()
    # ---------------- ผนังบ้าน: เดินชนผนังหลังเข้าไม่ได้ · เดินเข้าทางประตูได้ (กด W ค้าง) ----------------
    async def sec_walls():
        cb = await A.evaluate("()=>EQCalm._S.world.park.lodge.cabins[0]")
        L = "(o)=>{const S=EQCalm._S;const m=S.players.get(S.me);const X=(m.x-800)/100,Z=((m.y-645)/100)*1.6;const X0=(o.x-800)/100,Z0=((o.y-645)/100)*1.6;const c=Math.cos(o.r),s=Math.sin(o.r);const dx=X-X0,dz=Z-Z0;return [c*dx-s*dz,s*dx+c*dz]}"
        def at(dx, dz):
            import math
            X0 = (cb['x'] - 800) / 100; Z0 = (cb['y'] - 645) / 100 * 1.6; r = cb['r']
            X = X0 + math.cos(r) * dx + math.sin(r) * dz; Z = Z0 - math.sin(r) * dx + math.cos(r) * dz
            return {'x': X * 100 + 800, 'y': 645 + Z / 1.6 * 100}
        import math
        # หลังบ้าน → กด W เข้าหาตัวบ้าน (ทิศ +z ของบ้าน)
        await goto(A, at(0.3, -2.2 - 1.1), dy=0)
        await A.evaluate("(y)=>{EQCalm._S.g3.cam.yaw=y;document.activeElement&&document.activeElement.blur()}", cb['r'] + math.pi)
        await A.keyboard.down('w'); await A.wait_for_timeout(2500); await A.keyboard.up('w'); await A.wait_for_timeout(500)
        lz = await A.evaluate(L, cb)
        chk(lz[1] < -2.2, f'เดินทะลุผนังหลังเข้าบ้านได้ {lz}')
        # หน้าบ้าน (หน้าบันได ตรงช่องประตู) → กด W เข้าบ้าน (ทิศ −z ของบ้าน)
        await goto(A, at(-0.1, 2.2 + 2.2), dy=0)
        await A.evaluate("(y)=>{EQCalm._S.g3.cam.yaw=y}", cb['r'])
        await A.keyboard.down('w'); await A.wait_for_timeout(2600); await A.keyboard.up('w'); await A.wait_for_timeout(500)
        lz2 = await A.evaluate(L, cb)
        chk(lz2[1] < 2.1 and abs(lz2[0]) < 3.0, f'เดินเข้าทางประตูไม่ได้ {lz2}')
        lay = await A.evaluate("()=>({mask:EQCalm._S.g3.camera.layers.mask,inside:!!EQCalm._S.g3.insideNow()})")
        chk(lay['inside'] and lay['mask'] != 1 and (lay['mask'] & 1) == 1, f'อยู่ในบ้าน: กล้องต้องเห็นเลเยอร์ห้อง + โลกข้างนอก {lay}')
        await A.screenshot(path=f'{OUT}/house_door_{w}.png')
    if want('walls'): await sec_walls()
    # ---------------- เต็นท์: นั่งเบาะ → แผงไพ่จับคู่ · เล่นคนเดียว: เปิดไพ่ได้ · ลุกออก ----------------
    async def sec_card():
        q = await A.evaluate("()=>EQCalm._S.world.seats.find(x=>x.id==='t0a')")
        await goto(A, {'x': q['x'], 'y': q['y'] + 8}, dy=0); await A.wait_for_timeout(1200)
        chk(await A.evaluate("()=>!!EQCalm._S.g3.insideNow()"), 'อยู่ในเต็นท์แล้วไม่นับว่าข้างใน')
        await A.screenshot(path=f'{OUT}/tent_inside_{w}.png')
        sd = await A.evaluate("()=>EQCalm._S.g3.sideState()")
        chk(sd and sum(1 for d in sd if d['vis'] and d['cut'] > 0.95) >= 2, f'ในเต็นท์: ต้องเห็นผนังเต็นท์อย่างน้อย 2 ด้าน {sd}')
        cz = await A.evaluate("()=>{const g=EQCalm._S.g3;return {zoom:g.cam.zoom,dist:g.cam.dist,pitch:g.cam.pitch,mask:g.camera.layers.mask}}")
        if os.environ.get('MG_DEBUG'):
            print('tentcam', cz)
            print('dbg', await A.evaluate("()=>{const g=EQCalm._S.g3;const L=g.camera.layers.mask;const out=[];g.scene.traverse(o=>{if((o.isMesh||o.isPoints||o.isSprite)&&o.visible&&(o.layers.mask&L)){const b=o.geometry&&o.geometry.boundingSphere;out.push([o.type,o.name||'',b?Math.round(b.radius):-1,o.layers.mask])}});return {n:out.length,big:out.filter(x=>x[2]>15).slice(0,10),bg:g.scene.background&&g.scene.background.getHexString(),fog:g.scene.fog&&[g.scene.fog.near,g.scene.fog.far]}}"))
        a = await act(A); chk(a and a['mode'] == 'sit' and 'เต็นท์' in a['txt'], f'ปุ่มนั่งในเต็นท์ {a}')
        await A.click('#cl-act', timeout=90000, no_wait_after=True)
        await A.wait_for_selector('.cl-mg-card [data-mg="card-solo"]', timeout=30000)
        ff = await A.evaluate(FIT); chk(ff and ff['ok'], f'แผงไพ่ล้นจอ {ff}')
        await A.screenshot(path=f'{OUT}/tent_lobby_{w}.png')
        await A.click('[data-mg="card-solo"]', timeout=90000, no_wait_after=True)
        await A.wait_for_selector('.mg-cards .mg-card', timeout=30000)
        chk(await A.locator('.mg-card').count() == 12, 'ไพ่ไม่ครบ 12 ใบ')
        await A.evaluate("()=>document.querySelector('[data-mg-card=\"0\"]').click()"); await A.wait_for_timeout(700)
        await A.evaluate("()=>document.querySelector('[data-mg-card=\"1\"]').click()"); await A.wait_for_timeout(500)
        up = await A.evaluate("()=>document.querySelectorAll('.mg-card.up').length")
        chk(up >= 2, f'เปิดไพ่แล้วไม่เห็นหน้าไพ่ ({up})')
        txt = await A.evaluate("()=>[...document.querySelectorAll('.mg-card.up .mg-card-face')].map(e=>e.textContent)")
        chk(all(t.strip() for t in txt), f'หน้าไพ่ว่าง {txt}')
        ff = await A.evaluate(FIT); chk(ff and ff['ok'] and ff['page'], f'กระดานไพ่ล้นจอ {ff}')
        await A.screenshot(path=f'{OUT}/tent_cards_{w}.png')
        await A.wait_for_timeout(1800)
        await A.click('#cl-mg [data-mg="close"]', timeout=90000, no_wait_after=True); await A.wait_for_timeout(300)
        await A.evaluate("()=>EQCalmMG.open('card')"); await A.wait_for_timeout(400)
        await A.evaluate("()=>EQApp.rtSend('calm:mg:card:quit')"); await A.wait_for_timeout(1000)
        # v1.42.0 (แพตช์เดิม) ปิดแผงเกมแล้วต้องมีปุ่ม "ลุกขึ้น" ให้กดลุกได้
        await A.evaluate("()=>{const b=document.querySelector('#cl-mg [data-mg=\"close\"]');if(b)b.click()}"); await A.wait_for_timeout(600)
        sb = await A.evaluate("()=>{const b=document.getElementById('cl-stop');return b?{h:b.hidden,t:b.innerText}:null}")
        chk(sb and not sb['h'] and 'ลุกขึ้น' in sb['t'], f'นั่งเล่นมินิเกมแล้วไม่มีปุ่มลุก {sb}')
        await A.click('#cl-stop', timeout=90000, no_wait_after=True); await A.wait_for_timeout(1200)
        chk(await A.evaluate("()=>{const m=EQCalm._S.players.get(EQCalm._S.me);return !(m.pose&&m.pose.kind==='sit')}"), 'ลุกออกจากเต็นท์ไม่ได้')
        chk(await A.evaluate("()=>document.getElementById('cl-stop').hidden"), 'ลุกแล้วปุ่มลุกยังค้าง')
    if want('card'): await sec_card()
    chk(not errs, f'JS error {errs[:2]}')
    await A.context.close()
    return ok, fails

async def main():
    tot, allf = 0, []
    async with async_playwright() as p:
        b = await p.chromium.launch(args=ns['ARGS'])
        for w in [int(x) for x in os.environ.get('MG_WIDTHS', '390,820,1280,1920').split(',')]:
            try:
                ok, f = await run(b, w)
            except Exception as e:
                import traceback; tb = [x for x in traceback.extract_tb(e.__traceback__) if x.filename.endswith('calm_minigames_e2e.py')][-1]; ok, f = 0, [f'[{w}] ล้มกลางทาง (บรรทัด {tb.lineno}): {str(e).splitlines()[0][:160]}']
            tot += ok; allf += f; print(w, ok, f, flush=True)
        await b.close()
    print(f'{tot}/{tot + len(allf)} ผ่าน'); [print('FAIL', f) for f in allf]

asyncio.run(main())
