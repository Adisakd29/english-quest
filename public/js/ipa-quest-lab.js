/* =====================================================================
   v1.34.0 IPA Quest 2.0 — เมนูเสริม (window.EQIpaQuestLab) · ใช้ส่วนกลางจาก window.EQIpaQuest
   IPA Library (ตาราง IPA โต้ตอบได้ · ค้นหา · ตัวกรอง · ติดดาว) · รายละเอียดเสียง · Listening Lab · Speaking Lab (อัดแล้วฟังเทียบ)
   Minimal Pair Arena · IPA Decoder · Daily/Weekly · Weak Sound Review · Mastery Dashboard · Achievements · ขั้น Speak ของบทเรียน
   การพูด: ไม่มีคะแนนปลอม — โหมดฟรีคือ "อัดแล้วฟังเทียบเอง" · Web Speech = ผลจับคู่ข้อความเท่านั้น · คะแนนจริงต้องมาจากผู้ให้บริการที่ผู้ดูแลเปิด
   ===================================================================== */
(function () {
  'use strict';
  const Q = () => window.EQIpaQuest;
  const App = () => window.EQApp;
  const root = () => document.getElementById('screen-ipa-root');
  const show = () => App().showScreen('screen-ipa');

  /* ---------------------------------------------------------------- IPA Library */
  const MANNERS = [['plosive', 'เสียงกัก'], ['affricate', 'เสียงกักเสียดแทรก'], ['fricative', 'เสียงเสียดแทรก'], ['nasal', 'เสียงนาสิก'], ['lateral', 'เสียงข้างลิ้น'], ['approximant', 'เสียงเปิด']];
  const PLACE_COLS = ['bilabial', 'labiodental', 'dental', 'alveolar', 'postalveolar', 'palatal', 'velar', 'glottal'];
  const PLACE_TH = { bilabial: 'ริมฝีปาก', labiodental: 'ริมฝีปาก–ฟัน', dental: 'ฟัน', alveolar: 'ปุ่มเหงือก', postalveolar: 'หลังปุ่มเหงือก', palatal: 'เพดานแข็ง', velar: 'เพดานอ่อน', glottal: 'เส้นเสียง' };
  let LIB = null; let filt = { q: '', f: 'all' };
  const match = (s) => {
    const f = filt.f;
    if (f === 'vowel' && s.kind !== 'mono') return false;
    if (f === 'diph' && s.kind !== 'diph') return false;
    if (f === 'cons' && s.kind !== 'cons') return false;
    if (f === 'fav' && !s.fav) return false;
    if (f === 'review' && s.status !== 'review') return false;
    if (f === 'trouble' && !s.trouble) return false;
    const q = filt.q.trim().toLowerCase(); if (!q) return true;
    return s.sym.includes(q) || s.id === q || (s.example && s.example.word.includes(q)) || (s.nameTh || '').includes(q);
  };
  function tile(s) {
    const { esc, sym, STATUS, ICON } = Q();
    return `<button type="button" class="iq-tile-s is-${s.status}${match(s) ? '' : ' is-dim'}" data-lab-sound="${esc(s.id)}" aria-label="/${esc(s.sym)}/ · ${STATUS[s.status][0]}${s.example ? ` · เช่น ${esc(s.example.word)}` : ''}${s.fav ? ' · ติดดาว' : ''}">
      ${sym(s.sym, 'is-tile')}<small lang="en">${s.example ? esc(s.example.word) : ''}</small>${s.fav ? `<i class="iq-fav">${ICON('star', 'icon icon-xs')}</i>` : ''}${s.trouble ? `<i class="iq-trouble" title="คนไทยมักพลาด">${ICON('target', 'icon icon-xs')}</i>` : ''}</button>`;
  }
  async function openLibrary() {
    const I = Q(); show(); I.setHash('library'); I.stopAll();
    const el = root(); I.loading(el);
    try { LIB = await I.api('/library'); } catch (err) { I.errorBox(el, err, openLibrary); return; }
    renderLibrary();
    I.focusTitle('iq-title');
  }
  function renderLibrary() {
    const I = Q(); const { esc, ICON, STATUS } = I;
    const mono = LIB.sounds.filter((s) => s.kind === 'mono'); const diph = LIB.sounds.filter((s) => s.kind === 'diph'); const cons = LIB.sounds.filter((s) => s.kind === 'cons');
    const cell = (place, manner) => { const t = cons.filter((s) => s.place === place && s.manner === manner).sort((a, b) => a.voiced - b.voiced).map(tile).join(''); return t ? `<div class="iq-cpair">${t}</div>` : ''; };
    const extra = cons.filter((s) => !PLACE_COLS.includes(s.place));
    const FIL = [['all', 'ทั้งหมด'], ['vowel', 'สระเดี่ยว'], ['diph', 'สระประสม'], ['cons', 'พยัญชนะ'], ['fav', 'ติดดาว'], ['review', 'ต้องทบทวน'], ['trouble', 'คนไทยมักพลาด']];
    root().innerHTML = `${I.topbar('IPA Library', 'home', I.accentSwitch())}
      <p class="iq-sub">${LIB.accent === 'gb' ? 'สำเนียงบริติช (Southern British)' : 'สำเนียงอเมริกัน (General American)'} · ${LIB.sounds.length} เสียง · แตะเพื่อดูวิธีออกเสียงและฟัง</p>
      <div class="iq-lib-tools"><label class="iq-search">${ICON('search', 'icon icon-sm')}<input type="search" id="iq-lib-q" placeholder="ค้นหา: สัญลักษณ์ คำตัวอย่าง หรือชื่อไทย" value="${esc(filt.q)}" autocomplete="off" aria-label="ค้นหาเสียง"></label>
        <div class="iq-chips" role="radiogroup" aria-label="ตัวกรอง">${FIL.map(([k, n]) => `<button type="button" role="radio" aria-checked="${filt.f === k}" class="${filt.f === k ? 'is-on' : ''}" data-lab-filter="${k}">${n}</button>`).join('')}</div></div>
      <ul class="iq-legend">${Object.entries(STATUS).map(([k, [n]]) => `<li class="is-${k}"><i></i>${n}</li>`).join('')}</ul>
      <section class="iq-lib-sec"><h2>สระเดี่ยว <small>(Monophthongs)</small></h2>
        <div class="iq-lib-vowels">${I.vowelChart(mono.map((s) => ({ at: s.chart, sym: s.sym, id: s.id, on: match(s) })), { big: true })}<div class="iq-tiles-row">${mono.map(tile).join('')}</div></div></section>
      <section class="iq-lib-sec"><h2>สระประสม${LIB.accent === 'us' ? ' และสระ + r' : ''} <small>(Diphthongs)</small></h2><div class="iq-tiles-row">${diph.map(tile).join('')}</div></section>
      <section class="iq-lib-sec"><h2>พยัญชนะ <small>(Consonants · ซ้าย = ไม่ก้อง ขวา = ก้อง)</small></h2>
        <div class="iq-ctable-wrap"><table class="iq-ctable"><thead><tr><th scope="col"><span class="sr-only">ลักษณะการเกิดเสียง</span></th>${PLACE_COLS.map((p) => `<th scope="col">${PLACE_TH[p]}</th>`).join('')}</tr></thead>
        <tbody>${MANNERS.map(([m, th]) => `<tr><th scope="row">${th}</th>${PLACE_COLS.map((p) => `<td>${cell(p, m)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
        ${extra.length ? `<p class="iq-sub">ริมฝีปาก + เพดานอ่อน: </p><div class="iq-tiles-row">${extra.map(tile).join('')}</div>` : ''}
        <div class="iq-tiles-row iq-cons-list">${cons.map(tile).join('')}</div></section>`;
    const inp = document.getElementById('iq-lib-q');
    inp.addEventListener('input', () => { filt.q = inp.value; applyFilter(); });
  }
  function applyFilter() {
    const map = new Map(LIB.sounds.map((s) => [s.id, s]));
    root().querySelectorAll('[data-lab-sound]').forEach((b) => b.classList.toggle('is-dim', !match(map.get(b.dataset.labSound))));
    root().querySelectorAll('.iq-vpt[data-iq-pick]').forEach((g) => g.classList.toggle('is-on', match(map.get(g.dataset.iqPick))));
  }

  /* ---------------------------------------------------------------- รายละเอียดเสียง */
  async function openSound(id) {
    const I = Q(); const { esc, ICON, sym, STATUS } = I; show(); I.setHash(`sound/${encodeURIComponent(id)}`); I.stopAll();
    const el = root(); I.loading(el);
    let d; try { d = await I.api(`/sound/${encodeURIComponent(id)}`); } catch (err) { I.errorBox(el, err, () => openSound(id)); return; }
    const s = d.sound; const m = d.mastery;
    const bar = (n, v, sub) => `<div class="iq-skill"><span>${n}</span><div class="iq-bar"><i style="width:${v || 0}%"></i></div><b>${v === null ? '—' : `${v}%`}</b><small>${sub}</small></div>`;
    el.innerHTML = `${I.topbar(`<span lang="en-fonipa">/${esc(s.sym)}/</span>`, 'library', `<button type="button" class="iq-fav-btn${d.fav ? ' is-on' : ''}" data-lab-fav="${esc(s.id)}" aria-pressed="${d.fav}">${ICON('star', 'icon icon-sm')} ${d.fav ? 'ติดดาวแล้ว' : 'ติดดาว'}</button>`)}
      <div class="iq-sound-head">
        <button type="button" class="iq-big" ${s.audio ? `data-iq-play="${esc(s.id)}"` : 'disabled'} aria-label="${s.audio ? 'ฟังเสียงเดี่ยว' : 'ยังไม่มีไฟล์เสียงเดี่ยวที่ตรวจแล้ว'}">${sym(`/${s.sym}/`)}${s.audio ? ICON('volume-2', 'icon icon-sm') : ''}</button>
        <div><p class="iq-kicker">${esc(s.nameTh)} · <span class="iq-status is-${m.status}">${STATUS[m.status][0]}</span></p><h2 lang="en">${esc(s.name)}</h2>
        <p class="iq-sub">${d.otherAccent.sym ? `สำเนียง${d.otherAccent.accent === 'gb' ? 'บริติช' : 'อเมริกัน'}เขียน ${sym(`/${d.otherAccent.sym}/`)}` : `ไม่มีในสำเนียง${d.otherAccent.accent === 'gb' ? 'บริติช' : 'อเมริกัน'}`}</p>
        ${s.audio ? (s.audioNote ? `<p class="iq-note is-sm">${esc(s.audioNote)}</p>` : '') : '<p class="iq-note is-sm">ยังไม่มีเสียงเดี่ยวที่ผู้ดูแลตรวจแล้ว — ฟังจากคำตัวอย่าง</p>'}</div></div>
      ${I.speedBar()}
      <div class="iq-skills">${bar('ความรู้ IPA', m.knowledge, `${m.knowledgeSeen} ข้อ`)}${bar('การฟัง', m.listening, `${m.listeningSeen} ข้อ`)}
        <div class="iq-skill"><span>การพูด</span><div class="iq-bar"><i style="width:${m.speaking || 0}%"></i></div><b>${m.speaking === null ? 'ยังไม่ได้ประเมิน' : `${m.speaking}%`}</b><small>ฝึกฟังเทียบ ${m.speakingSelf} ครั้ง</small></div></div>
      ${m.srsDue ? `<p class="iq-sub">${ICON('calendar', 'icon icon-xs')} ทบทวนครั้งถัดไป ${esc(m.srsDue)}</p>` : ''}
      ${s.howTh ? `<section class="iq-box"><h3>${ICON('lightbulb', 'icon icon-sm')} วิธีออกเสียง</h3><p>${esc(s.howTh)}</p></section>` : ''}
      ${s.articulation ? I.articulationBox(s) : '<p class="iq-note">คำอธิบายตำแหน่งการออกเสียงของเสียงนี้รอผู้ดูแลตรวจ</p>'}
      <section class="iq-box"><h3>${ICON('volume-2', 'icon icon-sm')} คำตัวอย่าง</h3>${I.voiceWarn()}<div class="iq-words">${d.examples.map((w) => I.wordBtn(w)).join('') || '<p class="iq-sub">—</p>'}</div></section>
      ${d.pairs.length ? `<section class="iq-box"><h3>${ICON('arrow-left-right', 'icon icon-sm')} คู่เสียงที่มักสับสน</h3>${d.pairs.map((p) => `<p class="iq-sub">/${esc(s.sym)}/ กับ ${sym(`/${p.sym}/`)}</p><ul class="iq-pairs">${p.examples.map((x) => `<li>${I.wordBtn(x.a)}<span class="iq-vs">vs</span>${I.wordBtn(x.b)}</li>`).join('')}</ul>`).join('')}</section>` : ''}
      <div class="iq-actions">${s.lessonId ? `<button type="button" class="btn btn-primary" data-iq-level="${esc(s.lessonId)}">${ICON('book-open', 'icon icon-sm')} เข้าบทเรียนเสียงนี้</button>` : ''}
        <button type="button" class="btn btn-secondary" data-lab-speak="${esc(s.id)}">${ICON('mic', 'icon icon-sm')} ฝึกพูดเสียงนี้</button></div>`;
    I.focusTitle('iq-title');
  }

  /* ---------------------------------------------------------------- เมนูเริ่มรอบ */
  function menuScreen(title, sub, cards, hash) {
    const I = Q(); show(); I.setHash(hash); I.stopAll();
    root().innerHTML = `${I.topbar(title)}<p class="iq-sub">${sub}</p>${I.voiceWarn()}<div class="iq-cards-grid">${cards}</div>`;
    I.focusTitle('iq-title');
  }
  async function dash() { return Q().api(''); }
  async function openArena() {
    const I = Q(); const { sym } = I; const d = await dash().catch(() => null); if (!d) return;
    menuScreen('Minimal Pair Arena', 'เลือกคู่เสียงที่อยากประลอง — ฟังคำแล้วเลือกให้ถูก 10 ข้อ (ใช้เสียงอ่านของอุปกรณ์)',
      d.arena.map((p) => `<button type="button" class="iq-mode-card" data-iq-start="arena" data-body='{"pair":${p.i}}'><b>${sym(`/${p.sa}/`)} <span class="iq-vs">vs</span> ${sym(`/${p.sb}/`)}</b><small>10 ข้อ</small></button>`).join(''), 'arena');
  }
  async function openDecoder() {
    const d = await dash().catch(() => null); if (!d) return;
    menuScreen('IPA Decoder', 'อ่าน IPA → คำ · คำ → IPA · ต่อชิ้น IPA', d.decoder.map((x) => `<button type="button" class="iq-mode-card" data-iq-start="decoder" data-body='{"level":"${x.id}"}'><b lang="en">${x.id[0].toUpperCase()}${x.id.slice(1)}</b><small>${Q().esc(x.th)}</small></button>`).join(''), 'decoder');
  }
  async function openListening() {
    const d = await dash().catch(() => null); if (!d) return;
    const { ICON } = Q();
    menuScreen('Listening Lab', 'ฝึกหูแยกเสียงด้วยคำจริง + เสียงเดี่ยว (เมื่อผู้ดูแลตรวจไฟล์แล้ว) + เขียน IPA จากเสียงที่ได้ยิน',
      `${d.listening.map((x) => `<button type="button" class="iq-mode-card" data-iq-start="listening" data-body='{"set":"${x.id}"}'>${ICON('headphones', 'icon')}<b>${Q().esc(x.th)}</b><small>10 ข้อ</small></button>`).join('')}
      <button type="button" class="iq-mode-card" data-iq-go="arena">${ICON('swords', 'icon')}<b>คู่เสียงใกล้กัน</b><small>ไปที่ Minimal Pair Arena</small></button>`, 'listening');
  }
  async function openChallenge() {
    const d = await dash().catch(() => null); if (!d) return;
    const { ICON } = Q();
    menuScreen('Daily & Weekly Challenge', 'ได้ 60% ขึ้นไปนับว่าสำเร็จ · รางวัลครั้งเดียวต่อวัน/สัปดาห์ · Daily นับเป็นเควสต์ประจำวันในล็อบบี้ด้วย',
      `<button type="button" class="iq-mode-card${d.daily.done ? ' is-done' : ''}" data-iq-start="daily">${ICON('calendar-check', 'icon')}<b>Daily Challenge</b><small>${d.daily.done ? `ทำแล้ว ${d.daily.pct}%` : '10 ข้อ'}</small></button>
       <button type="button" class="iq-mode-card${d.weekly.done ? ' is-done' : ''}" data-iq-start="weekly">${ICON('calendar-days', 'icon')}<b>Weekly Challenge</b><small>${d.weekly.done ? `ทำแล้ว ${d.weekly.pct}%` : `20 ข้อ · ${Q().esc(d.weekly.period)}`}</small></button>`, 'challenge');
  }
  async function openReview() {
    const I = Q(); const { sym, ICON, esc } = I; show(); I.setHash('review'); I.stopAll();
    const el = root(); I.loading(el);
    let m; try { m = await I.api('/mastery'); } catch (err) { I.errorBox(el, err, openReview); return; }
    el.innerHTML = `${I.topbar('Weak Sound Review')}<p class="iq-sub">ระบบเลือกเสียงที่ถึงรอบทบทวน (1/3/7/14/30 วัน) และเสียงที่ตอบถูกน้อยที่สุดจากประวัติจริงของคุณ</p>
      ${m.weak.length ? `<ul class="iq-weak">${m.weak.map((w) => `<li>${sym(`/${w.sym}/`, 'is-lg')}<span>ถูก ${w.pct}%${w.due ? ` · ครบรอบ ${esc(String(w.due).slice(0, 10))}` : ''}</span></li>`).join('')}</ul>
        <div class="iq-actions"><button type="button" class="btn btn-primary btn-lg" data-iq-start="review">${ICON('rotate-ccw', 'icon icon-sm')} เริ่มทบทวน 10 ข้อ</button></div>`
    : `<div class="gl-empty">${ICON('sprout', 'icon icon-lg')}<p>ยังไม่มีประวัติพอให้ทบทวน — เล่นบทเรียนก่อน ระบบจะจำเสียงที่พลาดไว้ให้</p><button type="button" class="btn btn-secondary" data-iq-go="path">ไป Learning Path</button></div>`}`;
    I.focusTitle('iq-title');
  }

  /* ---------------------------------------------------------------- Mastery */
  async function openMastery() {
    const I = Q(); const { sym, ICON, esc, STATUS } = I; show(); I.setHash('mastery'); I.stopAll();
    const el = root(); I.loading(el);
    let m; try { m = await I.api('/mastery'); } catch (err) { I.errorBox(el, err, openMastery); return; }
    const sk = m.skills; const maxN = Math.max(1, ...m.history.map((h) => h.n));
    el.innerHTML = `${I.topbar('Mastery Dashboard', 'home', I.accentSwitch())}
      <p class="iq-sub">แยก 3 ทักษะ: ความรู้ IPA · การฟัง · การพูด (การพูดนับเฉพาะผลจากระบบประเมินเสียงจริง — การฟังเทียบเองไม่นับเป็นคะแนน)</p>
      <div class="iq-skills is-big">
        <div class="iq-skill"><span>ความรู้ IPA</span><div class="iq-bar"><i style="width:${sk.knowledge || 0}%"></i></div><b>${I.pct(sk.knowledge)}</b><small>${sk.knowledgeSeen} ข้อ</small></div>
        <div class="iq-skill"><span>การฟัง</span><div class="iq-bar"><i style="width:${sk.listening || 0}%"></i></div><b>${I.pct(sk.listening)}</b><small>${sk.listeningSeen} ข้อ</small></div>
        <div class="iq-skill"><span>การพูด</span><div class="iq-bar"><i style="width:${sk.speaking || 0}%"></i></div><b>${sk.speaking === null ? 'ยังไม่ได้ประเมิน' : `${sk.speaking}%`}</b><small>ฝึกฟังเทียบ ${sk.speakingSelf} ครั้ง</small></div></div>
      <ul class="iq-legend is-count">${Object.entries(STATUS).map(([k, [n]]) => `<li class="is-${k}"><i></i>${n} <b>${m.counts[k] || 0}</b></li>`).join('')}</ul>
      <div class="iq-tiles-row is-mastery">${m.sounds.map((s) => `<button type="button" class="iq-tile-s is-${s.status}" data-lab-sound="${esc(s.id)}" aria-label="/${esc(s.sym)}/ ${STATUS[s.status][0]}">${sym(s.sym, 'is-tile')}<small>${s.knowledge === null ? '' : `${s.knowledge}%`}</small></button>`).join('')}</div>
      <section class="iq-box"><h3>${ICON('chart-column', 'icon icon-sm')} 14 วันล่าสุด</h3>${m.history.length ? `<div class="iq-hist" role="img" aria-label="จำนวนข้อที่ทำต่อวัน">${m.history.map((h) => `<div class="iq-hist-col" title="${esc(h.d)}: ${h.ok}/${h.n}"><i style="height:${Math.round((h.n / maxN) * 100)}%"><em style="height:${h.n ? Math.round((h.ok / h.n) * 100) : 0}%"></em></i><small>${esc(h.d.slice(8))}</small></div>`).join('')}</div><p class="iq-sub is-sm">แท่งเข้ม = ตอบถูก</p>` : '<p class="iq-sub">ยังไม่มีประวัติ</p>'}</section>
      ${m.weak.length ? `<section class="iq-box"><h3>${ICON('target', 'icon icon-sm')} เสียงที่ควรทบทวน</h3><ul class="iq-weak">${m.weak.map((w) => `<li>${sym(`/${w.sym}/`, 'is-lg')}<span>ถูก ${w.pct}%</span></li>`).join('')}</ul><button type="button" class="btn btn-primary" data-iq-start="review">ทบทวนเลย</button></section>` : ''}`;
    I.focusTitle('iq-title');
  }

  /* ---------------------------------------------------------------- Achievements */
  async function openAchievements() {
    const I = Q(); const { ICON, esc } = I; show(); I.setHash('achievements'); I.stopAll();
    const el = root(); I.loading(el);
    let d; try { d = await I.api('/achievements'); } catch (err) { I.errorBox(el, err, openAchievements); return; }
    el.innerHTML = `${I.topbar('Achievements')}
      <p class="iq-sub">ปลดล็อกจากผลการเรียนจริง · รางวัล Coin / กรอบโปรไฟล์ / ฉายา · ฉายาที่ติดอยู่: <b>${d.title ? esc(d.title.name) : 'ไม่มี'}</b>
      ${d.title ? ` <button type="button" class="btn btn-secondary btn-sm" data-lab-title="">ถอดฉายา</button>` : ''}</p>
      <div class="iq-ach">${d.items.map((a) => `<article class="iq-ach-card${a.unlocked ? ' is-on' : ''}">
        <span class="iq-ach-ic">${ICON(a.unlocked ? (a.icon || 'trophy') : 'lock', 'icon')}</span>
        <div><h3 lang="en">${esc(a.name)}</h3><p>${esc(a.nameTh)} · ${esc(a.desc)}</p>
        <div class="iq-bar"><i style="width:${Math.round((a.progress / a.target) * 100)}%"></i></div><small>${a.progress}/${a.target}</small>
        <p class="iq-ach-rw">${a.reward.coins ? `${ICON('coins', 'icon icon-xs')} ${a.reward.coins} Coin` : ''}${a.reward.frame ? ` · ${ICON('frame', 'icon icon-xs')} กรอบโปรไฟล์` : ''}${a.reward.title ? ` · ${ICON('award', 'icon icon-xs')} ฉายา "${esc(a.reward.title)}"` : ''}</p>
        ${a.unlocked && a.reward.title ? `<button type="button" class="btn btn-secondary btn-sm" data-lab-title="${esc(a.id)}" ${d.title && d.title.id === a.id ? 'disabled' : ''}>${d.title && d.title.id === a.id ? 'ติดอยู่' : 'ติดฉายานี้'}</button>` : ''}</div></article>`).join('')}</div>`;
    I.focusTitle('iq-title');
  }

  /* ---------------------------------------------------------------- เครื่องอัดเสียง (ในเครื่องเท่านั้น) */
  const REC = { stream: null, mr: null, chunks: [], clips: new Map(), timer: null };
  const recOk = () => Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder) && window.isSecureContext !== false;
  const SRC = window.SpeechRecognition || window.webkitSpeechRecognition || null;
  function releaseMic() { if (REC.stream) { REC.stream.getTracks().forEach((t) => t.stop()); REC.stream = null; } }
  async function record(key, onDone) {
    if (REC.mr) { REC.mr.stop(); return; }
    try { REC.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); } catch (e) {
      App().toast(e && e.name === 'NotAllowedError' ? 'ไม่ได้รับอนุญาตให้ใช้ไมโครโฟน — ยังฝึกฟังต้นแบบได้ตามปกติ' : 'เปิดไมโครโฟนไม่ได้', 'error'); return;
    }
    REC.chunks = [];
    const mr = new MediaRecorder(REC.stream); REC.mr = mr;
    mr.ondataavailable = (ev) => { if (ev.data && ev.data.size) REC.chunks.push(ev.data); };
    mr.onstop = () => {
      clearTimeout(REC.timer); releaseMic(); REC.mr = null;
      const blob = new Blob(REC.chunks, { type: mr.mimeType || 'audio/webm' });
      const old = REC.clips.get(key); if (old) URL.revokeObjectURL(old.url);
      REC.clips.set(key, { blob, url: URL.createObjectURL(blob) });
      onDone(true);
    };
    mr.start();
    REC.timer = setTimeout(() => { if (REC.mr === mr) mr.stop(); }, 8000);   // อัดได้นานสุด 8 วินาที
    onDone(false);
  }
  function dropClip(key) { const c = REC.clips.get(key); if (c) { URL.revokeObjectURL(c.url); REC.clips.delete(key); } }
  function dropAll() { for (const k of [...REC.clips.keys()]) dropClip(k); if (REC.mr) { try { REC.mr.stop(); } catch (_) { /* - */ } } releaseMic(); }
  function playClip(key) { const c = REC.clips.get(key); if (!c) return; Q().stopAll(); const a = new Audio(c.url); a.play().catch(() => {}); }
  /** แปลงเสียงที่อัดเป็น WAV 16 kHz mono (สำหรับส่งประเมินเมื่อผู้ดูแลเปิดผู้ให้บริการ) */
  async function toWav(blob) {
    const AC = window.AudioContext || window.webkitAudioContext; const ac = new AC();
    const buf = await ac.decodeAudioData(await blob.arrayBuffer()); ac.close();
    const off = new OfflineAudioContext(1, Math.ceil(buf.duration * 16000), 16000);
    const src = off.createBufferSource(); src.buffer = buf; src.connect(off.destination); src.start();
    const out = (await off.startRendering()).getChannelData(0);
    const v = new DataView(new ArrayBuffer(44 + out.length * 2));
    const w = (o, s) => { for (let i = 0; i < s.length; i += 1) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + out.length * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, out.length * 2, true);
    for (let i = 0; i < out.length; i += 1) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, out[i])) * 0x7fff, true);
    return new Blob([v.buffer], { type: 'audio/wav' });
  }
  function srCheck(target, accent) {
    return new Promise((resolve) => {
      let r; try { r = new SRC(); } catch (_) { resolve(null); return; }
      r.lang = accent === 'gb' ? 'en-GB' : 'en-US'; r.maxAlternatives = 3; r.interimResults = false;
      const alts = [];
      r.onresult = (e) => { for (let i = 0; i < e.results.length; i += 1) for (let a = 0; a < e.results[i].length; a += 1) alts.push(e.results[i][a].transcript); };
      r.onend = () => resolve(alts); r.onerror = () => {};
      try { r.start(); } catch (_) { resolve(null); }
      setTimeout(() => { try { r.stop(); } catch (_) { /* - */ } }, 6000);
    });
  }
  const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z' ]/g, '').replace(/\s+/g, ' ').trim();
  const PRIVACY = 'เสียงที่อัดอยู่ในเครื่องนี้ชั่วคราวเท่านั้น ไม่อัปโหลดขึ้นเซิร์ฟเวอร์ ออกจากหน้านี้แล้วหายไป หรือกด "ลบเสียงที่อัด" ได้ทันที · ขอใช้ไมโครโฟนเมื่อกดอัดเท่านั้น';
  function recorderUI(key, { target, model, assess }) {
    const { ICON, esc } = Q(); const has = REC.clips.has(key);
    return `<div class="iq-rec" data-rec="${esc(key)}">
      <div class="iq-rec-row">
        ${model}
        <button type="button" class="iq-rec-btn${REC.mr ? ' is-on' : ''}" data-rec-go ${recOk() ? '' : 'disabled'}>${ICON(REC.mr ? 'circle-pause' : 'mic', 'icon')} ${REC.mr ? 'หยุดอัด' : 'อัดเสียงฉัน'}</button>
        <button type="button" class="btn btn-secondary" data-rec-play ${has ? '' : 'disabled'}>${ICON('play', 'icon icon-sm')} ฟังเสียงฉัน</button>
        <button type="button" class="btn btn-secondary" data-rec-ab ${has ? '' : 'disabled'}>${ICON('arrow-left-right', 'icon icon-sm')} ต้นแบบ → ฉัน</button>
        ${has ? `<button type="button" class="btn btn-secondary" data-rec-del>${ICON('trash-2', 'icon icon-sm')} ลบเสียงที่อัด</button>` : ''}
      </div>
      ${!recOk() ? '<p class="iq-note is-sm">อุปกรณ์/เบราว์เซอร์นี้อัดเสียงไม่ได้ — ฝึกพูดตามต้นแบบได้ แต่จะฟังเทียบไม่ได้</p>' : ''}
      ${SRC && target ? `<button type="button" class="btn btn-secondary btn-sm" data-rec-sr="${esc(target)}">${ICON('message-square-text', 'icon icon-xs')} ตรวจว่าเครื่องได้ยินเป็นคำนี้ไหม</button><p class="iq-sr-out" aria-live="polite"></p>` : ''}
      ${assess && has ? `<button type="button" class="btn btn-primary btn-sm" data-rec-assess>${ICON('gauge', 'icon icon-xs')} ส่งประเมินการออกเสียง</button><p class="iq-as-out" aria-live="polite"></p>` : ''}
    </div>`;
  }

  /* ---------------------------------------------------------------- ขั้น Speak ของบทเรียน */
  let SPK = null;   // { R, provider }
  async function renderSpeakStage(R) {
    const I = Q(); const { ICON, esc, sym } = I;
    if (!SPK || SPK.R !== R) { SPK = { R, provider: 'none', logged: new Set() }; try { SPK.provider = (await I.api('/assess')).provider; } catch (_) { /* none */ } }
    const items = R.run.speak || [];
    const html = items.map((q, i) => {
      const key = `run${R.run.id}:${i}`;
      const target = q.word || q.sentence || (q.words && q.words[0] && q.words[0].word) || null;
      const model = q.type === 'speak'
        ? `${q.audio ? `<button type="button" class="btn btn-secondary" data-iq-play="${esc(q.audio)}">${ICON('volume-2', 'icon icon-sm')} เสียงเดี่ยว ${sym(q.symbol)}</button>` : ''}${(q.words || []).map((w) => I.wordBtn(w)).join('')}`
        : `<button type="button" class="btn btn-secondary" data-iq-say="${esc(q.sentence || q.word)}" ${I.hasVoice() ? '' : 'disabled'}>${ICON('volume-2', 'icon icon-sm')} ฟังต้นแบบ</button>`;
      return `<article class="iq-speak-item"><p class="iq-q-prompt">${esc(q.prompt)}</p>
        ${q.type === 'read' ? `<p class="iq-q-sym">${sym(q.ipa, 'is-xl')}</p><details><summary>ดูคำ</summary><p class="iq-q-word"><b lang="en">${esc(q.word)}</b> <small>${esc(q.th || '')}</small></p></details>` : ''}
        ${q.type === 'shadow' ? `<p class="iq-q-sentence" lang="en">${esc(q.sentence)}</p>` : ''}
        ${recorderUI(key, { target: q.type === 'speak' ? null : target, model, assess: SPK.provider !== 'none' && q.type !== 'speak' })}</article>`;
    }).join('');
    I.frame(`<h2 class="iq-h">${ICON('mic', 'icon icon-sm')} Speak <small>(ไม่นับคะแนน)</small></h2>
      <p class="iq-sub">ฟังต้นแบบ → อัดเสียงตัวเอง → ฟังเทียบ ${SPK.provider === 'none' ? '· ระบบยังไม่ได้เปิดการประเมินการออกเสียงอัตโนมัติ จึงไม่มีคะแนนการพูด' : ''}</p>
      <p class="iq-note is-sm">${ICON('shield-check', 'icon icon-xs')} ${PRIVACY}</p>${I.speedBar()}
      ${html || '<p class="iq-sub">บทนี้ไม่มีข้อฝึกพูด</p>'}
      <div class="iq-actions"><button type="button" class="btn btn-primary btn-lg" data-spk-next>เข้าสู่ Final Quiz ${ICON('chevron-right', 'icon icon-sm')}</button></div>`);
  }
  async function logSelf(key, payload) {
    if (!SPK || SPK.logged.has(key)) return;
    SPK.logged.add(key);
    try { await Q().api(payload.url, { method: 'POST', body: payload.body }); } catch (_) { /* ไม่กระทบการฝึก */ }
  }

  /* ---------------------------------------------------------------- Speaking Lab (นอกบทเรียน) */
  let LAB = { sound: null, data: null };
  async function openSpeaking(id) {
    const I = Q(); const { ICON, esc, sym } = I; show(); I.setHash(`speaking${id ? `/${encodeURIComponent(id)}` : ''}`); I.stopAll();
    const el = root(); I.loading(el);
    if (!LIB) { try { LIB = await I.api('/library'); } catch (err) { I.errorBox(el, err, () => openSpeaking(id)); return; } }
    if (id) { try { LAB = { sound: id, data: await I.api(`/sound/${encodeURIComponent(id)}`) }; } catch (err) { I.errorBox(el, err, () => openSpeaking()); return; } } else LAB = { sound: null, data: null };
    const d = LAB.data;
    el.innerHTML = `${I.topbar('Speaking Lab')}
      <p class="iq-sub">เลือกเสียง → ฟังต้นแบบ → อัดเสียงตัวเอง → ฟังเทียบ · โหมดนี้ฟรีและไม่ให้คะแนน (ไม่มีการเดาคะแนน)</p>
      <p class="iq-note is-sm">${ICON('shield-check', 'icon icon-xs')} ${PRIVACY}</p>
      <div class="iq-tiles-row is-pick">${LIB.sounds.map((s) => `<button type="button" class="iq-tile-s${s.id === id ? ' is-picked' : ''}" data-lab-speak="${esc(s.id)}" aria-pressed="${s.id === id}">${sym(s.sym, 'is-tile')}<small lang="en">${s.example ? esc(s.example.word) : ''}</small></button>`).join('')}</div>
      ${d ? `<section class="iq-box"><h3>${sym(`/${d.sound.sym}/`, 'is-lg')} ${esc(d.sound.nameTh)}</h3>${d.sound.howTh ? `<p>${esc(d.sound.howTh)}</p>` : ''}${I.speedBar()}
        ${recorderUI(`lab:${id}:sound`, { target: null, model: d.sound.audio ? `<button type="button" class="btn btn-secondary" data-iq-play="${esc(id)}">${ICON('volume-2', 'icon icon-sm')} เสียงเดี่ยว</button>` : '<span class="iq-sub is-sm">ยังไม่มีเสียงเดี่ยวที่ตรวจแล้ว</span>', assess: false })}
        ${d.examples.slice(0, 5).map((w) => `<div class="iq-lab-word">${I.wordBtn(w)}${recorderUI('lab:' + id + ':' + w.word, { target: w.word, model: '', assess: false })}</div>`).join('')}</section>` : '<p class="iq-sub">เลือกเสียงจากด้านบนเพื่อเริ่มฝึก</p>'}`;
    I.focusTitle('iq-title');
  }

  /* ---------------------------------------------------------------- เหตุการณ์ */
  document.addEventListener('click', async (e) => {
    const el = root(); if (!el || !el.contains(e.target)) return;
    const t = e.target; const I = Q();
    const sd = t.closest('[data-lab-sound]'); if (sd) { openSound(sd.dataset.labSound); return; }
    const pk = t.closest('.iq-vpt[data-iq-pick]'); if (pk) { openSound(pk.dataset.iqPick); return; }
    const fl = t.closest('[data-lab-filter]'); if (fl) { filt.f = fl.dataset.labFilter; el.querySelectorAll('[data-lab-filter]').forEach((b) => { const on = b === fl; b.classList.toggle('is-on', on); b.setAttribute('aria-checked', String(on)); }); applyFilter(); return; }
    const fv = t.closest('[data-lab-fav]'); if (fv) {
      const on = fv.getAttribute('aria-pressed') !== 'true';
      try { await I.api(`/favorite/${encodeURIComponent(fv.dataset.labFav)}`, { method: 'PUT', body: { on } }); fv.setAttribute('aria-pressed', String(on)); fv.classList.toggle('is-on', on); fv.lastChild.textContent = on ? ' ติดดาวแล้ว' : ' ติดดาว'; LIB = null; } catch (err) { App().toast(err.message, 'error'); }
      return;
    }
    const sk = t.closest('[data-lab-speak]'); if (sk) { openSpeaking(sk.dataset.labSpeak); return; }
    const ti = t.closest('[data-lab-title]'); if (ti) {
      try { await I.api('/title', { method: 'PUT', body: { id: ti.dataset.labTitle || null } }); App().toast(ti.dataset.labTitle ? 'ติดฉายาแล้ว — แสดงบนโปรไฟล์' : 'ถอดฉายาแล้ว', 'success'); openAchievements(); } catch (err) { App().toast(err.message, 'error'); }
      return;
    }
    if (t.closest('[data-spk-next]')) { dropAll(); I.go('quiz'); return; }
    const box = t.closest('[data-rec]'); if (!box) return;
    const key = box.dataset.rec;
    const redraw = () => { if (SPK && I._state() && I._state().run.stage === 'speak') renderSpeakStage(I._state()); else if (LAB.sound) openSpeaking(LAB.sound); };
    if (t.closest('[data-rec-go]')) {
      record(key, (finished) => {
        const b = box.querySelector('[data-rec-go]');
        if (!finished) { b.classList.add('is-on'); b.innerHTML = `${I.ICON('circle-pause', 'icon')} หยุดอัด`; return; }
        // บันทึกว่า "ฝึกพูดแล้ว" ครั้งเดียวต่อข้อ (ไม่มีไฟล์เสียง · ไม่มีคะแนน)
        const st = I._state();
        if (key.startsWith('run') && st) logSelf(key, { url: `/run/${st.run.id}/speak`, body: { i: Number(key.split(':')[1]), mode: 'self' } });
        else if (key.startsWith('lab:')) { const [, snd, w] = key.split(':'); logSelf(key, { url: '/speak-lab', body: { sound: snd, word: w === 'sound' ? null : w, mode: 'self' } }); }
        redraw();
      });
      return;
    }
    if (t.closest('[data-rec-play]')) { playClip(key); return; }
    if (t.closest('[data-rec-del]')) { dropClip(key); redraw(); return; }
    if (t.closest('[data-rec-ab]')) {
      const m = box.querySelector('[data-iq-say], [data-iq-play]') || box.parentElement.querySelector('[data-iq-say]');
      if (m) { m.click(); setTimeout(() => playClip(key), 1600); } else playClip(key);
      return;
    }
    const sr = t.closest('[data-rec-sr]'); if (sr) {
      const out = box.querySelector('.iq-sr-out'); out.textContent = 'กำลังฟัง… พูดได้เลย';
      const alts = await srCheck(sr.dataset.recSr, I.S.accent);
      if (!alts || !alts.length) { out.textContent = 'เครื่องไม่ได้ยินคำพูด ลองใหม่อีกครั้ง'; return; }
      const hit = alts.some((a) => norm(a) === norm(sr.dataset.recSr));
      out.innerHTML = `เครื่องได้ยินว่า "<span lang="en">${I.esc(alts[0])}</span>" — ${hit ? 'ตรงกับข้อความเป้าหมาย' : 'ไม่ตรงกับข้อความเป้าหมาย'} <small>(เป็นการจับคู่ข้อความของเบราว์เซอร์ ไม่ใช่คะแนนการออกเสียง)</small>`;
      return;
    }
    if (t.closest('[data-rec-assess]')) {
      const out = box.querySelector('.iq-as-out'); const st = I._state(); const c = REC.clips.get(key); if (!c || !st) return;
      out.textContent = 'กำลังส่งประเมิน…';
      try {
        const wav = await toWav(c.blob);
        const r = await fetch(`/api/ipa-quest/run/${st.run.id}/assess/${key.split(':')[1]}`, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'audio/wav', 'X-EQ-CSRF': '1' }, body: wav });
        const j = await r.json();
        if (!r.ok) { out.textContent = j.error || 'ประเมินไม่สำเร็จ'; return; }
        out.innerHTML = `คะแนนจากผู้ให้บริการ: ความถูกต้อง ${j.scores.accuracy} · รวม ${j.scores.overall} / 100 ${j.passed ? '— ผ่าน' : `— ยังไม่ถึง ${j.passMark}`}`;
      } catch (err) { out.textContent = 'ประเมินไม่สำเร็จ'; }
    }
  });
  window.addEventListener('eq:screen', (e) => { if (e.detail && e.detail.id !== 'screen-ipa') dropAll(); });
  window.addEventListener('hashchange', () => { if (!/^#\/ipa\/(run|speaking)/.test(location.hash)) dropAll(); });

  window.EQIpaQuestLab = {
    renderSpeakStage,
    routes: { library: openLibrary, sound: openSound, listening: openListening, speaking: openSpeaking, arena: openArena, decoder: openDecoder, challenge: openChallenge,
      review: openReview, mastery: openMastery, achievements: openAchievements },
  };
}());
