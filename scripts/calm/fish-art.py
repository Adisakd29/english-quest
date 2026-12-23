#!/usr/bin/env python3
"""v1.41.1 จุดพักใจ — ภาพประกอบปลา (วาดเองทั้งหมด · ไม่ใช้ภาพถ่ายที่มีลิขสิทธิ์)
สร้าง public/assets/fish/<id>.svg จาก config/calmFish.js (id ตรงกัน)
รูปทรง/สี/ลวดลายตามลักษณะจริงของแต่ละชนิด: ปลานิล (ลายพาดขวาง ครีบหลังยาว หางลาย) · ปลาไน (เกล็ดใหญ่ หนวด) ·
ปลาดุก (ตัวยาว หัวแบน หนวด 4 คู่ ไม่มีเกล็ด) · ปลาช่อน (ตัวกลมยาว ลายบั้ง หัวคล้ายงู) · ปลาทอง (ตัวกลม หางพลิ้ว 2 แฉก) ·
ปลาเทราต์สายรุ้ง (จุดดำ แถบชมพู ครีบไขมัน) · ปลาแซลมอน (เงิน หลังเขียวอมฟ้า จุดกากบาท หางเว้า) · ปลาโค่ย (ขาวแต้มแดง) ·
ปลาโค่ยทองคำ (ทองเมทัลลิก) · รองเท้าเก่า
รันใหม่: python3 scripts/calm/fish-art.py
"""
import os

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'assets', 'fish')
W, H = 320, 200


def svg(body, defs=''):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}">'
            f'<defs>{defs}</defs>{body}</svg>\n')


def grad(id_, stops, x1=0, y1=0, x2=0, y2=1):
    s = ''.join(f'<stop offset="{o}" stop-color="{c}"{f" stop-opacity=\"{a}\"" if a is not None else ""}/>' for o, c, a in
                [(t + (None,))[:3] for t in stops])
    return f'<linearGradient id="{id_}" x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}">{s}</linearGradient>'


def scales(id_, r=7, color='#000', op=0.18, sw=1.1):
    """ลายเกล็ด (เส้นโค้งเรียงสลับ) ใช้ fill="url(#id)" ทับตัวปลาแล้ว clip ด้วยรูปตัว"""
    w, h = r * 2, r * 1.5
    return (f'<pattern id="{id_}" width="{w}" height="{h * 2}" patternUnits="userSpaceOnUse">'
            f'<path d="M0 {h} A{r} {r} 0 0 0 {w} {h} M{-r} {h * 2} A{r} {r} 0 0 0 {r} {h * 2} M{r} {h * 2} A{r} {r} 0 0 0 {r + w} {h * 2}'
            f' M{-r} 0 A{r} {r} 0 0 0 {r} 0 M{r} 0 A{r} {r} 0 0 0 {r + w} 0" fill="none" stroke="{color}" stroke-opacity="{op}" stroke-width="{sw}"/></pattern>')


def eye(cx, cy, r=7, iris='#E8C36A'):
    return (f'<circle cx="{cx}" cy="{cy}" r="{r + 1.2}" fill="#1B1B1B" opacity=".25"/>'
            f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{iris}"/><circle cx="{cx + r * .12}" cy="{cy}" r="{r * .62}" fill="#111"/>'
            f'<circle cx="{cx + r * .38}" cy="{cy - r * .38}" r="{r * .24}" fill="#fff"/>')


def fin(d, fill, op=0.9, rays=None, ray_color='#000', ray_op=0.2):
    out = f'<path d="{d}" fill="{fill}" opacity="{op}" stroke="#000" stroke-opacity=".18" stroke-width="1"/>'
    if rays:
        out += ''.join(f'<path d="{r}" stroke="{ray_color}" stroke-opacity="{ray_op}" stroke-width="1" fill="none"/>' for r in rays)
    return out


def rays_between(p0, p1, q0, q1, n):
    """เส้นก้านครีบ n เส้น จากโคน (p0→p1) ไปปลาย (q0→q1)"""
    out = []
    for i in range(n):
        t = (i + .5) / n
        a = (p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t)
        b = (q0[0] + (q1[0] - q0[0]) * t, q0[1] + (q1[1] - q0[1]) * t)
        out.append(f'M{a[0]:.1f} {a[1]:.1f} L{b[0]:.1f} {b[1]:.1f}')
    return out


def shadow():
    return '<ellipse cx="160" cy="184" rx="118" ry="8" fill="#0B1D33" opacity=".14"/>'


def body_layers(fid, path, g, scale_pat=None, shine=True, extra_clip=''):
    """ตัวปลา: สีไล่ระดับ + เกล็ด + ไฮไลต์ + ลวดลายเฉพาะ (clip ในตัว)"""
    out = f'<clipPath id="{fid}c"><path d="{path}"/></clipPath>'
    out += f'<path d="{path}" fill="url(#{g})"/>'
    out += f'<g clip-path="url(#{fid}c)">{extra_clip}'
    if scale_pat:
        out += f'<rect width="{W}" height="{H}" fill="url(#{scale_pat})"/>'
    if shine:
        out += f'<ellipse cx="170" cy="70" rx="95" ry="16" fill="#fff" opacity=".18"/>'
    out += '</g>'
    out += f'<path d="{path}" fill="none" stroke="#000" stroke-opacity=".28" stroke-width="1.6"/>'
    return out


FISH = {}

# ---------- ปลานิล (Nile tilapia) ----------
P = 'M52 102 C64 64 112 44 170 44 C222 44 258 66 272 92 C276 100 276 106 272 112 C258 140 222 160 168 160 C112 160 64 140 52 102 Z'
FISH['tilapia'] = svg(
    shadow()
    + fin('M50 102 L14 64 C10 88 10 116 14 140 Z', '#B9787A', .95, rays_between((50, 96), (50, 108), (14, 66), (14, 138), 8))
    + ''.join(f'<path d="M{x} 70 L{x - 4} 134" stroke="#5E3B3C" stroke-opacity=".35" stroke-width="2"/>' for x in (20, 28, 36))
    + fin('M84 58 C112 28 178 24 228 44 C222 52 210 50 200 52 C160 46 120 50 96 62 Z', '#76857F', .95,
          rays_between((96, 60), (220, 50), (92, 40), (224, 38), 14))
    + fin('M108 154 C126 172 160 178 186 166 C170 160 140 156 116 150 Z', '#7F8C87', .9)
    + body_layers('tl', P, 'tlg', 'tls', extra_clip=''.join(
        f'<path d="M{x} 40 C{x - 6} 90 {x + 4} 120 {x - 2} 170" stroke="#3E4A46" stroke-width="10" stroke-opacity=".22" fill="none"/>'
        for x in (96, 124, 152, 180, 208)))
    + fin('M202 112 C186 116 176 130 180 144 C194 136 204 126 206 114 Z', '#9AA5A0', .85, rays_between((202, 114), (206, 114), (180, 142), (186, 140), 4))
    + '<path d="M232 66 C244 86 244 120 230 142" stroke="#2E3734" stroke-opacity=".35" stroke-width="2" fill="none"/>'
    + '<path d="M266 100 C272 102 276 104 276 108 C272 110 268 110 264 108" fill="#8E9A95" stroke="#3E4A46" stroke-opacity=".4"/>'
    + eye(246, 86, 8),
    grad('tlg', [(0, '#5F6F69'), (.45, '#97A59F'), (.8, '#C9D1CC'), (1, '#E2E6E2')]) + scales('tls', 6, '#203029', .2))

# ---------- ปลาไน (Common carp) ----------
P = 'M50 100 C60 70 104 50 166 48 C222 46 262 66 280 92 C284 98 284 104 280 110 C262 136 222 152 166 152 C104 150 60 130 50 100 Z'
FISH['carp'] = svg(
    shadow()
    + fin('M52 100 C34 82 20 62 10 50 C22 80 22 120 10 150 C20 138 34 118 52 100 Z', '#B8893F', .95, rays_between((52, 96), (52, 104), (12, 54), (12, 146), 9))
    + fin('M96 54 C116 30 160 24 206 36 C200 44 190 46 180 48 C150 46 122 48 104 58 Z', '#A9803B', .95, rays_between((104, 56), (196, 46), (102, 36), (200, 36), 11))
    + fin('M98 146 C104 160 118 168 134 164 C126 156 114 150 104 144 Z', '#B98A42', .9)
    + fin('M150 150 C158 166 174 172 188 166 C180 160 168 154 156 150 Z', '#B98A42', .9)
    + body_layers('cp', P, 'cpg', 'cps')
    + fin('M216 108 C204 114 196 128 200 140 C210 132 218 120 220 110 Z', '#C79A4D', .85, rays_between((216, 110), (220, 110), (200, 138), (205, 136), 4))
    + '<path d="M240 64 C252 84 252 118 238 140" stroke="#5C4317" stroke-opacity=".35" stroke-width="2" fill="none"/>'
    + '<path d="M276 106 C282 114 286 124 284 132 M272 110 C274 116 276 122 274 128" stroke="#7A5A22" stroke-width="2" fill="none" stroke-linecap="round"/>'
    + '<path d="M70 100 C130 92 200 92 262 96" stroke="#5C4317" stroke-opacity=".25" stroke-width="1.5" fill="none"/>'
    + '<path d="M281 103 C287 104 289 108 285 111 C282 112 279 110 278 108" fill="none" stroke="#000" stroke-opacity=".35" stroke-width="1.6" stroke-linecap="round"/>'
    + eye(256, 86, 7, '#D9A84A'),
    grad('cpg', [(0, '#6B5323'), (.35, '#B48A3E'), (.7, '#D9B76A'), (1, '#EED9A2')]) + scales('cps', 9, '#3B2A0B', .35, 1.4))

# ---------- ปลาดุก (Walking catfish) ----------
P = 'M40 104 C44 92 70 82 120 80 C180 78 236 76 268 86 C284 92 290 102 286 110 C280 122 256 126 230 126 C180 128 120 128 80 126 C56 124 40 116 40 104 Z'
FISH['catfish'] = svg(
    shadow()
    + fin('M44 104 C32 90 18 84 10 86 C8 98 8 110 10 122 C18 124 32 118 44 104 Z', '#4E4A42', .95, rays_between((44, 100), (44, 108), (11, 88), (11, 120), 6))
    + fin('M64 84 C100 64 200 64 236 76 L236 80 C200 76 110 78 66 88 Z', '#5A564C', .95, rays_between((70, 86), (232, 78), (70, 74), (232, 70), 26))
    + fin('M60 124 C100 140 180 140 218 128 L216 124 C180 130 110 130 62 120 Z', '#5A564C', .95, rays_between((64, 122), (214, 126), (64, 132), (214, 134), 22))
    + body_layers('cf', P, 'cfg', None, extra_clip='<ellipse cx="150" cy="120" rx="120" ry="10" fill="#C9C2AE" opacity=".35"/>'
                  + ''.join(f'<circle cx="{x}" cy="{y}" r="2.2" fill="#E8E1CC" opacity=".35"/>' for x, y in
                            ((100, 96), (120, 90), (140, 98), (160, 92), (180, 100), (200, 94), (220, 100), (130, 106), (170, 108))))
    + fin('M246 112 C238 118 232 128 236 136 C244 130 250 122 250 114 Z', '#6B665B', .9)
    + '<path d="M286 104 C300 98 312 96 316 104 M284 110 C300 116 310 124 312 132 M282 98 C296 84 306 78 312 80 M278 114 C288 128 292 140 290 148"'
      ' stroke="#3A362F" stroke-width="2.4" fill="none" stroke-linecap="round"/>'
    + '<path d="M256 84 C262 96 262 112 254 122" stroke="#26231E" stroke-opacity=".35" stroke-width="2" fill="none"/>'
    + eye(270, 92, 4.5, '#C9B57A'),
    grad('cfg', [(0, '#2F2C27'), (.5, '#5E594E'), (.85, '#9C9583'), (1, '#CFC8B3')]))

# ---------- ปลาช่อน (Striped snakehead) ----------
P = 'M44 104 C46 88 76 80 130 78 C190 76 244 78 272 88 C288 94 294 104 290 112 C284 124 258 130 226 130 C176 132 116 130 78 126 C56 124 42 116 44 104 Z'
chev = ''.join(f'<path d="M{x} 78 L{x - 12} 102 L{x} 128" stroke="#20261A" stroke-width="7" stroke-opacity=".38" fill="none" stroke-linejoin="round"/>'
               for x in (92, 118, 144, 170, 196, 222))
FISH['snakehead'] = svg(
    shadow()
    + fin('M48 104 C32 86 18 80 10 84 C6 98 6 112 10 124 C18 128 32 122 48 104 Z', '#4A5539', .95, rays_between((48, 100), (48, 108), (11, 86), (11, 122), 7))
    + fin('M70 84 C110 66 210 66 246 80 L244 84 C210 80 116 80 72 90 Z', '#56613F', .95, rays_between((74, 88), (240, 82), (74, 76), (240, 72), 26))
    + fin('M70 122 C110 138 190 138 222 128 L220 124 C190 130 120 130 72 118 Z', '#56613F', .95, rays_between((74, 120), (218, 126), (74, 132), (218, 134), 20))
    + body_layers('sh', P, 'shg', 'shs', extra_clip=chev + '<ellipse cx="160" cy="124" rx="130" ry="9" fill="#E7E2C8" opacity=".45"/>')
    + fin('M236 112 C226 118 220 128 224 136 C232 130 240 122 240 114 Z', '#6E7A52', .9)
    + '<path d="M262 84 C268 96 268 114 260 124" stroke="#1D2216" stroke-opacity=".35" stroke-width="2" fill="none"/>'
    + '<path d="M290 106 L276 110" stroke="#1D2216" stroke-opacity=".45" stroke-width="1.6"/>'
    + eye(276, 94, 5, '#D8B85E'),
    grad('shg', [(0, '#2E3524'), (.4, '#5F6B45'), (.78, '#9DA57E'), (1, '#DAD8BC')]) + scales('shs', 5, '#10140B', .22))

# ---------- ปลาทอง (Goldfish · fantail) ----------
P = 'M96 100 C98 66 132 48 172 50 C216 52 248 74 252 100 C248 128 216 148 172 150 C132 152 98 134 96 100 Z'
FISH['goldfish'] = svg(
    shadow()
    + fin('M100 96 C70 70 40 48 14 44 C24 64 40 80 56 92 C36 92 22 102 14 118 C40 118 66 112 84 104 C64 122 46 140 34 162 C66 152 90 128 102 108 Z',
          'url(#gfT)', .92, [f'M100 100 L{x} {y}' for x, y in ((20, 48), (36, 70), (24, 108), (44, 150), (60, 140))], '#B4440F', .25)
    + fin('M140 54 C152 30 184 24 210 34 C200 40 190 46 182 52 Z', '#F3A050', .9, rays_between((146, 52), (186, 50), (150, 34), (204, 32), 6))
    + fin('M150 146 C150 164 162 176 176 176 C174 164 168 154 162 146 Z', '#F3A050', .85)
    + body_layers('gf', P, 'gfg', 'gfs')
    + fin('M200 112 C190 120 186 134 192 142 C200 134 206 124 206 114 Z', '#F7B064', .85)
    + '<path d="M222 70 C234 88 234 116 220 134" stroke="#8C3A08" stroke-opacity=".35" stroke-width="2" fill="none"/>'
    + '<path d="M250 102 C254 104 256 106 254 108" stroke="#8C3A08" stroke-opacity=".5" stroke-width="1.6" fill="none"/>'
    + eye(232, 88, 8, '#F7D78C'),
    grad('gfg', [(0, '#D0560E'), (.45, '#F28A2E'), (.8, '#FBB85A'), (1, '#FDE3B0')]) + scales('gfs', 7, '#8A3305', .3)
    + grad('gfT', [(0, '#F9A54A', .95), (1, '#FCD9A6', .6)], 1, 0, 0, 0))

# ---------- ปลาเทราต์สายรุ้ง (Rainbow trout) ----------
P = 'M50 102 C64 80 110 66 170 66 C226 66 264 80 282 96 C286 100 286 106 282 110 C264 126 226 138 170 138 C110 138 64 124 50 102 Z'
spots = ''.join(f'<circle cx="{x}" cy="{y}" r="2.2" fill="#1E2420" opacity=".75"/>' for x, y in
                ((80, 92), (96, 84), (112, 94), (126, 80), (140, 90), (156, 78), (170, 88), (186, 76), (200, 86), (216, 78), (230, 86),
                 (104, 108), (134, 112), (164, 106), (194, 110), (148, 72), (210, 96), (88, 104), (244, 80), (120, 72)))
FISH['trout'] = svg(
    shadow()
    + fin('M52 102 C36 86 22 74 10 70 C16 90 16 114 10 134 C22 130 36 118 52 102 Z', '#7E8A62', .95,
          rays_between((52, 98), (52, 106), (12, 74), (12, 130), 8)) + ''.join(f'<circle cx="{x}" cy="{y}" r="1.8" fill="#1E2420" opacity=".7"/>' for x, y in ((26, 86), (22, 104), (30, 118), (38, 96)))
    + fin('M128 68 C136 46 160 40 180 46 C176 54 172 62 170 68 Z', '#7F8B63', .95, rays_between((132, 66), (170, 66), (136, 50), (176, 48), 7))
    + fin('M82 74 C84 64 92 62 98 66 C94 70 90 72 86 76 Z', '#7F8B63', .9)
    + fin('M112 134 C114 148 126 156 138 152 C132 146 126 140 120 134 Z', '#C9A39A', .9)
    + body_layers('tr', P, 'trg', 'trs', extra_clip='<path d="M40 100 C120 94 220 94 290 98 L290 112 C220 112 120 114 40 112 Z" fill="#E77F8B" opacity=".55"/>' + spots)
    + fin('M222 112 C210 118 204 130 208 140 C218 132 224 122 226 114 Z', '#D8B1A6', .85)
    + '<path d="M246 78 C258 92 256 118 242 130" stroke="#3B3A2A" stroke-opacity=".35" stroke-width="2" fill="none"/>'
    + '<path d="M244 88 C254 96 254 112 246 120" fill="#E47F8A" opacity=".45"/>'
    + eye(262, 92, 6, '#E6CC8A'),
    grad('trg', [(0, '#4D5B3A'), (.35, '#8E9A6E'), (.62, '#D7D9CB'), (1, '#F5F4EE')]) + scales('trs', 4, '#2B3422', .16, .8))

# ---------- ปลาแซลมอน (Atlantic salmon) ----------
P = 'M54 102 C70 78 118 66 176 66 C232 66 268 82 284 98 C288 102 288 106 284 110 C268 126 232 138 176 138 C118 138 70 126 54 102 Z'
xs = ''.join(f'<path d="M{x - 3} {y - 3} L{x + 3} {y + 3} M{x + 3} {y - 3} L{x - 3} {y + 3}" stroke="#14202A" stroke-width="1.8" opacity=".7"/>' for x, y in
             ((176, 76), (192, 82), (206, 74), (222, 82), (236, 76), (160, 82), (214, 92), (198, 94), (246, 88)))
FISH['salmon'] = svg(
    shadow()
    + fin('M56 102 C40 84 26 70 10 62 C20 84 22 96 16 102 C22 108 20 120 10 142 C26 134 40 120 56 102 Z', '#5D7488', .95,
          rays_between((56, 98), (56, 106), (12, 66), (12, 138), 9))
    + fin('M132 68 C140 46 164 40 184 46 C180 54 176 62 174 68 Z', '#5B7186', .95, rays_between((136, 66), (174, 66), (140, 50), (180, 48), 7))
    + fin('M86 74 C88 64 96 62 102 66 C98 70 94 72 90 76 Z', '#5B7186', .9)
    + fin('M114 134 C116 148 128 156 140 152 C134 146 128 140 122 134 Z', '#AEB9C1', .9)
    + body_layers('sa', P, 'sag', 'sas', extra_clip=xs + '<path d="M50 98 C130 94 220 94 290 100" stroke="#fff" stroke-width="3" opacity=".35" fill="none"/>')
    + fin('M224 112 C212 118 206 130 210 140 C220 132 226 122 228 114 Z', '#C4CDD3', .85)
    + '<path d="M250 78 C262 92 260 118 246 130" stroke="#24313B" stroke-opacity=".35" stroke-width="2" fill="none"/>'
    + '<path d="M284 104 C278 108 272 110 266 110" stroke="#24313B" stroke-opacity=".45" stroke-width="1.6" fill="none"/>'
    + eye(266, 92, 6, '#D9DFE4'),
    grad('sag', [(0, '#2F5068'), (.32, '#6F93A8'), (.6, '#D3DCE2'), (1, '#F7F9FA')]) + scales('sas', 4, '#1D2F3B', .14, .8))

# ---------- ปลาโค่ย (Kohaku koi) ----------
P = 'M50 100 C60 70 104 50 166 48 C222 46 262 66 280 92 C284 98 284 104 280 110 C262 136 222 152 166 152 C104 150 60 130 50 100 Z'
FISH['koi'] = svg(
    shadow()
    + fin('M52 100 C34 82 20 62 8 48 C20 80 20 120 8 152 C20 138 34 118 52 100 Z', '#F4EEE6', .95, rays_between((52, 96), (52, 104), (10, 52), (10, 148), 9), '#9C8F80', .25)
    + fin('M96 54 C116 30 160 24 206 36 C200 44 190 46 180 48 C150 46 122 48 104 58 Z', '#F1E9DF', .95, rays_between((104, 56), (196, 46), (102, 36), (200, 36), 11), '#9C8F80', .25)
    + fin('M98 146 C104 162 118 172 136 168 C128 158 114 150 104 144 Z', '#F4EEE6', .92)
    + body_layers('ko', P, 'kog', 'kos', extra_clip=
                  '<path d="M150 44 C186 40 224 50 246 68 C236 84 214 90 196 84 C180 96 158 96 146 84 C130 90 116 80 120 66 C126 54 136 46 150 44 Z" fill="#D8342A"/>'
                  '<path d="M92 66 C104 60 118 64 120 76 C118 90 100 96 90 88 C82 82 84 72 92 66 Z" fill="#D8342A"/>'
                  '<path d="M180 110 C196 104 214 110 216 122 C206 134 186 134 178 124 C174 118 176 112 180 110 Z" fill="#D8342A" opacity=".9"/>')
    + fin('M216 108 C204 114 196 128 200 140 C210 132 218 120 220 110 Z', '#F7F2EC', .9)
    + '<path d="M240 64 C252 84 252 118 238 140" stroke="#6E5C4E" stroke-opacity=".3" stroke-width="2" fill="none"/>'
    + '<path d="M276 106 C282 114 286 124 284 132 M272 110 C274 116 276 122 274 128" stroke="#A08C7A" stroke-width="2" fill="none" stroke-linecap="round"/>'
    + '<path d="M281 103 C287 104 289 108 285 111 C282 112 279 110 278 108" fill="none" stroke="#000" stroke-opacity=".35" stroke-width="1.6" stroke-linecap="round"/>'
    + eye(256, 86, 7, '#3B3B3B'),
    grad('kog', [(0, '#ECE4DA'), (.5, '#FAF7F2'), (1, '#FFFFFF')]) + scales('kos', 9, '#6B5A4A', .16, 1.2))

# ---------- ปลาโค่ยทองคำ (Yamabuki ogon) ----------
sparkle = ''.join(f'<path d="M{x} {y - s} L{x + s * .3} {y - s * .3} L{x + s} {y} L{x + s * .3} {y + s * .3} L{x} {y + s} L{x - s * .3} {y + s * .3} L{x - s} {y} L{x - s * .3} {y - s * .3} Z" fill="#FFF6C8"/>'
                  for x, y, s in ((300, 40, 9), (40, 36, 7), (290, 160, 6), (120, 22, 5)))
FISH['golden_koi'] = svg(
    '<circle cx="160" cy="100" r="96" fill="url(#gkH)"/>' + shadow()
    + fin('M52 100 C34 82 20 62 8 48 C20 80 20 120 8 152 C20 138 34 118 52 100 Z', 'url(#gkF)', .95, rays_between((52, 96), (52, 104), (10, 52), (10, 148), 9), '#7A5300', .3)
    + fin('M96 54 C116 30 160 24 206 36 C200 44 190 46 180 48 C150 46 122 48 104 58 Z', 'url(#gkF)', .95, rays_between((104, 56), (196, 46), (102, 36), (200, 36), 11), '#7A5300', .3)
    + fin('M98 146 C104 162 118 172 136 168 C128 158 114 150 104 144 Z', '#F4C24A', .92)
    + body_layers('gk', P, 'gkg', 'gks', extra_clip='<path d="M60 60 L120 40 L90 160 L40 160 Z" fill="#FFFDE6" opacity=".25"/><path d="M170 40 L200 40 L170 160 L150 160 Z" fill="#FFFDE6" opacity=".2"/>')
    + fin('M216 108 C204 114 196 128 200 140 C210 132 218 120 220 110 Z', '#FAD46A', .9)
    + '<path d="M240 64 C252 84 252 118 238 140" stroke="#7A5300" stroke-opacity=".35" stroke-width="2" fill="none"/>'
    + '<path d="M276 106 C282 114 286 124 284 132 M272 110 C274 116 276 122 274 128" stroke="#A9780E" stroke-width="2" fill="none" stroke-linecap="round"/>'
    + '<path d="M281 103 C287 104 289 108 285 111 C282 112 279 110 278 108" fill="none" stroke="#000" stroke-opacity=".35" stroke-width="1.6" stroke-linecap="round"/>'
    + eye(256, 86, 7, '#5A3D00') + sparkle,
    grad('gkg', [(0, '#B07A06'), (.3, '#F2C230'), (.55, '#FFE98A'), (.8, '#F0BE2E'), (1, '#FFE07A')])
    + grad('gkF', [(0, '#E9B53A'), (1, '#FFE596')], 1, 0, 0, 0) + scales('gks', 9, '#6B4700', .3, 1.3)
    + '<radialGradient id="gkH"><stop offset="0" stop-color="#FFE98A" stop-opacity=".55"/><stop offset="1" stop-color="#FFE98A" stop-opacity="0"/></radialGradient>')

# ---------- รองเท้าเก่า (Old boot) ----------
FISH['old_boot'] = svg(
    shadow()
    + '<path d="M110 26 L190 26 L194 110 C230 112 268 122 282 140 C288 148 286 160 276 164 L96 166 C88 166 84 160 86 152 L100 34 C101 29 105 26 110 26 Z" fill="url(#bt)" stroke="#2E1E12" stroke-opacity=".5" stroke-width="2"/>'
    + '<path d="M84 154 L284 154 C286 162 282 170 272 172 L94 174 C86 174 82 168 84 154 Z" fill="#3B2A1C"/>'
    + ''.join(f'<path d="M{x} 166 L{x} 172" stroke="#1F150C" stroke-width="2"/>' for x in range(100, 270, 14))
    + '<path d="M106 32 L194 32" stroke="#2A1B10" stroke-width="5" stroke-opacity=".5"/>'
    + ''.join(f'<circle cx="{x}" cy="{y}" r="3" fill="#C9B48A" stroke="#4A3524"/>' for y in (50, 70, 90) for x in (128, 172))
    + '<path d="M128 50 L172 70 M172 50 L128 70 M128 70 L172 90 M172 70 L128 90" stroke="#D9C9A6" stroke-width="2.4"/>'
    + '<path d="M150 90 C142 104 132 108 122 106 M150 90 C160 104 172 110 182 104" stroke="#D9C9A6" stroke-width="2.4" fill="none"/>'
    + '<path d="M196 116 C220 120 250 128 266 142" stroke="#fff" stroke-opacity=".18" stroke-width="5" fill="none"/>'
    + '<path d="M222 140 C226 132 236 130 240 136 C244 142 236 148 228 146" stroke="#2A1B10" stroke-opacity=".5" stroke-width="2" fill="none"/>'
    + '<path d="M100 120 C112 124 118 134 112 146" stroke="#2A1B10" stroke-opacity=".35" stroke-width="2" fill="none"/>'
    + '<path d="M184 28 C196 14 206 18 204 30 C202 40 192 46 196 58" stroke="#4E8A4A" stroke-width="4" fill="none" stroke-linecap="round"/>'
    + '<path d="M196 58 C204 66 214 64 218 56" stroke="#5FA35A" stroke-width="3" fill="none" stroke-linecap="round"/>'
    + '<path d="M276 170 C278 178 282 182 286 180 C290 178 288 172 282 166 Z" fill="#9CC8E8" opacity=".8"/>'
    + '<circle cx="292" cy="150" r="3" fill="#9CC8E8" opacity=".7"/>',
    grad('bt', [(0, '#6F4C2E'), (.5, '#8A6038'), (1, '#5A3B22')], 0, 0, 1, 1))

# ---------- ขยะในทะเลสาบ (v1.41.2) ----------
drip = '<path d="M290 120 C292 128 296 132 300 130 C304 128 302 122 296 116 Z" fill="#9CC8E8" opacity=".8"/><circle cx="300" cy="104" r="3" fill="#9CC8E8" opacity=".7"/>'
FISH['tin_can'] = svg(
    shadow()
    + '<g transform="rotate(-14 160 100)">'
    + '<rect x="96" y="52" width="130" height="96" rx="10" fill="url(#tc)" stroke="#3E454D" stroke-opacity=".5" stroke-width="2"/>'
    + '<ellipse cx="226" cy="100" rx="14" ry="48" fill="url(#tcl)" stroke="#3E454D" stroke-opacity=".5" stroke-width="2"/>'
    + '<ellipse cx="226" cy="100" rx="8" ry="38" fill="none" stroke="#5E6670" stroke-opacity=".5" stroke-width="2"/>'
    + ''.join(f'<path d="M{x} 54 L{x} 146" stroke="#fff" stroke-opacity=".10" stroke-width="3"/>' for x in range(112, 222, 12))
    + '<rect x="120" y="70" width="80" height="60" rx="6" fill="#C9503C" opacity=".85"/><rect x="120" y="70" width="80" height="60" rx="6" fill="url(#rust)"/>'
    + '<path d="M130 84 L190 84 M130 100 L176 100 M130 116 L184 116" stroke="#F3D9B0" stroke-width="5" stroke-linecap="round" opacity=".7"/>'
    + '<path d="M100 62 C120 58 200 58 222 62" stroke="#fff" stroke-opacity=".45" stroke-width="4" fill="none"/>'
    + '<path d="M104 132 C112 140 120 142 130 138 C138 146 150 146 158 140" fill="#7A4A26" opacity=".45"/>'
    + '</g>' + drip,
    grad('tc', [(0, '#7D868F'), (.35, '#D5DBE0'), (.6, '#A6AEB6'), (1, '#6C747C')]) + grad('tcl', [(0, '#B9C0C7'), (1, '#7D858D')], 0, 0, 1, 0)
    + '<pattern id="rust" width="12" height="12" patternUnits="userSpaceOnUse"><circle cx="3" cy="4" r="2" fill="#7A3A1A" opacity=".25"/><circle cx="9" cy="9" r="1.4" fill="#7A3A1A" opacity=".2"/></pattern>')

FISH['plastic_bottle'] = svg(
    shadow()
    + '<g transform="rotate(-10 160 100)">'
    + '<path d="M60 76 C60 66 70 62 84 62 L196 62 C214 62 226 72 236 82 L252 86 L252 114 L236 118 C226 128 214 138 196 138 L84 138 C70 138 60 134 60 124 Z" fill="url(#pb)" stroke="#3E7EA3" stroke-opacity=".45" stroke-width="2"/>'
    + '<rect x="252" y="82" width="26" height="36" rx="5" fill="#2E7BC9" stroke="#1D4F80" stroke-opacity=".6" stroke-width="2"/>'
    + ''.join(f'<path d="M{x} 83 L{x} 117" stroke="#1D4F80" stroke-opacity=".35" stroke-width="1.5"/>' for x in range(256, 277, 4))
    + '<rect x="108" y="66" width="70" height="68" fill="#F2F5F7" opacity=".85"/><rect x="108" y="66" width="70" height="68" fill="#53B07A" opacity=".55"/>'
    + '<path d="M118 92 L168 92 M118 106 L156 106" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".75"/>'
    + ''.join(f'<path d="M{x} 64 C{x - 4} 90 {x - 4} 110 {x} 136" stroke="#fff" stroke-opacity=".35" stroke-width="2" fill="none"/>' for x in (80, 92, 196, 214))
    + '<path d="M70 72 C120 68 190 68 230 80" stroke="#fff" stroke-opacity=".7" stroke-width="5" fill="none" stroke-linecap="round"/>'
    + '<path d="M84 128 C110 132 150 132 176 128" stroke="#2C6A8C" stroke-opacity=".25" stroke-width="4" fill="none"/>'
    + '</g>' + drip,
    grad('pb', [(0, '#E4F4FC', .9), (.5, '#A9DAF2', .8), (1, '#6FB8DD', .9)]))

FISH['stick'] = svg(
    shadow()
    + '<path d="M30 132 C80 120 140 108 200 92 C240 82 270 72 296 60 L300 70 C272 84 242 94 204 104 C144 120 84 134 34 144 Z" fill="url(#st)" stroke="#3B2815" stroke-opacity=".55" stroke-width="2"/>'
    + '<path d="M150 112 C156 92 166 72 182 56 L190 62 C176 78 166 96 160 114 Z" fill="url(#st)" stroke="#3B2815" stroke-opacity=".55" stroke-width="2"/>'
    + '<path d="M232 84 C244 94 250 106 252 122 L244 124 C242 110 236 98 226 90 Z" fill="url(#st)" stroke="#3B2815" stroke-opacity=".55" stroke-width="2"/>'
    + ''.join(f'<path d="M{x} {y} l18 -4" stroke="#3B2815" stroke-opacity=".35" stroke-width="1.5"/>' for x, y in ((60, 136), (100, 126), (140, 116), (210, 98), (256, 80)))
    + '<ellipse cx="120" cy="122" rx="5" ry="3" fill="#3B2815" opacity=".45"/>'
    + '<path d="M182 56 C176 44 186 36 196 40 C200 48 194 56 186 58 Z" fill="#5FA35A"/><path d="M190 62 C202 54 214 58 214 68 C204 72 196 70 190 64 Z" fill="#4E8A4A"/>'
    + '<path d="M300 66 C306 64 310 66 312 70" stroke="#6B4A2A" stroke-width="3" fill="none"/>' + drip,
    grad('st', [(0, '#A27B4E'), (.5, '#7E5A34'), (1, '#5A3E22')]))

FISH['old_tire'] = svg(
    shadow()
    + '<ellipse cx="160" cy="100" rx="98" ry="74" fill="url(#ti)" stroke="#111" stroke-opacity=".6" stroke-width="2"/>'
    + ''.join(f'<path d="M{160 + 92 * __import__("math").cos(a / 18 * 3.14159):.1f} {100 + 69 * __import__("math").sin(a / 18 * 3.14159):.1f} L{160 + 80 * __import__("math").cos(a / 18 * 3.14159):.1f} {100 + 60 * __import__("math").sin(a / 18 * 3.14159):.1f}" stroke="#111" stroke-opacity=".55" stroke-width="5"/>' for a in range(36))
    + '<ellipse cx="160" cy="100" rx="56" ry="42" fill="#2A2C30" stroke="#0F0F11" stroke-width="3"/>'
    + '<ellipse cx="160" cy="100" rx="40" ry="30" fill="#7FA6C4" opacity=".55"/>'
    + '<path d="M86 66 C110 38 200 32 236 64" stroke="#fff" stroke-opacity=".14" stroke-width="7" fill="none" stroke-linecap="round"/>'
    + '<path d="M108 150 C120 160 132 162 142 156 M196 46 C206 38 222 40 228 50" stroke="#6B5A3A" stroke-width="5" opacity=".5" fill="none" stroke-linecap="round"/>'
    + '<path d="M232 120 C246 124 250 140 240 150 C232 140 226 132 232 120 Z" fill="#5FA35A" opacity=".9"/>' + drip,
    '<radialGradient id="ti" cx=".42" cy=".38" r=".7"><stop offset="0" stop-color="#55585E"/><stop offset=".7" stop-color="#2C2E33"/><stop offset="1" stop-color="#1A1B1E"/></radialGradient>')

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for k, v in FISH.items():
        with open(os.path.join(OUT, f'{k}.svg'), 'w') as fh:
            fh.write(v)
    print(f'เขียน {len(FISH)} ภาพ → {os.path.normpath(OUT)}')
