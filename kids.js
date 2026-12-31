/* The children's pages: ages, birthdays, and working out who a thing is about. Plain functions, no page access, no names (those live in the database). */
const ABOUT=[['Sizes',['Shoes','Clothes','Nappies']],['School and care',['School or daycare','Class','Teacher']],['Health',['Doctor','Allergies','Medicine']],['Good to know',['Loves','Present ideas','Friends']]];
/* the same for a profile only one of them can see */
const GIFTS='Gift ideas',ABOUT_OWN=[[GIFTS,['Birthday','Valentine’s Day','Anniversary']],['Sizes',['Clothes','Shoes','Ring']],['Favourites',['Flowers','Treats','Places to eat']],['Good to know',['Loves','Not keen on']]],about_=c=>c.only_for?ABOUT_OWN:ABOUT;
const count=(n,w)=>n+' '+w+(n===1?'':'s');
/* whole months between two days. Someone born on the 31st turns a month older on the 1st when there's no 31st */
const months=(born,t)=>{const a=day(born),b=day(t);return(b.getFullYear()-a.getFullYear())*12+b.getMonth()-a.getMonth()-(b.getDate()<a.getDate()?1:0)};
function age(born,t){if(!born||born>t)return'';const m=months(born,t);if(m<1)return count(Math.floor(gap(born,t)/7),'week');if(m<24)return count(m,'month');return count(Math.floor(m/12),'year')+(m%12?', '+count(m%12,'month'):'')}
function birthday(born,t){if(!born||born>t)return null;const b=day(born);let y=day(t).getFullYear(),k=key(new Date(y,b.getMonth(),b.getDate()));if(k<t||y===b.getFullYear())k=key(new Date(++y,b.getMonth(),b.getDate()));return{date:k,turns:y-b.getFullYear()}}
/* which children a title names, by their name or anything else they're called */
const named=(title,kids)=>kids.filter(c=>[c.name,...(c.also||'').split(',')].map(s=>s.trim()).filter(Boolean).some(s=>new RegExp('(?<!\\p{L})'+s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?!\\p{L})','iu').test(title))).map(c=>c.id);
/* a person's own ticks win; otherwise go by the names in the title */
const kidsOf=(i,kids)=>i.kids?i.kids.filter(id=>kids.some(c=>c.id===id)):named(i.title||'',kids);

/* The birthdays list: the children, then everyone else, soonest first and anyone without a date last. A child's ideas are the "Present ideas" detail on their own page; on a private profile they're the Birthday gift ideas. */
const IDEAS='Present ideas',ideaFact=c=>c.only_for?{s:GIFTS,k:'Birthday'}:{s:'Good to know',k:IDEAS},isIdeas=(c,f)=>f.k.trim().toLowerCase()===ideaFact(c).k.toLowerCase()&&(!c.only_for||f.s===GIFTS);
const people=(kids,others,t)=>[...kids.map(c=>({id:c.id,kid:true,mine:!!c.only_for,name:c.name,born:c.born,year:true,ideas:c.facts.filter(f=>isIdeas(c,f)).map(f=>f.v).join('\n')})),...others.map(o=>({id:o.id,kid:false,name:o.name,born:o.born,year:o.year_known,ideas:o.ideas}))].map(p=>{const b=birthday(p.born,t);return{...p,next:b?.date||'',turns:b&&p.year?b.turns:0}}).sort((a,b)=>(a.next||'9')<(b.next||'9')?-1:(a.next||'9')>(b.next||'9')?1:a.name.localeCompare(b.name));
const ideaList=s=>s.split('\n').map(x=>x.trim()).filter(Boolean);
/* a day and month with the year left out is kept under 2000, which has a 29 February. Empty if there's no such day. */
function bornOn(d,m,y){if(!d&&!m)return null;const x=new Date(+y||2000,m-1,+d);return d&&m&&x.getMonth()===m-1&&x.getDate()===+d?key(x):''}

/* Other events on the Birthdays page. Mother's and Father's Days move each year, so their dates are worked out, never saved; only present ideas for them are. */
const sunday=(y,m,n)=>{const d=new Date(y,m,1);return key(new Date(y,m,1+(7-d.getDay())%7+7*(n-1)))}; /* the nth Sunday of a month, January being 0 */
function easter(y){const a=y%19,b=Math.floor(y/100),c=y%100,h=(19*a+b-Math.floor(b/4)-Math.floor((b-Math.floor((b+8)/25)+1)/3)+15)%30,l=(32+2*(b%4)+2*Math.floor(c/4)-h-c%4)%7,n=h+l-7*Math.floor((a+11*h+22*l)/451)+114;return key(new Date(y,Math.floor(n/31)-1,n%31+1))}
const OTHER=[['uk-mothers','UK Mother’s Day',y=>plus(easter(y),-21)],['au-mothers','Australian Mother’s Day',y=>sunday(y,4,2)],['uk-fathers','UK Father’s Day',y=>sunday(y,5,3)],['au-fathers','Australian Father’s Day',y=>sunday(y,8,1)]];
const otherDays=t=>OTHER.map(([id,name,f])=>{const y=day(t).getFullYear(),k=f(y);return{id,name,next:k<t?f(y+1):k}}).sort((a,b)=>a.next<b.next?-1:1);
/* those days and the events they've added, soonest first; one that's been and gone drops off. rows are from the occasions table. "secret" is what only the person signed in can see, kept in its own row. */
const mineId=(id,me)=>id+':'+me;
function occasions(rows,me,t){const row=id=>rows.find(r=>r.id===id),ideas=o=>({...o,ideas:row(o.id)?.ideas||'',secret:me&&row(mineId(o.id,me))?.ideas||''}),yearly=d=>{const b=day(d),on=y=>key(new Date(y,b.getMonth(),b.getDate())),y=day(t).getFullYear();return d>=t?d:on(y)<t?on(y+1):on(y)};
 return[...otherDays(t).map(ideas),...rows.filter(r=>!r.only_for&&!OTHER.some(([id])=>id===r.id)&&(!r.on_date||r.yearly||r.on_date>=t)).map(r=>ideas({id:r.id,name:r.name,own:true,date:r.on_date||'',yearly:r.yearly,next:r.on_date?r.yearly?yearly(r.on_date):r.on_date:''}))].sort((a,b)=>(a.next||'9')<(b.next||'9')?-1:(a.next||'9')>(b.next||'9')?1:a.name.localeCompare(b.name))}
