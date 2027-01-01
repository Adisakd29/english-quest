"""
v1.43.0 New Year 2570 — บอสเทศกาล "Chronos, Guardian of Time" (ปั้นด้วยโค้ดทั้งหมด · ต้นฉบับ)
  ผู้พิทักษ์กาลเวลาลอยตัว: เกราะกลไกน้ำเงินเที่ยงคืน-ทอง · หน้าปัดนาฬิกาเรืองแสงกลางอก (เข็มชี้เที่ยงคืน)
  หมวกเกราะหน้ากากทองตาเรืองแสงฟ้า · เฟืองยักษ์เป็นรัศมีด้านหลัง · ผ้าคลุมยาวลายดาว · ไม้เท้าหัวนาฬิกา (มือขวา)
  นาฬิกาทรายลอยเหนือมือซ้าย · วงแหวนตัวเลขโรมันลอยรอบตัว
  ใช้โครงกระดูก + ท่าของจอมเวทลอยตัว (bosses.mage_clips · 10 สถานะ) — รูปร่าง/วัสดุเป็นของตัวเองทั้งหมด
"""
import math
from mathutils import Vector
import raidlib as L
import bosses

NAVY = ('#0B1240', '#22377F')
GOLD = ('#8A6418', '#F3D987')


def _arm():
    B = [
        ('root', (0, 0, 0), (0, 0, 0.35), None),
        ('hips', (0, 0, 1.2), (0, 0, 1.65), 'root'),
        ('spine', (0, 0, 1.65), (0, -0.03, 2.1), 'hips'),
        ('chest', (0, -0.03, 2.1), (0, -0.06, 2.6), 'spine'),
        ('neck', (0, -0.06, 2.6), (0, -0.1, 2.8), 'chest'),
        ('head', (0, -0.1, 2.8), (0, -0.16, 3.3), 'neck'),
        ('robe.F', (0, -0.25, 1.2), (0, -0.42, 0.3), 'hips'),
        ('robe.B', (0, 0.25, 1.2), (0, 0.48, 0.3), 'hips'),
    ]
    for s, x in (('L', 1), ('R', -1)):
        B += [
            (f'shoulder.{s}', (0.22 * x, -0.05, 2.5), (0.6 * x, -0.04, 2.47), 'chest'),
            (f'upper.{s}', (0.6 * x, -0.04, 2.47), (0.8 * x, -0.14, 1.95), f'shoulder.{s}'),
            (f'lower.{s}', (0.8 * x, -0.14, 1.95), (0.88 * x, -0.38, 1.52), f'upper.{s}'),
            (f'hand.{s}', (0.88 * x, -0.38, 1.52), (0.9 * x, -0.48, 1.3), f'lower.{s}'),
            (f'robe.{s}', (0.3 * x, 0, 1.2), (0.62 * x, 0, 0.3), 'hips'),
        ]
    return L.armature('ARM_Boss', B)


def build_chronos():
    L.reset_scene()
    arm = _arm()
    parts = []
    DIAL = Vector((0, -0.42, 2.18))   # หน้าปัดกลางอก

    # ---------- ลำตัว: เกราะอก + ผ้าคลุมยาวทรง A (ลอยเหนือพื้น) ----------
    cloth = L.mat('ChronoCloak', '#FFFFFF', rough=0.6, vcol=True)
    body = []
    prof = [(2.42, 0.4, 1.35), (2.24, 0.4, 1.3), (2.05, 0.37, 1.2), (1.86, 0.33, 1.1), (1.66, 0.33, 1.1), (1.48, 0.37, 1.12), (1.3, 0.42, 1.12),
            (1.12, 0.48, 1.12), (0.94, 0.54, 1.12), (0.77, 0.6, 1.12), (0.62, 0.66, 1.12), (0.48, 0.72, 1.12), (0.38, 0.76, 1.12)]
    for z, r, sx in prof:
        body.append(((0, 0.03 * max(0, 1.6 - z), z), r, (sx, 0.95, 0.75), 2.5))
    body += [((0, 0.02, 2.52), 0.42, (2.2, 1.05, 0.55)), ((0, -0.06, 2.7), 0.19, None)]
    for x in (1, -1):
        body += L.chain((0.62 * x, -0.04, 2.44), (0.8 * x, -0.14, 1.97), 0.15, 0.16)
        body += L.chain((0.8 * x, -0.14, 1.95), (0.88 * x, -0.34, 1.52), 0.16, 0.2, n=6)
    ob = L.blob('ChronoBody', body, resolution=0.06, voxel=0.04, material=cloth)

    def body_fn(p, n):
        fold = 0.03 * math.sin(math.atan2(p.y, p.x) * 10 + p.z * 1.2) * L.smooth(1.9, 0.6, p.z)
        plate = 0.025 * (1 if (p.z > 1.75 and p.y < 0) else 0) * (1 if abs(math.sin(p.z * 9)) > 0.15 else 0)   # แผ่นเกราะเป็นชั้น ๆ ที่อก
        return fold + plate + 0.006 * L.fbm(p * 14, 2)
    L.displace(ob, body_fn)
    ob = L.decimate(ob, 0.45)

    def col(p, n):
        g = L.fbm(p * 2.5, 3)
        c = L.mix(L.lin(NAVY[0]), L.lin(NAVY[1]), 0.35 + 0.5 * g + 0.25 * n.z)
        # ดาวเล็ก ๆ บนผ้าคลุม
        f1, f2 = L.cells(p * 6)
        star = (1 - L.smooth(0.0, 0.05, f1)) * (1 if p.z < 1.8 else 0) * 0.85
        # ขอบทอง: ชายผ้า · แถบกลางหน้า · ขอบเกราะอก (วงรอบหน้าปัด)
        trim = (1 - L.smooth(0.0, 0.03, abs(p.z - 0.5) - 0.04)) * L.smooth(1.0, 0.7, p.z)
        trim = max(trim, (1 - L.smooth(0.02, 0.05, abs(p.x) - 0.03)) * (1 if (p.y < -0.25 and 0.55 < p.z < 1.85) else 0))
        dd = (Vector((p.x, 0, p.z - DIAL.z))).length
        trim = max(trim, (1 - L.smooth(0.0, 0.025, abs(dd - 0.34))) * (1 if p.y < -0.2 else 0))
        trim = max(trim, (1 - L.smooth(0.0, 0.03, abs(p.z - 2.55) - 0.03)) * (1 if p.z > 2.3 else 0))   # ขอบเกราะไหล่
        c = L.mix(c, L.mix(L.lin(GOLD[0]), L.lin(GOLD[1]), 0.55 + 0.5 * L.fbm(p * 9, 2)), max(trim * 0.95, star))
        return (*c, 0.6 * star)
    L.paint(ob, col)
    L.skin(ob, arm, falloff=0.14)
    parts.append(ob)

    # ---------- หน้าปัดนาฬิกากลางอก (เรืองแสง) + เข็มชี้เที่ยงคืน ----------
    dialm = L.mat('ChronoDial', '#FFF6D6', rough=0.25, emission='#FFD978', strength=2.2)
    goldm = L.mat('ChronoGold', '#F3D987', rough=0.25, metal=0.9)
    face = L.ellipsoid('dial', DIAL, (0.3, 0.05, 0.3), dialm, seg=28, rings=8)
    L.skin(face, arm, rigid='chest'); parts.append(face)
    bez = []
    for k in range(57):
        a = 2 * math.pi * k / 56
        bez.append(DIAL + Vector((math.cos(a) * 0.32, -0.03, math.sin(a) * 0.32)))
    rim = L.tube('dialrim', bez, 0.03, goldm, seg=6, cap=False)
    L.skin(rim, arm, rigid='chest'); parts.append(rim)
    inkm = L.mat('ChronoInk', '#1B2A6B', rough=0.4)
    for h in range(12):
        a = math.radians(90 - h * 30)
        r0, r1 = (0.2, 0.27) if h % 3 == 0 else (0.23, 0.27)
        t = L.tube(f'tick{h}', [DIAL + Vector((math.cos(a) * r0, -0.06, math.sin(a) * r0)), DIAL + Vector((math.cos(a) * r1, -0.06, math.sin(a) * r1))],
                   0.012 if h % 3 == 0 else 0.007, inkm, seg=4)
        L.skin(t, arm, rigid='chest'); parts.append(t)
    for name, ln, r in (('hourhand', 0.15, 0.016), ('minhand', 0.23, 0.011)):
        hh = L.tube(name, [DIAL + Vector((0, -0.07, 0)), DIAL + Vector((0.012 if name == 'hourhand' else -0.008, -0.07, ln))], r, inkm, seg=4)
        L.skin(hh, arm, rigid='chest'); parts.append(hh)
    hub = L.ellipsoid('dialhub', DIAL + Vector((0, -0.075, 0)), (0.03, 0.015, 0.03), goldm, seg=10, rings=6)
    L.skin(hub, arm, rigid='chest'); parts.append(hub)

    # ---------- หมวกเกราะ + หน้ากากทอง + ยอดหมวกรูปเข็มนาฬิกา ----------
    helm = L.mat('ChronoHelm', '#FFFFFF', rough=0.3, metal=0.8, vcol=True)
    hd = L.ellipsoid('helm', (0, -0.1, 3.02), (0.3, 0.32, 0.34), helm, seg=22, rings=12)
    L.paint(hd, lambda p, n: (*L.mix(L.lin('#16245E'), L.lin('#3A55A8'), 0.3 + 0.5 * max(0, n.z)), 0.0))
    L.skin(hd, arm, rigid='head'); parts.append(hd)
    mask = L.ellipsoid('mask', (0, -0.33, 2.98), (0.21, 0.08, 0.22), goldm, seg=18, rings=10)
    L.skin(mask, arm, rigid='head'); parts.append(mask)
    eye = L.mat('ChronoEye', '#E6F4FF', rough=0.2, emission='#7FD8FF', strength=7)
    for x in (1, -1):
        e = L.ellipsoid(f'eye{x}', (0.085 * x, -0.405, 3.02), (0.05, 0.018, 0.018), eye, seg=10, rings=6, rot=(0, 0, -8 * x))
        L.skin(e, arm, rigid='head'); parts.append(e)
    crest = L.crystal('crest', (0, -0.08, 3.3), (0, 0.15, 1), 0.55, 0.06, goldm, sides=4)
    L.skin(crest, arm, rigid='head'); parts.append(crest)
    for x in (1, -1):
        w = L.crystal(f'wing{x}', (0.27 * x, -0.06, 3.08), (0.9 * x, 0.4, 0.6), 0.36, 0.05, goldm, sides=4)
        L.skin(w, arm, rigid='head'); parts.append(w)

    # ---------- บ่าเกราะทองเป็นชั้น + มือถุงมือเกราะ ----------
    for x, s in ((1, 'L'), (-1, 'R')):
        for k in range(3):
            pa = L.ellipsoid(f'paul{x}{k}', (0.56 * x + 0.05 * k * x, -0.02, 2.62 - 0.09 * k), (0.25 - 0.03 * k, 0.24 - 0.03 * k, 0.08), helm, seg=16, rings=8)
            L.paint(pa, lambda p, n, k=k: (*L.mix(L.lin('#8A6418'), L.lin('#F3D987'), 0.4 + 0.5 * max(0, n.z) - 0.1 * k), 0.0))
            L.skin(pa, arm, rigid=f'shoulder.{s}'); parts.append(pa)
        g = L.ellipsoid(f'gaunt{x}', (0.9 * x, -0.42, 1.25), (0.09, 0.08, 0.12), helm, seg=12, rings=8)
        L.paint(g, lambda p, n: (*L.mix(L.lin('#6B4E14'), L.lin('#E3C26A'), 0.5 + 0.4 * n.z), 0.0))
        L.skin(g, arm, rigid=f'hand.{s}'); parts.append(g)

    # ---------- เฟืองยักษ์ด้านหลัง (รัศมี) + เฟืองเล็กซ้อน ----------
    gearm = L.mat('ChronoGear', '#FFFFFF', rough=0.3, metal=0.85, vcol=True)
    def gear(name, center, r, teeth, width, rot_tilt=0.0):
        objs = []
        pts = []
        for k in range(teeth * 4 + 1):
            a = 2 * math.pi * k / (teeth * 4)
            pts.append(center + Vector((math.cos(a) * r, 0, math.sin(a) * r)))
        ring = L.tube(f'{name}ring', pts, width, gearm, seg=6, cap=False)
        objs.append(ring)
        for k in range(teeth):
            a = 2 * math.pi * k / teeth
            d = Vector((math.cos(a), 0, math.sin(a)))
            objs.append(L.crystal(f'{name}t{k}', center + d * (r + width * 0.6), (d.x, 0, d.z), width * 2.6, width * 1.4, gearm, sides=4))
        for k in range(4):   # ซี่ล้อ
            a = math.pi / 4 + k * math.pi / 2
            objs.append(L.tube(f'{name}sp{k}', [center, center + Vector((math.cos(a) * r, 0, math.sin(a) * r))], width * 0.55, gearm, seg=5))
        for o in objs:
            L.paint(o, lambda p, n: (*L.mix(L.lin('#7A5A20'), L.lin('#FFE9A8'), 0.45 + 0.45 * max(0.0, -n.y) + 0.1 * L.fbm(p * 8, 2)), 0.25))
        return objs
    halo = gear('halo', Vector((0, 0.42, 2.55)), 0.95, 16, 0.05)
    halo += gear('cog', Vector((0.72, 0.5, 3.12)), 0.32, 9, 0.035)
    halo += gear('cog2', Vector((-0.78, 0.5, 2.02)), 0.26, 8, 0.03)
    for o in halo:
        L.skin(o, arm, rigid='chest'); parts.append(o)

    # ---------- วงแหวนตัวเลขโรมันลอยรอบเอว (ขีดเรืองแสง 12 ตำแหน่ง) ----------
    ringm = L.mat('ChronoRing', '#BFD3FF', rough=0.3, emission='#7FA8FF', strength=2.4)
    pts = []
    tilt = math.radians(8)
    for k in range(61):
        a = 2 * math.pi * k / 60
        x, y = math.cos(a) * 1.08, math.sin(a) * 1.08
        pts.append(Vector((x, y * math.cos(tilt), 1.38 + y * math.sin(tilt))))
    rr = L.tube('timering', pts, 0.014, ringm, seg=5, cap=False)
    L.skin(rr, arm, rigid='spine'); parts.append(rr)
    for k in range(12):
        a = 2 * math.pi * k / 12
        c = Vector((math.cos(a) * 1.08, math.sin(a) * 1.08 * math.cos(tilt), 1.38 + math.sin(a) * 1.08 * math.sin(tilt)))
        n_bars = (k % 3) + 1   # I · II · III สลับ (ตัวเลขโรมันแบบขีด)
        for b in range(n_bars):
            off = (b - (n_bars - 1) / 2) * 0.05
            t = Vector((-math.sin(a), math.cos(a), 0)) * off
            bar = L.tube(f'num{k}{b}', [c + t + Vector((0, 0, -0.07)), c + t + Vector((0, 0, 0.07))], 0.012, ringm, seg=4)
            L.skin(bar, arm, rigid='spine'); parts.append(bar)

    # ---------- ไม้เท้าหัวนาฬิกา (มือขวา) ----------
    sx, sy = -0.92, -0.5
    spts = [Vector((sx, sy, 0.2 + i * 0.2)) for i in range(17)]
    staff = L.tube('staff', spts, [0.04] * 15 + [0.05, 0.06], goldm, seg=8)
    L.skin(staff, arm, rigid='hand.R'); parts.append(staff)
    top = spts[-1] + Vector((0, 0, 0.28))
    sface = L.ellipsoid('staffdial', top, (0.24, 0.05, 0.24), dialm, seg=22, rings=6)
    srim_pts = [top + Vector((math.cos(2 * math.pi * k / 40) * 0.26, -0.01, math.sin(2 * math.pi * k / 40) * 0.26)) for k in range(41)]
    srim = L.tube('staffrim', srim_pts, 0.03, goldm, seg=6, cap=False)
    sh = L.tube('staffhand', [top + Vector((0, -0.06, 0)), top + Vector((0, -0.06, 0.18))], 0.012, inkm, seg=4)
    for o in (sface, srim, sh):
        L.skin(o, arm, rigid='hand.R'); parts.append(o)

    # ---------- นาฬิกาทรายลอยเหนือมือซ้าย (ทรายทองเรืองแสง) ----------
    glass = L.mat('ChronoGlass', '#E6F4FF', rough=0.05, emission='#9CC8FF', strength=1.2)
    sand = L.mat('ChronoSand', '#FFE29A', rough=0.6, emission='#FFC94D', strength=3)
    hg = Vector((0.92, -0.55, 1.62))
    up = L.cone('hgtop', hg + Vector((0, 0, 0.26)), hg + Vector((0, 0, 0.02)), 0.14, glass, seg=12)
    dn = L.cone('hgbot', hg + Vector((0, 0, -0.26)), hg + Vector((0, 0, -0.02)), 0.14, glass, seg=12)
    sd = L.cone('hgsand', hg + Vector((0, 0, -0.25)), hg + Vector((0, 0, -0.1)), 0.11, sand, seg=10)
    caps = [L.ellipsoid(f'hgcap{k}', hg + Vector((0, 0, z)), (0.17, 0.17, 0.03), goldm, seg=14, rings=4) for k, z in enumerate((0.28, -0.28))]
    posts = [L.tube(f'hgpost{k}', [hg + Vector((math.cos(a) * 0.16, math.sin(a) * 0.16, -0.27)), hg + Vector((math.cos(a) * 0.16, math.sin(a) * 0.16, 0.27))], 0.013, goldm, seg=4)
             for k, a in enumerate((0.4, 2.5, 4.6))]
    for o in [up, dn, sd] + caps + posts:
        L.skin(o, arm, rigid='hand.L'); parts.append(o)

    body_ob = L.join('ChronosGuardian', parts)
    bosses._clips(arm, bosses.mage_clips(arm))
    return arm, body_ob


BUILDERS = {'chronos': build_chronos}
