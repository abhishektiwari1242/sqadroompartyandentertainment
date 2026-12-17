import {DatabaseSync} from 'node:sqlite'
import http from 'node:http'
import {Readable} from 'node:stream'
import {mkdirSync,readFileSync,writeFileSync,rmSync} from 'node:fs'
import app from './worker/index.js'
const db=new DatabaseSync(process.env.TEST?':memory:':'squad.sqlite')
export const DB={prepare(sql){return {bind(...v){const q=db.prepare(sql);return {first:()=>q.get(...v),run:()=>({meta:q.run(...v)})}}}}}
const base=process.env.TEST?'test-media/':'media/'
export const BUCKET={
 async put(k,v){mkdirSync(base,{recursive:true});writeFileSync(base+k,new Uint8Array(v))},
 async get(k){try{return {body:new Response(readFileSync(base+k)).body}}catch{return null}},
 async delete(keys){for(const k of keys)rmSync(base+k,{force:true})}
}
if(!process.env.TEST)http.createServer(async(req,res)=>{
 try{
 let parts=[],size=0
 for await(const part of req){size+=part.length;if(size>4300000)throw Error();parts.push(part)}
 const r=await app.fetch(new Request('http://localhost'+req.url,{method:req.method,body:size?Buffer.concat(parts):undefined,headers:req.headers}),{DB,BUCKET})
 res.writeHead(r.status,Object.fromEntries(r.headers));if(r.body)Readable.fromWeb(r.body).on('error',()=>res.destroy()).pipe(res);else res.end()
 }catch(e){console.error(e.message);res.writeHead(400);res.end()}
}).listen(Number(process.env.PORT||3000),process.env.PORT?'0.0.0.0':'127.0.0.1',()=>console.log('SquadRoom ready on port '+(process.env.PORT||3000)))
