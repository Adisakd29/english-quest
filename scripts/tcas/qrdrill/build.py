# v1.35.1 สร้าง data/tcas/qrdrill/QR-S*.json จาก content.py (ข้อแต่งใหม่) · รัน: python3 scripts/tcas/qrdrill/build.py แล้ว node scripts/tcas/validate.js data/tcas/qrdrill/*.json data/tcas/tgat1/*.json
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from content import S, ANS
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..', 'data', 'tcas', 'qrdrill')
os.makedirs(OUT, exist_ok=True)
for n, (title, level, items) in S.items():
    sid = f'QR-S{n}'
    groups = []
    for i, (q, ok, ds, skill, ex) in enumerate(items):
        a = ANS[n][i]
        opts = list(ds); opts.insert(a, ok)
        groups.append({'id': f'{sid}-G{i+1:02d}', 'type': 'qr', 'instructionTh': 'เลือกคำตอบที่เหมาะสมที่สุดสำหรับคำถามหรือข้อความ (Q-R)',
                       'title': q[:60], 'dialogue': [{'speaker': 'Q', 'text': q}, {'speaker': 'R', 'text': '___1___'}],
                       'items': [{'id': f'{sid}-{i+1:03d}', 'blank': 1, 'stem': '', 'options': opts, 'answer': a, 'skill': skill, 'explanationTh': ex}]})
    d = {'exam': 'qrdrill', 'setId': sid, 'title': title, 'version': 1, 'original': True, 'level': level,
         'sections': [{'id': 'qr', 'groups': groups}],
         'review': {'passed': False, 'method': 'pending', 'date': '2026-12-11'}}
    # เก็บผลตรวจของคนไว้ ถ้าเนื้อหาชุดนั้นไม่เปลี่ยน (แก้ข้อใดข้อหนึ่ง = ต้องตรวจชุดนั้นใหม่)
    fp = f'{OUT}/{sid}.json'
    if os.path.exists(fp):
        old = json.load(open(fp))
        if old.get('sections') == d['sections'] and old.get('title') == d['title'] and old.get('level') == d['level']:
            d['review'] = old.get('review', d['review'])
    json.dump(d, open(fp, 'w'), ensure_ascii=False, indent=1)
print('ok')
