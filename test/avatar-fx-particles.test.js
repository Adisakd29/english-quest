/*
  v1.39.1 เอฟเฟกต์มีชีวิตชีวา (Living FX)
  - ทุกเอฟเฟกต์ใน models.json มีสเปกอนุภาค (FX_PARTICLES) + การเคลื่อนไหว (FX_MOTION)
  - ใช้โหมดอนุภาค/พื้นผิวที่มีจริงเท่านั้น · จำนวนอนุภาคไม่เกินงบ (มือถือ)
  - bundle three ส่งออก Points/ShaderMaterial/CanvasTexture/Sprite · เลขเวอร์ชัน import ตรงกัน (cache bust)
  - ภาพย่อในร้าน (thumbnailUrl) มีไฟล์จริงและ ?v= ตรงกับ sha1 ของไฟล์
  - เคารพ prefers-reduced-motion (stepFx อยู่ใต้ anim()) · มี dispose ไม่รั่วหน่วยความจำ
*/
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const SRC = fs.readFileSync(path.join(ROOT, 'public', 'js', 'avatar3d.js'), 'utf8');
const MODELS = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'avatar', 'models.json'), 'utf8'));
const FX = MODELS.models.filter((m) => m.slot === 'effect');

// ดึง object literal ระดับบนสุดออกมาประเมินแบบปลอดภัย (ไม่มีโค้ดเรียกฟังก์ชันภายใน)
function literal(name) {
  const i = SRC.indexOf(`const ${name} = {`);
  assert.ok(i >= 0, `ไม่พบ ${name}`);
  let d = 0; let j = SRC.indexOf('{', i);
  const s = j;
  for (; j < SRC.length; j += 1) { if (SRC[j] === '{') d += 1; else if (SRC[j] === '}') { d -= 1; if (!d) break; } }
  return vm.runInNewContext(`(${SRC.slice(s, j + 1)})`, {});
}
const PARTS = literal('FX_PARTICLES');
const MOTION = literal('FX_MOTION');
const MODES = literal('FXP_MODE');

test('มีเอฟเฟกต์ 10 ชิ้น และทุกชิ้นมีสเปกอนุภาค + การเคลื่อนไหว', () => {
  assert.strictEqual(FX.length, 10);
  FX.forEach((m) => {
    assert.ok(PARTS[m.itemId], `ไม่มี FX_PARTICLES ของ ${m.itemId}`);
    assert.ok(MOTION[m.itemId], `ไม่มี FX_MOTION ของ ${m.itemId}`);
  });
});

test('สเปกอนุภาคใช้โหมด/พื้นผิวที่มีจริง สีถูกรูปแบบ และอยู่ในงบจำนวน', () => {
  let worst = 0;
  Object.entries(PARTS).forEach(([id, p]) => {
    assert.ok(Array.isArray(p.em) && p.em.length >= 1 && p.em.length <= 3, id);
    let n = 0;
    p.em.forEach((e) => {
      assert.ok(e.mode in MODES, `${id}: mode ${e.mode}`);
      if (e.mode === 'crystal') assert.ok(!e.tex && Array.isArray(e.y) && e.r > 0, `${id}: crystal ไม่ใช้ภาพ (เป็น mesh 3 มิติ)`);
      else assert.ok(['star', 'flake', 'dot'].includes(e.tex), `${id}: tex ${e.tex}`);
      assert.ok(Number.isInteger(e.n) && e.n > 0 && e.n <= 60, `${id}: n ${e.n}`);
      assert.ok(Array.isArray(e.c) && e.c.length === 2 && e.c.every((c) => /^#[0-9a-f]{6}$/i.test(c)), `${id}: c`);
      assert.ok(e.a > 0 && e.a <= 1 && e.size > 0 && e.size < 0.2, `${id}: a/size`);
      n += e.n;
    });
    if (p.aura) { assert.ok(/^#[0-9a-f]{6}$/i.test(p.aura[0]) && p.aura[1] > 0 && p.aura[1] <= 1, `${id}: aura`); }
    worst = Math.max(worst, n);
  });
  assert.ok(worst <= 80, `อนุภาคต่อเอฟเฟกต์สูงสุด ${worst} (งบ 80)`);
});

test('v1.40.0 Snowflake Aura: เกล็ดหิมะเป็นคริสตัล 3 มิติ (mesh ตีลังกาแยกเกล็ด) ไม่ใช่ภาพ 2D แบน', () => {
  const em = PARTS.fx_xc69_snow_aura.em;
  assert.ok(em.some((e) => e.mode === 'crystal' && e.n >= 16), 'ต้องมีชั้น crystal');
  assert.ok(!em.some((e) => e.tex === 'flake'), 'ไม่ใช้ภาพเกล็ด 2D แล้ว');
  ['function crystalFlake', 'function buildCrystals', 'rotA(ax, spin)', "if (e.mode === 'crystal')"].forEach((k) => assert.ok(SRC.includes(k), k));

  // งบ: mesh crystal (180 สามเหลี่ยม/เกล็ด · วัดจากฟังก์ชันจริง) + GLB ≤ เอฟเฟกต์ที่หนักที่สุดชิ้นอื่น → งบชุดแย่สุด (≤ 90k) ยังถูกต้อง
  const st = SRC.indexOf('function crystalFlake'); let d = 0; let j = SRC.indexOf('{', st);
  for (let i = j; i < SRC.length; i += 1) { if (SRC[i] === '{') d += 1; if (SRC[i] === '}') { d -= 1; if (!d) { j = i; break; } } }
  const flake = vm.runInNewContext(`(${SRC.slice(st, j + 1)})`, {})();
  const per = flake.P.length / 9;
  assert.strictEqual(flake.P.length, flake.N.length);
  const crystalTris = em.filter((e) => e.mode === 'crystal').reduce((a, e) => a + e.n * per, 0);
  const glb = FX.find((m) => m.itemId === 'fx_xc69_snow_aura').triangles;
  const otherMax = Math.max(...FX.filter((m) => m.itemId !== 'fx_xc69_snow_aura').map((m) => m.triangles));
  assert.ok(glb + crystalTris <= otherMax, `เกล็ด 3 มิติ ${glb}+${crystalTris} > ${otherMax}`);
});

test('bundle three ส่งออกคลาสที่อนุภาคใช้ และ import เวอร์ชันใหม่ (cache bust)', () => {
  const entry = fs.readFileSync(path.join(ROOT, 'scripts', 'avatar3d', 'three-entry.js'), 'utf8');
  ['Points', 'BufferGeometry', 'BufferAttribute', 'ShaderMaterial', 'CanvasTexture', 'AdditiveBlending', 'Sprite', 'SpriteMaterial']
    .forEach((k) => assert.ok(new RegExp(`\\b${k}\\b`).test(entry), `three-entry ไม่ส่งออก ${k}`));
  const bundle = fs.readFileSync(path.join(ROOT, 'public', 'vendor', 'eq-three.min.js'), 'utf8');
  const exp = bundle.slice(bundle.lastIndexOf('export{'));
  ['Points', 'ShaderMaterial', 'CanvasTexture', 'Sprite', 'AdditiveBlending'].forEach((k) => assert.ok(new RegExp(`\\b${k}\\b`).test(exp), `bundle ไม่ส่งออก ${k}`));
  assert.ok(SRC.includes("/vendor/eq-three.min.js?v=0.169.0-6"));
});

test('ภาพย่อเอฟเฟกต์ในร้าน: ไฟล์มีจริง และ ?v= = sha1 ของไฟล์ (เบราว์เซอร์ไม่ค้างรูปเก่า)', () => {
  FX.forEach((m) => {
    const [p, q] = m.thumbnailUrl.split('?v=');
    const f = path.join(ROOT, 'public', p);
    assert.ok(fs.existsSync(f), f);
    const h = crypto.createHash('sha1').update(fs.readFileSync(f)).digest('hex').slice(0, 8);
    assert.strictEqual(q, h, m.itemId);
  });
});

test('อนุภาคหยุดเมื่อ reduced-motion · มี dispose ทุกทางออก · ไม่เขียน depth', () => {
  assert.ok(/if \(anim\(\)\)[^\n]*stepFx\(/.test(SRC) || /anim\(\)[\s\S]{0,120}stepFx\(/.test(SRC), 'stepFx ต้องอยู่ใต้ anim()');
  assert.ok((SRC.match(/disposeFxParticles\(/g) || []).length >= 3, 'ต้องเรียก disposeFxParticles ตอนถอด/สลับ/ทำลาย');
  assert.ok(/depthWrite:\s*false/.test(SRC));
  assert.ok(/_fxSeek:/.test(SRC) && /_fxp:/.test(SRC));
});
