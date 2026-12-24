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
const pages=['Home','Explore','Search','My Library','Playlists','Listening Rooms','Favorites','Equalizer','Queue','Settings']
const icons=['⌂','◎','⌕','▥','♫','◉','♡','☷','≡','⚙']
const button=(label,action,cls='')=>`<button class="${cls}" onclick="${action}">${esc(label)}</button>`
function go(s){page=s;location.hash=s;render();window.scrollTo(0,0)}
window.onhashchange=()=>{page=decodeURIComponent(location.hash.slice(1))||'Home';render()}
search.oninput=()=>go('Search')
const art=(t,i)=>`<div class=art style="--c:${['#fe796c','#a677ff','#35c8bd','#f2ac52','#6478fa'][i%5]}">${/^https:\/\//.test(t.cover)?'<img alt="" src="'+esc(t.cover)+'">':'♫'}</div>`
const all=()=>[...new Map([...library,...state.lists.flatMap(l=>l.tracks)].map(t=>[key(t),t])).values()]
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
 case 'Search':h+=rows(a.filter(t=>search.value.toLowerCase().split(' ').every(w=>Object.values(t).join(' ').toLowerCase().includes(w))));break
 case 'My Library':h+=add()+'<p>Use Artist - Album - Title filenames. Reopen files after refresh to restore playback.</p>'+rows(a);break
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
function like(i){const k=key(shown[i]),s=new Set(d.likes);s.has(k)?s.delete(k):s.add(k);d.likes=[...s];save();render()}
function options(i){
 const t=shown[i]
 popup('<h2>'+esc(t.title)+'</h2>'+button('Add to queue','enqueue('+i+')')+'<h3>Add to playlist</h3>'+state.lists.map((l,j)=>l.owner===state.user||l.collab?button(l.title,'append('+i+','+j+')'):'').join(' ')+button('New playlist','edit(false,'+i+')'))
}
function enqueue(i){if(guest())return say('Host controls the queue');queue.push(shown[i]);modal.close();publish();render()}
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
function start(i){
 if(guest())return say('Host controls playback')
 const t=shown[i]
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

