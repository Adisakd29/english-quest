/*
  v1.34.0 IPA Quest — Content Audit (หน้า "ผู้ดูแล" → IPA Quest) · API /api/admin/ipa-quest (requireAdmin + audit log)
  อนุมัติเนื้อหาต่อด่าน/ต่อบท (ผูก hash) · ดูตัวอย่างข้อพร้อมเฉลย · รายงานข้อผิด · ปิดข้อ · ตรวจคำออกเสียงหลายแบบ · ฟัง/อนุมัติเสียงเดี่ยว · ตั้งค่า EXP/เพดาน/ผู้ให้บริการ
  ข้อความทุกชิ้นผ่าน esc()
*/
(function () {
  'use strict';
  const app = () => window.EQApp;
  const api = (p, o) => app().api(`/admin/ipa-quest${p}`, o);
  const esc = (x) => String(x === null || x === undefined ? '' : x).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const dt = (d) => (d ? new Date(d).toLocaleString('th-TH', { dateStyle: 'short', timeStyle: 'short' }) : '—');
  const EXP_TH = { learn: 'เรียนเสียงใหม่', correctFirst: 'ตอบถูกครั้งแรก', pronPass: 'ผ่านการประเมินออกเสียง', levelPass: 'ผ่านด่าน', perfect: 'Perfect', chapter: 'ผ่านบท', daily: 'Daily', weekly: 'Weekly', master: 'ผ่านครบทุกด่าน' };
  let root = null; let d = null; let tab = 'levels';

  async function load() {
    root = document.getElementById('admin-ipaq-root'); if (!root) return;
    root.innerHTML = '<p class="admin-row-src">กำลังโหลด…</p>';
    try { d = await api(''); render(); } catch (e) { root.innerHTML = `<p class="form-error">${esc(e.message)}</p>`; }
  }
  const TABS = [['levels', 'อนุมัติเนื้อหา'], ['flags', 'รายงาน/ข้อที่ปิด'], ['words', 'คำออกเสียงหลายแบบ'], ['audio', 'เสียงเดี่ยว'], ['config', 'ตั้งค่า']];
  function render() {
    const v = d.validator;
    root.innerHTML = `<p class="admin-row-src">${d.review.requireApproval ? 'โหมด: ต้องอนุมัติก่อนเผยแพร่' : 'โหมด: เผยแพร่ทันที (ไม่ต้องรออนุมัติ — ใช้ "ปิดข้อ" เมื่อพบปัญหา)'} · เผยแพร่อยู่ ${d.counts.live}/${d.counts.levels} · ผู้ดูแลอนุมัติแล้ว ${d.counts.approved}/${d.counts.levels} ด่าน${d.counts.stale ? ` · <b>${d.counts.stale} ด่านเนื้อหาเปลี่ยนหลังอนุมัติ (ต้องอนุมัติใหม่)</b>` : ''}
      ${v ? ` · ตัวตรวจหลักสูตร ${esc(dt(v.generatedAt))}: ปัญหา ${v.problems} รายการ · ข้อที่สร้างได้ (us/gb) ${v.distinctQuestions.us}/${v.distinctQuestions.gb}` : ''}</p>
      <div class="iqa-tabs" role="tablist">${TABS.map(([k, n]) => `<button type="button" role="tab" aria-selected="${tab === k}" class="btn ${tab === k ? 'btn-primary' : 'btn-secondary'} btn-sm" data-iqa-tab="${k}">${n}${k === 'flags' && d.flags.length ? ` (${d.flags.length})` : ''}</button>`).join(' ')}</div>
      <div class="iqa-body">${({ levels, flags, words, audio, config })[tab]()}</div>`;
  }
  function levels() {
    return d.chapters.map((ch) => {
      const ls = d.levels.filter((l) => l.ch === ch.n); const ok = ls.filter((l) => l.approved).length;
      return `<details class="iqa-ch"><summary><b>บท ${ch.n} · <span lang="en">${esc(ch.title)}</span></b> — อนุมัติ ${ok}/${ls.length}</summary>
        <p><button type="button" class="btn btn-primary btn-sm" data-iqa-approve="${ls.map((l) => l.id).join(',')}" data-on="1">อนุมัติทั้งบท</button>
          <button type="button" class="btn btn-secondary btn-sm" data-iqa-approve="${ls.map((l) => l.id).join(',')}" data-on="0">ยกเลิกทั้งบท</button></p>
        <ul class="iqa-list">${ls.map((l) => `<li><span><b>${esc(l.id)}</b> <span lang="en">${esc(l.title)}</span> · ${esc(l.titleTh)} <small>[${l.accents.join('/')}] #${esc(l.hash)}</small>
          ${l.live ? ' · เผยแพร่อยู่' : ' · ยังไม่เผยแพร่'}${l.approved ? ' · ✓ อนุมัติแล้ว' : l.stale ? ' · เนื้อหาเปลี่ยนหลังอนุมัติ' : ' · ยังไม่ได้กดอนุมัติ'}</span>
          <span><button type="button" class="btn btn-secondary btn-sm" data-iqa-preview="${esc(l.id)}" data-accent="${l.accents[0]}">ดูตัวอย่าง</button>
          ${l.accents.length > 1 ? `<button type="button" class="btn btn-secondary btn-sm" data-iqa-preview="${esc(l.id)}" data-accent="gb">ตัวอย่าง gb</button>` : ''}
          <button type="button" class="btn ${l.approved ? 'btn-secondary' : 'btn-primary'} btn-sm" data-iqa-approve="${esc(l.id)}" data-on="${l.approved ? 0 : 1}">${l.approved ? 'ยกเลิก' : 'อนุมัติ'}</button></span>
          <div class="iqa-preview" id="iqa-pv-${esc(l.id)}"></div></li>`).join('')}</ul></details>`;
    }).join('');
  }
  function qLine(q) {
    const right = q.options ? (q.options.find((o) => o.key === q.answer) || {}).text : (q.answerSeq || [])[0];
    return `<li><small>${esc(q.type)} · ${esc(q.key)}</small><br>${esc(q.prompt)} ${q.word ? `<b lang="en">${esc(q.word)}</b>` : ''} ${esc(q.symbol || '')} ${q.ipa ? esc(q.ipa) : ''} ${q.sentence ? `“${esc(q.sentence)}”` : ''}
      ${q.options ? `<br>ตัวเลือก: ${q.options.map((o) => (o.key === q.answer ? `<b>[${esc(o.text)}]</b>` : esc(o.text))).join(' · ')}` : `<br>เฉลย: <b>${esc(right)}</b>`}
      <br><small>${esc(q.explain || '')}</small> <button type="button" class="btn btn-secondary btn-sm" data-iqa-q="${esc(q.key)}" data-off="1">ปิดข้อนี้</button></li>`;
  }
  async function preview(id, accent) {
    const box = document.getElementById(`iqa-pv-${id}`); if (!box) return;
    box.innerHTML = 'กำลังโหลด…';
    try {
      const p = await api(`/level/${encodeURIComponent(id)}?accent=${accent}`);
      const a = p.authored;
      box.innerHTML = `<div class="iqa-pv"><p><b>สำเนียง ${esc(p.accent)}</b> · เนื้อหาที่เขียนเอง (ต้องตรวจ):</p>
        ${a.cards ? `<ol>${a.cards.map((c) => `<li><b>${esc(c.h)}</b> — ${esc(c.t)}${c.ex ? ` <i>${esc(c.ex)}</i>` : ''}</li>`).join('')}</ol>` : ''}
        ${p.content.sound ? `<p>เสียง /${esc(p.content.sound.sym)}/ · ${esc(p.content.sound.nameTh)}<br>วิธีออกเสียง: ${esc(p.content.sound.howTh)}<br>มักพลาด: ${esc(p.content.sound.mistakeTh)}<br>เคล็ดลับ: ${esc(p.content.sound.tipTh)}<br>ฐานกรณ์: ${(p.content.sound.articulation || []).map((x) => esc(x.th)).join(' · ')}${p.content.sound.accentNote ? `<br>สำเนียง: ${esc(p.content.sound.accentNote)}` : ''}</p>` : ''}
        ${(p.content.contrast || []).map((s) => `<p>/${esc(s.sym)}/ ${esc(s.nameTh)} — ${esc(s.howTh)}</p>`).join('')}
        ${a.bank ? `<p>คลังข้อเขียน ${a.bank.length} ข้อ</p><ol>${a.bank.map((it) => `<li>${esc(it.q)} → <b>${esc(it.a)}</b> <small>(ลวง: ${it.d.map(esc).join(' / ')}) · ${esc(it.x)}</small></li>`).join('')}</ol>` : ''}
        ${a.hetero ? `<p>คำพ้องรูป: ${a.hetero[p.accent].map((h) => `${esc(h.word)} (${h.senses.map((x) => `${esc(x.ctxTh)} ${esc(x.ipa)}`).join(', ')})`).join(' · ')}</p>` : ''}
        <p><b>ตัวอย่างข้อที่ระบบสร้าง</b> (สุ่มใหม่ทุกครั้ง · Practice ${p.practice.length} · Quiz ${p.quiz.length} · Speak ${p.speak.length})</p><ol class="iqa-qs">${p.quiz.map(qLine).join('')}</ol></div>`;
    } catch (e) { box.innerHTML = `<p class="form-error">${esc(e.message)}</p>`; }
  }
  function flags() {
    return `<h4>รายงานจากผู้เล่น (ยังไม่จัดการ)</h4>${d.flags.length ? `<ul class="iqa-list">${d.flags.map((f) => `<li><span><b>${esc(f.question_key)}</b> · ${esc(f.reason)} ${f.note ? `· “${esc(f.note)}”` : ''} <small>${esc(f.username)} · ${esc(dt(f.created_at))}</small></span>
      <span><button type="button" class="btn btn-secondary btn-sm" data-iqa-flag="${f.id}" data-disable="0">ปิดรายงาน</button> <button type="button" class="btn btn-primary btn-sm" data-iqa-flag="${f.id}" data-disable="1">ปิดรายงาน + ปิดข้อนี้</button></span></li>`).join('')}</ul>` : '<p>ไม่มี</p>'}
      <h4>ข้อที่ตอบผิดบ่อยที่สุด (≥ 5 ครั้ง)</h4><ul class="iqa-list">${d.worst.map((q) => `<li><span>${esc(q.question_key)} · ผิด ${q.wrong}/${q.seen} · รายงาน ${q.flags}</span><span><button type="button" class="btn btn-secondary btn-sm" data-iqa-q="${esc(q.question_key)}" data-off="${q.disabled ? 0 : 1}">${q.disabled ? 'เปิดข้อ' : 'ปิดข้อ'}</button></span></li>`).join('') || '<li>ยังไม่มีข้อมูล</li>'}</ul>
      <h4>ข้อที่ปิดอยู่ (${d.disabled.length})</h4><ul class="iqa-list">${d.disabled.map((q) => `<li><span>${esc(q.question_key)} <small>${esc(dt(q.disabled_at))}</small></span><span><button type="button" class="btn btn-secondary btn-sm" data-iqa-q="${esc(q.question_key)}" data-off="0">เปิดกลับ</button></span></li>`).join('') || '<li>ไม่มี</li>'}</ul>`;
  }
  function words() {
    const st = (r) => (r ? (r.status === 'ok' ? '✓ ใช้ได้' : '✗ ห้ามใช้') : 'ยังไม่ตรวจ');
    return `<p class="admin-row-src">คำเหล่านี้มีตำแหน่งเน้น/การออกเสียงหลายแบบหรือเป็นคำพ้องรูป → ระบบไม่ใช้สร้างข้อสอบอัตโนมัติจนกว่าผู้ดูแลกด "ใช้ได้" (สำหรับคำพ้องรูป "ห้ามใช้" = ตัดออกจากด่านคำนาม–กริยา)</p>
      <ul class="iqa-list">${d.words.map((w) => `<li><span><b lang="en">${esc(w.word)}</b> · ${w.reasons.map(esc).join(', ')} · us ${esc(w.us || '—')} · gb ${esc(w.gb || '—')}
        ${w.hetero ? `<br><small>${w.hetero.map((h) => `${esc(h.ctx)} ${esc(h.us)}`).join(' · ')}</small>` : ''}</span>
        <span>${['us', 'gb'].map((a) => `${a}: ${st(w.review[a])} <button type="button" class="btn btn-secondary btn-sm" data-iqa-word="${esc(w.word)}" data-accent="${a}" data-status="ok">ใช้ได้</button><button type="button" class="btn btn-secondary btn-sm" data-iqa-word="${esc(w.word)}" data-accent="${a}" data-status="reject">ห้ามใช้</button>${w.review[a] ? `<button type="button" class="btn btn-secondary btn-sm" data-iqa-word="${esc(w.word)}" data-accent="${a}" data-status="clear">ล้าง</button>` : ''}`).join('<br>')}</span></li>`).join('')}</ul>`;
  }
  function audio() {
    return `<p class="admin-row-src">ไฟล์สร้างด้วย eSpeak NG จากรหัสหน่วยเสียง (scripts/ipa-quest/audio.js) · ไฟล์ที่ผ่านการตรวจย้อนหน่วยเสียงเปิดใช้อัตโนมัติ · ฟังแล้วกด "ปิดใช้" หากเสียงไม่ดี (ผูกกับ hash ไฟล์) · เสียงกัก p b t d k g tʃ dʒ ออกเป็น "พยัญชนะ + ə สั้น"</p>
      ${['us', 'gb'].map((a) => `<h4>${a === 'us' ? 'อเมริกัน' : 'บริติช'}</h4><ul class="iqa-audio">${d.audio[a].map((x) => `<li><b lang="en-fonipa">/${esc(x.sym)}/</b> <small>${esc(x.id)} · ${esc(x.status)}${x.auto ? ' (อัตโนมัติ: ผ่านการตรวจย้อนหน่วยเสียง)' : ''}</small>
        ${x.file ? `<audio controls preload="none" src="/audio/ipa/${a}/${encodeURIComponent(x.id)}.mp3"></audio>
        <button type="button" class="btn btn-${x.status === 'approved' ? 'secondary' : 'primary'} btn-sm" data-iqa-audio="${esc(x.id)}" data-accent="${a}" data-status="${x.status === 'approved' ? 'disabled' : 'approved'}">${x.status === 'approved' ? 'ปิดใช้' : 'อนุมัติ'}</button>` : ' ไม่มีไฟล์'}</li>`).join('')}</ul>`).join('')}`;
  }
  function config() {
    const c = d.config; const s = d.assessStatus;
    return `<form id="iqa-config" class="admin-xmas-form"><fieldset><legend>การเผยแพร่เนื้อหา</legend>
      <label class="admin-xmas-flag"><input type="checkbox" name="requireApproval" ${c.review.requireApproval ? 'checked' : ''}> ต้องให้ผู้ดูแลกดอนุมัติแต่ละด่านก่อนผู้เล่นเห็น</label>
      <label class="admin-xmas-flag"><input type="checkbox" name="audioAuto" ${c.review.audioAuto ? 'checked' : ''}> ใช้ไฟล์เสียงเดี่ยวที่ผ่านการตรวจย้อนหน่วยเสียงได้ทันที (ไม่ต้องกดอนุมัติทีละไฟล์)</label></fieldset>
      <fieldset><legend>EXP (0–1000)</legend><div class="admin-xmas-dates">${Object.keys(c.defaults).map((k) => `<label>${esc(EXP_TH[k] || k)} <small>(ค่าเริ่มต้น ${c.defaults[k]})</small><input type="number" min="0" max="1000" name="exp:${k}" value="${c.exp[k]}"></label>`).join('')}</div>
      <label>เพดาน EXP รายวัน (ตอบถูกครั้งแรก + เรียนเสียงใหม่ + ผ่านการประเมินออกเสียง)<input type="number" min="0" max="5000" name="dailyCap" value="${c.dailyCap}"></label></fieldset>
      <fieldset><legend>ประเมินการออกเสียง</legend><p class="admin-row-src">ใช้งานอยู่: <b>${esc(s.provider)}</b> · คีย์ Azure บนเซิร์ฟเวอร์: ${s.azureKeyPresent ? 'มี' : 'ไม่มี (ตั้ง AZURE_SPEECH_KEY / AZURE_SPEECH_REGION)'} · ⚠️ ตัวเชื่อม Azure ยังไม่เคยทดสอบกับบริการจริง</p>
        <label>ผู้ให้บริการ <select name="provider"><option value="none" ${c.assess.provider === 'none' ? 'selected' : ''}>ไม่มี (ฟังเทียบเองเท่านั้น)</option><option value="azure" ${c.assess.provider === 'azure' ? 'selected' : ''}>Azure Pronunciation Assessment</option></select></label>
        <div class="admin-xmas-dates">${[['dailyCalls', 'ครั้ง/วัน (ทั้งระบบ)'], ['monthlyCalls', 'ครั้ง/เดือน (ทั้งระบบ)'], ['perUserDaily', 'ครั้ง/วัน/บัญชี'], ['costMicroPerCall', 'ค่าใช้จ่ายต่อครั้ง (ไมโครดอลลาร์ · บันทึกสถิติ)']].map(([k, n]) => `<label>${n}<input type="number" min="0" name="as:${k}" value="${c.assess[k]}"></label>`).join('')}</div>
        <p class="admin-row-src">ใช้ไปเดือนนี้: ${d.usage.map((u) => `${esc(u.provider)} ${u.calls} ครั้ง`).join(' · ') || '0'}</p></fieldset>
      <button class="btn btn-primary" type="submit">บันทึก</button></form>`;
  }
  async function act(fn, msg) { try { await fn(); app().toast(msg, 'success'); const t = tab; d = await api(''); tab = t; render(); } catch (e) { app().toast(e.message, 'error'); } }
  document.addEventListener('click', (e) => {
    if (!root || !root.contains(e.target)) return;
    const t = e.target;
    const tb = t.closest('[data-iqa-tab]'); if (tb) { tab = tb.dataset.iqaTab; render(); return; }
    const pv = t.closest('[data-iqa-preview]'); if (pv) { preview(pv.dataset.iqaPreview, pv.dataset.accent); return; }
    const ap = t.closest('[data-iqa-approve]'); if (ap) { act(() => api('/approve', { method: 'POST', body: { ids: ap.dataset.iqaApprove.split(','), approve: ap.dataset.on === '1' } }), ap.dataset.on === '1' ? 'อนุมัติแล้ว' : 'ยกเลิกการอนุมัติแล้ว'); return; }
    const q = t.closest('[data-iqa-q]'); if (q) { act(() => api('/question', { method: 'POST', body: { key: q.dataset.iqaQ, disabled: q.dataset.off === '1' } }), q.dataset.off === '1' ? 'ปิดข้อนี้แล้ว' : 'เปิดข้อนี้แล้ว'); return; }
    const f = t.closest('[data-iqa-flag]'); if (f) { act(() => api(`/flag/${f.dataset.iqaFlag}/resolve`, { method: 'POST', body: { disable: f.dataset.disable === '1' } }), 'จัดการรายงานแล้ว'); return; }
    const w = t.closest('[data-iqa-word]'); if (w) { act(() => api('/word', { method: 'POST', body: { word: w.dataset.iqaWord, accent: w.dataset.accent, status: w.dataset.status } }), 'บันทึกการตรวจคำแล้ว'); return; }
    const au = t.closest('[data-iqa-audio]'); if (au) act(() => api('/audio', { method: 'POST', body: { accent: au.dataset.accent, sound: au.dataset.iqaAudio, status: au.dataset.status } }), 'บันทึกแล้ว');
  });
  document.addEventListener('submit', (e) => {
    if (e.target.id !== 'iqa-config') return;
    e.preventDefault();
    const fd = new FormData(e.target); const exp = {}; const assess = {};
    for (const [k, v] of fd.entries()) { if (k.startsWith('exp:')) exp[k.slice(4)] = Number(v); if (k.startsWith('as:')) assess[k.slice(3)] = Number(v); }
    assess.provider = fd.get('provider');
    const review = { requireApproval: fd.get('requireApproval') === 'on', audioAuto: fd.get('audioAuto') === 'on' };
    act(() => api('/config', { method: 'PUT', body: { exp, dailyCap: Number(fd.get('dailyCap')), assess, review } }), 'บันทึกการตั้งค่าแล้ว (Audit Log)');
  });
  document.addEventListener('toggle', (e) => { if (e.target.id === 'admin-ipaq' && e.target.open) load(); }, true);
}());
