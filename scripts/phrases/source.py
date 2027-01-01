# -*- coding: utf-8 -*-
"""
v1.32.0 คลัง Collocations + Phrasal Verbs ของ EnglishQuest (ต้นฉบับที่เดียว — เขียนเอง ไม่คัดลอกพจนานุกรม)
  python3 scripts/phrases/source.py            → data/phrase-banks/collocations.json, phrasal-verbs.json
  python3 scripts/phrases/verify.py <corpus>   → data/phrase-banks/evidence.json (หลักฐานว่าใช้จริง + ตัวลวงไม่ใช่คำที่ใช้กัน)

ระดับชุด = "ความยาก" ของ EnglishQuest (พื้นฐาน / กลาง) ไม่ใช่ระดับ CEFR ทางการ (ไม่เดา CEFR)
Collocation: key = คำที่เว้นว่างในโจทย์ · accept = คำที่ถูกทั้งหมดในประโยคนั้น · wrong = ตัวลวงที่ "ไม่ใช้" กับคำนี้
Phrasal verb: 1 ความหมาย = 1 ID (turn down ลดเสียง / turn down ปฏิเสธ แยกกัน)
  sep: 'sep' แยกได้ (กรรมอยู่กลางได้ · สรรพนามต้องอยู่กลาง) · 'insep' แยกไม่ได้ · 'intr' ไม่มีกรรม
  demo: (กรรมคำนาม, สรรพนาม) สำหรับสอนตำแหน่งกรรม · order: ชิ้นคำ + ลำดับที่ถูกทั้งหมด
"""
import json, os

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
OUT = os.path.join(ROOT, 'data', 'phrase-banks')

def C(id, phrase, key, th, ex, exTh, blank, accept, wrong, note=None):
    return dict(id=id, phrase=phrase, key=key, th=th, example=ex, exampleTh=exTh, blank=blank, accept=accept, wrong=wrong, note=note)

COLLOCATIONS = [
  dict(id='col-daily', title='ชีวิตประจำวัน', titleEn='Daily Life', tier='basic', items=[
    C('col-make-the-bed', 'make the bed', 'make', 'จัดที่นอน (ปูเตียง)', 'I make the bed every morning.', 'ฉันจัดที่นอนทุกเช้า', 'I ___ the bed every morning.', ['make'], ['do', 'put', 'take'], 'ใช้ make ไม่ใช่ do'),
    C('col-do-the-dishes', 'do the dishes', 'do', 'ล้างจาน', 'Can you do the dishes after dinner?', 'ล้างจานหลังมื้อเย็นได้ไหม', 'Can you ___ the dishes after dinner?', ['do', 'wash'], ['make', 'take', 'have']),
    C('col-do-homework', 'do homework', 'do', 'ทำการบ้าน', 'I do my homework after school.', 'ฉันทำการบ้านหลังเลิกเรียน', 'I ___ my homework after school.', ['do', 'finish'], ['make', 'take', 'play'], 'ใช้ do your homework ไม่ใช่ make'),
    C('col-have-breakfast', 'have breakfast', 'have', 'กินอาหารเช้า', 'We have breakfast at seven.', 'เรากินอาหารเช้าตอนเจ็ดโมง', 'We ___ breakfast at seven.', ['have', 'eat'], ['do', 'drink', 'give']),
    C('col-take-a-shower', 'take a shower', 'take', 'อาบน้ำ (ฝักบัว)', 'I take a shower before bed.', 'ฉันอาบน้ำก่อนนอน', 'I ___ a shower before bed.', ['take', 'have'], ['do', 'make', 'wash'], 'อังกฤษแบบบริติชนิยม have a shower'),
    C('col-brush-your-teeth', 'brush your teeth', 'brush', 'แปรงฟัน', "Don't forget to brush your teeth.", 'อย่าลืมแปรงฟันนะ', "Don't forget to ___ your teeth.", ['brush', 'clean'], ['wash', 'comb', 'sweep']),
    C('col-catch-the-bus', 'catch the bus', 'catch', 'ขึ้นรถเมล์ (ให้ทัน)', 'I have to catch the bus at half past seven.', 'ฉันต้องขึ้นรถเมล์ให้ทันตอนเจ็ดโมงครึ่ง', 'I have to ___ the bus at half past seven.', ['catch', 'take', 'get'], ['win', 'throw', 'fold']),
    C('col-make-a-mistake', 'make a mistake', 'make', 'ทำผิดพลาด', "Don't worry if you make a mistake.", 'ไม่ต้องกังวลถ้าทำผิด', "Don't worry if you ___ a mistake.", ['make'], ['do', 'take', 'give'], 'ใช้ make a mistake ไม่ใช่ do a mistake'),
    C('col-make-friends', 'make friends', 'make', 'ผูกมิตร (ได้เพื่อนใหม่)', 'It is easy to make friends at a new school.', 'การหาเพื่อนใหม่ที่โรงเรียนใหม่ไม่ยาก', 'It is easy to ___ friends at a new school.', ['make'], ['do', 'take', 'play']),
    C('col-heavy-rain', 'heavy rain', 'heavy', 'ฝนตกหนัก', 'The match was cancelled because of heavy rain.', 'การแข่งขันถูกยกเลิกเพราะฝนตกหนัก', 'The match was cancelled because of ___ rain.', ['heavy'], ['big', 'thick', 'tall'], 'ใช้ heavy rain ไม่ใช่ strong rain'),
  ]),
  dict(id='col-study', title='การเรียน', titleEn='Study', tier='basic', items=[
    C('col-take-notes', 'take notes', 'take', 'จดโน้ต', 'Students take notes during the lecture.', 'นักศึกษาจดโน้ตระหว่างการบรรยาย', 'Students ___ notes during the lecture.', ['take', 'make'], ['do', 'give', 'catch']),
    C('col-pass-an-exam', 'pass an exam', 'pass', 'สอบผ่าน', 'She studied hard to pass the exam.', 'เธอตั้งใจเรียนเพื่อให้สอบผ่าน', 'She studied hard to ___ the exam.', ['pass'], ['win', 'make', 'gain'], 'take an exam = เข้าสอบ · pass an exam = สอบผ่าน'),
    C('col-do-research', 'do research', 'do', 'ทำวิจัย (ค้นคว้า)', 'We need to do some research before we write the report.', 'เราต้องค้นคว้าก่อนเขียนรายงาน', 'We need to ___ some research before we write the report.', ['do', 'conduct'], ['make', 'take', 'play']),
    C('col-pay-attention', 'pay attention', 'pay', 'ตั้งใจ (ใส่ใจ)', 'Please pay attention to the teacher.', 'โปรดตั้งใจฟังครู', 'Please ___ attention to the teacher.', ['pay'], ['take', 'make', 'do']),
    C('col-make-progress', 'make progress', 'make', 'มีความก้าวหน้า', 'You are making good progress with your English.', 'ภาษาอังกฤษของคุณก้าวหน้าไปมาก', 'You are ___ good progress with your English.', ['making'], ['doing', 'taking', 'giving']),
    C('col-ask-a-question', 'ask a question', 'ask', 'ถามคำถาม', 'Can I ask a question about the homework?', 'ขอถามเรื่องการบ้านได้ไหม', 'Can I ___ a question about the homework?', ['ask'], ['make', 'do', 'say'], 'ใช้ ask a question ไม่ใช่ make a question'),
    C('col-give-a-presentation', 'give a presentation', 'give', 'นำเสนองาน', 'I have to give a presentation tomorrow.', 'พรุ่งนี้ฉันต้องนำเสนองาน', 'I have to ___ a presentation tomorrow.', ['give', 'make', 'do'], ['say', 'take', 'speak']),
    C('col-attend-a-class', 'attend a class', 'attend', 'เข้าเรียน', 'She attends an English class every Saturday.', 'เธอเข้าเรียนภาษาอังกฤษทุกวันเสาร์', 'She ___ an English class every Saturday.', ['attends', 'takes', 'teaches'], ['assists', 'visits', 'goes']),
    C('col-write-an-essay', 'write an essay', 'write', 'เขียนเรียงความ', 'I have to write an essay about my family.', 'ฉันต้องเขียนเรียงความเกี่ยวกับครอบครัว', 'I have to ___ an essay about my family.', ['write'], ['make', 'do', 'say'], 'ใช้ write an essay ไม่ใช่ make an essay'),
    C('col-get-a-good-grade', 'get a good grade', 'get', 'ได้เกรดดี', 'She worked hard to get a good grade.', 'เธอทำงานหนักเพื่อให้ได้เกรดดี', 'She worked hard to ___ a good grade.', ['get', 'earn', 'receive', 'achieve'], ['take', 'make', 'win']),
  ]),
  dict(id='col-work', title='การทำงาน', titleEn='Work', tier='mid', items=[
    C('col-meet-a-deadline', 'meet a deadline', 'meet', 'ทำงานเสร็จทันกำหนด', 'We worked late to meet the deadline.', 'เราทำงานดึกเพื่อให้ทันกำหนดส่ง', 'We worked late to ___ the deadline.', ['meet', 'make', 'hit'], ['win', 'do', 'take']),
    C('col-attend-a-meeting', 'attend a meeting', 'attend', 'เข้าประชุม', 'All staff must attend the meeting.', 'พนักงานทุกคนต้องเข้าประชุม', 'All staff must ___ the meeting.', ['attend', 'join'], ['assist', 'visit', 'watch'], 'attend ไม่ต้องมี to · assist = ช่วยเหลือ (คนละความหมาย)'),
    C('col-make-a-phone-call', 'make a phone call', 'make', 'โทรศัพท์ (โทรออก)', 'I need to make a phone call.', 'ฉันต้องโทรศัพท์หน่อย', 'I need to ___ a phone call.', ['make'], ['do', 'say', 'play']),
    C('col-do-business', 'do business', 'do', 'ทำธุรกิจ (ค้าขาย)', 'We do business with companies in Japan.', 'เราทำธุรกิจกับบริษัทในญี่ปุ่น', 'We ___ business with companies in Japan.', ['do'], ['make', 'work', 'take']),
    C('col-earn-a-living', 'earn a living', 'earn', 'หาเลี้ยงชีพ', 'He earns a living as a taxi driver.', 'เขาหาเลี้ยงชีพด้วยการขับแท็กซี่', 'He ___ a living as a taxi driver.', ['earns', 'makes'], ['wins', 'takes', 'pays']),
    C('col-take-a-day-off', 'take a day off', 'take', 'ลางาน (หยุด 1 วัน)', 'I am going to take a day off next Friday.', 'วันศุกร์หน้าฉันจะลาหยุดหนึ่งวัน', 'I am going to ___ a day off next Friday.', ['take', 'have'], ['make', 'do', 'give']),
    C('col-run-a-business', 'run a business', 'run', 'บริหารกิจการ', 'My aunt runs a small business.', 'น้าของฉันบริหารธุรกิจเล็ก ๆ', 'My aunt ___ a small business.', ['runs', 'owns', 'manages', 'has', 'starts'], ['drives', 'walks', 'plays']),
    C('col-make-an-appointment', 'make an appointment', 'make', 'นัดหมาย', "I'd like to make an appointment with the doctor.", 'ฉันอยากนัดพบแพทย์', "I'd like to ___ an appointment with the doctor.", ['make', 'book', 'schedule', 'arrange', 'set'], ['do', 'take', 'put']),
    C('col-reach-an-agreement', 'reach an agreement', 'reach', 'บรรลุข้อตกลง', 'The two companies finally reached an agreement.', 'สองบริษัทบรรลุข้อตกลงในที่สุด', 'The two companies finally ___ an agreement.', ['reached', 'made', 'signed'], ['arrived', 'caught', 'won']),
    C('col-take-responsibility', 'take responsibility', 'take', 'รับผิดชอบ', 'You need to take responsibility for your work.', 'คุณต้องรับผิดชอบงานของตัวเอง', 'You need to ___ responsibility for your work.', ['take', 'accept'], ['make', 'do', 'give']),
  ]),
  dict(id='col-travel', title='การเดินทาง', titleEn='Travel', tier='mid', items=[
    C('col-book-a-room', 'book a room', 'book', 'จองห้องพัก', 'We booked a room near the beach.', 'เราจองห้องพักใกล้ชายหาด', 'We ___ a room near the beach.', ['booked', 'reserved', 'found', 'rented', 'got', 'took'], ['cooked', 'ordered', 'paid']),
    C('col-catch-a-flight', 'catch a flight', 'catch', 'ขึ้นเครื่องบิน (ให้ทัน)', 'I have to catch an early flight tomorrow.', 'พรุ่งนี้ฉันต้องขึ้นเครื่องเที่ยวเช้า', 'I have to ___ an early flight tomorrow.', ['catch', 'take', 'get', 'book'], ['win', 'fold', 'drive']),
    C('col-miss-the-bus', 'miss the bus', 'miss', 'ตกรถเมล์ (ไม่ทัน)', "Hurry up, or we'll miss the bus!", 'รีบหน่อย ไม่งั้นจะตกรถเมล์', "Hurry up, or we'll ___ the bus!", ['miss'], ['lose', 'fail', 'drop'], 'ตกรถ = miss ไม่ใช่ lose'),
    C('col-heavy-traffic', 'heavy traffic', 'heavy', 'รถติดมาก', 'We were late because of heavy traffic.', 'เรามาสายเพราะรถติดมาก', 'We were late because of ___ traffic.', ['heavy', 'bad'], ['strong', 'fat', 'tall'], 'ใช้ heavy traffic ไม่ใช่ strong traffic'),
    C('col-pack-your-bags', 'pack your bags', 'pack', 'จัดกระเป๋า', "Pack your bags; we're leaving at six.", 'จัดกระเป๋าได้แล้ว เราจะออกตอนหกโมง', "___ your bags; we're leaving at six.", ['pack'], ['make', 'do', 'cook']),
    C('col-take-a-trip', 'take a trip', 'take', 'ไปเที่ยว (เดินทางไปที่ใดที่หนึ่ง)', 'We took a trip to Chiang Mai last summer.', 'หน้าร้อนที่แล้วเราไปเที่ยวเชียงใหม่', 'We ___ a trip to Chiang Mai last summer.', ['took', 'made', 'planned'], ['did', 'went', 'gave']),
    C('col-take-a-photo', 'take a photo', 'take', 'ถ่ายรูป', 'Can you take a photo of us?', 'ช่วยถ่ายรูปให้เราหน่อยได้ไหม', 'Can you ___ a photo of us?', ['take', 'snap'], ['make', 'do', 'draw'], 'ใช้ take a photo ไม่ใช่ make a photo'),
    C('col-strong-wind', 'strong wind', 'strong', 'ลมแรง', 'A strong wind blew my umbrella away.', 'ลมแรงพัดร่มของฉันปลิวไป', 'A ___ wind blew my umbrella away.', ['strong', 'sudden', 'cold'], ['fat', 'tall', 'thick']),
    C('col-make-a-reservation', 'make a reservation', 'make', 'จองล่วงหน้า (โต๊ะ ห้อง)', "I'd like to make a reservation for two people.", 'ฉันขอจองสำหรับสองท่าน', "I'd like to ___ a reservation for two people.", ['make'], ['do', 'give', 'put']),
    C('col-travel-light', 'travel light', 'light', 'เดินทางแบบพกของน้อย', 'I always travel light, with just one small bag.', 'ฉันเดินทางแบบพกของน้อยเสมอ มีแค่กระเป๋าใบเล็กใบเดียว', 'I always travel ___, with just one small bag.', ['light'], ['thin', 'small', 'short']),
  ]),
  # ---------------- v1.36.1 ชุดใหม่ (ถาม–ตอบ 4 ตัวเลือก) ----------------
  dict(id='col-food', title='อาหารและการกิน', titleEn='Food & Cooking', tier='basic', items=[
    C('col-make-dinner', 'make dinner', 'make', 'ทำอาหารเย็น', 'I usually make dinner for my family.', 'ปกติฉันทำอาหารเย็นให้ครอบครัว', 'I usually ___ dinner for my family.', ['make', 'cook', 'prepare'], ['do', 'build', 'play'], 'ทำอาหาร ใช้ make/cook ไม่ใช้ do'),
    C('col-fast-food', 'fast food', 'fast', 'อาหารจานด่วน', 'Eating too much fast food is bad for your health.', 'การกินอาหารจานด่วนมากเกินไปไม่ดีต่อสุขภาพ', 'Eating too much ___ food is bad for your health.', ['fast', 'junk', 'fried', 'processed', 'sweet', 'spicy', 'oily'], ['quick', 'rapid', 'speedy'], 'ใช้ fast food ไม่ใช่ quick food'),
    C('col-bake-a-cake', 'bake a cake', 'bake', 'อบเค้ก', 'I baked a cake for my sister\'s birthday.', 'ฉันอบเค้กให้วันเกิดน้องสาว', "I ___ a cake for my sister's birthday.", ['baked', 'made', 'bought', 'ordered', 'got'], ['cooked', 'boiled', 'fried'], 'เค้ก ขนมปัง ใช้ bake (อบ) ไม่ใช้ cook'),
    C('col-set-the-table', 'set the table', 'set', 'จัดโต๊ะอาหาร', 'Can you set the table for dinner?', 'ช่วยจัดโต๊ะสำหรับมื้อเย็นได้ไหม', 'Can you ___ the table for dinner?', ['set', 'lay', 'clear', 'book'], ['put', 'make', 'do']),
    C('col-follow-a-recipe', 'follow a recipe', 'follow', 'ทำตามสูตรอาหาร', 'Just follow the recipe and the cake will be fine.', 'แค่ทำตามสูตร เค้กก็จะออกมาดี', 'Just ___ the recipe and the cake will be fine.', ['follow', 'use', 'read'], ['obey', 'chase', 'pass']),
    C('col-skip-breakfast', 'skip breakfast', 'skip', 'งดอาหารเช้า (ไม่กินมื้อเช้า)', "You shouldn't skip breakfast before an exam.", 'ไม่ควรงดอาหารเช้าก่อนสอบ', "You shouldn't ___ breakfast before an exam.", ['skip', 'miss'], ['jump', 'hop', 'drop']),
    C('col-heavy-meal', 'heavy meal', 'heavy', 'อาหารมื้อหนัก (อิ่มมาก)', "I don't want a heavy meal before bed.", 'ฉันไม่อยากกินมื้อหนักก่อนนอน', "I don't want a ___ meal before bed.", ['heavy', 'big', 'large', 'huge', 'rich', 'light', 'full', 'late', 'hot'], ['strong', 'thick', 'fat'], 'ตรงข้ามคือ light meal (มื้อเบา ๆ)'),
    C('col-boil-water', 'boil water', 'boil', 'ต้มน้ำ', 'Boil the water before you add the noodles.', 'ต้มน้ำก่อนใส่เส้น', '___ the water before you add the noodles.', ['boil', 'heat'], ['cook', 'fry', 'bake']),
    C('col-take-a-bite', 'take a bite', 'take', 'กัด (ชิม) หนึ่งคำ', 'Can I take a bite of your sandwich?', 'ขอกัดแซนด์วิชของเธอสักคำได้ไหม', 'Can I ___ a bite of your sandwich?', ['take', 'have'], ['make', 'do', 'give']),
    C('col-pay-the-bill', 'pay the bill', 'pay', 'จ่ายค่าอาหาร (เช็กบิล)', 'Let me pay the bill this time.', 'ครั้งนี้ให้ฉันจ่ายเองนะ', 'Let me ___ the bill this time.', ['pay', 'get', 'split', 'take', 'settle', 'cover'], ['buy', 'spend', 'cost']),
  ]),
  dict(id='col-health', title='สุขภาพ', titleEn='Health', tier='basic', items=[
    C('col-catch-a-cold', 'catch a cold', 'catch', 'เป็นหวัด', "Wear a jacket or you'll catch a cold.", 'ใส่เสื้อแจ็กเก็ตไว้ ไม่งั้นจะเป็นหวัด', "Wear a jacket or you'll ___ a cold.", ['catch', 'get', 'have'], ['take', 'make', 'do']),
    C('col-take-medicine', 'take medicine', 'take', 'กินยา', 'Take this medicine twice a day after meals.', 'กินยานี้วันละสองครั้งหลังอาหาร', '___ this medicine twice a day after meals.', ['take', 'use'], ['eat', 'make', 'do'], 'กินยา ใช้ take ไม่ใช้ eat'),
    C('col-get-some-rest', 'get some rest', 'get', 'พักผ่อน', 'You look tired. You should get some rest.', 'คุณดูเหนื่อย ควรพักผ่อนบ้างนะ', 'You look tired. You should ___ some rest.', ['get', 'have', 'take'], ['make', 'do', 'win']),
    C('col-keep-fit', 'keep fit', 'keep', 'รักษาหุ่น (ให้แข็งแรง)', 'I go swimming to keep fit.', 'ฉันว่ายน้ำเพื่อรักษาสุขภาพให้แข็งแรง', 'I go swimming to ___ fit.', ['keep', 'stay', 'get'], ['make', 'hold', 'do']),
    C('col-lose-weight', 'lose weight', 'lose', 'ลดน้ำหนัก (น้ำหนักลง)', 'My dad wants to lose weight before summer.', 'พ่ออยากลดน้ำหนักก่อนหน้าร้อน', 'My dad wants to ___ weight before summer.', ['lose', 'gain', 'put on'], ['miss', 'fall', 'throw'], 'ลดน้ำหนัก = lose weight · น้ำหนักขึ้น = gain / put on weight'),
    C('col-feel-sick', 'feel sick', 'feel', 'รู้สึกไม่สบาย (คลื่นไส้)', 'I feel sick after eating too much.', 'ฉันรู้สึกไม่สบายหลังกินมากเกินไป', 'I ___ sick after eating too much.', ['feel', 'felt', 'get', 'got'], ['make', 'do', 'have']),
    C('col-go-on-a-diet', 'go on a diet', 'go', 'คุมอาหาร (เริ่มควบคุมการกิน)', "I'm going on a diet after the holidays.", 'หลังวันหยุดฉันจะคุมอาหาร', "I'm ___ on a diet after the holidays.", ['going'], ['making', 'doing', 'taking']),
    C('col-do-exercise', 'do exercise', 'do', 'ออกกำลังกาย', 'I try to do some exercise every day.', 'ฉันพยายามออกกำลังกายทุกวัน', 'I try to ___ some exercise every day.', ['do', 'get', 'take'], ['make', 'play', 'give'], 'ใช้ do exercise ไม่ใช่ make exercise'),
    C('col-see-a-doctor', 'see a doctor', 'see', 'ไปหาหมอ', 'If the pain gets worse, you should see a doctor.', 'ถ้าปวดมากขึ้นควรไปหาหมอ', 'If the pain gets worse, you should ___ a doctor.', ['see', 'visit', 'call', 'consult'], ['meet', 'look', 'watch'], 'ไปหาหมอ = see a doctor (ไม่ใช่ meet a doctor)'),
    C('col-sore-throat', 'sore throat', 'sore', 'เจ็บคอ', "I can't sing today because I have a sore throat.", 'วันนี้ฉันร้องเพลงไม่ได้เพราะเจ็บคอ', "I can't sing today because I have a ___ throat.", ['sore'], ['sick', 'hurt', 'ill']),
  ]),
  dict(id='col-people', title='ความรู้สึกและผู้คน', titleEn='Feelings & People', tier='mid', items=[
    C('col-keep-a-promise', 'keep a promise', 'keep', 'รักษาสัญญา', 'He always keeps his promises.', 'เขารักษาสัญญาเสมอ', 'He always ___ his promises.', ['keeps', 'makes', 'breaks'], ['holds', 'does', 'saves'], 'ผิดสัญญา = break a promise'),
    C('col-tell-the-truth', 'tell the truth', 'tell', 'พูดความจริง', 'Please tell me the truth.', 'ได้โปรดบอกความจริงกับฉัน', 'You should always ___ the truth.', ['tell', 'speak'], ['say', 'talk', 'give'], 'tell the truth / tell a lie (ไม่ใช้ say)'),
    C('col-lose-your-temper', 'lose your temper', 'lose', 'โมโห (ควบคุมอารมณ์ไม่ได้)', 'Try not to lose your temper with the children.', 'พยายามอย่าโมโหใส่เด็ก ๆ', 'Try not to ___ your temper with the children.', ['lose'], ['miss', 'drop', 'break']),
    C('col-fall-in-love', 'fall in love', 'fall', 'ตกหลุมรัก', 'They fell in love at university.', 'พวกเขาตกหลุมรักกันตอนเรียนมหาวิทยาลัย', 'They ___ in love at university.', ['fell'], ['dropped', 'went', 'came']),
    C('col-make-a-decision', 'make a decision', 'make', 'ตัดสินใจ', 'I need more time to make a decision.', 'ฉันต้องการเวลาเพิ่มเพื่อตัดสินใจ', 'I need more time to ___ a decision.', ['make', 'take', 'reach'], ['do', 'give', 'put']),
    C('col-have-fun', 'have fun', 'have', 'สนุก', 'We had a lot of fun at the party.', 'เราสนุกมากที่งานปาร์ตี้', 'We ___ a lot of fun at the party.', ['had'], ['did', 'took', 'got'], 'make fun of = ล้อเลียน (คนละความหมาย)'),
    C('col-hold-hands', 'hold hands', 'hold', 'จับมือกัน', 'The children held hands as they crossed the road.', 'เด็ก ๆ จับมือกันตอนข้ามถนน', 'The children ___ hands as they crossed the road.', ['held', 'joined'], ['kept', 'carried', 'got']),
    C('col-give-advice', 'give advice', 'give', 'ให้คำแนะนำ', 'Can you give me some advice about my essay?', 'ช่วยแนะนำเรื่องเรียงความของฉันหน่อยได้ไหม', 'Can you ___ me some advice about my essay?', ['give', 'offer'], ['make', 'do', 'say']),
    C('col-close-friend', 'close friend', 'close', 'เพื่อนสนิท', 'Mai is my close friend; we tell each other everything.', 'ใหม่เป็นเพื่อนสนิทของฉัน เราเล่าทุกเรื่องให้กันฟัง', 'Mai is my ___ friend; we tell each other everything.', ['close', 'best', 'good', 'old', 'dear', 'true'], ['near', 'tight', 'short'], 'เพื่อนสนิท = close friend (ไม่ใช่ near friend)'),
    C('col-pay-a-compliment', 'pay a compliment', 'pay', 'ชมเชย (กล่าวคำชม)', 'He paid me a compliment on my English.', 'เขาชมภาษาอังกฤษของฉัน', 'He ___ me a compliment on my English.', ['paid', 'gave'], ['made', 'did', 'said']),
  ]),
  dict(id='col-money', title='เงินและการซื้อของ', titleEn='Money & Shopping', tier='mid', items=[
    C('col-save-money', 'save money', 'save', 'เก็บเงิน (ออมเงิน)', "I'm saving money for a new phone.", 'ฉันกำลังเก็บเงินซื้อโทรศัพท์เครื่องใหม่', "I'm ___ money for a new phone.", ['saving'], ['storing', 'holding', 'staying']),
    C('col-spend-money', 'spend money', 'spend', 'ใช้เงิน', "Don't spend all your money on games.", 'อย่าใช้เงินทั้งหมดไปกับเกม', "Don't ___ all your money on games.", ['spend', 'waste', 'lose', 'bet', 'blow'], ['pay', 'cost', 'buy']),
    C('col-borrow-money', 'borrow money', 'borrow', 'ยืมเงิน', 'Can I borrow some money from you?', 'ขอยืมเงินหน่อยได้ไหม', 'Can I ___ some money from you?', ['borrow', 'get', 'take', 'have'], ['lend', 'rent', 'loan'], 'borrow = ยืม (จากคนอื่น) · lend = ให้ยืม'),
    C('col-make-money', 'make money', 'make', 'หาเงิน (ทำเงิน)', 'He makes money by selling cakes online.', 'เขาหาเงินจากการขายเค้กออนไลน์', 'He ___ money by selling cakes online.', ['makes', 'earns', 'raises'], ['does', 'builds', 'creates']),
    C('col-pay-in-cash', 'pay in cash', 'cash', 'จ่ายเป็นเงินสด', 'Can I pay in cash, or do I need a card?', 'จ่ายเป็นเงินสดได้ไหม หรือต้องใช้บัตร', 'Can I pay in ___, or do I need a card?', ['cash', 'full', 'advance'], ['money', 'coin', 'note']),
    C('col-good-value', 'good value', 'value', 'คุ้มค่า (คุ้มราคา)', 'This bag is good value for money.', 'กระเป๋าใบนี้คุ้มค่าเงิน', 'This bag is good ___ for money.', ['value'], ['cost', 'worth', 'charge'], 'คุ้มค่าเงิน = good value for money'),
    C('col-on-sale', 'on sale', 'sale', 'ลดราคา', 'These shoes are on sale this week.', 'รองเท้าคู่นี้ลดราคาสัปดาห์นี้', 'These shoes are on ___ this week — 30% off!', ['sale', 'offer', 'special'], ['sell', 'price', 'cheap']),
    C('col-go-shopping', 'go shopping', 'go', 'ไปซื้อของ (ช้อปปิ้ง)', "Let's go shopping on Saturday.", 'วันเสาร์ไปช้อปปิ้งกันเถอะ', "Let's ___ shopping on Saturday.", ['go'], ['make', 'play', 'take'], 'go shopping = ไปซื้อของ · do the shopping = ซื้อของใช้ประจำบ้าน'),
    C('col-high-price', 'high price', 'high', 'ราคาสูง (แพง)', 'Everything in this shop has a very high price.', 'ของทุกอย่างในร้านนี้ราคาสูงมาก', 'Everything in this shop has a very ___ price.', ['high', 'low', 'good', 'fair', 'reasonable'], ['expensive', 'big', 'tall'], 'price ใช้ high/low (ไม่ใช่ expensive price)'),
    C('col-open-an-account', 'open an account', 'open', 'เปิดบัญชี (ธนาคาร)', "I'd like to open a bank account.", 'ฉันอยากเปิดบัญชีธนาคาร', "I'd like to ___ a bank account.", ['open', 'close', 'have'], ['begin', 'do', 'put'], 'เปิดบัญชี = open an account'),
  ]),
]

def P(id, verb, th, sep, ex, exTh, fill, wrong, order=None, demo=None, note=None):
    """order = (chips, [ลำดับที่ถูก, ...]) · demo = (กรรมคำนาม, สรรพนาม) — ใช้สอนตำแหน่งกรรม (เฉพาะกริยาที่มีกรรม)
    v1.36.1 รอบฝึกเป็น 4 ตัวเลือกทั้งหมด → order ไม่บังคับ (ชุดใหม่ไม่มี)"""
    d = dict(id=id, verb=verb, th=th, sep=sep, example=ex, exampleTh=exTh, fill=fill, wrong=wrong, demo=demo, note=note)
    if order: d['order'] = dict(chips=order[0], accept=order[1])
    return d

def sep2(pre, v, p, obj, post=''):
    """กริยาแยกได้ + กรรมคำนาม: รับทั้งสองลำดับ"""
    chips = [*pre, v, p, obj] + ([post] if post else [])
    a = [*pre, v, p, obj] + ([post] if post else []); b = [*pre, v, obj, p] + ([post] if post else [])
    return chips, [a, b]
def pron(pre, v, p, pr, post=''):
    """กริยาแยกได้ + สรรพนาม: สรรพนามต้องอยู่กลางเท่านั้น"""
    chips = [*pre, v, p, pr] + ([post] if post else [])
    return chips, [[*pre, v, pr, p] + ([post] if post else [])]
def fixed(*chips):
    return list(chips), [list(chips)]

PHRASAL = [
  dict(id='pv-daily', title='ชีวิตประจำวัน', titleEn='Daily Life', tier='basic', items=[
    P('pv-wake-up', 'wake up', 'ตื่นนอน', 'intr', 'I wake up at six every day.', 'ฉันตื่นนอนตอนหกโมงทุกวัน',
      'What time do you ___ on Sundays?', ['turn off', 'put on', 'throw away'], fixed('I', 'wake', 'up', 'at six')),
    P('pv-get-up', 'get up', 'ลุกจากเตียง', 'intr', 'I get up as soon as my alarm rings.', 'ฉันลุกจากเตียงทันทีที่นาฬิกาปลุกดัง',
      'I ___ as soon as my alarm rings.', ['look for', 'pick up', 'turn on'], fixed('I', 'get', 'up', 'as soon as', 'my alarm rings'),
      note='wake up = ลืมตาตื่น · get up = ลุกออกจากเตียง'),
    P('pv-turn-on', 'turn on', 'เปิด (ไฟ เครื่องใช้ไฟฟ้า)', 'sep', 'Can you turn on the light?', 'ช่วยเปิดไฟหน่อยได้ไหม',
      "It's dark in here. Can you ___ the light?", ['throw away', 'wake up', 'give up'], sep2(['Can', 'you'], 'turn', 'on', 'the light'), demo=('the light', 'it')),
    P('pv-turn-off', 'turn off', 'ปิด (ไฟ เครื่องใช้ไฟฟ้า)', 'sep', 'Please turn off the TV before you go to bed.', 'ปิดทีวีก่อนเข้านอนด้วยนะ',
      "Don't forget to ___ the TV before bed.", ['wake up', 'look for', 'get up'], pron(['Can', 'you'], 'turn', 'off', 'it'), demo=('the TV', 'it')),
    P('pv-turn-down-volume', 'turn down', 'ลดระดับ (เสียง ไฟ ความร้อน)', 'sep', 'Could you turn down the music? I am trying to sleep.', 'ช่วยลดเสียงเพลงหน่อยได้ไหม ฉันกำลังจะนอน',
      'The music is too loud. Please ___ the volume.', ['wake up', 'throw away', 'look for'], sep2(['Could', 'you'], 'turn', 'down', 'the volume'), demo=('the volume', 'it'),
      note='turn down มีอีกความหมาย = ปฏิเสธข้อเสนอ (ชุด "การทำงาน")'),
    P('pv-put-on', 'put on', 'สวมใส่ (เสื้อผ้า)', 'sep', 'Put on your coat; it is cold outside.', 'ใส่เสื้อโค้ตสิ ข้างนอกหนาว',
      'It is cold, so you should ___ a jacket.', ['take off', 'turn off', 'wake up'], sep2(['You', 'should'], 'put', 'on', 'a jacket'), demo=('your coat', 'it')),
    P('pv-take-off-clothes', 'take off', 'ถอด (เสื้อผ้า รองเท้า)', 'sep', 'Please take off your shoes before you come in.', 'กรุณาถอดรองเท้าก่อนเข้ามา',
      'In Thai homes, we ___ our shoes before we go inside.', ['turn on', 'wake up', 'get up'], pron(['Please'], 'take', 'off', 'them'), demo=('your shoes', 'them'),
      note='take off มีอีกความหมาย = (เครื่องบิน) ขึ้นบิน (ชุด "การเดินทาง")'),
    P('pv-look-for', 'look for', 'มองหา (ค้นหา)', 'insep', "I'm looking for my keys.", 'ฉันกำลังหากุญแจอยู่',
      "I can't find my phone. Can you help me ___ it?", ['wake up', 'get up', 'turn off'], fixed('Can', 'you', 'help', 'me', 'look', 'for', 'my phone'), demo=('my keys', 'them'),
      note='แยกไม่ได้: look for them (ไม่ใช่ look them for)'),
    P('pv-pick-up-lift', 'pick up', 'หยิบ (ยกขึ้นจากพื้น)', 'sep', 'Can you pick up that pen for me?', 'ช่วยหยิบปากกาด้ามนั้นให้หน่อยได้ไหม',
      'Please ___ your toys from the floor.', ['turn on', 'wake up', 'get up'], sep2(['Please'], 'pick', 'up', 'your toys'), demo=('the pen', 'it'),
      note='pick up มีอีกความหมาย = ไปรับใครสักคน (ชุด "การเดินทาง")'),
    P('pv-throw-away', 'throw away', 'ทิ้ง (ขยะ ของไม่ใช้)', 'sep', "Don't throw away that box; we can use it.", 'อย่าทิ้งกล่องนั้นนะ เรายังใช้ได้',
      "Don't ___ plastic bottles. Recycle them!", ['wake up', 'get up', 'turn on'], pron(['Please', "don't"], 'throw', 'away', 'them'), demo=('the box', 'it')),
  ]),
  dict(id='pv-study', title='การเรียน', titleEn='Study', tier='basic', items=[
    P('pv-look-up', 'look up', 'เปิดหา (ในพจนานุกรม อินเทอร์เน็ต)', 'sep', "If you don't know a word, look it up in the dictionary.", 'ถ้าไม่รู้ความหมายของคำ ให้เปิดหาในพจนานุกรม',
      'I need to ___ this word in the dictionary.', ['give up', 'catch up', 'hand in'], pron(['You', 'can'], 'look', 'up', 'it', 'online'), demo=('the word', 'it')),
    P('pv-hand-in', 'hand in', 'ส่ง (การบ้าน รายงาน)', 'sep', 'Please hand in your homework on Friday.', 'กรุณาส่งการบ้านวันศุกร์',
      'You must ___ your report by Monday.', ['look up', 'catch up', 'find out'], sep2(['You', 'must'], 'hand', 'in', 'your report'), demo=('your homework', 'it')),
    P('pv-go-over', 'go over', 'ทบทวน (ตรวจดูอีกครั้ง)', 'insep', "Let's go over the notes before the test.", 'มาทบทวนโน้ตกันก่อนสอบ',
      "Let's ___ the answers together.", ['wake up', 'catch up', 'get up'], fixed("Let's", 'go', 'over', 'the notes'), demo=('the notes', 'them'),
      note='แยกไม่ได้: go over them'),
    P('pv-figure-out', 'figure out', 'คิดออก (หาคำตอบได้)', 'sep', "I can't figure out this maths problem.", 'ฉันคิดโจทย์คณิตข้อนี้ไม่ออก',
      'It took me an hour to ___ the answer.', ['wake up', 'get up', 'catch up'], sep2(['I'], 'figured', 'out', 'the answer'), demo=('the answer', 'it')),
    P('pv-fill-in', 'fill in', 'กรอก (แบบฟอร์ม)', 'sep', 'Please fill in this form.', 'กรุณากรอกแบบฟอร์มนี้',
      'Please ___ the application form with a black pen.', ['look up', 'give up', 'catch up'], pron(['Please'], 'fill', 'in', 'it'), demo=('the form', 'it'),
      note='อังกฤษแบบอเมริกันนิยม fill out'),
    P('pv-write-down', 'write down', 'จดลงไป', 'sep', 'Write down the new words in your notebook.', 'จดคำศัพท์ใหม่ลงสมุด',
      'Let me ___ your phone number so I do not forget it.', ['give up', 'catch up', 'wake up'], sep2(['Please'], 'write', 'down', 'the new words'), demo=('the words', 'them')),
    P('pv-catch-up', 'catch up', 'ตามให้ทัน (งาน บทเรียน)', 'intr', 'I missed a week of school, so I need to catch up.', 'ฉันขาดเรียนไปหนึ่งสัปดาห์ เลยต้องตามให้ทัน',
      'I was sick last week, so I have to work hard to ___.', ['look up', 'fill in', 'hand in'], fixed('I', 'need', 'to', 'catch', 'up', 'with the class')),
    P('pv-give-up', 'give up', 'ยอมแพ้ (เลิกพยายาม)', 'intr', "Don't give up! You can do it.", 'อย่ายอมแพ้นะ คุณทำได้',
      "The test is hard, but don't ___!", ['look up', 'write down', 'fill in'], fixed('She', 'never', 'gives', 'up')),
    P('pv-find-out', 'find out', 'ทราบ (หาข้อมูลจนรู้)', 'clause', 'I found out that the test was moved to Monday.', 'ฉันเพิ่งรู้ว่าการสอบเลื่อนไปวันจันทร์',
      "Let's ___ what time the library opens.", ['catch up', 'give up', 'wake up'], fixed("Let's", 'find', 'out', 'what time', 'the library opens'),
      note='มักตามด้วยประโยค (what / when / that ...)'),
    P('pv-point-out', 'point out', 'ชี้ให้เห็น', 'sep', 'The teacher pointed out my mistakes.', 'ครูชี้ให้เห็นข้อผิดพลาดของฉัน',
      'Can you ___ any mistakes in my essay?', ['catch up', 'give up', 'wake up'], sep2(['The', 'teacher'], 'pointed', 'out', 'my mistakes'), demo=('the mistake', 'it')),
  ]),
  dict(id='pv-work', title='การทำงาน', titleEn='Work', tier='mid', items=[
    P('pv-turn-down-offer', 'turn down', 'ปฏิเสธ (ข้อเสนอ คำเชิญ)', 'sep', 'She turned down the job offer.', 'เธอปฏิเสธข้อเสนองานนั้น',
      'The salary was too low, so he decided to ___ the offer.', ['carry out', 'call back', 'run out of'], sep2(['She'], 'turned', 'down', 'the offer'), demo=('the offer', 'it'),
      note='turn down มีอีกความหมาย = ลดเสียง (ชุด "ชีวิตประจำวัน")'),
    P('pv-set-up', 'set up', 'ก่อตั้ง (จัดตั้ง)', 'sep', 'They set up their own company in 2020.', 'พวกเขาก่อตั้งบริษัทของตัวเองในปี 2020',
      'She wants to ___ her own business.', ['call back', 'run out of', 'put off'], sep2(['They'], 'set', 'up', 'a company'), demo=('a company', 'it')),
    P('pv-carry-out', 'carry out', 'ดำเนินการ (ทำตามแผน)', 'sep', 'The team carried out a survey of 500 customers.', 'ทีมทำแบบสำรวจลูกค้า 500 คน',
      'We need to ___ more tests before we launch the product.', ['call back', 'check in', 'get off'], sep2(['The', 'team'], 'carried', 'out', 'the survey'), demo=('the survey', 'it')),
    P('pv-call-back', 'call back', 'โทรกลับ', 'sep', "I'm busy now. Can I call you back later?", 'ตอนนี้ยุ่งอยู่ เดี๋ยวโทรกลับได้ไหม',
      "Sorry, I missed your call. I'll ___ the customer as soon as possible.", ['carry out', 'turn down', 'set up'], pron(['Can', 'I'], 'call', 'back', 'you', 'later'), demo=('the customer', 'her')),
    P('pv-put-off', 'put off', 'เลื่อนออกไป', 'sep', 'They put off the meeting until next week.', 'พวกเขาเลื่อนการประชุมไปสัปดาห์หน้า',
      "Let's ___ the meeting until Friday.", ['call back', 'come up with', 'run out of'], sep2(['They'], 'put', 'off', 'the meeting'), demo=('the meeting', 'it')),
    P('pv-take-over', 'take over', 'รับช่วงต่อ (เข้าควบคุม)', 'sep', 'A bigger company took over our firm last year.', 'บริษัทที่ใหญ่กว่าเข้าซื้อกิจการเราเมื่อปีที่แล้ว',
      'Can you ___ my class while I am away?', ['run out of', 'look forward to', 'get off'], sep2(['Anna', 'will'], 'take', 'over', 'the project'), demo=('the project', 'it')),
    P('pv-deal-with', 'deal with', 'จัดการ (รับมือ)', 'insep', 'I have to deal with a lot of emails every day.', 'ฉันต้องจัดการอีเมลจำนวนมากทุกวัน',
      'Who is going to ___ this problem?', ['call back', 'check in', 'set off'], fixed('Who', 'will', 'deal', 'with', 'the problem'), demo=('the problem', 'it'),
      note='แยกไม่ได้: deal with it'),
    P('pv-come-up-with', 'come up with', 'คิดขึ้นมา (ไอเดีย แผน)', 'insep', 'She came up with a great idea.', 'เธอคิดไอเดียเจ๋ง ๆ ขึ้นมาได้',
      'We need to ___ a better plan.', ['call back', 'check out', 'get off'], fixed('She', 'came', 'up', 'with', 'a great idea'), demo=('a plan', 'it')),
    P('pv-run-out-of', 'run out of', '(ของ เวลา) หมด', 'insep', 'The printer has run out of paper.', 'เครื่องพิมพ์กระดาษหมด',
      "We're going to ___ time if we don't hurry.", ['come up with', 'call back', 'check in'], fixed('We', 'have', 'run', 'out', 'of', 'paper'), demo=('paper', 'it')),
    P('pv-follow-up', 'follow up', 'ติดตามผล', 'intr', "I'll follow up on your request tomorrow.", 'พรุ่งนี้ฉันจะติดตามเรื่องที่คุณขอ',
      "I'll ___ on this email next week.", ['set up', 'carry out', 'turn down'], fixed("I'll", 'follow', 'up', 'on', 'your request'),
      note='มักตามด้วย on + เรื่องที่ติดตาม'),
  ]),
  dict(id='pv-travel', title='การเดินทาง', titleEn='Travel', tier='mid', items=[
    P('pv-check-in', 'check in', 'เช็กอิน (ลงทะเบียนเข้าพัก ขึ้นเครื่อง)', 'intr', 'We checked in at the hotel at three o\'clock.', 'เราเช็กอินที่โรงแรมตอนบ่ายสามโมง',
      'You must ___ at least two hours before your flight.', ['pick up', 'drop off', 'look forward to'], fixed('We', 'checked', 'in', 'at the hotel')),
    P('pv-check-out', 'check out', 'เช็กเอาต์ (คืนห้องพัก)', 'intr', 'We have to check out of the hotel by noon.', 'เราต้องเช็กเอาต์จากโรงแรมก่อนเที่ยง',
      'Guests must ___ by 11 a.m.', ['pick up', 'drop off', 'get on'], fixed('We', 'checked', 'out', 'of the hotel')),
    P('pv-set-off', 'set off', 'ออกเดินทาง', 'intr', 'We set off early to avoid the traffic.', 'เราออกเดินทางแต่เช้าเพื่อเลี่ยงรถติด',
      "If we ___ at six, we'll arrive before lunch.", ['pick up', 'drop off', 'look forward to'], fixed('We', 'set', 'off', 'early')),
    P('pv-get-on', 'get on', 'ขึ้น (รถเมล์ รถไฟ เครื่องบิน)', 'insep', 'Get on the bus at the next stop.', 'ขึ้นรถเมล์ที่ป้ายถัดไป',
      'Hurry! We need to ___ the train now.', ['set off', 'check in', 'get around'], fixed('We', 'got', 'on', 'the train'), demo=('the bus', 'it'),
      note='รถเมล์ รถไฟ เครื่องบิน ใช้ get on · รถยนต์/แท็กซี่ใช้ get into'),
    P('pv-get-off', 'get off', 'ลง (จากรถเมล์ รถไฟ)', 'insep', 'Get off the bus at the museum.', 'ลงรถเมล์ที่พิพิธภัณฑ์',
      'We need to ___ the bus at the next stop.', ['set off', 'check in', 'get around'], fixed('She', 'got', 'off', 'the bus'), demo=('the bus', 'it')),
    P('pv-take-off-plane', 'take off', '(เครื่องบิน) ขึ้นบิน', 'intr', 'The plane took off on time.', 'เครื่องบินขึ้นบินตรงเวลา',
      'Please fasten your seat belt; the plane is about to ___.', ['pick up', 'drop off', 'look forward to'], fixed('The plane', 'took', 'off', 'on time'),
      note='take off มีอีกความหมาย = ถอด (เสื้อผ้า) (ชุด "ชีวิตประจำวัน")'),
    P('pv-pick-up-person', 'pick up', 'ไปรับ (ใครบางคน)', 'sep', "I'll pick you up at the airport.", 'ฉันจะไปรับคุณที่สนามบิน',
      'Can you ___ Grandma from the station?', ['check in', 'set off', 'get around'], pron(["I'll"], 'pick', 'up', 'you', 'at the airport'), demo=('my sister', 'her'),
      note='pick up มีอีกความหมาย = หยิบขึ้นมา (ชุด "ชีวิตประจำวัน")'),
    P('pv-drop-off', 'drop off', 'ไปส่ง (ใครบางคน ของ)', 'sep', 'Can you drop me off at the station?', 'ช่วยไปส่งฉันที่สถานีได้ไหม',
      "I'll ___ the kids at school on my way to work.", ['check in', 'set off', 'get around'], sep2(["I'll"], 'drop', 'off', 'the kids', 'at school'), demo=('the kids', 'them')),
    P('pv-look-forward-to', 'look forward to', 'ตั้งตารอ', 'insep', "I'm looking forward to the trip.", 'ฉันตั้งตารอทริปนี้',
      'I ___ seeing you next week.', ['check out', 'set off', 'get around'], fixed("I'm", 'looking', 'forward', 'to', 'the trip'), demo=('the trip', 'it'),
      note='ตามด้วยคำนาม หรือ กริยา -ing (look forward to seeing ...)'),
    P('pv-get-around', 'get around', 'เดินทางไปไหนมาไหน (ในเมือง)', 'intr', 'It is easy to get around Bangkok by Skytrain.', 'เดินทางไปไหนมาไหนในกรุงเทพฯ ด้วยรถไฟฟ้าได้ง่าย',
      "What's the best way to ___ the city?", ['check in', 'set off', 'take off'], fixed('It', 'is', 'easy', 'to', 'get', 'around', 'by train')),
  ]),
  # ---------------- v1.36.1 ชุดใหม่ (ถาม–ตอบ 4 ตัวเลือก · ไม่มีข้อเรียงคำ) ----------------
  dict(id='pv-home', title='บ้านและครอบครัว', titleEn='Home & Family', tier='basic', items=[
    P('pv-clean-up', 'clean up', 'ทำความสะอาด (ให้สะอาดเรียบร้อย)', 'sep', 'Please clean up your room before dinner.', 'เก็บกวาดห้องของลูกก่อนมื้อเย็นนะ',
      'Your room is a mess. Please ___ your room before dinner.', ['grow up', 'take after', 'get along'], demo=('your room', 'it')),
    P('pv-grow-up', 'grow up', 'เติบโต (เป็นผู้ใหญ่)', 'intr', 'I grew up in Chiang Mai.', 'ฉันเติบโตที่เชียงใหม่',
      'I want to be a doctor when I ___.', ['clean up', 'look after', 'put away']),
    P('pv-look-after', 'look after', 'ดูแล (คน สัตว์ ของ)', 'insep', 'Can you look after my cat while I am away?', 'ช่วยดูแลแมวของฉันตอนฉันไม่อยู่ได้ไหม',
      'Who will ___ the baby while you are at work?', ['grow up', 'get along', 'eat out'], demo=('the baby', 'her')),
    P('pv-take-after', 'take after', 'เหมือน (พ่อแม่ ญาติ) — หน้าตาหรือนิสัย', 'insep', 'She takes after her mother; they are both very kind.', 'เธอเหมือนแม่ ทั้งคู่ใจดีมาก',
      'Do you ___ your mother or your father?', ['grow up', 'eat out', 'move in'], demo=('her mother', 'her')),
    P('pv-get-along', 'get along', 'เข้ากันได้ดี (กับคนอื่น)', 'intr', 'I get along well with my sister.', 'ฉันเข้ากับพี่สาวได้ดี',
      'Do you ___ with your brother?', ['take after', 'put away', 'look after'], note='ตามด้วย with + คน (get along with someone)'),
    P('pv-put-away', 'put away', 'เก็บเข้าที่', 'sep', 'Put your toys away when you finish playing.', 'เล่นเสร็จแล้วเก็บของเล่นเข้าที่ด้วย',
      'Please ___ your toys when you finish playing.', ['grow up', 'get along', 'eat out'], demo=('your toys', 'them')),
    P('pv-bring-up', 'bring up', 'เลี้ยงดู (ลูก)', 'sep', 'My grandparents brought me up.', 'ปู่ย่าเป็นคนเลี้ยงดูฉันมา',
      'It is not easy to ___ three children alone.', ['get along', 'grow up', 'eat out'], demo=('three children', 'them'), note='bring up มีอีกความหมาย = ยกเรื่องขึ้นมาพูด'),
    P('pv-eat-out', 'eat out', 'ไปกินข้าวนอกบ้าน', 'intr', 'We eat out every Friday night.', 'เราไปกินข้าวนอกบ้านทุกคืนวันศุกร์',
      "I'm too tired to cook. Let's ___ tonight.", ['put away', 'take after', 'look after']),
    P('pv-move-in', 'move in', 'ย้ายเข้ามาอยู่', 'intr', 'Our new neighbours moved in last week.', 'เพื่อนบ้านใหม่ย้ายเข้ามาอยู่เมื่อสัปดาห์ที่แล้ว',
      'The new neighbours will ___ next week.', ['look after', 'bring up', 'put away']),
    P('pv-hang-up', 'hang up', 'วางสาย (โทรศัพท์)', 'intr', "Don't hang up — I'm still talking!", 'อย่าเพิ่งวางสาย ฉันยังพูดไม่จบ',
      "Please don't ___; I haven't finished talking.", ['look after', 'bring up', 'take after']),
  ]),
  dict(id='pv-social', title='เพื่อนและการเข้าสังคม', titleEn='Friends & Social Life', tier='mid', items=[
    P('pv-hang-out', 'hang out', 'ไปเที่ยวเล่น (ใช้เวลาด้วยกัน)', 'intr', 'We usually hang out at the mall after school.', 'หลังเลิกเรียนเรามักไปเที่ยวเล่นที่ห้าง',
      'Do you want to ___ at my place this weekend?', ['call off', 'let down', 'put up with']),
    P('pv-call-off', 'call off', 'ยกเลิก (งาน นัด กิจกรรม)', 'sep', 'They called off the party because of the rain.', 'พวกเขายกเลิกปาร์ตี้เพราะฝนตก',
      'We had to ___ the picnic because of the storm.', ['hang out', 'show up', 'get over'], demo=('the party', 'it')),
    P('pv-show-up', 'show up', 'มาถึง (มาตามนัด)', 'intr', 'Only five people showed up to the meeting.', 'มีคนมาประชุมแค่ห้าคน',
      "We waited for an hour, but he didn't ___.", ['call off', 'let down', 'put up with']),
    P('pv-let-down', 'let down', 'ทำให้ผิดหวัง', 'sep', 'I promised to help, and I will not let you down.', 'ฉันสัญญาว่าจะช่วย และจะไม่ทำให้เธอผิดหวัง',
      "Please don't ___ your team; they are counting on you.", ['show up', 'hang out', 'grow up'], demo=('your friends', 'them')),
    P('pv-make-up', 'make up', 'คืนดีกัน', 'intr', 'They had a fight but made up the next day.', 'พวกเขาทะเลาะกัน แต่วันรุ่งขึ้นก็คืนดีกัน',
      'They argued yesterday, but I hope they ___ soon.', ['call off', 'let down', 'look up to'], note='make up มีหลายความหมาย เช่น แต่งเรื่อง · แต่งหน้า — ข้อนี้คือ "คืนดีกัน"'),
    P('pv-break-up', 'break up', 'เลิกกัน (คู่รัก)', 'intr', 'Tom and Lisa broke up last month.', 'ทอมกับลิซ่าเลิกกันเมื่อเดือนที่แล้ว',
      'They decided to ___ after five years together.', ['call off', 'let down', 'look up to']),
    P('pv-get-over', 'get over', 'หายจาก (ความเสียใจ อาการป่วย)', 'insep', 'It took her months to get over the bad news.', 'เธอใช้เวลาหลายเดือนกว่าจะทำใจกับข่าวร้ายได้',
      'It took him a long time to ___ his illness.', ['show up', 'hang out', 'grow up'], demo=('the cold', 'it')),
    P('pv-look-up-to', 'look up to', 'นับถือ (ยกย่องเป็นแบบอย่าง)', 'insep', 'I have always looked up to my older brother.', 'ฉันนับถือพี่ชายมาตลอด',
      'Many young players ___ famous athletes.', ['show up', 'hang out', 'break up'], demo=('my teacher', 'him'), note='คนละคำกับ look up (เปิดหาคำ) ในชุด "การเรียน"'),
    P('pv-put-up-with', 'put up with', 'ทน (กับสิ่งที่ไม่ชอบ)', 'insep', "I can't put up with this noise any longer.", 'ฉันทนเสียงดังนี้ต่อไปไม่ไหวแล้ว',
      'How do you ___ such a noisy neighbour?', ['show up', 'hang out', 'break up'], demo=('the noise', 'it')),
    P('pv-ask-out', 'ask out', 'ชวนไปเดต', 'sep', 'He finally asked her out.', 'ในที่สุดเขาก็ชวนเธอไปเดต',
      'He is too shy to ___ the girl in his class.', ['show up', 'hang out', 'grow up'], demo=('the girl', 'her')),
  ]),
  dict(id='pv-problems', title='ปัญหาและการแก้ไข', titleEn='Problems & Solutions', tier='mid', items=[
    P('pv-break-down', 'break down', '(รถ เครื่องจักร) เสีย', 'intr', 'Our car broke down on the highway.', 'รถของเราเสียกลางทางด่วน',
      "I hope the bus doesn't ___ again today.", ['sort out', 'look into', 'put out']),
    P('pv-sort-out', 'sort out', 'จัดการแก้ไข (ปัญหา)', 'sep', "Don't worry, we'll sort out the problem.", 'ไม่ต้องห่วง เราจะจัดการปัญหานี้เอง',
      "Let's ___ this problem before the meeting.", ['calm down', 'show up', 'grow up'], demo=('the problem', 'it')),
    P('pv-calm-down', 'calm down', 'ใจเย็นลง (สงบลง)', 'intr', 'Calm down and tell me what happened.', 'ใจเย็น ๆ แล้วเล่าให้ฟังว่าเกิดอะไรขึ้น',
      'Please ___ and tell me what happened.', ['sort out', 'look into', 'put out']),
    P('pv-look-into', 'look into', 'ตรวจสอบ (หาสาเหตุ)', 'insep', 'The police are looking into the accident.', 'ตำรวจกำลังตรวจสอบอุบัติเหตุ',
      'The manager promised to ___ the complaint.', ['calm down', 'show up', 'grow up'], demo=('the complaint', 'it')),
    P('pv-run-into', 'run into', 'เจอ (ปัญหา) โดยไม่คาดคิด', 'insep', 'We ran into some problems with the new software.', 'เราเจอปัญหากับโปรแกรมใหม่',
      'If you ___ any problems, call me.', ['calm down', 'break down', 'carry on'], note='run into มีอีกความหมาย = เจอใครโดยบังเอิญ'),
    P('pv-put-out', 'put out', 'ดับ (ไฟ)', 'sep', 'The firefighters put out the fire quickly.', 'นักดับเพลิงดับไฟได้อย่างรวดเร็ว',
      'Use water to ___ the fire.', ['break down', 'calm down', 'show up'], demo=('the fire', 'it')),
    P('pv-back-up', 'back up', 'สำรองข้อมูล', 'sep', 'Always back up your files.', 'สำรองไฟล์ไว้เสมอ',
      'Remember to ___ your files before you update your computer.', ['break down', 'calm down', 'carry on'], demo=('your files', 'them')),
    P('pv-turn-out', 'turn out', '(ผล) ออกมาว่า · กลายเป็นว่า', 'intr', 'The test turned out to be easy.', 'ข้อสอบกลายเป็นว่าง่าย',
      "Don't worry. I'm sure everything will ___ fine.", ['back up', 'look into', 'put out']),
    P('pv-cut-down-on', 'cut down on', 'ลดปริมาณ (การกิน การใช้)', 'insep', "I'm trying to cut down on sugar.", 'ฉันพยายามลดน้ำตาล',
      'You should ___ sugar if you want to be healthy.', ['calm down', 'break down', 'carry on'], demo=('sugar', 'it')),
    P('pv-carry-on', 'carry on', 'ทำต่อไป', 'intr', 'Sorry for interrupting — please carry on.', 'ขอโทษที่ขัดจังหวะ เชิญต่อเลย',
      'Sorry to interrupt you. Please ___.', ['sort out', 'look into', 'put out'], note='คนละคำกับ carry out (ดำเนินการ) ในชุด "การทำงาน"'),
  ]),
  dict(id='pv-shopping', title='การซื้อของและเงิน', titleEn='Shopping & Money', tier='mid', items=[
    P('pv-try-on', 'try on', 'ลองสวม (เสื้อผ้า รองเท้า)', 'sep', 'Can I try on this jacket?', 'ขอลองสวมแจ็กเก็ตตัวนี้ได้ไหม',
      'Can I ___ these shoes in a bigger size?', ['save up', 'shop around', 'line up'], demo=('this jacket', 'it')),
    P('pv-pay-back', 'pay back', 'ใช้เงินคืน', 'sep', "I'll pay you back tomorrow.", 'พรุ่งนี้ฉันจะคืนเงินให้',
      'I promise I will ___ the money next week.', ['try on', 'sell out', 'shop around'], demo=('the money', 'it')),
    P('pv-save-up', 'save up', 'เก็บเงิน (เพื่อซื้อของ)', 'intr', "I'm saving up for a new bike.", 'ฉันกำลังเก็บเงินซื้อจักรยานคันใหม่',
      "I'm going to ___ for a new bicycle.", ['try on', 'pay back', 'pick out']),
    P('pv-sell-out', 'sell out', 'ขายหมด', 'intr', 'The concert tickets sold out in ten minutes.', 'ตั๋วคอนเสิร์ตขายหมดในสิบนาที',
      'Buy your tickets early; they always ___ quickly.', ['try on', 'pay back', 'pick out']),
    P('pv-shop-around', 'shop around', 'เดินดูเปรียบเทียบราคา', 'intr', "It's a good idea to shop around before you buy a phone.", 'ควรเดินดูเปรียบเทียบราคาก่อนซื้อโทรศัพท์',
      'Before you buy a new laptop, you should ___ for the best price.', ['try on', 'pay back', 'pick out']),
    P('pv-pick-out', 'pick out', 'เลือก (จากหลาย ๆ อัน)', 'sep', 'Can you help me pick out a gift for Mum?', 'ช่วยเลือกของขวัญให้แม่หน่อยได้ไหม',
      'Can you help me ___ a present for my mother?', ['save up', 'sell out', 'shop around'], demo=('a gift', 'it'), note='คนละคำกับ pick up (หยิบ · ไปรับ)'),
    P('pv-take-back', 'take back', 'นำ (ของ) ไปคืนร้าน', 'sep', "These shoes are too small, so I'll take them back.", 'รองเท้าคู่นี้เล็กไป ฉันจะเอาไปคืนร้าน',
      'You can ___ any item to the shop within 30 days.', ['save up', 'sell out', 'shop around'], demo=('the shoes', 'them')),
    P('pv-add-up', 'add up', 'รวม (ตัวเลข)', 'sep', 'Can you add up these numbers for me?', 'ช่วยรวมตัวเลขเหล่านี้ให้หน่อย',
      'Please ___ the prices to see how much we spent.', ['save up', 'sell out', 'shop around'], demo=('the prices', 'them')),
    P('pv-hand-out', 'hand out', 'แจก (ให้หลายคน)', 'sep', 'They were handing out free samples at the door.', 'พวกเขาแจกตัวอย่างสินค้าฟรีที่ประตู',
      'The shop will ___ free samples on Saturday.', ['save up', 'sell out', 'shop around'], demo=('free samples', 'them'), note='คนละคำกับ hand in (ส่งงาน) ในชุด "การเรียน"'),
    P('pv-line-up', 'line up', 'เข้าแถว (ต่อคิว)', 'intr', 'People lined up outside the shop before it opened.', 'ผู้คนเข้าแถวหน้าร้านก่อนร้านเปิด',
      'Please ___ here and wait for your turn.', ['try on', 'pay back', 'pick out']),
  ]),
]

TIER_TH = {'basic': 'พื้นฐาน', 'mid': 'กลาง'}

def main():
    os.makedirs(OUT, exist_ok=True)
    for name, bank, sets in (('collocations', 'collocations', COLLOCATIONS), ('phrasal-verbs', 'phrasal', PHRASAL)):
        for s in sets: s['tierTh'] = TIER_TH[s['tier']]
        doc = {'bank': bank, 'version': 1, 'license': 'EnglishQuest (เขียนเอง)', 'sets': sets}
        with open(os.path.join(OUT, f'{name}.json'), 'w', encoding='utf-8') as f:
            json.dump(doc, f, ensure_ascii=False, indent=1)
        print(name, sum(len(s['items']) for s in sets), 'items')

if __name__ == '__main__':
    main()
