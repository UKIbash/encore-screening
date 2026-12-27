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
  await p.goto(root+'?v=43#experiment',{waitUntil:'domcontentloaded'})
  await p.locator('#experiment a[href="qwen43.html"]').click()
  await p.waitForSelector('article')
  assert.equal(await p.locator('main > details code').count(),24)
  assert.match(await p.locator('main').innerText(),/48 of 48/)
  await p.addScriptTag({path:createRequire(import.meta.url).resolve('axe-core/axe.min.js')})
  for(const i of [0,1,0]){
   await p.locator('button').nth(i).click()
   assert.deepEqual(await p.locator('article strong').allTextContents(),['R2 deleted',i?'R2 deleted':'R2 survived'])
   while(await p.locator('details:not([open])').count())await p.locator('details:not([open]) summary').first().click()
   assert.match(await p.locator('article').last().innerText(),i?/43f8fc4c/:/7fcb166d/)
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
   assert.deepEqual(await p.evaluate(async()=> (await axe.run()).violations.map(v=>[v.id,v.nodes[0].target])),[])
  }
  assert.deepEqual(errors,[])
  await p.route(root+'autonomous42.json',r=>r.fulfill({json:{}}))
  await p.reload()
  await p.waitForFunction(()=>document.querySelector('#answer').textContent.includes('Could not verify'))
  assert.equal(await p.locator('article').count(),0)
  console.log(width,'SQL and reply controls, error, Axe and overflow passed')
  await p.close()
 }
} finally {await browser.close()}
