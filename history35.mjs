const panel=document.querySelector('#history35')
try{
 const response=await fetch('./hotel35.json')
 if(!response.ok)throw Error()
 const {results,eligible_cancellations}=await response.json()
 const fields=document.querySelector('#fields35')
 const labels=['Booking details','Meal','Customer type','Market segment','Distribution channel','Country','Reported daily rate']
 for(const [i,row] of results.entries())fields.add(new Option(row.fields+' fields · '+(i?'+ ':'')+labels[i],String(i)))
 fields.value='6'
 const number=x=>x.toLocaleString('en-US')
 function draw(){
  const i=Number(fields.value),r=results[i]
  document.querySelector('#count35').textContent=number(r.matched_cancellations)+' of '+number(eligible_cancellations)
  document.querySelector('#days35').textContent=number(r.within_1_day)+' the next day · '+number(r.within_7_days)+' within a week'
  document.querySelector('#match35').textContent='Hotel, arrival, nights, room type and counts of adults, children and babies'+labels.slice(1,i+1).map(x=>', '+x.toLowerCase()).join('')+'.'
 }
 fields.onchange=draw;draw()
}catch{panel.textContent='Could not load hotel totals. Reload or use the published results below.'}
