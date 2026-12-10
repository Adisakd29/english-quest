"""
v1.32.0 พื้นหลังโปรไฟล์ — ภาพวาดเวกเตอร์ออกแบบเองทั้งหมด (ไม่ใช้ภาพ/ตัวละครของใคร · ไม่มีตัวอักษร/โลโก้)
  สร้าง SVG แบบสุ่มด้วย seed คงที่ → เรนเดอร์ด้วย Chromium (Playwright) → WebP สองขนาด
    public/img/profile-bg/<id>.webp     1600×800  (แท็บเล็ต/เดสก์ท็อป)
    public/img/profile-bg/<id>-sm.webp   800×400  (มือถือ)
  รัน: python3 scripts/profile-bgs/build.py
"""
import asyncio, io, math, os, random
from PIL import Image
from playwright.async_api import async_playwright

W, H = 1600, 800
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'img', 'profile-bg')

def grad(id_, stops, x2=0, y2=1):
  s = ''.join(f'<stop offset="{o}" stop-color="{c}"/>' for o, c in stops)
  return f'<linearGradient id="{id_}" x1="0" y1="0" x2="{x2}" y2="{y2}">{s}</linearGradient>'

def stars(r, n, y_max, op=0.9):
  out = []
  for _ in range(n):
    x, y, s = r.uniform(0, W), r.uniform(0, y_max), r.choice([1, 1, 1.4, 1.8, 2.4])
    out.append(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{s}" fill="#fff" opacity="{r.uniform(.35, op):.2f}"/>')
  return ''.join(out)

# ---------------------------------------------------------------- ห้องสมุดยามค่ำคืน
def night_library():
  r = random.Random(11)
  spines = ['#7c3aed', '#2563eb', '#0f766e', '#b45309', '#be123c', '#4d7c0f', '#1d4ed8', '#9d174d', '#a16207', '#0e7490']
  defs = grad('wall', [(0, '#1a1f4d'), (1, '#0b0f2a')]) + grad('sky', [(0, '#1e3a8a'), (1, '#4c1d95')]) + \
    '<radialGradient id="lamp" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffd58a" stop-opacity=".75"/><stop offset="1" stop-color="#ffb347" stop-opacity="0"/></radialGradient>' + \
    '<radialGradient id="moonglow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff7d6" stop-opacity=".55"/><stop offset="1" stop-color="#fff7d6" stop-opacity="0"/></radialGradient>'
  g = [f'<rect width="{W}" height="{H}" fill="url(#wall)"/>']
  # หน้าต่างโค้งกลางภาพ
  wx, wy, ww, wh = 620, 70, 360, 470
  g.append(f'<path d="M{wx} {wy+wh} V{wy+ww/2} A{ww/2} {ww/2} 0 0 1 {wx+ww} {wy+ww/2} V{wy+wh} Z" fill="url(#sky)" stroke="#3b2a1a" stroke-width="18"/>')
  g.append(f'<clipPath id="win"><path d="M{wx} {wy+wh} V{wy+ww/2} A{ww/2} {ww/2} 0 0 1 {wx+ww} {wy+ww/2} V{wy+wh} Z"/></clipPath>')
  inner = [stars(r, 60, H)]
  inner.append(f'<circle cx="{wx+250}" cy="{wy+150}" r="120" fill="url(#moonglow)"/><circle cx="{wx+250}" cy="{wy+150}" r="46" fill="#fff4c9"/><circle cx="{wx+268}" cy="{wy+138}" r="40" fill="#2b2f78" opacity=".9"/>')
  g.append(f'<g clip-path="url(#win)">{"".join(inner)}</g>')
  g.append(f'<path d="M{wx+ww/2} {wy} V{wy+wh} M{wx} {wy+290} H{wx+ww}" stroke="#3b2a1a" stroke-width="12"/>')
  # ชั้นหนังสือซ้าย/ขวา
  def shelf(x0, x1):
    out = [f'<rect x="{x0}" y="40" width="{x1-x0}" height="{H}" fill="#2a1a10"/>']
    for row in range(6):
      y = 70 + row * 125
      out.append(f'<rect x="{x0}" y="{y+100}" width="{x1-x0}" height="14" fill="#4a2e1a"/>')
      x = x0 + 14
      while x < x1 - 30:
        bw = r.randint(16, 30); bh = r.randint(62, 98); c = r.choice(spines)
        lean = r.random() < .08
        if lean:
          out.append(f'<rect x="{x}" y="{y+100-bh}" width="{bw}" height="{bh}" rx="3" fill="{c}" transform="rotate(-12 {x} {y+100})"/>'); x += bw + 14
        else:
          out.append(f'<rect x="{x}" y="{y+100-bh}" width="{bw}" height="{bh}" rx="3" fill="{c}"/><rect x="{x+4}" y="{y+100-bh+12}" width="{bw-8}" height="5" rx="2" fill="#ffe7a3" opacity=".55"/>'); x += bw + 2
        if r.random() < .05: x += 26
    return ''.join(out)
  g.append(shelf(0, 540)); g.append(shelf(1060, W))
  g.append(f'<rect x="540" y="560" width="520" height="{H-560}" fill="#24160d"/>')
  # โต๊ะ + โคมไฟ + หนังสือเปิด
  g.append('<rect x="560" y="610" width="480" height="26" rx="6" fill="#5a3820"/><rect x="590" y="636" width="22" height="170" fill="#4a2e1a"/><rect x="988" y="636" width="22" height="170" fill="#4a2e1a"/>')
  g.append('<circle cx="920" cy="520" r="210" fill="url(#lamp)"/><path d="M880 600 h80 l-12 10 h-56z" fill="#c08a3e"/><rect x="915" y="520" width="10" height="82" fill="#c08a3e"/><path d="M870 470 h100 l-22 54 h-56z" fill="#e0a64c"/>')
  g.append('<path d="M650 606 q60 -26 120 0 q60 -26 120 0 v-8 q-60 -24 -120 0 q-60 -24 -120 0z" fill="#fdf3dc"/><path d="M770 606 v-8" stroke="#c9b48a" stroke-width="2"/>')
  # ฝุ่นแสง
  g.append(''.join(f'<circle cx="{r.uniform(560, 1040):.0f}" cy="{r.uniform(300, 600):.0f}" r="{r.uniform(1, 2.6):.1f}" fill="#ffe1a0" opacity="{r.uniform(.3, .8):.2f}"/>' for _ in range(40)))
  return defs, ''.join(g)

# ---------------------------------------------------------------- เมืองนีออน
def neon_city():
  r = random.Random(23)
  defs = grad('sky', [(0, '#12002e'), (.55, '#5b0f6b'), (1, '#ff4f9a')]) + grad('road', [(0, '#1a0830'), (1, '#07020f')]) + \
    '<filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>'
  g = [f'<rect width="{W}" height="{H}" fill="url(#sky)"/>', stars(r, 70, 300, .7)]
  g.append('<circle cx="1200" cy="250" r="110" fill="#ff9ec7" opacity=".85"/>' + ''.join(f'<rect x="1080" y="{215+i*22}" width="240" height="7" fill="#5b0f6b" opacity=".9"/>' for i in range(5)))
  neon = ['#22d3ee', '#f472b6', '#a3e635', '#facc15', '#c084fc', '#fb7185']
  def layer(base, hmin, hmax, col, win_op, wmin=70, wmax=150):
    out = []; x = -20
    while x < W:
      bw = r.randint(wmin, wmax); bh = r.randint(hmin, hmax); top = base - bh
      out.append(f'<rect x="{x}" y="{top}" width="{bw}" height="{bh+10}" fill="{col}"/>')
      if r.random() < .3: out.append(f'<rect x="{x+bw/2-3}" y="{top-40}" width="6" height="40" fill="{col}"/><circle cx="{x+bw/2}" cy="{top-42}" r="4" fill="#ff5d73"/>')
      for wy in range(top + 14, base - 10, 22):
        for wx in range(x + 10, x + bw - 12, 18):
          if r.random() < win_op: out.append(f'<rect x="{wx}" y="{wy}" width="9" height="12" fill="{r.choice(["#ffd27a", "#9be7ff", "#ffb3d9"])}" opacity="{r.uniform(.5, .95):.2f}"/>')
      if r.random() < .35 and bw > 90:
        c = r.choice(neon); sy = top + r.randint(20, 80)
        shape = r.choice(['bar', 'ring', 'tri'])
        if shape == 'bar': out.append(f'<rect x="{x+12}" y="{sy}" width="{bw-24}" height="16" rx="8" fill="none" stroke="{c}" stroke-width="4" filter="url(#glow)"/>')
        elif shape == 'ring': out.append(f'<circle cx="{x+bw/2}" cy="{sy+14}" r="16" fill="none" stroke="{c}" stroke-width="4" filter="url(#glow)"/>')
        else: out.append(f'<path d="M{x+bw/2-18} {sy+28} L{x+bw/2} {sy} L{x+bw/2+18} {sy+28} Z" fill="none" stroke="{c}" stroke-width="4" filter="url(#glow)"/>')
      x += bw + r.randint(0, 8)
    return ''.join(out)
  g.append(layer(620, 220, 420, '#2a0b45', .18, 90, 170))
  g.append(layer(650, 120, 300, '#1a0630', .32))
  g.append(f'<rect y="640" width="{W}" height="{H-640}" fill="url(#road)"/>')
  # เงาสะท้อนบนถนนเปียก
  g.append(''.join(f'<rect x="{r.uniform(0, W):.0f}" y="{r.uniform(655, 790):.0f}" width="{r.uniform(40, 160):.0f}" height="3" rx="1.5" fill="{r.choice(neon)}" opacity="{r.uniform(.25, .6):.2f}"/>' for _ in range(70)))
  g.append(f'<path d="M0 700 H{W}" stroke="#f472b6" stroke-width="3" opacity=".5" filter="url(#glow)"/>')
  return defs, ''.join(g)

# ---------------------------------------------------------------- ท้องฟ้าเหนือเมฆ
def above_clouds():
  r = random.Random(37)
  defs = grad('sky', [(0, '#3b82f6'), (.55, '#93c5fd'), (1, '#fde7c8')]) + \
    '<radialGradient id="sun" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fffbe6"/><stop offset=".35" stop-color="#fff1b8" stop-opacity=".9"/><stop offset="1" stop-color="#fff1b8" stop-opacity="0"/></radialGradient>'
  g = [f'<rect width="{W}" height="{H}" fill="url(#sky)"/>', '<circle cx="1180" cy="230" r="260" fill="url(#sun)"/><circle cx="1180" cy="230" r="70" fill="#fffdf0"/>']
  def cloud_band(y, col, shade, n, rmin, rmax):
    out = []; pts = []
    x = -80
    while x < W + 80:
      rr = r.randint(rmin, rmax); pts.append((x, y - r.randint(0, rmax // 2), rr)); x += rr * 1.1
    out.append(f'<rect x="0" y="{y}" width="{W}" height="{H-y}" fill="{col}"/>')
    for (cx, cy, rr) in pts: out.append(f'<circle cx="{cx:.0f}" cy="{cy+8:.0f}" r="{rr}" fill="{shade}"/>')
    for (cx, cy, rr) in pts: out.append(f'<circle cx="{cx:.0f}" cy="{cy:.0f}" r="{rr}" fill="{col}"/>')
    return ''.join(out)
  # เมฆเล็กลอยด้านบน
  for _ in range(5):
    cx, cy = r.uniform(80, 1500), r.uniform(80, 300)
    g.append(''.join(f'<ellipse cx="{cx+i*38:.0f}" cy="{cy - (14 if i % 2 else 0):.0f}" rx="{r.randint(40, 62)}" ry="{r.randint(22, 32)}" fill="#fff" opacity=".85"/>' for i in range(4)))
  g.append(cloud_band(470, '#e9f1ff', '#c7d8f5', 0, 60, 120))
  g.append(cloud_band(580, '#f7faff', '#d6e3f7', 0, 70, 140))
  g.append(cloud_band(690, '#ffffff', '#e2ebf8', 0, 80, 150))
  # นกไกล ๆ
  g.append(''.join(f'<path d="M{x} {y} q10 -10 20 0 q10 -10 20 0" stroke="#1e3a8a" stroke-width="3" fill="none" opacity=".55"/>' for x, y in ((420, 220), (470, 250), (380, 262))))
  return defs, ''.join(g)

# ---------------------------------------------------------------- ป่าหิ่งห้อย
def firefly_forest():
  r = random.Random(51)
  defs = grad('sky', [(0, '#03141a'), (.6, '#0b3b3a'), (1, '#145c4a')]) + \
    '<radialGradient id="ff" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fbffb0"/><stop offset=".3" stop-color="#e6ff6b" stop-opacity=".8"/><stop offset="1" stop-color="#d9ff4a" stop-opacity="0"/></radialGradient>'
  g = [f'<rect width="{W}" height="{H}" fill="url(#sky)"/>', stars(r, 50, 260, .6)]
  g.append('<circle cx="300" cy="170" r="54" fill="#f2f7d8" opacity=".9"/>')
  def trees(base, col, n, hmin, hmax):
    out = []
    for i in range(n):
      x = (i + r.uniform(-.3, .3)) * W / (n - 1); h = r.randint(hmin, hmax); w = h * r.uniform(.32, .42)
      tiers = 4
      for t in range(tiers):
        ty = base - h + t * h / tiers * .85; tw = w * (t + 1) / tiers
        out.append(f'<path d="M{x:.0f} {ty:.0f} L{x+tw:.0f} {ty + h/tiers*1.25:.0f} L{x-tw:.0f} {ty + h/tiers*1.25:.0f} Z" fill="{col}"/>')
      out.append(f'<rect x="{x-6:.0f}" y="{base-20}" width="12" height="40" fill="{col}"/>')
    return ''.join(out)
  g.append(trees(560, '#0d3a36', 15, 260, 380))
  g.append(trees(660, '#072724', 11, 300, 460))
  g.append(f'<path d="M0 680 Q400 640 800 690 T1600 670 V800 H0Z" fill="#041a17"/>')
  g.append(''.join(f'<circle cx="{r.uniform(0, W):.0f}" cy="{r.uniform(300, 760):.0f}" r="{r.uniform(10, 22):.0f}" fill="url(#ff)" opacity="{r.uniform(.55, 1):.2f}"/>' for _ in range(70)))
  return defs, ''.join(g)

SCENES = {'pb_night_library': night_library, 'pb_neon_city': neon_city, 'pb_above_clouds': above_clouds, 'pb_firefly_forest': firefly_forest}

async def main():
  os.makedirs(OUT, exist_ok=True)
  async with async_playwright() as p:
    b = await p.chromium.launch(); pg = await b.new_page(viewport={'width': W, 'height': H})
    for id_, fn in SCENES.items():
      defs, body = fn()
      svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}"><defs>{defs}</defs>{body}</svg>'
      await pg.set_content(f'<html><body style="margin:0">{svg}</body></html>')
      png = await pg.screenshot(clip={'x': 0, 'y': 0, 'width': W, 'height': H})
      im = Image.open(io.BytesIO(png)).convert('RGB')
      im.save(os.path.join(OUT, f'{id_}.webp'), 'WEBP', quality=76, method=6)
      im.resize((W // 2, H // 2), Image.LANCZOS).save(os.path.join(OUT, f'{id_}-sm.webp'), 'WEBP', quality=74, method=6)
      print(id_, os.path.getsize(os.path.join(OUT, f'{id_}.webp')) // 1024, 'KB', os.path.getsize(os.path.join(OUT, f'{id_}-sm.webp')) // 1024, 'KB')
    await b.close()
asyncio.run(main())
