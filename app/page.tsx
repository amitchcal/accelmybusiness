"use client";
import Link from "next/link";
import { useState } from "react";
import { LayoutDashboard, ShieldCheck, BrainCircuit, Compass, PanelsTopLeft, Megaphone, Search, Workflow, ChartNoAxesCombined, Moon, Sun, LockKeyhole, CircleDot } from "lucide-react";
import { Button } from "@/components/ui/button";
const modules = [
  {title:"Governance",description:"Tenant isolation, roles, unit economics and approvals",icon:ShieldCheck,phase:1},
  {title:"Business Brain",description:"Versioned knowledge, prompts and reusable skills",icon:BrainCircuit,phase:1},
  {title:"Research & offers",description:"Voice of customer, evidence-led offers and funnels",icon:Compass,phase:2},
  {title:"Landing pages",description:"Page generation, micro-tools and compliance checks",icon:PanelsTopLeft,phase:2},
  {title:"Paid acquisition",description:"Meta and Google campaign planning, tracking QA",icon:Megaphone,phase:3},
  {title:"SEO & content",description:"Search visibility, local SEO and content production",icon:Search,phase:4},
  {title:"CRM & automation",description:"Lead workflows, messaging and payments",icon:Workflow,phase:5},
  {title:"Analytics & reporting",description:"Performance, citations and client reports",icon:ChartNoAxesCombined,phase:6},
];
export default function Home() {
  const [dark,setDark]=useState(true);
  return <div className={dark?"dark min-h-screen":"min-h-screen"}><div className="min-h-screen bg-background text-foreground">
    <header className="border-b border-border bg-card"><div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4 sm:px-8">
      <div className="flex items-center gap-3"><div className="grid size-10 place-items-center rounded-xl bg-amber-500 text-slate-950"><LayoutDashboard size={22}/></div><div><p className="text-lg font-bold tracking-tight">Accel<span className="text-amber-500">MyBusiness</span></p><p className="text-xs text-muted-foreground">Agency operating system</p></div></div>
      <Button variant="outline" onClick={()=>setDark(!dark)} aria-label={dark?"Switch to light theme":"Switch to dark theme"}>{dark?<Sun size={18}/>:<Moon size={18}/>}<span className="hidden sm:inline">{dark?"Light":"Dark"}</span></Button>
    </div></header>
    <main className="mx-auto max-w-7xl space-y-7 px-5 py-8 sm:px-8 sm:py-12">
      <section className="rounded-2xl border border-border bg-card p-6 sm:p-9"><div className="flex items-center gap-2 text-sm font-medium text-amber-500"><CircleDot size={16}/> Phase 0 foundation</div><h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-5xl">Your agency, in one place.</h1><p className="mt-3 max-w-2xl text-base text-muted-foreground">The application is being built from the recovered requirements. This foundation preview contains no live client information or connected services.</p><div className="mt-6 flex items-center gap-2 text-sm text-muted-foreground"><LockKeyhole size={17}/> Live actions disabled</div></section>
      <section aria-labelledby="modules"><div className="mb-4 flex flex-wrap items-end justify-between gap-2"><h2 id="modules" className="text-xl font-semibold">Planned workspaces</h2><p className="text-sm text-muted-foreground">25 stories · 8 epics</p></div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{modules.map(({title,description,icon:Icon,phase})=><article key={title} className="flex min-h-44 flex-col rounded-xl border border-border bg-card p-5"><div className="mb-4 flex items-center justify-between"><Icon className="text-amber-500" size={24}/><span className="text-xs font-medium text-muted-foreground">Phase {phase}</span></div><h3 className="font-semibold">{title}</h3><p className="mt-2 flex-1 text-sm leading-relaxed text-muted-foreground">{description}</p>{title==="Business Brain"?<Link href="/workspaces" className="mt-4 text-sm font-semibold text-amber-500 hover:underline">Choose client workspace</Link>:title==="Governance"?<div className="mt-4 flex flex-wrap gap-3 text-sm font-semibold text-amber-500"><Link href="/workspaces" className="hover:underline">Open workspaces</Link><Link href="/approvals" className="hover:underline">Approval queue</Link></div>:<p className="mt-4 text-xs text-muted-foreground">Not available yet</p>}</article>)}</div>
      </section>
    </main></div></div>;
}
