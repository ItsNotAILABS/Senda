import {services,invokeService} from '../ui/services.mjs';
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method==='GET')return res.json({version:'1.0',services:services.filter(s=>s.scope==='pure'),method:'POST',body:{service:'service id',input:{}}});
 if(req.method!=='POST')return res.status(405).json({error:'Method not allowed'});
 try{const b=typeof req.body==='string'?JSON.parse(req.body):req.body;if(!b||JSON.stringify(b).length>64000)throw Error('Request exceeds limit');if(!services.some(s=>s.id===b.service&&s.scope==='pure'))throw Error('Unknown public service');const start=performance.now();const result=await invokeService(b.service,b.input);return res.json({service:b.service,result,elapsedMs:Math.round(performance.now()-start)})}catch(e){return res.status(400).json({error:String(e.message||e).slice(0,300)})}
}
