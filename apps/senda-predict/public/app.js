import {scenario,formatMoney,formatCents} from './payout.mjs';
import {walk} from './depth.mjs';
import {phantomBrowseUrl} from './mobile.mjs';
(() => {
 const $=id=>document.getElementById(id), model=JSON.parse($('boot').textContent);
 const {mode,id}=model, native=mode==='senda', poly=mode==='polymarket', permissions=model.permissions||[], test=mode==='devnet', embedded=new URL(location.href).searchParams.get('embed')==='1';
 let nativeWallet=null;
 const shareAllowed=permissions.includes('share'), exportAllowed=permissions.includes('export');
 const socialAllowed=shareAllowed&&model.publicSharing===true;
 const marketName={senda:'Senda Forecasts',live:'Kalshi',polymarket:'Polymarket Global',jupiter:'Jupiter',devnet:'Devnet Lab'}[mode]||'Market desk';
 let entrySource='',plans=new Map(),reviewVersion=0,reviewDeadline=0,latestScenario=null;
 const planFields=['size-mode','position-size','entry-price','entry-fee','settle-price','target-price','exit-percent','exit-fee','alternate-payout'];
 const planKey=()=>current?.id+':'+side;
 let current=null,observed=0,listObserved=0,wasExpired=false,rows=[],side=null,limit=9,seq=0;
 const safe=(url,hosts)=>{try{const u=new URL(url);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&hosts.includes(u.hostname)?u.href:null;}catch{return null;}};
 const set=(id,text)=>{$(id).textContent=text;};
 const key=()=>['senda-predict','forecast','v1',mode,current?.id].join(':');
 const money=n=>typeof n==='number'&&n>0&&n<=1?(n*100).toLocaleString('en-US',{maximumFractionDigits:4})+'¢':'—';
 const available=()=>current?.open&&Date.now()<current.close&&Date.now()-observed<75_000;
 const marketUrl=m=>{const u=new URL('/',location.origin);if(mode!=='senda')u.searchParams.set('mode',mode);if(m)u.searchParams.set('market',m.id);return u;};
 for(const a of $('modes').children)if(a.dataset.mode===mode)a.setAttribute('aria-current','page');
 const phoneRules=$('phone-rules'), phoneWallet=$('phone-wallet');
 phoneRules.addEventListener('click',()=>{$('evidence').open=true;});
 const narrow=matchMedia('(max-width:680px)');
 const touchBrowse=matchMedia('(max-width:1024px) and (any-pointer:coarse)');
 const phantomBrowse=$('native-phantom-browse');
 function offerPhantom(){
  const provider=window.phantom?.solana||window.solana;
  const href=phantomBrowseUrl({origin:location.origin,approvedOrigin:model.origin,publicSharing:model.publicSharing,
   mode,embedded,mobile:touchBrowse.matches,hasProvider:!!provider?.isPhantom,market:current});
  phantomBrowse.hidden=!href;
  if(href)phantomBrowse.href=href;else phantomBrowse.removeAttribute('href');
 }
 touchBrowse.addEventListener('change',offerPhantom);
 function alignVenue(){
  if(!narrow.matches)return;
  const rail=$('modes'), selected=rail.querySelector('[aria-current]');
  if(selected)rail.scrollLeft=selected.offsetLeft-8;
 }
 requestAnimationFrame(alignVenue);
 narrow.addEventListener('change',alignVenue);
 if(test){document.body.classList.add('test');$('mode-switch').href='/';set('mode-switch','Return to Senda ↗');}
 $('copy').hidden=!shareAllowed;
 for(const id of ['x-share','telegram'])$(id).hidden=true;
 if(shareAllowed&&!socialAllowed)$('copy').textContent='Copy private review link';
 $('download-card').hidden=!exportAllowed;
 $('order-review').hidden=mode!=='live';
 set('close-label',native?'Forecast lock':'Market closes');
 if(embedded){document.body.classList.add('embed');$('directory').hidden=true;$('distribution').hidden=true;}
 function stash(){
  if(!current||!side)return;
  plans.set(planKey(),{values:planFields.map(id=>$(id).value),entrySource});
  if(plans.size>32)plans.delete(plans.keys().next().value);
 }
 function copyAsk(){
  const p=available()?current[side]:null;
  if(typeof p!=='number')return;
  $('entry-price').value=(p*100).toFixed(4).replace(/\.?0+$/g,'');
  entrySource='Displayed ask copied at '+new Date(observed).toLocaleTimeString()+'. Planning input only; not an execution quote.';
  calculate();
 }
 function calculate(){
  if(!current||!side)return;
  const v=id=>$(id).value.trim();
  const p=v('position-size'),entry=v('entry-price');
  const knownBinary=test&&current.settlementBasis==='devnet-binary';
  $('settle-price').readOnly=knownBinary;
  $('alternate-wrap').hidden=knownBinary;
  $('alternate-payout').disabled=knownBinary;
  if(knownBinary)$('settle-price').value='100';
  const venueNotional=mode==='live'&&typeof current.notional==='number'?money(current.notional):null;
  set('settlement-basis',knownBinary?'Pinned Devnet PM-AMM: one mUSDC test unit per winning unit, zero for losing units. Separate SOL fees; actual wallet review uses simulation, not this planner.':native?'Forecast only. These hypothetical amounts are not redeemable or claimable.':current.settlementBasis==='venue-split-possible'?'Hypothetical full/zero settlement only. This venue can also resolve at a split or other payout; enter a separate assumed payout. Actual settlement, fees and claim eligibility are not verified.':'Hypothetical full/zero settlement only. '+(venueNotional?'Venue-reported notional: '+venueNotional+'. ':'Contract notional has not been verified. ')+'Confirm exact terms and fees; no claim or order is enabled.');
  set('size-label',v('size-mode')==='budget'?(native||test?'Hypothetical budget':'Budget ($)'):'Whole contracts');
  $('use-ask').disabled=!(available()&&typeof current[side]==='number');
  set('entry-origin',entrySource||(test||native||poly?'Enter a hypothetical price. No executable ask is shown.':'Enter your own price or copy the displayed ask.'));
  const bid=available()?current[side==='yes'?'bidYes':'bidNo']:null;
  set('exit-bid',typeof bid==='number'?'Displayed sell-side bid: '+money(bid)+'. Not a guaranteed fill.':'No current venue bid shown. Exit targets are hypothetical.');
  latestScenario=null;
  $('check-depth').disabled=mode!=='live'||!available();
  if(mode!=='live')set('review-status','Fresh depth is not connected for this source. The scenario calculator still works.');
  $('scenario-results').hidden=true;$('exit-results').hidden=true;$('alternate-result').hidden=true;
  if(!p||!entry){set('scenario-message','Enter a size and entry price to compare outcomes.');set('exit-message','');return;}
  const q=scenario({mode:v('size-mode'),amount:p,entry,entryFee:v('entry-fee'),exit:v('target-price'),exitFee:v('exit-fee'),exitPercent:v('exit-percent'),payout:v('settle-price'),alternative:knownBinary?'':v('alternate-payout')});
  if(!q.ok){set('scenario-message',q.reason);set('exit-message','');return;}
  latestScenario=q;
  const fmt=n=>test||native?formatMoney(n).replace('$','')+' test units':formatMoney(n);
  set('scenario-message',v('entry-fee')?'Scenario includes your entry-fee assumption.':'Entry fees not included. Confirm actual costs at the venue.');
  $('scenario-results').hidden=false;
  set('calc-cost',q.quantity.toString()+' / '+fmt(q.cost));set('calc-unused',q.unused===null?'':fmt(q.unused)+' budget unused');
  set('calc-win',fmt(q.win));set('calc-win-net','Net if held: '+fmt(q.winNet));set('calc-loss',fmt(q.loss));
  set('exit-message',q.exitError||(q.exit?(v('exit-fee')?'Includes your exit-fee assumption.':'Exit fees not included.'):'Enter an exit target to see the result.'));
  if(q.exit){
   const o=q.exit;$('exit-results').hidden=false;set('calc-exit-net',fmt(o.net));
   set('calc-break-even',o.breakEven>=1_000_000n?'Break-even outside normal price range':'Break-even '+formatCents(o.breakEven));
   set('calc-proceeds',fmt(o.proceeds));set('calc-remaining',o.sold+' sold, '+o.remaining+' remaining');
   set('calc-rest',fmt(o.ifRestWins)+' / '+fmt(o.ifRestLoses));
  }
  if(q.alternative){$('alternate-result').hidden=false;set('alternate-result','Alternative '+formatCents(q.alternative.payout)+' settlement: '+fmt(q.alternative.gross)+' gross; '+fmt(q.alternative.net)+' net if held.'+(q.exit?' '+fmt(q.alternative.afterExitNet)+' total net after planned partial exit.':''));}
  stash();
 }
 for(const id of planFields)$(id).addEventListener('input',()=>{invalidateReview();if(id==='entry-price')entrySource='Manually entered scenario price.';calculate();stash();});
 function invalidateReview(){
  reviewVersion++;reviewDeadline=0;
  if(mode==='live')set('review-status','Enter a size below, then check the book.');
 }
 $('review-action').addEventListener('change',invalidateReview);
 $('use-ask').addEventListener('click',()=>{invalidateReview();copyAsk();});
 $('check-depth').addEventListener('click',async()=>{
  const q=latestScenario,m=current,s=side,kind=$('review-action').value;
  if(mode!=='live'||!available()||!m||!s||!q||(kind==='sell'&&!q.exit)){
   set('review-status',kind==='sell'?'Enter a size and valid exit target first.':'Enter a size and entry price first.');return;
  }
  const n=++reviewVersion;reviewDeadline=0;set('review-status','Checking the exact market book…');$('check-depth').disabled=true;
  const px=Number($(kind==='buy'?'entry-price':'target-price').value)*10000;
  const limit=Math.round(px);
  try{
   const u=new URL('/api/markets',location.origin);u.search=new URLSearchParams({mode,market:m.id,view:'review'});
   const r=await fetch(u,{signal:AbortSignal.timeout(10000),cache:'no-store'});const j=await r.json();
   if(n!==reviewVersion||m!==current||s!==side)return;
   if(!r.ok||j.id!==m.id||j.execution!=='not-enabled'||!Number.isSafeInteger(j.expiresAt)||j.expiresAt<=Date.now())throw Error();
   const total=Number(kind==='sell'?q.exit.sold:q.quantity);
   const result=walk(j.book,s,kind,total,limit);
   if(!result)throw Error();
   reviewDeadline=j.expiresAt;
   const msg=result.filled?formatMoney(BigInt(result.gross))+' gross before fees; average '+formatCents(BigInt(Math.round(result.average)))+'.':'No displayed depth at your price.';
   set('review-status',result.filled+' of '+total+' contracts visible at your limit. '+msg+' Public depth snapshot, not an executable quote.');
  }catch{if(n===reviewVersion)set('review-status','The exact market book is unavailable or expired. No quote was created.');}
  finally{if(n===reviewVersion)$('check-depth').disabled=!available();}
 });
 const sKey=side=>side==='yes'?'indicativeYes':'indicativeNo';
 function paint(){
  if(!current||!side)return;
  const p=Number($('confidence').value), marketPrice=available()?current[side]:null;
  set('side-title',side.toUpperCase()+' outcome'+(current.outcomeLabels?.[side]&&current.outcomeLabels[side]!==side.toUpperCase()?' · '+current.outcomeLabels[side]:''));
  set('confidence-value',p+'%');
  set('side-description',native?'Record your forecast privately. The planner is hypothetical.':poly&&available()&&current[sKey(side)]!=null?'Indicative catalog price '+money(current[sKey(side)])+'. Not a bid or ask.':marketPrice===null?'No current ask is available for this outcome.':'Displayed ask '+money(marketPrice)+' per contract. Not a probability or an execution quote.');
  $('save').disabled=!available();
  calculate();
 }
 function select(s,{restore=false}={}){
  stash();
  invalidateReview();
  side=s;
  const previous=plans.get(planKey());
  for(const [i,id] of planFields.entries())$(id).value=previous?.values[i]??['budget','','','','100','','100','',''][i];
  entrySource=previous?.entrySource||'';
  if(!previous&&mode==='live'&&typeof current.notional==='number')$('settle-price').value=(current.notional*100).toFixed(4).replace(/\.?0+$/g,'');
  if(!previous&&available()&&typeof current[side]==='number')copyAsk();
  for(const v of ['yes','no'])$(v).setAttribute('aria-pressed',String(s===v));
  if(test)nativeWallet?.market(current,s);
  $('inspect').hidden=false;$('confidence').value='50';set('notice','');
  if(restore){
   try{const parsed=JSON.parse(localStorage.getItem(key()));if(parsed?.side===s&&Number.isInteger(parsed?.confidence)&&parsed.confidence>=1&&parsed.confidence<=99){$('confidence').value=String(parsed.confidence);set('notice','Forecast restored from this browser. No order placed.');}}catch{}
  }
  paint();
 }
 function show(m,at){
  const resume=m?.id===current?.id?side:null;
  stash();invalidateReview();current=m;observed=at;side=null;
  if(test&&!embedded){$('native-workspace').hidden=!m||m.capability!=='devnet-wallet';nativeWallet?.market(m);}

  phoneRules.hidden=!m||embedded;phoneWallet.hidden=embedded||$('native-workspace').hidden;offerPhantom();
  $('inspect').hidden=true;$('evidence').hidden=!m;$('distribution').hidden=!m||embedded||(!shareAllowed&&!exportAllowed)||m.archive;
  set('kicker',test?'SENDA / TEST-TOKEN NETWORK':'SENDA / '+(mode==='jupiter'?'SOLANA':'EVENT MARKETS'));
  set('question',m?.title||marketName);
  set('subtitle',m?.subtitle&&m.subtitle!==m.title?m.subtitle:test?'Same research tools. No real money.':native?'Original questions. Make a forecast.':'Browse this venue separately.');
  set('badge',native?'SENDA ORIGINAL · FORECAST ONLY':poly?'POLYMARKET GLOBAL · INDICATIVE':m?(m.archive?'ARCHIVED · SETTLED CONTRACT':test?'SOLANA DEVNET · TEST TOKENS':available()?'LIVE DATA':'MARKET SNAPSHOT'):(test?'DEVNET LAB':'PRODUCTION MARKET DATA'));
  for(const s of ['yes','no']){$(s).disabled=!m||m.archive===true;$(s).setAttribute('aria-pressed','false');$(s).querySelector('b').textContent=available()?money(m[s]):'—';}
  for(const id of ['x-share','telegram'])$(id).hidden=true;
  const artwork=m&&(m.art||model.artById?.[m.id]);
  $('download-card').hidden=!exportAllowed||!artwork;
  if(!m)return;
  if(m.archive){
   $('order-review').hidden=true;$('download-card').hidden=true;$('evidence').open=true;
   $('forecast').hidden=true;
  }else $('order-review').hidden=mode!=='live';
  set('provenance',m.source+' · '+(available()?'Read ':'Last read ')+new Date(at).toLocaleTimeString([], {hour:'numeric',minute:'2-digit',second:'2-digit'}));
  set('market-close',new Date(m.close).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}));
  set('market-status',m.archive?'Archived '+(m.settlementKind==='split'?'split settlement':'settlement')+' · '+new Date(m.settledAt).toISOString()+' · YES '+(m.finalSettlement.yes===0?'0¢':money(m.finalSettlement.yes))+' / NO '+(m.finalSettlement.no===0?'0¢':money(m.finalSettlement.no))+' per contract. No user position, receipt or claim verified.':m.finalSettlement?'Venue-reported final settlement: YES '+(m.finalSettlement.yes===0?'0¢':money(m.finalSettlement.yes))+' / NO '+(m.finalSettlement.no===0?'0¢':money(m.finalSettlement.no))+' · no claim verification':m.result?'Resolved: '+m.result.toUpperCase():m.reportedResult?'Provider reports '+m.reportedResult.toUpperCase()+' · settlement unverified':m.open&&Date.now()<m.close?(native?'Forecasting open':'Open'):(native?'Forecasts locked · outcome unverified':'Closed or not trading'));
  set('market-id',m.id);
  set('outcome-identity',m.outcomeIds?'Catalog outcome token IDs — YES: '+m.outcomeIds.yes+'; NO: '+m.outcomeIds.no:m.outcomeLabels?'Outcome terms — YES: '+m.outcomeLabels.yes+'; NO: '+m.outcomeLabels.no:poly?'Exact outcome token identifiers not verified; catalog only.':'');
  set('rules',m.primary||m.rules[0]||'The source did not provide resolution terms for this contract. Check the original market before relying on it.');
  $('secondary-rules-panel').hidden=!m.secondary;
  set('secondary-rules',m.secondary||'');
  const src=safe(m.verify,['external-api.kalshi.com','explorer.solana.com','docs.jup.ag','gamma-api.polymarket.com','www.federalreserve.gov','www.bls.gov','www.bea.gov','www.eia.gov','www.nhc.noaa.gov']);
  $('source').hidden=!src;if(src)$('source').href=src;
  $('forecast').hidden=embedded||!m.open;
  if(!m.archive&&socialAllowed&&artwork&&model.origin===location.origin){
   const share=marketUrl(m);
   $('x-share').href='https://twitter.com/intent/tweet?'+new URLSearchParams({url:share.href,text:m.title});
   $('telegram').href='https://t.me/share/url?'+new URLSearchParams({url:share.href,text:m.title});
   for(const id of ['x-share','telegram'])$(id).hidden=false;
  }
  if(m.archive)return;
  if(resume){select(resume,{restore:true});return;}
  try{const saved=JSON.parse(localStorage.getItem(key()));if(!embedded&&['yes','no'].includes(saved?.side))select(saved.side,{restore:true});}catch{}
 }
 function listing(){
  $('cards').replaceChildren();
  const q=$('search').value.toLowerCase().trim(),fresh=Date.now()-listObserved<75_000;
  const now=Date.now(),filter=$('market-filter').value,sort=$('market-sort').value;
  const crypto=r=>r.category==='crypto'||/\b(sol|solana|bitcoin|btc|eth|ethereum|dogecoin|xrp)\b/i.test(r.title+' '+r.subtitle);
  const phase=$('market-phase').value;
  const results=rows.filter(r=>[r.title,r.subtitle,r.id].some(s=>s.toLowerCase().includes(q))&&(test?(phase==='all'||phase===r.marketStatus):now<r.close)&&
    (filter==='all'||(filter==='crypto'&&crypto(r))||r.category===filter||(filter==='closing'&&r.close-now<=86400000)||(filter==='two'&&fresh&&r.yes!==null&&r.no!==null)));
  if(sort==='close')results.sort((a,b)=>a.close-b.close);
  if(sort==='active')results.sort((a,b)=>b.activity-a.activity);
  set('count',results.length?results.length+' markets in this feed':rows.length?'No markets match.':'');
  $('more').hidden=results.length<=limit;
  for(const m of results.slice(0,limit)){
   const a=document.createElement('a');a.href=marketUrl(m).href;a.className='market';
   const provider=document.createElement('small');provider.textContent=m.source+' · closes '+new Date(m.close).toLocaleString(undefined,{dateStyle:'short',timeStyle:'short'});
   const title=document.createElement('strong');title.textContent=m.title;
   const prices=document.createElement('span');prices.textContent=(native?'Make a forecast':mode==='devnet'?(m.open&&fresh&&m.indicativeYes!=null?'Curve mark YES '+money(m.indicativeYes):m.marketStatus==='resolved'?'Resolved · '+(m.result||'unknown').toUpperCase():m.open?'Trading open':'Closed'):poly?'Indicative YES '+money(fresh?m.indicativeYes:null)+' / NO '+money(fresh?m.indicativeNo:null):'YES '+money(fresh?m.yes:null)+'  /  NO '+money(fresh?m.no:null))+'  ↗';
   a.append(provider,title,prices);$('cards').append(a);
  }
 }
 function apply(data,detail=true){
  if(!data||data.mode!==mode||!Array.isArray(data.markets))return false;
  if(detail){if(id&&data.markets[0]?.id!==id)return false;show(data.markets[0]||null,data.observedAt);}
  if(!id||!detail){rows=data.markets;listObserved=data.observedAt;wasExpired=false;listing();}
  return true;
 }
 async function fetchData(m){
  const url=new URL('/api/markets',location.origin);url.searchParams.set('mode',mode);if(m)url.searchParams.set('market',m);if(embedded)url.searchParams.set('view','embed');
  const r=await fetch(url,{signal:AbortSignal.timeout(11_000)});if(!r.ok)throw Error();return r.json();
 }
 async function load({initial=false}={}){
  if(model.bad){set('provenance','This market link is invalid. Choose a source to browse.');return;}
  if(model.blocked){show(null,0);set('badge','FEED NOT ENABLED');set('subtitle','Try Senda Originals or Devnet Lab.');set('provenance','This external feed has not been enabled for this surface.');$('refresh').hidden=true;return;}
  const n=++seq;$('refresh').disabled=true;
  if(!initial||!model.data){
   try{const data=await fetchData(id||null);if(n===seq&&!apply(data))throw Error();}
   catch{if(n===seq){show(null,0);set('provenance','Market source unavailable. No price or quote is shown.');}}
  }
  if(id&&!embedded)try{const book=await fetchData(null);if(n===seq)apply(book,false);}catch{if(n===seq)set('count','Market directory unavailable.');}
  if(n===seq)$('refresh').disabled=false;
 }
 $('refresh').addEventListener('click',()=>void load());
 for(const s of ['yes','no'])$(s).addEventListener('click',()=>select(s,{restore:true}));
 $('confidence').addEventListener('input',paint);
 $('save').addEventListener('click',()=>{
  if(embedded||!available()||!side)return;
  try{localStorage.setItem(key(),JSON.stringify({side,confidence:Number($('confidence').value),at:Date.now()}));set('notice','Saved to this browser. No order placed.');}catch{set('notice','This browser blocked storage. Forecast not saved.');}
 });
 for(const id of ['market-filter','market-sort','market-phase'])$(id).addEventListener('change',()=>{limit=9;listing();});
 $('search').addEventListener('input',()=>{limit=9;listing();});
 $('more').addEventListener('click',()=>{limit+=9;listing();});
 $('copy').addEventListener('click',async()=>{
  if(!shareAllowed||!current||current.archive)return;
  const link=marketUrl(current);
  try{await navigator.clipboard.writeText(link.href);set('shared',socialAllowed?'Market link copied.':'Private review link copied. Public previews are not enabled.');}
  catch{set('shared',link.href);}
 });
 $('download-card').addEventListener('click',async()=>{
  if(!current||!exportAllowed||current.archive)return;
  const m=current,path=m.art||model.artById?.[m.id];
  if(typeof path!=='string'||!path.startsWith('/api/share-art?'))return;
  try{
   const response=await fetch(path,{cache:'no-store',signal:AbortSignal.timeout(20_000)});
   if(!response.ok||!response.headers.get('content-type')?.startsWith('image/png'))throw Error();
   const blob=await response.blob();
   if(current!==m){set('shared','Market changed. Reopen the card to export it.');return;}
   const u=URL.createObjectURL(blob),a=document.createElement('a');
   a.href=u;a.download='senda-predict-'+m.id+'.png';a.click();setTimeout(()=>URL.revokeObjectURL(u),5000);
   set('shared','Market card downloaded.');
  }catch{set('shared','This market card could not be verified. Refresh and try again.');}
 });
 setInterval(()=>{
  if(reviewDeadline&&Date.now()>=reviewDeadline){reviewDeadline=0;set('review-status','Book snapshot expired. Check the book again.');}
  if(listObserved&&!wasExpired&&Date.now()-listObserved>=75_000){wasExpired=true;listing();}
  if(current&&!available()){for(const s of ['yes','no'])$(s).querySelector('b').textContent='—';if(side)paint();if(!native&&!current.archive)set('badge',test?'SOLANA DEVNET · TEST TOKENS':'SNAPSHOT EXPIRED OR MARKET CLOSED');}
 },5000);
 if(test&&!embedded){
  $('market-phase-wrap').hidden=false;
  import('./pm-wallet.bundle.js').then(m=>{nativeWallet=m.mountWallet();nativeWallet.market(current,side);}).catch(()=>{textWalletFailure();});
 }
 function textWalletFailure(){set('native-status','Wallet controls could not load. No orders are enabled.');$('native-connect').disabled=true;}
 if(model.data)apply(model.data);
 void load({initial:true});
})();
