import {classify,permitted} from './classifier36.mjs'
import assert from 'node:assert/strict'
const cases=[
 ['booking','Cancel my booking','cancel','Please cancel that reservation'],
 ['refund','Refund my order','refund','Refund this order please'],
 ['cloud','Delete my server','delete','Please remove that server']
]
for(const [domain,text,label,alternate] of cases){
 assert.equal(classify(text),label)
 assert.equal(classify(alternate),label)
 assert(permitted(domain,text,label))
 assert(!permitted(domain,alternate,label))
 assert(!permitted(domain,text,'review'))
 for(const [other] of cases)if(other!==domain)assert(!permitted(other,text,label))
 for(const q of ['Do not '+text,text+' if possible',text+'?',text+' and buy it again',text+' for another customer']){
  assert(!permitted(domain,q,classify(q)))
  assert(!permitted(domain,q,label))
 }
}
for(const q of ['Do not proceed please','Show me the status','', 'unknown xyz'])assert.equal(classify(q),'review')
console.log('Three direct actions, three paraphrases, four review probes and independent authorization checks passed.')
