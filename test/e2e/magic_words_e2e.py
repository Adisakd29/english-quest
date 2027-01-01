"""
v1.33.0 Christmas Magic Words — หน้าเว็บจริง (390 / 820 / 1280 / 1920) บน eq_dev (ช่วงกิจกรรมคริสต์มาสต้อง active)
  1 แบนเนอร์เป็นสไลด์แรกของ Event Carousel · ไม่มีปุ่มแยก (ทั้งแบนเนอร์กดได้) · ไม่ล้นจอ · ไม่มี JS error
  2 สไลด์ที่ไม่แสดง/พ้นจอ = หยุดแอนิเมชัน · สไลด์ที่แสดง = เล่น · reduced-motion = ไม่มีแอนิเมชัน
  3 กดแบนเนอร์ → แชทโลกเปิด ช่องพิมพ์ว่างพร้อมคำแนะนำ (ผู้เล่นพิมพ์เอง · ยังไม่ส่ง)
  4 ส่งเอง → ป๊อปอัปเปิดกล่องของขวัญ → ใช้ธีม → data-skin = christmas · DB: xmas_magic_words + user_themes
  5 ส่งซ้ำ → ไม่ได้รางวัลซ้ำ (ไม่มีป๊อปอัป · DB 1 แถว)
  6 สถานะรับแล้ว: "คุณได้รับของขวัญคริสต์มาสแล้ว" + กล่องเปิด · กด → คลังธีม (#/profile/settings)
  7 หน้ากิจกรรมคริสต์มาส (#/christmas) มีแบนเนอร์เดียวกัน
"""
import asyncio, os, random, subprocess, sys
from playwright.async_api import async_playwright
URL = os.environ.get('EQ_URL', 'http://localhost:3100'); DB = os.environ.get('EQ_DB', 'postgresql://postgres:postgres@localhost:5432/eq_dev')
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
sql = lambda q: subprocess.run(['psql', DB, '-tAc', q], capture_output=True, text=True).stdout.strip()
REG = """async (n)=>{const r=await fetch('/api/auth/register',{credentials:'omit',method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:n,email:n+'@gmail.com',password:'password123'})});return r.json()}"""
CLEAN = "()=>document.querySelectorAll('.modal-overlay:not(.xmb-modal)').forEach(m=>m.remove())"
FAILS = []; PASSES = [0]
def ok(c, m):
  print(('PASS ' if c else 'FAIL ') + m, flush=True)
  if c: PASSES[0] += 1
  else: FAILS.append(m)

async def run(b, w, h):
  ctx = await b.new_context(viewport={'width': w, 'height': h}, service_workers='block', is_mobile=w < 900, has_touch=w < 900)
  pg = await ctx.new_page(); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e)))
  await pg.goto(URL, timeout=90000)
  a = await pg.evaluate(REG, 'Mw%d' % random.randint(100000, 999999)); uid = a['user']['id']
  await pg.evaluate("t=>{localStorage.setItem('wq_token',t);localStorage.setItem('eq_pwa',JSON.stringify({snoozeUntil:Date.now()+9e8}))}", a['token'])
  await pg.reload(); await pg.wait_for_timeout(4000); await pg.evaluate(CLEAN)
  await pg.evaluate("()=>{EQEventCarousel.go(0); document.getElementById('evc').scrollIntoView({block:'center'})}"); await pg.dispatch_event('#evc', 'pointerover', {'pointerType': 'mouse'}); await pg.wait_for_timeout(900)
  i = await pg.evaluate("""()=>{const s=document.querySelector('#evc .evc-slide');const x=s&&s.querySelector('.xmb');const r=s.getBoundingClientRect();
    return {magic:!!x, claimed:x&&x.classList.contains('is-claimed'), btns:s.querySelectorAll('button').length, hit:!!s.querySelector('.xmb-hit[data-evc-cta]'),
      ratio:r.width/r.height, ovf:document.documentElement.scrollWidth>innerWidth+1, texts:x&&x.querySelector('.xmb-text').innerText,
      layers:['.xmb-bg','.xmb-art','.xmb-fx','.xmb-text'].every(c=>x.querySelector(c)), emoji:/\\p{Extended_Pictographic}/u.test(s.innerText),
      img:(()=>{const im=x.querySelector('.xmb-phone img');return im&&im.currentSrc})()}}""")
  ok(i['magic'] and not i['claimed'], f'{w}: สไลด์แรก = แบนเนอร์ Christmas Magic Words (ยังไม่รับ)')
  ok(i['btns'] == 1 and i['hit'], f'{w}: ไม่มีปุ่มแยก — ปุ่มเดียวคลุมทั้งแบนเนอร์ ({i["btns"]})')
  ok(i['layers'], f'{w}: แยกเลเยอร์ bg/art/fx/text')
  t = i['texts'] or ''
  ok(all(k in t for k in ['CHRISTMAS', 'MAGIC WORDS', 'พิมพ์คำอวยพรคริสต์มาสในแชทโลก', 'รับฟรี! ธีมคริสต์มาส', 'เพียงคำอวยพรเดียว ก็รับของขวัญได้ทันที']), f'{w}: ข้อความครบตามสเปก')
  ok(not i['emoji'], f'{w}: ไม่มีอีโมจิ')
  ok(not i['ovf'], f'{w}: ไม่ล้นจอแนวนอน')
  ok(bool(i['img']) and ('.webp' in i['img'] or '.avif' in i['img']), f'{w}: ภาพตัวอย่างธีมเป็น WebP/AVIF ({(i["img"] or "").split("/")[-1]})')
  if w >= 1100: ok(2.6 <= i['ratio'] <= 3.4, f'{w}: สัดส่วนแบนเนอร์ประมาณ 3:1 ({i["ratio"]:.2f})')
  st = await pg.evaluate("""()=>{const xs=[...document.querySelectorAll('#evc .evc-slide')];const x=xs[0].querySelector('.xmb');
    const lt=x.querySelector('.xmb-lights');return {active:xs[0].classList.contains('is-active'), paused:x.classList.contains('xmb-paused'), play:getComputedStyle(lt).animationPlayState, name:getComputedStyle(lt).animationName}}""")
  ok(st['active'] and not st['paused'] and st['play'] == 'running', f'{w}: สไลด์ที่แสดง = แอนิเมชันเล่น ({st["play"]})')
  n = await pg.evaluate("()=>document.querySelectorAll('#evc .evc-slide').length")
  if n > 1:
    await pg.evaluate("()=>EQEventCarousel.go(1)"); await pg.wait_for_timeout(600)
    p2 = await pg.evaluate("()=>document.querySelector('#evc .xmb').classList.contains('xmb-paused')")
    ok(p2, f'{w}: เลื่อนไปสไลด์อื่น = แบนเนอร์หยุดแอนิเมชัน')
    await pg.evaluate("()=>EQEventCarousel.go(0)"); await pg.dispatch_event('#evc', 'pointerover', {'pointerType': 'mouse'}); await pg.wait_for_timeout(600)
  await pg.evaluate("()=>window.scrollTo(0, document.body.scrollHeight)"); await pg.wait_for_timeout(600)
  p3 = await pg.evaluate("()=>{const x=document.querySelector('#evc .xmb');const r=x.getBoundingClientRect();return r.bottom<0||r.top>innerHeight ? x.classList.contains('xmb-paused') : 'onscreen'}")
  if p3 != 'onscreen': ok(p3 is True, f'{w}: พ้นจอ = หยุดแอนิเมชัน')
  # เฟรมเรต (เล่นแบนเนอร์ 2 วินาที)
  await pg.evaluate("()=>{EQEventCarousel.go(0); document.getElementById('evc').scrollIntoView({block:'center'})}"); await pg.dispatch_event('#evc', 'pointerover', {'pointerType': 'mouse'}); await pg.wait_for_timeout(700)
  fps = await pg.evaluate("""()=>new Promise(r=>{let n=0,t0=performance.now(),worst=0,last=t0;const f=t=>{n++;worst=Math.max(worst,t-last);last=t;if(t-t0<2000)requestAnimationFrame(f);else r({fps:n*1000/(t-t0),worst})};requestAnimationFrame(f)})""")
  await pg.evaluate("()=>document.querySelector('#evc .xmb').style.visibility='hidden'")
  fps0 = await pg.evaluate("""()=>new Promise(r=>{let n=0,t0=performance.now(),worst=0,last=t0;const f=t=>{n++;worst=Math.max(worst,t-last);last=t;if(t-t0<2000)requestAnimationFrame(f);else r({fps:n*1000/(t-t0),worst})};requestAnimationFrame(f)})""")
  await pg.evaluate("()=>document.querySelector('#evc .xmb').style.visibility=''")
  print(f'   {w}: fps แบนเนอร์เล่น ≈{fps["fps"]:.0f} / ซ่อนแบนเนอร์ ≈{fps0["fps"]:.0f} (headless ไม่มี GPU — ใช้เปรียบเทียบเท่านั้น)')
  await pg.screenshot(path=f'{OUT}/xmb_e2e_{w}.png')
  # 3 กด → แชทโลก + คำแนะนำ (ไม่เติมข้อความ)
  await pg.locator('#evc .evc-slide.is-active .xmb-hit').click(); await pg.wait_for_timeout(2500)
  v = await pg.evaluate("()=>{const i=document.getElementById('gc-input');return i&&{v:i.value, ph:i.placeholder, ro:i.readOnly}}")
  ok(bool(v) and v['v'] == '' and 'Merry Christmas' in v['ph'] and not v['ro'], f'{w}: เปิดแชทโลก ช่องพิมพ์ว่าง + คำแนะนำ (ผู้เล่นพิมพ์เอง)')
  ok(sql(f"SELECT COUNT(*) FROM xmas_magic_words WHERE user_id={uid}") == '0', f'{w}: ยังไม่ส่งอัตโนมัติ (ยังไม่มีรางวัล)')
  # 4 ส่งเอง → ของขวัญ
  await pg.fill('#gc-input', 'merry christmas and happy new year!'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(2600)
  ok(await pg.evaluate("()=>!!document.querySelector('.xmb-modal .ev-gift.opened')"), f'{w}: ป๊อปอัปเปิดกล่องของขวัญ')
  ok(sql(f"SELECT COUNT(*) FROM xmas_magic_words WHERE user_id={uid}") == '1' and sql(f"SELECT source FROM user_themes WHERE user_id={uid} AND theme_id='christmas-2026'") == 'xmas-magic-words', f'{w}: DB บันทึกรางวัล + ธีมในคลัง')
  await pg.screenshot(path=f'{OUT}/xmb_e2e_gift_{w}.png')
  await pg.locator('[data-xmb-gift=use]').click(); await pg.wait_for_timeout(1500)
  ok(await pg.evaluate("()=>document.documentElement.dataset.skin") == 'christmas', f'{w}: ใช้ธีม → หน้าจอเป็นธีมคริสต์มาส')
  # 5 ส่งซ้ำ
  await pg.fill('#gc-input', 'Merry Christmas again!'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(2200)
  ok(not await pg.evaluate("()=>!!document.querySelector('.xmb-modal')") and sql(f"SELECT COUNT(*) FROM xmas_magic_words WHERE user_id={uid}") == '1', f'{w}: ส่งซ้ำไม่ได้รางวัลซ้ำ')
  await pg.evaluate("()=>EQWorldChat.close()"); await pg.wait_for_timeout(600)
  # 6 สถานะรับแล้ว
  await pg.evaluate("()=>EQLobby.refresh()"); await pg.wait_for_timeout(2500); await pg.evaluate(CLEAN)
  await pg.evaluate("()=>{EQEventCarousel.go(0); document.getElementById('evc').scrollIntoView({block:'center'})}"); await pg.dispatch_event('#evc', 'pointerover', {'pointerType': 'mouse'}); await pg.wait_for_timeout(900)
  c = await pg.evaluate("()=>{const x=document.querySelector('#evc .evc-slide .xmb');return x&&{cl:x.classList.contains('is-claimed'), t:x.innerText, open:!!x.querySelector('.xmb-obox')&&!!x.querySelector('.xmb-lid')}}")
  ok(bool(c) and c['cl'] and 'คุณได้รับของขวัญคริสต์มาสแล้ว' in c['t'] and c['open'], f'{w}: สถานะรับแล้ว + กล่องของขวัญเปิด')
  await pg.screenshot(path=f'{OUT}/xmb_e2e_claimed_{w}.png')
  await pg.locator('#evc .evc-slide.is-active .xmb-hit').click(); await pg.wait_for_timeout(2200)
  tp = await pg.evaluate("()=>[location.hash, (document.getElementById('theme-premium')||{}).innerText||'']")
  ok(tp[0] == '#/profile/settings' and 'คริสต์มาส' in tp[1], f'{w}: กดแบนเนอร์ (รับแล้ว) → คลังธีม มีธีมคริสต์มาส')
  # 7 หน้ากิจกรรมคริสต์มาส
  await pg.evaluate("()=>EQApp.navigateTo('christmas')"); await pg.wait_for_timeout(3000); await pg.evaluate(CLEAN)
  hb = await pg.evaluate("()=>{const h=document.querySelector('[data-xmb-host]');return h&&!h.hidden&&!!h.querySelector('.xmb.is-claimed')}")
  ok(hb, f'{w}: หน้ากิจกรรมคริสต์มาสมีแบนเนอร์ (สถานะรับแล้ว)')
  ok(not await pg.evaluate("()=>document.documentElement.scrollWidth>innerWidth+1"), f'{w}: หน้ากิจกรรมไม่ล้นจอ')
  await pg.screenshot(path=f'{OUT}/xmb_e2e_hub_{w}.png')
  ok(not errs, f'{w}: ไม่มี JS error {errs[:2]}')
  await ctx.close()

async def reduced(b):
  ctx = await b.new_context(viewport={'width': 1280, 'height': 800}, service_workers='block', reduced_motion='reduce')
  pg = await ctx.new_page()
  await pg.goto(URL); a = await pg.evaluate(REG, 'Mr%d' % random.randint(100000, 999999))
  await pg.evaluate("t=>{localStorage.setItem('wq_token',t);localStorage.setItem('eq_pwa',JSON.stringify({snoozeUntil:Date.now()+9e8}))}", a['token'])
  await pg.reload(); await pg.wait_for_timeout(4000)
  r = await pg.evaluate("()=>{const x=document.querySelector('#evc .xmb');return x&&[...x.querySelectorAll('.xmb-lights,.xmb-flake,.xmb-gift,.xmb-spark,.xmb-star,.xmb-bells,.xmb-ribbon svg,.xmb-reward')].every(e=>getComputedStyle(e).animationName==='none')}")
  ok(r is True, 'reduced-motion: แบนเนอร์ไม่มีแอนิเมชัน')
  await ctx.close()

async def main():
  async with async_playwright() as p:
    b = await p.chromium.launch()
    for w, h in [(390, 844), (820, 1180), (1280, 800), (1920, 1080)]: await run(b, w, h)
    await reduced(b)
    await b.close()
  print(f'\n{PASSES[0]} PASS, {len(FAILS)} FAIL'); [print('  -', f) for f in FAILS]
  sys.exit(1 if FAILS else 0)
asyncio.run(main())
