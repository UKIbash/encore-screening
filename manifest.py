"""Create the evaluation manifest from untouched public split labels. Run from this folder."""
import json,sys,hashlib
from pathlib import Path
cl=json.loads(Path(sys.argv[1]).read_text(encoding="utf8"))
sgd=Path(sys.argv[2])
rows=[]
for split in ["test","oos_test"]:
 for i,(q,c) in enumerate(cl[split]):
  rows.append(dict(key=split+"-"+str(i),q=q,task="intent",expected="C" if c=="cancel_reservation" else "other"))
for f in sorted(sgd.glob("dialogues*.json")):
 for d in json.loads(f.read_text(encoding="utf8")):
  for i,t in enumerate(d["turns"]):
   if t["speaker"]!="USER":continue
   for frame in t["frames"]:
    for a in frame["actions"]:
     if a["act"]!="INFORM" or a["slot"] not in ["number_of_tickets","number_of_seats"]:continue
     n=int(a["canonical_values"][0])
     rows.append(dict(key=d["dialogue_id"]+"-"+str(i)+"-"+frame["service"],q=t["utterance"],task="quantity",domain=frame["service"],expected={1:"B",2:"A"}.get(n,"review")))
def save(name,data):
 s=json.dumps(data,ensure_ascii=True,separators=(",",":"))
 Path(name).write_bytes(s.encode())
 print(name,len(data),hashlib.sha256(s.encode()).hexdigest())
save(sys.argv[3],rows)
def rank(r):return hashlib.sha256(("Encore33/"+r["key"]).encode()).digest()
sample=[]
for label in "ABC":
 pool=sorted([r for r in rows if r["expected"]==label and r.get("domain","").split("_")[0] in ["","Events","Movies"] and len(r["q"])<=120],key=rank)
 seen=set()
 for r in pool:
  if r["q"].casefold() in seen:continue
  seen.add(r["q"].casefold())
  sample.append(r)
  if len(seen)==8:break
save(sys.argv[4],sorted(sample,key=rank))
