import {createServer} from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import {randomBytes,scrypt,timingSafeEqual} from 'node:crypto'
import {promisify} from 'node:util'
import {readFileSync} from 'node:fs'
import {env} from './env.mjs'
import {libraryAPI} from './stream.mjs'
const port=Number(env.PORT||8787), origin=env.ORIGIN||'http://127.0.0.1:'+port
const music=libraryAPI(env,origin)
const db=new DatabaseSync(new URL('harmony.db',import.meta.url))
db.exec(`CREATE TABLE IF NOT EXISTS users(name TEXT PRIMARY KEY,salt TEXT,key BLOB,data TEXT);
CREATE TABLE IF NOT EXISTS lists(id TEXT PRIMARY KEY,owner TEXT,data TEXT);`)
const sql=q=>db.prepare(q), token=()=>randomBytes(24).toString('hex')
const sessions=new Map(),rooms=new Map(),pending=new Map()
const check=(ok,msg='Permission denied')=>{if(!ok)throw Error(msg)}
const providers={
 spotify:['https://accounts.spotify.com/authorize','https://accounts.spotify.com/api/token','playlist-read-private playlist-read-collaborative'],
 youtube:['https://accounts.google.com/o/oauth2/v2/auth','https://oauth2.googleapis.com/token','https://www.googleapis.com/auth/youtube.readonly'],
 google:['https://accounts.google.com/o/oauth2/v2/auth','https://oauth2.googleapis.com/token','openid email profile']
}
function config(p){
 const k=p==='spotify'?'SPOTIFY':'GOOGLE'
 return {client_id:env[k+'_CLIENT_ID'],client_secret:env[k+'_CLIENT_SECRET'],redirect_uri:origin+'/callback/'+p}
}
async function remote(url,opts){
 const r=await fetch(url,{...opts,signal:AbortSignal.timeout(15000)})
 check(r.ok,'Provider request failed ('+r.status+')')
 return r.json()
}
export const server=createServer(async(req,res)=>{
 const send=v=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(v))}
 const redirect=url=>{res.writeHead(302,{Location:url});res.end()}
 const sid=req.headers.cookie?.match(/(?:^|; )h=([a-f0-9]+)/)?.[1]
 let session=sessions.get(sid),user=session?.user
 function login(name){
 const id=token()
 sessions.set(id,{user:name,expires:Date.now()+86400000})
 res.setHeader('Set-Cookie','h='+id+'; HttpOnly; Path=/; SameSite=Lax; Max-Age=86400'+(origin.startsWith('https')?'; Secure':''))
 }
 try{
 res.setHeader('Cache-Control','no-store')
 const {pathname:path,searchParams:q}=new URL(req.url,origin)
 if(path.startsWith('/music/')){
  try{await music(req,res,new URL(req.url,origin))}
  catch{if(!res.headersSent){res.statusCode=503;res.end()}else res.destroy()}
  return
 }
 if(['/','/app.js','/rooms.js','/style.css'].includes(path)){
 res.setHeader('Content-Type',path==='/'?'text/html; charset=utf-8':path.endsWith('js')?'text/javascript':'text/css')
 return res.end(readFileSync(new URL('.'+(path==='/'?'/index.html':path),import.meta.url)))
 }
 if(path.startsWith('/callback/')){
 const p=path.split('/')[2],state=q.get('state'),a=pending.get(state)
 pending.delete(state)
 check(a&&a.p===p&&a.sid===sid&&a.until>Date.now())
 const {access_token}=await remote(providers[p][1],{method:'POST',body:new URLSearchParams({...config(p),code:q.get('code'),grant_type:'authorization_code'})})
 if(p==='google'){
 const info=await remote('https://openidconnect.googleapis.com/v1/userinfo',{headers:{Authorization:'Bearer '+access_token}})
 check(info.email_verified)
 sql("INSERT OR IGNORE INTO users VALUES(?,NULL,NULL,'{}')").run(info.email)
 login(info.email)
 }else{check(user);session[p]=access_token}
 return redirect('/#Settings')
 }
 check(path==='/api'&&req.method==='POST'&&req.headers['content-type']==='application/json'&&req.headers.host===new URL(origin).host&&(!req.headers.origin||req.headers.origin===origin))
 let raw=''
 req.setEncoding('utf8')
 for await(const chunk of req){raw+=chunk;check(raw.length<2000000,'Request too large')}
 const b=JSON.parse(raw),{op,name,password,p,id}=b
 if(op==='connect'){
 check(Object.hasOwn(providers,p)&&(user||p==='google'),'Sign in first')
 const {client_id,client_secret,redirect_uri}=config(p)
 check(client_id&&client_secret,'Set provider credentials in .env and restart')
 const state=token()
 pending.set(state,{p,sid,until:Date.now()+300000})
 return send(providers[p][0]+'?'+new URLSearchParams({state,client_id,redirect_uri,response_type:'code',scope:providers[p][2]}))
 }
 if(op==='logout'){sessions.delete(sid);return send(true)}
 if(['register','login'].includes(op)){
 check(/^[\w-]{3,28}$/.test(name)&&password.length>=8,'Use 3–28 letters, digits, underscores or hyphens and an 8+ character password')
 const row=sql('SELECT * FROM users WHERE name=?').get(name),salt=row?.salt||token()
 const key=await promisify(scrypt)(password,salt,64)
 if(op==='register'){
 check(!row,'Name taken')
 sql("INSERT INTO users VALUES(?,?,?,'{}')").run(name,salt,key)
 }else check(row?.key&&timingSafeEqual(key,row.key),'Invalid login')
 login(name);return send(true)
 }
 const lists=()=>sql('SELECT * FROM lists').all().map(x=>({...JSON.parse(x.data),id:x.id,owner:x.owner})).filter(x=>x.owner===user||x.public)
 if(op==='state')return send({user,data:user?JSON.parse(sql('SELECT data FROM users WHERE name=?').get(user).data):{},lists:lists(),rooms:[...rooms.values()].filter(r=>r.public).map(r=>r.code),connected:['spotify','youtube'].filter(k=>session?.[k])})
 check(user,'Sign in first')
 if(op==='save'){sql('UPDATE users SET data=? WHERE name=?').run(JSON.stringify(b.data),user);return send(true)}
 if(op==='list'){
 const old=lists().find(x=>x.id===id)
 check(!id||old&&(old.owner===user||old.collab))
 const data=old&&old.owner!==user?{...old,tracks:b.data.tracks}:b.data
 check(data.title&&Array.isArray(data.tracks))
 const key=id||token()
 sql('INSERT OR REPLACE INTO lists VALUES(?,?,?)').run(key,old?.owner||user,JSON.stringify(data))
 return send(key)
 }
 if(op==='import'){
 check(['spotify','youtube'].includes(p)&&session[p],'Connect first')
 const sp=p==='spotify'
 check(!id||/^[\w-]+$/.test(id))
 const base=sp?'https://api.spotify.com/v1/':'https://www.googleapis.com/youtube/v3/'
 const endpoint=sp?(id?'playlists/'+id+'/items?limit=50':'me/playlists?limit=50'):(id?'playlistItems?playlistId='+id:'playlists?mine=true')+'&part=snippet&maxResults=50'
 let out=[],page=''
 do{
 const result=await remote(base+endpoint+page,{headers:{Authorization:'Bearer '+session[p]}})
 for(const item of result.items){
 const x=sp?(id?item.item||item.track:item):item.snippet
 if(!x)continue
 out.push({id:sp?x.id:id?x.resourceId.videoId:item.id,title:x.name||x.title,artist:sp?x.artists?.map(a=>a.name).join(', '):x.videoOwnerChannelTitle,cover:sp?(x.album||x).images?.[0]?.url:x.thumbnails?.medium?.url,p})
 }
 page=sp&&result.next?'&offset='+new URL(result.next).searchParams.get('offset'):result.nextPageToken?'&pageToken='+encodeURIComponent(result.nextPageToken):''
 }while(page&&out.length<1000)
 return send(out)
 }
 let r=rooms.get(b.code)
 if(op==='create'){
 const code=token().slice(0,10)
 r={code,host:user,public:b.public,queue:[],chat:[],members:{},at:0,time:Date.now()}
 rooms.set(code,r)
 }
 check(r,'Room unavailable')
 check(Object.hasOwn(r.members,user)||!r.locked,'Room locked')
 Object.defineProperty(r.members,user,{value:Date.now(),writable:true,enumerable:true,configurable:true})
 if(op==='leave')delete r.members[user]
 if(op==='chat')r.chat=[...r.chat.slice(-59),user+' · '+String(b.text).slice(0,400)]
 if(['control','lock','transfer','close'].includes(op)){
 check(user===r.host)
 if(op==='control')Object.assign(r,{queue:b.queue,index:b.index,at:b.at,playing:b.playing,time:Date.now()})
 if(op==='lock')r.locked=!r.locked
 if(op==='transfer'&&Object.hasOwn(r.members,name))r.host=name
 if(op==='close'){rooms.delete(r.code);return send(true)}
 }
 if(!Object.hasOwn(r.members,r.host))r.host=Object.keys(r.members)[0]
 if(!r.host)rooms.delete(r.code)
 send({...r,now:Date.now()})
 }catch(e){res.statusCode=400;send({error:e.message})}
})
setInterval(()=>{
 const now=Date.now()
 for(const [id,s] of sessions)if(s.expires<now)sessions.delete(id)
 for(const [id,s] of pending)if(s.until<now)pending.delete(id)
 for(const r of rooms.values()){
 for(const [u,t] of Object.entries(r.members))if(now-t>60000)delete r.members[u]
 if(!Object.keys(r.members).length)rooms.delete(r.code)
 }
},15000).unref()
server.listen(port,'127.0.0.1',()=>console.log(origin))


