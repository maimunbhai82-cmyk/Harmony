import {createHash,timingSafeEqual} from 'node:crypto'
import {readdir,lstat,open} from 'node:fs/promises'
import {join,extname} from 'node:path'
import {pipeline} from 'node:stream/promises'

const types=new Map(Object.entries({'.mp3':'audio/mpeg','.m4a':'audio/mp4','.aac':'audio/aac','.wav':'audio/wav','.flac':'audio/flac','.ogg':'audio/ogg','.opus':'audio/ogg','.webm':'audio/webm'}))
export function byteRange(header,size){
 if(!size)return null
 if(!header)return [0,size-1]
 const m=/^bytes=(\d*)-(\d*)$/.exec(header)
 if(!m||(!m[1]&&!m[2]))return null
 const start=m[1]?Number(m[1]):Math.max(0,size-Number(m[2]))
 const end=m[1]&&m[2]?Math.min(size-1,Number(m[2])):size-1
 return start<=end?[start,end]:null
}
export function libraryAPI({MUSIC_DIR:dir,MUSIC_KEY:secret},origin){
 const tickets=new Map()
 const digest=s=>createHash('sha256').update(s).digest()
 return async function stream(req,res,url){
  const fail=status=>{res.writeHead(status);res.end()}
  if(!dir||!secret||secret.length<32)return fail(404)
  const source=req.headers.origin
  if(source&&source!==origin&&source!=='https://appassets.androidplatform.net')return fail(403)
  if(source)res.setHeader('Access-Control-Allow-Origin',source)
  res.setHeader('Cache-Control','private, no-store')
  res.setHeader('X-Content-Type-Options','nosniff')
  if(req.method==='OPTIONS'){
   res.setHeader('Access-Control-Allow-Headers','Authorization, Range')
   res.setHeader('Access-Control-Allow-Methods','GET, HEAD')
   return fail(204)
  }
  if(!['GET','HEAD'].includes(req.method))return fail(405)
  const now=Date.now()
  for(const [k,v] of tickets)if(v.until<=now)tickets.delete(k)
  if(url.pathname==='/music/tracks'){
   if(!timingSafeEqual(digest(req.headers.authorization||''),digest('Bearer '+secret)))return fail(401)
   const tracks=[]
   for(const entry of await readdir(dir,{withFileTypes:true})){
    const name=entry.name,ext=extname(name).toLowerCase()
    if(!entry.isFile()||!types.has(ext)||name.startsWith('.'))continue
    const path=join(dir,name),stat=await lstat(path)
    if(!stat.isFile()||!stat.size)continue
    const id='stream-'+digest(name+'|'+stat.size).toString('hex')
    const ticket=digest(JSON.stringify([secret,id,Math.floor(now/3600000)])).toString('hex')
    tickets.set(ticket,{path,size:stat.size,type:types.get(ext),until:now+86400000})
    const base=name.slice(0,-ext.length),parts=base.split(' - ')
    tracks.push({id,title:parts.pop(),artist:parts.shift(),album:parts.join(' - '),quality:'Stream · '+ext.slice(1).toUpperCase(),ticket})
   }
   res.setHeader('Content-Type','application/json')
   return res.end(JSON.stringify(tracks))
  }
  const item=tickets.get(/^\/music\/play\/([a-f0-9]{64})$/.exec(url.pathname)?.[1])
  if(!item)return fail(404)
  const stat=await lstat(item.path)
  if(!stat.isFile()||stat.size!==item.size)return fail(404)
  const range=byteRange(req.headers.range,item.size)
  res.setHeader('Accept-Ranges','bytes')
  if(!range){res.setHeader('Content-Range','bytes */'+item.size);return fail(416)}
  const [start,end]=range
  const file=await open(item.path,'r')
  try{
   res.setHeader('Content-Type',item.type)
   res.setHeader('Content-Length',end-start+1)
   if(req.headers.range)res.setHeader('Content-Range','bytes '+start+'-'+end+'/'+item.size)
   res.statusCode=req.headers.range?206:200
   if(req.method==='HEAD')return res.end()
   await pipeline(file.createReadStream({start,end,autoClose:false}),res)
  }finally{await file.close()}
 }
}
