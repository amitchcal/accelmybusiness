"use client";
import {useEffect,useState,use, type FormEvent} from "react";
import Link from "next/link";
import {Search,ArrowLeft} from "lucide-react";
import {Button} from "@/components/ui/button";
import {initialObservations,type Access,type Evidence,type Input,type Observation,type Vitals} from "@/lib/seo/model";
import type {Report} from "@/lib/seo/engine";
import type {Receipt} from "@/lib/seo/sign";
const field="block w-full mt-1 rounded-lg border border-border bg-background p-2 text-sm";
const card="rounded-xl border border-border bg-card p-5";
type State=Access&{reviewConfigured:boolean;canReview:boolean;crawlHosts:string[]};
const initial=():Evidence=>({status:null,html:null,robotsStatus:null,robots:null,xRobots:null});
const labels={noJs:"Essential text verified in JS-disabled browser",indexed:"URL verified as indexed in Search Console",citations:"AI answer citation verified",authority:"Author/business identity and supporting evidence verified"};
const download=(text:string)=>{const u=URL.createObjectURL(new Blob([text],{type:"text/plain;charset=utf-8"}));const a=document.createElement("a");a.href=u;a.download="seo-geo-reviewed-report.txt";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);};
export default function Seo({params}:{params:Promise<{id:string}>}){
 const {id}=use(params);const api="/api/workspaces/"+id+"/seo";
 const [state,setState]=useState<State|null>(null),[error,setError]=useState(""),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
 const [url,setUrl]=useState(""),[mode,setMode]=useState<Input["mode"]>("snapshot"),[e,setEvidence]=useState<Evidence>(initial),[obs,setObs]=useState<Input["observations"]>(initialObservations),[ack,setAck]=useState(false),[reviewAck,setReviewAck]=useState(false);
 const [vitals,setVitals]=useState(false),[source,setSource]=useState<Vitals["source"]>("CrUX"),[date,setDate]=useState(""),[scope,setScope]=useState<Vitals["scope"]>("url"),[device,setDevice]=useState<Vitals["device"]>("mobile"),[lcp,setLcp]=useState(""),[inp,setInp]=useState(""),[cls,setCls]=useState("");
 const [report,setReport]=useState<Report|null>(null),[receipt,setReceipt]=useState<Receipt|null>(null),[exported,setExported]=useState<string|null>(null);
 function changed(){setReport(null);setReceipt(null);setExported(null);setReviewAck(false);setError("");}
 useEffect(()=>{let alive=true;setLoading(true);setState(null);changed();fetch(api,{cache:"no-store"}).then(async r=>{const b=await r.json();if(!r.ok)throw Error(b.error);if(alive)setState(b);}).catch(e=>alive&&setError(e.message)).finally(()=>alive&&setLoading(false));return ()=>{alive=false;};},[api]);
 async function command(body:unknown){const r=await fetch(api,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});const b=await r.json();if(!r.ok)throw Error(b.error??"Audit failed.");return b;}
 async function run(ev:FormEvent){ev.preventDefault();changed();setBusy(true);try{
   const num=(x:string)=>x.trim()===""?null:Number(x);
   const input:Input={url,mode,acknowledged:true,evidence:mode==="snapshot"?e:null,observations:obs,vitals:vitals?{source,date,scope,device,lcpMs:num(lcp),inpMs:num(inp),cls:num(cls)}:null};
   const b=await command({operation:"audit",input});setReport(b.report);setReceipt(b.receipt);
 }catch(e){setError(e instanceof Error?e.message:"Audit failed.");}finally{setBusy(false);}}
 async function review(){if(!report||!receipt||!reviewAck)return;setBusy(true);setError("");try{const b=await command({operation:"review",report,receipt,acknowledged:true});setExported(b.reportText);}catch(e){setError(e instanceof Error?e.message:"Review failed.");}finally{setBusy(false);}}
 const setE=(patch:Partial<Evidence>)=>{setEvidence(prev=>({...prev,...patch}));changed();};
 return <main className="min-h-screen bg-background text-foreground"><div className="mx-auto max-w-6xl p-5 sm:p-8">
 <Link href="/workspaces" className="flex items-center gap-2 text-sm text-muted-foreground"><ArrowLeft size={17}/> Client workspaces</Link>
 <header className="my-8"><Search className="text-amber-500 mb-2"/><h1 className="text-3xl font-bold">Technical SEO &amp; AI-crawler audit</h1>{state&&<p className="mt-2 text-muted-foreground">{state.workspaceName}</p>}</header>
 <p className="text-sm border border-amber-700/60 bg-amber-950/20 rounded-lg p-4 text-amber-200">Single-page, evidence-based audit. Use only authorized public website content. No site changes, external AI or raw evidence storage. Human review is required before client report export.</p>
 {error&&<p role="alert" className="my-3 rounded-lg border border-red-500 p-3 text-sm text-red-300">{error}</p>}{loading&&<p role="status">Loading workspace…</p>}
 {state&&<form className={card+" mt-5 space-y-5"} onSubmit={run}><fieldset disabled={busy} className="space-y-5">
 <label className="block text-sm">Public HTTPS page URL<input className={field} type="url" required value={url} placeholder="https://your-client-domain.com/" onChange={ev=>{setUrl(ev.target.value);changed();}}/></label>
 <label className="block text-sm">Evidence source<select className={field} value={mode} onChange={ev=>{setMode(ev.target.value as Input["mode"]);changed();}}><option value="snapshot">Public response snapshots (manual)</option><option value="crawl" disabled={!state.crawlHosts.length}>Authorized live crawler</option></select></label>
 {mode==="crawl"?<p className="text-xs text-muted-foreground">Approved hosts: {state.crawlHosts.join(", ")}. Fetches robots.txt and the requested page at most; no redirects, no private IPs.</p>:<div className="grid gap-4 sm:grid-cols-2">
 <label className="text-sm">Observed page HTTP status<select className={field} value={e.status??""} onChange={ev=>setE({status:ev.target.value?Number(ev.target.value):null,html:null,xRobots:null})}><option value="">Unknown</option>{[200,301,302,307,308,401,403,404,410,429,500,503].map(v=><option key={v}>{v}</option>)}</select></label>
 <label className="text-sm">Observed robots.txt HTTP status<select className={field} value={e.robotsStatus??""} onChange={ev=>setE({robotsStatus:ev.target.value?Number(ev.target.value):null,robots:null})}><option value="">Unknown</option>{[200,301,302,401,403,404,410,429,500,503].map(v=><option key={v}>{v}</option>)}</select></label>
 <label className="text-sm">Raw public HTML<textarea className={field} rows={5} disabled={e.status!==200} value={e.html??""} maxLength={500000} onChange={ev=>setE({html:ev.target.value||null})}/></label>
 <label className="text-sm">robots.txt response<textarea className={field} rows={5} disabled={e.robotsStatus!==200} value={e.robots??""} maxLength={100000} onChange={ev=>setE({robots:ev.target.value})}/><span className="text-xs text-muted-foreground">Blank means unknown unless entered as an observed empty response.</span></label>
 <label className="text-sm">X-Robots-Tag response header<input className={field} disabled={e.status!==200} value={e.xRobots??""} maxLength={2000} onChange={ev=>setE({xRobots:ev.target.value})}/></label><label className="flex items-center gap-2 text-sm"><input type="checkbox" disabled={e.status!==200} checked={e.xRobots===""} onChange={ev=>setE({xRobots:ev.target.checked?"":null})}/> Confirm header absent (observed)</label>
 </div>}
 <section><h2 className="font-semibold">Independent evidence</h2><p className="text-xs text-muted-foreground mt-1">Only mark yes/no after actual inspection. Unknown is not a failure.</p><div className="grid gap-3 sm:grid-cols-2 mt-3">{(Object.keys(labels) as (keyof typeof labels)[]).map(k=><label key={k} className="text-sm">{labels[k]}<select className={field} value={obs[k]} onChange={ev=>{setObs(v=>({...v,[k]:ev.target.value as Observation}));changed();}}><option>unknown</option><option>yes</option><option>no</option></select></label>)}</div></section>
 <section><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={vitals} onChange={ev=>{setVitals(ev.target.checked);changed();}}/> Supply Core Web Vitals p75 field data</label>{vitals&&<div className="mt-3 grid gap-3 sm:grid-cols-3">
 <label className="text-sm">Field source<select className={field} value={source} onChange={ev=>{setSource(ev.target.value as Vitals["source"]);changed();}}>{["CrUX","Search Console","Other field data"].map(v=><option key={v}>{v}</option>)}</select></label>
 <label className="text-sm">Measurement date<input type="date" required className={field} value={date} onChange={ev=>{setDate(ev.target.value);changed();}}/></label>
 <label className="text-sm">Scope<select className={field} value={scope} onChange={ev=>{setScope(ev.target.value as Vitals["scope"]);changed();}}><option>url</option><option>origin</option></select></label>
 <label className="text-sm">Device<select className={field} value={device} onChange={ev=>{setDevice(ev.target.value as Vitals["device"]);changed();}}><option>mobile</option><option>desktop</option></select></label>
 {([["LCP (ms)",lcp,setLcp],["INP (ms)",inp,setInp],["CLS",cls,setCls]] as const).map(([label,value,set])=><label key={label} className="text-sm">{label}<input className={field} inputMode="decimal" value={value} onChange={ev=>{set(ev.target.value);changed();}} placeholder="Unknown"/></label>)}
 </div>}</section>
 <label className="flex gap-2 text-sm items-start"><input type="checkbox" required checked={ack} onChange={ev=>{setAck(ev.target.checked);changed();}}/> I am authorized to audit this public URL. The snapshots contain no private customer data or credentials, and supplied observations are accurate to the best of my knowledge.</label>
 <Button type="submit" disabled={!ack||busy}>{busy?"Auditing…":"Run audit"}</Button>
 </fieldset></form>}
 {report&&<section className="mt-7 space-y-4">
 <article className={card}><h2 className="font-semibold text-xl">Audit draft</h2><p className="text-sm mt-2 break-all">{report.url}</p><p className="text-xs text-muted-foreground mt-1 break-all">Evidence SHA-256: {report.evidenceHash}</p><div className="grid gap-3 sm:grid-cols-4 mt-4">{report.pillars.map(p=><div key={p.pillar} className="rounded-lg border border-border p-3"><p className="text-sm">{p.pillar}</p><p className="text-2xl font-bold mt-1">{p.score===null?"Unknown":p.score+"%"}</p><p className="text-xs text-muted-foreground">Coverage {p.known}/{p.total}</p></div>)}</div></article>
 <article className={card}><h2 className="font-semibold text-lg">Do these 5 things first</h2>{!report.priorities.length&&<p className="text-sm mt-2">No outstanding findings in the supplied evidence.</p>}{report.priorities.map((f,i)=><div className="mt-3 border-t border-border pt-3" key={f.id}><p className="font-medium">{i+1}. {f.title} · {f.severity} ({f.state})</p><p className="text-sm mt-1">{f.action}</p><p className="text-xs text-muted-foreground mt-1">{f.evidence}</p></div>)}</article>
 <article className={card}><h2 className="font-semibold">All findings</h2>{report.findings.map(f=><div key={f.id} className="mt-3 border-t border-border pt-3"><div className="flex flex-wrap justify-between gap-2"><p className="font-medium text-sm">{f.title}</p><p className={f.state==="issue"?"text-red-300 text-xs":f.state==="unknown"?"text-amber-300 text-xs":"text-green-300 text-xs"}>{f.severity} · {f.state}</p></div><p className="text-sm mt-1">{f.evidence}</p><p className="text-xs text-muted-foreground mt-1">{f.action}</p></div>)}</article>
 <article className={card}><h2 className="font-semibold">Review before client delivery</h2><ul className="list-disc pl-4 text-xs text-muted-foreground mt-3 space-y-1">{report.limitations.map(v=><li key={v}>{v}</li>)}</ul>
 {!state?.reviewConfigured?<p className="mt-4 text-sm text-amber-300">Review is disabled until the server signing key is configured.</p>:!state.canReview?<p className="mt-4 text-sm text-amber-300">An owner, admin or manager must review. Ask them to run the audit in their session.</p>:<><label className="flex gap-2 text-sm items-start mt-4"><input type="checkbox" disabled={busy} checked={reviewAck} onChange={ev=>{setReviewAck(ev.target.checked);setExported(null);}}/> I reviewed this exact report and checked that unresolved observations and limitations are disclosed to the client.</label><Button className="mt-3" disabled={busy||!reviewAck||!receipt} onClick={()=>void review()}>Verify review and prepare report</Button>{exported&&<Button className="ml-2 mt-3" variant="outline" onClick={()=>download(exported)}>Download reviewed report</Button>}</>}
 </article></section>}
 </div></main>;
}
