import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {setTimeout as delay} from 'node:timers/promises';
const require=createRequire(import.meta.url);
test('Real HTTP archive detail fallback and unfunded browser display, never export or depth',async()=>{
 const holder=createServer();await new Promise(r=>holder.listen(0,'127.0.0.1',r));const port=holder.address().port;await new Promise(r=>holder.close(r));
 const id='KXFIXTURE-ARCHIVE',market={ticker:id,event_ticker:'KXFIXTURE',market_type:'scalar',title:'Fixture archived market',yes_sub_title:'YES above',no_sub_title:'NO below',rules_primary:'Specified published value.',status:'finalized',close_time:'2026-01-01T01:00:00Z',settlement_ts:'2026-01-01T02:00:00Z',result:'scalar',notional_value_dollars:'1.0000',settlement_value_dollars:'0.35',yes_ask_dollars:'0.42',no_ask_dollars:'0.59'};
 // Only provider fixture paths are recognized. No network provider reads or actions occur.
 const script=`globalThis.fetch=async(input,opts)=>{const u=new URL(input);if(u.origin!=='https://external-api.kalshi.com'||(opts?.method&&opts.method!=='GET'))throw Error('Unexpected provider call');if(u.pathname==='/trade-api/v2/historical/markets/${id}')return Response.json({market:${JSON.stringify(market)}});if(u.pathname==='/trade-api/v2/markets')return Response.json({markets:[]});return Response.json({}, {status:404});}`;
 const child=spawn(process.execPath,['--import','data:text/javascript,'+encodeURIComponent(script),'server.mjs'],{cwd:new URL('../',import.meta.url),env:{PATH:process.env.PATH,PORT:String(port),SENDA_PREDICT_KALSHI_SCOPES:'display,share,embed,export',SENDA_PREDICT_KALSHI_ARCHIVE_SCOPES:'display',SENDA_PREDICT_DEVNET_WRITE:'false'},stdio:'ignore'});
 try{
 const origin='http://127.0.0.1:'+port,detail=origin+'/api/markets?mode=live&market='+id;
 let res;for(let i=0;i<40;i++){try{res=await fetch(detail);break;}catch{await delay(75);}}
 assert.equal(res.status,200);assert.equal(res.headers.get('Cache-Control'),'no-store');const data=await res.json();
 assert.deepEqual(data.permissions,['display']);assert.equal(data.markets[0].archive,true);assert.equal(data.markets[0].art,undefined);
 assert.equal((await fetch(detail+'&view=review')).status,404);assert.equal((await fetch(detail+'&view=embed')).status,404);
 assert.ok([404,503].includes((await fetch(origin+'/api/share-art?mode=live&market='+id+'&v=fixture')).status));
 assert.equal((await fetch(origin+'/api/markets?mode=live')).status,200);
 assert.equal((await fetch(detail,{method:'POST'})).status,405);
 if(process.env.SENDA_PREDICT_BROWSER_SMOKE!=='1')return;
 const {chromium}=require('playwright');
 for(const viewport of [{width:1280,height:900},{width:390,height:844}]){
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-gpu','--single-process','--no-zygote']});
  try{
   const page=await browser.newPage({viewport,locale:'en-US',isMobile:viewport.width===390,hasTouch:viewport.width===390}),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
   const url=origin+'/?mode=live&market='+id;
   await page.goto(url,{waitUntil:'networkidle'});
   assert.match(await page.locator('#badge').textContent(),/ARCHIVED/);
   assert.match(await page.locator('#market-status').textContent(),/YES 35¢ \/ NO 65¢ per contract. No user position, receipt or claim verified/);
   assert.match(await page.locator('#market-status').textContent(),/2026-01-01T02:00:00.000Z/);
   assert.match(await page.locator('#provenance').textContent(),/historical archive/);
   assert.equal(await page.locator('#yes').isDisabled(),true);assert.equal(await page.locator('#no').isDisabled(),true);
   assert.equal(await page.locator('#distribution').isVisible(),false);assert.equal(await page.locator('#order-review').isVisible(),false);
   assert.equal(await page.locator('#native-workspace').isVisible(),false);
   assert.match(await page.locator('#source').getAttribute('href'),/\/historical\/markets\//);
   await page.locator('#refresh').click();await page.waitForFunction(()=>document.getElementById('badge').textContent.includes('ARCHIVED')&&!document.getElementById('refresh').disabled);
   await page.goto(url+'&embed=1',{waitUntil:'networkidle'});assert.doesNotMatch(await page.locator('body').textContent(),/Fixture archived market|35¢/);
   assert.deepEqual(errors,[]);console.log('Archive browser smoke '+viewport.width+'×'+viewport.height+' passed (read-only fixture)');
  }finally{await browser.close();}
 }
 }finally{child.kill();}
});
