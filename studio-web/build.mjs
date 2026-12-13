import {build} from 'esbuild'; import {mkdir,copyFile} from 'node:fs/promises';
await mkdir('public/models',{recursive:true});for(const p of ['index.html','studio.css'])await copyFile('ui/'+p,'public/models/'+p);
await build({entryPoints:{studio:'ui/studio.js',worker:'ui/worker.js'},bundle:true,minify:true,platform:'browser',format:'esm',outdir:'public/models',target:'es2022',define:{'process.env.NODE_ENV':'"production"'}});
await copyFile('ui/index.html','public/index.html');
