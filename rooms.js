let poll,version=0
function roomHTML(){
 return '<h2>'+esc(room.code)+'</h2><p>Each listener must add the same audio files. Press play to enable sound.</p>'+button('Invite','share(room.code)')+button('Leave','leave(false)')+(guest()?'':button(room.locked?'Unlock':'Lock',"action('lock')")+button('Close',"leave(true)"))+'<div id=people></div><h2>Chat</h2><div id=messages></div><input id=chatInput maxlength=400 placeholder="Message" onkeydown="if(event.key===\'Enter\')chat()">'+button('Send','chat()')
}
function paint(){
 if(!room||!$('#people'))return
 $('#people').innerHTML=Object.keys(room.members).map((u,i)=>button((u===room.host?'★ ':'')+u,'transfer('+i+')')).join('')
 $('#messages').innerHTML=room.chat.slice(-10).map(m=>'<p>'+esc(m)+'</p>').join('')
}
async function join(create,pub,code){
 if(!state.user)return auth()
 init()
 room=await api(create?'create':'poll',{public:pub,code})
 if(create){queue=queue.filter(t=>!t.p);await publish()}else sync()
 go('Listening Rooms');paint()
 clearInterval(poll)
 poll=setInterval(async()=>{
 if(syncing||!room)return
 const v=version
 syncing=true
 try{
 const next=await api('poll',{code:room.code})
 if(room&&version===v){room=next;if(guest())sync();paint()}
 }catch(e){say(e.message);exitRoom()}
 finally{syncing=false}
 },700)
}
function sync(){
 const t=room.queue[room.index],changed=key(t)!==key(queue[idx])||(!audio.src&&urls.has(t?.id))
 queue=room.queue;idx=room.index||0
 if(changed)loadTrack()
 if(page==='Queue')render()
 if(!audio.src)return
 const pos=room.at+(room.playing?(room.now-room.time)/1000:0)
 if(Math.abs(audio.currentTime-pos)>.45)audio.currentTime=pos
 if(room.playing&&audio.paused&&ctx?.state==='running')audio.play().catch(()=>say('Press play to enable sound'))
 if(!room.playing)audio.pause()
}
function publish(){
 if(room&&!guest()){version++;return api('control',{code:room.code,queue,index:idx,at:audio.currentTime,playing:!audio.paused})}
}
async function action(op,b={}){room=await api(op,{code:room.code,...b});if(op!=='chat')render();paint()}
function transfer(i){const name=Object.keys(room.members)[i];if(!guest()&&confirm('Transfer host to '+name+'?'))action('transfer',{name})}
function chat(){if(chatInput.value.trim())action('chat',{text:chatInput.value});chatInput.value=''}
function exitRoom(){clearInterval(poll);room=null;audio.pause();history.replaceState(null,'','/');go('Listening Rooms')}
async function leave(close){await api(close?'close':'leave',{code:room.code});exitRoom()}
async function boot(){
 await refresh()
 const q=new URLSearchParams(location.search),i=state.lists.findIndex(l=>l.id===q.get('list'))
 if(i>=0)return openList(i)
 window.onhashchange()
 if(q.has('room'))join(false,false,q.get('room'))
}
boot()
