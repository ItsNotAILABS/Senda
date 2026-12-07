const {contextBridge,ipcRenderer}=require("electron");
const call=(name,...args)=>ipcRenderer.invoke("trade:"+name,...args);
contextBridge.exposeInMainWorld("trade",Object.freeze({
 markets:()=>call("markets"),chart:(id,tf)=>call("chart",id,tf),quote:(id,usd,side)=>call("quote",id,usd,side),handoff:(mint,side,usd)=>call("handoff",mint,side,usd),wallet:address=>call("wallet",address),ai:(id,tf,model,question)=>call("ai",id,tf,model,question),open:key=>call("open",key),research:(kind,id,tf,input)=>call("research",kind,id,tf,input),researchHistory:()=>call("researchHistory"),nativeTape:(id,pool,tf)=>call("nativeTape",id,pool,tf)
}));
