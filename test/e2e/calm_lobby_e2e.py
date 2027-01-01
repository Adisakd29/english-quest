"""v1.41.0 จุดพักใจ — ผู้เล่นจริง 2 คน (2 เบราว์เซอร์) ที่ 4 ความกว้าง
   แพตช์เดิม: ชุดที่แต่งไว้จริง · ควบคุมแบบ Roblox (WASD/จอยสติ๊ก/หมุนกล้อง/ซูม/กระโดด) · นั่งม้านั่ง · ตกปลา (บันทึกจริง) · กระดานอันดับ · จอมือถือ (pointer: coarse)
   เข้าจากหน้า "เล่น" · เห็นกันพร้อมสไปรต์ 3D · แตะไม่เดิน · เดินด้วยปุ่ม (อีกฝั่งเห็น) · แชท (ฟองคำพูด + ประวัติ) · ข้อมูลติดต่อถูกปฏิเสธ · ท่าทาง · เลเวลใจสงบแสดง
   · ไม่ล้นแนวนอน · ไม่มี JS error · ออกจากหน้าแล้วอีกฝั่งเห็นว่าออก
   python3 test/e2e/calm_lobby_e2e.py   (เซิร์ฟเวอร์ :3100)"""
import asyncio, json, collections, random, sys, os
from playwright.async_api import async_playwright
OUT = os.environ.get('CALM_SHOTS', '/tmp')
REG = """async (n)=>{const r=await fetch('/api/auth/register',{credentials:'omit',method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:n,email:n+'@gmail.com',password:'password123'})});return r.json()}"""
# ความหมายไทยของคำอังกฤษ (คลังเดียวกับเซิร์ฟเวอร์) — ใช้ตอบโจทย์ทายศัพท์ตอนตกปลา
_S = json.load(open(os.path.join(os.path.dirname(__file__), '..', '..', 'data', 'oxford', 'senses.json')))
_T = json.load(open(os.path.join(os.path.dirname(__file__), '..', '..', 'data', 'oxford', 'thai_meanings.json')))
TH = collections.defaultdict(set)
for _x in _S:
    _m = _T.get(_x['senseId'])
    if _m and _m.get('thai'): TH[_x['headword'].lower()].add(str(_m['thai']).strip())
KINDS = set()


def solve(qz):
    """หาคำตอบจากคลัง Oxford (แบบคนที่รู้ศัพท์) — คืนรูปแบบตามชนิดคำถาม"""
    k = qz['kind']
    if k == 'en2th':
        ok = TH.get(qz['prompt'].lower(), set()); return [i for i, o in enumerate(qz['options']) if o in ok][:1]
    if k == 'th2en':
        return [i for i, o in enumerate(qz['options']) if qz['prompt'] in TH.get(o.lower(), set())][:1]
    if k == 'spell':
        pat = qz['pattern']
        for word, ths in TH.items():
            if qz['prompt'] in ths and len(word) == len(pat) and all(c == '_' or c == word[i] for i, c in enumerate(pat)):
                return [word[i] for i, c in enumerate(pat) if c == '_']
        return []
    if k == 'match':
        return [next((j for j, t in enumerate(qz['right']) if t in TH.get(wd.lower(), set())), None) for wd in qz['left']]


async def answer(A, qz, correct):
    """ตอบผ่านปุ่มจริงบนการ์ด (บังคับคลิก: แถบเวลาเคลื่อนไหวอยู่)"""
    k = qz['kind']; sol = solve(qz)
    if k in ('en2th', 'th2en'):
        i = sol[0] if sol else 0
        await A.click(f'[data-cl-ans="{i if correct else (i + 1) % 4}"]', force=True)
    elif k == 'spell':
        letters = sol if correct else (sol[::-1] if len(set(sol)) > 1 else [c for c in qz['tiles'] if c not in sol][:len(sol)])
        used = set()
        for c in letters:
            n = next(n for n, t in enumerate(qz['tiles']) if t == c and n not in used); used.add(n)
            await A.click(f'[data-cl-tile="{n}"]', force=True); await A.wait_for_timeout(120)
    elif k == 'match':
        pairs = sol if correct else [sol[1], sol[0], sol[2]]
        for li, ri in enumerate(pairs):
            await A.click(f'[data-cl-ml="{li}"]', force=True); await A.wait_for_timeout(100)
            await A.click(f'[data-cl-mr="{ri}"]', force=True); await A.wait_for_timeout(100)


ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']

async def login(b, w, name, touch=False):
    ctx = await b.new_context(viewport={'width': w, 'height': 860}, has_touch=touch, is_mobile=touch)
    pg = await ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.goto('http://localhost:3100'); await pg.wait_for_load_state('networkidle'); await pg.wait_for_timeout(800)
    reg = await pg.evaluate(REG, name)
    await pg.evaluate("t=>localStorage.setItem('wq_token',t)", reg['token']); await pg.reload(); await pg.wait_for_timeout(2200)
    return pg, int(reg['user']['id']), errs

async def main():
    ok = 0; fails = []
    def chk(c, m):
        nonlocal ok
        if c: ok += 1
        else: fails.append(m)
    async with async_playwright() as p:
        b = await p.chromium.launch(args=ARGS)
        for w in [int(x) for x in os.environ.get('CALM_WIDTHS', '390,820,1280,1920').split(',')]:
            na = 'ca%d' % random.randint(1, 9999999); nb = 'cb%d' % random.randint(1, 9999999)
            A, ida, ea = await login(b, w, na, touch=(w == 390))
            # A แต่งตัวไว้นอกโหมด (เปลี่ยนทรงผม/เสื้อเป็นชิ้นที่มีอยู่จริงในคลัง) → ในจุดพักใจต้องใส่ชุดนี้
            dressed = await A.evaluate("""async()=>{const api=EQApp.api;
              const me=await api('/avatar/me'); const cat=await api('/avatar/catalog');
              const by=Object.fromEntries((cat.items||[]).map(x=>[x.id,x])); const own=(me.inventory||[]).map(x=>x.itemId);
              for (const slot of ['top','hair','bottom','shoes']) { const it=own.find(id=>by[id]&&by[id].slot===slot&&id!==me.outfit[slot]);
                if (it) { try { await api('/avatar/equip',{method:'POST',body:{slot,itemId:it}}); return {slot,it}; } catch(e) {} } }
              return {none:true, own:own.length}}""")
            if dressed and dressed.get('none'): dressed = None
            B, idb, eb = await login(b, 1280 if w != 1280 else 820, nb)
            # A เข้าจากการ์ดในหน้า "เล่น"
            await A.evaluate("location.hash='#/play'"); await A.wait_for_timeout(1200)
            card = A.locator('[data-nav-to="calm"]')
            chk(await card.count() == 1, f'[{w}] ไม่มีการ์ดจุดพักใจในหน้าเล่น')
            await card.click(); await A.wait_for_timeout(2500)
            await B.evaluate("location.hash='#/calm'"); await B.wait_for_timeout(2500)
            for pg, me, other in ((A, ida, idb), (B, idb, ida)):
                n = await pg.evaluate("(o)=>{const S=EQCalm._S;return {me:S.me, has:S.players.has(o), n:S.players.size, room:S.room}}", other)
                chk(n['me'] == me and n['has'], f'[{w}] ผู้เล่น {me} ไม่เห็นอีกคน {n}')
            # สไปรต์ 3D (รอคิวสร้าง)
            for _ in range(60):
                ready = await A.evaluate("(ids)=>ids.every(i=>{const p=EQCalm._S.players.get(i);return p&&p.frames&&p.frames.length===56&&p.frames[0].startsWith('data:image/png')&&(!EQCalm._S.g3||(p.obj&&p.obj.userData.sprite.visible))})", [ida, idb])
                if ready: break
                await A.wait_for_timeout(500)
            chk(ready, f'[{w}] สไปรต์ 3D ไม่ขึ้น')
            # ชุดที่แต่งไว้: ทั้งตัวเองและอีกฝั่งเห็นชุดเดียวกัน (ไม่ใช่ชุดเริ่มต้น)
            if dressed:
                for pg in (A, B):
                    lk = await pg.evaluate("(i)=>{const l=EQCalm._SP.looks.get(i);return l&&l.outfit}", ida)
                    chk(lk and lk.get(dressed['slot']) == dressed['it'], f'[{w}] ชุดไม่ตรงกับที่แต่งไว้ {dressed} {lk}')
            else: chk(False, f'[{w}] หาชิ้นในคลังมาเปลี่ยนชุดไม่ได้ (ทดสอบชุดไม่ได้)')
            # v1.41.4 (แพตช์เดิม): แตะฉาก = ไม่เดิน (บังคับด้วยจอยสติ๊ก/WASD เท่านั้น)
            st = await A.locator('#cl-stage').bounding_box()
            chk(await A.evaluate("()=>!!EQCalm._S.g3"), f'[{w}] ไม่ได้ใช้ฉาก 3 มิติ')
            t0 = await A.evaluate("(i)=>{const p=EQCalm._S.players.get(i);return [p.x,p.y]}", ida)
            for fx in (0.15, 0.85):
                await A.mouse.click(st['x'] + st['width'] * fx, st['y'] + st['height'] * 0.62); await A.wait_for_timeout(500)
            t1 = await A.evaluate("(i)=>{const p=EQCalm._S.players.get(i);return [p.x,p.y,EQCalm._S.auto]}", ida)
            chk(abs(t1[0] - t0[0]) < 1 and abs(t1[1] - t0[1]) < 1 and t1[2] is None, f'[{w}] แตะฉากแล้วตัวละครเดิน {t0} {t1}')
            # เดินด้วยปุ่ม → B เห็น A เปลี่ยนเป้าหมาย
            before = await B.evaluate("(i)=>{const p=EQCalm._S.players.get(i);return [p.gx,p.gy]}", ida)
            await A.evaluate("()=>{document.activeElement&&document.activeElement.blur()}")
            await A.keyboard.down('d'); await A.wait_for_timeout(450)
            walking = await A.evaluate("(i)=>EQCalm._S.players.get(i).el.classList.contains('walking')", ida)
            chk(walking, f'[{w}] ตัวละครไม่อยู่ในท่าเดิน')
            await A.wait_for_timeout(500); await A.keyboard.up('d')
            await A.wait_for_timeout(650)
            after = await B.evaluate("(i)=>{const p=EQCalm._S.players.get(i);return [p.gx,p.gy]}", ida)
            chk(after != before, f'[{w}] อีกฝั่งไม่เห็นการเดิน {before} {after}')
            await A.wait_for_timeout(1500)
            # ควบคุมแบบ Roblox: กด W ค้าง = เดินหน้า (ออกห่างกล้อง: Z ลดลงเมื่อ yaw = 0) · อีกฝั่งเห็นตามแบบลื่น ๆ
            await A.evaluate("()=>{EQCalm._S.g3.cam.yaw=0;document.activeElement&&document.activeElement.blur()}")
            p0 = await A.evaluate("(i)=>{const p=EQCalm._S.players.get(i);return [p.x,p.y]}", ida)
            # เดินไปกลางสนามก่อน (ไม่ติดขอบทะเลสาบ/ขอบแมป) แล้วค่อยทดสอบปุ่ม
            await A.evaluate("""()=>{const S=EQCalm._S;const me_=S.players.get(S.me);const L=S.g3.solids;
              // จุดโล่ง: ทางตรงไปข้างหน้า (−Z) ยาว 8 หน่วย กว้าง ±1.2 ไม่มีสิ่งของ (กดเดินหน้าแล้วไม่ชนจนไถลเฉ)
              // (เดิมหาวงรัศมี 3 รอบตัว — แผนที่มีของมากขึ้นจนหาไม่เจอเลย แล้วไปเดินชนเสาโคมกลางลาน)
              let best=null;for(let x=-500;x<=2200&&!best;x+=50)for(let y=900;y<=1600;y+=40){const X=(x-800)/100,Z=((y-645)/100)*1.6;if(!L.some(o=>Math.abs(o.x-X)<o.r+1.2&&o.z>Z-8&&o.z<Z+1.5)){best=[x,y];break}}
              best=best||[800,1000];
              me_.x=best[0];me_.y=best[1];me_.vx=0;me_.vz=0;S.rest=false}""")
            for _ in range(60):
                if await A.evaluate("()=>!EQCalm._S.auto"): break
                await A.wait_for_timeout(250)
            await A.wait_for_timeout(800)
            p0 = await A.evaluate("(i)=>{const p=EQCalm._S.players.get(i);return [p.x,p.y]}", ida)
            await A.keyboard.down('w'); await A.wait_for_timeout(1500)
            mv = await A.evaluate("(i)=>{const p=EQCalm._S.players.get(i);return {w:p.el.classList.contains('walking'),h:p.heading}}", ida)
            await A.keyboard.up('w'); await A.wait_for_timeout(1500)
            p1 = await A.evaluate("(i)=>{const p=EQCalm._S.players.get(i);return [p.x,p.y,p.moving]}", ida)
            chk(mv['w'] and p1[1] < p0[1] - 60 and abs(p1[0] - p0[0]) < 0.2 * (p0[1] - p1[1]), f'[{w}] W ไม่เดินหน้า {p0} {p1} {mv}')
            chk(abs(abs(mv['h']) - 3.1416) < 0.35, f'[{w}] ตัวละครไม่หันไปทางที่เดิน {mv}')
            chk(not p1[2], f'[{w}] ปล่อยปุ่มแล้วไม่หยุด')
            await B.wait_for_timeout(600)
            pb = await B.evaluate("(i)=>{const p=EQCalm._S.players.get(i);return [p.x,p.y]}", ida)
            chk(abs(pb[0] - p1[0]) < 30 and abs(pb[1] - p1[1]) < 30, f'[{w}] อีกฝั่งเห็นตำแหน่งไม่ตรง {pb} {p1}')
            # ← หมุนกล้อง · D = เดินไปทางขวาของกล้อง
            y0 = await A.evaluate("()=>EQCalm._S.g3.cam.yaw")
            await A.keyboard.down('ArrowLeft'); await A.wait_for_timeout(900); await A.keyboard.up('ArrowLeft')
            chk(await A.evaluate("()=>EQCalm._S.g3.cam.yaw") < y0 - 0.3, f'[{w}] ← ไม่หมุนกล้อง')
            await A.evaluate("()=>{EQCalm._S.g3.cam.yaw=0}")
            q0 = await A.evaluate("(i)=>EQCalm._S.players.get(i).x", ida)
            await A.keyboard.down('d'); await A.wait_for_timeout(1000)
            for _ in range(15):   # เครื่องทดสอบไม่มี GPU (~1 เฟรม/วิ): รอภาพเฟรมเดินใหม่โหลดเสร็จ
                fr = await A.evaluate("()=>{const S=EQCalm._S;const p=S.players.get(S.me);const m=p.obj.userData.sprite.material.map;return m?m.repeat.x:null}")
                if fr == 1: break
                await A.wait_for_timeout(200)
            await A.keyboard.up('d'); await A.wait_for_timeout(1000)
            chk(fr == 1, f'[{w}] เดินขวา: ภาพต้องไม่กลับด้าน {fr}')
            chk(await A.evaluate("(i)=>EQCalm._S.players.get(i).x", ida) > q0 + 40, f'[{w}] D ไม่เดินไปทางขวา')
            await A.keyboard.down('a'); await A.wait_for_timeout(1000)
            for _ in range(15):
                fl = await A.evaluate("()=>{const S=EQCalm._S;const p=S.players.get(S.me);const m=p.obj.userData.sprite.material.map;return m?m.repeat.x:null}")
                if fl == -1: break
                await A.wait_for_timeout(200)
            await A.keyboard.up('a'); await A.wait_for_timeout(800)
            chk(fl == -1, f'[{w}] เดินซ้าย: ภาพต้องกลับด้าน (หน้าหันซ้าย ไม่ใช่เดินถอยหลัง) {fl}')
            # กระโดด (Space) → อีกฝั่งเห็น
            await A.keyboard.press(' ')
            for _ in range(20):
                if await B.evaluate("(i)=>!!EQCalm._S.players.get(i).jumpAt", ida): break
                await B.wait_for_timeout(150)
            chk(await B.evaluate("(i)=>!!EQCalm._S.players.get(i).jumpAt", ida), f'[{w}] อีกฝั่งไม่เห็นการกระโดด')
            # ซูม (ล้อเมาส์) — จำกัดช่วง
            z0 = await A.evaluate("()=>EQCalm._S.g3.cam.zoom"); sb = await A.locator('#cl-stage').bounding_box()
            await A.mouse.move(sb['x'] + sb['width'] / 2, sb['y'] + sb['height'] / 3); await A.mouse.wheel(0, 900); await A.wait_for_timeout(200)
            z1 = await A.evaluate("()=>EQCalm._S.g3.cam.zoom")
            chk(z1 > z0 and z1 <= 1.36, f'[{w}] ซูมไม่ทำงาน/เกินช่วง {z0} {z1}')
            await A.evaluate("()=>{EQCalm._S.g3.cam.zoom=1}")
            # จอสัมผัส: จอยสติ๊กแสดง + ลากแล้วเดิน · ปุ่มกระโดด
            if w == 390:
                jb = await A.locator('#cl-joy').bounding_box()
                chk(jb and jb['width'] > 80, f'[{w}] ไม่มีจอยสติ๊กบนจอสัมผัส')
                chk(await A.locator('.cl-jump').is_visible(), f'[{w}] ไม่มีปุ่มกระโดดบนจอสัมผัส')
                j0 = await A.evaluate("(i)=>{const p=EQCalm._S.players.get(i);return [p.x,p.y]}", ida)
                cx, cy = jb['x'] + jb['width'] / 2, jb['y'] + jb['height'] / 2
                await A.mouse.move(cx, cy); await A.mouse.down(); await A.mouse.move(cx + 40, cy, steps=4); await A.wait_for_timeout(600)
                jw = await A.evaluate("()=>EQCalm._S.joy"); await A.mouse.up(); await A.wait_for_timeout(500)
                j1 = await A.evaluate("(i)=>{const p=EQCalm._S.players.get(i);return [p.x,p.y]}", ida)
                chk(jw and jw['x'] > 0.6 and j1[0] > j0[0] + 40, f'[{w}] จอยสติ๊กไม่ทำให้เดิน {jw} {j0} {j1}')
                chk(await A.evaluate("()=>EQCalm._S.joy") is None, f'[{w}] ปล่อยจอยแล้วยังเดิน')
            else:
                chk(not await A.locator('#cl-joy').is_visible(), f'[{w}] จอยสติ๊กโผล่บนจอเมาส์')
            # นั่งม้านั่ง: เดินไปที่นั่ง b1l → ปุ่ม "นั่ง" → เซิร์ฟเวอร์ยืนยัน → อีกฝั่งเห็นนั่ง
            await A.evaluate("()=>{const S=EQCalm._S;const q=S.world.seats.find(s=>s.id==='b1l');const p=S.players.get(S.me);const me_=S.players.get(S.me);me_.x=q.x;me_.y=q.y;me_.vx=0;me_.vz=0;S.rest=false}")
            await A.wait_for_timeout(9000)   # เดินอัตโนมัติถูกถอดออก (แตะไม่เดิน) → วางตัวละครแล้วรอเซิร์ฟเวอร์เดินตามทัน
            for _ in range(120):
                if await A.locator('#cl-act[data-mode="sit"]').is_visible(): break
                await A.wait_for_timeout(200)
            await A.wait_for_timeout(400)
            chk(await A.locator('#cl-act[data-mode="sit"]').is_visible(), f'[{w}] ไม่ขึ้นปุ่มนั่งเมื่ออยู่ใกล้ม้านั่ง')
            await A.click('#cl-act'); await B.wait_for_timeout(700)
            ps = await B.evaluate("(i)=>{const p=EQCalm._S.players.get(i);return p.pose}", ida)
            chk(ps and ps['kind'] == 'sit', f'[{w}] อีกฝั่งไม่เห็นนั่ง {ps}')
            for _ in range(30):
                fr = await B.evaluate("(i)=>{const S=EQCalm._S;const p=S.players.get(i);return p.obj.userData.sprite.material.map&&p.frames&&p.frames.slice(45,50).some(u=>p.obj.userData.sprite.material.map.image&&p.obj.userData.sprite.material.map.image.src===u)}", ida)
                if fr: break
                await B.wait_for_timeout(200)
            chk(fr, f'[{w}] ไม่ได้ใช้ภาพท่านั่ง')
            await A.screenshot(path=f'{OUT}/calm_sit_{w}.png')
            # นั่งอยู่ = ล็อก: กด D ไม่ลุก ไม่ขยับ · ลุกด้วยปุ่ม "ลุกขึ้น"
            sp0 = await A.evaluate("()=>{const S=EQCalm._S;const p=S.players.get(S.me);return [Math.round(p.x),Math.round(p.y),p.pose&&p.pose.kind]}")
            await A.keyboard.down('d'); await A.wait_for_timeout(700); await A.keyboard.up('d'); await A.wait_for_timeout(300)
            sp1 = await A.evaluate("()=>{const S=EQCalm._S;const p=S.players.get(S.me);return [Math.round(p.x),Math.round(p.y),p.pose&&p.pose.kind]}")
            chk(sp1 == sp0 and sp0[2] == 'sit', f'[{w}] นั่งอยู่แล้วกดเดินยังขยับ/ลุก {sp0} -> {sp1}')
            chk(await A.locator('#cl-act[data-mode="stand"]').is_visible(), f'[{w}] นั่งอยู่ไม่มีปุ่มลุกขึ้น')
            await A.click('#cl-act'); await A.wait_for_timeout(700)
            chk(await A.evaluate("()=>{const S=EQCalm._S;return !S.players.get(S.me).pose}"), f'[{w}] กดลุกขึ้นแล้วยังนั่ง')
            # ตกปลา: เดินไปท่าเรือ s2 → ตกปลา → รอปลากินเบ็ด → ดึง → ได้ปลา (บันทึกจริง)
            await A.evaluate("()=>{const S=EQCalm._S;const q=S.world.spots.find(s=>s.id==='s2');const me_=S.players.get(S.me);me_.x=q.x;me_.y=q.y;me_.vx=0;me_.vz=0;S.rest=false}")
            await A.wait_for_timeout(9000)   # เดินอัตโนมัติถูกถอดออก (แตะไม่เดิน) → วางตัวละครแล้วรอเซิร์ฟเวอร์เดินตามทัน
            for _ in range(120):
                if await A.locator('#cl-act[data-mode="fish"]').is_visible(): break
                await A.wait_for_timeout(200)
            await A.wait_for_timeout(300)
            chk(await A.locator('#cl-act[data-mode="fish"]').is_visible(), f'[{w}] ไม่ขึ้นปุ่มตกปลาที่ท่าเรือ')
            # เครื่องทดสอบไม่มี GPU (เฟรมละหลายร้อย ms) → คลิกจาก Playwright มาช้ากว่าหน้าต่าง 2 วิ · ให้หน้าเว็บกดปุ่มจริง (#cl-act) เองทันทีที่ปลากินเบ็ด
            await A.evaluate("()=>{const o=EQCalm.onMessage;EQCalm.onMessage=(m)=>{o(m);if(m.type==='calm:bite'){window.__biteMode=document.querySelector('#cl-act').dataset.mode;document.querySelector('#cl-act').click()}}}")
            await A.click('#cl-act'); await A.wait_for_timeout(800)
            for _ in range(20):
                rod = await B.evaluate("(i)=>{const p=EQCalm._S.players.get(i);return !!(p.pose&&p.pose.kind==='fish'&&p.obj.userData.fish&&p.obj.userData.fish.visible)}", ida)
                if rod: break
                await B.wait_for_timeout(200)
            chk(rod, f'[{w}] อีกฝั่งไม่เห็นคันเบ็ด')
            if w in (390, 1280): await A.screenshot(path=f'{OUT}/calm_fish_{w}.png')
            for _ in range(50):
                if await A.evaluate("()=>window.__biteMode!==undefined"): break
                await A.wait_for_timeout(200)
            chk(await A.evaluate("()=>window.__biteMode") == 'reel', f'[{w}] ปลาไม่กินเบ็ด/ปุ่มไม่เป็นดึงเบ็ด')
            # ปลาติดเบ็ด → ทายคำศัพท์ (เฉลยอยู่ที่เซิร์ฟเวอร์ · เทสต์หาคำตอบจากคลัง Oxford เหมือนคนรู้ศัพท์)
            for _ in range(40):
                if await A.locator('#cl-quiz').is_visible(): break
                await A.wait_for_timeout(200)
            chk(await A.locator('#cl-quiz').is_visible(), f'[{w}] ไม่ขึ้นโจทย์ทายศัพท์')
            qz = await A.evaluate("()=>EQCalm._S.quiz&&EQCalm._S.quiz.q")
            chk(qz and qz.get('kind') in ('en2th', 'th2en', 'spell', 'match') and not await A.locator('#cl-act').is_visible(), f'[{w}] โจทย์ไม่ถูกต้อง/ปุ่มกิจกรรมยังโชว์ {qz}')
            KINDS.add(qz['kind'])
            await A.screenshot(path=f'{OUT}/calm_quiz_{qz["kind"]}_{w}.png')
            exp0 = await A.evaluate("async()=>(await EQApp.api('/auth/me')).user.exp")
            if w == 390:   # ตอบผิดก่อน 1 รอบ: ปลาหลุด + เห็นเฉลย
                await A.wait_for_timeout(700)
                await answer(A, qz, False); await A.wait_for_timeout(900)
                rv = await A.evaluate("()=>((document.querySelector('.cl-quiz-ans')||{}).textContent||'')")
                chk('ยังไม่ถูก' in rv, f'[{w}] ตอบผิดแล้วไม่เห็นเฉลย ({qz["kind"]}) {rv}')
                await A.screenshot(path=f'{OUT}/calm_quiz_wrong_{qz["kind"]}_{w}.png')
                await A.wait_for_timeout(3900)
                await A.evaluate("()=>{window.__biteMode=undefined}")
                await A.click('#cl-act')
                for _ in range(60):
                    if await A.evaluate("()=>!!(EQCalm._S.quiz&&!EQCalm._S.quiz.sent)"): break
                    await A.wait_for_timeout(200)
                qz = await A.evaluate("()=>EQCalm._S.quiz&&EQCalm._S.quiz.q")
                KINDS.add(qz['kind'])
                await A.screenshot(path=f'{OUT}/calm_quiz_{qz["kind"]}_{w}b.png')
            await A.wait_for_timeout(700)   # อ่านโจทย์ (ตอบเร็วกว่า 0.6 วิ = ไม่ได้ EXP หลัก)
            want = 3 + {'en2th': 0, 'th2en': 0, 'spell': 1, 'match': 2}[qz['kind']]
            await answer(A, qz, True)
            for _ in range(20):
                cat = await A.evaluate("()=>{const c=document.querySelector('#cl-catch');return c.hidden?null:c.textContent}")
                if cat: break
                await A.wait_for_timeout(200)
            chk(cat and 'EXP จุดพักใจ' in cat and 'EXP เลเวลหลัก' in cat, f'[{w}] ไม่แสดงปลา/EXP เลเวลหลัก {cat}')
            for _ in range(15):
                img = await A.evaluate("()=>{const i=document.querySelector('#cl-catch img');return !!(i&&i.complete&&i.naturalWidth)}")
                if img: break
                await A.wait_for_timeout(200)
            chk(img, f'[{w}] ภาพปลาบนการ์ดไม่ขึ้น')
            exp1 = await A.evaluate("async()=>(await EQApp.api('/auth/me')).user.exp")
            chk(exp1 - exp0 == want, f'[{w}] EXP เลเวลหลักไม่ตรง ({qz["kind"]} คำ A1 = {want}) {exp0} -> {exp1}')
            await A.screenshot(path=f'{OUT}/calm_catch_{w}.png')
            # กระดานอันดับ: ตัวเองติดอันดับทั้งสองแบบ + สมุดปลามีปลาที่ตกได้
            async def board_ready():
                for _ in range(40):
                    if await A.evaluate("()=>!/กำลังโหลด/.test(document.querySelector('#cl-board .cl-board-body').textContent)"): return
                    await A.wait_for_timeout(250)
            await A.click('[data-cl="board"]'); await board_ready()
            rows = await A.evaluate("()=>[...document.querySelectorAll('#cl-board .cl-rank li')].map(l=>l.textContent)")
            chk(any(na in r for r in rows), f'[{w}] กระดานเลเวลไม่มีตัวเอง {rows[:3]}')
            await A.click('[data-cl-tab="fish"]'); await board_ready()
            rows = await A.evaluate("()=>[...document.querySelectorAll('#cl-board .cl-rank li.me')].map(l=>l.textContent)")
            caughtBoot = cat and 'เก็บขยะ' in cat   # ได้ขยะ = ไม่นับในกระดานนักตกปลา
            chk(caughtBoot or any('1 ตัว' in r for r in rows), f'[{w}] กระดานนักตกปลาไม่นับปลา {rows}')
            await A.click('[data-cl-tab="dex"]'); await board_ready()
            got = await A.evaluate("()=>document.querySelectorAll('#cl-board .cl-dex-card:not(.locked)').length")
            chk(got == 1, f'[{w}] สมุดปลาไม่ตรง {got}')
            await A.wait_for_timeout(600)
            imgs = await A.evaluate("()=>[...document.querySelectorAll('#cl-board .cl-dex-ic img')].map(i=>i.complete&&i.naturalWidth>0)")
            chk(len(imgs) == 19 and all(imgs), f'[{w}] ภาพในสมุดสะสมโหลดไม่ครบ {imgs}')
            await A.click('#cl-board .cl-dex-card:not(.locked)'); await A.wait_for_timeout(500)
            pg = await A.evaluate("()=>{const h=document.querySelector('.cl-dex-page h3');const i=document.querySelector('.cl-dex-big img');return {h:h&&h.textContent,img:!!(i&&i.complete&&i.naturalWidth),ex:!!document.querySelector('.cl-dex-ex')}}")
            chk(pg['h'] and pg['img'] and pg['ex'], f'[{w}] หน้าปลาในสมุดสะสมไม่ครบ {pg}')
            await A.screenshot(path=f'{OUT}/calm_book_page_{w}.png')
            await A.click('[data-cl="dex-back"]'); await A.wait_for_timeout(400)
            await A.screenshot(path=f'{OUT}/calm_board_{w}.png')
            await A.click('[data-cl="board-x"]')
            # แชท
            await A.fill('#cl-input', 'Hello from the calm garden'); await A.press('#cl-input', 'Enter'); await B.wait_for_timeout(900)
            # พิมพ์แชทแล้ว: แถบบนยังอยู่ · หน้าไม่เลื่อน · ภาพ 3 มิติไม่ยืด (ขนาด canvas = ขนาดกล่องฉาก)
            lay = await A.evaluate("""()=>{const c=document.querySelector('.cl-3d');const st=document.querySelector('#cl-stage');const t=document.querySelector('.cl-top').getBoundingClientRect();
              return {sy:scrollY, top:t.top, cw:c.width/devicePixelRatio, ch:c.height/devicePixelRatio, sw:st.clientWidth, sh:st.clientHeight}}""")
            chk(lay['sy'] == 0 and lay['top'] >= 0, f'[{w}] พิมพ์แชทแล้วหน้าเลื่อน {lay}')
            chk(abs(lay['cw'] / max(1, lay['ch']) - lay['sw'] / max(1, lay['sh'])) < 0.03, f'[{w}] ภาพ 3 มิติยืด {lay}')
            bub = await B.evaluate("(i)=>{const b=EQCalm._S.players.get(i).el.querySelector('.cl-bubble');return b.hidden?null:b.textContent}", ida)
            chk(bub == 'Hello from the calm garden', f'[{w}] ฟองคำพูดไม่ขึ้น {bub}')
            log = await B.evaluate("()=>[...document.querySelectorAll('#cl-log-list li')].map(l=>l.textContent)")
            chk(any('Hello from the calm garden' in x for x in log), f'[{w}] ประวัติแชทไม่มีข้อความ')
            chk(await B.locator('#cl-log-list [data-cl-report]').count() >= 1, f'[{w}] ไม่มีปุ่มรายงาน')
            # XSS: ข้อความเป็นตัวอักษรล้วน
            await A.wait_for_timeout(2100)
            await A.fill('#cl-input', '<img src=x onerror=alert(1)>hi'); await A.press('#cl-input', 'Enter'); await B.wait_for_timeout(900)
            chk(await B.locator('#cl-root img[src="x"]').count() == 0, f'[{w}] ข้อความกลายเป็น HTML')
            # ข้อมูลติดต่อ → ถูกปฏิเสธ (ไม่ถึงอีกฝั่ง)
            await A.wait_for_timeout(2100)
            await A.fill('#cl-input', 'call me 0812345678'); await A.press('#cl-input', 'Enter'); await B.wait_for_timeout(900)
            log2 = await B.evaluate("()=>document.querySelector('#cl-log-list').textContent")
            chk('0812345678' not in log2, f'[{w}] เบอร์โทรหลุดถึงอีกฝั่ง')
            # ท่าทาง
            await A.click('[data-cl="emotes"]'); await A.click('[data-cl-emote="wave"]'); await B.wait_for_timeout(700)
            em = await B.evaluate("(i)=>!EQCalm._S.players.get(i).el.querySelector('.cl-emote-ic').hidden", ida)
            chk(em, f'[{w}] อีกฝั่งไม่เห็นท่าทาง')
            # เลเวลใจสงบ
            lv = await A.locator('#cl-lv').inner_text()
            chk(lv.startswith('Lv.'), f'[{w}] ไม่แสดงเลเวลใจสงบ {lv}')
            # EXP ขึ้นทุกวินาที
            e1 = int((await A.locator('#cl-lvtxt').inner_text()).split('/')[0]); await A.wait_for_timeout(3200)
            e2 = int((await A.locator('#cl-lvtxt').inner_text()).split('/')[0])
            chk(2 <= e2 - e1 <= 6 or e2 < e1, f'[{w}] EXP ไม่ขึ้นทุกวินาที {e1} -> {e2}')   # เครื่องทดสอบช้า: ซิงก์กับค่าจริงจากเซิร์ฟเวอร์อาจกระโดด +1–2
            # เลย์เอาต์
            sw = await A.evaluate("()=>[document.documentElement.scrollWidth,document.documentElement.clientWidth]")
            chk(sw[0] <= sw[1], f'[{w}] เลื่อนแนวนอน {sw}')
            tb = await A.locator('.cl-top').bounding_box(); hud = await A.evaluate("()=>{const h=document.getElementById('hud');return h&&h.offsetParent!==null?h.getBoundingClientRect().bottom:0}")
            chk(tb and tb['y'] >= hud - 1, f'[{w}] แถบชื่อ/เลเวลถูก HUD ทับ {tb} {hud}')
            chk(await A.evaluate("()=>scrollY") == 0, f'[{w}] หน้าเลื่อนลง')
            bar = await A.locator('.cl-bar').bounding_box(); vh = A.viewport_size['height']
            chk(bar and bar['y'] + bar['height'] <= vh + 1, f'[{w}] แถบแชทหลุดจอ {bar}')
            await A.screenshot(path=f'{OUT}/calm_{w}.png')
            # ออก → อีกฝั่งเห็นว่าออก
            await A.evaluate("location.hash='#/play'"); await B.wait_for_timeout(1200)
            chk(not await A.evaluate("()=>document.documentElement.classList.contains('cl-lock')"), f'[{w}] ออกแล้วยังล็อกการเลื่อน')
            chk(not await B.evaluate("(i)=>EQCalm._S.players.has(i)", ida), f'[{w}] ออกแล้วยังอยู่ในห้อง')
            chk(not ea and not eb, f'[{w}] JS error {ea[:2]} {eb[:2]}')
            await A.context.close(); await B.context.close()
        await b.close()
        # เครื่องไม่มี WebGL → ฉาก 2 มิติ + ตัวละครวาดแบบเรียบ (ยังเดิน/แชทได้)
        b2 = await p.chromium.launch(args=['--disable-webgl', '--disable-3d-apis'])
        A, ida, ea = await login(b2, 390, 'cn%d' % random.randint(1, 9999999))
        await A.evaluate("location.hash='#/calm'"); await A.wait_for_timeout(4000)
        st = await A.evaluate("(i)=>{const S=EQCalm._S;const p=S.players.get(i);return {g3:!!S.g3, world:!document.querySelector('#cl-world').hidden, flat:!!(p&&p.el.querySelector('.cl-flat'))}}", ida)
        chk(not st['g3'] and st['world'], f'[no-webgl] ไม่กลับไปใช้ฉาก 2 มิติ {st}')
        chk(st['flat'], f'[no-webgl] ไม่มีตัวละครแบบเรียบ {st}')
        box = await A.locator('#cl-stage').bounding_box()
        q0 = await A.evaluate("(i)=>{const p=EQCalm._S.players.get(i);return [p.x,p.y]}", ida)
        await A.mouse.click(box['x'] + box['width'] * 0.3, box['y'] + box['height'] * 0.55); await A.wait_for_timeout(500)
        q1 = await A.evaluate("(i)=>{const p=EQCalm._S.players.get(i);return [p.x,p.y]}", ida)
        chk(abs(q1[0] - q0[0]) < 1 and abs(q1[1] - q0[1]) < 1, f'[no-webgl] แตะจอแล้วเดิน {q0} {q1}')
        await A.evaluate("()=>{document.activeElement&&document.activeElement.blur()}")
        await A.keyboard.down('d'); await A.wait_for_timeout(500)
        chk(await A.evaluate("(i)=>EQCalm._S.players.get(i).el.classList.contains('walking')", ida), '[no-webgl] เดินด้วยปุ่มไม่ได้')
        await A.keyboard.up('d')
        chk(not ea, f'[no-webgl] JS error {ea[:2]}')
        await b2.close()
    print('แบบคำถามที่ทดสอบในเบราว์เซอร์:', sorted(KINDS)); print(f'{ok}/{ok + len(fails)} ผ่าน'); [print('FAIL', f) for f in fails]
    sys.exit(1 if fails else 0)
asyncio.run(main())
