"""
v1.30.0 Picture Quest — ภาพฉากสมจริงจาก Blender (Cycles) + ภาพแยกวัตถุ (ID) สำหรับคำนวณพื้นที่แตะ
  /home/claude/work/bpyenv/bin/python scripts/picquest/blender_scenes.py <scene> <outdir> [width] [samples]
  → <outdir>/<scene>.png (ภาพจริง) + <outdir>/<scene>_id.png (สีแบนต่อวัตถุ · ไม่ลบรอยหยัก) + <outdir>/<scene>_ids.json
  ขั้นต่อไป: python3 scripts/picquest/build_photos.py <outdir>  (หาพื้นที่แตะจากพิกเซลที่มองเห็นจริง → data/picture-quest/*.json + ภาพ webp)
  - ปั้นด้วยรูปทรงพื้นฐาน + Bevel + Subdivision · วัสดุ Principled BSDF แบบ procedural (ลายไม้ · โลหะขัด · พลาสติก · เซรามิก · แก้ว)
  - ไม่มีตัวอักษรในภาพ · วัตถุเป้าหมาย 1 ชิ้น = 1 object ชื่อ "T:<คำ>"
"""
import json
import math
import os
import sys
import bpy
from mathutils import Vector, Euler

SCENE = sys.argv[-4] if len(sys.argv) >= 5 else sys.argv[-2]
args = [a for a in sys.argv[sys.argv.index(__file__) + 1:]] if __file__ in sys.argv else sys.argv[1:]
SCENE = args[0]; OUT = os.path.abspath(args[1]); WIDTH = int(args[2]) if len(args) > 2 else 1800; SAMPLES = int(args[3]) if len(args) > 3 else 64
os.makedirs(OUT, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
TARGETS = []


def lin(h):
    h = h.lstrip('#'); h = ''.join(c * 2 for c in h) if len(h) == 3 else h; r, g, b = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    f = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (f(r), f(g), f(b), 1.0)


MATS = {}
def mat(name, color, rough=0.5, metal=0.0, coat=0.0, trans=0.0, ior=1.45, noise=0.0, nscale=30.0, bump=0.0, wood=None, emit=None, emit_k=0.0, alpha=1.0):
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; N = nt.nodes; Lk = nt.links
    b = N.get('Principled BSDF')
    b.inputs['Base Color'].default_value = lin(color); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if coat: b.inputs['Coat Weight'].default_value = coat
    if trans: b.inputs['Transmission Weight'].default_value = trans; b.inputs['IOR'].default_value = ior
    if emit: b.inputs['Emission Color'].default_value = lin(emit); b.inputs['Emission Strength'].default_value = emit_k
    tc = N.new('ShaderNodeTexCoord')
    if wood:   # ลายไม้: Wave + Noise → ColorRamp สองสี
        w = N.new('ShaderNodeTexWave'); w.wave_type = 'BANDS'; w.bands_direction = 'X'; w.inputs['Scale'].default_value = wood[2]; w.inputs['Distortion'].default_value = 2.2; w.inputs['Detail'].default_value = 6; w.inputs['Detail Scale'].default_value = 2.2; w.inputs['Detail Roughness'].default_value = 0.7
        Lk.new(tc.outputs['Object'], w.inputs['Vector'])
        cr = N.new('ShaderNodeValToRGB'); cr.color_ramp.elements[0].color = lin(wood[0]); cr.color_ramp.elements[1].color = lin(wood[1])
        Lk.new(w.outputs['Fac'], cr.inputs['Fac']); Lk.new(cr.outputs['Color'], b.inputs['Base Color'])
        bmp = N.new('ShaderNodeBump'); bmp.inputs['Strength'].default_value = 0.08; Lk.new(w.outputs['Fac'], bmp.inputs['Height']); Lk.new(bmp.outputs['Normal'], b.inputs['Normal'])
    elif noise:   # ความไม่สม่ำเสมอของสี/ความหยาบ (ดูเป็นวัสดุจริง)
        nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = nscale; nz.inputs['Detail'].default_value = 6
        Lk.new(tc.outputs['Object'], nz.inputs['Vector'])
        mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.inputs['Factor'].default_value = noise
        mx.inputs[6].default_value = lin(color); c2 = lin(color); mx.inputs[7].default_value = (c2[0] * 0.75, c2[1] * 0.75, c2[2] * 0.75, 1)
        Lk.new(nz.outputs['Fac'], mx.inputs['Factor']) if noise >= 1 else None
        Lk.new(mx.outputs[2], b.inputs['Base Color'])
        rr = N.new('ShaderNodeMapRange'); rr.inputs['To Min'].default_value = max(0.02, rough - 0.15); rr.inputs['To Max'].default_value = min(1, rough + 0.15)
        Lk.new(nz.outputs['Fac'], rr.inputs['Value']); Lk.new(rr.outputs['Result'], b.inputs['Roughness'])
        if bump:
            bmp = N.new('ShaderNodeBump'); bmp.inputs['Strength'].default_value = bump; Lk.new(nz.outputs['Fac'], bmp.inputs['Height']); Lk.new(bmp.outputs['Normal'], b.inputs['Normal'])
    MATS[name] = m
    return m


def finish(o, m, bevel=0.0, smooth=True, sub=0):
    o.data.materials.append(m)
    if bevel:
        md = o.modifiers.new('bv', 'BEVEL'); md.width = bevel; md.segments = 3; md.limit_method = 'ANGLE'
    if sub:
        md = o.modifiers.new('ss', 'SUBSURF'); md.levels = sub; md.render_levels = sub
    if smooth:
        bpy.context.view_layer.objects.active = o; o.select_set(True)
        try: bpy.ops.object.shade_smooth_by_angle(angle=math.radians(35))
        except Exception: bpy.ops.object.shade_smooth()
        o.select_set(False)
    return o


def box(size, loc, m, rot=(0, 0, 0), bevel=0.004, sub=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot); o = bpy.context.active_object
    o.scale = size; bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(o, m, bevel, True, sub)


def cyl(r, h, loc, m, rot=(0, 0, 0), verts=48, bevel=0.003, r2=None):
    if r2 is None:
        bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=h, location=loc, rotation=rot, vertices=verts)
    else:
        bpy.ops.mesh.primitive_cone_add(radius1=r, radius2=r2, depth=h, location=loc, rotation=rot, vertices=verts)
    return finish(bpy.context.active_object, m, bevel)


def sph(r, loc, m, scale=(1, 1, 1), rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=loc, rotation=rot, segments=48, ring_count=24); o = bpy.context.active_object
    o.scale = scale; bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(o, m, 0)


def tor(R, r, loc, m, rot=(0, 0, 0), arc=None):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, location=loc, rotation=rot, major_segments=64, minor_segments=16)
    o = bpy.context.active_object
    if arc:   # ตัดให้เหลือเป็นเส้นโค้ง (หูหิ้ว)
        import bmesh
        bm = bmesh.new(); bm.from_mesh(o.data)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.y < arc], context='VERTS'); bm.to_mesh(o.data); bm.free()
    return finish(o, m, 0)


def tube(points, r, m, bevel_res=6):
    cu = bpy.data.curves.new('tube', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = bevel_res; cu.use_fill_caps = True
    sp = cu.splines.new('POLY'); sp.points.add(len(points) - 1)
    for i, p in enumerate(points): sp.points[i].co = (*p, 1)
    sp.use_smooth = True
    ob = bpy.data.objects.new('tube', cu); sc.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob; ob.select_set(True); bpy.ops.object.convert(target='MESH'); ob = bpy.context.active_object; ob.select_set(False)
    return finish(ob, m, 0)


def target(word, parts):
    bpy.ops.object.select_all(action='DESELECT')
    for p in parts:
        bpy.context.view_layer.objects.active = p; p.select_set(True)
        for md in list(p.modifiers): bpy.ops.object.modifier_apply(modifier=md.name)
    bpy.context.view_layer.objects.active = parts[0]
    if len(parts) > 1: bpy.ops.object.join()
    o = bpy.context.active_object; o.name = f'T:{word}'; o.select_set(False)
    TARGETS.append((word, o))
    return o


def room(floor_mat, wall_mat, wall_y=3.0, wall_h=3.2, width=9.0):
    box((width, 9, 0.05), (0, wall_y - 4.5, -0.025), floor_mat, bevel=0)
    box((width, 0.1, wall_h), (0, wall_y + 0.05, wall_h / 2), wall_mat, bevel=0)
    box((width, 0.06, 0.1), (0, wall_y - 0.02, 0.05), mat('skirt', '#E8E2D6', 0.5), bevel=0.003)


def lights(window_x=-3.5, strength=1.0):
    w = sc.world or bpy.data.worlds.new('W'); sc.world = w; w.use_nodes = True
    bg = w.node_tree.nodes.get('Background'); bg.inputs[0].default_value = lin('#DDE6F0'); bg.inputs[1].default_value = 0.45 * strength
    def area(loc, rot, size, power, color='#FFF6EA'):
        L = bpy.data.lights.new('A', 'AREA'); L.energy = power; L.size = size; L.color = lin(color)[:3]
        o = bpy.data.objects.new('A', L); o.location = loc; o.rotation_euler = rot; sc.collection.objects.link(o)
    area((window_x, 0.5, 2.8), (0, math.radians(-55), 0), 3.0, 900 * strength, '#FFF2DF')
    area((2.5, -2.5, 3.5), (math.radians(40), 0, math.radians(30)), 4.0, 500 * strength, '#E6EEFF')
    area((0, 0.5, 4.2), (0, 0, 0), 5.0, 400 * strength)


def camera(loc, look, lens=30):
    cam = bpy.data.cameras.new('C'); cam.lens = lens
    o = bpy.data.objects.new('C', cam); sc.collection.objects.link(o); o.location = loc
    d = Vector(look) - Vector(loc); o.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler(); sc.camera = o


# ========================================================= ห้องเรียน
def classroom():
    room(planks('floor', '#B07A45', '#C9965E'), mat('wall', '#E9E1CF', 0.9, noise=1, nscale=8, bump=0.02))
    box((1.2, 0.05, 1.5), (-2.9, 2.97, 1.8), mat('window', '#9FC3E2', 0.05, emit='#CFE3F7', emit_k=0.7), bevel=0.0)
    for (sx, sz, x, z) in ((1.3, 0.06, -2.9, 2.55), (1.3, 0.06, -2.9, 1.05), (0.06, 1.56, -3.52, 1.8), (0.06, 1.56, -2.28, 1.8), (0.04, 1.5, -2.9, 1.8)): box((sx, 0.07, sz), (x, 2.94, z), mat('wframe', '#8C6A44', 0.5))
    # กระดานไวท์บอร์ด
    wb = mat('wb', '#F7F9FB', 0.12, coat=0.6); al = mat('alu', '#B9C0C8', 0.3, metal=1)
    parts = [box((2.4, 0.03, 1.15), (0, 2.96, 1.75), wb, bevel=0.004), box((2.46, 0.04, 0.04), (0, 2.95, 2.34), al), box((2.46, 0.04, 0.04), (0, 2.95, 1.16), al),
             box((0.04, 0.04, 1.2), (-1.22, 2.95, 1.75), al), box((0.04, 0.04, 1.2), (1.22, 2.95, 1.75), al), box((1.4, 0.1, 0.03), (0, 2.9, 1.13), al)]
    blue = mat('mkb', '#2F6FD6', 0.4); red = mat('mkr', '#D6453C', 0.4)
    for k in range(5): parts.append(box((0.18, 0.004, 0.012), (-0.8 + k * 0.17, 2.944, 1.95 + 0.07 * math.sin(k * 1.4)), blue, rot=(0, math.radians(20 * math.sin(k)), 0), bevel=0))
    parts.append(tor(0.17, 0.006, (0.65, 2.944, 1.75), red, rot=(math.radians(90), 0, 0)))
    parts += [box((0.12, 0.02, 0.025), (0.3, 2.88, 1.15), red, bevel=0.003), box((0.12, 0.02, 0.025), (0.45, 2.88, 1.15), blue, bevel=0.003)]
    target('whiteboard', parts)
    # นาฬิกา
    rim = mat('clockrim', '#2B2B33', 0.35); face = mat('clockface', '#FBFBF8', 0.4); hand = mat('hand', '#1A1A1F', 0.4)
    p = [cyl(0.24, 0.05, (2.15, 2.95, 2.25), face, rot=(math.radians(90), 0, 0)), tor(0.245, 0.03, (2.15, 2.93, 2.25), rim, rot=(math.radians(90), 0, 0)),
         box((0.015, 0.006, 0.16), (2.15, 2.915, 2.32), hand, bevel=0), box((0.12, 0.006, 0.014), (2.2, 2.915, 2.23), hand, rot=(0, math.radians(-25), 0), bevel=0)]
    for k in range(12): a = k * math.pi / 6; p.append(box((0.012, 0.004, 0.03), (2.15 + math.sin(a) * 0.2, 2.918, 2.25 + math.cos(a) * 0.2), hand, rot=(0, -a, 0), bevel=0))
    target('clock', p)
    # ตู้ข้างผนัง (ฉาก) + ลูกโลก
    box((0.7, 0.45, 0.8), (-1.85, 2.3, 0.4), mat('cab', '#7E5A3A', 0.5, wood=('#6B4A2E', '#8E6845', 14)), bevel=0.01)
    ocean = mat('ocean', '#2E7FC4', 0.35, coat=0.4); land = mat('land', '#5DAA4E', 0.6); brass = mat('brass', '#B8935A', 0.3, metal=1)
    g = sph(0.22, (-1.85, 2.3, 1.27), globe_mat())
    lands = []
    target('globe', [g] + lands + [cyl(0.1, 0.03, (-1.85, 2.3, 0.815), brass), cyl(0.012, 0.25, (-1.85, 2.3, 0.95), brass), tor(0.245, 0.012, (-1.85, 2.3, 1.27), brass, rot=(math.radians(90), math.radians(23), math.radians(90)))])
    # โต๊ะครู
    wood = mat('deskwood', '#B07A45', 0.35, wood=('#8E5C2C', '#B37A45', 3), coat=0.2); leg = mat('legmetal', '#3D434B', 0.35, metal=0.8)
    target('desk', [box((1.7, 0.85, 0.045), (0, 0.9, 0.76), wood, bevel=0.008), box((1.6, 0.03, 0.5), (0, 0.5, 0.48), wood, bevel=0.004)]
           + [box((0.05, 0.05, 0.74), (x, y, 0.37), leg) for x in (-0.8, 0.8) for y in (0.52, 1.28)])
    # ของบนโต๊ะ (ด้านบนโต๊ะ z = 0.7825)
    Z = 0.7825
    target('book', [box((0.26, 0.19, 0.04), (-0.35, 0.82, Z + 0.02), mat('cover', '#B8312A', 0.45, noise=1, nscale=60, bump=0.05), bevel=0.003),
                    box((0.25, 0.18, 0.032), (-0.345, 0.818, Z + 0.02), mat('pages', '#F1EADB', 0.8), bevel=0.001)])
    yel = mat('pencilpaint', '#F2BE22', 0.35); woodtip = mat('woodtip', '#E3C08F', 0.6); pink = mat('eraser', '#EF8FA4', 0.8); ferr = mat('ferrule', '#C9CED4', 0.25, metal=1); lead = mat('lead', '#222', 0.4)
    ang = math.radians(-8)
    def along(t, off=0.0): return (-0.06 + math.cos(ang) * t, 0.72 + math.sin(ang) * t + off, Z + 0.004)
    target('pencil', [cyl(0.0042, 0.16, along(0.0), yel, rot=(0, math.radians(90), ang), verts=6, bevel=0.0005), cyl(0.0042, 0.022, along(0.091), woodtip, rot=(0, math.radians(90), ang), r2=0.0012, verts=6, bevel=0),
                      cyl(0.0013, 0.006, along(0.104), lead, rot=(0, math.radians(90), ang), r2=0.0, bevel=0), cyl(0.0045, 0.012, along(-0.086), ferr, rot=(0, math.radians(90), ang)), cyl(0.0042, 0.014, along(-0.099), pink, rot=(0, math.radians(90), ang))])
    rul = mat('ruler', '#F4DD6A', 0.3, coat=0.3); tick = mat('tick', '#222', 0.5)
    rp = [box((0.3, 0.032, 0.003), (0.0, 0.66, Z + 0.0015), rul, rot=(0, 0, math.radians(-4)), bevel=0.0005)]
    for k in range(15): rp.append(box((0.0012, 0.009 if k % 5 else 0.016, 0.0006), (-0.14 + k * 0.02, 0.672 - (0 if k % 5 else 0.0035) - k * 0.0014, Z + 0.0033), tick, rot=(0, 0, math.radians(-4)), bevel=0))
    target('ruler', rp)
    steel = mat('steel', '#C3CAD2', 0.18, metal=1); redp = mat('redplastic', '#D33C3C', 0.35)
    target('scissors', [box((0.13, 0.012, 0.003), (0.27, 0.78, Z + 0.003), steel, rot=(0, 0, math.radians(18)), bevel=0.001), box((0.13, 0.012, 0.003), (0.27, 0.78, Z + 0.006), steel, rot=(0, 0, math.radians(-18)), bevel=0.001),
                        tor(0.024, 0.006, (0.186, 0.808, Z + 0.006), redp), tor(0.024, 0.006, (0.186, 0.752, Z + 0.006), redp), cyl(0.005, 0.01, (0.27, 0.78, Z + 0.008), steel)])
    calc = mat('calc', '#2E333B', 0.45); scr = mat('lcd', '#A9C9A4', 0.2); key = mat('key', '#DCE1E6', 0.5)
    cp = [box((0.09, 0.15, 0.014), (0.2, 0.96, Z + 0.007), calc, rot=(0, 0, math.radians(10)), bevel=0.004), box((0.07, 0.035, 0.002), (0.207, 1.008, Z + 0.015), scr, rot=(0, 0, math.radians(10)), bevel=0)]
    for i in range(4):
        for j in range(4):
            x = 0.2 + (-0.027 + i * 0.018) * math.cos(math.radians(10)) - (-0.02 - j * 0.018) * math.sin(math.radians(10)); y = 0.96 + (-0.027 + i * 0.018) * math.sin(math.radians(10)) + (-0.02 - j * 0.018) * math.cos(math.radians(10))
            cp.append(box((0.012, 0.011, 0.004), (x, y, Z + 0.016), key, rot=(0, 0, math.radians(10)), bevel=0.0015))
    target('calculator', cp)
    scale_about([o for w, o in TARGETS if w in ('book', 'pencil', 'ruler', 'scissors', 'calculator')], (0, 0.82, Z), 1.5)   # ของบนโต๊ะใหญ่ขึ้นให้เห็น/แตะง่าย
    # เก้าอี้
    seat = mat('seat', '#3E7CB1', 0.4, coat=0.3); frame = mat('chairframe', '#4A5059', 0.3, metal=0.9)
    cp = [box((0.46, 0.44, 0.03), (1.3, 0.45, 0.46), seat, bevel=0.015), box((0.46, 0.03, 0.32), (1.3, 0.68, 0.78), seat, rot=(math.radians(-8), 0, 0), bevel=0.015)]
    cp += [cyl(0.012, 0.46, (1.3 + x, 0.45 + y, 0.23), frame) for x in (-0.2, 0.2) for y in (-0.19, 0.19)] + [cyl(0.012, 0.35, (1.3 + x, 0.66, 0.62), frame) for x in (-0.2, 0.2)]
    target('chair', cp)
    # กระเป๋าเป้
    canvas = mat('canvas', '#E07A2E', 0.85, noise=1, nscale=180, bump=0.15); dark = mat('strap', '#2D2F36', 0.7)
    target('backpack', [box((0.34, 0.2, 0.44), (-1.25, 0.75, 0.22), canvas, bevel=0.07), box((0.27, 0.07, 0.2), (-1.25, 0.63, 0.15), canvas, bevel=0.035),
                        tor(0.075, 0.015, (-1.25, 0.75, 0.44), dark, rot=(math.radians(90), 0, 0), arc=-0.01), box((0.24, 0.006, 0.008), (-1.25, 0.594, 0.22), dark, bevel=0),
                        box((0.045, 0.02, 0.36), (-1.35, 0.86, 0.25), dark, bevel=0.008), box((0.045, 0.02, 0.36), (-1.15, 0.86, 0.25), dark, bevel=0.008)])
    # ถังขยะ
    plast = mat('binplast', '#5B6F82', 0.45); paper = mat('paper', '#F2EEE6', 0.9, noise=1, nscale=25, bump=0.3)
    target('trash can', [cyl(0.17, 0.38, (1.95, 1.0, 0.19), plast, r2=0.2, verts=48), cyl(0.205, 0.02, (1.95, 1.0, 0.38), mat('binrim', '#46596A', 0.4)), sph(0.07, (1.92, 1.02, 0.41), paper, scale=(1, 0.9, 0.8)), sph(0.055, (2.02, 0.96, 0.39), paper)])
    lights(-3.5, 0.55)
    camera((0.1, -1.45, 2.0), (0.05, 1.65, 0.9), lens=20)


# ========================================================= ห้องครัว
def kitchen():
    room(tiles('ktile', '#B9AE9F', '#C6BBAA'), tiles('kwall', '#F2F4F3', '#E8ECEA', grout='#C9CFCC', size=0.15, wall=True))
    cab = mat('cabinet', '#88AFC0', 0.45, coat=0.2); top = mat('stone', '#E7E3DB', 0.3, noise=1, nscale=40, coat=0.3); handle = mat('handle', '#B8C0C8', 0.25, metal=1)
    box((3.7, 0.62, 0.86), (0.35, 2.62, 0.43), cab, bevel=0.008)
    for k in range(6): box((0.16, 0.02, 0.012), (-1.25 + k * 0.62, 2.305, 0.78), handle, bevel=0.003)
    box((3.75, 0.66, 0.04), (0.35, 2.6, 0.88), top, bevel=0.006)
    TZ = 0.9
    # ตู้เย็น
    ss = mat('stainless', '#C9D0D6', 0.28, metal=1, noise=1, nscale=300)
    target('refrigerator', [box((0.75, 0.7, 1.85), (-2.05, 2.55, 0.925), ss, bevel=0.02), box((0.74, 0.01, 0.005), (-2.05, 2.195, 1.15), mat('gap', '#333', 0.6), bevel=0),
                            cyl(0.012, 0.45, (-1.75, 2.17, 1.45), handle), cyl(0.012, 0.55, (-1.75, 2.17, 0.75), handle)])
    # อ่างล้างจาน (ฝังเคาน์เตอร์) + ก๊อก
    target('sink', [box((0.62, 0.42, 0.012), (-1.0, 2.58, TZ - 0.004), ss, bevel=0.01), box((0.54, 0.34, 0.006), (-1.0, 2.58, TZ - 0.002), mat('basin', '#7E8B96', 0.35, metal=1), bevel=0.02),
                    tube([(-1.0, 2.84, TZ), (-1.0, 2.84, TZ + 0.3), (-1.0, 2.72, TZ + 0.34), (-1.0, 2.66, TZ + 0.26)], 0.014, ss), cyl(0.02, 0.06, (-0.88, 2.84, TZ + 0.03), ss)])
    # กาต้มน้ำ
    redk = mat('kettle', '#D94A3A', 0.25, coat=0.6); blk = mat('kblack', '#22262B', 0.4)
    target('kettle', [cyl(0.105, 0.03, (-0.35, 2.6, TZ + 0.015), blk), cyl(0.1, 0.2, (-0.35, 2.6, TZ + 0.13), redk, r2=0.075), cyl(0.06, 0.02, (-0.35, 2.6, TZ + 0.24), blk),
                      tor(0.08, 0.014, (-0.35, 2.66, TZ + 0.2), blk, rot=(0, math.radians(90), 0), arc=-0.0), cyl(0.022, 0.12, (-0.45, 2.6, TZ + 0.17), redk, rot=(0, math.radians(-55), 0), r2=0.012)])
    # เตา (ท็อปกระจกดำ + หน้าเตาอบ)
    glass = mat('cooktop', '#141619', 0.08, coat=1.0); ring = mat('burner', '#5A2A1E', 0.5, emit='#C24A26', emit_k=0.0)
    ov = mat('ovenfront', '#3A4048', 0.35, metal=0.6); ovw = mat('ovenwin', '#1B1F24', 0.05, coat=1)
    sp = [box((0.62, 0.52, 0.012), (0.45, 2.58, TZ + 0.006), glass, bevel=0.006), box((0.62, 0.02, 0.62), (0.45, 2.3, 0.45), ov, bevel=0.006), box((0.46, 0.012, 0.3), (0.45, 2.288, 0.42), ovw, bevel=0.004),
          cyl(0.01, 0.42, (0.45, 2.275, 0.66), handle, rot=(0, math.radians(90), 0))]
    for x, y in ((0.31, 2.47), (0.59, 2.47), (0.31, 2.7), (0.59, 2.7)): sp.append(tor(0.075, 0.004, (x, y, TZ + 0.0125), ring))
    for k in range(4): sp.append(cyl(0.02, 0.025, (0.25 + k * 0.13, 2.28, 0.82), handle, rot=(math.radians(90), 0, 0)))
    target('stove', sp)
    # กระทะ (เตาหน้า-ซ้าย) · หม้อ (หลัง-ขวา)
    pan = mat('pan', '#2A2D31', 0.35, metal=0.4); woodh = mat('woodhandle', '#6E4A2B', 0.5, wood=('#5A3A20', '#7C5634', 12))
    target('frying pan', [cyl(0.12, 0.04, (0.31, 2.47, TZ + 0.035), pan, r2=0.135), cyl(0.105, 0.004, (0.31, 2.47, TZ + 0.05), mat('panin', '#3B3F45', 0.25, metal=0.6)),
                          cyl(0.015, 0.22, (0.14, 2.38, TZ + 0.065), woodh, rot=(0, math.radians(80), math.radians(28)))])
    target('saucepan', [cyl(0.1, 0.13, (0.59, 2.7, TZ + 0.077), ss, verts=48), tor(0.1, 0.006, (0.59, 2.7, TZ + 0.142), ss), cyl(0.012, 0.18, (0.77, 2.7, TZ + 0.12), blk, rot=(0, math.radians(85), 0))])
    # ไมโครเวฟ
    target('microwave', [box((0.55, 0.38, 0.32), (1.55, 2.68, TZ + 0.16), mat('mw', '#E4E7EA', 0.35, coat=0.3), bevel=0.012), box((0.36, 0.012, 0.23), (1.47, 2.487, TZ + 0.16), ovw, bevel=0.004),
                         box((0.1, 0.012, 0.24), (1.75, 2.487, TZ + 0.16), mat('mwpanel', '#BFC6CD', 0.3), bevel=0.003), cyl(0.018, 0.012, (1.75, 2.478, TZ + 0.22), blk, rot=(math.radians(90), 0, 0)), cyl(0.018, 0.012, (1.75, 2.478, TZ + 0.12), blk, rot=(math.radians(90), 0, 0))])
    # โต๊ะไม้ด้านหน้า + ของบนโต๊ะ
    tw = mat('tablewood', '#B27A45', 0.4, noise=1, nscale=6, bump=0.02, coat=0.15)
    box((2.2, 0.8, 0.05), (0.1, 1.3, 0.75), tw, bevel=0.01)
    for x in (-0.95, 1.15):
        for y in (0.95, 1.65): box((0.06, 0.06, 0.74), (x, y, 0.37), tw)
    Z = 0.775
    target('cutting board', [box((0.42, 0.28, 0.022), (-0.45, 1.28, Z + 0.011), mat('board', '#D2A36A', 0.55, wood=('#BE8B50', '#DDB27C', 8)), bevel=0.008)])
    target('knife', [box((0.18, 0.035, 0.0025), (-0.4, 1.26, Z + 0.024), mat('blade', '#D9DEE3', 0.12, metal=1), rot=(0, 0, math.radians(8)), bevel=0.001), box((0.11, 0.024, 0.016), (-0.56, 1.238, Z + 0.03), mat('kh', '#2B211A', 0.5), rot=(0, 0, math.radians(8)), bevel=0.005)])
    target('spoon', [sph(0.026, (0.08, 1.36, Z + 0.006), steel_m(), scale=(0.75, 1.0, 0.25)), box((0.012, 0.15, 0.004), (0.1, 1.25, Z + 0.004), steel_m(), rot=(0, 0, math.radians(-10)), bevel=0.002)])
    fp = [box((0.012, 0.15, 0.004), (0.22, 1.25, Z + 0.004), steel_m(), rot=(0, 0, math.radians(-10)), bevel=0.002), box((0.032, 0.03, 0.003), (0.205, 1.335, Z + 0.004), steel_m(), rot=(0, 0, math.radians(-10)), bevel=0.001)]
    for k in range(4): fp.append(box((0.004, 0.05, 0.003), (0.19 + k * 0.009 + 0.004, 1.37, Z + 0.004), steel_m(), rot=(0, 0, math.radians(-10)), bevel=0.0008))
    target('fork', fp)
    mugc = mat('mug', '#4E97D1', 0.25, coat=0.7)
    MUG = [cyl(0.045, 0.1, (0.55, 1.36, Z + 0.05), mugc), cyl(0.04, 0.005, (0.55, 1.36, Z + 0.093), mat('cocoa', '#3B2416', 0.15)), tor(0.03, 0.009, (0.6, 1.36, Z + 0.05), mugc, rot=(math.radians(90), 0, 0), arc=-0.0)]
    target('mug', MUG)
    scale_about([o for w, o in TARGETS if w in ('cutting board', 'knife', 'spoon', 'fork', 'mug')], (0.05, 1.3, Z), 1.6)   # ของบนโต๊ะใหญ่ขึ้นให้เห็น/แตะง่าย
    lights(-3.5, 0.5)
    camera((0.05, -0.75, 2.05), (0.05, 1.95, 0.8), lens=20)


def planks(name, c1, c2, seam='#5A3D22'):   # พื้นไม้เป็นแผ่น: Brick texture (ร่องระหว่างแผ่น · สีต่างกันทีละแผ่น) + ลายเสี้ยนละเอียด
    if name in MATS: return MATS[name]
    m = bpy.data.materials.new(name); m.use_nodes = True; N = m.node_tree.nodes; Lk = m.node_tree.links; b = N.get('Principled BSDF')
    tc = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1.0, 1.0, 1.0); Lk.new(tc.outputs['Object'], mp.inputs['Vector'])
    br = N.new('ShaderNodeTexBrick'); br.inputs['Color1'].default_value = lin(c1); br.inputs['Color2'].default_value = lin(c2); br.inputs['Mortar'].default_value = lin(seam)
    br.inputs['Scale'].default_value = 1.0; br.inputs['Mortar Size'].default_value = 0.003; br.inputs['Brick Width'].default_value = 1.6; br.inputs['Row Height'].default_value = 0.16; br.offset = 0.5
    Lk.new(mp.outputs['Vector'], br.inputs['Vector'])
    nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 60; nz.inputs['Detail'].default_value = 6; mpn = N.new('ShaderNodeMapping'); mpn.inputs['Scale'].default_value = (0.15, 6.0, 1.0)
    Lk.new(tc.outputs['Object'], mpn.inputs['Vector']); Lk.new(mpn.outputs['Vector'], nz.inputs['Vector'])
    mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs['Factor'].default_value = 0.35
    Lk.new(br.outputs['Color'], mx.inputs[6]); Lk.new(nz.outputs['Color'], mx.inputs[7]); Lk.new(mx.outputs[2], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.42; b.inputs['Coat Weight'].default_value = 0.25
    bmp = N.new('ShaderNodeBump'); bmp.inputs['Strength'].default_value = 0.25; Lk.new(br.outputs['Fac'], bmp.inputs['Height']); Lk.new(bmp.outputs['Normal'], b.inputs['Normal'])
    MATS[name] = m; return m


def tiles(name, c1, c2, grout='#8E8578', size=0.4, wall=False):
    if name in MATS: return MATS[name]
    m = bpy.data.materials.new(name); m.use_nodes = True; N = m.node_tree.nodes; Lk = m.node_tree.links; b = N.get('Principled BSDF')
    br = N.new('ShaderNodeTexBrick'); br.offset = 0.0; br.inputs['Color1'].default_value = lin(c1); br.inputs['Color2'].default_value = lin(c2); br.inputs['Mortar'].default_value = lin(grout)
    br.inputs['Scale'].default_value = 1.0; br.inputs['Mortar Size'].default_value = 0.006; br.inputs['Brick Width'].default_value = size; br.inputs['Row Height'].default_value = size
    mp = N.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value = (math.radians(90), 0, 0) if wall else (0, 0, 0)   # ผนังอยู่ในระนาบ XZ
    Lk.new(N.new('ShaderNodeTexCoord').outputs['Object'], mp.inputs['Vector']); Lk.new(mp.outputs['Vector'], br.inputs['Vector']); Lk.new(br.outputs['Color'], b.inputs['Base Color']); b.inputs['Roughness'].default_value = 0.3
    bmp = N.new('ShaderNodeBump'); bmp.inputs['Strength'].default_value = 0.3; bmp.invert = True; Lk.new(br.outputs['Fac'], bmp.inputs['Height']); Lk.new(bmp.outputs['Normal'], b.inputs['Normal'])
    MATS[name] = m; return m


def globe_mat():   # ลูกโลก: ทวีปจาก noise (สีเขียว/น้ำตาล) บนพื้นมหาสมุทร
    if 'globe' in MATS: return MATS['globe']
    m = bpy.data.materials.new('globe'); m.use_nodes = True; N = m.node_tree.nodes; Lk = m.node_tree.links; b = N.get('Principled BSDF')
    nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 2.2; nz.inputs['Detail'].default_value = 8; Lk.new(N.new('ShaderNodeTexCoord').outputs['Object'], nz.inputs['Vector'])
    cr = N.new('ShaderNodeValToRGB'); cr.color_ramp.interpolation = 'CONSTANT'; cr.color_ramp.elements[0].color = lin('#2D7DC2'); cr.color_ramp.elements[1].position = 0.55; cr.color_ramp.elements[1].color = lin('#5FA34A')
    e = cr.color_ramp.elements.new(0.66); e.color = lin('#A98A55')
    Lk.new(nz.outputs['Fac'], cr.inputs['Fac']); Lk.new(cr.outputs['Color'], b.inputs['Base Color']); b.inputs['Roughness'].default_value = 0.35; b.inputs['Coat Weight'].default_value = 0.5
    MATS['globe'] = m; return m


def scale_about(objs, c, k):
    from mathutils import Matrix
    M = Matrix.Translation(Vector(c)) @ Matrix.Diagonal((k, k, k, 1)) @ Matrix.Translation(-Vector(c))
    for o in objs: o.matrix_world = M @ o.matrix_world


_steel = None
def steel_m():
    return mat('cutlery', '#CDD3D9', 0.15, metal=1)


# ========================================================= โต๊ะงานอิเล็กทรอนิกส์
def workbench():
    box((6, 6, 0.04), (0, 0, -0.62), mat('benchfloor', '#4A4F57', 0.7), bevel=0)
    box((1.9, 1.15, 0.05), (0, 0.15, -0.025), mat('bench', '#B08356', 0.45, noise=1, nscale=5, bump=0.02), bevel=0.008)
    box((1.6, 0.95, 0.003), (0, 0.15, 0.0015), mat('mat', '#2E6E5E', 0.75, noise=1, nscale=90, bump=0.02), bevel=0)
    Z = 0.003
    # แล็ปท็อป (เปิดฝา · หน้าจอแสดงลายวงจรนามธรรม)
    alu = mat('laptop', '#9AA3AD', 0.32, metal=0.85); keyb = mat('keys', '#2E3238', 0.6); scrn = mat('screen', '#20354F', 0.15, emit='#3B6E9E', emit_k=1.2)
    lp = [box((0.32, 0.22, 0.014), (-0.47, 0.43, Z + 0.007), alu, bevel=0.004), box((0.27, 0.11, 0.002), (-0.47, 0.455, Z + 0.015), keyb, bevel=0),
          box((0.32, 0.012, 0.21), (-0.47, 0.545, Z + 0.11), alu, rot=(math.radians(-14), 0, 0), bevel=0.004), box((0.29, 0.004, 0.18), (-0.47, 0.535, Z + 0.112), scrn, rot=(math.radians(-14), 0, 0), bevel=0)]
    gl = mat('screenline', '#7FD18B', 0.4, emit='#7FD18B', emit_k=2)
    for (x, z, w, h) in ((-0.62, 0.15, 0.08, 0.004), (-0.58, 0.13, 0.004, 0.04), (-0.53, 0.11, 0.1, 0.004), (-0.48, 0.09, 0.004, 0.04)):
        lp.append(box((w, 0.002, h), (x + 0.08, 0.531, Z + z), gl, rot=(math.radians(-14), 0, 0), bevel=0))
    target('laptop', lp)
    # มัลติมิเตอร์
    yel = mat('mmbody', '#F0B429', 0.45); blk = mat('mmblack', '#24272C', 0.45); lcd = mat('mmlcd', '#AFCFA8', 0.25)
    target('multimeter', [box((0.09, 0.16, 0.035), (-0.15, 0.45, Z + 0.0175), yel, bevel=0.012), box((0.065, 0.035, 0.004), (-0.15, 0.505, Z + 0.036), lcd, bevel=0.001),
                          cyl(0.024, 0.01, (-0.15, 0.44, Z + 0.038), blk), box((0.004, 0.02, 0.004), (-0.15, 0.452, Z + 0.044), mat('mmmark', '#E5E9F0', 0.4), bevel=0)]
           + [cyl(0.0065, 0.006, (-0.175 + k * 0.025, 0.392, Z + 0.036), mat('jackr', '#C0392B', 0.4) if k == 0 else blk) for k in range(3)])
    # หัวแร้ง (บนแท่นวาง)
    hd = mat('ironhandle', '#2D3138', 0.5); sh = mat('ironshaft', '#B8C0C8', 0.25, metal=1); tip = mat('irontip', '#B87A4B', 0.3, metal=1)
    a = math.radians(30)
    def at(t): return (0.1 + math.cos(a) * t, 0.48 + math.sin(a) * t, Z + 0.025)
    target('soldering iron', [cyl(0.014, 0.12, at(0.0), hd, rot=(0, math.radians(90), a)), cyl(0.0045, 0.08, at(0.1), sh, rot=(0, math.radians(90), a)), cyl(0.0045, 0.025, at(0.152), tip, rot=(0, math.radians(90), a), r2=0.0008),
                              tube([at(-0.06), (0.0, 0.42, Z + 0.01), (-0.05, 0.4, Z + 0.006)], 0.004, hd)])
    # แว่นขยาย
    rimm = mat('magrim', '#2B2E33', 0.4); lens = mat('lens', '#DDEEF7', 0.02, trans=1.0, ior=1.5)
    target('magnifying glass', [tor(0.055, 0.007, (0.5, 0.48, Z + 0.008), rimm), cyl(0.052, 0.006, (0.5, 0.48, Z + 0.008), lens), cyl(0.011, 0.11, (0.6, 0.4, Z + 0.011), rimm, rot=(0, math.radians(90), math.radians(-40)))])
    # เบรดบอร์ด + LED + ตัวต้านทาน
    wh = mat('bb', '#F2EFE7', 0.6); hole = mat('bbhole', '#5E646B', 0.6)
    bb = [box((0.17, 0.055, 0.009), (0.0, 0.17, Z + 0.0045), wh, bevel=0.002)]
    for r in range(5):
        for c in range(30):
            bb.append(box((0.0018, 0.0018, 0.0008), (-0.077 + c * 0.0053, 0.153 + r * 0.0045 + (0.012 if r > 1 else 0), Z + 0.0092), hole, bevel=0))
    target('breadboard', bb)
    legm = mat('leads', '#C7CDD3', 0.3, metal=1)
    target('LED', [sph(0.0055, (0.03, 0.17, Z + 0.0215), mat('led', '#E23B2E', 0.1, trans=0.4, emit='#FF3B2E', emit_k=3.0)), cyl(0.0055, 0.008, (0.03, 0.17, Z + 0.0165), mat('led', '#E23B2E', 0.1)),
                   cyl(0.0065, 0.0015, (0.03, 0.17, Z + 0.0125), mat('led', '#E23B2E', 0.1)), cyl(0.0006, 0.006, (0.028, 0.17, Z + 0.01), legm), cyl(0.0006, 0.006, (0.032, 0.17, Z + 0.01), legm)])
    rb = mat('resbody', '#D9C29A', 0.5)
    target('resistor', [cyl(0.0028, 0.012, (-0.035, 0.18, Z + 0.013), rb, rot=(0, math.radians(90), 0)), cyl(0.0005, 0.03, (-0.035, 0.18, Z + 0.013), legm, rot=(0, math.radians(90), 0))]
           + [cyl(0.00295, 0.0016, (-0.039 + k * 0.0026, 0.18, Z + 0.013), mat(f'band{k}', ['#7B3F12', '#111111', '#C0392B', '#D4AF37'][k], 0.4), rot=(0, math.radians(90), 0)) for k in range(4)])
    # ไขควง · คีม (วางชิดกัน)
    org = mat('sdhandle', '#E0592A', 0.35, coat=0.4)
    b = math.radians(-18)
    def sd(t): return (-0.42 + math.cos(b) * t, 0.0 + math.sin(b) * t, Z + 0.013)
    target('screwdriver', [cyl(0.013, 0.1, sd(0.0), org, rot=(0, math.radians(90), b), verts=12, bevel=0.002), cyl(0.0035, 0.11, sd(0.105), sh, rot=(0, math.radians(90), b)), cyl(0.0035, 0.012, sd(0.165), sh, rot=(0, math.radians(90), b), r2=0.0008)])
    bl = mat('plierhandle', '#3D74C9', 0.4); jaw = mat('jaw', '#7F8790', 0.3, metal=1)
    P = (-0.33, -0.15)
    def seg(cx, cy, L, w, h, deg, m, z): return box((L, w, h), (P[0] + cx, P[1] + cy, Z + z), m, rot=(0, 0, math.radians(deg)), bevel=0.004)
    import math as _m
    def handle(deg):   # ด้ามจับที่ปลายด้านหนึ่งชนแกนหมุนพอดี
        L = 0.14; a = _m.radians(180 + deg); return seg(_m.cos(a) * L / 2, _m.sin(a) * L / 2, L, 0.017, 0.012, deg, bl, 0.007)
    target('pliers', [handle(-14), handle(16), seg(0.0, 0.0, 0.03, 0.022, 0.012, 0, jaw, 0.008),
                      seg(0.032, 0.003, 0.06, 0.011, 0.008, 4, jaw, 0.009), seg(0.032, -0.006, 0.06, 0.011, 0.008, -4, jaw, 0.012), cyl(0.009, 0.018, (P[0], P[1] - 0.002, Z + 0.012), jaw)])
    # ถ่าน
    target('battery', [cyl(0.0072, 0.045, (-0.2, -0.12, Z + 0.0072), mat('batt', '#2A2E35', 0.35, metal=0.3), rot=(0, math.radians(90), 0)), cyl(0.0074, 0.012, (-0.222, -0.12, Z + 0.0072), mat('battcap', '#C97A3E', 0.35, metal=0.3), rot=(0, math.radians(90), 0)),
                       cyl(0.0025, 0.004, (-0.2295, -0.12, Z + 0.0072), legm, rot=(0, math.radians(90), 0))])
    # ม้วนสายไฟ
    wr = mat('wire', '#C2322A', 0.35)
    target('wire', [cyl(0.05, 0.035, (0.05, -0.12, Z + 0.0175), wr)] + [tor(0.05, 0.0028, (0.05, -0.12, Z + 0.004 + k * 0.0056), wr) for k in range(6)] + [ cyl(0.058, 0.004, (0.05, -0.12, Z + 0.002), mat('spool', '#2E3238', 0.5)),
                    cyl(0.016, 0.042, (0.05, -0.12, Z + 0.021), mat('spoolhole', '#3A3F46', 0.5)), tube([(0.1, -0.12, Z + 0.02), (0.15, -0.15, Z + 0.004), (0.22, -0.13, Z + 0.004)], 0.0025, wr)])
    # แผงวงจร
    pcb = mat('pcb', '#2E8B57', 0.35, coat=0.6); chip = mat('chip', '#1F2328', 0.4); gold = mat('gold', '#D9B44A', 0.25, metal=1)
    pp = [box((0.17, 0.11, 0.003), (0.45, -0.12, Z + 0.0045), pcb, bevel=0.001), box((0.035, 0.025, 0.005), (0.44, -0.11, Z + 0.0085), chip, bevel=0.001), box((0.02, 0.014, 0.004), (0.5, -0.14, Z + 0.008), chip, bevel=0.001)]
    for k in range(6): pp.append(cyl(0.0025, 0.0012, (0.385 + k * 0.022, -0.165, Z + 0.0065), gold))
    for (x, y, w, h) in ((0.4, -0.09, 0.06, 0.002), (0.47, -0.08, 0.002, 0.03), (0.42, -0.14, 0.05, 0.002)): pp.append(box((w, h, 0.0006), (x, y, Z + 0.0062), gold, bevel=0))
    target('circuit board', pp)
    def own(word, k):   # ขยายรอบจุดกึ่งกลางของตัวเอง
        o = dict(TARGETS)[word]; bb = [o.matrix_world @ Vector(c) for c in o.bound_box]; c = sum(bb, Vector()) / 8; c.z = Z; scale_about([o], c, k)
    own('LED', 1.9); own('resistor', 1.9); own('battery', 1.8)
    scale_about([dict(TARGETS)[w] for w in ('breadboard', 'LED', 'resistor')], (0.0, 0.17, Z), 1.6)
    lights(-2.5, 0.45)
    camera((0.0, -0.42, 0.92), (0.0, 0.2, 0.0), lens=28)


# ================================================================ v1.30.0 ด่านเพิ่ม (ห้องนอน · ห้องน้ำ · ห้องนั่งเล่น · ออฟฟิศ · สวน)
def window(x, z=1.75, w=1.1, h=1.3, wall_y=3.0):
    box((w, 0.05, h), (x, wall_y - 0.03, z), mat('window', '#9FC3E2', 0.05, emit='#CFE3F7', emit_k=0.7), bevel=0.0)
    fr = mat('wframe2', '#F1EEE8', 0.5)
    for (sx, sz, dx, dz) in ((w + 0.1, 0.06, 0, h / 2), (w + 0.1, 0.06, 0, -h / 2), (0.06, h + 0.06, -w / 2, 0), (0.06, h + 0.06, w / 2, 0), (0.04, h, 0, 0)):
        box((sx, 0.07, sz), (x + dx, wall_y - 0.06, z + dz), fr)


def bedroom():
    room(planks('bfloor', '#A7744A', '#BD8A5B'), mat('bwall', '#C9DDEB', 0.9, noise=1, nscale=8, bump=0.02))
    window(-1.05)
    # ม่าน (จีบผ้า = ทรงกระบอกเรียงกัน)
    cur = mat('curtain', '#D9725B', 0.85, noise=1, nscale=120, bump=0.05)
    cp = [cyl(0.012, 1.6, (-1.05, 2.88, 2.47), mat('rod', '#8A8F96', 0.3, metal=1), rot=(0, math.radians(90), 0))]
    for side in (-1, 1):
        for k in range(6): cp.append(cyl(0.035, 1.75, (-1.05 + side * (0.42 + k * 0.055), 2.86 - (k % 2) * 0.025, 1.55), cur, verts=16))
    target('curtain', cp)
    # ตู้เสื้อผ้า
    wd = mat('wardrobe', '#E8DCC8', 0.45, coat=0.2); hd = mat('bhandle', '#9DA4AB', 0.25, metal=1)
    target('wardrobe', [box((0.95, 0.6, 2.05), (-2.3, 2.65, 1.025), wd, bevel=0.012), box((0.004, 0.61, 1.95), (-2.3, 2.64, 1.03), mat('seam', '#8E8676', 0.6), bevel=0),
                        box((0.02, 0.02, 0.3), (-2.36, 2.33, 1.1), hd), box((0.02, 0.02, 0.3), (-2.24, 2.33, 1.1), hd)])
    # โต๊ะข้างเตียง (ฉาก) + โคมไฟ + นาฬิกาปลุก
    box((0.48, 0.42, 0.55), (-0.3, 2.7, 0.275), mat('nstand', '#A9784B', 0.45, wood=('#94653C', '#B88A5C', 9)), bevel=0.01)
    NZ = 0.55
    target('lamp', [cyl(0.08, 0.025, (-0.38, 2.75, NZ + 0.0125), mat('lampbase', '#4A4E55', 0.3, metal=0.7)), cyl(0.01, 0.3, (-0.38, 2.75, NZ + 0.17), mat('lampbase', '#4A4E55', 0.3)),
                    cyl(0.16, 0.2, (-0.38, 2.75, NZ + 0.4), mat('shade', '#F6EBD3', 0.8, emit='#FFE2B0', emit_k=0.6), r2=0.1)])
    target('alarm clock', [cyl(0.06, 0.04, (-0.2, 2.6, NZ + 0.075), mat('aclock', '#2F80C9', 0.3, coat=0.5), rot=(math.radians(90), 0, 0)), cyl(0.05, 0.005, (-0.2, 2.578, NZ + 0.075), mat('aface', '#FBFAF6', 0.4), rot=(math.radians(90), 0, 0)),
                           sph(0.022, (-0.24, 2.6, NZ + 0.135), mat('abell', '#C9CED4', 0.2, metal=1)), sph(0.022, (-0.16, 2.6, NZ + 0.135), mat('abell', '#C9CED4', 0.2, metal=1)),
                           box((0.004, 0.003, 0.035), (-0.2, 2.574, NZ + 0.09), mat('ahand', '#222', 0.4), bevel=0), box((0.028, 0.003, 0.004), (-0.19, 2.574, NZ + 0.075), mat('ahand', '#222', 0.4), bevel=0),
                           cyl(0.006, 0.02, (-0.235, 2.6, NZ + 0.03), mat('ahand', '#222', 0.4)), cyl(0.006, 0.02, (-0.165, 2.6, NZ + 0.03), mat('ahand', '#222', 0.4))])
    own_scale('alarm clock', 1.7, NZ)
    # เตียง
    bw = mat('bedwood', '#8C5E3C', 0.45, wood=('#7A4F31', '#9C6C47', 8)); sheet = mat('sheet', '#F5F3EE', 0.8, noise=1, nscale=40, bump=0.03)
    target('bed', [box((1.55, 2.0, 0.3), (0.95, 1.95, 0.2), bw, bevel=0.015), box((1.6, 0.08, 1.05), (0.95, 2.95, 0.53), bw, bevel=0.02), box((1.5, 1.95, 0.2), (0.95, 1.97, 0.45), sheet, bevel=0.05)])
    target('pillow', [box((0.62, 0.36, 0.14), (0.95, 2.68, 0.6), mat('pillow', '#FFFFFF', 0.85, noise=1, nscale=30, bump=0.05), bevel=0.06, sub=1)])
    target('blanket', [box((1.58, 1.25, 0.05), (0.95, 1.55, 0.565), mat('blanket', '#2F8F8A', 0.9, noise=1, nscale=150, bump=0.1), bevel=0.02, sub=1),
                       box((1.58, 0.012, 0.32), (0.95, 0.935, 0.42), mat('blanket', '#2F8F8A', 0.9), bevel=0.006)])
    fur = mat('teddy', '#A86F3D', 0.95, noise=1, nscale=250, bump=0.25); muz = mat('muzzle', '#E3C39A', 0.9)
    T = (0.45, 2.45, 0.66)
    target('teddy bear', [sph(0.13, (T[0], T[1], T[2] + 0.06), fur, scale=(1, 0.85, 1.1)), sph(0.09, (T[0], T[1] - 0.02, T[2] + 0.25), fur), sph(0.035, (T[0] - 0.065, T[1] - 0.01, T[2] + 0.32), fur), sph(0.035, (T[0] + 0.065, T[1] - 0.01, T[2] + 0.32), fur),
                          sph(0.035, (T[0], T[1] - 0.1, T[2] + 0.23), muz), sph(0.045, (T[0] - 0.12, T[1] - 0.05, T[2] + 0.07), fur), sph(0.045, (T[0] + 0.12, T[1] - 0.05, T[2] + 0.07), fur),
                          sph(0.05, (T[0] - 0.07, T[1] - 0.12, T[2] - 0.04), fur), sph(0.05, (T[0] + 0.07, T[1] - 0.12, T[2] - 0.04), fur), sph(0.012, (T[0] - 0.03, T[1] - 0.085, T[2] + 0.27), mat('eye', '#111', 0.2)), sph(0.012, (T[0] + 0.03, T[1] - 0.085, T[2] + 0.27), mat('eye', '#111', 0.2))])
    # ชั้นหนังสือ (ขวา) + กระจกบนผนัง
    sw = mat('shelf', '#F0ECE4', 0.5)
    bs = [box((0.75, 0.32, 0.03), (2.45, 2.8, z), sw, bevel=0.004) for z in (0.02, 0.4, 0.78)] + [box((0.03, 0.32, 0.8), (2.45 + x, 2.8, 0.4), sw, bevel=0.004) for x in (-0.36, 0.36)] + [box((0.75, 0.02, 0.8), (2.45, 2.96, 0.4), sw, bevel=0)]
    cols = ['#C0392B', '#2E86C1', '#F1C40F', '#27AE60', '#8E44AD', '#E67E22', '#16A085', '#D35400']
    for k in range(8): bs.append(box((0.05, 0.22, 0.26 + (k % 3) * 0.03), (2.16 + k * 0.075, 2.8, 0.05 + 0.13 + (k % 3) * 0.015), mat(f'bk{k}', cols[k], 0.6), bevel=0.003))
    for k in range(6): bs.append(box((0.05, 0.22, 0.24 + (k % 2) * 0.04), (2.2 + k * 0.07, 2.8, 0.43 + 0.13), mat(f'bk{(k + 3) % 8}', cols[(k + 3) % 8], 0.6), bevel=0.003))
    target('bookshelf', bs)
    target('mirror', [cyl(0.3, 0.02, (2.45, 2.96, 1.65), mat('mirrorglass', '#DDE4EA', 0.02, metal=1), rot=(math.radians(90), 0, 0), verts=64), tor(0.3, 0.025, (2.45, 2.95, 1.65), mat('mframe', '#C9A45C', 0.3, metal=1), rot=(math.radians(90), 0, 0))])
    for o in (dict(TARGETS)['mirror'],): o.scale = (1, 1, 1)
    # พรม + รองเท้าแตะ
    target('rug', [box((1.5, 0.95, 0.012), (0.3, 0.85, 0.006), mat('rug', '#7B5EA7', 0.95, noise=1, nscale=60, bump=0.15), bevel=0.004),
                   box((1.3, 0.75, 0.002), (0.3, 0.85, 0.013), mat('rugin', '#E6C36A', 0.95, noise=1, nscale=60), bevel=0)])
    sl = mat('slipper', '#F28DB2', 0.9, noise=1, nscale=200, bump=0.2)
    target('slippers', [box((0.11, 0.26, 0.045), (0.12, 0.8, 0.036), sl, bevel=0.03, sub=1), box((0.11, 0.26, 0.045), (0.28, 0.77, 0.036), sl, rot=(0, 0, math.radians(-10)), bevel=0.03, sub=1)])
    lights(-1.05, 0.55)
    camera((0.15, -0.85, 1.95), (0.15, 1.95, 0.8), lens=20)


def own_scale(word, k, zbase):
    o = dict(TARGETS)[word]; bb = [o.matrix_world @ Vector(c) for c in o.bound_box]; c = sum(bb, Vector()) / 8; c.z = zbase; scale_about([o], c, k)


def bathroom():
    room(tiles('btile', '#D6D9DC', '#CFD3D6', grout='#9AA0A6', size=0.3), tiles('bwallt', '#E3F0F2', '#D9EAED', grout='#B8C8CC', size=0.15, wall=True))
    white = mat('porcelain', '#F7F8F8', 0.12, coat=0.8); chrome = mat('chrome', '#D6DCE2', 0.08, metal=1)
    # อ่างอาบน้ำ (ซ้าย) + ฝักบัว
    target('bathtub', [box((1.65, 0.78, 0.55), (-1.95, 2.58, 0.275), white, bevel=0.06), box((1.45, 0.58, 0.02), (-1.95, 2.58, 0.5), mat('water', '#9FD3E0', 0.02, trans=0.6), bevel=0.05),
                       cyl(0.02, 0.12, (-1.3, 2.9, 0.62), chrome, rot=(math.radians(90), 0, 0))])
    target('shower', [tube([(-2.3, 2.97, 1.0), (-2.3, 2.97, 2.05), (-2.3, 2.75, 2.12)], 0.016, chrome), cyl(0.09, 0.03, (-2.3, 2.72, 2.08), chrome, rot=(math.radians(25), 0, 0), r2=0.05),
                      cyl(0.03, 0.06, (-2.3, 2.95, 1.1), chrome, rot=(math.radians(90), 0, 0))])
    duck = mat('duck', '#F7D02C', 0.3, coat=0.5)
    target('rubber duck', [sph(0.07, (-1.3, 2.25, 0.6), duck, scale=(1.2, 1, 0.8)), sph(0.045, (-1.27, 2.21, 0.67), duck), cyl(0.02, 0.03, (-1.26, 2.165, 0.665), mat('beak', '#F28A1C', 0.4), rot=(math.radians(90), 0, 0), r2=0.006),
                           sph(0.008, (-1.29, 2.18, 0.69), mat('eye', '#111', 0.2)), sph(0.008, (-1.24, 2.18, 0.69), mat('eye', '#111', 0.2))])
    own_scale('rubber duck', 1.6, 0.55)
    target('bath mat', [box((0.8, 0.5, 0.015), (-1.6, 1.85, 0.0075), mat('bathmat', '#5BA7B5', 0.95, noise=1, nscale=200, bump=0.3), bevel=0.01)])
    # ราวผ้าเช็ดตัว + ผ้าเช็ดตัว
    tw = mat('towel', '#E86F5A', 0.95, noise=1, nscale=220, bump=0.25)
    target('towel', [cyl(0.012, 0.6, (-0.55, 2.94, 1.45), chrome, rot=(0, math.radians(90), 0)), box((0.48, 0.03, 0.7), (-0.55, 2.92, 1.12), tw, bevel=0.012), box((0.48, 0.035, 0.04), (-0.55, 2.915, 0.95), mat('towelst', '#FFFFFF', 0.95), bevel=0.01)])
    # ตู้อ่างล้างหน้า + อ่าง + กระจก
    target('sink', [box((1.0, 0.5, 0.75), (0.55, 2.72, 0.375), mat('vanity', '#5C6B7A', 0.4, coat=0.3), bevel=0.012), box((1.04, 0.54, 0.05), (0.55, 2.7, 0.775), white, bevel=0.01),
                    sph(0.2, (0.55, 2.7, 0.8), mat('basin2', '#E9EEF1', 0.1, coat=0.8), scale=(1.1, 0.8, 0.12)), tube([(0.55, 2.94, 0.8), (0.55, 2.94, 0.98), (0.55, 2.84, 0.99)], 0.013, chrome)])
    target('mirror', [box((0.85, 0.02, 0.75), (0.55, 2.97, 1.55), mat('mirrorglass', '#DDE4EA', 0.02, metal=1), bevel=0.003), box((0.9, 0.025, 0.04), (0.55, 2.965, 1.94), chrome), box((0.9, 0.025, 0.04), (0.55, 2.965, 1.16), chrome)])
    CZ = 0.8
    target('toothbrush', [box((0.17, 0.014, 0.012), (0.3, 2.62, CZ + 0.012), mat('tbh', '#1E7BD8', 0.3), rot=(0, 0, math.radians(12)), bevel=0.005), box((0.03, 0.012, 0.016), (0.385, 2.64, CZ + 0.024), mat('bristle', '#FFFFFF', 0.9), rot=(0, 0, math.radians(12)), bevel=0.002)])
    target('toothpaste', [box((0.15, 0.04, 0.025), (0.86, 2.6, CZ + 0.02), mat('tp', '#FFFFFF', 0.35, coat=0.3), rot=(0, 0, math.radians(-8)), bevel=0.012), box((0.04, 0.042, 0.027), (0.79, 2.61, CZ + 0.02), mat('tpstripe', '#2E7DD6', 0.35), rot=(0, 0, math.radians(-8)), bevel=0.012),
                          cyl(0.013, 0.025, (0.945, 2.588, CZ + 0.02), mat('tpcap', '#2E7DD6', 0.35), rot=(0, math.radians(90), math.radians(-8)))])
    target('soap', [cyl(0.06, 0.01, (0.88, 2.82, CZ + 0.005), mat('dish', '#4CAF83', 0.2, coat=0.5)), box((0.08, 0.05, 0.025), (0.88, 2.82, CZ + 0.022), mat('soap', '#EE6F9A', 0.35, coat=0.2), bevel=0.012)])
    for w in ('toothbrush', 'toothpaste', 'soap'): own_scale(w, 2.3, CZ)
    # ชักโครก + กระดาษชำระ
    target('toilet', [box((0.45, 0.2, 0.42), (1.95, 2.85, 0.62), white, bevel=0.03), cyl(0.18, 0.4, (1.95, 2.55, 0.2), white, r2=0.13), sph(0.2, (1.95, 2.48, 0.42), white, scale=(0.95, 1.25, 0.25)),
                      tor(0.17, 0.025, (1.95, 2.48, 0.45), white, rot=(0, 0, 0)), box((0.05, 0.03, 0.02), (2.12, 2.82, 0.86), chrome)])
    target('toilet paper', [cyl(0.06, 0.11, (1.35, 2.9, 0.72), mat('tpaper', '#FAFAF7', 0.9, noise=1, nscale=80, bump=0.1), rot=(0, math.radians(90), 0)), cyl(0.012, 0.16, (1.35, 2.9, 0.72), chrome, rot=(0, math.radians(90), 0)),
                            box((0.012, 0.06, 0.012), (1.27, 2.94, 0.72), chrome), box((0.11, 0.004, 0.12), (1.35, 2.85, 0.64), mat('tpaper', '#FAFAF7', 0.9), bevel=0)])
    own_scale('toilet paper', 1.4, 0.72)
    lights(0.5, 0.6)
    camera((0.0, -0.45, 1.85), (0.0, 2.3, 0.75), lens=20)


def living_room():
    room(planks('lfloor', '#8F6A4A', '#A47B57'), mat('lwall', '#EFE3D0', 0.9, noise=1, nscale=8, bump=0.02))
    # ภาพแขวน (ภาพนามธรรม: สีเป็นบล็อก)
    pf = [box((1.0, 0.03, 0.7), (-0.25, 2.96, 1.85), mat('pframe', '#3A2C22', 0.4), bevel=0.006)]
    for (x, z, w, h, c) in ((-0.5, 1.95, 0.4, 0.38, '#E9B44C'), (-0.08, 1.95, 0.42, 0.38, '#3F7CAC'), (-0.5, 1.68, 0.4, 0.18, '#D1495B'), (-0.08, 1.68, 0.42, 0.18, '#EDE6D6')):
        pf.append(box((w, 0.008, h), (x, 2.942, z), mat(f'paint{c}', c, 0.7), bevel=0))
    target('picture frame', pf)
    # โซฟา
    sf = mat('sofa', '#5F7C8A', 0.9, noise=1, nscale=150, bump=0.12)
    target('sofa', [box((2.2, 0.85, 0.42), (-0.25, 2.5, 0.21), sf, bevel=0.06), box((2.2, 0.25, 0.85), (-0.25, 2.82, 0.45), sf, bevel=0.07), box((0.22, 0.85, 0.62), (-1.35, 2.5, 0.31), sf, bevel=0.07),
                    box((0.22, 0.85, 0.62), (0.85, 2.5, 0.31), sf, bevel=0.07), box((0.96, 0.62, 0.14), (-0.75, 2.42, 0.49), sf, bevel=0.06), box((0.96, 0.62, 0.14), (0.25, 2.42, 0.49), sf, bevel=0.06)])
    target('cushion', [box((0.48, 0.16, 0.42), (-0.85, 2.6, 0.75), mat('cushion', '#E5A93A', 0.9, noise=1, nscale=120, bump=0.1), rot=(math.radians(-15), 0, math.radians(6)), bevel=0.08, sub=1)])
    # โคมไฟตั้งพื้น (ซ้ายของโซฟา)
    target('floor lamp', [cyl(0.16, 0.03, (-1.75, 2.6, 0.015), mat('flbase', '#2F3237', 0.3, metal=0.8)), cyl(0.015, 1.5, (-1.75, 2.6, 0.77), mat('flbase', '#2F3237', 0.3)),
                          cyl(0.24, 0.3, (-1.75, 2.6, 1.6), mat('flshade', '#F3E6CC', 0.8, emit='#FFE0A8', emit_k=0.7), r2=0.16)])
    # ทีวีบนชั้นวาง (ซ้าย หันเข้าห้อง)
    rot = math.radians(55)
    def R(x, y): return (-2.35 + x * math.cos(rot) - y * math.sin(rot), 1.4 + x * math.sin(rot) + y * math.cos(rot))
    box((1.3, 0.42, 0.45), (*R(0, 0), 0.225), mat('tvstand', '#3B3B3F', 0.4, wood=('#3A2F28', '#4D3E33', 10)), rot=(0, 0, rot), bevel=0.01)
    target('television', [box((1.15, 0.05, 0.66), (*R(0, 0.02), 0.85), mat('tvbody', '#17191C', 0.25, metal=0.4), rot=(0, 0, rot), bevel=0.008),
                          box((1.08, 0.01, 0.6), (*R(0, -0.006), 0.85), mat('tvscreen', '#1C2B3D', 0.08, coat=1, emit='#2C4A6E', emit_k=0.5), rot=(0, 0, rot), bevel=0),
                          box((0.3, 0.18, 0.02), (*R(0, 0.02), 0.46), mat('tvbody', '#17191C', 0.25), rot=(0, 0, rot), bevel=0.004), box((0.05, 0.03, 0.06), (*R(0, 0.03), 0.5), mat('tvbody', '#17191C', 0.25), rot=(0, 0, rot), bevel=0.003)])
    # อาร์มแชร์ (ขวา หันเข้ากลางห้อง)
    ac = mat('armchair', '#B4553F', 0.9, noise=1, nscale=150, bump=0.12); r2 = math.radians(-35)
    def A(x, y): return (2.05 + x * math.cos(r2) - y * math.sin(r2), 1.45 + x * math.sin(r2) + y * math.cos(r2))
    target('armchair', [box((0.85, 0.8, 0.42), (*A(0, 0), 0.21), ac, rot=(0, 0, r2), bevel=0.06), box((0.85, 0.2, 0.8), (*A(0, 0.32), 0.45), ac, rot=(0, 0, r2), bevel=0.07),
                        box((0.17, 0.8, 0.6), (*A(-0.38, 0), 0.3), ac, rot=(0, 0, r2), bevel=0.06), box((0.17, 0.8, 0.6), (*A(0.38, 0), 0.3), ac, rot=(0, 0, r2), bevel=0.06)])
    # ต้นไม้ในกระถาง (มุมขวาหลัง)
    leaf = mat('leaf', '#3E8E41', 0.5, coat=0.3, noise=1, nscale=40)
    hp = [cyl(0.2, 0.4, (2.45, 2.65, 0.2), mat('pot', '#D9D4CA', 0.4, coat=0.3), r2=0.15)]
    import random as _r; _r.seed(3)
    for k in range(13):   # ใบยาวปลายแหลม (ทรงลิ้นมังกร) แผ่ออกจากกระถาง
        a = k * 2.4; h = 0.55 + _r.random() * 0.55; lean = math.radians(8 + _r.random() * 18)
        cx = 2.45 + math.cos(a) * 0.06; cy = 2.65 + math.sin(a) * 0.06
        hp.append(cyl(0.045, h, (cx + math.cos(a) * math.sin(lean) * h / 2, cy + math.sin(a) * math.sin(lean) * h / 2, 0.38 + math.cos(lean) * h / 2), leaf, rot=(-math.sin(a) * lean, math.cos(a) * lean, a), verts=6, r2=0.004))
    target('houseplant', hp)
    # โต๊ะกลาง + ของบนโต๊ะ
    ct = mat('ctable', '#C89B6D', 0.35, wood=('#B5875A', '#D7AE80', 6), coat=0.3)
    target('coffee table', [box((1.3, 0.7, 0.05), (-0.2, 1.05, 0.42), ct, bevel=0.012)] + [box((0.05, 0.05, 0.4), (-0.2 + x, 1.05 + y, 0.2), ct) for x in (-0.6, 0.6) for y in (-0.3, 0.3)])
    Z = 0.445
    vc = mat('vase', '#2C6E91', 0.15, coat=0.8)
    vp = [cyl(0.06, 0.2, (-0.7, 1.15, Z + 0.1), vc, r2=0.04), sph(0.07, (-0.7, 1.15, Z + 0.07), vc, scale=(1, 1, 0.9))]
    for k in range(5):
        a = k * 1.26; vp.append(cyl(0.004, 0.22, (-0.7 + math.cos(a) * 0.02, 1.15 + math.sin(a) * 0.02, Z + 0.3), mat('stem', '#4F7A2E', 0.6), rot=(math.cos(a) * 0.25, math.sin(a) * 0.25, 0), verts=8))
        vp.append(sph(0.035, (-0.7 + math.cos(a) * 0.06, 1.15 + math.sin(a) * 0.06, Z + 0.41), mat(f'flower{k % 3}', ['#E84A5F', '#F7D046', '#FF9F43'][k % 3], 0.6), scale=(1, 1, 0.6)))
    target('vase', vp)
    tpc = mat('teapot', '#F2EFE9', 0.15, coat=0.8)
    target('teapot', [sph(0.08, (-0.25, 1.2, Z + 0.07), tpc, scale=(1, 1, 0.8)), cyl(0.03, 0.02, (-0.25, 1.2, Z + 0.135), tpc), sph(0.015, (-0.25, 1.2, Z + 0.152), mat('tplid', '#C85A3A', 0.3)),
                      cyl(0.014, 0.1, (-0.16, 1.2, Z + 0.09), tpc, rot=(0, math.radians(55), 0), r2=0.008), tor(0.045, 0.01, (-0.34, 1.2, Z + 0.08), tpc, rot=(math.radians(90), 0, 0), arc=-0.0)])
    target('remote control', [box((0.05, 0.17, 0.018), (0.15, 0.95, Z + 0.009), mat('remote', '#25282D', 0.4), rot=(0, 0, math.radians(25)), bevel=0.008),
                              cyl(0.008, 0.004, (0.135, 1.02, Z + 0.019), mat('rbtn', '#D64541', 0.4))] + [box((0.01, 0.008, 0.003), (0.15 + (k % 3 - 1) * 0.013 - (k // 3) * 0.01, 0.97 - (k // 3) * 0.022 + (k % 3 - 1) * 0.005, Z + 0.019), mat('rkey', '#9AA1A9', 0.4), rot=(0, 0, math.radians(25)), bevel=0) for k in range(9)])
    target('magazine', [box((0.24, 0.32, 0.008), (0.3, 1.15, Z + 0.004), mat('mag', '#F2F2F2', 0.4, coat=0.3), rot=(0, 0, math.radians(-12)), bevel=0.001),
                        box((0.2, 0.15, 0.001), (0.3, 1.2, Z + 0.0085), mat('magimg', '#E07A5F', 0.5), rot=(0, 0, math.radians(-12)), bevel=0), box((0.2, 0.06, 0.001), (0.31, 1.07, Z + 0.0085), mat('magimg2', '#3D405B', 0.5), rot=(0, 0, math.radians(-12)), bevel=0)])
    scale_about([dict(TARGETS)[w] for w in ('vase', 'teapot', 'remote control', 'magazine')], (-0.2, 1.05, Z), 1.45)
    lights(-1.5, 0.55)
    camera((0.0, -1.05, 1.95), (0.0, 1.8, 0.7), lens=20)


def office():
    room(tiles('ofloor', '#7D8590', '#848C97', grout='#6B727C', size=0.5), mat('owall', '#E6E9ED', 0.9, noise=1, nscale=8, bump=0.02))
    window(1.9, z=1.8, w=1.3, h=1.2)
    # บอร์ดประกาศ
    bb = [box((1.2, 0.03, 0.8), (-0.35, 2.96, 1.75), mat('cork', '#B98B5A', 0.9, noise=1, nscale=200, bump=0.3), bevel=0.004)]
    for (x, z) in ((-0.55, 1.95), (-0.1, 1.9), (-0.25, 1.6), (0.05, 1.55)): bb.append(box((0.2, 0.005, 0.2 if z > 1.7 else 0.14), (x, 2.94, z), mat('note', '#FFFFFF', 0.7), rot=(0, math.radians(5 * math.sin(x * 9)), 0), bevel=0))
    bb.append(box((0.14, 0.006, 0.14), (-0.75, 2.938, 1.6), mat('sticky', '#FFE066', 0.7), bevel=0))
    for k, (x, z) in enumerate(((-0.55, 2.04), (-0.1, 1.99), (-0.25, 1.66), (0.05, 1.61))): bb.append(sph(0.012, (x, 2.93, z), mat(f'pin{k}', ['#E74C3C', '#3498DB', '#2ECC71', '#F39C12'][k], 0.3)))
    bb += [box((1.24, 0.035, 0.03), (-0.35, 2.955, 1.75 + d), mat('cframe', '#8C6A44', 0.5)) for d in (-0.4, 0.4)]
    target('bulletin board', bb)
    # ตู้เอกสาร (ซ้าย)
    gm = mat('cabinet2', '#8F98A3', 0.35, metal=0.7)
    fc = [box((0.5, 0.6, 1.3), (-2.3, 2.65, 0.65), gm, bevel=0.008)]
    for k in range(3): fc += [box((0.46, 0.01, 0.38), (-2.3, 2.345, 0.25 + k * 0.42), mat('drawer', '#A2ABB5', 0.35, metal=0.7), bevel=0.004), box((0.16, 0.02, 0.025), (-2.3, 2.335, 0.36 + k * 0.42), mat('bhandle', '#9DA4AB', 0.25, metal=1))]
    target('filing cabinet', fc)
    # เครื่องพิมพ์ (บนตู้เตี้ยขวา)
    box((0.75, 0.5, 0.7), (2.2, 2.5, 0.35), mat('lowcab', '#E8E4DC', 0.45), bevel=0.008)
    pw = mat('printer', '#EDEFF1', 0.35, coat=0.2); pdk = mat('pdark', '#3A3F46', 0.4)
    target('printer', [box((0.5, 0.4, 0.22), (2.2, 2.5, 0.81), pw, bevel=0.02), box((0.38, 0.25, 0.01), (2.2, 2.4, 0.925), pdk, bevel=0.003), box((0.3, 0.12, 0.004), (2.2, 2.27, 0.75), mat('paper2', '#FFFFFF', 0.8), bevel=0),
                       box((0.06, 0.004, 0.03), (2.38, 2.299, 0.87), pdk, bevel=0)])
    # โต๊ะทำงาน
    dw = mat('odesk', '#D8C3A0', 0.35, wood=('#C9B18A', '#E2CFAE', 4), coat=0.2); lg = mat('legmetal', '#3D434B', 0.35, metal=0.8)
    target('desk', [box((1.9, 0.85, 0.04), (-0.2, 1.75, 0.74), dw, bevel=0.006)] + [box((0.05, 0.75, 0.72), (-0.2 + x, 1.75, 0.36), lg) for x in (-0.9, 0.9)] + [box((1.8, 0.02, 0.4), (-0.2, 2.15, 0.5), lg, bevel=0.002)])
    Z = 0.76
    target('monitor', [box((0.7, 0.04, 0.42), (-0.25, 2.0, Z + 0.4), mat('monbody', '#1C1F24', 0.3), bevel=0.008), box((0.66, 0.006, 0.38), (-0.25, 1.977, Z + 0.4), mat('monscreen', '#29507A', 0.1, emit='#4C88C2', emit_k=0.8), bevel=0),
                       box((0.05, 0.05, 0.2), (-0.25, 2.03, Z + 0.1), mat('monbody', '#1C1F24', 0.3)), box((0.24, 0.16, 0.015), (-0.25, 2.02, Z + 0.0075), mat('monbody', '#1C1F24', 0.3), bevel=0.004)])
    kb = [box((0.44, 0.14, 0.018), (-0.25, 1.62, Z + 0.009), mat('kbbody', '#2A2D33', 0.4), bevel=0.005)]
    for r in range(4):
        for c in range(13): kb.append(box((0.026, 0.024, 0.008), (-0.25 - 0.19 + c * 0.0315, 1.575 + r * 0.03, Z + 0.021), mat('kcap', '#E9ECEF', 0.5), bevel=0.002))
    target('keyboard', kb)
    target('mouse', [sph(0.035, (0.12, 1.6, Z + 0.012), mat('mouse', '#D9DDE2', 0.3, coat=0.4), scale=(0.75, 1.15, 0.5)), box((0.002, 0.03, 0.004), (0.12, 1.625, Z + 0.028), mat('mline', '#6B727C', 0.4), bevel=0)])
    ph = mat('phone', '#2C3036', 0.35)
    target('telephone', [box((0.2, 0.2, 0.06), (-0.92, 1.85, Z + 0.03), ph, rot=(0, 0, math.radians(15)), bevel=0.02), box((0.22, 0.06, 0.04), (-0.93, 1.92, Z + 0.075), ph, rot=(0, 0, math.radians(15)), bevel=0.02),
                         box((0.09, 0.09, 0.004), (-0.905, 1.8, Z + 0.061), mat('ppad', '#8E959D', 0.4), rot=(0, 0, math.radians(15)), bevel=0.002)])
    target('stapler', [box((0.16, 0.04, 0.03), (0.45, 1.85, Z + 0.025), mat('stapler', '#C0392B', 0.3, coat=0.4), rot=(0, 0, math.radians(-20)), bevel=0.012), box((0.17, 0.045, 0.012), (0.45, 1.85, Z + 0.006), mat('stbase', '#2C3036', 0.4), rot=(0, 0, math.radians(-20)), bevel=0.004)])
    hm = mat('headph', '#30343B', 0.35)
    target('headphones', [tor(0.08, 0.012, (0.5, 1.6, Z + 0.06), hm, rot=(math.radians(90), 0, math.radians(30))), cyl(0.04, 0.03, (0.43, 1.56, Z + 0.02), hm), cyl(0.04, 0.03, (0.57, 1.64, Z + 0.02), hm),
                          cyl(0.032, 0.005, (0.43, 1.56, Z + 0.036), mat('cushionh', '#5A6068', 0.8)), cyl(0.032, 0.005, (0.57, 1.64, Z + 0.036), mat('cushionh', '#5A6068', 0.8))])
    target('envelope', [box((0.22, 0.12, 0.004), (-0.75, 1.55, Z + 0.002), mat('envelope', '#F4E9D2', 0.7), rot=(0, 0, math.radians(-10)), bevel=0.001),
                        box((0.16, 0.003, 0.0012), (-0.75, 1.575, Z + 0.0045), mat('flap', '#D9CBB0', 0.7), rot=(0, 0, math.radians(-10 + 25)), bevel=0), box((0.16, 0.003, 0.0012), (-0.75, 1.575, Z + 0.0045), mat('flap', '#D9CBB0', 0.7), rot=(0, 0, math.radians(-10 - 25)), bevel=0)])
    scale_about([dict(TARGETS)[w] for w in ('keyboard', 'mouse', 'telephone', 'stapler', 'headphones', 'envelope')], (-0.2, 1.7, Z), 1.35)
    own_scale('mouse', 1.9, Z); own_scale('stapler', 1.4, Z)   # ชิ้นเล็กมาก: ใหญ่ขึ้นให้เห็น/แตะได้
    # เก้าอี้สำนักงาน (หน้าโต๊ะ ขวา)
    oc = mat('ochair', '#2F3A4A', 0.6, noise=1, nscale=150, bump=0.05); cm = mat('chromeleg', '#AEB6BF', 0.2, metal=1)
    chp = [box((0.5, 0.48, 0.08), (0.75, 1.05, 0.48), oc, bevel=0.03), box((0.48, 0.07, 0.55), (0.75, 0.82, 0.85), oc, rot=(math.radians(-10), 0, 0), bevel=0.03), cyl(0.025, 0.35, (0.75, 1.05, 0.27), cm)]
    for k in range(5):
        a = k * 2 * math.pi / 5; chp.append(box((0.3, 0.035, 0.03), (0.75 + math.cos(a) * 0.15, 1.05 + math.sin(a) * 0.15, 0.07), cm, rot=(0, 0, a), bevel=0.006)); chp.append(sph(0.03, (0.75 + math.cos(a) * 0.29, 1.05 + math.sin(a) * 0.29, 0.03), mat('wheel', '#1E2125', 0.4)))
    target('office chair', chp)
    lights(1.9, 0.55)
    camera((0.0, -0.75, 1.95), (-0.05, 1.95, 0.75), lens=20)


def garden():
    box((12, 10, 0.05), (0, -1.0, -0.025), mat('grass', '#5C9E3F', 0.9, noise=1, nscale=120, bump=0.4), bevel=0)
    fw = mat('fence', '#B9875A', 0.6, wood=('#A57549', '#C99A6B', 6))
    for k in range(-14, 15): box((0.28, 0.05, 1.5 + 0.05 * (k % 2)), (k * 0.3, 3.05, 0.75), fw, bevel=0.008)
    for z in (0.35, 1.2): box((9, 0.04, 0.09), (0, 3.0, z), fw, bevel=0.005)
    # ต้นไม้ (ซ้ายหลัง)
    lf = mat('treeleaf', '#3F8A3A', 0.7, noise=1, nscale=30, bump=0.3)
    tp = [cyl(0.16, 2.2, (-2.4, 2.6, 1.1), mat('bark', '#6B4A30', 0.9, noise=1, nscale=40, bump=0.4), r2=0.11)]
    for (x, y, z, r) in ((-2.4, 2.6, 2.5, 0.75), (-2.85, 2.5, 2.2, 0.55), (-1.95, 2.55, 2.25, 0.55), (-2.4, 2.4, 2.05, 0.5), (-2.6, 2.7, 2.9, 0.45)): tp.append(sph(r, (x, y, z), lf))
    target('tree', tp)
    # ม้านั่ง (กลางหลัง) + ถุงมือบนม้านั่ง
    bwd = mat('benchwood', '#9C6B43', 0.55, wood=('#8A5C38', '#AE7D52', 7)); bm = mat('benchiron', '#2E3134', 0.4, metal=0.7)
    bp = [box((1.4, 0.12, 0.035), (0.3, 2.45 + d * 0.13, 0.46), bwd, bevel=0.006) for d in (-1, 0, 1)] + [box((1.4, 0.035, 0.1), (0.3, 2.66, 0.62 + d * 0.13), bwd, bevel=0.006) for d in (0, 1, 2)]
    bp += [box((0.05, 0.45, 0.45), (0.3 + x, 2.48, 0.225), bm, bevel=0.006) for x in (-0.62, 0.62)] + [box((0.05, 0.04, 0.45), (0.3 + x, 2.68, 0.7), bm) for x in (-0.62, 0.62)]
    target('bench', bp)
    gv = mat('glove', '#7EC8E3', 0.85, noise=1, nscale=200, bump=0.15)
    gp = []
    for (x, a) in ((0.05, 15), (0.3, -20)):
        gp.append(box((0.1, 0.15, 0.025), (x, 2.42, 0.49), gv, rot=(0, 0, math.radians(a)), bevel=0.012))
        for f in range(4): gp.append(box((0.018, 0.07, 0.02), (x - 0.033 + f * 0.022 - math.sin(math.radians(a)) * 0.1, 2.42 + math.cos(math.radians(a)) * 0.1, 0.49), gv, rot=(0, 0, math.radians(a)), bevel=0.008))
    target('gloves', gp)
    own_scale('gloves', 1.5, 0.48)
    # บ้านนก (บนเสา ขวาหลัง) · ทานตะวัน
    bh = mat('birdhouse', '#D2553F', 0.5); roof = mat('roof', '#3E5C76', 0.5)
    target('birdhouse', [cyl(0.03, 1.4, (1.75, 2.75, 0.7), mat('pole', '#8A6A4B', 0.7)), box((0.3, 0.28, 0.3), (1.75, 2.75, 1.55), bh, bevel=0.01), cyl(0.045, 0.01, (1.75, 2.605, 1.58), mat('hole', '#111', 0.8), rot=(math.radians(90), 0, 0)),
                         box((0.24, 0.36, 0.02), (1.66, 2.75, 1.78), roof, rot=(0, math.radians(-40), 0), bevel=0.004), box((0.24, 0.36, 0.02), (1.84, 2.75, 1.78), roof, rot=(0, math.radians(40), 0), bevel=0.004)])
    sfl = []
    for (x, y, h) in ((2.55, 2.4, 1.7), (2.3, 2.15, 1.4)):
        sfl.append(cyl(0.018, h, (x, y, h / 2), mat('sfstem', '#4E7D2C', 0.6), verts=10))
        sfl.append(cyl(0.09, 0.04, (x, y - 0.02, h + 0.05), mat('sfcenter', '#4A2E19', 0.9, noise=1, nscale=300, bump=0.4), rot=(math.radians(75), 0, 0)))
        for p in range(14):
            a = p * 2 * math.pi / 14; sfl.append(sph(0.07, (x + math.cos(a) * 0.15, y - 0.03, h + 0.05 + math.sin(a) * 0.15), mat('petal', '#F7C22B', 0.6), scale=(1, 0.25, 0.45), rot=(math.radians(75), a, 0)))
        sfl.append(sph(0.09, (x + 0.1, y, h * 0.55), mat('sfleaf', '#4E8B2C', 0.6), scale=(1.4, 0.3, 0.7)))
    target('sunflower', sfl)
    # พลั่ว + คราด (พิงรั้ว)
    wdh = mat('toolwood', '#B98A5A', 0.55); mt = mat('toolmetal', '#8C949C', 0.3, metal=1)
    target('shovel', [cyl(0.03, 1.1, (-0.8, 2.75, 0.75), wdh, rot=(math.radians(-12), 0, 0)), box((0.3, 0.03, 0.38), (-0.8, 2.66, 0.19), mt, rot=(math.radians(-12), 0, 0), bevel=0.02), box((0.2, 0.05, 0.05), (-0.8, 2.87, 1.3), wdh, rot=(math.radians(-12), 0, 0))])
    rk = [cyl(0.028, 1.4, (1.3, 2.78, 0.72), wdh, rot=(math.radians(-10), 0, 0)), box((0.5, 0.045, 0.045), (1.3, 2.66, 0.06 + 0.0), mt, rot=(math.radians(-10), 0, 0), bevel=0.004)]
    for k in range(9): rk.append(cyl(0.01, 0.1, (1.3 - 0.22 + k * 0.055, 2.64, 0.02), mt, rot=(math.radians(-10), 0, 0)))
    target('rake', rk)
    # รถเข็น (ซ้ายหน้า)
    wb = mat('wbarrow', '#2E86C1', 0.35, coat=0.4)
    wx, wy = -1.35, 1.55   # รถเข็น: มองด้านข้าง (ล้อหน้าซ้าย · ด้ามจับยื่นไปขวา)
    target('wheelbarrow', [cyl(0.3, 0.3, (wx, wy, 0.5), wb, r2=0.46, verts=4, rot=(0, 0, math.radians(45)), bevel=0.02), cyl(0.26, 0.012, (wx, wy, 0.635), mat('wbin', '#1F5F8B', 0.5), r2=0.4, verts=4, rot=(0, 0, math.radians(45)), bevel=0),
                           cyl(0.17, 0.07, (wx - 0.55, wy, 0.17), mat('tyre', '#202225', 0.7), rot=(math.radians(90), 0, 0)), cyl(0.06, 0.075, (wx - 0.55, wy, 0.17), mt, rot=(math.radians(90), 0, 0)),
                           cyl(0.02, 1.45, (wx + 0.05, wy - 0.18, 0.4), mt, rot=(0, math.radians(78), 0)), cyl(0.02, 1.45, (wx + 0.05, wy + 0.18, 0.4), mt, rot=(0, math.radians(78), 0)),
                           cyl(0.018, 0.3, (wx + 0.3, wy - 0.18, 0.15), mt), cyl(0.018, 0.3, (wx + 0.3, wy + 0.18, 0.15), mt),
                           cyl(0.028, 0.14, (wx + 0.76, wy - 0.18, 0.55), mat('grip', '#1E2125', 0.6), rot=(0, math.radians(78), 0)), cyl(0.028, 0.14, (wx + 0.76, wy + 0.18, 0.55), mat('grip', '#1E2125', 0.6), rot=(0, math.radians(78), 0))])
    # ถัง · กระถางดอกไม้ · บัวรดน้ำ · สายยาง
    target('bucket', [cyl(0.14, 0.26, (-0.35, 1.95, 0.13), mat('bucket', '#C9D0D6', 0.25, metal=1, noise=1, nscale=200), r2=0.17), tor(0.17, 0.006, (-0.35, 1.95, 0.26), mt), tor(0.16, 0.004, (-0.35, 1.95, 0.3), mt, rot=(0, math.radians(90), 0), arc=0.0)])
    tc = mat('terracotta', '#C8693F', 0.75, noise=1, nscale=80, bump=0.1)
    fp = [cyl(0.15, 0.24, (-0.15, 0.75, 0.12), tc, r2=0.19), tor(0.19, 0.02, (-0.15, 0.75, 0.24), tc), cyl(0.17, 0.01, (-0.15, 0.75, 0.235), mat('soil', '#3E2A1C', 0.95))]
    for k in range(7):
        a = k * 0.9; fp.append(cyl(0.006, 0.25, (-0.15 + math.cos(a) * 0.06, 0.75 + math.sin(a) * 0.06, 0.36), mat('sfstem', '#4E7D2C', 0.6), verts=8))
        fp.append(sph(0.045, (-0.15 + math.cos(a) * 0.08, 0.75 + math.sin(a) * 0.08, 0.5), mat(f'gflower{k % 3}', ['#E84A5F', '#B565D8', '#FF8C42'][k % 3], 0.6), scale=(1, 1, 0.6)))
    target('flowerpot', fp)
    wc = mat('wcan', '#3BAA6E', 0.35, coat=0.4)
    target('watering can', [cyl(0.13, 0.25, (0.85, 0.95, 0.125), wc), cyl(0.025, 0.42, (0.62, 0.95, 0.24), wc, rot=(0, math.radians(-55), 0), r2=0.014), cyl(0.045, 0.03, (0.45, 0.95, 0.36), wc, rot=(0, math.radians(-55), 0)),
                            tor(0.1, 0.014, (0.88, 0.95, 0.27), wc, rot=(math.radians(90), 0, 0), arc=-0.0)])
    hz = mat('hose', '#2FB34F', 0.4, coat=0.3)
    target('hose', [tor(0.2 - k * 0.025, 0.018, (1.9, 1.3, 0.018 + k * 0.004), hz) for k in range(5)] + [tube([(2.1, 1.3, 0.02), (2.3, 1.5, 0.02), (2.5, 1.9, 0.02), (2.7, 2.6, 0.3)], 0.018, hz)])
    # แสงกลางแจ้ง
    w = sc.world or bpy.data.worlds.new('W'); sc.world = w; w.use_nodes = True
    bg = w.node_tree.nodes.get('Background'); bg.inputs[0].default_value = lin('#BFD9F2'); bg.inputs[1].default_value = 0.9
    L = bpy.data.lights.new('S', 'SUN'); L.energy = 3.2; L.angle = math.radians(8); L.color = lin('#FFF2DC')[:3]
    o = bpy.data.objects.new('S', L); o.rotation_euler = (math.radians(50), math.radians(-25), math.radians(-30)); sc.collection.objects.link(o)
    camera((0.0, -0.85, 1.85), (0.0, 1.95, 0.7), lens=20)


{'classroom': classroom, 'kitchen': kitchen, 'workbench': workbench, 'bedroom': bedroom, 'bathroom': bathroom, 'living-room': living_room, 'office': office, 'garden': garden}[SCENE]()

# ---------------- เรนเดอร์ภาพจริง ----------------
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = SAMPLES
try: sc.cycles.use_denoising = True; sc.cycles.denoiser = 'OPENIMAGEDENOISE'
except Exception: pass
sc.render.resolution_x = WIDTH; sc.render.resolution_y = int(WIDTH * 2 / 3); sc.render.resolution_percentage = 100
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Punchy' if 'AgX - Punchy' in [l.identifier for l in bpy.types.ColorManagedViewSettings.bl_rna.properties['look'].enum_items] else 'None'
sc.view_settings.exposure = -0.2
sc.render.image_settings.file_format = 'PNG'; sc.render.filepath = os.path.join(OUT, f'{SCENE}.png')
bpy.ops.render.render(write_still=True)
print('[pq] beauty done', flush=True)

# ---------------- ภาพ ID (สีแบนต่อวัตถุเป้าหมาย · ไม่ลบรอยหยัก) ----------------
ids = {}
black = bpy.data.materials.new('IDBLACK'); black.use_nodes = True
nb = black.node_tree.nodes; [nb.remove(n) for n in list(nb)]; e = nb.new('ShaderNodeEmission'); e.inputs[0].default_value = (0, 0, 0, 1); o_ = nb.new('ShaderNodeOutputMaterial'); black.node_tree.links.new(e.outputs[0], o_.inputs[0])
tset = {o.name for _, o in TARGETS}
for ob in sc.objects:
    if ob.type == 'MESH' and ob.name not in tset:
        ob.data.materials.clear(); ob.data.materials.append(black)
for i, (word, ob) in enumerate(TARGETS):
    v = (i + 1) * 16
    m = bpy.data.materials.new(f'ID{i}'); m.use_nodes = True
    n = m.node_tree.nodes; [n.remove(x) for x in list(n)]; em = n.new('ShaderNodeEmission'); em.inputs[0].default_value = (v / 255, 0, 0, 1); out = n.new('ShaderNodeOutputMaterial'); m.node_tree.links.new(em.outputs[0], out.inputs[0])
    ob.data.materials.clear(); ob.data.materials.append(m)
    ids[word] = v
for ob in sc.objects:
    if ob.type == 'LIGHT': ob.hide_render = True
sc.world.node_tree.nodes.get('Background').inputs[1].default_value = 0
sc.cycles.samples = 1; sc.cycles.use_denoising = False; sc.cycles.filter_width = 0.01
sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'; sc.display_settings.display_device = 'sRGB'
sc.sequencer_colorspace_settings.name = 'Linear Rec.709' if False else sc.sequencer_colorspace_settings.name
sc.render.image_settings.color_management = 'OVERRIDE'; sc.render.image_settings.view_settings.view_transform = 'Raw' if 'Raw' in [x.identifier for x in bpy.types.ColorManagedViewSettings.bl_rna.properties['view_transform'].enum_items] else 'Standard'
sc.render.filepath = os.path.join(OUT, f'{SCENE}_id.png')
bpy.ops.render.render(write_still=True)
json.dump({'scene': SCENE, 'width': WIDTH, 'height': int(WIDTH * 2 / 3), 'ids': ids, 'order': [w for w, _ in TARGETS]}, open(os.path.join(OUT, f'{SCENE}_ids.json'), 'w'), indent=1)
print('[pq] id done', ids, flush=True)
