"""與 astrotheme 參考值對照：python validation/compare_astrotheme.py 名人.xlsx > comparison_result.csv

參考值格式：id|太陽|月亮|上升|天頂|astrotheme 使用的出生時間。差值單位為角分。
"""
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
import sys, re, csv, openpyxl
sys.path.insert(0,str(ROOT)); sys.path.insert(0,str(ROOT / 'validation'))
from compute_celebrities import TZ, dms
from hermes_calc import compute_chart
SG=["Aries","Taurus","Gemini","Cancer","Leo","Virgo","Libra","Scorpio","Sagittarius","Capricorn","Aquarius","Pisces"]
def parse(s):
    m=re.fullmatch(r"(\d+)°(\d+)' (\w+)",s.strip()); return SG.index(m.group(3))*30+int(m.group(1))+int(m.group(2))/60
def diff(a,b): return ((a-b+180)%360-180)*60
ws=openpyxl.load_workbook(sys.argv[1],data_only=True).worksheets[0]
rows={r[0]:r for r in ws.iter_rows(min_row=2,values_only=True) if r[0]}
w=csv.writer(sys.stdout)
w.writerow(["id","name","sheet_time","ref_time","tz","dSun'","dMoon'","dAsc'","dMC'"])
for line in open(ROOT / 'validation' / 'astrotheme_reference.txt', encoding='utf-8'):
    pid,sun,moon,asc,mc,when=line.strip().split('|'); pid=int(pid); r=rows[pid]
    sheet=f"{r[5]} {r[6]}"
    if 'unknown' in when: w.writerow([pid,r[2],sheet,when,"","","","",""]); continue
    c=compute_chart(when.replace(' ','T'),TZ[pid],dms(r[9]),dms(r[10]))
    w.writerow([pid,r[2],sheet,when,TZ[pid],round(diff(c.points['sun'].longitude,parse(sun)),1),round(diff(c.points['moon'].longitude,parse(moon)),1),round(diff(c.ascendant.longitude,parse(asc)),1),round(diff(c.midheaven.longitude,parse(mc)),1)])
