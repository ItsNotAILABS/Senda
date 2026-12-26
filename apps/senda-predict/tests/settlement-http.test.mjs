import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {setTimeout as delay} from 'node:timers/promises';
const require=createRequire(import.meta.url);
test('Real standalone HTTP and browser use exact outcome-bound, conditional venue settlement',async()=>{
 const holder=createServer();await new Promise(r=>holder.listen(0,'127.0.0.1',r));const port=holder.address().port;await new Promise(r=>holder.close(r));
 const data={id:'84290',question:'Fixture outcome identity',active:true,closed:false,outcomes:'["No","Yes"]',outcomePrices:'["0.70","0.30"]',clobTokenIds:'["22","11"]',description:'Fixture only; explicit split possible.',endDate:new Date(Date.now()+86_400_000).toISOString()};
 // Real production server, isolated test-only preload; only known provider GETs may be resolved.
 const script=`globalThis.fetch=async(url,opts)=>{ if(!String(url).startsWith('https://gamma-api.polymarket.com/markets')||(opts?.method&&opts.method!=='GET')) throw Error('Unexpected external request');return Response.json(String(url).includes('?')?[${JSON.stringify(data)}]:${JSON.stringify(data)}); }`;
 const child=spawn(process.execPath,['--import','data:text/javascript,'+encodeURIComponent(script),'server.mjs'],{
 cwd:new URL('../',import.meta.url),env:{PATH:process.env.PATH,PORT:String(port),SENDA_PREDICT_POLYMARKET_SCOPES:'display',SENDA_PREDICT_DEVNET_WRITE:'false'},stdio:'ignore'});
 try{
 const origin='http://127.0.0.1:'+port;
 let res;for(let i=0;i<40;i++){try{res=await fetch(origin+'/api/markets?mode=polymarket&market=84290');break;}catch{await delay(75);}}
 assert.equal(res?.status,200);const result=await res.json();assert.deepEqual(result.markets[0].outcomeIds,{yes:'11',no:'22'});
 assert.equal(result.markets[0].yes,null);assert.equal(result.markets[0].indicativeYes,.3);
 assert.equal((await fetch(origin+'/api/markets?mode=polymarket&market=84291')).status,404);
 assert.equal((await fetch(origin+'/api/markets?mode=polymarket&market=84290',{method:'POST'})).status,405);
 if(process.env.SENDA_PREDICT_BROWSER_SMOKE!=='1')return;
 const {chromium}=require('playwright');
 for(const viewport of [{width:1280,height:900},{width:390,height:844}]){
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-gpu','--single-process','--no-zygote']});
  try{
   const page=await browser.newPage({viewport,locale:'en-US',isMobile:viewport.width===390,hasTouch:viewport.width===390});const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
   await page.goto(origin+'/?mode=polymarket&market=84290',{waitUntil:'networkidle'});await page.locator('#yes').click();
   assert.match(await page.locator('#side-description').textContent(),/Indicative catalog price 30¢/);
   assert.equal(await page.locator('#use-ask').isDisabled(),true);
   assert.match(await page.locator('#settlement-basis').textContent(),/split or other payout/);
   await page.locator('#evidence summary').first().click();
   assert.match(await page.locator('#outcome-identity').textContent(),/YES: 11; NO: 22/);
   await page.locator('#size-mode').selectOption('contracts');await page.locator('#position-size').fill('10');await page.locator('#entry-price').fill('40');
   await page.locator('#assumptions summary').click();await page.locator('#entry-fee').fill('1');await page.locator('#alternate-payout').fill('50');
   assert.match(await page.locator('#alternate-result').textContent(),/\$5.00 gross; \$0.00 net/);
   await page.locator('#exit-plan summary').click();await page.locator('#target-price').fill('65');await page.locator('#exit-percent').fill('50');await page.locator('#exit-fee').fill('0.25');
   assert.match(await page.locator('#alternate-result').textContent(),/\$0.50 total net/);
   assert.equal(await page.locator('#native-workspace').isVisible(),false);assert.equal(await page.locator('#order-review').isVisible(),false);
   assert.deepEqual(errors,[]);console.log('Settlement browser smoke '+viewport.width+'×'+viewport.height+' passed (fixture, read-only)');
  }finally{await browser.close();}
 }
 }finally{child.kill();}
});
