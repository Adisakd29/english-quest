# v1.35.1 สร้าง data/tcas/qrtgat/ และ data/tcas/qralevel/ (QR-S*.json) จาก content.py (ข้อแต่งใหม่) · รัน: python3 scripts/tcas/qrdrill/build.py แล้ว node scripts/tcas/validate.js data/tcas/qrtgat/*.json data/tcas/qralevel/*.json data/tcas/tgat1/*.json
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from content import S, ANS, EXAM_OF
DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..', 'data', 'tcas')
for e in set(EXAM_OF.values()):
    os.makedirs(os.path.join(DATA, e), exist_ok=True)
for n, (title, level, items) in S.items():
    sid = f'QR-S{n}'
    groups = []
    for i, (q, ok, ds, skill, ex) in enumerate(items):
        a = ANS[n][i]
        opts = list(ds); opts.insert(a, ok)
        groups.append({'id': f'{sid}-G{i+1:02d}', 'type': 'qr', 'instructionTh': 'เลือกคำตอบที่เหมาะสมที่สุดสำหรับคำถามหรือข้อความ (Q-R)',
                       'title': q[:60], 'dialogue': [{'speaker': 'Q', 'text': q}, {'speaker': 'R', 'text': '___1___'}],
                       'items': [{'id': f'{sid}-{i+1:03d}', 'blank': 1, 'stem': '', 'options': opts, 'answer': a, 'skill': skill, 'explanationTh': ex}]})
    exam = EXAM_OF[n]
    d = {'exam': exam, 'setId': sid, 'title': title, 'version': 1, 'original': True, 'level': level,
         'sections': [{'id': 'qr', 'groups': groups}],
         'review': {'passed': False, 'method': 'pending', 'date': '2026-12-11'}}
    # เก็บผลตรวจ/การอนุญาตเผยแพร่ไว้ ถ้าเนื้อข้อของชุดนั้นไม่เปลี่ยน (แก้ข้อใดข้อหนึ่ง = ชุดนั้นกลับเป็นยังไม่ตรวจ)
    # ย้ายสนามหรือเปลี่ยนชื่อชุดไม่ถือว่าเนื้อข้อเปลี่ยน · หาไฟล์เดิมได้ทั้งในโฟลเดอร์สนามใหม่และโฟลเดอร์รวมเดิม (qrdrill)
    fp = os.path.join(DATA, exam, f'{sid}.json')
    for prev in (fp, os.path.join(DATA, 'qrdrill', f'{sid}.json')):
        if os.path.exists(prev):
            old = json.load(open(prev))
            if old.get('sections') == d['sections'] and old.get('level') == d['level']:
                d['review'] = old.get('review', d['review'])
            break
    json.dump(d, open(fp, 'w'), ensure_ascii=False, indent=1)
print('ok')
