'use strict';
const{contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('lab936Native',{invoke:(action,payload)=>ipcRenderer.invoke('936:invoke',action,payload||{})});
