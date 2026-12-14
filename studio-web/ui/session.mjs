export const SESSION_KEY='ventures.runtime.selection.v1';
export function readSelection(storage,receipts,ids){let raw;try{raw=storage.getItem(SESSION_KEY)}catch{}if(raw!==null&&raw!==undefined){try{const x=JSON.parse(raw);if(x?.disabled===true)return null;if(ids.includes(x?.id))return {id:x.id,confirmed:x.confirmed===true};return null}catch{return null}}const last=receipts.find(x=>x.kind==='MODEL_LOADED'&&ids.includes(x.model));return last?{id:last.model,confirmed:true}:null}
export function writeSelection(storage,id,confirmed=false){try{storage.setItem(SESSION_KEY,JSON.stringify(id?{id,confirmed}:{disabled:true}));return true}catch{return false}}
export function restorationPlan(selection,{cpuId,cached,gpu}){if(!selection)return 'none';if(selection.id===cpuId)return selection.confirmed?'cpu-cache-only':'manual';if(!gpu)return 'gpu-unavailable';return cached?'gpu-cache':'manual'}

export const RUNTIME_MARK='ventures.runtime.inflight.v1';
export function isMobileDevice(n={}){return /iPhone|iPad|iPod|Android/i.test(n.userAgent||'')||(/Mac/i.test(n.platform||'')&&(n.maxTouchPoints||0)>1)}
export function loadPolicy({mobile,backend,modelId}){if(!mobile)return 'allow';return backend==='cpu'&&['smollm2-135m-onnx-q8-cpu','smollm2-360m-onnx-q8-cpu','qwen2.5-0.5b-onnx-q8-cpu','smollm2-1.7b-onnx-q4-cpu','qwen2.5-1.5b-onnx-q8-cpu'].includes(modelId)?'allow':'desktop-only'}
export function readInterrupted(storage){try{const x=JSON.parse(storage.getItem(RUNTIME_MARK)||'null');return x&&typeof x.id==='string'?x:null}catch{return null}}
export function markRuntime(storage,id,phase){try{storage.setItem(RUNTIME_MARK,JSON.stringify({id,phase,at:Date.now()}))}catch{}}
export function clearRuntime(storage,id){try{if(!id||readInterrupted(storage)?.id===id)storage.removeItem(RUNTIME_MARK)}catch{}}
