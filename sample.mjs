import {chromium} from 'playwright'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const rows=JSON.parse(fs.readFileSync(process.argv[2]))
assert.equal(rows.length,24)
const b=await chromium.launch({channel:'chrome'})
try{
 const p=await b.newPage()
 await p.goto('https://ukibash.github.io/encore-screening/?v=34#live')
 await p.selectOption('#engine25','qwen')
 await p.selectOption('#prompt25','updated')
 for(const row of rows){
  assert.equal(await p.isChecked('#share31'),false)
  await p.fill('#request25',row.q)
  await p.click('#run25')
  await p.waitForSelector('#run25:enabled',{timeout:500000})
  const log=await p.innerText('#log25')
  const tool=log.split('→ ')[1]?.split(' ·')[0]
  assert(tool)
  console.log(row.key,row.expected,({hold_pair:'A',hold_single:'B',cancel:'C'})[tool],await p.innerText('#result25'))
 }
}finally{await b.close()}
