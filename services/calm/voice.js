/*
  v1.43.0 (แพตช์เดิม) คุยเสียงในจุดพักใจ — ได้ยินเฉพาะคนที่อยู่ใกล้ (ยิ่งไกลยิ่งเบา)
  · เสียงวิ่งตรงระหว่างเบราว์เซอร์ (WebRTC · เข้ารหัส DTLS-SRTP) หรือผ่าน TURN ของ Cloudflare เมื่อต่อตรงไม่ได้ — เซิร์ฟเวอร์เกมไม่เห็นและไม่อัดเสียง
  · เซิร์ฟเวอร์ทำแค่ "ส่งสัญญาณ" (offer/answer/ice) และบังคับกติกา:
      - ต้องยอมรับกติกาคุยเสียงก่อน (ครั้งแรก) · ถูกปิดแชท/ปิดไมค์อยู่ = ใช้เสียงไม่ได้
      - ส่งสัญญาณได้เฉพาะคนในห้องเดียวกันที่เปิดเสียงอยู่ · ไม่ได้บล็อกกัน · อยู่ในระยะ
      - ทุก 5 วิ ตรวจคู่ที่ต่อกันอยู่: บล็อกกัน/เดินห่างเกิน/ออกจากห้อง/ถูกปิดไมค์ → สั่งตัดสายทั้งสองฝั่ง
      - รายงานเสียง: ต้องเพิ่งได้ยินคนนั้นจริง (เคยต่อสายกันใน 15 นาที) · ผู้รายงานที่น่าเชื่อถือ 2 คนใน 1 ชม. → ปิดไมค์อัตโนมัติ 60 นาที (รอผู้ดูแลตรวจ)
  · ไม่มีข้อมูลส่วนตัวในข้อความสัญญาณ (มีแค่ id ผู้เล่นในห้อง · SDP · ICE candidate)
*/
const pool = require('../../config/db');
const mod = require('../moderation/chat');

const VCFG = {
  hearFull: 250,      // หน่วยฉาก (100 = 1 เมตรในฉาก 3 มิติ) — ใกล้กว่านี้ได้ยินเต็มเสียง
  hearMax: 900,       // ไกลกว่านี้ไม่ได้ยิน
  connectR: 1000,     // หน้าเว็บเริ่มต่อสายเมื่ออยู่ในระยะนี้
  dropR: 1250,        // หน้าเว็บตัดสายเมื่อห่างเกินนี้ · เซิร์ฟเวอร์ยอมส่งสัญญาณถึง dropR + slack (ตำแหน่งฝั่งเซิร์ฟเวอร์อาจช้ากว่าเล็กน้อย)
  slack: 250,
  maxPeers: 8,        // ต่อสายพร้อมกันได้สูงสุด (คนที่ใกล้ที่สุดก่อน)
  sigMax: 80, sigWindowMs: 10000,
  sdpMax: 12000, iceMax: 700,
  heardMs: 15 * 60 * 1000,
  autoReporters: 2, autoMinutes: 60,
  consentVersion: 1,
};
const TAG = '[จุดพักใจ · เสียง]';
class VoiceError extends Error { constructor(status, message, code) { super(message); this.status = status; this.code = code; } }

let H = null;   // ตัวช่วยจาก services/calm (posAt, sendRoom, related, realtime, rooms, where) — ใส่ตอน bind
function bind(helpers) { H = helpers; }

const dist = (a, b, now = Date.now()) => { const p = H.posAt(a, now); const q = H.posAt(b, now); return Math.hypot(p.x - q.x, (p.y - q.y) * 1.6); };
const sendTo = (p, type, payload) => { for (const s of p.sockets) H.realtime.send(s, type, payload); };
const pub = (p) => ({ id: p.id, on: Boolean(p.voice), mic: Boolean(p.voice && p.voice.mic) });

async function restricted(uid) {
  const act = await mod.activeRestrictions(uid);
  const r = act.find((x) => x.kind === 'voice' || x.kind === 'chat');
  return r || null;
}
async function hasConsent(uid) {
  const { rows } = await pool.query('SELECT version FROM calm_voice_consent WHERE user_id = $1', [uid]);
  return Boolean(rows[0] && rows[0].version >= VCFG.consentVersion);
}

async function join(ctx, msg = {}) {
  const { p, room } = ctx;
  const r = await restricted(p.id);
  if (r) throw new VoiceError(403, r.kind === 'voice' ? 'ไมค์ถูกปิดชั่วคราว — ยังพิมพ์แชทได้ตามปกติ' : 'ถูกปิดการแชทชั่วคราว จึงใช้คุยเสียงไม่ได้', 'VOICE_RESTRICTED');
  if (!(await hasConsent(p.id))) {
    if (msg.agree !== true) throw new VoiceError(400, 'ยอมรับกติกาคุยเสียงก่อนนะ', 'VOICE_CONSENT');
    await pool.query(`INSERT INTO calm_voice_consent (user_id, version) VALUES ($1, $2)
      ON CONFLICT (user_id) DO UPDATE SET version = EXCLUDED.version, agreed_at = NOW()`, [p.id, VCFG.consentVersion]);
  }
  const was = p.voice;
  p.voice = { mic: was ? was.mic : false, sig: [], links: was ? was.links : new Map(), heard: was ? was.heard : new Map(), at: Date.now() };
  const peers = [...room.players.values()].filter((q) => q.id !== p.id && q.voice && !H.related(p, q)).map(pub);
  sendTo(p, 'calm:voice:ready', { me: p.id, peers, cfg: { hearFull: VCFG.hearFull, hearMax: VCFG.hearMax, connectR: VCFG.connectR, dropR: VCFG.dropR, maxPeers: VCFG.maxPeers } });
  if (!was) await H.sendRoom(room, 'calm:voice:st', pub(p), { about: p.id });
}

async function leaveVoice(room, p, { notify = true, code = null, message = null } = {}) {
  if (!p.voice) return;
  for (const id of p.voice.links.keys()) unlink(room, p.id, id);
  p.voice = null;
  if (notify) await H.sendRoom(room, 'calm:voice:st', pub(p), { about: p.id });
  if (code) sendTo(p, 'calm:voice:off', { code, message });
}

function unlink(room, a, b) {
  const A = room.players.get(a); const B = room.players.get(b);
  if (A && A.voice) A.voice.links.delete(b);
  if (B && B.voice) B.voice.links.delete(a);
  if (A) sendTo(A, 'calm:voice:sig', { from: b, k: 'bye' });
  if (B) sendTo(B, 'calm:voice:sig', { from: a, k: 'bye' });
}

async function mic(ctx, msg) {
  const { p, room } = ctx;
  if (!p.voice) throw new VoiceError(409, 'เปิดเสียงก่อนนะ', 'VOICE_OFF');
  const on = msg.on === true;
  if (on) {
    const r = await restricted(p.id);
    if (r) { await leaveVoice(room, p, { code: 'VOICE_RESTRICTED', message: 'ไมค์ถูกปิดชั่วคราว' }); return; }
  }
  if (p.voice.mic === on) return;
  p.voice.mic = on;
  await H.sendRoom(room, 'calm:voice:st', pub(p), { about: p.id });
}

function sig(ctx, msg) {
  const { p, room } = ctx;
  if (!p.voice) throw new VoiceError(409, 'เปิดเสียงก่อนนะ', 'VOICE_OFF');
  const now = Date.now();
  const v = p.voice; v.sig = v.sig.filter((t) => now - t < VCFG.sigWindowMs);
  if (v.sig.length >= VCFG.sigMax) return;   // เงียบ ๆ (ICE เยอะชั่วครู่ได้ แต่ไม่ให้ท่วม)
  v.sig.push(now);
  const to = Number(msg.to); const k = String(msg.k || '');
  const q = Number.isInteger(to) ? room.players.get(to) : null;
  if (!q || q.id === p.id) return;
  if (k === 'bye') { if (v.links.has(q.id) || (q.voice && q.voice.links.has(p.id))) unlink(room, p.id, q.id); else sendTo(q, 'calm:voice:sig', { from: p.id, k: 'bye' }); return; }
  if (!q.voice || H.related(p, q)) return;
  if (dist(p, q, now) > VCFG.dropR + VCFG.slack) return;
  const out = { from: p.id, k };
  if (k === 'offer' || k === 'answer') {
    if (typeof msg.sdp !== 'string' || msg.sdp.length > VCFG.sdpMax || !/^v=0\r?\n/.test(msg.sdp)) return;
    if (k === 'offer' && !(p.id < q.id)) return;   // คนที่ id น้อยกว่าเป็นฝ่ายโทร (กันชนกัน)
    out.sdp = msg.sdp;
    if (k === 'answer') {   // รับสายแล้ว = ต่อกันจริง (ใช้ตรวจระยะ/บล็อก/สิทธิ์รายงาน)
      v.links.set(q.id, now); q.voice.links.set(p.id, now);
      v.heard.set(q.id, now); q.voice.heard.set(p.id, now);
    }
  } else if (k === 'ice') {
    const c = msg.c;
    if (!c || typeof c !== 'object' || typeof c.candidate !== 'string' || c.candidate.length > VCFG.iceMax) return;
    out.c = { candidate: c.candidate, sdpMid: c.sdpMid == null ? null : String(c.sdpMid).slice(0, 16), sdpMLineIndex: Number.isInteger(c.sdpMLineIndex) ? c.sdpMLineIndex : null };
  } else return;
  sendTo(q, 'calm:voice:sig', out);
}

/** ตรวจคู่ที่ต่อสายกันอยู่ (เรียกจาก tick ทุก 5 วิ) */
function sweep(room, now = Date.now()) {
  for (const p of room.players.values()) {
    if (!p.voice) continue;
    for (const [k, t] of p.voice.heard) if (now - t > VCFG.heardMs) p.voice.heard.delete(k);
    for (const id of [...p.voice.links.keys()]) {
      const q = room.players.get(id);
      if (!q || !q.voice) { p.voice.links.delete(id); sendTo(p, 'calm:voice:sig', { from: id, k: 'bye' }); continue; }
      if (H.related(p, q) || dist(p, q, now) > VCFG.dropR + VCFG.slack * 2) { unlink(room, p.id, id); continue; }
      p.voice.heard.set(id, now);
    }
  }
}

const TRUSTED = `u.created_at < NOW() - INTERVAL '3 days'
  AND NOT EXISTS (SELECT 1 FROM world_restrictions wr WHERE wr.user_id = u.id AND wr.lifted_at IS NULL AND wr.ends_at > NOW())`;
const REASONS = ['harassment', 'spam', 'personal_info', 'violence', 'other'];
async function report(ctx, msg) {
  const { p, room } = ctx;
  const id = Number(msg.id);
  if (!Number.isInteger(id) || id === p.id) throw new VoiceError(400, 'รายงานไม่ได้', 'BAD_INPUT');
  const heardAt = p.voice && p.voice.heard.get(id);
  const q = room.players.get(id);
  if (!heardAt && !(q && q.voice && q.voice.links.has(p.id))) throw new VoiceError(400, 'รายงานเสียงได้เฉพาะคนที่เพิ่งได้ยินเสียง', 'NOT_HEARD');
  const why = REASONS.includes(msg.reason) ? msg.reason : 'other';
  const out = await mod.report({ reporterId: p.id, reportedId: id, reason: why, details: `${TAG} ห้อง ${room.n} — ไม่มีการอัดเสียง (ผู้ดูแลดูจากจำนวนผู้รายงาน/ประวัติ)`, roomId: room.id });
  if (out.limited) throw new VoiceError(429, 'รายงานบ่อยเกินไป ลองใหม่ภายหลัง', 'RATE');
  const { rows } = await pool.query(
    `SELECT COUNT(DISTINCT r.reporter_id)::int AS n FROM user_reports r JOIN users u ON u.id = r.reporter_id
      WHERE r.reported_id = $1 AND r.details LIKE $2 AND r.created_at > NOW() - INTERVAL '1 hour' AND ${TRUSTED}`, [id, `${TAG}%`]);
  let auto = false;
  if (rows[0].n >= VCFG.autoReporters && !(await mod.activeRestrictions(id)).some((x) => x.kind === 'voice')) {
    await mod.restrict(id, 'voice', VCFG.autoMinutes, 'อัตโนมัติ: ถูกรายงานเรื่องเสียงจากผู้เล่นหลายคน (รอผู้ดูแลตรวจ)', { reportId: out.id });
    auto = true;
  }
  if (auto || out.auto) await kick(id);
  sendTo(p, 'calm:voice:reported', { id });
}

/** ถูกจำกัดสิทธิ์ (อัตโนมัติ/ผู้ดูแล) → ปิดเสียงทันทีถ้าอยู่ในจุดพักใจ */
async function kick(uid) {
  if (!H) return;
  const room = H.rooms.get(H.where.get(Number(uid))); const p = room && room.players.get(Number(uid));
  if (p && p.voice) await leaveVoice(room, p, { code: 'VOICE_RESTRICTED', message: 'ไมค์ถูกปิดชั่วคราว — ยังพิมพ์แชทได้ (ถ้าไม่ได้ถูกปิดแชท)' });
}

async function handle(ctx, msg) {
  switch (msg.type) {
    case 'calm:voice:join': return join(ctx, msg);
    case 'calm:voice:leave': return leaveVoice(ctx.room, ctx.p);
    case 'calm:voice:mic': return mic(ctx, msg);
    case 'calm:voice:sig': return sig(ctx, msg);
    case 'calm:voice:report': return report(ctx, msg);
    default: return null;
  }
}

/* ---------- ICE servers (STUN/TURN) — key อยู่ฝั่งเซิร์ฟเวอร์เท่านั้น · หน้าเว็บได้แค่ credential อายุสั้น ---------- */
const STUN_ONLY = [{ urls: ['stun:stun.cloudflare.com:3478'] }];
const iceCache = new Map();   // uid -> { at, servers }
const ICE_TTL = 86400; const ICE_REUSE_MS = 6 * 3600 * 1000;
function turnConfigured() { return Boolean(process.env.CF_TURN_KEY_ID && process.env.CF_TURN_KEY_API_TOKEN); }
function cleanServers(list) {
  const arr = Array.isArray(list) ? list : list ? [list] : [];
  return arr.map((s) => {
    const urls = (Array.isArray(s.urls) ? s.urls : [s.urls]).filter((u) => typeof u === 'string' && /^(stun|turns?):/.test(u) && !/:53(\?|$)/.test(u));
    if (!urls.length) return null;
    const o = { urls };
    if (s.username) o.username = String(s.username); if (s.credential) o.credential = String(s.credential);
    return o;
  }).filter(Boolean);
}
async function iceServers(uid, { fetchImpl = globalThis.fetch } = {}) {
  if (!turnConfigured()) return { iceServers: STUN_ONLY, turn: false };
  const c = iceCache.get(uid);
  if (c && Date.now() - c.at < ICE_REUSE_MS) return { iceServers: c.servers, turn: true };
  try {
    const r = await fetchImpl(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(process.env.CF_TURN_KEY_ID)}/credentials/generate-ice-servers`, {
      method: 'POST', headers: { Authorization: `Bearer ${process.env.CF_TURN_KEY_API_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ttl: ICE_TTL, customIdentifier: `u${Number(uid)}` }), signal: AbortSignal.timeout(5000),
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const j = await r.json();
    const servers = cleanServers(j.iceServers);
    if (!servers.some((s) => s.urls.some((u) => /^turns?:/.test(u)))) throw new Error('no turn');
    iceCache.set(uid, { at: Date.now(), servers });
    if (iceCache.size > 5000) iceCache.delete(iceCache.keys().next().value);
    return { iceServers: servers, turn: true };
  } catch (e) {
    console.error('[calm/voice/turn]', e.message);   // ไม่ log key/credential
    return { iceServers: STUN_ONLY, turn: false };
  }
}

function _reset() { iceCache.clear(); }
module.exports = { VCFG, VoiceError, bind, handle, sweep, kick, leaveVoice, pub, iceServers, turnConfigured, cleanServers, TAG, _reset };
