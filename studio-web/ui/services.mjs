export const services=[
 {id:"json.inspect",name:"JSON Inspector",description:"Validate and format JSON, count UTF-8 bytes.",example:{text:'{"ready":true}'},scope:"pure"},
 {id:"hash.sha256",name:"SHA-256",description:"Compute SHA-256 of UTF-8 text.",example:{text:"hello"},scope:"pure"},
 {id:"token.supply",name:"SPL Supply",description:"Validate whole supply and decimals against SPL u64.",example:{supply:"1000000",decimals:6},scope:"pure"},
 {id:"pricing.margin",name:"Pricing Engine",description:"Calculate a target price and gross profit.",example:{cost:100,margin:30},scope:"pure"},
 {id:"agent.contract",name:"Agent Contract",description:"Create a bounded task specification; grants no authority.",example:{objective:"Review source",acceptance:"List actionable issues"},scope:"pure"},
 {id:"intelligence.generate",name:"Local Intelligence",description:"Invoke your loaded model on this device.",example:{prompt:"Explain an API in two sentences."},scope:"device"}
];
const encoder=new TextEncoder();
function str(x,max=32000){if(typeof x!=="string"||encoder.encode(x).length>max)throw Error("Invalid text input");return x}
export async function invokeService(id,input,localInference){
 if(!input||typeof input!=="object"||Array.isArray(input)||JSON.stringify(input).length>64000)throw Error("Invalid service input");
 switch(id){
 case "json.inspect":{const text=str(input.text);const parsed=JSON.parse(text);return {valid:true,formatted:JSON.stringify(parsed,null,2),bytes:encoder.encode(text).length}}
 case "hash.sha256":{const bytes=encoder.encode(str(input.text));const hash=await crypto.subtle.digest("SHA-256",bytes);return {sha256:Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,"0")).join(""),bytes:bytes.length}}
 case "token.supply":{const {supply,decimals}=input;if(typeof supply!=="string"||! /^[1-9][0-9]{0,19}$/.test(supply)||!Number.isInteger(decimals)||decimals<0||decimals>9)throw Error("Invalid SPL parameters");const raw=BigInt(supply)*10n**BigInt(decimals);return {valid:raw<=18446744073709551615n,rawSupply:String(raw),issued:false}}
 case "pricing.margin":{const {cost,margin}=input;if(!Number.isFinite(cost)||cost<0||cost>1e12||!Number.isFinite(margin)||margin<0||margin>=100)throw Error("Invalid pricing parameters");const price=cost/(1-margin/100);return {cost,margin,price,profit:price-cost}}
 case "agent.contract":return {objective:str(input.objective,2000),acceptance:str(input.acceptance,4000),authority:"PROPOSE_ONLY",financialAuthority:false,deployAuthority:false};
 case "intelligence.generate":{if(typeof localInference!=="function")throw Error("Requires a loaded device model; not a hosted inference API");const prompt=str(input.prompt,4000);if(!prompt.trim())throw Error("Prompt required");return {text:await localInference(prompt)}}
 default:throw Error("Unknown service");
 }
}
