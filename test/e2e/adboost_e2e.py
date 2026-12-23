"""
v1.31.0 ดูโฆษณาแลก EXP x2 — หน้าเว็บจริง (390 / 820 / 1280 / 1920)
  เครื่องทดสอบออกเน็ตไปหา Google ไม่ได้ → ใช้ "googletag จำลอง" ที่ส่งเหตุการณ์ตามเอกสาร GPT Rewarded
  (rewardedSlotReady → makeRewardedVisible → rewardedSlotGranted → rewardedSlotClosed) เพื่อทดสอบฝั่งแอปของเราเท่านั้น
  ไม่ใช่การทดสอบโฆษณาจริงของ Google
  ต้องรันเซิร์ฟเวอร์ที่ตั้ง ADS_REWARDED_UNIT (EQ_URL ค่าเริ่มต้น http://localhost:3101)
  - การ์ดหน้าแรก · หน้าต่างบอกรางวัล + ปุ่ม "ไม่ดู" · ส่งค่า tagForAgeTreatment=1 + nonPersonalizedAds ก่อน enableServices
  - ดูจบ → x2 ทำงาน (นับถอยหลัง) · EXP จริงคูณ 2 · กด "ไม่ดู" / ปิดก่อนจบ / ไม่มีโฆษณา → ไม่ได้รางวัล
  - ไม่ล้นแนวนอน · ไม่มี JS error
"""
import asyncio, os, random, subprocess, sys
from playwright.async_api import async_playwright
URL = os.environ.get('EQ_URL', 'http://localhost:3101'); DB = os.environ.get('EQ_DB', 'postgresql://postgres:postgres@localhost:5432/eq_dev')
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
sql = lambda q: subprocess.run(['psql', DB, '-tAc', q], capture_output=True, text=True).stdout.strip()
REG = """async (n)=>{const r=await fetch('/api/auth/register',{credentials:'omit',method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:n,email:n+'@gmail.com',password:'password123'})});return r.json()}"""
CLEAN = "()=>document.querySelectorAll('.modal-overlay').forEach(m=>m.remove())"
NOANIM = '*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}'
FAILS = []
import json
PQ = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'data', 'picture-quest', 'classroom.json')))
def ok(c, m):
  print(('PASS ' if c else 'FAIL ') + m, flush=True)
  if not c: FAILS.append(m)

# googletag จำลอง: mode = 'fill' (ดูจบ) | 'close' (ปิดก่อนจบ) | 'empty' (ไม่มีโฆษณา) · บันทึกลำดับการเรียกไว้ตรวจ
STUB = """
window.__gpt = { mode: 'fill', log: [], watchMs: 9000 };
(function(){
  const L = {}; const on = (n, f) => { (L[n] = L[n] || []).push(f); }; const fire = (n, e) => (L[n] || []).forEach((f) => f(e));
  const pub = { addEventListener: (n, f) => { on(n, f); return pub; }, setPrivacySettings: (o) => { __gpt.log.push('privacy:' + JSON.stringify(o)); return pub; } };
  window.googletag = { apiReady: true, cmd: { push: (f) => f() }, enums: { OutOfPageFormat: { REWARDED: 4 } }, pubads: () => pub,
    defineOutOfPageSlot: (u, f) => { __gpt.log.push('define:' + u + ':' + f); const s = { addService: () => s, unit: u }; __gpt.slot = s; return s; },
    enableServices: () => __gpt.log.push('enable'), destroySlots: () => __gpt.log.push('destroy'),
    display: (s) => { __gpt.log.push('display'); setTimeout(() => {
      if (__gpt.mode === 'empty') { fire('slotRenderEnded', { slot: s, isEmpty: true }); return; }
      fire('rewardedSlotReady', { slot: s, makeRewardedVisible: () => { __gpt.log.push('visible');
        setTimeout(() => { if (__gpt.mode === 'fill') fire('rewardedSlotGranted', { slot: s, payload: { type: 'EXP', amount: 2 } }); fire('rewardedSlotClosed', { slot: s }); }, __gpt.mode === 'fill' ? __gpt.watchMs : 1500); } });
    }, 300); } };
})();
"""

async def run(b, w, h):
  tag = f'[{w}]'
  ctx = await b.new_context(viewport={'width': w, 'height': h}, service_workers='block', is_mobile=w < 900, has_touch=w < 900)
  await ctx.add_init_script(STUB)
  pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
  await pg.goto(URL, timeout=90000)
  r = await pg.evaluate(REG, 'ab%d' % random.randint(100000, 999999)); uid = r['user']['id']
  await pg.evaluate("t=>{localStorage.setItem('wq_token',t);localStorage.setItem('eq_pwa',JSON.stringify({snoozeUntil:Date.now()+9e8}))}", r['token'])
  await pg.reload(); await pg.add_style_tag(content=NOANIM); await pg.wait_for_timeout(2500); await pg.evaluate(CLEAN)
  await pg.evaluate("()=>EQApp.navigateTo('home')")
  await pg.wait_for_selector('#home-adboost-slot .ab-card', timeout=20000)
  card = await pg.locator('#home-adboost-slot').inner_text()
  ok('EXP x2' in card and '30 นาที' in card and '3/3' in card, f'{tag} การ์ดหน้าแรก: x2 30 นาที · เหลือ 3/3 ({card.strip()[:70]})')

  # 1) กด "ไม่ดู" → ไม่ได้รางวัล
  await pg.locator('[data-ab-watch]').click()
  await pg.wait_for_selector('.ab-dialog', timeout=8000)
  dlg = await pg.locator('.ab-dialog').inner_text()
  ok('ไม่บังคับ' in dlg and 'x2' in dlg and await pg.locator('[data-ab-no]').count() == 1, f'{tag} หน้าต่างบอกรางวัลก่อนดู + ปุ่มไม่ดู')
  log = await pg.evaluate("()=>__gpt.log")
  pi = next((i for i, x in enumerate(log) if x.startswith('privacy:')), -1); ei = log.index('enable') if 'enable' in log else -1
  ok(pi >= 0 and '"tagForAgeTreatment":1' in log[pi] and '"nonPersonalizedAds":true' in log[pi] and pi < ei, f'{tag} ขอโฆษณาแบบเด็ก + ไม่ปรับตามบุคคล ก่อน enableServices')
  ok(any(x.startswith('define:/22639388115/rewarded_web_example:4') for x in log), f'{tag} ใช้ Ad unit จากเซิร์ฟเวอร์ + รูปแบบ REWARDED')
  await pg.locator('[data-ab-no]').click(); await pg.wait_for_timeout(800)
  ok(sql(f'SELECT COUNT(*) FROM exp_boosts WHERE user_id={uid}') == '0' and 'visible' not in await pg.evaluate("()=>__gpt.log"), f'{tag} กดไม่ดู → ไม่แสดงโฆษณา ไม่ได้รางวัล')

  # 2) ไม่มีโฆษณา
  await pg.evaluate("()=>{__gpt.mode='empty';__gpt.log=[]}")
  await pg.locator('[data-ab-watch]').click(); await pg.wait_for_timeout(1000)
  try: await pg.wait_for_selector('[data-ab-watch]:not([disabled])', timeout=8000); again = True
  except Exception: again = False
  ok(sql(f'SELECT COUNT(*) FROM exp_boosts WHERE user_id={uid}') == '0' and again, f'{tag} ไม่มีโฆษณา → แจ้ง + กดใหม่ได้')

  # 3) ปิดก่อนจบ (ไม่มี rewardedSlotGranted)
  await pg.evaluate("()=>{__gpt.mode='close';__gpt.log=[]}")
  await pg.locator('[data-ab-watch]').click(); await pg.wait_for_selector('[data-ab-yes]', timeout=8000); await pg.locator('[data-ab-yes]').click()
  await pg.wait_for_timeout(2500)
  ok(sql(f'SELECT COUNT(*) FROM exp_boosts WHERE user_id={uid}') == '0', f'{tag} ปิดก่อนจบ → ไม่ได้รางวัล')

  # 4) ดูจบ (หลังเวลาดูขั้นต่ำ 8 วิ) → x2
  await pg.evaluate("()=>{__gpt.mode='fill';__gpt.log=[]}")
  await pg.locator('[data-ab-watch]').click(); await pg.wait_for_selector('[data-ab-yes]', timeout=8000); await pg.locator('[data-ab-yes]').click()
  await pg.wait_for_selector('.ab-card.is-on', timeout=20000)
  on = await pg.locator('.ab-card.is-on').inner_text()
  ok('EXP x2 ทำงานอยู่' in on and sql(f'SELECT COUNT(*) FROM exp_boosts WHERE user_id={uid} AND ends_at > NOW()') == '1', f'{tag} ดูจบ → x2 ทำงาน ({on.strip()[:50]})')
  t1 = await pg.locator('[data-ab-left]').inner_text(); await pg.wait_for_timeout(2100); t2 = await pg.locator('[data-ab-left]').inner_text()
  ok(t1 != t2 and t1.startswith(('30:', '29:')), f'{tag} นับถอยหลัง {t1} → {t2}')
  # EXP จริงคูณ 2: ตอบ Picture Quest ถูก 1 ชิ้นผ่าน API ของแอป (ปกติ +3) → +6 และ exp_log บันทึก boost 2
  o = PQ['objects'][0]
  res = await pg.evaluate("async ([obj, word])=>{await EQApp.api('/picture-quest/classroom');return EQApp.api('/picture-quest/classroom/answer',{method:'POST',body:{obj,text:word}})}", [o['id'], o['word']])
  ok(res.get('correct') and res['exp']['gained'] == 6 and sql(f"SELECT boost FROM exp_log WHERE user_id={uid} AND reason='picture_quest' ORDER BY id DESC LIMIT 1") == '2', f'{tag} ระหว่าง x2: ทายถูก 1 ชิ้น +6 EXP (ปกติ +3) {res.get("exp")}')
  ok(await pg.evaluate("()=>document.documentElement.scrollWidth<=innerWidth+1"), f'{tag} ไม่ล้นแนวนอน')
  await pg.screenshot(path=f'{OUT}/adboost_{w}.png')
  ok(not errs, f'{tag} ไม่มี JS error {errs[:2]}')
  await ctx.close()

async def main():
  async with async_playwright() as p:
    b = await p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    for w, h in [(390, 844), (820, 1180), (1280, 860), (1920, 1080)]:
      await run(b, w, h)
    await b.close()
  print('RESULT:', 'ALL PASS' if not FAILS else f'{len(FAILS)} FAIL')
asyncio.run(main())
