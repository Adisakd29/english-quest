# v1.35.1 ฝึก Q-R เร็ว (เปิดให้ผู้เล่นแล้ว · ไม่ต้องตั้งค่าเพิ่ม) · ภาพหน้าจอที่ /tmp/qr
import asyncio, random, sys
from playwright.async_api import async_playwright
URL='http://localhost:3100'
REG = """async (n)=>{const r=await fetch('/api/auth/register',{credentials:'omit',method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:n,email:n+'@gmail.com',password:'password123'})});return r.json()}"""
NOANIM='*,*::before,*::after{animation:none!important;transition:none!important}'
FAILS=[]
def ok(c,m):
  print(('PASS ' if c else 'FAIL ')+m, flush=True)
  if not c: FAILS.append(m)
async def run(b,w,h):
  tag=f'[{w}]'; mob=w<900
  ctx=await b.new_context(viewport={'width':w,'height':h}, service_workers='block', is_mobile=mob, has_touch=mob)
  pg=await ctx.new_page(); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
  await pg.goto(URL); r=await pg.evaluate(REG,'qr%d'%random.randint(10000,999999))
  await pg.evaluate("t=>{localStorage.setItem('wq_token',t);localStorage.setItem('eq_pwa',JSON.stringify({snoozeUntil:Date.now()+9e8}))}", r['token'])
  await pg.goto(URL+'/#/tcas'); await pg.reload(); await pg.add_style_tag(content=NOANIM); await pg.wait_for_timeout(3000)
  await pg.evaluate("()=>document.querySelectorAll('.modal-overlay').forEach(m=>m.remove())")
  opts = await pg.evaluate("()=>[...document.querySelectorAll('#tc-exam-sel option')].map(o=>o.value+'|'+o.textContent)")
  ok(any(o.startswith('qrdrill|') for o in opts), f'{tag} มี "ฝึก Q-R เร็ว" ใน dropdown: {[o for o in opts if "qr" in o]}')
  await pg.select_option('#tc-exam-sel','qrdrill'); await pg.wait_for_timeout(1500)
  title=await pg.inner_text('#tc-title'); ok('Q-R' in title, f'{tag} หน้า: {title}')
  ok(await pg.locator('.tc-sets > li').count()==6, f'{tag} 6 ชุด ({await pg.locator(".tc-sets > li").count()})')
  await pg.screenshot(path=f'/tmp/qr/hub_{w}.png')
  # เริ่มฝึกชุด 1
  btn = pg.locator('.tc-sets > li').first.locator('button', has_text='ฝึก').first
  if not await btn.count(): btn = pg.locator('.tc-sets > li').first.locator('[data-tc-practice], button').first
  await btn.click(); await pg.wait_for_timeout(1800)
  ok(await pg.locator('.tc-qr').count()==1, f'{tag} การ์ด Q/R')
  q=await pg.inner_text('.tc-qr'); ok('Can I borrow your eraser' in q, f'{tag} ข้อแรก: {q[:60]!r}')
  await pg.screenshot(path=f'/tmp/qr/q1_{w}.png')
  choices=pg.locator('[data-tc-choice], .tc-opt, .tc-choice')
  n=await choices.count(); ok(n>=4, f'{tag} ตัวเลือก {n}')
  await choices.nth(1).click(); await pg.wait_for_timeout(1200)
  body=await pg.inner_text('#screen-tcas')
  ok('Sure, here you are.' in body and ('ถูก' in body), f'{tag} ตอบแล้ว R เติม + ถูก')
  ok('ขอยืมยางลบ' in body, f'{tag} คำอธิบายภาษาไทย')
  await pg.screenshot(path=f'/tmp/qr/a1_{w}.png', full_page=False)
  ok(await pg.evaluate("()=>document.documentElement.scrollWidth<=innerWidth+1"), f'{tag} ไม่ล้นแนวนอน')
  ok(not errs, f'{tag} ไม่มี JS error {errs[:2]}')
  await ctx.close()
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch()
    for w,h in ((390,844),(820,1180),(1280,800),(1920,1080)):
      try: await run(b,w,h)
      except Exception as e: ok(False,f'[{w}] {e!r}'[:300])
    await b.close()
  print('FAILS',len(FAILS))
asyncio.run(main())
