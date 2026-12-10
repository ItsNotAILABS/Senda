import {createHash} from "node:crypto";
export const PATHS=["index.html","style.css","app.js"];
export function validateFiles(files){
 if(!files||Object.keys(files).length!==3||!PATHS.every(p=>typeof files[p]==="string"&&Buffer.byteLength(files[p])<=24000))throw Error("Three bounded UTF-8 source files required");
 return Object.fromEntries(PATHS.map(p=>[p,files[p]]));
}
export function sourceDigest(files){
 return createHash("sha256").update(JSON.stringify(validateFiles(files))).digest("hex");
}
export function validateProposal(value,path){
 if(!PATHS.includes(path)||!value||typeof value.replacement!=="string"||Buffer.byteLength(value.replacement)>24000||typeof value.summary!=="string"||!value.summary.trim()||value.summary.length>1500)throw Error("Invalid model proposal");
 return {replacement:value.replacement,summary:value.summary};
}
