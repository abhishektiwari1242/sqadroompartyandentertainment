import assert from 'node:assert/strict'
import app from './worker/index.js'
process.env.TEST='1'
const env=await import('./local.js')
const people=Array.from({length:5},()=>crypto.randomUUID())
async function call(i,op,data){
 const res=await app.fetch(new Request('https://test/room',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id:people[i],room:'ABCD1234',op,data})}),env)
 return res.json()
}
const session=i=>({sid:'abcd'+i,muted:false,camera:true,pub:'test'})
for(let i=0;i<5;i++)assert.ok((await call(i,i?'join':'create')).ok)
for(let i=0;i<2;i++)assert.ok((await call(i,'callState',session(i))).ok)
const room=await call(0,'sync')
const to=room.people[1].key
assert.ok((await call(0,'signal',{to,msg:{source:'abcd0',target:'abcd1',retry:true}})).ok)
assert.equal((await call(1,'sync')).signals.length,1)
assert.equal((await call(2,'sync')).signals.length,0)
await call(0,'packet',{sid:'abcd0',to,seq:1,blob:'sample'})
assert.equal((await call(1,'packet',{sid:'abcd1',to:room.me,seq:1,blob:'sample'})).packets.length,1)
for(let i=2;i<4;i++)assert.ok((await call(i,'callState',session(i))).ok)
assert.equal((await call(4,'callState',session(4))).error,'Call full')
assert.ok((await call(0,'hang',session(0))).ok)
assert.ok((await call(4,'callState',session(4))).ok)
for(const path of ['/manifest.webmanifest','/icon192.png','/icon512.png','/sw.js','/']){
 const res=await app.fetch(new Request('https://test'+path),env)
 assert.equal(res.status,200)
 if(path==='/sw.js')new Function(await res.text())
 if(path==='/')new Function((await res.text()).split('<script>')[1].split('</script>')[0])
}
console.log('Call capacity, signaling, backup packets, hang-up, install resources passed')
