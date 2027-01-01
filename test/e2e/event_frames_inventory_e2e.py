"""v1.40.0 ของจากกิจกรรมต้องเห็นในหน้า ตกแต่งโปรไฟล์ (#/frames) — เดิมแลกพวงหรีดคริสต์มาสแล้วหาไม่เจอ (หน้านี้ไม่มีหมวดของกิจกรรม)
   แลกจริงผ่าน API ร้านคริสต์มาส (Token ทดสอบใส่ให้บัญชีทดสอบใหม่บน DB dev เท่านั้น) → เปิด #/frames → เห็นในหมวด "จากกิจกรรม" → ใส่ได้ → ผู้ใช้ที่ไม่มีไม่เห็น
   python3 test/e2e/event_frames_inventory_e2e.py   (เซิร์ฟเวอร์ :3100 · DATABASE_URL ของ dev)"""
import asyncio, os, random, subprocess, sys
from playwright.async_api import async_playwright
DB = os.environ.get('DATABASE_URL', 'postgresql://postgres:postgres@localhost:5432/eq_dev')
REG = """async (n)=>{const r=await fetch('/api/auth/register',{credentials:'omit',method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:n,email:n+'@gmail.com',password:'password123'})});return r.json()}"""
def sql(q): return subprocess.run(['psql', DB, '-tAc', q], capture_output=True, text=True, check=True).stdout.strip()
async def main():
    ok = 0; fails = []
    def chk(c, m):
        nonlocal ok
        if c: ok += 1
        else: fails.append(m)
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for w in (390, 820, 1280, 1920):
            pg = await b.new_page(viewport={'width': w, 'height': 900}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto('http://localhost:3100'); await pg.wait_for_load_state('networkidle'); await pg.wait_for_timeout(1200)
            name = 'ev%d' % random.randint(1, 9999999)
            reg = await pg.evaluate(REG, name); uid = int(reg['user']['id'])
            await pg.evaluate("t=>localStorage.setItem('wq_token',t)", reg['token'])
            sql(f"INSERT INTO event_token_balances (user_id, event_id, balance, earned_total) SELECT {uid}, event_id, 300, 0 FROM event_token_balances LIMIT 0")
            ev = sql("SELECT DISTINCT event_id FROM event_token_balances LIMIT 1") or 'christmas-2026'
            sql(f"INSERT INTO event_token_balances (user_id, event_id, balance) VALUES ({uid}, '{ev}', 300) ON CONFLICT (user_id, event_id) DO UPDATE SET balance = 300")
            await pg.reload(); await pg.wait_for_timeout(2000)
            r = await pg.evaluate("async()=>{try{return await EQApp.api('/christmas/shop/pf_xm26_wreath/buy',{method:'POST'})}catch(e){return {err:e.message}}}")
            chk(r.get('itemId') == 'pf_xm26_wreath' and r.get('kind') == 'pframe', f'[{w}] แลกพวงหรีดไม่สำเร็จ {r}')
            await pg.evaluate("location.hash='#/frames'"); await pg.wait_for_timeout(2500)
            sec = pg.locator('[data-cos-sec="event"]')
            chk(await sec.count() == 1, f'[{w}] ไม่มีหมวด "จากกิจกรรม"')
            card = pg.locator('[data-cos-sec="event"] [data-cos-pick="pf_xm26_wreath"]')
            chk(await card.count() == 1, f'[{w}] ไม่เห็นพวงหรีดในหมวดกิจกรรม')
            if await card.count():
                chk('มีแล้ว' in (await card.inner_text()), f'[{w}] การ์ดไม่บอกว่ามีแล้ว')
                await card.scroll_into_view_if_needed(); await card.click(); await pg.wait_for_timeout(400)
                eq = pg.locator('[data-cos-equip="pf_xm26_wreath"]')
                chk(await eq.count() == 1, f'[{w}] ไม่มีปุ่มใส่กรอบ')
                if await eq.count():
                    await eq.first.click(); await pg.wait_for_timeout(1200)
                    chk(sql(f"SELECT profile_frame FROM users WHERE id = {uid}") == 'pf_xm26_wreath', f'[{w}] ใส่แล้วไม่บันทึก')
                if w == 390: await pg.screenshot(path='/tmp/event_frames_390.png', full_page=False)
            sw = await pg.evaluate("()=>[document.documentElement.scrollWidth,document.documentElement.clientWidth]")
            chk(sw[0] <= sw[1], f'[{w}] เลื่อนแนวนอน {sw}')
            chk(not errs, f'[{w}] JS error {errs}')
            # ผู้ใช้อื่นที่ไม่มี → ไม่เห็นหมวด/ไม่เห็นพวงหรีด
            reg2 = await pg.evaluate(REG, name + 'x'); await pg.evaluate("t=>localStorage.setItem('wq_token',t)", reg2['token'])
            await pg.reload(); await pg.wait_for_timeout(2000); await pg.evaluate("location.hash='#/frames'"); await pg.wait_for_timeout(2500)
            chk(await pg.locator('[data-cos-pick="pf_xm26_wreath"]').count() == 0, f'[{w}] คนที่ไม่มีก็เห็นพวงหรีด')
            await pg.close()
        await b.close()
    print(f'{ok}/{ok + len(fails)} ผ่าน'); [print('FAIL', f) for f in fails]
    sys.exit(1 if fails else 0)
asyncio.run(main())
