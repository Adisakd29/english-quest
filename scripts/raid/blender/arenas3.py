"""
v1.43.0 ฉากบอสเทศกาลปีใหม่ 2570 (พื้นที่กลางลานรัศมี ~3 ม. ว่างไว้ให้บอส)
  clocktower  ลานหอนาฬิกาเที่ยงคืน — พื้นหินน้ำเงินเข้มเป็นหน้าปัดนาฬิกายักษ์ (ขีดชั่วโมงทอง · เข็มชี้เที่ยงคืน)
              เสาหินยอดเฟืองทอง · เฟืองลอยรอบลาน · โคมทอง · หอนาฬิกาด้านหลัง
"""
import math
from mathutils import Vector
import raidlib as L
from arenas import ground, ring_positions


def build_clocktower():
    L.reset_scene()

    def gcol(p, n):
        d = p.length; ang = math.atan2(p.y, p.x)
        c = L.mix(L.lin('#0E1648'), L.lin('#22377F'), 0.35 + 0.45 * L.fbm(p * 0.5, 3))
        tiles = 1 - L.smooth(0.0, 0.05, min(abs(math.sin(p.x * 1.1)), abs(math.sin(p.y * 1.1))))
        c = L.mix(c, L.lin('#070B26'), tiles * 0.45 * L.smooth(5.5, 7.0, d))
        rim = 1 - L.smooth(0.03, 0.09, abs(d - 5.2))                                   # ขอบหน้าปัด
        inner = 1 - L.smooth(0.02, 0.07, abs(d - 3.4))
        # ขีดชั่วโมง 12 ขีด (ยาวทุก 3 ชม.) ระหว่างรัศมี 4.2–5.0
        a12 = (ang + math.pi * 2) % (math.pi / 6)
        k = round(((ang + math.pi * 2) % (math.pi * 2)) / (math.pi / 6)) % 12
        long_tick = k % 3 == 0
        tick = (1 - L.smooth(0.0, 0.05, min(a12, math.pi / 6 - a12) * d - (0.14 if long_tick else 0.07))) * (1 if (3.9 if long_tick else 4.3) < d < 5.0 else 0)
        # เข็มชี้เที่ยงคืน (ทิศ -Y = หน้าฉาก · เข็มชี้ไปด้านหลัง +Y = 12 นาฬิกา)
        hand = (1 - L.smooth(0.0, 0.05, abs(p.x) - 0.07)) * (1 if 3.5 < p.y < 4.6 else 0)
        gold = max(rim, inner * 0.8, tick, hand)
        c = L.mix(c, L.mix(L.lin('#A8781A'), L.lin('#FFE9A8'), 0.5 + 0.4 * L.fbm(p * 3, 2)), gold * 0.95)
        return (*c, gold * 0.55)
    objs = [ground('Ground', 22, gcol, seg=160, rings=34, bump=lambda p: -0.5 * L.smooth(10, 16, p.length))]   # ตาข่ายละเอียดขึ้นให้ขีดหน้าปัดคม

    stone = L.mat('ClockStone', '#FFFFFF', rough=0.75, vcol=True)
    goldm = L.mat('ClockGold', '#F3D987', rough=0.25, metal=0.85, emission='#FFB52E', strength=0.25)
    lamp = L.mat('ClockLamp', '#FFE8A0', rough=0.3, emission='#FFB020', strength=5)

    def gear_flat(name, center, r, teeth, axis='y'):
        out = []
        pts = []
        for k in range(teeth * 3 + 1):
            a = 2 * math.pi * k / (teeth * 3)
            v = Vector((math.cos(a) * r, 0, math.sin(a) * r)) if axis == 'y' else Vector((math.cos(a) * r, math.sin(a) * r, 0))
            pts.append(center + v)
        out.append(L.tube(f'{name}r', pts, r * 0.09, goldm, seg=6, cap=False))
        for k in range(teeth):
            a = 2 * math.pi * k / teeth
            d = Vector((math.cos(a), 0, math.sin(a))) if axis == 'y' else Vector((math.cos(a), math.sin(a), 0))
            out.append(L.crystal(f'{name}t{k}', center + d * r * 1.04, tuple(d), r * 0.22, r * 0.12, goldm, sides=4))
        out.append(L.ellipsoid(f'{name}h', center, (r * 0.2, r * 0.2, r * 0.2), goldm, seg=10, rings=6))
        return out

    # เสาหินยอดเฟือง รอบลาน
    for i, (p, rnd) in enumerate(ring_positions(10, 6.6, 7.2, 70)):
        h = rnd.uniform(3.2, 4.4)
        col = L.tube(f'pil{i}', [p, p + Vector((0, 0, h))], [0.36, 0.3], stone, seg=10)
        L.paint(col, lambda q, n: (*L.mix(L.lin('#16245E'), L.lin('#3A55A8'), 0.35 + 0.35 * L.fbm(q * 1.5, 2) + 0.2 * n.z), 0.0))
        objs.append(col)
        objs += gear_flat(f'pg{i}', p + Vector((0, 0, h + 0.55)), 0.55, 8)
    # หอนาฬิกาด้านหลัง (หน้าปัดเรืองแสง)
    base = Vector((0, 13.5, 0))
    tower = L.tube('tower', [base, base + Vector((0, 0, 9))], [2.2, 1.9], stone, seg=8)
    L.paint(tower, lambda q, n: (*L.mix(L.lin('#141E58'), L.lin('#2C3E92'), 0.4 + 0.3 * L.fbm(q * 0.8, 2)), 0.0))
    objs.append(tower)
    objs.append(L.crystal('towerroof', base + Vector((0, 0, 9)), (0, 0, 1), 3.4, 2.6, goldm, sides=8))
    dial = L.mat('TowerDial', '#FFF6D6', rough=0.25, emission='#FFD978', strength=2.5)
    objs.append(L.ellipsoid('towerdial', base + Vector((0, -2.0, 6.6)), (1.4, 0.12, 1.4), dial, seg=28, rings=8))
    ink = L.mat('TowerInk', '#1B2A6B', rough=0.4)
    objs.append(L.tube('tdh', [base + Vector((0, -2.15, 6.6)), base + Vector((0.05, -2.15, 7.45))], 0.07, ink, seg=4))
    objs.append(L.tube('tdm', [base + Vector((0, -2.17, 6.6)), base + Vector((-0.03, -2.17, 7.75))], 0.05, ink, seg=4))
    # เฟืองลอยรอบลาน (แนวตั้ง)
    for i, (p, rnd) in enumerate(ring_positions(7, 9.5, 12, 71)):
        objs += gear_flat(f'fg{i}', p + Vector((0, 0, rnd.uniform(2.5, 5.0))), rnd.uniform(0.8, 1.4), rnd.choice((10, 12, 14)))
    # โคมทอง
    for i, (p, rnd) in enumerate(ring_positions(8, 5.6, 5.9, 72)):
        objs.append(L.ellipsoid(f'lamp{i}', p + Vector((0, 0, 1.2)), (0.2, 0.2, 0.28), lamp, seg=12, rings=8))
        post = L.tube(f'lpost{i}', [p, p + Vector((0, 0, 0.95))], [0.06, 0.05], goldm, seg=6)
        objs.append(post)
    return objs


BUILDERS = {'clocktower': build_clocktower}
