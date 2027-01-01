/* The money page. Everything on it is worked out from one summary:
   {asof, days:{from,v:[balance each day],pay:[days pay came in]}, sofar:{jan:[this year,last,the one before],jul:[the same]}, cash:[{k,v}], out:[{name,group,m:[24 months],p}], in:{m:[24],p}, bills:[{name,date,amount}], goals:[{name,saved,goal}], track:[{name,group,unit,n,start,end,spent,then,set,carry,budget}], months:['2025-01',...]}
   m is January last year to this month; p is last year's figure for this month up to today's date, so part-months compare fairly.
   track is each category over its own budget period; no budget in it means none is set. */
const $$=n=>(n<0?'-':'')+'$'+Math.abs(Math.round(n)).toLocaleString('en-AU'),sum=a=>a.reduce((x,y)=>x+y,0);
function yearOf(M,fin){const now=M.months.length-1,mo=Number(M.months[now].slice(5))-1,back=fin?(mo+6)%12:mo,s=now-back;
 const upto=x=>({now:sum(x.m.slice(s,now+1)),then:sum(x.m.slice(s-12,now-12))+x.p});
 const cats=M.out.map(c=>({...c,...upto(c)})).map(c=>({...c,d:c.now-c.then}));
 return{s,now,cats,out:{now:sum(cats.map(c=>c.now)),then:sum(cats.map(c=>c.then))},in:upto(M.in)}}
const list=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' and '+a.at(-1);
/* Each category's budget: over it, ahead of its share up to today, a little ahead (within a tenth of the budget, so one big shop early on isn't a warning), or fine */
const gone=(c,asof)=>(Math.round((day(asof)-day(c.start))/864e5)+1)/(Math.round((day(c.end)-day(c.start))/864e5)+1);
const going=(c,asof)=>c.budget===undefined?'':c.spent>c.budget?'over':c.spent>c.budget*(gone(c,asof)+.1)?'ahead':Math.round(c.spent)>Math.round(c.budget*gone(c,asof))?'near':'fine';
const AREAS=[['Discretionary',['Discretionary']],['Non-discretionary',['Essentials','Fixed']]];
function moneySum(M,fin){const y=yearOf(M,fin),n=M.months.length-1,cash=M.cash.at(-1).v,track=M.track||[],plans=track.filter(c=>c.budget!==undefined);
 return{...y,track,plans,watch:plans.filter(c=>/over|ahead/.test(going(c,M.asof))),month:sum(M.out.map(c=>c.m[n])),usual:sum(M.out.map(c=>c.p)),cash,cashD:cash-M.cash.at(-2).v,cashY:cash-M.cash[0].v,left:y.in.now-y.out.now}}
const low=n=>/^[A-Z]{2}/.test(n)?n:n[0].toLowerCase()+n.slice(1);
const lessMore=d=>`<b>${$$(Math.abs(d))} ${d<0?'less':'more'}</b>`,upDown=d=>`<b>${d<0?'Down':'Up'} ${$$(Math.abs(d))}</b>`;
const bar=(v,max,cls)=>`<i class="${cls}" style="width:${(v>0?Math.max(1,Math.min(100,v/max*100)):0).toFixed(1)}%"></i>`;
const lastEnd=M=>{const d=day(M.months.at(-1)+'-01');d.setDate(0);return d.getDate()+' '+M_[d.getMonth()]},M_=['January','February','March','April','May','June','July','August','September','October','November','December'];

function moneyTile(M,hidden,fin){if(hidden)return'<p class="empty">Amounts are hidden on this screen.</p>';const s=moneySum(M,fin);
 return`<dl class="glance"><div><dt>In the bank</dt><dd class="num">${$$(s.cash)}</dd><dd>${upDown(s.cashD)} since ${lastEnd(M)}</dd></div>${s.plans.length?`<div><dt>Budgets</dt><dd class="num">${s.watch.length?s.watch.length+' running ahead':'On track'}</dd><dd>${s.watch.length?E_(names(s.watch)):s.plans.length===1?'The only one':'All '+s.plans.length+' of them'}</dd></div>`:''}</dl>`}

/* spending against budget and last year, each category over the period its budget is set to */
const names=a=>{const n=a.map((c,i)=>i?low(c.name):c.name);return list(n.length>3?[...n.slice(0,2),n.length-2+' more']:n)};
function period(c){const a=day(c.start),b=day(c.end),d=b.getDate()+' '+M_[b.getMonth()],wk=c.unit==='week',plain=a.getDate()===1&&(c.n===1||c.n===12&&!a.getMonth());
 return(wk?c.n===1?'This week':`These ${c.n} weeks`:c.n===1?'This month':c.n===12?'This year':`These ${c.n} months`)+(wk&&c.n===1?', '+[a,b].map(d=>d.toLocaleDateString('en-AU',{weekday:'long'})).join(' to '):plain?'':', to '+d)}
const versus=c=>c.then===null?'No last year to compare':Math.abs(c.spent-c.then)<1?'Same as last year by now':`${$$(Math.abs(c.spent-c.then))} ${c.spent<c.then?'less':'more'} than last year by now`;
/* the budget's share up to today: a third of the way through the month, a third of the budget */
const byNow=(c,asof)=>Math.max(c.budget,0)*gone(c,asof);
const FLAG={fine:'On track',near:'A little ahead',ahead:'Running ahead',over:'Over budget'};
/* part of a payment shared over several weeks that's still to be counted */
const later=c=>{if(!c.later)return'';const d=day(c.until);return`<small>${$$(c.later)} more to count, shared out to ${d.getDate()} ${M_[d.getMonth()]}</small>`};
/* the payments behind a category, once it's been tapped. open is what app.js has fetched: by category, {list} or {bad}, or neither while it's on its way */
const keyOf=c=>c.group+'|'+c.name,exact=n=>(n<0?'-':'')+'$'+Math.abs(n).toLocaleString('en-AU',{minimumFractionDigits:2,maximumFractionDigits:2});
const onDay=k=>{const d=day(k);return d.toLocaleDateString('en-AU',{weekday:'short'})+' '+d.getDate()+' '+M_[d.getMonth()]};
const many=o=>`${o.n} ${o.unit}${o.n===1?'':'s'}`;
/* the days a shared payment counts over, the same as payment_share() in the database: whole weeks from a Monday, or whole months from the 1st */
function shareDays(paid,{n,unit}){const a=day(paid);if(unit==='week')a.setDate(a.getDate()-(a.getDay()+6)%7);else a.setDate(1);const b=new Date(a);unit==='week'?b.setDate(b.getDate()+7*n):b.setMonth(b.getMonth()+n);b.setDate(b.getDate()-1);return[key(a),key(b)]}
/* the part of a payment's name worth making a rule from: no receipt numbers, branch numbers or dates */
const ruleWords=s=>{const t=s.replace(/\s+/g,' ').trim(),w=t.replace(/\s-\s.*$/,'').replace(/\s*\S*\d{3,}.*$/,'').replace(/\d+$/,'').trim();return(w.length>2?w:t).slice(0,80)};
function payRows(c,o){const k=E_(keyOf(c));return o.bad?`<p class="empty">Couldn’t get the payments. <button class="more" data-a="again" data-d="${k}">Try again</button></p>`:!o.list?'<p class="empty">Getting the payments…</p>':!o.list.length?'<p class="empty">No payments yet.</p>':
 `<p class="sub">Tap a payment to move it, share it over several weeks or add its receipt.</p><ul class="lines">${o.list.map(p=>`<li><button data-a="pay" data-i="${E_(p.id)}" data-d="${k}"><span>${E_(p.payee)}<small>${onDay(p.date)}${p.counted===undefined?'':`. Shared over ${p.over?many(p.over):'several weeks'}, ${exact(p.counted)} counted so far`}${p.rec?'. Receipt added':''}</small></span><b>${p.amount<0?exact(-p.amount)+' back':exact(p.amount)}</b></button></li>`).join('')}</ul>`}
const tapRow=(c,o,inside)=>`<li><button class="bt" data-a="pays" data-d="${E_(keyOf(c))}" aria-expanded="${!!o}">${inside}</button>${o?`<div class="pays">${payRows(c,o)}</div>`:''}</li>`;
function budgetRow(c,M,o){const g=going(c,M.asof),room=Math.max(c.budget,0);
 return tapRow(c,o,`<span><b>${E_(c.name)}</b><span>${$$(c.spent)} of ${$$(room)}</span></span><span class="tr">${bar(c.spent,room||1,/over|ahead/.test(g)?'b-more':'b-less')}<u style="left:${(gone(c,M.asof)*100).toFixed(1)}%"></u></span><small><b class="flag ${g}">${FLAG[g]}</b><span>Budget to today: ${$$(byNow(c,M.asof))}</span></small><small><span>${g==='over'?$$(c.spent-c.budget)+' over':$$(c.budget-c.spent)+' left'}</span><span>${versus(c)}</span></small>${c.carry?`<small>${c.carry>0?$$(c.carry)+' of this was carried over':$$(-c.carry)+' taken off for going over before'}</small>`:''}${later(c)}`)}
/* no budget: this year's bar above last year's */
function plainRow(c,o){const top=Math.max(c.spent,c.then||0,1);
 return tapRow(c,o,`<span><b>${E_(c.name)}</b><span>${$$(c.spent)}</span></span><span class="pr">${bar(c.spent,top,'b-less')}${bar(c.then||0,top,'b-was')}</span><small><span>Last year by now: ${$$(c.then)}</span><span>${Math.abs(c.spent-c.then)<1?'Same':$$(Math.abs(c.spent-c.then))+(c.spent<c.then?' less':' more')}</span></small>${later(c)}`)}
function area([name,groups],s,M,open){const all=s.track.filter(c=>groups.includes(c.group)),on=all.filter(c=>c.budget!==undefined).sort((a,b)=>b.set-a.set),off=all.filter(c=>c.budget===undefined).sort((a,b)=>b.spent-a.spent||(b.then||0)-(a.then||0)),by=new Map();
 for(const c of[...on].sort((a,b)=>(a.unit==='month')-(b.unit==='month')||a.n-b.n||(a.end<b.end?-1:a.end>b.end?1:0))){const p=period(c);by.has(p)?by.get(p).push(c):by.set(p,[c])}
 return`<section aria-label="${name}"><h3>${name}</h3>${on.length?'':'<p class="sub">No budgets set here in PocketSmith yet.</p>'}${[...by].map(([p,cs])=>`<h4>${p}</h4><ul class="bts">${cs.map(c=>budgetRow(c,M,open[keyOf(c)])).join('')}</ul>`).join('')}${off.length?`<h4>No budget set, this month</h4><div class="lg"><span class="k1">This year</span><span class="k2">Last year</span></div><ul class="bts">${off.map(c=>plainRow(c,open[keyOf(c)])).join('')}</ul>`:''}</section>`}

/* each month's high point: the most in the bank on a day pay came in. Without that rule, pay from late in a month would make the next month's high its 1st. */
const dayOf=(k,n)=>day(plus(k,n));
function highs(D){const by=new Map();for(const i of D?.pay||[]){const d=dayOf(D.from,i),m=key(d).slice(0,7),h=by.get(m);if(!h||D.v[i]>h.v)by.set(m,{i,m,d,v:D.v[i],name:M_[d.getMonth()]})}
 const a=[...by.values()].sort((x,y)=>x.i-y.i);return a.map((h,n)=>({...h,was:a[n-1]||null}))}
const against=h=>!h.was?'':Math.abs(h.v-h.was.v)<1?`the same as ${h.was.name}’s`:`${$$(Math.abs(h.v-h.was.v))} ${h.v<h.was.v?'lower':'higher'} than ${h.was.name}’s`;
function bank(M,s){const a=highs(M.days),h=a.at(-1);return`<section class="bank" aria-label="In the bank"><h3>In the bank</h3><p class="big num">${$$(s.cash)}</p><p class="sub">${upDown(s.cashD)} since ${lastEnd(M)}, ${s.cashY<0?'down':'up'} ${$$(Math.abs(s.cashY))} on a year ago</p>
 ${h?`<p class="high">The last high point was <b>${$$(h.v)}</b> on ${h.d.getDate()} ${h.name}${h.was?', '+against(h):''}.</p>`:''}<div class="plot" data-plot="cash"></div>${h?`<p class="sub">Each dot is the most you had that month on a day pay came in.</p><details><summary>See every high point</summary><ul class="lines">${[...a].reverse().map(h=>`<li><span>${h.d.getDate()} ${h.name}${h.was?`<small>${against(h).replace(/^t/,'T')}</small>`:''}</span><b>${$$(h.v)}</b></li>`).join('')}</ul></details>`:''}</section>`}
/* all spending this year so far, beside the same dates in the two years before */
function spentSoFar(M,s,fin){const[now,...back]=M.sofar?M.sofar[fin?'jul':'jan']:[s.out.now,s.out.then,null],old=[['last year',back[0]],['the year before',back[1]]].filter(([,v])=>v!==null&&v!==undefined),top=Math.max(now,...old.map(o=>o[1]),1),row=(t,v,c)=>`<li><span><b>${t}</b><span>${$$(v)}</span></span>${bar(v,top,c)}</li>`;
 return`<section class="sofar" aria-label="Spent so far"><p class="say">${$$(now)} spent since 1 ${fin?'July':'January'}</p><p class="why">${old.length?'By the same date, that’s '+list(old.map(([t,v])=>Math.abs(now-v)<1?'the same as '+t:`${lessMore(now-v)} than ${t}`))+'.':'No earlier year to compare yet.'}</p>${old.length?`<ul>${row('This year',now,'b-less')}${old.map(([t,v])=>row(t[0].toUpperCase()+t.slice(1)+' by now',v,'b-was')).join('')}</ul>`:''}</section>`}

function moneyPage(M,hidden,fin,open={},extra=''){if(hidden)return'<div class="body"><p class="empty">Amounts are hidden on this screen. Tap Show amounts to see them.</p></div>';
 const s=moneySum(M,fin),mo=M_[Number(M.months.at(-1).slice(5))-1],since=fin?'July':'January',n=s.watch.length,fig=(a,b,c)=>`<div><dt>${a}</dt><dd class="num">${b}</dd><dd>${c}</dd></div>`;
 return`<div class="body money">${bank(M,s)}${spentSoFar(M,s,fin)}${s.plans.length?`<p class="say">${n?`${n} of your ${s.plans.length} budgets ${n===1?'is':'are'} running ahead.`:'Your budgets are all on track.'}</p>${n?`<p class="why">${E_(names(s.watch))}.</p>`:''}`:''}
 <dl class="figs">${fig(mo+' so far',$$(s.month),`${lessMore(s.month-s.usual)} than by this day last year`)}${fig('Left over since '+since,$$(s.left),`${$$(s.in.now)} came in`)}</dl>
 ${M.track?`<p class="sub spn">The line on each bar marks where you’d expect to be by today. Last year is the average for the same stretch: a usual week, month or year, up to this point. Tap a category to see its payments.</p><div class="two first">${AREAS.map(a=>area(a,s,M,open)).join('')}</div>`:'<p class="empty">Budgets will show after the next update from PocketSmith.</p>'}
 ${extra}<div class="two"><section><h3>Spending, month by month</h3><div class="lg"><span class="k1">This year</span><span class="k2">Last year</span></div><div class="plot" data-plot="year"></div></section>
 <section><h3>Bills coming up</h3><p class="sub">Worked out from what you’ve paid before</p><ul class="lines">${M.bills.map(b=>`<li><span>${E_(b.name)}<small>${nice(b.date,today_())}</small></span><b>${$$(b.amount)}</b></li>`).join('')||'<li>None in the next month</li>'}</ul><p class="sub">${$$(sum(M.bills.map(b=>b.amount)))} in all, leaving about ${$$(s.cash-sum(M.bills.map(b=>b.amount)))}</p></section>
 <section><h3>Putting money aside</h3>${(M.goals?.length?'':'<p class="empty">Add a goal and choose “Money saved” to see it here.</p>')+(M.goals||[]).map(g=>`<div class="goal"><span><b>${E_(g.name)}</b><span>${$$(g.saved)} of ${$$(g.goal)}</span></span><span class="tr">${bar(g.saved,g.goal,'b-less')}</span></div>`).join('')}</section></div>
 <p class="sub">${M.problem?E_(M.problem):M.updated?'From PocketSmith, '+new Date(M.updated).toLocaleString('en-AU',{weekday:'long',hour:'numeric',minute:'2-digit'}):''}</p></div>`}
const E_=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'),today_=()=>key(new Date());

/* the balance day by day, with each month's high point marked. The scale needn't start at nothing: it's the ups and downs that matter here. */
function dayPlot(el,W,D){const H=W<560?250:300,L=44,R=14,T=26,B=26,v=D.v,N=v.length,a=highs(D),lo=Math.min(...v),hi=Math.max(...v),step=[500,1e3,2e3,5e3,1e4,2e4,5e4,1e5].find(k=>(hi-lo)/k<=5)||2e5,min=Math.floor(lo/step)*step,max=Math.max(min+step,Math.ceil(hi/step)*step);
 const px=i=>L+(W-L-R)*i/(N-1||1),py=x=>T+(H-T-B)*(1-(x-min)/(max-min)),k1=n=>`${n<0?'-':''}$${n?(Math.abs(n)/1e3).toFixed(Math.abs(n)%1e3?1:0)+'k':0}`;
 let g='';for(let y=min;y<=max;y+=step)g+=`<line class="gr" x1="${L}" x2="${W-R}" y1="${py(y)}" y2="${py(y)}"/><text x="${L-8}" y="${py(y)+4}" text-anchor="end">${k1(y)}</text>`;
 const firsts=v.map((_,i)=>dayOf(D.from,i)).map((d,i)=>({d,i})).filter(x=>x.d.getDate()===1),gap=(W-L-R)/Math.max(1,firsts.length-1),every=Math.ceil(36/gap);firsts.forEach(({d,i},n)=>{if(n%every===0)g+=`<text x="${px(i)}" y="${H-6}" text-anchor="middle">${M_[d.getMonth()].slice(0,3)}</text>`});
 g+=`<path class="ln thin" d="${v.map((x,i)=>(i?'L':'M')+px(i).toFixed(1)+' '+py(x).toFixed(1)).join('')}"/>`;
 if(a.length>1)g+=`<path class="tops" d="${a.map((h,n)=>(n?'L':'M')+px(h.i).toFixed(1)+' '+py(h.v).toFixed(1)).join('')}"/>`;
 /* a label on every dot where there's room, otherwise the last two */
 a.forEach((h,n)=>{g+=`<circle class="top" cx="${px(h.i)}" cy="${py(h.v)}" r="5"/>`;if(gap>=52||n>=a.length-1||n===a.length-2&&px(a.at(-1).i)-px(h.i)>46)g+=`<text class="tag" x="${Math.min(px(h.i),W-R-12)}" y="${py(h.v)-11}" text-anchor="middle">$${(h.v/1e3).toFixed(1)}k</text>`});
 el.innerHTML=`<svg width="${W}" height="${H}" role="img" aria-label="Money in the bank each day for a year, with each month’s high point marked">${g}<line class="hair" y1="${T}" y2="${H-B}"/></svg><div class="tip" hidden></div>`;
 const tip=el.lastChild,hair=el.querySelector('.hair'),off=()=>{tip.hidden=true;hair.style.display='none'};off();
 el.onpointerleave=off;el.onpointermove=el.onpointerdown=e=>{const box=el.getBoundingClientRect(),x=(e.clientX-box.left)/(box.width/W),near=a.find(h=>Math.abs(px(h.i)-x)<Math.min(9,gap/3)),i=near?near.i:Math.max(0,Math.min(N-1,Math.round((x-L)/(W-L-R)*(N-1)))),d=dayOf(D.from,i);
  tip.hidden=false;hair.style.display='';hair.setAttribute('x1',px(i));hair.setAttribute('x2',px(i));
  tip.innerHTML=`<small>${d.getDate()} ${M_[d.getMonth()]}${near?', high point':''}</small><b>${$$(v[i])}</b>${near?.was?`<small>${against(near)}</small>`:''}`;
  tip.style.left=Math.max(0,Math.min(W-tip.offsetWidth,px(i)+(px(i)>W*.6?-tip.offsetWidth-20:20)))+'px'}}
/* charts, drawn at the size they're shown */
function moneyPlots(M,fin){for(const el of document.querySelectorAll('[data-plot]')){const W=el.clientWidth;if(!W)continue;if(el.dataset.plot==='cash'&&M.days){dayPlot(el,W,M.days);continue}
 const y=yearOf(M,fin),yr=el.dataset.plot==='year',tot=i=>sum(M.out.map(c=>c.m[i])),abc=k=>M_[Number(k.slice(5))-1];
 /* rows: name, this year (or the balance), last year. A month still to come has no figure for this year. */
 const rows=yr?[...Array(12)].map((_,i)=>{const n=y.s+i,now=n===y.now;return{k:abc(M.months[n-12]),so:now,a:n<=y.now?tot(n):null,b:now?sum(M.out.map(c=>c.p)):tot(n-12)}}):M.cash.map(c=>({k:abc(c.k),a:c.v}));
 const N=rows.length,H=240,L=44,R=yr?0:14,T=14,B=26,raw=Math.max(...rows.flatMap(r=>[r.a||0,r.b||0]))*1.04,step=[1e3,2e3,5e3,1e4,2e4,5e4,1e5].find(k=>raw/k<=5)||2e5,max=Math.ceil(raw/step)*step,py=v=>T+(H-T-B)*(1-v/max),band=(W-L-R)/N,px=i=>yr?L+band*(i+.5):L+(W-L-R)*i/(N-1);
 let g='';for(let v=0;v<=max;v+=step)g+=`<line class="gr" x1="${L}" x2="${W-R}" y1="${py(v)}" y2="${py(v)}"/><text x="${L-8}" y="${py(v)+4}" text-anchor="end">$${v?v/1e3+'k':0}</text>`;
 const every=W<420?3:W<560?2:1;rows.forEach((r,i)=>{if(i%every===0)g+=`<text x="${px(i)}" y="${H-6}" text-anchor="middle">${r.k.slice(0,3)}</text>`});
 if(yr){const w=Math.min(18,(band-6)/2),col=(x,v,c)=>{const h=py(0)-py(v),q=Math.min(3,w/2);return v?`<path class="${c}" d="M${x} ${py(0)}v${-(h-q)}q0 ${-q} ${q} ${-q}h${w-2*q}q${q} 0 ${q} ${q}v${h-q}z"/>`:''};rows.forEach((r,i)=>{g+=col(px(i)-w-1,r.b,'f2')+col(px(i)+1,r.a,'f1')})}
 else{g+=`<path class="ln" d="${rows.map((r,i)=>(i?'L':'M')+px(i).toFixed(1)+' '+py(r.a).toFixed(1)).join('')}"/><circle cx="${px(N-1)}" cy="${py(rows[N-1].a)}" r="5"/>`}
 el.innerHTML=`<svg width="${W}" height="${H}" role="img" aria-label="${yr?'Spending each month, this year beside last year':'Money in the bank at the end of each month'}">${g}<line class="hair" y1="${T}" y2="${H-B}"/></svg><div class="tip" hidden></div>`;
 const tip=el.lastChild,hair=el.querySelector('.hair'),off=()=>{tip.hidden=true;hair.style.display='none'};off();
 el.onpointerleave=off;el.onpointermove=el.onpointerdown=e=>{const box=el.getBoundingClientRect(),x=(e.clientX-box.left)/(box.width/W),i=Math.max(0,Math.min(N-1,yr?Math.floor((x-L)/band):Math.round((x-L)/(W-L-R)*(N-1)))),r=rows[i];
  tip.hidden=false;if(!yr){hair.style.display='';hair.setAttribute('x1',px(i));hair.setAttribute('x2',px(i))}
  tip.innerHTML=`<small>${r.k}${r.so?', to today’s date':''}</small>`+(yr?(r.a==null?'':`<span class="k1"><b>${$$(r.a)}</b> this year</span>`)+`<span class="k2"><b>${$$(r.b)}</b> last year</span>`:`<span class="k1"><b>${$$(r.a)}</b></span>`);
  tip.style.left=Math.max(0,Math.min(W-tip.offsetWidth,px(i)+(px(i)>W*.6?-tip.offsetWidth-20:20)))+'px'}}}
if(typeof module!=="undefined")module.exports={moneySum,yearOf,going,period,byNow,shareDays,ruleWords,highs};
