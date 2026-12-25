"""Python 3.11+. Use data_full.json from https://github.com/clinc/oos-eval (Larson et al., CC BY 3.0)."""
import sys,json,re,random,math,hashlib
from collections import Counter,defaultdict
from pathlib import Path
data=json.loads(Path(sys.argv[1]).read_text(encoding="utf8"))
def features(q):
 w=re.findall("[a-z0-9]+",q.lower())
 return sorted(set(w+[a+"_"+b for a,b in zip(w,w[1:])]))
def make(split):
 return [(features(q),int(c=="cancel_reservation")) for q,c in data[split]+data["oos_"+split]]
train=make("train")
counts=Counter(x for xs,y in train for x in xs)
rng=random.Random(33)
W=defaultdict(float)
b=0.
for epoch in range(14):
 rng.shuffle(train)
 for xs,y in train:
  active=[x for x in xs if counts[x]>=3]
  pred=1/(1+math.exp(-b-sum(W[x] for x in active)))
  step=.15/(1+epoch*.15)*(y-pred)*(6 if y else 1)
  b+=step
  for x in active:W[x]=.99999*W[x]+step
weights={k:round(W[k],5) for k in sorted(W) if abs(W[k])>=.04}
def score(q):
 return 1/(1+math.exp(-b-sum(weights.get(x,0) for x in features(q))))
def f(t):
 tp=fp=fn=0
 for q,c in data["val"]+data["oos_val"]:
  pos=c=="cancel_reservation"
  pred=score(q)>=t
  tp+=pos and pred
  fp+=not pos and pred
  fn+=pos and not pred
 return 2*tp/(2*tp+fp+fn),tp,fp,fn
best=max(range(5,96,5),key=lambda i:(f(i/100)[0],i))/100
print("validation",best,f(best))
for q in ["Cancel my booking","Release my tickets","Cancel my reservation","I need to cancel a hotel","Hold one","Two tickets next to each other"]:
 print(q,round(score(q),3))
Path("intent.mjs").write_text("export const model="+json.dumps(dict(b=b,t=best,w=weights),separators=(",",":"))+"\n",encoding="utf8")
