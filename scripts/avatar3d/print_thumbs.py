"""
v1.41.6 ภาพย่อในร้านของ "ผ้าพิมพ์ลาย" (config/avatarPrints.js) — เรนเดอร์จาก 3D viewer จริง (ตัวละครใส่เสื้อลายจริง) ไม่ใช่ภาพ AI
กรอบภาพเท่ากับภาพย่อเสื้อจาก Blender (ปรับเทียบโดยเรนเดอร์ชิ้นต้นแบบแล้วจับคู่กับภาพย่อ Blender ของชิ้นนั้น)
ใช้: เปิดเซิร์ฟเวอร์ (npm start) แล้ว  python3 scripts/avatar3d/print_thumbs.py [URL=http://localhost:3100] [--calibrate]
ผล: public/assets/avatar3d/thumbs/<itemId>.webp (256 px · WebP q82) + data/avatar/print-thumbs.json (hash สำหรับ ?v=)
"""
import asyncio, base64, hashlib, io, json, os, random, re, sys
import numpy as np
from PIL import Image
from playwright.async_api import async_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
URL = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:3100')
THUMBS = os.path.join(ROOT, 'public', 'assets', 'avatar3d', 'thumbs')
YAW = 0.3840   # 22° เหมือน Blender
FRAME = (0.40, 0.56)   # (ศูนย์ ม., ความสูงที่เห็น ม.) ของหมวด top · ปรับเทียบกับภาพย่อ Blender ของ TOP_Hawaiian_01 (--calibrate: IoU 0.88)
REG = """async (n)=>{const r=await fetch('/api/auth/register',{credentials:'omit',method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:n,email:n+'@gmail.com',password:'password123'})});return r.json()}"""
JS = """async ([id, cy, scale, yaw]) => {
  if (!window.__byId) { const all = (await EQApp.api('/avatar/catalog')).items; window.__byId = Object.fromEntries(all.map((x) => [x.id, x])); }
  if (!window.__v) {
    const d = document.createElement('div'); d.id = '__pt'; d.style.cssText = 'position:fixed;left:0;top:0;width:512px;height:512px;z-index:99999';
    document.body.appendChild(d);
    window.__v = EQAvatar3D.mount(d, { api: EQApp.api, byId: window.__byId, outfit: { body: 'body_warm', face: 'face_smile', top: id }, controls: false });
  } else await window.__v.setOutfit({ body: 'body_warm', face: 'face_smile', top: id });
  const v = window.__v; const t0 = Date.now(); while (!v.isReady() && Date.now() - t0 < 90000) await new Promise((r) => setTimeout(r, 50));
  await new Promise((r) => setTimeout(r, 1500));
  return { png: v.snapshot(512, 'catalog', yaw, { format: 'png', ground: false, cy, scale }) };
}"""

def alpha(im): return (np.asarray(im.convert('RGBA'))[..., 3] > 40)

async def main():
  sys.path.insert(0, ROOT)
  prints = json.loads(os.popen(f"node -e \"console.log(JSON.stringify(require('{ROOT}/config/avatarPrints').PRINTS))\"").read())
  async with async_playwright() as p:
    b = await p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    pg = await b.new_page(viewport={'width': 600, 'height': 600})
    await pg.add_init_script("(()=>{const pn=performance.now.bind(performance);performance.now=()=>pn()*0.05;})()")
    await pg.goto(URL); r = await pg.evaluate(REG, 'prthumb%d' % random.randint(10000, 99999))
    await pg.evaluate("t=>{localStorage.setItem('wq_token',t);localStorage.setItem('eq_pwa',JSON.stringify({snoozeUntil:Date.now()+9e8}))}", r['token'])
    await pg.reload(); await pg.wait_for_function('()=>window.EQApp && window.EQAvatar3D', timeout=60000); await pg.wait_for_timeout(1500)
    shot = lambda res: Image.open(io.BytesIO(base64.b64decode(res['png'].split(',', 1)[1]))).convert('RGBA').resize((256, 256), Image.LANCZOS)
    if '--calibrate' in sys.argv:
      ref = alpha(Image.open(os.path.join(THUMBS, 'TOP_Hawaiian_01.webp')))
      best = None
      for cy in [0.30, 0.32, 0.34, 0.36, 0.38, 0.40, 0.42]:
        for sc in [0.50, 0.53, 0.56, 0.59, 0.62]:
          a = alpha(shot(await pg.evaluate(JS, ['top_hawaiian_shirt', cy, sc, YAW])))
          iou = (a & ref).sum() / max(1, (a | ref).sum())
          if not best or iou > best[0]: best = (iou, cy, sc)
          print(f'cy {cy} sc {sc} IoU {iou:.3f}', flush=True)
      print('BEST', best)
      await b.close(); return
    hashes = {}
    for x in prints:
      res = await pg.evaluate(JS, [x['id'], FRAME[0], FRAME[1], YAW])
      im = shot(res); out = os.path.join(THUMBS, f"{x['id']}.webp"); im.save(out, 'WEBP', quality=82, method=6)
      h = hashlib.sha1(open(out, 'rb').read()).hexdigest()[:8]
      hashes[x['id']] = h
      print('ok', x['id'], h, os.path.getsize(out))
    with open(os.path.join(ROOT, 'data', 'avatar', 'print-thumbs.json'), 'w') as f: json.dump(hashes, f, indent=1)   # ?v=<hash> ของภาพย่อ (services/avatar/catalog.js)
    await b.close()

asyncio.run(main())
