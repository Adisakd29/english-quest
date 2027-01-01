/*
  สร้าง public/assets/icons/icons.svg (SVG sprite) จาก Lucide (ISC License)
    node scripts/build-icons.js
  ใช้ในหน้าเว็บ: <svg class="icon" aria-hidden="true"><use href="/assets/icons/icons.svg#house"></use></svg>
  ระบบไอคอนเดียวทั้งเว็บ — เพิ่มไอคอนใหม่ให้เพิ่มชื่อใน ICONS แล้วรันใหม่
*/
const fs = require('fs');
const path = require('path');

const ICONS = [
  // เมนูหลัก / ทั่วไป
  'house', 'book-open', 'rotate-ccw', 'gamepad-2', 'user-round', 'log-out', 'log-in', 'trophy', 'users', 'users-round',
  'swords', 'search', 'target', 'flame', 'chevron-right', 'chevron-left', 'arrow-left', 'arrow-up-right', 'play', 'settings',
  'shield-check', 'scan-face', 'book-a', 'bookmark', 'bookmark-check', 'arrow-down-a-z', 'calendar-days', 'book-open-check', 'shuffle', 'funnel', 'heart', 'globe', 'ellipsis', 'message-circle-off', 'shield-alert', 'trash-2', 'user', 'arrow-down', 'languages', 'headphones', 'sparkles', 'sliders-horizontal', 'x', 'plus', 'copy', 'camera', 'send', 'pipette', 'keyboard', 'shield-off', 'snail', 'party-popper', 'audio-lines', 'skip-forward',
  // สถานะ / feedback
  'check', 'circle-check', 'circle-x', 'circle-alert', 'triangle-alert', 'info', 'lock', 'lock-open', 'hourglass',
  'loader-circle', 'wifi-off', 'refresh-cw', 'flag', 'ban', 'user-plus', 'user-check', 'user-x', 'mail', 'mail-check',
  'volume-2', 'lightbulb', 'clock', 'timer', 'list-checks', 'eye', 'pencil-line', 'file-pen-line', 'wrench', 'library',
  'compass', 'crown', 'award', 'medal', 'star', 'circle-help', 'message-circle', 'message-square-text',
  'infinity', 'heart-crack', 'frame', 'message-square',   // v1.21.0 Endless · กรอบโปรไฟล์/แชท
  // หมวดคำศัพท์ (topic)
  'utensils', 'building-2', 'map', 'heart-pulse', 'zap', 'palette', 'smile', 'leaf', 'briefcase', 'brain', 'package', 'book',
  // บทแกรมม่า
  'box', 'type', 'gauge', 'link', 'hand-helping', 'scale', 'arrow-left-right', 'git-branch', 'map-pin', 'combine', 'chart-column',
  // โหมดข้อสอบแกรมม่า
  'sprout', 'trees', 'mountain', 'graduation-cap',
  // Ranked Battle: เสียง / ออกจากเกม / การเชื่อมต่อ
  'volume-x', 'volume-1', 'music', 'door-open', 'shield', 'wifi',
  // ลิงก์สนับสนุนผู้พัฒนา
  'coffee', 'mic', 'mic-off', 'message-circle-more', 'external-link',
  // Learn Grammar A1–C1
  'chevron-down', 'chevron-up',
  // กิจกรรม Halloween / ธีม
  'calendar', 'gift', 'moon',
  // Avatar / Coin / Shop (v1.8.0)
  'shirt', 'coins', 'shopping-bag', 'store', 'wand-sparkles', 'history', 'backpack', 'glasses', 'save', 'undo-2', 'layers', 'arrow-down-up', 'image', 'footprints', 'rotate-cw', 'zoom-in', 'zoom-out', 'locate-fixed', 'eye-off',
  // v1.10.0 Phase 5: Graded Reading & Listening
  'pause', 'file-text', 'bell', 'ellipsis',
  // v1.17.0 Flashcard ดาวน์โหลด
  'download', 'printer', 'smartphone', 'images', 'hand',
  // v1.17.0 Event Carousel + แชทโลกใน Lobby
  'badge-check', 'bell-off', 'circle-pause', 'circle-play', 'message-square-text',
  'snowflake', 'calendar-check', 'calendar-x',   // v1.18.0 Streak
  'eraser', 'paintbrush', 'share-2', 'bookmark-plus',   // v1.20.0 วาดทายศัพท์ (คงไว้: ใช้ในส่วนอื่นได้)
  'delete',   // v1.27.0 Spelling Strike ปุ่มลบตัวอักษร
  'fish',   // v1.41.0 จุดพักใจ: ตกปลา
  'cpu', 'grid-3x3', 'maximize', 'minus', 'pencil',
  'droplet', 'shovel', 'carrot',   // v1.41.5 (แพตช์เดิม) แปลงผักจุดพักใจ
  'gem',   // v1.42.0 (แพตช์เดิม) ฉายาขั้นเพชร
  'wind', 'sailboat', 'flower-2',   // v1.42.0 (แพตช์เดิม) มินิเกมจุดพักใจ
  // เคยเพิ่มเข้า icons.svg โดยตรง (ใช้งานอยู่) — ใส่ในรายการเพื่อไม่ให้หายเมื่อสร้างใหม่
];
const SRC = path.join(__dirname, '..', 'node_modules', 'lucide-static', 'icons');
const OUT = path.join(__dirname, '..', 'public', 'assets', 'icons', 'icons.svg');

const symbols = ICONS.map((name) => {
  const svg = fs.readFileSync(path.join(SRC, `${name}.svg`), 'utf8');
  const inner = svg.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').trim();
  return `<symbol id="${name}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${inner}</symbol>`;
});
const header = '<!-- Lucide icons (ISC License, https://lucide.dev) — สร้างโดย scripts/build-icons.js -->';
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, `<svg xmlns="http://www.w3.org/2000/svg">${header}\n${symbols.join('\n')}\n</svg>\n`);
console.log(`สร้าง ${path.relative(process.cwd(), OUT)}: ${ICONS.length} ไอคอน, ${fs.statSync(OUT).size} bytes`);

// v1.10.0 Phase 5: อัปเดตรายชื่อ ICON_NAMES ใน public/js/graphics.js ให้ตรงกับ sprite อัตโนมัติ
// (เดิมเขียนมือ — ลืมเพิ่มแล้วไอคอนใหม่กลายเป็น sparkles)
const GFX = path.join(__dirname, '..', 'public', 'js', 'graphics.js');
const lines = []; let cur = '';
for (const n of ICONS) { if (cur.length + n.length + 1 > 118) { lines.push(cur); cur = ''; } cur += `${n} `; }
lines.push(cur.trimEnd());
const gsrc = fs.readFileSync(GFX, 'utf8');
const re = /  const ICON_NAMES = new Set\(\([\s\S]*?\)\.split\(' '\)\);/;
if (!re.test(gsrc)) throw new Error('ไม่พบ ICON_NAMES ใน graphics.js');
fs.writeFileSync(GFX, gsrc.replace(re, `  const ICON_NAMES = new Set((${lines.map((l) => `'${l}'`).join(' +\n    ')}).split(' '));`));
console.log(`อัปเดต ICON_NAMES ใน public/js/graphics.js (${ICONS.length} ชื่อ)`);
