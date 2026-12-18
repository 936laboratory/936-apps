'use strict';
const{contextBridge,ipcRenderer}=require('electron');
const failure={ok:false,code:'E_UPSTREAM',message:'操作未完成，请稍后重试。'};
function normalize(result){
 if(!result||typeof result!=='object'||typeof result.ok!=='boolean')return{...failure};
 if(result.ok)return{ok:true,data:result.data};
 return{ok:false,code:typeof result.code==='string'&&result.code?result.code:failure.code,message:typeof result.message==='string'&&result.message?result.message:failure.message};
}
contextBridge.exposeInMainWorld('lab936Native',{invoke:(action,payload)=>ipcRenderer.invoke('936:invoke',String(action||''),payload&&typeof payload==='object'?payload:{}).then(normalize,()=>({...failure}))});
