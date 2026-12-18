"""SVG → PNG (Chromium) → WebP + AVIF ที่ 1x/2x · ผลลัพธ์ใน public/img/christmas/wonderland/"""
import asyncio, json, os, sys
from playwright.async_api import async_playwright
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, 'out')
DEST = os.path.join(HERE, '..', '..', 'public', 'img', 'christmas', 'wonderland'); os.makedirs(DEST, exist_ok=True)
# ชื่อ: (ความกว้างที่ใช้แสดง 1x, คุณภาพ webp, ทึบ?)
PLAN = {'sky': (1280, 70, True), 'village': (1600, 78, False), 'tree': (380, 82, False), 'front': (1600, 80, False), 'sleigh': (300, 85, False), 'tree-banner': (280, 84, False)}
async def main():
  meta = json.load(open(os.path.join(OUT, 'meta.json')))
  async with async_playwright() as p:
    b = await p.chromium.launch()
    for name, (w1, q, opaque) in PLAN.items():
      m = meta[name]; scale = (w1 * 2) / m['w']
      pg = await b.new_page(viewport={'width': m['w'], 'height': m['h']}, device_scale_factor=scale)
      svg = open(os.path.join(OUT, name + '.svg')).read()
      await pg.set_content(f'<html><body style="margin:0;background:transparent">{svg}</body></html>')
      png = os.path.join(OUT, name + '@2x.png')
      await pg.locator('svg').screenshot(path=png, omit_background=not opaque)
      await pg.close()
      im = Image.open(png); im = im.convert('RGB') if opaque else im.convert('RGBA')
      for sfx, wpx in (('@2x', w1 * 2), ('', w1)):
        hpx = round(m['h'] * wpx / m['w']); r = im if im.width == wpx else im.resize((wpx, hpx), Image.LANCZOS)
        r.save(os.path.join(DEST, f'{name}{sfx}.webp'), 'WEBP', quality=q, method=6)
        r.save(os.path.join(DEST, f'{name}{sfx}.avif'), 'AVIF', quality=max(40, q - 22))
      os.remove(png); print(name, im.size)
    await b.close()
asyncio.run(main())
