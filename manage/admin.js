(function(){
'use strict'
const $=s=>document.querySelector(s),el=t=>document.createElement(t)
let session=null,items=[],busy=false,web=false,revision=0,online=[],update
if(window.top!==window.self || location.origin!=='https://johnsonjjy.github.io'){
  document.body.textContent='请在系统浏览器单独打开 https://johnsonjjy.github.io/xunmeng-photos/manage/'; return
}
function msg(t='',bad=false,target='#notice'){
  const box=$(target);box.textContent=t;box.classList.toggle('bad',bad)
}
function lock(value){
  busy=value
  for(const b of document.querySelectorAll('button, input'))b.disabled=value
  $('#publish').disabled=busy||!session||!items.length
  if(!value)$('#progress').hidden=true
}
function repaint(){
  $('#logged').hidden=!session;$('#login').hidden=!!session;$('#instructions').hidden=!!session
  $('#apiMode').hidden=web;$('#webMode').hidden=!web
  $('#manual').setAttribute('aria-pressed',String(web));$('#direct').setAttribute('aria-pressed',String(!web))
  $('#clearrow').hidden=!items.length;$('#selected').textContent='待发布 · '+items.length+' 张'
  $('#publish').textContent=items.length?'发布 '+items.length+' 张照片':'发布照片'
  $('#queue').textContent=''
  items.forEach(item=>{
    const figure=el('figure'),im=el('img'),rm=el('button'),a=el('a')
    im.src=item.url;im.alt='带水印的照片预览'
    rm.className='remove';rm.textContent='×';rm.setAttribute('aria-label','移除待发布照片')
    rm.onclick=()=>{if(busy)return;URL.revokeObjectURL(item.url);items=items.filter(i=>i!==item);msg('',false,'#feedback');repaint()}
    a.href=item.url;a.download=photoTools.fileName(item,$('#group').value);a.textContent='保存发布文件'
    figure.append(im,rm,a);$('#queue').appendChild(figure)
  })
  $('#online').textContent=''
  for(const photo of online){
    const figure=el('figure'),im=el('img'),caption=el('p')
    im.loading='lazy';im.alt='已发布照片';im.src=photo.src;caption.textContent=photoTools.groupLabel(photo.name)
    figure.append(im,caption)
    if(session&&!web){
      const b=el('button');b.textContent='撤下照片';b.className='retract';b.onclick=()=>withdraw(photo.name);figure.append(b)
    }else if(web){
      const a=el('a');a.href='https://github.com/Johnsonjjy/xunmeng-photos/delete/main/photos/'+photo.name;a.target='_blank';a.rel='noopener noreferrer';a.textContent='在 GitHub 撤下 ↗';figure.append(a)
    }
    $('#online').appendChild(figure)
  }
  lock(busy)
}
function clear(){for(const i of items)URL.revokeObjectURL(i.url);items=[];$('#pick').value='';msg('',false,'#feedback')}
$('#clear').onclick=()=>{clear();repaint()}
$('#group').oninput=()=>{document.querySelectorAll('#queue a').forEach((a,i)=>a.download=photoTools.fileName(items[i],$('#group').value))}
$('#pick').onchange=async()=>{
  if(busy)return
  const files=Array.from($('#pick').files);$('#pick').value=''
  if(!files.length)return
  if(files.length+items.length>20)return msg('每批最多发布 20 张，请分批选择。',true,'#feedback')
  lock(true);let failed=0,last=''
  try{
    for(const [i,f] of files.entries()){
      msg('正在添加水印 · '+(i+1)+' / '+files.length,false,'#feedback')
      try{
        const item=await photoTools.prepare(f)
        item.url=URL.createObjectURL(item.photo);items.push(item)
      }catch(e){failed++;last=e.message}
    }
    msg(failed?('已跳过 '+failed+' 个文件。'+last):'水印已添加。请核对预览，再选择下方的发布方式。',!!failed,'#feedback')
  }finally{lock(false);repaint()}
}
const offline=()=>{if(session)session.disconnect();session=null;$('#permission').value=''}
window.addEventListener('pagehide',()=>{offline();repaint()})
$('#manual').onclick=()=>{web=true;offline();msg();repaint()}
$('#direct').onclick=()=>{web=false;repaint()}
$('#exit').onclick=()=>{offline();msg('已断开连接');repaint()}
$('#connect').onclick=async()=>{
  if(busy)return
  lock(true)
  try{
    if(location.origin!=='https://johnsonjjy.github.io'||!location.pathname.startsWith('/xunmeng-photos/manage/'))throw Error('请使用正式管理链接。')
    const candidate=photoTools.client($('#permission').value.trim())
    $('#permission').value='';msg('正在核对 GitHub 权限…')
    await candidate.connect()
    session=candidate;msg('连接成功，确认预览后即可发布。')
  }catch(e){offline();msg(e.message,true)}
  finally{lock(false);repaint()}
}
async function refresh(){
  const current=++revision
  try{
    const response=await fetch('../?check='+Date.now(),{cache:'no-store',credentials:'omit'})
    if(!response.ok)throw Error('open')
    const page=new DOMParser().parseFromString(await response.text(),'text/html')
    if(!page.getElementById('gallery'))throw Error('index')
    if(current!==revision)return
    online=Array.from(page.querySelectorAll('article[data-file]')).filter(p=>photoTools.isName(p.dataset.file)).map(p=>({name:p.dataset.file,src:new URL(p.querySelector('img').getAttribute('src'),response.url).href}))
    $('#current').textContent='相册当前可见 '+online.length+' 张。刚提交的照片可能要几分钟才会显示。'
    repaint()
  }catch(_){$('#current').textContent='相册读取失败，请稍后点刷新。'}
}
function after(text){
  msg(text+' GitHub 正在更新相册，请稍后刷新。')
  clearTimeout(update);update=setTimeout(refresh,45000)
}
async function withdraw(file){
  if(!session||busy||!window.confirm('从访客相册撤下这张照片？GitHub 公开历史中仍可能保留副本。'))return
  lock(true)
  try{
    msg('正在撤下…');await session.withdraw(file)
    online=online.filter(p=>p.name!==file);$('#current').textContent='照片已提交撤下，请稍后刷新。';after('已提交撤下。')
  }catch(e){msg(e.message,true);window.alert(e.message)}
  finally{lock(false);repaint()}
}
$('#publish').onclick=async()=>{
  if(!session||busy||!items.length)return
  const group=$('#group').value.trim()||'年会现场'
  if(!window.confirm('确定公开发布「'+group+'」中的 '+items.length+' 张带水印照片？所有人都能查看和下载。'))return
  lock(true)
  try{
    await session.publish(items,group,(n,count)=>{
      const p=$('#progress');p.hidden=false;p.max=count;p.value=n
      msg(n===count?'正在提交相册更新…':'正在上传 · '+(n+1)+' / '+count)
    })
    const total=items.length;clear();after('已提交 '+total+' 张带水印照片。')
  }catch(e){msg(e.message,true)}
  finally{lock(false);repaint()}
}
$('#permission').value='';$('#refresh').onclick=refresh
$('#wx').hidden=!/MicroMessenger/i.test(navigator.userAgent)
repaint();refresh()
})()
