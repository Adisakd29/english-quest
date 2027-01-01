"""v1.42.0 (แพตช์เดิม) ฉายาขั้นแพลทินัม/เพชร + ฉายาท้าทาย ในกล่องเลือกฉายา — 4 ความกว้าง
   ข้อมูลผลการเล่นใส่ลงฐานข้อมูล dev จริง (เซิร์ฟเวอร์คำนวณฉายาเอง) · ตรวจ: ป้ายครบทุกแบบ · ความคืบหน้าทุกข้อ · ไม่ล้นจอ · ไม่มี JS error
   รัน: TITLES_SHOTS=<dir> python3 test/e2e/titles_feats_e2e.py (เซิร์ฟเวอร์ dev ที่ :3100)"""
import asyncio, os, random, subprocess
from playwright.async_api import async_playwright
HERE = os.path.dirname(os.path.abspath(__file__))
ns = {'__file__': os.path.join(HERE, 'calm_lobby_e2e.py')}
exec(open(ns['__file__']).read().replace('asyncio.run(main())', ''), ns)
OUT = os.environ.get('TITLES_SHOTS', '/tmp')
def sql(q): return subprocess.run(['psql', '-qAt', os.environ.get('DEV_DB', 'postgresql://postgres:postgres@localhost:5432/eq_dev'), '-c', q], capture_output=True, text=True).stdout.strip()

async def run(b, w):
    ok, fails = 0, []
    def chk(c, m):
        nonlocal ok
        if c: ok += 1
        else: fails.append(f'[{w}] {m}')
    A, uid, errs = await ns['login'](b, w, 'tf%d' % random.randint(1, 9999999), touch=(w == 390))
    # ผลการเล่นจริงในฐานข้อมูล: แกรมม่า 330 ข้อ แม่น 90% ในวันเดียว · ปลาครบ 14 ชนิด · ขั้นเพชร 3 โหมด (ใส่ฉายาตรง ๆ = ได้ไว้ก่อนแล้ว)
    sql(f"INSERT INTO grammar_attempts (user_id, item_id, topic_id, cefr, qtype, correct) SELECT {uid}, 'g' || g, 't', 'A1', 'mc', g > 33 FROM generate_series(1, 330) g")
    sql(f"INSERT INTO calm_fish (user_id, fish_id, count) SELECT {uid}, x, 2 FROM unnest(ARRAY['tilapia','carp','catfish','snakehead','goldfish','trout','salmon','koi','golden_koi','crab','prawn','eel','arowana','giant_catfish']) x ON CONFLICT DO NOTHING")
    sql(f"INSERT INTO user_mode_titles (user_id, title_id, seen_at) SELECT {uid}, x, NOW() FROM unnest(ARRAY['vocab-5','grammar-5','toeic-5','streak-4']) x")
    d = await A.evaluate("async()=>EQApp.api('/titles')")
    names = {x['name']: x for x in d['items']}
    chk('Sharpshooter' in names and names['Sharpshooter']['source'] == 'ฉายาท้าทาย', f"ไม่ได้ Sharpshooter {list(names)[:12]}")
    chk('Diamond Trio' in names, 'ไม่ได้ Diamond Trio (เพชร 3 โหมด)')
    chk(names.get('Lexicon Legend', {}).get('source', '').endswith('ขั้นเพชร'), 'ขั้นเพชรไม่บอกขั้น')
    chk(len(d['feats']) == 19 and len(d['secrets']) == 12, f"จำนวน {len(d['feats'])} {len(d['secrets'])}")
    await A.evaluate("()=>EQTitle.openPicker()"); await A.wait_for_selector('.tp-feats', timeout=20000)
    chk(await A.locator('.tp-list .eq-title.title-style-mode5').count() >= 1, 'ป้ายขั้นเพชรไม่มีสไตล์')
    chk(await A.locator('.tp-list .eq-title.title-style-mode4').count() >= 1, 'ป้ายขั้นแพลทินัมไม่มีสไตล์')
    chk(await A.locator('.tp-list .eq-title.title-style-feat').count() >= 2, 'ป้ายฉายาท้าทายไม่มีสไตล์')
    await A.locator('.tp-feats summary').click(); await A.wait_for_timeout(300)
    chk(await A.locator('.tp-feats > ul > li').count() == 19, 'รายการฉายาท้าทายไม่ครบ')
    chk(await A.locator('.tp-feats .tp-reqs li').count() >= 30, 'เงื่อนไขย่อยไม่ครบ')
    chk(await A.locator('.tp-feats .tp-reqs li.done').count() >= 3, 'ไม่มีเงื่อนไขที่ทำแล้ว')
    # ไม่ล้นแนวนอน (ทั้งหน้าและในกล่อง)
    ov = await A.evaluate("()=>{const d=document.querySelector('.modal-overlay .av-dialog, .modal-overlay [role=dialog], .modal-overlay > div');const r=d.getBoundingClientRect();const bad=[...document.querySelectorAll('.tp-feats *')].filter(e=>e.getBoundingClientRect().right>r.right+1).length;return {page:document.documentElement.scrollWidth<=innerWidth+1,box:r.right<=innerWidth+1&&r.left>=-1,bad}}")
    chk(ov['page'] and ov['box'] and ov['bad'] == 0, f'ล้น {ov}')
    first = A.locator('.tp-feats > ul > li').first
    await first.scroll_into_view_if_needed()
    await A.screenshot(path=f'{OUT}/titles_feats_{w}.png')
    await A.locator('.tp-list .eq-title.title-style-mode5').first.scroll_into_view_if_needed()
    await A.screenshot(path=f'{OUT}/titles_tiers_{w}.png')
    chk(not errs, f'JS error {errs[:2]}')
    await A.context.close()
    return ok, fails

async def main():
    tot, allf = 0, []
    async with async_playwright() as p:
        b = await p.chromium.launch(args=ns['ARGS'])
        for w in [int(x) for x in os.environ.get('TITLE_WIDTHS', '390,820,1280,1920').split(',')]:
            ok, f = await run(b, w); tot += ok; allf += f; print(w, ok, f, flush=True)
        await b.close()
    print(f'{tot}/{tot + len(allf)} ผ่าน'); [print('FAIL', f) for f in allf]

asyncio.run(main())
