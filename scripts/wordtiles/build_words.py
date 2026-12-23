"""
v1.39.0 Word Tiles — สร้างคลังคำจาก SCOWL (แพ็กเกจ npm wordlist-english 1.2.1 · MIT · รายการคำ © Kevin Atkinson อนุญาตใช้/แจกจ่ายได้ — ดู data/wordtiles/SCOWL-COPYRIGHT.txt)
ใช้:  python3 -I scripts/wordtiles/build_words.py <โฟลเดอร์ package ของ wordlist-english>
ผล:  data/wordtiles/words.txt — บรรทัดละ "คำ<TAB>ระดับ" (ระดับ = ขนาด SCOWL ต่ำสุดที่มีคำนี้: 10 พบบ่อยที่สุด … 60)
กรอง: a–z ล้วน 2–11 ตัว (กระดาน 11×11) · ต้องมีสระ (a e i o u y) ตัดอักษรย่อ เช่น kb, mph · คำ 2 ตัวอักษรเฉพาะรายการที่คัดไว้
      ตัดคำหยาบ/ทางเพศ/เหยียด/ยาเสพติด (ผู้ใช้มีเด็กอายุต่ำกว่า 13 ปี) — exact + คำที่ขึ้นต้นด้วยรากคำหยาบ
"""
import json, os, re, shutil, sys
SRC = sys.argv[1]
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'data', 'wordtiles')
LEVELS = [10, 20, 35, 40, 50, 55, 60]
TWO = set('ad ah am an as at ax be by do eh ex go ha he hi ho id if in is it lo ma me my no of oh on or ow ox pa pi so to uh um up us we ye yo qi xi oy ya'.split())
# นโยบาย (สอดคล้องกับตัวกรองแชท utils/chatFilter.js): ตัดคำหยาบ คำทางเพศ/อวัยวะเพศ คำเหยียด คำด่าคน · ไม่ตัดคำศัพท์ทั่วไปที่เรียนในหลักสูตร
# (die, dead, kill, gun, wine, beer, drug, hate …) และคำกลาง ๆ ที่ระบุอัตลักษณ์ (gay, homosexual, bisexual …)
# รากที่ "ปลอดภัย" (ไม่มีคำปกติที่ขึ้นต้นแบบนี้) → ตัดทุกคำที่ขึ้นต้นด้วยราก
STEMS = """fuck shit cunt nigg fagg faggot whore whoring whorish slut bitch wank twat dildo porn masturb ejacul orgasm erotic molest
  paedophil pedophil sodom incest prostitut striptease smut lewd kinky fetish brothel clitor vagin penis genital scrot testic semen sperm
  bastard bugger arsehol asshol dickhead jackass dumbass crackhead nudis horny hooker
  blowjob bollock boner bullshit chickenshit cocksuck horseshit spunk tosser golliwog""".split()
# คำหยาบที่ซ่อนกลางคำประสม (bullshit, chickenshit …) → ตรวจแบบมีอยู่ในคำ (ยกเว้นคำปกติ mishit / mishits / mishitting)
INSIDE = "fuck shit cunt whore slut bitch wank twat porn dildo nigg cocksuck".split()
INSIDE_OK = set("mishit mishits mishitting".split())
EXACT = set("""anal anally anus anuses arse arsed arses ass asses bimbo bimbos boob boobs boobies cock cocks cum cums crap craps crapped crapper crappers
  crapping crappy crappier crappiest damn damned damns damning damnedest dick dicks dyke dykes fag fags homo homos hos hussy floozy harlot harlots
  idiot idiots jizz kike kikes lesbo lesbos loser losers moron morons nude nuder nudes nudest nudity nipple nipples orgy orgies piss pissed pisses
  pissing pisser pissers pissoir pissoirs pimp pimps pimped pimping pussy pussies pussiest queer queers queered queering queerer queerest queerly
  queerness rape raped raper rapers rapes raping rapist rapists retard retards retarded sadism sadist sadists sex sexy sexier sexiest sexily
  sexiness sexpot sexpots sexting spastic spastics spaz spic spics stupid stoner suicide suicides suicidal tit tits titty titties tranny trannies
  turd turds condom condoms gook gooks coon coons coonskin coonskins darkie darkies chink chinks chinked chinking wetback wetbacks negro negroid
  junkie junkies pervert perverts perverted perverting perversion perversions stripper strippers
  hornier horniest slag slags slagged slagging wog wogs shag shags shagged shagging""".split())
def bad(w):
  if w in EXACT or any(w.startswith(s) for s in STEMS): return True
  return w not in INSIDE_OK and any(s in w for s in INSIDE)
first = {}
for lv in LEVELS:
  for v in ('english', 'american', 'british'):
    for w in json.load(open(os.path.join(SRC, f'{v}-words-{lv}.json'))):
      if w not in first: first[w] = lv
removed = []
keep = {}
for w, lv in first.items():
  if not re.fullmatch(r'[a-z]{2,11}', w): continue
  if not re.search(r'[aeiouy]', w): continue
  if len(w) == 2 and w not in TWO: continue
  if bad(w): removed.append(w); continue
  keep[w] = lv
os.makedirs(OUT, exist_ok=True)
with open(os.path.join(OUT, 'words.txt'), 'w') as f:
  for w in sorted(keep): f.write(f'{w}\t{keep[w]}\n')
shutil.copy(os.path.join(SRC, 'Copyright'), os.path.join(OUT, 'SCOWL-COPYRIGHT.txt'))
from collections import Counter
print('kept', len(keep), Counter(keep.values()))
print('removed', len(removed))
print(' '.join(sorted(removed)))
