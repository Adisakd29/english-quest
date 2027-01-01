"""v1.41.4 (แพตช์เดิม) ร้านเบ็ด — ผู้เล่นจริงในเบราว์เซอร์ที่ 4 ความกว้าง
   เปิดร้านจากปุ่มบนแถบ · 4 คัน (ไม้ไผ่ใส่อยู่) · ยอด Coin ตรงฐานข้อมูล · ซื้อต้องกดยืนยัน · Coin ไม่พอ = บอก ไม่ตัด
   ซื้อแล้วใส่ทันที · ยอดลดจริง · สมุดสะสมบอก "ต้องใช้เบ็ด…" · ตกปลาแล้วคันเบ็ด 3D เป็นสีของเบ็ดที่ซื้อ · ไม่ล้นจอ · ไม่มี JS error
   รัน: CALM_SHOTS=<dir> python3 test/e2e/calm_rodshop_e2e.py (เซิร์ฟเวอร์ dev :3100 · ฐานข้อมูล eq_dev)"""
import asyncio, os, random, subprocess
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ns = {'__file__': os.path.join(HERE, 'calm_lobby_e2e.py')}
exec(open(ns['__file__']).read().replace('asyncio.run(main())', ''), ns)
OUT = os.environ.get('CALM_SHOTS', '/tmp')


def sql(q):
    return subprocess.run(['psql', 'postgresql://postgres:postgres@localhost:5432/eq_dev', '-tAc', q], capture_output=True, text=True).stdout.strip()


async def run(b, w):
    ok, fails = 0, []
    def chk(c, m):
        nonlocal ok
        if c: ok += 1
        else: fails.append(m)
    touch = w == 390
    A, uid, errs = await ns['login'](b, w, 'rs%d' % random.randint(1, 9999999), touch=touch)
    # Coin ทดสอบ (บัญชีทดสอบในฐานข้อมูล dev เท่านั้น)
    sql(f"INSERT INTO coin_wallets (user_id, balance) VALUES ({uid}, 500) ON CONFLICT (user_id) DO UPDATE SET balance = 500")
    await A.evaluate("location.hash='#/calm'")
    for _ in range(80):
        if await A.evaluate("()=>!!(window.EQCalm&&EQCalm._S.joined&&EQCalm._S.world&&EQCalm._S.g3)"): break
        await A.wait_for_timeout(250)
    # v1.41.5 (แพตช์เดิม): ไม่มีปุ่มร้านเบ็ดบนแถบแล้ว → เดินไปที่ร้านในแมป แล้วกดปุ่ม "ร้านเบ็ด"
    chk(await A.locator('.cl-top [data-cl="rods"]').count() == 0, f'[{w}] ยังมีปุ่มร้านเบ็ดบนแถบ')
    shop = await A.evaluate("()=>EQCalm._S.world.shop")
    chk(bool(shop), f'[{w}] แมปไม่มีร้านเบ็ด')
    await A.evaluate("()=>{const S=EQCalm._S;const q=S.world.shop;const me_=S.players.get(S.me);me_.x=q.x;me_.y=q.y+95;me_.vx=0;me_.vz=0;S.rest=false;S.g3.cam.yaw=0}")
    for _ in range(40):
        if await A.locator('#cl-act[data-mode="shop"]').is_visible(): break
        await A.wait_for_timeout(200)
    chk(await A.locator('#cl-act[data-mode="shop"]').is_visible() and 'ร้านเบ็ด' in (await A.locator('#cl-act').inner_text()), f'[{w}] ยืนหน้าร้านแต่ไม่มีปุ่มร้านเบ็ด')
    await A.wait_for_timeout(800)
    await A.screenshot(path=f'{OUT}/rods_{w}_stall.png')
    await A.click('#cl-act', force=True)
    for _ in range(40):
        if await A.evaluate("()=>!document.querySelector('#cl-board').hidden&&document.querySelectorAll('.cl-rods .cl-rod').length===4"): break
        await A.wait_for_timeout(250)
    else:
        print('DBG', await A.evaluate("()=>{const b=document.querySelector('#cl-board');return [b.hidden, EQCalm._S.boardOpen, b.querySelector('.cl-board-body').innerHTML.slice(0,200)]}"))
    cards = await A.evaluate("()=>[...document.querySelectorAll('.cl-rod')].map(li=>({t:li.querySelector('b').textContent,eq:li.classList.contains('eq'),img:li.querySelector('img').naturalWidth>0,btn:li.querySelector('button').textContent.trim()}))")
    chk(len(cards) == 4, f'[{w}] การ์ดเบ็ด {len(cards)}')
    chk(cards and cards[0]['eq'] and 'ใช้อยู่' in cards[0]['btn'], f'[{w}] ไม้ไผ่ไม่ได้ใส่อยู่ {cards[:1]}')
    await A.wait_for_timeout(600)
    imgs = await A.evaluate("()=>[...document.querySelectorAll('.cl-rod img')].every(i=>i.complete&&i.naturalWidth>0)")
    chk(imgs, f'[{w}] ภาพเบ็ดไม่ขึ้น')
    bal = await A.evaluate("()=>document.querySelector('.cl-rod-head [data-coin-balance]').textContent")
    chk(bal.replace(',', '') == '500', f'[{w}] ยอด Coin ในร้าน {bal}')
    # v1.41.5 (แพตช์เดิม) เปิดจากร้านในแมป = หน้าขายเบ็ดอย่างเดียว (ไม่มีแท็บเลเวลใจสงบ/นักตกปลา/สมุดสะสม)
    solo = await A.evaluate("()=>({tabs:getComputedStyle(document.querySelector('#cl-board .cl-tabs')).display,title:document.querySelector('#cl-board .cl-board-head b').textContent.trim(),vis:[...document.querySelectorAll('#cl-board [data-cl-tab]')].filter(b=>b.offsetParent).length})")
    chk(solo['tabs'] == 'none' and solo['vis'] == 0 and solo['title'] == 'ร้านเบ็ด', f'[{w}] ร้านเบ็ดยังมีเมนูอื่น {solo}')
    await A.screenshot(path=f'{OUT}/rods_{w}_shop.png')
    # Coin ไม่พอ (คาร์บอน 1,200) → ข้อความบอก · ไม่มีปุ่มยืนยัน · ไม่ตัด
    await A.click('[data-cl-rodask="carbon"]', force=True); await A.wait_for_timeout(300)
    m = await A.evaluate("()=>document.querySelector('#cl-rod-msg').textContent")
    chk('ไม่พอ' in m and not await A.locator('[data-cl-rodbuy="carbon"]').count(), f'[{w}] Coin ไม่พอแต่ไม่บอก {m}')
    # ซื้อไฟเบอร์กลาส: กดครั้งแรก = ถามยืนยัน (ยังไม่ตัด) · กดยืนยัน = ซื้อ + ใส่
    await A.click('[data-cl-rodask="fiberglass"]', force=True); await A.wait_for_timeout(300)
    chk(await A.locator('[data-cl-rodbuy="fiberglass"]').count() == 1, f'[{w}] ไม่มีปุ่มยืนยันซื้อ')
    chk(sql(f"SELECT balance FROM coin_wallets WHERE user_id={uid}") == '500', f'[{w}] ยังไม่ยืนยันแต่ตัด Coin แล้ว')
    await A.screenshot(path=f'{OUT}/rods_{w}_confirm.png')
    await A.click('[data-cl-rodbuy="fiberglass"]', force=True)
    for _ in range(30):
        if await A.locator('.cl-rod.eq [data-cl-rodask], .cl-rod:nth-child(2).eq').count(): break
        await A.wait_for_timeout(200)
    st = await A.evaluate("()=>({eq:[...document.querySelectorAll('.cl-rod')].findIndex(li=>li.classList.contains('eq')),bal:document.querySelector('.cl-rod-head [data-coin-balance]').textContent,msg:document.querySelector('#cl-rod-msg').textContent})")
    chk(st['eq'] == 1, f'[{w}] ซื้อแล้วไม่ได้ใส่ {st}')
    chk(st['bal'] == '100' and sql(f"SELECT balance FROM coin_wallets WHERE user_id={uid}") == '100', f'[{w}] ยอดหลังซื้อ {st}')
    chk('ซื้อ' in st['msg'], f'[{w}] ไม่มีข้อความซื้อสำเร็จ {st}')
    chk(sql(f"SELECT count(*) FROM coin_transactions WHERE user_id={uid} AND type='CALM_ROD' AND amount=-400") == '1', f'[{w}] ไม่มีประวัติ Coin')
    await A.screenshot(path=f'{OUT}/rods_{w}_bought.png')
    # สมุดสะสม: ปูนา (ไฟเบอร์) ไม่ต้องขึ้นป้าย? — ยังไม่ได้ตก แต่บอกระดับเบ็ดทุกชนิดที่ > ไม้ไผ่
    await A.click('[data-cl="board-x"]', force=True); await A.wait_for_timeout(300)
    await A.click('[data-cl="board"]', force=True); await A.wait_for_timeout(300)   # ปุ่มถ้วยรางวัล = มีแท็บครบ
    chk(await A.evaluate("()=>getComputedStyle(document.querySelector('#cl-board .cl-tabs')).display!=='none'"), f'[{w}] ปุ่มถ้วยรางวัลไม่มีแท็บ')
    await A.click('[data-cl-tab="dex"]', force=True); await A.wait_for_selector('.cl-dex', timeout=8000); await A.wait_for_timeout(500)
    need = await A.evaluate("()=>[...document.querySelectorAll('.cl-need-rod')].map(x=>x.textContent.trim())")
    chk(len(need) == 9 and any('ทองคำ' in x for x in need), f'[{w}] ป้ายต้องใช้เบ็ด {need}')
    n_cards = await A.evaluate("()=>document.querySelectorAll('.cl-dex-card').length")
    chk(n_cards == 19, f'[{w}] สมุดมี {n_cards} ช่อง')
    await A.screenshot(path=f'{OUT}/rods_{w}_dex.png')
    ov = await A.evaluate("()=>document.documentElement.scrollWidth<=innerWidth+1")
    chk(ov, f'[{w}] ล้นแนวนอน')
    # ปิดกระดาน → ไปจุดตกปลา → เหวี่ยง → คันเบ็ดสีไฟเบอร์กลาส (ขาว)
    await A.click('[data-cl="board-x"]', force=True); await A.wait_for_timeout(300)
    await A.evaluate("()=>{const S=EQCalm._S;const q=S.world.spots.find(s=>s.id==='s4');const me_=S.players.get(S.me);me_.x=q.x;me_.y=q.y;me_.vx=0;me_.vz=0;S.rest=false}")
    await A.wait_for_timeout(9000)   # เดินอัตโนมัติถูกถอดออก (แตะไม่เดิน) → วางตัวละครแล้วรอเซิร์ฟเวอร์เดินตามทัน
    for _ in range(150):
        if await A.locator('#cl-act[data-mode="fish"]').is_visible(): break
        await A.wait_for_timeout(200)
    await A.click('#cl-act', force=True)
    col = None
    for i in range(60):
        if i % 10 == 9 and await A.locator('#cl-act[data-mode="fish"]').is_visible(): await A.click('#cl-act', force=True)   # คลิกตอนยังเดินอยู่ = ไม่นับ → คลิกซ้ำ
        col = await A.evaluate("()=>{const S=EQCalm._S;const p=S.players.get(S.me);const f=p.obj&&p.obj.userData.fish;return p.pose&&p.pose.kind==='fish'&&f&&f.visible?{c:f.userData.rod.material.color.getHexString(),rod:p.pose.rod}:null}")
        if col: break
        await A.wait_for_timeout(250)
    chk(col and col['rod'] == 'fiberglass' and col['c'] == 'e8eef6', f'[{w}] สีคันเบ็ด {col}')
    await A.evaluate("()=>{const S=EQCalm._S;S.g3.cam.yaw=0.5}"); await A.wait_for_timeout(1500)
    await A.screenshot(path=f'{OUT}/rods_{w}_fishing.png')
    # ความยากตามระดับเบ็ด: ปลากินเบ็ด → ดึงอัตโนมัติ (จับเวลาด้วย onMessage) → หัวโจทย์บอกเบ็ด + เวลาที่สั้นลง
    await A.evaluate("()=>{const o=EQCalm.onMessage;EQCalm.onMessage=(m)=>{o(m);if(m.type==='calm:bite')document.querySelector('#cl-act').click();if(m.type==='calm:quiz')window.__q=m}}")
    qh = None
    for i in range(12):
        await A.evaluate("()=>{window.__q=null}")
        for _ in range(60):
            qh = await A.evaluate("()=>window.__q&&!document.querySelector('#cl-quiz').hidden?{rod:window.__q.rod,secs:window.__q.secs,kind:window.__q.kind,txt:(document.querySelector('.cl-quiz-rod')||{}).textContent||''}:null")
            if qh: break
            await A.wait_for_timeout(250)
        if qh: break
        if await A.locator('#cl-act[data-mode="fish"]').is_visible(): await A.click('#cl-act', force=True)   # หลุด (ดึงช้าเพราะเครื่องทดสอบช้า) → เหวี่ยงใหม่
    base = {'en2th': 15, 'th2en': 15, 'spell': 25, 'match': 25}
    chk(qh and qh['rod'] == 2 and 'ไฟเบอร์กลาส' in qh['txt'] and qh['secs'] == max(8, int(base[qh['kind']] * 0.9 + 0.5)), f'[{w}] หัวโจทย์ไม่บอกเบ็ด/เวลา {qh}')
    if qh: await A.screenshot(path=f'{OUT}/rods_{w}_quiz.png')
    chk(not errs, f'[{w}] JS error {errs[:2]}')
    await A.context.close()
    return ok, fails


async def main():
    tot, allf = 0, []
    async with async_playwright() as p:
        b = await p.chromium.launch(args=ns['ARGS'])
        for w in [int(x) for x in os.environ.get('CALM_WIDTHS', '390,820,1280,1920').split(',')]:
            ok, f = await run(b, w); tot += ok; allf += f
            print(w, ok, f, flush=True)
        await b.close()
    print('PASS', tot, 'FAIL', len(allf))
    for f in allf: print(' -', f)

asyncio.run(main())
