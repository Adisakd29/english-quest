"""
v1.39.0 Word Tiles — หน้าเว็บจริง (390 / 820 / 1280 / 1920) · เซิร์ฟเวอร์ dev :3100
  บอท: การ์ดในหน้าเล่น → ล็อบบี้ → เริ่มบอทปกติ → แตะตัว+แตะช่องวางคำ → คะแนนตัวอย่าง → ส่ง → บอทเล่นต่อ (ไฮไลต์ท่าล่าสุด · บันทึกคำ)
       → แตะช่อง + พิมพ์ด้วยแป้นพิมพ์ → Enter ส่ง → ตัวว่าง: เลือกอักษร → แลกตัว → ยอมแพ้ (กล่องยืนยัน) → ป้ายสรุปผล
  เพื่อน: B สร้างเกม (รหัส) → ชวน C จากรายชื่อเพื่อน → C ได้แจ้งเตือนสด → กดเข้าร่วม → ทั้งคู่เห็นกระดานเดียวกัน → คนที่ถึงตาวางคำ → อีกฝ่ายเห็นทันที
  ไม่ล้นแนวนอน · ไม่มี JS error
"""
import asyncio, json, random, subprocess, sys
from playwright.async_api import async_playwright
URL = 'http://localhost:3100'; DB = 'postgresql://postgres:postgres@localhost:5432/eq_dev'
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
sql = lambda q: subprocess.run(['psql', DB, '-tAc', q], capture_output=True, text=True).stdout.strip()
REG = """async (n)=>{const r=await fetch('/api/auth/register',{credentials:'omit',method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:n,email:n+'@gmail.com',password:'password123'})});return r.json()}"""
NOANIM = '*,*::before,*::after{animation:none!important;transition:none!important}'
FAILS = []
def ok(c, m):
  print(('PASS ' if c else 'FAIL ') + m, flush=True)
  if not c: FAILS.append(m)
noflow = "()=>document.documentElement.scrollWidth<=innerWidth+1"
CLEAN = "()=>document.querySelectorAll('.modal-overlay').forEach(m=>m.remove())"

def gen(board, rack, max_len=7):
  code = f"""const B=require('/home/claude/eq/services/wordtiles/bot');const v={json.dumps({'board': board, 'rack': [t for t in rack if t != '?']})};
  const m=B.generate(v.board,v.rack,{{maxLevel:35,maxLen:{max_len}}}).filter(x=>x.placements.length>=2);console.log(JSON.stringify(m[0]?m[0]:null))"""
  return json.loads(subprocess.run(['node', '-e', code], capture_output=True, text=True).stdout)

async def login(b, w, h, name):
  mob = w < 900
  ctx = await b.new_context(viewport={'width': w, 'height': h}, service_workers='block', is_mobile=mob, has_touch=mob)
  pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
  await pg.goto(URL); r = await pg.evaluate(REG, name)
  await pg.evaluate("t=>{localStorage.setItem('wq_token',t);localStorage.setItem('eq_pwa',JSON.stringify({snoozeUntil:Date.now()+9e8}))}", r['token'])
  await pg.reload(); await pg.add_style_tag(content=NOANIM); await pg.wait_for_timeout(1500)
  await pg.evaluate("()=>EQApp.api('/changelog/seen',{method:'POST',body:{}}).catch(()=>{})")
  return ctx, pg, r['user']['id'], errs

async def tap_place(pg, tiles):
  for t in tiles:
    ri = await pg.evaluate("([l])=>{const S=EQWordTiles._state;const used=new Set(S.pending.map(p=>p.ri));return S.order.find(i=>!used.has(i)&&S.v.rack[i]===l)}", [t['l']])
    await pg.locator(f'.wt-rtile[data-ri="{ri}"]').click()
    await pg.locator(f'.wt-cell[data-r="{t["r"]}"][data-c="{t["c"]}"]').click()

async def wait_my_turn(pg, moves, ms=20000):
  """รอจนกว่ามีท่าใหม่ครบ (ของเรา + บอท) และกลับมาเป็นตาเรา — ไม่ใช้สถานะเก่าก่อนคำตอบกลับ"""
  for _ in range(ms // 300):
    if await pg.evaluate("(n)=>{const v=EQWordTiles._state.v;return !!(v&&v.myTurn&&v.moves.filter(m=>m.kind!=='end').length>=n)}", moves): return True
    await pg.wait_for_timeout(300)
  return False
async def set_rack(pg, gid, letters):
  sql(f"UPDATE wt_players SET rack = '{json.dumps(letters)}' WHERE game_id = {gid} AND slot = 0")
  await pg.evaluate("()=>{EQWordTiles._state.v=null}"); await pg.evaluate(f"()=>EQWordTiles.open({gid})"); await pg.wait_for_selector('.wt-rtile', timeout=8000)

async def run(b, w, h):
  tag = f'[{w}]'
  ctx, pg, uid, errs = await login(b, w, h, 'wte%d%d' % (w, random.randint(1000, 99999)))
  # การ์ดหน้าเล่น → ล็อบบี้
  await pg.evaluate("()=>EQApp.navigateTo('play')"); await pg.wait_for_timeout(1500); await pg.evaluate(CLEAN)
  card = pg.locator('.wt-entry')
  ok(await card.count() == 1 and 'Word Tiles' in await card.inner_text(), f'{tag} การ์ด Word Tiles ในหน้าเล่น')
  await card.click(); await pg.wait_for_selector('[data-wt-bot]', timeout=10000)
  ok(await pg.locator('[data-wt-bot]').count() == 3, f'{tag} ล็อบบี้: บอท 3 ระดับ')
  rules = await pg.locator('.wt-rules').inner_text()
  ok('0/300 EXP' in rules and '★' in rules, f'{tag} กติกา + EXP วันนี้ 0/300')
  await pg.screenshot(path=f'{OUT}/wt_{w}_lobby.png')
  ok(await pg.evaluate(noflow), f'{tag} ไม่ล้นแนวนอน (ล็อบบี้)')
  # เริ่มเกมกับบอท
  await pg.locator('[data-wt-bot="normal"]').click(); await pg.wait_for_selector('.wt-board', timeout=10000)
  ok(await pg.locator('.wt-cell').count() == 121 and await pg.locator('.wt-rtile').count() == 7, f'{tag} กระดาน 121 ช่อง + ตัวในมือ 7 ตัว')
  bb = await pg.locator('.wt-board').bounding_box()
  ok(bb and bb['x'] >= 0 and bb['x'] + bb['width'] <= w + 1, f'{tag} กระดานอยู่ในจอ ({int(bb["width"])}px)')
  cell = await pg.locator('.wt-cell').first.bounding_box()
  ok(cell['width'] >= 26, f'{tag} ช่องกว้าง {cell["width"]:.0f}px')
  gid = await pg.evaluate("()=>EQWordTiles._state.v.id")
  await set_rack(pg, gid, ['s', 't', 'a', 'r', 'e', 'd', 'o'])   # มือแน่นอน (ทดสอบซ้ำได้)
  v = await pg.evaluate("()=>EQWordTiles._state.v")
  mv = gen(v['board'], v['rack'])
  await tap_place(pg, mv['placements'])
  await pg.wait_for_function("()=>{const S=EQWordTiles._state;return S.pv&&S.pv.ok}", timeout=8000)
  pv = await pg.locator('.wt-pv').inner_text()
  ok(str(mv['score']) in pv and mv['words'][0]['word'].upper() in pv, f'{tag} คะแนนตัวอย่าง: {pv.strip()!r} (คาด {mv["score"]})')
  sub = await pg.locator('[data-wt="submit"]').inner_text()
  ok(f'+{mv["score"]}' in sub, f'{tag} ปุ่มส่งแสดงคะแนน: {sub.strip()!r}')
  if w in (390, 1280): await pg.screenshot(path=f'{OUT}/wt_{w}_preview.png')
  await pg.locator('[data-wt="submit"]').click()
  ok(await wait_my_turn(pg, 2), f'{tag} ส่งคำแล้ว บอทเล่นต่อ กลับมาเป็นตาเรา')
  st = await pg.evaluate("()=>EQWordTiles._state.v")
  ok(st['players'][0]['score'] == mv['score'], f'{tag} คะแนนเรา {st["players"][0]["score"]}')
  log = await pg.locator('.wt-moves').inner_text()
  ok(mv['words'][0]['word'].upper() in log, f'{tag} บันทึกคำที่เล่น')
  botmv = [m for m in st['moves'] if m['slot'] == 1][-1]
  if botmv['kind'] == 'play':
    ok(await pg.locator('.wt-cell.is-last').count() == len(botmv['tiles']), f'{tag} ไฮไลต์ท่าล่าสุดของบอท ({len(botmv["tiles"])} ช่อง)')
  # แป้นพิมพ์: แตะช่องแรก (ตั้งทิศ) แล้วพิมพ์
  await set_rack(pg, gid, ['l', 'i', 'n', 'e', 's', 'a', 't'])
  st = await pg.evaluate("()=>EQWordTiles._state.v")
  mv2 = gen(st['board'], st['rack'])
  if mv2:
    p0 = mv2['placements'][0]; down = len(mv2['placements']) > 1 and mv2['placements'][1]['c'] == p0['c']
    await pg.locator(f'.wt-cell[data-r="{p0["r"]}"][data-c="{p0["c"]}"]').click()
    if down: await pg.locator(f'.wt-cell[data-r="{p0["r"]}"][data-c="{p0["c"]}"]').click()
    ok(await pg.locator(f'.wt-cell.is-cursor.dir-{"down" if down else "across"}').count() == 1, f'{tag} ตัวชี้ช่อง + ทิศ {"แนวตั้ง" if down else "แนวนอน"}')
    await pg.keyboard.type(''.join(p['l'] for p in mv2['placements']).upper(), delay=40)
    ok(await pg.locator('.wt-cell.is-pending').count() == len(mv2['placements']), f'{tag} พิมพ์วางได้ {len(mv2["placements"])} ตัว')
    await pg.keyboard.press('Backspace')
    ok(await pg.locator('.wt-cell.is-pending').count() == len(mv2['placements']) - 1, f'{tag} Backspace เก็บตัวล่าสุด')
    await pg.keyboard.type(mv2['placements'][-1]['l'])
    await pg.wait_for_function("()=>{const S=EQWordTiles._state;return S.pv&&S.pv.ok}", timeout=8000)
    await pg.keyboard.press('Enter')
    ok(await wait_my_turn(pg, 4), f'{tag} Enter ส่งคำ ({mv2["words"][0]["word"].upper()} +{mv2["score"]})')
  # ตัวว่าง: ใส่ตัวว่างในมือ (ทดสอบ) → แตะตัวว่าง + แตะช่อง → เลือกอักษร
  await set_rack(pg, gid, ['?', 'a', 't', 'e', 's', 'r', 'o'])
  cur = await pg.evaluate("()=>EQWordTiles._state.v")
  empty = next((r, c) for r in range(11) for c in range(11) if not cur['board'][r * 11 + c] and any(cur['board'][(r + dr) * 11 + c + dc] for dr, dc in ((0, 1), (0, -1), (1, 0), (-1, 0)) if 0 <= r + dr < 11 and 0 <= c + dc < 11))
  bi = await pg.evaluate("()=>EQWordTiles._state.v.rack.indexOf('?')")
  await pg.locator(f'.wt-rtile[data-ri="{bi}"]').click(); await pg.locator(f'.wt-cell[data-r="{empty[0]}"][data-c="{empty[1]}"]').click()
  ok(await pg.locator('.wt-picker .wt-pick').count() == 26, f'{tag} ตัวว่าง: กล่องเลือกอักษร 26 ตัว')
  if w in (390, 1280): await pg.screenshot(path=f'{OUT}/wt_{w}_blank.png')
  await pg.locator('.wt-pick[data-l="z"]').click()
  pend = pg.locator('.wt-cell.is-pending .wt-tile.is-blank')
  ok(await pend.count() == 1 and 'Z' in await pend.inner_text(), f'{tag} ตัวว่างกลายเป็น Z (สีต่างจากตัวปกติ)')
  await pg.locator('[data-wt="recall"]').click()
  ok(await pg.locator('.wt-cell.is-pending').count() == 0, f'{tag} เก็บคืน')
  # แลกตัว 2 ตัว
  await pg.locator('[data-wt="exchange"]').click()
  rt = pg.locator('.wt-rtile'); await rt.nth(1).click(); await rt.nth(2).click()
  ok('แลก 2 ตัว' in await pg.locator('[data-wt="exch-ok"]').inner_text(), f'{tag} เลือกแลก 2 ตัว')
  await pg.locator('[data-wt="exch-ok"]').click(); await pg.wait_for_timeout(800)
  ok(sql(f"SELECT kind FROM wt_moves WHERE game_id = {gid} AND slot = 0 ORDER BY id DESC LIMIT 1") == 'exchange', f'{tag} บันทึกการแลกตัว')
  ok(await wait_my_turn(pg, 6), f'{tag} บอทเล่นหลังแลก')
  # ยอมแพ้
  await pg.locator('.wt-actions [data-wt="resign"]').first.click()
  await pg.wait_for_selector('.wt-confirm', timeout=5000)
  await pg.locator('.wt-confirm [data-ok]').click(); await pg.wait_for_selector('.wt-end', timeout=8000)
  end = await pg.locator('.wt-end').inner_text()
  ok('แพ้' in end and 'ยอมแพ้' in end, f'{tag} ป้ายสรุป: {end.splitlines()[0]!r}')
  ok(await pg.locator('[data-wt-again="normal"]').count() == 1, f'{tag} ปุ่มเล่นอีกครั้ง')
  await pg.screenshot(path=f'{OUT}/wt_{w}_end.png')
  ok(await pg.evaluate(noflow), f'{tag} ไม่ล้นแนวนอน (เกม)')
  ok(not errs, f'{tag} ไม่มี JS error {errs[:2]}')
  await ctx.close()

async def run_friend(b, w, h):
  tag = f'[{w} เพื่อน]'
  bctx, bpg, bid, berr = await login(b, w, h, 'wtb%d%d' % (w, random.randint(1000, 99999)))
  cctx, cpg, cid, cerr = await login(b, w, h, 'wtc%d%d' % (w, random.randint(1000, 99999)))
  sql(f"INSERT INTO friendships (requester_id, addressee_id, status) VALUES ({bid}, {cid}, 'accepted')")
  await bpg.evaluate("()=>EQApp.navigateTo('wordtiles')"); await bpg.wait_for_selector('[data-wt="friend"]', timeout=10000)
  await cpg.evaluate("()=>EQApp.navigateTo('wordtiles')"); await cpg.wait_for_selector('[data-wt="friend"]', timeout=10000)
  await bpg.evaluate(CLEAN); await cpg.evaluate(CLEAN)
  await bpg.locator('[data-wt="friend"]').click(); await bpg.wait_for_selector('.wt-code', timeout=8000)
  code = (await bpg.locator('.wt-code').inner_text()).strip()
  ok(len(code) == 6, f'{tag} สร้างเกม รหัส {code}')
  await bpg.wait_for_selector('[data-wt-invite]', timeout=8000)
  await bpg.locator(f'[data-wt-invite="{cid}"]').click(); await bpg.wait_for_timeout(1200)
  if w in (390, 1280): await bpg.screenshot(path=f'{OUT}/wt_{w}_invite.png')
  toast = cpg.locator('#toast-container .toast', has_text='ชวนคุณเล่น Word Tiles')
  ok(await toast.count() >= 1, f'{tag} เพื่อนได้แจ้งเตือนคำชวนสด (WebSocket)')
  await toast.first.locator('.toast-action').click()
  await cpg.wait_for_selector('.wt-board', timeout=10000); await cpg.wait_for_timeout(800)
  for _ in range(20):
    if await bpg.evaluate("()=>{const v=EQWordTiles._state.v;return v&&v.status==='playing'}"): break
    await bpg.wait_for_timeout(300)
  ok(await bpg.evaluate("()=>EQWordTiles._state.v.status") == 'playing', f'{tag} ผู้สร้างเห็นเกมเริ่มทันที')
  vb = await bpg.evaluate("()=>EQWordTiles._state.v"); vc = await cpg.evaluate("()=>EQWordTiles._state.v")
  ok(vb['turnSlot'] == vc['turnSlot'] and vb['myTurn'] != vc['myTurn'], f'{tag} ตาตรงกันทั้งสองฝ่าย')
  mover, other = (bpg, cpg) if vb['myTurn'] else (cpg, bpg)
  sql(f"UPDATE wt_players SET rack = '[\"s\",\"t\",\"a\",\"r\",\"e\",\"d\",\"o\"]' WHERE game_id = {vb['id']} AND slot = {vb['turnSlot']}")
  await mover.evaluate("()=>{EQWordTiles._state.v=null}"); await mover.evaluate(f"()=>EQWordTiles.open({vb['id']})"); await mover.wait_for_selector('.wt-rtile', timeout=8000)
  mv = await mover.evaluate("()=>EQWordTiles._state.v")
  m = gen(mv['board'], mv['rack'])
  await tap_place(mover, m['placements'])
  await mover.wait_for_function("()=>{const S=EQWordTiles._state;return S.pv&&S.pv.ok}", timeout=8000)
  await mover.locator('[data-wt="submit"]').click()
  seen = False
  for _ in range(25):
    if await other.evaluate("()=>{const v=EQWordTiles._state.v;return !!(v&&v.myTurn&&v.board.some(Boolean))}"): seen = True; break
    await other.wait_for_timeout(300)
  ok(seen, f'{tag} อีกฝ่ายเห็นคำ {m["words"][0]["word"].upper()} และถึงตาทันที')
  ok(await other.locator('#toast-container .toast', has_text=m['words'][0]['word'].upper()).count() >= 1, f'{tag} แจ้งท่าของเพื่อน')
  await other.screenshot(path=f'{OUT}/wt_{w}_friend.png')
  ok(await bpg.evaluate(noflow) and await cpg.evaluate(noflow), f'{tag} ไม่ล้นแนวนอน')
  ok(not berr and not cerr, f'{tag} ไม่มี JS error {berr[:1]} {cerr[:1]}')
  await bctx.close(); await cctx.close()

async def main():
  async with async_playwright() as p:
    b = await p.chromium.launch()
    sizes = ((390, 844), (820, 1180), (1280, 800), (1920, 1080))
    only = [int(x) for x in sys.argv[2].split(',')] if len(sys.argv) > 2 else None
    for w, h in [x for x in sizes if not only or x[0] in only]:
      for fn in (run, run_friend):
        try: await fn(b, w, h)
        except Exception as e: ok(False, f'[{w}] {fn.__name__} exception {e!r}'[:300])
    await b.close()
  print('FAILS', len(FAILS))
asyncio.run(main())
