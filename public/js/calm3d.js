/*
  v1.41.0 จุดพักใจ — ฉาก 3 มิติ (three.js ชุดของหน้านี้: /vendor/eq-three-calm.min.js · scripts/calm/three-calm-entry.js · โหลดเฉพาะหน้านี้)
  สวนริมทะเลสาบยามเย็น: พื้นหญ้ามีเนิน · ทางเดิน · ทะเลสาบระยิบ (shader) · ภูเขา · ฟ้าไล่สี + ดาว + ดวงจันทร์ · ต้นไม้ low-poly · โคมไฟ · ม้านั่ง · หิ่งห้อย
  ของประดับรวมเป็น mesh ไม่กี่ก้อน (vertex color) → draw call น้อย เหมาะมือถือ
  ตัวละคร = สไปรต์จากโมเดล 3D ของแต่ละคน 8 ทิศ (calm.js เลือกเฟรมตามทิศที่เดินเทียบกับกล้อง) + เงาใต้เท้า
  สมจริงขึ้น: เงาจากแสงจันทร์ · ทุ่งหญ้าแยกใบโยกตามลม · ต้นไม้พุ่มนุ่มโยกตามลม · น้ำสะท้อนฟ้า/ทางแสงจันทร์ · เมฆ · หมอก
  พิกัด: เซิร์ฟเวอร์ (x −900..2500, y 430..1450 — แมปขยายในแพตช์เดิม) → ฉาก X = (x−800)/100 · Z = (y−645)/100 × 1.6
  กิจกรรม: ม้านั่ง/ขอนไม้รอบกองไฟ (นั่ง) · ท่าเรือเล็กริมทะเลสาบ (ตกปลา: คันเบ็ด สายเบ็ด ทุ่นลอย) — ตำแหน่งจากเซิร์ฟเวอร์ (setWorld)
  ไม่รองรับ WebGL → calm.js ใช้ฉาก 2 มิติเดิม
*/
(function () {
  const V = '0.169.0-calm3';
  const ZK = 1.6;
  const toX = (x) => (x - 800) / 100; const toZ = (y) => ((y - 645) / 100) * ZK;
  const fromX = (X) => X * 100 + 800; const fromZ = (Z) => (Z / ZK) * 100 + 645;
  const reduce = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const rnd = (k) => { const v = Math.sin(k * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

  async function create(host) {
    let T;
    try { T = await import(`/vendor/eq-three-calm.min.js?v=${V}`); } catch (_) { return null; }
    const canvas = document.createElement('canvas');
    canvas.className = 'cl-3d';
    let renderer;
    // มือถือ: ไม่ขอโหมดการ์ดจอแรงสุด (ร้อน/เปลืองแบต) · คอมพิวเตอร์คงเดิม
    const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    try { renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: coarse ? 'default' : 'high-performance' }); } catch (_) { return null; }
    if (!renderer.getContext()) return null;
    host.prepend(canvas);
    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    const scene = new T.Scene();
    scene.background = new T.Color('#2A3466');
    const camera = new T.PerspectiveCamera(42, 1, 0.1, 200);
    scene.add(new T.HemisphereLight('#B9C8FF', '#3E5A3A', 1.15));
    const moonLight = new T.DirectionalLight('#FFE9C4', 1.5); moonLight.position.set(8, 14, -10); scene.add(moonLight);
    const fill = new T.DirectionalLight('#FFB48A', 0.55); fill.position.set(-10, 6, 12); scene.add(fill);
    const time = { value: 0 };

    /* ---------- เงาจากแสงจันทร์ (ต้นไม้/ม้านั่ง/โคม ทอดเงาบนพื้นหญ้า) ---------- */
    const lowEnd = (navigator.hardwareConcurrency || 4) <= 4 && Math.min(window.innerWidth, window.innerHeight) < 500;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
    moonLight.position.set(9, 15, -22);   // มาจากทิศดวงจันทร์ (ขวาหลังทะเลสาบ) → เงาทอดเข้าหากล้องแบบย้อนแสง
    moonLight.castShadow = true; moonLight.shadow.mapSize.set(lowEnd ? 1024 : 2048, lowEnd ? 1024 : 2048);
    Object.assign(moonLight.shadow.camera, { left: -20, right: 20, top: 14, bottom: -14, near: 1, far: 60 });
    moonLight.shadow.bias = -0.0006; moonLight.shadow.normalBias = 0.03; moonLight.shadow.radius = 3;
    moonLight.target.position.set(0, 0, 1); scene.add(moonLight.target);

    /* ---------- รวม geometry ที่มีสีต่อจุด (ของประดับ → mesh เดียว · ต้นไม้แยกอีกก้อนเพื่อโยกตามลม) ---------- */
    const parts = []; const treeParts = [];
    function add(geo, color, x, y, z, { sx = 1, sy = 1, sz = 1, ry = 0, rx = 0, to = parts, jitter = 0, shade = 0.16 } = {}) {
      const g = geo.index ? geo.toNonIndexed() : geo.clone();
      if (jitter) {   // ผิวไม่เรียบ (ใบไม้เป็นพุ่ม) — ขยับจุดตามทิศออกจากศูนย์กลางด้วย noise ที่คงที่
        const p = g.attributes.position;
        for (let i = 0; i < p.count; i += 1) {
          const vx = p.getX(i); const vy = p.getY(i); const vz = p.getZ(i);
          const k = 1 + (Math.sin(vx * 7.1 + vy * 3.3 + x) * Math.cos(vz * 6.3 + vy * 5.1 + z) * 0.5 + (rnd(Math.round((vx + 3) * 40) * 131 + Math.round((vy + 3) * 40) * 17 + Math.round((vz + 3) * 40)) - 0.5) * 0.6) * jitter;
          p.setXYZ(i, vx * k, vy * k, vz * k);
        }
        g.deleteAttribute('normal'); g.computeVertexNormals();
      }
      const m = new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, 0)), new T.Vector3(sx, sy, sz));
      g.applyMatrix4(m);
      const c = new T.Color(color); const n = g.attributes.position.count; const col = new Float32Array(n * 3);
      const pa = g.attributes.position;
      for (let i = 0; i < n; i += 1) {
        // แสงตามความสูงในพุ่ม (ล่างเข้ม · บนสว่าง) + สุ่มเล็กน้อย = ดูมีมิติแม้ไม่มีเงาภายใน
        const up = jitter ? Math.min(1, Math.max(0, (pa.getY(i) - (y - sy)) / (2 * sy))) : 0.5;
        const sh = (1 - shade) + rnd(i + x * 13 + z * 7) * shade + (jitter ? (up - 0.5) * 0.35 : 0);
        col[i * 3] = c.r * sh; col[i * 3 + 1] = c.g * sh; col[i * 3 + 2] = c.b * sh;
      }
      g.setAttribute('color', new T.BufferAttribute(col, 3));
      to.push(g);
    }
    function merged(list, mat) {
      let n = 0; list.forEach((g) => { n += g.attributes.position.count; });
      const pos = new Float32Array(n * 3); const nor = new Float32Array(n * 3); const col = new Float32Array(n * 3);
      let o = 0;
      for (const g of list) {
        if (!g.attributes.normal) g.computeVertexNormals();
        pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); col.set(g.attributes.color.array, o * 3);
        o += g.attributes.position.count;
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('normal', new T.BufferAttribute(nor, 3)); geo.setAttribute('color', new T.BufferAttribute(col, 3));
      const mesh = new T.Mesh(geo, mat); mesh.castShadow = true; mesh.receiveShadow = true;
      return mesh;
    }
    /** ลมพัด: ยอดไม้/ใบหญ้าโยก (ใส่ใน shader มาตรฐานของ three) — weight จากความสูง */
    function windy(mat, { from = 0.8, span = 3.5, amp = 0.08, freq = 1.1, inst = false } = {}) {
      mat.onBeforeCompile = (sh) => {
        sh.uniforms.uT = time;
        sh.vertexShader = 'uniform float uT;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
          ${inst ? 'vec3 wp = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz; float hw = position.y * position.y;' : 'vec3 wp = position; float hw = clamp((position.y - float(' + from + ')) / float(' + span + '), 0.0, 1.0); hw *= hw;'}
          float gust = sin(uT * ${freq.toFixed(2)} + wp.x * 0.35 + wp.z * 0.22) + 0.45 * sin(uT * ${(freq * 2.3).toFixed(2)} + wp.x * 1.3 - wp.z * 0.9);
          transformed.x += gust * float(${amp}) * hw; transformed.z += gust * float(${(amp * 0.45).toFixed(3)}) * hw;`);
      };
      return mat;
    }

    /* ---------- ฟ้า: ไล่สียามพลบค่ำ + เมฆบางลอย + แสงเรืองขอบฟ้า + ดาว + ดวงจันทร์ ---------- */
    const SKYFN = 'vec3 skyCol(vec3 d){ float h = clamp(d.y, -0.2, 1.0); vec3 top = vec3(0.07,0.09,0.24); vec3 mid = vec3(0.30,0.26,0.50); vec3 low = vec3(0.96,0.58,0.46);'
      + ' vec3 c = mix(low, mid, smoothstep(0.0, 0.2, h)); c = mix(c, top, smoothstep(0.2, 0.75, h));'
      + ' float m = max(dot(d, normalize(vec3(0.27, 0.32, -0.9))), 0.0); c += vec3(1.0,0.92,0.75) * (pow(m, 60.0)*0.6 + pow(m, 6.0)*0.10); return c; }';
    const NOISE = 'float hsh(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }'
      + ' float vn(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(hsh(i), hsh(i+vec2(1,0)), f.x), mix(hsh(i+vec2(0,1)), hsh(i+vec2(1,1)), f.x), f.y); }'
      + ' float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * vn(p); p *= 2.03; a *= 0.5; } return s; }';
    const sky = new T.Mesh(new T.SphereGeometry(90, 48, 24), new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, fog: false, uniforms: { uT: time },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform float uT; varying vec3 vP; ${SKYFN} ${NOISE}
        void main(){ vec3 d = normalize(vP); vec3 c = skyCol(d);
          if (d.y > 0.0) { vec2 uv = d.xz / (d.y + 0.25) * 1.6 + vec2(uT * 0.012, uT * 0.004); float cl = smoothstep(0.52, 0.85, fbm(uv)) * smoothstep(0.0, 0.18, d.y) * (1.0 - smoothstep(0.55, 0.9, d.y));
            vec3 cc = mix(vec3(0.42,0.36,0.58), vec3(0.98,0.70,0.60), smoothstep(0.25, 0.0, d.y)); c = mix(c, cc, cl * 0.55); }
          gl_FragColor = vec4(c, 1.0); }`,
    }));
    scene.add(sky);
    scene.fog = new T.Fog('#7A6A9A', 24, 75);
    {
      const n = 420; const p = new Float32Array(n * 3); const s = new Float32Array(n);
      for (let i = 0; i < n; i += 1) {
        const a = rnd(i) * Math.PI * 2; const e = 0.28 + rnd(i + 99) * 1.1;
        p[i * 3] = Math.cos(a) * Math.cos(e) * 85; p[i * 3 + 1] = Math.sin(e) * 85; p[i * 3 + 2] = Math.sin(a) * Math.cos(e) * 85; s[i] = rnd(i + 7);
      }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('seed', new T.BufferAttribute(s, 1));
      scene.add(new T.Points(g, new T.ShaderMaterial({
        transparent: true, depthWrite: false, fog: false, uniforms: { uT: time },
        vertexShader: 'attribute float seed; uniform float uT; varying float vA; void main(){ vA = (0.35 + 0.65*sin(uT*1.3 + seed*40.0)) * smoothstep(8.0, 40.0, position.y); gl_PointSize = 1.2 + seed*1.8; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: 'varying float vA; void main(){ float d = length(gl_PointCoord-0.5); gl_FragColor = vec4(1.0,0.97,0.88, vA*smoothstep(0.5,0.0,d)); }',
      })));
      const cv = document.createElement('canvas'); cv.width = cv.height = 256; const cx = cv.getContext('2d');
      const gr = cx.createRadialGradient(128, 128, 10, 128, 128, 128); gr.addColorStop(0, 'rgba(255,250,232,1)'); gr.addColorStop(0.2, 'rgba(255,246,214,1)'); gr.addColorStop(0.235, 'rgba(255,236,190,.5)'); gr.addColorStop(0.5, 'rgba(255,220,170,.12)'); gr.addColorStop(1, 'rgba(255,220,170,0)');
      cx.fillStyle = gr; cx.fillRect(0, 0, 256, 256);
      cx.globalCompositeOperation = 'source-atop'; cx.fillStyle = 'rgba(200,190,170,.22)';   // ผิวดวงจันทร์ (หลุมจาง ๆ)
      [[112, 118, 9], [140, 132, 6], [124, 146, 5], [146, 112, 4]].forEach(([x, y, r]) => { cx.beginPath(); cx.arc(x, y, r, 0, Math.PI * 2); cx.fill(); });
      const moon = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(cv), fog: false, depthWrite: false, toneMapped: false }));
      moon.position.set(24, 28, -74); moon.scale.set(30, 30, 1); scene.add(moon);
    }

    /* ---------- พื้น: หญ้าไล่สีหลายระดับ + ดินชายฝั่ง + เนินขอบ ---------- */
    const pathPts = [];
    /** ความสูงพื้น (ใช้ทั้งสร้างพื้นและกันกล้องมุดเนิน) — พื้นที่เดินได้ X −17..17 · Z −3.4..12.9 เรียบ */
    function hgt(x, z) {
      const edge = Math.max(0, Math.abs(x) - 18.5) + Math.max(0, z - 15.5) * 1.1;
      let y = edge > 0 ? Math.min(4.5, edge * edge * 0.09) * (0.7 + Math.sin(x * 0.4) * Math.cos(z * 0.3) * 0.3) : 0;
      y += (Math.sin(x * 0.9 + z * 0.4) * Math.cos(z * 0.7 - x * 0.2)) * 0.06;
      if (z < -4.3) y = -0.25 - Math.min(1, (-4.3 - z)) * 0.3;
      return y;
    }
    {
      const g = new T.PlaneGeometry(110, 70, 180, 116); g.rotateX(-Math.PI / 2);
      const p = g.attributes.position; const col = new Float32Array(p.count * 3);
      const a = new T.Color('#6FA567'); const b = new T.Color('#3E7445'); const dry = new T.Color('#9DAA62'); const sand = new T.Color('#B9A979');
      for (let i = 0; i < p.count; i += 1) {
        const x = p.getX(i); const z = p.getZ(i) + 8;
        p.setY(i, hgt(x, z));
        const n1 = Math.sin(x * 0.45 + z * 0.3) * Math.cos(z * 0.52 - x * 0.18) * 0.5 + 0.5; const n2 = rnd(i + 3);
        const c = a.clone().lerp(b, Math.min(1, n1 * 0.7 + n2 * 0.18)); c.lerp(dry, Math.max(0, Math.sin(x * 0.21 - z * 0.33)) * 0.22);
        if (z < -3.8 && z > -4.7) c.lerp(sand, 0.7 - Math.abs(z + 4.25) * 0.8);
        col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
      }
      g.setAttribute('color', new T.BufferAttribute(col, 3)); g.computeVertexNormals();
      const ground = new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true }));
      ground.position.z = 8; ground.receiveShadow = true; scene.add(ground);
      // ทางเดินดินอัด (ขอบไม่ตรง · สีเข้มตรงกลางที่คนเดินบ่อย)
      // ทางหลักริมทะเลสาบ (ซ้ายสุด → ขวาสุด) + วงรอบด้านใน (ผ่านกองไฟ/ม้านั่งด้านล่าง)
      const pos = []; const col2 = []; const idx = [];
      const pc = new T.Color('#CDBB8C'); const pd = new T.Color('#A8956A');
      const routes = [
        [[-18, 1.2], [-12, 3.6], [-6, 1.6], [-1, 2.6], [4, 0.6], [9.5, 2.4], [14, 0.8], [18, 2]],
        [[-6, 1.6], [-7.5, 7], [-3, 11.2], [3.5, 9.2], [8.5, 11], [12, 6.5], [9.5, 2.4]],
      ];
      for (const rt of routes) {
      const curve = new T.CatmullRomCurve3(rt.map(([x, z]) => new T.Vector3(x, 0.02, z)));
      const n = Math.round(curve.getLength() * 4); const base = pos.length / 3;
      for (let i = 0; i <= n; i += 1) {
        const t = i / n; const c = curve.getPointAt(t); const d = curve.getTangentAt(t); const side = new T.Vector3(-d.z, 0, d.x).normalize();
        pathPts.push([c.x, c.z]);
        for (const [k, w, cc] of [[-1, 0.62 + rnd(i) * 0.12, pc], [-0.35, 0.3, pd], [0.35, 0.3, pd], [1, 0.62 + rnd(i + 50) * 0.12, pc]]) {
          pos.push(c.x + side.x * k * w * (Math.abs(k) === 1 ? 1 : 1.6), 0.03, c.z + side.z * k * w * (Math.abs(k) === 1 ? 1 : 1.6)); col2.push(cc.r, cc.g, cc.b);
        }
        if (i < n) { const q = base + i * 4; for (let m = 0; m < 3; m += 1) idx.push(q + m, q + m + 1, q + m + 4, q + m + 1, q + m + 5, q + m + 4); }
      }
      }
      const pg = new T.BufferGeometry(); pg.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); pg.setAttribute('color', new T.Float32BufferAttribute(col2, 3)); pg.setIndex(idx); pg.computeVertexNormals();
      const path = new T.Mesh(pg, new T.MeshLambertMaterial({ vertexColors: true })); path.receiveShadow = true; scene.add(path);
    }
    /** สิ่งของที่เดินทะลุไม่ได้ (วงกลมบนพื้น หน่วยฉาก 3D) — calm.js ใช้กันตัวเองเดินทะลุ: พุ่มไม้ · โคมไฟ · ม้านั่ง · กองไฟ · ขอนไม้ · ต้นไม้ */
    const solids = [];
    let grassMesh = null; let grassMax = 0;
    /** สิ่งที่บังกล้อง (ทรงกระบอก: x z รัศมี r สูง h) — กล้องขยับเข้ามาหน้าสิ่งของแทนการทะลุเข้าไป (แบบ Roblox) */
    const occ = [];
    const nearPath = (x, z, r) => pathPts.some(([px, pz]) => (px - x) * (px - x) + (pz - z) * (pz - z) < r * r);
    // v1.41.5 (แพตช์เดิม) เขตแปลงผัก + ร้านเมล็ดพืช (ตรงกับ services/calm/garden.js PLOT_POS/SEED_SHOP) — ไม่วางพุ่มไม้/ดอกไม้/หญ้าทับ
    const KEEP = [{ x0: -16.1, x1: -9.1, z0: 4.95, z1: 11.9 }];
    const kept = (x, z, m = 0) => KEEP.some((k) => x > k.x0 - m && x < k.x1 + m && z > k.z0 - m && z < k.z1 + m);

    /* ---------- ทะเลสาบ: สะท้อนฟ้า (fresnel) · ระลอกคลื่น · ทางแสงจันทร์ · ฟองชายฝั่ง ---------- */
    {
      const g = new T.PlaneGeometry(140, 50, 1, 1); g.rotateX(-Math.PI / 2);
      const water = new T.Mesh(g, new T.ShaderMaterial({
        uniforms: { uT: time }, fog: false,
        vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: `uniform float uT; varying vec3 vW; ${SKYFN} ${NOISE}
          void main(){
            vec2 q = vW.xz * vec2(0.55, 1.4);
            float e = 0.15; float h0 = fbm(q + vec2(uT*0.12, uT*0.05)); float hx = fbm(q + vec2(e,0.0) + vec2(uT*0.12, uT*0.05)); float hz = fbm(q + vec2(0.0,e) + vec2(uT*0.12, uT*0.05));
            vec3 n = normalize(vec3((h0 - hx) * 1.1, 1.0, (h0 - hz) * 1.1));
            vec3 v = normalize(cameraPosition - vW); vec3 r = reflect(-v, n); r.y = abs(r.y);
            float fres = 0.12 + 0.88 * pow(1.0 - max(dot(n, v), 0.0), 4.0);
            vec3 deep = vec3(0.10, 0.16, 0.28); vec3 refl = skyCol(r);
            vec3 c = mix(deep, refl, fres);
            float sp = pow(max(dot(r, normalize(vec3(0.27, 0.32, -0.9))), 0.0), 140.0); c += vec3(1.0, 0.94, 0.78) * sp * 2.2;
            float shore = smoothstep(-5.6, -4.3, vW.z); float foam = shore * smoothstep(0.55, 0.8, fbm(vW.xz * 3.0 + uT * 0.3)) * 0.5;
            c = mix(c, vec3(0.85, 0.88, 0.92), foam);
            float fogk = smoothstep(24.0, 75.0, length(cameraPosition - vW)); c = mix(c, vec3(0.478, 0.416, 0.604), fogk * 0.8);
            gl_FragColor = vec4(c, 1.0); }`,
      }));
      water.position.set(0, -0.12, -28); scene.add(water);
      // ภูเขา 2 ชั้น (ไกล = จางในหมอก) · ยอดหิมะ
      const cone = new T.ConeGeometry(1, 1, 7, 1);
      for (let i = 0; i < 18; i += 1) {
        const x = -56 + i * 6.6 + rnd(i) * 3; const h = 3.5 + rnd(i + 4) * 4.5; const far = i % 2;
        const z = -50 - far * 10 - rnd(i + 2) * 4; const w = 11 + rnd(i + 8) * 7;
        add(cone, far ? '#4A4874' : '#3A4C62', x, h / 2 - 0.5, z, { sx: w, sy: h, sz: 7, ry: rnd(i + 30) * 2, shade: 0.08 });
        add(cone, '#D8DEF2', x, h - 0.5 - h * 0.09, z, { sx: w * 0.19, sy: h * 0.19, sz: 7 * 0.19, ry: rnd(i + 30) * 2 });
      }
    }

    /* ---------- ต้นไม้ (พุ่มใบนุ่ม หลายก้อน · ลำต้นมีกิ่ง · สนชั้นใบหยัก) — โยกตามลม ---------- */
    const trunk = new T.CylinderGeometry(0.1, 0.18, 1, 7); const leaf = new T.SphereGeometry(1, 10, 7); const pine = new T.ConeGeometry(1, 1, 12, 2); const box = new T.BoxGeometry(1, 1, 1);
    const ball = new T.IcosahedronGeometry(1, 1);
    function roundTree(x, z, s) {
      solids.push({ x, z, r: 0.45 * s }); occ.push({ x, z, r: 1.0 * s, h: 3.6 * s });
      add(trunk, '#5A4030', x, 0.75 * s, z, { sy: 1.5 * s, sx: s, sz: s, to: treeParts });
      add(trunk, '#5A4030', x + 0.22 * s, 1.35 * s, z, { sx: 0.5 * s, sy: 0.8 * s, sz: 0.5 * s, rx: 0, ry: 0.5, to: treeParts });
      const greens = ['#3F7A45', '#4A8A4E', '#376C3E', '#55965A'];
      const blobs = [[0, 2.0, 0, 1.05], [-0.55, 1.75, 0.25, 0.78], [0.55, 1.8, -0.2, 0.8], [0.1, 2.55, 0.1, 0.72], [-0.2, 2.2, -0.5, 0.7], [0.35, 2.25, 0.5, 0.66]];
      blobs.forEach(([bx, by, bz, r], k) => add(leaf, greens[(((k + Math.round(x)) % 4) + 4) % 4], x + bx * s, by * s, z + bz * s, { sx: r * s, sy: r * 0.9 * s, sz: r * s, to: treeParts, jitter: 0.12, shade: 0.12 }));
    }
    function pineTree(x, z, s) {
      solids.push({ x, z, r: 0.45 * s }); occ.push({ x, z, r: 0.95 * s, h: 3.5 * s });
      add(trunk, '#4A3324', x, 0.45 * s, z, { sy: 0.9 * s, sx: s, sz: s, to: treeParts });
      [[1.05, 1.15, 1.25, '#24563E'], [0.86, 1.85, 1.1, '#2B6347'], [0.66, 2.5, 0.95, '#326E50'], [0.44, 3.05, 0.8, '#3A7A59']].forEach(([r, y, h, c]) => add(pine, c, x, y * s, z, { sx: r * s, sy: h * s, sz: r * s, to: treeParts, jitter: 0.1, shade: 0.12 }));
    }
    // แนวต้นไม้ริมทะเลสาบ (เว้นช่องตรงท่าตกปลา → มองเห็นน้ำ)
    const SPOT_X = [-14, -6.5, -1, 4.2, 11, 15];
    for (let i = 0; i < 40; i += 1) {
      const x = -30 + i * 1.55 + rnd(i) * 0.9; const z = -4.7 - rnd(i + 5) * 2.4;
      if (SPOT_X.some((sx) => Math.abs(sx - x) < 2.3)) continue;
      (i % 3 ? roundTree : pineTree)(x, z, 0.95 + rnd(i + 9) * 0.6);
    }
    // ป่ารอบแมป (นอกพื้นที่เดิน) — ด้านข้างบนเนิน · ด้านหลังไกลพ้นระยะกล้อง
    for (let i = 0; i < 30; i += 1) { const side = i % 2 ? 1 : -1; const x = side * (20.5 + rnd(i) * 7); const z = -4 + rnd(i + 3) * 20; (i % 3 ? pineTree : roundTree)(x, z + 0, 1 + rnd(i + 1) * 0.7); }
    for (let i = 0; i < 26; i += 1) { const x = -26 + i * 2 + rnd(i + 40) * 1.2; const z = 27 + rnd(i + 41) * 5; (i % 2 ? pineTree : roundTree)(x, z, 1.1 + rnd(i + 42) * 0.6); }
    // ในพื้นที่เดินไม่มีต้นไม้สูง (กล้องหมุนได้รอบตัว — ต้นไม้จะบังตัวละคร) · มีแค่พุ่มเตี้ย ดอกไม้ โคมไฟ ม้านั่ง
    // พุ่มไม้เตี้ยริมทาง
    for (let i = 0; i < 60; i += 1) {
      const x = -17 + rnd(i + 301) * 34; const z = -3.6 + rnd(i + 307) * 16.5;
      if (nearPath(x, z, 1.4) || kept(x, z, 0.5) || (Math.abs(x) < 9 && z > -3 && z < 4 && rnd(i + 5) > 0.35)) continue;
      add(leaf, ['#3F7A45', '#4A8A4E'][i % 2], x, 0.32, z, { sx: 0.6, sy: 0.42, sz: 0.55, to: treeParts, jitter: 0.18, shade: 0.12 });
      solids.push({ x, z, r: 0.36 }); occ.push({ x, z, r: 0.42, h: 0.75 });   // พุ่มไม้ = เดินทะลุไม่ได้
    }
    function bench(x, z, ry) {
      for (const k of [-0.16, 0, 0.16]) add(box, '#94673F', x + Math.sin(ry) * k, 0.46, z + Math.cos(ry) * k, { sx: 1.5, sy: 0.05, sz: 0.13, ry, shade: 0.2 });
      for (const k of [0.6, 0.72]) add(box, '#A0724A', x - Math.sin(ry) * 0.24, k, z - Math.cos(ry) * 0.24, { sx: 1.5, sy: 0.08, sz: 0.05, ry, shade: 0.2 });
      for (const k of [-0.62, 0.62]) { add(box, '#2E2A28', x + Math.cos(ry) * k, 0.24, z - Math.sin(ry) * k, { sx: 0.06, sy: 0.48, sz: 0.46, ry }); add(box, '#2E2A28', x + Math.cos(ry) * k - Math.sin(ry) * 0.24, 0.55, z - Math.sin(ry) * k - Math.cos(ry) * 0.24, { sx: 0.06, sy: 0.5, sz: 0.06, ry }); }
    }
    const lanterns = [[470, 560], [1110, 600], [820, 820], [180, 800], [1450, 520], [-300, 720], [-760, 1040], [2050, 720], [2300, 1240], [300, 1180], [1550, 1160], [880, 1400], [-100, 1410]]   /* v1.41.5 (แพตช์เดิม) โคมมุมสวนผักขยับออกนอกรั้ว */.map(([x, y]) => [toX(x), toZ(y)]);
    for (const [x, z] of lanterns) {
      solids.push({ x, z, r: 0.2 });   // เสาโคมไฟ (เสาบาง ไม่นับว่าบังกล้อง — ไม่งั้นกล้องพุ่งเข้าหน้าตัวละคร)
      // เสาโคมสูง ~3.0 (ตัวละครสูง ~1.8 — เดิม 1.86 เท่าคน) · โคมอยู่ใต้หมวก
      add(trunk, '#24221F', x, 1.4, z, { sx: 0.32, sy: 2.8, sz: 0.32 }); add(box, '#24221F', x, 0.08, z, { sx: 0.34, sy: 0.16, sz: 0.34 });
      add(box, '#2E2A26', x, 2.92, z, { sx: 0.4, sy: 0.05, sz: 0.4 }); add(pine, '#2E2A26', x, 3.02, z, { sx: 0.34, sy: 0.16, sz: 0.34 });
    }
    // ดอกไม้ป่า (มีก้าน) เป็นกลุ่ม ๆ
    for (let i = 0; i < 150; i += 1) {
      const cx = -17 + rnd(i + 11) * 34; const cz = -3.4 + rnd(i + 17) * 16.5;
      if (nearPath(cx, cz, 0.9) || kept(cx, cz, 0.3)) continue;
      const col = ['#F7D5E6', '#FFF1A6', '#D8E9FF', '#FFC3A6', '#E6CCFF'][i % 5];
      for (let k = 0; k < 3; k += 1) { const x = cx + (rnd(i * 7 + k) - 0.5) * 0.5; const z = cz + (rnd(i * 11 + k) - 0.5) * 0.5; add(trunk, '#4C7A40', x, 0.09, z, { sx: 0.08, sy: 0.18, sz: 0.08 }); add(ball, col, x, 0.19, z, { sx: 0.045, sy: 0.035, sz: 0.045 }); }
    }
    scene.add(merged(parts, new T.MeshLambertMaterial({ vertexColors: true })));
    scene.add(merged(treeParts, windy(new T.MeshLambertMaterial({ vertexColors: true }), { from: 1.0, span: 3.5, amp: 0.07, freq: 0.9 })));

    /* ---------- ทุ่งหญ้า: ใบหญ้าแยกใบ (instance) โยกตามลม · ไม่ขึ้นบนทางเดิน ---------- */
    {
      const blade = new T.BufferGeometry();
      const bp = [-0.03, 0, 0, 0.03, 0, 0, -0.022, 0.12, 0.01, 0.022, 0.12, 0.01, -0.012, 0.22, 0.03, 0.012, 0.22, 0.03, 0, 0.3, 0.06];
      const bc = []; [0, 0, 0.45, 0.45, 0.75, 0.75, 1].forEach((t) => { bc.push(0.22 + t * 0.35, 0.38 + t * 0.4, 0.2 + t * 0.18); });
      blade.setAttribute('position', new T.Float32BufferAttribute(bp, 3)); blade.setAttribute('color', new T.Float32BufferAttribute(bc, 3));
      blade.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4, 4, 5, 6]); blade.computeVertexNormals();
      const N = lowEnd ? 8000 : 18000;
      const mat = windy(new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }), { amp: 1.6, freq: 1.7, inst: true });
      const grass = new T.InstancedMesh(blade, mat, N); grass.receiveShadow = true;
      const m = new T.Matrix4(); const q = new T.Quaternion(); const e = new T.Euler(); const pv = new T.Vector3(); const sv = new T.Vector3(); const c = new T.Color();
      let k = 0;
      for (let i = 0; k < N && i < N * 3; i += 1) {
        const x = -19 + rnd(i * 3 + 1) * 38; const z = -4.1 + rnd(i * 3 + 2) * 18.5;
        if (nearPath(x, z, 0.55 + rnd(i) * 0.15) || kept(x, z)) continue;
        const sc = 0.7 + rnd(i * 5 + 7) * 0.9;
        e.set((rnd(i + 3) - 0.5) * 0.5, rnd(i * 13) * Math.PI * 2, (rnd(i + 9) - 0.5) * 0.5); q.setFromEuler(e);
        m.compose(pv.set(x, 0, z), q, sv.set(sc, sc * (0.8 + rnd(i + 21) * 0.7), sc)); grass.setMatrixAt(k, m);
        c.setRGB(0.85 + rnd(i + 31) * 0.3, 0.85 + rnd(i + 37) * 0.25, 0.8 + rnd(i + 41) * 0.3); grass.setColorAt(k, c);
        k += 1;
      }
      grass.count = k; scene.add(grass); grassMesh = grass; grassMax = k;
    }

    /* ---------- โคมเรือง (หายใจ) + หิ่งห้อย ---------- */
    const glowCv = document.createElement('canvas'); glowCv.width = glowCv.height = 64;
    { const cx = glowCv.getContext('2d'); const gr = cx.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,235,170,1)'); gr.addColorStop(0.25, 'rgba(255,214,122,.75)'); gr.addColorStop(1, 'rgba(255,214,122,0)'); cx.fillStyle = gr; cx.fillRect(0, 0, 64, 64); }
    const glowTex = new T.CanvasTexture(glowCv);
    const glows = lanterns.map(([x, z], i) => {
      const lamp = new T.Mesh(box, new T.MeshBasicMaterial({ color: '#FFE6A8' })); lamp.position.set(x, 2.68, z); lamp.scale.set(0.28, 0.36, 0.28); scene.add(lamp);
      const s = new T.Sprite(new T.SpriteMaterial({ map: glowTex, blending: T.AdditiveBlending, depthWrite: false, transparent: true })); s.position.set(x, 2.68, z); s.scale.set(1.5, 1.5, 1); s.userData.ph = i * 1.3; scene.add(s);
      return s;
    });
    // แสงจริงจากโคม 3 ดวงที่อยู่ใกล้ผู้เล่นที่สุด (ย้ายตามผู้เล่น — แมปใหญ่แต่ยังเบาเครื่อง)
    const lampLights = [0, 1, 2].map(() => { const pl = new T.PointLight('#FFCF7A', 1.3, 6, 1.6); scene.add(pl); return pl; });
    function nearLamps(X, Z) {
      const near = lanterns.map(([x, z], i) => [(x - X) ** 2 + (z - Z) ** 2, i]).sort((a, b) => a[0] - b[0]).slice(0, 3);
      near.forEach(([, i], k) => lampLights[k].position.set(lanterns[i][0], 2.6, lanterns[i][1]));
    }
    {
      const n = 90; const p = new Float32Array(n * 3); const s = new Float32Array(n);
      for (let i = 0; i < n; i += 1) { p[i * 3] = -17 + rnd(i + 3) * 34; p[i * 3 + 1] = 0.3 + rnd(i + 5) * 1.6; p[i * 3 + 2] = -4 + rnd(i + 9) * 17; s[i] = rnd(i + 21); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('seed', new T.BufferAttribute(s, 1));
      scene.add(new T.Points(g, new T.ShaderMaterial({
        transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uT: time, uPR: { value: renderer.getPixelRatio() } },
        vertexShader: 'attribute float seed; uniform float uT; uniform float uPR; varying float vA; void main(){ vec3 p = position + vec3(sin(uT*0.4+seed*30.0)*0.6, sin(uT*0.7+seed*17.0)*0.3, cos(uT*0.35+seed*23.0)*0.6);'
          + ' vA = 0.3 + 0.7*pow(0.5+0.5*sin(uT*2.0+seed*50.0), 3.0); vec4 mv = modelViewMatrix*vec4(p,1.0); gl_PointSize = (40.0*uPR)/(-mv.z); gl_Position = projectionMatrix*mv; }',
        fragmentShader: 'varying float vA; void main(){ float d = length(gl_PointCoord-0.5); gl_FragColor = vec4(1.0,0.95,0.55, vA*smoothstep(0.5,0.0,d)); }',
      })));
    }

    /* ---------- ตัวละคร (สไปรต์) ---------- */
    const shadowTex = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const cx = cv.getContext('2d'); const gr = cx.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(10,25,15,.55)'); gr.addColorStop(1, 'rgba(10,25,15,0)'); cx.fillStyle = gr; cx.fillRect(0, 0, 64, 64); return new T.CanvasTexture(cv); })();
    const shadowGeo = new T.PlaneGeometry(1, 1); shadowGeo.rotateX(-Math.PI / 2);
    const meRingMat = new T.MeshBasicMaterial({ color: '#FFE9A8', transparent: true, opacity: 0.75 });
    const texCache = new Map();   // dataURL → { tex } (สร้าง texture หลังโหลดภาพเสร็จ — ไม่อัปโหลดภาพว่าง)
    function texOf(url, flip = false) {
      let e = texCache.get(url);
      if (!e) {
        e = { tex: null }; texCache.set(url, e);
        const img = new Image();
        img.onload = () => {
          const t = new T.CanvasTexture(img); t.colorSpace = T.SRGBColorSpace; e.tex = t;
          // ภาพกลับซ้าย-ขวา (ใช้ภาพเดียวกัน แค่กลับพิกัด U) — Sprite ของ three.js ไม่สนใจ scale ติดลบ (shader ใช้ความยาวของ scale)
          const f = t.clone(); f.repeat.x = -1; f.offset.x = 1; f.needsUpdate = true; e.flip = f;
        };
        img.src = url;
        if (texCache.size > 1200) {   // เอฟเฟกต์ 48 เฟรม/คน → เผื่อให้พอ ไม่โหลดวนซ้ำ
          const k = texCache.keys().next().value; const o = texCache.get(k); if (o.tex) o.tex.dispose(); if (o.flip) o.flip.dispose(); texCache.delete(k); }
      }
      return flip ? e.flip : e.tex;
    }
    const SIZE = 2.1;
    function addChar(me) {
      const g = new T.Group();
      const sh = new T.Mesh(shadowGeo, new T.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })); sh.scale.set(0.95, 1, 0.55); sh.position.y = 0.03; g.add(sh);
      if (me) { const ring = new T.Mesh(new T.RingGeometry(0.42, 0.5, 32), meRingMat); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.035; g.add(ring); }
      // toneMapped false: สีตามภาพที่เรนเดอร์จากโมเดลจริง (ไม่ผ่าน tone mapping ซ้ำ)
      const sp = new T.Sprite(new T.SpriteMaterial({ transparent: true, alphaTest: 0.35, depthWrite: true, toneMapped: false, fog: false, color: '#ECE8F6' })); sp.center.set(0.5, 0.04); sp.scale.set(SIZE, SIZE, 1); sp.visible = false; g.add(sp);
      g.userData.sprite = sp;
      // เอฟเฟกต์ที่ใส่อยู่ (v1.41.4): แสงฟุ้งด้านหลังตัว (หายใจ) + อนุภาคด้านหน้า (วนเฟรม) — ไม่อบลงภาพตัวละคร จึงเคลื่อนไหวได้
      const au = new T.Sprite(new T.SpriteMaterial({ transparent: true, depthWrite: false, toneMapped: false, fog: false })); au.center.set(0.5, 0.04); au.visible = false; au.renderOrder = -1; g.add(au);
      const fx = new T.Sprite(new T.SpriteMaterial({ transparent: true, depthWrite: false, toneMapped: false, fog: false })); fx.center.set(0.5, 0.04); fx.visible = false; fx.renderOrder = 2; g.add(fx);
      g.userData.aura = au; g.userData.fx = fx;
      scene.add(g); return g;
    }
    /** เอฟเฟกต์: fxUrl = เฟรมอนุภาค (หรือ null) · auraUrl = แสงฟุ้ง · pulse 0..1 · วางตามภาพตัวละคร (ตำแหน่ง/ขนาดเดียวกัน) */
    const _vd = new T.Vector3();
    function setFx(g, fxUrl, auraUrl, pulse = 1) {
      const sp = g.userData.sprite; const au = g.userData.aura; const fx = g.userData.fx; if (!au) return;
      const on = sp.visible;
      _vd.copy(camera.position).sub(g.position).setY(0).normalize();
      for (const [o, url, push] of [[au, auraUrl, -0.06], [fx, fxUrl, 0.06]]) {
        const t = on && url ? texOf(url) : null;
        if (t && o.material.map !== t) { o.material.map = t; o.material.needsUpdate = true; }
        o.visible = Boolean(on && url && o.material.map);   // เฟรมถัดไปยังโหลดไม่เสร็จ = ค้างเฟรมเดิม (ไม่กะพริบหาย)
        if (!o.visible) continue;
        o.position.copy(sp.position).addScaledVector(_vd, push);   // แสงฟุ้งอยู่หลังตัว · อนุภาคอยู่หน้าตัวเล็กน้อย
        o.scale.copy(sp.scale);
      }
      au.material.opacity = 0.75 + 0.25 * pulse;
    }
    function setFrame(g, url, face, bob = 0) {
      const sp = g.userData.sprite;
      sp.position.y = bob;   // ขยับขึ้นลงตามจังหวะก้าว · กระโดด · ยกขึ้นนั่งบนม้านั่ง
      const sh = g.children[0]; const k = Math.max(0.35, 1 - Math.max(0, bob - 0.1) * 0.5); sh.scale.set(0.95 * k, 1, 0.55 * k);
      if (!url) { sp.visible = false; return; }
      const t = texOf(url, face < 0);   // หันซ้าย = ภาพกลับด้าน (แก้: เดิมใช้ scale.x ติดลบ ซึ่ง Sprite ไม่กลับภาพ → เดินซ้ายแล้วหน้าหันขวา ดูเหมือนเดินถอยหลัง)
      if (t && sp.material.map !== t) { sp.material.map = t; sp.material.needsUpdate = true; }
      sp.visible = Boolean(sp.material.map); sp.scale.set(SIZE, SIZE, 1);   // ขนาดตั้งใหม่ทุกเฟรม (ท่านั่งย่อชดเชยใน calm.js sitOffset)
    }
    /* ---------- ตกปลา: คันเบ็ด + สายเบ็ด + ทุ่น (ติดกับตัวละคร หันไปทางทะเลสาบ −Z) ---------- */
    const rodMat = new T.MeshLambertMaterial({ color: '#7A5233' }); const lineMat = new T.LineBasicMaterial({ color: '#E8E4D8', transparent: true, opacity: 0.75 });
    const bobGeo = new T.SphereGeometry(0.07, 10, 8); const bobTop = new T.MeshLambertMaterial({ color: '#E2483D' });
    // สีคันตามเบ็ดที่ใช้ (ร้านเบ็ด) — ทุกคนในห้องเห็นเหมือนกัน
    const ROD_MAT = { bamboo: rodMat, fiberglass: new T.MeshLambertMaterial({ color: '#E8EEF6' }), carbon: new T.MeshLambertMaterial({ color: '#2B2E35' }), golden: new T.MeshLambertMaterial({ color: '#E8B83A', emissive: '#5A3C00' }) };
    function setFishing(g, on, rodId) {
      let f = g.userData.fish;
      if (!on) { if (f) f.visible = false; return; }
      if (!f) {
        f = new T.Group();
        // คันเบ็ดยาว 1 หน่วย (ยืด/หมุนทุกเฟรมใน animFishing ให้โคนอยู่ที่มือบนภาพตัวละคร)
        const rod = new T.Mesh(new T.CylinderGeometry(0.014, 0.028, 1, 6), rodMat); f.add(rod);
        const bob = new T.Mesh(bobGeo, bobTop); bob.position.set(0.5, -0.1, -4.6); f.add(bob);
        const tip = new T.Vector3(0.48, 1.85, -3.1);   // คันเอนไปข้างหน้าเหนือน้ำ (ไม่ชี้ฟ้า)
        const lg = new T.BufferGeometry().setFromPoints([tip, bob.position.clone()]); const line = new T.Line(lg, lineMat); f.add(line);
        const ring = new T.Mesh(new T.RingGeometry(0.1, 0.13, 24), new T.MeshBasicMaterial({ color: '#DDE8FF', transparent: true, opacity: 0 })); ring.rotation.x = -Math.PI / 2; ring.position.set(0.5, -0.09, -4.6); f.add(ring);
        f.userData = { bob, line, ring, rod, tip, base: new T.Vector3(), bite: 0 };
        g.add(f); g.userData.fish = f;
      }
      f.visible = true;
      const m = ROD_MAT[rodId] || rodMat; if (f.userData.rod.material !== m) f.userData.rod.material = m;
      return f;
    }
    /** ทุ่นลอย/ปลากินเบ็ด (กระตุกลงน้ำ + ระลอก) + คันเบ็ดเริ่มจากมือ
     *  ตัวละครเป็นภาพแบนหันหากล้อง: ตอนกล้องมองจากมุมสูง หัวบนภาพเอนไปด้านหลัง → คันเบ็ดแบบตายตัวจะตัดผ่านหน้า
     *  แก้: โคนคันอยู่ที่ "มือ" บนระนาบภาพ (ขวาของจอ · สูงเอว) เลื่อนไปหลังภาพเล็กน้อย → ตัวละครบังโคนคัน ปลายคันยื่นออกไปเหนือน้ำ */
    const _r = new T.Vector3(); const _u = new T.Vector3(); const _f = new T.Vector3(); const _d = new T.Vector3();
    function animFishing(g, t, biting, nibble = 0) {
      const f = g.userData.fish; if (!f || !f.visible) return;
      const u = f.userData; const b = u.bob;
      camera.updateMatrixWorld();
      _r.setFromMatrixColumn(camera.matrixWorld, 0); _u.setFromMatrixColumn(camera.matrixWorld, 1); _f.setFromMatrixColumn(camera.matrixWorld, 2);   // _f ชี้ออกจากจอหาคน
      const sy = (g.userData.sprite && g.userData.sprite.position.y) || 0;
      u.base.copy(_r).multiplyScalar(0.2).addScaledVector(_u, 0.82 + sy).addScaledVector(_f, -0.12);
      u.base.y = Math.max(0.55, u.base.y);
      _d.subVectors(u.tip, u.base); const len = _d.length();
      u.rod.position.copy(u.base).addScaledVector(_d, 0.5);
      u.rod.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), _d.normalize());
      u.rod.scale.set(1, len, 1);
      // ตอดหลอก (nibble 0..1): ทุ่นจุ่มสั้น ๆ แล้วเด้งกลับ · กินจริง: จมสั่นค้าง
      const nb = nibble > 0 ? Math.sin(nibble * Math.PI) * 0.06 : 0;
      b.position.y = biting ? -0.16 + Math.sin(t * 22) * 0.05 : -0.1 + Math.sin(t * 2.4 + g.id) * 0.018 - nb;
      const pa = u.line.geometry.attributes.position; pa.setXYZ(1, b.position.x, b.position.y + 0.05, b.position.z); pa.needsUpdate = true;
      const k = (t * (biting ? 1.6 : 0.6)) % 1; u.ring.scale.setScalar(1 + k * (biting ? 5 : 2.5)); u.ring.material.opacity = (1 - k) * (biting ? 0.7 : 0.3);
    }

    /* ---------- กิจกรรมในแมป: ม้านั่ง · กองไฟ + ขอนไม้ · ท่าเรือตกปลา (ข้อมูลจากเซิร์ฟเวอร์ calm:state.world) ---------- */
    let worldBuilt = false; const fires = [];
    function setWorld(w) {
      if (worldBuilt || !w) return; worldBuilt = true;
      const list = [];
      const addTo = (geo, c, x, y, z, o = {}) => add(geo, c, x, y, z, { ...o, to: list });
      for (const [x, y, r] of w.benches || []) {
        const X = toX(x); const Z = toZ(y);
        for (const k of [-0.55, 0, 0.55]) { solids.push({ x: X + Math.cos(r) * k, z: Z - Math.sin(r) * k, r: 0.3, seat: true }); occ.push({ x: X + Math.cos(r) * k, z: Z - Math.sin(r) * k, r: 0.38, h: 0.85 }); }   // ม้านั่ง (3 วงตามแนวยาว)
        for (const k of [-0.16, 0, 0.16]) addTo(box, '#94673F', X + Math.sin(r) * k, 0.46, Z + Math.cos(r) * k, { sx: 1.5, sy: 0.05, sz: 0.13, ry: r, shade: 0.2 });
        for (const k of [0.6, 0.72]) addTo(box, '#A0724A', X - Math.sin(r) * 0.24, k, Z - Math.cos(r) * 0.24, { sx: 1.5, sy: 0.08, sz: 0.05, ry: r, shade: 0.2 });
        for (const k of [-0.62, 0.62]) { addTo(box, '#2E2A28', X + Math.cos(r) * k, 0.24, Z - Math.sin(r) * k, { sx: 0.06, sy: 0.48, sz: 0.46, ry: r }); addTo(box, '#2E2A28', X + Math.cos(r) * k - Math.sin(r) * 0.24, 0.55, Z - Math.sin(r) * k - Math.cos(r) * 0.24, { sx: 0.06, sy: 0.5, sz: 0.06, ry: r }); }
      }
      /** แผงร้านในแมป: เคาน์เตอร์ไม้ · เสา · กันสาดลายทาง · ป้าย · ของบนชั้น — หน้าร้านหันเข้าหาผู้เล่น (+Z) */
      function stall(X, Z, o) {
        for (const k of [-0.75, 0, 0.75]) { solids.push({ x: X + k, z: Z, r: 0.5 }); occ.push({ x: X + k, z: Z, r: 0.55, h: 2.7 }); }
        addTo(box, '#8A5A34', X, 0.45, Z + 0.2, { sx: 2.3, sy: 0.9, sz: 0.6, shade: 0.18 });            // ตัวเคาน์เตอร์
        addTo(box, '#B07A48', X, 0.93, Z + 0.22, { sx: 2.45, sy: 0.07, sz: 0.72, shade: 0.12 });        // ท็อปเคาน์เตอร์
        for (const k of [-0.9, -0.3, 0.3, 0.9]) addTo(box, '#6E4528', X + k, 0.45, Z + 0.51, { sx: 0.05, sy: 0.84, sz: 0.02 });   // ร่องไม้หน้าร้าน
        addTo(box, '#7A4E2E', X, 0.6, Z - 0.45, { sx: 2.3, sy: 1.2, sz: 0.12, shade: 0.2 });             // ผนังหลัง
        for (const [dx, dz] of [[-1.15, 0.5], [1.15, 0.5], [-1.15, -0.45], [1.15, -0.45]]) addTo(trunk, '#5E3B22', X + dx, 1.15, Z + dz, { sx: 0.11, sy: 2.3, sz: 0.11 });   // เสา
        for (let i = 0; i < 8; i += 1) addTo(box, i % 2 ? '#F4F1E6' : o.awning, X - 1.225 + 0.175 + i * 0.35, 2.36, Z + 0.05, { sx: 0.35, sy: 0.07, sz: 1.35, rx: -0.22, shade: 0.08 });   // กันสาดลายทาง
        for (let i = 0; i < 8; i += 1) addTo(box, i % 2 ? '#F4F1E6' : o.awning, X - 1.225 + 0.175 + i * 0.35, 2.06, Z + 0.74, { sx: 0.35, sy: 0.22, sz: 0.03 });   // ชายกันสาด
        o.goods(X, Z);
        // ป้าย (ข้อความวาดบนผ้าใบ)
        const cv = document.createElement('canvas'); cv.width = 512; cv.height = 160; const g = cv.getContext('2d');
        g.fillStyle = o.board; g.fillRect(0, 0, 512, 160); g.strokeStyle = '#E8C77A'; g.lineWidth = 10; g.strokeRect(8, 8, 496, 144);
        g.fillStyle = '#FFF3D0'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 ${o.size || 64}px "Noto Sans Thai","Sarabun",sans-serif`; g.fillText(o.th, 256, 66);
        g.font = '700 30px "Plus Jakarta Sans",sans-serif'; g.fillStyle = '#E8C77A'; g.fillText(o.en, 256, 122);
        const tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4;
        const sign = new T.Mesh(new T.PlaneGeometry(1.5, 0.47), new T.MeshBasicMaterial({ map: tex, toneMapped: false })); sign.position.set(X, 2.72, Z + 0.66); scene.add(sign);
        addTo(box, '#2A2420', X, 2.72, Z + 0.6, { sx: 1.58, sy: 0.55, sz: 0.04 });
      }
      if (w.shop) {   // v1.41.5 (แพตช์เดิม) ร้านเบ็ดในแมป — ชั้นวางเบ็ด 4 คันตามสีระดับ
        stall(toX(w.shop.x), toZ(w.shop.y), { awning: '#3E8E7E', board: '#2F5D52', th: 'ร้านเบ็ด', en: 'FISHING RODS', goods: (X, Z) => {
          const rodC = ['#B08A52', '#E8EEF6', '#2B2E35', '#E8B83A'];
          rodC.forEach((c, i) => { addTo(trunk, c, X - 0.72 + i * 0.48, 1.55, Z - 0.34, { sx: 0.035, sy: 1.7, sz: 0.035, rx: -0.12 }); addTo(box, '#3A3A40', X - 0.72 + i * 0.48, 1.05, Z - 0.3, { sx: 0.12, sy: 0.1, sz: 0.08 }); });   // เบ็ด 4 คันบนชั้น + รอก
          addTo(box, '#4A6FA5', X + 0.75, 1.03, Z + 0.25, { sx: 0.3, sy: 0.14, sz: 0.22 });   // กล่องเหยื่อ
        } });
      }
      if (w.garden && w.garden.seedShop) {   // v1.41.5 (แพตช์เดิม) ร้านเมล็ดพืช — ชั้นวางซองเมล็ด 8 ชนิด + กระถางต้นกล้า + บัวรดน้ำ
        stall(toX(w.garden.seedShop.x), toZ(w.garden.seedShop.y), { awning: '#D8A23A', board: '#4F6B2E', th: 'ร้านเมล็ดพืช', en: 'SEEDS', size: 58, goods: (X, Z) => {
          const bags = ['#6FBF5A', '#9ED46A', '#F08A2E', '#E2483D', '#C8202A', '#F2C641', '#E98A2B', '#E8324A'];
          bags.forEach((c, i) => { const r = i < 4 ? 0 : 1; const k = i % 4; addTo(box, c, X - 0.75 + k * 0.5, 1.25 + r * 0.42, Z - 0.36, { sx: 0.26, sy: 0.34, sz: 0.05, shade: 0.1 }); addTo(box, '#F4EBD2', X - 0.75 + k * 0.5, 1.33 + r * 0.42, Z - 0.33, { sx: 0.16, sy: 0.1, sz: 0.02 }); });
          addTo(box, '#6E4528', X, 1.06, Z - 0.36, { sx: 2.1, sy: 0.04, sz: 0.16 }); addTo(box, '#6E4528', X, 1.48, Z - 0.36, { sx: 2.1, sy: 0.04, sz: 0.16 });   // ชั้นวาง
          for (const dx of [-0.8, -0.45]) { addTo(trunk, '#B5653A', X + dx, 1.03, Z + 0.25, { sx: 0.7, sy: 0.14, sz: 0.7 }); addTo(ball, '#5FA046', X + dx, 1.16, Z + 0.25, { sx: 0.1, sy: 0.08, sz: 0.1 }); }   // กระถางต้นกล้า
          addTo(trunk, '#7FA7C9', X + 0.65, 1.07, Z + 0.25, { sx: 1.2, sy: 0.22, sz: 1.2 }); addTo(trunk, '#7FA7C9', X + 0.88, 1.12, Z + 0.25, { sx: 0.18, sy: 0.4, sz: 0.18 });   // บัวรดน้ำ
        } });
      }
      if (w.garden && w.garden.plots) {   // v1.41.5 (แพตช์เดิม) สวนผัก: ลานดิน · ทางหินเหยียบ · แปลงยกพื้นไม้ (เดินทะลุไม่ได้) · รั้วไม้ระแนง 3 ด้าน · ไฟประดับ · ป้าย · บัวรดน้ำ · กระถางดอกไม้
        const P = w.garden.plots.map((pl) => ({ id: pl.id, X: toX(pl.x), Z: toZ(pl.y) }));
        const xs = P.map((p) => p.X); const zs = P.map((p) => p.Z);
        const BW = 1.2; const H = BW / 2;   // ขนาดแปลง
        const x0 = Math.min(...xs) - H - 0.55; const x1 = Math.max(...xs) + H + 0.55; const z0 = Math.min(...zs) - H - 0.75; const z1 = Math.max(...zs) + H + 0.55;
        // ลานดินอัด (ขอบมน ไม่เรียบ) ใต้สวน
        {
          // วงกลม (CircleGeometry) แล้วดัดจุดขอบเป็นสี่เหลี่ยมมุมมน (superellipse) + ขอบไม่เรียบ — bundle three ไม่มี ShapeGeometry
          const ex = (x1 - x0) / 2 + 0.35; const ez = (z1 - z0) / 2 + 0.35; const cx0 = (x0 + x1) / 2; const cz0 = (z0 + z1) / 2;
          const N = 72; const vp = [cx0, 0, cz0]; const ix = [];
          for (let i = 0; i < N; i += 1) {
            const t = (i / N) * Math.PI * 2; const cx = Math.cos(t); const cz = Math.sin(t);
            const k = Math.pow(Math.pow(Math.abs(cx), 6) + Math.pow(Math.abs(cz), 6), -1 / 6);
            const wob = 1 + Math.sin(t * 7 + 1.3) * 0.025 + Math.sin(t * 13) * 0.015;
            vp.push(cx0 + cx * k * ex * wob, 0, cz0 + cz * k * ez * wob);
            ix.push(0, ((i + 1) % N) + 1, i + 1);   // หน้าหงายขึ้น
          }
          const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(vp, 3)); g.setIndex(ix);
          g.setAttribute('normal', new T.Float32BufferAttribute(new Array(vp.length / 3).fill(0).flatMap(() => [0, 1, 0]), 3));
          const pa = g.attributes.position;
          const col = new Float32Array(pa.count * 3); const a = new T.Color('#8E7655'); const b2 = new T.Color('#A68C66');
          for (let i = 0; i < pa.count; i += 1) { const c = a.clone().lerp(b2, rnd(i + 900) * 0.8); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
          g.setAttribute('color', new T.BufferAttribute(col, 3));
          const yard = new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true })); yard.position.y = 0.025; yard.receiveShadow = true; scene.add(yard);
        }
        // ทางหินเหยียบ: ทางเดินระหว่างแถว + ระหว่างคอลัมน์ + ทางเข้าด้านหน้า/ข้าง
        const stone = (x, z, s) => addTo(cyl8, ['#B8B0A2', '#A9A193', '#C4BCAE'][Math.floor(rnd(Math.round(x * 31 + z * 17)) * 3)], x, 0.04, z, { sx: s, sy: 0.05, sz: s * 0.82, ry: rnd(Math.round(x * 7 + z * 3)) * 3, shade: 0.12 });
        const zMid = (Math.min(...zs) + Math.max(...zs)) / 2;
        for (let x = x0 + 0.3; x <= x1 - 0.2; x += 0.62) stone(x + (rnd(Math.round(x * 50)) - 0.5) * 0.08, zMid + (rnd(Math.round(x * 90)) - 0.5) * 0.1, 0.22);
        const cols = [...new Set(xs.map((x) => x.toFixed(2)))].map(Number).sort((p, q) => p - q);
        for (let i = 0; i < cols.length - 1; i += 1) { const cx = (cols[i] + cols[i + 1]) / 2; for (let z = z0 + 0.2; z <= z1 - 0.2; z += 0.6) if (Math.abs(z - zMid) > 0.3) stone(cx, z, 0.18); }
        // แปลงยกพื้น: ผนังไม้ 2 แผ่นซ้อน · เสามุมมีหมวก · ขอบบน · ดินเป็นร่อง
        const plankA = '#9B6B43'; const plankB = '#8A5D39'; const rim = '#B5845A'; const post = '#6E4A2C';
        for (const p of P) {
          const { X, Z } = p;
          for (const [px, pz] of [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]]) solids.push({ x: X + px, z: Z + pz, r: 0.36 });   // เดินทะลุแปลงไม่ได้
          for (const [k, y] of [[0, 0.09], [1, 0.22]]) {
            const c = k ? plankA : plankB;
            addTo(box, c, X, y, Z - H + 0.04, { sx: BW, sy: 0.12, sz: 0.08, shade: 0.16 }); addTo(box, c, X, y, Z + H - 0.04, { sx: BW, sy: 0.12, sz: 0.08, shade: 0.16 });
            addTo(box, c, X - H + 0.04, y, Z, { sx: 0.08, sy: 0.12, sz: BW - 0.16, shade: 0.16 }); addTo(box, c, X + H - 0.04, y, Z, { sx: 0.08, sy: 0.12, sz: BW - 0.16, shade: 0.16 });
          }
          for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
            addTo(box, post, X + dx * (H - 0.03), 0.19, Z + dz * (H - 0.03), { sx: 0.11, sy: 0.38, sz: 0.11, shade: 0.1 });
            addTo(box, rim, X + dx * (H - 0.03), 0.395, Z + dz * (H - 0.03), { sx: 0.14, sy: 0.03, sz: 0.14 });
          }
          addTo(box, rim, X, 0.3, Z - H + 0.04, { sx: BW + 0.02, sy: 0.03, sz: 0.12 }); addTo(box, rim, X, 0.3, Z + H - 0.04, { sx: BW + 0.02, sy: 0.03, sz: 0.12 });
          addTo(box, rim, X - H + 0.04, 0.3, Z, { sx: 0.12, sy: 0.03, sz: BW - 0.2 }); addTo(box, rim, X + H - 0.04, 0.3, Z, { sx: 0.12, sy: 0.03, sz: BW - 0.2 });
          // ดิน (เปลี่ยนสีตอนเปียก): พื้น + ร่องดิน 3 ร่อง (ครึ่งทรงกระบอก)
          const soilMat = new T.MeshLambertMaterial({ color: '#6B4428' });
          const soil = new T.Group(); soil.position.set(X, 0, Z); scene.add(soil);
          const base = new T.Mesh(box, soilMat); base.position.set(0, 0.255, 0); base.scale.set(BW - 0.15, 0.03, BW - 0.15); base.receiveShadow = true; soil.add(base);
          for (const rz of [-0.33, 0, 0.33]) { const m = new T.Mesh(ridgeGeo, soilMat); m.position.set(0, 0.27, rz); m.scale.set(BW - 0.2, 0.06, 0.13); m.receiveShadow = true; m.castShadow = true; soil.add(m); }
          for (let i = 0; i < 5; i += 1) addTo(ball, '#5A381F', X + (rnd(i + p.id * 11) - 0.5) * 0.9, 0.29, Z + (rnd(i + p.id * 17 + 3) - 0.5) * 0.9, { sx: 0.03, sy: 0.02, sz: 0.03 });   // ก้อนดินเล็ก ๆ
          const crop = new T.Group(); crop.position.set(X, 0.3, Z); crop.scale.setScalar(1.5); scene.add(crop);   // ต้นไม้ใหญ่ขึ้น 1.5 เท่า (เห็นชัดเมื่อตัวละครยืนข้างแปลง)
          plotObjs.set(p.id, { X, Z, soil: { material: soilMat }, crop, key: '' });
        }
        // รั้วไม้ระแนงสีครีม 3 ด้าน (ซ้าย · หลัง · ขวา มีช่องทางเข้า) — ด้านหน้าเปิดหาร้านเมล็ดพืช
        const fx0 = x0 - 0.25; const fx1 = x1 + 0.25; const fz0 = z0 + 0.25; const fz1 = z1 + 0.25;
        const gateZ = [zMid - 0.55, zMid + 0.55];   // ช่องทางเข้าด้านขวา (ตรงทางเดินกลาง)
        const fence = (ax, az, bx, bz, skip) => {
          const len = Math.hypot(bx - ax, bz - az); const n = Math.round(len / 0.17); const ry = Math.atan2(bx - ax, bz - az);
          for (let i = 0; i <= n; i += 1) {
            const t = i / n; const x = ax + (bx - ax) * t; const z = az + (bz - az) * t; if (skip && skip(x, z)) continue;
            addTo(box, '#EFE6D2', x, 0.28, z, { sx: 0.07, sy: 0.5, sz: 0.035, ry: ry + Math.PI / 2, shade: 0.08 });
            addTo(cone4, '#EFE6D2', x, 0.565, z, { sx: 0.05, sy: 0.07, sz: 0.05, ry: ry + Math.PI / 4, shade: 0.06 });
            if (i % 2 === 0) solids.push({ x, z, r: 0.12 });
          }
          for (const y of [0.18, 0.42]) {   // คานขวาง 2 ชั้น (แบ่งช่วงตามช่องทางเข้า)
            let st = null; const steps = 40;
            for (let i = 0; i <= steps; i += 1) {
              const t = i / steps; const x = ax + (bx - ax) * t; const z = az + (bz - az) * t; const gap = skip && skip(x, z);
              if (!gap && st === null) st = t;
              if ((gap || i === steps) && st !== null) { const te = gap ? (i - 1) / steps : t; const l = (te - st) * len; if (l > 0.05) { const mt = (st + te) / 2; addTo(box, '#E2D7BF', ax + (bx - ax) * mt, y, az + (bz - az) * mt, { sx: 0.035, sy: 0.06, sz: l, ry, shade: 0.06 }); } st = null; }
            }
          }
        };
        fence(fx0, fz0, fx0, fz1); fence(fx0, fz1, fx1, fz1); fence(fx1, fz1, fx1, fz0, (x, z) => z > gateZ[0] && z < gateZ[1]);
        for (const [x, z] of [[fx1, gateZ[0]], [fx1, gateZ[1]]]) { addTo(box, '#C9B48C', x, 0.36, z, { sx: 0.1, sy: 0.72, sz: 0.1 }); addTo(ball, '#E8C77A', x, 0.76, z, { sx: 0.06, sy: 0.06, sz: 0.06 }); }   // เสาประตู
        // ป้ายสวนผัก (ข้างทางเข้า หันออกไปทางขวา)
        {
          const cv = document.createElement('canvas'); cv.width = 384; cv.height = 160; const g = cv.getContext('2d');
          g.fillStyle = '#6E4A2C'; g.fillRect(0, 0, 384, 160); g.fillStyle = '#7F5734'; for (let i = 0; i < 4; i += 1) g.fillRect(0, i * 40 + 2, 384, 34);
          g.strokeStyle = '#E8C77A'; g.lineWidth = 8; g.strokeRect(6, 6, 372, 148);
          g.fillStyle = '#FFF3D0'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 62px "Noto Sans Thai","Sarabun",sans-serif'; g.fillText('สวนผัก', 192, 64);
          g.font = '700 28px "Plus Jakarta Sans",sans-serif'; g.fillStyle = '#B9E08A'; g.fillText('VEGETABLE GARDEN', 192, 122);
          const tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4;
          const sx = fx1 + 0.05; const sz = gateZ[1] + 0.55;
          const sign = new T.Mesh(new T.PlaneGeometry(0.96, 0.4), new T.MeshBasicMaterial({ map: tex, toneMapped: false })); sign.position.set(sx + 0.05, 0.92, sz); sign.rotation.y = Math.PI / 2; scene.add(sign);
          addTo(box, '#4E3420', sx, 0.92, sz, { sx: 0.06, sy: 0.46, sz: 1.02 });
          for (const d of [-0.42, 0.42]) addTo(box, '#5E3B22', sx - 0.02, 0.55, sz + d, { sx: 0.07, sy: 1.1, sz: 0.07 });
        }
        // ไฟประดับตามรั้วหลัง (หลอดเล็กเรืองแสงอุ่น ๆ ห้อยเป็นสาย)
        {
          const n = 14; const bulbMat = new T.MeshBasicMaterial({ color: '#FFE2A0' }); const pts = [];
          for (let i = 0; i <= n * 4; i += 1) { const t = i / (n * 4); const x = fx0 + (fx1 - fx0) * t; const sag = Math.sin((t * n) % 1 * Math.PI) * 0.09; pts.push(new T.Vector3(x, 0.78 - sag, fz1)); }
          scene.add(new T.Line(new T.BufferGeometry().setFromPoints(pts), new T.LineBasicMaterial({ color: '#3A2E26' })));
          for (let i = 0; i < n; i += 1) {
            const x = fx0 + (fx1 - fx0) * ((i + 0.5) / n);
            const bm = new T.Mesh(sphere, bulbMat); bm.position.set(x, 0.66, fz1); bm.scale.setScalar(0.035); scene.add(bm);
            const gl = new T.Sprite(new T.SpriteMaterial({ map: glowTex, blending: T.AdditiveBlending, depthWrite: false, transparent: true, color: ['#FFD27A', '#FFB0A0', '#B8E8A0'][i % 3], opacity: 0.75 })); gl.position.set(x, 0.66, fz1); gl.scale.set(0.32, 0.32, 1); gl.userData.ph = i * 0.9; scene.add(gl); gardenGlows.push(gl);
          }
        }
        // บัวรดน้ำ 2 ใบ (หน้าแปลง) + กระถางดอกไม้ที่มุมหน้า
        const can = (x, z, c, r) => { addTo(cyl8, c, x, 0.12, z, { sx: 0.13, sy: 0.2, sz: 0.13, ry: r }); addTo(cyl8, c, x + Math.cos(r) * 0.14, 0.17, z - Math.sin(r) * 0.14, { sx: 0.025, sy: 0.22, sz: 0.025, rx: 0, ry: r }); addTo(box, c, x - Math.cos(r) * 0.04, 0.27, z + Math.sin(r) * 0.04, { sx: 0.16, sy: 0.025, sz: 0.03, ry: r }); };
        can(fx1 - 0.35, zMid - 0.2, '#5FA8C9', 0.4); can(fx0 + 0.3, z0 + 0.2, '#E2A23A', 2.2);
        for (const [x, z, fc] of [[x0 - 0.05, z0 - 0.35, '#F7B4C8'], [x1 + 0.05, z0 - 0.35, '#FFE08A'], [x0 + 0.2, z1 + 0.02, '#C9B2F2']]) {
          addTo(trunk, '#B5653A', x, 0.13, z, { sx: 1.4, sy: 0.26, sz: 1.4, shade: 0.1 }); addTo(trunk, '#9A5230', x, 0.27, z, { sx: 1.6, sy: 0.04, sz: 1.6 });
          addTo(ball, '#4E9E43', x, 0.33, z, { sx: 0.17, sy: 0.12, sz: 0.17, jitter: 0.15 });
          for (let i = 0; i < 6; i += 1) { const a = (i / 6) * Math.PI * 2; addTo(ball, fc, x + Math.cos(a) * 0.1, 0.42, z + Math.sin(a) * 0.1, { sx: 0.045, sy: 0.035, sz: 0.045 }); }
          solids.push({ x, z, r: 0.2 });
        }
      }
      if (w.campfire) {
        const X = toX(w.campfire.x); const Z = toZ(w.campfire.y);
        solids.push({ x: X, z: Z, r: 0.75 });   // วงหินกองไฟ
        for (let i = 0; i < 9; i += 1) { const a = (i / 9) * Math.PI * 2; addTo(ball, '#7D7A78', X + Math.cos(a) * 0.55, 0.06, Z + Math.sin(a) * 0.55, { sx: 0.16, sy: 0.1, sz: 0.14, shade: 0.3 }); }
        for (let i = 0; i < 4; i += 1) addTo(trunk, '#5A3B26', X, 0.12, Z, { sx: 0.8, sy: 0.9, sz: 0.8, rx: Math.PI / 2 - 0.35, ry: (i * Math.PI) / 2 + 0.4 });
        for (let i = 0; i < 4; i += 1) {   // ขอนไม้นั่งรอบกองไฟ (ตรงกับที่นั่ง f0..f3 ของเซิร์ฟเวอร์)
          const a = Math.PI / 4 + (i * Math.PI) / 2; const lx = X + Math.cos(a) * 1.2; const lz = Z + Math.sin(a) * 1.2;
          solids.push({ x: lx, z: lz, r: 0.32, seat: true });
          addTo(trunk, '#6B4A31', lx, 0.2, lz, { sx: 2.2, sy: 1.1, sz: 2.2, rx: Math.PI / 2, ry: -a + Math.PI / 2, shade: 0.2 });
        }
        const fl = new T.Sprite(new T.SpriteMaterial({ map: glowTex, blending: T.AdditiveBlending, depthWrite: false, transparent: true, color: '#FF9A4A' })); fl.position.set(X, 0.45, Z); fl.scale.set(1.1, 1.4, 1); scene.add(fl);
        const core = new T.Sprite(new T.SpriteMaterial({ map: glowTex, blending: T.AdditiveBlending, depthWrite: false, transparent: true, color: '#FFE08A' })); core.position.set(X, 0.32, Z); core.scale.set(0.55, 0.75, 1); scene.add(core);
        const halo = new T.Sprite(new T.SpriteMaterial({ map: glowTex, blending: T.AdditiveBlending, depthWrite: false, transparent: true, color: '#FF7A2A', opacity: 0.35 })); halo.position.set(X, 0.6, Z); halo.scale.set(4, 3, 1); scene.add(halo);
        const pl = new T.PointLight('#FF9A4A', 2.2, 7, 1.6); pl.position.set(X, 0.9, Z); scene.add(pl);
        fires.push({ fl, core, halo, pl });
      }
      for (const sp of w.spots || []) {   // ท่าเรือไม้เล็ก ยื่นลงน้ำ
        const X = toX(sp.x); const Z = toZ(sp.y);
        for (let k = 0; k < 7; k += 1) addTo(box, k % 2 ? '#8C6440' : '#9A6E47', X, 0.05, Z - 0.2 - k * 0.32, { sx: 1.3, sy: 0.07, sz: 0.28, shade: 0.25 });
        for (const dx of [-0.58, 0.58]) for (const dz of [-0.5, -1.9]) addTo(trunk, '#4E3524', X + dx, -0.2, Z + dz, { sx: 0.45, sy: 0.6, sz: 0.45 });
      }
      if (list.length) scene.add(merged(list, new T.MeshLambertMaterial({ vertexColors: true })));
    }

    /* ---------- v1.41.5 (แพตช์เดิม) ต้นไม้ในแปลง (เปลี่ยนตามสถานะจากเซิร์ฟเวอร์: ว่าง · ต้นกล้า · กำลังโต · โตเต็มที่) ---------- */
    const plotObjs = new Map(); const cropMats = new Map(); const gardenGlows = [];
    const cyl8 = new T.CylinderGeometry(1, 1, 1, 10); const cone4 = new T.ConeGeometry(1, 1, 4);
    const ridgeGeo = new T.CylinderGeometry(1, 1, 1, 12, 1, false, 0, Math.PI); ridgeGeo.rotateZ(Math.PI / 2);   // ครึ่งทรงกระบอก (โค้งขึ้น · ยาวตามแกน X) = ร่องดิน
    const cmat = (c) => { if (!cropMats.has(c)) cropMats.set(c, new T.MeshLambertMaterial({ color: c })); return cropMats.get(c); };
    const sphere = new T.SphereGeometry(1, 12, 9); const box1 = new T.BoxGeometry(1, 1, 1); const cone8 = new T.ConeGeometry(1, 1, 8); const cyl = new T.CylinderGeometry(1, 1, 1, 8);
    function part(gr, geo, c, x, y, z, sx, sy, sz, rx = 0, rz = 0, ry = 0) { const m = new T.Mesh(geo, cmat(c)); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.set(rx, ry, rz); m.castShadow = true; gr.add(m); return m; }
    /** ต้นหนึ่งต้น ณ (x, z) ในแปลง · stage 0..3 (3 = ออกผลพร้อมเก็บ) */
    function plant1(gr, sd, stage, x, z) {
      const L = sd.leaf || '#4E9E43'; const C = sd.color || '#6FBF5A';
      if (stage === 0) { part(gr, sphere, '#4A2F1B', x, 0.01, z, 0.12, 0.05, 0.12); part(gr, cone8, '#7BBF4E', x, 0.07, z, 0.025, 0.09, 0.025); return; }   // หลุมเพาะ + หน่อเล็ก
      const k = stage === 1 ? 0.5 : stage === 2 ? 0.78 : 1;
      const leafy = (n, h, w, top = C) => { for (let i = 0; i < n; i += 1) { const a = (i / n) * Math.PI * 2; part(gr, sphere, i % 2 ? L : top, x + Math.cos(a) * w * 0.5, h, z + Math.sin(a) * w * 0.5, w * 0.55, w * 0.22, w * 0.38, 0, Math.cos(a) * 0.45, -a); } part(gr, sphere, top, x, h + w * 0.1, z, w * 0.4, w * 0.32, w * 0.4); };
      switch (sd.shape) {
        case 'leafy': leafy(stage >= 3 ? 7 : 5, 0.08 * k + 0.04, 0.32 * k); break;
        case 'root':   // แครอท: ใบฝอยตั้ง + ไหล่สีส้มโผล่พ้นดินเมื่อโต
          for (let i = 0; i < 5; i += 1) { const a = (i / 5) * Math.PI * 2; part(gr, cone8, L, x + Math.cos(a) * 0.04, 0.17 * k, z + Math.sin(a) * 0.04, 0.035, 0.34 * k, 0.035, Math.sin(a) * 0.3, Math.cos(a) * 0.3); }
          if (stage >= 2) part(gr, cone8, C, x, 0.03, z, 0.085 * k, 0.12, 0.085 * k, Math.PI);
          break;
        case 'tall':   // ข้าวโพด: ลำต้นสูง ใบยาว ฝักเหลือง
          part(gr, cyl, L, x, 0.45 * k, z, 0.035, 0.9 * k, 0.035);
          for (let i = 0; i < 4; i += 1) { const a = i * 1.7; part(gr, sphere, L, x + Math.cos(a) * 0.12, (0.25 + i * 0.15) * k, z + Math.sin(a) * 0.12, 0.2 * k, 0.025, 0.06, 0, Math.cos(a) * -0.5, -a); }
          if (stage >= 3) { part(gr, sphere, C, x + 0.07, 0.52, z, 0.06, 0.16, 0.06, 0, -0.3); part(gr, sphere, '#7BBF4E', x + 0.08, 0.42, z, 0.07, 0.1, 0.07, 0, -0.3); }
          break;
        case 'big':    // ฟักทอง: ใบกว้าง + ผลใหญ่ (เขียวอ่อน → ส้มเมื่อพร้อมเก็บ)
          leafy(5, 0.07 * k + 0.03, 0.28 * k, L);
          if (stage >= 2) part(gr, sphere, stage >= 3 ? C : '#B8C46A', x + 0.16, 0.11 * k, z + 0.12, 0.17 * k, 0.12 * k, 0.17 * k);
          if (stage >= 3) part(gr, cyl, '#5E7A2E', x + 0.16, 0.25, z + 0.12, 0.02, 0.07, 0.02);
          break;
        default: {     // มะเขือเทศ/พริก/สตรอว์เบอร์รี: ต้นเล็ก + ผลห้อย (เขียว → สุกเมื่อพร้อมเก็บ)
          if (sd.shape !== 'berry') part(gr, cyl, L, x, 0.17 * k, z, 0.022, 0.34 * k, 0.022);
          leafy(5, (sd.shape === 'berry' ? 0.08 : 0.3) * k, 0.24 * k, L);
          if (stage >= 2) {
            const n = sd.shape === 'berry' ? 4 : 3; const ripe = stage >= 3 ? C : '#8FBF4A';
            for (let i = 0; i < n; i += 1) {
              const a = (i / n) * Math.PI * 2 + 0.4; const fx = x + Math.cos(a) * 0.15 * k; const fz = z + Math.sin(a) * 0.15 * k;
              if (sd.shape === 'berry') part(gr, cone8, ripe, fx, 0.06, fz, 0.045, 0.07, 0.045, Math.PI);
              else if (sd.id === 'chili') part(gr, cone8, ripe, fx, 0.2 * k, fz, 0.03, 0.14, 0.03, Math.PI);
              else part(gr, sphere, ripe, fx, 0.22 * k, fz, 0.065, 0.06, 0.065);
            }
          }
        }
      }
    }
    /* v1.41.6 (แพตช์เดิม) ต้นผักสมจริง: ภาพต้นไม้จริงจาก AI (ตรวจชนิดแล้ว) 2 ขั้นต่อผัก — plant_<id>_young / plant_<id>_ripe.webp
       แสดงเป็นป้ายหันหาหน้ากล้องเหมือนตัวละคร (ยึดโคนต้นที่ดินในแปลง) · ขั้น 1 = ต้นอ่อนขนาดเล็ก · ขั้น 2 = ต้นอ่อนเต็มขนาด · ขั้น 3 = ต้นออกผลพร้อมเก็บ
       ขั้น 0 (เพิ่งหยอดเมล็ด) ยังเป็นหลุมดิน + หน่อเล็ก (โมเดลเดิม) · โหลดภาพไม่ได้ = ใช้โมเดลวาดด้วยโค้ดเดิม */
    const plantTex = new Map();
    function plantTexture(url) {
      if (plantTex.has(url)) return plantTex.get(url);
      const ph = document.createElement('canvas'); ph.width = 1; ph.height = 1; const t = new T.CanvasTexture(ph); t.colorSpace = T.SRGBColorSpace; t.userData = { ok: false };   // bundle ไม่มี T.Texture/TextureLoader → CanvasTexture แล้วสลับเป็นภาพจริงเมื่อโหลดเสร็จ
      const img = new Image(); img.decoding = 'async';
      img.onload = () => { t.image = img; t.needsUpdate = true; t.userData.ok = true; for (const o of plotObjs.values()) for (const c of o.crop.children) if (c.isSprite && c.material.map === t) c.visible = true; };
      img.onerror = () => { t.userData.failed = true; for (const o of plotObjs.values()) if (o.texUrl === url) { o.key = ''; o.fallback = true; } if (lastGarden) setGarden(lastGarden.plots, lastGarden.seeds); };
      img.src = url; plantTex.set(url, t); return t;
    }
    let lastGarden = null;
    /** plots: [{ id, seed, stage, ready, waitMs }] (จากเซิร์ฟเวอร์) · seeds: { id: { shape, color, leaf, plantH } } (ร้านเมล็ด) */
    function setGarden(plots, seeds) {
      const now = performance.now(); lastGarden = { plots, seeds };
      for (const pl of plots || []) {
        const o = plotObjs.get(pl.id); if (!o) continue;
        const sd = pl.seed && seeds && seeds[pl.seed] ? { ...seeds[pl.seed], id: pl.seed } : null;
        const stage = !sd ? -1 : pl.ready ? 3 : Math.min(2, Number(pl.stage) || 0);
        o.wetUntil = sd && !pl.ready && pl.waitMs > 0 ? now + pl.waitMs : 0;   // เพิ่งรดน้ำ = ดินเปียก (สีเข้ม) จนถึงเวลารดครั้งถัดไป
        o.soil.material.color.set(o.wetUntil ? '#3E2414' : '#6B4428');
        const key = sd ? `${pl.seed}|${stage}` : '';
        if (key === o.key) continue; o.key = key;
        for (const c of [...o.crop.children]) { o.crop.remove(c); if (c.isSprite) c.material.dispose(); }
        if (!sd) continue;
        const spots = sd.shape === 'big' || sd.shape === 'tall' ? [[-0.2, 0], [0.2, 0]] : [[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22]];   // บนร่องดิน · ต้นใหญ่ 2 ต้น · ต้นเล็ก 4 ต้น
        const url = sd.plantH && stage >= 1 ? `/assets/fish/plant_${encodeURIComponent(sd.id)}_${stage >= 3 ? 'ripe' : 'young'}.webp?v=1.41.6` : '';
        const tex = url ? plantTexture(url) : null; o.texUrl = url;
        if (tex && !tex.userData.failed) {
          // ภาพต้นจริง: ความสูง plantH (หน่วยฉาก) · ขั้น 1 เล็ก 55% · ขนาด/กลับด้านต่างกันเล็กน้อยต่อต้น (ไม่ดูซ้ำกัน)
          const h = (sd.plantH * (stage === 1 ? 0.55 : stage === 2 ? 0.85 : 1)) / 1.5;   // หาร 1.5 = สเกลของกลุ่มต้นไม้
          const back = spots.length === 4 ? [1, 0, 3, 2] : [0, 1];   // ต้นหลังวาดก่อน
          back.forEach((k, n) => {
            const [dx, dz] = spots[k];
            const sp = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, alphaTest: 0.4, depthWrite: true, toneMapped: false, fog: false, color: '#E4E6EE' }));
            const ar = tex.image && tex.image.width ? tex.image.width / tex.image.height : 1;
            const v = 0.9 + ((pl.id * 7 + k * 3) % 5) * 0.05;
            sp.center.set(0.5, 0.06); sp.scale.set(h * v * ar * (k % 2 ? -1 : 1), h * v, 1); sp.position.set(dx, -0.02, dz); sp.userData.plant = true;
            sp.userData.ar = !tex.userData.ok; sp.visible = tex.userData.ok;   // ยังโหลดไม่เสร็จ = ซ่อนไว้ก่อน (ไม่ให้เห็นสี่เหลี่ยมว่าง)
            sp.renderOrder = n; o.crop.add(sp);
          });
          if (!tex.userData.ok) { const fix = () => { for (const c of o.crop.children) if (c.isSprite && c.userData.ar && tex.image && tex.image.width) { const a = tex.image.width / tex.image.height; c.scale.x = Math.sign(c.scale.x) * Math.abs(c.scale.y) * a; c.userData.ar = false; } }; const iv = setInterval(() => { if (tex.userData.ok || tex.userData.failed) { clearInterval(iv); fix(); } }, 120); }
        } else for (const [dx, dz] of spots) plant1(o.crop, sd, stage, dx, dz);
        // ป้ายปักชื่อผัก (สีตามผัก) ที่มุมหน้าแปลง
        part(o.crop, cyl, '#C9A27A', 0.33, 0.06, 0.33, 0.012, 0.2, 0.012);
        part(o.crop, box1, '#F4EBD2', 0.33, 0.17, 0.34, 0.1, 0.07, 0.01); part(o.crop, box1, sd.color, 0.33, 0.17, 0.346, 0.065, 0.04, 0.005);
        if (pl.ready) {   // พร้อมเก็บ: แสงเรืองนุ่ม ๆ เหนือแปลง
          const gl = new T.Sprite(new T.SpriteMaterial({ map: glowTex, blending: T.AdditiveBlending, depthWrite: false, transparent: true, color: '#FFE8A0', opacity: 0.5 })); gl.position.set(0, 0.3, 0); gl.scale.set(1.0, 0.75, 1); gl.userData.ready = true; o.crop.add(gl);
        }
      }
    }
    function animGarden() {
      const now = performance.now();
      for (const o of plotObjs.values()) {
        if (o.wetUntil && now > o.wetUntil) { o.wetUntil = 0; o.soil.material.color.set('#6B4428'); }
        for (const c of o.crop.children) if (c.userData.ready) c.material.opacity = 0.4 + Math.sin(time.value * 2.2) * 0.15;
      }
      for (const g of gardenGlows) g.material.opacity = 0.55 + Math.sin(time.value * 1.7 + g.userData.ph) * 0.2;   // ไฟประดับกะพริบเบา ๆ
    }

    function removeChar(g) { scene.remove(g); g.traverse((o) => { if (o.material && o.material !== meRingMat) o.material.dispose(); }); }

    /* ---------- กล้อง: ตามตัวเอง · ลากเพื่อหมุน ---------- */
    /* กล้องแบบเกม 3 มิติ (คล้าย Roblox): ตามหลังตัวเอง · หมุนรอบตัวด้วยการลาก/ปุ่ม/Q-E · ซูมด้วยล้อเมาส์/สองนิ้ว · ไม่มุดเนิน */
    const cam = { yaw: 0, pitch: 0.38, dist: 11, zoom: 1, tx: 0, tz: 0, ready: false, PMIN: 0.12, PMAX: 0.72, ZMIN: 0.5, ZMAX: 1.35 };
    const head = new T.Vector3();
    let size = [1, 1];
    function resize(w, h) {
      if (w === size[0] && h === size[1]) return; size = [w, h];
      renderer.setSize(w, h, false); camera.aspect = w / Math.max(1, h); camera.fov = camera.aspect < 0.8 ? 52 : 42; camera.updateProjectionMatrix(); cam.dist = camera.aspect < 0.8 ? 9.5 : 10;
    }
    function follow(x, y, dt) {
      const X = toX(x); const Z = toZ(y);
      const k = cam.ready && !reduce() ? 1 - Math.exp(-dt * 9) : 1; cam.ready = true;
      cam.tx += (X - cam.tx) * k; cam.tz += (Z - cam.tz) * k;
      cam.pitch = Math.min(cam.PMAX, Math.max(cam.PMIN, cam.pitch)); cam.zoom = Math.min(cam.ZMAX, Math.max(cam.ZMIN, cam.zoom));
      const want = cam.dist * cam.zoom;
      // กล้องชนสิ่งของ: ไล่จากหัวตัวละครออกไปหากล้อง เจอสิ่งที่บัง = หยุดก่อนถึง (ดึงเข้าเร็ว · ถอยออกช้า ๆ ไม่กระตุก)
      const clear = clearDist(cam.tx, cam.tz, want);
      if (!cam.eff || !cam.ready2) { cam.eff = clear; cam.ready2 = true; }
      else cam.eff += (clear - cam.eff) * (clear < cam.eff ? 1 - Math.exp(-dt * 18) : 1 - Math.exp(-dt * 3));
      const d = cam.eff; const cp = Math.cos(cam.pitch);
      const px = cam.tx + Math.sin(cam.yaw) * cp * d; const pz = cam.tz + Math.cos(cam.yaw) * cp * d;
      const py = Math.max(Math.sin(cam.pitch) * d + 1.2, hgt(px, pz) + 1.1);
      camera.position.set(px, py, pz);
      camera.lookAt(cam.tx, 1.25, cam.tz);
      moonLight.target.position.set(cam.tx, 0, cam.tz); moonLight.position.set(cam.tx + 9, 15, cam.tz - 22);
      nearLamps(cam.tx, cam.tz);
    }
    function clearDist(tx, tz, want) {
      const sy = Math.sin(cam.yaw) * Math.cos(cam.pitch); const sz = Math.cos(cam.yaw) * Math.cos(cam.pitch); const up = Math.sin(cam.pitch);
      const ex = tx + sy * want; const ez = tz + sz * want;
      const near = occ.filter((o) => {   // เฉพาะที่อยู่ใกล้แนวเส้น (กรองเร็วด้วยกรอบ)
        const lo = Math.min(tx, ex) - o.r; const hi = Math.max(tx, ex) + o.r; const lz = Math.min(tz, ez) - o.r; const hz = Math.max(tz, ez) + o.r;
        return o.x > lo && o.x < hi && o.z > lz && o.z < hz && (tx - o.x) * (tx - o.x) + (tz - o.z) * (tz - o.z) > o.r * o.r;   // ยืนอยู่ใต้ต้นไม้ = ไม่นับ
      });
      if (!near.length) return want;
      const N = 28; const pad = 0.35; const minD = 2.2;   // ใกล้สุด 2.2 หน่วย (ไม่ซูมจนเห็นแต่หน้า)
      for (let i = 1; i <= N; i += 1) {
        const t = (i / N) * want; const x = tx + sy * t; const z = tz + sz * t; const y = Math.max(up * t + 1.2, 0);
        for (const o of near) {
          if (y > o.h) continue;
          if ((x - o.x) * (x - o.x) + (z - o.z) * (z - o.z) < o.r * o.r) return Math.max(minD, Math.min(want, t - pad));
        }
      }
      return want;
    }
    /** จุดบนจอ (px) → ตำแหน่งบนพื้น (พิกัดเซิร์ฟเวอร์) */
    function pick(px, py, w, h) {
      const v = new T.Vector3((px / w) * 2 - 1, -(py / h) * 2 + 1, 0.5).unproject(camera);
      const dir = v.sub(camera.position).normalize();
      if (dir.y >= -0.01) return null;
      const t = -camera.position.y / dir.y;
      return { x: fromX(camera.position.x + dir.x * t), y: fromZ(camera.position.z + dir.z * t) };
    }
    /** ตำแหน่งในฉาก → จุดบนจอ (px) ของเท้า/หัวตัวละคร */
    function project(x, y, hgt, w, h) {
      head.set(toX(x), hgt, toZ(y)).project(camera);
      return { x: (head.x * 0.5 + 0.5) * w, y: (-head.y * 0.5 + 0.5) * h, vis: head.z < 1 && head.z > -1 };
    }
    /** v1.41.5 (แพตช์เดิม) ระดับกราฟิก 1–10 แบบ Roblox: ความละเอียด · เงา · ปริมาณหญ้า · แสงโคม (เฟรมเรต/เอฟเฟกต์คุมใน calm.js) */
    const QPR = [0.55, 0.65, 0.75, 0.85, 1, 1.1, 1.25, 1.4, 1.6, 1.75];
    const QGRASS = [0.12, 0.2, 0.3, 0.42, 0.55, 0.65, 0.75, 0.85, 0.95, 1];
    const QSHADOW = [0, 0, 1, 1, 1, 2, 2, 2, 3, 3];   // 0 ปิด · 1 ขอบแข็ง 1024 · 2 ขอบนุ่ม 1024 · 3 ขอบนุ่ม 2048
    const QLIGHTS = [1, 1, 1, 2, 2, 3, 3, 3, 3, 3];
    let quality = 0;
    function setQuality(L) {
      L = Math.max(1, Math.min(10, Math.round(Number(L) || 5))); if (L === quality) return L;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, QPR[L - 1]));
      if (grassMesh) grassMesh.count = Math.max(1, Math.round(grassMax * QGRASS[L - 1]));
      const sh = QSHADOW[L - 1]; const on = sh > 0; const type = sh >= 2 ? T.PCFSoftShadowMap : T.PCFShadowMap; const ms = sh === 3 ? 2048 : 1024;
      if (renderer.shadowMap.enabled !== on || renderer.shadowMap.type !== type || moonLight.castShadow !== on) {
        renderer.shadowMap.enabled = on; renderer.shadowMap.type = type; moonLight.castShadow = on;
        scene.traverse((o) => { const m = o.material; if (m) (Array.isArray(m) ? m : [m]).forEach((x) => { x.needsUpdate = true; }); });   // คอมไพล์ shader ใหม่ครั้งเดียวตอนเปลี่ยน
      }
      if (moonLight.shadow.mapSize.x !== ms) { moonLight.shadow.mapSize.set(ms, ms); if (moonLight.shadow.map) { moonLight.shadow.map.dispose(); moonLight.shadow.map = null; } }
      lampLights.forEach((pl, i) => { pl.visible = i < QLIGHTS[L - 1]; });
      quality = L; return L;
    }
    let last = 0;
    function render(now) {
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 0.016; last = now;
      if (!reduce()) time.value += dt;
      for (const s of glows) { const a = 0.45 + Math.sin(time.value * 1.6 + s.userData.ph) * 0.15; s.material.opacity = a; }
      for (const f of fires) {   // เปลวไฟวูบไหว
        const t = time.value; const k = 0.85 + Math.sin(t * 9.1) * 0.08 + Math.sin(t * 13.7) * 0.06;
        f.fl.scale.set(1.1 * k, 1.4 * (0.9 + Math.sin(t * 7.3) * 0.12), 1); f.core.scale.set(0.55 * k, 0.75 * k, 1); f.pl.intensity = 2.0 * k; f.halo.material.opacity = 0.3 * k;
      }
      if (plotObjs.size) animGarden();
      renderer.render(scene, camera);
    }
    function dispose() {
      texCache.forEach((e) => { if (e.tex) e.tex.dispose(); if (e.flip) e.flip.dispose(); }); texCache.clear();
      scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } });
      renderer.dispose(); canvas.remove();
    }
    const preload = (urls) => (urls || []).forEach((u) => { if (u) texOf(u); });
    return { T, renderer, scene, camera, cam, canvas, resize, follow, pick, project, render, addChar, setFrame, setFx, preload, removeChar, dispose, SIZE, setWorld, setGarden, setFishing, animFishing, solids, setQuality, getQuality: () => quality, time, stats: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }) };
  }
  window.EQCalm3D = { create };
}());
