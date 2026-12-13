export const curated=[
["SmolLM2-135M-Instruct-q0f32-MLC","SmolLM2 135M","Compact","Basic chat and short tasks"],
["SmolLM2-360M-Instruct-q4f32_1-MLC","SmolLM2 360M","Compact","Lightweight assistant"],
["SmolLM2-1.7B-Instruct-q4f32_1-MLC","SmolLM2 1.7B","Balanced","Drafting and general assistance"],
["Qwen2.5-0.5B-Instruct-q4f32_1-MLC","Qwen 2.5 0.5B","Compact","Short multilingual tasks"],
["Qwen2.5-1.5B-Instruct-q4f32_1-MLC","Qwen 2.5 1.5B","Balanced","General reasoning and writing"],
["Llama-3.2-1B-Instruct-q4f32_1-MLC","Llama 3.2 1B","Compact","Chat and summarization"],
["Qwen2.5-Coder-0.5B-Instruct-q4f32_1-MLC","Qwen Coder 0.5B","Compact","Small code edits"],
["Qwen2.5-Coder-1.5B-Instruct-q4f32_1-MLC","Qwen Coder 1.5B","Balanced","Code generation and review"],
["Qwen2.5-Coder-3B-Instruct-q4f32_1-MLC","Qwen Coder 3B","Desktop","Larger coding tasks"],
["Qwen2.5-Math-1.5B-Instruct-q4f32_1-MLC","Qwen Math 1.5B","Balanced","Math and quantitative tasks"]
];
export function resolveCatalog(config){
 const map=new Map(config.model_list.map(m=>[m.model_id,m]));
 return curated.map(([id,name,tier,purpose])=>{const m=map.get(id);if(!m||!Number.isFinite(m.vram_required_MB)||!m.model||!m.model_lib)throw Error("Missing compatible runtime entry: "+id);return {...m,name,tier,purpose}});
}
export function capability(model,adapter){if(!adapter)return "WebGPU unavailable";for(const f of model.required_features||[])if(!adapter.features.has(f))return "Missing "+f;if(model.buffer_size_required_bytes&&adapter.limits.maxStorageBufferBindingSize<model.buffer_size_required_bytes)return "GPU buffer limit too small";return "GPU prerequisites detected; memory not guaranteed"}
export function budgetFor(model){const context=Math.min(4096,model?.overrides?.context_window_size||4096);return {maxTokens:Math.min(768,Math.floor(context/4)),historyChars:Math.min(7000,Math.floor(context*1.4))}}
