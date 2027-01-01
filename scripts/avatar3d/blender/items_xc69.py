"""
Christmas Collection 2569 (Coin Shop · collection xmas2569) — ชุด Avatar 3D จริง 19 ชิ้น สวมได้ทุกชิ้น
ออกแบบเองทั้งหมด (ไม่อ้างอิงตัวละคร/แบรนด์ใด) · ทรงและลวดลายต่างจากชุดกิจกรรม Christmas 2026 (items_christmas.py) ทุกชิ้น
  เสื้อยืดพิมพ์ลาย 5 : Merry Christmas (ตัวอักษรจริง) · ซานตาคลอส · ต้นคริสต์มาส · แมวใส่หมวกซานต้า · ตุ๊กตาหิมะ — ลายพิมพ์บนอกเสื้อ ไม่ใช่เปลี่ยนสี
  เสื้อไหมพรม 2 + ชุดซานต้า 1 : ผ้าถัก (knit normal map) + แถบลายถัก · ไม่มีฮู้ด
  ใบหน้า 3 · หมวก 3 · เครื่องประดับ 3 · เอฟเฟกต์ 2 (หมุนรอบตัวที่ runtime: avatar3d.js FX_MOTION)
ผ่านด่านตรวจเดียวกับของเดิม (build_avatar3d.py: 13 คลิป · ผิวโผล่ · ผ้าทะลุ · แขนไม่เข้าหัว)
"""
import math
import random

import bmesh
import bpy
from mathutils import Matrix, Vector

from eqdetail import disc, displace, fab, flat_patch, polyline, ring, tapered_tube, torso_point, tube_open
from eqlib import _obj_from_bm, G_TORSO, HEAD_C, capsule, ellipsoid, flared, head_surface, prism, rbox, shell, star_pts, tube_arc
from garments import fold_collar, pants, print_on, shirt_body, sleeves
from items_wear import T_tee

V = Vector
H = ['Head']
TAU = 2 * math.pi
RED, RED_D, GREEN, GREEN_D, GOLD, CREAM, NAVY, FUR = '#d23c3c', '#93262e', '#2c8a56', '#1c5c3a', '#f0c44c', '#f4ecd8', '#1f2f5c', '#fbf7ee'



def _decimate(objs, ratio, min_polys=300):
    """ลดจำนวน polygon แบบคงรูปทรง (Decimate collapse) — ใช้รักษางบ polygon ต่อชิ้น/ทั้งชุด"""
    for ob in objs:
        if getattr(ob, 'type', None) == 'MESH' and len(ob.data.polygons) > min_polys:
            d = ob.modifiers.new('xc_dec', 'DECIMATE'); d.ratio = ratio; d.use_collapse_triangulate = True
            dg = bpy.context.evaluated_depsgraph_get()
            me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
            ob.modifiers.remove(d); old_me = ob.data; ob.data = me; bpy.data.meshes.remove(old_me)
    return objs

def _gold(name):
    return fab(name, GOLD, None, 0.28, metal=0.7)


def _face(n):
    """หมุนชิ้นแบน (prism เดิมหันหน้า -Y) ให้หันตาม normal n"""
    return V((0, -1, 0)).rotation_difference(V(n)).to_matrix()


def circ(r, n=20, sx=1.0, sy=1.0, cx=0.0, cy=0.0):
    return [(cx + math.cos(TAU * i / n) * r * sx, cy + math.sin(TAU * i / n) * r * sy) for i in range(n)]


def tri(w, h, cx=0.0, cy=0.0):
    return [(cx - w / 2, cy), (cx + w / 2, cy), (cx, cy + h)]


def rect(w, h, cx=0.0, cy=0.0):
    return [(cx - w / 2, cy - h / 2), (cx + w / 2, cy - h / 2), (cx + w / 2, cy + h / 2), (cx - w / 2, cy + h / 2)]


class Surf:
    """ผิวจริงของตัวเสื้อ (ray cast) — ลายพิมพ์/แถบถักแนบผิวพอดีทุกจุด ไม่จม/ไม่ลอย (วัดแล้ว: ผิวเสื้อเป็นทรงกระบอกรี ไม่ใช่ทรงเรียวแบบ torso_point)"""
    def __init__(self, ob):
        from mathutils.bvhtree import BVHTree
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        bm.transform(ob.matrix_world)
        self.bvh = BVHTree.FromBMesh(bm)
        bm.free()
        self.k, self.cz = 1.0, 0.42   # v1.35.1 ขยายลายพิมพ์ทั้งชุดรอบจุดกลาง (k) — ลายตกแต่งริมตัวเสื้อ |x|>0.07 ขยายเฉพาะขนาด ไม่ย้ายตำแหน่ง

    def place(self, x, z):
        if self.k == 1.0 or abs(x) > 0.07:
            return x, z
        return x * self.k, self.cz + (z - self.cz) * self.k

    def front(self, x, z):
        hit = self.bvh.ray_cast(V((x, -0.6, z)), V((0, 1, 0)), 1.2)
        if hit[0] is None:
            return V((x, -0.11, z)), V((0, -1, 0))
        n = hit[1] if hit[1].y < 0 else -hit[1]
        return hit[0], n.normalized()

    def around(self, z, a):
        d = V((math.sin(a), -math.cos(a), 0))
        hit = self.bvh.ray_cast(d * 0.6 + V((0, 0, z)), -d, 1.2)
        if hit[0] is None:
            return d * 0.14 + V((0, 0, z)), d
        return hit[0], d


def _fill2d(shape, max_edge):
    """เติมเนื้อรูปทรง 2D เป็นสามเหลี่ยม (รองรับรูปเว้า) แล้วซอยขอบยาวจนสั้นกว่า max_edge
    → คืน (verts[(u,t)], tris[(i,j,k)], ขอบนอก[(i,j)] เรียงตามรอบ)
    v1.35.1: เดิมฝาลายพิมพ์เป็นหน้าเดียวแบน — ลายใหญ่บนอกเสื้อโค้ง กลางฝาจม "ใต้" ผิวผ้า (sagitta ~ 7–12 มม.) เห็นแต่ขอบ"""
    bm = bmesh.new()
    vs = [bm.verts.new((u, t, 0.0)) for u, t in shape]
    bm.faces.new(vs)
    bmesh.ops.triangulate(bm, faces=list(bm.faces), quad_method='BEAUTY', ngon_method='EAR_CLIP')
    for _ in range(6):
        long_ = [e for e in bm.edges if e.calc_length() > max_edge]
        if not long_:
            break
        bmesh.ops.subdivide_edges(bm, edges=long_, cuts=1, use_grid_fill=False)
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3], quad_method='BEAUTY', ngon_method='EAR_CLIP')
    bm.verts.index_update()
    verts = [(v.co.x, v.co.y) for v in bm.verts]
    tris = [tuple(v.index for v in f.verts) for f in bm.faces]
    # ขอบนอก: ขอบที่มีหน้าเดียว เรียงต่อกันเป็นวง (ทิศตามหน้า)
    nxt = {}
    for f in bm.faces:
        k = len(f.verts)
        for a in range(k):
            v0, v1 = f.verts[a], f.verts[(a + 1) % k]
            e = bm.edges.get((v0, v1))
            if e is not None and len(e.link_faces) == 1:
                nxt[v0.index] = v1.index
    bm.free()
    return verts, tris, nxt


WP_EDGE = [0.014]   # ความยาวขอบสามเหลี่ยมสูงสุดของฝาลาย (ม.) — เสื้อถักใช้ค่าใหญ่ขึ้นเพื่อคุมงบ polygon


def wp(S, shape, m, x, z, layer=0, gap=0.0014, depth=0.0016, name='print', max_edge=None):
    """ลายพิมพ์ที่ "ห่อ" ตามผิวเสื้อจริง: เติมเนื้อรูปทรงเป็นตาข่ายละเอียด แล้วฉายทุกจุด (รวมจุดกลางฝา) ลงผิวเสื้อ ยกขึ้นตาม normal
    · layer = ชั้นซ้อน (ชั้นบนยกสูงกว่า ไม่ z-fight) · ฝาบน/ล่างแนบผิวโค้งทั้งแผ่น ไม่จมกลางฝา"""
    lift = gap + layer * 0.0019
    x, z = S.place(x, z)
    shape = [(u * S.k, t * S.k) for u, t in shape]
    verts, tris, nxt = _fill2d(shape, max_edge or WP_EDGE[0])
    bm = bmesh.new()
    top, bot = [], []
    for u, t in verts:
        p, n = S.front(x + u, z + t)
        bot.append(bm.verts.new(p + n * lift))
        top.append(bm.verts.new(p + n * (lift + depth)))
    for a, b, c in tris:
        for f in ((top[a], top[b], top[c]), (bot[c], bot[b], bot[a])):
            try:
                bm.faces.new(f)
            except ValueError:
                pass
    for a, b in nxt.items():
        try:
            bm.faces.new((bot[a], bot[b], top[b], top[a]))
        except ValueError:
            pass
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = _obj_from_bm(name, bm, m, ['Chest', 'Spine'], 'Chest' if z > 0.4 else 'Spine')
    for p_ in ob.data.polygons:
        p_.use_smooth = False
    return ob


def wpo(S, shape, m, x=0.0, z=0.39, off=None, depth=0.0018):
    """ตัวแปลงจากรูปแบบ print_on(…, off=O[+0.0023]) → wp (off ที่มากกว่าค่าฐาน = ชั้นบน)"""
    return wp(S, shape, m, x, z, layer=max(0, min(3, round(((off or 0.026) - 0.026) / 0.0023))), depth=min(depth, 0.0018))


def band(S, m, z, r=0.0052, name='band'):
    """แถบถักรอบตัวเสื้อ: ท่อวิ่งตามผิวจริงที่ความสูง z (ยกออกจากผิวเท่ารัศมีท่อ)"""
    from eqlib import tube_path
    pts = []
    for i in range(48):
        p, d = S.around(z, TAU * i / 48)
        pts.append(p + d * (r * 0.75))
    return tube_path(name, pts, r, m, G_TORSO, closed=True, tseg=6)


def pr(shape, m, x, z, layer=0, base=0.021, depth=0.0018):
    """ลายสกรีนชั้นที่ layer (ชั้นบนยื่นออกจากผิวมากกว่าเล็กน้อย — ไม่ z-fight)"""
    return print_on(shape, m, x=x, z=z, off=base + layer * 0.0021, depth=depth)


def print_text(S, text, m, x, z, width, depth=0.0022, lift=0.0014, name='print_text', sub=0.008):
    """ตัวอักษรจริงพิมพ์บนอกเสื้อ: ฟอนต์ในตัวของ Blender → mesh → วางตามผิวลำตัว (torso_point) ทีละจุด"""
    cu = bpy.data.curves.new(f'{name}_cu', 'FONT')
    cu.body = text
    cu.align_x = 'CENTER'
    cu.align_y = 'CENTER'
    cu.extrude = 0.5
    cu.resolution_u = 2
    tmp = bpy.data.objects.new(f'{name}_tmp', cu)
    bpy.context.scene.collection.objects.link(tmp)
    dg = bpy.context.evaluated_depsgraph_get()
    me = tmp.evaluated_get(dg).to_mesh()
    bm = bmesh.new()
    bm.from_mesh(me)
    tmp.evaluated_get(dg).to_mesh_clear()
    bpy.data.objects.remove(tmp)
    bpy.data.curves.remove(cu)
    xs = [v.co.x for v in bm.verts]; ys = [v.co.y for v in bm.verts]; zs = [v.co.z for v in bm.verts]
    w0 = (max(xs) - min(xs)) or 1.0
    cx, cy, z0, z1 = (max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2, min(zs), max(zs)
    k = width / w0
    for v in bm.verts:   # ไปพิกัด 2D (u, t, ความลึก 0..1) ก่อน แล้วซอยหน้าใหญ่ ให้ฝาตัวอักษรแนบผิวโค้ง (v1.35.1)
        v.co = V(((v.co.x - cx) * k, (v.co.y - cy) * k, (v.co.z - z0) / ((z1 - z0) or 1.0)))
    for _ in range(5):
        long_ = [e for e in bm.edges if (e.verts[0].co.xy - e.verts[1].co.xy).length > sub]
        if not long_:
            break
        bmesh.ops.subdivide_edges(bm, edges=long_, cuts=1)
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3], quad_method='BEAUTY', ngon_method='EAR_CLIP')
    for v in bm.verts:
        u, t, d = v.co.x, v.co.y, v.co.z * depth
        p, n = S.front(x + u, z + t)
        v.co = p + n * (lift + d)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = _obj_from_bm(name, bm, m, ['Chest', 'Spine'], 'Chest' if z > 0.4 else 'Spine')
    for p in ob.data.polygons:
        p.use_smooth = False
    return ob


# =====================================================================
# เสื้อยืดพิมพ์ลาย (ตัวเสื้อจาก T_tee เดิม: คอกลมผ้าริบ แขนสั้น ตะเข็บจริง)
# =====================================================================
def T_xc_merry():
    """เสื้อยืดสีขาว · ตัวอักษร MERRY (แดง) / CHRISTMAS (เขียว) + ใบฮอลลี่ลูกแดง + ดาวทองเล็ก"""
    parts = T_tee('#fbfaf6', '#d23c3c', 'XC69Merry')
    S = Surf(parts[0])
    red, green, gold = fab('MAT_XC69Merry_Red', RED, None, 0.6), fab('MAT_XC69Merry_Green', GREEN, None, 0.6), fab('MAT_XC69Merry_Gold', GOLD, None, 0.45)
    parts.append(print_text(S, 'MERRY', red, 0.0, 0.442, 0.15, name='txt_merry'))
    parts.append(print_text(S, 'CHRISTMAS', green, 0.0, 0.392, 0.19, name='txt_christmas'))
    for sx in (1, -1):   # ใบฮอลลี่คู่ใต้ตัวอักษร
        leaf = [(0, 0), (0.012 * sx, 0.006), (0.024 * sx, 0.003), (0.034 * sx, 0.009), (0.042 * sx, 0.0), (0.034 * sx, -0.009), (0.024 * sx, -0.003), (0.012 * sx, -0.006)]
        parts.append(wp(S, leaf, green, 0.004 * sx, 0.345))
    for dx, dz in ((-0.006, 0.0), (0.006, 0.0), (0.0, 0.008)):
        parts.append(wp(S, circ(0.0065, 12), red, dx, 0.345 + dz, layer=1))
    for x, z in ((-0.085, 0.47), (0.088, 0.46), (-0.09, 0.36), (0.09, 0.35)):
        parts.append(wp(S, star_pts(0.009, 0.0035, 5), gold, x, z))
    return parts


def T_xc_santa():
    """เสื้อยืดสีแดง · หน้าซานต้า: หมวกแดงขอบขาว + หน้า + เครา/หนวดขาวหยัก + แก้มชมพู + ตา"""
    parts = T_tee('#c9353a', '#8e2430', 'XC69Santa')
    S = Surf(parts[0])
    S.k, S.cz = 1.28, 0.42   # v1.35.1 ลายใหญ่ขึ้น (มองเห็นชัดเมื่อดูทั้งตัว)
    white, skin, hat = fab('MAT_XC69Santa_White', '#fbfaf6', None, 0.7), fab('MAT_XC69Santa_Skin', '#f5c9a6', None, 0.7), fab('MAT_XC69Santa_Hat', '#8e2430', None, 0.6)
    ink, pink = fab('MAT_XC69Santa_Ink', '#2b2440', None, 0.5), fab('MAT_XC69Santa_Pink', '#f08c96', None, 0.7)
    beard = [(math.cos(a) * 0.06, math.sin(a) * 0.066 - 0.004 + (0.006 if i % 2 else 0.0) * math.sin(a)) for i, a in enumerate([math.pi + math.pi * k / 16 for k in range(17)])]
    beard += [(0.054, 0.004), (-0.054, 0.004)]
    parts.append(wp(S, beard[:17] + [(0.058, 0.01), (-0.058, 0.01)], white, 0.0, 0.402))                     # เครา (ขอบหยัก)
    parts.append(wp(S, circ(0.043, 24, 1.0, 0.9), skin, 0.0, 0.428, layer=1))                                  # หน้า
    parts.append(wp(S, [(-0.056, 0.0), (0.056, 0.0), (0.012, 0.06), (0.03, 0.074), (-0.004, 0.05)], hat, 0.0, 0.460, layer=1))   # หมวก
    parts.append(wp(S, rect(0.12, 0.018), white, 0.0, 0.462, layer=2))                                        # ขอบหมวก
    parts.append(wp(S, circ(0.011, 14), white, 0.032, 0.534, layer=2))                                         # ปอมปอม
    for sx in (1, -1):
        parts.append(wp(S, circ(0.0055, 10), ink, 0.017 * sx, 0.435, layer=2))
        parts.append(wp(S, circ(0.008, 12, 1.0, 0.7), pink, 0.03 * sx, 0.422, layer=2))
        parts.append(wp(S, [(0, 0), (0.03 * sx, 0.006), (0.036 * sx, -0.004), (0.016 * sx, -0.01)], white, 0.0, 0.411, layer=3))   # หนวด
    parts.append(wp(S, circ(0.007, 12), pink, 0.0, 0.420, layer=3))                                             # จมูก
    return parts


def T_xc_tree():
    """เสื้อยืดสีเขียว · ต้นคริสต์มาส 3 ชั้น + ลูกบอลหลากสี + สายไฟ + ดาวทอง + ลำต้น + กล่องของขวัญ"""
    parts = T_tee('#2f8f5b', '#1c5c3a', 'XC69Tree')
    S = Surf(parts[0])
    S.k, S.cz = 1.28, 0.41   # v1.35.1 ลายใหญ่ขึ้น (มองเห็นชัดเมื่อดูทั้งตัว)
    tree, trunk, gold = fab('MAT_XC69Tree_Pine', '#164a30', None, 0.7), fab('MAT_XC69Tree_Trunk', '#6b4226', None, 0.7), fab('MAT_XC69Tree_Star', GOLD, None, 0.4, emission='#5a4200')
    cream = fab('MAT_XC69Tree_Garland', CREAM, None, 0.6)
    balls = [fab(f'MAT_XC69Tree_Ball{i}', c, None, 0.35) for i, c in enumerate(('#e2474b', '#f0c44c', '#5aa9e6', '#f39ac2'))]
    parts.append(wp(S, rect(0.022, 0.024), trunk, 0.0, 0.330))
    for i, (w, h, z) in enumerate(((0.15, 0.07, 0.31), (0.12, 0.065, 0.36), (0.088, 0.06, 0.407))):
        parts.append(wp(S, tri(w, h), tree, 0.0, z, layer=i % 2))
    parts.append(wp(S, star_pts(0.017, 0.0068, 5), gold, 0.0, 0.498, layer=2))
    for i, (x, z) in enumerate(((-0.04, 0.33), (0.035, 0.338), (-0.008, 0.352), (0.026, 0.382), (-0.026, 0.39), (0.004, 0.425), (0.052, 0.322), (-0.055, 0.322))):
        parts.append(wp(S, circ(0.0072, 12), balls[i % 4], x, z, layer=2))
    for z0, w in ((0.345, 0.11), (0.398, 0.08)):   # สายไฟครีมเฉียง
        parts.append(wp(S, [(-w / 2, -0.004), (w / 2, 0.008), (w / 2, 0.012), (-w / 2, 0.0)], cream, 0.0, z0, layer=1))
    gift, rib = fab('MAT_XC69Tree_Gift', '#e2474b', None, 0.6), fab('MAT_XC69Tree_Ribbon', GOLD, None, 0.45)
    parts.append(wp(S, rect(0.032, 0.026), gift, 0.06, 0.320, layer=1))
    parts.append(wp(S, rect(0.006, 0.026), rib, 0.06, 0.320, layer=2))
    parts.append(wp(S, rect(0.032, 0.005), rib, 0.06, 0.320, layer=2))
    return parts


def T_xc_cat():
    """เสื้อยืดสีครีม · แมวส้มลายสลิด ใส่หมวกซานต้า + ผ้าพันคอแดง + หนวด"""
    parts = T_tee('#f3e7cf', '#c9a97a', 'XC69Cat')
    S = Surf(parts[0])
    S.k, S.cz = 1.28, 0.445   # v1.35.1 ลายใหญ่ขึ้น (มองเห็นชัดเมื่อดูทั้งตัว)
    fur, stripe, white = fab('MAT_XC69Cat_Fur', '#f0a040', None, 0.75), fab('MAT_XC69Cat_Stripe', '#c97624', None, 0.75), fab('MAT_XC69Cat_White', '#fffaf0', None, 0.7)
    ink, pink, red = fab('MAT_XC69Cat_Ink', '#2b2440', None, 0.5), fab('MAT_XC69Cat_Pink', '#f4a0a8', None, 0.6), fab('MAT_XC69Cat_Red', RED, None, 0.6)
    parts.append(wp(S, circ(0.05, 26, 1.0, 0.86), fur, 0.0, 0.420))                                            # หัว
    for sx in (1, -1):
        parts.append(wp(S, [(0.018 * sx, 0.0), (0.048 * sx, 0.0), (0.042 * sx, 0.042)], fur, 0.0, 0.445))       # หู
        parts.append(wp(S, [(0.026 * sx, 0.004), (0.042 * sx, 0.004), (0.039 * sx, 0.026)], pink, 0.0, 0.445, layer=1))
        parts.append(wp(S, circ(0.0085, 14, 1.0, 1.15), ink, 0.02 * sx, 0.427, layer=2))                       # ตา
        parts.append(wp(S, circ(0.003, 8), white, 0.017 * sx, 0.431, layer=3))
        for k, dz in enumerate((0.002, -0.006)):                                                            # หนวด
            parts.append(wp(S, rect(0.03, 0.0022), ink, 0.044 * sx, 0.410 + dz, layer=2))
    parts.append(wp(S, circ(0.019, 18, 1.0, 0.75), white, 0.0, 0.406, layer=1))                                # ปากขาว
    parts.append(wp(S, tri(0.012, -0.008), pink, 0.0, 0.415, layer=2))                                          # จมูก
    for dz in (0.425, 0.414):                                                                                # ลายสลิดบนหน้าผาก
        parts.append(wp(S, rect(0.006, 0.012), stripe, 0.0, dz, layer=1))
    hat = fab('MAT_XC69Cat_Hat', RED, None, 0.6)
    parts.append(wp(S, [(-0.04, 0.0), (0.04, 0.0), (0.03, 0.045), (0.05, 0.06), (0.0, 0.04)], hat, -0.008, 0.458, layer=2))   # หมวกเอียง
    parts.append(wp(S, rect(0.088, 0.014), white, -0.008, 0.460, layer=3))
    parts.append(wp(S, circ(0.009, 12), white, 0.044, 0.520, layer=3))
    parts.append(wp(S, [(-0.04, 0.0), (0.04, 0.0), (0.036, -0.012), (-0.036, -0.012)], red, 0.0, 0.382, layer=1))   # ผ้าพันคอ
    parts.append(wp(S, rect(0.012, 0.03), red, 0.02, 0.370, layer=2))
    return parts


def T_xc_snowman():
    """เสื้อยืดสีกรมท่า · ตุ๊กตาหิมะ 2 ลูก + หมวกทรงสูง + จมูกแครอท + ผ้าพันคอ + กระดุมถ่าน + เกล็ดหิมะรอบ"""
    parts = T_tee('#22325f', '#16214a', 'XC69Snowman')
    S = Surf(parts[0])
    S.k, S.cz = 1.25, 0.4   # v1.35.1 ลายใหญ่ขึ้น (มองเห็นชัดเมื่อดูทั้งตัว)
    snow, ink, carrot = fab('MAT_XC69Snow_White', '#f7fbff', None, 0.7), fab('MAT_XC69Snow_Coal', '#22232b', None, 0.5), fab('MAT_XC69Snow_Carrot', '#f08a2c', None, 0.6)
    red, flake = fab('MAT_XC69Snow_Scarf', RED, None, 0.6), fab('MAT_XC69Snow_Flake', '#cfe6ff', None, 0.5, emission='#1d3a66')
    parts.append(wp(S, circ(0.052, 26), snow, 0.0, 0.348))
    parts.append(wp(S, circ(0.038, 24), snow, 0.0, 0.435, layer=1))
    parts.append(wp(S, rect(0.054, 0.007), ink, 0.0, 0.471, layer=2))                                          # ปีกหมวก
    parts.append(wp(S, rect(0.034, 0.036), ink, 0.0, 0.490, layer=2))                                           # ทรงหมวก
    parts.append(wp(S, rect(0.034, 0.006), red, 0.0, 0.476, layer=3))
    for sx in (1, -1):
        parts.append(wp(S, circ(0.0045, 8), ink, 0.013 * sx, 0.444, layer=2))
    parts.append(wp(S, [(0.0, 0.004), (0.0, -0.004), (0.03, 0.0)], carrot, 0.0, 0.433, layer=2))               # จมูกแครอท (ชี้ขวา)
    parts.append(wp(S, rect(0.07, 0.011), red, 0.0, 0.402, layer=2))                                           # ผ้าพันคอ
    parts.append(wp(S, [(0.0, 0.0), (0.012, 0.0), (0.016, -0.032), (0.004, -0.032)], red, 0.016, 0.400, layer=3))
    for z in (0.335, 0.312, 0.289):
        parts.append(wp(S, circ(0.0055, 10), ink, 0.0, z, layer=2))
    for x, z, r in ((-0.085, 0.47, 0.012), (0.085, 0.44, 0.01), (-0.08, 0.33, 0.009), (0.09, 0.3, 0.011), (0.06, 0.5, 0.008)):
        parts.append(wp(S, star_pts(r, r * 0.3, 6), flake, x, z))
    return parts


# =====================================================================
# เสื้อไหมพรม (ผ้าถัก knit + ขอบริบ · คอกลม · ไม่มีฮู้ด)
# =====================================================================
def _knit_body(main, rib, name):
    m, t = fab(f'MAT_{name}', main, 'knit', 0.95), fab(f'MAT_{name}_Rib', rib, 'rib', 0.95)
    parts = shirt_body(m, off=0.006, neck='crew', trim=t, hem_trim=False, neck_r=0.064, trim_r=0.009) + sleeves(m, 'long', off=0.004, cuff=t)
    parts.append(tube_open('hem_rib', [(0, 0, 0.226), (0, 0, 0.262)], [0.15, 0.149], t, ['Hips', 'Spine'], seg=40, cap_start=False, flat=0.76, loop=0.008, thick=0.005))
    return parts


def _knit_band(m, z, r=0.151, tube=0.0115):
    return tube_arc('band', (0, 0, z), r, tube, 0, TAU, m, G_TORSO, plane='XY', seg=40, tseg=6, scale=(1, 0.76, 1))


def T_xc_knit_reindeer():
    """สเวตเตอร์ไหมพรมสีเขียวป่า · แถบลายถักครีม/แดงบนอก-ชาย · เรนเดียร์ครีมกระโดดกลางอก (เขาแตกกิ่ง จมูกแดง) · เกล็ดหิมะ"""
    WP_EDGE[0] = 0.024
    parts = _knit_body('#245c43', '#8e2430', 'XC69KnitDeer')
    S = Surf(parts[0])
    cream, red = fab('MAT_XC69KnitDeer_Cream', '#f1e6cc', 'knit', 0.95), fab('MAT_XC69KnitDeer_Red', '#c9353a', 'knit', 0.95)
    nose = fab('MAT_XC69KnitDeer_Nose', '#e23c3c', None, 0.35, emission='#3a0000')
    parts += [band(S, cream, 0.488), band(S, red, 0.47, r=0.0034), band(S, cream, 0.282), band(S, red, 0.3, r=0.0034)]
    for i in range(12):   # ลายฟันเลื่อยบนแถบ (ด้านหน้า)
        x = -0.11 + i * 0.02
        parts.append(wp(S, tri(0.014, 0.01 if i % 2 else -0.01), red, x, 0.488))
        parts.append(wp(S, tri(0.014, -0.01 if i % 2 else 0.01), red, x, 0.282))
    # เรนเดียร์ (ลำตัว + คอ + หัว + ขา 4 + หาง) หันซ้าย
    O = 0.027
    deer = [
        ([(-0.035, 0.0), (0.035, 0.0), (0.04, 0.026), (-0.03, 0.03)], 0.0, 0.365),               # ลำตัว
        ([(-0.038, 0.022), (-0.026, 0.024), (-0.04, 0.06), (-0.052, 0.056)], 0.0, 0.365),          # คอ
        (circ(0.013, 14, 1.25, 0.9, -0.06, 0.06), 0.0, 0.365),                                     # หัว
    ]
    for shape, x, z in deer:
        parts.append(wp(S, shape, cream, x, z))
    for lx, kick in ((-0.028, -0.008), (-0.014, 0.004), (0.02, -0.004), (0.032, 0.01)):
        parts.append(wpo(S, [(lx - 0.004, 0.002), (lx + 0.004, 0.002), (lx + 0.004 + kick, -0.03), (lx - 0.004 + kick, -0.03)], cream, x=0.0, z=0.365, off=O, depth=0.0022))
    for k, (ax, az) in enumerate(((-0.058, 0.07), (-0.048, 0.072))):   # เขาแตกกิ่ง
        b = V((ax, az))
        for seg in ((b, b + V((0.006 - 0.012 * k, 0.026))), (b + V((0.003 - 0.006 * k, 0.012)), b + V((0.016 - 0.03 * k, 0.02)))):
            d = seg[1] - seg[0]; nrm = V((-d.y, d.x)).normalized() * 0.0022
            q = [(seg[0] + nrm), (seg[1] + nrm), (seg[1] - nrm), (seg[0] - nrm)]
            parts.append(wp(S, [(p.x, p.y) for p in q], cream, 0.0, 0.365))
    parts.append(wp(S, circ(0.0055, 10), nose, -0.076, 0.42, layer=1))
    parts.append(wpo(S, [(0.034, 0.024), (0.046, 0.034), (0.04, 0.02)], cream, x=0.0, z=0.365, off=O, depth=0.0022))   # หาง
    for x, z in ((0.07, 0.43), (0.085, 0.37), (-0.09, 0.33), (0.06, 0.33)):
        parts.append(wp(S, star_pts(0.008, 0.0024, 6), cream, x, z))
    WP_EDGE[0] = 0.014
    return parts


def T_xc_knit_fairisle():
    """สเวตเตอร์ไหมพรมแดงเลือดนก ลายแฟร์ไอส์ลนอร์ดิก: แถบต้นสน · แถบเพชรขาว · เกล็ดหิมะใหญ่กลางอก · จุดถัก"""
    WP_EDGE[0] = 0.024
    parts = _knit_body('#a9282f', '#f1e6cc', 'XC69KnitNordic')
    S = Surf(parts[0])
    white, green, gold = fab('MAT_XC69KnitNordic_White', '#f6f0e2', 'knit', 0.95), fab('MAT_XC69KnitNordic_Green', '#1f6a4c', 'knit', 0.95), fab('MAT_XC69KnitNordic_Gold', '#e6b84a', 'knit', 0.9)
    parts += [band(S, white, 0.5), band(S, green, 0.48, r=0.0034), band(S, white, 0.29), band(S, green, 0.272, r=0.0034)]
    O = 0.026
    for i in range(11):   # แถบต้นสนบนอก + เพชรบนชาย
        x = -0.1 + i * 0.02
        parts.append(wp(S, tri(0.014, 0.016, 0.0, -0.008), green, x, 0.5))
        parts.append(wpo(S, [(0, -0.008), (0.007, 0), (0, 0.008), (-0.007, 0)], green, x=x, z=0.29, off=O, depth=0.0018))
    # เกล็ดหิมะใหญ่ 8 แฉก (เส้นถัก) + วงเพชรกลาง
    c = V((0.0, 0.0))
    for k in range(8):
        a = TAU * k / 8
        d = V((math.cos(a), math.sin(a)))
        nrm = V((-d.y, d.x)) * 0.0028
        q = [c + d * 0.008 + nrm, c + d * 0.05 + nrm, c + d * 0.05 - nrm, c + d * 0.008 - nrm]
        parts.append(wp(S, [(p.x, p.y) for p in q], white, 0.0, 0.385))
        for s in (1, -1):   # กิ่งรูปตัววี
            b = c + d * 0.034
            e = b + (d * 0.012 + V((-d.y, d.x)) * 0.011 * s)
            nn = V((-(e - b).y, (e - b).x)).normalized() * 0.002
            parts.append(wpo(S, [(p.x, p.y) for p in (b + nn, e + nn, e - nn, b - nn)], white, x=0.0, z=0.385, off=O, depth=0.0022))
    parts.append(wpo(S, [(0, -0.012), (0.012, 0), (0, 0.012), (-0.012, 0)], gold, x=0.0, z=0.385, off=O + 0.0023, depth=0.0022))
    for x, z in ((-0.085, 0.42), (0.085, 0.42), (-0.085, 0.35), (0.085, 0.35)):   # เกล็ดเล็กสี่มุม
        parts.append(wp(S, star_pts(0.011, 0.003, 6), white, x, z))
    WP_EDGE[0] = 0.014
    return parts


# =====================================================================
# ชุดซานตาคลอส (outerwear): แจ็กเก็ตกำมะหยี่แดงยาวคลุมสะโพก + กางเกงแดงขอบขน (ชุดเต็มตัว · คนละทรงกับโค้ตยาว Christmas 2026)
# =====================================================================
def O_xc_santa_suit():
    m, fur = fab('MAT_XC69Suit', '#c22f36', 'fleece', 0.7, nstr=0.2), fab('MAT_XC69Suit_Fur', FUR, 'fleece', 1.0)
    belt, gold = fab('MAT_XC69Suit_Belt', '#1d1716', 'leather', 0.45), _gold('MAT_XC69Suit_Gold')
    parts = shirt_body(m, off=0.024, neck='open', open_front=0.0, length=0.2, hem=0.205, trim=fur, trim_r=0.015)
    parts += sleeves(m, 'long', off=0.02, cuff=fur)
    parts += fold_collar(fur, 'jacket', off=0.022)
    # กางเกงชุดเดียวกัน (ทับกางเกงเดิม) ขอบขนที่ปลายขา
    pp = pants(fab('MAT_XC69Suit_Pants', '#b52a31', 'fleece', 0.75, nstr=0.2), 'long', fit=0.012, hem_trim=fur)
    # งบ polygon ต่อชิ้น ≤ 12k (เสื้อ + กางเกงในชิ้นเดียว): ลดความละเอียดกางเกง (ส่วนใหญ่ถูกเสื้อ/ขอบขนบัง) ด้วย Decimate แบบคงรูปทรง
    _decimate(pp, 0.55)
    _decimate(parts, 0.78, min_polys=500)   # ตัวเสื้อ/แขน (ผิวเรียบ) — คงรอยตัด/ขอบขนไว้
    parts += pp
    # เข็มขัดหนังกว้าง + หัวเข็มขัดทองสี่เหลี่ยม
    parts.append(tube_arc('belt', (0, 0, 0.268), 0.185, 0.016, 0, TAU, belt, ['Hips', 'Spine'], plane='XY', seg=32, tseg=5, scale=(1, 0.77, 1)))
    p, n = torso_point(0.0, 0.268, off=0.062)
    parts.append(flat_patch('buckle', [(-0.026, -0.022), (0.026, -0.022), (0.026, 0.022), (-0.026, 0.022)], 0.006, p, n, gold, ['Spine'], rigid='Spine'))
    parts.append(flat_patch('buckle_in', [(-0.015, -0.012), (0.015, -0.012), (0.015, 0.012), (-0.015, 0.012)], 0.0065, p + n * 0.0008, n, belt, ['Spine'], rigid='Spine'))
    # สาบหน้าขนขาว + กระดุมทอง
    pts = [torso_point(0.0, z, off=0.05)[0] for z in (0.29, 0.34, 0.39, 0.44, 0.49, 0.53)]
    parts.append(polyline('placket_fur', pts, 0.012, fur, G_TORSO, tseg=7))
    for z in (0.33, 0.41, 0.48):
        q, qn = torso_point(0.03, z, off=0.05)
        parts.append(disc('btn', q, qn, 0.0075, 0.003, gold, ['Chest' if z > 0.4 else 'Spine'], rigid='Chest' if z > 0.4 else 'Spine'))
    return parts


# =====================================================================
# ใบหน้า 3 แบบ (ตา skin กับ Eye.L/R — กะพริบตาด้วย animation เดียวกับใบหน้าเดิม)
# =====================================================================
def F_xc_rosy(eye, brow, blush, M):
    """แก้มแดงหน้าหนาว: ตาโค้งยิ้ม (ปิด) · แก้มแดงก่ำกว้าง + จุดกระ · ปากยิ้มกว้าง · ลมหายใจเป็นไอเล็ก ๆ ไม่มี (ไม่ใช่หน้าป่วย)"""
    rosy = fab('MAT_XC69Face_Rosy', '#ee6a74', None, 0.9)
    dot = fab('MAT_XC69Face_Freckle', '#d9675c', None, 0.9)
    parts = [brow(1, z=0.866), brow(-1, z=0.866)]
    for sx in (1, -1):
        side = 'L' if sx > 0 else 'R'
        p, _ = head_surface(0.072 * sx, 0.79, out=0.004)
        parts.append(tube_arc('eye_closed', (p.x, p.y, 0.774), 0.026, 0.0078, math.radians(28), math.radians(152), M['iris'], ['Head'], seg=12, tseg=6, rigid=f'Eye.{side}'))
        cp, cn = head_surface(0.112 * sx, 0.738, out=-0.002)
        parts.append(ellipsoid('rosy', cp, (0.038, 0.007, 0.024), rosy, ['Head'], seg=16, rings=8, rigid='Head', rot=_face(cn)))
        for k, (dx, dz) in enumerate(((-0.012, 0.004), (0.0, -0.004), (0.012, 0.004))):
            fp, fn = head_surface(0.112 * sx + dx, 0.738 + dz, out=0.006)
            parts.append(ellipsoid('freckle', fp, (0.0028, 0.0015, 0.0028), dot, ['Head'], seg=6, rings=4, rigid='Head'))
    mp, mn = head_surface(0, 0.73, out=0.0)
    semi = [(math.cos(a) * 0.04, math.sin(a) * 0.032) for a in [math.pi + math.pi * i / 14 for i in range(15)]]
    parts.append(prism('mouth', semi, 0.008, (0, mp.y + 0.002, 0.742), M['mouth'], ['Head'], rigid='Head', rot=_face(mn)))
    return parts


def F_xc_stars(eye, brow, blush, M):
    """ดวงตาประกายดาวสีทอง: ม่านตาเป็นดาว 5 แฉกสีทองเรืองแสง + ประกายเล็กรอบตา · ปากยิ้มเปิดเล็ก · แก้มชมพู"""
    gold = fab('MAT_XC69Face_StarIris', '#ffcf3f', None, 0.25, emission='#ffb000')
    spark = fab('MAT_XC69Face_Spark', '#fff6c8', None, 0.2, emission='#ffe27a')
    parts = [brow(1, z=0.866), brow(-1, z=0.866), blush(1, 1.0), blush(-1, 1.0)]
    for sx in (1, -1):
        side = 'L' if sx > 0 else 'R'
        w = eye(sx)
        parts.append(w[0])   # ตาขาว (ม่านตา/ไฮไลต์เดิมไม่ใช้ → ลบออกจากฉาก ไม่ให้ค้างในภาพ preview)
        import bpy
        for extra in w[1:]:
            bpy.data.objects.remove(extra, do_unlink=True)
        ip, inn = head_surface(0.072 * sx, 0.788, out=0.006)
        parts.append(prism('star_iris', star_pts(0.024, 0.011, 5), 0.004, ip, gold, ['Head'], rigid=f'Eye.{side}', rot=_face(inn)))
        hp, hn = head_surface(0.072 * sx + 0.01, 0.803, out=0.011)
        parts.append(ellipsoid('hi', hp, (0.005, 0.0025, 0.005), M['hi'], ['Head'], seg=8, rings=5, rigid=f'Eye.{side}'))
        sp, sn = head_surface(0.112 * sx, 0.835, out=0.012)
        parts.append(prism('sparkle', star_pts(0.009, 0.0026, 4), 0.003, sp, spark, ['Head'], rigid='Head', rot=_face(sn)))
    mp, mn = head_surface(0, 0.728, out=0.0)
    semi = [(math.cos(a) * 0.026, math.sin(a) * 0.02) for a in [math.pi + math.pi * i / 12 for i in range(13)]]
    parts.append(prism('mouth', semi, 0.008, (0, mp.y + 0.002, 0.74), M['mouth'], ['Head'], rigid='Head', rot=_face(mn)))
    return parts


def F_xc_rudolph(eye, brow, blush, M):
    """ใบหน้าจมูกเรนเดียร์: จมูกกลมแดงมันวาว (เรืองแสงอ่อน) ครอบจมูกเดิม · ตาโต · ยิ้มกว้าง · แก้มชมพู + จุดน้ำตาล 3 จุดแบบลายเรนเดียร์"""
    nose = fab('MAT_XC69Face_RedNose', '#e4252f', None, 0.12, emission='#5a0006')
    shine = fab('MAT_XC69Face_NoseShine', '#ffffff', None, 0.1, emission='#ffd6d6')
    spot = fab('MAT_XC69Face_Spot', '#b98a5e', None, 0.9)
    parts = [*eye(1, scale=1.06), *eye(-1, scale=1.06), brow(1, z=0.87), brow(-1, z=0.87), blush(1, 1.1), blush(-1, 1.1)]
    np_, nn = head_surface(0, 0.768, out=0.004)
    parts.append(ellipsoid('red_nose', np_ + nn * 0.004, (0.026, 0.022, 0.024), nose, ['Head'], seg=16, rings=10, rigid='Head'))
    parts.append(ellipsoid('nose_shine', np_ + nn * 0.022 + V((0.008, 0, 0.008)), (0.006, 0.003, 0.005), shine, ['Head'], seg=8, rings=5, rigid='Head'))
    for sx in (1, -1):
        for dx, dz in ((0.0, 0.0), (0.013, 0.008), (0.006, -0.011)):
            sp, _sn = head_surface(0.13 * sx + dx * sx, 0.79 + dz, out=0.004)
            parts.append(ellipsoid('spot', sp, (0.004, 0.002, 0.004), spot, ['Head'], seg=6, rings=4, rigid='Head'))
    mp, _ = head_surface(0, 0.716)
    parts.append(tube_arc('mouth', (0, mp.y + 0.004, 0.752), 0.038, 0.0078, math.radians(212), math.radians(328), M['mouth'], ['Head'], seg=14, tseg=6, rigid='Head'))
    return _decimate(parts, 0.78, min_polys=150)   # งบ polygon ไม่เกินใบหน้าเดิม (ทรงกลมเรียบเหมือนเดิม)


# =====================================================================
# หมวก 3 แบบ
# =====================================================================
def C_xc_santa():
    """หมวกซานต้ากำมะหยี่ ปลายพับไปด้านหน้า-ข้าง (ต่างจากรุ่น 2026 ที่พับไปหลัง) · ขอบขนเรียบ · ช่อฮอลลี่ใบเขียว + ลูกแดง · กระดิ่งทองที่ปลาย"""
    m, fur = fab('MAT_XC69SantaHat', '#c22f36', 'fleece', 0.65, nstr=0.2), fab('MAT_XC69SantaHat_Fur', FUR, 'fleece', 1.0)
    leaf, berry, gold = fab('MAT_XC69SantaHat_Holly', '#2c8a56', None, 0.45), fab('MAT_XC69SantaHat_Berry', '#d61f2b', None, 0.25), _gold('MAT_XC69SantaHat_Bell')
    dome = shell('dome', HEAD_C + V((0, 0.01, 0.035)), V((0.205, 0.185, 0.198)) * V((1.12, 1.11, 1.1)), lambda d: d.z > 0.2, m, H, seg=40, rings=22, rigid='Head', thick=0.014)
    cone = flared('cone', 0.99, 0.15, 1.2, 0.016, m, H, seg=36, flat=0.95, cy=0.012, rigid='Head')
    bend = lambda q: (lambda t: V((1.9 * t * t, -0.35 * t * t, -1.7 * t * t)))(max(0.0, q.z - 1.0))   # พับไปด้านข้าง-หน้าเล็กน้อย
    displace(cone, bend)
    tip = V((0, 0.012, 1.2)) + bend(V((0, 0, 1.2)))
    bell = ellipsoid('bell', tip + V((0.0, -0.004, -0.022)), (0.026, 0.026, 0.028), gold, H, seg=16, rings=10, rigid='Head')
    slot = capsule('bell_slot', tip + V((-0.012, -0.027, -0.03)), tip + V((0.012, -0.027, -0.03)), 0.003, 0.003, fab('MAT_XC69SantaHat_Slot', '#5a3a10', None, 0.5), H, seg=6, rings=4, rigid='Head')
    band = tube_arc('fur_band', (0, 0.01, 0.875), 0.228, 0.026, 0, TAU, fur, H, plane='XY', seg=44, tseg=10, rigid='Head', scale=(1, 0.93, 1))
    parts = [dome, cone, band, bell, slot]
    hp, hn = head_surface(0.12, 0.88, out=0.05)
    for k, a in enumerate((-35, 35, 160)):
        rot = _face(hn) @ Matrix.Rotation(math.radians(a), 3, 'Y')
        lf = [(0, 0), (0.008, 0.005), (0.016, 0.003), (0.024, 0.008), (0.03, 0.0), (0.024, -0.008), (0.016, -0.003), (0.008, -0.005)]
        parts.append(prism('holly', lf, 0.003, hp + hn * (0.002 * k), leaf, H, rigid='Head', rot=rot))
    for dx, dz in ((-0.006, 0.0), (0.006, 0.0), (0.0, 0.009)):
        parts.append(ellipsoid('berry', hp + hn * 0.008 + V((dx, 0, dz)), (0.0075, 0.0075, 0.0075), berry, H, seg=10, rings=6, rigid='Head'))
    return parts


def C_xc_bell_antlers():
    """ที่คาดผมเขากวางประดับกระดิ่ง: ก้านกำมะหยี่แดง (ไม่ครอบศีรษะ) · เขากวางสีทองแดง · โบว์แดงที่โคนเขา · กระดิ่งทองห้อย 2 ลูกต่อข้าง"""
    band = fab('MAT_XC69Antler_Band', '#b52a31', 'fleece', 0.6)
    horn, bow, gold = fab('MAT_XC69Antler_Horn', '#c08a52', None, 0.5, metal=0.25), fab('MAT_XC69Antler_Bow', '#d61f2b', 'weave', 0.6), _gold('MAT_XC69Antler_Bell')
    cord = fab('MAT_XC69Antler_Cord', '#e6b84a', None, 0.5)
    parts = [tube_arc('band', (0, 0.0, 0.805), 0.232, 0.01, math.radians(18), math.radians(162), band, H, plane='XZ', seg=30, tseg=8, rigid='Head')]
    for sx in (1, -1):
        base = V((0.105 * sx, 0.0, 1.0))
        # v1.40.0 เขาโค้งเรียว (โคนหนา ปลายมน) + กิ่ง 3 กิ่งโค้งขึ้น — แทนท่อตรงเส้นเท่ากัน
        X = lambda x, y, z: V((x * sx, y, z))
        beam = [X(0.103, 0.0, 0.996), X(0.118, 0.008, 1.03), X(0.146, 0.014, 1.066), X(0.166, 0.01, 1.102), X(0.172, 0.002, 1.138)]
        parts.append(tapered_tube('antler', beam, 0.011, 0.0048, horn, H, rigid='Head', n=13, tseg=9, flare=0.35))
        for tc in ([X(0.124, 0.01, 1.038), X(0.114, 0.004, 1.064), X(0.108, -0.003, 1.088)],
                   [X(0.152, 0.014, 1.076), X(0.142, 0.008, 1.1), X(0.138, 0.0, 1.122)],
                   [X(0.164, 0.012, 1.094), X(0.184, 0.01, 1.104), X(0.194, 0.004, 1.122)]):
            parts.append(tapered_tube('tine', tc, 0.0066, 0.0035, horn, H, rigid='Head', n=7, tseg=8))
        bp = base + V((0, -0.016, -0.004))
        for s in (1, -1):   # โบว์ 2 ปีก + ปม
            parts.append(ellipsoid('bow_wing', bp + V((0.016 * s, 0, 0.0)), (0.016, 0.006, 0.011), bow, H, seg=12, rings=6, rigid='Head', rot=Matrix.Rotation(math.radians(18 * s), 3, 'Y')))
        parts.append(ellipsoid('bow_knot', bp + V((0, -0.003, 0)), (0.006, 0.006, 0.0065), bow, H, seg=10, rings=6, rigid='Head'))
        for k, dx in enumerate((-0.012, 0.014)):   # กระดิ่งห้อยจากโบว์
            top = bp + V((dx * sx, -0.004, -0.008))
            low = top + V((0, 0, -0.024 - 0.008 * k))
            parts.append(capsule('bell_cord', top, low, 0.0016, 0.0016, cord, H, seg=6, rings=4, rigid='Head'))
            parts.append(ellipsoid('bell', low + V((0, 0, -0.008)), (0.0105, 0.0105, 0.011), gold, H, seg=12, rings=8, rigid='Head'))
    return parts


def C_xc_flake_beanie():
    """หมวกไหมพรมพับขอบสีกรมท่า · ลายเกล็ดหิมะขาวรอบหมวก + แถบแดง · ปอมปอมขนฟูขาวใหญ่"""
    m, rib = fab('MAT_XC69Beanie', '#22325f', 'knit', 0.95), fab('MAT_XC69Beanie_Rib', '#16214a', 'rib', 0.95)
    white, red = fab('MAT_XC69Beanie_Flake', '#f6f8fb', 'knit', 0.9), fab('MAT_XC69Beanie_Red', '#c9353a', 'knit', 0.95)
    parts = [shell('dome', HEAD_C + V((0, 0.01, 0.035)), V((0.205, 0.185, 0.198)) * V((1.12, 1.11, 1.12)), lambda d: d.z > 0.2, m, H, seg=40, rings=22, rigid='Head', thick=0.014),
             tube_arc('cuff', (0, 0.01, 0.875), 0.226, 0.03, 0, TAU, rib, H, plane='XY', seg=40, tseg=8, rigid='Head', scale=(1, 0.93, 1)),
             tube_arc('stripe', (0, 0.01, 0.94), 0.236, 0.0055, 0, TAU, red, H, plane='XY', seg=40, tseg=5, rigid='Head', scale=(1, 0.93, 1))]
    for k in range(9):   # เกล็ดหิมะรอบหมวก (ด้านหน้า-ข้าง)
        a = math.radians(-70 + k * 17.5)
        x, y = math.sin(a) * 0.238, -math.cos(a) * 0.238 * 0.93 + 0.01
        n = V((x, y - 0.01, 0.0)).normalized()
        parts.append(prism('flake', star_pts(0.013, 0.004, 6), 0.003, (x, y, 0.99), white, H, rigid='Head', rot=_face(n)))
    pom = ellipsoid('pom', (0, 0.01, 1.045), (0.055, 0.055, 0.048), fab('MAT_XC69Beanie_Pom', '#fbfbf7', 'fleece', 1.0), H, seg=18, rings=12, rigid='Head')
    rnd = random.Random(69)
    displace(pom, lambda p: (p - V((0, 0.01, 1.045))).normalized() * rnd.uniform(-0.004, 0.006))
    parts.append(pom)
    return parts


# =====================================================================
# เครื่องประดับ 3 แบบ
# =====================================================================
def A_xc_scarf():
    """ผ้าพันคอไหมพรมลายคริสต์มาส: พื้นแดง · แถบขาว-เขียว · เกล็ดหิมะขาวบนชาย · ชายครุยเขียว"""
    from items_head import scarf_world
    m, white, green = fab('MAT_XC69Scarf', '#c9353a', 'knit', 0.95), fab('MAT_XC69Scarf_White', '#f6f0e2', 'knit', 0.95), fab('MAT_XC69Scarf_Green', '#1f6a4c', 'knit', 0.95)
    rot = Matrix.Rotation(math.radians(90), 3, 'X') @ Matrix.Rotation(math.radians(-7), 3, 'Y')

    def deco(fy):
        return [prism('flake', star_pts(0.014, 0.004, 6), 0.003, (0.034, fy - 0.001, 0.425), white, ['Chest'], rigid='Chest', rot=rot),
                prism('flake2', star_pts(0.01, 0.003, 6), 0.003, (0.0305, fy - 0.001, 0.47), white, ['Chest'], rigid='Chest', rot=rot)]
    return _decimate(scarf_world(m, white, green, deco=deco), 0.8, min_polys=60)   # งบ polygon ไม่เกินผ้าพันคอเดิม


def A_xc_giftbag():
    """กระเป๋ากล่องของขวัญสะพายข้าง: กล่องแดงมุมมน + ริบบิ้นทองไขว้ + โบว์ทองบนฝา · สายสะพายทองพาดไหล่ขวาไปสะโพกซ้าย"""
    from items_head import off_body
    box, rib = fab('MAT_XC69Gift_Box', '#d23c3c', 'canvas', 0.6), fab('MAT_XC69Gift_Ribbon', '#f0c44c', 'weave', 0.4)
    strap = fab('MAT_XC69Gift_Strap', '#e6b84a', 'weave', 0.5)
    import os
    cx, cy, cz, hx, hy, hz = [float(v) for v in os.environ.get('XC_GIFT', '-0.12,-0.1,0.27,0.076,0.056,0.068').split(',')]
    c = V((cx, cy, cz))
    rot = Matrix.Rotation(math.radians(-12), 3, 'Z')
    parts = [rbox('gift', c, (hx, hy, hz), box, ['Hips'], bevel=0.12, rigid='Hips', rot=rot),
             rbox('ribbon_v', c + V((0, -0.0005, 0)), (0.016, hy + 0.003, hz + 0.002), rib, ['Hips'], bevel=0.1, rigid='Hips', rot=rot),
             rbox('ribbon_h', c + V((0, -0.0005, 0)), (hx + 0.002, hy + 0.002, 0.014), rib, ['Hips'], bevel=0.1, rigid='Hips', rot=rot)]
    top = c + V((0, 0, hz - 0.024))
    for s in (1, -1):
        parts.append(ellipsoid('bow_loop', top + V((0.016 * s, 0, 0.008)), (0.017, 0.008, 0.011), rib, ['Hips'], seg=12, rings=6, rigid='Hips', rot=Matrix.Rotation(math.radians(-25 * s), 3, 'Y')))
    parts.append(ellipsoid('bow_knot', top + V((0, 0, 0.006)), (0.0075, 0.0075, 0.0075), rib, ['Hips'], seg=10, rings=6, rigid='Hips'))
    pts = [off_body(V(q), 0.016) for q in ((-0.118, -0.06, 0.3), (-0.08, -0.115, 0.36), (-0.02, -0.13, 0.43), (0.04, -0.115, 0.5), (0.085, -0.06, 0.555), (0.09, 0.02, 0.57), (0.06, 0.09, 0.52), (0.0, 0.11, 0.45), (-0.08, 0.1, 0.36), (-0.13, 0.04, 0.3))]
    parts.append(polyline('strap', pts, 0.0045, strap, ['Chest', 'Spine', 'Hips'], tseg=5))
    return parts


def A_xc_bellneck():
    """สร้อยคอกระดิ่งทอง: สายทองถักเส้นเล็ก + กระดิ่งทองใบใหญ่ (มีร่องและลูกกระพรวน) + โบว์แดงเหนือกระดิ่ง"""
    from items_head import _neck_curve, off_body
    g = fab('MAT_XC69Bell_Gold', '#f2c64e', None, 0.22, metal=0.85)
    dark, bow = fab('MAT_XC69Bell_Slot', '#6b4410', None, 0.5), fab('MAT_XC69Bell_Bow', '#d61f2b', 'weave', 0.6)
    pts, back = _neck_curve(drop=0.1, n=24, front=-0.14, width=0.072)
    parts = [polyline('chain', pts, 0.0028, g, ['Chest'], rigid='Chest', tseg=5), polyline('chain_back', back, 0.0026, g, ['Chest'], rigid='Chest', tseg=5)]
    low = pts[len(pts) // 2]
    bc = low + V((0, -0.012, -0.03))
    bell = ellipsoid('bell', bc, (0.026, 0.024, 0.024), g, ['Chest'], seg=20, rings=12, rigid='Chest')
    parts += [bell,
              tube_arc('bell_band', (bc.x, bc.y, bc.z + 0.002), 0.0255, 0.0024, 0, TAU, g, ['Chest'], plane='XY', seg=24, tseg=4, rigid='Chest', scale=(1, 0.93, 1)),
              capsule('bell_slot', bc + V((-0.014, -0.022, -0.008)), bc + V((0.014, -0.022, -0.008)), 0.0028, 0.0028, dark, ['Chest'], seg=6, rings=4, rigid='Chest'),
              ellipsoid('bell_ball', bc + V((0, -0.022, -0.012)), (0.004, 0.003, 0.004), dark, ['Chest'], seg=8, rings=5, rigid='Chest'),
              ring('bell_loop', bc + V((0, 0, 0.026)), V((0, 1, 0)), 0.006, 0.0022, g, ['Chest'], seg=14, tseg=4, rigid='Chest')]
    bp = bc + V((0, -0.006, 0.034))
    for s in (1, -1):
        parts.append(ellipsoid('bow_wing', bp + V((0.012 * s, 0, 0)), (0.012, 0.005, 0.008), bow, ['Chest'], seg=10, rings=6, rigid='Chest', rot=Matrix.Rotation(math.radians(15 * s), 3, 'Y')))
    parts.append(ellipsoid('bow_knot', bp, (0.005, 0.005, 0.0055), bow, ['Chest'], seg=8, rings=5, rigid='Chest'))
    return parts


# =====================================================================
# เอฟเฟกต์ 2 แบบ (Root · หมุนรอบตัวที่ runtime)
# =====================================================================
def _ice_flake(name, center, size, material, rot, arm_h=0.13, branches=((0.5, 0.32),)):
    """v1.40.0 เกล็ดหิมะคริสตัล 3 มิติ (แบบเดียวกับอนุภาค crystal ใน viewer): แกนกลางปิรามิดคู่ 6 เหลี่ยม + 6 แฉกปลายแหลม
       หน้าตัดข้าวหลามตัด (มีสัน หนาเท่ากว้าง → มองจากด้านข้างก็ยังเป็นผลึก ไม่ใช่เส้นแบน) + กิ่งข้าง 2 คู่ · ผิวเหลี่ยม (flat) ให้ประกาย"""
    bm = bmesh.new()
    def tri_fan(tris):
        vs = [v for t in tris for v in t]
        c = Vector((sum(v[0] for v in vs), sum(v[1] for v in vs), sum(v[2] for v in vs))) / len(vs)
        for a_, b_, d_ in tris:
            A, B, D = Vector(a_), Vector(b_), Vector(d_)
            if (B - A).cross(D - A).dot((A + B + D) / 3 - c) < 0:
                B, D = D, B
            bm.faces.new([bm.verts.new(A), bm.verts.new(B), bm.verts.new(D)])
    def spike(x0, y0, ang, ln, w, h, simple=False):
        dx, dy = math.cos(ang), math.sin(ang)
        px, py = -dy, dx
        def ring_(t, k):
            return [(x0 + dx * t + px * w * k / 2, y0 + dy * t + py * w * k / 2, 0), (x0 + dx * t, y0 + dy * t, h * k / 2),
                    (x0 + dx * t - px * w * k / 2, y0 + dy * t - py * w * k / 2, 0), (x0 + dx * t, y0 + dy * t, -h * k / 2)]
        r0, r1, tip = ring_(0, 1), ring_(ln * 0.62, 0.86), (x0 + dx * ln, y0 + dy * ln, 0)
        tris = []
        for i in range(4):
            j = (i + 1) % 4
            tris += [(r0[i], r0[j], tip)] if simple else [(r0[i], r0[j], r1[j]), (r0[i], r1[j], r1[i]), (r1[i], r1[j], tip)]
        tri_fan(tris)
    hub = []
    for i in range(6):
        a0, a1 = TAU * i / 6, TAU * (i + 1) / 6
        p0, p1 = (math.cos(a0) * 0.2, math.sin(a0) * 0.2, 0), (math.cos(a1) * 0.2, math.sin(a1) * 0.2, 0)
        hub += [(p0, p1, (0, 0, 0.15)), (p0, p1, (0, 0, -0.15))]
    tri_fan(hub)
    for i in range(6):
        a = TAU * i / 6 + math.pi / 6
        spike(math.cos(a) * 0.1, math.sin(a) * 0.1, a, 0.9, 0.13, arm_h)
        for t, ln in branches:
            for sd in (1, -1):
                spike(math.cos(a) * (0.1 + t * 0.9), math.sin(a) * (0.1 + t * 0.9), a + sd * math.pi / 3, ln, 0.085, arm_h * 0.65, simple=True)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.transform(bm, matrix=Matrix.Translation(Vector(center)) @ (rot or Matrix.Identity(3)).to_4x4() @ Matrix.Scale(size, 4), verts=bm.verts)
    ob = _obj_from_bm(name, bm, material, ['Root'], rigid='Root')
    for f in ob.data.polygons:
        f.use_smooth = False
    return ob


def _ice_gem(name, center, size, material, rot):
    """ผลึกน้ำแข็งเล็ก: แท่ง 6 เหลี่ยมปลายแหลมสองด้าน (เหมือนผลึกควอตซ์) — เห็นเป็นก้อน 3 มิติทุกมุม"""
    bm = bmesh.new()
    r, hl, tl = 0.32, 0.55, 1.0
    lo = [bm.verts.new((math.cos(TAU * i / 6) * r, math.sin(TAU * i / 6) * r, -hl)) for i in range(6)]
    hi = [bm.verts.new((math.cos(TAU * i / 6) * r, math.sin(TAU * i / 6) * r, hl)) for i in range(6)]
    top, bot = bm.verts.new((0, 0, tl)), bm.verts.new((0, 0, -tl))
    for i in range(6):
        j = (i + 1) % 6
        bm.faces.new((lo[i], lo[j], hi[j], hi[i]))
        bm.faces.new((hi[i], hi[j], top))
        bm.faces.new((lo[j], lo[i], bot))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.transform(bm, matrix=Matrix.Translation(Vector(center)) @ (rot or Matrix.Identity(3)).to_4x4() @ Matrix.Scale(size, 4), verts=bm.verts)
    ob = _obj_from_bm(name, bm, material, ['Root'], rigid='Root')
    for f in ob.data.polygons:
        f.use_smooth = False
    return ob


def E_xc_snow_aura():
    """Snowflake Aura: v1.40.0 เกล็ดหิมะคริสตัล 3 มิติ (แฉกมีสัน/ความหนา เอียงต่างกันทุกเกล็ด) 4 วงโคจร + ผลึกน้ำแข็ง 6 เหลี่ยมเล็ก
       — เดิมเป็นแผ่นดาวบาง 4 มม. มองด้านข้างเห็นเป็นเส้นแบน · เกล็ดที่ตีลังกาได้อยู่ในอนุภาค crystal ของ viewer"""
    ice = fab('MAT_XC69Fx_Flake', '#eaf6ff', None, 0.2, emission='#7fb8ff')
    cry = fab('MAT_XC69Fx_Crystal', '#b9e3ff', None, 0.1, emission='#3d86c0')
    out = []
    rnd = random.Random(2569)
    # งบ: GLB + อนุภาค crystal (18 × 180) ≤ เอฟเฟกต์ที่หนักที่สุดเดิม (4608) → งบชุดแย่สุด ≤ 90k ไม่เปลี่ยน
    for ring_i, (z, r, n) in enumerate(((1.05, 0.36, 2), (0.8, 0.39, 2), (0.55, 0.41, 2), (0.28, 0.38, 2))):
        for k in range(n):
            a = TAU * k / n + ring_i * 0.8
            x, y = math.cos(a) * r, math.sin(a) * r * 0.8
            rot = Matrix.Rotation(rnd.uniform(0, TAU), 3, 'Z') @ Matrix.Rotation(rnd.uniform(0.5, 1.3), 3, 'X') @ Matrix.Rotation(rnd.uniform(0, TAU), 3, 'Z')
            out.append(_ice_flake('flake', (x, y, z + rnd.uniform(-0.05, 0.05)), rnd.uniform(0.032, 0.044), ice, rot))
            a2 = a + math.pi / n
            rot2 = Matrix.Rotation(rnd.uniform(0, TAU), 3, 'Z') @ Matrix.Rotation(rnd.uniform(0.3, 1.4), 3, 'X')
            out.append(_ice_gem('gem', (math.cos(a2) * r * 1.05, math.sin(a2) * r * 0.84, z + rnd.uniform(-0.08, 0.08)), rnd.uniform(0.011, 0.016), cry, rot2))
            if ring_i % 2 == 0:   # ผลึกเพิ่มในวงบน/กลางล่าง (เต็มวงไม่โหรง)
                a3 = a - math.pi / (2 * n)
                out.append(_ice_gem('gem', (math.cos(a3) * r * 0.95, math.sin(a3) * r * 0.76, z + rnd.uniform(-0.1, 0.1)), rnd.uniform(0.009, 0.013), ice, Matrix.Rotation(rnd.uniform(0.3, 1.4), 3, 'Y')))
    return out


def E_xc_magic():
    """Christmas Magic: ดาวทองเรืองแสง + หลอดไฟเทศกาลหลากสี (แดง เขียว ทอง ฟ้า) ร้อยเป็นเกลียวรอบตัว + ประกาย 4 แฉก"""
    gold = fab('MAT_XC69Fx_Star', '#ffd54a', None, 0.25, emission='#ffb000')
    spark = fab('MAT_XC69Fx_Spark', '#fff6c8', None, 0.2, emission='#ffe27a')
    wire = fab('MAT_XC69Fx_Wire', '#2a5a3c', None, 0.5)
    bulbs = [fab(f'MAT_XC69Fx_Bulb{i}', c, None, 0.15, emission=e) for i, (c, e) in enumerate((('#ff5a5f', '#ff2a33'), ('#5fe08a', '#18b850'), ('#ffd54a', '#ffb000'), ('#6fc3ff', '#1e88ff')))]
    out = []
    pts = []
    for i in range(41):   # เกลียวสายไฟ 1.25 รอบ จากล่างขึ้นบน
        t = i / 40
        a = TAU * 1.25 * t
        pts.append(V((math.cos(a) * 0.38, math.sin(a) * 0.3, 0.18 + t * 0.9)))
    out.append(polyline('wire', pts, 0.0035, wire, ['Root'], rigid='Root', tseg=4))
    for i in range(1, 40, 3):
        p = pts[i]
        out.append(capsule('bulb', p, p + V((0, 0, -0.034)), 0.0105, 0.0135, bulbs[(i // 3) % 4], ['Root'], seg=10, rings=6, rigid='Root'))
    for x, y, z, r in ((-0.33, -0.08, 1.08, 0.03), (0.35, -0.05, 0.9, 0.026), (-0.36, 0.05, 0.5, 0.022), (0.32, 0.08, 0.32, 0.024), (0.05, -0.32, 1.15, 0.02)):
        out.append(prism('star', star_pts(r, r * 0.42, 5), 0.007, (x, y, z), gold, ['Root'], rigid='Root', rot=Matrix.Rotation(math.atan2(y, x) + math.pi / 2, 3, 'Z')))
    for x, y, z in ((-0.22, -0.2, 0.95), (0.25, -0.18, 0.62), (-0.28, -0.16, 0.3), (0.18, -0.24, 1.05)):
        out.append(prism('spark', star_pts(0.014, 0.004, 4), 0.003, (x, y, z), spark, ['Root'], rigid='Root', rot=Matrix.Rotation(math.atan2(y, x) + math.pi / 2, 3, 'Z'), bevel=False))
    return out
