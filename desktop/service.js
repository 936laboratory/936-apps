'use strict';
const crypto=require('node:crypto'),os=require('node:os');
const fs=require('node:fs'),path=require('node:path');
const {spawn}=require('node:child_process');
const {Readable}=require('node:stream');
const ACCOUNTS='https://accounts.936laboratory.com',API='https://api.936laboratory.com';
const digest=s=>crypto.createHash('sha256').update(s).digest('hex');
async function transport(origin,path,method='GET',body,token){
 const res=await fetch(origin+path,{method,redirect:'error',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(120000)});
 const raw=await res.text();if(raw.length>2*1024*1024)throw new Error('响应过长，请缩短对话后重试。');
 let data;try{data=JSON.parse(raw);}catch{throw new Error('服务暂时不可用，请稍后重试。');}return{status:res.status,data};
}
const LOCAL_MODELS={
 'local:936-0.1':{model:'936-0.1',file:'936-0.1-Final-Q4_K_M.gguf',size:91230560,template:'chat-template-936.txt',url:'https://download.936laboratory.com/models/936-0.1-Final/936-0.1-Final-Q4_K_M.gguf'},
 'local:936-0.5':{model:'936-0.5',file:'936-0.5-exp-3-Q4_K_M.gguf',size:397807520,template:'chat-template-qwen.txt',url:'https://download.936laboratory.com/models/936-0.5-series/936-0.5-exp-3-Q4_K_M.gguf'}
};
function createService({vault,remote=transport,clock=Date.now,dataDir,runtimeDir}={}){
 let token='',profile=null,mode='',pending=null,busy=false;
 let running=null;const downloads={};
 const modelDir=dataDir?path.resolve(dataDir):path.join(process.cwd(),'models');
 const runtime=runtimeDir?path.resolve(runtimeDir):path.join(__dirname,'../local-runtime');
 const publicProfile=()=>profile?{username:profile.username,retainData:profile.retainData===true&&vault.available()}:null;
 const save=()=>{if(vault.available())vault.put('session',JSON.stringify({token,mode}));};
 async function refresh(){const r=await remote(API,'/v1/account','GET',null,token);if(r.status!==200)throw new Error('登录已失效，请重新登录。');profile=r.data;}
 const modelPath=id=>path.join(modelDir,LOCAL_MODELS[id].file);
 const downloaded=id=>{try{return fs.statSync(modelPath(id)).size===LOCAL_MODELS[id].size;}catch{return false;}};
 function localList(){return Object.keys(LOCAL_MODELS).map(id=>{const st=downloads[id]||{};return{id,downloaded:downloaded(id),downloading:!!st.downloading,progress:st.progress||0,size:LOCAL_MODELS[id].size,error:st.error||''};});}
 async function download(id){
  const model=LOCAL_MODELS[id];if(!model)throw new Error('不支持的模型。');
  if(downloaded(id))return{started:false,downloaded:true};
  if(downloads[id]&&downloads[id].downloading)return{started:true};
  fs.mkdirSync(modelDir,{recursive:true});
  downloads[id]={downloading:true,progress:0,received:0,error:''};
  (async()=>{
   const target=modelPath(id),tmp=target+'.part';
   try{
    const res=await fetch(model.url,{redirect:'follow',signal:AbortSignal.timeout(1800000)});
    if(!res.ok||!res.body)throw new Error('HTTP '+res.status);
    const out=fs.createWriteStream(tmp);
    const reader=res.body.getReader();let received=0;
    try{
     while(true){
      const{value,done}=await reader.read();if(done)break;
      if(!out.write(Buffer.from(value)))await new Promise(r=>out.once('drain',r));
      received+=value.length;
      downloads[id].received=received;
      downloads[id].progress=Math.min(99,Math.round(received/model.size*100));
     }
     await new Promise((resolve,reject)=>out.end(err=>err?reject(err):resolve()));
    }catch(e){out.destroy();throw e;}
    if(fs.statSync(tmp).size!==model.size)throw new Error('文件校验失败。');
    fs.renameSync(tmp,target);
    downloads[id]={downloading:false,progress:100,received:model.size,error:''};
   }catch(e){
    try{fs.unlinkSync(tmp);}catch{}
    downloads[id]={downloading:false,progress:0,received:0,error:'下载失败，请稍后重试。'};
   }
  })();
  return{started:true};
 }
 function freePort(){return new Promise((resolve,reject)=>{const srv=require('node:net').createServer();srv.listen(0,'127.0.0.1',()=>{const port=srv.address().port;srv.close(()=>resolve(port));});srv.on('error',reject);});}
 function stopServer(){if(running){try{running.child.kill();}catch{}running=null;}}
 async function ensureServer(id){
  const platform=process.platform;
  if(platform!=='win32'&&platform!=='linux')throw new Error('本地推理当前仅在 Windows 与 Linux 客户端提供。');
  if(running&&running.id===id&&running.child.exitCode===null)return running.port;
  stopServer();
  if(!downloaded(id))throw new Error('请先下载本地权重。');
  const model=LOCAL_MODELS[id],exe=path.join(runtime,platform==='win32'?'llama-server.exe':'llama-server');
  if(!fs.existsSync(exe))throw new Error('本地推理组件缺失，请重新安装客户端。');
  const port=await freePort(),threads=Math.max(1,Math.min(8,os.cpus().length));
  const child=spawn(exe,['--model',modelPath(id),'--host','127.0.0.1','--port',String(port),'-c','2048','-t',String(threads),'--chat-template-file',path.join(runtime,model.template),'--no-webui','--no-warmup'],{cwd:runtime,windowsHide:true,env:platform==='linux'?{...process.env,LD_LIBRARY_PATH:runtime}:process.env,stdio:['ignore','ignore','pipe']});
  let spawnError='';
  child.on('error',e=>{spawnError=e.message||'spawn failed';});
  child.stderr.on('data',()=>{});
  running={id,child,port};
  child.on('exit',()=>{if(running&&running.child===child)running=null;});
  const deadline=clock()+120000;
  while(clock()<deadline){
   if(spawnError){running=null;throw new Error('本地推理组件无法启动。');}
   if(child.exitCode!==null){running=null;throw new Error('本地推理启动失败。');}
   try{const r=await fetch('http://127.0.0.1:'+port+'/health',{signal:AbortSignal.timeout(1500)});if(r.ok)return port;}catch{}
   await new Promise(r=>setTimeout(r,600));
  }
  stopServer();throw new Error('本地推理启动超时。');
 }
 async function invoke(action,payload={}){
  if(action==='status'){
   if(!token){try{const v=JSON.parse(vault.get('session')||'null');if(v&&v.mode==='account'){token=v.token;mode=v.mode;}else if(v){vault.remove('session');}}catch{vault.remove('session');}}
   if(!token)return{loggedIn:false};
   try{await refresh();return{loggedIn:true,user:publicProfile(),persistent:vault.available()};}catch{return{loggedIn:false,message:'请检查网络连接，或重新登录。'};}
  }
  if(action==='deviceInfo')return{platform:process.platform,memory:Math.round(os.totalmem()/1073741824*10)/10,cores:os.cpus().length};
  if(action==='localModels')return{models:localList()};
  if(action==='localDownload')return download(payload.id);
  if(action==='chatLocal'){
   if(busy)throw new Error('请等待当前回复完成。');
   const id='local:'+String(payload.model||'');
   if(!LOCAL_MODELS[id]||!Array.isArray(payload.messages)||payload.messages.length>80||!payload.messages.every(m=>['user','assistant','system'].includes(m.role)&&typeof m.content==='string'&&m.content.length<=16000)||JSON.stringify(payload).length>128000)throw new Error('请缩短对话后重试。');
   if(!downloaded(id))throw new Error('请先下载本地权重。');
   busy=true;
   try{
    const port=await ensureServer(id);
    const r=await fetch('http://127.0.0.1:'+port+'/v1/chat/completions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({model:LOCAL_MODELS[id].model,messages:payload.messages,max_tokens:200,stream:false}),signal:AbortSignal.timeout(180000)});
    if(r.status!==200)throw new Error('本地推理暂时不可用，请稍后重试。');
    return await r.json();
   }finally{busy=false;}
  }
  if(action==='accountStart'){
   const verifier=crypto.randomBytes(32).toString('base64url'),challenge=crypto.createHash('sha256').update(verifier).digest('base64url');
   const r=await remote(ACCOUNTS,'/api/client-auth/start','POST',{client_id:'936-inference-service',code_challenge_method:'S256',code_challenge:challenge});
   if(r.status!==200)throw new Error('暂时无法开始登录，请稍后重试。');
   const u=new URL(r.data.verification_uri);if(u.origin!==ACCOUNTS||u.pathname!=='/auth'||!/^[A-Za-z0-9_-]{43}$/.test(u.searchParams.get('request')||''))throw new Error('无法打开授权页面。');
   pending={verifier,device:r.data.device_code,expires:clock()+r.data.expires_in*1000};return{verification_uri:u.href};
  }
  if(action==='accountPoll'){
   if(!pending||pending.expires<clock()){pending=null;throw new Error('授权已过期，请重新登录。');}
   const r=await remote(ACCOUNTS,'/api/client-auth/poll','POST',{device_code:pending.device,code_verifier:pending.verifier});
   if(r.status===202||r.status===429)return{loggedIn:false,pending:true};
   if(r.status!==200){pending=null;throw new Error('授权未完成，请重新登录。');}
   token=r.data.access_token;profile=r.data.user;mode='account';pending=null;save();return{loggedIn:true,user:publicProfile(),persistent:vault.available()};
  }
  if(action==='logout'){
   if(mode==='account'&&token){try{await remote(ACCOUNTS,'/api/client-auth/revoke','POST',{},token);}catch{throw new Error('暂时无法退出，请检查网络后重试。');}}
   token='';profile=null;pending=null;vault.remove('session');return{ok:true};
  }
  if(!token||!profile)throw new Error('请先登录。');
  if(action==='models'){
   const r=await remote(API,'/v1/models','GET',null,token);if(r.status!==200)throw new Error('暂时无法载入模型。');
   return{models:(r.data.data||[]).filter(m=>['936-0.1','936-0.5'].includes(m.id)).map(m=>({id:m.id,name:m.id,desc:''}))};
  }
  const history='history-'+digest(profile.username);
  if(action==='historyLoad'){
   if(!publicProfile().retainData){vault.remove(history);return{chats:[],currentId:null,retainData:false};}
   try{return{...JSON.parse(vault.get(history)||'{"chats":[],"currentId":null}'),retainData:true};}catch{return{chats:[],currentId:null,retainData:true};}
  }
  if(action==='historySave'){
   if(publicProfile().retainData){const raw=JSON.stringify(payload);if(raw.length>2*1024*1024)throw new Error('对话记录过长。');vault.put(history,raw);}return{ok:true};
  }
  if(action==='chat'){
   if(busy)throw new Error('请等待当前回复完成。');
   if(!['936-0.1','936-0.5'].includes(payload.model)||!Array.isArray(payload.messages)||payload.messages.length>80||!payload.messages.every(m=>['user','assistant','system'].includes(m.role)&&typeof m.content==='string'&&m.content.length<=16000)||JSON.stringify(payload).length>128000)throw new Error('请缩短对话后重试。');
   busy=true;try{const r=await remote(API,'/v1/chat/completions','POST',{model:payload.model,messages:payload.messages,max_tokens:200,stream:false},token);if(r.status!==200)throw new Error(r.status===401?'登录已失效，请重新登录。':'暂时无法回复，请稍后重试。');return r.data;}finally{busy=false;}
  }
  throw new Error('不支持此操作。');
 }
 function shutdown(){stopServer();}
 return{invoke,shutdown};
}
module.exports={createService,ACCOUNTS,API,LOCAL_MODELS};
