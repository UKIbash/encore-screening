"""Offline comparison on the same 54 previously evaluated messages. No tools or writes."""
import torch,json,sys,time
from transformers import AutoTokenizer,AutoModelForCausalLM
torch.set_num_threads(4)
name='Qwen/Qwen2.5-1.5B-Instruct'
revision='989aa7980e4cf806f80c7fef2b1adb7bc71aa306'
from pathlib import Path
source=Path.home()/'.cache/huggingface/hub/models--Qwen--Qwen2.5-1.5B-Instruct/snapshots'/revision
tok=AutoTokenizer.from_pretrained(source,local_files_only=True,padding_side='left')
model=AutoModelForCausalLM.from_pretrained(source,local_files_only=True,dtype=torch.float32).eval()
labels=['A','B','C','review']
choices=[tok.encode(c,add_special_tokens=False)[0] for c in 'ABCD']
rows=json.load(open(sys.argv[1],encoding='utf8'))
assert len(rows)==54
pred=[]
prompt='Classify the request. Return one letter only. A: two tickets or two seats. B: one ticket or one seat. C: cancel a reservation. D: other quantities, unknown, or ambiguous. Count people, not dates or times.'
with torch.inference_mode():
 for i in range(0,len(rows),6):
  group=rows[i:i+6]
  texts=[tok.apply_chat_template([dict(role='system',content=prompt),dict(role='user',content=r['q'])],tokenize=False,add_generation_prompt=True) for r in group]
  x=tok(texts,padding=True,return_tensors='pt')
  start=time.monotonic()
  result=model(**x,use_cache=False,logits_to_keep=1).logits[:,-1,choices].argmax(-1).tolist()
  print(i,round(time.monotonic()-start,2),flush=True)
  for r,k in zip(group,result):
   pred.append(dict(key=r['key'],expected=r['expected'],prediction=labels[k]))
print(sum(r['prediction']==r['expected'] for r in pred),len(pred))
json.dump(dict(model=name,revision=revision,rows=pred),open('large36.json','w'),indent=2)
