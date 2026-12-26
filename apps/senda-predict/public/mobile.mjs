// Phantom Browse only opens a web page. It does not request a session, signature, or order.
export function phantomBrowseUrl({origin,approvedOrigin,publicSharing,mode,embedded,mobile,hasProvider,market}) {
 if(publicSharing!==true||mode!=='devnet'||embedded||!mobile||hasProvider||
    origin!==approvedOrigin||market?.capability!=='devnet-wallet'||
    typeof market.id!=='string'||!(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/).test(market.id))return null;
 try{
  const home=new URL(origin);
  if(home.protocol!=='https:'||home.origin!==origin||home.port||home.username||home.password)return null;
  const page=new URL('/',home);
  page.search=new URLSearchParams({mode:'devnet',market:market.id});
  return 'https://phantom.com/ul/browse/'+encodeURIComponent(page.href)+'?ref='+encodeURIComponent(home.origin);
 }catch{return null;}
}
