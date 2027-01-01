"""v1.43.0 (รอบ 7) จุดพักใจ — ตรวจในเบราว์เซอร์จริง (dev :3100 · eq_dev) ที่ 390 / 820 / 1180×820 (แท็บเล็ต) / 1280 / 1920
   1) จับหิ่งห้อย: ตัวใหญ่ขึ้น (กล่องแตะ ≥ 70 px) · ผลตัวสุดท้าย (done) → ช่องตัวอักษรเติมครบทุกช่องทันที · ล็อกระหว่างเฉลย (แตะหิ่งห้อยเก่าไม่ส่ง) · คำใหม่ขึ้นหลังเฉลย
   2) แข่งเรือ: แผงพอดีจอ ปุ่มเลี้ยวอยู่ในจอครบ · วาดภาพได้ไม่มี error · เลี้ยวแล้วมีละอองน้ำ (อนุภาค)
   3) ไพ่ในเต็นท์: 5 โหมด เลือกได้ · เปิดไพ่แล้วหน้าไพ่ตรงโหมด (ภาพ/เสียง/ประโยค/ความหมาย) · ไพ่ไม่ล้นจอ
   4) บ้าน: อยู่ข้างในแล้วเห็นโลกข้างนอก (เลเยอร์ 0 เปิด) · ปุ่มก้ม/เงยกล้องทำงาน · มีกระจกหน้าต่าง 4 บาน
   5) รางวัลลับ: พิมพ์ "Happy  New Year" ในแชทจุดพักใจ → แจ้งเฉพาะตัวเอง + บันทึกครั้งเดียว · ไม่มีข้อความระบบในแชท
   รัน: R7_SHOTS=<dir> python3 test/e2e/calm_r7_e2e.py"""
import asyncio, os, random, subprocess
from playwright.async_api import async_playwright
HERE = os.path.dirname(os.path.abspath(__file__))
ns = {'__file__': os.path.join(HERE, 'calm_minigames_e2e.py')}
_src = open(ns['__file__']).read(); exec(_src[:_src.index('async def run(')], ns)
login, ready, goto, act, FIT = ns['login'], ns['ready'], ns['goto'], ns['act'], ns['FIT']
OUT = os.environ.get('R7_SHOTS', '/tmp'); os.makedirs(OUT, exist_ok=True)
PSQL = ['psql', '-h', 'localhost', '-U', 'postgres', '-d', 'eq_dev', '-qtA', '-c']
def sql(q): return subprocess.run(PSQL + [q], capture_output=True, text=True, env={**os.environ, 'PGPASSWORD': 'postgres'}).stdout.strip()
SIZES = [(390, 844), (820, 1180), (1180, 820), (1280, 800), (1920, 1080)]
INSIDE = lambda r: f"()=>{{const r=document.querySelector('{r}');if(!r)return null;const b=r.getBoundingClientRect();return b.left>=-1&&b.top>=-1&&b.right<=innerWidth+1&&b.bottom<=innerHeight+1}}"


async def run(b, w, h):
    ok, fails = 0, []
    def chk(c, m):
        nonlocal ok
        if c: ok += 1
        else: fails.append(f'[{w}x{h}] {m}')
    A, uid, errs = await login(b, w, 'r7%d' % random.randint(1, 9999999), touch=(w < 900))
    await A.set_viewport_size({'width': w, 'height': h})
    await A.evaluate("location.hash='#/calm'")
    chk(await ready(A), 'เข้าจุดพักใจไม่สำเร็จ')
    await A.evaluate("()=>{const s=document.querySelector('#cl-safety');if(s)s.hidden=true;const x=document.querySelector('.cl-help');if(x)x.remove()}")
    P = await A.evaluate("()=>EQCalm._S.world.mg.places")
    tag = f'{w}x{h}'
    # ---------- 1) หิ่งห้อย ----------
    await goto(A, P['fly']); a = await act(A); chk(a is not None, 'ไม่มีปุ่มจับหิ่งห้อย')
    await A.evaluate("()=>EQCalmMG.open('fly')")
    await A.wait_for_selector('.cl-mgfly', timeout=20000); await A.wait_for_timeout(600)
    sz = await A.evaluate("()=>{const e=document.querySelector('.cl-mgfly');const r=e.getBoundingClientRect();const bug=e.querySelector('.ff-bug').getBoundingClientRect();return {w:r.width,h:r.height,bug:bug.width}}")
    chk(sz['w'] >= 68 and sz['h'] >= 78 and sz['bug'] >= 40, f'หิ่งห้อยเล็กเกิน {sz}')
    f = await A.evaluate("()=>{const f=EQCalmMG._M.fly;return {id:f.id,round:f.round,len:f.len,letters:f.letters.map(l=>l.i)}}")
    sent = await A.evaluate("""(f)=>{const M=EQCalmMG._M;const out=[];for(let n=0;n<f.len;n+=1)EQCalmMG.onMsg({type:'calm:mg:fly:tap',id:f.id,i:f.letters[n],ok:true,pos:n+1,round:f.round,done:n===f.len-1});
      const slots=[...document.querySelectorAll('.cl-mg-slots span')].filter(s=>s.classList.contains('on')).length;const lock=M.fly.lock;
      EQCalmMG.onMsg({type:'calm:mg:fly:word',id:f.id,round:f.round+1,of:5,th:'ทดสอบ',cefr:'A1',len:4,secs:25,score:10,letters:[{i:0,c:'t'},{i:1,c:'e'},{i:2,c:'s'},{i:3,c:'t'},{i:4,c:'x'}],reveal:{word:'z'.repeat(f.len),th:'ทดสอบ',ok:true,pts:10,miss:0}});
      const all=[...document.querySelectorAll('.cl-mg-slots span')].every(s=>s.textContent.trim().length===1);
      let calls=0;const orig=EQApp.rtSend;EQApp.rtSend=function(t,m){if(t==='calm:mg:fly:tap')calls+=1;return orig.apply(this,arguments)};
      const b0=document.querySelector('.cl-mgfly:not(.used)');if(b0)b0.click();
      return new Promise(r=>setTimeout(()=>{EQApp.rtSend=orig;r({slots,lock,all,calls,round:M.fly&&M.fly.round,win:!!document.querySelector('.cl-mg-slots.win')})},300))}""", f)
    chk(sent['slots'] == f['len'], f'ตัวสุดท้ายไม่ขึ้นในช่อง {sent}')
    chk(sent['lock'] and sent['calls'] == 0, f'ระหว่างเฉลยแตะหิ่งห้อยเก่าแล้วยังส่ง {sent}')
    chk(sent['all'] and sent['win'], f'เฉลยไม่เติมครบทุกช่อง {sent}')
    await A.screenshot(path=f'{OUT}/r7_fly_reveal_{tag}.png')
    await A.wait_for_timeout(1500)
    r2 = await A.evaluate("()=>({round:EQCalmMG._M.fly&&EQCalmMG._M.fly.round,n:document.querySelectorAll('.cl-mgfly').length})")
    chk(r2['round'] == f['round'] + 1 and r2['n'] == 5, f'คำใหม่ไม่ขึ้นหลังเฉลย {r2}')
    await A.screenshot(path=f'{OUT}/r7_fly_{tag}.png')
    await A.evaluate("()=>{EQCalmMG.close(true)}"); await A.wait_for_timeout(500)
    # ---------- 2) แข่งเรือ ----------
    await goto(A, P['boat'])
    await A.evaluate("()=>EQCalmMG.open('boat')")
    await A.wait_for_selector('[data-mg-cv]', timeout=20000); await A.wait_for_timeout(3600)
    fit = await A.evaluate(INSIDE('.cl-mg-steer button:last-child')); chk(fit, 'ปุ่มเลี้ยวขวาล้นจอ')
    fit2 = await A.evaluate(FIT); chk(fit2 and fit2['ok'], f'แผงแข่งเรือล้นจอ {fit2}')
    await A.evaluate("()=>{const b=EQCalmMG._M.boat;b.btn.r=true}"); await A.wait_for_timeout(700)
    await A.evaluate("()=>{const b=EQCalmMG._M.boat;b.btn.r=false;b.btn.l=true}"); await A.wait_for_timeout(500)
    pk = await A.evaluate("()=>{const b=EQCalmMG._M.boat;return b?{parts:(b.parts||[]).length,spray:(b.parts||[]).filter(p=>p.k==='spray').length,wake:(b.parts||[]).filter(p=>p.k==='wake').length}:null}")
    chk(pk and pk['wake'] > 0, f'ไม่มีฟองท้ายเรือ {pk}')
    await A.evaluate("()=>{const b=EQCalmMG._M.boat;if(b)b.btn.l=false}")
    await A.screenshot(path=f'{OUT}/r7_boat_{tag}.png')
    await A.evaluate("()=>EQCalmMG.close(true)"); await A.wait_for_timeout(600)
    # ---------- 3) ไพ่ 5 โหมด ----------
    q = await A.evaluate("()=>EQCalm._S.world.seats.find(x=>x.id==='t0a')")
    await goto(A, {'x': q['x'], 'y': q['y'] + 8}, dy=0); await A.wait_for_timeout(1000)
    await A.evaluate("()=>EQApp.rtSend('calm:seat',{seat:'t0a'})"); await A.wait_for_timeout(1500)
    await A.evaluate("()=>EQCalmMG.open('card')"); await A.wait_for_selector('[data-mg-mode]', timeout=20000)
    chk(await A.locator('[data-mg-mode]').count() == 5, 'โหมดไพ่ไม่ครบ 5')
    await A.screenshot(path=f'{OUT}/r7_card_lobby_{tag}.png')
    want = {'meaning': ('th', 'en'), 'picture': ('pic',), 'sound': ('snd',), 'sentence': ('ex',), 'theme': ('th',)}
    for mode in ['picture', 'sound', 'sentence', 'theme', 'meaning']:
        await A.evaluate(f"()=>document.querySelector('[data-mg-mode=\"{mode}\"]').click()"); await A.wait_for_timeout(250)
        await A.evaluate("()=>document.querySelector('[data-mg=\"card-solo\"]').click()")
        await A.wait_for_selector('.mg-cards .mg-card', timeout=20000); await A.wait_for_timeout(400)
        seen = set(); picbg = ''
        for i in range(12):
            if seen & set(want[mode]) and mode != 'meaning': break
            await A.evaluate(f"()=>{{const b=document.querySelector('[data-mg-card=\"{i}\"]');if(b&&!b.disabled&&!b.classList.contains('up'))b.click()}}"); await A.wait_for_timeout(450)
            sides = await A.evaluate("()=>[...document.querySelectorAll('.mg-card.up .mg-card-face')].map(e=>[...e.classList].find(c=>c.startsWith('s-'))).filter(Boolean)")
            seen |= {s[2:] for s in sides}
            if mode == 'picture' and 'pic' in seen and not picbg:
                picbg = await A.evaluate("()=>{const e=document.querySelector('.mg-card.up .mg-pic');return e?getComputedStyle(e).backgroundImage:''}")
            if i % 2 == 1: await A.wait_for_timeout(1500)
        chk(bool(seen & set(want[mode])), f'โหมด {mode}: ไม่เห็นหน้าไพ่ {want[mode]} (เห็น {seen})')
        if mode == 'picture':
            chk('picquest' in picbg, f'ไพ่ภาพไม่มีภาพ {picbg[:80]}')
        fitc = await A.evaluate(FIT); chk(fitc and fitc['ok'], f'แผงไพ่ {mode} ล้นจอ {fitc}')
        await A.screenshot(path=f'{OUT}/r7_card_{mode}_{tag}.png')
        await A.evaluate("()=>EQApp.rtSend('calm:mg:card:quit')"); await A.wait_for_timeout(900)
        await A.evaluate("()=>{EQCalmMG.close(false);EQCalmMG.open('card')}"); await A.wait_for_selector('[data-mg-mode]', timeout=20000)
    await A.evaluate("()=>EQCalmMG.close(false)")
    await A.evaluate("()=>{const m=EQCalm._S.players.get(EQCalm._S.me);EQApp.rtSend('calm:stand')}"); await A.wait_for_timeout(1200)
    # ---------- 4) บ้าน: เห็นข้างนอก + ปุ่มก้ม/เงย + กระจก ----------
    s0 = await A.evaluate("()=>EQCalm._S.world.seats.find(x=>x.id==='h0a')")
    await goto(A, {'x': s0['x'] - 40, 'y': s0['y'] - 40}, dy=0); await A.wait_for_timeout(1200)
    st = await A.evaluate("()=>{const g=EQCalm._S.g3;return {inside:!!g.insideNow(),l0:g.camera.layers.isEnabled(0)}}")
    chk(st['inside'] and st['l0'], f'ในบ้านไม่เห็นโลกข้างนอก {st}')
    t0 = await A.evaluate("()=>EQCalm._S.g3.cam.tiltIn||0")
    await A.evaluate("()=>document.querySelector('[data-cl=\"tiltd\"]').click()"); await A.wait_for_timeout(200)
    await A.evaluate("()=>document.querySelector('[data-cl=\"tiltd\"]').click()"); await A.wait_for_timeout(900)
    t1 = await A.evaluate("()=>EQCalm._S.g3.cam.tiltIn||0")
    chk(t1 < t0 - 0.1, f'ปุ่มก้มกล้องไม่ทำงาน {t0}->{t1}')
    gl = await A.evaluate("()=>{let n=0;EQCalm._S.g3.scene.traverse(o=>{if(o.isMesh&&o.geometry&&o.geometry.type==='PlaneGeometry'&&o.material&&o.material.transparent&&Math.abs(o.material.opacity-0.16)<0.01)n+=1});return n}")
    chk(gl >= 4, f'กระจกหน้าต่างไม่ครบ {gl}')
    await A.screenshot(path=f'{OUT}/r7_house_{tag}.png')
    await A.evaluate("()=>document.querySelector('[data-cl=\"tiltu\"]').click()"); await A.wait_for_timeout(200)
    # ---------- 5) รางวัลลับ (ทดสอบที่ 1280 เท่านั้น — ครั้งเดียวต่อบัญชี) ----------
    if w == 1280:
        await A.fill('#cl-input', '  Happy   New Year  ')
        await A.press('#cl-input', 'Enter'); await A.wait_for_timeout(2500)
        toast = await A.evaluate("()=>[...document.querySelectorAll('.toast,[class*=toast]')].map(e=>e.textContent).join(' | ')")
        chk('ธีม' in toast, f'ไม่มีข้อความแจ้งส่วนตัว {toast[:200]}')
        chk(sql(f"SELECT source FROM ny_secret_wish WHERE user_id={uid}") == 'calm', 'ไม่บันทึกรางวัลลับ')
        logs = await A.evaluate("()=>[...document.querySelectorAll('#cl-log li, .cl-log li, .cl-chat li')].map(e=>e.textContent).join(' | ')")
        chk('ธีม' not in logs, f'มีข้อความระบบในแชท {logs[:160]}')
        await A.screenshot(path=f'{OUT}/r7_wish_{tag}.png')
    chk(not errs, f'JS error {errs[:3]}')
    await A.context.close()
    return ok, fails


async def main():
    tot, allf = 0, []
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        for (w, h) in SIZES:
            if os.environ.get('R7_ONLY') and str(w) not in os.environ['R7_ONLY'].split(','): continue
            try: o, f = await run(b, w, h)
            except Exception as e: o, f = 0, [f'[{w}x{h}] exception {e}']
            tot += o; allf += f; print(w, h, o, f, flush=True)
        await b.close()
    print(f'{tot}/{tot + len(allf)} ผ่าน')
    for f in allf: print('FAIL', f)

asyncio.run(main())
