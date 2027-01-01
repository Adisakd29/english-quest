/* =====================================================================
   3D Avatar Renderer — window.EQAvatar3D  (v1.8.0)
   - three.js r169 (tree-shaken · /vendor/eq-three.min.js) โหลดแบบ lazy เฉพาะหน้าที่มี 3D viewer
   - Modular: Base (CHR_Base_01 + animation) + item GLB ทีละชิ้น (รวมใบหน้า) -> rebind เข้ากับ Skeleton เดียว (ARM_Main) ตามชื่อ bone
     เปลี่ยนชิ้นไหนโหลด/ถอดเฉพาะ slot นั้น · กันโหลดซ้อนด้วยเลขรุ่นของแต่ละ slot (เลือกเร็ว ๆ ชุดเก่าไม่ทับชุดใหม่)
   - ความคมชัด: pixel ratio = devicePixelRatio (เพดาน 2 · จำกัดจำนวน pixel รวม) + MSAA · ลดเองทีละขั้นถ้าเครื่องทำเฟรมไม่ทัน
   - แสง: PBR (MeshStandardMaterial) + RoomEnvironment (แสงนุ่มรอบทิศ) + key/rim light + Neutral tone mapping (สีไม่หม่น)
   - ควบคุม: ลาก (เมาส์/นิ้ว) หมุน 360° · เมาส์ลากแนวตั้ง = มุมก้ม/เงย (จำกัด) · wheel / pinch / ปุ่ม = ซูม (จำกัด) · ดับเบิลคลิก/ปุ่ม = รีเซ็ต
     · คีย์บอร์ด ← → + − 0 · บนมือถือ canvas ใช้ touch-action: pan-y (ปัดขึ้นลงยังเลื่อนหน้าได้)
   - ประหยัดแบต: render เฉพาะตอนมองเห็น · reduced-motion = ไม่มี idle loop · ออกจากหน้า = dispose
   - WebGL context lost -> แสดงสถานะ แล้วสร้างใหม่เมื่อ restored · โหลดไม่ได้ / ไม่มี WebGL -> 2D + ปุ่มลองใหม่
   ===================================================================== */
(function () {
  const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  /** ปุ่มดูชุดขณะขยับ — ท่าเดียวกับที่ใช้ตรวจ asset ทุกชิ้นใน Blender (แขนยก/โบก/หมุน/เดิน) */
  const ANIM_BTNS = [['wave', 'โบกมือ'], ['botharmsup', 'ยกแขน'], ['turn', 'หมุนตัว'], ['walk', 'เดิน'], ['celebrate', 'ดีใจ']];
  const ICON = (id, cls = 'icon icon-sm') => `<svg class="${cls}" aria-hidden="true"><use href="/assets/icons/icons.svg#${id}"></use></svg>`;
  const WEAR = ['face', 'hair', 'top', 'bottom', 'outerwear', 'shoes', 'hat', 'glasses', 'headphones', 'back', 'accessory', 'effect'];
  /** เอฟเฟกต์ที่ขยับได้ (v1.10.4): spin = หมุนรอบตัว (rad/s) · bob = ลอยขึ้นลง (เมตร) · hz = ความถี่ลอย · pulse = แสงกะพริบ
   *  เฉพาะหน้าที่มีตัวละครชิ้นเดียว (ตู้เสื้อผ้า/ตัวอย่าง) · ปิดเมื่อผู้ใช้ตั้ง "ลดการเคลื่อนไหว" · เอฟเฟกต์อื่นยังนิ่งเหมือนเดิม */
  const FX_MOTION = {
    fx_lk26_fireflies: { spin: 0.45, bob: 0.035, hz: 0.28, pulse: 0.35 },
    fx_lk26_krathong: { spin: 0.16, bob: 0.012, hz: 0.22, pulse: 0 },
    fx_xc69_snow_aura: { spin: 0.35, bob: 0.015, hz: 0.25, pulse: 0 },
    fx_xc69_magic: { spin: 0.28, bob: 0.01, hz: 0.2, pulse: 0.45 },
    // v1.39.1 เอฟเฟกต์มีชีวิต: ทุกเอฟเฟกต์ขยับ (เดิมนิ่ง 6 ชิ้น) — ทุกชิ้นผูกกระดูก Root ชิ้นเดียว (ตรวจแล้ว) จึงหมุน/ลอยได้ปลอดภัย
    fx_sparkles: { spin: 0.22, bob: 0.02, hz: 0.3, pulse: 0.5 },
    fx_books_float: { spin: 0.5, bob: 0.04, hz: 0.32, pulse: 0 },
    fx_aurora: { spin: 0, bob: 0.012, hz: 0.18, pulse: 0.45 },
    fx_star_orbit: { spin: 1.05, bob: 0.02, hz: 0.25, pulse: 0.4 },
    fx_snowfall: { spin: 0.12, bob: 0.015, hz: 0.2, pulse: 0 },
    fx_lanterns: { spin: 0.18, bob: 0.03, hz: 0.24, pulse: 0.35 },
  };
  /* v1.39.1 อนุภาคเรืองแสงของเอฟเฟกต์ (เพิ่มบนโมเดล GLB เดิม) — คำนวณตำแหน่งใน vertex shader จากเวลา (CPU ไม่ต้องขยับทีละเม็ด)
     mode: twinkle = ดาวกะพริบรอบตัว · orbit = วนรอบตัว (ลอยขึ้นวนได้) · fall = ตกลงมา (หิมะ) · rise = ลอยขึ้นเป็นเกลียว (ประกายไฟ/ฝุ่นเวทมนตร์)
           ring = ดาวหางวิ่งตามวงแหวนของโมเดล (หมุนไปพร้อมวงแหวน) · wander = หิ่งห้อยบินวน + กะพริบ
     n = จำนวน · tex = star/flake/dot · r = รัศมี (ม.) · y = [ล่าง, บน] · sp = ความเร็ว · q = ส่าย/เกลียว · hz = กะพริบ/วินาที · a = ความทึบ · size = ขนาด (ม.)
     aura = แสงฟุ้งหลังตัวละคร [สี, ความเข้ม] · สีเป็น sRGB · กะพริบไม่เกิน ~1.5 ครั้ง/วินาที · ตั้ง "ลดการเคลื่อนไหว" = อนุภาคหยุดนิ่ง (ยังเห็น) */
  const FX_PARTICLES = {
    fx_sparkles: { aura: ['#ffd54a', 0.34], em: [
      { mode: 'twinkle', n: 40, tex: 'star', r: 0.5, y: [0.05, 1.25], sp: 0.6, hz: 0.55, a: 1, size: 0.085, c: ['#fff3b0', '#ffd54a'] },
      { mode: 'rise', n: 22, tex: 'dot', r: 0.45, y: [0, 1.3], sp: 0.12, q: 0.25, a: 0.8, size: 0.035, c: ['#ffe9a0', '#ffc93c'] }] },
    fx_books_float: { aura: ['#8fb6ff', 0.26], em: [
      { mode: 'orbit', n: 18, tex: 'star', r: 0.55, y: [0.7, 1.15], sp: 0.5, q: 0, hz: 0.4, a: 0.9, size: 0.06, c: ['#ffffff', '#9cc3ff'] },
      { mode: 'rise', n: 16, tex: 'dot', r: 0.5, y: [0.2, 1.3], sp: 0.1, q: 0.3, a: 0.75, size: 0.03, c: ['#dfe9ff', '#ffd54a'] }] },
    fx_aurora: { veil: { opacity: 0.62, glow: 1.8, wave: 0.018 }, aura: ['#5fe0c8', 0.4], em: [
      { mode: 'twinkle', n: 30, tex: 'star', r: 0.55, y: [0.3, 1.35], sp: 0.3, hz: 0.35, a: 0.95, size: 0.06, c: ['#b9fff0', '#c9a6ff'] },
      { mode: 'rise', n: 30, tex: 'dot', r: 0.42, y: [0, 1.4], sp: 0.1, q: 0.2, a: 0.8, size: 0.045, c: ['#5fe0c8', '#a57bff'] }] },
    fx_star_orbit: { aura: ['#ffd54a', 0.24], em: [
      { mode: 'ring', n: 60, tex: 'dot', sp: 2.2, trail: 1.5, a: 1, size: 0.07, c: ['#fff6c8', '#ffd54a'] },
      { mode: 'twinkle', n: 14, tex: 'star', r: 0.5, y: [0.2, 1.1], sp: 0.4, hz: 0.5, a: 0.8, size: 0.06, c: ['#fff3b0', '#ffd54a'] }] },
    fx_snowfall: { aura: ['#cfe6ff', 0.22], em: [
      { mode: 'fall', n: 55, tex: 'flake', r: 0.6, y: [-0.02, 1.45], sp: 0.16, q: 0.04, a: 0.95, size: 0.055, c: ['#ffffff', '#cfe6ff'] },
      { mode: 'twinkle', n: 14, tex: 'dot', r: 0.5, y: [0.1, 1.3], sp: 0.2, hz: 0.45, a: 0.7, size: 0.03, c: ['#ffffff', '#b9dcff'] }] },
    fx_lanterns: { aura: ['#ffb347', 0.3], em: [
      { mode: 'rise', n: 30, tex: 'dot', r: 0.55, y: [0.15, 1.4], sp: 0.14, q: 0.35, a: 0.9, size: 0.04, c: ['#ffe066', '#ff8a3d'] },
      { mode: 'twinkle', n: 12, tex: 'star', r: 0.55, y: [0.4, 1.2], sp: 0.3, hz: 0.4, a: 0.7, size: 0.05, c: ['#fff1b0', '#ffb347'] }] },
    fx_lk26_krathong: { aura: ['#ffcf6b', 0.24], em: [
      { mode: 'rise', n: 22, tex: 'dot', r: 0.65, y: [0, 0.6], sp: 0.08, q: 0.2, a: 0.85, size: 0.04, c: ['#fff1b0', '#ffb347'] },
      { mode: 'twinkle', n: 10, tex: 'star', r: 0.65, y: [0, 0.35], sp: 0.2, hz: 0.45, a: 0.8, size: 0.05, c: ['#fff6d6', '#ffcf6b'] }] },
    fx_lk26_fireflies: { aura: ['#c8ff2e', 0.14], em: [
      { mode: 'wander', n: 20, tex: 'dot', r: 0.55, y: [0.1, 1.3], hz: 0.5, a: 1, size: 0.07, c: ['#f4ffb0', '#c8ff2e'] }] },
    // v1.40.0 เกล็ดหิมะ 3 มิติ (mode crystal): คริสตัลน้ำแข็ง 6 แฉกเหลี่ยมเพชร (สันนูน มีความหนา) แต่ละเกล็ดหมุนตีลังกาแกนของตัวเอง
    //   + ลอยวนรอบตัวละครหลายระดับ ค่อย ๆ ร่วงแล้ววนกลับ · หน้าเหลี่ยมรับแสงเป็นประกายตอนพลิก · ขอบเรืองฟ้า (ไม่แบนแบบภาพ 2D)
    fx_xc69_snow_aura: { aura: ['#9fd0ff', 0.4], em: [
      { mode: 'crystal', n: 18, r: 0.5, y: [0.05, 1.32], sp: 0.42, q: 0.035, hz: 0.55, a: 0.96, size: 0.052, c: ['#ffffff', '#a9dcff'] },
      { mode: 'fall', n: 24, tex: 'dot', r: 0.55, y: [0, 1.4], sp: 0.12, q: 0.03, a: 0.8, size: 0.025, c: ['#ffffff', '#cfe6ff'] },
      { mode: 'twinkle', n: 12, tex: 'star', r: 0.5, y: [0.2, 1.25], sp: 0.3, hz: 0.5, a: 0.9, size: 0.06, c: ['#ffffff', '#9fd0ff'] }] },
    fx_xc69_magic: { aura: ['#c07bff', 0.35], em: [
      { mode: 'rise', n: 28, tex: 'star', r: 0.5, y: [0, 1.35], sp: 0.16, q: 0.8, a: 1, size: 0.06, c: ['#ff7ad9', '#6fc3ff'] },
      { mode: 'twinkle', n: 20, tex: 'dot', r: 0.5, y: [0.1, 1.3], sp: 0.3, hz: 0.5, a: 0.85, size: 0.035, c: ['#ffd54a', '#5fe08a'] }] },
  };
  const FXP_MODE = { twinkle: 0, orbit: 1, fall: 2, rise: 3, ring: 4, wander: 5, crystal: 6 };   // crystal = mesh เกล็ด 3 มิติ (buildCrystals · ไม่ใช้ FXP_VS)
  const FXP_VS = `
uniform float uTime, uSize, uViewH, uMode; uniform vec4 uP, uQ; uniform vec3 uU, uV;
attribute vec4 aSeed; varying float vA, vMix, vRot;
#define TAU 6.2831853
void main() {
  float t = uTime; vec4 s = aSeed; vec3 p; float a = 1.0; float sz = 0.6 + 0.8 * s.w;
  float R = uP.x, y0 = uP.y, y1 = uP.z, sp = uP.w;
  if (uMode < 0.5) {
    float th = s.x * TAU + t * sp * 0.15; float r = R * (0.75 + 0.45 * s.z);
    p = vec3(cos(th) * r, mix(y0, y1, s.y) + sin(t * 0.9 + s.z * TAU) * 0.02, sin(th) * r);
    float tw = 0.5 + 0.5 * sin(t * uQ.y * (0.7 + 0.6 * s.w) * TAU + s.x * TAU);
    a = pow(tw, 2.5); sz *= 0.55 + 0.6 * tw;
  } else if (uMode < 1.5) {
    float ph = fract(s.y + t * uQ.x); float th = s.x * TAU + t * sp * (0.75 + 0.5 * s.z); float r = R * (0.8 + 0.35 * s.z);
    p = vec3(cos(th) * r, mix(y0, y1, uQ.x > 0.0 ? ph : s.y), sin(th) * r);
    a = uQ.x > 0.0 ? smoothstep(0.0, 0.12, ph) * (1.0 - smoothstep(0.85, 1.0, ph)) : 1.0;
    a *= 0.65 + 0.35 * sin(t * uQ.y * TAU + s.w * TAU);
  } else if (uMode < 2.5) {
    float ph = fract(s.y + t * sp / (y1 - y0)); float th = s.x * TAU; float r = R * (0.55 + 0.45 * sqrt(s.z));
    p = vec3(cos(th) * r + sin(t * 1.3 + s.w * TAU) * uQ.x, mix(y1, y0, ph), sin(th) * r + cos(t * 1.1 + s.x * TAU) * uQ.x);
    a = smoothstep(0.0, 0.08, ph) * (1.0 - smoothstep(0.86, 1.0, ph));
  } else if (uMode < 3.5) {
    float ph = fract(s.y + t * sp / (y1 - y0)); float th = s.x * TAU + ph * uQ.x * TAU; float r = R * (0.55 + 0.45 * s.z) * (1.0 - 0.3 * ph);
    p = vec3(cos(th) * r, mix(y0, y1, ph), sin(th) * r);
    a = smoothstep(0.0, 0.1, ph) * (1.0 - smoothstep(0.6, 1.0, ph)); sz *= 1.0 - 0.5 * ph;
  } else if (uMode < 4.5) {
    float k = floor(s.x * 3.0); float u = fract(s.x * 3.0);
    float th = t * sp + k * TAU / 3.0 - u * uQ.w;
    p = cos(th) * uU + sin(th) * uV + (s.yzw - 0.5) * 0.02 * u;
    a = pow(1.0 - u, 1.6); sz = 1.3 * (1.0 - 0.75 * u);
  } else {
    p = vec3(sin(t * (0.35 + 0.3 * s.x) + s.w * TAU) * R, mix(y0, y1, 0.5 + 0.5 * sin(t * (0.21 + 0.2 * s.y) + s.x * TAU)), cos(t * (0.32 + 0.3 * s.z) + s.y * TAU) * R * 0.85);
    float bl = 0.5 + 0.5 * sin(t * uQ.y * TAU * (0.6 + 0.8 * s.z) + s.w * TAU); a = smoothstep(0.35, 1.0, bl); sz *= 0.7 + 0.5 * bl;
  }
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uSize * sz * projectionMatrix[1][1] * uViewH * 0.5 / max(0.05, -mv.z);
  vA = a * uQ.z; vMix = s.z; vRot = s.w * TAU + (uMode < 0.5 ? t * 0.4 : 0.0);
}`;
  const FXP_FS = `
uniform sampler2D uTex; uniform vec3 uColA, uColB; varying float vA, vMix, vRot;
void main() {
  vec2 c = gl_PointCoord - 0.5; float cs = cos(vRot), sn = sin(vRot);
  vec4 tx = texture2D(uTex, vec2(cs * c.x - sn * c.y, sn * c.x + cs * c.y) + 0.5);
  float al = tx.a * vA; if (al < 0.01) discard;
  gl_FragColor = vec4(mix(mix(uColA, uColB, vMix), vec3(1.0), pow(tx.a, 2.5) * 0.6), al);
}`;
  /** ภาพแสงจาก canvas (64 px · สร้างต่อ viewer · คืนหน่วยความจำตอนถอด) */
  function glowCanvas(kind) {
    const N = 64; const cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d');
    const glow = (r0, a0) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, r0); gr.addColorStop(0, `rgba(255,255,255,${a0})`); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, N, N); };
    if (kind === 'dot') { glow(32, 1); glow(10, 1); return cv; }
    if (kind === 'aura') {   // จางเป็น 0 ก่อนถึงขอบภาพ (ไม่เห็นเป็นสี่เหลี่ยมเมื่อภาพถูกตัดขอบ เช่น ภาพย่อในร้าน)
      const gr = g.createRadialGradient(32, 32, 0, 32, 32, 30); gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.32)'); gr.addColorStop(0.75, 'rgba(255,255,255,0.06)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, N, N); return cv;
    }
    glow(26, 0.55);
    g.fillStyle = '#fff'; g.strokeStyle = '#fff'; g.lineCap = 'round';
    if (kind === 'star') {
      for (const [w, l] of [[4.5, 30], [2.5, 18]]) {   // ดาว 4 แฉก (แฉกยาว) + 4 แฉกสั้นเฉียง
        g.save(); g.translate(32, 32); if (l === 18) g.rotate(Math.PI / 4);
        for (let k = 0; k < 4; k += 1) { g.beginPath(); g.moveTo(0, -l); g.lineTo(w, 0); g.lineTo(0, l); g.lineTo(-w, 0); g.closePath(); g.fill(); g.rotate(Math.PI / 2); }
        g.restore();
      }
    } else {   // เกล็ดหิมะ 6 แขน + กิ่ง
      g.save(); g.translate(32, 32); g.lineWidth = 3;
      for (let k = 0; k < 6; k += 1) {
        g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -26); g.moveTo(0, -15); g.lineTo(-7, -21); g.moveTo(0, -15); g.lineTo(7, -21); g.stroke(); g.rotate(Math.PI / 3);
      }
      g.restore();
    }
    glow(7, 1);
    return cv;
  }
  const srgb = (hex) => { const n = parseInt(String(hex).slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
  /** สร้างชั้นอนุภาคของเอฟเฟกต์ · ring: วงแหวนจริงของโมเดล (หาแกนด้วย PCA ของจุดในพิกัด pivot) → ดาวหางวิ่งตามและหมุนไปพร้อมวงแหวน */
  /** v1.40.0 เกล็ดหิมะคริสตัล 3 มิติ (พิกัดเกล็ด หน่วย = รัศมี 1): แกนกลาง 6 เหลี่ยม + 6 แฉก (ปลายแหลม หน้าตัดข้าวหลามตัด = มีสัน)
   *  + กิ่งข้าง 2 คู่ต่อแฉก · normal แบบหน้าเหลี่ยม (flat) ให้ประกายเปลี่ยนทุกครั้งที่หน้าพลิก · 180 สามเหลี่ยม/เกล็ด */
  function crystalFlake() {
    const P = []; const N = [];
    const part = (tris) => {   // tris = [[a,b,c],...] (ทรงนูน) → หันหน้าออกจากจุดศูนย์กลางของชิ้นเสมอ
      const vs = tris.flat(); const c = [0, 1, 2].map((k) => vs.reduce((a, v) => a + v[k], 0) / vs.length);
      for (let [a, b, d] of tris) {
        const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const w = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
        let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
        const m = [(a[0] + b[0] + d[0]) / 3 - c[0], (a[1] + b[1] + d[1]) / 3 - c[1], (a[2] + b[2] + d[2]) / 3 - c[2]];
        if (n[0] * m[0] + n[1] * m[1] + n[2] * m[2] < 0) { [b, d] = [d, b]; n = n.map((x) => -x); }
        const L = Math.hypot(...n) || 1; n = n.map((x) => x / L);
        P.push(...a, ...b, ...d); N.push(...n, ...n, ...n);
      }
    };
    // แฉกปลายแหลม จาก (x0,y0) ไปทิศ ang ยาว len · กว้าง w · หนา h (สันอยู่แนวกลาง z) · ช่วงกลาง 60% คงหน้าตัด แล้วเรียวเป็นปลาย
    const spike = (x0, y0, ang, len, w, h, cap = true, simple = false) => {
      const dx = Math.cos(ang); const dy = Math.sin(ang); const px = -dy; const py = dx;
      const ring = (t, k) => [[x0 + dx * t + px * w * k / 2, y0 + dy * t + py * w * k / 2, 0], [x0 + dx * t, y0 + dy * t, h * k / 2],
        [x0 + dx * t - px * w * k / 2, y0 + dy * t - py * w * k / 2, 0], [x0 + dx * t, y0 + dy * t, -h * k / 2]];
      const r0 = ring(0, 1); const r1 = ring(len * 0.62, 0.86); const tip = [x0 + dx * len, y0 + dy * len, 0];
      const tris = [];
      for (let i = 0; i < 4; i += 1) { const j = (i + 1) % 4; if (simple) tris.push([r0[i], r0[j], tip]); else tris.push([r0[i], r0[j], r1[j]], [r0[i], r1[j], r1[i]], [r1[i], r1[j], tip]); }   // กิ่ง = ปิรามิด 4 หน้า
      if (cap) tris.push([r0[0], r0[1], r0[2]], [r0[0], r0[2], r0[3]]);
      part(tris);
    };
    // แกนกลาง: ปิรามิดคู่ 6 เหลี่ยม (ผลึกนูนกลางเกล็ด)
    const hub = []; const hr = 0.2; const hz = 0.15;
    for (let i = 0; i < 6; i += 1) {
      const a0 = (i / 6) * Math.PI * 2; const a1 = ((i + 1) / 6) * Math.PI * 2;
      const p0 = [Math.cos(a0) * hr, Math.sin(a0) * hr, 0]; const p1 = [Math.cos(a1) * hr, Math.sin(a1) * hr, 0];
      hub.push([p0, p1, [0, 0, hz]], [p0, p1, [0, 0, -hz]]);
    }
    part(hub);
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      spike(Math.cos(a) * 0.1, Math.sin(a) * 0.1, a, 0.9, 0.13, 0.13, false);
      for (const [t, len] of [[0.42, 0.34], [0.66, 0.22]]) for (const sd of [1, -1]) {
        spike(Math.cos(a) * (0.1 + t * 0.9), Math.sin(a) * (0.1 + t * 0.9), a + sd * Math.PI / 3, len, 0.085, 0.085, false, true);
      }
    }
    return { P: new Float32Array(P), N: new Float32Array(N) };
  }
  const FXC_VS = `
uniform float uTime, uSize; uniform vec4 uP, uQ;
attribute vec4 aSeed; varying vec3 vN, vV; varying float vA, vMix, vGlint;
#define TAU 6.2831853
mat3 rotA(vec3 k, float a) { float c = cos(a), s = sin(a), t = 1.0 - c;
  return mat3(t*k.x*k.x + c, t*k.x*k.y + s*k.z, t*k.x*k.z - s*k.y,  t*k.x*k.y - s*k.z, t*k.y*k.y + c, t*k.y*k.z + s*k.x,  t*k.x*k.z + s*k.y, t*k.y*k.z - s*k.x, t*k.z*k.z + c); }
void main() {
  vec4 s = aSeed; float t = uTime; float R = uP.x, y0 = uP.y, y1 = uP.z, sp = uP.w;
  // วงโคจร (ทิศหมุนเดียวกันทั้งหมด ความเร็วต่างกัน) + ร่วงช้า ๆ วนกลับขึ้นบน + ส่ายตามลม
  float ph = fract(s.y - t * (0.022 + 0.03 * s.w));
  float th = s.x * TAU + t * sp * (0.7 + 0.6 * s.z);
  float r = R * (0.78 + 0.4 * s.z) + sin(t * 0.8 + s.w * TAU) * uQ.x;
  vec3 c = vec3(cos(th) * r, mix(y0, y1, ph) + sin(t * 1.3 + s.x * TAU) * uQ.x, sin(th) * r);
  // ตีลังกาแกนของตัวเอง (แกนสุ่ม · ความเร็ว/ทิศสุ่ม) + โยกเบา ๆ แบบเกล็ดหิมะจริง
  vec3 ax = normalize(vec3(sin(s.x * 17.0), 0.55 + 0.45 * cos(s.y * 11.0), sin(s.w * 23.0 + 1.0)));
  float spin = (s.z > 0.5 ? 1.0 : -1.0) * t * uQ.y * (0.6 + 0.9 * s.w) * TAU + s.y * TAU;
  mat3 Rm = rotA(ax, spin) * rotA(vec3(1.0, 0.0, 0.0), 0.5 * sin(t * 1.7 + s.z * TAU));
  float sc = uSize * (0.62 + 0.76 * s.w) * smoothstep(0.0, 0.1, ph) * (1.0 - smoothstep(0.88, 1.0, ph));
  vec3 p = c + Rm * position * sc;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  vN = normalize(normalMatrix * (Rm * normal)); vV = normalize(-mv.xyz);
  // ผ่านหน้าใบหน้า (ด้านหน้า · ระดับหัว · แนวกลาง) → จางลง ไม่บังตา/ปาก
  float face = smoothstep(0.08, 0.26, c.z) * (1.0 - smoothstep(0.1, 0.24, abs(c.x))) * smoothstep(0.6, 0.72, c.y);
  vA = uQ.z * (1.0 - 0.8 * face); vMix = s.z; vGlint = s.w;
}`;
  const FXC_FS = `
uniform vec3 uColA, uColB; varying vec3 vN, vV; varying float vA, vMix, vGlint;
void main() {
  vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
  float ndv = abs(dot(n, vV));
  vec3 L1 = normalize(vec3(0.45, 0.8, 0.55)); vec3 L2 = normalize(vec3(-0.6, 0.3, 0.7));
  float dif = 0.72 + 0.22 * max(dot(n, L1), 0.0) + 0.14 * max(dot(n, L2), 0.0);   // น้ำแข็งเรืองแสงในตัว (ไม่มืดเป็นโลหะเทา)
  float sp1 = pow(max(dot(reflect(-L1, n), vV), 0.0), 36.0); float sp2 = pow(max(dot(reflect(-L2, n), vV), 0.0), 22.0);
  float rim = pow(1.0 - ndv, 2.2);
  vec3 ice = mix(uColA, uColB, vMix);
  float tw = pow(0.5 + 0.5 * sin(vGlint * 40.0 + dot(n, vec3(9.0, 7.0, 5.0))), 8.0) * 0.35;   // ประกายแวบบนหน้าเหลี่ยม
  vec3 col = ice * dif + vec3(0.5, 0.78, 1.0) * rim * 0.8 + vec3(1.0) * (sp1 * 1.6 + sp2 * 0.8 + tw);
  gl_FragColor = vec4(min(col, vec3(1.0)), vA * (0.78 + 0.22 * rim + 0.3 * sp1));
}`;
  function buildCrystals(T, e, layer, parent, itemId) {
    if (!layer.flake) layer.flake = crystalFlake();
    const { P, N } = layer.flake; const nv = P.length / 3; const n = e.n;
    const pos = new Float32Array(nv * n * 3); const nor = new Float32Array(nv * n * 3); const seed = new Float32Array(nv * n * 4);
    for (let k = 0; k < n; k += 1) {
      pos.set(P, k * nv * 3); nor.set(N, k * nv * 3);
      // กระจายรอบวง/ความสูงแบบสม่ำเสมอ (stratified) ไม่จับกลุ่ม · ส่วนอื่นสุ่ม
      const sd = [(k + Math.random() * 0.6) / n, (((k * 7) % n) + Math.random()) / n, Math.random(), Math.random()];
      for (let v = 0; v < nv; v += 1) seed.set(sd, (k * nv + v) * 4);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3)); g.setAttribute('aSeed', new T.BufferAttribute(seed, 4));
    const m = new T.ShaderMaterial({ vertexShader: FXC_VS, fragmentShader: FXC_FS, transparent: true, depthWrite: true, side: 2,
      uniforms: { uTime: { value: layer.t }, uSize: { value: e.size }, uP: { value: [e.r, e.y[0], e.y[1], e.sp || 0] }, uQ: { value: [e.q || 0, e.hz || 0, e.a == null ? 1 : e.a, 0] },
        uColA: { value: srgb(e.c[0]) }, uColB: { value: srgb(e.c[1]) } } });
    const mesh = new T.Mesh(g, m); mesh.frustumCulled = false; mesh.userData.flakes = n; mesh.renderOrder = 2; mesh.name = `fx-crystals:${itemId}`;
    parent.add(mesh); layer.points.push(mesh); layer.mats.push(m);
  }
  function buildFxParticles(T, itemId, ctx) {
    const spec = FX_PARTICLES[itemId];
    if (!spec || !T.Points || !T.ShaderMaterial) return null;
    const texs = {}; const tex = (k) => { if (!texs[k]) { texs[k] = new T.CanvasTexture(glowCanvas(k)); texs[k].needsUpdate = true; } return texs[k]; };
    const layer = { points: [], texs, aura: null, auraBase: spec.aura ? spec.aura[1] : 0, t: 2 + Math.random() * 3, mats: [] };
    for (const e of spec.em) {
      if (e.mode === 'crystal') { if (T.Mesh) buildCrystals(T, e, layer, ctx.charGroup, itemId); continue; }
      let parent = ctx.charGroup; let U = [1, 0, 0]; let V = [0, 0, 1]; let R = e.r || 0.5; let y = e.y || [0, 1];
      if (e.mode === 'ring') {
        const ring = ringBasis(T, ctx);
        if (!ring) continue;
        parent = ring.parent; U = ring.U; V = ring.V; R = 0; y = [0, 1];
      }
      const n = e.n; const seed = new Float32Array(n * 4);
      for (let i = 0; i < n * 4; i += 1) seed[i] = Math.random();
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3));
      g.setAttribute('aSeed', new T.BufferAttribute(seed, 4));
      const c0 = srgb(e.c[0]); const c1 = srgb(e.c[1]);
      const m = new T.ShaderMaterial({
        vertexShader: FXP_VS, fragmentShader: FXP_FS, transparent: true, depthWrite: false,
        uniforms: {
          uTime: { value: layer.t }, uSize: { value: e.size }, uViewH: { value: 600 }, uMode: { value: FXP_MODE[e.mode] },
          uP: { value: [R, y[0], y[1], e.sp || 0] }, uQ: { value: [e.q || 0, e.hz || 0, e.a == null ? 1 : e.a, e.trail || 0] },
          uU: { value: U }, uV: { value: V }, uTex: { value: tex(e.tex) }, uColA: { value: c0 }, uColB: { value: c1 },
        },
      });
      const pts = new T.Points(g, m);
      pts.frustumCulled = false; pts.renderOrder = 3; pts.name = `fx-particles:${itemId}:${e.mode}`;
      pts.onBeforeRender = (r) => { m.uniforms.uViewH.value = r.domElement.height; };
      parent.add(pts); layer.points.push(pts); layer.mats.push(m);
    }
    // veil: โมเดลแผ่นแสง (ออโรร่า) → โปร่งแสง เรืองแสง + พลิ้วเป็นคลื่น (ดัดใน vertex shader ของ material เดิม)
    if (spec.veil && ctx.fx) {
      const tRef = { value: layer.t }; layer.veilTime = tRef;
      ctx.fx.pivot.children.forEach((pm) => [].concat(pm.material).forEach((x) => {
        x.transparent = true; x.opacity = spec.veil.opacity; x.depthWrite = false; x.side = 2; x.forceSinglePass = true;   // DoubleSide แบบวาดรอบเดียว (โปร่งใส 2 หน้าปกติ three วาด 2 รอบ = triangle ×2)
        if (x.emissive) x.emissiveIntensity = (x.emissiveIntensity || 1) * spec.veil.glow;
        const amp = spec.veil.wave.toFixed(4);
        x.onBeforeCompile = (sh) => {
          sh.uniforms.uTime = tRef;
          sh.vertexShader = `uniform float uTime;\n${sh.vertexShader}`.replace('#include <begin_vertex>',
            `#include <begin_vertex>\n transformed += normal * sin(position.y * 9.0 + position.x * 5.0 + uTime * 1.6) * ${amp};`);
        };
        x.customProgramCacheKey = () => `eq-veil-${amp}`;
        x.needsUpdate = true;
      }));
      ctx.fx.base = ctx.fx.mats.map((x) => x.emissiveIntensity);   // จังหวะเรืองแสง (pulse) ใช้ค่าใหม่เป็นฐาน
    }
    if (spec.aura && T.Sprite) {
      const sm = new T.SpriteMaterial({ map: tex('aura'), color: new T.Color(spec.aura[0]), transparent: true, opacity: spec.aura[1], depthWrite: false });
      const sp = new T.Sprite(sm); sp.scale.set(1.1, 1.25, 1); sp.position.set(0, 0.58, -0.45); sp.renderOrder = -1; sp.name = `fx-aura:${itemId}`;
      ctx.scene.add(sp); layer.aura = sp;
    }
    return layer;
  }
  /** วงแหวนของโมเดล (เช่น fx_star_orbit) ในพิกัด pivot: จุดศูนย์กลาง + แกนระนาบ (PCA) × รัศมี */
  function ringBasis(T, ctx) {
    const fx = ctx.fx; if (!fx) return null;
    const pivot = fx.pivot; pivot.updateWorldMatrix(true, true);
    const inv = pivot.matrixWorld.clone().invert(); const v = new T.Vector3(); const pts = [];
    pivot.children.forEach((pm) => {
      const pos = pm.geometry.getAttribute('position'); const st = Math.max(1, Math.floor(pos.count / 400));
      for (let i = 0; i < pos.count; i += st) { v.fromBufferAttribute(pos, i).applyMatrix4(pm.matrixWorld).applyMatrix4(inv); pts.push([v.x, v.y, v.z]); }
    });
    if (pts.length < 8) return null;
    const c = [0, 1, 2].map((k) => pts.reduce((a, p) => a + p[k], 0) / pts.length);
    const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    pts.forEach((p) => { const d = [p[0] - c[0], p[1] - c[1], p[2] - c[2]]; for (let i = 0; i < 3; i += 1) for (let j = 0; j < 3; j += 1) C[i][j] += d[i] * d[j]; });
    const mul = (M, x) => [0, 1, 2].map((i) => M[i][0] * x[0] + M[i][1] * x[1] + M[i][2] * x[2]);
    const nrm = (x) => { const l = Math.hypot(...x) || 1; return x.map((q) => q / l); };
    let e1 = nrm([1, 0.3, 0.2]); for (let k = 0; k < 40; k += 1) e1 = nrm(mul(C, e1));   // แกนยาวสุด
    const l1 = Math.hypot(...mul(C, e1));
    const D = C.map((row, i) => row.map((x, j) => x - l1 * e1[i] * e1[j]));
    let e2 = nrm([0.2, 1, 0.3]); for (let k = 0; k < 40; k += 1) e2 = nrm(mul(D, e2));      // แกนที่สอง (ระนาบวงแหวน)
    const proj = (p, e) => (p[0] - c[0]) * e[0] + (p[1] - c[1]) * e[1] + (p[2] - c[2]) * e[2];
    const r = pts.reduce((a, p) => a + Math.hypot(proj(p, e1), proj(p, e2)), 0) / pts.length;
    const holder = new T.Group(); holder.position.set(c[0], c[1], c[2]); holder.name = 'fx-ring'; pivot.add(holder);
    return { parent: holder, U: e1.map((q) => q * r), V: e2.map((q) => q * r) };
  }
  function disposeFxParticles(layer) {
    if (!layer) return;
    layer.points.forEach((p) => { const par = p.parent; p.removeFromParent(); p.geometry.dispose(); p.material.dispose(); if (par && par.name === 'fx-ring') par.removeFromParent(); });
    if (layer.aura) { layer.aura.removeFromParent(); layer.aura.material.dispose(); }
    Object.values(layer.texs).forEach((t) => t.dispose());
  }

  // ---------- รูปหน้า (v1.13.0 · slot faceshape) ----------
  // ปรับทรงใบหน้าส่วนล่าง (แก้ม · กราม · คาง) ด้วย "สนามการเปลี่ยนรูป" เดียวกันกับทุกชิ้นที่ติดหัว (หน้า ผม หมวก แว่น หูฟัง)
  // → ผม/หมวก/แว่นขยับตามหน้าเสมอ ไม่ทะลุกัน · เหนือระดับตาไม่เปลี่ยน (หมวก/แว่น/ระนาบตัดผมใต้หมวกยังตรงเดิม)
  // หน่วยของพารามิเตอร์ = สัดส่วนรัศมีหัว · ทรงกลม (faceshape_round หรือไม่เลือก) = ไม่เปลี่ยนรูป
  const FACE_SHAPES = {
    faceshape_oval: { narrow: 0.075, chin: 0.06 },
    faceshape_heart: { narrow: 0.16, chin: 0.05, taper: 1.7, forward: 0.025 },
    faceshape_square: { narrow: -0.05, jaw: 0.09, flat: 0.06 },
    faceshape_long: { narrow: 0.06, chin: 0.05, stretch: 0.11 },
  };
  const HEAD_SLOTS = ['face', 'hair', 'hat', 'glasses', 'headphones'];
  const HEAD_BONES = new Set(['Head', 'Eye.L', 'Eye.R', 'EyeL', 'EyeR']);   // three.js ตัด '.' ออกจากชื่อ node (EyeL)
  const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  /** กรอบหัว (ศูนย์กลาง/รัศมี) ในพิกัดตัวละคร จากกระดูกตา + ยอดหัวของร่าง — ใช้ได้ทุกสัดส่วน (v3.1 · B) */
  /** พิกัดอ้างอิง = "bind space" ของตัวฐาน (โดเมนของ boneInverses ตัวฐาน) — ไฟล์ GLB ที่บีบอัด (gltfpack) พับสเกล/เลื่อนของการ quantize
   *  ไว้ใน inverse bind matrix ของแต่ละไฟล์ → ชิ้นแต่งกายแต่ละไฟล์มี bind space ของตัวเอง: แปลงเข้าตัวฐานผ่านกระดูก Head
   *  M = inv(BIฐาน[Head]) · BIชิ้น[Head] · bindMatrix ชิ้น */
  function headBoneInv(sk) { const i = sk.bones.findIndex((bn) => bn.name === 'Head'); return i < 0 ? null : sk.boneInverses[i]; }
  function bindSpace(m, F) {
    if (!m.isSkinnedMesh || !m.skeleton) return null;
    const bi = headBoneInv(m.skeleton); if (!bi) return null;
    const M = bi.clone().multiply(m.bindMatrix);
    return F && F.refInv ? F.refInv.clone().multiply(M) : M;
  }
  function headFrame(T, root, bones, baseMeshes) {
    const m0 = baseMeshes.find((m) => m.isSkinnedMesh && m.skeleton); if (!m0) return null;
    const sk = m0.skeleton; const hbi = headBoneInv(sk); if (!hbi) return null;
    const F0 = { refInv: hbi.clone().invert() };
    const restPos = (names) => { const i = sk.bones.findIndex((bn) => names.includes(bn.name)); if (i < 0) return null;
      return new T.Vector3().setFromMatrixPosition(sk.boneInverses[i].clone().invert()); };
    const eL = restPos(['Eye.L', 'EyeL']); const eR = restPos(['Eye.R', 'EyeR']);
    if (!eL || !eR) return null;
    const eye = eL.clone().add(eR).multiplyScalar(0.5);
    let top = -Infinity; const v = new T.Vector3();
    for (const m of baseMeshes) {
      const M = bindSpace(m, F0); if (!M) continue;
      const pos = m.geometry.getAttribute('position'); const hw = headWeights(m);
      for (let i = 0; i < pos.count; i += 1) { if (hw[i] < 0.99) continue; v.fromBufferAttribute(pos, i).applyMatrix4(M); if (v.y > top) top = v.y; }
    }
    if (!Number.isFinite(top) || top <= eye.y) return null;
    // สัดส่วนหัวต้นแบบ (eqlib.py): ศูนย์กลางสูงกว่าตา 0.005 · ยอด = ศูนย์กลาง + 0.198 · rx 0.205 · ลึก 0.185 · ตาอยู่หน้า 0.150
    const ry = (top - eye.y) / (0.203 / 0.198);
    return { refInv: F0.refInv, cx: (eL.x + eR.x) / 2, cy: eye.y + ry * (0.005 / 0.198), cz: eye.z - ry * (0.150 / 0.198), rx: ry * (0.205 / 0.198), ry, rz: ry * (0.185 / 0.198) };
  }
  /** น้ำหนักกระดูกหัว (Head + ตา) ต่อ vertex */
  function headWeights(m) {
    if (m.userData.fsHW) return m.userData.fsHW;
    const pos = m.geometry.getAttribute('position'); const out = new Float32Array(pos.count);
    const si = m.geometry.getAttribute('skinIndex'); const sw = m.geometry.getAttribute('skinWeight');
    if (!m.isSkinnedMesh || !si || !sw || !m.skeleton) { out.fill(m.userData.fsRigidHead ? 1 : 0); m.userData.fsHW = out; return out; }
    const isHead = m.skeleton.bones.map((b) => HEAD_BONES.has(b.name));
    for (let i = 0; i < pos.count; i += 1) {
      let w = 0;
      for (let k = 0; k < 4; k += 1) if (isHead[si.getComponent(i, k)]) w += sw.getComponent(i, k);
      out[i] = Math.min(1, w);
    }
    m.userData.fsHW = out; return out;
  }
  function faceDelta(sp, F, x, y, z, out) {
    const qx = (x - F.cx) / F.rx; const qy = (y - F.cy) / F.ry; const qz = (z - F.cz) / F.rz;
    const L = sstep(-0.14, -0.98, qy);
    if (L <= 0) { out[0] = 0; out[1] = 0; out[2] = 0; return; }
    const front = 0.45 + 0.55 * sstep(-0.7, 0.3, qz);              // ด้านหน้า (ใบหน้า) เปลี่ยนมากกว่าท้ายทอย
    const center = 1 - Math.min(1, Math.abs(qx) * 1.25);           // แนวกลางหน้า (คาง)
    let nx = qx; let ny = qy; let nz = qz;
    nx *= 1 - (sp.narrow || 0) * Math.pow(L, sp.taper || 1.15) * front;
    if (sp.jaw) nx *= 1 + sp.jaw * sstep(0.15, 0.7, L) * (1 - sstep(0.85, 1.0, L)) * front;   // มุมกรามกว้าง
    if (sp.chin) ny -= sp.chin * L * L * center * front;
    if (sp.stretch) ny -= sp.stretch * L * front;
    if (sp.flat) ny += sp.flat * Math.pow(L, 3) * center;          // คางแบน (ทรงเหลี่ยม)
    if (sp.forward) nz += sp.forward * L * L * center * sstep(0, 0.6, qz);
    out[0] = (nx - qx) * F.rx; out[1] = (ny - qy) * F.ry; out[2] = (nz - qz) * F.rz;
  }
  /** เปลี่ยนรูปหน้าของ mesh (เก็บตำแหน่ง/normal เดิมไว้ — สลับทรงไปมาได้โดยไม่สะสมความผิดเพี้ยน) */
  function reshapeMesh(T, m, sp, F, rootInv, bs = 0) {
    const geo = m.geometry;
    const hw = headWeights(m);
    if (!geo.userData.fs0) {
      if (!hw.some((w) => w > 0)) { geo.userData.fs0 = 'none'; return; }
      const toFloat = (name) => {
        const a = geo.getAttribute(name); if (!a) return null;
        const f = new Float32Array(a.count * 3);
        for (let i = 0; i < a.count; i += 1) { f[i * 3] = a.getX(i); f[i * 3 + 1] = a.getY(i); f[i * 3 + 2] = a.getZ(i); }
        // ชุด three.js ที่ตัดแล้วไม่ export BufferAttribute → ใช้ constructor ของ attribute ที่ไม่ interleave ในชิ้นเดียวกัน
        const BA = T.BufferAttribute || (geo.index && geo.index.constructor) || Object.values(geo.attributes).find((x) => !x.isInterleavedBufferAttribute).constructor;
        geo.setAttribute(name, new BA(f.slice(), 3));
        return f;
      };
      geo.userData.fs0 = { p: toFloat('position'), n: toFloat('normal') };
    }
    if (geo.userData.fs0 === 'none') return;
    const { p: P0, n: N0 } = geo.userData.fs0;
    const pos = geo.getAttribute('position'); const nor = geo.getAttribute('normal');
    const B = bindSpace(m, F); if (!B) return;
    const M = B.clone(); const Mi = M.clone().invert();
    // เมทริกซ์ 3×3 ทำเอง (ชุด three.js ที่ตัดแล้วไม่มี Matrix3): A = ส่วนเชิงเส้นของ M · normal: local→root = A^-T · root→local = A^T
    const me = M.elements; const A = [me[0], me[4], me[8], me[1], me[5], me[9], me[2], me[6], me[10]];   // row-major
    const inv3 = (a) => { const [a0, a1, a2, a3, a4, a5, a6, a7, a8] = a; const c0 = a4 * a8 - a5 * a7; const c1 = a5 * a6 - a3 * a8; const c2 = a3 * a7 - a4 * a6;
      const det = a0 * c0 + a1 * c1 + a2 * c2 || 1e-12;
      return [c0 / det, (a2 * a7 - a1 * a8) / det, (a1 * a5 - a2 * a4) / det, c1 / det, (a0 * a8 - a2 * a6) / det, (a2 * a3 - a0 * a5) / det, c2 / det, (a1 * a6 - a0 * a7) / det, (a0 * a4 - a1 * a3) / det]; };
    const tr = (a) => [a[0], a[3], a[6], a[1], a[4], a[7], a[2], a[5], a[8]];
    const mul = (a, x, y, z) => [a[0] * x + a[1] * y + a[2] * z, a[3] * x + a[4] * y + a[5] * z, a[6] * x + a[7] * y + a[8] * z];
    const toRootN = tr(inv3(A)); const toLocalN = tr(A);
    const v = new T.Vector3(); const d = [0, 0, 0]; const a = [0, 0, 0]; const b = [0, 0, 0];
    const e = 0.002;
    for (let i = 0; i < pos.count; i += 1) {
      const w = hw[i];
      v.set(P0[i * 3], P0[i * 3 + 1], P0[i * 3 + 2]);
      if ((!sp && !bs) || w <= 0) { pos.setXYZ(i, v.x, v.y, v.z); if (nor && N0) nor.setXYZ(i, N0[i * 3], N0[i * 3 + 1], N0[i * 3 + 2]); continue; }
      v.applyMatrix4(M);
      // ย่อแบบสม่ำเสมอรอบศูนย์หัว (ทิศ normal ไม่เปลี่ยน) — ชิ้นที่ติดหัวแบบ rigid เท่านั้น
      if (bs && w >= 0.99) { v.x = F.cx + (v.x - F.cx) * bs; v.y = F.cy + (v.y - F.cy) * bs; v.z = F.cz + (v.z - F.cz) * bs; }
      if (sp) faceDelta(sp, F, v.x, v.y, v.z, d); else { d[0] = 0; d[1] = 0; d[2] = 0; }
      if (!bs && d[0] === 0 && d[1] === 0 && d[2] === 0) { v.set(P0[i * 3], P0[i * 3 + 1], P0[i * 3 + 2]); pos.setXYZ(i, v.x, v.y, v.z); if (nor && N0) nor.setXYZ(i, N0[i * 3], N0[i * 3 + 1], N0[i * 3 + 2]); continue; }
      if (nor && N0 && !sp) nor.setXYZ(i, N0[i * 3], N0[i * 3 + 1], N0[i * 3 + 2]);   // ย่อสม่ำเสมออย่างเดียว: normal เดิม
      if (nor && N0 && sp) {
        // normal ใหม่ = (I + w·∂d/∂p)^-T · n — Jacobian แบบ central difference
        const col = [];
        for (const [dx, dy, dz] of [[e, 0, 0], [0, e, 0], [0, 0, e]]) {
          faceDelta(sp, F, v.x + dx, v.y + dy, v.z + dz, a); faceDelta(sp, F, v.x - dx, v.y - dy, v.z - dz, b);
          col.push([(a[0] - b[0]) / (2 * e) * w, (a[1] - b[1]) / (2 * e) * w, (a[2] - b[2]) / (2 * e) * w]);
        }
        const J = [1 + col[0][0], col[1][0], col[2][0], col[0][1], 1 + col[1][1], col[2][1], col[0][2], col[1][2], 1 + col[2][2]];
        const Jit = tr(inv3(J));
        let n = mul(toRootN, N0[i * 3], N0[i * 3 + 1], N0[i * 3 + 2]);
        n = mul(Jit, n[0], n[1], n[2]);
        n = mul(toLocalN, n[0], n[1], n[2]);
        const L = Math.hypot(n[0], n[1], n[2]) || 1;
        nor.setXYZ(i, n[0] / L, n[1] / L, n[2] / L);
      }
      v.x += d[0] * w; v.y += d[1] * w; v.z += d[2] * w;
      v.applyMatrix4(Mi);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    pos.needsUpdate = true; if (nor) nor.needsUpdate = true;
    geo.computeBoundingSphere(); geo.computeBoundingBox();
  }
  /** ใช้รูปหน้ากับร่าง + ทุกชิ้นที่ติดหัว (เรียกซ้ำได้ทุกครั้งที่เปลี่ยนทรงหรือโหลดชิ้นใหม่) */
  function applyFaceShape(T, root, bones, baseMeshes, slots, shapeId, cache) {
    if (!cache.frame) cache.frame = headFrame(T, root, bones, baseMeshes);
    const F = cache.frame; if (!F) return;
    const sp = FACE_SHAPES[shapeId] || null;
    const rootInv = root.matrixWorld.clone().invert();
    const list = [...baseMeshes, ...HEAD_SLOTS.flatMap((sl) => slots[sl] || [])];
    for (const m of list) {
      const bs = m.userData.bareS || 0;   // v1.40.0 ที่คาดหัว (model.bareFit) ตอนไม่ใส่ผม: หดเข้าหาศูนย์หัวให้แนบหนังศีรษะ
      const key = `${shapeId || ''}|${bs}`;
      if (!sp && !bs && !m.geometry.userData.fs0) continue;   // ยังไม่เคยเปลี่ยนรูป + ทรงกลม = ไม่ต้องทำอะไร
      if (m.userData.fsKey === key && m.geometry.userData.fs0) continue;
      reshapeMesh(T, m, sp, F, rootInv, bs);
      m.userData.fsShape = shapeId || null; m.userData.fsKey = key;
    }
  }

  function faceProbe(T, root, state) {
    const F = state.fsCache && state.fsCache.frame; if (!F) return null;
    root.updateWorldMatrix(true, true);
    const inv = root.matrixWorld.clone().invert(); const v = new T.Vector3();
    const box = (ms) => { let x0 = Infinity; let x1 = -Infinity; let y0 = Infinity; for (const m of ms) { const pos = m.geometry.getAttribute('position'); const M = bindSpace(m, F); if (!M) continue; const hw = headWeights(m);
      for (let i = 0; i < pos.count; i += 1) { if (hw[i] < 0.99) continue; v.fromBufferAttribute(pos, i).applyMatrix4(M); if ((v.y - F.cy) / F.ry < -0.5) { x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); } y0 = Math.min(y0, v.y); } }
      return { jawW: +(x1 - x0).toFixed(4), chinY: +y0.toFixed(4) }; };
    const info = (m) => { const pos = m.geometry.getAttribute('position'); const M = bindSpace(m, F) || inv.clone().multiply(m.matrixWorld); const hw = headWeights(m); const b = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity]; let n = 0;
      for (let i = 0; i < pos.count; i += 1) { if (hw[i] <= 0) continue; n += 1; v.fromBufferAttribute(pos, i).applyMatrix4(M); b[0] = Math.min(b[0], v.x); b[1] = Math.max(b[1], v.x); b[2] = Math.min(b[2], v.y); b[3] = Math.max(b[3], v.y); b[4] = Math.min(b[4], v.z); b[5] = Math.max(b[5], v.z); }
      return { name: m.name, n, of: pos.count, box: b.map((x) => +x.toFixed(3)) }; };
    return { frame: { ...F, refInv: undefined }, meshes: state.baseMeshes.map(info), slotMeshes: HEAD_SLOTS.flatMap((sl) => (state.slots[sl] || []).map((m) => ({ slot: sl, ...info(m) }))), base: box(state.baseMeshes), shape: (state.baseMeshes[0] && state.baseMeshes[0].userData.fsShape) || null,
      slots: Object.fromEntries(HEAD_SLOTS.filter((s) => state.slots[s]).map((s) => [s, state.slots[s].map((m) => m.userData.fsShape || null)])) };
  }

  // ---------- ความสามารถของเครื่อง: มี WebGL ไหม (คุณภาพปรับเองตามเฟรมจริง ไม่เดาจากจำนวน core) ----------
  let tierCache = null;
  function tier() {
    if (tierCache) return tierCache;
    let gl = null;
    try { const c = document.createElement('canvas'); gl = c.getContext('webgl2') || c.getContext('webgl'); } catch (_) { gl = null; }
    if (!gl || window.__EQ_FORCE_NO_WEBGL) return (tierCache = 'none');
    const lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();
    const save = navigator.connection && navigator.connection.saveData;
    tierCache = save ? 'saver' : 'full';
    return tierCache;
  }
  /** pixel ratio เริ่มต้น: ใช้ความละเอียดจอจริง (Retina/High-DPI) เพดาน 2 และจำกัด pixel รวม ~2.2 ล้าน */
  function startRatio(w, h) {
    const dpr = window.devicePixelRatio || 1;
    let pr = Math.min(dpr, tier() === 'saver' ? 1.5 : 2);
    const maxPx = 2.2e6;
    if (w * h * pr * pr > maxPx) pr = Math.max(1, Math.sqrt(maxPx / (w * h)));
    return pr;
  }

  // ---------- โหลด three.js + GLB (cache) ----------
  let libP = null;
  function lib() {
    if (!libP) libP = import('/vendor/eq-three.min.js?v=0.169.0-6').catch((e) => { libP = null; throw e; });
    return libP;
  }
  const bufs = new Map();   // url -> Promise<ArrayBuffer>
  function fetchBuf(url) {
    if (!bufs.has(url)) {
      const p = fetch(url, { cache: 'force-cache' }).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.arrayBuffer(); });
      p.catch(() => bufs.delete(url));
      bufs.set(url, p);
    }
    return bufs.get(url);
  }
  /** cache เฉพาะ base + ไฟล์ที่ยังใช้อยู่ (ไม่เก็บทั้งร้าน) */
  function trimCache(keep) {
    if (bufs.size <= 24) return;
    for (const k of bufs.keys()) { if (!keep.has(k)) { bufs.delete(k); if (bufs.size <= 18) break; } }
  }
  let manifestP = null;
  function manifest(api) {
    if (!manifestP) manifestP = api('/avatar/models').catch((e) => { manifestP = null; throw e; });
    return manifestP;
  }
  async function parse(T, url) {
    const buf = await fetchBuf(url);
    const loader = new T.GLTFLoader();
    loader.setMeshoptDecoder(T.MeshoptDecoder);
    return new Promise((res, rej) => loader.parse(buf.slice(0), '', res, rej));
  }
  /** วัสดุ PBR จาก GLB (สี/roughness/AO ที่ bake ไว้ใน vertex color) — ปรับให้นุ่ม ไม่มันวาว */
  // ---------- ลายผ้า (normal map แบบ procedural) — สูตรเดียวกับ scripts/avatar3d/blender/eqdetail.py (fabric_height) ----------
  // ใช้ร่วมทุกชิ้น · สร้างครั้งเดียวต่อลาย (256×256 · v1.39.0) · ไม่ต้องดาวน์โหลด texture ต่อชิ้น
  // v1.39.0 Detail v4: + "เงาในร่องลาย" (material.map คูณสี) — ร่องระหว่างห่วงไหมพรม/ขน/ลายทอเข้มขึ้น · สูตรเดียวกับ eqdetail.py (fabric_detail)
  const FAB = {};
  function hash32(i, j, seed) {
    let h = (Math.imul(i >>> 0, 374761393) + Math.imul(j >>> 0, 668265263) + seed) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
    h = (h ^ (h >>> 16)) >>> 0;
    return h / 4294967296;
  }
  function vnoise(u, v, period, seed = 1) {
    const x = u * period; const y = v * period;
    const i = Math.floor(x); const j = Math.floor(y);
    const fx = x - i; const fy = y - j;
    const sx = fx * fx * (3 - 2 * fx); const sy = fy * fy * (3 - 2 * fy);
    const m = (a) => ((a % period) + period) % period;
    const a = hash32(m(i), m(j), seed); const b = hash32(m(i + 1), m(j), seed);
    const c = hash32(m(i), m(j + 1), seed); const d = hash32(m(i + 1), m(j + 1), seed);
    return (a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy;
  }
  const fr = (x) => x - Math.floor(x);
  const S = Math.sin; const PI = Math.PI;
  const FABRIC_H = {
    weave: (u, v) => { const N = 16; const a = S(PI * fr(N * u)); const b = S(PI * fr(N * v)); const c = (Math.floor(N * u) + Math.floor(N * v)) % 2; return (c ? 0.8 * a + 0.2 * b : 0.8 * b + 0.2 * a) + 0.12 * vnoise(u, v, 32); },
    canvas: (u, v) => { const N = 24; return 0.5 * S(PI * fr(N * u)) + 0.5 * S(PI * fr(N * v)) + 0.15 * vnoise(u, v, 32); },
    twill: (u, v) => { const N = 16; return 0.6 * S(PI * fr(N * (u + v))) + 0.25 * S(PI * fr(2 * N * u)) + 0.18 * vnoise(u, v, 64, 3); },
    knit: (u, v) => {   // v1.39.0 ถักนิตติ้งจริง (stockinette): ห่วงเอียงซ้าย-ขวาเป็นรูปตัว V + เกลียวเส้นด้าย
      const x = fr(12 * u); const hx = fr(2 * x); const side = x < 0.5 ? 1 : -1;
      const y = fr(16 * v + side * (hx - 0.5) * 0.55);
      return S(PI * hx) ** 0.7 * S(PI * y) ** 0.5 + 0.12 * S(2 * PI * (hx * 5 + y * 2)) + 0.06 * vnoise(u, v, 64, 29);
    },
    rib: (u) => Math.abs(S(PI * fr(18 * u))) ** 0.7,
    corduroy: (u, v) => Math.abs(S(PI * fr(14 * u))) ** 0.5 + 0.05 * vnoise(u, v, 16),
    leather: (u, v) => 1 - vnoise(u, v, 12, 5) ** 2 + 0.35 * vnoise(u, v, 32, 7),
    fleece: (u, v) => 0.55 * vnoise(u, v, 16, 9) + 0.45 * vnoise(u, v, 48, 11),
    fur: (u, v) => Math.abs(S(PI * fr(28 * u + 0.8 * vnoise(u, v, 4, 31)))) ** 0.35 * (0.6 + 0.4 * vnoise(u, v, 8, 37)) + 0.25 * vnoise(u, v, 64, 41),
    tread: (u, v) => 0.5 + 0.5 * Math.cos(2 * PI * 10 * v),
    mesh: (u, v) => { const dx = fr(14 * u) - 0.5; const dy = fr(14 * v) - 0.5; return Math.min(1, Math.max(0, (Math.hypot(dx, dy) - 0.22) / 0.14)); },
    straw: (u, v) => { const N = 10; const c = (Math.floor(N * u) + Math.floor(N * v * 2)) % 2; return (c ? S(PI * fr(N * u)) : S(PI * fr(N * v))) + 0.2 * vnoise(u, v, 40, 13); },
    quilt: (u, v) => S(PI * fr(3 * v)) ** 0.6,
    poly: (u, v) => 0.3 * S(PI * fr(36 * u)) + 0.3 * S(PI * fr(36 * v)) + 0.08 * vnoise(u, v, 64, 23),
    nylon: (u, v) => 0.3 * S(PI * fr(40 * u)) + 0.3 * S(PI * fr(40 * v)) + ((fr(8 * u) < 0.07 || fr(8 * v) < 0.07) ? 0.55 : 0),   // ripstop
    hair: (u, v) => 0.55 * Math.abs(S(PI * fr(12 * u + 0.35 * vnoise(u, v, 8, 17)))) ** 0.5 + 0.3 * vnoise(u, 0, 32, 19) + 0.15 * Math.abs(S(PI * fr(3 * u))),
  };
  const DETAIL = { knit: 0.42, rib: 0.34, fur: 0.4, fleece: 0.1, corduroy: 0.3, straw: 0.32, quilt: 0.22, tread: 0.25, mesh: 0.3,
    weave: 0.14, canvas: 0.14, twill: 0.18, leather: 0.16, poly: 0.07, nylon: 0.1, hair: 0.3 };
  const FABD = {};
  function fabricTexture(T, name) {
    if (FAB[name] !== undefined) return FAB[name];
    const fn = FABRIC_H[name];
    if (!fn) { FAB[name] = null; FABD[name] = null; return null; }
    const N = 256; const h = new Float32Array(N * N);
    for (let y = 0; y < N; y += 1) for (let x = 0; x < N; x += 1) h[y * N + x] = fn((x + 0.5) / N, (y + 0.5) / N);
    // เงาในร่องลาย: 1 − k·(1 − h ที่ปรับเป็น 0..1)² (ร่องลึก = เข้มขึ้น · ยอดห่วง = สีเดิม)
    const k = DETAIL[name];
    if (k) {
      let lo = Infinity; let hi = -Infinity;
      for (let i = 0; i < h.length; i += 1) { if (h[i] < lo) lo = h[i]; if (h[i] > hi) hi = h[i]; }
      const span = hi > lo ? hi - lo : 1; const dp = new Uint8Array(N * N * 4);
      for (let i = 0; i < h.length; i += 1) {
        const t = 1 - (h[i] - lo) / span; const d = Math.min(1, Math.max(0, 1 - k * t * t)) * 255;
        dp[i * 4] = d; dp[i * 4 + 1] = d; dp[i * 4 + 2] = d; dp[i * 4 + 3] = 255;
      }
      const dt = new T.DataTexture(dp, N, N);
      dt.wrapS = dt.wrapT = T.RepeatWrapping; dt.repeat.set(64, 64);
      dt.magFilter = T.LinearFilter; dt.minFilter = T.LinearMipmapLinearFilter; dt.generateMipmaps = true; dt.needsUpdate = true;
      FABD[name] = dt;
    } else FABD[name] = null;
    const px = new Uint8Array(N * N * 4);
    const at = (x, y) => h[((y + N) % N) * N + ((x + N) % N)];
    for (let y = 0; y < N; y += 1) {
      for (let x = 0; x < N; x += 1) {
        const dx = (at(x + 1, y) - at(x - 1, y)) * 0.5 * (N / 16); const dy = (at(x, y + 1) - at(x, y - 1)) * 0.5 * (N / 16);
        const l = Math.hypot(dx, dy, 1); const i = (y * N + x) * 4;
        px[i] = ((-dx / l) * 0.5 + 0.5) * 255; px[i + 1] = ((-dy / l) * 0.5 + 0.5) * 255; px[i + 2] = ((1 / l) * 0.5 + 0.5) * 255; px[i + 3] = 255;
      }
    }
    const t = new T.DataTexture(px, N, N);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.repeat.set(64, 64);   // UV ใน GLB ถูกย่อ ÷64 (+0.5) ให้อยู่ใน 0..1 เพื่อ quantize เป็น 16 บิต — คูณกลับตรงนี้ (ต้องตรงกับ UV_SCALE ใน eqdetail.py)
    t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true;
    t.needsUpdate = true;
    FAB[name] = t;
    return t;
  }
  const fabricDetail = (T, name) => { fabricTexture(T, name); return FABD[name] || null; };
  /** ใส่ลายผ้า (normal map + เงาในร่องลาย) ให้ material — ใช้ทั้งตอนโหลดและตอนเปลี่ยนเนื้อผ้า */
  function setFabric(x, T, fabric, k) {
    const tex = T && !lowDetail ? fabricTexture(T, fabric) : null;
    x.normalMap = tex; if (tex) x.normalScale.set(k, -k);
    if (!x.userData.eqPrint) x.map = tex ? fabricDetail(T, fabric) : null;   // map คูณกับสี + vertex color (AO) — 1.0 = สีเดิม · ผ้าพิมพ์ลาย = map คือลายพิมพ์ (ไม่ทับ)
    x.needsUpdate = true;
  }
  /* ---------- v1.41.7 ผ้าพิมพ์ลาย (ลายจาก AI · ตรวจแล้ว) ----------
     model.print = { material: ชื่อ material ที่พิมพ์ลาย, img: url ภาพลาย (ต่อกันได้ไร้รอย), tiles: จำนวนลายตามความสูงชิ้น, tint?: สีคูณ }
     UV ใน GLB เป็นภาพฉายจากด้านหน้า/ด้านบน (หน้า-หลังซ้อนกัน · ด้านข้างยืด) → ใช้ไม่ได้กับลายพิมพ์
     จึงสร้าง UV ชุดที่ 2 (uv1) แบบ "ฉายตามทิศของแต่ละสามเหลี่ยม" (box projection) — ลายไม่ยืด · normal map ลายผ้าเดิมยังใช้ uv ชุดแรก */
  const PRINTS = new Map();
  function printTexture(T, url) {
    if (PRINTS.has(url)) return PRINTS.get(url);
    const pr = new Promise((res) => {
      const img = new Image(); img.crossOrigin = 'anonymous'; img.decoding = 'async';
      img.onload = () => {
        const t = new T.CanvasTexture(img); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping;
        t.channel = 1; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.needsUpdate = true;
        res(t);
      };
      img.onerror = () => res(null);   // โหลดลายไม่ได้ = ใช้เสื้อสีเดิม (ไม่พัง)
      img.src = url;
    });
    PRINTS.set(url, pr); return pr;
  }
  function boxUv(geo, tiles) {
    const g = geo.index ? geo.toNonIndexed() : geo;   // แยกจุดต่อสามเหลี่ยม → แต่ละสามเหลี่ยมเลือกทิศฉายเองได้ (ไม่มีสามเหลี่ยมยืดตรงรอยเปลี่ยนทิศ)
    const P = g.attributes.position; const n = P.count;
    let lo = Infinity; let hi = -Infinity;
    for (let i = 0; i < n; i += 1) { const y = P.getY(i); if (y < lo) lo = y; if (y > hi) hi = y; }
    const k = tiles / ((hi - lo) || 1); const uv = new Float32Array(n * 2);
    const a = [0, 0, 0]; const b = [0, 0, 0]; const c = [0, 0, 0];
    for (let i = 0; i < n; i += 3) {
      for (let j = 0; j < 3; j += 1) { const v = [a, b, c][j]; v[0] = P.getX(i + j); v[1] = P.getY(i + j); v[2] = P.getZ(i + j); }
      const ux = b[0] - a[0]; const uy = b[1] - a[1]; const uz = b[2] - a[2]; const vx = c[0] - a[0]; const vy = c[1] - a[1]; const vz = c[2] - a[2];
      const nx = Math.abs(uy * vz - uz * vy); const ny = Math.abs(uz * vx - ux * vz); const nz = Math.abs(ux * vy - uy * vx);
      for (let j = 0; j < 3; j += 1) {
        const x = P.getX(i + j); const y = P.getY(i + j); const z = P.getZ(i + j);
        const [s0, t0] = nx >= ny && nx >= nz ? [z, y] : ny >= nz ? [x, z] : [x, y];   // ฉายบนระนาบที่สามเหลี่ยมหันหาที่สุด
        uv[(i + j) * 2] = s0 * k; uv[(i + j) * 2 + 1] = t0 * k;
      }
    }
    g.setAttribute('uv1', new T_BufferAttribute(uv, 2));
    return g;
  }
  let T_BufferAttribute = null;
  /** คืนรายการ mesh ที่ใช้จริง (ตัดชิ้น hide ออก — เช่นดอกไม้/ลายสกรีน 3 มิติของต้นแบบที่จะทับลายใหม่) */
  async function applyPrint(meshes, pr, T) {
    if (!pr || !pr.img || !pr.material) return meshes;
    const tex = await printTexture(T, pr.img);
    if (!tex) return meshes;
    const hide = new Set(pr.hide || []);
    const keep = meshes.filter((m) => ![].concat(m.material).every((x) => x && hide.has(x.name)));
    meshes.filter((m) => !keep.includes(m)).forEach((m) => { m.removeFromParent(); m.geometry.dispose(); [].concat(m.material).forEach((x) => x.dispose()); });
    meshes = keep;
    T_BufferAttribute = T.BufferAttribute;
    meshes.forEach((m) => {
      const mats = [].concat(m.material);
      if (!mats.some((x) => x && x.name === pr.material)) { if (pr.recolor) mats.forEach((x) => { if (x && pr.recolor[x.name]) x.color.set(pr.recolor[x.name]); }); return; }
      m.geometry = boxUv(m.geometry, Number(pr.tiles) || 4);
      if (pr.recolor) mats.forEach((x) => { if (x && pr.recolor[x.name]) x.color.set(pr.recolor[x.name]); });   // ปกคอ/ขอบ ให้เข้ากับลาย
      mats.forEach((x) => {
        if (!x || x.name !== pr.material) return;
        x.userData.eqPrint = true; x.map = tex; x.color.set(pr.tint || '#ffffff'); x.needsUpdate = true;
      });
    });
    return meshes;
  }
  let lowDetail = false;   // เครื่องช้ามาก (adaptive quality ลดถึงขั้นต่ำ) -> ปิด normal map ลายผ้า
  function tuneMaterial(m, T) {
    if (m.isMeshStandardMaterial) {
      m.envMapIntensity = 0.9;
      if (m.roughness < 0.35 && !m.metalness) m.roughness = 0.35;
      const f = m.userData && (m.userData.eqFab || m.userData.eq_fabric);
      if (f && T && !lowDetail && !m.normalMap) setFabric(m, T, f, Number(m.userData.eq_nstr) || 0.5);
    }
    return m;
  }

  // ---------- เปลี่ยนสีเครื่องแต่งกาย (Material Region: primary / secondary / accent) ----------
  // ตรงกับ config/avatarColors.js — เนื้อผ้า = ลาย normal map + ความหยาบผิว (PBR)
  const VARIANT = {
    cotton: ['weave', 0.85], polyester: ['poly', 0.55], pique: ['mesh', 0.8], denim: ['twill', 0.8], knit: ['knit', 0.95], fleece: ['fleece', 0.95],
    leather: ['leather', 0.42], nylon: ['nylon', 0.45], wool: ['twill', 0.9], corduroy: ['corduroy', 0.9], canvas: ['canvas', 0.85], mesh: ['mesh', 0.7],
  };
  /** ย้อมเฉพาะ material ของ Region ที่ผู้ใช้เลือก (ซิป กระดุม โลหะ ผิวหนัง ด้ายเย็บ ไม่อยู่ใน Region → ไม่เปลี่ยน) · spec ว่าง = สีเดิมของชิ้น */
  function applyItemColor(meshes, it, spec, T) {
    const info = it && it.color;
    const regions = (info && info.colorable && info.regions) || {};
    const roleOf = {};
    Object.entries(regions).forEach(([role, r]) => { roleOf[r.material] = role; });
    const sp = spec || {};
    const v = sp.variant && VARIANT[sp.variant];
    meshes.forEach((m) => [].concat(m.material).forEach((x) => {
      if (!x || !x.isMeshStandardMaterial) return;
      const role = roleOf[x.name];
      if (!role) return;
      if (!x.userData.eqBase) x.userData.eqBase = { color: x.color.getHex(), rough: x.roughness, fabric: x.userData.eq_fabric || null, nmap: x.normalMap || null };
      const b = x.userData.eqBase;
      if (sp[role]) x.color.set(sp[role]); else x.color.setHex(b.color);
      const fabric = v ? v[0] : b.fabric; const rough = v ? v[1] : b.rough;
      if (x.roughness !== rough) { x.roughness = rough; }
      if ((x.userData.eqFab || b.fabric) !== fabric) {
        x.userData.eqFab = fabric;   // เครื่องช้า (lowDetail) ปิด normal map ชั่วคราว — ค่าเนื้อผ้ายังจำไว้ใช้เมื่อคุณภาพกลับมา
        if (T && !lowDetail) setFabric(x, T, fabric, Number(x.userData.eq_nstr) || 0.35);
      }
    }));
  }

  /** v1.43.0 (รอบ 8) รุ่น HD (model.hd): โมเดลละเอียด + normal map อบรายละเอียดผิว — ใช้ใน viewer ที่ดูตัวละครใกล้ ๆ
      (หน้าแต่งตัว โปรไฟล์ การ์ดกิจกรรม) · ไม่ใช้เมื่อ o.lite (จุดพักใจถ่ายภาพตัวละครหลายคน) หรือเครื่องช้า (lowDetail) */
  const modelUrl = (it, lite) => (it && it.model && it.model.hd && it.model.hd.glbUrl && !lowDetail && !lite ? it.model.hd.glbUrl : it.model.glbUrl);
  let liveViewers = 0;
  /**
   * สร้าง 3D viewer ใน container
   * @param {HTMLElement} el
   * @param {{api:Function, outfit:object, byId:object, label:string, fallbackHtml:string, controls?:boolean, onState?:Function, anim?:string, backdrop?:string}} o
   */
  function mount(el, o) {
    const state = { disposed: false, closed: false, ready: false, outfit: null, slots: {}, gen: {}, missing: [], frames: 0, frameMs: [], quality: null };
    const t = tier();
    el.classList.add('a3-host');
    el.innerHTML = `<div class="a3-stage"><div class="a3-loading" aria-live="polite"><span class="a3-skel" aria-hidden="true"></span><span class="a3-load-text">กำลังโหลด 3D…</span></div></div>
      ${o.controls !== false ? `<div class="a3-tools" role="group" aria-label="ควบคุมมุมมอง 3 มิติ">
        <button type="button" class="a3-btn" data-a3="left" aria-label="หมุนไปทางซ้าย" title="หมุนไปทางซ้าย">${ICON('rotate-ccw')}</button>
        <button type="button" class="a3-btn" data-a3="right" aria-label="หมุนไปทางขวา" title="หมุนไปทางขวา">${ICON('rotate-cw')}</button>
        <button type="button" class="a3-btn" data-a3="in" aria-label="ซูมเข้า" title="ซูมเข้า">${ICON('zoom-in')}</button>
        <button type="button" class="a3-btn" data-a3="out" aria-label="ซูมออก" title="ซูมออก">${ICON('zoom-out')}</button>
        <button type="button" class="a3-btn" data-a3="reset" aria-label="รีเซ็ตมุมกล้อง (ไม่เปลี่ยนชุด)" title="รีเซ็ตมุมกล้อง (ไม่เปลี่ยนชุด)">${ICON('locate-fixed')}</button>
      </div>
      <div class="a3-anims" role="group" aria-label="ดูชุดขณะขยับ (Animation Preview)">${ANIM_BTNS.map(([k, th]) => `<button type="button" class="a3-anim" data-a3-anim="${k}">${th}</button>`).join('')}</div>` : ''}`;
    const stage = el.querySelector('.a3-stage');
    const report = (s, extra) => { el.dataset.a3State = s; if (o.onState) o.onState(s, extra); };

    function fail(err, why) {
      if (state.closed) return;   // ผู้เรียกปิด viewer ไปแล้ว (ออกจากหน้า)
      report('fallback', err);
      const msg = why || (t === 'none' ? 'อุปกรณ์/เบราว์เซอร์นี้แสดง 3D ไม่ได้ — แสดง Avatar แบบ 2D แทน' : 'โหลด 3D ไม่สำเร็จ — แสดง Avatar แบบ 2D แทน');
      stage.innerHTML = `<div class="a3-fallback">${o.fallbackHtml || ''}
        <p class="a3-fail-msg" role="status">${ICON('info', 'icon icon-xs')} ${esc(msg)}</p>
        ${t === 'none' ? '' : `<button type="button" class="btn btn-secondary btn-sm a3-retry">${ICON('refresh-cw', 'icon icon-xs')} ลองโหลด 3D อีกครั้ง</button>`}</div>`;
      const tools = el.querySelector('.a3-tools'); if (tools) tools.hidden = true;
      const r = stage.querySelector('.a3-retry');
      if (r) r.addEventListener('click', () => { const v = mount(el, { ...o, outfit: state.outfit || o.outfit, colors: state.colors || o.colors }); Object.assign(api, v); });
    }

    let T; let renderer; let scene; let camera; let root; let charGroup; let baseMesh; const bones = {}; let mixer = null; let clips = {}; const bodyRegions = {}; const clip = { local: null, plane: null, m: null, rest: null };
    let raf = 0; let visible = true; let dirty = true; let last = 0; let man; let idleAction = null; let ratio = 1;
    // กล้อง: หมุนตัวละครรอบแกน Y (แสงด้านหน้าคงที่) · มุมก้มเงยจำกัด · ระยะจำกัด (ไม่เข้าไปในโมเดล/ไม่หลุดฉาก)
    const HOME = { yaw: 0.32, pitch: 0.08, dist: 2.7 };
    const LIM = { pitch: [-0.12, 0.42], dist: [1.45, 3.6] };
    let view = { ...HOME };
    const TARGET = { y: 0.5 };
    let fpsCap = 60;
    const anim = () => !reduced();

    function placeCam() {
      const d = view.dist;
      camera.position.set(0, TARGET.y + Math.sin(view.pitch) * d, Math.cos(view.pitch) * d);
      // ซูมเข้ามาก ๆ -> เล็งสูงขึ้นไปทางใบหน้า
      const zoomT = Math.max(0, Math.min(1, (HOME.dist - d) / Math.max(0.01, HOME.dist - LIM.dist[0])));
      camera.lookAt(0, TARGET.y + zoomT * 0.28, 0);
      charGroup.rotation.y = view.yaw;
      dirty = true;
    }
    // v1.33.0 กรอบภาพตามขนาดจริงของตัวละคร + ชุด (หมวกสูง เช่น หมวกซานต้า ไม่ถูกตัดหัว) — เดิมใช้ค่าคงที่สูง 1.24 m ศูนย์กลาง 0.5
    const FIT = { h: 1.24, w: 0.78, cy: 0.5 };
    function measure() {
      if (!charGroup || !T.Vector3) return;
      const ry = charGroup.rotation.y; charGroup.rotation.y = 0; charGroup.updateMatrixWorld(true);
      let minY = Infinity; let maxY = -Infinity; let minX = Infinity; let maxX = -Infinity;
      const v = new T.Vector3();
      charGroup.traverse((n) => {
        if (!n.isMesh || !n.visible || !n.geometry) return;
        if (!n.geometry.boundingBox) n.geometry.computeBoundingBox();
        const b = n.geometry.boundingBox; if (!b) return;
        for (let i = 0; i < 8; i += 1) {
          v.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).applyMatrix4(n.matrixWorld);
          if (v.y < minY) minY = v.y; if (v.y > maxY) maxY = v.y; if (v.x < minX) minX = v.x; if (v.x > maxX) maxX = v.x;
        }
      });
      charGroup.rotation.y = ry; charGroup.updateMatrixWorld(true);
      if (!Number.isFinite(maxY)) return;
      // ค่าที่วัดได้ผิดปกติ (เช่นเอฟเฟกต์ลอยไกล) ไม่ให้ภาพเล็กหรือเพี้ยนเกิน
      const top = Math.min(1.6, Math.max(1.12, maxY)); const bottom = Math.max(-0.06, Math.min(0.02, minY));
      FIT.h = top - bottom + 0.14; FIT.cy = (top + bottom) / 2;   // ความกว้างคงเดิม 0.78 (เงา/เอฟเฟกต์ที่พื้นทำให้วัดกว้างเกินจริง)
      state.measured = { minY, maxY, minX, maxX };
      state.fit = { ...FIT };
    }
    function fitDistance() {
      // ให้เห็นเต็มตัว (รวมหมวก/ชุด + ขอบ) ตามสัดส่วนจอและมุมกล้อง
      const vfov = (camera.fov * Math.PI) / 180;
      const hfov = 2 * Math.atan(Math.tan(vfov / 2) * camera.aspect);
      const needH = FIT.h / 2 / Math.tan(vfov / 2);
      const needW = FIT.w / 2 / Math.tan(hfov / 2);
      TARGET.y = FIT.cy;
      LIM.dist[1] = Math.max(3.6, needH * 1.15, needW * 1.15);
      HOME.dist = Math.min(LIM.dist[1], Math.max(2.1, needH, needW));
    }
    function resize() {
      if (!renderer) return;
      const w = Math.max(1, stage.clientWidth); const h = Math.max(1, stage.clientHeight);
      if (!state.quality) ratio = startRatio(w, h);
      renderer.setPixelRatio(ratio);
      renderer.setSize(w, h, false);   // ขนาด drawing buffer = ขนาด CSS × pixel ratio (คมบน Retina)
      camera.aspect = w / h; camera.updateProjectionMatrix();
      const wasHome = view.dist === HOME.dist;
      fitDistance();
      if (wasHome || !state.ready) view.dist = HOME.dist;
      placeCam();
    }
    // ปรับคุณภาพตามเวลาเฟรมจริง: ช้า -> ลด pixel ratio ทีละ 0.25 (ไม่ต่ำกว่า 1) แล้วค่อยลด fps เป็น 30
    function adapt(ms) {
      state.frameMs.push(ms);
      // ประเมินทุก 45 เฟรม หรือเร็วกว่านั้นถ้าเครื่องช้ามาก (≥ 8 เฟรมและใช้เวลารวม > 2 วินาที) — ไม่ต้องรอนานบนเครื่องที่ได้ไม่กี่ fps
      if (!state.adaptT0) state.adaptT0 = performance.now();
      if (state.frameMs.length < 45 && !(state.frameMs.length >= 8 && performance.now() - state.adaptT0 > 2000)) return;
      state.adaptT0 = performance.now();
      const avg = state.frameMs.reduce((a, b) => a + b, 0) / state.frameMs.length;
      state.frameMs = [];
      state.avgFrameMs = avg;
      if (avg > 22) {
        if (ratio > 1) { ratio = Math.max(1, ratio - 0.25); state.quality = 'reduced'; renderer.setPixelRatio(ratio); resize(); }
        else if (fpsCap > 30) {
          fpsCap = 30; state.quality = 'low';
          // ขั้นต่ำสุด: ปิด normal map ลายผ้าด้วย (ประหยัด GPU บนเครื่องช้า)
          lowDetail = true;
          scene.traverse((n) => { if (n.isMesh) [].concat(n.material).forEach((x) => { if (x.normalMap || (x.map && x.map.isDataTexture)) { x.normalMap = null; if (x.map && x.map.isDataTexture) x.map = null; x.needsUpdate = true; } }); });
        }
      }
    }
    function frame(now) {
      raf = 0;
      if (state.disposed || !visible || document.hidden) return;
      const dt = Math.min(0.1, (now - last) / 1000);
      if (now - last >= 1000 / fpsCap - 2) {
        last = now;
        if (mixer && anim() && !state.frozen) { mixer.update(dt); dirty = true; }
        if (anim() && !state.frozen && stepFx(dt)) dirty = true;
        if (dirty) {
          const t0 = performance.now();
          draw();
          dirty = false; state.frames += 1;
          if (anim()) adapt(performance.now() - t0 + (dt > 0.05 ? 25 : 0));
        }
      }
      if (anim() || dirty) raf = requestAnimationFrame(frame);
    }
    const kick = () => { if (!raf && !state.disposed && !state.lost) raf = requestAnimationFrame(frame); };

    // ---------- การควบคุม (pointer events บน canvas · capture ที่ canvas เอง) ----------
    const pointers = new Map(); let pinch0 = 0; let dist0 = view.dist; let lastX = 0; let lastY = 0;
    const setDist = (d) => { const n = Math.max(LIM.dist[0], Math.min(LIM.dist[1], d)); const ch = n !== view.dist; view.dist = n; placeCam(); kick(); return ch; };
    function onDown(e) {
      const c = renderer.domElement;
      try { c.setPointerCapture(e.pointerId); } catch (_) { /* - */ }
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType });
      lastX = e.clientX; lastY = e.clientY;
      if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); dist0 = view.dist; }
      c.classList.add('is-drag');
    }
    function onMove(e) {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType });
      if (pointers.size === 2 && pinch0) {
        const [a, b] = [...pointers.values()];
        setDist(dist0 * (pinch0 / Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)))); return;
      }
      const w = Math.max(200, stage.clientWidth);
      view.yaw += ((e.clientX - lastX) / w) * Math.PI * 1.6;   // ลากเต็มความกว้าง ≈ 290°
      if (e.pointerType === 'mouse') view.pitch = Math.max(LIM.pitch[0], Math.min(LIM.pitch[1], view.pitch + ((e.clientY - lastY) / w) * 1.2));
      lastX = e.clientX; lastY = e.clientY;
      placeCam(); kick();
    }
    function onUp(e) { pointers.delete(e.pointerId); if (pointers.size < 2) pinch0 = 0; if (!pointers.size) renderer.domElement.classList.remove('is-drag'); }
    function onWheel(e) {
      // ซูมด้วย scroll เฉพาะตอนชี้อยู่บนตัวละคร · ถึงขอบแล้วปล่อยให้หน้าเลื่อนต่อ
      if (setDist(view.dist + Math.sign(e.deltaY) * 0.18)) e.preventDefault();
    }
    function reset() { view = { ...HOME }; placeCam(); kick(); }
    function onKey(e) {
      const k = e.key;
      if (k === 'ArrowLeft') view.yaw -= Math.PI / 8; else if (k === 'ArrowRight') view.yaw += Math.PI / 8;
      else if (k === '+' || k === '=') view.dist = Math.max(LIM.dist[0], view.dist - 0.3); else if (k === '-') view.dist = Math.min(LIM.dist[1], view.dist + 0.3);
      else if (k === '0' || k === 'Home') { reset(); e.preventDefault(); return; } else return;
      e.preventDefault(); placeCam(); kick();
    }
    function tool(e) {
      const an = e.target.closest('[data-a3-anim]');
      if (an) { play(an.dataset.a3Anim); return; }
      const b = e.target.closest('[data-a3]'); if (!b || !renderer) return;
      const k = b.dataset.a3;
      if (k === 'left') view.yaw -= Math.PI / 4; else if (k === 'right') view.yaw += Math.PI / 4;
      else if (k === 'in') view.dist = Math.max(LIM.dist[0], view.dist - 0.35); else if (k === 'out') view.dist = Math.min(LIM.dist[1], view.dist + 0.35);
      else { reset(); return; }
      placeCam(); kick();
    }
    el.addEventListener('click', tool);
    const io = 'IntersectionObserver' in window ? new IntersectionObserver((en) => { visible = en[0].isIntersecting; if (visible) { dirty = true; kick(); } }) : null;
    const onVis = () => { if (!document.hidden) { dirty = true; kick(); } };
    const ro = 'ResizeObserver' in window ? new ResizeObserver(() => { resize(); kick(); }) : null;

    // ---------- ประกอบตัวละคร ----------
    function skinTone(bodyId) {
      const hex = (man.base.skinTones || {})[bodyId] || '#e8b48c';
      charGroup.traverse((n) => { if (n.isMesh && n.material && !Array.isArray(n.material) && n.material.name.startsWith('MAT_Skin')) n.material.color.set(hex); });
    }
    function removeSlot(slot) {
      (state.slots[slot] || []).forEach((m) => { m.removeFromParent(); m.geometry.dispose(); [].concat(m.material).forEach((x) => x.dispose()); if (m.skeleton) m.skeleton.dispose(); });   // skeleton.dispose = คืน bone texture (ไม่งั้นรั่วทุกครั้งที่เปลี่ยนชุด)
      delete state.slots[slot];
      if (slot === 'effect' && state.fxp) { disposeFxParticles(state.fxp); state.fxp = null; }
      if (slot === 'effect' && state.fx) { state.fx.pivot.removeFromParent(); state.fx.skels.forEach((k) => k.dispose()); state.fx = null; }
    }
    /** เอฟเฟกต์ที่ขยับได้: แปลง SkinnedMesh (ถ่วงน้ำหนักกระดูกเดียว) → Mesh ธรรมดาใต้ pivot ที่ติดกระดูกนั้น
     *  matrix = boneInverse × bindMatrix → ท่าหยุดนิ่งตรงกับเดิมทุกจุด · หมุน/ลอยรอบ "แกนตั้งของโลก" (แปลงเข้าพิกัดกระดูก) */
    function motionize(meshes, itemId) {
      const spec = FX_MOTION[itemId];
      if (!spec || !meshes.length) return meshes;
      const m0 = meshes[0];
      const si = m0.geometry.getAttribute('skinIndex');
      const bone = m0.skeleton.bones[si ? si.getX(0) : 0];
      if (!bone) return meshes;
      const bi = m0.skeleton.boneInverses[m0.skeleton.bones.indexOf(bone)];
      const pivot = new T.Group(); pivot.name = `fx-pivot:${itemId}`;
      bone.add(pivot);
      bone.updateWorldMatrix(true, false);
      const q = new T.Quaternion(); bone.getWorldQuaternion(q);
      const up = new T.Vector3(0, 1, 0).applyQuaternion(q.invert()).normalize();   // แกนตั้งของโลกในพิกัดกระดูก
      const out = meshes.map((m) => {
        const pm = new T.Mesh(m.geometry, m.material);
        pm.matrixAutoUpdate = false; pm.matrix.copy(bi).multiply(m.bindMatrix); pm.frustumCulled = false;
        pm.userData.itemId = itemId; pm.name = m.name;
        m.removeFromParent();
        pivot.add(pm);
        return pm;
      });
      const mats = out.flatMap((m) => [].concat(m.material)).filter((x) => x.emissive);
      const skels = meshes.map((m) => m.skeleton).filter(Boolean);   // เก็บไว้คืนหน่วยความจำตอนถอด (และใช้ตรวจตำแหน่งในชุดทดสอบ)
      state.fx = { pivot, up, spec, t: Math.random() * 10, mats, base: mats.map((x) => x.emissiveIntensity), skel: skels[0], bindMatrix: m0.bindMatrix.clone(), skels };
      return out;
    }
    function stepFx(dt) {
      const fx = state.fx; const fp = state.fxp;
      if (fp) {   // v1.39.1 อนุภาค + แสงฟุ้งหายใจ
        fp.t += dt; fp.mats.forEach((m) => { m.uniforms.uTime.value = fp.t; });
        if (fp.veilTime) fp.veilTime.value = fp.t;
        if (fp.aura) fp.aura.material.opacity = fp.auraBase * (0.75 + 0.25 * Math.sin(fp.t * 1.4));
      }
      if (!fx) return Boolean(fp);
      fx.t += dt;
      fx.pivot.quaternion.setFromAxisAngle(fx.up, fx.t * fx.spec.spin);
      fx.pivot.position.copy(fx.up).multiplyScalar(Math.sin(fx.t * fx.spec.hz * Math.PI * 2) * fx.spec.bob);
      if (fx.spec.pulse) fx.mats.forEach((x, k) => { x.emissiveIntensity = fx.base[k] * (1 - fx.spec.pulse + fx.spec.pulse * (0.5 + 0.5 * Math.sin(fx.t * 3.1 + k))); });
      return true;
    }
    async function loadSlot(slot, itemId, gen) {
      const it = o.byId[itemId];
      const g = await parse(T, modelUrl(it, o.lite));
      // เลือกชิ้นอื่นไปแล้วระหว่างโหลด -> ทิ้งผลนี้ (กันชุดเก่ากลับมาทับชุดใหม่)
      if (state.disposed || state.gen[slot] !== gen) { g.scene.traverse((n) => { if (n.isMesh) { n.geometry.dispose(); [].concat(n.material).forEach((x) => x.dispose()); if (n.skeleton) n.skeleton.dispose(); } }); return; }
      let meshes = [];
      g.scene.traverse((n) => { if (n.isSkinnedMesh) meshes.push(n); });
      if (!meshes.length) throw new Error(`ไม่มี mesh ใน ${it.id}`);
      if (it.model.print) {   // ผ้าพิมพ์ลาย: เตรียมลายก่อนใส่ชิ้น (ไม่เห็นเสื้อสีเดิมแวบก่อน)
        meshes = await applyPrint(meshes, it.model.print, T);
        if (state.disposed || state.gen[slot] !== gen) return;
      }
      removeSlot(slot);
      meshes.forEach((m) => {
        const sk = m.skeleton;
        const nb = sk.bones.map((b) => bones[b.name]);
        if (nb.some((b) => !b)) throw new Error(`bone ไม่ตรง ${it.id}`);
        m.removeFromParent();
        [].concat(m.material).forEach((x) => tuneMaterial(x, T));
        m.frustumCulled = false;
        m.userData.itemId = itemId;
        baseMesh.parent.add(m);
        m.bind(new T.Skeleton(nb, sk.boneInverses), baseMesh.bindMatrix);
      });
      state.slots[slot] = slot === 'effect' && FX_MOTION[itemId] ? motionize(meshes, itemId) : meshes;
      if (slot === 'effect') {
        try { state.fxp = buildFxParticles(T, itemId, { charGroup, scene, fx: state.fx }); } catch (e) { state.fxp = null; console.warn('[avatar3d] fx particles', e); }   // อนุภาคพัง = ยังเห็นโมเดลเอฟเฟกต์เดิม
      }
      if (slot === 'face' || slot === 'hair') skinTone(state.outfit.body);
      dirty = true; kick();
    }
    /** หมวกที่ครอบศีรษะมี "ระนาบขอบหมวก" (model.clip = [a,b,c] จาก Blender: z = a + b·x + c·y) → ตัดผม/ก้านหูฟังส่วนที่อยู่เหนือระนาบ
     *  (ส่วนนั้นอยู่ในหมวก มองไม่เห็นอยู่แล้ว) — ผมฟู/สูงจึงไม่ทะลุหมวก · ระนาบเคลื่อนตามกระดูก Head ทุกเฟรม (ก้ม/หัน/เต้นได้) */
    function applyHatClip() {
      const hat = state.slots.hat && state.slots.hat[0] && o.byId[state.slots.hat[0].userData.itemId];
      const c = hat && hat.model && hat.model.clip;
      clip.local = c ? new T.Plane(new T.Vector3(c[1], -1, -c[2]), c[0]).normalize() : null;
      ['hair', 'headphones'].forEach((sl) => (state.slots[sl] || []).forEach((m) => [].concat(m.material).forEach((x) => {
        const want = clip.local ? [clip.plane] : null;
        if ((x.clippingPlanes || null) !== want) { x.clippingPlanes = want; x.needsUpdate = true; }
      })));
      state.hatClip = Boolean(clip.local);
    }
    function syncClip() {
      if (!clip.local || !clip.rest) return;
      const h = bones.Head;
      h.updateWorldMatrix(true, false);
      clip.m.multiplyMatrices(h.matrixWorld, clip.rest);   // = ท่าปัจจุบันของหัว (world) × ท่าพักของหัว^-1 (ในพิกัดตัวละคร)
      clip.plane.copy(clip.local).applyMatrix4(clip.m);
    }
    function draw() { syncClip(); renderer.render(scene, camera); }
    /** ซ่อนส่วนร่างกายที่ชิ้นที่ "โหลดเสร็จแล้ว" ปิดมิด (ข้อมูล masks มาจากการตรวจใน Blender) · ถอดชิ้นออก = แสดงกลับ */
    function applyMasks() {
      const hide = new Set();
      for (const [slot, ms] of Object.entries(state.slots)) {
        const it = ms && ms[0] && o.byId[ms[0].userData.itemId];
        if (it && it.model && it.model.masks && ms.every((m) => m.visible)) it.model.masks.forEach((r) => hide.add(r));
      }
      for (const [r, ms] of Object.entries(bodyRegions)) ms.forEach((m) => { m.visible = !hide.has(r) || state.debugNoMask; });
      state.masked = [...hide];
      dirty = true;
    }
    function recolor() {
      for (const ms of Object.values(state.slots)) {
        const id = ms && ms[0] && ms[0].userData.itemId;
        if (id) applyItemColor(ms, o.byId[id], (state.colors || {})[id], T);
      }
      dirty = true; kick();
    }
    /** เปลี่ยนสีอย่างเดียว (Preview ทันที ไม่ต้องโหลดโมเดลใหม่) */
    function setColors(colors) { state.colors = { ...(colors || {}) }; recolor(); }
    function setBackdrop(outfit) {
      const it = o.byId[outfit.background];
      const part = it && it.parts && it.parts[0];
      stage.style.backgroundImage = part ? `url("${part.url}")` : '';
      stage.classList.toggle('has-bg', Boolean(part));
    }
    /** สลับชุด: ถอด/ใส่เฉพาะ slot ที่เปลี่ยน · คืน { missing: ชื่อชิ้นที่ไม่มี 3D } */
    async function setOutfit(outfit, colors) {
      if (colors !== undefined) state.colors = { ...(colors || {}) };
      if (!renderer) { state.pending = { ...outfit }; return { missing: [] }; }
      const prev = state.outfit || {};
      state.outfit = { ...outfit };
      skinTone(outfit.body);
      setBackdrop(outfit);
      const missing = [];
      const jobs = [];
      WEAR.forEach((slot) => {
        const id = outfit[slot] || null;
        const it = id && o.byId[id];
        if (it && !it.model) missing.push(it.name);
        if (prev[slot] === id && (state.slots[slot] || !id)) return;
        state.gen[slot] = (state.gen[slot] || 0) + 1;
        if (!id || !it || !it.model) { removeSlot(slot); return; }
        jobs.push(loadSlot(slot, id, state.gen[slot]));
      });
      state.missing = missing;
      report('loading-items');
      await Promise.all(jobs);
      recolor();
      applyMasks();
      applyHatClip();
      { // v1.40.0 ที่คาดหัว/เขากวาง (model.bareFit = สัดส่วนย่อ) ออกแบบให้วางบนผม → ไม่ใส่ผมก็หดลงแนบหัว ไม่ลอย
        const hatIt = state.slots.hat && state.slots.hat[0] && o.byId[state.slots.hat[0].userData.itemId];
        const bf = hatIt && hatIt.model && Number(hatIt.model.bareFit);
        const bs = bf > 0.5 && bf < 1 && !state.slots.hair ? bf : 0;
        (state.slots.hat || []).forEach((m) => { m.userData.bareS = bs; });
      }
      if (state.fsCache) applyFaceShape(T, root, bones, state.baseMeshes, state.slots, state.outfit.faceshape, state.fsCache);
      // วัดขนาดตัวละครใหม่หลังเปลี่ยนชุด → ถ้ากล้องอยู่ตำแหน่งปกติ ปรับระยะให้เห็นเต็มตัว (ถ้าผู้ใช้ซูมเองอยู่ ไม่ไปยุ่ง)
      { const atHome = view.dist === HOME.dist; measure(); fitDistance(); if (atHome || !state.ready) view.dist = HOME.dist; placeCam(); }
      trimCache(new Set([man.base.glbUrl, ...Object.values(state.outfit).map((id) => o.byId[id] && o.byId[id].model && modelUrl(o.byId[id], o.lite)).filter(Boolean)]));
      dirty = true; kick();
      if (state.ready) report('ready', { missing });
      return { missing };
    }
    function play(name) {
      if (!mixer || !clips[name] || !anim()) return;
      const a = mixer.clipAction(clips[name]);
      a.reset(); a.setLoop(name === 'walk' ? T.LoopRepeat : T.LoopOnce, name === 'walk' ? 3 : 1); a.clampWhenFinished = false; a.fadeIn(0.2).play();
      if (idleAction) idleAction.fadeOut(0.2);
      const done = (ev) => { if (ev.action !== a) return; mixer.removeEventListener('finished', done); a.fadeOut(0.25); if (idleAction) idleAction.reset().fadeIn(0.25).play(); };
      mixer.addEventListener('finished', done);
      kick();
    }
    /** portrait (หัว/ไหล่) สำหรับ avatarThumbnail — 256×256 WebP (Safari: PNG) */
    /** ภาพนิ่ง: 'head' = รูปโปรไฟล์ (ครึ่งบน) · 'full' = เต็มตัว (ภาพตัวอย่างชุดที่บันทึกไว้) — ไม่ขึ้นกับมุมที่ผู้ใช้หมุนอยู่ */
    /* v1.25.3 opts: { format: 'png' (คงคุณภาพ/โปร่งใสเต็ม · ไม่ย่อ), ground: false (ซ่อนเงาวงกลมใต้เท้า — ผู้ประกอบภาพวาดเงาเอง) } */
    function snapshot(size = 256, framing = 'head', yaw = 0.28, opts = {}) {
      if (!renderer) return null;
      const gs = state.groundShadow; const gsVis = gs ? gs.visible : true;
      if (gs && opts.ground === false) gs.visible = false;
      const keep = { w: stage.clientWidth, h: stage.clientHeight, pr: renderer.getPixelRatio(), view: { ...view }, aspect: camera.aspect };
      renderer.setPixelRatio(1); renderer.setSize(size, size, false);
      camera.aspect = 1; camera.updateProjectionMatrix();
      charGroup.rotation.y = yaw;
      if (framing === 'full') {
        const d = 1.18 / 2 / Math.tan((camera.fov * Math.PI) / 360);
        camera.position.set(0, 0.56, d); camera.lookAt(0, 0.52, 0);
      } else if (framing === 'feet') { camera.position.set(0, 0.2, 0.95); camera.lookAt(0, 0.08, 0); }   // QA: รองเท้า/ข้อเท้า
      else if (framing === 'catalog') {
        // v1.39.1 ภาพย่อในร้านแบบเดียวกับ Blender (กล้อง ortho · ก้ม 6° · เห็นสูง opts.scale ม. · ศูนย์ opts.cy) — ใช้ทำภาพย่อเอฟเฟกต์ที่มีอนุภาค
        const fov0 = camera.fov; camera.fov = 6; camera.updateProjectionMatrix(); keep.fov = fov0;
        const sc = opts.scale || 1.012; const cy = opts.cy == null ? 0.462 : opts.cy; const d = sc / 2 / Math.tan((3 * Math.PI) / 180); const p = (6 * Math.PI) / 180;
        camera.position.set(0, cy + Math.sin(p) * d, Math.cos(p) * d); camera.lookAt(0, cy, 0);
      }
      else { camera.position.set(0, 0.84, 1.78); camera.lookAt(0, 0.74, 0); }   // style v3: หัวใหญ่ขึ้น (ศูนย์หัว ≈ 0.76)
      draw();
      if (opts.into) {   // v1.41.5 วาดผลลงผ้าใบ 2D ที่ให้มา (ใช้ผสมเฟรมเอฟเฟกต์ให้วนต่อเนื่อง) แทนการคืน URL
        const c = opts.into; c.globalCompositeOperation = 'lighter'; c.globalAlpha = opts.alpha == null ? 1 : opts.alpha; c.drawImage(renderer.domElement, 0, 0, size, size); c.globalAlpha = 1;
      }
      let url = opts.into ? null : opts.format === 'png' ? renderer.domElement.toDataURL('image/png') : renderer.domElement.toDataURL('image/webp', 0.86);
      if (url && opts.format !== 'png' && !url.startsWith('data:image/webp')) {
        // Safari รุ่นที่ยังเข้ารหัส WebP ไม่ได้ -> PNG · ถ้าใหญ่เกินที่เซิร์ฟเวอร์รับ (80 KB) ย่อลงแล้วเรนเดอร์ใหม่
        url = renderer.domElement.toDataURL('image/png');
        if (url.length * 0.75 > 78 * 1024) {
          const s2 = Math.round(size * 0.7); renderer.setSize(s2, s2, false); draw();
          url = renderer.domElement.toDataURL('image/png');
        }
      }
      if (gs) gs.visible = gsVis;
      renderer.setPixelRatio(keep.pr); renderer.setSize(keep.w, keep.h, false);
      if (keep.fov) camera.fov = keep.fov;
      camera.aspect = keep.aspect; camera.updateProjectionMatrix(); view = keep.view; placeCam();
      draw();
      return url;
    }
    /** v1.41.0 จุดพักใจ: ภาพนิ่งเต็มตัวตามท่าจริงของ rig — poses = [[ชื่อท่า|null, สัดส่วนเวลา 0..1], ...] (null = ยืนปกติ)
     *  ใช้ทำสไปรต์ตัวละครในล็อบบี้ (ก้าวเดิน/นั่ง/โบกมือ) · PNG โปร่งใส ไม่มีเงาวงกลม · ท่าที่ไม่มีในโมเดล → ใช้ภาพยืน */
    function snapshotPoses(size = 160, yaw = 0.42, poses = [[null, 0]]) {
      if (!renderer) return null;
      const opts = { format: 'png', ground: false };
      const wasIdle = Boolean(idleAction && idleAction.isRunning());
      const out = [];
      for (const [name, f] of poses) {
        const c = name && mixer ? clips[name] : null;
        if (!c) { if (idleAction && wasIdle) { idleAction.reset().play(); idleAction.time = 0; } if (mixer) mixer.update(0); out.push(snapshot(size, 'full', yaw, opts)); continue; }
        if (idleAction) idleAction.stop();
        const a = mixer.clipAction(c);
        a.reset(); a.setLoop(T.LoopRepeat, Infinity); a.setEffectiveWeight(1); a.play();
        a.time = Math.min(c.duration * 0.999, Math.max(0, f) * c.duration); mixer.update(0);
        out.push(snapshot(size, 'full', yaw, opts));
        a.stop();
      }
      if (idleAction && wasIdle) idleAction.reset().play();
      if (mixer) mixer.update(0);
      dirty = true; kick();
      return out;
    }
    /** v1.41.4 จุดพักใจ: ภาพเฉพาะเอฟเฟกต์ (ซ่อนตัวละคร) ไล่ตามเวลา → หน้าล็อบบี้วนเป็นแอนิเมชัน (เอฟเฟกต์ไม่นิ่ง)
     *  opts.aura: false = ไม่รวมแสงฟุ้งด้านหลัง · 'only' = แสงฟุ้งอย่างเดียว (วางไว้หลังตัวละคร) · คืน [] ถ้าไม่ได้ใส่เอฟเฟกต์ */
    function snapshotFx(size = 160, yaw = 0.3, n = 24, loop = 3, opts = {}) {
      if (!renderer || !(state.fx || state.fxp)) return [];
      const roots = new Set([state.fx && state.fx.pivot, ...(state.slots.effect || []), ...(state.fxp ? state.fxp.points : []), state.fxp && state.fxp.aura].filter(Boolean));
      const inFx = (o) => { for (let q = o; q; q = q.parent) if (roots.has(q)) return true; return false; };
      const hidden = [];
      const hide = (o) => { if (o && o.visible) { o.visible = false; hidden.push(o); } };
      // ตัวละคร: วาดลงความลึกอย่างเดียว (ไม่มีสี) → อนุภาคที่อยู่หลังตัวถูกบังตามจริง แต่ภาพที่ได้มีแค่เอฟเฟกต์
      const masked = [];
      charGroup.traverse((o) => {
        if (inFx(o)) return;
        // v1.41.5 (แพตช์เดิม) ปิดสีทุกชิ้น "รวมชิ้นที่ซ่อนอยู่" ด้วย — เสื้อกล้าม/ถุงเท้าของตัวเปล่า (BODY_torso/BODY_foot) ถูกเปิดกลับระหว่างเรนเดอร์ท่า
        //   เดิมข้ามชิ้นที่ซ่อน → ติดมาในภาพเอฟเฟกต์เป็นแผ่นสีขาวทับลายเสื้อ (เห็นชัดตอนมองด้านข้าง)
        if ((o.isMesh || o.isSkinnedMesh) && !o.isPoints) { [].concat(o.material).forEach((m) => { if (m && m.colorWrite !== false) { masked.push(m); m.colorWrite = false; } }); }
        else if ((o.isPoints || o.isSprite) && o.visible) hide(o);
      });
      const aura = state.fxp && state.fxp.aura;
      if (opts.aura === false) hide(aura);
      // v1.42.0 (แพตช์เดิม) particles:false = อบเฉพาะโมเดลเอฟเฟกต์ (อนุภาคเล่นสดในจุดพักใจ) · ดาวหางวิ่งตามวงแหวน (ring) ผูกกับโมเดล จึงอบไว้ด้วย
      if (opts.particles === false && state.fxp) state.fxp.points.forEach((o) => { if (!/:ring$/.test(o.name || '')) hide(o); });
      if (opts.aura === 'only') { if (!aura) { hidden.forEach((o) => { o.visible = true; }); masked.forEach((m) => { m.colorWrite = true; }); return []; } roots.forEach((r) => { if (r !== aura) hide(r); }); }
      const t0 = state.fx ? state.fx.t : 0; const tp0 = state.fxp ? state.fxp.t : 0;
      const out = [];
      const count = opts.aura === 'only' ? 1 : n;
      // v1.41.5 วนต่อเนื่องไม่สะดุด: เล่นเอฟเฟกต์ช่วงเวลา t+loop ตามปกติ แล้วช่วง 1.2 วิสุดท้ายค่อย ๆ ผสมไปหาเวลา t (เฟรมแรกของรอบถัดไป)
      //   เฟรม = (1−w)·A(t+loop) + w·A(t) · w = 0 จนถึงช่วงท้าย แล้วไล่ 0→1 แบบนุ่ม · เฟรมสุดท้าย → เฟรมแรก ต่อกันพอดี (ไม่เห็นรอยวนทุก 3 วิ)
      //   ผสมแค่ช่วงท้าย = ภาพซ้อนจาง ๆ เกิดสั้น ๆ (ของชิ้นใหญ่ เช่นหนังสือ/วงแหวน ไม่ซ้อนตลอดรอบ) · จำนวนเฟรม/หน่วยความจำเท่าเดิม
      const seamless = opts.seamless !== false && count > 1;
      const cv = seamless ? document.createElement('canvas') : null; if (cv) { cv.width = size; cv.height = size; }
      const at = (t) => { if (state.fx) state.fx.t = t; if (state.fxp) state.fxp.t = t; stepFx(0); };
      for (let i = 0; i < count; i += 1) {
        const t = 2 + (i / count) * loop;
        if (!seamless) { at(t); out.push(snapshot(size, 'full', yaw, { format: 'png', ground: false })); continue; }
        const c = cv.getContext('2d'); c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, size, size);
        const XF = Math.min(loop, 1.2); const u = Math.max(0, ((i / count) * loop - (loop - XF)) / XF); const w = u * u * (3 - 2 * u);
        if (w > 0) { at(t); snapshot(size, 'full', yaw, { ground: false, into: c, alpha: w }); }
        at(t + loop); snapshot(size, 'full', yaw, { ground: false, into: c, alpha: 1 - w });
        out.push(cv.toDataURL('image/png'));
      }
      hidden.forEach((o) => { o.visible = true; }); masked.forEach((m) => { m.colorWrite = true; });
      if (state.fx) state.fx.t = t0; if (state.fxp) state.fxp.t = tp0; stepFx(0);
      dirty = true; kick();
      return out;
    }
    function snapshotWalk(size = 160, n = 4, yaw = 0.42) {
      return snapshotPoses(size, yaw, [[null, 0], ...Array.from({ length: n }, (_, i) => ['walk', i / n])]);
    }
    function dispose() { state.closed = true; teardown(); }
    function teardown() {
      if (state.disposed) return;
      state.disposed = true;
      if (raf) cancelAnimationFrame(raf);
      if (io) io.disconnect(); if (ro) ro.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      el.removeEventListener('click', tool);
      if (renderer) {
        scene.traverse((n) => { if (n.isMesh) { n.geometry.dispose(); [].concat(n.material).forEach((x) => x.dispose()); if (n.skeleton) n.skeleton.dispose(); } });
        if (state.fxp) { disposeFxParticles(state.fxp); state.fxp = null; }
        if (state.fx) { state.fx.skels.forEach((k) => k.dispose()); state.fx = null; }
        if (scene.environment) scene.environment.dispose();
        renderer.dispose(); if (!state.lost) renderer.forceContextLoss(); liveViewers = Math.max(0, liveViewers - 1);
      }
    }

    // ฟังก์ชันล้วน: ปุ่ม "ลองใหม่"/context restore แทนที่ได้ทั้งชุด
    // ตรวจสอบ (E2E/QA): สีจริงของ material ในชิ้นที่สวม
    const materials = () => Object.entries(state.slots).flatMap(([slot, ms]) => ms.flatMap((m) => [].concat(m.material).map((x) => ({ slot, name: x.name, color: `#${x.color.getHexString()}`, rough: +x.roughness.toFixed(2), fabric: x.userData.eqFab || x.userData.eq_fabric || null }))));
    const api = { setOutfit, setColors, _materials: materials, fit: () => state.fit || null, play, snapshot, snapshotWalk, snapshotPoses, snapshotFx, hasFx: () => Boolean(state.fx || state.fxp), dispose, missing: () => state.missing, isReady: () => state.ready, tier: t,
      view: () => ({ ...view }), slots: () => Object.fromEntries(Object.entries(state.slots).map(([k, v]) => [k, v[0] && v[0].userData.itemId])),
      stats: () => (renderer ? { frames: state.frames, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles,
        geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, pixelRatio: renderer.getPixelRatio(),
        devicePixelRatio: window.devicePixelRatio || 1, buffer: [renderer.domElement.width, renderer.domElement.height],
        css: [stage.clientWidth, stage.clientHeight], fpsCap, quality: state.quality || 'full', avgFrameMs: state.avgFrameMs || null } : null),
      // ตรวจ asset (ใช้ใน test): กล่องขอบเขตของแต่ละ slot หลัง skinning ในพิกัดตัวละคร (หันหน้าตรง) — ยืนยันว่าชิ้นผูกกับ rig ถูกตำแหน่ง
      clipNames: () => Object.keys(clips),
      // ตรวจรูปหน้า (ใช้ใน test): กรอบหัว + กล่องขอบเขตของส่วนหน้า/คาง (ใต้ระดับตา) ในพิกัดตัวละคร
      faceProbe: () => faceProbe(T, root, state),
      masked: () => state.masked || [],
      // ทดสอบเท่านั้น (v1.39.1): ชั้นอนุภาคของเอฟเฟกต์ที่สวมอยู่
      // ตั้งเวลาเอฟเฟกต์ให้แน่นอน (ใช้ทำภาพย่อร้านค้า/ทดสอบ) — t=0 = ท่าเดิมของโมเดล
      _fxSeek: (t, tp) => { const v = Math.max(0, Number(t) || 0); if (state.fx) state.fx.t = v; if (state.fxp) state.fxp.t = tp == null ? v : Math.max(0, Number(tp) || 0); stepFx(0); return true; },
      _fxp: () => (state.fxp ? { emitters: state.fxp.points.map((p) => ({ name: p.name, count: p.userData.flakes || p.geometry.getAttribute('aSeed').count, tris: p.isMesh ? p.geometry.getAttribute('position').count / 3 : 0, parent: p.parent && p.parent.name })), aura: Boolean(state.fxp.aura), t: state.fxp.t } : null),
      _noMask: (on) => { state.debugNoMask = Boolean(on); applyMasks(); kick(); },
      // ทดสอบเท่านั้น: สถานะเอฟเฟกต์ที่ขยับ + ตรวจว่าท่าหยุดนิ่งตรงกับแบบ skinning เดิม (ระยะต่างสูงสุดของจุดตัวอย่าง · เมตร)
      _fx: () => {
        const fx = state.fx; if (!fx) return null;
        const pm = fx.pivot.children[0]; const pos = pm.geometry.getAttribute('position');
        const save = { q: fx.pivot.quaternion.clone(), p: fx.pivot.position.clone() };
        fx.pivot.quaternion.identity(); fx.pivot.position.set(0, 0, 0); root.updateMatrixWorld(true);
        // ตำแหน่งแบบ skinning (attached): Σ w · bone.matrixWorld · boneInverse · bindMatrix · p
        const si = pm.geometry.getAttribute('skinIndex'); const sw = pm.geometry.getAttribute('skinWeight');
        let err = 0; const a = new T.Vector3(); const b = new T.Vector3(); const c = new T.Vector3(); const M = new T.Matrix4();
        for (let i = 0; i < pos.count; i += Math.max(1, Math.floor(pos.count / 40))) {
          a.fromBufferAttribute(pos, i).applyMatrix4(pm.matrixWorld);
          b.set(0, 0, 0);
          for (let k = 0; k < 4; k++) {
            const w = sw.getComponent(i, k); if (!w) continue;
            const j = si.getComponent(i, k);
            M.multiplyMatrices(fx.skel.bones[j].matrixWorld, fx.skel.boneInverses[j]).multiply(fx.bindMatrix);
            b.add(c.fromBufferAttribute(pos, i).applyMatrix4(M).multiplyScalar(w));
          }
          err = Math.max(err, a.distanceTo(b));
        }
        fx.pivot.quaternion.copy(save.q); fx.pivot.position.copy(save.p); root.updateMatrixWorld(true);
        return { t: fx.t, angle: 2 * Math.acos(Math.min(1, Math.abs(save.q.w))), up: fx.up.toArray(), restErr: err };
      },
      _setVisible: (which, on) => { const ms = which === 'base' ? (() => { const a = []; root.traverse((n) => { if (n.isSkinnedMesh && !n.userData.itemId) a.push(n); }); return a; })() : (state.slots[which] || []); ms.forEach((m) => { m.visible = on; }); dirty = true; kick(); },
      // ตรึงท่า: clip ที่เวลา t วินาที (ใช้ใน Animation Regression Test และ QA) · name = null -> กลับไปท่า Idle ตามปกติ
      _pose: (name, t = 0) => {
        if (!mixer) return false;
        mixer.stopAllAction();
        if (name && clips[name]) { const a = mixer.clipAction(clips[name]); a.reset(); a.play(); a.paused = true; a.time = t; mixer.update(0); state.frozen = true; }
        else { state.frozen = false; if (idleAction) { idleAction.reset().play(); mixer.update(0); } }
        root.updateMatrixWorld(true); dirty = true; kick(); return true;
      },
      _clip: () => ({ local: clip.local && [clip.local.normal.toArray(), clip.local.constant], plane: clip.plane && [clip.plane.normal.toArray(), clip.plane.constant], head: bones.Head && bones.Head.getWorldPosition(new T.Vector3()).toArray() }),
      _slotBoxes: () => {
        if (!charGroup) return {};
        const yaw = charGroup.rotation.y; charGroup.rotation.y = 0; charGroup.updateMatrixWorld(true);
        const out = {};
        for (const [slot, ms] of Object.entries(state.slots)) {
          let b = null;
          ms.forEach((m) => { let x; if (m.computeBoundingBox) { m.computeBoundingBox(); x = m.boundingBox.clone().applyMatrix4(m.matrixWorld); } else if (m.geometry) { m.geometry.computeBoundingBox(); x = m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld); } if (x && !x.isEmpty()) b = b ? b.union(x) : x; });   // v1.25.0 ชุดทดสอบ: ชิ้นที่ไม่ใช่ SkinnedMesh (เช่น เอฟเฟกต์) ไม่ทำให้ล้ม
          if (b) out[slot] = { min: [b.min.x, b.min.y, b.min.z].map((v) => +v.toFixed(3)), max: [b.max.x, b.max.y, b.max.z].map((v) => +v.toFixed(3)), meshes: ms.length, visible: ms.every((m) => m.visible && m.parent) };
        }
        charGroup.rotation.y = yaw; charGroup.updateMatrixWorld(true);
        return out;
      },
      _loseContext: () => { const x = renderer && renderer.getContext().getExtension('WEBGL_lose_context'); if (x) { x.loseContext(); setTimeout(() => x.restoreContext(), 300); } } };

    // ---------- เริ่ม ----------
    if (t === 'none') { fail(new Error('no webgl')); return api; }
    const timeout = setTimeout(() => { if (!state.ready) { teardown(); fail(new Error('timeout')); } }, 25000);
    (async () => {
      try {
        report('loading');
        [T, man] = await Promise.all([lib(), manifest(o.api)]);
        if (!man.base) throw new Error('no base');
        const g = await parse(T, man.base.glbUrl);
        if (state.disposed) return;
        renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'default' });
        liveViewers += 1;
        renderer.outputColorSpace = T.SRGBColorSpace;
        renderer.localClippingEnabled = true;
        clip.plane = new T.Plane(); clip.m = new T.Matrix4();
        renderer.toneMapping = T.NeutralToneMapping;
        renderer.toneMappingExposure = 1.05;
        scene = new T.Scene();
        const pm = new T.PMREMGenerator(renderer);
        scene.environment = pm.fromScene(new T.RoomEnvironment(), 0.04).texture;   // แสงนุ่มรอบทิศ (สร้างครั้งเดียว ไม่โหลดไฟล์)
        pm.dispose();
        camera = new T.PerspectiveCamera(28, 1, 0.05, 20);
        scene.add(new T.HemisphereLight(0xffffff, 0xc7d2ea, 0.55));
        const key = new T.DirectionalLight(0xfff6ec, 1.25); key.position.set(-1.4, 2.4, 2.6); scene.add(key);
        const rim = new T.DirectionalLight(0xdfe8ff, 0.8); rim.position.set(1.6, 1.8, -2.2); scene.add(rim);
        const shadow = new T.Mesh(new T.CircleGeometry(0.28, 40), new T.MeshBasicMaterial({ color: 0x1b2340, transparent: true, opacity: 0.16, depthWrite: false }));
        shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.002; scene.add(shadow); state.groundShadow = shadow;
        charGroup = new T.Group(); scene.add(charGroup);
        root = g.scene; charGroup.add(root);
        root.traverse((n) => {
          if (n.isBone) bones[n.name] = n;
          if (n.isSkinnedMesh) {
            baseMesh = n; n.frustumCulled = false; [].concat(n.material).forEach((x) => tuneMaterial(x, T));
            // ส่วนร่างกาย (BODY_<region>) — ซ่อนได้เมื่อเสื้อผ้าที่สวมปิดมิด (Body Mask: กันผิวโผล่ทะลุผ้าตอนขยับ)
            for (let p = n; p; p = p.parent) { const m = /^BODY_([a-z]+)/.exec(p.name || ''); if (m) { (bodyRegions[m[1]] = bodyRegions[m[1]] || []).push(n); break; } }
          }
        });
        if (!baseMesh) throw new Error('no base mesh');
        // รูปหน้า: กรอบหัวจากท่าพัก (ก่อนเล่น animation)
        state.baseMeshes = []; root.traverse((n) => { if (n.isSkinnedMesh) state.baseMeshes.push(n); });
        state.fsCache = { frame: headFrame(T, root, bones, state.baseMeshes) };
        // ท่าพักของหัว (ก่อนเล่น animation) — ใช้ย้ายระนาบขอบหมวกตามหัว
        if (bones.Head) { root.updateWorldMatrix(true, true); clip.rest = bones.Head.matrixWorld.clone().premultiply(charGroup.matrixWorld.clone().invert()).invert(); }
        clips = Object.fromEntries(g.animations.map((c) => [c.name.replace('ANIM_', '').toLowerCase(), c]));
        mixer = new T.AnimationMixer(root);
        if (clips.idle) { idleAction = mixer.clipAction(clips.idle); idleAction.setLoop(T.LoopRepeat, Infinity); idleAction.play(); mixer.update(0); }
        const c = renderer.domElement;
        c.className = 'a3-canvas';
        c.tabIndex = 0;
        c.setAttribute('role', 'img');
        c.setAttribute('aria-label', `${o.label || 'อวตาร 3 มิติ'} — ลากหรือใช้ปุ่มลูกศรเพื่อหมุน, + − เพื่อซูม, 0 เพื่อรีเซ็ต`);
        stage.innerHTML = '';
        stage.appendChild(c);
        c.addEventListener('pointerdown', onDown);
        c.addEventListener('pointermove', onMove);
        c.addEventListener('pointerup', onUp);
        c.addEventListener('pointercancel', onUp);
        c.addEventListener('lostpointercapture', onUp);
        c.addEventListener('wheel', onWheel, { passive: false });
        c.addEventListener('dblclick', reset);
        c.addEventListener('keydown', onKey);
        c.addEventListener('webglcontextlost', (e) => {
          e.preventDefault(); state.lost = true; if (raf) cancelAnimationFrame(raf); raf = 0;
          report('context-lost');
        });
        c.addEventListener('webglcontextrestored', () => {
          // สร้าง viewer ใหม่ทั้งชุด (ทรัพยากร GPU เดิมหายหมดแล้ว) — ชุดเดิม/มุมกล้องเดิม
          const keepView = { ...view };
          teardown();
          const v = mount(el, { ...o, outfit: state.outfit || o.outfit, colors: state.colors || o.colors, onState: (s, x) => { if (s === 'ready' && v.setView) v.setView(keepView); if (o.onState) o.onState(s, x); } });
          Object.assign(api, v);
        });
        if (io) io.observe(stage);
        if (ro) ro.observe(stage);
        document.addEventListener('visibilitychange', onVis);
        resize();
        view = { ...HOME };
        placeCam();
        await setOutfit(state.pending || o.outfit, state.colors || o.colors || {});
        clearTimeout(timeout);
        state.ready = true;
        report('ready', { missing: state.missing });
        if (o.anim) play(o.anim);
        kick();
      } catch (err) {
        clearTimeout(timeout);
        console.warn('[avatar3d]', err && err.message);
        teardown();
        fail(err);
      }
    })();
    api.setView = (v) => { if (renderer) { view = { ...view, ...v }; placeCam(); kick(); } };
    return api;
  }

  /* v1.42.0 (แพตช์เดิม) ชุดอนุภาคเอฟเฟกต์ให้จุดพักใจเล่นสด (60 fps ตามจอ) แทนภาพเฟรมอบ 16 fps — shader/ค่าเดียวกับห้องแต่งตัว */
  const fxLive = { spec: (id) => FX_PARTICLES[id] || null, VS: FXP_VS, FS: FXP_FS, CVS: FXC_VS, CFS: FXC_FS, MODE: FXP_MODE, glowCanvas, crystalFlake, srgb };
  window.EQAvatar3D = { mount, applyItemColor, tier, lib, startRatio, fxLive, tuneMaterial: (m, T) => tuneMaterial(m, T), get live() { return liveViewers; }, _cacheSize: () => bufs.size };
}());
