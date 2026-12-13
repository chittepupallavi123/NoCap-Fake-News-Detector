// Narrow English event/date grammar. No stored factual answers.
const months='January February March April May June July August September October November December'.split(' ');
const datePattern=`(?:\\d{1,2} (?:${months.join('|')}) \\d{4}|(?:${months.join('|')}) \\d{1,2},? \\d{4}|\\d{4})`;
const events = {
    independence:
        '(?:(?:got|gained|obtained|achieved|attained|secured) independence|became independent)',
    republic:
        'became a republic',
    birth:
        'was born'
};
function dateValue(raw){if(/^\d{4}$/.test(raw))return raw;const parts=raw.replace(',','').split(' ');const month=months.findIndex(m=>m.toLowerCase()===parts.find(p=>/^[a-z]+$/i.test(p))?.toLowerCase())+1;const day=Number(parts.find(p=>/^\d{1,2}$/.test(p)));const year=Number(parts.at(-1));const d=new Date(Date.UTC(year,month-1,day));return month&&d.getUTCDate()===day&&d.getUTCMonth()===month-1?d.toISOString().slice(0,10):null;}
export function parseEvent(claim){for(const [event,verb] of Object.entries(events)){const m=claim.trim().match(new RegExp(`^([\\p{L}][\\p{L} .'-]{0,100}?) ${verb} (?:on|in) (${datePattern})[.!]?$`,'iu'));if(m){const date=dateValue(m[2]);if(date)return {entity:m[1],event,date};}}return null;}
export function compareReferences(claim,references){const p=parseEvent(claim);if(!p)return null;const subject=p.entity.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');const verb=events[p.event];const pattern=new RegExp(`(?:^|[.!?]\\s+|\\bwhen )(${subject} ${verb}(?: from [\\p{L} .'-]{1,80}?)? (?:on|in) (${datePattern}))(?![\\d-])(?=[,.;!? ]|$)`,'giu');const found=[];for(const r of references){if(r.publisher!=='Wikipedia'||!r.excerpt)continue;for(const m of r.excerpt.matchAll(pattern)){const date=dateValue(m[2]);if(date)found.push({date,ref:r,excerpt:m[1]});}}if(!found.length)return null;const dates=[...new Set(found.map(x=>x.date))];const years=new Set(dates.map(x=>x.slice(0,4)));if(years.size!==1||new Set(dates.filter(x=>x.length===10)).size>1)return {conflict:true};const actual=dates.sort((a,b)=>b.length-a.length)[0];if(actual.length<p.date.length&&actual===p.date.slice(0,actual.length))return null;const supported=actual.slice(0,p.date.length)===p.date;return {supported,actual,claimed:p.date,references:found.map(x=>({...x.ref,excerpt:x.excerpt,type:'Event/date reference evidence'}))};}
