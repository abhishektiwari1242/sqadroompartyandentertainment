import assert from 'node:assert/strict'
import app from './worker/index.js'
process.env.TEST='1'
const {DB}=await import('./local.js')
let round
const ids=[crypto.randomUUID(),crypto.randomUUID(),crypto.randomUUID()]
async function call(i,op,data){
 await new Promise(r=>setTimeout(r,130))
 return (await app.fetch(new Request('https://test/room',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id:ids[i],op,data,room:'TEST1234',round})}),{DB})).json()
}
assert.ok((await call(0,'create','Tic Tac Toe')).ok)
assert.ok((await call(1,'join')).ok)
round=(await call(0,'sync')).round
assert.ok((await call(1,'lock')).error)
assert.ok((await call(0,'lock')).ok)
assert.ok((await call(2,'join')).error)
for(const [i,n] of [0,3,1,4,2].entries())assert.ok((await call(i%2,'play',n)).ok)
assert.equal((await call(1,'sync')).win,'X wins!')
assert.ok((await call(0,'leave')).ok)
assert.ok((await call(1,'mode','Quick Quiz')).ok)
console.log('Room, lock, win, host transfer passed')
