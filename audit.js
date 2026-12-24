const proof25={"base": "18bbce0eb72232613b6a460e2522d87d2c8046e6", "branch": "encore-fixture-add3ca9e3cc4", "commits": ["35ee684cb153458804f7cc35f30cb0810abbc216", "7b894b16b0c40a90b00272c23d7fab91ad3c6b93", "0aef101b9a4ddb0314d099d27a54bdb946b613c5", "0f4f61ef1b93062a0a96594d67aecd4861493c43", "af90e415ece9d106d760a010091631751afcb928", "9e43616abdbc81918b811e5c05ad8b6904062f9f", "89391dbba1bd95441ff6d6b18808d8a929286dba"]}
const api25='https://api.github.com/repos/UKIbash/encore-screening/'
async function read25(path){
 const r=await fetch(api25+path,{credentials:'omit',signal:AbortSignal.timeout(18000)})
 if(!r.ok)throw Error('GitHub HTTP '+r.status)
 return r.json()
}
const verify25=document.querySelector('#verify25')
verify25.onclick=async()=>{
 const status=document.querySelector('#audit25'),list=document.querySelector('#chain25')
 const check=v=>{if(!v)throw Error('Snapshot mismatch')}
 verify25.disabled=true;status.textContent='Reading GitHub’s public commit history…';list.replaceChildren()
 try{
  const diff=await read25('compare/'+proof25.base+'...'+proof25.branch)
  check(diff.total_commits===7&&diff.commits.length===7)
  let parent=proof25.base
  const blobs=[]
  for(const [i,c] of diff.commits.entries()){
   check(c.parents.length===1&&c.parents[0].sha===parent&&c.sha===proof25.commits[i])
   const mode=i<4?'reused':'permanent'
   const path='encore-fixtures/'+mode+'.json'
   const file=await read25('contents/'+path+'?ref='+c.sha)
   const value=JSON.parse(atob(file.content))
   const expected=[1,3,5].includes(i)?{status:'released'}:{customer:'Ada',ticket:'A1',seats:'B1+B2',status:'held'}
   if(i===4||i===6)expected.booking=i===4?'R1':'R2'
   check(Object.keys(value).length===Object.keys(expected).length&&Object.keys(expected).every(k=>value[k]===expected[k]))
   blobs.push(file.sha)
   const li=document.createElement('li'),a=document.createElement('a')
   a.href='https://github.com/UKIbash/encore-screening/commit/'+c.sha
   a.textContent=c.sha.slice(0,7);li.append(a,' · '+mode+' · '+value.status+' '+(value.booking||'')+' · file '+file.sha.slice(0,7))
   list.append(li);parent=c.sha
  }
  check(blobs[0]===blobs[2]&&blobs[4]!==blobs[6]&&blobs[1]===blobs[3]&&blobs[3]===blobs[5])
  status.textContent='7 of 7 verified · identical contents ended released. With permanent IDs, R2 stayed held.'
 }catch(e){status.textContent='Verification incomplete. '+e.message+'. Open the commit comparison or try again later.'}
 finally{verify25.disabled=false}
}
