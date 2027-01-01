#!/usr/bin/env python3
"""
v1.39.0 TGAT1 ระดับ 4 (ขั้นสูงสุด · C1–C2) — ต้นฉบับของ EnglishQuest (ไม่ใช่ข้อสอบจริงของ สทศ.)
  python3 scripts/tcas/tgat_l4/build.py            สร้าง data/tcas/tgat1/TG1-S9.json, TG1-S10.json จาก content_s9.py / content_s10.py
  แล้วสลับตัวเลือก (scripts/tcas/shuffle.js) + ตรวจด้วย scripts/tcas/validate.js
  review: เก็บผลตรวจเดิมไว้ถ้าเนื้อหา (ข้อความ/ตัวเลือก/เฉลย) ไม่เปลี่ยน · เนื้อหาเปลี่ยน = passed false จนกว่าจะตรวจใหม่
"""
import hashlib, importlib.util, json, os, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
OUT = os.path.join(ROOT, 'data', 'tcas', 'tgat1')

INSTR = {
  'qr': 'เลือกคำตอบที่เหมาะสมที่สุดสำหรับคำถามหรือข้อความ (Q-R)',
  'short_conv': 'อ่านบทสนทนา แล้วเลือกคำตอบที่เหมาะสมที่สุดเติมในช่องว่างแต่ละช่อง',
  'long_conv': 'อ่านบทสนทนา แล้วเลือกคำตอบที่เหมาะสมที่สุดเติมในช่องว่างแต่ละช่อง',
  'text_completion': 'อ่านข้อความ แล้วเลือกคำหรือวลีที่เหมาะสมที่สุดเติมในช่องว่างแต่ละช่อง',
  'reading': 'อ่านข้อความ แล้วตอบคำถาม',
}


def load(name):
  spec = importlib.util.spec_from_file_location(name, os.path.join(HERE, f'{name}.py'))
  m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
  return m


def build(mod, set_no):
  sid = f'TG1-S{set_no}'
  gno = 0; ino = 0
  def gid():
    nonlocal gno; gno += 1; return f'{sid}-G{gno:02d}'
  def iid():
    nonlocal ino; ino += 1; return f'{sid}-{ino:03d}'
  def item(o, blank=None, stem=''):
    opts, ans, skill, expl = o
    d = {'id': iid()}
    if blank is not None: d['blank'] = blank
    d.update({'stem': stem, 'options': opts, 'answer': ans, 'skill': skill, 'explanationTh': expl})
    return d
  speaking = []
  for (title, q, *o) in mod.QR:
    speaking.append({'id': gid(), 'type': 'qr', 'instructionTh': INSTR['qr'], 'title': title,
                     'dialogue': [{'speaker': 'Q', 'text': q}, {'speaker': 'R', 'text': '___1___'}], 'items': [item(o, 1)]})
  for kind in ('short_conv', 'long_conv'):
    for (title, lines, items) in getattr(mod, kind.upper()):
      speaking.append({'id': gid(), 'type': kind, 'instructionTh': INSTR[kind], 'title': title,
                       'dialogue': [{'speaker': s, 'text': t} for s, t in lines], 'items': [item(o, i + 1) for i, o in enumerate(items)]})
  reading = []
  for (title, text, items) in mod.TEXT_COMPLETION:
    reading.append({'id': gid(), 'type': 'text_completion', 'instructionTh': INSTR['text_completion'], 'title': title, 'text': text,
                    'items': [item(o, i + 1) for i, o in enumerate(items)]})
  for (title, text, items) in mod.READING:
    reading.append({'id': gid(), 'type': 'reading', 'instructionTh': INSTR['reading'], 'title': title, 'text': text,
                    'items': [item(o[1:], None, o[0]) for o in items]})
  return {'exam': 'tgat1', 'setId': sid, 'title': f'TGAT1 ชุดฝึกที่ {set_no}', 'version': 1, 'original': True, 'level': 4,
          'sections': [{'id': 'speaking', 'groups': speaking}, {'id': 'reading', 'groups': reading}]}


def content_hash(s):
  core = [(it['stem'], sorted(it['options']), it['options'][it['answer']]) for sec in s['sections'] for g in sec['groups'] for it in g['items']]
  core += [(g.get('text'), json.dumps(g.get('dialogue'))) for sec in s['sections'] for g in sec['groups']]
  return hashlib.sha256(json.dumps(core, ensure_ascii=False, sort_keys=True).encode()).hexdigest()[:16]


def main():
  for set_no, name in ((9, 'content_s9'), (10, 'content_s10')):
    if not os.path.exists(os.path.join(HERE, f'{name}.py')): continue
    s = build(load(name), set_no)
    path = os.path.join(OUT, f"{s['setId']}.json")
    h = content_hash(s)
    old = json.load(open(path)) if os.path.exists(path) else None
    if old and old.get('review', {}).get('contentHash') == h:
      s['review'] = old['review']
    else:
      s['review'] = {'passed': False, 'method': 'รอตรวจ: validator + independent blind-solve (AI reviewer ไม่เห็นเฉลย)', 'contentHash': h}
    json.dump(s, open(path, 'w'), ensure_ascii=False, indent=1)
    subprocess.run(['node', os.path.join(ROOT, 'scripts', 'tcas', 'shuffle.js'), path, str(set_no * 7919)], check=True, cwd=ROOT)
    print('built', path, 'hash', h)


if __name__ == '__main__':
  main()
