export function formatReport(r){
 const v=r.verdict||''; const verdict=/^Supported(?: by reference evidence)?$/.test(v)?'TRUE':/^(Strongly contradicted|Contradicted by reference evidence)$/.test(v)?'FALSE':/Mixed|Mostly|Likely false/.test(v)?'MISLEADING':'UNVERIFIED';
 const sources=[], seen=new Map(); const add=(x,kind)=>{if(!x.url)return; if(seen.has(x.url))return seen.get(x.url);const id=sources.length+1;seen.set(x.url,id);sources.push({id,title:x.title||x.publisher||'Source',url:x.url,kind});return id;};
 const points=[]; const counts={supporting:0,contradicting:0,inconclusive:0};
 const record=(x,kind,excerpt)=>{const before=sources.length;const id=add(x,kind);if(!id||sources.length===before)return;counts[kind]++;if(excerpt&&points.length<3)points.push({text:excerpt,ids:[id]});};
 if(r.method==='Local NLI')for(const x of r.references||[])record(x,x.kind||'inconclusive',x.evaluatedExcerpt);
 const dateMatch=r.method==='Event and date comparison';
 if(dateMatch){for(const x of r.references||[])record(x,verdict==='TRUE'?'supporting':verdict==='FALSE'?'contradicting':'inconclusive',x.excerpt);}
 else if(r.method==='Published fact checks'){for(const x of r.matches||[]){const rating=String(x.rating||'').toLowerCase().replace(/[.!]+$/,'');record(x,['true','correct'].includes(rating)?'supporting':['false','fake','hoax','incorrect','pants on fire'].includes(rating)?'contradicting':'inconclusive',`${x.publisher||'Fact check'} rated the matching claim “${x.rating}”.`);}}
 for(const x of r.references||[])record(x,'inconclusive');
 for(const x of r.matches||[])record(x,'inconclusive');
 for(const key of ['supporting','contradicting','related'])for(const x of r.evidence?.[key]||[])record(x,'inconclusive');
 const correction=dateMatch? (r.references||[])[0]?.excerpt:null;
 const statement=v==='Supported by local NLP'?'LIKELY TRUE — Retrieved passages support this claim.':v==='Contradicted by local NLP'?'LIKELY FALSE — Retrieved passages contradict this claim.':verdict==='FALSE'&&correction?`FALSE — ${correction.replace(/[.!]+$/,'')}.`:verdict==='TRUE'?`TRUE — ${r.claim.replace(/[.!]+$/,'')}.`:verdict==='FALSE'?'FALSE — Matching published fact checks contradict this claim.':verdict==='MISLEADING'?'MISLEADING — Matching reviews indicate mixed or partial accuracy.':'UNVERIFIED — Available evidence does not establish whether this claim is true or false.';
 if(!points.length)points.push({text:r.explanation||'No conclusive evidence was available.',ids:[]});
 return {verdict:v==='Supported by local NLP'?'TRUE':v==='Contradicted by local NLP'?'FALSE':verdict,statement,points,sources,counts};
}
