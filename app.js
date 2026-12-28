{
const $=i=>document.getElementById(i),E=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'),P=['Ben','Bridget','Both'],who=w=>P.includes(w)?w:'';
const sb=supabase.createClient(CONFIG.url,CONFIG.key);
let items=[],live=false,ready=false,problem='',view='week',person='Everyone',today=key(new Date()),start=today,editing=null,occ=null,timer;
try{const s=JSON.parse(localStorage.getItem('ourweek')||'{}');view=['week','month','jobs'].includes(s.view)?s.view:'week';person=['Everyone','Ben','Bridget'].includes(s.person)?s.person:'Everyone'}catch{}
const keep=()=>{try{localStorage.setItem('ourweek',JSON.stringify({view,person}))}catch{}};
const mine=i=>person==='Everyone'||i.who===person||i.who==='Both'||(!who(i.who)&&i.kind==='job');
const isDone=(i,k)=>i.rep?(i.doneOn||[]).includes(k):!!i.done;
const at=k=>items.filter(i=>on(i,k)&&mine(i)).sort((a,b)=>(a.time||'')<(b.time||'')?-1:(a.time||'')>(b.time||'')?1:a.title.localeCompare(b.title));
const time=i=>i.time?clock(i.time)+(i.end?' to '+clock(i.end):''):'';
function card(i,k){const w=who(i.who),d=i.kind==='job'&&isDone(i,k),sub=[E(time(i)),w?`<b>${w}</b>`:i.kind==='job'?'Who?':''].filter(Boolean).join(' · ');
 return`<div class="it ${i.kind==='job'?'job':''} ${w} ${d?'done':''}">${i.kind==='job'?`<button class="tick" data-a="tick" data-i="${E(i.id)}" data-d="${k}" aria-pressed="${d}" aria-label="Done: ${E(i.title)}"><i></i></button>`:''}<button data-a="open" data-i="${E(i.id)}" data-d="${k}">${sub?`<small>${sub}</small>`:''}<span class="t">${E(i.title)}</span></button></div>`}
function drawWeek(){let h='';for(let n=0;n<7;n++){const k=plus(start,n),d=day(k);h+=`<div class="day ${k===today?'now':''}"><button data-a="new" data-d="${k}" aria-label="Add something on ${D[d.getDay()]} ${d.getDate()} ${M[d.getMonth()]}"><span>${k===today?'Today':D[d.getDay()].slice(0,3)}</span><span class="num">${d.getDate()}</span></button><div class="things">${at(k).map(i=>card(i,k)).join('')}</div></div>`}
 return`<div class="week">${h}</div>`}
function drawMonth(){const f=day(start.slice(0,8)+'01'),mo=f.getMonth();let k=plus(key(f),-((f.getDay()+6)%7)),h=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(x=>`<span>${x}</span>`).join('');
 for(let n=0;n<42;n++,k=plus(k,1)){const d=day(k);if(n===35&&d.getMonth()!==mo)break;const a=at(k);h+=`<button data-a="go" data-d="${k}" class="${d.getMonth()===mo?'':'out'} ${k===today?'now':''}" aria-label="${d.getDate()} ${M[d.getMonth()]}, ${a.length} things"><b>${d.getDate()}</b>${a.slice(0,3).map(i=>`<em class="${i.kind==='job'?'job':''} ${who(i.who)}">${E(i.title)}</em>`).join('')}${a.length>3?`<small>${a.length-3} more</small>`:''}</button>`}
 return`<div class="month">${h}</div>`}
function nextOf(i){if(!i.rep)return i.date;for(let n=0,k=i.date>today?i.date:today;n<800;n++,k=plus(k,1))if(on(i,k)&&!isDone(i,k))return k;return''}
function line(i,k){const w=who(i.who),d=isDone(i,k),late=k&&k<today&&!d,sub=k?(late?'Was due '+nice(k,today):nice(k,today)[0].toUpperCase()+nice(k,today).slice(1))+(i.time?', '+clock(i.time):''):'';
 return`<div class="jr ${d?'done':''}"><button class="tick" style="height:44px;width:40px" data-a="tick" data-i="${E(i.id)}" data-d="${k||''}" aria-pressed="${d}" aria-label="Done: ${E(i.title)}"><i></i></button><button class="name" data-a="open" data-i="${E(i.id)}" data-d="${k||''}"><span class="t">${E(i.title)}</span>${sub?`<small${late?' style="color:var(--warn)"':''}>${E(sub)}</small>`:''}</button><button class="who ${w||'none'}" data-a="who" data-i="${E(i.id)}" aria-label="${E(i.title)}: ${w||'nobody yet'}. Change who">${w||'Who?'}</button></div>`}
function drawJobs(){const g={a:[],b:[],c:[],d:[]};for(const i of items)if(i.kind==='job'&&mine(i)&&(i.rep||!i.done)){const k=nextOf(i);g[i.first||(k&&k<=today)?'a':!k?'d':gap(today,k)<7?'b':'c'].push([i,k])}
 const srt=a=>a.sort((x,y)=>(x[1]||'9')<(y[1]||'9')?-1:1),sec=(t,a,c='')=>a.length?`<h3 class="${c}">${t}</h3>`+srt(a).map(x=>line(...x)).join(''):'';
 const dn=items.filter(i=>i.kind==='job'&&!i.rep&&i.done&&mine(i)).sort((a,b)=>String(b.done).localeCompare(String(a.done))).slice(0,15),open=$('list').querySelector('details')?.open;
 return(sec('Do first',g.a,'hot')+sec('This week',g.b)+sec('Later',g.c)+sec('No day yet',g.d)||`<p class="empty">${ready?'Nothing to do. Type a job in the bar at the top and it lands here.':''}</p>`)+(dn.length?`<details ${open?'open':''}><summary>Done lately (${dn.length})</summary>${dn.map(i=>line(i,'')).join('')}</details>`:'')}
function draw(){const f=document.activeElement,fa=f?.dataset?.a&&[f.dataset.a,f.dataset.i||'',f.dataset.d||''].join(),t=day(today),s=day(start);
 $('date').textContent=view==='month'?M[s.getMonth()]+' '+s.getFullYear():start===today?D[t.getDay()]+' '+t.getDate()+' '+M[t.getMonth()]:'From '+s.getDate()+' '+M[s.getMonth()]+(s.getFullYear()!==t.getFullYear()?' '+s.getFullYear():'');
 document.querySelector('.wrap').className='wrap v-'+view;document.querySelectorAll('[data-v]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===view));
 $('people').innerHTML=['Everyone','Ben','Bridget'].map(x=>`<button class="pill" data-a="person" data-d="${x}" aria-pressed="${x===person}">${x}</button>`).join('');
 $('cal').innerHTML=(problem?`<p class="empty" style="padding:12px 18px;margin:0;color:var(--warn)">${E(problem)}</p>`:'')+(ready?view==='month'?drawMonth():drawWeek():problem?'':'<p class="empty" style="padding:18px">Opening your week…</p>');
 $('list').innerHTML=drawJobs();
 if(fa)for(const b of document.querySelectorAll('[data-a]'))if([b.dataset.a,b.dataset.i||'',b.dataset.d||''].join()===fa){b.focus({preventScroll:true});break}}
function toast(msg,undo){clearTimeout(timer);$('toast').hidden=false;$('toast').firstChild.textContent=msg;const b=$('toast').lastChild;b.hidden=!undo;b.onclick=()=>{$('toast').hidden=true;undo?.()};timer=setTimeout(()=>$('toast').hidden=true,7000)}
/* the database's column names on one side, the short names used on this page on the other */
const fromRow=r=>({id:r.id,title:r.title,kind:r.kind,who:r.who,date:r.on_date||'',time:(r.start_time||'').slice(0,5),end:(r.end_time||'').slice(0,5),rep:r.repeats,first:r.do_first,notes:r.notes,done:r.done_at||false,doneOn:r.done_on||[],skips:r.skips||[],said:r.said});
const toRow=i=>({id:i.id,title:i.title.slice(0,200),kind:i.kind,who:who(i.who),on_date:i.date||null,start_time:i.date&&i.time?i.time:null,end_time:i.date&&i.time&&i.end?i.end:null,repeats:i.date&&i.rep||'',do_first:!!i.first,notes:i.notes||'',done_at:i.done||null,done_on:i.doneOn||[],skips:i.skips||[],said:i.said||null});
let busy=0,again;
const put=i=>{items=items.some(x=>x.id===i.id)?items.map(x=>x.id===i.id?i:x):[...items,i];draw()};
async function save(i,msg,back){put(i);busy++;const{error}=await sb.from('items').upsert(toRow(i));busy--;if(error){toast('That didn’t save. Please try again.');load();return false}if(msg)toast(msg,back);return true}
async function remove(i){items=items.filter(x=>x.id!==i.id);draw();busy++;const{error}=await sb.from('items').delete().eq('id',i.id);busy--;if(error){toast('That didn’t delete. Please try again.');return load()}toast('Deleted “'+i.title+'”',()=>save(i))}
/* read everything still open, plus jobs finished in the last 90 days */
async function load(){clearTimeout(again);const since=new Date(Date.now()-90*864e5).toISOString(),all=[];
 for(let n=0;;n+=1000){const{data,error}=await sb.from('items').select('*').or('done_at.is.null,done_at.gte.'+since).order('id').range(n,n+999);
  if(error){problem=ready?'This may be out of date. Trying to reconnect.':'Can’t reach your week yet. Still trying.';draw();again=setTimeout(load,8000);return}
  all.push(...data);if(data.length<1000)break}
 if(busy){again=setTimeout(load,400);return}items=all.map(fromRow);ready=true;problem='';draw()}
const soon=()=>{clearTimeout(again);again=setTimeout(load,200)};
const get=id=>items.find(i=>i.id===id);
function openEd(i,k){editing=i;occ=k||null;$('dh').textContent=i.id?'Change this':'Add to '+nice(i.date,today);for(const[f,v]of Object.entries({title:i.title,kind:i.kind,who:who(i.who),date:i.date,rep:i.rep,time:i.time,end:i.end,notes:i.notes}))$('e-'+f).value=v||'';$('e-first').checked=!!i.first;$('del').hidden=!i.id;$('skip').hidden=!(i.id&&i.rep&&k);$('fl').hidden=i.kind!=='job';$('dlg').showModal();if(!i.id)$('e-title').focus()}
const form=()=>({title:$('e-title').value.trim(),kind:$('e-kind').value,who:$('e-who').value,date:$('e-date').value,rep:$('e-date').value?$('e-rep').value:'',time:$('e-date').value?$('e-time').value:'',end:$('e-date').value&&$('e-time').value?$('e-end').value:'',first:$('e-kind').value==='job'&&$('e-first').checked,notes:$('e-notes').value.trim()});
document.addEventListener('click',e=>{const b=e.target.closest('[data-a],[data-v]');if(!b)return;const{a,i:id,d,v}=b.dataset;
 if(v){view=v;if(v!=='month')start=start<today||v==='jobs'?today:start;keep();return draw()}
 if(a==='person'){person=d;keep();return draw()}
 if(a==='go'){start=d;view='week';keep();return draw()}
 if(a==='new')return openEd({title:'',kind:'job',date:d});
 const it=get(id);if(!it)return;
 if(a==='open')openEd(it,d);
 if(a==='who'){const o=['',...P];save({...it,who:o[(o.indexOf(who(it.who))+1)%4]})}
 if(a==='tick'){const was=isDone(it,d),n=it.rep?{...it,doneOn:was?it.doneOn.filter(x=>x!==d):[...(it.doneOn||[]),d].slice(-60)}:{...it,done:was?false:new Date().toISOString()};save(n,was?'':'Done: '+it.title,was?null:()=>save(it))}});
$('e-kind').onchange=()=>$('fl').hidden=$('e-kind').value!=='job';$('cancel').onclick=()=>$('dlg').close();
$('del').onclick=()=>{$('dlg').close();remove(editing)};
$('skip').onclick=()=>{const i=editing;$('dlg').close();save({...i,skips:[...(i.skips||[]),occ]},'Skipped '+nice(occ,today),()=>save(i))};
$('ed').onsubmit=async e=>{e.preventDefault();const v=form();if(!v.title)return;const old=editing.id?get(editing.id)||editing:null,n=old?{...old,...v}:{...v,id:crypto.randomUUID(),done:false,added:new Date().toISOString()};if(await save(n,old?'Saved':'Added “'+n.title+'”',()=>old?save(old):remove(n)))$('dlg').close()};
const said=o=>[o.kind==='job'?'Job':'Event',o.date?nice(o.date,today)+(o.rep?', then every '+(o.rep==='14'?'fortnight':'week'):''):'no day yet',o.time?clock(o.time)+(o.end?' to '+clock(o.end):''):'',o.who||(o.kind==='job'?'nobody yet':''),o.first?'do first':''].filter(Boolean).join(' · ');
const hint=()=>{const v=$('q').value.trim();if(!v)$('read').textContent='Try “Bridget to book the dentist next Tuesday” or “Swimming every Friday at 4pm”';else{const o=read(v,today);$('read').innerHTML=`<b>${E(o.title)}</b> · ${E(said(o))}`}};
$('q').oninput=hint;
$('add').onsubmit=async e=>{e.preventDefault();const v=$('q').value.trim();if(!v)return;const n={...read(v,today),said:v,id:crypto.randomUUID(),done:false,added:new Date().toISOString()};if(await save(n,'Added: '+said(n),()=>remove(n))){$('q').value='';hint();if(person!=='Everyone'&&!mine(n)){person='Everyone';keep();draw()}}};
const shift=n=>{if(view==='month'){const d=day(start.slice(0,8)+'01');d.setMonth(d.getMonth()+n);start=key(d)}else start=plus(start,7*n);draw()};
$('prev').onclick=()=>shift(-1);$('next').onclick=()=>shift(1);$('now').onclick=()=>{start=today;draw()};
setInterval(()=>{const n=key(new Date());if(n!==today){if(start===today)start=n;today=n;draw();hint()}},30000);
/* signing in and out */
let channel;
function show(on){$('login').hidden=on;document.querySelector('.wrap').hidden=!on}
function open(){if(live)return;live=true;show(true);hint();draw();load();
 channel=sb.channel('week').on('postgres_changes',{event:'*',schema:'public',table:'items'},soon).subscribe(st=>{if(st==='SUBSCRIBED')soon()})}
function shut(){live=false;clearTimeout(again);if(channel)sb.removeChannel(channel);items=[];ready=false;problem='';for(const d of document.querySelectorAll('dialog[open]'))d.close();$('list').innerHTML=$('cal').innerHTML='';show(false)}
sb.auth.onAuthStateChange((e,session)=>setTimeout(()=>session?open():shut(),0));
$('in').onsubmit=async e=>{e.preventDefault();$('bad').textContent='';const{error}=await sb.auth.signInWithPassword({email:$('mail').value.trim(),password:$('pass').value});$('pass').value='';if(error)$('bad').textContent=error.code==='invalid_credentials'||error.status===400?'That email and password don’t match.':'Couldn’t sign in just now. Please try again.'};
$('out').onclick=()=>sb.auth.signOut({scope:'local'});
/* phones pause pages in the background, so catch up on return */
for(const[t,ev]of[[document,'visibilitychange'],[window,'online'],[window,'pageshow']])t.addEventListener(ev,()=>{if(live&&!document.hidden)soon()});
setInterval(()=>{if(live&&!document.hidden)soon()},300000);
/* suggestions for the app */
const STAGE={new:'New',doing:'Being worked on',done:'Done',no:'Not doing'};
async function ideas(){const{data,error}=await sb.from('ideas').select('id,idea,status').order('created_at',{ascending:false}).limit(30);$('i-list').innerHTML=error?'<li>Couldn’t load earlier suggestions.</li>':data.map(x=>`<li>${E(x.idea)}<small>${STAGE[x.status]||''}</small></li>`).join('')}
$('suggest').onclick=()=>{$('idea').showModal();ideas()};$('i-close').onclick=()=>$('idea').close();
$('idf').onsubmit=async e=>{e.preventDefault();const idea=$('i-text').value.trim();if(!idea)return;const{error}=await sb.from('ideas').insert({idea});if(error)return toast('That didn’t send. Please try again.');$('i-text').value='';$('idea').close();toast('Thanks, that’s on the list.')};
}
