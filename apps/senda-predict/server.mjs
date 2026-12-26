import http from 'node:http';
import {readFile} from 'node:fs/promises';
import market from './api/markets.mjs';
import card from './api/card.mjs';
const assets=new Map([['/pm-wallet.bundle.js','text/javascript'],['/style.css','text/css'],['/app.js','text/javascript'],['/payout.mjs','text/javascript'],['/depth.mjs','text/javascript'],['/mobile.mjs','text/javascript'],['/senda-art.webp','image/webp'],['/senda-predict-card.jpg','image/jpeg'],['/senda-predict.gif','image/gif']]);
const server=http.createServer(async(req,res)=>{
 const url=new URL(req.url,'http://127.0.0.1');req.query=Object.fromEntries(url.searchParams);
 res.status=(n)=>{res.statusCode=n;return res;};res.send=(data)=>res.end(data);
 res.json=(obj)=>{res.setHeader('Content-Type','application/json');return res.end(JSON.stringify(obj));};
 try{
  if(url.pathname==='/api/native'){
   if(req.method==='POST'){
    const chunks=[];let size=0;for await(const part of req){size+=part.length;if(size>7500)return res.status(413).end();chunks.push(part);}
    req.body=Buffer.concat(chunks).toString('utf8');
   }
   return await (await import('./api/native.mjs')).default(req,res);
  }
  if(url.pathname==='/api/share-art')return await (await import('./api/share-art.mjs')).default(req,res);
  if(url.pathname==='/api/markets')return await market(req,res);
  if(url.pathname==='/'||url.pathname==='/predict')return await card(req,res);
  if(assets.has(url.pathname)){res.setHeader('Content-Type',assets.get(url.pathname));return res.end(await readFile(new URL('./public'+url.pathname,import.meta.url)));}
  res.status(404).end();
 }catch{if(!res.headersSent)res.status(503);res.end('Unavailable');}
});
server.listen(Number(process.env.PORT)||8099,'127.0.0.1');
