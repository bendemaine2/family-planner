{
const $=i=>document.getElementById(i),E=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'),P=['Ben','Bridget','Both'],who=w=>P.includes(w)?w:'';
const sb=supabase.createClient(CONFIG.url,CONFIG.key);
let items=[],shop=[],goals=[],recipes=[],meals=[],picked=new Set(),kids=[],folks=[],own=[],dates=[],kid='',plan='',live=false,ready=false,problem='',copy=null,fin=null,hide=false,july=false,page='home',mode='week',me='',at_shop='',today=key(new Date()),start=today,editing=null,occ=null,shown=null,timer;
try{const s=JSON.parse(localStorage.getItem('ourweek')||'{}');mode=(s.mode||s.view)==='month'?'month':'week';hide=!!s.hide;july=!!s.july}catch{}
const keep=()=>{try{localStorage.setItem('ourweek',JSON.stringify({mode,hide,july}))}catch{}};
const PAGES={home:'',calendar:'Calendar',jobs:'Jobs',shopping:'Shopping',meals:'Meals',money:'Money',coming:'Coming up',looking:'Looking forward',goals:'Goals',children:'Children',birthdays:'Birthdays'};
/* only: a private event or job, holding the name of the one person who can see it. The database never sends it to the other sign-in. */
const ONLY='Only you',LOCK='<svg class="lock" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
const isDone=(i,k)=>i.rep?(i.doneOn||[]).includes(k):!!i.done;
const late=(i,k)=>k===today?missed(i,today):'',at=k=>items.filter(i=>falls(i,k,today)).sort((a,b)=>!!late(b,k)-!!late(a,k)||((a.time||'')<(b.time||'')?-1:(a.time||'')>(b.time||'')?1:a.title.localeCompare(b.title)));
const time=i=>i.time?clock(i.time)+(i.end?' to '+clock(i.end):''):'';
const btn=(a,d,text,cls='pill',more='')=>`<button class="${cls}" data-a="${a}" data-d="${E(d)}" ${more}>${text}</button>`;
const OPEN='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/></svg>';
const tile=(name,title,right,body)=>`<section class="tile" aria-label="${title}"><div class="top"><h2>${page==='home'&&name?btn('page',name,title+OPEN,''):title}</h2>${right}</div>${body}</section>`;

/* calendar */
function card(i,k){const was=late(i,k);k=was||k;const w=who(i.who),d=i.kind==='job'&&isDone(i,k),sub=[was?`<span class="late">Was due ${nice(was,today)}</span>`:E(time(i)),i.only?`<b>${LOCK}${ONLY}</b>`:w?`<b>${w}</b>`:i.kind==='job'?'Who?':''].filter(Boolean).join(' · ');
 return`<div class="it ${i.kind==='job'?'job':''} ${special(i)?'big':''} ${w} ${d?'done':''}">${i.kind==='job'?`<button class="tick" data-a="tick" data-i="${E(i.id)}" data-d="${k}" aria-pressed="${d}" aria-label="Done: ${E(i.title)}"><i></i></button>`:''}<button data-a="open" data-i="${E(i.id)}" data-d="${k}">${sub?`<small>${sub}</small>`:''}<span class="t">${E(i.title)}</span></button></div>`}
const full=k=>{const d=day(k);return D[d.getDay()]+' '+d.getDate()+' '+M[d.getMonth()]};
function week(){let h='';for(let n=0;n<7;n++){const k=plus(start,n),d=day(k);h+=`<div class="day ${k===today?'now':''}"><button data-a="day" data-d="${k}" aria-label="${full(k)}"><span>${k===today?'Today':D[d.getDay()].slice(0,3)}</span><span class="num">${d.getDate()}</span></button><div class="things">${at(k).map(i=>card(i,k)).join('')}</div></div>`}
 return`<div class="week">${h}</div>`}
function month(){const f=day(start.slice(0,8)+'01'),mo=f.getMonth();let k=plus(key(f),-((f.getDay()+6)%7)),h=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(x=>`<span>${x}</span>`).join('');
 for(let n=0;n<42;n++,k=plus(k,1)){const d=day(k);if((n===35||n===28)&&d.getMonth()!==mo)break;const a=at(k);h+=`<button data-a="day" data-d="${k}" class="${d.getMonth()===mo?'':'out'} ${k===today?'now':''}" aria-label="${full(k)}, ${a.length} ${a.length===1?'thing':'things'}"><b>${d.getDate()}</b>${a.slice(0,3).map(i=>`<em class="${i.kind==='job'?'job':''} ${special(i)?'big':''} ${who(i.who)}">${i.only?LOCK:''}${E(i.title)}</em>`).join('')}${a.length>3?`<small>${a.length-3} more</small>`:''}</button>`}
 return`<div class="month">${h}</div>`}
function range(){const a=day(start);if(mode==='month')return M[a.getMonth()]+' '+a.getFullYear();const b=day(plus(start,6)),s=d=>d.getDate()+' '+M[d.getMonth()].slice(0,3);return s(a)+' to '+s(b)}
const calendar=()=>tile('calendar','Calendar',`<small>${range()}</small><div class="row ctl"><div class="seg" role="group" aria-label="Show">${['week','month'].map(m=>btn('mode',m,m==='week'?'Week':'Month','',`aria-pressed="${mode===m}"`)).join('')}</div><div class="nav">${btn('shift',-1,'‹','',`aria-label="Earlier"`)}${btn('shift',0,'Today','')}${btn('shift',1,'›','',`aria-label="Later"`)}</div></div>`,mode==='month'?month():week());
const wide=()=>$('app').clientWidth>=1000;let was=0;new ResizeObserver(()=>{const w=$('app').clientWidth;if(live&&was!==w){was=w;draw()}}).observe($('app'));

/* two short lists that Ben and Bridget choose themselves, each event with its own jobs.
   Coming up: events marked important. Looking forward: events marked big. One event can be both. */
const special=i=>!!(i.big||i.important);
const parts=id=>items.filter(i=>i.kind==='job'&&i.part===id),tally=id=>{const p=parts(id);return[p.filter(i=>i.done).length,p.length]};
const chosen=f=>items.filter(i=>i[f]&&i.kind==='event').map(i=>[i,i.date?(i.until&&i.date<today&&i.until>=today?today:nextOf(i)):'']).filter(([i,k])=>k||!i.date).sort((a,b)=>(a[1]||'9')<(b[1]||'9')?-1:1);
const sleeps=k=>{const n=gap(today,k);return n<=0?['Now','']:[n,n===1?'sleep':'sleeps']};
const span=(i,k)=>{const f=x=>D[day(x).getDay()].slice(0,3)+' '+day(x).getDate()+' '+M[day(x).getMonth()].slice(0,3);return i.until&&!i.rep?f(i.date)+' to '+f(i.until):f(k)+(i.time?', '+clock(i.time):'')};
const count=k=>{const[c,w]=k?sleeps(k):['?',''];return`<span class="cd"><span class="num">${c}</span>${w}</span>`};
const doneBar=pct=>`<span class="tr">${bar(pct,100,'b-go')}</span>`;
function bigCard([i,k],hero){const[d,n]=tally(i.id),next=parts(i.id).filter(x=>!x.done).sort((a,b)=>(a.date||'9')<(b.date||'9')?-1:1)[0];
 return`<button class="bc ${hero?'hero':''}" data-a="plan" data-i="${E(i.id)}">${count(k)}<span class="bt"><span class="bn">${E(i.title)}</span><span class="bd">${i.only?LOCK+ONLY+' · ':''}${k?span(i,k):'No date yet'}</span>${n?`${doneBar(d/n*100)}<span class="bd">${d} of ${n} jobs done${next?`. Next: ${E(next.title)}`:''}</span>`:'<span class="bd">Nothing planned yet</span>'}</span></button>`}
const far=k=>{const n=gap(today,k);return n<14?n+' days':n<60?Math.round(n/7)+' weeks':Math.round(n/30.4)+' months'};
const topFew=l=>`<ul class="count">${l.slice(0,4).map(([i,k])=>`<li><button data-a="plan" data-i="${E(i.id)}">${count(k)}<span>${E(i.title)}<small>${i.only?LOCK+ONLY+' · ':''}${k?span(i,k):'No date yet'}</small></span></button></li>`).join('')}</ul>`;
/* what's on the calendar in the next year and could be put in Coming up: one-off things and yearly ones, not weekly routines */
const others=()=>items.filter(i=>i.kind==='event'&&!i.important&&i.date&&!['1','7','14','m'].includes(i.rep)).map(i=>[i,nextOf(i)]).filter(([,k])=>k&&gap(today,k)<365).sort((a,b)=>a[1]<b[1]?-1:1);
const otherRow=([i,k])=>`<div class="jr"><button class="name" data-a="open" data-i="${E(i.id)}" data-d="${k}"><span class="t">${E(i.title)}</span><small>${span(i,k)}</small></button>${btn('important','','Add','side',`data-i="${E(i.id)}" aria-label="Add to Coming up: ${E(i.title)}"`)}</div>`;
function coming(){const l=chosen('important'),home=page==='home',none=`<p class="empty">${ready?'Nothing here yet. Add the few things that really matter, like a first day at school.':'Opening…'}</p>`;
 if(home)return tile('coming','Coming up','',`<div class="body">${l.length?topFew(l)+(l.length>4?btn('page','coming',`See the other ${l.length-4}`,'more'):''):none+btn('page','coming','Choose what’s important','more')}</div>`);
 const o=others();return tile('coming','Coming up',btn('newkey','','Add something important','pill main'),`<div class="body">${l.length?`<div class="cards">${l.map(x=>bigCard(x)).join('')}</div>`:none}${o.length?`<h3 class="hd">Also on the calendar</h3><p class="sub">Tap Add to put one in Coming up.</p><div class="also">${o.map(otherRow).join('')}</div>`:''}</div>`)}
function looking(){const all=chosen('big'),dated=all.filter(x=>x[1]),some=all.filter(x=>!x[1]);
 if(page==='home')return tile('looking','Looking forward','',`<div class="body">${dated.length?topFew(dated):`<p class="empty">${ready?'What are you all looking forward to?':'Opening…'}</p>`}${dated.length>4||!dated.length?btn('page','looking',dated.length?`See the other ${dated.length-4}`:some.length?'Pick something from Someday':'Add something','more'):''}</div>`);
 const m0=day(today.slice(0,8)+'01'),year=[...Array(12)].map((_,n)=>{const d=new Date(m0.getFullYear(),m0.getMonth()+n+1,1),mk=key(d).slice(0,7);return`<div><b>${M[d.getMonth()].slice(0,3)}</b>${dated.filter(([,k])=>k.slice(0,7)===mk).map(([i])=>`<button data-a="plan" data-i="${E(i.id)}">${E(i.title)}</button>`).join('')}</div>`}).join('');
 return tile('looking','Looking forward',btn('newbig','','Add something to look forward to','pill main'),`<div class="body">${dated.length?bigCard(dated[0],true):'<p class="empty">Nothing with a date yet.</p>'}<div class="year" aria-label="The next twelve months">${year}</div><div class="cards">${dated.slice(1).map(x=>bigCard(x)).join('')}</div>${some.length?`<h3 class="hd">Someday</h3><p class="sub">Things you’d love to do. Tap one to give it a date.</p><div class="row">${some.map(([i])=>`<button class="pill" data-a="plan" data-i="${E(i.id)}">${E(i.title)}</button>`).join('')}</div>`:''}</div>`)}

/* a page for each child: birthday, what's coming up, jobs, regular things and details worth keeping */
/* own: profiles only one of them can see. The database hides them from the other person */
const child=()=>[...own,...kids].find(c=>c.id===kid)||kids[0],short=k=>(d=>d.getDate()+' '+M[d.getMonth()].slice(0,3)+(k.slice(0,4)===today.slice(0,4)?'':' '+d.getFullYear()))(day(k));
const about=c=>{const its=items.filter(i=>kidsOf(i,kids).includes(c.id)),ev=its.filter(i=>i.kind==='event'),ids=new Set(ev.map(i=>i.id)),often=i=>['1','7','14'].includes(i.rep),next=i=>i.date&&!i.rep&&i.date<today&&i.until>=today?today:nextOf(i),up=(a,b)=>(a[1]||'9')<(b[1]||'9')?-1:1;
 return{events:ev.filter(i=>!often(i)&&(special(i)||i.date)).map(i=>[i,next(i)]).filter(([i,k])=>k?gap(today,k)<366:!i.date).sort(up),often:ev.filter(often).map(i=>[i,nextOf(i)]).filter(x=>x[1]).sort(up),
  jobs:items.filter(i=>i.kind==='job'&&(i.rep||!i.done)&&(its.includes(i)||ids.has(i.part))).map(i=>[i,dueOf(i)]).sort(up)}};
const cake=c=>{const b=birthday(c.born,today);return b&&{...b,ev:items.find(i=>i.kind==='event'&&/birthday/i.test(i.title)&&kidsOf(i,kids).includes(c.id)&&nextOf(i)&&Math.abs(gap(b.date,nextOf(i)))<=30)}};
const routine=([i,k])=>`<li><button data-a="open" data-i="${E(i.id)}" data-d="${k}">${E(i.title)}<small>${i.rep==='1'?'Every day':'Every '+(i.rep==='14'?'second ':'')+D[day(i.date).getDay()]}${i.time?', '+time(i):''}${i.date>today?' · starts '+short(i.date):''}</small></button></li>`;
const eventRow=([i,k])=>{const[d,n]=tally(i.id);return`<li><button data-a="${special(i)?'plan':'open'}" data-i="${E(i.id)}" data-d="${k}">${E(i.title)}<small>${k?span(i,k)+(k===today?' · today':gap(today,k)===1?' · tomorrow':' · in '+far(k)):'No date yet'}${n?` · ${d} of ${n} jobs done`:special(i)?' · nothing planned yet':''}</small></button></li>`};
const stale=f=>f.s==='Sizes'&&f.at&&gap(f.at,today)>120;
/* gift ideas: the usual occasions always show, in order, then any others they've added */
const gifts=(l,usual)=>{const is=x=>([f])=>same(f.k)===same(x),row=(k,f,a)=>`<button ${a}><span>${E(k)}</span>${f?`<ul class="gifts">${ideaList(f.v).map(x=>`<li>${E(x)}</li>`).join('')}</ul>`:'<b class="none">Add ideas</b>'}</button>`;
 return`<section class="fs"><h3>${GIFTS}</h3><div class="fl">${usual.map(k=>{const x=l.find(is(k));return x?row(k,x[0],`data-a="fact" data-d="${x[1]}"`):row(k,null,`data-a="newfact" data-d="${GIFTS}" data-i="${E(k)}"`)}).join('')}${l.filter(x=>!usual.some(k=>is(k)(x))).map(([f,n])=>row(f.k,f,`data-a="fact" data-d="${n}"`)).join('')}</div><div class="row">${btn('newfact',GIFTS,'+ Another occasion','pill add')}</div></section>`};
function facts(c){const little=c.born&&months(c.born,today)<42;return about_(c).map(([s,ideas])=>{const l=c.facts.map((f,n)=>[f,n]).filter(x=>x[0].s===s),has=x=>l.some(([f])=>same(f.k)===same(x)),want=ideas.filter(x=>!has(x)&&(x!=='Nappies'||little));
 if(s===GIFTS)return gifts(l,ideas);
 return`<section class="fs"><h3>${s}</h3>${l.length?`<div class="${s==='Sizes'?'sizes':'fl'}">${l.map(([f,n])=>`<button data-a="fact" data-d="${n}"><span>${E(f.k)}</span><b>${E(f.v)}</b>${s==='Sizes'&&f.at?`<small${stale(f)?' class="old"':''}>${stale(f)?'Still right? Checked':'Checked'} ${short(f.at)}</small>`:''}</button>`).join('')}</div>`:''}<div class="row">${want.map(x=>btn('newfact',s,'+ '+x,'pill add',`data-i="${x}"`)).join('')}${btn('newfact',s,'+ Something else','pill add')}</div></section>`}).join('')}
const profiles=()=>own.length?tile('','Just for '+own[0].only_for,'',`<div class="body"><ul class="kids">${own.map(c=>`<li><button data-a="kid" data-i="${E(c.id)}"><span class="face" aria-hidden="true">${E([...c.name][0])}</span><span>${E(c.name)}<small>Only you can see this</small></span></button></li>`).join('')}</ul></div>`):'';
function profile(c){const b=birthday(c.born,today),[n,w]=b?sleeps(b.date):[];return tile('',E(c.name),btn('kidedit','','Change details'),`<div class="body"><p class="sub">Only ${E(c.only_for)}’s sign-in can open this page.</p>${b?`<div class="bc hero kb"><span class="cd"><span class="num">${n==='Now'?'Today':n}</span>${w}</span><span class="bt"><span class="bn">Birthday</span><span class="bd">${span({},b.date)} · turning ${b.turns}</span></span></div>`:btn('kidedit','','Add date of birth')}<div class="own">${facts(c)}</div></div>`)}
function children(){const none=`<p class="empty">${ready?'Add each child to keep their birthday, sizes and plans in one place.':'Opening…'}</p>`;
 if(page==='home')return tile('children','Children','',`<div class="body">${kids.length?`<ul class="kids">${kids.map(c=>{const a=about(c),n=a.events.find(x=>x[1])||a.jobs.find(x=>x[1]);return`<li><button data-a="kid" data-i="${E(c.id)}"><span class="face" aria-hidden="true">${E([...c.name][0])}</span><span>${E(c.name)}${c.born?`<small>${age(c.born,today)}</small>`:''}<small>${n?`Next: ${E(n[0].title)}, ${nice(n[1],today)}`:'Nothing coming up'}</small></span></button></li>`}).join('')}</ul>`:none+(ready?btn('kidedit','new','Add a child'):'')}</div>`);
 const c=child();if(c?.only_for)return profile(c);if(!c)return tile('children','Children',ready?btn('kidedit','new','Add a child','pill main'):'',`<div class="body">${none}</div>`);
 const a=about(c),b=cake(c),set=(t,l,f,w)=>`<h3 class="hd">${t}</h3>${l.length?f(l):`<p class="empty">${w}</p>`}`,ul=f=>l=>`<ul class="soon one">${l.map(f).join('')}</ul>`,[n,w]=b?sleeps(b.date):[];
 return(kids.length>1?`<div class="seg pick" role="group" aria-label="Which child">${kids.map(x=>btn('kid','',E(x.name),'',`data-i="${E(x.id)}" aria-pressed="${x===c}"`)).join('')}</div>`:'')+tile('children',E(c.name),`<div class="row">${btn('kidedit','','Change details')}${btn('kidadd','','Add something','pill main')}</div>`,`<div class="body">${b?`<div class="bc hero kb"><span class="cd"><span class="num">${n==='Now'?'Today':n}</span>${w}</span><span class="bt"><span class="bn">${b.turns===1?'First birthday':'Turning '+b.turns}</span><span class="bd">${span({},b.date)} · ${age(c.born,today)} old now · born ${day(c.born).getDate()} ${M[day(c.born).getMonth()]} ${c.born.slice(0,4)}</span><span>${b.ev?btn('plan','','Birthday plans','pill',`data-i="${E(b.ev.id)}"`):btn('bday','','Plan the birthday')}</span></span></div>`:c.born?'':btn('kidedit','','Add date of birth')}
 <div class="two kidp"><div>${set('Coming up',a.events,ul(eventRow),'Nothing yet.')}${set('To do',a.jobs,l=>l.map(x=>line(...x)).join(''),'No jobs.')}${a.often.length?set('Every week',a.often,ul(routine)):''}</div><div>${facts(c)}</div></div></div>`)+`<p class="kidnew">${btn('kidedit','new','Add another child','more')}</p>`}

/* birthdays: the children and anyone else added here, with present ideas for each */
const folk=()=>people([...kids,...own],folks,today);
const ddmm=k=>{const d=day(k);return d.getDate()+' '+M[d.getMonth()].slice(0,3)};
const turning=p=>p.next?[p.turns?'Turning '+p.turns:'',D[day(p.next).getDay()].slice(0,3)+' '+ddmm(p.next),p.mine?'only you can see this':''].filter(Boolean).join(' · '):'No birthday yet';
const ideasFor=p=>{const n=ideaList(p.ideas).length;return n?n+(n===1?' present idea':' present ideas'):'No present ideas yet'};
const wish=s=>`<ul class="gifts">${ideaList(s).map(x=>`<li>${E(x)}</li>`).join('')}</ul>`;
function birthdays(){const l=folk(),empty=`<p class="empty">${ready?'Add the people you buy presents for, and jot ideas down as you think of them.':'Opening…'}</p>`;
 if(page==='home'){const soon=l.filter(p=>p.next).slice(0,3);return tile('birthdays','Birthdays','',`<div class="body">${soon.length?`<ul class="count">${soon.map(p=>`<li><button data-a="birth" data-i="${E(p.id)}">${count(p.next)}<span>${E(p.name)}<small>${turning(p)}</small><small>${ideasFor(p)}</small></span></button></li>`).join('')}</ul>`:l.length?'<p class="empty">No dates yet.</p>':empty}${btn('page','birthdays',l.length>soon.length?`See all ${l.length}`:l.length?'All birthdays':'Add a birthday','more')}</div>`)}
 return tile('birthdays','Birthdays',btn('birth','','Add someone','pill main'),`<div class="body">${l.length?`<div class="cards">${l.map(p=>`<button class="bc" data-a="birth" data-i="${E(p.id)}">${count(p.next)}<span class="bt"><span class="bn">${E(p.name)}</span><span class="bd">${turning(p)}</span>${p.ideas.trim()?wish(p.ideas):'<span class="bd">No present ideas yet</span>'}</span></button>`).join('')}</div>`:empty}<h3 class="hd">Other events</h3><div class="cards">${occasions(dates,me,today).map(x=>`<button class="bc" data-a="occ" data-i="${E(x.id)}">${count(x.next)}<span class="bt"><span class="bn">${E(x.name)}</span><span class="bd">${x.next?span({},x.next)+(gap(today,x.next)>364?' '+x.next.slice(0,4):''):'No date yet'}</span>${x.ideas?wish(x.ideas):''}${x.secret?`<span class="bd">Only you can see</span>${wish(x.secret)}`:''}${x.ideas||x.secret?'':'<span class="bd">No present ideas yet</span>'}</span></button>`).join('')}</div><div class="row addocc">${btn('occ','','Add an event')}</div></div>`)}

/* goals: money saved, times done, or a set of jobs finished */
const prog=g=>{const[h,w]=g.kind==='jobs'?tally(g.id):[g.have,g.want];return{h,w,pct:w?Math.min(100,h/w*100):0,text:g.kind==='$'?`${$$(h)} of ${$$(w)}`:g.kind==='jobs'?`${h} of ${w} jobs`:`${h} of ${w}`}};
function pace(g){const p=prog(g);if(p.w&&p.h>=p.w)return'Done!';if(!g.by)return'';if(g.by<today)return'The date has passed';const left=Math.max(1,gap(today,g.by)/30.4),need=(p.w-p.h)/left,b=day(g.by),by=`by ${b.getDate()} ${M[b.getMonth()]}${g.by.slice(0,4)>plus(today,180).slice(0,4)?' '+g.by.slice(0,4):''}`;
 return g.kind==='$'?`About ${$$(Math.ceil(need/10)*10)} a month gets you there ${by}`:g.kind!=='jobs'&&need>=1.5?`About ${Math.round(need)} a month gets you there ${by}`:`${p.w-p.h} to go ${by}`}
function goalStrip(){const l=goals;return`<section class="tile strip" aria-label="Goals"><h2>${btn('page','goals','Goals'+OPEN,'')}</h2>${l.length?`<ul>${l.slice(0,4).map(g=>{const p=prog(g);return`<li><button data-a="page" data-d="goals" data-i="${E(g.id)}"><span class="gn">${E(g.name)}</span>${doneBar(p.pct)}<small>${p.text}</small></button></li>`}).join('')}</ul>`:btn('page','goals','No goals yet. Tap to add your first.','more')}</section>`}
function goalCard(g){const p=prog(g),nx=parts(g.id).filter(i=>!i.done),i=`data-i="${E(g.id)}"`;return`<div class="gc"><button class="gt" data-a="goal" ${i}><span class="bn">${E(g.name)}</span>${g.notes?`<span class="bd">${E(g.notes)}</span>`:''}</button><p class="gp num">${p.text}</p>${doneBar(p.pct)}<p class="bd">${pace(g)}</p>${g.kind==='jobs'?`<div>${nx.slice(0,2).map(x=>line(x,x.date)).join('')}</div>${btn('plan','','All its jobs','more',i)}`:btn('step','',g.kind==='$'?'Add money':'Did one','pill',i)}</div>`}
function goalPage(){const l=goals,sets=[['The whole family',l.filter(g=>!who(g.who))],['Ben',l.filter(g=>g.who==='Ben')],['Bridget',l.filter(g=>g.who==='Bridget')]];
 const set=([t,a])=>a.length?`<h3 class="hd">${t}</h3><div class="cards">${a.map(goalCard).join('')}</div>`:'';
 return tile('goals','Goals',btn('goal','','Add a goal','pill main'),`<div class="body">${l.length?set(sets[0])+`<div class="two">${sets.slice(1).map(x=>`<div>${set(x)}</div>`).join('')}</div>`:'<p class="empty">Nothing yet. Pick two or three things that would make this a good year.</p>'}</div>`)}

/* jobs */
function nextOf(i,from=today){if(!i.rep)return i.kind==='event'&&i.date<from?'':i.date;for(let n=0,k=i.date>from?i.date:from;n<800;n++,k=plus(k,1))if(on(i,k)&&!isDone(i,k))return k;return''}
/* a job's day on the lists: the one it missed, or else its next */
const dueOf=i=>missed(i,today)||nextOf(i);
function line(i,k){const w=who(i.who),d=isDone(i,k),late=k&&k<today&&!d,sub=k?(late?'Was due '+nice(k,today):nice(k,today)[0].toUpperCase()+nice(k,today).slice(1))+(i.time?', '+clock(i.time):''):'';
 return`<div class="jr ${d?'done':''}"><button class="tick" data-a="tick" data-i="${E(i.id)}" data-d="${k||''}" aria-pressed="${d}" aria-label="Done: ${E(i.title)}"><i></i></button><button class="name" data-a="open" data-i="${E(i.id)}" data-d="${k||''}"><span class="t">${E(i.title)}</span>${sub?`<small${late?' style="color:var(--warn)"':''}>${E(sub)}</small>`:''}</button>${i.only?`<span class="who only">${LOCK}${ONLY}</span>`:`<button class="who ${w||'none'}" data-a="who" data-i="${E(i.id)}" aria-label="${E(i.title)}: ${w||'nobody yet'}. Change who">${w||'Who?'}</button>`}</div>`}
function jobs(){const g={a:[],b:[],c:[],d:[]};for(const i of items)if(i.kind==='job'&&(i.rep||!i.done)){const k=dueOf(i);g[i.first||(k&&k<=today)?'a':!k?'d':gap(today,k)<7?'b':'c'].push([i,k])}
 for(const a of Object.values(g))a.sort((x,y)=>(x[1]||'9')<(y[1]||'9')?-1:1);
 const all=[['Do first',g.a,'hot'],['This week',g.b,''],['Later',g.c,''],['No day yet',g.d,'']],count=all.reduce((n,x)=>n+x[1].length,0),none=`<p class="empty">${ready?'Nothing to do. Type a job in the bar at the top and it lands here.':'Opening…'}</p>`;
 if(page==='home'){let left=6;const h=all.map(([t,a,c])=>{const s=a.slice(0,left);left-=s.length;return s.length?`<h3 class="${c}">${t}</h3>`+s.map(x=>line(...x)).join(''):''}).join('');
  return tile('jobs','Jobs',count?`<small>${count} to do</small>`:'',`<div class="body lists">${h||none}${count>6?btn('page','jobs',`See the other ${count-6}`,'more'):''}</div>`)}
 const dn=items.filter(i=>i.kind==='job'&&!i.rep&&i.done).sort((a,b)=>String(b.done).localeCompare(String(a.done))).slice(0,15);
 return tile('jobs','Jobs',`<small>${count} to do</small>`,`<div class="body"><div class="lists">${all.map(([t,a,c])=>a.length?`<div><h3 class="${c}">${t}</h3>${a.map(x=>line(...x)).join('')}</div>`:'').join('')||none}</div>${dn.length?`<details><summary>Done lately (${dn.length})</summary>${dn.map(i=>line(i,'')).join('')}</details>`:''}</div>`)}

/* shopping */
const place=s=>s.shop||HOME_SHOP,rank=(l,x)=>{const n=l.indexOf(x);return n<0?99:n};
const buy=(s,where,x)=>`<div class="jr ${s.needed?'':'done'}"><button class="tick" data-a="buy" data-i="${E(s.id)}" aria-pressed="${!s.needed}" aria-label="Got it: ${E(s.name)}"><i></i></button><button class="name" data-a="thing" data-i="${E(s.id)}"><span class="t">${E(s.name)}</span>${s.amount||where?`<small>${E([s.amount,where?place(s):''].filter(Boolean).join(' · '))}</small>`:''}</button>${x?`<button class="x" data-a="unneed" data-i="${E(s.id)}" aria-label="Not needed: ${E(s.name)}">×</button>`:''}</div>`;
function shopList(){const need=shop.filter(s=>s.needed).sort((a,b)=>rank(SHOPS,a.shop)-rank(SHOPS,b.shop)||rank(SECTIONS,a.section)-rank(SECTIONS,b.section)||a.name.localeCompare(b.name)),shops=[...new Set(need.map(place))],n=x=>need.filter(s=>place(s)===x).length;
 if(page==='home')return tile('shopping','Shopping',need.length?`<small>${need.length} to buy</small>`:'',`<div class="body lists">${need.length?`<div class="row" style="margin-bottom:4px">${btn('shop','',`All ${need.length}`)}${shops.map(x=>btn('shop',x,`${E(x)} ${n(x)}`)).join('')}</div><div class="peek">${need.slice(0,4).map(s=>buy(s,true)).join('')}${need.length>4?btn('page','shopping',`See the other ${need.length-4}`,'more'):''}</div>`:`<p class="empty">Nothing to buy.</p>${btn('page','shopping','Check the usuals','more')}`}</div>`);
 if(at_shop&&!shops.includes(at_shop))at_shop='';
 const got=shop.filter(s=>!s.needed&&s.bought&&Date.now()-Date.parse(s.bought)<432e5).sort((a,b)=>b.bought.localeCompare(a.bought)),usual=shop.filter(s=>isUsual(s,today)&&!s.needed&&!got.includes(s)).sort((a,b)=>a.name.localeCompare(b.name));
 return tile('shopping','Shopping',`<small>${need.length} to buy</small>`,`<div class="body">${need.length?`<div class="row" role="group" aria-label="Which shop" style="margin-bottom:18px">${btn('shop','',`All ${need.length}`,'pill',`aria-pressed="${!at_shop}"`)}${shops.map(x=>btn('shop',x,`${E(x)} ${n(x)}`,'pill',`aria-pressed="${at_shop===x}"`)).join('')}</div>`:''}
 <div class="lists">${shops.filter(x=>!at_shop||x===at_shop).map(x=>{let last='';return`<div><h3>${E(x)}</h3>${need.filter(s=>place(s)===x).map(s=>{const h=AISLED.includes(x)&&s.section!==last?`<h4>${E(s.section||'Other')}</h4>`:'';last=s.section;return h+buy(s,false,true)}).join('')}</div>`}).join('')||'<p class="empty">Nothing to buy. Type in the bar at the top, like “milk, eggs and bread”.</p>'}</div>
 ${got.length?`<details open><summary>Got it (${got.length})</summary><div class="lists">${got.map(s=>buy(s)).join('')}</div></details>`:''}
 ${usual.length?`<div class="usual"><h3>The usuals</h3><p>Running low on any of these? Tap to add. Things you buy often turn up here by themselves.</p><div class="row">${usual.map(s=>`<button class="pill" data-a="need" data-i="${E(s.id)}">+ ${E(s.name)}</button>`).join('')}</div></div>`:''}</div>`)}

/* meals: one dinner a day, and the recipes to choose from */
const recipe=id=>recipes.find(r=>r.id===id),dinner=k=>meals.find(m=>m.id===k),dish=m=>recipe(m?.recipe)?.name||m?.title||'',night=k=>k===today?'Tonight':nice(k,today)[0].toUpperCase()+nice(k,today).slice(1);
const nights=()=>[...Array(7)].map((_,n)=>plus(today,n)),cooking=()=>[...new Set(nights().map(k=>recipe(dinner(k)?.recipe)).filter(r=>r?.ingredients.length))];
const dinnerRow=(k,side)=>{const m=dinner(k),n=dish(m);return`<div class="jr"><button class="name ${n?'':'no'}" data-a="dinner" data-d="${k}"><span class="t">${E(n)||(ready?'Nothing planned':'Opening…')}</span><small>${night(k)}</small></button>${side?btn('night',k,n?'Change':'Choose','side',`aria-label="${n?'Change':'Choose'} dinner: ${night(k)}"`):''}</div>`};
const byName=()=>[...recipes].sort((a,b)=>a.name.localeCompare(b.name));let find='';
const dinners=()=>nights().map(k=>dinnerRow(k,true)).join('')+(cooking().length?btn('shopweek','','Shop for these dinners','pill main'):'');
const found=()=>{const p=recipes.filter(r=>picked.has(r.id));return(search(byName(),find).map(r=>`<div class="jr ${picked.has(r.id)?'on':''}"><button class="tick" data-a="pick" data-i="${E(r.id)}" aria-pressed="${picked.has(r.id)}" aria-label="Shop for ${E(r.name)}"><i></i></button><button class="name" data-a="cook" data-i="${E(r.id)}"><span class="t">${E(r.name)}</span>${r.serves?`<small>Serves ${E(r.serves)}</small>`:''}</button></div>`).join('')||'<p class="empty">No recipes match that.</p>')+(p.length?btn('shoppicked','',`Shop for ${p.length===1?(find?p[0].name:'this recipe'):p.length+' recipes'}`,'pill main'):'')};
function mealPage(){if(page==='home')return tile('meals','Meals','',`<div class="body">${nights().slice(0,2).map(k=>dinnerRow(k)).join('')}${btn('page','meals','Plan the week','more')}</div>`);
 return tile('meals','Meals',btn('newrec','','Add a recipe','pill main'),`<div class="body"><div class="two meals"><div><h3>Dinners</h3><div id="dinners">${dinners()}</div></div>
 <div><h3>Recipes</h3>${recipes.length?`<p class="sub">Tick the ones you want to shop for, or tap a name to open it.</p><input id="find" type="search" value="${E(find)}" placeholder="Search by name or ingredient" aria-label="Search your recipes" enterkeyhint="search" autocomplete="off" autocorrect="off"><div id="found"${find?' class="room"':''}>${found()}</div>`:`<p class="empty">${ready?'No recipes yet. Take a screenshot of one you like, then tap Add a recipe.':'Opening…'}</p>`}</div></div></div>`)}
$('main').addEventListener('input',e=>{if(e.target.id==='find'){find=e.target.value;$('found').innerHTML=found()}});/* bring the box to the top on phones, so the matches aren't hidden behind the keyboard */
$('main').addEventListener('focusin',e=>{if(e.target.id==='find'&&!wide()){$('found').className='room';setTimeout(()=>$('find')?.scrollIntoView({block:'start'}),touch?300:0)}});
$('main').addEventListener('keydown',e=>{if(e.target.id==='find'&&e.key==='Enter')e.target.blur()});

$('main').addEventListener('input',e=>{if(e.target.id==='bfind'){atBuy.find=e.target.value;$('bres').innerHTML=boughtList(recs,atBuy,today)}});

/* money */
const money=()=>!fin?'':!fin.asof?tile('money','Money','',`<div class="body"><p class="empty">${!fin.problem||fin.problem==='off'?'PocketSmith isn’t connected yet.':E(fin.problem)}</p></div>`):tile('money','Money',page==='home'?btn('hide','',hide?'Show amounts':'Hide amounts','more'):`<div class="row"><div class="seg" role="group" aria-label="Which year">${[['','Calendar year'],['1','Financial year']].map(([d,t])=>btn('july',d,t,'',`aria-pressed="${july===!!d}"`)).join('')}</div>${btn('hide','',hide?'Show amounts':'Hide amounts')}</div>`,page==='home'?`<div class="body">${moneyTile(fin,hide,july)}</div>`:(markPaid(),moneyPage(fin,hide,july,paid,boughtPart(recs,atBuy,today))));
/* the payments under each category that's been tapped open, straight from PocketSmith and never kept */
let paid={},places=[],moving=null,wait;
async function payments(body){const{data,error}=await sb.functions.invoke('payments',{body}).catch(error=>({error}));return!error&&data?.ok?data:null}
async function fetchPays(k){const c=(fin?.track||[]).find(c=>keyOf(c)===k);if(!c)return;const d=await payments({name:c.name,group:c.group,start:c.start});
 if(!paid[k])return;if(d){places=d.places;paid[k]={list:d.payments}}else if(!paid[k].list)paid[k]={bad:true};draw()}
function openPay(p,k){moving={p,k};$('a-what').textContent=p.payee;$('a-when').textContent=exact(Math.abs(p.amount))+(p.amount<0?' back':'')+', '+onDay(p.date);$('a-bad').textContent='';
 $('a-to').innerHTML=(places.some(x=>x.id===p.cat)?'':'<option value="">Not sorted yet</option>')+AREAS.map(([n,gs])=>`<optgroup label="${n}">${places.filter(x=>gs.includes(x.group)).map(x=>`<option value="${E(x.id)}">${E(x.name)}</option>`).join('')}</optgroup>`).join('');$('a-to').value=places.some(x=>x.id===p.cat)?p.cat:'';$('a-rule').checked=false;$('a-words').value=ruleWords(p.payee);$('a-unit').value=p.over?.unit||'';$('a-n').value=p.over?.n||'';$('a-sl').hidden=!(p.amount>0);$('a-all').hidden=$('a-save').hidden=false;$('a-close').textContent='Cancel';payHint();payRec(p);pop('payd')}
const overNow=()=>$('a-unit').value?{n:Math.round(Number($('a-n').value))||0,unit:$('a-unit').value}:null,sameOver=(a,b)=>(a?.n||0)===(b?.n||0)&&(a?.unit||'')===(b?.unit||''),goTo=()=>Number($('a-to').value)||null,okOver=o=>!o||o.n>=1&&o.n<=(o.unit==='week'?104:24);
/* what the choices in the box mean, said back before saving */
function payHint(){const{p}=moving,o=overNow(),moved=goTo()&&goTo()!==p.cat;$('a-nl').hidden=!o;$('a-rl').hidden=!moved;$('a-wl').hidden=!moved||!$('a-rule').checked;
 if(!o)return $('a-hint').textContent='';if(!okOver(o))return $('a-hint').textContent=o.unit==='week'?'Choose from 1 to 104 weeks.':'Choose from 1 to 24 months.';
 const[a,b]=shareDays(p.date,o).map(k=>{const d=day(k);return d.getDate()+' '+M_[d.getMonth()]+(d.getFullYear()===day(p.date).getFullYear()?'':' '+d.getFullYear())});$('a-hint').textContent=`About ${exact(p.amount/o.n)} a ${o.unit} in your budgets, from ${a} to ${b}. PocketSmith still shows it as one payment.`}
const sharePay=async(p,o)=>{const{data,error}=await sb.rpc('payment_share',{p_tx:p.id,p_payee:p.payee,p_amount:p.amount,p_paid:p.date,p_n:o?.n??null,p_unit:o?.unit??null,p_id:p.over?.id??null});return!error&&data===true};
/* receipts. Fetched only for the Money page, as they add up to a lot over a year */
let recs=[],atBuy={span:91,find:'',type:'',item:''},rc=null,rcAt=-1,rcPics=[],rcRead=0;
const markPaid=()=>{for(const o of Object.values(paid))if(o.list){const m=pairUp(recs,o.list);for(const p of o.list)p.rec=m.get(p.id)||null}};
async function loadRecs(){try{const l=await every(()=>sb.from('receipts').select('id,shop,bought_on,total,items,payment,payee,paid').gte('bought_on',plus(today,-400)));if(!live||busy)return;recs=l.map(r=>({...r,total:+r.total,paid:r.paid===null?null:+r.paid}));if(page==='money')draw()}catch{}}
async function saveRec(r,msg,back){recs=put(recs,r);draw();busy++;const{error}=await sb.from('receipts').upsert(r);busy--;if(error){toast('That didn’t save. Please try again.');loadRecs();return false}if(msg)toast(msg,back);return true}
async function dropRec(r){recs=recs.filter(x=>x.id!==r.id);draw();busy++;const{error}=await sb.from('receipts').delete().eq('id',r.id);busy--;if(error){toast('That didn’t delete. Please try again.');return loadRecs()}toast('Deleted the receipt from '+r.shop,()=>saveRec(r))}
/* r is a saved receipt; p is the payment a new one is being added to */
function openRec(r,p){rc=r?{...r,items:r.items.map(i=>({...i}))}:{id:'',shop:'',bought_on:p?.date||'',total:p?.amount||'',items:[],payment:p?.id||null,payee:p?.payee.slice(0,200)||'',paid:p?p.amount:null};editing=r||null;rcAt=-1;rcPics=[];rcRead++;
 $('x-h').textContent=r?'Receipt':'Add a receipt';$('x-for').textContent=p?`For ${p.payee}, ${exact(p.amount)}`:'';$('x-for').hidden=!p;$('x-pics').hidden=!!r;$('x-del').hidden=!r;$('x-date').max=today;$('x-note').textContent=r?'':'Take a photo or choose one. For a long receipt, take a few from top to bottom. A screenshot of an emailed receipt works too.';rcBusy(false);fillRec();pop('rcptd')}
const rcBusy=on=>{$('x-pics').disabled=$('x-save').disabled=on;$('x-pics').textContent=on?'Reading the receipt…':rcPics.length?'Add another photo':'Add photos'};
function fillRec(){$('x-shop').value=rc.shop;$('x-date').value=rc.bought_on;$('x-total').value=rc.total===''?'':Number(rc.total).toFixed(2);$('x-rest').hidden=$('x-save').hidden=!rc.id&&!rc.items.length&&!rcPics.length;drawRec()}
function drawRec(){$('x-list').innerHTML=rc.items.map((i,n)=>n===rcAt?`<div class="xe"><label class="w">Item<input data-x="name" value="${E(i.name)}" maxlength="60"></label><label>Price<input data-x="amount" value="${i.amount===''?'':Number(i.amount).toFixed(2)}"></label><label>Type<select data-x="type">${TYPES.map(t=>`<option${t===i.type?' selected':''}>${t}</option>`).join('')}</select></label><div class="w row" style="justify-content:space-between"><button type="button" class="pill" data-a="xdrop" data-d="${n}" style="color:var(--warn)">Remove</button><button type="button" class="pill" data-a="xedit" data-d="-1">Done</button></div></div>`:`<div class="jr"><button type="button" class="name" data-a="xedit" data-d="${n}"><span class="t">${E(i.name||'No name')}</span><small>${E([i.type,i.qty>1?i.qty+' of them':'',i.size].filter(Boolean).join(' · '))}</small></button><b>${exact(Number(i.amount)||0)}</b></div>`).join('');sumRec()}
const sumRec=()=>{$('x-sum').textContent=offBy(rc)},dollars=v=>{const t=String(v).replace(/[$,\s]/g,''),n=Number(t);return t&&isFinite(n)?cents(n):null};
$('x-list').addEventListener('input',e=>{const f=e.target.dataset.x,i=rc.items[rcAt];if(!f||!i)return;i[f]=f==='amount'?dollars(e.target.value)??0:e.target.value;sumRec()});
$('x-total').oninput=()=>{rc.total=dollars($('x-total').value)??'';sumRec()};$('x-shop').oninput=()=>{rc.shop=$('x-shop').value};$('x-date').oninput=()=>{rc.bought_on=$('x-date').value};
$('x-more').onclick=()=>{rc.items.push({name:'',size:'',qty:1,amount:'',type:'Other'});rcAt=rc.items.length-1;drawRec()};
$('x-pics').onclick=()=>$('x-file').click();$('x-cancel').onclick=()=>$('rcptd').close();$('rcptd').onclose=()=>{rcRead++;rcPics=[]};$('x-del').onclick=()=>{$('rcptd').close();dropRec(editing)};
$('x-file').onchange=async()=>{const files=[...$('x-file').files];$('x-file').value='';if(!files.length)return;const mine=++rcRead,had=rcPics,stop=t=>{if(mine!==rcRead)return;rcPics=had;rcBusy(false);$('x-note').textContent=t};rcBusy(true);$('x-note').textContent='This can take half a minute for a long one.';
 let all;try{all=[...had];for(const f of files)all.push(...await shrink(f))}catch{return stop('I couldn’t open that picture. Please try another.')}
 if(all.length>8)return stop('That’s too many at once. Eight photos is the most for one receipt.');
 const known=[...new Set([...recs].sort((a,b)=>a.bought_on<b.bought_on?1:-1).flatMap(r=>r.items.map(i=>i.name)))].slice(0,300);
 let d,late;try{const r=await Promise.race([sb.functions.invoke('receipt',{body:{images:all,known}}),new Promise((_,no)=>{late=setTimeout(no,90000)})]);d=!r.error&&r.data}catch{}clearTimeout(late);if(mine!==rcRead)return;
 if(!d?.ok)return stop((CANT[d?.reason]||'I couldn’t read that just now.')+' Please try again.');
 const r=d.receipt;if(!r.items.length)return stop(r.note||'I couldn’t find a receipt in that picture.');
 rcPics=all;rcBusy(false);rcAt=-1;rc={...rc,shop:r.shop||rc.shop,bought_on:r.date||rc.bought_on,total:r.total||rc.total,items:r.items};fillRec();
 $('x-note').textContent=[r.note,isTwin(rc,recs)?'This looks like a receipt you’ve already added.':'',rc.paid!==null&&Math.abs(rc.paid-rc.total)>.005?`The payment was ${exact(rc.paid)}, but the receipt says ${exact(rc.total)}.`:'','Check it, then tap Save.'].filter(Boolean).join(' ')};
$('xf').onsubmit=async e=>{e.preventDefault();if($('x-save').disabled||$('x-save').hidden)return;const old=editing,total=dollars($('x-total').value),n={...rc,id:old?.id||crypto.randomUUID(),shop:$('x-shop').value.trim(),bought_on:$('x-date').value,total,items:rc.items.filter(i=>i.name.trim()).map(i=>({...i,name:i.name.trim(),amount:Number(i.amount)||0}))};
 if(!n.shop||!n.bought_on||total===null||total<0){$('x-note').textContent='Please fill in the shop, the day and the total.';$('x-note').scrollIntoView({block:'center'});return}
 $('x-save').disabled=true;const ok=await saveRec(n);$('x-save').disabled=false;if(!ok)return;$('rcptd').close();toast(old?'Saved':`Added the receipt from ${n.shop}`,()=>old?saveRec(old):dropRec(n))};
const payRec=p=>{$('a-rec').hidden=p.amount<=0;$('a-rec').textContent=p.rec?'See the receipt':'Add a receipt'};
/* PocketSmith has a move straight away; the totals take a few seconds to be worked out again */
async function changePay(p,k,to,o,rule){const said=[];let d=null;
 if(to!==p.cat){d=await payments({move:{id:p.id,to,...(rule?{rule}:{})}});if(!d)return{bad:'That didn’t move. Please try again.'};said.push(`Moved “${p.payee}” to ${places.find(x=>x.id===to)?.name||'Not sorted yet'}.`);if(d.rule?.is==='made')said.push('Later ones will go there too.')}
 const shared=!sameOver(o,p.over);if(shared&&!await sharePay(p,o)){if(d)settle(fin?.updated,0);return{bad:(d?'It moved, but the':'The')+' sharing out didn’t save. Please try again.',p:{...p,cat:to}}}
 if(shared)said.push(o?`${d?'It':`“${p.payee}”`} now counts over ${many(o)}.`:`${d?'It':`“${p.payee}”`} now counts all at once.`);
 if(d&&paid[k]?.list)paid[k]={list:paid[k].list.filter(x=>x.id!==p.id)};if(!d||to===p.cat)fetchPays(k);draw();settle(fin?.updated,0);return{said:said.join(' '),rule:d?.rule}}
async function undoPay(p,k,to,o,ruled){const r=await changePay({...p,cat:to,over:o?{...o}:undefined},k,p.cat,p.over||null);toast(r.bad?'That didn’t go back. Please try again.':`Put “${p.payee}” back`+(ruled?'. The new rule is still in PocketSmith.':''));if(paid[k])fetchPays(k)}
const RULE={already:()=>'It moved. PocketSmith already has a rule that sends these there.',taken:r=>`It moved, but PocketSmith already has a rule, “${r.words}”, that sends these to ${r.name}, and it would win over a new one. To change it, open PocketSmith and go to Categorise, then Category Rules.`,words:()=>'It moved, but those words aren’t in this payment’s name, so no rule was made.',failed:()=>'It moved, but PocketSmith didn’t save the rule.'};
function settle(was,n){clearTimeout(wait);wait=setTimeout(async()=>{await load();if(fin?.updated===was&&n<8)return settle(was,n+1);for(const k of Object.keys(paid))fetchPays(k);if(n<8)soon(7000)},4000)}

/* drawing */
function draw(){const f=document.activeElement,fa=f?.dataset?.a&&[f.dataset.a,f.dataset.i||'',f.dataset.d||''].join(),shut=[...document.querySelectorAll('#main details')].map(d=>d.open);
 document.querySelector('.wrap').className='wrap p-'+page;$('home').hidden=page==='home';$('date').textContent=full(today);
 $('note').textContent=problem;$('note').hidden=!problem;
 /* someone typing in the search box keeps their place, and their keyboard, while everything around it updates */
 if(f?.id==='bfind'&&page==='money'&&$('bres'))$('bres').innerHTML=boughtList(recs,atBuy,today);else if(f?.id==='find'&&page==='meals'&&recipes.length){$('dinners').innerHTML=dinners();$('found').innerHTML=found()}else $('main').innerHTML=page==='home'?`${goalStrip()}<div class="col">${calendar()}<div class="duo">${coming()}${looking()}</div><div class="duo">${children()}${birthdays()}</div>${profiles()}</div><div class="col">${jobs()}${mealPage()}${shopList()}${money()}</div>`:`<div class="full">${page==='calendar'?calendar():page==='jobs'?jobs():page==='money'?money():page==='coming'?coming():page==='looking'?looking():page==='goals'?goalPage():page==='children'?children():page==='birthdays'?birthdays():page==='meals'?mealPage():shopList()}</div>`;if(page==='money'&&fin?.asof&&!hide)moneyPlots(fin,july);
 document.querySelectorAll('#main details').forEach((d,n)=>{if(n in shut)d.open=shut[n]});
 $('copy').textContent=!copy?'':copy.problem==='off'?'Google Calendar: not connected yet':copy.problem||copy.error?'Google Calendar: '+(copy.problem||copy.error):copy.waiting?'Google Calendar: copying…':'Events are copied to Google Calendar';
 if(shown)$('d-list').innerHTML=at(shown).map(i=>card(i,shown)).join('')||'<p class="empty">Nothing on.</p>';
 if(plan)drawPlan();
 if(fa)for(const b of document.querySelectorAll('[data-a]'))if([b.dataset.a,b.dataset.i||'',b.dataset.d||''].join()===fa){b.focus({preventScroll:true});break}}
function toast(msg,undo){clearTimeout(timer);$('toast').hidden=false;$('toast').firstChild.textContent=msg;const b=$('toast').lastChild;b.hidden=!undo;b.onclick=()=>{$('toast').hidden=true;undo?.()};timer=setTimeout(()=>$('toast').hidden=true,7000)}
/* a child's page is #children/ and their id */
const route=h=>{const[p,k]=h.split('/');page=p in PAGES?p:'home';if(k)kid=k};
function go(p,quiet){route(p);find='';if(!quiet)try{history.pushState(null,'',page==='home'?'#':'#'+p)}catch{}draw();hint();scrollTo(0,0);if(page==='money')loadRecs()}
addEventListener('popstate',()=>live&&go(location.hash.slice(1)||'home',true));

/* the database's column names on one side, the short names used on this page on the other */
const fromRow=r=>({id:r.id,title:r.title,kind:r.kind,who:r.who,date:r.on_date||'',time:(r.start_time||'').slice(0,5),end:(r.end_time||'').slice(0,5),rep:r.repeats,first:r.do_first,notes:r.notes,done:r.done_at||false,doneOn:r.done_on||[],skips:r.skips||[],said:r.said,big:!!r.big,important:!!r.important,until:r.until||'',part:r.part_of||'',kids:r.kids||null,only:r.only_for||''});
const toRow=i=>({id:i.id,title:i.title.slice(0,200),kind:i.kind,who:who(i.who),on_date:i.date||null,start_time:i.date&&i.time?i.time:null,end_time:i.date&&i.time&&i.end?i.end:null,repeats:i.date&&i.rep||'',do_first:!!i.first,notes:i.notes||'',done_at:i.done||null,done_on:i.doneOn||[],skips:i.skips||[],said:i.said||null,big:i.kind==='event'&&!!i.big,important:i.kind==='event'&&!!i.important,until:i.date&&!i.rep&&i.until>i.date?i.until:null,part_of:i.kind==='job'&&i.part||null,kids:i.kids||null,only_for:i.only||null});
const fromShop=r=>({id:r.id,name:r.name,amount:r.amount,shop:r.shop,section:r.section,usual:r.usual,needed:r.needed,chosen:!!r.chosen,bought:r.bought_at||'',days:r.bought_days||[],notUsual:!!r.not_usual});
const toShop=s=>({id:s.id,name:s.name,amount:(s.amount||'').slice(0,40),shop:s.shop||'',section:s.section||'',usual:!!s.usual,needed:!!s.needed,chosen:!!s.chosen,bought_at:s.bought||null,bought_days:s.days||[],not_usual:!!s.notUsual});
let busy=0,again;
/* say who can see it only when that's new or private, so a screen that's behind can't share something just made private */
const rowFor=(i,was)=>{const r=toRow(i);if(was&&!was.only&&!i.only)delete r.only_for;return r};
const put=(list,i)=>list.some(x=>x.id===i.id)?list.map(x=>x.id===i.id?i:x):[...list,i];
async function save(i,msg,back){const was=get(i.id);items=put(items,i);draw();busy++;const{error}=await sb.from('items').upsert(rowFor(i,was));busy--;if(error){toast('That didn’t save. Please try again.');load();return false}if(i.kind==='event'||was?.kind==='event')soon(2500);if(msg)toast(msg,back);return true}
async function remove(i){items=items.filter(x=>x.id!==i.id);draw();busy++;const{error}=await sb.from('items').delete().eq('id',i.id);busy--;if(error){toast('That didn’t delete. Please try again.');return load()}toast('Deleted “'+i.title+'”',()=>save(i))}
async function saveShop(list,msg,back){for(const s of list)shop=put(shop,s);draw();busy++;const{error}=await sb.from('shopping').upsert(list.map(toShop));busy--;if(error){toast(error.code==='23505'?'That’s already on the list.':'That didn’t save. Please try again.');load();return false}if(msg)toast(msg,back);return true}
async function dropShop(ids){shop=shop.filter(s=>!ids.includes(s.id));draw();busy++;const{error}=await sb.from('shopping').delete().in('id',ids);busy--;if(error){toast('That didn’t delete. Please try again.');load();return false}return true}
/* add things to buy, reusing anything we've bought before so its shop is remembered */
function addShop(list){const was=[],fresh=[],out=[];for(const t of list){const old=shop.find(s=>same(s.name)===same(t.name));if(out.some(o=>same(o.name)===same(t.name)))continue;if(old){was.push(old);out.push({...old,needed:true,amount:t.amount||(old.needed?old.amount:''),...(t.chosen?{shop:t.shop,section:t.section,chosen:true}:old.shop?{}:shopFor(old.name,shop))})}else{const n={...known(t),...(t.shop&&(t.chosen||t.sorted)?{shop:t.shop,section:t.section}:{}),id:crypto.randomUUID(),usual:false,needed:true,bought:''};fresh.push(n.id);out.push(n)}}
 const names=out.map(o=>`${o.name} (${place(o)})`).join(', ');return saveShop(out).then(ok=>ok&&{names,undo:async()=>{if(was.length)await saveShop(was);if(fresh.length)await dropShop(fresh)}})}
/* read everything still open, plus jobs finished in the last 90 days */
async function every(make){const all=[];for(let n=0;;n+=1000){const{data,error}=await make().order('id').range(n,n+999);if(error)throw error;all.push(...data);if(data.length<1000)return all}}
async function load(){clearTimeout(again);const since=new Date(Date.now()-90*864e5).toISOString();let a,b,c,m,o,t,ch,rc,ml,bd,w,oc;
 try{[a,b,c,m,o,ch,rc,ml,bd,w,oc]=await Promise.all([every(()=>sb.from('items').select('*').or('done_at.is.null,part_of.not.is.null,done_at.gte.'+since)),every(()=>sb.from('shopping').select('*')),sb.rpc('calendar_status'),sb.rpc('money_summary'),every(()=>sb.from('goals').select('id,name,who,kind,have,want,by,notes')),every(()=>sb.from('kids').select('id,name,also,born,facts,only_for')),every(()=>sb.from('recipes').select('id,name,serves,ingredients,method')),every(()=>sb.from('meals').select('id,recipe,title').gte('id',today)),every(()=>sb.from('birthdays').select('id,name,born,year_known,ideas')),sb.rpc('who_am_i'),every(()=>sb.from('occasions').select('id,name,on_date,yearly,ideas,only_for'))])}
 catch{problem=ready?'This may be out of date. Trying to reconnect.':'Can’t reach your week yet. Still trying.';draw();again=setTimeout(load,8000);return}
 if(!live)return;if(busy){again=setTimeout(load,400);return}items=a.map(fromRow);me=w.data||me;shop=b.map(fromShop);goals=o;recipes=rc;meals=ml;kids=ch.filter(c=>!c.only_for).sort(byAge);own=ch.filter(c=>c.only_for);folks=bd;dates=oc;copy=c.data||null;fin=m.data||null;linkGoals();ready=true;problem='';draw();if(page==='money')loadRecs()}
const soon=(ms=200)=>{clearTimeout(again);again=setTimeout(load,ms)};
const byAge=(a,b)=>(a.born||'9')<(b.born||'9')?-1:(a.born||'9')>(b.born||'9')?1:a.name.localeCompare(b.name);
const get=id=>items.find(i=>i.id===id);

/* taps */
/* iPhones only show the keyboard when a tap moves into a box. If the box already has the cursor, the tap does nothing, so on touch screens don't put it there first, and if it is stuck, step out and back in. */
const touch=matchMedia('(pointer:coarse)').matches,pop=id=>{$(id).showModal();if(touch)document.activeElement?.blur()};
document.addEventListener('touchend',e=>{const t=e.target.closest?.('textarea,input:not([type]),input[type=text],input[type=email],input[type=password],input[type=number]'),v=self.visualViewport;if(t&&t===document.activeElement&&!t.readOnly&&v&&v.scale<1.05&&v.height>innerHeight*.85){t.blur();t.focus({preventScroll:true})}});
let tagged='';const tags=()=>[...$('e-kids').children].filter(b=>b.getAttribute('aria-pressed')==='true').map(b=>b.dataset.i);
function openEd(i,k){editing=i;occ=k||null;$('dh').textContent=i.id?'Change this':i.date?'Add to '+nice(i.date,today):i.important?'Add something important':i.big?'Add something to look forward to':'Add something';for(const[f,v]of Object.entries({title:i.title,who:who(i.who),date:i.date,rep:i.rep,time:i.time,end:i.end,notes:i.notes,until:i.until}))$('e-'+f).value=v||'';$('e-job').checked=i.kind==='job';$('e-first').checked=!!i.first;$('del').hidden=!i.id;$('skip').hidden=!(i.id&&i.rep&&k);$('e-big').checked=!!i.big;$('e-important').checked=!!i.important;$('e-only').checked=!!i.only;$('ol').hidden=!me&&!i.only;$('e-part').innerHTML='<option value="">Nothing in particular</option>'+[...new Map([...chosen('important'),...chosen('big')].map(x=>[x[0].id,x[0].title])),...goals.filter(g=>g.kind==='jobs').map(g=>[g.id,g.name])].map(([v,t])=>`<option value="${E(v)}">${E(t)}</option>`).join('');$('e-part').value=i.part||'';$('kl').hidden=!kids.length;tagged=kidsOf(i,kids).join();$('e-kids').innerHTML=kids.map(c=>btn('tag','',E(c.name),'pill',`type="button" data-i="${E(c.id)}" aria-pressed="${tagged.split(',').includes(c.id)}"`)).join('');kindOf();$('dayd').close();$('pland').close();pop('dlg');if(!i.id&&!i.title)$('e-title').focus()}
const form=()=>({title:$('e-title').value.trim(),only:$('e-only').checked?me||editing.only:'',kind:$('e-job').checked?'job':'event',who:$('e-only').checked?me||editing.only:$('e-who').value,date:$('e-date').value,rep:$('e-date').value?$('e-rep').value:'',time:$('e-date').value?$('e-time').value:'',end:$('e-date').value&&$('e-time').value?$('e-end').value:'',first:$('e-job').checked&&$('e-first').checked,notes:$('e-notes').value.trim(),until:$('e-date').value&&!($('e-job').checked&&editing.kind==='event')?$('e-until').value:'',big:!$('e-job').checked&&$('e-big').checked,important:!$('e-job').checked&&$('e-important').checked,part:$('e-job').checked?$('e-part').value:'',kids:tags().join()===tagged?editing.kids||null:tags()});
const kindOf=()=>{const j=$('e-job').checked;$('wl').hidden=$('e-only').checked;$('fl').hidden=$('pl').hidden=!j;$('bl').hidden=$('il').hidden=$('ul').hidden=j;$('e-date').required=!j&&!$('e-big').checked&&!$('e-important').checked}; /* an event with no day would show nowhere, unless it's in one of the two lists */
function openThing(s){editing=s;$('s-del').hidden=!s.id;$('s-name').value=s.name;$('s-amount').value=s.amount;choose($('s-shop'),SHOPS,place(s));choose($('s-section'),SECTIONS,s.section,'Other');$('s-usual').checked=isUsual(s,today);$('s-why').hidden=!!s.usual||!isUsual(s,today);pop('shd')}
const choose=(el,list,v,blank)=>{el.innerHTML=[blank?`<option value="">${blank}</option>`:'',...[...new Set([...list,v].filter(Boolean))].map(x=>`<option>${E(x)}</option>`)].join('');el.value=v||''};
document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b)return;const{a,i:id,d}=b.dataset;
 if(a==='page'){if(d==='shopping')at_shop='';return go(d)}
 if(a==='hide'){hide=!hide;keep();return draw()}
 if(a==='july'){july=!!d;keep();return draw()}
 if(a==='pays'){if(paid[d]&&!paid[d].bad){delete paid[d];return draw()}paid[d]={};draw();return fetchPays(d)}
 if(a==='again'){paid[d]={};draw();return fetchPays(d)}
 if(a==='pay'){const p=paid[d]?.list?.find(p=>String(p.id)===id);return p&&openPay(p,d)}
 if(a==='btype'){atBuy.type=atBuy.type===d?'':d;return draw()}
 if(a==='bitem'){atBuy.item=atBuy.item===d?'':d;return draw()}
 if(a==='bspan'){atBuy.span=+d;return draw()}
 if(a==='newrcpt')return openRec();
 if(a==='rec'){const r=recs.find(r=>r.id===id);return r&&openRec(r)}
 if(a==='xedit'){rcAt=+d;return drawRec()}
 if(a==='xdrop'){rc.items.splice(+d,1);rcAt=-1;return drawRec()}
 if(a==='mode'){mode=d;if(mode==='week'&&start.slice(0,7)===today.slice(0,7))start=today;keep();return draw()}
 if(a==='shift')return shift(+d);
 if(a==='day'){shown=d;$('d-h').textContent=full(d);draw();return pop('dayd')}
 if(a==='shop'){at_shop=d;return page==='shopping'?draw():go('shopping')}
 if(a==='newbig')return openEd({title:'',kind:'event',big:true,date:''});
 if(a==='newkey')return openEd({title:'',kind:'event',important:true,date:''});
 if(a==='plan'){plan=id;drawPlan();if(!$('pland').open)pop('pland');return}
 if(a==='tag')return b.setAttribute('aria-pressed',b.getAttribute('aria-pressed')!=='true');
 if(a==='kid')return go('children/'+id);
 if(a==='kidedit')return openKid(d?null:child());
 if(a==='kidadd')return openEd({title:'',kind:'job',date:'',kids:[child().id]});
 if(a==='bday'){const c=child();return openEd({title:c.name+'’s birthday',kind:'event',big:true,date:birthday(c.born,today).date})}
 if(a==='occ')return openOcc(occasions(dates,me,today).find(x=>x.id===id));
 if(a==='birth')return openPerson(folk().find(p=>p.id===id));
 if(a==='fact')return openFact(+d);
 if(a==='newfact')return openFact(-1,{s:d,k:id||'',v:''});
 if(a==='goal')return openGoal(goals.find(g=>g.id===id));
 if(a==='step'){const g=goals.find(x=>x.id===id);return g.kind==='$'?openGoal(g,true):saveGoal({...g,have:g.have+1},'Nice one: '+g.name,()=>saveGoal(g))}
 const s=shop.find(x=>x.id===id);
 if(a==='buy'&&s)return saveShop([{...s,needed:!s.needed,bought:s.needed?new Date().toISOString():'',amount:s.amount}],s.needed?'Got it: '+s.name:'',s.needed?()=>saveShop([s]):null);
 if(a==='unneed'&&s)return saveShop([{...s,needed:false,bought:''}],'Off the list: '+s.name,()=>saveShop([s])); /* the row stays, so its shop is remembered */
 if(a==='need'&&s)return saveShop([{...s,needed:true,amount:'',bought:''}]);
 if(a==='thing'&&s)return openThing(s);
 if(a==='dinner'){const x=recipe(dinner(d)?.recipe);return x?openCook(x):openNight(d)}
 if(a==='night')return openNight(d);
 if(a==='cook')return openCook(recipe(id));
 if(a==='newrec')return openRecipe();
 if(a==='pick'){picked.has(id)?picked.delete(id):picked.add(id);return draw()}
 if(a==='shopweek')return openNeed(cooking());
 if(a==='shoppicked')return openNeed(recipes.filter(r=>picked.has(r.id)));
 if(a==='want'){wants[+d].on=!wants[+d].on;return drawNeed()}
 if(a==='serve')return setNight(nightFor,recipe(id)).then(ok=>ok&&$('nightd').close());
 if(a==='fix')return fix(+d);
 if(a==='drop'){drafts.splice(+d,1);return drafts.length?drawDrafts():$('chk').close()}
 if(a==='dwho'){const o=['',...P],x=drafts[+d];x.who=o[(o.indexOf(who(x.who))+1)%4];return drawDrafts()}
 const it=get(id);if(!it)return;
 if(a==='open')openEd(it,d);
 if(a==='important')return save({...it,important:true},'In Coming up: '+it.title,()=>save(it));
 if(a==='who'){const o=['',...P];save({...it,who:o[(o.indexOf(who(it.who))+1)%4]})}
 if(a==='tick'){const was=isDone(it,d),n=it.rep?{...it,doneOn:was?it.doneOn.filter(x=>x!==d):[...(it.doneOn||[]),d].slice(-60)}:{...it,done:was?false:new Date().toISOString()};save(n,was?'':'Done: '+it.title,was?null:()=>save(it))}});
/* one big thing, or one goal, and its jobs */
function drawPlan(){const i=get(plan),g=goals.find(x=>x.id===plan),x=i||g;if(!x){plan='';return $('pland').close()}const k=i?.date?nextOf(i)||i.date:'';
 $('p-h').textContent=i?i.title:g.name;$('p-when').textContent=i?(k?[sleeps(k).join(' ').trim(),span(i,k)].join(' · '):'No date yet'):prog(g).text;$('p-notes').textContent=x.notes||'';
 $('p-jobs').innerHTML=parts(plan).sort((a,b)=>!!a.done-!!b.done||((a.date||'9')<(b.date||'9')?-1:1)).map(j=>line(j,j.done?'':j.date)).join('')||'<p class="empty">No jobs yet. What needs doing before then?</p>'}
$('pland').onclose=()=>{plan=''};$('p-close').onclick=()=>$('pland').close();$('p-edit').onclick=()=>{const i=get(plan),g=goals.find(x=>x.id===plan);if(i)openEd(i,'');else{$('pland').close();openGoal(g)}};
$('p-add').onsubmit=e=>{e.preventDefault();const v=$('p-new').value.trim();if(!v)return;const n={...read(v,today),kind:'job',part:plan,...(get(plan)?.only?{only:get(plan).only,who:get(plan).only}:{}),said:v,id:crypto.randomUUID(),done:false};$('p-new').value='';save(n,'Added: '+n.title,()=>remove(n))};

/* changing goals */
const linkGoals=()=>{if(!fin)return;fin.goals=goals.filter(g=>g.kind==='$').map(g=>({name:g.name,saved:g.have,goal:g.want}))};
async function saveGoal(g,msg,back){goals=put(goals,g);linkGoals();draw();busy++;const{error}=await sb.from('goals').upsert(g);busy--;if(error){toast('That didn’t save. Please try again.');load();return false}if(msg)toast(msg,back);return true}
const goalKind=()=>{$('g-nums').hidden=$('g-kind').value==='jobs';$('g-want').required=$('g-kind').value!=='jobs'};
function openGoal(g,money){editing=g||{};$('g-h').textContent=g?'Change this goal':'Add a goal';for(const[f,v]of Object.entries({name:g?.name,kind:g?.kind||'n',who:who(g?.who),have:g?.have??0,want:g?.want||'',by:g?.by,notes:g?.notes}))$('g-'+f).value=v??'';$('g-del').hidden=!g;goalKind();pop('goald');if(money){$('g-have').focus();$('g-have').select()}}
$('g-kind').onchange=goalKind;$('g-cancel').onclick=()=>$('goald').close();
$('g-del').onclick=async()=>{const g=editing;$('goald').close();goals=goals.filter(x=>x.id!==g.id);linkGoals();draw();busy++;const{error}=await sb.from('goals').delete().eq('id',g.id);busy--;if(error){toast('That didn’t delete. Please try again.');return load()}toast('Deleted “'+g.name+'”',()=>saveGoal(g))};
$('gf').onsubmit=async e=>{e.preventDefault();const old=editing.id?editing:null,n={id:old?.id||crypto.randomUUID(),name:$('g-name').value.trim(),kind:$('g-kind').value,who:$('g-who').value,have:+$('g-have').value||0,want:+$('g-want').value||0,by:$('g-by').value||null,notes:$('g-notes').value.trim()};if(n.name&&await saveGoal(n,old?'Saved':'Added “'+n.name+'”',old?()=>saveGoal(old):null))$('goald').close()};
/* changing a child's details. editing holds the child; nth is which detail */
let nth=-1;
async function saveKid(c,msg,back){if(c.only_for)own=put(own,c);else kids=put(kids,c).sort(byAge);draw();busy++;const{error}=await sb.from('kids').upsert(c);busy--;if(error){toast('That didn’t save. Please try again.');load();return false}if(msg)toast(msg,back);return true}
function openKid(c){editing=c||{};$('k-h').textContent=c?'Change details':'Add a child';$('k-name').value=c?.name||'';$('k-also').value=c?.also||'';$('k-born').value=c?.born||'';$('k-born').max=today;$('k-del').hidden=!c||!!c.only_for;$('k-names').hidden=!!c?.only_for;pop('kidd')}
$('k-cancel').onclick=()=>$('kidd').close();
$('k-del').onclick=async()=>{const c=editing;$('kidd').close();kids=kids.filter(x=>x.id!==c.id);draw();busy++;const{error}=await sb.from('kids').delete().eq('id',c.id);busy--;if(error){toast('That didn’t delete. Please try again.');return load()}toast('Deleted “'+c.name+'”',()=>saveKid(c))};
$('kf').onsubmit=async e=>{e.preventDefault();const old=editing.id?[...kids,...own].find(c=>c.id===editing.id)||editing:null,n={id:old?.id||crypto.randomUUID(),only_for:old?.only_for||null,facts:old?.facts||[],name:$('k-name').value.trim(),also:$('k-also').value.trim(),born:$('k-born').value||null};if(!n.name||!await saveKid(n,old?'Saved':'Added '+n.name,old?()=>saveKid(old):null))return;$('kidd').close();if(!old)go('children/'+n.id)};
function openFact(n,f=child().facts[n]){editing=child();nth=n;$('f-h').textContent=n<0?f.k||'Add a detail':f.k;$('f-k').value=f.k;$('f-v').value=f.v;$('f-s').innerHTML=about_(editing).map(([s])=>`<option>${s}</option>`).join('');$('f-s').value=f.s;$('f-del').hidden=n<0;const gift=f.s===GIFTS;$('f-kl').hidden=$('f-sl').hidden=gift&&ABOUT_OWN[0][1].some(k=>same(k)===same(f.k));$('f-each').hidden=!gift;$('f-v').rows=gift?5:2;pop('factd');if(!touch)$(f.k?'f-v':'f-k').focus()}
/* work from the newest copy, and find the detail again by its name, in case the other phone changed something meanwhile */
const refact=f=>{const c=[...kids,...own].find(x=>x.id===editing.id)||editing,was=editing.facts[nth],at=was?c.facts.findIndex(x=>x.s===was.s&&x.k===was.k):-1,l=[...c.facts];if(at<0){if(f)l.push(f)}else l.splice(at,1,...(f?[f]:[]));return[{...c,facts:l},()=>saveKid(c)]};
$('f-cancel').onclick=()=>$('factd').close();$('f-del').onclick=()=>{const[c,back]=refact(null);$('factd').close();saveKid(c,'Deleted “'+editing.facts[nth].k+'”',back)};
$('ff').onsubmit=async e=>{e.preventDefault();const f={s:$('f-s').value,k:$('f-k').value.trim(),v:$('f-v').value.trim(),at:today};if(!f.k||!f.v)return;const[c,back]=refact(f);if(await saveKid(c,'Saved',back))$('factd').close()};
/* someone's birthday and present ideas. A child's are saved on the child, so they show on their page too. */
async function savePerson(p,msg,back){folks=put(folks,p);draw();busy++;const{error}=await sb.from('birthdays').upsert(p);busy--;if(error){toast(error.code==='42501'?'Your own entry is hidden from you, so presents stay a surprise.':'That didn’t save. Please try again.');load();return false}if(msg)toast(msg,back);return true}
async function dropPerson(p){folks=folks.filter(x=>x.id!==p.id);draw();busy++;const{error}=await sb.from('birthdays').delete().eq('id',p.id);busy--;if(error){toast('That didn’t delete. Please try again.');return load()}toast('Deleted “'+p.name+'”',()=>savePerson(p))}
function openPerson(p){editing=p||{};const b=p?.born?day(p.born):null;$('b-h').textContent=p?p.name:'Add someone';$('b-name').value=p?.name||'';$('b-who').hidden=$('b-hid').hidden=!!p?.kid;$('b-name').required=!p?.kid;$('b-day').value=b?b.getDate():'';$('b-month').value=b?b.getMonth()+1:'';$('b-year').value=b&&p.year?b.getFullYear():'';$('b-ideas').value=p?.ideas||'';$('b-bad').textContent='';$('b-del').hidden=!p||p.kid;pop('birthd')}
$('b-month').innerHTML='<option value="">Month</option>'+M.map((m,n)=>`<option value="${n+1}">${m}</option>`).join('');
$('b-cancel').onclick=()=>$('birthd').close();$('b-del').onclick=()=>{const p=folks.find(x=>x.id===editing.id);$('birthd').close();if(p)dropPerson(p)};
$('bf').onsubmit=async e=>{e.preventDefault();const p=editing,y=$('b-year').value,born=bornOn($('b-day').value,$('b-month').value,y),ideas=$('b-ideas').value.trim(),bad=t=>{$('b-bad').textContent=t};
 if(born===''||born===null&&y)return bad('Please choose a day and month that go together.');if(born>today)return bad('That date hasn’t happened yet.');
 if(p.kid){if(born&&!y)return bad('Please add the year, so their age is right.');const c=[...kids,...own].find(x=>x.id===p.id);if(!c)return $('birthd').close();const at=c.facts.findIndex(f=>isIdeas(c,f)),facts=c.facts.filter(f=>!isIdeas(c,f));if(ideas)facts.splice(at<0?facts.length:at,0,ideas===p.ideas.trim()&&at>=0?c.facts[at]:{...ideaFact(c),v:ideas,at:today});
  if(await saveKid({...c,born,facts},'Saved',()=>saveKid(c)))$('birthd').close();return}
 const old=folks.find(x=>x.id===p.id),n={id:old?.id||crypto.randomUUID(),name:$('b-name').value.trim(),born,year_known:!!y,ideas};if(!n.name)return;if(await savePerson(n,old?'Saved':'Added '+n.name,()=>old?savePerson(old):dropPerson(n)))$('birthd').close()};
/* other events: rows to save and ids to take out, in one go, so undo is the same thing backwards */
async function saveOcc(rows,gone,msg,back){dates=[...dates.filter(r=>!gone.includes(r.id)&&!rows.some(n=>n.id===r.id)),...rows];draw();busy++;let bad=rows.length&&(await sb.from('occasions').upsert(rows)).error;if(!bad&&gone.length)bad=(await sb.from('occasions').delete().in('id',gone)).error;busy--;if(bad){toast('That didn’t save. Please try again.');load();return false}if(msg)toast(msg,back);return true}
const undoOcc=ids=>{const was=dates.filter(r=>ids.includes(r.id)),fresh=ids.filter(id=>!was.some(r=>r.id===id));return()=>saveOcc(was,fresh)};
function openOcc(x){editing=x||{};const own_=!x||x.own;$('v-h').textContent=x?x.name:'Add an event';$('v-what').hidden=$('v-when').hidden=$('v-yl').hidden=!own_;$('v-name').required=own_;$('v-name').value=x?.name||'';$('v-date').value=x?.date||'';$('v-year').checked=!!x?.yearly;$('v-ideas').value=x?.ideas||'';$('v-secret').value=x?.secret||'';$('v-sl').hidden=!me;$('v-bad').textContent='';$('v-del').hidden=!x?.own;pop('occd')}
$('v-cancel').onclick=()=>$('occd').close();$('v-del').onclick=()=>{const x=editing,ids=[x.id,...(me?[mineId(x.id,me)]:[])],back=undoOcc(ids);$('occd').close();saveOcc([],ids,'Deleted “'+x.name+'”',back)};
$('vf').onsubmit=async e=>{e.preventDefault();const x=editing,own_=!x.id||x.own,id=x.id||crypto.randomUUID(),name=own_?$('v-name').value.trim():'',on_date=own_&&$('v-date').value||null,yearly=own_&&!!on_date&&$('v-year').checked,ideas=$('v-ideas').value.trim(),secret=$('v-secret').value.trim(),rows=[];if(own_&&!name)return;
 if(on_date&&!yearly&&on_date<today){$('v-bad').textContent='That day has gone. Change the date, or tick “Every year”.';return}
 /* only what changed is sent, so a screen that's behind can't put old ideas back */
 if(!x.id||ideas!==x.ideas||own_&&(name!==x.name||(on_date||'')!==x.date||yearly!==x.yearly))rows.push({id,name,on_date,yearly,ideas,only_for:null});if(me&&secret!==(x.secret||''))rows.push({id:mineId(id,me),name:'',on_date:null,yearly:false,ideas:secret,only_for:me});
 if(!rows.length)return $('occd').close();const back=undoOcc(rows.map(r=>r.id));if(await saveOcc(rows,[],x.id?'Saved':'Added “'+name+'”',back))$('occd').close()};
$('d-close').onclick=()=>$('dayd').close();$('dayd').onclose=()=>{shown=null};$('d-add').onclick=()=>openEd({title:'',kind:'job',date:shown});
$('e-job').onchange=$('e-big').onchange=$('e-important').onchange=$('e-only').onchange=kindOf;$('cancel').onclick=()=>$('dlg').close();
$('del').onclick=()=>{$('dlg').close();remove(editing)};
$('skip').onclick=()=>{const i=editing;$('dlg').close();save({...i,skips:[...(i.skips||[]),occ]},'Skipped '+nice(occ,today),()=>save(i))};
$('dlg').onclose=$('shd').onclose=()=>{fixing=-1};
$('ed').onsubmit=async e=>{e.preventDefault();const v=form();if(!v.title)return;if(fixing>=0){fixed(v);return $('dlg').close()}const old=editing.id?get(editing.id)||editing:null,n=old?{...old,...v}:{...v,id:crypto.randomUUID(),done:false};const jobs=old&&n.only&&!old.only?parts(n.id).filter(j=>!j.only):[],undo=async()=>{if(!old)return remove(n);if(await save(old))for(const j of jobs)await save(j)};for(const j of jobs)if(!await save({...j,only:n.only,who:n.only}))return;if(await save(n,n.only&&old&&!old.only?'Only you can see it now: '+n.title:old?(old.kind===n.kind?'Saved':n.kind==='job'?'Now a job: '+n.title:'Now an event: '+n.title):'Added “'+n.title+'”',undo))$('dlg').close()};
$('s-cancel').onclick=()=>$('shd').close();
$('s-del').onclick=async()=>{const s=editing;$('shd').close();if(await dropShop([s.id]))toast('Deleted “'+s.name+'”',()=>saveShop([s]))};
$('shf').onsubmit=async e=>{e.preventDefault();const old=editing,name=$('s-name').value.trim();if(!name)return;if(fixing>=0){fixed({name,amount:$('s-amount').value.trim(),shop:$('s-shop').value,chosen:drafts[fixing].chosen||$('s-shop').value!==drafts[fixing].shop,section:$('s-section').value,usual:$('s-usual').checked});return $('shd').close()}if(await saveShop([{...old,name,amount:$('s-amount').value.trim(),chosen:old.chosen||$('s-shop').value!==place(old),shop:$('s-shop').value,section:$('s-section').value,...($('s-usual').checked===isUsual(old,today)?{}:{usual:$('s-usual').checked,notUsual:!$('s-usual').checked})}],'Saved',()=>saveShop([old])))$('shd').close()};

/* meals: choosing a dinner */
let nightFor='',cook='',wants=[],reading=0,shots=[],sections=[];
async function keepMeal(k,m){meals=m?put(meals,m):meals.filter(x=>x.id!==k);draw();busy++;const{error}=m?await sb.from('meals').upsert(m):await sb.from('meals').delete().eq('id',k);busy--;if(error){toast('That didn’t save. Please try again.');load();return false}return true}
async function setNight(k,r,title=''){const was=dinner(k),m=r||title?{id:k,recipe:r?.id||null,title:r?.name||title}:null;if(!m&&!was)return true;if(!await keepMeal(k,m))return false;const tell=()=>toast(m?`${night(k)}: ${m.title}`:`${night(k)}: nothing planned`,()=>keepMeal(k,was));
 /* a recipe just picked for a day: ask what it needs while they're thinking about it */
 if(r?.ingredients.length&&was?.recipe!==r.id){$('nightd').close();$('cookd').close();openNeed([r],k,tell)}else tell();return true}
function openNight(k){nightFor=k;const m=dinner(k);$('m-h').textContent=k===today?'Dinner tonight':'Dinner '+nice(k,today);$('m-text').value=m&&!recipe(m.recipe)?m.title:'';$('m-none').hidden=!m;
 drawNight();pop('nightd')}
function drawNight(){const m=dinner(nightFor),v=$('m-text').value;$('m-list').innerHTML=search(byName(),m&&v===m.title?'':v).map(r=>`<div class="jr"><button class="name" data-a="serve" data-i="${E(r.id)}"><span class="t">${E(r.name)}</span>${m?.recipe===r.id?'<small>Chosen</small>':''}</button></div>`).join('')||`<p class="empty">${recipes.length?'No recipes match that. Tap Save to use it as it is.':'Recipes you add will be here to choose from.'}</p>`}
$('m-text').oninput=drawNight;
$('m-close').onclick=()=>$('nightd').close();$('m-none').onclick=async()=>{if(await setNight(nightFor))$('nightd').close()};
$('mf').onsubmit=async e=>{e.preventDefault();const v=$('m-text').value.trim();if(v&&await setNight(nightFor,recipes.find(r=>r.name.toLowerCase()===v.toLowerCase()),v))$('nightd').close()};
/* one recipe */
function openCook(r){if(!r)return;cook=r.id;$('o-h').textContent=r.name;$('o-serves').textContent=r.serves?'Serves '+r.serves:'';$('o-serves').hidden=!r.serves;$('o-ing').innerHTML=r.ingredients.map(i=>`<li>${E(i.name)}<b>${E(i.amount)}</b></li>`).join('')||'<li>None yet</li>';$('o-shop').hidden=!r.ingredients.length;
 const steps=r.method.split('\n').filter(Boolean);$('o-steps').hidden=!steps.length;$('o-how').innerHTML=steps.map(x=>`<li>${E(x)}</li>`).join('');
 const on=nights().find(k=>dinner(k)?.recipe===r.id);$('o-day').innerHTML='<option value="">Choose a day</option>'+nights().map(k=>{const n=dish(dinner(k));return`<option value="${k}">${night(k)}${n&&dinner(k).recipe!==r.id?' (instead of '+E(n)+')':''}</option>`}).join('');$('o-day').value=on||'';pop('cookd')}
$('o-day').onchange=async()=>{const k=$('o-day').value;if(k)await setNight(k,recipe(cook))};
$('o-close').onclick=()=>$('cookd').close();$('o-shop').onclick=()=>{$('cookd').close();openNeed([recipe(cook)].filter(Boolean))};$('o-edit').onclick=()=>{$('cookd').close();openRecipe(recipe(cook))};
/* adding or changing one. Screenshots are read by Claude and fill in the boxes; nothing is saved until Save, and the pictures aren't kept. */
const fill=r=>{sections=r.ingredients;$('r-name').value=r.name;$('r-serves').value=r.serves;$('r-ing').value=toLines(r.ingredients);$('r-how').value=r.method};
const readingNow=on=>{$('r-shots').disabled=$('r-save').disabled=on;$('r-shots').textContent=on?'Reading the recipe…':shots.length?'Add another screenshot':'Choose screenshots'};
function openRecipe(r){editing=r||null;reading++;shots=[];$('r-h').textContent=r?'Change this recipe':'Add a recipe';fill(r||{name:'',serves:'',ingredients:[],method:''});$('r-del').hidden=!r;$('r-shots').hidden=!!r;$('r-note').textContent=r?'':'Pick one or more, and the boxes fill themselves in. Or just type.';readingNow(false);pop('recd')}
/* Shrunk so they send quickly. A long scrolling screenshot is cut into pieces so the words stay big enough to read. */
async function shrink(file){const b=await createImageBitmap(file),tall=b.height>b.width*2.6,s=Math.min(1,tall?1100/b.width:2000/Math.max(b.width,b.height)),w=Math.round(b.width*s),h=Math.round(b.height*s),step=tall?1800:h,out=[];
 for(let y=0;y===0||y<h-120;y+=step){const c=document.createElement('canvas');c.width=w;c.height=Math.min(h-y,tall?step+120:h);const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,w,c.height);x.drawImage(b,0,y/s,b.width,c.height/s,0,0,w,c.height);out.push(c.toDataURL('image/jpeg',.85).split(',')[1])}b.close();return out}
const CANT={credit:'Claude’s credit has run out, so I can’t read pictures just now.',key:'Claude isn’t connected, so I can’t read pictures just now.',limit:'That’s a lot for one day, so I can’t read any more until tomorrow.'};
$('r-shots').onclick=()=>$('r-file').click();
$('r-file').onchange=async()=>{const files=[...$('r-file').files];$('r-file').value='';if(!files.length)return;const mine=++reading,had=shots,stop=t=>{if(mine!==reading)return;shots=had;readingNow(false);$('r-note').textContent=t};readingNow(true);$('r-note').textContent='This takes a few seconds.';
 let all;try{all=[...had];for(const f of files)all.push(...await shrink(f))}catch{return stop('I couldn’t open that picture. Please try another.')}
 if(all.length>8)return stop('That’s too many at once. Please choose just the ones with the ingredients and method.');
 let d,late;try{const r=await Promise.race([sb.functions.invoke('recipe',{body:{images:all}}),new Promise((_,no)=>{late=setTimeout(no,60000)})]);d=!r.error&&r.data}catch{}clearTimeout(late);if(mine!==reading)return;
 if(!d?.ok)return stop((CANT[d?.reason]||'I couldn’t read that just now.')+' Try again, or type it in.');
 const r=d.recipe;if(!r.name&&!r.ingredients.length)return stop(r.note||'I couldn’t find a recipe in that picture.');
 shots=all;readingNow(false);fill(r);$('r-note').textContent=(r.note?r.note+' ':'')+'Check it, then tap Save.'};
$('recd').onclose=()=>{reading++;shots=[]};$('r-cancel').onclick=()=>$('recd').close();
async function saveRecipe(r){recipes=put(recipes,r);draw();busy++;const{error}=await sb.from('recipes').upsert(r);busy--;if(error){toast('That didn’t save. Please try again.');load();return false}return true}
async function dropRecipe(r){recipes=recipes.filter(x=>x.id!==r.id);picked.delete(r.id);const on=meals.filter(m=>m.recipe===r.id);meals=meals.map(m=>m.recipe===r.id?{...m,recipe:null}:m);draw();busy++;const{error}=await sb.from('recipes').delete().eq('id',r.id);busy--;if(error){toast('That didn’t delete. Please try again.');return load()}
 toast('Deleted “'+r.name+'”',async()=>{if(await saveRecipe(r))for(const m of on)await keepMeal(m.id,m)})}
$('r-del').onclick=()=>{$('recd').close();dropRecipe(editing)};
$('rf').onsubmit=async e=>{e.preventDefault();const name=$('r-name').value.trim(),old=editing;if(!name||$('r-save').disabled)return;const n={id:old?.id||crypto.randomUUID(),name,serves:$('r-serves').value.trim(),ingredients:fromLines($('r-ing').value,sections),method:$('r-how').value.trim()};
 $('r-save').disabled=true;const ok=await saveRecipe(n);$('r-save').disabled=false;if(!ok)return;$('recd').close();toast(old?'Saved':'Added “'+name+'”',()=>old?saveRecipe(old):dropRecipe(n))};
/* what do you need? Nothing is ticked to begin with, so only what they choose goes on the list */
const onList=n=>shop.find(s=>s.needed&&same(s.name)===same(n));
let notNow=null;
function openNeed(l,k,later){if(!l.length)return;notNow=later||null;$('n-close').textContent=k?'Not now':'Cancel';wants=needs(l).map(w=>({...w,many:l.length>1}));$('n-for').textContent=k?`${l[0].name} is on for ${k===today?'tonight':nice(k,today)}. Tick what to add to the shopping list.`:'For '+l.map(r=>r.name).join(', ')+'. Tick what you’re out of.';drawNeed();pop('needd')}
function drawNeed(){const row=(w,n)=>{const have=onList(w.name),sub=[w.amount,w.many?w.from.join(' and '):'',have?'Already on the list'+(have.amount?' ('+have.amount+')':''):''].filter(Boolean).join(' · ');return`<div class="jr ${w.on?'on':''}"><button class="tick" data-a="want" data-d="${n}" aria-pressed="${!!w.on}" aria-label="Need ${E(w.name)}"><i></i></button><button class="name" data-a="want" data-d="${n}" tabindex="-1"><span class="t">${E(w.name)}</span>${sub?`<small>${E(sub)}</small>`:''}</button></div>`},f=wants.findIndex(w=>w.staple),n=wants.filter(w=>w.on).length;
 const at=document.activeElement?.dataset?.d;$('n-list').innerHTML=wants.map((w,i)=>(i===f?'<h3>Probably in the cupboard</h3>':'')+row(w,i)).join('');if(at)$('n-list').querySelector(`.tick[data-d="${at}"]`)?.focus({preventScroll:true});
 $('n-all').textContent=n===wants.length?'Untick all':'Tick all';$('n-save').textContent=n?`Add ${n} to the list`:'Add to the list';$('n-save').disabled=!n}
$('n-all').onclick=()=>{const on=wants.some(w=>!w.on);for(const w of wants)w.on=on;drawNeed()};$('n-close').onclick=()=>{$('needd').close();notNow?.()};
$('n-save').onclick=async()=>{const l=wants.filter(w=>w.on).map(w=>{const{buy,check,...t}=toBuy(w.name,addUp(onList(w.name)?.amount,w.amount),'',w);return{...t,sorted:true}});$('n-save').disabled=true;const a=await addShop(l);if(!a)return drawNeed();$('needd').close();picked.clear();draw();toast(l.length===1?`${l[0].name} is on the shopping list`:`${l.length} things are on the shopping list`,a.undo)};

/* the bar at the top */
const EVERY={1:'day',7:'week',14:'fortnight',m:'month',y:'year'};
const said=o=>[o.only?'Only you can see this':'',o.kind==='job'?'Job':o.big?'Something to look forward to':'Event',o.important?'In Coming up':'',o.date?nice(o.date,today)+(o.until?' to '+nice(o.until,today):'')+(o.rep?', then every '+EVERY[o.rep]:''):'no day yet',o.time?clock(o.time)+(o.end?' to '+clock(o.end):''):'',o.who||(o.kind==='job'?'nobody yet':''),o.first?'do first':'',o.kids?'about '+kids.filter(c=>o.kids.includes(c.id)).map(c=>c.name).join(' and '):''].filter(Boolean).join(' · ');
const heard=v=>page==='shopping'?shopping(v)||things(v):shopping(v);
const known=t=>({...t,...shopFor(t.name,shop)});
/* a plain list of things we know, like "milk and eggs", needs no thinking about */
const groceries=v=>{const l=heard(v);return l?.length&&l.every(t=>shop.some(s=>same(s.name)===same(t.name))||WHOLE.some(r=>r.test(t.name)))?l:null};
function hint(){if(sorting)return;const v=$('q').value.trim();$('q').placeholder=page==='shopping'?'Add to the shopping list':page==='children'&&child()&&!child().only_for?'Add something for '+child().name:'Add anything';if(!v){$('read').textContent=page==='children'&&child()?.only_for?'Anything typed here goes on the shared lists, where '+child().name+' can see it.':page==='shopping'?'Try “milk, eggs and 2 packs of nappies”':'Try “Swimming every Friday at 4pm” or “milk, eggs and bread”';return}
 const l=groceries(v);$('read').innerHTML=l?'Shopping: '+l.map(t=>`<b>${E(t.name)}</b> (${E(place(known(t)))})`).join(', '):'Tap Add and you can check it before it’s saved.'}
$('q').oninput=hint;
/* speaking instead of typing. The words land in the bar and go to the check screen; nothing is saved until Save is pressed. */
const Ear=self.SpeechRecognition||self.webkitSpeechRecognition,KEYS=touch?'tap the microphone on your keyboard and speak.':'please type it.';let ear=null;
const listening=on=>{$('mic').setAttribute('aria-pressed',on);$('mic').setAttribute('aria-label',on?'Stop listening':'Speak instead of typing');if(on){$('q').placeholder='Listening…';$('read').textContent='Listening… tap the microphone again to stop.'}else hint()};
function noEar(why){const r=ear;ear=null;listening(false);try{r?.abort()}catch{}$('q').focus();$('read').textContent=why+' '+KEYS[0].toUpperCase()+KEYS.slice(1)}
/* Some iPhones start listening and then never answer. When that happens, go straight to the keyboard's own microphone next time, and try again in a fortnight. */
const deaf=on=>{try{if(on===undefined)return+localStorage.getItem('ourweek-deaf')>Date.now();on?localStorage.setItem('ourweek-deaf',Date.now()+12096e5):localStorage.removeItem('ourweek-deaf')}catch{return false}};
const useKeys=()=>{$('q').focus();$('read').textContent='Tap the microphone on your keyboard and speak. Then tap Add.'};
$('mic').onclick=()=>{if(ear){const r=ear;try{r.stop()}catch{}setTimeout(()=>{if(ear===r)r.dead()},2500);return}if(touch&&deaf())return useKeys();if(!Ear)return noEar('Voice doesn’t work in this browser.');
 const r=ear=new Ear(),before=$('q').value.trim();let got=false;r.lang='en-AU';r.interimResults=true;$('q').blur();listening(true);
 let up=false;r.onstart=()=>{up=true};r.dead=()=>{clearTimeout(wait);clearTimeout(early);if(got){ear=null;listening(false);$('add').requestSubmit();return}deaf(touch);noEar('Voice isn’t working on this device.')};
 const early=setTimeout(()=>{if(ear===r&&!up&&!got)r.dead()},3500),wait=setTimeout(()=>{if(ear===r&&!got)r.dead()},9000);
 r.onresult=e=>{if(ear!==r)return;got=true;deaf(false);const t=spoken([...e.results].map(x=>x[0].transcript).join(' '));if(t){$('q').value=before?before+' '+t:t;hint()}};
 r.onerror=e=>{clearTimeout(wait);clearTimeout(early);if(ear!==r||e.error==='aborted')return;noEar(e.error==='no-speech'?'I couldn’t hear anything.':e.error==='not-allowed'||e.error==='service-not-allowed'?'This device isn’t letting the app listen.':'Voice isn’t working just now.')};
 r.onend=()=>{clearTimeout(wait);clearTimeout(early);if(ear===r){ear=null;listening(false);if(got)$('add').requestSubmit();else $('read').textContent='I didn’t catch that. Tap the microphone to try again.'}};
 try{r.start()}catch{clearTimeout(wait);clearTimeout(early);noEar('Voice isn’t working just now.')}};
/* Claude works out what was meant, then the person checks it. If Claude can't be reached, the simple rules in words.js have a go. */
const WHY={credit:'Claude’s credit has run out, so I’ve had a simpler go at this.',key:'Claude isn’t connected, so I’ve had a simpler go at this.',limit:'That’s a lot for one day, so I’ve had a simpler go at this.'};
/* the shop they named, then where we've bought it before, then where Claude thinks, then the rules */
const toBuy=(name,amount,check='',said={})=>{const had=shop.some(s=>s.shop&&same(s.name)===same(name));return{buy:true,name,amount,check,...(said.named?{chosen:true}:{}),...(said.shop&&(said.named||!had)?{shop:said.shop,section:said.section||''}:shopFor(name,shop))}};
const roughly=v=>{const l=heard(v);return l?.length?l.map(t=>toBuy(t.name,t.amount)):[read(v,today)]};
async function meaning(v){let r;try{r=await Promise.race([sb.functions.invoke('reader',{body:{text:v,today,page,shops:true}}),new Promise((_,no)=>setTimeout(no,14000))])}catch{}
 const d=r&&!r.error&&r.data;if(d?.ok)return{note:d.reply||'',list:d.items.map(({type,...i})=>type==='shopping'?toBuy(i.title,i.amount,i.check,i):{...i,kind:type})};
 return{note:(WHY[d?.reason]||'I couldn’t reach Claude, so I’ve had a simpler go at this.')+' Please check it.',list:roughly(v)}}
let drafts=[],fixing=-1,sorting=false,words='';
const thinking=on=>{sorting=on;$('go').disabled=on;$('go').textContent=on?'Sorting…':'Add';$('mic').disabled=on;if(on)$('read').textContent='Working out what you mean…';else hint()};
$('add').onsubmit=async e=>{e.preventDefault();const v=$('q').value.trim();if(!v||sorting)return;const l=groceries(v);
 if(l){const a=await addShop(l);if(a){$('q').value='';hint();toast('On the shopping list: '+a.names,a.undo)}return}
 $('q').blur();thinking(true);const m=await meaning(v);if(!live)return;thinking(false);if($('q').value.trim()!==v)return; /* they've changed it since */
 if(!m.list.length){$('read').textContent=m.note||'I couldn’t make anything of that. Try saying it another way.';return}
 words=v;const c=page==='children'&&!child()?.only_for&&child();drafts=m.list.map(d=>({...d,...(c&&!d.buy&&!named(d.title,kids).length?{kids:[c.id]}:{}),id:crypto.randomUUID()}));$('c-note').textContent=m.note;drawDrafts();pop('chk')};
const already=d=>{const i=!d.buy&&twin(d,items);return i?`Already on the ${i.kind==='job'?'jobs list':'calendar'}: “${i.title}”${i.rep?', every '+(['7','14'].includes(i.rep)?(i.rep==='14'?'second ':'')+D[day(i.date).getDay()]:EVERY[i.rep]):i.date?', '+nice(i.date,today):''}. Tap × to leave this one out.`:''};
function drawDrafts(){$('c-list').innerHTML=drafts.map((d,n)=>`<div class="jr"><button class="name" data-a="fix" data-d="${n}"><span class="t">${E(d.buy?d.name:d.title)}</span><small>${E(d.buy?['Shopping',d.amount].filter(Boolean).join(' · '):said({...d,who:d.kind==='job'?' ':d.who}).replace(' ·  ',''))}</small>${d.notes?`<small>${E(d.notes)}</small>`:''}${[d.check,already(d)].filter(Boolean).map(x=>`<small class="ck2">${E(x)}</small>`).join('')}</button>${d.kind==='job'&&!d.only?`<button class="who ${who(d.who)||'none'}" data-a="dwho" data-d="${n}" aria-label="${E(d.title)}: ${who(d.who)||'nobody yet'}. Change who">${who(d.who)||'Who?'}</button>`:''}${d.buy?`<select class="at" data-shop="${n}" aria-label="Shop for ${E(d.name)}">${[...new Set([...SHOPS,place(d)])].map(x=>`<option${x===place(d)?' selected':''}>${E(x)}</option>`).join('')}</select>`:''}<button class="x" data-a="drop" data-d="${n}" aria-label="Leave out: ${E(d.buy?d.name:d.title)}">×</button></div>`).join('');$('c-save').textContent=drafts.length>1?`Save all ${drafts.length}`:'Save'}
function fix(n){const d=drafts[n];if(d.buy)openThing({...d,id:''});else{openEd({...d,id:''});$('dh').textContent='Change this'}fixing=n}
function fixed(v){drafts[fixing]={...drafts[fixing],...v,check:''};drawDrafts()}
$('c-list').onchange=e=>{const n=e.target.dataset.shop;if(n!==undefined){Object.assign(drafts[n],{shop:e.target.value,chosen:true})}};
$('c-back').onclick=()=>$('chk').close();
$('c-save').onclick=async()=>{const b=$('c-save');if(b.disabled)return;b.disabled=true;const bad=()=>{b.disabled=false;$('c-note').textContent='That didn’t save. Please try again.';drawDrafts()},names=drafts.map(d=>d.buy?d.name:d.title),undo=[];
 const buys=drafts.filter(d=>d.buy),news=drafts.filter(d=>!d.buy).map(({check,...d})=>({...d,said:words,done:false}));
 if(news.length){busy++;const{error}=await sb.from('items').upsert(news.map(toRow));busy--;if(error)return bad();for(const n of news)items=put(items,n);if(news.some(n=>n.kind==='event'))soon(2500);
  undo.push(async()=>{const ids=news.map(n=>n.id);items=items.filter(i=>!ids.includes(i.id));draw();busy++;const{error}=await sb.from('items').delete().in('id',ids);busy--;if(error){toast('That didn’t delete. Please try again.');load()}})}
 if(buys.length){const a=await addShop(buys.map(({buy,check,id,...t})=>({...t,sorted:true})));if(!a)return bad();undo.push(a.undo)}
 b.disabled=false;drafts=[];$('chk').close();$('q').value='';hint();draw();toast('Added: '+names.join(', '),async()=>{for(const u of undo)await u()})};
const shift=n=>{if(!n)start=today;else if(mode==='month'){const d=day(start.slice(0,8)+'01');d.setMonth(d.getMonth()+n);start=key(d)}else start=plus(start,7*n);draw()};
setInterval(()=>{const n=key(new Date());if(n!==today){if(start===today)start=n;today=n;if(live){draw();hint()}}},30000);

/* signing in and out */
let channel;
function show(on){$('login').hidden=on;$('app').hidden=!on}
function open(){if(live)return;live=true;route(location.hash.slice(1));show(true);hint();draw();load();
 channel=sb.channel('week');for(const table of['items','shopping','goals','kids','recipes','meals','birthdays','occasions','receipts'])channel.on('postgres_changes',{event:'*',schema:'public',table},()=>soon());channel.subscribe(st=>{if(st==='SUBSCRIBED')soon()})}
function shut(){live=false;clearTimeout(again);clearTimeout(wait);paid={};places=[];recs=[];rc=null;atBuy={span:91,find:'',type:'',item:''};if(channel)sb.removeChannel(channel);items=[];shop=[];goals=[];recipes=[];meals=[];picked.clear();find='';kids=[];folks=[];own=[];dates=[];me='';plan='';copy=null;fin=null;ready=false;problem='';for(const d of document.querySelectorAll('dialog[open]'))d.close();$('main').innerHTML='';try{ear?.abort()}catch{}ear=null;show(false)}
sb.auth.onAuthStateChange((e,session)=>setTimeout(()=>session?open():shut(),0));
$('in').onsubmit=async e=>{e.preventDefault();$('bad').textContent='';const{error}=await sb.auth.signInWithPassword({email:$('mail').value.trim(),password:$('pass').value});$('pass').value='';if(error)$('bad').textContent=error.code==='invalid_credentials'||error.status===400?'That email and password don’t match.':'Couldn’t sign in just now. Please try again.'};
$('out').onclick=()=>sb.auth.signOut({scope:'local'});
for(const[box,field]of[['see','pass'],['w-see','w-new']])$(box).onchange=()=>{$(field).type=$(box).checked?'text':'password'};
$('newpass').onclick=async()=>{$('w-new').value='';$('w-bad').textContent='';$('w-see').checked=false;$('w-new').type='password';const{data}=await sb.auth.getSession();$('w-who').textContent='For '+(data.session?.user.email||'this sign-in')+'. At least 8 characters.';pop('passd')};
$('w-cancel').onclick=()=>$('passd').close();
$('wf').onsubmit=async e=>{e.preventDefault();$('w-save').disabled=true;let error;try{({error}=await sb.auth.updateUser({password:$('w-new').value}))}catch(x){error=x}$('w-save').disabled=false;
 if(error)return $('w-bad').textContent={same_password:'That’s already your password, so you can sign in with it.',weak_password:'That one’s too easy to guess. Try something longer.',reauthentication_needed:'Please sign out, sign in again, then change it.'}[error.code]||'That didn’t save. Please try again.';
 $('w-new').value='';$('passd').close();toast('Password changed. Use the new one on your other devices.')};
/* Siri: each person makes their own key here, so it never has to be typed or sent to anyone */
$('a-rec').onclick=()=>{const{p}=moving;$('payd').close();openRec(p.rec,p.rec?null:p)};
$('a-close').onclick=()=>$('payd').close();
$('af').oninput=e=>{if(e.target.id==='a-unit'&&!$('a-n').value)$('a-n').value=e.target.value==='month'?3:4;payHint()};
$('af').onsubmit=async e=>{e.preventDefault();const{p,k}=moving,to=goTo()||p.cat,o=p.amount>0?overNow():null,b=$('a-save'),say=t=>$('a-bad').textContent=t;if(b.disabled)return;if(!okOver(o))return;
 const rule=to!==p.cat&&$('a-rule').checked?$('a-words').value.replace(/\s+/g,' ').trim():'';if(to!==p.cat&&$('a-rule').checked&&rule.length<3)return say('Type a few letters of the shop’s name for the rule.');
 if(to===p.cat&&sameOver(o,p.over))return $('payd').close();b.disabled=true;say('Saving…');const r=await changePay(p,k,to,o,rule);b.disabled=false;if(r.bad){if(r.p)moving={p:r.p,k};return say(r.bad)}
 toast(r.said+' The totals will catch up shortly.',()=>undoPay(p,k,to,o,r.rule?.is==='made'));
 if(RULE[r.rule?.is]){say(RULE[r.rule.is](r.rule));$('a-all').hidden=b.hidden=true;$('a-close').textContent='Close'}else $('payd').close()};
$('siri').onclick=()=>{$('y-got').hidden=true;$('y-key').textContent=$('y-bad').textContent='';$('y-url').textContent=CONFIG.url+'/functions/v1/siri';pop('sirid')};
$('y-close').onclick=()=>$('sirid').close();$('sirid').addEventListener('close',()=>{$('y-key').textContent=''});
$('y-make').onclick=async()=>{$('y-make').disabled=true;let r;try{r=await sb.rpc('siri_key')}catch{}$('y-make').disabled=false;if(!r?.data||r.error)return $('y-bad').textContent='That didn’t work. Please try again.';$('y-bad').textContent='';$('y-key').textContent=r.data;$('y-got').hidden=false};
$('sirid').addEventListener('click',async e=>{const b=e.target.closest('[data-copy]');if(!b)return;const was=b.textContent;try{await navigator.clipboard.writeText($(b.dataset.copy).textContent);b.textContent='Copied'}catch{b.textContent='Press and hold it to copy'}setTimeout(()=>{b.textContent=was},2500)});
/* phones pause pages in the background, so catch up on return */
for(const[t,ev]of[[document,'visibilitychange'],[window,'online'],[window,'pageshow']])t.addEventListener(ev,()=>{if(live&&!document.hidden)soon()});
setInterval(()=>{if(live&&!document.hidden)soon()},300000);

/* suggestions for the app */
const STAGE={new:'New',doing:'Being worked on',done:'Done',no:'Not doing'};
async function ideas(){const{data,error}=await sb.from('ideas').select('id,idea,status').order('created_at',{ascending:false}).limit(30);$('i-list').innerHTML=error?'<li>Couldn’t load earlier suggestions.</li>':data.map(x=>`<li>${E(x.idea)}<small>${STAGE[x.status]||''}</small></li>`).join('')}
$('suggest').onclick=()=>{pop('idea');ideas()};$('i-close').onclick=()=>$('idea').close();
$('idf').onsubmit=async e=>{e.preventDefault();const idea=$('i-text').value.trim();if(!idea)return;const{error}=await sb.from('ideas').insert({idea});if(error)return toast('That didn’t send. Please try again.');$('i-text').value='';$('idea').close();toast('Thanks, that’s on the list.')};
}
