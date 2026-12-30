/* Who has the children on each weekday of a plan, like the school holidays. Plain functions, no page access, no names (those live in the database).
   days: one row for each weekday the plan covers {id: the day, note, off}. care: one row per child per day {id: 'day child', day, kid, who: up to two, book}. */
const CARERS=['Ben','Bridget','School','Daycare','Camp','Family','Friends','Sitter','Away'];
const careId=(k,kid)=>k+' '+kid,careOf=(care,k,kid)=>care.find(c=>c.id===careId(k,kid));
/* 'off' means nobody is needed (a public holiday), 'none' means nobody chosen, 'book' means chosen but not booked. Anything not 'ok' or 'off' is still to sort. */
const careState=(d,c)=>d.off?'off':!c?.who.length?'none':c.book?'book':'ok';
const careText=c=>!c?.who.length?'To sort':(c.book?'Book ':'')+c.who.join(' + ');
const names=l=>l.length<2?l.join(''):l.slice(0,-1).join(', ')+' and '+l.at(-1);
/* one day in a few words: the children who are with the same person go together */
function careGroups(d,care,kids){if(!d||d.off)return[];const g=new Map();for(const c of kids){const r=careOf(care,d.id,c.id),t=careText(r);if(!g.has(t))g.set(t,{text:t,todo:careState(d,r)!=='ok',kids:[]});g.get(t).kids.push(c.name)}return[...g.values()]}
const careLeft=(days,care,kid,from)=>days.filter(d=>d.id>=from&&['none','book'].includes(careState(d,careOf(care,d.id,kid)))).length;
const monday=k=>plus(k,-((day(k).getDay()+6)%7));
function careWeeks(days){const w=new Map();for(const d of[...days].sort((a,b)=>a.id<b.id?-1:1)){const m=monday(d.id);w.set(m,[...(w.get(m)||[]),d])}return[...w]}
/* which rows a choice changes: the day tapped for every child picked, then later days that match, but only where nobody is chosen yet */
function careFill(days,care,from,kids,much){const fits=k=>much==='week'?monday(k)===monday(from):much==='day'?day(k).getDay()===day(from).getDay():much==='all';
 return days.filter(d=>!d.off&&(d.id===from||d.id>from&&fits(d.id))).flatMap(d=>kids.filter(kid=>d.id===from||careState(d,careOf(care,d.id,kid))==='none').map(kid=>({id:careId(d.id,kid),day:d.id,kid})))}
