import {parseDecimal,MAX_PAISE} from "../economics/sheet";
import {PLATFORMS,EVENT_NAMES,FIELDS,type Row,type Field,type Platform,type Frequency,type EventSample} from "./model";
// Strict RFC-like parser: commas, doubled quotes, CRLF/BOM supported. No embedded newlines in fields.
export function csvRows(s:string):string[][]{
 s=s.replace(/^\uFEFF/,"");if(!s.trim())return [];
 const rows:string[][]=[];let row:string[]=[],cell="",quoted=false,closed=false;
 const endCell=()=>{row.push(cell);cell="";closed=false;};
 const endRow=()=>{endCell();if(row.some(v=>v.trim()))rows.push(row);row=[];};
 for(let i=0;i<s.length;i++){const c=s[i];
 if(quoted){if(c==='"'){if(s[i+1]==='"'){cell+='"';i++;}else{quoted=false;closed=true;}}else if(c==="\n"||c==="\r")throw Error("Embedded newlines in CSV fields are not supported.");else cell+=c;continue;}
 if(c===","){endCell();continue;}if(c==="\n"||c==="\r"){if(c==="\r"&&s[i+1]==="\n")i++;endRow();continue;}
 if(closed)throw Error("Unexpected text after a quoted CSV field.");
 if(c==='"'){if(cell)throw Error("Invalid quote in CSV field.");quoted=true;}else cell+=c;
 }
 if(quoted)throw Error("Unclosed CSV quotation.");if(cell||row.length||closed)endRow();
 if(rows.length>1000)throw Error("CSV exceeds 1000 records.");
 if(rows.some(r=>r.length!==rows[0].length))throw Error("CSV rows must have the same number of columns.");
 return rows;
}
const dateRx=/^20[0-9]{2}-[0-9]{2}-[0-9]{2}$/;
export function day(s:string){if(!dateRx.test(s))throw Error("Dates must use YYYY-MM-DD.");const n=Date.parse(s+"T00:00:00Z");if(!Number.isFinite(n)||new Date(n).toISOString().slice(0,10)!==s)throw Error("Invalid calendar date.");return n/86400000;}
const key=(v:string)=>v.trim().toLowerCase().replace(/[ _-]+/g," ");
const aliasRx=/^A[1-9][0-9]{0,4}$/;
const eventAliasRx=/^E[1-9][0-9]{0,4}$/;
function table(s:string,map:Record<string,string>,required:string[]){
 const r=csvRows(s);if(!r.length)return [];
 const fields=r[0].map(k=>Object.hasOwn(map,key(k))?map[key(k)]:undefined);if(fields.some(k=>!k)||new Set(fields).size!==fields.length||!required.every(k=>fields.includes(k)))throw Error("Invalid CSV columns. Use the provided template or the documented exact aliases; remove private/extra columns.");
 return r.slice(1).map(row=>Object.fromEntries(fields.map((f,i)=>[f,row[i].trim()])));
}
const headers:Record<string,string>={"date":"date","day":"date","ad alias":"ad","audience":"audience","spend inr":"spendPaise","amount spent (inr)":"spendPaise","cost (inr)":"spendPaise","impressions":"impressions","link clicks":"clicks","3 second video plays":"video3s","video 3s":"video3s","15 second video plays":"video15s","video 15s":"video15s","landing page views":"landingViews","leads":"leads","customers":"customers"};
function opt(v:string|undefined,money=false):number|null{if(v===undefined||v==="")return null;if(money)return parseDecimal(v,MAX_PAISE);if(!/^\d{1,10}$/.test(v)||Number(v)>1000000000)throw Error("Counts must be nonnegative whole numbers up to 1 billion; leave missing data blank.");return Number(v);}
export function parsePerformance(s:string,platform:Platform):Row[]{
 const map=platform==="google"?{...headers,clicks:"clicks"}:headers;
 const rows=table(s,map,["date","ad","audience","spendPaise","impressions"]);
 if(s.trim()&&!rows.length)throw Error("A supplied platform CSV must contain data rows.");
 return rows.map(o=>{
 day(o.date);if(!aliasRx.test(o.ad)||!["cold","warm","unknown"].includes(o.audience))throw Error("Use opaque ad aliases A1 to A99999, and cold/warm/unknown audiences.");
 const fields=Object.fromEntries(FIELDS.map(f=>[f,opt(o[f],f==="spendPaise")])) as Record<Field,number|null>;
 if(fields.spendPaise===null||fields.impressions===null)throw Error("Spend and impressions are required on every daily row, including explicit zeros.");
 return {platform,date:o.date,ad:o.ad,audience:o.audience as Row["audience"],...fields};
 });
}
export function parseFrequency(s:string):Frequency[]{
 const r=table(s,{"platform":"platform","ad alias":"ad","window start":"start","window end":"end","frequency":"frequency"},["platform","ad","start","end","frequency"]);
 return r.map(o=>{if(!PLATFORMS.includes(o.platform as Platform)||!aliasRx.test(o.ad)||!/^\d{1,4}(?:\.\d{1,3})?$/.test(o.frequency)||day(o.end)-day(o.start)!==6)throw Error("Frequency must be a platform-provided 7-day aggregate for the exact window, up to three decimals.");
 const [w,f=""]=o.frequency.split(".");return {platform:o.platform as Platform,ad:o.ad,start:o.start,end:o.end,frequencyMilli:Number(w)*1000+Number(f.padEnd(3,"0"))};});
}
export function parseEvents(s:string):EventSample[]{
 const r=table(s,{"event name":"event","event alias":"alias","source":"source"},["event","alias","source"]);
 if(r.length>200)throw Error("Maximum 200 redacted test event rows.");
 return r.map(o=>{if(!EVENT_NAMES.includes(o.event as typeof EVENT_NAMES[number])||!eventAliasRx.test(o.alias)||!["browser","server"].includes(o.source))throw Error("Use only supported test event names, local E1 to E99999 aliases and browser/server. Do not paste raw event IDs.");return {event:o.event,alias:o.alias,source:o.source as EventSample["source"]};});
}
export const TEMPLATES={
 performance:"date,ad_alias,audience,spend_inr,impressions,link_clicks,video_3s,video_15s,landing_page_views,leads,customers\r\n",
 frequency:"platform,ad_alias,window_start,window_end,frequency\r\n",
 events:"event_name,event_alias,source\r\n"
};
export function validateWindow(rows:Row[],frequency:Frequency[]){
 if(!rows.length||rows.length>560)throw Error("Provide 7 complete daily rows per ad, at most 80 ads across platforms.");
 const dates=[...new Set(rows.map(r=>r.date))].sort();if(dates.length!==7||day(dates[6])-day(dates[0])!==6)throw Error("Use the same seven consecutive calendar dates across all supplied platforms.");
 const groups=new Map<string,Row[]>();for(const r of rows){const k=r.platform+":"+r.ad;groups.set(k,[...(groups.get(k)??[]),r]);}
 for(const g of groups.values())if(g.length!==7||new Set(g.map(r=>r.date)).size!==7||new Set(g.map(r=>r.audience)).size!==1)throw Error("Every ad alias needs exactly one row on each of the seven dates and a consistent audience. Do not silently fill missing dates with zero.");
 const seen=new Set<string>();for(const f of frequency){const k=f.platform+":"+f.ad;if(seen.has(k)||!groups.has(k)||f.start!==dates[0]||f.end!==dates[6])throw Error("Frequency rows must match one existing ad and the exact 7-day window, without duplicates.");seen.add(k);}
 return {start:dates[0],end:dates[6],dates,groups};
}
