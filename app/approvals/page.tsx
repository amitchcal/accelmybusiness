"use client";
import {useEffect,useState,type FormEvent} from "react";
import Link from "next/link";
import {ArrowLeft,ShieldCheck,Check,Clock,AlertTriangle,Inbox} from "lucide-react";
import {Button} from "@/components/ui/button";
import {ACTIONS,ACTION_LABELS,parseSubmission,type ActionType,type Approval,type ApprovalList,type Decision} from "@/lib/approvals/model";
const statuses=["all","pending","approved","rejected","simulated"] as const;
const label={pending:"Pending",approved:"Approved",rejected:"Rejected",simulated:"Simulated"};
const mayReview=(role:string|undefined)=>role==="owner"||role==="admin"||role==="manager";
const stamp=(value:string|null)=>value?new Date(value).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"}):"—";
export default function Approvals(){
 const [data,setData]=useState<ApprovalList|null>(null),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [filter,setFilter]=useState<typeof statuses[number]>("pending"),[scope,setScope]=useState("all"),[selected,setSelected]=useState<string|null>(null),[reviewed,setReviewed]=useState(false);
 const [draft,setDraft]=useState({workspace:"",action:"email_broadcast" as ActionType,target:"",before:"",after:""});
 const [requestKey,setRequestKey]=useState<string|null>(null);
 async function load(){setLoading(true);setError("");setReviewed(false);
   try{const res=await fetch("/api/approvals",{cache:"no-store"});if(!res.ok){setData(null);setError((await res.json()).error);return;}const result:ApprovalList=await res.json();setData(result);setDraft(d=>({...d,workspace:result.workspaces.some(w=>w.id===d.workspace)?d.workspace:(result.workspaces[0]?.id??"")}));}
   catch{setData(null);setError("Unable to load approvals.");}finally{setLoading(false);}
 }
 useEffect(()=>{void load();},[]);
 const entries=(data?.entries??[]).filter(x=>(filter==="all"||x.status===filter)&&(scope==="all"||x.workspace_id===scope));
 const active=data?.entries.find(x=>x.id===selected);
 const workspaceName=(id:string)=>data?.workspaces.find(w=>w.id===id)?.name??"Workspace";
 const reviewRole=active?data?.workspaces.find(w=>w.id===active.workspace_id)?.role:undefined;
 const canDecide=active?.action_type.startsWith("gbp_")?reviewRole==="owner":mayReview(reviewRole);
 function updateDraft<K extends keyof typeof draft>(k:K,v:typeof draft[K]){setDraft(d=>({...d,[k]:v}));setRequestKey(null);}
 async function submit(e:FormEvent<HTMLFormElement>){
   e.preventDefault();setBusy(true);setError("");setNotice("");
   const key=requestKey??crypto.randomUUID();setRequestKey(key);
   try{
     const amount=(value:string)=>/^\d+$/.test(value)?Number(value):NaN;
     const payload={targetRef:draft.target,before:draft.action==="change_budget"?amount(draft.before):draft.before,after:draft.action==="change_budget"?amount(draft.after):draft.after};
     const input=parseSubmission({requestKey:key,requiresApproval:true,actionType:draft.action,payload});
     const res=await fetch("/api/workspaces/"+draft.workspace+"/approvals",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(input)});
     const body=await res.json();if(!res.ok){setError(body.error);return;}
     setNotice("Action queued for human review.");setRequestKey(null);setDraft(d=>({...d,target:"",before:"",after:""}));setFilter("pending");setScope("all");setSelected(body.entry.id);await load();
   }catch(e){setError(e instanceof Error?e.message:"Unable to submit. Retry the same request.");}finally{setBusy(false);}
 }
 async function decide(entry:Approval,operation:Decision["operation"]){
   if(!reviewed||busy)return;
   setBusy(true);setError("");setNotice("");
   try{
     const body:Decision={operation,expectedHash:entry.payload_hash};
     const res=await fetch("/api/workspaces/"+entry.workspace_id+"/approvals/"+entry.id,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
     const result=await res.json();if(!res.ok){setError(result.error);setReviewed(false);return;}
     setData(d=>d?{...d,entries:d.entries.map(x=>x.id===entry.id?result.entry:x)}:d);
     setFilter("all");setReviewed(false);setNotice(operation==="simulate"?"Simulation recorded. No live action was sent.":operation==="approve"?"Approved. Live execution remains disabled.":"Rejected.");
   }catch{setError("Unable to process decision. Refresh before retrying.");setReviewed(false);}finally{setBusy(false);}
 }
 return <main className="dark min-h-screen bg-background text-foreground"><div className="mx-auto max-w-7xl px-5 py-8 sm:px-8">
 <header className="flex items-center justify-between"><Link href="/" className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft size={17}/> Agency dashboard</Link><Link href="/workspaces" className="text-sm text-amber-500 hover:underline">Client workspaces</Link></header>
 <div className="my-8"><div className="mb-2 flex items-center gap-2 text-amber-500"><ShieldCheck size={20}/> Governance</div><h1 className="text-3xl font-bold">Approval queue</h1><p className="mt-2 text-muted-foreground">Review proposed changes across your assigned client workspaces.</p></div>
 <div className="mb-6 flex items-center gap-3 rounded-xl border border-amber-700/60 bg-amber-950/20 p-4 text-sm text-amber-200"><AlertTriangle size={19}/> Simulation only. Live sending, publishing and budget changes are disabled.</div>
 {error&&<p role="alert" className="my-3 rounded-lg border border-red-500 p-3 text-sm text-red-300">{error}</p>}
 {notice&&<p role="status" className="my-3 text-sm text-green-400">{notice}</p>}
 {loading&&<p role="status">Loading approval queue…</p>}
 {!loading&&!data&&<Button variant="outline" onClick={load}>Retry</Button>}
 {data&&<><div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">{statuses.slice(1).map(s=><button key={s} type="button" onClick={()=>{setFilter(s);setSelected(null);setReviewed(false);}} className="rounded-xl border border-border bg-card p-4 text-left hover:border-amber-500"><p className="text-sm text-muted-foreground">{label[s as keyof typeof label]}</p><p className="mt-2 text-2xl font-bold">{data.entries.filter(x=>x.status===s).length}</p></button>)}</div>
 <div className="grid gap-6 lg:grid-cols-[1fr_1fr]"><section className="space-y-3"><div className="flex flex-wrap items-center gap-2"><h2 className="mr-auto text-lg font-semibold">Requests</h2><select aria-label="Filter workspace" className="max-w-52 rounded-lg border border-border bg-card p-2 text-sm" value={scope} onChange={e=>{setScope(e.target.value);setSelected(null);setReviewed(false);}}><option value="all">All workspaces</option>{data.workspaces.map(w=><option value={w.id} key={w.id}>{w.name}</option>)}</select><select aria-label="Filter status" className="rounded-lg border border-border bg-card p-2 text-sm" value={filter} onChange={e=>{setFilter(e.target.value as typeof filter);setSelected(null);setReviewed(false);}}>{statuses.map(s=><option key={s} value={s}>{s==="all"?"All statuses":label[s]}</option>)}</select><Button variant="outline" onClick={load} disabled={busy}>Refresh</Button></div>
 {entries.length===0?<div className="rounded-xl border border-border bg-card p-6 text-muted-foreground"><Inbox className="mb-2"/> No matching requests.</div>:entries.map(x=><button key={x.id} type="button" onClick={()=>{setSelected(x.id);setReviewed(false);}} className={"w-full rounded-xl border bg-card p-4 text-left "+(selected===x.id?"border-amber-500":"border-border hover:border-amber-500/50")}><div className="flex justify-between gap-2"><span className="font-medium">{ACTION_LABELS[x.action_type]}</span><span className="rounded-full bg-muted px-2 py-1 text-xs">{label[x.status]}</span></div><p className="mt-2 text-sm text-muted-foreground">{workspaceName(x.workspace_id)} · {x.payload_json.targetRef}</p><p className="mt-2 flex items-center gap-1 text-xs text-muted-foreground"><Clock size={13}/>{stamp(x.created_at)}</p></button>)}
 <p className="text-xs text-muted-foreground">Latest 200 requests, pending first.</p></section>
 <section className="rounded-xl border border-border bg-card p-5"><h2 className="text-lg font-semibold">Review request</h2>{!active?<p className="mt-3 text-sm text-muted-foreground">Select a request to inspect its exact proposed change.</p>:<div className="space-y-4"><div className="mt-3"><h3 className="text-xl font-semibold">{ACTION_LABELS[active.action_type]}</h3><p className="text-sm text-muted-foreground">{workspaceName(active.workspace_id)} · {label[active.status]}</p></div>
 <div className="grid gap-3 sm:grid-cols-2">{[["Before",active.payload_json.before],["After",active.payload_json.after]].map(([l,v])=><div key={l} className="min-w-0 rounded-lg border border-border bg-background p-3"><p className="mb-2 text-sm font-semibold">{l}</p><pre className="whitespace-pre-wrap break-words text-sm">{active.action_type==="change_budget"?new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR"}).format(Number(v)/100):String(v)||"(empty)"}</pre></div>)}</div>
 {active.action_type==="publish_ad"&&/^meta:[a-f0-9-]{36}$/.test(active.payload_json.targetRef)&&<Link href={"/workspaces/"+active.workspace_id+"/meta?plan="+encodeURIComponent(active.payload_json.targetRef.slice(5))} className="block text-sm text-amber-400 hover:underline">Inspect exact saved Meta campaign plan (compare SHA-256)</Link>}{active.action_type==="publish_ad"&&/^google:[a-f0-9-]{36}$/.test(active.payload_json.targetRef)&&<Link href={"/workspaces/"+active.workspace_id+"/google-ads?plan="+encodeURIComponent(active.payload_json.targetRef.slice(7))} className="block text-sm text-amber-400 hover:underline">Inspect exact saved Google Ads plan (compare SHA-256)</Link>}<details><summary className="cursor-pointer text-sm text-amber-500">Exact stored envelope / preview</summary><pre className="mt-2 whitespace-pre-wrap break-all rounded-lg bg-background p-3 text-xs">{active.diff_preview}{"\n\n"}{JSON.stringify(active.payload_json,null,2)}</pre></details>
 <div><p className="text-xs text-muted-foreground">SHA-256 payload hash</p><code className="break-all text-xs">{active.payload_hash}</code></div>
 <dl className="grid gap-2 text-xs"><div><dt className="text-muted-foreground">Requested by</dt><dd className="break-all">{active.requested_by} · {stamp(active.created_at)}</dd></div>{active.reviewed_by&&<div><dt className="text-muted-foreground">Reviewed by</dt><dd className="break-all">{active.reviewed_by} · {stamp(active.reviewed_at)}</dd></div>}{active.simulation_receipt&&<div><dt className="text-muted-foreground">Simulation receipt</dt><dd className="break-all">{active.simulation_receipt} · {stamp(active.simulated_at)}</dd></div>}</dl>
 {canDecide&&(active.status==="pending"||active.status==="approved")&&<><label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={reviewed} onChange={e=>setReviewed(e.target.checked)} className="mt-1 accent-amber-500"/> I reviewed this exact payload and its proposed change.</label><div className="flex flex-wrap gap-2">{active.status==="pending"?<><Button disabled={!reviewed||busy} onClick={()=>decide(active,"approve")}><Check size={16}/> Approve</Button><Button variant="outline" disabled={!reviewed||busy} onClick={()=>decide(active,"reject")}>Reject</Button></>:<Button disabled={!reviewed||busy} onClick={()=>decide(active,"simulate")}>Simulate execution</Button>}</div></>}
 {!canDecide&&<p className="text-sm text-muted-foreground">{active.action_type.startsWith("gbp_")?"Only the workspace owner can decide GBP requests.":"Only an owner, admin or manager can decide requests."}</p>}</div>}</section></div>
 {data.workspaces.length>0&&<form className="mt-8 max-w-3xl space-y-4 rounded-xl border border-border bg-card p-5" onSubmit={submit}><h2 className="text-lg font-semibold">Queue a proposed action</h2><p className="text-sm text-muted-foreground">Manual staging for testing the approval workflow. Do not enter customer contact details, credentials or secrets.</p><div className="grid gap-4 sm:grid-cols-2"><label className="text-sm">Workspace<select required className="mt-2 w-full rounded-lg border border-border bg-background p-2.5" value={draft.workspace} onChange={e=>updateDraft("workspace",e.target.value)}>{data.workspaces.map(w=><option value={w.id} key={w.id}>{w.name}</option>)}</select></label><label className="text-sm">Action<select className="mt-2 w-full rounded-lg border border-border bg-background p-2.5" value={draft.action} onChange={e=>updateDraft("action",e.target.value as ActionType)}>{ACTIONS.map(a=><option value={a} key={a}>{ACTION_LABELS[a]}</option>)}</select></label></div>
 <label className="block text-sm">Target reference<input required maxLength={80} pattern="[A-Za-z0-9_:-]+" placeholder="campaign-001" value={draft.target} onChange={e=>updateDraft("target",e.target.value)} className="mt-2 w-full rounded-lg border border-border bg-background p-2.5"/></label>
 {(["before","after"] as const).map(k=><label className="block text-sm" key={k}>{k==="before"?"Current value":"Proposed value"}{draft.action==="change_budget"?" (integer paise)":""}<textarea required={k==="after"||draft.action==="change_budget"} maxLength={4000} rows={3} className="mt-2 w-full rounded-lg border border-border bg-background p-2.5" value={draft[k]} onChange={e=>updateDraft(k,e.target.value)}/></label>)}<Button disabled={busy} type="submit">Queue for approval</Button></form>}</>}
 </div></main>;
}
