import subprocess,json,base64,uuid
import sys
if len(sys.argv)!=2:raise SystemExit('Supply your own owner/repo to create a new fixture branch and five commits')
repo=sys.argv[1]
branch='encore-lease-'+uuid.uuid4().hex[:10]
def gh(*args,payload=None):
 r=subprocess.run(['gh','api',*args,*(['--input','-'] if payload else [])],input=json.dumps(payload) if payload else None,capture_output=True,text=True,timeout=50)
 if not r.stdout:raise RuntimeError(r.stderr)
 return json.loads(r.stdout)
base=gh('repos/'+repo+'/commits/main')['sha']
ref='refs/heads/'+branch
assert gh('repos/'+repo+'/git/refs',payload=dict(ref=ref,sha=base))['ref']==ref
query='mutation($input:CreateCommitOnBranchInput!){createCommitOnBranch(input:$input){commit{oid url}}}'
history=[]
def head():return gh('repos/'+repo+'/git/ref/heads/'+branch)['object']['sha']
def write(label,value,expected,file='seat',reject=False):
 before=head()
 body=dict(branch=dict(repositoryNameWithOwner=repo,branchName=branch),expectedHeadOid=expected,message=dict(headline='Encore fixture - '+label),fileChanges=dict(additions=[dict(path='lease-test/'+file+'.txt',contents=base64.b64encode((value+'\n').encode()).decode())]))
 r=gh('graphql',payload=dict(query=query,variables=dict(input=body)))
 after=head()
 err=r.get('errors',[{}])[0].get('message','')
 print(label,err or after,flush=True)
 if reject:assert before==after and expected!=before and ('expected' in err.lower() or 'head' in err.lower())
 else:assert after==r['data']['createCommitOnBranch']['commit']['oid']!=before and not err
 history.append(dict(label=label,expected=expected,before=before,after=after,error=err,file=file,value=value))
 return after
first=write('purchase 1','Ada R1',base)
free=write('cancel 1','free',first)
second=write('purchase 2 with identical fields','Ada R1',free)
write('stale cancellation','free',first,reject=True)
other=write('unrelated edit','new',second,'notes')
write('valid cancellation after unrelated edit','free',second,reject=True)
write('fresh confirmation','free',other)
json.dump(dict(branch=branch,base=base,history=history),open('lease-'+branch+'.json','x'),indent=2)
