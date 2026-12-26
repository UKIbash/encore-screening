import {proof} from './audit39.mjs'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const {trials}=JSON.parse(readFileSync(new URL('./sandbox38.json',import.meta.url)))
for (const rows of [trials,trials.slice().reverse()]){
 const r=proof(rows)
 assert.equal(r.subsets.length,32)
 assert.deepEqual(r.minimal.map(m=>m.keys),[['target','prior']])
 assert.deepEqual([r.records.length,r.missing.length,r.pairs.length],[17,2,42])
 assert.deepEqual([[],['target'],['prior'],['target','prior']].map(f=>r.indistinguishable(['status','rows','survivor',...f]).length),[42,18,9,0])
}
const bad=structuredClone(trials)
bad[0].ledger.push(bad[0].ledger[0])
assert.throws(()=>proof(bad),/Duplicate/)
const masked=structuredClone(trials)
for(const s of masked.flatMap(t=>t.spans))if(s.name==='DELETE seat')s.attributes['encore.prior']='obscured'
assert.equal(proof(masked).minimal.length,0)
console.log('32 subsets, 42 pairs, two missing spans, negative controls passed')
