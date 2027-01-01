"""v1.43.0 จุดพักใจ — จัดทางเดินให้เลี่ยงสิ่งกีดขวางจริง
  1) เก็บตำแหน่งวงชนจริงจากฉาก (เบราว์เซอร์): JSON.stringify(EQCalm._S.g3.solids.map(s=>[s.x,s.z,s.r,!!s.seat])) → solids.json
  2) python3 scripts/calm/route_relax.py → พิมพ์ระยะห่างแย่สุดของแต่ละเส้น + เส้นทางใหม่ (JSON) ไปวางแทน routes ใน public/js/calm3d.js
  วิธี: ซอยจุดทุก 0.3 ม. → ดันจุดออกจากวงชน (ต้องห่างขอบ ≥ NEED) + เกลี่ยให้โค้งนุ่ม 300 รอบ (ปลายทางคงที่) → ตัดจุดที่ไม่จำเป็น (RDP 0.1 ม.)"""
import json, math, sys
sol = json.load(open('solids.json'))
R = [
 [[-24, 2.4], [-18, 1.2], [-12, 3.6], [-6, 1.6], [-1, 2.6], [4, 0.6], [9.5, 2.4], [14, 0.8], [18, 2], [24, 1.2]],
 [[-24, 2.4], [-24.4, 4.4], [-25.87, 5.29]],
 [[-24.4, 4.4], [-26.6, 6.0], [-30.2, 5.2]],
 [[-30.2, 5.2], [-33.8, 5.6], [-36.68, 6.1]],
 [[-26.6, 6.0], [-25.6, 9.6], [-27.14, 13.2]],
 [[24, 1.2], [24.8, 5.0], [23.6, 9.6], [23.8, 14.4], [26.59, 15.6]],
 [[26.59, 15.6], [31.6, 16.2], [36.92, 16.1]],
 [[24, 1.2], [26.2, -0.4]],
 [[-6, 1.6], [-7.5, 7], [-3, 11.2], [3.5, 9.2], [8.5, 11], [12, 6.5], [9.5, 2.4]],
 [[-18, 1.2], [-20.5, 8], [-15, 15.2], [-5, 15.9], [1, 15.2], [6, 16], [15, 15.2], [20.5, 9], [18, 2]],
 [[0.6, 2.4], [1.5, -1.2], [1.5, -3.3]],
]
NEED = 0.62
def resample(pts, step=0.3):
    out = [pts[0]]
    for a, b in zip(pts, pts[1:]):
        n = max(1, int(math.hypot(b[0]-a[0], b[1]-a[1]) / step))
        for k in range(1, n + 1): out.append([a[0] + (b[0]-a[0]) * k / n, a[1] + (b[1]-a[1]) * k / n])
    return out
def rdp(pts, eps):
    if len(pts) < 3: return pts
    a, b = pts[0], pts[-1]; dx, dz = b[0]-a[0], b[1]-a[1]; L = math.hypot(dx, dz) or 1e-9
    dmax, idx = 0, 0
    for i in range(1, len(pts)-1):
        d = abs(dz*(pts[i][0]-a[0]) - dx*(pts[i][1]-a[1])) / L
        if d > dmax: dmax, idx = d, i
    if dmax > eps: return rdp(pts[:idx+1], eps)[:-1] + rdp(pts[idx:], eps)
    return [a, b]
out = []
worst_all = []
for ri, r in enumerate(R):
    P = resample(r)
    for it in range(300):
        for i in range(1, len(P)-1):
            x, z = P[i]
            for s in sol:
                need = s[2] + NEED
                dx, dz = x - s[0], z - s[1]; d = math.hypot(dx, dz)
                if d < need:
                    if d < 1e-6: dx, dz, d = 1, 0, 1
                    x += dx / d * (need - d) * 0.5; z += dz / d * (need - d) * 0.5
            P[i] = [x, z]
        for i in range(1, len(P)-1):
            P[i] = [0.5*P[i][0] + 0.25*(P[i-1][0]+P[i+1][0]), 0.5*P[i][1] + 0.25*(P[i-1][1]+P[i+1][1])]
    S = rdp(P, 0.1)
    worst = min((math.hypot(x - s[0], z - s[1]) - s[2] for x, z in resample(S, 0.1)[1:-1] for s in sol), default=9)
    worst_all.append(round(worst, 2))
    out.append([[round(x, 2), round(z, 2)] for x, z in S])
print('worst clearance per route (center to solid edge):', worst_all)
print(json.dumps(out))
