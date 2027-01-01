"""
v1.30.0 World Boss Lv11+ — ชุดชิ้นส่วนบอส (Blender 5 · headless) สำหรับประกอบบอสไม่ซ้ำทุกเลเวล
  /home/claude/work/bpyenv/bin/python scripts/raid/blender/procparts.py <out>
  → <out>/boss-parts.glb (ยังไม่บีบอัด) + meta.json   ขั้นต่อไป: node scripts/raid/optimize.mjs <out>

  ปั้นแบบเดียวกับบอส 10 ตัวแรก (raidlib): Metaball → Voxel Remesh → Displacement ด้วย noise · สี = Vertex Color (ลาย/เงา)
  ชิ้นส่วน: ลำตัว 6 · หัว 6 · เขา 5 · ปีก 4 · หาง 4  (ชื่อ node: <ชนิด>-<แบบ>-<ส่วนสี>)
  ส่วนสี (runtime ย้อมด้วยพาเลตของเลเวล = สีพาเลต × ลายเทาจาก Vertex Color):
     pri = ผิวหลัก · sec = ผิวรอง/ท้อง/ขา · acc = เขา/เกราะ/เล็บ · glow = ส่วนเรืองแสง · eye = ดวงตา
  จุดต่อ (Empty): body-<แบบ>--head / --wingL / --wingR / --tail / --chest  · หัวทุกแบบมีรัศมี ~0.5 รอบจุดกำเนิด (เขาวางเทียบจุดเดียวกัน)
  ทิศ: Blender Z-up หันหน้า -Y → glTF Y-up หันหน้า +Z · ปีกสร้างฝั่งซ้าย (ยื่นไป -X) แล้ว runtime สะท้อนเป็นฝั่งขวา · หางยื่นไป +Y (ด้านหลัง)
"""
import json
import math
import os
import sys
import time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402
from mathutils import Vector  # noqa: E402
import raidlib as L  # noqa: E402

OUT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'procparts_out')
os.makedirs(OUT, exist_ok=True)
L.reset_scene()
WHITE = L.mat('PartTint', '#FFFFFF', rough=0.6, vcol=True)
OBJS = []
TRIS = {}


def gray(g):
    g = max(0.05, min(1.0, g))
    return (g, g, g, 1.0)


def keep(ob, name, shade=None, ratio=None):
    """ตั้งชื่อ · ลดจำนวนสามเหลี่ยม · ทาลายเทา (shade(p, n) -> 0..1) · เก็บไว้ส่งออก"""
    if ratio:
        ob = L.decimate(ob, ratio)
    ob.name = name
    ob.data.name = name
    ob.data.materials.clear()
    ob.data.materials.append(WHITE)
    L.paint(ob, (lambda p, n: gray(shade(p, n))) if shade else (lambda p, n: gray(0.9 + 0.1 * n.z)))
    OBJS.append(ob)
    TRIS[name] = L.tri_count(ob)
    return ob


def join_keep(name, parts, shade=None, ratio=None):
    parts = [p for p in parts if p]
    for p in parts:
        p.data.materials.clear(); p.data.materials.append(WHITE)
    ob = L.join(name, parts) if len(parts) > 1 else parts[0]
    return keep(ob, name, shade, ratio)


def empty(name, co):
    e = bpy.data.objects.new(name, None)
    e.location = Vector(co)
    e.empty_display_size = 0.1
    L.link(e)
    OBJS.append(e)
    return e


# ลายผิว
def scales(p, n, k=7.0):
    f1, f2 = L.cells(p * k)
    return 0.62 + 0.38 * L.smooth(0.0, 0.25, f2 - f1) + 0.08 * n.z
def fur(p, n):
    return 0.7 + 0.18 * L.fbm(p * Vector((6, 6, 14)), 3) + 0.12 * n.z
def stone(p, n):
    return 0.55 + 0.3 * (L.fbm(p * 3, 3) + 0.5) * 0.8 + 0.12 * n.z
def plain(p, n):
    return 0.78 + 0.16 * n.z + 0.06 * L.fbm(p * 5, 2)
def belly(p, n):   # ท้อง/ด้านหน้า (−Y) สว่างกว่า
    return 0.7 + 0.25 * L.smooth(-0.2, -0.8, n.y) + 0.06 * math.sin(p.z * 30)


# ============================================================ ลำตัว
def body_beast():
    els = [((0, 0.1, 1.45), 0.75, (1.0, 1.35, 0.85)), ((0, -0.55, 1.75), 0.55, None), ((0, 0.7, 1.4), 0.55, None), ((0, -0.9, 2.05), 0.36, None)]
    for x in (0.55, -0.55):
        els += L.chain((x, -0.6, 1.3), (x * 1.08, -0.7, 0.15), 0.3, 0.24)
        els += L.chain((x, 0.75, 1.25), (x * 1.05, 0.8, 0.15), 0.32, 0.24)
        els += [((x * 1.08, -0.82, 0.1), 0.24, (1.0, 1.4, 0.6)), ((x * 1.05, 0.68, 0.1), 0.24, (1.0, 1.4, 0.6))]
    ob = L.blob('b', els, resolution=0.06, voxel=0.045)
    L.displace(ob, lambda p, n: 0.025 * L.fbm(p * Vector((5, 5, 12)), 3))
    keep(ob, 'body-beast-pri', fur, 0.35)
    # สันหลังหนาม
    sp = [L.cone(f's{k}', (0, -0.6 + k * 0.32, 2.05 - abs(k - 2) * 0.06), (0, -0.5 + k * 0.32, 2.45 - abs(k - 2) * 0.08), 0.1, WHITE, seg=6) for k in range(5)]
    join_keep('body-beast-acc', sp, plain)
    # เล็บ
    cl = []
    for x in (0.55, -0.55):
        for y in (-0.82, 0.68):
            for d in (-0.08, 0, 0.08):
                cl.append(L.cone(f'c{x}{y}{d}', (x * 1.05 + d, y - 0.25, 0.08), (x * 1.05 + d * 1.3, y - 0.45, 0.02), 0.04, WHITE, seg=6))
    join_keep('body-beast-sec', cl, plain)
    empty('body-beast--head', (0, -1.25, 2.35)); empty('body-beast--chest', (0, -0.8, 1.6))
    empty('body-beast--wingL', (-0.55, -0.35, 2.0)); empty('body-beast--wingR', (0.55, -0.35, 2.0)); empty('body-beast--tail', (0, 1.15, 1.55))


def body_wyrm():
    els = [((0, 0.2, 1.5), 0.72, (1.0, 1.25, 0.95)), ((0, 0.75, 1.35), 0.55, None)]
    els += [(Vector((0, -0.35, 1.8)).lerp(Vector((0, -0.95, 3.0)), t / 6), 0.42 - t * 0.03, None) for t in range(7)]
    for x in (0.55, -0.55):
        els += L.chain((x, -0.35, 1.2), (x * 1.1, -0.55, 0.15), 0.27, 0.2)
        els += L.chain((x, 0.75, 1.15), (x * 1.1, 0.85, 0.15), 0.3, 0.21)
    ob = L.blob('w', els, resolution=0.06, voxel=0.045)
    L.displace(ob, lambda p, n: -0.012 * L.smooth(0.0, 0.15, L.cells(p * 7)[1] - L.cells(p * 7)[0]))
    keep(ob, 'body-wyrm-pri', scales, 0.35)
    # แผ่นท้อง
    bl = [L.ellipsoid(f'p{k}', (0, -0.42 - k * 0.1, 1.05 + k * 0.33), (0.3 - k * 0.02, 0.1, 0.16), WHITE, seg=14, rings=8) for k in range(6)]
    join_keep('body-wyrm-sec', bl, lambda p, n: 0.8 + 0.15 * math.sin(p.z * 25))
    sp = [L.crystal(f'sp{k}', (0, 0.8 - k * 0.3, 2.15 - k * 0.02 + max(0, k - 3) * 0.3), (0, 0.25, 1), 0.38 - abs(k - 2) * 0.05, 0.06, WHITE, sides=4) for k in range(6)]
    join_keep('body-wyrm-acc', sp, plain)
    empty('body-wyrm--head', (0, -1.05, 3.2)); empty('body-wyrm--chest', (0, -0.55, 1.7))
    empty('body-wyrm--wingL', (-0.5, 0.05, 2.05)); empty('body-wyrm--wingR', (0.5, 0.05, 2.05)); empty('body-wyrm--tail', (0, 1.2, 1.4))


def body_golem():
    parts = [L.rock('t', (0, 0, 2.1), (0.95, 0.62, 0.85), WHITE, seed=1, subdiv=3, rough=0.18)]
    parts += [L.rock('h', (0, 0.05, 1.25), (0.62, 0.5, 0.35), WHITE, seed=2, subdiv=2, rough=0.2)]
    for x in (1, -1):
        parts += [L.rock(f'sh{x}', (1.05 * x, 0, 2.55), (0.45, 0.42, 0.36), WHITE, seed=3 + x, subdiv=2, rough=0.2),
                  L.rock(f'ua{x}', (1.2 * x, -0.02, 1.95), (0.3, 0.3, 0.42), WHITE, seed=5 + x, subdiv=2, rough=0.2),
                  L.rock(f'fa{x}', (1.28 * x, -0.12, 1.25), (0.34, 0.32, 0.4), WHITE, seed=7 + x, subdiv=2, rough=0.2),
                  L.rock(f'th{x}', (0.42 * x, 0.05, 0.75), (0.32, 0.32, 0.4), WHITE, seed=9 + x, subdiv=2, rough=0.2),
                  L.rock(f'ft{x}', (0.45 * x, -0.1, 0.22), (0.36, 0.45, 0.22), WHITE, seed=11 + x, subdiv=2, rough=0.15, flat=0.18)]
    join_keep('body-golem-pri', parts, stone)
    fist = [L.rock(f'fs{x}', (1.3 * x, -0.2, 0.75), (0.38, 0.36, 0.32), WHITE, seed=13 + x, subdiv=2, rough=0.25) for x in (1, -1)]
    join_keep('body-golem-sec', fist, stone)
    core = [L.crystal('core', (0, -0.55, 1.9), (0, -0.3, 1), 0.55, 0.16, WHITE, sides=6)]
    core += [L.crystal(f'cv{x}', (0.45 * x, -0.45, 2.05), (0.4 * x, -0.2, 1), 0.3, 0.07, WHITE, sides=4) for x in (1, -1)]
    join_keep('body-golem-glow', core, lambda p, n: 0.85 + 0.15 * n.z)
    empty('body-golem--head', (0, -0.05, 3.25)); empty('body-golem--chest', (0, -0.6, 2.1))
    empty('body-golem--wingL', (-0.75, 0.45, 2.6)); empty('body-golem--wingR', (0.75, 0.45, 2.6)); empty('body-golem--tail', (0, 0.6, 1.3))


def body_serpent():
    pts = []
    for k in range(22):
        t = k / 21
        a = t * math.pi * 2.6
        r = 0.85 * (1 - t) ** 0.8
        pts.append((Vector((math.cos(a) * r, math.sin(a) * r * 0.9 + 0.3 * t, 0.35 + t * 2.75 + (0.15 if t < 0.35 else 0) * math.sin(a))), 0.48 - 0.2 * t))
    els = [(p, r, None) for p, r in pts]
    ob = L.blob('s', els, resolution=0.06, voxel=0.04)
    L.displace(ob, lambda p, n: -0.01 * L.smooth(0.0, 0.2, L.cells(p * 9)[1] - L.cells(p * 9)[0]))
    keep(ob, 'body-serpent-pri', lambda p, n: scales(p, n, 9.0), 0.35)
    fins = [L.crystal(f'f{k}', pts[6 + k * 3][0] + Vector((0, 0.25, 0.32)), (0, 0.6, 1), 0.38, 0.05, WHITE, sides=3) for k in range(5)]
    join_keep('body-serpent-acc', fins, plain)
    top = pts[-1][0]
    empty('body-serpent--head', tuple(top + Vector((0, -0.25, 0.3)))); empty('body-serpent--chest', tuple(pts[14][0] + Vector((0, -0.35, 0))))
    empty('body-serpent--wingL', tuple(pts[15][0] + Vector((-0.3, 0.1, 0.1)))); empty('body-serpent--wingR', tuple(pts[15][0] + Vector((0.3, 0.1, 0.1))))
    empty('body-serpent--tail', tuple(pts[0][0] + Vector((0, 0.3, 0))))


def body_wraith():
    els = [((0, 0, 2.6), 0.6, (1.2, 0.95, 0.8)), ((0, 0, 2.05), 0.68, (1.0, 0.9, 1.0)), ((0, 0.05, 1.45), 0.75, (1.05, 0.95, 1.0)), ((0, 0.08, 0.9), 0.8, (1.1, 1.0, 0.9))]
    ob = L.blob('r', els, resolution=0.06, voxel=0.045)
    def tatter(p, n):
        hem = L.smooth(1.25, 0.55, p.z)
        folds = 0.05 * math.sin(math.atan2(p.y, p.x) * 9 + p.z * 2)
        return folds - hem * (0.25 + 0.35 * (L.fbm(Vector((math.atan2(p.y, p.x) * 3, 0, p.z * 2)), 2) + 0.5))
    L.displace(ob, lambda p, n: tatter(p, n))
    keep(ob, 'body-wraith-pri', lambda p, n: 0.6 + 0.3 * (0.5 + 0.5 * math.sin(math.atan2(p.y, p.x) * 9 + p.z * 2)) + 0.1 * n.z, 0.35)
    arms = []
    for x in (1, -1):
        arms += [L.tube(f'a{x}', L.bezier_pts((0.6 * x, -0.1, 2.5), (1.15 * x, -0.45, 2.3), (1.0 * x, -0.75, 1.65), 9), [0.1, 0.09, 0.08, 0.08, 0.07, 0.07, 0.06, 0.06, 0.05], WHITE, seg=8)]
        for d in (-1, 0, 1):
            arms.append(L.horn(f'cl{x}{d}', (1.0 * x + d * 0.05, -0.78, 1.62), (1.05 * x + d * 0.1, -0.95, 1.5), (0.98 * x + d * 0.14, -1.0, 1.32), 0.035, WHITE, n=5, seg=6))
    join_keep('body-wraith-sec', arms, plain)
    hood = L.blob('hd', [((0, 0.1, 3.15), 0.5, (1.1, 1.15, 1.0))], resolution=0.05, voxel=0.04)
    L.displace(hood, lambda p, n: -0.4 * L.smooth(0.0, -0.7, n.y) * L.smooth(2.85, 3.3, p.z))
    keep(hood, 'body-wraith-acc', plain, 0.4)
    empty('body-wraith--head', (0, -0.1, 3.15)); empty('body-wraith--chest', (0, -0.55, 2.2))
    empty('body-wraith--wingL', (-0.45, 0.4, 2.75)); empty('body-wraith--wingR', (0.45, 0.4, 2.75)); empty('body-wraith--tail', (0, 0.5, 0.9))


def body_colossus():
    els = [((0, 0, 2.2), 0.7, (1.35, 0.85, 1.0)), ((0, 0.02, 1.55), 0.55, (1.1, 0.8, 0.9)), ((0, 0.03, 1.05), 0.5, (1.15, 0.85, 0.7))]
    for x in (1, -1):
        els += [((1.1 * x, 0, 2.55), 0.42, None)]
        els += L.chain((1.15 * x, 0, 2.45), (1.35 * x, -0.12, 1.55), 0.32, 0.27)
        els += L.chain((1.35 * x, -0.12, 1.55), (1.4 * x, -0.3, 0.95), 0.27, 0.3)
        els += [((1.42 * x, -0.35, 0.8), 0.33, None)]
        els += L.chain((0.42 * x, 0.03, 1.0), (0.5 * x, 0, 0.15), 0.34, 0.28)
        els += [((0.5 * x, -0.12, 0.12), 0.27, (1.05, 1.4, 0.55))]
    ob = L.blob('c', els, resolution=0.065, voxel=0.045)
    L.displace(ob, lambda p, n: 0.015 * L.fbm(p * 4, 3))
    keep(ob, 'body-colossus-sec', lambda p, n: 0.7 + 0.15 * L.fbm(p * 4, 2) + 0.12 * n.z, 0.35)
    plates = [L.rock('ch', (0, -0.42, 2.2), (0.85, 0.28, 0.6), WHITE, seed=31, subdiv=2, rough=0.06, flat=None)]
    for x in (1, -1):
        plates += [L.rock(f'pa{x}', (1.12 * x, -0.02, 2.82), (0.55, 0.5, 0.26), WHITE, seed=33 + x, subdiv=2, rough=0.08),
                   L.rock(f'br{x}', (1.38 * x, -0.2, 1.3), (0.3, 0.32, 0.36), WHITE, seed=36 + x, subdiv=2, rough=0.06),
                   L.rock(f'kn{x}', (0.48 * x, -0.25, 0.65), (0.26, 0.15, 0.22), WHITE, seed=39 + x, subdiv=1, rough=0.05)]
    plates += [L.rock('belt', (0, -0.15, 1.2), (0.72, 0.55, 0.14), WHITE, seed=42, subdiv=2, rough=0.04)]
    join_keep('body-colossus-pri', plates, lambda p, n: 0.72 + 0.22 * n.z + 0.08 * L.fbm(p * 8, 2))
    gem = [L.crystal('gm', (0, -0.68, 2.15), (0, -1, 0.2), 0.24, 0.12, WHITE, sides=6)]
    join_keep('body-colossus-glow', gem, plain)
    empty('body-colossus--head', (0, -0.05, 3.3)); empty('body-colossus--chest', (0, -0.7, 2.2))
    empty('body-colossus--wingL', (-0.75, 0.5, 2.7)); empty('body-colossus--wingR', (0.75, 0.5, 2.7)); empty('body-colossus--tail', (0, 0.55, 1.2))


# ============================================================ หัว (รอบจุดกำเนิด · หันหน้า −Y · รัศมี ~0.5)
def eyes(name, pts, r=(0.085, 0.04, 0.06)):
    join_keep(name, [L.ellipsoid(f'e{i}', p, r, WHITE, seg=12, rings=8) for i, p in enumerate(pts)], lambda p, n: 1.0)


def head_dragon():
    els = [((0, 0, 0), 0.42, (1.0, 1.1, 0.9)), ((0, -0.42, -0.08), 0.3, (0.85, 1.3, 0.7)), ((0, -0.72, -0.12), 0.2, (0.9, 1.2, 0.7))]
    els += [((x, -0.15, 0.2), 0.16, (1.2, 1.6, 0.6)) for x in (0.2, -0.2)]
    ob = L.blob('hd', els, resolution=0.04, voxel=0.03)
    L.displace(ob, lambda p, n: -0.008 * L.smooth(0.0, 0.2, L.cells(p * 12)[1] - L.cells(p * 12)[0]))
    keep(ob, 'head-dragon-pri', lambda p, n: scales(p, n, 12.0), 0.4)
    jaw = L.blob('jw', [((0, -0.45, -0.3), 0.22, (0.85, 1.5, 0.45))], resolution=0.04, voxel=0.03)
    teeth = [L.cone(f't{k}', (0.12 * x, -0.75 + k * 0.1, -0.2), (0.12 * x, -0.75 + k * 0.1, -0.32), 0.025, WHITE, seg=5) for x in (1, -1) for k in range(3)]
    join_keep('head-dragon-sec', [jaw] + teeth, plain)
    eyes('head-dragon-eye', [(0.22, -0.3, 0.17), (-0.22, -0.3, 0.17)])


def head_skull():
    ob = L.blob('sk', [((0, 0.05, 0.05), 0.48, (1.0, 1.05, 0.95)), ((0, -0.3, -0.22), 0.3, (1.1, 0.8, 0.7))], resolution=0.04, voxel=0.03)
    def sockets(p, n):
        d = min((p - Vector((0.17, -0.38, 0.02))).length, (p - Vector((-0.17, -0.38, 0.02))).length)
        nose = (p - Vector((0, -0.48, -0.15))).length
        return -0.12 * (1 - L.smooth(0.08, 0.16, d)) - 0.06 * (1 - L.smooth(0.03, 0.08, nose))
    L.displace(ob, sockets)
    keep(ob, 'head-skull-sec', lambda p, n: 0.92 - 0.5 * (1 - L.smooth(0.08, 0.2, min((p - Vector((0.17, -0.38, 0.02))).length, (p - Vector((-0.17, -0.38, 0.02))).length))) + 0.06 * L.fbm(p * 9, 2), 0.4)
    teeth = [L.ellipsoid(f't{k}', (-0.16 + k * 0.064, -0.45, -0.36), (0.026, 0.03, 0.05), WHITE, seg=8, rings=6) for k in range(6)]
    join_keep('head-skull-acc', teeth, plain)
    eyes('head-skull-eye', [(0.16, -0.36, 0.02), (-0.16, -0.36, 0.02)], (0.045, 0.03, 0.045))


def head_mask():
    back = L.blob('bk', [((0, 0.12, 0.02), 0.44, (1.0, 1.0, 1.05))], resolution=0.04, voxel=0.035)
    keep(back, 'head-mask-pri', fur, 0.4)
    m = L.rock('mk', (0, -0.3, 0.02), (0.42, 0.13, 0.48), WHITE, seed=5, subdiv=2, rough=0.04)
    def slits(p, n):
        return -0.06 * (1 - L.smooth(0.0, 0.03, abs(p.z - 0.08) + max(0.0, abs(abs(p.x) - 0.17) - 0.09) * 0.5))
    L.displace(m, slits)
    keep(m, 'head-mask-acc', lambda p, n: 0.85 + 0.1 * n.z - 0.4 * (1 - L.smooth(0.0, 0.03, abs(p.z - 0.08) + max(0.0, abs(abs(p.x) - 0.17) - 0.09) * 0.5)))
    eyes('head-mask-eye', [(0.17, -0.4, 0.08), (-0.17, -0.4, 0.08)], (0.09, 0.02, 0.025))


def head_beak():
    ob = L.blob('bh', [((0, 0, 0.02), 0.45, (1.0, 1.0, 1.0)), ((0, 0.15, 0.25), 0.25, None)], resolution=0.04, voxel=0.03)
    L.displace(ob, lambda p, n: 0.02 * L.fbm(p * Vector((8, 8, 3)), 2))
    keep(ob, 'head-beak-pri', lambda p, n: 0.7 + 0.2 * L.fbm(p * Vector((10, 10, 3)), 2) + 0.1 * n.z, 0.4)
    bk = L.horn('bk', (0, -0.35, -0.02), (0, -0.75, 0.0), (0, -0.7, -0.32), 0.15, WHITE, n=9, seg=10)
    join_keep('head-beak-acc', [bk], lambda p, n: 0.8 + 0.15 * n.z)
    crest = [L.ellipsoid(f'cr{k}', (0, 0.25 + k * 0.08, 0.45 - k * 0.02), (0.04, 0.08, 0.22), WHITE, seg=10, rings=6, rot=(-30 - k * 15, 0, 0)) for k in range(4)]
    join_keep('head-beak-sec', crest, plain)
    eyes('head-beak-eye', [(0.22, -0.3, 0.1), (-0.22, -0.3, 0.1)])


def head_cyclops():
    ob = L.blob('cy', [((0, 0, 0), 0.5, (1.05, 1.0, 1.0)), ((0, -0.15, 0.3), 0.25, (1.4, 0.7, 0.5))], resolution=0.04, voxel=0.03)
    L.displace(ob, lambda p, n: -0.15 * (1 - L.smooth(0.12, 0.22, (p - Vector((0, -0.45, 0.02))).length)))
    keep(ob, 'head-cyclops-pri', lambda p, n: 0.72 + 0.18 * n.z + 0.08 * L.fbm(p * 6, 2), 0.4)
    tusks = [L.horn(f'tk{x}', (0.2 * x, -0.38, -0.3), (0.3 * x, -0.6, -0.35), (0.28 * x, -0.62, -0.1), 0.05, WHITE, n=6, seg=8) for x in (1, -1)]
    join_keep('head-cyclops-acc', tusks, plain)
    eyes('head-cyclops-eye', [(0, -0.38, 0.02)], (0.17, 0.08, 0.15))


def head_crown():
    ob = L.blob('cw', [((0, 0, 0), 0.44, (0.95, 1.0, 1.1)), ((0, -0.25, -0.2), 0.25, (0.9, 0.8, 0.7))], resolution=0.04, voxel=0.03)
    keep(ob, 'head-crown-pri', plain, 0.4)
    ring = [L.crystal(f'c{k}', (math.cos(k / 8 * math.pi * 2) * 0.35, math.sin(k / 8 * math.pi * 2) * 0.35, 0.33), (math.cos(k / 8 * math.pi * 2) * 0.2, math.sin(k / 8 * math.pi * 2) * 0.2, 1), 0.32 if k % 2 else 0.22, 0.06, WHITE, sides=4) for k in range(8)]
    band = L.tube('band', [(math.cos(a) * 0.38, math.sin(a) * 0.38, 0.33) for a in [i / 24 * math.pi * 2 for i in range(25)]], 0.05, WHITE, seg=8, cap=False)
    join_keep('head-crown-glow', ring, plain)
    join_keep('head-crown-acc', [band], plain)
    eyes('head-crown-eye', [(0.16, -0.38, 0.04), (-0.16, -0.38, 0.04)])


# ============================================================ เขา (เทียบจุดกำเนิดหัว)
def horns():
    rh = [L.horn(f'r{x}', (0.25 * x, 0.05, 0.3), (0.75 * x, 0.35, 0.55), (0.62 * x, -0.15, -0.05), 0.12, WHITE, n=12, seg=10) for x in (1, -1)]
    for h in rh:
        L.displace(h, lambda p, n: 0.012 * math.sin((p.x * 3 + p.z * 3) * 9))
    join_keep('horns-ram-acc', rh, lambda p, n: 0.7 + 0.25 * (0.5 + 0.5 * math.sin((p.x * 3 + p.z * 3) * 9)))
    sp = [L.cone(f's{k}', (k * 0.15, 0.02, 0.36 - abs(k) * 0.04), (k * 0.3, 0.1, 0.95 - abs(k) * 0.12), 0.07, WHITE, seg=6) for k in (-2, -1, 0, 1, 2)]
    join_keep('horns-spikes-acc', sp, plain)
    an = []
    for x in (1, -1):
        an.append(L.tube(f'm{x}', L.bezier_pts((0.22 * x, 0.05, 0.35), (0.55 * x, 0.1, 0.75), (0.75 * x, 0.25, 1.15), 8), [0.06, 0.055, 0.05, 0.045, 0.04, 0.035, 0.03, 0.02], WHITE, seg=7))
        an.append(L.horn(f'b1{x}', (0.48 * x, 0.1, 0.68), (0.7 * x, 0.0, 0.85), (0.85 * x, -0.05, 0.98), 0.035, WHITE, n=5, seg=6))
        an.append(L.horn(f'b2{x}', (0.65 * x, 0.18, 0.95), (0.6 * x, 0.1, 1.15), (0.55 * x, 0.05, 1.32), 0.03, WHITE, n=5, seg=6))
    join_keep('horns-antlers-acc', an, plain)
    cr = L.tube('cr', [(math.cos(a) * 0.6, 0.12, 0.3 + math.sin(a) * 0.55) for a in [math.pi * (0.05 + 0.9 * i / 16) for i in range(17)]], [0.025 + 0.06 * math.sin(math.pi * i / 16) for i in range(17)], WHITE, seg=10)
    join_keep('horns-crescent-glow', [cr], plain)
    uh = L.horn('u', (0, -0.15, 0.38), (0, -0.3, 0.8), (0, -0.4, 1.2), 0.09, WHITE, n=12, seg=10)
    L.displace(uh, lambda p, n: 0.012 * math.sin(math.atan2(p.y + 0.3, p.x) * 3 + p.z * 40))
    join_keep('horns-unicorn-glow', [uh], lambda p, n: 0.75 + 0.25 * (0.5 + 0.5 * math.sin(math.atan2(p.y + 0.3, p.x) * 3 + p.z * 40)))


# ============================================================ ปีก (ฝั่งซ้าย · ยื่นไป −X · จุดกำเนิด = ไหล่)
def wings():
    # ค้างคาว: กระดูกนิ้ว + พังผืด
    tips = [(-2.2, 0.35, 1.25), (-2.4, 0.45, 0.45), (-2.0, 0.5, -0.25), (-1.3, 0.45, -0.7)]
    arm = (-1.0, 0.25, 0.75)
    bones = [L.tube('arm', [(0, 0, 0), (-0.5, 0.15, 0.5), arm], [0.09, 0.07, 0.06], WHITE, seg=8)]
    bones += [L.tube(f'f{k}', [arm, Vector(arm).lerp(Vector(t), 0.5) + Vector((0, 0, 0.08)), t], [0.05, 0.035, 0.012], WHITE, seg=6) for k, t in enumerate(tips)]
    join_keep('wings-bat-acc', bones, plain)
    rows = []
    loop = [Vector((0, 0, 0.05)), Vector(arm)] + [Vector(t) for t in tips] + [Vector((-0.3, 0.2, -0.45))]
    cen = Vector((-0.95, 0.35, 0.25))
    for r in range(5):
        f = r / 4
        rows.append([tuple(cen.lerp(p, f)) for p in loop])
    mem = L.membrane('mem', rows, WHITE)
    join_keep('wings-bat-sec', [mem], lambda p, n: 0.55 + 0.25 * L.fbm(p * 4, 2) + 0.15 * L.smooth(0.0, 1.0, -p.x * 0.4))
    # ขนนก (ทรงรีแบนเรียงเป็นแผง · เส้นขนกลางด้วยลายเทา)
    fe = []
    for k in range(9):
        a = math.radians(75 - k * 14)
        base = Vector((-0.3 - k * 0.17, 0.25, 0.55 - k * 0.07))
        d = Vector((-math.cos(a) * 0.55 - 0.55, 0.05, math.sin(a) * 0.95 - 0.25))
        L_ = 0.75 + 0.06 * (4 - abs(k - 4))
        ctr = base + d.normalized() * L_ * 0.5
        rot_y = -math.degrees(math.atan2(d.z, -d.x)) + 90
        fe.append(L.ellipsoid(f'fe{k}', tuple(ctr), (0.13, 0.035, L_ * 0.5), WHITE, seg=14, rings=10, rot=(0, rot_y, 0)))
    join_keep('wings-feather-pri', fe, lambda p, n: 0.7 + 0.22 * (0.5 + 0.5 * math.sin(p.x * 40 + p.z * 20)) + 0.08 * n.z)
    join_keep('wings-feather-acc', [L.tube('fb', [(0, 0, 0), (-0.8, 0.25, 0.65), (-1.7, 0.3, 0.3)], [0.09, 0.07, 0.04], WHITE, seg=8)], plain)
    # ผลึก
    cy = [L.crystal(f'cy{k}', (-0.15 - k * 0.15, 0.2, 0.2 + k * 0.05), (-0.6 - k * 0.35, 0.15, 1.0 - k * 0.25), 1.35 - k * 0.18, 0.12 - k * 0.012, WHITE, sides=5, tilt=k * 0.4) for k in range(5)]
    join_keep('wings-crystal-glow', cy, lambda p, n: 0.75 + 0.25 * abs(n.x))
    # เปลวไฟ (ลิ้นไฟโค้งเรียวปลาย · ระลอกเบา ๆ)
    fl = []
    for k in range(6):
        base = Vector((-0.2 - k * 0.3, 0.25, 0.25 - k * 0.05))
        tip = base + Vector((-0.45 - k * 0.12, 0.25, 1.25 - k * 0.14))
        ctrl = base.lerp(tip, 0.5) + Vector((-0.25, 0, 0.1))
        pts = L.bezier_pts(base, ctrl, tip, 9)
        f = L.tube(f'fl{k}', pts, [0.2 - i * 0.022 for i in range(9)], WHITE, seg=10)
        L.displace(f, lambda p, n: 0.02 * math.sin(p.z * 14 + p.x * 6))
        fl.append(f)
    join_keep('wings-flame-glow', fl, lambda p, n: 0.6 + 0.4 * L.smooth(0.0, 1.4, p.z))


# ============================================================ หาง (จุดกำเนิด = โคนหาง · ยื่นไป +Y)
def tails():
    spine = L.bezier_pts((0, 0, 0), (0, 0.9, -0.5), (0, 1.8, -0.75), 10)
    t1 = L.tube('ts', spine, [0.28 - i * 0.026 for i in range(10)], WHITE, seg=12)
    L.displace(t1, lambda p, n: -0.01 * L.smooth(0.0, 0.2, L.cells(p * 8)[1] - L.cells(p * 8)[0]))
    keep(t1, 'tail-spike-pri', lambda p, n: scales(p, n, 8.0))
    join_keep('tail-spike-acc', [L.cone(f'sp{k}', spine[1 + k * 2] + Vector((0, 0, 0.22 - k * 0.03)), spine[1 + k * 2] + Vector((0, 0.15, 0.5 - k * 0.05)), 0.07, WHITE, seg=6) for k in range(4)]
              + [L.cone('tip', spine[-1], spine[-1] + Vector((0, 0.45, -0.1)), 0.12, WHITE, seg=8)], plain)
    sp2 = L.bezier_pts((0, 0, 0), (0, 0.8, -0.2), (0, 1.5, 0.1), 8)
    t2 = L.tube('tb', sp2, [0.22 - i * 0.02 for i in range(8)], WHITE, seg=10)
    keep(t2, 'tail-blade-pri', plain)
    bl = L.crystal('bl', sp2[-1], (0, 0.6, 0.8), 0.95, 0.2, WHITE, sides=4, tilt=0.785)
    bl.scale = (0.25, 1.0, 1.0)
    join_keep('tail-blade-acc', [bl], plain)
    sp3 = L.bezier_pts((0, 0, 0), (0, 0.9, -0.4), (0, 1.4, 0.45), 9)
    keep(L.tube('to', sp3, [0.2 - i * 0.012 for i in range(9)], WHITE, seg=10), 'tail-orb-pri', plain)
    join_keep('tail-orb-glow', [L.ellipsoid('orb', tuple(sp3[-1] + Vector((0, 0.15, 0.15))), (0.24, 0.24, 0.24), WHITE, seg=18, rings=12)], lambda p, n: 0.85 + 0.15 * n.z)
    join_keep('tail-orb-acc', [L.tube('ring', [tuple(sp3[-1] + Vector((math.cos(a) * 0.32, 0.15, 0.15 + math.sin(a) * 0.32))) for a in [i / 20 * math.pi * 2 for i in range(21)]], 0.03, WHITE, seg=6, cap=False)], plain)
    sp4 = [Vector((0.25 * math.sin(i * 0.7), i * 0.24, -0.35 * math.sin(i * 0.45))) for i in range(12)]
    keep(L.tube('tw', sp4, [0.14 - i * 0.011 for i in range(12)], WHITE, seg=9), 'tail-whip-pri', lambda p, n: 0.7 + 0.2 * (0.5 + 0.5 * math.sin(p.y * 25)) + 0.1 * n.z)


t0 = time.time()
for fn in (body_beast, body_wyrm, body_golem, body_serpent, body_wraith, body_colossus,
           head_dragon, head_skull, head_mask, head_beak, head_cyclops, head_crown, horns, wings, tails):
    t = time.time(); fn(); print(f'[parts] {fn.__name__} {time.time() - t:.1f}s', flush=True)
path = os.path.join(OUT, 'boss-parts.glb')
L.export_glb(path, OBJS, animations=False)
meta = {'boss-parts': {'tris': sum(TRIS.values()), 'kind': 'parts', 'parts': TRIS}}
json.dump(meta, open(os.path.join(OUT, 'meta.json'), 'w'), indent=1)
print(f'[parts] {len(TRIS)} meshes · {sum(TRIS.values())} tris · {os.path.getsize(path) // 1024} KB · {time.time() - t0:.1f}s')
