import {createHash} from "node:crypto";
import type {Input,Row,Field,MetricKey,Metric,Metrics,Finding,Fatigue,EventSample,Source,Platform} from "./model";
import {CHECKS,PLATFORMS,METRIC_LABELS} from "./model";
import {parsePerformance,parseFrequency,parseEvents,validateWindow} from "./csv";
type Fraction={n:bigint;d:bigint};
type Value={raw:Fraction|null;metric:Metric};
type Values=Record<MetricKey,Value>;
const order:MetricKey[]=["cpm","ctr","hook","hold","connect","lpCvr","cpl","cpa"];
const actions:Record<MetricKey,string>={
 cpm:"Review auction/placement mix, targeting eligibility and creative relevance; inspect delivery before making bid or budget decisions.",
 ctr:"Review search-term or audience relevance, message match and test a genuinely distinct creative or ad angle.",
 hook:"Review the opening three seconds and visual hook using the actual video and placement breakdown.",
 hold:"Review video pacing and continuity after the hook; compare scripts and edit the weak segment.",
 connect:"Test the actual destination load, redirects, mobile speed and tracking from an ad click.",
 lpCvr:"Inspect landing-page message match, offer clarity, form friction, consent and verified conversion events.",
 cpl:"Trace lead cost to click quality, landing conversion and actual CRM qualification; inspect the weakest upstream rate.",
 cpa:"Reconcile unique acquired customers, conversion lag, CRM close rate and all-in acquisition cost against the approved MAC."
};
const lowerBetter=(k:MetricKey)=>k==="cpm"||k==="cpl"||k==="cpa";
const frac=(n:bigint,d:bigint):Fraction=>({n,d});
const compare=(a:Fraction,b:Fraction)=>a.n*b.d-b.n*a.d;
const rounded=(a:Fraction,scale:number)=>Number((a.n*BigInt(scale)*2n+a.d)/(2n*a.d))/scale;
function total(rows:Row[],field:Field):bigint|null{if(!rows.length||rows.some(r=>r[field]===null))return null;return rows.reduce((acc,r)=>acc+BigInt(r[field]!),0n);}
function val(n:bigint|null,d:bigint|null,unit:Metric["unit"],factor=1n,denFactor=1n,rate=false):Value{
 const missing=n===null||d===null?"Missing input in at least one daily row.":d===0n?"Zero denominator; ratio undefined.":rate&&n>d?"Numerator exceeds denominator; verify cohort/attribution.":null;
 if(missing||n===null||d===null)return {raw:null,metric:{value:null,unit,reason:missing}};
 const raw=frac(n*factor,d*denFactor);return {raw,metric:{value:rounded(raw,unit==="paise"?1:10000),unit,reason:null}};
}
function values(rows:Row[]):Values{
 const t=Object.fromEntries(["spendPaise","impressions","clicks","video3s","video15s","landingViews","leads","customers"].map(f=>[f,total(rows,f as Field)])) as Record<Field,bigint|null>;
 const rate=(n:Field,d:Field):Value=>rows.some(r=>r[n]!==null&&r[d]!==null&&r[n]!>r[d]!)?{raw:null,metric:{value:null,unit:"percent",reason:"Daily numerator exceeds denominator; verify cohort/attribution."}}:val(t[n],t[d],"percent",100n,1n,true);
 return {cpm:val(t.spendPaise,t.impressions,"paise",1000n),ctr:rate("clicks","impressions"),hook:rate("video3s","impressions"),hold:rate("video15s","video3s"),connect:rate("landingViews","clicks"),lpCvr:rate("leads","landingViews"),cpl:val(t.spendPaise,t.leads,"paise"),cpa:val(t.spendPaise,t.customers,"paise",118n,100n)};
}
const publicMetrics=(v:Values):Metrics=>Object.fromEntries(order.map(k=>[k,v[k].metric])) as Metrics;
const text=(v:Metric)=>v.value===null?"unavailable":v.unit==="paise"?"₹"+(v.value/100).toFixed(2):v.value.toFixed(2)+(v.unit==="percent"?"%":"");
function relative(actual:Fraction,baseline:Fraction,worseHigher:boolean):number|null{
 if(baseline.n===0n)return null;const delta=compare(actual,baseline)*(worseHigher?1n:-1n);if(delta<=0n)return null;
 return Number(delta)/Number(baseline.n*actual.d);
}
function ranking(p:Platform,rows:Row[],window:{dates:string[]},source:Source){
 const all=values(rows),early=values(rows.filter(r=>window.dates.slice(0,3).includes(r.date))),late=values(rows.filter(r=>window.dates.slice(4).includes(r.date)));
 const findings:Finding[]=[];const push=(stage:MetricKey,score:number,detail:string,basis:Finding["basis"])=>findings.push({platform:p,stage,score,detail,action:actions[stage],basis});
 for(const k of order){
 const a=all[k],e=early[k],l=late[k];
 if(k==="cpl"||k==="cpa"){
 const limit=k==="cpl"?source.sheet.result_json.maxLeadCost:source.sheet.result_json.mac;const count=total(rows,k==="cpl"?"leads":"customers"),spend=total(rows,"spendPaise");
 if(count===0n&&spend!==null&&spend>0n){push(k,1000000,"Spend was recorded with zero reported "+(k==="cpl"?"leads":"customers")+"; cost per outcome is undefined, not zero.","zero_outcome");continue;}
 if(a.raw&&compare(a.raw,frac(BigInt(limit),1n))>0n){push(k,limit===0?1000000:relative(a.raw,frac(BigInt(limit),1n),true)??0,"Seven-day "+text(a.metric)+" exceeds the saved "+(k==="cpl"?"net lead-cost ceiling":"gross MAC")+" of ₹"+(limit/100).toFixed(2)+".","economics");continue;}
 }
 if(e.raw&&l.raw){
 const score=relative(l.raw,e.raw,lowerBetter(k));
 if(score!==null)push(k,score,"Days 5–7: "+text(l.metric)+" versus days 1–3: "+text(e.metric)+". Relative deterioration; not causal proof.","trend");
 }
 }
 findings.sort((a,b)=>b.score-a.score||order.indexOf(a.stage)-order.indexOf(b.stage));
 return {platform:p,adCount:new Set(rows.map(r=>r.ad)).size,metrics:publicMetrics(all),early:publicMetrics(early),late:publicMetrics(late),findings,weakest:findings[0]??null,missing:order.filter(k=>all[k].raw===null),spendPaise:Number(total(rows,"spendPaise")??0n)};
}
function fatigueFor(rows:Row[],window:{dates:string[]},frequency:number|null):Fatigue{
 const r=rows[0],early=values(rows.filter(r=>window.dates.slice(0,3).includes(r.date))),late=values(rows.filter(r=>window.dates.slice(4).includes(r.date)));
 const out={platform:r.platform,ad:r.ad,frequency,earlyCtr:early.ctr.metric.value,lateCtr:late.ctr.metric.value,earlyCpm:early.cpm.metric.value,lateCpm:late.cpm.metric.value};
 if(r.audience==="warm")return {...out,status:"not_applicable",reason:"Only cold ads are assessed."};
 if(r.audience!=="cold")return {...out,status:"unknown",reason:"Audience not classified as cold."};
 if(frequency===null)return {...out,status:"unknown",reason:"Exact seven-day aggregate frequency not supplied; daily frequencies are not additive."};
 if(frequency<=3)return {...out,status:"not_flagged",reason:"Seven-day frequency is not greater than 3."};
 if(!early.ctr.raw||!late.ctr.raw||!early.cpm.raw||!late.cpm.raw)return {...out,status:"unknown",reason:"Frequency exceeds 3 but CTR/CPM trend cannot be measured."};
 const flag=compare(late.ctr.raw,early.ctr.raw)<0n&&compare(late.cpm.raw,early.cpm.raw)>0n;
 return {...out,status:flag?"flagged":"not_flagged",reason:flag?"Frequency >3, falling weighted CTR and rising weighted CPM (days 5–7 vs 1–3).":"Not all three fatigue conditions are met."};
}
export function dedup(samples:EventSample[]){
 const byAlias=new Map<string,EventSample[]>();for(const s of samples)byAlias.set(s.alias,[...(byAlias.get(s.alias)??[]),s]);
 const pairs=[...byAlias].map(([alias,list])=>{const browser=list.filter(s=>s.source==="browser"),server=list.filter(s=>s.source==="server"),names=[...new Set(list.map(s=>s.event))];const paired=browser.length===1&&server.length===1&&names.length===1;
 return {alias,names,browser:browser.length,server:server.length,status:paired?"matched":"review_required",reason:paired?"One browser and one server record share the same occurrence alias and event name.":names.length!==1?"Event name mismatch for the same occurrence alias.":browser.length>1||server.length>1?"Multiple records from the same source; inspect retries/duplicate firing.":"Missing counterpart; inspect tracking setup."};});
 return {status:!pairs.length?"unknown":pairs.every(p=>p.status==="matched")?"sample_matched":"review_required",pairs};
}
export function buildDiagnostics(x:Input,source:Source){
 const rows=[...parsePerformance(x.metaCsv,"meta"),...parsePerformance(x.googleCsv,"google")],frequency=parseFrequency(x.frequencyCsv),events=parseEvents(x.eventCsv),window=validateWindow(rows,frequency);
 const platforms=PLATFORMS.filter(p=>rows.some(r=>r.platform===p)).map(p=>ranking(p,rows.filter(r=>r.platform===p),window,source));
 const observedSpend=platforms.reduce((s,p)=>s+p.spendPaise,0);
 if(x.businessMediaPaise!==null&&x.businessMediaPaise<observedSpend)throw Error("All-channel business media spend cannot be below the imported net media spend.");
 const mer=x.businessMediaPaise===null||x.businessRevenuePaise===null?{value:null,unit:"ratio",reason:"All-channel business revenue and net paid media spend were not provided."}:val(BigInt(x.businessRevenuePaise),BigInt(x.businessMediaPaise),"ratio",100n,118n).metric;
 const frequencyMap=new Map(frequency.map(f=>[f.platform+":"+f.ad,f.frequencyMilli/1000]));
 const fatigue=[...window.groups].map(([k,g])=>fatigueFor(g,window,frequencyMap.get(k)??null));
 const findings=platforms.flatMap(p=>p.findings).sort((a,b)=>b.score-a.score||order.indexOf(a.stage)-order.indexOf(b.stage)||a.platform.localeCompare(b.platform));
 const tracking={checks:CHECKS.map(c=>({...c,state:x.checks[c.id]})),dedup:dedup(events)};
 const flagged=fatigue.filter(f=>f.status==="flagged");
 const recommendations:{stage:string;action:string;evidence:string}[]=[];
 if(findings.length){const f=findings[0];recommendations.push({stage:f.platform+" / "+METRIC_LABELS[f.stage],action:f.action,evidence:f.detail});}
 if(tracking.checks.some(c=>c.state==="fail")||tracking.dedup.status==="review_required")recommendations.push({stage:"Tracking QA",action:"Resolve the failed checklist or sample event-pair issue and repeat controlled test events before trusting conversion metrics.",evidence:"Reviewer-reported failure or mismatched local sample; live platform verification pending."});
 if(flagged.length&&recommendations.length<3)recommendations.push({stage:"Creative fatigue",action:"Review flagged cold ads and prepare distinct creative tests; validate delivery and avoid automatic budget changes.",evidence:flagged.map(f=>f.platform+":"+f.ad).join(", ")});
 for(const f of findings.slice(1))if(recommendations.length<3&&!recommendations.some(a=>a.stage===f.platform+" / "+METRIC_LABELS[f.stage]))recommendations.push({stage:f.platform+" / "+METRIC_LABELS[f.stage],action:f.action,evidence:f.detail});
 if(!recommendations.length)recommendations.push({stage:"Evidence gap",action:"Verify missing metrics, tracking and CRM outcomes; compare another consistent window before making changes.",evidence:"No measurable deterioration or benchmark breach based on the supplied data."});
 const body={ruleVersion:1,start:window.start,end:window.end,source:{id:source.sheet.id,hash:source.economicsHash,macPaise:source.sheet.result_json.mac,maxLeadCostPaise:source.sheet.result_json.maxLeadCost},platforms,mer,fatigue,tracking,weakest:findings[0]??null,recommendations:recommendations.slice(0,3),limitations:["Separate platform cohorts; attributed leads/customers are not summed across platforms.","Early vs late compares days 1–3 and 5–7, not a prior-week trend or causal diagnosis.","MAC and MER use the existing economics model's 18% GST assumption; verify actual tax basis.","Unknown or absent metrics are not imputed; only manually inspected QA assertions and local sample aliases.","No live tracking or platform verification."],autoSpendAllowed:false,externalInference:false,rawDataPersisted:false};
 return {...body,reportHash:createHash("sha256").update(JSON.stringify({body,rows,frequency,events,checks:x.checks,businessRevenuePaise:x.businessRevenuePaise,businessMediaPaise:x.businessMediaPaise})).digest("hex")};
}
export type Report=ReturnType<typeof buildDiagnostics>;
