#!/usr/bin/env python3
"""
v1.41.6 (แพตช์เดิม) Picture Quest — เปลี่ยนภาพฉากเป็นภาพที่ AI ปรับแสง/วัสดุให้สวยขึ้น (Pixelcut · Nano Banana 3 · ใช้ภาพ Blender เดิมเป็นต้นแบบ)
  python3 scripts/picquest/apply_ai_photos.py <ด่าน>=<ไฟล์ภาพ> [...]
  - ภาพใหม่ต้อง "วางวัตถุตรงตำแหน่งเดิม" — พื้นที่แตะ (poly/tap) ใน data/picture-quest/<ด่าน>.json ไม่เปลี่ยน
    ตรวจทุกด่านด้วยการซ้อนพื้นที่แตะบนภาพใหม่ก่อนใช้ (วัตถุทุกชิ้นต้องอยู่ในเส้นของมัน) — ไม่ผ่าน = ไม่ใช้ภาพนั้น
  - ย่อเป็นขนาดเดิม (view) · WebP q84 · ชื่อไฟล์ <เดิม>.<hash>.webp (ลบไฟล์เก่าของด่านนั้น) · อัปเดต photo/photoBytes
  - ภาพ Blender ต้นฉบับสร้างใหม่ได้เสมอด้วย blender_scenes.py + build_photos.py (ซึ่งจะทับภาพ AI)
"""
import hashlib, json, os, sys
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ASSET = os.path.join(ROOT, 'public', 'assets', 'picquest'); DATA = os.path.join(ROOT, 'data', 'picture-quest')
for arg in sys.argv[1:]:
    scene, src = arg.split('=', 1)
    jp = os.path.join(DATA, f'{scene}.json'); doc = json.load(open(jp))
    pre = doc['photo'].split('/')[-1].split('.')[0]
    img = Image.open(src).convert('RGB').resize(tuple(doc['view']), Image.LANCZOS)
    tmp = os.path.join(ASSET, f'.{pre}.tmp.webp'); img.save(tmp, 'WEBP', quality=84, method=6)
    data = open(tmp, 'rb').read(); os.remove(tmp); h = hashlib.sha1(data).hexdigest()[:10]
    for f in os.listdir(ASSET):
        if f.startswith(f'{pre}.') and f.endswith('.webp'): os.remove(os.path.join(ASSET, f))
    name = f'{pre}.{h}.webp'; open(os.path.join(ASSET, name), 'wb').write(data)
    doc['photo'] = f'/assets/picquest/{name}'; doc['photoBytes'] = len(data); doc['photoStyle'] = 'ai-restyle'
    with open(jp, 'w') as f: json.dump(doc, f, ensure_ascii=False, indent=1)
    print(scene, name, len(data))
