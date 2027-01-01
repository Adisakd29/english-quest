"""
v1.43.0 New Year 2570 — ชุด Avatar 3D รางวัลกิจกรรม (ซื้อไม่ได้) 2 ชิ้น สวมได้จริง
ออกแบบเองทั้งหมด (ไม่อ้างอิงตัวละคร/แบรนด์ใด)
  top_ny70_new_dawn   : สเวตเตอร์ไหมพรมสีน้ำเงินเที่ยงคืน ลาย "รุ่งอรุณ" — ดวงอาทิตย์ครึ่งดวงสีทองโผล่จากขอบฟ้า + รัศมี
                        แถบขอบฟ้าสีพีช/คอรัลรอบตัว · ดาวเล็กสีครีมบนอก (คืนสุดท้ายของปีเก่า → เช้าแรกของปีใหม่)
  hat_ny70_fox_party  : หมวกปาร์ตี้ทรงกรวยสีน้ำเงินจุดทอง ขอบทอง ปลายเป็นพู่ "หางจิ้งจอก" (ส้ม ปลายขาว)
                        + ที่คาดผมหูจิ้งจอกส้ม/ครีม (ธีม Mika จิ้งจอกจาก New Year Story)
ผ่านด่านตรวจเดียวกับของเดิม (build_avatar3d.py)
"""
import math
import random

from mathutils import Matrix, Vector

from eqdetail import displace, fab
from eqlib import ellipsoid, flared, prism, star_pts, tube_arc
from items_xc69 import Surf, WP_EDGE, _knit_body, band, circ, print_text, wp
from eqlib import tube_path, _obj_from_bm, apply_mods
import bmesh

V = Vector
H = ['Head']
TAU = 2 * math.pi
NAVY, GOLD, CREAM = '#1f2c63', '#f0c44c', '#f6ecd6'


# =====================================================================
# สเวตเตอร์รุ่งอรุณ (top)
# =====================================================================
def T_ny_dawn():
    WP_EDGE[0] = 0.024
    parts = _knit_body(NAVY, '#e8b84a', 'NY70Dawn')
    S = Surf(parts[0])
    sun = fab('MAT_NY70Dawn_Sun', '#f2c14e', 'knit', 0.9, emission='#3a2400')
    ray = fab('MAT_NY70Dawn_Ray', '#f7dc8f', 'knit', 0.9)
    coral, peach = fab('MAT_NY70Dawn_Coral', '#ef7f63', 'knit', 0.95), fab('MAT_NY70Dawn_Peach', '#f6b48a', 'knit', 0.95)
    cream = fab('MAT_NY70Dawn_Star', CREAM, 'knit', 0.9)
    # แถบขอบฟ้ารอบตัว (ชาย) — คอรัล/พีช
    parts += [band(S, coral, 0.318), band(S, peach, 0.302, r=0.0042), band(S, coral, 0.288, r=0.0034)]
    # ดวงอาทิตย์ครึ่งดวงบนเส้นขอบฟ้า (อก-ท้อง)
    zc = 0.352
    half = [(math.cos(math.pi * k / 18) * 0.052, math.sin(math.pi * k / 18) * 0.052) for k in range(19)]
    parts.append(wp(S, half, sun, 0.0, zc))
    # รัศมี 7 แฉก (ลิ่มเรียว)
    for k in range(7):
        a = math.radians(18 + k * 24)
        d = V((math.cos(a), math.sin(a))); n = V((-d.y, d.x))
        r0, r1 = 0.064, 0.098 if k % 2 == 0 else 0.086
        q = [d * r0 + n * 0.0055, d * r1 + n * 0.0016, d * r1 - n * 0.0016, d * r0 - n * 0.0055]
        parts.append(wp(S, [(p.x, p.y) for p in q], ray, 0.0, zc))
    # เส้นขอบฟ้าใต้ดวงอาทิตย์ (คอรัล) + เงาสะท้อนน้ำ 2 เส้น (พีช)
    parts.append(wp(S, [(-0.12, -0.004), (0.12, -0.004), (0.12, 0.003), (-0.12, 0.003)], coral, 0.0, zc, layer=1))
    for dz, w in ((-0.016, 0.05), (-0.028, 0.03)):
        parts.append(wp(S, [(-w, -0.0028), (w, -0.0028), (w, 0.0028), (-w, 0.0028)], peach, 0.0, zc + dz))
    # v1.43.0 (รอบ 6) พรีเมียมขึ้น: ตัวเลข 2570 ทองบนอก · แถบด้ายทองใต้คอ · จิ้งจอกน้อยนั่งมองพระอาทิตย์ขึ้นบนเส้นขอบฟ้า · ดาวประกายทอง
    gold = fab('MAT_NY70Dawn_Gold', '#E8C45A', None, 0.35, metal=0.55)
    parts.append(print_text(S, '2570', gold, 0.0, 0.49, 0.1, name='txt_2570', sub=0.02))
    fox = fab('MAT_NY70Dawn_Fox', '#E57A35', 'knit', 0.9); foxw = fab('MAT_NY70Dawn_FoxW', CREAM, 'knit', 0.9)
    fx0 = 0.078
    parts.append(wp(S, [(-0.012, 0.0), (0.016, 0.0), (0.014, 0.02), (0.006, 0.034), (-0.008, 0.03), (-0.014, 0.016)], fox, fx0, zc + 0.004, layer=2))   # ตัวนั่ง
    parts.append(wp(S, [(-0.009, 0.0), (0.009, 0.0), (0.011, 0.012), (0.006, 0.016), (0.0, 0.024), (-0.006, 0.016), (-0.011, 0.012)], fox, fx0 + 0.004, zc + 0.036, layer=2))   # หัว + หู
    parts.append(wp(S, [(0.014, 0.004), (0.034, 0.002), (0.042, 0.014), (0.03, 0.012)], fox, fx0, zc + 0.002, layer=2))   # หาง
    parts.append(wp(S, [(0.034, 0.002), (0.044, 0.004), (0.042, 0.014)], foxw, fx0, zc + 0.002, layer=3))   # ปลายหางขาว
    for x, z, r in ((-0.085, 0.455, 0.009), (0.088, 0.47, 0.0075), (-0.105, 0.41, 0.006), (0.105, 0.415, 0.006), (-0.06, 0.52, 0.005), (0.06, 0.52, 0.005)):
        parts.append(wp(S, star_pts(r, r * 0.38, 4), gold if r > 0.007 else cream, x, z))
    WP_EDGE[0] = 0.014
    return parts


# =====================================================================
# หมวกปาร์ตี้หูจิ้งจอก (hat · ที่คาดผม + กรวยเล็ก ไม่ครอบทั้งศีรษะ)
# =====================================================================
def _ear_surface(name, mat_, base, rot, W, Hh, cup, curl, thick, vr=(0.0, 1.0), nu=7, nv=7, yoff=0.0, wk=1.0, ex=0.72, bulge=0.18):
    """v1.43.0 (รอบ 7) หูจิ้งจอกทรงโค้ง: แผ่นโค้งเว้า (ด้านหน้าเว้าเข้า = ใบหู) เรียวขึ้นปลายแหลมโค้งออก + ความหนา (solidify)
       u = ขวาง (-1..1) · v = สูง (0..1) · vr = ช่วงความสูงที่สร้าง (ใช้ทำปลายหูสีเข้ม/ขนในหู)"""
    bm = bmesh.new(); rows = []
    for j in range(nv + 1):
        v = vr[0] + (vr[1] - vr[0]) * j / nv
        hw = W / 2 * wk * max(0.0, (1 - v)) ** ex * (1 + bulge * math.sin(math.pi * v))
        row = []
        for k in range(nu + 1):
            u = -1 + 2 * k / nu
            x = u * hw + curl * v ** 2.2
            y = cup * (1 - u * u) * math.sin(math.pi * min(1.0, v * 0.95 + 0.05)) + 0.018 * v * v + yoff
            row.append(bm.verts.new((x, y, Hh * v)))
        rows.append(row)
    for j in range(nv):
        for k in range(nu):
            a, b, c, d = rows[j][k], rows[j][k + 1], rows[j + 1][k + 1], rows[j + 1][k]
            if (c.co - d.co).length < 1e-5: bm.faces.new((a, b, c))
            else: bm.faces.new((a, b, c, d))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.transform(bm, matrix=Matrix.Translation(V(base)) @ rot.to_4x4(), verts=bm.verts)
    ob = _obj_from_bm(name, bm, mat_, H, 'Head')
    if thick:
        m = ob.modifiers.new('sol', 'SOLIDIFY'); m.thickness = thick; m.offset = 0.0
        apply_mods(ob)
    return ob


def _fluff(ob, center, amp, freq=97.0):
    """ขนฟู: ดันผิวออกจากจุดศูนย์กลางแบบสุ่มนุ่ม ๆ (ปอมปอม/ขอบขนแกะ)"""
    c = V(center)
    def f(q):
        d = q - c; n = d.normalized() if d.length > 1e-6 else V((0, 0, 1))
        k = math.sin(q.x * freq + q.y * freq * 0.71 + q.z * freq * 1.37) * 0.5 + math.sin(q.x * freq * 1.9 - q.z * freq * 1.3) * 0.5
        return n * (amp * k)
    return displace(ob, f)


def _ribbon_on_cone(name, mat_, z0, z1, r0, r1, turns, w0, w1, tilt, n=44, thick=0.0025, a0=-1.2):
    """ริบบิ้นทองแบนพันเกลียวแนบผิวกรวย (กว้างที่ฐาน แคบที่ปลาย)"""
    bm = bmesh.new(); prev = None
    for k in range(n + 1):
        t = k / n; z = z0 + (z1 - z0) * t; r = r0 + (r1 - r0) * t + 0.0035; a = a0 + t * math.pi * 2 * turns; w = w0 + (w1 - w0) * t
        pair = []
        for dz in (-w / 2, w / 2):
            zz = z + dz; rr = r0 + (r1 - r0) * ((zz - z0) / (z1 - z0)) + 0.0035
            q = V((math.sin(a) * rr, -math.cos(a) * rr, zz)); q = q + tilt(q); pair.append(bm.verts.new(q))
        if prev: bm.faces.new((prev[0], prev[1], pair[1], pair[0]))
        prev = pair
    ob = _obj_from_bm(name, bm, mat_, H, 'Head')
    m = ob.modifiers.new('sol', 'SOLIDIFY'); m.thickness = thick; m.offset = 1.0
    apply_mods(ob)
    return ob


def C_ny_fox_party(hd=False):
    """v1.43.0 (รอบ 8) หมวกปาร์ตี้หูจิ้งจอก — ทำใหม่ตามภาพต้นแบบที่ผู้เล่นส่งมา:
       กรวยกำมะหยี่น้ำเงินเที่ยงคืน + ริบบิ้นทองแบนพันเกลียว + ดาวทองปัก · ยอดเป็นปอมปอมขนส้มใหญ่ + ปอมปอมครีมเล็ก + เชือกทองห้อยจี้ดาว
       ฐานกรวยมีขอบขนแกะสีครีมฟู · หูจิ้งจอกใหญ่สองข้าง (ส้ม ปลายน้ำตาลเข้ม ขนในหูสีครีมฟู ปักใบลอเรลทอง) ฝังในขอบขน
       โบว์ครีมขลิบทองติดดาวทองตรงหน้า · ที่คาดน้ำเงินขอบส้ม · พู่ทองห้อยสองข้าง"""
    Q = 2.0 if hd else 1.0   # v1.43.0 (รอบ 8) รุ่น HD (หน้าแต่งตัว/โปรไฟล์): ความละเอียดรูปทรง ×2 + ขนปลายหู + พู่เป็นเส้น + ใบลอเรลเพิ่ม · รุ่นปกติเท่าเดิม
    S = lambda n: int(round(n * Q))
    navy = fab('MAT_NY70Fox_Cone', NAVY, 'weave', 0.7)
    gold = fab('MAT_NY70Fox_Gold', GOLD, None, 0.28, metal=0.7)
    fox, tip = fab('MAT_NY70Fox_Ear', '#E8782F', 'fleece', 0.95), fab('MAT_NY70Fox_EarTip', '#4A2E1E', 'fleece', 0.95)
    cream = fab('MAT_NY70Fox_Inner', '#F7EBD3', 'fleece', 1.0)
    pom, pom2 = fab('MAT_NY70Fox_Pom', '#F07F2A', 'fleece', 1.0), fab('MAT_NY70Fox_Tip_Pom', '#FBF4E6', 'fleece', 1.0)
    band_m, edge_m = fab('MAT_NY70Fox_Band', '#1E2C6B', 'fleece', 0.7), fab('MAT_NY70Fox_BandEdge', '#D9692A', 'fleece', 0.8)
    bow_m = fab('MAT_NY70Fox_Bow', '#FBF3E2', 'weave', 0.6)
    BC, BR = (0, 0.0, 0.798), 0.224
    parts = [tube_arc('band', BC, BR, 0.012, math.radians(14), math.radians(166), band_m, H, plane='XZ', seg=S(26), tseg=S(8), rigid='Head')]
    parts.append(tube_arc('band_edge', (0, -0.0075, BC[2]), BR + 0.006, 0.004, math.radians(16), math.radians(164), edge_m, H, plane='XZ', seg=S(24), tseg=S(5), rigid='Head'))
    # ---- กรวย ----
    z0, z1, r0, r1 = 0.975, 1.225, 0.098, 0.01
    tilt = lambda q: V((0.22 * max(0.0, q.z - z0) ** 1.4 * 3.0, 0.0, 0.0))
    cone = flared('cone', z0, r0, z1, r1, navy, H, seg=S(26), flat=1.0, rigid='Head'); displace(cone, tilt); parts.append(cone)
    parts.append(_ribbon_on_cone('ribbon', gold, z0 + 0.03, z1 - 0.03, r0, r1, 1.55, 0.024, 0.008, tilt, n=S(44)))
    for k, (t, a) in enumerate(((0.32, -0.35), (0.5, 0.55), (0.66, -0.15), (0.2, 0.95), (0.42, -1.25))):   # ดาวทองปัก (4 แฉก/5 แฉก)
        z = z0 + (z1 - z0) * t; r = r0 + (r1 - r0) * t + 0.002
        p0 = V((math.sin(a) * r, -math.cos(a) * r, z)); p0 = p0 + tilt(p0)
        n = V((math.sin(a), -math.cos(a), 0.35)).normalized(); sc = 0.016 * (1 - 0.45 * t)
        pts = star_pts(sc, sc * 0.32, 4, rot=90) if k % 2 == 0 else star_pts(sc * 0.8, sc * 0.36, 5)
        parts.append(prism('star', pts, 0.003, p0, gold, H, rigid='Head', rot=V((0, -1, 0)).rotation_difference(n).to_matrix(), bevel=False))
    # ---- ยอด: ปอมปอมส้มใหญ่ + ปอมครีมเล็ก + เชือกทอง + จี้ดาว ----
    top = V((0, 0, z1)); top = top + tilt(top)
    pc = top + V((0.008, 0, 0.032))
    pb = ellipsoid('pom', pc, (0.046, 0.044, 0.04), pom, H, seg=S(16), rings=S(10), rigid='Head'); _fluff(pb, pc, 0.0045, 240.0); parts.append(pb)
    pc2 = pc + V((0.05, -0.012, -0.012))
    ps = ellipsoid('pom_s', pc2, (0.024, 0.023, 0.022), pom2, H, seg=S(12), rings=S(8), rigid='Head'); _fluff(ps, pc2, 0.003, 260.0); parts.append(ps)
    cord = [pc + V((0.018, -0.02, -0.03)), pc + V((0.03, -0.03, -0.06)), pc + V((0.036, -0.032, -0.09)), pc + V((0.038, -0.033, -0.11))]
    parts.append(tube_path('cord', cord, 0.0022, gold, H, closed=False, tseg=S(4), rigid='Head'))
    ch = cord[-1] + V((0, 0, -0.016))
    parts.append(prism('charm', star_pts(0.016, 0.006, 4, rot=90), 0.008, ch, gold, H, rigid='Head', bevel=True))
    # ---- ขอบขนแกะครีมรอบฐานกรวย ----
    fl = tube_arc('fleece', (0, 0, z0 + 0.012), r0 + 0.006, 0.019, 0, TAU, cream, H, plane='XY', seg=S(30), tseg=S(8), rigid='Head')
    _fluff(fl, (0, 0, z0 + 0.012), 0.0045, 260.0); parts.append(fl)
    # ---- หูจิ้งจอก ----
    for sx in (1, -1):
        base = V((sx * 0.158, -0.018, z0 - 0.022))
        rot = Matrix.Rotation(math.radians(-21 * sx), 3, 'Y') @ Matrix.Rotation(math.radians(-8), 3, 'X')
        W, Hh, cup, curl = 0.13, 0.205, 0.03, 0.02 * sx
        parts.append(_ear_surface('ear', fox, base, rot, W, Hh, cup, curl, 0.02, nu=S(8), nv=S(10), ex=0.85, bulge=0.12))
        for yo in (-0.0118, 0.0118):   # ปลายหูสีน้ำตาลเข้ม: แผ่นบางคลุมทั้งหน้าและหลัง (เดิมโดนผิวหูทับจนมองไม่เห็น)
            parts.append(_ear_surface('ear_tip', tip, base, rot, W, Hh, cup, curl, 0.0025, vr=(0.6, 1.0), nv=S(5), wk=1.08, ex=0.85, bulge=0.12, yoff=yo))
        inn = _ear_surface('ear_in', cream, base + rot @ V((0, -0.0135, 0.01)), rot, W * 0.66, Hh * 0.6, cup * 0.95, curl * 0.5, 0.008, nv=S(7), nu=S(6), ex=0.8, bulge=0.12)
        _fluff(inn, base + rot @ V((0, 0.03, 0.05)), 0.0028, 300.0); parts.append(inn)
        for k in range(7 if hd else 5):   # ใบลอเรลทองปักบนขนในหู (ก้านเฉียงขึ้น ใบสลับซ้ายขวา)
            v = 0.2 + (0.08 if hd else 0.11) * k; side = 1 if k % 2 else -1
            lp = V((side * 0.009 + 0.004 * k * sx * 0.3, -0.012 - 0.0005 * k, Hh * 0.58 * v + 0.008))
            lr = rot @ Matrix.Rotation(math.radians(side * 38), 3, 'Y')
            parts.append(prism('laurel', [(-0.0035, -0.007), (0.0035, -0.007), (0.0045, 0.0), (0.0, 0.009), (-0.0045, 0.0)], 0.002, base + rot @ lp, gold, H, rigid='Head', rot=lr, bevel=False))
        stem = [base + rot @ V((0, -0.0125, Hh * 0.58 * 0.15)), base + rot @ V((0.002 * sx, -0.0128, Hh * 0.58 * 0.45)), base + rot @ V((0.004 * sx, -0.013, Hh * 0.58 * 0.7))]
        parts.append(tube_path('laurel_stem', stem, 0.0012, gold, H, closed=False, tseg=S(3), rigid='Head'))
        if hd:   # ขนในหูฟูล้นออกมาที่โคนหู (กระจุกครีมนุ่ม ๆ 5 ก้อน) — ผิวขนจริงมาจาก normal map
            for k, (dx, dz, rr) in enumerate(((-0.03, 0.012, 0.016), (-0.012, 0.004, 0.019), (0.008, 0.006, 0.018), (0.026, 0.014, 0.015), (-0.002, 0.03, 0.014))):
                c = base + rot @ V((dx, -0.018, dz))
                fb = ellipsoid('ear_fluff_in', c, (rr, rr * 0.7, rr * 0.9), cream, H, seg=12, rings=8, rigid='Head'); _fluff(fb, c, 0.003, 320.0); parts.append(fb)
        # พู่ทองห้อยจากที่คาดใต้หู
        ang = math.radians(58); tp = V((sx * math.sin(ang) * (BR + 0.012), -0.012, BC[2] + math.cos(ang) * (BR + 0.012)))
        parts.append(ellipsoid('tassel_cap', tp + V((0, 0, -0.012)), (0.009, 0.009, 0.011), gold, H, seg=S(8), rings=S(5), rigid='Head'))
        tq = flared('tassel', tp.z - 0.06, 0.012, tp.z - 0.018, 0.005, gold, H, seg=S(10), pleats=10, depth=0.0015, flat=1.0, rigid='Head')
        displace(tq, lambda q, tp=tp: V((tp.x, tp.y, 0))); parts.append(tq)
        if hd:   # พู่ทองเป็นเส้น ๆ
            for k in range(10):
                aa = k * TAU / 10; o = V((math.cos(aa) * 0.009, math.sin(aa) * 0.009, 0))
                parts.append(tube_path('tassel_strand', [tp + V((0, 0, -0.02)) + o * 0.6, tp + V((0, 0, -0.045)) + o, tp + V((0, 0, -0.068)) + o * 1.15], 0.0012, gold, H, closed=False, tseg=4, rigid='Head'))
    # ---- โบว์ครีมขลิบทอง + ดาวทองตรงกลาง (ด้านหน้า) ----
    bc = V((0, -r0 - 0.04, z0 + 0.006))
    for sx in (1, -1):
        lp = bc + V((sx * 0.036, -0.002, 0.004))
        lo = ellipsoid('bow_loop', lp, (0.036, 0.013, 0.022), bow_m, H, seg=S(12), rings=S(7), rigid='Head', rot=Matrix.Rotation(math.radians(sx * 12), 3, 'Y'))
        parts.append(lo)
        parts.append(tube_path('bow_trim', [lp + V((sx * -0.026, -0.008, 0.012)), lp + V((0, -0.012, 0.019)), lp + V((sx * 0.03, -0.008, 0.006))], 0.0018, gold, H, closed=False, tseg=S(3), rigid='Head'))
        parts.append(prism('bow_tail', [(-0.008, 0.0), (0.008, 0.0), (0.014 * sx + 0.004, -0.04), (0.006 * sx, -0.032), (-0.004 * sx, -0.042)], 0.004, bc + V((sx * 0.01, -0.004, -0.008)), bow_m, H, rigid='Head', bevel=False))
    parts.append(prism('bow_star', star_pts(0.014, 0.0055, 5), 0.007, bc + V((0, -0.014, 0.002)), gold, H, rigid='Head', bevel=True))
    return parts


def C_ny_fox_party_hd():
    return C_ny_fox_party(hd=True)
