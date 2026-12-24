const $=s=>document.querySelector(s),view=$('section'),modal=$('dialog'),audio=new Audio()
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
let state={},d={},library=[],queue=[],idx=0,room,page='',list,ctx,bands,mode=0,random=false,timer,toast,providers=[],detail='',syncing=false
const urls=new Map(),lyrics=new Map(),key=t=>t?.p?t.p+t.id:t?.id
const guest=()=>room&&room.host!==state.user
function say(s){const o=$('output');o.hidden=false;o.textContent=s;clearTimeout(toast);toast=setTimeout(()=>o.hidden=true,4000)}
window.onunhandledrejection=e=>say(e.reason.message)
async function api(op,b={}){
 const r=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op,...b})})
 const x=await r.json()
 if(!r.ok){if(modal.open)modal.querySelector('p').textContent=x.error;throw Error(x.error)}
 return x
}
const save=()=>state.user?api('save',{data:d}):localStorage.setItem('prefs',JSON.stringify(d))
async function refresh(){state=await api('state');d=state.user?state.data:JSON.parse(localStorage.prefs||'{}');document.body.classList.toggle('light',!!d.light)}
function popup(html){modal.innerHTML='<button style="float:right" onclick="modal.close()">×</button>'+html+'<p></p>';modal.showModal()}
function auth(){
 if(state.user)return go('Profile')
 popup('<h2>Join Harmony</h2><input id=username placeholder=Username><input id=pw type=password placeholder=Password><button class=primary onclick="login(true)">Sign up</button> <button onclick="login(false)">Log in</button><hr><button onclick="connect(2)">Continue with Google</button>')
}
account.onclick=auth
async function login(create){await api(create?'register':'login',{name:username.value,password:pw.value});location.reload()}
const pages=['Home','Free Music','Explore','Search','My Library','Playlists','Listening Rooms','Favorites','Equalizer','Queue','Settings','Audius']
const icons=['⌂','▷','◎','⌕','▥','♫','◉','♡','☷','≡','⚙','♫']
const button=(label,action,cls='')=>`<button class="${cls}" onclick="${action}">${esc(label)}</button>`
function go(s){if(s==='Free Music'&&!freeStatus)loadFree();if(s==='Audius'&&!audiusStatus)return discoverMusic(search.value);page=s;location.hash=s;render();window.scrollTo(0,0)}
window.onhashchange=()=>{page=decodeURIComponent(location.hash.slice(1))||'Home';render()}
search.oninput=()=>{if(page==='Free Music')return render();if(page!=='Audius')go('Search')}
search.onkeydown=e=>{if(e.key==='Enter'&&page==='Audius')discoverMusic(search.value)}
const art=(t,i)=>`<div class=art style="--c:${['#fe796c','#a677ff','#35c8bd','#f2ac52','#6478fa'][i%5]}">${/^https:\/\//.test(t.cover)?'<img alt="" src="'+esc(t.cover)+'">':'♫'}</div>`
const all=()=>[...new Map([...(d.audiusSaved||[]),...library,...state.lists.flatMap(l=>l.tracks)].map(t=>[key(t),t])).values()]
let shown=[]
function rows(items,kind=''){
 shown=items
 return items.map((t,i)=>`<div class=row>${button(i+1,'start('+i+')')}<button class=grow onclick="start(${i})"><b>${esc(t.title)}</b><small>${esc(t.artist||t.p||'Local file')} · ${esc(t.album||t.quality)}</small></button>${button((d.likes||[]).includes(key(t))?'♥':'♡','like('+i+')')}${button('+','options('+i+')')}${kind?button('↑','move('+i+',false)')+button('×','move('+i+',true)'):''}</div>`).join('')||'<p>No tracks here yet. Add audio files or import a playlist in Settings.</p>'
}
function cards(items){shown=items;return '<div class=grid>'+items.map((t,i)=>`<button class=card onclick="start(${i})">${art(t,i)}<b>${esc(t.title)}</b><small>${esc(t.artist||t.p)}</small></button>`).join('')+'</div>'}
const add=()=>button('＋ Add music','files.click()','primary')
function render(){
 account.textContent=state.user||'Sign in'
 $('nav').innerHTML=pages.map((s,i)=>button(icons[i]+'　'+s,'go(\''+s+'\')',page===s?'active':'')).join('')
 const a=all(),recent=(d.history||[]).map(k=>a.find(t=>key(t)===k)).filter(Boolean),t=queue[idx]
 let h='<h2>'+esc(page)+'</h2>'
 switch(page){
 case 'Home':
 h=`<div class=hero><div class=disc></div><b>H A R M O N Y　 /　 01</b><h1>Your Music.<br>Your Friends.<br>Your Vibe.</h1><p>Bring your library. Listen together.</p>${add()} ${button('Start a room',"go('Listening Rooms')")}</div><h2>${recent.length?'Recently played':'Get started'}</h2>`
 h+=recent.length?cards(recent.slice(0,5)):'<div class=grid>'+['My Library','Equalizer','Listening Rooms','Settings'].map((s,i)=>`<button class=card onclick="go('${s}')">${art({},i).replace('♫',['♫','☷','◉','↗'][i])}<b>${s}</b><small>${['Open local audio','Shape your sound','Invite friends','Connect services'][i]}</small></button>`).join('')+'</div>'
 break
 case 'Explore':h+='<p>From your library, prioritizing recently played artists</p>'+cards(a.sort((x,y)=>Number(recent.some(r=>r.artist===y.artist))-Number(recent.some(r=>r.artist===x.artist))));break
 case 'Free Music':h+=freePanel();break
 case 'Audius':h+=audiusPanel();break
 case 'Search':h+=button('Search Audius','discoverMusic(search.value)','primary')+rows(a.filter(t=>search.value.toLowerCase().split(' ').every(w=>Object.values(t).join(' ').toLowerCase().includes(w))));break
 case 'My Library':h+=add()+' '+button('Connect streaming library','streamDialog()')+(library.some(isStream)?button('Disconnect','disconnectMusic()'):'')+'<p>Use Artist - Album - Title filenames. Reopen local files or reconnect your streaming library after restarting.</p>'+rows(a);break
 case 'Favorites':h+=rows(a.filter(x=>d.likes?.includes(key(x))));break
 case 'Artist':case 'Album':h+='<h2>'+esc(detail)+'</h2>'+rows(a.filter(x=>x[page.toLowerCase()]===detail));break
 case 'Queue':h+=rows(queue,'q');break
 case 'Playlists':h+=button('＋ New playlist','edit(false)','primary')+state.lists.map((l,i)=>'<div class=row>'+button(l.title+' · '+l.owner+' · '+l.tracks.length,'openList('+i+')')+'</div>').join('');break
 case 'Playlist':
 if(!list)return go('Playlists')
 h+='<h1>'+esc(list.title)+'</h1>'+button('Edit','edit(true)')+(list.public?button('Copy link','share(list.id)'):'')+(list.source?button('Sync','importList(list.source,list.id)'):'')+rows(list.tracks,'l');break
 case 'Settings':
 h+=button('Switch theme','theme()')+' <input type=number min=1 placeholder="Sleep timer (minutes)" onchange="sleepFor(this.value)"><h2>Music services</h2><p>Import metadata only. Open tracks in the provider for playback. Room synchronization requires matching local files.</p>'+['spotify','youtube'].map((p,i)=>button((state.connected.includes(p)?'Browse ':'Connect ')+p,'connect('+i+')')).join(' ')+'<p>Configure client IDs and secrets in .env before connecting.</p>'+providers.map((x,i)=>'<div class=row>'+(x.cover?.startsWith('https://')?'<img width=52 src="'+esc(x.cover)+'">':'')+button('Import '+x.title,'importList(providers['+i+'])')+'</div>').join('');break
 case 'Profile':h+='<h1>'+esc(state.user)+'</h1>'+button('Sign out',"api('logout').then(()=>location.reload())")+'<h2>History</h2>'+rows(recent);break
 case 'Player':h+=t?'<div style="max-width:360px;margin:auto">'+art(t,1)+'<h2>'+esc(t.title)+'</h2>'+button(t.artist||'Unknown artist',"details('Artist')")+button(t.album||'Unknown album',"details('Album')")+'<p>'+esc(t.quality)+'</p><h2 id=lyric></h2></div>':add();break
 case 'Equalizer':h+=equalizer();break
 case 'Listening Rooms':h+=room?roomHTML():button('Private room','join(true,false)','primary')+' '+button('Public room','join(true,true)')+' <input id=code placeholder="Room code">'+button('Join','join(false,false,code.value)')+'<h2>Public rooms</h2>'+state.rooms.map((c,i)=>button(c,'join(false,false,state.rooms['+i+'])')).join('')+button('Refresh','refresh().then(render)');break
 default:return go('Home')
 }
 view.innerHTML=h
}
function details(s){detail=queue[idx][s.toLowerCase()];go(s)}
function theme(){d.light=!d.light;document.body.classList.toggle('light',d.light);save()}
function sleepFor(m){clearTimeout(timer);if(+m>0)timer=setTimeout(()=>{audio.pause();publish()},m*60000)}
function like(i){const k=key(shown[i]),s=new Set(d.likes);s.has(k)?s.delete(k):s.add(k);d.likes=[...s];if(shown[i].p==='audius'){d.audiusSaved=(d.audiusSaved||[]).filter(t=>key(t)!==k);if(s.has(k))d.audiusSaved.push(shown[i])}save();render()}
function options(i){
 const t=shown[i]
 popup('<h2>'+esc(t.title)+'</h2>'+button('Add to queue','enqueue('+i+')')+'<h3>Add to playlist</h3>'+state.lists.map((l,j)=>l.owner===state.user||l.collab?button(l.title,'append('+i+','+j+')'):'').join(' ')+button('New playlist','edit(false,'+i+')'))
}
function enqueue(i){if(shown[i].p)return say('Provider tracks open separately');if(guest())return say('Host controls the queue');queue.push(shown[i]);modal.close();publish();render()}
function openList(i){list=state.lists[i];go('Playlist')}
async function commit(data,id){const k=await api('list',{data,id});modal.close();await refresh();openList(state.lists.findIndex(l=>l.id===k))}
function append(i,j){const l=state.lists[j];commit({...l,tracks:[...l.tracks,shown[i]]},l.id)}
function edit(old,i){
 if(!state.user)return auth()
 popup('<h2>Playlist</h2><input id=titleInput placeholder=Name value="'+esc(old?list.title:'')+'"><label>Public<input type=checkbox id=pub '+(old&&list.public?'checked':'')+'></label><label>Allow contributions from all signed-in users<input type=checkbox id=collab '+(old&&list.collab?'checked':'')+'></label>'+button('Save','saveList('+old+','+i+')'))
}
function saveList(old,i){commit({...(old?list:{}),title:titleInput.value,public:pub.checked,collab:collab.checked,tracks:old?list.tracks:i==null?[]:[shown[i]]},old?list.id:undefined)}
function share(id){navigator.clipboard.writeText(location.origin+'/?'+(room&&room.code===id?'room':'list')+'='+id).then(()=>say('Link copied'))}
function move(i,remove){
 if(!remove&&!i)return
 const a=[...shown],x=a.splice(i,1)[0]
 if(!remove)a.splice(i-1,0,x)
 if(page==='Playlist')return commit({...list,tracks:a},list.id)
 if(guest())return
 const old=queue[idx];queue=a;idx=a.indexOf(old)
 if(idx<0){audio.pause();idx=0;loadTrack()}
 publish();render()
}
async function connect(i){
 const p=['spotify','youtube','google'][i]
 if(state.connected.includes(p)){say('Loading playlists…');providers=await api('import',{p});render();say(providers.length+' playlists');return}
 location.href=await api('connect',{p})
}
async function importList(source,id){say('Importing…');const tracks=await api('import',{p:source.p,id:source.id});await commit({...(id?list:{}),source,title:source.title,tracks},id)}
files.onchange=()=>{
 for(const f of files.files){
 const base=f.name.replace(/\.[^.]+$/,''),parts=base.split(' - ')
 if(/\.lrc$/i.test(f.name)){f.text().then(s=>lyrics.set(base,[...s.matchAll(/\[(\d+):(\d+\.?\d*)\](.*)/g)].map(m=>[60*m[1]+Number(m[2]),m[3]])));continue}
 const id=f.name+'|'+f.size
 if(urls.has(id))continue
 urls.set(id,URL.createObjectURL(f))
 library.push({id,base,title:parts.pop(),artist:parts.shift(),album:parts.join(' - '),quality:/\.flac$/i.test(f.name)?'FLAC · Lossless':f.name.split('.').pop().toUpperCase()})
 }
 files.value='';go('My Library');if(guest())sync()
}
const presets={Normal:Array(10).fill(0),Pop:[-1,1,3,4,3,1,0,1,2,2],Rock:[5,4,2,0,-2,-1,2,4,5,4],Jazz:[3,2,1,2,-1,-1,0,2,3,4],Classical:[4,3,2,1,-2,-2,0,2,3,4],'Hip-Hop':[6,5,2,3,-1,-1,1,0,2,3],Electronic:[5,4,1,0,-3,2,1,3,4,5],Acoustic:[2,2,1,1,3,3,2,2,3,2],'Deep Bass':[8,7,5,2,0,0,0,0,0,0],Treble:[0,0,0,0,0,0,1,3,5,6],Vocal:[-2,-2,-1,1,3,4,4,2,0,0]}
const freq=[31,62,125,250,500,1000,2000,4000,8000,16000]
function init(){
 if(!ctx){
 ctx=new AudioContext()
 let node=ctx.createMediaElementSource(audio)
 bands=freq.map(f=>{const b=ctx.createBiquadFilter();b.type='peaking';b.frequency.value=f;node.connect(b);node=b;return b})
 node.connect(ctx.destination);applyEQ()
 }
 ctx.resume()
}
function applyEQ(){bands?.forEach((b,i)=>b.gain.setTargetAtTime((d.eq||presets.Normal)[i],ctx.currentTime,.02))}
function equalizer(){
 return '<div class=line>'+Object.keys({...presets,...d.custom}).map((s,i)=>button(s,'preset('+i+')')).join('')+'</div><div class=bands>'+freq.map((f,i)=>`<label><span>${(d.eq||presets.Normal)[i]}</span><input type=range min=-12 max=12 value="${(d.eq||presets.Normal)[i]}" oninput="adjust(${i},this)" onchange="save()">${f>=1000?f/1000+'k':f}</label>`).join('')+'</div>'+button('Save profile','profile()')+button('Reset','preset(0)')
}
function preset(i){d.eq=[...Object.values({...presets,...d.custom})[i]];applyEQ();save();render()}
function adjust(i,x){d.eq??=[...presets.Normal];d.eq[i]=+x.value;x.previousSibling.textContent=x.value;applyEQ()}
function profile(){const s=prompt('Profile name');if(s&&!Object.hasOwn(presets,s)){d.custom={...d.custom,[s]:[...(d.eq||presets.Normal)]};save();render()}}
function loadTrack(){
 const t=queue[idx],url=urls.get(t?.id)
 current.textContent=t?.title||'No track selected'
 audio.pause();audio.removeAttribute('src');audio.load()
 if(url)audio.src=url
 else if(t)say('Add the matching audio file to listen')
 render()
}
async function start(i){
 if(guest())return say('Host controls playback')
 const t=shown[i]
 if(t.id?.startsWith('openverse-')&&!urls.has(t.id)){init();await loadFree();if(!urls.has(t.id))return say('This track is unavailable on Openverse')}
 if(t.p==='audius')return visitAudius(t)
 if(t.p){window.open((t.p==='spotify'?'https://open.spotify.com/track/':'https://www.youtube.com/watch?v=')+encodeURIComponent(t.id),'_blank','noopener');return}
 queue=shown.filter(x=>!x.p);idx=queue.indexOf(t);loadTrack();toggle()
}
async function toggle(){
 init()
 if(guest())return sync()
 if(!queue.length)return go('My Library')
 if(!audio.src)loadTrack()
 if(!audio.src)return
 if(audio.paused)await audio.play();else audio.pause()
 publish()
}
play.onclick=toggle
function step(n){
 if(guest()||!queue.length)return
 idx=random?Math.floor(Math.random()*queue.length):(idx+n+queue.length)%queue.length
 loadTrack();toggle()
}
audio.onended=()=>{if(!guest()){if(mode===2)toggle();else if(mode||idx<queue.length-1||random)step(1);else publish()}}
audio.onplay=()=>{play.textContent='Ⅱ';d.history=[key(queue[idx]),...(d.history||[]).filter(k=>k!==key(queue[idx]))].slice(0,40);save()}
audio.onpause=()=>play.textContent='▶'
audio.volume=.8
volume.oninput=()=>audio.volume=+volume.value
shuffle.onclick=()=>shuffle.classList.toggle('active',random=!random)
repeat.onclick=()=>{mode=(mode+1)%3;repeat.textContent=['↻','↻ All','↻ 1'][mode]}
const clock=n=>Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0')
audio.ontimeupdate=()=>{
 seek.max=audio.duration||0;seek.value=audio.currentTime;elapsed.textContent=clock(audio.currentTime);total.textContent=clock(audio.duration||0)
 if($('#lyric'))$('#lyric').textContent=lyrics.get(queue[idx]?.base)?.findLast(x=>x[0]<=audio.currentTime)?.[1]||''
}
seek.oninput=()=>{if(!guest()){audio.currentTime=+seek.value;publish()}}
document.onkeydown=e=>{if(e.code==='Space'&&e.target===document.body){e.preventDefault();toggle()}}


function isStream(t){return t?.id?.startsWith('stream-')===true}
audio.crossOrigin='anonymous'
audio.addEventListener('error',()=>{if(audio.getAttribute('src'))say('Playback failed. Check the format or reconnect the streaming library.')})
function streamDialog(){
 const local=location.hostname==='appassets.androidplatform.net'?'':location.origin
 popup('<h2>Streaming library</h2><p>Connect only to your trusted Harmony server. Use a library you have permission to stream. The key stays in this session.</p><input id=musicHost aria-label="Server address" placeholder="https://music.example.org" value="'+esc(local)+'"><input id=musicKey type=password autocomplete=off placeholder="Library key">'+button('Connect','connectMusic(this)','primary'))
}
function disconnectMusic(){
 if(isStream(queue[idx])){audio.pause();audio.removeAttribute('src');audio.load()}
 for(const t of library.filter(isStream))urls.delete(t.id)
 library=library.filter(t=>!isStream(t))
 render()
}
async function connectMusic(btn){
 btn.disabled=true;btn.textContent='Connecting…'
 try{
  const host=new URL($('#musicHost').value.trim())
  if((host.protocol!=='https:'&&!(host.origin===location.origin&&['localhost','127.0.0.1'].includes(host.hostname)))||host.username||host.password||host.pathname!=='/'||host.search||host.hash)throw Error('Enter the HTTPS server origin only.')
  const key=$('#musicKey').value.trim()
  if(key.length<32)throw Error('Enter your server library key (32+ characters).')
  const r=await fetch(host.origin+'/music/tracks',{headers:{Authorization:'Bearer '+key},credentials:'omit',redirect:'error',signal:AbortSignal.timeout(15000)})
  if(!r.ok)throw Error(r.status===401?'Incorrect library key':'Library unavailable. Check server configuration.')
  const items=await r.json()
  if(!Array.isArray(items)||!items.length)throw Error('No supported tracks in the server music folder.')
  const tracks=items.map(({id,title,artist,album,quality,ticket})=>{
   if(!/^stream-[a-f0-9]{64}$/.test(id)||!/^[a-f0-9]{64}$/.test(ticket))throw Error('Invalid catalog')
   return [{id:String(id),title:String(title),artist:String(artist||''),album:String(album||''),quality:String(quality||'Stream')},host.origin+'/music/play/'+ticket]
  })
  disconnectMusic()
  for(const [track,url] of tracks){library.push(track);urls.set(track.id,url)}
  modal.close();modal.innerHTML='';go('My Library');say(tracks.length+' streaming tracks connected')
 }catch(e){modal.querySelector('p').textContent=e.message}
 finally{btn.disabled=false;btn.textContent='Connect'}
}

let audiusTracks=[],audiusStatus='',audiusRequest
function audiusPanel(){
 return '<p>Search Audius or browse trending tracks. Tap a title to listen on Audius. Use the heart to save it here.</p><div class=line>'+button('Search Audius','discoverMusic(search.value)','primary')+button('Trending','discoverMusic("")')+'</div><p>'+esc(audiusStatus)+'</p>'+(audiusTracks.length?rows(audiusTracks):'')
}
async function discoverMusic(term=''){
 audiusRequest?.abort()
 const request=audiusRequest=new AbortController()
 const timeout=setTimeout(()=>request.abort(),15000)
 const q=term.trim()
 audiusStatus='Loading Audius…';audiusTracks=[];go('Audius')
 try{
  const path=q?'search?limit=30&query='+encodeURIComponent(q):'trending?limit=30'
  const response=await fetch('https://api.audius.co/v1/tracks/'+path,{signal:request.signal,credentials:'omit'})
  if(!response.ok)throw Error('Audius returned '+response.status)
  const {data}=await response.json()
  if(request!==audiusRequest)return
  audiusTracks=data.filter(t=>t.id&&t.title&&t.permalink?.startsWith('/')).map(t=>({
   p:'audius',id:t.id,title:t.title,artist:t.user?.name,album:'Audius ↗',path:t.permalink
  }))
  audiusStatus=audiusTracks.length?(q?'Results for '+q:'Trending on Audius'):'No matches. Try another search.'
 }catch{
  if(request===audiusRequest)audiusStatus='Could not reach Audius. Check your connection and try again.'
 }finally{
  clearTimeout(timeout)
  if(page==='Audius'&&request===audiusRequest)render()
 }
}
function visitAudius(t){
 const url=new URL(t.path,'https://audius.co')
 if(url.origin!=='https://audius.co'||url.username||url.password)return say('Invalid Audius link')
 audio.pause();publish()
 location.assign(url.href)
}


const openIds=new Set(['264081','418210','209315','570463','655513','475737','478306','562732','533141','507206','547270'])
let freeTracks=[],freeStatus='',freeBusy=false
function freePanel(){
 const q=search.value.toLowerCase().trim()
 const matches=freeTracks.filter(t=>(t.title+' '+t.artist).toLowerCase().includes(q))
 return '<p>Play CC0 music here with the Harmony equalizer. MP3 previews from Freesound via Openverse may vary in length.</p>'+button(freeBusy?'Loading…':'Refresh catalog','loadFree()', 'primary')+'<p>'+esc(freeStatus)+'</p>'+(matches.length?rows(matches):freeBusy?'':'<p>Try refreshing or clearing your search.</p>')
}
async function loadFree(){
 if(freeBusy)return
 freeBusy=true;freeStatus='Checking Openverse…'
 if(page==='Free Music')render()
 try{
  const r=await fetch('https://api.openverse.org/v1/audio/?q=music&license=cc0&length=medium&page_size=20',{credentials:'omit',signal:AbortSignal.timeout(18000)})
  if(!r.ok)throw Error('Catalog request failed ('+r.status+')')
  const next=[]
  for(const x of (await r.json()).results){
   const match=/^https:\/\/cdn\.freesound\.org\/previews\/\d+\/(\d+)_\d+-hq\.mp3$/.exec(x.url)
   if(!match||!openIds.has(match[1])||x.license!=='cc0'||x.mature||!x.id)continue
   const id='openverse-'+x.id
   urls.set(id,x.url)
   next.push({id,title:x.title,artist:x.creator,quality:'CC0 · MP3 preview',album:'Openverse · CC0'})
  }
  freeTracks=next
  library=[...library.filter(t=>!t.id.startsWith('openverse-')),...next]
  freeStatus=next.length+' tracks available · Tap a title to play'
 }catch(e){freeStatus='Could not refresh Openverse. Check your connection and try again.'}
 finally{freeBusy=false;if(page==='Free Music')render()}
}

