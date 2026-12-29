"use client";
import {useEffect,useState,type FormEvent} from "react";
import {useParams} from "next/navigation";
import Link from "next/link";
import {ArrowLeft,ShieldCheck,FileText,AlertTriangle,CheckCircle2} from "lucide-react";
import {Button} from "@/components/ui/button";
import {SOURCES,SOURCE_LABELS,MAX_BYTES,type Source,type PrivacyRecord,type PrivacyState,type PrivacyCommand} from "@/lib/privacy/model";
type State=PrivacyState&{signingConfigured:boolean;externalInference:false};
type Preview={record:PrivacyRecord;maskedText:string;counts:Record<string,number>;warnings:string[];externalInference:false};
const stamp=(v:string)=>new Date(v).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"});
export default function PrivacyPage(){
 const {id}=useParams<{id:string}>(),url="/api/workspaces/"+encodeURIComponent(id)+"/privacy";
 const [state,setState]=useState<State|null>(null),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [source,setSource]=useState<Source>("csv"),[raw,setRaw]=useState(""),[names,setNames]=useState(""),[preview,setPreview]=useState<Preview|null>(null),[ack,setAck]=useState(false);
 async function load(){setLoading(true);setError("");try{const res=await fetch(url,{cache:"no-store"});if(!res.ok){setState(null);setError((await res.json()).error);return;}setState(await res.json());}catch{setState(null);setError("Unable to load privacy receipts.");}finally{setLoading(false);}}
 useEffect(()=>{setState(null);setRaw("");setNames("");setPreview(null);setAck(false);setNotice("");void load();},[id]);
 async function call(c:PrivacyCommand){const res=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(c)});const body=await res.json();if(!res.ok)throw new Error(body.error??"Privacy request failed.");return body;}
 async function readFile(file:File|undefined){
   if(!file)return;setError("");setRaw("");
   if(file.size>MAX_BYTES||!(/\.(csv|txt)$/i.test(file.name))){setError("Select a UTF-8 CSV or TXT file no larger than 256 KiB.");return;}
   if(source==="csv"&&!/\.csv$/i.test(file.name)||source!=="csv"&&!/\.txt$/i.test(file.name)){setError("File type must match the selected classification.");return;}
   try{setRaw(new TextDecoder("utf-8",{fatal:true}).decode(await file.arrayBuffer()));}catch{setError("Invalid UTF-8 file.");}
 }
 async function scrub(e:FormEvent<HTMLFormElement>){
   e.preventDefault();setBusy(true);setError("");setNotice("");setAck(false);
   try{const result=await call({operation:"preview",source,raw,knownNames:names.split(/\r?\n/).map(s=>s.trim()).filter(Boolean)});setPreview(result);setRaw("");setNames("");setNotice("Masked preview created. Raw input and name list cleared from the form.");await load();}
   catch(e){setError(e instanceof Error?e.message:"Unable to scrub input.");}finally{setBusy(false);}
 }
 async function decide(decision:"approve"|"reject"|"simulate"){
   if(!preview||!ack||busy)return;setBusy(true);setError("");setNotice("");
   try{const result=await call({operation:"review",previewId:preview.record.id,expectedHash:preview.record.masked_hash,maskedText:preview.maskedText,decision,acknowledged:true});setPreview({...preview,record:result.record});setAck(false);setNotice(decision==="simulate"?"Simulation recorded. No external service was called.":decision==="approve"?"Exact preview reviewed. External inference remains disabled.":"Preview rejected.");await load();}
   catch(e){setError(e instanceof Error?e.message:"Unable to review.");setAck(false);}finally{setBusy(false);}
 }
 const expired=preview?new Date(preview.record.expires_at).getTime()<=Date.now():false;
 return <main className="dark min-h-screen bg-background text-foreground"><div className="mx-auto max-w-7xl px-5 py-8 sm:px-8">
 <header className="flex items-center justify-between"><Link href="/workspaces" className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft size={17}/> Client workspaces</Link><Link href={"/workspaces/"+id+"/skills"} className="text-sm text-amber-500">Prompt &amp; Skill Vault</Link></header>
 <div className="my-8"><div className="mb-2 flex items-center gap-2 text-amber-500"><ShieldCheck size={20}/> Privacy</div><h1 className="text-3xl font-bold">PII scrubber &amp; review</h1>{state&&<p className="mt-2 text-muted-foreground">{state.workspaceName}</p>}</div>
 <div className="mb-5 flex items-center gap-2 rounded-xl border border-amber-700/60 bg-amber-950/20 p-4 text-sm text-amber-200"><AlertTriangle size={18}/> Local processing only. Deterministic redaction is not guaranteed anonymity. External AI inference is disabled.</div>
 {error&&<p role="alert" className="my-3 rounded-lg border border-red-500 p-3 text-sm text-red-300">{error}</p>}
 {notice&&<p role="status" className="my-3 text-sm text-green-400">{notice}</p>}
 {loading&&<p role="status">Loading privacy controls…</p>}{!loading&&!state&&<Button variant="outline" onClick={load}>Retry</Button>}
 {state&&<>{!state.signingConfigured&&<p className="my-4 rounded-lg border border-border bg-card p-4 text-sm">Privacy review signing key is not configured. An authorized administrator must configure the matching private database and server keys before creating previews.</p>}
 <div className="grid gap-6 lg:grid-cols-[1fr_1fr]"><form className="space-y-4 rounded-xl border border-border bg-card p-5" onSubmit={scrub}><h2 className="text-lg font-semibold">Classified input</h2><label className="block text-sm">Source type<select className="mt-2 w-full rounded-lg border border-border bg-background p-2.5" value={source} onChange={e=>{setSource(e.target.value as Source);setRaw("");setNames("");setPreview(null);setAck(false);}}>{SOURCES.map(s=><option key={s} value={s}>{SOURCE_LABELS[s]}</option>)}</select></label>
 <label className="block text-sm"><span className="flex items-center gap-2"><FileText size={16}/> Upload {source==="csv"?"CSV":"TXT"}</span><input type="file" accept={source==="csv"?".csv,text/csv":".txt,text/plain"} className="mt-2 block w-full rounded-lg border border-border bg-background p-2 text-sm" onChange={e=>{const file=e.target.files?.[0];e.target.value="";void readFile(file);}}/></label>
 <label className="block text-sm">Or paste classified text<textarea required rows={8} value={raw} onChange={e=>setRaw(e.target.value)} className="mt-2 w-full rounded-lg border border-border bg-background p-3 text-sm"/></label>
 <label className="block text-sm">Additional known names (one per line)<textarea rows={3} value={names} onChange={e=>setNames(e.target.value)} className="mt-2 w-full rounded-lg border border-border bg-background p-3 text-sm"/></label>
 <div className="flex flex-wrap gap-2"><Button type="submit" disabled={busy||!state.signingConfigured||!raw.trim()}>Create masked preview</Button><Button type="button" variant="outline" onClick={()=>{setRaw("");setNames("");}}>Clear input</Button></div>
 <p className="text-xs text-muted-foreground">CSV or UTF-8 text, maximum 256 KiB. Raw input is not stored in the database. Upload filename is not transmitted.</p></form>
 <section className="space-y-4 rounded-xl border border-border bg-card p-5"><h2 className="text-lg font-semibold">Pre-send review</h2>{!preview?<p className="text-sm text-muted-foreground">Create a preview to inspect the masked document. Only metadata is retained in the receipt history.</p>:<>
 <div className="flex items-center justify-between gap-2"><p className="text-sm font-medium">{preview.record.redaction_count} redactions detected</p><span className="rounded-full bg-muted px-3 py-1 text-xs">{preview.record.status.replace("_"," ")}</span></div>
 <div className="flex flex-wrap gap-2">{Object.entries(preview.counts).map(([k,n])=><span key={k} className="rounded bg-muted px-2 py-1 text-xs">{k}: {n}</span>)}</div>
 <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-background p-4 text-sm">{preview.maskedText}</pre>
 {preview.warnings.map(w=><p key={w} className="text-xs text-muted-foreground">{w}</p>)}
 <p className="break-all text-xs text-muted-foreground">SHA-256: {preview.record.masked_hash}</p><p className="text-xs text-muted-foreground">Expires: {stamp(preview.record.expires_at)}</p>
 {expired?<p className="text-sm text-red-300">Preview expired. Create a new preview.</p>:(preview.record.status==="pending_review"||preview.record.status==="reviewed")&&<><label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1 accent-amber-500" checked={ack} onChange={e=>setAck(e.target.checked)}/> I reviewed this exact masked content for remaining sensitive or indirect identifiers.</label><div className="flex gap-2">{preview.record.status==="pending_review"?<><Button disabled={!ack||busy} onClick={()=>decide("approve")}><CheckCircle2 size={16}/> Approve review</Button><Button variant="outline" disabled={!ack||busy} onClick={()=>decide("reject")}>Reject</Button></>:<Button disabled={!ack||busy} onClick={()=>decide("simulate")}>Simulate pre-send gate</Button>}</div></>}
 <Button variant="outline" onClick={()=>{setPreview(null);setAck(false);}}>Discard local preview</Button></>}</section></div>
 <section className="mt-8"><h2 className="text-lg font-semibold">My privacy audit receipts</h2><p className="mt-1 text-sm text-muted-foreground">Latest 100 metadata records. No original or masked content is stored here.</p>{state.records.length===0?<p className="mt-3 rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">No review receipts.</p>:<div className="mt-3 overflow-x-auto rounded-xl border border-border bg-card"><table className="w-full text-left text-sm"><thead className="border-b border-border text-muted-foreground"><tr>{["Source","Created","Redactions","Status","Expires"].map(h=><th key={h} className="p-3 font-medium">{h}</th>)}</tr></thead><tbody>{state.records.map(r=><tr key={r.id} className="border-b border-border last:border-0"><td className="p-3">{SOURCE_LABELS[r.source_kind]}</td><td className="whitespace-nowrap p-3">{stamp(r.created_at)}</td><td className="p-3">{r.redaction_count}</td><td className="p-3">{r.status.replace("_"," ")}</td><td className="whitespace-nowrap p-3">{stamp(r.expires_at)}</td></tr>)}</tbody></table></div>}</section></>}
 </div></main>;
}
