/** Loopback-only service for a dedicated Encore sandbox database. Synthetic seats only. */
import http from 'node:http'
import {randomUUID} from 'node:crypto'
import pg from 'pg'
import {pathToFileURL} from 'node:url'
export async function serve(connectionString,token,port=0){
 if(!token||token.length<32||!connectionString)throw Error('Set ENCORE_DB and a private ENCORE_KEY of at least 32 characters')
 const pool=new pg.Pool({connectionString,max:8,connectionTimeoutMillis:5000})
 await pool.query('CREATE TABLE IF NOT EXISTS encore36 (seat uuid PRIMARY KEY, purchase uuid NOT NULL UNIQUE)')
 const server=http.createServer(async(req,res)=>{
  const send=(code,x={})=>{res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(x))}
  if(req.headers.authorization!=='Bearer '+token)return send(401)
  if(req.headers.origin)return send(403)
  const parts=req.url.match(/^\/seat\/([0-9a-f-]{36})(?:\/([0-9a-f-]{36}))?$/)
  const valid=x=>/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(x)
  if(!parts||!valid(parts[1])||parts[2]&&!valid(parts[2]))return send(400)
  const [,seat,id]=parts
  try{
   if(req.method==='POST'&&!id){
    const r=await pool.query('INSERT INTO encore36 VALUES ($1,$2) ON CONFLICT DO NOTHING RETURNING purchase',[seat,randomUUID()])
    return send(r.rowCount?201:409,r.rows[0])
   }
   if(req.method==='GET'&&!id){
    const r=await pool.query('SELECT purchase FROM encore36 WHERE seat=$1',[seat])
    return send(r.rowCount?200:404,r.rows[0])
   }
   if(req.method==='DELETE'&&id){
    const r=await pool.query('DELETE FROM encore36 WHERE seat=$1 AND purchase=$2',[seat,id])
    return send(200,{rows:r.rowCount})
   }
   return send(405)
  }catch{return send(503)}
 })
 await new Promise((ok,fail)=>server.once('error',fail).listen(port,'127.0.0.1',ok))
 return {url:'http://127.0.0.1:'+server.address().port,close:async()=>{await new Promise(ok=>server.close(ok));await pool.end()}}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const s=await serve(process.env.ENCORE_DB,process.env.ENCORE_KEY,8096)
 console.log('Encore synthetic sandbox listening at '+s.url)
}
