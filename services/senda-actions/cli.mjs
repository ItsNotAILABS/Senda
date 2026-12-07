#!/usr/bin/env node
/** Local Senda Actions CLI; launches only predefined verification actions. */
import {listActions,runAction,readActionReceipt} from "./core.mjs";
const config={
 sendaRoot:process.env.SENDA_ACTIONS_SENDA_ROOT||process.cwd(),
 parralaxRoot:process.env.SENDA_ACTIONS_PARRALAX_ROOT,
 receiptRoot:process.env.SENDA_ACTIONS_RECEIPT_ROOT,
 signingKey:process.env.SENDA_ACTIONS_RECEIPT_KEY
};
const [cmd,arg]=process.argv.slice(2);
try{
 if(cmd==="list"){console.log(JSON.stringify({schema:"senda.actions.catalog.v1",actions:listActions()},null,2));}
 else if(cmd==="run"){
  const receipt=await runAction(config,{actionId:arg,requestedBy:process.env.SENDA_ACTIONS_OPERATOR||"operator"});
  console.log(JSON.stringify({runId:receipt.runId,status:receipt.status,actionId:receipt.actionId,
   receiptRoot:config.receiptRoot,moneyMoved:false},null,2));
  if(receipt.status!=="PASSED")process.exitCode=1;
 }else if(cmd==="receipt"){
  const receipt=await readActionReceipt(config,arg);
  console.log(JSON.stringify(receipt,null,2));
 }else{console.error("Usage: node services/senda-actions/cli.mjs list | run <allowlisted-action> | receipt <run-id>");process.exitCode=2;}
}catch(error){console.error("Senda Actions:",error instanceof Error?error.message:"Action failed");process.exitCode=1;}
