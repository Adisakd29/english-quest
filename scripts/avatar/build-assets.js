#!/usr/bin/env node
/*
  สร้างไฟล์ Asset ของ Avatar (SVG โปร่งใส · canvas 240×320 เท่ากันทุกไฟล์) + thumbnail + data/avatar/catalog.json
    public/assets/avatar/items/<id>.svg       ชิ้นหน้า (front)
    public/assets/avatar/items/<id>-back.svg  ชิ้นหลัง (ถ้ามี)
    public/assets/avatar/thumbs/<id>.svg      ภาพย่อสำหรับร้าน/ตู้เสื้อผ้า (crop เฉพาะส่วนของชิ้นนั้น)
  ใช้: node scripts/avatar/build-assets.js   (เพิ่มชิ้นใหม่: วาดใน art.js + เพิ่มใน catalog.js แล้วรันใหม่)
*/
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const A = require('./art');
require('./art_v2')(A);   // คอลเลกชันใหม่ (12 ธีม)
require('./art_hw26')(A);   // Halloween Costume Festival 2026 + ทรงผมวาดใหม่
require('./art_lk26')(A);   // Loy Krathong Festival 2026
require('./art_xm26')(A);   // v1.25.0 Christmas 2026
require('./art_xc69')(A);   // v1.35.0 Christmas Collection 2569 (Coin Shop)
require('./art_ny70')(A);   // v1.43.0 New Year 2570 (รางวัลกิจกรรม)
require('./art_prints')(A);   // v1.41.7 Pattern Collection (ลายผ้าจาก AI)
const CATALOG = require('./catalog');

const ROOT = path.join(__dirname, '..', '..');
const OUT = path.join(ROOT, 'public', 'assets', 'avatar');
const svg = (inner, vb = '0 0 240 320') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" width="240" height="320">${inner}</svg>`;
const strip = (s) => s.replace(/\s*\n\s*/g, ' ').trim();

// ส่วน crop ของภาพย่อแต่ละหมวด (ระบบพิกัดเดียวกับ canvas)
const THUMB_VB = {
  body: '40 20 160 300', faceshape: '52 26 136 140', face: '62 66 116 82', hair: '44 14 152 200', top: '44 136 152 124', bottom: '58 222 124 92',
  shoes: '74 262 92 56', hat: '40 -4 160 120', glasses: '58 82 124 50', headphones: '42 18 156 132', back: '30 134 180 184',
  outerwear: '40 136 160 160', accessory: '48 140 144 120', effect: '0 0 240 320', background: '0 0 240 320',
};
const ACC_VB = { acc_watch: '46 206 50 50', acc_lk26_jasmine: '38 208 64 64', hat_lk26_ngob: '14 -10 212 150', hat_xm26_antlers: '30 -14 180 120', hat_xm26_santa: '40 -4 170 124',
  hat_xc69_santa: '40 -4 170 136', hat_xc69_bell_antlers: '36 -16 168 96', hat_xc69_flake_beanie: '40 0 160 112', acc_xc69_giftbag: '60 150 110 112', hat_ny70_fox_party: '40 -20 160 124', acc_xc69_bell_necklace: '84 150 72 64' };
// ภาพย่อของเสื้อผ้า: วางบนหุ่นจาง ๆ เพื่อให้เห็นรูปทรงตอนสวม
const ghost = `<g opacity=".18">${A.body('#cfd3dc', '#b5bac6')}</g>`;
const ON_MANNEQUIN = new Set(['top', 'bottom', 'shoes', 'outerwear', 'hair', 'hat', 'glasses', 'headphones', 'back', 'accessory', 'face', 'effect']);

function partsOf(it) {
  const k = it.id.replace(/^(top|bottom|shoes|hat|glasses|outer|acc|back|fx)_/, '');
  const z = A.LAYER_Z;
  switch (it.slot) {
    case 'body': return [{ kind: 'front', z: z.body, svg: A.body(...A.SKINS[it.id]) }];
    // รูปหน้า: ไม่มี layer ของตัวเอง — แทนที่ชั้น "ร่าง" (body_*) ด้วยรุ่นทรงหน้านี้ (สีผิวตามร่างที่สวม) · kind 'bodyshape' ไม่วาดตรง ๆ
    case 'faceshape': return Object.keys(A.SKINS).map((b) => ({ kind: 'bodyshape', body: b, z: z.body, svg: A.body(...A.SKINS[b], it.id.replace('faceshape_', '')) }));
    case 'face': return [{ kind: 'front', z: z.face, svg: A.FACES[it.id.replace('face_', '')] }];
    case 'hair': {
      const h = A.HAIR[it.id.replace('hair_', '')];
      return [{ kind: 'front', z: z.hair, svg: h.front(h.color) }, ...(h.back ? [{ kind: 'back', z: z.hairBack, svg: h.back(h.color) }] : [])];
    }
    case 'top': return [{ kind: 'front', z: z.top, svg: A.TOPS[k]() }];
    case 'bottom': return [{ kind: 'front', z: z.bottom, svg: A.BOTTOMS[k]() }];
    case 'shoes': return [{ kind: 'front', z: z.shoes, svg: A.SHOES[k]() }];
    case 'hat': return [{ kind: 'front', z: z.hat, svg: A.HATS[k]() }];
    case 'glasses': return [{ kind: 'front', z: z.glasses, svg: A.GLASSES[k]() }];
    case 'headphones': return [{ kind: 'front', z: z.headphones, svg: A.HEADPHONES[it.id]() }];
    case 'back': { const b = A.BACKS[k]; return [{ kind: 'back', z: z.back, svg: b.back() }, { kind: 'front', z: z.backFront, svg: b.front() }]; }
    case 'outerwear': return [{ kind: 'front', z: z.outerwear, svg: A.OUTER[k]() }];
    case 'accessory': return [{ kind: 'front', z: z.accessory, svg: A.ACCESSORIES[k]() }];
    case 'effect': { const e = A.EFFECTS[k]; return [...(e.back ? [{ kind: 'back', z: z.effectBack, svg: e.back() }] : []), ...(e.front ? [{ kind: 'front', z: z.effect, svg: e.front() }] : [])]; }
    case 'background': return [{ kind: 'front', z: z.background, svg: A.BACKGROUNDS[it.id]() }];
    default: throw new Error(`unknown slot ${it.slot}`);
  }
}

function build() {
  fs.mkdirSync(path.join(OUT, 'items'), { recursive: true });
  fs.mkdirSync(path.join(OUT, 'thumbs'), { recursive: true });
  const ids = new Set();
  const items = CATALOG.map((it, i) => {
    if (ids.has(it.id)) throw new Error(`duplicate id ${it.id}`);
    ids.add(it.id);
    const parts = partsOf(it).map((p) => {
      const file = p.kind === 'bodyshape' ? `${p.body}--${it.id.replace('faceshape_', '')}.svg` : `${it.id}${p.kind === 'back' ? '-back' : ''}.svg`;
      const body = strip(svg(p.svg));
      fs.writeFileSync(path.join(OUT, 'items', file), body);
      return { kind: p.kind, z: p.z, ...(p.body ? { body: p.body } : {}), url: `/assets/avatar/items/${file}?v=${crypto.createHash('sha1').update(body).digest('hex').slice(0, 8)}` };
    });
    const vb = ACC_VB[it.id] || THUMB_VB[it.slot];
    const sorted = partsOf(it).sort((a, b) => a.z - b.z);
    const thumbInner = it.slot === 'faceshape'   // ภาพย่อรูปหน้า: หัวสีผิวกลาง + หน้ายิ้ม
      ? A.body('#e8b48c', '#cc8f63', it.id.replace('faceshape_', '')) + A.FACES.smile
      : `${ON_MANNEQUIN.has(it.slot) ? ghost : ''}${sorted.map((p) => p.svg).join('')}`;
    const thumb = strip(svg(thumbInner, vb));
    fs.writeFileSync(path.join(OUT, 'thumbs', `${it.id}.svg`), thumb);
    return {
      id: it.id, slot: it.slot, name: it.name, nameTh: it.nameTh, rarity: it.rarity, price: it.price,
      starter: Boolean(it.starter), purchasable: it.purchasable !== false && !it.starter && !it.achievementId, featured: Boolean(it.featured),
      achievementId: it.achievementId || null, eventId: it.eventId || null, collection: it.collection || null, sortOrder: i, parts,
      thumbnailUrl: `/assets/avatar/thumbs/${it.id}.svg?v=${crypto.createHash('sha1').update(thumb).digest('hex').slice(0, 8)}`,
    };
  });
  fs.mkdirSync(path.join(ROOT, 'data', 'avatar'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'data', 'avatar', 'catalog.json'), JSON.stringify({ version: 1, layerZ: A.LAYER_Z, collections: CATALOG.COLLECTIONS || [], items }, null, 1));
  const by = (k) => items.filter((x) => x.slot === k).length;
  console.log(`items ${items.length} · starter ${items.filter((x) => x.starter).length} · shop ${items.filter((x) => x.purchasable).length} · achievement ${items.filter((x) => x.achievementId).length}`,
    Object.keys(THUMB_VB).map((k) => `${k}:${by(k)}`).join(' '));
  return items;
}

if (require.main === module) build();
module.exports = { build };
