"""
v1.38.0 ข้อพิมพ์คำใน Ranked — หน้าเว็บจริง (390 / 820 / 1280 / 1920) · ฐานข้อมูลสำเนา eq_e2e_s2 · เซิร์ฟเวอร์พอร์ต 3200
  ผู้เล่น Crest Lynx เริ่มเกมจากหน้า Ranked → ข้อก่อนหน้าตอบผ่าน API → กลับเข้าเกมทางหน้าเว็บที่ข้อพิมพ์
  ข้อแรก: คำใบ้ (ตัวแรก + จำนวนตัวอักษร) · ช่องตัวอักษรตามจำนวน · ช่องพิมพ์ใส่ตัวแรกไว้และโฟกัสอยู่ · พิมพ์ → ช่องแสดงตาม · Enter → ถูก +700
  ข้อสอง: พิมพ์ผิด → กรอบแดง + เฉลยคำที่ถูก + คำที่พิมพ์ · ไม่ล้น · ไม่มี JS error
"""
import asyncio, json, random, subprocess, sys
from playwright.async_api import async_playwright
URL = 'http://localhost:3200'; DB = 'postgresql://postgres:postgres@localhost:5432/eq_e2e_s2'
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
sql = lambda q: subprocess.run(['psql', DB, '-tAc', q], capture_output=True, text=True).stdout.strip()
REG = """async (n)=>{const r=await fetch('/api/auth/register',{credentials:'omit',method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:n,email:n+'@gmail.com',password:'password123'})});return r.json()}"""
FAILS = []
def ok(c, m):
  print(('PASS ' if c else 'FAIL ') + m, flush=True)
  if not c: FAILS.append(m)
# ตอบผ่าน API จนถึงข้อ upto (ไม่รวม) — ข้อพิมพ์ตอบด้วย text
UPTO = """async ({id, qs, upto})=>{
  const call = async (p, body) => { for (let i = 0; i < 40; i++) { try { return await EQApp.api(p, body ? {method:'POST', body} : {}); }
    catch (e) { if (e.status !== 429) throw e; await new Promise(ok => setTimeout(ok, 3000)); } } };
  let s = await call('/ranked/matches/'+id);
  while (s.status === 'active' && !(s.phase === 'question' && s.index === upto)) {
    if (s.phase === 'question') { const q = qs[s.index]; await call('/ranked/matches/'+id+'/answer', q.type === 'spell' ? {questionIndex: s.index, text: q.answer} : {questionIndex: s.index, choiceIndex: q.correctIndex}); }
    s = await call('/ranked/matches/'+id+'/next', {});
  }
  return s.index; }"""

async def run(b, w, h):
  tag = f'[{w}]'
  mob = w < 900
  ctx = await b.new_context(viewport={'width': w, 'height': h}, service_workers='block', is_mobile=mob, has_touch=mob)
  pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
  await pg.goto(URL)
  name = 'sp%d%d' % (w, random.randint(1000, 99999)); tok = (await pg.evaluate(REG, name))['token']
  uid = int(sql(f"SELECT id FROM users WHERE username = '{name}'"))
  await pg.evaluate("t=>{localStorage.setItem('wq_token',t);localStorage.setItem('eq_pwa',JSON.stringify({snoozeUntil:Date.now()+9e8}))}", tok)
  await pg.reload(); await pg.wait_for_timeout(1500)
  await pg.evaluate("()=>Promise.all([EQApp.api('/changelog/seen',{method:'POST',body:{}}),EQApp.api('/ranked/tutorial-done',{method:'POST',body:{}}),EQApp.api('/ranked/me')]).catch(()=>{})")
  sql(f"UPDATE ranked_profiles SET league='crest-lynx', division_index=3, quest_rating=1320, tutorial_done=TRUE WHERE user_id={uid} AND mode='vocab' AND season_id=(SELECT id FROM ranked_seasons WHERE is_active)")
  await pg.goto(URL + '/#/ranked'); await pg.reload(); await pg.wait_for_timeout(3000)
  await pg.evaluate("()=>document.querySelectorAll('.modal-overlay').forEach(m=>m.remove())")
  await pg.locator('[data-rk="ranked"]').first.click()
  await pg.wait_for_selector('.rk-choice, .rk-spell', timeout=20000)
  mid = int(sql(f"SELECT id FROM ranked_matches WHERE user_id = {uid} ORDER BY id DESC LIMIT 1"))
  qs = json.loads(sql(f"SELECT questions FROM ranked_matches WHERE id = {mid}"))
  sp = [i for i, q in enumerate(qs) if q['type'] == 'spell']
  ok(len(sp) == 2, f'{tag} เกม Crest Lynx มีข้อพิมพ์ {len(sp)} ข้อ (ข้อ {[i + 1 for i in sp]})')
  for k, target in enumerate(sp):
    q = qs[target]; ans = q['answer']
    if (await pg.evaluate(UPTO, {'id': mid, 'qs': qs, 'upto': target})) != target: ok(False, f'{tag} ไปถึงข้อ {target + 1} ไม่ได้'); break
    await pg.reload(); await pg.wait_for_timeout(2500)
    await pg.evaluate("()=>document.querySelectorAll('.modal-overlay').forEach(m=>m.remove())")
    if not await pg.locator('.rk-spell').count():
      await pg.locator('[data-rk="resume"], [data-rk="ranked"]').first.click()
    await pg.wait_for_selector('.rk-spell', timeout=20000)
    hint = await pg.locator('.rk-spell-hint').inner_text()
    ok(f'ขึ้นต้นด้วย {ans[0]}' in hint and f'{len(ans)} ตัวอักษร' in hint, f'{tag} ข้อ {target + 1} คำใบ้: {hint.splitlines()[0][:60]!r}')
    ok(await pg.locator('.rk-spell-slots span').count() == len(ans), f'{tag} ช่องตัวอักษร {len(ans)} ช่อง')
    inp = pg.locator('#rk-spell-input')
    ok(await inp.input_value() == ans[0], f'{tag} ใส่ตัวแรกไว้ให้')
    ok(await pg.evaluate("()=>document.activeElement && document.activeElement.id === 'rk-spell-input'"), f'{tag} โฟกัสที่ช่องพิมพ์')
    ok(await pg.locator('.rk-type-spell').count() == 1 and 'พิมพ์คำ' in await pg.locator('.rk-type-spell').inner_text(), f'{tag} ป้ายชนิดข้อ "พิมพ์คำ"')
    prompt = await pg.locator('.rk-prompt').inner_text()
    ok(ans not in prompt.lower(), f'{tag} โจทย์ไม่มีคำตอบ: {prompt!r}')
    typed = ans[1:] if k == 0 else ans[1:] + 'q'
    await inp.press('End'); await inp.type(typed.upper() if k == 0 else typed, delay=30)
    slots = ''.join(await pg.locator('.rk-spell-slots span').all_inner_texts())
    ok(slots.lower() == (ans if k == 0 else ans)[:len(ans)].lower(), f'{tag} ช่องแสดงตามที่พิมพ์ ({slots})')
    if w in (390, 1280): await pg.screenshot(path=f'{OUT}/spell_{w}_q{k + 1}_typing.png')
    await inp.press('Enter')
    await pg.wait_for_selector('#rk-next:not(.hidden)', timeout=10000)
    fb = await pg.locator('#rk-reveal').inner_text()
    if k == 0:
      ok(await pg.locator('#rk-spell-input.correct').count() == 1 and 'ถูกต้อง +700' in fb, f'{tag} ตอบถูก (พิมพ์ตัวใหญ่ได้) +700: {fb.splitlines()[0]!r}')
    else:
      ok(await pg.locator('#rk-spell-input.wrong').count() == 1 and f'คำตอบที่ถูก: {ans}' in fb and f'คุณพิมพ์ {ans}q' in fb, f'{tag} ตอบผิด: เฉลย + คำที่พิมพ์')
    ok(await pg.locator('#rk-spell-input[disabled]').count() == 1, f'{tag} ล็อกช่องหลังส่ง')
    bc = await pg.evaluate("()=>getComputedStyle(document.getElementById('rk-spell-input')).borderTopColor")
    ok(bc == ('rgb(63, 179, 122)' if k == 0 else 'rgb(229, 83, 75)'), f'{tag} กรอบช่องพิมพ์สี{"เขียว" if k == 0 else "แดง"} ({bc})')
    if w in (390, 1280): await pg.screenshot(path=f'{OUT}/spell_{w}_q{k + 1}_reveal.png')
    row = sql(f"SELECT correct, points, typed_text FROM ranked_answers WHERE match_id = {mid} AND slot = 0 AND question_index = {target}")
    ok(row == (f't|700|{ans[0] + ans[1:].upper()}' if k == 0 else f'f|0|{ans}q'), f'{tag} บันทึกในฐานข้อมูล (คำที่พิมพ์จริง) {row}')
  ok(await pg.evaluate("()=>document.documentElement.scrollWidth<=innerWidth+1"), f'{tag} ไม่ล้นแนวนอน')
  ok(not errs, f'{tag} ไม่มี JS error {errs[:2]}')
  await pg.evaluate("()=>EQApp.api('/ranked/matches/%d/forfeit',{method:'POST',body:{}}).catch(()=>{})" % mid)
  await ctx.close()

async def main():
  async with async_playwright() as p:
    b = await p.chromium.launch()
    for w, h in ((390, 844), (820, 1180), (1280, 800), (1920, 1080)):
      try: await run(b, w, h)
      except Exception as e: ok(False, f'[{w}] exception {e!r}'[:300])
    await b.close()
  print('FAILS', len(FAILS))
asyncio.run(main())
