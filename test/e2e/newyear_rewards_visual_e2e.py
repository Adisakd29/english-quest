"""v1.43.0 (รอบ 6) รางวัลปีใหม่ 2570 แบบใหม่ — ตรวจในเบราว์เซอร์จริง (dev :3100 · eq_dev)
   กรอบ Midnight 2570 (รับจากปุ่มของขวัญต้อนรับจริง) มีเลเยอร์เอฟเฟกต์พลุ (anim fireworks) · ฉายาสไตล์ ny2570 · พื้นหลัง Fireworks โหลดได้
   · การ์ดเหรียญนาฬิกาทองในหน้าความสำเร็จใช้ธีมน้ำเงิน-ทอง · ไม่ล้นจอทุกความกว้าง · ไม่มี JS error
   ของที่ต้องได้จากเงื่อนไขหลายวัน (ฉายา/พื้นหลัง/เหรียญ) ใส่ตรงในฐานข้อมูลทดสอบเพื่อดูการแสดงผลเท่านั้น
   รัน: NY_SHOTS=<dir> python3 test/e2e/newyear_rewards_visual_e2e.py"""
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
    A, uid, errs = await ns['login'](b, w, 'nr%d' % random.randint(1, 9999999), touch=(w == 390))
    await A.wait_for_timeout(1500)
    r = await A.evaluate("async()=>{try{return JSON.stringify(await EQApp.api('/new-year/starter',{method:'POST'}))}catch(e){return 'ERR '+e.message}}")
    chk(sql(f"SELECT COUNT(*) FROM user_cosmetics WHERE user_id={uid} AND item_id='pf_ny70_midnight'") == '1', f'กดรับของขวัญต้อนรับแล้วไม่ได้กรอบ {r[:120]}')
    for it in ('tt_ny70_newbeginning', 'pb_ny70_fireworks'):
        sql(f"INSERT INTO user_cosmetics (user_id, item_id, via) VALUES ({uid}, '{it}', 'event') ON CONFLICT DO NOTHING")
    sql(f"INSERT INTO user_achievements (user_id, achievement_id) VALUES ({uid}, 'ny70_golden_clock') ON CONFLICT DO NOTHING")
    e = await A.evaluate("""async()=>{const o=[];for(const [k,i] of [['pframe','pf_ny70_midnight'],['title','tt_ny70_newbeginning'],['pbg','pb_ny70_fireworks']]){
      try{await EQApp.api('/cosmetics/equip',{method:'POST',body:{kind:k,itemId:i}});o.push('ok')}catch(x){o.push(k+':'+x.message)}}return o.join(',')}""")
    chk(e == 'ok,ok,ok', f'สวมของตกแต่งไม่ได้ {e}')
    await A.reload(); await A.wait_for_timeout(1800)
    await A.evaluate("location.hash='#/profile'"); await A.wait_for_timeout(3500)
    st = await A.evaluate("""()=>{const u=[...document.querySelectorAll('use')].map(x=>x.getAttribute('href')||'').filter(h=>h.includes('pf_ny70_midnight'));
      const sym=document.querySelector('symbol#pf_ny70_midnight');const anim=sym?sym.querySelectorAll('.pf-anim animateTransform').length:0;
      const t=document.querySelector('.eq-title.title-style-ny2570');const bg=[...document.querySelectorAll('[data-pbg]')].map(x=>x.dataset.pbg);
      return {use:u.length,anim,title:t?t.textContent.trim():null,bg,ov:document.documentElement.scrollWidth<=innerWidth+1}}""")
    chk(st['use'] >= 1, f'กรอบ Midnight ไม่แสดงบนโปรไฟล์ {st}')
    chk(st['anim'] >= 5, f'กรอบไม่มีเลเยอร์พลุ 5 จุด {st}')
    chk(bool(st['title']) and 'New Beginning' in st['title'], f'ฉายาสไตล์ ny2570 ไม่แสดง {st}')
    chk('pb_ny70_fireworks' in st['bg'], f'พื้นหลัง Fireworks ไม่ถูกใช้ {st}')
    chk(st['ov'], 'โปรไฟล์ล้นแนวนอน')
    img = await A.evaluate("async()=>{const r=await fetch('/img/profile-bg/pb_ny70_fireworks'+(innerWidth>=700?'':'-sm')+'.webp');return r.status}")
    chk(img == 200, f'ไฟล์พื้นหลังโหลดไม่ได้ {img}')
    await A.screenshot(path=f'{OUT}/ny_rewards_profile_{w}.png')
    await A.evaluate("location.hash='#/achievements'"); await A.wait_for_selector('.ac-card', timeout=20000); await A.wait_for_timeout(800)
    ac = await A.evaluate("""()=>{const c=document.querySelector('.ac-card.is-ny2570');if(!c)return null;c.scrollIntoView({block:'center'});
      return {done:c.classList.contains('is-done'),bg:getComputedStyle(c).backgroundImage.includes('gradient'),ico:!!c.querySelector('.ac-ico svg')}}""")
    chk(ac and ac['done'] and ac['bg'] and ac['ico'], f'การ์ดเหรียญนาฬิกาทองไม่ใช้ธีมใหม่ {ac}')
    await A.wait_for_timeout(500); await A.screenshot(path=f'{OUT}/ny_rewards_badge_{w}.png')
    chk(not errs, f'JS error {errs[:2]}')
    await A.context.close()
    return ok, fails


async def main():
    tot, allf = 0, []
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        for w in (390, 820, 1280, 1920):
            o, f = await run(b, w); tot += o; allf += f
        await b.close()
    print(f'PASS {tot}/{tot + len(allf)}')
    for f in allf: print('FAIL', f)

asyncio.run(main())
