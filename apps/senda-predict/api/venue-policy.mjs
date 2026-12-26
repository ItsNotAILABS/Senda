export const MODES=['senda','live','polymarket','jupiter','devnet'];
const SCOPES=new Set(['display','share','embed','export']);
export const isExternal=mode=>['live','polymarket','jupiter'].includes(mode);
export function venueScopes(mode,env=process.env){
 if(!isExternal(mode))return ['display','share','embed','export'];
 const key={live:'KALSHI',polymarket:'POLYMARKET',jupiter:'JUPITER'}[mode];
 const result=[...new Set((env['SENDA_PREDICT_'+key+'_SCOPES']||'').split(',').map(x=>x.trim()).filter(x=>SCOPES.has(x)))];
 return result.includes('display')?result:[];
}
export const envMode=(mode,id)=>mode??(typeof id==='string'&&/^KX[A-Z0-9_.-]+$/.test(id)?'live':'senda');

// Independent permission for exact archived detail; not a share/embed/export scope.
export const archiveDisplay=(env=process.env)=>venueScopes('live',env).includes('display')&&env.SENDA_PREDICT_KALSHI_ARCHIVE_SCOPES==='display';
