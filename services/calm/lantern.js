/*
  v1.42.0 (แพตช์เดิม) ลอยโคมคืนที่ 31 ธ.ค. ในจุดพักใจ (config/events.js NEWYEAR.calmLantern)
  ขั้นตอน: เดินไปร้านโคม (เปิดเฉพาะ 17:00–24:00 คืน 31 ธ.ค. เวลาไทย — เลยเที่ยงคืนร้านปิด/หายจากแมป)
    → calm:lan:take   ได้โจทย์คำศัพท์ปีใหม่ 1 ข้อ (ความหมายภาษาไทย 4 ตัวเลือก · 30 วิ) — ตอบผิด/หมดเวลา = ข้อใหม่ ลองได้เรื่อย ๆ
    → calm:lan:ans    ถูก = ถือโคม + รายการคำอธิษฐาน (ชุดที่ตั้งไว้เท่านั้น — เด็กไม่ต้องพิมพ์ ไม่มีข้อความอิสระ)
    → calm:lan:release ที่ปลายสะพาน: โคมลอยขึ้นให้ทุกคนในห้องเห็น (ตำแหน่ง/เวลาจากเซิร์ฟเวอร์ → ทุกเครื่องเห็นตรงกัน)
  จำกัดคนละ 3 ดวง (นับในหน่วยความจำของเซิร์ฟเวอร์ — กิจกรรมคืนเดียว) · ไม่มีรางวัล Coin/EXP · ห้องละไม่เกิน 60 ดวงบนฟ้าพร้อมกัน
  ทุกจุดตัดสินด้วยนาฬิกาเซิร์ฟเวอร์ · ไม่มีข้อมูลส่วนตัวในข้อความที่ส่งถึงคนอื่น (ชื่อผู้ใช้ในเกมเท่านั้น — แบบเดียวกับชื่อบนหัวตัวละคร)
*/
const crypto = require('crypto');
const realtime = require('../../realtime');
const { NEWYEAR, NEWYEAR_WORDS } = require('../../config/events');

const L = NEWYEAR.calmLantern;
const FROM = Date.parse(L.from); const TO = Date.parse(L.to);
const WISH = Object.fromEntries(L.wishes.map((w) => [w.id, w]));
const ROOM_MAX = 60;
const used = new Map();   // uid -> จำนวนโคมที่ปล่อยแล้ว
let nowFn = () => Date.now();
const now = () => nowFn();

class LanternError extends Error { constructor(status, message, code) { super(message); this.status = status; this.code = code; } }
const isOpen = (t = now()) => t >= FROM && t < TO;
const left = (uid) => Math.max(0, L.perUser - (used.get(uid) || 0));

/** ข้อมูลที่ส่งให้หน้าเว็บตอนเข้าห้อง (เวลาเปิด–ปิด · ตำแหน่ง · คำอธิษฐาน · โคมที่กำลังลอยอยู่) */
function worldInfo(room, uid, hide = new Set(), t = now()) {
  if (t >= TO + L.riseSec * 1000 || t < FROM - 7 * 86400000) return null;   // ก่อนสัปดาห์นั้น/หลังโคมดวงสุดท้ายลับฟ้า = ไม่ส่งอะไร
  return { from: L.from, to: L.to, stall: L.stall, release: L.release, perUser: L.perUser, left: left(uid), riseSec: L.riseSec,
    wishes: L.wishes, lanterns: active(room, t).filter((l) => !hide.has(l.uid)) };   // ไม่แสดงโคมของคนที่บล็อกกัน (แบบเดียวกับแชต)
}
function active(room, t = now()) {
  room.lanterns = (room.lanterns || []).filter((l) => t - l.at < L.riseSec * 1000);
  return room.lanterns;
}
function question(p) {
  const pool = NEWYEAR_WORDS.filter(([en]) => !(p.lanUsed || []).includes(en));
  const src = pool.length >= 4 ? pool : NEWYEAR_WORDS;
  const [en, th] = src[crypto.randomInt(src.length)];
  const others = NEWYEAR_WORDS.filter((w) => w[0] !== en);
  const wrong = [];
  while (wrong.length < 3) { const w = others[crypto.randomInt(others.length)][1]; if (!wrong.includes(w)) wrong.push(w); }
  const choices = [...wrong]; const ans = crypto.randomInt(4); choices.splice(ans, 0, th);
  p.lanUsed = [...(p.lanUsed || []), en].slice(-20);
  return { en, choices, ans, at: now(), secs: L.quizSecs };
}
function sendAll(p, type, payload) { for (const s of p.sockets) realtime.send(s, type, payload); }

/** ctx = { p, room, nearPt, sendRoom } จาก services/calm/index.js */
function take({ p, nearPt }) {
  if (!isOpen()) throw new LanternError(403, now() < FROM ? 'ร้านโคมเปิด 17:00 น. คืนวันที่ 31 ธ.ค. นะ' : 'ร้านโคมปิดแล้ว — เจอกันปีหน้านะ', 'LAN_CLOSED');
  if (!left(p.id)) throw new LanternError(409, `ปล่อยโคมครบ ${L.perUser} ดวงแล้ว ขอบคุณที่มาร่วมลอยโคมนะ`, 'LAN_LIMIT');
  if (!nearPt(p, L.stall)) throw new LanternError(400, 'เดินไปที่ร้านโคมก่อนนะ', 'FAR');
  if (p.lan && p.lan.phase === 'hold') { sendAll(p, 'calm:lan:hold', { wishes: L.wishes, left: left(p.id) }); return; }
  const q = question(p); p.lan = { phase: 'quiz', q };
  sendAll(p, 'calm:lan:q', { en: q.en, choices: q.choices, secs: q.secs });
}
function answer({ p }, msg) {
  const lan = p.lan; if (!lan || lan.phase !== 'quiz') throw new LanternError(409, 'กดรับโคมที่ร้านก่อนนะ', 'LAN_NO_Q');
  if (!isOpen()) { p.lan = null; throw new LanternError(403, 'ร้านโคมปิดแล้ว', 'LAN_CLOSED'); }
  const i = Number(msg.i); const late = now() > lan.q.at + (lan.q.secs + 3) * 1000;
  if (Number.isInteger(i) && i === lan.q.ans && !late) {
    p.lan = { phase: 'hold' };
    sendAll(p, 'calm:lan:hold', { correct: true, word: lan.q.en, meaning: lan.q.choices[lan.q.ans], wishes: L.wishes, left: left(p.id) });
    return;
  }
  const q = question(p); p.lan = { phase: 'quiz', q };   // ผิด/หมดเวลา → ข้อใหม่ (ลองต่อได้)
  sendAll(p, 'calm:lan:q', { wrong: true, was: lan.q.en, meaning: lan.q.choices[lan.q.ans], late, en: q.en, choices: q.choices, secs: q.secs });
}
async function release({ p, room, nearPt, sendRoom }, msg) {
  if (!p.lan || p.lan.phase !== 'hold') throw new LanternError(409, 'รับโคมจากร้านก่อนนะ', 'LAN_NO_LANTERN');
  if (!isOpen()) { p.lan = null; throw new LanternError(403, 'ร้านโคมปิดแล้ว — หมดเวลาลอยโคม', 'LAN_CLOSED'); }
  const w = WISH[String(msg.wish || '')]; if (!w) throw new LanternError(400, 'เลือกคำอธิษฐานก่อนนะ', 'LAN_WISH');
  if (!nearPt(p, L.release)) throw new LanternError(400, 'เดินไปที่ปลายสะพานก่อนนะ', 'FAR');
  if (!left(p.id)) throw new LanternError(409, 'ปล่อยโคมครบแล้ว', 'LAN_LIMIT');
  used.set(p.id, (used.get(p.id) || 0) + 1); p.lan = null;
  const list = active(room);
  const lan = { id: crypto.randomBytes(4).toString('hex'), by: p.name, uid: p.id, wish: w.id, at: now(), seed: crypto.randomInt(1e6) };
  list.push(lan); if (list.length > ROOM_MAX) list.splice(0, list.length - ROOM_MAX);
  await sendRoom(room, 'calm:lantern', { lantern: lan }, { about: p.id });
  sendAll(p, 'calm:lan:done', { wish: w, left: left(p.id) });
}
function _reset() { used.clear(); }
function _setNow(fn) { nowFn = fn || (() => Date.now()); }

module.exports = { LanternError, isOpen, worldInfo, take, answer, release, left, CFG: L, _reset, _setNow };
