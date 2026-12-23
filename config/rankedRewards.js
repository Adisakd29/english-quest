/*
  Ranked Quest — รางวัล (Cosmetic only · ห้าม Pay-to-win)
  ไม่มีรางวัลใดเพิ่มคะแนน เวลา ตอบง่ายขึ้น หรือได้เปรียบในเกม — เป็นของแสดงผลอย่างเดียว
*/
const { LEAGUES } = require('./leagues');

// ชื่อเรียก (Title) เมื่อไปถึง League ครั้งแรก — ไม่ใช้คำแรงค์เกมทั่วไป
const TITLES = {
  'trail-finch': 'นักเดินทางหน้าใหม่', 'swift-hare': 'นักวิ่งเหินลม', 'river-otter': 'นักคิดสายน้ำ',
  'crest-lynx': 'ผู้แสวงยอดผา', 'moon-wolf': 'นักวางแผนจันทรา', 'shadow-panther': 'นักยุทธ์เงามืด',
  'storm-falcon': 'ผู้มองไกลแห่งพายุ', 'crown-eagle': 'ผู้นำแห่งมงกุฎ', 'aurora-lion': 'ปราชญ์แสงเหนือ',
};

const SEASON_PLAN = {
  weeks: 10,                     // 8–12 สัปดาห์ (ข้อ 37)
  themes: ['The First Trail', 'Across the Wild', 'Rise of the Aurora'],
  fallbackTheme: 'The Endless Trail',
  frameFrom: 'moon-wolf',        // กรอบโปรไฟล์ประจำ League สำหรับคนที่ไปถึง Moon Wolf ขึ้นไปในซีซันนั้น
  auroraNameplate: { topN: 100, minQr: 5200 },   // Aurora Lion: นามเพลตสำหรับ Top N (config)
};

/*
  v1.37.0 รางวัลเฉพาะซีซัน (ของตกแต่งเท่านั้น · แจกตอนปิดซีซันนั้น · เพิ่มจากรางวัลปกติ ไม่แทนที่)
    frame  : กรอบโปรไฟล์ประจำซีซัน — ไปถึง League from ขึ้นไป (ลีกสูงสุดของซีซัน · โหมดใดก็ได้)
    titles : ฉายาประจำซีซัน — ไปถึง League from ขึ้นไป
    top    : Top Aurora Lion (เกณฑ์เดียวกับป้ายชื่อแสงเหนือ) ได้ฉายาเพิ่ม
    trail  : Wild Trail — ภารกิจประจำซีซัน (ดู config/rankedTrail.js) · ครบทุกจุดได้ frame ของ trail
*/
const SEASON_REWARDS = {
  s2: {
    theme: 'Across the Wild',
    frame: { id: 'frame:wild-s2', from: 'moon-wolf' },
    titles: [{ id: 'stitle:wild-pathfinder:s2', from: 'storm-falcon' }],
    top: { title: 'stitle:aurora-legend:s2' },
    trail: { frame: 'frame:trail-s2' },
  },
};
const SPECIAL = {
  'frame:wild-s2': { kind: 'frame', season: 's2', name: 'กรอบ Across the Wild', equip: 'frame' },
  'frame:trail-s2': { kind: 'frame', season: 's2', name: 'กรอบ Trailblazer S2', equip: 'frame' },
  'stitle:wild-pathfinder:s2': { kind: 'title', season: 's2', name: 'Wild Pathfinder', equip: 'title' },
  'stitle:aurora-legend:s2': { kind: 'title', season: 's2', name: 'Aurora Legend S2', equip: 'title' },
};

/** รางวัลที่ผู้เล่นจะได้ตอนปิดซีซัน (ใช้แสดงล่วงหน้า · ตรงกับ services/ranked/seasons.rollover) — highestOrder = ลีกสูงสุด (ทุกโหมด) */
function endRewardsPreview(slug, highestLeagueByMode, LEAGUE_BY_ID) {
  const out = [];
  const modes = Object.entries(highestLeagueByMode).filter(([, l]) => l);
  if (!modes.length) return out;
  for (const [, l] of modes) out.push(`season-badge:${slug}:${l}`);
  const best = modes.map(([, l]) => LEAGUE_BY_ID[l]).sort((a, b) => b.order - a.order)[0];
  if (best.order >= LEAGUE_BY_ID[SEASON_PLAN.frameFrom].order) out.push(`frame:${best.id}`);
  const sr = SEASON_REWARDS[slug];
  if (sr) {
    if (sr.frame && best.order >= LEAGUE_BY_ID[sr.frame.from].order) out.push(sr.frame.id);
    for (const t of sr.titles || []) if (best.order >= LEAGUE_BY_ID[t.from].order) out.push(t.id);
  }
  return [...new Set(out)];
}

/** รายละเอียดรางวัลจาก id (ใช้แสดงผล) */
function describe(id) {
  if (SPECIAL[id]) return { id, ...SPECIAL[id] };
  const [kind, a, b] = id.split(':');
  const leagueName = (lid) => (LEAGUES.find((l) => l.id === lid) || {}).name || lid;
  if (kind === 'title') return { id, kind, league: a, name: TITLES[a] || a, equip: 'title' };
  if (kind === 'frame') return { id, kind, league: a, name: `กรอบ${leagueName(a)}`, equip: 'frame' };
  if (kind === 'season-badge') return { id, kind, season: a, league: b, name: `${leagueName(b)} · ${a.toUpperCase()}` };
  if (kind === 'nameplate') return { id, kind, season: b, name: `ป้ายชื่อแสงเหนือ · ${String(b).toUpperCase()}`, equip: 'frame' };
  if (kind === 'apex') return { id, kind, name: 'ผู้ท้าชิงแสงเหนือ', equip: 'title' };
  return { id, kind, name: id };
}

/** v1.37.0 ลำดับซีซันจาก slug ('s2' → 2) · ฟีเจอร์ที่เปิดตั้งแต่ซีซันใด */
const seasonNumber = (slug) => { const m = /^s(\d+)$/.exec(String(slug || '')); return m ? Number(m[1]) : 0; };
const phraseQuestionsOn = (slug) => seasonNumber(slug) >= 2;   // ข้อ Collocations / Phrasal Verbs ใน Ranked (Season 2 ขึ้นไป)

module.exports = { TITLES, SEASON_PLAN, SEASON_REWARDS, describe, endRewardsPreview, seasonNumber, phraseQuestionsOn };
