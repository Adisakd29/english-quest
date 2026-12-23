/*
  v1.37.0 Wild Trail — ภารกิจประจำซีซัน (ของตกแต่ง + EXP เล็กน้อย · ไม่มีเหรียญ · ไม่มีผลกับแต้มแรงค์)
  เส้นทาง 9 จุด = 9 ดินแดนบนแผนที่ Ranked (config/leagues.js region) · ผ่านได้ด้วยการเล่นจริงเท่านั้น
  ความคืบหน้าคำนวณจากฐานข้อมูลทุกครั้ง (services/ranked/trail.js):
    matches      แมตช์ Ranked ที่จบ (ไม่นับโหมดฝึก) · ทุกโหมด รวมทีม
    wins         แมตช์ที่ชนะ
    grammarWins  ชนะในโหมด Grammar
    teamMatches  แมตช์ทีม 2v2 ที่จบ
    divisionUps  ขึ้น Division หรือเลื่อน League (rank_history)
    streak       ตอบถูกติดกันสูงสุดในแมตช์เดียว
    days         จำนวนวันที่ต่างกัน (เวลาไทย) ที่เล่นจบอย่างน้อย 1 แมตช์
  แมตช์ที่ระบบความโปร่งใสตรวจพบ (ranked_integrity_flags) ไม่นับ
  ห้ามเปลี่ยน id ของจุดที่ปล่อยแล้ว (ผู้เล่นรับรางวัลไว้)
*/
'use strict';
const TRAILS = {
  s2: {
    name: 'Wild Trail',
    expPerStep: 40,
    frameAt: 8,   // v1.37.1 รับครบ 8 จาก 9 จุดก็ได้กรอบ (จุดเล่นทีม 2v2 ต้องมีเพื่อนออนไลน์ — ไม่ให้เป็นเงื่อนไขบังคับ)
    steps: [
      { id: 's2-meadow', region: 'trail-finch', metric: 'matches', goal: 5, label: 'เล่น Ranked ให้จบ 5 แมตช์' },
      { id: 's2-grass', region: 'swift-hare', metric: 'streak', goal: 8, label: 'ตอบถูกติดกัน 8 ข้อในแมตช์เดียว' },
      { id: 's2-stream', region: 'river-otter', metric: 'days', goal: 5, label: 'เล่น Ranked ใน 5 วันที่ต่างกัน' },
      { id: 's2-cliff', region: 'crest-lynx', metric: 'grammarWins', goal: 5, label: 'ชนะในโหมด Grammar 5 แมตช์' },
      { id: 's2-pine', region: 'moon-wolf', metric: 'matches', goal: 15, label: 'เล่น Ranked ให้จบ 15 แมตช์' },
      { id: 's2-jungle', region: 'shadow-panther', metric: 'divisionUps', goal: 2, label: 'ขึ้น Division หรือเลื่อน League 2 ครั้ง' },
      { id: 's2-storm', region: 'storm-falcon', metric: 'teamMatches', goal: 3, label: 'เล่นทีม 2v2 ให้จบ 3 แมตช์' },
      { id: 's2-fort', region: 'crown-eagle', metric: 'wins', goal: 10, label: 'ชนะ Ranked 10 แมตช์ (โหมดใดก็ได้)' },
      { id: 's2-aurora', region: 'aurora-lion', metric: 'matches', goal: 30, label: 'เล่น Ranked ให้จบ 30 แมตช์' },
    ],
  },
};
const trailOf = (slug) => TRAILS[slug] || null;
module.exports = { TRAILS, trailOf };
