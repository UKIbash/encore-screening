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
  await p.goto(root+'?v=37#experiment',{waitUntil:'domcontentloaded'})
  await p.locator('#experiment a[href="case44.html"]').click()
  await p.waitForSelector('#key:enabled')
  await p.addScriptTag({path:createRequire(import.meta.url).resolve('axe-core/axe.min.js')})
  const check=async()=>{
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
   assert.deepEqual(await p.evaluate(async()=> (await axe.run()).violations.map(v=>[v.id,v.nodes[0].target])),[])
  }
  await check()
  for(const i of [1,0]){
   await p.locator('button').nth(i).click()
   assert.equal(await p.locator('#full').getAttribute('href'),i?'cancel-after.jpg':'cancel-before.jpg')
   await p.waitForFunction(()=>document.getElementById('shot').naturalWidth>0)
  }
  await p.click('summary')
  assert.equal(await p.locator('tbody tr').count(),6)
  for(const [index,n] of [18,2,2,2,1,0].entries()){
   await p.selectOption('#key',{index})
   assert.equal(await p.locator('#tiles .lost').count(),n)
   assert.equal(await p.locator('#tiles span').count(),18)
   assert.ok((await p.locator('#outcome').innerText()).startsWith(n+' of 18'))
   assert.match(await p.locator('#valid').innerText(),/18 of 18/)
  }
  await check()
  await p.route(root+'olist44.json',r=>r.fulfill({json:{pairs:18,shadow:[]}}))
  await p.reload()
  await p.waitForFunction(()=>document.querySelector('#outcome').textContent.includes('unavailable'))
  assert.equal(await p.locator('#key').isDisabled(),true)
  assert.deepEqual(errors,[])
  console.log(width,'article, screenshots, six controls, Axe, overflow and missing evidence passed')
  await p.close()
 }
}finally{await browser.close()}
