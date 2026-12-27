// Offline comparison. The dashboard observations are transcribed, not a signed attestation.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const read = name => JSON.parse(readFileSync(new URL(name, import.meta.url),'utf8'))
const {trees} = read('evidence38.json')
const {checked_utc,traces} = read('hosted45.json')
function compare(observed){
  assert.equal(observed.length,6)
  assert.equal(new Set(observed.map(t=>t.trace_id)).size,6)
  assert.equal(trees.length,46)
  for(const {trace_id,root,children} of observed){
    const rows = trees.filter(s=>s.trace_id===trace_id)
    assert.deepEqual(rows.filter(s=>!s.parent_span_id).map(s=>s.span_id),[root])
    assert.deepEqual(rows.filter(s=>s.parent_span_id===root).map(s=>s.span_id).sort(),[...children].sort())
    assert.equal(rows.length,children.length+1)
  }
}
compare(traces)
for(const [i,t] of traces.entries()){
  for(const change of [{root:t.children[0]},{children:t.children.slice(1)},{trace_id:traces[(i+1)%6].trace_id}]){
    const copy=structuredClone(traces)
    Object.assign(copy[i],change)
    assert.throws(()=>compare(copy),assert.AssertionError)
  }
}
console.log(checked_utc,'dashboard observations match 6 traces, 6 roots, 40 children. Rejected 18 altered comparisons.')
