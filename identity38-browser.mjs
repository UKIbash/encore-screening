import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright'

// Run with Playwright and Chrome installed. Set ENCORE_DEPLOYED=1 to test GitHub Pages.
const base='https://ukibash.github.io/encore-screening/'
const browser=await chromium.launch({channel:'chrome'})
try{
 for(const width of [1440,390]){
  const ctx=await browser.newContext({viewport:{width,height:width===390?844:900}})
  if(!process.env.ENCORE_DEPLOYED)await ctx.route(base+'**',route=>{
   const file=new URL(route.request().url()).pathname.split('/').pop()||'index.html'
   assert.match(file,/^[a-zA-Z0-9_-]+\.[a-zA-Z0-9]+$/)
   return route.fulfill({path:fileURLToPath(new URL('./'+file,import.meta.url))})
  })
  // Exercise the copy control without touching the host clipboard.
  await ctx.addInitScript(()=>{
   Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copiedReceipt=text}}})
  })
  const errors=[]
  ctx.on('page',page=>page.on('pageerror',e=>errors.push(e.message)))
  ctx.setDefaultTimeout(15000)
  const page=await ctx.newPage()
  const begin=async(p,button)=>{
   await p.selectOption('#session37','open')
   await p.click(button)
   await p.waitForSelector('#run25:enabled')
   const id=await p.textContent('#receipt37 code')
   assert.match(id,/^H-[0-9A-F-]{36}$/)
   return id
  }
  const submit=async(p,button,query)=>{
   if(query)await p.fill('#request25',query)
   await p.click(button)
   await p.waitForSelector('#run25:enabled')
   return p.innerText('#result25')
  }
  const url=base+'?v=38#live'
  await page.goto(url,{waitUntil:'domcontentloaded'})
  const first=await begin(page,'#pair37')
  const old='Cancel '+first
  assert.match(await submit(page,'#cancel37'),/released/)
  assert.equal(await page.inputValue('#request25'),old)
  const second=await begin(page,'#single37')
  assert.notEqual(second,first)
  assert.match(await submit(page,'#retry37'),/Receipt mismatch/)
  assert.equal(await page.textContent('#receipt37 code'),second)
  await page.reload({waitUntil:'domcontentloaded'})
  const third=await begin(page,'#single37')
  assert(![first,second].includes(third))
  assert.match(await submit(page,'#retry37'),/Receipt mismatch/)
  assert.equal(await page.inputValue('#request25'),old)
  for(const q of ['Cancel '+second,'Cancel H1','Cancel '+third.slice(0,10),'Do not cancel '+third]){
   await submit(page,'#run25',q)
   assert.equal(await page.textContent('#receipt37 code'),third)
  }
  const tab=await ctx.newPage()
  await tab.goto(url,{waitUntil:'domcontentloaded'})
  const fourth=await begin(tab,'#single37')
  assert(![first,second,third].includes(fourth))
  assert.match(await submit(tab,'#run25','Cancel '+third),/Receipt mismatch/)
  assert.equal(await tab.textContent('#receipt37 code'),fourth)
  await tab.click('#receipt37 summary')
  await tab.click('#copy37')
  assert.equal(await tab.evaluate(()=>window.copiedReceipt),fourth)
  assert(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  assert.match(await submit(tab,'#run25','Cancel '+fourth),/released/)
  await tab.close()
  assert.match(await submit(page,'#cancel37'),/released/)
  assert.deepEqual(errors,[])
  await ctx.close()
  console.log(width,'hold desk passed rebooking, reload, cross-tab, invalid and valid cancellations.')
 }
}finally{await browser.close()}
