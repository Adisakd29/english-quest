"""v1.41.5 (แพตช์เดิม) จุดพักใจ — แปลงผัก + ร้านเมล็ดพืช (ผู้เล่นจริงในเบราว์เซอร์ · เซิร์ฟเวอร์ :3100 · ฐานข้อมูล eq_dev)
   เดินไปร้านเมล็ด → ปุ่ม "ร้านเมล็ดพืช" → ซื้อแครอท 2 เมล็ด (Coin ลดจริง) → เดินไปแปลง → ปลูก → ต้นไม้ขึ้นในฉาก 3 มิติ
   → รดน้ำ = โจทย์ (ตอบผิด 1 ครั้ง: ไม่โต · ตอบถูก: โต) → รดจนครบ → เก็บเกี่ยว → การ์ดผลผลิต + สมุดสะสมผัก
   · แผงไม่ล้นจอ · ไม่มี JS error · ภาพหน้าจอทุกความกว้าง
   ระหว่างรอ "ดินยังชื้น" (cooldown) เทสต์ตั้ง next_at = ตอนนี้ ในฐานข้อมูล dev เพื่อไม่ต้องรอจริง 45 วิ (ตรรกะรอถูกทดสอบใน test/calm.test.js แล้ว)
   python3 test/e2e/calm_garden_e2e.py   (CALM_WIDTHS=390,1280 · CALM_SHOTS=โฟลเดอร์ภาพ)"""
import asyncio, json, collections, random, os, subprocess
from playwright.async_api import async_playwright
ns = {'__file__': os.path.join(os.path.dirname(os.path.abspath(__file__)), 'calm_lobby_e2e.py')}
exec(open(ns['__file__']).read().replace('asyncio.run(main())', ''), ns)
OUT = os.environ.get('CALM_SHOTS', '/tmp')
WIDTHS = [int(x) for x in os.environ.get('CALM_WIDTHS', '390,820,1280,1920').split(',')]
POS = collections.defaultdict(set)
for _x in json.load(open(os.path.join(os.path.dirname(__file__), '..', '..', 'data', 'oxford', 'senses.json'))):
    POS[_x['headword'].lower()].add(_x['pos'])
POS_TH = {'คำนาม': 'noun', 'คำกริยา': 'verb', 'คำคุณศัพท์': 'adjective', 'คำกริยาวิเศษณ์': 'adverb'}
TH = ns['TH']


def sql(q):
    return subprocess.run(['su', 'postgres', '-c', f'psql -d eq_dev -tAc "{q}"'], capture_output=True, text=True).stdout.strip()


def solve(qz):
    k = qz['kind']
    if k == 'sent':   # ตัวลวงเป็นชนิดคำอื่นเสมอ → คำตอบคือคำเดียวที่เป็นชนิดเดียวกับโจทย์
        want = POS_TH.get(qz.get('posTh'))
        return [i for i, o in enumerate(qz['options']) if want in POS.get(o.lower(), set())][:1]
    if k == 'spell' and qz.get('scramble'):
        for word, ths in TH.items():
            if qz['prompt'] in ths and sorted(word) == sorted(qz['tiles']): return list(word)
        return []
    return ns['solve'](qz)


async def answer(A, qz, correct):
    k = qz['kind']; sol = solve(qz)
    if k == 'sent':
        i = sol[0] if sol else 0
        await A.click(f'[data-cl-ans="{i if correct else (i + 1) % 4}"]', force=True); return sol
    if k == 'spell' and qz.get('scramble'):
        letters = sol if correct else sol[::-1]
        used = set()
        for c in letters:
            n = next(n for n, t in enumerate(qz['tiles']) if t == c and n not in used); used.add(n)
            await A.click(f'[data-cl-tile="{n}"]', force=True); await A.wait_for_timeout(110)
        return sol
    await ns['answer'](A, qz, correct); return ns['solve'](qz)


async def goto(A, x, y):
    """ย้ายตัวเอง แล้วรอให้เซิร์ฟเวอร์รู้ตำแหน่ง (เดินด้วยความเร็วจริง)"""
    await A.evaluate(f"()=>{{const S=EQCalm._S;const m=S.players.get(S.me);m.x={x};m.y={y};m.gx={x};m.gy={y};S.rest=false}}")
    await A.wait_for_timeout(9000)


async def run(b, w, R):
    def chk(c, m):
        R['n'] += 1
        if not c: R['fail'].append(m); print('FAIL', m)
    name = 'gd%d' % random.randint(1, 9999999)
    A, uid, errs = await ns['login'](b, w, name, touch=w < 700)
    await A.evaluate("location.hash='#/calm'")
    for _ in range(120):
        if await A.evaluate("()=>!!(window.EQCalm&&EQCalm._S.joined&&EQCalm._S.g3&&EQCalm._S.garden)"): break
        await A.wait_for_timeout(250)
    chk(await A.evaluate("()=>!!EQCalm._S.garden&&EQCalm._S.garden.plots.length===6"), f'[{w}] โหลดแปลงผักไม่ได้')
    sql(f"INSERT INTO coin_wallets (user_id, balance) VALUES ({uid}, 300) ON CONFLICT (user_id) DO UPDATE SET balance = 300")
    # ---- ร้านเมล็ดพืช ----
    await goto(A, -460, 1080)
    for _ in range(30):
        if await A.evaluate("()=>document.querySelector('#cl-act').dataset.mode") == 'seeds': break
        await A.wait_for_timeout(300)
    chk(await A.evaluate("()=>document.querySelector('#cl-act').dataset.mode") == 'seeds', f'[{w}] ไม่ขึ้นปุ่มร้านเมล็ดพืช')
    await A.screenshot(path=f'{OUT}/garden_shop3d_{w}.png')
    await A.click('#cl-act')
    await A.wait_for_selector('[data-cl-seedask="carrot"]', timeout=8000)
    solo = await A.evaluate("()=>({tabs:getComputedStyle(document.querySelector('#cl-board .cl-tabs')).display,title:document.querySelector('#cl-board .cl-board-head b').textContent.trim()})")
    chk(solo['tabs'] == 'none' and solo['title'] == 'ร้านเมล็ดพืช', f'[{w}] ร้านเมล็ดยังมีแท็บอื่น/หัวข้อผิด {solo}')
    await A.wait_for_timeout(800)
    imgs = await A.evaluate("()=>[...document.querySelectorAll('#cl-board img.cl-crop-ic')].map(i=>[i.getAttribute('src').split('?')[0].split('/').pop(),i.complete&&i.naturalWidth>0])")
    chk(len(imgs) == 8 and all(ok for _, ok in imgs), f'[{w}] ภาพผัก AI ไม่ขึ้นครบ {imgs}')
    bal0 = await A.evaluate("()=>EQCalm._S.garden.balance")
    await A.click('[data-cl-seedask="carrot"]'); await A.wait_for_timeout(200)
    chk(await A.locator('[data-cl-seedbuy="carrot"]').count() == 1, f'[{w}] ไม่มีปุ่มยืนยันซื้อ')
    await A.screenshot(path=f'{OUT}/garden_seeds_{w}.png')
    await A.click('[data-cl-seedbuy="carrot"]')
    for _ in range(20):
        if 'ซื้อเมล็ด' in (await A.text_content('#cl-seed-msg') or ''): break
        await A.wait_for_timeout(250)
    chk('ได้เมล็ดแครอทแล้ว' in (await A.text_content('#cl-seed-msg') or ''), f'[{w}] ข้อความซื้อสำเร็จไม่ขึ้น')
    chk(int(sql(f"SELECT balance FROM coin_wallets WHERE user_id={uid}")) == bal0 - 200, f'[{w}] Coin ไม่ลด 200')
    chk(sql(f"SELECT count FROM calm_seeds WHERE user_id={uid} AND seed_id='carrot'") == '1', f'[{w}] เมล็ดไม่เข้า')
    ct = await A.evaluate("()=>{const li=[...document.querySelectorAll('.cl-seed')].find(l=>l.textContent.includes('แครอท'));return li?li.textContent:''}")
    chk('มีแล้ว' in ct, f'[{w}] ซื้อแล้วปุ่มไม่เปลี่ยนเป็น "มีแล้ว"')
    ov = await A.evaluate("()=>{const b=document.querySelector('#cl-board').getBoundingClientRect();return {l:b.left,r:b.right,w:innerWidth,sx:document.documentElement.scrollWidth}}")
    chk(ov['l'] >= 0 and ov['r'] <= ov['w'] + 0.5 and ov['sx'] <= ov['w'], f'[{w}] แผงร้านล้นจอ {ov}')
    await A.click('[data-cl="board-x"]')
    # ---- ปลูก ----
    # เดินเข้าทางประตูข้าง (ขวา) ด้วยคีย์บอร์ดจริง: รั้ว/แปลงกันไม่ให้ทะลุ แต่ทางเดินกลางเดินได้
    if w >= 700:
        await goto(A, -100, 1230)
        await A.evaluate("()=>{const c=EQCalm._S.g3.cam;c.yaw=0}")
        x0 = await A.evaluate("()=>EQCalm._S.players.get(EQCalm._S.me).x")
        await A.keyboard.down('a'); await A.wait_for_timeout(3500); await A.keyboard.up('a'); await A.wait_for_timeout(400)
        st = await A.evaluate("()=>{const S=EQCalm._S;const m=S.players.get(S.me);return {x:m.x,y:m.y}}")
        chk(st['x'] < -250 and x0 > -150, f'[{w}] เดินเข้าประตูสวนไม่ได้ {x0}->{st}')
        inbed = await A.evaluate("()=>{const S=EQCalm._S;const m=S.players.get(S.me);const X=(m.x-800)/100,Z=(m.y-645)/100*1.6;return S.world.garden.plots.some(p=>Math.abs((p.x-800)/100-X)<0.5&&Math.abs((p.y-645)/100*1.6-Z)<0.5)}")
        chk(not inbed, f'[{w}] เดินทะลุเข้าไปในแปลง')
    P0 = await A.evaluate("()=>EQCalm._S.world.garden.plots[0]")
    await goto(A, P0['x'], P0['y'] - 58)   # ยืนหน้าแปลง (แปลงยกพื้นเดินทะลุไม่ได้)
    for _ in range(30):
        if await A.evaluate("()=>document.querySelector('#cl-act').dataset.mode") == 'plant': break
        await A.wait_for_timeout(300)
    chk(await A.evaluate("()=>document.querySelector('#cl-act').dataset.mode") == 'plant', f'[{w}] ไม่ขึ้นปุ่มปลูกผัก')
    await A.click('#cl-act')
    await A.wait_for_selector('[data-cl-plant="carrot"]', timeout=8000)
    chk(await A.locator('[data-cl-plant="tomato"]').is_disabled(), f'[{w}] เมล็ดที่ไม่มีกดได้')
    solo = await A.evaluate("()=>({tabs:getComputedStyle(document.querySelector('#cl-board .cl-tabs')).display,title:document.querySelector('#cl-board .cl-board-head b').textContent.trim()})")
    chk(solo['tabs'] == 'none' and solo['title'] == 'แปลงผัก', f'[{w}] หน้าปลูกผักยังมีแท็บอื่น {solo}')
    await A.screenshot(path=f'{OUT}/garden_plant_{w}.png')
    await A.click('[data-cl-plant="carrot"]')
    for _ in range(30):
        if await A.evaluate("()=>{const p=EQCalm._S.garden.plots[0];return p.seed==='carrot'}"): break
        await A.wait_for_timeout(250)
    chk(sql(f"SELECT seed_id||'/'||waters||'/'||need FROM calm_garden WHERE user_id={uid} AND plot=0") == 'carrot/0/3', f'[{w}] ปลูกไม่ลงฐานข้อมูล')
    chk(sql(f"SELECT count FROM calm_seeds WHERE user_id={uid} AND seed_id='carrot'") == '1', f'[{w}] ปลูกแล้วเมล็ดต้องไม่ลด (ปลูกได้ไม่จำกัด)')
    chk(await A.evaluate("()=>document.querySelector('#cl-board').hidden"), f'[{w}] ปลูกแล้วแผงไม่ปิด')
    # ---- รดน้ำ: ผิด 1 ครั้ง แล้วถูกจนครบ ----
    done_kinds = []
    for step, correct in enumerate([False, True, True, True]):
        sql(f"UPDATE calm_garden SET next_at = NOW() WHERE user_id={uid}")
        if step: await A.evaluate("()=>{const p=EQCalm._S.garden.plots[0];p.waitMs=0}")   # ข้ามรอในเครื่อง (ฐานข้อมูลตั้งแล้ว)
        for _ in range(20):
            if (await A.evaluate("()=>document.querySelector('#cl-act').dataset.mode")) == 'water': break
            await A.wait_for_timeout(250)
        chk(await A.evaluate("()=>document.querySelector('#cl-act').dataset.mode") == 'water', f'[{w}] ไม่ขึ้นปุ่มรดน้ำ (ครั้ง {step})')
        await A.click('#cl-act')
        for _ in range(40):
            qz = await A.evaluate("()=>EQCalm._S.quiz&&EQCalm._S.quiz.q")
            if qz: break
            await A.wait_for_timeout(200)
        chk(bool(qz) and qz.get('src') == 'garden', f'[{w}] ไม่ขึ้นโจทย์รดน้ำ')
        if not qz: break
        head = await A.text_content('#cl-quiz .cl-quiz-head')
        chk('รดน้ำแครอท' in head, f'[{w}] หัวโจทย์ไม่ใช่รดน้ำ: {head}')
        done_kinds.append(('scramble' if qz.get('scramble') else qz['kind']))
        if step == 1: await A.screenshot(path=f'{OUT}/garden_quiz_{w}.png')
        await A.wait_for_timeout(800)
        sol = await answer(A, qz, correct)
        chk(bool(sol), f'[{w}] เทสต์หาคำตอบไม่ได้ {qz}')
        for _ in range(40):
            if await A.evaluate("()=>!EQCalm._S.quiz"): break
            await A.wait_for_timeout(200)
        await A.wait_for_timeout(600)
        wt = int(sql(f"SELECT waters FROM calm_garden WHERE user_id={uid} AND plot=0") or -1)
        chk(wt == max(0, step), f'[{w}] รดน้ำครั้ง {step} ({"ถูก" if correct else "ผิด"}) waters={wt}')
        if step == 0:
            await A.wait_for_timeout(2600)
            lab = await A.evaluate("()=>document.querySelector('#cl-act').textContent")
            chk('รดน้ำได้ใน' in lab, f'[{w}] ตอบผิดแล้วไม่ขึ้นเวลารอ: {lab}')
        if step == 2:
            await A.wait_for_timeout(2600)
            await A.evaluate("()=>{const c=EQCalm._S.g3.cam;c.yaw=0.5;c.pitch=0.5;c.zoom=0.75}"); await A.wait_for_timeout(1500)
            await A.screenshot(path=f'{OUT}/garden_growing_{w}.png')
            nsp = await A.evaluate("()=>EQCalm._S.g3.scene.children.filter(o=>o.isGroup).flatMap(g=>g.children).filter(c=>c.isSprite&&c.userData.plant&&c.visible&&c.material.map&&c.material.map.image&&String(c.material.map.image.src).includes('plant_carrot_young')).length")
            chk(nsp == 4, f'[{w}] ต้นแครอทจริง (ภาพ) ไม่ขึ้น 4 ต้น: {nsp}')
    R['kinds'].update(done_kinds)
    # ---- เก็บเกี่ยว ----
    await A.wait_for_timeout(2600)
    for _ in range(20):
        if (await A.evaluate("()=>document.querySelector('#cl-act').dataset.mode")) == 'harvest': break
        await A.wait_for_timeout(250)
    chk(await A.evaluate("()=>document.querySelector('#cl-act').dataset.mode") == 'harvest', f'[{w}] ไม่ขึ้นปุ่มเก็บเกี่ยว')
    await A.evaluate("()=>{const c=EQCalm._S.g3.cam;c.yaw=0.5;c.pitch=0.5;c.zoom=0.75}"); await A.wait_for_timeout(1500)
    await A.screenshot(path=f'{OUT}/garden_ready_{w}.png')
    n3d = await A.evaluate("()=>EQCalm._S.g3.scene.children.filter(o=>o.isGroup).flatMap(g=>g.children).filter(c=>c.isSprite&&c.userData.plant&&c.visible&&String(c.material.map.image&&c.material.map.image.src).includes('plant_carrot_ripe')).length")
    chk(n3d == 4, f'[{w}] ต้นแครอทพร้อมเก็บ (ภาพ) ไม่ขึ้น 4 ต้น: {n3d}')
    calm0 = int(sql(f"SELECT exp FROM user_calm WHERE user_id={uid}") or 0)
    await A.click('#cl-act')
    await A.wait_for_selector('#cl-catch:not([hidden])', timeout=8000)
    txt = await A.text_content('#cl-catch')
    chk('Carrot' in txt and '+45 EXP' in txt, f'[{w}] การ์ดเก็บเกี่ยว: {txt}')
    await A.screenshot(path=f'{OUT}/garden_harvest_{w}.png')
    chk(sql(f"SELECT count FROM calm_crops WHERE user_id={uid} AND crop_id='carrot'") == '1', f'[{w}] สมุดสะสมไม่บันทึก')
    chk(sql(f"SELECT count(*) FROM calm_garden WHERE user_id={uid}") == '0', f'[{w}] แปลงไม่ว่างหลังเก็บ')
    chk(int(sql(f"SELECT exp FROM user_calm WHERE user_id={uid}") or 0) >= calm0 + 45, f'[{w}] EXP จุดพักใจไม่เพิ่ม')
    # สมุดสะสมผัก
    await A.wait_for_timeout(4500)
    await A.evaluate("()=>document.querySelector('[data-cl=\"board\"]')&&document.querySelector('[data-cl=\"board\"]').click()")
    await A.wait_for_selector('[data-cl-tab="garden"]', timeout=6000)
    solo = await A.evaluate("()=>({tabs:getComputedStyle(document.querySelector('#cl-board .cl-tabs')).display,title:document.querySelector('#cl-board .cl-board-head b').textContent.trim()})")
    chk(solo['tabs'] != 'none' and 'กระดานอันดับ' in solo['title'], f'[{w}] ปุ่มถ้วยรางวัลไม่มีแท็บ {solo}')
    await A.click('[data-cl-tab="garden"]')
    await A.wait_for_selector('[data-cl-crop="carrot"]', timeout=8000)
    await A.screenshot(path=f'{OUT}/garden_board_{w}.png')
    await A.click('[data-cl-crop="carrot"]'); await A.wait_for_timeout(400)
    chk('Rabbits like to eat carrots.' in (await A.text_content('#cl-board')), f'[{w}] หน้าผักไม่มีประโยคตัวอย่าง')
    ov = await A.evaluate("()=>({sx:document.documentElement.scrollWidth,w:innerWidth})")
    chk(ov['sx'] <= ov['w'], f'[{w}] ล้นแนวนอน {ov}')
    chk(not errs, f'[{w}] JS error {errs[:3]}')
    await A.context.close()


async def main():
    R = {'n': 0, 'fail': [], 'kinds': set()}
    async with async_playwright() as p:
        b = await p.chromium.launch(args=ns['ARGS'])
        for w in WIDTHS: await run(b, w, R)
        await b.close()
    print('แบบโจทย์ที่เจอตอนรดน้ำ:', sorted(R['kinds']))
    print(f"{R['n'] - len(R['fail'])}/{R['n']} ผ่าน")
    for f in R['fail']: print('FAIL', f)

asyncio.run(main())
