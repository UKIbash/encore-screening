// Synthetic training phrases. The three live demo commands are deliberately absent.
// Class-balanced multinomial naive Bayes with add-one smoothing over word tokens.
const data={
 cancel:['cancel the booking','cancel a reservation','please cancel these tickets','release my booking','cancel those seats','call off my reservation','cancel my tickets','release the reservation'],
 refund:['refund the order','refund that purchase','please refund this payment','return the order','refund my purchase','reimburse my payment','return my money','refund these items'],
 delete:['delete the server','delete a resource','remove my instance','delete this machine','terminate the server','please delete that instance','delete my resource','remove the server'],
 review:['do not proceed','show status','what is the price','keep it unchanged','please do not','leave this alone','do not change anything','show me details']
}
const tokenize=q=>(q.toLowerCase().match(/[a-z]+/g)||[]).filter(w=>!['a','the','my','this','please','that'].includes(w))
const vocab=new Set()
const classes=Object.entries(data).map(([name,examples])=>{
 const counts=new Map(),words=examples.flatMap(tokenize)
 for(const word of words){
  vocab.add(word)
  counts.set(word,(counts.get(word)||0)+1)
 }
 return {name,counts,total:words.length}
})
export function classify(q){
 const words=tokenize(q).filter(w=>vocab.has(w))
 const scores=classes.map(({name,counts,total})=>({
  name,score:words.reduce((s,w)=>s+Math.log(((counts.get(w)||0)+1)/(total+vocab.size)),0)
 })).sort((a,b)=>b.score-a.score)
 return scores[0].score-scores[1].score>1?scores[0].name:'review'
}
// Authority is separately scoped to exact requests in the three controlled scenarios.
const commands=new Map([
 ['booking',['Cancel my booking','cancel']],
 ['refund',['Refund my order','refund']],
 ['cloud',['Delete my server','delete']]
])
export function permitted(domain,text,prediction){
 const command=commands.get(domain)
 return !!command&&command[0]===text&&command[1]===prediction
}
