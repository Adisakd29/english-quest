/*
  v1.43.0 New Year 2570 — เนื้อหาภาษาอังกฤษของ Vocabulary Hunt และ New Year Story (เขียนขึ้นใหม่สำหรับเกมนี้ · ไม่มีลิขสิทธิ์ภายนอก)
  - คำศัพท์: คำทั่วไประดับประมาณ A1–B1 ที่เกี่ยวกับปีใหม่ · ความหมายไทย + ประโยคตัวอย่าง (ตรวจไวยากรณ์แล้ว) · ไม่เกิน 8 ตัวอักษร (ตาราง 8×8)
  - เรื่องเล่า: 5 ตอน ระดับประมาณ A2–B1 · ตอนละ 3 ข้อ · คำตอบ/คำอธิบายอยู่ฝั่งเซิร์ฟเวอร์เท่านั้น (หน้าเว็บได้คำอธิบายหลังส่งคำตอบ)
  - ไม่มีเนื้อหาไม่เหมาะกับเด็ก (ไม่มีแอลกอฮอล์ · ไม่ส่งเสริมการนอนดึก — ตัวละครฉลองแล้วเข้านอน)
*/
const HUNT_WORDS = [
  { w: 'MIDNIGHT', th: 'เที่ยงคืน', ex: 'We counted down to midnight together.' },
  { w: 'WISH', th: 'คำอธิษฐาน / ความปรารถนา', ex: 'Make a wish for the new year.' },
  { w: 'HOPE', th: 'ความหวัง / หวังว่า', ex: 'I hope this year brings good things.' },
  { w: 'PARTY', th: 'งานเลี้ยง', ex: 'Our class had a small New Year party.' },
  { w: 'FAMILY', th: 'ครอบครัว', ex: 'I visit my family every New Year.' },
  { w: 'GIFT', th: 'ของขวัญ', ex: 'She gave me a small gift.' },
  { w: 'GOAL', th: 'เป้าหมาย', ex: 'My goal is to read more English books.' },
  { w: 'PLAN', th: 'แผน / วางแผน', ex: "Let's make a plan for next year." },
  { w: 'CHEER', th: 'ส่งเสียงเชียร์ / โห่ร้องยินดี', ex: 'Everyone cheered when the clock struck twelve.' },
  { w: 'CLOCK', th: 'นาฬิกา', ex: 'The clock is ticking towards midnight.' },
  { w: 'CALENDAR', th: 'ปฏิทิน', ex: 'I put a new calendar on my wall.' },
  { w: 'FUTURE', th: 'อนาคต', ex: 'Write a letter to your future self.' },
  { w: 'TRAVEL', th: 'เดินทาง', ex: 'Many people travel home for the holiday.' },
  { w: 'HOLIDAY', th: 'วันหยุด', ex: "New Year's Day is a public holiday." },
  { w: 'THANKS', th: 'คำขอบคุณ', ex: 'Say thanks to the people who helped you.' },
  { w: 'CANDLE', th: 'เทียน', ex: 'We lit a candle and made a wish.' },
  { w: 'LANTERN', th: 'โคมไฟ', ex: 'The lantern floated up into the sky.' },
  { w: 'SPARKLE', th: 'ส่องประกาย / แวววาว', ex: 'The fireworks sparkle in the night sky.' },
  { w: 'COUNT', th: 'นับ', ex: "Let's count down from ten." },
  { w: 'SMILE', th: 'รอยยิ้ม / ยิ้ม', ex: 'Start the year with a smile.' },
  { w: 'FRIEND', th: 'เพื่อน', ex: 'I sent a New Year card to my friend.' },
  { w: 'BEGIN', th: 'เริ่มต้น', ex: 'A new chapter begins today.' },
  { w: 'CHANGE', th: 'การเปลี่ยนแปลง / เปลี่ยน', ex: 'Small changes can make a big difference.' },
  { w: 'DREAM', th: 'ความฝัน', ex: 'Follow your dream this year.' },
  { w: 'HAPPY', th: 'มีความสุข', ex: 'Happy New Year to you and your family!' },
  { w: 'SNOW', th: 'หิมะ', ex: 'Snow covered the quiet village.' },
  { w: 'MEMORY', th: 'ความทรงจำ', ex: 'This trip is my favourite memory of the year.' },
  { w: 'PROMISE', th: 'สัญญา / คำสัญญา', ex: 'I promise to practise English every day.' },
  { w: 'PRACTISE', th: 'ฝึกฝน', ex: 'Practise a little every day.' },
  { w: 'WINTER', th: 'ฤดูหนาว', ex: 'Winter nights are long and cold.' },
];
const HUNT = { size: 8, words: 6, coins: 20, exp: 25 };

const STORY = [
  {
    n: 1, titleEn: 'The Old Clock', titleTh: 'นาฬิกาเรือนเก่า',
    text: [
      'In the small village of Lumen, there was an old clock tower in the middle of the square. Every year, the villagers gathered under it to welcome the New Year.',
      'Mika was a young fox who lived near the square. Three days before New Year, she looked up at the clock and frowned. The clock was not moving. Its hands were stuck at a quarter past nine.',
      '"If the clock does not work, how will we count down?" Mika asked her grandfather. Grandpa Toma smiled. "Then we will have to fix it together," he said.',
    ],
    q: [
      { q: 'Where was the clock tower?', o: ['Next to the river', 'In the middle of the square', "Inside Grandpa Toma's house", 'On top of a hill'], a: 1, why: 'ย่อหน้าแรกบอกว่า "an old clock tower in the middle of the square"' },
      { q: 'What was wrong with the clock?', o: ['It was too loud.', 'It was very new.', 'It was not moving.', 'It had no numbers.'], a: 2, why: '"The clock was not moving. Its hands were stuck…" — เข็มค้างอยู่ ไม่เดิน' },
      { q: 'What did Grandpa Toma want to do?', o: ['Buy a new clock', 'Fix the clock together with Mika', 'Cancel the countdown', 'Move to another village'], a: 1, why: '"Then we will have to fix it together," — ตั้งใจซ่อมไปด้วยกัน' },
    ],
  },
  {
    n: 2, titleEn: 'A Letter in the Snow', titleTh: 'จดหมายในหิมะ',
    text: [
      'The next morning, Mika and Grandpa Toma climbed the narrow stairs inside the tower. It was cold, and snow had come in through a broken window.',
      'Near the window, Mika found an old letter. The paper was yellow, but the words were still clear: "To whoever finds this — the clock needs three things: a key, oil, and kind hands."',
      'Grandpa Toma laughed softly. "My father wrote this many years ago," he said. "He always believed that people fix things best when they work together."',
    ],
    q: [
      { q: 'How did the snow get into the tower?', o: ['Through a broken window', 'Under the front door', 'Through the roof', 'Mika carried it in'], a: 0, why: '"snow had come in through a broken window"' },
      { q: 'Which of these is NOT one of the three things the clock needed?', o: ['A key', 'Oil', 'A new bell', 'Kind hands'], a: 2, why: 'จดหมายเขียนว่า "a key, oil, and kind hands" — ไม่มีระฆังใหม่' },
      { q: 'Who wrote the letter?', o: ['Mika', "Grandpa Toma's father", 'The mayor', 'A visitor from the city'], a: 1, why: '"My father wrote this many years ago," — พ่อของคุณปู่โทมะเป็นคนเขียน' },
    ],
  },
  {
    n: 3, titleEn: 'Lanterns for Everyone', titleTh: 'โคมสำหรับทุกคน',
    text: [
      'Mika wanted to find the key, so she asked her neighbours for help. Pim the rabbit knew a lot about old things. Bo the bear was strong and could carry heavy boxes.',
      'While they searched, the three friends made paper lanterns for the celebration. Pim folded the paper, Bo cut the strings, and Mika painted small stars on each lantern.',
      'At the bottom of an old box, Bo found something shiny. It was a small golden key with a clock on it. "We found it!" Mika shouted happily.',
    ],
    q: [
      { q: 'Why did Mika ask her neighbours for help?', o: ['She wanted to find the key.', 'She was lost.', 'She needed money.', 'She wanted to sell lanterns.'], a: 0, why: '"Mika wanted to find the key, so she asked her neighbours for help."' },
      { q: 'What did Mika do with the lanterns?', o: ['She folded the paper.', 'She cut the strings.', 'She painted small stars.', 'She sold them.'], a: 2, why: 'พิมพับกระดาษ โบตัดเชือก ส่วน "Mika painted small stars on each lantern"' },
      { q: 'Who found the key?', o: ['Mika', 'Pim', 'Bo', 'Grandpa Toma'], a: 2, why: '"Bo found something shiny. It was a small golden key…"' },
    ],
  },
  {
    n: 4, titleEn: 'The Missing Hands', titleTh: 'เข็มนาฬิกาที่หายไป',
    text: [
      'With the key and some oil, Grandpa Toma opened the clock. Inside, the gears were dusty but not broken. Mika cleaned them carefully while Pim added a few drops of oil.',
      'Then Bo turned the key slowly. Click, click, click. The gears began to move! But when they looked at the clock face, they saw a new problem: the minute hand was gone.',
      '"Maybe the wind blew it away," said Pim. They looked everywhere. Finally, Mika found it under the snow at the bottom of the tower. It was bent, so Bo gently made it straight again.',
    ],
    q: [
      { q: 'What did Pim do inside the clock?', o: ['She turned the key.', 'She added a few drops of oil.', 'She painted the gears.', 'She took a gear home.'], a: 1, why: '"Pim added a few drops of oil."' },
      { q: 'What was the new problem?', o: ['The key was broken.', 'The bell was missing.', 'The minute hand was gone.', 'The gears were on fire.'], a: 2, why: '"the minute hand was gone" — เข็มนาทีหายไป' },
      { q: 'Where did Mika find the minute hand?', o: ['In her bag', 'Under the snow at the bottom of the tower', 'On the roof', "In Pim's house"], a: 1, why: '"Mika found it under the snow at the bottom of the tower."' },
    ],
  },
  {
    n: 5, titleEn: 'A New Chapter', titleTh: 'บทใหม่',
    text: [
      'On the last evening of the year, the whole village came to the square. The lanterns glowed, and the old clock was ticking again. Mika could hear it clearly: tick, tock, tick, tock.',
      'Before midnight, Grandpa Toma gave Mika a notebook. "This is for your new chapter," he said. "Write one small goal for the year, and try a little every day." Mika wrote: "I will learn something new every day."',
      'When the clock struck twelve, everyone cheered and hugged. Soft lights sparkled in the sky. Then the families walked home and went to bed, warm and happy, ready for a fresh new year.',
    ],
    q: [
      { q: 'What did Grandpa Toma give Mika?', o: ['A lantern', 'A notebook', 'A golden key', 'A new clock'], a: 1, why: '"Grandpa Toma gave Mika a notebook."' },
      { q: "What was Mika's goal for the year?", o: ['To fix more clocks', 'To learn something new every day', 'To travel to the city', 'To stay up late every night'], a: 1, why: 'Mika เขียนว่า "I will learn something new every day."' },
      { q: 'What did the families do after midnight?', o: ['They kept dancing until morning.', 'They walked home and went to bed.', 'They fixed another clock.', 'They went to the river.'], a: 1, why: '"the families walked home and went to bed" — กลับบ้านไปนอน' },
    ],
  },
];
const STORY_REWARD = { coins: 15, exp: 25, allCoins: 50, allExp: 50 };

module.exports = { HUNT_WORDS, HUNT, STORY, STORY_REWARD };
