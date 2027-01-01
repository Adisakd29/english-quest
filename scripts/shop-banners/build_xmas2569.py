"""
v1.35.0 แบนเนอร์ "Christmas Collection 2569" ใน Coin Shop — ภาพเวกเตอร์ออกแบบเอง (ไม่มีตัวอักษรในภาพ: ข้อความเป็น HTML ภาษาไทยทับด้านซ้าย)
  สไตล์ Premium Christmas Fantasy: ต้นคริสต์มาส · กล่องของขวัญ · หิมะ · ริบบิ้น · ไฟประดับ · ประกายทอง
    public/img/shop/xmas2569-banner.webp     1600×520 (แท็บเล็ต/เดสก์ท็อป)
    public/img/shop/xmas2569-banner-sm.webp   800×560 (มือถือ: ภาพหลักอยู่ขวาล่าง ข้อความอยู่บน)
  รัน: python3 scripts/shop-banners/build_xmas2569.py
"""
import asyncio, io, math, os, random
from PIL import Image
from playwright.async_api import async_playwright

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'img', 'shop')
COLS = ['#ff4d5e', '#ffd84a', '#4cc3ff', '#6bf08a', '#ff7be6']

def star_pts(cx, cy, R, r=None, n=5):
  r = r or R * .45
  return ' '.join(f'{cx + math.cos(-math.pi/2 + i*math.pi/n) * (R if i % 2 == 0 else r):.1f},{cy + math.sin(-math.pi/2 + i*math.pi/n) * (R if i % 2 == 0 else r):.1f}' for i in range(2*n))

def sparkle(x, y, s, c='#fff3b0', op=1):
  return f'<path d="M{x} {y-s} Q{x+s*.18} {y-s*.18} {x+s} {y} Q{x+s*.18} {y+s*.18} {x} {y+s} Q{x-s*.18} {y+s*.18} {x-s} {y} Q{x-s*.18} {y-s*.18} {x} {y-s}Z" fill="{c}" opacity="{op}"/>'

def flake(x, y, s, c='#ffffff', w=3, op=.9):
  out = []
  for i in range(6):
    a = i * math.pi / 3; ex, ey = x + math.cos(a)*s, y + math.sin(a)*s; mx, my = x + math.cos(a)*s*.6, y + math.sin(a)*s*.6
    out.append(f'M{x:.1f} {y:.1f}L{ex:.1f} {ey:.1f}M{mx:.1f} {my:.1f}L{mx+math.cos(a+.7)*s*.3:.1f} {my+math.sin(a+.7)*s*.3:.1f}M{mx:.1f} {my:.1f}L{mx+math.cos(a-.7)*s*.3:.1f} {my+math.sin(a-.7)*s*.3:.1f}')
  return f'<path d="{"".join(out)}" stroke="{c}" stroke-width="{w}" stroke-linecap="round" fill="none" opacity="{op}"/>'

def tree(cx, base, h, r):
  out = []; w = h * .44
  greens = ['#2a8a55', '#227a4a', '#1c6a40', '#165a36', '#124c2e']
  for t in range(5):
    ty = base - h + t * h * .17; tw = w * (t + 1.5) / 5.5
    out.append(f'<path d="M{cx:.0f} {ty:.0f} Q{cx+tw*.35:.0f} {ty+h*.15:.0f} {cx+tw:.0f} {ty+h*.25:.0f} Q{cx+tw*.5:.0f} {ty+h*.29:.0f} {cx:.0f} {ty+h*.27:.0f} Q{cx-tw*.5:.0f} {ty+h*.29:.0f} {cx-tw:.0f} {ty+h*.25:.0f} Q{cx-tw*.35:.0f} {ty+h*.15:.0f} {cx:.0f} {ty:.0f}Z" fill="{greens[t]}"/>')
    out.append(f'<path d="M{cx-tw*.95:.0f} {ty+h*.245:.0f} Q{cx-tw*.5:.0f} {ty+h*.2:.0f} {cx-tw*.2:.0f} {ty+h*.26:.0f} M{cx+tw*.95:.0f} {ty+h*.245:.0f} Q{cx+tw*.5:.0f} {ty+h*.2:.0f} {cx+tw*.2:.0f} {ty+h*.26:.0f}" stroke="#f4f8ff" stroke-width="{max(4, h*.012):.0f}" stroke-linecap="round" fill="none" opacity=".85"/>')
  out.append(f'<rect x="{cx-h*.045:.0f}" y="{base-6:.0f}" width="{h*.09:.0f}" height="{h*.08:.0f}" fill="#6a4426"/>')
  # ริบบิ้นทองพันต้น
  for k in range(4):
    y0 = base - h * .8 + k * h * .19; span = w * (k + 1.7) / 5.5
    out.append(f'<path d="M{cx-span:.0f} {y0+h*.06:.0f} Q{cx:.0f} {y0+h*.12:.0f} {cx+span:.0f} {y0:.0f}" stroke="#f2c64e" stroke-width="{h*.012:.1f}" fill="none" opacity=".9"/>')
  # ไฟ + ลูกบอล
  for k in range(5):
    y0 = base - h * .84 + k * h * .17; span = w * (k + 1.5) / 5.5 * .9
    n = 4 + k * 2
    for i in range(n + 1):
      t = i / n; x = cx - span + 2 * span * t; y = y0 + h * .2 - h * .03 * math.sin(t * math.pi) + r.uniform(-4, 4)
      c = COLS[(i + k) % 5]
      if (i + k) % 3 == 0:
        out.append(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{h*.022:.1f}" fill="{c}" stroke="#00000033" stroke-width="2"/><circle cx="{x-h*.007:.0f}" cy="{y-h*.008:.0f}" r="{h*.006:.1f}" fill="#fff" opacity=".85"/>')
      else:
        out.append(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{h*.03:.1f}" fill="{c}" opacity=".3"/><circle cx="{x:.0f}" cy="{y:.0f}" r="{h*.009:.1f}" fill="#fffbe6"/>')
  sy = base - h - h * .02; R = h * .075
  out.append(f'<circle cx="{cx}" cy="{sy:.0f}" r="{R*3.2:.0f}" fill="url(#glow)"/><polygon points="{star_pts(cx, sy, R)}" fill="url(#gold)" stroke="#a8740c" stroke-width="3"/>')
  return ''.join(out)

def gift(x, y, w, h, c, rib, shade):
  return (f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="6" fill="{c}"/><rect x="{x}" y="{y}" width="{w}" height="{h*.18:.0f}" rx="6" fill="{shade}" opacity=".35"/>'
          f'<rect x="{x+w/2-w*.07:.0f}" y="{y}" width="{w*.14:.0f}" height="{h}" fill="{rib}"/><rect x="{x}" y="{y+h*.42:.0f}" width="{w}" height="{h*.13:.0f}" fill="{rib}"/>'
          f'<path d="M{x+w/2:.0f} {y} q{-w*.32:.0f} {-h*.36:.0f} {-w*.36:.0f} {-h*.06:.0f} q{w*.06:.0f} {h*.16:.0f} {w*.36:.0f} {h*.06:.0f} q{w*.32:.0f} {-h*.36:.0f} {w*.36:.0f} {-h*.06:.0f} q{-w*.06:.0f} {h*.16:.0f} {-w*.36:.0f} {h*.06:.0f}" fill="{rib}" stroke="#00000022" stroke-width="2"/>'
          f'<circle cx="{x+w/2:.0f}" cy="{y}" r="{w*.07:.0f}" fill="{rib}"/>')

def scene(W, H, layout):
  r = random.Random(1225 + W)
  defs = ('<linearGradient id="sky" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0a1238"/><stop offset=".55" stop-color="#1b2f74"/><stop offset="1" stop-color="#3a1c5c"/></linearGradient>'
    '<radialGradient id="halo" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffd76a" stop-opacity=".55"/><stop offset=".5" stop-color="#ff9f43" stop-opacity=".18"/><stop offset="1" stop-color="#ff9f43" stop-opacity="0"/></radialGradient>'
    '<radialGradient id="glow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff2a8" stop-opacity=".95"/><stop offset="1" stop-color="#ffd54a" stop-opacity="0"/></radialGradient>'
    '<linearGradient id="gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff6c8"/><stop offset=".45" stop-color="#f6c444"/><stop offset="1" stop-color="#b07a12"/></linearGradient>'
    '<linearGradient id="snow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#cfdcf5"/></linearGradient>'
    '<linearGradient id="ribbon" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff5a6a"/><stop offset=".5" stop-color="#d6253a"/><stop offset="1" stop-color="#9a1428"/></linearGradient>'
    '<linearGradient id="shade" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#060a24" stop-opacity=".78"/><stop offset=".55" stop-color="#060a24" stop-opacity=".35"/><stop offset="1" stop-color="#060a24" stop-opacity="0"/></linearGradient>'
    '<linearGradient id="shadeV" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#060a24" stop-opacity=".82"/><stop offset=".55" stop-color="#060a24" stop-opacity=".25"/><stop offset="1" stop-color="#060a24" stop-opacity="0"/></linearGradient>')
  g = [f'<rect width="{W}" height="{H}" fill="url(#sky)"/>']
  g += [f'<circle cx="{r.uniform(0, W):.0f}" cy="{r.uniform(0, H*.7):.0f}" r="{r.choice([1, 1.4, 2, 2.6])}" fill="#fff" opacity="{r.uniform(.3, .9):.2f}"/>' for _ in range(int(W*H/5200))]
  if layout == 'wide':
    tx, tb, th = W * .78, H * .94, H * .72
  else:
    tx, tb, th = W * .7, H * .97, H * .64
  g.append(f'<ellipse cx="{tx:.0f}" cy="{tb-th*.5:.0f}" rx="{th*.9:.0f}" ry="{th*.75:.0f}" fill="url(#halo)"/>')
  # เนินหิมะ
  g.append(f'<path d="M0 {H*.84:.0f} Q{W*.3:.0f} {H*.76:.0f} {W*.55:.0f} {H*.84:.0f} T{W} {H*.8:.0f} V{H} H0Z" fill="#c9d8f2" opacity=".55"/>')
  g.append(tree(tx, tb, th, r))
  # ต้นเล็กข้าง ๆ
  g.append(f'<g opacity=".9">{tree(tx - th*.62, tb + 4, th*.48, r)}</g>')
  g.append(f'<path d="M0 {H*.9:.0f} Q{W*.25:.0f} {H*.84:.0f} {W*.5:.0f} {H*.9:.0f} T{W} {H*.88:.0f} V{H} H0Z" fill="url(#snow)"/>')
  # กองของขวัญ
  u = th / 400
  gifts = [(-150, 74, 60, '#d6253a', '#f2c64e', '#7a0f1e'), (-80, 92, 78, '#2f6fd6', '#ffffff', '#163a7a'), (16, 68, 56, '#f2c64e', '#d6253a', '#8a6410'),
           (84, 100, 84, '#2a8a55', '#f2c64e', '#124c2e'), (-30, 56, 42, '#ff7be6', '#ffffff', '#9a2a8a'), (150, 64, 50, '#9b5cff', '#f2c64e', '#4a1f8a')]
  for (dx, w, h, c, rib, sh) in gifts:
    g.append(gift(tx + dx*u, tb - h*u + 6, w*u, h*u, c, rib, sh))
  # ริบบิ้นแดงพาดแนวทแยง + โบว์
  if layout == 'wide':
    y0, y1 = H * .98, H * .62
    g.append(f'<path d="M{W*.36:.0f} {y0:.0f} C{W*.5:.0f} {H*.86:.0f} {W*.55:.0f} {H*.58:.0f} {W*.62:.0f} {H*.6:.0f} L{W*.62:.0f} {H*.68:.0f} C{W*.56:.0f} {H*.66:.0f} {W*.52:.0f} {H*.94:.0f} {W*.42:.0f} {H*1.02:.0f}Z" fill="url(#ribbon)" opacity=".95"/>')
    bx, by = W * .62, H * .64
  else:
    g.append(f'<path d="M{W*.02:.0f} {H*.98:.0f} C{W*.2:.0f} {H*.86:.0f} {W*.32:.0f} {H*.74:.0f} {W*.44:.0f} {H*.74:.0f} L{W*.44:.0f} {H*.81:.0f} C{W*.34:.0f} {H*.8:.0f} {W*.22:.0f} {H*.94:.0f} {W*.12:.0f} {H*1.02:.0f}Z" fill="url(#ribbon)" opacity=".95"/>')
    bx, by = W * .44, H * .775
  s = 1 if layout == 'wide' else .8
  g.append(f'<g transform="translate({bx:.0f} {by:.0f}) scale({s})"><path d="M0 0 C-40 -46 -92 -28 -78 4 C-66 30 -24 16 0 0Z" fill="url(#ribbon)" stroke="#7a0f1e" stroke-width="3"/><path d="M0 0 C40 -46 92 -28 78 4 C66 30 24 16 0 0Z" fill="url(#ribbon)" stroke="#7a0f1e" stroke-width="3"/>'
           '<path d="M-6 6 L-34 64 L-18 58 L-8 72Z M6 6 L34 64 L18 58 L8 72Z" fill="#b81c30"/><circle r="15" fill="#e0303f" stroke="#7a0f1e" stroke-width="3"/><path d="M-60 -6 Q-40 -20 -14 -4" stroke="#ff9aa6" stroke-width="4" fill="none" opacity=".7"/></g>')
  # พวงไฟด้านบน
  for row, (amp, y0) in enumerate(((H*.1, H*.04), )):
    seg = 5 if layout == 'wide' else 3
    for k in range(seg):
      x0, x1 = W * k / seg, W * (k + 1) / seg
      g.append(f'<path d="M{x0:.0f} {y0:.0f} Q{(x0+x1)/2:.0f} {y0+amp*2:.0f} {x1:.0f} {y0:.0f}" stroke="#1b2a22" stroke-width="3" fill="none"/>')
      for i in range(1, 8):
        t = i / 8; x = x0 + (x1 - x0) * t; y = y0 + amp * 2 * 2 * t * (1 - t)
        c = COLS[(i + k) % 5]
        g.append(f'<circle cx="{x:.0f}" cy="{y+9:.0f}" r="16" fill="{c}" opacity=".28"/><rect x="{x-4:.0f}" y="{y-2:.0f}" width="8" height="7" rx="2" fill="#2e3b33"/><ellipse cx="{x:.0f}" cy="{y+11:.0f}" rx="6" ry="9" fill="{c}"/><ellipse cx="{x-2:.0f}" cy="{y+8:.0f}" rx="1.6" ry="3" fill="#fff" opacity=".8"/>')
  # หิมะ + ประกายทอง
  g += [flake(r.uniform(0, W), r.uniform(H*.12, H*.85), r.uniform(6, 16), '#ffffff', r.choice([2, 2.6, 3.2]), r.uniform(.35, .85)) for _ in range(int(W/45))]
  g += [f'<circle cx="{r.uniform(0, W):.0f}" cy="{r.uniform(0, H):.0f}" r="{r.choice([2, 2.8, 3.6, 4.4])}" fill="#fff" opacity="{r.uniform(.5, .95):.2f}"/>' for _ in range(int(W/6))]
  g += [sparkle(tx + r.uniform(-th*.7, th*.7), tb - r.uniform(th*.1, th*1.05), r.uniform(6, 15), '#fff1a8', r.uniform(.6, 1)) for _ in range(22)]
  # เงาด้านข้อความ
  g.append(f'<rect width="{W}" height="{H}" fill="url(#{"shade" if layout == "wide" else "shadeV"})"/>')
  return defs, ''.join(g)

async def main():
  os.makedirs(OUT, exist_ok=True)
  async with async_playwright() as p:
    b = await p.chromium.launch()
    for name, W, H, layout in (('xmas2569-banner', 1600, 520, 'wide'), ('xmas2569-banner-sm', 800, 560, 'tall')):
      pg = await b.new_page(viewport={'width': W, 'height': H})
      defs, body = scene(W, H, layout)
      await pg.set_content(f'<html><body style="margin:0"><svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}"><defs>{defs}</defs>{body}</svg></body></html>')
      png = await pg.screenshot(clip={'x': 0, 'y': 0, 'width': W, 'height': H})
      Image.open(io.BytesIO(png)).convert('RGB').save(os.path.join(OUT, f'{name}.webp'), 'WEBP', quality=80, method=6)
      print(name, os.path.getsize(os.path.join(OUT, f'{name}.webp')) // 1024, 'KB')
      await pg.close()
    await b.close()
asyncio.run(main())
