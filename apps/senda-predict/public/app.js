(() => {
 const $=id=>document.getElementById(id), model=JSON.parse($('boot').textContent);
 const {mode,id}=model, test=mode==='devnet', embedded=new URL(location.href).searchParams.get('embed')==='1';
 const name=test?'Devnet Lab':mode==='jupiter'?'Jupiter':'Live';
 let current=null,observed=0,rows=[],side=null,limit=9,seq=0;
 const safe=(url,hosts)=>{try{const u=new URL(url);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&hosts.includes(u.hostname)?u.href:null;}catch{return null;}};
 const set=(id,text)=>{$(id).textContent=text;};
 const key=()=>['senda-predict','forecast','v1',mode,current?.id].join(':');
 const money=n=>typeof n==='number'&&n>0&&n<=1?(n*100).toLocaleString('en-US',{maximumFractionDigits:4})+'¢':'—';
 const available=()=>current?.open&&Date.now()<current.close&&Date.now()-observed<75_000;
 const marketUrl=m=>{const u=new URL('/',location.origin);if(mode!=='live')u.searchParams.set('mode',mode);if(m)u.searchParams.set('market',m.id);return u;};
 for(const a of $('modes').children)if(a.dataset.mode===mode)a.setAttribute('aria-current','page');
 if(test){document.body.classList.add('test');$('mode-switch').href='/';set('mode-switch','Return to Live ↗');}
 if(embedded){document.body.classList.add('embed');$('directory').hidden=true;$('distribution').hidden=true;}
 function paint(){
  if(!current||!side)return;
  const p=Number($('confidence').value), marketPrice=available()?current[side]:null;
  set('side-title',side.toUpperCase()+' outcome');
  set('confidence-value',p+'%');
  set('side-description',marketPrice===null?'No current ask is available for this outcome.':'Displayed ask '+money(marketPrice)+' per contract. Not a probability or an execution quote.');
  $('save').disabled=!available();
 }
 function select(s,{restore=false}={}){
  side=s;
  for(const v of ['yes','no'])$(v).setAttribute('aria-pressed',String(s===v));
  $('inspect').hidden=false;$('confidence').value='50';set('notice','');
  if(restore){
   try{const parsed=JSON.parse(localStorage.getItem(key()));if(parsed?.side===s&&Number.isInteger(parsed?.confidence)&&parsed.confidence>=1&&parsed.confidence<=99){$('confidence').value=String(parsed.confidence);set('notice','Forecast restored from this browser. No order placed.');}}catch{}
  }
  paint();
 }
 function show(m,at){
  current=m;observed=at;side=null;
  $('inspect').hidden=true;$('evidence').hidden=!m;$('distribution').hidden=!m||embedded;
  set('kicker',test?'SENDA / TEST-TOKEN NETWORK':'SENDA / '+(mode==='jupiter'?'SOLANA':'EVENT MARKETS'));
  set('question',m?.title||'The market is asking.');
  set('subtitle',m?.subtitle&&m.subtitle!==m.title?m.subtitle:test?'Same research tools. No real money.':'Explore live event contracts.');
  set('badge',m?(test?'SOLANA DEVNET · TEST TOKENS':available()?'LIVE DATA':'MARKET SNAPSHOT'):(test?'DEVNET LAB':'PRODUCTION MARKET DATA'));
  for(const s of ['yes','no']){$(s).disabled=!m;$(s).setAttribute('aria-pressed','false');$(s).querySelector('b').textContent=available()?money(m[s]):'—';}
  if(!m)return;
  set('provenance',m.source+' · '+(available()?'Read ':'Last read ')+new Date(at).toLocaleTimeString([], {hour:'numeric',minute:'2-digit',second:'2-digit'}));
  const evidence=[m.result?'Recorded outcome: '+m.result.toUpperCase()+'.':'', 'Trading closes '+new Date(m.close).toLocaleString()+'.', ...(m.rules.length?m.rules:['Resolution criteria were not returned. Verify with the original source.'])];
  set('rules',evidence.filter(Boolean).join('\n\n'));
  const src=safe(m.verify,['external-api.kalshi.com','explorer.solana.com','docs.jup.ag']);
  $('source').hidden=!src;if(src)$('source').href=src;
  const venue=safe(m.venue,['kalshi.com','jup.ag','call-for-wallets.vercel.app']);
  $('venue').hidden=!venue;
  if(venue){$('venue').href=venue;set('venue',test?'Open test market ↗':mode==='jupiter'?'Open Jupiter Predict ↗':'Review event on Kalshi ↗');}
  $('forecast').hidden=embedded||!m.open;
  const share=marketUrl(m);
  $('x-share').href='https://twitter.com/intent/tweet?'+new URLSearchParams({url:share.href,text:m.title});
  $('telegram').href='https://t.me/share/url?'+new URLSearchParams({url:share.href,text:m.title});
  try{const saved=JSON.parse(localStorage.getItem(key()));if(!embedded&&['yes','no'].includes(saved?.side))select(saved.side,{restore:true});}catch{}
 }
 function listing(){
  $('cards').replaceChildren();
  const q=$('search').value.toLowerCase().trim();
  const results=rows.filter(r=>[r.title,r.subtitle,r.id].some(s=>s.toLowerCase().includes(q))&&Date.now()<r.close);
  set('count',results.length?results.length+' markets in this feed':rows.length?'No markets match.':'');
  $('more').hidden=results.length<=limit;
  for(const m of results.slice(0,limit)){
   const a=document.createElement('a');a.href=marketUrl(m).href;a.className='market';
   const provider=document.createElement('small');provider.textContent=m.source;
   const title=document.createElement('strong');title.textContent=m.title;
   const prices=document.createElement('span');prices.textContent=(mode==='devnet'?'View contract':'YES '+money(m.yes)+'  /  NO '+money(m.no))+'  ↗';
   a.append(provider,title,prices);$('cards').append(a);
  }
 }
 function apply(data,detail=true){
  if(!data||data.mode!==mode||!Array.isArray(data.markets))return false;
  if(detail){if(id&&data.markets[0]?.id!==id)return false;show(data.markets[0]||null,data.observedAt);}
  if(!id||!detail){rows=data.markets;listing();}
  return true;
 }
 async function fetchData(m){
  const url=new URL('/api/markets',location.origin);url.searchParams.set('mode',mode);if(m)url.searchParams.set('market',m);
  const r=await fetch(url,{signal:AbortSignal.timeout(11_000)});if(!r.ok)throw Error();return r.json();
 }
 async function load({initial=false}={}){
  if(model.bad){set('provenance','This market link is invalid. Choose a source to browse.');return;}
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
 $('search').addEventListener('input',()=>{limit=9;listing();});
 $('more').addEventListener('click',()=>{limit+=9;listing();});
 $('copy').addEventListener('click',async()=>{
  const link=marketUrl(current);
  try{await navigator.clipboard.writeText(link.href);set('shared','Market link copied.');}
  catch{set('shared',link.href);}
 });
 setInterval(()=>{
  if(current&&!available()){for(const s of ['yes','no'])$(s).querySelector('b').textContent='—';if(side)paint();set('badge',test?'SOLANA DEVNET · TEST TOKENS':'SNAPSHOT EXPIRED OR MARKET CLOSED');}
 },5000);
 if(model.data)apply(model.data);
 void load({initial:true});
})();
