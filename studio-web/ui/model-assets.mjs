// Cache layout follows Transformers.js 3.7.2 browser hub loader.
export const COMPACT_ID='smollm2-135m-onnx-q8-cpu';
export const MODEL_REPO='onnx-community/SmolLM2-135M-Instruct-ONNX-MHA';
export const CACHE_NAME='transformers-cache';
export const FILES=Object.freeze(['config.json','generation_config.json','tokenizer.json','tokenizer_config.json','onnx/model_quantized.onnx']);
export const MOBILE_CPU_PACKS=Object.freeze({
 [COMPACT_ID]:{repo:MODEL_REPO,mb:137,context:1536},
 'smollm2-360m-onnx-q8-cpu':{repo:'onnx-community/SmolLM2-360M-Instruct-ONNX',mb:363,context:768},
 'qwen2.5-0.5b-onnx-q8-cpu':{repo:'onnx-community/Qwen2.5-0.5B-Instruct',mb:512,context:768},
 'smollm2-1.7b-onnx-q4-cpu':{repo:'HuggingFaceTB/SmolLM2-1.7B-Instruct',mb:1410,context:512,dtype:'q4',experimental:true},
 'qwen2.5-1.5b-onnx-q8-cpu':{repo:'onnx-community/Qwen2.5-1.5B-Instruct',mb:1580,context:512,dtype:'q8',experimental:true}
});
export function cpuPack(id){if(!Object.hasOwn(MOBILE_CPU_PACKS,id))throw Error('Unknown CPU model');return MOBILE_CPU_PACKS[id]}
export const filesFor=id=>FILES.map(f=>f==='onnx/model_quantized.onnx'&&cpuPack(id).dtype==='q4'?'onnx/model_q4.onnx':f);
export const assetURL=(file,id=COMPACT_ID)=>'https://huggingface.co/'+cpuPack(id).repo+'/resolve/main/'+file;
export async function inspectAssets(cache,id=COMPACT_ID){const rows=[];for(const file of filesFor(id)){const r=await cache.match(assetURL(file,id));const cached=!!r&&r.status===200&&r.type!=='opaque';if(r?.body)await r.body.cancel().catch(()=>{});rows.push({file,cached})}return {rows,complete:rows.every(r=>r.cached),count:rows.filter(r=>r.cached).length}}
export async function downloadAssets(cache,{id=COMPACT_ID,fetcher=fetch,signal,onProgress=()=>{}}={}){const files=filesFor(id);for(let i=0;i<files.length;i++){const file=files[i],url=assetURL(file,id);if(signal?.aborted)throw Error('Download stopped');const found=await cache.match(url);const valid=found?.status===200&&found.type!=='opaque';if(found?.body)await found.body.cancel().catch(()=>{});if(!valid){onProgress({file,index:i,total:files.length,phase:'download'});const r=await fetcher(url,{signal,credentials:'omit',redirect:'follow'});if(!r.ok||r.status!==200||r.type==='opaque')throw Error('Download failed: '+file+' (HTTP '+r.status+')');if((r.headers.get('content-type')||'').includes('text/html'))throw Error('Unexpected HTML instead of model asset');if(signal?.aborted)throw Error('Download stopped');await cache.put(url,r);if(signal?.aborted)throw Error('Download stopped')}onProgress({file,index:i+1,total:files.length,phase:'cached'})}const status=await inspectAssets(cache,id);if(!status.complete)throw Error('Browser did not retain all model files');return status}

// Transformers.js 3.7.2 rejects local_files_only when allowLocalModels is false.
export function cpuLoadPolicy(cacheOnly){return {allowLocalModels:!!cacheOnly,allowRemoteModels:!cacheOnly,local_files_only:!!cacheOnly}}
