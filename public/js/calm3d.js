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
  const V = '0.169.0-calm4';   // v1.43.0 + GLTFLoader/MeshoptDecoder (พร็อพ 3 มิติ)
  const ZK = 1.6;
  const toX = (x) => (x - 800) / 100; const toZ = (y) => ((y - 645) / 100) * ZK;
  /* v1.42.0 (แพตช์เดิม) พื้นที่โล่งของโซนอุทยาน (หญ้า/พุ่ม/ดอกไม้ไม่ขึ้นทับ) — พิกัดฉาก ตรงกับ services/calm/index.js PARK */
  const PARK_CLEAR = [
    [-26.6, 1.7, 4.4], [-35.6, 2.6, 4.4], [-30.8, 13.2, 4.4], [-31, 7.5, 2.1], [-27.4, 7.6, 1.4],   // เต็นท์ 3 หลัง (v1.42.0 แพตช์เดิม ใหญ่ 3 เท่าของเดิม) · กองไฟ · โต๊ะ
    [27.5, 11.6, 4.0], [36, 12.1, 4.0], [27.5, 14.4, 2.6], [36, 14.9, 2.6],   // บ้านพัก 2 หลัง (ห้อง 6×4.4 + ระเบียงด้านหน้า)
  ];
  const POOL = { X: 31, Z: 1.2, rx: 4.2, rz: 3.0 };   // แอ่งน้ำตก (rz = ry/100·1.6)
  const inPoolXZ = (x, z, m = 0) => ((x - POOL.X) / (POOL.rx + m)) ** 2 + ((z - POOL.Z) / (POOL.rz + m)) ** 2 < 1;
  const parkClear = (x, z, m = 0) => PARK_CLEAR.some(([cx, cz, r]) => Math.hypot(x - cx, z - cz) < r + m) || inPoolXZ(x, z, 0.6 + m) || (x > 34.6 && z < 7.5) || (Math.abs(x - 30.8) < 1.1 + m && z < -1.6);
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
    const hemi = new T.HemisphereLight('#B9C8FF', '#3E5A3A', 1.15); scene.add(hemi);
    const moonLight = new T.DirectionalLight('#FFE9C4', 1.5); moonLight.position.set(8, 14, -10); scene.add(moonLight);
    const fill = new T.DirectionalLight('#FFB48A', 0.55); fill.position.set(-10, 6, 12); scene.add(fill);
    const time = { value: 0 };
    const SUN_DIR = new T.Vector3(-0.42, 0.42, -0.8).normalize(); const MOON_DIR = new T.Vector3(0.27, 0.32, -0.9).normalize();

    /* ---------- เงาจากแสงจันทร์ (ต้นไม้/ม้านั่ง/โคม ทอดเงาบนพื้นหญ้า) ---------- */
    const lowEnd = (navigator.hardwareConcurrency || 4) <= 4 && Math.min(window.innerWidth, window.innerHeight) < 500;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
    moonLight.position.set(9, 15, -22);   // มาจากทิศดวงจันทร์ (ขวาหลังทะเลสาบ) → เงาทอดเข้าหากล้องแบบย้อนแสง
    moonLight.castShadow = true; moonLight.shadow.mapSize.set(lowEnd ? 1024 : 2048, lowEnd ? 1024 : 2048);
    Object.assign(moonLight.shadow.camera, { left: -20, right: 20, top: 14, bottom: -14, near: 1, far: 60 });
    moonLight.shadow.bias = -0.0006; moonLight.shadow.normalBias = 0.03; moonLight.shadow.radius = 3;
    moonLight.target.position.set(0, 0, 1); scene.add(moonLight.target);

    /* ---------- v1.43.0 พร็อพ 3 มิติที่ออกแบบใน Blender (scripts/calm/blender/build_props.py → public/assets/calm/props.json)
       โหลดก่อนสร้างฉาก (รอไม่เกิน 8 วิ) · ไม่สำเร็จ = ใช้รูปทรงเดิม (ฉากยังใช้ได้) · แต่ละชิ้นเก็บเป็น geometry (ตำแหน่ง · normal · สีต่อจุด)
       แล้วรวมเข้า mesh ของอาคาร/ฉากแบบเดียวกับของเดิม (draw call ไม่เพิ่ม) */
    let PROPS = null;
    try {
      const load = (async () => {
        const man = await (await fetch(`/assets/calm/props.json?v=${V}`, { cache: 'no-cache' })).json();
        const buf = await (await fetch(man.url)).arrayBuffer();
        const ld = new T.GLTFLoader(); ld.setMeshoptDecoder(T.MeshoptDecoder);
        const gl = await new Promise((res, rej) => ld.parse(buf, '', res, rej));
        const out = {};
        gl.scene.updateMatrixWorld(true);
        gl.scene.traverse((o) => {
          if (!o.isMesh) return;
          const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
          const n = g.attributes.position.count; const src = g.attributes.color; const col = new Float32Array(n * 3);
          for (let i = 0; i < n; i += 1) { col[i * 3] = src ? src.getX(i) : 0.7; col[i * 3 + 1] = src ? src.getY(i) : 0.7; col[i * 3 + 2] = src ? src.getZ(i) : 0.7; }
          const geo = new T.BufferGeometry();
          const f3 = (at) => { const out3 = new Float32Array(n * 3); for (let i = 0; i < n; i += 1) { out3[i * 3] = at.getX(i); out3[i * 3 + 1] = at.getY(i); out3[i * 3 + 2] = at.getZ(i); } return out3; };   // ไฟล์บีบอัดเก็บเป็นจำนวนเต็ม (quantize) → แปลงกลับเป็นทศนิยมจริง
          geo.setAttribute('position', new T.BufferAttribute(f3(g.attributes.position), 3));
          if (g.attributes.normal) geo.setAttribute('normal', new T.BufferAttribute(f3(g.attributes.normal), 3));
          geo.setAttribute('color', new T.BufferAttribute(col, 3));
          geo.applyMatrix4(o.matrixWorld);   // ค่าตำแหน่งที่บีบอัด (−1..1) × สเกล/ตำแหน่งของโหนด = ขนาดจริง (ต้องทำหลังแปลงเป็นทศนิยม ไม่งั้นค่าถูกตัดที่ ±1)
          if (!geo.attributes.normal) geo.computeVertexNormals();
          geo.computeBoundingSphere();
          out[(o.parent && o.parent.isMesh ? o.parent.name : o.name) || o.name] = geo;
        });
        return out;
      })();
      PROPS = await Promise.race([load, new Promise((r) => setTimeout(() => r(null), 30000))]);
    } catch (_) { PROPS = null; }
    const _pm = new T.Matrix4(); const _pq = new T.Quaternion(); const _pe = new T.Euler(); const _pv = new T.Vector3(); const _ps = new T.Vector3();
    /** วางพร็อพ name ที่ (x, y, z) หมุนรอบแกนตั้ง ry · tint = สีผ้าเต็นท์แทนสีคีย์ #FF00FF/#800080 · คืน false ถ้าไม่มีพร็อพ */
    function putProp(name, to, x, y, z, ry = 0, o = {}) {
      const src = PROPS && PROPS[name]; if (!src) return false;
      const g = src.clone();
      const s = o.s || 1; _ps.set(o.sx || s, o.sy || s, o.sz || s);
      g.applyMatrix4(_pm.compose(_pv.set(x, y, z), _pq.setFromEuler(_pe.set(0, ry, 0)), _ps));
      if (o.tint) {
        const tc = new T.Color(o.tint); const col = g.attributes.color.array;
        for (let i = 0; i < col.length; i += 3) {
          if (col[i + 1] < 0.02 && col[i] > 0.1 && Math.abs(col[i] - col[i + 2]) < 0.02) { const k = col[i] > 0.6 ? 1 : 0.62; col[i] = tc.r * k; col[i + 1] = tc.g * k; col[i + 2] = tc.b * k; }
        }
      }
      if (o.dim) { const col = g.attributes.color.array; for (let i = 0; i < col.length; i += 1) col[i] *= o.dim; }
      to.push(g); return true;
    }
    const hasProps = () => Boolean(PROPS && PROPS.sofa && PROPS.tent_shell);

    /* ---------- รวม geometry ที่มีสีต่อจุด (ของประดับ → mesh เดียว · ต้นไม้แยกอีกก้อนเพื่อโยกตามลม) ---------- */
    const parts = []; const treeParts = [];
    const TINYGEO = new Map();   // v1.42.0 (แพตช์เดิม) ชิ้นจิ๋ว (ดอกไม้ ~4 ซม. ฯลฯ) ใช้ร่างเหลี่ยมน้อย — ขนาดนี้บนจอแยกไม่ออก แต่เดิมดอกเดียวกิน 108 สามเหลี่ยม
    function add(geo, color, x, y, z, { sx = 1, sy = 1, sz = 1, ry = 0, rx = 0, rz = 0, ord = 'XYZ', to = parts, jitter = 0, shade = 0.16 } = {}) {
      if (!jitter && TINYGEO.has(geo) && Math.max(sx, sy, sz) * (geo.userData.unit || 1) < 0.12) geo = TINYGEO.get(geo);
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
      const m = new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, ord)), new T.Vector3(sx, sy, sz));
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
    /* ---------- v1.42.0 (แพตช์เดิม) แบ่งฉากเป็นตาราง (chunk) — วาดเฉพาะส่วนที่อยู่ในจอและไม่ไกลเกินหมอก ----------
       เดิมฉากนิ่งรวมเป็นก้อนเดียว → ทุกเฟรมวาดทั้งแมป (~4.5 แสนสามเหลี่ยม) ไม่ว่ายืนตรงไหน
       ตอนนี้: ชิ้นส่วนเล็กจัดลงช่องละ CELL×CELL หน่วย (ตามจุดกึ่งกลาง) · ช่องละ 1 mesh มี bounding sphere → three ตัดช่องนอกจอเอง (frustum culling)
       + ทุกเฟรมซ่อนช่องที่ไกลจากกล้องเกินระยะ (หมอกหนาเต็มที่ 75 หน่วย) · ชิ้นใหญ่กว่าช่อง (พื้น ฯลฯ) วาดเสมอ */
    const CELL = 16; const FAR_STATIC = 88; const FAR_GRASS = 54; const GRASS_LOD = 26;   // หญ้าไกลกว่านี้ใช้ใบ 3 สามเหลี่ยม
    const chunks = [];   // { mesh, x, z, r, far }
    const LOD_NEAR = 34;   // พื้นที่ไกลเกินนี้ใช้ตารางหยาบ (หมอกเริ่มบังแล้ว มองไม่ออก)
    /** near < 0 = ช่องธรรมดา · near = 0 = ร่างละเอียด (เห็นเมื่อใกล้กว่า far) · near > 0 = ร่างหยาบ (เห็นตั้งแต่ near ถึง far) · grass = หญ้า (บางลงตามระยะ) */
    function regChunk(mesh, far, near = -1, grass = null, bs = null) {
      if (!bs) { const g = mesh.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); bs = mesh.isInstancedMesh ? (mesh.computeBoundingSphere(), mesh.boundingSphere) : g.boundingSphere; }
      chunks.push({ mesh, x: bs.center.x, z: bs.center.z, r: bs.radius, far, near, grass });
    }
    function mergedChunks(list, mat) {
      const grp = new T.Group(); const cells = new Map(); const big = [];
      for (const g of list) {
        g.computeBoundingBox(); const b = g.boundingBox;
        if (Math.max(b.max.x - b.min.x, b.max.z - b.min.z) > CELL * 0.75) { big.push(g); continue; }
        const key = `${Math.floor((b.min.x + b.max.x) / 2 / CELL)},${Math.floor((b.min.z + b.max.z) / 2 / CELL)}`;
        if (!cells.has(key)) cells.set(key, []); cells.get(key).push(g);
      }
      if (big.length) grp.add(merged(big, mat));
      for (const bucket of cells.values()) { const m = merged(bucket, mat); grp.add(m); regChunk(m, FAR_STATIC); }
      return grp;
    }
    const _cp = new T.Vector3();
    /** ทุกเฟรม: ซ่อนช่องที่ไกลจากกล้องเกินระยะ (ระยะแนวราบ − รัศมีช่อง) */
    function cullChunks() {
      const cx = camera.position.x; const cz = camera.position.z;
      for (const c of chunks) {
        const d = Math.hypot(c.x - cx, c.z - cz);
        if (c.near < 0) c.mesh.visible = d - c.r < c.far;   // ช่องธรรมดา
        else if (c.near === 0) c.mesh.visible = d < c.far;   // ร่างละเอียด (far = LOD_NEAR) — วัดถึงจุดกึ่งกลาง → ช่องหนึ่งเห็นร่างเดียวเสมอ
        else c.mesh.visible = d >= c.near && d - c.r < c.far;   // ร่างหยาบ
        // v1.43.0 (รอบ 7) อยู่ในบ้าน/เต็นท์ (เห็นข้างนอกรอบ ๆ): วาดเฉพาะช่องที่อยู่รอบอาคาร — ต้นทุนไม่เกินตอนเดินข้างนอก
        if (insideNow && c.mesh.visible) c.mesh.visible = Math.hypot(c.x - insideNow.X, c.z - insideNow.Z) - c.r < Math.hypot(insideNow.hw, insideNow.d1) + 9;
        if (c.grass && c.mesh.visible) {   // หญ้า: ใกล้ = เต็ม · ไกล = บางลงถึง 50% (ลำดับใบในช่องสุ่มอยู่แล้ว ตัดท้ายก็บางเท่า ๆ กันทั้งช่อง)
          const k = 1 - Math.min(1, Math.max(0, (d - 22) / (FAR_GRASS - 22))) * 0.5;
          c.mesh.count = Math.max(1, Math.round(c.grass.max * grassQ * k));
        }
      }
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
    /* v1.42.0 (แพตช์เดิม) กลางวัน–กลางคืนตามเวลาจริง (เวลาไทย): สีฟ้า/แสง/หมอก/น้ำ เป็น uniform ที่ setDayTime() ผสมจาก keyframe */
    const DAY = { uTop: { value: new T.Color(0.07, 0.09, 0.24) }, uMid: { value: new T.Color(0.30, 0.26, 0.50) }, uLow: { value: new T.Color(0.96, 0.58, 0.46) },
      uSun: { value: new T.Vector3(0.27, 0.32, -0.9).normalize() }, uSunC: { value: new T.Color(1.0, 0.92, 0.75) }, uDeep: { value: new T.Color(0.10, 0.16, 0.28) },
      uFogC: { value: new T.Color(0.478, 0.416, 0.604) }, uCl1: { value: new T.Color(0.42, 0.36, 0.58) }, uCl2: { value: new T.Color(0.98, 0.70, 0.60) }, uStar: { value: 0.8 } };
    const SKYFN = 'uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uLow; uniform vec3 uSun; uniform vec3 uSunC;'
      + ' vec3 skyCol(vec3 d){ float h = clamp(d.y, -0.2, 1.0);'
      + ' vec3 c = mix(uLow, uMid, smoothstep(0.0, 0.2, h)); c = mix(c, uTop, smoothstep(0.2, 0.75, h));'
      + ' float m = max(dot(d, uSun), 0.0); c += uSunC * (pow(m, 60.0)*0.6 + pow(m, 6.0)*0.10); return c; }';
    const NOISE = 'float hsh(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }'
      + ' float vn(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(hsh(i), hsh(i+vec2(1,0)), f.x), mix(hsh(i+vec2(0,1)), hsh(i+vec2(1,1)), f.x), f.y); }'
      + ' float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * vn(p); p *= 2.03; a *= 0.5; } return s; }';
    const sky = new T.Mesh(new T.SphereGeometry(90, 48, 24), new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, fog: false, uniforms: { uT: time, ...DAY },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform float uT; uniform vec3 uCl1; uniform vec3 uCl2; varying vec3 vP; ${SKYFN} ${NOISE}
        void main(){ vec3 d = normalize(vP); vec3 c = skyCol(d);
          if (d.y > 0.0) { vec2 uv = d.xz / (d.y + 0.25) * 1.6 + vec2(uT * 0.012, uT * 0.004); float cl = smoothstep(0.52, 0.85, fbm(uv)) * smoothstep(0.0, 0.18, d.y) * (1.0 - smoothstep(0.55, 0.9, d.y));
            vec3 cc = mix(uCl1, uCl2, smoothstep(0.25, 0.0, d.y)); c = mix(c, cc, cl * 0.55); }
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
        transparent: true, depthWrite: false, fog: false, uniforms: { uT: time, uStar: DAY.uStar },
        vertexShader: 'attribute float seed; uniform float uT; uniform float uStar; varying float vA; void main(){ vA = uStar * (0.35 + 0.65*sin(uT*1.3 + seed*40.0)) * smoothstep(8.0, 40.0, position.y); gl_PointSize = 1.2 + seed*1.8; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: 'varying float vA; void main(){ float d = length(gl_PointCoord-0.5); gl_FragColor = vec4(1.0,0.97,0.88, vA*smoothstep(0.5,0.0,d)); }',
      })));
      const cv = document.createElement('canvas'); cv.width = cv.height = 256; const cx = cv.getContext('2d');
      const gr = cx.createRadialGradient(128, 128, 10, 128, 128, 128); gr.addColorStop(0, 'rgba(255,250,232,1)'); gr.addColorStop(0.2, 'rgba(255,246,214,1)'); gr.addColorStop(0.235, 'rgba(255,236,190,.5)'); gr.addColorStop(0.5, 'rgba(255,220,170,.12)'); gr.addColorStop(1, 'rgba(255,220,170,0)');
      cx.fillStyle = gr; cx.fillRect(0, 0, 256, 256);
      cx.globalCompositeOperation = 'source-atop'; cx.fillStyle = 'rgba(200,190,170,.22)';   // ผิวดวงจันทร์ (หลุมจาง ๆ)
      [[112, 118, 9], [140, 132, 6], [124, 146, 5], [146, 112, 4]].forEach(([x, y, r]) => { cx.beginPath(); cx.arc(x, y, r, 0, Math.PI * 2); cx.fill(); });
      const moon = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(cv), fog: false, depthWrite: false, toneMapped: false }));
      moon.position.set(24, 28, -74); moon.scale.set(30, 30, 1); scene.add(moon); sky.userData.moon = moon;
      // ดวงอาทิตย์ (กลางวัน) — ซ้ายหลังทะเลสาบ ฝั่งตรงข้ามดวงจันทร์
      const sv = document.createElement('canvas'); sv.width = sv.height = 256; const sx = sv.getContext('2d');
      const sg = sx.createRadialGradient(128, 128, 6, 128, 128, 128); sg.addColorStop(0, 'rgba(255,255,246,1)'); sg.addColorStop(0.14, 'rgba(255,250,225,1)'); sg.addColorStop(0.2, 'rgba(255,240,200,.55)'); sg.addColorStop(0.5, 'rgba(255,236,190,.12)'); sg.addColorStop(1, 'rgba(255,236,190,0)');
      sx.fillStyle = sg; sx.fillRect(0, 0, 256, 256);
      const sun = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(sv), fog: false, depthWrite: false, toneMapped: false, transparent: true, opacity: 0 }));
      sun.position.copy(SUN_DIR).multiplyScalar(80); sun.scale.set(26, 26, 1); scene.add(sun); sky.userData.sun = sun;
    }

    /* ---------- พื้น: หญ้าไล่สีหลายระดับ + ดินชายฝั่ง + เนินขอบ ---------- */
    const pathPts = [];
    /** ความสูงพื้น (ใช้ทั้งสร้างพื้นและกันกล้องมุดเนิน) — พื้นที่เดินได้ X −40..40 · Z −3.4..16.9 เรียบ (v1.42.0 ขยาย + โซนอุทยาน) */
    function hgt(x, z) {
      const edge = Math.max(0, Math.abs(x) - 41.5) + Math.max(0, z - 18.5) * 1.1;
      let y = edge > 0 ? Math.min(4.5, edge * edge * 0.09) * (0.7 + Math.sin(x * 0.4) * Math.cos(z * 0.3) * 0.3) : 0;
      y += (Math.sin(x * 0.9 + z * 0.4) * Math.cos(z * 0.7 - x * 0.2)) * 0.06;
      if (z < -4.3) y = -0.25 - Math.min(1, (-4.3 - z)) * 0.3;
      return y;
    }
    {
      const g = new T.PlaneGeometry(140, 70, 230, 116); g.rotateX(-Math.PI / 2);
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
      /* v1.42.0 (แพตช์เดิม) พื้นแบ่งแผ่น: จุดยอด/normal/สีชุดเดียวกันทั้งผืน (ไม่มีรอยต่อแสง) — แต่ละแผ่นมี index ของตัวเอง
         → แผ่นนอกจอไม่ถูกวาด · แผ่นที่ไกลใช้ตารางเว้นแถว (สามเหลี่ยม 1/4) · เดิมวาด 5.3 หมื่นสามเหลี่ยมทุกเฟรม */
      const GX = 231; const TX = 10; const TZ = 4; const SX = 23; const SZ = 29;   // 230×116 ช่อง → แผ่นละ 23×29 ช่อง (≈14×17.5 หน่วย)
      const gmat = new T.MeshLambertMaterial({ vertexColors: true });
      const Sph = (() => { const q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute([0, 0, 0], 3)); q.computeBoundingSphere(); return q.boundingSphere.constructor; })();   // ชุด three ที่ใช้ไม่ export Sphere
      const sph = (a0, a1, b0, b1) => {   // ทรงกลมครอบแผ่น (ใช้ทั้ง three ตัดนอกจอ และวัดระยะ)
        let mnx = 1e9; let mxx = -1e9; let mny = 1e9; let mxy = -1e9; let mnz = 1e9; let mxz = -1e9;
        for (let r = b0; r <= b1; r += 1) for (let q = a0; q <= a1; q += 1) { const i = r * GX + q; const x = p.getX(i); const y = p.getY(i); const z = p.getZ(i) + 8; mnx = Math.min(mnx, x); mxx = Math.max(mxx, x); mny = Math.min(mny, y); mxy = Math.max(mxy, y); mnz = Math.min(mnz, z); mxz = Math.max(mxz, z); }
        const c = new T.Vector3((mnx + mxx) / 2, (mny + mxy) / 2, (mnz + mxz) / 2); return { center: c, radius: Math.hypot(mxx - mnx, mxy - mny, mxz - mnz) / 2 };
      };
      for (let tz = 0; tz < TZ; tz += 1) for (let tx = 0; tx < TX; tx += 1) {
        const a0 = tx * SX; const a1 = Math.min(230, a0 + SX); const b0 = tz * SZ; const b1 = Math.min(116, b0 + SZ);
        const bsW = sph(a0, a1, b0, b1); const bsL = { center: bsW.center.clone().setZ(bsW.center.z - 8), radius: bsW.radius };
        for (const st of [1, 2]) {   // 1 = ละเอียด · 2 = เว้นแถว (ขอบแผ่น 23/29 ช่องไม่ลงตัว 2 → ช่องสุดท้ายยืดไปจบที่ขอบจริง ไม่มีรู)
          const idx = []; const qs = []; const rs = [];
          for (let q = a0; q < a1; q += st) qs.push(q); qs.push(a1);
          for (let r = b0; r < b1; r += st) rs.push(r); rs.push(b1);
          for (let j = 0; j + 1 < rs.length; j += 1) for (let i = 0; i + 1 < qs.length; i += 1) {
            const A = rs[j] * GX + qs[i]; const B = rs[j + 1] * GX + qs[i]; const C = rs[j + 1] * GX + qs[i + 1]; const D = rs[j] * GX + qs[i + 1];
            idx.push(A, B, D, B, C, D);
          }
          const tg = new T.BufferGeometry(); tg.setAttribute('position', p); tg.setAttribute('normal', g.attributes.normal); tg.setAttribute('color', g.attributes.color); tg.setIndex(idx);
          tg.boundingSphere = new Sph(bsL.center.clone(), bsL.radius);   // ตั้งเอง — attribute ใช้ร่วมทั้งผืน ถ้าให้ three คำนวณจะได้ทรงกลมครอบทั้งแมป
          const tm = new T.Mesh(tg, gmat); tm.position.z = 8; tm.receiveShadow = true; scene.add(tm);
          regChunk(tm, st === 1 ? LOD_NEAR : FAR_STATIC + 60, st === 1 ? 0 : LOD_NEAR, null, bsW);
        }
      }
      // ทางเดินดินอัด (ขอบไม่ตรง · สีเข้มตรงกลางที่คนเดินบ่อย)
      // ทางหลักริมทะเลสาบ (ซ้ายสุด → ขวาสุด) + วงรอบด้านใน (ผ่านกองไฟ/ม้านั่งด้านล่าง)
      const pos = []; const col2 = []; const idx = [];
      const pc = new T.Color('#CDBB8C'); const pd = new T.Color('#A8956A');
      // v1.43.0 (P0) ทางเดินจัดใหม่: เลี่ยงม้านั่ง/เสาโคม/โต๊ะ/กองฟืน (ห่างขอบสิ่งของ ≥ 0.28 ม. จากกลางทาง · คำนวณจาก solids จริง: scripts/calm/route_relax.py)
      //   ลานกางเต็นท์/บ้านพัก: ทางแยกไปถึงหน้าประตูเต็นท์ทั้ง 3 หลัง และบันไดหน้าบ้านทั้ง 2 หลัง
      const routes = [
        [[-24, 2.4], [-19.25, 2.05], [-13.14, 2.43], [-10.55, 2.37], [-6.48, 1.72], [-3.45, 1.7], [-1.28, 1.48], [0.93, 0.99], [4.42, -0.09], [5.35, 0.05], [6.28, 0.51], [8.77, 1.31], [12.42, 1.99], [24.0, 1.2]],
        [[-24, 2.4], [-23.54, 3.47], [-23.63, 4.05], [-24.26, 4.73], [-25.87, 5.29]],
        [[-24.4, 4.4], [-24.85, 4.87], [-27.35, 5.42], [-27.96, 5.4], [-28.89, 5.04], [-30.2, 5.2]],
        [[-30.2, 5.2], [-34.73, 6.39], [-36.68, 6.1]],
        [[-26.6, 6.0], [-26.04, 6.77], [-25.82, 7.67], [-26.49, 10.91], [-27.14, 13.2]],
        [[24, 1.2], [25.25, 4.03], [24.01, 9.39], [23.24, 14.02], [23.3, 14.36], [23.74, 14.82], [26.59, 15.6]],
        [[26.59, 15.6], [29.39, 16.01], [29.76, 15.99], [30.53, 15.45], [30.88, 15.38], [33.98, 16.66], [36.92, 16.1]],
        [[24, 1.2], [26.2, -0.4]],
        [[-6, 1.6], [-6.66, 1.91], [-6.94, 2.52], [-6.51, 5.49], [-5.8, 8.64], [-5.27, 9.29], [-3.02, 10.45], [-2.47, 10.57], [-1.34, 10.57], [7.34, 9.54], [8.7, 9.08], [10.46, 7.18], [10.75, 6.53], [9.5, 2.4]],
        [[-18, 1.2], [-19.89, 7.37], [-19.64, 8.17], [-17.4, 11.33], [-15.43, 13.22], [-13.05, 14.54], [-10.03, 15.37], [-5.25, 16.05], [0.47, 14.87], [7.77, 15.25], [11.57, 14.99], [14.98, 14.0], [20.21, 11.49], [20.75, 11.02], [20.85, 10.36], [18.0, 2.0]],
        [[0.6, 2.4], [0.57, -1.98], [0.83, -2.59], [1.5, -3.3]],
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
    /* v1.42.0 (แพตช์เดิม) อาคารที่เข้าไปได้ (บ้านพัก · เต็นท์): fades = ผนัง/หลังคาที่จางลงเมื่ออยู่ข้างในหรือบังกล้อง · floors = พื้นยก (บ้านพัก/ระเบียง/ขั้นบันได) */
    const fades = []; const floors = [];
    const toLocal = (f, x, z) => { const c = Math.cos(f.r); const s2 = Math.sin(f.r); const dx = x - f.X; const dz = z - f.Z; return [c * dx - s2 * dz, s2 * dx + c * dz]; };
    const insideOf = (f, x, z, m = 0) => { const [lx, lz] = toLocal(f, x, z); return Math.abs(lx) < f.hw + m && lz > f.d0 - m && lz < f.d1 + m; };
    /** ความสูงพื้นตรงจุดนี้ (บนพื้นบ้าน/ระเบียง 0.33 · ขั้นบันได 0.17 · อื่น ๆ 0) */
    function floorAt(x, z) {
      for (const f of floors) {
        const [lx, lz] = toLocal(f, x, z);
        if (Math.abs(lx) <= f.hw && lz >= f.d0 && lz <= f.d1) return f.h;
        if (f.step && Math.abs(lx - (f.step.cx || 0)) <= f.step.hw && lz > f.d1 && lz <= f.step.d1) return f.step.h;
      }
      return 0;
    }
    /* v1.42.0 (แพตช์เดิม) อาคาร: ผนัง/หลังคา/ของข้างใน เป็น mesh แยกต่อหลัง · ของข้างใน + ผนังอยู่ในเลเยอร์ของหลังนั้น (2..31)
       อยู่ข้างใน → กล้องเห็นเฉพาะเลเยอร์ของหลังนั้น (ฉากข้างนอกหายหมด พื้นหลังมืด) · ผนังตัดต่ำแบบบ้านตุ๊กตา · เห็นเฉพาะคนที่อยู่ในหลังเดียวกัน
       อยู่ข้างนอกแต่อาคารบังกล้อง → ผนัง/หลังคาจาง */
    const INT_BG = new T.Color('#E9DFCC'); const bgSave = new T.Color(); const IN_SKY = new T.Color('#FFE6C4'); const IN_GND = new T.Color('#8A6A4A'); const hemiSave = { i: 1, c: new T.Color(), g: new T.Color() };   // v1.42.0 (แพตช์เดิม) พื้นหลังตอนอยู่ข้างใน: สีครีมอ่อน (เจ้าของไม่เอาพื้นหลังดำ)
    const charObjs = new Set();
    let lightsTagged = false;
    function registerBuilding(o) {
      const L = Math.min(31, 2 + fades.length);
      const mk = (list, both) => { if (!list || !list.length) return null; const m = merged(list, new T.MeshLambertMaterial({ vertexColors: true })); scene.add(m); if (both) m.layers.enable(L); return m; };
      // v1.42.0 (แพตช์เดิม) ผนังแยกเป็น 4 ด้าน (n หลัง · s หน้า · w ซ้าย · e ขวา ในพิกัดของอาคาร) → ข้างใน: ตัดต่ำ/ซ่อนเฉพาะด้านที่อยู่ฝั่งกล้อง
      //   ด้านอื่นสูงเต็ม (เห็นผนังห้องจริง แบบเกมจำลองบ้าน) · o.sides = กำหนดเอง (เห็นเฉพาะตอนอยู่ข้างใน) · ไม่ส่ง = แบ่ง o.shell อัตโนมัติจากตำแหน่ง
      const cr = Math.cos(o.r); const sr = Math.sin(o.r);
      let shellRest = o.shell; let groups = o.sides || null; const inOnly = Boolean(o.sides);
      if (!groups && o.split) {
        groups = { n: [], s: [], w: [], e: [] }; shellRest = [];
        for (const g of o.shell || []) {
          g.computeBoundingBox(); const bb = g.boundingBox; const dx = (bb.min.x + bb.max.x) / 2 - o.X; const dz = (bb.min.z + bb.max.z) / 2 - o.Z;
          const lx = cr * dx - sr * dz; const lz = sr * dx + cr * dz;
          if (lz > o.d1 - 0.7) groups.s.push(g); else if (lz < o.d0 + 0.7) groups.n.push(g); else if (lx > o.hw - 0.7) groups.e.push(g); else if (lx < -o.hw + 0.7) groups.w.push(g); else shellRest.push(g);
        }
      }
      const walls = mk(shellRest, true); const roof = mk(o.roof, false); const inner = mk(o.inner, true);
      const talls = (o.tall || []).map((t) => { const m = mk(t.g, true); return m ? { m, x: t.x, z: t.z, r: t.r, h: t.h, o: 1 } : null; }).filter(Boolean);
      const sides = [];
      if (groups) for (const key of ['n', 's', 'w', 'e']) {
        const list = groups[key]; if (!list || !list.length) continue;
        const m = merged(list, new T.MeshLambertMaterial({ vertexColors: true, side: inOnly ? T.DoubleSide : T.FrontSide })); scene.add(m);
        if (inOnly) m.layers.set(L); else m.layers.enable(L);
        const dec = o.decor && o.decor[key] && o.decor[key].length ? mk(o.decor[key], true) : null;
        sides.push({ key, mesh: m, cutNow: 1, dec });
      }
      for (const g of o.glows || []) g.layers.enable(L);
      for (const m of o.extra || []) m.layers.enable(L);   // v1.43.0 แสงตกกระทบพื้น (ข้างใน)
      if (!lightsTagged) { lightsTagged = true; scene.traverse((x) => { if (x.isLight) x.layers.enableAll(); }); }
      fades.push({ X: o.X, Z: o.Z, r: o.r, hw: o.hw, d0: o.d0, d1: o.d1, walls, roof, inner, talls, sides, hide: Boolean(o.hideNear), layer: L, o: 1, wallMin: o.wallMin, cut: o.cut || 1, cutNow: 1 });
    }
    let insideNow = null;
    const inOnlyMesh = (m) => !m.layers.isEnabled(0);
    function updateFades(dt) {
      if (!fades.length) return;
      const tx = cam.tx; const tz = cam.tz; const cx = camera.position.x; const cz = camera.position.z;
      let inF = null;
      for (const f of fades) if (insideOf(f, tx, tz)) { inF = f; break; }
      const k = Math.min(1, dt * 7);
      for (const f of fades) {
        const inside = f === inF;
        let block = false;
        if (!inF) for (let q = 1; q < 8 && !block; q += 1) { const u = q / 8; block = insideOf(f, tx + (cx - tx) * u, tz + (cz - tz) * u, 0.2); }
        const want = inside || block ? 0 : 1;
        f.o += (want - f.o) * k; if (Math.abs(f.o - want) < 0.01) f.o = want;
        const cw = inside ? f.cut : 1; f.cutNow += (cw - f.cutNow) * k; if (Math.abs(f.cutNow - cw) < 0.005) f.cutNow = cw;
        const wo = inside ? 1 : f.wallMin + (1 - f.wallMin) * f.o;   // ข้างใน: ผนังทึบแต่ตัดต่ำ · บังกล้อง: จาง
        for (const [m, o] of [[f.walls, wo], [f.roof, f.o]]) {
          if (!m) continue;
          const mat = m.material; const tr = o < 0.995;
          if (mat.transparent !== tr) { mat.transparent = tr; mat.depthWrite = !tr; mat.needsUpdate = true; }
          mat.opacity = o; m.visible = o > 0.02; m.castShadow = !tr;
        }
        if (f.walls) f.walls.scale.y = f.cutNow;
        if (f.talls && f.talls.length) {   // v1.43.0 (รอบ 6) ในห้อง: ของสูงที่อยู่ระหว่างกล้องกับตัวละคร → จางลง (ไม่บังตัวละคร/เฟอร์นิเจอร์อื่น)
          const cy = camera.position.y; const hy = 1.0; const sx = cx - tx; const sz = cz - tz; const L2 = sx * sx + sz * sz || 1;
          for (const t of f.talls) {
            let want = 1;
            if (inside) {
              const u = Math.max(0, Math.min(1, ((t.x - tx) * sx + (t.z - tz) * sz) / L2));
              const qx = tx + sx * u - t.x; const qz = tz + sz * u - t.z;
              const lineY = hy + (cy - hy) * u;
              if (u > 0.04 && qx * qx + qz * qz < (t.r + 0.25) * (t.r + 0.25) && lineY < t.h + 0.3) want = 0.16;
            }
            t.o += (want - t.o) * k; if (Math.abs(t.o - want) < 0.01) t.o = want;
            const mat = t.m.material; const tr = t.o < 0.995;
            if (mat.transparent !== tr) { mat.transparent = tr; mat.depthWrite = !tr; mat.needsUpdate = true; }
            mat.opacity = t.o; t.m.castShadow = !tr;
          }
        }
        if (f.sides.length) {
          // กล้องอยู่ฝั่งไหนของห้อง (พิกัดของอาคาร) → ผนังด้านนั้นบังกล้อง
          const ddx = cx - f.X; const ddz = cz - f.Z; const clx = Math.cos(f.r) * ddx - Math.sin(f.r) * ddz; const clz = Math.sin(f.r) * ddx + Math.cos(f.r) * ddz;
          const near = f.hide ? { n: clz < f.d0 + 0.2, s: clz > f.d1 - 0.2, w: clx < 0, e: clx > 0 } : { n: clz < f.d0 + 0.2, s: clz > f.d1 - 0.2, w: clx < -f.hw + 0.2, e: clx > f.hw - 0.2 };   // เต็นท์: ผนังลาดถึงสัน → ซ่อนครึ่งฝั่งกล้องเสมอ
          for (const sd of f.sides) {
            const cw2 = inside && near[sd.key] ? (f.hide ? 0 : f.cut) : 1;
            sd.cutNow += (cw2 - sd.cutNow) * k; if (Math.abs(sd.cutNow - cw2) < 0.005) sd.cutNow = cw2;
            const m = sd.mesh; const mat = m.material; const tr = wo < 0.995;
            if (mat.transparent !== tr) { mat.transparent = tr; mat.depthWrite = !tr; mat.needsUpdate = true; }
            mat.opacity = wo; m.scale.y = Math.max(0.001, sd.cutNow); m.visible = wo > 0.02 && sd.cutNow > 0.02; m.castShadow = !tr && !inOnlyMesh(m);
            if (sd.dec) sd.dec.visible = sd.cutNow > 0.75 && wo > 0.5;
          }
        }
      }
      if (inF !== insideNow) {
        insideNow = inF;
        if (inF) { camera.layers.set(inF.layer); camera.layers.enable(0); } else camera.layers.set(0);   // v1.43.0 (รอบ 7) อยู่ข้างใน: เห็นโลกข้างนอกด้วย (หน้าต่าง/ผนังที่ตัด = บ้านอยู่ในโลกเดียวกัน)
        for (const o of charObjs) o.userData.inL = -1;   // ให้คำนวณใหม่ว่าใครอยู่ในห้องเดียวกัน
      }
      for (const o of charObjs) {   // ตัวละคร: เห็นในโหมดข้างในเฉพาะคนที่อยู่ในหลังเดียวกัน
        const want = inF && insideOf(inF, o.position.x, o.position.z, 0.3) ? inF.layer : 0;
        if (o.userData.inL === want) continue;
        o.userData.inL = want;
        o.traverse((c) => { c.layers.set(0); if (want) c.layers.enable(want); });
      }
    }
    /** ชื่อ/ฟองแชทของตัวละครที่จุดนี้ควรซ่อนไหม (อยู่ในห้อง → ซ่อนคนที่อยู่นอกห้อง) */
    const hiddenAt = (x, z) => Boolean(insideNow && !insideOf(insideNow, x, z, 0.3));
    let grassMeshes = []; let grassMax = 0; let grassQ = 1;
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
        uniforms: { uT: time, ...DAY }, fog: false,
        vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: `uniform float uT; uniform vec3 uDeep; uniform vec3 uFogC; varying vec3 vW; ${SKYFN} ${NOISE}
          void main(){
            vec2 q = vW.xz * vec2(0.55, 1.4);
            float e = 0.15; float h0 = fbm(q + vec2(uT*0.12, uT*0.05)); float hx = fbm(q + vec2(e,0.0) + vec2(uT*0.12, uT*0.05)); float hz = fbm(q + vec2(0.0,e) + vec2(uT*0.12, uT*0.05));
            vec3 n = normalize(vec3((h0 - hx) * 1.1, 1.0, (h0 - hz) * 1.1));
            vec3 v = normalize(cameraPosition - vW); vec3 r = reflect(-v, n); r.y = abs(r.y);
            float fres = 0.12 + 0.88 * pow(1.0 - max(dot(n, v), 0.0), 4.0);
            vec3 deep = uDeep; vec3 refl = skyCol(r);
            vec3 c = mix(deep, refl, fres);
            float sp = pow(max(dot(r, uSun), 0.0), 140.0); c += uSunC * sp * 2.2;
            float shore = smoothstep(-5.6, -4.3, vW.z); float foam = shore * smoothstep(0.55, 0.8, fbm(vW.xz * 3.0 + uT * 0.3)) * 0.5;
            c = mix(c, vec3(0.85, 0.88, 0.92), foam);
            float fogk = smoothstep(24.0, 75.0, length(cameraPosition - vW)); c = mix(c, uFogC, fogk * 0.8);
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
    TINYGEO.set(ball, new T.IcosahedronGeometry(1, 0)); TINYGEO.set(leaf, new T.IcosahedronGeometry(1, 0));
    trunk.userData.unit = 0.36; TINYGEO.set(trunk, new T.CylinderGeometry(0.1, 0.18, 1, 3, 1, true));   // ก้านดอกไม้: 3 ด้าน ไม่มีฝา (จาก 28 → 6 สามเหลี่ยม) · unit = ความกว้างจริงของลำต้นที่สเกล 1
    const leafBack = new T.IcosahedronGeometry(1, 1);
    /* ---------- v1.43.0 (แพตช์เดิม) ต้นไม้แบบภาพสีน้ำ (painterly) — วิธีเดียวกับฉากต้นไม้สีน้ำใน Unreal ที่ผู้เล่นส่งมา
       1) ใบไม้เป็น "กลุ่มใบ" หลายสิบกลุ่มต่อต้น · แต่ละกลุ่มใช้สีเรียบ 1 สี (ไม่มีไล่สีในใบ) จากชุด 3 สี (สว่าง/กลาง/เข้ม) + สีเข้มสุดสำหรับต้นที่อยู่ใกล้
          เลือกสีจากทั้งต้น: ทิศแสง (แสงหลักจากดวงจันทร์ + แสงฟ้าด้านบน) · ความลึกในพุ่ม (กลุ่มที่จมอยู่ข้างใน/ด้านล่าง = เข้ม) — เหมือนจิตรกรลงก้อนสีสว่าง-กลาง-มืดก่อนเก็บรายละเอียด
          normal ของทุกใบในกลุ่ม = ทิศของกลุ่ม → แสงตามเวลา (กลางวัน/กลางคืน) ยังมีผล แต่สีในกลุ่มเรียบเท่ากันทั้งกลุ่ม
       2) ใกล้ (≤ LOD_NEAR): ใบแยกเป็นชิ้นจริง (ใบรูปข้าวหลามตัด/ใบสนเรียว) · ไกล: แผ่นการ์ดกลุ่มใบ (ภาพเงาใบ alpha) ที่หันหากล้องเสมอ (ไม่เห็นสันแผ่น) + ก้อนพื้นหลังสีเข้มเรียบอุดช่องว่าง
       3) ลม: ใบใกล้โยกทั้งกลุ่ม (ตามจุดยึดกลุ่ม) · การ์ดไกลใช้ UV เลื่อนไปมา (ใบในภาพไหว แต่แผ่นไม่ขยับ)
       4) เงา: ทอดจากชุดก้อนพุ่มที่มองไม่เห็นแยกต่างหาก (ไม่วาดสี) → ใบไหวได้โดยเงาไม่สั่นตาม */
    const FOL = (() => {
      const LDIR = new T.Vector3(0.3, 1.0, 0.2).normalize();   // แสงจากฟ้าด้านบน (เยื้องขวา-หน้าเล็กน้อย = ด้านที่ผู้เล่นมอง) → ยอดพุ่มสว่าง ใต้พุ่มเข้ม
      const cells = new Map();
      const buf = () => ({ p: [], n: [], c: [], a: [], o: [], u: [] });
      const FCELL = 10; const cellOf = (x, z) => { const k = `${Math.floor(x / FCELL)},${Math.floor(z / FCELL)}`; if (!cells.has(k)) cells.set(k, { near: buf(), card: buf(), cardP: buf(), back: [], shadow: [] }); return cells.get(k); };
      const V3 = (x, y, z) => new T.Vector3(x, y, z);
      let seed = 1; const R = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
      const _t = V3(0, 0, 0); const _b = V3(0, 0, 0); const _ax = V3(0, 0, 0); const _sd = V3(0, 0, 0);
      function basis(n) { _t.set(0, 1, 0); if (Math.abs(n.y) > 0.9) _t.set(1, 0, 0); _t.cross(n).normalize(); _b.copy(n).cross(_t).normalize(); }
      /** ใบ 1 ใบ — หน้าใบหันออกนอกพุ่ม (วาดหน้าเดียว: ด้านหลังอยู่ในพุ่มซึ่งมองไม่เห็นอยู่แล้ว) */
      function leaf(B, c, n, col, anc, L, W, droop = 0, nl = n) {
        basis(n); const th = R() * Math.PI * 2;
        _ax.copy(_t).multiplyScalar(Math.cos(th)).addScaledVector(_b, Math.sin(th));
        if (droop) { _ax.addScaledVector(n, -droop * 0.3).y -= droop; _ax.normalize(); }
        _sd.copy(n).cross(_ax).normalize();
        const tilt = (R() - 0.5) * 0.5;
        const P0 = c.clone().addScaledVector(_ax, -L / 2); const P2 = c.clone().addScaledVector(_ax, L / 2).addScaledVector(n, tilt * L * 0.3);
        let tris;
        if (droop) {   // ใบสน: เรียวแบบข้าวหลามตัด
          const P1 = c.clone().addScaledVector(_sd, -W / 2).addScaledVector(_ax, -L * 0.08); const P3 = c.clone().addScaledVector(_sd, W / 2).addScaledVector(_ax, -L * 0.08);
          tris = [[P0, P1, P2], [P0, P2, P3]];
        } else {   // ใบกว้าง: ขอบมน 6 จุด (ปลายแหลม โคนมน)
          const at = (u, v) => c.clone().addScaledVector(_ax, u * L / 2).addScaledVector(_sd, v * W / 2);
          const A1 = at(-0.45, -0.78); const A2 = at(0.3, -0.9); const B1 = at(-0.45, 0.78); const B2 = at(0.3, 0.9);
          tris = [[P0, A1, B1], [A1, A2, B2], [A1, B2, B1], [A2, P2, B2]];
        }
        for (const [a, b, d] of tris) {
          for (const v of [a, b, d]) { B.p.push(v.x, v.y, v.z); B.n.push(nl.x, nl.y, nl.z); B.c.push(col.r, col.g, col.b); B.a.push(anc.x, anc.y, anc.z); }
        }
      }
      /** แผ่นการ์ดกลุ่มใบ (หันหากล้องใน shader) */
      function card(B, c, n, col, size) {
        const r = R() * Math.PI * 2; const cs = Math.cos(r) * size; const sn = Math.sin(r) * size;
        const C = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
        for (const k of [0, 1, 2, 0, 2, 3]) {
          const [u, v] = C[k];
          B.p.push(c.x, c.y, c.z); B.n.push(n.x, n.y, n.z); B.c.push(col.r, col.g, col.b); B.a.push(c.x, c.y, c.z);
          B.o.push(u * cs - v * sn, u * sn + v * cs); B.u.push((u + 1) / 2, (v + 1) / 2);
        }
      }
      /** เลือกสีของกลุ่มจากทั้งต้น: ทิศแสง + ความสูงในพุ่ม + ความลึก (ใกล้แกน = เข้ม) */
      function tone(n, p, cen, R0) {
        const d = p.distanceTo(cen) / R0;
        return n.dot(LDIR) * 0.62 + ((p.y - cen.y) / R0) * 0.3 - (1 - Math.min(1, d)) * 0.55 + (R() - 0.5) * 0.22;
      }
      const pick = (s, pal, near) => (s > 0.3 ? pal[0] : s > -0.12 ? pal[1] : (near && s < -0.5 ? pal[3] : pal[2]));
      /** พุ่มกลม: masses = [[ox,oy,oz,r]] (หน่วยสเกลแล้ว) */
      function crown(x, z, masses, pal, { leafL = 0.5, leafW = 0.3, per = 8, rc = 0.26, cardK = 1.6, dens = 12, minY = 0.6 } = {}) {
        seed = Math.abs(Math.round(x * 1000 + z * 7919)) % 2147483646 + 1;
        const C = cellOf(x, z); const P = pal.map((h) => new T.Color(h));
        let cx = 0; let cy = 0; let cz = 0; let w = 0;
        for (const [ox, oy, oz, r] of masses) { cx += ox * r; cy += oy * r; cz += oz * r; w += r; }
        const cen = V3(x + cx / w, cy / w, z + cz / w); let R0 = 0;
        for (const [ox, oy, oz, r] of masses) R0 = Math.max(R0, Math.hypot(x + ox - cen.x, oy - cen.y, z + oz - cen.z) + r);
        masses.forEach(([ox, oy, oz, r], mi) => {
          const mc = V3(x + ox, oy, z + oz);
          const N = Math.max(4, Math.round(dens * r * r));
          for (let i = 0; i < N; i += 1) {   // จุดบนผิวก้อน (fibonacci) — ข้ามจุดที่จมอยู่ในก้อนอื่น
            const yy = 1 - ((i + 0.5) / N) * 2; const rr = Math.sqrt(1 - yy * yy); const ph = i * 2.39996 + mi;
            const dir = V3(Math.cos(ph) * rr, yy * 0.9, Math.sin(ph) * rr).normalize();
            const p = mc.clone().addScaledVector(dir, r * 0.92);
            if (masses.some(([qx, qy, qz, q], k) => k !== mi && Math.hypot(x + qx - p.x, qy - p.y, z + qz - p.z) < q * 0.82)) continue;
            if (p.y < minY) continue;
            const n = dir.clone().multiplyScalar(0.6).addScaledVector(p.clone().sub(cen).normalize(), 0.4).normalize();
            const s = tone(n, p, cen, R0);
            const colN = P[pick(s, [0, 1, 2, 3], true)]; const colF = P[pick(s, [0, 1, 2, 2], false)];
            const anc = p.clone(); const nl = n.clone().add(V3(0, 0.9, 0)).normalize();   // normal สำหรับแสง (เอียงขึ้นฟ้า) — ทั้งกลุ่มใช้ค่าเดียว = สีเรียบ
            for (let k = 0; k < per; k += 1) {
              basis(n); const a0 = R() * Math.PI * 2; const d0 = Math.sqrt(R()) * rc;
              const q = p.clone().addScaledVector(_t, Math.cos(a0) * d0).addScaledVector(_b, Math.sin(a0) * d0).addScaledVector(n, (R() - 0.3) * rc * 0.5);
              const ln = n.clone().add(V3((R() - 0.5) * 0.7, (R() - 0.5) * 0.7, (R() - 0.5) * 0.7)).normalize();
              leaf(C.near, q, ln, colN, anc, leafL * (0.8 + R() * 0.4), leafW * (0.8 + R() * 0.4), 0, nl);
            }
            card(C.card, p, nl, colF, rc * cardK);
          }
          // ก้อนพื้นหลังสีเข้มเรียบ (อุดช่องระหว่างใบ) + ก้อนทอดเงา (มองไม่เห็น)
          add(leafBack, P[3].getStyle(), mc.x, mc.y, mc.z, { sx: r * 0.72, sy: r * 0.66, sz: r * 0.72, to: C.back, shade: 0 });
          add(leafBack, '#000', mc.x, mc.y, mc.z, { sx: r * 0.95, sy: r * 0.86, sz: r * 0.95, to: C.shadow, shade: 0 });
        });
        return C;
      }
      /** สน: ชั้นใบ [[r, y, h]] → กลุ่มใบสนเรียวรอบขอบชั้น (ห้อยลง) */
      function pineCrown(x, z, tiers, pal) {
        seed = Math.abs(Math.round(x * 1000 + z * 7919)) % 2147483646 + 1;
        const C = cellOf(x, z); const P = pal.map((h) => new T.Color(h));
        const top = tiers[tiers.length - 1]; const bot = tiers[0];
        const cen = V3(x, (bot[1] + top[1]) / 2, z); const R0 = (top[1] + top[2] / 2 - (bot[1] - bot[2] / 2)) / 2 + 0.3;
        tiers.forEach(([r, y, h]) => {
          const y0 = y - h / 2;
          for (const t of [0.12, 0.42, 0.72]) {
            const rad = r * (1 - t) * 1.02; const yy = y0 + h * t; const N = Math.max(4, Math.round((Math.PI * 2 * rad) / 0.34));
            for (let i = 0; i < N; i += 1) {
              const a = (i / N) * Math.PI * 2 + t * 3 + y;
              const dir = V3(Math.cos(a), 0, Math.sin(a));
              const p = V3(x + dir.x * rad, yy, z + dir.z * rad);
              const n = dir.clone().multiplyScalar(Math.cos(Math.atan2(r, h))).add(V3(0, Math.sin(Math.atan2(r, h)), 0)).normalize();
              const s = tone(n, p, cen, R0) + (t - 0.4) * 0.3;
              const colN = P[pick(s, [0, 1, 2, 3], true)]; const colF = P[pick(s, [0, 1, 2, 2], false)]; const nl = n.clone().add(V3(0, 0.9, 0)).normalize();
              for (let k = 0; k < 7; k += 1) {
                const q = p.clone().add(V3((R() - 0.5) * 0.22, (R() - 0.5) * 0.12, (R() - 0.5) * 0.22));
                const ln = n.clone().add(V3((R() - 0.5) * 0.5, (R() - 0.5) * 0.3, (R() - 0.5) * 0.5)).normalize();
                leaf(C.near, q, ln, colN, p, 0.34 + R() * 0.12, 0.07, 0.35, nl);
              }
              card(C.cardP, p, nl, colF, 0.3);
            }
          }
          add(pine, P[3].getStyle(), x, y, z, { sx: r * 0.9, sy: h * 0.96, sz: r * 0.9, to: C.back, shade: 0 });
          add(pine, '#000', x, y, z, { sx: r, sy: h, sz: r, to: C.shadow, shade: 0 });
        });
        return C;
      }
      /** ภาพเงากลุ่มใบ (สีขาว + alpha) สำหรับการ์ด — วาดครั้งเดียว */
      function tex(kind) {
        const cv = document.createElement('canvas'); cv.width = 128; cv.height = 128; const g = cv.getContext('2d');
        g.fillStyle = '#fff'; let s0 = kind === 'pine' ? 7 : 3; const r2 = () => { s0 = (s0 * 16807) % 2147483647; return (s0 - 1) / 2147483646; };
        if (kind === 'pine') {
          for (let i = 0; i < 26; i += 1) { const a = r2() * Math.PI * 2; const d = r2() * 38; const x = 64 + Math.cos(a) * d; const y = 60 + Math.sin(a) * d * 0.7; g.save(); g.translate(x, y); g.rotate(Math.PI / 2 + (r2() - 0.5) * 1.2); g.beginPath(); g.moveTo(0, -26); g.lineTo(4, 0); g.lineTo(0, 26); g.lineTo(-4, 0); g.closePath(); g.fill(); g.restore(); }
        } else {
          for (let i = 0; i < 16; i += 1) { const a = r2() * Math.PI * 2; const d = Math.sqrt(r2()) * 36; const x = 64 + Math.cos(a) * d; const y = 64 + Math.sin(a) * d; g.save(); g.translate(x, y); g.rotate(r2() * Math.PI); g.beginPath(); g.moveTo(0, -20); g.quadraticCurveTo(13, -4, 0, 20); g.quadraticCurveTo(-13, -4, 0, -20); g.fill(); g.restore(); }
        }
        const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace || t.colorSpace; t.anisotropy = 2; return t;
      }
      const WIND = (pos) => `float hw = clamp((${pos}.y - 1.0) / 3.5, 0.0, 1.0); hw *= hw;
          float gust = sin(uT * 0.90 + ${pos}.x * 0.35 + ${pos}.z * 0.22) + 0.45 * sin(uT * 2.07 + ${pos}.x * 1.3 - ${pos}.z * 0.9);`;
      function nearMat() {
        const m = new T.MeshLambertMaterial({ vertexColors: true });
        m.onBeforeCompile = (sh) => {
          sh.uniforms.uT = time;
          sh.vertexShader = 'uniform float uT; attribute vec3 aAnc;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
            ${WIND('aAnc')}
            float fl = sin(uT * 3.1 + aAnc.x * 5.0 + aAnc.z * 4.0 + position.y * 9.0) * 0.012;
            transformed.x += gust * 0.07 * hw + fl; transformed.z += gust * 0.032 * hw; transformed.y += fl * 0.6;`);
        };
        return m;
      }
      function cardMat(map) {
        const m = new T.MeshLambertMaterial({ vertexColors: true, map, alphaTest: 0.5 });
        m.onBeforeCompile = (sh) => {
          sh.uniforms.uT = time;
          sh.vertexShader = 'uniform float uT; attribute vec2 aOff;\n' + sh.vertexShader
            .replace('#include <uv_vertex>', `#include <uv_vertex>
              #ifdef USE_MAP
              vMapUv += vec2(sin(uT * 1.7 + position.x * 2.1 + position.z * 1.3), cos(uT * 1.3 + position.z * 2.3)) * 0.035;
              #endif`)
            .replace('#include <project_vertex>', `${WIND('position')}
              vec3 cw = transformed + vec3(gust * 0.07 * hw, 0.0, gust * 0.032 * hw);
              vec4 mvPosition = modelViewMatrix * vec4(cw, 1.0); mvPosition.xy += aOff;
              gl_Position = projectionMatrix * mvPosition;`);
        };
        return m;
      }
      function geo(B, card) {
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.Float32BufferAttribute(B.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(B.n, 3));
        g.setAttribute('color', new T.Float32BufferAttribute(B.c, 3));
        if (card) { g.setAttribute('aOff', new T.Float32BufferAttribute(B.o, 2)); g.setAttribute('uv', new T.Float32BufferAttribute(B.u, 2)); } else g.setAttribute('aAnc', new T.Float32BufferAttribute(B.a, 3));
        g.computeBoundingSphere(); if (card) g.boundingSphere.radius += 0.6;
        return g;
      }
      /** สร้าง mesh ทั้งหมด: ใกล้ = ใบจริง · ไกล = การ์ด · ก้อนพื้นหลังทั้งสองระยะ · เงาจากก้อนที่มองไม่เห็น */
      // ระยะใช้ใบจริง: จอสัมผัส/เครื่องเล็ก 14 ม. · คอม 22 ม. (ไกลกว่านั้นใช้การ์ด — สามเหลี่ยมน้อยกว่า ~10 เท่า)
      const FNEAR = (lowEnd || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches)) ? 14 : 22;
      function build() {
        const mN = nearMat(); const mC = cardMat(tex('leaf')); const mP = cardMat(tex('pine'));
        const mB = windy(new T.MeshLambertMaterial({ vertexColors: true }), { from: 1.0, span: 3.5, amp: 0.07, freq: 0.9 });
        const mS = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
        const out = new T.Group(); let tris = 0;
        for (const C of cells.values()) {
          if (!C.near.p.length) continue;
          const gn = geo(C.near, false); const near = new T.Mesh(gn, mN); near.receiveShadow = true; out.add(near); tris += C.near.p.length / 9;
          const bs = gn.boundingSphere.clone();
          regChunk(near, FNEAR, 0, null, bs);
          for (const [B, m] of [[C.card, mC], [C.cardP, mP]]) {
            if (!B.p.length) continue;
            const far = new T.Mesh(geo(B, true), m); far.frustumCulled = true; out.add(far); regChunk(far, FAR_STATIC, FNEAR, null, bs);
          }
          for (const g of C.back) { const nn = g.attributes.normal; for (let i = 0; i < nn.count; i += 1) nn.setXYZ(i, 0, 1, 0); }   // ก้อนพื้นหลังสีเรียบ (ไม่เห็นเหลี่ยม)
          if (C.back.length) { const bk = merged(C.back, mB); bk.castShadow = false; out.add(bk); regChunk(bk, FAR_STATIC); }
          if (C.shadow.length) { const sd = merged(C.shadow, mS); sd.receiveShadow = false; sd.castShadow = true; out.add(sd); regChunk(sd, FAR_STATIC); }
        }
        out.userData.tris = tris;
        return out;
      }
      return { crown, pineCrown, build, cells };
    })();
    const PAL_ROUND = [['#B5CF74', '#76A65A', '#41704A', '#2B4F38'], ['#C2D27C', '#86AC5C', '#4E7B48', '#33573A'], ['#A3C98C', '#62996F', '#356650', '#24473A']];
    const PAL_PINE = ['#7FA86C', '#4A805A', '#2C5843', '#1D3D30'];
    function roundTree(x, z, s) {
      solids.push({ x, z, r: 0.45 * s }); occ.push({ x, z, r: 1.0 * s, h: 3.6 * s });
      add(trunk, '#5A4030', x, 0.75 * s, z, { sy: 1.5 * s, sx: s, sz: s, to: treeParts });
      add(trunk, '#5A4030', x + 0.22 * s, 1.35 * s, z, { sx: 0.5 * s, sy: 0.8 * s, sz: 0.5 * s, rx: 0, ry: 0.5, to: treeParts });
      const blobs = [[0, 2.0, 0, 1.05], [-0.55, 1.75, 0.25, 0.78], [0.55, 1.8, -0.2, 0.8], [0.1, 2.55, 0.1, 0.72], [-0.2, 2.2, -0.5, 0.7], [0.35, 2.25, 0.5, 0.66]];
      FOL.crown(x, z, blobs.map(([bx, by, bz, r]) => [bx * s, by * s, bz * s, r * s]), PAL_ROUND[(((Math.round(x * 3)) % 3) + 3) % 3], { rc: 0.26 * s, leafL: 0.5 * s, leafW: 0.28 * s });   // v1.43.0 ใบแบบภาพสีน้ำ
    }
    function pineTree(x, z, s) {
      solids.push({ x, z, r: 0.45 * s }); occ.push({ x, z, r: 0.95 * s, h: 3.5 * s });
      add(trunk, '#4A3324', x, 0.45 * s, z, { sy: 0.9 * s, sx: s, sz: s, to: treeParts });
      FOL.pineCrown(x, z, [[1.05, 1.15, 1.25], [0.86, 1.85, 1.1], [0.66, 2.5, 0.95], [0.44, 3.05, 0.8]].map(([r, y, h]) => [r * s, y * s, h * s]), PAL_PINE);   // v1.43.0 ใบสนแบบภาพสีน้ำ
    }
    // แนวต้นไม้ริมทะเลสาบ (เว้นช่องตรงท่าตกปลา → มองเห็นน้ำ)
    const SPOT_X = [-21, -14, -6.5, -1, 1.5, 4.2, 11, 15, 30.8];   // 1.5 = สะพานปล่อยโคม · 30.8 = ลำธารจากน้ำตก (v1.42.0) · −21 = ลานหินปาหินแฉลบ (v1.42.0 แพตช์เดิม — เห็นหินแฉลบ)
    for (let i = 0; i < 52; i += 1) {
      const x = -46 + i * 1.55 + rnd(i) * 0.9; const z = -4.7 - rnd(i + 5) * 2.4; if (x > 33.8) continue;   // ช่วงหน้าผาน้ำตก
      if (SPOT_X.some((sx) => Math.abs(sx - x) < 2.3)) continue;
      (i % 3 ? roundTree : pineTree)(x, z, 0.95 + rnd(i + 9) * 0.6);
    }
    // ป่ารอบแมป (นอกพื้นที่เดิน) — ด้านข้างบนเนิน · ด้านหลังไกลพ้นระยะกล้อง
    for (let i = 0; i < 44; i += 1) { const side = i % 2 ? 1 : -1; const x = side * (43 + rnd(i) * 7); const z = -4 + rnd(i + 3) * 24; (i % 3 ? pineTree : roundTree)(x, z + 0, 1 + rnd(i + 1) * 0.7); }
    for (let i = 0; i < 48; i += 1) { const x = -48 + i * 2 + rnd(i + 40) * 1.2; const z = 30 + rnd(i + 41) * 5; (i % 2 ? pineTree : roundTree)(x, z, 1.1 + rnd(i + 42) * 0.6); }
    // ในพื้นที่เดินไม่มีต้นไม้สูง (กล้องหมุนได้รอบตัว — ต้นไม้จะบังตัวละคร) · มีแค่พุ่มเตี้ย ดอกไม้ โคมไฟ ม้านั่ง
    // พุ่มไม้เตี้ยริมทาง
    for (let i = 0; i < 150; i += 1) {
      const x = -40 + rnd(i + 301) * 80; const z = -3.6 + rnd(i + 307) * 20.5; if (parkClear(x, z, 0.8)) continue;
      if (nearPath(x, z, 1.4) || kept(x, z, 0.5) || (Math.abs(x) < 9 && z > -3 && z < 4 && rnd(i + 5) > 0.35)) continue;
      FOL.crown(x, z, [[0, 0.34, 0, 0.5], [0.22, 0.3, 0.12, 0.34], [-0.2, 0.28, -0.1, 0.32]], PAL_ROUND[i % 3], { rc: 0.13, leafL: 0.22, leafW: 0.12, per: 7, dens: 24, minY: 0.12, cardK: 1.7 });   // v1.43.0 พุ่มไม้ใบแบบภาพสีน้ำ
      solids.push({ x, z, r: 0.36 }); occ.push({ x, z, r: 0.42, h: 0.75 });   // พุ่มไม้ = เดินทะลุไม่ได้
    }
    function bench(x, z, ry) {
      for (const k of [-0.16, 0, 0.16]) add(box, '#94673F', x + Math.sin(ry) * k, 0.46, z + Math.cos(ry) * k, { sx: 1.5, sy: 0.05, sz: 0.13, ry, shade: 0.2 });
      for (const k of [0.6, 0.72]) add(box, '#A0724A', x - Math.sin(ry) * 0.24, k, z - Math.cos(ry) * 0.24, { sx: 1.5, sy: 0.08, sz: 0.05, ry, shade: 0.2 });
      for (const k of [-0.62, 0.62]) { add(box, '#2E2A28', x + Math.cos(ry) * k, 0.24, z - Math.sin(ry) * k, { sx: 0.06, sy: 0.48, sz: 0.46, ry }); add(box, '#2E2A28', x + Math.cos(ry) * k - Math.sin(ry) * 0.24, 0.55, z - Math.sin(ry) * k - Math.cos(ry) * 0.24, { sx: 0.06, sy: 0.5, sz: 0.06, ry }); }
    }
    const lanterns = [[470, 560], [1110, 600], [820, 820], [180, 800], [1450, 520], [-300, 720], [-760, 1040], [2050, 720], [2300, 1240], [300, 1180], [1550, 1160], [880, 1400], [-100, 1410], [-1300, 900], [-1150, 1560], [2850, 900], [2700, 1580], [300, 1600], [1500, 1650], [-2050, 760], [-2800, 1450], [-3300, 820], [3250, 900], [3900, 1520], [4350, 1120]]   /* v1.41.5 (แพตช์เดิม) โคมมุมสวนผักขยับออกนอกรั้ว */.map(([x, y]) => [toX(x), toZ(y)]);
    for (const [x, z] of lanterns) {
      solids.push({ x, z, r: 0.2 });   // เสาโคมไฟ (เสาบาง ไม่นับว่าบังกล้อง — ไม่งั้นกล้องพุ่งเข้าหน้าตัวละคร)
      // เสาโคมสูง ~3.0 (ตัวละครสูง ~1.8 — เดิม 1.86 เท่าคน) · โคมอยู่ใต้หมวก
      add(trunk, '#24221F', x, 1.4, z, { sx: 0.32, sy: 2.8, sz: 0.32 }); add(box, '#24221F', x, 0.08, z, { sx: 0.34, sy: 0.16, sz: 0.34 });
      add(box, '#2E2A26', x, 2.92, z, { sx: 0.4, sy: 0.05, sz: 0.4 }); add(pine, '#2E2A26', x, 3.02, z, { sx: 0.34, sy: 0.16, sz: 0.34 });
    }
    // ดอกไม้ป่า (มีก้าน) เป็นกลุ่ม ๆ
    for (let i = 0; i < 380; i += 1) {
      const cx = -40 + rnd(i + 11) * 80; const cz = -3.4 + rnd(i + 17) * 20.5; if (parkClear(cx, cz, 0.4)) continue;
      if (nearPath(cx, cz, 0.9) || kept(cx, cz, 0.3)) continue;
      const col = ['#F7D5E6', '#FFF1A6', '#D8E9FF', '#FFC3A6', '#E6CCFF'][i % 5];
      for (let k = 0; k < 3; k += 1) { const x = cx + (rnd(i * 7 + k) - 0.5) * 0.5; const z = cz + (rnd(i * 11 + k) - 0.5) * 0.5; add(trunk, '#4C7A40', x, 0.09, z, { sx: 0.08, sy: 0.18, sz: 0.08 }); add(ball, col, x, 0.19, z, { sx: 0.045, sy: 0.035, sz: 0.045 }); }
    }
    scene.add(mergedChunks(parts, new T.MeshLambertMaterial({ vertexColors: true })));
    scene.add(mergedChunks(treeParts, windy(new T.MeshLambertMaterial({ vertexColors: true }), { from: 1.0, span: 3.5, amp: 0.07, freq: 0.9 })));
    { const fg = FOL.build(); scene.add(fg); window.__eqFol = fg.userData.tris; }   // v1.43.0 ใบไม้แบบภาพสีน้ำ (ใกล้/ไกล/พื้นหลัง/เงา)

    /* ---------- ทุ่งหญ้า: ใบหญ้าแยกใบ (instance) โยกตามลม · ไม่ขึ้นบนทางเดิน ---------- */
    {
      const blade = new T.BufferGeometry();
      const bp = [-0.03, 0, 0, 0.03, 0, 0, -0.022, 0.12, 0.01, 0.022, 0.12, 0.01, -0.012, 0.22, 0.03, 0.012, 0.22, 0.03, 0, 0.3, 0.06];
      const bc = []; [0, 0, 0.45, 0.45, 0.75, 0.75, 1].forEach((t) => { bc.push(0.22 + t * 0.35, 0.38 + t * 0.4, 0.2 + t * 0.18); });
      blade.setAttribute('position', new T.Float32BufferAttribute(bp, 3)); blade.setAttribute('color', new T.Float32BufferAttribute(bc, 3));
      blade.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4, 4, 5, 6]); blade.computeVertexNormals();
      // v1.42.0 (แพตช์เดิม) ใบหญ้าระยะไกล: 3 สามเหลี่ยม (ข้ามข้อกลาง) จุดยอดชุดเดียวกัน ความสูง/ลม/สีเท่าเดิม
      const bladeLo = new T.BufferGeometry(); for (const a of ['position', 'color', 'normal']) bladeLo.setAttribute(a, blade.attributes[a]);
      bladeLo.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 6]);
      const N = lowEnd ? 16000 : 40000;
      const mat = windy(new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }), { amp: 1.6, freq: 1.7, inst: true });
      // v1.42.0 (แพตช์เดิม) หญ้าแยกช่อง (ช่องละ 1 InstancedMesh) → ตัดช่องนอกจอ/ไกลเกิน · ระดับกราฟิกลดจำนวนตามสัดส่วนทุกช่อง
      const cellsG = new Map(); const grass = { setMatrixAt: (k2, mm) => { const x = mm.elements[12]; const z = mm.elements[14]; const key = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`; if (!cellsG.has(key)) cellsG.set(key, []); cellsG.get(key).push({ m: mm.clone(), c: null }); grass._last = cellsG.get(key); }, setColorAt: (k2, cc) => { const L = grass._last; L[L.length - 1].c = cc.clone(); } };
      const m = new T.Matrix4(); const q = new T.Quaternion(); const e = new T.Euler(); const pv = new T.Vector3(); const sv = new T.Vector3(); const c = new T.Color();
      let k = 0;
      for (let i = 0; k < N && i < N * 3; i += 1) {
        const x = -42 + rnd(i * 3 + 1) * 84; const z = -4.1 + rnd(i * 3 + 2) * 22.5;
        if (nearPath(x, z, 0.55 + rnd(i) * 0.15) || kept(x, z) || parkClear(x, z, 0.1)) continue;
        const sc = 0.7 + rnd(i * 5 + 7) * 0.9;
        e.set((rnd(i + 3) - 0.5) * 0.5, rnd(i * 13) * Math.PI * 2, (rnd(i + 9) - 0.5) * 0.5); q.setFromEuler(e);
        m.compose(pv.set(x, 0, z), q, sv.set(sc, sc * (0.8 + rnd(i + 21) * 0.7), sc)); grass.setMatrixAt(k, m);
        c.setRGB(0.85 + rnd(i + 31) * 0.3, 0.85 + rnd(i + 37) * 0.25, 0.8 + rnd(i + 41) * 0.3); grass.setColorAt(k, c);
        k += 1;
      }
      grassMeshes = [];
      for (const L of cellsG.values()) {
        const im = new T.InstancedMesh(blade, mat, L.length); im.receiveShadow = true;
        L.forEach((o, i) => { im.setMatrixAt(i, o.m); im.setColorAt(i, o.c); });
        im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
        scene.add(im); const gm = { mesh: im, max: L.length }; grassMeshes.push(gm);
        // ร่างไกล: ใช้ instanceMatrix/instanceColor ร่วมกับร่างใกล้ (ไม่เปลืองหน่วยความจำเพิ่ม) · สลับตามระยะถึงกึ่งกลางช่อง → ช่องหนึ่งเห็นร่างเดียว
        const lo = new T.InstancedMesh(bladeLo, mat, L.length); lo.instanceMatrix = im.instanceMatrix; lo.instanceColor = im.instanceColor; lo.receiveShadow = true;
        lo.boundingSphere = im.computeBoundingSphere() || im.boundingSphere; scene.add(lo); const gl = { mesh: lo, max: L.length }; grassMeshes.push(gl);
        regChunk(im, GRASS_LOD, 0, gm); regChunk(lo, FAR_GRASS, GRASS_LOD, gl, im.boundingSphere);
      }
      grassMax = k;
    }

    /* ---------- โคมเรือง (หายใจ) + หิ่งห้อย ---------- */
    const glowCv = document.createElement('canvas'); glowCv.width = glowCv.height = 64;
    { const cx = glowCv.getContext('2d'); const gr = cx.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,235,170,1)'); gr.addColorStop(0.25, 'rgba(255,214,122,.75)'); gr.addColorStop(1, 'rgba(255,214,122,0)'); cx.fillStyle = gr; cx.fillRect(0, 0, 64, 64); }
    const glowTex = new T.CanvasTexture(glowCv);
    const floorPools = [];   // v1.43.0 วงแสงบนพื้นในบ้าน/เต็นท์ (กลางคืนชัด · กลางวันจาง)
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
      for (let i = 0; i < n; i += 1) { p[i * 3] = -40 + rnd(i + 3) * 80; p[i * 3 + 1] = 0.3 + rnd(i + 5) * 1.6; p[i * 3 + 2] = -4 + rnd(i + 9) * 21; s[i] = rnd(i + 21); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('seed', new T.BufferAttribute(s, 1));
      scene.add(new T.Points(g, new T.ShaderMaterial({
        transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uT: time, uPR: { value: renderer.getPixelRatio() }, uStar: DAY.uStar },
        vertexShader: 'attribute float seed; uniform float uT; uniform float uPR; uniform float uStar; varying float vA; void main(){ vec3 p = position + vec3(sin(uT*0.4+seed*30.0)*0.6, sin(uT*0.7+seed*17.0)*0.3, cos(uT*0.35+seed*23.0)*0.6);'
          + ' vA = min(1.0, uStar * 1.25) * (0.3 + 0.7*pow(0.5+0.5*sin(uT*2.0+seed*50.0), 3.0)); vec4 mv = modelViewMatrix*vec4(p,1.0); gl_PointSize = (40.0*uPR)/(-mv.z); gl_Position = projectionMatrix*mv; }',
        fragmentShader: 'varying float vA; void main(){ float d = length(gl_PointCoord-0.5); gl_FragColor = vec4(1.0,0.95,0.55, vA*smoothstep(0.5,0.0,d)); }',
      })));
    }

    /* ---------- v1.42.0 (แพตช์เดิม) กลางวัน–กลางคืนตามเวลาจริง (ชั่วโมงเวลาไทย 0–24 จาก calm.js · นาฬิกาเซิร์ฟเวอร์) ----------
       keyframe: กลางคืน → รุ่งสาง 6:00 → กลางวัน 8:00–16:00 → พลบค่ำ 18:00 (ฉากเดิม) → กลางคืน 19:30 · ไล่ค่าระหว่างกันแบบนุ่ม */
    const KF = (o) => ({ ...o, top: new T.Color(...o.top), mid: new T.Color(...o.mid), low: new T.Color(...o.low), sunC: new T.Color(...o.sunC), deep: new T.Color(...o.deep), cl1: new T.Color(...o.cl1), cl2: new T.Color(...o.cl2),
      fog: new T.Color(o.fog), hs: new T.Color(o.hs), hg: new T.Color(o.hg), dc: new T.Color(o.dc), fc: new T.Color(o.fc), bg: new T.Color(o.bg) });
    const NIGHT = KF({ top: [0.025, 0.035, 0.11], mid: [0.06, 0.08, 0.2], low: [0.14, 0.15, 0.32], sunC: [0.55, 0.6, 0.8], deep: [0.04, 0.07, 0.15], cl1: [0.1, 0.11, 0.22], cl2: [0.18, 0.18, 0.34],
      fog: '#252A52', hs: '#7484C8', hg: '#1C2C24', hi: 0.8, dc: '#C4D2FF', di: 0.85, fc: '#6E7BC0', fi: 0.18, bg: '#0D1230', star: 1, moon: 1, sun: 0, sunDir: 0, lamp: 1, exp: 1.0 });
    const DAWN = KF({ top: [0.2, 0.3, 0.6], mid: [0.6, 0.55, 0.72], low: [1.0, 0.7, 0.52], sunC: [1.0, 0.85, 0.65], deep: [0.12, 0.18, 0.3], cl1: [0.62, 0.55, 0.7], cl2: [1.0, 0.78, 0.66],
      fog: '#B49CAE', hs: '#CACBF0', hg: '#3E5A3A', hi: 1.0, dc: '#FFD4AC', di: 1.3, fc: '#FFB48A', fi: 0.4, bg: '#5A5C8E', star: 0.12, moon: 0.15, sun: 0.85, sunDir: 1, lamp: 0.25, exp: 1.02 });
    const NOON = KF({ top: [0.2, 0.46, 0.86], mid: [0.48, 0.7, 0.95], low: [0.8, 0.89, 0.98], sunC: [1.0, 0.96, 0.86], deep: [0.1, 0.3, 0.44], cl1: [0.78, 0.82, 0.9], cl2: [1.0, 1.0, 1.0],
      fog: '#A8C4E4', hs: '#DCEAFF', hg: '#4E6E3A', hi: 1.3, dc: '#FFF6E6', di: 2.0, fc: '#FFE2C8', fi: 0.45, bg: '#7FA8DE', star: 0, moon: 0, sun: 1, sunDir: 1, lamp: 0, exp: 1.0 });
    const DUSK = KF({ top: [0.07, 0.09, 0.24], mid: [0.3, 0.26, 0.5], low: [0.96, 0.58, 0.46], sunC: [1.0, 0.92, 0.75], deep: [0.1, 0.16, 0.28], cl1: [0.42, 0.36, 0.58], cl2: [0.98, 0.7, 0.6],
      fog: '#7A6A9A', hs: '#B9C8FF', hg: '#3E5A3A', hi: 1.15, dc: '#FFE9C4', di: 1.5, fc: '#FFB48A', fi: 0.55, bg: '#2A3466', star: 0.8, moon: 1, sun: 0, sunDir: 0, lamp: 1, exp: 1.05 });
    const KEYS = [[0, NIGHT], [4.5, NIGHT], [6, DAWN], [8, NOON], [16, NOON], [18, DUSK], [19.5, NIGHT], [24, NIGHT]];
    const dayK = { lamp: 1, hour: 18, phase: 'dusk' };
    const _sd = new T.Vector3();
    /** ตั้งเวลาของฉาก (ชั่วโมงเวลาไทย เป็นทศนิยม) */
    function setDayTime(hour) {
      const h = ((Number(hour) % 24) + 24) % 24;
      let i = 0; while (i < KEYS.length - 2 && h >= KEYS[i + 1][0]) i += 1;
      const [h0, A] = KEYS[i]; const [h1, B] = KEYS[i + 1];
      const k = h1 > h0 ? (h - h0) / (h1 - h0) : 0; const t = k * k * (3 - 2 * k);
      const L = (a, b) => a + (b - a) * t;
      DAY.uTop.value.copy(A.top).lerp(B.top, t); DAY.uMid.value.copy(A.mid).lerp(B.mid, t); DAY.uLow.value.copy(A.low).lerp(B.low, t);
      DAY.uSunC.value.copy(A.sunC).lerp(B.sunC, t); DAY.uDeep.value.copy(A.deep).lerp(B.deep, t); DAY.uCl1.value.copy(A.cl1).lerp(B.cl1, t); DAY.uCl2.value.copy(A.cl2).lerp(B.cl2, t);
      DAY.uFogC.value.copy(A.fog).lerp(B.fog, t); scene.fog.color.copy(DAY.uFogC.value); scene.background.copy(A.bg).lerp(B.bg, t);
      DAY.uStar.value = L(A.star, B.star);
      DAY.uSun.value.copy(_sd.copy(MOON_DIR).lerp(SUN_DIR, L(A.sunDir, B.sunDir)).normalize());
      hemi.color.copy(A.hs).lerp(B.hs, t); hemi.groundColor.copy(A.hg).lerp(B.hg, t); hemi.intensity = L(A.hi, B.hi);
      moonLight.color.copy(A.dc).lerp(B.dc, t); moonLight.intensity = L(A.di, B.di); fill.color.copy(A.fc).lerp(B.fc, t); fill.intensity = L(A.fi, B.fi);
      renderer.toneMappingExposure = L(A.exp, B.exp);
      if (sky.userData.moon) sky.userData.moon.material.opacity = L(A.moon, B.moon), sky.userData.moon.visible = L(A.moon, B.moon) > 0.02;
      if (sky.userData.sun) { const v = L(A.sun, B.sun); sky.userData.sun.material.opacity = v; sky.userData.sun.visible = v > 0.02; }
      dayK.lamp = L(A.lamp, B.lamp); dayK.hour = h;
      dayK.phase = h >= 4.5 && h < 7 ? 'dawn' : h >= 7 && h < 17 ? 'day' : h >= 17 && h < 19.5 ? 'dusk' : 'night';
      for (const pl of lampLights) pl.intensity = 1.3 * dayK.lamp;
      return dayK.phase;
    }

    /* ---------- v1.42.0 (แพตช์เดิม) โคมลอย: ร้านโคม (เปิด–ปิดตามเวลา) + โคมที่ผู้เล่นปล่อย ลอยขึ้นตามเวลาเซิร์ฟเวอร์ (ทุกเครื่องเห็นตรงกัน) ---------- */
    const lanStall = { grp: null, sol: [], open: null };
    /** v1.43.0 (รอบ 8) state: 'open' = เปิดขาย · 'soon' = ตั้งร้านรอ (ป้าย "เปิด 17:00" · โคมยังไม่จุดไฟ) · false = ไม่มีร้าน */
    function setLanternStall(state) {
      const open = Boolean(state);
      if (lanStall.state === state) return; lanStall.state = state; lanStall.open = open;
      if (lanStall.grp) lanStall.grp.visible = open;
      if (lanStall.sign) lanStall.sign.visible = state === 'soon';
      if (lanStall.halo) lanStall.halo.material.opacity = state === 'open' ? 0.6 : 0.12;
      for (const [so, oc] of lanStall.sol) { so.r = open ? 0.5 : 0; oc.r = open ? 0.55 : 0; oc.h = open ? 2.7 : 0; }   // ไม่มีร้าน = เดินผ่านได้ ไม่บังกล้อง
    }
    const skyLanTex = (() => {
      const cv = document.createElement('canvas'); cv.width = 64; cv.height = 96; const x = cv.getContext('2d');
      const g = x.createRadialGradient(32, 70, 4, 32, 52, 44); g.addColorStop(0, 'rgba(255,248,210,1)'); g.addColorStop(0.35, 'rgba(255,196,90,1)'); g.addColorStop(0.8, 'rgba(232,96,40,.95)'); g.addColorStop(1, 'rgba(180,60,30,.9)');
      x.fillStyle = g; x.beginPath(); x.moveTo(14, 18); x.quadraticCurveTo(32, 6, 50, 18); x.lineTo(56, 74); x.quadraticCurveTo(32, 86, 8, 74); x.closePath(); x.fill();
      x.strokeStyle = 'rgba(150,60,20,.35)'; x.lineWidth = 1.5; for (const k of [22, 32, 42]) { x.beginPath(); x.moveTo(k, 12); x.lineTo(k + (k - 32) * 0.3, 80); x.stroke(); }
      x.fillStyle = 'rgba(255,250,220,.95)'; x.beginPath(); x.ellipse(32, 80, 9, 4, 0, 0, Math.PI * 2); x.fill();
      const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; return t;
    })();
    const skyLans = new Map();
    /** เพิ่มโคม { id, at (ms เซิร์ฟเวอร์), seed } ที่จุดปล่อย (X,Z หน่วยฉาก) */
    function addSkyLantern(l, X, Z) {
      if (skyLans.has(l.id)) return;
      const body = new T.Sprite(new T.SpriteMaterial({ map: skyLanTex, transparent: true, depthWrite: false, toneMapped: false, fog: false })); body.scale.set(0.42, 0.63, 1); body.center.set(0.5, 0.1);
      const glow = new T.Sprite(new T.SpriteMaterial({ map: glowTex, blending: T.AdditiveBlending, depthWrite: false, transparent: true, color: '#FFB050', fog: false })); glow.scale.set(1.6, 1.6, 1);
      const g = new T.Group(); g.add(glow); g.add(body); scene.add(g);
      skyLans.set(l.id, { g, body, glow, at: Number(l.at), seed: Number(l.seed) || 0, X, Z, life: 150 });
    }
    /** วางโคมทุกดวงตามเวลาเซิร์ฟเวอร์ปัจจุบัน (ms) · คืนจำนวนดวงบนฟ้า */
    function animSkyLanterns(nowMs) {
      for (const [id, o] of skyLans) {
        const t = (nowMs - o.at) / 1000;
        if (t > o.life || t < -5) { scene.remove(o.g); o.body.material.dispose(); o.glow.material.dispose(); skyLans.delete(id); continue; }
        const tt = Math.max(0, t); const sd = o.seed % 1000 / 1000;
        const rise = Math.min(1, tt / 3);   // 3 วิแรก: ค่อย ๆ ลอยจากมือ
        o.g.position.set(o.X + Math.sin(tt * 0.12 + sd * 6.3) * (0.6 + tt * 0.02) + (sd - 0.5) * tt * 0.06, 1.2 + tt * 0.22 + tt * tt * 0.0009, o.Z - tt * 0.16 * rise);
        const fade = Math.min(1, tt / 1.5) * Math.min(1, (o.life - tt) / 20);
        const fl = 0.85 + Math.sin(tt * 9 + sd * 40) * 0.08 + Math.sin(tt * 23 + sd * 11) * 0.05;
        o.body.material.opacity = fade; o.glow.material.opacity = fade * fl * (0.55 + 0.45 * dayK.lamp);
      }
      return skyLans.size;
    }

    /* ---------- v1.42.0 พลุปีใหม่ (ดูอย่างเดียว) — ตำแหน่งทุกอนุภาคคำนวณใน shader จากเวลาของการแสดง (uFT) ล้วน ๆ
       เวลา uFT มาจากนาฬิกาเซิร์ฟเวอร์ (calm.js) → ทุกคนในห้องเห็นลูกเดียวกันในเวลาเดียวกันโดยไม่ต้องส่งข้อมูลเพิ่ม ---------- */
    const fw = (() => {
      const SLOTS = 9; const PER = 110; const n = SLOTS * PER;
      const pos = new Float32Array(n * 3); const dir = new Float32Array(n * 3); const sl = new Float32Array(n);
      for (let i = 0; i < n; i += 1) {
        const u = rnd(i + 501) * 2 - 1; const a = rnd(i + 907) * Math.PI * 2; const r = Math.sqrt(1 - u * u); const sp = 0.78 + rnd(i + 313) * 0.22;
        dir[i * 3] = Math.cos(a) * r * sp; dir[i * 3 + 1] = u * sp; dir[i * 3 + 2] = Math.sin(a) * r * sp; sl[i] = Math.floor(i / PER);
      }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('dir', new T.BufferAttribute(dir, 3)); g.setAttribute('slot', new T.BufferAttribute(sl, 1));
      const mat = new T.ShaderMaterial({
        transparent: true, depthWrite: false, fog: false, blending: T.AdditiveBlending, uniforms: { uFT: { value: 0 }, uPR: { value: renderer.getPixelRatio() }, uO: { value: new T.Vector3(0, 0, -50) }, uR: { value: new T.Vector3(1, 0, 0) }, uFw: { value: new T.Vector3(0, 0, -1) } },
        vertexShader: 'attribute vec3 dir; attribute float slot; uniform float uFT; uniform float uPR; uniform vec3 uO; uniform vec3 uR; uniform vec3 uFw; varying vec3 vC; varying float vA;'
          + ' float h(float n){ return fract(sin(n)*43758.5453); }'
          + ' void main(){ float per = 5.4; float st = uFT - slot*0.6; float cyc = floor(st/per); float b = st - cyc*per; float sd = slot*13.17 + cyc*7.31;'
          + ' vec3 o = uO + uR*(-30.0 + h(sd)*60.0) + vec3(0.0, 4.0 + h(sd+1.0)*5.0, 0.0) + uFw*(-8.0 + h(sd+2.0)*16.0);'
          + ' float life = 2.6; float k = clamp(b/life, 0.0, 1.0); float R = 6.0 + h(sd+4.0)*4.0;'
          + ' vec3 p = o + dir*R*(1.0 - exp(-3.0*b)) + vec3(0.0, -1.4*b*b, 0.0);'
          + ' float c = floor(h(sd+3.0)*6.0); vec3 col = c < 1.0 ? vec3(1.0,0.42,0.36) : c < 2.0 ? vec3(1.0,0.78,0.3) : c < 3.0 ? vec3(0.45,0.95,0.5) : c < 4.0 ? vec3(0.35,0.85,1.0) : c < 5.0 ? vec3(1.0,0.5,0.75) : vec3(0.75,0.6,1.0);'
          + ' vC = mix(vec3(1.0,0.97,0.88), col, smoothstep(0.0, 0.12, k));'
          + ' vA = (st < 0.0 || b > life) ? 0.0 : pow(1.0 - k, 1.4) * smoothstep(0.0, 0.08, b) * (0.95 + 0.25*sin(b*28.0 + slot*3.0 + dir.x*20.0));'
          + ' vec4 mv = modelViewMatrix*vec4(p,1.0); gl_PointSize = clamp((400.0*uPR)/(-mv.z) * (1.0 - 0.45*k), 1.5, 16.0); gl_Position = projectionMatrix*mv; }',
        fragmentShader: 'varying vec3 vC; varying float vA; void main(){ float d = length(gl_PointCoord-0.5); if (vA <= 0.0) discard; gl_FragColor = vec4(vC, vA*smoothstep(0.5,0.0,d)); }',
      });
      const pts = new T.Points(g, mat); pts.frustumCulled = false; pts.visible = false; pts.renderOrder = -1; scene.add(pts);
      return { pts, mat };
    })();
    /** เปิด/ปิดพลุ · t = วินาทีนับจากเริ่มการแสดง (จากนาฬิกาเซิร์ฟเวอร์) · ลดการเคลื่อนไหว = ไม่แสดงพลุ (แสดงข้อความแทนใน calm.js) */
    // พลุอยู่ "หน้ากล้อง" ของผู้เล่นแต่ละคน (เวลา/ลวดลายเดียวกันทุกคน) · ระหว่างแสดง กล้องค่อย ๆ เงยมองฟ้า — ผู้เล่นหมุน/ก้มกล้องเองเมื่อไรก็เลิกบังคับ · จบแล้วคืนมุมเดิม
    const fwCam = { saved: null, last: null, user: false };
    function setFireworks(on, t = 0) {
      const v = Boolean(on) && !reduce(); fw.pts.visible = v;
      if (v) {
        const u = fw.mat.uniforms; u.uFT.value = t; u.uPR.value = renderer.getPixelRatio();
        let fx = -Math.sin(cam.yaw); let fz = -Math.cos(cam.yaw); let oy = -Math.min(10, Math.max(0, cam.pitch - 0.13) * 34);   // v1.43.0 กล้องก้มมาก → พลุแตกต่ำลงให้ยังอยู่ในจอ
        if ((cam.gazeK || 0) > 0.5) { const mx = 24 - cam.tx; const mz = -74 - cam.tz; const ml = Math.hypot(mx, mz) || 1; fx = mx / ml; fz = mz / ml; oy = 12; }   // v1.43.0 โหมดชมฟ้า (ปุ่ม "ดูพลุ") → พลุอยู่ตรงหน้าทิศที่เงยมอง
        const sk = Math.max(0.45, Math.min(1, camera.aspect / 1.5));   // จอแคบ (มือถือแนวตั้ง) → กระจายพลุแคบลงให้อยู่ในจอ
        u.uFw.value.set(fx, 0, fz); u.uR.value.set(-fz * sk, 0, fx * sk); u.uO.value.set(cam.tx + fx * 52, oy, cam.tz + fz * 52);
        if (fwCam.saved === null) { fwCam.saved = cam.pitch; fwCam.user = false; fwCam.last = cam.pitch; fwCam.t0 = performance.now(); }
        if (performance.now() - fwCam.t0 > 25000) fwCam.user = true;   // v1.43.0 รอบยาว: เงยกล้องให้อัตโนมัติแค่ 25 วิแรก แล้วปล่อยให้ผู้เล่นคุมเอง
        if (!fwCam.user && fwCam.last !== null && Math.abs(cam.pitch - fwCam.last) > 0.002) fwCam.user = true;   // ผู้เล่นขยับกล้องเอง
        if (!fwCam.user) { cam.pitch += (Math.max(cam.PMIN, 0.13) - cam.pitch) * 0.04; fwCam.last = cam.pitch; }
      } else if (fwCam.saved !== null) {
        if (!fwCam.user) cam.pitch = fwCam.saved;
        fwCam.saved = null; fwCam.last = null;
      }
      return v;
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
      const g = new T.Group(); charObjs.add(g);
      const sh = new T.Mesh(shadowGeo, new T.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })); sh.scale.set(0.95, 1, 0.55); sh.position.y = 0.03; g.add(sh);
      if (me) { const ring = new T.Mesh(new T.RingGeometry(0.42, 0.5, 32), meRingMat); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.035; g.add(ring); }
      // toneMapped false: สีตามภาพที่เรนเดอร์จากโมเดลจริง (ไม่ผ่าน tone mapping ซ้ำ)
      const sp = new T.Sprite(new T.SpriteMaterial({ transparent: true, alphaTest: 0.35, depthWrite: true, toneMapped: false, fog: false, color: '#ECE8F6' })); sp.center.set(0.5, 0.04); sp.scale.set(SIZE, SIZE, 1); sp.visible = false; g.add(sp);
      g.userData.sprite = sp;
      // เอฟเฟกต์ที่ใส่อยู่ (v1.41.4): แสงฟุ้งด้านหลังตัว (หายใจ) + อนุภาคด้านหน้า (วนเฟรม) — ไม่อบลงภาพตัวละคร จึงเคลื่อนไหวได้
      const au = new T.Sprite(new T.SpriteMaterial({ transparent: true, depthWrite: false, toneMapped: false, fog: false })); au.center.set(0.5, 0.04); au.visible = false; au.renderOrder = -1; g.add(au);
      const fx = new T.Sprite(new T.SpriteMaterial({ transparent: true, depthWrite: false, toneMapped: false, fog: false })); fx.center.set(0.5, 0.04); fx.visible = false; fx.renderOrder = 2; g.add(fx);
      // v1.42.0 (แพตช์เดิม) เฟรมถัดไปของโมเดลเอฟเฟกต์ (ผสมสองเฟรมให้ลื่น) — อนุภาคเล่นสดแยก (setFxLive)
      const fx2 = new T.Sprite(new T.SpriteMaterial({ transparent: true, depthWrite: false, toneMapped: false, fog: false })); fx2.center.set(0.5, 0.04); fx2.visible = false; fx2.renderOrder = 2; g.add(fx2);
      g.userData.aura = au; g.userData.fx = fx; g.userData.fx2 = fx2;
      scene.add(g); return g;
    }
    /** เอฟเฟกต์: fxUrl = เฟรมอนุภาค (หรือ null) · auraUrl = แสงฟุ้ง · pulse 0..1 · วางตามภาพตัวละคร (ตำแหน่ง/ขนาดเดียวกัน) */
    const _vd = new T.Vector3();
    function setFx(g, fxUrl, auraUrl, pulse = 1, fxUrl2 = null, mix = 0) {
      const sp = g.userData.sprite; const au = g.userData.aura; const fx = g.userData.fx; const fx2 = g.userData.fx2; if (!au) return;
      const on = sp.visible;
      _vd.copy(camera.position).sub(g.position).setY(0).normalize();
      // v1.42.0 (แพตช์เดิม) โมเดลเอฟเฟกต์: เฟรม i (1−mix) ทับเฟรม i+1 (mix) → ภาพเคลื่อนไหวต่อเนื่องตามอัตราเฟรมของจอ ไม่กระตุกทีละเฟรม
      const m2 = fxUrl2 && fxUrl2 !== fxUrl ? mix : 0;
      fx.material.opacity = 1 - m2 * 0.5; fx2.material.opacity = m2;
      for (const [o, url, push] of [[au, auraUrl, -0.06], [fx, fxUrl, 0.06], [fx2, m2 > 0.01 ? fxUrl2 : null, 0.061]]) {
        const t = on && url ? texOf(url) : null;
        if (t && o.material.map !== t) { o.material.map = t; o.material.needsUpdate = true; }
        o.visible = Boolean(on && url && o.material.map);   // เฟรมถัดไปยังโหลดไม่เสร็จ = ค้างเฟรมเดิม (ไม่กะพริบหาย)
        if (!o.visible) continue;
        o.position.copy(sp.position).addScaledVector(_vd, push);   // แสงฟุ้งอยู่หลังตัว · อนุภาคอยู่หน้าตัวเล็กน้อย
        o.scale.copy(sp.scale);
      }
      au.material.opacity = 0.75 + 0.25 * pulse;
    }
    /* ---------- v1.42.0 (แพตช์เดิม) อนุภาคเอฟเฟกต์เล่นสด (หิมะ/ประกาย/หิ่งห้อย/คริสตัล) — shader เดียวกับห้องแต่งตัว (EQAvatar3D.fxLive)
       หน่วยโมเดล 1 ม. = SIZE/1.18 หน่วยฉาก (ภาพตัวละครแบบ 'full' สูง 1.18 ม.) · เท้าอยู่สูงจากจุดยึดภาพ (0.059−0.04)·SIZE
       หมุนตามกล้องเสมอ (ด้านหน้าของตัวละครหันเข้าหากล้องเหมือนภาพ) · ตัวละคร (ภาพที่เขียน depth) บังอนุภาคด้านหลังตามจริง ---------- */
    const FXK = SIZE / 1.18; const FX_FOOT = (0.0593 - 0.04) * SIZE;
    const fxTexCache = {};
    function setFxLive(g, itemId, kit) {
      const cur = g.userData.live;
      if (cur && cur.id === itemId) return Boolean(cur.grp);
      if (cur && cur.grp) { g.remove(cur.grp); cur.mats.forEach((m) => m.dispose()); cur.geos.forEach((x) => x.dispose()); }
      g.userData.live = { id: itemId, grp: null, mats: [], geos: [], t: 2 + Math.random() * 3 };
      const spec = itemId && kit && kit.spec(itemId); if (!spec) return false;
      const L = g.userData.live; const grp = new T.Group(); grp.scale.setScalar(FXK);
      const tex = (k) => { if (!fxTexCache[k]) { fxTexCache[k] = new T.CanvasTexture(kit.glowCanvas(k)); } return fxTexCache[k]; };
      const col = (h) => new T.Vector3(...kit.srgb(h));
      for (const e of spec.em) {
        if (e.mode === 'ring') continue;   // ผูกกับวงแหวนของโมเดล → อยู่ในภาพเฟรมแล้ว
        if (e.mode === 'crystal') {
          const { P, N } = kit.crystalFlake(); const nv = P.length / 3; const n = e.n;
          const pos = new Float32Array(nv * n * 3); const nor = new Float32Array(nv * n * 3); const seed = new Float32Array(nv * n * 4);
          for (let k = 0; k < n; k += 1) { pos.set(P, k * nv * 3); nor.set(N, k * nv * 3); const sd = [(k + Math.random() * 0.6) / n, (((k * 7) % n) + Math.random()) / n, Math.random(), Math.random()]; for (let v = 0; v < nv; v += 1) seed.set(sd, (k * nv + v) * 4); }
          const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('normal', new T.BufferAttribute(nor, 3)); geo.setAttribute('aSeed', new T.BufferAttribute(seed, 4));
          const m = new T.ShaderMaterial({ vertexShader: kit.CVS, fragmentShader: kit.CFS, transparent: true, depthWrite: false, side: T.DoubleSide, fog: false,
            uniforms: { uTime: { value: L.t }, uSize: { value: e.size }, uP: { value: [e.r, e.y[0], e.y[1], e.sp || 0] }, uQ: { value: [e.q || 0, e.hz || 0, e.a == null ? 1 : e.a, 0] }, uColA: { value: col(e.c[0]) }, uColB: { value: col(e.c[1]) } } });
          const mesh = new T.Mesh(geo, m); mesh.frustumCulled = false; mesh.renderOrder = 2; grp.add(mesh); L.mats.push(m); L.geos.push(geo); continue;
        }
        const n = e.n; const seed = new Float32Array(n * 4); for (let i = 0; i < n * 4; i += 1) seed[i] = Math.random();
        const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3)); geo.setAttribute('aSeed', new T.BufferAttribute(seed, 4));
        const m = new T.ShaderMaterial({ vertexShader: kit.VS, fragmentShader: kit.FS, transparent: true, depthWrite: false, fog: false,
          uniforms: { uTime: { value: L.t }, uSize: { value: e.size * FXK }, uViewH: { value: renderer.domElement.height }, uMode: { value: kit.MODE[e.mode] },
            uP: { value: [e.r || 0.5, (e.y || [0, 1])[0], (e.y || [0, 1])[1], e.sp || 0] }, uQ: { value: [e.q || 0, e.hz || 0, e.a == null ? 1 : e.a, e.trail || 0] },
            uU: { value: new T.Vector3(1, 0, 0) }, uV: { value: new T.Vector3(0, 0, 1) }, uTex: { value: tex(e.tex || 'dot') }, uColA: { value: col(e.c[0]) }, uColB: { value: col(e.c[1]) } } });
        const pts = new T.Points(geo, m); pts.frustumCulled = false; pts.renderOrder = 3; grp.add(pts); L.mats.push(m); L.geos.push(geo);
      }
      if (!L.mats.length) return false;
      L.grp = grp; g.add(grp); return true;
    }
    /** ทุกเฟรม: เวลาเดินตามจริง (dt วินาที) · วางตามภาพตัวละคร · ซ่อนเมื่อมองไม่เห็นตัวละคร */
    function animFxLive(g, dt, still) {
      const L = g.userData.live; if (!L || !L.grp) return;
      const sp = g.userData.sprite; L.grp.visible = sp.visible;
      if (!sp.visible) return;
      if (!still) L.t += dt;
      L.grp.position.set(sp.position.x, sp.position.y + FX_FOOT, sp.position.z);
      L.grp.rotation.y = Math.atan2(camera.position.x - g.position.x, camera.position.z - g.position.z);
      const vh = renderer.domElement.height;
      for (const m of L.mats) { m.uniforms.uTime.value = L.t; if (m.uniforms.uViewH) m.uniforms.uViewH.value = vh; }
    }
    const hasFxLive = (g) => Boolean(g.userData.live && g.userData.live.grp);

    /* ---------- v1.42.0 (แพตช์เดิม) เล่นน้ำในแอ่งน้ำตก: ระลอกน้ำรอบตัวคนที่ลุยน้ำ · น้ำกระเซ็นตอนกระโดด/สาดน้ำ (ทุกคนเห็น) ---------- */
    const ringTex = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d'); x.strokeStyle = 'rgba(255,255,255,0.9)'; x.lineWidth = 3; x.beginPath(); x.arc(32, 32, 27, 0, Math.PI * 2); x.stroke(); const t = new T.CanvasTexture(cv); return t; })();
    const inPool = (X, Z) => inPoolXZ(X, Z, -0.15);
    function setWade(g, on, moving) {
      let rg = g.userData.wade;
      if (!rg && on) {
        rg = []; for (let k = 0; k < 2; k += 1) { const m = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: ringTex, transparent: true, depthWrite: false, opacity: 0 })); m.rotation.x = -Math.PI / 2; m.position.y = 0.07; g.add(m); rg.push(m); }
        g.userData.wade = rg;
      }
      if (!rg) return;
      const t = time.value;
      rg.forEach((m, k) => { m.visible = on; if (!on) return; const ph = ((t * (moving ? 1.3 : 0.6)) + k * 0.5) % 1; const s = 0.5 + ph * (moving ? 1.6 : 1.0); m.scale.set(s, s, 1); m.material.opacity = (1 - ph) * (moving ? 0.6 : 0.35); });
    }
    const splashes = [];
    const dropGeo = new T.SphereGeometry(1, 5, 4); const dropMat = new T.MeshBasicMaterial({ color: '#E8F6FF', transparent: true, opacity: 0.85, fog: false });
    function splash(X, Z, big = 1) {
      const n = Math.round(18 * big); const grp = new T.Group(); const d = [];
      for (let i = 0; i < n; i += 1) { const m = new T.Mesh(dropGeo, dropMat); const a = Math.random() * Math.PI * 2; const sp = 0.8 + Math.random() * 1.6; m.userData.v = [Math.cos(a) * sp * 0.8, 2.2 + Math.random() * 2.2 * big, Math.sin(a) * sp * 0.8]; m.scale.setScalar(0.035 + Math.random() * 0.04); m.position.set(0, 0.15, 0); grp.add(m); d.push(m); }
      const ring = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: ringTex, transparent: true, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.08; grp.add(ring);
      grp.position.set(X, 0, Z); scene.add(grp); splashes.push({ grp, d, ring, t0: time.value });
      if (splashes.length > 24) { const o = splashes.shift(); scene.remove(o.grp); o.ring.material.dispose(); }
    }
    /** v1.42.0 (แพตช์เดิม) วักน้ำสาดไปข้างหน้า: หยดน้ำพุ่งจากระดับมือเป็นโค้งไปทางที่หัน (heading: atan2(vx, vz)) ตกลงน้ำเป็นวงคลื่น */
    function splashThrow(X, Z, hd) {
      const fx = Math.sin(hd); const fz = Math.cos(hd);
      const grp = new T.Group(); const d = [];
      for (let i = 0; i < 26; i += 1) {
        const m = new T.Mesh(dropGeo, dropMat); const sp = 2.0 + Math.random() * 1.6; const side = (Math.random() - 0.5) * 1.1;
        m.userData.v = [fx * sp + fz * side, 2.2 + Math.random() * 1.4, fz * sp - fx * side];
        m.position.set(fx * 0.35, 0.55 + Math.random() * 0.15, fz * 0.35); const s = 0.03 + Math.random() * 0.035; m.scale.setScalar(s); grp.add(m); d.push(m);
      }
      const ring = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: ringTex, transparent: true, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2; ring.position.set(fx * 1.6, 0.08, fz * 1.6); grp.add(ring);
      grp.position.set(X, 0, Z); scene.add(grp); splashes.push({ grp, d, ring, t0: time.value });
      if (splashes.length > 24) { const o = splashes.shift(); scene.remove(o.grp); o.ring.material.dispose(); }
    }
    function animSplash(dt) {
      for (let i = splashes.length - 1; i >= 0; i -= 1) {
        const o = splashes[i]; const age = time.value - o.t0;
        if (age > 1.4) { scene.remove(o.grp); o.ring.material.dispose(); splashes.splice(i, 1); continue; }
        for (const m of o.d) { const v = m.userData.v; v[1] -= 9.8 * dt; m.position.x += v[0] * dt; m.position.y = Math.max(0.05, m.position.y + v[1] * dt); m.position.z += v[2] * dt; m.visible = m.position.y > 0.06 || v[1] > 0; }
        const s = 0.4 + age * 2.2; o.ring.scale.set(s, s, 1); o.ring.material.opacity = Math.max(0, 0.8 - age * 0.6);
      }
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
      const addTo = (geo, c, x, y, z, o = {}) => add(geo, c, x, y, z, { ...o, to: list }); const addTo0 = addTo;
      for (const [x, y, r] of w.benches || []) {
        const X = toX(x); const Z = toZ(y);
        for (const k of [-0.55, 0, 0.55]) { solids.push({ x: X + Math.cos(r) * k, z: Z - Math.sin(r) * k, r: 0.3, seat: true }); occ.push({ x: X + Math.cos(r) * k, z: Z - Math.sin(r) * k, r: 0.38, h: 0.85 }); }   // ม้านั่ง (3 วงตามแนวยาว)
        if (putProp('park_bench', list, X, 0, Z, r)) continue;   // v1.43.0 ม้านั่งสวน 3 มิติ (ไม้ระแนง + โครงเหล็กหล่อ)
        for (const k of [-0.16, 0, 0.16]) addTo(box, '#94673F', X + Math.sin(r) * k, 0.46, Z + Math.cos(r) * k, { sx: 1.5, sy: 0.05, sz: 0.13, ry: r, shade: 0.2 });
        for (const k of [0.6, 0.72]) addTo(box, '#A0724A', X - Math.sin(r) * 0.24, k, Z - Math.cos(r) * 0.24, { sx: 1.5, sy: 0.08, sz: 0.05, ry: r, shade: 0.2 });
        for (const k of [-0.62, 0.62]) { addTo(box, '#2E2A28', X + Math.cos(r) * k, 0.24, Z - Math.sin(r) * k, { sx: 0.06, sy: 0.48, sz: 0.46, ry: r }); addTo(box, '#2E2A28', X + Math.cos(r) * k - Math.sin(r) * 0.24, 0.55, Z - Math.sin(r) * k - Math.cos(r) * 0.24, { sx: 0.06, sy: 0.5, sz: 0.06, ry: r }); }
      }
      /** แผงร้านในแมป: เคาน์เตอร์ไม้ · เสา · กันสาดลายทาง · ป้าย · ของบนชั้น — หน้าร้านหันเข้าหาผู้เล่น (+Z) */
      /* v1.42.0 (แพตช์เดิม) ร้านไม้แบบตลาดอุทยาน (ใช้ร่วม: ร้านเบ็ด · ร้านเมล็ด · ร้านโคมลอย)
         พื้นยกไม้ระแนง · ผนังไม้แผ่นตั้ง (สีไม้ต่างกันเล็กน้อย) · เสาเหลี่ยม + ค้ำยัน · หลังคาลาดมุงแผ่นไม้ซ้อนเกล็ด · กันสาดผ้าลายทาง + ชายหยัก
         ไฟสายห้อยใต้กันสาด (ติดตอนค่ำ) · ป้ายเหนือกันสาด · ถัง/ลังไม้ข้างร้าน · หน้าร้าน = +Z */
      function stall(X, Z, o) {
        const addTo = o.to ? (geo, c, x, y, z, oo = {}) => add(geo, c, x, y, z, { ...oo, to: o.to }) : addTo0;
        for (const [k, kz] of [[-0.85, -0.1], [0, -0.1], [0.85, -0.1], [-1.75, 0.3], [1.75, 0.3]]) { const so = { x: X + k, z: Z + kz, r: Math.abs(k) > 1.5 ? 0.38 : 0.62 }; const oc = { x: X + k, z: Z + kz, r: 0.6, h: 3.0 }; solids.push(so); occ.push(oc); if (o.sol) o.sol.push([so, oc]); }
        const wood = ['#8A5A34', '#94633B', '#7E5230', '#9A6A40']; const W = (i) => wood[i % 4];
        // พื้นยก + ขั้นบันได
        for (let i = 0; i < 10; i += 1) addTo(box, W(i + 1), X - 1.35 + 0.15 + i * 0.3, 0.07, Z - 0.15, { sx: 0.28, sy: 0.1, sz: 1.5, shade: 0.12 });
        addTo(box, '#6E4528', X, 0.04, Z + 0.68, { sx: 2.9, sy: 0.06, sz: 0.3, shade: 0.15 });
        // ผนังหลัง (แผ่นตั้ง) + ผนังข้างครึ่งความสูง
        for (let i = 0; i < 10; i += 1) addTo(box, W(i), X - 1.35 + 0.135 + i * 0.27, 1.12, Z - 0.82, { sx: 0.26, sy: 2.1, sz: 0.06, shade: 0.14 });
        addTo(box, '#5E3B22', X, 2.1, Z - 0.78, { sx: 2.8, sy: 0.08, sz: 0.04 }); addTo(box, '#5E3B22', X, 0.55, Z - 0.78, { sx: 2.8, sy: 0.06, sz: 0.04 });
        for (const sd of [-1, 1]) for (let i = 0; i < 5; i += 1) addTo(box, W(i + 2), X + sd * 1.37, 0.62, Z - 0.7 + i * 0.27, { sx: 0.06, sy: 1.1, sz: 0.26, shade: 0.14 });
        // เคาน์เตอร์: แผ่นตั้งด้านหน้า + ท็อปหนา + บัว
        for (let i = 0; i < 9; i += 1) addTo(box, W(i + 3), X - 1.2 + 0.133 + i * 0.267, 0.5, Z + 0.47, { sx: 0.255, sy: 0.86, sz: 0.06, shade: 0.12 });
        addTo(box, '#B07A48', X, 0.97, Z + 0.3, { sx: 2.62, sy: 0.08, sz: 0.5, shade: 0.1 }); addTo(box, '#6E4528', X, 0.91, Z + 0.53, { sx: 2.62, sy: 0.05, sz: 0.04 });
        addTo(box, '#5E3B22', X, 0.1, Z + 0.5, { sx: 2.5, sy: 0.1, sz: 0.06 });
        // เสาเหลี่ยม + ค้ำยัน
        for (const [dx, dz] of [[-1.38, 0.56], [1.38, 0.56], [-1.38, -0.84], [1.38, -0.84]]) addTo(box, '#5E3B22', X + dx, 1.25, Z + dz, { sx: 0.13, sy: 2.5, sz: 0.13, shade: 0.12 });
        for (const sd of [-1, 1]) addTo(box, '#5E3B22', X + sd * 1.18, 2.2, Z + 0.56, { sx: 0.06, sy: 0.5, sz: 0.06, rz: sd * 0.8 });
        addTo(box, '#5E3B22', X, 2.45, Z + 0.56, { sx: 2.9, sy: 0.1, sz: 0.1 });   // คานหน้า
        // หลังคาลาดไปด้านหน้า มุงแผ่นไม้ซ้อนเกล็ด (5 แถว · สลับรอยต่อ)
        const RS = 0.32; const roofY = (dz) => 2.92 - (dz + 0.95) * Math.tan(RS);
        for (let r = 0; r < 5; r += 1) {
          const dz = -0.95 + r * 0.38; const y = roofY(dz) + 0.02;
          for (let i = 0; i < 7 + (r % 2); i += 1) addTo(box, ['#6B3F26', '#7A4A2C', '#5E3620'][(i + r) % 3], X - 1.6 + (r % 2 ? 0.2 : 0.4) + i * 0.4, y, Z + dz + 0.19, { sx: 0.39, sy: 0.05, sz: 0.44, rx: RS, shade: 0.1 });
        }
        addTo(box, '#4A2C18', X, roofY(0.95) - 0.02, Z + 0.98, { sx: 3.25, sy: 0.12, sz: 0.06 });   // ไม้ปิดชายคา
        // กันสาดผ้าลายทาง + ชายหยัก
        for (let i = 0; i < 9; i += 1) addTo(box, i % 2 ? '#F4F1E6' : o.awning, X - 1.44 + 0.16 + i * 0.32, 2.2, Z + 1.22, { sx: 0.32, sy: 0.04, sz: 0.62, rx: 0.5, shade: 0.06 });
        for (let i = 0; i < 9; i += 1) addTo(ball, i % 2 ? '#F4F1E6' : o.awning, X - 1.44 + 0.16 + i * 0.32, 2.03, Z + 1.5, { sx: 0.16, sy: 0.12, sz: 0.03, shade: 0.05 });
        for (const sd of [-1, 1]) addTo(trunk, '#3A2A1E', X + sd * 1.42, 1.97, Z + 1.18, { sx: 0.12, sy: 0.55, sz: 0.12, rx: -0.5 });   // ก้านค้ำกันสาด
        // ไฟสายใต้กันสาด
        for (let i = 0; i < 7; i += 1) {
          const lx = X - 1.2 + i * 0.4; const ly = 2.25 - Math.sin((i / 6) * Math.PI) * 0.14; const lz = Z + 0.62;
          addTo(ball, '#FFE6A8', lx, ly, lz, { sx: 0.035, sy: 0.045, sz: 0.035, shade: 0 });
          const gl = new T.Sprite(new T.SpriteMaterial({ map: glowTex, blending: T.AdditiveBlending, depthWrite: false, transparent: true, color: '#FFC870' })); gl.position.set(lx, ly, lz); gl.scale.set(0.32, 0.32, 1); gl.userData.ph = i * 0.9 + X; (o.group || scene).add(gl); glows.push(gl);
        }
        // ถัง + ลังไม้ข้างร้าน
        addTo(cyl8, '#7A4E2E', X - 1.75, 0.36, Z + 0.3, { sx: 0.3, sy: 0.72, sz: 0.3, shade: 0.15 }); for (const hy of [0.12, 0.6]) addTo(cyl8, '#3A3A40', X - 1.75, hy, Z + 0.3, { sx: 0.315, sy: 0.04, sz: 0.315 });
        addTo(box, '#A9774A', X + 1.75, 0.22, Z + 0.3, { sx: 0.52, sy: 0.44, sz: 0.46, shade: 0.14 }); for (const hy of [0.1, 0.34]) addTo(box, '#7E5230', X + 1.75, hy, Z + 0.54, { sx: 0.54, sy: 0.06, sz: 0.02 });
        o.goods(X, Z, addTo);
        // ป้ายเหนือกันสาด (ข้อความวาดบนแผ่นไม้)
        const cv = document.createElement('canvas'); cv.width = 512; cv.height = 160; const g = cv.getContext('2d');
        g.fillStyle = o.board; g.fillRect(0, 0, 512, 160);
        g.globalAlpha = 0.12; for (let i = 0; i < 9; i += 1) { g.fillStyle = i % 2 ? '#000' : '#fff'; g.fillRect(0, i * 18, 512, 2); } g.globalAlpha = 1;
        g.strokeStyle = '#E8C77A'; g.lineWidth = 10; g.strokeRect(8, 8, 496, 144);
        g.fillStyle = '#FFF3D0'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 ${o.size || 64}px "Noto Sans Thai","Sarabun",sans-serif`; g.fillText(o.th, 256, 66);
        g.font = '700 30px "Plus Jakarta Sans",sans-serif'; g.fillStyle = '#E8C77A'; g.fillText(o.en, 256, 122);
        const tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4;
        const sign = new T.Mesh(new T.PlaneGeometry(1.5, 0.47), new T.MeshBasicMaterial({ map: tex, toneMapped: false })); sign.position.set(X, 2.86, Z + 1.03); (o.group || scene).add(sign);
        addTo(box, '#2A2420', X, 2.86, Z + 1.0, { sx: 1.6, sy: 0.56, sz: 0.04 });
      }
      if (w.shop) {   // ร้านเบ็ด: ชั้นเบ็ด 6 คัน (ด้ามไม้ก๊อก · รอก · ไกด์สาย) · แหตากบนผนัง · ทุ่นห้อย · กล่องเหยื่อเปิดฝา · ถังน้ำ · ไม้พายไขว้ · ป้ายรูปปลา
        stall(toX(w.shop.x), toZ(w.shop.y), { awning: '#3E8E7E', board: '#2F5D52', th: 'ร้านเบ็ด', en: 'FISHING RODS', goods: (X, Z, A) => {
          const rodC = ['#B08A52', '#8FB2D0', '#E8EEF6', '#2B2E35', '#C9393B', '#E8B83A'];
          A(box, '#5E3B22', X - 0.45, 0.62, Z - 0.72, { sx: 1.9, sy: 0.06, sz: 0.14 }); A(box, '#5E3B22', X - 0.45, 1.95, Z - 0.72, { sx: 1.9, sy: 0.05, sz: 0.1 });   // ราวเบ็ด
          rodC.forEach((c, i) => {
            const rx = X - 1.15 + i * 0.28;
            A(trunk, c, rx, 1.42, Z - 0.7, { sx: 0.03, sy: 1.6, sz: 0.03, rx: -0.06 });
            A(cyl8, '#C8A57A', rx, 0.86, Z - 0.66, { sx: 0.035, sy: 0.32, sz: 0.035 });   // ด้ามก๊อก
            A(cyl8, '#3A3A40', rx + 0.03, 1.08, Z - 0.62, { sx: 0.06, sy: 0.04, sz: 0.06, rz: Math.PI / 2 }); A(box, '#9AA0A8', rx + 0.03, 1.08, Z - 0.58, { sx: 0.02, sy: 0.05, sz: 0.04 });   // รอก
            for (const gy of [1.35, 1.65, 1.95]) A(ball, '#C9CED6', rx, gy, Z - 0.68 + (gy - 1.35) * 0.06, { sx: 0.016, sy: 0.016, sz: 0.016, shade: 0 });
          });
          // แหตาก
          const nx = X + 0.85; const ny = 1.45;
          for (const [dx, dy, w0, h0] of [[0, 0.38, 0.74, 0.03], [0, -0.38, 0.74, 0.03], [-0.36, 0, 0.03, 0.78], [0.36, 0, 0.03, 0.78]]) A(box, '#6E4528', nx + dx, ny + dy, Z - 0.76, { sx: w0, sy: h0, sz: 0.03 });
          for (let k = -2; k <= 2; k += 1) { A(box, '#D8CFB8', nx + k * 0.13, ny, Z - 0.765, { sx: 0.008, sy: 0.74, sz: 0.008 }); A(box, '#D8CFB8', nx, ny + k * 0.13, Z - 0.765, { sx: 0.7, sy: 0.008, sz: 0.008 }); }
          // ทุ่นห้อยใต้กันสาด
          for (const [bx, c] of [[-0.95, '#E8452E'], [0.05, '#F4F1E6'], [1.0, '#E8452E']]) { A(box, '#D8CFB8', X + bx, 2.12, Z + 0.9, { sx: 0.008, sy: 0.22, sz: 0.008 }); A(ball, c, X + bx, 1.95, Z + 0.9, { sx: 0.09, sy: 0.09, sz: 0.09 }); A(cyl8, c === '#F4F1E6' ? '#E8452E' : '#F4F1E6', X + bx, 1.95, Z + 0.9, { sx: 0.092, sy: 0.04, sz: 0.092 }); }
          // กล่องเหยื่อเปิดฝา + เหยื่อปลอมหลากสี
          A(box, '#2F6E8E', X + 0.7, 1.07, Z + 0.28, { sx: 0.46, sy: 0.12, sz: 0.28 }); A(box, '#3A86A8', X + 0.7, 1.2, Z + 0.12, { sx: 0.46, sy: 0.02, sz: 0.28, rx: -1.2 });
          ['#F2C641', '#E8452E', '#6FBF5A', '#B98CFF', '#4FD1E8', '#FF7EB6'].forEach((c, i) => A(ball, c, X + 0.52 + (i % 3) * 0.17, 1.14, Z + 0.22 + Math.floor(i / 3) * 0.1, { sx: 0.04, sy: 0.025, sz: 0.025 }));
          A(box, '#6E4528', X - 0.6, 1.06, Z + 0.28, { sx: 0.5, sy: 0.08, sz: 0.3 }); for (let i = 0; i < 4; i += 1) A(cyl8, '#C9CED6', X - 0.78 + i * 0.12, 1.13, Z + 0.28, { sx: 0.05, sy: 0.05, sz: 0.05, rz: Math.PI / 2 });   // รอกสำรอง
          // ถังน้ำ + ไม้พายไขว้ข้างร้าน + ป้ายรูปปลา
          A(cyl8, '#4A86C5', X + 2.2, 0.2, Z + 0.75, { sx: 0.2, sy: 0.4, sz: 0.2 }); A(cyl8, '#7FB7E8', X + 2.2, 0.39, Z + 0.75, { sx: 0.18, sy: 0.02, sz: 0.18, shade: 0 });
          for (const sd of [-1, 1]) { A(box, '#B07A48', X - 1.45, 1.4, Z - 0.1, { sx: 0.04, sy: 1.5, sz: 0.06, rx: sd * 0.45 }); A(box, '#B07A48', X - 1.45, 1.4 + sd * 0.3 * 0, Z - 0.1 + sd * 0.32, { sx: 0.05, sy: 0.3, sz: 0.14, rx: sd * 0.45 }); }
          A(ball, '#E8B83A', X + 1.43, 1.55, Z + 0.1, { sx: 0.03, sy: 0.14, sz: 0.24 }); A(pine, '#E8B83A', X + 1.43, 1.55, Z - 0.17, { sx: 0.03, sy: 0.12, sz: 0.12, rx: Math.PI / 2 });
        } });
      }
      if (w.garden && w.garden.seedShop) {   // ร้านเมล็ด: ชั้น 3 ระดับ ซองเมล็ดมีรูปผัก · กระสอบเมล็ดเปิดปาก · ลังผัก · กระถางต้นกล้า · บัวรดน้ำ · กระดานชอล์ก · สมุนไพรแขวน
        stall(toX(w.garden.seedShop.x), toZ(w.garden.seedShop.y), { awning: '#D8A23A', board: '#4F6B2E', th: 'ร้านเมล็ดพืช', en: 'SEEDS', size: 58, goods: (X, Z, A) => {
          const veg = ['#6FBF5A', '#9ED46A', '#F08A2E', '#E2483D', '#C8202A', '#F2C641', '#E98A2B', '#E8324A', '#7A5AB8'];
          for (let r = 0; r < 3; r += 1) {
            A(box, '#6E4528', X - 0.15, 1.08 + r * 0.38, Z - 0.68, { sx: 2.3, sy: 0.04, sz: 0.2 });   // ชั้น
            for (let k = 0; k < 7; k += 1) { const c = veg[(k + r * 3) % veg.length]; const px = X - 1.1 + k * 0.32; const py = 1.25 + r * 0.38;
              A(box, '#F4EBD2', px, py, Z - 0.66, { sx: 0.22, sy: 0.3, sz: 0.04, rx: -0.12, shade: 0.06 }); A(box, c, px, py + 0.09, Z - 0.64, { sx: 0.22, sy: 0.1, sz: 0.012, rx: -0.12 }); A(ball, c, px, py - 0.03, Z - 0.64, { sx: 0.05, sy: 0.05, sz: 0.012 }); }
          }
          // กระถางต้นกล้าบนเคาน์เตอร์
          for (let i = 0; i < 4; i += 1) { const px = X - 1.0 + i * 0.28; A(trunk, '#B5653A', px, 1.08, Z + 0.3, { sx: 0.5, sy: 0.14, sz: 0.5 }); A(cyl8, '#4A3524', px, 1.15, Z + 0.3, { sx: 0.075, sy: 0.01, sz: 0.075 }); for (let l = 0; l < 3; l += 1) A(ball, '#5FA046', px + Math.cos(l * 2.1) * 0.03, 1.2 + l * 0.015, Z + 0.3 + Math.sin(l * 2.1) * 0.03, { sx: 0.04, sy: 0.02, sz: 0.025, ry: l * 2.1 }); }
          // ตาชั่ง
          A(box, '#9AA0A8', X + 0.55, 1.05, Z + 0.3, { sx: 0.26, sy: 0.08, sz: 0.2 }); A(cyl8, '#C9CED6', X + 0.55, 1.13, Z + 0.3, { sx: 0.13, sy: 0.02, sz: 0.13 });
          // กระสอบเมล็ดหน้าร้าน (ซ้าย) — ปากกระสอบพับ + เมล็ดสีต่าง ๆ
          [['#C8A060', '#F2C641', -0.98], ['#BC9558', '#7A4A2C', -0.62]].forEach(([c, sd, dx]) => { A(ball, c, X + dx, 0.32, Z + 0.95, { sx: 0.17, sy: 0.3, sz: 0.15, jitter: 0.08 }); A(cyl8, c, X + dx, 0.55, Z + 0.95, { sx: 0.15, sy: 0.08, sz: 0.13 }); A(ball, sd, X + dx, 0.6, Z + 0.95, { sx: 0.13, sy: 0.04, sz: 0.11, shade: 0.2 }); });
          // ลังผัก (ขวา): มะเขือเทศ · แครอท
          A(box, '#A9774A', X + 0.95, 0.2, Z + 0.95, { sx: 0.5, sy: 0.28, sz: 0.34 }); for (let i = 0; i < 6; i += 1) A(ball, '#E2483D', X + 0.79 + (i % 3) * 0.16, 0.37, Z + 0.88 + Math.floor(i / 3) * 0.14, { sx: 0.07, sy: 0.06, sz: 0.07 });
          A(box, '#A9774A', X + 1.75, 0.55, Z + 0.3, { sx: 0.48, sy: 0.22, sz: 0.4 }); for (let i = 0; i < 5; i += 1) A(pine, '#F08A2E', X + 1.6 + i * 0.075, 0.7, Z + 0.3, { sx: 0.03, sy: 0.2, sz: 0.03, rz: 1.35 });
          // บัวรดน้ำ 2 ใบ + กระดานชอล์ก + สมุนไพรแขวน
          for (const [dx, c] of [[-2.15, '#7FA7C9'], [-2.3, '#6FBF5A']]) { A(trunk, c, X + dx, 0.15, Z + 0.95 + (dx + 2.15) * 1.5, { sx: 1.1, sy: 0.28, sz: 1.1 }); A(cyl8, c, X + dx + 0.18, 0.22, Z + 0.95 + (dx + 2.15) * 1.5, { sx: 0.025, sy: 0.26, sz: 0.025, rz: -0.9 }); }
          for (const sd of [-1, 1]) A(box, '#6E4528', X + 2.15, 0.48, Z + 0.25 + sd * 0.14, { sx: 0.5, sy: 0.95, sz: 0.04, rx: sd * 0.28 });
          A(box, '#2E3A2E', X + 2.15, 0.56, Z + 0.405, { sx: 0.42, sy: 0.6, sz: 0.012, rx: 0.28 }); for (let i = 0; i < 3; i += 1) A(box, '#E8E4D8', X + 2.1 + (i % 2) * 0.06, 0.72 - i * 0.13, Z + 0.42 - i * 0.035, { sx: 0.24 - i * 0.04, sy: 0.02, sz: 0.004, rx: 0.28 });
          for (let i = 0; i < 4; i += 1) { A(box, '#D8CFB8', X - 0.9 + i * 0.6, 2.18, Z + 1.0, { sx: 0.008, sy: 0.16, sz: 0.008 }); A(pine, ['#5FA046', '#7FB24E', '#4E8A3C', '#8DBB5A'][i], X - 0.9 + i * 0.6, 2.02, Z + 1.0, { sx: 0.07, sy: 0.18, sz: 0.07, rx: Math.PI }); }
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
      /* ================= v1.42.0 (แพตช์เดิม) โซนอุทยาน: ลานกางเต็นท์ · บ้านพัก · น้ำตก ================= */
      // v1.42.0 (แพตช์เดิม) เอาป้ายบอกสถานที่ (ลานกางเต็นท์ · บ้านพัก · น้ำตก · จุดมินิเกม) ออกตามที่เจ้าของขอ — ปุ่มกิจกรรมบอกชื่อจุดแทน
      function buildFire(X, Z) {
        solids.push({ x: X, z: Z, r: 0.75 });
        if (putProp('campfire', list, X, 0, Z, 0)) {   // v1.43.0 วงหินรอบกองไฟ + ฟืนทรงกระโจม + ขอนไม้นั่งที่ออกแบบจริง
          for (let i = 0; i < 4; i += 1) { const a = Math.PI / 4 + (i * Math.PI) / 2; const lx = X + Math.cos(a) * 1.2; const lz = Z + Math.sin(a) * 1.2; solids.push({ x: lx, z: lz, r: 0.32, seat: true }); putProp('log_seat', list, lx, 0, lz, -a - Math.PI / 2); }
        } else {
        for (let i = 0; i < 9; i += 1) { const a = (i / 9) * Math.PI * 2; addTo(ball, '#7D7A78', X + Math.cos(a) * 0.55, 0.06, Z + Math.sin(a) * 0.55, { sx: 0.16, sy: 0.1, sz: 0.14, shade: 0.3 }); }
        for (let i = 0; i < 4; i += 1) addTo(trunk, '#5A3B26', X, 0.12, Z, { sx: 0.8, sy: 0.9, sz: 0.8, rx: Math.PI / 2 - 0.35, ry: (i * Math.PI) / 2 + 0.4 });
        for (let i = 0; i < 4; i += 1) {   // ขอนไม้นั่ง (ตรงกับที่นั่งของเซิร์ฟเวอร์)
          const a = Math.PI / 4 + (i * Math.PI) / 2; const lx = X + Math.cos(a) * 1.2; const lz = Z + Math.sin(a) * 1.2;
          solids.push({ x: lx, z: lz, r: 0.32, seat: true });
          addTo(trunk, '#6B4A31', lx, 0.2, lz, { sx: 2.2, sy: 1.1, sz: 2.2, rx: Math.PI / 2, ry: -a + Math.PI / 2, shade: 0.2 });
        }
        }
        const fl = new T.Sprite(new T.SpriteMaterial({ map: glowTex, blending: T.AdditiveBlending, depthWrite: false, transparent: true, color: '#FF9A4A' })); fl.position.set(X, 0.45, Z); fl.scale.set(1.1, 1.4, 1); scene.add(fl);
        const core = new T.Sprite(new T.SpriteMaterial({ map: glowTex, blending: T.AdditiveBlending, depthWrite: false, transparent: true, color: '#FFE08A' })); core.position.set(X, 0.32, Z); core.scale.set(0.55, 0.75, 1); scene.add(core);
        const halo = new T.Sprite(new T.SpriteMaterial({ map: glowTex, blending: T.AdditiveBlending, depthWrite: false, transparent: true, color: '#FF7A2A', opacity: 0.35 })); halo.position.set(X, 0.6, Z); halo.scale.set(4, 3, 1); scene.add(halo);
        // ไม่ใส่ PointLight เพิ่ม (ไฟจริงทุกดวงทำให้ทุกวัตถุในฉากคำนวณแสงเพิ่ม — มือถือช้าลง) · แสงเรืองจากสไปรต์พอ
        const pl = { intensity: 0 }; fires.push({ fl, core, halo, pl });
      }
      const lampGlow = (x, y, z, s = 0.7, c = '#FFC870') => { const gl = new T.Sprite(new T.SpriteMaterial({ map: glowTex, blending: T.AdditiveBlending, depthWrite: false, transparent: true, color: c })); gl.position.set(x, y, z); gl.scale.set(s, s, 1); gl.userData.ph = x * 1.7 + z; scene.add(gl); glows.push(gl); };
      // v1.43.0 แสงอุ่นตกกระทบพื้น (วงแสงแบนบนพื้นจากเตาผิง/โคม) — ไม่ใช้ไฟจริง (เบาบนมือถือ) · ใส่ในชั้นของอาคารนั้น
      const floorGlow = (list, x, y, z, rad, c, op = 0.3) => {
        const m = new T.Mesh(new T.PlaneGeometry(rad * 2, rad * 2), new T.MeshBasicMaterial({ map: glowTex, color: c, transparent: true, opacity: op, blending: T.AdditiveBlending, depthWrite: false, fog: false }));
        m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.renderOrder = 1; m.userData.base = op; scene.add(m); list.push(m); floorPools.push(m); return m;
      };
      // หมุนจุด (dx, dz) ในพิกัดของวัตถุที่หันทิศ r
      const rot = (X, Z, r, dx, dz) => [X + Math.cos(r) * dx + Math.sin(r) * dz, Z - Math.sin(r) * dx + Math.cos(r) * dz];
      const prism = new T.CylinderGeometry(1, 1, 1, 3, 1); prism.rotateX(Math.PI / 2); prism.rotateZ(Math.PI); prism.translate(0, 0.5, 0);   // หน้าตัดสามเหลี่ยม ยอดชี้ขึ้น (กว้าง 1.73 · สูง 1.5)
      const P = w.park;
      if (P && P.camp) {   // ---------- ลานกางเต็นท์ ----------
        const F = P.camp.fire; buildFire(toX(F.x), toZ(F.y));
        for (const t of P.camp.tents) {
          const X = toX(t.x); const Z = toZ(t.y); const r = t.r; const c = new T.Color(t.c); const dark = '#' + c.clone().multiplyScalar(0.62).getHexString();
          // v1.42.0 (แพตช์เดิม) เต็นท์ใหญ่ขึ้น 3 เท่า (คนยืน/นั่งข้างในได้) · ตัวเต็นท์เป็น mesh แยก จางลงตอนอยู่ข้างใน · ข้างใน: เบาะ 2 ที่หันหน้าเข้าหากัน (t?a/t?b) + ผ้าปูเล่นไพ่
          const TS = 2.4;   /* v1.43.0 ย่อเต็นท์ 20% ให้สมส่วนกับตัวละคร (ตรงกับ services/calm/index.js INSIDE.TS) */ const at = (dx, dz) => rot(X, Z, r, dx, dz); const troof = []; const tin = []; const P3 = hasProps();
          const R_ = (geo, cc, x, y, z, o = {}) => add(geo, cc, x, y, z, { ...o, to: troof }); const I_ = (geo, cc, x, y, z, o = {}) => add(geo, cc, x, y, z, { ...o, to: tin });
          const HWt = 0.82 * TS - 0.05; const HLt = 1.15 * TS - 0.05;   // ครึ่งกว้าง/ครึ่งยาวด้านใน (ชนผนัง)
          // ข้างนอก (ซ่อนตอนอยู่ข้างใน): ตัวเต็นท์ทรงจั่ว · ประตู · ผ้าประตูพับ · สันเต็นท์ · เชือกยึด
          if (!(P3 && putProp('tent_shell', troof, X, 0, Z, r, { tint: t.c }))) {   // v1.43.0 เต็นท์ 3 มิติ (ผ้าหย่อน · รอยพับ · ประตูม้วนผ้า · เชือก/หมุด)
            R_(prism, t.c, X, 0.02, Z, { sx: 0.95 * TS, sy: 0.9 * TS, sz: 2.3 * TS, ry: r, shade: 0.14 });
            { const [x, z] = at(0, 1.16 * TS); R_(prism, dark, x, 0.02, z, { sx: 0.42 * TS, sy: 0.62 * TS, sz: 0.04, ry: r, shade: 0.05 }); }
            { const [x, z] = at(0.3 * TS, 1.3 * TS); R_(prism, t.c, x, 0.02, z, { sx: 0.26 * TS, sy: 0.56 * TS, sz: 0.04, ry: r + 0.7, ord: 'YXZ' }); }
            R_(box, '#E8E0CC', X, 1.37 * TS, Z, { sx: 0.06, sy: 0.06, sz: 2.4 * TS, ry: r, shade: 0 });
            for (const [sx2, sz2] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
              const [ax, az] = at(sx2 * 0.18 * TS, sz2 * 0.88 * TS); const [bx, bz] = at(sx2 * 1.08 * TS, sz2 * 1.24 * TS); const hh = 1.3 * TS;
              const len = Math.hypot(bx - ax, bz - az, hh); const mx = (ax + bx) / 2; const mz = (az + bz) / 2;
              addTo(box, '#D8CFB8', mx, hh / 2, mz, { sx: 0.015, sy: len, sz: 0.015, ry: Math.atan2(bx - ax, bz - az), rx: Math.atan2(Math.hypot(bx - ax, bz - az), hh), ord: 'YXZ' });
              addTo(box, '#8A8A8A', bx, 0.06, bz, { sx: 0.05, sy: 0.14, sz: 0.05 });
            }
          }
          // ข้างใน (เห็นตอนอยู่ข้างในเต็นท์)
          const g0 = glows.length;
          I_(box, '#7A6446', X, 0.02, Z, { sx: 2 * HWt + 0.1, sy: 0.03, sz: 2 * HLt + 0.1, ry: r, shade: 0.1 });   // พื้นเต็นท์
          if (P3) {   // v1.43.0 ของในเต็นท์ = พร็อพ 3 มิติ · ทางเดินจากประตูถึงเบาะทั้งสองกว้างพอ (ตรวจด้วยชุดทดสอบนำทาง)
            const T_ = (n, dx, dz, ry, o, y = 0.035) => { const [x, z] = at(dx, dz); return putProp(n, tin, x, y, z, r + ry, o); };
            T_('rug_oval', 0, -0.1, 0, { s: 0.78 });
            T_('camp_table', 0, -0.1, Math.PI / 2); for (const dz of [-0.28, 0.08]) { const [x, z] = at(0, dz); solids.push({ x, z, r: 0.3 }); }
            T_('pouf_red', 0, -1.3, 0); T_('pouf_teal', 0, 1.1, Math.PI);
            for (const dz of [-1.3, 1.1]) { const [x, z] = at(0, dz); solids.push({ x, z, r: 0.18, seat: true }); }
            T_('camp_bed_blue', -1.36, -0.5, 0, { sx: 0.85 }); T_('camp_bed_orange', 1.36, -0.5, 0, { sx: 0.85 });
            for (const sd of [-1, 1]) for (const dz of [-1.25, -0.5, 0.25]) { const [x, z] = at(sd * 1.36, dz); solids.push({ x, z, r: 0.3 }); }
            { const lh = 1.37 * TS - 1.05; T_('lantern', 0, 0, 0, {}, lh); I_(box, '#3A3330', X, lh + 0.28 + (1.35 * TS - 0.06 - lh - 0.28) / 2, Z, { sx: 0.012, sy: 1.35 * TS - 0.06 - lh - 0.28, sz: 0.012 }); lampGlow(X, lh + 0.1, Z, 1.2); }
            T_('chest', 1.12, -2.15, -Math.PI / 2); { const [x, z] = at(1.12, -2.15); solids.push({ x, z, r: 0.34 }); }
            T_('backpack', -1.2, -2.2, 0.5); { const [x, z] = at(-1.2, -2.2); solids.push({ x, z, r: 0.26 }); }
            T_('crate_items', 1.2, 1.9, -0.3); { const [x, z] = at(1.2, 1.9); solids.push({ x, z, r: 0.32 }); }
          } else {
            { const [x, z] = at(0, -0.1); I_(cyl8, '#B9774A', x, 0.035, z, { sx: 1.25, sy: 0.02, sz: 1.25, shade: 0.06 }); }   // พรมกลม
            for (const sd of [-1, 1]) {   // ถุงนอน + หมอน + ผ้าห่มพับ
              const [x, z] = at(sd * 1.55, -0.5); I_(box, sd < 0 ? '#3E6FB5' : '#D8743A', x, 0.1, z, { sx: 0.8, sy: 0.16, sz: 2.4, ry: r, shade: 0.12 });
              const [px, pz] = at(sd * 1.55, -1.5); I_(box, '#F4EFE2', px, 0.24, pz, { sx: 0.6, sy: 0.14, sz: 0.34, ry: r, shade: 0.05 });
              const [bx, bz] = at(sd * 1.55, 0.45); I_(box, sd < 0 ? '#A7C4E8' : '#F2C38A', bx, 0.22, bz, { sx: 0.78, sy: 0.08, sz: 0.5, ry: r, shade: 0.05 });
            }
            for (const dz of [-1.3, 1.1]) { const [x, z] = at(0, dz); I_(cyl8, '#8A5A34', x, 0.2, z, { sx: 0.28, sy: 0.4, sz: 0.28, shade: 0.12 }); I_(cyl8, '#C8553D', x, 0.42, z, { sx: 0.3, sy: 0.06, sz: 0.3 }); solids.push({ x, z, r: 0.18, seat: true }); }
            { const [x, z] = at(0, -0.1); I_(box, '#2F7A4A', x, 0.06, z, { sx: 1.2, sy: 0.02, sz: 0.9, ry: r, shade: 0.05 });   // ผ้าปูเล่นไพ่ + ไพ่
              for (let k = 0; k < 6; k += 1) { const [cx, cz] = at(-0.38 + (k % 3) * 0.38, -0.3 + Math.floor(k / 3) * 0.4); I_(box, k % 2 ? '#FFFFFF' : '#F4D9A8', cx, 0.08, cz, { sx: 0.19, sy: 0.01, sz: 0.27, ry: r + (k - 2.5) * 0.08, shade: 0.02 }); } }
            { const lh = 1.37 * TS - 0.55; I_(box, '#3A2A1E', X, lh + 0.3, Z, { sx: 0.02, sy: 0.5, sz: 0.02 }); I_(cyl8, '#F2D9A0', X, lh, Z, { sx: 0.12, sy: 0.2, sz: 0.12, shade: 0 }); lampGlow(X, lh, Z, 1.1); }   // ตะเกียงแขวน
            { const [x, z] = at(-1.6, 1.9); I_(box, '#4E8A3C', x, 0.3, z, { sx: 0.48, sy: 0.6, sz: 0.32, ry: r + 0.3, shade: 0.12 }); I_(box, '#3E6E30', x, 0.32, z, { sx: 0.5, sy: 0.22, sz: 0.34, ry: r + 0.3 }); }   // เป้
            { const [x, z] = at(1.55, 1.85); I_(cyl8, '#C0392B', x, 0.18, z, { sx: 0.12, sy: 0.36, sz: 0.12 }); I_(cyl8, '#E8E8E8', x, 0.38, z, { sx: 0.07, sy: 0.04, sz: 0.07 }); }   // กระติกน้ำ
            { const [x, z] = at(1.25, 2.2); I_(box, '#8A6A44', x, 0.16, z, { sx: 0.6, sy: 0.32, sz: 0.4, ry: r - 0.2, shade: 0.12 }); I_(box, '#6E5233', x, 0.33, z, { sx: 0.62, sy: 0.03, sz: 0.42, ry: r - 0.2 }); }   // กล่องเก็บของ
            { const [x, z] = at(-0.9, -2.7); I_(box, '#F4EFE2', x, 0.07, z, { sx: 0.5, sy: 0.1, sz: 0.36, ry: r + 0.25, shade: 0.05 }); I_(box, '#C84B4B', x, 0.13, z, { sx: 0.3, sy: 0.04, sz: 0.22, ry: r + 0.25, shade: 0.03 }); }   // หนังสือ
          }
          // ผนังผ้าด้านใน (เห็นเฉพาะตอนอยู่ข้างใน · ด้านที่อยู่ฝั่งกล้องซ่อน ด้านอื่นเห็นเป็นผนังลาดถึงสันเต็นท์)
          const tsd = { n: [], s: [], w: [], e: [] }; const inC = '#' + c.clone().multiplyScalar(0.85).getHexString();
          const S_ = (k, geo, cc, x, y, z, o = {}) => add(geo, cc, x, y, z, { ...o, to: tsd[k] });
          { const bw = 0.82 * TS - 0.04; const rh = 1.35 * TS - 0.06; const len = Math.hypot(bw, rh); const ang = Math.atan2(bw, rh);
            for (const [k, sd] of [['w', -1], ['e', 1]]) { const [x, z] = at(sd * bw / 2, 0); S_(k, box, inC, x, rh / 2, z, { sx: 0.04, sy: len, sz: 2.3 * TS - 0.12, ry: r, rz: sd * ang, ord: 'YXZ', shade: 0.1 }); }
            const [bx, bz] = at(0, -(1.15 * TS - 0.07)); S_('n', prism, inC, bx, 0.01, bz, { sx: 0.93 * TS, sy: 0.88 * TS, sz: 0.04, ry: r, shade: 0.06 });
            const [fx2, fz2] = at(0, 1.15 * TS - 0.07); S_('s', prism, inC, fx2, 0.01, fz2, { sx: 0.93 * TS, sy: 0.88 * TS, sz: 0.04, ry: r, shade: 0.06 });
            const [dx2, dz2] = at(0, 1.15 * TS - 0.1); S_('s', prism, dark, dx2, 0.01, dz2, { sx: 0.4 * TS, sy: 0.6 * TS, sz: 0.04, ry: r, shade: 0.04 }); }
          // v1.43.0 รายละเอียดสมจริงขึ้น: ตะเข็บผ้า · เสาหลัง/คานสัน · ขอบพื้นกันน้ำ · ช่องระบายอากาศมุ้ง · ไฟสายประดับ · ของใช้เล็ก ๆ · วงแสงบนพื้น
          const tx2 = [];
          { const bw = 0.82 * TS - 0.04; const rh = 1.35 * TS - 0.06; const len = Math.hypot(bw, rh); const ang = Math.atan2(bw, rh); const seam = '#' + c.clone().multiplyScalar(0.66).getHexString();
            for (const [k, sd] of [['w', -1], ['e', 1]]) for (const dz of [-2.3, -1.15, 0, 1.15, 2.3].map((v) => v * TS / 3)) { const [x, z] = at(sd * bw / 2, dz); S_(k, box, seam, x, rh / 2, z, { sx: 0.056, sy: len * 0.98, sz: 0.035, ry: r, rz: sd * ang, ord: 'YXZ', shade: 0.04 }); }
            for (const [k, sd] of [['w', -1], ['e', 1]]) { const [x, z] = at(sd * (bw - 0.14), 0); S_(k, box, seam, x, 0.22, z, { sx: 0.05, sy: 0.04, sz: 2.3 * TS - 0.2, ry: r, rz: sd * ang, ord: 'YXZ', shade: 0.04 }); }   // แถบชายผ้า
            const [vx, vz] = at(0, -(1.15 * TS - 0.1)); S_('n', box, '#2A2E33', vx, rh * 0.62, vz, { sx: 0.7, sy: 0.42, sz: 0.05, ry: r, shade: 0.02 }); S_('n', box, seam, vx, rh * 0.62 + 0.23, vz, { sx: 0.78, sy: 0.04, sz: 0.06, ry: r });   // ช่องมุ้งระบายอากาศ
            const [px3, pz3] = at(0, -(1.15 * TS - 0.2)); I_(cyl8, '#B9B2A2', px3, rh / 2, pz3, { sx: 0.035, sy: rh, sz: 0.035, shade: 0.1 });   // เสาหลัง
            I_(cyl8, '#B9B2A2', X, rh - 0.06, Z, { sx: 0.03, sy: 2.3 * TS - 0.3, sz: 0.03, rx: Math.PI / 2, ry: r, ord: 'YXZ', shade: 0.1 });   // คานสัน
            // ขอบพื้นกันน้ำ (ยกขอบเข้มรอบพื้น)
            for (const sd of [-1, 1]) { const [x, z] = at(sd * (HWt + 0.02), 0); I_(box, '#4E3F2E', x, 0.06, z, { sx: 0.06, sy: 0.08, sz: 2 * HLt, ry: r, shade: 0.05 }); }
            { const [x, z] = at(0, -HLt - 0.02); I_(box, '#4E3F2E', x, 0.06, z, { sx: 2 * HWt, sy: 0.08, sz: 0.06, ry: r, shade: 0.05 }); }
            // ไฟสายประดับตามสันเต็นท์ (หย่อนเป็นช่วง) — หลอดเล็ก + แสงเรืองอ่อน
            const bulbs = ['#FFD27A', '#FFB86B', '#FFE7A8'];
            for (let k = 0; k < 9; k += 1) { const dz = (-2.8 + k * 0.7) * TS / 3; const sag = 0.16 * Math.abs(Math.sin(((k + 0.5) * Math.PI) / 2)); const [x, z] = at(0.18 * (k % 2 ? 1 : -1), dz);
              I_(ball, bulbs[k % 3], x, rh - 0.32 - sag, z, { sx: 0.045, sy: 0.06, sz: 0.045, shade: 0 }); if (k % 2 === 0) lampGlow(x, rh - 0.32 - sag, z, 0.42, bulbs[k % 3]); }   // แสงเรืองเฉพาะหลอดเว้นหลอด (ประหยัด draw call)
            for (let k = 0; k < 8; k += 1) { const dz = (-2.45 + k * 0.7) * TS / 3; const [x, z] = at(0, dz); I_(box, '#3A3330', x, rh - 0.27 - 0.08 * Math.abs(Math.sin(k)), z, { sx: 0.012, sy: 0.012, sz: 0.72 * TS / 3, ry: r }); } }
          if (!P3) { const [x, z] = at(1.25, 2.2); I_(cyl8, '#E8E1D0', x, 0.4, z + 0.05, { sx: 0.06, sy: 0.1, sz: 0.06, shade: 0.04 }); I_(cyl8, '#5A3B26', x, 0.47, z + 0.05, { sx: 0.045, sy: 0.02, sz: 0.045 }); }   // แก้วกาแฟบนกล่อง
          if (!P3) for (const sd of [-1, 1]) { const [zx, zz] = at(sd * 1.55 + sd * 0.38, -0.5); I_(box, '#2A2A2A', zx, 0.19, zz, { sx: 0.02, sy: 0.02, sz: 2.2, ry: r }); }   // ซิปถุงนอน
          if (!P3) { const [x, z] = at(-1.55, 0.95); I_(box, '#E9DFC8', x, 0.3, z, { sx: 0.5, sy: 0.04, sz: 0.36, ry: r + 0.4, shade: 0.03 }); I_(box, '#3E6FB5', x, 0.33, z, { sx: 0.34, sy: 0.02, sz: 0.04, ry: r + 0.4 }); }   // สมุดบันทึกคำศัพท์ + ปากกา
          floorGlow(tx2, X, 0.06, Z, 2.4, '#FFC37A', 0.32);
          { const [x, z] = at(0, 1.15 * TS + 0.6); floorGlow(tx2, x, 0.04, z, 1.0, '#FFC37A', 0.14); }   // แสงลอดประตูออกมาข้างนอก
          const ig = glows.slice(g0);
          // ชนผนังจริง (เว้นช่องประตูด้านหน้า กว้าง 1.4 ม.)
          const chain = (a, b) => { const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.3)); for (let k = 0; k <= n; k += 1) { const u = k / n; const [x, z] = at(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u); solids.push({ x, z, r: 0.17 }); } };
          chain([-HWt, -HLt], [HWt, -HLt]); chain([-HWt, -HLt], [-HWt, HLt]); chain([HWt, -HLt], [HWt, HLt]); chain([-HWt, HLt], [-0.7, HLt]); chain([0.7, HLt], [HWt, HLt]);
          registerBuilding({ X, Z, r, hw: HWt + 0.1, d0: -HLt - 0.1, d1: HLt + 0.1, shell: [], roof: troof, inner: tin, sides: tsd, hideNear: true, glows: ig, extra: tx2, wallMin: 0.12, cut: 1 });
          const [lx, lz] = at(1.05 * TS, 1.5 * TS);   // เสาตะเกียง
          if (putProp('lantern_post', list, lx, 0, lz, 0)) { lampGlow(lx, 1.09, lz + 0.28, 0.8); solids.push({ x: lx, z: lz, r: 0.14 }); }
          else {
            addTo(box, '#3A2A1E', lx, 0.6, lz, { sx: 0.05, sy: 1.2, sz: 0.05 }); addTo(box, '#3A2A1E', lx, 1.18, lz + 0.1, { sx: 0.04, sy: 0.04, sz: 0.22 });
            addTo(box, '#F2D9A0', lx, 1.06, lz + 0.2, { sx: 0.1, sy: 0.14, sz: 0.1, shade: 0 }); lampGlow(lx, 1.06, lz + 0.2, 0.75);
          }
        }
        { const X = toX(P.camp.table.x); const Z = toZ(P.camp.table.y);   // โต๊ะปิกนิก
          if (!putProp('picnic_table', list, X, 0, Z, 0.2)) {
          addTo(box, '#9A6A40', X, 0.74, Z, { sx: 1.7, sy: 0.06, sz: 0.75, ry: 0.2 });
          for (const k of [-0.62, 0.62]) { const [bx, bz] = rot(X, Z, 0.2, 0, k); addTo(box, '#8A5A34', bx, 0.44, bz, { sx: 1.7, sy: 0.05, sz: 0.28, ry: 0.2 }); }
          for (const k of [-0.65, 0.65]) { const [lx, lz] = rot(X, Z, 0.2, k, 0); addTo(box, '#5E3B22', lx, 0.37, lz, { sx: 0.07, sy: 0.74, sz: 1.5, ry: 0.2 }); }
          addTo(cyl8, '#E8452E', X - 0.3, 0.83, Z + 0.05, { sx: 0.09, sy: 0.12, sz: 0.09 }); addTo(box, '#F4EBD2', X + 0.35, 0.8, Z - 0.05, { sx: 0.4, sy: 0.04, sz: 0.3, ry: 0.5 });
          }
          solids.push({ x: X, z: Z, r: 1.0 });
        }
        { const [A0, B0] = P.camp.hammock; const ax = toX(A0.x); const az = toZ(A0.y); const bx = toX(B0.x); const bz = toZ(B0.y);   // เปลญวนระหว่างต้นไม้
          for (const [x, z] of [[ax, az], [bx, bz]]) { addTo(trunk, '#5A3B26', x, 1.3, z, { sx: 1.2, sy: 2.6, sz: 1.2 }); addTo(leaf, '#3F7A3A', x, 3.0, z, { sx: 1.2, sy: 1.0, sz: 1.2, jitter: 0.2 }); solids.push({ x, z, r: 0.35 }); }
          const ry = Math.atan2(bx - ax, bz - az); const L = Math.hypot(bx - ax, bz - az);
          for (let i = 0; i <= 10; i += 1) { const u = i / 10; const y = 1.1 - Math.sin(u * Math.PI) * 0.45; addTo(box, i % 2 ? '#E8743A' : '#F2C641', ax + (bx - ax) * u, y, az + (bz - az) * u, { sx: 0.55, sy: 0.04, sz: L / 10 + 0.02, ry, shade: 0.06 }); }
          solids.push({ x: (ax + bx) / 2, z: (az + bz) / 2, r: 0.5 });
        }
        { const X = toX(F.x) + 2.2; const Z = toZ(F.y) - 1.4;   // กองฟืน
          if (!putProp('woodpile', list, X, 0, Z, Math.PI / 2))
          for (let r2 = 0; r2 < 3; r2 += 1) for (let i = 0; i < 4 - r2; i += 1) addTo(cyl8, i % 2 ? '#7A4E2E' : '#8A5D39', X - 0.3 + i * 0.2 + r2 * 0.1, 0.1 + r2 * 0.17, Z, { sx: 0.09, sy: 0.9, sz: 0.09, rx: Math.PI / 2, shade: 0.15 });
          solids.push({ x: X, z: Z, r: 0.5 }); }
      }
      if (P && P.lodge) {   // ---------- บ้านพักไม้ซุง (v1.42.0 แพตช์เดิม: ใหญ่ขึ้น ห้อง 6×4.4 · เข้าไปได้ · อยู่ข้างในเห็นแต่ห้อง) ----------
        P.lodge.cabins.forEach((cb) => {
          const X = toX(cb.x); const Z = toZ(cb.y); const r = cb.r; const at = (dx, dz) => rot(X, Z, r, dx, dz);
          const HW = 3.0; const HD = 2.2; const ROWS = 9;
          const WIN_Y0 = 1.08; const WIN_Y1 = 1.74; const WIN_F = [[-2.32, -1.48], [1.38, 2.22]]; const WIN_S = [-0.78, -0.02];   // ช่องหน้าต่าง (ผนังหน้า: แกน x · ผนังข้าง: แกน z)   // ครึ่งกว้าง/ลึก (ตรงกับ INSIDE ใน services/calm/index.js)
          const EAVE = 0.5 + (ROWS - 1) * 0.27 + 0.26; const RIDGE = EAVE + (HD + 0.05) * 0.833;
          const DOOR = [-0.6, 0.4]; const DC = (DOOR[0] + DOOR[1]) / 2;   // ช่องประตู (แกน x ของบ้าน) สูงถึง y 1.95
          const shell = []; const roofL = []; const inner = []; const tall = []; const decorN = [];   // v1.43.0 (รอบ 6) ของสูงในห้อง (เตาผิง ชั้นหนังสือ ต้นไม้) = mesh แยก จางเองเมื่อบังกล้อง
          const W_ = (g, c, x, y, z, o = {}) => add(g, c, x, y, z, { ...o, to: shell });
          const R_ = (g, c, x, y, z, o = {}) => add(g, c, x, y, z, { ...o, to: roofL });
          const I_ = (g, c, x, y, z, o = {}) => add(g, c, x, y, z, { ...o, to: inner });
          // ---- ฐานหิน · ระเบียง · บันได (ข้างนอก) ----
          for (const [dx, dz] of [[-HW, -HD], [HW, -HD], [-HW, HD + 1.0], [HW, HD + 1.0], [-HW, HD], [HW, HD], [0, -HD], [0, HD]]) { const [x, z] = at(dx, dz); addTo(box, '#8C8A86', x, 0.12, z, { sx: 0.3, sy: 0.24, sz: 0.3, ry: r }); }
          const NP = Math.round((HW * 2) / 0.38); const PW = (HW * 2) / NP;
          for (let i = 0; i < NP; i += 1) { const [x, z] = at(-HW + PW / 2 + i * PW, HD + 0.55); addTo(box, i % 2 ? '#94633B' : '#8A5A34', x, 0.3, z, { sx: PW - 0.02, sy: 0.08, sz: 1.1, ry: r, shade: 0.12 }); }
          for (let i = 0; i < 2; i += 1) { const [x, z] = at(DC, HD + 1.2 + i * 0.22); addTo(box, '#7E5230', x, 0.2 - i * 0.1, z, { sx: 1.3, sy: 0.06, sz: 0.22, ry: r }); }
          for (const sd of [-1, 1]) { const [x, z] = at(sd * (HW - 0.05), HD + 1.0); addTo(box, '#5E3B22', x, 0.75, z, { sx: 0.08, sy: 0.9, sz: 0.08, ry: r }); const [rx2, rz2] = at(sd * (HW - 0.05), HD + 0.55); addTo(box, '#7E5230', rx2, 0.95, rz2, { sx: 0.06, sy: 0.06, sz: 0.95, ry: r }); }
          { const [x, z] = at(2.0, HD + 0.6); addTo(box, '#8A5A34', x, 0.6, z, { sx: 0.5, sy: 0.06, sz: 0.45, ry: r + 0.4 }); addTo(box, '#8A5A34', x, 0.85, z - 0.2, { sx: 0.5, sy: 0.5, sz: 0.05, ry: r + 0.4 }); }   // เก้าอี้โยก
          { const [x, z] = at(-HW + 0.45, HD + 0.2); addTo(box, '#F2D9A0', x, 1.85, z, { sx: 0.12, sy: 0.16, sz: 0.12, ry: r, shade: 0 }); lampGlow(x, 1.85, z, 0.8); }
          // ---- ผนังซุง 9 ชั้น (ผนังหน้าเว้นช่องประตู) + ประตูเปิดค้าง + หน้าต่าง ----
          for (let i = 0; i < ROWS; i += 1) {
            const y = 0.5 + i * 0.27; const col = i % 2 ? '#8A5A34' : '#9A6A40';
            // v1.43.0 (รอบ 7) หน้าต่างจริง: ซุงแถวที่ผ่านช่องหน้าต่างถูกเว้นช่อง (มองเห็นข้างนอกจากในบ้าน และเห็นข้างในจากข้างนอก)
            const cutF = (y > WIN_Y0 && y < WIN_Y1) ? WIN_F : [];
            for (const sd of [-1, 1]) {
              let segs = sd > 0 && y < 1.95 ? [[-HW - 0.15, DOOR[0]], [DOOR[1], HW + 0.15]] : [[-HW - 0.15, HW + 0.15]];
              if (sd > 0) for (const [w0, w1] of cutF) segs = segs.flatMap(([a3, b3]) => (w1 <= a3 || w0 >= b3 ? [[a3, b3]] : [[a3, w0], [w1, b3]].filter(([u, v]) => v - u > 0.02)));
              for (const [a2, b2] of segs) { const [x, z] = at((a2 + b2) / 2, sd * HD); W_(cyl8, col, x, y, z, { sx: 0.14, sy: b2 - a2, sz: 0.14, rz: Math.PI / 2, ry: r, ord: 'YXZ', shade: 0.18 }); }
            }
            for (const sd of [-1, 1]) {
              const ys = y + 0.13; let segs = [[-HD - 0.15, HD + 0.15]];
              if (ys > WIN_Y0 && ys < WIN_Y1) segs = [[-HD - 0.15, WIN_S[0]], [WIN_S[1], HD + 0.15]];
              for (const [a2, b2] of segs) { const [x, z] = at(sd * HW, (a2 + b2) / 2); W_(cyl8, col, x, ys, z, { sx: 0.14, sy: b2 - a2, sz: 0.14, rx: Math.PI / 2, ry: r, ord: 'YXZ', shade: 0.18 }); }
            }
          }
          { const [x, z] = at(DOOR[0] + 0.04, HD - 0.5); if (!putProp('door', shell, x, 0.3, z, r + Math.PI / 2)) W_(box, '#5E3B22', x, 1.1, z, { sx: 0.06, sy: 1.6, sz: 0.95, ry: r }); }   // ประตูเปิดค้างเข้าข้างใน
          { const [x, z] = at(DC, HD); W_(box, '#4A2C18', x, 2.0, z, { sx: DOOR[1] - DOOR[0] + 0.1, sy: 0.08, sz: 0.2, ry: r }); }
          // กรอบหน้าต่าง (ไม้ 4 ด้าน + ขอบหน้าต่างยื่น + เสากลาง) — กระจกใสอยู่ด้านล่าง (mesh แยก โปร่งแสง)
          const winFrame = (cx, cz, alongX, w) => {
            const h = WIN_Y1 - WIN_Y0; const yc = (WIN_Y0 + WIN_Y1) / 2; const T2 = 0.3;
            const o2 = (sx, sy, sz) => (alongX ? { sx, sy, sz, ry: r } : { sx: sz, sy, sz: sx, ry: r });
            const [x, z] = at(cx, cz);
            W_(box, '#4A2C18', x, WIN_Y1 + 0.03, z, o2(w + 0.12, 0.07, T2)); W_(box, '#4A2C18', x, WIN_Y0 - 0.03, z, o2(w + 0.16, 0.07, T2 + 0.1));
            const [l0x, l0z] = alongX ? at(cx - w / 2 - 0.03, cz) : at(cx, cz - w / 2 - 0.03); const [l1x, l1z] = alongX ? at(cx + w / 2 + 0.03, cz) : at(cx, cz + w / 2 + 0.03);
            W_(box, '#4A2C18', l0x, yc, l0z, o2(0.06, h + 0.1, T2)); W_(box, '#4A2C18', l1x, yc, l1z, o2(0.06, h + 0.1, T2));
            W_(box, '#3A2212', x, yc, z, o2(0.04, h, 0.05)); W_(box, '#3A2212', x, yc, z, o2(w, 0.035, 0.05));
          };
          for (const [w0, w1] of WIN_F) winFrame((w0 + w1) / 2, HD, true, w1 - w0);
          for (const sd of [-1, 1]) winFrame(sd * HW, (WIN_S[0] + WIN_S[1]) / 2, false, WIN_S[1] - WIN_S[0]);
          for (const [w0, w1] of WIN_F) { const [gx, gz] = at((w0 + w1) / 2, HD + 0.3); lampGlow(gx, 1.4, gz, 1.0, '#FFB860'); }
          // ---- หลังคาจั่ว + ครอบสัน + ปล่องไฟ ----
          { const [x, z] = at(0, 0); R_(prism, '#8A5A34', x, EAVE, z, { sx: (HD + 0.05) / 0.866, sy: (RIDGE - EAVE) / 1.5, sz: HW * 2 + 0.05, ry: r + Math.PI / 2 }); }
          for (const sd of [-1, 1]) for (let k = 0, dz = 0.21; dz < HD + 0.5; k += 1, dz += 0.42) { const [x, z] = at(0, sd * dz); R_(box, ['#3E5A3A', '#4A6A44', '#35503A'][(k + (sd > 0 ? 1 : 0)) % 3], x, RIDGE + 0.06 - dz * 0.833, z, { sx: HW * 2 + 0.6, sy: 0.07, sz: 0.62, ry: r, rx: sd * 0.695, ord: 'YXZ', shade: 0.1 }); }
          { const [x, z] = at(0, 0); R_(box, '#2E4430', x, RIDGE + 0.08, z, { sx: HW * 2 + 0.7, sy: 0.1, sz: 0.18, ry: r }); }
          { const [x, z] = at(1.2, -HD + 0.3); R_(box, '#8C8A86', x, RIDGE - 0.2, z, { sx: 0.55, sy: 1.5, sz: 0.5, ry: r, shade: 0.2 }); R_(box, '#6E6C68', x, RIDGE + 0.58, z, { sx: 0.65, sy: 0.08, sz: 0.6, ry: r }); }
          // ---- ข้างใน (เห็นทั้งจากประตู/หน้าต่าง และตอนอยู่ข้างใน) ----
          const g0 = glows.length;
          { const [x, z] = at(0, 0); I_(box, '#7E5230', x, 0.3, z, { sx: HW * 2 + 0.2, sy: 0.1, sz: HD * 2 + 0.2, ry: r }); }
          for (let k = 0, n = Math.round((HW * 2) / 0.5); k < n; k += 1) { const [x, z] = at(-HW + 0.25 + k * ((HW * 2) / n), 0); I_(box, k % 2 ? '#8A5A34' : '#94633B', x, 0.356, z, { sx: (HW * 2) / n - 0.02, sy: 0.01, sz: HD * 2, ry: r, shade: 0.06 }); }   // พื้นไม้กระดาน
          const hx2 = [];
          { // กระจกหน้าต่าง: โปร่งแสงอ่อน ๆ (เห็นวิวข้างนอก/ข้างใน) · แสงสะท้อนจาง ๆ
            const gm = new T.MeshBasicMaterial({ color: '#CFE6FF', transparent: true, opacity: 0.16, depthWrite: false, side: T.DoubleSide });
            const yc = (WIN_Y0 + WIN_Y1) / 2; const h = WIN_Y1 - WIN_Y0;
            const pane = (cx, cz, alongX, w) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), gm); const [x, z] = at(cx, cz); m.position.set(x, yc, z); m.rotation.y = r + (alongX ? 0 : Math.PI / 2); m.renderOrder = 2; scene.add(m); hx2.push(m); };
            for (const [w0, w1] of WIN_F) pane((w0 + w1) / 2, HD, true, w1 - w0);
            for (const sd of [-1, 1]) pane(sd * HW, (WIN_S[0] + WIN_S[1]) / 2, false, WIN_S[1] - WIN_S[0]);
          }
          if (hasProps()) {   // v1.43.0 เฟอร์นิเจอร์ 3 มิติที่ออกแบบจริง (Blender) — ตำแหน่ง/ที่นั่ง/การชนเดิมทั้งหมด
            const FL = 0.356; const P_ = (n, dx, dz, ry, o, y = FL, to = inner) => { const [x, z] = at(dx, dz); return putProp(n, to, x, y, z, r + ry, o); };
            const TP = (n, dx, dz, ry, h, rr, o) => { const lst = []; if (!P_(n, dx, dz, ry, o, FL, lst)) return; const [x, z] = at(dx, dz); tall.push({ g: lst, x, z, r: rr, h }); };
            TP('fireplace', 1.2, -HD + 0.32, 0, 3.2, 0.85);
            { const [x, z] = at(1.2, -HD + 0.3); solids.push({ x, z, r: 0.5 }); const [x2, z2] = at(0.75, -HD + 0.3); solids.push({ x: x2, z: z2, r: 0.3 }); const [x3, z3] = at(1.65, -HD + 0.3); solids.push({ x: x3, z: z3, r: 0.3 });
              const [gx, gz] = at(1.2, -HD + 0.5); lampGlow(gx, 0.62, gz, 1.1, '#FF8A3A'); lampGlow(gx, 0.56, gz, 0.55, '#FFE08A'); }
            P_('rug_oval', 1.2, -0.42, 0, { s: 0.85 });
            P_('sofa', 1.2, 0.6, Math.PI);
            for (const k of [0.6, 1.2, 1.8]) { const [cx, cz] = at(k, 0.82); solids.push({ x: cx, z: cz, r: 0.17, seat: true }); }
            P_('coffee_table', 1.2, -0.55, 0); { const [x, z] = at(1.2, -0.55); solids.push({ x, z, r: 0.38 }); }
            P_('bed', -2.2, -1.15, 0);
            for (const dz of [-1.75, -0.95, -0.4]) { const [x, z] = at(-2.2, dz); solids.push({ x, z, r: 0.5 }); }
            P_('nightstand', -1.3, -1.95, 0); { const [x, z] = at(-1.3, -1.95); solids.push({ x, z, r: 0.28 }); const [lx, lz] = at(-1.25, -1.93); lampGlow(lx, FL + 0.75, lz, 0.5); }
            P_('rug_rect', -2.2, 0.32, 0);
            P_('round_table', -1.3, 0.85, 0, { sy: 0.82 });   /* v1.43.0 (รอบ 6) โต๊ะเตี้ยลงให้พอดีตัวละครนั่ง + ย้ายห่างบานประตู (เดิมนั่งแล้วตัวจมบานประตู/ขอบโต๊ะ) */ { const [x, z] = at(-1.3, 0.85); solids.push({ x, z, r: 0.48 }); }
            for (const dx of [-2.1, -0.5]) { P_('stool', dx, 0.85, 0); const [x, z] = at(dx, 0.85); solids.push({ x, z, r: 0.14, seat: true }); }
            TP('bookshelf', HW - 0.2, 1.3, -Math.PI / 2, 2.2, 0.7); { const [x, z] = at(HW - 0.25, 1.3); solids.push({ x, z, r: 0.35 }); const [x2, z2] = at(HW - 0.25, 1.7); solids.push({ x: x2, z: z2, r: 0.3 }); const [x3, z3] = at(HW - 0.25, 0.9); solids.push({ x: x3, z: z3, r: 0.3 }); }
            for (const [dx, dz] of [[HW - 0.42, -HD + 0.42], [-HW + 0.42, HD - 0.45]]) { TP('plant', dx, dz, 0.7, 1.3, 0.35); const [x, z] = at(dx, dz); solids.push({ x, z, r: 0.25 }); }
            // v1.43.0 (รอบ 7) ของติดผนังหลัง = ซ่อนพร้อมผนังตอนกล้องอยู่ฝั่งนั้น (เดิมลอยกลางอากาศเมื่อผนังถูกตัดต่ำ)
            P_('wall_frame', -0.4, -HD + 0.1, 0, {}, 1.55, decorN); P_('wall_frame', -1.3, -HD + 0.1, 0, { s: 0.85 }, 1.6, decorN);
            P_('wall_clock', -0.85, -HD + 0.1, 0, {}, 2.12, decorN);
            P_('sconce', 0.22, -HD + 0.1, 0, {}, 1.55, decorN); { const [sx6, sz6] = at(0.22, -HD + 0.22); lampGlow(sx6, 1.68, sz6, 0.55); }
            P_('rug_rect', DC, HD - 0.45, 0, { s: 0.7 });   // พรมเช็ดเท้า
            // ผ้าม่าน · ที่แขวนเสื้อ · ประตู = อยู่กับผนัง (ตัดพร้อมผนังตอนกล้องอยู่ข้างใน)
            for (const dx of [-1.9, 1.8]) { W_(box, '#4A2C18', ...at(dx, HD - 0.1).flatMap((v, j) => (j ? [1.88, v] : [v])), { sx: 1.15, sy: 0.03, sz: 0.03, ry: r }); for (const sd of [-1, 1]) P_('curtain', dx + sd * 0.48, HD - 0.12, Math.PI, {}, 1.86, shell); }
            for (const sd of [-1, 1]) for (const s2 of [-1, 1]) P_('curtain', sd * (HW - 0.12), -0.4 + s2 * 0.44, sd > 0 ? -Math.PI / 2 : Math.PI / 2, {}, 1.8, shell);
            P_('coat_rack', DOOR[1] + 0.55, HD - 0.1, Math.PI, {}, 1.62, shell);
            floorGlow(hx2, ...at(1.2, -HD + 1.3).flatMap((v, j) => (j ? [0.37, v] : [v])), 1.9, '#FF9A4A', 0.34);
            floorGlow(hx2, ...at(-1.3, -1.5).flatMap((v, j) => (j ? [0.37, v] : [v])), 0.9, '#FFC870', 0.22);
          } else {
            // เตาผิงหิน + ไฟ + หิ้งเตา + ผนังปล่องถึงเพดาน
            { const [x, z] = at(1.2, -HD + 0.3); I_(box, '#8C8A86', x, 1.0, z, { sx: 1.3, sy: 1.3, sz: 0.48, ry: r, shade: 0.25 }); I_(box, '#7E7B77', x, 1.68 + (EAVE - 1.68) / 2, z, { sx: 0.8, sy: EAVE - 1.68, sz: 0.4, ry: r, shade: 0.2 });
              const [ox, oz] = at(1.2, -HD + 0.55); I_(box, '#241E1A', ox, 0.72, oz, { sx: 0.66, sy: 0.52, sz: 0.04, ry: r }); I_(box, '#5E3B22', x, 1.7, z, { sx: 1.45, sy: 0.08, sz: 0.58, ry: r });
              for (let k = 0; k < 3; k += 1) { const [lx, lz] = at(1.0 + k * 0.2, -HD + 0.45); I_(cyl8, '#5A3B26', lx, 0.5, lz, { sx: 0.06, sy: 0.4, sz: 0.06, rz: Math.PI / 2, ry: r + k, ord: 'YXZ' }); }
              const [gx, gz] = at(1.2, -HD + 0.62); lampGlow(gx, 0.66, gz, 1.0, '#FF8A3A'); lampGlow(gx, 0.6, gz, 0.5, '#FFE08A'); solids.push({ x, z, r: 0.5 }); const [x2, z2] = at(0.75, -HD + 0.3); solids.push({ x: x2, z: z2, r: 0.3 }); const [x3, z3] = at(1.65, -HD + 0.3); solids.push({ x: x3, z: z3, r: 0.3 }); }
            // โซฟาหันหน้าเข้าเตา (ที่นั่ง h?a/h?b) + โต๊ะกาแฟ + พรม
            { const [x, z] = at(1.2, 0.55); I_(box, '#7A3E3A', x, 0.47, z, { sx: 1.45, sy: 0.24, sz: 0.6, ry: r, shade: 0.15 }); const [bx, bz] = at(1.2, 0.8); I_(box, '#6A3532', bx, 0.74, bz, { sx: 1.45, sy: 0.46, sz: 0.14, ry: r, shade: 0.15 });
              for (const sd of [-1, 1]) { const [ax, az] = at(1.2 + sd * 0.7, 0.58); I_(box, '#6A3532', ax, 0.62, az, { sx: 0.12, sy: 0.32, sz: 0.62, ry: r }); }
              for (const k of [0.6, 1.2, 1.8]) { const [cx, cz] = at(k, 0.82); solids.push({ x: cx, z: cz, r: 0.17, seat: true }); } }
            { const [x, z] = at(1.2, -0.55); I_(cyl8, '#C8553D', x, 0.362, z, { sx: 1.25, sy: 0.012, sz: 0.85, ry: r, shade: 0.05 }); I_(cyl8, '#E8B04A', x, 0.368, z, { sx: 0.85, sy: 0.012, sz: 0.55, ry: r, shade: 0.05 });
              I_(box, '#8A5A34', x, 0.52, z, { sx: 0.8, sy: 0.05, sz: 0.42, ry: r }); for (const [px2, pz2] of [[-0.35, -0.16], [0.35, -0.16], [-0.35, 0.16], [0.35, 0.16]]) { const [lx, lz] = at(1.2 + px2, -0.55 + pz2); I_(box, '#6B4429', lx, 0.43, lz, { sx: 0.05, sy: 0.16, sz: 0.05, ry: r }); }
              const [mx, mz] = at(1.05, -0.55); I_(cyl8, '#F4EFE2', mx, 0.57, mz, { sx: 0.07, sy: 0.06, sz: 0.07 }); solids.push({ x, z, r: 0.38 }); }
            // เตียง (ที่นั่ง h?c ขอบเตียง) + โต๊ะข้างเตียง + โคม
            { const [x, z] = at(-2.2, -1.3); I_(box, '#7E5230', x, 0.47, z, { sx: 1.15, sy: 0.2, sz: 1.75, ry: r }); I_(box, '#EDE6D6', x, 0.6, z, { sx: 1.08, sy: 0.1, sz: 1.68, ry: r, shade: 0.05 });
              const [qx, qz] = at(-2.2, -1.0); I_(box, '#5B7FC4', qx, 0.67, qz, { sx: 1.1, sy: 0.05, sz: 1.15, ry: r, shade: 0.1 }); const [px, pz] = at(-2.2, -1.95); I_(box, '#FFFFFF', px, 0.7, pz, { sx: 0.75, sy: 0.12, sz: 0.3, ry: r, shade: 0.05 });
              const [hx, hz] = at(-2.2, -2.15); I_(box, '#6B4429', hx, 0.85, hz, { sx: 1.2, sy: 0.85, sz: 0.08, ry: r });
              for (const dz of [-1.75, -0.95]) { const [sx4, sz4] = at(-2.2, dz); solids.push({ x: sx4, z: sz4, r: 0.5 }); }
              const [nx, nz] = at(-1.3, -1.95); I_(box, '#8A5A34', nx, 0.6, nz, { sx: 0.45, sy: 0.5, sz: 0.4, ry: r }); I_(cyl8, '#F2D9A0', nx, 0.98, nz, { sx: 0.09, sy: 0.18, sz: 0.09, shade: 0 }); lampGlow(nx, 1.0, nz, 0.45); solids.push({ x: nx, z: nz, r: 0.28 }); }
            // โต๊ะอาหารกลม + ม้านั่ง 2 ตัว (ที่นั่ง h?d/h?e)
            { const [x, z] = at(-1.3, 0.85); I_(cyl8, '#9A6A40', x, 0.78, z, { sx: 0.48, sy: 0.05, sz: 0.48 }); I_(cyl8, '#6B4429', x, 0.56, z, { sx: 0.07, sy: 0.42, sz: 0.07 }); I_(cyl8, '#6B4429', x, 0.37, z, { sx: 0.25, sy: 0.03, sz: 0.25 });
              I_(cyl8, '#F4EFE2', ...at(-1.45, 0.8).flatMap((v, j) => (j ? [0.82, v] : [v])), { sx: 0.12, sy: 0.02, sz: 0.12 }); I_(cyl8, '#E8452E', ...at(-1.15, 0.9).flatMap((v, j) => (j ? [0.86, v] : [v])), { sx: 0.05, sy: 0.08, sz: 0.05 });
              solids.push({ x, z, r: 0.48 });
              for (const dx of [-2.1, -0.5]) { const [sx5, sz5] = at(dx, 0.85); I_(cyl8, '#8A5A34', sx5, 0.56, sz5, { sx: 0.19, sy: 0.04, sz: 0.19 }); I_(cyl8, '#6B4429', sx5, 0.45, sz5, { sx: 0.05, sy: 0.22, sz: 0.05 }); solids.push({ x: sx5, z: sz5, r: 0.14, seat: true }); } }
            // ชั้นหนังสือ · กระถางต้นไม้ · รูปบนผนัง
            { const [x, z] = at(HW - 0.25, 1.3); I_(box, '#6B4429', x, 1.15, z, { sx: 0.3, sy: 1.6, sz: 1.0, ry: r });
              for (let k = 0; k < 4; k += 1) for (let b3 = 0; b3 < 5; b3 += 1) { const [bx, bz] = at(HW - 0.32, 0.92 + b3 * 0.18); I_(box, ['#B7412E', '#3E7C9A', '#D8A23A', '#4E8A3C', '#8A4FA0'][(b3 + k) % 5], bx, 0.58 + k * 0.38, bz, { sx: 0.18, sy: 0.26, sz: 0.12, ry: r }); }
              solids.push({ x, z, r: 0.35 }); const [x2, z2] = at(HW - 0.25, 1.7); solids.push({ x: x2, z: z2, r: 0.3 }); }
            for (const [dx, dz] of [[HW - 0.4, -HD + 0.4], [-HW + 0.4, HD - 0.4]]) { const [x, z] = at(dx, dz); I_(cyl8, '#B5653A', x, 0.52, z, { sx: 0.2, sy: 0.32, sz: 0.2 }); I_(leaf, '#4E9E43', x, 0.9, z, { sx: 0.3, sy: 0.4, sz: 0.3, jitter: 0.15 }); solids.push({ x, z, r: 0.25 }); }
            for (const [dx, c2] of [[-0.4, '#3E7C9A'], [-1.3, '#D8A23A']]) { const [x, z] = at(dx, -HD + 0.1); I_(box, '#5E3B22', x, 1.55, z, { sx: 0.62, sy: 0.48, sz: 0.03, ry: r }); I_(box, c2, x, 1.55, z, { sx: 0.52, sy: 0.38, sz: 0.04, ry: r, shade: 0.05 }); }
            // v1.43.0 รายละเอียดสมจริงขึ้น (ไม่เพิ่มสิ่งกีดขวางใหม่ — ทุกชิ้นอยู่บนผนัง/บนของเดิม/บนพื้นแบน)
            { // เตาผิง: หินก่อหลายก้อนหลายเฉด + แผ่นหินหน้าเตา + ตะแกรงฟืน + เครื่องมือเขี่ยไฟ + ของบนหิ้ง (นาฬิกา · เทียน · รูปภาพ)
              const st = ['#8C8A86', '#7E7B77', '#9A968F', '#85817B', '#93908A'];
              let q = 0;
              for (let row = 0; row < 8; row += 1) for (let col = 0; col < 5; col += 1) {
                const lx = 0.62 + col * 0.29 + (row % 2 ? 0.14 : 0); const ly = 0.43 + row * 0.155; q += 1;
                if (lx > 1.84 || (lx > 0.8 && lx < 1.6 && ly < 1.02)) continue;
                const [x, z] = at(lx, -HD + 0.545); I_(box, st[(q * 7) % 5], x, ly, z, { sx: 0.25 + ((q * 3) % 4) * 0.012, sy: 0.13, sz: 0.03, ry: r, shade: 0.12 });
              }
              const [hx, hz] = at(1.2, -HD + 0.72); I_(box, '#6F6B66', hx, 0.37, hz, { sx: 1.6, sy: 0.04, sz: 0.42, ry: r, shade: 0.08 });
              for (let k = 0; k < 4; k += 1) { const [gx, gz] = at(0.98 + k * 0.15, -HD + 0.5); I_(box, '#2A2522', gx, 0.58, gz, { sx: 0.025, sy: 0.16, sz: 0.025, ry: r }); }
              { const [tx, tz] = at(1.82, -HD + 0.62); I_(box, '#2A2522', tx, 0.62, tz, { sx: 0.03, sy: 0.55, sz: 0.03, ry: r }); I_(box, '#2A2522', tx, 0.38, tz, { sx: 0.16, sy: 0.02, sz: 0.16, ry: r }); I_(ball, '#B08A3A', tx, 0.92, tz, { sx: 0.035, sy: 0.035, sz: 0.035, shade: 0 }); }
              const [cx, cz] = at(1.2, -HD + 0.36); I_(cyl8, '#4A2C18', cx, 1.86, cz, { sx: 0.13, sy: 0.18, sz: 0.05, rx: Math.PI / 2, ry: r, ord: 'YXZ' }); I_(cyl8, '#F4EFE2', ...at(1.2, -HD + 0.39).flatMap((v, j) => (j ? [1.86, v] : [v])), { sx: 0.1, sy: 0.02, sz: 0.1, rx: Math.PI / 2, ry: r, ord: 'YXZ', shade: 0 });
              I_(box, '#2B2440', ...at(1.2, -HD + 0.405).flatMap((v, j) => (j ? [1.89, v] : [v])), { sx: 0.012, sy: 0.07, sz: 0.01, ry: r, shade: 0 }); I_(box, '#2B2440', ...at(1.21, -HD + 0.405).flatMap((v, j) => (j ? [1.865, v] : [v])), { sx: 0.012, sy: 0.04, sz: 0.01, ry: r + 0.6, shade: 0 });   // เข็มนาฬิกาใกล้เที่ยงคืน
              for (const dx of [0.68, 1.72]) { const [x, z] = at(dx, -HD + 0.36); I_(cyl8, '#F4EBD2', x, 1.82, z, { sx: 0.035, sy: 0.16, sz: 0.035, shade: 0 }); lampGlow(x, 1.93, z, 0.28, '#FFD27A'); }
              const [fx, fz] = at(0.92, -HD + 0.34); I_(box, '#5E3B22', fx, 1.86, fz, { sx: 0.16, sy: 0.2, sz: 0.02, ry: r - 0.1 }); I_(box, '#D8A23A', fx, 1.86, fz, { sx: 0.12, sy: 0.15, sz: 0.025, ry: r - 0.1, shade: 0.04 });
              floorGlow(hx2, ...at(1.2, -HD + 1.3).flatMap((v, j) => (j ? [0.37, v] : [v])), 1.9, '#FF9A4A', 0.32);
            }
            { // โซฟา: หมอนอิง 2 ใบ + ผ้าห่มพาดพนัก · โต๊ะกาแฟ: หนังสือซ้อน + กาน้ำชา
              for (const [dx, c3] of [[0.75, '#E8B04A'], [1.62, '#3E7C9A']]) { const [x, z] = at(dx, 0.68); I_(box, c3, x, 0.7, z, { sx: 0.34, sy: 0.3, sz: 0.1, ry: r, rx: -0.25, ord: 'YXZ', shade: 0.06 }); }
              const [bx, bz] = at(1.7, 0.62); I_(box, '#C8553D', bx, 0.82, bz, { sx: 0.42, sy: 0.04, sz: 0.5, ry: r, rx: 0.5, ord: 'YXZ', shade: 0.06 });
              for (let k = 0; k < 3; k += 1) { const [x, z] = at(1.42, -0.58); I_(box, ['#3E7C9A', '#B7412E', '#4E8A3C'][k], x, 0.565 + k * 0.035, z, { sx: 0.24 - k * 0.02, sy: 0.03, sz: 0.17, ry: r + k * 0.15, shade: 0.04 }); }
              const [tx, tz] = at(1.22, -0.48); I_(ball, '#F4EFE2', tx, 0.6, tz, { sx: 0.08, sy: 0.065, sz: 0.08, shade: 0.05 }); I_(cyl8, '#F4EFE2', tx, 0.67, tz, { sx: 0.025, sy: 0.03, sz: 0.025 });
            }
            { // เตียง: ผ้าห่มพับปลายเตียง · พรมข้างเตียง · โคมข้างเตียงส่องพื้น
              const [x, z] = at(-2.2, -0.62); I_(box, '#C8553D', x, 0.72, z, { sx: 1.12, sy: 0.05, sz: 0.3, ry: r, shade: 0.06 }); I_(box, '#F2C38A', x, 0.745, z, { sx: 1.12, sy: 0.01, sz: 0.06, ry: r });
              const [rx3, rz3] = at(-2.2, -0.05); I_(box, '#D8C8A8', rx3, 0.362, rz3, { sx: 1.3, sy: 0.012, sz: 0.62, ry: r, shade: 0.04 }); I_(box, '#B7412E', rx3, 0.366, rz3, { sx: 1.1, sy: 0.012, sz: 0.06, ry: r });
              floorGlow(hx2, ...at(-1.3, -1.5).flatMap((v, j) => (j ? [0.37, v] : [v])), 0.9, '#FFC870', 0.22);
            }
            { // ผนังหลัง: โคมติดผนัง + นาฬิกาแขวน · ประตู: พรมเช็ดเท้า + ที่แขวนเสื้อ (ติดผนังหน้า ตัดพร้อมผนัง)
              const [sx6, sz6] = at(0.22, -HD + 0.12); I_(box, '#3A2A1E', sx6, 1.55, sz6, { sx: 0.06, sy: 0.18, sz: 0.06, ry: r }); I_(cyl8, '#F2D9A0', sx6, 1.68, sz6 + 0, { sx: 0.07, sy: 0.12, sz: 0.07, shade: 0 }); lampGlow(sx6, 1.7, sz6, 0.55);
              const [kx, kz] = at(-0.85, -HD + 0.1); I_(cyl8, '#5E3B22', kx, 2.1, kz, { sx: 0.17, sy: 0.03, sz: 0.17, rx: Math.PI / 2, ry: r, ord: 'YXZ' }); I_(cyl8, '#F4EFE2', ...at(-0.85, -HD + 0.12).flatMap((v, j) => (j ? [2.1, v] : [v])), { sx: 0.14, sy: 0.02, sz: 0.14, rx: Math.PI / 2, ry: r, ord: 'YXZ', shade: 0 });
              const [mx, mz] = at(DC, HD - 0.45); I_(box, '#6E5233', mx, 0.362, mz, { sx: 0.9, sy: 0.012, sz: 0.48, ry: r, shade: 0.04 });
              const [hx, hz] = at(DOOR[1] + 0.55, HD - 0.1); W_(box, '#5E3B22', hx, 1.62, hz, { sx: 0.7, sy: 0.06, sz: 0.05, ry: r });
              for (const [dx, c4, h4] of [[0.35, '#C8553D', 0.5], [0.65, '#3E6E30', 0.62]]) { const [x, z] = at(DOOR[1] + dx, HD - 0.14); W_(box, c4, x, 1.6 - h4 / 2, z, { sx: 0.16, sy: h4, sz: 0.05, ry: r, shade: 0.06 }); }
            }
            // ผ้าม่านหน้าต่าง (ด้านใน · อยู่กับผนังจึงตัดพร้อมผนัง) — หน้าต่างหน้า 2 บาน + ข้าง 2 บาน
            for (const dx of [-1.9, 1.8]) { const [x, z] = at(dx, HD - 0.1); W_(box, '#4A2C18', x, 1.86, z, { sx: 1.15, sy: 0.03, sz: 0.03, ry: r });
              for (const sd of [-1, 1]) { const [cx, cz] = at(dx + sd * 0.5, HD - 0.12); W_(box, '#B8543F', cx, 1.4, cz, { sx: 0.2, sy: 0.9, sz: 0.03, ry: r, shade: 0.08 }); } }
            for (const sd of [-1, 1]) { const [x, z] = at(sd * (HW - 0.1), -0.4); W_(box, '#4A2C18', x, 1.8, z, { sx: 0.03, sy: 0.03, sz: 1.0, ry: r });
              for (const s2 of [-1, 1]) { const [cx, cz] = at(sd * (HW - 0.12), -0.4 + s2 * 0.44); W_(box, '#B8543F', cx, 1.4, cz, { sx: 0.03, sy: 0.8, sz: 0.16, ry: r, shade: 0.08 }); } }
          }
          { const [x, z] = at(DC, HD + 0.9); floorGlow(hx2, x, 0.36, z, 1.0, '#FFC37A', 0.16); }   // แสงลอดประตูบนระเบียง
          const ig = glows.slice(g0);   // แสงเรืองของข้างใน (เตาผิง/โคม) → เห็นในโหมดข้างใน
          // ---- ชนผนังจริง (วงเล็กเรียงตามแนวผนัง เว้นช่องประตู) + ราวระเบียงด้านข้าง ----
          const chain = (a2, b2) => { const n = Math.max(1, Math.ceil(Math.hypot(b2[0] - a2[0], b2[1] - a2[1]) / 0.3)); for (let k = 0; k <= n; k += 1) { const u = k / n; const [x, z] = at(a2[0] + (b2[0] - a2[0]) * u, a2[1] + (b2[1] - a2[1]) * u); solids.push({ x, z, r: 0.17 }); } };
          chain([-HW, -HD], [HW, -HD]); chain([-HW, -HD], [-HW, HD]); chain([HW, -HD], [HW, HD]);
          chain([-HW, HD], [DOOR[0] - 0.08, HD]); chain([DOOR[1] + 0.08, HD], [HW, HD]);
          for (const sd of [-1, 1]) chain([sd * (HW - 0.05), HD + 0.2], [sd * (HW - 0.05), HD + 1.0]);
          registerBuilding({ X, Z, r, hw: HW + 0.1, d0: -HD - 0.1, d1: HD + 0.1, shell, roof: roofL, inner, tall, decor: { n: decorN }, glows: ig, extra: hx2, wallMin: 0.18, cut: 0.3, split: true });
          floors.push({ X, Z, r, hw: HW + 0.15, d0: -HD - 0.15, d1: HD + 1.05, h: 0.33, step: { cx: DC, hw: 0.65, d1: HD + 1.4, h: 0.17 } });
        });
      }
      if (P && P.fall) {   // ---------- น้ำตก: หน้าผาหิน · ม่านน้ำ · ละออง · ฟอง · แอ่งน้ำ (ลุยได้) · ลำธารลงทะเลสาบ ----------
        const PX = POOL.X; const PZ = POOL.Z;
        // หน้าผา: ผนังหินเป็นชั้น ๆ ตามแนว Z ทางตะวันออกของแอ่ง (โค้งเข้าหาแอ่งที่ปลาย) · เว้นร่องตรงกลางให้น้ำตกไหลผ่าน · หินสีอ่อนชื้น + มอส
        const rocks = ['#8E8A82', '#9C978E', '#7F7B74', '#A6A196'];
        let ri = 0;
        for (let dz = -6.5; dz <= 6.6; dz += 1.05) {
          const notch = Math.abs(dz - 0.6) < 0.9; const xb = PX + 5.1 + Math.abs(dz) * 0.18 + (notch ? 0.9 : 0);
          for (let lv = 0; lv < 4; lv += 1) {
            ri += 1; const h = 1.7 + rnd(ri + 702) * 0.6; const y = 0.85 + lv * 1.75; const x = xb + lv * 0.28 + (rnd(ri + 701) - 0.5) * 0.5;
            addTo(ball, rocks[ri % 4], x, y, PZ + dz + (rnd(ri + 705) - 0.5) * 0.3, { sx: 1.25 + rnd(ri + 703) * 0.5, sy: h * 0.62, sz: 0.75 + rnd(ri + 704) * 0.3, jitter: 0.22, shade: 0.18 });
            if (lv === 3 || rnd(ri + 706) > 0.7) addTo(ball, '#5E8A48', x - 0.2, y + h * 0.52, PZ + dz, { sx: 0.9, sy: 0.22, sz: 0.65, jitter: 0.3, shade: 0.12 });
          }
          if (!notch) { solids.push({ x: xb, z: PZ + dz, r: 0.95 }); occ.push({ x: xb, z: PZ + dz, r: 1.0, h: 8 }); }
        }
        solids.push({ x: PX + 5.9, z: PZ + 0.6, r: 0.9 });   // หลังม่านน้ำ
        // v1.43.0 (P0) กันเดินเข้าไปในม่านน้ำตก/ฟองที่ฐาน: แนวหินใต้น้ำหน้าม่านน้ำ (ตัวละครหยุดก่อนถึงน้ำตก ~0.6 ม.)
        for (const dz of [-1.1, -0.55, 0.05, 0.6, 1.15, 1.75]) solids.push({ x: PX + 4.55, z: PZ + dz, r: 0.62 });
        for (const dz of [-0.85, 2.05]) solids.push({ x: PX + 5.1, z: PZ + dz, r: 0.7 });
        addTo(box, '#7A766F', PX + 7.6, 3.1, PZ, { sx: 3.0, sy: 6.2, sz: 13.4, shade: 0.1 });   // แกนหน้าผาด้านหลัง (ไม่เห็นช่องว่าง)
        addTo(ball, '#5E8A48', PX + 7.4, 6.6, PZ, { sx: 2.2, sy: 0.9, sz: 7.4, jitter: 0.2, shade: 0.12 });   // ยอดผาหญ้า
        for (let i = 0; i < 6; i += 1) { const x = PX + 7 + rnd(i + 720) * 1.6; const z = PZ - 5 + i * 2.1; if (Math.abs(z - PZ - 0.6) < 1.2) continue; addTo(trunk, '#4A3524', x, 8.2, z, { sx: 1.0, sy: 2, sz: 1.0 }); addTo(pine, '#2F5A3A', x, 10.2, z, { sx: 1.1, sy: 2.6, sz: 1.1 }); }   // สนบนหน้าผา
        // แอ่งน้ำ: พื้นแอ่ง (เข้ม) + ผิวน้ำ shader (ระลอกจากจุดน้ำตก · สะท้อนสีฟ้าตามเวลา) + หินขอบแอ่ง (เว้นทางลงฝั่งตะวันตกและปากลำธารด้านเหนือ)
        const ell = (rx, rz, y, mat) => { const N = 64; const vp = [PX, y, PZ]; const ix = []; for (let i = 0; i < N; i += 1) { const t = (i / N) * Math.PI * 2; const wob = 1 + Math.sin(t * 5 + 0.7) * 0.03; vp.push(PX + Math.cos(t) * rx * wob, y, PZ + Math.sin(t) * rz * wob); ix.push(0, ((i + 1) % N) + 1, i + 1); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(vp, 3)); g.setIndex(ix); g.computeVertexNormals(); const m = new T.Mesh(g, mat); scene.add(m); return m; };
        ell(POOL.rx + 0.35, POOL.rz + 0.3, 0.012, new T.MeshLambertMaterial({ color: '#4E5A4E' }));
        const poolMat = new T.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: { uT: time, ...DAY, uFall: { value: new T.Vector3(PX + 4.4, 0, PZ + 0.6) } },
          vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
          fragmentShader: `uniform float uT; uniform vec3 uFall; uniform vec3 uDeep; varying vec3 vW; ${SKYFN}
            void main(){ vec2 d = vW.xz - uFall.xz; float r = length(d);
              float ring = sin(r * 7.0 - uT * 4.0) * 0.5 + 0.5; ring *= smoothstep(4.5, 0.4, r);
              float n = sin(vW.x * 3.1 + uT * 1.3) * sin(vW.z * 2.7 - uT * 1.1);
              vec3 sky = skyCol(normalize(vec3(n * 0.08, 0.6, -0.8)));
              vec3 c = mix(uDeep * 1.6 + vec3(0.0, 0.12, 0.12), sky, 0.45) + vec3(0.85, 0.95, 1.0) * (ring * 0.18 + smoothstep(1.4, 0.2, r) * 0.35);
              gl_FragColor = vec4(c, 0.86); }` });
        ell(POOL.rx, POOL.rz, 0.05, poolMat);
        for (let i = 0; i < 30; i += 1) { const t = (i / 30) * Math.PI * 2; if (Math.abs(t - Math.PI) < 0.42 || Math.abs(t - Math.PI * 1.5) < 0.26) continue; addTo(ball, rocks[i % 4], PX + Math.cos(t) * (POOL.rx + 0.25), 0.08, PZ + Math.sin(t) * (POOL.rz + 0.2), { sx: 0.38 + rnd(i + 760) * 0.25, sy: 0.18 + rnd(i + 761) * 0.12, sz: 0.32, jitter: 0.25, shade: 0.25 }); }
        for (const [dx, dz] of [[-1.8, 0.9], [0.6, -1.2], [-0.6, 1.6]]) addTo(ball, '#7D7A74', PX + dx, 0.08, PZ + dz, { sx: 0.4, sy: 0.16, sz: 0.34, jitter: 0.2 });   // หินโผล่กลางแอ่ง (ตกแต่ง)
        // ม่านน้ำตก: แผ่นโค้ง 2 ชั้น (หลังทึบกว่า) ไหลลงด้วย noise · ขอบจาง
        const fallMat = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, fog: false, uniforms: { uT: time, uStar: DAY.uStar },
          vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
          fragmentShader: `uniform float uT; uniform float uStar; varying vec2 vU; ${NOISE}
            void main(){ float y = vU.y; float sp = 0.9 + (1.0 - y) * 1.6;
              float s1 = vn(vec2(vU.x * 18.0, y * 3.0 + uT * sp)); float s2 = vn(vec2(vU.x * 40.0 + 3.0, y * 6.0 + uT * sp * 1.4));
              float streak = smoothstep(0.35, 0.95, s1 * 0.6 + s2 * 0.5);
              float edge = smoothstep(0.0, 0.14, vU.x) * smoothstep(1.0, 0.86, vU.x);
              vec3 c = mix(vec3(0.62, 0.8, 0.9), vec3(1.0), streak) * (0.65 + 0.35 * (1.0 - uStar * 0.55));
              gl_FragColor = vec4(c, edge * (0.55 + 0.45 * streak) * smoothstep(0.0, 0.06, y)); }` });
        for (const [off, wd, al] of [[0, 2.3, 1], [-0.25, 2.0, 0.7]]) {
          const g = new T.PlaneGeometry(wd, 7.0, 6, 24); const pa = g.attributes.position;
          for (let i = 0; i < pa.count; i += 1) { const y = pa.getY(i); const u = (y + 3.5) / 7; pa.setZ(i, Math.pow(u, 3) * 0.55 + Math.sin(pa.getX(i) * 2) * 0.05); }   // ลาดออกจากหน้าผาที่ปากน้ำตก
          g.computeVertexNormals();
          const m = new T.Mesh(g, al < 1 ? fallMat.clone() : fallMat); if (al < 1) { m.material.uniforms = { uT: time, uStar: DAY.uStar }; }
          m.position.set(PX + 5.05 + off, 3.55, PZ + 0.6); m.rotation.y = -Math.PI / 2 + 0.12; m.renderOrder = 1; scene.add(m);
        }
        addTo(box, '#7FA6B8', PX + 6.2, 7.2, PZ + 0.6, { sx: 2.6, sy: 0.12, sz: 2.0, shade: 0 });   // ลำน้ำบนหน้าผา
        // ละอองน้ำ + ฟองที่ฐาน (เคลื่อนใน shader)
        {
          const n = 160; const sd = new Float32Array(n * 4); for (let i = 0; i < n * 4; i += 1) sd[i] = rnd(i + 990);
          const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aS', new T.BufferAttribute(sd, 4));
          const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: { uT: time, uC: { value: new T.Vector3(PX + 4.4, 0.1, PZ + 0.6) }, uPR: { value: renderer.getPixelRatio() } },
            vertexShader: 'attribute vec4 aS; uniform float uT; uniform vec3 uC; uniform float uPR; varying float vA;'
              + ' void main(){ float ph = fract(aS.x + uT * (0.18 + aS.y * 0.2)); float a = aS.z * 6.2831;'
              + ' vec3 p = uC + vec3(cos(a) * (0.3 + ph * 1.6) - ph * 0.4, ph * (1.2 + aS.w * 1.6), sin(a) * (0.3 + ph * 1.4));'
              + ' vA = smoothstep(0.0, 0.15, ph) * (1.0 - ph) * 0.55; vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_PointSize = (60.0 + aS.w * 90.0) * uPR * (0.6 + ph) / -mv.z; gl_Position = projectionMatrix * mv; }',
            fragmentShader: 'varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(0.93, 0.97, 1.0, vA * smoothstep(0.5, 0.0, d)); }' });
          const pts = new T.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 2; scene.add(pts);
        }
        for (let i = 0; i < 7; i += 1) { const a = (i / 7) * Math.PI * 2; addTo(ball, '#F4F8FA', PX + 4.3 + Math.cos(a) * 0.55, 0.08, PZ + 0.6 + Math.sin(a) * 0.75, { sx: 0.45, sy: 0.12, sz: 0.4, jitter: 0.3, shade: 0 }); }
        // ลำธาร: แอ่ง → ทะเลสาบ (น้ำไหล) + หินสองฝั่ง
        {
          const z0 = PZ - POOL.rz + 0.2; const z1 = -5.2; const g = new T.PlaneGeometry(1.3, z0 - z1, 1, 12); g.rotateX(-Math.PI / 2);
          const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: { uT: time, ...DAY },
            vertexShader: 'varying vec2 vU; varying vec3 vW; void main(){ vU = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
            fragmentShader: `uniform float uT; uniform vec3 uDeep; varying vec2 vU; varying vec3 vW; ${SKYFN} ${NOISE}
              void main(){ float f = vn(vec2(vU.x * 6.0, vU.y * 10.0 - uT * 1.6)); vec3 c = mix(uDeep * 1.6 + vec3(0.0, 0.12, 0.12), skyCol(vec3(0.0, 0.6, -0.8)), 0.4) + vec3(0.9) * smoothstep(0.62, 0.9, f) * 0.35;
                gl_FragColor = vec4(c, 0.85 * smoothstep(0.0, 0.18, vU.x) * smoothstep(1.0, 0.82, vU.x)); }` });
          const st = new T.Mesh(g, m); st.position.set(PX - 0.2, 0.04, (z0 + z1) / 2); scene.add(st);
          for (let z = z1 + 0.4; z < z0; z += 0.55) for (const sd of [-1, 1]) addTo(ball, rocks[Math.floor(rnd(Math.round(z * 10 + sd)) * 4)], PX - 0.2 + sd * (0.8 + rnd(Math.round(z * 20 + sd)) * 0.2), 0.08, z, { sx: 0.3, sy: 0.16, sz: 0.28, jitter: 0.2 });
          // สะพานไม้ข้ามลำธาร (เดินข้ามได้ — ไม่มีวงชน)
          for (let i = 0; i < 6; i += 1) addTo(box, i % 2 ? '#8C6440' : '#9A6E47', PX - 0.2 - 0.85 + i * 0.34, 0.14, z1 + 1.9, { sx: 0.32, sy: 0.06, sz: 1.1 });
        }
      }
      /* ---------- v1.42.0 (แพตช์เดิม) มินิเกม: ป้าย + ของประกอบที่จุดเล่น (ตำแหน่งจากเซิร์ฟเวอร์ world.mg.places) ---------- */
      const MGP = w.mg && w.mg.places;
      if (MGP) {
        if (MGP.skip) {   // ลานหินริมน้ำ: กองหินแบน + หินก้อนใหญ่ให้ยืน
          const X = toX(MGP.skip.x); const Z = toZ(MGP.skip.y);
          for (let i = 0; i < 7; i += 1) addTo(ball, ['#8D8A86', '#A3A09B', '#7C7975'][i % 3], X - 1.1 + (i % 3) * 0.16, 0.05 + Math.floor(i / 3) * 0.07, Z + 0.35 + (i % 2) * 0.1, { sx: 0.2, sy: 0.045, sz: 0.15, ry: i, shade: 0.2 });
          addTo(ball, '#7E7B77', X - 0.4, 0.02, Z - 0.5, { sx: 0.8, sy: 0.14, sz: 0.55, jitter: 0.25, shade: 0.25 });
          solids.push({ x: X - 1.0, z: Z + 0.4, r: 0.35 });
        }
        if (MGP.fly) {   // ทุ่งหิ่งห้อย: ตอไม้ + โหลแก้วเรืองแสง (สว่างตอนค่ำ)
          const X = toX(MGP.fly.x); const Z = toZ(MGP.fly.y);
          addTo(trunk, '#6B4A31', X + 1.1, 0.22, Z - 0.2, { sx: 2.6, sy: 0.44, sz: 2.6, shade: 0.2 }); addTo(cyl8, '#C9A27A', X + 1.1, 0.45, Z - 0.2, { sx: 0.4, sy: 0.02, sz: 0.4 });
          addTo(cyl8, '#F6E7A8', X + 1.1, 0.6, Z - 0.2, { sx: 0.13, sy: 0.28, sz: 0.13, shade: 0 }); addTo(cyl8, '#8A6A44', X + 1.1, 0.76, Z - 0.2, { sx: 0.14, sy: 0.04, sz: 0.14 });
          lampGlow(X + 1.1, 0.62, Z - 0.2, 0.9);
          for (let i = 0; i < 5; i += 1) lampGlow(X + 1.1 + (rnd(i + 701) - 0.5) * 3, 0.6 + rnd(i + 707) * 0.9, Z - 0.2 + (rnd(i + 713) - 0.5) * 2.4, 0.22);
          solids.push({ x: X + 1.1, z: Z - 0.2, r: 0.45 });
        }
        if (MGP.boat) {   // ท่าเรือกระดาษ: ลังไม้ + เรือกระดาษ 3 ลำ + ไม้กระดานยื่นลงลำธาร
          const X = toX(MGP.boat.x); const Z = toZ(MGP.boat.y);
          addTo(box, '#9A6E47', X - 0.7, 0.22, Z + 0.6, { sx: 0.6, sy: 0.44, sz: 0.5, shade: 0.15 });
          for (let i = 0; i < 3; i += 1) {
            const bx = X - 0.88 + i * 0.18; const by = 0.5; const bz = Z + 0.6 + (i % 2) * 0.06;
            addTo(box, '#F7F4EC', bx, by, bz, { sx: 0.16, sy: 0.04, sz: 0.07, shade: 0.05 }); addTo(pine, '#FFFFFF', bx, by + 0.06, bz, { sx: 0.05, sy: 0.09, sz: 0.035, shade: 0.05 });
          }
          for (let i = 0; i < 4; i += 1) addTo(box, i % 2 ? '#8C6440' : '#9A6E47', X + 0.45 + i * 0.03, 0.1, Z - 0.35 + i * 0.22, { sx: 0.7, sy: 0.05, sz: 0.2 });
          solids.push({ x: X - 0.7, z: Z + 0.6, r: 0.4 });
        }
        if (MGP.board && P && P.camp) {   // โต๊ะปิกนิก: กระดาน XO บนโต๊ะ + ป้าย
          const X = toX(P.camp.table.x); const Z = toZ(P.camp.table.y);
          const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d');
          g.fillStyle = '#E9D7B0'; g.fillRect(0, 0, 128, 128); g.strokeStyle = '#6B4A2B'; g.lineWidth = 5;
          for (const v of [44, 84]) { g.beginPath(); g.moveTo(v, 10); g.lineTo(v, 118); g.stroke(); g.beginPath(); g.moveTo(10, v); g.lineTo(118, v); g.stroke(); }
          g.lineWidth = 7; g.strokeStyle = '#C0392B'; g.beginPath(); g.moveTo(16, 16); g.lineTo(36, 36); g.moveTo(36, 16); g.lineTo(16, 36); g.stroke();
          g.strokeStyle = '#2E6FB5'; g.beginPath(); g.arc(64, 64, 11, 0, Math.PI * 2); g.stroke();
          const tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace;
          const bd = new T.Mesh(new T.PlaneGeometry(0.5, 0.5), new T.MeshLambertMaterial({ map: tex })); bd.rotation.set(-Math.PI / 2, 0.2, 0, 'YXZ');   // หมุนตามโต๊ะ (0.2) แล้ววางราบ
          bd.position.set(X - 0.02, 0.775, Z); bd.receiveShadow = true; scene.add(bd);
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
      if (w.pier) {   // v1.42.0 (แพตช์เดิม) สะพานไม้ยาวยื่นลงทะเลสาบ (จุดปล่อยโคม) · เสาโคมเล็กสองข้าง (ติดไฟตอนค่ำ)
        const X = (toX(w.pier.x0) + toX(w.pier.x1)) / 2; const z0 = toZ(w.pier.y1); const z1 = toZ(w.pier.y0) - 0.35; const n = Math.ceil((z0 - z1) / 0.3);
        for (let k = 0; k <= n; k += 1) addTo(box, k % 2 ? '#8C6440' : '#9A6E47', X, 0.05, z0 + 0.1 - k * 0.3, { sx: 1.3, sy: 0.07, sz: 0.28, shade: 0.25 });
        addTo(box, '#9A6E47', X, 0.05, z1 - 0.2, { sx: 2.2, sy: 0.07, sz: 1.2, shade: 0.2 });   // ลานปลายสะพาน
        for (let zz = z0 - 0.6; zz > z1 - 0.6; zz -= 1.3) for (const dx of [-0.62, 0.62]) addTo(trunk, '#4E3524', X + dx, -0.25, zz, { sx: 0.5, sy: 0.7, sz: 0.5 });
        for (let zz = z0 - 1.2; zz > z1; zz -= 2.0) for (const dx of [-0.66, 0.66]) {
          addTo(trunk, '#3A2A1E', X + dx, 0.45, zz, { sx: 0.22, sy: 0.9, sz: 0.22 }); addTo(box, '#F2D9A0', X + dx, 0.98, zz, { sx: 0.16, sy: 0.2, sz: 0.16 });
          const gl = new T.Sprite(new T.SpriteMaterial({ map: glowTex, blending: T.AdditiveBlending, depthWrite: false, transparent: true })); gl.position.set(X + dx, 0.98, zz); gl.scale.set(0.9, 0.9, 1); gl.userData.ph = zz; scene.add(gl); glows.push(gl);
        }
      }
      if (w.lantern) {   // v1.42.0 (แพตช์เดิม) ร้านโคมลอย — แยกกลุ่ม แสดงเฉพาะช่วงเปิด (calm.js สั่ง setLanternStall)
        const gl = []; const grp = new T.Group(); const sol = [];
        stall(toX(w.lantern.stall.x), toZ(w.lantern.stall.y), { to: gl, group: grp, sol, awning: '#C8382E', board: '#7A1F1A', th: 'ร้านโคมลอย', en: 'WISH LANTERNS', size: 58, goods: (X, Z, A) => {
          [['#E8452E', -0.8], ['#F2A23A', -0.27], ['#F2C641', 0.27], ['#E8452E', 0.8]].forEach(([c, dx]) => { A(ball, c, X + dx, 1.95, Z + 0.5, { sx: 0.17, sy: 0.21, sz: 0.17 }); A(box, '#E8C45A', X + dx, 2.18, Z + 0.5, { sx: 0.1, sy: 0.03, sz: 0.1 }); });   // โคมห้อยใต้กันสาด
          for (let i = 0; i < 6; i += 1) A(box, ['#F4E2C0', '#F1D3A8'][i % 2], X - 0.7 + (i % 3) * 0.24, 1.0 + Math.floor(i / 3) * 0.08, Z + 0.25, { sx: 0.2, sy: 0.07, sz: 0.24 });   // โคมพับซ้อนบนเคาน์เตอร์
          A(box, '#6E4528', X, 1.3, Z - 0.7, { sx: 2.1, sy: 0.04, sz: 0.16 });
          for (let i = 0; i < 5; i += 1) A(cyl8, ['#F2A23A', '#E8452E', '#F2C641'][i % 3], X - 0.8 + i * 0.4, 1.5, Z - 0.7, { sx: 0.14, sy: 0.3, sz: 0.14 });   // โคมบนชั้น
        } });
        if (gl.length) grp.add(merged(gl, new T.MeshLambertMaterial({ vertexColors: true })));
        const halo = new T.Sprite(new T.SpriteMaterial({ map: glowTex, blending: T.AdditiveBlending, depthWrite: false, transparent: true, color: '#FFB060', opacity: 0.6 })); halo.position.set(toX(w.lantern.stall.x), 1.9, toZ(w.lantern.stall.y) + 0.5); halo.scale.set(3.2, 1.6, 1); grp.add(halo);
        { // ป้ายไม้ "เปิด 17:00" หน้าร้าน (แสดงตอนรอเปิด)
          const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128; const x = cv.getContext('2d');
          x.fillStyle = '#6E4528'; x.beginPath(); x.roundRect(6, 6, 244, 116, 16); x.fill(); x.strokeStyle = '#E8C45A'; x.lineWidth = 5; x.stroke();
          x.fillStyle = '#FFE9A8'; x.textAlign = 'center'; x.font = '700 40px "Noto Sans Thai", "Prompt", system-ui, sans-serif'; x.fillText('เปิด 17:00', 128, 60);
          x.font = '600 24px system-ui, sans-serif'; x.fillStyle = '#F6D9A8'; x.fillText('Opens 5 PM tonight', 128, 98);
          const tx = new T.CanvasTexture(cv); tx.colorSpace = T.SRGBColorSpace;
          const sg = new T.Sprite(new T.SpriteMaterial({ map: tx, transparent: true })); sg.scale.set(1.5, 0.75, 1);
          sg.position.set(toX(w.lantern.stall.x) + 1.55, 1.25, toZ(w.lantern.stall.y) + 1.15);   // ป้ายตั้งข้างร้าน (ไม่โดนชื่อผู้เล่นบัง) sg.visible = false; scene.add(sg); lanStall.sign = sg;
        }
        lanStall.halo = halo;
        scene.add(grp); lanStall.grp = grp; lanStall.sol = sol; setLanternStall(false);
      }
      if (list.length) scene.add(mergedChunks(list, new T.MeshLambertMaterial({ vertexColors: true })));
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

    function removeChar(g) { charObjs.delete(g); scene.remove(g); g.traverse((o) => { if (o.material && o.material !== meRingMat) o.material.dispose(); }); }

    /* ---------- กล้อง: ตามตัวเอง · ลากเพื่อหมุน ---------- */
    /* กล้องแบบเกม 3 มิติ (คล้าย Roblox): ตามหลังตัวเอง · หมุนรอบตัวด้วยการลาก/ปุ่ม/Q-E · ซูมด้วยล้อเมาส์/สองนิ้ว · ไม่มุดเนิน */
    const cam = { yaw: 0, pitch: 0.38, tiltIn: 0, dist: 11, zoom: 1, tx: 0, tz: 0, ready: false, PMIN: 0.12, PMAX: 0.72, ZMIN: 0.5, ZMAX: 1.35 };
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
      // v1.42.0 (แพตช์เดิม) อยู่ในบ้าน/เต็นท์: กล้องเล็งค่อนไปกลางห้อง + ถอยให้เห็นทั้งห้อง (ตามสัดส่วนจอ)
      const pinNow = cam.pin || 0;
      if (insideNow) { cam.room = cam.room || {}; cam.room.X = insideNow.X; cam.room.Z = insideNow.Z; cam.room.R = Math.hypot(insideNow.hw, (insideNow.d1 - insideNow.d0) / 2) + 0.4; cam.room.cz = (insideNow.d0 + insideNow.d1) / 2; cam.room.r = insideNow.r; }
      let lx = cam.tx; let lz = cam.tz;
      if (cam.room && pinNow > 0.001) { const [rx, rz] = [cam.room.X + Math.sin(cam.room.r) * cam.room.cz, cam.room.Z + Math.cos(cam.room.r) * cam.room.cz]; lx += (rx - lx) * 0.65 * pinNow; lz += (rz - lz) * 0.65 * pinNow; }
      const aspect = camera.aspect || 1; const fitD = cam.room ? Math.min(19, (cam.room.R / (Math.tan((camera.fov * Math.PI) / 360) * Math.min(1, aspect))) * 0.82) : 0;
      cam.pitch = Math.min(cam.PMAX, Math.max(cam.PMIN, cam.pitch)); cam.zoom = Math.min(cam.ZMAX, Math.max(cam.ZMIN, cam.zoom));
      const want = insideNow ? Math.max(5, fitD * cam.zoom) : cam.dist * cam.zoom;   // v1.42.0 (แพตช์เดิม) อยู่ในบ้าน/เต็นท์: กล้องเข้าใกล้ขึ้น (ผนังจางแล้ว เห็นของข้างใน)
      // กล้องชนสิ่งของ: ไล่จากหัวตัวละครออกไปหากล้อง เจอสิ่งที่บัง = หยุดก่อนถึง (ดึงเข้าเร็ว · ถอยออกช้า ๆ ไม่กระตุก)
      const clear = insideNow ? want : clearDist(cam.tx, cam.tz, want);   // ในห้อง: ของข้างนอกมองไม่เห็นอยู่แล้ว ไม่ต้องหลบ
      if (!cam.eff || !cam.ready2) { cam.eff = clear; cam.ready2 = true; }
      else cam.eff += (clear - cam.eff) * (clear < cam.eff ? 1 - Math.exp(-dt * 18) : 1 - Math.exp(-dt * 3));
      cam.pin = (cam.pin || 0) + ((insideNow ? 1 : 0) - (cam.pin || 0)) * (1 - Math.exp(-dt * 5));   // ในห้อง: มองลงสูงขึ้น (เห็นทั้งห้อง)
      cam.tiltIn = Math.min(0.3, Math.max(-0.4, cam.tiltIn || 0));   // v1.43.0 (รอบ 7) ในห้อง: ผู้เล่นปรับมุมก้ม/เงยได้เอง (ปุ่ม/ลากขึ้นลง)
      const pit = cam.pitch + (0.92 + cam.tiltIn - cam.pitch) * cam.pin;
      const d = cam.eff; const cp = Math.cos(pit);
      const px = lx + Math.sin(cam.yaw) * cp * d; const pz = lz + Math.cos(cam.yaw) * cp * d;
      const py = Math.max(Math.sin(pit) * d + 1.2, hgt(px, pz) + 1.1);
      // v1.43.0 ชมดาว (Stargazing): กล้องค่อย ๆ ลดลงใกล้ตัวละครแล้วเงยขึ้นมองท้องฟ้าด้านหน้า (ยกเลิกได้ทุกเมื่อ · ลดการเคลื่อนไหว = เปลี่ยนทันที)
      cam.gazeK = (cam.gazeK || 0) + ((cam.gaze ? 1 : 0) - (cam.gazeK || 0)) * (reduce() ? 1 : 1 - Math.exp(-dt * 1.6));
      const gk = cam.gazeK;
      if (gk > 0.001) {
        // หันไปทางดวงจันทร์ (ทิศเดียวกันทุกคน) — เห็นดวงจันทร์ ดาว และแนวยอดไม้
        const mdx = 24 - cam.tx; const mdz = -74 - cam.tz; const mdl = Math.hypot(mdx, mdz) || 1;
        const fx = mdx / mdl; const fz = mdz / mdl;
        // นอนมองฟ้า: กล้องอยู่เหนือหัวตัวละคร เงยขึ้น ~23° ดวงจันทร์อยู่กลางจอ
        const gx = cam.tx; const gz = cam.tz; const gy = Math.max(hgt(gx, gz), 0) + 2.4;
        camera.position.set(px + (gx - px) * gk, py + (gy - py) * gk, pz + (gz - pz) * gk);
        const ty = 1.25 + (gy + 9 - 1.25) * gk; const tdx = fx * (6 + 15 * gk); const tdz = fz * (6 + 15 * gk);
        camera.lookAt(lx + tdx * gk, ty, lz + tdz * gk);
      } else {
        camera.position.set(px, py, pz);
        camera.lookAt(lx, 1.25 - 0.6 * pinNow, lz);
        // v1.43.0 (รอบ 7) ในห้อง + เห็นโลกข้างนอก: ตัดของข้างนอกที่อยู่ใกล้กล้องกว่าตัวห้อง (เสาไฟ ต้นไม้ บ้านข้าง ๆ) ไม่ให้บังวิว
        { const nn = insideNow && cam.room ? Math.max(0.1, Math.hypot(px - cam.room.X, py - 1.0, pz - cam.room.Z) - cam.room.R - 0.4) * pinNow : 0.1; const want2 = Math.max(0.1, nn);
          // ในห้อง: เห็นข้างนอกแค่รอบ ๆ บ้าน → ระยะไกลสุดของกล้องสั้นลง (ของไกลไม่ต้องวาด · ประหยัดเครื่องเท่ากับ/น้อยกว่าเดินข้างนอก)
          const far2 = insideNow && cam.room ? Math.hypot(px - cam.room.X, py - 1.0, pz - cam.room.Z) + cam.room.R + 14 : 200;
          if (Math.abs(camera.near - want2) > 0.05 || Math.abs(camera.far - far2) > 0.5) { camera.near = want2; camera.far = far2; camera.updateProjectionMatrix(); } }
      }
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
      grassQ = QGRASS[L - 1]; for (const gm of grassMeshes) gm.mesh.count = Math.max(1, Math.round(gm.max * grassQ));
      const sh = QSHADOW[L - 1]; const on = sh > 0; const type = sh >= 2 ? T.PCFSoftShadowMap : T.PCFShadowMap; const ms = sh === 3 ? 2048 : 1024;
      if (renderer.shadowMap.enabled !== on || renderer.shadowMap.type !== type || moonLight.castShadow !== on) {
        renderer.shadowMap.enabled = on; renderer.shadowMap.type = type; moonLight.castShadow = on;
        scene.traverse((o) => { const m = o.material; if (m) (Array.isArray(m) ? m : [m]).forEach((x) => { x.needsUpdate = true; }); });   // คอมไพล์ shader ใหม่ครั้งเดียวตอนเปลี่ยน
      }
      if (moonLight.shadow.mapSize.x !== ms) { moonLight.shadow.mapSize.set(ms, ms); if (moonLight.shadow.map) { moonLight.shadow.map.dispose(); moonLight.shadow.map = null; } }
      lampLights.forEach((pl, i) => { pl.visible = i < QLIGHTS[L - 1]; });
      quality = L; return L;
    }
    /* ---------- v1.42.0 (แพตช์เดิม) มินิเกมปาหินแฉลบ: หินลอยโค้งไปแตะน้ำตามจุดที่เซิร์ฟเวอร์คำนวณ + วงคลื่นทุกครั้งที่แฉลบ ---------- */
    const stones = []; const ripples = [];
    const stoneGeo = new T.CylinderGeometry(0.16, 0.17, 0.06, 10); const stoneMat = new T.MeshLambertMaterial({ color: '#6E6B67' });
    const ripGeo = new T.PlaneGeometry(1, 1); ripGeo.rotateX(-Math.PI / 2);
    const WATER_Y = -0.1; const RIP_Y = 0.05; const STONE_K = 0.42;   // วงคลื่นยกเหนือผิวน้ำเล็กน้อย (ผิวน้ำมีคลื่นขึ้นลง — ต่ำไปจะจมหาย)   // 1 หน่วยตัวจำลอง = 0.42 หน่วยฉาก
    /** X/Z = จุดยืนของคนปา · path = ระยะจุดแตะน้ำ (หน่วยตัวจำลอง) · ปาไปทางทะเลสาบ (−Z) · คืนเวลาที่ใช้ (วินาที) */
    function throwStone(X, Z, path, sunk) {
      const pts = [{ x: X + 0.25, y: 1.0, z: Z - 0.3 }];
      for (const d of path || []) pts.push({ x: X + 0.25, y: WATER_Y, z: Z - 0.3 - d * STONE_K, touch: true });
      pts.push({ x: X + 0.25, y: WATER_Y - 0.4, z: Z - 0.3 - (Number(sunk) || 1) * STONE_K, sink: true });
      const segs = []; let v = 15; let total = 0;
      for (let i = 1; i < pts.length; i += 1) {
        const a = pts[i - 1]; const b = pts[i]; const len = Math.abs(b.z - a.z);
        const dur = b.sink ? 0.45 : Math.max(0.1, len / v); v *= 0.9;
        segs.push({ a, b, dur, h: i === 1 ? 0.5 : b.sink ? 0.05 : 0.08 + len * 0.22 }); total += dur;
      }
      const m = new T.Mesh(stoneGeo, stoneMat); m.position.set(pts[0].x, pts[0].y, pts[0].z); scene.add(m);
      stones.push({ m, segs, i: 0, t: 0 });
      if (stones.length > 8) { const o = stones.shift(); scene.remove(o.m); }
      return total;
    }
    function ripple(x, z, big = false) {
      const m = new T.Mesh(ripGeo, new T.MeshBasicMaterial({ map: ringTex, transparent: true, depthWrite: false, opacity: 0.95, fog: false }));
      m.position.set(x, RIP_Y, z); m.scale.setScalar(0.3); m.renderOrder = 3; scene.add(m);
      const sp = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: '#FFFFFF', transparent: true, depthWrite: false, opacity: 0.9, fog: false }));   // ละอองน้ำกระเซ็นตอนแตะ
      sp.position.set(x, RIP_Y + 0.15, z); sp.scale.set(big ? 1.1 : 0.8, big ? 0.9 : 0.6, 1); sp.renderOrder = 3; scene.add(sp);
      ripples.push({ m, sp, t: 0, max: big ? 3.2 : 2.2 });
      if (ripples.length > 40) { const o = ripples.shift(); scene.remove(o.m); scene.remove(o.sp); o.m.material.dispose(); o.sp.material.dispose(); }
    }
    function animStones(dt) {
      for (let k = stones.length - 1; k >= 0; k -= 1) {
        const s = stones[k]; const g = s.segs[s.i];
        if (!g) { scene.remove(s.m); stones.splice(k, 1); continue; }
        s.t += dt; const u = Math.min(1, s.t / g.dur);
        s.m.position.set(g.a.x + (g.b.x - g.a.x) * u, g.a.y + (g.b.y - g.a.y) * u + g.h * 4 * u * (1 - u), g.a.z + (g.b.z - g.a.z) * u);
        s.m.rotation.y += dt * 25;
        if (u >= 1) { if (g.b.touch || g.b.sink) ripple(g.b.x, g.b.z, g.b.sink); s.i += 1; s.t = 0; }
      }
      for (let k = ripples.length - 1; k >= 0; k -= 1) {
        const r = ripples[k]; r.t += dt; const u = r.t / 1.3;
        if (u >= 1) { scene.remove(r.m); scene.remove(r.sp); r.m.material.dispose(); r.sp.material.dispose(); ripples.splice(k, 1); continue; }
        r.m.scale.setScalar(0.3 + r.max * u); r.m.material.opacity = 0.95 * (1 - u);
        r.sp.material.opacity = Math.max(0, 0.9 * (1 - u * 3)); r.sp.position.y = RIP_Y + 0.15 + u * 0.3;
      }
    }
    let last = 0;
    function render(now) {
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 0.016; last = now;
      if (!reduce()) time.value += dt;
      for (const s of glows) { const a = (0.45 + Math.sin(time.value * 1.6 + s.userData.ph) * 0.15) * dayK.lamp; s.material.opacity = a; s.visible = dayK.lamp > 0.02; }
      for (const m of floorPools) m.material.opacity = m.userData.base * (0.35 + 0.65 * dayK.lamp);
      for (const f of fires) {   // เปลวไฟวูบไหว
        const t = time.value; const k = 0.85 + Math.sin(t * 9.1) * 0.08 + Math.sin(t * 13.7) * 0.06;
        f.fl.scale.set(1.1 * k, 1.4 * (0.9 + Math.sin(t * 7.3) * 0.12), 1); f.core.scale.set(0.55 * k, 0.75 * k, 1); f.pl.intensity = 2.0 * k; f.halo.material.opacity = 0.3 * k;
      }
      if (plotObjs.size) animGarden();
      if (stones.length || ripples.length) animStones(dt);
      updateFades(dt);
      cullChunks();
      if (insideNow) {   // ข้างในอาคาร: พื้นหลังครีม + ไฟในห้องสว่างอบอุ่นเสมอ (กลางคืนก็เห็นของในห้องชัด) — สลับเฉพาะตอนวาด
        bgSave.copy(scene.background);
        hemiSave.i = hemi.intensity; hemiSave.c.copy(hemi.color); hemiSave.g.copy(hemi.groundColor);
        hemi.intensity = Math.max(hemi.intensity, 1.5); hemi.color.copy(IN_SKY); hemi.groundColor.copy(IN_GND);
      }   // ข้างในอาคาร: พื้นหลังมืด (ระบบกลางวัน/กลางคืนเขียนสีทับทุกวินาที → สลับเฉพาะตอนวาด)
      renderer.render(scene, camera);
      if (insideNow) { scene.background.copy(bgSave); hemi.intensity = hemiSave.i; hemi.color.copy(hemiSave.c); hemi.groundColor.copy(hemiSave.g); }
    }
    function dispose() {
      texCache.forEach((e) => { if (e.tex) e.tex.dispose(); if (e.flip) e.flip.dispose(); }); texCache.clear();
      scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } });
      renderer.dispose(); canvas.remove();
    }
    const preload = (urls) => (urls || []).forEach((u) => { if (u) texOf(u); });
    const tilt = (d) => { if (insideNow) cam.tiltIn = (cam.tiltIn || 0) + d; else cam.pitch += d; };
    return { tilt, _props: () => PROPS, T, renderer, scene, camera, cam, canvas, resize, follow, pick, project, render, addChar, setFrame, setFx, preload, removeChar, dispose, SIZE, setWorld, setGarden, setFishing, animFishing, setFireworks, setDayTime, dayK, splashThrow, throwStone, floorAt, hiddenAt, insideNow: () => insideNow, isNight: () => DAY.uStar.value > 0.4, setGaze: (on) => { cam.gaze = Boolean(on); }, gazing: () => Boolean(cam.gaze), sideState: () => (insideNow ? insideNow.sides.map((d) => ({ k: d.key, cut: Math.round(d.cutNow * 100) / 100, vis: d.mesh.visible })) : null), fadeState: () => fades.map((f) => Math.round(f.o * 100) / 100), stoneCount: () => stones.length, setLanternStall, addSkyLantern, animSkyLanterns, setFxLive, animFxLive, hasFxLive, inPool, setWade, splash, animSplash, splashCount: () => splashes.length, lanternStallOpen: () => lanStall.open, skyLanternCount: () => skyLans.size, solids, setQuality, getQuality: () => quality, time, stats: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, chunks: chunks.length, chunksShown: chunks.filter((c) => c.mesh.visible).length }) };
  }
  window.EQCalm3D = { create };
}());
