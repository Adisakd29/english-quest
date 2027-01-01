/* v1.43.0 (รอบ 8) โมเดลรุ่น HD (model.hd) — หมวกหูจิ้งจอก
   - รุ่นปกติยังอยู่ในงบเดิม (งบชุดในโลก) · รุ่น HD มีไฟล์จริง มี normal map ฝังในไฟล์ (texCoord 1) และขนาดพอเหมาะ
   - API แคตตาล็อกส่ง hd ไปให้ client (หน้าแต่งตัวโหลดรุ่นนี้) */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const man = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'avatar', 'models.json'), 'utf8'));
const hat = man.models.find((m) => m.itemId === 'hat_ny70_fox_party');

function glbJson(url) {
  const b = fs.readFileSync(path.join(ROOT, 'public', url));
  const len = b.readUInt32LE(12);
  return JSON.parse(b.slice(20, 20 + len).toString());
}

test('หมวกหูจิ้งจอก: รุ่นปกติในงบ · มีรุ่น HD แยกไฟล์', () => {
  assert.ok(hat && hat.glbUrl && hat.triangles <= 6600, `รุ่นปกติ ${hat && hat.triangles}`);
  assert.ok(hat.hd && hat.hd.glbUrl && hat.hd.glbUrl !== hat.glbUrl, 'ไม่มีรุ่น HD');
  assert.ok(hat.hd.triangles > hat.triangles && hat.hd.triangles <= 25000, `HD tris ${hat.hd.triangles}`);
  assert.ok(hat.hd.fileSize <= 1024 * 1024, `HD ใหญ่เกิน ${hat.hd.fileSize}`);
  assert.ok(fs.existsSync(path.join(ROOT, 'public', hat.hd.glbUrl)));
});

test('รุ่น HD: normal map อบรายละเอียดผิวฝังในไฟล์ ใช้ UV ชุดที่ 2 · ทุก material ใช้', () => {
  const j = glbJson(hat.hd.glbUrl);
  assert.strictEqual((j.images || []).length, 1);
  assert.strictEqual(j.images[0].mimeType, 'image/jpeg');
  for (const m of j.materials) assert.ok(m.normalTexture && m.normalTexture.texCoord === 1, `${m.name} ไม่มี normal map`);
  const lo = glbJson(hat.glbUrl);
  assert.strictEqual((lo.images || []).length, 0, 'รุ่นปกติไม่ควรมีภาพ (runtime ใส่ลายผ้าเอง)');
  // ชื่อ material ตรงกัน (Material Region/สี ใช้ชื่อเดียวกันทั้งสองรุ่น)
  assert.deepStrictEqual(j.materials.map((m) => m.name).sort(), lo.materials.map((m) => m.name).sort());
});

test('แคตตาล็อก: model ส่ง hd ต่อให้ client', () => {
  const C = require('../services/avatar/catalog');
  const src = fs.readFileSync(path.join(ROOT, 'services', 'avatar', 'catalog.js'), 'utf8');
  assert.ok(/m\.hd \? \{ hd:/.test(src));
  const r = fs.readFileSync(path.join(ROOT, 'routes', 'avatar.js'), 'utf8');
  assert.ok(/it\.model\.hd \? \{ hd: it\.model\.hd \}/.test(r));
  assert.ok(C);
});
