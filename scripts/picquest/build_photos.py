#!/usr/bin/env python3
"""
v1.30.0 Picture Quest — ภาพเรนเดอร์ (Blender) → ภาพในเกม + พื้นที่แตะจากพิกเซลที่มองเห็นจริง
  python3 scripts/picquest/build_photos.py <blender-outdir> [ด่าน ...]
  อ่าน <scene>.png · <scene>_id.png · <scene>_ids.json (จาก blender_scenes.py) แล้ว:
  - ภาพ → public/assets/picquest/<scene>.<hash>.webp (ชื่อไฟล์มี hash · cache ได้นาน · ไม่มีชื่อเฉลยในชื่อไฟล์/ภาพ)
  - พื้นที่แตะ = เปลือกนูนของพิกเซลที่วัตถุนั้นมองเห็นได้จริงในภาพ ID (มุมกล้องเดียวกัน · ไม่ลบรอยหยัก) + ขอบเผื่อ
    ชิ้นใหญ่อยู่ลำดับก่อน (ของที่วางบนชิ้นใหญ่ = ลำดับหลัง = แตะโดนก่อน)
  - จุดทดสอบการแตะ = พิกเซลของวัตถุที่ลึกจากขอบที่สุด และไม่อยู่ในพื้นที่แตะของชิ้นลำดับหลัง
  - คำ/คำตอบที่ยอมรับ/คำแปล/ประโยคตัวอย่าง: คงจาก data/picture-quest/<scene>.json เดิม (จับคู่ด้วยคำหลัก)
"""
import hashlib
import json
import os
import sys
import numpy as np
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'pqfinal')
ASSET = os.path.join(ROOT, 'public', 'assets', 'picquest'); os.makedirs(ASSET, exist_ok=True)
DATA = os.path.join(ROOT, 'data', 'picture-quest')
PAD = 12


def hull(pts):
    pts = sorted(set(map(tuple, pts)))
    if len(pts) < 3: return pts
    cross = lambda o, a, b: (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    lo, up = [], []
    for p in pts:
        while len(lo) >= 2 and cross(lo[-2], lo[-1], p) <= 0: lo.pop()
        lo.append(p)
    for p in reversed(pts):
        while len(up) >= 2 and cross(up[-2], up[-1], p) <= 0: up.pop()
        up.append(p)
    return lo[:-1] + up[:-1]


def pad(poly, d):
    """ขยายรอบทิศเท่ากัน d px (Minkowski กับวงกลม) — ของบางยาว (ดินสอ ไม้บรรทัด) ได้ขอบเผื่อด้านข้างจริง"""
    import math
    ring = [(math.cos(k / 16 * 2 * math.pi) * d, math.sin(k / 16 * 2 * math.pi) * d) for k in range(16)]
    return [[round(x, 1), round(y, 1)] for x, y in hull([(px + dx, py + dy) for px, py in poly for dx, dy in ring])]


def raster(poly, w, h):
    im = Image.new('L', (w, h), 0); ImageDraw.Draw(im).polygon([tuple(p) for p in poly], fill=1); return np.array(im, bool)


def depth(mask):
    """ความลึกจากขอบ (กัดกร่อนทีละชั้น 4 ทิศ) — ค่าสูง = อยู่กลางวัตถุ"""
    mask = np.pad(mask, 1)   # ขอบภาพ = นอกวัตถุ (เดิม np.roll วนขอบ → จุดแตะไปตกที่ขอบล่างสุดของภาพได้)
    d = np.zeros(mask.shape, np.int32); cur = mask.copy(); k = 0
    while cur.any() and k < 400:
        k += 1; d[cur] = k
        n = cur.copy(); n[1:, :] &= cur[:-1, :]; n[:-1, :] &= cur[1:, :]; n[:, 1:] &= cur[:, :-1]; n[:, :-1] &= cur[:, 1:]
        cur = n
    return d[1:-1, 1:-1]


ALL = ('classroom', 'kitchen', 'workbench', 'bedroom', 'bathroom', 'living-room', 'office', 'garden')
TEXT = os.path.join(ROOT, 'scripts', 'picquest', 'text')
for scene in (sys.argv[2:] or ALL):   # python3 build_photos.py <outdir> [ด่าน ...]
    meta = json.load(open(os.path.join(SRC, f'{scene}_ids.json')))
    W, H = meta['width'], meta['height']
    img = Image.open(os.path.join(SRC, f'{scene}.png')).convert('RGB')
    buf = os.path.join(SRC, f'{scene}.webp'); img.save(buf, 'WEBP', quality=84, method=6)
    data = open(buf, 'rb').read(); hsh = hashlib.sha1(data).hexdigest()[:10]
    # ชื่อไฟล์ต้องไม่บอกคำตอบ (เช่น bedroom มีคำว่า bed) → ด่านใหม่ใช้รหัส pq<ลำดับ>
    pre = scene if scene in ('classroom', 'kitchen', 'workbench') else f'pq{ALL.index(scene) + 1}'
    for f in os.listdir(ASSET):
        if f.startswith(f'{pre}.') and f.endswith('.webp'): os.remove(os.path.join(ASSET, f))
    name = f'{pre}.{hsh}.webp'; open(os.path.join(ASSET, name), 'wb').write(data)

    idim = np.array(Image.open(os.path.join(SRC, f'{scene}_id.png')).convert('RGB')).astype(int)
    R, G, B = idim[..., 0], idim[..., 1], idim[..., 2]
    tf = os.path.join(TEXT, f'{scene}.json')   # ด่านใหม่: คำ/คำแปล/ประโยคจาก scripts/picquest/text · ด่านเดิม: จาก data เดิม
    old = json.load(open(tf if os.path.exists(tf) else os.path.join(DATA, f'{scene}.json')))
    text = {o['word']: o for o in old['objects']}
    # ค่าสีในภาพ ID ผ่านการแปลงสีของ Blender (ลำดับยังคงเดิม) → จับกลุ่มค่าแดงที่พบ แล้วจับคู่ตามลำดับกับรหัสวัตถุ
    cand = (G <= 6) & (B <= 6) & (R >= 20)
    vals, cnt = np.unique(R[cand], return_counts=True)
    clusters = []
    for v_, c_ in zip(vals.tolist(), cnt.tolist()):
        if clusters and v_ - clusters[-1]['hi'] <= 2: clusters[-1]['hi'] = v_; clusters[-1]['n'] += c_
        else: clusters.append({'lo': v_, 'hi': v_, 'n': c_})
    clusters = sorted(sorted(clusters, key=lambda c: -c['n'])[:len(meta['ids'])], key=lambda c: c['lo'])
    if len(clusters) != len(meta['ids']): raise SystemExit(f'{scene}: พบ {len(clusters)} กลุ่มสี (ต้องการ {len(meta["ids"])})')
    byv = sorted(meta['ids'].items(), key=lambda kv: kv[1])
    objs = []
    for (word, v), cl in zip(byv, clusters):
        m = cand & (R >= cl['lo']) & (R <= cl['hi'])
        n = int(m.sum())
        if n < 30: raise SystemExit(f'{scene}/{word}: มองไม่เห็นในภาพ ({n} px)')
        ys, xs = np.nonzero(m)
        edge = m & ~(np.roll(m, 1, 0) & np.roll(m, -1, 0) & np.roll(m, 1, 1) & np.roll(m, -1, 1))
        ey, ex = np.nonzero(edge)
        poly = pad(hull(list(zip(ex.tolist(), ey.tolist()))), PAD)
        objs.append({'word': word, 'mask': m, 'pixels': n, 'poly': poly, 'area': raster(poly, W, H).sum()})
    objs.sort(key=lambda o: -o['area'])   # ชิ้นใหญ่ก่อน → ของที่วางทับอยู่ลำดับหลัง (แตะโดนก่อน)
    out = []
    for i, o in enumerate(objs):
        later = np.zeros((H, W), bool)
        for q in objs[i + 1:]: later |= raster(q['poly'], W, H)
        allowed = o['mask'] & ~later
        if not allowed.any(): raise SystemExit(f'{scene}/{o["word"]}: ถูกชิ้นอื่นบังทั้งหมด')
        d = depth(allowed); y, x = np.unravel_index(int(d.argmax()), d.shape)
        t = text[o['word']]
        out.append({'id': f'o{i + 1}', 'word': t['word'], 'accept': t['accept'], 'th': t['th'], 'example': t['example'], 'exampleTh': t['exampleTh'],
                    'poly': o['poly'], 'tap': [int(x), int(y)], 'visiblePx': o['pixels']})
        print(f'  {scene}/{o["word"]}: {o["pixels"]} px · tap ({x},{y}) depth {int(d.max())}')
    doc = {'id': scene, 'title': old['title'], 'titleTh': old['titleTh'], 'cefr': old['cefr'], 'view': [W, H], 'photo': f'/assets/picquest/{name}', 'photoBytes': len(data),
           'note': 'ภาพเรนเดอร์สมจริงจาก Blender (Cycles) · scripts/picquest/blender_scenes.py · พื้นที่แตะคำนวณจากพิกเซลที่มองเห็นจริงของแต่ละวัตถุ (build_photos.py) · ไม่มีตัวอักษรในภาพ',
           'objects': out}
    json.dump(doc, open(os.path.join(DATA, f'{scene}.json'), 'w'), ensure_ascii=False, indent=1)
    print(f'[photos] {scene}: {name} {len(data) // 1024} KB · {len(out)} objects')
