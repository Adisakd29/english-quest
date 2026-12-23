// v1.41.0 จุดพักใจ — three.js เฉพาะส่วนที่ฉาก 3 มิติใช้ (tree-shaken · โหลดแบบ lazy เฉพาะหน้า #/calm · แยกจากชุด Avatar/Raid)
//   npx esbuild scripts/calm/three-calm-entry.js --bundle --format=esm --minify --legal-comments=eof --outfile=public/vendor/eq-three-calm.min.js
export {
  WebGLRenderer, Scene, PerspectiveCamera, HemisphereLight, DirectionalLight, PointLight, Color, Group, Vector3, Quaternion, Euler, Matrix4,
  SRGBColorSpace, ACESFilmicToneMapping, Fog, BackSide, AdditiveBlending,
  MeshStandardMaterial, MeshBasicMaterial, SpriteMaterial, ShaderMaterial, Mesh, Points, Sprite, BufferGeometry, BufferAttribute, Float32BufferAttribute,
  PlaneGeometry, SphereGeometry, CylinderGeometry, ConeGeometry, IcosahedronGeometry, BoxGeometry, RingGeometry, CatmullRomCurve3,
  CanvasTexture,
  // v1.41.0 สมจริงขึ้น: หญ้าแบบ instance (โยกตามลม) · เงาจากแสงจันทร์
  InstancedMesh, PCFSoftShadowMap, DoubleSide, MeshLambertMaterial,
  // แพตช์เดิม: สายเบ็ด (ตกปลา)
  Line, LineBasicMaterial,
} from 'three';
