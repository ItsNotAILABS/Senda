// Prepare Vercel Build Output API static artifacts without executing user source.
import {readFile,mkdir,writeFile} from "node:fs/promises";
import {resolve,join} from "node:path";
import {sourceDigest,validateFiles} from "../src/lib/senda-studio-policy.mjs";
const [source,destination]=process.argv.slice(2);
if(!source||!destination)throw Error("Usage: node scripts/prepare-studio-deployment.mjs exported-project.json NEW_DIRECTORY");
const bundle=JSON.parse(await readFile(source,"utf8"));
const files=validateFiles(bundle.files),digest=sourceDigest(files);
if(bundle.digest!==digest||!Number.isSafeInteger(bundle.revision)||bundle.revision<1)throw Error("Source export digest or revision mismatch");
const dest=resolve(destination);
await mkdir(dest,{mode:0o700}); // exclusive directory; never overwrite an existing project
const output=join(dest,".vercel","output");
await mkdir(join(output,"static"),{recursive:true});
for(const [path,body] of Object.entries(files))await writeFile(join(output,"static",path),body,{flag:"wx"});
await writeFile(join(output,"config.json"),JSON.stringify({version:3,routes:[{handle:"filesystem"},{src:"/",dest:"/index.html"}]},null,2),{flag:"wx"});
await writeFile(join(dest,"senda-source-receipt.json"),JSON.stringify({state:"PREPARED_NOT_DEPLOYED",digest,revision:bundle.revision,files:Object.keys(files)},null,2),{flag:"wx"});
console.log(JSON.stringify({state:"PREPARED_NOT_DEPLOYED",directory:dest,digest}));
