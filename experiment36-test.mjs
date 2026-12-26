import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
const dir=fileURLToPath(new URL('.',import.meta.url))
const require=createRequire(process.env.PLAYWRIGHT_ROOT?process.env.PLAYWRIGHT_ROOT+'/package.json':import.meta.url)
const {chromium}=require('playwright')
const base='https://ukibash.github.io/encore-screening/'
const browser=await chromium.launch({headless:true,channel:'chrome'})
try{
 for(const width of [390,1440]){
 const p=await browser.newPage({viewport:{width,height:width===390?844:900}})
 const errors=[],posts=[]
 p.on('pageerror',err=>errors.push(err.message))
 p.on('request',request=>{if(request.method()==='POST')posts.push(request.url())})
 if(!process.env.HOSTED)await p.route(base+'**',route=>route.fulfill({path:dir+(new URL(route.request().url()).pathname.split('/').pop()||'index.html')}))
 await p.goto(base+'?v=36#experiment')
 await p.waitForSelector('#run36',{timeout:9000}).catch(e=>{throw Error(e+' '+errors.join(','))})
 for(const [domain,id] of Object.entries({booking:'R',refund:'O',cloud:'V'})){
  await p.selectOption('#domain36',domain)
  assert.equal(await p.isChecked('#share36'),false)
  await p.click('#run36')
  await p.waitForSelector('#experiment:is([data-status="done"],[data-status="error"])')
  const verdict=await p.innerText('#verdict36')
  console.log(width,domain,verdict,errors)
  assert.match(verdict,/Verified/)
  assert.ok(verdict.includes(id+'2'))
  const traces=new Set()
  for(const [which,n] of [['before',1],['after',0]]){
   const card=p.locator('[data-run="'+which+'"]')
   assert.equal(await card.getAttribute('data-rows'),String(n))
   assert.deepEqual(await card.locator('dd').allTextContents(),[id+'1',id+'2',String(n)])
   await card.locator('summary').click()
   const text=await card.locator('.trace36').innerText()
   assert.match(text,/Local only/)
   traces.add(text.match(/Trace +([a-f0-9]{32})/)[1])
   assert.match(text,/Retry span +[a-f0-9]{16}/)
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  }
  assert.equal(traces.size,2)
 }
 assert.deepEqual(posts,[])
 assert.deepEqual(errors,[])
 await p.close()
 }
}finally{await browser.close()}
