"""
v1.34.0 IPA Quest 2.0 — หน้าเว็บจริง (390 / 820 / 1280 / 1920) บน eq_dev · ด่านต้องอนุมัติแล้ว (สคริปต์อนุมัติให้ผ่านบริการผู้ดูแล)
  1 Dashboard: 10 เมนู · Continue · ทักษะ 3 ด้าน (การพูด = ยังไม่ได้ประเมิน) · ไม่ล้นจอ · ไม่มี JS error · ไม่มี emoji
  2 บทเรียน c1-1 เล่นจริงครบ 7 ขั้น (Learn → … → Result) · คำตอบถูก/ผิดมีคำอธิบายภาษาไทย · ผล 3 ดาว · ด่านถัดไปเปิด
  3 Resume: ออกกลางทางแล้วกด Continue = กลับมาที่ข้อเดิม
  4 IPA Library: 43 เสียง (us) · ตัวกรอง · ค้นหา · รายละเอียดเสียง · ติดดาว · สลับเป็น gb = 44 เสียง
  5 Mastery / Achievements / Arena (ข้อฟัง) / Speaking Lab (ข้อความความเป็นส่วนตัว · ไม่ขอไมค์ก่อนกด)
  6 ลิงก์จากคำศัพท์: แตะเสียงในคำ → ป๊อปอัปพร้อมลิงก์บทเรียน
  7 ผู้ดูแล: Content Audit โหลดได้ (1280)
"""
import asyncio, json, os, random, subprocess, sys
from playwright.async_api import async_playwright
URL = os.environ.get('EQ_URL', 'http://localhost:3100'); DB = os.environ.get('EQ_DB', 'postgresql://postgres:postgres@localhost:5432/eq_dev')
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sql = lambda q: subprocess.run(['psql', DB, '-tAc', q], capture_output=True, text=True).stdout.strip()
REG = """async (n)=>{const r=await fetch('/api/auth/register',{credentials:'omit',method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:n,email:n+'@gmail.com',password:'password123'})});return r.json()}"""
CLEAN = "()=>document.querySelectorAll('.modal-overlay').forEach(m=>m.remove())"
FAILS = []; PASSES = [0]
def ok(c, m):
  print(('PASS ' if c else 'FAIL ') + m, flush=True)
  if c: PASSES[0] += 1
  else: FAILS.append(m)

def approve_all():
  js = "const A=require('./services/ipaQuest/admin');const C=require('./services/ipaQuest/content');A.approve(null,C.LEVELS.map(l=>l.id),true).then(r=>{console.log(r.count);process.exit(0)})"
  r = subprocess.run(['node', '-e', js], cwd=ROOT, capture_output=True, text=True, env={**os.environ, 'DATABASE_URL': DB})
  return r.stdout.strip()

async def clk(pg, sel):
  await pg.evaluate(CLEAN); await pg.click(sel)

def answer_of(run_id, part, i):
  d = json.loads(sql(f"SELECT data FROM ipaq_runs WHERE id={run_id}"))
  return d[part][i]

async def pick(pg, run_id, part, right=True):
  i = await pg.evaluate("()=>EQIpaQuest._state().at[document.querySelector('.iq-q').dataset.part]")
  q = answer_of(run_id, part, i)
  if q.get('answerSeq'):
    used = set()
    for t in (q['answerSeq'][0].split(' ') if right else []):
      tile = next(x for x in q['tiles'] if x['text'] == t and x['id'] not in used); used.add(tile['id'])
      await clk(pg, f'[data-iq-tile="{tile["id"]}"]')
    if not right:
      for x in q['tiles'][:q['slots']]: await clk(pg, f'[data-iq-tile="{x["id"]}"]')
    await clk(pg, '[data-iq-submit]')
  else:
    key = q['answer'] if right else next(o['key'] for o in q['options'] if o['key'] != q['answer'])
    await clk(pg, f'.iq-opt[data-iq-key="{key}"]')
  await pg.wait_for_selector('.iq-feedback')

async def layout(pg, w, name):
  r = await pg.evaluate("""()=>({ovf:document.documentElement.scrollWidth>innerWidth+1, emoji:/\\p{Extended_Pictographic}/u.test(document.getElementById('screen-ipa-root').innerText),
    small:[...document.querySelectorAll('#screen-ipa-root button')].filter(b=>{const r=b.getBoundingClientRect();return r.width&&r.height&&r.height<30&&!b.closest('.iq-flag-btn')&&!b.classList.contains('iq-flag-btn')}).length})""")
  ok(not r['ovf'], f'{w} {name}: ไม่ล้นจอแนวนอน')
  ok(not r['emoji'], f'{w} {name}: ไม่มี emoji')
  return r

async def run(b, w, h):
  ctx = await b.new_context(viewport={'width': w, 'height': h}, service_workers='block', is_mobile=w < 900, has_touch=w < 900)
  pg = await ctx.new_page(); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e)))
  await pg.goto(URL, timeout=90000)
  a = await pg.evaluate(REG, 'Iq%d' % random.randint(100000, 999999)); uid = a['user']['id']
  await pg.evaluate("t=>{localStorage.setItem('wq_token',t);localStorage.setItem('eq_pwa',JSON.stringify({snoozeUntil:Date.now()+9e8}));location.hash='#/ipa'}", a['token'])
  await pg.reload(); await pg.wait_for_selector('.iq-hero', timeout=20000); await pg.evaluate(CLEAN)
  shot = lambda n: pg.screenshot(path=f'{OUT}/ipaq_{w}_{n}.png', full_page=False)

  # 1 Dashboard
  d = await pg.evaluate("""()=>({menu:document.querySelectorAll('.iq-menu-btn').length, cont:!!document.querySelector('[data-iq-continue]'),
    speak:[...document.querySelectorAll('.iq-skill')].map(x=>x.innerText).join('|'), chips:document.querySelectorAll('.iq-ch-chip').length})""")
  ok(d['menu'] == 10, f'{w}: Dashboard มี 10 เมนู ({d["menu"]})')
  ok(d['cont'], f'{w}: มีปุ่ม Continue')
  ok('ยังไม่ได้ประเมิน' in d['speak'], f'{w}: การพูดแสดง "ยังไม่ได้ประเมิน"')
  ok(d['chips'] == 10, f'{w}: 10 บท')
  await layout(pg, w, 'dashboard'); await shot('home')

  # 2 บทเรียน c1-1
  await clk(pg, '[data-iq-continue]'); await pg.wait_for_selector('.iq-steps')
  st = await pg.evaluate("()=>({n:document.querySelectorAll('.iq-steps li').length, cur:document.querySelector('.iq-steps li.is-cur').innerText, cards:document.querySelectorAll('.iq-card').length})")
  ok(st['n'] == 7 and 'Learn' in st['cur'], f'{w}: แถบขั้น 7 ขั้น เริ่ม Learn')
  ok(st['cards'] >= 3, f'{w}: การ์ดบทเรียน ({st["cards"]})')
  await shot('learn')
  run_id = await pg.evaluate("()=>EQIpaQuest._state().run.id")
  for _ in range(2): await clk(pg, '[data-iq-stage]'); await pg.wait_for_timeout(250)
  await clk(pg, '[data-iq-stage="practice"]'); await pg.wait_for_selector('.iq-q')
  n_pr = await pg.evaluate("()=>EQIpaQuest._state().run.practice.length")
  ok(3 <= n_pr <= 5, f'{w}: Mini Practice {n_pr} ข้อ')
  # ข้อแรกตอบผิด → มีคำอธิบาย
  await pick(pg, run_id, 'practice', right=False)
  fb = await pg.evaluate("()=>({bad:!!document.querySelector('.iq-feedback.is-bad'), ex:document.querySelector('.iq-fb-explain').innerText.length, wrong:!!document.querySelector('.iq-opt.is-wrong, .iq-build-ans')})")
  ok(fb['bad'] and fb['ex'] > 10 and fb['wrong'], f'{w}: ตอบผิด → เฉลย + คำอธิบาย')
  await shot('feedback')
  await clk(pg, '[data-iq-next]')
  for _ in range(n_pr - 1):
    await pick(pg, run_id, 'practice'); await clk(pg, '[data-iq-next]')
  await pg.wait_for_selector('[data-iq-stage="speak"]'); await clk(pg, '[data-iq-stage="speak"]')
  await pg.wait_for_selector('[data-spk-next]')
  sp = await pg.evaluate("()=>document.getElementById('screen-ipa-root').innerText")
  ok('ไม่อัปโหลด' in sp and 'ไม่นับคะแนน' in sp, f'{w}: ขั้น Speak แจ้งความเป็นส่วนตัว + ไม่นับคะแนน')
  await clk(pg, '[data-spk-next]'); await pg.wait_for_selector('.iq-q[data-part="quiz"]')
  n_q = await pg.evaluate("()=>EQIpaQuest._state().run.quiz.length")
  ok(10 <= n_q <= 20, f'{w}: Final Quiz {n_q} ข้อ')
  # 3 Resume: ตอบ 2 ข้อแล้วออก → Continue กลับมาข้อ 3
  for _ in range(2): await pick(pg, run_id, 'quiz'); await clk(pg, '[data-iq-next]')
  await pg.evaluate("()=>{location.hash='#/home'}"); await pg.wait_for_timeout(800)
  await pg.evaluate("()=>{location.hash='#/ipa'}"); await pg.wait_for_selector('[data-iq-continue]'); await clk(pg, '[data-iq-continue]')
  await pg.wait_for_selector('.iq-q[data-part="quiz"]')
  at = await pg.evaluate("()=>EQIpaQuest._state().at.quiz")
  ok(at == 2, f'{w}: Resume กลับมาที่ข้อ 3 ({at + 1})')
  await shot('quiz')
  for _ in range(n_q - 2):
    await pick(pg, run_id, 'quiz'); await clk(pg, '[data-iq-next]')
  await pg.wait_for_selector('.iq-result')
  r = await pg.evaluate("()=>({stars:document.querySelectorAll('.iq-result-stars .iq-star.is-on').length, pct:document.querySelector('.iq-result-pct').innerText, next:!!document.querySelector('.iq-result [data-iq-level]')})")
  ok(r['stars'] == 3 and r['pct'] == '100%', f'{w}: ผลลัพธ์ 3 ดาว 100% ({r})')
  ok(r['next'], f'{w}: ปุ่มด่านถัดไป')
  await layout(pg, w, 'result'); await pg.wait_for_timeout(700); await shot('result')
  ok(sql(f"SELECT stars FROM ipaq_levels WHERE user_id={uid} AND level_id='c1-1'") == '3', f'{w}: DB ipaq_levels 3 ดาว')

  # Path
  await pg.evaluate("()=>{location.hash='#/ipa/path'}"); await pg.wait_for_selector('.iq-chapter')
  ps = await pg.evaluate("()=>({open:!!document.querySelector('.iq-node.is-open [data-iq-level=\"c1-2\"]'), lock:document.querySelectorAll('.iq-node.is-locked').length, nodes:document.querySelectorAll('.iq-node').length})")
  ok(ps['open'] and ps['nodes'] == 114, f'{w}: Path 114 ด่าน · c1-2 เปิดแล้ว')
  await layout(pg, w, 'path'); await shot('path')

  # 4 Library
  await pg.evaluate("()=>{location.hash='#/ipa/library'}"); await pg.wait_for_selector('.iq-lib-sec')
  lib = await pg.evaluate("()=>new Set([...document.querySelectorAll('[data-lab-sound]')].map(b=>b.dataset.labSound)).size")
  ok(lib == 43, f'{w}: Library us 43 เสียง ({lib})')
  await clk(pg, '[data-lab-filter="cons"]')
  dim = await pg.evaluate("()=>[...document.querySelectorAll('.iq-tiles-row [data-lab-sound]')].filter(b=>b.classList.contains('is-dim')).length")
  ok(dim >= 19, f'{w}: ตัวกรองพยัญชนะ = สระจางลง ({dim})')
  await clk(pg, '[data-lab-filter="all"]'); await pg.fill('#iq-lib-q', 'ʃ')
  vis = await pg.evaluate("()=>[...document.querySelectorAll('.iq-tiles-row [data-lab-sound]')].filter(b=>!b.classList.contains('is-dim')).map(b=>b.dataset.labSound)")
  ok('sh' in vis, f'{w}: ค้นหา ʃ พบ ({vis[:4]})')
  await layout(pg, w, 'library'); await pg.fill('#iq-lib-q', ''); await shot('library')
  await clk(pg, '[data-lab-sound="th"]:visible >> nth=0'); await pg.wait_for_selector('.iq-fav-btn')
  await clk(pg, '.iq-fav-btn'); await pg.wait_for_timeout(500)
  ok(sql(f"SELECT COUNT(*) FROM ipaq_favorites WHERE user_id={uid} AND sound_id='th'") == '1', f'{w}: ติดดาวเสียง θ')
  sd = await pg.evaluate("()=>document.getElementById('screen-ipa-root').innerText")
  ok('คำตัวอย่าง' in sd and 'คู่เสียงที่มักสับสน' in sd, f'{w}: รายละเอียดเสียงมีคำตัวอย่าง + คู่เสียง')
  await layout(pg, w, 'sound'); await shot('sound')

  # 5 Mastery / Achievements / Arena / Speaking Lab
  await pg.evaluate("()=>{location.hash='#/ipa/mastery'}"); await pg.wait_for_selector('.iq-skills.is-big')
  ok('ยังไม่ได้ประเมิน' in await pg.inner_text('.iq-skills.is-big'), f'{w}: Mastery: การพูดยังไม่ได้ประเมิน')
  await layout(pg, w, 'mastery'); await shot('mastery')
  await pg.evaluate("()=>{location.hash='#/ipa/achievements'}"); await pg.wait_for_selector('.iq-ach-card')
  ok(await pg.evaluate("()=>document.querySelectorAll('.iq-ach-card').length") == 9, f'{w}: Achievements 9 รายการ')
  await layout(pg, w, 'achievements')
  await pg.evaluate("()=>{location.hash='#/ipa/arena'}"); await pg.wait_for_selector('.iq-mode-card')
  ok(await pg.evaluate("()=>document.querySelectorAll('.iq-mode-card').length") == 15, f'{w}: Arena 15 คู่เสียง')
  await clk(pg, '.iq-mode-card >> nth=5'); await pg.wait_for_selector('.iq-q')
  aq = await pg.evaluate("()=>({play:!!document.querySelector('[data-iq-q-say]')||EQIpaQuest._state().run.quiz[EQIpaQuest._state().at.quiz].type==='odd', opts:document.querySelectorAll('.iq-opt').length, word:/\\b(rice|lice)\\b/.test(document.querySelector('.iq-q').innerText)})")
  ok(aq['play'] and aq['opts'] >= 2, f'{w}: Arena ข้อแรก: ข้อฟังมีปุ่มเล่นเสียง (หรือข้อ Odd One Out) + ตัวเลือก')
  arun = await pg.evaluate("()=>EQIpaQuest._state().run.id")
  await pick(pg, arun, 'quiz'); await layout(pg, w, 'arena'); await shot('arena')
  mic_asked = []
  pg.on('request', lambda r: None)
  await pg.evaluate("()=>{window.__gum=0;const o=navigator.mediaDevices&&navigator.mediaDevices.getUserMedia;if(o){navigator.mediaDevices.getUserMedia=function(){window.__gum++;return o.apply(this,arguments)}}}")
  await pg.evaluate("()=>{location.hash='#/ipa/speaking/th'}"); await pg.wait_for_selector('.iq-rec')
  ok(await pg.evaluate("()=>window.__gum") == 0, f'{w}: Speaking Lab ไม่ขอไมโครโฟนก่อนกดอัด')
  ok('ไม่อัปโหลด' in await pg.inner_text('#screen-ipa-root'), f'{w}: Speaking Lab แจ้งความเป็นส่วนตัว')
  await layout(pg, w, 'speaking')

  # สลับสำเนียง gb
  await pg.evaluate("()=>{location.hash='#/ipa/library'}"); await pg.wait_for_selector('[data-iq-accent="gb"]')
  await clk(pg, '[data-iq-accent="gb"]'); await pg.wait_for_timeout(1500)
  lib = await pg.evaluate("()=>new Set([...document.querySelectorAll('[data-lab-sound]')].map(b=>b.dataset.labSound)).size")
  ok(lib == 44, f'{w}: สลับเป็น gb = 44 เสียง ({lib})')
  await clk(pg, '[data-iq-accent="us"]'); await pg.wait_for_timeout(800)

  # 6 ลิงก์จากหน้าคำศัพท์
  await pg.evaluate("()=>{const b=document.createElement('button');b.dataset.ipaqWord='thought';b.id='t-w';b.textContent='x';document.getElementById('screen-ipa-root').prepend(b);window.scrollTo(0,0)}")
  await clk(pg, '#t-w'); await pg.wait_for_selector('#iq-word-pop')
  pop = await pg.evaluate("()=>[...document.querySelectorAll('#iq-word-pop a.iq-pop-u')].map(a=>a.getAttribute('href'))")
  ok(any('c3-th' in h for h in pop), f'{w}: แตะเสียงในคำ thought → ลิงก์บทเรียน /θ/ ({pop[:3]})')

  ok(not errs, f'{w}: ไม่มี JS error {errs[:2]}')
  await ctx.close()
  return uid

async def admin(b):
  ctx = await b.new_context(viewport={'width': 1280, 'height': 900}, service_workers='block')
  pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
  await pg.goto(URL)
  a = await pg.evaluate(REG, 'Iqa%d' % random.randint(100000, 999999)); sql(f"UPDATE users SET role='admin' WHERE id={a['user']['id']}")
  await pg.evaluate("t=>{localStorage.setItem('wq_token',t);localStorage.setItem('eq_pwa',JSON.stringify({snoozeUntil:Date.now()+9e8}));location.hash='#/admin'}", a['token'])
  await pg.reload(); await pg.wait_for_selector('#admin-ipaq', timeout=20000); await pg.evaluate(CLEAN)
  await pg.evaluate("()=>{const d=document.getElementById('admin-ipaq');d.open=true;d.scrollIntoView()}"); await pg.wait_for_selector('.iqa-tabs')
  t = await pg.inner_text('#admin-ipaq-root')
  ok('อนุมัติแล้ว' in t and '/115' in t, 'admin: Content Audit โหลด (อนุมัติ x/115)')
  await clk(pg, '.iqa-ch summary >> nth=1'); await clk(pg, '[data-iqa-preview="c2-ih"]'); await pg.wait_for_selector('#iqa-pv-c2-ih .iqa-qs li')
  ok(await pg.evaluate("()=>document.querySelectorAll('#iqa-pv-c2-ih .iqa-qs li').length") >= 10, 'admin: ดูตัวอย่างข้อพร้อมเฉลย')
  await clk(pg, '[data-iqa-tab="audio"]'); await pg.wait_for_selector('.iqa-audio audio')
  ok(await pg.evaluate("()=>document.querySelectorAll('.iqa-audio audio').length") == 87, 'admin: ไฟล์เสียงเดี่ยว 87 ไฟล์ให้ฟังตรวจ')
  await clk(pg, '[data-iqa-tab="config"]'); await pg.wait_for_selector('#iqa-config')
  await pg.screenshot(path=f'{OUT}/ipaq_admin.png', full_page=False)
  ok(not errs, f'admin: ไม่มี JS error {errs[:2]}')
  await ctx.close()

async def main():
  print("approved (ไม่จำเป็นแล้ว แต่ลงนามไว้เพื่อทดสอบหน้าผู้ดูแล)", approve_all())
  async with async_playwright() as p:
    b = await p.chromium.launch(args=['--use-fake-ui-for-media-stream'])
    for w, h in [(390, 844), (820, 1180), (1280, 800), (1920, 1080)]:
      await run(b, w, h)
    await admin(b)
    await b.close()
  print(f'\n{PASSES[0]} PASS, {len(FAILS)} FAIL')
  for f in FAILS: print('  FAIL', f)
asyncio.run(main())
