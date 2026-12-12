import {parseEvent} from './factual.js';
// Reference excerpts are retrieved, never hardcoded as verdicts.
export async function searchWikipedia(claim){
 const base='https://en.wikipedia.org/w/api.php';
 const parsed=parseEvent(claim);
 const query=parsed?`${parsed.entity} ${parsed.event === 'birth' ? 'biography' : parsed.event}`:claim;
 const params=new URLSearchParams({action:'query',generator:'search',gsrsearch:query,gsrlimit:'6',prop:'extracts|info',exintro:'1',explaintext:'1',inprop:'url',format:'json'});
 const response=await fetch(base+'?'+params,{signal:AbortSignal.timeout(8000),headers:{'User-Agent':'NoCapStudentProject/4.0 (educational project)'}});if(!response.ok)throw Error('Wikipedia unavailable');const data=await response.json();return Object.values(data.query?.pages||{}).filter(p=>p.extract&&p.fullurl).map(p=>({title:p.title,publisher:'Wikipedia',url:p.fullurl,type:'Reference excerpt — inspect context',excerpt:p.extract.slice(0,6000)}));
}
