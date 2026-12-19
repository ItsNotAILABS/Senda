// Original Senda forecast questions. No venue odds, order books, money or fills.
const FOMC='https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm';
const CPI='https://www.bls.gov/news.release/cpi.toc.htm';
const JOBS='https://www.bls.gov/news.release/empsit.toc.htm';
const GDP='https://www.bea.gov/data/gdp/gross-domestic-product';
const EIA='https://www.eia.gov/dnav/pet/hist/RWTCD.htm';
const NHC='https://www.nhc.noaa.gov/data/tcr/';
const catalog=[
 ['fed-jan27-cut','Macro','Will the Fed cut rates at its January 2027 meeting?','2027-01-26T23:59:00Z',FOMC,
  'YES if the upper bound of the federal funds target range in the first FOMC statement for the scheduled January 2027 meeting is lower than the upper bound immediately before that meeting. Otherwise NO. Intermeeting moves do not count.'],
 ['cpi-dec26-below-3','Macro','Will December U.S. inflation come in below 3%?','2027-01-10T23:59:00Z',CPI,
  'YES if the first BLS December 2026 release reports U.S. CPI-U all-items inflation below 3.0% over 12 months, before seasonal adjustment. Exactly 3.0% is NO. Ignore revisions.'],
 ['jobs-dec26-150k','Labor','Will December U.S. payrolls add at least 150,000 jobs?','2027-01-05T23:59:00Z',JOBS,
  'YES if the first BLS December 2026 Employment Situation reports a seasonally adjusted monthly gain of at least 150,000 total nonfarm payroll jobs. Ignore revisions.'],
 ['gdp-q4-2026-2','Macro','Will U.S. growth reach 2% in Q4 2026?','2027-01-25T23:59:00Z',GDP,
  'YES if the BEA advance estimate of Q4 2026 real GDP growth is at least 2.0% at a seasonally adjusted annual rate versus Q3 2026. Ignore subsequent estimates.'],
 ['wti-jan27-80','Energy','Will WTI end January 2027 at or above $80?','2027-01-28T23:59:00Z',EIA,
  'YES if EIA’s daily Cushing, Oklahoma WTI spot price for the last reported January 2027 observation date is at least $80.00 per barrel. Use the EIA series, not intraday trades or futures.'],
 ['atlantic-2027-before-june','Weather','Will the Atlantic get a named storm before June 2027?','2027-05-01T00:00:00Z',NHC,
  'YES if an official NHC 2027 Atlantic tropical cyclone report records a named tropical or subtropical storm reaching at least 34 knots before 00:00 UTC June 1, 2027. Otherwise NO.']
];
const CLOSURE='Forecasts lock at the displayed time. If the specified source cannot establish a result, leave it unresolved; do not infer a result.';
export function readSenda(id,now){
 return catalog.filter(row=>id===null||row[0]===id).map(([id,category,title,lock,verify,primary])=>{
  const close=Date.parse(lock);
  return {id,category:category.toLowerCase(),title,subtitle:category+' · Original Senda forecast',
   close,open:now<close,result:null,yes:null,no:null,bidYes:null,bidNo:null,
   source:'Senda Forecasts',verify,rules:[primary,CLOSURE],primary,secondary:CLOSURE,activity:0,
   capability:'forecast-only'};
 }).filter(m=>id!==null||m.open);
}
