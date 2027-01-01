"""
v1.43.0 จุดพักใจ — พร็อพ 3 มิติที่ออกแบบจริง (แทนกล่อง/ทรงกระบอกต่อกัน) สำหรับในบ้านพัก · ในเต็นท์ · ลานกางเต็นท์
  /home/claude/bpyenv/bin/python scripts/calm/blender/build_props.py <out.glb> [preview_dir]
  · หน่วยเมตร · Blender Z ขึ้น · ด้านหน้าของพร็อพ = −Y (ใน three.js = +Z) · จุดกำเนิด = กึ่งกลางพื้นใต้พร็อพ
  · สีเก็บเป็น vertex color (COLOR_0, linear) — ฉากใช้สีจากไฟล์ตรง ๆ (ไม่มี texture) เข้ากับสไตล์ low-poly เดิมของจุดพักใจ
  · สีคีย์ #FF00FF / #800080 = สีผ้าเต็นท์ (ฉากแทนด้วยสีของเต็นท์แต่ละหลังตอนวาง)
  · มุมโค้ง (bevel) · เบาะ/หมอนนุ่ม (subdivision) · ไม้มีเฉดต่างกันทีละแผ่น · ผิวเรียบเฉพาะชิ้นนุ่ม (ผ้า) — ที่เหลือเหลี่ยมแบบ stylized
"""
import math
import os
import random
import sys

import bpy  # noqa: I001 (ต้อง import bpy ก่อน bmesh)
import bmesh
from mathutils import Euler, Matrix, Vector

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
OUT = os.path.abspath(argv[0] if argv else 'calm-props.glb')
PREV = argv[1] if len(argv) > 1 and argv[1] != '-' else None
ONLYP = set(argv[2].split(',')) if len(argv) > 2 else None   # เรนเดอร์ตัวอย่างเฉพาะบางชิ้น
RND = random.Random(2570)
TAU = math.pi * 2

bpy.ops.wm.read_factory_settings(use_empty=True)


def lin(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c] + [1.0]


def shade(h, k):
    h = h.lstrip('#')
    c = [max(0, min(255, round(int(h[i:i + 2], 16) * k))) for i in (0, 2, 4)]
    return '#%02x%02x%02x' % tuple(c)


PARTS = []


def _apply(ob):
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    old = ob.data
    ob.modifiers.clear()
    ob.data = me
    bpy.data.meshes.remove(old)


def finish(ob, color, bevel=0.0, seg=2, smooth=False, sub=0, angle=40):
    if bevel > 0:
        m = ob.modifiers.new('bev', 'BEVEL'); m.width = bevel; m.segments = seg; m.limit_method = 'ANGLE'; m.angle_limit = math.radians(angle)
    if sub:
        m = ob.modifiers.new('sub', 'SUBSURF'); m.levels = sub; m.render_levels = sub
    bpy.context.view_layer.objects.active = ob
    _apply(ob)
    ob.data.transform(ob.matrix_world); ob.matrix_world = Matrix.Identity(4)
    for p in ob.data.polygons:
        p.use_smooth = smooth
    me = ob.data
    ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
    col = lin(color)
    for i in range(len(ca.data)):
        ca.data[i].color = col
    PARTS.append(ob)
    return ob


def _xf(ob, loc, rot, scale):
    ob.location = loc
    ob.rotation_euler = Euler(rot, 'XYZ')
    ob.scale = scale
    bpy.context.view_layer.update()


def box(sx, sy, sz, loc, color, bevel=0.01, seg=2, rot=(0, 0, 0), smooth=False):
    bpy.ops.mesh.primitive_cube_add(size=1)
    ob = bpy.context.active_object; _xf(ob, loc, rot, (sx, sy, sz))
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(ob, color, bevel=min(bevel, sx * 0.45, sy * 0.45, sz * 0.45), seg=seg, smooth=smooth)


def cyl(r, h, loc, color, verts=12, bevel=0.004, rot=(0, 0, 0), r2=None, smooth=False, seg=1):
    if r2 is None:
        bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=h)
    else:
        bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r, radius2=r2, depth=h)
    ob = bpy.context.active_object; _xf(ob, loc, rot, (1, 1, 1))
    return finish(ob, color, bevel=min(bevel, h * 0.4, r * 0.4), seg=seg, smooth=smooth)


def ball(r, loc, color, scale=(1, 1, 1), seg=12, rings=8, smooth=True, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=rings, radius=r)
    ob = bpy.context.active_object; _xf(ob, loc, rot, scale)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(ob, color, smooth=smooth)


def cushion(sx, sy, sz, loc, color, rot=(0, 0, 0), puff=1.0):
    """เบาะ/หมอนนุ่ม: กล่องลบมุมโค้งมาก (bevel 3 ขั้น) + ซอย 1 ระดับ (ผิวนุ่ม) + ป่องกลางเล็กน้อย — ทรงยังเป็นเบาะ ไม่ใช่ก้อนกลม"""
    bpy.ops.mesh.primitive_cube_add(size=1)
    ob = bpy.context.active_object
    ob.scale = (sx, sy, sz); bpy.context.view_layer.update(); bpy.ops.object.transform_apply(scale=True)
    m = ob.modifiers.new('bev', 'BEVEL'); m.width = min(sx, sy, sz) * 0.32; m.segments = 2
    m2 = ob.modifiers.new('sub', 'SUBSURF'); m2.levels = 1
    _apply(ob)
    for v in ob.data.vertices:   # ป่องกลาง (หมอนจริงตรงกลางนูน)
        k = 1 - min(1, (abs(v.co.x) / (sx / 2)) ** 2 + (abs(v.co.y) / (sy / 2)) ** 2)
        v.co.z += math.copysign(sz * 0.12 * puff * max(0, k), v.co.z)
    _xf(ob, loc, rot, (1, 1, 1))
    return finish(ob, color, smooth=True)


def torus(R, r, loc, color, rot=(0, 0, 0), major=16, minor=6):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=major, minor_segments=minor)
    ob = bpy.context.active_object; _xf(ob, loc, rot, (1, 1, 1))
    return finish(ob, color, smooth=True)


def poly(pts, depth, loc, color, rot=(0, 0, 0), bevel=0.0, smooth=False):
    """แผ่นรูปหลายเหลี่ยม (จุด x,z) หนา depth ตามแกน Y"""
    bm = bmesh.new()
    f = [bm.verts.new((x, -depth / 2, z)) for x, z in pts]
    b = [bm.verts.new((x, depth / 2, z)) for x, z in pts]
    bm.faces.new(f); bm.faces.new(list(reversed(b)))
    n = len(pts)
    for i in range(n):
        bm.faces.new((f[i], b[i], b[(i + 1) % n], f[(i + 1) % n]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('poly'); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new('poly', me); bpy.context.collection.objects.link(ob)
    _xf(ob, loc, rot, (1, 1, 1))
    return finish(ob, color, bevel=bevel, smooth=smooth)


def grid(nx, ny, fn, color, smooth=True):
    """พื้นผิวจากฟังก์ชัน fn(u,v) -> (x,y,z) (u,v ∈ [0,1]) — ผ้าม่าน/ผ้าเต็นท์/ผ้าใบ (หนาด้วย solidify)"""
    bm = bmesh.new()
    vs = [[bm.verts.new(fn(i / nx, j / ny)) for i in range(nx + 1)] for j in range(ny + 1)]
    for j in range(ny):
        for i in range(nx):
            bm.faces.new((vs[j][i], vs[j][i + 1], vs[j + 1][i + 1], vs[j + 1][i]))
    me = bpy.data.meshes.new('grid'); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new('grid', me); bpy.context.collection.objects.link(ob)
    m = ob.modifiers.new('sol', 'SOLIDIFY'); m.thickness = 0.02; m.offset = 0
    return finish(ob, color, smooth=smooth)


def tube(a, b, r, color, verts=8):
    a = Vector(a); b = Vector(b); d = b - a
    rot = d.to_track_quat('Z', 'Y').to_euler()
    return cyl(r, d.length, (a + b) / 2, color, verts=verts, rot=rot, bevel=0)


PROPS = {}


def prop(name):
    """รวมชิ้นส่วนที่สร้างตั้งแต่ครั้งก่อนเป็นวัตถุเดียวชื่อ name"""
    global PARTS
    bpy.ops.object.select_all(action='DESELECT')
    for o in PARTS:
        o.select_set(True)
    bpy.context.view_layer.objects.active = PARTS[0]
    bpy.ops.object.join()
    ob = bpy.context.active_object; ob.name = name; ob.data.name = name
    PROPS[name] = ob
    PARTS = []
    return ob


# ---------------------------------------------------------------- สีหลัก
WOOD, WOOD_D, WOOD_L = '#8A5A34', '#5E3B22', '#A9744A'
FABRIC = '#A5483C'
STONE = ['#8E8A84', '#7F7B75', '#9C978F', '#87837C', '#A39E95']


def planks(n, w, d, h, loc, color, axis='x', gap=0.008):
    """แผ่นไม้เรียงกัน (สีต่างกันเล็กน้อยทีละแผ่น)"""
    x0, y0, z0 = loc
    for i in range(n):
        c = shade(color, 0.9 + RND.random() * 0.2)
        if axis == 'x':
            pw = (w - gap * (n - 1)) / n
            box(pw, d, h, (x0 - w / 2 + pw / 2 + i * (pw + gap), y0, z0), c, bevel=0.006)
        else:
            pd = (d - gap * (n - 1)) / n
            box(w, pd, h, (x0, y0 - d / 2 + pd / 2 + i * (pd + gap), z0), c, bevel=0.006)


# ================================================================ ในบ้านพัก
def sofa():
    box(1.5, 0.62, 0.14, (0, 0.03, 0.13), WOOD_D, bevel=0.02)
    for x in (-0.68, 0.68):
        for y in (-0.22, 0.28):
            cyl(0.03, 0.08, (x, y, 0.04), '#3A2414', r2=0.022, verts=8)
    for x in (-0.345, 0.345):
        cushion(0.67, 0.56, 0.13, (x, -0.02, 0.265), FABRIC, puff=0.35)
        cushion(0.66, 0.17, 0.36, (x, 0.235, 0.47), shade(FABRIC, 0.94), rot=(math.radians(-12), 0, 0), puff=0.25)
    box(1.5, 0.12, 0.46, (0, 0.31, 0.37), shade(FABRIC, 0.82), bevel=0.04, seg=3)
    for sx in (-1, 1):
        box(0.15, 0.66, 0.26, (sx * 0.745, 0.02, 0.3), shade(FABRIC, 0.88), bevel=0.05, seg=3)
        cyl(0.085, 0.66, (sx * 0.745, 0.02, 0.43), shade(FABRIC, 0.9), rot=(math.radians(90), 0, 0), verts=14, smooth=True)
    cushion(0.32, 0.13, 0.3, (0.5, 0.16, 0.5), '#E0A93A', rot=(math.radians(-15), 0, math.radians(-12)))
    cushion(0.3, 0.12, 0.28, (-0.52, 0.17, 0.5), '#3E7C9A', rot=(math.radians(-15), 0, math.radians(14)))
    # ผ้าห่มพาดพนักแขน
    grid(6, 10, lambda u, v: (0.62 + 0.14 * math.sin(v * math.pi) * 0.0 + (0.24 * v if v < 0.5 else 0.12 + 0.02 * (v - 0.5)), -0.2 + 0.36 * u, 0.52 - (0 if v < 0.55 else (v - 0.55) * 0.75) + 0.015 * math.sin(u * 9)), '#EBD9B4')
    prop('sofa')


def coffee_table():
    planks(4, 0.9, 0.5, 0.04, (0, 0, 0.225), WOOD, axis='y')
    box(0.82, 0.42, 0.05, (0, 0, 0.185), WOOD_D, bevel=0.01)
    for x in (-0.38, 0.38):
        for y in (-0.19, 0.19):
            cyl(0.026, 0.19, (x, y, 0.1), WOOD_D, r2=0.02, verts=8)
            torus(0.03, 0.008, (x, y, 0.13), WOOD_L)
    box(0.76, 0.36, 0.02, (0, 0, 0.06), WOOD, bevel=0.006)
    for k, c in enumerate(['#3E7C9A', '#B7412E', '#4E8A3C']):   # หนังสือซ้อน
        box(0.22 - k * 0.02, 0.16, 0.03, (0.22, -0.02, 0.262 + k * 0.032), c, bevel=0.006, rot=(0, 0, 0.1 * k))
    ball(0.065, (-0.12, 0.04, 0.3), '#F4EFE2', scale=(1, 1, 0.82))                    # กาน้ำชา
    cyl(0.028, 0.02, (-0.12, 0.04, 0.355), '#F4EFE2', verts=10)
    ball(0.016, (-0.12, 0.04, 0.37), '#C8553D')
    tube((-0.06, 0.04, 0.29), (0.0, 0.04, 0.33), 0.012, '#F4EFE2')
    torus(0.035, 0.008, (-0.19, 0.04, 0.3), '#F4EFE2', rot=(math.radians(90), 0, 0))
    for x in (-0.3, 0.02):
        cyl(0.03, 0.05, (x, -0.13, 0.27), '#F4EFE2', r2=0.026, verts=10)
        cyl(0.026, 0.005, (x, -0.13, 0.293), '#7A4E2E', verts=10)
    prop('coffee_table')


def bed():
    for sx in (-1, 1):
        cyl(0.045, 0.9, (sx * 0.58, 0.95, 0.45), WOOD_D, verts=10)       # เสาหัวเตียง
        ball(0.05, (sx * 0.58, 0.95, 0.93), WOOD_L)
        cyl(0.04, 0.55, (sx * 0.58, -0.95, 0.275), WOOD_D, verts=10)     # เสาปลายเตียง
        ball(0.045, (sx * 0.58, -0.95, 0.57), WOOD_L)
        box(0.05, 1.86, 0.14, (sx * 0.58, 0, 0.22), WOOD, bevel=0.01)   # ราวข้าง
    box(1.12, 0.05, 0.5, (0, 0.95, 0.62), WOOD, bevel=0.015)
    for k in range(5):
        box(0.15, 0.06, 0.34, (-0.44 + k * 0.22, 0.95, 0.62), shade(WOOD, 0.85), bevel=0.01)
    cyl(0.03, 1.12, (0, 0.95, 0.88), WOOD_L, rot=(0, math.radians(90), 0), verts=10)
    box(1.12, 0.045, 0.28, (0, -0.95, 0.36), WOOD, bevel=0.012)
    cushion(1.1, 1.84, 0.17, (0, 0, 0.36), '#F1EBDD', puff=0.3)            # ฟูก
    grid(10, 14, lambda u, v: (-0.58 + 1.16 * u, -0.92 + 1.28 * v, 0.47 + 0.02 * math.sin(u * 7 + v * 4) - (0.08 * (abs(u - 0.5) * 2) ** 6)), '#4F73B8')   # ผ้านวม (ห้อยขอบ)
    box(1.12, 0.14, 0.05, (0, 0.38, 0.49), '#F0E6D2', bevel=0.02, seg=3)   # ขอบผ้าห่มพับ
    for x in (-0.26, 0.26):
        cushion(0.44, 0.27, 0.12, (x, 0.72, 0.52), '#FFFFFF', rot=(math.radians(-10), 0, 0))
    grid(8, 4, lambda u, v: (-0.56 + 1.12 * u, -0.8 + 0.3 * v, 0.5 + 0.03 * math.sin(v * math.pi)), '#C8553D')   # ผ้าคลุมปลายเตียง
    prop('bed')


def nightstand():
    box(0.46, 0.4, 0.44, (0, 0, 0.27), WOOD, bevel=0.015)
    box(0.4, 0.02, 0.15, (0, -0.205, 0.36), WOOD_L, bevel=0.008)
    ball(0.018, (0, -0.225, 0.36), '#C9A44A')
    box(0.4, 0.02, 0.15, (0, -0.205, 0.18), WOOD_L, bevel=0.008)
    ball(0.018, (0, -0.225, 0.18), '#C9A44A')
    for x in (-0.2, 0.2):
        for y in (-0.16, 0.16):
            cyl(0.02, 0.05, (x, y, 0.025), WOOD_D, verts=8)
    cyl(0.07, 0.03, (0.05, 0.02, 0.505), '#8A6A44', verts=12)          # โคมตั้งโต๊ะ
    cyl(0.012, 0.16, (0.05, 0.02, 0.6), '#C9A44A', verts=8)
    cyl(0.13, 0.17, (0.05, 0.02, 0.74), '#F6E2B0', r2=0.08, verts=16)
    box(0.12, 0.09, 0.03, (-0.12, -0.05, 0.505), '#B7412E', bevel=0.006, rot=(0, 0, 0.3))   # หนังสือ
    prop('nightstand')


def round_table():
    cyl(0.5, 0.045, (0, 0, 0.77), WOOD, verts=24, bevel=0.012, seg=2)
    cyl(0.44, 0.03, (0, 0, 0.735), WOOD_D, verts=24)
    cyl(0.06, 0.6, (0, 0, 0.42), WOOD_D, verts=10)
    torus(0.075, 0.02, (0, 0, 0.52), WOOD_L)
    for k in range(3):   # ขาโค้ง 3 ขา
        a = k * TAU / 3
        tube((0, 0, 0.14), (math.cos(a) * 0.3, math.sin(a) * 0.3, 0.02), 0.03, WOOD_D)
        ball(0.035, (math.cos(a) * 0.3, math.sin(a) * 0.3, 0.025), WOOD_D)
    grid(16, 2, lambda u, v: (math.cos(u * TAU) * (0.3 + 0.24 * v), math.sin(u * TAU) * (0.3 + 0.24 * v), 0.795 - (0.06 * v * v if v > 0.6 else 0) + 0.0), '#F4EFE2')   # ผ้าปูโต๊ะ
    cyl(0.08, 0.012, (-0.15, 0.05, 0.81), '#F4EFE2', verts=14)
    cyl(0.04, 0.14, (0.08, -0.05, 0.875), '#3E7C9A', r2=0.026, verts=10)   # แจกัน
    for k in range(4):
        a = k * 1.6
        tube((0.08, -0.05, 0.94), (0.08 + math.cos(a) * 0.05, -0.05 + math.sin(a) * 0.05, 1.02), 0.004, '#3F7A3A')
        ball(0.025, (0.08 + math.cos(a) * 0.05, -0.05 + math.sin(a) * 0.05, 1.03), ['#F2C14E', '#E8743A', '#F6A3C5', '#FFFFFF'][k])
    prop('round_table')


def stool():
    cyl(0.19, 0.045, (0, 0, 0.42), WOOD, verts=16, bevel=0.012)
    cushion(0.32, 0.32, 0.05, (0, 0, 0.47), '#C8553D', puff=0.6)
    for k in range(3):
        a = k * TAU / 3 + 0.5
        tube((math.cos(a) * 0.1, math.sin(a) * 0.1, 0.4), (math.cos(a) * 0.17, math.sin(a) * 0.17, 0.0), 0.022, WOOD_D)
    torus(0.12, 0.012, (0, 0, 0.16), WOOD_D)
    prop('stool')


def bookshelf():
    W, D, H = 1.0, 0.3, 1.62
    for sx in (-1, 1):
        box(0.04, D, H, (sx * (W / 2 - 0.02), 0, H / 2), WOOD_D, bevel=0.008)
    box(W + 0.06, D + 0.04, 0.05, (0, 0, H + 0.02), WOOD_D, bevel=0.012)
    box(W, D, 0.08, (0, 0, 0.04), WOOD_D, bevel=0.008)
    box(W - 0.06, 0.02, H, (0, D / 2 - 0.01, H / 2), shade(WOOD_D, 0.8), bevel=0)
    shelves = [0.08, 0.46, 0.84, 1.22]
    for z in shelves[1:]:
        box(W - 0.06, D - 0.03, 0.03, (0, 0.0, z), WOOD, bevel=0.006)
    cols = ['#B7412E', '#3E7C9A', '#D8A23A', '#4E8A3C', '#8A4FA0', '#E8D8B8', '#2E4A6E', '#C8553D']
    for si, z in enumerate(shelves):
        x = -W / 2 + 0.06
        end = W / 2 - 0.06 - (0.22 if si == 1 else 0) - (0.2 if si == 3 else 0)
        while x < end:
            w = 0.03 + RND.random() * 0.03; h = 0.2 + RND.random() * 0.1
            lean = 0.18 if RND.random() < 0.12 else 0
            box(w, 0.2, h, (x + w / 2, -0.02, z + 0.015 + h / 2), cols[RND.randrange(len(cols))], bevel=0, rot=(0, lean, 0))
            x += w + 0.004 + (0.05 if lean else 0)
        if si == 1:
            cyl(0.07, 0.11, (W / 2 - 0.15, -0.02, z + 0.07), '#B5653A', r2=0.055, verts=10)
            for k in range(6):
                a = k * 1.05
                poly([(0, 0), (0.03, 0.06), (0, 0.16), (-0.03, 0.06)], 0.008, (W / 2 - 0.15 + math.cos(a) * 0.02, -0.02 + math.sin(a) * 0.02, z + 0.13), '#4E9E43', rot=(0.4 * math.sin(a), 0.5 * math.cos(a), a))
        if si == 3:
            box(0.16, 0.16, 0.12, (W / 2 - 0.14, -0.02, z + 0.075), '#E8D8B8', bevel=0.01)   # กล่องเก็บของ
    prop('bookshelf')


def fireplace():
    W, D = 1.44, 0.56
    # ก้อนหินก่อ (มน · เฉดต่างกัน) รอบช่องเตา + เสาเตา
    rows = 9
    for r in range(rows):
        z = 0.1 + r * 0.15
        x = -W / 2 + (0.0 if r % 2 else 0.12)
        while x < W / 2 - 0.02:
            w = 0.2 + RND.random() * 0.1
            w = min(w, W / 2 - x)
            cx = x + w / 2
            if not (abs(cx) < 0.36 and z < 0.88):
                box(w - 0.015, D, 0.14, (cx, 0, z), STONE[RND.randrange(5)], bevel=0.03, seg=1)
            x += w
    box(0.78, D * 0.7, 0.08, (0, 0, 0.9), '#77736E', bevel=0.02)   # คานหินเหนือช่องเตา
    box(0.66, 0.04, 0.72, (0, D / 2 - 0.02, 0.48), '#1E1814', bevel=0)   # ผนังในเตา (เข้ม)
    for sx in (-1, 1):
        box(0.04, D * 0.8, 0.72, (sx * 0.35, 0.04, 0.48), '#2A221D', bevel=0)
    box(W + 0.24, 0.46, 0.08, (0, -D / 2 - 0.12, 0.04), '#6F6B66', bevel=0.02)   # แผ่นหินหน้าเตา
    box(W + 0.12, 0.24, 0.09, (0, -0.06, 1.48), WOOD_D, bevel=0.015)      # หิ้งเตา
    for sx in (-1, 1):
        poly([(0, 0), (0.08, 0), (0.08, 0.14), (0.0, 0.03)], 0.16, (sx * 0.66, -0.12, 1.3), WOOD_D, rot=(0, 0, 0 if sx > 0 else math.pi))
    # ปล่องเหนือหิ้ง (หินก่อเล็กลง)
    for r in range(8):
        z = 1.6 + r * 0.15; x = -0.42 + (0.1 if r % 2 else 0)
        while x < 0.42:
            w = min(0.2 + RND.random() * 0.06, 0.42 - x)
            box(w - 0.015, 0.44, 0.14, (x + w / 2, 0.06, z), STONE[RND.randrange(5)], bevel=0.025, seg=1)
            x += w
    # ตะแกรง + ฟืน + ถ่านแดง
    for k in range(4):
        box(0.02, 0.26, 0.02, (-0.15 + k * 0.1, -0.02, 0.2), '#2A2522', bevel=0)
    for k, (x, rz) in enumerate([(-0.1, 0.25), (0.1, -0.25), (0, 0)]):
        cyl(0.045, 0.42, (x, -0.02, 0.25 + k * 0.05), '#5A3B26', rot=(0, math.radians(90), rz), verts=8)
    ball(0.14, (0, 0.0, 0.2), '#FF8A3A', scale=(1.6, 0.9, 0.35), smooth=True)
    # ของบนหิ้ง: นาฬิกา · เทียน 2 · กรอบรูป
    cyl(0.1, 0.06, (0, -0.06, 1.62), '#4A2C18', rot=(math.radians(90), 0, 0), verts=16)
    cyl(0.08, 0.02, (0, -0.1, 1.62), '#F4EFE2', rot=(math.radians(90), 0, 0), verts=16)
    box(0.008, 0.01, 0.06, (0, -0.115, 1.645), '#2B2440', bevel=0); box(0.045, 0.01, 0.008, (0.02, -0.115, 1.62), '#2B2440', bevel=0)
    for x in (-0.5, 0.5):
        cyl(0.035, 0.02, (x, -0.06, 1.535), '#C9A44A', verts=10)
        cyl(0.022, 0.15, (x, -0.06, 1.62), '#F4EBD2', verts=10)
        ball(0.014, (x, -0.06, 1.71), '#FFD27A', scale=(1, 1, 1.6))
    box(0.16, 0.02, 0.2, (-0.3, -0.03, 1.63), '#5E3B22', bevel=0.005, rot=(math.radians(-8), 0, 0))
    box(0.12, 0.025, 0.15, (-0.3, -0.035, 1.635), '#D8A23A', bevel=0, rot=(math.radians(-8), 0, 0))
    prop('fireplace')


def plant():
    cyl(0.2, 0.3, (0, 0, 0.15), '#B5653A', r2=0.15, verts=14, bevel=0.01)
    torus(0.2, 0.025, (0, 0, 0.3), '#A35A33')
    cyl(0.18, 0.02, (0, 0, 0.29), '#4A3524', verts=14)
    for k in range(9):
        a = k * TAU / 9 + RND.random() * 0.3; t = 0.5 + RND.random() * 0.5
        poly([(0, 0), (0.06, 0.12 * t), (0.02, 0.38 * t), (0, 0.42 * t), (-0.02, 0.38 * t), (-0.06, 0.12 * t)], 0.01, (math.cos(a) * 0.04, math.sin(a) * 0.04, 0.3),
             shade('#4E9E43', 0.85 + RND.random() * 0.3), rot=(math.radians(25 + RND.random() * 25) * math.sin(a), -math.radians(25 + RND.random() * 25) * math.cos(a), a))
    prop('plant')


def rug_oval():
    for r, c, z in ((1.0, '#C8553D', 0.006), (0.86, '#E8B04A', 0.012), (0.64, '#B7412E', 0.018), (0.34, '#E8D8B8', 0.024)):
        bpy.ops.mesh.primitive_cylinder_add(vertices=40, radius=r, depth=0.012)
        ob = bpy.context.active_object; _xf(ob, (0, 0, z), (0, 0, 0), (1.25, 0.85, 1)); finish(ob, c, bevel=0.004)
    prop('rug_oval')


def rug_rect():
    box(1.3, 0.62, 0.012, (0, 0, 0.006), '#D8C8A8', bevel=0.004)
    box(1.1, 0.44, 0.012, (0, 0, 0.012), '#B7412E', bevel=0.003)
    box(0.9, 0.26, 0.012, (0, 0, 0.018), '#E8D8B8', bevel=0.003)
    for sx in (-1, 1):
        for k in range(10):
            box(0.06, 0.012, 0.004, (sx * 0.68, -0.27 + k * 0.06, 0.004), '#E8D8B8', bevel=0)
    prop('rug_rect')


def wall_frame():
    for (sx, sz, x, z) in ((0.62, 0.05, 0, 0.215), (0.62, 0.05, 0, -0.215), (0.05, 0.48, 0.285, 0), (0.05, 0.48, -0.285, 0)):
        box(sx, 0.04, sz, (x, 0, z), '#5E3B22', bevel=0.008)
    box(0.53, 0.01, 0.39, (0, 0.012, 0), '#9FC7E0', bevel=0)                       # ฟ้า
    poly([(-0.26, -0.19), (-0.1, 0.02), (0.02, -0.06), (0.16, 0.08), (0.26, -0.04), (0.26, -0.19)], 0.012, (0, 0.004, 0), '#4E8A3C')   # ภูเขา
    poly([(-0.26, -0.19), (0.26, -0.19), (0.26, -0.1), (-0.26, -0.13)], 0.014, (0, 0.0, 0), '#3E7C9A')                                 # ทะเลสาบ
    cyl(0.04, 0.012, (0.15, 0.002, 0.12), '#FFE27A', rot=(math.radians(90), 0, 0), verts=12)
    prop('wall_frame')


def wall_clock():
    cyl(0.17, 0.04, (0, 0, 0), '#5E3B22', rot=(math.radians(90), 0, 0), verts=20, bevel=0.01)
    cyl(0.145, 0.01, (0, -0.022, 0), '#F4EFE2', rot=(math.radians(90), 0, 0), verts=20)
    for k in range(12):
        a = k * TAU / 12
        box(0.008, 0.006, 0.025 if k % 3 else 0.04, (math.sin(a) * 0.12, -0.028, math.cos(a) * 0.12), '#2B2440', bevel=0, rot=(0, a, 0))
    box(0.01, 0.006, 0.09, (0.0, -0.032, 0.04), '#2B2440', bevel=0); box(0.01, 0.006, 0.06, (0.02, -0.034, 0.02), '#2B2440', bevel=0, rot=(0, 0.9, 0))
    ball(0.012, (0, -0.036, 0), '#C9A44A')
    prop('wall_clock')


def sconce():
    box(0.1, 0.02, 0.18, (0, 0.01, 0), '#3A2A1E', bevel=0.008)
    tube((0, 0, -0.04), (0, -0.12, 0.02), 0.012, '#3A2A1E')
    cyl(0.05, 0.12, (0, -0.12, 0.09), '#F6E2B0', verts=12, bevel=0.006)
    cyl(0.058, 0.02, (0, -0.12, 0.155), '#3A2A1E', r2=0.03, verts=12)
    cyl(0.055, 0.02, (0, -0.12, 0.025), '#3A2A1E', verts=12)
    prop('sconce')


def curtain():
    grid(14, 10, lambda u, v: (-0.12 + 0.24 * u * (1 - 0.35 * (1 - v) * (0.6 if v < 0.25 else 0)), 0.03 * math.sin(u * TAU * 2.5), -0.9 + 0.9 * v), '#B8543F')   # จีบผ้า
    torus(0.05, 0.012, (0, -0.02, -0.62), '#E8B04A', rot=(math.radians(90), 0, 0))   # สายรวบ
    prop('curtain')


def door():
    box(0.92, 0.05, 1.62, (0, 0, 0.81), WOOD_D, bevel=0.012)
    for z in (0.42, 1.18):
        box(0.7, 0.02, 0.62, (0, -0.03, z), WOOD, bevel=0.01)
    ball(0.03, (0.36, -0.06, 0.82), '#C9A44A'); cyl(0.04, 0.01, (0.36, -0.03, 0.82), '#C9A44A', rot=(math.radians(90), 0, 0), verts=10)
    prop('door')


def coat_rack():
    box(0.7, 0.03, 0.1, (0, 0, 0), WOOD, bevel=0.01)
    for x in (-0.25, 0, 0.25):
        cyl(0.015, 0.08, (x, -0.05, 0.0), WOOD_D, rot=(math.radians(90), 0, 0), verts=8)
        ball(0.02, (x, -0.09, 0.0), WOOD_D)
    grid(4, 10, lambda u, v: (-0.25 - 0.06 + 0.12 * u, -0.06 - 0.03 * math.sin(v * 3), -0.02 - 0.55 * v), '#C8553D')   # ผ้าพันคอแขวน
    ball(0.1, (0.25, -0.1, -0.05), '#3E6E30', scale=(1, 1, 0.75))   # หมวกไหมพรม
    torus(0.095, 0.022, (0.25, -0.1, -0.09), '#2E5226')
    prop('coat_rack')


# ================================================================ ในเต็นท์
def camp_bed(name, color):
    for sx in (-1, 1):
        tube((sx * 0.34, -0.95, 0.3), (sx * 0.34, 0.95, 0.3), 0.022, '#6E6A60')
    for y in (-0.8, 0, 0.8):   # ขาไขว้
        tube((-0.34, y, 0.3), (0.3, y, 0.02), 0.016, '#55524A'); tube((0.34, y, 0.3), (-0.3, y, 0.02), 0.016, '#55524A')
    grid(6, 16, lambda u, v: (-0.33 + 0.66 * u, -0.95 + 1.9 * v, 0.31 - 0.05 * math.sin(u * math.pi)), '#7C8A5A')   # ผ้าใบเตียงสนาม (หย่อนกลาง)
    cushion(0.6, 1.55, 0.12, (0, -0.1, 0.34), color, puff=0.5)   # ถุงนอน
    box(0.012, 1.4, 0.012, (0.28, -0.1, 0.405), '#2A2A2A', bevel=0)   # ซิป
    cushion(0.56, 0.3, 0.13, (0, 0.73, 0.36), shade(color, 1.25), puff=0.8)   # ปลายถุงนอนพับ
    cushion(0.42, 0.24, 0.1, (0, 0.74, 0.45), '#F4EFE2')                    # หมอน
    prop(name)


def pouf(name, color):
    bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=0.25, depth=0.34)
    ob = bpy.context.active_object; ob.location = (0, 0, 0.19)
    m = ob.modifiers.new('bev', 'BEVEL'); m.width = 0.08; m.segments = 4
    m2 = ob.modifiers.new('sub', 'SUBSURF'); m2.levels = 1
    _apply(ob)
    for v in ob.data.vertices:   # ยุบตรงกลางด้านบน (ปุ่มกระดุม)
        if v.co.z > 0.1:
            v.co.z -= 0.04 * max(0, 1 - math.hypot(v.co.x, v.co.y) / 0.18)
    finish(ob, color, smooth=True)
    ball(0.025, (0, 0, 0.33), shade(color, 0.7))
    torus(0.245, 0.018, (0, 0, 0.05), shade(color, 0.75), major=24)
    for k in range(8):   # ลายเย็บ
        a = k * TAU / 8
        box(0.006, 0.006, 0.12, (math.cos(a) * 0.255, math.sin(a) * 0.255, 0.2), shade(color, 0.78), bevel=0)
    prop(name)


def camp_table():
    planks(6, 0.9, 0.6, 0.03, (0, 0, 0.3), WOOD_L, axis='y', gap=0.01)
    for y in (-0.22, 0.22):
        box(0.86, 0.04, 0.03, (0, y, 0.27), WOOD_D, bevel=0.005)
        tube((-0.36, y, 0.27), (0.36, y, 0.0), 0.016, '#55524A'); tube((0.36, y, 0.27), (-0.36, y, 0.0), 0.016, '#55524A')
    box(0.1, 0.14, 0.04, (0.3, 0.16, 0.34), '#2E4A6E', bevel=0.01)   # สำรับไพ่ในกล่อง
    box(0.08, 0.12, 0.01, (0.18, 0.18, 0.322), '#F4EFE2', bevel=0.002, rot=(0, 0, 0.3))
    prop('camp_table')


def lantern():
    cyl(0.07, 0.025, (0, 0, 0.012), '#3A3330', verts=12, bevel=0.005)
    cyl(0.055, 0.16, (0, 0, 0.105), '#FFE7A8', verts=12, bevel=0.0)
    for k in range(4):
        a = k * TAU / 4 + TAU / 8
        tube((math.cos(a) * 0.06, math.sin(a) * 0.06, 0.02), (math.cos(a) * 0.06, math.sin(a) * 0.06, 0.19), 0.006, '#3A3330')
    cyl(0.075, 0.05, (0, 0, 0.21), '#3A3330', r2=0.025, verts=12)
    torus(0.04, 0.006, (0, 0, 0.27), '#3A3330', rot=(math.radians(90), 0, 0))
    ball(0.022, (0, 0, 0.1), '#FFF3C0', scale=(1, 1, 1.5))
    prop('lantern')


def chest():
    box(0.62, 0.4, 0.3, (0, 0, 0.17), '#8A6A44', bevel=0.02)
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.2, depth=0.62)
    ob = bpy.context.active_object; ob.rotation_euler = (0, math.radians(90), 0); ob.scale = (1, 1, 1); ob.location = (0, 0, 0.32)
    bpy.context.view_layer.update()
    me = ob.data
    for v in me.vertices:
        if v.co.x < 0:   # หลังจากหมุน แกน x เดิม = แนวตั้ง → ตัดครึ่งล่างทิ้งด้วยการกดแบน
            v.co.x = 0
    ob.scale = (1, 1, 0.55); bpy.context.view_layer.update()
    finish(ob, '#7A5A38', bevel=0.008)
    for x in (-0.2, 0.2):
        box(0.05, 0.42, 0.33, (x, 0, 0.18), '#3A3330', bevel=0.004)
    box(0.07, 0.03, 0.09, (0, -0.21, 0.3), '#C9A44A', bevel=0.008)
    prop('chest')


def backpack():
    cushion(0.34, 0.22, 0.46, (0, 0, 0.25), '#4E8A3C', puff=0.4)
    cushion(0.26, 0.1, 0.2, (0, -0.13, 0.17), '#3E6E30', puff=0.5)
    box(0.012, 0.012, 0.18, (0, -0.185, 0.17), '#C9A44A', bevel=0)
    for x in (-0.1, 0.1):
        box(0.05, 0.03, 0.4, (x, 0.12, 0.27), '#2E5226', bevel=0.01)
    cyl(0.07, 0.38, (0, 0.02, 0.53), '#C8553D', rot=(0, math.radians(90), 0), verts=12, smooth=True)   # เสื่อม้วน
    for x in (-0.12, 0.12):
        torus(0.072, 0.008, (x, 0.02, 0.53), '#3A3330', rot=(0, math.radians(90), 0))
    prop('backpack')


def crate_items():
    for k in range(3):
        box(0.5, 0.02, 0.08, (0, -0.17, 0.06 + k * 0.1), shade(WOOD_L, 0.9 + k * 0.05), bevel=0.005)
        box(0.5, 0.02, 0.08, (0, 0.17, 0.06 + k * 0.1), shade(WOOD_L, 0.92), bevel=0.005)
        box(0.02, 0.32, 0.08, (-0.24, 0, 0.06 + k * 0.1), shade(WOOD_L, 0.88), bevel=0.005)
        box(0.02, 0.32, 0.08, (0.24, 0, 0.06 + k * 0.1), shade(WOOD_L, 0.95), bevel=0.005)
    planks(4, 0.52, 0.38, 0.02, (0, 0, 0.3), WOOD, axis='x', gap=0.01)
    cyl(0.04, 0.22, (-0.14, 0.05, 0.42), '#C0392B', verts=12, bevel=0.01)   # กระติกน้ำ
    cyl(0.03, 0.04, (-0.14, 0.05, 0.55), '#E8E8E8', verts=12)
    cyl(0.035, 0.07, (0.02, -0.06, 0.345), '#E8E1D0', verts=12)             # แก้วกาแฟ
    torus(0.022, 0.007, (0.06, -0.06, 0.345), '#E8E1D0', rot=(math.radians(90), 0, 0))
    cyl(0.03, 0.004, (0.02, -0.06, 0.38), '#5A3B26', verts=12)
    box(0.18, 0.13, 0.025, (0.14, 0.08, 0.322), '#3E6FB5', bevel=0.006, rot=(0, 0, 0.3))   # สมุดคำศัพท์
    box(0.17, 0.12, 0.006, (0.14, 0.08, 0.338), '#F4EFE2', bevel=0, rot=(0, 0, 0.3))
    prop('crate_items')


# ================================================================ ลานกางเต็นท์ (ข้างนอก)
TS = 2.4


def tent_shell():
    """เต็นท์ทรงจั่ว (สัดส่วนใหม่ −20%): ผ้าหย่อนระหว่างโครง · รอยพับ · ขอบผ้า · ประตูเปิดม้วนผ้าเก็บสองข้าง · เสา/สัน · เชือก + หมุด"""
    HW = 1.98; RH = 1.5 * 0.9 * TS; L = 2.3 * TS / 2; KEY, KEYD = '#FF00FF', '#800080'

    def side(sd):
        def f(u, v):   # u ตามความยาว · v จากพื้นถึงสัน
            x = sd * HW * (1 - v); z = RH * v
            sag = 0.06 * math.sin(v * math.pi) * (0.6 + 0.4 * math.sin(u * math.pi * 4) ** 2)   # ผ้าหย่อน + รอยพับตามโครง
            return (x - sd * sag * 0.8, -L + 2 * L * u, z - sag * 0.3)
        return f
    for sd in (-1, 1):
        grid(16, 10, side(sd), KEY)
        tube((sd * HW, -L - 0.02, 0.03), (sd * HW, L + 0.02, 0.03), 0.03, KEYD)   # ขอบผ้าเย็บ
    # ผนังหลัง (ปิด) + ช่องระบายอากาศ
    poly([(-HW, 0), (HW, 0), (0, RH)], 0.03, (0, L, 0), shade(KEY, 1.0))
    poly([(-0.25, 0), (0.25, 0), (0.25, 0.28), (-0.25, 0.28)], 0.035, (0, L + 0.005, RH * 0.6), '#2A2E33')
    # ผนังหน้า: เว้นช่องประตูกว้าง 1.4 สูง 1.95 · ผ้าประตูม้วนเก็บสองข้าง
    poly([(-HW, 0), (-0.7, 0), (-0.7, 1.95), (0.7, 1.95), (0.7, 0), (HW, 0), (0, RH)], 0.03, (0, -L, 0), KEY)
    for sx in (-1, 1):
        cyl(0.09, 1.7, (sx * 0.78, -L - 0.08, 1.05), KEYD, verts=10, smooth=True)
        torus(0.1, 0.015, (sx * 0.78, -L - 0.08, 1.3), '#E8E0CC'); torus(0.1, 0.015, (sx * 0.78, -L - 0.08, 0.7), '#E8E0CC')
    poly([(-0.72, 0), (0.72, 0), (0.72, 0.06), (-0.72, 0.06)], 0.05, (0, -L - 0.01, 1.95), KEYD)   # ขอบประตู
    # เสาหน้า/หลัง + สันเต็นท์ยื่น + ธงเล็ก
    for y in (-L - 0.06, L + 0.06):
        cyl(0.03, RH + 0.12, (0, y, (RH + 0.12) / 2), '#B9B2A2', verts=8)
    tube((0, -L - 0.12, RH + 0.02), (0, L + 0.12, RH + 0.02), 0.04, '#E8E0CC')
    poly([(0, 0), (0.22, -0.06), (0, -0.14)], 0.01, (0, L + 0.06, RH + 0.18), '#F2C14E')
    # เชือกยึด 6 เส้น + หมุด + ห่วงที่ผ้า
    for (sx, sy, k) in ((-1, -1, 0.85), (1, -1, 0.85), (-1, 1, 0.85), (1, 1, 0.85), (-1, 0, 0.5), (1, 0, 0.5)):
        y = sy * (L - 0.15) if sy else 0
        a = Vector((sx * HW * (1 - k), y, RH * k))
        b = Vector((sx * (HW + 0.9), y + sy * 0.6, 0.02))
        tube(a, b, 0.007, '#D8CFB8', verts=6)
        cyl(0.025, 0.14, (b.x, b.y, 0.05), '#7A7A7A', r2=0.008, verts=6)
    box(2 * HW + 0.2, 2 * L + 0.2, 0.02, (0, 0, 0.01), '#4E3F2E', bevel=0.01)   # ผ้าปูรองพื้นยื่นขอบ
    prop('tent_shell')


def picnic_table():
    planks(5, 1.7, 0.78, 0.045, (0, 0, 0.74), WOOD, axis='y')
    for sy in (-1, 1):
        planks(2, 1.7, 0.3, 0.045, (0, sy * 0.62, 0.44), WOOD_L, axis='y')
    for sx in (-0.65, 0.65):   # ขาไขว้ A
        tube((sx, -0.32, 0.72), (sx, 0.72, 0.02), 0.035, WOOD_D)
        tube((sx, 0.32, 0.72), (sx, -0.72, 0.02), 0.035, WOOD_D)
        box(0.06, 1.5, 0.06, (sx, 0, 0.4), WOOD_D, bevel=0.008)
    box(1.3, 0.05, 0.05, (0, 0, 0.28), WOOD_D, bevel=0.008)
    cyl(0.05, 0.12, (-0.3, 0.05, 0.82), '#E8452E', verts=10)                         # กระติก
    box(0.4, 0.3, 0.02, (0.35, -0.05, 0.775), '#F4EBD2', bevel=0.004, rot=(0, 0, 0.5))   # ผ้าเช็ดโต๊ะ
    prop('picnic_table')


def log(name_len, r, loc, rot, color='#6B4A31'):
    cyl(r, name_len, loc, color, verts=9, rot=rot, bevel=0.01)


def woodpile():
    for row in range(3):
        for i in range(4 - row):
            x = -0.36 + i * 0.24 + row * 0.12; z = 0.1 + row * 0.18
            cyl(0.1, 0.9, (x, 0, z), shade('#7A4E2E', 0.9 + RND.random() * 0.2), rot=(math.radians(90), 0, 0), verts=7, bevel=0.012)
            for y in (-0.451, 0.451):
                cyl(0.085, 0.005, (x, y, z), '#D8B887', rot=(math.radians(90), 0, 0), verts=7, bevel=0)   # ปลายไม้ (เนื้อไม้)
    cyl(0.24, 0.42, (0.85, 0.1, 0.21), '#6B4A31', verts=12, bevel=0.02)   # ตอไม้สับฟืน
    cyl(0.22, 0.01, (0.85, 0.1, 0.425), '#D8B887', verts=12, bevel=0)
    torus(0.12, 0.004, (0.85, 0.1, 0.432), '#B99567', major=20, minor=4)
    prop('woodpile')


def campfire():
    for k in range(10):
        a = k * TAU / 10
        ball(0.16, (math.cos(a) * 0.56, math.sin(a) * 0.56, 0.07), STONE[k % 5], scale=(1.15, 0.9, 0.62), smooth=False, seg=8, rings=5)
    for k in range(5):   # ฟืนทรงกระโจม
        a = k * TAU / 5
        tube((math.cos(a) * 0.36, math.sin(a) * 0.36, 0.04), (math.cos(a) * 0.05, math.sin(a) * 0.05, 0.5), 0.045, '#5A3B26', verts=7)
    ball(0.3, (0, 0, 0.03), '#3A2A22', scale=(1, 1, 0.2), smooth=True)
    ball(0.16, (0, 0, 0.06), '#FF7A2A', scale=(1, 1, 0.3), smooth=True)   # ถ่านแดง
    prop('campfire')


def log_seat():
    cyl(0.2, 1.0, (0, 0, 0.2), '#6B4A31', rot=(0, math.radians(90), 0), verts=10, bevel=0.02)
    for x in (-0.501, 0.501):
        cyl(0.17, 0.005, (x, 0, 0.2), '#D8B887', rot=(0, math.radians(90), 0), verts=10, bevel=0)
    tube((0.2, 0.05, 0.36), (0.28, 0.12, 0.48), 0.03, '#5A3B26', verts=6)   # กิ่งเล็ก
    prop('log_seat')


def park_bench():
    """ม้านั่งสวน: ไม้ระแนงที่นั่ง 3 + พนักพิงเอียง 2 · โครงเหล็กหล่อด้านข้าง (ขา · ที่วางแขนโค้ง) — หน้าม้านั่ง −Y"""
    for k, y in enumerate((-0.16, 0.0, 0.16)):
        box(1.5, 0.12, 0.04, (0, y, 0.46), shade('#94673F', 0.92 + k * 0.05), bevel=0.012)
    for k, z in enumerate((0.62, 0.76)):
        box(1.5, 0.04, 0.1, (0, 0.27 + k * 0.03, z), shade('#A0724A', 0.95 + k * 0.05), bevel=0.012, rot=(math.radians(-12), 0, 0))
    for sx in (-0.66, 0.66):
        tube((sx, -0.2, 0.0), (sx, -0.18, 0.44), 0.025, '#2E2A28', verts=8)
        tube((sx, 0.22, 0.0), (sx, 0.3, 0.84), 0.025, '#2E2A28', verts=8)
        tube((sx, -0.24, 0.44), (sx, 0.26, 0.44), 0.022, '#2E2A28', verts=8)
        tube((sx, -0.22, 0.62), (sx, 0.24, 0.6), 0.02, '#2E2A28', verts=8)   # ที่วางแขน
        tube((sx, -0.22, 0.62), (sx, -0.2, 0.44), 0.018, '#2E2A28', verts=8)
        ball(0.03, (sx, -0.23, 0.625), '#2E2A28')
        for y in (-0.2, 0.22):
            cyl(0.04, 0.02, (sx, y, 0.01), '#2E2A28', verts=8)
    prop('park_bench')


def lantern_post():
    cyl(0.05, 1.3, (0, 0, 0.65), '#3A2A1E', verts=8, bevel=0.01)
    box(0.04, 0.32, 0.04, (0, -0.14, 1.26), '#3A2A1E', bevel=0.008)
    tube((0, 0.0, 1.05), (0, -0.2, 1.24), 0.012, '#3A2A1E')
    for k, part in enumerate([(0.07, 0.025, 0.012), ]):
        pass
    cyl(0.07, 0.02, (0, -0.28, 1.0), '#3A3330', verts=12)
    cyl(0.055, 0.16, (0, -0.28, 1.09), '#FFE7A8', verts=12)
    cyl(0.075, 0.05, (0, -0.28, 1.195), '#3A3330', r2=0.025, verts=12)
    tube((0, -0.28, 1.22), (0, -0.28, 1.26), 0.006, '#3A3330')
    ball(0.13, (0, 0, 0.04), STONE[1], scale=(1.4, 1.4, 0.4), smooth=False, seg=8, rings=5)
    prop('lantern_post')


BUILDERS = [sofa, coffee_table, bed, nightstand, round_table, stool, bookshelf, fireplace, plant, rug_oval, rug_rect, wall_frame, wall_clock, sconce,
            curtain, door, coat_rack, lambda: camp_bed('camp_bed_blue', '#3E6FB5'), lambda: camp_bed('camp_bed_orange', '#D8743A'),
            lambda: pouf('pouf_red', '#C8553D'), lambda: pouf('pouf_teal', '#3E8E7E'), camp_table, lantern, chest, backpack, crate_items,
            tent_shell, picnic_table, woodpile, campfire, log_seat, lantern_post, park_bench]
for b in BUILDERS:
    b()

tris = {}
for n, ob in PROPS.items():
    me = ob.data
    tris[n] = sum(len(p.vertices) - 2 for p in me.polygons)
print('PROPS', len(PROPS), 'tris', sum(tris.values()))
for n in sorted(tris, key=lambda k: -tris[k]):
    print(f'  {n:18s} {tris[n]}')

# เรียงวางห่างกันตอนเรนเดอร์ตัวอย่าง แล้วคืนที่เดิมก่อน export
if PREV:
    os.makedirs(PREV, exist_ok=True)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); bpy.context.collection.objects.link(cam); bpy.context.scene.camera = cam
    for d in ((1, -1, 1.2), (-1, -0.6, 0.8)):
        l = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); l.data.energy = 3.2; bpy.context.collection.objects.link(l)
        l.rotation_euler = Vector(d).to_track_quat('Z', 'Y').to_euler()
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.color = (0.55, 0.6, 0.7)
    mat = bpy.data.materials.new('vc'); mat.use_nodes = True
    nt = mat.node_tree; bsdf = nt.nodes.get('Principled BSDF'); attr = nt.nodes.new('ShaderNodeVertexColor'); attr.layer_name = 'Col'
    nt.links.new(attr.outputs['Color'], bsdf.inputs['Base Color']); bsdf.inputs['Roughness'].default_value = 0.8
    sc = bpy.context.scene; sc.render.engine = 'BLENDER_EEVEE'; sc.render.resolution_x = 360; sc.render.resolution_y = 300
    for n, ob in PROPS.items():
        ob.data.materials.append(mat)
    for n, ob in PROPS.items():
        if ONLYP and n not in ONLYP:
            continue
        for o in PROPS.values():
            o.hide_render = o is not ob
        bb = [ob.matrix_world @ Vector(c) for c in ob.bound_box]
        c = sum(bb, Vector()) / 8; size = max((max(v[i] for v in bb) - min(v[i] for v in bb)) for i in range(3))
        cam.location = c + Vector((size * 0.9, -size * 1.5, size * 0.85)); cam.rotation_euler = (c - cam.location).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = os.path.join(PREV, f'{n}.png')
        bpy.ops.render.render(write_still=True)
    for ob in PROPS.values():
        ob.hide_render = False; ob.data.materials.clear()

bpy.ops.object.select_all(action='DESELECT')
for ob in PROPS.values():
    ob.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_yup=True, export_apply=True, export_normals=True,
                          export_materials='NONE', export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True,
                          export_texcoords=False, export_animations=False, export_skins=False, export_extras=False)
print('WROTE', OUT, os.path.getsize(OUT))
