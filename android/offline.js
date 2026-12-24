// The Android edition keeps all preferences and playlists on this device.
api = async function(op,b={}){
 const lists=JSON.parse(localStorage.playlists||'[]')
 if(op==='state')return {user:'On device',data:JSON.parse(localStorage.prefs||'{}'),lists,connected:[],rooms:[]}
 if(op==='save'){localStorage.prefs=JSON.stringify(b.data);return true}
 if(op==='list'){
   const id=b.id||Date.now().toString(36)
   if(!b.data.title.trim())throw Error('Enter a playlist name')
   const entry={...b.data,id,owner:'On device',public:false,collab:false}
   localStorage.playlists=JSON.stringify([entry,...lists.filter(l=>l.id!==id)])
   return id
 }
 throw Error('Available in Harmony online')
}
pages.splice(6,1)
icons.splice(6,1)
account.onclick=()=>go('Settings')
const webRender=render
render=function(){
 webRender()
 if(page==='Home'){
  $('.hero p').textContent='Stream free music right here'
  $('.hero button:last-child').replaceWith(Object.assign(document.createElement('button'),{textContent:'▶ Free Music',onclick:()=>{search.value='';go('Free Music')}}))
  const shortcuts=$('.grid')
  if(shortcuts&&!d.history?.length)shortcuts.innerHTML=['My Library','Equalizer','Playlists','Favorites'].map((s,i)=>`<button class=card onclick="go('${s}')">${art({},i)}<b>${s}</b></button>`).join('')
 }
 if(page==='Settings'){
   const heading=view.querySelectorAll('h2')[1]
   while(heading.nextSibling)heading.nextSibling.remove()
   heading.textContent='Harmony for Android'
   view.insertAdjacentHTML('beforeend','<p>Play files from your device. Reopen the same files after restarting to use saved playlists. Favorites, playlists and sound profiles stay on this device.</p>'+button('Listening history',"go('Profile')"))
 }
 if(page==='Profile')view.querySelector('button')?.remove()
 if(page==='Listening Rooms')go('Playlists')
}
edit=function(old,i){
 popup('<h2>Playlist</h2><input id=titleInput placeholder=Name value="'+esc(old?list.title:'')+'">'+button('Save','saveList('+old+','+i+')'))
}
saveList=function(old,i){
 commit({title:titleInput.value,tracks:old?list.tracks:i==null?[]:[shown[i]]},old?list.id:undefined)
}
profile=function(){
 popup('<h2>Equalizer profile</h2><input id=profileName placeholder=Name>'+button('Save','storeProfile()'))
}
function storeProfile(){
 const s=profileName.value.trim()
 if(!s||Object.hasOwn(presets,s))return modal.querySelector('p').textContent='Choose a new name'
 d.custom={...d.custom,[s]:[...(d.eq||presets.Normal)]}
 save();modal.close();render()
}



