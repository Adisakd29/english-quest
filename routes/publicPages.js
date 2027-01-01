/*
  v1.33.0 หน้าสาธารณะ (ไม่ต้องล็อกอิน) — HTML ที่เซิร์ฟเวอร์สร้างเสร็จ ให้คนทั่วไปและ Google อ่านได้โดยไม่ต้องรัน JavaScript
    /about                            แนะนำเกม · วิธีเล่น · โหมดต่าง ๆ · ความปลอดภัยสำหรับเด็ก · คำถามที่พบบ่อย
    /learn                            บทเรียนฟรี (สารบัญ)
    /learn/collocations[/<setId>]     คำที่มักใช้คู่กัน — ความหมาย ประโยคตัวอย่าง คำแปล (เนื้อหาเขียนเองของ EnglishQuest)
    /learn/phrasal-verbs[/<setId>]    กริยาวลีแยกตามความหมาย + ตำแหน่งกรรม
    /learn/grammar[/<topicId>]        v1.40.0 บทเรียนแกรมม่า A1–C1 อ่านจบในหน้าเดียว — เฉพาะหัวข้อที่ตรวจแล้ว (services/grammarPublic.js)
    homeSection()                     v1.40.0 เนื้อหาหน้าแรก (/) สำหรับผู้ที่ยังไม่ล็อกอิน — แทรกใต้ฟอร์มเข้าสู่ระบบใน index.html
    /privacy                          นโยบายความเป็นส่วนตัว
    /robots.txt · /sitemap.xml
  - ไม่อ่าน/ไม่แสดงข้อมูลผู้ใช้ใด ๆ · ทุกข้อความผ่าน esc() · ไม่มีสคริปต์ภายนอก (ปุ่มฟังเสียงใช้ /js/public-pages.js + เสียงในเครื่อง)
  - ตั้ง ADSENSE_CLIENT แล้วหน้าเหล่านี้มี <meta name="google-adsense-account"> ด้วย (ไม่โหลดสคริปต์โฆษณา)
  - ติดต่อ: ตั้ง CONTACT_EMAIL (ไม่บังคับ) ไม่ตั้ง = แนะนำให้แจ้งผ่านปุ่มรายงานในเกม — ไม่ใส่อีเมลส่วนตัวในโค้ด
*/
const express = require('express');
const P = require('../services/phrases');
const GP = require('../services/grammarPublic');
const G = require('../data/grammar-curriculum');
const pkg = require('../package.json');

const BANKS = {
  collocations: { slug: 'collocations', key: 'collocations', th: 'Collocations — คำที่มักใช้คู่กัน', short: 'Collocations',
    intro: 'Collocation คือคำที่เจ้าของภาษามักใช้คู่กัน เช่น make a decision (ตัดสินใจ) ไม่ใช่ do a decision หรือ heavy rain (ฝนตกหนัก) ไม่ใช่ strong rain การจำเป็นคู่ช่วยให้พูดและเขียนได้เป็นธรรมชาติขึ้นมาก' },
  'phrasal-verbs': { slug: 'phrasal-verbs', key: 'phrasal', th: 'Phrasal Verbs — กริยาวลี', short: 'Phrasal Verbs',
    intro: 'Phrasal verb คือกริยาที่มาคู่กับคำเล็ก ๆ อย่าง up, down, off, out แล้วได้ความหมายใหม่ เช่น turn down แปลได้ทั้ง "ลดเสียง" และ "ปฏิเสธ" หน้านี้แยกแต่ละความหมายออกจากกัน และบอกว่าวางกรรมไว้ตรงไหนได้บ้าง' },
};
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const en = (s) => `<span lang="en">${esc(s)}</span>`;
const adsense = () => { const c = String(process.env.ADSENSE_CLIENT || '').trim(); return /^ca-pub-\d{10,20}$/.test(c) ? c : null; };
const contact = () => { const e = String(process.env.CONTACT_EMAIL || '').trim(); return /^[^\s@<>"']{1,64}@[^\s@<>"']{1,190}\.[a-z]{2,24}$/i.test(e) ? e : null; };
function origin(req) {
  const env = String(process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (/^https?:\/\/[a-z0-9.-]+(:\d+)?$/i.test(env)) return env;
  const host = String(req.get('host') || '').replace(/[^a-z0-9.:-]/gi, '');
  return `${req.secure || req.get('x-forwarded-proto') === 'https' ? 'https' : 'http'}://${host}`;
}
const sayBtn = (text) => `<button class="pp-say" type="button" data-say="${esc(text)}" aria-label="ฟังเสียง ${esc(text)}" hidden>&#9654;</button>`;

function page(req, { title, desc, path, body, crumbs = [], jsonLd = null }) {
  const url = `${origin(req)}${path}`;
  const c = adsense();
  const nav = [['/about', 'แนะนำเกม'], ['/learn/grammar', 'แกรมม่า'], ['/learn', 'บทเรียนฟรี'], ['/privacy', 'ความเป็นส่วนตัว']]
    .map(([h, t]) => `<a href="${h}"${path === h || (h === '/learn/grammar' && path.startsWith(h)) || (h === '/learn' && path.startsWith(h) && !path.startsWith('/learn/grammar')) ? ' aria-current="page"' : ''}>${t}</a>`).join('');
  const bc = crumbs.length ? `<nav class="pp-crumbs" aria-label="ตำแหน่งในเว็บ"><ol>${crumbs.map(([h, t], i) => `<li>${i === crumbs.length - 1 ? `<span aria-current="page">${esc(t)}</span>` : `<a href="${h}">${esc(t)}</a>`}</li>`).join('')}</ol></nav>` : '';
  return `<!DOCTYPE html>
<html lang="th">
<head>
<meta charset="UTF-8" />
${c ? `<meta name="google-adsense-account" content="${c}" />\n` : ''}<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}" />
<link rel="canonical" href="${esc(url)}" />
<meta property="og:type" content="website" />
<meta property="og:site_name" content="English Quest" />
<meta property="og:title" content="${esc(title)}" />
<meta property="og:description" content="${esc(desc)}" />
<meta property="og:url" content="${esc(url)}" />
<meta property="og:locale" content="th_TH" />
<meta name="theme-color" content="#1e2a5a" />
<link rel="icon" href="/brand/favicon.ico?v=3" sizes="any" />
<link rel="apple-touch-icon" href="/brand/apple-touch-icon.png?v=3" />
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500;700;800&family=Noto+Sans+Thai:wght@400;500;700;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/css/public-pages.css?v=${esc(pkg.version)}" />
${jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>\n` : ''}</head>
<body>
<a class="pp-skip" href="#main">ข้ามไปเนื้อหา</a>
<header class="pp-top"><div class="pp-wrap pp-top-in">
  <a class="pp-brand" href="/about"><img src="/brand/favicon-32.png?v=3" alt="" width="28" height="28"><span>English Quest</span></a>
  <nav class="pp-nav" aria-label="เมนูหลัก">${nav}</nav>
  <a class="pp-btn pp-btn-sm" href="/">เข้าเล่น</a>
</div></header>
<main id="main" class="pp-wrap">${bc}${body}</main>
<footer class="pp-foot"><div class="pp-wrap">
  <p><b>English Quest</b> — เกมเรียนภาษาอังกฤษฟรีสำหรับผู้เรียนชาวไทย</p>
  <p class="pp-foot-links"><a href="/about">แนะนำเกม</a> · <a href="/learn">บทเรียนฟรี</a> · <a href="/learn/grammar">แกรมม่า A1–C1</a> · <a href="/learn/collocations">Collocations</a> · <a href="/learn/phrasal-verbs">Phrasal Verbs</a> · <a href="/privacy">นโยบายความเป็นส่วนตัว</a> · <a href="/">เข้าเล่น</a></p>
  <p class="pp-small">เนื้อหาบทเรียนในหน้านี้เขียนโดยทีม English Quest และตรวจกับคลังข้อความภาษาอังกฤษจริง · เวอร์ชัน ${esc(pkg.version)}</p>
</div></footer>
<script src="/js/public-pages.js?v=${esc(pkg.version)}" defer></script>
</body>
</html>`;
}

/* ---------------- แนะนำเกม ---------------- */
const MODES = [
  ['เส้นทางคำศัพท์', 'เรียนคำศัพท์ภาษาอังกฤษที่ใช้บ่อยทีละหน่วย มีความหมายภาษาไทย ประโยคตัวอย่าง เสียงอ่าน และแบบฝึก ระบบทวนซ้ำแบบเว้นช่วง (Spaced Repetition) จะเรียกคำที่ใกล้ลืมกลับมาให้ทบทวนในเวลาที่เหมาะสม'],
  ['Collocations และ Phrasal Verbs', 'ฝึกคำที่มักใช้คู่กันและกริยาวลีแยกตามความหมาย มีแบบฝึกเลือกคำ เติมคำ เดาความหมายจากบริบท และเรียงคำ (ดูตัวอย่างบทเรียนได้ฟรีในหน้า "บทเรียนฟรี")'],
  ['แกรมม่า', 'บทเรียนไวยากรณ์ภาษาไทยอ่านง่าย พร้อมแบบฝึกที่อธิบายว่าทำไมคำตอบนี้ถูกหรือผิด'],
  ['ฝึกพูดและฟัง', 'ฟังเสียงอ่านคำและประโยค แล้วลองพูดตามเพื่อฝึกการออกเสียง'],
  ['ฝึกทำข้อสอบ', 'ชุดฝึกแนวข้อสอบภาษาอังกฤษที่เขียนขึ้นเอง (ไม่ได้นำข้อสอบจริงมาเผยแพร่) เพื่อเตรียมตัวสอบเข้าและสอบวัดระดับ'],
  ['เกมทบทวนคำศัพท์', 'ปริศนาอักษรไขว้รายวัน แฟลชการ์ด เกมทายภาพ และโหมดเล่นต่อเนื่อง ทำให้การทบทวนไม่น่าเบื่อ'],
  ['เล่นกับเพื่อน', 'ช่วยกันสู้บอส Raid แข่งโหมด Ranked จับคู่ตามระดับ ดูกระดานอันดับ และเพิ่มเพื่อน'],
  ['ตัวละครและของตกแต่ง', 'สะสม EXP เลื่อนเลเวล รับเหรียญจากการเรียน แล้วแต่งตัวละคร กรอบรูป และพื้นหลังโปรไฟล์ (ของตกแต่งไม่มีผลต่อคะแนน)'],
];
const FAQ = [
  ['English Quest เสียค่าใช้จ่ายไหม', 'เล่นและเรียนได้ฟรี ไม่ต้องใช้บัตรเครดิต ของตกแต่งในเกมซื้อด้วยเหรียญที่ได้จากการเรียน'],
  ['เหมาะกับใคร', 'นักเรียน นักศึกษา และผู้ใหญ่ที่อยากทบทวนภาษาอังกฤษ ตั้งแต่ระดับพื้นฐานขึ้นไป คำอธิบายเป็นภาษาไทยทั้งหมด'],
  ['ต้องติดตั้งแอปไหม', 'ไม่ต้อง เปิดผ่านเว็บเบราว์เซอร์ได้ทั้งมือถือ แท็บเล็ต และคอมพิวเตอร์ และเพิ่มลงหน้าจอโฮมให้เปิดแบบเต็มจอได้'],
  ['เด็กเล่นได้ปลอดภัยไหม', 'ผู้เล่นตั้งค่าได้ว่าใครเห็นโปรไฟล์ เลเวล และแรงก์ของตน บล็อกและรายงานผู้เล่นอื่นได้ แชทมีระบบรายงานและผู้ดูแล ผู้ปกครองควรดูแลการใช้งานของเด็กเล็กร่วมด้วย'],
  ['ข้อมูลของฉันถูกใช้อย่างไร', 'ใช้เพื่อให้บริการเกมและบันทึกความคืบหน้าการเรียนเท่านั้น ไม่ขายข้อมูลส่วนตัว อ่านรายละเอียดได้ที่หน้านโยบายความเป็นส่วนตัว'],
];
// v1.43.0 ภาพจริงจากโหมดจุดพักใจ (public/img/about/*.webp · ถ่ายจากเกมโดยตรง)
const CALM_SHOTS = [
  ['calm-camp', 'ลานกางเต็นท์ริมทะเลสาบ — นั่งข้างกองไฟกับเพื่อน'],
  ['calm-falls', 'น้ำตกพักใจ — เดินลุยน้ำและสาดน้ำเล่น'],
  ['calm-cabin', 'บ้านพักที่เดินเข้าไปได้จริง — เตาผิง โซฟา โต๊ะอาหาร'],
  ['calm-minigame', 'มินิเกมปาหินแฉลบน้ำยามค่ำคืน'],
];
function about(req) {
  const body = `
<section class="pp-hero">
  <div class="pp-hero-text">
    <p class="pp-kicker">เกมเรียนภาษาอังกฤษฟรี</p>
    <h1>English Quest — เรียนคำศัพท์ แกรมม่า และวลีภาษาอังกฤษผ่านเกม</h1>
    <p class="pp-lead">เก็บ EXP เลื่อนเลเวล สู้บอสกับเพื่อน และทบทวนคำที่ใกล้ลืมด้วยระบบทวนซ้ำแบบเว้นช่วง ทุกบทเรียนอธิบายเป็นภาษาไทย เล่นได้ทั้งบนมือถือและคอมพิวเตอร์</p>
    <p class="pp-cta"><a class="pp-btn" href="/">เริ่มเล่นฟรี</a> <a class="pp-btn pp-btn-ghost" href="/learn">ลองอ่านบทเรียนตัวอย่าง</a></p>
  </div>
  <img class="pp-hero-img" src="/img/hero/village.webp" alt="หมู่บ้านในเกม English Quest" width="360" height="640" loading="eager">
</section>

<section aria-labelledby="how"><h2 id="how">เล่นอย่างไร</h2>
<ol class="pp-steps">
  <li><b>สมัครด้วยชื่อผู้ใช้</b><span>ใช้เวลาไม่ถึงนาที แล้วทำแบบทดสอบระดับสั้น ๆ เพื่อเริ่มจากบทที่เหมาะกับคุณ</span></li>
  <li><b>เรียนวันละนิด</b><span>เลือกหน่วยคำศัพท์ แกรมม่า หรือวลี อ่านความหมาย ฟังเสียง แล้วทำแบบฝึก ตอบถูกได้ EXP</span></li>
  <li><b>ทบทวนตามเวลาที่ระบบนัด</b><span>คำที่เคยตอบผิดหรือใกล้ลืมจะกลับมาให้ทวน ทำให้จำได้นานกว่าการท่องรวดเดียว</span></li>
  <li><b>เล่นกับเพื่อน</b><span>ใช้คำศัพท์ที่เรียนมาสู้บอส แข่ง Ranked และสะสมของตกแต่ง</span></li>
</ol></section>

<section aria-labelledby="modes"><h2 id="modes">มีอะไรให้เรียนบ้าง</h2>
<div class="pp-cards">${MODES.map(([t, d]) => `<article class="pp-card"><h3>${esc(t)}</h3><p>${esc(d)}</p></article>`).join('')}</div></section>

<section aria-labelledby="calm"><h2 id="calm">จุดพักใจ</h2>
<p class="pp-lead">จุดพักใจ — พื้นที่สงบในโลก English Quest สำหรับเดินเล่น พักผ่อน และพูดคุยกับเพื่อน ๆ ตามความต้องการของคุณ ไม่มีการแข่งขัน และไม่จำเป็นต้องทำภารกิจ</p>
<div class="pp-shots">${CALM_SHOTS.map(([src, alt]) => `<figure class="pp-shot"><img src="/img/about/${src}.webp" alt="${esc(alt)}" width="960" height="480" loading="lazy" decoding="async"><figcaption>${esc(alt)}</figcaption></figure>`).join('')}</div>
<ul class="pp-list">
  <li><b>เดินเล่นและพักผ่อน</b> — เดินรอบอุทยาน น้ำตก ลานกางเต็นท์ และบ้านพักที่เดินเข้าไปนั่งได้จริง · มีกลางวัน–กลางคืนตามเวลาจริง</li>
  <li><b>พบเพื่อนแบบเรียลไทม์</b> — เห็นผู้เล่นคนอื่นในห้องเดียวกัน ทักทายด้วยท่าทาง แชทแบบมีตัวกรองข้อมูลส่วนตัว บล็อกและรายงานได้</li>
  <li><b>กิจกรรมเบา ๆ ที่เลือกทำเองได้</b> — ตกปลา ปลูกผัก ปาหินแฉลบน้ำ จับหิ่งห้อยสะกดคำ แข่งเรือกระดาษ XO และจับคู่การ์ดคำศัพท์ในเต็นท์ (ข้ามได้ทุกอย่าง)</li>
  <li><b>เลเวลใจสงบแยกจากการเรียน</b> — ได้ EXP ใจสงบตามเวลาที่อยู่ในจุดพักใจ ไม่ต้องแชทก็ได้ และไม่กระทบเลเวลการเรียนหลัก</li>
</ul>
<p class="pp-cta"><a class="pp-btn" href="/#/calm">เข้าจุดพักใจ</a></p>
<p class="pp-note">ภาพด้านบนเป็นภาพจริงจากในเกม (ถ่ายจากโหมดจุดพักใจโดยตรง) · ดูตัวอย่างได้โดยไม่ต้องเข้าสู่ระบบ</p></section>

<section aria-labelledby="why"><h2 id="why">ทำไมเรียนแบบนี้ได้ผล</h2>
<ul class="pp-list">
  <li><b>ทวนซ้ำแบบเว้นช่วง</b> — ทบทวนในจังหวะที่สมองกำลังจะลืม ช่วยให้จำได้นานด้วยเวลาฝึกน้อยลง</li>
  <li><b>เรียนจากบริบท</b> — ทุกคำและวลีมีประโยคตัวอย่างพร้อมคำแปล ไม่ใช่แค่ท่องคำแปลเดี่ยว ๆ</li>
  <li><b>ได้ผลตอบรับทันที</b> — ตอบผิดแล้วเห็นคำตอบที่ถูก ประโยคเต็ม และคำอธิบายทันที</li>
  <li><b>มีแรงจูงใจต่อเนื่อง</b> — EXP เลเวล และสถิติวันต่อเนื่องช่วยให้กลับมาเรียนทุกวัน</li>
</ul></section>

<section aria-labelledby="sample"><h2 id="sample">ตัวอย่างบทเรียน</h2>
<p>อ่านบทเรียน Collocations และ Phrasal Verbs ได้ฟรีโดยไม่ต้องสมัคร แต่ละหน้ามีความหมาย ประโยคตัวอย่าง คำแปล และเกร็ดการใช้</p>
<p class="pp-cta"><a class="pp-btn pp-btn-ghost" href="/learn/collocations">Collocations — คำที่มักใช้คู่กัน</a> <a class="pp-btn pp-btn-ghost" href="/learn/phrasal-verbs">Phrasal Verbs — กริยาวลี</a></p></section>

<section aria-labelledby="faq"><h2 id="faq">คำถามที่พบบ่อย</h2>
${FAQ.map(([q, a]) => `<details class="pp-faq"><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}
</section>`;
  return page(req, {
    title: 'English Quest — เกมเรียนภาษาอังกฤษฟรี คำศัพท์ แกรมม่า Collocations Phrasal Verbs',
    desc: 'English Quest เกมเรียนภาษาอังกฤษฟรีสำหรับคนไทย เรียนคำศัพท์ แกรมม่า collocations และ phrasal verbs พร้อมคำอธิบายภาษาไทย ระบบทวนซ้ำแบบเว้นช่วง และเล่นกับเพื่อน',
    path: '/about', body,
    jsonLd: { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: FAQ.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
  });
}

/* ---------------- บทเรียนฟรี ---------------- */
function bankData(b) { return P.load()[BANKS[b].key]; }
function learnIndex(req) {
  const body = `<h1>บทเรียนภาษาอังกฤษฟรี</h1>
<p class="pp-lead">อ่านได้ทันทีโดยไม่ต้องสมัคร ถ้าอยากทำแบบฝึก เก็บ EXP และให้ระบบนัดทบทวน <a href="/">เข้าเล่นใน English Quest</a></p>
<section class="pp-bank"><h2><a href="/learn/grammar">แกรมม่าภาษาอังกฤษ A1–C1</a></h2><p>บทเรียนไวยากรณ์ทีละหัวข้อ อธิบายเป็นภาษาไทย พร้อมโครงสร้างประโยค ตัวอย่างและคำแปล ข้อผิดพลาดที่พบบ่อย และบทสนทนาสั้น ๆ (${GP.published().length} หัวข้อ)</p></section>
${Object.entries(BANKS).map(([slug, b]) => {
    const d = bankData(slug);
    return `<section class="pp-bank"><h2><a href="/learn/${slug}">${esc(b.th)}</a></h2><p>${esc(b.intro)}</p>
    <ul class="pp-sets">${d.list.map((s) => `<li><a href="/learn/${slug}/${esc(s.id)}"><b>${esc(s.title)}</b> ${en(s.titleEn)}<small>${s.items.length} รายการ · ระดับ${esc(s.tierTh)}</small></a></li>`).join('')}</ul></section>`;
  }).join('')}
<p class="pp-note">ระดับ "พื้นฐาน/กลาง" คือระดับความยากของ English Quest เอง ไม่ใช่ระดับ CEFR</p>`;
  return page(req, { title: 'บทเรียนภาษาอังกฤษฟรี — Collocations และ Phrasal Verbs | English Quest', desc: 'บทเรียน collocations และ phrasal verbs ฟรี แบ่งตามหัวข้อ ชีวิตประจำวัน การเรียน การทำงาน การเดินทาง พร้อมความหมายภาษาไทยและประโยคตัวอย่าง', path: '/learn', body, crumbs: [['/about', 'หน้าแรก'], ['/learn', 'บทเรียนฟรี']] });
}
function bankPage(req, slug) {
  const b = BANKS[slug]; const d = bankData(slug);
  const body = `<h1>${esc(b.th)}</h1><p class="pp-lead">${esc(b.intro)}</p>
<ul class="pp-sets pp-sets-lg">${d.list.map((s) => `<li><a href="/learn/${slug}/${esc(s.id)}"><b>${esc(s.title)}</b> ${en(s.titleEn)}
  <small>${s.items.length} รายการ · ระดับ${esc(s.tierTh)}</small><span class="pp-preview" lang="en">${esc(s.items.slice(0, 4).map((x) => x.phrase || x.verb).join(' · '))} …</span></a></li>`).join('')}</ul>
${slug === 'phrasal-verbs' ? `<section><h2>วางกรรมไว้ตรงไหน</h2><ul class="pp-list">${Object.entries(P.SEP_TH).map(([k, t]) => `<li><b>${{ sep: 'แยกได้', insep: 'แยกไม่ได้', intr: 'ไม่มีกรรม', clause: 'ตามด้วยประโยค' }[k]}</b> — ${esc(t.replace(/^[^—]*— /, ''))}</li>`).join('')}</ul></section>` : ''}
<p class="pp-cta"><a class="pp-btn" href="/">ฝึกทำแบบฝึกในเกม</a></p>`;
  return page(req, { title: `${b.th} — บทเรียนฟรี | English Quest`, desc: b.intro.slice(0, 155), path: `/learn/${slug}`, body, crumbs: [['/about', 'หน้าแรก'], ['/learn', 'บทเรียนฟรี'], [`/learn/${slug}`, b.short]] });
}
function setPage(req, slug, setId) {
  const b = BANKS[slug]; const d = bankData(slug);
  const s = d.sets.get ? d.sets.get(setId) : d.list.find((x) => x.id === setId);
  if (!s) return null;
  const idx = d.list.findIndex((x) => x.id === setId);
  const prev = d.list[idx - 1]; const next = d.list[idx + 1];
  const items = s.items.map((it, n) => {
    const head = it.phrase || it.verb;
    let extra = '';
    if (slug === 'phrasal-verbs') {
      const demo = it.demo ? P.demoLines(it) : null;
      extra = `<p class="pp-sep"><b>การวางกรรม:</b> ${esc(P.SEP_TH[it.sep] || '')}</p>
        ${demo ? `<ul class="pp-demo" aria-label="ตัวอย่างตำแหน่งกรรม">${demo.map((x) => `<li class="${x.ok ? 'ok' : 'no'}"><span aria-hidden="true">${x.ok ? '✓' : '✗'}</span> ${en(x.text)}${x.ok ? '' : ' <small>(ผิด)</small>'}</li>`).join('')}</ul>` : ''}`;
      const others = [...d.items.values()].filter((o) => o.verb === it.verb && o.id !== it.id);
      if (others.length) extra += `<p class="pp-note">${en(it.verb)} มีอีกความหมาย: ${others.map((o) => esc(o.th)).join(' · ')}</p>`;
    } else if (it.accept && it.accept.length > 1) {
      extra = `<p class="pp-note">ใช้แทนกันได้ในประโยคนี้: ${it.accept.map(en).join(', ')}</p>`;
    }
    return `<li class="pp-item" id="${esc(it.id)}">
      <h3><span class="pp-n">${n + 1}</span> ${en(head)} ${sayBtn(head)}</h3>
      <p class="pp-th">${esc(it.th)}</p>
      <blockquote class="pp-ex"><p lang="en">${esc(it.example)} ${sayBtn(it.example)}</p><p class="pp-ex-th">${esc(it.exampleTh)}</p></blockquote>
      ${extra}${it.note ? `<p class="pp-tip"><b>เกร็ด:</b> ${esc(it.note)}</p>` : ''}</li>`;
  }).join('');
  const quiz = slug === 'collocations'
    ? s.items.slice(0, 3).map((it) => `<li><p lang="en">${esc(it.blank)}</p><details><summary>ดูเฉลย</summary><p>${en(it.accept[0])} — ${esc(it.th)}</p></details></li>`).join('')
    : s.items.slice(0, 3).map((it) => `<li><p lang="en">${esc(it.fill)}</p><details><summary>ดูเฉลย</summary><p>${en(it.verb)} — ${esc(it.th)}</p></details></li>`).join('');
  const body = `<h1>${esc(b.short)}: ${esc(s.title)} ${en(s.titleEn)}</h1>
<p class="pp-lead">${s.items.length} รายการที่ใช้บ่อยในหัวข้อ${esc(s.title)} พร้อมความหมายภาษาไทย ประโยคตัวอย่าง และคำแปล · ระดับ${esc(s.tierTh)}</p>
<ol class="pp-items">${items}</ol>
<section class="pp-quiz" aria-labelledby="try"><h2 id="try">ลองทำดู</h2><p>เติมคำในช่องว่าง แล้วกดดูเฉลย</p><ol>${quiz}</ol>
<p class="pp-cta"><a class="pp-btn" href="/">ทำแบบฝึกครบทั้งชุดในเกม (ได้ EXP)</a></p></section>
<nav class="pp-pager" aria-label="ชุดอื่น">${prev ? `<a href="/learn/${slug}/${esc(prev.id)}">← ${esc(prev.title)}</a>` : '<span></span>'}${next ? `<a href="/learn/${slug}/${esc(next.id)}">${esc(next.title)} →</a>` : '<span></span>'}</nav>`;
  return page(req, {
    title: `${b.short} หมวด${s.title} (${s.titleEn}) — ความหมายและประโยคตัวอย่าง | English Quest`,
    desc: `${b.short} หมวด${s.title} ${s.items.length} รายการ เช่น ${s.items.slice(0, 3).map((x) => x.phrase || x.verb).join(', ')} พร้อมความหมายภาษาไทยและประโยคตัวอย่าง`,
    path: `/learn/${slug}/${setId}`, body,
    crumbs: [['/about', 'หน้าแรก'], ['/learn', 'บทเรียนฟรี'], [`/learn/${slug}`, b.short], [`/learn/${slug}/${setId}`, s.title]],
  });
}

/* ---------------- v1.40.0 บทเรียนแกรมม่า (เฉพาะหัวข้อที่ตรวจแล้ว) ---------------- */
// [[คำ]] ในเนื้อหา = ส่วนที่เน้น → <mark> (escape ก่อนเสมอ)
const mk = (s) => esc(s).replace(/\[\[(.+?)\]\]/g, '<mark>$1</mark>');
const plain = (s) => String(s == null ? '' : s).replace(/\[\[(.+?)\]\]/g, '$1');
const CTX_TH = { dialogue: 'บทสนทนา', conversation: 'บทสนทนา', story: 'เรื่องสั้น', email: 'อีเมล', message: 'ข้อความ', announcement: 'ประกาศ', school: 'ที่โรงเรียน', travel: 'การเดินทาง', work: 'ที่ทำงาน', social: 'โซเชียล' };
const levelOf = (id) => G.LEVELS.find((l) => l.id === id);
function grammarIndex(req) {
  const pub = GP.published();
  const body = `<h1>แกรมม่าภาษาอังกฤษ A1–C1 อธิบายเป็นภาษาไทย</h1>
<p class="pp-lead">บทเรียนไวยากรณ์ทีละหัวข้อ เรียงตามระดับ CEFR แต่ละหน้าอธิบายว่าใช้เมื่อไร โครงสร้างประโยค ตัวอย่างพร้อมคำแปล ข้อผิดพลาดที่คนไทยมักทำ และบทสนทนาสั้น ๆ อ่านจบได้ในหน้าเดียว</p>
${G.LEVELS.map((l) => {
    const list = pub.filter((t) => t.cefr === l.id);
    if (!list.length) return '';
    return `<section class="pp-bank" id="level-${esc(l.id)}"><h2>${esc(l.id)} · ${esc(l.title)} <small class="pp-note">${esc(l.titleTh)}</small></h2><p>${esc(l.desc)}</p>
    <ul class="pp-sets">${list.map((t) => { const full = G.getTopic(t.id); return `<li><a href="/learn/grammar/${esc(t.id)}"><b>${en(t.title)}</b> ${esc(t.titleTh)}<small>${esc(full.summaryTh)}</small></a></li>`; }).join('')}</ul></section>`;
  }).join('')}
<p class="pp-note">ระดับ A1–C1 อ้างอิงกรอบ CEFR ตามลำดับหลักสูตรของ English Quest · บทเรียนทุกหน้าผ่านการตรวจเนื้อหาก่อนเผยแพร่${pub.length < G.TOPICS.length ? ' หัวข้อที่ยังตรวจไม่เสร็จจะทยอยเพิ่ม' : ''}</p>
<p class="pp-cta"><a class="pp-btn" href="/">ฝึกทำแบบฝึกแกรมม่าในเกม (ได้ EXP)</a></p>`;
  return page(req, { title: 'แกรมม่าภาษาอังกฤษ A1–C1 อธิบายภาษาไทย พร้อมตัวอย่าง | English Quest', desc: `บทเรียนไวยากรณ์ภาษาอังกฤษ ${pub.length} หัวข้อ เรียงตามระดับ A1–C1 อธิบายเป็นภาษาไทย พร้อมโครงสร้างประโยค ตัวอย่างและคำแปล ข้อผิดพลาดที่พบบ่อย`, path: '/learn/grammar', body, crumbs: [['/about', 'หน้าแรก'], ['/learn', 'บทเรียนฟรี'], ['/learn/grammar', 'แกรมม่า']] });
}
/** โจทย์ "ลองทำดู" จากประโยคตัวอย่างที่แสดงอยู่แล้ว (เว้นส่วนที่เน้น) — ไม่ใช้แบบฝึก/ข้อสอบที่ให้ EXP ในเกม */
function selfCheck(t) {
  return t.examples.filter((e) => /\[\[.+?\]\]/.test(e.en)).slice(-3).map((e) => {
    const ans = [...e.en.matchAll(/\[\[(.+?)\]\]/g)].map((m) => m[1]);
    return `<li><p lang="en">${esc(e.en.replace(/\[\[(.+?)\]\]/g, '_____'))}</p><p class="pp-ex-th">${esc(e.th)}</p><details><summary>ดูเฉลย</summary><p lang="en">${mk(e.en)}</p><p class="pp-note">คำที่เติม: ${ans.map(en).join(' · ')}</p></details></li>`;
  }).join('');
}
function grammarTopic(req, id) {
  if (!GP.isPublished(id)) return null;
  const t = G.getTopic(id); const lv = levelOf(t.cefr);
  const pub = GP.published(); const i = pub.findIndex((x) => x.id === id);
  const prev = pub[i - 1]; const next = pub[i + 1];
  const related = (t.compareWith || []).filter((c) => GP.isPublished(c)).map((c) => G.TOPIC_BY_ID[c]);
  const cmp = t.compare ? `<section aria-labelledby="cmp"><h2 id="cmp">เทียบให้เห็นต่าง: ${esc(t.compare.title)}</h2>
  <div class="pp-table-wrap"><table class="pp-table"><thead><tr><th scope="col">ประเด็น</th><th scope="col">${esc(t.title)}</th><th scope="col">${esc((G.TOPIC_BY_ID[(t.compare.with || [])[0]] || {}).title || 'เทียบกับ')}</th></tr></thead>
  <tbody>${t.compare.rows.map((r) => `<tr><th scope="row">${esc(r.label)}</th><td data-label="${esc(t.title)}">${mk(r.a)}</td><td data-label="${esc((G.TOPIC_BY_ID[(t.compare.with || [])[0]] || {}).title || 'เทียบกับ')}">${mk(r.b)}</td></tr>`).join('')}</tbody></table></div>
  <p class="pp-tip"><b>เคล็ดลับ:</b> ${mk(t.compare.tipTh)}</p></section>` : '';
  const body = `<p class="pp-kicker">${esc(t.cefr)} · ${esc(lv ? lv.titleTh : '')}</p>
<h1>${en(t.title)} — ${esc(t.titleTh)}</h1>
<p class="pp-lead">${esc(t.summaryTh)}</p>
<section aria-labelledby="what"><h2 id="what">คืออะไร</h2><p>${mk(t.concept.what)}</p>
<h3>ใช้เมื่อไร</h3><ul class="pp-list">${t.concept.when.map((w) => `<li>${mk(w)}</li>`).join('')}</ul>
<p class="pp-tip"><b>ทำไมคนไทยมักสับสน:</b> ${mk(t.concept.why)}</p></section>
<section aria-labelledby="form"><h2 id="form">โครงสร้างประโยค</h2>
<p class="pp-formula" lang="en">${esc(t.structure.formula)}</p>
<div class="pp-table-wrap"><table class="pp-table"><thead><tr><th scope="col">รูปประโยค</th><th scope="col">โครงสร้าง</th><th scope="col">ตัวอย่าง</th></tr></thead>
<tbody>${t.structure.rows.map((r) => `<tr><th scope="row">${esc(r.label)}</th><td lang="en" data-label="โครงสร้าง">${esc(r.formula)}</td><td lang="en" data-label="ตัวอย่าง">${mk(r.example)}</td></tr>`).join('')}</tbody></table></div>
${t.structure.notes.length ? `<h3>ข้อควรจำ</h3><ul class="pp-list">${t.structure.notes.map((n) => `<li>${mk(n)}</li>`).join('')}</ul>` : ''}</section>
<section aria-labelledby="ex"><h2 id="ex">ประโยคตัวอย่าง</h2><ol class="pp-exlist">${t.examples.map((e) => `<li><p lang="en">${mk(e.en)} ${sayBtn(plain(e.en))}</p><p class="pp-ex-th">${esc(e.th)}</p></li>`).join('')}</ol></section>
<section aria-labelledby="mis"><h2 id="mis">ข้อผิดพลาดที่พบบ่อย</h2><ul class="pp-mistakes">${t.mistakes.map((m) => `<li><p><span class="pp-wrong" aria-label="ผิด">✗</span> <s lang="en">${esc(m.wrong)}</s></p><p><span class="pp-right" aria-label="ถูก">✓</span> <b lang="en">${esc(m.right)}</b></p><p class="pp-note">${esc(m.whyTh)}</p></li>`).join('')}</ul></section>
${cmp}
<section aria-labelledby="ctx"><h2 id="ctx">ใช้ในสถานการณ์จริง</h2>${t.contexts.map((c) => `<figure class="pp-ctx"><figcaption>${esc(CTX_TH[c.kind] || '')} · <span lang="en">${esc(c.title)}</span></figcaption>
  <div lang="en">${c.lines.map((l) => `<p>${l.speaker ? `<b>${esc(l.speaker)}:</b> ` : ''}${mk(l.text)}</p>`).join('')}</div></figure>`).join('')}</section>
<section aria-labelledby="terms"><h2 id="terms">คำศัพท์ในบทนี้</h2><dl class="pp-terms">${t.terms.map((x) => `<div><dt lang="en">${esc(x.en)}</dt><dd>${esc(x.th)}</dd></div>`).join('')}</dl></section>
<section class="pp-quiz" aria-labelledby="try"><h2 id="try">ลองทำดู</h2><p>เติมคำในช่องว่างตามที่เรียนในบทนี้ แล้วกดดูเฉลย</p><ol>${selfCheck(t)}</ol>
<p class="pp-cta"><a class="pp-btn" href="/">ทำแบบฝึกหัวข้อนี้ในเกม (ได้ EXP)</a></p></section>
${related.length ? `<p class="pp-note">อ่านต่อ: ${related.map((r) => `<a href="/learn/grammar/${esc(r.id)}">${esc(r.title)} — ${esc(r.titleTh)}</a>`).join(' · ')}</p>` : ''}
<nav class="pp-pager" aria-label="หัวข้ออื่น">${prev ? `<a href="/learn/grammar/${esc(prev.id)}">← ${esc(prev.title)}</a>` : '<span></span>'}${next ? `<a href="/learn/grammar/${esc(next.id)}">${esc(next.title)} →</a>` : '<span></span>'}</nav>`;
  return page(req, {
    title: `${t.title} (${t.titleTh}) — แกรมม่า ${t.cefr} พร้อมตัวอย่างและคำแปล | English Quest`,
    desc: `${t.title} ${t.titleTh}: ${t.summaryTh} — โครงสร้างประโยค ตัวอย่าง ${t.examples.length} ประโยคพร้อมคำแปล และข้อผิดพลาดที่พบบ่อย`.slice(0, 160),
    path: `/learn/grammar/${id}`, body,
    crumbs: [['/about', 'หน้าแรก'], ['/learn/grammar', 'แกรมม่า'], [`/learn/grammar#level-${t.cefr}`, t.cefr], [`/learn/grammar/${id}`, t.title]],
    jsonLd: { '@context': 'https://schema.org', '@type': 'LearningResource', name: `${t.title} — ${t.titleTh}`, description: t.summaryTh, inLanguage: ['th', 'en'], educationalLevel: `CEFR ${t.cefr}`, learningResourceType: 'บทเรียน', isAccessibleForFree: true, provider: { '@type': 'Organization', name: 'English Quest' } },
  });
}

/* ---------------- v1.40.0 เนื้อหาหน้าแรก (/) สำหรับผู้ที่ยังไม่ล็อกอิน ---------------- */
// แทรกใต้ฟอร์มเข้าสู่ระบบใน index.html (เซิร์ฟเวอร์สร้างเสร็จ อ่านได้โดยไม่ต้องรัน JavaScript) · ไม่มีข้อมูลผู้ใช้
function homeSection() {
  const pub = GP.published();
  const sample = pub.find((t) => t.id === 'a1-present-simple') || pub[0];
  let sampleHtml = '';
  if (sample) {
    const t = G.getTopic(sample.id);
    sampleHtml = `<article class="ph-sample" aria-labelledby="ph-sample-h"><p class="ph-kicker">ตัวอย่างบทเรียนแกรมม่า · ${esc(t.cefr)}</p>
      <h3 id="ph-sample-h"><span lang="en">${esc(t.title)}</span> — ${esc(t.titleTh)}</h3>
      <p>${mk(t.concept.what)}</p>
      <p class="ph-formula" lang="en">${esc(t.structure.formula)}</p>
      <ul class="ph-ex">${t.examples.slice(0, 4).map((e) => `<li><span lang="en">${mk(e.en)}</span><small>${esc(e.th)}</small></li>`).join('')}</ul>
      ${t.mistakes[0] ? `<p class="ph-mistake"><span lang="en"><s>${esc(t.mistakes[0].wrong)}</s> → <b>${esc(t.mistakes[0].right)}</b></span> ${esc(t.mistakes[0].whyTh)}</p>` : ''}
      <p><a href="/learn/grammar/${esc(t.id)}">อ่านบทเรียน ${esc(t.title)} ฉบับเต็ม →</a></p></article>`;
  }
  const byLevel = G.LEVELS.map((l) => [l, pub.filter((t) => t.cefr === l.id)]).filter(([, list]) => list.length);
  const colSets = bankData('collocations').list.slice(0, 4); const pvSets = bankData('phrasal-verbs').list.slice(0, 4);
  return `<section class="ph" id="public-home" aria-labelledby="ph-h">
  <div class="ph-in">
    <h2 id="ph-h">English Quest คืออะไร</h2>
    <p class="ph-lead">English Quest เป็นเกมเรียนภาษาอังกฤษฟรีสำหรับผู้เรียนชาวไทย เรียนคำศัพท์ แกรมม่า Collocations และ Phrasal Verbs ทีละหน่วย ทุกบทอธิบายเป็นภาษาไทยพร้อมประโยคตัวอย่างและคำแปล ตอบถูกได้ EXP เลื่อนเลเวล และระบบจะนัดทบทวนคำที่ใกล้ลืม เล่นได้ทั้งบนมือถือและคอมพิวเตอร์โดยไม่ต้องติดตั้งแอป</p>
    <div class="ph-cards">
      <div class="ph-card"><h3>เรียนตามระดับ A1–C1</h3><p>แบบทดสอบระดับสั้น ๆ ช่วยเลือกบทเริ่มต้นที่เหมาะ แกรมม่าเรียงตามหลักสูตร CEFR จากพื้นฐานไปถึงระดับสูง</p></div>
      <div class="ph-card"><h3>ทวนซ้ำแบบเว้นช่วง</h3><p>คำที่เคยตอบผิดหรือใกล้ลืมจะกลับมาให้ทบทวนในจังหวะที่เหมาะ จำได้นานกว่าการท่องรวดเดียว</p></div>
      <div class="ph-card"><h3>รู้ว่าผิดเพราะอะไร</h3><p>ตอบผิดแล้วเห็นคำตอบที่ถูก ประโยคเต็ม และคำอธิบายภาษาไทยทันที</p></div>
      <div class="ph-card"><h3>เล่นกับเพื่อน</h3><p>สู้บอส Raid แข่ง Ranked ไขอักษรไขว้ และเกม Word Tiles ด้วยคำศัพท์ที่เรียนมา</p></div>
    </div>
    ${sampleHtml}
    ${byLevel.length ? `<section class="ph-topics" aria-labelledby="ph-g"><h2 id="ph-g">บทเรียนแกรมม่าฟรี อ่านได้ไม่ต้องสมัคร</h2>
      ${byLevel.map(([l, list], i) => `<details class="ph-level"${i === 0 ? ' open' : ''}><summary><b>${esc(l.id)}</b> · ${esc(l.titleTh)} <small>${list.length} หัวข้อ</small></summary><ul class="ph-links">${list.map((t) => `<li><a href="/learn/grammar/${esc(t.id)}"><span lang="en">${esc(t.title)}</span> <small>${esc(t.titleTh)}</small></a></li>`).join('')}</ul></details>`).join('')}
      <p><a href="/learn/grammar">ดูบทเรียนแกรมม่าทั้งหมด →</a></p></section>` : ''}
    <section class="ph-topics" aria-labelledby="ph-v"><h2 id="ph-v">คำที่มักใช้คู่กันและกริยาวลี</h2>
      <ul class="ph-links">${colSets.map((x) => `<li><a href="/learn/collocations/${esc(x.id)}">Collocations: ${esc(x.title)} <small lang="en">${esc(x.titleEn)}</small></a></li>`).join('')}
      ${pvSets.map((x) => `<li><a href="/learn/phrasal-verbs/${esc(x.id)}">Phrasal Verbs: ${esc(x.title)} <small lang="en">${esc(x.titleEn)}</small></a></li>`).join('')}</ul>
      <p><a href="/learn">ดูบทเรียนฟรีทั้งหมด →</a></p></section>
    <p class="ph-foot"><a href="/about">แนะนำเกมและคำถามที่พบบ่อย</a> · <a href="/privacy">นโยบายความเป็นส่วนตัว</a></p>
  </div>
</section>`;
}

/* ---------------- นโยบายความเป็นส่วนตัว ---------------- */
const POLICY_DATE = '9 ธันวาคม 2569';
function privacy(req) {
  const mail = contact();
  const body = `<h1>นโยบายความเป็นส่วนตัว</h1>
<p class="pp-note">ปรับปรุงล่าสุด ${POLICY_DATE}</p>
<p>หน้านี้อธิบายว่า English Quest เก็บข้อมูลอะไร ใช้ทำอะไร และคุณควบคุมข้อมูลของตัวเองได้อย่างไร</p>

<h2>ข้อมูลที่เราเก็บ</h2>
<ul class="pp-list">
  <li><b>ข้อมูลบัญชี</b> — ชื่อผู้ใช้ อีเมล (ใช้ยืนยันตัวตนและกู้รหัสผ่าน) และรหัสผ่านที่ถูกเข้ารหัสแบบทางเดียว เราไม่เห็นรหัสผ่านของคุณ ถ้าเข้าสู่ระบบด้วย Google เราได้รับเฉพาะข้อมูลที่จำเป็นต่อการเข้าสู่ระบบ</li>
  <li><b>ความคืบหน้าการเรียน</b> — คำและบทเรียนที่ทำ คำตอบ คะแนน EXP เลเวล เหรียญ และของตกแต่ง เพื่อบันทึกการเรียนและนัดทบทวน</li>
  <li><b>สิ่งที่คุณสร้างหรือส่งในเกม</b> — รูปโปรไฟล์ที่เลือก ข้อความแชท รายชื่อเพื่อน การบล็อก และรายงาน</li>
  <li><b>ประวัติผู้เข้าชมโปรไฟล์</b> — เมื่อเปิดโปรไฟล์ผู้เล่นอื่น เจ้าของโปรไฟล์อาจเห็นว่าคุณมาเยี่ยม (ปิดได้ในการตั้งค่า)</li>
  <li><b>ข้อมูลทางเทคนิค</b> — ข้อมูลที่จำเป็นต่อความปลอดภัย เช่น การจำกัดจำนวนคำขอเพื่อป้องกันการโจมตีและการโกง</li>
</ul>

<h2>เราใช้ข้อมูลเพื่อ</h2>
<ul class="pp-list">
  <li>ให้บริการเกม บันทึกความคืบหน้า และแสดงอันดับหรือโปรไฟล์ตามที่คุณตั้งค่าไว้</li>
  <li>ดูแลความปลอดภัย ตรวจรายงาน และป้องกันการใช้งานในทางที่ผิด</li>
  <li>ปรับปรุงบทเรียนและระบบเกม</li>
</ul>
<p>เรา<b>ไม่ขาย</b>ข้อมูลส่วนตัวของคุณ และไม่ส่งอีเมล เบอร์โทร หรือตำแหน่งของคุณให้ผู้เล่นคนอื่น</p>

<h2>ใครเห็นข้อมูลของคุณ</h2>
<p>ในเกมมีหน้า "ความเป็นส่วนตัว" ให้เลือกว่าใครเห็นโปรไฟล์ เลเวล แรงก์ และสถิติของคุณ (ทุกคน / เฉพาะเพื่อน / เฉพาะฉัน) คุณบล็อกและรายงานผู้เล่นอื่นได้ ผู้ที่ถูกบล็อกจะไม่เห็นโปรไฟล์ของคุณ</p>

<h2>คุกกี้และพื้นที่เก็บข้อมูลในเบราว์เซอร์</h2>
<p>เราใช้คุกกี้ที่จำเป็นเพื่อให้คุณเข้าสู่ระบบค้างไว้ได้ และเก็บการตั้งค่า (เช่น ธีม เสียง) ไว้ในเบราว์เซอร์ของคุณ หน้าเว็บโหลดฟอนต์จาก Google Fonts</p>

<h2>โฆษณา</h2>
<p>ขณะนี้ English Quest ยังไม่แสดงโฆษณา หากเปิดแสดงโฆษณาในอนาคต ผู้ให้บริการภายนอก รวมถึง Google อาจใช้คุกกี้เพื่อแสดงโฆษณาตามการเข้าชมเว็บไซต์นี้หรือเว็บไซต์อื่นของคุณ คุณปิดการโฆษณาที่ปรับตามบุคคลได้ที่การตั้งค่าโฆษณาของ Google ดูวิธีที่ Google ใช้ข้อมูลจากเว็บไซต์ที่ใช้บริการของ Google ได้ที่ <a href="https://policies.google.com/technologies/partner-sites" rel="noopener">policies.google.com/technologies/partner-sites</a> เราจะปรับปรุงหน้านี้ก่อนเปิดใช้โฆษณา</p>

<h2>ผู้ใช้ที่เป็นเด็ก</h2>
<p>English Quest มีผู้เล่นที่อายุน้อย เราไม่ขอข้อมูลเกินกว่าที่จำเป็นต่อการเล่น และมีระบบบล็อก รายงาน และผู้ดูแล ผู้ปกครองควรดูแลการใช้งานของเด็กเล็ก และติดต่อเราได้หากต้องการให้ลบข้อมูลของบุตรหลาน</p>

<h2>ระยะเวลาเก็บข้อมูล</h2>
<ul class="pp-list">
  <li>ข้อความแชทระหว่างเพื่อนเก็บ 180 วัน ข้อความแชทโลกเก็บ 30 วัน</li>
  <li>ประวัติผู้เข้าชมโปรไฟล์ลบเมื่อไม่มีการเข้าชมซ้ำเกิน 180 วัน</li>
  <li>ข้อมูลบัญชีและความคืบหน้าเก็บไว้ตราบที่บัญชียังใช้งาน หรือจนกว่าคุณขอให้ลบ</li>
</ul>

<h2>สิทธิของคุณ</h2>
<p>คุณขอดู แก้ไข หรือลบข้อมูลบัญชีของคุณได้ ${mail ? `ติดต่อเราได้ที่ <a href="mailto:${esc(mail)}">${esc(mail)}</a>` : 'แจ้งผ่านปุ่มรายงานในเกม'} โดยเราอาจขอให้ยืนยันว่าคุณเป็นเจ้าของบัญชี</p>

<h2>การเปลี่ยนแปลงนโยบาย</h2>
<p>หากมีการเปลี่ยนแปลงสำคัญ เราจะแจ้งในหน้า "มีอะไรใหม่" ของเกมและปรับวันที่ด้านบน</p>`;
  return page(req, { title: 'นโยบายความเป็นส่วนตัว | English Quest', desc: 'English Quest เก็บข้อมูลอะไร ใช้อย่างไร ใครเห็นข้อมูลของคุณ คุกกี้ โฆษณา ผู้ใช้ที่เป็นเด็ก และสิทธิของคุณ', path: '/privacy', body, crumbs: [['/about', 'หน้าแรก'], ['/privacy', 'นโยบายความเป็นส่วนตัว']] });
}

/* ---------------- robots / sitemap ---------------- */
function urls() {
  const out = ['/about', '/learn', '/privacy', '/learn/grammar'];
  for (const t of GP.published()) out.push(`/learn/grammar/${t.id}`);
  for (const slug of Object.keys(BANKS)) { out.push(`/learn/${slug}`); for (const s of bankData(slug).list) out.push(`/learn/${slug}/${s.id}`); }
  return out;
}

const router = express.Router();
const send = (res, html) => res.type('html').set('Cache-Control', 'public, max-age=600').send(html);
router.get('/about', (req, res) => send(res, about(req)));
router.get('/learn', (req, res) => send(res, learnIndex(req)));
router.get('/learn/:bank', (req, res, next) => (BANKS[req.params.bank] ? send(res, bankPage(req, req.params.bank)) : next()));
router.get('/learn/:bank/:setId', (req, res, next) => {
  if (!BANKS[req.params.bank] || !/^[a-z0-9-]{1,40}$/.test(req.params.setId)) return next();
  const html = setPage(req, req.params.bank, req.params.setId);
  return html ? send(res, html) : next();
});
router.get('/learn/grammar', (req, res) => send(res, grammarIndex(req)));
router.get('/learn/grammar/:topic', (req, res, next) => {
  if (!/^[a-z0-9-]{1,48}$/.test(req.params.topic)) return next();
  const html = grammarTopic(req, req.params.topic);
  return html ? send(res, html) : next();   // ยังไม่ตรวจ/ไม่มี = 404 (ด้านล่าง)
});
router.get('/privacy', (req, res) => send(res, privacy(req)));
// ลิงก์บทเรียนที่ไม่มีอยู่ = 404 จริง (ไม่ส่งหน้าแอปแทน — กัน soft 404)
router.get(['/learn/*'], (req, res) => res.status(404).type('html').set('Cache-Control', 'no-cache')
  .send(page(req, { title: 'ไม่พบหน้านี้ | English Quest', desc: 'ไม่พบบทเรียนที่ต้องการ', path: '/learn', body: '<h1>ไม่พบหน้านี้</h1><p>บทเรียนนี้อาจถูกย้ายหรือไม่มีอยู่ <a href="/learn">ดูบทเรียนทั้งหมด</a></p>' })));
router.get('/robots.txt', (req, res) => {
  res.type('text/plain').set('Cache-Control', 'public, max-age=3600')
    .send(`User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${origin(req)}/sitemap.xml\n`);
});
router.get('/sitemap.xml', (req, res) => {
  const o = origin(req);
  res.type('application/xml').set('Cache-Control', 'public, max-age=3600').send(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${['/', ...urls()].map((u) => `  <url><loc>${esc(o + u)}</loc></url>`).join('\n')}
</urlset>
`);
});

module.exports = { router, urls, BANKS, homeSection };
