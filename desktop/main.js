'use strict';
const {app,BrowserWindow,Menu,ipcMain,safeStorage}=require('electron');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {createService}=require('./service');
const entry=path.join(__dirname,'../app/index.html');let win,service;
const allowed=new Set(['status','keySave','keyClear','models','downloads','deviceInfo','localModels','localDownload','chatLocal','chat','embedding','historyLoad','historySave']);
function invalid(){return{ok:false,code:'E_UNSUPPORTED',message:'操作无效。'};}
function vault(){
 const dir=path.join(app.getPath('userData'),'vault');fs.mkdirSync(dir,{recursive:true});
 const available=()=>safeStorage.isEncryptionAvailable()&&(process.platform!=='linux'||safeStorage.getSelectedStorageBackend()!=='basic_text');
 const name=n=>{if(!/^(session|history)$/.test(n))throw new Error('Invalid storage key');return path.join(dir,n+'.bin');};
 return{available,get(n){if(!available()||!fs.existsSync(name(n)))return null;return safeStorage.decryptString(fs.readFileSync(name(n)));},put(n,v){if(!available())return;const file=name(n);fs.writeFileSync(file+'.tmp',safeStorage.encryptString(v));fs.renameSync(file+'.tmp',file);},remove(n){try{fs.unlinkSync(name(n));}catch{}}};
}
async function start(){
 service=createService({vault:vault(),dataDir:path.join(app.getPath('userData'),'models'),runtimeDir:path.join(app.isPackaged?process.resourcesPath:path.join(__dirname,'..'),'local-runtime',process.platform==='linux'?'linux-x64':'win32-x64')});Menu.setApplicationMenu(null);
 win=new BrowserWindow({width:1180,height:800,minWidth:620,minHeight:500,title:'936-inference-service',backgroundColor:'#fff',icon:path.join(__dirname,'../app/assets/icon.ico'),webPreferences:{preload:path.join(__dirname,'preload.js'),contextIsolation:true,nodeIntegration:false,sandbox:true,webSecurity:true}});
 win.webContents.session.setPermissionRequestHandler((w,p,cb)=>cb(w===win.webContents&&p==='clipboard-sanitized-write'));
 win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
 win.webContents.on('will-navigate',(event,url)=>{if(url!==pathToFileURL(entry).href)event.preventDefault();});
 await win.loadFile(entry);
}
ipcMain.handle('936:invoke',async(event,action,payload)=>{
 try{
  if(!win||event.sender!==win.webContents||event.senderFrame?.url!==pathToFileURL(entry).href)return invalid();
  if(typeof action!=='string'||!allowed.has(action))return invalid();
  let size=0;try{size=JSON.stringify(payload||{}).length;}catch{return invalid();}
  if(size>2200000)return invalid();
  const data=await service.invoke(action,payload||{});
  return{ok:true,data};
 }catch(error){
  return{ok:false,code:(error&&error.code)||'E_UPSTREAM',message:(error&&error.message)||'操作未完成，请稍后重试。'};
 }
});
if(!app.requestSingleInstanceLock())app.quit();else{
 app.on('second-instance',()=>{if(win){if(win.isMinimized())win.restore();win.focus();}});
 app.on('before-quit',()=>{if(service)service.shutdown();});
 app.whenReady().then(start);app.on('window-all-closed',()=>app.quit());
}
