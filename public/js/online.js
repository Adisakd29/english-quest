/* =====================================================================
   v1.30.0 รางวัลออนไลน์ประจำวัน — สัญญาณ "กำลังใช้งาน" (window.EQOnline)
   นับเฉพาะเมื่อ "อยู่ในแอปจริง":
     - หน้าแอปแสดงอยู่ (ล็อกอินแล้ว) · แท็บไม่ถูกซ่อน · หน้าต่างเบราว์เซอร์/แอปเป็นหน้าต่างที่ใช้งานอยู่ (focus)
     - มีการแตะ/คลิก/พิมพ์/เลื่อนภายใน 3 นาที
   สลับไปแอปอื่น / แท็บอื่น / หน้าต่างอื่น / ล็อกหน้าจอ:
     - ส่งสัญญาณปิดช่วงทันที (นับเวลาก่อนออกจากแอป) แล้วหยุดส่ง
     - กลับมา → ส่งสัญญาณ start = เริ่มช่วงใหม่ เวลาที่อยู่นอกแอปไม่นับเลย
   หน้าเว็บส่งแค่สัญญาณ — เซิร์ฟเวอร์นับเวลาเอง (ส่งถี่/หลายแท็บไม่ทำให้นับเร็วขึ้น)
   ===================================================================== */
(function () {
  const BEAT_MS = 60 * 1000;
  const IDLE_MS = 3 * 60 * 1000;
  const TICK_MS = 10 * 1000;
  let lastActive = Date.now();
  let lastBeat = 0;
  let sending = false;
  let segment = false;     // อยู่ในช่วงนับต่อเนื่องหรือไม่ (false → สัญญาณถัดไปต้องเป็น start)
  let last = null;
  let beats = 0;
  const App = () => window.EQApp;

  // ล็อกอินอยู่ = หน้าแอปแสดงอยู่ (token อยู่ใน httpOnly cookie ตั้งแต่ v1.25.2 — สคริปต์อ่านไม่ได้ · เซิร์ฟเวอร์ตรวจสิทธิ์เองทุกครั้ง)
  const loggedIn = () => {
    const shell = document.getElementById('app-shell');
    return Boolean(shell && !shell.classList.contains('hidden'));
  };
  const active = () => Date.now() - lastActive < IDLE_MS;
  const inApp = () => document.visibilityState === 'visible' && (typeof document.hasFocus !== 'function' || document.hasFocus());
  const counting = () => Boolean(App()) && loggedIn() && inApp() && active();

  function announced(day) {
    try { return new Set(JSON.parse(sessionStorage.getItem(`eq_online_ann:${day}`) || '[]')); } catch (_) { return new Set(); }
  }
  function remember(day, set) { try { sessionStorage.setItem(`eq_online_ann:${day}`, JSON.stringify([...set])); } catch (_) { /* ไม่มี storage */ } }

  function handle(r) {
    last = r;
    if (window.EQLobby && window.EQLobby.updateOnline) window.EQLobby.updateOnline(r.quests);
    const ann = announced(r.day);
    const fresh = (r.ready || []).filter((id) => !ann.has(id));
    if (!fresh.length) return;
    fresh.forEach((id) => ann.add(id));
    remember(r.day, ann);
    const q = r.quests.find((x) => x.id === fresh[fresh.length - 1]);
    if (q && App().toast) {
      App().toast(`ออนไลน์ครบ ${q.goal} นาทีแล้ว — รับรางวัลได้ที่เควสต์ในหน้าแรก`, 'success',
        { action: { label: 'ไปรับ', onClick: () => App().navigateTo('home') } });
    }
  }

  async function send(start) {
    sending = true;
    lastBeat = Date.now();
    beats += 1;
    try { handle(await App().api('/online/beat', { method: 'POST', body: start ? { start: true } : {} })); segment = true; } catch (_) { /* ออฟไลน์/หมดเซสชัน — ลองใหม่รอบถัดไป */ } finally { sending = false; }
  }

  /** สัญญาณระหว่างใช้งาน (ทุก ~60 วิ) หรือเริ่มช่วงใหม่ทันที (force) */
  function maybeBeat(force) {
    if (sending || !counting()) return;
    if (!segment) { if (Date.now() - lastBeat >= 2000) send(true); return; }
    if (Date.now() - lastBeat >= BEAT_MS - 1500 || (force && Date.now() - lastBeat >= 15 * 1000)) send(false);
  }

  /** ออกจากแอป/หยุดใช้งาน → ปิดช่วง: นับเวลาจนถึงตอนนี้ครั้งสุดท้าย แล้วสัญญาณถัดไปต้องเริ่มช่วงใหม่ */
  function pause() {
    if (!segment) return;
    segment = false;
    if (!App() || !loggedIn() || Date.now() - lastBeat < 5000) return;
    lastBeat = Date.now();
    beats += 1;
    // keepalive: ส่งให้ถึงแม้หน้ากำลังถูกซ่อน/ปิด (cookie session + header กัน CSRF แบบเดียวกับ EQApp.api)
    fetch('/api/online/beat', { method: 'POST', keepalive: true, credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-EQ-CSRF': '1' }, body: '{}' })
      .then((r) => (r.ok ? r.json() : null)).then((r) => { if (r) handle(r); }).catch(() => {});
  }

  let throttle = 0;
  function poke() {
    const now = Date.now();
    if (now - throttle < 1000) return;
    throttle = now;
    lastActive = now;
    if (!segment) maybeBeat(true);   // กลับมาใช้งานหลังพัก → เริ่มช่วงใหม่ทันที
  }
  ['pointerdown', 'keydown', 'touchstart', 'wheel', 'scroll'].forEach((ev) => window.addEventListener(ev, poke, { passive: true, capture: true }));

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') { lastActive = Date.now(); maybeBeat(true); } else pause();
  });
  window.addEventListener('blur', () => { setTimeout(() => { if (!inApp()) pause(); }, 0); });   // สลับหน้าต่าง/แอป (เดสก์ท็อปที่แท็บยังแสดงอยู่)
  window.addEventListener('focus', () => { lastActive = Date.now(); maybeBeat(true); });
  window.addEventListener('pagehide', pause);
  setInterval(() => {
    if (segment && (!inApp() || !active())) { pause(); return; }   // กันกรณีพลาดเหตุการณ์ blur/hidden · ไม่ขยับเกิน 3 นาที
    maybeBeat(false);
  }, TICK_MS);
  setTimeout(() => maybeBeat(true), 3000);   // เปิดแอป → เริ่มช่วงนับ
  window.addEventListener('eq:screen', () => { if (!segment) maybeBeat(true); });   // หน้าแอปแสดงหลังล็อกอิน/โหลดช้า → เริ่มนับทันที

  window.EQOnline = { _state: () => ({ lastBeat, lastActive, segment, beats, last, inApp: inApp() }), _beat: () => maybeBeat(true) };
}());
