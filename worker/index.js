const secH={'X-Frame-Options':'DENY','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Permissions-Policy':'camera=(self), microphone=(self), display-capture=(self), fullscreen=(self)'}
const json=(v,status=200)=>Response.json(v,{status,headers:{'Cache-Control':'no-store',...secH}})
const fail=(m,s=400)=>json({error:m},s)
const rlMap=new Map()
function rateOk(req,bucket,limit,winMs){
 const ip=req.headers.get('CF-Connecting-IP')||req.headers.get('X-Forwarded-For')?.split(',')[0]?.trim()||'local'
 const k=bucket+':'+ip,now=Date.now()
 let e=rlMap.get(k)
 if(!e||now>e.exp){e={n:1,exp:now+winMs};rlMap.set(k,e);if(rlMap.size>2000){for(const [kk,vv] of rlMap)if(now>vv.exp)rlMap.delete(kk)}return true}
 if(++e.n>limit)return false
 return true
}
const modes=['Lounge','Tic Tac Toe','Quick Quiz','Truth or Dare','Soundboard','Watch Party','Draw & Guess','Live Stage']
const lines=['012','345','678','036','147','258','048','246']
const questions=[
 ['Which planet has the shortest day?','Mars','Jupiter','Venus',1],
 ['What does CPU stand for?','Core Processing Unit','Central Program Utility','Central Processing Unit',2],
 ['Which is the largest ocean?','Pacific','Indian','Atlantic',0],
 ['How many bits make a byte?','4','8','16',1],
 ['Which animal has three hearts?','Dolphin','Shark','Octopus',2],
 ['What is 2 to the power of 5?','32','10','25',0],
 ['Which is a prime number?','21','29','33',1],
 ['Which instrument has 88 keys in its standard form?','Piano','Flute','Sitar',0]]
const prompts=[['Which song would you secretly sing at karaoke?','Describe your funniest class moment.','What superpower would you choose?','Which friend would survive longest on Mars?','What was your first gaming username?','Which fictional place would you live in?'],['Narrate your day like a cricket commentator.','Draw a cat with your eyes closed.','Invent a handshake for the group.','Speak like a robot for one round.','Hum a song for the others to guess.','Give a 15-second speech about potatoes.']]
function reset(s,mode){Object.assign(s,{mode,board:Array(9).fill(''),turn:0,win:'',q:0,answers:{},scores:{},prompt:'',strokes:[],film:null,video:null,queue:[],poll:null,seats:Array(6).fill(null),seatQueue:[],seatLocked:false,isPublic:mode==='Live Stage',stageTitle:s.stageTitle||'',round:crypto.randomUUID()})}
const chunk=4*1024*1024
const bytes=new TextEncoder()
const uid=()=>crypto.randomUUID()
async function digest(pass,salt){
 const k=await crypto.subtle.importKey('raw',bytes.encode(pass),'PBKDF2',false,['deriveBits'])
 const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:bytes.encode(salt),iterations:100000},k,256)
 return btoa(String.fromCharCode(...new Uint8Array(bits)))
}
const defaultSettings={
 upiId:'',upiName:'SquadRoom',customQr:'',
 offerBanner:'🔥 Launch Offer · Save up to 50% on SquadRoom Pro',
 announceBanner:'',
 trialDays:3,trialPrice:1,
 couponCode:'',couponPct:0,
 freeUploadMb:100,proUploadMb:1024,
 freeRoomCap:4,proRoomCap:12,
 freeQueueCap:3,proQueueCap:25,
 refNeed:3,refDays:3,
 maintenance:false,
 plans:[
  {id:'week',label:'Weekly Pass',days:7,price:19,mrp:39,tag:'Starter',enabled:true},
  {id:'month',label:'Monthly Pro',days:30,price:49,mrp:99,tag:'Most Popular',enabled:true},
  {id:'quarter',label:'3-Month VIP',days:90,price:119,mrp:299,tag:'Best Value',enabled:true}
 ]
}
let cfgCache=null,cfgCacheAt=0
async function getSettings(DB,env,fresh=false){
 if(!fresh&&cfgCache&&Date.now()-cfgCacheAt<15000)return cfgCache
 const cfg=JSON.parse(JSON.stringify(defaultSettings))
 cfg.upiId=String(env?.UPI_ID||'').trim()
 cfg.upiName=String(env?.UPI_NAME||'SquadRoom').trim()
 if(DB){
  try{
   const row=await DB.prepare("SELECT v FROM settings WHERE k='app'").bind().first()
   if(row?.v){
    const saved=JSON.parse(row.v)
    for(const k of Object.keys(defaultSettings)){
     if(saved[k]!==undefined&&saved[k]!==null){
      if(k==='upiId'&&!String(saved[k]).trim())continue
      if(k==='upiName'&&!String(saved[k]).trim())continue
      cfg[k]=saved[k]
     }
    }
   }
  }catch{}
 }
 if(!Array.isArray(cfg.plans)||!cfg.plans.length)cfg.plans=defaultSettings.plans
 cfgCache=cfg;cfgCacheAt=Date.now()
 return cfg
}
function istDay(ms=Date.now()){return new Date(ms+19800000).toISOString().slice(0,10)}
function shortCode(n=6){return Array.from(crypto.getRandomValues(new Uint8Array(n)),x=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[x%32]).join('')}
function isAdmin(email,env){
 if(!email||!env?.ADMIN_EMAIL)return false
 return String(env.ADMIN_EMAIL).toLowerCase().split(',').map(x=>x.trim()).filter(Boolean).includes(String(email).toLowerCase())
}
function publicPhoto(row){
 const ph=row?.photo||''
 if(ph.startsWith('data:image/')&&row?.pid)return '/dp/'+row.pid+'?v='+(row.photo_v||1)
 if(ph.startsWith('https://'))return ph
 return ''
}
function userView(row,env,now=Date.now()){
 if(!row)return null
 const proUntil=Number(row.pro_until||0)
 return {
  email:row.email,name:row.name,avatar:Number(row.avatar)||0,
  photo:publicPhoto(row),
  xp:Number(row.xp||0),streak:Number(row.streak||0),last_day:row.last_day||'',
  pro:proUntil>now,pro_until:proUntil,
  trial_used:Number(row.trial_used||0)===1,
  theme:row.theme||'aurora',
  frame:row.frame||'none',
  bio:row.bio||'',
  vibe:row.vibe||'',
  banned:Number(row.banned||0)===1,
  ref_code:row.ref_code||'',ref_count:Number(row.ref_count||0),
  admin:isAdmin(row.email,env)
 }
}
async function hydrateMember(DB,row,now=Date.now()){
 if(!row)return null
 let changed=false
 let pid=row.pid||'',ref=row.ref_code||'',xp=Number(row.xp||0),streak=Number(row.streak||0),lastDay=row.last_day||''
 if(!pid){pid=shortCode(12);changed=true}
 if(!ref){ref=shortCode(6);changed=true}
 const today=istDay(now)
 if(lastDay!==today){
  const yest=istDay(now-86400000)
  streak=lastDay===yest?streak+1:1
  lastDay=today;xp+=Number(row.pro_until||0)>now?50:25;changed=true
 }
 if(changed){
  await DB.prepare('UPDATE members SET pid=?,ref_code=?,xp=?,streak=?,last_day=? WHERE email=?').bind(pid,ref,xp,streak,lastDay,row.email).run()
  row={...row,pid,ref_code:ref,xp,streak,last_day:lastDay}
 }
 return row
}
async function applyReferral(DB,env,newEmail,refCode,now=Date.now()){
 const rc=String(refCode||'').trim().toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,10)
 if(!rc||rc.length<4)return
 const inviter=await DB.prepare('SELECT email,ref_count,pro_until,xp FROM members WHERE ref_code=?').bind(rc).first()
 if(!inviter||inviter.email===newEmail)return
 const cfg=await getSettings(DB,env)
 const need=Math.max(1,Number(cfg.refNeed)||3),days=Math.max(1,Number(cfg.refDays)||3)
 const nextCount=Number(inviter.ref_count||0)+1
 const rewardMs=nextCount%need===0?days*86400000:0
 const invPro=rewardMs?Math.max(now,Number(inviter.pro_until||0))+rewardMs:Number(inviter.pro_until||0)
 await DB.prepare('UPDATE members SET ref_count=?,xp=COALESCE(xp,0)+50,pro_until=? WHERE email=?').bind(nextCount,invPro,inviter.email).run()
 const newPro=rewardMs?now+rewardMs:0
 await DB.prepare('UPDATE members SET referred_by=?,xp=COALESCE(xp,0)+50,pro_until=CASE WHEN ?>COALESCE(pro_until,0) THEN ? ELSE COALESCE(pro_until,0) END WHERE email=?').bind(rc,newPro,newPro,newEmail).run()
}
async function getSessionMember(req,DB,now=Date.now()){
 const token=req.headers.get('cookie')?.match(/(?:^|; *)sr_session=([a-f0-9-]{36})/)?.[1]||''
 if(!token)return null
 const row=await DB.prepare('SELECT u.* FROM members u JOIN sessions s ON s.email=u.email WHERE s.token=? AND s.until>?').bind(token,now).first()
 if(!row||Number(row.banned||0)===1)return null
 return await hydrateMember(DB,row,now)
}
async function auth(req,DB,env,path){
 const token=req.headers.get('cookie')?.match(/(?:^|; *)sr_session=([a-f0-9-]{36})/)?.[1]||''
 const now=Date.now()
 const query=(q,...args)=>DB.prepare(q).bind(...args)
 const row=await getSessionMember(req,DB,now)
 if(path==='/me'||path==='/room')return userView(row,env,now)
 const session=(value,user)=>new Response(JSON.stringify({user}),{headers:{'Content-Type':'application/json','Cache-Control':'no-store',...secH,'Set-Cookie':'sr_session='+value+'; HttpOnly; Path=/; SameSite=Lax; Max-Age='+(value?604800:0)+(new URL(req.url).protocol==='https:'?'; Secure':'')}})
 if(path==='/logout'){await query('DELETE FROM sessions WHERE token=?',token).run();return session('',null)}
 const form=await req.json()
 const email=String(form.email).trim().toLowerCase(),pass=String(form.pass),name=String(form.name||'').trim().slice(0,20),avatar=Number(form.avatar)||0
 if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)||email.length>180||pass.length<8||pass.length>128)return fail('Enter a valid email and an 8–128 character password.')
 let user=await query('SELECT * FROM members WHERE email=?',email).first()
 if(path==='/signup'){
  if(!name||!Number.isInteger(avatar)||avatar<0||avatar>5)return fail('Choose a name and avatar')
  const salt=uid(),hash=await digest(pass,salt),pid=shortCode(12),refCode=shortCode(6),today=istDay(now)
  if(!(await query('INSERT OR IGNORE INTO members(email,name,avatar,salt,hash,attempts,blocked,photo,pid,photo_v,xp,streak,last_day,pro_until,ref_code,referred_by,ref_count,trial_used,banned,theme,created_at) VALUES(?,?,?,?,?,0,0,?,?,0,25,1,?,0,?,?,0,0,0,?,?)',email,name,avatar,salt,hash,'',pid,today,refCode,'','blue',now).run()).meta.changes)return fail('Email already used. Try login.')
  const refCookie=req.headers.get('cookie')?.match(/(?:^|; *)sr_ref=([A-Z0-9]{4,10})/)?.[1]||''
  await applyReferral(DB,env,email,form.ref||refCookie,now)
  user=await query('SELECT * FROM members WHERE email=?',email).first()
 }else{
  if(Number(user?.banned||0)===1)return fail('This account has been suspended by admin.')
  if(user?.blocked>now)return fail('Try again in 5 minutes.')
  if(user&&String(user.hash||'').startsWith('google:'))return fail('This email uses Google Sign-In. Tap Continue with Google.')
  const check=await digest(pass,user?.salt||uid())
  if(!user||user.hash!==check){
   if(user)await query('UPDATE members SET attempts=(attempts+1)%5,blocked=CASE WHEN attempts>=4 THEN ? ELSE 0 END WHERE email=?',now+300000,email).run()
   return fail('Check email and password.')
  }
  await query('UPDATE members SET attempts=0,blocked=0 WHERE email=?',email).run()
  user=await hydrateMember(DB,user,now)
 }
 const key=uid()
 await query('DELETE FROM sessions WHERE until<? OR token=?',now,token).run()
 await query('INSERT INTO sessions VALUES(?,?,?)',key,email,now+604800000).run()
 return session(key,userView(user,env,now))
}

async function googleAuth(req,DB,env,url,path){
 const secure=url.protocol==='https:'?'; Secure':''
 const failRedir=msg=>new Response(null,{status:302,headers:{Location:url.origin+'/?auth_err='+encodeURIComponent(msg),'Cache-Control':'no-store',...secH}})
 if(!env.GOOGLE_CLIENT_ID||!env.GOOGLE_CLIENT_SECRET)return failRedir('Google Login is not configured yet. Add Client ID & Secret in Cloudflare.')
 if(!DB)return failRedir('Account storage unavailable.')
 const redirUri=url.origin+'/auth/google/callback'
 if(path==='/auth/google'){
  if(!rateOk(req,'gauth',25,60000))return failRedir('Too many sign-in attempts. Wait a minute.')
  const st=uid()
  const g=new URL('https://accounts.google.com/o/oauth2/v2/auth')
  g.searchParams.set('client_id',env.GOOGLE_CLIENT_ID)
  g.searchParams.set('redirect_uri',redirUri)
  g.searchParams.set('response_type','code')
  g.searchParams.set('scope','openid email profile')
  g.searchParams.set('state',st)
  g.searchParams.set('prompt','select_account')
  const h=new Headers({Location:g.toString(),'Cache-Control':'no-store',...secH})
  h.append('Set-Cookie','sr_gstate='+st+'; HttpOnly; Path=/; SameSite=Lax; Max-Age=600'+secure)
  return new Response(null,{status:302,headers:h})
 }
 const err=url.searchParams.get('error')
 if(err)return failRedir('Google sign-in cancelled.')
 const code=url.searchParams.get('code')||''
 const st=url.searchParams.get('state')||''
 const cookieSt=req.headers.get('cookie')?.match(/(?:^|; *)sr_gstate=([a-f0-9-]{36})/)?.[1]||''
 if(!code||!st||st!==cookieSt)return failRedir('Sign-in session expired. Please try again.')
 try{
  const tokRes=await fetch('https://oauth2.googleapis.com/token',{
   method:'POST',
   headers:{'Content-Type':'application/x-www-form-urlencoded'},
   body:new URLSearchParams({code,client_id:env.GOOGLE_CLIENT_ID,client_secret:env.GOOGLE_CLIENT_SECRET,redirect_uri:redirUri,grant_type:'authorization_code'})
  })
  const tok=await tokRes.json()
  if(!tokRes.ok||!tok.access_token)return failRedir('Google verification failed. Check redirect URL & keys.')
  const uRes=await fetch('https://openidconnect.googleapis.com/v1/userinfo',{headers:{Authorization:'Bearer '+tok.access_token}})
  const u=await uRes.json()
  if(!uRes.ok||!u.email||u.email_verified===false)return failRedir('Verified Google email required.')
  const email=String(u.email).trim().toLowerCase().slice(0,180)
  const gName=String(u.given_name||u.name||email.split('@')[0]||'User').trim().slice(0,20)||'User'
  const photo=typeof u.picture==='string'&&/^https:\/\//.test(u.picture)?u.picture.slice(0,400):''
  const now=Date.now()
  let member=await DB.prepare('SELECT * FROM members WHERE email=?').bind(email).first()
  if(Number(member?.banned||0)===1)return failRedir('This account has been suspended by admin.')
  if(!member){
   const av=Math.floor(Math.random()*6),pid=shortCode(12),refCode=shortCode(6),today=istDay(now)
   await DB.prepare('INSERT INTO members(email,name,avatar,salt,hash,attempts,blocked,photo,pid,photo_v,xp,streak,last_day,pro_until,ref_code,referred_by,ref_count,trial_used,banned,theme,created_at) VALUES(?,?,?,?,?,0,0,?,?,0,25,1,?,0,?,?,0,0,0,?,?)').bind(email,gName,av,uid(),'google:'+uid(),photo,pid,today,refCode,'','blue',now).run()
   const refCookie=req.headers.get('cookie')?.match(/(?:^|; *)sr_ref=([A-Z0-9]{4,10})/)?.[1]||''
   if(refCookie)await applyReferral(DB,env,email,refCookie,now)
  }else{
   if(photo&&(!member.photo||member.photo.startsWith('https://'))&&photo!==member.photo){
    await DB.prepare('UPDATE members SET photo=? WHERE email=?').bind(photo,email).run()
   }
   await hydrateMember(DB,member,now)
  }
  const key=uid()
  const oldTok=req.headers.get('cookie')?.match(/(?:^|; *)sr_session=([a-f0-9-]{36})/)?.[1]||''
  await DB.prepare('DELETE FROM sessions WHERE until<? OR token=?').bind(now,oldTok).run()
  await DB.prepare('INSERT INTO sessions VALUES(?,?,?)').bind(key,email,now+604800000).run()
  const h=new Headers({Location:url.origin+'/?gwelcome=1','Cache-Control':'no-store',...secH})
  h.append('Set-Cookie','sr_session='+key+'; HttpOnly; Path=/; SameSite=Lax; Max-Age=604800'+secure)
  h.append('Set-Cookie','sr_gstate=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0'+secure)
  return new Response(null,{status:302,headers:h})
 }catch{
  return failRedir('Google sign-in failed. Please try again.')
 }
}

function legalPage(title,bodyHtml){
 return new Response('<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>'+title+' · SquadRoom</title><style>body{margin:0;background:#0b0c10;color:#f4f5f7;font:16px/1.65 Inter,-apple-system,BlinkMacSystemFont,sans-serif;padding:32px 18px}main{max-width:720px;margin:auto;background:#13151b;border:1px solid rgba(255,255,255,.1);border-radius:24px;padding:28px 24px}h1{margin-top:0;font-size:28px}h2{margin-top:22px;font-size:18px;color:#7cc4ff}p,li{color:#c5c9d6}a{color:#0A84FF;text-decoration:none}.back{display:inline-block;margin-bottom:18px;font-weight:600}</style><main><a class=back href=/>← Back to SquadRoom</a><h1>'+title+'</h1>'+bodyHtml+'</main></html>',{headers:{'content-type':'text/html;charset=utf-8','Cache-Control':'public, max-age=3600',...secH}})
}

const adminHtml=`<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>SquadRoom · Owner Admin Dashboard</title>
<style>
*{box-sizing:border-box}
body{margin:0;background:#0a0b0f;color:#f3f4f6;font:15px/1.5 Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;min-height:100vh}
.top{position:sticky;top:0;z-index:20;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 22px;background:rgba(15,17,24,.9);backdrop-filter:blur(16px);border-bottom:1px solid rgba(255,255,255,.09)}
.brand{display:flex;align-items:center;gap:10px;font-weight:800;font-size:18px;letter-spacing:-.4px}
.badge{padding:3px 9px;border-radius:99px;font-size:11px;font-weight:750;background:linear-gradient(135deg,#f59e0b,#eab308);color:#111}
.wrap{max-width:1180px;margin:0 auto;padding:22px 18px 80px}
.tabs{display:flex;gap:8px;overflow-x:auto;padding-bottom:8px;margin-bottom:18px;scrollbar-width:none}
.tabs::-webkit-scrollbar{display:none}
.tab{flex:0 0 auto;padding:10px 16px;border-radius:14px;border:1px solid rgba(255,255,255,.1);background:#151822;color:#cbd5e1;font:600 13.5px inherit;cursor:pointer;transition:.15s}
.tab.active{background:#0A84FF;color:#fff;border-color:transparent}
.kpis{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:12px;margin-bottom:20px}
@media(max-width:860px){.kpis{grid-template-columns:repeat(2,minmax(0,1fr))}}
.kpi{background:#131620;border:1px solid rgba(255,255,255,.09);border-radius:18px;padding:16px}
.kpi small{display:block;color:#94a3b8;font-size:12px;margin-bottom:4px}
.kpi b{font-size:26px;letter-spacing:-.6px}
.card{background:#131620;border:1px solid rgba(255,255,255,.09);border-radius:20px;padding:20px;margin-bottom:16px}
.card h2{margin:0 0 6px;font-size:18px}
.card p.sub{margin:0 0 16px;color:#94a3b8;font-size:13.5px}
.grid2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}
.grid3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}
@media(max-width:820px){.grid2,.grid3{grid-template-columns:1fr}}
label{display:block;font-size:12.5px;color:#94a3b8;margin-bottom:10px;font-weight:600}
input,select{width:100%;margin-top:5px;padding:10px 12px;border-radius:12px;border:1px solid rgba(255,255,255,.12);background:#0c0e15;color:#fff;font:inherit}
input[type=checkbox]{width:auto;margin:0 6px 0 0;transform:scale(1.15)}
button,.btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:9px 14px;border-radius:12px;border:1px solid rgba(255,255,255,.12);background:#1b1f2d;color:#fff;font:600 13px inherit;cursor:pointer;text-decoration:none}
button.primary,.btn.primary{background:#0A84FF;border-color:transparent;color:#fff}
button.good{background:#16a34a;border-color:transparent;color:#fff}
button.danger{background:rgba(239,68,68,.16);border-color:rgba(239,68,68,.35);color:#f87171}
button:disabled{opacity:.55;cursor:auto}
.row{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.item{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:12px 14px;border-radius:14px;background:#0e1018;border:1px solid rgba(255,255,255,.07);margin-bottom:10px}
.item small{display:block;color:#94a3b8;font-size:12px;margin-top:2px;word-break:break-all}
.uCell{display:flex;align-items:center;gap:10px;min-width:210px}
.uAv{width:38px;height:38px;border-radius:50%;object-fit:cover;background:#23283a;display:grid;place-content:center;font-weight:700;flex:none;overflow:hidden}
.pill{display:inline-block;padding:2px 8px;border-radius:99px;font-size:11px;font-weight:700;text-transform:uppercase;margin-left:4px}
.pill.pro{background:linear-gradient(135deg,#f59e0b,#eab308);color:#111}
.pill.pending{background:rgba(245,158,11,.2);color:#fbbf24}
.pill.approved{background:rgba(34,197,94,.2);color:#4ade80}
.pill.rejected,.pill.banned{background:rgba(239,68,68,.2);color:#f87171}
.planBox{background:#0e1018;border:1px solid rgba(255,255,255,.09);border-radius:16px;padding:14px}
.planBox h3{margin:0 0 10px;font-size:15px;display:flex;align-items:center;justify-content:space-between}
.qrPrev{display:flex;gap:16px;align-items:center;flex-wrap:wrap;padding:14px;border-radius:16px;background:#0e1018;border:1px solid rgba(255,255,255,.08);margin-top:12px}
.qrPrev img{width:140px;height:140px;border-radius:12px;object-fit:contain;background:#fff;padding:6px}
#toast{position:fixed;bottom:22px;left:50%;transform:translateX(-50%);background:#0A84FF;color:#fff;padding:11px 18px;border-radius:14px;font-weight:600;box-shadow:0 10px 30px rgba(0,0,0,.45);z-index:99}
[hidden]{display:none!important}
</style>
<header class=top>
 <div class=brand>👑 SquadRoom <span class=badge>OWNER ADMIN</span></div>
 <div class=row><button id=refreshAll>↻ Refresh</button><a class=btn href=/>← Back to App</a></div>
</header>
<main class=wrap id=app><p style="color:#94a3b8">Checking admin access…</p></main>
<div id=toast hidden></div>
<script>
const $=id=>document.getElementById(id),esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
let data=null,curTab='overview',qUser='',fUser='all',tt=null
function toast(m){const t=$('toast');t.textContent=m;t.hidden=false;clearTimeout(tt);tt=setTimeout(()=>t.hidden=true,3000)}
async function api(url,body){
 const res=await fetch(url,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})
 const j=await res.json()
 if(!res.ok||j.error)throw Error(j.error||'Request failed')
 return j
}
async function load(){
 try{
  data=await api('/admin/overview')
  render()
 }catch(e){
  $('app').innerHTML='<div class=card style="max-width:460px;margin:48px auto;text-align:center"><h2>🔒 Admin Access Required</h2><p class=sub>'+esc(e.message)+'</p><a class="btn primary" href=/>Sign in as Admin on SquadRoom</a></div>'
 }
}
function fmtDate(ms){return ms?new Date(ms).toLocaleString('en-IN',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}):'—'}
function render(){
 const {stats,pending,recent,settings,users,rooms}=data
 const tabs=[['overview','📊 Overview'+(pending.length?' ('+pending.length+')':'')],['pricing','💰 Pricing & Offers'],['upi','📲 UPI & QR'],['limits','⚙️ Features & Limits'],['users','👥 Users ('+users.length+')'],['rooms','🎥 Live Rooms ('+rooms.length+')']]
 let html='<div class=tabs>'+tabs.map(([k,l])=>'<button class="tab'+(curTab===k?' active':'')+'" data-t="'+k+'">'+l+'</button>').join('')+'</div>'
 if(curTab==='overview'){
  html+='<div class=kpis><div class=kpi><small>Total Users</small><b>'+stats.users+'</b></div><div class=kpi><small>Active Pro</small><b style="color:#4ade80">'+stats.proUsers+'</b></div><div class=kpi><small>Pending UPIs</small><b style="color:#fbbf24">'+stats.pendingCount+'</b></div><div class=kpi><small>Total Revenue</small><b style="color:#60a5fa">₹'+stats.revenue+'</b></div><div class=kpi><small>Live Rooms</small><b>'+stats.liveRooms+'</b></div></div>'
  html+='<div class=card><h2>⏳ Pending UPI Verifications ('+pending.length+')</h2><p class=sub>Verify UTR in your PhonePe / GPay / Paytm app, then tap Approve to activate Pro instantly.</p>'+(pending.length?pending.map(p=>'<div class=item><div><b>'+esc(p.name)+' · ₹'+p.amount+' ('+esc(p.plan)+')'+(p.plan==='trial'?'<span class="pill pro">₹'+p.amount+' TRIAL</span>':'')+'</b><small>'+esc(p.email)+' · UTR: <code>'+esc(p.utr)+'</code> · '+fmtDate(p.created_at)+'</small></div><div class=row><button class=good data-ok="'+p.id+'">✓ Approve</button><button class=danger data-no="'+p.id+'">✕ Reject</button></div></div>').join(''):'<p class=sub style="margin:0">No pending UPI requests right now.</p>')+'</div>'
  html+='<div class=card><h2>⚡ Quick Grant or Revoke Pro</h2><p class=sub>Give free Pro days to any friend/creator, or set 0 days to remove Pro immediately.</p><form id=quickGrant class=row><input name=email type=email placeholder="User email address" style="flex:2;min-width:200px" required><input name=days type=number min=0 max=365 value=30 style="flex:0 0 110px" required><button class=primary type=submit>Apply Pro</button></form></div>'
  html+='<div class=card><h2>📜 Recent Processed Payments</h2>'+(recent.length?recent.map(p=>'<div class=item><div><b>'+esc(p.email)+' · ₹'+p.amount+' ('+esc(p.plan)+')</b><small>UTR: '+esc(p.utr)+' · '+fmtDate(p.resolved_at)+'</small></div><span class="pill '+p.status+'">'+esc(p.status)+'</span></div>').join(''):'<p class=sub style="margin:0">No processed payments yet.</p>')+'</div>'
 }
 if(curTab==='pricing'){
  html+='<form id=priceForm><div class=card><h2>💰 Subscription Plans & Discount Pricing</h2><p class=sub>Set MRP (original price) and Sale Price — app automatically shows % OFF badge. Changes go live immediately.</p><div class=grid3>'+settings.plans.map((p,idx)=>{
   const off=p.mrp>p.price?Math.round((p.mrp-p.price)*100/p.mrp):0
   return '<div class=planBox><h3><span>'+esc(p.label)+'</span>'+(off?'<span class="pill approved">'+off+'% OFF</span>':'')+'</h3><label>Plan Label<input name="pl_label_'+idx+'" value="'+esc(p.label)+'" required></label><div class=grid2><label>Sale Price (₹)<input type=number min=1 max=9999 name="pl_price_'+idx+'" value="'+p.price+'" required></label><label>Original MRP (₹)<input type=number min=1 max=9999 name="pl_mrp_'+idx+'" value="'+p.mrp+'" required></label></div><div class=grid2><label>Days<input type=number min=1 max=365 name="pl_days_'+idx+'" value="'+p.days+'" required></label><label>Badge Tag<input name="pl_tag_'+idx+'" value="'+esc(p.tag||'')+'"></label></div><label style="display:flex;align-items:center;margin-top:8px"><input type=checkbox name="pl_en_'+idx+'" '+(p.enabled!==false?'checked':'')+'> Show this plan</label></div>'
  }).join('')+'</div></div>'
  html+='<div class=card><h2>🎁 Free Trial, Promo Coupon & Offer Banner</h2><div class=grid2><label>Trial Duration in Days (0 = disable trial)<input type=number min=0 max=30 name=trialDays value="'+Number(settings.trialDays||0)+'"></label><label>Trial Price (₹ · 1 = ₹1 UPI Trial, 0 = Free)<input type=number min=0 max=99 name=trialPrice value="'+Number(settings.trialPrice??1)+'"></label><label>Offer Banner Text (Pro checkout top)<input name=offerBanner value="'+esc(settings.offerBanner||'')+'" placeholder="e.g. 🔥 Festival Offer — 50% OFF"></label><label>Promo / Coupon Code (optional, e.g. SQUAD20)<input name=couponCode value="'+esc(settings.couponCode||'')+'" placeholder="Leave blank to disable"></label><label>Extra Coupon Discount (%)<input type=number min=0 max=80 name=couponPct value="'+Number(settings.couponPct||0)+'"></label></div><button class=primary type=submit style="margin-top:8px">💾 Save Pricing & Offers</button></div></form>'
 }
 if(curTab==='upi'){
  html+='<form id=upiForm><div class=card><h2>📲 Direct UPI & QR Settings</h2><p class=sub>Money goes 100% directly to your UPI ID with 0% gateway fee. You can use the automatic amount-locked QR or upload your PhonePe/GPay QR image.</p><div class=grid2><label>Your UPI ID (e.g. yourname@ybl)<input name=upiId value="'+esc(settings.upiId||'')+'" placeholder="name@ybl or 98xxxx@okaxis" required></label><label>Payee Display Name<input name=upiName value="'+esc(settings.upiName||'SquadRoom')+'" required></label></div><div class=qrPrev>'+(settings.customQr?'<img src="'+settings.customQr+'" alt="Custom QR">':'<div style="width:140px;height:140px;border-radius:12px;background:#161b2a;display:grid;place-content:center;text-align:center;font-size:12px;color:#94a3b8;padding:10px">Auto Dynamic UPI QR Active</div>')+'<div><b>Custom Static QR Image (Optional)</b><p class=sub style="margin:4px 0 10px">Leave empty to use auto-generated UPI QR with exact plan amount pre-filled.</p><div class=row><button type=button id=pickQrBtn>📷 Upload QR Image</button>'+(settings.customQr?'<button type=button id=clearQrBtn class=danger>Use Auto QR</button>':'')+'</div><input id=qrFile type=file accept="image/*" hidden></div></div><button class=primary type=submit style="margin-top:14px">💾 Save UPI Settings</button></div></form>'
 }
 if(curTab==='limits'){
  html+='<form id=limitsForm><div class=card><h2>⚙️ Free vs Pro Limits & Announcements</h2><p class=sub>Control what Free users get vs what unlocks with SquadRoom Pro.</p><div class=grid2><label>Free Cloud Upload Limit (MB)<input type=number min=10 max=500 name=freeUploadMb value="'+settings.freeUploadMb+'"></label><label>Pro Cloud Upload Limit (MB)<input type=number min=100 max=1024 name=proUploadMb value="'+settings.proUploadMb+'"></label><label>Free Max People per Room<input type=number min=2 max=10 name=freeRoomCap value="'+settings.freeRoomCap+'"></label><label>Pro Max People per Room<input type=number min=4 max=30 name=proRoomCap value="'+settings.proRoomCap+'"></label><label>Free Watch Queue Limit<input type=number min=1 max=20 name=freeQueueCap value="'+settings.freeQueueCap+'"></label><label>Pro Watch Queue Limit<input type=number min=5 max=50 name=proQueueCap value="'+settings.proQueueCap+'"></label><label>Referrals Needed for Free Pro<input type=number min=1 max=20 name=refNeed value="'+settings.refNeed+'"></label><label>Free Pro Days per Referral Milestone<input type=number min=1 max=30 name=refDays value="'+settings.refDays+'"></label></div><label>Global Home Announcement Banner (optional)<input name=announceBanner value="'+esc(settings.announceBanner||'')+'" placeholder="e.g. 🎉 New 1080p HD Video Calls & Pro Launch Offer live!"></label><button class=primary type=submit style="margin-top:8px">💾 Save Limits & Settings</button></div></form>'
 }
 if(curTab==='users'){
  const list=users.filter(u=>{
   if(fUser==='pro'&&!u.pro)return false
   if(fUser==='banned'&&!u.banned)return false
   if(qUser&&!(u.name.toLowerCase().includes(qUser)||u.email.toLowerCase().includes(qUser)))return false
   return true
  })
  html+='<div class=card><div class=row style="margin-bottom:14px"><div><h2 style="margin:0">👥 All Registered Users ('+list.length+')</h2><p class=sub style="margin:2px 0 0">Grant free Pro, remove Pro, reset trial, or ban/unban any user in 1 click.</p></div><div class=row><input id=uSearch placeholder="Search name or email…" value="'+esc(qUser)+'" style="width:220px;margin:0"><select id=uFilter style="width:130px;margin:0"><option value=all '+(fUser==='all'?'selected':'')+'>All Users</option><option value=pro '+(fUser==='pro'?'selected':'')+'>Pro Only</option><option value=banned '+(fUser==='banned'?'selected':'')+'>Banned</option></select></div></div>'
  html+=list.length?list.map(u=>{
   const daysLeft=u.pro?Math.max(1,Math.ceil((u.pro_until-Date.now())/86400000)):0
   const lv=Math.min(50,Math.floor((u.xp||0)/100)+1)
   const av=u.photo?'<img class=uAv src="'+esc(u.photo)+'" referrerpolicy=no-referrer>':'<div class=uAv>'+esc((u.name||'U')[0].toUpperCase())+'</div>'
   return '<div class=item><div class=uCell>'+av+'<div><b>'+esc(u.name)+(u.pro?'<span class="pill pro">PRO · '+daysLeft+'d</span>':'')+(u.banned?'<span class="pill banned">BANNED</span>':'')+'</b><small>'+esc(u.email)+' · Lv.'+lv+' ('+u.xp+' XP) · 🔥'+u.streak+' · 🎁'+u.ref_count+' refs'+(u.trial_used?' · Trial used':'')+'</small></div></div><div class=row><button class=good data-grant="'+esc(u.email)+'" data-d=7>+7d</button><button class=primary data-grant="'+esc(u.email)+'" data-d=30>+30d</button><button data-custom="'+esc(u.email)+'">Custom</button>'+(u.pro?'<button class=danger data-grant="'+esc(u.email)+'" data-d=0>Revoke</button>':'')+(u.trial_used?'<button data-rsttrial="'+esc(u.email)+'">Reset Trial</button>':'')+'<button class=danger data-ban="'+esc(u.email)+'" data-v="'+(u.banned?0:1)+'">'+(u.banned?'Unban':'Ban')+'</button></div></div>'
  }).join(''):'<p class=sub>No matching users found.</p>'
  html+='</div>'
 }
 if(curTab==='rooms'){
  html+='<div class=card><h2>🎥 Active Rooms Right Now ('+rooms.length+')</h2><p class=sub>Monitor active watch parties and live stages. Close abusive rooms anytime.</p>'+(rooms.length?rooms.map(r=>'<div class=item><div><b>'+esc(r.code)+' · '+esc(r.mode)+(r.isPublic?' <span class="pill approved">PUBLIC</span>':' <span class=pill>PRIVATE</span>')+'</b><small>Host: '+esc(r.host)+' · '+r.people+' people · Expires '+fmtDate(r.expires)+'</small></div><button class=danger data-closeroom="'+esc(r.code)+'">Close Room</button></div>').join(''):'<p class=sub style="margin:0">No active rooms right now.</p>')+'</div>'
 }
 $('app').innerHTML=html
 document.querySelectorAll('.tab').forEach(b=>b.onclick=()=>{curTab=b.dataset.t;render()})
 document.querySelectorAll('[data-ok]').forEach(b=>b.onclick=async()=>{b.disabled=true;try{await api('/admin/review',{id:b.dataset.ok,action:'approve'});toast('Approved & Pro Activated!');load()}catch(e){toast(e.message);b.disabled=false}})
 document.querySelectorAll('[data-no]').forEach(b=>b.onclick=async()=>{if(!confirm('Reject payment?'))return;b.disabled=true;try{await api('/admin/review',{id:b.dataset.no,action:'reject'});toast('Rejected');load()}catch(e){toast(e.message);b.disabled=false}})
 if($('quickGrant'))$('quickGrant').onsubmit=async e=>{e.preventDefault();const fd=Object.fromEntries(new FormData(e.target));try{await api('/admin/grant',{email:fd.email,days:+fd.days});toast(+fd.days?'Pro granted for '+fd.days+' days!':'Pro revoked!');load()}catch(err){toast(err.message)}}
 if($('priceForm'))$('priceForm').onsubmit=async e=>{
  e.preventDefault();const fd=new FormData(e.target)
  const plans=settings.plans.map((p,i)=>({id:p.id,label:String(fd.get('pl_label_'+i)||p.label).trim().slice(0,24),price:Math.max(1,Number(fd.get('pl_price_'+i))||p.price),mrp:Math.max(1,Number(fd.get('pl_mrp_'+i))||p.mrp),days:Math.max(1,Number(fd.get('pl_days_'+i))||p.days),tag:String(fd.get('pl_tag_'+i)||'').trim().slice(0,18),enabled:fd.get('pl_en_'+i)==='on'}))
  const next={...settings,plans,trialDays:Math.max(0,Math.min(30,Number(fd.get('trialDays'))||0)),trialPrice:Math.max(0,Math.min(99,Number(fd.get('trialPrice'))||0)),offerBanner:String(fd.get('offerBanner')||'').trim().slice(0,120),couponCode:String(fd.get('couponCode')||'').trim().toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,16),couponPct:Math.max(0,Math.min(80,Number(fd.get('couponPct'))||0))}
  try{await api('/admin/settings',next);toast('Pricing, discounts & free trial saved live!');load()}catch(err){toast(err.message)}
 }
 if($('upiForm')){
  if($('pickQrBtn'))$('pickQrBtn').onclick=()=>$('qrFile').click()
  if($('clearQrBtn'))$('clearQrBtn').onclick=async()=>{try{await api('/admin/settings',{...settings,customQr:''});toast('Switched to Auto Dynamic QR!');load()}catch(e){toast(e.message)}}
  if($('qrFile'))$('qrFile').onchange=async()=>{
   const f=$('qrFile').files[0];if(!f)return
   try{
    const bmp=await createImageBitmap(f)
    const maxD=360,sc=Math.min(1,maxD/Math.max(bmp.width,bmp.height))
    const cv=document.createElement('canvas');cv.width=Math.round(bmp.width*sc);cv.height=Math.round(bmp.height*sc)
    cv.getContext('2d').drawImage(bmp,0,0,cv.width,cv.height);bmp.close?.()
    let q=0.82,qr=cv.toDataURL('image/jpeg',q)
    while(qr.length>65000&&q>0.35){q-=0.12;qr=cv.toDataURL('image/jpeg',q)}
    await api('/admin/settings',{...settings,customQr:qr});toast('Custom UPI QR uploaded!');load()
   }catch(e){toast(e.message||'QR upload failed')}
  }
  $('upiForm').onsubmit=async e=>{
   e.preventDefault();const fd=Object.fromEntries(new FormData(e.target))
   try{await api('/admin/settings',{...settings,upiId:String(fd.upiId||'').trim(),upiName:String(fd.upiName||'SquadRoom').trim()});toast('UPI settings saved live!');load()}catch(err){toast(err.message)}
  }
 }
 if($('limitsForm'))$('limitsForm').onsubmit=async e=>{
  e.preventDefault();const fd=Object.fromEntries(new FormData(e.target))
  const next={...settings,freeUploadMb:Number(fd.freeUploadMb)||100,proUploadMb:Number(fd.proUploadMb)||1024,freeRoomCap:Number(fd.freeRoomCap)||4,proRoomCap:Number(fd.proRoomCap)||12,freeQueueCap:Number(fd.freeQueueCap)||3,proQueueCap:Number(fd.proQueueCap)||25,refNeed:Number(fd.refNeed)||3,refDays:Number(fd.refDays)||3,announceBanner:String(fd.announceBanner||'').trim().slice(0,140)}
  try{await api('/admin/settings',next);toast('Limits & announcement saved!');load()}catch(err){toast(err.message)}
 }
 if($('uSearch'))$('uSearch').oninput=e=>{qUser=e.target.value.trim().toLowerCase();render();$('uSearch').focus();$('uSearch').selectionStart=$('uSearch').value.length}
 if($('uFilter'))$('uFilter').onchange=e=>{fUser=e.target.value;render()}
 document.querySelectorAll('[data-grant]').forEach(b=>b.onclick=async()=>{try{await api('/admin/grant',{email:b.dataset.grant,days:+b.dataset.d});toast(+b.dataset.d?'Granted +'+b.dataset.d+'d Pro':'Pro revoked');load()}catch(e){toast(e.message)}})
 document.querySelectorAll('[data-custom]').forEach(b=>b.onclick=async()=>{const d=prompt('Enter Pro days to add (0 to revoke):','30');if(d===null)return;try{await api('/admin/grant',{email:b.dataset.custom,days:Number(d)||0});toast('Updated Pro subscription');load()}catch(e){toast(e.message)}})
 document.querySelectorAll('[data-rsttrial]').forEach(b=>b.onclick=async()=>{try{await api('/admin/user-action',{email:b.dataset.rsttrial,action:'resetTrial'});toast('Free trial reset for user');load()}catch(e){toast(e.message)}})
 document.querySelectorAll('[data-ban]').forEach(b=>b.onclick=async()=>{const ban=+b.dataset.v===1;if(ban&&!confirm('Ban '+b.dataset.ban+'?'))return;try{await api('/admin/user-action',{email:b.dataset.ban,action:ban?'ban':'unban'});toast(ban?'User banned':'User unbanned');load()}catch(e){toast(e.message)}})
 document.querySelectorAll('[data-closeroom]').forEach(b=>b.onclick=async()=>{if(!confirm('Close room '+b.dataset.closeroom+'?'))return;try{await api('/admin/close-room',{code:b.dataset.closeroom});toast('Room closed');load()}catch(e){toast(e.message)}})
}
$('refreshAll').onclick=load
load()
</script></html>`

let b2Cache=null
async function b2Auth(env){
 if(b2Cache&&Date.now()<b2Cache.exp)return b2Cache
 const res=await fetch('https://api.backblazeb2.com/b2api/v2/b2_authorize_account',{headers:{Authorization:'Basic '+btoa(env.B2_KEY_ID+':'+env.B2_APP_KEY)}})
 if(!res.ok)throw Error('B2 auth failed')
 const d=await res.json()
 b2Cache={apiUrl:d.apiUrl,downloadUrl:d.downloadUrl,token:d.authorizationToken,exp:Date.now()+3600000}
 return b2Cache
}
function makeB2(env){
 return {
  async put(name,buf){
   const a=await b2Auth(env)
   const u=await fetch(a.apiUrl+'/b2api/v2/b2_get_upload_url',{method:'POST',headers:{Authorization:a.token,'Content-Type':'application/json'},body:JSON.stringify({bucketId:env.B2_BUCKET_ID})})
   if(!u.ok)throw Error('B2 upload url failed')
   const {uploadUrl,authorizationToken}=await u.json()
   const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-1',buf))).map(b=>b.toString(16).padStart(2,'0')).join('')
   const up=await fetch(uploadUrl,{method:'POST',headers:{Authorization:authorizationToken,'X-Bz-File-Name':encodeURIComponent(name),'Content-Type':'application/octet-stream','X-Bz-Content-Sha1':hash},body:buf})
   if(!up.ok)throw Error('B2 upload failed')
  },
  async get(name){
   const a=await b2Auth(env)
   const r=await fetch(a.downloadUrl+'/file/'+env.B2_BUCKET_NAME+'/'+encodeURIComponent(name),{headers:{Authorization:a.token}})
   return r.ok?{body:r.body}:null
  },
  async delete(names){
   try{
    const a=await b2Auth(env)
    for(const name of names){
     const l=await fetch(a.apiUrl+'/b2api/v2/b2_list_file_versions',{method:'POST',headers:{Authorization:a.token,'Content-Type':'application/json'},body:JSON.stringify({bucketId:env.B2_BUCKET_ID,startFileName:name,prefix:name,maxFileCount:5})})
     if(!l.ok)continue
     const {files=[]}=await l.json()
     for(const f of files)if(f.fileName===name)await fetch(a.apiUrl+'/b2api/v2/b2_delete_file_version',{method:'POST',headers:{Authorization:a.token,'Content-Type':'application/json'},body:JSON.stringify({fileName:f.fileName,fileId:f.fileId})})
    }
   }catch{}
  }
 }
}

async function cleanup(DB,BUCKET){
 if(!BUCKET)return
 for(let i=0;i<3;i++){
 const m=await DB.prepare('SELECT * FROM films WHERE expires<? LIMIT 1').bind(Date.now()).first()
 if(!m)break
 await BUCKET.delete(Array.from({length:Math.ceil(m.size/chunk)},(_,i)=>m.key+'-'+i))
 await DB.prepare('DELETE FROM films WHERE key=?').bind(m.key).run()
 }
}
async function media(req,DB,BUCKET,url){
 if(!BUCKET)return fail('Media storage unavailable')
 let [,kind,key,index]=url.pathname.split('/')
 const m=await DB.prepare('SELECT * FROM films WHERE key=? AND expires>?').bind(key,Date.now()).first()
 if(!m)return new Response('Expired',{status:404})
 if(kind==='part'){
 const i=Number(index)
 if(req.method!=='PUT'||m.owner!==req.headers.get('X-Guest')||i!==m.parts||i*chunk>=m.size)return fail('Upload interrupted')
 const part=await req.arrayBuffer()
 if(part.byteLength!==Math.min(chunk,m.size-i*chunk))return fail('Incorrect part size')
 await BUCKET.put(key+'-'+i,part)
 await DB.prepare('UPDATE films SET parts=parts+1 WHERE key=? AND parts=?').bind(key,i).run()
 return json({ok:true})
 }
 const row=await DB.prepare('SELECT state FROM lounges WHERE code=? AND expires>?').bind(m.room,Date.now()).first()
 if(!row||JSON.parse(row.state).film?.key!==key)return new Response('Unavailable',{status:404})
 const range=req.headers.get('Range')?.match(/^bytes=(\d*)-(\d*)$/)
 let start=range?.[1]?Number(range[1]):range?.[2]?Math.max(0,m.size-Number(range[2])):0
 const end=range?.[1]&&range[2]?Math.min(m.size-1,Number(range[2])):m.size-1
 if(start>end)return new Response(null,{status:416})
 const headers={'Content-Type':m.mime,'Accept-Ranges':'bytes','Content-Length':String(end-start+1),'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}
 if(range)headers['Content-Range']='bytes '+start+'-'+end+'/'+m.size
 const stream=new ReadableStream({async pull(c){
 const i=Math.floor(start/chunk),part=await BUCKET.get(key+'-'+i)
 if(!part)return c.error(Error('Missing part'))
 const data=new Uint8Array(await new Response(part.body).arrayBuffer())
 c.enqueue(data.subarray(start%chunk,Math.min(chunk,end-i*chunk+1)))
 start=(i+1)*chunk
 if(start>end)c.close()
 }})
 return new Response(req.method==='HEAD'?null:stream,{status:range?206:200,headers})
}
let ready=false
export default {async fetch(req,env){const DB=env.DB,BUCKET=env.BUCKET||(env.B2_KEY_ID&&env.B2_APP_KEY&&env.B2_BUCKET_ID&&env.B2_BUCKET_NAME?makeB2(env):null)
 const url=new URL(req.url),path=url.pathname
 if(path==='/manifest.webmanifest')return Response.json({name:'SquadRoom',short_name:'SquadRoom',start_url:'/',scope:'/',display:'standalone',display_override:['standalone','minimal-ui'],background_color:'#f5f5f7',theme_color:'#f5f5f7',icons:[192,512].map(n=>({src:'/icon'+n+'.png',sizes:n+'x'+n,type:'image/png'}))})
 if(path==='/sw.js')return new Response("self.addEventListener('install',()=>self.skipWaiting());self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));self.addEventListener('fetch',e=>{if(e.request.mode==='navigate')e.respondWith(fetch(e.request).catch(()=>new Response('<meta name=viewport content=width=device-width><body style=background:#14141a;color:white;text-align:center;font:18px\x20system-ui><h1>SquadRoom</h1><p>You are offline.</p><a style=color:white href=/>Try again</a>',{headers:{'Content-Type':'text/html'}})))})",{headers:{'Content-Type':'application/javascript','Cache-Control':'no-cache'}})
 if(path==='/icon192.png')return new Response(Uint8Array.from(atob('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'),c=>c.charCodeAt(0)),{headers:{'Content-Type':'image/png'}})
 if(path==='/icon512.png')return new Response(Uint8Array.from(atob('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7XT8K2zkUOBrt331vPPmqz8/NsH79z2Hj+SGhxPJhApmqj0TRACU0nEDgk9/+vyl5y/pmD79i1/6SupILx3/alFn8vT19bW2tZ74qVUnFuiam2PFExpQeWoo0BJvvvvuO//yLz/+1JPP7N+/P5VKM8FbcgRA6RUHBH19fb4fxGJNQRBEo1HetdVlWVY+nx8eznUtX/bEE99JJhOGNPzgJDPzqhpU7evVmm1bbsHrHxiIRiO5XK65uZkJ3nIgAMpItSxBEAhh0PGvBaYppBSDg4Nt7a3f+97fffrT5xuGkUlnbv7i31CgqzVqIZba3MuLUiYEALSjhgKDg4PXXLt6+fLP3nD9X6fTzMxDRwQAdGSaIghkPp83TVNKSYEOeuI4aOhI9fSj0ehxhzoAWiEAoC929kJzpT82HQBQFwgAANAUAQAAmiIAAEBTBAAAaIoAAABNEQAAoCkCAAA0RQAAgKYIAADQFAEAAJoiAABAUwQAAGiKAAAATREAAKApAgAANEUAAICmCAAA0BQBAACaIgAAQFMEAABoigAAAE0RAACgKQIAADRFAACApggAANAUAQAAmiIAAEBTBAAAaIoAAABNEQAAoCkCAAA0RQAAgKYIAADQFAEAAJoiAABAUwQAAGiKAAAATREAAKApAgAANEUAAICmCAAA0BQBAACaIgAAQFMEAABoigAAAE0RAACgKQIAADRFAACApggAANAUAQAAmiIAAEBTBAAAaIoAAABNEQAAoCkCAAA0RQAAgKYIAADQFAEAAJoiAABAUwQAAGiKAAAATREAAKApAgAANEUAAICmCAAA0BQBAACaIgAAQFMEAABoigAAAE0RAACgKQIAADRFAACApggAANAUAQAAmiIAAEBTBAAAaIoAAABNEQAAoCkCAAA0RQAAgKYIAADQFAEAAJoiAABAUwQAAGiKAAAATREAAKApAgAANEUAAICmCAAA0BQBAACa+j8ADAmHkMskxQAAAABJRU5ErkJggg=='),c=>c.charCodeAt(0)),{headers:{'Content-Type':'image/png'}})

 if(path==='/'&&req.method==='GET')return new Response(html,{headers:{'content-type':'text/html;charset=utf-8','Cache-Control':'no-cache',...secH}})
 if(path==='/public-rooms'&&req.method==='GET'){if(!rateOk(req,'pub',35,30000))return fail('Slow down',429)
  if(!DB)return json({rooms:[]})
  try{
   const now=Date.now()
   const rows=await DB.prepare('SELECT code,state FROM lounges WHERE expires>? LIMIT 40').bind(now).all()
   const rooms=[]
   for(const r of (rows.results||[])){
    try{
     const st=JSON.parse(r.state)
     if(st.isPublic&&!st.locked&&st.people?.length>0&&st.people.length<30){
      const seated=(st.seats||[]).filter(Boolean).length||1
      rooms.push({code:r.code,title:st.stageTitle||(st.people[0]?.name+"'s Live Group"),host:st.people[0]?.name||'Host',hostPro:!!st.people[0]?.pro,viewers:st.people.length,seated,waiting:(st.seatQueue||[]).length,mode:st.mode})
     }
    }catch{}
   }
   rooms.sort((a,b)=>(Number(b.hostPro)-Number(a.hostPro))||(b.viewers-a.viewers))
   return json({rooms})
  }catch{return json({rooms:[]})}
 }
 if(path==='/privacy'&&req.method==='GET')return legalPage('Privacy Policy','<p>SquadRoom respects your privacy and collects only what is required to run rooms, accounts, and optional Pro passes.</p><h2>Information We Collect</h2><ul><li>Account details you choose to share (name, email, avatar/profile photo via Google Sign-In or email signup).</li><li>Temporary room chat, game state, and uploaded watch-party files (automatically expired and deleted).</li><li>UPI UTR reference numbers submitted by you solely to verify SquadRoom Pro activation.</li></ul><h2>Camera, Microphone & Screen Share</h2><p>Audio, video, and screen sharing run peer-to-peer via WebRTC. SquadRoom does not record or store your calls.</p><h2>Contact</h2><p>For data deletion or support, contact the SquadRoom admin through your account email.</p>')
 if(path==='/terms'&&req.method==='GET')return legalPage('Terms of Service','<p>By using SquadRoom, you agree to use rooms, calls, and watch parties responsibly and lawfully.</p><ul><li>Do not upload illegal, copyrighted without permission, or abusive content.</li><li>Room hosts can lock rooms, remove participants, or manage stage seats at their discretion.</li><li>SquadRoom Pro benefits remain active for the purchased duration (7 or 30 days) on your signed-in account.</li></ul>')
 if(path==='/refund'&&req.method==='GET')return legalPage('Refund & Cancellation Policy','<p>SquadRoom Pro is a prepaid digital pass (Weekly ₹19 or Monthly ₹49) with no auto-debit or recurring charge.</p><ul><li>Because UPI payments are verified manually, if your payment is rejected or mistakenly sent twice, contact support with your 12-digit UTR for a full UPI refund within 48 hours.</li><li>Once a Pro pass is activated on your account, it expires automatically at the end of the period with zero automatic renewal.</li></ul>')
 if(path==='/.well-known/assetlinks.json'&&req.method==='GET'){
  const pkg=env.ANDROID_PACKAGE||'',sha=env.ANDROID_SHA256||''
  const arr=pkg&&sha?[{relation:['delegate_permission/common.handle_all_urls'],target:{namespace:'android_app',package_name:pkg,sha256_cert_fingerprints:sha.split(',').map(s=>s.trim()).filter(Boolean)}}]:[]
  return Response.json(arr,{headers:{'Cache-Control':'public, max-age=3600',...secH}})
 }
 if(!ready){
 for(const schema of [
  'callbuf(k TEXT PRIMARY KEY,payload TEXT,expires INTEGER)',
  'lounges (code TEXT PRIMARY KEY, state TEXT, rev INTEGER, expires INTEGER)',
  'members (email TEXT PRIMARY KEY,name TEXT,avatar INTEGER,salt TEXT,hash TEXT,attempts INTEGER,blocked INTEGER,photo TEXT,pid TEXT,photo_v INTEGER,xp INTEGER,streak INTEGER,last_day TEXT,pro_until INTEGER,ref_code TEXT,referred_by TEXT,ref_count INTEGER,trial_used INTEGER,banned INTEGER,theme TEXT,created_at INTEGER)',
  'sessions(token TEXT PRIMARY KEY,email TEXT,until INTEGER)',
  'films(key TEXT PRIMARY KEY,room TEXT,owner TEXT,size INTEGER,mime TEXT,parts INTEGER,expires INTEGER)',
  'payments(id TEXT PRIMARY KEY,email TEXT,name TEXT,plan TEXT,amount INTEGER,utr TEXT UNIQUE,status TEXT,created_at INTEGER,resolved_at INTEGER)',
  'settings(k TEXT PRIMARY KEY,v TEXT)'
 ])await DB.prepare('CREATE TABLE IF NOT EXISTS '+schema).bind().run()
 for(const col of ['photo TEXT','pid TEXT','photo_v INTEGER','xp INTEGER','streak INTEGER','last_day TEXT','pro_until INTEGER','ref_code TEXT','referred_by TEXT','ref_count INTEGER','trial_used INTEGER','banned INTEGER','theme TEXT','created_at INTEGER','bio TEXT','vibe TEXT','frame TEXT']){
  try{await DB.prepare('ALTER TABLE members ADD COLUMN '+col).bind().run()}catch{}
 }
 ready=true
 }
 if(path==='/admin'&&req.method==='GET')return new Response(adminHtml,{headers:{'content-type':'text/html;charset=utf-8','Cache-Control':'no-cache',...secH}})
 if(path.startsWith('/dp/')&&req.method==='GET'){
  const pid=path.slice(4).replace(/[^A-Za-z0-9_-]/g,'')
  if(!pid||!DB)return new Response('Not found',{status:404})
  const row=await DB.prepare('SELECT photo FROM members WHERE pid=?').bind(pid).first()
  const m=row?.photo?.match(/^data:(image\/(?:jpeg|webp|png));base64,([A-Za-z0-9+/=]+)$/)
  if(!m)return new Response('Not found',{status:404})
  const bin=Uint8Array.from(atob(m[2]),c=>c.charCodeAt(0))
  return new Response(bin,{headers:{'Content-Type':m[1],'Cache-Control':'public, max-age=31536000, immutable',...secH}})
 }
 if(path==='/pro-config'&&req.method==='GET'){
  const cfg=await getSettings(DB,env)
  return json({
   upiId:cfg.upiId,upiName:cfg.upiName,customQr:cfg.customQr||'',
   offerBanner:cfg.offerBanner||'',announceBanner:cfg.announceBanner||'',
   trialDays:Number(cfg.trialDays||0),trialPrice:Number(cfg.trialPrice??1),
   hasCoupon:!!(cfg.couponCode&&Number(cfg.couponPct)>0),
   freeUploadMb:Number(cfg.freeUploadMb||100),proUploadMb:Number(cfg.proUploadMb||1024),
   freeRoomCap:Number(cfg.freeRoomCap||4),proRoomCap:Number(cfg.proRoomCap||12),
   freeQueueCap:Number(cfg.freeQueueCap||3),proQueueCap:Number(cfg.proQueueCap||25),
   refNeed:Number(cfg.refNeed||3),refDays:Number(cfg.refDays||3),
   plans:(cfg.plans||defaultSettings.plans).filter(p=>p.enabled!==false)
  })
 }
 if(path==='/pro/my-payments'&&req.method==='GET'){
  const u=await getSessionMember(req,DB)
  if(!u)return fail('Sign in required',401)
  const r=await DB.prepare('SELECT id,plan,amount,utr,status,created_at,resolved_at FROM payments WHERE email=? ORDER BY created_at DESC LIMIT 8').bind(u.email).all()
  return json({payments:r.results||[],user:userView(u,env)})
 }
 if(path==='/admin/overview'&&req.method==='GET'){
  const u=await getSessionMember(req,DB)
  if(!u||!isAdmin(u.email,env))return fail('Admin access only. Sign in with your Admin Gmail on SquadRoom first.',403)
  const now=Date.now()
  const cfg=await getSettings(DB,env,true)
  const usersCnt=(await DB.prepare('SELECT COUNT(*) as n FROM members').bind().first())?.n||0
  const proCnt=(await DB.prepare('SELECT COUNT(*) as n FROM members WHERE COALESCE(pro_until,0)>?').bind(now).first())?.n||0
  const rev=(await DB.prepare("SELECT COALESCE(SUM(amount),0) as s FROM payments WHERE status='approved'").bind().first())?.s||0
  const pending=(await DB.prepare("SELECT id,email,name,plan,amount,utr,status,created_at FROM payments WHERE status='pending' ORDER BY created_at DESC LIMIT 50").bind().all()).results||[]
  const recent=(await DB.prepare("SELECT id,email,name,plan,amount,utr,status,created_at,resolved_at FROM payments WHERE status!='pending' ORDER BY resolved_at DESC LIMIT 25").bind().all()).results||[]
  const uRows=(await DB.prepare('SELECT email,name,avatar,photo,pid,photo_v,xp,streak,pro_until,ref_count,trial_used,banned FROM members ORDER BY COALESCE(pro_until,0) DESC, COALESCE(xp,0) DESC LIMIT 200').bind().all()).results||[]
  const users=uRows.map(r=>({email:r.email,name:r.name,photo:publicPhoto(r),xp:Number(r.xp||0),streak:Number(r.streak||0),pro:Number(r.pro_until||0)>now,pro_until:Number(r.pro_until||0),ref_count:Number(r.ref_count||0),trial_used:Number(r.trial_used||0)===1,banned:Number(r.banned||0)===1}))
  const rRows=(await DB.prepare('SELECT code,state,expires FROM lounges WHERE expires>? ORDER BY expires DESC LIMIT 50').bind(now).all()).results||[]
  const rooms=[]
  for(const rr of rRows){
   try{const st=JSON.parse(rr.state);if(st.people?.length)rooms.push({code:rr.code,mode:st.mode,people:st.people.length,host:st.people[0]?.name||'Host',isPublic:!!st.isPublic,expires:rr.expires})}catch{}
  }
  return json({stats:{users:usersCnt,proUsers:proCnt,pendingCount:pending.length,revenue:rev,liveRooms:rooms.length},pending,recent,settings:cfg,users,rooms})
 }
 if((path==='/auth/google'||path==='/auth/google/callback')&&req.method==='GET')return googleAuth(req,DB,env,url,path)
 if(/^\/(part|film)\//.test(path))return media(req,DB,BUCKET,url)
 if(req.method!=='POST'||req.headers.get('content-type')!=='application/json')return fail('Invalid request')
 if(['/signup','/login','/logout','/me'].includes(path)){if(['/signup','/login'].includes(path)&&!rateOk(req,'auth',20,60000))return fail('Too many attempts. Wait a minute.',429);let result=await auth(req,DB,env,path);return path==='/me'?json({user:result}):result}
 if(path==='/profile'){
  if(!rateOk(req,'prof',25,60000))return fail('Slow down',429)
  const u=await getSessionMember(req,DB)
  if(!u)return fail('Sign in to edit profile',401)
  const body=await req.json()
  const isPro=Number(u.pro_until||0)>Date.now()
  let nextName=u.name,nextAv=Number(u.avatar)||0,nextPhoto=u.photo||'',nextVer=Number(u.photo_v||0)
  let nextTheme=u.theme||'aurora',nextFrame=u.frame||'none',nextBio=u.bio||'',nextVibe=u.vibe||''
  if(typeof body.name==='string'){const n=body.name.trim().slice(0,20);if(n.length>=1)nextName=n}
  if(Number.isInteger(body.avatar)&&body.avatar>=0&&body.avatar<=5)nextAv=body.avatar
  if(typeof body.bio==='string')nextBio=body.bio.trim().slice(0,60)
  if(typeof body.vibe==='string'){
   if(!body.vibe.trim())nextVibe=''
   else if(isPro)nextVibe=body.vibe.trim().slice(0,20)
  }
  if(typeof body.theme==='string'&&['aurora','stars','obsidian','sunset','gold'].includes(body.theme)){
   if(body.theme==='aurora'||isPro)nextTheme=body.theme
  }
  if(typeof body.frame==='string'&&['none','gold','aurora','orbit','ember'].includes(body.frame)){
   if(body.frame==='none'||isPro)nextFrame=body.frame
  }
  if(body.photo===''){nextPhoto='';nextVer=Date.now()}
  else if(typeof body.photo==='string'){
   if(!/^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/.test(body.photo)||body.photo.length>56000)return fail('Photo too large or invalid format')
   nextPhoto=body.photo;nextVer=Date.now()
  }
  await DB.prepare('UPDATE members SET name=?,avatar=?,photo=?,photo_v=?,theme=?,frame=?,bio=?,vibe=? WHERE email=?').bind(nextName,nextAv,nextPhoto,nextVer,nextTheme,nextFrame,nextBio,nextVibe,u.email).run()
  const updated=await DB.prepare('SELECT * FROM members WHERE email=?').bind(u.email).first()
  return json({user:userView(updated,env)})
 }
 if(path==='/xp'){
  if(!rateOk(req,'xp',40,60000))return json({ok:true})
  const u=await getSessionMember(req,DB)
  if(!u)return json({ok:false})
  const body=await req.json().catch(()=>({}))
  const base=Math.max(1,Math.min(25,Math.floor(Number(body.pts)||0)))
  const pts=Number(u.pro_until||0)>Date.now()?base*2:base
  const nextXp=Number(u.xp||0)+pts
  await DB.prepare('UPDATE members SET xp=? WHERE email=?').bind(nextXp,u.email).run()
  return json({ok:true,xp:nextXp,streak:Number(u.streak||0)})
 }
 if(path==='/pro/check-coupon'){
  const cfg=await getSettings(DB,env)
  const body=await req.json()
  const code=String(body.code||'').trim().toUpperCase()
  if(!cfg.couponCode||!Number(cfg.couponPct)||code!==cfg.couponCode.toUpperCase())return fail('Invalid or expired promo code')
  return json({ok:true,code:cfg.couponCode,pct:Number(cfg.couponPct)})
 }
 if(path==='/pro/start-trial'){
  if(!rateOk(req,'trial',5,60000))return fail('Slow down',429)
  const u=await getSessionMember(req,DB)
  if(!u)return fail('Sign in first to start your Trial.',401)
  const cfg=await getSettings(DB,env)
  const days=Number(cfg.trialDays||0),tPrice=Number(cfg.trialPrice??1)
  if(days<=0)return fail('Trial is not active right now.')
  if(tPrice>0)return fail('Pay ₹'+tPrice+' via UPI to verify and activate your '+days+'-day trial.')
  if(Number(u.trial_used||0)===1)return fail('You have already used your trial on this account.')
  const now=Date.now()
  const nextUntil=Math.max(now,Number(u.pro_until||0))+days*86400000
  await DB.prepare('UPDATE members SET pro_until=?,trial_used=1 WHERE email=?').bind(nextUntil,u.email).run()
  const updated=await DB.prepare('SELECT * FROM members WHERE email=?').bind(u.email).first()
  return json({ok:true,days,user:userView(updated,env,now)})
 }
 if(path==='/pro/submit'){
  if(!rateOk(req,'prosub',8,60000))return fail('Too many submissions. Wait a minute.',429)
  const u=await getSessionMember(req,DB)
  if(!u)return fail('Sign in first so Pro stays saved to your account.',401)
  const cfg=await getSettings(DB,env)
  if(!cfg.upiId&&!cfg.customQr)return fail('UPI payments are not configured yet.')
  const body=await req.json()
  let planId='',finalAmt=0
  if(body.plan==='trial'){
   const days=Number(cfg.trialDays||0),tPrice=Number(cfg.trialPrice??1)
   if(days<=0||tPrice<=0)return fail('UPI trial is not enabled right now.')
   if(Number(u.trial_used||0)===1)return fail('Trial can only be used once per account.')
   const pendT=await DB.prepare("SELECT id FROM payments WHERE email=? AND plan='trial' AND status='pending'").bind(u.email).first()
   if(pendT)return fail('Your ₹'+tPrice+' trial UTR is already submitted and pending approval.')
   planId='trial';finalAmt=tPrice
  }else{
   const plan=(cfg.plans||defaultSettings.plans).find(x=>x.id===body.plan&&x.enabled!==false)
   if(!plan)return fail('Choose a valid plan')
   planId=plan.id;finalAmt=Number(plan.price)
   const cp=String(body.coupon||'').trim().toUpperCase()
   if(cp&&cfg.couponCode&&cp===cfg.couponCode.toUpperCase()&&Number(cfg.couponPct)>0){
    finalAmt=Math.max(1,Math.round(finalAmt*(100-Number(cfg.couponPct))/100))
   }
  }
  const utr=String(body.utr||'').trim().toUpperCase().replace(/[^A-Z0-9]/g,'')
  if(utr.length<10||utr.length>22)return fail('Enter a valid 12-digit UPI UTR / Reference number')
  const exists=await DB.prepare('SELECT id FROM payments WHERE utr=?').bind(utr).first()
  if(exists)return fail('This UTR number has already been submitted.')
  const pid=uid(),now=Date.now()
  await DB.prepare('INSERT INTO payments(id,email,name,plan,amount,utr,status,created_at,resolved_at) VALUES(?,?,?,?,?,?,?,?,0)').bind(pid,u.email,u.name,planId,finalAmt,utr,'pending',now).run()
  return json({ok:true,id:pid})
 }
 if(path==='/admin/settings'){
  const u=await getSessionMember(req,DB)
  if(!u||!isAdmin(u.email,env))return fail('Admin access only',403)
  const body=await req.json()
  const cur=await getSettings(DB,env,true)
  const next={...cur}
  if(typeof body.upiId==='string')next.upiId=body.upiId.trim().slice(0,100)
  if(typeof body.upiName==='string')next.upiName=body.upiName.trim().slice(0,60)||'SquadRoom'
  if(typeof body.customQr==='string'){
   if(body.customQr==='')next.customQr=''
   else if(/^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/.test(body.customQr)&&body.customQr.length<=90000)next.customQr=body.customQr
  }
  if(typeof body.offerBanner==='string')next.offerBanner=body.offerBanner.trim().slice(0,120)
  if(typeof body.announceBanner==='string')next.announceBanner=body.announceBanner.trim().slice(0,140)
  if(body.trialDays!==undefined)next.trialDays=Math.max(0,Math.min(30,Math.floor(Number(body.trialDays)||0)))
  if(body.trialPrice!==undefined)next.trialPrice=Math.max(0,Math.min(99,Math.floor(Number(body.trialPrice)||0)))
  if(typeof body.couponCode==='string')next.couponCode=body.couponCode.trim().toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,16)
  if(body.couponPct!==undefined)next.couponPct=Math.max(0,Math.min(80,Math.floor(Number(body.couponPct)||0)))
  if(body.freeUploadMb!==undefined)next.freeUploadMb=Math.max(10,Math.min(500,Math.floor(Number(body.freeUploadMb)||100)))
  if(body.proUploadMb!==undefined)next.proUploadMb=Math.max(100,Math.min(1024,Math.floor(Number(body.proUploadMb)||1024)))
  if(body.freeRoomCap!==undefined)next.freeRoomCap=Math.max(2,Math.min(12,Math.floor(Number(body.freeRoomCap)||4)))
  if(body.proRoomCap!==undefined)next.proRoomCap=Math.max(4,Math.min(30,Math.floor(Number(body.proRoomCap)||12)))
  if(body.freeQueueCap!==undefined)next.freeQueueCap=Math.max(1,Math.min(20,Math.floor(Number(body.freeQueueCap)||3)))
  if(body.proQueueCap!==undefined)next.proQueueCap=Math.max(5,Math.min(50,Math.floor(Number(body.proQueueCap)||25)))
  if(body.refNeed!==undefined)next.refNeed=Math.max(1,Math.min(20,Math.floor(Number(body.refNeed)||3)))
  if(body.refDays!==undefined)next.refDays=Math.max(1,Math.min(30,Math.floor(Number(body.refDays)||3)))
  if(Array.isArray(body.plans)&&body.plans.length){
   next.plans=body.plans.slice(0,4).map(p=>({
    id:String(p.id||'plan').replace(/[^a-z0-9]/g,'').slice(0,12)||'plan',
    label:String(p.label||'Pro Plan').trim().slice(0,24),
    days:Math.max(1,Math.min(365,Math.floor(Number(p.days)||30))),
    price:Math.max(1,Math.min(9999,Math.floor(Number(p.price)||49))),
    mrp:Math.max(1,Math.min(9999,Math.floor(Number(p.mrp)||99))),
    tag:String(p.tag||'').trim().slice(0,18),
    enabled:p.enabled!==false
   }))
  }
  await DB.prepare("INSERT OR REPLACE INTO settings(k,v) VALUES('app',?)").bind(JSON.stringify(next)).run()
  cfgCache=next;cfgCacheAt=Date.now()
  return json({ok:true,settings:next})
 }
 if(path==='/admin/review'){
  const u=await getSessionMember(req,DB)
  if(!u||!isAdmin(u.email,env))return fail('Admin access only',403)
  const body=await req.json()
  const pay=await DB.prepare('SELECT * FROM payments WHERE id=?').bind(String(body.id||'')).first()
  if(!pay)return fail('Payment not found')
  if(pay.status!=='pending')return fail('Already processed')
  const now=Date.now()
  if(body.action==='approve'){
   const cfg=await getSettings(DB,env)
   const isTr=pay.plan==='trial'
   const days=isTr?(Number(cfg.trialDays)||3):((cfg.plans||defaultSettings.plans).find(x=>x.id===pay.plan)?.days||30)
   const target=await DB.prepare('SELECT pro_until FROM members WHERE email=?').bind(pay.email).first()
   const nextUntil=Math.max(now,Number(target?.pro_until||0))+days*86400000
   if(isTr)await DB.prepare('UPDATE members SET pro_until=?,trial_used=1 WHERE email=?').bind(nextUntil,pay.email).run()
   else await DB.prepare('UPDATE members SET pro_until=? WHERE email=?').bind(nextUntil,pay.email).run()
   await DB.prepare("UPDATE payments SET status='approved',resolved_at=? WHERE id=?").bind(now,pay.id).run()
   return json({ok:true,pro_until:nextUntil})
  }else if(body.action==='reject'){
   await DB.prepare("UPDATE payments SET status='rejected',resolved_at=? WHERE id=?").bind(now,pay.id).run()
   return json({ok:true})
  }
  return fail('Invalid action')
 }
 if(path==='/admin/grant'){
  const u=await getSessionMember(req,DB)
  if(!u||!isAdmin(u.email,env))return fail('Admin access only',403)
  const body=await req.json()
  const targetEmail=String(body.email||'').trim().toLowerCase()
  const days=Math.max(0,Math.min(365,Math.floor(Number(body.days)||0)))
  const target=await DB.prepare('SELECT email,pro_until FROM members WHERE email=?').bind(targetEmail).first()
  if(!target)return fail('No user found with that email')
  const now=Date.now()
  const nextUntil=days===0?0:Math.max(now,Number(target.pro_until||0))+days*86400000
  await DB.prepare('UPDATE members SET pro_until=? WHERE email=?').bind(nextUntil,targetEmail).run()
  return json({ok:true,pro_until:nextUntil})
 }
 if(path==='/admin/user-action'){
  const u=await getSessionMember(req,DB)
  if(!u||!isAdmin(u.email,env))return fail('Admin access only',403)
  const body=await req.json()
  const email=String(body.email||'').trim().toLowerCase()
  if(body.action==='ban'){
   if(isAdmin(email,env))return fail('Cannot ban an admin account')
   await DB.prepare('UPDATE members SET banned=1 WHERE email=?').bind(email).run()
   await DB.prepare('DELETE FROM sessions WHERE email=?').bind(email).run()
  }else if(body.action==='unban'){
   await DB.prepare('UPDATE members SET banned=0 WHERE email=?').bind(email).run()
  }else if(body.action==='resetTrial'){
   await DB.prepare('UPDATE members SET trial_used=0 WHERE email=?').bind(email).run()
  }else return fail('Invalid action')
  return json({ok:true})
 }
 if(path==='/admin/close-room'){
  const u=await getSessionMember(req,DB)
  if(!u||!isAdmin(u.email,env))return fail('Admin access only',403)
  const body=await req.json()
  const code=String(body.code||'').trim().toUpperCase()
  await DB.prepare('DELETE FROM lounges WHERE code=?').bind(code).run()
  await DB.prepare('UPDATE films SET expires=0 WHERE room=?').bind(code).run()
  return json({ok:true})
 }
 if(!rateOk(req,'room',120,10000))return fail('Too many requests. Slow down.',429)
 const raw=await req.text()
 if(raw.length>160000)return fail('Too large')
 const {op,id,data:d,name,room,round}=JSON.parse(raw)
 if(typeof id!=='string'||typeof room!=='string'||!/^[a-f0-9-]{36}$/.test(id)||!/^([A-Z0-9]{4,8})$/.test(room))return fail('Enter a valid 4–8 character room code')
 if(!DB)return fail('Room storage unavailable')
 const now=Date.now()
 if(op!=='packet'&&raw.length>40000)return fail('Too large')
 if(op==='create')await DB.prepare('DELETE FROM callbuf WHERE expires<?').bind(now).run()
 if(op==='create')await cleanup(DB,BUCKET)
 if(op==='create')await DB.prepare('DELETE FROM lounges WHERE expires<?').bind(now).run()
 for(let retry=0;retry<5;retry++){
 let row=await DB.prepare('SELECT state,rev FROM lounges WHERE code=? AND expires>?').bind(room,now).first()
 if(op==='create'&&row)return fail('Try creating again')
 if(!row&&op!=='create')return fail('Room missing or expired')
 const s=row?JSON.parse(row.state):{people:[],chat:[],signals:[],locked:false,banned:[]}
 if(!row)reset(s,modes.includes(d)?d:modes[0])
 let p=s.people.find(a=>a.id===id)
 const existing=!!p; if(!p){
 if(!['create','join'].includes(op)||s.locked||s.banned.includes(id))return fail('Room closed or access removed')
 const cfg=await getSettings(DB,env)
 const cap=s.mode===modes[7]?30:(s.people[0]?.pro?Number(cfg.proRoomCap||12):Number(cfg.freeRoomCap||4))
 if(s.people.length>=cap)return fail(s.people[0]?.pro?'Room is full':'Free rooms fit '+cap+' people. Upgrade to Pro for up to '+cfg.proRoomCap+' people!')
 const user=await auth(req,DB,env,'/room')
 if(op==='create'&&room.length<8&&!user?.pro)return fail('Custom short room codes require SquadRoom Pro.')
 p={id,avatar:user?.avatar??-1,photo:user?.photo||'',pro:!!user?.pro,frame:user?.pro?(user.frame||'gold'):'none',theme:user?.theme||'aurora',bio:user?.bio||'',vibe:user?.pro?(user.vibe||''):'',xp:Number(user?.xp||0),streak:Number(user?.streak||0),name:user?.name||String(name||'Guest').trim().slice(0,20)||'Guest',key:crypto.randomUUID(),last:0}
 s.people.push(p)
 if(p.pro)s.entry={id:uid().slice(0,8),name:p.name,photo:p.photo,avatar:p.avatar,frame:p.frame,vibe:p.vibe,t:now}
 }
 for(const u of s.people)if(u.call&&now-u.call.time>90000)delete u.call
 const host=s.people[0]===p
 if(s.mode===modes[7]){
  if(!Array.isArray(s.seats)||s.seats.length!==6)s.seats=Array(6).fill(null)
  if(!Array.isArray(s.seatQueue))s.seatQueue=[]
  const validKeys=new Set(s.people.map(x=>x.key))
  s.seats=s.seats.map(k=>k&&validKeys.has(k)?k:null)
  if(s.people[0]&&s.seats[0]!==s.people[0].key){
   const hk=s.people[0].key
   s.seats=s.seats.map(k=>k===hk?null:k)
   s.seats[0]=hk
  }
  s.seatQueue=s.seatQueue.filter(q=>validKeys.has(q.key)&&!s.seats.includes(q.key))
 }
 if(op==='sync'||op==='join'&&existing){
 const {signals,banned,people,...rest}=s
 const typing=Object.entries(s.typing||{}).filter(([k,v])=>k!==p.key&&now-v.t<4500).map(([,v])=>v.name)
 return json({...rest,typing,people:people.map(({name,key,avatar,photo,pro,frame,theme,bio,vibe,xp,streak,camera,call})=>({name,key,avatar,photo:photo||'',pro:!!pro,frame:frame||'none',theme:theme||'aurora',bio:bio||'',vibe:vibe||'',xp:xp||0,streak:streak||0,camera,call})),me:p.key,signals:signals.filter(x=>x.to===p.key&&now-x.t<60000),now})
 }
 if(op==='packet'){
 const target=s.people.find(a=>a.key===d.to)
 if(!p.call?.pub||!target?.call?.pub||target===p||s.people.filter(a=>a.call).length!==2||p.call.sid!==d.sid||typeof d.blob!=='string'||d.blob.length>140000||!Number.isSafeInteger(d.seq))return fail('Backup unavailable')
 const k=room+p.key
 const old=await DB.prepare('SELECT payload FROM callbuf WHERE k=? AND expires>?').bind(k,now).first()
 let list=old?JSON.parse(old.payload).filter(a=>a.sid===d.sid&&a.t>now-2200).slice(-1):[]
 if(list.length&&now-list[0].t<280)return fail('Slow down')
 list.push({sid:d.sid,seq:d.seq,t:now,blob:d.blob})
 await DB.prepare('INSERT OR REPLACE INTO callbuf VALUES(?,?,?)').bind(k,JSON.stringify(list),now+4000).run()
 const other=await DB.prepare('SELECT payload FROM callbuf WHERE k=? AND expires>?').bind(room+target.key,now).first()
 return json({packets:other?JSON.parse(other.payload).filter(a=>a.sid===target.call.sid):[]})
 }
 if(op==='upload'&&s.mode===modes[5]){
 const mime=typeof d.mime==='string'&&/^(video|audio)\//.test(d.mime)?d.mime:'video/mp4';if(!BUCKET)return fail('Backblaze B2 / R2 storage not connected');const cfg=await getSettings(DB,env);const maxMb=p.pro?Number(cfg.proUploadMb||1024):Number(cfg.freeUploadMb||100);const maxSz=maxMb*1048576;if(!Number.isInteger(d.size)||d.size<1||d.size>maxSz)return fail(p.pro?'Choose a video or audio file up to '+maxMb+' MB':'Free cloud uploads are up to '+maxMb+' MB. Upgrade to Pro for '+cfg.proUploadMb+' MB or use Local File Sync (4K)!')
 await cleanup(DB,BUCKET)
 const key=uid()
 if((await DB.prepare('SELECT count(*) as n FROM films WHERE room=? AND expires>?').bind(room,now).first()).n>=3)return fail('Finish your current upload or wait for it to expire.')
 await DB.prepare('INSERT INTO films VALUES(?,?,?,?,?,0,?)').bind(key,room,id,d.size,mime,now+3600000).run()
 return json({key})
 }
 if(now-p.last<120&&!['video','leave','signal','draw','cam','publish','callState','hang','react','typing','seatReq','seatCancel','seatApprove','seatReject','seatKick','seatLock','publicToggle','stageTitle','localFilm','queueAdd','queueNext','queueRemove','pollCreate','pollVote','pollClose','ambience'].includes(op))return fail('Try again in a moment')
 p.last=now
 if(op==='chat'){
 const text=typeof d==='string'?d.trim().slice(0,450):typeof d?.text==='string'?d.text.trim().slice(0,450):''
 const img=typeof d?.img==='string'&&/^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/.test(d.img)&&d.img.length<=34000?d.img:''
 const reply=d?.reply&&typeof d.reply.name==='string'?{name:d.reply.name.slice(0,24),text:String(d.reply.text||'Photo').slice(0,80)}:null
 if(!text&&!img)return fail('Empty message')
 const item={id:uid().slice(0,8),key:p.key,name:p.name,avatar:p.avatar,photo:p.photo||'',pro:!!p.pro,frame:p.frame||'none',vibe:p.vibe||'',text,t:now}
 if(img)item.img=img
 if(reply)item.reply=reply
 s.chat.push(item);s.chat=s.chat.slice(-60)
 // Keep at most 6 images in room state so sync stays lightweight & instant
 let imgs=0;for(let i=s.chat.length-1;i>=0;i--)if(s.chat[i].img&&++imgs>6){delete s.chat[i].img;if(!s.chat[i].text)s.chat[i].text='[Photo expired]'}
 if(s.typing&&s.typing[p.key])delete s.typing[p.key]
 }else if(op==='typing'){
 if(!s.typing)s.typing={}
 if(d)s.typing[p.key]={name:p.name,t:now}
 else delete s.typing[p.key]
 for(const k of Object.keys(s.typing))if(now-s.typing[k].t>4500)delete s.typing[k]
 }else if(op==='leave'||op==='remove'&&host){
 const target=op==='leave'?p:s.people.find(a=>a.key===d&&a!==p)
 if(target){if(op==='remove')s.banned.push(target.id);s.people=s.people.filter(a=>a!==target);if(s.mode===modes[1])reset(s,s.mode)}
 }else if(op==='lock'&&host)s.locked=!s.locked
 else if(op==='seatReq'&&s.mode===modes[7]){
  if(s.seatLocked)return fail('Seats are locked by Admin')
  if(s.seats.includes(p.key))return fail('Already on a seat')
  if(!s.seatQueue.some(q=>q.key===p.key))s.seatQueue.push({key:p.key,name:p.name,avatar:p.avatar,photo:p.photo||'',pro:!!p.pro,frame:p.frame||'none',vibe:p.vibe||'',t:now})
 }else if(op==='seatCancel'&&s.mode===modes[7]){
  s.seatQueue=s.seatQueue.filter(q=>q.key!==p.key)
  if(!host){s.seats=s.seats.map(k=>k===p.key?null:k);if(p.call)delete p.call}
 }else if(op==='seatApprove'&&host&&s.mode===modes[7]){
  const target=s.people.find(a=>a.key===d?.key)
  if(!target)return fail('User left the room')
  if(s.seats.includes(target.key))return fail('Already seated')
  let slot=Number.isInteger(d?.slot)&&d.slot>0&&d.slot<6&&!s.seats[d.slot]?d.slot:s.seats.findIndex((k,i)=>i>0&&!k)
  if(slot<1)return fail('All seats are full! Remove someone first.')
  s.seats[slot]=target.key
  s.seatQueue=s.seatQueue.filter(q=>q.key!==target.key)
 }else if(op==='seatReject'&&host&&s.mode===modes[7]){
  s.seatQueue=s.seatQueue.filter(q=>q.key!==d)
 }else if(op==='seatKick'&&host&&s.mode===modes[7]){
  s.seats=s.seats.map((k,i)=>i>0&&k===d?null:k)
  const target=s.people.find(a=>a.key===d);if(target?.call)delete target.call
 }else if(op==='seatLock'&&host&&s.mode===modes[7]){
  s.seatLocked=!s.seatLocked
 }else if(op==='publicToggle'&&host){
  s.isPublic=!s.isPublic
 }else if(op==='stageTitle'&&host&&typeof d==='string'){
  s.stageTitle=d.trim().slice(0,50)
 }
 else if(op==='mode'&&host&&modes.includes(d))reset(s,d)
 else if(op==='callState'&&typeof d.sid==='string'&&/^[a-f0-9]{4,40}$/.test(d.sid)){
 if(s.mode===modes[7]&&!host&&!(s.seats||[]).includes(p.key))return fail('Ask Admin for a seat first');const maxCall=(s.mode===modes[7]||s.people[0]?.pro||p.pro)?6:4;if(!p.call&&s.people.filter(x=>x.call).length>=maxCall)return fail('Call full')
 p.call={pub:typeof d.pub==='string'?d.pub.slice(0,100):'',sid:d.sid,began:p.call?.sid===d.sid?p.call.began:now,time:now,camera:!!d.camera,muted:!!d.muted,sharing:!!d.sharing}
 }else if(op==='hang'){if(p.call?.sid===d.sid)delete p.call}
 else if(op==='ambience'&&host&&['default','cinema','aurora','sunset','obsidian'].includes(d)){
  if(d!=='default'&&!p.pro)return fail('Host Room Ambience unlocks with SquadRoom Pro.')
  s.ambience=d
 }else if(op==='react'&&Number.isInteger(d)&&d>=0&&d<12){
  if(d>=6&&!p.pro)return fail('VIP Mega Reactions unlock with SquadRoom Pro.')
  s.reaction={i:d,t:now,name:p.name,vip:d>=6}
 }else if(op==='signal'&&p.call&&d.msg.source===p.call.sid&&s.people.some(a=>a.key===d.to&&a.call&&a.call.sid===d.msg.target)){
 s.signals=s.signals.filter(a=>now-a.t<30000).slice(-64);if(JSON.stringify(d.msg).length>16000)return fail('Message too large')
 s.signals.push({from:p.key,to:d.to,msg:d.msg,t:now,key:crypto.randomUUID()})
 }else if(op==='sound'&&Number.isInteger(d)&&d>=0&&d<12){
  if(d>=6&&!p.pro)return fail('VIP Soundboard unlocks with SquadRoom Pro.')
  s.sound={t:now,n:d}
 }
 else if(op==='create'||op==='join'){}
 else if(round!==s.round)return fail('Activity changed')
 else if(s.mode===modes[1]&&op==='play'&&s.people[s.turn]===p&&!s.win&&Number.isInteger(d)&&s.board[d]===''){
 const symbol='XO'[s.turn];s.board[d]=symbol;s.turn=1-s.turn
 if(lines.some(l=>[...l].every(i=>s.board[i]===symbol)))s.win=symbol+' wins!'
 else if(!s.board.includes(''))s.win='Draw!'
 }else if(s.mode===modes[2]&&op==='answer'&&d.q===s.q&&s.q<questions.length&&!(p.key in s.answers)&&[0,1,2].includes(d.i)){
 s.answers[p.key]=d.i;s.scores[p.key]=(s.scores[p.key]||0)+Number(d.i===questions[s.q][4])
 }else if(s.mode===modes[2]&&op==='next'&&host){s.q++;s.answers={}}
 else if(s.mode===modes[3]&&op==='card'&&[0,1,2].includes(d))s.prompt=d===2?'':prompts[d][Math.floor(Math.random()*6)]
 else if(op==='cam')p.camera=!!d
 else if(s.mode===modes[5]&&op==='publish'){
 const f=await DB.prepare('SELECT * FROM films WHERE key=? AND room=? AND owner=? AND expires>?').bind(d.key,room,id,now).first()
 if(!f||f.parts!==Math.ceil(f.size/chunk))return fail('Upload incomplete')
 await DB.prepare('UPDATE films SET expires=? WHERE key=?').bind(now+21600000,f.key).run()
 if(s.film&&s.film.key!==f.key)await DB.prepare('UPDATE films SET expires=0 WHERE key=?').bind(s.film.key).run()
 s.film={key:f.key,name:String(d.name).slice(0,90)};s.video=null
 }else if(s.mode===modes[5]&&op==='localFilm'&&d&&typeof d.name==='string'){
 s.film={key:'local:'+uid(),local:true,name:String(d.name).trim().slice(0,90)||'Local Movie'}
 s.video={time:0,playing:false,rate:1,t:now,by:p.key}
 }else if(s.mode===modes[5]&&op==='yt'&&d&&typeof d.url==='string'){
 const u=d.url.trim(),ytm=u.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/))([a-zA-Z0-9_-]{11})/)
 if(ytm){s.film={key:'yt:'+ytm[1],yt:ytm[1],name:String(d.name||'YouTube Video').slice(0,90)};s.video={time:0,playing:true,rate:1,t:now,by:p.key}}
 else if(/^https?:\/\//i.test(u)){s.film={key:'url:'+uid(),url:u.slice(0,500),name:String(d.name||'Direct Video').slice(0,90)};s.video={time:0,playing:true,rate:1,t:now,by:p.key}}
 else return fail('Paste a valid YouTube or video URL')
 }else if(s.mode===modes[5]&&op==='queueAdd'&&d&&typeof d.url==='string'){
 if(!Array.isArray(s.queue))s.queue=[]
 const cfg=await getSettings(DB,env);const qCap=(p.pro||s.people[0]?.pro)?Number(cfg.proQueueCap||25):Number(cfg.freeQueueCap||3);if(s.queue.length>=qCap)return fail((p.pro||s.people[0]?.pro)?'Queue full (max '+qCap+')':'Free queue holds '+qCap+' videos. Upgrade to Pro for up to '+cfg.proQueueCap+'!')
 const u=d.url.trim(),ytm=u.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/))([a-zA-Z0-9_-]{11})/)
 let item=null
 if(ytm)item={id:uid(),key:'yt:'+ytm[1],yt:ytm[1],name:String(d.name||'YouTube · '+ytm[1]).slice(0,80),by:p.name}
 else if(/^https?:\/\//i.test(u))item={id:uid(),key:'url:'+uid(),url:u.slice(0,500),name:String(d.name||u.split('/').pop()?.split('?')[0]||'Video Link').slice(0,80),by:p.name}
 else return fail('Paste a valid YouTube or video URL')
 if(!s.film){s.film={key:item.key,yt:item.yt,url:item.url,name:item.name};s.video={time:0,playing:true,rate:1,t:now,by:p.key}}
 else s.queue.push(item)
 }else if(s.mode===modes[5]&&op==='queueNext'){
 if(!Array.isArray(s.queue)||!s.queue.length)return fail('Queue is empty')
 const next=s.queue.shift()
 s.film={key:next.key,yt:next.yt,url:next.url,name:next.name}
 s.video={time:0,playing:true,rate:1,t:now,by:p.key}
 }else if(s.mode===modes[5]&&op==='queueRemove'&&Number.isInteger(d)){
 if(Array.isArray(s.queue)&&d>=0&&d<s.queue.length)s.queue.splice(d,1)
 }else if(s.mode===modes[5]&&op==='video'&&s.film&&d.key===s.film.key&&Number.isFinite(d.time))s.video={time:d.time,playing:!!d.playing,rate:Number(d.rate)>0?Math.min(2,Math.max(0.5,Number(d.rate))):1,t:now,by:p.key}
 else if(op==='pollCreate'&&d&&typeof d.q==='string'&&Array.isArray(d.opts)){
 const q=d.q.trim().slice(0,100),opts=d.opts.map(x=>String(x||'').trim().slice(0,50)).filter(Boolean).slice(0,4)
 if(!q||opts.length<2)return fail('Enter a question and at least 2 options')
 s.poll={id:uid(),q,opts,votes:{},by:p.key,byName:p.name,t:now}
 }else if(op==='pollVote'&&s.poll&&Number.isInteger(d)&&d>=0&&d<s.poll.opts.length){
 s.poll.votes[p.key]=d
 }else if(op==='pollClose'&&s.poll&&(host||s.poll.by===p.key)){
 s.poll=null
 }
 else if(s.mode===modes[6]&&op==='draw'&&Array.isArray(d)&&d.length<=600&&d.every(Number.isFinite))s.strokes=s.strokes.slice(-79).concat([d])
 else return fail('Action unavailable')
 const ttl=s.people[0]?.pro?86400000:21600000
 let result=row?await DB.prepare('UPDATE lounges SET state=?,rev=rev+1,expires=? WHERE code=? AND rev=?').bind(JSON.stringify(s),s.people.length?now+ttl:0,room,row.rev).run():await DB.prepare('INSERT INTO lounges VALUES (?,?,1,?)').bind(room,JSON.stringify(s),now+ttl).run()
 if(result.meta.changes){
 if(op==='hang'||op==='leave'||op==='callState'&&!d.pub)await DB.prepare('DELETE FROM callbuf WHERE k=?').bind(room+p.key).run()
 if(!s.people.length||op==='mode')await DB.prepare('UPDATE films SET expires=0 WHERE room=?').bind(room).run()
 if(['publish','leave','mode'].includes(op))await cleanup(DB,BUCKET)
 return json({ok:true})
 }
 }
 return fail('Room busy, retry')
}}
function client(modes,questions){
const $=id=>document.getElementById(id),on=(id,f)=>$(id).onclick=f,esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
let room='',s=null,mode='',timer,busy=false,seen=new Set(),lastSound=Date.now(),audio,local,sharing,peer,other,videoTime=0
let id=crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint8Array(18)),v=>v.toString(16).padStart(2,'0')).join('')
let account=null,lastChat='',chatOpen=false
let name=localStorage.getItem('nick')||'Guest'
const faces=['🐼','🦊','🐧','🐨','🐯','🐸']
function face(p){return faces[p?.avatar]||p?.name?.[0]?.toUpperCase()||'G'}
// Capture referral link (?ref=XXXXXX) in cookie & localStorage so both Google & Email signup pick it up
(()=>{
 const ref=new URLSearchParams(location.search).get('ref')
 if(ref&&/^[A-Za-z0-9]{4,10}$/.test(ref)){
  const clean=ref.toUpperCase()
  localStorage.setItem('sr_ref',clean)
  document.cookie='sr_ref='+clean+'; Path=/; SameSite=Lax; Max-Age=604800'+(location.protocol==='https:'?'; Secure':'')
 }
})()
function frameCls(p){
 const f=p?.pro?(p.frame||'gold'):'none'
 return f&&f!=='none'?' fr-'+f:''
}
function avatarHtml(p,cls='avImg'){
 const fc=frameCls(p)
 if(p?.photo)return '<img class="'+cls+fc+'" src="'+esc(p.photo)+'" referrerpolicy=no-referrer alt="" onerror="this.outerHTML=\''+esc(face(p))+'\'">'
 return '<span class="avTxt '+cls+fc+'">'+esc(face(p))+'</span>'
}
function proTag(p){return p?.pro?' <span class=proTag title="SquadRoom Pro">PRO</span>':''}
function nameHtml(p){return '<span class="'+(p?.pro?'proName':'')+'">'+esc(p?.name||'Guest')+'</span>'+proTag(p)}
function showMiniProfile(u){
 if(!u)return
 const box=$('miniProfBody')
 const thKey=u.pro?(u.theme||'aurora'):'aurora'
 const lv=Math.min(50,Math.floor(Number(u.xp||0)/100)+1)
 const dp=u.photo?'<img class="mpAv'+frameCls(u)+'" src="'+esc(u.photo)+'" referrerpolicy=no-referrer alt="">':'<div class="mpAv mpAvTxt'+frameCls(u)+'">'+esc(face(u))+'</div>'
 box.innerHTML='<div class="liveTheme th-'+esc(thKey)+' mpCover">'+(u.pro?'<span class=npProPill>👑 PRO VIP</span>':'<span class=npFreePill>MEMBER</span>')+'</div>'+
  '<div class=mpBody>'+dp+'<h3 class=mpName>'+nameHtml(u)+'</h3>'+(u.vibe?'<div class=mpVibe>'+esc(u.vibe)+'</div>':'')+
  '<p class=mpBio>'+(u.bio?esc(u.bio):'Hanging out on SquadRoom ✨')+'</p>'+
  '<div class=mpStats><span>⭐ Lv.'+lv+'</span><span>🔥 '+(u.streak||1)+'d Streak</span><span>⚡ '+(u.xp||0)+' XP</span></div></div>'
 $('miniProf').showModal()
}
on('miniProfClose',()=>$('miniProf').close())
$('miniProf').onclick=e=>{if(e.target===$('miniProf'))$('miniProf').close()}
function profile(){
 $('nick').innerHTML=esc(name)+proTag(account)
 const av=$('avatar')
 if(account?.photo)av.innerHTML='<img class=avImg src="'+esc(account.photo)+'" referrerpolicy=no-referrer alt="" onerror="this.remove()">'
 else av.textContent=face(account||{name})
 $('name').value=name;$('name').readOnly=!!account
 updateStatsBadge()
}

// Account-Synced XP, Level & Daily Streak (Clears on Logout, Resumes on Sign-In!)
function getStats(){
 if(!account)return {loggedIn:false,xp:0,lv:1,prog:0,streak:0}
 const xp=Number(account.xp||0),streak=Number(account.streak||0)
 const lv=Math.min(50,Math.floor(xp/100)+1),prog=xp%100
 return {loggedIn:true,xp,lv,prog,streak}
}
function gainXP(pts){
 if(!account||!pts)return
 const before=Math.min(50,Math.floor(Number(account.xp||0)/100)+1)
 account.xp=Number(account.xp||0)+pts
 const after=Math.min(50,Math.floor(account.xp/100)+1)
 updateStatsBadge()
 if(after>before)toast('🎉 Level Up! Lv.'+after)
 fetch('/xp',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({pts})}).then(r=>r.json()).then(d=>{if(d.ok&&account){account.xp=d.xp;account.streak=d.streak;updateStatsBadge()}}).catch(()=>{})
}
function updateStatsBadge(){
 const el=$('xpPill')
 if(!el)return
 if(!account){el.hidden=true;el.textContent='';return}
 const st=getStats()
 el.hidden=false
 el.textContent=(account.pro?'👑 PRO · ':'')+'Lv.'+st.lv+' · 🔥'+st.streak
}
profile()
function saveRecent(code,modeName){
 try{
  let list=JSON.parse(localStorage.getItem('sr_recent')||'[]').filter(x=>x.code!==code)
  list.unshift({code,mode:modeName||'Lounge',t:Date.now()})
  localStorage.setItem('sr_recent',JSON.stringify(list.slice(0,5)))
  renderRecent()
 }catch{}
}
function renderRecent(){
 const wrap=$('recentWrap'),listEl=$('recentList')
 if(!wrap||!listEl)return
 let list=[];try{list=JSON.parse(localStorage.getItem('sr_recent')||'[]').filter(x=>Date.now()-x.t<21600000)}catch{}
 wrap.hidden=!list.length
 listEl.innerHTML=list.map(r=>'<div class="rchipWrap glassBtn"><button type=button class=rchipMain data-rejoin="'+esc(r.code)+'"><span>⚡ '+esc(r.code)+'</span><small>'+esc(r.mode)+'</small></button><button type=button class=rchipDel data-delrec="'+esc(r.code)+'" aria-label="Remove">×</button></div>').join('')
 listEl.querySelectorAll('[data-rejoin]').forEach(b=>b.onclick=()=>{
  const c=b.dataset.rejoin;$('code').value=c;dialog('join')
 })
 listEl.querySelectorAll('[data-delrec]').forEach(b=>b.onclick=e=>{
  e.stopPropagation()
  try{
   const next=JSON.parse(localStorage.getItem('sr_recent')||'[]').filter(x=>x.code!==b.dataset.delrec)
   localStorage.setItem('sr_recent',JSON.stringify(next))
   renderRecent()
  }catch{}
 })
}
on('clearRecent',()=>{localStorage.removeItem('sr_recent');renderRecent();toast('Recent rooms cleared')})
renderRecent()
function toast(x){$('toast').textContent=x;$('toast').hidden=false;clearTimeout(timer);timer=setTimeout(()=>$('toast').hidden=true,3200)}
function setStatusBar(col){
 const m=$('themeMeta')
 if(m)m.setAttribute('content',col||(document.body.classList.contains('dark')?'#0b0c10':'#f5f5f7'))
}
function theme(dark){
 document.body.classList.toggle('dark',dark)
 document.documentElement.style.background=dark?'#0b0c10':'#f5f5f7'
 localStorage.setItem('theme',dark?'dark':'light')
 $('theme').setAttribute('aria-label',dark?'Light mode':'Dark mode')
 setStatusBar()
}
theme(localStorage.getItem('theme')==='dark')
on('theme',()=>theme(!document.body.classList.contains('dark')))
let publicRoomsCache=[]
async function loadPublicGroups(){
 const list=$('groupsList')
 if(!list)return
 list.innerHTML='<p class=muted>Loading live groups…</p>'
 try{
  const res=await fetch('/public-rooms')
  const {rooms=[]}=await res.json()
  publicRoomsCache=rooms
  if(!rooms.length){
   list.innerHTML='<div class=emptyGroups><p>No public groups are live right now.</p><p class=muted>Create a public group or refresh in a moment.</p></div>'
   return
  }
  list.innerHTML=rooms.map(r=>'<div class=gcard><div class=ginfo><strong>'+esc(r.title)+(r.hostPro?' <span class=proTag>PRO</span>':'')+'</strong><small>👑 '+esc(r.host)+' · 👁️ '+r.viewers+' Watching · 🎙️ '+r.seated+'/6 Seats'+(r.waiting?' · ✋ '+r.waiting+' Waiting':'')+'</small></div><button class=primary data-joinpub="'+r.code+'">Join</button></div>').join('')
  list.querySelectorAll('button[data-joinpub]').forEach(b=>b.onclick=()=>quickJoinPublic(b.dataset.joinpub))
 }catch{list.innerHTML='<p class=muted>Unable to load groups. Tap Refresh.</p>'}
}
async function quickJoinPublic(code){
 if(!code)return
 $('code').value=code;dialog('join')
}
let activeTab=0
const tabTitles=['SquadRoom','Watch Party','Live Groups','Arcade','Profile']
function moveDockPill(i){
 const pill=$('dockPill'),btns=[...document.querySelectorAll('.dock button')]
 const btn=btns[i]
 if(!pill||!btn)return
 pill.style.width=btn.offsetWidth+'px'
 pill.style.transform='translateX('+(btn.offsetLeft-6)+'px)'
}
window.addEventListener('resize',()=>moveDockPill(activeTab))
window.addEventListener('scroll',()=>document.body.classList.toggle('scrolled',window.scrollY>10),{passive:true})
function tab(i){
 if(i===1)return dialog('create',5)
 const dir=i>=activeTab?'tabInR':'tabInL'
 activeTab=i
 const isGroups=i===2,isProfile=i===4
 $('hero').hidden=i===3||isGroups||isProfile
 $('exploreHead').hidden=isGroups||isProfile
 $('cards').hidden=isGroups||isProfile
 $('groupsView').hidden=!isGroups
 $('profileView').hidden=!isProfile
 if($('navTitle'))$('navTitle').textContent=tabTitles[i]||'SquadRoom'
 const target=isGroups?$('groupsView'):isProfile?$('profileView'):$('homeMainWrap')
 if(target){target.classList.remove('tabInR','tabInL');void target.offsetWidth;target.classList.add(dir)}
 if(isGroups){$('recentWrap').hidden=true;loadPublicGroups()}
 else if(isProfile){$('recentWrap').hidden=true;renderProfileView()}
 else{$('heading').textContent=i===3?'Arcade':'Explore activities';renderRecent()}
 document.querySelectorAll('.dock button').forEach((b,n)=>b.classList.toggle('active',i===n))
 moveDockPill(i)
 window.scrollTo({top:0,behavior:'smooth'})
}
document.querySelectorAll('.dock button').forEach((b,i)=>b.onclick=()=>tab(i))
requestAnimationFrame(()=>moveDockPill(0))
async function authAPI(path,data={}){
 const res=await fetch('/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
 const r=await res.json()
 if(r.error)throw Error(r.error)
 account=r.user
 name=account?.name||'Guest';profile()
}
let avatar=0
const gSvg='<svg class=gico viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/><path fill="#FBBC05" d="M5.27 14.29A7.12 7.12 0 0 1 4.89 12c0-.79.14-1.56.38-2.29V6.62H1.29A11.99 11.99 0 0 0 0 12c0 1.94.46 3.77 1.29 5.38l3.98-3.09z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/></svg>'

// Verified Pure-JS Inline SVG QR Code Generator (Byte Mode ECC-L, Versions 1..10, up to 271 bytes)
function makeQrSvg(text){
 const V=[null,[1,19,7,1,19,0,0,[]],[2,34,10,1,34,0,0,[6,18]],[3,55,15,1,55,0,0,[6,22]],[4,80,20,1,80,0,0,[6,26]],[5,108,26,1,108,0,0,[6,30]],[6,136,18,2,68,0,0,[6,34]],[7,156,20,2,78,0,0,[6,22,38]],[8,194,24,2,97,0,0,[6,24,42]],[9,232,30,2,116,0,0,[6,26,46]],[10,274,18,2,68,2,69,[6,28,50]]]
 const VB={7:0x07C94,8:0x085BC,9:0x09A99,10:0x0A4D3}
 const raw=new TextEncoder().encode(text)
 const vi=V.slice(1).find(x=>4+(x[0]<=9?8:16)+8*raw.length<=x[1]*8)
 if(!vi)return ''
 const [ver,tot,ecc,b1,l1,b2,l2,align]=vi,sz=ver*4+17,lb=ver<=9?8:16
 const mul=(a,b)=>{let r=0;for(let i=0;i<8;i++){if(b&1)r^=a;const hi=a&128;a=(a<<1)&255;if(hi)a^=29;b>>=1}return r}
 const rs=(data,deg)=>{
  let p=[1],e=1
  for(let i=0;i<deg;i++){const np=Array(p.length+1).fill(0);for(let j=0;j<p.length;j++){np[j]^=p[j];np[j+1]^=mul(p[j],e)}p=np;e=mul(e,2)}
  const rem=Array(deg).fill(0)
  for(const b of data){const f=b^rem[0];rem.shift();rem.push(0);for(let j=0;j<deg;j++)rem[j]^=mul(p[j+1],f)}
  return rem
 }
 const bits=[],push=(val,n)=>{for(let i=n-1;i>=0;i--)bits.push((val>>i)&1)}
 push(4,4);push(raw.length,lb);for(const b of raw)push(b,8)
 for(let i=0,m=Math.min(4,tot*8-bits.length);i<m;i++)bits.push(0)
 while(bits.length%8)bits.push(0)
 const cw=[]
 for(let i=0;i<bits.length;i+=8){let v=0;for(let j=0;j<8;j++)v=(v<<1)|bits[i+j];cw.push(v)}
 for(let pi=0;cw.length<tot;pi++)cw.push(pi&1?0x11:0xEC)
 const db=[],eb=[];let off=0
 for(let b=0;b<b1;b++){const d=cw.slice(off,off+l1);off+=l1;db.push(d);eb.push(rs(d,ecc))}
 for(let b=0;b<b2;b++){const d=cw.slice(off,off+l2);off+=l2;db.push(d);eb.push(rs(d,ecc))}
 const fcw=[],maxD=Math.max(...db.map(x=>x.length))
 for(let i=0;i<maxD;i++)for(const d of db)if(i<d.length)fcw.push(d[i])
 for(let i=0;i<ecc;i++)for(const e of eb)fcw.push(e[i])
 const m=Array.from({length:sz},()=>Array(sz).fill(-1)),fn=Array.from({length:sz},()=>Array(sz).fill(false))
 const setf=(r,c,v)=>{if(r>=0&&r<sz&&c>=0&&c<sz){m[r][c]=v?1:0;fn[r][c]=true}}
 const finder=(r,c)=>{for(let dr=-1;dr<=7;dr++)for(let dc=-1;dc<=7;dc++)setf(r+dr,c+dc,dr>=0&&dr<=6&&dc>=0&&dc<=6&&(dr===0||dr===6||dc===0||dc===6||(dr>=2&&dr<=4&&dc>=2&&dc<=4)))}
 finder(0,0);finder(0,sz-7);finder(sz-7,0)
 for(let i=8;i<sz-8;i++){setf(6,i,i%2===0);setf(i,6,i%2===0)}
 for(const r of align)for(const c of align){
  if((r===6&&(c===6||c===align[align.length-1]))||(r===align[align.length-1]&&c===6))continue
  for(let dr=-2;dr<=2;dr++)for(let dc=-2;dc<=2;dc++)setf(r+dr,c+dc,Math.max(Math.abs(dr),Math.abs(dc))!==1)
 }
 for(let i=0;i<9;i++)if(i!==6){setf(8,i,0);setf(i,8,0)}
 for(let i=0;i<8;i++){setf(8,sz-1-i,0);setf(sz-1-i,8,0)}
 setf(sz-8,8,1)
 if(ver>=7){const vb=VB[ver];for(let i=0;i<18;i++){const bit=(vb>>i)&1,a=Math.floor(i/3),b=sz-11+(i%3);setf(a,b,bit);setf(b,a,bit)}}
 const bs=[];for(const by of fcw)for(let i=7;i>=0;i--)bs.push((by>>i)&1)
 let bi=0,up=true
 for(let c=sz-1;c>0;c-=2){
  if(c===6)c--
  for(let k=0;k<sz;k++){
   const r=up?sz-1-k:k
   for(const dc of [0,-1]){
    const cc=c+dc
    if(!fn[r][cc]){let bit=bi<bs.length?bs[bi++]:0;if((r+cc)%2===0)bit^=1;m[r][cc]=bit}
   }
  }
  up=!up
 }
 const fmt=0x77C4
 const c1=[[8,0],[8,1],[8,2],[8,3],[8,4],[8,5],[8,7],[8,8],[7,8],[5,8],[4,8],[3,8],[2,8],[1,8],[0,8]]
 const c2=[[sz-1,8],[sz-2,8],[sz-3,8],[sz-4,8],[sz-5,8],[sz-6,8],[sz-7,8],[8,sz-8],[8,sz-7],[8,sz-6],[8,sz-5],[8,sz-4],[8,sz-3],[8,sz-2],[8,sz-1]]
 for(let i=0;i<15;i++){const bit=(fmt>>(14-i))&1;m[c1[i][0]][c1[i][1]]=bit;m[c2[i][0]][c2[i][1]]=bit}
 let path=''
 for(let r=0;r<sz;r++)for(let c=0;c<sz;c++)if(m[r][c])path+='M'+(c+3)+','+(r+3)+'h1v1h-1z'
 const dim=sz+6
 return '<svg class=qrSvg viewBox="0 0 '+dim+' '+dim+'" role=img aria-label="UPI QR Code"><rect width="'+dim+'" height="'+dim+'" fill="#fff"/><path d="'+path+'" fill="#111216"/></svg>'
}

let appCfg=null
async function loadAppConfig(){
 try{
  const r=await fetch('/pro-config')
  appCfg=await r.json()
  const ab=$('announceBar')
  if(ab){
   const txt=appCfg?.announceBanner||''
   ab.hidden=!txt
   if(txt)ab.innerHTML='<span>'+esc(txt)+'</span><button type=button id=annGoPro class=annBtn>Explore Pro →</button>'
   if($('annGoPro'))on('annGoPro',openProModal)
  }
  if(!$('profileView').hidden)renderProfileView()
 }catch{}
}
loadAppConfig()

const profileThemes={
 aurora:{label:'Aurora Silk',desc:'Moving glass waves',pro:false},
 stars:{label:'Starfield',desc:'Twinkling night sky',pro:true},
 obsidian:{label:'Obsidian',desc:'Matte executive sheen',pro:true},
 sunset:{label:'Sunset Orbs',desc:'Floating warm light',pro:true},
 gold:{label:'Royal Gold',desc:'VIP metallic shimmer',pro:true}
}
const avatarFrames={
 none:{label:'Glass',pro:false},
 gold:{label:'Crown Gold',pro:true},
 aurora:{label:'Aurora',pro:true},
 orbit:{label:'Orbit',pro:true},
 ember:{label:'Ember',pro:true}
}
const vibePresets=['🎬 Movie Buff','👑 Squad Boss','🎧 Vibing','🔥 VIP Member','🎮 Arcade Pro','🌙 Night Owl']

async function handleDpUpload(file,btn){
 if(!file)return
 if(btn){btn.disabled=true;btn.textContent='…'}
 try{
  const bmp=await createImageBitmap(file)
  const side=Math.min(bmp.width,bmp.height),sx=(bmp.width-side)/2,sy=(bmp.height-side)/2
  const cv=document.createElement('canvas');cv.width=180;cv.height=180
  cv.getContext('2d').drawImage(bmp,sx,sy,side,side,0,0,180,180);bmp.close?.()
  let q=0.84,photo=cv.toDataURL('image/jpeg',q)
  while(photo.length>52000&&q>0.35){q-=0.12;photo=cv.toDataURL('image/jpeg',q)}
  await authAPI('profile',{photo})
  renderProfileView();toast('Profile photo updated everywhere!')
 }catch(err){toast(err.message||'Could not update photo')}
}

function renderProfileView(){
 const box=$('profileView')
 if(!box)return
 const st=getStats()
 if(!account){
  box.innerHTML='<div class="npCard glassCard" style="text-align:center;padding:30px 20px"><div class=npHeroAv>👤</div><h2 style="margin:12px 0 6px">Sign in to SquadRoom</h2><p class=muted style="max-width:340px;margin:0 auto 18px">Unlock your custom profile photo, Live Themes, Level, XP, Daily Streak &amp; SquadRoom Pro.</p><button type=button id=pvGoogle class=googleBtn style="max-width:320px;margin:0 auto 10px">'+gSvg+'<span>Continue with Google</span></button><div class=row style="justify-content:center;gap:10px;margin-top:8px"><button type=button id=pvLogin class=primary>Log in with Email</button><button type=button id=pvSignup>Create Account</button></div></div><div class="npList glassCard"><div class=npRow><span>🌙 Appearance</span><button type=button id=pvThemeBtn>'+(document.body.classList.contains('dark')?'Dark':'Light')+'</button></div><a class=npRow href=/privacy><span>🔒 Privacy Policy</span><i>›</i></a><a class=npRow href=/terms><span>📄 Terms &amp; Conditions</span><i>›</i></a><a class=npRow href=/refund><span>💳 Refund Policy</span><i>›</i></a></div>'
  on('pvGoogle',()=>{const b=$('pvGoogle');b.disabled=true;b.lastElementChild.textContent='Opening Google…';location.href='/auth/google'})
  on('pvLogin',()=>accountSheet('login'))
  on('pvSignup',()=>accountSheet('signup'))
  on('pvThemeBtn',()=>{theme(!document.body.classList.contains('dark'));renderProfileView()})
  return
 }
 const thKey=profileThemes[account.theme]?account.theme:'aurora'
 const proDays=account.pro?Math.max(1,Math.ceil((account.pro_until-Date.now())/86400000)):0
 const refNeed=Number(appCfg?.refNeed||3),refDays=Number(appCfg?.refDays||3),refProg=account.ref_count%refNeed
 const refUrl=location.origin+'/?ref='+encodeURIComponent(account.ref_code)
 const trialDays=Number(appCfg?.trialDays||3),trialPrice=Number(appCfg?.trialPrice??1)
 const canTrial=!account.pro&&!account.trial_used&&trialDays>0
 const minPrice=Math.min(...((appCfg?.plans||[{price:19}]).map(p=>p.price)))
 const dpEl=account.photo
  ?'<img class="npAvImg'+frameCls(account)+'" src="'+esc(account.photo)+'" referrerpolicy=no-referrer alt="">'
  :'<div class="npAvImg npAvTxt'+frameCls(account)+'">'+esc(face(account))+'</div>'

 const themeCards=Object.entries(profileThemes).map(([k,v])=>'<button type=button class="thPick'+(thKey===k?' active':'')+'" data-pth="'+k+'"><span class="liveTheme th-'+k+' thMini">'+(v.pro&&!account.pro?'<i>🔒</i>':'')+(thKey===k?'<i>✓</i>':'')+'</span><small>'+v.label+'</small></button>').join('')
 const framePills=Object.entries(avatarFrames).map(([k,v])=>'<button type=button class="frPick'+(account.frame===k?' active':'')+'" data-pfr="'+k+'"><span class="frDot fr-'+k+'"></span>'+v.label+(v.pro&&!account.pro?' 🔒':'')+'</button>').join('')
 const vibePills=vibePresets.map(v=>'<button type=button class="vbPick'+(account.vibe===v?' active':'')+'" data-pvb="'+esc(v)+'">'+esc(v)+'</button>').join('')

 box.innerHTML=
  '<div class="npCard glassCard">'+
   '<div class="liveTheme th-'+thKey+' npCover"><button type=button id=pvPreviewBtn class=npPrevBtn>👁️ Preview Card</button>'+(account.pro?'<span class=npProPill>👑 PRO · '+proDays+'d left</span>':'<span class=npFreePill>FREE</span>')+'</div>'+
   '<div class=npHead>'+
    '<div class=npAvBox>'+dpEl+'<button type=button id=pvChangeDp class=npCamBtn title="Change profile photo" aria-label="Change photo">📷</button><input id=pvDpFile type=file accept="image/*" style="position:fixed;top:-9999px;opacity:0"></div>'+
    '<div class=npIdentity>'+
     '<div class=npNameRow><h2>'+nameHtml(account)+'</h2><button type=button id=pvEditName class=tinyBtn title="Edit name">✏️</button></div>'+
     (account.vibe?'<div class=npVibeChip>'+esc(account.vibe)+'</div>':'')+
     '<p class=npBioLine id=pvEditBio title="Tap to edit bio">'+(account.bio?esc(account.bio):'<span class=muted>+ Add a short bio or mood…</span>')+' <span>✏️</span></p>'+
     '<div class=npSubRow><small class=muted>'+esc(account.email)+'</small>'+(account.photo?'<button type=button id=pvRemoveDp class=npLinkBtn>Remove photo</button>':'')+'</div>'+
    '</div>'+
   '</div>'+
   '<div class=npStats>'+
    '<div class=npStat><b>⭐ Lv.'+st.lv+'</b><small>'+st.xp+' XP'+(account.pro?' · 2x':'')+'</small></div>'+
    '<div class=npStat><b>🔥 '+st.streak+'</b><small>Day Streak</small></div>'+
    '<div class=npStat><b>🎁 '+account.ref_count+'</b><small>Invited</small></div>'+
   '</div>'+
   '<div class=npXpWrap><div class=xpTop><small>Level '+(st.lv+1)+' Progress</small><small>'+st.prog+' / 100 XP</small></div><div class=xpTrack><div class=xpFill style=width:'+st.prog+'%></div></div></div>'+
  '</div>'+

  '<div class="npProBox glassCard'+(account.pro?' isPro':'')+'">'+
   '<div class=npProTop><div><b>'+(account.pro?'👑 SquadRoom Pro Active':'👑 Upgrade to SquadRoom Pro')+'</b><small>'+(account.pro?proDays+' day'+(proDays===1?'':'s')+' left · VIP Entry · Mega Reactions · 1080p HD · 1 GB Movies':'VIP Entry Banner · Mega Reactions · Animated Frames · 1080p60 HD · 1 GB Movies · Ambilight · Voice FX · From ₹'+minPrice)+'</small></div>'+
   '<div class=npProBtns>'+(canTrial?'<button type=button id=pvTrialBtn class=trialBtn>⚡ '+trialDays+'d Trial '+(trialPrice>0?'₹'+trialPrice:'FREE')+'</button>':'')+'<button type=button id=pvGoPro class=primary>'+(account.pro?'Extend Pro':'Go Pro')+'</button></div></div>'+
   (appCfg?.offerBanner&&!account.pro?'<div class=npOfferTag>'+esc(appCfg.offerBanner)+'</div>':'')+
  '</div>'+

  '<div class="npCard glassCard" style="padding:16px 18px;text-align:left">'+
   '<div class=custHead><b>✨ Live Profile Themes</b>'+(account.pro?'<small class=muted>Visible to everyone on your card</small>':'<span class=proTag>PRO</span>')+'</div>'+
   '<div class=thGrid>'+themeCards+'</div>'+
   '<div class=custHead style="margin-top:16px"><b>💍 Animated DP Frame</b>'+(account.pro?'<small class=muted>Shows in rooms, calls &amp; chat</small>':'<span class=proTag>PRO</span>')+'</div>'+
   '<div class=frRow>'+framePills+'</div>'+
   '<div class=custHead style="margin-top:16px"><b>🏷️ Room Vibe Tag</b>'+(account.pro?'<button type=button id=pvCustomVibe class=tinyBtn>✏️ Custom</button>':'<span class=proTag>PRO</span>')+'</div>'+
   '<div class=vbRow>'+vibePills+(account.vibe?'<button type=button class=vbPick id=pvClearVibe>✕ Clear</button>':'')+'</div>'+
  '</div>'+

  '<div class="npCard glassCard" style="padding:16px 18px"><div class=xpTop style="margin-bottom:8px"><b>🎁 Invite &amp; Earn Free Pro</b><span>'+refProg+'/'+refNeed+' friends → '+refDays+'d Pro</span></div><div class=xpTrack><div class=xpFill style=width:'+Math.round(refProg*100/refNeed)+'%></div></div><div class=npRefBar><code>'+esc(account.ref_code)+'</code><div class=row style="gap:6px"><button type=button id=pvCopyRef>Copy Link</button><a class="btnWa primary" target=_blank rel=noopener href="https://wa.me/?text='+encodeURIComponent('Join me on SquadRoom for Watch Party, HD Video Calls & Games! Sign up with my invite link: '+refUrl)+'">WhatsApp</a></div></div></div>'+

  '<div class="npList glassCard">'+
   (account.admin?'<a class="npRow npAdminRow" href=/admin target=_blank rel=noopener><span>👑 <b>Owner Admin Dashboard</b><small style="display:block;font-size:12px;opacity:.85">Pricing, ₹1 Trial, Discounts, UPI QR, Users &amp; Live Rooms</small></span><i>↗</i></a>':'')+
   '<div class=npRow><span>🌙 Appearance</span><button type=button id=pvThemeBtn>'+(document.body.classList.contains('dark')?'Dark Mode':'Light Mode')+'</button></div>'+
   '<a class=npRow href=/privacy><span>🔒 Privacy Policy</span><i>›</i></a>'+
   '<a class=npRow href=/terms><span>📄 Terms of Service</span><i>›</i></a>'+
   '<a class=npRow href=/refund><span>💳 Refund Policy</span><i>›</i></a>'+
   '<button type=button id=pvLogout class="npRow npDangerRow"><span>🚪 Log Out</span><i>›</i></button>'+
  '</div>'

 on('pvPreviewBtn',()=>showMiniProfile(account))
 on('pvChangeDp',()=>$('pvDpFile').click())
 $('pvDpFile').onchange=()=>handleDpUpload($('pvDpFile').files[0],$('pvChangeDp'))
 if($('pvRemoveDp'))on('pvRemoveDp',async()=>{try{await authAPI('profile',{photo:''});renderProfileView();toast('Profile photo removed')}catch(e){toast(e.message)}})
 on('pvEditName',async()=>{
  const next=prompt('New display name (max 20 chars):',account.name)
  if(!next||!next.trim()||next.trim()===account.name)return
  try{await authAPI('profile',{name:next.trim()});localStorage.setItem('nick',account.name);renderProfileView();toast('Display name updated!')}catch(e){toast(e.message)}
 })
 on('pvEditBio',async()=>{
  const next=prompt('Your short bio / mood (max 60 chars):',account.bio||'')
  if(next===null)return
  try{await authAPI('profile',{bio:next.trim()});renderProfileView();toast('Bio updated!')}catch(e){toast(e.message)}
 })
 on('pvGoPro',()=>openProModal())
 if($('pvTrialBtn'))on('pvTrialBtn',()=>{
  if(trialPrice>0)openProModal('trial')
  else startFreeTrial()
 })
 on('pvCopyRef',async()=>{try{await navigator.clipboard.writeText(refUrl);toast('Invite link copied!')}catch{prompt('Copy invite link',refUrl)}})
 on('pvThemeBtn',()=>{theme(!document.body.classList.contains('dark'));renderProfileView()})
 box.querySelectorAll('[data-pth]').forEach(b=>b.onclick=async()=>{
  const k=b.dataset.pth
  if(profileThemes[k]?.pro&&!account.pro){toast('Live Animated Themes unlock with SquadRoom Pro!');return openProModal()}
  try{await authAPI('profile',{theme:k});renderProfileView();toast('Live Theme: '+profileThemes[k].label)}catch(e){toast(e.message)}
 })
 box.querySelectorAll('[data-pfr]').forEach(b=>b.onclick=async()=>{
  const k=b.dataset.pfr
  if(avatarFrames[k]?.pro&&!account.pro){toast('Animated DP Frames unlock with SquadRoom Pro!');return openProModal()}
  try{await authAPI('profile',{frame:k});renderProfileView();toast('DP Frame: '+avatarFrames[k].label)}catch(e){toast(e.message)}
 })
 box.querySelectorAll('[data-pvb]').forEach(b=>b.onclick=async()=>{
  if(!account.pro){toast('Room Vibe Tags unlock with SquadRoom Pro!');return openProModal()}
  try{await authAPI('profile',{vibe:b.dataset.pvb});renderProfileView();toast('Vibe Tag updated!')}catch(e){toast(e.message)}
 })
 if($('pvCustomVibe'))on('pvCustomVibe',async()=>{
  const v=prompt('Custom Vibe Tag (max 20 chars, e.g. 🎬 Cinema King):',account.vibe||'')
  if(v===null)return
  try{await authAPI('profile',{vibe:v.trim()});renderProfileView();toast('Vibe Tag saved!')}catch(e){toast(e.message)}
 })
 if($('pvClearVibe'))on('pvClearVibe',async()=>{
  try{await authAPI('profile',{vibe:''});renderProfileView();toast('Vibe Tag cleared')}catch(e){toast(e.message)}
 })
 on('pvLogout',async()=>{
  try{
   await authAPI('logout')
   localStorage.removeItem('nick');localStorage.removeItem('sr_xp');localStorage.removeItem('sr_streak');localStorage.removeItem('sr_day')
   renderProfileView();toast('Logged out · Sign back in anytime to resume Level & Pro')
  }catch{toast('Logout failed')}
 })
}

async function startFreeTrial(){
 if(!account)return accountSheet('login')
 try{
  const res=await fetch('/pro/start-trial',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})
  const r=await res.json()
  if(r.error)throw Error(r.error)
  account=r.user;profile();renderProfileView()
  if($('proModal').open)$('proModal').close()
  toast('🎉 '+r.days+'-Day Free Pro Trial Activated!')
 }catch(err){toast(err.message)}
}

function accountSheet(page='login'){
 if(account&&!room){$('auth').close();return tab(4)}
 const reg=page==='signup',a=$('authContent')
 if(account){
  const st=getStats()
  a.innerHTML='<div style="text-align:center">'+(account.photo?'<img class="bigAvImg'+frameCls(account)+'" src="'+esc(account.photo)+'" referrerpolicy=no-referrer alt="">':'<div class=bigFace>'+esc(face(account))+'</div>')+'<h2 style="margin:6px 0 2px">'+nameHtml(account)+'</h2><p class=muted style="margin:0 0 12px">'+esc(account.email)+'</p><div class=xpBox><div class=xpTop><b>⭐ Level '+st.lv+'</b><span>🔥 '+st.streak+'d · '+st.xp+' XP</span></div><div class=xpTrack><div class=xpFill style=width:'+st.prog+'%></div></div></div><div class=row style="gap:8px"><button type=button id=inRoomPro class=primary style="flex:1">'+(account.pro?'👑 Pro Active':'⚡ Go Pro')+'</button>'+(account.admin?'<a class="btnAdminLink" href=/admin target=_blank rel=noopener>👑 Admin</a>':'')+'</div></div>'
  if(!$('auth').open)$('auth').showModal()
  on('inRoomPro',()=>{$('auth').close();openProModal()})
  return
 }
 a.innerHTML='<h2>'+(reg?'Create account':'Welcome back')+'</h2><p>'+(reg?'Sign up in one tap to save your Photo, Level, XP &amp; Pro Pass.':'Log in to restore your saved Photo, Level, XP &amp; Streak.')+'</p><button type=button id=googleBtn class=googleBtn>'+gSvg+'<span>Continue with Google</span></button><div class=authOr><span>or with email</span></div><form id=credentials>'+(reg?'<div id=faces>'+faces.map((v,i)=>'<button type=button data-avatar="'+i+'">'+v+'</button>').join('')+'</div><label>Display name<input name=name maxlength=20 required></label>':'')+'<label>Email<input type=email name=email autocomplete=email maxlength=180 required></label><label>Password<input type=password minlength=8 maxlength=128 name=pass placeholder="At least 8 characters" autocomplete="'+(reg?'new':'current')+'-password" required></label><p id=authError></p><button class=primary>'+(reg?'Sign up':'Log in')+'</button></form><button id=switch>'+(reg?'Already registered? Log in':'Create account')+'</button>'
 if(!$('auth').open)$('auth').showModal()
 on('googleBtn',()=>{const b=$('googleBtn');b.disabled=true;b.lastElementChild.textContent='Opening Google…';location.href='/auth/google'})
 on('switch',()=>accountSheet(reg?'login':'signup'))
 if(reg){
  const buttons=[...$('faces').children]
  buttons.forEach((b,i)=>b.onclick=()=>{avatar=i;buttons.forEach((t,n)=>t.classList.toggle('picked',n===i))});buttons[avatar].click()
 }
 $('credentials').onsubmit=async e=>{
  e.preventDefault();let btn=e.target.querySelector('.primary');btn.disabled=true
  try{
   const payload={...Object.fromEntries(new FormData(e.target)),avatar,ref:localStorage.getItem('sr_ref')||''}
   await authAPI(page,payload);localStorage.setItem('nick',account.name);$('auth').close();if(!$('profileView').hidden)renderProfileView();toast('Welcome, '+name)
  }catch(err){$('authError').textContent=err.message}finally{btn.disabled=false}
 }
}
on('authClose',()=>$('auth').close())
authAPI('me').then(()=>{
 if(!account){name=localStorage.getItem('nick')||'Guest';profile()}
 else{localStorage.setItem('nick',account.name)}
 if(!$('profileView').hidden)renderProfileView()
 const qp=new URLSearchParams(location.search)
 if(qp.get('gwelcome')){toast('Welcome, '+name+'! Signed in with Google');history.replaceState(null,'',location.pathname+location.hash)}
 else if(qp.get('auth_err')){toast(qp.get('auth_err'));history.replaceState(null,'',location.pathname+location.hash)}
}).catch(()=>toast('Guest mode'))

// 👑 Premium SquadRoom Pro Checkout (Fintech UPI QR, ₹1 Trial, % OFF, Promo Code & Status Tracker)
let proCfg=null,selPlan='month',appliedCoupon=null
async function openProModal(forcePlan=''){
 if(!account){toast('Sign in with Google or Email first so Pro stays linked to your account.');return accountSheet('login')}
 if(forcePlan)selPlan=forcePlan
 const body=$('proContent')
 body.innerHTML='<p class=muted style="text-align:center;padding:28px 0">Loading SquadRoom Pro…</p>'
 if(!$('proModal').open)$('proModal').showModal()
 try{
  const [cRes,pRes]=await Promise.all([fetch('/pro-config'),fetch('/pro/my-payments')])
  proCfg=await cRes.json();appCfg=proCfg
  const pData=await pRes.json()
  if(pData.user){account=pData.user;profile();if(!$('profileView').hidden)renderProfileView()}
  const plans=proCfg.plans||[]
  const trialOk=!account?.pro&&!account?.trial_used&&Number(proCfg.trialDays||0)>0&&Number(proCfg.trialPrice??1)>0
  if(selPlan==='trial'&&!trialOk)selPlan=(plans[1]||plans[0])?.id||'month'
  else if(selPlan!=='trial'&&plans.length&&!plans.some(x=>x.id===selPlan))selPlan=(plans[1]||plans[0]).id
  renderProModal(pData.payments||[])
 }catch{body.innerHTML='<p class=muted>Unable to load Pro details. Check your internet and try again.</p>'}
}
function renderProModal(myPays=[]){
 const body=$('proContent')
 const plans=proCfg?.plans?.length?proCfg.plans:[{id:'week',label:'Weekly Pass',days:7,price:19,mrp:39,tag:'Starter'},{id:'month',label:'Monthly Pro',days:30,price:49,mrp:99,tag:'Most Popular'}]
 const trialDays=Number(proCfg?.trialDays||3),trialPrice=Number(proCfg?.trialPrice??1)
 const canTrial=!account?.pro&&!account?.trial_used&&trialDays>0
 const isTrialSel=selPlan==='trial'&&canTrial&&trialPrice>0
 const plan=isTrialSel?{id:'trial',label:trialDays+'-Day VIP Trial',days:trialDays,price:trialPrice,mrp:19}:(plans.find(x=>x.id===selPlan)||plans[0])
 const basePrice=Number(plan.price)
 const finalPrice=(!isTrialSel&&appliedCoupon)?Math.max(1,Math.round(basePrice*(100-appliedCoupon.pct)/100)):basePrice
 const upiId=proCfg?.upiId||'',upiName=proCfg?.upiName||'SquadRoom',customQr=proCfg?.customQr||''
 const upiUrl=upiId?'upi://pay?pa='+encodeURIComponent(upiId)+'&pn='+encodeURIComponent(upiName)+'&am='+finalPrice+'&cu=INR&tn=SquadRoomPro':''
 const qrVisual=customQr?'<img class=qrSvg src="'+customQr+'" alt="UPI QR">':(upiUrl?makeQrSvg(upiUrl):'')

 const heroHtml='<div class="liveTheme th-gold payHero"><div class=payHeroTop><span class=payBadge>👑 SQUADROOM VIP</span>'+(proCfg?.offerBanner?'<span class=payOfferPill>'+esc(proCfg.offerBanner)+'</span>':'')+'</div><h2>Stand Out in Every Room</h2><p>Unlock HD Watch Parties, VIP Entry, Mega Reactions, Animated Frames, Room Ambience &amp; more.</p></div>'

 const trialCard=canTrial?(trialPrice>0
  ?'<button type=button class="trialCard'+(isTrialSel?' active':'')+'" data-plan="trial"><div><b>⚡ '+trialDays+'-Day Trial Pass · Only ₹'+trialPrice+'</b><small>One-time ₹'+trialPrice+' UPI verification · Full VIP access · No auto-debit</small></div><span class=trialPricePill>'+(isTrialSel?'✓ Selected':'Try ₹'+trialPrice)+'</span></button>'
  :'<div class=trialBanner><div><b>🎁 Try Pro FREE for '+trialDays+' Days</b><small>Instant activation · No payment needed</small></div><button type=button id=modalTrialBtn class=trialBtn>Start Free Trial</button></div>'):''

 const perks='<div class=perkGrid><span>👑 VIP Grand Entry Banner</span><span>🎉 Mega Screen Reactions</span><span>💍 Animated Frames &amp; Shimmer</span><span>🎨 Host Room Ambience</span><span>🎬 1080p60 HD + 4.5M Share</span><span>✨ Cinema Ambilight &amp; Speed</span><span>🎙️ 4 Cam Filters + Voice FX</span><span>🔊 6 Extra VIP Sounds</span><span>☁️ '+Math.round((proCfg?.proUploadMb||1024)/102.4)/10+' GB Cloud + '+(proCfg?.proRoomCap||12)+'p Rooms</span><span>⭐ Live Themes, Vibe &amp; 2x XP</span></div>'

 const planBtns='<div class=planRow style="grid-template-columns:repeat('+Math.min(3,plans.length)+',minmax(0,1fr))">'+plans.map(p=>{
  const off=p.mrp>p.price?Math.round((p.mrp-p.price)*100/p.mrp):0
  return '<button type=button class="planBtn'+(p.id===plan.id?' active':'')+'" data-plan="'+p.id+'">'+(off?'<em class=offTag>'+off+'% OFF</em>':'')+'<b>'+esc(p.label)+'</b><div class=priceLine><span>₹'+p.price+'</span>'+(p.mrp>p.price?'<s>₹'+p.mrp+'</s>':'')+'</div><small>'+p.days+' days'+(p.tag?' · '+esc(p.tag):'')+'</small></button>'
 }).join('')+'</div>'

 const couponHtml=(proCfg?.hasCoupon&&!isTrialSel)?'<div class=couponRow><input id=couponInp placeholder="Have a promo code?" value="'+esc(appliedCoupon?.code||'')+'"><button type=button id=applyCouponBtn>'+(appliedCoupon?'✓ '+appliedCoupon.pct+'% OFF':'Apply')+'</button></div>':''

 const payArea=(upiId||customQr)
  ?'<div class=payCard><div class=paySteps><span class=stOn><b>1</b> Pay ₹'+finalPrice+' UPI</span><i>→</i><span><b>2</b> Enter UTR</span><i>→</i><span><b>3</b> Pro Active</span></div><div class=upiTop><div class=qrCard>'+qrVisual+'<small class=qrAmt>₹'+finalPrice+' · '+esc(plan.label)+'</small></div><div class=upiMeta><b>Scan QR or tap UPI App</b><div class=upiApps><span>GPay</span><span>PhonePe</span><span>Paytm</span><span>BHIM</span></div><div class=upiBtns>'+(upiUrl?'<a class="upiPayLink primary" href="'+upiUrl+'">Pay ₹'+finalPrice+' Now ↗</a>':'')+(upiId?'<button type=button id=copyUpiBtn>Copy UPI ID</button>':'')+'</div>'+(upiId?'<code class=upiCode>'+esc(upiId)+'</code>':'')+'<small class=trustNote>🔒 Direct UPI · 0% fee · Zero auto-debit</small></div></div><form id=utrForm class=utrForm><label>Enter 12-Digit UPI UTR / Reference No.<input id=utrInput name=utr placeholder="e.g. 436512345678 (from payment receipt)" minlength=10 maxlength=22 required autocomplete=off></label><button class="primary paySubBtn" type=submit id=utrSubBtn>Verify ₹'+finalPrice+' Payment &amp; Unlock Pro</button></form></div>'
  :'<div class=payCard><p class=muted style="margin:0">UPI ID is not configured yet.'+(account?.admin?' Open <a href=/admin target=_blank style="color:var(--accent)">Owner Admin Dashboard → UPI &amp; QR</a> to set your UPI ID.':'')+'</p></div>'

 const hist=myPays.length?'<div class=payHist><h4>Your Payment Status</h4>'+myPays.map(x=>'<div class=payRow><span><b>₹'+x.amount+'</b> · '+esc(x.plan)+' · UTR '+esc(x.utr)+'</span><span class="pstat '+x.status+'">'+esc(x.status)+'</span></div>').join('')+'</div>':''

 body.innerHTML=heroHtml+perks+trialCard+planBtns+couponHtml+payArea+hist
 body.querySelectorAll('[data-plan]').forEach(b=>b.onclick=()=>{selPlan=b.dataset.plan;renderProModal(myPays)})
 if($('modalTrialBtn'))on('modalTrialBtn',startFreeTrial)
 if($('applyCouponBtn'))on('applyCouponBtn',async()=>{
  const code=$('couponInp').value.trim().toUpperCase()
  if(!code){appliedCoupon=null;return renderProModal(myPays)}
  try{
   const r=await (await fetch('/pro/check-coupon',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code})})).json()
   if(r.error)throw Error(r.error)
   appliedCoupon=r;toast('Promo '+r.code+' applied! Extra '+r.pct+'% OFF');renderProModal(myPays)
  }catch(e){appliedCoupon=null;toast(e.message)}
 })
 if($('copyUpiBtn'))on('copyUpiBtn',async()=>{try{await navigator.clipboard.writeText(upiId);toast('UPI ID copied: '+upiId)}catch{prompt('Copy UPI ID',upiId)}})
 if($('utrForm'))$('utrForm').onsubmit=async e=>{
  e.preventDefault()
  const utr=$('utrInput').value.trim(),btn=$('utrSubBtn')
  btn.disabled=true;btn.textContent='Submitting…'
  try{
   const res=await fetch('/pro/submit',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({plan:plan.id,utr,coupon:isTrialSel?'':(appliedCoupon?.code||'')})})
   const r=await res.json();if(r.error)throw Error(r.error)
   toast('UTR submitted! Pro activates as soon as verified.')
   openProModal()
  }catch(err){toast(err.message);btn.disabled=false;btn.textContent='Verify ₹'+finalPrice+' Payment & Unlock Pro'}
 }
}
on('proClose',()=>$('proModal').close())
$('proModal').onclick=e=>{if(e.target===$('proModal'))$('proModal').close()}
function chatToggle(){chatOpen=!chatOpen;$('drawer').hidden=!chatOpen;$('dot').hidden=true;if(chatOpen){$('msgs').scrollTop=$('msgs').scrollHeight;$('msg').focus()}}
on('hideChat',chatToggle);on('chatBtn',chatToggle)
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&chatOpen)chatToggle()})
let ytApiReady=null,ytPlayer=null,ytKey='',remoteUntil=0,localObjUrl=null,localFileKey=''
function loadYT(){
 if(window.YT&&window.YT.Player)return Promise.resolve(window.YT)
 if(ytApiReady)return ytApiReady
 ytApiReady=new Promise(res=>{
  const prev=window.onYouTubeIframeAPIReady
  window.onYouTubeIframeAPIReady=()=>{prev?.();res(window.YT)}
  const sc=document.createElement('script');sc.src='https://www.youtube.com/iframe_api';document.head.append(sc)
 })
 return ytApiReady
}
function cinemaFeed(who,txt){
 const ov=$('cinemaOverlay')
 if(!ov||!document.body.classList.contains('cinema'))return
 const el=document.createElement('div');el.className='cMsg'
 el.innerHTML='<b>'+esc(who)+'</b> '+esc(txt)
 ov.append(el)
 while(ov.children.length>4)ov.firstElementChild.remove()
 setTimeout(()=>{el.classList.add('fade');setTimeout(()=>el.remove(),450)},4600)
}
function watch(a){
 if(!a.children.length){
  a.innerHTML='<h2>Watch party</h2><p>Upload a movie, paste a YouTube or MP4 link, or sync a local file in original quality.</p><div id=filmName></div><div id=playerBox hidden><video id=movie controls playsinline webkit-playsinline hidden></video><div id=ytWrap hidden><div id=ytPlayer></div></div><div id=localPrompt hidden><p id=localPromptTxt></p><button type=button id=pickLocalMatch class=primary>📁 Pick Same Local Movie</button></div><div id=cinemaOverlay></div><div id=cinemaBar><button type=button id=exitCinema>✕ Exit</button><button type=button id=cinemaChat>💬 Chat</button><button type=button id=cinemaReact>❤️</button></div><button type=button id=tapSync class=primary hidden>Tap to Sync &amp; Play</button></div><div id=watchCtrls class="row wrap" hidden><button type=button id=align class=glassBtn>⟳ Sync now</button><select id=speed aria-label="Playback speed"><option value="0.5">0.5x</option><option value="1" selected>1x</option><option value="1.25">1.25x</option><option value="1.5">1.5x</option><option value="2">2x</option></select><button type=button id=ambiBtn class=glassBtn>✨ Ambilight</button><button type=button id=fullBtn class=glassBtn>⛶ Cinema Full</button><button type=button id=nextQBtn class=glassBtn hidden>⏭ Next</button></div><form id=ytForm class=ytbar><input id=ytInput placeholder="Paste YouTube or direct MP4 link…" autocomplete=off><div class=ytActs><button class=primary type=submit>▶ Play</button><button type=button id=addQBtn class=glassBtn>+ Queue</button></div></form><div id=queueBox hidden></div><div class=watchUploads><button type=button id=pickFile class=upload>☁️ Upload Movie (1 GB)</button><button type=button id=pickLocal class="upload ghostUpload">📁 Local File Sync (4K)</button></div><input id=file type=file accept="video/*,audio/*,.mp4,.mkv,.webm,.mov,.mp3,.m4a" style="position:fixed;top:-9999px;opacity:0"><input id=localFile type=file accept="video/*,audio/*,.mp4,.mkv,.webm,.mov,.mp3,.m4a" style="position:fixed;top:-9999px;opacity:0"><small id=progress>MP4, WebM, MKV, MP3 or M4A · Synced in real time</small>'
  const input=$('file'),lInput=$('localFile'),label=$('progress')
  $('pickFile').onclick=()=>input.click()
  $('pickLocal').onclick=()=>lInput.click()
  $('pickLocalMatch').onclick=()=>lInput.click()
  $('cinemaChat').onclick=()=>chatToggle()
  $('cinemaReact').onclick=()=>send('react',0)
  $('exitCinema').onclick=()=>$('fullBtn').click()
  $('ytForm').onsubmit=async e=>{
   e.preventDefault();const u=$('ytInput').value.trim();if(!u)return
   try{await api('yt',{url:u});$('ytInput').value='';gainXP(10);toast('Loading for everyone…');await sync()}catch(err){toast(err.message)}
  }
  $('addQBtn').onclick=async()=>{
   const u=$('ytInput').value.trim();if(!u)return toast('Paste a link first')
   try{await api('queueAdd',{url:u});$('ytInput').value='';gainXP(5);toast('Added to playlist queue!');await sync()}catch(err){toast(err.message)}
  }
  $('nextQBtn').onclick=()=>send('queueNext')
  $('ambiBtn').onclick=()=>{
   if(!account?.pro&&!s.people[0]?.pro){toast('Cinema Ambilight unlocks with SquadRoom Pro!');return openProModal()}
   const on=$('playerBox').classList.toggle('ambilight')
   $('ambiBtn').textContent=on?'✨ Ambilight: ON':'✨ Ambilight'
   toast(on?'Cinema Ambilight Glow ON':'Ambilight OFF')
  }
  $('fullBtn').onclick=()=>{
   const box=$('playerBox')
   const on=box.classList.toggle('theater')
   document.body.classList.toggle('cinema',on)
   $('fullBtn').textContent=on?'✕ Exit Cinema':'⛶ Cinema Full'
   if(on){
    setStatusBar('#000000')
    if(document.documentElement.requestFullscreen)document.documentElement.requestFullscreen().catch(()=>{})
    try{screen.orientation?.lock?.('landscape').catch(()=>{})}catch{}
   }else{
    setStatusBar()
    if(document.fullscreenElement)document.exitFullscreen().catch(()=>{})
    try{screen.orientation?.unlock?.()}catch{}
   }
  }
  $('speed').onchange=()=>{
   const r=Number($('speed').value)||1
   if(r!==1&&!account?.pro&&!s.people[0]?.pro){$('speed').value='1';toast('Custom playback speed (0.5x–2x) unlocks with SquadRoom Pro!');return openProModal()}
   if(s.film?.yt&&ytPlayer?.setPlaybackRate){ytPlayer.setPlaybackRate(r);send('video',{key:s.film.key,time:ytPlayer.getCurrentTime?.()||0,playing:ytPlayer.getPlayerState?.()===1,rate:r})}
   else if($('movie')&&!$('movie').hidden){$('movie').playbackRate=r;send('video',{key:s.film.key,time:$('movie').currentTime,playing:!$('movie').paused&&!$('movie').ended,rate:r})}
  }
  lInput.onchange=async()=>{
   const file=lInput.files[0];if(!file)return
   if(localObjUrl)URL.revokeObjectURL(localObjUrl)
   localObjUrl=URL.createObjectURL(file)
   const v=$('movie')
   if(s.film?.local){
    localFileKey=s.film.key;v.src=localObjUrl;v.hidden=false;$('localPrompt').hidden=true
    videoTime=0;toast('Local movie matched & synced!')
    watch(a)
   }else{
    try{await api('localFilm',{name:file.name});gainXP(10);await sync();if(s.film?.local){localFileKey=s.film.key;v.src=localObjUrl;v.hidden=false;$('localPrompt').hidden=true;toast('Local Sync ready! Friends pick the same file.')}}catch(err){toast(err.message)}
   }
   lInput.value=''
  }
  input.onchange=async()=>{
   const file=input.files[0];if(!file)return
   input.disabled=true
   try{
    const ext=file.name.split('.').pop().toLowerCase(),mime=file.type||({mp4:'video/mp4',webm:'video/webm',mkv:'video/x-matroska',mov:'video/quicktime',mp3:'audio/mpeg',m4a:'audio/mp4'}[ext]||'video/mp4');const {key}=await api('upload',{size:file.size,mime})
    const size=4194304
    for(let offset=0;offset<file.size;offset+=size){
     if(!$('file')||input!==$('file'))return
     label.textContent='Uploading '+Math.floor(offset*100/file.size)+'%'
     const res=await fetch('/part/'+key+'/'+offset/size,{method:'PUT',headers:{'X-Guest':id},body:file.slice(offset,offset+size)})
     if(!res.ok)throw Error('Upload interrupted. Try again.')
    }
    await api('publish',{key,name:file.name});gainXP(15);label.textContent='Ready for everyone · Original quality';await sync()
   }catch(err){label.textContent=err.message}finally{input.disabled=false;input.value=''}
  }
 }
 // Render Playlist Queue
 const q=s.queue||[],qBox=$('queueBox'),nextBtn=$('nextQBtn')
 if(nextBtn)nextBtn.hidden=!q.length
 if(qBox){
  qBox.hidden=!q.length
  const qk=JSON.stringify(q)
  if(qBox.dataset.qk!==qk){
   qBox.dataset.qk=qk
   qBox.innerHTML='<h4>🎵 Up Next ('+q.length+')</h4>'+q.map((it,idx)=>'<div class=qitem><span>'+(idx+1)+'. '+esc(it.name)+' <small>· '+esc(it.by)+'</small></span><button type=button data-qrm="'+idx+'">✕</button></div>').join('')
   qBox.querySelectorAll('[data-qrm]').forEach(b=>b.onclick=()=>send('queueRemove',+b.dataset.qrm))
  }
 }
 const v=$('movie'),z=s.video,box=$('playerBox'),ctrls=$('watchCtrls'),ytWrap=$('ytWrap'),tap=$('tapSync'),lp=$('localPrompt')
 if(!s.film){box.hidden=ctrls.hidden=true;return}
 box.hidden=ctrls.hidden=false
 $('filmName').textContent=(s.film.local?'📁 Local Sync: ':'')+s.film.name
 if(s.film.yt){
  v.hidden=true;lp.hidden=true;if(!v.paused)v.pause();ytWrap.hidden=false
  if(ytKey!==s.film.key){
   ytKey=s.film.key;videoTime=0;tap.hidden=true
   const key=s.film.key,vid=s.film.yt
   loadYT().then(YT=>{
    if(ytKey!==key)return
    if(ytPlayer&&ytPlayer.loadVideoById){ytPlayer.loadVideoById(vid);return}
    let save
    ytPlayer=new YT.Player('ytPlayer',{
     videoId:vid,width:'100%',height:'100%',
     playerVars:{playsinline:1,rel:0,modestbranding:1,origin:location.origin},
     events:{
      onReady:()=>{videoTime=0;watch(a)},
      onStateChange:ev=>{
       if(ev.data===0&&s.queue?.length&&s.me===s.people[0]?.key){send('queueNext');return}
       if(Date.now()<remoteUntil||ytKey!==key)return
       if(ev.data===1||ev.data===2){
        clearTimeout(save);save=setTimeout(()=>{
         if(ytKey===key)send('video',{key,time:ytPlayer.getCurrentTime?.()||0,playing:ev.data===1,rate:ytPlayer.getPlaybackRate?.()||1})
        },180)
       }
      }
     }
    })
   })
   $('align').onclick=()=>{videoTime=0;watch(a)}
   tap.onclick=()=>{tap.hidden=true;videoTime=0;watch(a)}
  }
  if(ytPlayer&&ytPlayer.getPlayerState&&z){
   const desired=z.time+(z.playing?(s.now-z.t)/1000*(z.rate||1):0)
   const cur=ytPlayer.getCurrentTime?.()||0,st=ytPlayer.getPlayerState()
   const isNew=z.t!==videoTime,drift=Math.abs(cur-desired)
   if(isNew||(z.playing&&drift>1.2&&Date.now()>remoteUntil)){
    const manual=videoTime===0;videoTime=z.t
    if(z.by===s.me&&!manual&&drift<=1.2)return
    remoteUntil=Date.now()+900
    if(z.rate&&ytPlayer.setPlaybackRate){ytPlayer.setPlaybackRate(z.rate);$('speed').value=String(z.rate)}
    if(drift>0.7)ytPlayer.seekTo(desired,true)
    if(z.playing&&st!==1)ytPlayer.playVideo()
    if(!z.playing&&st===1)ytPlayer.pauseVideo()
   }
  }
  return
 }
 ytWrap.hidden=true;if(ytPlayer&&ytPlayer.pauseVideo)try{ytPlayer.pauseVideo()}catch{}
 if(s.film.local){
  if(localFileKey!==s.film.key||!localObjUrl){
   v.hidden=true;lp.hidden=false
   $('localPromptTxt').textContent='Select "'+s.film.name+'" from your device to watch in 4K sync'
   return
  }
  lp.hidden=true;v.hidden=false
 }else{
  lp.hidden=true;v.hidden=false
 }
 if(v.dataset.film!==s.film.key){
  v.onplay=v.onpause=v.onseeked=v.onended=null
  const key=s.film.key;v.dataset.film=key;v.src=s.film.local?localObjUrl:(s.film.url||('/film/'+key));tap.hidden=true
  videoTime=0
  v.onloadedmetadata=()=>{
   let save
   const broadcast=()=>{if(Date.now()<remoteUntil||!v.isConnected||v.seeking)return;clearTimeout(save);save=setTimeout(()=>{if(v.isConnected&&v.dataset.film===key)send('video',{key,time:v.currentTime,playing:!v.paused&&!v.ended,rate:v.playbackRate||1})},150)}
   v.onplay=v.onpause=v.onseeked=broadcast
   v.onended=()=>{if(s.queue?.length&&s.me===s.people[0]?.key)send('queueNext')}
   watch(a)
  }
  v.onerror=()=>toast('File expired or unsupported. Try MP4 with AAC audio.')
  $('align').onclick=()=>{videoTime=0;watch(a)}
  tap.onclick=()=>{tap.hidden=true;videoTime=0;v.muted=false;watch(a)}
 }
 if(v.readyState&&z){
  const desired=z.time+(z.playing?(s.now-z.t)/1000*(z.rate||1):0)
  const isNew=z.t!==videoTime,drift=Math.abs(v.currentTime-desired)
  if(isNew||(z.playing&&drift>0.9&&Date.now()>remoteUntil)){
   const manual=videoTime===0;videoTime=z.t
   if(z.by===s.me&&!manual&&drift<=0.9)return
   remoteUntil=Date.now()+850
   if(z.rate){v.playbackRate=z.rate;$('speed').value=String(z.rate)}
   if(drift>0.45&&Number.isFinite(v.duration))v.currentTime=Math.min(v.duration,Math.max(0,desired))
   if(z.playing)v.play().then(()=>{tap.hidden=true}).catch(()=>{tap.hidden=false;toast('Tap "Tap to Sync & Play"')})
   else{v.pause();tap.hidden=true}
  }
 }
}
function landscape(){
const c=$('art'),g=c.getContext('2d'),w=c.width,h=c.height
let seed=777,r=()=>((seed=seed*16807%2147483647)/2147483647)
function box(x,y,a,b,col){g.fillStyle=col;g.fillRect(Math.floor(x),Math.floor(y),a,b)}
let grad=g.createLinearGradient(0,0,0,h)
;['#221853','#55369b','#a95bb0','#fa938d','#432462'].forEach((v,i)=>grad.addColorStop(i/4,v))
box(0,0,w,h,grad)
for(let i=0;i<220;i++){let x=r()*w,y=r()*87;box(x,y,1,1,'#fff4cf');if(i%17===0){box(x-1,y,3,1,'#ffecef');box(x,y-1,1,3,'#ffecef')}}
for(let i=0;i<13;i++){let y=42+r()*35,x=r()*w;for(let j=0;j<9;j++)box(x+r()*36,y+r()*4,6+Math.floor(r()*20),1,'#fca2c844')}
for(let y=-16;y<=16;y++)for(let x=-16;x<=16;x++)if(x*x+y*y<254&&(x-7)**2+(y+6)**2>180)box(305+x,31+y,1,1,'#fff0c3')
for(let i=0;i<3;i++)for(let x=0;x<w;x++){let y=84+i*14+Math.sin(x/23+i)*10+Math.sin(x/11+4*i)*5+Math.sin(x/5)*2+r()*2;box(x,y,1,90,['#75418a','#462e70','#2b2254'][i])}
function tree(x,y,H,col){box(x-1,y-H,2,H,col);for(let a=0;a<H*.88;a++){let d=Math.floor((a*.14+a%(H/4)*.38));box(x-d,y-H+a,2*d+1,1,col)}}
for(let i=0;i<90;i++){let x=r()*w;tree(x,131,12+r()*30,'#211c46')}
for(let x=0;x<w;x++)box(x,121+Math.sin(x/23)*5+r()*3,1,50,'#14132e')
;[18,102,139,165,378,398,410,427].forEach((x,i)=>tree(x,137,[86,60,83,42,57,88,65,104][i],'#12112b'))
for(let i=0;i<100;i++)box(100+r()*340,130+r()*30,2,1,'#573a74')
function ghost(x,y,b,flip){
g.save();g.translate(x,y);g.scale(flip?-2:2,2)
const rows=['     kkkkkk     ','   kkwwwwwwkk   ','  kwwwwwwwwwwk  ',' kwwwwwwwwwwwwk ',' kwwwwwwwwwwwwk ','kwwwwwwwwwwwwwwk','kwwwwwwwkkwwwkkk','kwwwwwwwkkwwwkkk','kwwwwwwwwwwwwwwk','kwwwwwppwwkkwwpk','kwwwwwwwwwwwwwbk','kwwwwwwwwwwwwwbk','kwwwwwwwwwwwwbbk','kwwwbbwwwbbwwwbk','kwbbkkbbbk kbbbk','kbkk  kkk   kkk ','kk              ']
rows.forEach((row,j)=>[...row].forEach((a,i)=>{if(a!==' ')box(i,j,1,1,({k:'#171331',w:'#fff2ef',b,p:'#ff809c'})[a])}))
box(1,4,2,7,'#171331');box(2,2,2,2,'#171331');box(4,1,2,1,'#171331');box(5,0,7,1,'#171331');box(0,6,5,6,'#171331');box(1,6,3,5,b);box(1,7,1,2,'#fff');g.restore()}
ghost(216,89,'#9962fa',false);ghost(335,86,'#45dccc',true)
let glow=g.createRadialGradient(276,118,0,276,118,43);glow.addColorStop(0,'#ff6c3aa8');glow.addColorStop(1,'#ff662200');box(230,72,90,90,glow)
for(let i=0;i<3;i++)box(261+i*2,126+i*2,28,2,['#7f3850','#f1814f','#522440'][i])
for(let a=0;a<3;a++)for(let i=-10;i<=10;i++){let n=Math.max(0,23-a*6-Math.abs(i)*2+Math.sin(i)*4);box(276+i,126-n,1,Math.ceil(n),['#fe5636','#ffa523','#fff29e'][a])}
for(let i=0;i<14;i++)box(264+r()*27,87+r()*25,1,2,'#ffdb60')
}
requestAnimationFrame(landscape)
const icons=['','<path d="M6 5l7 7m0-7l-7 7M22 23l6 6m0-6l-6 6"/><circle cx="25" cy="9" r="4"/><circle cx="9" cy="25" r="4"/>','<path d="M20 2L6 20h10l-2 12 14-19H18z"/>','<rect x="7" y="5" width="20" height="25" rx="4" transform="rotate(12 17 17)"/><path d="M17 21c-11-8-2-12 0-8 4-4 10 2 0 8Z"/>','<path d="M4 15v5m6-11v16m7-21v26m7-21v16m6-10v5"/>','<rect x="3" y="6" width="28" height="22" rx="5"/><path d="M14 12l8 5-8 5z"/>','<path d="M5 29l2-8L24 4q2-2 6 4L13 27zM20 8l6 6M7 21l6 6"/>','<circle cx="17" cy="11" r="5"/><path d="M7 28a10 10 0 0120 0"/><circle cx="27" cy="14" r="3"/><circle cx="7" cy="14" r="3"/>']
const descriptions=['','Two players','Test your squad','Break the ice','Play funny sounds','Watch together','Sketch together','Random group & seats']
on('refreshGroups',loadPublicGroups)
on('createPubGroup',()=>dialog('create',7))
on('joinRandomGroup',async()=>{
 await loadPublicGroups()
 if(!publicRoomsCache.length){toast('No live group yet — creating one for you!');return dialog('create',7)}
 const pick=publicRoomsCache[Math.floor(Math.random()*publicRoomsCache.length)]
 quickJoinPublic(pick.code)
})
$('cards').innerHTML=[7,5,6,2,3,1,4].map(i=>'<button class="card c'+i+'" data-i="'+i+'"><span class="tile"><svg viewBox="0 0 34 34">'+icons[i]+'</svg></span><span>'+modes[i]+'<small>'+descriptions[i]+'</small></span><i>↗</i></button>').join('')
let pending=0
function dialog(type,i=0){
 pending=i
 $('title').textContent=type==='join'?'Join a room':type==='edit'?'Guest profile':i?modes[i]:'Create a room'
 $('action').textContent=type==='edit'?'Save':type==='join'?'Join room':'Create room'
 $('codefield').hidden=type!=='join'
 const cf=$('customCodeField')
 if(cf){cf.hidden=type!=='create';$('customCode').value='';$('customCode').disabled=!account?.pro;$('customCodeHint').hidden=!!account?.pro}
 $('form').dataset.type=type;$('modal').showModal()
}
on('customCodeHint',()=>{$('modal').close();openProModal()})
on('create',()=>dialog('create'));on('join',()=>dialog('join'));on('profile',()=>{if(room)accountSheet();else tab(4)});on('close',()=>$('modal').close())
document.querySelectorAll('.card').forEach(b=>b.onclick=()=>dialog('create',+b.dataset.i))
async function api(op,data,code=room){
 const res=await fetch('/room',{method:'POST',signal:AbortSignal.timeout?.(12000),headers:{'Content-Type':'application/json'},body:JSON.stringify({op,data,id,name,room:code,round:s?.round})})
 const result=await res.json()
 if(result.error)throw Error(result.error)
 return result
}
$('form').onsubmit=async e=>{
 e.preventDefault();name=$('name').value.trim().slice(0,20)||'Guest';localStorage.setItem('nick',name);profile()
 const type=$('form').dataset.type
 if(type==='edit')return $('modal').close()
 const custom=type==='create'&&account?.pro?$('customCode').value.trim().toUpperCase().replace(/[^A-Z0-9]/g,''):''
 if(custom&&custom.length<4){$('err').textContent='Custom code must be 4–8 letters/numbers.';return}
 const code=type==='join'?$('code').value.trim().toUpperCase():(custom||Array.from(crypto.getRandomValues(new Uint8Array(8)),n=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[n%32]).join(''))
 $('action').disabled=true
 try{audio??=new (window.AudioContext||window.webkitAudioContext)();audio.resume();await api(type,modes[pending],code);room=code;saveRecent(code,modes[pending]);gainXP(15);document.body.classList.add('inside');$('modal').close();$('home').hidden=true;$('live').hidden=false;$('profile').disabled=true;$('roomid').textContent=code;lastSound=Date.now();await sync();scheduleSync()}
 catch(e){$('err').textContent=e.message}finally{$('action').disabled=false}
}
$('modal').onclose=()=>$('err').textContent=''
if(location.hash.length>=5&&location.hash.length<=9){$('code').value=location.hash.slice(1).toUpperCase();dialog('join')}
async function send(op,d){try{await api(op,d);await sync()}catch(e){toast(e.message)}}
let lastSync=Date.now()
async function sync(){
 if(!room||busy||leaving)return
 busy=true
 try{let next=await api('sync');if(!room)return;lastSync=Date.now();s=next;render();$('status').textContent='Connected'}
 catch(e){if(e.message.includes('expired')||e.message.includes('removed')){stop();room=''}$('status').textContent=e.message==='Failed to fetch'?'Reconnecting…':e.message}
 finally{busy=false}
}
let syncT=null
function syncDelay(){
 if(document.hidden)return 9000
 if(local||joining||s?.people?.some(p=>p.call))return 1300
 return 2400
}
function scheduleSync(){
 clearTimeout(syncT)
 if(!room||leaving)return
 syncT=setTimeout(async()=>{await sync();scheduleSync()},syncDelay())
}
window.addEventListener('online',sync)
on('copy',async()=>{let url=location.origin+location.pathname+'#'+room;try{await navigator.clipboard.writeText(url);toast('Invite copied')}catch{prompt('Copy invite',url)}})
let leaving=false
window.addEventListener('pagehide',e=>{
 if(!room||leaving)return
 stop()
 fetch('/room',{method:'POST',keepalive:true,headers:{'Content-Type':'application/json'},body:JSON.stringify({room,id,op:'leave'})}).catch(()=>{})
})
on('leave',async()=>{leaving=true;stop();try{await api('leave')}catch{}location.replace(location.pathname+'?home='+Date.now())})
on('lock',()=>send('lock'))
let chatReply=null,lastTypePing=0
function setReply(name,text){
 chatReply=name?{name,text:text||'Photo'}:null
 const bar=$('replyBar')
 if(!bar)return
 bar.hidden=!chatReply
 if(chatReply){$('replyTxt').textContent=chatReply.name+': '+chatReply.text;$('msg').focus()}
}
on('replyCancel',()=>setReply(null))
$('msg').addEventListener('input',()=>{
 if(!room||Date.now()-lastTypePing<2500)return
 lastTypePing=Date.now()
 api('typing',!!$('msg').value.trim()).catch(()=>{})
})
on('chatPhotoBtn',()=>$('chatPhotoInput').click())
$('chatPhotoInput').onchange=async()=>{
 const f=$('chatPhotoInput').files[0];if(!f)return
 $('chatPhotoInput').value=''
 try{
  const bmp=await createImageBitmap(f)
  const maxD=480,sc=Math.min(1,maxD/Math.max(bmp.width,bmp.height))
  const cv=document.createElement('canvas');cv.width=Math.max(1,Math.round(bmp.width*sc));cv.height=Math.max(1,Math.round(bmp.height*sc))
  cv.getContext('2d').drawImage(bmp,0,0,cv.width,cv.height);bmp.close?.()
  let q=0.72,dataUrl=cv.toDataURL('image/jpeg',q)
  while(dataUrl.length>32000&&q>0.3){q-=0.12;dataUrl=cv.toDataURL('image/jpeg',q)}
  const payload={text:$('msg').value.trim(),img:dataUrl,reply:chatReply}
  $('msg').value='';setReply(null);gainXP(6);await send('chat',payload)
 }catch{toast('Could not process image. Try a JPG/PNG photo.')}
}
$('chat').onsubmit=async e=>{
 e.preventDefault()
 let v=$('msg').value.trim()
 if(v){
  $('msg').value=''
  const payload=chatReply?{text:v,reply:chatReply}:v
  setReply(null);gainXP(3);await send('chat',payload)
 }
}
on('imgModalClose',()=>$('imgModal').close())
$('imgModal').onclick=e=>{if(e.target===$('imgModal'))$('imgModal').close()}
function tone(n){
 if(!audio)return
 if(n>=6){
  const t0=audio.currentTime
  if(n===6||n===8){
   // Applause / Crowd Cheer noise bursts
   const len=Math.floor(audio.sampleRate*(n===8?1.0:0.85)),buf=audio.createBuffer(1,len,audio.sampleRate),ch=buf.getChannelData(0)
   for(let i=0;i<len;i++)ch[i]=(Math.random()*2-1)*Math.sin(Math.PI*i/len)*(n===8?.16:.11)*(0.6+0.4*Math.sin(i/(n===8?900:350)))
   const src=audio.createBufferSource();src.buffer=buf
   const flt=audio.createBiquadFilter();flt.type='bandpass';flt.frequency.value=n===8?950:1400
   src.connect(flt).connect(audio.destination);src.start(t0);return
  }
  const seqs={
   7:{t:'triangle',f:[160,170,180,190,210,240,320,520],d:.07},
   9:{t:'sine',f:[130,98,74,55],d:.16},
   10:{t:'triangle',f:[520,660,520,660,480,620],d:.085},
   11:{t:'sawtooth',f:[720,420,180,75],d:.11}
  }
  const q=seqs[n]||seqs[7]
  q.f.forEach((fr,j)=>{const t=t0+j*q.d,o=audio.createOscillator(),g=audio.createGain();o.type=q.t;o.frequency.value=fr;g.gain.setValueAtTime(.07,t);g.gain.exponentialRampToValueAtTime(.0001,t+q.d+.08);o.connect(g).connect(audio.destination);o.start(t);o.stop(t+q.d+.1)})
  return
 }
 [0,1,2,3].forEach(j=>{let t=audio.currentTime+j*.105,o=audio.createOscillator(),a=audio.createGain();o.type=['sine','triangle','square','sawtooth','sine','triangle'][n];o.frequency.value=[[440,554,659,880],[330,260,196,130],[660,330,660,330],[90,85,60,55],[880,1175,1568,2093],[400,440,400,600]][n][j];a.gain.setValueAtTime(.05,t);a.gain.exponentialRampToValueAtTime(.0001,t+.16);o.connect(a).connect(audio.destination);o.start(t);o.stop(t+.18)})
}
let lastEntryId=''
function showVipEntry(en){
 if(!en||!en.id||lastEntryId===en.id||s.now-en.t>7000)return
 lastEntryId=en.id
 tone(4)
 const old=document.querySelector('.vipEntry');if(old)old.remove()
 const el=document.createElement('div');el.className='vipEntry glass'
 el.innerHTML=avatarHtml({photo:en.photo,avatar:en.avatar,name:en.name,pro:true,frame:en.frame||'gold'},'miniAv')+'<div><b>👑 '+esc(en.name)+' entered the room</b>'+(en.vibe?'<small>'+esc(en.vibe)+'</small>':'')+'</div>'
 document.body.append(el)
 setTimeout(()=>{el.classList.add('out');setTimeout(()=>el.remove(),400)},3600)
}
const roomAmbs=[['default','🎨 Ambience'],['cinema','🎬 Cinema'],['aurora','🌌 Aurora'],['sunset','🌅 Sunset'],['obsidian','🖤 Obsidian']]
on('ambBtn',()=>{
 if(!account?.pro){toast('Host Room Ambience unlocks with SquadRoom Pro!');return openProModal()}
 const cur=roomAmbs.findIndex(x=>x[0]===(s?.ambience||'default'))
 const next=roomAmbs[(cur+1)%roomAmbs.length]
 send('ambience',next[0]);toast('Room Ambience: '+next[1])
})
function render(){
 const host=s.me===s.people[0]?.key,m=modes.indexOf(s.mode)
 $('lock').hidden=!host;$('lock').textContent=s.locked?'Unlock':'Lock';$('choose').disabled=!host;$('choose').value=s.mode
 if($('ambBtn')){$('ambBtn').hidden=!host;const am=roomAmbs.find(x=>x[0]===(s.ambience||'default'))||roomAmbs[0];$('ambBtn').textContent=am[1]}
 document.body.dataset.amb=s.ambience||'default'
 showVipEntry(s.entry)
 renderModeStrip(host,m);renderPoll(host)
 const pKey=host+':'+s.people.map(p=>p.key+p.name+(p.photo||'')+(p.pro?1:0)+(p.frame||'')+(p.vibe||'')).join('|')
 if($('people').dataset.pk!==pKey){
  $('people').dataset.pk=pKey
  $('people').innerHTML=s.people.map((p,i)=>'<span class=pchip data-mpk="'+p.key+'" title="Tap to view profile">'+avatarHtml(p,'miniAv')+'<span>'+nameHtml(p)+(i?'':' ♛')+(p.vibe?' <em class=vibeMini>'+esc(p.vibe)+'</em>':'')+'</span>'+(host&&i?'<button data-remove="'+p.key+'">×</button>':'')+'</span>').join('')
  $('people').querySelectorAll('[data-mpk]').forEach(el=>el.onclick=e=>{if(e.target.closest('button'))return;const u=s.people.find(x=>x.key===el.dataset.mpk);if(u)showMiniProfile(u)})
  $('people').querySelectorAll('button').forEach(b=>b.onclick=e=>{e.stopPropagation();if(confirm('Remove this person from the room?'))send('remove',b.dataset.remove)})
 }
 const msgs=$('msgs'),latest=s.chat.at(-1)
 if(latest&&latest.t!==lastChat){if(!chatOpen&&latest.key!==s.me)$('dot').hidden=false;cinemaFeed(latest.name,latest.text||(latest.img?'📷 Sent a photo':''));lastChat=latest.t}
 const chatKey=s.chat.length+':'+String(latest?.t||'')
 if(msgs.dataset.last!==chatKey){
  msgs.dataset.last=chatKey
  msgs.innerHTML=s.chat.map((x,idx)=>{
   const mine=x.key===s.me
   const rep=x.reply?'<div class=mRep><b>'+esc(x.reply.name)+'</b> '+esc(x.reply.text)+'</div>':''
   const pic=x.img?'<img class=mImg src="'+x.img+'" alt="Shared photo" loading=lazy>':''
   const txt=x.text?'<span class=mTxt>'+esc(x.text)+'</span>':''
   return '<div class="mbub'+(mine?' mine':'')+'" data-cidx="'+idx+'">'+rep+'<div class=mMeta><span class=mSender data-cmk="'+x.key+'">'+avatarHtml(x,'chatAv')+'<b>'+nameHtml(x)+'</b>'+(x.vibe?'<em class=vibeMini>'+esc(x.vibe)+'</em>':'')+'</span><button type=button class=mRepBtn data-ridx="'+idx+'" title="Reply">↩</button></div>'+pic+txt+'</div>'
  }).join('')||'<small class=muted>Say hello or drop a photo for your squad!</small>'
  msgs.querySelectorAll('[data-cmk]').forEach(el=>el.onclick=e=>{e.stopPropagation();const u=s.people.find(p=>p.key===el.dataset.cmk);if(u)showMiniProfile(u)})
  msgs.querySelectorAll('[data-ridx]').forEach(b=>b.onclick=e=>{
   e.stopPropagation();const m=s.chat[+b.dataset.ridx];if(m)setReply(m.name,m.text||'📷 Photo')
  })
  msgs.querySelectorAll('.mImg').forEach(im=>im.onclick=e=>{
   e.stopPropagation();$('imgModalPic').src=im.src;$('imgModal').showModal()
  })
  msgs.scrollTop=msgs.scrollHeight
 }
 const tEl=$('typingNote')
 if(tEl){
  const ty=s.typing||[]
  tEl.hidden=!ty.length
  if(ty.length)tEl.textContent=(ty.length===1?ty[0]+' is':ty.slice(0,2).join(', ')+' are')+' typing…'
 }
 if(s.sound&&s.sound.t>lastSound){tone(s.sound.n);lastSound=s.sound.t}
 let a=$('activity')
 if(mode!==s.round){if($('movie')){$('movie').onpause=null;$('movie').pause()}a.innerHTML='';mode=s.round;videoTime=0}
 let out=''
 if(!m)out='<h2>Your room is ready</h2><p>Invite a friend or pick an activity above.</p>'
 if(m===1)out='<h3>'+esc(s.win||((s.people[s.turn]?.name||'Waiting for player 2')+' · '+'XO'[s.turn]))+'</h3><div class="board">'+s.board.map((v,i)=>'<button data-play="'+i+'">'+v+'</button>').join('')+'</div>'
 if(m===2){
 let q=questions[s.q],done=s.me in s.answers
 out=q?'<small>Question '+(s.q+1)+' / '+questions.length+'</small><h3>'+q[0]+'</h3>'+q.slice(1,4).map((v,i)=>'<button data-answer="'+i+'" '+(done?'disabled':'')+'>'+v+(done&&i===q[4]?' ✓':'')+'</button>').join('')+(host?'<button data-next>Next →</button>':''):'<h2>Final scores</h2>'
 out+='<p>'+s.people.map(p=>esc(p.name)+' '+(s.scores[p.key]||0)).join(' • ')+'</p>'}
 if(m===3)out='<h2>'+esc(s.prompt||'Pick a card')+'</h2>'+['Truth','Dare','Skip'].map((v,i)=>'<button data-card="'+i+'">'+v+'</button>').join('')
 if(m===4)out='<div class=sbWrap>'+['🏆 Victory','😅 Oops','🚨 Alarm','⚡ Buzz','✨ Magic','🏀 Boing'].map((v,i)=>'<button data-sound="'+i+'">'+v+'</button>').join('')+'</div><div class=sbVipHead>👑 VIP Pro Soundboard</div><div class=sbWrap>'+['👏 Applause','🥁 Drumroll','🎉 Cheer','🎬 Bass Drop','😂 Laugh','🎤 Mic Drop'].map((v,i)=>'<button class=vipSbBtn data-sound="'+(i+6)+'">'+v+(account?.pro?'':' 🔒')+'</button>').join('')+'</div>'
 if(m<5){
 if(a.dataset.out!==out||!a.children.length){a.dataset.out=out;a.innerHTML=out;a.querySelectorAll('button').forEach(b=>b.onclick=()=>{let [op,v]=Object.entries(b.dataset)[0];if(op==='sound'&&+v>=6&&!account?.pro){toast('VIP Soundboard unlocks with SquadRoom Pro!');return openProModal()}send(op,op==='answer'?{i:+v,q:s.q}:+v)})}}
 if(m===5)watch(a)
 if(m===6){
 if(!a.children.length){a.innerHTML='<p>Draw a clue. Friends guess in chat.</p><canvas id=pad width=600 height=320></canvas>';let c=$('pad'),points
 function point(e){let b=c.getBoundingClientRect();points.push(Math.round((e.clientX-b.left)*600/b.width),Math.round((e.clientY-b.top)*320/b.height))}
 c.onpointerdown=e=>{c.setPointerCapture(e.pointerId);points=[];point(e)}
 c.onpointermove=e=>{if(points&&points.length<600){point(e);paint(points)}}
 c.onpointerup=()=>{if(points)send('draw',points);points=null};c.onpointercancel=()=>points=null}
 $('pad').getContext('2d').clearRect(0,0,600,320);s.strokes.forEach(paint)
 }
 if(m===7)renderStage(a,host)
 $('reset').hidden=!host||!m;refreshCalls();burst()
}
function renderStage(a,host){
 const seats=s.seats||Array(6).fill(null),q=s.seatQueue||[]
 const seatedCount=seats.filter(Boolean).length
 const mySeat=seats.indexOf(s.me)
 const amWaiting=q.some(x=>x.key===s.me)
 const viewers=s.people.filter(p=>!seats.includes(p.key))
 const title=s.stageTitle||(s.people[0]?.name+"'s Live Group")
 const key=JSON.stringify({seats,q,p:s.people.map(x=>[x.key,x.name,x.avatar,x.photo||'',!!x.pro,x.frame||'',x.vibe||'',!!x.call]),sl:s.seatLocked,pub:s.isPublic,title,host,me:s.me})
 if(a.dataset.stageKey===key)return
 a.dataset.stageKey=key
 const seatHtml=seats.map((k,i)=>{
  const u=k?s.people.find(x=>x.key===k):null
  if(!u)return '<div class="seat empty"><div class=sAv>'+(s.seatLocked?'🔒':'🪑')+'</div><b>Seat '+(i+1)+'</b><small>'+(s.seatLocked?'Locked':'Empty')+'</small></div>'
  const isAdm=i===0
  return '<div class="seat occupied'+(u.call?' live':'')+'" data-smpk="'+u.key+'"><div class=sAv>'+avatarHtml(u,'seatAvImg')+'</div><b>'+(isAdm?'👑 ':'')+nameHtml(u)+(u.key===s.me?' (You)':'')+'</b>'+(u.vibe?'<span class=vibeMini>'+esc(u.vibe)+'</span>':'')+'<small>'+(u.call?'🎙️ On Call':'Seated')+'</small>'+(host&&!isAdm?'<div class=sBtns><button data-skick="'+u.key+'">Remove</button><button class=danger data-sban="'+u.key+'">Block</button></div>':'')+'</div>'
 }).join('')
 const adminBar=host?'<div class=adminBar><button id=sLockBtn>'+(s.seatLocked?'🔓 Unlock Seats':'🔒 Lock Seats')+'</button><button id=sPubBtn>'+(s.isPublic?'🌐 Public Group':'🔒 Private Group')+'</button><button id=sTitleBtn>✏️ Topic</button></div>':''
 const userBar=!host?(mySeat>0?'<div class=stageAct><button id=sStepDown>Step Down from Seat</button></div>':amWaiting?'<div class=stageAct><span class=waitBadge>✋ Waiting for Admin approval…</span><button id=sCancelReq>Cancel Request</button></div>':'<div class=stageAct><button id=sReqBtn class=primary'+(s.seatLocked?' disabled':'')+'>'+(s.seatLocked?'🔒 Seats Locked':'✋ Request Seat')+'</button></div>'):''
 const queueHtml=host&&q.length?'<div class=queueBox><h4>✋ Waiting for Seat ('+q.length+')</h4>'+q.map(x=>'<div class=qrow><span class=qUser>'+avatarHtml(x,'miniAv')+esc(x.name)+proTag(x)+'</span><div><button class=primary data-sapprove="'+x.key+'">Seat</button><button data-sreject="'+x.key+'">✕</button><button class=danger data-sban="'+x.key+'">Block</button></div></div>').join('')+'</div>':''
 const viewHtml='<div class=viewerBox><h4>👁️ Watching ('+viewers.length+')</h4><div class=vlist>'+(viewers.length?viewers.map(v=>'<span class=vchip data-smpk="'+v.key+'">'+avatarHtml(v,'miniAv')+'<span>'+nameHtml(v)+'</span>'+(host?'<button data-sapprove="'+v.key+'" title="Give Seat">+Seat</button><button class=danger data-sban="'+v.key+'" title="Block">🚫</button>':'')+'</span>').join(''):'<small class=muted>No audience waiting right now</small>')+'</div></div>'
 a.innerHTML='<div class=stageHead><h2>'+esc(title)+'</h2><div class=stageStats><span>👁️ '+s.people.length+' Watching</span><span>🎙️ '+seatedCount+'/6 Seats</span><span>✋ '+q.length+' Waiting</span><span>'+(s.isPublic?'🌐 Public':'🔒 Private')+'</span></div></div>'+adminBar+'<div class=seatGrid>'+seatHtml+'</div>'+userBar+queueHtml+viewHtml
 if($('sLockBtn'))$('sLockBtn').onclick=()=>send('seatLock')
 if($('sPubBtn'))$('sPubBtn').onclick=()=>send('publicToggle')
 if($('sTitleBtn'))$('sTitleBtn').onclick=()=>{const t=prompt('Group Topic / Name:',title);if(t&&t.trim())send('stageTitle',t.trim())}
 if($('sReqBtn'))$('sReqBtn').onclick=()=>send('seatReq')
 if($('sCancelReq'))$('sCancelReq').onclick=()=>send('seatCancel')
 if($('sStepDown'))$('sStepDown').onclick=()=>{if(local)hang();send('seatCancel')}
 a.querySelectorAll('[data-sapprove]').forEach(b=>b.onclick=()=>send('seatApprove',{key:b.dataset.sapprove}))
 a.querySelectorAll('[data-sreject]').forEach(b=>b.onclick=()=>send('seatReject',b.dataset.sreject))
 a.querySelectorAll('[data-skick]').forEach(b=>b.onclick=()=>send('seatKick',b.dataset.skick))
 a.querySelectorAll('[data-smpk]').forEach(el=>el.onclick=e=>{if(e.target.closest('button'))return;const u=s.people.find(x=>x.key===el.dataset.smpk);if(u)showMiniProfile(u)})
 a.querySelectorAll('[data-sban]').forEach(b=>b.onclick=()=>{if(confirm('Block this user from the group?'))send('remove',b.dataset.sban)})
}
function paint(arr){let g=$('pad').getContext('2d');g.strokeStyle='#38215c';g.lineWidth=4;g.beginPath();for(let i=0;i<arr.length;i+=2)g.lineTo(arr[i],arr[i+1]);g.stroke()}
const modeEmojis=['🛋️','⭕','⚡','🃏','🔊','🎬','🎨','🎙️']
const modeOrder=[5,7,6,2,3,1,4,0]
$('choose').innerHTML=modes.map(v=>'<option>'+v+'</option>').join('')
function pickMode(val){
 if(!s||val===s.mode)return
 if(!s.film||confirm('Switch activity and remove the current upload?')){send('mode',val);saveRecent(room,val)}
 else $('choose').value=s.mode
}
$('choose').onchange=e=>pickMode(e.target.value)
on('reset',()=>{if(!s.film||confirm('Restart and remove this upload?'))send('mode',s.mode)})
function renderModeStrip(host,cur){
 const strip=$('modeStrip')
 if(!strip)return
 const k=host+':'+cur
 if(strip.dataset.mk===k)return
 strip.dataset.mk=k
 strip.innerHTML=modeOrder.map(i=>'<button type=button class="mpill'+(i===cur?' active':'')+'" data-mi="'+i+'"'+(host?'':' disabled')+'><span>'+modeEmojis[i]+'</span> '+esc(modes[i])+'</button>').join('')+(host?'<button type=button class="mpill allBtn" id=openSheetBtn>⊞ All</button>':'')
 strip.querySelectorAll('[data-mi]').forEach(b=>b.onclick=()=>pickMode(modes[+b.dataset.mi]))
 if($('openSheetBtn'))$('openSheetBtn').onclick=openModeSheet
}
function openModeSheet(){
 const grid=$('sheetGrid')
 if(!grid)return
 const cur=modes.indexOf(s?.mode||'')
 grid.innerHTML=modeOrder.map(i=>'<button type=button class="scard'+(i===cur?' active':'')+'" data-sm="'+i+'"><i class=sico>'+modeEmojis[i]+'</i><b>'+esc(modes[i])+'</b><small>'+esc(descriptions[i]||'Chill & chat')+'</small></button>').join('')
 grid.querySelectorAll('[data-sm]').forEach(b=>b.onclick=()=>{$('modeSheet').close();pickMode(modes[+b.dataset.sm])})
 $('modeSheet').showModal()
}
on('sheetClose',()=>$('modeSheet').close())
$('modeSheet').onclick=e=>{if(e.target===$('modeSheet'))$('modeSheet').close()}

// Live Poll Widget
on('pollBtn',()=>$('pollModal').showModal())
on('pollClose',()=>$('pollModal').close())
$('pollModal').onclick=e=>{if(e.target===$('pollModal'))$('pollModal').close()}
$('pollForm').onsubmit=async e=>{
 e.preventDefault()
 const fd=new FormData(e.target)
 const q=String(fd.get('q')||'').trim()
 const opts=[fd.get('o1'),fd.get('o2'),fd.get('o3'),fd.get('o4')].map(x=>String(x||'').trim()).filter(Boolean)
 try{await send('pollCreate',{q,opts});e.target.reset();$('pollModal').close();gainXP(8);toast('Poll live!')}catch(err){toast(err.message)}
}
function renderPoll(host){
 const box=$('pollBox'),p=s?.poll
 if(!box)return
 if(!p){box.hidden=true;box.dataset.pk='';return}
 box.hidden=false
 const pk=JSON.stringify(p)+host+s.me
 if(box.dataset.pk===pk)return
 box.dataset.pk=pk
 const votes=Object.values(p.votes||{}),total=votes.length,myVote=p.votes?.[s.me]
 const canClose=host||p.by===s.me
 box.innerHTML='<div class=pollHead><strong>📊 '+esc(p.q)+'</strong><small>by '+esc(p.byName)+' · '+total+' vote'+(total===1?'':'s')+'</small>'+(canClose?'<button type=button id=closePollBtn>✕</button>':'')+'</div><div class=pollOpts>'+p.opts.map((o,i)=>{
  const cnt=votes.filter(v=>v===i).length,pct=total?Math.round(cnt*100/total):0
  return '<button type=button class="popt'+(myVote===i?' picked':'')+'" data-pv="'+i+'"><div class=pbar style=width:'+pct+'%></div><span>'+esc(o)+'</span><b>'+(total?pct+'% ('+cnt+')':'Vote')+'</b></button>'
 }).join('')+'</div>'
 box.querySelectorAll('[data-pv]').forEach(b=>b.onclick=()=>{gainXP(5);send('pollVote',+b.dataset.pv)})
 if($('closePollBtn'))$('closePollBtn').onclick=()=>send('pollClose')
}
let backup=null,invitedAt=0,tired=false,hadPeer=false
function clearBackup(){
 const b=backup;backup=null
 if(!b)return
 clearInterval(b.timer);b.node?.disconnect();b.input?.disconnect()
 b.out?.disconnect();$('backup').textContent='Use backup'
}
function encode64(data){let out='';for(let i=0;i<data.length;i+=8192)out+=String.fromCharCode(...data.subarray(i,i+8192));return btoa(out)}
function decode64(data){return Uint8Array.from(atob(data),x=>x.charCodeAt(0))}
async function enableBackup(){
 if(!local||peers.size!==1||!crypto.subtle){$('notice').close();return}
 if(backup){clearBackup();await publish();return}
 if(!$('notice').open){$('notice').showModal();return}$('notice').close()
 const b=backup={samples:[],queue:0,last:0,seq:0,out:audio.createGain()}
 try{
 await audio.resume();b.out.connect(audio.destination)
 b.pair=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveKey'])
 if(backup!==b)return
 b.pub=encode64(new Uint8Array(await crypto.subtle.exportKey('raw',b.pair.publicKey)))
 b.input=audio.createMediaStreamSource(local)
 b.node=audio.createScriptProcessor(2048,1,1)
 b.node.onaudioprocess=event=>{
 const input=event.inputBuffer.getChannelData(0),step=audio.sampleRate/12000
 for(let i=0;i<input.length;i+=step)b.samples.push(muted?0:Math.round(Math.max(-1,Math.min(1,input[Math.floor(i)]))*32767))
 if(b.samples.length>20000)b.samples.splice(0,b.samples.length-15000)
 }
 b.input.connect(b.node);b.node.connect(audio.destination)
 b.canvas=document.createElement('canvas');b.canvas.width=256;b.canvas.height=192
 $('backup').textContent='Stop backup'
 await publish()
 if(backup===b)b.timer=setInterval(()=>exchange(b),650)
 }catch{clearBackup();toast('Backup unavailable on this browser')}
}
on('backup',enableBackup);on('allowBackup',enableBackup);on('denyBackup',()=>$('notice').close())
async function exchange(b){
 if(b!==backup||b.busy||!local||peers.size!==1)return
 const e=[...peers.values()][0],them=s.people.find(p=>p.key===e.key),pub=them?.call?.pub
 if(!pub||e.pc.connectionState==='connected'){b.samples=[];return}
 b.busy=true
 try{
 if(b.other!==pub){
 const key=await crypto.subtle.importKey('raw',decode64(pub),{name:'ECDH',namedCurve:'P-256'},false,[])
 b.key=await crypto.subtle.deriveKey({name:'ECDH',public:key},b.pair.privateKey,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
 b.other=pub;b.last=0
 }
 let image=''
 const source=$('tile'+s.me)?.querySelector('video')
 if(outgoing()&&source?.videoWidth){
 const ctx=b.canvas.getContext('2d'),ratio=Math.min(256/source.videoWidth,192/source.videoHeight),w=source.videoWidth*ratio,h=source.videoHeight*ratio
 ctx.fillStyle='#17161c';ctx.fillRect(0,0,256,192);ctx.drawImage(source,(256-w)/2,(192-h)/2,w,h)
 image=b.canvas.toDataURL('image/jpeg',.45)
 }
 const pcm=muted?'':encode64(new Uint8Array(new Int16Array(b.samples).buffer));b.samples=[]
 const iv=crypto.getRandomValues(new Uint8Array(12))
 const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv},b.key,new TextEncoder().encode(JSON.stringify({pcm,image})))
 if(backup!==b)return
 const res=await api('packet',{sid,to:e.key,seq:++b.seq,blob:encode64(iv)+encode64(new Uint8Array(encrypted))})
 for(const packet of res.packets||[]){
 if(packet.seq<=b.last||b!==backup)continue
 const decoded=await crypto.subtle.decrypt({name:'AES-GCM',iv:decode64(packet.blob.slice(0,16))},b.key,decode64(packet.blob.slice(16)))
 if(backup!==b)return
 const data=JSON.parse(new TextDecoder().decode(decoded))
 b.last=packet.seq;b.received=Date.now()
 if(!started)started=Date.now()
 const tile=$('tile'+e.key)
 if(tile&&data.image.startsWith('data:image/jpeg;base64,'))tile.querySelector('img').src=data.image
 if(data.pcm){
 let samples=new Int16Array(decode64(data.pcm).buffer)
 const buf=audio.createBuffer(1,samples.length,12000),arr=buf.getChannelData(0)
 samples.forEach((x,i)=>arr[i]=x/32768)
 const source=audio.createBufferSource();source.buffer=buf;source.connect(b.out)
 if(b.queue<audio.currentTime||b.queue>audio.currentTime+1.5)b.queue=audio.currentTime+.12
 source.start(b.queue);b.queue+=buf.duration
 }
 }
 updateCall()
 }catch{if(backup===b&&!b.warned){b.warned=true;toast('Backup interrupted. Checking again…')}}finally{b.busy=false}
}

const peers=new Map()
let ringStart=0,sid='',joining=false,epoch=0,started=0,declined='',muted=false,facing='user',pinned='',wake,heartbeat=0,lastReaction=0
const calls=$('calls'),stage=$('stage'),getCam=()=>local?.getVideoTracks()[0]||null,getScreen=()=>sharing?.getVideoTracks()[0]||null,outgoing=()=>getScreen()||getCam()||null
const fresh=()=>Array.from(crypto.getRandomValues(new Uint32Array(4)),x=>x.toString(16)).join('')
const info=()=>({sid,pub:backup?.pub,camera:!!getCam(),muted,sharing:!!getScreen()})
function release(stream){stream?.getTracks().forEach(t=>t.stop())}
async function keepAwake(){try{if(local&&document.visibilityState==='visible'&&navigator.wakeLock)wake=await navigator.wakeLock.request('screen')}catch{}}
// Native App Lock: block right-click, long-press copy, pinch/ctrl zoom, add haptics
document.addEventListener('contextmenu',e=>{if(!e.target.closest('input,textarea'))e.preventDefault()})
document.addEventListener('selectstart',e=>{if(!e.target.closest('input,textarea'))e.preventDefault()})
document.addEventListener('gesturestart',e=>e.preventDefault(),{passive:false})
document.addEventListener('gesturechange',e=>e.preventDefault(),{passive:false})
document.addEventListener('wheel',e=>{if(e.ctrlKey)e.preventDefault()},{passive:false})
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&['+','-','=','0'].includes(e.key))e.preventDefault()})
document.addEventListener('click',e=>{if(e.target.closest('button'))navigator.vibrate?.(12)})

// Background Audio/Video Call & MediaSession Keep-Alive
let bgOsc=null
function bgKeepAlive(on){
 try{
  if(on){
   audio??=new (window.AudioContext||window.webkitAudioContext)()
   if(audio.state==='suspended')audio.resume().catch(()=>{})
   if(!bgOsc){const g=audio.createGain();g.gain.value=0.00001;const o=audio.createOscillator();o.frequency.value=1;o.connect(g).connect(audio.destination);o.start();bgOsc=o}
   if('mediaSession' in navigator){
    navigator.mediaSession.metadata=new MediaMetadata({title:'SquadRoom Live Call',artist:'Room '+(room||'Active'),album:'Background Audio Active'})
    navigator.mediaSession.playbackState='playing'
    navigator.mediaSession.setActionHandler('pause',()=>{})
    navigator.mediaSession.setActionHandler('play',()=>{audio?.resume().catch(()=>{})})
   }
  }else{
   if(bgOsc){try{bgOsc.stop()}catch{}bgOsc=null}
   if('mediaSession' in navigator)navigator.mediaSession.playbackState='none'
  }
 }catch{}
}
document.addEventListener('visibilitychange',()=>{
 if(local){audio?.resume().catch(()=>{});for(const v of stage.querySelectorAll('video'))v.play().catch(()=>{})}
 if(!document.hidden){keepAwake();sync()}
 scheduleSync()
})
document.addEventListener('fullscreenchange',()=>{
 if(!document.fullscreenElement){
  try{screen.orientation?.unlock?.()}catch{}
  const box=$('playerBox')
  if(box?.classList.contains('theater')){box.classList.remove('theater');document.body.classList.remove('cinema');if($('fullBtn'))$('fullBtn').textContent='⛶ Cinema Full'}
 }
})
function stop(){
 clearBackup();$('notice').close();$('minimize').textContent='↙';$('minimize').setAttribute('aria-label','Minimize call');hadPeer=false;invitedAt=0;tired=false;epoch++;joining=false;sid='';started=0;pinned='';muted=false;facing='user'
 for(const entry of peers.values())entry.pc.close()
 peers.clear();seen.clear();release(local);release(sharing);local=sharing=null
 voiceFxIdx=0;if($('vfxBtn'))$('vfxBtn').textContent='🎙️ Voice FX';stage.replaceChildren();calls.hidden=true;setHudOff(false);calls.classList.remove('mini','screenMode','fillMode','noCams');screenFill=hideCams=false;clearTimeout(hudTimer);if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});try{screen.orientation?.unlock?.()}catch{};$('incoming').hidden=true
 document.body.classList.remove('talking','compact');wake?.release().catch(()=>{});wake=null;bgKeepAlive(false);calls.style.cssText='';setStatusBar()
 $('unblock').hidden=true;$('moreTools').hidden=true
}
async function hang(){
 const old=sid;declined=s.people.find(x=>x.key!==s.me&&x.call)?.call.sid||''
 stop()
 if(old)await send('hang',{sid:old})
}
function failure(err){
 return !navigator.mediaDevices?'Open in Chrome or Safari over HTTPS':err.name==='NotAllowedError'?'Allow microphone or camera access in site settings':err.name==='NotFoundError'?'No usable microphone or camera found':err.name==='NotReadableError'?'Device busy. Close other calling apps.':err.message||'Unable to join call'
}
function getMedia(constraints){return navigator.mediaDevices.getUserMedia(constraints)}
function cameraOpts(){const hd=!!account?.pro&&!saver;return {facingMode:{ideal:facing},width:{ideal:hd?1920:(saver?480:854)},height:{ideal:hd?1080:(saver?270:480)},frameRate:{ideal:hd?30:(saver?15:24),max:hd?60:30}}}
async function enter(video){
 if(joining||local)return
 joining=true;const attempt=++epoch
 $('incoming').hidden=true;calls.hidden=false;document.body.classList.add('talking');setStatusBar('#09090e');$('state').textContent='Waiting for permission…';$('timer').textContent='';$('tools').hidden=true;$('cancel').hidden=false
 try{
 if(!navigator.mediaDevices||!window.RTCPeerConnection)throw Error('Use Chrome or Safari over HTTPS')
 const audio={echoCancellation:true,noiseSuppression:true,autoGainControl:true,sampleRate:48000,channelCount:2}
 let stream
 try{stream=await getMedia({audio,video:video?cameraOpts():false})}catch(err){
 if(attempt!==epoch)return
 if(!video)throw err
 stream=await getMedia({audio});toast('Camera unavailable. Joined with voice.')
 }
 if(attempt!==epoch){release(stream);return}
 local=stream;sid=fresh();const key=sid
 await api('callState',info())
 if(attempt!==epoch){send('hang',{sid:key});return}
 joining=false;ringStart=invitedAt=Date.now();heartbeat=Date.now();$('tools').hidden=false;$('cancel').hidden=true
 $('share').hidden=!navigator.mediaDevices.getDisplayMedia
 keepAwake();bgKeepAlive(true);buttons();updateCall();await sync()
 }catch(err){if(epoch===attempt){stop();toast(failure(err))}}
}
function buttons(){
 const flags={mute:muted,camera:!getCam(),share:!!sharing}
 for(const [k,v] of Object.entries(flags))$(k).classList.toggle('off',v)
 $('mute').lastElementChild.textContent=muted?'Unmute':'Mute'
 $('camera').lastElementChild.textContent=getCam()?'Video off':'Video on'
 $('share').lastElementChild.textContent=sharing?'Stop share':'Share'
 $('flip').hidden=!getCam();$('camera').disabled=false
}
let mixCtx=null,mixTrack=null,voiceFxIdx=0
const voiceFxList=[['none','🎙️ Voice FX'],['bass','🎙️ Studio Bass'],['radio','📻 Radio'],['robot','🤖 Robot'],['echo','🔊 Echo']]
function outAudio(){
 const mic=local?.getAudioTracks()[0]||null
 const sys=sharing?.getAudioTracks()[0]||null
 const fx=account?.pro?voiceFxList[voiceFxIdx][0]:'none'
 if(!sys&&fx==='none'){if(mixCtx){mixCtx.close().catch(()=>{});mixCtx=null;mixTrack=null}return mic}
 try{
  if(mixCtx)mixCtx.close().catch(()=>{})
  mixCtx=new (window.AudioContext||window.webkitAudioContext)()
  const dest=mixCtx.createMediaStreamDestination()
  if(mic){
   const src=mixCtx.createMediaStreamSource(new MediaStream([mic]))
   if(fx==='bass'){
    const f=mixCtx.createBiquadFilter();f.type='lowshelf';f.frequency.value=220;f.gain.value=10
    src.connect(f).connect(dest)
   }else if(fx==='radio'){
    const f=mixCtx.createBiquadFilter();f.type='bandpass';f.frequency.value=1350;f.Q.value=2.4
    src.connect(f).connect(dest)
   }else if(fx==='robot'){
    const g=mixCtx.createGain(),osc=mixCtx.createOscillator(),mg=mixCtx.createGain()
    osc.frequency.value=55;mg.gain.value=0.5;osc.connect(mg).connect(g.gain);osc.start()
    src.connect(g).connect(dest)
   }else if(fx==='echo'){
    const dl=mixCtx.createDelay();dl.delayTime.value=0.22
    const fb=mixCtx.createGain();fb.gain.value=0.35
    src.connect(dest);src.connect(dl).connect(fb).connect(dl);dl.connect(dest)
   }else src.connect(dest)
  }
  if(sys)mixCtx.createMediaStreamSource(new MediaStream([sys])).connect(dest)
  mixTrack=dest.stream.getAudioTracks()[0]
  return mixTrack
 }catch{return sys||mic}
}
async function boostBitrate(sender,isScreen){
 try{
  const p=sender.getParameters(),pro=!!account?.pro
  if(!p.encodings||!p.encodings.length)p.encodings=[{}]
  p.encodings[0].maxBitrate=isScreen?(pro?4500000:1800000):(pro?2500000:900000)
  p.encodings[0].maxFramerate=isScreen?(pro?60:30):(pro?30:24)
  await sender.setParameters(p)
 }catch{}
}
async function publish(){
 if(!local)return
 buttons();updateCall()
 const cam=getCam(),scr=getScreen(),aud=outAudio()
 await Promise.all([...peers.values()].map(async e=>{
  try{if(e.video){await e.video.replaceTrack(cam);if(cam)await boostBitrate(e.video,false)}}catch{toast('Reconnect to refresh video')}
  try{if(e.screen){await e.screen.replaceTrack(scr);if(scr)await boostBitrate(e.screen,true)}}catch{}
  try{if(e.audio&&aud)await e.audio.replaceTrack(aud)}catch{}
 }))
 await send('callState',info())
}
async function changeCamera(flip=false){
 if(!local)return
 const stream=local,old=getCam(),before=facing
 if(flip)facing=facing==='user'?'environment':'user'
 if(old){old.stop();stream.removeTrack(old)}
 if(!old||flip){
 try{
 const next=await getMedia({video:cameraOpts()})
 if(local!==stream){release(next);return}
 const track=next.getVideoTracks()[0]
 stream.addTrack(track)
 facing=track.getSettings().facingMode||facing
 track.onended=()=>{if(local===stream){local.removeTrack(track);publish()}}
 }catch(e){facing=before;toast(failure(e))}
 }
 await publish()
}
on('flip',()=>changeCamera(true));on('camera',()=>changeCamera())
on('mute',()=>{if(!local)return;muted=!muted;local.getAudioTracks().forEach(t=>t.enabled=!muted);publish()})
on('share',async()=>{
 if(sharing){release(sharing);sharing=null;return publish()}
 let original=local
 try{
 const screen=await navigator.mediaDevices.getDisplayMedia({video:{width:{ideal:1920,max:1920},height:{ideal:1080,max:1080},frameRate:{ideal:30,max:60}},audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false},systemAudio:'include',surfaceSwitching:'include',selfBrowserSurface:'include'})
 if(!local||local!==original){release(screen);return}
 sharing=screen;screen.getVideoTracks()[0].onended=()=>{if(sharing===screen){sharing=null;publish()}}
 await publish()
 }catch{toast('Screen sharing cancelled or unavailable')}
})
let pipSizeIdx=0
const pipSizes=[[180,140],[240,185],[310,240]]
function clampPip(){
 if(!calls.classList.contains('mini'))return
 const r=calls.getBoundingClientRect()
 const maxX=Math.max(8,window.innerWidth-r.width-8),maxY=Math.max(8,window.innerHeight-r.height-8)
 const x=Math.min(maxX,Math.max(8,r.left)),y=Math.min(maxY,Math.max(8,r.top))
 calls.style.left=x+'px';calls.style.top=y+'px';calls.style.right='auto';calls.style.bottom='auto'
}
function minimize(){
 const small=calls.classList.toggle('mini')
 document.body.classList.toggle('compact',small)
 $('minimize').setAttribute('aria-label',small?'Expand call':'Minimize call')
 $('minimize').textContent=small?'↗':'↙'
 $('moreTools').hidden=true
 if(small){
  const [w,h]=pipSizes[pipSizeIdx]
  calls.style.width=Math.min(w,window.innerWidth-24)+'px'
  calls.style.height=Math.min(h,window.innerHeight-24)+'px'
  calls.style.left=Math.max(10,window.innerWidth-Math.min(w,window.innerWidth-24)-14)+'px'
  calls.style.top=Math.max(10,window.innerHeight-Math.min(h,window.innerHeight-24)-110)+'px'
  calls.style.right='auto';calls.style.bottom='auto'
 setStatusBar()}else{calls.style.cssText='';setStatusBar(calls.classList.contains('screenMode')?'#000000':'#09090e')}
}
// Drag & Resize for Floating Mini PiP
(()=>{
 let drag=null,resz=null
 calls.addEventListener('pointerdown',e=>{
  if(!calls.classList.contains('mini'))return
  if(e.target.closest('#pipResize')){
   e.stopPropagation();e.preventDefault()
   const r=calls.getBoundingClientRect()
   resz={id:e.pointerId,x:e.clientX,y:e.clientY,w:r.width,h:r.height}
   calls.setPointerCapture(e.pointerId);return
  }
  if(e.target.closest('button'))return
  const r=calls.getBoundingClientRect()
  drag={id:e.pointerId,dx:e.clientX-r.left,dy:e.clientY-r.top,moved:false}
  calls.setPointerCapture(e.pointerId)
 })
 calls.addEventListener('pointermove',e=>{
  if(resz&&e.pointerId===resz.id){
   const nw=Math.min(Math.max(140,resz.w+(e.clientX-resz.x)),window.innerWidth-16)
   const nh=Math.min(Math.max(110,resz.h+(e.clientY-resz.y)),window.innerHeight-16)
   calls.style.width=nw+'px';calls.style.height=nh+'px';clampPip();return
  }
  if(drag&&e.pointerId===drag.id){
   drag.moved=true
   const r=calls.getBoundingClientRect()
   const x=Math.min(Math.max(8,e.clientX-drag.dx),window.innerWidth-r.width-8)
   const y=Math.min(Math.max(8,e.clientY-drag.dy),window.innerHeight-r.height-8)
   calls.style.left=x+'px';calls.style.top=y+'px';calls.style.right='auto';calls.style.bottom='auto'
  }
 })
 calls.addEventListener('pointerup',e=>{if(drag?.id===e.pointerId)drag=null;if(resz?.id===e.pointerId)resz=null})
 calls.addEventListener('pointercancel',()=>{drag=null;resz=null})
 window.addEventListener('resize',clampPip)
})()
on('pipSize',()=>{pipSizeIdx=(pipSizeIdx+1)%pipSizes.length;const [w,h]=pipSizes[pipSizeIdx];calls.style.width=Math.min(w,window.innerWidth-24)+'px';calls.style.height=Math.min(h,window.innerHeight-24)+'px';clampPip()})
on('pipMute',()=>$('mute').click())
on('sysPip',async()=>{
 try{
  const v=stage.querySelector('.person.major video')||stage.querySelector('video')
  if(document.pictureInPictureElement)await document.exitPictureInPicture()
  else if(v&&v.requestPictureInPicture)await v.requestPictureInPicture()
  else toast('System PiP not supported on this browser')
 }catch{toast('Tap video first to enable background PiP')}
})
on('minimize',minimize);on('more',()=>$('moreTools').hidden=!$('moreTools').hidden)
on('call',()=>enter(true));on('voice',()=>enter(false));on('accept',()=>enter(true));on('acceptVoice',()=>enter(false))
on('decline',()=>{declined=s.people.find(p=>p.call&&p.key!==s.me)?.call.sid;$('incoming').hidden=true})
on('hang',hang);on('cancel',hang)
on('unblock',async()=>{try{audio?.resume().catch(()=>{});for(const v of stage.querySelectorAll('video'))await v.play();$('unblock').hidden=true}catch{toast('Tap a video to resume')}})
let hudTimer=null,screenFill=false,hideCams=false
function setHudOff(off){calls.classList.toggle('hudHidden',off);document.body.classList.toggle('screenHudOff',off)}
function touchHud(forceShow=false){
 if(!calls.classList.contains('screenMode')||calls.classList.contains('mini')){setHudOff(false);clearTimeout(hudTimer);return}
 if(forceShow||calls.classList.contains('hudHidden')){
  setHudOff(false)
  clearTimeout(hudTimer)
  hudTimer=setTimeout(()=>{if(calls.classList.contains('screenMode')&&!calls.classList.contains('mini')&&$('moreTools').hidden)setHudOff(true)},3400)
 }else{
  clearTimeout(hudTimer)
  setHudOff(true)
 }
}
on('rotScreen',async()=>{
 try{
  if(!document.fullscreenElement){
   if(calls.requestFullscreen)await calls.requestFullscreen().catch(()=>{})
   await screen.orientation?.lock?.('landscape').catch(()=>{})
   toast('Cinema Landscape · Tap screen to hide/show controls')
  }else{
   await document.exitFullscreen().catch(()=>{})
   try{screen.orientation?.unlock?.()}catch{}
  }
 }catch{toast('Rotate your phone sideways for full Cinema view')}
 touchHud(true)
})
on('fillScreen',()=>{
 screenFill=!screenFill
 calls.classList.toggle('fillMode',screenFill)
 $('fillScreen').textContent=screenFill?'⤡ Fit':'⤢ Fill'
 touchHud(true)
})
on('hideCamsBtn',()=>{
 hideCams=!hideCams
 calls.classList.toggle('noCams',hideCams)
 $('hideCamsBtn').textContent=hideCams?'👤 Show Cam':'🙈 Hide Cam'
 touchHud(true)
})
window.addEventListener('orientationchange',()=>{if(calls.classList.contains('screenMode'))touchHud(true)})
let lastTileTap=0,camMovedAt=0
function clampFreeCams(){
 if(calls.hidden||calls.classList.contains('mini')||calls.classList.contains('noCams'))return
 const vw=window.innerWidth,vh=window.innerHeight
 for(const el of stage.querySelectorAll('.person.freeCam')){
  const r=el.getBoundingClientRect()
  if(r.width<20||r.height<20)continue
  const w=Math.min(Math.max(84,r.width),vw-16),h=Math.min(Math.max(64,r.height),vh-16)
  const x=Math.min(Math.max(8,r.left),Math.max(8,vw-w-8))
  const y=Math.min(Math.max(8,r.top),Math.max(8,vh-h-8))
  el.style.left=x+'px';el.style.top=y+'px';el.style.width=w+'px';el.style.height=h+'px'
 }
}
// Drag & Resize any floating camera bubble (.person:not(.major)) anywhere on screen
(()=>{
 let drag=null,resz=null
 stage.addEventListener('pointerdown',e=>{
  if(calls.classList.contains('mini')||!stage.classList.contains('focused'))return
  const tile=e.target.closest('.person:not(.major)')
  if(!tile)return
  const r=tile.getBoundingClientRect()
  if(r.width<20||r.height<20)return
  if(e.target.closest('.camResz')){
   e.stopPropagation();e.preventDefault()
   tile.style.left=r.left+'px';tile.style.top=r.top+'px';tile.style.width=r.width+'px';tile.style.height=r.height+'px'
   tile.classList.add('freeCam')
   resz={tile,id:e.pointerId,x:e.clientX,y:e.clientY,w:r.width,h:r.height}
   try{stage.setPointerCapture(e.pointerId)}catch{}
   return
  }
  drag={tile,id:e.pointerId,sx:e.clientX,sy:e.clientY,dx:e.clientX-r.left,dy:e.clientY-r.top,w:r.width,h:r.height,moved:false}
  try{stage.setPointerCapture(e.pointerId)}catch{}
 })
 stage.addEventListener('pointermove',e=>{
  if(resz&&e.pointerId===resz.id){
   e.preventDefault()
   const vw=window.innerWidth,vh=window.innerHeight
   const nw=Math.min(Math.max(84,resz.w+(e.clientX-resz.x)),Math.min(300,vw-20))
   const nh=Math.min(Math.max(64,resz.h+(e.clientY-resz.y)),Math.min(320,vh-20))
   resz.tile.style.width=nw+'px';resz.tile.style.height=nh+'px'
   camMovedAt=Date.now();clampFreeCams();return
  }
  if(drag&&e.pointerId===drag.id){
   if(!drag.moved&&Math.hypot(e.clientX-drag.sx,e.clientY-drag.sy)<6)return
   e.preventDefault()
   const vw=window.innerWidth,vh=window.innerHeight
   const x=Math.min(Math.max(8,e.clientX-drag.dx),Math.max(8,vw-drag.w-8))
   const y=Math.min(Math.max(8,e.clientY-drag.dy),Math.max(8,vh-drag.h-8))
   if(!drag.moved){
    drag.moved=true
    drag.tile.style.width=drag.w+'px';drag.tile.style.height=drag.h+'px'
    drag.tile.style.left=x+'px';drag.tile.style.top=y+'px'
    drag.tile.classList.add('freeCam','dragging')
   }else{
    drag.tile.style.left=x+'px';drag.tile.style.top=y+'px'
   }
   camMovedAt=Date.now()
  }
 })
 const endPtr=e=>{
  if(drag&&(!e||drag.id===e.pointerId)){
   if(drag.moved)camMovedAt=Date.now()
   drag.tile.classList.remove('dragging');drag=null
  }
  if(resz&&(!e||resz.id===e.pointerId)){camMovedAt=Date.now();resz=null}
 }
 stage.addEventListener('pointerup',endPtr)
 stage.addEventListener('pointercancel',endPtr)
 window.addEventListener('resize',clampFreeCams)
 window.addEventListener('orientationchange',()=>setTimeout(clampFreeCams,220))
})()
function createTile(tid){
 const tile=document.createElement('div');tile.className='person';tile.id=tid
 tile.innerHTML='<img alt="" hidden><video autoplay playsinline></video><div class=face></div><b></b><span class=linkState></span><div class=camResz title="Resize camera"></div>'
 tile.onclick=()=>{
  if(Date.now()-camMovedAt<260)return
  if(calls.classList.contains('mini'))return minimize()
  const nowTap=Date.now()
  if(calls.classList.contains('screenMode')&&tile.classList.contains('major')){
   if(nowTap-lastTileTap<320){send('react',0);lastTileTap=0;return}
   lastTileTap=nowTap
   return touchHud()
  }
  pinned=pinned===tid?'':tid;updateCall()
 }
 stage.append(tile);return tile
}
function drawPeople(people){
 const items=[]
 const sharers=people.filter(p=>p.call.sharing)
 for(const sh of sharers)items.push({tid:'tile_scr_'+sh.key,p:sh,isScr:true})
 for(const p of people)items.push({tid:'tile'+p.key,p,isScr:false})
 const validIds=new Set(items.map(it=>it.tid))
 for(const el of [...stage.children])if(!validIds.has(el.id))el.remove()
 if(pinned&&!validIds.has(pinned))pinned=''
 stage.dataset.count=items.length
 const hasShare=sharers.length>0
 const wasScreen=calls.classList.contains('screenMode')
 calls.classList.toggle('screenMode',hasShare)
 $('rotScreen').hidden=$('fillScreen').hidden=$('hideCamsBtn').hidden=!hasShare
 if(hasShare&&!wasScreen){touchHud(true);setStatusBar('#000000')}
 if(!hasShare&&wasScreen){setHudOff(false);calls.classList.remove('fillMode','noCams');screenFill=hideCams=false;clearTimeout(hudTimer);setStatusBar('#09090e');if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});try{screen.orientation?.unlock?.()}catch{}}
 const defaultFocus=hasShare?'tile_scr_'+sharers[0].key:(people.length===2?'tile'+people.find(p=>p.key!==s.me).key:'')
 const focus=pinned||defaultFocus
 stage.classList.toggle('focused',!!focus)
 items.forEach(({tid,p,isScr})=>{
  const mine=p.key===s.me,entry=peers.get(p.key),tile=$(tid)||createTile(tid)
  const isMaj=tid===focus
  tile.classList.toggle('major',isMaj)
  if(isMaj||!focus){tile.classList.remove('freeCam','dragging');tile.style.left=tile.style.top=tile.style.width=tile.style.height=''}
  tile.classList.toggle('mirror',!isScr&&mine&&facing==='user')
  tile.classList.toggle('isShare',isScr)
  const v=tile.querySelector('video')
  const stream=isScr?(mine?sharing:entry?.screenStream):(mine?local:entry?.stream)
  v.muted=mine||isScr
  if(stream&&v.srcObject!==stream){v.srcObject=stream;v.play().catch(()=>{if(!mine&&local&&v.isConnected)$('unblock').hidden=false})}
  const img=tile.querySelector('img'),fallback=!isScr&&!mine&&backup?.received&&Date.now()-backup.received<3500
  img.hidden=!(fallback&&p.call.camera&&img.src)
  const faceEl=tile.querySelector('.face')
  const hasLiveVid=stream?.getVideoTracks().some(t=>t.readyState==='live')
  const fKey=isScr?'scr':(p.photo||face(p));if(faceEl.dataset.fk!==fKey){faceEl.dataset.fk=fKey;if(isScr)faceEl.textContent='🖥️';else if(p.photo)faceEl.innerHTML='<img class="callDp'+frameCls(p)+'" src="'+esc(p.photo)+'" referrerpolicy=no-referrer alt="" onerror="this.outerHTML=\''+esc(face(p))+'\'">';else faceEl.textContent=face(p)}
  faceEl.hidden=isScr?!!hasLiveVid:(!img.hidden||!!(p.call.camera&&hasLiveVid))
  v.style.objectFit=isScr?(screenFill?'cover':'contain'):'cover'
  tile.querySelector('b').textContent=isScr?(p.name+(mine?' (You)':'')+' · Screen'):(p.name+(mine?' · You':'')+(p.call.muted?' · Muted':''))
  tile.querySelector('.linkState').textContent=mine||fallback||isScr?'':entry?.pc.connectionState==='connected'?'':entry?.pc.connectionState==='failed'?'Retrying…':'Connecting…'
 })
}
function updateCall(){
 if(!local||joining)return
 const active=s.people.filter(x=>x.key!==s.me&&x.call)
 const me={...s.people.find(x=>x.key===s.me),call:info()}
 drawPeople([...active,me])
 const count=[...peers.values()].filter(x=>x.pc.connectionState==='connected').length
 if(!active.length)invitedAt=Date.now()
 if(backup&&(count||active.length!==1)){clearBackup();api('callState',info()).catch(()=>{})}
 if(count&&!started)started=Date.now()
 $('state').textContent=count?'Live · '+(count+1)+' people':active.length?'Connecting…':s.people.length>1?'Waiting for an answer…':'Waiting for friends…'
 const slow=active.length>count&&Date.now()-invitedAt>9500
 $('retry').hidden=!slow||!!backup
 $('backup').hidden=!(active.length===1&&!count&&(slow||backup||active[0]?.call.pub)&&crypto.subtle)
 if(slow)$('state').textContent=count?'Partial connection':'Direct link unavailable'
 if(!count&&active[0]?.call.pub&&!backup)$('state').textContent='Backup requested'
 if(backup)$('state').textContent=backup.received&&Date.now()-backup.received<3500?'Backup live':active[0]?.call.pub?'Starting backup…':'Waiting for backup'
 if(slow&&!tired&&!backup){tired=true;toast(active.length===1?'Try backup on both phones or switch networks.':'Try another network and tap Retry.')}
}
setInterval(()=>{
 if(!local)return
 if(Date.now()-lastSync>45000){hang();toast('Call stopped after losing connection');return}
 let t=Math.floor((Date.now()-started)/1000)
 $('timer').textContent=started?String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0'):''
 if(Date.now()-heartbeat>20000){heartbeat=Date.now();api('callState',info()).catch(()=>{})}
},1000)
function signal(entry,msg){
 if(!local||peers.get(entry.key)!==entry)return
 const data={to:entry.key,msg:{...msg,source:sid,target:entry.sid}}
 entry.queue=entry.queue.then(async()=>{if(peers.get(entry.key)!==entry)return;try{await api('signal',data)}catch{if(peers.get(entry.key)===entry)await api('signal',data)}}).catch(()=>{})
}
async function offer(e,restart=false){
 if(e.pc.signalingState!=='stable')return
 await e.pc.setLocalDescription(await e.pc.createOffer({iceRestart:restart}))
 signal(e,{desc:e.pc.localDescription})
}
function retry(e){
 if(peers.get(e.key)!==e||Date.now()-e.lastTry<4000)return
 e.lastTry=Date.now()
 if(e.initiator)offer(e,true).catch(()=>{});else signal(e,{retry:true})
}
on('retry',()=>{for(const e of peers.values())if(e.pc.connectionState!=='connected')retry(e);toast('Retrying connection…')})
function openPeer(p){
 const pc=new RTCPeerConnection({iceCandidatePoolSize:10,iceServers:[{urls:['stun:stun.cloudflare.com:3478','stun:stun.l.google.com:19302','stun:stun1.l.google.com:19302','stun:stun2.l.google.com:19302']}]})
 const e={key:p.key,sid:p.call.sid,pc,initiator:s.me<p.key,stream:new MediaStream(),screenStream:new MediaStream(),waiting:[],lastTry:0,queue:Promise.resolve(),audio:null,video:null,screen:null}
 peers.set(p.key,e)
 if(e.initiator){
  e.audio=pc.addTransceiver(outAudio()||'audio',{direction:'sendrecv'}).sender
  e.video=pc.addTransceiver(getCam()||'video',{direction:'sendrecv'}).sender
  e.screen=pc.addTransceiver(getScreen()||'video',{direction:'sendrecv'}).sender
  if(getCam())boostBitrate(e.video,false)
  if(getScreen())boostBitrate(e.screen,true)
 }
 pc.ontrack=ev=>{
  if(ev.track.kind==='audio'){
   if(!e.stream.getTracks().some(t=>t.id===ev.track.id))e.stream.addTrack(ev.track)
  }else if(ev.track.kind==='video'){
   const vTrs=pc.getTransceivers().filter(t=>t.receiver.track?.kind==='video')
   const isScr=vTrs.indexOf(ev.transceiver)===1
   const target=isScr?e.screenStream:e.stream
   if(!target.getTracks().some(t=>t.id===ev.track.id))target.addTrack(ev.track)
   const v=$(isScr?'tile_scr_'+e.key:'tile'+e.key)?.querySelector('video')
   if(v){v.srcObject=target;v.play().catch(()=>{})}
  }
  ev.track.onunmute=()=>{updateCall();stage.querySelectorAll('video').forEach(v=>v.play().catch(()=>{}))};ev.track.onmute=updateCall;ev.track.onended=updateCall
  updateCall()
 }
 let batch=[]
 pc.onicecandidate=ev=>{
 if(!ev.candidate)return
 batch.push(ev.candidate.toJSON())
 if(batch.length===1)setTimeout(()=>{signal(e,{ice:batch});batch=[]},160)
 }
 pc.onconnectionstatechange=()=>{
 if(peers.get(e.key)!==e)return
 updateCall()
 if(['disconnected','failed'].includes(pc.connectionState))setTimeout(()=>{if(pc.connectionState!=='connected')retry(e)},4500)
 }
 if(e.initiator)offer(e).catch(()=>toast('Unable to start call. Try reconnecting.'))
}
async function receive(e,msg){
 const pc=e.pc
 if(msg.retry&&e.initiator)return retry(e)
 if(msg.desc){
 if(msg.desc.type==='answer'&&pc.signalingState!=='have-local-offer')return
 if(msg.desc.type==='offer'&&pc.signalingState!=='stable')await pc.setLocalDescription({type:'rollback'}).catch(()=>{})
 await pc.setRemoteDescription(msg.desc)
 if(msg.desc.type==='offer'){
  for(const tr of pc.getTransceivers()){
   const kind=tr.receiver.track?.kind
   if(kind==='audio'&&!e.audio){tr.direction='sendrecv';e.audio=tr.sender;const a=outAudio();if(a)await tr.sender.replaceTrack(a).catch(()=>{})}
   else if(kind==='video'&&!e.video){tr.direction='sendrecv';e.video=tr.sender;const c=getCam();if(c){await tr.sender.replaceTrack(c).catch(()=>{});boostBitrate(e.video,false)}}
   else if(kind==='video'&&!e.screen&&tr.sender!==e.video){tr.direction='sendrecv';e.screen=tr.sender;const sc=getScreen();if(sc){await tr.sender.replaceTrack(sc).catch(()=>{});boostBitrate(e.screen,true)}}
  }
  await pc.setLocalDescription(await pc.createAnswer())
  signal(e,{desc:pc.localDescription})
 }
 }
 if(msg.ice)e.waiting.push(...msg.ice)
 if(pc.remoteDescription)while(e.waiting.length)await pc.addIceCandidate(e.waiting.shift()).catch(()=>{})
}
function refreshCalls(){
 const active=s.people.filter(p=>p.key!==s.me&&p.call)
 const first=active[0]
 $('call').textContent=first?'Join video':'Video call'
 $('voice').textContent=first?'Join voice':'Voice call'
 const maxC=(s.mode===modes[7]||s.people[0]?.pro||account?.pro)?6:4
 $('call').disabled=$('voice').disabled=active.length>=maxC||!!local||joining
 $('callNote').textContent=active.length>=maxC?'Call full · '+maxC+' people':first?active.length+' in the room call':'Room call · Up to '+maxC+' people'+(account?.pro?' · 1080p HD':'')
 if(joining)return
 if(!local){
 const ring=first&&first.call.sid!==declined&&s.now-first.call.began<35000
 if(ring&&$('incoming').hidden){tone(4);$('caller').innerHTML=avatarHtml(first,'miniAv')+' '+esc(first.name)+' started a room call'}
 $('incoming').hidden=!ring;return
 }
 if(hadPeer&&!active.length){hang();toast('Call ended');return}
 if(active.length)hadPeer=true
 if(!hadPeer&&Date.now()-ringStart>60000){hang();toast('No answer');return}
 
 for(const [k,e] of peers)if(!active.some(p=>p.key===k&&p.call.sid===e.sid)){peers.delete(k);e.pc.close()}
 for(const p of active)if(!peers.has(p.key))openPeer(p)
 for(const item of s.signals){
 const e=peers.get(item.from)
 if(!e||seen.has(item.key)||item.msg.target!==sid||item.msg.source!==e.sid)continue
 seen.add(item.key)
 e.inbox=(e.inbox||Promise.resolve()).then(()=>receive(e,item.msg)).catch(()=>retry(e))
 }
 updateCall()
}
let saver=false
on('data',async()=>{
 if(!getCam())return toast('Turn on your camera first')
 saver=!saver;$('data').textContent=saver?'Standard quality':'Data saver'
 try{await getCam()?.applyConstraints({width:{ideal:saver?480:1280},height:{ideal:saver?270:720},frameRate:{ideal:saver?15:24}});toast(saver?'Lower camera resolution':'Standard camera resolution')}catch{toast('Camera settings unavailable')}
})
on('fit',()=>{$('fit').textContent=stage.classList.toggle('fit')?'Fill video':'Fit video'})
let installPrompt
window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();installPrompt=event;$('install').hidden=false})
on('install',async()=>{if(installPrompt){await installPrompt.prompt();installPrompt=null;$('install').hidden=true}})
if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{})
on('nativeShare',async()=>{const url=location.origin+'/#'+room;try{if(navigator.share)await navigator.share({title:'Join SquadRoom',url});else $('copy').click()}catch{}})
$('nativeShare').hidden=!navigator.share
const reactions=['❤️','😂','🔥','👏','🎉','👍','👑','🎊','🔥','💎','🚀','🍿']
const vipLabels=['Crown Rain','Confetti','Firestorm','Diamond','Rocket','Popcorn']
function renderReactionsBar(){
 const base=reactions.slice(0,6).map((v,i)=>'<button type=button aria-label="React '+v+'" data-i="'+i+'">'+v+'</button>').join('')
 const vip=reactions.slice(6).map((v,i)=>'<button type=button class=vipReactBtn title="VIP '+vipLabels[i]+'" data-i="'+(i+6)+'">'+v+'</button>').join('')
 $('reactions').innerHTML=base+'<span class=reactSep></span>'+vip
}
renderReactionsBar()
$('reactions').onclick=e=>{
 const b=e.target.closest('[data-i]');if(!b)return
 const idx=+b.dataset.i
 if(idx>=6&&!account?.pro){toast('VIP Mega Screen Reactions unlock with SquadRoom Pro!');return openProModal()}
 send('react',idx)
}
function spawnMegaBurst(em){
 const wrap=document.createElement('div');wrap.className='megaBurst'
 for(let k=0;k<18;k++){
  const sp=document.createElement('span')
  sp.textContent=em
  sp.style.left=(6+Math.random()*88)+'vw'
  sp.style.animationDelay=(Math.random()*0.45)+'s'
  sp.style.fontSize=(22+Math.random()*22)+'px'
  wrap.append(sp)
 }
 document.body.append(wrap)
 setTimeout(()=>wrap.remove(),2300)
}
function burst(){
 const r=s.reaction
 if(!r||lastReaction===r.t||s.now-r.t>3500)return
 lastReaction=r.t
 const em=reactions[r.i]||'✨'
 const el=document.createElement('div');el.className='pop'+(r.vip?' vipPop':'');el.textContent=(r.vip?'👑 ':'')+em+' '+r.name
 document.body.append(el);setTimeout(()=>el.remove(),2300)
 if(r.vip)spawnMegaBurst(em)
}
on('vfxBtn',async()=>{
 if(!account?.pro){toast('Live Call Voice FX unlocks with SquadRoom Pro!');return openProModal()}
 voiceFxIdx=(voiceFxIdx+1)%voiceFxList.length
 $('vfxBtn').textContent=voiceFxList[voiceFxIdx][1]
 toast('Voice FX: '+voiceFxList[voiceFxIdx][1])
 if(local)await publish()
})

// ✨ 4 Live Studio Camera Filters (Pro Perk) & In-Call Quick Emoji Reactions
const camFilters=[['','✨ Filters'],['glowCam','✨ Soft Glow'],['warmCam','🎬 Warm Cinema'],['vividCam','🌈 Vivid HD'],['noirCam','🎞️ B&W Noir']]
let filterIdx=0
on('glowBtn',()=>{
 if(!account?.pro){toast('Live Studio Camera Filters unlock with SquadRoom Pro!');return openProModal()}
 if(camFilters[filterIdx][0])stage.classList.remove(camFilters[filterIdx][0])
 filterIdx=(filterIdx+1)%camFilters.length
 if(camFilters[filterIdx][0])stage.classList.add(camFilters[filterIdx][0])
 $('glowBtn').textContent=camFilters[filterIdx][1]
 toast(filterIdx?'Camera Filter: '+camFilters[filterIdx][1]:'Camera Filter: Normal')
})
$('callReacts').innerHTML=reactions.slice(0,6).map((v,i)=>'<button type=button data-cri="'+i+'">'+v+'</button>').join('')
$('callReacts').onclick=e=>{const b=e.target.closest('[data-cri]');if(b){send('react',+b.dataset.cri);$('moreTools').hidden=true}}

// 💬 Quick Emoji Strip in Room Chat
const chatEmojis=['❤️','😂','🔥','👏','👀','🙌']
$('chatQuick').innerHTML=chatEmojis.map(em=>'<button type=button data-ce="'+em+'">'+em+'</button>').join('')
$('chatQuick').onclick=e=>{const b=e.target.closest('[data-ce]');if(b){$('msg').value+=b.dataset.ce;$('msg').focus()}}

// 👆 iOS Smooth Touch Swipe Gestures (Swipe tabs on Home + Swipe down to close Sheets & Chat)
(()=>{
 const homeTabs=[0,2,3,4]
 let sx=0,sy=0,st=0,curTab=0
 document.addEventListener('touchstart',e=>{
  if(e.touches.length!==1)return
  sx=e.touches[0].clientX;sy=e.touches[0].clientY;st=Date.now()
 },{passive:true})
 document.addEventListener('touchend',e=>{
  if(!st||e.changedTouches.length!==1)return
  const dx=e.changedTouches[0].clientX-sx,dy=e.changedTouches[0].clientY-sy,dt=Date.now()-st
  st=0
  if(dt>480)return
  // Swipe down to close chat drawer
  if(!document.getElementById('drawer').hidden&&dy>75&&Math.abs(dy)>Math.abs(dx)*1.4&&e.target.closest('#drawer')&&$('msgs').scrollTop<8){
   chatToggle();return
  }
  // Swipe down to close open bottom sheet
  const openSheet=document.querySelector('dialog.bsheet[open]')
  if(openSheet&&dy>75&&Math.abs(dy)>Math.abs(dx)*1.4&&openSheet.scrollTop<8){
   openSheet.close();return
  }
  // Swipe left/right between Home / Groups / Arcade tabs
  if(!room&&!document.querySelector('dialog[open]')&&Math.abs(dx)>70&&Math.abs(dx)>Math.abs(dy)*1.8&&!e.target.closest('input,textarea,button.rchip')){
   const activeIdx=[...document.querySelectorAll('.dock button')].findIndex(b=>b.classList.contains('active'))
   const pos=homeTabs.indexOf(activeIdx)
   if(pos!==-1){
    const next=dx<0?homeTabs[pos+1]:homeTabs[pos-1]
    if(next!==undefined){navigator.vibrate?.(10);tab(next)}
   }
  }
 },{passive:true})
})()

}
const html=`<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"><meta id=themeMeta name=theme-color content="#f5f5f7"><link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/icon192.png"><meta name="description" content="Watch movies together in sync, HD video call, screen share, Live Stage, and play squad games in your own private room."><meta property="og:type" content="website"><meta property="og:title" content="SquadRoom • Watch, Call &amp; Hang Out Together"><meta property="og:description" content="Tap to join my private SquadRoom for Watch Party, HD Video Call, Screen Share &amp; Arcade games!"><meta property="og:image" content="/icon512.png"><meta name="twitter:card" content="summary"><title>SquadRoom • Hang out together</title>
<style>
*{box-sizing:border-box}body{margin:0;background:radial-gradient(ellipse at 56% 0,#1b162f,transparent 65%),#0d0d16;color:#f8f7ff;font:16px system-ui,sans-serif;min-height:100vh}button,select,input{font:inherit;color:inherit;border:1px solid #3a354d;background:#252236;padding:12px 18px;border-radius:13px;font-weight:600;max-width:100%}button,select{cursor:pointer}button:hover:not(:disabled){filter:brightness(1.2);border-color:#a18cfa;transform:translateY(-2px)}button{transition:.16s}button:disabled{opacity:.58;cursor:auto}button:focus-visible,input:focus{outline:2px solid #b493ff}header{border-bottom:1px solid #ffffff10;background:#10101beb}nav,main{width:min(1120px,91%);margin:auto}nav,.row,.card,#profile,.brand,.tile{display:flex;align-items:center;gap:12px}nav{height:82px;justify-content:space-between}.brand{font-size:24px;letter-spacing:-1px;font-weight:830;gap:9px}.brand svg{width:39px;height:40px;fill:#ab89ff;stroke:none}.brand span span{color:#bca1ff}#profile{background:#1c1b2b;border-color:#353144;border-radius:30px;padding:6px 14px 6px 6px;font-size:14px}#avatar,.tile{display:grid;place-content:center}#avatar{background:#c8afff;color:#321454;width:32px;height:32px;border-radius:50%}#nick{max-width:110px;overflow:hidden;text-overflow:ellipsis}main{padding:40px 0}.hero{position:relative;isolation:isolate;overflow:hidden;border-radius:28px;background:#211938;border:1px solid #44345f;padding:50px 48px;min-height:348px}#art{position:absolute;top:0;right:0;height:100%;width:85%;image-rendering:pixelated;z-index:-2}.hero:before{content:'';position:absolute;inset:0;background:linear-gradient(90deg,#211837 0%,#211837fa 20%,#211837d9 32%,transparent 65%);z-index:-1}.tag{font-size:11px;letter-spacing:2px;font-weight:750;color:#d4beff}.tag b{color:#9cf5d3;font-size:15px;margin-right:6px}h1{font-size:clamp(40px,4.6vw,64px);letter-spacing:-.055em;line-height:1.05;margin:18px 0 14px}h1 span{color:#bd9aff}p{color:#c7c1d9;line-height:1.6;margin:10px 0 26px}.primary{background:#8856ee;border-color:#ac87ff;box-shadow:0 4px 24px #8647f436;color:white}.hero button{padding:14px 22px;display:flex;align-items:center;gap:10px}svg{width:21px;height:21px;fill:none;stroke:currentColor;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}h2{letter-spacing:-.8px;margin:0;font-size:25px}.section{justify-content:space-between;margin:36px 0 19px}small,.muted{color:#a29db8;font-size:14px;font-weight:400}#cards{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}.card{padding:23px 21px;text-align:left;gap:17px;background:#191927;border-color:#2d2b40;border-radius:19px;font-size:17px;letter-spacing:-.35px}.card small{display:block;margin-top:5px;letter-spacing:0}.tile{border-radius:16px;width:58px;height:58px;flex:none;color:var(--c);background:color-mix(in srgb,var(--c) 14%,#141421);box-shadow:inset 0 0 0 1px #ffffff09}.tile svg{width:32px;height:32px}.card i{font-style:normal;margin-left:auto;color:#88829d;font-size:20px}.c5{--c:#ff829e}.c6{--c:#4ddbc5}.c2{--c:#ffca66}.c3{--c:#bb94ff}.c1{--c:#75aeff}.c4{--c:#f18fd8}
dialog,.panel{background:#1b192a;color:white;border:1px solid #353148;border-radius:22px;padding:24px;min-width:0}dialog{width:min(420px,92%)}dialog::backdrop{background:#060511bb;backdrop-filter:blur(7px)}#close{float:right;padding:4px 10px}label{display:block;margin-top:22px;color:#cac3de;font-size:14px}input{background:#100e1d;width:100%;margin-top:7px}#action{width:100%;margin-top:15px}#toast{position:fixed;bottom:20px;left:50%;transform:translateX(-50%);padding:14px;background:#48327d;border-radius:13px;z-index:3}#err{color:#ffaaae}.layout{display:grid;grid-template-columns:1fr 340px;gap:18px}.wrap{flex-wrap:wrap;margin-bottom:16px}#people span{background:#302644;padding:7px 12px;border-radius:18px;font-size:14px}#people button{padding:0 6px;margin-left:6px}#activity{text-align:center;padding:30px 0;overflow-wrap:anywhere}#activity button{margin:4px}.board{display:grid;grid-template-columns:repeat(3,1fr);max-width:310px;margin:auto}.board button{aspect-ratio:1;font-size:32px;color:#c6abff}#msgs{height:310px;overflow:auto;overflow-wrap:anywhere;margin:15px 0}#msgs p{margin:8px 0}#msgs b{color:#b99aff}#msg{margin:0;min-width:0}video{width:100%;max-height:330px;background:black;border-radius:12px}#calls video{width:48%}#pad{background:white;width:100%;touch-action:none;border-radius:16px}#status{color:#88e8ca}button#leave{color:#ffacb6;margin-left:auto}[hidden]{display:none!important}
@media(max-width:950px){#cards{grid-template-columns:repeat(2,1fr)}.layout{grid-template-columns:1fr}.hero{padding:35px 28px}#art{width:100%;right:-11%}}
@media(max-width:650px){nav{height:68px}.brand{font-size:20px}main{padding:20px 0}.hero{padding:26px 20px 174px;border-radius:21px}#art{height:192px;width:510px;right:calc(50% - 325px);top:auto;bottom:0}.hero:before{background:linear-gradient(0deg,transparent 24%,#211837 46%)}.hero button{padding:12px 11px;gap:5px;font-size:14px}.hero p{font-size:14px;margin-bottom:17px}.hero .row{gap:8px}h1{font-size:39px;margin:10px 0}.section{margin:24px 0 14px}.section small,.card i{display:none}.card{flex-direction:column;align-items:flex-start;font-size:15px;padding:15px;gap:12px}.card small{font-size:12px}.tile{width:44px;height:44px;border-radius:13px}.tile svg{width:25px}#cards{gap:10px}.panel{padding:15px}#nick{max-width:60px}.wrap button{font-size:14px;padding:10px}}
body{--bg:#fff;--ink:#101012;--soft:#f3f3f6;--line:#e7e7eb;--sub:#686870;--glass:#ffffffba;color:var(--ink);background:var(--bg);font-family:Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif}
body.dark{--bg:#09090b;--ink:#fafafa;--soft:#1b1b1e;--line:#303036;--sub:#afafb8;--glass:#1c1c1ebb}
header{background:var(--bg);border-bottom:1px solid var(--line)}
.brand svg{fill:var(--ink);width:35px}.brand{margin-right:auto}nav,main{width:min(1180px,92%)}nav{height:76px}
button,select,input,#profile{background:var(--soft);color:var(--ink);border:1px solid transparent;border-radius:24px}
#theme,#profile{padding:6px;min-width:42px;height:42px;display:flex;justify-content:center;align-items:center}#profile{padding-right:16px}#avatar{background:var(--ink);color:var(--bg)}#theme svg{fill:var(--ink)}.dark #theme svg{fill:#ffc751;color:#ffc751}
main{padding:38px 0 140px}.hero{border:none;border-radius:0;display:grid;grid-template-columns:42% 58%;padding:0;background:none;min-height:auto;align-items:center}
.hero:before{display:none}.cover{order:2;overflow:hidden;position:relative;height:clamp(285px,26vw,350px);border-radius:28px;background:#342559}.badge{position:absolute;bottom:19px;left:20px;background:#130e2577;backdrop-filter:blur(12px);color:white;border:1px solid #ffffff55;border-radius:30px;padding:9px 15px;font-size:12px;font-weight:600}#art{height:100%;width:135%;right:-6%;top:0;z-index:0}
.tag{color:var(--sub);font-size:12px;letter-spacing:1.8px}h1{font-size:clamp(42px,4.2vw,61px);margin:13px 0;line-height:1.02}p,small,.muted{color:var(--sub)}p{margin:0 0 23px}.primary,#avatar,.dock button.active{background:var(--ink);color:var(--bg);box-shadow:none;border-color:transparent}
button:hover:not(:disabled){border-color:var(--sub);filter:none}.hero button{border-radius:40px;padding:16px 21px;font-size:15px}.section{margin:38px 0 20px}h2{font-size:28px;letter-spacing:-1px}#cards{grid-template-columns:repeat(6,minmax(0,1fr));gap:18px}.card{padding:0;display:block;background:none;border:none;min-width:0;color:var(--ink);font-weight:700;font-size:17px;line-height:1.4}.card i{display:none}.card small{margin-top:1px;font-size:14px}
.c5{--c:#ff6b48;--shade:#ac143c}.c6{--c:#3cceab;--shade:#005459}.c2{--c:#ffc035;--shade:#ef511c}.c3{--c:#b586fb;--shade:#5725be}.c1{--c:#5397ff;--shade:#2134ad}.c4{--c:#ff70ab;--shade:#b51269}
.tile{position:relative;isolation:isolate;width:100%;height:auto;aspect-ratio:1.12;border-radius:20px;overflow:hidden;margin-bottom:12px;color:white;background:linear-gradient(135deg,var(--c) 15%,var(--shade));box-shadow:inset 0 1px 0 #ffffff80}
.tile:before,.tile:after{content:'';position:absolute;inset:-35% -15%;background:repeating-radial-gradient(ellipse at 20% 30%,transparent 0 13%,#fff2 13.4% 20%);transform:rotate(-30deg);z-index:-1}
.tile:after{background:linear-gradient(120deg,#fff3,transparent 48%);transform:none}.c6 .tile:before,.c1 .tile:before{background:repeating-linear-gradient(75deg,#fff2 0 12%,transparent 12% 24%);transform:rotate(45deg)}.c2 .tile:before,.c4 .tile:before{background:repeating-conic-gradient(at 50% 50%,#fff2 0 12deg,transparent 12deg 26deg)}
.tile svg{width:clamp(53px,6vw,94px);height:auto;stroke-width:3;filter:drop-shadow(0 5px 0 #0003) drop-shadow(0 9px 15px #0002);transform:rotate(-10deg);transition:.3s}.c2 svg,.c3 svg{fill:#fff}.c3 svg path{fill:var(--shade);stroke:var(--shade)}.card:hover .tile svg{transform:rotate(5deg) scale(1.1)}
.glass,.sheet,dialog{background:var(--glass);backdrop-filter:blur(26px) saturate(175%);-webkit-backdrop-filter:blur(26px) saturate(175%);border:1px solid #aaa4;box-shadow:0 12px 35px #0002,inset 0 1px 1px #fff9,0 2px 6px #0001;color:var(--ink)}
.dock{display:flex;padding:6px;position:fixed;bottom:calc(17px + env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);z-index:4;width:min(412px,92%);border-radius:50px}
.dock button{display:grid;gap:4px;place-items:center;font-weight:600;font-size:12px;background:transparent;flex:1;border-radius:40px;padding:9px 0}.dock svg{width:23px;height:23px;stroke-width:2.1}.dock button:first-child svg{fill:currentColor}
.inside .dock,body:not(.inside) #chatBtn{display:none}
dialog,.panel{color:var(--ink);border-radius:26px}dialog{background:color-mix(in srgb,var(--bg) 87%,transparent);padding:26px}dialog::backdrop{background:#12121866}label{color:var(--sub);margin-top:16px}input{border-radius:14px;border:1px solid var(--line)}#close,#authClose,#hideChat{float:right;padding:4px 11px;font-size:21px}#authContent p{margin:12px 0;overflow-wrap:anywhere}#credentials .primary,#switch{width:100%;margin-top:10px}#switch{background:transparent}#authError,#err{color:#d6444b}#faces{display:flex;gap:3px}#faces button{padding:6px;flex:1;font-size:21px}#faces .picked{border-color:var(--ink)}.bigFace{font-size:54px}
#live{max-width:1020px}#live .layout{display:block}.panel{background:var(--soft);border:1px solid var(--line)}.panel button,.panel select{background:var(--bg)}#people span{background:var(--soft)}#status{color:#229a79}button#leave{background:#ff46581a;color:#db3e4b}#live .row{gap:8px}#roomid{font-size:22px}
#chatBtn{position:fixed;right:5%;bottom:calc(25px + env(safe-area-inset-bottom));padding:17px;width:64px;height:64px;border-radius:50%;z-index:6}#chatBtn svg{width:28px;height:28px}#dot{width:15px;height:15px;border-radius:50%;position:absolute;top:1px;right:2px;background:#ff3044;border:2px solid var(--bg)}
#drawer{position:fixed;right:5%;bottom:calc(101px + env(safe-area-inset-bottom));width:min(390px,90%);background:var(--glass);z-index:5;animation:appear .2s ease}#msgs{height:min(42dvh,350px)}#msgs b{color:var(--ink);display:block;font-size:13px}#msgs p{color:var(--ink);background:var(--bg);padding:10px 14px;border-radius:17px}#chat .primary,#toast{background:var(--ink);color:var(--bg)}#toast{z-index:10}#msg{background:var(--bg)}
#calls{text-align:center}#calls button{margin:5px 2px;font-size:14px;padding:11px}#hang{color:#fff;background:#e33e47}.stage{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:12px 0}.person{position:relative;border-radius:22px;overflow:hidden;background:#18181e;aspect-ratio:1.35}#calls video{width:100%;height:100%;max-height:none;object-fit:contain}.face{position:absolute;inset:0;background:linear-gradient(135deg,#36363f,#111116);color:white;display:grid;place-items:center;font-size:clamp(44px,7vw,92px)}.person b{position:absolute;bottom:12px;left:12px;padding:7px 13px;border-radius:22px;background:#1119;backdrop-filter:blur(12px);color:#fff;font-size:14px;max-width:88%;text-overflow:ellipsis;white-space:nowrap;overflow:hidden}
.upload{display:block;width:fit-content;margin:12px auto;background:var(--ink);color:var(--bg);padding:14px 22px;border-radius:24px;cursor:pointer}#movie{margin:15px auto;max-height:65vh}.board button{color:var(--ink)}#activity p{margin:12px 0}#activity button{font-size:15px}
@keyframes appear{from{opacity:0;transform:translateY(16px)}}
@media(max-width:930px){#cards{grid-template-columns:repeat(3,1fr)}.hero button{font-size:14px;padding:12px}.hero .row{gap:6px}.hero{grid-template-columns:47% 53%}.tile svg{width:78px}.intro{padding-right:10px}.intro p{font-size:14px}}
@media(max-width:730px){nav,main{width:90%}nav{height:65px}.brand{font-size:22px}.brand svg{width:30px}#profile{padding:4px}#nick{display:none}main{padding:23px 0 125px}.hero{display:flex;flex-direction:column;align-items:stretch;gap:19px}.hero .cover{order:0;height:auto;aspect-ratio:1.96;border-radius:21px}.intro{display:contents}.intro .tag{order:-3;font-size:10px}.intro h1{order:-2;letter-spacing:-1.4px;font-size:clamp(26px,7.2vw,40px);margin:-10px 0 -14px}.intro h1 br{display:none}.intro h1 br:after{content:' '}.intro p{order:-1;margin:0;font-size:14px}.badge{left:12px;bottom:12px;font-size:10px;padding:6px 9px}.hero button{flex:1;justify-content:center;font-size:14px;min-height:47px;padding:10px 4px}.hero .row{gap:10px}.section{margin:29px 0 16px}.section h2{font-size:23px}.section small{display:none}#cards{grid-template-columns:repeat(2,minmax(0,1fr));gap:20px 14px}.tile{margin-bottom:8px;aspect-ratio:1.19;border-radius:16px}.tile svg{width:62px}.card{font-size:16px}.card small{font-size:13px}.dock{padding:5px}.dock button{font-size:11px;padding:7px 0}.dock svg{width:22px;height:22px}.stage{grid-template-columns:1fr}.person{aspect-ratio:1.62}#live .wrap button,#live select{padding:10px 12px;font-size:13px}#status{order:5;width:100%}#live .panel{padding:13px}#live .wrap{margin-bottom:10px}.person b{font-size:12px}#chatBtn{right:5%}#activity{padding:14px 0}input{font-size:16px}#faces button{padding:4px;font-size:18px}}
@media(prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}
*{-webkit-tap-highlight-color:transparent}html{scroll-padding-bottom:110px}body{overscroll-behavior-y:none;background:radial-gradient(ellipse at 85% 0%,#baa4ff20,transparent 45%),var(--bg);--glass:#ffffff91}body.dark{--glass:#19191db0}
header{padding-top:env(safe-area-inset-top);background:transparent;border:0}button,select,.upload{touch-action:manipulation}button{transition:transform .16s,background-color .23s,box-shadow .23s}button:active:not(:disabled){transform:scale(.94)!important}input,select{min-height:44px}.glass,.sheet,dialog{backdrop-filter:blur(28px) saturate(185%);-webkit-backdrop-filter:blur(28px) saturate(185%);background:linear-gradient(140deg,#ffffff25,transparent 62%),var(--glass);box-shadow:inset 0 1px 1px #ffffff99,inset 0 -1px 1px #ffffff44,0 9px 35px #0002,0 1px 7px #0001}
dialog[open],#activity,.card{animation:appear .28s ease both}.card:nth-child(2){animation-delay:.04s}.card:nth-child(3){animation-delay:.08s}.card:nth-child(4){animation-delay:.12s}.dock{border:1px solid #9994}.dock .active{box-shadow:0 2px 8px #0002}.cover{box-shadow:0 12px 25px -14px #451c73aa}.inside header{position:static}.inside{background:radial-gradient(ellipse at 60% 4%,#a597ff33,transparent 55%),var(--bg)}#live{padding-top:12px}.inside #install{display:none}
#live .layout>.panel{background:var(--glass);border-color:#aaa3;box-shadow:0 12px 46px #00000009,inset 0 1px 1px #ffffff70}.callbar,#reactions{display:flex;gap:9px;align-items:center;flex-wrap:wrap}.callbar{border-top:1px solid var(--line);padding-top:16px}#live #call,#live #accept{background:var(--ink);color:var(--bg)}#live .callbar button{padding:14px 22px;font-size:15px}#reactions{justify-content:center;padding-top:14px;border-top:1px solid var(--line)}#reactions button{font-size:21px;padding:9px;width:46px;height:46px}#activity h2{margin-bottom:12px}#drawer{background:color-mix(in srgb,var(--bg) 76%,transparent);z-index:32}#drawer #msgs{overscroll-behavior:contain}#chatBtn{z-index:31}#toast,.pop{position:fixed;bottom:140px;left:50%;transform:translateX(-50%);z-index:55;max-width:90%;width:max-content;text-align:center;pointer-events:none}#toast{font-size:14px;border-radius:22px;padding:14px 19px}.pop{padding:12px 18px;border-radius:36px;color:white;background:#111b;backdrop-filter:blur(15px);animation:floatup 2.1s ease both}
@keyframes floatup{to{transform:translate(-50%,-160px);opacity:0}}
#incoming{position:fixed;top:calc(18px + env(safe-area-inset-top));left:50%;transform:translateX(-50%);z-index:43;width:min(94%,420px);border-radius:28px;padding:22px;background:color-mix(in srgb,var(--bg) 80%,transparent);text-align:center}#incoming strong{font-size:18px;overflow-wrap:anywhere}#incoming small{display:block;margin:8px 0 14px}#incoming button{padding:12px 14px}
body.talking:not(.compact){overflow:hidden}#calls{position:fixed;inset:0;height:100dvh;width:100%;z-index:25;display:flex;flex-direction:column;align-items:center;gap:12px;background:radial-gradient(ellipse at top,#383444,#09090e 80%);padding:calc(12px + env(safe-area-inset-top)) 14px calc(14px + env(safe-area-inset-bottom));color:#fff;animation:appear .25s ease}.callhead{width:min(100%,1100px);display:flex;align-items:center;gap:14px;text-align:left}.callhead strong{font-size:16px}.callhead small{margin-left:10px;color:#dddae6;font-variant-numeric:tabular-nums}
#calls button{background:#ffffff19;color:#fff;border:1px solid #ffffff22;margin:0;min-height:44px;border-radius:30px}#calls #minimize{width:44px;font-size:23px;padding:0}#calls #retry{margin-left:auto}#stage{flex:1;width:min(1100px,100%);min-height:0;display:grid;gap:9px;grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-rows:minmax(0,1fr);position:relative}
#stage .person{width:100%;height:100%;min-height:0;aspect-ratio:auto;cursor:pointer;border-radius:26px;background:linear-gradient(155deg,#3d3748,#171620);border:1px solid #fff2}#stage .face{background:radial-gradient(ellipse at center,#65578355,transparent 70%),linear-gradient(135deg,#292736,#17161c);font-size:clamp(54px,10vw,106px)}#stage video{position:absolute;inset:0;display:block;max-height:none;width:100%;height:100%}#stage .mirror video{transform:scaleX(-1)}#stage.fit video{object-fit:contain!important}#stage .linkState{position:absolute;top:14px;left:15px;font-size:12px;text-shadow:0 2px 3px black}#stage .person b{white-space:nowrap}#stage[data-count="1"]{grid-template-columns:1fr}#stage.focused{display:flex;flex-direction:column;align-items:flex-end;justify-content:flex-start;padding:15px;gap:8px}
#stage.focused .major{position:absolute;inset:0}#stage.focused .person:not(.major){width:clamp(95px,19vw,205px);height:26%;max-height:190px;z-index:2;border-radius:20px;box-shadow:0 5px 24px #0004;outline:1px solid #fff3}
#stage.focused .person:not(.major) b{font-size:11px;bottom:5px;left:5px;padding:5px 8px}#stage.focused .person:not(.major) .face{font-size:36px}#tools,#moreTools{display:flex;align-items:center;justify-content:center;gap:7px;padding:7px;border-radius:44px;background:#ffffff17;border-color:#fff3;box-shadow:inset 0 1px 2px #ffffff52,0 8px 44px #0005}
#calls #tools button{display:flex;align-items:center;justify-content:center;flex-direction:column;gap:5px;min-width:70px;padding:10px;font-size:11px;height:62px}#calls #tools button.off{background:white;color:black}#calls #tools #hang{background:#ee364a}#calls #tools svg{width:21px;height:21px}#calls #moreTools{position:absolute;bottom:calc(104px + env(safe-area-inset-bottom));z-index:4;flex-wrap:wrap;max-width:95%;border-radius:22px;background:#19191dc9}#calls #moreTools button{font-size:13px}#unblock{position:absolute;top:96px;z-index:5}#calls #cancel{margin:auto}
.talking:not(.compact) #chatBtn{bottom:calc(112px + env(safe-area-inset-bottom));right:30px;background:#ffffff33;color:white}.talking:not(.compact) #drawer{bottom:calc(180px + env(safe-area-inset-bottom))}
#calls.mini{inset:auto 15px calc(106px + env(safe-area-inset-bottom)) auto;width:min(250px,42vw);height:min(28dvh,220px);border-radius:22px;box-shadow:0 8px 25px #0004;padding:0;overflow:hidden}
#calls.mini :is(#tools,#moreTools,.callhead>div,#retry,#unblock),#calls.mini #stage.focused .person:not(.major){display:none}#calls.mini .callhead{position:absolute;top:4px;left:4px;z-index:5;width:auto}#calls.mini #minimize{background:#1414199c;min-height:34px;height:34px;width:34px}#calls.mini #stage .face{font-size:34px}#calls.mini #stage .person b{font-size:11px;bottom:6px;left:5px}
@media(max-width:650px){#install{font-size:12px;padding:9px}nav{gap:6px}#live .callbar button{flex:1;padding:13px 5px;font-size:14px}#callNote{width:100%;font-size:12px;text-align:center}#reactions{gap:4px}#reactions button{flex:1;width:auto;padding:6px 2px;min-width:30px;font-size:19px}#live #people span{padding:6px 9px;font-size:13px}#calls{padding-left:8px;padding-right:8px}#stage{gap:5px}#calls #tools button{min-width:0;width:clamp(56px,18vw,70px);padding:6px 1px}#stage .face{font-size:48px}#stage .person b{left:7px;bottom:8px}#stage.focused .person:not(.major){height:24%;width:30%}.talking:not(.compact) #chatBtn{right:22px;width:53px;height:53px;padding:11px}.talking:not(.compact) #drawer{bottom:98px;max-height:75dvh;overflow:auto}.callhead{gap:8px}.callhead strong{font-size:14px}#drawer{max-height:76dvh;overflow:auto}#msgs{height:min(40dvh,320px)}dialog{max-height:88dvh}#live #choose{flex:1;min-width:0}}
@media(max-height:480px) and (orientation:landscape){#calls:not(.mini){flex-direction:row;padding:6px}#calls:not(.mini) .callhead{position:absolute;top:15px;left:18px;z-index:3;width:auto;background:#0006;border-radius:40px;padding-right:12px}#tools{flex-direction:column}#calls:not(.mini) #tools button{height:50px;width:56px;min-width:0}.talking:not(.compact) #chatBtn{bottom:15px;right:102px}#calls #moreTools{right:100px;max-width:240px;bottom:75px}#drawer{max-height:85dvh;overflow:auto}.talking:not(.compact) #drawer{bottom:12px}}
#stage .person>img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;z-index:1;background:#17161c}#stage .person b{z-index:2}#calls #backup,#calls #retry{font-size:12px;min-width:0;padding:6px 9px}#calls.mini #backup{display:none}.callhead{gap:6px}.callhead>div{flex:1}.callhead small{display:block;margin:2px 0 0}#stage:not(.focused)[data-count="3"] .person:first-child{grid-column:span 2}#calls #minimize{flex-shrink:0}#stage .person{isolation:isolate}#stage.focused .major{z-index:0}

#playerBox{position:relative;width:100%;max-width:900px;margin:14px auto;background:#000;border-radius:16px;overflow:hidden;aspect-ratio:16/9}
#playerBox #movie{width:100%;height:100%;max-height:none;margin:0;object-fit:contain;border-radius:0;display:block}
#ytWrap,#ytWrap iframe{width:100%;height:100%;border:0;display:block}
#tapSync{position:absolute;inset:auto auto 18px 50%;transform:translateX(-50%);z-index:5;padding:12px 22px;box-shadow:0 6px 24px #0008}
#watchCtrls{justify-content:center;margin:10px 0 14px;gap:8px}
.ytbar{display:flex;gap:8px;max-width:560px;margin:12px auto}
.ytbar input{flex:1;margin:0;min-width:0}
.ytbar button{white-space:nowrap}
#playerBox:fullscreen{border-radius:0;max-width:none;width:100vw;height:100vh;aspect-ratio:auto}
@media(max-width:730px){#playerBox{max-height:56dvh;border-radius:12px}.ytbar{flex-direction:column}#stage .person.isShare video{object-fit:contain}}
@media(max-height:500px) and (orientation:landscape){#playerBox{max-height:82dvh;width:auto;max-width:100%;margin:6px auto}#stage .person.isShare video{object-fit:contain;width:100%;height:100%}}


*{user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;-webkit-user-drag:none}
input,textarea{user-select:text;-webkit-user-select:text}
html,body{touch-action:manipulation;overscroll-behavior:none}
#calls.mini{z-index:70!important;touch-action:none;cursor:grab;border:1.5px solid #ffffff44;box-shadow:0 12px 38px #0009}
#calls.mini:active{cursor:grabbing}
.pipOnly{display:none!important}
#calls.mini .pipOnly{display:flex!important;align-items:center;justify-content:center}
#calls.mini .callhead{gap:4px;top:6px;left:6px}
#calls.mini .callhead button{min-height:30px;height:30px;width:30px;padding:0;font-size:14px;background:#141419b5;backdrop-filter:blur(8px)}
#pipResize{position:absolute;right:0;bottom:0;width:24px;height:24px;z-index:8;cursor:nwse-resize;background:linear-gradient(135deg,transparent 50%,#ffffff88 50%);border-bottom-right-radius:20px}
#calls #sysPip{width:44px;font-size:18px;padding:0;flex-shrink:0}
#playerBox.theater{position:fixed!important;inset:0!important;z-index:50!important;width:100vw!important;height:100dvh!important;max-width:none!important;max-height:none!important;margin:0!important;border-radius:0!important;aspect-ratio:auto!important;background:#000!important}
#exitCinema{display:none;position:absolute;top:14px;left:14px;z-index:6;background:#111c;color:#fff;border:1px solid #fff3;padding:8px 14px;border-radius:20px;font-size:13px}
#playerBox.theater #exitCinema{display:block}
.pop{z-index:99!important}


.c7{--c:#22c55e;--shade:#0f766e}
#groupsList{display:grid;gap:12px}
.gcard{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:16px 18px;border-radius:18px;background:var(--soft);border:1px solid var(--line)}
.ginfo{display:flex;flex-direction:column;gap:4px;text-align:left;min-width:0}
.ginfo strong{font-size:16px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.emptyGroups{padding:28px;border-radius:18px;background:var(--soft);text-align:center}
.stageHead{margin-bottom:14px}
.stageStats{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin-top:8px}
.stageStats span{background:var(--bg);border:1px solid var(--line);padding:6px 12px;border-radius:20px;font-size:13px;font-weight:600}
.adminBar{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin:12px 0}
.adminBar button{padding:8px 14px;font-size:13px}
.seatGrid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:14px 0}
.seat{padding:14px 8px;border-radius:18px;background:var(--bg);border:1.5px dashed var(--line);display:flex;flex-direction:column;align-items:center;gap:4px}
.seat.occupied{border-style:solid;border-color:#8856ee88;background:color-mix(in srgb,var(--bg) 88%,#8856ee18)}
.seat.live{border-color:#22c55e;box-shadow:0 0 0 2px #22c55e33}
.sAv{font-size:34px;line-height:1.1}
.seat b{font-size:13px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.seat small{font-size:11px}
.sBtns{display:flex;gap:4px;margin-top:6px}
.sBtns button{padding:4px 8px!important;font-size:11px!important;min-height:28px!important;border-radius:10px!important}
button.danger{background:#ff465822!important;color:#ef4444!important;border-color:#ef444444!important}
.stageAct{margin:14px 0;display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:10px}
.waitBadge{padding:8px 14px;border-radius:20px;background:#f59e0b22;color:#f59e0b;font-size:13px;font-weight:600}
.queueBox,.viewerBox{margin-top:16px;padding:14px;border-radius:18px;background:var(--bg);border:1px solid var(--line);text-align:left}
.queueBox h4,.viewerBox h4{margin:0 0 10px;font-size:14px}
.qrow{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 0;border-top:1px solid var(--line)}
.qrow:first-of-type{border-top:0}
.qrow div{display:flex;gap:5px}
.qrow button{padding:6px 10px!important;font-size:12px!important;min-height:32px!important}
.vlist{display:flex;flex-wrap:wrap;gap:6px}
.vchip{display:inline-flex;align-items:center;gap:5px;padding:6px 10px;border-radius:16px;background:var(--soft);font-size:13px}
.vchip button{padding:2px 7px!important;font-size:11px!important;min-height:24px!important;border-radius:8px!important}
@media(max-width:650px){.seatGrid{grid-template-columns:repeat(2,minmax(0,1fr))}}


/* === v11 AUTHENTIC iOS LIQUID GLASS (ZERO AI NEON, FULLSCREEN CALL FIX) === */
:root{
 --ease-spring:cubic-bezier(.22,1.12,.36,1);
 --accent:#007AFF;
 --accent-hover:#0066D6;
 --accent-soft:rgba(0,122,255,.12);
 --accent-border:rgba(0,122,255,.32);
}
html{background:#f5f5f7;min-height:100%;overscroll-behavior:none}
html:has(body.dark){background:#0b0c10}
body{
 --bg:#f5f5f7;--ink:#111216;--soft:rgba(255,255,255,.78);--line:rgba(15,23,42,.1);--sub:#646874;--glass:rgba(255,255,255,.68);
 background:radial-gradient(ellipse at 50% -10%,rgba(0,122,255,.06),transparent 52%),var(--bg)!important;
 min-height:100dvh;padding-top:env(safe-area-inset-top);transition:background .25s ease;
}
body.dark{
 --bg:#0b0c10;--ink:#f4f5f7;--soft:rgba(255,255,255,.07);--line:rgba(255,255,255,.11);--sub:#9ba1ae;--glass:rgba(24,26,32,.72);
 --accent:#0A84FF;--accent-hover:#2592FF;--accent-soft:rgba(10,132,255,.18);--accent-border:rgba(10,132,255,.42);
 background:radial-gradient(ellipse at 50% -10%,rgba(255,255,255,.05),transparent 52%),#0b0c10!important;
}
header{padding-top:6px!important}

/* Tactile iOS Controls (Clean Matte Blue, Zero Neon Glow) */
button,select,.upload,.card .tile{transition:transform .2s var(--ease-spring),background .2s ease,box-shadow .2s ease,border-color .2s ease,opacity .2s ease!important}
button{
 backdrop-filter:blur(18px) saturate(160%);-webkit-backdrop-filter:blur(18px) saturate(160%);
 background:rgba(255,255,255,.75);color:var(--ink);
 border:1px solid rgba(15,23,42,.1);
 box-shadow:inset 0 1px 0 rgba(255,255,255,.8),0 1px 3px rgba(0,0,0,.06);
}
body.dark button{
 background:rgba(255,255,255,.08);color:var(--ink);
 border:1px solid rgba(255,255,255,.12);
 box-shadow:inset 0 1px 0 rgba(255,255,255,.1),0 2px 8px rgba(0,0,0,.24);
}
button:hover:not(:disabled){border-color:rgba(128,136,154,.35);filter:none;transform:none}
button:active:not(:disabled),.upload:active{transform:scale(.95)!important}

.primary,#live #call,#live #accept{
 background:var(--accent)!important;color:#fff!important;
 border:1px solid rgba(255,255,255,.16)!important;
 box-shadow:inset 0 1px 0 rgba(255,255,255,.26),0 2px 10px rgba(0,0,0,.16)!important;
}
.primary:hover:not(:disabled),#live #call:hover:not(:disabled),#live #accept:hover:not(:disabled){
 background:var(--accent-hover)!important;
 box-shadow:inset 0 1px 0 rgba(255,255,255,.28),0 3px 12px rgba(0,0,0,.22)!important;
}
.glassBtn{
 background:var(--glass)!important;
 backdrop-filter:blur(20px) saturate(170%)!important;-webkit-backdrop-filter:blur(20px) saturate(170%)!important;
 border:1px solid var(--line)!important;
}

/* Crisp Glass Surfaces (NOTE: Do NOT put backdrop-filter on #live .panel so fixed children never trap!) */
.glass,.sheet,dialog,.gcard,.seat,.queueBox,.viewerBox,#queueBox{
 backdrop-filter:blur(28px) saturate(185%)!important;-webkit-backdrop-filter:blur(28px) saturate(185%)!important;
 box-shadow:inset 0 1px 0 rgba(255,255,255,.55),0 10px 30px rgba(0,0,0,.09)!important;
}
body.dark .glass,body.dark .sheet,body.dark dialog,body.dark .gcard,body.dark .seat,body.dark .queueBox,body.dark .viewerBox,body.dark #queueBox{
 box-shadow:inset 0 1px 0 rgba(255,255,255,.12),0 12px 32px rgba(0,0,0,.42)!important;
}
#live .layout>.panel{
 backdrop-filter:none!important;-webkit-backdrop-filter:none!important;
 background:rgba(255,255,255,.82)!important;border:1px solid var(--line)!important;
 box-shadow:0 8px 28px rgba(0,0,0,.06)!important;
}
body.dark #live .layout>.panel{
 background:#13151b!important;border:1px solid rgba(255,255,255,.09)!important;
 box-shadow:0 12px 32px rgba(0,0,0,.38)!important;
}

/* Floating Liquid Glass Bottom Dock */
.dock{
 background:rgba(255,255,255,.76)!important;
 border:1px solid rgba(255,255,255,.8)!important;
 box-shadow:inset 0 1px 1px rgba(255,255,255,.95),0 10px 30px rgba(0,0,0,.12)!important;
 padding:6px!important;
}
body.dark .dock{
 background:rgba(24,26,32,.78)!important;
 border:1px solid rgba(255,255,255,.14)!important;
 box-shadow:inset 0 1px 0 rgba(255,255,255,.16),0 12px 34px rgba(0,0,0,.55)!important;
}
.dock button{border:0!important;box-shadow:none!important;background:transparent!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}
.dock button.active{
 background:#14151a!important;color:#fff!important;
 box-shadow:0 3px 10px rgba(0,0,0,.18)!important;
}
body.dark .dock button.active{
 background:var(--accent)!important;color:#fff!important;
 box-shadow:0 3px 12px rgba(0,0,0,.35)!important;
}

/* Header, Profile & XP Pill */
#profile{gap:8px;padding:5px 12px 5px 5px!important}
#xpPill{font-size:11px;font-weight:700;padding:3px 8px;border-radius:14px;background:var(--accent-soft);color:var(--ink);border:1px solid var(--accent-border);white-space:nowrap}
@media(max-width:730px){
 #xpPill{display:none}
 #profile{padding:4px!important;width:42px!important;height:42px!important;min-width:42px!important;border-radius:50%!important;gap:0!important}
 #theme{width:42px!important;height:42px!important;border-radius:50%!important}
}
.xpBox{margin:14px 0;padding:12px 14px;border-radius:18px;background:var(--soft);border:1px solid var(--line);text-align:left}
.xpTop{display:flex;justify-content:space-between;align-items:center;font-size:13px;margin-bottom:8px}
.xpTrack{height:8px;border-radius:10px;background:rgba(128,136,154,.2);overflow:hidden}
.xpFill{height:100%;border-radius:10px;background:linear-gradient(90deg,var(--accent),#34C759);transition:width .4s ease}
#recentWrap h3{margin:0;font-size:16px;letter-spacing:-.3px}
.rchip{display:inline-flex;align-items:center;gap:8px;padding:9px 14px!important;border-radius:20px!important;font-size:13px!important}
.rchip small{opacity:.75;font-size:12px}

/* Cards & Hero Cover */
.card{transition:transform .24s var(--ease-spring)!important}
.card:active{transform:scale(.95)!important}
.card .tile{box-shadow:inset 0 1px 0 rgba(255,255,255,.45),0 10px 22px -10px rgba(0,0,0,.28)!important}
.hero .cover{box-shadow:0 14px 32px -12px rgba(0,0,0,.35)!important}

/* Native Horizontal Activity Pill Strip (Clean Spacing, Zero Overlap) */
.activityBar{gap:10px!important;align-items:center;flex-wrap:nowrap!important}
@media(max-width:650px){.activityBar{flex-wrap:wrap!important}}
.modeStrip{display:flex;gap:8px;overflow-x:auto;scrollbar-width:none;-ms-overflow-style:none;padding:4px 4px 4px 2px;flex:1;min-width:0;-webkit-overflow-scrolling:touch}
.modeStrip::-webkit-scrollbar{display:none}
.mpill{flex:0 0 auto;display:inline-flex;align-items:center;gap:6px;padding:9px 14px!important;border-radius:999px!important;font-size:13px!important;font-weight:600;white-space:nowrap;background:var(--soft)!important;border:1px solid var(--line)!important;box-shadow:none!important}
.mpill.active{background:var(--accent)!important;color:#fff!important;border-color:transparent!important;box-shadow:0 2px 8px rgba(0,0,0,.16)!important}
.mpill.allBtn{background:var(--accent-soft)!important;border-color:var(--accent-border)!important;color:var(--ink)!important}
#pollBtn,#reset{flex:0 0 auto;white-space:nowrap}

/* Native Slide-Up Bottom Sheets */
dialog.bsheet{margin:auto auto 0 auto!important;width:min(540px,100%)!important;max-width:100%!important;border-radius:26px 26px 0 0!important;padding:12px 20px calc(24px + env(safe-area-inset-bottom))!important;border-bottom:0!important;animation:sheetUp .28s var(--ease-spring) both!important}
@keyframes sheetUp{from{transform:translateY(100%);opacity:.4}to{transform:translateY(0);opacity:1}}
.grabber{width:42px;height:5px;border-radius:99px;background:rgba(140,145,160,.45);margin:2px auto 12px}
.sheetHead{justify-content:space-between;margin-bottom:14px}
.sheetHead h2{font-size:21px}
#sheetGrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.scard{display:flex;flex-direction:column;align-items:flex-start;gap:4px;padding:14px!important;border-radius:18px!important;text-align:left;background:var(--soft)!important;border:1px solid var(--line)!important;box-shadow:none!important}
.scard.active{background:var(--accent-soft)!important;border-color:var(--accent)!important}
.scard .sico{font-style:normal;font-size:24px;margin-bottom:2px}
.scard b{font-size:15px}
.scard small{font-size:12px;opacity:.78}

/* Live Polls */
#pollBox{margin:10px 0 14px;padding:14px 16px;border-radius:20px;text-align:left}
.pollHead{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px}
.pollHead strong{font-size:15px;flex:1}
.pollHead button{padding:3px 9px!important;min-height:28px!important;font-size:14px!important}
.pollOpts{display:grid;gap:8px}
.popt{position:relative;overflow:hidden;display:flex;justify-content:space-between;align-items:center;padding:11px 14px!important;border-radius:14px!important;text-align:left;background:var(--soft)!important;box-shadow:none!important}
.popt.picked{border-color:var(--accent)!important}
.popt .pbar{position:absolute;inset:0 auto 0 0;background:var(--accent-soft);z-index:0;transition:width .35s ease;pointer-events:none}
.popt span,.popt b{position:relative;z-index:1;font-size:14px}

/* Watch Party Buttons (Fixed High-Contrast Upload Button!), Queue & Cinema Overlay */
.ytActs{display:flex;gap:8px}
.watchUploads{display:flex;flex-wrap:wrap;justify-content:center;gap:10px;margin:14px 0}
.watchUploads .upload{
 margin:0!important;padding:13px 20px!important;border-radius:22px!important;
 background:var(--ink)!important;color:var(--bg)!important;
 border:1px solid transparent!important;box-shadow:0 2px 8px rgba(0,0,0,.14)!important;
}
.watchUploads .ghostUpload{
 background:var(--soft)!important;color:var(--ink)!important;
 border:1px solid var(--line)!important;box-shadow:none!important;
}
#localPrompt{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:20px;background:rgba(10,10,14,.88);backdrop-filter:blur(12px);color:#fff;z-index:4;text-align:center}
#queueBox{max-width:560px;margin:12px auto;padding:12px 14px;border-radius:18px;background:var(--soft);border:1px solid var(--line);text-align:left}
#queueBox h4{margin:0 0 8px;font-size:14px}
.qitem{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 0;border-top:1px solid var(--line);font-size:13px}
.qitem:first-of-type{border-top:0}
.qitem button{padding:3px 8px!important;min-height:26px!important;font-size:12px!important}
#cinemaBar{display:none;position:absolute;top:14px;left:14px;z-index:7;gap:8px;align-items:center}
#playerBox.theater #cinemaBar{display:flex}
#cinemaBar button{background:rgba(18,18,24,.72)!important;color:#fff!important;border:1px solid rgba(255,255,255,.2)!important;backdrop-filter:blur(14px);padding:8px 14px!important;border-radius:20px!important;font-size:13px!important;min-height:36px!important}
#cinemaOverlay{display:none;position:absolute;left:14px;bottom:58px;z-index:6;flex-direction:column;gap:6px;max-width:min(320px,78%);pointer-events:none}
#playerBox.theater #cinemaOverlay{display:flex}
.cMsg{background:rgba(16,18,24,.66);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);color:#fff;padding:7px 12px;border-radius:14px;border:1px solid rgba(255,255,255,.14);font-size:13px;text-align:left;animation:appear .25s ease;transition:opacity .45s ease}
.cMsg b{color:#7cc4ff;margin-right:4px}
.cMsg.fade{opacity:0}

/* === FULLSCREEN VIDEO CALL & IMMERSIVE SCREEN SHARE + DUAL-CAM PiP === */
#calls:not(.mini){
 position:fixed!important;inset:0!important;width:100vw!important;height:100dvh!important;
 z-index:40!important;background:#0a0b0e!important;
 padding:calc(12px + env(safe-area-inset-top)) 12px calc(14px + env(safe-area-inset-bottom))!important;
}
#calls:not(.mini) #stage{width:100%!important;max-width:1180px;flex:1;min-height:0}
#calls:not(.mini) #stage .person{border-radius:22px;background:#15171d;border:1px solid rgba(255,255,255,.12)}
#calls:not(.mini) #stage .person:not(.isShare) video{object-fit:cover!important}
#calls:not(.mini) #stage.fit .person video{object-fit:contain!important}
#calls:not(.mini) #stage.focused .person:not(.major){
 width:clamp(104px,26vw,176px);height:clamp(138px,22vh,184px);
 border-radius:18px;border:1.5px solid rgba(255,255,255,.28);box-shadow:0 8px 26px rgba(0,0,0,.5);
}
@media(min-width:731px){
 #calls:not(.mini) #stage.focused .person:not(.major){width:210px;height:136px}
}
#calls #unblock{top:calc(68px + env(safe-area-inset-top))!important;background:rgba(20,22,28,.82)!important;border:1px solid rgba(255,255,255,.25)!important;padding:10px 18px!important;font-size:13px!important}

/* Immersive Screen Share Mode (Full Black Canvas + Clean Dual-Cam Corner Bubbles) */
#calls.screenMode:not(.mini){padding:0!important;gap:0!important;background:#000!important}
#calls.screenMode:not(.mini) #stage{width:100vw!important;max-width:none!important;height:100dvh!important;padding:0!important;gap:0!important}
#calls.screenMode:not(.mini) #stage .person.major{border-radius:0!important;border:0!important;background:#000!important}
#calls.screenMode:not(.mini) #stage .person.major video{width:100%!important;height:100%!important;object-fit:contain!important;background:#000!important}
#calls.screenMode.fillMode:not(.mini) #stage .person.major video{object-fit:cover!important}
#calls.screenMode:not(.mini) .callhead{
 position:fixed!important;top:calc(10px + env(safe-area-inset-top));left:12px;right:12px;width:auto!important;z-index:46;
 background:rgba(16,18,22,.64);backdrop-filter:blur(20px) saturate(160%);-webkit-backdrop-filter:blur(20px) saturate(160%);
 padding:6px 10px;border-radius:999px;border:1px solid rgba(255,255,255,.16);transition:opacity .3s ease,transform .3s ease;
}
#calls.screenMode:not(.mini) .callhead button{min-height:36px!important;height:36px!important;padding:0 11px!important;font-size:12px!important}
#calls.screenMode:not(.mini) #tools{
 position:fixed!important;bottom:calc(14px + env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);z-index:46;
 background:rgba(16,18,22,.68)!important;backdrop-filter:blur(24px) saturate(170%);transition:opacity .3s ease,transform .3s ease;
}
#calls.screenMode:not(.mini) #moreTools{bottom:calc(88px + env(safe-area-inset-bottom))!important;z-index:48}
#calls.screenMode:not(.mini) #stage.focused{
 flex-direction:column;align-items:flex-end;justify-content:flex-start;
 padding:calc(62px + env(safe-area-inset-top)) 12px 92px 12px!important;gap:8px!important;
}
#calls.screenMode:not(.mini) #stage.focused .person:not(.major):not(.freeCam){
 position:relative!important;top:auto!important;left:auto!important;right:auto!important;bottom:auto!important;
 width:clamp(88px,22vw,144px);height:clamp(66px,14vh,104px);
}
#calls.screenMode:not(.mini) #stage.focused .person:not(.major){
 flex:0 0 auto;border-radius:16px!important;border:1.5px solid rgba(255,255,255,.28)!important;
 box-shadow:0 8px 24px rgba(0,0,0,.55)!important;z-index:44;transition:opacity .3s ease;
}
#calls.screenMode.noCams:not(.mini) #stage.focused .person:not(.major){display:none!important}
#calls.screenMode.hudHidden:not(.mini) .callhead{opacity:0;pointer-events:none;transform:translateY(-14px)}
#calls.screenMode.hudHidden:not(.mini) #tools{opacity:0;pointer-events:none;transform:translate(-50%,18px)}
#calls.screenMode.hudHidden:not(.mini) #stage .person.major b,
#calls.screenMode.hudHidden:not(.mini) #stage .person.major .linkState{opacity:0;pointer-events:none}
#calls.screenMode.hudHidden:not(.mini) #stage .person:not(.major){opacity:.45}
#calls.screenMode:not(.mini) #stage .person.major b{transition:opacity .3s ease}
@media(orientation:landscape){
 #calls.screenMode:not(.mini) #tools{flex-direction:row!important;padding:5px 8px!important}
 #calls.screenMode:not(.mini) #tools button{height:48px!important;min-width:56px!important;padding:6px 8px!important}
 #calls.screenMode:not(.mini) #stage.focused{
  flex-direction:row!important;align-items:flex-end!important;justify-content:flex-end!important;
  padding:12px 14px 72px 14px!important;gap:8px!important;
 }
 #calls.screenMode:not(.mini) #stage.focused .person:not(.major):not(.freeCam){width:124px;height:80px}
}

/* Floating Chat Button & Drawer above Fullscreen Call */
.talking:not(.compact) #chatBtn{z-index:47!important}
.talking:not(.compact) #drawer{z-index:49!important}
body.screenHudOff #chatBtn{opacity:0!important;pointer-events:none!important;transform:scale(.82)}
#chatBtn{transition:opacity .3s ease,transform .3s ease}

/* Soft Studio Glow Camera Filter */
#stage.glowCam .person:not(.isShare) video{filter:brightness(1.06) contrast(1.02) saturate(1.1)}

/* In-Call Reaction Row & Chat Quick Emojis */
.callReacts{display:flex;gap:6px;width:100%;justify-content:center;padding-bottom:6px;margin-bottom:4px;border-bottom:1px solid rgba(255,255,255,.14)}
.callReacts button{min-height:38px!important;width:40px!important;height:38px!important;padding:0!important;font-size:19px!important;border-radius:50%!important;background:rgba(255,255,255,.14)!important;box-shadow:none!important}
.chatQuick{display:flex;gap:6px;justify-content:space-between;margin:6px 0 8px}
.chatQuick button{flex:1;padding:6px 0!important;min-height:34px!important;font-size:18px!important;border-radius:14px!important;box-shadow:none!important}
.seat.occupied{border-color:var(--accent-border)!important;background:var(--accent-soft)!important}


/* === v12 LIQUID GLASS POLISH, CARD OVERFLOW FIX, DRAGGABLE CAMS & RICH CHAT === */
/* 1. Fix Home Activity Cards: Text cleanly inside frosted glass cards, zero overflow */
#cards{grid-template-columns:repeat(4,minmax(0,1fr))!important;gap:16px!important}
@media(max-width:960px){#cards{grid-template-columns:repeat(3,minmax(0,1fr))!important}}
@media(max-width:650px){#cards{grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:12px!important}}
button.card,body.dark button.card{
 display:flex!important;flex-direction:column!important;align-items:stretch!important;gap:10px!important;
 padding:10px 10px 14px!important;border-radius:24px!important;overflow:hidden!important;text-align:left!important;
 background:linear-gradient(155deg,rgba(255,255,255,.78),rgba(255,255,255,.46))!important;
 border:1px solid rgba(255,255,255,.75)!important;
 backdrop-filter:blur(32px) saturate(200%)!important;-webkit-backdrop-filter:blur(32px) saturate(200%)!important;
 box-shadow:inset 0 1px 1px rgba(255,255,255,.95),0 10px 26px rgba(15,23,42,.08)!important;
 transition:transform .26s cubic-bezier(.22,1.18,.36,1),box-shadow .24s ease,border-color .24s ease!important;
}
body.dark button.card{
 background:linear-gradient(155deg,rgba(255,255,255,.09),rgba(255,255,255,.035))!important;
 border:1px solid rgba(255,255,255,.13)!important;
 box-shadow:inset 0 1px 0 rgba(255,255,255,.18),0 14px 30px rgba(0,0,0,.38)!important;
}
button.card:hover:not(:disabled){transform:translateY(-3px)!important;border-color:rgba(10,132,255,.45)!important}
button.card:active:not(:disabled){transform:scale(.95)!important}
button.card .tile{margin-bottom:0!important;border-radius:16px!important;width:100%!important;height:auto!important;aspect-ratio:1.18!important}
button.card>span:not(.tile){display:block;padding:0 5px;min-width:0;overflow:hidden}
button.card>span:not(.tile){font-size:15.5px;font-weight:700;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
button.card small{display:block;margin-top:3px!important;font-size:12.5px!important;line-height:1.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}

/* 2. Deeper iOS Liquid Glass & Silky Touch on Buttons, Dock & Surfaces */
button{
 backdrop-filter:blur(26px) saturate(195%)!important;-webkit-backdrop-filter:blur(26px) saturate(195%)!important;
 transition:transform .22s cubic-bezier(.22,1.18,.36,1),background .2s ease,box-shadow .2s ease,border-color .2s ease!important;
}
body.dark button{
 background:linear-gradient(155deg,rgba(255,255,255,.11),rgba(255,255,255,.05))!important;
 border:1px solid rgba(255,255,255,.14)!important;
 box-shadow:inset 0 1px 0 rgba(255,255,255,.18),0 4px 14px rgba(0,0,0,.28)!important;
}
.dock{
 backdrop-filter:blur(40px) saturate(220%)!important;-webkit-backdrop-filter:blur(40px) saturate(220%)!important;
}
.glass,.sheet,dialog,.gcard,.seat,.queueBox,.viewerBox,#queueBox{
 backdrop-filter:blur(36px) saturate(210%)!important;-webkit-backdrop-filter:blur(36px) saturate(210%)!important;
}

/* 3. Recent Rooms Chips with Clear All & Single Delete (×) */
.clearBtn{padding:6px 13px!important;min-height:32px!important;font-size:12.5px!important;border-radius:18px!important;opacity:.88}
.rchipWrap{display:inline-flex;align-items:center;border-radius:999px;padding:3px 4px 3px 6px;gap:2px}
.rchipMain{display:inline-flex;align-items:center;gap:7px;padding:6px 10px!important;min-height:34px!important;font-size:13px!important;background:transparent!important;border:0!important;box-shadow:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}
.rchipMain small{opacity:.72;font-size:12px}
.rchipDel{width:26px!important;height:26px!important;min-height:26px!important;padding:0!important;border-radius:50%!important;font-size:15px!important;line-height:1;display:grid;place-content:center;background:rgba(128,136,154,.18)!important;border:0!important;box-shadow:none!important;backdrop-filter:none!important}
.rchipDel:hover{background:rgba(239,68,68,.26)!important;color:#ef4444!important}

/* 4. Freely Draggable & Resizable Floating Camera Bubbles on Video Call / Screen Share */
#calls:not(.mini) #stage.focused .person:not(.major){
 touch-action:none;cursor:grab;user-select:none;
}
#calls:not(.mini) #stage.focused .person:not(.major).freeCam,
#calls.screenMode:not(.mini) #stage.focused .person:not(.major).freeCam{
 position:fixed!important;right:auto!important;bottom:auto!important;margin:0!important;max-height:none!important;
 z-index:45!important;box-shadow:0 14px 38px rgba(0,0,0,.62)!important;
}
#calls:not(.mini) #stage.focused .person.dragging{
 cursor:grabbing!important;transform:scale(1.03);border-color:rgba(255,255,255,.65)!important;
}
.camResz{
 display:none;position:absolute;right:0;bottom:0;width:24px;height:24px;z-index:8;
 cursor:nwse-resize;touch-action:none;
 background:linear-gradient(135deg,transparent 52%,rgba(255,255,255,.72) 52%);
 border-bottom-right-radius:16px;opacity:.75;
}
#calls:not(.mini) #stage.focused .person:not(.major) .camResz{display:block}
#calls.hudHidden:not(.mini) #stage.focused .person:not(.major){opacity:.9!important}

/* 5. Rich Live Chat (Photo/Meme, Tap-to-Reply, Live Typing & Lightbox) */
.mbub{background:var(--bg);border:1px solid var(--line);border-radius:16px;padding:9px 12px;margin:8px 0;text-align:left;transition:transform .16s ease}
.mbub.mine{background:var(--accent-soft);border-color:var(--accent-border)}
.mMeta{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:3px}
.mMeta b{font-size:12.5px;color:var(--ink)}
.mRepBtn{padding:2px 7px!important;min-height:22px!important;font-size:12px!important;border-radius:10px!important;opacity:.7;background:transparent!important;border:0!important;box-shadow:none!important}
.mRepBtn:hover{opacity:1;background:var(--soft)!important}
.mRep{font-size:11.5px;padding:5px 8px;margin-bottom:6px;border-left:2.5px solid var(--accent);border-radius:8px;background:rgba(128,136,154,.12);color:var(--sub);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mRep b{color:var(--ink);margin-right:4px}
.mTxt{display:block;font-size:14px;line-height:1.4;word-break:break-word;color:var(--ink)}
.mImg{display:block;width:100%;max-height:220px;object-fit:cover;border-radius:12px;margin:6px 0 4px;cursor:zoom-in;border:1px solid var(--line)}
#typingNote{font-size:12px;color:var(--accent);font-weight:600;text-align:left;padding:2px 6px 6px;animation:appear .2s ease}
#replyBar{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;margin-bottom:6px;border-radius:12px;background:var(--accent-soft);border-left:3px solid var(--accent);font-size:12.5px;text-align:left}
#replyTxt{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#replyCancel{padding:2px 8px!important;min-height:24px!important;font-size:15px!important;background:transparent!important;border:0!important;box-shadow:none!important}
.iconBtn{padding:10px 12px!important;min-width:44px!important;flex:0 0 auto;font-size:18px!important}
dialog.imgLightbox{padding:10px!important;width:min(92vw,680px)!important;background:rgba(10,12,16,.88)!important;border:1px solid rgba(255,255,255,.16)!important}
#imgModalPic{display:block;width:100%;max-height:80dvh;object-fit:contain;border-radius:16px}
#imgModalClose{position:absolute;top:14px;right:14px;width:36px;height:36px;min-height:36px!important;padding:0!important;border-radius:50%!important;font-size:20px!important;background:rgba(0,0,0,.65)!important;color:#fff!important;z-index:2}


/* === v13 GOOGLE LOGIN & PROFILE PHOTO STYLING === */
.googleBtn{
 width:100%;display:flex!important;align-items:center;justify-content:center;gap:10px;
 padding:13px 16px!important;border-radius:16px!important;font-size:15px!important;font-weight:650!important;
 background:#fff!important;color:#1f1f1f!important;border:1px solid rgba(0,0,0,.14)!important;
 box-shadow:0 2px 8px rgba(0,0,0,.08)!important;margin:8px 0 4px!important;
}
body.dark .googleBtn{
 background:#ffffff!important;color:#14151a!important;border-color:rgba(255,255,255,.22)!important;
 box-shadow:0 4px 14px rgba(0,0,0,.35)!important;
}
.googleBtn:hover:not(:disabled){background:#f7f8fa!important}
.gico{width:20px!important;height:20px!important;stroke:none!important;flex:none}
.authOr{display:flex;align-items:center;gap:10px;margin:14px 0 4px;color:var(--sub);font-size:12px}
.authOr:before,.authOr:after{content:'';flex:1;height:1px;background:var(--line)}
#avatar{overflow:hidden;padding:0}
.avImg{width:100%;height:100%;object-fit:cover;display:block;border-radius:50%}
.bigAvImg{width:74px;height:74px;border-radius:50%;object-fit:cover;display:block;margin:0 auto 8px;border:2px solid var(--line);box-shadow:0 6px 20px rgba(0,0,0,.18)}


/* === v14 CUSTOM DP EVERYWHERE, PRO UPI QR, REFERRALS & OWNER ADMIN === */
.proTag{display:inline-block;margin-left:5px;padding:2px 6px;border-radius:8px;font-size:10px;font-weight:800;letter-spacing:.4px;background:linear-gradient(135deg,#f59e0b,#eab308);color:#111;vertical-align:middle}
.dpWrap{text-align:center;margin-bottom:8px}
.dpBtns{display:flex;justify-content:center;gap:8px;margin-top:8px}
.dpBtns button{padding:7px 13px!important;min-height:34px!important;font-size:12.5px!important;border-radius:16px!important}
.nameRow{display:flex;align-items:center;justify-content:center;gap:6px;margin-top:4px}
.nameRow h2{margin:0;font-size:22px}
.tinyBtn{padding:4px 8px!important;min-height:28px!important;font-size:13px!important;border-radius:10px!important}
.miniAv{width:22px;height:22px;border-radius:50%;object-fit:cover;display:inline-grid;place-content:center;flex:none;font-size:13px;vertical-align:middle}
.chatAv{width:20px;height:20px;border-radius:50%;object-fit:cover;display:inline-grid;place-content:center;flex:none;font-size:12px}
.mSender{display:inline-flex;align-items:center;gap:6px}
.pchip{display:inline-flex!important;align-items:center;gap:6px}
.qUser{display:inline-flex;align-items:center;gap:7px}
.seatAvImg{width:46px;height:46px;border-radius:50%;object-fit:cover;display:block;border:1.5px solid var(--line)}
.sAv{display:grid;place-content:center;min-height:46px}
.callDp{width:clamp(74px,16vw,120px);height:clamp(74px,16vw,120px);border-radius:50%;object-fit:cover;border:2.5px solid rgba(255,255,255,.28);box-shadow:0 8px 28px rgba(0,0,0,.45)}
#stage.focused .person:not(.major) .callDp,#calls.mini #stage .callDp{width:46px;height:46px;border-width:1.5px}
#caller{display:inline-flex;align-items:center;justify-content:center;gap:8px}
.proCard{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 14px;border-radius:18px;margin:10px 0;text-align:left;background:linear-gradient(135deg,rgba(245,158,11,.14),rgba(10,132,255,.12));border:1px solid rgba(245,158,11,.35)}
.proCard.active{background:linear-gradient(135deg,rgba(34,197,94,.16),rgba(10,132,255,.12));border-color:rgba(34,197,94,.4)}
.proCard b{display:block;font-size:14px}
.proCard small{display:block;font-size:11.5px;margin-top:2px}
.proCard button{padding:8px 14px!important;min-height:36px!important;font-size:13px!important;flex:none}
.refBox{margin:10px 0;padding:12px 14px;border-radius:18px;background:var(--soft);border:1px solid var(--line);text-align:left}
.refRow{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:10px}
.refRow code{font-size:14px;font-weight:700;letter-spacing:1.2px;padding:6px 10px;border-radius:10px;background:var(--bg);border:1px solid var(--line)}
.refRow button{padding:7px 12px!important;min-height:34px!important;font-size:12.5px!important}
.adminOpenBtn{width:100%;margin-top:8px;background:linear-gradient(135deg,#f59e0b,#d97706)!important;color:#111!important;font-weight:750!important;border:0!important}
.floatClose{float:right;padding:4px 11px!important;min-height:34px!important;font-size:20px!important}
.proPerks{list-style:none;padding:0;margin:0 0 14px;display:grid;gap:6px;text-align:left;font-size:13.5px}
.planRow{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:14px}
.planBtn{display:flex;flex-direction:column;align-items:flex-start;gap:2px;padding:12px 14px!important;border-radius:18px!important;text-align:left;background:var(--soft)!important;border:1.5px solid var(--line)!important}
.planBtn.active{border-color:var(--accent)!important;background:var(--accent-soft)!important}
.planBtn span{font-size:22px;font-weight:800;margin:2px 0}
.planBtn small{font-size:11px;opacity:.78}
.upiBox{padding:14px;border-radius:20px;background:var(--soft);border:1px solid var(--line);text-align:left}
.upiTop{display:flex;gap:14px;align-items:center;flex-wrap:wrap}
#upiQr{border-radius:14px;background:#fff;padding:4px;border:1px solid var(--line);width:144px;height:144px;flex:none}
.upiMeta{flex:1;min-width:170px;display:flex;flex-direction:column;gap:6px}
.upiMeta b{font-size:14.5px}
.upiMeta small{font-size:12px}
.upiBtns{display:flex;flex-wrap:wrap;gap:6px;margin-top:4px}
.upiPayLink{display:inline-flex;align-items:center;justify-content:center;padding:9px 14px;border-radius:16px;font-size:13px;font-weight:700;text-decoration:none}
.upiBtns button{padding:8px 12px!important;min-height:36px!important;font-size:12.5px!important}
.upiCode{font-size:12px;opacity:.8;word-break:break-all}
.utrForm{margin-top:12px;padding-top:12px;border-top:1px solid var(--line)}
.utrForm label{margin-top:0;font-size:13px;font-weight:600;color:var(--ink)}
.payHist{margin-top:14px;text-align:left}
.payHist h4{margin:0 0 8px;font-size:13.5px}
.payRow{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;border-radius:12px;background:var(--soft);margin-bottom:6px;font-size:12.5px}
.pstat{padding:3px 8px;border-radius:10px;font-size:11px;font-weight:700;text-transform:uppercase}
.pstat.pending{background:rgba(245,158,11,.2);color:#f59e0b}
.pstat.approved{background:rgba(34,197,94,.2);color:#22c55e}
.pstat.rejected{background:rgba(239,68,68,.2);color:#ef4444}
.admStats{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:12px 0}
.admStats div{padding:10px 6px;border-radius:14px;background:var(--soft);border:1px solid var(--line);text-align:center}
.admStats b{display:block;font-size:18px}
.admStats small{font-size:11px}
.admRow{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border-radius:14px;background:var(--soft);border:1px solid var(--line);margin-bottom:8px;text-align:left}
.admRow b{display:block;font-size:13.5px}
.admRow small{display:block;font-size:11.5px;margin-top:2px;word-break:break-all}
.admActs{display:flex;gap:6px;flex:none}
.admActs button{padding:7px 11px!important;min-height:34px!important;font-size:12px!important}
.grantForm{margin-top:14px;padding:12px;border-radius:16px;background:var(--soft);border:1px solid var(--line);text-align:left}
.grantForm h4{margin:0 0 8px;font-size:13.5px}
.grantForm input{margin-top:0}
.hintLink{margin-top:6px;padding:4px 8px!important;min-height:28px!important;font-size:12px!important;background:transparent!important;border:0!important;box-shadow:none!important;color:var(--accent)!important}
.legalFoot{margin-top:42px;text-align:center;font-size:12.5px;color:var(--sub);opacity:.8}
.legalFoot a{color:var(--sub);text-decoration:none;padding:4px 6px}
.legalFoot a:hover{color:var(--ink)}


/* === v15 TURBO 60FPS PERFORMANCE + NATIVE ANDROID PROFILE + FIXED DP + PRO CHECKOUT === */
/* 1. Turbo GPU Optimization: Remove heavy per-button & per-card backdrop-filter (eliminates lag!) */
button,button.card,body.dark button.card,.gcard,.seat,.queueBox,.viewerBox,#queueBox{
 backdrop-filter:none!important;-webkit-backdrop-filter:none!important;
}
button.card{contain:layout style}
.dock,.glass,.sheet,dialog,#calls.screenMode:not(.mini) .callhead,#calls.screenMode:not(.mini) #tools{
 backdrop-filter:blur(18px) saturate(165%)!important;-webkit-backdrop-filter:blur(18px) saturate(165%)!important;
}
body.dark button.card{background:linear-gradient(155deg,#191c27,#12141c)!important;border-color:rgba(255,255,255,.11)!important}
button.card{background:linear-gradient(155deg,#ffffff,#f3f5fa)!important;border-color:rgba(15,23,42,.08)!important}

/* 2. Crisp Circular Profile Pictures Everywhere (Zero Stretch / Zero Oval!) */
#stage .person .face .callDp{
 position:static!important;inset:auto!important;
 width:clamp(76px,15vw,108px)!important;height:clamp(76px,15vw,108px)!important;
 max-width:none!important;max-height:none!important;
 border-radius:50%!important;object-fit:cover!important;background:#1e2230!important;
 border:3px solid rgba(255,255,255,.28)!important;box-shadow:0 10px 28px rgba(0,0,0,.45)!important;
 display:block!important;flex:none!important;
}
#stage.focused .person:not(.major) .face .callDp,#calls.mini #stage .face .callDp{
 width:46px!important;height:46px!important;border-width:2px!important;
}
.proRing{box-shadow:0 0 0 3px #f59e0b,0 8px 24px rgba(245,158,11,.35)!important;border-color:#fde047!important}
.avImg,.miniAv,.chatAv,.seatAvImg{border-radius:50%!important;object-fit:cover!important;flex:none!important}
.avTxt{display:inline-grid;place-content:center;background:var(--soft);border-radius:50%}

/* 3. Home Announcement Banner */
.announceBar{
 display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;
 padding:10px 14px;border-radius:16px;margin-bottom:16px;font-size:13px;font-weight:600;
 background:linear-gradient(135deg,rgba(10,132,255,.14),rgba(245,158,11,.14));
 border:1px solid rgba(10,132,255,.28);color:var(--ink);
}
.annBtn{padding:6px 12px!important;min-height:30px!important;font-size:12px!important;border-radius:99px!important;background:var(--accent)!important;color:#fff!important;border:0!important}

/* 4. Native Android/iOS Full Profile View */
#profileView{max-width:620px;margin:0 auto;display:grid;gap:14px}
.npCard{background:var(--soft);border:1px solid var(--line);border-radius:24px;overflow:hidden;box-shadow:0 8px 24px rgba(0,0,0,.07)}
body.dark .npCard{background:#13161f;border-color:rgba(255,255,255,.09);box-shadow:0 12px 30px rgba(0,0,0,.35)}
.npCover{height:108px;position:relative;display:flex;justify-content:flex-end;align-items:flex-start;padding:12px 14px}
.npProPill{background:rgba(17,18,22,.72);color:#fde047;border:1px solid rgba(253,224,71,.45);padding:5px 11px;border-radius:99px;font-size:11px;font-weight:800;letter-spacing:.4px}
.npFreePill{background:rgba(17,18,22,.48);color:#fff;padding:4px 10px;border-radius:99px;font-size:11px;font-weight:700}
.npHead{display:flex;align-items:flex-end;gap:16px;padding:0 18px 14px;margin-top:-44px;position:relative;flex-wrap:wrap}
.npAvBox{position:relative;flex:none}
.npAvImg{width:92px;height:92px;border-radius:50%;object-fit:cover;display:block;border:4px solid var(--bg);background:#1c2030;box-shadow:0 8px 22px rgba(0,0,0,.22)}
body.dark .npAvImg{border-color:#13161f}
.npAvTxt{display:grid;place-content:center;font-size:40px}
.npHeroAv{width:76px;height:76px;border-radius:50%;margin:0 auto;display:grid;place-content:center;font-size:36px;background:var(--accent-soft);border:1px solid var(--accent-border)}
.npCamBtn{position:absolute;right:-2px;bottom:-2px;width:32px!important;height:32px!important;min-height:32px!important;padding:0!important;border-radius:50%!important;font-size:14px!important;background:var(--accent)!important;color:#fff!important;border:2px solid var(--bg)!important;display:grid;place-content:center}
.npIdentity{flex:1;min-width:170px;padding-top:46px;text-align:left}
.npNameRow{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.npNameRow h2{margin:0;font-size:21px;line-height:1.2}
.npLinkBtn{margin-top:4px;padding:2px 0!important;min-height:22px!important;font-size:12px!important;background:transparent!important;border:0!important;box-shadow:none!important;color:#ef4444!important}
.npStats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;padding:4px 18px 14px}
.npStat{background:var(--bg);border:1px solid var(--line);border-radius:16px;padding:11px 8px;text-align:center}
body.dark .npStat{background:#0c0e14}
.npStat b{display:block;font-size:16px}
.npStat small{display:block;font-size:11.5px;margin-top:2px}
.npXpWrap{padding:0 18px 18px}
.npProBox{padding:16px 18px;border-radius:22px;background:linear-gradient(135deg,rgba(245,158,11,.14),rgba(10,132,255,.14));border:1px solid rgba(245,158,11,.35);text-align:left}
.npProBox.isPro{background:linear-gradient(135deg,rgba(34,197,94,.16),rgba(10,132,255,.12));border-color:rgba(34,197,94,.4)}
.npProTop{display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap}
.npProTop>div:first-child{flex:1;min-width:190px}
.npProTop b{display:block;font-size:15.5px}
.npProTop small{display:block;font-size:12.5px;margin-top:3px;line-height:1.4}
.npProBtns{display:flex;gap:8px;flex-wrap:wrap;flex:none}
.npProBtns button{padding:10px 16px!important;min-height:40px!important;font-size:13.5px!important;width:auto!important;margin:0!important}
.npOfferTag{margin-top:10px;padding:7px 11px;border-radius:12px;background:rgba(245,158,11,.18);color:var(--ink);font-size:12px;font-weight:700}
.trialBtn{background:linear-gradient(135deg,#22c55e,#16a34a)!important;color:#fff!important;border:0!important;font-weight:750!important}
.npRefBar{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-top:12px}
.npRefBar code{font-size:14px;font-weight:800;letter-spacing:1.3px;padding:7px 12px;border-radius:12px;background:var(--bg);border:1px solid var(--line)}
.npRefBar button,.btnWa{padding:8px 13px!important;min-height:36px!important;font-size:13px!important;border-radius:14px!important;text-decoration:none;display:inline-flex;align-items:center;font-weight:650}
.npList{background:var(--soft);border:1px solid var(--line);border-radius:22px;overflow:hidden}
body.dark .npList{background:#13161f;border-color:rgba(255,255,255,.09)}
.npRow{display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;padding:14px 18px!important;border:0!important;border-bottom:1px solid var(--line)!important;border-radius:0!important;background:transparent!important;color:var(--ink)!important;text-decoration:none;font-size:14.5px;font-weight:600;box-shadow:none!important;text-align:left}
.npRow:last-child{border-bottom:0!important}
.npRow i{font-style:normal;opacity:.55;font-size:19px}
.npAdminRow{background:linear-gradient(135deg,rgba(245,158,11,.18),rgba(234,179,8,.08))!important;color:var(--ink)!important}
.npDangerRow{color:#ef4444!important}
.swRow{display:flex;gap:7px;align-items:center}
.swBtn{width:28px!important;height:28px!important;min-height:28px!important;padding:0!important;border-radius:50%!important;font-size:12px!important;color:#fff!important;border:2px solid transparent!important;display:grid;place-content:center}
.swBtn.active{border-color:var(--ink)!important;transform:scale(1.1)}
.btnAdminLink{padding:11px 16px;border-radius:18px;background:linear-gradient(135deg,#f59e0b,#d97706);color:#111;font-weight:750;text-decoration:none;display:inline-flex;align-items:center}

/* 5. Premium Pro Checkout Sheet + Razor-Sharp SVG UPI QR */
dialog#proModal{max-height:92dvh;overflow-y:auto}
.proOfferBar{padding:9px 12px;border-radius:14px;margin-bottom:10px;font-size:12.5px;font-weight:700;text-align:center;background:linear-gradient(135deg,rgba(245,158,11,.22),rgba(10,132,255,.16));border:1px solid rgba(245,158,11,.4)}
.trialBanner{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:12px 14px;border-radius:16px;margin-bottom:12px;background:rgba(34,197,94,.14);border:1px solid rgba(34,197,94,.35);text-align:left}
.trialBanner b{display:block;font-size:14px}
.trialBanner small{display:block;font-size:11.5px}
.perkGrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin-bottom:14px;text-align:left}
.perkGrid span{padding:7px 10px;border-radius:12px;background:var(--soft);border:1px solid var(--line);font-size:12px;font-weight:600}
.planBtn{position:relative;overflow:visible!important}
.offTag{position:absolute;top:-8px;right:8px;font-style:normal;padding:2px 7px;border-radius:99px;font-size:10px;font-weight:800;background:#16a34a;color:#fff}
.priceLine{display:flex;align-items:baseline;gap:6px;margin:2px 0}
.priceLine span{font-size:21px;font-weight:800}
.priceLine s{font-size:12.5px;color:var(--sub);opacity:.8}
.couponRow{display:flex;gap:8px;margin-bottom:12px}
.couponRow input{flex:1;margin:0;text-transform:uppercase}
.couponRow button{flex:none;padding:0 16px!important}
.qrCard{background:#fff;border-radius:16px;padding:8px;border:1px solid var(--line);display:flex;flex-direction:column;align-items:center;gap:4px;flex:none;box-shadow:0 6px 20px rgba(0,0,0,.14)}
.qrSvg{width:162px!important;height:162px!important;stroke:none!important;display:block!important;object-fit:contain;border-radius:8px}
.qrAmt{font-size:11.5px;font-weight:750;color:#111216!important}

/* 6. 4 Live Pro Studio Camera Filters */
#stage.glowCam .person:not(.isShare) video{filter:brightness(1.07) contrast(1.03) saturate(1.12)}
#stage.warmCam .person:not(.isShare) video{filter:sepia(.16) saturate(1.22) contrast(1.04) brightness(1.03)}
#stage.vividCam .person:not(.isShare) video{filter:saturate(1.38) contrast(1.08) brightness(1.03)}
#stage.noirCam .person:not(.isShare) video{filter:grayscale(1) contrast(1.18) brightness(1.04)}


/* === v16 FINAL: SMART LIQUID GLASS, NATIVE MOTION, LIVE THEMES, VIP SOCIAL PRO & FINTECH UPI === */
/* 1. Sticky Glass App Bar & Real Native Chrome */
header{
 position:sticky!important;top:0;z-index:22;
 background:color-mix(in srgb,var(--bg) 78%,transparent)!important;
 backdrop-filter:blur(18px) saturate(175%)!important;-webkit-backdrop-filter:blur(18px) saturate(175%)!important;
 border-bottom:1px solid transparent!important;transition:border-color .22s ease,box-shadow .22s ease;
}
body.scrolled header{border-bottom-color:var(--line)!important;box-shadow:0 4px 20px rgba(0,0,0,.06)}
body.dark.scrolled header{box-shadow:0 6px 24px rgba(0,0,0,.35)}
.inside header{position:static!important;backdrop-filter:none!important}

/* 2. Smart Liquid Glass Surfaces (Glassy Look + 60 FPS GPU-Safe) */
.glassCard{
 background:linear-gradient(155deg,rgba(255,255,255,.86),rgba(255,255,255,.68))!important;
 border:1px solid rgba(255,255,255,.8)!important;
 box-shadow:inset 0 1px 0 rgba(255,255,255,.95),0 10px 28px rgba(15,23,42,.08)!important;
}
body.dark .glassCard{
 background:linear-gradient(155deg,rgba(28,31,44,.86),rgba(17,19,28,.82))!important;
 border:1px solid rgba(255,255,255,.13)!important;
 box-shadow:inset 0 1px 0 rgba(255,255,255,.15),0 14px 32px rgba(0,0,0,.42)!important;
}
button.card{
 background:linear-gradient(155deg,rgba(255,255,255,.9),rgba(244,246,252,.78))!important;
 border:1px solid rgba(255,255,255,.85)!important;
 box-shadow:inset 0 1px 0 rgba(255,255,255,.95),0 8px 22px rgba(15,23,42,.07)!important;
}
body.dark button.card{
 background:linear-gradient(155deg,rgba(30,33,46,.88),rgba(18,20,30,.85))!important;
 border:1px solid rgba(255,255,255,.12)!important;
 box-shadow:inset 0 1px 0 rgba(255,255,255,.14),0 12px 26px rgba(0,0,0,.38)!important;
}

/* 3. Liquid Glass Bottom Dock with Smooth Sliding Pill + Directional Tab Transitions */
.dock{position:fixed!important;overflow:hidden}
.dockPill{
 position:absolute;top:6px;bottom:6px;left:6px;width:72px;border-radius:40px;z-index:0;
 background:#14151a;box-shadow:0 4px 14px rgba(0,0,0,.22),inset 0 1px 0 rgba(255,255,255,.22);
 transition:transform .34s cubic-bezier(.22,1.15,.36,1),width .28s ease;pointer-events:none;
}
body.dark .dockPill{background:linear-gradient(135deg,#0A84FF,#2563eb);box-shadow:0 4px 16px rgba(10,132,255,.35),inset 0 1px 0 rgba(255,255,255,.28)}
.dock button{position:relative;z-index:1;transition:color .22s ease,transform .18s ease!important}
.dock button.active,body.dark .dock button.active{background:transparent!important;box-shadow:none!important;color:#fff!important}
@keyframes tabSlideR{from{opacity:0;transform:translateX(22px) scale(.985)}to{opacity:1;transform:none}}
@keyframes tabSlideL{from{opacity:0;transform:translateX(-22px) scale(.985)}to{opacity:1;transform:none}}
.tabInR{animation:tabSlideR .28s cubic-bezier(.22,1.08,.36,1) both}
.tabInL{animation:tabSlideL .28s cubic-bezier(.22,1.08,.36,1) both}

/* 4. 5 Unique Live Animated Profile Themes (GPU-Accelerated) */
.liveTheme{position:relative;overflow:hidden;isolation:isolate}
.liveTheme:before,.liveTheme:after{content:'';position:absolute;pointer-events:none;z-index:-1}
@keyframes auroraFlow{0%,100%{transform:translate(-8%,-6%) scale(1)}50%{transform:translate(10%,8%) scale(1.14)}}
.th-aurora{background:linear-gradient(135deg,#0c1b3a,#133b6e 52%,#0f766e)}
.th-aurora:before{inset:-40%;background:radial-gradient(circle at 28% 35%,rgba(56,189,248,.65),transparent 46%),radial-gradient(circle at 75% 65%,rgba(52,211,153,.55),transparent 48%);animation:auroraFlow 9s ease-in-out infinite}
@keyframes starDrift{from{transform:translateY(0)}to{transform:translateY(-18px)}}
.th-stars{background:radial-gradient(ellipse at 70% 20%,#1e1b4b,#090a14 75%)}
.th-stars:before{inset:-20px 0 0 0;background-image:radial-gradient(1.5px 1.5px at 14% 25%,#fff,transparent),radial-gradient(1.5px 1.5px at 38% 68%,#c7d2fe,transparent),radial-gradient(2px 2px at 62% 32%,#fff,transparent),radial-gradient(1.5px 1.5px at 84% 58%,#fde68a,transparent),radial-gradient(1.2px 1.2px at 24% 82%,#fff,transparent),radial-gradient(1.8px 1.8px at 76% 18%,#93c5fd,transparent),radial-gradient(1.2px 1.2px at 50% 50%,#fff,transparent);animation:starDrift 7s ease-in-out infinite alternate}
@keyframes sheenSlide{0%{transform:translateX(-110%) skewX(-22deg)}100%{transform:translateX(210%) skewX(-22deg)}}
.th-obsidian{background:linear-gradient(135deg,#181920,#2a2d3a 55%,#111218)}
.th-obsidian:before{top:0;bottom:0;width:45%;background:linear-gradient(90deg,transparent,rgba(255,255,255,.16),transparent);animation:sheenSlide 5.5s ease-in-out infinite}
@keyframes orbFloat{0%,100%{transform:translate(0,0)}50%{transform:translate(16px,-12px)}}
.th-sunset{background:linear-gradient(135deg,#3b1533,#9f1239 55%,#d97706)}
.th-sunset:before{inset:-30%;background:radial-gradient(circle at 25% 40%,rgba(253,186,116,.65),transparent 42%),radial-gradient(circle at 78% 70%,rgba(251,113,133,.55),transparent 45%);animation:orbFloat 8s ease-in-out infinite}
.th-gold{background:linear-gradient(135deg,#2a1d06,#784c0c 48%,#b45309 82%,#451a03)}
.th-gold:before{top:0;bottom:0;width:42%;background:linear-gradient(90deg,transparent,rgba(253,224,71,.38),transparent);animation:sheenSlide 4.2s ease-in-out infinite}

/* 5. 4 Animated Avatar Frames + Pro Shimmer Name */
@keyframes ringPulse{0%,100%{box-shadow:0 0 0 2.5px #f59e0b,0 0 12px rgba(245,158,11,.45)}50%{box-shadow:0 0 0 3px #fde047,0 0 18px rgba(253,224,71,.65)}}
@keyframes emberPulse{0%,100%{box-shadow:0 0 0 2.5px #f43f5e,0 0 12px rgba(244,63,94,.45)}50%{box-shadow:0 0 0 3px #fb923c,0 0 18px rgba(251,146,60,.65)}}
.fr-gold{border:2.5px solid #fde047!important;animation:ringPulse 2.8s ease-in-out infinite}
.fr-aurora{border:2.5px solid #38bdf8!important;box-shadow:0 0 0 2px rgba(52,211,153,.55),0 0 14px rgba(56,189,248,.45)!important}
.fr-orbit{border:2.5px dashed #a78bfa!important;box-shadow:0 0 0 2px rgba(56,189,248,.45),0 0 14px rgba(167,139,250,.45)!important}
.fr-ember{border:2.5px solid #fb7185!important;animation:emberPulse 2.6s ease-in-out infinite}
@keyframes goldText{0%{background-position:0% 50%}100%{background-position:200% 50%}}
.proName{background:linear-gradient(90deg,#f59e0b,#fde047,#f59e0b,#d97706);background-size:200% auto;-webkit-background-clip:text;background-clip:text;color:transparent!important;font-weight:800;animation:goldText 4.5s linear infinite}

/* 6. Native Profile Customizer UI */
.npPrevBtn{position:absolute;left:12px;top:12px;padding:5px 11px!important;min-height:28px!important;font-size:11.5px!important;border-radius:99px!important;background:rgba(15,17,24,.56)!important;color:#fff!important;border:1px solid rgba(255,255,255,.22)!important;box-shadow:none!important}
.npVibeChip{display:inline-block;margin-top:4px;padding:3px 10px;border-radius:99px;font-size:11.5px;font-weight:700;background:var(--accent-soft);border:1px solid var(--accent-border);color:var(--ink)}
.npBioLine{margin:6px 0 4px!important;font-size:13.5px;color:var(--ink);cursor:pointer;line-height:1.4}
.npBioLine span{font-size:11px;opacity:.65}
.npSubRow{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.custHead{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:9px;font-size:14px}
.thGrid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px}
@media(max-width:520px){.thGrid{grid-template-columns:repeat(3,minmax(0,1fr))}}
.thPick{display:flex;flex-direction:column;align-items:center;gap:5px;padding:6px!important;border-radius:16px!important;background:var(--bg)!important;border:1.5px solid var(--line)!important;box-shadow:none!important}
.thPick.active{border-color:var(--accent)!important;background:var(--accent-soft)!important}
.thMini{width:100%;height:38px;border-radius:11px;display:grid;place-content:center;color:#fff;font-size:12px}
.thMini i{font-style:normal;background:rgba(0,0,0,.45);border-radius:99px;padding:2px 6px}
.thPick small{font-size:11px;font-weight:650;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
.frRow,.vbRow{display:flex;flex-wrap:wrap;gap:7px}
.frPick,.vbPick{display:inline-flex;align-items:center;gap:6px;padding:7px 12px!important;min-height:34px!important;font-size:12.5px!important;border-radius:99px!important;background:var(--bg)!important;border:1.5px solid var(--line)!important;box-shadow:none!important}
.frPick.active,.vbPick.active{border-color:var(--accent)!important;background:var(--accent-soft)!important}
.frDot{width:14px;height:14px;border-radius:50%;background:#1e2230;display:inline-block}
.vibeMini{font-style:normal;font-size:10.5px;padding:2px 7px;border-radius:99px;background:rgba(245,158,11,.16);color:var(--ink);font-weight:650;margin-left:3px}

/* 7. Tap-to-View Mini Profile Card Modal */
dialog.miniProfModal{padding:0!important;width:min(360px,92%)!important;overflow:hidden;border-radius:26px!important}
.mpClose{position:absolute;top:10px;right:10px;z-index:4;width:32px!important;height:32px!important;min-height:32px!important;padding:0!important;border-radius:50%!important;background:rgba(0,0,0,.52)!important;color:#fff!important;border:1px solid rgba(255,255,255,.2)!important;font-size:18px!important}
.mpCover{height:98px;display:flex;align-items:flex-start;padding:12px 14px}
.mpBody{padding:0 20px 22px;text-align:center;margin-top:-42px;position:relative}
.mpAv{width:84px;height:84px;border-radius:50%;object-fit:cover;display:block;margin:0 auto 10px;border:3.5px solid var(--bg);background:#1b2030;box-shadow:0 8px 24px rgba(0,0,0,.28)}
.mpAvTxt{display:grid;place-content:center;font-size:36px}
.mpName{margin:0;font-size:20px}
.mpVibe{display:inline-block;margin-top:6px;padding:3px 11px;border-radius:99px;font-size:12px;font-weight:700;background:var(--accent-soft);border:1px solid var(--accent-border)}
.mpBio{margin:8px 0 14px!important;font-size:13.5px;color:var(--sub)}
.mpStats{display:flex;justify-content:center;gap:8px;flex-wrap:wrap}
.mpStats span{padding:6px 11px;border-radius:12px;background:var(--soft);border:1px solid var(--line);font-size:12.5px;font-weight:700}
.pchip,.mSender,.seat.occupied,.vchip{cursor:pointer}

/* 8. VIP Grand Entry Banner, Mega Reactions, VIP Soundboard, Room Ambience & Ambilight */
.vipEntry{
 position:fixed;top:calc(16px + env(safe-area-inset-top));left:50%;transform:translateX(-50%);z-index:88;
 display:flex;align-items:center;gap:10px;padding:10px 18px 10px 12px;border-radius:99px;
 background:linear-gradient(135deg,rgba(24,20,10,.88),rgba(58,41,10,.88))!important;
 border:1.5px solid rgba(253,224,71,.6)!important;color:#fff!important;
 box-shadow:0 14px 36px rgba(0,0,0,.45)!important;animation:appear .32s cubic-bezier(.22,1.15,.36,1) both;
 transition:opacity .35s ease,transform .35s ease;max-width:92vw;
}
.vipEntry.out{opacity:0;transform:translate(-50%,-18px)}
.vipEntry b{display:block;font-size:13.5px;color:#fde047}
.vipEntry small{display:block;font-size:11.5px;color:rgba(255,255,255,.82)}
.reactSep{width:1px;height:26px;background:var(--line);margin:0 2px}
.vipReactBtn{background:linear-gradient(135deg,rgba(245,158,11,.18),rgba(234,179,8,.1))!important;border-color:rgba(245,158,11,.42)!important}
.vipPop{background:linear-gradient(135deg,#2a1d06,#784c0c)!important;border:1.5px solid #fde047!important;color:#fde047!important;font-weight:750!important}
.megaBurst{position:fixed;inset:0;pointer-events:none;z-index:96;overflow:hidden}
@keyframes megaRise{0%{transform:translateY(105vh) scale(.7) rotate(0deg);opacity:0}15%{opacity:1}85%{opacity:1}100%{transform:translateY(-15vh) scale(1.25) rotate(28deg);opacity:0}}
.megaBurst span{position:absolute;top:0;will-change:transform,opacity;animation:megaRise 2.1s cubic-bezier(.2,.8,.3,1) both}
.sbWrap{display:flex;flex-wrap:wrap;justify-content:center;gap:6px;margin:8px 0}
.sbVipHead{margin-top:16px;font-size:12.5px;font-weight:800;letter-spacing:.5px;color:#f59e0b;text-transform:uppercase}
.vipSbBtn{background:linear-gradient(135deg,rgba(245,158,11,.16),rgba(10,132,255,.12))!important;border-color:rgba(245,158,11,.38)!important}
body.inside[data-amb="cinema"]{background:radial-gradient(ellipse at 50% 0,rgba(220,38,38,.2),transparent 58%),#07070c!important}
body.inside[data-amb="aurora"]{background:radial-gradient(ellipse at 25% 0,rgba(56,189,248,.22),transparent 52%),radial-gradient(ellipse at 80% 100%,rgba(52,211,153,.18),transparent 50%),var(--bg)!important}
body.inside[data-amb="sunset"]{background:radial-gradient(ellipse at 50% 0,rgba(249,115,22,.22),transparent 56%),radial-gradient(ellipse at 80% 100%,rgba(244,63,94,.18),transparent 55%),var(--bg)!important}
body.inside[data-amb="obsidian"]{background:radial-gradient(ellipse at 50% 0,rgba(148,163,184,.16),transparent 55%),#06070a!important}
@keyframes ambiGlow{0%,100%{box-shadow:0 0 42px rgba(56,189,248,.38),0 0 84px rgba(168,85,247,.22)}50%{box-shadow:0 0 54px rgba(244,63,94,.36),0 0 92px rgba(245,158,11,.24)}}
#playerBox.ambilight{animation:ambiGlow 6s ease-in-out infinite;border:1px solid rgba(255,255,255,.22)}

/* 9. Premium Fintech Pro Payment Sheet */
.payHero{border-radius:20px;padding:18px 16px;margin-bottom:12px;color:#fff;text-align:left}
.payHeroTop{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px}
.payBadge{padding:3px 9px;border-radius:99px;font-size:10.5px;font-weight:800;letter-spacing:.6px;background:rgba(0,0,0,.45);color:#fde047;border:1px solid rgba(253,224,71,.4)}
.payOfferPill{padding:3px 9px;border-radius:99px;font-size:11px;font-weight:700;background:rgba(255,255,255,.18);color:#fff}
.payHero h2{margin:0 0 4px;font-size:21px;color:#fff}
.payHero p{margin:0;font-size:12.5px;color:rgba(255,255,255,.86);line-height:1.4}
.trialCard{
 width:100%;display:flex;align-items:center;justify-content:space-between;gap:12px;text-align:left;
 padding:12px 14px!important;border-radius:18px!important;margin-bottom:12px;
 background:linear-gradient(135deg,rgba(34,197,94,.16),rgba(245,158,11,.14))!important;
 border:1.5px solid rgba(34,197,94,.42)!important;box-shadow:none!important;
}
.trialCard.active{border-color:#22c55e!important;box-shadow:0 0 0 2px rgba(34,197,94,.25)!important}
.trialCard b{display:block;font-size:14px;color:var(--ink)}
.trialCard small{display:block;font-size:11.5px;margin-top:2px}
.trialPricePill{flex:none;padding:6px 12px;border-radius:99px;font-size:12px;font-weight:800;background:#16a34a;color:#fff}
.payCard{padding:14px;border-radius:20px;background:var(--soft);border:1px solid var(--line);text-align:left}
.paySteps{display:flex;align-items:center;justify-content:center;gap:8px;margin-bottom:12px;padding-bottom:10px;border-bottom:1px solid var(--line);font-size:12px;font-weight:650;color:var(--sub)}
.paySteps span{display:inline-flex;align-items:center;gap:5px}
.paySteps b{width:19px;height:19px;border-radius:50%;display:inline-grid;place-content:center;font-size:11px;background:var(--line);color:var(--ink)}
.paySteps .stOn{color:var(--ink)}
.paySteps .stOn b{background:var(--accent);color:#fff}
.paySteps i{font-style:normal;opacity:.45}
.upiApps{display:flex;flex-wrap:wrap;gap:5px;margin:2px 0 4px}
.upiApps span{padding:3px 8px;border-radius:8px;font-size:11px;font-weight:700;background:var(--bg);border:1px solid var(--line);color:var(--ink)}
.trustNote{display:block;font-size:11.5px;opacity:.8;margin-top:2px}
.paySubBtn{width:100%;margin-top:10px;padding:13px 16px!important;font-size:14.5px!important;border-radius:16px!important}

</style>
<header><nav><div class=brand><svg viewBox="0 0 40 40"><path d="M3 34V19a17 17 0 0134 0v15q0 6-6 2l-5-4-6 5-6-5-5 4q-6 4-6-2"/><g fill="var(--bg)"><rect x="12" y="15" width="5" height="9" rx="2.5"/><rect x="23" y="15" width="5" height="9" rx="2.5"/></g></svg><span id=navTitle>SquadRoom</span></div><button id=install hidden>Install</button><button id=theme><svg viewBox="0 0 24 24"><path d="M20 15A9 9 0 019 4a9 9 0 1 0 11 11Z"/></svg></button><button id=profile><b id=avatar></b><span id=nick></span><small id=xpPill></small></button></nav></header>
<main id=home><div id=homeMainWrap><div id=announceBar class=announceBar hidden></div><div class=hero id=hero><div class=cover><canvas id=art width=440 height=160></canvas><div class=badge>✦ &nbsp; SquadRoom Originals</div></div><div class=intro><div class=tag>PRIVATE HANGOUT</div><h1>Bring your <br>squad together.</h1><p>Watch, play and chat in your own room.</p><div class=row><button id=create class=primary><svg viewBox="0 0 24 24"><path d="M12 4v16M4 12h16"/></svg>Create room</button><button id=join><svg viewBox="0 0 24 24"><path d="M14 3h6v18h-6M3 12h12m-5-5 5 5-5 5"/></svg>Join room</button></div></div></div>
<div id=recentWrap hidden><div class="row section" style="margin-top:22px;margin-bottom:10px"><h3>⚡ Recent rooms</h3><button type=button id=clearRecent class=clearBtn>Clear</button></div><div id=recentList class="row wrap"></div></div><div id=exploreHead class="row section"><h2 id=heading>Explore activities</h2><small>Choose one to start a room</small></div><div id=cards></div></div>
<section id=groupsView hidden>
<div class="row section"><h2>Live Random Groups</h2><button id=refreshGroups>↻ Refresh</button></div>
<div class="row wrap" style="margin-bottom:16px"><button id=joinRandomGroup class=primary>🎲 Join Random Group</button><button id=createPubGroup>+ Create Public Group</button></div>
<div id=groupsList></div>
</section><section id=profileView hidden></section></main>
<div class="dock glass"><div id=dockPill class=dockPill></div>
<button class=active><svg viewBox="0 0 24 24"><path d="M3 10l9-8 9 8v11h-6v-7H9v7H3z"/></svg>Home</button>
<button><svg viewBox="0 0 24 24"><rect x="2" y="4" width="20" height="16" rx="4"/><path d="M10 9l5 3-5 3z"/></svg>Party</button>
<button><svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5"/><path d="M2 20a7 7 0 0114 0"/><circle cx="17.5" cy="9.5" r="2.5"/><path d="M16 20a5 5 0 016-4"/></svg>Groups</button>
<button><svg viewBox="0 0 24 24"><path d="M7 6h10q4 0 5 12-1 4-6-2H8q-5 6-6 2Q3 6 7 6Z"/><path d="M6 11h4m-2-2v4m7-1h.2m2-2h.2"/></svg>Arcade</button>
<button><svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 7 0 0116 0"/></svg>Profile</button>
</div>
<dialog id=auth><button id=authClose aria-label="Close">×</button><div id=authContent></div></dialog>
<dialog id=notice><h2>Use backup?</h2><p>Both people must enable it. Encrypted audio and low-resolution snapshots pass through temporary server storage. Expect a short delay.</p><button id=allowBackup class=primary>Enable backup</button> <button id=denyBackup>Cancel</button></dialog><dialog id=modal><button id=close aria-label=Close>×</button><h2 id=title></h2><form id=form><label>Display name<input id=name maxlength=20 required></label><label id=codefield>Room code<input id=code maxlength=8 placeholder="4–8 characters"></label><div id=customCodeField hidden><label>Custom room code <span class=proTag>PRO</span><input id=customCode maxlength=8 placeholder="Optional · e.g. MOVIE99"></label><button type=button id=customCodeHint class=hintLink>⚡ Unlock custom room codes with Pro →</button></div><div id=err></div><button id=action class=primary></button></form></dialog>
<dialog id=proModal class=bsheet><div class=grabber></div><button id=proClose class=floatClose aria-label=Close>×</button><div id=proContent></div></dialog>
<dialog id=modeSheet class=bsheet><div class=grabber></div><div class="row sheetHead"><h2>Choose Activity</h2><button id=sheetClose aria-label=Close>×</button></div><div id=sheetGrid></div></dialog>
<dialog id=pollModal class=bsheet><div class=grabber></div><div class="row sheetHead"><h2>📊 Create Live Poll</h2><button id=pollClose aria-label=Close>×</button></div><form id=pollForm><label>Question<input name=q maxlength=100 placeholder="e.g. Which movie should we watch next?" required></label><label>Option 1<input name=o1 maxlength=50 placeholder="Option 1" required></label><label>Option 2<input name=o2 maxlength=50 placeholder="Option 2" required></label><label>Option 3 (Optional)<input name=o3 maxlength=50 placeholder="Option 3"></label><label>Option 4 (Optional)<input name=o4 maxlength=50 placeholder="Option 4"></label><button class=primary type=submit style="width:100%;margin-top:14px">Launch Poll</button></form></dialog>
<dialog id=imgModal class=imgLightbox><button id=imgModalClose aria-label=Close>×</button><img id=imgModalPic alt="Shared photo"></dialog>
<dialog id=miniProf class=miniProfModal><button id=miniProfClose class=mpClose aria-label=Close>×</button><div id=miniProfBody></div></dialog>
<main id=live hidden><div class="row wrap"><h2 id=roomid></h2><button id=nativeShare>Share</button><button id=copy class=primary>Copy invite</button><button id=lock>Lock</button><button id=ambBtn hidden>🎨 Ambience</button><small id=status>Connecting…</small><button id=leave>Leave</button></div><div class="row wrap" id=people></div>
<div class=layout><section class=panel><div class="row wrap activityBar"><select id=choose aria-label=Activity hidden></select><div id=modeStrip class=modeStrip></div><button id=pollBtn class=glassBtn>📊 Poll</button><button id=reset class=glassBtn>↺ Restart</button></div><div id=pollBox class=glass hidden></div><div class=callbar><button id=call class=primary>Video call</button><button id=voice>Voice call</button><small id=callNote></small></div>
<div id=activity></div><div id=reactions></div></section>
<section class="panel sheet" id=drawer hidden><div class=grabber></div><button id=hideChat aria-label="Close chat">×</button><h2>Room chat</h2><div id=msgs></div><div id=typingNote hidden></div><div id=replyBar hidden><span id=replyTxt></span><button type=button id=replyCancel aria-label="Cancel reply">×</button></div><div id=chatQuick class=chatQuick></div><form id=chat class=row><button type=button id=chatPhotoBtn class=iconBtn title="Share photo" aria-label="Share photo">📷</button><input id=chatPhotoInput type=file accept="image/*" style="position:fixed;top:-9999px;opacity:0"><input id=msg placeholder="Message or meme…" maxlength=450 autocomplete=off><button class=primary>Send</button></form></section></div></main><div id=incoming class=glass hidden><strong id=caller></strong><small>Everyone in this room can join</small><div><button id=accept class=primary>Video</button> <button id=acceptVoice>Voice</button> <button id=decline>Dismiss</button></div></div>
<section id=calls hidden>
<div class=callhead><button id=minimize aria-label="Minimize call">↙</button><button id=pipSize class=pipOnly aria-label="Resize PiP">⤢</button><button id=pipMute class=pipOnly aria-label="Mute">🎙️</button><button id=sysPip aria-label="Background PiP" title="Float in background">⧉</button><button id=rotScreen hidden title="Landscape Cinema">↻ Rotate</button><button id=fillScreen hidden title="Fit or Fill">⤢ Fill</button><button id=hideCamsBtn hidden title="Hide camera overlay">🙈 Hide Cam</button><div><strong id=state></strong><small id=timer></small></div><button id=backup hidden>Use backup</button><button id=retry hidden>Retry</button></div><div id=pipResize class=pipOnly title="Drag to resize"></div>
<div id=stage></div>
<button id=unblock hidden>Tap for sound</button><button id=cancel>Cancel</button>
<div id=moreTools class=glass hidden><div id=callReacts class=callReacts></div><button id=share><span>Share</span></button><button id=flip>Flip camera</button><button id=glowBtn>✨ Filters</button><button id=vfxBtn>🎙️ Voice FX</button><button id=data>Data saver</button><button id=fit>Fit video</button></div>
<div class=glass id=tools>
<button id=mute><svg viewBox="0 0 24 24"><rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4"/></svg><span>Mute</span></button>
<button id=camera><svg viewBox="0 0 24 24"><rect x="2" y="5" width="14" height="14" rx="3"/><path d="M16 10l6-4v12l-6-4"/></svg><span>Video off</span></button>
<button id=more><svg viewBox="0 0 24 24"><path d="M5 12h.1m6.9 0h.1m6.9 0h.1" stroke-width="4"/></svg><span>More</span></button>
<button id=hang><svg viewBox="0 0 24 24"><path fill="currentColor" d="M2 13q10-10 20 0l-2 4-5-2v-3H9v3l-5 2Z"/></svg><span>End</span></button>
</div></section>
<button class=glass id=chatBtn aria-label="Chat"><svg viewBox="0 0 24 24"><path d="M21 11a9 9 0 0 1-12 9l-6 1 1-6a9 9 0 1 1 17-4Z"/><path d="M8 10h8m-8 4h5"/></svg><i id=dot hidden></i></button><div hidden id=toast></div>
<script>(${client.toString()})(${JSON.stringify(modes)},${JSON.stringify(questions)})</script></html>`
