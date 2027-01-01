"""v1.43.0 ชุด Avatar 3D ปีใหม่ (รางวัลกิจกรรม) — เบราว์เซอร์จริง (เซิร์ฟเวอร์ dev :3100 · eq_dev · ช่วงกิจกรรมจริง)
   การ์ดใน Hub: ภาพย่อจากโมเดล 3D โหลดได้ · ยังไม่ครบ = ปุ่มกดไม่ได้ · ครบ 5 วัน (ข้อมูลจริงในตาราง) = รับได้ → อยู่ในของที่มี
   สวมจริง: หน้าแต่งตัวโหลดไฟล์ GLB ของชิ้นนั้น · ไม่ล้นจอ · ไม่มี JS error
   รัน: NY_SHOTS=<dir> python3 test/e2e/newyear_avatar_e2e.py"""
import asyncio, os, random, subprocess
from playwright.async_api import async_playwright
HERE = os.path.dirname(os.path.abspath(__file__))
ns = {'__file__': os.path.join(HERE, 'calm_lobby_e2e.py')}
_src = open(ns['__file__']).read(); exec(_src[:_src.index('async def main(')], ns)
OUT = os.environ.get('NY_SHOTS', '/tmp')
PSQL = ['psql', '-h', 'localhost', '-U', 'postgres', '-d', 'eq_dev', '-qtA', '-c']
ENV = {**os.environ, 'PGPASSWORD': 'postgres'}
def sql(q): return subprocess.run(PSQL + [q], capture_output=True, text=True, env=ENV).stdout.strip()


async def run(b, w):
    ok, fails = 0, []
    def chk(c, m):
        nonlocal ok
        if c: ok += 1
        else: fails.append(f'[{w}] {m}')
    A, uid, errs = await ns['login'](b, w, 'na%d' % random.randint(1, 9999999), touch=(w == 390))
    glbs = []
    A.on('response', lambda r: glbs.append(r.url.split('/')[-1]) if '.glb' in r.url and r.status == 200 else None)
    await A.wait_for_timeout(2000)
    await A.evaluate("location.hash='#/new-year'")
    await A.wait_for_selector('.ny-av', timeout=30000)
    await A.evaluate("()=>document.querySelector('.ny-av').scrollIntoView({block:'center'})"); await A.wait_for_timeout(1200)
    st = await A.evaluate("()=>{const c=document.querySelector('.ny-av');const imgs=[...c.querySelectorAll('img')];const b=c.querySelector('[data-ny-av=\"av_foxhat\"]');return {n:c.querySelectorAll('.ny-av-grid>li').length,img:imgs.length===2&&imgs.every(i=>i.complete&&i.naturalWidth>0),dis:b?b.disabled:null}}")
    chk(st['n'] == 2 and st['img'], f'การ์ดชุด Avatar ไม่ครบ/ภาพไม่โหลด {st}')
    chk(st['dis'] is True, f'ยังไม่ครบแต่ปุ่มกดได้ {st}')
    for d in ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']:
        sql(f"INSERT INTO xmas_checkins (user_id, event_id, day, tokens, exp) VALUES ({uid}, 'new-year-2570', '{d}', 10, 15)")
    await A.reload(); await A.wait_for_timeout(1500)
    await A.evaluate("location.hash='#/new-year'"); await A.wait_for_selector('.ny-av', timeout=30000)
    await A.evaluate("()=>document.querySelector('.ny-av').scrollIntoView({block:'center'})"); await A.wait_for_timeout(800)
    hat = await A.evaluate("()=>{const c=document.querySelector('.ny-av');const b=c.querySelector('[data-ny-av=\"av_foxhat\"]');const t=c.querySelector('[data-ny-av=\"av_dawn\"]');return {hat:b&&!b.disabled,dawn:t?t.disabled:null,prog:c.textContent.includes('5/5 วัน')}}")
    chk(hat['hat'] and hat['dawn'] is True and hat['prog'], f'ครบ 5 วันแต่สถานะไม่ถูก {hat}')
    await A.screenshot(path=f'{OUT}/ny_avatar_card_{w}.png')
    await A.click('[data-ny-av="av_foxhat"]'); await A.wait_for_timeout(2500)
    chk(sql(f"SELECT COUNT(*) FROM user_inventory WHERE user_id={uid} AND item_id='hat_ny70_fox_party'") == '1', 'กดรับแล้วไม่อยู่ในของที่มี')
    chk(await A.evaluate("()=>!!document.querySelector('.ny-av li.is-owned a[href=\"#/avatar\"]')"), 'ไม่มีปุ่มสวมเลยหลังรับ')
    f = await A.evaluate("()=>document.documentElement.scrollWidth<=innerWidth+1"); chk(f, 'หน้า Hub ล้นแนวนอน')
    # สวมจริง (หมวก + สเวตเตอร์ที่ได้จากข้อมูลจริงอีกชุด)
    for d in ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']:
        sql(f"INSERT INTO xmas_quest_claims (user_id, event_id, day, quest_id, tokens, exp) VALUES ({uid}, 'new-year-2570', '{d}', 'nyAllClear', 15, 20)")
    r = await A.evaluate("async()=>{try{await EQApp.api('/new-year/avatar/av_dawn/claim',{method:'POST'});await EQApp.api('/avatar/equip',{method:'POST',body:{slot:'hat',itemId:'hat_ny70_fox_party'}});await EQApp.api('/avatar/equip',{method:'POST',body:{slot:'top',itemId:'top_ny70_new_dawn'}});return 'ok'}catch(e){return String(e.message||e)}}")
    chk(r == 'ok', f'สวมผ่าน API ไม่ได้ {r}')
    await A.click('.ny-av li.is-owned a[href="#/avatar"]'); await A.wait_for_timeout(9000)
    got = [g for g in glbs if 'NY70' in g]
    chk(any('HAT_NY70FoxParty' in g for g in got) and any('TOP_NY70Dawn' in g for g in got), f'หน้าแต่งตัวไม่โหลดโมเดล 3D ของชิ้นใหม่ {got}')
    await A.screenshot(path=f'{OUT}/ny_avatar_worn_{w}.png')
    chk(not errs, f'JS error {errs[:2]}')
    await A.context.close()
    return ok, fails


async def main():
    tot, allf = 0, []
    async with async_playwright() as p:
        b = await p.chromium.launch(args=ns['ARGS'])
        for w in [int(x) for x in os.environ.get('NY_WIDTHS', '390,820,1280,1920').split(',')]:
            try: ok, f = await run(b, w)
            except Exception as e: ok, f = 0, [f'[{w}] ล้มกลางทาง: {str(e).splitlines()[0][:200]}']
            tot += ok; allf += f; print(w, ok, f, flush=True)
        await b.close()
    print(f'{tot}/{tot + len(allf)} ผ่าน')
    for f in allf: print('FAIL', f)

asyncio.run(main())
