/* Which shop a thing comes from, and spotting shopping in a sentence. Plain functions, no page access. */
/* The list shows shops, then parts of the shop, in these orders. Panetta's goes first because fruit and veg, then bakery, come first on the way round. */
const SHOPS=["Panetta's","Aldi","Woolworths","Harris Farm","Health food store","Chemist Warehouse"],AISLED=["Aldi","Woolworths"];
const SECTIONS=['Fruit and veg','Bakery','Meat and fish','Dairy','Tins and jars','Sauces and oils','Spreads','Breakfast','Pantry','Tea and coffee','Chilled and frozen','Drinks','Baby','Household','Bathroom'];
/* First match wins, so the particular ones come before the general ones */
const RULES=[
['(?:kitchen|surface|cleaning|disinfectant|antibacterial|floor|glass|toilet) wipes','Woolworths','Household'],
["(?:(?:baby|wet|water) )?wipes|(?:napp(?:y|ies)(?: rash)?|barrier) (?:cream|balm|ointment)|sudocrem|bepanthen",'Chemist Warehouse','Baby'],
["(?:(?:kids|children|baby|infant)(?:'?s)?'? )?(?:panadol|nurofen|ibuprofen|paracetamol)|(?:(?:kids|children)(?:'?s)?'? )?(?:multi)?vitamins?(?: [a-e]\\d*)?|fish oil|probiotics?",'Chemist Warehouse',''],
['sun ?(?:lotion|cream|screen|block)|after ?sun|skin ?care|moisturi[sz]ers?|(?:face|facial|hand|body|eye|skin|night|day) (?:cream|lotion|moisturi[sz]er)|(?:face|facial) (?:wash|cleanser|scrub|serum)|cleansers?|lip balm','Chemist Warehouse','Bathroom'],
['tomato paste|tinned [a-z ]+|canned [a-z ]+|tins? of [a-z ]+|cans? of [a-z ]+|passata|baked beans|chickpeas|lentils|coconut (?:milk|cream)|(?:chicken|beef|vegetable|veggie) stock|stock cubes','Woolworths','Tins and jars'],
['fish sauce|soy sauce|(?:tomato )?ketchup|tomato sauce|mayo(?:nnaise)?|mustard|vinegar|olive oil|oil','Woolworths','Sauces and oils'],
['almond butter|peanut butter','Aldi','Spreads'],['vegemite|honey|jam','Woolworths','Spreads'],
['toilet (?:paper|rolls?)|paper towels?|baking paper|foil|cling ?(?:film|wrap)|bin (?:bags|liners)|sponges?|bleach|(?:laundry|dishwash(?:ing|er)?|washing(?: up)?) (?:powder|liquid|soap|tablets|detergent)|dish soap|detergent|tissues','Woolworths','Household'],
['shampoo|conditioner|toothpaste|toothbrush(?:es)?|deodorant|(?:hand |body )?soap|razors?','Woolworths','Bathroom'],
['wraps?|tortillas?','Woolworths','Bakery'],['tea ?bags|(?:herbal |green |organic )?tea|coffee(?: beans)?','Woolworths','Tea and coffee'],
['ice cream|frozen [a-z ]+|pizzas?','Aldi','Chilled and frozen'],
['fish|salmon|barramundi|snapper|trout|cod|prawns?|squid|mussels|oysters','Harris Farm','Meat and fish'],
['lamb(?: necks?| chops| shoulder)?|pork(?: cutlets?| chops| belly)?','Woolworths','Meat and fish'],
['mince|chicken(?: thighs?| breasts?| drumsticks?)?|beef|steaks?|sausages?|bacon|ham','Aldi','Meat and fish'],
['halloumi|feta|yog(?:h)?urts?(?: pouches)?|parmesan|mozzarella|cheddar|cheese|butter|milk|cream','Aldi','Dairy'],
['weet-?bix|wheat biscuits|cereal|oats|muesli|granola','Aldi','Breakfast'],['napp(?:y|ies)|formula','Aldi','Baby'],
['wine|beers?','Aldi','Drinks'],['juice|sparkling water|soda water','Woolworths','Drinks'],
['sweet potato(?:es)?',"Panetta's",'Fruit and veg'],['carrots?|potato(?:es)?|onions?','Aldi','Fruit and veg'],
['bread(?: rolls)?|sourdough|bagels?|eggs?',"Panetta's",'Bakery'],
['pasta|spaghetti|penne|cumin|paprika|turmeric|cinnamon|oregano|(?:organic )?spices?',"Panetta's",'Pantry'],
['rice|flour|sugar|crackers|biscuits|chips|nuts|almonds|salt|pepper','Woolworths','Pantry'],
['(?:fresh )?fruit|apples?|bananas?|oranges?|mandarins?|pears?|grapes?|strawberr(?:y|ies)|blueberr(?:y|ies)|raspberr(?:y|ies)|berries|mango(?:es)?|melons?|watermelons?|pineapples?|kiwi(?: fruit|s)?|peach(?:es)?|nectarines?|plums?|cherries|lemons?|limes?|avocados?|(?:cherry )?tomato(?:es)?|cucumbers?|lettuces?|spinach|kale|broccoli|cauliflower|zucchinis?|capsicums?|eggplants?|mushrooms?|celery|beans|peas|corn|pumpkins?|garlic|ginger|chill?i(?:e?s)?|cabbages?|beetroots?|leeks?|spring onions?|salad|herbs|basil|coriander|parsley|mint|veg(?:gies|etables)?',"Panetta's",'Fruit and veg'],
];
const WHOLE=RULES.filter(r=>!r[0].startsWith('ice cream')).map(r=>new RegExp('^(?:'+r[0].replace(/(?:tinned|canned|tins\? of|cans\? of|frozen) \[a-z \]\+\|?/g,'')+')$','i')).concat(/^ice cream$|^pizzas?$/i);
RULES.forEach((r,i)=>RULES[i]=(([w,shop,section])=>({any:new RegExp('\\b(?:'+w+')\\b','i'),end:new RegExp('(?:^|\\s)(?:'+w+')$','i'),shop,section}))(r));
const guess=(name,end)=>{const r=RULES.find(r=>r[end?'end':'any'].test(name));return r?{shop:r.shop,section:r.section}:null};
/* Every thing gets a shop. A shop somebody picked for something similar beats the rules above; Woolworths is where the rest goes. Chemist things are only like other chemist things: moving nappy cream says nothing about thickened cream. */
const HOME_SHOP='Woolworths',CHEMIST='Chemist Warehouse';
function shopFor(name,past=[]){const exact=past.find(s=>s.shop&&same(s.name)===same(name));if(exact)return{shop:exact.shop,section:exact.section};
 const g=guess(name),last=n=>same(n).replace('ice cream','icecream').split(' ').at(-1),chem=x=>x?.shop===CHEMIST,alike=past.find(s=>s.chosen&&s.shop&&last(s.name)===last(name)&&chem(guess(s.name))===chem(g));
 return alike?{shop:alike.shop,section:alike.section||g?.section||''}:{shop:g?.shop||HOME_SHOP,section:g?.section||''}}
const same=n=>n.toLowerCase().replace(/[’']/g,'').replace(/ies$/,'y').replace(/(o|ch|sh)es$/,'$1').replace(/([^s])s$/,'$1');
/* The usuals work themselves out from the days a thing was bought: three or more times, spread over at least two weeks. It drops off again once it has gone three times as long as normal without being bought (and at least four weeks). What a person ticked or unticked always wins. */
const often=(days,today)=>{const d=[...days].sort().slice(-6).map(k=>Date.parse(k)/864e5),all=d.at(-1)-d[0];return d.length>2&&all>=14&&Date.parse(today)/864e5-d.at(-1)<=Math.max(28,3*all/(d.length-1))};
const isUsual=(s,today)=>!!s.usual||!s.notUsual&&often(s.days||[],today);
/* "2 packs of nappies" -> Nappies, 2 packs */
function thing(t){let s=t.trim().replace(/[’]/g,"'").replace(/^(?:some|more|a few|a|an|the|any)\s+/i,'').replace(/[.!]+$/,''),amount='';
 const m=s.match(/^(\d+(?:\.\d+)?\s?(?:x|kg|g|ml|l|litres?|packs?|packets?|bags?|boxes|box|bottles?|cartons?|dozen|bunch(?:es)?|loaves|loaf)?(?:\s+of)?)\s+(?=\S)/i);
 if(m){amount=m[1].replace(/\s+of$/i,'').trim();s=s.slice(m[0].length)}
 s=s.replace(/\s+/g,' ').trim().slice(0,80);return s?{name:s[0].toUpperCase()+s.slice(1),amount,...(guess(s)||{shop:'',section:''})}:null}
/* "milk eggs bread" said without pauses. "Apple juice" and "potato chips" stay together. */
const LONE=/^(?:milk|bread|eggs?|butter|cheese|yog(?:h)?urts?|nappies|wipes|coffee)$/i,TAIL=/^(?:juice|chips|crackers|salad|pizzas?|beers?|tea|oil|biscuits)$/i;
function run(p){const w=p.trim().split(/\s+/),out=[];if(w.length<2||/\d/.test(p)||WHOLE.some(r=>r.test(p.trim())))return[p];
 for(let i=0;i<w.length;){let n=Math.min(3,w.length-i);for(;n;n--){const x=w.slice(i,i+n).join(' ');if(WHOLE.some(r=>r.test(x)))break}if(!n)return[p];
  const x=w.slice(i,i+n).join(' '),last=out.at(-1);if(last&&(TAIL.test(x)&&!LONE.test(last)&&!/s$/i.test(last)||/^garlic bread$|^butter chicken$/i.test(last+' '+x)))out[out.length-1]=last+' '+x;else out.push(x);i+=n}return out}
const pieces=t=>split(t).flatMap(run);
const split=t=>{const c=t.split(/\s*(?:,|;|\n|&|\+)\s*(?:and\s+)?/i).filter(Boolean);return c.flatMap(p=>{const a=p.split(/\s+and\s+/i);return a.length>1&&a.every(x=>guess(x))?a:[p]})};
const things=t=>pieces(t).map(thing).filter(Boolean);
/* Things to buy if the sentence is about shopping, otherwise null. "Buy nappies on Wednesday" has a day, so it stays a job. */
function shopping(text){const t=text.trim().replace(/[.!]+$/,'');let m=t.match(/^(?:(?:please\s+)?(?:add|put|stick)\s+)?(.+?)\s+(?:to|on|onto)\s+(?:the\s+|our\s+|my\s+)?(?:shopping|grocer(?:y|ies))(?:\s+list)?$/i)||t.match(/^(?:shopping|groceries)(?:\s+list)?\s*[:,-]\s*(.+)$/i)||t.match(/^(?:we(?:'|’)?(?:re| are| have|ve)?\s+)?(?:out of|run out of|running out of|low on|running low on)\s+(.+)$/i);
 if(m)return things(m[1]);
 m=t.match(/^(?:(?:we|i)\s+need(?:\s+to\s+(?:buy|get))?|need(?:\s+to\s+(?:buy|get))?|buy|get|grab|pick up)\s+(.+)$/i);const rest=m?m[1]:t,o=read(rest,'2026-01-01');
 if(o.date||o.time||o.who||o.first||!m&&VERB.test(rest)||/\b(?:for|to|with|from|at|about)\b/i.test(rest))return null;
 const a=pieces(rest);return a.length&&a.every(p=>p.split(/\s+/).length<=5&&guess(p.trim(),!m))?things(rest):null}
if(typeof module!=="undefined")module.exports={shopFor,shopping,thing,things,guess,same,SHOPS,SECTIONS};
