"use client";
import { useEffect,useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, Building2, LockKeyhole, LogOut, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Workspace } from "@/lib/workspaces/http";
const labels={owner:"Owner",admin:"Admin",manager:"Manager",editor:"Editor",client_viewer:"Client viewer"};
export default function Workspaces(){
 const [state,setState]=useState<"loading"|"login"|"ready"|"offline">("loading");
 const [items,setItems]=useState<Workspace[]>([]),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const [editing,setEditing]=useState<string|null>(null),[name,setName]=useState("");
 async function load(){
   setError("");
   try{
     const res=await fetch("/api/workspaces",{cache:"no-store"});
     if(res.status===401){setItems([]);setState("login");return;}
     if(!res.ok){setItems([]);setState("offline");return;}
     setItems((await res.json()).workspaces);setState("ready");
   }catch{setItems([]);setState("offline");}
 }
 useEffect(()=>{void load();},[]);
 async function signIn(e:FormEvent<HTMLFormElement>){
   e.preventDefault();setBusy(true);setError("");
   const form=e.currentTarget;const values=new FormData(form);
   try{const res=await fetch("/api/auth/session",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email:values.get("email"),password:values.get("password")})});
     form.reset();if(!res.ok){setError((await res.json()).error);return;}await load();
   }catch{setError("Unable to sign in.");}finally{setBusy(false);}
 }
 async function signOut(){
   setBusy(true);try{const res=await fetch("/api/auth/session",{method:"DELETE"});if(!res.ok)throw new Error();setItems([]);setEditing(null);setError("");setState("login");}catch{setError("Sign-out failed. Retry.");}finally{setBusy(false);}
 }
 async function rename(e:FormEvent<HTMLFormElement>,id:string){
   e.preventDefault();setBusy(true);setError("");
   try{const res=await fetch("/api/workspaces/"+id,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({name})});
     if(!res.ok){setError((await res.json()).error);return;}setEditing(null);await load();
   }catch{setError("Unable to save workspace.");}finally{setBusy(false);}
 }
 return <main className="dark min-h-screen bg-background text-foreground"><div className="mx-auto max-w-5xl px-5 py-8 sm:px-8">
   <header className="flex items-center justify-between gap-3"><Link href="/" className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft size={17}/> AccelMyBusiness</Link>{state==="ready"&&<Button variant="outline" disabled={busy} onClick={signOut}><LogOut size={16}/> Sign out</Button>}</header>
   <div className="mt-6"><Link href="/approvals" className="text-sm font-semibold text-amber-500 hover:underline">Open centralized approval queue</Link></div><div className="my-9"><div className="mb-3 flex items-center gap-2 text-amber-500"><ShieldCheck size={20}/> Governance</div><h1 className="text-3xl font-bold">Client workspaces</h1><p className="mt-2 text-muted-foreground">Access is restricted to your assigned workspaces.</p></div>
   {state==="loading"&&<p role="status">Loading workspaces…</p>}
   {state==="offline"&&<section className="max-w-xl rounded-xl border border-border bg-card p-6"><LockKeyhole className="mb-3 text-amber-500"/><h2 className="font-semibold">Workspace service unavailable</h2><p className="mt-2 text-sm text-muted-foreground">Connect the authorized Supabase environment and provision users before signing in. No demo data is substituted.</p><Button className="mt-5" onClick={load}>Retry</Button></section>}
   {state==="login"&&<form onSubmit={signIn} className="max-w-md space-y-4 rounded-xl border border-border bg-card p-6"><h2 className="text-xl font-semibold">Sign in</h2><label className="block text-sm">Email<input name="email" type="email" required autoComplete="username" className="mt-2 w-full rounded-lg border border-border bg-background p-3"/></label><label className="block text-sm">Password<input name="password" type="password" required autoComplete="current-password" className="mt-2 w-full rounded-lg border border-border bg-background p-3"/></label><Button disabled={busy} type="submit">{busy?"Signing in…":"Sign in"}</Button></form>}
   {error&&<p role="alert" className="my-4 text-sm text-red-400">{error}</p>}
   {state==="ready"&&(items.length===0?<p className="rounded-xl border border-border bg-card p-6">No workspaces assigned. Contact your agency administrator.</p>:<div className="grid gap-4 sm:grid-cols-2">{items.map(item=><article key={item.id} className="rounded-xl border border-border bg-card p-5"><div className="flex items-center justify-between gap-3"><Building2 className="text-amber-500"/><span className="rounded-full bg-muted px-3 py-1 text-xs">{labels[item.role]}</span></div><h2 className="mt-4 text-lg font-semibold">{item.name}</h2><Link className="mt-3 block text-sm font-semibold text-amber-500 hover:underline" href={"/workspaces/"+item.id+"/economics"}>Unit economics</Link><Link className="mt-2 block text-sm font-semibold text-amber-500 hover:underline" href={"/workspaces/"+item.id+"/brain"}>Business Brain</Link><Link className="mt-2 block text-sm font-semibold text-amber-500 hover:underline" href={"/workspaces/"+item.id+"/skills"}>Prompt &amp; Skill Vault</Link><Link className="mt-2 block text-sm font-semibold text-amber-500 hover:underline" href={"/workspaces/"+item.id+"/privacy"}>PII scrubber</Link><Link className="mt-2 block text-sm font-semibold text-amber-500 hover:underline" href={"/workspaces/"+item.id+"/research"}>DEPTH research</Link><Link className="mt-2 block text-sm font-semibold text-amber-500 hover:underline" href={"/workspaces/"+item.id+"/stack"}>STACK Offer Studio</Link><Link className="mt-2 block text-sm font-semibold text-amber-500 hover:underline" href={"/workspaces/"+item.id+"/path"}>PATH Funnel Studio</Link><Link className="mt-2 block text-sm font-semibold text-amber-500 hover:underline" href={"/workspaces/"+item.id+"/landing"}>Landing Page Studio</Link><Link className="mt-2 block text-sm font-semibold text-amber-500 hover:underline" href={"/workspaces/"+item.id+"/micro"}>Micro-Tool Studio</Link><Link className="mt-2 block text-sm font-semibold text-amber-500 hover:underline" href={"/workspaces/"+item.id+"/compliance"}>Compliance Auditor</Link><Link className="mt-2 block text-sm font-semibold text-amber-500 hover:underline" href={"/workspaces/"+item.id+"/meta"}>Meta Campaign Studio</Link><Link className="mt-2 block text-sm font-semibold text-amber-500 hover:underline" href={"/workspaces/"+item.id+"/google-ads"}>Google Ads Studio</Link><Link className="mt-2 block text-sm font-semibold text-amber-500 hover:underline" href={"/workspaces/"+item.id+"/diagnostics"}>Funnel &amp; Tracking QA</Link><Link className="mt-2 block text-sm font-semibold text-amber-500 hover:underline" href={"/workspaces/"+item.id+"/seo"}>SEO &amp; AI-crawler Audit</Link><Link className="mt-2 block text-sm font-semibold text-amber-500 hover:underline" href={"/workspaces/"+item.id+"/geo"}>Answer-first Content &amp; Schema</Link><Link className="mt-2 block text-sm font-semibold text-amber-500 hover:underline" href={"/workspaces/"+item.id+"/content"}>Mother-Content Factory</Link><Link className="mt-2 block text-sm font-semibold text-amber-500 hover:underline" href={"/workspaces/"+item.id+"/gbp"}>Local SEO &amp; Reviews</Link><Link className="mt-2 block text-sm font-semibold text-amber-500 hover:underline" href={"/workspaces/"+item.id+"/crm"}>Lead CRM &amp; Pipeline</Link><Link className="mt-2 block text-sm font-semibold text-amber-500 hover:underline" href={"/workspaces/"+item.id+"/drip"}>Follow-up &amp; Front Desk</Link><Link className="mt-2 block text-sm font-semibold text-amber-500 hover:underline" href={"/workspaces/"+item.id+"/payments"}>Test Payments &amp; CAPI</Link><Link className="mt-2 block text-sm font-semibold text-amber-500 hover:underline" href={"/workspaces/"+item.id+"/workflow"}>Automation &amp; Analytics</Link>{editing===item.id?<form className="mt-4 space-y-3" onSubmit={e=>rename(e,item.id)}><label className="block text-sm">Workspace name<input className="mt-2 w-full rounded-lg border border-border bg-background p-2" value={name} maxLength={100} required onChange={e=>setName(e.target.value)}/></label><div className="flex gap-2"><Button type="submit" disabled={busy}>Save</Button><Button variant="outline" type="button" onClick={()=>setEditing(null)}>Cancel</Button></div></form>:(item.role==="owner"||item.role==="admin")&&<Button className="mt-4" variant="outline" onClick={()=>{setEditing(item.id);setName(item.name);}}>Rename</Button>}</article>)}</div>)}
 </div></main>;
}
