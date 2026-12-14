// Cache layout follows Transformers.js 3.7.2 browser hub loader.
export const COMPACT_ID='smollm2-135m-onnx-q8-cpu';
export const MODEL_REPO='onnx-community/SmolLM2-135M-Instruct-ONNX-MHA';
export const CACHE_NAME='transformers-cache';
export const FILES=Object.freeze(['config.json','generation_config.json','tokenizer.json','tokenizer_config.json','onnx/model_quantized.onnx']);
export const MOBILE_CPU_PACKS=Object.freeze({
 [COMPACT_ID]:{repo:MODEL_REPO,mb:137,context:1536},
 'smollm2-360m-onnx-q8-cpu':{repo:'onnx-community/SmolLM2-360M-Instruct-ONNX',mb:363,context:768},
 'qwen2.5-0.5b-onnx-q8-cpu':{repo:'onnx-community/Qwen2.5-0.5B-Instruct',mb:512,context:768}
});
export function cpuPack(id){if(!Object.hasOwn(MOBILE_CPU_PACKS,id))throw Error('Unknown CPU model');return MOBILE_CPU_PACKS[id]}
export const assetURL=(file,id=COMPACT_ID)=>'https://huggingface.co/'+cpuPack(id).repo+'/resolve/main/'+file;
export async function inspectAssets(cache,id=COMPACT_ID){const rows=[];for(const file of FILES){const r=await cache.match(assetURL(file,id));const cached=!!r&&r.status===200&&r.type!=='opaque';if(r?.body)await r.body.cancel().catch(()=>{});rows.push({file,cached})}return {rows,complete:rows.every(r=>r.cached),count:rows.filter(r=>r.cached).length}}
export async function downloadAssets(cache,{id=COMPACT_ID,fetcher=fetch,signal,onProgress=()=>{}}={}){for(let i=0;i<FILES.length;i++){const file=FILES[i],url=assetURL(file,id);if(signal?.aborted)throw Error('Download stopped');const found=await cache.match(url);const valid=found?.status===200&&found.type!=='opaque';if(found?.body)await found.body.cancel().catch(()=>{});if(!valid){onProgress({file,index:i,total:FILES.length,phase:'download'});const r=await fetcher(url,{signal,credentials:'omit',redirect:'follow'});if(!r.ok||r.status!==200||r.type==='opaque')throw Error('Download failed: '+file+' (HTTP '+r.status+')');if((r.headers.get('content-type')||'').includes('text/html'))throw Error('Unexpected HTML instead of model asset');if(signal?.aborted)throw Error('Download stopped');await cache.put(url,r);if(signal?.aborted)throw Error('Download stopped')}onProgress({file,index:i+1,total:FILES.length,phase:'cached'})}const status=await inspectAssets(cache,id);if(!status.complete)throw Error('Browser did not retain all model files');return status}

// Transformers.js 3.7.2 rejects local_files_only when allowLocalModels is false.
export function cpuLoadPolicy(cacheOnly){return {allowLocalModels:!!cacheOnly,allowRemoteModels:!cacheOnly,local_files_only:!!cacheOnly}}
