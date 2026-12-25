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
 verify25.disabled=true;status.textContent='Checking files at seven pinned commits…';list.replaceChildren()
 try{
  const contents=[]
  for(const [i,id] of proof25.commits.entries()){
   const mode=i<4?'reused':'permanent'
   const url='https://raw.githubusercontent.com/UKIbash/encore-screening/'+id+'/encore-fixtures/'+mode+'.json'
   const file=await fetch(url,{credentials:'omit',signal:AbortSignal.timeout(12000)})
   if(!file.ok)throw Error('File HTTP '+file.status)
   const raw=await file.text()
   const value=JSON.parse(raw)
   contents.push(raw)
   const expected=[1,3,5].includes(i)?{status:'released'}:{customer:'Ada',ticket:'A1',seats:'B1+B2',status:'held'}
   if(i===4||i===6)expected.booking=i===4?'R1':'R2'
   check(Object.keys(value).length===Object.keys(expected).length&&Object.keys(expected).every(k=>value[k]===expected[k]))
   const li=document.createElement('li'),a=document.createElement('a')
   a.href=url
   a.textContent=id.slice(0,7);li.append(a,' · '+mode+' · '+value.status+' '+(value.booking||''))
   list.append(li)
  }
  check(contents[0]===contents[2]&&contents[4]!==contents[6]&&contents[1]===contents[3]&&contents[3]===contents[5])
  status.textContent='7 of 7 files verified · identical contents ended released. With permanent IDs, R2 stayed held.'
 }catch(e){status.textContent='Verification incomplete. '+e.message+'. Open the commit comparison or try again later.'}
 finally{verify25.disabled=false}
}

const parent33=document.querySelector('#parent33')
parent33.onclick=async()=>{
 const msg=document.querySelector('#history33')
 parent33.disabled=true
 msg.textContent='Checking commit parents…'
 try{
  const diff=await read25('compare/'+proof25.base+'...'+proof25.branch)
  if(diff.total_commits!==7||diff.commits.length!==7||!diff.commits.every((c,i)=>c.parents.length===1&&c.parents[0].sha===(i?proof25.commits[i-1]:proof25.base)&&c.sha===proof25.commits[i]))throw Error('History mismatch')
  msg.textContent='All seven commits link to the expected parent.'
 }catch(e){msg.textContent='Parent history unconfirmed. '+e.message+'. Use Inspect seven commits for a manual check.'}
 finally{parent33.disabled=false}
}
