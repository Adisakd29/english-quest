"""
v1.39.0 ฉายาประจำโหมด — หน้าเว็บจริง (390 / 820 / 1280 / 1920) · เซิร์ฟเวอร์ dev :3100
  ผู้เล่นใหม่มีผลการเล่นจริงในตารางของโหมด (คำที่จำได้ 120 · Endless 25 คะแนน) → เปิดแอป → แจ้งฉายาใหม่ (Word Seeker · Endless Runner)
  → ชนะ Word Tiles กับเพื่อนผ่าน API จริง → เปลี่ยนหน้า → แจ้ง "Tile Starter"
  → โปรไฟล์แสดงป้ายขั้นทองแดง · กล่องเลือกมีฉายาโหมด + "ใกล้ได้" พร้อมแถบความคืบหน้า → เลือก Tile Starter → แชทโลกแสดงหลังชื่อ
  ไม่ล้นแนวนอน · ไม่มี JS error
"""
import asyncio, json, random, subprocess, sys
from playwright.async_api import async_playwright
URL = 'http://localhost:3100'; DB = 'postgresql://postgres:postgres@localhost:5432/eq_dev'
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
sql = lambda q: subprocess.run(['psql', DB, '-tAc', q], capture_output=True, text=True).stdout.strip()
REG = """async (n)=>{const r=await fetch('/api/auth/register',{credentials:'omit',method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:n,email:n+'@gmail.com',password:'password123'})});return r.json()}"""
NOANIM = '*,*::before,*::after{animation:none!important;transition:none!important}'
CLEAN = "()=>document.querySelectorAll('.modal-overlay').forEach(m=>{if(!m.querySelector('.tp-card'))m.remove()})"
FAILS = []
def ok(c, m):
  print(('PASS ' if c else 'FAIL ') + m, flush=True)
  if not c: FAILS.append(m)
noflow = "()=>document.documentElement.scrollWidth<=innerWidth+1"

async def run(b, w, h):
  tag = f'[{w}]'; mob = w < 900
  ctx = await b.new_context(viewport={'width': w, 'height': h}, service_workers='block', is_mobile=mob, has_touch=mob)
  pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
  # บันทึกทุกข้อความแจ้งเตือนที่ปรากฏ (ข้อความแสดง 7 วิ — ตรวจทีหลังได้แม้หายไปแล้ว)
  await pg.add_init_script("window.__toasts=[];document.addEventListener('DOMContentLoaded',()=>new MutationObserver(ms=>{for(const x of ms)for(const n of x.addedNodes)if(n.classList&&n.classList.contains('toast'))window.__toasts.push(n.textContent)}).observe(document.body,{childList:true,subtree:true}))")
  await pg.goto(URL); name = 'mt%d%d' % (w, random.randint(1000, 99999)); r = await pg.evaluate(REG, name); uid = r['user']['id']
  fr = await pg.evaluate(REG, 'mf%d%d' % (w, random.randint(1000, 99999)))
  sql(f"INSERT INTO word_progress (user_id, word_id, level, status) SELECT {uid}, 'mte' || g, 'A1', 'known' FROM generate_series(1, 120) g")
  sql(f"INSERT INTO endless_runs (user_id, status, score) VALUES ({uid}, 'over', 25)")
  await pg.evaluate("t=>{localStorage.setItem('wq_token',t);localStorage.setItem('eq_pwa',JSON.stringify({snoozeUntil:Date.now()+9e8}))}", r['token'])
  await pg.reload(); await pg.add_style_tag(content=NOANIM); await pg.wait_for_timeout(6000)
  await pg.evaluate("()=>EQApp.api('/changelog/seen',{method:'POST',body:{}}).catch(()=>{})")
  ts = [t for t in await pg.evaluate("()=>window.__toasts") if 'ได้ฉายาใหม่' in t]
  ok(any('Word Seeker' in t for t in ts) and any('Endless Runner' in t for t in ts), f'{tag} แจ้งฉายาใหม่ 2 อัน: {[t.split("—")[0] for t in ts]}')
  await pg.screenshot(path=f'{OUT}/mt_{w}_toast.png')
  # ชนะ Word Tiles กับเพื่อน (API จริง · อีกฝ่ายยอมแพ้หลังเล่นครบ 3 ตา)
  sql(f"INSERT INTO friendships (requester_id, addressee_id, status) VALUES ({uid}, {fr['user']['id']}, 'accepted')")
  g = await pg.evaluate("()=>EQApp.api('/wordtiles/friend',{method:'POST',body:{}})")
  await pg.evaluate("([tok,code])=>fetch('/api/wordtiles/join',{method:'POST',credentials:'omit',headers:{'Content-Type':'application/json',Authorization:'Bearer '+tok},body:JSON.stringify({code})})", [fr['token'], g['code']])
  sql(f"UPDATE wt_players SET plays = 3 WHERE game_id = {g['id']}")
  await pg.evaluate("([tok,id])=>fetch('/api/wordtiles/games/'+id+'/resign',{method:'POST',credentials:'omit',headers:{'Content-Type':'application/json',Authorization:'Bearer '+tok},body:'{}'})", [fr['token'], g['id']])
  await pg.evaluate("()=>EQTitle.checkNew(true)"); await pg.wait_for_timeout(1200)
  ok(sum('ได้ฉายาใหม่: Tile Starter' in t for t in await pg.evaluate("()=>window.__toasts")) == 1, f'{tag} ชนะ Word Tiles → แจ้ง "Tile Starter" (ครั้งเดียว)')
  ok(sum('Word Seeker' in t for t in await pg.evaluate("()=>window.__toasts")) == 1, f'{tag} ฉายาเดิมไม่แจ้งซ้ำ')
  # โปรไฟล์ + กล่องเลือก
  await pg.evaluate("()=>EQApp.navigateTo('profile')"); await pg.wait_for_timeout(2500); await pg.evaluate(CLEAN)
  chip = pg.locator('#screen-profile .pf-title')
  cls = await chip.get_attribute('class') if await chip.count() else ''
  ok('title-style-mode1' in (cls or ''), f'{tag} โปรไฟล์แสดงป้ายขั้นทองแดง ({await chip.inner_text() if await chip.count() else "-"})')
  await pg.locator('[data-pf-title-edit]').click(); await pg.wait_for_selector('.tp-card', timeout=8000)
  opts = await pg.evaluate("()=>[...document.querySelectorAll('.tp-card input[name=tp]')].map(i=>i.value)")
  ok({'mode:vocab-1', 'mode:endless-1', 'mode:wordtiles-1'} <= set(opts), f'{tag} ตัวเลือกฉายาโหมด: {[o for o in opts if o.startswith("mode:")]}')
  nx = pg.locator('.tp-mode-next li')
  ok(await nx.count() == 4 and await pg.locator('.tp-mode-next .tp-bar > span').count() == 4, f'{tag} "ใกล้ได้" 4 อัน + แถบความคืบหน้า')
  first = await nx.first.inner_text()
  ok('ตอนนี้' in first, f'{tag} ใกล้ได้ที่สุด: {first.splitlines()[0]!r}')
  card = await pg.locator('.tp-card').bounding_box()
  ok(card and card['x'] >= 0 and card['x'] + card['width'] <= w + 1, f'{tag} กล่องเลือกอยู่ในจอ')
  await pg.locator('.tp-card').evaluate("e=>{const n=e.querySelector('.tp-mode-next'); if(n) n.scrollIntoView({block:'center'})}")
  await pg.screenshot(path=f'{OUT}/mt_{w}_picker.png')
  await pg.locator('.tp-card input[value="mode:wordtiles-1"]').check(); await pg.locator('[data-tp-ok]').click(); await pg.wait_for_timeout(1500)
  ok(sql(f"SELECT title_pref || ':' || mode_title FROM users WHERE id = {uid}") == 'mode:wordtiles-1', f'{tag} เลือก Tile Starter (บันทึก)')
  msg = 'ฉายาโหมด %d' % random.randint(100, 999)
  t = await pg.evaluate("async(t)=>(await EQApp.api('/world-chat',{method:'POST',body:{body:t}})).message.user.title", msg)
  ok(t == {'name': 'Tile Starter', 'style': 'mode1'}, f'{tag} payload แชท: {t}')
  await pg.reload(); await pg.add_style_tag(content=NOANIM); await pg.wait_for_timeout(2500); await pg.evaluate(CLEAN)
  await pg.evaluate("()=>EQWorldChat.open()"); await pg.wait_for_timeout(2000)
  row = pg.locator('.gc-msg, li', has_text=msg).last
  ok(await row.locator('.gc-title.title-style-mode1').count() == 1, f'{tag} แชทโลกแสดงป้ายหลังชื่อ')
  await row.scroll_into_view_if_needed(); await pg.screenshot(path=f'{OUT}/mt_{w}_chat.png')
  await pg.evaluate("()=>EQWorldChat.close && EQWorldChat.close()")
  # ฉายาลับ: ก่อนได้ = ??? (ไม่มีคำใบ้) · Endless 200 คะแนน → "ปลดล็อกฉายาลับ!" → เห็นชื่อ + เงื่อนไข
  await pg.evaluate("()=>EQApp.navigateTo('home')"); await pg.wait_for_timeout(600)
  await pg.evaluate("()=>EQApp.navigateTo('profile')"); await pg.wait_for_timeout(2200); await pg.evaluate(CLEAN)
  await pg.locator('[data-pf-title-edit]').click(); await pg.wait_for_selector('.tp-secrets', timeout=8000)
  head = await pg.locator('.tp-secrets .page-sub').inner_text()
  locked = await pg.locator('.tp-secrets .is-locked').all_inner_texts()
  ok('0/8' in head and len(locked) == 8 and all(x.strip() == '???' for x in locked), f'{tag} ฉายาลับ 0/8 · แสดงแค่ ??? (ไม่มีคำใบ้)')
  ok('Unbreakable' not in await pg.locator('.tp-card').inner_text(), f'{tag} ไม่เผยชื่อฉายาลับก่อนปลดล็อก')
  await pg.keyboard.press('Escape'); await pg.evaluate(CLEAN)
  sql(f"INSERT INTO endless_runs (user_id, status, score) VALUES ({uid}, 'over', 200)")
  await pg.evaluate("()=>EQTitle.checkNew(true)"); await pg.wait_for_timeout(4500)
  sec = [t for t in await pg.evaluate("()=>window.__toasts") if 'ปลดล็อกฉายาลับ! Unbreakable' in t]
  ok(len(sec) == 1, f'{tag} แจ้ง "ปลดล็อกฉายาลับ! Unbreakable"')
  if w in (390, 1280): await pg.screenshot(path=f'{OUT}/mt_{w}_secret_toast.png')
  await pg.locator('[data-pf-title-edit]').click(); await pg.wait_for_selector('.tp-secrets', timeout=8000)
  ok('1/8' in await pg.locator('.tp-secrets .page-sub').inner_text() and await pg.locator('.tp-secrets .is-owned .eq-title.title-style-secret').count() == 1, f'{tag} ฉายาลับปลดล็อก 1/8 + ป้ายพิเศษ')
  ok(sql(f"SELECT mode_title FROM users WHERE id = {uid}") == 'wordtiles-1', f'{tag} ไม่ทับฉายาที่ผู้เล่นเลือกเอง')
  await pg.locator('.tp-card').evaluate("e=>{const n=e.querySelector('.tp-secrets'); if(n) n.scrollIntoView({block:'center'})}")
  await pg.screenshot(path=f'{OUT}/mt_{w}_secrets.png')
  await pg.locator('.tp-card input[value="mode:secret-unbreakable"]').check(); await pg.locator('[data-tp-ok]').click(); await pg.wait_for_timeout(1500)
  chip = pg.locator('#screen-profile .pf-title.title-style-secret')
  ok(await chip.count() == 1 and 'Unbreakable' in await chip.inner_text(), f'{tag} เลือกฉายาลับ → โปรไฟล์แสดงป้ายพิเศษ')
  if w in (390, 1280): await pg.screenshot(path=f'{OUT}/mt_{w}_secret_profile.png')
  ok(await pg.evaluate(noflow), f'{tag} ไม่ล้นแนวนอน')
  ok(not errs, f'{tag} ไม่มี JS error {errs[:2]}')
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
