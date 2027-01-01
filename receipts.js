/* Receipts: what was bought, item by item. A receipt is {id, shop, bought_on, total, items:[{name,size,qty,amount,type}], payment, payee, paid}.
   payment, payee and paid are only there when it was added from a payment on the Money page. */
const TYPES=['Fruit and veg','Meat and fish','Dairy and eggs','Bakery','Pantry','Frozen and ready meals','Snacks and sweets','Drinks','Alcohol','Baby','Household','Health and beauty','Clothes and shoes','Toys and books','Home and garden','Eating out','Pets','Other'];
const SPANS=[[28,'4 weeks'],[91,'3 months'],[365,'12 months']],cents=n=>Math.round(n*100)/100,flat=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
/* Which payment each receipt belongs to. The one it was added from, or else the same amount, a few days either way, with a word of the shop's name in the payment.
   A payment added today can get a new number when the bank finalises it, which is why the number alone isn't enough. */
const words_=s=>flat(s).split(/[^a-z0-9]+/).filter(w=>w.length>2);
function pairUp(recs,pays){const by=new Map(),used=new Set(),set=(p,r)=>{by.set(p.id,r);used.add(r.id)};
 for(const p of pays){const r=recs.find(r=>r.payment===p.id);if(r)set(p,r)}
 for(const p of pays)if(!by.has(p.id)){const w=words_(p.payee),r=recs.find(r=>!used.has(r.id)&&Math.abs((r.paid??r.total)-p.amount)<.005&&p.amount>0&&gap(r.bought_on,p.date)>=-3&&gap(r.bought_on,p.date)<=10&&words_(r.shop+' '+r.payee).some(x=>w.includes(x)));if(r)set(p,r)}
 return by}
/* everything bought since a day, by type, dearest first, and inside each type by item. The words looked for can be in the item, its type or the shop. */
function bought(recs,from,find=''){const q=flat(find).split(/\s+/).filter(Boolean),types=new Map();let total=0;
 for(const r of recs)if(r.bought_on>=from)for(const i of r.items){const all=flat([i.name,i.type,r.shop].join(' '));if(!q.every(w=>all.includes(w)))continue;
  total+=i.amount;if(!types.has(i.type))types.set(i.type,{type:i.type,total:0,items:new Map()});const t=types.get(i.type),k=flat(i.name);t.total+=i.amount;
  if(!t.items.has(k))t.items.set(k,{name:i.name,total:0,buys:[]});const x=t.items.get(k);x.total+=i.amount;x.buys.push({date:r.bought_on,shop:r.shop,size:i.size,qty:i.qty,amount:i.amount})}
 const top=(a,b)=>b.total-a.total||0;
 return{total:cents(total),types:[...types.values()].map(t=>({...t,total:cents(t.total),items:[...t.items.values()].map(x=>({...x,total:cents(x.total),buys:x.buys.sort((a,b)=>a.date<b.date?1:-1)})).sort(top)})).sort(top)}}
/* how far the items are from the total, or '' if they agree */
const offBy=r=>{const s=cents(r.items.reduce((n,i)=>n+(Number(i.amount)||0),0)),d=cents(s-(Number(r.total)||0));return Math.abs(d)<.015||!r.items.length?'':`The items add up to ${exact(s)}, which is ${exact(Math.abs(d))} ${d<0?'less':'more'} than the total. Something may have been missed or misread.`};
const isTwin=(r,recs)=>recs.some(x=>x.id!==r.id&&x.bought_on===r.bought_on&&Math.abs(x.total-r.total)<.005&&words_(x.shop).some(w=>words_(r.shop).includes(w)));
const howMany=(n,w)=>n+' '+w+(n===1?'':'s');

/* on the Money page. at: {span, find, type, item} is what's been tapped */
function boughtList(recs,at,today){const b=bought(recs,plus(today,-at.span+1),at.find),top=Math.max(1,...b.types.map(t=>t.total)),one=!!at.find.trim();
 if(!b.types.length)return`<p class="empty">${one?'Nothing on your receipts matches that.':'No receipts in this time.'}</p>`;
 return`<p class="sub">${exact(b.total)} in all</p><ul class="bts">${b.types.map(t=>{const open=one||at.type===t.type;
  return`<li><button class="bt" data-a="btype" data-d="${E_(t.type)}" aria-expanded="${open}"><span><b>${E_(t.type)}</b><span>${exact(t.total)}</span></span><span class="tr">${bar(t.total,top,'b-less')}</span></button>${open?`<div class="pays"><ul class="lines">${t.items.map(x=>{const k=t.type+'|'+x.name,on=at.item===k;
   return`<li class="${on?'on':''}"><button data-a="bitem" data-d="${E_(k)}" aria-expanded="${on}"><span>${E_(x.name)}<small>${x.buys.length===1?'Once, '+onDay(x.buys[0].date):howMany(x.buys.length,'time')+', last on '+onDay(x.buys[0].date)}</small></span><b>${exact(x.total)}</b></button>${on?`<ul class="buys">${x.buys.map(y=>`<li><span>${onDay(y.date)}, ${E_(y.shop)}${y.size||y.qty>1?`<small>${E_([y.qty>1?y.qty+' of them':'',y.size].filter(Boolean).join(', '))}</small>`:''}</span><span>${exact(y.amount)}</span></li>`).join('')}</ul>`:''}</li>`}).join('')}</ul></div>`:''}</li>`}).join('')}</ul>`}
const recRow=r=>`<li><button data-a="rec" data-i="${E_(r.id)}"><span>${E_(r.shop)}<small>${onDay(r.bought_on)}, ${howMany(r.items.length,'item')}</small></span><b>${exact(r.total)}</b></button></li>`;
function boughtPart(recs,at,today){const l=[...recs].sort((a,b)=>a.bought_on<b.bought_on?1:-1),add='<button class="pill main" data-a="newrcpt">Add a receipt</button>';
 if(!l.length)return`<div class="two bought"><section aria-label="What you bought"><h3>What you bought</h3><p class="sub">Add a photo of a receipt to see what the money went on, item by item.</p>${add}</section></div>`;
 return`<div class="two bought"><section aria-label="What you bought"><h3>What you bought</h3><p class="sub">Only counts the receipts you’ve added.</p><div class="seg" role="group" aria-label="How far back">${SPANS.map(([n,t])=>`<button data-a="bspan" data-d="${n}" aria-pressed="${at.span===n}">${t}</button>`).join('')}</div>
 <input id="bfind" type="search" value="${E_(at.find)}" placeholder="Search for an item or shop" aria-label="Search what you bought" enterkeyhint="search" autocomplete="off" autocorrect="off"><div id="bres">${boughtList(recs,at,today)}</div></section>
 <section aria-label="Receipts"><h3>Receipts</h3>${add}<div class="pays rl"><ul class="lines">${l.slice(0,6).map(recRow).join('')}</ul></div>${l.length>6?`<details><summary>Older receipts (${l.length-6})</summary><div class="pays rl"><ul class="lines">${l.slice(6).map(recRow).join('')}</ul></div></details>`:''}</section></div>`}
