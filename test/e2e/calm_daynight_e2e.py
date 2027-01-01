"""v1.42.0 (แพตช์เดิม) จุดพักใจ: กลางวัน–กลางคืนตามเวลาจริง (เวลาไทย จากนาฬิกาเซิร์ฟเวอร์)
   เปิดเซิร์ฟเวอร์ :3101 ด้วย libfaketime ที่ 03:00 / 06:00 / 12:00 / 18:00 เวลาไทย → เข้าจุดพักใจ → ตรวจช่วงเวลาที่ฉากรายงาน + ความสว่าง/สีท้องฟ้าจริงจากภาพ
   python3 test/e2e/calm_daynight_e2e.py [โฟลเดอร์ภาพ]"""
import asyncio, os, random, sys, io
sys.path.insert(0, os.path.dirname(__file__))
from newyear_e2e_lib import server, stop, login, ok, FAILS, ARGS
from playwright.async_api import async_playwright
from PIL import Image
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
W = int(os.environ.get('DN_W', '1280'))
CASES = [('2026-12-27 20:00:00', 'night', 3), ('2026-12-27 23:00:00', 'dawn', 6), ('2026-12-28 05:00:00', 'day', 12), ('2026-12-28 11:00:00', 'dusk', 18)]

async def sky(pg):
  im = Image.open(io.BytesIO(await pg.locator('#cl-stage').screenshot())).convert('RGB')
  w, h = im.size; px = im.crop((int(w * 0.3), int(h * 0.12), int(w * 0.7), int(h * 0.2))).resize((40, 8)).getdata()
  r = sum(p[0] for p in px) / len(px); g = sum(p[1] for p in px) / len(px); b = sum(p[2] for p in px) / len(px)
  return r, g, b

async def main():
  res = {}
  async with async_playwright() as p:
    br = await p.chromium.launch(args=ARGS)
    try:
      for at, phase, hr in CASES:
        server(at)
        ctx, pg, uid, errs = await login(br, W, 'dn%d' % random.randint(100000, 999999))
        await pg.evaluate("()=>EQApp.navigateTo('calm')"); await pg.wait_for_function("()=>window.EQCalm&&EQCalm._S.g3&&EQCalm._S.joined", timeout=40000)
        await pg.wait_for_timeout(3500)
        ph = await pg.evaluate("()=>EQCalm._S.g3.dayK.phase"); hour = await pg.evaluate("()=>EQCalm._S.g3.dayK.hour")
        ok(ph == phase and abs(hour - hr) < 0.2, f'[{hr:02d}:00] ช่วงเวลาในฉาก = {ph} (ชั่วโมง {hour:.2f})')
        c = await sky(pg); res[phase] = c
        await pg.screenshot(path=f'{OUT}/calm_{phase}_{W}.png')
        ok(not errs, f'[{phase}] ไม่มี JS error {errs[:2]}')
        await ctx.close()
    finally:
      stop(); await br.close()
  lum = {k: 0.3 * v[0] + 0.59 * v[1] + 0.11 * v[2] for k, v in res.items()}
  print('sky', {k: tuple(round(x) for x in v) for k, v in res.items()})
  ok(lum['day'] > lum['dusk'] > lum['night'] and lum['day'] > lum['dawn'] > lum['night'], f'ความสว่างฟ้า กลางวัน > พลบ/รุ่งสาง > กลางคืน ({ {k: round(v) for k, v in lum.items()} })')
  ok(res['day'][2] > res['day'][0] + 40, 'กลางวันฟ้าสีฟ้า (B > R)')
  print('ALL PASS' if not FAILS else f'FAILED {len(FAILS)}: {FAILS}')
  sys.exit(1 if FAILS else 0)

asyncio.run(main())
