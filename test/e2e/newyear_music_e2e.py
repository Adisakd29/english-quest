"""v1.43.0 เพลงปีใหม่ — ช่วงเทศกาลปีใหม่ (ฤดูกาลจากเซิร์ฟเวอร์) เล่นเพลงปีใหม่แทนเพลงลอยกระทง/คริสต์มาส
   หน้าแรก = เพลงปีใหม่ที่เลือก · หน้าแบบฝึก = ny_study · เครื่องเล่นมุมจอแสดงรายชื่อเพลงปีใหม่ 3 เพลง · เปลี่ยนเพลงได้และจำค่า · มีเสียงจริง (ระดับสัญญาณ > 0)
   อัดตัวอย่างเพลงละ 12 วินาที (ไฟล์ .webm) ไว้ฟังตรวจ: NY_SHOTS=<dir>"""
import asyncio, os, random, base64
from playwright.async_api import async_playwright
HERE = os.path.dirname(os.path.abspath(__file__))
ns = {'__file__': os.path.join(HERE, 'calm_lobby_e2e.py')}
_src = open(ns['__file__']).read(); exec(_src[:_src.index('async def main(')], ns)
OUT = os.environ.get('NY_SHOTS', '/tmp')
REC = os.environ.get('NY_REC', '')

async def main():
    ok, fails = 0, []
    def chk(c, m):
        nonlocal ok
        if c: ok += 1
        else: fails.append(m)
    async with async_playwright() as p:
        b = await p.chromium.launch(args=ns['ARGS'] + ['--autoplay-policy=no-user-gesture-required'])
        A, uid, errs = await ns['login'](b, 1280, 'mu%d' % random.randint(1, 9999999))
        await A.wait_for_timeout(2500)
        await A.evaluate("()=>{location.hash='#/home'}"); await A.wait_for_timeout(1500)
        await A.mouse.click(640, 400); await A.wait_for_timeout(2500)
        st = await A.evaluate("()=>({season:window.EQSeason&&EQSeason.key,music:EQSeason.flags&&EQSeason.flags.music,track:EQAudio._track(),home:EQAudio._appMusicFor('screen-home'),study:EQAudio._appMusicFor('screen-game'),calm:EQAudio._appMusicFor('screen-calm')})")
        print(st)
        chk(st['season'] == 'newyear' and st['music'] is True, f'ฤดูกาล/สวิตช์เพลง {st}')
        chk(st['home'] in ('ny_auld', 'ny_countdown', 'ny_lantern') and st['calm'] == st['home'], f'หน้าแรก/จุดพักใจไม่ใช่เพลงปีใหม่ {st}')
        chk(st['study'] == 'ny_study', f'หน้าแบบฝึกไม่ใช่เวอร์ชันเบา {st}')
        chk(st['track'] and st['track'].startswith('ny_'), f'เพลงที่เล่นอยู่ไม่ใช่เพลงปีใหม่ {st}')
        await A.wait_for_timeout(1500)
        await A.evaluate("()=>EQAudio._level()"); await A.wait_for_timeout(600)   # ครั้งแรกเพิ่งต่อตัววัด
        lv = await A.evaluate("()=>EQAudio._level()")
        chk(lv > 0.0005, f'ไม่มีเสียงออก ({lv})')
        await A.click('#xm-player .xm-pl-main'); await A.wait_for_timeout(400)
        names = await A.evaluate("()=>[...document.querySelectorAll('#xm-player [data-xp-track]')].map(b=>b.dataset.xpTrack)")
        chk(names == ['ny_auld', 'ny_countdown', 'ny_lantern'], f'รายชื่อเพลงในเครื่องเล่น {names}')
        txt = await A.evaluate("()=>document.querySelector('#xm-player').innerText")
        chk('ปีใหม่' in txt or 'Auld Lang Syne' in txt, f'ข้อความเครื่องเล่น {txt[:120]!r}')
        await A.screenshot(path=f'{OUT}/ny_music_player_1280.png')
        for tid in ['ny_countdown', 'ny_lantern', 'ny_auld']:
            await A.click(f'#xm-player [data-xp-track="{tid}"]'); await A.wait_for_timeout(2500)
            cur = await A.evaluate("()=>EQAudio._track()"); l2 = await A.evaluate("()=>EQAudio._level()")
            chk(cur == tid and l2 > 0.0005, f'เปลี่ยนเป็น {tid} ไม่ได้/ไม่มีเสียง ({cur}, {l2})')
            if REC:
                data = await A.evaluate("""async()=>{const st=EQAudio._tap();const r=new MediaRecorder(st,{mimeType:'audio/webm'});const ch=[];r.ondataavailable=e=>ch.push(e.data);r.start();await new Promise(z=>setTimeout(z,12000));r.stop();await new Promise(z=>r.onstop=z);const bl=new Blob(ch,{type:'audio/webm'});const buf=await bl.arrayBuffer();let s='';const u=new Uint8Array(buf);for(let i=0;i<u.length;i+=1)s+=String.fromCharCode(u[i]);return btoa(s)}""")
                open(os.path.join(REC, f'{tid}.webm'), 'wb').write(base64.b64decode(data))
        saved = await A.evaluate("()=>EQAudio.getSettings().nyTrack")
        chk(saved == 'ny_auld', f'ไม่จำเพลงที่เลือก {saved}')
        chk(not errs, f'JS error {errs[:2]}')
        await b.close()
    print(f'{ok}/{ok + len(fails)} ผ่าน')
    for f in fails: print('FAIL', f)
asyncio.run(main())
