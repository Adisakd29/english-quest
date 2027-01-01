"""
v1.28.1 แถบ EXP บน header (ผู้ใช้แจ้ง \"exp progress bar ไม่แสดง\") — มือถือ < 768px เห็นแถบเล็กใต้เลเวล · จอกว้างเห็นแถบเต็ม
ทุกหน้า (เรียน · แกรมม่า · Raid) · ความยาวแถบตรงกับ % จริง · header/หน้าไม่ล้น · ไม่มี JS error · 320/360/390/820/1280/1920
ใช้: python3 test/e2e/hud_exp_e2e.py <โฟลเดอร์ภาพ>
"""
import asyncio, random, subprocess, sys, json
from playwright.async_api import async_playwright
DB='postgresql://postgres:postgres@localhost:5432/eq_dev'; OUT=sys.argv[1]; FAILS=[]
REG = """async (n)=>{const r=await fetch('/api/auth/register',{credentials:'omit',method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:n,email:n+'@gmail.com',password:'password123'})});return r.json()}"""
def ok(c,m):
  print(('PASS ' if c else 'FAIL ')+m, flush=True)
  if not c: FAILS.append(m)
EXPECT=__import__('json').loads(__import__('subprocess').run(['node','-e','console.log(require("/home/claude/eq/utils/leveling").getLevelInfo(30000).progressPercent)'],capture_output=True,text=True).stdout)
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch()
    for w,h in [(320,640),(360,740),(390,844),(820,1180),(1280,860),(1920,1080)]:
      tag=f'[{w}]'
      ctx=await b.new_context(viewport={'width':w,'height':h},service_workers='block',is_mobile=w<900,has_touch=w<900,device_scale_factor=2 if w==390 else 1); pg=await ctx.new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
      await pg.goto('http://localhost:3100'); r=await pg.evaluate(REG,'me%d'%random.randint(100000,999999))
      subprocess.run(['psql',DB,'-tAc',f"UPDATE users SET exp = 30000 WHERE id={r['user']['id']}"],capture_output=True)
      await pg.evaluate("t=>{localStorage.setItem('wq_token',t);localStorage.setItem('eq_pwa',JSON.stringify({snoozeUntil:Date.now()+9e8}))}",r['token']); await pg.reload(); await pg.wait_for_timeout(3000)
      await pg.evaluate("()=>document.querySelectorAll('.modal-overlay').forEach(m=>m.remove())")
      for scr in ('path','grammar','raid'):
        await pg.evaluate(f"()=>EQApp.navigateTo('{scr}')"); await pg.wait_for_timeout(1200)
        st=await pg.evaluate("""()=>{const vis=(id)=>{const e=document.getElementById(id);const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(e).visibility!=='hidden'};
          const f=document.getElementById(innerWidth<768?'hud-mini-exp-fill':'hud-exp-fill');const pr=f.parentElement.getBoundingClientRect(),fr=f.getBoundingClientRect();
          return {full:vis('hud-exp-wrap'),mini:vis('hud-mini-exp'),ratio:Math.round(fr.width/pr.width*100),over:document.documentElement.scrollWidth-innerWidth,hdr:document.getElementById('hud').scrollWidth-document.getElementById('hud').clientWidth}}""")
        ok((st['mini'] if w<768 else st['full']) and abs(st['ratio']-EXPECT)<=3, f"{tag} {scr}: เห็นแถบ EXP ({'เล็ก' if w<768 else 'เต็ม'}) {st}")
        ok(st['over']<=1 and st['hdr']<=1, f'{tag} {scr}: header/หน้าไม่ล้น')
      await pg.evaluate("()=>EQApp.navigateTo('path')"); await pg.wait_for_timeout(800)
      await pg.evaluate("()=>document.querySelectorAll('.toast,.toast-wrap,#toast-container,[class*=toast]').forEach(t=>t.remove())"); await pg.wait_for_timeout(300)
      await pg.locator('#hud').screenshot(path=f'{OUT}/miniexp_{w}.png')
      ok(not errs, f'{tag} ไม่มี JS error {errs[:1]}'); await ctx.close()
    await b.close()
  print('FAILS',len(FAILS))
asyncio.run(main())
