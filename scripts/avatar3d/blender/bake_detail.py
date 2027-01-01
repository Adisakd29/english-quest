"""
v1.43.0 (รอบ 8) อบรายละเอียดผิวลง normal map ของไอเทม "HD" (รุ่นละเอียดสำหรับหน้าแต่งตัว/โปรไฟล์)

แนวคิด (แบบเกมมือถือทั่วไป): โมเดลมีโพลีกอนพอประมาณ แต่รายละเอียดเล็ก ๆ (ขนเป็นเส้น ๆ ขนแกะเป็นลอน กำมะหยี่
ผ้าซาตินของโบว์ ผิวทองตอกลาย) มาจาก "ภาพ normal map" ที่อบจากลายแบบ procedural ใน Cycles
  1) สร้าง UV ชุดที่ 2 ('Bake') แบบ Smart UV (atlas ไม่ซ้อนกัน) — UV ชุดแรก (triplanar) ยังอยู่
  2) ใส่ Bump ตามชนิดผิวของแต่ละ material (ดูจากชื่อ/eq_fabric) → อบ NORMAL (tangent space) ลงภาพเดียว
  3) เปลี่ยน material ให้ใช้ Normal Map node + ภาพนั้น (UV 'Bake') → glTF exporter ส่งเป็น normalTexture (texCoord 1)
     runtime (public/js/avatar3d.js tuneMaterial) เห็นว่ามี normalMap แล้ว → ไม่ใส่ลายผ้าทั่วไปทับ
ภาพบันทึกเป็น JPEG (ไฟล์เล็ก) ฝังใน GLB
"""
import os
import bpy
import addon_utils

_MADE = {}
SIZE = int(os.environ.get('EQ_BAKE_SIZE', '1024'))


def _kind(m):
    n = m.name.lower(); f = (m.get('eq_fabric') or '')
    if n.endswith('_pom') or f == 'fur': return 'fur'
    if 'gold' in n: return 'gold'
    if 'bow' in n: return 'satin'
    if 'cone' in n: return 'velvet'
    if 'inner' in n: return 'fleece'
    if 'ear' in n: return 'earfur'
    if 'band' in n: return 'velvet'
    return 'cloth'


def _bump_nodes(nt, kind):
    """คืน socket height (0..1) ของลายผิวแต่ละชนิด · พิกัด Object (หน่วยเมตร: หมวกกว้าง ~0.3 ม.)"""
    N = nt.nodes; L = nt.links
    tc = N.new('ShaderNodeTexCoord'); made = _MADE.setdefault(nt.as_pointer(), []); made.append(tc)
    _n = N.new
    def N_new(t):
        x = _n(t); made.append(x); return x
    N = type('NN', (), {'new': staticmethod(N_new)})
    def noise(scale, detail=4.0, rough=0.6, dist=0.0, src='Object'):
        t = N.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = scale; t.inputs['Detail'].default_value = detail
        t.inputs['Roughness'].default_value = rough; t.inputs['Distortion'].default_value = dist
        L.new(tc.outputs[src], t.inputs['Vector']); return t.outputs['Fac']
    def wave(scale, dist, axis='Z', btype='BANDS', detail=3.0):
        t = N.new('ShaderNodeTexWave'); t.wave_type = btype
        if btype == 'BANDS': t.bands_direction = axis
        t.inputs['Scale'].default_value = scale; t.inputs['Distortion'].default_value = dist; t.inputs['Detail'].default_value = detail
        L.new(tc.outputs['Object'], t.inputs['Vector']); return t.outputs['Fac']
    def vor(scale):
        t = N.new('ShaderNodeTexVoronoi'); t.feature = 'F1'; t.inputs['Scale'].default_value = scale
        L.new(tc.outputs['Object'], t.inputs['Vector']); return t.outputs['Distance']
    def mix(a, b, f=0.5, op='MIX'):
        m = N.new('ShaderNodeMix'); m.data_type = 'FLOAT'; m.blend_type = op
        m.inputs['Factor'].default_value = f
        L.new(a, m.inputs['A']); L.new(b, m.inputs['B']); return m.outputs['Result']
    if kind == 'fur':        # ขนปอมปอม: ลอนก้อนเล็ก (voronoi) + เส้นขนละเอียดบิดไปมา
        return mix(vor(140), wave(420, 14.0, 'X', detail=6.0), 0.55), 0.9
    if kind == 'fleece':     # ขนแกะ/ขนในหู: ลอนขดเล็ก ๆ หนาแน่น
        return mix(vor(260), noise(700, 6.0, 0.7, 1.5), 0.45), 0.75
    if kind == 'earfur':     # ขนหูจิ้งจอก: เส้นขนแนวตั้งยาว ๆ บิดเล็กน้อย
        return mix(wave(380, 9.0, 'Z', detail=5.0), noise(900, 3.0), 0.25), 0.55
    if kind == 'velvet':     # กำมะหยี่: เม็ดละเอียดมาก + รอยขยี้กว้าง ๆ
        return mix(noise(1500, 2.0, 0.5), noise(45, 3.0, 0.5), 0.35), 0.22
    if kind == 'satin':      # ซาติน: เส้นทอขนานละเอียด
        return mix(wave(1100, 0.6, 'X', detail=1.0), noise(600, 2.0), 0.2), 0.18
    if kind == 'gold':       # ทอง: ผิวตอกลายเบา ๆ
        return noise(260, 3.0, 0.55), 0.08
    return noise(800, 3.0, 0.5), 0.15


def bake(ob, out_dir=None, size=SIZE):
    addon_utils.enable('cycles', default_set=True)
    sc = bpy.context.scene
    prev_engine = sc.render.engine
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 1
    prev_target = sc.render.bake.target
    sc.render.bake.target = 'IMAGE_TEXTURES'   # bake_ao ตั้งเป็น VERTEX_COLORS ค้างไว้ — ถ้าไม่เปลี่ยน จะอบทับสี AO แทนที่จะลงภาพ
    sc.render.bake.margin = 6; sc.render.bake.normal_space = 'TANGENT'
    me = ob.data
    if 'Bake' not in me.uv_layers:
        me.uv_layers.new(name='Bake')
    me.uv_layers.active = me.uv_layers['Bake']; me.uv_layers['Bake'].active_render = True   # Cycles อบตาม UV ที่ active_render
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.004, area_weight=0.0, correct_aspect=True, scale_to_bounds=True)
    bpy.ops.object.mode_set(mode='OBJECT')
    img = bpy.data.images.new(f'{ob.name}_N', size, size, alpha=False, float_buffer=False)
    img.colorspace_settings.name = 'Non-Color'
    img.generated_color = (0.5, 0.5, 1.0, 1.0)
    saved = []
    for m in me.materials:
        if m is None or not m.use_nodes: continue
        nt = m.node_tree; bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if bsdf is None: continue
        h, strength = _bump_nodes(nt, _kind(m))
        bump = nt.nodes.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = strength; bump.inputs['Distance'].default_value = 0.002
        nt.links.new(h, bump.inputs['Height']); nt.links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
        tex = nt.nodes.new('ShaderNodeTexImage'); tex.image = img; tex.interpolation = 'Linear'
        uvn = nt.nodes.new('ShaderNodeUVMap'); uvn.uv_map = 'Bake'; nt.links.new(uvn.outputs['UV'], tex.inputs['Vector'])
        nt.nodes.active = tex
        saved.append((m, bsdf, bump, tex, uvn))
    r = bpy.ops.object.bake(type='NORMAL', normal_space='TANGENT', margin=6, use_clear=False, target='IMAGE_TEXTURES')
    import numpy as _np
    _a = _np.array(img.pixels[:]).reshape(-1, 4)[:, :3]
    print('[bake]', ob.name, r, 'std', _a.std(0).round(4).tolist(), flush=True)
    # เปลี่ยนเป็นใช้ภาพที่อบแล้ว (ลบโหนดลาย procedural ออก — exporter เห็นแค่ Normal Map + Image)
    for m, bsdf, bump, tex, uvn in saved:
        nt = m.node_tree
        for n in _MADE.pop(nt.as_pointer(), []) + [bump]:
            try: nt.nodes.remove(n)
            except Exception: pass
        nm = nt.nodes.new('ShaderNodeNormalMap'); nm.uv_map = 'Bake'; nm.inputs['Strength'].default_value = 1.0
        nt.links.new(tex.outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
        m['eq_detail'] = 'baked'
    img.file_format = 'JPEG'
    if out_dir:
        os.makedirs(out_dir, exist_ok=True)
        path = os.path.join(out_dir, f'{ob.name}_normal.jpg')
        img.filepath_raw = path; sc.render.image_settings.quality = 88; img.save()
    img.pack()
    me.uv_layers.active = me.uv_layers[0]; me.uv_layers[0].active_render = True
    sc.render.engine = prev_engine; sc.render.bake.target = prev_target
    return img


def bake_post(ob):
    """POST hook ของ build_avatar3d (หลัง AO) — อบ normal map แล้วฝังใน GLB"""
    out = os.environ.get('EQ_BAKE_OUT')
    return bake(ob, out_dir=out)
