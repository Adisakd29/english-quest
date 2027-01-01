"""v1.39.1 Living FX — ร้านค้า > เอฟเฟกต์ > ลองสวม ทุกชิ้นที่เปิดขาย ที่ 390/820/1280/1920
   python3 test/e2e/avatar_fx_e2e.py      (เซิร์ฟเวอร์ :3100)
   ต่อความกว้าง: แท็บเอฟเฟกต์มีการ์ดครบตามที่เปิดขาย · ภาพย่อโหลดได้ (naturalWidth > 0) · ไม่มี overflow แนวนอน
   ต่อชิ้น (ผ่านปุ่ม "ลองสวม" จริง): viewer 3D ready · slot effect = ชิ้นนั้น · มีชั้นอนุภาค (_fxp) · เวลาเดินจริง
     · ภาพบนเวทีเปลี่ยนตามเวลา (มีชีวิต) · ไม่มี JS error
   reduced-motion: ลองสวมแล้วเวลาอนุภาคไม่เดิน (ไม่ขยับ)
   ภาพหน้าจอ: E2E_OUT/fx_<w>.png"""
import asyncio, io, os, random, sys
from PIL import Image, ImageChops
from playwright.async_api import async_playwright
REG = """async (n)=>{const r=await fetch('/api/auth/register',{credentials:'omit',method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:n,email:n+'@gmail.com',password:'password123'})});return r.json()}"""
GL = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
OUT = os.environ.get('E2E_OUT', '/tmp/avatar_fx_')
URL = 'http://localhost:3100'
V = "(()=>{const s=EQAvatar._stages().filter(x=>document.contains(x.box)&&x.box.offsetParent);return s[0]&&s[0].v})()"
PASS = []; FAIL = []
def check(ok, msg):
    (PASS if ok else FAIL).append(msg); print(('PASS ' if ok else 'FAIL ') + msg, flush=True)

async def wait_fx(page, item, ms=40000):
    for _ in range(ms // 200):
        r = await page.evaluate(f"(id)=>{{const v={V};if(!v||!v.isReady())return null;const s=v.slots();return s.effect===id&&v._fxp()?v._fxp():null}}", item)
        if r: return r
        await page.wait_for_timeout(200)
    return None

async def run(p, w, reduced=False):
    h = 844 if w < 600 else 1000
    b = await p.chromium.launch(args=GL)
    ctx = await b.new_context(viewport={'width': w, 'height': h}, reduced_motion='reduce' if reduced else 'no-preference')
    page = await ctx.new_page(); errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    # เครื่องทดสอบใช้ software GL (ช้ามาก) — ชะลอนาฬิกาไม่ให้ viewer ลดคุณภาพอัตโนมัติ (เฉพาะการทดสอบ ไม่ได้อยู่ในโค้ดเกม)
    await page.add_init_script("(()=>{const pn=performance.now.bind(performance);performance.now=()=>pn()*0.05;})()")
    await page.goto(URL); await page.wait_for_load_state('networkidle'); await page.wait_for_timeout(800)
    tok = (await page.evaluate(REG, 'fxe%d' % random.randint(10000, 999999)))['token']
    await page.evaluate("t=>{localStorage.setItem('wq_token',t);localStorage.setItem('eq_av_view','3d');localStorage.setItem('eq_pwa',JSON.stringify({snoozeUntil:Date.now()+9e8}))}", tok)
    await page.reload(); await page.wait_for_function('()=>window.EQApp && window.EQAvatar3D && window.EQAvatar', timeout=60000)
    await page.evaluate("()=>EQApp.navigateTo('shop')"); await page.wait_for_timeout(1500)
    tag = f'{w}' + (' reduced' if reduced else '')
    await page.click('[data-section="effects"]'); await page.wait_for_timeout(1500)
    ids = await page.evaluate("()=>[...document.querySelectorAll('.sh-card [data-preview]')].map(b=>b.dataset.preview)")
    if not reduced:
        # จำนวนที่ต้องเห็น = ที่เซิร์ฟเวอร์บอกว่าขายในแท็บเอฟเฟกต์ (ของรางวัลกิจกรรม เช่น ลอยกระทง ไม่ขายในร้าน — ตรวจภาพย่อใน test/avatar-fx-particles.test.js)
        want = await page.evaluate("async()=>(await EQApp.api('/avatar/shop?section=effects&page=1&size=48')).total")
        check(len(ids) == want and want >= 8, f'[{tag}] แท็บเอฟเฟกต์แสดงครบตามที่เปิดขาย ({len(ids)}/{want})')
        # ภาพย่อ (lazy) — เลื่อนให้ครบแล้วตรวจว่าโหลดได้
        await page.evaluate("async()=>{for(const i of document.querySelectorAll('.sh-card img.av-thumb-img')){i.loading='eager';i.scrollIntoView();await new Promise(r=>setTimeout(r,60));}}")
        await page.wait_for_timeout(1200)
        th = await page.evaluate("()=>[...document.querySelectorAll('.sh-card img.av-thumb-img')].map(i=>[i.complete&&i.naturalWidth>0,i.src.includes('/thumbs/FX_')])")
        check(len(th) == want and all(a and c for a, c in th), f'[{tag}] ภาพย่อเอฟเฟกต์ใหม่โหลดครบ ({sum(1 for a, c in th if a and c)}/{want})')
        ov = await page.evaluate("()=>document.documentElement.scrollWidth-document.documentElement.clientWidth")
        check(ov <= 1, f'[{tag}] ไม่มี overflow แนวนอน ({ov}px)')
        await page.evaluate("()=>window.scrollTo(0,0)")
    todo = ids if not reduced else ids[:2]
    ok_all = []
    for i, it in enumerate(todo):
        await page.click(f'.sh-card [data-preview="{it}"]')
        r = await wait_fx(page, it)
        if not r:
            check(False, f'[{tag}] {it}: ลองสวมแล้วไม่มีชั้นอนุภาค'); continue
        t0 = r['t']
        await page.locator('#sh-stage canvas').scroll_into_view_if_needed()
        a = Image.open(io.BytesIO(await page.locator('#sh-stage').screenshot())).convert('RGB')
        await page.wait_for_timeout(1500)
        r2 = await page.evaluate(f"()=>{V}._fxp()")
        bimg = Image.open(io.BytesIO(await page.locator('#sh-stage').screenshot())).convert('RGB')
        d = ImageChops.difference(a, bimg).convert('L')
        moved = sum(1 for v in d.tobytes() if v > 12) / (d.width * d.height)
        n = sum(e['count'] for e in r['emitters'])
        if reduced:
            check(abs(r2['t'] - t0) < 1e-6, f'[{tag}] {it}: reduced-motion → อนุภาคหยุดนิ่ง (t {t0:.3f}→{r2["t"]:.3f})')
        else:
            ok = r2['t'] > t0 and moved > 0.002 and n > 0
            ok_all.append(ok)
            check(ok, f'[{tag}] {it}: อนุภาค {n} จุด · เวลา {t0:.2f}→{r2["t"]:.2f} · ภาพเปลี่ยน {moved*100:.1f}%')
        if i == 0 and not reduced:
            await page.screenshot(path=f'{OUT}{w}.png')
    check(not errs, f'[{tag}] ไม่มี JS error ({errs[:2]})')
    await b.close()

async def main():
    async with async_playwright() as p:
        for w in [390, 820, 1280, 1920]:
            await run(p, w)
        await run(p, 1280, reduced=True)
    print(f'\nPASS {len(PASS)} FAIL {len(FAIL)}')
    sys.exit(1 if FAIL else 0)
asyncio.run(main())
