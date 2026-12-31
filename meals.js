/* Recipes and what to buy for them. Plain functions, no page access. */
/* One ingredient on each line, name first: "Mince, 500g". A line without a comma is read the way the shopping list reads it: "500g mince". */
const toLines=l=>l.map(i=>i.name+(i.amount?', '+i.amount:'')).join('\n');
const fromLines=(text,old=[])=>{const out=[];for(const raw of text.split('\n')){const s=raw.replace(/^[\s•*–-]+/,'').replace(/\s+/g,' ').trim();if(!s)continue;const c=s.indexOf(','),t=c>0?{name:s.slice(0,c).trim(),amount:s.slice(c+1).trim()}:thing(s);if(!t?.name)continue;
 const name=(t.name[0].toUpperCase()+t.name.slice(1)).slice(0,80),was=old.find(o=>same(o.name)===same(name));if(out.some(o=>same(o.name)===same(name)))continue;
 out.push({name,amount:(t.amount||'').slice(0,40),shop:was?.shop||'',section:was?.section||'',staple:!!was?.staple})}return out};
/* "500g" and "250 g" make "750g". Things that don't add up are both shown: "2 + 400g". */
const PARTS={'¼':.25,'½':.5,'¾':.75,'⅓':1/3,'⅔':2/3};
const measure=a=>{const m=a.trim().match(/^(\d+(?:\.\d+)?)?\s*(?:(\d+)\/([1-9]\d*)|([¼½¾⅓⅔]))?\s*([a-z]*)$/i);if(!m||!(m[1]||m[2]||m[4]))return null;
 if(m[1]&&m[2]&&!/^\d+\s+\d/.test(a.trim()))return null;const n=+(m[1]||0)+(m[2]?m[2]/m[3]:0)+(PARTS[m[4]]||0),big=/^(kg|l)$/i.test(m[5]);return big?{n:n*1000,unit:/l/i.test(m[5])?'ml':'g'}:{n,unit:m[5]}};
const addUp=(a,b)=>{if(!a||!b)return a||b||'';const x=measure(a),y=measure(b),one=u=>u.toLowerCase().replace(/s$/,'');if(!x||!y||one(x.unit)!==one(y.unit))return(a+' + '+b).slice(0,40);
 let n=x.n+y.n,u=x.unit.length>y.unit.length?x.unit:y.unit;if(/^(?:g|ml)$/i.test(u)&&n>=1000){n/=1000;u=/l/i.test(u)?'L':'kg'}return Math.round(n*100)/100+(/^(?:g|kg|ml|l)?$/i.test(u)?'':' ')+u};
/* Everything a few recipes need, each thing once. Things probably in the cupboard go last. */
function needs(recipes){const out=[];for(const r of recipes)for(const i of r.ingredients){const was=out.find(o=>same(o.name)===same(i.name));if(was){was.amount=addUp(was.amount,i.amount);was.staple&&=i.staple;if(!was.from.includes(r.name))was.from.push(r.name)}else out.push({...i,from:[r.name]})}
 return[...out.filter(i=>!i.staple),...out.filter(i=>i.staple)]}
/* The other way round: "3" less "1" leaves "2". Empty means there's nothing left, or no way to tell. */
const takeOff=(a,b)=>{if(!a||!b)return'';const l=a.split(' + '),i=l.indexOf(b);if(l.length>1&&i>=0){l.splice(i,1);return l.join(' + ')}
 const x=measure(a),y=measure(b),one=u=>u.toLowerCase().replace(/s$/,'');if(!x||!y||one(x.unit)!==one(y.unit)||x.n-y.n<.01)return'';return addUp(x.n-y.n+' '+x.unit,'0 '+x.unit).replace(/^1 (.*[^s])s$/,'1 $1')};
/* What's on the shopping list for a recipe they're no longer having. Something another dinner needs, or a usual, starts unticked unless there's a clear amount to leave behind. */
const spare=(r,list,others)=>needs([r]).flatMap(i=>{const s=list.find(s=>s.needed&&same(s.name)===same(i.name));if(!s)return[];const left=takeOff(s.amount,i.amount),also=others.filter(o=>o.ingredients.some(x=>same(x.name)===same(i.name))).map(o=>o.name);
 return[{id:s.id,name:s.name,amount:s.amount,left,also,usual:s.usual,on:!!left||!also.length&&!s.usual}]});
