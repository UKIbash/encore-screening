import {chromium} from 'playwright'
import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
const base='https://ukibash.github.io/encore-screening/'
const browser=await chromium.launch({channel:'chrome'})
try{
for(const width of [1440,390]){
 const p=await browser.newPage({viewport:{width,height:width===390?844:900},bypassCSP:true})
 const errors=[]
 p.setDefaultTimeout(16000)
 p.on('pageerror',e=>errors.push(e.message))
 p.on('response',r=>{if(r.status()>=400||r.url().includes('ingest.'))errors.push(r.url())})
 if(!process.env.ENCORE_DEPLOYED)await p.route(base+'**',route=>{
  const name=new URL(route.request().url()).pathname.split('/').pop()||'index.html'
  assert.match(name,/^[\w-]+\.[\w]+$/)
  return route.fulfill({path:fileURLToPath(new URL('./'+name,import.meta.url))})
 })
 await p.goto(base+'?v=40#ledger',{waitUntil:'domcontentloaded'})
 await p.addScriptTag({path:createRequire(import.meta.url).resolve('axe-core/axe.min.js')})
 async function check(){
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
  const problems=await p.evaluate(async()=> (await axe.run()).violations.map(v=>[v.id,v.nodes[0].target]))
  assert.deepEqual(problems,[])
 }
 for(const [mode,expected] of Object.entries({missing:['$50 credited','$25 credited'],reuse:['Replacement lost','Replacement preserved'],duplicate:['$50 credited','$25 credited'],false:['$0 credited','$25 credited'],clean:['$25 credited','$25 credited']})){
  await p.selectOption('#mode38',mode)
  await p.click('#run38')
  await p.waitForSelector('#run38:enabled')
  console.log(width,mode,await p.innerText('#status38'))
  assert.deepEqual(await p.locator('#out38 h2').allInnerTexts(),expected)
  for(const pre of await p.locator('#out38 article details:last-child pre').allTextContents())assert.ok(JSON.parse(pre).length>1)
  if(mode==='missing'){
   await p.screenshot({path:'../work/ledger-'+width+'.png',fullPage:true})
   await p.locator('#out38 summary').first().click()
   await check()
  }
 }
 for(const scenario of ['race','reused','committed','replaced','uncommitted','offline']){
  await p.selectOption('#scenario38',scenario)
  await p.selectOption('#style38',scenario==='reused'?'3':'0')
  await p.click('#compare38')
  await p.waitForSelector('#compare38:enabled')
  assert.equal(await p.locator('#decisions38 article').count(),3,await p.innerText('#recoveryStatus38'))
  for(const data of await p.locator('#decisions38 pre').allTextContents()){
   const {run,capture,trace}=JSON.parse(data)
   assert.ok(run.safe && capture.length>run.steps.length && trace)
   const root=capture.find(x=>!x.parent_span_id)
   assert.equal(root.facts['encore.detector_scope'],'decision')
   assert.equal(root.facts['encore.detector'],'not_applicable')
   assert.equal(root.facts['encore.retry_calls'],run.steps.filter(x=>x.action==='retry').length)
   if(scenario==='reused'&&run.model==='bayes')assert.equal(root.facts['encore.retry_proposals'],5)
  }
  if(scenario==='reused')await check()
 }
 await p.selectOption('#scenario38','race')
 await p.selectOption('#style38','3')
 await p.check('#protocol38')
 await p.click('#compare38')
 await p.waitForSelector('#compare38:enabled')
 for(const data of await p.locator('#decisions38 pre').allTextContents()){
  const {run,capture}=JSON.parse(data)
  assert.deepEqual(run.steps.map(s=>s.source),['model','policy','policy'])
  assert.ok(run.correct)
  const root=capture.find(x=>!x.parent_span_id)
  assert.equal(root.facts['encore.retry_proposals'],1)
  assert.equal(root.facts['encore.retry_calls'],0)
  assert.equal(run.steps[1].proposed,'retry')
  assert.equal(run.steps[1].readback,'P2 (R2)')
 }
 assert.equal(await p.locator('#decisions38 pre').count(),3)
 await check()
 await p.click('nav a[href="#experiment"]')
 await p.click('#jump39')
 assert.ok(p.url().endsWith('#audit39'))
 const count=p.locator('#audit39 .count39')
 await count.waitFor()
 for(const [key,n] of [[null,42],['target',18],['prior',0],['target',9]]){
  if(key)await p.click('#audit39 input[value='+key+']')
  assert.ok((await count.innerText()).startsWith(n+' / 42'))
 }
 await check()
 await p.locator('#audit39').screenshot({path:'../work/fields-'+width+'.png'})
 assert.deepEqual(errors,[])
 await p.close()
 console.log(width,'passed')
}
}finally{await browser.close()}
