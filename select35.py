from pathlib import Path
import hashlib,json,sys
rows=json.load(open(sys.argv[1]))
old=json.load(open('scores34.json'))
bykey={r['key']:r for r in rows}
seen={' '.join(bykey[r['key']]['q'].lower().split()) for r in old}
seen.update(' '.join(r['q'].lower().split()) for r in json.load(open('training34.json')))
sample=[]
for c,n in [('C',6),('A',18),('B',18),('review',12)]:
 group=[]
 for r in sorted(rows,key=lambda a:hashlib.sha256(('Encore35/'+a['key']).encode()).digest()):
  k=' '.join(r['q'].lower().split())
  if r['expected']!=c or k in seen or len(k)>140:continue
  group.append(r);seen.add(k)
  if len(group)==n:break
 sample+=group
 print(c,len(group))
json.dump(sample,open(sys.argv[2],'w'))
