'use strict';
const os=require('node:os'),net=require('node:net');
const fs=require('node:fs'),path=require('node:path');
const {spawn}=require('node:child_process');
const API='https://api.936laboratory.com';
const DOWNLOAD_HOSTS=new Set(['download.936laboratory.com','api.936laboratory.com']);
const KEY_RE=/^[A-Za-z0-9._-]{8,512}$/,FILE_RE=/^[A-Za-z0-9._-]{1,128}$/,TEMPLATE_RE=/^[A-Za-z0-9._-]{1,64}$/;
const CACHE_MS=30000,MAX_HISTORY=2*1024*1024,MAX_BODY=2*1024*1024;
const MAX_MESSAGES=80,MAX_CONTENT=16000,MAX_REQUEST=128000,MAX_INPUT=8192;
function fail(code,message,cause){const error=new Error(message);error.code=code;if(cause!==undefined)error.cause=cause;return error;}
function clip(value,limit){return typeof value==='string'?value.slice(0,limit).trim():'';}
async function transport(origin,route,method='GET',body,token){
 let response;
 try{response=await fetch(origin+route,{method,redirect:'error',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(120000)});}
 catch(error){throw fail('E_NETWORK','网络不可用，请检查网络连接后重试。',error);}
 let raw;
 try{raw=await response.text();}
 catch(error){throw fail('E_NETWORK','网络不可用，请检查网络连接后重试。',error);}
 if(raw.length>MAX_BODY)throw fail('E_RESPONSE_TOO_LONG','响应过长，请稍后重试。');
 if(!raw.trim())return{status:response.status,data:{}};
 let data;try{data=JSON.parse(raw);}catch{data=null;}
 if(data===null){if(response.status>=400)return{status:response.status,data:{}};throw fail('E_UPSTREAM','服务暂时不可用，请稍后重试。');}
 return{status:response.status,data};
}
function normalizeModel(raw){
 if(!raw||typeof raw!=='object')return null;
 const id=clip(raw.id,200);if(!id)return null;
 const type=raw.type==='embedding'?'embedding':'chat';
 const model={id,name:clip(raw.name,200)||id,type};
 if(type==='embedding'){const dimensions=Number(raw.dimensions);if(Number.isFinite(dimensions)&&dimensions>0)model.dimensions=Math.round(dimensions);}
 if(typeof raw.desc==='string'&&raw.desc.trim())model.desc=raw.desc.trim().slice(0,2000);
 if(typeof raw.version==='string'&&raw.version.trim())model.version=raw.version.trim().slice(0,40);
 return model;
}
function readModels(data){
 const list=Array.isArray(data&&data.data)?data.data:[];
 return list.map(normalizeModel).filter(Boolean);
}
function resolveModel(list,id){
 if(!Array.isArray(list)||typeof id!=='string'||!id)return null;
 const exact=list.find(model=>model.id===id);
 if(exact)return exact;
 for(const model of list){
  if(!model||model.type!=='embedding'||typeof model.version!=='string'||!model.version)continue;
  if(id===model.id+'-'+model.version)return model;
 }
 return null;
}
function normalizeDownload(raw){
 if(!raw||typeof raw!=='object')return null;
 const model=clip(raw.model,200);
 const id=clip(raw.id,200)||(model?'local:'+model:'');
 if(!id)return null;
 const size=Number(raw.size),memory=Number(raw.min_memory_gb),cores=Number(raw.min_cores);
 return{id,model,name:clip(raw.name,200)||model||id,file:clip(raw.file,200),size:Number.isFinite(size)&&size>0?Math.floor(size):0,url:clip(raw.url,2000),template:clip(raw.template,200),quantization:clip(raw.quantization,40),min_memory_gb:Number.isFinite(memory)&&memory>0?Math.floor(memory):0,min_cores:Number.isFinite(cores)&&cores>0?Math.floor(cores):0};
}
function readDownloads(data){
 const list=Array.isArray(data&&data.data)?data.data:[];
 return list.map(normalizeDownload).filter(Boolean);
}
function downloadTarget(entry){
 if(!FILE_RE.test(entry.file))throw fail('E_UPSTREAM','本地权重文件信息无效，请稍后重试。');
 if(!TEMPLATE_RE.test(entry.template))throw fail('E_UPSTREAM','本地权重模板信息无效，请稍后重试。');
 if(!Number.isInteger(entry.size)||entry.size<=0)throw fail('E_UPSTREAM','本地权重大小信息无效，请稍后重试。');
 let url;try{url=new URL(entry.url);}catch{throw fail('E_UPSTREAM','下载地址无效，请稍后重试。');}
 if(url.protocol!=='https:'||!DOWNLOAD_HOSTS.has(url.hostname)||url.username||url.password||(url.port&&url.port!=='443'))throw fail('E_UPSTREAM','下载地址无效，请稍后重试。');
 return{id:entry.id,model:entry.model||entry.name||entry.id,file:entry.file,size:entry.size,template:entry.template,url:url.href};
}
function createService({vault,remote=transport,clock=Date.now,dataDir,runtimeDir}={}){
 const store=vault&&typeof vault==='object'?vault:{available:()=>false,get:()=>null,put(){},remove(){}};
 const available=()=>{try{return !!store.available();}catch{return false;}};
 let apiKey='',keyLoaded=false,busy=false,running=null,memoryHistory=null;
 let modelsCache=null,downloadsCache;
 const downloadsState={};
 const modelDir=dataDir?path.resolve(dataDir):path.join(process.cwd(),'models');
 const runtime=runtimeDir?path.resolve(runtimeDir):path.join(__dirname,'../local-runtime');
 const cacheFile=path.join(modelDir,'downloads-cache.json');
 function loadKey(){
  if(keyLoaded)return;
  keyLoaded=true;
  if(!available())return;
  let raw=null;try{raw=store.get('session');}catch{raw=null;}
  if(typeof raw!=='string'||!raw)return;
  try{
   const saved=JSON.parse(raw),key=typeof saved.key==='string'?saved.key.trim():'';
   if(KEY_RE.test(key))apiKey=key;
   else try{store.remove('session');}catch{}
  }catch{try{store.remove('session');}catch{}}
 }
 function requireKey(){
  loadKey();
  if(!apiKey)throw fail('E_KEY_MISSING','请先填写 API Key。');
 }
 async function request(origin,route,method,body,token){
  try{const result=await remote(origin,route,method,body,token);if(!result||typeof result.status!=='number')throw new Error('invalid response');return result;}
  catch(error){if(error&&error.code)throw error;throw fail('E_NETWORK','网络不可用，请检查网络连接后重试。',error);}
 }
 async function fetchModels(force){
  requireKey();
  if(!force&&modelsCache&&clock()-modelsCache.at<CACHE_MS)return modelsCache.list;
  const result=await request(API,'/v1/models','GET',null,apiKey);
  if(result.status===401)throw fail('E_KEY_INVALID','API Key 无效，请检查后重试。');
  if(result.status===429)throw fail('E_RATE_LIMITED','请求过多，请稍后再试。');
  if(result.status!==200)throw fail('E_UPSTREAM','暂时无法载入模型列表，请稍后重试。');
  const list=readModels(result.data);
  modelsCache={at:clock(),list};
  return list;
 }
 function readDownloadCache(){
  try{
   const raw=fs.readFileSync(cacheFile,'utf8');
   if(raw.length>1024*1024)return null;
   const saved=JSON.parse(raw);
   if(!saved||!Array.isArray(saved.models))return null;
   const list=saved.models.map(normalizeDownload).filter(Boolean);
   return list.length?{at:Number(saved.at)||0,list}:null;
  }catch{return null;}
 }
 function writeDownloadCache(list){
  try{fs.mkdirSync(modelDir,{recursive:true});fs.writeFileSync(cacheFile,JSON.stringify({at:clock(),models:list}));}catch{}
 }
 async function fetchDownloads(force){
  if(downloadsCache===undefined)downloadsCache=readDownloadCache()||null;
  if(!force&&downloadsCache&&clock()-downloadsCache.at<CACHE_MS)return downloadsCache.list;
  try{
   const result=await request(API,'/v1/downloads','GET',null,null);
   if(result.status!==200)throw fail('E_UPSTREAM','暂时无法载入本地权重列表，请稍后重试。');
   const list=readDownloads(result.data);
   downloadsCache={at:clock(),list};
   writeDownloadCache(list);
   return list;
  }catch(error){if(downloadsCache&&downloadsCache.list.length)return downloadsCache.list;throw error;}
 }
 function isDownloaded(entry){
  if(!FILE_RE.test(entry.file)||!(entry.size>0))return false;
  try{return fs.statSync(path.join(modelDir,entry.file)).size===entry.size;}catch{return false;}
 }
 function localModels(){
  return fetchDownloads().then(list=>({models:list.map(entry=>{
   const state=downloadsState[entry.id]||{};
   const done=isDownloaded(entry);
   return{id:entry.id,downloaded:done,downloading:!!state.downloading,progress:done?100:(state.progress||0),size:entry.size,error:state.error||''};
  })}));
 }
 async function runDownload(target){
  const filePath=path.join(modelDir,target.file),tmp=filePath+'.part';
  try{
   let response;
   try{response=await fetch(target.url,{redirect:'follow',signal:AbortSignal.timeout(1800000)});}
   catch(error){throw fail('E_NETWORK','下载失败，请检查网络后重试。',error);}
   if(!response.ok||!response.body)throw fail('E_UPSTREAM','下载失败，请稍后重试。');
   try{const finalUrl=new URL(response.url);if(finalUrl.protocol!=='https:'||!DOWNLOAD_HOSTS.has(finalUrl.hostname)||finalUrl.username||finalUrl.password)throw fail('E_UPSTREAM','下载地址无效，请稍后重试。');}catch(error){if(error&&error.code)throw error;throw fail('E_UPSTREAM','下载地址无效，请稍后重试。');}
   fs.mkdirSync(modelDir,{recursive:true});
   const out=fs.createWriteStream(tmp),reader=response.body.getReader();
   let received=0;
   try{
    while(true){
     const{value,done}=await reader.read();if(done)break;
     if(!out.write(Buffer.from(value)))await new Promise(resolve=>out.once('drain',resolve));
     received+=value.length;
     const state=downloadsState[target.id];
     if(state){state.received=received;state.progress=Math.min(99,Math.round(received/target.size*100));}
    }
    await new Promise((resolve,reject)=>out.end(error=>error?reject(error):resolve()));
   }catch(error){out.destroy();throw error;}
   let actual=0;try{actual=fs.statSync(tmp).size;}catch{}
   if(actual!==target.size){try{fs.unlinkSync(tmp);}catch{}throw fail('E_UPSTREAM','文件校验失败，请稍后重试。');}
   fs.renameSync(tmp,filePath);
   downloadsState[target.id]={downloading:false,progress:100,received:target.size,error:''};
  }catch{
   try{fs.unlinkSync(tmp);}catch{}
   downloadsState[target.id]={downloading:false,progress:0,received:0,error:'下载失败，请稍后重试。'};
  }
 }
 async function localDownload(payload){
  const id=clip(payload.id,200);
  if(!id)throw fail('E_UNSUPPORTED','不支持的模型。');
  const list=await fetchDownloads();
  const entry=list.find(item=>item.id===id);
  if(!entry)throw fail('E_UNSUPPORTED','不支持的模型。');
  const target=downloadTarget(entry);
  if(isDownloaded(entry))return{started:false,downloaded:true};
  if(downloadsState[id]&&downloadsState[id].downloading)return{started:true};
  fs.mkdirSync(modelDir,{recursive:true});
  downloadsState[id]={downloading:true,progress:0,received:0,error:''};
  runDownload(target).catch(()=>{});
  return{started:true};
 }
 function freePort(){
  return new Promise((resolve,reject)=>{
   const server=net.createServer();
   server.listen(0,'127.0.0.1',()=>{const port=server.address().port;server.close(()=>resolve(port));});
   server.on('error',reject);
  });
 }
 function stopServer(){if(running){try{running.child.kill();}catch{}running=null;}}
 async function ensureServer(target){
  const platform=process.platform;
  if(platform!=='win32'&&platform!=='linux')throw fail('E_LOCAL_UNAVAILABLE','本地推理当前仅在 Windows 与 Linux 客户端提供。');
  if(running&&running.id===target.id&&running.child.exitCode===null)return running.port;
  stopServer();
  if(!isDownloaded(target))throw fail('E_NO_LOCAL_WEIGHTS','请先下载本地权重。');
  const executable=path.join(runtime,platform==='win32'?'llama-server.exe':'llama-server');
  if(!fs.existsSync(executable))throw fail('E_LOCAL_START','本地推理组件缺失，请重新安装客户端。');
  const port=await freePort(),threads=Math.max(1,Math.min(8,os.cpus().length));
  const child=spawn(executable,['--model',path.join(modelDir,target.file),'--host','127.0.0.1','--port',String(port),'-c','2048','-t',String(threads),'--chat-template-file',path.join(runtime,target.template),'--no-webui','--no-warmup'],{cwd:runtime,windowsHide:true,env:platform==='linux'?{...process.env,LD_LIBRARY_PATH:runtime}:process.env,stdio:['ignore','ignore','pipe']});
  let spawnError='';
  child.on('error',error=>{spawnError=error.message||'spawn failed';});
  child.stderr.on('data',()=>{});
  running={id:target.id,child,port};
  child.on('exit',()=>{if(running&&running.child===child)running=null;});
  const deadline=clock()+120000;
  while(clock()<deadline){
   if(spawnError){running=null;throw fail('E_LOCAL_START','本地推理组件无法启动。');}
   if(child.exitCode!==null){running=null;throw fail('E_LOCAL_START','本地推理启动失败。');}
   try{const response=await fetch('http://127.0.0.1:'+port+'/health',{signal:AbortSignal.timeout(1500)});if(response.ok)return port;}catch{}
   await new Promise(resolve=>setTimeout(resolve,600));
  }
  stopServer();
  throw fail('E_LOCAL_TIMEOUT','本地推理启动超时。');
 }
 function validateMessages(messages){
  if(!Array.isArray(messages)||messages.length>MAX_MESSAGES)throw fail('E_TOO_LONG','请缩短对话后重试。');
  for(const message of messages){
   if(!message||typeof message!=='object')throw fail('E_TOO_LONG','对话内容无效。');
   if(!['user','assistant','system'].includes(message.role))throw fail('E_TOO_LONG','对话内容无效。');
   if(typeof message.content!=='string')throw fail('E_TOO_LONG','对话内容无效。');
   if(message.content.length>MAX_CONTENT)throw fail('E_TOO_LONG','对话内容过长，请缩短后重试。');
  }
  let encoded='';
  try{encoded=JSON.stringify(messages);}catch{throw fail('E_TOO_LONG','对话内容无效。');}
  if(encoded.length>MAX_REQUEST)throw fail('E_TOO_LONG','请缩短对话后重试。');
 }
 async function chatLocal(payload){
  if(busy)throw fail('E_BUSY','请等待当前回复完成。');
  const model=clip(payload.model,200);
  if(!model)throw fail('E_MODEL_UNKNOWN','找不到该本地模型。');
  const id=model.startsWith('local:')?model:'local:'+model;
  const list=await fetchDownloads();
  const entry=list.find(item=>item.id===id);
  if(!entry)throw fail('E_MODEL_UNKNOWN','找不到该本地模型。');
  const target=downloadTarget(entry);
  validateMessages(payload.messages);
  if(!isDownloaded(entry))throw fail('E_NO_LOCAL_WEIGHTS','请先下载本地权重。');
  busy=true;
  try{
   const port=await ensureServer(target);
   let response;
   try{response=await fetch('http://127.0.0.1:'+port+'/v1/chat/completions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({model:target.model,messages:payload.messages,max_tokens:200,stream:false}),signal:AbortSignal.timeout(180000)});}
   catch{throw fail('E_UPSTREAM','本地推理暂时不可用，请稍后重试。');}
   if(response.status!==200)throw fail('E_UPSTREAM','本地推理暂时不可用，请稍后重试。');
   try{return await response.json();}catch{throw fail('E_UPSTREAM','本地推理返回异常，请稍后重试。');}
  }finally{busy=false;}
 }
 async function chat(payload){
  if(busy)throw fail('E_BUSY','请等待当前回复完成。');
  requireKey();
  const model=clip(payload.model,200);
  if(!model)throw fail('E_MODEL_UNKNOWN','模型不存在。');
  validateMessages(payload.messages);
  const list=await fetchModels(false);
  const found=list.find(item=>item.id===model);
  if(!found||found.type!=='chat')throw fail('E_MODEL_UNKNOWN','模型不存在。');
  busy=true;
  try{
   const result=await request(API,'/v1/chat/completions','POST',{model,messages:payload.messages,max_tokens:200,stream:false},apiKey);
   if(result.status===401)throw fail('E_KEY_INVALID','API Key 无效，请重新填写。');
   if(result.status===429)throw fail('E_RATE_LIMITED','请求过多，请稍后再试。');
   if(result.status===413)throw fail('E_TOO_LONG','对话过长，请缩短后重试。');
   if(result.status!==200)throw fail('E_UPSTREAM','暂时无法回复，请稍后重试。');
   return result.data;
  }finally{busy=false;}
 }
 async function embedding(payload){
  requireKey();
  const model=clip(payload.model,200);
  if(!model)throw fail('E_MODEL_UNKNOWN','模型不存在。');
  const input=typeof payload.input==='string'?payload.input:'';
  if(!input.trim())throw fail('E_TOO_LONG','请输入需要向量化的文本。');
  if(input.length>MAX_INPUT)throw fail('E_TOO_LONG','文本过长，请缩短后重试。');
  const found=resolveModel(await fetchModels(false),model);
  if(!found||found.type!=='embedding')throw fail('E_MODEL_UNKNOWN','模型不存在。');
  const result=await request(API,'/v1/embeddings','POST',{model,input,encoding_format:'float'},apiKey);
  if(result.status===401)throw fail('E_KEY_INVALID','API Key 无效，请重新填写。');
  if(result.status===404)throw fail('E_MODEL_UNKNOWN','模型不存在。');
  if(result.status===429)throw fail('E_RATE_LIMITED','请求过多，请稍后再试。');
  if(result.status!==200)throw fail('E_UPSTREAM','暂时无法生成向量，请稍后重试。');
  const rows=Array.isArray(result.data&&result.data.data)?result.data.data:[];
  const row=rows.length?rows[0]:null;
  const vector=row&&Array.isArray(row.embedding)?row.embedding:null;
  if(!vector||!vector.length||!vector.every(value=>typeof value==='number'&&Number.isFinite(value)))throw fail('E_UPSTREAM','向量结果异常，请稍后重试。');
  const echoed=typeof result.data.model==='string'&&result.data.model?result.data.model:model;
  return{model:echoed,dimensions:vector.length,embedding:vector};
 }
 function historyLoad(){
  const empty={chats:[],currentId:null};
  let raw=null;
  if(available()){try{raw=store.get('history');}catch{raw=null;}}
  else raw=memoryHistory;
  if(typeof raw!=='string'||!raw)return empty;
  try{
   const saved=JSON.parse(raw);
   return{chats:Array.isArray(saved.chats)?saved.chats:[],currentId:typeof saved.currentId==='string'?saved.currentId:null};
  }catch{
   try{if(available())store.remove('history');}catch{}
   memoryHistory=null;
   return empty;
  }
 }
 function historySave(payload){
  if(!Array.isArray(payload.chats))throw fail('E_UNSUPPORTED','对话记录格式无效。');
  const chats=payload.chats,currentId=typeof payload.currentId==='string'?payload.currentId:null;
  let raw;try{raw=JSON.stringify({chats,currentId});}catch{throw fail('E_STORE','对话记录保存失败，请重试。');}
  if(raw.length>MAX_HISTORY)throw fail('E_TOO_LONG','对话记录过长。');
  if(available()){try{store.put('history',raw);}catch(error){throw fail('E_STORE','对话记录保存失败，请重试。',error);}}
  else memoryHistory=raw;
  return{ok:true};
 }
 async function keySave(payload){
  const key=clip(payload.key,2000);
  if(!KEY_RE.test(key))throw fail('E_KEY_INVALID','API Key 无效，请检查后重试。');
  const result=await request(API,'/v1/models','GET',null,key);
  if(result.status===401)throw fail('E_KEY_INVALID','API Key 无效，请检查后重试。');
  if(result.status===429)throw fail('E_RATE_LIMITED','请求过多，请稍后再试。');
  if(result.status!==200)throw fail('E_UPSTREAM','暂时无法校验 API Key，请稍后重试。');
  const models=readModels(result.data);
  apiKey=key;
  keyLoaded=true;
  if(available()){
   try{store.put('session',JSON.stringify({key}));}
   catch(error){apiKey='';throw fail('E_STORE','无法保存 API Key，请重试。',error);}
  }
  modelsCache={at:clock(),list:models};
  return{ok:true,models};
 }
 function keyClear(){
  apiKey='';
  keyLoaded=true;
  modelsCache=null;
  if(available()){try{store.remove('session');}catch(error){throw fail('E_STORE','无法清除 API Key，请重试。',error);}}
  return{ok:true};
 }
 async function dispatch(action,payload){
  if(action==='status'){loadKey();return{hasKey:!!apiKey,persistent:available()};}
  if(action==='keySave')return keySave(payload);
  if(action==='keyClear')return keyClear();
  if(action==='models')return{models:await fetchModels(false)};
  if(action==='downloads')return{models:await fetchDownloads()};
  if(action==='deviceInfo')return{platform:process.platform,memory:Math.round(os.totalmem()/1073741824*10)/10,cores:os.cpus().length};
  if(action==='localModels')return localModels();
  if(action==='localDownload')return localDownload(payload);
  if(action==='chatLocal')return chatLocal(payload);
  if(action==='chat')return chat(payload);
  if(action==='embedding')return embedding(payload);
  if(action==='historyLoad')return historyLoad();
  if(action==='historySave')return historySave(payload);
  throw fail('E_UNSUPPORTED','不支持此操作。');
 }
 async function invoke(action,payload={}){
  try{return await dispatch(String(action||''),payload&&typeof payload==='object'?payload:{});}
  catch(error){
   if(error&&typeof error.code==='string'&&error.code)throw error;
   throw fail('E_UPSTREAM','暂时无法完成，请稍后重试。',error);
  }
 }
 function shutdown(){stopServer();}
 return{invoke,shutdown};
}
module.exports={createService,API,DOWNLOAD_HOSTS,resolveModel};
