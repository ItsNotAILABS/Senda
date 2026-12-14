export const CPU_MODEL={model_id:'smollm2-135m-onnx-q8-cpu',name:'SmolLM2 135M · CPU',tier:'CPU / WASM',purpose:'Lightweight local inference without WebGPU',model:'https://huggingface.co/onnx-community/SmolLM2-135M-Instruct-ONNX-MHA',overrides:{context_window_size:2048},cpu:true};
export const CPU_MODELS=[CPU_MODEL,{model_id:'smollm2-360m-onnx-q8-cpu',name:'SmolLM2 360M · CPU',tier:'Mobile balanced',model:'https://huggingface.co/onnx-community/SmolLM2-360M-Instruct-ONNX',overrides:{context_window_size:1024},cpu:true},{model_id:'qwen2.5-0.5b-onnx-q8-cpu',name:'Qwen 2.5 0.5B · CPU',tier:'Mobile advanced',model:'https://huggingface.co/onnx-community/Qwen2.5-0.5B-Instruct',overrides:{context_window_size:2048},cpu:true}];
export function cpuEngine(worker,onProgress){
 let seq=0,pending=new Map();
 function rejectAll(e){for(const p of pending.values())p.reject(e);pending.clear()}
 worker.onmessage=e=>{const x=e.data,p=pending.get(x.id);if(!p)return;if(x.progress){onProgress?.(x.progress);return}pending.delete(x.id);if(x.error)p.reject(Error(x.error));else p.resolve(x)};
 worker.onerror=e=>rejectAll(Error('CPU worker failed: '+(e.message||'runtime initialization error')));worker.onmessageerror=()=>rejectAll(Error('CPU worker message could not be decoded'));
 function request(action,data={}){return new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});worker.postMessage({id,action,...data})})}
 return {load:(cacheOnly=false,modelId=CPU_MODEL.model_id)=>request('load',{cacheOnly,modelId}),interruptGenerate:()=>{worker.terminate();rejectAll(Error('CPU inference stopped; reload model'))},unload:async()=>{worker.terminate();rejectAll(Error('CPU engine unloaded'))},chat:{completions:{create:async({messages,max_tokens})=>{const r=await request('generate',{messages,maxTokens:max_tokens});return (async function*(){yield {choices:[{delta:{content:r.text},finish_reason:'stop'}]}})()}}}};
}
