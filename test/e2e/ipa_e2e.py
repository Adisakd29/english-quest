"""
v1.30.0 ฝึกออกเสียงตาม IPA — ทดสอบจากหน้าเว็บจริง (390 / 820 / 1280 / 1920)
  เบราว์เซอร์ทดสอบไม่มีเสียงสังเคราะห์/ไมโครโฟน → แทน speechSynthesis และ SpeechRecognition ด้วยตัวจำลอง
  (บันทึกคำที่สั่งอ่าน · คืนข้อความที่กำหนด) เพื่อทดสอบเส้นทางเต็มของหน้าเว็บ + เซิร์ฟเวอร์ — ไม่ใช่การทดสอบคุณภาพเสียงจริง
  - ทางเข้า: ปุ่มในหน้า "ฝึกพูด" → #/ipa
  - แผนผัง: 40 เสียง 4 กลุ่ม · ไม่ล้นแนวนอน
  - บทเรียน /θ/: คำอธิบาย 3 ส่วน · คำตัวอย่างแตะแล้วอ่านออกเสียง · คู่คำ · 4 กิจกรรม
  - อ่าน IPA เลือกคำ 8 ข้อ (ใช้ปุ่มตัวเลข 1 ด้วย) → สรุปผล · EXP ตรงกับฐานข้อมูล
  - ฟังแยกคู่เสียง: เล่นเสียงอัตโนมัติ · 2 ตัวเลือก
  - พูดตาม: เครื่องได้ยินเป็นคำคู่ → แจ้ง + เหลือ 2 ครั้ง · ได้ยินคำที่ถูก → ผ่าน +2 EXP · ข้ามข้อ
  - ฝึกรวมเสียงที่คนไทยมักพลาด 10 ข้อ · ไม่มี JS error
"""
import asyncio, os, random, subprocess, sys
from playwright.async_api import async_playwright
URL = os.environ.get('EQ_URL', 'http://localhost:3100'); DB = os.environ.get('EQ_DB', 'postgresql://postgres:postgres@localhost:5432/eq_dev')
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
sql = lambda q: subprocess.run(['psql', DB, '-tAc', q], capture_output=True, text=True).stdout.strip()
REG = """async (n)=>{const r=await fetch('/api/auth/register',{credentials:'omit',method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:n,email:n+'@gmail.com',password:'password123'})});return r.json()}"""
CLEAN = "()=>document.querySelectorAll('.modal-overlay').forEach(m=>m.remove())"
MOCK = """
window.__spoken=[]; window.__srText='';
const synth={speaking:false,pending:false,getVoices:()=>[],cancel(){},pause(){},resume(){},addEventListener(){},speak(u){window.__spoken.push(u.text);setTimeout(()=>u.onend&&u.onend(),30)}};
Object.defineProperty(window,'speechSynthesis',{value:synth,configurable:true});
window.SpeechSynthesisUtterance=function(t){this.text=t};
class SR{start(){setTimeout(()=>{const res=[{transcript:window.__srText}];res.isFinal=true;res.length=1;this.onresult&&this.onresult({resultIndex:0,results:[res]});setTimeout(()=>this.onend&&this.onend(),20)},80)}stop(){}abort(){}}
window.SpeechRecognition=SR; window.webkitSpeechRecognition=SR;
"""
NOANIM = '*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}'
FAILS = []
def ok(c, m):
  print(('PASS ' if c else 'FAIL ') + m, flush=True)
  if not c: FAILS.append(m)

async def tap(pg, sel, tries=6):
  for _ in range(tries):
    await pg.evaluate(CLEAN)
    try:
      await pg.locator(sel).first.click(timeout=3000); return True
    except Exception:
      await pg.wait_for_timeout(300)
  return False

no_overflow = "()=>document.documentElement.scrollWidth<=innerWidth+1"

async def run(b, w, h):
  tag = f'[{w}]'
  ctx = await b.new_context(viewport={'width': w, 'height': h}, service_workers='block', is_mobile=w < 900, has_touch=w < 900)
  await ctx.add_init_script(MOCK)
  pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
  await pg.goto(URL, timeout=90000)
  r = await pg.evaluate(REG, 'ip%d' % random.randint(100000, 999999)); uid = r['user']['id']
  await pg.evaluate("t=>{localStorage.setItem('wq_token',t);localStorage.setItem('eq_pwa',JSON.stringify({snoozeUntil:Date.now()+9e8}));localStorage.setItem('eq_speak_consent','1')}", r['token'])
  await pg.reload(); await pg.add_style_tag(content=NOANIM); await pg.wait_for_timeout(2500); await pg.evaluate(CLEAN)

  # ทางเข้าจากหน้าฝึกพูด
  await pg.evaluate("()=>EQApp.navigateTo('speak')"); await pg.wait_for_selector('.sp-ipa-entry', timeout=15000)
  ok(await tap(pg, '.sp-ipa-entry'), f'{tag} กดทางเข้าจากหน้าฝึกพูด')
  await pg.wait_for_selector('.ipa-tile', timeout=15000)
  ok(pg.url.endswith('#/ipa'), f'{tag} เส้นทาง #/ipa ({pg.url.split("#")[-1]})')
  ok(await pg.locator('.ipa-tile').count() == 40 and await pg.locator('.ipa-group').count() == 4, f'{tag} แผนผัง 40 เสียง 4 กลุ่ม')
  ok(await pg.evaluate(no_overflow), f'{tag} แผนผังไม่ล้นแนวนอน')
  await pg.screenshot(path=f'{OUT}/ipa_hub_{w}.png', full_page=False)

  # บทเรียน /θ/
  ok(await tap(pg, '.ipa-tile[data-sound="th"]'), f'{tag} เปิดบทเรียน θ')
  await pg.wait_for_selector('.ipa-explain', timeout=15000)
  ok(pg.url.endswith('#/ipa/th'), f'{tag} เส้นทาง #/ipa/th')
  ok(await pg.locator('.ipa-explain section').count() == 3, f'{tag} คำอธิบาย 3 ส่วน')
  nex = await pg.locator('.ipa-block .ipa-words .ipa-word').count()
  ok(nex >= 6, f'{tag} คำตัวอย่าง {nex}')
  ok(await pg.locator('.ipa-pairs li').count() >= 3, f'{tag} คู่คำเสียงใกล้กัน')
  word = await pg.locator('.ipa-block .ipa-words .ipa-word').first.get_attribute('data-say')
  await tap(pg, '.ipa-block .ipa-words .ipa-word'); await pg.wait_for_timeout(200)
  ok(word in await pg.evaluate('()=>window.__spoken'), f'{tag} แตะคำตัวอย่างแล้วอ่านออกเสียง ({word})')
  ok(await pg.locator('.ipa-act:not([disabled])').count() == 4, f'{tag} 4 กิจกรรมเปิดใช้')
  ok(await pg.evaluate(no_overflow), f'{tag} บทเรียนไม่ล้นแนวนอน')
  await pg.screenshot(path=f'{OUT}/ipa_lesson_{w}.png', full_page=False)

  # อ่าน IPA เลือกคำ
  exp0 = int(sql(f'SELECT exp FROM users WHERE id={uid}'))
  ok(await tap(pg, '.ipa-act[data-kind="read"]'), f'{tag} เริ่มอ่าน IPA')
  await pg.wait_for_selector('.ipa-opt', timeout=15000)
  ok(await pg.locator('.ipa-opt').count() == 5, f'{tag} อ่าน IPA 5 ตัวเลือก')
  if w == 390: await pg.screenshot(path=f'{OUT}/ipa_read_{w}.png')
  nq = 0
  while nq < 10:
    nq += 1
    if nq == 1: await pg.keyboard.press('1')
    else: await tap(pg, '.ipa-opt:not([disabled])')
    await pg.wait_for_selector('#ipa-fb [data-next]', timeout=10000)
    if nq == 1: ok(await pg.locator('.ipa-opt.is-right').count() == 1, f'{tag} แสดงข้อที่ถูก (เลือกด้วยปุ่ม 1)')
    if nq == 2 and w == 820: await pg.screenshot(path=f'{OUT}/ipa_read_fb_{w}.png')
    last = 'ดูผล' in await pg.locator('#ipa-fb [data-next]').inner_text()
    await tap(pg, '#ipa-fb [data-next]')
    if last: break
    await pg.wait_for_selector('.ipa-opt', timeout=10000)
  await pg.wait_for_selector('.ipa-end', timeout=10000)
  end = await pg.locator('.ipa-end').inner_text()
  ok(nq == 8 and 'จาก 8 ข้อ' in end, f'{tag} จบรอบ 8 ข้อ')
  gained = int(sql(f'SELECT exp FROM users WHERE id={uid}')) - exp0
  nright = int(sql(f"SELECT correct FROM ipa_sessions WHERE user_id={uid} ORDER BY id DESC LIMIT 1"))
  ok(gained == nright and (f'+{gained} EXP' in end if gained else 'ไม่ได้ EXP' in end), f'{tag} EXP ตรง ({gained} = ถูก {nright})')
  ok(await pg.evaluate(no_overflow), f'{tag} หน้าสรุปไม่ล้น')

  # ฟังแยกคู่เสียง
  await tap(pg, '[data-ipa-back]'); await pg.wait_for_selector('.ipa-act', timeout=15000)
  await pg.evaluate('()=>{window.__spoken=[]}')
  ok(await tap(pg, '.ipa-act[data-kind="pair"]'), f'{tag} เริ่มฟังแยกคู่เสียง')
  await pg.wait_for_selector('.ipa-opts.is-two .ipa-opt', timeout=15000); await pg.wait_for_timeout(600)
  opts = await pg.locator('.ipa-opt').all_inner_texts()
  spoken = await pg.evaluate('()=>window.__spoken')
  ok(len(opts) == 2 and any(s in opts for s in spoken), f'{tag} เล่นเสียงอัตโนมัติเป็นหนึ่งในสองคำ {opts} {spoken}')
  target = [s for s in spoken if s in opts][-1]
  await pg.locator('.ipa-opt', has_text=target).first.click() if await pg.locator('.ipa-opt').filter(has_text=target).count() == 1 else await tap(pg, '.ipa-opt')
  await pg.wait_for_selector('#ipa-fb.is-ok, #ipa-fb.is-bad', timeout=10000)
  ok(await pg.locator('#ipa-fb.is-ok').count() == 1, f'{tag} เลือกคำที่ได้ยินแล้วถูก')
  if w == 1280: await pg.screenshot(path=f'{OUT}/ipa_pair_{w}.png')
  await tap(pg, '[data-ipa-quit]'); await pg.wait_for_selector('.ipa-act', timeout=15000)

  # พูดตาม (ไมโครโฟนจำลอง)
  ok(await tap(pg, '.ipa-act[data-kind="speak"]'), f'{tag} เริ่มพูดตาม')
  await pg.wait_for_selector('[data-mic]', timeout=15000)
  sid = sql(f"SELECT id FROM ipa_sessions WHERE user_id={uid} ORDER BY id DESC LIMIT 1")
  q0 = sql(f"SELECT questions->0->>'word' || '|' || COALESCE(questions->0->>'partner','') FROM ipa_sessions WHERE id={sid}")
  qword, partner = q0.split('|')
  if partner:
    await pg.evaluate('t=>{window.__srText=t}', partner)
    await tap(pg, '[data-mic]'); await pg.wait_for_function("()=>/เหลือ 2 ครั้ง/.test(document.getElementById('ipa-heard').textContent)", timeout=10000)
    ok(partner in await pg.locator('#ipa-heard').inner_text(), f'{tag} ได้ยินเป็นคำคู่ ({partner}) → แจ้ง + เหลือ 2 ครั้ง')
  exp1 = int(sql(f'SELECT exp FROM users WHERE id={uid}'))
  await pg.evaluate('t=>{window.__srText=t}', qword)
  await tap(pg, '[data-mic]'); await pg.wait_for_selector('#ipa-fb.is-ok', timeout=10000)
  fb = await pg.locator('#ipa-fb').inner_text()
  ok('ผ่าน' in fb, f'{tag} พูดคำ "{qword}" ผ่าน')
  g2 = int(sql(f'SELECT exp FROM users WHERE id={uid}')) - exp1
  ok(g2 in (0, 2) and (('+2 EXP' in fb) == (g2 == 2)), f'{tag} พูดผ่าน +{g2} EXP (เพดานวันละ 30)')
  if w == 390: await pg.screenshot(path=f'{OUT}/ipa_speak_{w}.png')
  ok(await pg.evaluate(no_overflow), f'{tag} หน้าพูดไม่ล้น')
  await tap(pg, '#ipa-fb [data-next]'); await pg.wait_for_selector('[data-skip]:not([disabled])', timeout=10000)
  await tap(pg, '[data-skip]'); await pg.wait_for_selector('#ipa-fb.is-bad', timeout=10000)
  ok('ข้าม' in await pg.locator('#ipa-fb').inner_text(), f'{tag} ข้ามข้อพูดได้')
  keys = sql(f"SELECT string_agg(DISTINCT k, ',' ORDER BY k) FROM ipa_sessions, jsonb_each(answers) a(i, v), jsonb_object_keys(v) k WHERE id={sid}")
  ok(keys == 'correct,done,tries', f'{tag} ไม่บันทึกข้อความที่ได้ยิน (เก็บแค่ {keys})')
  await tap(pg, '[data-ipa-quit]'); await pg.wait_for_selector('.ipa-act', timeout=15000)

  # ฝึกรวมเสียงที่คนไทยมักพลาด
  await tap(pg, '[data-ipa-hub]'); await pg.wait_for_selector('.ipa-mix', timeout=15000)
  ok(await pg.locator('.ipa-tile.is-seen, .ipa-tile.is-good').count() >= 1, f'{tag} แผนผังแสดงเสียงที่เรียนแล้ว')
  ok(await tap(pg, '.ipa-mix'), f'{tag} เริ่มฝึกรวม')
  await pg.wait_for_selector('.ipa-count', timeout=15000)
  ok('/10' in await pg.locator('.ipa-count').inner_text(), f'{tag} ฝึกรวม 10 ข้อ')
  ok(not errs, f'{tag} ไม่มี JS error {errs[:2]}')
  await ctx.close()

async def main():
  os.makedirs(OUT, exist_ok=True)
  async with async_playwright() as p:
    b = await p.chromium.launch()
    for w, h in [(390, 844), (820, 1180), (1280, 860), (1920, 1080)]: await run(b, w, h)
    await b.close()
  print('\nRESULT:', 'ALL PASS' if not FAILS else f'{len(FAILS)} FAIL')
  for f in FAILS: print(' -', f)
  sys.exit(1 if FAILS else 0)
asyncio.run(main())
