#!/usr/bin/env node
/** Private Senda developer CLI. Never signs a transaction or stores secrets. */
import {createSendaServicesClient} from "../sdk/client.mjs";
const [command,sub,...args]=process.argv.slice(2);
const usage="Usage: senda usage | catalog | markets [search] | rails <marketId> | compare <inMint> <outMint> <rawAmount> | cyber <input> <output> <rawAmount> <auto|gasWei> [bps] | events [query] | event <ticker> | agent | pay-request <recipient> <cents> [memo] | pay-proof <signature> <recipient> <reference> <cents>";
async function main(){
 if(!command||["-h","--help","help"].includes(command)){process.stdout.write(usage+"\n");return;}
 const client=createSendaServicesClient({
  origin:process.env.SENDA_SERVICE_ORIGIN,
  serviceToken:process.env.SENDA_SERVICE_TOKEN,
  allowLocal:process.env.SENDA_ALLOW_LOCAL==="true"
 });
 let result;
 if(command==="usage")result=await client.usage();
 else if(command==="catalog")result=await client.catalog();
 else if(command==="markets")result=await client.markets({query:sub??""});
 else if(command==="rails")result=await client.rails(sub);
 else if(command==="compare")result=await client.compare(sub,args[0],args[1]);
 else if(command==="cyber")result=await client.cyberCompare({input:sub,output:args[0],amount:args[1],gasPriceWei:args[2],slippageBps:Number(args[3]??50)});
 else if(command==="events")result=await client.events({query:sub??""});
 else if(command==="event")result=await client.event(sub);
 else if(command==="agent")result=await client.agentCapabilities();
 else if(command==="pay-request")result=await client.prepareUsdc(sub,Number(args[0]),args.slice(1).join(" "));
 else if(command==="pay-proof")result=await client.proofUsdc({signature:sub,recipient:args[0],reference:args[1],cents:Number(args[2])});
 else throw Error("UNKNOWN_COMMAND");
 process.stdout.write(JSON.stringify(result,null,2)+"\n");
}
main().catch(error=>{
 const code=String(error?.message??"SERVICE_ERROR").replace(/[^A-Za-z0-9_]/g,"_").slice(0,80);
 process.stderr.write("Senda CLI: "+code+"\n");
 process.exitCode=1;
});
