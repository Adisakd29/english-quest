"""v1.41.5 (แพตช์เดิม) ภาพเอฟเฟกต์ของตัวละคร (จุดพักใจ) ต้องมีแค่เอฟเฟกต์ — ไม่มีชิ้นส่วนตัวละครติดมา
   (บั๊กเดิม: เสื้อกล้าม/ถุงเท้าของตัวเปล่าที่ซ่อนอยู่ ถูกวาดเป็นแผ่นสีขาวในชั้นเอฟเฟกต์ ทับลายเสื้อ) · ทุกเอฟเฟกต์ × เสื้อหลายแบบ
   python3 test/e2e/avatar_fx_mask_e2e.py   (เซิร์ฟเวอร์ :3100)"""
import asyncio, random, math, base64, sys, json
from playwright.async_api import async_playwright
import os
ns={'__file__': os.path.join(os.path.dirname(os.path.abspath(__file__)), 'calm_lobby_e2e.py')}
exec(open(ns['__file__']).read().replace('asyncio.run(main())',''),ns)
B={"body":"body_warm","face":"face_smile","hair":"hair_crop","bottom":"bottom_jeans","shoes":"shoes_sneaker_white","back":"back_skateboard"}
FX=['fx_sparkles','fx_books_float','fx_aurora','fx_star_orbit','fx_snowfall','fx_lanterns','fx_lk26_krathong','fx_lk26_fireflies','fx_xc69_snow_aura','fx_xc69_magic']
OUT=[dict(B,top=t,effect=f) for f in FX for t in ('top_xc69_tee_cat','top_hawaiian_shirt','top_tank_summer','top_hoodie_gray')]+[dict(B,top='top_tee_blue',outerwear='outer_cardigan',effect='fx_snowfall')]; ANG=[0,1,2,3,4]
async def m():
    async with async_playwright() as p:
        b=await p.chromium.launch(args=ns['ARGS'])
        A,uid,errs=await ns['login'](b,390,'sd%d'%random.randint(1,9999999),touch=True)
        await A.wait_for_timeout(1500)
        res=await A.evaluate("""async ([outs,angs])=>{const api=window.EQApp?EQApp.api:null;
          const r=await fetch('/api/avatar/catalog',{headers:{Authorization:'Bearer '+localStorage.getItem('eq_token')}}).then(r=>r.json()).catch(e=>({err:String(e)}));
          const byId=Object.fromEntries((r.items||[]).map(x=>[x.id,x]));
          const host=document.createElement('div');host.style.cssText='position:fixed;left:0;top:0;width:220px;height:220px';document.body.appendChild(host);
          const v=EQAvatar3D.mount(host,{byId,outfit:{},controls:false});const t0=Date.now();while(!v.isReady()&&Date.now()-t0<25000)await new Promise(r=>setTimeout(r,80));
          const out=[];const T=await EQAvatar3D.lib();const TT=T.THREE||T;const L=new Set();TT.Mesh.prototype.onBeforeRender=function(r,s,c,g,m){if(window.__log&&m&&m.colorWrite!==false)L.add(this.name+'|'+(m.name||m.type)+'|'+(this.parent&&this.parent.name))};window.__log=1;const R={};for(const o of outs){await v.setOutfit(o,{});await new Promise(r=>setTimeout(r,300));L.clear();window.__log=1;v.snapshotFx(168,0.3,2,3,{aura:false});v.snapshotFx(168,0.3,1,0,{aura:'only'});window.__log=0;R[o.effect+'|'+o.top+'|'+(o.outerwear||'')]=[...L].filter(x=>!/^FX_|fx-|^[|]MeshBasicMaterial/.test(x));}return {n:0,out:[],L:R};
          return {n:Object.keys(byId).length,out};}""",[OUT,ANG])
        L=res.get('L') or {}
        bad={k:v for k,v in L.items() if v}
        print(f"{len(L)-len(bad)}/{len(L)} ผ่าน (ชั้นเอฟเฟกต์ไม่มีชิ้นส่วนตัวละคร)")
        for k,v in bad.items(): print('FAIL',k,v)
        return
        from PIL import Image; import io
        ims=[Image.open(io.BytesIO(base64.b64decode(u.split(',')[1]))).convert('RGBA').resize((224,224)) for u in res['out'] if u]
        c=len(ANG); o=Image.new('RGBA',(224*c,224*(len(ims)//c)),'#88a')
        for i,im in enumerate(ims): o.paste(im,((i%c)*224,(i//c)*224),im)
        o.save('/home/claude/work/fx.png')
asyncio.run(m())
