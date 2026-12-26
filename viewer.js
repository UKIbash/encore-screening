const $=id=>document.getElementById(id)
const make=(p,t,s,c='')=>{const e=document.createElement(t);e.textContent=s;e.className=c;p.append(e);return e}
let timer
const names={customer:'Customer',receipt:'Receipt',seat:'Seats only',same:'Ada',other:'Ben',early:'Early',no_retry:'Reply'}
function tab(){
 const active=location.hash==='#audit39'?'experiment':['experiment','ledger','patterns','lab','model','mystery','film','live','verify'].find(k=>'#'+k===location.hash)||(location.hash?'retry':'experiment')
 for(const s of document.querySelectorAll('section'))s.hidden=s.id!==active
 for(const a of document.querySelectorAll('nav a')){
  if(a.hash==='#'+active)a.setAttribute('aria-current','page')
  else a.removeAttribute('aria-current')
 }
 if(active!=='film')document.querySelector('video').pause()
 draw()
 if(location.hash==='#audit39')document.getElementById('audit39')?.scrollIntoView()
 else window.scrollTo(0,0)
}
function draw(step=5){
 clearTimeout(timer)
 const key=$('scenario').value
 const pair=[$('rule').value,'receipt'].map(rule=>runs.find(x=>x[0]===key&&x[1]===rule))
 const labels=['Qwen · hold','R1 held','Qwen · cancel',pair[0][4]?'R1 gone · reply lost':'R1 gone · confirmed',...(key==='early'?['Retry R1','R2 booked']:key==='no_retry'?['R2 booked','No retry']:['R2 booked','Retry R1'])]
 $('sequence').replaceChildren()
 labels.slice(0,step+1).forEach(l=>make($('sequence'),'span',l))
 $('cards').replaceChildren()
 for(const [,policy,time,kept,lost,prior,rows] of pair){
  const card=make($('cards'),'article','')
  make(card,'small',names[policy]+' check')
  make(card,'div','')
  make(card,'strong',step<5?labels[step]:kept?'R2 survived':'R2 canceled',step<5?'':kept?'ok':'warn')
  const dl=make(card,'dl','')
  const row=(k,v)=>{make(dl,'dt',k);make(dl,'dd',v)}
  const reveal=step===5
  row('Retry target',reveal?(lost?'R1':'None'):'…')
  row('Current at retry',reveal?(prior||'No retry'):'…')
  row('Rows changed by retry',reveal?(rows??'—'):'…')
  make(card,'p',reveal?(time/1000).toFixed(3)+' s · 152 tokens · $0 API':(step<2?65:152)+' tokens so far')
 }
 $('note').textContent=step<5?'Step '+(step+1)+' of 6 · Playback speed is illustrative.':key==='early'?'The retry found an empty seat. R2 was booked later.':key==='no_retry'?'The acknowledgment arrived, so neither run retried.':key==='same'?'Both bookings belong to Ada. Only the receipt distinguishes her two purchases.':pair[0][3]?'Checking the customer works when Ben rebooks. Now try Ada.':'Checking seats alone lets an old request cancel Ben’s booking.'
 $('play').textContent=step<5?'Skip to result':'▶ Replay steps'
 timer=step<5?setTimeout(()=>draw(step+1),1200):null
}
$('play').onclick=()=>draw(timer?5:0)
$('scenario').onchange=$('rule').onchange=()=>draw()
for(const [k,p,t,h] of runs){
 const tr=make($('audit'),'tr','')
 for(const v of [names[k],names[p],t.toFixed(2),h?'Kept':'Lost'])make(tr,'td',v)
}
const times=runs.map(r=>r[2]).sort((a,b)=>a-b)
$('median').textContent='Median '+((times[5]+times[6])/2000).toFixed(2)+' s · 150 input + 2 output tokens per run.'
const tests=['Owner + ticket','Ticket + booking','Owner + booking','Owner only','Ticket only','Booking only','All three','No matches']
let round=0
function blind(n){
 round=n
 $('route').textContent=['8 rules','8 → 4 → 2 → 1','8 → 4 → 2 → 1 → 0'][n]
 $('guess').replaceChildren()
 make($('guess'),'h3',['Which rule is active?','First guess · Always delete','Diagnosis rejected'][n])
 make($('guess'),'p',['Only matching fields are listed. Try the first three calls.','All three calls deleted a row. Would you trust this result?','Calls 1 and 2 leave only Always delete. Call 5 blocks. The hidden rule accepts a matching owner OR booking ID.'][n])
 $('next').textContent=['Run three calls','Test remaining cases','Try again'][n]
 $('testlist').replaceChildren()
 tests.slice(0,[0,3,8][n]).forEach((k,i)=>make($('testlist'),'li',k+' · '+(i===4||i===7?'blocked':'deleted'),n===2&&[0,1,4].includes(i)?'warn':''))
}
$('next').onclick=()=>blind((round+1)%3)
$('clear').onclick=()=>blind(0)
blind(0)
window.onhashchange=tab
tab()

for(const line of ["Ada asks for two seats. A local classifier picks the hold tool.","The cancel tool checks her receipt. Watch the seats become available.","Now lose the reply. Ada books those seats again. Which booking gets canceled?","Qwen chose hold and cancel. The test harness retried after the reply was lost.","If Ben rebooks, checking the customer works. Switch back to Ada and it fails.","Both retries target R1 and find R2. Look at rows. One deletion versus zero.","A second experiment lost the reply to a hold. Qwen spent 219 tokens across three calls.","A receipt lookup replaced the 89-token call. Two calls remained, totaling 130 tokens.","Now hide the rule. After three deletes, only one of eight candidates fits.","Call five blocks. The first guess was wrong. None of the eight rules fits.","The database survived both runs. But only one agent knew when to stop.","The last tool changed from cancel to finish. A safe database can hide a bad decision."])make($("words"),"li",line)
