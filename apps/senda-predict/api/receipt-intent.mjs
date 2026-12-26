/** Decode candidate terms from the exact legacy native PM-AMM instruction.
 * These are untrusted until native.mjs rebuilds and compares the full message.
 */
const SWAP=[248,198,158,145,225,117,135,200],CLAIM=[161,215,24,59,14,236,242,221];
const DIRECTIONS=['usdcToYes','usdcToNo','yesToUsdc','noToUsdc'];
const rawLimit=100_000_000n;
function pubkey(key){return typeof key?.toBase58==='function'?key.toBase58():null;}
export function readReceiptIntent(message,{wallet,program}){
 if(message?.version!=='legacy'||message.header?.numRequiredSignatures!==1||
    !Array.isArray(message.staticAccountKeys)||pubkey(message.staticAccountKeys[0])!==wallet||
    !Array.isArray(message.compiledInstructions)||message.compiledInstructions.length!==5)return null;
 const ix=message.compiledInstructions[4];
 if(!ix||!Number.isInteger(ix.programIdIndex)||pubkey(message.staticAccountKeys[ix.programIdIndex])!==program||
    !(ix.data instanceof Uint8Array))return null;
 const b=Buffer.from(ix.data),matches=disc=>disc.every((x,i)=>x===b[i]);
 let action,amount,minimum;
 if(b.length===25&&matches(SWAP)){
  action=DIRECTIONS[b[8]];amount=b.readBigUInt64LE(9);minimum=b.readBigUInt64LE(17);
 }else if(b.length===16&&matches(CLAIM)){
  action='claim';amount=b.readBigUInt64LE(8);minimum=amount;
 }
 if(!action||amount<1n||minimum<1n||amount>rawLimit||minimum>rawLimit)return null;
 return {action,amount:amount.toString(),minimum:minimum.toString()};
}
