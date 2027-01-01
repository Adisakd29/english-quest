"""
v1.39.0 ฉายาล้มบอส + TGAT1 ระดับ 4 — หน้าเว็บจริง (390 / 820 / 1280 / 1920) · เซิร์ฟเวอร์ dev :3100
  ฉายา: ผู้เล่นใหม่ผ่าน Boss Challenge A1 จริง (เริ่ม/ส่งผ่าน API ในหน้าเว็บ) → เปิดแอปใหม่ → ข้อความ "ได้ฉายาใหม่: A1 Boss Breaker" ครั้งเดียว
        → โปรไฟล์แสดงป้าย boss · กล่องเลือกมี boss:path-a1 + รายการฉายาที่ยังไม่ได้พร้อมวิธีได้ · แชทโลกแสดงป้ายหลังชื่อ
        → ชนะ Frost Giant (บันทึกผลใน xmas_wins) → เลือก Frost Breaker ได้ · ป้าย frost
  TGAT: หน้า TCAS → TGAT1 10 ชุด · ชุด 9–10 ป้าย "ระดับ 4 · ขั้นสูงสุด" · เปิดฝึกชุด 9 ได้ ตอบข้อแรกได้
  ไม่ล้นแนวนอน · ไม่มี JS error
"""
import asyncio, json, random, subprocess, sys
from playwright.async_api import async_playwright
URL = 'http://localhost:3100'; DB = 'postgresql://postgres:postgres@localhost:5432/eq_dev'
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
sql = lambda q: subprocess.run(['psql', DB, '-tAc', q], capture_output=True, text=True).stdout.strip()
REG = """async (n)=>{const r=await fetch('/api/auth/register',{credentials:'omit',method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:n,email:n+'@gmail.com',password:'password123'})});return r.json()}"""
NOANIM = '*,*::before,*::after{animation:none!important;transition:none!important}'
FAILS = []
def ok(c, m):
  print(('PASS ' if c else 'FAIL ') + m, flush=True)
  if not c: FAILS.append(m)
noflow = "()=>document.documentElement.scrollWidth<=innerWidth+1"

async def run(b, w, h):
  tag = f'[{w}]'; mob = w < 900
  ctx = await b.new_context(viewport={'width': w, 'height': h}, service_workers='block', is_mobile=mob, has_touch=mob)
  pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
  # บันทึกทุกข้อความแจ้งเตือนที่ปรากฏ (ข้อความแสดง 7 วิ · v1.39.0 มีฉายาโหมดแจ้งพร้อมกันด้วย)
  await pg.add_init_script("window.__toasts=[];document.addEventListener('DOMContentLoaded',()=>new MutationObserver(ms=>{for(const x of ms)for(const n of x.addedNodes)if(n.classList&&n.classList.contains('toast'))window.__toasts.push(n.textContent)}).observe(document.body,{childList:true,subtree:true}))")
  await pg.goto(URL); name = 'bt%d%d' % (w, random.randint(1000, 99999)); r = await pg.evaluate(REG, name); uid = r['user']['id']
  await pg.evaluate("t=>{localStorage.setItem('wq_token',t);localStorage.setItem('eq_pwa',JSON.stringify({snoozeUntil:Date.now()+9e8}))}", r['token'])
  await pg.reload(); await pg.wait_for_timeout(1500)
  await pg.evaluate("()=>EQApp.api('/changelog/seen',{method:'POST',body:{}}).catch(()=>{})")
  # Boss Challenge A1 จริง: ปลดล็อก (รู้คำ A1) → เริ่ม → ส่งคำตอบถูก (อ่านเฉลยจากฐานข้อมูล)
  sql(f"INSERT INTO word_progress (user_id, word_id, level, status) SELECT {uid}, public_id, 'A1', 'known' FROM vocab_senses WHERE cefr = 'A1' ON CONFLICT DO NOTHING")
  st = await pg.evaluate("()=>EQApp.api('/assessments/boss/A1/start',{method:'POST',body:{}})")
  key = json.loads(sql(f"SELECT json_agg((q->>'correctIndex')::int) FROM assessments a, jsonb_array_elements(a.questions) q WHERE a.id = {st['attemptId']}"))
  res = await pg.evaluate("([id,a])=>EQApp.api('/assessments/'+id+'/submit',{method:'POST',body:{answers:a}})", [st['attemptId'], key])
  ok(res['result']['passed'], f'{tag} ผ่าน Boss Challenge A1 จริง ({res["result"]["percent"]}%)')
  await pg.wait_for_timeout(800)
  ok(sql(f"SELECT string_agg(title_id, ',') FROM user_boss_titles WHERE user_id = {uid}") == 'path-a1', f'{tag} ได้ฉายา path-a1 ทันทีหลังส่ง')
  # เปิดแอปใหม่ → ข้อความแจ้งครั้งเดียว
  await pg.reload(); await pg.add_style_tag(content=NOANIM)
  for _ in range(30):   # รอข้อความแจ้ง (สูงสุด 15 วิ — เครื่องทดสอบช้าเมื่อรันหลายหน้าพร้อมกัน)
    if any('ได้ฉายาใหม่: A1 Boss Breaker' in t for t in await pg.evaluate("()=>window.__toasts")): break
    await pg.wait_for_timeout(500)
  await pg.wait_for_timeout(1500)
  seen = [t for t in await pg.evaluate("()=>window.__toasts") if 'ได้ฉายาใหม่: A1 Boss Breaker' in t]   # (ผู้เล่นทดสอบรู้คำ A1 ครบ → ได้ฉายาโหมดคำศัพท์ด้วย)
  ok(len(seen) == 1, f'{tag} แจ้ง "ได้ฉายาใหม่: A1 Boss Breaker" (ครั้งเดียว) · พบ {len(seen)} · ทั้งหมด {[t[:28] for t in await pg.evaluate("()=>window.__toasts")]}')
  await pg.evaluate("()=>EQApp.toast('ได้ฉายาใหม่: A1 Boss Breaker — ผ่าน Boss Challenge ระดับ A1 ในเส้นทางเรียน · เปลี่ยนฉายาได้ที่โปรไฟล์','success',{ms:7000})")   # ตรวจขนาด/ตำแหน่งข้อความแจ้งแบบเดียวกัน
  toast = pg.locator('#toast-container .toast', has_text='A1 Boss Breaker').last
  await pg.screenshot(path=f'{OUT}/boss_{w}_toast.png')
  tb = await toast.first.bounding_box() if await toast.count() else None
  ok(tb and tb['x'] >= 0 and tb['x'] + tb['width'] <= w + 1, f'{tag} ข้อความแจ้งอยู่ในจอ')
  again = await pg.evaluate("()=>EQTitle.checkNew(true)")
  ok(again == [], f'{tag} แจ้งครั้งเดียว (เรียกซ้ำได้ {again})')
  # โปรไฟล์ + กล่องเลือก
  await pg.evaluate("()=>EQApp.navigateTo('profile')"); await pg.wait_for_timeout(2500)
  await pg.evaluate("()=>document.querySelectorAll('.modal-overlay').forEach(m=>m.remove())")
  chip = pg.locator('#screen-profile .pf-title.title-style-boss')
  ok(await chip.count() == 1 and 'A1 Boss Breaker' in await chip.inner_text(), f'{tag} โปรไฟล์แสดงป้ายฉายาล้มบอส')
  await pg.screenshot(path=f'{OUT}/boss_{w}_profile.png')
  await pg.locator('[data-pf-title-edit]').click(); await pg.wait_for_selector('.tp-card', timeout=8000)
  opts = await pg.evaluate("()=>[...document.querySelectorAll('.tp-card input[name=tp]')].map(i=>i.value)")
  ok('boss:path-a1' in opts and not any(o.startswith('boss:') and o != 'boss:path-a1' for o in opts), f'{tag} ตัวเลือก: {[o for o in opts if not o.startswith("mode:")]}')
  nxt = await pg.locator('.tp-boss-next:not(.tp-mode-next):not(.tp-secrets) li').all_inner_texts()
  ok(len(nxt) == 3 and all(len(x.strip()) > 10 for x in nxt), f'{tag} ฉายาที่ยังไม่ได้ + วิธีได้: {[x.splitlines()[0] for x in nxt]}')
  card = await pg.locator('.tp-card').bounding_box()
  ok(card and card['x'] >= 0 and card['x'] + card['width'] <= w + 1, f'{tag} กล่องเลือกอยู่ในจอ')
  await pg.screenshot(path=f'{OUT}/boss_{w}_picker.png')
  await pg.keyboard.press('Escape'); await pg.evaluate("()=>document.querySelectorAll('.modal-overlay').forEach(m=>m.remove())")
  # แชทโลก
  msg = 'ล้มบอส %d' % random.randint(100, 999)
  t = await pg.evaluate("async(t)=>(await EQApp.api('/world-chat',{method:'POST',body:{body:t}})).message.user", msg)
  ok(t.get('title') == {'name': 'A1 Boss Breaker', 'style': 'boss'} and not any(k in json.dumps(t) for k in ('email', 'role', '@')), f'{tag} payload แชท: {t.get("title")}')
  await pg.reload(); await pg.add_style_tag(content=NOANIM); await pg.wait_for_timeout(2500)   # ข้อความส่งผ่าน API (ไม่ผ่านช่องพิมพ์) → โหลดประวัติแชทใหม่
  await pg.evaluate("()=>document.querySelectorAll('.modal-overlay').forEach(m=>m.remove())")
  await pg.evaluate("()=>EQWorldChat.open()"); await pg.wait_for_timeout(2000)
  row = pg.locator('.gc-msg, li', has_text=msg).last
  ok(await row.locator('.gc-title.title-style-boss').count() == 1, f'{tag} แชทโลกแสดงป้ายหลังชื่อ')
  await row.scroll_into_view_if_needed(); await pg.screenshot(path=f'{OUT}/boss_{w}_chat.png')
  ok(await pg.evaluate(noflow), f'{tag} ไม่ล้นแนวนอน (แชท)')
  await pg.evaluate("()=>EQWorldChat.close && EQWorldChat.close()")
  # Frost Giant → เลือก Frost Breaker
  sql(f"INSERT INTO xmas_wins (user_id, event_id, kind, ref, tokens) VALUES ({uid}, 'christmas-2026', 'boss', '17', 30)")
  await pg.evaluate("()=>EQApp.navigateTo('home')"); await pg.wait_for_timeout(600)
  await pg.evaluate("()=>EQApp.navigateTo('profile')"); await pg.wait_for_timeout(2500)
  await pg.locator('[data-pf-title-edit]').click(); await pg.wait_for_selector('.tp-card input[value="boss:frost-1"]', timeout=8000)
  await pg.locator('.tp-card input[value="boss:frost-1"]').check(); await pg.locator('[data-tp-ok]').click(); await pg.wait_for_timeout(1500)
  fc = pg.locator('#screen-profile .pf-title.title-style-frost')
  ok(await fc.count() == 1 and 'Frost Breaker' in await fc.inner_text(), f'{tag} เลือก Frost Breaker ได้ (ป้าย frost)')
  if w in (390, 1280): await pg.screenshot(path=f'{OUT}/boss_{w}_frost.png')
  ok(await pg.evaluate(noflow), f'{tag} ไม่ล้นแนวนอน (โปรไฟล์)')
  # TGAT1 ระดับ 4
  await pg.goto(URL + '/#/tcas'); await pg.reload(); await pg.add_style_tag(content=NOANIM); await pg.wait_for_timeout(3000)
  await pg.evaluate("()=>document.querySelectorAll('.modal-overlay').forEach(m=>m.remove())")
  await pg.select_option('#tc-exam-sel', 'tgat1'); await pg.wait_for_timeout(1500)
  sets = pg.locator('.tc-sets > li')
  ok(await sets.count() == 10, f'{tag} TGAT1 {await sets.count()} ชุด')
  l4 = pg.locator('.tc-sets > li .tc-level.is-l4')
  txt = await l4.all_inner_texts()
  ok(len(txt) == 2 and all('ระดับ 4' in x and 'ขั้นสูงสุด' in x and 'C1–C2' in x for x in txt), f'{tag} ป้ายระดับ 4: {[x[:40] for x in txt]}')
  col = await l4.first.evaluate("e=>getComputedStyle(e).color")
  ok(col == 'rgb(15, 118, 110)', f'{tag} สีป้ายระดับ 4 ({col})')
  await sets.nth(8).scroll_into_view_if_needed(); await pg.screenshot(path=f'{OUT}/tgat4_{w}_hub.png')
  ok(await pg.evaluate(noflow), f'{tag} ไม่ล้นแนวนอน (TCAS)')
  await sets.nth(8).locator('[data-tc-practice]').first.click(); await pg.wait_for_timeout(2000)
  ans = pg.locator('[data-tc-ans]')
  ok(await ans.count() >= 4, f'{tag} เปิดฝึกชุด 9 ได้ ({await ans.count()} ตัวเลือก)')
  await ans.first.click(); await pg.wait_for_timeout(1500)
  ok(await pg.locator('.tc-opt.is-correct, .tc-opt.correct, [data-tc-ans].correct, [data-tc-ans].is-correct').count() >= 1 or await pg.locator('.tc-expl, .tc-feedback').count() >= 1, f'{tag} ตอบแล้วมีเฉลย/คำอธิบาย')
  await pg.screenshot(path=f'{OUT}/tgat4_{w}_play.png')
  ok(await pg.evaluate(noflow), f'{tag} ไม่ล้นแนวนอน (ฝึก)')
  ok(not errs, f'{tag} ไม่มี JS error {errs[:2]}')
  await ctx.close()

async def main():
  async with async_playwright() as p:
    b = await p.chromium.launch()
    sizes = ((390, 844), (820, 1180), (1280, 800), (1920, 1080))
    only = [int(x) for x in sys.argv[2].split(',')] if len(sys.argv) > 2 else None
    for w, h in [x for x in sizes if not only or x[0] in only]:
      try: await run(b, w, h)
      except Exception as e: ok(False, f'[{w}] exception {e!r}'[:300])
    await b.close()
  print('FAILS', len(FAILS))
asyncio.run(main())
