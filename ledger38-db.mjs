/** One synthetic request per isolated database. Never read application data. */
export function connect38(id){
 if(!/^[a-f0-9-]{36}$/.test(id))throw Error('Invalid experiment ID')
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open('encore-audit-'+id,1)
  req.onupgradeneeded=()=>{
   req.result.createObjectStore('state')
   req.result.createObjectStore('commits',{keyPath:'attempt'})
  }
  req.onsuccess=()=>resolve(req.result)
  req.onerror=()=>reject(req.error)
 })
}

// The mutation and its journal entry either commit together or both roll back.
// No span, verdict or model claim is used to build this journal.
export function mutate38(db,{kind,attempt,guarded}){
 return new Promise((resolve,reject)=>{
  const tx=db.transaction(['state','commits'],'readwrite')
  const state=tx.objectStore('state')
  const get=state.get('item')
  let outcome
  get.onsuccess=()=>{
   if(kind==='issue'||kind==='replace'){
    const generation=kind==='issue'?'G1':'G2'
    state.put({receipt:'R1',generation,credits:0},'item')
    outcome={generation}
    return
   }
   const row=get.result
   if(!row) { tx.abort();return }
   const {receipt,generation,credits}=row
   const allowed=!guarded||(generation==='G1'&&credits===0)
   if(allowed){
    if(kind==='cancel')state.delete('item')
    else state.put({...row,credits:credits+1},'item')
    tx.objectStore('commits').add({attempt,generation,receipt})
   }
   outcome={generation,rows:Number(allowed)}
  }
  tx.onabort=()=>reject(tx.error||Error('Missing active purchase'))
  tx.oncomplete=()=>resolve(outcome)
 })
}

export function snapshot38(db){
 return new Promise((resolve,reject)=>{
  const tx=db.transaction(['state','commits'],'readonly')
  const a=tx.objectStore('state').get('item')
  const b=tx.objectStore('commits').getAll()
  tx.oncomplete=()=>resolve({commits:b.result,survivor:a.result?.generation??'none',credits:a.result?.credits??0})
  tx.onabort=()=>reject(tx.error)
 })
}
