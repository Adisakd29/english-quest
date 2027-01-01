/*
  v1.21.0 ของตกแต่ง: กรอบโปรไฟล์ (pframe) + กรอบแชท (cframe) — ค่ากลางที่เดียว
  - ราคา/เงื่อนไขอ่านจากไฟล์นี้ฝั่งเซิร์ฟเวอร์เท่านั้น (หน้าเว็บส่งราคาเองไม่ได้)
  - source 'shop'  = ซื้อด้วย Coin · source 'level' = ได้จากรางวัลทุก 10 เลเวลเท่านั้น (ซื้อไม่ได้)
  - เป็นของตกแต่งล้วน: ไม่เพิ่ม EXP / คะแนน / พลังใด ๆ
  - ลวดลายออกแบบเองทั้งหมด (สร้างเป็น SVG ด้วย scripts/build-frames.js · กรอบแชทเป็น CSS ใน public/css/cosmetics.css)

  ราคาเทียบกับรายได้ Coin (~300–450/สัปดาห์ ดู config/coinRewards.js):
    common 120 (~2 วัน) · rare 300 (~1 สัปดาห์) · epic 700 (~2 สัปดาห์) · legendary 1500 (~1 เดือน)
*/
const PRICE = { common: 120, rare: 300, epic: 700, legendary: 1500 };
const RARITY_TH = { common: 'ทั่วไป', rare: 'หายาก', epic: 'มหากาพย์', legendary: 'ตำนาน', level: 'รางวัลเลเวล', retired: 'รุ่นแรก' };   // event = ได้จากกิจกรรม (แสดงเฉพาะผู้ที่มีแล้ว)

/* ring: สีวง (ไล่เฉด) · orn: ลวดลายบนวง { t: dot|star|petal|leaf|wave|ray|gem|spark|crown, n: จำนวน, c: สี } · badge: ตัวเลขเลเวลที่ฐานกรอบ */
const PROFILE_FRAMES = [
  // ---- ร้านค้า: คอลเลกชันน่ารัก (v1.21.0 ตามคำขอ "อยากได้กรอบแบบน่ารักๆ" · "เอาแทนอันเก่า") — สไตล์สติกเกอร์พาสเทล ออกแบบเอง ไม่ใช่ตัวละครของใคร ----
  { id: 'pf_cute_cat', nameTh: 'หูแมวเหมียว', rarity: 'common', col: 'cute' },
  { id: 'pf_cute_bunny', nameTh: 'กระต่ายน้อย', rarity: 'common', col: 'cute' },
  { id: 'pf_cute_bear', nameTh: 'หมีขนนุ่ม', rarity: 'rare', col: 'cute' },
  { id: 'pf_cute_candy', nameTh: 'ลูกกวาดหวานใจ', rarity: 'rare', col: 'cute' },
  { id: 'pf_cute_cloud', nameTh: 'ปุยเมฆสายรุ้ง', rarity: 'rare', col: 'cute' },
  { id: 'pf_cute_berry', nameTh: 'สตรอว์เบอร์รี', rarity: 'rare', col: 'cute' },
  { id: 'pf_cute_heart', nameTh: 'หัวใจโบว์ชมพู', rarity: 'epic', col: 'cute' },
  { id: 'pf_cute_chick', nameTh: 'ลูกเจี๊ยบ', rarity: 'epic', col: 'cute' },
  // ---- รุ่นแรก (เลิกขายแล้ว 13 พ.ย. 2569 — แทนด้วยคอลเลกชันน่ารัก) ----
  // คนที่ซื้อ/ใส่ไว้แล้วยังมีและใส่ได้ตามเดิม (ห้ามลบ id ออก ไม่งั้นกรอบที่ใส่อยู่จะหายไป) · ไม่แสดงในร้าน · ซื้อใหม่ไม่ได้
  { id: 'pf_mint', nameTh: 'วงมิ้นต์', rarity: 'common', retired: true },
  { id: 'pf_sunset', nameTh: 'ตะวันลับฟ้า', rarity: 'common', retired: true },
  { id: 'pf_ocean', nameTh: 'คลื่นทะเล', rarity: 'rare', retired: true },
  { id: 'pf_sakura', nameTh: 'ซากุระ', rarity: 'rare', retired: true },
  { id: 'pf_starlight', nameTh: 'แสงดาว', rarity: 'rare', retired: true },
  { id: 'pf_jade', nameTh: 'ใบหยก', rarity: 'epic', retired: true },
  { id: 'pf_galaxy', nameTh: 'กาแล็กซี', rarity: 'epic', retired: true },
  { id: 'pf_sun', nameTh: 'สุริยะทอง', rarity: 'legendary', retired: true },
  // ---- v1.25.0 Christmas 2026 (event) — ได้จากของขวัญต้อนรับ / แลกด้วย Snowflake Token ในร้านคริสต์มาส (ซื้อด้วย Coin ไม่ได้) ----
  { id: 'pf_xm26_holly', nameTh: 'ใบฮอลลี่หิมะ', rarity: 'rare', event: 'christmas-2026', col: 'christmas' },
  { id: 'pf_xm26_wreath', nameTh: 'พวงหรีดคริสต์มาส', rarity: 'epic', event: 'christmas-2026', col: 'christmas', anim: 'wreath' },   // v1.40.0 วิบวับ
  // ---- v1.27.0 World Raid Boss (event) — ได้จากการร่วมล้มบอส (ซื้อด้วย Coin ไม่ได้) ----
  { id: 'pf_raid_flame', nameTh: 'Flame Hunter Frame', rarity: 'epic', event: 'raid-boss', col: 'raid', anim: 'flicker' },
  { id: 'pf_raid_frost', nameTh: 'Frost Crystal Frame', rarity: 'epic', event: 'raid-boss', col: 'raid', anim: 'sparkle', animColor: '#BFEFFF' },
  // ---- v1.34.0 IPA Quest (Achievement) — ซื้อด้วย Coin ไม่ได้ ----
  { id: 'pf_ipa_scholar', nameTh: 'IPA Scholar Frame', rarity: 'epic', event: 'ipa-quest', col: 'ipa' },
  { id: 'pf_ipa_legend', nameTh: 'Phonetic Legend Frame', rarity: 'legendary', event: 'ipa-quest', col: 'ipa', anim: 'orbit', animColor: '#FDE68A' },
  // ---- v1.35.0 Christmas Collection 2569 — ขายใน Coin Shop ช่วงเทศกาล (sale: services/seasonSale.js) · ซื้อแล้วถาวร ----
  { id: 'pf_xc69_lights', nameTh: 'Christmas Lights', rarity: 'epic', price: 550, sale: 'xmas2569', col: 'xmas2569', anim: 'lights' },
  { id: 'pf_xc69_goldflake', nameTh: 'Golden Snowflake', rarity: 'rare', price: 450, sale: 'xmas2569', col: 'xmas2569', anim: 'sparkle', animColor: '#FFF1B0' },
  // ---- v1.42.0 ปีใหม่ 2570 (event) — ได้จากการจุดโคมอธิษฐานครบ 7 ดวง (ซื้อด้วย Coin ไม่ได้) ----
  { id: 'pf_ny27_lantern', nameTh: 'Wish Lantern', rarity: 'epic', event: 'newyear-2027', col: 'newyear2570', anim: 'lanterns' },
  // ---- v1.43.0 New Year 2570 "A New Chapter" (event new-year-2570) — ของขวัญต้อนรับใน Event Hub (ซื้อด้วย Coin ไม่ได้) ----
  { id: 'pf_ny70_midnight', nameTh: 'Midnight 2570', rarity: 'rare', event: 'new-year-2570', col: 'newyear2570', anim: 'fireworks', animColor: '#FFE9A8' },   // v1.43.0 (รอบ 6) เอฟเฟกต์โปรไฟล์: พลุแตกรอบกรอบ
  { id: 'pf_ny70_chronos', nameTh: 'Chronos Frame', rarity: 'legendary', event: 'raid-boss', col: 'newyear2570', anim: 'orbit', animColor: '#FFE27A' },   // รางวัลล้มบอส Chronos (World Raid ช่วงปีใหม่ 2570)
  // ---- รางวัลเลเวล (ซื้อไม่ได้) ----
  { id: 'pf_lv10', nameTh: 'ทองแดง Lv.10', level: 10, ring: ['#F0B48A', '#9A5B34'], w: 7, orn: { t: 'dot', n: 6, c: '#FFE4D2' }, badge: '10' },
  { id: 'pf_lv20', nameTh: 'เงิน Lv.20', level: 20, ring: ['#F1F5F9', '#94A3B8', '#E2E8F0'], w: 7, orn: { t: 'gem', n: 4, c: '#FFFFFF', s: '#64748B' }, badge: '20' },
  { id: 'pf_lv30', nameTh: 'ทอง Lv.30', level: 30, ring: ['#FDE68A', '#CA8A04'], w: 7, orn: { t: 'star', n: 4, c: '#FFFBEB' }, badge: '30' },
  { id: 'pf_lv40', nameTh: 'มรกต Lv.40', level: 40, ring: ['#6EE7B7', '#047857'], w: 8, orn: { t: 'gem', n: 6, c: '#D1FAE5', s: '#065F46' }, badge: '40' },
  { id: 'pf_lv50', nameTh: 'ไพลิน Lv.50', level: 50, ring: ['#93C5FD', '#1E40AF'], w: 8, orn: { t: 'leaf', n: 12, c: '#DBEAFE', s: '#1E3A8A' }, badge: '50' },
  { id: 'pf_lv60', nameTh: 'ทับทิม Lv.60', level: 60, ring: ['#FCA5A5', '#B91C1C'], w: 8, orn: { t: 'gem', n: 8, c: '#FEE2E2', s: '#7F1D1D' }, badge: '60' },
  { id: 'pf_lv70', nameTh: 'อเมทิสต์ Lv.70', level: 70, ring: ['#D8B4FE', '#7E22CE'], w: 8, orn: { t: 'spark', n: 8, c: '#FAF5FF' }, badge: '70' },
  { id: 'pf_lv80', nameTh: 'เพชร Lv.80', level: 80, ring: ['#A5F3FC', '#0E7490', '#E0F2FE'], w: 8, orn: { t: 'gem', n: 10, c: '#ECFEFF', s: '#155E75' }, badge: '80', anim: 'sparkle', animColor: '#CFFAFE' },
  { id: 'pf_lv90', nameTh: 'นิลทอง Lv.90', level: 90, ring: ['#334155', '#0F172A'], w: 9, orn: { t: 'ray', n: 16, c: '#FCD34D', s: '#92400E' }, badge: '90', anim: 'orbit', animColor: '#FCD34D' },
  { id: 'pf_lv100', nameTh: 'ตำนาน Lv.100', level: 100, ring: ['#F87171', '#FBBF24', '#34D399', '#60A5FA', '#A78BFA'], w: 9, orn: { t: 'crown', n: 1, c: '#FDE047', s: '#A16207' }, badge: '100', anim: 'sparkle', animColor: '#FDE047' },
];

/* กรอบแชท: สีขอบไล่เฉด + สีพื้น (โทนอ่อน) + ลายมุมขวาบน · CSS อยู่ใน public/css/cosmetics.css (สร้างจากรายการนี้ด้วย scripts/build-frames.js) */
const CHAT_FRAMES = [
  // ---- คอลเลกชันน่ารัก ----
  { id: 'cf_cute_candy', nameTh: 'ลูกกวาดหวานใจ', rarity: 'common', col: 'cute', ring: ['#F9A8D4', '#FFFFFF'], ringCss: 'repeating-linear-gradient(135deg, #F472B6 0 6px, #FFFFFF 6px 12px)', tint: '#EC4899', orn: 'heart' },
  { id: 'cf_cute_cloud', nameTh: 'ปุยเมฆฟ้าใส', rarity: 'rare', col: 'cute', ring: ['#BAE6FD', '#C4B5FD', '#FBCFE8'], tint: '#38BDF8', orn: 'cloud' },
  { id: 'cf_cute_paw', nameTh: 'อุ้งเท้าเหมียว', rarity: 'rare', col: 'cute', ring: ['#FED7AA', '#FDA4AF'], tint: '#FB923C', orn: 'paw' },
  { id: 'cf_cute_mint', nameTh: 'มิ้นต์ช็อกชิป', rarity: 'common', col: 'cute', ring: ['#A7F3D0', '#5EEAD4'], ringCss: 'radial-gradient(circle at 20% 30%, #7C4A2D 0 1.6px, transparent 2px) 0 0 / 12px 12px, linear-gradient(135deg, #A7F3D0, #5EEAD4)', tint: '#14B8A6', orn: 'scoop' },
  { id: 'cf_cute_star', nameTh: 'ดาวมะนาวฟรุ้งฟริ้ง', rarity: 'epic', col: 'cute', ring: ['#FEF08A', '#FDE047', '#C4B5FD'], tint: '#EAB308', orn: 'star' },
  { id: 'cf_cute_berry', nameTh: 'สตรอว์เบอร์รีนม', rarity: 'epic', col: 'cute', ring: ['#FECDD3', '#FB7185', '#FFFFFF'], tint: '#F43F5E', orn: 'berry' },
  // ---- รุ่นแรก (เลิกขายแล้ว — เจ้าของเดิมยังใส่ได้) ----
  { id: 'cf_mint', nameTh: 'มิ้นต์สดใส', rarity: 'common', retired: true, ring: ['#5EEAD4', '#14B8A6'], tint: '#14B8A6', orn: 'dot' },
  { id: 'cf_sunset', nameTh: 'ตะวันลับฟ้า', rarity: 'common', retired: true, ring: ['#FDBA74', '#F472B6'], tint: '#F97316', orn: 'sun' },
  { id: 'cf_ocean', nameTh: 'คลื่นทะเล', rarity: 'rare', retired: true, ring: ['#38BDF8', '#1D4ED8'], tint: '#0EA5E9', orn: 'wave' },
  { id: 'cf_sakura', nameTh: 'ซากุระ', rarity: 'rare', retired: true, ring: ['#FBCFE8', '#EC4899'], tint: '#EC4899', orn: 'petal' },
  { id: 'cf_night', nameTh: 'ค่ำคืนพราวดาว', rarity: 'epic', retired: true, ring: ['#818CF8', '#312E81'], tint: '#4338CA', orn: 'star' },
  { id: 'cf_gold', nameTh: 'ทองคำ', rarity: 'legendary', retired: true, ring: ['#FDE047', '#D97706', '#FDE047'], tint: '#D97706', orn: 'crown' },
  // ---- v1.25.0 Christmas 2026 (event) ----
  { id: 'cf_ny70_gold', nameTh: 'Midnight Gold', rarity: 'epic', event: 'new-year-2570', col: 'newyear2570', ring: ['#F3D987', '#22377F', '#E8C45A'], tint: '#E8C45A', orn: 'star' },   // v1.43.0 New Year Collection: Vocabulary Hunt ครบ 5 วัน
  { id: 'cf_xm26_cocoa', nameTh: 'โกโก้คืนหิมะตก', rarity: 'rare', event: 'christmas-2026', col: 'christmas', ring: ['#E6C26A', '#C63D3D', '#1F6A4C'], tint: '#C63D3D', orn: 'cocoa', anim: 'snow' },   // v1.40.0 ขอบไหล + ประกาย + หิมะโปรย
  // ---- รางวัลเลเวล ----
  { id: 'cf_lv20', nameTh: 'เงิน Lv.20', level: 20, ring: ['#E2E8F0', '#94A3B8'], tint: '#64748B', orn: 'gem' },
  { id: 'cf_lv40', nameTh: 'มรกต Lv.40', level: 40, ring: ['#6EE7B7', '#047857'], tint: '#059669', orn: 'leaf' },
  { id: 'cf_lv60', nameTh: 'ทับทิม Lv.60', level: 60, ring: ['#FCA5A5', '#B91C1C'], tint: '#DC2626', orn: 'gem' },
  { id: 'cf_lv80', nameTh: 'เพชร Lv.80', level: 80, ring: ['#A5F3FC', '#0E7490'], tint: '#0891B2', orn: 'spark' },
  { id: 'cf_lv100', nameTh: 'ตำนาน Lv.100', level: 100, ring: ['#F87171', '#FBBF24', '#34D399', '#60A5FA', '#A78BFA'], tint: '#8B5CF6', orn: 'crown' },
];

/* v1.33.0 กรอบโปรไฟล์ anim: 'sparkle' | 'orbit' | 'flicker' (v1.35.0 + 'lights' = หลอดไฟหลากสีกะพริบสลับ) = มีแอนิเมชันในภาพกรอบ (scripts/build-frames.js animLayer) */
/* v1.32.0 พื้นหลังโปรไฟล์ (pbg) — ใช้กับหัวหน้าโปรไฟล์ (.pf-hero / .up-head) · ภาพวาดเวกเตอร์ออกแบบเอง (scripts/profile-bgs/build.py)
   ค่าเริ่มต้นฟรี = ไม่ใส่ (users.profile_bg = NULL → ฉากหมู่บ้านเดิม /img/hero/village.webp) · ซื้อแล้วไม่ใส่ให้อัตโนมัติ
   pos: จุดโฟกัสของภาพ (background-position) ต่อขนาดจอ m ≤ 699 · t 700–1099 · d ≥ 1100 · CSS สร้างด้วย scripts/build-profile-bgs.js */
const PROFILE_BGS = [
  { id: 'pb_above_clouds', nameTh: 'ท้องฟ้าเหนือเมฆ', rarity: 'common', img: 'pb_above_clouds', pos: { m: '70% 30%', t: '68% 34%', d: '66% 36%' } },
  { id: 'pb_firefly_forest', nameTh: 'ป่าหิ่งห้อย', rarity: 'rare', img: 'pb_firefly_forest', pos: { m: '40% 60%', t: '40% 58%', d: 'center 58%' } },
  { id: 'pb_night_library', nameTh: 'ห้องสมุดยามค่ำคืน', rarity: 'rare', img: 'pb_night_library', pos: { m: 'center 38%', t: 'center 40%', d: 'center 42%' } },
  { id: 'pb_neon_city', nameTh: 'เมืองนีออน', rarity: 'epic', img: 'pb_neon_city', pos: { m: '62% 50%', t: 'center 52%', d: 'center 55%' } },
  // v1.35.0 Christmas Collection 2569 (ขายช่วงเทศกาล · ซื้อแล้วถาวร)
  { id: 'pb_xc69_village', nameTh: 'Christmas Village', rarity: 'epic', price: 520, sale: 'xmas2569', col: 'xmas2569', img: 'pb_xc69_village', pos: { m: '50% 55%', t: 'center 55%', d: 'center 58%' } },
  { id: 'pb_ny70_fireworks', nameTh: 'New Year Fireworks 2570', rarity: 'epic', event: 'new-year-2570', col: 'newyear2570', img: 'pb_ny70_fireworks', pos: { m: '72% 40%', t: '70% 42%', d: '68% 44%' } },   // v1.43.0 อ่าน New Year Story ครบ 5 ตอน
  { id: 'pb_xc69_cozy', nameTh: 'Cozy Christmas', rarity: 'rare', price: 480, sale: 'xmas2569', col: 'xmas2569', img: 'pb_xc69_cozy', pos: { m: '45% 50%', t: 'center 52%', d: 'center 55%' } },
];

/* v1.35.0 ฉายาจากร้าน (kind 'title' → users.shop_title) — ติดได้ครั้งละ 1 ฉายา (ติดแล้วแทนฉายา IPA Quest ที่ติดเองอยู่ และกลับกัน)
   style: คลาสตกแต่งตัวอักษร (public/css/cosmetics.css .title-style-<style>) */
const TITLES = [
  { id: 'tt_xc69_spirit', nameTh: 'Christmas Spirit', rarity: 'rare', price: 300, sale: 'xmas2569', col: 'xmas2569', style: 'xmas' },
  // v1.42.0 ได้จากกิจกรรมปีใหม่ 2570 เท่านั้น (จุดโคมครบ 7 ดวง) — ซื้อไม่ได้
  { id: 'tt_ny27_spark', nameTh: 'New Year Spark', rarity: 'epic', event: 'newyear-2027', col: 'newyear2570', style: 'newyear' },
  { id: 'tt_ny70_starlight', nameTh: 'Starlight Learner', rarity: 'epic', event: 'new-year-2570', col: 'newyear2570', style: 'ny2570' },   // v1.43.0 My English Resolution ครบ 7 วัน
  { id: 'tt_ny70_newbeginning', nameTh: 'New Beginning', rarity: 'rare', event: 'new-year-2570', col: 'newyear2570', style: 'ny2570' },   // v1.43.0 ของขวัญวันปีใหม่ 2570
];

/* รางวัลทุก 10 เลเวล — เลเวล 10–100 ได้ Coin + กรอบเฉพาะเลเวล · เกิน 100 ได้ Coin ทุก 10 เลเวล (ไม่มีกรอบเพิ่ม) */
const LEVEL_COINS = { 10: 100, 20: 150, 30: 200, 40: 250, 50: 300, 60: 350, 70: 400, 80: 450, 90: 500, 100: 600 };
const LEVEL_COINS_AFTER_100 = 600;
const LEVEL_STEP = 10;

const ALL = [
  ...PROFILE_FRAMES.map((f) => ({ ...f, kind: 'pframe' })),
  ...CHAT_FRAMES.map((f) => ({ ...f, kind: 'cframe' })),
  ...PROFILE_BGS.map((f) => ({ ...f, kind: 'pbg' })),
  ...TITLES.map((f) => ({ ...f, kind: 'title' })),
].map((f) => ({ ...f, source: f.level ? 'level' : f.retired ? 'retired' : f.event ? 'event' : 'shop', price: f.level || f.retired || f.event ? null : (f.price || PRICE[f.rarity]), rarity: f.level ? 'level' : f.rarity }));
const BY_ID = Object.fromEntries(ALL.map((f) => [f.id, f]));

/** รางวัลของเลเวล (คูณ 10 เท่านั้น) */
function rewardFor(level) {
  if (!(Number.isInteger(level) && level >= LEVEL_STEP && level % LEVEL_STEP === 0)) return null;
  const coins = LEVEL_COINS[level] || LEVEL_COINS_AFTER_100;
  const items = ALL.filter((f) => f.level === level).map((f) => f.id);
  return { level, coins, items };
}

module.exports = { PRICE, RARITY_TH, PROFILE_FRAMES, CHAT_FRAMES, PROFILE_BGS, TITLES, ALL, BY_ID, LEVEL_STEP, LEVEL_COINS, LEVEL_COINS_AFTER_100, rewardFor };
