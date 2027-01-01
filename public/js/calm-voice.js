/*
  v1.43.0 (แพตช์เดิม) คุยเสียงในจุดพักใจ (หน้าเว็บ) — window.EQCalmVoice · เรียกใช้จาก public/js/calm.js
  · กดหูฟัง = เปิดเสียง (ฟังอย่างเดียว ยังไม่ขอไมค์) · กดไมค์ = เปิด/ปิดไมค์ (ขอสิทธิ์ไมค์ครั้งแรกตอนนี้) · ปิดไมค์ = หยุดใช้ไมค์จริง (ไฟไมค์ของเครื่องดับ)
  · ได้ยินเฉพาะคนที่อยู่ใกล้: ใกล้กว่า hearFull เต็มเสียง → ค่อย ๆ เบาลงจนเงียบที่ hearMax · ต่อสายเฉพาะคนในระยะ (ใกล้สุดก่อน ไม่เกิน maxPeers)
  · เสียงวิ่งตรงระหว่างเบราว์เซอร์ (WebRTC เข้ารหัส) หรือผ่าน TURN · ไม่มีการอัดเสียง · เซิร์ฟเวอร์ส่งแค่สัญญาณ
  · ปิดเสียงรายคน (จำไว้ในเครื่องนี้) · รายงานเสียง · บล็อก (ระบบเดิม) → สายถูกตัดทันที
*/
(function () {
  'use strict';
  let A = null;   // { S, App, ICON, esc, send, confirmBox }
  const V = { on: false, want: false, mic: false, micBusy: false, stream: null, track: null, ctx: null, master: null, peers: new Map(), st: new Map(), cfg: null, ice: null, iceAt: 0, lastTick: 0, myAn: null, retry: new Map(), reported: new Set() };
  const MUTE_KEY = 'eq_calm_vmute';
  let muted = new Set();
  try { muted = new Set(JSON.parse(localStorage.getItem(MUTE_KEY) || '[]').map(Number)); } catch (_) { /* - */ }
  const saveMuted = () => { try { localStorage.setItem(MUTE_KEY, JSON.stringify([...muted].slice(-200))); } catch (_) { /* - */ } };
  const I = (n, c = 'icon') => A.ICON(n, c);
  const supported = () => Boolean(window.RTCPeerConnection && (window.AudioContext || window.webkitAudioContext));

  function init(api) { A = api; }
  const send = (t, p) => A.send(t, p);
  const players = () => A.S.players;
  const dist = (a, b) => Math.hypot(a.x - b.x, (a.y - b.y) * 1.6);

  /* ---------------- ปุ่ม/สถานะบนจอ ---------------- */
  function ui() {
    const r = A && A.S.root; if (!r) return;
    const vb = r.querySelector('[data-cl="voice"]'); const mb = r.querySelector('[data-cl="mic"]');
    if (vb) {
      vb.classList.toggle('on', V.on); vb.setAttribute('aria-pressed', String(V.on));
      vb.innerHTML = I(V.on ? 'headphones' : 'volume-x');
      vb.title = V.on ? 'ปิดเสียงคุย (ออกจากการคุยเสียง)' : 'เปิดคุยเสียง — ได้ยินคนที่อยู่ใกล้';
      vb.setAttribute('aria-label', vb.title);
    }
    if (mb) {
      mb.hidden = !V.on; mb.classList.toggle('on', V.mic); mb.setAttribute('aria-pressed', String(V.mic));
      mb.innerHTML = I(V.mic ? 'mic' : 'mic-off');
      mb.title = V.mic ? 'ปิดไมค์ (กด V)' : 'เปิดไมค์ให้คนที่อยู่ใกล้ได้ยิน (กด V)';
      mb.setAttribute('aria-label', mb.title);
    }
    for (const p of players().values()) tag(p);
  }
  function tag(p) {
    if (!p || !p.el) return;
    const st = p.id === A.S.me ? { on: V.on, mic: V.mic } : V.st.get(p.id) || { on: false, mic: false };
    p.el.classList.toggle('v-on', Boolean(st.on));
    p.el.classList.toggle('v-mic', Boolean(st.on && st.mic));
    p.el.classList.toggle('v-mute', muted.has(p.id));
    let ic = p.el.querySelector('.cl-vic');
    if (st.on && !ic) { ic = document.createElement('em'); ic.className = 'cl-vic'; ic.setAttribute('aria-hidden', 'true'); const nm = p.el.querySelector('.cl-name'); if (nm) nm.prepend(ic); }
    if (ic) {
      if (!st.on) { ic.remove(); p.el.classList.remove('v-talk'); return; }
      const want = muted.has(p.id) ? 'volume-x' : st.mic ? 'mic' : 'headphones';
      if (ic.dataset.i !== want) { ic.dataset.i = want; ic.innerHTML = I(want, 'icon icon-xs'); }
    }
  }

  /* ---------------- เปิด/ปิดเสียง ---------------- */
  async function toggle() {
    if (V.on || V.want) { off(true); return; }
    if (!supported()) { A.App().toast('เบราว์เซอร์นี้ยังใช้คุยเสียงไม่ได้ ลองเปิดด้วย Chrome / Safari / Edge รุ่นใหม่', 'error'); return; }
    if (!A.S.joined) { A.App().toast('รอเชื่อมต่อจุดพักใจสักครู่นะ', 'info'); return; }
    audio();   // สร้างระบบเสียงตอนผู้ใช้กด (iOS/Chrome อนุญาตให้เล่นเสียงหลังการกดเท่านั้น)
    V.want = true; ui();
    send('calm:voice:join', {});
  }
  async function consent() {
    const ok = await rules();
    if (!ok) { V.want = false; ui(); return; }
    send('calm:voice:join', { agree: true });
  }
  function rules() {
    return new Promise((resolve) => {
      const ov = document.createElement('div');
      ov.className = 'modal-overlay';
      ov.innerHTML = `<div class="modal-card cl-vrules" role="dialog" aria-modal="true" aria-label="กติกาคุยเสียง">
        <h3>${I('headphones', 'icon icon-sm')} คุยเสียงในจุดพักใจ</h3>
        <ul>
          <li>ได้ยินเฉพาะคนที่<b>อยู่ใกล้กัน</b> ยิ่งเดินห่างเสียงยิ่งเบา</li>
          <li>เริ่มแบบ<b>ฟังอย่างเดียว</b> — กดปุ่มไมค์เมื่ออยากพูด (เครื่องจะขอสิทธิ์ไมค์ตอนนั้น)</li>
          <li><b>ไม่มีการอัดเสียง</b> เสียงส่งตรงถึงผู้เล่นที่อยู่ใกล้ (บางเครือข่ายส่งผ่านเซิร์ฟเวอร์ส่งต่อแบบเข้ารหัส)</li>
          <li>อย่าบอกชื่อจริง ที่อยู่ เบอร์โทร หรือนัดเจอคนที่ไม่รู้จัก</li>
          <li>กดที่ตัวละครเพื่อ <b>ปิดเสียงคนนั้น · รายงาน · บล็อก</b> ได้ทันที</li>
          <li>ถูกรายงานเรื่องเสียงจากหลายคน = ไมค์ถูกปิดชั่วคราวระหว่างรอผู้ดูแลตรวจ</li>
        </ul>
        <div class="modal-actions"><button type="button" class="btn btn-ghost" data-v="0">ไม่ตอนนี้</button><button type="button" class="btn btn-primary" data-v="1">ยอมรับ แล้วเปิดเสียง</button></div></div>`;
      document.body.appendChild(ov);
      ov.addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (b || e.target === ov) { ov.remove(); resolve(Boolean(b && b.dataset.v === '1')); } });
    });
  }
  function audio() {
    if (!V.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      V.ctx = new AC(); V.master = V.ctx.createGain(); V.master.gain.value = 1; V.master.connect(V.ctx.destination);
    }
    if (V.ctx.state === 'suspended') V.ctx.resume().catch(() => {});
  }
  async function ready(msg) {
    V.want = false; V.on = true; V.cfg = msg.cfg; V.st.clear();
    for (const q of msg.peers || []) V.st.set(q.id, { on: q.on, mic: q.mic });
    loadIce().catch(() => {});
    if (V.mic && !V.track) { V.mic = false; await micOn(); }
    ui(); A.App().toast('เปิดคุยเสียงแล้ว — ได้ยินคนที่อยู่ใกล้ · กดไมค์เมื่ออยากพูด', 'success');
  }
  function off(tell) {
    if (tell && (V.on || V.want) && A.S.joined) send('calm:voice:leave', {});
    for (const id of [...V.peers.keys()]) drop(id, false);
    micStop(); V.on = false; V.want = false; V.mic = false; V.st.clear(); V.retry.clear();
    ui();
  }
  async function loadIce() {
    if (V.ice && Date.now() - V.iceAt < 5 * 3600 * 1000) return V.ice;
    try { const r = await A.App().api('/calm/voice/ice'); V.ice = r.iceServers; V.iceAt = Date.now(); }
    catch (_) { V.ice = [{ urls: ['stun:stun.cloudflare.com:3478'] }]; V.iceAt = Date.now() - 4.9 * 3600 * 1000; }
    return V.ice;
  }

  /* ---------------- ไมค์ ---------------- */
  async function micToggle() {
    if (!V.on || V.micBusy) return;
    if (V.mic) { micStop(); V.mic = false; send('calm:voice:mic', { on: false }); ui(); return; }
    await micOn();
  }
  async function micOn() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { A.App().toast('เครื่องนี้ใช้ไมค์ผ่านเบราว์เซอร์ไม่ได้ (ต้องเปิดผ่าน https)', 'error'); return; }
    V.micBusy = true; audio();
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 }, video: false });
      if (!V.on) { s.getTracks().forEach((t) => t.stop()); return; }
      V.stream = s; V.track = s.getAudioTracks()[0];
      V.track.onended = () => { if (V.mic) { V.mic = false; V.track = null; send('calm:voice:mic', { on: false }); ui(); } };
      for (const pr of V.peers.values()) setSender(pr);
      try { const src = V.ctx.createMediaStreamSource(s); const an = V.ctx.createAnalyser(); an.fftSize = 512; src.connect(an); V.myAn = { an, buf: new Uint8Array(an.fftSize) }; } catch (_) { V.myAn = null; }
      V.mic = true; send('calm:voice:mic', { on: true }); ui();
    } catch (e) {
      A.App().toast(e && e.name === 'NotAllowedError' ? 'ไม่ได้รับอนุญาตให้ใช้ไมค์ — เปิดสิทธิ์ไมค์ในการตั้งค่าเบราว์เซอร์ แล้วลองใหม่ (ยังฟังคนอื่นได้)' : 'เปิดไมค์ไม่ได้ — ตรวจว่ามีไมค์และไม่มีแอปอื่นใช้อยู่', 'error');
    } finally { V.micBusy = false; }
  }
  function micStop() {
    if (V.stream) V.stream.getTracks().forEach((t) => t.stop());
    V.stream = null; V.track = null; V.myAn = null;
    for (const pr of V.peers.values()) setSender(pr);
  }
  function setSender(pr) {
    const tr = pr.tx; if (!tr || !tr.sender) return;
    tr.sender.replaceTrack(V.track || null).catch(() => {});
  }

  /* ---------------- สายต่อ (WebRTC) ---------------- */
  function peer(id) {
    let pr = V.peers.get(id); if (pr) return pr;
    const pc = new RTCPeerConnection({ iceServers: V.ice || [{ urls: ['stun:stun.cloudflare.com:3478'] }] });
    pr = { id, pc, tx: null, q: [], gain: null, an: null, el: null, at: Date.now(), vol: 0, talkAt: 0 };
    V.peers.set(id, pr);
    pc.onicecandidate = (e) => { if (e.candidate) send('calm:voice:sig', { to: id, k: 'ice', c: e.candidate.toJSON() }); };
    pc.ontrack = (e) => attach(pr, e.streams[0] || new MediaStream([e.track]));
    pc.onconnectionstatechange = () => {
      const s = pc.connectionState;
      if (s === 'failed') { drop(id, true); V.retry.set(id, Date.now() + 8000); }
      if (s === 'disconnected') { clearTimeout(pr.dT); pr.dT = setTimeout(() => { if (pc.connectionState === 'disconnected') { drop(id, true); V.retry.set(id, Date.now() + 5000); } }, 6000); }
    };
    return pr;
  }
  function attach(pr, stream) {
    if (pr.gain) return;
    // Chrome: เสียงจาก WebRTC ต้องผูกกับ <audio> ด้วย (ปิดเสียงไว้) จึงจะไหลเข้า Web Audio
    const el = new Audio(); el.muted = true; el.srcObject = stream; el.play().catch(() => {});
    const src = V.ctx.createMediaStreamSource(stream);
    const g = V.ctx.createGain(); g.gain.value = 0;
    const an = V.ctx.createAnalyser(); an.fftSize = 512;
    src.connect(an); src.connect(g); g.connect(V.master);
    Object.assign(pr, { el, src, gain: g, an, buf: new Uint8Array(an.fftSize) });
  }
  async function call(id) {
    const pr = peer(id);
    pr.tx = pr.pc.addTransceiver('audio', { direction: 'sendrecv' }); setSender(pr);
    try {
      const o = await pr.pc.createOffer(); await pr.pc.setLocalDescription(o);
      send('calm:voice:sig', { to: id, k: 'offer', sdp: pr.pc.localDescription.sdp });
    } catch (_) { drop(id, true); }
  }
  async function onSig(m) {
    const id = Number(m.from);
    if (m.k === 'bye') { drop(id, false); V.retry.set(id, Date.now() + 4000); return; }
    if (!V.on) return;
    if (m.k === 'offer') {
      const st = V.st.get(id); if (!st || !st.on) V.st.set(id, { on: true, mic: Boolean(st && st.mic) });
      if (V.peers.has(id)) drop(id, false);
      const pr = peer(id);
      try {
        await pr.pc.setRemoteDescription({ type: 'offer', sdp: m.sdp });
        pr.tx = pr.pc.getTransceivers().find((t) => t.receiver && t.receiver.track && t.receiver.track.kind === 'audio') || null;
        if (pr.tx) { pr.tx.direction = 'sendrecv'; setSender(pr); }
        const a = await pr.pc.createAnswer(); await pr.pc.setLocalDescription(a);
        send('calm:voice:sig', { to: id, k: 'answer', sdp: pr.pc.localDescription.sdp });
        flushIce(pr);
      } catch (_) { drop(id, true); }
      return;
    }
    const pr = V.peers.get(id); if (!pr) return;
    if (m.k === 'answer') {
      try { await pr.pc.setRemoteDescription({ type: 'answer', sdp: m.sdp }); flushIce(pr); } catch (_) { drop(id, true); }
    } else if (m.k === 'ice' && m.c) {
      if (pr.pc.remoteDescription) pr.pc.addIceCandidate(m.c).catch(() => {}); else pr.q.push(m.c);
    }
  }
  function flushIce(pr) { const q = pr.q; pr.q = []; for (const c of q) pr.pc.addIceCandidate(c).catch(() => {}); }
  function drop(id, tell) {
    const pr = V.peers.get(id); if (!pr) return;
    V.peers.delete(id); clearTimeout(pr.dT);
    if (tell && A.S.joined) send('calm:voice:sig', { to: id, k: 'bye' });
    try { pr.pc.close(); } catch (_) { /* - */ }
    try { if (pr.src) pr.src.disconnect(); if (pr.gain) pr.gain.disconnect(); } catch (_) { /* - */ }
    if (pr.el) { pr.el.srcObject = null; }
    const p = players().get(id); if (p && p.el) p.el.classList.remove('v-talk');
  }

  /* ---------------- ทุก ~250 ms: ต่อ/ตัดสายตามระยะ · ความดังตามระยะ · ไฟพูด ---------------- */
  const level = (an, buf) => { an.getByteTimeDomainData(buf); let s = 0; for (let i = 0; i < buf.length; i += 4) { const d = (buf[i] - 128) / 128; s += d * d; } return Math.sqrt(s / (buf.length / 4)); };
  function tick(now) {
    if (!V.on || !V.cfg) return;
    if (now - V.lastTick < 250) return; V.lastTick = now;
    const me = players().get(A.S.me); if (!me) return;
    const C = V.cfg; const t = Date.now();
    // ใครอยู่ในระยะ (ใกล้สุดก่อน)
    const near = [];
    for (const p of players().values()) {
      if (p.id === A.S.me) continue;
      const st = V.st.get(p.id); if (!st || !st.on) { if (V.peers.has(p.id)) drop(p.id, true); continue; }
      const d = dist(me, p); p.vd = d;
      if (V.peers.has(p.id)) { if (d > C.dropR) drop(p.id, true); continue; }
      if (d <= C.connectR) near.push(p);
    }
    near.sort((a, b) => a.vd - b.vd);
    for (const p of near) {
      if (V.peers.size >= C.maxPeers) break;
      if ((V.retry.get(p.id) || 0) > t) continue;
      if (A.S.me < p.id) call(p.id);   // id น้อยกว่าเป็นฝ่ายโทร · อีกฝ่ายรอรับ (ถ้ารอนานเกิน → ฝ่ายโทรลองใหม่เอง)
    }
    // ความดัง + ไฟพูด
    for (const pr of V.peers.values()) {
      const p = players().get(pr.id); if (!p) { drop(pr.id, true); continue; }
      const d = p.vd == null ? dist(me, p) : p.vd;
      let g = d <= C.hearFull ? 1 : d >= C.hearMax ? 0 : (1 - (d - C.hearFull) / (C.hearMax - C.hearFull)) ** 1.6;
      if (muted.has(pr.id)) g = 0;
      if (pr.gain && Math.abs(g - pr.vol) > 0.01) { pr.gain.gain.setTargetAtTime(g, V.ctx.currentTime, 0.12); pr.vol = g; }
      if (pr.an && p.el) {
        const lv = level(pr.an, pr.buf);
        if (lv > 0.035 && g > 0.02) pr.talkAt = now;
        p.el.classList.toggle('v-talk', now - pr.talkAt < 400);
      }
      if (!pr.gain && t - pr.at > 15000 && pr.pc.connectionState !== 'connected') { drop(pr.id, true); V.retry.set(pr.id, t + 6000); }
    }
    if (me.el) {
      let talk = false;
      if (V.mic && V.myAn) { const lv = level(V.myAn.an, V.myAn.buf); if (lv > 0.035) V.myTalk = now; talk = now - (V.myTalk || 0) < 400; }
      me.el.classList.toggle('v-talk', talk);
    }
  }

  /* ---------------- ข้อความจากเซิร์ฟเวอร์ ---------------- */
  function onMessage(m) {
    switch (m.type) {
      case 'calm:voice:ready': ready(m); break;
      case 'calm:voice:st': {
        if (m.id === A.S.me) break;
        if (!m.on) { V.st.delete(m.id); drop(m.id, false); } else V.st.set(m.id, { on: true, mic: Boolean(m.mic) });
        tag(players().get(m.id)); break;
      }
      case 'calm:voice:sig': onSig(m); break;
      case 'calm:voice:off': off(false); A.App().toast(m.message || 'ปิดคุยเสียงแล้ว', 'error'); break;
      case 'calm:voice:reported': A.App().toast('ส่งรายงานแล้ว และปิดเสียงคนนี้ให้แล้ว — ผู้ดูแลจะตรวจสอบ', 'success'); break;
      default: break;
    }
  }
  /** calm:error ที่เกี่ยวกับเสียง (คืน true ถ้าจัดการเอง) */
  function onError(m) {
    const c = m.code || '';
    if (c === 'VOICE_CONSENT') { consent(); return true; }
    if (c === 'VOICE_RESTRICTED' || c === 'VOICE_OFF') { off(false); A.App().toast(m.message || 'ใช้คุยเสียงไม่ได้ตอนนี้', 'error'); return true; }
    if (c === 'NOT_HEARD') { A.App().toast(m.message, 'error'); return true; }
    return false;
  }
  /** สถานะห้องใหม่ (เข้า/ต่อใหม่/ย้ายห้อง): ล้างสายเดิม แล้วขอเข้าคุยเสียงใหม่ถ้าเปิดอยู่ */
  function onState(players0) {
    for (const id of [...V.peers.keys()]) drop(id, false);
    V.st.clear();
    for (const q of players0 || []) if (q.v && q.id !== A.S.me) V.st.set(q.id, { on: true, mic: q.v === 2 });
    if (V.on) { const wasMic = V.mic; V.on = false; V.want = true; V.mic = wasMic; send('calm:voice:join', {}); }
    ui();
  }
  function onEnter(d) { if (d.v) V.st.set(d.id, { on: true, mic: d.v === 2 }); else V.st.delete(d.id); tag(players().get(d.id)); }
  function onLeave(id) { drop(id, false); V.st.delete(id); }

  /* ---------------- การ์ดผู้เล่น: ปิดเสียง/รายงานเสียง ---------------- */
  function cardHtml(id) {
    const st = V.st.get(id); if (!st || !st.on) return '';
    const m = muted.has(id);
    return `<div class="cl-card-voice"><span>${I(st.mic ? 'mic' : 'headphones', 'icon icon-sm')} ${st.mic ? 'เปิดไมค์อยู่' : 'ฟังอย่างเดียว'}</span>
      <button type="button" class="btn btn-ghost btn-sm" data-cl-vmute="${Number(id)}" aria-pressed="${m}">${I(m ? 'volume-2' : 'volume-x', 'icon icon-sm')} ${m ? 'เลิกปิดเสียง' : 'ปิดเสียงคนนี้'}</button>
      ${V.on ? `<button type="button" class="btn btn-ghost btn-sm" data-cl-vrep="${Number(id)}">${I('flag', 'icon icon-sm')} รายงานเสียง</button>` : ''}</div>`;
  }
  function toggleMute(id, btn) {
    id = Number(id);
    if (muted.has(id)) muted.delete(id); else muted.add(id);
    saveMuted(); tag(players().get(id)); V.lastTick = 0;
    if (btn) { const m = muted.has(id); btn.setAttribute('aria-pressed', String(m)); btn.innerHTML = `${I(m ? 'volume-2' : 'volume-x', 'icon icon-sm')} ${m ? 'เลิกปิดเสียง' : 'ปิดเสียงคนนี้'}`; }
    A.App().toast(muted.has(id) ? 'ปิดเสียงคนนี้แล้ว (เฉพาะในเครื่องคุณ)' : 'ได้ยินเสียงคนนี้แล้ว', 'info');
  }
  function reportForm(id, btn) {
    const box = btn.closest('.cl-card-voice'); if (!box || box.querySelector('.cl-repform')) return;
    box.insertAdjacentHTML('beforeend', `<div class="cl-repform"><select aria-label="เหตุผล"><option value="harassment">ก่อกวน/ด่าทอ</option><option value="personal_info">ขอ/เปิดเผยข้อมูลส่วนตัว</option><option value="spam">ส่งเสียงรบกวน/สแปม</option><option value="violence">รุนแรง</option><option value="other">อื่น ๆ</option></select>
      <button type="button" class="btn btn-danger btn-sm" data-cl-vrep-send="${Number(id)}">ส่งรายงาน</button></div>`);
  }
  function reportSend(id, btn) {
    id = Number(id);
    const sel = btn.parentElement.querySelector('select');
    send('calm:voice:report', { id, reason: sel ? sel.value : 'other' });
    if (!muted.has(id)) { muted.add(id); saveMuted(); tag(players().get(id)); V.lastTick = 0; }
    btn.parentElement.remove();
  }
  function onKey(e) {
    if (e.type !== 'keydown' || e.repeat || !V.on) return false;
    if ((e.key === 'v' || e.key === 'V') && !e.ctrlKey && !e.metaKey && !e.altKey) { micToggle(); return true; }
    return false;
  }
  function reset() { if (!A) return; off(false); if (V.ctx) { V.ctx.close().catch(() => {}); V.ctx = null; V.master = null; } }

  window.EQCalmVoice = { init, toggle, micToggle, onMessage, onError, onState, onEnter, onLeave, tick, tag, cardHtml, toggleMute, reportForm, reportSend, onKey, reset, isOn: () => V.on, _V: V };
}());
