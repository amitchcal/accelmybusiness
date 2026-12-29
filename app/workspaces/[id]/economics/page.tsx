"use client";
import {useEffect,useState,type FormEvent} from "react";
import {useParams} from "next/navigation";
import Link from "next/link";
import {ArrowLeft,Calculator,AlertTriangle,Save,CheckCircle2} from "lucide-react";
import {Button} from "@/components/ui/button";
import {calculateSheet,parseDecimal,parseSheet,MAX_PAISE,type SheetInput,type SheetList,type Metrics} from "@/lib/economics/sheet";
const money=(paise:number|null)=>paise===null?"—":new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:2}).format(paise/100);
const multiple=(n:number|null)=>n===null?"—":n.toLocaleString("en-IN",{maximumFractionDigits:2})+"×";
const fields=[
 ["aov","Average order value (₹)","money"],["grossMargin","Gross margin (%)","pct"],
 ["fulfillment","Fulfillment cost / order (₹)","money"],["desiredProfit","Desired profit / customer (₹)","money"],
 ["gatewayFee","Payment gateway fee (%)","pct"],["rtoCost","Expected RTO cost / order (₹)","money"],
 ["closeRate","Lead-to-sale close rate (%)","pct"],["mediaSpend","Monthly media spend, before GST (₹)","money"],
 ["revenue","Monthly revenue (₹)","money"],["acquiredCustomers","Acquired customers","count"],
 ["lifetimeProfit","Lifetime gross profit / customer (₹), optional","optional"]
] as const;
const empty=Object.fromEntries([["campaignName",""],...fields.map(([k])=>[k,""])] as [string,string][]);
function fromForm(form:Record<string,string>):SheetInput{
 const data:Record<string,unknown>={campaignName:form.campaignName};
 for(const [k,,kind] of fields)data[k]=kind==="optional"&&form[k]===""?null:parseDecimal(form[k],kind==="pct"?10000:kind==="count"?10_000_000:MAX_PAISE,kind==="count"?0:2);
 return parseSheet(data);
}
function MetricPanel({m}:{m:Metrics|null}){
 const cards=m?[["Ad spend incl. 18% GST",money(m.gstInclusiveSpend)],["Maximum allowable cost",money(m.mac)],["Real cost per customer",money(m.realCpa)],["Break-even ROAS",multiple(m.breakEvenRoas)],["Marketing efficiency ratio",multiple(m.mer)],["LTV:CAC",multiple(m.ltvCac)],["Max net media CPA",money(m.maxNetMediaCpa)],["Max net lead cost",money(m.maxLeadCost)]]:[];
 return <section className="space-y-4"><h2 className="text-lg font-semibold">Calculated results</h2>{!m?<div className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">Enter all required inputs to calculate the results.</div>:<>
 <div className="grid grid-cols-2 gap-3">{cards.map(([label,value])=><div key={label} className={"rounded-xl border bg-card p-4 "+(label==="Real cost per customer"&&m.cpaExceedsMac?"border-red-500":"border-border")}><p className="text-xs text-muted-foreground">{label}</p><p className={"mt-2 text-xl font-bold "+(label==="Real cost per customer"&&m.cpaExceedsMac?"text-red-400":"")}>{value}</p></div>)}</div>
 {m.cpaExceedsMac&&<div role="alert" className="flex gap-2 rounded-lg border border-red-500 bg-red-950/50 p-3 text-sm text-red-300"><AlertTriangle size={18}/> CPA exceeds MAC. This campaign misses the target profit.</div>}
 {m.offerUnprofitable&&<div role="alert" className="rounded-lg border border-red-500 p-3 text-sm text-red-300">Costs and desired profit exceed gross contribution even before ad spend.</div>}
 {m.cpaExceedsMac===false&&!m.offerUnprofitable&&<p className="flex items-center gap-2 text-sm text-green-400"><CheckCircle2 size={17}/> CPA is within the allowable cost.</p>}
 {m.realCpa===null&&<p className="text-sm text-muted-foreground">CPA cannot be calculated without acquired customers.</p>}</>}</section>;
}
export default function EconomicsPage(){
 const {id}=useParams<{id:string}>();
 const url="/api/workspaces/"+encodeURIComponent(id)+"/economics";
 const [data,setData]=useState<SheetList|null>(null),[loading,setLoading]=useState(true),[form,setForm]=useState<Record<string,string>>(empty),[error,setError]=useState(""),[saving,setSaving]=useState(false),[notice,setNotice]=useState("");
 async function load(){setLoading(true);setError("");try{const res=await fetch(url,{cache:"no-store"});if(!res.ok){setData(null);setError((await res.json()).error);return;}setData(await res.json());}catch{setData(null);setError("Unable to load economics sheets.");}finally{setLoading(false);}}
 useEffect(()=>{setForm(empty);setData(null);setNotice("");void load();},[id]);
 let preview:Metrics|null=null,validation="";try{preview=calculateSheet(fromForm(form));}catch(e){if(form.campaignName&&fields.filter(([, ,kind])=>kind!=="optional").every(([k])=>form[k]!==""))validation=e instanceof Error?e.message:"Invalid inputs."; }
 async function save(e:FormEvent<HTMLFormElement>){
 e.preventDefault();setError("");setNotice("");let input:SheetInput;try{input=fromForm(form);}catch(e){setError(e instanceof Error?e.message:"Invalid inputs.");return;}
 setSaving(true);try{const res=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(input)});const body=await res.json();if(!res.ok){setError(body.error);return;}setData(d=>d?{...d,sheets:[body.sheet,...d.sheets].slice(0,100)}:d);setNotice("Calculation saved to this workspace.");}catch{setError("Unable to save. Reload history before retrying.");}finally{setSaving(false);}
 }
 function openSheet(x:SheetInput){const next:Record<string,string>={campaignName:x.campaignName};for(const [k,,kind] of fields)next[k]=x[k]===null?"":String(kind==="count"?x[k]:Number(x[k])/100);setForm(next);setError("");setNotice("");}
 return <main className="dark min-h-screen bg-background text-foreground"><div className="mx-auto max-w-7xl px-5 py-8 sm:px-8">
 <Link href="/workspaces" className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft size={17}/> Client workspaces</Link>
 <div className="my-8"><div className="mb-2 flex items-center gap-2 text-amber-500"><Calculator size={20}/> Governance</div><h1 className="text-3xl font-bold">Unit economics</h1>{data&&<p className="mt-2 text-muted-foreground">{data.workspaceName}</p>}</div>
 {loading&&<p role="status">Loading economics sheets…</p>}{error&&<p role="alert" className="my-3 rounded-lg border border-red-500 p-3 text-sm text-red-300">{error}</p>}
 {!loading&&!data&&<Button variant="outline" onClick={load}>Retry</Button>}
 {data&&<><div className="grid gap-7 lg:grid-cols-[1.1fr_1fr]"><form className="space-y-5 rounded-xl border border-border bg-card p-5" onSubmit={save}><h2 className="text-lg font-semibold">Campaign economics</h2><label className="block text-sm">Campaign or scenario name<input required maxLength={100} value={form.campaignName} onChange={e=>setForm({...form,campaignName:e.target.value})} className="mt-2 w-full rounded-lg border border-border bg-background p-2.5"/></label>
 <div className="grid gap-4 sm:grid-cols-2">{fields.map(([k,label,kind])=><label key={k} className="block text-sm">{label}<input type="text" inputMode={kind==="count"?"numeric":"decimal"} required={kind!=="optional"} value={form[k]} onChange={e=>setForm({...form,[k]:e.target.value})} className="mt-2 w-full rounded-lg border border-border bg-background p-2.5"/></label>)}</div>
 <p className="text-xs leading-relaxed text-muted-foreground">Gross margin excludes separately entered fulfillment, gateway and RTO costs. GST is a fixed 18% planning uplift on media spend; it is not a tax determination. MER uses gross media cost.</p>
 {validation&&<p role="alert" className="text-sm text-red-300">{validation}</p>}{data.canSave?<Button type="submit" disabled={saving||!preview}><Save size={16}/>{saving?"Saving…":"Save calculation"}</Button>:<p className="text-sm text-muted-foreground">Read-only role. Preview calculations without saving.</p>}
 {notice&&<p role="status" className="text-sm text-green-400">{notice}</p>}</form><MetricPanel m={preview}/></div>
 <section className="mt-9"><h2 className="text-lg font-semibold">Saved campaign calculations</h2><p className="mt-1 text-sm text-muted-foreground">Latest 100 immutable snapshots, including manually entered campaign scenarios.</p>
 {data.sheets.length===0?<p className="mt-4 rounded-xl border border-border bg-card p-5 text-muted-foreground">No calculations saved.</p>:<div className="mt-4 overflow-x-auto rounded-xl border border-border bg-card"><table className="w-full text-left text-sm"><thead className="border-b border-border text-muted-foreground"><tr>{["Campaign","Saved","MAC","Actual CPA","MER","Status",""].map((h,i)=><th key={i} className="whitespace-nowrap p-3 font-medium">{h}</th>)}</tr></thead><tbody>{data.sheets.map(s=><tr key={s.id} className="border-b border-border last:border-0"><td className="p-3 font-medium">{s.input_json.campaignName}</td><td className="whitespace-nowrap p-3">{new Date(s.created_at).toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata"})}</td><td className="p-3">{money(s.result_json.mac)}</td><td className={"p-3 "+(s.result_json.cpaExceedsMac?"font-bold text-red-400":"")}>{money(s.result_json.realCpa)}</td><td className="p-3">{multiple(s.result_json.mer)}</td><td className={"whitespace-nowrap p-3 "+(s.result_json.cpaExceedsMac||s.result_json.offerUnprofitable?"text-red-400":"")}>{s.result_json.offerUnprofitable?"Unprofitable offer":s.result_json.cpaExceedsMac===true?"Above MAC":s.result_json.cpaExceedsMac===false?"Within MAC":"No CPA"}</td><td className="p-3"><Button variant="outline" onClick={()=>openSheet(s.input_json)}>Load</Button></td></tr>)}</tbody></table></div>}</section></>}
 </div></main>;
}
