"""
v1.32.0 พื้นหลังโปรไฟล์ — ภาพวาดเวกเตอร์ออกแบบเองทั้งหมด (ไม่ใช้ภาพ/ตัวละครของใคร · ไม่มีตัวอักษร/โลโก้)
  สร้าง SVG แบบสุ่มด้วย seed คงที่ → เรนเดอร์ด้วย Chromium (Playwright) → WebP สองขนาด
    public/img/profile-bg/<id>.webp     1600×800  (แท็บเล็ต/เดสก์ท็อป)
    public/img/profile-bg/<id>-sm.webp   800×400  (มือถือ)
  รัน: python3 scripts/profile-bgs/build.py [id ...]   (ไม่ระบุ = สร้างทุกภาพ)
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


# ---------------------------------------------------------------- v1.35.0 Christmas Village (หมู่บ้านคริสต์มาสยามค่ำ · หิมะตก)
def _xtree(cx, base, h, r, lights=True, star=True):
  """ต้นคริสต์มาส 4 ชั้น + พวงไฟ + ลูกบอล + ดาวทอง"""
  out = []
  w = h * .42
  for t in range(4):
    ty = base - h + t * h * .22; tw = w * (t + 1.4) / 4.4
    out.append(f'<path d="M{cx:.0f} {ty:.0f} Q{cx+tw*.3:.0f} {ty+h*.18:.0f} {cx+tw:.0f} {ty+h*.3:.0f} Q{cx:.0f} {ty+h*.34:.0f} {cx-tw:.0f} {ty+h*.3:.0f} Q{cx-tw*.3:.0f} {ty+h*.18:.0f} {cx:.0f} {ty:.0f} Z" fill="{["#1f6b43", "#1a5e3a", "#175433", "#134a2c"][t]}"/>')
    out.append(f'<path d="M{cx-tw*.9:.0f} {ty+h*.29:.0f} Q{cx:.0f} {ty+h*.36:.0f} {cx+tw*.9:.0f} {ty+h*.29:.0f}" stroke="#2f8a57" stroke-width="5" fill="none" opacity=".6"/>')
  out.append(f'<rect x="{cx-h*.04:.0f}" y="{base-8:.0f}" width="{h*.08:.0f}" height="{h*.1:.0f}" fill="#5a3a22"/>')
  cols = ['#ff4d5e', '#ffd84a', '#4cc3ff', '#6bf08a', '#ff7be6']
  if lights:
    for k in range(4):
      y0 = base - h * .78 + k * h * .2; span = w * (k + 1.6) / 4.4
      out.append(f'<path d="M{cx-span:.0f} {y0:.0f} Q{cx:.0f} {y0+h*.09:.0f} {cx+span:.0f} {y0-h*.02:.0f}" stroke="#ffe9a8" stroke-width="2.4" fill="none" opacity=".75"/>')
      for i in range(int(5 + k * 2)):
        t = i / (4 + k * 2); x = cx - span + 2 * span * t; y = y0 + (h * .09) * 4 * t * (1 - t) - h * .02 * t
        c = cols[(i + k) % 5]
        out.append(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{r*2.6:.0f}" fill="{c}" opacity=".28"/><circle cx="{x:.0f}" cy="{y:.0f}" r="{r:.1f}" fill="{c}"/>')
  if star:
    sx, sy, R = cx, base - h - 6, h * .07
    pts = ' '.join(f'{sx + math.cos(-math.pi/2 + i*math.pi/5) * (R if i % 2 == 0 else R*.45):.1f},{sy + math.sin(-math.pi/2 + i*math.pi/5) * (R if i % 2 == 0 else R*.45):.1f}' for i in range(10))
    out.append(f'<circle cx="{sx}" cy="{sy}" r="{R*2.6:.0f}" fill="url(#starglow)"/><polygon points="{pts}" fill="#ffd54a" stroke="#c48a10" stroke-width="2"/>')
  return ''.join(out)

def _house(x, base, w, h, wall, roof, r, lights=True):
  out = []
  rh = h * .55
  out.append(f'<rect x="{x}" y="{base-h}" width="{w}" height="{h}" fill="{wall}"/>')
  out.append(f'<path d="M{x-14} {base-h+4} L{x+w/2:.0f} {base-h-rh:.0f} L{x+w+14} {base-h+4} Z" fill="{roof}"/>')
  # หิมะบนหลังคา (ขอบหยัก)
  d = f'M{x-16} {base-h+6} L{x+w/2:.0f} {base-h-rh-6:.0f} L{x+w+16} {base-h+6}'
  for i in range(8, -1, -1):
    xx = x - 14 + (w + 28) * i / 8; d += f' Q{xx+6:.0f} {base-h+20+(i%2)*8:.0f} {xx:.0f} {base-h+8:.0f}'
  out.append(f'<path d="{d} Z" fill="#f4f8ff"/>')
  # หน้าต่างไฟอุ่น
  for i in range(2):
    wx = x + w * (.18 + i * .46); wy = base - h * .72
    out.append(f'<rect x="{wx-6:.0f}" y="{wy-6:.0f}" width="{w*.24+12:.0f}" height="{h*.3+12:.0f}" fill="url(#winglow)"/>')
    out.append(f'<rect x="{wx:.0f}" y="{wy:.0f}" width="{w*.24:.0f}" height="{h*.3:.0f}" rx="3" fill="#ffcf6b" stroke="#5a3a22" stroke-width="4"/><path d="M{wx+w*.12:.0f} {wy:.0f} V{wy+h*.3:.0f} M{wx:.0f} {wy+h*.15:.0f} H{wx+w*.24:.0f}" stroke="#5a3a22" stroke-width="3"/>')
  out.append(f'<rect x="{x+w*.4:.0f}" y="{base-h*.42:.0f}" width="{w*.2:.0f}" height="{h*.42:.0f}" rx="4" fill="#7a2f2f" stroke="#4a1f1f" stroke-width="3"/>')
  out.append(f'<circle cx="{x+w*.5:.0f}" cy="{base-h*.32:.0f}" r="{w*.07:.0f}" fill="none" stroke="#2f8a57" stroke-width="5"/>')
  if lights:
    cols = ['#ff4d5e', '#ffd84a', '#4cc3ff', '#6bf08a']
    for i in range(11):
      t = i / 10; xx = x - 10 + (w + 20) * t; yy = base - h + 12 + 6 * math.sin(t * math.pi)
      out.append(f'<circle cx="{xx:.0f}" cy="{yy:.0f}" r="9" fill="{cols[i%4]}" opacity=".3"/><circle cx="{xx:.0f}" cy="{yy:.0f}" r="3.6" fill="{cols[i%4]}"/>')
  return ''.join(out)

def _snowfall(r, n, y0=0, y1=H, op=.9):
  return ''.join(f'<circle cx="{r.uniform(0, W):.0f}" cy="{r.uniform(y0, y1):.0f}" r="{r.choice([1.6, 2.2, 3, 3.8, 5])}" fill="#fff" opacity="{r.uniform(.45, op):.2f}"/>' for _ in range(n))

def xmas_village():
  r = random.Random(2569)
  defs = grad('sky', [(0, '#0b1640'), (.55, '#1e3a7a'), (1, '#4a6fb5')]) + grad('hill1', [(0, '#e9f1ff'), (1, '#c9d9f2')]) + grad('hill2', [(0, '#ffffff'), (1, '#dbe6f7')]) + \
    '<radialGradient id="moonglow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff7d6" stop-opacity=".6"/><stop offset="1" stop-color="#fff7d6" stop-opacity="0"/></radialGradient>' + \
    '<radialGradient id="starglow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff2a8" stop-opacity=".9"/><stop offset="1" stop-color="#ffd54a" stop-opacity="0"/></radialGradient>' + \
    '<radialGradient id="winglow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffcf6b" stop-opacity=".7"/><stop offset="1" stop-color="#ffcf6b" stop-opacity="0"/></radialGradient>' + \
    '<radialGradient id="aur" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#7fffd4" stop-opacity=".22"/><stop offset="1" stop-color="#7fffd4" stop-opacity="0"/></radialGradient>'
  g = [f'<rect width="{W}" height="{H}" fill="url(#sky)"/>', stars(r, 110, 420, .85)]
  g.append('<ellipse cx="900" cy="170" rx="620" ry="120" fill="url(#aur)"/>')
  g.append('<circle cx="1360" cy="140" r="150" fill="url(#moonglow)"/><circle cx="1360" cy="140" r="54" fill="#fff6d4"/><circle cx="1342" cy="128" r="10" fill="#efe2b0" opacity=".6"/><circle cx="1374" cy="158" r="7" fill="#efe2b0" opacity=".6"/>')
  # ภูเขาไกลมีหิมะ
  g.append('<path d="M0 470 L180 330 L320 430 L520 300 L720 440 L900 340 L1100 450 L1300 320 L1600 460 V800 H0Z" fill="#2c4a86" opacity=".9"/>')
  g.append('<path d="M180 330 L215 360 L195 362 L232 392 L150 360 Z M520 300 L560 335 L530 338 L575 372 L480 340 Z M900 340 L935 372 L905 372 L945 400 L860 372 Z M1300 320 L1340 352 L1312 356 L1352 386 L1260 352 Z" fill="#e8f0ff" opacity=".85"/>')
  # ต้นสนไกล
  for i in range(26):
    x = i * 64 + r.uniform(-14, 14); h = r.uniform(70, 120); b = 500 + r.uniform(-10, 18)
    g.append(f'<path d="M{x:.0f} {b-h:.0f} L{x+h*.3:.0f} {b:.0f} L{x-h*.3:.0f} {b:.0f} Z" fill="#163a50"/><path d="M{x:.0f} {b-h:.0f} L{x+h*.12:.0f} {b-h*.6:.0f} L{x-h*.12:.0f} {b-h*.6:.0f} Z" fill="#e8f0ff" opacity=".8"/>')
  g.append('<path d="M0 520 Q300 470 620 520 T1250 505 T1600 520 V800 H0Z" fill="url(#hill1)"/>')
  # บ้าน (เน้นด้านขวา/กลาง — ด้านซ้ายมีชื่อผู้เล่นทับ)
  g.append(_house(560, 590, 150, 110, '#c9744a', '#7a2f2f', r))
  g.append(_house(1180, 600, 170, 120, '#e3c79a', '#2f5a8a', r))
  g.append(_house(1420, 610, 140, 104, '#b85c5c', '#3a6b4a', r))
  g.append(_house(240, 600, 130, 96, '#d9a066', '#6b3a7a', r, lights=False))
  g.append(_xtree(950, 640, 330, 4.2))
  # พวงไฟห้อยระหว่างบ้าน
  cols = ['#ff4d5e', '#ffd84a', '#4cc3ff', '#6bf08a', '#ff7be6']
  for (x0, y0, x1, y1) in ((710, 500, 860, 470), (1040, 470, 1180, 500)):
    g.append(f'<path d="M{x0} {y0} Q{(x0+x1)/2:.0f} {max(y0,y1)+46} {x1} {y1}" stroke="#2a2a35" stroke-width="2" fill="none"/>')
    for i in range(1, 9):
      t = i / 9; xx = x0 + (x1 - x0) * t; yy = (1-t)**2*y0 + 2*(1-t)*t*(max(y0,y1)+46) + t*t*y1
      g.append(f'<circle cx="{xx:.0f}" cy="{yy+5:.0f}" r="10" fill="{cols[i%5]}" opacity=".3"/><circle cx="{xx:.0f}" cy="{yy+5:.0f}" r="4" fill="{cols[i%5]}"/>')
  g.append('<path d="M0 640 Q420 600 820 650 T1600 630 V800 H0Z" fill="url(#hill2)"/>')
  # ของขวัญใต้ต้น
  for (x, w, h, c, rib) in ((860, 60, 46, '#d6343a', '#f2c64e'), (930, 48, 36, '#2f6fd6', '#ffffff'), (990, 66, 52, '#2f8a57', '#f2c64e'), (1050, 44, 32, '#f2c64e', '#d6343a')):
    y = 660 - h
    g.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="4" fill="{c}"/><rect x="{x+w/2-4:.0f}" y="{y}" width="8" height="{h}" fill="{rib}"/><rect x="{x}" y="{y+h/2-4:.0f}" width="{w}" height="8" fill="{rib}"/>')
    g.append(f'<path d="M{x+w/2:.0f} {y} q-16 -18 -20 -4 q4 8 20 4 q16 -18 20 -4 q-4 8 -20 4" fill="{rib}"/>')
  # ทางเดินมีไฟโคม
  for x in (420, 760, 1130, 1500):
    g.append(f'<rect x="{x-3}" y="610" width="6" height="70" fill="#2a2a35"/><circle cx="{x}" cy="606" r="34" fill="url(#winglow)"/><rect x="{x-9}" y="596" width="18" height="18" rx="3" fill="#ffd27a" stroke="#2a2a35" stroke-width="3"/>')
  g.append(_snowfall(r, 260))
  return defs, ''.join(g)

# ---------------------------------------------------------------- v1.35.0 Cozy Christmas (ห้องนั่งเล่นอบอุ่น: เตาผิง ต้นคริสต์มาส ของขวัญ)
def xmas_cozy():
  r = random.Random(1225)
  defs = grad('wall', [(0, '#5a2a2a'), (1, '#3a1a1c')]) + grad('floor', [(0, '#7a4a2a'), (1, '#4a2a16')]) + grad('night', [(0, '#13204a'), (1, '#2c4a86')]) + \
    '<radialGradient id="fire" cx=".5" cy=".7" r=".6"><stop offset="0" stop-color="#fff2a8"/><stop offset=".35" stop-color="#ffb23a"/><stop offset=".7" stop-color="#e5541c" stop-opacity=".85"/><stop offset="1" stop-color="#7a1a0a" stop-opacity="0"/></radialGradient>' + \
    '<radialGradient id="warm" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffb347" stop-opacity=".45"/><stop offset="1" stop-color="#ffb347" stop-opacity="0"/></radialGradient>' + \
    '<radialGradient id="starglow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff2a8" stop-opacity=".9"/><stop offset="1" stop-color="#ffd54a" stop-opacity="0"/></radialGradient>' + \
    '<pattern id="paper" width="80" height="80" patternUnits="userSpaceOnUse"><rect width="80" height="80" fill="none"/><path d="M40 10 l6 12 l-6 -4 l-6 4 z M40 50 l6 12 l-6 -4 l-6 4 z" fill="#e6c26a" opacity=".12"/><rect x="0" y="0" width="6" height="80" fill="#000" opacity=".08"/></pattern>'
  g = [f'<rect width="{W}" height="{H}" fill="url(#wall)"/>', f'<rect width="{W}" height="{H}" fill="url(#paper)"/>']
  # หน้าต่างหิมะ (กลาง)
  wx, wy, ww, wh = 560, 90, 300, 330
  g.append(f'<rect x="{wx-18}" y="{wy-18}" width="{ww+36}" height="{wh+36}" rx="10" fill="#3a2414"/><rect x="{wx}" y="{wy}" width="{ww}" height="{wh}" fill="url(#night)"/>')
  g.append(f'<clipPath id="wclip"><rect x="{wx}" y="{wy}" width="{ww}" height="{wh}"/></clipPath>')
  inner = _snowfall(r, 70, wy, wy + wh) + f'<path d="M{wx} {wy+wh-50} Q{wx+150} {wy+wh-90} {wx+ww} {wy+wh-55} V{wy+wh} H{wx}Z" fill="#eef4ff"/>'
  for i in range(5):
    x = wx + 30 + i * 62; h = 60 + (i % 2) * 24
    inner += f'<path d="M{x} {wy+wh-60-h} L{x+h*.3:.0f} {wy+wh-60} L{x-h*.3:.0f} {wy+wh-60} Z" fill="#1a3a4a"/>'
  g.append(f'<g clip-path="url(#wclip)">{inner}</g>')
  g.append(f'<path d="M{wx+ww/2} {wy} V{wy+wh} M{wx} {wy+wh/2} H{wx+ww}" stroke="#3a2414" stroke-width="12"/>')
  # พวงหรีดบนหน้าต่าง
  g.append(f'<circle cx="{wx+ww/2}" cy="{wy+wh/2}" r="46" fill="none" stroke="#1f6b43" stroke-width="20"/><circle cx="{wx+ww/2}" cy="{wy+wh/2}" r="46" fill="none" stroke="#2f8a57" stroke-width="8" stroke-dasharray="6 10"/>')
  for a in range(0, 360, 45):
    g.append(f'<circle cx="{wx+ww/2 + 46*math.cos(math.radians(a)):.0f}" cy="{wy+wh/2 + 46*math.sin(math.radians(a)):.0f}" r="6" fill="#d6343a"/>')
  g.append(f'<path d="M{wx+ww/2} {wy+wh/2+46} l-26 -12 l2 26 z M{wx+ww/2} {wy+wh/2+46} l26 -12 l-2 26 z" fill="#d6343a"/>')
  # พื้นไม้ + พรม
  g.append(f'<rect x="0" y="600" width="{W}" height="200" fill="url(#floor)"/>')
  g.append(''.join(f'<path d="M0 {600+i*34} H{W}" stroke="#3a2010" stroke-width="2" opacity=".5"/>' for i in range(1, 6)))
  g.append('<ellipse cx="960" cy="720" rx="520" ry="60" fill="#8a2a2e"/><ellipse cx="960" cy="720" rx="470" ry="44" fill="none" stroke="#e6c26a" stroke-width="5" stroke-dasharray="18 12"/>')
  # เตาผิงอิฐ (กลางขวา)
  fx, fw = 900, 380
  g.append(f'<circle cx="{fx+fw/2}" cy="520" r="360" fill="url(#warm)"/>')
  g.append(f'<rect x="{fx}" y="300" width="{fw}" height="300" fill="#8a3f2c"/>')
  g.append(''.join(f'<path d="M{fx} {300+i*24} H{fx+fw}" stroke="#5a2418" stroke-width="3"/>' for i in range(1, 13)))
  g.append(''.join(f'<path d="M{fx + (j*48 + (i%2)*24)} {300+i*24} v24" stroke="#5a2418" stroke-width="3"/>' for i in range(12) for j in range(8)))
  g.append(f'<rect x="{fx-30}" y="282" width="{fw+60}" height="28" rx="6" fill="#4a2a16"/>')
  g.append(f'<path d="M{fx+70} 600 V430 Q{fx+fw/2} 360 {fx+fw-70} 430 V600 Z" fill="#1a0e0a"/>')
  g.append(f'<ellipse cx="{fx+fw/2}" cy="540" rx="110" ry="90" fill="url(#fire)"/>')
  g.append(f'<path d="M{fx+fw/2-60} 590 Q{fx+fw/2-70} 520 {fx+fw/2-30} 480 Q{fx+fw/2-28} 530 {fx+fw/2} 500 Q{fx+fw/2+10} 450 {fx+fw/2+40} 470 Q{fx+fw/2+70} 520 {fx+fw/2+56} 590 Z" fill="#ffb23a"/>')
  g.append(f'<path d="M{fx+fw/2-30} 590 Q{fx+fw/2-30} 540 {fx+fw/2-6} 520 Q{fx+fw/2+4} 550 {fx+fw/2+20} 530 Q{fx+fw/2+34} 560 {fx+fw/2+28} 590 Z" fill="#fff2a8"/>')
  g.append(f'<rect x="{fx+fw/2-80}" y="584" width="160" height="16" rx="8" fill="#5a3a22"/>')
  # พวงสนบนหิ้ง + ถุงเท้า
  d = f'M{fx-30} 290'
  for i in range(1, 13): d += f' Q{fx-30 + (fw+60)*(i-.5)/12:.0f} {316 + (i%2)*6} {fx-30 + (fw+60)*i/12:.0f} 292'
  g.append(f'<path d="{d}" stroke="#1f6b43" stroke-width="16" fill="none" stroke-linecap="round"/>')
  cols = ['#ff4d5e', '#ffd84a', '#4cc3ff', '#6bf08a', '#ff7be6']
  for i in range(14):
    x = fx - 20 + (fw + 40) * i / 13; y = 304 + (i % 2) * 6
    g.append(f'<circle cx="{x:.0f}" cy="{y}" r="10" fill="{cols[i%5]}" opacity=".3"/><circle cx="{x:.0f}" cy="{y}" r="4" fill="{cols[i%5]}"/>')
  for i, c in enumerate(('#d6343a', '#2f8a57', '#2f6fd6')):
    x = fx + 70 + i * 110
    g.append(f'<path d="M{x} 312 h42 v58 q0 26 -26 26 h-34 q-12 0 -12 -12 q0 -14 14 -14 h16 Z" fill="{c}"/><rect x="{x-2}" y="306" width="46" height="18" rx="6" fill="#fbf7ee"/>')
  # ต้นคริสต์มาส (ขวา) + ของขวัญ
  g.append(_xtree(1440, 640, 420, 5))
  gifts = ((1310, 70, 54, '#d6343a', '#f2c64e'), (1386, 56, 42, '#f2c64e', '#2f8a57'), (1452, 76, 60, '#2f6fd6', '#ffffff'), (1536, 58, 44, '#2f8a57', '#d6343a'), (1240, 50, 36, '#ff7be6', '#ffffff'))
  for (x, w, h, c, rib) in gifts:
    y = 660 - h
    g.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="5" fill="{c}"/><rect x="{x+w/2-5:.0f}" y="{y}" width="10" height="{h}" fill="{rib}"/><rect x="{x}" y="{y+h/2-5:.0f}" width="{w}" height="10" fill="{rib}"/>')
    g.append(f'<path d="M{x+w/2:.0f} {y} q-18 -20 -22 -4 q4 9 22 4 q18 -20 22 -4 q-4 9 -22 4" fill="{rib}"/>')
  # เก้าอี้นวม + แก้วโกโก้ (ซ้ายกลาง เบา ๆ)
  g.append('<path d="M330 640 V500 Q330 450 380 450 H500 Q550 450 550 500 V640 Z" fill="#2f5a4a"/><rect x="300" y="540" width="60" height="110" rx="24" fill="#24483b"/><rect x="520" y="540" width="60" height="110" rx="24" fill="#24483b"/><rect x="350" y="560" width="180" height="50" rx="16" fill="#3a6b58"/>')
  g.append('<path d="M330 590 h220" stroke="#e6c26a" stroke-width="3" opacity=".5"/>')
  g.append('<rect x="620" y="600" width="120" height="14" rx="6" fill="#4a2a16"/><rect x="664" y="572" width="30" height="30" rx="5" fill="#fbf7ee"/><path d="M694 580 q14 0 14 10 q0 10 -14 10" stroke="#fbf7ee" stroke-width="5" fill="none"/><path d="M672 566 q-6 -12 4 -20 M684 566 q-6 -12 4 -20" stroke="#ffffff" stroke-width="3" fill="none" opacity=".5"/>')
  return defs, ''.join(g)

SCENES = {'pb_night_library': night_library, 'pb_neon_city': neon_city, 'pb_above_clouds': above_clouds, 'pb_firefly_forest': firefly_forest,
          'pb_xc69_village': xmas_village, 'pb_xc69_cozy': xmas_cozy}

async def main():
  os.makedirs(OUT, exist_ok=True)
  async with async_playwright() as p:
    b = await p.chromium.launch(); pg = await b.new_page(viewport={'width': W, 'height': H})
    import sys
    only = [a for a in sys.argv[1:] if a in SCENES]   # ระบุ id เพื่อสร้างเฉพาะภาพใหม่ (ไม่เข้ารหัสภาพเดิมซ้ำ)
    for id_, fn in SCENES.items():
      if only and id_ not in only:
        continue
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
