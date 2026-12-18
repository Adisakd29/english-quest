/*
  IPA Quest (v1.34.0) — ระบบเสียงภาษาอังกฤษ 2 สำเนียง
    us = General American (ตามข้อมูล CMU ในคลังศัพท์)   · สระเดี่ยว 11 · สระประสม/สระ r 8 · พยัญชนะ 24 = 43 หน่วยแสดงผล
    gb = Southern British / RP แบบที่ใช้สอน (ตาม Britfone) · สระเดี่ยว 12 · สระประสม 8     · พยัญชนะ 24 = 44
  ไม่บังคับให้ทุกสำเนียงมี 44 เสียงเท่ากัน — เสียงที่มีเฉพาะสำเนียงหนึ่งกำหนดใน accents
  ข้อมูลเชิงสัทศาสตร์ (ตำแหน่งลิ้น ความก้อง ฐานกรณ์ ลักษณะการเกิดเสียง ตำแหน่งบนแผนภูมิสระ) = ข้อเท็จจริงมาตรฐาน
  ข้อความอธิบายภาษาไทย (howTh, mistakeTh, tipTh, noteTh) = เขียนโดย AI
    · 40 เสียงเดิมของ v1.30.0 (data/ipa/sounds.json) ใช้ข้อความเดิมที่เผยแพร่แล้ว
    · เสียงใหม่/ข้อความใหม่ → ต้องผ่านการอนุมัติจากผู้ดูแลก่อนแสดงในบทเรียน (content_reviews · หน้า Content Audit)
  set = ชุดคำตามระบบ Lexical Set ของ J. C. Wells (ชื่อชุดคำมาตรฐานที่นักสัทศาสตร์ใช้อ้างอิงเสียงสระ)
*/
'use strict';

// chart: x 0 = หน้า → 1 = หลัง · y 0 = ลิ้นสูง (ปากปิด) → 1 = ลิ้นต่ำ (ปากเปิด) · ใช้วาดแผนภูมิสระ
const V = [
  { id: 'iy', ipa: { us: 'iː', gb: 'iː' }, set: 'FLEECE', ex: { us: 'see', gb: 'see' }, height: 'close', back: 'front', round: false, long: true, chart: { us: [0.04, 0.02], gb: [0.04, 0.02] }, confuse: ['ih'] },
  { id: 'ih', ipa: { us: 'ɪ', gb: 'ɪ' }, set: 'KIT', ex: { us: 'ship', gb: 'ship' }, height: 'near-close', back: 'near-front', round: false, long: false, chart: { us: [0.2, 0.17], gb: [0.2, 0.17] }, confuse: ['iy', 'eh'] },
  { id: 'eh', ipa: { us: 'e', gb: 'e' }, set: 'DRESS', ex: { us: 'bed', gb: 'bed' }, height: 'mid', back: 'front', round: false, long: false, chart: { us: [0.1, 0.45], gb: [0.12, 0.5] }, confuse: ['ae', 'ih', 'ey'] },
  { id: 'ae', ipa: { us: 'æ', gb: 'æ' }, set: 'TRAP', ex: { us: 'cat', gb: 'cat' }, height: 'near-open', back: 'front', round: false, long: false, chart: { us: [0.15, 0.82], gb: [0.2, 0.88] }, confuse: ['eh', 'uh', 'aa'] },
  { id: 'uh', ipa: { us: 'ʌ', gb: 'ʌ' }, set: 'STRUT', ex: { us: 'cup', gb: 'cup' }, height: 'open-mid', back: 'central', round: false, long: false, chart: { us: [0.62, 0.62], gb: [0.5, 0.82] }, confuse: ['ae', 'aa', 'uu'] },
  { id: 'aa', ipa: { us: 'ɑː', gb: 'ɑː' }, set: 'PALM / START (us: + LOT)', ex: { us: 'hot', gb: 'car' }, height: 'open', back: 'back', round: false, long: true, chart: { us: [0.95, 0.95], gb: [0.9, 0.95] }, confuse: ['uh', 'ao', 'ae'] },
  { id: 'oh', ipa: { gb: 'ɒ' }, accents: ['gb'], set: 'LOT', ex: { gb: 'hot' }, height: 'open', back: 'back', round: true, long: false, chart: { gb: [0.96, 0.86] }, confuse: ['ao', 'uh', 'aa'] },
  { id: 'ao', ipa: { us: 'ɔː', gb: 'ɔː' }, set: 'THOUGHT / NORTH', ex: { us: 'call', gb: 'call' }, height: 'open-mid', back: 'back', round: true, long: true, chart: { us: [0.93, 0.66], gb: [0.95, 0.44] }, confuse: ['aa', 'ow', 'oh'] },
  { id: 'uu', ipa: { us: 'ʊ', gb: 'ʊ' }, set: 'FOOT', ex: { us: 'book', gb: 'book' }, height: 'near-close', back: 'near-back', round: true, long: false, chart: { us: [0.76, 0.18], gb: [0.74, 0.2] }, confuse: ['uw', 'uh'] },
  { id: 'uw', ipa: { us: 'uː', gb: 'uː' }, set: 'GOOSE', ex: { us: 'food', gb: 'food' }, height: 'close', back: 'back', round: true, long: true, chart: { us: [0.88, 0.04], gb: [0.66, 0.04] }, confuse: ['uu'] },
  { id: 'er', ipa: { us: 'ɜːr', gb: 'ɜː' }, set: 'NURSE', ex: { us: 'bird', gb: 'bird' }, height: 'open-mid', back: 'central', round: false, long: true, chart: { us: [0.5, 0.42], gb: [0.5, 0.48] }, confuse: ['aa', 'ao'] },
  { id: 'schwa', ipa: { us: 'ə', gb: 'ə' }, set: 'commA / lettER', ex: { us: 'about', gb: 'about' }, height: 'mid', back: 'central', round: false, long: false, weak: true, chart: { us: [0.5, 0.55], gb: [0.5, 0.55] }, confuse: ['uh'] },
];
const D = [
  { id: 'ey', ipa: { us: 'eɪ', gb: 'eɪ' }, set: 'FACE', ex: { us: 'day', gb: 'day' }, from: 'eh', to: 'ih', path: { us: [[0.1, 0.42], [0.2, 0.17]], gb: [[0.12, 0.48], [0.2, 0.17]] }, confuse: ['eh', 'ay'] },
  { id: 'ay', ipa: { us: 'aɪ', gb: 'aɪ' }, set: 'PRICE', ex: { us: 'my', gb: 'my' }, from: 'a', to: 'ih', path: { us: [[0.4, 0.95], [0.2, 0.17]], gb: [[0.4, 0.95], [0.2, 0.17]] }, confuse: ['ey', 'oy'] },
  { id: 'oy', ipa: { us: 'ɔɪ', gb: 'ɔɪ' }, set: 'CHOICE', ex: { us: 'boy', gb: 'boy' }, from: 'ao', to: 'ih', path: { us: [[0.93, 0.55], [0.2, 0.17]], gb: [[0.95, 0.44], [0.2, 0.17]] }, confuse: ['ay'] },
  { id: 'aw', ipa: { us: 'aʊ', gb: 'aʊ' }, set: 'MOUTH', ex: { us: 'now', gb: 'now' }, from: 'a', to: 'uu', path: { us: [[0.4, 0.95], [0.76, 0.18]], gb: [[0.4, 0.95], [0.74, 0.2]] }, confuse: ['aa', 'ow'] },
  { id: 'ow', ipa: { us: 'oʊ', gb: 'əʊ' }, set: 'GOAT', ex: { us: 'go', gb: 'go' }, from: { us: 'o', gb: 'schwa' }, to: 'uu', path: { us: [[0.9, 0.36], [0.76, 0.18]], gb: [[0.5, 0.52], [0.74, 0.2]] }, confuse: ['ao', 'aw'] },
  { id: 'ir', ipa: { us: 'ɪr', gb: 'ɪə' }, set: 'NEAR', ex: { us: 'near', gb: 'near' }, from: 'ih', to: { us: 'r', gb: 'schwa' }, path: { us: [[0.2, 0.17], [0.5, 0.4]], gb: [[0.2, 0.17], [0.5, 0.55]] }, confuse: ['eir'] },
  { id: 'eir', ipa: { us: 'er', gb: 'eə' }, set: 'SQUARE', ex: { us: 'hair', gb: 'hair' }, from: 'eh', to: { us: 'r', gb: 'schwa' }, path: { us: [[0.1, 0.45], [0.5, 0.4]], gb: [[0.12, 0.5], [0.5, 0.55]] }, confuse: ['ir', 'er'] },
  { id: 'ur', ipa: { us: 'ʊr', gb: 'ʊə' }, set: 'CURE', ex: { us: 'tour', gb: 'tour' }, from: 'uu', to: { us: 'r', gb: 'schwa' }, path: { us: [[0.76, 0.18], [0.5, 0.4]], gb: [[0.74, 0.2], [0.5, 0.55]] }, confuse: ['ao'] },
];
// place: bilabial labiodental dental alveolar postalveolar palatal velar glottal labial-velar
// manner: plosive fricative affricate nasal approximant lateral
const C = [
  { id: 'p', ipa: 'p', voiced: false, place: 'bilabial', manner: 'plosive', ex: 'pen', confuse: ['b', 'f'] },
  { id: 'b', ipa: 'b', voiced: true, place: 'bilabial', manner: 'plosive', ex: 'bag', confuse: ['p', 'v'] },
  { id: 't', ipa: 't', voiced: false, place: 'alveolar', manner: 'plosive', ex: 'ten', confuse: ['d', 'th'] },
  { id: 'd', ipa: 'd', voiced: true, place: 'alveolar', manner: 'plosive', ex: 'dog', confuse: ['t', 'dh'] },
  { id: 'k', ipa: 'k', voiced: false, place: 'velar', manner: 'plosive', ex: 'cake', confuse: ['g'] },
  { id: 'g', ipa: 'ɡ', voiced: true, place: 'velar', manner: 'plosive', ex: 'go', confuse: ['k'] },
  { id: 'f', ipa: 'f', voiced: false, place: 'labiodental', manner: 'fricative', ex: 'fish', confuse: ['p', 'v', 'th'] },
  { id: 'v', ipa: 'v', voiced: true, place: 'labiodental', manner: 'fricative', ex: 'van', confuse: ['b', 'w', 'f'] },
  { id: 'th', ipa: 'θ', voiced: false, place: 'dental', manner: 'fricative', ex: 'think', confuse: ['s', 't', 'f'] },
  { id: 'dh', ipa: 'ð', voiced: true, place: 'dental', manner: 'fricative', ex: 'this', confuse: ['d', 'z'] },
  { id: 's', ipa: 's', voiced: false, place: 'alveolar', manner: 'fricative', ex: 'sun', confuse: ['z', 'sh', 'th'] },
  { id: 'z', ipa: 'z', voiced: true, place: 'alveolar', manner: 'fricative', ex: 'zero', confuse: ['s'] },
  { id: 'sh', ipa: 'ʃ', voiced: false, place: 'postalveolar', manner: 'fricative', ex: 'she', confuse: ['ch', 's'] },
  { id: 'zh', ipa: 'ʒ', voiced: true, place: 'postalveolar', manner: 'fricative', ex: 'usually', confuse: ['sh', 'jh'] },
  { id: 'h', ipa: 'h', voiced: false, place: 'glottal', manner: 'fricative', ex: 'hat', confuse: [] },
  { id: 'ch', ipa: 'tʃ', voiced: false, place: 'postalveolar', manner: 'affricate', ex: 'chair', confuse: ['sh', 'jh'] },
  { id: 'jh', ipa: 'dʒ', voiced: true, place: 'postalveolar', manner: 'affricate', ex: 'job', confuse: ['ch', 'y'] },
  { id: 'm', ipa: 'm', voiced: true, place: 'bilabial', manner: 'nasal', ex: 'man', confuse: ['n'] },
  { id: 'n', ipa: 'n', voiced: true, place: 'alveolar', manner: 'nasal', ex: 'no', confuse: ['ng', 'l', 'm'] },
  { id: 'ng', ipa: 'ŋ', voiced: true, place: 'velar', manner: 'nasal', ex: 'sing', confuse: ['n'] },
  { id: 'l', ipa: 'l', voiced: true, place: 'alveolar', manner: 'lateral', ex: 'leg', confuse: ['r', 'n'] },
  { id: 'r', ipa: 'r', voiced: true, place: 'postalveolar', manner: 'approximant', ex: 'red', confuse: ['l'] },
  { id: 'y', ipa: 'j', voiced: true, place: 'palatal', manner: 'approximant', ex: 'yes', confuse: ['jh'] },
  { id: 'w', ipa: 'w', voiced: true, place: 'labial-velar', manner: 'approximant', ex: 'wet', confuse: ['v'] },
];

// ---------- ข้อความภาษาไทย (ใหม่ใน v1.34.0 — ต้องผ่านการอนุมัติ) ----------
const TH = {
  height: { close: 'ลิ้นยกสูง (ปากเกือบปิด)', 'near-close': 'ลิ้นค่อนข้างสูง', 'close-mid': 'ลิ้นสูงระดับกลาง', mid: 'ลิ้นอยู่ระดับกลาง', 'open-mid': 'ลิ้นค่อนข้างต่ำ', 'near-open': 'ลิ้นต่ำ ปากเปิดกว้าง', open: 'ลิ้นต่ำที่สุด ปากเปิดกว้างที่สุด' },
  back: { front: 'ส่วนหน้าของลิ้นทำงาน', 'near-front': 'ลิ้นค่อนมาด้านหน้า', central: 'ลิ้นอยู่กลางปาก', 'near-back': 'ลิ้นค่อนไปด้านหลัง', back: 'ส่วนหลังของลิ้นทำงาน' },
  place: {
    bilabial: 'ริมฝีปากบนและล่าง', labiodental: 'ฟันบนแตะริมฝีปากล่าง', dental: 'ปลายลิ้นอยู่ระหว่าง/หลังฟันหน้าบน', alveolar: 'ปลายลิ้นแตะ/ใกล้ปุ่มเหงือกหลังฟันบน',
    postalveolar: 'ปลายลิ้นอยู่หลังปุ่มเหงือก (ค่อนไปทางเพดาน)', palatal: 'กลางลิ้นยกเข้าหาเพดานแข็ง', velar: 'โคนลิ้นแตะเพดานอ่อน', glottal: 'ช่องเส้นเสียงในลำคอ', 'labial-velar': 'ห่อริมฝีปาก + ยกโคนลิ้นเข้าหาเพดานอ่อน',
  },
  manner: {
    plosive: 'ปิดทางลมสนิทชั่วขณะ แล้วปล่อยลมออกพร้อมกัน (เสียงระเบิด)', fricative: 'ให้ลมเสียดผ่านช่องแคบต่อเนื่อง (เสียงเสียดแทรก)', affricate: 'ปิดทางลมก่อน แล้วปล่อยออกเป็นเสียงเสียด (เสียงกักเสียดแทรก)',
    nasal: 'ปิดทางลมในปาก ให้ลมออกทางจมูก (เสียงนาสิก)', approximant: 'อวัยวะเข้าใกล้กันแต่ไม่ถึงกับเสียดแทรก (เสียงเปิด)', lateral: 'ปลายลิ้นแตะเหงือก ลมออกด้านข้างลิ้น (เสียงข้างลิ้น)',
  },
  nameTh: { plosive: 'เสียงระเบิด', fricative: 'เสียงเสียดแทรก', affricate: 'เสียงกักเสียดแทรก', nasal: 'เสียงนาสิก', approximant: 'เสียงเปิด', lateral: 'เสียงข้างลิ้น' },
  placeName: { bilabial: 'ริมฝีปาก', labiodental: 'ริมฝีปาก-ฟัน', dental: 'ฟัน', alveolar: 'ปุ่มเหงือก', postalveolar: 'หลังปุ่มเหงือก', palatal: 'เพดานแข็ง', velar: 'เพดานอ่อน', glottal: 'เส้นเสียง', 'labial-velar': 'ริมฝีปาก-เพดานอ่อน' },
};
// ข้อความเสียงใหม่ (ไม่มีใน v1.30.0)
const NEW_TEXT = {
  oh: { howTh: 'สระสั้น ลิ้นต่ำและอยู่ด้านหลัง ริมฝีปากห่อกลมเล็กน้อย ใกล้เสียง "เอาะ" สั้น ๆ ของไทย', mistakeTh: 'ออกยาวเป็น /ɔː/ ทำให้ cot ฟังเป็น caught หรือไม่ห่อปากเลยจนเป็น /ɑː/', tipTh: 'พูดสั้นและห่อปากเล็กน้อย ลองพูด hot, dog, stop เทียบกับ caught, short' },
  ow: { howTh: 'สระประสม เลื่อนจากเสียงเริ่มต้นไปหา /ʊ/ — สำเนียงอเมริกันเริ่มจาก /o/ (ปากกลม) ส่วนบริติชเริ่มจาก /ə/ (ปากผ่อนคลาย) แล้วห่อปากตอนท้าย', mistakeTh: 'ออกเป็น "โอ" ค้างเสียงเดียวโดยไม่เลื่อนไปท้ายเสียง หรือสับสนกับ /ɔː/ ทำให้ coat ฟังคล้าย caught', tipTh: 'ให้มีการเลื่อนของริมฝีปากที่ชัด: เริ่มกลาง ๆ แล้วห่อปากตอนจบ ลองพูด go, home, phone ช้า ๆ' },
  ir: { howTh: 'เสียงของคำอย่าง near, here — สำเนียงอเมริกันเป็น /ɪ/ ตามด้วยเสียง /r/ (ม้วนลิ้นต่อทันที) ส่วนบริติชเป็นสระประสม /ɪə/ เลื่อนจาก /ɪ/ ไปหา /ə/ โดยไม่ออกเสียง r', mistakeTh: 'ออกเป็น "เนีย" ยาวแบบไทยโดยไม่เลื่อนเสียง หรือในสำเนียงบริติชใส่เสียง r ท้ายคำทั้งที่ไม่ออก', tipTh: 'อเมริกัน: เริ่ม /ɪ/ สั้นแล้วม้วนลิ้นเป็น r · บริติช: เริ่ม /ɪ/ แล้วผ่อนลงเป็น /ə/ เบา ๆ ลองพูด near, here, ear' },
  eir: { howTh: 'เสียงของคำอย่าง hair, care — สำเนียงอเมริกันเป็น /e/ ตามด้วย /r/ ส่วนบริติชเป็นสระประสม /eə/ เลื่อนจาก /e/ ไป /ə/', mistakeTh: 'ออกเป็น "แอ" ยาวโดยไม่เลื่อนเสียง หรือสับสนกับเสียงของ here (/ɪə/ หรือ /ɪr/)', tipTh: 'เริ่มจากเสียง /e/ แบบใน bed แล้วเลื่อน (บริติช) หรือม้วนลิ้นเป็น r (อเมริกัน) ลองพูด hair–here, care–clear' },
  ur: { howTh: 'เสียงของคำอย่าง tour, pure — สำเนียงอเมริกันเป็น /ʊ/ ตามด้วย /r/ ส่วนบริติชที่ใช้สอนเป็น /ʊə/ (ผู้พูดบริติชรุ่นใหม่หลายคนออกคำหลายคำในกลุ่มนี้เป็น /ɔː/ เช่น sure /ʃɔː/)', mistakeTh: 'ออกเป็น "ทัวร์" แบบคำยืมภาษาไทย หรือใส่เสียง r ในสำเนียงบริติช', tipTh: 'ห่อปากเริ่มที่ /ʊ/ แล้วเลื่อนต่อ ลองพูด tour, pure, cure — ถ้าเลือกสำเนียงบริติช คำว่า sure ใช้ /ʃɔː/ ได้ตามพจนานุกรม' },
};
// หมายเหตุสำเนียง (ใหม่)
const ACCENT_NOTE = {
  aa: { us: 'ในสำเนียงอเมริกัน /ɑː/ ใช้ทั้งคำอย่าง father และคำอย่าง hot, stop (บริติชคำกลุ่มหลังใช้ /ɒ/)', gb: 'ในสำเนียงบริติช /ɑː/ ใช้ในคำอย่าง car, father, bath — คำอย่าง hot ใช้ /ɒ/ แยกกัน' },
  er: { us: 'สำเนียงอเมริกันออกเสียง r ด้วย จึงเขียน /ɜːr/ (บางพจนานุกรมใช้ /ɝ/)', gb: 'สำเนียงบริติชไม่ออกเสียง r ท้ายพยางค์ จึงเป็น /ɜː/' },
  schwa: { us: 'คำที่ลงท้ายด้วย -er ในสำเนียงอเมริกันเป็น /ər/ (ม้วนลิ้น)', gb: 'คำที่ลงท้ายด้วย -er ในสำเนียงบริติชเป็น /ə/ (ไม่ออก r)' },
  r: { us: 'สำเนียงอเมริกันออกเสียง r ทุกตำแหน่ง รวมทั้งท้ายพยางค์ (car /kɑːr/)', gb: 'สำเนียงบริติชออกเสียง r เฉพาะเมื่อตามด้วยเสียงสระ (car /kɑː/ แต่ car alarm เชื่อม r)' },
  t: { us: 'ระหว่างสระในสำเนียงอเมริกัน /t/ มักเป็นเสียงกระดกลิ้นสั้น ๆ คล้าย d (water, better) — ยังเขียนเป็น /t/ ในพจนานุกรม', gb: '' },
  ao: { us: 'ผู้พูดอเมริกันจำนวนมากออก /ɔː/ ใกล้กับ /ɑː/ (caught ≈ cot) — ทั้งสองแบบถือว่าถูก', gb: 'สำเนียงบริติช /ɔː/ ห่อปากชัดและลิ้นสูงกว่าอเมริกัน (law, short, more)' },
};

module.exports = { V, D, C, TH, NEW_TEXT, ACCENT_NOTE };
