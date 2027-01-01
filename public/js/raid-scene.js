/*
  v1.27.0 World Raid — ฉาก 3D (ES module · โหลดเฉพาะเมื่อเปิดหน้า Raid)
  - three.js ชุดเฉพาะ Raid (/vendor/eq-three-raid.min.js) · GLB บีบอัด meshopt (บอส ~200–270KB · ฉาก 30–90KB)
  - Renderer ตัวเดียวตลอดอายุหน้า (ไม่สร้าง WebGL context ซ้ำ) · เปลี่ยนบอส = dispose geometry/material/texture ของตัวเก่า
  - Animation ตามสถานะจริงจากเซิร์ฟเวอร์: spawn → idle (Phase 1) / enrage (Phase 3) · stun ตอนโล่แตก · hit เมื่อมีดาเมจ
    · prepare → attack / special เป็นจังหวะ (ฉาก) · phase ตอนเปลี่ยน Phase · death เมื่อบอสถูกล้ม
  - เอฟเฟกต์: ละอองตามฉาก (หิ่งห้อย/ประกายไฟ/หิมะ) · ออร่า · โล่พลังงาน · ลูกพลังโจมตีตามชนิดคำถาม · แรงกระแทก · สั่นจอเบา ๆ
  - คุณภาพ: high / medium / low (ลด particle · pixel ratio · เงา) · reduced motion = ไม่สั่นจอ ไม่มี particle เคลื่อนที่เร็ว
  - หยุดวาดเมื่อแท็บถูกซ่อน / หน้าไม่แสดง / canvas อยู่นอกจอ
  แยก Visual ออกจาก Combat: โมดูลนี้ไม่รู้เรื่องดาเมจจริง — รับแค่เหตุการณ์ (hit/phase/stun/defeat) จาก raid.js
*/
const V = '0.169.0-raid3';   // v1.30.0 + WebGLRenderTarget (ภาพบอสบนการ์ดจากฉากต่อสู้)
let T = null;
async function three() {
  if (!T) T = await import(`/vendor/eq-three-raid.min.js?v=${V}`);
  return T;
}

const PARTICLES = {
  forest: { color: '#C8FF7A', count: 90, speed: 0.15, size: 0.09, rise: 0.12, kind: 'firefly' },
  volcano: { color: '#FF8A2A', count: 140, speed: 0.4, size: 0.07, rise: 0.9, kind: 'ember' },
  frost: { color: '#E8F8FF', count: 220, speed: 0.5, size: 0.06, rise: -0.7, kind: 'snow' },
  'frost-xmas': { color: '#FFFFFF', count: 280, speed: 0.6, size: 0.065, rise: -0.8, kind: 'snow' },
  'shadow-tower': { color: '#C4A5FF', count: 120, speed: 0.22, size: 0.08, rise: 0.35, kind: 'firefly' },   // v1.27.1 ละอองเวทม่วงลอยขึ้นช้า ๆ
  // v1.27.1 ฉากของบอสชุดที่ 2
  celestial: { color: '#FFE9A8', count: 110, speed: 0.18, size: 0.08, rise: 0.25, kind: 'firefly' },
  ruins: { color: '#E5CB98', count: 120, speed: 0.35, size: 0.05, rise: 0.05, kind: 'ember' },
  abyss: { color: '#9FF3FF', count: 150, speed: 0.2, size: 0.07, rise: 0.45, kind: 'firefly' },
  'flame-palace': { color: '#FFB347', count: 160, speed: 0.45, size: 0.07, rise: 1.0, kind: 'ember' },
  'void-throne': { color: '#A5B4FC', count: 140, speed: 0.15, size: 0.06, rise: -0.2, kind: 'firefly' },
  ascension: { color: '#FCE7F3', count: 130, speed: 0.25, size: 0.08, rise: 0.4, kind: 'firefly' },
  clocktower: { color: '#FFE9A8', count: 130, speed: 0.2, size: 0.07, rise: 0.3, kind: 'firefly' },   // v1.43.0 ประกายทองลอยขึ้นช้า ๆ (ลานหอนาฬิกาเที่ยงคืน)
};
const SKY = {
  forest: { bg: '#0E1F1A', fog: '#16302A', hemi: ['#BFEFD0', '#20301C'], key: '#FFF0D2', rim: '#9CFF7A', exposure: 1.05 },
  volcano: { bg: '#1A0B07', fog: '#2A1009', hemi: ['#FFB08A', '#1A0A06'], key: '#FFC48A', rim: '#FF6A1A', exposure: 1.1 },
  frost: { bg: '#0C1A2E', fog: '#1B3350', hemi: ['#D8F0FF', '#22364A'], key: '#E6F4FF', rim: '#7FD8FF', exposure: 1.0 },
  'frost-xmas': { bg: '#0A1328', fog: '#15284A', hemi: ['#D8E8FF', '#1A2440'], key: '#FFE8C0', rim: '#7FD8FF', exposure: 0.95 },
  'shadow-tower': { bg: '#0D0A1A', fog: '#1B1433', hemi: ['#DCD0FF', '#140F24'], key: '#EDE4FF', rim: '#A78BFA', exposure: 1.1 },
  celestial: { bg: '#2A2440', fog: '#4A3F66', hemi: ['#FFF3D6', '#3A2F55'], key: '#FFF0D2', rim: '#FFD978', exposure: 1.05 },
  ruins: { bg: '#2B2015', fog: '#4A3826', hemi: ['#FFE6C0', '#2A1E12'], key: '#FFE2B0', rim: '#7FFFE4', exposure: 1.05 },
  abyss: { bg: '#041824', fog: '#0B3346', hemi: ['#B8F2FF', '#05141E'], key: '#CFF6FF', rim: '#38BDF8', exposure: 1.1 },
  'flame-palace': { bg: '#1E0806', fog: '#3A110A', hemi: ['#FFC9A0', '#200805'], key: '#FFD8A8', rim: '#FB923C', exposure: 1.1 },
  'void-throne': { bg: '#05040C', fog: '#110F26', hemi: ['#C7CCFF', '#07060F'], key: '#E0E7FF', rim: '#818CF8', exposure: 1.15 },
  ascension: { bg: '#2B1F38', fog: '#4E3A63', hemi: ['#FFF0FB', '#2A1F33'], key: '#FFF5FD', rim: '#F0ABFC', exposure: 1.0 },
  clocktower: { bg: '#070B26', fog: '#141E58', hemi: ['#DCE6FF', '#0B1240'], key: '#FFF0D2', rim: '#9CC8FF', exposure: 1.1 },
};
const ELEMENT_FX = { vocab: '#7CE3FF', context: '#9BFFB0', grammar: '#C9A2FF', error: '#FFB36B', reading: '#FFE07A', listening: '#FF9EC7' };


/* ====================================================================
   v1.30.0 บอสประกอบจากชิ้นส่วน (Lv11+) — ข้อมูลชิ้นส่วนจากเซิร์ฟเวอร์ (config/raidProcBoss.js)
   ลำตัว · หัว · เขา · ปีก · หาง สร้างจาก primitive ของ three.js · ท่าทาง = AnimationClip ชื่อเดียวกับโมเดล GLB
   (idle · enrage · stun · spawn · hit · prepare · attack · special · phase · death) → ระบบท่าทางเดิมใช้ได้ทันที
   ทุกท่ามี track ของทุกชิ้นที่ขยับ (rig · head · wingL · wingR · tail) → สลับท่าแล้วไม่ค้างท่าเก่า
   ==================================================================== */

/** v1.30.0 ประกอบบอสจากชิ้นส่วนที่ปั้นใน Blender (boss-parts.glb) · ย้อมสีตามพาเลตของเลเวล (สีพาเลต × ลายเทาจาก Vertex Color)
    คืนโครงเดียวกับ buildProcBoss (rig · head · wingL · wingR · tail + ท่าทาง) → ใช้ระบบท่าทาง/เอฟเฟกต์เดิมได้ทั้งหมด */
function assembleProcBoss(t, parts, p) {
  const c = p.palette;
  const REGION = {
    pri: { color: c.primary, rough: 0.62, metal: 0.08 }, sec: { color: c.secondary, rough: 0.7, metal: 0.05 },
    acc: { color: c.accent, rough: 0.35, metal: 0.35 }, glow: { color: c.glow, rough: 0.25, emissive: c.glow, k: 1.4 }, eye: { color: c.eye, rough: 0.2, emissive: c.eye, k: 3.2 },
  };
  const mats = {};
  const matOf = (r) => {
    if (mats[r]) return mats[r];
    const d = REGION[r] || REGION.pri;
    mats[r] = new t.MeshStandardMaterial({ color: d.color, vertexColors: true, roughness: d.rough, metalness: d.metal || 0, side: t.DoubleSide,
      ...(d.emissive ? { emissive: new t.Color(d.emissive), emissiveIntensity: d.k } : {}) });
    return mats[r];
  };
  const pick = (prefix) => {
    const out = [];
    parts.traverse((o) => {
      if (!o.isMesh || !o.name.startsWith(prefix)) return;
      const r = o.name.slice(prefix.length).replace(/[^a-z].*$/, '');
      const m = new t.Mesh(o.geometry.clone(), matOf(r));
      m.name = o.name; m.position.copy(o.position); m.quaternion.copy(o.quaternion); m.scale.copy(o.scale); m.frustumCulled = false;
      out.push(m);
    });
    return out;
  };
  const at = (name, fallback) => { const e = parts.getObjectByName(name); return e ? e.position.clone() : new t.Vector3(...fallback); };
  const root = new t.Group(); root.name = 'procBoss';
  const rig = new t.Group(); rig.name = 'rig'; root.add(rig);
  pick(`body-${p.body}-`).forEach((m) => rig.add(m));
  const bp = `body-${p.body}--`;
  const chest = new t.Object3D(); chest.name = 'chest'; chest.position.copy(at(`${bp}chest`, [0, 2, 0.5])); rig.add(chest);
  const head = new t.Group(); head.name = 'head'; head.position.copy(at(`${bp}head`, [0, 3, 0.4])); rig.add(head);
  // v1.30.0 หัว: ขนาดตามความกว้างลำตัว (เดิมคูณคงที่ → หัวจิ๋วบนโกเลม/ยักษ์) · เขา: ฐานวางบนผิวหัวจริงทุกแบบ (เดิมลอย)
  const hs = new t.Group(); head.add(hs);   // ท่าทางหมุนที่ head
  const headMeshes = pick(`head-${p.head}-`);
  const pts = [];
  const v = new t.Vector3();
  const box = (ms) => { const bb = new t.Box3(); ms.forEach((m) => { m.updateMatrix(); const pa = m.geometry.attributes.position; for (let i = 0; i < pa.count; i += 1) bb.expandByPoint(v.fromBufferAttribute(pa, i).applyMatrix4(m.matrix)); }); return bb; };
  if (p.head === 'crown') {   // มงกุฎ: ลูกหัวจริง (metaball) เล็กกว่ารัศมีที่ออกแบบ → ย่อวงมงกุฎ + วางลงบนกระหม่อมให้แนบหัว
    const pri = headMeshes.filter((m) => /-pri/.test(m.name)); const deco = headMeshes.filter((m) => /-(acc|glow)/.test(m.name));
    const pb = box(pri); const band = box(headMeshes.filter((m) => /-acc/.test(m.name)));
    if (!pb.isEmpty() && !band.isEmpty()) {
      const r = (pb.max.x - pb.min.x) / 2; const k = Math.min(1, (r * 0.92) / Math.max(0.05, (band.max.x - band.min.x) / 2));
      const dy = (pb.max.y - (pb.max.y - pb.min.y) * 0.16) - (band.min.y + band.max.y) / 2 * k;
      deco.forEach((m) => { m.position.multiplyScalar(k); m.scale.multiplyScalar(k); m.position.y += dy; });
    }
  }
  headMeshes.forEach((m) => { m.updateMatrix(); const pa = m.geometry.attributes.position; for (let i = 0; i < pa.count; i += 1) pts.push(v.fromBufferAttribute(pa, i).applyMatrix4(m.matrix).clone()); hs.add(m); });
  const hb = box(headMeshes);
  const hw = Math.max(0.2, (hb.max.x - hb.min.x) / 2); const hh = Math.max(0.3, hb.max.y - hb.min.y);
  const bodyBox = box(rig.children.filter((o) => o.isMesh));
  const bodyW = Math.max(1, bodyBox.max.x - bodyBox.min.x);
  const hsS = p.body === 'serpent' ? 1.75 : Math.min(2.4, Math.max(1.25, (bodyW * 0.34) / (hw * 2)));
  hs.scale.setScalar(hsS);
  /** ความสูงผิวบนของหัวที่ตำแหน่ง x (ช่วงกลางหัวตามแกน z) */
  const topAt = (x) => {
    let best = -Infinity; let tol = 0.05;
    while (best === -Infinity && tol < 0.6) { for (const q of pts) if (Math.abs(q.x - x) < tol && q.z < hb.max.z - 0.05 && q.y > best) best = q.y; tol *= 1.6; }
    return best === -Infinity ? hb.max.y : best;
  };
  if (p.horns !== 'none') {
    // [ครึ่งช่วงฐาน x, ความสูงฐาน y, สัดส่วนครึ่งหัวที่ฐานควรอยู่] ในพิกัดชิ้นเขาเดิม
    const HB = { ram: [0.25, 0.3, 0.62], spikes: [0.3, 0.3, 0.55], antlers: [0.22, 0.35, 0.5], crescent: [0.6, 0.39, 1.3], unicorn: [0, 0.38, 0] }[p.horns] || [0.25, 0.3, 0.6];
    const [bx, by, k] = HB;
    const s = Math.min(1.3, Math.max(0.45, bx ? (hw * k) / bx : hw / 0.4));
    const baseX = bx * s;
    // ฐานจมลงใต้ผิวหัว 18% ของความสูงหัว (กันเห็นช่องว่าง) · จันทร์เสี้ยว: ปลายทั้งสองฝังข้างหัวระดับกลางค่อนบน
    const ty = p.horns === 'crescent' ? hb.min.y + hh * 0.45 : Math.min(topAt(baseX), topAt(-baseX)) - hh * 0.18;
    const hg = new t.Group(); hg.name = 'horns'; hg.scale.setScalar(s); hg.position.set(0, ty - by * s, 0);
    pick(`horns-${p.horns}-`).forEach((m) => hg.add(m));
    hs.add(hg);
  }
  const wingL = new t.Group(); wingL.name = 'wingL'; wingL.position.copy(at(`${bp}wingL`, [-0.8, 2.4, -0.3])); rig.add(wingL);
  const wingR = new t.Group(); wingR.name = 'wingR'; wingR.position.copy(at(`${bp}wingR`, [0.8, 2.4, -0.3])); rig.add(wingR);
  if (p.wings !== 'none') {
    pick(`wings-${p.wings}-`).forEach((m) => wingL.add(m));
    const mirror = new t.Group(); mirror.scale.x = -1; wingR.add(mirror);   // ปีกขวา = สะท้อนปีกซ้าย
    pick(`wings-${p.wings}-`).forEach((m) => mirror.add(m));
  }
  const tail = new t.Group(); tail.name = 'tail'; tail.position.copy(at(`${bp}tail`, [0, 1.3, -1.1])); rig.add(tail);
  if (p.tail !== 'none') pick(`tail-${p.tail}-`).forEach((m) => tail.add(m));
  return { root, clips: procClips(t, p), chest, head };
}

function buildProcBoss(t, p) {
  const c = p.palette;
  const mat = (color, o = {}) => new t.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.12, ...o });
  const glowMat = (color, k = 2.2) => new t.MeshStandardMaterial({ color, emissive: new t.Color(color), emissiveIntensity: k, roughness: 0.3 });
  const M = { pri: mat(c.primary), sec: mat(c.secondary), acc: mat(c.accent, { metalness: 0.3 }), glow: glowMat(c.glow, 1.6), eye: glowMat(c.eye, 3) };
  const mesh = (g, m, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => { const o = new t.Mesh(g, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.castShadow = false; return o; };
  const root = new t.Group(); root.name = 'procBoss';
  const rig = new t.Group(); rig.name = 'rig'; root.add(rig);
  const chest = new t.Object3D(); chest.name = 'chest';
  const head = new t.Group(); head.name = 'head';
  const wingL = new t.Group(); wingL.name = 'wingL'; const wingR = new t.Group(); wingR.name = 'wingR';
  const tail = new t.Group(); tail.name = 'tail';
  const S = new t.SphereGeometry(1, 28, 20); const B = new t.BoxGeometry(1, 1, 1); const C = new t.CylinderGeometry(1, 1, 1, 18); const K = new t.ConeGeometry(1, 1, 18);
  let headAt = [0, 3, 0.4]; let chestY = 2; let shoulder = [0.9, 2.4, -0.3]; let tailAt = [0, 1.3, -1.1];
  switch (p.body) {
    case 'beast':
      rig.add(mesh(S, M.pri, 0, 1.55, 0, 1.25, 0.95, 1.55));
      [[-0.75, 0.9], [0.75, 0.9], [-0.75, -0.9], [0.75, -0.9]].forEach(([x, z]) => rig.add(mesh(C, M.sec, x, 0.55, z, 0.26, 1.1, 0.26)));
      headAt = [0, 2.45, 1.35]; chestY = 1.7; shoulder = [0.85, 2.2, 0.1]; tailAt = [0, 1.6, -1.45]; break;
    case 'wyrm':
      rig.add(mesh(S, M.pri, 0, 1.6, -0.2, 1.15, 1.05, 1.35));
      { const n = mesh(C, M.pri, 0, 2.55, 0.55, 0.38, 1.6, 0.38); n.rotation.x = 0.55; rig.add(n); }
      [[-0.65, 0.5], [0.65, 0.5], [-0.65, -0.8], [0.65, -0.8]].forEach(([x, z]) => rig.add(mesh(C, M.sec, x, 0.5, z, 0.24, 1.0, 0.24)));
      headAt = [0, 3.35, 1.05]; chestY = 1.8; shoulder = [0.8, 2.3, -0.3]; tailAt = [0, 1.4, -1.45]; break;
    case 'golem':
      rig.add(mesh(B, M.pri, 0, 2.15, 0, 1.9, 1.7, 1.2));
      rig.add(mesh(B, M.sec, -1.3, 2.0, 0, 0.6, 1.6, 0.6)); rig.add(mesh(B, M.sec, 1.3, 2.0, 0, 0.6, 1.6, 0.6));
      rig.add(mesh(B, M.sec, -0.5, 0.65, 0, 0.6, 1.3, 0.6)); rig.add(mesh(B, M.sec, 0.5, 0.65, 0, 0.6, 1.3, 0.6));
      rig.add(mesh(S, M.glow, 0, 2.2, 0.62, 0.22, 0.22, 0.12));
      headAt = [0, 3.35, 0.1]; chestY = 2.2; shoulder = [1.0, 2.7, -0.4]; tailAt = [0, 1.4, -0.7]; break;
    case 'serpent':
      for (let k = 0; k < 9; k += 1) { const a = k / 8; rig.add(mesh(S, k % 2 ? M.pri : M.sec, Math.sin(a * 5) * 0.9 * (1 - a), 0.45 + a * 2.5, -1.4 + a * 1.6, 0.62 - a * 0.18, 0.62 - a * 0.18, 0.62 - a * 0.18)); }
      headAt = [0, 3.25, 0.45]; chestY = 2.2; shoulder = [0.55, 2.6, 0.0]; tailAt = [0.9, 0.5, -1.4]; break;
    case 'wraith':
      { const robe = mesh(K, M.pri, 0, 1.9, 0, 1.15, 2.7, 1.15); robe.rotation.x = Math.PI; rig.add(robe); }
      rig.add(mesh(S, M.sec, 0, 2.9, 0, 0.85, 0.5, 0.7));
      rig.add(mesh(C, M.sec, -0.95, 2.4, 0.2, 0.18, 1.2, 0.18)); rig.add(mesh(C, M.sec, 0.95, 2.4, 0.2, 0.18, 1.2, 0.18));
      headAt = [0, 3.4, 0.1]; chestY = 2.5; shoulder = [0.7, 2.9, -0.3]; tailAt = [0, 0.8, -0.6]; break;
    default:   // colossus
      { const tor = mesh(C, M.pri, 0, 2.05, 0, 1.15, 1.9, 0.9); tor.geometry = new t.CylinderGeometry(1, 0.75, 1, 18); rig.add(tor); }
      rig.add(mesh(S, M.sec, -1.45, 2.6, 0, 0.45, 0.45, 0.45)); rig.add(mesh(S, M.sec, 1.45, 2.6, 0, 0.45, 0.45, 0.45));
      rig.add(mesh(C, M.sec, -1.5, 1.75, 0.1, 0.36, 1.6, 0.36)); rig.add(mesh(C, M.sec, 1.5, 1.75, 0.1, 0.36, 1.6, 0.36));
      rig.add(mesh(B, M.sec, -0.5, 0.55, 0, 0.62, 1.1, 0.7)); rig.add(mesh(B, M.sec, 0.5, 0.55, 0, 0.62, 1.1, 0.7));
      headAt = [0, 3.55, 0]; chestY = 2.3; shoulder = [1.0, 2.9, -0.4]; tailAt = [0, 1.2, -0.7];
  }
  chest.position.set(0, chestY, 0.3); rig.add(chest);
  // หัว
  head.position.set(...headAt); rig.add(head);
  const eyes = (y = 0.08, z = 0.48, gap = 0.2, r = 0.09) => { head.add(mesh(S, M.eye, -gap, y, z, r, r * 0.7, r)); head.add(mesh(S, M.eye, gap, y, z, r, r * 0.7, r)); };
  switch (p.head) {
    case 'dragon': head.add(mesh(S, M.pri, 0, 0, 0, 0.55, 0.48, 0.6)); { const sn = mesh(K, M.pri, 0, -0.08, 0.7, 0.32, 0.7, 0.32); sn.rotation.x = Math.PI / 2; head.add(sn); } eyes(0.15, 0.4, 0.24); break;
    case 'skull': head.add(mesh(S, mat(c.glow, { roughness: 0.4 }), 0, 0, 0, 0.55, 0.55, 0.55)); head.add(mesh(B, mat(c.glow), 0, -0.45, 0.15, 0.55, 0.22, 0.45));
      head.add(mesh(S, M.sec, -0.2, 0.05, 0.45, 0.13, 0.13, 0.06)); head.add(mesh(S, M.sec, 0.2, 0.05, 0.45, 0.13, 0.13, 0.06)); eyes(0.05, 0.5, 0.2, 0.05); break;
    case 'mask': { const m = mesh(new t.CylinderGeometry(0.6, 0.45, 0.25, 6), M.acc, 0, 0, 0.25); m.rotation.x = Math.PI / 2; head.add(m); head.add(mesh(S, M.sec, 0, 0, -0.1, 0.5, 0.5, 0.45)); eyes(0.1, 0.4, 0.2, 0.08); break; }
    case 'beak': head.add(mesh(S, M.pri, 0, 0, 0, 0.5, 0.5, 0.5)); { const bk = mesh(K, M.acc, 0, -0.1, 0.62, 0.18, 0.55, 0.18); bk.rotation.x = Math.PI / 2; head.add(bk); } eyes(0.15, 0.38, 0.22); break;
    case 'cyclops': head.add(mesh(S, M.pri, 0, 0, 0, 0.6, 0.6, 0.6)); head.add(mesh(S, M.eye, 0, 0.05, 0.5, 0.24, 0.24, 0.14)); break;
    default: head.add(mesh(B, M.pri, 0, 0, 0, 0.85, 0.8, 0.8)); for (let k = 0; k < 5; k += 1) { const a = (k / 5) * Math.PI * 2; head.add(mesh(K, M.glow, Math.cos(a) * 0.36, 0.6, Math.sin(a) * 0.36, 0.1, 0.4, 0.1)); } eyes(0.05, 0.42, 0.2);
  }
  // เขา
  switch (p.horns) {
    case 'ram': [-1, 1].forEach((sd) => { const h = mesh(new t.TorusGeometry(0.32, 0.09, 10, 24, Math.PI * 1.4), M.acc, sd * 0.42, 0.25, -0.05); h.rotation.set(0, sd * Math.PI / 2, sd * 0.4); head.add(h); }); break;
    case 'spikes': for (let k = -2; k <= 2; k += 1) { const h = mesh(K, M.acc, k * 0.17, 0.55 - Math.abs(k) * 0.05, -0.05, 0.07, 0.5 - Math.abs(k) * 0.08, 0.07); h.rotation.z = -k * 0.25; head.add(h); } break;
    case 'antlers': [-1, 1].forEach((sd) => { const a = new t.Group(); a.position.set(sd * 0.28, 0.4, -0.05); a.rotation.z = -sd * 0.55;
      a.add(mesh(C, M.acc, 0, 0.35, 0, 0.05, 0.7, 0.05)); const b1 = mesh(C, M.acc, sd * 0.15, 0.45, 0, 0.04, 0.35, 0.04); b1.rotation.z = -sd * 0.9; a.add(b1); const b2 = mesh(C, M.acc, -sd * 0.08, 0.62, 0, 0.04, 0.3, 0.04); b2.rotation.z = sd * 0.6; a.add(b2); head.add(a); }); break;
    case 'crescent': { const h = mesh(new t.TorusGeometry(0.55, 0.07, 10, 30, Math.PI), M.glow, 0, 0.45, -0.1); h.rotation.z = 0; head.add(h); break; }
    case 'unicorn': { const h = mesh(K, M.glow, 0, 0.75, 0.2, 0.08, 0.9, 0.08); h.rotation.x = 0.35; head.add(h); break; }
    default:
  }
  // ปีก (pivot ที่ไหล่)
  wingL.position.set(-shoulder[0], shoulder[1], shoulder[2]); wingR.position.set(shoulder[0], shoulder[1], shoulder[2]);
  rig.add(wingL); rig.add(wingR);
  const addWing = (g, sd) => {
    switch (p.wings) {
      case 'bat': { const sh = new t.Shape(); sh.moveTo(0, 0); sh.quadraticCurveTo(1.0, 1.3, 2.2, 1.0); sh.lineTo(1.9, 0.5); sh.lineTo(2.1, 0.0); sh.lineTo(1.5, -0.2); sh.lineTo(1.4, -0.7); sh.quadraticCurveTo(0.8, -0.4, 0, -0.6); sh.lineTo(0, 0);
        const m = new t.Mesh(new t.ShapeGeometry(sh, 10), new t.MeshStandardMaterial({ color: c.secondary, roughness: 0.7, side: t.DoubleSide })); m.scale.set(sd * 1, 1, 1); m.rotation.y = sd * 0.25; g.add(m); break; }
      case 'feather': for (let k = 0; k < 5; k += 1) { const f = mesh(S, k % 2 ? M.pri : M.acc, sd * (0.5 + k * 0.32), 0.25 + k * 0.12, -0.1, 0.16, 0.85 - k * 0.06, 0.06); f.rotation.z = -sd * (0.6 + k * 0.18); g.add(f); } break;
      case 'crystal': for (let k = 0; k < 3; k += 1) { const f = mesh(new t.OctahedronGeometry(1, 0), new t.MeshStandardMaterial({ color: c.glow, emissive: new t.Color(c.accent), emissiveIntensity: 0.8, transparent: true, opacity: 0.85, roughness: 0.15 }), sd * (0.6 + k * 0.45), 0.4 + k * 0.25, -0.1, 0.18, 0.75, 0.1); f.rotation.z = -sd * (0.7 + k * 0.2); g.add(f); } break;
      case 'flame': for (let k = 0; k < 4; k += 1) { const f = mesh(K, new t.MeshStandardMaterial({ color: c.accent, emissive: new t.Color(c.accent), emissiveIntensity: 1.8, transparent: true, opacity: 0.8 }), sd * (0.45 + k * 0.35), 0.5 + k * 0.08, -0.1, 0.2, 1.0 - k * 0.12, 0.08); f.rotation.z = -sd * (0.5 + k * 0.25); g.add(f); } break;
      default:
    }
  };
  addWing(wingL, -1); addWing(wingR, 1);
  // หาง (pivot ด้านหลัง)
  tail.position.set(...tailAt); rig.add(tail);
  switch (p.tail) {
    case 'spike': for (let k = 0; k < 4; k += 1) { const sg = mesh(K, k === 3 ? M.acc : M.sec, 0, 0.1 * k, -0.35 - k * 0.35, 0.22 - k * 0.04, 0.5, 0.22 - k * 0.04); sg.rotation.x = -Math.PI / 2; tail.add(sg); } break;
    case 'blade': { const r = mesh(C, M.sec, 0, 0.1, -0.6, 0.12, 1.3, 0.12); r.rotation.x = Math.PI / 2 - 0.3; tail.add(r); tail.add(mesh(B, M.acc, 0, 0.35, -1.35, 0.06, 0.6, 0.55)); break; }
    case 'orb': { const r = mesh(C, M.sec, 0, 0.2, -0.6, 0.11, 1.3, 0.11); r.rotation.x = Math.PI / 2 - 0.5; tail.add(r); tail.add(mesh(S, M.glow, 0, 0.55, -1.25, 0.26, 0.26, 0.26)); break; }
    case 'whip': { const curve = new t.CatmullRomCurve3([new t.Vector3(0, 0, 0), new t.Vector3(0.3, 0.1, -0.7), new t.Vector3(-0.2, 0.3, -1.4), new t.Vector3(0.35, 0.7, -1.9)]);
      tail.add(new t.Mesh(new t.TubeGeometry(curve, 30, 0.08, 8, false), M.sec)); break; }
    default:
  }

  const clips = procClips(t, p);
  return { root, clips, chest, head };
}

/** ท่าทางของบอสประกอบ (ชื่อเดียวกับคลิปใน GLB) — ทุกท่ามี track ครบทุกชิ้นที่ขยับ */
function procClips(t, p) {
  // ---------- ท่าทาง ----------
  const flapBase = p.wings === 'none' ? 0 : 0.18;
  const base = { rp: [0, 0, 0], rr: [0, 0, 0], rs: 1, head: [0, 0, 0], wing: 0, tail: 0 };
  const q = (e) => new t.Quaternion().setFromEuler(new t.Euler(e[0], e[1], e[2])).toArray();
  function clip(name, dur, keys) {
    const times = keys.map((k) => k.t * dur);
    const full = keys.map((k) => ({ ...base, ...k }));
    const tracks = [
      new t.VectorKeyframeTrack('rig.position', times, full.flatMap((k) => k.rp)),
      new t.QuaternionKeyframeTrack('rig.quaternion', times, full.flatMap((k) => q(k.rr))),
      new t.VectorKeyframeTrack('rig.scale', times, full.flatMap((k) => [k.rs, k.rs, k.rs])),
      new t.QuaternionKeyframeTrack('head.quaternion', times, full.flatMap((k) => q(k.head))),
      new t.QuaternionKeyframeTrack('wingL.quaternion', times, full.flatMap((k) => q([0, -0.25, -(flapBase + k.wing)]))),   // กวาดไปด้านหลังเล็กน้อย
      new t.QuaternionKeyframeTrack('wingR.quaternion', times, full.flatMap((k) => q([0, 0.25, flapBase + k.wing]))),
      new t.QuaternionKeyframeTrack('tail.quaternion', times, full.flatMap((k) => q([0, k.tail, 0]))),
    ];
    return new t.AnimationClip(name, dur, tracks);
  }
  const clips = [
    clip('idle', 3, [{ t: 0 }, { t: 0.25, rp: [0, 0.08, 0], head: [0.04, 0.12, 0], wing: 0.25, tail: 0.25 }, { t: 0.5, rp: [0, 0, 0], head: [0, 0, 0], wing: 0, tail: 0 }, { t: 0.75, rp: [0, 0.08, 0], head: [0.04, -0.12, 0], wing: 0.25, tail: -0.25 }, { t: 1 }]),
    clip('enrage', 1.6, [{ t: 0, rs: 1.04 }, { t: 0.25, rp: [0, 0.16, 0], rs: 1.08, head: [-0.12, 0.15, 0], wing: 0.55, tail: 0.45 }, { t: 0.5, rs: 1.04, wing: -0.1, tail: 0 }, { t: 0.75, rp: [0, 0.16, 0], rs: 1.08, head: [-0.12, -0.15, 0], wing: 0.55, tail: -0.45 }, { t: 1, rs: 1.04 }]),
    clip('stun', 2, [{ t: 0, rr: [0, 0, 0.08], head: [0.35, 0, 0.2], wing: -0.15 }, { t: 0.5, rr: [0, 0, -0.08], head: [0.35, 0, -0.2], wing: -0.15 }, { t: 1, rr: [0, 0, 0.08], head: [0.35, 0, 0.2], wing: -0.15 }]),
    clip('spawn', 1.6, [{ t: 0, rp: [0, -1.2, 0], rs: 0.05 }, { t: 0.6, rp: [0, 0.2, 0], rs: 1.12, wing: 0.6, head: [-0.3, 0, 0] }, { t: 1 }]),
    clip('hit', 0.4, [{ t: 0 }, { t: 0.35, rp: [0, 0, -0.25], rr: [-0.12, 0, 0], head: [-0.2, 0, 0] }, { t: 1 }]),
    clip('prepare', 0.8, [{ t: 0 }, { t: 1, rp: [0, 0.05, -0.2], rr: [-0.18, 0, 0], head: [-0.25, 0, 0], wing: 0.6, tail: 0.3 }]),
    clip('attack', 0.7, [{ t: 0, rp: [0, 0.05, -0.2], rr: [-0.18, 0, 0], wing: 0.6 }, { t: 0.35, rp: [0, 0, 0.7], rr: [0.22, 0, 0], head: [0.3, 0, 0], wing: -0.2 }, { t: 1 }]),
    clip('special', 1.2, [{ t: 0, rp: [0, 0.05, -0.2], rr: [-0.18, 0, 0], wing: 0.6 }, { t: 0.4, rp: [0, 0.7, 0.2], rr: [0, Math.PI, 0], rs: 1.1, wing: 0.9, tail: 0.6 }, { t: 0.7, rp: [0, 0.4, 0.4], rr: [0.1, Math.PI * 2 - 0.01, 0], wing: -0.2 }, { t: 1 }]),
    clip('phase', 1.2, [{ t: 0 }, { t: 0.4, rs: 1.2, head: [-0.45, 0, 0], wing: 0.8, rp: [0, 0.25, 0] }, { t: 1 }]),
    clip('death', 2, [{ t: 0 }, { t: 0.3, rp: [0, 0.2, 0], rr: [-0.3, 0, 0.1], head: [-0.5, 0, 0], wing: 0.5 }, { t: 1, rp: [0, -0.4, -0.6], rr: [-1.25, 0, 0.25], rs: 0.9, head: [0.6, 0, 0], wing: -0.5, tail: 0 }]),
  ];
  return clips;
}

/** v1.30.0 วางกล้องให้บอสทั้งตัวอยู่ในเฟรมจริง (คิดทั้งความสูง ความกว้าง และ HUD ด้านบน) · เผื่อท่าขยาย (enrage/phase) 14% */
function fitCamera(t, camera, box, aspect, top = 0.12, bottom = 0.06) {
  const size = box.getSize(new t.Vector3()).multiplyScalar(1.14); const c = box.getCenter(new t.Vector3());
  const tanV = Math.tan((camera.fov * Math.PI) / 360);
  const free = 1 - top - bottom;
  const d = Math.max(size.y / (2 * tanV * free), size.x / (2 * tanV * aspect * 0.88), 4) + size.z * 0.5;
  const Hv = 2 * d * tanV;
  const ly = c.y + Hv * (top - bottom) / 2;   // มองสูงกว่าจุดกลางบอส → บอสลงไปอยู่กลางพื้นที่ว่างใต้ HUD
  return { lookAt: new t.Vector3(0, ly, 0), pos: new t.Vector3(0, ly + d * 0.12, d), dist: d };
}

export async function createScene(host, opts = {}) {
  const t = await three();
  const reduced = Boolean(opts.reducedMotion);
  const quality = opts.quality || 'auto';
  const isMobile = Math.min(window.innerWidth, window.innerHeight) < 700;
  const Q = quality === 'auto' ? (isMobile ? 'medium' : 'high') : quality;
  const qMul = Q === 'high' ? 1 : Q === 'medium' ? 0.6 : 0.3;

  let renderer;
  try {
    renderer = new t.WebGLRenderer({ antialias: Q !== 'low', alpha: false, powerPreference: 'high-performance' });
  } catch (e) {
    throw new Error('webgl_unavailable');
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, Q === 'high' ? 1.75 : Q === 'medium' ? 1.35 : 1));
  renderer.outputColorSpace = t.SRGBColorSpace;
  renderer.toneMapping = t.ACESFilmicToneMapping;
  renderer.domElement.className = 'rd-canvas';
  renderer.domElement.setAttribute('aria-hidden', 'true');
  host.appendChild(renderer.domElement);

  const scene = new t.Scene();
  const camera = new t.PerspectiveCamera(38, 1, 0.1, 120);
  const pm = new t.PMREMGenerator(renderer);
  const envTex = pm.fromScene(new t.RoomEnvironment(), 0.04).texture;
  scene.environment = envTex; scene.environmentIntensity = 0.28;
  const hemi = new t.HemisphereLight('#ffffff', '#202020', 0.75); scene.add(hemi);
  const key = new t.DirectionalLight('#ffffff', 2.0); key.position.set(-5, 8, 7); scene.add(key);
  const rim = new t.DirectionalLight('#ffffff', 1.8); rim.position.set(6, 4, -6); scene.add(rim);
  const aura = new t.PointLight('#ffffff', 0, 9, 1.6); aura.position.set(0, 1.6, 0.8); scene.add(aura);

  const loader = new t.GLTFLoader(); loader.setMeshoptDecoder(t.MeshoptDecoder);
  const glowTex = makeGlowTexture(t);
  const ringTex = makeRingTexture(t);

  const S = {
    boss: null, arena: null, parts: null, partsUrl: null, mixer: null, actions: {}, current: null, bossKey: null, arenaKey: null, chest: null, head: null,
    particles: null, partCfg: null, shield: null, auraSprite: null, groundRing: null, fx: [], shake: 0, running: true, visible: true,
    lastFrame: 0, clock: new t.Clock(), phase: 1, stunned: false, defeated: false, nextAttackAt: 0, size: { w: 1, h: 1 }, onFrame: null,
    camBase: new t.Vector3(0, 2.6, 9.5), lookAt: new t.Vector3(0, 1.7, 0), dispose: null,
  };

  function glowPatch(m, glow) {
    if (!m || m.userData.rdPatched) return;
    m.userData.rdPatched = true;
    if (m.emissive && m.emissive.getHex() === 0 && glow) { m.emissive = new t.Color(glow); m.emissiveIntensity = 2.6; }
    else if (m.emissive) m.emissiveIntensity = Math.max(m.emissiveIntensity || 1, 1.6);
    if (m.vertexColors) {
      m.onBeforeCompile = (sh) => {
        sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\n#ifdef USE_COLOR_ALPHA\n totalEmissiveRadiance *= vColor.a;\n#else\n totalEmissiveRadiance *= 0.0;\n#endif');
      };
    }
  }

  function disposeObj(o) {
    if (!o) return;
    o.traverse((c) => {
      if (c.geometry) c.geometry.dispose();
      const mats = c.material ? (Array.isArray(c.material) ? c.material : [c.material]) : [];
      for (const m of mats) { for (const k of Object.keys(m)) { const v = m[k]; if (v && v.isTexture) v.dispose(); } m.dispose(); }
    });
    if (o.parent) o.parent.remove(o);
  }

  function load(url) { return new Promise((ok, no) => loader.load(url, ok, undefined, no)); }

  function applySky(arenaKey) {
    const k = SKY[arenaKey] || SKY.forest;
    scene.background = new t.Color(k.bg);
    scene.fog = new t.FogExp2(k.fog, 0.045);
    hemi.color.set(k.hemi[0]); hemi.groundColor.set(k.hemi[1]);
    key.color.set(k.key); rim.color.set(k.rim);
    renderer.toneMappingExposure = k.exposure;
  }

  function buildParticles(arenaKey) {
    if (S.particles) { S.particles.geometry.dispose(); S.particles.material.dispose(); scene.remove(S.particles); S.particles = null; }
    const cfg = PARTICLES[arenaKey] || PARTICLES.forest;
    const n = Math.round(cfg.count * qMul * (reduced ? 0.4 : 1));
    if (n < 4) return;
    const g = new t.BufferGeometry();
    const pos = new Float32Array(n * 3); const seed = new Float32Array(n);
    for (let i = 0; i < n; i += 1) {
      const a = Math.random() * Math.PI * 2; const r = 1.5 + Math.random() * 9;
      pos[i * 3] = Math.cos(a) * r; pos[i * 3 + 1] = Math.random() * 7; pos[i * 3 + 2] = Math.sin(a) * r - 1;
      seed[i] = Math.random() * 100;
    }
    g.setAttribute('position', new t.BufferAttribute(pos, 3));
    const m = new t.PointsMaterial({ color: cfg.color, size: cfg.size * (Q === 'low' ? 1.4 : 1), map: glowTex, transparent: true, depthWrite: false, blending: t.AdditiveBlending, sizeAttenuation: true, fog: true });
    S.particles = new t.Points(g, m); S.particles.userData.seed = seed; S.particles.frustumCulled = false;
    S.partCfg = cfg;
    scene.add(S.particles);
  }

  function frame() {
    const box = new t.Box3().setFromObject(S.boss);
    const size = box.getSize(new t.Vector3()); const c = box.getCenter(new t.Vector3());
    const h = Math.max(size.y, size.x * 0.75, 2.5);
    const aspect = S.size.w / Math.max(1, S.size.h);
    // v1.30.0 พื้นที่ด้านบนถูก HUD (ชิป + แถบ HP) บัง ~80px → เว้นที่ให้หัว/เขาบอสไม่จมใต้ HUD
    const top = Math.min(0.3, Math.max(0.12, 84 / Math.max(1, S.size.h)));
    const fit = fitCamera(t, camera, box, aspect, top, 0.06);
    S.lookAt.copy(fit.lookAt); S.camBase.copy(fit.pos);
    camera.position.copy(S.camBase); camera.lookAt(S.lookAt);
    aura.position.set(0, c.y, 1.2);
    if (S.auraSprite) { S.auraSprite.position.set(0, c.y * 0.9, -0.4); S.auraSprite.scale.setScalar(h * 1.6); }
    if (S.shield) { S.shield.position.set(0, c.y, 0); S.shield.scale.setScalar(h * 0.62); }
  }

  /** โหลดบอส (+ฉาก) · เรียกซ้ำด้วยบอสเดิม = ไม่โหลดใหม่ */
  async function setBoss(b) {
    if (!b || !b.assets || (!b.assets.boss && !b.proc)) throw new Error('no_model');
    const arenaKey = b.arena;
    if (S.arenaKey !== arenaKey && b.assets.arena) {
      const ga = await load(b.assets.arena);
      disposeObj(S.arena); S.arena = ga.scene; S.arenaKey = arenaKey;
      S.arena.traverse((o) => { if (o.isMesh) { glowPatch(o.material, null); o.matrixAutoUpdate = false; o.updateMatrix(); } });
      scene.add(S.arena);
      applySky(arenaKey);
      buildParticles(arenaKey);
    }
    const bossKey = b.proc ? `proc:${b.proc.level}:${b.proc.sig}` : b.assets.boss;
    if (S.bossKey === bossKey) return;
    let g;
    if (b.proc) {
      let pb = null;
      if (b.assets.parts) {   // ชิ้นส่วน Blender (โหลดครั้งเดียว · cache ตลอดอายุหน้า)
        try { if (!S.parts || S.partsUrl !== b.assets.parts) { S.parts = (await load(b.assets.parts)).scene; S.partsUrl = b.assets.parts; } pb = assembleProcBoss(t, S.parts, b.proc); } catch (_) { pb = null; }
      }
      if (!pb) pb = buildProcBoss(t, b.proc);   // สำรอง: รูปทรงพื้นฐานจากโค้ด (ถ้าโหลดไฟล์ชิ้นส่วนไม่ได้)
      g = { scene: pb.root, animations: pb.clips, chest: pb.chest, head: pb.head };
    } else g = await load(bossKey);
    if (S.mixer) S.mixer.stopAllAction();
    disposeObj(S.boss);
    S.boss = g.scene; S.bossKey = bossKey; S.actions = {}; S.current = null; S.chest = g.chest || null; S.head = g.head || null;
    S.boss.traverse((o) => {
      if (o.isMesh) { o.frustumCulled = false; if (!b.proc) glowPatch(o.material, b.glow); }   // v1.30.0 บอสประกอบตั้งค่าเรืองแสงเองแล้ว
      if (o.isBone && /chest/i.test(o.name)) S.chest = o;
      if (o.isBone && /^head$/i.test(o.name)) S.head = o;
    });
    scene.add(S.boss);
    S.mixer = new t.AnimationMixer(S.boss);
    for (const clip of g.animations) {
      const a = S.mixer.clipAction(clip);
      const once = !['idle', 'enrage', 'stun'].includes(clip.name);
      a.setLoop(once ? t.LoopOnce : t.LoopRepeat, once ? 1 : Infinity);
      a.clampWhenFinished = once;
      S.actions[clip.name] = a;
    }
    S.mixer.addEventListener('finished', (e) => { if (e.action === S.actions.death) return; if (e.action === S.current) settle(); });
    aura.color.set(b.glow || '#ffffff');
    if (!S.auraSprite) {
      S.auraSprite = new t.Sprite(new t.SpriteMaterial({ map: glowTex, color: b.glow || '#ffffff', transparent: true, opacity: 0.22, depthWrite: false, blending: t.AdditiveBlending, fog: false }));
      scene.add(S.auraSprite);
    } else S.auraSprite.material.color.set(b.glow || '#ffffff');
    if (!S.groundRing) {
      S.groundRing = new t.Mesh(new t.PlaneGeometry(1, 1), new t.MeshBasicMaterial({ map: ringTex, color: b.glow || '#ffffff', transparent: true, opacity: 0.55, depthWrite: false, blending: t.AdditiveBlending }));
      S.groundRing.rotation.x = -Math.PI / 2; S.groundRing.position.y = 0.03; S.groundRing.scale.setScalar(6.5);
      scene.add(S.groundRing);
    } else S.groundRing.material.color.set(b.glow || '#ffffff');
    if (!S.shield) {
      S.shield = new t.Mesh(new t.IcosahedronGeometry(1, 2), new t.MeshBasicMaterial({ color: '#9fe6ff', transparent: true, opacity: 0.0, wireframe: true, depthWrite: false, blending: t.AdditiveBlending }));
      scene.add(S.shield);
    }
    resize();
    frame();
  }

  function play(name, { fade = 0.25, force = false } = {}) {
    const a = S.actions[name];
    if (!a || (S.current === a && !force)) return;
    a.reset(); a.enabled = true; a.setEffectiveWeight(1); a.setEffectiveTimeScale(name === 'enrage' ? 1.25 : 1);
    if (S.current && S.current !== a) S.current.crossFadeTo(a, reduced ? 0.05 : fade, false);
    a.play();
    S.current = a;
  }
  /** กลับท่าพื้นฐานตามสถานะ */
  function settle() {
    if (S.defeated) return;
    play(S.stunned ? 'stun' : S.phase >= 3 ? 'enrage' : 'idle', { fade: 0.35 });
  }

  function setState(st) {
    if (!st) return;
    const prevPhase = S.phase;
    S.phase = st.phase || 1;
    const stunned = Boolean(st.stunUntil && new Date(st.stunUntil).getTime() > Date.now());
    const shieldUp = Boolean(st.shield && st.shield.up);
    if (S.shield) S.shield.userData.target = shieldUp ? 0.28 : 0;
    const dead = st.status === 'defeated' || st.status === 'settled';
    if (dead && !S.defeated) { S.defeated = true; play('death', { fade: 0.2 }); victory(st.glow); return; }
    if (!dead && S.defeated) { S.defeated = false; }
    if (st.status === 'preparing') { play('spawn', { force: !S.current }); return; }
    if (stunned !== S.stunned) { S.stunned = stunned; if (stunned) play('stun', { fade: 0.15 }); else settle(); }
    if (S.phase > prevPhase && S.current) { play('phase', { force: true, fade: 0.15 }); bump(0.6); }
    if (!S.current) play(st.status === 'active' ? (S.phase >= 3 ? 'enrage' : 'idle') : 'idle');
  }

  /** ฉากโจมตีของบอส (เป็นจังหวะ · ไม่หักอะไรผู้เล่น) */
  function bossMove(kind) {
    if (S.defeated || S.stunned || !S.actions.prepare) return;
    play('prepare', { force: true, fade: 0.2 });
    setTimeout(() => { if (!S.defeated && !S.stunned) { play(kind, { force: true, fade: 0.1 }); setTimeout(() => bump(kind === 'special' ? 0.55 : 0.3), 280); } }, reduced ? 200 : 800);
  }

  function chestWorld() {
    const v = new t.Vector3();
    if (S.chest) S.chest.getWorldPosition(v); else v.set(0, 1.8, 0);
    return v;
  }

  /** ผู้เล่น (เรา/คนอื่น) โจมตีโดน: ลูกพลังจากกล้อง → แรงกระแทกที่บอส */
  function hit({ amount = 0, kind = 'normal', qtype = 'vocab', mine = false } = {}) {
    if (!S.boss) return;
    const col = kind === 'critical' ? '#FFD54A' : kind === 'shield' || kind === 'break' ? '#9FE6FF' : kind === 'team' ? '#FF8AE2' : (ELEMENT_FX[qtype] || '#FFFFFF');
    const target = chestWorld().add(new t.Vector3((Math.random() - 0.5) * 0.9, (Math.random() - 0.3) * 0.8, 0.6));
    const done = () => {
      burst(target, col, kind === 'critical' ? 2.2 : kind === 'break' ? 2.6 : 1.2);
      if (!S.defeated && !S.stunned && S.current !== S.actions.phase && S.current !== S.actions.attack && S.current !== S.actions.special && (mine || Math.random() < 0.35)) play('hit', { force: true, fade: 0.08 });
      if (mine) bump(kind === 'critical' ? 0.35 : 0.15);
      if (kind === 'break' && S.shield) S.shield.userData.shatter = 1;
    };
    if (mine && !reduced) projectile(col, target, done); else done();
  }

  function projectile(col, target, done) {
    const sp = new t.Sprite(new t.SpriteMaterial({ map: glowTex, color: col, transparent: true, depthWrite: false, blending: t.AdditiveBlending, fog: false }));
    sp.scale.setScalar(0.9);
    const from = camera.position.clone().add(new t.Vector3(0.6, -1.2, -1.2));
    sp.position.copy(from); scene.add(sp);
    S.fx.push({ kind: 'proj', obj: sp, from, to: target, t: 0, dur: 0.32, done });
  }
  function burst(at, col, scale) {
    const sp = new t.Sprite(new t.SpriteMaterial({ map: glowTex, color: col, transparent: true, depthWrite: false, blending: t.AdditiveBlending, fog: false }));
    sp.position.copy(at); sp.scale.setScalar(0.2); scene.add(sp);
    S.fx.push({ kind: 'burst', obj: sp, t: 0, dur: 0.45, max: scale });
    const ring = new t.Sprite(new t.SpriteMaterial({ map: ringTex, color: col, transparent: true, depthWrite: false, blending: t.AdditiveBlending, fog: false }));
    ring.position.copy(at); ring.scale.setScalar(0.3); scene.add(ring);
    S.fx.push({ kind: 'burst', obj: ring, t: 0, dur: 0.5, max: scale * 1.6 });
  }
  function victory(col) {
    if (reduced) return;
    for (let i = 0; i < 26; i += 1) {
      const sp = new t.Sprite(new t.SpriteMaterial({ map: glowTex, color: i % 3 ? (col || '#FFF6C8') : '#FFFFFF', transparent: true, depthWrite: false, blending: t.AdditiveBlending, fog: false }));
      const a = Math.random() * Math.PI * 2;
      sp.position.set(Math.cos(a) * 0.4, 1.6, Math.sin(a) * 0.4); sp.scale.setScalar(0.25 + Math.random() * 0.3); scene.add(sp);
      S.fx.push({ kind: 'spark', obj: sp, t: 0, dur: 2.2 + Math.random(), v: new t.Vector3(Math.cos(a) * (1 + Math.random() * 2), 2 + Math.random() * 3, Math.sin(a) * (1 + Math.random() * 2)) });
    }
  }
  function bump(n) { if (!reduced) S.shake = Math.min(1, S.shake + n); }

  function stepFx(dt) {
    for (let i = S.fx.length - 1; i >= 0; i -= 1) {
      const f = S.fx[i]; f.t += dt;
      const k = Math.min(1, f.t / f.dur);
      if (f.kind === 'proj') { f.obj.position.lerpVectors(f.from, f.to, k * k); if (k >= 1) { f.done(); } }
      else if (f.kind === 'burst') { f.obj.scale.setScalar(0.2 + f.max * Math.sqrt(k)); f.obj.material.opacity = 1 - k; }
      else if (f.kind === 'spark') { f.v.y -= dt * 2.2; f.obj.position.addScaledVector(f.v, dt); f.obj.material.opacity = 1 - k; }
      if (k >= 1) { f.obj.material.dispose(); scene.remove(f.obj); S.fx.splice(i, 1); }
    }
  }
  function stepParticles(dt, time) {
    const p = S.particles; if (!p) return;
    const a = p.geometry.attributes.position; const seed = p.userData.seed; const cfg = S.partCfg;
    const sp = reduced ? 0.25 : 1;
    for (let i = 0; i < seed.length; i += 1) {
      let y = a.array[i * 3 + 1] + cfg.rise * dt * sp;
      if (cfg.kind === 'firefly') { a.array[i * 3] += Math.sin(time * 0.7 + seed[i]) * 0.004 * sp; a.array[i * 3 + 2] += Math.cos(time * 0.5 + seed[i]) * 0.004 * sp; }
      else a.array[i * 3] += Math.sin(time * 0.6 + seed[i]) * cfg.speed * 0.01 * sp;
      if (y > 7.5) y = 0.1; if (y < 0) y = 7.4;
      a.array[i * 3 + 1] = y;
    }
    a.needsUpdate = true;
    if (cfg.kind === 'firefly') p.material.opacity = 0.65 + 0.35 * Math.sin(time * 2.2);
  }

  function resize() {
    const r = host.getBoundingClientRect();
    const w = Math.max(1, Math.round(r.width)); const h = Math.max(1, Math.round(r.height));
    if (w === S.size.w && h === S.size.h) return;
    S.size = { w, h };
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    if (S.boss) frame();
  }
  const ro = window.ResizeObserver ? new ResizeObserver(resize) : null;
  if (ro) ro.observe(host);
  const io = window.IntersectionObserver ? new IntersectionObserver((es) => { S.visible = es.some((e) => e.isIntersecting); }, { threshold: 0.01 }) : null;
  if (io) io.observe(host);

  const minStep = Q === 'low' ? 1000 / 30 : 0;
  let raf = 0;
  function loop(now) {
    raf = requestAnimationFrame(loop);
    if (!S.running || document.hidden || !S.visible) { S.clock.getDelta(); return; }
    if (minStep && now - S.lastFrame < minStep - 1) return;
    S.lastFrame = now;
    const dt = Math.min(0.05, S.clock.getDelta());
    const time = now / 1000;
    if (S.mixer) S.mixer.update(dt);
    stepParticles(dt, time);
    stepFx(dt);
    if (S.shield) {
      const tgt = S.shield.userData.target || 0;
      const m = S.shield.material;
      if (S.shield.userData.shatter) { S.shield.userData.shatter = Math.max(0, S.shield.userData.shatter - dt * 1.5); S.shield.scale.multiplyScalar(1 + dt * 0.8); m.opacity = S.shield.userData.shatter * 0.6; if (!S.shield.userData.shatter) frame(); }
      else m.opacity += (tgt + (tgt ? Math.sin(time * 3) * 0.06 : 0) - m.opacity) * Math.min(1, dt * 4);
      S.shield.rotation.y += dt * 0.3; S.shield.visible = m.opacity > 0.01;
    }
    const pulse = S.phase >= 3 ? 1.0 : S.phase === 2 ? 0.6 : 0.35;
    aura.intensity = S.defeated ? 0 : (2 + Math.sin(time * (S.phase >= 3 ? 5 : 2)) * 0.8) * pulse * 3;
    if (S.auraSprite) S.auraSprite.material.opacity = S.defeated ? 0 : 0.12 + 0.1 * pulse + 0.04 * Math.sin(time * 2);
    if (S.groundRing) { S.groundRing.rotation.z += dt * 0.25; S.groundRing.material.opacity = S.defeated ? 0.1 : 0.3 + 0.25 * pulse; }
    // กล้อง: ลอยช้า ๆ + สั่นเบา ๆ ตอนโดน
    const sway = reduced ? 0 : Math.sin(time * 0.25) * 0.35;
    camera.position.set(S.camBase.x + sway, S.camBase.y + (reduced ? 0 : Math.sin(time * 0.33) * 0.08), S.camBase.z);
    if (S.shake > 0) { const k = S.shake * 0.12; camera.position.x += (Math.random() - 0.5) * k; camera.position.y += (Math.random() - 0.5) * k; S.shake = Math.max(0, S.shake - dt * 2.5); }
    camera.lookAt(S.lookAt);
    // จังหวะท่าโจมตีของบอส (ฉาก)
    if (!S.defeated && S.boss && now > S.nextAttackAt && S.current && [S.actions.idle, S.actions.enrage].includes(S.current)) {
      S.nextAttackAt = now + (S.phase >= 3 ? 6500 : S.phase === 2 ? 9000 : 12000) + Math.random() * 4000;
      if (S.nextAttackAt && S.lastFrame > 4000) bossMove(S.phase >= 2 && Math.random() < 0.45 ? 'special' : 'attack');
    }
    renderer.render(scene, camera);
    if (S.onFrame) S.onFrame();
  }
  raf = requestAnimationFrame(loop);
  S.nextAttackAt = performance.now() + 7000;

  /** ตำแหน่งบนจอของอกบอส (ให้ตัวเลขดาเมจลอยตรงตัวบอส) */
  function screenPoint() {
    const v = chestWorld().project(camera);
    return { x: (v.x * 0.5 + 0.5) * S.size.w, y: (-v.y * 0.5 + 0.5) * S.size.h };
  }

  function destroy() {
    cancelAnimationFrame(raf);
    if (ro) ro.disconnect(); if (io) io.disconnect();
    if (S.mixer) S.mixer.stopAllAction();
    disposeObj(S.boss); disposeObj(S.arena);
    if (S.particles) { S.particles.geometry.dispose(); S.particles.material.dispose(); }
    for (const f of S.fx) f.obj.material.dispose();
    [S.auraSprite, S.groundRing, S.shield].forEach((o) => { if (o) { if (o.geometry) o.geometry.dispose(); o.material.dispose(); } });
    glowTex.dispose(); ringTex.dispose(); envTex.dispose(); pm.dispose();
    renderer.dispose();
    try { renderer.forceContextLoss(); } catch (_) { /* - */ }
    renderer.domElement.remove();
  }

  /** v1.30.0 ภาพบอสสำหรับการ์ด — ใช้ renderer ของฉากนี้ (ไม่สร้าง WebGL ตัวที่สอง) · ซ่อนฉากหลังชั่วคราว · พื้นหลังโปร่งใส */
  function portrait(px = 320) {
    if (!S.boss || !renderer) return null;
    const rt = new t.WebGLRenderTarget(px, px, { samples: 4 }); rt.texture.colorSpace = t.SRGBColorSpace;
    const keep = []; scene.children.forEach((o) => { if (o !== S.boss && !o.isLight && o.visible) { keep.push(o); o.visible = false; } });
    const bg = scene.background; const fog = scene.fog; const cc = renderer.getClearColor(new t.Color()); const ca = renderer.getClearAlpha();
    scene.background = null; scene.fog = null;
    const cam = new t.PerspectiveCamera(32, 1, 0.1, 120);
    try {
      S.boss.updateMatrixWorld(true);
      const box = new t.Box3().setFromObject(S.boss);
      const fit = fitCamera(t, cam, box, 1, 0.04, 0.04);
      cam.position.copy(fit.pos).sub(fit.lookAt).applyAxisAngle(new t.Vector3(0, 1, 0), -0.32).add(fit.lookAt); cam.lookAt(fit.lookAt);
      renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, cam);
      const buf = new Uint8Array(px * px * 4); renderer.readRenderTargetPixels(rt, 0, 0, px, px, buf);
      const c = document.createElement('canvas'); c.width = px; c.height = px; const g = c.getContext('2d'); const img = g.createImageData(px, px);
      for (let y = 0; y < px; y += 1) img.data.set(buf.subarray((px - 1 - y) * px * 4, (px - y) * px * 4), y * px * 4);   // WebGL อ่านจากล่างขึ้นบน
      g.putImageData(img, 0, 0);
      // ครอบให้แน่นรอบตัวบอส (กล้องเผื่อท่าทางไว้ → ขอบว่างเยอะ) แล้ววางกลางกรอบสี่เหลี่ยมจัตุรัส
      let x0 = px; let y0 = px; let x1 = -1; let y1 = -1;
      for (let y = 0; y < px; y += 1) for (let x = 0; x < px; x += 1) if (img.data[(y * px + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      let out = c;
      if (x1 > x0 && y1 > y0) {
        const side = Math.round(Math.max(x1 - x0, y1 - y0) * 1.08); const o = document.createElement('canvas'); o.width = px; o.height = px;
        const k = px / side; const cx = (x0 + x1) / 2; const cy = (y0 + y1) / 2;
        o.getContext('2d').drawImage(c, cx - side / 2, cy - side / 2, side, side, 0, 0, px, px);
        if (k > 1.02) out = o;
      }
      let url = out.toDataURL('image/webp', 0.86); if (!url.startsWith('data:image/webp')) url = out.toDataURL('image/png');
      return url;
    } catch (_) { return null; } finally {
      renderer.setRenderTarget(null); renderer.setClearColor(cc, ca); scene.background = bg; scene.fog = fog; keep.forEach((o) => { o.visible = true; }); rt.dispose();
    }
  }

  return {
    portrait,
    setBoss, setState, hit, bossMove, screenPoint, resize, destroy,
    pause() { S.running = false; }, resume() { S.running = true; S.clock.getDelta(); },
    get quality() { return Q; },
    stats() { return { quality: Q, fx: S.fx.length, particles: S.particles ? S.particles.geometry.attributes.position.count : 0, clip: S.current ? S.current.getClip().name : null, info: renderer.info.render, mem: renderer.info.memory }; },
    set onFrame(fn) { S.onFrame = fn; },
  };
}

function makeGlowTexture(t) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const tex = new t.CanvasTexture(c); tex.colorSpace = t.SRGBColorSpace; return tex;
}
function makeRingTexture(t) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 3; g.beginPath(); g.arc(64, 64, 58, 0, Math.PI * 2); g.stroke();
  g.lineWidth = 1.5; g.setLineDash([6, 8]); g.beginPath(); g.arc(64, 64, 48, 0, Math.PI * 2); g.stroke();
  const gr = g.createRadialGradient(64, 64, 30, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.9, 'rgba(255,255,255,0.25)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const tex = new t.CanvasTexture(c); tex.colorSpace = t.SRGBColorSpace; return tex;
}

/**
 * v1.30.0 ภาพบอสจากโมเดล 3D จริง (การ์ด "เข้าโจมตี" หน้าแรก/หน้าเล่น/แชท) — เรนเดอร์ครั้งเดียวแล้วคืนเป็น data URL
 * ใช้โมเดล/ชิ้นส่วนเดียวกับฉากต่อสู้ · ท่า idle · พื้นหลังโปร่งใส · ปิด WebGL ทันทีหลังเรนเดอร์ (ไม่ค้าง context)
 */
export async function bossPortrait(b, px = 320) {
  if (!b || !b.assets || (!b.assets.boss && !(b.proc && b.assets.parts))) throw new Error('no_model');
  const t = await three();
  const canvas = document.createElement('canvas');
  const renderer = new t.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  try {
    renderer.setPixelRatio(1); renderer.setSize(px, px, false);
    renderer.outputColorSpace = t.SRGBColorSpace; renderer.toneMapping = t.ACESFilmicToneMapping;
    renderer.setClearColor(0x000000, 0);
    const scene = new t.Scene();
    const camera = new t.PerspectiveCamera(32, 1, 0.1, 120);
    const pm = new t.PMREMGenerator(renderer);
    const env = pm.fromScene(new t.RoomEnvironment(), 0.04).texture;
    scene.environment = env; scene.environmentIntensity = 0.32;
    scene.add(new t.HemisphereLight('#ffffff', '#202020', 0.85));
    const key = new t.DirectionalLight('#ffffff', 2.2); key.position.set(-5, 8, 7); scene.add(key);
    const rim = new t.DirectionalLight(b.glow || '#ffffff', 2.4); rim.position.set(6, 4, -6); scene.add(rim);
    const loader = new t.GLTFLoader(); loader.setMeshoptDecoder(t.MeshoptDecoder);
    const load = (url) => new Promise((ok, no) => loader.load(url, ok, undefined, no));
    let root; let clips = [];
    if (b.proc) { const parts = (await load(b.assets.parts)).scene; const pb = assembleProcBoss(t, parts, b.proc); root = pb.root; clips = pb.clips; }
    else {
      const g = await load(b.assets.boss); root = g.scene; clips = g.animations || [];
      root.traverse((o) => {
        const m = o.isMesh && o.material; if (!m || m.userData.rdPatched) return;
        m.userData.rdPatched = true;
        if (m.emissive && m.emissive.getHex() === 0 && b.glow) { m.emissive = new t.Color(b.glow); m.emissiveIntensity = 2.6; }
        if (m.vertexColors) m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n#ifdef USE_COLOR_ALPHA\n totalEmissiveRadiance *= vColor.a;\n#else\n totalEmissiveRadiance *= 0.0;\n#endif'); };
      });
    }
    root.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
    scene.add(root);
    const idle = clips.find((c) => c.name === 'idle');
    if (idle) { const mx = new t.AnimationMixer(root); mx.clipAction(idle).play(); mx.update(0.01); }
    root.updateMatrixWorld(true);
    const box = new t.Box3().setFromObject(root);
    const fit = fitCamera(t, camera, box, 1, 0.04, 0.04);
    camera.position.copy(fit.pos).applyAxisAngle(new t.Vector3(0, 1, 0), -0.32);   // มุมเฉียงเล็กน้อย เห็นทรงสามมิติ
    camera.lookAt(fit.lookAt);
    renderer.render(scene, camera);
    let url = canvas.toDataURL('image/webp', 0.86);
    if (!url.startsWith('data:image/webp')) url = canvas.toDataURL('image/png');
    root.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    env.dispose(); pm.dispose();
    return url;
  } finally {
    renderer.dispose(); try { renderer.forceContextLoss(); } catch (_) { /* - */ }
  }
}
