"""v1.43.0 New Year 2570 Event Hub — เบราว์เซอร์จริง 4 ความกว้าง (เซิร์ฟเวอร์ dev :3100 · ฐานข้อมูล eq_dev)
   ช่วงทดสอบตั้งด้วยแถว season_settings (เหมือนผู้ดูแลแก้วันในหน้าแอดมิน) แล้วคืนค่าเดิมตอนจบ
   A) ก่อนวันปีใหม่: นับถอยหลังเดิน · ของขวัญวันปีใหม่ล็อก · รับของขวัญต้อนรับ (กรอบจริง) · เช็กอินต้องเรียนก่อน · เร็ว ๆ นี้ไม่มีปุ่ม · ธีม Midnight & Gold
   B) หลังเวลาปีใหม่: Happy New Year · รับฉายา New Beginning · ผู้ดูแลเห็นฟอร์ม · ผู้เล่นทั่วไปไม่เห็นข้อมูลแอดมิน
   รัน: NY_SHOTS=<dir> python3 test/e2e/newyear_hub_e2e.py"""
import asyncio, os, random, subprocess, json
from playwright.async_api import async_playwright
HERE = os.path.dirname(os.path.abspath(__file__))
ns = {'__file__': os.path.join(HERE, 'calm_lobby_e2e.py')}
_src = open(ns['__file__']).read(); exec(_src[:_src.index('async def main(')], ns)
OUT = os.environ.get('NY_SHOTS', '/tmp')
PSQL = ['psql', '-h', 'localhost', '-U', 'postgres', '-d', 'eq_dev', '-qtA', '-c']
ENV = {**os.environ, 'PGPASSWORD': 'postgres'}
def sql(q): return subprocess.run(PSQL + [q], capture_output=True, text=True, env=ENV).stdout.strip()

def set_window(celebration_iso):
    sql("DELETE FROM season_settings WHERE season_key='newyear2570'")
    sql(f"""INSERT INTO season_settings (season_key, enabled, starts_at, ends_at, claim_until, flags, tokens, extra)
            VALUES ('newyear2570', TRUE, NOW() - interval '1 day', '2027-01-11T00:00:00+07:00', '2027-01-18T00:00:00+07:00', '{{}}', '{{}}', '{{"celebrationAt":"{celebration_iso}"}}')""")

FITS = "()=>{const h=document.querySelector('.ny-hub');if(!h)return null;const bad=[...h.querySelectorAll('.ny-card,.ny-hero,button')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&(r.left<-1||r.right>innerWidth+1)}).length;return {bad,page:document.documentElement.scrollWidth<=innerWidth+1}}"

async def run(b, w, phase):
    ok, fails = 0, []
    def chk(c, m):
        nonlocal ok
        if c: ok += 1
        else: fails.append(f'[{w}{phase}] {m}')
    A, uid, errs = await ns['login'](b, w, 'ny%d' % random.randint(1, 9999999), touch=(w == 390))
    await A.wait_for_timeout(2500)   # season.js โหลดฤดูกาลจากเซิร์ฟเวอร์
    await A.evaluate("location.hash='#/new-year'")
    await A.wait_for_selector('.ny-hub .ny-card', timeout=30000)
    skin = await A.evaluate("()=>document.documentElement.dataset.skin||''")
    chk(skin == 'newyear', f'ธีมปีใหม่ไม่ทำงาน (skin={skin!r})')
    f = await A.evaluate(FITS); chk(f and f['bad'] == 0 and f['page'], f'หน้า Hub ล้นจอ {f}')
    chk(await A.evaluate("()=>!document.querySelector('.ny-soon')"), 'ทุกส่วนมีระบบจริงแล้ว ต้องไม่มีการ์ดเร็ว ๆ นี้')
    col = await A.evaluate("()=>{const c=document.querySelector('.ny-col');return c?{n:c.querySelectorAll('.ny-col-grid li').length,pbg:!!c.querySelector('[data-pbg=\"pb_ny70_fireworks\"]'),cf:!!c.querySelector('[data-cf=\"cf_ny70_gold\"]'),bg:c.querySelector('[data-pbg]')?getComputedStyle(c.querySelector('[data-pbg]')).backgroundImage:''}:null}")
    chk(col and col['n'] == 7 and col['pbg'] and col['cf'] and 'pb_ny70_fireworks' in col['bg'], f'การ์ด New Year Collection ไม่ครบ/ภาพไม่โหลด {col}')
    if phase == 'A':
        c1 = await A.evaluate("()=>[...document.querySelectorAll('[data-nyh-count] b')].map(b=>b.textContent).join(':')")
        await A.wait_for_timeout(2200)
        c2 = await A.evaluate("()=>[...document.querySelectorAll('[data-nyh-count] b')].map(b=>b.textContent).join(':')")
        chk(c1 and c1 != c2, f'นับถอยหลังไม่เดิน {c1} → {c2}')
        chk(await A.evaluate("()=>!!document.querySelector('.ny-gift .is-locked') && !document.querySelector('[data-ny-gift]')"), 'ของขวัญวันปีใหม่ควรล็อกก่อนถึงเวลา')
        ck = await A.evaluate("()=>{const b=document.querySelector('.ny-checkin [data-ny-go]');return b?b.textContent:''}")
        chk('ไปฝึกอีก 5 ข้อ' in ck, f'เช็กอินต้องบอกให้เรียนก่อน {ck!r}')
        await A.screenshot(path=f'{OUT}/ny_hub_{w}.png', full_page=True)
        await A.click('[data-ny-starter]', timeout=30000)
        await A.wait_for_selector('.ny-gift .is-claimed', timeout=20000)
        own = sql(f"SELECT COUNT(*) FROM user_cosmetics WHERE user_id={uid} AND item_id='pf_ny70_midnight'")
        chk(own == '1', f'กรอบ Midnight 2570 ไม่อยู่ในบัญชี ({own})')
        chk(await A.evaluate("()=>!document.querySelector('[data-ny-starter]')"), 'รับแล้วปุ่มยังอยู่')
        # กดซ้ำผ่าน API = ไม่ได้
        r = await A.evaluate("async()=>{try{await EQApp.api('/new-year/starter',{method:'POST'});return 'ok'}catch(e){return e.message}}")
        chk(r != 'ok', 'รับของขวัญต้อนรับซ้ำได้')
        # หยุดพลุได้
        if await A.locator('[data-ny-fw]').count():
            await A.click('[data-ny-fw]'); await A.wait_for_timeout(300)
            chk(await A.evaluate("()=>document.querySelector('[data-ny-fw]').getAttribute('aria-pressed')==='false'"), 'ปิดพลุไม่ได้')
            await A.click('[data-ny-fw]')
        # ---- Vocabulary Hunt: แตะตัวแรก/ตัวสุดท้ายของคำจริง (ตำแหน่งจากตัวสร้างตารางฝั่งเซิร์ฟเวอร์) ----
        day = await A.evaluate("()=>EQNewYear._state().hunt.day")
        pl = json.loads(subprocess.run(['node', '-e', f"const ny=require('./services/newyear2570');console.log(JSON.stringify(ny.huntGrid({uid},'{day}').place));process.exit(0)"], capture_output=True, text=True, cwd=os.path.join(HERE, '..', '..'), env={**os.environ, 'DATABASE_URL': 'postgresql://postgres:postgres@localhost:5432/eq_dev'}).stdout.strip().splitlines()[-1])
        await A.click('[data-ny-hc="0,0"]'); await A.click('[data-ny-hc="0,0"]')   # แตะซ้ำ = ยกเลิก
        chk(await A.evaluate("()=>!document.querySelector('.ny-hc.is-sel')"), 'แตะช่องเดิมซ้ำต้องยกเลิกการเลือก')
        for i, p0 in enumerate(pl):
            await A.click(f'[data-ny-hc="{p0["r0"]},{p0["c0"]}"]', timeout=30000)
            await A.click(f'[data-ny-hc="{p0["r1"]},{p0["c1"]}"]', timeout=30000)
            await A.wait_for_function(f"()=>EQNewYear._state().hunt.words.filter(w=>w.found).length>={i + 1}", timeout=20000)
        chk(await A.evaluate("()=>EQNewYear._state().hunt.done") and sql(f"SELECT completed_at IS NOT NULL FROM ny_hunt WHERE user_id={uid}") == 't', 'หาคำครบแล้วไม่บันทึกว่าเสร็จ')
        chk(await A.evaluate("()=>document.querySelectorAll('.ny-hc.is-found').length>=12"), 'ช่องของคำที่เจอไม่ถูกไฮไลต์')
        await A.evaluate("()=>document.querySelector('.ny-hunt').scrollIntoView({block:'start'})"); await A.wait_for_timeout(300)
        await A.screenshot(path=f'{OUT}/ny_hunt_{w}.png')
        # ---- New Year Story ตอน 1 ----
        ans = json.loads(subprocess.run(['node', '-e', "console.log(JSON.stringify(require('./config/newyear2570Content').STORY[0].q.map(q=>q.a)))"], capture_output=True, text=True, cwd=os.path.join(HERE, '..', '..')).stdout.strip())
        await A.click('[data-ny-story="1"]', timeout=30000)
        await A.wait_for_selector('.ny-story-text', timeout=20000)
        chk('Lumen' in await A.evaluate("()=>document.querySelector('.ny-story-text').textContent"), 'เนื้อเรื่องตอน 1 ไม่แสดง')
        chk(await A.evaluate("()=>document.querySelector('[data-ny-story-submit]').disabled"), 'ยังตอบไม่ครบต้องส่งไม่ได้')
        wrong = [(a + 1) % 4 for a in ans]
        for qi, oi in enumerate(wrong): await A.check(f'[data-ny-pick="{qi}:{oi}"]')
        await A.click('[data-ny-story-submit]'); await A.wait_for_selector('.ny-why', timeout=20000)
        chk(await A.evaluate("()=>document.querySelectorAll('.ny-why.no').length===3 && document.querySelectorAll('.ny-opt.is-right').length===3"), 'ตอบผิดต้องเห็นคำอธิบายและเฉลย')
        await A.click('[data-ny-story-retry]'); await A.wait_for_selector('[data-ny-story-submit]', timeout=10000)
        for qi, oi in enumerate(ans): await A.check(f'[data-ny-pick="{qi}:{oi}"]')
        await A.click('[data-ny-story-submit]'); await A.wait_for_selector('.ny-story-score', timeout=20000)
        chk('3/3' in await A.evaluate("()=>document.querySelector('.ny-story-score').textContent"), 'ตอบถูกครบต้องได้ 3/3')
        chk(sql(f"SELECT COUNT(*) FROM event_gift_claims WHERE user_id={uid} AND gift_id='story1'") == '1', 'ไม่ได้รางวัลตอน 1')
        f3 = await A.evaluate(FITS); chk(f3 and f3['bad'] == 0 and f3['page'], f'หน้า Hub (อ่านเรื่อง) ล้นจอ {f3}')
        await A.evaluate("()=>document.querySelector('.ny-story').scrollIntoView({block:'start'})"); await A.wait_for_timeout(300)
        await A.screenshot(path=f'{OUT}/ny_story_{w}.png')
        await A.click('[data-ny-story-close]'); await A.wait_for_selector('[data-ny-story="1"]', timeout=20000)
        # ---- P1: เป้าหมายปีใหม่ ----
        await A.click('[data-ny-res="grammar"]', timeout=30000)
        await A.wait_for_selector('.ny-res-cur', timeout=20000)
        chk('Practice Grammar' in await A.evaluate("()=>document.querySelector('.ny-res-cur').textContent"), 'ตั้งเป้าหมายไม่สำเร็จ')
        chk(sql(f"SELECT goal FROM ny_resolutions WHERE user_id={uid}") == 'grammar', 'เป้าหมายไม่ได้บันทึกในฐานข้อมูล')
        # ---- P1: ต้นไม้ดาว ----
        t0 = await A.evaluate("()=>EQNewYear._state().tree.total")
        await A.click('[data-ny-wish="2"]', timeout=30000)
        await A.wait_for_function("()=>!document.querySelector('[data-ny-wish]')", timeout=20000)
        t1 = await A.evaluate("()=>EQNewYear._state().tree.total")
        chk(t1 == t0 + 1, f'ดาวบนต้นไม้ไม่เพิ่ม {t0} → {t1}')
        chk('May your dreams come true!' in await A.evaluate("()=>document.querySelector('.ny-tree').textContent"), 'ไม่แสดงคำอวยพรที่ฝากวันนี้')
        # ---- P1: เป้าร่วม ----
        g = await A.evaluate("()=>{const c=document.querySelector('.ny-goal');return c?{n:c.querySelectorAll('.ny-miles li').length,num:c.querySelector('.ny-goal-num b').textContent}:null}")
        chk(g and g['n'] == 4, f'การ์ดเป้าร่วมไม่ครบ {g}')
        # ---- P1: จดหมาย (ส่วนตัว · escape · แก้/ลบ) ----
        await A.click('[data-ny-letter-open]', timeout=30000)
        await A.wait_for_selector('#ny-letter-body', timeout=20000)
        await A.click('[data-ny-letter-lv="B1"]'); await A.wait_for_selector('[data-ny-letter-lv="B1"][aria-checked="true"]', timeout=10000)
        await A.click('[data-ny-letter-tpl]')
        await A.click('[data-ny-letter-word="achieve"]')
        await A.locator('#ny-letter-body').press('End')
        await A.locator('#ny-letter-body').type(' <img src=x onerror="window.__nyx=1"> I will read one English story every week and keep a word notebook.')
        cnt = await A.evaluate("()=>document.getElementById('ny-letter-count').textContent")
        chk('คำ' in cnt, f'ตัวนับคำไม่ทำงาน {cnt!r}')
        await A.click('[data-ny-letter-save]', timeout=30000)
        await A.wait_for_selector('[data-ny-letter-del]', timeout=20000)
        body = sql(f"SELECT body FROM ny_letters WHERE user_id={uid}")
        chk('Dear Future Me' in body and 'achieve' in body and 'word notebook' in body, f'จดหมายไม่ได้บันทึกครบ {body[:80]!r}')
        rw = sql(f"SELECT COUNT(*) FROM event_gift_claims WHERE user_id={uid} AND gift_id='letter'")
        chk(rw == '1', f'ไม่ได้รางวัลเขียนครบ 20 คำ ({rw})')
        await A.click('[data-ny-letter-close]'); await A.wait_for_timeout(600)
        await A.click('[data-ny-letter-open]', timeout=30000); await A.wait_for_selector('#ny-letter-body', timeout=20000)
        chk(await A.evaluate("()=>document.getElementById('ny-letter-body').value.includes('<img src=x')") and await A.evaluate("()=>!document.querySelector('.ny-hub img[src=\"x\"]') && !window.__nyx"), 'ข้อความในจดหมายต้องแสดงเป็นตัวอักษร ไม่ถูกตีความเป็น HTML')
        f2 = await A.evaluate(FITS); chk(f2 and f2['bad'] == 0 and f2['page'], f'หน้า Hub (เปิดจดหมาย) ล้นจอ {f2}')
        await A.evaluate("()=>document.querySelector('.ny-letter').scrollIntoView({block:'center'})"); await A.wait_for_timeout(300)
        await A.screenshot(path=f'{OUT}/ny_letter_{w}.png')
        await A.click('[data-ny-letter-del]'); await A.wait_for_timeout(300)
        chk(sql(f"SELECT COUNT(*) FROM ny_letters WHERE user_id={uid}") == '1', 'กดลบครั้งแรกต้องยังไม่ลบ (ยืนยันก่อน)')
        await A.click('[data-ny-letter-del]'); await A.wait_for_timeout(2500)
        chk(sql(f"SELECT COUNT(*) FROM ny_letters WHERE user_id={uid}") == '0', 'ลบจดหมายไม่สำเร็จ')
        # v1.43.0 New Year Collection: 6 ชิ้น + ตรา · จำนวนที่มีตรงกับ DB จริง · ตรายังรับไม่ได้ (ยังไม่ครบ) · ไม่ล้นจอ
        await A.wait_for_selector('.ny-col', timeout=20000)
        col = await A.evaluate("()=>{const c=document.querySelector('.ny-col');const items=c.querySelectorAll('.ny-col-grid>li:not(.ny-col-badge)');const g=c.querySelector('[data-ny-col=\"golden\"]');return {n:items.length,owned:c.querySelectorAll('.ny-col-grid>li.is-owned:not(.ny-col-badge)').length,pill:c.querySelector('.ny-pill').textContent,gold:g?g.disabled:null}}")
        own_db = sql(f"SELECT COUNT(*) FROM user_cosmetics WHERE user_id={uid} AND item_id IN ('pf_ny70_midnight','pf_ny70_chronos','cf_ny70_gold','pb_ny70_fireworks','tt_ny70_starlight','tt_ny70_newbeginning')")
        chk(col['n'] == 6 and str(col['owned']) == own_db and f"{own_db}/6" in col['pill'] and col['gold'] is True, f'การ์ดของสะสมไม่ถูกต้อง {col} db={own_db}')
        await A.evaluate("()=>document.querySelector('.ny-col').scrollIntoView({block:'center'})"); await A.wait_for_timeout(300)
        f3 = await A.evaluate(FITS); chk(f3 and f3['bad'] == 0 and f3['page'], f'การ์ดของสะสมล้นจอ {f3}')
        await A.screenshot(path=f'{OUT}/ny_collection_{w}.png')
        await A.evaluate("()=>window.scrollTo(0,0)")
        await A.screenshot(path=f'{OUT}/ny_hub_p1_{w}.png', full_page=True)
        adm = await A.evaluate("async()=>{try{await EQApp.api('/admin/new-year');return 'ok'}catch(e){return e.message}}")
        chk(adm != 'ok', 'ผู้เล่นทั่วไปเปิดข้อมูลแอดมินได้')
    else:
        hny = await A.evaluate("()=>{const e=document.querySelector('.ny-hny');return e?e.textContent:''}")
        chk('Happy New Year 2570' in hny, f'หลังเที่ยงคืนต้องแสดง Happy New Year {hny!r}')
        await A.click('[data-ny-gift]', timeout=30000)
        await A.wait_for_function("()=>[...document.querySelectorAll('.ny-gift .is-claimed')].length>=1", timeout=20000)
        own = sql(f"SELECT COUNT(*) FROM user_cosmetics WHERE user_id={uid} AND item_id='tt_ny70_newbeginning'")
        chk(own == '1', f'ฉายา New Beginning ไม่อยู่ในบัญชี ({own})')
        await A.screenshot(path=f'{OUT}/ny_hub_after_{w}.png', full_page=False)
        if w == 1280:
            sql(f"UPDATE users SET role='admin' WHERE id={uid}")
            await A.reload(); await A.wait_for_timeout(2500)
            await A.evaluate("location.hash='#/admin'"); await A.wait_for_timeout(2500)
            await A.evaluate("()=>{const d=document.getElementById('admin-ny');if(d){d.open=true;d.scrollIntoView()}}")
            await A.wait_for_selector('#admin-ny-form', timeout=30000)
            # v1.43.0 Chronos มีระบบจริงแล้ว (P1_FLAGS ว่าง) → สวิตช์ต้องมีและกดได้
            p1 = await A.evaluate("()=>{const a=[...document.querySelectorAll('#admin-ny-form input[name^=\"flag:ny_raid\"]')];return a.length>0&&a.every(i=>!i.disabled)}")
            chk(p1, 'สวิตช์ Raid Chronos ต้องมีและกดได้')
            await A.screenshot(path=f'{OUT}/ny_admin_{w}.png')
            sql(f"UPDATE users SET role='user' WHERE id={uid}")
    chk(not errs, f'JS error {errs[:2]}')
    await A.context.close()
    return ok, fails

async def main():
    old = sql("SELECT row_to_json(s) FROM season_settings s WHERE season_key='newyear2570'")
    tot, allf = 0, []
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(args=ns['ARGS'])
            widths = [int(x) for x in os.environ.get('NY_WIDTHS', '390,820,1280,1920').split(',')]
            set_window('2027-01-01T00:00:00+07:00'); await asyncio.sleep(32)   # แคชค่าตั้งฝั่งเซิร์ฟเวอร์ 30 วินาที
            for w in widths:
                try: ok, f = await run(b, w, 'A')
                except Exception as e: ok, f = 0, [f'[{w}A] ล้มกลางทาง: {str(e).splitlines()[0][:200]}']
                tot += ok; allf += f; print(w, 'A', ok, f, flush=True)
            set_window('2026-12-29T00:00:00+07:00'); await asyncio.sleep(32)   # จำลอง "หลังเวลาปีใหม่"
            for w in widths:
                try: ok, f = await run(b, w, 'B')
                except Exception as e: ok, f = 0, [f'[{w}B] ล้มกลางทาง: {str(e).splitlines()[0][:200]}']
                tot += ok; allf += f; print(w, 'B', ok, f, flush=True)
            await b.close()
    finally:
        sql("DELETE FROM season_settings WHERE season_key='newyear2570'")
        if old:
            r = json.loads(old)
            sql(f"INSERT INTO season_settings (season_key, enabled, starts_at, ends_at, claim_until, flags, tokens, extra) SELECT season_key, enabled, starts_at, ends_at, claim_until, flags, tokens, COALESCE(extra,'{{}}') FROM json_populate_record(NULL::season_settings, '{json.dumps(r)}')")
    print(f'{tot}/{tot + len(allf)} ผ่าน')
    for f in allf: print('FAIL', f)

asyncio.run(main())
