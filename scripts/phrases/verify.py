# -*- coding: utf-8 -*-
"""
v1.32.0 ตรวจคลังวลีกับคลังข้อความจริง (ไม่ได้แจกจ่ายคลังข้อความไปกับแอป — ใช้ตอนสร้างข้อมูลเท่านั้น)
  python3 scripts/phrases/verify.py <corpus.txt>
    corpus = ตัวอย่างประโยคใน Word Atlas (Wiktionary CC BY-SA, อยู่ใน data/word-atlas)
           + NLTK corpora (Brown, Gutenberg, Reuters, Webtext, Movie Reviews, ABC) — ข้อความภาษาอังกฤษที่คนเขียนจริง ~8.5 ล้านคำ
  เกณฑ์ (บันทึกใน data/phrase-banks/evidence.json · ทดสอบใน test/phrases.test.js):
    Collocation  : วลีที่สอนพบ ≥ 1 ครั้ง · ตัวลวง (ติดกันตรงตัว เช่น do a mistake) พบ 0 ครั้ง หรือน้อยกว่าวลีที่สอน ≥ 3 เท่า (อาจพบในความหมายอื่น เช่น take the bed)
    Phrasal verb : มีใน Word Atlas เป็น phrasal verb (Wiktionary) + พบในคลังข้อความ ≥ 1 ครั้ง
"""
import gzip, json, os, re, sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
DATA = os.path.join(ROOT, 'data', 'phrase-banks')
IRR = {
  'make': ['make', 'makes', 'made', 'making'], 'take': ['take', 'takes', 'took', 'taken', 'taking'], 'do': ['do', 'does', 'did', 'done', 'doing'],
  'have': ['have', 'has', 'had', 'having'], 'catch': ['catch', 'catches', 'caught', 'catching'], 'pay': ['pay', 'pays', 'paid', 'paying'],
  'meet': ['meet', 'meets', 'met', 'meeting'], 'go': ['go', 'goes', 'went', 'gone', 'going'], 'give': ['give', 'gives', 'gave', 'given', 'giving'],
  'get': ['get', 'gets', 'got', 'gotten', 'getting'], 'win': ['win', 'wins', 'won', 'winning'], 'run': ['run', 'runs', 'ran', 'running'],
  'say': ['say', 'says', 'said', 'saying'], 'tell': ['tell', 'tells', 'told', 'telling'], 'put': ['put', 'puts', 'putting'], 'set': ['set', 'sets', 'setting'],
  'throw': ['throw', 'throws', 'threw', 'thrown', 'throwing'], 'drive': ['drive', 'drives', 'drove', 'driven', 'driving'], 'draw': ['draw', 'draws', 'drew', 'drawn', 'drawing'],
  'drink': ['drink', 'drinks', 'drank', 'drunk', 'drinking'], 'teach': ['teach', 'teaches', 'taught', 'teaching'], 'find': ['find', 'finds', 'found', 'finding'],
  'sweep': ['sweep', 'sweeps', 'swept', 'sweeping'], 'come': ['come', 'comes', 'came', 'coming'], 'look': ['look', 'looks', 'looked', 'looking'],
  'wake': ['wake', 'wakes', 'woke', 'woken', 'waking'], 'pick': ['pick', 'picks', 'picked', 'picking'], 'hand': ['hand', 'hands', 'handed', 'handing'],
  'write': ['write', 'writes', 'wrote', 'written', 'writing'], 'fill': ['fill', 'fills', 'filled', 'filling'], 'turn': ['turn', 'turns', 'turned', 'turning'],
  'carry': ['carry', 'carries', 'carried', 'carrying'], 'call': ['call', 'calls', 'called', 'calling'], 'deal': ['deal', 'deals', 'dealt', 'dealing'],
  'follow': ['follow', 'follows', 'followed', 'following'], 'check': ['check', 'checks', 'checked', 'checking'], 'drop': ['drop', 'drops', 'dropped', 'dropping'],
  'point': ['point', 'points', 'pointed', 'pointing'], 'figure': ['figure', 'figures', 'figured', 'figuring'], 'fold': ['fold', 'folds', 'folded', 'folding'],
  # v1.36.1 ชุดใหม่
  'fall': ['fall', 'falls', 'fell', 'fallen', 'falling'], 'keep': ['keep', 'keeps', 'kept', 'keeping'], 'lose': ['lose', 'loses', 'lost', 'losing'],
  'feel': ['feel', 'feels', 'felt', 'feeling'], 'see': ['see', 'sees', 'saw', 'seen', 'seeing'], 'break': ['break', 'breaks', 'broke', 'broken', 'breaking'],
  'hold': ['hold', 'holds', 'held', 'holding'], 'speak': ['speak', 'speaks', 'spoke', 'spoken', 'speaking'], 'spend': ['spend', 'spends', 'spent', 'spending'],
  'buy': ['buy', 'buys', 'bought', 'buying'], 'bring': ['bring', 'brings', 'brought', 'bringing'], 'eat': ['eat', 'eats', 'ate', 'eaten', 'eating'],
  'grow': ['grow', 'grows', 'grew', 'grown', 'growing'], 'sell': ['sell', 'sells', 'sold', 'selling'], 'hang': ['hang', 'hangs', 'hung', 'hanged', 'hanging'],
  'let': ['let', 'lets', 'letting'], 'shut': ['shut', 'shuts', 'shutting'], 'cut': ['cut', 'cuts', 'cutting'], 'lay': ['lay', 'lays', 'laid', 'laying'],
  'skip': ['skip', 'skips', 'skipped', 'skipping'], 'stop': ['stop', 'stops', 'stopped', 'stopping'], 'shop': ['shop', 'shops', 'shopped', 'shopping'],
  'boil': ['boil', 'boils', 'boiled', 'boiling'], 'open': ['open', 'opens', 'opened', 'opening'], 'cost': ['cost', 'costs', 'costing'],
  'sort': ['sort', 'sorts', 'sorted', 'sorting'], 'add': ['add', 'adds', 'added', 'adding'], 'save': ['save', 'saves', 'saved', 'saving'],
  'move': ['move', 'moves', 'moved', 'moving'], 'calm': ['calm', 'calms', 'calmed', 'calming'], 'clean': ['clean', 'cleans', 'cleaned', 'cleaning'],
}
DET = r'(?:a|an|the|my|your|his|her|our|their|its|some|any|this|that|these|those|every|no|good|great|big|quick|real|important|final|first|new)'

def base(w):
    w = w.lower()
    for b, fs in IRR.items():
        if w in fs: return b
    for suf, rep in (('ies', 'y'), ('ied', 'y'), ('ing', ''), ('ed', ''), ('es', ''), ('s', '')):
        if w.endswith(suf) and len(w) - len(suf) >= 3: return w[: len(w) - len(suf)] + rep
    return w

def forms(w):
    b = base(w)
    if b in IRR: return IRR[b]
    out = {b, b + 's', b + 'ed', b + 'ing', b + 'es', b + 'd'}
    if b.endswith('y'): out |= {b[:-1] + 'ies', b[:-1] + 'ied'}
    if b.endswith('e'): out |= {b[:-1] + 'ing'}
    return sorted(out)

ADJ = ('heavy', 'strong', 'bad', 'big', 'thick', 'tall', 'fat', 'sudden', 'cold', 'light', 'thin', 'small', 'short')
def phrase_regex(tokens, key_idx, key_alts, gap=True):
    parts = []
    for i, t in enumerate(tokens):
        if i == key_idx:
            alts = sorted({f for k in key_alts for f in (forms(k) if (i == 0 and len(tokens) > 1 and k not in ADJ) else [k])})
            parts.append(r'(?:' + '|'.join(map(re.escape, alts)) + r')')
        elif t in ('a', 'an', 'the', 'your', 'my'):
            parts.append(DET + r'(?:\s+\w+)?')   # a decision / a quick decision / the final decision
        elif i == 0 and t not in ADJ:
            parts.append(r'(?:' + '|'.join(map(re.escape, forms(t))) + r')')   # learn / learned / learning ...
        else:
            parts.append(re.escape(t) + r'(?:s|es)?')
    joiner = r'\s+(?:\w+\s+){0,3}?' if gap else r'\s+'   # learn (the poem) by heart · ตัวลวงตรวจแบบติดกันเท่านั้น (กันนับความหมายอื่น)
    return re.compile(r'\b' + parts[0] + joiner + r'\s+'.join(parts[1:]) + r'\b') if len(parts) > 1 else re.compile(r'\b' + parts[0] + r'\b')

def main(corpus_path):
    C = open(corpus_path, encoding='utf-8', errors='ignore').read().lower()
    C = re.sub(r'\s+', ' ', C)
    ev = {'corpus': 'Word Atlas examples (Wiktionary CC BY-SA) + NLTK Brown/Gutenberg/Reuters/Webtext/MovieReviews/ABC', 'words': len(C.split()), 'collocations': {}, 'phrasal': {}}
    col = json.load(open(os.path.join(DATA, 'collocations.json'), encoding='utf-8'))
    for s in col['sets']:
        for it in s['items']:
            toks = it['phrase'].lower().split()
            ki = toks.index(it['key'])
            good = len(phrase_regex(toks, ki, [it['key']]).findall(C))
            bad = {w: len(phrase_regex(toks, ki, [base(w) if ki == 0 else w], gap=False).findall(C)) for w in it['wrong']}
            ev['collocations'][it['id']] = {'hits': good, 'wrongHits': bad}
    atlas = {}
    with gzip.open(os.path.join(ROOT, 'data', 'word-atlas', 'atlas-2026-11.jsonl.gz'), 'rt', encoding='utf-8') as f:
        for line in f:
            d = json.loads(line)
            if d.get('kind') == 'phrasal': atlas[d['lemma']] = [{'id': x.get('id'), 'def': x.get('def')} for x in d['senses'] if x.get('pos') == 'phrasal verb']
    pv = json.load(open(os.path.join(DATA, 'phrasal-verbs.json'), encoding='utf-8'))
    for s in pv['sets']:
        for it in s['items']:
            words = it['verb'].split(); v = words[0]; rest = words[1:]
            pat = re.compile(r'\b(?:' + '|'.join(forms(v)) + r')\s+(?:\w+\s+){0,3}?' + r'\s+'.join(map(re.escape, rest)) + r'\b')
            lem = it['verb'] if it['verb'] in atlas else ' '.join(words[:-1])   # run out of → run out (Wiktionary เก็บแบบไม่มีบุพบทท้าย)
            ev['phrasal'][it['id']] = {'hits': len(pat.findall(C)), 'atlasLemma': lem, 'atlasSenses': len(atlas.get(lem, [])), 'atlasRef': (atlas.get(lem) or [{}])[0].get('id')}
    json.dump(ev, open(os.path.join(DATA, 'evidence.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    # ตัวลวงอาจพบในความหมายอื่น (เช่น "take the bed" = เอาเตียงไป) → เกณฑ์: วลีที่สอนพบ ≥ 2 ครั้ง และพบมากกว่าตัวลวงแต่ละตัว ≥ 3 เท่า
    for v in ev['collocations'].values(): v['ok'] = v['hits'] >= 1 and all(n == 0 or n * 3 <= v['hits'] for n in v['wrongHits'].values())
    badc = [(k, v) for k, v in ev['collocations'].items() if not v['ok']]
    badp = [(k, v) for k, v in ev['phrasal'].items() if v['hits'] < 1 or v['atlasSenses'] < 1]
    print('collocations problems:', len(badc)); [print('  ', k, v) for k, v in badc]
    print('phrasal problems:', len(badp)); [print('  ', k, v) for k, v in badp]

if __name__ == '__main__':
    main(sys.argv[1])
