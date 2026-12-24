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
const pages=['Home','Discover','Free Music','Explore','Search','My Library','Playlists','Listening Rooms','Favorites','Equalizer','Queue','Settings','Audius']
const icons=['⌂','◈','▷','◎','⌕','▥','♫','◉','♡','☷','≡','⚙','♫']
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
 h=liveHome()+homeShelves(recent)
 break
 case 'Discover':h=discoveryScreen();break
 case 'Explore':h+='<p>From your library, prioritizing recently played artists</p>'+cards(a.sort((x,y)=>Number(recent.some(r=>r.artist===y.artist))-Number(recent.some(r=>r.artist===x.artist))));break
 case 'Free Music':h+=freePanel();break
 case 'Audius':h+=audiusPanel();break
 case 'Search':h+=button('Find artists','artistLookup(search.value)')+' '+button('Search Audius','discoverMusic(search.value)','primary')+rows(a.filter(t=>search.value.toLowerCase().split(' ').every(w=>Object.values(t).join(' ').toLowerCase().includes(w))));break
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
async function start(i){if(!shown[i])return;
 if(guest())return say('Host controls playback')
 const t=shown[i]
 if(t.id?.startsWith('commons-')&&!urls.has(t.id))return say('This recording is unavailable')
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


const commonsCatalog=[{"id":70512712,"artist":"Gauhar Jaan","title":"Jangala Kakhano Posh Meneng","duration":189,"url":"https://upload.wikimedia.org/wikipedia/commons/d/d9/Jangala_Kakhano_Posh_Meneng.ogg","category":"Bangla"},{"id":70458220,"artist":"Traditional Bengali","title":"Bhairobi","duration":171,"url":"https://upload.wikimedia.org/wikipedia/commons/9/94/Bhairobi_%28song%29.ogg","category":"Bangla"},{"id":49870303,"artist":"Rabindranath Tagore","title":"আমি সংসারে মন দিয়েছিনু · Ami Sangsare","duration":180,"url":"https://upload.wikimedia.org/wikipedia/commons/f/f9/%E0%A6%86%E0%A6%AE%E0%A6%BF_%E0%A6%B8%E0%A6%82%E0%A6%B8%E0%A6%BE%E0%A6%B0%E0%A7%87_%E0%A6%AE%E0%A6%A8_%E0%A6%A6%E0%A6%BF%E0%A6%AF%E0%A6%BC%E0%A7%87%E0%A6%9B%E0%A6%BF%E0%A6%A8%E0%A7%81.ogg","category":"Bangla"},{"id":49870385,"artist":"Rabindranath Tagore","title":"তবু মনে রেখো · Tobu Mone Rekho","duration":122,"url":"https://upload.wikimedia.org/wikipedia/commons/e/e3/%E0%A6%A4%E0%A6%AC%E0%A7%81_%E0%A6%AE%E0%A6%A8%E0%A7%87_%E0%A6%B0%E0%A7%87%E0%A6%96%E0%A7%8B.ogg","category":"Bangla"},{"id":70509249,"artist":"Gauhar Jaan","title":"Krishna Madho Ram Narayan","duration":170,"url":"https://upload.wikimedia.org/wikipedia/commons/2/28/Krishna_Madho_Ram_Narayan.ogg","category":"Hindustani"},{"id":70513215,"artist":"Gauhar Jaan","title":"Hai Gokul Ghar Ke Chora","duration":175,"url":"https://upload.wikimedia.org/wikipedia/commons/8/86/Hai_Gokul_Ghar_Ke_Chora_-_Khyal_Multani.ogg","category":"Hindustani"},{"id":4419011,"artist":"Billy Murray","title":"Grand Old Rag","duration":161,"url":"https://upload.wikimedia.org/wikipedia/commons/6/68/Bill_Murray_-_Grand_Old_Rag.ogg","category":"English"},{"id":4419026,"artist":"Billy Murray","title":"In My Merry Oldsmobile","duration":171,"url":"https://upload.wikimedia.org/wikipedia/commons/f/ff/Bill_Murray_-_In_My_Merry_Oldsmobile.ogg","category":"English"},{"id":4822717,"artist":"Ada Jones \u0026 Billy Murray","title":"Shine On, Harvest Moon","duration":137,"url":"https://upload.wikimedia.org/wikipedia/commons/7/7b/Ada_Jones_and_Billy_Murray_-_Shine_On%2C_Harvest_Moon_%28unrestored%29.ogg","category":"English"},{"id":145234362,"artist":"Billy Murray","title":"Under the Anheuser Bush","duration":148,"url":"https://upload.wikimedia.org/wikipedia/commons/7/70/Under_the_Anheuser_Bush_by_Billy_Murray_%281904%29.ogg","category":"English"},{"id":149877288,"artist":"Edison Quartet","title":"Grandfather\u0027s Clock","duration":132,"url":"https://upload.wikimedia.org/wikipedia/commons/2/29/%22Grandfather%27s_Clock%22_by_Henry_C._Work_%E2%80%93_sung_by_the_Edison_Quartet_%281905%29.ogg","category":"English"},{"id":3432311,"artist":"Glazunov","title":"Alexander Glazunov - chant du menestrel, op. 71","duration":232,"url":"https://upload.wikimedia.org/wikipedia/commons/5/54/Alexander_Glazunov_-_chant_du_menestrel%2C_op._71.ogg"},{"id":3432314,"artist":"Scriabin","title":"Alexander Scriabin - prelude no. 1, op. 67","duration":117,"url":"https://upload.wikimedia.org/wikipedia/commons/e/e5/Alexander_Scriabin_-_prelude_no._1%2C_op._67.ogg"},{"id":3432368,"artist":"Dvorak","title":"Antonin Dvorak - symphony no. 9 in e minor \u0027from the new world\u0027, op. 95 - ii. largo","duration":694,"url":"https://upload.wikimedia.org/wikipedia/commons/c/c3/Antonin_Dvorak_-_symphony_no._9_in_e_minor_%27from_the_new_world%27%2C_op._95_-_ii._largo.ogg"},{"id":3432372,"artist":"Dvorak","title":"Antonin Dvorak - symphony no. 9 in e minor \u0027from the new world\u0027, op. 95 - iii. molto vivace","duration":506,"url":"https://upload.wikimedia.org/wikipedia/commons/b/bd/Antonin_Dvorak_-_symphony_no._9_in_e_minor_%27from_the_new_world%27%2C_op._95_-_iii._molto_vivace.ogg"},{"id":3432755,"artist":"Dvorak","title":"Antonin Dvorak - carnival overture, op. 92","duration":656,"url":"https://upload.wikimedia.org/wikipedia/commons/b/b8/Antonin_Dvorak_-_carnival_overture%2C_op._92.ogg"},{"id":3432797,"artist":"Dvorak","title":"Antonin Dvorak - symphony no. 9 in e minor \u0027from the new world\u0027, op. 95 - i. adagio - allegro molto","duration":605,"url":"https://upload.wikimedia.org/wikipedia/commons/5/5c/Antonin_Dvorak_-_symphony_no._9_in_e_minor_%27from_the_new_world%27%2C_op._95_-_i._adagio_-_allegro_molto.ogg"},{"id":3432822,"artist":"Dvorak","title":"Antonin Dvorak - symphony no. 9 in e minor \u0027from the new world\u0027, op. 95 - iv. allegro con fuoco","duration":703,"url":"https://upload.wikimedia.org/wikipedia/commons/1/17/Antonin_Dvorak_-_symphony_no._9_in_e_minor_%27from_the_new_world%27%2C_op._95_-_iv._allegro_con_fuoco.ogg"},{"id":99430846,"artist":"Mendelssohn","title":"A Midsummer Night\u0027s Dream Op. 61 Dance of Clowns (Mendelssohn)","duration":120,"url":"https://upload.wikimedia.org/wikipedia/commons/4/4f/A_Midsummer_Night%27s_Dream_Op._61_Dance_of_Clowns_%28Mendelssohn%29_European_Archive.ogg"},{"id":99430848,"artist":"Mendelssohn","title":"A Midsummer Night\u0027s Dream Op. 61 Overture (Mendelssohn)","duration":778,"url":"https://upload.wikimedia.org/wikipedia/commons/b/b0/A_Midsummer_Night%27s_Dream_Op._61_Overture_%28Mendelssohn%29_European_Archive.ogg"},{"id":99430850,"artist":"Mendelssohn","title":"A Midsummer Night\u0027s Dream Op. 61 Song with choir (Mendelssohn)","duration":264,"url":"https://upload.wikimedia.org/wikipedia/commons/2/2e/A_Midsummer_Night%27s_Dream_Op._61_Song_with_choir_%28Mendelssohn%29_European_Archive.ogg"},{"id":99430851,"artist":"Mendelssohn","title":"A Midsummer Night\u0027s Dream Op. 61 Scherzo (Mendelssohn)","duration":298,"url":"https://upload.wikimedia.org/wikipedia/commons/7/71/A_Midsummer_Night%27s_Dream_Op._61_Scherzo_%28Mendelssohn%29_European_Archive.ogg"},{"id":99430852,"artist":"Mendelssohn","title":"A Midsummer Night\u0027s Dream Op. 61 Wedding March (Mendelssohn)","duration":294,"url":"https://upload.wikimedia.org/wikipedia/commons/c/cb/A_Midsummer_Night%27s_Dream_Op._61_Wedding_March_%28Mendelssohn%29_European_Archive.ogg"},{"id":3432850,"artist":"Smetana","title":"Bedrich Smetana - ma vlast - i. vltava \u0027the moldau\u0027","duration":891,"url":"https://upload.wikimedia.org/wikipedia/commons/0/08/Bedrich_Smetana_-_ma_vlast_-_i._vltava_%27the_moldau%27.ogg"},{"id":4607189,"artist":"Beethoven","title":"Beethoven - Piano Sonata No. 28 in A Major, Op. 101 - I. Etwas lebhaft, und mit der innigsten Empfindung","duration":284,"url":"https://upload.wikimedia.org/wikipedia/commons/f/fe/Beethoven_-_Piano_Sonata_No._28_in_A_Major%2C_Op._101_-_I._Etwas_lebhaft%2C_und_mit_der_innigsten_Empfindung.ogg"},{"id":4607240,"artist":"Beethoven","title":"Beethoven - Piano Sonata No. 28 in A Major, Op. 101 - II. Lebhaft. Marschmäßig","duration":365,"url":"https://upload.wikimedia.org/wikipedia/commons/b/bb/Beethoven_-_Piano_Sonata_No._28_in_A_Major%2C_Op._101_-_II._Lebhaft._Marschm%C3%A4%C3%9Fig.ogg"},{"id":4607294,"artist":"Beethoven","title":"Beethoven - Piano Sonata No. 28 in A Major, Op. 101 - IV. Geschwind, doch nicht zu sehr und mit Entschlossenheit.","duration":471,"url":"https://upload.wikimedia.org/wikipedia/commons/9/98/Beethoven_-_Piano_Sonata_No._28_in_A_Major%2C_Op._101_-_IV._Geschwind%2C_doch_nicht_zu_sehr_und_mit_Entschlossenheit..ogg"},{"id":4607353,"artist":"Beethoven","title":"Beethoven - Piano Sonata No. 28 in A Major, Op. 101 - III. Langsam und sehnsuchtsvoll and IV. Geschwind, doch nicht zu sehr und mit Entschlossenheit","duration":700,"url":"https://upload.wikimedia.org/wikipedia/commons/2/20/Beethoven_-_Piano_Sonata_No._28_in_A_Major%2C_Op._101_-_III._Langsam_und_sehnsuchtsvoll_and_IV._Geschwind%2C_doch_nicht_zu_sehr_und_mit_Entschlossenheit.ogg"},{"id":4607383,"artist":"Beethoven","title":"Beethoven - Piano Sonata No. 28 in A Major, Op. 101 - III. Langsam und sehnsuchtsvoll","duration":229,"url":"https://upload.wikimedia.org/wikipedia/commons/9/95/Beethoven_-_Piano_Sonata_No._28_in_A_Major%2C_Op._101_-_III._Langsam_und_sehnsuchtsvoll.ogg"},{"id":3433339,"artist":"Chopin","title":"Chopin, Frédéric - Ballade no. 4 in f minor, op. 52","duration":844,"url":"https://upload.wikimedia.org/wikipedia/commons/4/4f/Chopin%2C_Fr%C3%A9d%C3%A9ric_-_Ballade_no._4_in_f_minor%2C_op._52.ogg"},{"id":37909677,"artist":"Chopin","title":"Chopin - Waltz in A minor, B 150","duration":131,"url":"https://upload.wikimedia.org/wikipedia/commons/f/f9/Chopin_-_Waltz_in_A_minor%2C_B_150.ogg"},{"id":3432992,"artist":"Grieg","title":"Edvard Grieg - piano concerto in a minor, op. 16 - i. allegro molto moderato","duration":755,"url":"https://upload.wikimedia.org/wikipedia/commons/9/9a/Edvard_Grieg_-_piano_concerto_in_a_minor%2C_op._16_-_i._allegro_molto_moderato.ogg"},{"id":3433006,"artist":"Grieg","title":"Edvard Grieg - piano concerto in a minor, op. 16 - ii. adagio","duration":381,"url":"https://upload.wikimedia.org/wikipedia/commons/9/9d/Edvard_Grieg_-_piano_concerto_in_a_minor%2C_op._16_-_ii._adagio.ogg"},{"id":3433029,"artist":"Grieg","title":"Edvard Grieg - piano concerto in a minor, op. 16 - iii. allegro moderato molto","duration":630,"url":"https://upload.wikimedia.org/wikipedia/commons/1/11/Edvard_Grieg_-_piano_concerto_in_a_minor%2C_op._16_-_iii._allegro_moderato_molto.ogg"},{"id":3433041,"artist":"Elgar","title":"Edward Elgar - cello concerto in e minor, op. 85 - iv. allegro","duration":694,"url":"https://upload.wikimedia.org/wikipedia/commons/d/de/Edward_Elgar_-_cello_concerto_in_e_minor%2C_op._85_-_iv._allegro.ogg"},{"id":3433083,"artist":"Mendelssohn","title":"Felix Mendelssohn - symphony no. 4 in a major \u0027italian\u0027, op. 90 - i. allegro vivace","duration":694,"url":"https://upload.wikimedia.org/wikipedia/commons/a/af/Felix_Mendelssohn_-_symphony_no._4_in_a_major_%27italian%27%2C_op._90_-_i._allegro_vivace.ogg"},{"id":3433088,"artist":"Mendelssohn","title":"Felix Mendelssohn - symphony no. 4 in a major \u0027italian\u0027, op. 90 - ii. andante con moto","duration":363,"url":"https://upload.wikimedia.org/wikipedia/commons/7/7b/Felix_Mendelssohn_-_symphony_no._4_in_a_major_%27italian%27%2C_op._90_-_ii._andante_con_moto.ogg"},{"id":3433101,"artist":"Mendelssohn","title":"Felix Mendelssohn - symphony no. 4 in a major \u0027italian\u0027, op. 90 - iii. con moto moderato","duration":350,"url":"https://upload.wikimedia.org/wikipedia/commons/3/34/Felix_Mendelssohn_-_symphony_no._4_in_a_major_%27italian%27%2C_op._90_-_iii._con_moto_moderato.ogg"},{"id":3433118,"artist":"Mendelssohn","title":"Felix Mendelssohn - symphony no. 4 in a major \u0027italian\u0027, op. 90 - iv. saltarello","duration":435,"url":"https://upload.wikimedia.org/wikipedia/commons/4/45/Felix_Mendelssohn_-_symphony_no._4_in_a_major_%27italian%27%2C_op._90_-_iv._saltarello.ogg"},{"id":3433125,"artist":"Schubert","title":"Franz Schubert - fantasy in c major op.15 d.760 \u0027wanderer\u0027 - i. allegro con fuoco","duration":368,"url":"https://upload.wikimedia.org/wikipedia/commons/4/41/Franz_Schubert_-_fantasy_in_c_major_op.15_d.760_%27wanderer%27_-_i._allegro_con_fuoco.ogg"},{"id":3433132,"artist":"Schubert","title":"Franz Schubert - fantasy in c major op.15 d.760 \u0027wanderer\u0027 - ii. adagio","duration":429,"url":"https://upload.wikimedia.org/wikipedia/commons/1/1f/Franz_Schubert_-_fantasy_in_c_major_op.15_d.760_%27wanderer%27_-_ii._adagio.ogg"},{"id":3433134,"artist":"Schubert","title":"Franz Schubert - fantasy in c major op.15 d.760 \u0027wanderer\u0027 - iii. presto","duration":302,"url":"https://upload.wikimedia.org/wikipedia/commons/a/a4/Franz_Schubert_-_fantasy_in_c_major_op.15_d.760_%27wanderer%27_-_iii._presto.ogg"},{"id":3433139,"artist":"Schubert","title":"Franz Schubert - fantasy in c major op.15 d.760 \u0027wanderer\u0027 - iv. allegro","duration":228,"url":"https://upload.wikimedia.org/wikipedia/commons/1/1e/Franz_Schubert_-_fantasy_in_c_major_op.15_d.760_%27wanderer%27_-_iv._allegro.ogg"},{"id":3433192,"artist":"Schubert","title":"Franz Schubert - sonata in b flat, d. 960 - i. molto moderato","duration":896,"url":"https://upload.wikimedia.org/wikipedia/commons/9/91/Franz_Schubert_-_sonata_in_b_flat%2C_d._960_-_i._molto_moderato.ogg"},{"id":3433213,"artist":"Schubert","title":"Franz Schubert - sonata in b flat, d. 960 - ii. andante sostenuto","duration":482,"url":"https://upload.wikimedia.org/wikipedia/commons/e/e3/Franz_Schubert_-_sonata_in_b_flat%2C_d._960_-_ii._andante_sostenuto.ogg"},{"id":3433230,"artist":"Schubert","title":"Franz Schubert - sonata in b flat, d. 960 - iv. allegro ma non troppo","duration":583,"url":"https://upload.wikimedia.org/wikipedia/commons/8/8c/Franz_Schubert_-_sonata_in_b_flat%2C_d._960_-_iv._allegro_ma_non_troppo.ogg"},{"id":3433267,"artist":"Chopin","title":"Frederic Chopin - ballade no. 1 in g minor, op. 23","duration":679,"url":"https://upload.wikimedia.org/wikipedia/commons/3/33/Frederic_Chopin_-_ballade_no._1_in_g_minor%2C_op._23.ogg"},{"id":3433306,"artist":"Chopin","title":"Frederic Chopin - ballade no. 3 in a flat major, op. 47","duration":557,"url":"https://upload.wikimedia.org/wikipedia/commons/c/c8/Frederic_Chopin_-_ballade_no._3_in_a_flat_major%2C_op._47.ogg"},{"id":3433359,"artist":"Chopin","title":"Frederic Chopin - etude no. 1, op. 10 in c major","duration":124,"url":"https://upload.wikimedia.org/wikipedia/commons/c/ce/Frederic_Chopin_-_etude_no._1%2C_op._10_in_c_major.ogg"},{"id":3433367,"artist":"Chopin","title":"Frederic Chopin - etude no. 12 in c minor, op. 25","duration":192,"url":"https://upload.wikimedia.org/wikipedia/commons/3/32/Frederic_Chopin_-_etude_no._12_in_c_minor%2C_op._25.ogg"},{"id":3433379,"artist":"Chopin","title":"Frederic Chopin - etude no. in a flat major, woo","duration":170,"url":"https://upload.wikimedia.org/wikipedia/commons/c/cd/Frederic_Chopin_-_etude_no._in_a_flat_major%2C_woo.ogg"},{"id":3433412,"artist":"Chopin","title":"Frederic Chopin - mazurka no. 2 in d major, op. 33","duration":165,"url":"https://upload.wikimedia.org/wikipedia/commons/3/3c/Frederic_Chopin_-_mazurka_no._2_in_d_major%2C_op._33.ogg"},{"id":3433435,"artist":"Chopin","title":"Frederic Chopin - nocturne no. 2 in e flat major, op. 55","duration":357,"url":"https://upload.wikimedia.org/wikipedia/commons/3/37/Frederic_Chopin_-_nocturne_no._2_in_e_flat_major%2C_op._55.ogg"},{"id":3433451,"artist":"Chopin","title":"Frederic Chopin - nocturne no. 2 in e flat major, op. 62","duration":494,"url":"https://upload.wikimedia.org/wikipedia/commons/2/2c/Frederic_Chopin_-_nocturne_no._2_in_e_flat_major%2C_op._62.ogg"},{"id":3445912,"artist":"Chopin","title":"Frederic Chopin - etude no. 1 in a flat major, op. 25","duration":181,"url":"https://upload.wikimedia.org/wikipedia/commons/b/bf/Frederic_Chopin_-_etude_no._1_in_a_flat_major%2C_op._25.ogg"},{"id":3446043,"artist":"Chopin","title":"Frederic Chopin - mazurka no. 4 in a minor, op. 17","duration":335,"url":"https://upload.wikimedia.org/wikipedia/commons/c/ca/Frederic_Chopin_-_mazurka_no._4_in_a_minor%2C_op._17.ogg"},{"id":17298791,"artist":"Chopin","title":"Frederic Chopin - ballade no. 2 in f major, op. 38","duration":420,"url":"https://upload.wikimedia.org/wikipedia/commons/c/cf/Frederic_Chopin_-_ballade_no._2_in_f_major%2C_op._38.ogg"},{"id":17367679,"artist":"Chopin","title":"Frederic Chopin - scherzo no. 2 in b flat minor, op. 31","duration":536,"url":"https://upload.wikimedia.org/wikipedia/commons/9/93/Frederic_Chopin_-_scherzo_no._2_in_b_flat_minor%2C_op._31.ogg"},{"id":3433617,"artist":"Berlioz","title":"Hector Berlioz - roman carnival overture, op. 9","duration":586,"url":"https://upload.wikimedia.org/wikipedia/commons/b/b2/Hector_Berlioz_-_roman_carnival_overture%2C_op._9.ogg"},{"id":3433671,"artist":"Bach","title":"Johann Sebastian Bach - book i- prelude and fugue no. 8 in e flat minor, bwv 853 - prelude","duration":217,"url":"https://upload.wikimedia.org/wikipedia/commons/b/b3/Johann_Sebastian_Bach_-_book_i-_prelude_and_fugue_no._8_in_e_flat_minor%2C_bwv_853_-_prelude.ogg"},{"id":3433695,"artist":"Bach","title":"Johann Sebastian Bach - partita no. 3 in e major, bwv 1006 - 1. preludio","duration":263,"url":"https://upload.wikimedia.org/wikipedia/commons/9/97/Johann_Sebastian_Bach_-_partita_no._3_in_e_major%2C_bwv_1006_-_1._preludio.ogg"},{"id":3433735,"artist":"Brahms","title":"Johannes Brahms - academic festival overture, op. 80","duration":623,"url":"https://upload.wikimedia.org/wikipedia/commons/9/9a/Johannes_Brahms_-_academic_festival_overture%2C_op._80.ogg"},{"id":3433786,"artist":"Brahms","title":"Johannes Brahms - concerto in a minor, op. 102 \u0027double concerto\u0027 - ii. andante","duration":467,"url":"https://upload.wikimedia.org/wikipedia/commons/4/47/Johannes_Brahms_-_concerto_in_a_minor%2C_op._102_%27double_concerto%27_-_ii._andante.ogg"},{"id":3433858,"artist":"Brahms","title":"Johannes Brahms - concerto in a minor, op. 102 \u0027double concerto\u0027 - iii. vivace non troppo","duration":526,"url":"https://upload.wikimedia.org/wikipedia/commons/2/29/Johannes_Brahms_-_concerto_in_a_minor%2C_op._102_%27double_concerto%27_-_iii._vivace_non_troppo.ogg"},{"id":3434448,"artist":"Schumann","title":"Robert Schumann - scenes from childhood, op. 15 - i. of foreign lands and peoples","duration":112,"url":"https://upload.wikimedia.org/wikipedia/commons/c/ce/Robert_Schumann_-_scenes_from_childhood%2C_op._15_-_i._of_foreign_lands_and_peoples.ogg"},{"id":3434451,"artist":"Schumann","title":"Robert Schumann - scenes from childhood, op. 15 - ii. a curious story","duration":97,"url":"https://upload.wikimedia.org/wikipedia/commons/2/2d/Robert_Schumann_-_scenes_from_childhood%2C_op._15_-_ii._a_curious_story.ogg"},{"id":3440507,"artist":"Brahms","title":"Johannes Brahms - klavierstucke, op. 118 - ii. intermezzo","duration":328,"url":"https://upload.wikimedia.org/wikipedia/commons/7/7e/Johannes_Brahms_-_klavierstucke%2C_op._118_-_ii._intermezzo.ogg"},{"id":3454889,"artist":"Brahms","title":"Johannes Brahms - concerto in a minor, op. 102 \u0027double concerto\u0027 - i. allegro","duration":985,"url":"https://upload.wikimedia.org/wikipedia/commons/5/52/Johannes_Brahms_-_concerto_in_a_minor%2C_op._102_%27double_concerto%27_-_i._allegro.ogg"},{"id":2993927,"artist":"Beethoven","title":"Ludwig van Beethoven - symphony no. 4 in b flat major, op. 60 - i. adagio - allegro vivace","duration":583,"url":"https://upload.wikimedia.org/wikipedia/commons/6/6c/Ludwig_van_Beethoven_-_symphony_no._4_in_b_flat_major%2C_op._60_-_i._adagio_-_allegro_vivace.ogg"},{"id":2993931,"artist":"Beethoven","title":"Ludwig van Beethoven - symphony no. 4 in b flat major, op. 60 - ii. adagio","duration":613,"url":"https://upload.wikimedia.org/wikipedia/commons/8/8c/Ludwig_van_Beethoven_-_symphony_no._4_in_b_flat_major%2C_op._60_-_ii._adagio.ogg"},{"id":2993936,"artist":"Beethoven","title":"Ludwig van Beethoven - symphony no. 4 in b flat major, op. 60 - iii. allegro vivace","duration":371,"url":"https://upload.wikimedia.org/wikipedia/commons/7/73/Ludwig_van_Beethoven_-_symphony_no._4_in_b_flat_major%2C_op._60_-_iii._allegro_vivace.ogg"},{"id":2993940,"artist":"Beethoven","title":"Ludwig van Beethoven - symphony no. 4 in b flat major, op. 60 - iv. allegro ma non troppo","duration":373,"url":"https://upload.wikimedia.org/wikipedia/commons/9/90/Ludwig_van_Beethoven_-_symphony_no._4_in_b_flat_major%2C_op._60_-_iv._allegro_ma_non_troppo.ogg"},{"id":2993942,"artist":"Beethoven","title":"Ludwig van Beethoven - symphony no. 5 in c minor, op. 67 - i. allegro con brio","duration":500,"url":"https://upload.wikimedia.org/wikipedia/commons/e/e6/Ludwig_van_Beethoven_-_symphony_no._5_in_c_minor%2C_op._67_-_i._allegro_con_brio.ogg"},{"id":2993947,"artist":"Beethoven","title":"Ludwig van Beethoven - symphony no. 5 in c minor, op. 67 - ii. andante con moto","duration":599,"url":"https://upload.wikimedia.org/wikipedia/commons/c/c0/Ludwig_van_Beethoven_-_symphony_no._5_in_c_minor%2C_op._67_-_ii._andante_con_moto.ogg"},{"id":2993953,"artist":"Beethoven","title":"Ludwig van Beethoven - symphony no. 5 in c minor, op. 67 - iii. allegro","duration":336,"url":"https://upload.wikimedia.org/wikipedia/commons/5/5b/Ludwig_van_Beethoven_-_symphony_no._5_in_c_minor%2C_op._67_-_iii._allegro.ogg"},{"id":2993961,"artist":"Beethoven","title":"Ludwig van Beethoven - symphony no. 5 in c minor, op. 67 - iv. allegro","duration":707,"url":"https://upload.wikimedia.org/wikipedia/commons/4/47/Ludwig_van_Beethoven_-_symphony_no._5_in_c_minor%2C_op._67_-_iv._allegro.ogg"},{"id":2993971,"artist":"Beethoven","title":"Ludwig van Beethoven - symphony no. 6 in f major \u0027pastoral\u0027, op. 68 - i. allegro non troppo","duration":566,"url":"https://upload.wikimedia.org/wikipedia/commons/d/d5/Ludwig_van_Beethoven_-_symphony_no._6_in_f_major_%27pastoral%27%2C_op._68_-_i._allegro_non_troppo.ogg"},{"id":2993983,"artist":"Beethoven","title":"Ludwig van Beethoven - symphony no. 6 in f major \u0027pastoral\u0027, op. 68 - ii. andante molto mosso","duration":646,"url":"https://upload.wikimedia.org/wikipedia/commons/a/a9/Ludwig_van_Beethoven_-_symphony_no._6_in_f_major_%27pastoral%27%2C_op._68_-_ii._andante_molto_mosso.ogg"},{"id":2993987,"artist":"Beethoven","title":"Ludwig van Beethoven - symphony no. 6 in f major \u0027pastoral\u0027, op. 68 - iii. allegro","duration":201,"url":"https://upload.wikimedia.org/wikipedia/commons/b/ba/Ludwig_van_Beethoven_-_symphony_no._6_in_f_major_%27pastoral%27%2C_op._68_-_iii._allegro.ogg"},{"id":2993989,"artist":"Beethoven","title":"Ludwig van Beethoven - symphony no. 6 in f major \u0027pastoral\u0027, op. 68 - iv. allegro","duration":220,"url":"https://upload.wikimedia.org/wikipedia/commons/1/15/Ludwig_van_Beethoven_-_symphony_no._6_in_f_major_%27pastoral%27%2C_op._68_-_iv._allegro.ogg"},{"id":2994003,"artist":"Beethoven","title":"Ludwig van Beethoven - symphony no. 6 in f major \u0027pastoral\u0027, op. 68 - v. allegretto","duration":571,"url":"https://upload.wikimedia.org/wikipedia/commons/6/67/Ludwig_van_Beethoven_-_symphony_no._6_in_f_major_%27pastoral%27%2C_op._68_-_v._allegretto.ogg"},{"id":2994012,"artist":"Beethoven","title":"Ludwig van Beethoven - symphony no. 8 in f major, op. 93 - i. allegro vivace e con brio","duration":625,"url":"https://upload.wikimedia.org/wikipedia/commons/2/28/Ludwig_van_Beethoven_-_symphony_no._8_in_f_major%2C_op._93_-_i._allegro_vivace_e_con_brio.ogg"},{"id":2994018,"artist":"Beethoven","title":"Ludwig van Beethoven - symphony no. 8 in f major, op. 93 - ii. allegretto scherzando","duration":271,"url":"https://upload.wikimedia.org/wikipedia/commons/8/89/Ludwig_van_Beethoven_-_symphony_no._8_in_f_major%2C_op._93_-_ii._allegretto_scherzando.ogg"},{"id":2994024,"artist":"Beethoven","title":"Ludwig van Beethoven - symphony no. 8 in f major, op. 93 - iii. tempo di menuetto","duration":298,"url":"https://upload.wikimedia.org/wikipedia/commons/f/fe/Ludwig_van_Beethoven_-_symphony_no._8_in_f_major%2C_op._93_-_iii._tempo_di_menuetto.ogg"},{"id":2994033,"artist":"Beethoven","title":"Ludwig van Beethoven - symphony no. 8 in f major, op. 93 - iv. allegro vivace","duration":475,"url":"https://upload.wikimedia.org/wikipedia/commons/2/2d/Ludwig_van_Beethoven_-_symphony_no._8_in_f_major%2C_op._93_-_iv._allegro_vivace.ogg"},{"id":3433915,"artist":"Beethoven","title":"Ludwig van Beethoven - piano concerto no. 1 in c major, op. 15 - i. allegro con brio","duration":1069,"url":"https://upload.wikimedia.org/wikipedia/commons/6/6f/Ludwig_van_Beethoven_-_piano_concerto_no._1_in_c_major%2C_op._15_-_i._allegro_con_brio.ogg"},{"id":3433949,"artist":"Beethoven","title":"Ludwig van Beethoven - piano concerto no. 1 in c major, op. 15 - ii. largo","duration":594,"url":"https://upload.wikimedia.org/wikipedia/commons/b/b4/Ludwig_van_Beethoven_-_piano_concerto_no._1_in_c_major%2C_op._15_-_ii._largo.ogg"},{"id":3433963,"artist":"Beethoven","title":"Ludwig van Beethoven - piano concerto no. 1 in c major, op. 15 - iii. rondo (allegro scherzando)","duration":539,"url":"https://upload.wikimedia.org/wikipedia/commons/c/c4/Ludwig_van_Beethoven_-_piano_concerto_no._1_in_c_major%2C_op._15_-_iii._rondo_%28allegro_scherzando%29.ogg"},{"id":3433980,"artist":"Beethoven","title":"Ludwig van Beethoven - sonata \u0027waldstein\u0027, op. 53 - ii. introduzione- adagio molto","duration":206,"url":"https://upload.wikimedia.org/wikipedia/commons/8/8f/Ludwig_van_Beethoven_-_sonata_%27waldstein%27%2C_op._53_-_ii._introduzione-_adagio_molto.ogg"},{"id":3434016,"artist":"Beethoven","title":"Ludwig van Beethoven - sonata \u0027waldstein\u0027, op. 53 - iii. rondo- allegretto moderato","duration":579,"url":"https://upload.wikimedia.org/wikipedia/commons/8/85/Ludwig_van_Beethoven_-_sonata_%27waldstein%27%2C_op._53_-_iii._rondo-_allegretto_moderato.ogg"},{"id":3434027,"artist":"Beethoven","title":"Ludwig van Beethoven - sonata no. 14 in c sharp minor \u0027moonlight\u0027, op. 27 no. 2 - i. adagio sostenuto","duration":336,"url":"https://upload.wikimedia.org/wikipedia/commons/4/48/Ludwig_van_Beethoven_-_sonata_no._14_in_c_sharp_minor_%27moonlight%27%2C_op._27_no._2_-_i._adagio_sostenuto.ogg"},{"id":3434039,"artist":"Beethoven","title":"Ludwig van Beethoven - sonata no. 15 in d major, op. 28 \u0027pastorale\u0027 - i. allegro","duration":398,"url":"https://upload.wikimedia.org/wikipedia/commons/5/54/Ludwig_van_Beethoven_-_sonata_no._15_in_d_major%2C_op._28_%27pastorale%27_-_i._allegro.ogg"},{"id":3434052,"artist":"Beethoven","title":"Ludwig van Beethoven - sonata no. 15 in d major, op. 28 \u0027pastorale\u0027 - ii. andante(1)","duration":423,"url":"https://upload.wikimedia.org/wikipedia/commons/2/23/Ludwig_van_Beethoven_-_sonata_no._15_in_d_major%2C_op._28_%27pastorale%27_-_ii._andante%281%29.ogg"},{"id":3434061,"artist":"Beethoven","title":"Ludwig van Beethoven - sonata no. 15 in d major, op. 28 \u0027pastorale\u0027 - ii. andante","duration":438,"url":"https://upload.wikimedia.org/wikipedia/commons/4/49/Ludwig_van_Beethoven_-_sonata_no._15_in_d_major%2C_op._28_%27pastorale%27_-_ii._andante.ogg"},{"id":3434067,"artist":"Beethoven","title":"Ludwig van Beethoven - sonata no. 15 in d major, op. 28 \u0027pastorale\u0027 - iii. scherzo. allegro vivace","duration":119,"url":"https://upload.wikimedia.org/wikipedia/commons/e/e6/Ludwig_van_Beethoven_-_sonata_no._15_in_d_major%2C_op._28_%27pastorale%27_-_iii._scherzo._allegro_vivace.ogg"},{"id":3434072,"artist":"Beethoven","title":"Ludwig van Beethoven - sonata no. 15 in d major, op. 28 \u0027pastorale\u0027 - iv. rondo. allegro, ma non troppo","duration":297,"url":"https://upload.wikimedia.org/wikipedia/commons/c/c6/Ludwig_van_Beethoven_-_sonata_no._15_in_d_major%2C_op._28_%27pastorale%27_-_iv._rondo._allegro%2C_ma_non_troppo.ogg"},{"id":3434084,"artist":"Beethoven","title":"Ludwig van Beethoven - sonata no. 21 in c major \u0027waldstein\u0027, op. 53 - i. allegro con br","duration":650,"url":"https://upload.wikimedia.org/wikipedia/commons/3/38/Ludwig_van_Beethoven_-_sonata_no._21_in_c_major_%27waldstein%27%2C_op._53_-_i._allegro_con_br.ogg"},{"id":3434091,"artist":"Beethoven","title":"Ludwig van Beethoven - sonata no. 31 in a flat major, op. 110 - i. moderato cantabile m","duration":503,"url":"https://upload.wikimedia.org/wikipedia/commons/6/6f/Ludwig_van_Beethoven_-_sonata_no._31_in_a_flat_major%2C_op._110_-_i._moderato_cantabile_m.ogg"},{"id":3434104,"artist":"Beethoven","title":"Ludwig van Beethoven - sonata no. 31 in a flat major, op. 110 - i. moderato cantabile molto espressivo","duration":397,"url":"https://upload.wikimedia.org/wikipedia/commons/e/e7/Ludwig_van_Beethoven_-_sonata_no._31_in_a_flat_major%2C_op._110_-_i._moderato_cantabile_molto_espressivo.ogg"},{"id":3434105,"artist":"Beethoven","title":"Ludwig van Beethoven - sonata no. 31 in a flat major, op. 110 - ii. allegro molto","duration":146,"url":"https://upload.wikimedia.org/wikipedia/commons/d/df/Ludwig_van_Beethoven_-_sonata_no._31_in_a_flat_major%2C_op._110_-_ii._allegro_molto.ogg"},{"id":3434134,"artist":"Beethoven","title":"Ludwig van Beethoven - sonata no. 31 in a flat major, op. 110 - iii. adagio, ma non troppo","duration":807,"url":"https://upload.wikimedia.org/wikipedia/commons/3/3f/Ludwig_van_Beethoven_-_sonata_no._31_in_a_flat_major%2C_op._110_-_iii._adagio%2C_ma_non_troppo.ogg"},{"id":3434462,"artist":"Schumann","title":"Robert Schumann - scenes from childhood, op. 15 - vii. dreaming","duration":203,"url":"https://upload.wikimedia.org/wikipedia/commons/0/06/Robert_Schumann_-_scenes_from_childhood%2C_op._15_-_vii._dreaming.ogg"},{"id":3434469,"artist":"Schumann","title":"Robert Schumann - scenes from childhood, op. 15 - x. almost too serious","duration":117,"url":"https://upload.wikimedia.org/wikipedia/commons/5/5a/Robert_Schumann_-_scenes_from_childhood%2C_op._15_-_x._almost_too_serious.ogg"},{"id":3434470,"artist":"Schumann","title":"Robert Schumann - scenes from childhood, op. 15 - xi. frightening","duration":123,"url":"https://upload.wikimedia.org/wikipedia/commons/f/f9/Robert_Schumann_-_scenes_from_childhood%2C_op._15_-_xi._frightening.ogg"},{"id":3434473,"artist":"Schumann","title":"Robert Schumann - scenes from childhood, op. 15 - xii. child falling asleep","duration":121,"url":"https://upload.wikimedia.org/wikipedia/commons/f/fa/Robert_Schumann_-_scenes_from_childhood%2C_op._15_-_xii._child_falling_asleep.ogg"},{"id":3434476,"artist":"Schumann","title":"Robert Schumann - scenes from childhood, op. 15 - xiii. the poet speaks","duration":165,"url":"https://upload.wikimedia.org/wikipedia/commons/4/42/Robert_Schumann_-_scenes_from_childhood%2C_op._15_-_xiii._the_poet_speaks.ogg"},{"id":3455253,"artist":"Beethoven","title":"Ludwig van Beethoven - wind sextet in e flat, op. 71 - i. adagio - allegro","duration":405,"url":"https://upload.wikimedia.org/wikipedia/commons/0/03/Ludwig_van_Beethoven_-_wind_sextet_in_e_flat%2C_op._71_-_i._adagio_-_allegro.ogg"},{"id":3455275,"artist":"Beethoven","title":"Ludwig van Beethoven - wind sextet in e flat, op. 71 - ii. adagio","duration":228,"url":"https://upload.wikimedia.org/wikipedia/commons/4/46/Ludwig_van_Beethoven_-_wind_sextet_in_e_flat%2C_op._71_-_ii._adagio.ogg"},{"id":3455353,"artist":"Beethoven","title":"Ludwig van Beethoven - wind sextet in e flat, op. 71 - iii. menuetto - quasi allegretto","duration":139,"url":"https://upload.wikimedia.org/wikipedia/commons/2/24/Ludwig_van_Beethoven_-_wind_sextet_in_e_flat%2C_op._71_-_iii._menuetto_-_quasi_allegretto.ogg"},{"id":3455372,"artist":"Beethoven","title":"Ludwig van Beethoven - wind sextet in e flat, op. 71 - iv. rondo - allegro","duration":228,"url":"https://upload.wikimedia.org/wikipedia/commons/b/bf/Ludwig_van_Beethoven_-_wind_sextet_in_e_flat%2C_op._71_-_iv._rondo_-_allegro.ogg"},{"id":99399573,"artist":"Mahler","title":"Mahler Symphony No.4 in G major 1. Badachtig Nicht ellen (Mahler)","duration":907,"url":"https://upload.wikimedia.org/wikipedia/commons/5/5d/Mahler_Symphony_No.4_in_G_major_1._Badachtig_Nicht_ellen_%28Mahler%29_European_Archive.ogg"},{"id":3434175,"artist":"Mussorgsky","title":"Modest Mussorgsky - night on bald mountain","duration":733,"url":"https://upload.wikimedia.org/wikipedia/commons/c/ca/Modest_Mussorgsky_-_night_on_bald_mountain.ogg"},{"id":3434177,"artist":"Mussorgsky","title":"Modest Mussorgsky - pictures at an exhibition - cum mortuis in lingua mortua - andante non troppo, con lamento","duration":111,"url":"https://upload.wikimedia.org/wikipedia/commons/9/9a/Modest_Mussorgsky_-_pictures_at_an_exhibition_-_cum_mortuis_in_lingua_mortua_-_andante_non_troppo%2C_con_lamento.ogg"},{"id":3434183,"artist":"Mussorgsky","title":"Modest Mussorgsky - pictures at an exhibition - i. gnomus - vivo","duration":162,"url":"https://upload.wikimedia.org/wikipedia/commons/e/e4/Modest_Mussorgsky_-_pictures_at_an_exhibition_-_i._gnomus_-_vivo.ogg"},{"id":3434188,"artist":"Mussorgsky","title":"Modest Mussorgsky - pictures at an exhibition - ii. il vecchio castello - andante","duration":285,"url":"https://upload.wikimedia.org/wikipedia/commons/5/5f/Modest_Mussorgsky_-_pictures_at_an_exhibition_-_ii._il_vecchio_castello_-_andante.ogg"},{"id":3434194,"artist":"Mussorgsky","title":"Modest Mussorgsky - pictures at an exhibition - iv. bydlo - sempre moderato, pesante","duration":139,"url":"https://upload.wikimedia.org/wikipedia/commons/a/a9/Modest_Mussorgsky_-_pictures_at_an_exhibition_-_iv._bydlo_-_sempre_moderato%2C_pesante.ogg"},{"id":7849344,"artist":"Beethoven","title":"Minuet in G (Beethoven), piano","duration":144,"url":"https://upload.wikimedia.org/wikipedia/commons/d/db/Minuet_in_G_%28Beethoven%29%2C_piano.ogg"},{"id":99399572,"artist":"Mahler","title":"Mahler Symphony No.4 in G major 2. In gemachlicher Bewegung (Mahler)","duration":513,"url":"https://upload.wikimedia.org/wikipedia/commons/9/91/Mahler_Symphony_No.4_in_G_major_2._In_gemachlicher_Bewegung_%28Mahler%29_European_Archive.ogg"},{"id":99399574,"artist":"Mahler","title":"Mahler Symphony No.4 in G major 4. Sehr behaglich (Mahler)","duration":520,"url":"https://upload.wikimedia.org/wikipedia/commons/c/c9/Mahler_Symphony_No.4_in_G_major_4._Sehr_behaglich_%28Mahler%29_European_Archive.ogg"},{"id":99399582,"artist":"Mahler","title":"Mahler Symphony No.4 in G major 3. Ruhevoil (Mahler)","duration":1213,"url":"https://upload.wikimedia.org/wikipedia/commons/c/c2/Mahler_Symphony_No.4_in_G_major_3._Ruhevoil_%28Mahler%29_European_Archive.ogg"},{"id":3434199,"artist":"Mussorgsky","title":"Modest Mussorgsky - pictures at an exhibition - ix. la cabane sur des pattes de poule - allegro con brio, feroce - andante mosso - allegro molto","duration":212,"url":"https://upload.wikimedia.org/wikipedia/commons/7/79/Modest_Mussorgsky_-_pictures_at_an_exhibition_-_ix._la_cabane_sur_des_pattes_de_poule_-_allegro_con_brio%2C_feroce_-_andante_mosso_-_allegro_molto.ogg"},{"id":3434201,"artist":"Mussorgsky","title":"Modest Mussorgsky - pictures at an exhibition - promenade - allegro giusto, nel modo russico senza allegrezza, ma","duration":101,"url":"https://upload.wikimedia.org/wikipedia/commons/c/c2/Modest_Mussorgsky_-_pictures_at_an_exhibition_-_promenade_-_allegro_giusto%2C_nel_modo_russico_senza_allegrezza%2C_ma.ogg"},{"id":3434210,"artist":"Mussorgsky","title":"Modest Mussorgsky - pictures at an exhibition - vi. samuel goldenberg and schmuyle - andante","duration":128,"url":"https://upload.wikimedia.org/wikipedia/commons/c/c3/Modest_Mussorgsky_-_pictures_at_an_exhibition_-_vi._samuel_goldenberg_and_schmuyle_-_andante.ogg"},{"id":3434211,"artist":"Mussorgsky","title":"Modest Mussorgsky - pictures at an exhibition - vii. limoges. le marche - allegretto vivo, sempre scherzando","duration":100,"url":"https://upload.wikimedia.org/wikipedia/commons/7/7c/Modest_Mussorgsky_-_pictures_at_an_exhibition_-_vii._limoges._le_marche_-_allegretto_vivo%2C_sempre_scherzando.ogg"},{"id":3434216,"artist":"Mussorgsky","title":"Modest Mussorgsky - pictures at an exhibition - viii. catacombae. sepulcrum romanum - largo","duration":113,"url":"https://upload.wikimedia.org/wikipedia/commons/0/08/Modest_Mussorgsky_-_pictures_at_an_exhibition_-_viii._catacombae._sepulcrum_romanum_-_largo.ogg"},{"id":3434271,"artist":"Mussorgsky","title":"Modest Mussorgsky - pictures at an exhibition - x. la grande porte de kiev - allegro alla breve. maestoso. con grandezza","duration":328,"url":"https://upload.wikimedia.org/wikipedia/commons/b/be/Modest_Mussorgsky_-_pictures_at_an_exhibition_-_x._la_grande_porte_de_kiev_-_allegro_alla_breve._maestoso._con_grandezza.ogg"},{"id":30495611,"artist":"Mozart","title":"Mozart - Serenade No. 13 for strings in G major, K. 525 - Romanze","duration":266,"url":"https://upload.wikimedia.org/wikipedia/commons/4/40/Mozart_-_Serenade_No._13_for_strings_in_G_major%2C_K._525_-_Romanze.ogg"},{"id":99408853,"artist":"Mozart","title":"Mozart Concerto No.5 in D major I. Allegro Candenza by Mozart (Mozart)","duration":541,"url":"https://upload.wikimedia.org/wikipedia/commons/1/17/Mozart_Concerto_No.5_in_D_major_I._Allegro_Candenza_by_Mozart_%28Mozart%29_European_Archive.ogg"},{"id":99408854,"artist":"Mozart","title":"Mozart Concerto No.5 in D major II. Andante ma un poco Adagio (Mozart)","duration":555,"url":"https://upload.wikimedia.org/wikipedia/commons/4/44/Mozart_Concerto_No.5_in_D_major_II._Andante_ma_un_poco_Adagio_%28Mozart%29_European_Archive.ogg"},{"id":99408855,"artist":"Mozart","title":"Mozart Concerto No.5 in D major III. Allegro Candenza by Balsam (Mozart)","duration":287,"url":"https://upload.wikimedia.org/wikipedia/commons/b/b9/Mozart_Concerto_No.5_in_D_major_III._Allegro_Candenza_by_Balsam_%28Mozart%29_European_Archive.ogg"},{"id":99410527,"artist":"Mozart","title":"Mozart Concerto pour piano No.19 F major II. Allegratta (Mozart)","duration":545,"url":"https://upload.wikimedia.org/wikipedia/commons/2/24/Mozart_Concerto_pour_piano_No.19_F_major_II._Allegratta_%28Mozart%29_European_Archive.ogg"},{"id":99410528,"artist":"Mozart","title":"Mozart Concerto pour piano No.19 F major I. Allegro (Mozart)","duration":736,"url":"https://upload.wikimedia.org/wikipedia/commons/4/45/Mozart_Concerto_pour_piano_No.19_F_major_I._Allegro_%28Mozart%29_European_Archive.ogg"},{"id":99410932,"artist":"Mozart","title":"Mozart Concerto No.6 in B flat major I. Allegro operto (Mozart)","duration":460,"url":"https://upload.wikimedia.org/wikipedia/commons/b/bd/Mozart_Concerto_No.6_in_B_flat_major_I._Allegro_operto_%28Mozart%29_European_Archive.ogg"},{"id":99410933,"artist":"Mozart","title":"Mozart Concerto No.6 in B flat major II. Andante un poco adagio (Mozart)","duration":370,"url":"https://upload.wikimedia.org/wikipedia/commons/0/0b/Mozart_Concerto_No.6_in_B_flat_major_II._Andante_un_poco_adagio_%28Mozart%29_European_Archive.ogg"},{"id":99410935,"artist":"Mozart","title":"Mozart Concerto No.6 in B flat major III. Rondo allegro (Mozart)","duration":470,"url":"https://upload.wikimedia.org/wikipedia/commons/9/9f/Mozart_Concerto_No.6_in_B_flat_major_III._Rondo_allegro_%28Mozart%29_European_Archive.ogg"},{"id":99412929,"artist":"Mozart","title":"Mozart - Concerto No.2 in B flat major - III. Molto allegro","duration":223,"url":"https://upload.wikimedia.org/wikipedia/commons/3/3b/Mozart_-_Concerto_No.2_in_B_flat_major_-_III._Molto_allegro.ogg"},{"id":99412930,"artist":"Mozart","title":"Mozart Concerto No.2 in B flat major I. Allegro spiritoso (Mozart)","duration":306,"url":"https://upload.wikimedia.org/wikipedia/commons/d/d2/Mozart_Concerto_No.2_in_B_flat_major_I._Allegro_spiritoso_%28Mozart%29_European_Archive.ogg"},{"id":99412931,"artist":"Mozart","title":"Mozart Concerto No.2 in B flat major II. Andante (Mozart)","duration":328,"url":"https://upload.wikimedia.org/wikipedia/commons/1/14/Mozart_Concerto_No.2_in_B_flat_major_II._Andante_%28Mozart%29_European_Archive.ogg"},{"id":99414084,"artist":"Mozart","title":"Mozart Concerto No.1 in F major III. Rondo (Mozart)","duration":283,"url":"https://upload.wikimedia.org/wikipedia/commons/d/db/Mozart_Concerto_No.1_in_F_major_III._Rondo_%28Mozart%29_European_Archive.ogg"},{"id":99414086,"artist":"Mozart","title":"Mozart Concerto No.1 in F major II. Andante (Mozart)","duration":283,"url":"https://upload.wikimedia.org/wikipedia/commons/8/81/Mozart_Concerto_No.1_in_F_major_II._Andante_%28Mozart%29_European_Archive.ogg"},{"id":99414087,"artist":"Mozart","title":"Mozart Concerto No.1 in F major I. Allegro (Mozart)","duration":334,"url":"https://upload.wikimedia.org/wikipedia/commons/f/f4/Mozart_Concerto_No.1_in_F_major_I._Allegro_%28Mozart%29_European_Archive.ogg"},{"id":99414579,"artist":"Mozart","title":"Mozart Concerto No.16 in D for piano III. Allegro di molto (Mozart)","duration":355,"url":"https://upload.wikimedia.org/wikipedia/commons/4/4d/Mozart_Concerto_No.16_in_D_for_piano_III._Allegro_di_molto_%28Mozart%29_European_Archive.ogg"},{"id":99414583,"artist":"Mozart","title":"Mozart Concerto No.16 in D for piano I. Allegro assai (Mozart)","duration":585,"url":"https://upload.wikimedia.org/wikipedia/commons/a/af/Mozart_Concerto_No.16_in_D_for_piano_I._Allegro_assai_%28Mozart%29_European_Archive.ogg"},{"id":99414584,"artist":"Mozart","title":"Mozart Concerto No.16 in D for piano II. Andante (Mozart)","duration":400,"url":"https://upload.wikimedia.org/wikipedia/commons/2/2b/Mozart_Concerto_No.16_in_D_for_piano_II._Andante_%28Mozart%29_European_Archive.ogg"},{"id":99400704,"artist":"Mozart","title":"Mozart Symphony No.19 in E flat major II. Andantino grazioso (Mozart)","duration":204,"url":"https://upload.wikimedia.org/wikipedia/commons/0/0e/Mozart_Symphony_No.19_in_E_flat_major_II._Andantino_grazioso_%28Mozart%29_European_Archive.ogg"},{"id":99400705,"artist":"Mozart","title":"Mozart Symphony No.19 in E flat major III. Menuetto (Mozart)","duration":218,"url":"https://upload.wikimedia.org/wikipedia/commons/8/85/Mozart_Symphony_No.19_in_E_flat_major_III._Menuetto_%28Mozart%29_European_Archive.ogg"},{"id":99400707,"artist":"Mozart","title":"Mozart Symphony No.19 in E flat major I. Allegro (Mozart)","duration":242,"url":"https://upload.wikimedia.org/wikipedia/commons/0/0f/Mozart_Symphony_No.19_in_E_flat_major_I._Allegro_%28Mozart%29_European_Archive.ogg"},{"id":99400716,"artist":"Mozart","title":"Mozart Symphony No.19 in E flat major IV. Allegro (Mozart)","duration":273,"url":"https://upload.wikimedia.org/wikipedia/commons/d/d6/Mozart_Symphony_No.19_in_E_flat_major_IV._Allegro_%28Mozart%29_European_Archive.ogg"},{"id":99400906,"artist":"Mozart","title":"Mozart Symphony No.34 C major I. Allegro vivace (Mozart)","duration":440,"url":"https://upload.wikimedia.org/wikipedia/commons/b/b2/Mozart_Symphony_No.34_C_major_I._Allegro_vivace_%28Mozart%29_European_Archive.ogg"},{"id":99400907,"artist":"Mozart","title":"Mozart Symphony No.34 C major II. Andante di molto (Mozart)","duration":421,"url":"https://upload.wikimedia.org/wikipedia/commons/4/4a/Mozart_Symphony_No.34_C_major_II._Andante_di_molto_%28Mozart%29_European_Archive.ogg"},{"id":99400908,"artist":"Mozart","title":"Mozart Symphony No.34 C major III. Finale (Allegro vivace) (Mozart)","duration":247,"url":"https://upload.wikimedia.org/wikipedia/commons/f/f7/Mozart_Symphony_No.34_C_major_III._Finale_%28Allegro_vivace%29_%28Mozart%29_European_Archive.ogg"},{"id":99410529,"artist":"Mozart","title":"Mozart Concerto pour piano No.19 F major III. Allegro Assai (Mozart)","duration":432,"url":"https://upload.wikimedia.org/wikipedia/commons/4/4c/Mozart_Concerto_pour_piano_No.19_F_major_III._Allegro_Assai_%28Mozart%29_European_Archive.ogg"},{"id":99412326,"artist":"Mozart","title":"Mozart Piano Concerto No. 15 in B flat major K450 I. Allegro (Mozart)","duration":668,"url":"https://upload.wikimedia.org/wikipedia/commons/f/f0/Mozart_Piano_Concerto_No._15_in_B_flat_major_K450_I._Allegro_%28Mozart%29_European_Archive.ogg"},{"id":99412327,"artist":"Mozart","title":"Mozart Piano Concerto No. 15 in B flat major K450 III. Allegro (Mozart)","duration":521,"url":"https://upload.wikimedia.org/wikipedia/commons/e/e8/Mozart_Piano_Concerto_No._15_in_B_flat_major_K450_III._Allegro_%28Mozart%29_European_Archive.ogg"},{"id":99412328,"artist":"Mozart","title":"Mozart Piano Concerto No. 15 in B flat major K450 II. Andante (Mozart)","duration":392,"url":"https://upload.wikimedia.org/wikipedia/commons/e/eb/Mozart_Piano_Concerto_No._15_in_B_flat_major_K450_II._Andante_%28Mozart%29_European_Archive.ogg"},{"id":146516096,"artist":"Mozart","title":"Mozart K525 Serenade in G Major 1 - Allegro","duration":253,"url":"https://upload.wikimedia.org/wikipedia/commons/6/68/Mozart_K525_Serenade_in_G_Major_1_-_Allegro.ogg"},{"id":146516097,"artist":"Mozart","title":"Mozart K525 Serenade in G Major 3 - Minuet","duration":123,"url":"https://upload.wikimedia.org/wikipedia/commons/a/a0/Mozart_K525_Serenade_in_G_Major_3_-_Minuet.ogg"},{"id":146516098,"artist":"Mozart","title":"Mozart K525 Serenade in G Major 4 - Rondo","duration":194,"url":"https://upload.wikimedia.org/wikipedia/commons/3/3b/Mozart_K525_Serenade_in_G_Major_4_-_Rondo.ogg"},{"id":146516099,"artist":"Mozart","title":"Mozart K525 Serenade in G Major 2 - Romance","duration":266,"url":"https://upload.wikimedia.org/wikipedia/commons/b/be/Mozart_K525_Serenade_in_G_Major_2_-_Romance.ogg"},{"id":99400282,"artist":"Tchaikovsky","title":"P.I. Tchalkovsky Symphony No.4 in F Minor Op.36 II. Andantino (Tchaikovsky)","duration":547,"url":"https://upload.wikimedia.org/wikipedia/commons/9/97/P.I._Tchalkovsky_Symphony_No.4_in_F_Minor_Op.36_II._Andantino_%28Tchaikovsky%29_European_Archive.ogg"},{"id":99400283,"artist":"Tchaikovsky","title":"P.I. Tchaikovsky Symphony No.4 in F minor Op.36 III. Scherzo (Tchaikovsky)","duration":344,"url":"https://upload.wikimedia.org/wikipedia/commons/f/f6/P.I._Tchaikovsky_Symphony_No.4_in_F_minor_Op.36_III._Scherzo_%28Tchaikovsky%29_European_Archive.ogg"},{"id":99400284,"artist":"Tchaikovsky","title":"P.I. Tchalkovsky Symphony No.4 in F Minor Op.36 IV. Finale Allegro con fuocco (Tchaikovsky)","duration":527,"url":"https://upload.wikimedia.org/wikipedia/commons/5/5e/P.I._Tchalkovsky_Symphony_No.4_in_F_Minor_Op.36_IV._Finale_Allegro_con_fuocco_%28Tchaikovsky%29_European_Archive.ogg"},{"id":99400286,"artist":"Tchaikovsky","title":"P.I. Tchalkovsky Symphony No.4 in F Minor Op.36 I. Andante sossenuto (Tchaikovsky)","duration":1052,"url":"https://upload.wikimedia.org/wikipedia/commons/d/dc/P.I._Tchalkovsky_Symphony_No.4_in_F_Minor_Op.36_I._Andante_sossenuto_%28Tchaikovsky%29_European_Archive.ogg"},{"id":99427597,"artist":"Mozart","title":"Oboe Concerto in C K.314 271k III. Rondo Allegro (Mozart)","duration":352,"url":"https://upload.wikimedia.org/wikipedia/commons/0/00/Oboe_Concerto_in_C_K.314_271k_III._Rondo_Allegro_%28Mozart%29_European_Archive.ogg"},{"id":99427599,"artist":"Mozart","title":"Oboe Concerto in C K.314 271k I. Allegro (Mozart)","duration":462,"url":"https://upload.wikimedia.org/wikipedia/commons/7/7d/Oboe_Concerto_in_C_K.314_271k_I._Allegro_%28Mozart%29_European_Archive.ogg"},{"id":99427622,"artist":"Mozart","title":"Oboe Concerto in C K.314 271k II. Andantino (Mozart)","duration":437,"url":"https://upload.wikimedia.org/wikipedia/commons/8/86/Oboe_Concerto_in_C_K.314_271k_II._Andantino_%28Mozart%29_European_Archive.ogg"},{"id":3432863,"artist":"Smetana","title":"Bedrich Smetana - ma vlast - iii. sarka","duration":668,"url":"https://upload.wikimedia.org/wikipedia/commons/6/6b/Bedrich_Smetana_-_ma_vlast_-_iii._sarka.ogg"},{"id":3434415,"artist":"Tchaikovsky","title":"Pyotr Ilyich Tchaikovsky - 1812 overture","duration":999,"url":"https://upload.wikimedia.org/wikipedia/commons/0/04/Pyotr_Ilyich_Tchaikovsky_-_1812_overture.ogg"},{"id":3434431,"artist":"Tchaikovsky","title":"Pyotr Ilyich Tchaikovsky - romeo and juliet- overture-fantasy","duration":1112,"url":"https://upload.wikimedia.org/wikipedia/commons/a/a9/Pyotr_Ilyich_Tchaikovsky_-_romeo_and_juliet-_overture-fantasy.ogg"},{"id":3434445,"artist":"Wagner","title":"Richard Wagner - die meistersinger von nurnberg - overture","duration":696,"url":"https://upload.wikimedia.org/wikipedia/commons/a/a2/Richard_Wagner_-_die_meistersinger_von_nurnberg_-_overture.ogg"},{"id":22200206,"artist":"Tchaikovsky","title":"Tchaikovsky, Symphony No. 6 in B minor, Op. 74, \u0027Pathetique\u0027 - II. Allegro con gracia","duration":496,"url":"https://upload.wikimedia.org/wikipedia/commons/a/aa/Tchaikovsky%2C_Symphony_No._6_in_B_minor%2C_Op._74%2C_%27Pathetique%27_-_II._Allegro_con_gracia.ogg"},{"id":22213148,"artist":"Tchaikovsky","title":"Tchaikovsky, Symphony No. 6 In B Minor, Op. 74, \u0027Pathetique\u0027 - I. Adagio, Allegro Non Troppo","duration":1051,"url":"https://upload.wikimedia.org/wikipedia/commons/b/b7/Tchaikovsky%2C_Symphony_No._6_In_B_Minor%2C_Op._74%2C_%27Pathetique%27_-_I._Adagio%2C_Allegro_Non_Troppo.ogg"},{"id":22213228,"artist":"Tchaikovsky","title":"Tchaikovsky, Symphony No. 6 in B minor, Op. 74, \u0027Pathetique\u0027 - III. Allegro molto vivace","duration":593,"url":"https://upload.wikimedia.org/wikipedia/commons/c/c4/Tchaikovsky%2C_Symphony_No._6_in_B_minor%2C_Op._74%2C_%27Pathetique%27_-_III._Allegro_molto_vivace.ogg"},{"id":22213325,"artist":"Tchaikovsky","title":"Tchaikovsky, Symphony No. 6 in B minor, Op. 74, \u0027Pathetique\u0027 - IV. Finale Adagio lamentoso","duration":619,"url":"https://upload.wikimedia.org/wikipedia/commons/e/e8/Tchaikovsky%2C_Symphony_No._6_in_B_minor%2C_Op._74%2C_%27Pathetique%27_-_IV._Finale_Adagio_lamentoso.ogg"},{"id":43663428,"artist":"Tchaikovsky","title":"Tchaikovsky - Swan Lake Op.20 - Act I Intro","duration":1130,"url":"https://upload.wikimedia.org/wikipedia/commons/4/4f/Tchaikovsky_-_Swan_Lake_Op.20_-_Act_I_Intro.ogg"},{"id":43663549,"artist":"Tchaikovsky","title":"Tchaikovsky - Swan Lake Op.20 - Act II Concl","duration":369,"url":"https://upload.wikimedia.org/wikipedia/commons/8/81/Tchaikovsky_-_Swan_Lake_Op.20_-_Act_II_Concl.ogg"},{"id":43663651,"artist":"Tchaikovsky","title":"Tchaikovsky - Swan Lake Op.20 - Act II Pt.1","duration":250,"url":"https://upload.wikimedia.org/wikipedia/commons/8/82/Tchaikovsky_-_Swan_Lake_Op.20_-_Act_II_Pt.1.ogg"},{"id":43664087,"artist":"Tchaikovsky","title":"Tchaikovsky - Swan Lake Op.20 - Act III Concl, Allegro","duration":1432,"url":"https://upload.wikimedia.org/wikipedia/commons/2/2b/Tchaikovsky_-_Swan_Lake_Op.20_-_Act_III_Concl%2C_Allegro.ogg"},{"id":43664337,"artist":"Tchaikovsky","title":"Tchaikovsky - Swan Lake Op.20 - Act III Pt.1","duration":903,"url":"https://upload.wikimedia.org/wikipedia/commons/b/b4/Tchaikovsky_-_Swan_Lake_Op.20_-_Act_III_Pt.1.ogg"},{"id":43664557,"artist":"Tchaikovsky","title":"Tchaikovsky - Swan Lake Op.20 - Act IV Intro","duration":1262,"url":"https://upload.wikimedia.org/wikipedia/commons/5/51/Tchaikovsky_-_Swan_Lake_Op.20_-_Act_IV_Intro.ogg"},{"id":46402718,"artist":"Tchaikovsky","title":"Tchaikovsky - Symphony No.5, E minor, Op.64 - van Kempen - I Andante II Andante","duration":1337,"url":"https://upload.wikimedia.org/wikipedia/commons/9/9f/Tchaikovsky_-_Symphony_No.5%2C_E_minor%2C_Op.64_-_van_Kempen_-_I_Andante_II_Andante.ogg"},{"id":46402719,"artist":"Tchaikovsky","title":"Tchaikovsky - Symphony No.5, E minor, Op.64 - van Kempen - III Allegro IV Andante","duration":1261,"url":"https://upload.wikimedia.org/wikipedia/commons/a/a0/Tchaikovsky_-_Symphony_No.5%2C_E_minor%2C_Op.64_-_van_Kempen_-_III_Allegro_IV_Andante.ogg"},{"id":99400397,"artist":"Tchaikovsky","title":"Tchaikovsky Symphony No.3 in D major III. Andante (Tchaikovsky)","duration":467,"url":"https://upload.wikimedia.org/wikipedia/commons/9/97/Tchaikovsky_Symphony_No.3_in_D_major_III._Andante_%28Tchaikovsky%29_European_Archive.ogg"},{"id":99400398,"artist":"Tchaikovsky","title":"Tchaikovsky Symphony No.3 in D major II. Alla Tedesca (Tchaikovsky)","duration":429,"url":"https://upload.wikimedia.org/wikipedia/commons/f/f2/Tchaikovsky_Symphony_No.3_in_D_major_II._Alla_Tedesca_%28Tchaikovsky%29_European_Archive.ogg"},{"id":99400404,"artist":"Tchaikovsky","title":"Tchaikovsky Symphony No.3 in D major I. Allegro (Tchaikovsky)","duration":828,"url":"https://upload.wikimedia.org/wikipedia/commons/7/7c/Tchaikovsky_Symphony_No.3_in_D_major_I._Allegro_%28Tchaikovsky%29_European_Archive.ogg"},{"id":99400407,"artist":"Tchaikovsky","title":"Tchaikovsky Symphony No.3 in D major IV. Scherzo Allegro vivo (Tchaikovsky)","duration":332,"url":"https://upload.wikimedia.org/wikipedia/commons/0/06/Tchaikovsky_Symphony_No.3_in_D_major_IV._Scherzo_Allegro_vivo_%28Tchaikovsky%29_European_Archive.ogg"},{"id":99400412,"artist":"Tchaikovsky","title":"Tchaikovsky Symphony No.3 in D major V. Finale Allegro con fuoco (Tchaikovsky)","duration":487,"url":"https://upload.wikimedia.org/wikipedia/commons/9/97/Tchaikovsky_Symphony_No.3_in_D_major_V._Finale_Allegro_con_fuoco_%28Tchaikovsky%29_European_Archive.ogg"},{"id":99400849,"artist":"Mozart","title":"Symphony No.18 in F Major K. 130 II. Andantino grazioso (Mozart)","duration":199,"url":"https://upload.wikimedia.org/wikipedia/commons/3/3e/Symphony_No.18_in_F_Major_K._130_II._Andantino_grazioso_%28Mozart%29_European_Archive.ogg"},{"id":99400851,"artist":"Mozart","title":"Symphony No.18 in F Major K. 130 III. Menuetto (Mozart)","duration":132,"url":"https://upload.wikimedia.org/wikipedia/commons/f/fb/Symphony_No.18_in_F_Major_K._130_III._Menuetto_%28Mozart%29_European_Archive.ogg"},{"id":99400852,"artist":"Mozart","title":"Symphony No.18 in F Major K. 130 I. Allegro (Mozart)","duration":230,"url":"https://upload.wikimedia.org/wikipedia/commons/7/72/Symphony_No.18_in_F_Major_K._130_I._Allegro_%28Mozart%29_European_Archive.ogg"},{"id":99400853,"artist":"Mozart","title":"Symphony No.18 in F Major K. 130 IV. Allegro molto (Mozart)","duration":275,"url":"https://upload.wikimedia.org/wikipedia/commons/7/79/Symphony_No.18_in_F_Major_K._130_IV._Allegro_molto_%28Mozart%29_European_Archive.ogg"},{"id":99400950,"artist":"Mozart","title":"Symphony no. 35 in D \u0027Haffner\u0027 K. 385 II. Andante (Mozart)","duration":356,"url":"https://upload.wikimedia.org/wikipedia/commons/a/a1/Symphony_no._35_in_D_%27Haffner%27_K._385_II._Andante_%28Mozart%29_European_Archive.ogg"},{"id":99400951,"artist":"Mozart","title":"Symphony no. 35 in D \u0027Haffner\u0027 K. 385 I. Allegro con spirito (Mozart)","duration":304,"url":"https://upload.wikimedia.org/wikipedia/commons/7/78/Symphony_no._35_in_D_%27Haffner%27_K._385_I._Allegro_con_spirito_%28Mozart%29_European_Archive.ogg"},{"id":99400952,"artist":"Mozart","title":"Symphony no. 35 in D \u0027Haffner\u0027 K. 385 III. Minuetto (Mozart)","duration":200,"url":"https://upload.wikimedia.org/wikipedia/commons/c/cc/Symphony_no._35_in_D_%27Haffner%27_K._385_III._Minuetto_%28Mozart%29_European_Archive.ogg"},{"id":99400956,"artist":"Mozart","title":"Symphony no. 35 in D \u0027Haffner\u0027 K. 385 IV. Finale Presto (Mozart)","duration":211,"url":"https://upload.wikimedia.org/wikipedia/commons/7/7a/Symphony_no._35_in_D_%27Haffner%27_K._385_IV._Finale_Presto_%28Mozart%29_European_Archive.ogg"},{"id":3434641,"artist":"Mozart","title":"Wolfgang Amadeus Mozart - bassoon concerto in b flat major, k. 191 - i. allegro","duration":472,"url":"https://upload.wikimedia.org/wikipedia/commons/2/22/Wolfgang_Amadeus_Mozart_-_bassoon_concerto_in_b_flat_major%2C_k._191_-_i._allegro.ogg"},{"id":3434731,"artist":"Mozart","title":"Wolfgang Amadeus Mozart - le nozze di figaro - no. 11 cavatina \u0027porgi, amor\u0027","duration":216,"url":"https://upload.wikimedia.org/wikipedia/commons/1/18/Wolfgang_Amadeus_Mozart_-_le_nozze_di_figaro_-_no._11_cavatina_%27porgi%2C_amor%27.ogg"},{"id":3434737,"artist":"Mozart","title":"Wolfgang Amadeus Mozart - rondo no. 3 in a minor, k. 511","duration":625,"url":"https://upload.wikimedia.org/wikipedia/commons/b/bb/Wolfgang_Amadeus_Mozart_-_rondo_no._3_in_a_minor%2C_k._511.ogg"},{"id":3434739,"artist":"Mozart","title":"Wolfgang Amadeus Mozart - sonata no. 13 in b flat major, k.333 - i. allegro","duration":333,"url":"https://upload.wikimedia.org/wikipedia/commons/d/d1/Wolfgang_Amadeus_Mozart_-_sonata_no._13_in_b_flat_major%2C_k.333_-_i._allegro.ogg"},{"id":3434750,"artist":"Mozart","title":"Wolfgang Amadeus Mozart - sonata no. 13 in b flat major, k.333 - ii. andante cantabile","duration":376,"url":"https://upload.wikimedia.org/wikipedia/commons/7/78/Wolfgang_Amadeus_Mozart_-_sonata_no._13_in_b_flat_major%2C_k.333_-_ii._andante_cantabile.ogg"},{"id":3434762,"artist":"Mozart","title":"Wolfgang Amadeus Mozart - sonata no. 13 in b flat major, k.333 - iii. allegretto grazioso","duration":398,"url":"https://upload.wikimedia.org/wikipedia/commons/1/14/Wolfgang_Amadeus_Mozart_-_sonata_no._13_in_b_flat_major%2C_k.333_-_iii._allegretto_grazioso.ogg"},{"id":3434766,"artist":"Mozart","title":"Wolfgang Amadeus Mozart - sonata no. 16 in c major, k.545 \u0027sonata facile\u0027 - i. allegro","duration":134,"url":"https://upload.wikimedia.org/wikipedia/commons/3/38/Wolfgang_Amadeus_Mozart_-_sonata_no._16_in_c_major%2C_k.545_%27sonata_facile%27_-_i._allegro.ogg"},{"id":3460658,"artist":"Mozart","title":"Wolfgang Amadeus Mozart - flute concerto in g major, k. 313 - i. allegro maestoso","duration":644,"url":"https://upload.wikimedia.org/wikipedia/commons/8/82/Wolfgang_Amadeus_Mozart_-_flute_concerto_in_g_major%2C_k._313_-_i._allegro_maestoso.ogg"},{"id":3466456,"artist":"Mozart","title":"Wolfgang Amadeus Mozart - cosi fan tutte act ii - no. 19 aria - una donna a quindici anni","duration":206,"url":"https://upload.wikimedia.org/wikipedia/commons/5/5d/Wolfgang_Amadeus_Mozart_-_cosi_fan_tutte_act_ii_-_no._19_aria_-_una_donna_a_quindici_anni.ogg"},{"id":7170562,"artist":"Wagner","title":"Wagner - die walkure fantasie","duration":1677,"url":"https://upload.wikimedia.org/wikipedia/commons/6/6e/Wagner_-_die_walkure_fantasie.ogg"},{"id":16901433,"artist":"Mozart","title":"Wolfgang Amadeus Mozart - US ARMY - Mozart overture to the marriage of figaro","duration":241,"url":"https://upload.wikimedia.org/wikipedia/commons/9/9d/Wolfgang_Amadeus_Mozart_-_US_ARMY_-_Mozart_overture_to_the_marriage_of_figaro.ogg"},{"id":99411463,"artist":"Mozart","title":"Violin Concerto no. 1 in B flat major K. 207 I. Allegro moderato (Mozart)","duration":357,"url":"https://upload.wikimedia.org/wikipedia/commons/c/c7/Violin_Concerto_no._1_in_B_flat_major_K._207_I._Allegro_moderato_%28Mozart%29_European_Archive.ogg"},{"id":99411464,"artist":"Mozart","title":"Violin Concerto no. 1 in B flat major K. 207 II. Adagio (Mozart)","duration":408,"url":"https://upload.wikimedia.org/wikipedia/commons/7/76/Violin_Concerto_no._1_in_B_flat_major_K._207_II._Adagio_%28Mozart%29_European_Archive.ogg"},{"id":99411465,"artist":"Mozart","title":"Violin Concerto no. 1 in B flat major K. 207 III. Presto (Mozart)","duration":273,"url":"https://upload.wikimedia.org/wikipedia/commons/6/66/Violin_Concerto_no._1_in_B_flat_major_K._207_III._Presto_%28Mozart%29_European_Archive.ogg"}]
// Snapshot from the Wikimedia Commons API, Category:Musopen.
// Resolve playback URLs only from the curated catalog or the Commons API.
let freeTracks=[],freeStatus='',freeBusy=false
const commonsURL=/^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/[a-f0-9]\/[a-f0-9]{2}\/[^/?#]+\.ogg$/i
function setCatalog(items){
 freeTracks=items.filter(x=>commonsURL.test(x.url)).map(x=>{
  const id='commons-'+x.id
  urls.set(id,x.url)
  return {id,artist:x.artist,title:x.title,category:x.category||'Classical',quality:'Original Ogg · Public domain',album:clock(x.duration)+' · '+(x.category||'Classical')}
 })
 library=[...library.filter(t=>!String(t.id).startsWith('commons-')),...freeTracks]
}
setCatalog(commonsCatalog)
const shelves=[
 ['Bangla','বাংলা','Bangla','#b52862','ব'],
 ['Hindi','Hindustani archive','Hindustani','#b04c13','ह'],
 ['English','Vintage vocals','English','#145cb1','♪'],
 ['Classical','Orchestral & solo','Classical','#6643b1','𝄞'],
 ['All songs','Vocal recordings','Songs','#08725c','♫'],
 ['Favorites','Your collection','Favorites','#9c3152','♥']
]
let shelf=''
function selectShelf(i){
 search.value=''
 shelf=shelves[i]?.[2]||''
 if(shelf==='Favorites'){shelf='';return go('Favorites')}
 go('Free Music')
}
function homeShelves(recent){
 const featured=recent.length?recent.slice(0,6):['Bangla','Hindustani','English','Classical'].map(c=>freeTracks.find(t=>t.category===c)).filter(Boolean)
 return '<div class="line welcome"><h2>Browse music</h2>'+button('View all','selectShelf(-1)')+'</div><div class=shelves>'+shelves.map(([title,sub,cat,color,glyph],i)=>`<button class=shelf style="--shade:${color}" onclick="selectShelf(${i})"><b>${title}</b><small>${sub}</small><i aria-hidden=true>${glyph}</i></button>`).join('')+'</div><h2>'+(recent.length?'Recently played':'Start listening')+'</h2>'+rows(featured)+'<div class="line actions">'+add()+button('Equalizer',"go(\'Equalizer\')")+button('Playlists',"go(\'Playlists\')")+'</div>'
}
function freePanel(){
 const q=search.value.trim().toLowerCase()
 const matches=freeTracks.filter(t=>(!shelf||(shelf==='Songs'?t.category!=='Classical':t.category===shelf))&&(t.title+' '+t.artist+' '+t.category).toLowerCase().includes(q))
 return '<div class=line>'+button('All','selectShelf(-1)',!shelf?'active':'')+shelves.slice(0,5).map(([label,sub,cat],i)=>button(label,'selectShelf('+i+')',shelf===cat?'active':'')).join('')+'</div><p>'+(shelf==='Hindustani'?'Historical Hindustani vocals by Gauhar Jaan, recorded in 1904.':'Original public-domain recordings from Wikimedia Commons.')+'</p><div class=line>'+(matches.length?button('Play all','start(0)','primary'):'')+button(freeBusy?'Refreshing…':'Refresh','loadFree()')+'</div><p>'+matches.length+' recordings · '+esc(freeStatus)+'</p>'+(matches.length?rows(matches):'<p>No matches. Try Mozart or Beethoven.</p>')
}
async function loadFree(){
 if(freeBusy)return
 freeBusy=true;freeStatus='Checking Commons…'
 if(page==='Free Music')render()
 const verified=[]
 try{
  for(let i=0;i<commonsCatalog.length;i+=50){
   const batch=commonsCatalog.slice(i,i+50)
   const params=new URLSearchParams({action:'query',format:'json',formatversion:2,origin:'*',prop:'imageinfo',iiprop:'url|extmetadata|size',iiextmetadatafilter:'LicenseShortName|Copyrighted',pageids:batch.map(x=>x.id).join('|')})
   const r=await fetch('https://commons.wikimedia.org/w/api.php?'+params,{credentials:'omit',signal:AbortSignal.timeout(16000)})
   if(!r.ok)throw Error('Commons unavailable')
   const pages=(await r.json()).query.pages
   for(const x of batch){
    const info=pages.find(p=>p.pageid===x.id)?.imageinfo?.[0]
    const meta=info?.extmetadata
    if(meta?.LicenseShortName?.value==='Public domain'&&meta?.Copyrighted?.value==='False'&&info.duration>=90&&commonsURL.test(info.url.split('?')[0])){
     verified.push({...x,url:info.url.split('?')[0],duration:info.duration})
    }else urls.delete('commons-'+x.id)
   }
  }
  setCatalog(verified)
  freeStatus='Public domain · Tap a title to play'
 }catch{
  setCatalog(commonsCatalog.filter(x=>urls.has('commons-'+x.id)))
  freeStatus='Using saved catalog · Internet required to play'
 }finally{freeBusy=false;if(page==='Free Music')render()}
}

const markets=[
 ['Bangla','in','100046','Bengali · India','Anupam Roy'],
 ['Hindi','in','1263','Bollywood · India','Arijit Singh'],
 ['English','us','14','Pop · United States','Taylor Swift']
]
let market=0,modeLive=0,artistQuery='',liveItems=[]
const charts=new Map()
function safeLink(value,kind){
 try{
  const u=new URL(value)
  if(u.protocol==='https:'&&!u.username&&!u.password&&(kind==='image'?/^is[0-9]+-ssl\.mzstatic\.com$/.test(u.hostname):u.hostname==='music.apple.com'||u.hostname==='itunes.apple.com'))return u.href
 }catch{}
 return ''
}
async function appleJSON(path){
 const r=await fetch('https://itunes.apple.com/'+path,{credentials:'omit',signal:AbortSignal.timeout(18000)})
 if(!r.ok)throw Error('Music service returned '+r.status)
 return r.json()
}
function loadChart(i,force=false){
 const prev=charts.get(i)
 if(prev?.busy||(!force&&prev&&Date.now()-prev.at<900000))return
 const state={busy:true,items:prev?.items||[],at:Date.now()}
 charts.set(i,state)
 const [,country,genre]=markets[i]
 appleJSON(country+'/rss/topsongs/limit=100/genre='+genre+'/json').then(({feed})=>{
  const entries=[feed.entry||[]].flat()
  const items=entries.map((x,j)=>({rank:j+1,title:x['im:name']?.label,artist:x['im:artist']?.label,
   cover:safeLink(x['im:image']?.slice(-1)[0]?.label,'image'),link:safeLink(x.id?.label),date:x['im:releaseDate']?.label?.slice(0,10)})).filter(x=>x.title&&x.link)
  if(!items.length)throw Error('Empty chart')
  state.items=items
  state.updated=feed.updated?.label?.slice(0,10)
 }).catch(()=>{state.error=true}).finally(()=>{
  state.busy=false
  if((page==='Home'||page==='Discover')&&market===i&&$('#liveChart'))$('#liveChart').innerHTML=liveRows(page==='Home')
 })
}
function chooseMarket(i){
 market=i;artistQuery='';artistState=null
 render()
}
function openLive(i){modeLive=i;go('Discover')}
function marketButtons(){
 return '<div class="line picks">'+markets.map(([name],i)=>button(name,'chooseMarket('+i+')',market===i?'active':'')).join('')+'</div>'
}
let artistTracks=[],pendingSong,choices=[]
const normSong=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu,'')
function sources(){return library.filter(t=>!t.p&&!String(t.id).startsWith('commons-')&&urls.has(t.id))}
function matchTrack(t,pool){
 const saved=pool.find(x=>x.id===d.links?.[t.link])
 if(saved)return saved
 const matches=pool.filter(x=>normSong(x.title)===normSong(t.title)&&normSong(t.artist)&&normSong(x.artist)===normSong(t.artist))
 return matches.length===1?matches[0]:null
}
function openSong(i,artist=false){
 if(guest())return say('Host controls playback')
 const songs=artist?artistTracks:liveItems
 const t=songs[i]
 if(!t)return
 const pool=sources(),match=matchTrack(t,pool)
 pendingSong={t,songs}
 if(match)return playLinked(match)
 choices=pool
 popup('<h2>'+esc(t.title)+'</h2><p>'+esc(t.artist)+'</p><p>This chart provides song details. Choose your own recording to play it in Harmony.</p><input type=file accept="audio/*" onchange="linkFile(this.files[0])">'+button('Connect library','modal.close();streamDialog()')+(pool.length?'<h3>Link an existing track</h3><input placeholder="Filter library" oninput="filterChoices(this.value)"><div id=choicesBox></div>':''))
 if(pool.length)filterChoices('')
}
function filterChoices(q){
 $('#choicesBox').innerHTML=choices.map((x,i)=>normSong(x.title+' '+(x.artist||'')).includes(normSong(q))?button(x.title+' · '+(x.artist||'Local'),'playLinked(choices['+i+'])'):'').filter(Boolean).slice(0,40).join(' ')
}
function linkFile(f){
 if(!f)return
 if(!/\.(mp3|wav|m4a|flac|aac|ogg|opus|webm|oga)$/i.test(f.name)&&!f.type.startsWith('audio/'))return say('Choose an audio file')
 const id=f.name+'|'+f.size
 if(!urls.has(id)){
  urls.set(id,URL.createObjectURL(f))
  library.push({id,title:pendingSong.t.title,artist:pendingSong.t.artist,quality:f.name.split('.').pop().toUpperCase()})
 }
 playLinked(library.find(x=>x.id===id))
}
function playLinked(track){
 if(!track||guest())return
 const {t,songs}=pendingSong
 if(modal.open)modal.close()
 d.links??={}
 d.links[t.link]=track.id
 const pool=sources()
 queue=[track,...songs.slice(songs.indexOf(t)+1).map(x=>matchTrack(x,pool)).filter(x=>x&&x!==track)]
 idx=0;loadTrack();toggle()
}

function liveRows(short){
 const state=charts.get(market)
 const recent=!short&&modeLive===1
 liveItems=recent?state.items.filter(t=>t.date&&t.date<=new Date().toISOString().slice(0,10)).sort((a,b)=>b.date.localeCompare(a.date)):state.items
 const note=state.busy?'Updating…':state.error?'Refresh failed. Try again.':state.updated?'Chart updated '+state.updated:''
 const title='<p>iTunes · '+markets[market][3]+' · '+esc(note)+'</p>'
 const pool=sources()
 const content=liveItems.slice(0,short?5:recent?20:100).map((t,i)=>{
  const artwork=t.cover?'<img loading="lazy" alt="" src="'+esc(t.cover)+'">':'<span>♫</span>'
  return '<button class="hit" onclick="openSong('+i+')"><span>'+(recent?'♫':t.rank)+'</span>'+artwork+'<div class=grow><b>'+esc(t.title)+'</b><small>'+esc(t.artist)+(matchTrack(t,pool)?' · ▶ Ready':' · + Link')+(recent?' · '+esc(t.date):'')+'</small></div>'+(matchTrack(t,pool)?'▶':'+')+'</button>'
 }).join('')
 return title+'<div class="'+(short?'spotlight':'chartList')+'">'+content+'</div>'+(state.error||!short?button('Refresh chart','loadChart(market,true);render()'):'')
}
function liveHome(){
 loadChart(market)
 return '<div class="line welcome"><h2>Trending now</h2>'+button('Full chart','openLive(0)')+'</div>'+marketButtons()+'<div id=liveChart>'+liveRows(true)+'</div><div class="line actions">'+button('New releases','openLive(1)','primary')+button('Find artists','openLive(2)')+'</div>'
}
let artistState=null
function discoveryScreen(){
 const tabs=['Trending','New releases','Artist search']
 const top='<h2>Discover</h2>'+marketButtons()+'<div class="line actions">'+tabs.map((t,i)=>button(t,'openLive('+i+')',i===modeLive?'active':'')).join('')+'</div>'
 if(modeLive!==2){
  loadChart(market)
  return top+'<p>'+(modeLive?'Newest releases on this chart. ':'')+'Tap a track to play your matching audio or link a file. Charts may include other languages.</p><div id=liveChart>'+liveRows(false)+'</div>'
 }
 const prompt=markets[market][4]
 return top+'<p>Search the '+(market===2?'US':'Indian')+' Apple Music catalog by artist. Results can span languages.</p><div class=line><input id=artistBox class=grow placeholder="'+prompt+'" value="'+esc(artistQuery)+'" onkeydown="if(event.key===\'Enter\')artistLookup(this.value)">'+button('Search','artistLookup(artistBox.value)','primary')+'</div><p>Try '+button(prompt,'artistLookup(markets[market][4])')+'</p><div id=artistResults>'+artistHTML()+'</div>'
}
function artistHTML(){
 if(!artistState)return ''
 if(artistState.busy)return '<p>Finding artists…</p>'
 if(artistState.error)return '<p>Artist search unavailable. Please retry.</p>'
 return artistState.items.map((x,i)=>'<button class="hit" onclick="artistSongs('+i+')"><div class=grow><b>'+esc(x.name)+'</b><small>'+esc(x.genre||'Artist')+'</small></div>Releases ›</button>').join('')||'<p>No artists found.</p>'
}
async function artistLookup(q){
 artistQuery=q.trim()
 const state=artistState=artistQuery?{busy:true}:null
 openLive(2)
 if(!state)return
 try{
  const opts=new URLSearchParams({term:artistQuery,country:markets[market][1],media:'music',entity:'musicArtist',limit:'25'})
  const data=await appleJSON('search?'+opts)
  state.items=data.results.map(x=>({id:x.artistId,name:x.artistName,genre:x.primaryGenreName,link:safeLink(x.artistLinkUrl||x.artistViewUrl)})).filter(x=>x.link&&x.name)
 }catch{state.error=true}
 finally{state.busy=false;if(state===artistState&&$('#artistResults'))$('#artistResults').innerHTML=artistHTML()}
}

async function artistSongs(i){
 const state=artistState,artist=state.items[i],panel=$('#artistResults')
 if(!artist?.id)return say('No release information for this artist')
 panel.innerHTML='<p>Loading releases…</p>'
 const back=button('Back to artists','render()')
 try{
  const query=new URLSearchParams({id:artist.id,country:markets[market][1],entity:'song',sort:'recent',limit:'50'})
  const {results}=await appleJSON('lookup?'+query)
  if(!panel.isConnected||state!==artistState)return
  const today=new Date().toISOString().slice(0,10)
  const songs=results.filter(x=>x.kind==='song'&&x.releaseDate?.slice(0,10)<=today&&safeLink(x.trackViewUrl)).sort((a,b)=>b.releaseDate.localeCompare(a.releaseDate))
  artistTracks=songs.map(x=>({title:x.trackName,artist:x.artistName,link:x.trackViewUrl}))
  panel.innerHTML=back+'<h2>'+esc(artist.name)+'</h2><p>Play from your files or connected library</p>'+(songs.map((x,i)=>'<button class="hit" onclick="openSong('+i+',true)"><div class=grow><b>'+esc(x.trackName)+'</b><small>'+esc(x.releaseDate.slice(0,10))+' · '+esc(x.collectionName)+'</small></div>'+(matchTrack(artistTracks[i],sources())?'▶':'+')+'</button>').join('')||'<p>No releases found.</p>')
 }catch{panel.innerHTML=back+'<p>Could not load releases. Please retry.</p>'}
}
