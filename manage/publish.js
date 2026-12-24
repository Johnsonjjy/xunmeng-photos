'use strict';
// Publish only derivatives. Keep the main branch update atomic, never force a write.
const photoTools = (() => {
 const API='https://api.github.com', repo='/repos/Johnsonjjy/xunmeng-photos', base='main'
 const namePattern=/^xm-\d{13}-[a-f0-9]{8}-\d{1,5}-\d{1,5}-[a-zA-Z0-9_-]{1,78}\.jpg$/
 const isName=s=>namePattern.test(s)
 function id(){
   const bytes=crypto.getRandomValues(new Uint8Array(4))
   return Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('')
 }
 function groupCode(group) {
   return btoa(String.fromCharCode(...new TextEncoder().encode(group.trim().slice(0,14)||'年会现场'))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=/g,'')
 }
 function groupLabel(file){
   try{
     const enc=file.slice(0,-4).split('-').slice(5).join('-').replace(/-/g,'+').replace(/_/g,'/')
     return new TextDecoder().decode(Uint8Array.from(atob(enc),c=>c.charCodeAt(0)))
   } catch(_){return '现场'}
 }
 const fileName=(item,group)=>['xm',item.time,item.id,item.width,item.height,groupCode(group)].join('-')+'.jpg'
 const thumbFor=file=>file.replace(/\.jpg$/,'.webp')
 function geometry(width,height){
   const w=Math.min(Math.round(width*.195),Math.round(height*.5)),h=Math.round(w*590/810)
   return {w,h,x:width-w-Math.round(width*.027),y:height-h-Math.round(height*.036)}
 }
 function accepts(file){
   return file.size>0 && file.size<=30*1024*1024 && /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name) && (!file.type || /^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type))
 }
 const loadImage=src=>new Promise((resolve,reject)=>{
   const im=new Image()
   im.onload=()=>resolve(im);im.onerror=()=>reject(new Error('图片无法解码，请先转为 JPG 再试。'));im.src=src
 })
 const blob=(canvas,type,q)=>new Promise((resolve,reject)=>canvas.toBlob(v=>v&&v.size?resolve(v):reject(new Error('设备内存不足，请减少选片数量。')),type,q))
 let logo=null
 async function prepare(file){
   if(!accepts(file)) throw Error('请选择不超过 30 MB 的照片。')
   if(!logo)logo=await loadImage('mark.png')
   const url=URL.createObjectURL(file), c=document.createElement('canvas')
   try{
     const raw=await loadImage(url)
     const a=raw.naturalWidth,b=raw.naturalHeight
     if(Math.min(a,b)<100||a*b>64000000)throw Error('短边至少 100 像素，最多 6400 万像素。')
     const scale=Math.min(1,3840/Math.max(a,b))
     const width=Math.round(a*scale),height=Math.round(b*scale)
     c.width=width;c.height=height
     const ctx=c.getContext('2d',{alpha:false})
     if(!ctx)throw Error('设备内存不足，请重试。')
     ctx.fillStyle='#fff';ctx.fillRect(0,0,width,height);ctx.imageSmoothingQuality='high'
     ctx.drawImage(raw,0,0,width,height)
     const {w,h,x,y}=geometry(width,height)
     ctx.save();ctx.shadowColor='rgba(7,22,53,.6)';ctx.shadowBlur=Math.max(1,w/75);ctx.shadowOffsetY=Math.round(w*.007)
     ctx.drawImage(logo,x,y,w,h);ctx.restore()
     const photo=await blob(c,'image/jpeg',.93)
     if(photo.type!=='image/jpeg') throw Error('当前浏览器无法输出 JPG。')
     const t=document.createElement('canvas'),ratio=Math.min(1,960/Math.max(width,height))
     t.width=Math.round(width*ratio);t.height=Math.round(height*ratio)
     const tc=t.getContext('2d')
     tc.imageSmoothingQuality='high';tc.drawImage(c,0,0,t.width,t.height)
     const resized=await blob(t,'image/webp',.86)
     const thumb=resized.type==='image/webp'?resized:null
     t.width=t.height=1
     return {width,height,photo,thumb,time:Date.now(),id:id()}
   }finally{URL.revokeObjectURL(url);c.width=c.height=1}
 }
 function base64(data){
   return new Promise((resolve,reject)=>{
     const r=new FileReader()
     r.onerror=()=>reject(new Error('图片读取失败'))
     r.onload=()=>resolve(String(r.result).split(',')[1]);r.readAsDataURL(data)
   })
 }
 function client(key){
   if(!/^github_pat_[A-Za-z0-9_]{22,240}$/.test(key))throw Error('请使用仅限 xunmeng-photos 仓库的细粒度令牌。')
   let valid=true
   async function api(path,method='GET',body){
     if(!valid)throw Error('已断开连接')
     const ctl=new AbortController(), t=setTimeout(()=>ctl.abort(),90000)
     try{
       const response=await fetch(API+path,{method,headers:{'Authorization':'Bearer '+key,Accept:'application/vnd.github+json',...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,signal:ctl.signal,credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer'})
       if(!response.ok){
         if(response.status===401)throw Error('授权无效或已过期。请重新设置。')
         if([403,404].includes(response.status))throw Error('GitHub 拒绝操作，请核对仓库选择、Contents 写入权限和请求额度。')
         if([409,422].includes(response.status))throw Error('仓库已更新或提交冲突，请刷新已发布列表后重试。')
         throw Error('GitHub 操作失败（'+response.status+'）')
       }
       return await response.json()
     }catch(e){
       if(e instanceof TypeError||e.name==='AbortError')throw Error('无法确认 GitHub 响应。请检查网络，刷新列表确认是否已发布，再重试。')
       throw e
     }finally{clearTimeout(t)}
   }
   async function connect(){
     const profile=await api('/user')
     if(profile.login.toLowerCase()!=='johnsonjjy')throw Error('仅相册所有者可以管理照片。')
     const r=await api(repo)
     if(!r.permissions||!r.permissions.push||r.default_branch!==base)throw Error('此账号没有管理该相册的权限。')
   }
   async function head(){
     const revision=(await api(repo+'/git/ref/heads/'+base)).object.sha
     const tree=(await api(repo+'/git/commits/'+revision)).tree.sha
     const entries=await api(repo+'/git/trees/'+tree+'?recursive=1')
     if(entries.truncated)throw Error('文件数量太多，暂时无法核对相册。')
     return {revision,tree,files:new Map(entries.tree.map(p=>[p.path,p]))}
   }
   async function apply(s,edits,message){
     const tree=(await api(repo+'/git/trees','POST',{base_tree:s.tree,tree:edits})).sha
     const commit=(await api(repo+'/git/commits','POST',{message,tree,parents:[s.revision]})).sha
     const ref=await api(repo+'/git/refs/heads/'+base,'PATCH',{sha:commit,force:false})
     if(ref.object.sha!==commit)throw Error('请刷新相册确认发布结果。')
     return commit
   }
   async function publish(items,group,report){
     if(items.length<1||items.length>20)throw Error('请选择 1 至 20 张照片')
     const s=await head(),edits=[]
     let sum=0
     s.files.forEach(f=>sum+=(f.size||0))
     for(const item of items)sum+=item.photo.size+(item.thumb?item.thumb.size:0)
     if(sum>960000000)throw Error('相册即将达到 GitHub Pages 空间上限，请先整理已有照片。')
     async function add(path,file){
       if(s.files.has(path)||edits.some(edit=>edit.path===path))throw Error('存在同名照片，请核对已发布列表。')
       const info=await api(repo+'/git/blobs','POST',{encoding:'base64',content:await base64(file)})
       edits.push({path,type:'blob',mode:'100644',sha:info.sha})
     }
     for(let i=0;i<items.length;i++){
       report(i,items.length)
       const item=items[i],file=fileName(item,group)
       if(!isName(file)||item.photo.type!=='image/jpeg'||(item.thumb&&item.thumb.type!=='image/webp'))throw Error('照片数据不正确')
       await add('photos/'+file,item.photo)
       if(item.thumb)await add('preview/'+thumbFor(file),item.thumb)
     }
     report(items.length,items.length)
     return apply(s,edits,'Publish '+items.length+' watermarked photos')
   }
   async function withdraw(file){
     if(!isName(file))throw Error('文件名不正确')
     const s=await head()
     if(!s.files.has('photos/'+file))throw Error('找不到该照片，请刷新列表。')
     const edits=['photos/'+file,'preview/'+thumbFor(file)].filter(p=>s.files.has(p)).map(path=>({type:'blob',mode:'100644',path,sha:null}))
     return apply(s,edits,'Unlist a photo from the gallery')
   }
   return {connect,publish,withdraw,disconnect(){valid=false;key=''}}
 }
 return {client,prepare,geometry,groupLabel,fileName,isName,accepts}
})()
