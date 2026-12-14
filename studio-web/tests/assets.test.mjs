import test from 'node:test';import assert from 'node:assert/strict';import {FILES,assetURL,inspectAssets,downloadAssets} from '../ui/model-assets.mjs';
function fixture(){const m=new Map();return {match:async k=>m.has(k)?new Response(m.get(k)):undefined,put:async(k,r)=>m.set(k,await r.text()),m}}
test('download only missing model files and verify every cache entry',async()=>{const c=fixture();c.m.set(assetURL(FILES[0]),'config');const seen=[];const r=await downloadAssets(c,{fetcher:async u=>{seen.push(u);return new Response('fixture')}});assert.equal(r.complete,true);assert.equal(seen.length,4);assert.equal((await inspectAssets(c)).count,5);c.m.delete(assetURL(FILES[4]));assert.equal((await inspectAssets(c)).complete,false)});
test('download failure or HTML cannot report a complete cache',async()=>{const c=fixture();await assert.rejects(downloadAssets(c,{fetcher:async()=>new Response('not found',{status:404})}));assert.equal((await inspectAssets(c)).complete,false);await assert.rejects(downloadAssets(c,{fetcher:async()=>new Response('<html>',{headers:{'content-type':'text/html'}})}));const ctl=new AbortController();ctl.abort();await assert.rejects(downloadAssets(c,{signal:ctl.signal,fetcher:async()=>{throw Error('unexpected network')}}))});

import {cpuLoadPolicy} from '../ui/model-assets.mjs';
test('cache-only worker settings match Transformers.js local loading contract',()=>{assert.deepEqual(cpuLoadPolicy(true),{allowLocalModels:true,allowRemoteModels:false,local_files_only:true});assert.deepEqual(cpuLoadPolicy(false),{allowLocalModels:false,allowRemoteModels:true,local_files_only:false})});

import {cpuPack} from '../ui/model-assets.mjs';
test('larger model caches are separate and unknown packages rejected',async()=>{const c=fixture(),id='smollm2-360m-onnx-q8-cpu';await downloadAssets(c,{id,fetcher:async()=>new Response('fixture')});assert.equal((await inspectAssets(c,id)).complete,true);assert.equal((await inspectAssets(c)).complete,false);assert.equal(cpuPack('qwen2.5-0.5b-onnx-q8-cpu').mb,512);assert.throws(()=>cpuPack('unknown'))});

import {filesFor} from '../ui/model-assets.mjs';
test('Q4 uses its exact model asset',()=>{assert.ok(filesFor('smollm2-1.7b-onnx-q4-cpu').includes('onnx/model_q4.onnx'));assert.ok(filesFor('qwen2.5-1.5b-onnx-q8-cpu').includes('onnx/model_quantized.onnx'))});
