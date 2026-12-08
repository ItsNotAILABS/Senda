import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {archiveSample} from "./tape-store.mjs";
import {SOL,USDC} from "./core.mjs";
test("archive deduplicates repeated scans, survives reload, rejects conflict",async()=>{const dir=await mkdtemp(join(tmpdir(),"senda-tape-"));try{const p={id:"a",pool:USDC,mint:SOL,slot:1,index:0,event:0,t:600,side:"buy",price:2,size:3,notional:6};const sample={pool:USDC,mint:SOL,seconds:300,prints:[p]};await archiveSample(dir,sample);const r=await archiveSample(dir,{...sample,prints:[p,{...p,id:"b",slot:2,price:3,notional:9}]});assert.equal(r.archivePrints,2);assert.equal(r.bars[0].v,15);await assert.rejects(()=>archiveSample(dir,{...sample,prints:[{...p,price:9}]}),/Conflicting/);}finally{await rm(dir,{recursive:true,force:true});}});
