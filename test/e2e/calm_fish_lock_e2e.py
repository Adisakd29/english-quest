"""แพตช์เดิม v1.41.2 — ตกปลาแล้วล็อกตัวละคร: จอยสติ๊ก/WASD/แตะพื้น ไม่ทำให้เดินหรือหัน · ปลาไม่หลุดเพราะเผลอแตะ
   ปุ่ม "เลิกตกปลา" (และ Esc) = ลุกแล้วเดินได้ตามปกติ · หมุนกล้องได้ระหว่างตกปลา
   รัน: python3 test/e2e/calm_fish_lock_e2e.py (เซิร์ฟเวอร์ dev ที่ :3100)"""
import asyncio, os, random, time
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ns = {'__file__': os.path.join(HERE, 'calm_lobby_e2e.py')}
exec(open(ns['__file__']).read().replace('asyncio.run(main())', ''), ns)
OUT = os.environ.get('CALM_SHOTS', '/tmp')
ST = "()=>{const S=EQCalm._S;const p=S.players.get(S.me);return {x:Math.round(p.x),y:Math.round(p.y),h:+p.heading.toFixed(3),pose:p.pose&&p.pose.kind,stop:!document.querySelector('#cl-stop').hidden,joyLocked:document.querySelector('#cl-joy').classList.contains('locked')}}"


async def run(b, w, touch):
    ok, fails = 0, []
    def chk(c, m):
        nonlocal ok
        if c: ok += 1
        else: fails.append(m)
    A, ida, errs = await ns['login'](b, w, 'fl%d' % random.randint(1, 9999999), touch=touch)
    await A.evaluate("location.hash='#/calm'")
    for _ in range(80):
        if await A.evaluate("()=>!!(window.EQCalm&&EQCalm._S.joined&&EQCalm._S.world&&EQCalm._S.g3)"): break
        await A.wait_for_timeout(250)
    await A.evaluate("()=>{const S=EQCalm._S;const q=S.world.spots.find(s=>s.id==='s4');const me_=S.players.get(S.me);me_.x=q.x;me_.y=q.y;me_.vx=0;me_.vz=0;S.rest=false}")
    await A.wait_for_timeout(9000)   # เดินอัตโนมัติถูกถอดออก (แตะไม่เดิน) → วางตัวละครแล้วรอเซิร์ฟเวอร์เดินตามทัน
    for _ in range(150):
        if await A.locator('#cl-act[data-mode="fish"]').is_visible(): break
        await A.wait_for_timeout(200)
    chk(not await A.locator('#cl-stop').is_visible(), f'[{w}] ยังไม่ตกปลาแต่มีปุ่มเลิกตกปลา')
    await A.click('#cl-act')
    for _ in range(30):
        s0 = await A.evaluate(ST)
        if s0['pose'] == 'fish': break
        await A.wait_for_timeout(200)
    chk(s0['pose'] == 'fish' and s0['stop'] and s0['joyLocked'], f'[{w}] เริ่มตกปลาแล้วไม่ล็อก/ไม่มีปุ่มเลิก {s0}')
    # จดข้อความที่เกมส่งออก — ถ้าเลิกตกปลาเพราะเผลอแตะ เกมจะส่ง calm:move (ลุกเดิน) · ถ้าเซิร์ฟเวอร์จบเอง (ปลากิน/หลุด) จะไม่มี
    t_fish = time.monotonic()
    await A.evaluate("()=>{window.__out=[];const o=WebSocket.prototype.send;if(!o.__eq){const f=function(d){try{window.__out&&window.__out.push(JSON.parse(d).type)}catch(e){}return o.call(this,d)};f.__eq=1;WebSocket.prototype.send=f}}")
    # พยายามเดิน/หัน: จอยสติ๊ก (จอสัมผัส) หรือ D (คอม) + แตะพื้น
    if touch:
        jb = await A.locator('#cl-joy').bounding_box(); cx, cy = jb['x'] + jb['width'] / 2, jb['y'] + jb['height'] / 2
        await A.mouse.move(cx, cy); await A.mouse.down(); await A.mouse.move(cx + 45, cy - 10, steps=3)
        await A.wait_for_timeout(700); await A.mouse.up()
    else:
        await A.keyboard.down('d'); await A.wait_for_timeout(500); await A.keyboard.up('d')
        await A.keyboard.down('s'); await A.wait_for_timeout(300); await A.keyboard.up('s')
    sb = await A.locator('#cl-stage').bounding_box()
    await A.mouse.click(sb['x'] + sb['width'] * 0.5, sb['y'] + sb['height'] * 0.75); await A.wait_for_timeout(300)   # ตรวจให้จบก่อนปลากินเบ็ดเร็วสุด (2.5 วิ)
    s1 = await A.evaluate(ST)
    out = await A.evaluate("()=>window.__out||[]")
    if s1['pose'] != 'fish' and 'calm:move' not in out:
        # เครื่องทดสอบช้า (เกิน 2.5 วิ) → ปลากินเบ็ด/หลุดก่อนตรวจ = เซิร์ฟเวอร์จบเอง ไม่ใช่เผลอแตะ · ตรวจข้อนี้ไม่ได้ในรอบนี้ (บอกตรง ๆ ไม่นับว่าผ่าน)
        print(f'NOTE [{w}] ตรวจ "เผลอแตะ" ไม่ทัน: ตกปลาจบจากเซิร์ฟเวอร์ (เกมไม่ได้ส่ง calm:move · ส่ง {out}) — ข้ามข้อนี้ (ผ่านไป {time.monotonic() - t_fish:.1f} วิ)')
        globals()['SKIPPED'] = globals().get('SKIPPED', 0) + 1
    else: chk(s1['pose'] == 'fish', f'[{w}] เผลอแตะแล้วเลิกตกปลา {s1} ส่งออก {out}')
    chk(abs(s1['x'] - s0['x']) <= 1 and abs(s1['y'] - s0['y']) <= 1, f'[{w}] ตัวละครขยับระหว่างตกปลา {s0} -> {s1}')
    chk(abs(s1['h'] - s0['h']) < 0.01, f'[{w}] ตัวละครหันระหว่างตกปลา {s0["h"]} -> {s1["h"]}')
    # หมุนกล้องได้
    y0 = await A.evaluate("()=>EQCalm._S.g3.cam.yaw")
    await A.click('[data-cl="rotl"]'); await A.wait_for_timeout(300)
    chk(await A.evaluate("()=>EQCalm._S.g3.cam.yaw") != y0, f'[{w}] ระหว่างตกปลาหมุนกล้องไม่ได้')
    s2 = await A.evaluate(ST)
    await A.screenshot(path=f'{OUT}/fishlock_{w}.png')
    if s2['pose'] == 'fish' and await A.locator('#cl-stop').is_visible():   # ยังไม่ได้ทายศัพท์ (ถ้าปลากินเบ็ดแล้วหลุดระหว่างนี้ = ปุ่มหายตามปกติ ไม่เกี่ยวกับล็อก)
        await A.click('#cl-stop', force=True); await A.wait_for_timeout(900)
        s3 = await A.evaluate(ST)
        chk(s3['pose'] is None and not s3['stop'] and not s3['joyLocked'], f'[{w}] กดเลิกตกปลาแล้วยังล็อก {s3}')
    # ลุกแล้วเดินได้ตามปกติ
    if touch:
        await A.mouse.move(cx, cy); await A.mouse.down(); await A.mouse.move(cx + 45, cy, steps=3)
        await A.wait_for_timeout(1200); await A.mouse.up()
    else:
        await A.keyboard.down('d'); await A.wait_for_timeout(1200); await A.keyboard.up('d')
    await A.wait_for_timeout(600)
    s4 = await A.evaluate(ST)
    chk(s4['x'] > s1['x'] + 40, f'[{w}] เลิกตกปลาแล้วเดินไม่ได้ {s1} -> {s4}')
    # นั่งม้านั่งก็ล็อกเหมือนกัน · ลุกด้วยปุ่ม "ลุกขึ้น" หรือ Esc (คอม)
    await A.evaluate("()=>{const S=EQCalm._S;const q=S.world.seats.find(s=>s.id==='b1l');const me_=S.players.get(S.me);me_.x=q.x;me_.y=q.y;me_.vx=0;me_.vz=0;S.rest=false}")
    await A.wait_for_timeout(9000)   # เดินอัตโนมัติถูกถอดออก (แตะไม่เดิน) → วางตัวละครแล้วรอเซิร์ฟเวอร์เดินตามทัน
    for _ in range(150):
        if await A.locator('#cl-act[data-mode="sit"]').is_visible(): break
        await A.wait_for_timeout(200)
    await A.click('#cl-act')
    for _ in range(20):
        t0 = await A.evaluate(ST)
        if t0['pose'] == 'sit': break
        await A.wait_for_timeout(200)
    chk(t0['pose'] == 'sit' and t0['joyLocked'], f'[{w}] นั่งแล้วไม่ล็อก {t0}')
    if touch:
        await A.mouse.move(cx, cy); await A.mouse.down(); await A.mouse.move(cx - 45, cy + 20, steps=3); await A.wait_for_timeout(900); await A.mouse.up()
        await A.click('.cl-jump')
    else:
        await A.keyboard.down('a'); await A.wait_for_timeout(900); await A.keyboard.up('a'); await A.keyboard.press(' ')
    await A.mouse.click(sb['x'] + sb['width'] * 0.3, sb['y'] + sb['height'] * 0.8); await A.wait_for_timeout(700)
    t1 = await A.evaluate(ST)
    chk(t1['pose'] == 'sit' and abs(t1['x'] - t0['x']) <= 1 and abs(t1['y'] - t0['y']) <= 1 and abs(t1['h'] - t0['h']) < 0.01, f'[{w}] นั่งอยู่แต่ขยับ/หัน/ลุก {t0} -> {t1}')
    await A.screenshot(path=f'{OUT}/sitlock_{w}.png')
    if touch: await A.click('#cl-act')
    else: await A.keyboard.press('Escape')
    await A.wait_for_timeout(800)
    t2 = await A.evaluate(ST)
    chk(t2['pose'] is None and not t2['joyLocked'], f'[{w}] ลุกไม่ได้ {t2}')
    chk(not errs, f'[{w}] JS error {errs[:2]}')
    await A.context.close()
    return ok, fails


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=ns['ARGS'])
        tot, allf = 0, []
        for w, t in ((390, True), (1280, False)):
            o, f = await run(b, w, t); tot += o; allf += f
        await b.close()
    print(f'{tot}/{tot + len(allf)} ผ่าน' + (f' (ข้าม {SKIPPED} ข้อเพราะเครื่องช้า)' if globals().get('SKIPPED') else '')); [print('FAIL', f) for f in allf]

asyncio.run(main())
