import {pipeline,env} from '@huggingface/transformers';
import {cpuLoadPolicy} from './model-assets.mjs';
env.allowLocalModels=false;env.useBrowserCache=true;env.backends.onnx.wasm.numThreads=1;env.backends.onnx.wasm.proxy=false;env.backends.onnx.wasm.wasmPaths=__WASM_URL__;
let pipe=null,busy=false;
self.onmessage=async e=>{const {id,action,messages,maxTokens,cacheOnly,modelId}=e.data;if(busy){self.postMessage({id,error:'CPU engine busy'});return}busy=true;try{
 if(action==='load'){const policy=cpuLoadPolicy(!!cacheOnly);env.allowLocalModels=policy.allowLocalModels;env.allowRemoteModels=policy.allowRemoteModels;const model=modelId==='qwen2.5-0.5b-onnx-q8-cpu'?'onnx-community/Qwen2.5-0.5B-Instruct':'onnx-community/SmolLM2-135M-Instruct-ONNX-MHA';pipe=await pipeline('text-generation',model,{device:'wasm',dtype:'q8',local_files_only:policy.local_files_only,progress_callback:p=>self.postMessage({id,progress:{status:p.status,file:p.file,progress:p.progress}})});self.postMessage({id,done:true});return}
 if(action!=='generate'||!pipe)throw Error('CPU model not loaded');
 const prompt=pipe.tokenizer.apply_chat_template(messages,{tokenize:false,add_generation_prompt:true});const tokens=pipe.tokenizer(prompt,{add_special_tokens:false});if(tokens.input_ids.size>1536)throw Error('Prompt exceeds the conservative CPU context budget; start a new conversation or use a shorter task');
 const out=await pipe(prompt,{max_new_tokens:Math.min(384,maxTokens||256),do_sample:false,return_full_text:false});
 const text=out[0]?.generated_text;if(typeof text!=='string'||!text.trim())throw Error('CPU inference produced no text');
 self.postMessage({id,text});
 }catch(e){self.postMessage({id,error:String(e.message||e)})}finally{busy=false}};
