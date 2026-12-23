"""
v1.39.1 ภาพย่อเอฟเฟกต์ในร้าน จาก 3D viewer จริง (มีอนุภาคเรืองแสง + แสงฟุ้ง แบบที่ผู้เล่นเห็น) — ภาพย่อจาก Blender ไม่มีอนุภาค
ใช้หลัง optimize.mjs ทุกครั้ง (optimize เขียนภาพย่อจาก Blender ทับ):
  1) เปิดเซิร์ฟเวอร์ (npm start) แล้ว
  2) python3 scripts/avatar3d/fx_thumbs.py [URL=http://localhost:3100]
กรอบภาพเหมือน Blender: กล้อง ortho ก้ม 6° หันข้าง 22° · ศูนย์/ความสูงตาม build_avatar3d.py (FR['effect'] หลัง style warp · FR_ITEM)
ผล: public/assets/avatar3d/thumbs/<ASSET>.webp (256 px · WebP q82 เหมือน optimize.mjs) + อัปเดต ?v=<hash> ใน data/avatar/models.json
"""
import asyncio, base64, hashlib, io, json, os, random, sys
from PIL import Image
from playwright.async_api import async_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
URL = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:3100'
MODELS = os.path.join(ROOT, 'data', 'avatar', 'models.json')
THUMBS = os.path.join(ROOT, 'public', 'assets', 'avatar3d', 'thumbs')
YAW = 0.3840   # 22°
FRAME = {'default': (0.462, 1.012), 'FX_LK26Krathong_01': (0.0504, 0.736)}   # (ศูนย์ ม., ความสูงที่เห็น ม.) = build_avatar3d.py หลัง style warp
REG = """async (n)=>{const r=await fetch('/api/auth/register',{credentials:'omit',method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:n,email:n+'@gmail.com',password:'password123'})});return r.json()}"""
JS = """async ([fx, cy, scale, yaw]) => {
  if (!window.__byId) { const all = (await EQApp.api('/avatar/catalog')).items; window.__byId = Object.fromEntries(all.map((x) => [x.id, x])); }
  if (window.__v) window.__v.dispose();
  document.querySelectorAll('#__fxt').forEach((x) => x.remove());
  const d = document.createElement('div'); d.id = '__fxt'; d.style.cssText = 'position:fixed;left:0;top:0;width:512px;height:512px;z-index:99999';
  document.body.appendChild(d);
  const v = EQAvatar3D.mount(d, { api: EQApp.api, byId: window.__byId, outfit: { body: 'body_warm', face: 'face_smile', effect: fx }, controls: false }); window.__v = v;
  const t0 = Date.now(); while (!v.isReady() && Date.now() - t0 < 90000) await new Promise((r) => setTimeout(r, 50));
  await new Promise((r) => setTimeout(r, 1800));
  if (!v.isReady() || !v._fxp()) return { error: 'not ready / no particles' };
  v._fxSeek(0, 3.2);   // เวลาเอฟเฟกต์คงที่ -> ภาพย่อเหมือนเดิมทุกครั้งที่สร้าง (วงแหวน/หนังสือ อยู่ท่าเดิมของโมเดล)
  return { png: v.snapshot(512, 'catalog', yaw, { format: 'png', ground: false, cy, scale }) };
}"""

async def main():
  m = json.load(open(MODELS))
  fx = [x for x in m['models'] if x.get('slot') == 'effect' and x.get('glbUrl')]
  async with async_playwright() as p:
    b = await p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    pg = await b.new_page(viewport={'width': 600, 'height': 600})
    # เครื่องเรนเดอร์ด้วยซอฟต์แวร์ (ช้า): ทำให้เวลาที่วัดได้สั้นลง ไม่ให้ viewer ลดคุณภาพเอง (ภาพย่อต้องเต็มคุณภาพ)
    await pg.add_init_script("(()=>{const pn=performance.now.bind(performance);performance.now=()=>pn()*0.05;})()")
    await pg.goto(URL); r = await pg.evaluate(REG, 'fxthumb%d' % random.randint(10000, 99999))
    await pg.evaluate("t=>{localStorage.setItem('wq_token',t);localStorage.setItem('eq_pwa',JSON.stringify({snoozeUntil:Date.now()+9e8}))}", r['token'])
    await pg.reload(); await pg.wait_for_function('()=>window.EQApp && window.EQAvatar3D', timeout=60000); await pg.wait_for_timeout(1500)
    for x in fx:
      cy, sc = FRAME.get(x['asset'], FRAME['default'])
      res = await pg.evaluate(JS, [x['itemId'], cy, sc, YAW])
      if 'png' not in res:
        print('FAIL', x['itemId'], res); continue
      im = Image.open(io.BytesIO(base64.b64decode(res['png'].split(',', 1)[1]))).convert('RGBA').resize((256, 256), Image.LANCZOS)
      out = os.path.join(THUMBS, f"{x['asset']}.webp")
      im.save(out, 'WEBP', quality=82, method=6)
      h = hashlib.sha1(open(out, 'rb').read()).hexdigest()[:8]
      x['thumbnailUrl'] = f"/assets/avatar3d/thumbs/{x['asset']}.webp?v={h}"
      print('ok', x['itemId'], x['thumbnailUrl'], os.path.getsize(out))
    await b.close()
  with open(MODELS, 'w') as f:
    f.write(json.dumps(m, ensure_ascii=False, indent=1))   # รูปแบบเดียวกับ optimize.mjs (JSON.stringify(…, null, 1) · ไม่มีบรรทัดว่างท้าย)

asyncio.run(main())
