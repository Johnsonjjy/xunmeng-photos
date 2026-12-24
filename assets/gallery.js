(function () {
'use strict'
const $ = s => document.querySelector(s)
const el = t => document.createElement(t)
const gallery = $('#gallery'), viewer = $('#viewer'), sharing = $('#sharing')
const wx = /MicroMessenger/i.test(navigator.userAgent)
const storageKey = 'xm:photos:hearts'
const icon = id => '<svg aria-hidden="true"><use href="#i-'+id+'"></use></svg>'
const photos = Array.from(gallery.querySelectorAll('article')).map(a => {
  const key = a.dataset.file, link = a.querySelector('a'), image = a.querySelector('img')
  let group = '现场'
  try {
    const name = key.slice(0,-4).split('-').slice(5).join('-').replace(/-/g,'+').replace(/_/g,'/')
    group = decodeURIComponent(Array.from(atob(name)).map(c=>'%'+('0'+c.charCodeAt(0).toString(16)).slice(-2)).join('')) || group
  } catch (_) {}
  image.alt = group+' · 查看大图'
  image.onerror = () => { image.onerror=null;image.src=link.href }
  return {a,key,image,link,group}
})
let likes = new Set(), filter = 'all', reversed = false, shown = [], pos = 0, timer, toastTimer, loadId = 0
try { likes = new Set(JSON.parse(localStorage.getItem(storageKey)||'[]')) } catch (_) {}
function tip(s) {
  clearTimeout(toastTimer);$('#tip').textContent=s;$('#tip').hidden=false
  toastTimer=setTimeout(()=>$('#tip').hidden=true,2100)
}
function toggle(p) {
  if (likes.has(p.key)) likes.delete(p.key); else likes.add(p.key)
  try {localStorage.setItem(storageKey,JSON.stringify(Array.from(likes)))} catch (_) {tip('当前浏览器仅在本页保留收藏')}
  p.heart.setAttribute('aria-pressed',String(likes.has(p.key)))
  $('#love').setAttribute('aria-pressed',String(likes.has(p.key)))
  if(!viewer.hasAttribute('open') && filter==='fav') draw()
}
function show(d) {
  if (d.hasAttribute('open')) return
  if(d.showModal)d.showModal();else d.setAttribute('open','')
  document.body.style.overflow='hidden'
}
function hide(d) {
  if(d.close)d.close();else {d.removeAttribute('open');d.onclose()}
}
function draw(){
  shown = photos.filter(p=>filter==='fav'?likes.has(p.key):filter==='all'||filter==='g'+p.group)
  if(reversed) shown.reverse()
  for (const b of $('#groups').children) b.setAttribute('aria-pressed',String(b.dataset.filter===filter))
  gallery.textContent=''
  shown.forEach(p=>gallery.appendChild(p.a))
  gallery.classList.toggle('single',shown.length===1)
  gallery.classList.toggle('two',shown.length===2)
  $('#empty').hidden = filter!=='fav'||shown.length!==0
  $('#slide').hidden = shown.length===0
  $('#slide span').textContent=shown.length>1?'播放幻灯片':'查看大图'
  $('#sort').hidden=shown.length<2
}
function tab(label,id,heart){
  const b=el('button');b.dataset.filter=id
  if(heart)b.innerHTML=icon('heart')
  b.append(document.createTextNode(label));$('#groups').appendChild(b)
}
Array.from(new Set(photos.map(p=>p.group))).forEach(g=>tab(g,'g'+g))
tab('我的收藏','fav',true)
for(const b of $('#groups').children)b.onclick=()=>{filter=b.dataset.filter;draw();if($('#tools').getBoundingClientRect().top<=1)$('#tools').scrollIntoView()}
$('#sort').onclick=()=>{reversed=!reversed;$('#sort span').textContent=reversed?'最早在前':'最新在前';draw()}
photos.forEach((p,i)=>{
  const actions=el('div'),heart=el('button')
  actions.className='actions'
  heart.className='circle heart';heart.setAttribute('aria-label','收藏照片');heart.setAttribute('aria-pressed',String(likes.has(p.key)));heart.innerHTML=icon('heart')
  heart.onclick=()=>toggle(p);p.heart=heart
  if(!wx){
    const save=el('a');save.className='circle save';save.href=p.link.href;save.setAttribute('aria-label','下载高清照片')
    save.download='寻梦-'+(photos.length-i)+'.jpg';save.innerHTML=icon('download');actions.appendChild(save)
  }
  actions.appendChild(heart);p.a.appendChild(actions)
  p.link.onclick=e=>{if(e.metaKey||e.ctrlKey||e.shiftKey)return;e.preventDefault();display(shown.indexOf(p))}
})
function play(on) {
  clearInterval(timer);timer=null
  if(on && shown.length>1) timer=setInterval(()=>display(pos+1),4600)
  $('#auto').textContent=timer?'暂停播放':'自动播放'
}
function display(i){
  if(!shown.length)return
  pos=(i+shown.length)%shown.length
  const p=shown[pos],num=++loadId,pre=new Image()
  $('#big').src=p.image.src
  $('#state').textContent=p.image.src===p.link.href?'':'正在加载高清图…'
  pre.onload=()=>{if(loadId===num){$('#big').src=p.link.href;$('#state').textContent=''}}
  pre.onerror=()=>{if(loadId===num)$('#state').textContent='高清图未加载，轻点照片重试'}
  pre.src=p.link.href
  $('#count').textContent=p.group+'　'+(pos+1)+' / '+shown.length
  $('#love').setAttribute('aria-pressed',String(likes.has(p.key)))
  $('#save').href=p.link.href;$('#save').download='寻梦-'+(photos.length-photos.indexOf(p))+'.jpg'
  $('#save').hidden=wx;$('#hold').hidden=!wx
  $('.prev').hidden=$('.next').hidden=$('#auto').hidden=shown.length===1
  show(viewer)
}
$('#big').onclick=()=>{if($('#state').textContent.includes('重试'))display(pos)}
$('#love').onclick=()=>toggle(shown[pos])
$('#auto').onclick=()=>play(!timer)
$('#slide').onclick=()=>{display(0);play(shown.length>1)}
$('.prev').onclick=()=>display(pos-1);$('.next').onclick=()=>display(pos+1)
$('#close').onclick=()=>hide(viewer)
viewer.onclose=()=>{loadId++;play(false);document.body.style.overflow='';$('#big').removeAttribute('src');if(filter==='fav')draw()}
viewer.onkeydown=e=>{if(e.key==='ArrowLeft')display(pos-1);if(e.key==='ArrowRight')display(pos+1)}
let start
$('.stage').ontouchstart=e=>{start=e.touches.length===1?e.touches[0]:null}
$('.stage').ontouchend=e=>{
  if(!start||shown.length<2||(window.visualViewport&&window.visualViewport.scale>1.05))return
  const end=e.changedTouches[0],dx=end.clientX-start.clientX
  if(Math.abs(dx)>52&&Math.abs(dx)>Math.abs(end.clientY-start.clientY)) display(pos-Math.sign(dx))
  start=null
}
const url='https://johnsonjjy.github.io/xunmeng-photos/'
$('#share').onclick=async()=>{
  if(navigator.share&&!wx){try{await navigator.share({title:'寻梦 · 12月华南片区年会',url});return}catch(e){if(e.name==='AbortError')return}}
  $('#url').value=url;show(sharing)
}
$('#dismiss').onclick=()=>hide(sharing)
sharing.onclose=()=>{document.body.style.overflow=''}
$('#copy').onclick=async()=>{
  let ok=false
  try{await navigator.clipboard.writeText(url);ok=true}catch(_){$('#url').select();try{ok=document.execCommand('copy')}catch(_){}}
  if(ok){hide(sharing);tip('链接已复制，可以发给微信好友')}else{$('#copy').textContent='请长按上方链接复制'}
}
draw()
})()
