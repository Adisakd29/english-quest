"""
v1.37.0 Ranked Season 2 — หน้าเว็บจริง (390 / 820 / 1280 / 1920)
ใช้ฐานข้อมูลสำเนา (ไม่แตะ eq_dev): สร้างด้วย CREATE DATABASE eq_e2e_s2 TEMPLATE eq_dev · เซิร์ฟเวอร์พอร์ต 3200 (RANKED_MIN_HUMAN_MS=0)
  ช่วง Season 1 ใกล้จบ: แถบแจ้งเตือน + รางวัลที่จะได้ · ไม่มี Wild Trail
  แอดมินปิดซีซัน (API จริง) → Season 2: หน้าสรุปซีซันขึ้นครั้งเดียว · Wild Trail 9 จุด · เล่นจริง 5 แมตช์ → รับรางวัลผ่านปุ่ม → EXP เพิ่ม
  รางวัลแรงค์: เหรียญประจำซีซันมีป้าย S1 · แอดมิน: ส่วนซีซัน + ตั้งวันจบ · ไม่ล้น · ไม่มี JS error
"""
import asyncio, json, random, subprocess, sys
from playwright.async_api import async_playwright
URL = 'http://localhost:3200'; DB = 'postgresql://postgres:postgres@localhost:5432/eq_e2e_s2'
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
WIDTHS = ((390, 844), (820, 1180), (1280, 800), (1920, 1080))
sql = lambda q: subprocess.run(['psql', DB, '-tAc', q], capture_output=True, text=True).stdout.strip()
REG = """async (n)=>{const r=await fetch('/api/auth/register',{credentials:'omit',method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:n,email:n+'@gmail.com',password:'password123'})});return r.json()}"""
CLEAN = "()=>document.querySelectorAll('.modal-overlay:not(.rk-keep)').forEach(m=>{if(!m.querySelector('.rk-ss'))m.remove()})"
FAILS = []
def ok(c, m):
  print(('PASS ' if c else 'FAIL ') + m, flush=True)
  if not c: FAILS.append(m)
# เล่น Ranked จบ 1 แมตช์ผ่าน API (ตอบถูกทุกข้อ · รอเมื่อโดน rate limit)
PLAY = """async (keysOf)=>{
  const call = async (p, body) => { for (let i = 0; i < 40; i++) { try { return await EQApp.api(p, body ? {method: 'POST', body} : {}); }
      catch (e) { if (e.status !== 429) return {error: e.message, status: e.status}; await new Promise(ok => setTimeout(ok, 3000)); } } throw new Error('429'); };
  const s0 = await call('/ranked/matches', {type: 'ranked'});
  return s0.matchId || JSON.stringify(s0); }"""
STEP = """async ({id, keys})=>{
  const call = async (p, body) => { for (let i = 0; i < 40; i++) { try { return await EQApp.api(p, body ? {method: 'POST', body} : {}); }
      catch (e) { if (e.status !== 429) return {error: e.message, status: e.status}; await new Promise(ok => setTimeout(ok, 3000)); } } throw new Error('429'); };
  let s = await call('/ranked/matches/'+id);
  while (s.status === 'active') { if (s.phase === 'question') await call('/ranked/matches/'+id+'/answer', {questionIndex: s.index, choiceIndex: keys[s.index]}); s = await call('/ranked/matches/'+id+'/next', {}); }
  return s.status; }"""

async def page_for(b, w, h, tok):
  mob = w < 900
  ctx = await b.new_context(viewport={'width': w, 'height': h}, service_workers='block', is_mobile=mob, has_touch=mob)
  pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
  await pg.goto(URL)
  await pg.evaluate("t=>{localStorage.setItem('wq_token',t);localStorage.setItem('eq_pwa',JSON.stringify({snoozeUntil:Date.now()+9e8}))}", tok)
  await pg.reload(); await pg.wait_for_timeout(1500)
  await pg.evaluate("()=>Promise.all([EQApp.api('/changelog/seen',{method:'POST',body:{}}),EQApp.api('/ranked/tutorial-done',{method:'POST',body:{}})]).catch(()=>{})")
  return ctx, pg, errs
async def ranked(pg):
  await pg.goto(URL + '/#/ranked'); await pg.reload(); await pg.wait_for_timeout(3500)

async def main():
  async with async_playwright() as p:
    b = await p.chromium.launch()
    boot = await (await b.new_context()).new_page(); await boot.goto(URL)
    users = {}
    for w, _ in WIDTHS:
      n = 's2e%d%d' % (w, random.randint(1000, 99999)); users[w] = (n, (await boot.evaluate(REG, n))['token'])
    an = 's2adm%d' % random.randint(1000, 99999); atok = (await boot.evaluate(REG, an))['token']
    sql(f"UPDATE users SET role = 'admin' WHERE username = '{an}'")
    s1 = sql("SELECT slug FROM ranked_seasons WHERE is_active")
    ok(s1 == 's1', f'ฐานข้อมูลสำเนาอยู่ที่ Season 1 ({s1})')
    # Season 1: ผู้เล่นทุกคนเล่นแล้ว แรงค์สูงสุด Moon Wolf (ตั้งในฐานข้อมูลสำเนา) · เหลือ 3 วัน
    for w, (n, t) in users.items():
      ctx, pg, errs = await page_for(b, w, 900, t); await pg.evaluate("()=>EQApp.api('/ranked/me')"); await ctx.close()
      sql(f"UPDATE ranked_profiles SET league='moon-wolf', division_index=1, quest_rating=2350, wins=3, losses=1, season_highest_league='moon-wolf', tutorial_done=TRUE WHERE mode='vocab' AND user_id=(SELECT id FROM users WHERE username='{n}') AND season_id=(SELECT id FROM ranked_seasons WHERE is_active)")
    sql("UPDATE ranked_seasons SET ends_at = NOW() + INTERVAL '3 days 2 hours' WHERE is_active")
    for w, h in WIDTHS:
      tag = f'[{w}] S1'; n, t = users[w]
      ctx, pg, errs = await page_for(b, w, h, t); await ranked(pg); await pg.evaluate(CLEAN)
      ban = pg.locator('.rk-season-end')
      txt = await ban.inner_text() if await ban.count() else ''
      ok('จะจบในอีก 4 วัน' in txt and 'เหลือ' not in txt.split('\n')[0], f'{tag} แถบแจ้งก่อนซีซันจบ: {txt[:60]!r}')
      chips = await pg.locator('.rk-se-rewards li').all_inner_texts()
      ok(any('กรอบ' in c for c in chips) and len(chips) >= 2, f'{tag} รางวัลที่จะได้ {chips}')
      ok('Season 2' in txt and 'Across the Wild' in txt, f'{tag} บอกซีซันถัดไป')
      ok(await pg.locator('.rk-trail').count() == 0, f'{tag} Season 1 ไม่มี Wild Trail')
      if w in (390, 1280): await ban.screenshot(path=f'{OUT}/s2_{w}_banner.png')
      ok(await pg.evaluate("()=>document.documentElement.scrollWidth<=innerWidth+1"), f'{tag} ไม่ล้นแนวนอน')
      ok(not errs, f'{tag} ไม่มี JS error {errs[:2]}')
      await ctx.close()
    # แอดมินปิดซีซัน (API จริง)
    actx, apg, aerrs = await page_for(b, 1280, 800, atok)
    r = await apg.evaluate("()=>EQApp.api('/ranked/admin/season/rollover',{method:'POST',body:{}})")
    ok(r.get('closed') == 's1' and r.get('opened') == 's2' and r.get('theme') == 'Across the Wild', f'ปิด S1 → เปิด {r.get("opened")} {r.get("theme")} · รางวัล {r.get("rewardsGranted")} · integrity {r.get("integrity")}')
    for w, h in WIDTHS:
      tag = f'[{w}] S2'; n, t = users[w]
      ctx, pg, errs = await page_for(b, w, h, t); await ranked(pg)
      ss = pg.locator('.rk-ss')
      ok(await ss.count() == 1, f'{tag} หน้าสรุปซีซันขึ้นเอง')
      sst = await ss.inner_text() if await ss.count() else ''
      ok('Season 1' in sst and 'หมาป่าจันทรา' in sst and 'แมวป่ายอดผา' in sst and 'ลดลงตามกติกาซีซันใหม่' in sst, f'{tag} สรุป: แรงค์สูงสุด + เริ่ม S2 ที่แมวป่ายอดผา (soft reset)')
      ok('กรอบหมาป่าจันทรา' in sst and 'S1' in sst.upper(), f'{tag} รางวัลปลายซีซันในสรุป')
      if w in (390, 1280): await pg.screenshot(path=f'{OUT}/s2_{w}_summary.png')
      await pg.locator('[data-ss="close"]').click(); await pg.wait_for_timeout(800)
      ok(await pg.locator('.rk-ss').count() == 0, f'{tag} ปิดสรุปได้')
      await ranked(pg)
      ok(await pg.locator('.rk-ss').count() == 0, f'{tag} สรุปไม่แสดงซ้ำ')
      await pg.evaluate(CLEAN)
      tr = pg.locator('.rk-trail')
      ok(await tr.count() == 1 and await pg.locator('.rk-tr-step').count() == 9, f'{tag} Wild Trail 9 จุด')
      if w == 390:
        # เล่นจริง 5 แมตช์ (ลีกเริ่ม S2 = Crest Lynx คิวผู้เล่นจริง → ใช้ผู้เล่นนี้ที่ลีกต้นในฐานข้อมูลสำเนาเพื่อเจอ NPC)
        sql(f"UPDATE ranked_profiles SET league='trail-finch', division_index=0, quest_rating=0 WHERE mode='vocab' AND user_id=(SELECT id FROM users WHERE username='{n}') AND season_id=(SELECT id FROM ranked_seasons WHERE is_active)")
        for i in range(5):
          mid = await pg.evaluate(PLAY, None)
          if not isinstance(mid, int): ok(False, f'{tag} เริ่มแมตช์ไม่ได้: {mid}'); break
          sql(f"UPDATE ranked_matches SET npc_plan = (SELECT jsonb_agg(jsonb_set(p, '{{correct}}', 'false')) FROM jsonb_array_elements(npc_plan) p) WHERE id = {mid}")
          keys = [q['correctIndex'] for q in json.loads(sql(f"SELECT questions FROM ranked_matches WHERE id = {mid}"))]
          st = await pg.evaluate(STEP, {'id': mid, 'keys': keys})
          ok(st == 'finished', f'{tag} แมตช์ {i + 1} จบ ({st})')
        await ranked(pg); await pg.evaluate(CLEAN)
        ok(await pg.locator('.rk-trail[open]').count() == 1, f'{tag} มีจุดรอรับ → การ์ดเปิดเอง')
        btns = pg.locator('[data-trail-claim]')
        nclaim = await btns.count()
        ok(nclaim >= 2, f'{tag} ปุ่มรับรางวัล {nclaim} จุด (เล่นจบ 5 แมตช์ + ตอบถูกติดกัน 8 ข้อ)')
        uid = sql(f"SELECT id FROM users WHERE username='{n}'")
        exp0 = int(sql(f"SELECT exp FROM users WHERE id={uid}"))
        await pg.locator('.rk-trail').scroll_into_view_if_needed()
        await pg.screenshot(path=f'{OUT}/s2_{w}_trail_before.png')
        await btns.first.click(); await pg.wait_for_timeout(2000)
        exp1 = int(sql(f"SELECT exp FROM users WHERE id={uid}"))
        ok(exp1 - exp0 == 40, f'{tag} กดรับ → EXP +{exp1 - exp0}')
        ok(await pg.locator('.rk-tr-step.is-claimed').count() == 1, f'{tag} จุดที่รับแล้วแสดง "รับแล้ว"')
        await pg.locator('.rk-trail').scroll_into_view_if_needed()
        await pg.screenshot(path=f'{OUT}/s2_{w}_trail_after.png')
      elif w == 1280:
        await pg.locator('.rk-trail > summary').click(); await pg.wait_for_timeout(400)
        await pg.locator('.rk-trail').scroll_into_view_if_needed(); await pg.screenshot(path=f'{OUT}/s2_{w}_trail.png')
      # รางวัลแรงค์: เหรียญ S1 มีป้ายซีซัน
      await pg.locator('[data-rk="rewards"]').first.click(); await pg.wait_for_selector('.rk-rw-list', timeout=15000)
      tags = await pg.locator('.rk-sbadge-tag').all_inner_texts()
      ok('S1' in tags, f'{tag} เหรียญประจำซีซันมีป้าย {tags}')
      if w == 390: await pg.locator('.rk-rewards').screenshot(path=f'{OUT}/s2_{w}_rewards.png')
      ok(await pg.evaluate("()=>document.documentElement.scrollWidth<=innerWidth+1"), f'{tag} ไม่ล้นแนวนอน')
      ok(not errs, f'{tag} ไม่มี JS error {errs[:2]}')
      await ctx.close()
    # แอดมิน: ส่วนซีซัน
    await ranked(apg); await apg.evaluate(CLEAN)
    await apg.locator('[data-rk="analytics"]:visible').first.click()
    await apg.wait_for_selector('#rk-an-seasons h3', timeout=20000)
    st = await apg.locator('#rk-an-seasons').inner_text()
    ok('Season 1' in st and 'Season 2' in st and 'ปิดซีซัน' in st, f'แอดมิน: รายการซีซัน + รายงานปิดซีซัน')
    ok(await apg.locator('#rk-an-end input[type=datetime-local]').count() == 1, 'แอดมิน: ช่องตั้งวันจบ')
    await apg.locator('#rk-an-seasons').screenshot(path=f'{OUT}/s2_admin_seasons.png')
    ok(not aerrs, f'แอดมิน ไม่มี JS error {aerrs[:2]}')
    # v1.37.1 ปิด Season 2 → เหรียญ S2 (SVG วาดเอง) ในหน้าสรุปและรางวัลแรงค์ · Wild Trail ข้อความ 8 จาก 9
    for w, (n, t) in users.items():
      sql(f"UPDATE ranked_profiles SET wins=GREATEST(wins,1), season_highest_league='storm-falcon' WHERE mode='vocab' AND user_id=(SELECT id FROM users WHERE username='{n}') AND season_id=(SELECT id FROM ranked_seasons WHERE is_active)")
    r2 = await apg.evaluate("()=>EQApp.api('/ranked/admin/season/rollover',{method:'POST',body:{}})")
    ok(r2.get('closed') == 's2' and r2.get('opened') == 's3', f'ปิด S2 → เปิด {r2.get("opened")} {r2.get("theme")}')
    for w, h in WIDTHS:
      tag = f'[{w}] S3'; n, t = users[w]
      ctx, pg, errs = await page_for(b, w, h, t); await ranked(pg)
      ss = pg.locator('.rk-ss')
      sst = await ss.inner_text() if await ss.count() else ''
      ok('Season 2' in sst and 'Wild Pathfinder' in sst and 'Across the Wild' in sst, f'{tag} สรุป S2: ฉายา Wild Pathfinder + กรอบ Across the Wild')
      ok(await pg.locator('.rk-ss .rk-medal svg').count() == 1, f'{tag} สรุปมีเหรียญ S2 (SVG)')
      if w in (390, 1280): await ss.screenshot(path=f'{OUT}/s3_{w}_summary_s2.png')
      await pg.locator('[data-ss="rewards"]').click(); await pg.wait_for_selector('.rk-rw-list', timeout=15000)
      med = pg.locator('.rk-rw .rk-medal')
      ok(await med.count() == 1, f'{tag} รางวัลแรงค์มีเหรียญ S2')
      lbl = await med.first.get_attribute('aria-label') if await med.count() else ''
      ok('Season 2' in (lbl or '') and 'เหยี่ยวพายุ' in (lbl or ''), f'{tag} เหรียญมีคำอธิบายสำหรับโปรแกรมอ่านหน้าจอ: {lbl!r}')
      bb = await med.first.bounding_box() if await med.count() else None
      ok(bb and 50 <= bb['width'] <= 62, f'{tag} ขนาดเหรียญ {bb and round(bb["width"])}px')
      ok('S1' in await pg.locator('.rk-sbadge-tag').all_inner_texts(), f'{tag} เหรียญ S1 ยังเป็นแบบป้าย')
      if w in (390, 1280): await pg.locator('.rk-rewards').screenshot(path=f'{OUT}/s3_{w}_rewards.png')
      ok(await pg.evaluate("()=>document.documentElement.scrollWidth<=innerWidth+1"), f'{tag} ไม่ล้นแนวนอน')
      ok(not errs, f'{tag} ไม่มี JS error {errs[:2]}')
      await ctx.close()
    await b.close()
  print('FAILS', len(FAILS))
asyncio.run(main())
