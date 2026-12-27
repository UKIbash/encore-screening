import {readFileSync} from 'node:fs'
import {chromium} from 'playwright'
import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
const root='https://ukibash.github.io/encore-screening/'
const browser=await chromium.launch({channel:'chrome'})
try{
 for(const width of [1440,390,320]){
  const p=await browser.newPage({viewport:{width,height:850},bypassCSP:true})
  p.setDefaultTimeout(30000)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.stack))
  p.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
  if(!process.env.ENCORE_DEPLOYED)await p.route(root+'**',route=>{
   const name=new URL(route.request().url()).pathname.split('/').pop()||'index.html'
   assert.match(name,/^[\w-]+\.[\w]+$/)
   return route.fulfill({path:name})
  })
  await p.goto(root+'?v=41#experiment',{waitUntil:'domcontentloaded'})
  await p.locator('#experiment a[href="traces.html"]').click()
  await p.waitForSelector('#pair article')
  await p.addScriptTag({path:createRequire(import.meta.url).resolve('axe-core/axe.min.js')})
  let n=0
  for(const [id,titles] of Object.entries({decisions:['5 retries · 0 rows changed','0 retries · 0 rows changed'],receipt:['Replacement deleted','Replacement preserved'],crash:['$50 credited','$25 credited']})){
   await p.click('nav a[href="#'+id+'"]')
   await p.waitForSelector('nav a[aria-current][href="#'+id+'"]')
   assert.deepEqual(await p.locator('h2').allTextContents(),titles)
   const line=async name=>await p.locator('#compare tbody tr').filter({has:p.getByRole('rowheader',{name,exact:true})}).locator('td').allInnerTexts()
   if(id==='decisions'){
    assert.deepEqual(await line('Decision 2'),['retry','finish'])
    assert.deepEqual(await line('Retry calls'),['5','0'])
   }else{
    assert.deepEqual(await line('Retry rows'),['1','0'])
    assert.deepEqual(await line(id==='receipt'?'Survivor':'Balance'),id==='receipt'?['none','G2']:['$50','$25'])
   }
   for(const btn of await p.locator('#compare button').all()){
    await btn.click()
    const target=await btn.getAttribute('aria-controls')
    assert.equal(await p.locator('#'+target+'[open] > summary:focus').count(),1)
   }
   n+=await p.locator('.root,.child').count()
   for(const a of await p.locator('article').all()){
    await a.locator('.root summary').click()
    await a.locator('.child summary').last().click()
    assert.match(await a.locator('.child pre').last().textContent(),/"parent": "[a-f0-9]{16}"/)
   }
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
   assert.deepEqual(await p.evaluate(async()=> (await axe.run()).violations.map(v=>[v.id,v.nodes[0].target])),[])
  }
  assert.equal(n,46)
  if(width===390){
   const corrupt=JSON.parse(readFileSync('evidence38.json','utf8'))
   corrupt.trees[0].status='fake'
   await p.route(root+'evidence38.json',route=>route.fulfill({json:corrupt}))
   await p.reload()
   await p.waitForFunction(()=>document.getElementById('note').textContent.includes('Comparison disabled'))
   assert.equal(await p.locator('#pair article').count(),0)
  }
  assert.deepEqual(errors,[])
  console.log(width,'six saved trees, 46 spans, three paired results, Axe and overflow passed')
  await p.close()
 }
} finally {await browser.close()}
