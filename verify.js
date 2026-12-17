import assert from 'node:assert/strict'
import app from './worker/index.js'
process.env.TEST='1'
const env=await import('./local.js')
const req=(path,body,headers={},method='POST')=>app.fetch(new Request('https://example.test/'+path,{method,headers:{'Content-Type':'application/json',...headers},body:body instanceof Uint8Array?body:JSON.stringify(body)}),env)
const form={email:'tester@example.invalid',pass:crypto.randomUUID(),avatar:2,name:'Mint'}
const r=await req('signup',form)
const cookie=r.headers.get('set-cookie').split(';')[0]
assert.equal((await r.json()).user.name,'Mint')
assert.equal((await (await req('me',{},{cookie})).json()).user.avatar,2)
assert.equal((await req('login',{...form,pass:'incorrect'})).status,400)
const ids=[crypto.randomUUID(),crypto.randomUUID()]
let round
async function call(i,op,data){
 await new Promise(r=>setTimeout(r,140))
 const result=await (await req('room',{room:'ASDF1234',id:ids[i],op,data,round},i?{}:{cookie})).json()
 assert(!result.error,result.error);return result
}
await call(0,'create','Watch Party');await call(1,'join')
const state=await call(1,'sync');round=state.round;assert.equal(state.people[0].name,'Mint')
const size=4194306
const {key}=await call(1,'upload',{size,mime:'video/mp4'})
for(let i=0;i<2;i++){
 const res=await req('part/'+key+'/'+i,new Uint8Array(i?2:4194304).fill(20+i),{'X-Guest':ids[1]},'PUT')
 assert.equal(res.status,200)
}
await call(1,'publish',{key,name:'test.mp4'})
assert.equal((await call(0,'sync')).film.key,key)
const media=await req('film/'+key,undefined,{Range:'bytes=4194302-4194305'},'GET')
assert.equal(media.status,206);assert.deepEqual([...new Uint8Array(await media.arrayBuffer())],[20,20,21,21])
await call(0,'video',{key,time:8,playing:true})
assert.equal((await call(1,'sync')).video.time,8)
await call(1,'video',{key,time:9,playing:false})
assert.equal((await call(0,'sync')).video.playing,false)
await call(0,'cam',false);assert.equal((await call(1,'sync')).people[0].camera,false)
await call(0,'leave');await call(1,'leave')
assert.equal((await req('film/'+key,undefined,{},'GET')).status,404)
await req('logout',{},{cookie})
assert.equal((await (await req('me',{},{cookie})).json()).user,null)
assert.equal((await req('login',form)).status,200)
console.log('Auth, camera state, chunked media, range, two-way control and cleanup passed')
