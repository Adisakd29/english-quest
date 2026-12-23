'use strict';
/* v1.40.0 กรอบคริสต์มาสวิบวับ: พวงหรีดคริสต์มาส (กรอบโปรไฟล์) + โกโก้คืนหิมะตก (กรอบแชท)
   — ไฟล์ที่สร้างตรงกับ config · แอนิเมชันอยู่ใต้กลไกลดการเคลื่อนไหว · กรอบอื่นไม่เปลี่ยน */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { PROFILE_FRAMES, CHAT_FRAMES } = require('../config/cosmetics');

const ROOT = path.join(__dirname, '..');
const svg = fs.readFileSync(path.join(ROOT, 'public', 'assets', 'frames', 'frames.svg'), 'utf8');
const css = fs.readFileSync(path.join(ROOT, 'public', 'css', 'cosmetics-frames.css'), 'utf8');
const sym = (id) => svg.split(`<symbol id="${id}"`)[1].split('</symbol>')[0];

test('id/ชื่อ/ความหายากเดิม (ของที่ผู้เล่นมีอยู่ไม่เปลี่ยน) + เปิด anim', () => {
  const w = PROFILE_FRAMES.find((f) => f.id === 'pf_xm26_wreath');
  const c = CHAT_FRAMES.find((f) => f.id === 'cf_xm26_cocoa');
  assert.deepStrictEqual([w.nameTh, w.rarity, w.event, w.anim], ['พวงหรีดคริสต์มาส', 'epic', 'christmas-2026', 'wreath']);
  assert.deepStrictEqual([c.nameTh, c.rarity, c.event, c.anim, c.orn], ['โกโก้คืนหิมะตก', 'rare', 'christmas-2026', 'snow', 'cocoa']);
});

test('พวงหรีด: แอนิเมชัน SMIL ทั้งหมดอยู่ใน .pf-anim (ลดการเคลื่อนไหว = ซ่อนได้ครบ)', () => {
  const s = sym('pf_xm26_wreath');
  const parts = s.split('<g class="pf-anim">');
  assert.strictEqual(parts.length, 2, 'มีชั้นแอนิเมชันชั้นเดียว');
  assert.ok(!/<animate/.test(parts[0]), 'ไม่มี SMIL นอกชั้น .pf-anim');
  assert.ok((parts[1].match(/<animate/g) || []).length >= 10, 'ประกายกระดิ่ง/เบอร์รี/หิมะ/แสงวิ่ง');
  assert.ok(/prefers-reduced-motion: reduce\) \{ \.pf-anim \{ display: none; \}/.test(fs.readFileSync(path.join(ROOT, 'public', 'css', 'cosmetics.css'), 'utf8')));
});

test('โกโก้: ขอบไหล (@property) + ประกาย/หิมะ (::before คลิกทะลุ) + ปิดเมื่อลดการเคลื่อนไหว · ใช้ได้ทั้งฟองแชทและการ์ดร้าน', () => {
  assert.ok(css.includes('@property --cf-spin { syntax: "<angle>"; inherits: false; initial-value: 0deg; }'));
  assert.ok(css.includes('@keyframes cf-spin { to { --cf-spin: 360deg; } }'));
  assert.ok(/\[data-cf="cf_xm26_cocoa"\] \{ --cf-ring: [^}]*conic-gradient\(from var\(--cf-spin, 0deg\)[^}]*animation: cf-spin 5s linear infinite; \}/.test(css));
  assert.ok(css.includes('[data-cf="cf_xm26_cocoa"].has-cf::before, [data-cf="cf_xm26_cocoa"].xm-shop-cf::before { content: \'\'; position: absolute; inset: -5px; pointer-events: none;'));
  assert.ok(/@media \(prefers-reduced-motion: reduce\) \{ \[data-cf="cf_xm26_cocoa"\] \{ animation: none; --cf-orn: url\([^)]*\); \} \[data-cf="cf_xm26_cocoa"\]\.has-cf::before, \[data-cf="cf_xm26_cocoa"\]\.xm-shop-cf::before \{ display: none; \} \}/.test(css));
  // กรอบแชทอื่นไม่มีแอนิเมชัน
  CHAT_FRAMES.filter((f) => f.id !== 'cf_xm26_cocoa').forEach((f) => assert.ok(!new RegExp(`\\[data-cf="${f.id}"\\][^\\n]*animation`).test(css), f.id));
  assert.ok(!/javascript:|<script/i.test(css));
});

test('แบบ 3 มิติ: พวงหรีดมีท่อไล่แสง/เงาตก/ลูกกลมมันวาว · กรอบแชทนูน (ขอบหนา + เงา) + แก้วโกโก้ 3 มิติ (ลดการเคลื่อนไหว = แก้วนิ่ง)', () => {
  const w = sym('pf_xm26_wreath');
  ['pf_xm26_wreath-tube', 'pf_xm26_wreath-lit', 'feDropShadow', 'feGaussianBlur'].forEach((k) => assert.ok(w.includes(k), k));
  assert.ok((w.match(/<radialGradient/g) || []).length >= 4, 'ทรงกลมไล่แสง');
  assert.ok(css.includes('html:root [data-cf="cf_xm26_cocoa"].has-cf { border-width: 3px !important; box-shadow: inset 0 1.5px 0'));
  const line = css.split('\n').find((l) => l.startsWith('[data-cf="cf_xm26_cocoa"] { --cf-ring: linear-gradient(180deg'));
  assert.ok(/--cf-orn: url\("data:image\/svg\+xml,[^"]*animateTransform/.test(css.split('\n').find((l) => l.startsWith('[data-cf="cf_xm26_cocoa"] { --cf-ring: linear-gradient(135deg')) || ''), 'แก้วมีไอร้อนเคลื่อนไหว');
  assert.ok(line && line.includes('linear-gradient(180deg, rgba(255,255,255,.6)'), 'ขอบเป็นท่อมันวาว');
  const reduced = css.split('\n').find((l) => l.includes('prefers-reduced-motion') && l.includes('cf_xm26_cocoa'));
  assert.ok(reduced.includes('--cf-orn: url(') && !/animate/.test(decodeURIComponent(reduced)), 'ลดการเคลื่อนไหว = แก้วนิ่ง');
});

test('พวงหรีดอลังการ: ดาวยอด · ไฟประดับวิ่ง · รัศมีทอง · วาดเลยขอบได้เฉพาะกรอบนี้', () => {
  assert.ok(svg.includes('<symbol id="pf_xm26_wreath" viewBox="0 0 100 100" overflow="visible">'));
  assert.strictEqual((svg.match(/overflow="visible"/g) || []).length, 1, 'กรอบอื่นยังตัดขอบเหมือนเดิม');
  const w = sym('pf_xm26_wreath');
  ['pf_xm26_wreath-halo', 'pf_xm26_wreath-bulb'].forEach((k) => assert.ok(w.includes(k), k));
  const anim = w.split('<g class="pf-anim">')[1];
  assert.ok((anim.match(/dur="2.2s"/g) || []).length >= 10, 'ไฟวิ่งอย่างน้อย 10 ดวง');
  assert.ok(anim.includes('rotate" from="0 50 2.6" to="360 50 2.6"'), 'รัศมีดาวหมุน');
});

test('ไฟล์ที่สร้างตรงกับ config (รัน scripts/build-frames.js แล้วไม่เปลี่ยน)', () => {
  const { execFileSync } = require('child_process');
  const os = require('os');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'frames-'));
  const before = [svg, css];
  try {
    execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'build-frames.js')], { stdio: 'ignore' });
    assert.strictEqual(fs.readFileSync(path.join(ROOT, 'public', 'assets', 'frames', 'frames.svg'), 'utf8'), before[0]);
    assert.strictEqual(fs.readFileSync(path.join(ROOT, 'public', 'css', 'cosmetics-frames.css'), 'utf8'), before[1]);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
