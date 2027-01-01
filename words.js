/* Dates and the sentence reader: plain functions, no page access */
const D=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'],M=['January','February','March','April','May','June','July','August','September','October','November','December'];
const p2=n=>String(n).padStart(2,'0'),key=d=>d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate()),day=k=>{const[a,b,c]=k.split('-').map(Number);return new Date(a,b-1,c)},plus=(k,n)=>{const d=day(k);d.setDate(d.getDate()+n);return key(d)},gap=(a,b)=>Math.round((day(b)-day(a))/864e5);
const nice=(k,t)=>k===t?'today':k===plus(t,1)?'tomorrow':(d=>D[d.getDay()].slice(0,3)+' '+d.getDate()+' '+M[d.getMonth()].slice(0,3))(day(k));
const clock=t=>{if(!t)return'';let[h,m]=t.split(':').map(Number);return(h%12||12)+(m?':'+p2(m):'')+(h<12?' am':' pm')};
const VERB=/^(buy|get|grab|call|ring|phone|book|pay|pick|drop|send|return|fix|order|clean|email|text|message|take|bring|put|sort|make|find|wash|collect|organi[sz]e|renew|confirm|check|post|cancel|replace|pack|wrap|print|sign|fill|write|move|sell|list|bake|cook|charge|empty|mow|paint|sand|install|tidy|plan|research|ask|tell|finish|start|set|do|register|enrol|submit|apply|update|look)\b/i;
/* does item i happen on day k */
function on(i,k){if(!i.date||k<i.date||(i.skips||[]).includes(k))return false;if(k===i.date)return true;if(!i.rep)return!!i.until&&k<=i.until;const a=day(i.date),b=day(k);
 if(i.rep==='m')return b.getDate()===Math.min(a.getDate(),new Date(b.getFullYear(),b.getMonth()+1,0).getDate());
 if(i.rep==='y')return a.getMonth()===b.getMonth()&&a.getDate()===b.getDate();return gap(i.date,k)%Number(i.rep)===0}
/* jobs that weren't done carry over. missed(): the day a job was for, if that has gone by and it still isn't done. A repeating job
   carries its latest time only, until it's ticked, skipped or comes round again, so copies never pile up.
   falls(): is item i on day k, as the calendar shows it? A late job sits on today, and a one-off ticked off late on the day it was done. */
function missed(i,t){if(i.kind!=='job'||!i.date||i.date>=t)return'';if(!i.rep)return i.done?'':i.date;
 const all={...i,skips:[]};let k=t;if(/^\d+$/.test(i.rep))k=plus(t,-(gap(i.date,t)%Number(i.rep)));else while(!on(all,k))k=plus(k,-1);
 return k===t||(i.skips||[]).includes(k)||(i.doneOn||[]).includes(k)?'':k}
function falls(i,k,t){const m=missed(i,t);if(m&&k===t)return true;if(m===k)return false;if(i.kind==='job'&&!i.rep&&i.done&&i.date){const d=key(new Date(i.done));return k===(d>i.date?d:i.date)}return on(i,k)}
/* is d already there? The same words (leaving out who and the little ones), on the same day or the same repeat. Different times or different people are different things. */
const gist=t=>[...new Set((t||'').toLowerCase().replace(/[’']s?\b/g,'').match(/[\p{L}\p{N}]+/gu)||[])].filter(w=>!/^(ben|bridget|to|a|an|the|my|her|his|their|our|your|some|for|on|of|and)$/.test(w)).sort().join(' ');
const twin=(d,list)=>{const g=gist(d.title);return g&&list.find(i=>i.id!==d.id&&(i.rep||!i.done)&&gist(i.title)===g&&!(d.who&&i.who&&d.who!==i.who)&&!(d.time&&i.time&&d.time!==i.time)&&(d.rep||i.rep?!!d.date&&!!i.date&&(on(i,d.date)||on(d,i.date)):(d.date||'')===(i.date||'')))};
function read(text,today){let s=' '+text.trim().replace(/[.!]+$/,'')+' ',o={title:'',kind:'job',who:'',date:'',time:'',end:'',rep:'',first:false,notes:''},m,asked=false;
 const cut=re=>{m=s.match(re);if(m)s=s.replace(re,' ');return m};
 cut(/^\s*(?:please\s+)?(?:remind|get|ask|tell)\s+(?=(?:ben|bridget|bridge)\s+to\s)/i);if(cut(/^\s*(?:remind me to|i need to|we need to|we have to|need to|add)\s+/i))asked=true;
 if(cut(/^\s*(ben|bridget|bridge|both of us|we both)\s+(?:needs? to|has to|to|should)\s+/i)){o.who=/^ben$/i.test(m[1])?'Ben':/^bri/i.test(m[1])?'Bridget':'Both';asked=true}
 else if(cut(/\s(?:@|- )(ben|bridget)\s*$/i))o.who=/ben/i.test(m[1])?'Ben':'Bridget';
 if(cut(/\s(?:it'?s )?(urgent(?:ly)?|asap|as soon as possible|high priority)(?=[\s,])/i))o.first=true;
 const wd='(sun(?! (?:lotion|cream|screen|block|hat))|mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?)(?:day)?',mo='(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*',find=x=>D.findIndex(d=>d.slice(0,3).toLowerCase()===x.slice(0,3).toLowerCase()),t0=day(today).getDay(),ahead=n=>plus(today,(n-t0+7)%7||7);
 const dm=(d,mn,y)=>{let yy=Number(y)||day(today).getFullYear();if(yy<100)yy+=2000;let x=new Date(yy,mn,d);if(x.getMonth()!==mn)return'';let k=key(x);if(!y&&k<today)k=key(new Date(yy+1,mn,d));return k};
 s=s.replace(/(\s(?:at |from |to |until |till )?)([01]\d|2[0-3])([0-5]\d)(?: ?(?:hrs|hours|h))?(?=[\s,])/g,(x,a,h,n)=>/at |from |to |until |till /.test(a)||/hrs|hours|h$/.test(x)?a+(h%12||12)+':'+n+(h<12?'am':'pm'):x);
 let from='';if(cut(new RegExp(',?\\s(?:start(?:s|ing)?(?: again| back)?|beginning|resum(?:es|ing))(?: again)? (?:from |on )?(?:the )?(?:'+wd+',? )?(\\d{1,2})(?:st|nd|rd|th)?(?: of)? '+mo+'(?:,? (20\\d\\d))?(?=[\\s,])','i')))from=dm(+m[2],M.findIndex(x=>x.slice(0,3).toLowerCase()===m[3].toLowerCase()),m[4]);
 if(cut(new RegExp('\\s(?:on )?every (other )?'+wd+'(?=[\\s,])','i'))){o.date=find(m[2])===t0?today:ahead(find(m[2]));o.rep=m[1]?'14':'7'}
 else if(cut(new RegExp('\\s(?:on |by )?(?:the )?(?:'+wd+',? )?(\\d{1,2})(?:st|nd|rd|th)?(?: of)? '+mo+'(?:,? (20\\d\\d))?(?=[\\s,])','i')))o.date=dm(+m[2],M.findIndex(x=>x.slice(0,3).toLowerCase()===m[3].toLowerCase()),m[4]);
 else if(cut(new RegExp('\\s(?:on |by )?'+mo+' (\\d{1,2})(?:st|nd|rd|th)?(?:,? (20\\d\\d))?(?=[\\s,])','i')))o.date=dm(+m[2],M.findIndex(x=>x.slice(0,3).toLowerCase()===m[1].toLowerCase()),m[3]);
 else if(cut(/\s(?:on |by )?(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?=[\s,])/))o.date=dm(+m[1],m[2]-1,m[3]);
 else if(cut(/\s(?:by |for )?(today|tonight|this (?:morning|afternoon|evening))(?=[\s,])/i))o.date=today;
 else if(cut(/\s(?:by |for )?(?:tomorrow|tomoz)(?: (?:morning|afternoon|evening|night))?(?=[\s,])/i))o.date=plus(today,1);
 else if(cut(new RegExp('\\s(?:on |by |for )?next '+wd+'(?=[\\s,])','i'))){const mon=plus(today,(8-t0)%7||7);o.date=plus(mon,(find(m[1])+6)%7)}
 else if(cut(new RegExp('\\s(?:on |by |for )?(?:this )?'+wd+'(?: (?:morning|afternoon|evening|night))?(?=[\\s,])','i')))o.date=ahead(find(m[1]));
 else if(cut(/\s(?:some ?time )?next week(?=[\s,])/i))o.date=plus(today,(8-t0)%7||7);
 else if(cut(/\s(?:on |at |over )?(?:this |the )weekend(?=[\s,])/i))o.date=t0===6||t0===0?today:ahead(6);
 else if(cut(/\sin (\d+|a|two|three) (day|week)s?(?=[\s,])/i))o.date=plus(today,({a:1,two:2,three:3}[m[1].toLowerCase()]||+m[1])*(m[2].toLowerCase()==='week'?7:1));
 else if(cut(/\son the (\d{1,2})(?:st|nd|rd|th)(?=[\s,])/i)){const n=day(today),mk=a=>new Date(n.getFullYear(),n.getMonth()+a,+m[1]);let x=mk(0);if(x.getDate()!==+m[1]||key(x)<today)x=mk(1);if(x.getDate()===+m[1])o.date=key(x)}
 const hm=(h,mi,ap)=>{h=+h;if(h>23||+mi>59)return'';ap=(ap||'').toLowerCase()[0];if(ap==='p'&&h<12)h+=12;else if(ap==='a'&&h===12)h=0;else if(!ap&&h>0&&h<8)h+=12;return p2(h)+':'+p2(mi||0)};
 if(cut(/\s(?:from |at )?(\d{1,2})(?:[:.](\d\d))? ?([ap]\.?m\.?)? ?(?:-|–|to|until|till) ?(\d{1,2})(?:[:.](\d\d))? ?([ap]\.?m\.?)(?=[\s,])/i)){o.time=hm(m[1],m[2],m[3]||m[6]);o.end=hm(m[4],m[5],m[6]);if(!m[3]&&o.time>o.end)o.time=hm(m[1],m[2],'a')}
 else if(cut(/\sfrom (\d{1,2})(?:[:.](\d\d))? ?(?:-|–|to|until|till) ?(\d{1,2})(?:[:.](\d\d))?(?=[\s,])/i)){o.time=hm(m[1],m[2]);o.end=hm(m[3],m[4])}
 else if(cut(/\s(?:at |by )?(\d{1,2})(?:[:.](\d\d))? ?([ap]\.?m\.?)(?=[\s,])/i)||cut(/\sat (\d{1,2})(?:[:.](\d\d))?(?=[\s,])/i))o.time=hm(m[1],m[2],m[3]);
 else if(cut(/\sat (?:noon|midday)(?=[\s,])/i))o.time='12:00';
 if(from){if(o.rep){const w=day(o.date).getDay();o.date=plus(from,(w-day(from).getDay()+7)%7)}else o.date=from}
 if(o.time&&!o.date)o.date=today;
 s=s.replace(/\s+/g,' ').replace(/\s+,/g,',').replace(/^[\s,-]+|[\s,-]+$/g,'').replace(/\s(on|at|by|for|is|is on|starts?)$/i,'');
 o.title=s?s[0].toUpperCase()+s.slice(1):text.trim();
 const verb=VERB.test(s);
 if(!asked&&!verb&&o.date&&(o.time||/\b(party|birthday|dinner|lunch|breakfast|brunch|drinks|appointment|dentist|doctor|gp|physio|swimming|soccer|recorder|class|lesson|concert|assembly|holiday|trip|flight|wedding|meeting|visit|playdate|bbq|picnic)\b/i.test(s)))o.kind='event';
 return o}
/* speech arrives as words, so turn "half past three" and "two packs" into the numbers the reader expects */
const NUM={one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12};
function spoken(t){const n='('+Object.keys(NUM).join('|')+'|\\d{1,2})',v=x=>NUM[x.toLowerCase()]||+x,R=(s,f)=>{t=t.replace(new RegExp(s,'gi'),f)};
 t=t.replace(/\s+/g,' ').trim();const h=t.length/2|0;if(t.length>9&&t.slice(0,h).trim().toLowerCase()===t.slice(h).trim().toLowerCase())t=t.slice(0,h).trim(); /* some iPhones repeat the whole phrase */
 R('\\bhalf past '+n+'\\b',(_,a)=>v(a)+':30');R('\\bquarter past '+n+'\\b',(_,a)=>v(a)+':15');R('\\bquarter to '+n+'\\b',(_,a)=>(v(a)-1||12)+':45');
 R('\\b(at|from|to|until|till|by) '+n+' (fifteen|thirty|forty[- ]five)\\b',(_,p,a,b)=>p+' '+v(a)+':'+({fifteen:15,thirty:30}[b.toLowerCase()]||45));
 R('\\bfrom '+n+' (?:to|until|till) '+n+'\\b',(_,a,b)=>'from '+v(a)+' to '+v(b));R('(\\d:\\d\\d) ?([ap])\\.? ?m\\b\\.?',(_,a,b)=>a+' '+b.toLowerCase()+'m');
 R('\\b(at|from|until|till) '+n+"(?: o'?clock)?(?=\\s|$|,)",(_,p,a)=>p+' '+v(a));R('(?<![:.\\d])\\b'+n+"(?: o'?clock)? ?([ap])\\.? ?m\\b\\.?",(_,a,b)=>v(a)+' '+b.toLowerCase()+'m');
 R('\\b'+n+' (?=(?:packs?|packets?|bags?|boxes|bottles?|cartons?|bunches|loaves|kilos?|litres?|tins?|cans?|dozen)\\b)',(_,a)=>v(a)+' ');
 return t.replace(/[.!?]+$/,'')}
if(typeof module!=="undefined")module.exports={spoken,read,on,missed,falls,plus,day,key};
