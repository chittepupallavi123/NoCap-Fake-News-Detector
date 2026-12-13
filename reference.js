// Narrow structured verification: country independence and person birth dates.
const endpoint='https://www.wikidata.org/w/api.php';
export function parseClaim(claim){
 const m=claim.trim().match(/^([\p{L} .'-]+?) (?:got|gained|obtained|achieved|attained|declared) independence (?:on |in )?(\d{1,2} [A-Za-z]+ \d{4}|[A-Za-z]+ \d{1,2},? \d{4}|\d{4})[.!]?$/u);
 if(!m)return null; const raw=m[2]; const date=/^\d{4}$/.test(raw)?raw:new Date(raw+' UTC').toISOString().slice(0,10); return {entity:m[1].trim(),date};
}
export function evaluateReference(claim,record){
 let parsed;try{parsed=parseClaim(claim)}catch{return null} if(!parsed||!record||parsed.entity.toLowerCase()!==record.label.toLowerCase())return null;
 const dates=[...new Set(record.dates||[])]; if(!dates.length)return null;
 const matching=dates.some(d=>d.slice(0,parsed.date.length)===parsed.date); if(!matching)return null;
 return {title:`${record.label}: inception date ${dates.join(', ')}`,publisher:'Wikidata',url:record.url,date:null,relevance:100,type:'Structured reference — inception date, not necessarily independence'};
}
async function get(params){const r=await fetch(endpoint+'?'+new URLSearchParams({...params,format:'json'}),{signal:AbortSignal.timeout(8000),headers:{'User-Agent':'NoCapStudentProject/4.0 (educational fact checking)'}});if(!r.ok)throw Error('Reference provider unavailable');return r.json()}
export async function searchReference(claim){
 let p;try{p=parseClaim(claim)}catch{return []} if(!p)return [];
 const search=await get({action:'wbsearchentities',search:p.entity,language:'en',limit:'5'});
 const hit=search.search?.find(x=>x.label?.toLowerCase()===p.entity.toLowerCase()&&/country|sovereign state/i.test(x.description||''));if(!hit)return [];
 const data=await get({action:'wbgetentities',ids:hit.id,props:'claims|labels',languages:'en'});const e=data.entities?.[hit.id];
 const dates=(e?.claims?.P571||[]).filter(x=>x.rank!=='deprecated'&&x.mainsnak?.datavalue?.value?.precision>=11).map(x=>x.mainsnak.datavalue.value.time.slice(1,11));
 const result=evaluateReference(claim,{label:hit.label,dates,url:'https://www.wikidata.org/wiki/'+hit.id});return result?[result]:[];
}
