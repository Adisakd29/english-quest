#!/usr/bin/env node
/*
  v1.35.1 สร้าง "แบบตรวจข้อฝึก Q-R แบบไม่เห็นเฉลย" (ไฟล์ HTML เดียว) สำหรับให้คน (เจ้าของ/ครู) ตรวจก่อนเปิดให้ผู้เล่น
  - ทำทีละข้อ: เลือกคำตอบก่อน → ล็อก → จึงเห็นเฉลยและคำอธิบาย → ติ๊กว่า "ข้อนี้มีปัญหา" ได้พร้อมหมายเหตุ
  - จบแล้วกด "คัดลอกผลตรวจ" / "ดาวน์โหลดผลตรวจ" → ได้ JSON ไปใช้กับ apply-review.js
  - ไม่เก็บข้อมูลไว้ที่ไหน (อยู่ในหน้าเว็บจนปิดหน้า) · ไม่ส่งข้อมูลออกนอกเครื่อง
  รัน: node scripts/tcas/qrdrill/build-review-sheet.js  → scripts/tcas/qrdrill/review-sheet.html
*/
const fs = require('fs');
const path = require('path');

// v1.35.1 ข้อฝึก Q-R แยก 2 สนาม: TGAT1 (qrtgat) และ A-Level (qralevel)
const DATA = path.join(__dirname, '..', '..', '..', 'data', 'tcas');
const EXAM_TH = { qrtgat: 'TGAT1', qralevel: 'A-Level' };
const sets = Object.keys(EXAM_TH).flatMap((e) => fs.readdirSync(path.join(DATA, e)).filter((f) => /^QR-S\d+\.json$/.test(f))
  .sort((a, b) => parseInt(a.slice(4), 10) - parseInt(b.slice(4), 10)).map((f) => JSON.parse(fs.readFileSync(path.join(DATA, e, f), 'utf8'))));
const LV = { 1: 'มาตรฐาน', 2: 'ท้าทาย', 3: 'เข้มข้น' };
const data = sets.map((s) => ({
  setId: s.setId, title: `${EXAM_TH[s.exam]} · ${s.title}`, level: LV[s.level] || s.level,
  items: s.sections[0].groups.map((g) => ({ id: g.items[0].id, q: g.dialogue[0].text, options: g.items[0].options, answer: g.items[0].answer, ex: g.items[0].explanationTh })),
}));
// ฝังข้อมูลเป็น JSON ที่ escape "<" แล้ว (กันปิด script tag)
const json = JSON.stringify(data).replace(/</g, '\\u003c');

const html = `<!DOCTYPE html>
<html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>แบบตรวจข้อฝึก Q-R (ไม่เห็นเฉลย)</title>
<style>
:root{--bg:#f6f4ef;--card:#fff;--ink:#1f2330;--mut:#636a7d;--line:#e3e0d8;--acc:#9a2d5b;--ok:#137a4b;--bad:#b3261e;--warn:#8a5a00}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 system-ui,-apple-system,"Sarabun","Noto Sans Thai",sans-serif}
main{max-width:760px;margin:0 auto;padding:20px 16px 80px}
h1{font-size:1.45rem;margin:.2em 0}.sub{color:var(--mut);margin:0 0 14px}
.box{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px;margin:12px 0}
label.f{display:grid;gap:4px;font-weight:600}input[type=text],textarea{font:inherit;padding:10px 12px;border:1px solid var(--line);border-radius:10px;min-height:44px;width:100%}
.prog{position:sticky;top:0;z-index:2;background:var(--bg);padding:8px 0;display:flex;gap:12px;align-items:center;flex-wrap:wrap}
.bar{flex:1;min-width:140px;height:8px;background:#e7e3da;border-radius:99px;overflow:hidden}.bar i{display:block;height:100%;background:var(--acc);width:0}
.stat{font-size:.9rem;color:var(--mut)}
h2{font-size:1.05rem;margin:26px 0 6px}h2 small{color:var(--mut);font-weight:500}
.q{border:1px solid var(--line);background:var(--card);border-radius:14px;padding:14px;margin:10px 0}
.q .no{display:inline-block;font-size:.78rem;font-weight:700;color:var(--acc);background:#f6e6ee;border-radius:99px;padding:1px 10px}
.qt{margin:8px 0 10px}.qt b{color:var(--acc)}
.opts{display:grid;gap:8px}.opt{display:flex;gap:10px;align-items:center;text-align:left;font:inherit;color:var(--ink);background:#fff;border:1px solid var(--line);border-radius:12px;padding:10px 12px;min-height:44px;cursor:pointer}
.opt:hover:not(:disabled){border-color:var(--acc)}.opt:focus-visible{outline:3px solid #ffb020;outline-offset:2px}
.opt .L{flex:none;width:28px;height:28px;border-radius:50%;display:grid;place-items:center;background:#f1eee7;font-weight:700}
.opt:disabled{cursor:default}.opt.mine{border-color:#4d5bd6;box-shadow:0 0 0 2px #4d5bd633}.opt.key{background:#e8f6ee;border-color:var(--ok)}.opt.mine.wrong{background:#fbeaea;border-color:var(--bad)}
.after{margin-top:10px;display:none}.after.on{display:block}
.verdict{font-weight:700}.verdict.ok{color:var(--ok)}.verdict.bad{color:var(--bad)}
.ex{background:#faf8f3;border-left:3px solid var(--acc);padding:8px 10px;border-radius:6px;margin:6px 0}
.flag{display:flex;gap:8px;align-items:center;margin-top:8px;font-weight:600;color:var(--warn)}.flag input{width:20px;height:20px}
.note{margin-top:6px;display:none}.note.on{display:block}
.btns{display:flex;gap:10px;flex-wrap:wrap}button.b{font:inherit;font-weight:700;border:0;border-radius:12px;padding:0 18px;min-height:44px;cursor:pointer;background:var(--acc);color:#fff}button.b.s{background:#e9e5dc;color:var(--ink)}
button.b:disabled{opacity:.5;cursor:not-allowed}
pre{white-space:pre-wrap;word-break:break-all;background:#1f2330;color:#e8e8f0;border-radius:10px;padding:12px;font-size:.78rem;max-height:240px;overflow:auto}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
</style></head><body><main>
<h1>แบบตรวจข้อฝึก Q-R (ไม่เห็นเฉลย)</h1>
<p class="sub">${sets.length} ชุด · ${data.reduce((a, s) => a + s.items.length, 0)} ข้อ · เลือกคำตอบก่อน แล้วระบบจะแสดงเฉลยกับคำอธิบาย — ถ้าข้อไหนมีคำตอบได้มากกว่า 1 ข้อ ภาษาไม่เป็นธรรมชาติ หรือคำอธิบายผิด ให้ติ๊ก "ข้อนี้มีปัญหา" แล้วเขียนหมายเหตุ</p>
<div class="box"><label class="f">ชื่อผู้ตรวจ (จำเป็น)<input type="text" id="who" maxlength="60" autocomplete="name"></label>
<p class="stat">หน้านี้ไม่บันทึกข้อมูลไว้ที่ไหน — ทำให้จบแล้วกดคัดลอกหรือดาวน์โหลดผลก่อนปิดหน้า</p></div>
<div class="prog" role="status" aria-live="polite"><div class="bar" aria-hidden="true"><i id="bar"></i></div><span class="stat" id="stat"></span></div>
<div id="sets"></div>
<div class="box"><h2 style="margin-top:0">ส่งผลตรวจ</h2><p class="stat" id="sum"></p>
<div class="btns"><button class="b" id="copy" type="button" disabled>คัดลอกผลตรวจ</button><button class="b s" id="dl" type="button" disabled>ดาวน์โหลดผลตรวจ (.json)</button></div>
<pre id="out" hidden></pre></div>
</main>
<script>
const DATA = ${json};
const L = ['A','B','C','D','E'];
const R = {};
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const total = DATA.reduce((a, s) => a + s.items.length, 0);
document.getElementById('sets').innerHTML = DATA.map((s) => '<h2>' + esc(s.setId) + ' · ' + esc(s.title) + ' <small>(' + esc(s.level) + ')</small></h2>'
  + s.items.map((it, i) => '<section class="q" data-id="' + esc(it.id) + '" aria-label="ข้อ ' + (i + 1) + ' ชุด ' + esc(s.setId) + '"><span class="no">ข้อ ' + (i + 1) + '</span>'
  + '<p class="qt" lang="en"><b>Q:</b> ' + esc(it.q) + '<br><b>R:</b> ______</p><div class="opts">'
  + it.options.map((o, k) => '<button type="button" class="opt" data-k="' + k + '"><span class="L">' + L[k] + '</span><span lang="en">' + esc(o) + '</span></button>').join('')
  + '</div><div class="after"><p class="verdict"></p><div class="ex"></div>'
  + '<label class="flag"><input type="checkbox" class="fl"> ข้อนี้มีปัญหา</label><label class="note"><span class="sr">หมายเหตุ</span><textarea rows="2" placeholder="อธิบายปัญหา เช่น ตัวเลือก C ก็ตอบได้ / ภาษาไม่เป็นธรรมชาติ"></textarea></label></div></section>').join('')).join('');
const find = (id) => { for (const s of DATA) for (const it of s.items) if (it.id === id) return it; return null; };
function update() {
  const done = Object.keys(R).length; const match = Object.values(R).filter((r) => r.match).length; const fl = Object.values(R).filter((r) => r.flag).length;
  document.getElementById('bar').style.width = (done / total * 100) + '%';
  document.getElementById('stat').textContent = 'ตรวจแล้ว ' + done + '/' + total + ' · ตรงเฉลย ' + match + ' · มีปัญหา ' + fl;
  const who = document.getElementById('who').value.trim();
  const ready = done === total && who.length > 1;
  document.getElementById('copy').disabled = !ready; document.getElementById('dl').disabled = !ready;
  document.getElementById('sum').textContent = done < total ? 'ยังเหลือ ' + (total - done) + ' ข้อ' : (who.length > 1 ? 'ครบแล้ว — ตรงเฉลย ' + match + '/' + total + ' · มีปัญหา ' + fl + ' ข้อ' : 'ใส่ชื่อผู้ตรวจด้านบนก่อนส่งผล');
}
document.getElementById('sets').addEventListener('click', (e) => {
  const b = e.target.closest('.opt'); if (!b || b.disabled) return;
  const sec = b.closest('.q'); const id = sec.dataset.id; const it = find(id); const k = Number(b.dataset.k);
  R[id] = { choice: k, match: k === it.answer, flag: false, note: '' };
  sec.querySelectorAll('.opt').forEach((o) => { o.disabled = true; const kk = Number(o.dataset.k); if (kk === k) o.classList.add('mine'); if (kk === it.answer) o.classList.add('key'); if (kk === k && k !== it.answer) o.classList.add('wrong'); });
  const a = sec.querySelector('.after'); a.classList.add('on');
  const v = a.querySelector('.verdict'); v.className = 'verdict ' + (R[id].match ? 'ok' : 'bad');
  v.textContent = R[id].match ? 'ตรงกับเฉลย (' + L[it.answer] + ')' : 'ไม่ตรงกับเฉลย — คุณตอบ ' + L[k] + ' · เฉลยคือ ' + L[it.answer] + ' (ถ้าคิดว่าคำตอบของคุณก็ถูก ให้ติ๊ก "ข้อนี้มีปัญหา")';
  a.querySelector('.ex').textContent = it.ex;
  if (!R[id].match) { a.querySelector('.fl').checked = true; R[id].flag = true; a.querySelector('.note').classList.add('on'); }
  update(); v.setAttribute('tabindex', '-1'); v.focus();
});
document.getElementById('sets').addEventListener('change', (e) => {
  if (!e.target.classList.contains('fl')) return; const sec = e.target.closest('.q'); const r = R[sec.dataset.id]; if (!r) return;
  r.flag = e.target.checked; sec.querySelector('.note').classList.toggle('on', r.flag); update();
});
document.getElementById('sets').addEventListener('input', (e) => { if (e.target.tagName !== 'TEXTAREA') return; const r = R[e.target.closest('.q').dataset.id]; if (r) r.note = e.target.value.slice(0, 500); });
document.getElementById('who').addEventListener('input', update);
function result() {
  return JSON.stringify({ kind: 'eq-qrdrill-review', version: 1, reviewer: document.getElementById('who').value.trim(), human: true, blind: true,
    date: new Date().toISOString(), items: R }, null, 1);
}
document.getElementById('copy').addEventListener('click', async () => {
  const t = result(); const out = document.getElementById('out'); out.hidden = false; out.textContent = t;
  try { await navigator.clipboard.writeText(t); document.getElementById('sum').textContent = 'คัดลอกแล้ว — วางลงไฟล์ review.json แล้วรัน apply-review.js'; }
  catch (_) { document.getElementById('sum').textContent = 'คัดลอกอัตโนมัติไม่ได้ — เลือกข้อความในกรอบด้านล่างแล้วคัดลอกเอง'; }
});
document.getElementById('dl').addEventListener('click', () => {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([result()], { type: 'application/json' }));
  a.download = 'qrdrill-review.json'; document.body.appendChild(a); a.click(); a.remove();
});
update();
</script></body></html>
`;
const out = path.join(__dirname, 'review-sheet.html');
fs.writeFileSync(out, html);
console.log('เขียน', path.relative(process.cwd(), out), '·', data.reduce((a, s) => a + s.items.length, 0), 'ข้อ');
