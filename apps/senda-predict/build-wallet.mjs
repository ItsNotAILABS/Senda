import {build} from 'esbuild';
await build({entryPoints:['client/pm-wallet.mjs'],bundle:true,format:'esm',platform:'browser',target:'es2022',minify:true,outfile:'public/pm-wallet.bundle.js',define:{global:'globalThis','process.env.NODE_ENV':'"production"'}});
