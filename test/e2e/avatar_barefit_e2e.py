"""v1.40.0 ที่คาดหัว/เขากวาง (model.bareFit) — ใส่ผม = ทรงเดิม · ไม่ใส่ผม = ก้านคาดหดลงแนบหัว (ไม่ลอย) · สลับไปมา/ร่วมกับรูปหน้าได้
   python3 test/e2e/avatar_barefit_e2e.py   (เซิร์ฟเวอร์ :3100)"""
import asyncio, random, sys
from playwright.async_api import async_playwright
REG = """async (n)=>{const r=await fetch('/api/auth/register',{credentials:'omit',method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:n,email:n+'@gmail.com',password:'password123'})});return r.json()}"""
JS = """async () => {
  const all = (await EQApp.api('/avatar/catalog')).items; const byId = Object.fromEntries(all.map((x) => [x.id, x]));
  const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:0;top:0;width:300px;height:400px'; document.body.appendChild(d);
  const v = EQAvatar3D.mount(d, { api: EQApp.api, byId, outfit: { body: 'body_warm' }, controls: false });
  const t0 = performance.now(); while (!v.isReady() && performance.now() - t0 < 60000) await new Promise((r) => setTimeout(r, 30));
  const top = async (of) => { await v.setOutfit({ body: 'body_warm', face: 'face_smile', ...of }); await new Promise((r) => setTimeout(r, 150)); const b = v._slotBoxes(); return { hat: b.hat, head: b.face }; };
  const out = {};
  for (const id of ['hat_xm26_antlers', 'hat_xc69_bell_antlers']) {
    out[id] = { fit: byId[id].model && byId[id].model.bareFit,
      hair: await top({ hat: id, hair: 'hair_crop' }), bald: await top({ hat: id }), hair2: await top({ hat: id, hair: 'hair_bob' }),
      roundBald: await top({ hat: id, faceshape: 'faceshape_round' }) };
  }
  out.plain = { fit: byId.hat_beanie_red ? (byId.hat_beanie_red.model || {}).bareFit || null : null };
  v.dispose(); d.remove(); return out;
}"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        pg = await b.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://localhost:3100'); await pg.wait_for_timeout(800)
        t = (await pg.evaluate(REG, 'bf%d' % random.randint(1, 999999)))['token']
        await pg.evaluate("t=>localStorage.setItem('wq_token',t)", t); await pg.reload(); await pg.wait_for_timeout(2500)
        r = await pg.evaluate(JS); await b.close()
    fails = []; ok = 0
    def chk(c, msg):
        nonlocal ok
        if c: ok += 1
        else: fails.append(msg)
    for id_ in ('hat_xm26_antlers', 'hat_xc69_bell_antlers'):
        x = r[id_]; hT = lambda k: x[k]['hat']['max'][1]
        chk(x['fit'] and 0.8 < x['fit'] < 0.95, f'{id_} ไม่มี bareFit ใน API ({x["fit"]})')
        chk(hT('bald') < hT('hair') - 0.02, f'{id_} ไม่ใส่ผมแล้วไม่หดลง ({hT("bald"):.3f} vs {hT("hair"):.3f})')
        chk(abs(hT('hair2') - hT('hair')) < 1e-3, f'{id_} ใส่ผมกลับแล้วไม่คืนทรงเดิม')
        chk(abs(hT('roundBald') - hT('bald')) < 0.03, f'{id_} รวมกับรูปหน้าแล้วผิดปกติ')
        print(id_, 'fit', x['fit'], 'top hair %.3f bald %.3f round %.3f' % (hT('hair'), hT('bald'), hT('roundBald')))
    chk(not errs, f'JS error {errs}')
    print(f'{ok}/{ok + len(fails)} ผ่าน'); [print('FAIL', f) for f in fails]
    sys.exit(1 if fails else 0)
asyncio.run(main())
