/* The money page. Everything on it is worked out from one summary:
   {asof, cash:[{k,v}], out:[{name,group,m:[24 months],p}], in:{m:[24],p}, target:{Fixed,..} or empty, bills:[{name,date,amount}], goals:[{name,saved,goal}], months:['2025-01',...]}
   m is January last year to this month; p is last year's figure for this month up to today's date, so part-months compare fairly. */
const $$=n=>(n<0?'-':'')+'$'+Math.abs(Math.round(n)).toLocaleString('en-AU'),sum=a=>a.reduce((x,y)=>x+y,0),GROUPS=['Fixed','Essentials','Discretionary'];
function yearOf(M,fin){const now=M.months.length-1,mo=Number(M.months[now].slice(5))-1,back=fin?(mo+6)%12:mo,s=now-back;
 const upto=x=>({now:sum(x.m.slice(s,now+1)),then:sum(x.m.slice(s-12,now-12))+x.p});
 const cats=M.out.map(c=>({...c,...upto(c)})).map(c=>({...c,d:c.now-c.then}));
 return{s,now,cats,out:{now:sum(cats.map(c=>c.now)),then:sum(cats.map(c=>c.then))},in:upto(M.in)}}
const list=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' and '+a.at(-1);
function moneySum(M,fin){const y=yearOf(M,fin),d=y.out.now-y.out.then,n=M.months.length-1,by=[...y.cats].sort((a,b)=>a.d-b.d),month=sum(M.out.map(c=>c.m[n])),usual=sum(M.out.map(c=>c.p)),cash=M.cash.at(-1).v;
 return{...y,d,by,less:by.filter(c=>c.d<0),more:by.filter(c=>c.d>0).reverse(),month,usual,cash,cashD:cash-M.cash.at(-2).v,cashY:cash-M.cash[0].v,left:y.in.now-y.out.now}}
const low=n=>/^[A-Z]{2}/.test(n)?n:n[0].toLowerCase()+n.slice(1);
const lessMore=d=>`<b>${$$(Math.abs(d))} ${d<0?'less':'more'}</b>`,upDown=d=>`<b>${d<0?'Down':'Up'} ${$$(Math.abs(d))}</b>`;
const bar=(v,max,cls)=>`<i class="${cls}" style="width:${(v>0?Math.max(1,Math.min(100,v/max*100)):0).toFixed(1)}%"></i>`;
const lastEnd=M=>{const d=day(M.months.at(-1)+'-01');d.setDate(0);return d.getDate()+' '+M_[d.getMonth()]},M_=['January','February','March','April','May','June','July','August','September','October','November','December'];

function moneyTile(M,hidden,fin){if(hidden)return'<p class="empty">Amounts are hidden on this screen.</p>';const s=moneySum(M,fin);
 return`<dl class="glance"><div><dt>In the bank</dt><dd class="num">${$$(s.cash)}</dd><dd>${upDown(s.cashD)} since ${lastEnd(M)}</dd></div><div><dt>Spending this ${fin?'financial ':''}year</dt><dd class="num">${$$(Math.abs(s.d))} ${s.d<0?'less':'more'}</dd><dd>than by this time last year</dd></div></dl>`}

function moneyPage(M,hidden,fin){if(hidden)return'<div class="body"><p class="empty">Amounts are hidden on this screen. Tap Show amounts to see them.</p></div>';
 const s=moneySum(M,fin),mo=M_[Number(M.months.at(-1).slice(5))-1],top=Math.max(...s.by.map(c=>Math.abs(c.d))),since=fin?'July':'January',t=day(M.asof),days=new Date(t.getFullYear(),t.getMonth()+1,0).getDate(),pace=t.getDate()/days*100;
 const fig=(a,b,c)=>`<div><dt>${a}</dt><dd class="num">${b}</dd><dd>${c}</dd></div>`,row=c=>`<li><span>${E_(c.name)}</span><span class="dv"><span class="half l">${c.d<0?bar(-c.d,top,'b-less'):''}</span><span class="half r">${c.d>0?bar(c.d,top,'b-more'):''}</span></span><b>${$$(Math.abs(c.d))} ${c.d<0?'less':'more'}</b></li>`;
 return`<div class="body money"><p class="say">You’ve spent ${$$(Math.abs(s.d))} ${s.d<0?'less':'more'} since ${since} than by this time last year.</p>
 <p class="why">${s.less.length?`Less on ${E_(list(s.less.slice(0,2).map(c=>low(c.name))))}. `:''}${s.more.length?`More on ${E_(list(s.more.slice(0,2).map(c=>low(c.name))))}.`:''}</p>
 <dl class="figs">${fig('In the bank',$$(s.cash),`${upDown(s.cashD)} since ${lastEnd(M)}`)}${fig(mo+' so far',$$(s.month),`${lessMore(s.month-s.usual)} than by this day last year`)}${fig('Spent since '+since,$$(s.out.now),`Last year: ${$$(s.out.then)}`)}${fig('Left over since '+since,$$(s.left),`${$$(s.in.now)} came in`)}</dl>
 <div class="two"><section><h3>Spending, month by month</h3><div class="key"><span class="k1">This year</span><span class="k2">Last year</span></div><div class="plot" data-plot="year"></div></section>
 <section><h3>Where you’re spending less, and more</h3><p class="sub">Since ${since}, against the same days last year</p><ul class="lm">${[...s.less.slice(0,5),...s.more.slice(0,4).reverse()].map(row).join('')}</ul></section>
 <section><h3>${mo} against target</h3><p class="sub">${GROUPS.some(g=>M.target?.[g])?'The line marks where you’d expect to be by today':'Set what you’d like to spend in a month to see how you’re going'}</p>${GROUPS.map(g=>{const cs=M.out.filter(c=>c.group===g),n=M.months.length-1,v=sum(cs.map(c=>c.m[n])),tg=M.target?.[g]||0,over=v>tg*pace/100*1.05;return`<details class="tg"><summary><span><b>${g}</b><span>${$$(v)}${tg?' of '+$$(tg):''}</span></span>${tg?`<span class="tr">${bar(v,tg,v>tg?'b-more':'b-less')}<u style="left:${pace.toFixed(1)}%"></u></span>`:''}<small>${!tg?'No target yet':v>tg?$$(v-tg)+' over':$$(tg-v)+' left'+(over?', running ahead':'')}</small></summary><ul class="lines">${[...cs].sort((a,b)=>b.m[n]-a.m[n]).map(c=>`<li><span>${E_(c.name)}</span><span>${$$(c.m[n])}</span></li>`).join('')}</ul></details>`}).join('')}<button class="more" data-a="targets" data-d="">${GROUPS.some(g=>M.target?.[g])?'Change targets':'Set targets'}</button></section>
 <section><h3>In the bank, month by month</h3><p class="sub">${upDown(s.cashY)} on a year ago</p><div class="plot" data-plot="cash"></div></section>
 <section><h3>Bills coming up</h3><p class="sub">Worked out from what you’ve paid before</p><ul class="lines">${M.bills.map(b=>`<li><span>${E_(b.name)}<small>${nice(b.date,today_())}</small></span><b>${$$(b.amount)}</b></li>`).join('')||'<li>None in the next month</li>'}</ul><p class="sub">${$$(sum(M.bills.map(b=>b.amount)))} in all, leaving about ${$$(s.cash-sum(M.bills.map(b=>b.amount)))}</p></section>
 <section><h3>Putting money aside</h3>${(M.goals?.length?'':'<p class="empty">Add a goal and choose “Money saved” to see it here.</p>')+(M.goals||[]).map(g=>`<div class="goal"><span><b>${E_(g.name)}</b><span>${$$(g.saved)} of ${$$(g.goal)}</span></span><span class="tr">${bar(g.saved,g.goal,'b-less')}</span></div>`).join('')}</section></div>
 <details><summary>Every category, this year and last</summary><div class="tbl"><table><thead><tr><th>Category</th><th>This year</th><th>Last year</th><th>Difference</th></tr></thead><tbody>${GROUPS.map(g=>`<tr class="g"><th colspan="4">${g}</th></tr>`+s.cats.filter(c=>c.group===g).sort((a,b)=>b.now-a.now).map(c=>`<tr><td>${E_(c.name)}</td><td>${$$(c.now)}</td><td>${$$(c.then)}</td><td>${$$(Math.abs(c.d))} ${c.d<0?'less':'more'}</td></tr>`).join('')).join('')}</tbody></table></div></details><p class="sub">${M.problem?E_(M.problem):M.updated?'From PocketSmith, '+new Date(M.updated).toLocaleString('en-AU',{weekday:'long',hour:'numeric',minute:'2-digit'}):''}</p></div>`}
const E_=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'),today_=()=>key(new Date());

/* charts, drawn at the size they're shown */
function moneyPlots(M,fin){for(const el of document.querySelectorAll('[data-plot]')){const W=el.clientWidth;if(!W)continue;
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
if(typeof module!=="undefined")module.exports={moneySum,yearOf};
