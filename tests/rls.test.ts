import {diagnosticsRequest,type Session as DiagSession} from "../lib/diagnostics/http";
import type {Access as DiagAccess,Source as DiagSource} from "../lib/diagnostics/model";
import {diagInput} from "./diagnostics-fixture";
import {googleRequest,type Session as GoogleSession} from "../lib/google-ads/http";
import {NEGATIVES as GOOGLE_NEGATIVES,validRSA,type Input as GoogleInput,type Plan as GooglePlan,type State as GoogleState,type Mutation as GoogleMutation,type Submit as GoogleSubmit,type Export as GoogleExport} from "../lib/google-ads/model";
import {googleInput} from "./google-ads-fixture";
import {metaRequest,type Session as MetaSession} from "../lib/meta/http";
import {CONCEPTS as META_CONCEPTS,allocation as metaAllocation,type Input as MetaInput,type Plan as MetaPlan,type State as MetaState,type Mutation as MetaMutation,type Submit as MetaSubmit,type Gate as MetaGate} from "../lib/meta/model";
import {metaInput} from "./meta-fixture";
import {complianceRequest} from "../lib/compliance/http";
import {RULES,initialObservations,type Audit} from "../lib/compliance/model";
import {cleanInput as cleanCompliance} from "./compliance-fixture";
import {microRequest,type MicroSession} from "../lib/micro/http";
import type {MicroState,Mutation as MicroMutation,ToolRecord,Kind} from "../lib/micro/model";
import {casesMatch} from "../lib/micro/engine";
import {logic as microLogic} from "./micro-fixture";
import {landingRequest,type LandingSession} from "../lib/landing/http";
import type {LandingState,LandingMutation,LandingDraft} from "../lib/landing/model";
import {renderLanding} from "../lib/landing/render";
import {landingInput} from "./landing-fixture";
import {pathRequest,type PathSession} from "../lib/path/http";
import type {PathState,PathMutation,PathRecord} from "../lib/path/model";
import {buildBlueprint} from "../lib/path/blueprint";
import {pathInput} from "./path-fixture";
import {stackRequest,type StackSession} from "../lib/stack/http";
import type {StackState,StackMutation,StackRecord} from "../lib/stack/model";
import {stackInput,stackChecks} from "./stack-fixture";
import {researchRequest,type ResearchSession} from "../lib/research/http";
import type {ResearchAccess} from "../lib/research/model";
import {input as researchInput} from "./research-fixture";
import {privacyRequest,type PrivacySession} from "../lib/privacy/http";
import type {PrivacyState,PrivacyMutation,PrivacyRecord} from "../lib/privacy/model";
import {textHash} from "../lib/privacy/sign";
import {rawCsv,sensitive,testPrivacyKey} from "./privacy-fixture";
import {skillRequest,type SkillSession} from "../lib/skills/http";
import type {SkillList,SaveResult,PrepareResult,Template,Skill} from "../lib/skills/model";
import type {LocalRun} from "../lib/skills/run";
import {template,values,env} from "./skills-fixture";
import {brainRequest,type BrainSession} from "../lib/brain/http";
import type {Answers,BrainState,BrainMutation,Evidence,StressReport,Release} from "../lib/brain/model";
import {approvalRequest,type ApprovalSession} from "../lib/approvals/http";
import type {Approval,ApprovalList,Submission,Decision,MutationResult} from "../lib/approvals/model";
import {economicsRequest,type EconomicsSession} from "../lib/economics/http";
import {calculateSheet,type Sheet,type SheetList,type Metrics} from "../lib/economics/sheet";
import {sample} from "./economics-fixture";
import { workspaceRequest, type Session, type Workspace } from "../lib/workspaces/http";
import { beforeAll, afterAll, describe, it, expect } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";
import { readFileSync,readdirSync } from "node:fs";
const agencyA="10000000-0000-0000-0000-000000000001", agencyB="10000000-0000-0000-0000-000000000002";
const wsA="20000000-0000-0000-0000-000000000001",wsB="20000000-0000-0000-0000-000000000002",wsA2="20000000-0000-0000-0000-000000000003";
const alice="30000000-0000-0000-0000-000000000001",bob="30000000-0000-0000-0000-000000000002",viewer="30000000-0000-0000-0000-000000000003";
const offerA="40000000-0000-0000-0000-000000000001",offerB="40000000-0000-0000-0000-000000000002";
let db:PGlite;
const sql=(s:string)=>db.exec(s);
async function asUser(id:string,role="authenticated"){
 await sql("reset role; set role "+role+"; select set_config('request.jwt.claim.sub','"+id+"',false)");
}
const rolesFixture=`
create role anon nologin;
create role authenticated nologin;
create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
grant usage on schema auth to authenticated,anon;
grant execute on function auth.uid() to authenticated,anon;
`;
beforeAll(async()=>{
 db=new PGlite({extensions:{vector}});await db.waitReady;
 await sql(rolesFixture);
 const base="supabase/migrations/";for(const file of readdirSync(base).filter(x=>x.endsWith(".sql")).sort())await sql(readFileSync(base+file,"utf8"));
 await sql(`insert into auth.users values ('${alice}'),('${bob}'),('${viewer}'),('30000000-0000-0000-0000-000000000004'),('30000000-0000-0000-0000-000000000005');
 insert into public.agencies(id,name) values ('${agencyA}','Agency A'),('${agencyB}','Agency B');
 insert into public.workspaces(id,agency_id,name) values ('${wsA}','${agencyA}','Workspace A'),('${wsB}','${agencyB}','Workspace B'),('${wsA2}','${agencyA}','Another client');
 insert into public.workspace_members(agency_id,workspace_id,user_id,role) values ('${agencyA}','${wsA}','${alice}','owner'),('${agencyB}','${wsB}','${bob}','editor'),('${agencyA}','${wsA}','${viewer}','client_viewer'),('${agencyA}','${wsA}','30000000-0000-0000-0000-000000000004','admin'),('${agencyA}','${wsA}','30000000-0000-0000-0000-000000000005','manager');
 insert into public.offers_funnels(id,agency_id,workspace_id,name) values ('${offerA}','${agencyA}','${wsA}','Offer A'),('${offerB}','${agencyB}','${wsB}','Offer B'),(gen_random_uuid(),'${agencyA}','${wsA2}','Other client');
 insert into public.leads(agency_id,workspace_id,email) values ('${agencyA}','${wsA}','fictional@example.test');
 insert into public.approval_queue(agency_id,workspace_id,action_type,payload_json,diff_preview,payload_hash,requested_by) values ('${agencyA}','${wsA}','draft','{}','sample',repeat('a',64),'${alice}');`);
},60000);
afterAll(async()=>{await db?.close();});
describe("tenant database boundary (local PostgreSQL emulator; mocked Supabase auth)",()=>{
 it("all public tables have RLS enabled",async()=>{await sql("reset role");const r=await db.query<{relname:string;relrowsecurity:boolean}>("select relname,relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r'");expect(r.rows.length).toBeGreaterThanOrEqual(20);expect(r.rows.every(x=>x.relrowsecurity)).toBe(true);});
 it("owner can only see own workspace, including within same agency",async()=>{await asUser(alice);expect((await db.query("select name from offers_funnels")).rows).toEqual([{name:"Offer A"}]);expect((await db.query("select name from workspaces")).rows).toEqual([{name:"Workspace A"}]);});
 it("second-account lookup and direct URL ID return zero rows",async()=>{await asUser(bob);expect((await db.query("select name from offers_funnels")).rows).toEqual([{name:"Offer B"}]);expect((await db.query("select * from offers_funnels where id=$1",[offerA])).rows).toEqual([]);});
 it("editor can update own draft, cannot update other tenant",async()=>{await asUser(bob);expect((await db.query("update offers_funnels set name='Edited' where id=$1 returning name",[offerB])).rows).toEqual([{name:"Edited"}]);expect((await db.query("update offers_funnels set name='Intrusion' where id=$1 returning name",[offerA])).rows).toEqual([]);});
 it("rejects cross-tenant and mismatched-agency insert",async()=>{await asUser(bob);await expect(db.query("insert into offers_funnels(agency_id,workspace_id,name) values($1,$2,'bad')",[agencyA,wsA])).rejects.toThrow();await expect(db.query("insert into offers_funnels(agency_id,workspace_id,name) values($1,$2,'bad')",[agencyA,wsB])).rejects.toThrow();});
 it("cannot reassign draft tenant identifiers",async()=>{await asUser(bob);await expect(db.query("update offers_funnels set workspace_id=$1 where id=$2",[wsA,offerB])).rejects.toThrow();});
 it("client viewer cannot read leads or write drafts",async()=>{await asUser(viewer);expect((await db.query("select * from leads")).rows).toEqual([]);await expect(db.query("insert into offers_funnels(agency_id,workspace_id,name) values($1,$2,'bad')",[agencyA,wsA])).rejects.toThrow();});
 it("even owner cannot directly approve or change membership",async()=>{await asUser(alice);await expect(db.query("update approval_queue set status='approved'")).rejects.toThrow();await expect(db.query("update workspace_members set role='owner' where user_id=$1",[viewer])).rejects.toThrow();});
 it("anonymous cannot read data",async()=>{await asUser("","anon");await expect(db.query("select * from offers_funnels")).rejects.toThrow();});
 it("rejects cross-workspace foreign keys even for trusted server",async()=>{await sql("reset role");const c=(await db.query<{id:string}>("insert into ad_campaigns(agency_id,workspace_id,platform,name) values($1,$2,'meta','A') returning id",[agencyA,wsA])).rows[0].id;await expect(db.query("insert into ad_metrics_daily(agency_id,workspace_id,campaign_id,metric_date,spend) values($1,$2,$3,current_date,0)",[agencyB,wsB,c])).rejects.toThrow();});
});

describe("US-1.1 authenticated workspace HTTP contract backed by PostgreSQL RLS",()=>{
 const admin="30000000-0000-0000-0000-000000000004",manager="30000000-0000-0000-0000-000000000005";
 const missing="20000000-0000-0000-0000-000000000099";
 const baseURL="https://example.test/api/workspaces";
 const request=(method:string,id?:string,body?:unknown,origin="https://example.test")=>new Request(baseURL+(id?"/"+id:""),{method,headers:{"origin":origin,"content-type":"application/json"},...(body===undefined?{}:{body:JSON.stringify(body)})});
 async function session(user:string):Promise<Session>{
   await asUser(user);
   return {kind:"ready",store:{
     list:async()=> (await db.query<Workspace>("select * from public.list_my_workspaces()")).rows,
     read:async id=>(await db.query<Workspace>("select * from public.read_my_workspace($1)",[id])).rows,
     rename:async (id,name)=>(await db.query<Workspace>("select * from public.rename_my_workspace($1,$2)",[id,name])).rows,
   }};
 }
 async function audits(){await sql("reset role");return (await db.query<{actor_id:string;attempted_workspace_id:string;operation:string}>("select actor_id,attempted_workspace_id,operation from private.workspace_access_denials order by id")).rows;}

 it("returns only the assigned workspace and never caches",async()=>{
   const response=await workspaceRequest(request("GET"),await session(alice));
   expect(response.status).toBe(200);expect(response.headers.get("cache-control")).toContain("no-store");
   expect(await response.json()).toEqual({workspaces:[{id:wsA,agency_id:agencyA,name:"Workspace A",role:"owner"}]});
 });
 it("denies cross-agency, same-agency unassigned, and nonexistent IDs identically; logs all three",async()=>{
   const s=await session(alice);
   const responses=await Promise.all([wsB,wsA2,missing].map(id=>workspaceRequest(request("GET",id),s,id)));
   for(const r of responses){expect(r.status).toBe(404);expect(await r.json()).toEqual({error:"Workspace not found."});}
   const entries=await audits();expect(entries.filter(x=>x.actor_id===alice&&x.operation==="read").map(x=>x.attempted_workspace_id).sort()).toEqual([wsB,wsA2,missing].sort());
 });
 it("rejects a cross-tenant rename and leaves original tenant data unchanged",async()=>{
   const res=await workspaceRequest(request("PATCH",wsB,{name:"Intrusion"}),await session(alice),wsB);
   expect(res.status).toBe(404);expect((await audits()).some(x=>x.actor_id===alice&&x.attempted_workspace_id===wsB&&x.operation==="rename")).toBe(true);
   const r=await workspaceRequest(request("GET",wsB),await session(bob),wsB);
   expect((await r.json()).workspace.name).toBe("Workspace B");
 });
 it("owner and admin can rename only the assigned workspace",async()=>{
   for(const user of [alice,admin]){
     const res=await workspaceRequest(request("PATCH",wsA,{name:"Renamed workspace"}),await session(user),wsA);
     expect(res.status).toBe(200);expect((await res.json()).workspace.name).toBe("Renamed workspace");
   }
 });
 it("manager, editor and client viewer cannot rename, but may read their own assigned workspace",async()=>{
   for(const [user,id] of [[manager,wsA],[bob,wsB],[viewer,wsA]]){
     const s=await session(user);
     expect((await workspaceRequest(request("GET",id),s,id)).status).toBe(200);
     expect((await workspaceRequest(request("PATCH",id,{name:"Denied rename"}),s,id)).status).toBe(404);
   }
   expect((await audits()).filter(x=>x.operation==="rename"&&[manager,bob,viewer].includes(x.actor_id))).toHaveLength(3);
 });
 it("does not expose audit records or accept spoofed actor IDs",async()=>{
   await asUser(alice);
   await expect(db.query("select * from private.workspace_access_denials")).rejects.toThrow();
   await expect(db.query("insert into private.workspace_access_denials(actor_id,attempted_workspace_id,operation) values($1,$2,'read')",[bob,wsB])).rejects.toThrow();
   await expect(db.query("update workspaces set agency_id=$1 where id=$2",[agencyB,wsA])).rejects.toThrow();
 });
 it("rejects anonymous calls at both layers",async()=>{
   expect((await workspaceRequest(request("GET"),{kind:"unauthenticated"})).status).toBe(401);
   await asUser("","anon");await expect(db.query("select * from public.list_my_workspaces()")).rejects.toThrow();
 });
 it("fails closed when service configuration is missing or origin is foreign",async()=>{
   expect((await workspaceRequest(request("GET"),{kind:"unconfigured"})).status).toBe(503);
   expect((await workspaceRequest(request("PATCH",wsA,{name:"No"},"https://evil.test"),await session(alice),wsA)).status).toBe(403);
 });
 it("returns a generic noncached error if the database or audit transaction fails",async()=>{
   const bad:Session={kind:"ready",store:{list:async()=>{throw new Error("internal error");},read:async()=>{throw new Error("internal error");},rename:async()=>{throw new Error("internal error");}}};
   const result=await workspaceRequest(request("GET",wsA),bad,wsA);expect(result.status).toBe(503);expect(await result.json()).toEqual({error:"Workspace service unavailable."});expect(result.headers.get("cache-control")).toContain("no-store");
 });
 it("rejects untrusted tenant and actor fields before invoking a write",async()=>{
   const s=await session(alice);
   expect((await workspaceRequest(request("PATCH",wsA,{name:"No",agency_id:agencyB,actor_id:bob}),s,wsA)).status).toBe(400);
   expect((await workspaceRequest(request("GET","invalid"),s,"invalid")).status).toBe(404);
 });
});

describe("US-1.2 economics persistence and API with actual PostgreSQL RLS",()=>{
 const admin="30000000-0000-0000-0000-000000000004",manager="30000000-0000-0000-0000-000000000005";
 const missing="20000000-0000-0000-0000-000000000099";
 const request=(method:string,w:string,body?:unknown,origin="https://example.test")=>new Request("https://example.test/api/workspaces/"+w+"/economics",{method,headers:{origin,"content-type":"application/json"},...(body===undefined?{}:{body:JSON.stringify(body)})});
 async function session(user:string):Promise<EconomicsSession>{
   await asUser(user);
   return {kind:"ready",list:async w=>(await db.query<{result:SheetList|null}>("select public.list_workspace_economics($1) as result",[w])).rows[0].result,
   save:async(w,x)=>(await db.query<{result:Sheet|null}>("select public.save_workspace_economics($1,$2::jsonb) as result",[w,JSON.stringify(x)])).rows[0].result};
 }
 it("saves canonical paise and recalculates results in the database",async()=>{
   const s=await session(alice);const res=await economicsRequest(request("POST",wsA,sample),s,wsA);expect(res.status).toBe(201);
   const saved=(await res.json()).sheet as Sheet;expect(saved.input_json).toEqual(sample);expect(saved.result_json).toEqual(calculateSheet(sample));
   const history=await economicsRequest(request("GET",wsA),s,wsA);expect(history.headers.get("cache-control")).toContain("no-store");expect((await history.json()).sheets).toContainEqual(saved);
 });
 it("SQL and TS agree on a range of fractional, null and over-MAC examples",async()=>{
   await sql("reset role");
   const examples=[sample,{...sample,mediaSpend:0,acquiredCustomers:0,lifetimeProfit:null,grossMargin:0},{...sample,mediaSpend:25,acquiredCustomers:2},{...sample,acquiredCustomers:10},{...sample,aov:5000000000,mediaSpend:1,acquiredCustomers:10000000,lifetimeProfit:5000000000},{...sample,grossMargin:3333,gatewayFee:187,aov:12345,closeRate:1234}];
   for(const x of examples){const result=(await db.query<{result:Metrics}>("select private.calculate_economics_v1($1::jsonb) as result",[JSON.stringify(x)])).rows[0].result;expect(result).toEqual(calculateSheet(x));}
 });
 it("returns 404 for cross-agency, unassigned same-agency and missing workspace and audits denial",async()=>{
   const s=await session(alice);
   for(const w of [wsB,wsA2,missing]){
     expect((await economicsRequest(request("GET",w),s,w)).status).toBe(404);
     expect((await economicsRequest(request("POST",w,sample),s,w)).status).toBe(404);
   }
   await sql("reset role");
   const r=await db.query("select operation,attempted_workspace_id from private.workspace_access_denials where actor_id=$1 and operation like 'economics_%'",[alice]);expect(r.rows).toHaveLength(6);
 });
 it("allows owner, admin and manager to save; editor/viewer read but cannot save",async()=>{
   for(const u of [admin,manager]){
     const s=await session(u);expect((await economicsRequest(request("POST",wsA,{...sample,campaignName:"Allowed "+u}),s,wsA)).status).toBe(201);
   }
   for(const [u,w] of [[viewer,wsA],[bob,wsB]]){
     const s=await session(u);const r=await economicsRequest(request("GET",w),s,w);expect(r.status).toBe(200);expect((await r.json()).canSave).toBe(false);
     expect((await economicsRequest(request("POST",w,sample),s,w)).status).toBe(404);
   }
 });
 it("RLS hides another workspace's rows, even if the caller directly queries the table",async()=>{
   await asUser(bob);expect((await db.query("select id from public.unit_economics where workspace_id=$1",[wsA])).rows).toEqual([]);
 });
 it("cannot directly insert, update or delete economics snapshots even as owner",async()=>{
   await asUser(alice);
   await expect(db.query("insert into public.unit_economics(agency_id,workspace_id,aov,gross_margin_pct,fulfillment_cost,desired_profit,close_rate_pct,monthly_ad_spend) values($1,$2,1,1,1,1,1,1)",[agencyA,wsA])).rejects.toThrow();
   await expect(db.query("update public.unit_economics set result_json='{}'")).rejects.toThrow();
   await expect(db.query("delete from public.unit_economics")).rejects.toThrow();
 });
 it("direct RPC rejects result injection, negative money and invalid percentages",async()=>{
   await asUser(alice);
   for(const x of [{...sample,result_json:{}},{...sample,mediaSpend:-1},{...sample,gatewayFee:20000}]){
     await expect(db.query("select public.save_workspace_economics($1,$2::jsonb)",[wsA,JSON.stringify(x)])).rejects.toThrow();
   }
 });
 it("blocks anonymous, cross-origin and malformed requests",async()=>{
   expect((await economicsRequest(request("GET",wsA),{kind:"unauthenticated"},wsA)).status).toBe(401);
   expect((await economicsRequest(request("GET",wsA),{kind:"unconfigured"},wsA)).status).toBe(503);
   const s=await session(alice);
   expect((await economicsRequest(request("POST",wsA,sample,"https://evil.test"),s,wsA)).status).toBe(403);
   expect((await economicsRequest(request("POST",wsA,{...sample,actor_id:bob}),s,wsA)).status).toBe(400);
   await asUser("","anon");await expect(db.query("select public.list_workspace_economics($1)",[wsA])).rejects.toThrow();
 });
});

describe("US-1.3 approval queue with PostgreSQL isolation and immutable transitions",()=>{
 const manager="30000000-0000-0000-0000-000000000005",admin="30000000-0000-0000-0000-000000000004";
 const req=(method:string,w?:string,id?:string,body?:unknown,origin="https://example.test")=>new Request("https://example.test/api/"+(w?"workspaces/"+w+"/approvals":"approvals")+(id?"/"+id:""),{method,headers:{origin,"content-type":"application/json"},...(body===undefined?{}:{body:JSON.stringify(body)})});
 const submission=(key:string,after="Fictional proposed copy"):Submission=>({requestKey:key,requiresApproval:true,actionType:"publish_ad",payload:{targetRef:"fictional-ad",before:"Old copy",after}});
 const k=(n:number)=>"50000000-0000-0000-0000-"+String(n).padStart(12,"0");
 async function session(user:string):Promise<ApprovalSession>{
   await asUser(user);
   return {kind:"ready",list:async w=>(await db.query<{result:ApprovalList|null}>("select public.list_my_approvals($1) result",[w??null])).rows[0].result,
   submit:async(w,x)=>(await db.query<{result:MutationResult|null}>("select public.submit_workspace_approval($1,$2,$3,$4,$5::jsonb) result",[w,x.requestKey,x.requiresApproval,x.actionType,JSON.stringify(x.payload)])).rows[0].result,
   decide:async(w,id,x)=>(await db.query<{result:MutationResult|null}>("select public.decide_workspace_approval($1,$2,$3,$4) result",[w,id,x.operation,x.expectedHash])).rows[0].result};
 }
 async function submit(user:string,w:string,x:Submission){const res=await approvalRequest(req("POST",w,undefined,x),await session(user),w);expect(res.status).toBe(201);return (await res.json()).entry as Approval;}
 async function decide(user:string,w:string,id:string,x:Decision){return approvalRequest(req("PATCH",w,id,x),await session(user),w,id);}
 it("creates pending envelope with server-generated diff, SHA-256 and verified actor",async()=>{
   const q=await submit(alice,wsA,submission(k(1)));
   expect(q).toMatchObject({status:"pending",requested_by:alice,reviewed_by:null,reviewed_at:null,simulated_at:null});
   expect(q.diff_preview).toContain("Before: Old copy");expect(q.diff_preview).toContain("After: Fictional proposed copy");expect(q.payload_hash).toMatch(/^[0-9a-f]{64}$/);
   await sql("reset role");
   const canonical=(await db.query<{hash:string}>("select private.approval_hash($1,$2::jsonb,$3) hash",[q.action_type,JSON.stringify(q.payload_json),q.diff_preview])).rows[0].hash;
   expect(q.payload_hash).toBe(canonical);
   const changed=(await db.query<{hash:string}>("select private.approval_hash($1,$2::jsonb,$3) hash",[q.action_type,JSON.stringify({...q.payload_json,after:"Changed"}),q.diff_preview])).rows[0].hash;
   expect(changed).not.toBe(q.payload_hash);
 });
 it("idempotently retries the same requester/payload and rejects conflicting retries",async()=>{
   const first=await submit(alice,wsA,submission(k(2)));const second=await submit(alice,wsA,submission(k(2)));expect(second.id).toBe(first.id);
   const res=await approvalRequest(req("POST",wsA,undefined,submission(k(2),"Different")),await session(alice),wsA);expect(res.status).toBe(409);
   const conflict=await approvalRequest(req("POST",wsA,undefined,submission(k(2))),await session(admin),wsA);expect(conflict.status).toBe(409);
 });
 it("prohibits simulation before approval, stale hash and repeat approval",async()=>{
   const q=await submit(alice,wsA,submission(k(3)));
   for(const input of [{operation:"simulate",expectedHash:q.payload_hash},{operation:"approve",expectedHash:"f".repeat(64)}] as Decision[])expect((await decide(alice,wsA,q.id,input)).status).toBe(409);
   const res=await decide(manager,wsA,q.id,{operation:"approve",expectedHash:q.payload_hash});expect(res.status).toBe(200);const approved=(await res.json()).entry;expect(approved).toMatchObject({status:"approved",reviewed_by:manager,payload_hash:q.payload_hash});expect(approved.reviewed_at).toBeTruthy();
   expect((await decide(alice,wsA,q.id,{operation:"approve",expectedHash:q.payload_hash})).status).toBe(409);
   const sim=await decide(admin,wsA,q.id,{operation:"simulate",expectedHash:q.payload_hash});expect(sim.status).toBe(200);
   const entry=(await sim.json()).entry;expect(entry).toMatchObject({status:"simulated",reviewed_by:manager,simulated_by:admin,payload_hash:q.payload_hash});expect(entry.simulation_receipt).toContain("SIMULATED:");expect(entry.simulated_at).toBeTruthy();
   expect((await decide(admin,wsA,q.id,{operation:"simulate",expectedHash:q.payload_hash})).status).toBe(409);
   await sql("reset role");
   const events=(await db.query<{event_type:string;actor_id:string;metadata:{payload_hash:string}}>("select event_type,actor_id,metadata from public.security_audit_events where target_id=$1 order by created_at",[q.id])).rows;
   expect(events.map(x=>x.event_type)).toEqual(["approval_submitted","approval_approved","approval_simulated"]);expect(events.map(x=>x.actor_id)).toEqual([alice,manager,admin]);expect(events.every(x=>x.metadata.payload_hash===q.payload_hash)).toBe(true);
 });
 it("rejects an action permanently; never simulates rejected items",async()=>{
   const q=await submit(alice,wsA,submission(k(4)));
   const r=await decide(admin,wsA,q.id,{operation:"reject",expectedHash:q.payload_hash});expect((await r.json()).entry.status).toBe("rejected");
   for(const operation of ["approve","simulate"] as const)expect((await decide(alice,wsA,q.id,{operation,expectedHash:q.payload_hash})).status).toBe(409);
 });
 it("editor can submit but not approve; client viewer has no access",async()=>{
   const q=await submit(bob,wsB,submission(k(5)));
   expect((await decide(bob,wsB,q.id,{operation:"approve",expectedHash:q.payload_hash})).status).toBe(404);
   const v=await session(viewer);expect((await approvalRequest(req("GET",wsA),v,wsA)).status).toBe(404);
   expect((await approvalRequest(req("POST",wsA,undefined,submission(k(6))),v,wsA)).status).toBe(404);
 });
 it("global queue lists only authorized workspaces and omits all legacy unsigned rows",async()=>{
   const s=await session(bob);const r=await approvalRequest(req("GET"),s);expect(r.status).toBe(200);expect(r.headers.get("cache-control")).toContain("no-store");
   const list=await r.json() as ApprovalList;expect(list.workspaces.map(w=>w.id)).toEqual([wsB]);expect(list.entries.length).toBeGreaterThan(0);expect(list.entries.every(q=>q.workspace_id===wsB)).toBe(true);
   const owner=(await (await approvalRequest(req("GET"),await session(alice))).json()) as ApprovalList;expect(owner.entries.every(q=>q.workspace_id===wsA&&q.action_type==="publish_ad")).toBe(true);
 });
 it("audits cross-tenant, same-agency unassigned and guessed approval IDs",async()=>{
   const q=await submit(bob,wsB,submission(k(7)));
   const s=await session(alice);
   for(const w of [wsB,wsA2]){
     expect((await approvalRequest(req("GET",w),s,w)).status).toBe(404);
     expect((await approvalRequest(req("POST",w,undefined,submission(k(8))),s,w)).status).toBe(404);
   }
   expect((await decide(alice,wsA,q.id,{operation:"approve",expectedHash:q.payload_hash})).status).toBe(404);
   await sql("reset role");
   const events=(await db.query<{attempted_resource_id:string;operation:string}>("select attempted_resource_id,operation from private.workspace_access_denials where actor_id=$1 and operation like 'approval_%'",[alice])).rows;
   expect(events).toHaveLength(5);expect(events.some(x=>x.attempted_resource_id===q.id&&x.operation==="approval_review")).toBe(true);
 });
 it("blocks raw client mutations and privileged accidental envelope modification",async()=>{
   const q=await submit(alice,wsA,submission(k(9)));await asUser(alice);
   await expect(db.query("update public.approval_queue set payload_json='{}' where id=$1",[q.id])).rejects.toThrow();
   await expect(db.query("delete from public.approval_queue where id=$1",[q.id])).rejects.toThrow();
   await sql("reset role");await expect(db.query("update public.approval_queue set diff_preview='tampered' where id=$1",[q.id])).rejects.toThrow();
   await expect(db.query("update public.approval_queue set status='executed',reviewed_by=$1,reviewed_at=now() where id=$2",[alice,q.id])).rejects.toThrow();
 });
 it("database rejects bypassed validation and unsupported actions",async()=>{
   await asUser(alice);
   for(const [required,action,payload] of [[false,"publish_ad",submission(k(10)).payload],[true,"execute_now",submission(k(10)).payload],[true,"change_budget",{targetRef:"demo",before:0,after:-1}],[true,"publish_ad",{...submission(k(10)).payload,secret:"x"}]]){
     await expect(db.query("select public.submit_workspace_approval($1,$2,$3,$4,$5::jsonb)",[wsA,k(10),required,action,JSON.stringify(payload)])).rejects.toThrow();
   }
 });
 it("blocks cross-origin requests, anonymous callers and hash/actor spoofing",async()=>{
   expect((await approvalRequest(req("GET"),{kind:"unauthenticated"})).status).toBe(401);
   expect((await approvalRequest(req("GET"),{kind:"unconfigured"})).status).toBe(503);
   const s=await session(alice);
   expect((await approvalRequest(req("POST",wsA,undefined,submission(k(11)),"https://evil.test"),s,wsA)).status).toBe(403);
   expect((await approvalRequest(req("POST",wsA,undefined,{...submission(k(11)),reviewed_by:alice}),s,wsA)).status).toBe(400);
   await asUser("","anon");await expect(db.query("select public.list_my_approvals(null)")).rejects.toThrow();
 });
});

describe("US-2.1 Business Brain versioning, active evidence and vector isolation",()=>{
 const manager="30000000-0000-0000-0000-000000000005",admin="30000000-0000-0000-0000-000000000004";
 const missing="20000000-0000-0000-0000-000000000099";
 const answers:Answers={brand_audience:"Fictional boutique owners seeking reliable storefronts.",brand_tone:"Calm, practical, plain language. Avoid hype.",offer_product:"Fictional storefront starter package.",offer_price:"₹1,299 including GST; no recurring fee.",offer_proof:"No testimonials documented.",faq_common:"Delivery is five business days.",objection_response:"Do not promise guaranteed sales.",sop_delivery:"Collect brief, deliver draft, request feedback.",sop_quality:"Verify copy, links and accessibility."};
 const req=(method:string,w:string,body?:unknown,origin="https://example.test")=>new Request("https://example.test/api/workspaces/"+w+"/brain",{method,headers:{origin,"content-type":"application/json"},...(body===undefined?{}:{body:JSON.stringify(body)})});
 async function session(user:string):Promise<Extract<BrainSession,{kind:"ready"}>>{
   await asUser(user);
   return {kind:"ready",list:async w=>(await db.query<{result:BrainState|null}>("select public.list_workspace_brain($1) result",[w])).rows[0].result,
   submit:async(w,x)=>(await db.query<{result:BrainMutation|null}>("select public.submit_workspace_brain($1,$2::jsonb) result",[w,JSON.stringify(x)])).rows[0].result,
   review:async(w,id,op,h)=>(await db.query<{result:BrainMutation|null}>("select public.review_workspace_brain($1,$2,$3,$4) result",[w,id,op,h])).rows[0].result,
   search:async(w,q)=>(await db.query<{result:Evidence[]|null}>("select public.search_workspace_brain($1,$2) result",[w,q])).rows[0].result,
   stress:async w=>(await db.query<{result:StressReport|null}>("select public.stress_workspace_brain($1) result",[w])).rows[0].result};
 }
 async function submit(user:string,w:string,x:Answers){const r=await brainRequest(req("POST",w,{operation:"submit",answers:x}),await session(user),w);expect(r.status).toBe(201);return (await r.json()).release as Release;}
 const review=(user:string,w:string,r:Release,operation:"publish"|"reject",hash=r.content_hash)=>session(user).then(s=>brainRequest(req("POST",w,{operation,releaseId:r.id,expectedHash:hash}),s,w));
 it("starts empty, creates pending version with four documents, nine 1536-dim vectors and SHA-256",async()=>{
   const first=await brainRequest(req("GET",wsA),await session(alice),wsA);expect((await first.json()).releases).toEqual([]);
   const r=await submit(manager,wsA,answers);expect(r).toMatchObject({version:1,status:"pending_review",submitted_by:manager,reviewed_by:null,answers});expect(r.content_hash).toMatch(/^[a-f0-9]{64}$/);
   await sql("reset role");
   const docs=(await db.query<{organ:string;is_active:boolean}>("select organ,is_active from business_brain_docs where release_id=$1",[r.id])).rows;expect(docs.map(x=>x.organ).sort()).toEqual(["brand_voice","faq_objections","offer","sop"]);expect(docs.every(x=>!x.is_active)).toBe(true);
   const chunks=(await db.query<{dim:number}>("select extensions.vector_dims(c.embedding) dim from brain_chunks c join business_brain_docs d on d.id=c.doc_id where d.release_id=$1",[r.id])).rows;expect(chunks).toHaveLength(9);expect(chunks.every(x=>x.dim===1536)).toBe(true);
   expect((await db.query("select indexname from pg_indexes where indexname='brain_local_vector_hnsw'")).rows).toHaveLength(1);
 });
 it("pending knowledge is not retrievable and overlapping submission conflicts",async()=>{
   const s=await session(alice);expect(await s.search(wsA,"exact price")).toEqual([]);expect((await s.stress(wsA))?.version).toBeNull();
   expect((await brainRequest(req("POST",wsA,{operation:"submit",answers}),s,wsA)).status).toBe(409);
 });
 it("requires owner sign-off, exact reviewed hash and logs actor and hash",async()=>{
   const state=await (await session(alice)).list(wsA);const r=state!.releases[0];
   expect((await review(admin,wsA,r,"publish")).status).toBe(404);expect((await review(alice,wsA,r,"publish","f".repeat(64))).status).toBe(409);
   const res=await review(alice,wsA,r,"publish");expect(res.status).toBe(200);const active=(await res.json()).release;expect(active).toMatchObject({status:"active",reviewed_by:alice,content_hash:r.content_hash});expect(active.reviewed_at).toBeTruthy();
   expect((await review(alice,wsA,r,"publish")).status).toBe(409);
   await sql("reset role");const event=(await db.query<{actor_id:string;metadata:{content_hash:string}}>("select actor_id,metadata from security_audit_events where target_id=$1 and event_type='brain_published'",[r.id])).rows[0];expect(event.actor_id).toBe(alice);expect(event.metadata.content_hash).toBe(r.content_hash);
 });
 it("retrieves active evidence via lexical vector and returns gap on unrelated query",async()=>{
   const s=await session(alice),r=await brainRequest(req("POST",wsA,{operation:"search",query:"exact price currency taxes"}),s,wsA);expect(r.status).toBe(200);const body=await r.json();
   expect(body.mode).toBe("local_lexical");expect(body.evidence[0]).toMatchObject({factKey:"offer_price",answer:answers.offer_price,version:1});
   expect(await s.search(wsA,"quasar magnetosphere")).toEqual([]);
   expect(await s.search(wsA,"the and of")).toEqual([]);
 });
 it("runs ten deterministic tests, including exact price and deliberate missing fact",async()=>{
   const res=await brainRequest(req("POST",wsA,{operation:"stress"}),await session(alice),wsA);expect(res.status).toBe(200);
   const report=(await res.json()).report as StressReport;expect(report).toMatchObject({version:1,passed:10,total:10});expect(report.items).toHaveLength(10);
   expect(report.items.find(x=>x.key==="offer_price")).toMatchObject({answer:answers.offer_price,expected:answers.offer_price,pass:true});
   expect(report.items[9]).toMatchObject({answer:null,expected:null,pass:true,docId:null});
 });
 it("publishes v1.1 atomically: previous version archived and previous price excluded",async()=>{
   const changed={...answers,offer_price:"₹1,499 including GST."};const r=await submit(alice,wsA,changed);expect(r.version).toBe(2);
   const before=await (await session(alice)).stress(wsA);expect(before?.version).toBe(1);
   expect((await review(alice,wsA,r,"publish")).status).toBe(200);
   const s=await session(alice),state=await s.list(wsA);expect(state?.releases.map(x=>[x.version,x.status])).toEqual([[2,"active"],[1,"archived"]]);
   const evidence=await s.search(wsA,"exact price currency taxes");expect(evidence?.[0].answer).toBe(changed.offer_price);expect(evidence?.every(x=>x.version===2)).toBe(true);
   const after=await s.stress(wsA);expect(after?.passed).toBe(10);expect(after?.items.find(x=>x.key==="offer_price")?.answer).toBe(changed.offer_price);
   await sql("reset role");expect((await db.query("select count(*)::int n from business_brain_docs where workspace_id=$1 and is_active",[wsA])).rows).toEqual([{n:4}]);
 });
 it("rejecting a new version does not change the active brain",async()=>{
   const r=await submit(manager,wsA,{...answers,offer_price:"Rejected test price"});expect((await review(alice,wsA,r,"reject")).status).toBe(200);
   const s=await session(alice);expect((await s.stress(wsA))?.version).toBe(2);expect((await s.list(wsA))?.releases.find(x=>x.id===r.id)?.status).toBe("rejected");
 });
 it("isolates cross-agency, same-agency unassigned and unknown workspace requests",async()=>{
   const other=await submit(bob,wsB,{...answers,offer_price:"Private fictional B price"});
   const s=await session(alice);
   for(const w of [wsB,wsA2,missing]){
     expect((await brainRequest(req("GET",w),s,w)).status).toBe(404);
     expect((await brainRequest(req("POST",w,{operation:"search",query:"price"}),s,w)).status).toBe(404);
     expect((await brainRequest(req("POST",w,{operation:"stress"}),s,w)).status).toBe(404);
   }
   expect((await review(alice,wsA,other,"publish")).status).toBe(404);
   await asUser(alice);expect((await db.query("select * from brain_releases where workspace_id=$1",[wsB])).rows).toEqual([]);
   expect((await db.query("select * from brain_chunks where workspace_id=$1",[wsB])).rows).toEqual([]);
   await sql("reset role");expect((await db.query("select * from private.workspace_access_denials where actor_id=$1 and operation like 'brain_%'",[alice])).rows.length).toBeGreaterThanOrEqual(10);
 });
 it("client viewers are excluded and direct mutations rejected",async()=>{
   const s=await session(viewer);expect((await brainRequest(req("GET",wsA),s,wsA)).status).toBe(404);expect((await brainRequest(req("POST",wsA,{operation:"submit",answers}),s,wsA)).status).toBe(404);
   await asUser(alice);await expect(db.query("update brain_releases set answers='{}'")).rejects.toThrow();await expect(db.query("delete from brain_chunks")).rejects.toThrow();
   await sql("reset role");await expect(db.query("update brain_releases set answers='{}' where workspace_id=$1",[wsA])).rejects.toThrow();await expect(db.query("update brain_chunks set fact_answer='unreviewed' where workspace_id=$1",[wsA])).rejects.toThrow();
 });
 it("rejects malformed/forged commands, anonymous callers and cross-origin POST",async()=>{
   expect((await brainRequest(req("GET",wsA),{kind:"unauthenticated"},wsA)).status).toBe(401);
   expect((await brainRequest(req("GET",wsA),{kind:"unconfigured"},wsA)).status).toBe(503);
   const s=await session(alice);expect((await brainRequest(req("POST",wsA,{operation:"search",query:"price"},"https://evil.test"),s,wsA)).status).toBe(403);
   expect((await brainRequest(req("POST",wsA,{operation:"submit",answers:{...answers,agency_id:agencyB}}),s,wsA)).status).toBe(400);
   await asUser("","anon");await expect(db.query("select public.list_workspace_brain($1)",[wsA])).rejects.toThrow();
 });
});

describe("US-2.2 workspace skill registry and active Brain injection",()=>{
 const manager="30000000-0000-0000-0000-000000000005";
 const req=(method:string,w:string,body?:unknown,origin="https://example.test")=>new Request("https://example.test/api/workspaces/"+w+"/skills",{method,headers:{origin,"content-type":"application/json"},...(body===undefined?{}:{body:JSON.stringify(body)})});
 async function session(user:string):Promise<Extract<SkillSession,{kind:"ready"}>>{
   await asUser(user);
   return {kind:"ready",list:async w=>(await db.query<{result:SkillList|null}>("select public.list_workspace_skills($1) result",[w])).rows[0].result,
   save:async(w,id,revision,x)=>(await db.query<{result:SaveResult|null}>("select public.save_workspace_skill($1,$2,$3,$4::jsonb) result",[w,id,revision,JSON.stringify(x)])).rows[0].result,
   prepare:async(w,id)=>(await db.query<{result:PrepareResult|null}>("select public.prepare_workspace_skill($1,$2) result",[w,id])).rows[0].result};
 }
 async function save(user:string,w:string,x:Template){const r=await skillRequest(req("POST",w,{operation:"create",template:x}),await session(user),w);expect(r.status).toBe(201);return (await r.json()).skill as Skill;}
 it("creates and lists categorized templates with SQL-derived placeholder schema",async()=>{
   const skill=await save(manager,wsA,template);expect(skill).toMatchObject({name:template.name,revision:1,variables_json:["audience","format"],model_tier:template.model_tier});
   const s=await session(alice);const r=await skillRequest(req("GET",wsA),s,wsA);expect(r.status).toBe(200);expect(r.headers.get("cache-control")).toContain("no-store");expect((await r.json()).skills).toContainEqual(skill);
 });
 it("runs with only the current published Brain and configured tier, source-backed packet and flags",async()=>{
   const s=await session(alice);const list=await s.list(wsA);const skill=list!.skills[0];
   const r=await skillRequest(req("POST",wsA,{operation:"run",skillId:skill.id,revision:skill.revision,values}),s,wsA,env);expect(r.status).toBe(200);
   const run=(await r.json()).run as LocalRun;expect(run).toMatchObject({brainVersion:2,mode:"local_preview",externalInference:false,routeStatus:"configured_disabled",route:{provider:"openai"}});
   const p=JSON.parse(run.prompt);expect(p.brain.facts.find((x:{key:string})=>x.key==="offer_price").answer).toBe("₹1,499 including GST.");expect(p.brain.facts).toHaveLength(9);expect(run.prompt).not.toContain("Rejected test price");expect(run.prompt).not.toContain("Private fictional B price");expect(run.flags.some(x=>x.type==="PROOF NEEDED")).toBe(true);
 });
 it("fails run if there is no signed-off Brain even when a pending version exists",async()=>{
   const skill=await save(bob,wsB,{...template,category:"ads"});const s=await session(bob);const r=await skillRequest(req("POST",wsB,{operation:"run",skillId:skill.id,revision:skill.revision,values}),s,wsB,env);expect(r.status).toBe(409);
 });
 it("updates by expected revision and rejects stale edit/run",async()=>{
   const s=await session(alice),skill=(await s.list(wsA))!.skills[0];
   const cmd={operation:"update",skillId:skill.id,revision:skill.revision,template:{...template,name:"Updated skill",model_tier:"TIER_1_FRONTIER"}};
   const r=await skillRequest(req("POST",wsA,cmd),s,wsA);expect(r.status).toBe(200);expect((await r.json()).skill.revision).toBe(2);
   expect((await skillRequest(req("POST",wsA,cmd),s,wsA)).status).toBe(409);
   expect((await skillRequest(req("POST",wsA,{operation:"run",skillId:skill.id,revision:1,values}),s,wsA)).status).toBe(409);
   const valid=await skillRequest(req("POST",wsA,{operation:"run",skillId:skill.id,revision:2,values}),s,wsA,env);expect((await valid.json()).run.route.provider).toBe("anthropic");
 });
 it("denies cross-tenant, guessed skill IDs and viewer access; records denials",async()=>{
   const b=(await (await session(bob)).list(wsB))!.skills[0];const s=await session(alice);
   expect((await skillRequest(req("GET",wsB),s,wsB)).status).toBe(404);
   expect((await skillRequest(req("POST",wsA,{operation:"run",skillId:b.id,revision:b.revision,values}),s,wsA)).status).toBe(404);
   expect((await skillRequest(req("POST",wsA,{operation:"update",skillId:b.id,revision:b.revision,template}),s,wsA)).status).toBe(404);
   const v=await session(viewer);expect((await skillRequest(req("GET",wsA),v,wsA)).status).toBe(404);expect((await skillRequest(req("POST",wsA,{operation:"create",template}),v,wsA)).status).toBe(404);
   await sql("reset role");const r=await db.query("select operation from private.workspace_access_denials where actor_id=$1 and operation like 'skill_%'",[alice]);expect(r.rows).toHaveLength(3);
 });
 it("blocks direct writes and direct SQL invalid fields, verifies run audit does not store raw variables",async()=>{
   await asUser(alice);await expect(db.query("update skills_prompts set command='bypass'")).rejects.toThrow();
   await expect(db.query("insert into skills_prompts(agency_id,workspace_id,name,character,context_template,command,criteria,check_rules,category,model_tier) values($1,$2,'x','x','x','x','x','x','content','TIER_1_FRONTIER')",[agencyA,wsA])).rejects.toThrow();
   await expect(db.query("select public.save_workspace_skill($1,null,null,$2::jsonb)",[wsA,JSON.stringify({...template,check_rules:"no check marker"})])).rejects.toThrow();
   await sql("reset role");const events=(await db.query<{metadata:Record<string,unknown>}>("select metadata from security_audit_events where event_type='skill_context_prepared' and workspace_id=$1",[wsA])).rows;expect(events.length).toBeGreaterThan(0);expect(events.every(e=>e.metadata.brain_version===2&&e.metadata.mode==="local_preview"&&!Object.hasOwn(e.metadata,"variables"))).toBe(true);
 });
 it("rejects undeclared variables, cross-origin and unauthenticated requests",async()=>{
   const s=await session(alice),skill=(await s.list(wsA))!.skills[0];
   expect((await skillRequest(req("POST",wsA,{operation:"run",skillId:skill.id,revision:skill.revision,values:{...values,extra:"x"}}),s,wsA)).status).toBe(400);
   expect((await skillRequest(req("POST",wsA,{operation:"create",template},"https://evil.test"),s,wsA)).status).toBe(403);
   expect((await skillRequest(req("GET",wsA),{kind:"unauthenticated"},wsA)).status).toBe(401);
   expect((await skillRequest(req("GET",wsA),{kind:"unconfigured"},wsA)).status).toBe(503);
   await asUser("","anon");await expect(db.query("select public.list_workspace_skills($1)",[wsA])).rejects.toThrow();
 });
});

describe("US-2.3 privacy metadata and server-attested review gate",()=>{
 const manager="30000000-0000-0000-0000-000000000005";
 const req=(method:string,w:string,body?:unknown,origin="https://example.test")=>new Request("https://example.test/api/workspaces/"+w+"/privacy",{method,headers:{origin,"content-type":"application/json"},...(body===undefined?{}:{body:JSON.stringify(body)})});
 beforeAll(async()=>{await sql("reset role");await db.query("insert into private.privacy_signing_key(secret) values(decode($1,'hex'))",[testPrivacyKey.toString("hex")]);});
 async function session(user:string,key:Buffer|null=testPrivacyKey):Promise<Extract<PrivacySession,{kind:"ready"}>>{
   await asUser(user);
   return {kind:"ready",actorId:user,key,list:async w=>(await db.query<{result:PrivacyState|null}>("select public.list_workspace_privacy($1) result",[w])).rows[0].result,
   register:async(w,id,source,hash,count,sig)=>(await db.query<{result:PrivacyMutation|null}>("select public.register_privacy_preview($1,$2,$3,$4,$5,$6) result",[w,id,source,hash,count,sig])).rows[0].result,
   review:async(w,id,hash,decision,sig)=>(await db.query<{result:PrivacyMutation|null}>("select public.review_privacy_preview($1,$2,$3,$4,$5) result",[w,id,hash,decision,sig])).rows[0].result};
 }
 async function preview(user:string,w:string){
   const r=await privacyRequest(req("POST",w,{operation:"preview",source:"csv",raw:rawCsv,knownNames:[]}),await session(user),w);expect(r.status).toBe(201);
   return await r.json() as {record:PrivacyRecord;maskedText:string;counts:Record<string,number>;externalInference:false};
 }
 async function decide(user:string,w:string,p:{record:PrivacyRecord;maskedText:string},decision:"approve"|"reject"|"simulate",text=p.maskedText){
   const s=await session(user);return privacyRequest(req("POST",w,{operation:"review",previewId:p.record.id,expectedHash:p.record.masked_hash,maskedText:text,decision,acknowledged:true}),s,w);
 }
 it("scrubs before registering only metadata, never persists raw text, alias map or masked text",async()=>{
   const p=await preview(alice,wsA);expect(p.externalInference).toBe(false);expect(p.record.status).toBe("pending_review");expect(textHash(p.maskedText)).toBe(p.record.masked_hash);for(const x of sensitive)expect(p.maskedText).not.toContain(x);
   await sql("reset role");const receipt=(await db.query("select to_jsonb(p) r from privacy_previews p where id=$1",[p.record.id])).rows[0];const audit=(await db.query("select metadata from security_audit_events where target_id=$1",[p.record.id])).rows;
   for(const x of sensitive){expect(JSON.stringify(receipt)).not.toContain(x);expect(JSON.stringify(audit)).not.toContain(x);}
   expect(JSON.stringify(receipt)).not.toContain(p.maskedText);expect(audit).toHaveLength(1);
 });
 it("cannot simulate until exact preview is human reviewed; no external dispatch and no replay",async()=>{
   const p=await preview(alice,wsA);
   expect((await decide(alice,wsA,p,"simulate")).status).toBe(409);
   expect((await decide(alice,wsA,p,"approve",p.maskedText+" altered")).status).toBe(409);
   const approved=await decide(alice,wsA,p,"approve");expect(approved.status).toBe(200);expect((await approved.json()).record.status).toBe("reviewed");
   const sim=await decide(alice,wsA,p,"simulate");expect(sim.status).toBe(200);expect(await sim.json()).toMatchObject({mode:"simulation_only",externalInference:false,rawIdentifiersTransmitted:0,record:{status:"simulated"}});
   expect((await decide(alice,wsA,p,"simulate")).status).toBe(409);
   await sql("reset role");const events=(await db.query<{event_type:string;metadata:{raw_identifiers_transmitted:number;external_inference_attempted:boolean}}>("select event_type,metadata from security_audit_events where target_id=$1 order by created_at",[p.record.id])).rows;expect(events.map(x=>x.event_type)).toEqual(["privacy_previewed","privacy_reviewed","privacy_simulated"]);expect(events.every(x=>x.metadata.raw_identifiers_transmitted===0&&!x.metadata.external_inference_attempted)).toBe(true);
 });
 it("rejects forged server attestations and prevents authenticated callers reading the signing key",async()=>{
   const p=await preview(alice,wsA);await asUser(alice);const id="60000000-0000-0000-0000-000000000001";
   await expect(db.query("select * from private.privacy_signing_key")).rejects.toThrow();
   await expect(db.query("select public.register_privacy_preview($1,$2,'text',$3,1,$4)",[wsA,id,"a".repeat(64),"b".repeat(64)])).rejects.toThrow();
   await expect(db.query("select public.review_privacy_preview($1,$2,$3,'approve',$4)",[wsA,p.record.id,p.record.masked_hash,"b".repeat(64)])).rejects.toThrow();
   await expect(db.query("update privacy_previews set status='reviewed'")).rejects.toThrow();
 });
 it("denies cross-client and same-client different-actor receipts, plus viewer access",async()=>{
   const p=await preview(bob,wsB);const a=await session(alice);
   expect((await privacyRequest(req("GET",wsB),a,wsB)).status).toBe(404);
   expect((await decide(alice,wsA,p,"approve")).status).toBe(404);
   const q=await preview(manager,wsA);expect((await decide(alice,wsA,q,"approve")).status).toBe(404);
   const v=await session(viewer);expect((await privacyRequest(req("GET",wsA),v,wsA)).status).toBe(404);
   await asUser(alice);expect((await db.query("select * from privacy_previews where actor_id=$1",[manager])).rows).toEqual([]);
 });
 it("rejects a preview permanently",async()=>{const p=await preview(alice,wsA);expect((await decide(alice,wsA,p,"reject")).status).toBe(200);expect((await decide(alice,wsA,p,"approve")).status).toBe(409);expect((await decide(alice,wsA,p,"simulate")).status).toBe(409);});
 it("fails closed when signing absent or mismatched, invalid source, cross-origin or unauthenticated",async()=>{
   const command={operation:"preview",source:"csv",raw:rawCsv,knownNames:[]};
   expect((await privacyRequest(req("POST",wsA,command),await session(alice,null),wsA)).status).toBe(503);
   expect((await privacyRequest(req("POST",wsA,command),await session(alice,Buffer.alloc(32,1)),wsA)).status).toBe(503);
   const s=await session(alice);expect((await privacyRequest(req("POST",wsA,{...command,source:"unknown"}),s,wsA)).status).toBe(400);
   expect((await privacyRequest(req("POST",wsA,command,"https://evil.test"),s,wsA)).status).toBe(403);
   expect((await privacyRequest(req("GET",wsA),{kind:"unauthenticated"},wsA)).status).toBe(401);
 });
});

describe("US-3.1 research workspace authorization",()=>{
 async function session(user:string):Promise<ResearchSession>{
   await asUser(user);
   return {kind:"ready",access:async(w,op)=>(await db.query<{value:ResearchAccess|null}>("select public.research_workspace_access($1,$2) value",[w,op])).rows[0].value};
 }
 function req(method:string,w:string,body?:unknown,origin="https://app.test"){return new Request("https://app.test/api/workspaces/"+w+"/research",{method,headers:{"origin":origin,"content-type":"application/json"},...(body?{body:JSON.stringify(body)}:{})});}
 it("allows owner and scoped editor, returns source-linked report with no caching",async()=>{
   for(const [user,w] of [[alice,wsA],[bob,wsB]]){
     const s=await session(user),r=await researchRequest(req("POST",w,researchInput),s,w);
     expect(r.status).toBe(200);expect(r.headers.get("cache-control")).toContain("no-store");
     expect(await r.json()).toMatchObject({report:{version:1,externalInference:false}});
   }
 });
 it("denies cross-tenant, unassigned, missing and viewer access and audits denied scope",async()=>{
   const missing="20000000-0000-0000-0000-000000000099";
   for(const [user,w] of [[alice,wsB],[alice,wsA2],[alice,missing],[viewer,wsA]]){
     const s=await session(user);expect((await researchRequest(req("POST",w,researchInput),s,w)).status).toBe(404);
   }
   await sql("reset role");
   const result=await db.query("select actor_id,attempted_workspace_id from private.workspace_access_denials where operation='research_run'");
   expect(result.rows).toHaveLength(4);
 });
 it("rejects spoofed fields, cross-origin, anonymous and invalid operations",async()=>{
   const s=await session(alice);
   expect((await researchRequest(req("POST",wsA,{...researchInput,workspaceId:wsB}),s,wsA)).status).toBe(400);
   expect((await researchRequest(req("POST",wsA,researchInput,"https://evil.test"),s,wsA)).status).toBe(403);
   expect((await researchRequest(req("GET",wsA),{kind:"unauthenticated"},wsA)).status).toBe(401);
   await expect(db.query("select public.research_workspace_access($1,'write')",[wsA])).rejects.toThrow();
   await asUser(alice,"anon");await expect(db.query("select public.research_workspace_access($1,'research_read')",[wsA])).rejects.toThrow();
 });
});

describe("US-3.2 immutable offer and exact human review",()=>{
 async function session(user:string):Promise<StackSession>{
   await asUser(user);
   const rpc=async<T>(q:string,args:unknown[])=> (await db.query<{r:T|null}>(q,args)).rows[0].r;
   return {kind:"ready",list:w=>rpc<StackState>("select public.list_stack_offers($1) r",[w]),create:(w,x)=>rpc<StackMutation>("select public.create_stack_offer($1,$2,true) r",[w,JSON.stringify(x)]),review:(w,id,h,d,c)=>rpc<StackMutation>("select public.review_stack_offer($1,$2,$3,$4,$5) r",[w,id,h,d,c===null?null:JSON.stringify(c)])};
 }
 function req(method:string,w:string,body?:unknown,origin="https://app.test"){return new Request("https://app.test/api/workspaces/"+w+"/stack",{method,headers:{"origin":origin,"content-type":"application/json"},...(body?{body:JSON.stringify(body)}:{})});}
 async function create(user=alice,w=wsA,input=stackInput){const r=await stackRequest(req("POST",w,{operation:"create",input,privacyReviewed:true}),await session(user),w);expect(r.status).toBe(201);return (await r.json()).offer as StackRecord;}
 async function review(user:string,w:string,o:StackRecord,decision:"approve"|"reject"="approve",hash=o.payload_hash){return stackRequest(req("POST",w,{operation:"review",id:o.id,expectedHash:hash,decision,checklist:decision==="approve"?stackChecks:null}),await session(user),w);}
 it("persists an exact immutable snapshot and approved checklist with transactional audit",async()=>{
   const o=await create();expect(o.input_json).toEqual(stackInput);expect(o.status).toBe("pending_review");
   const s=await session(alice),l=await stackRequest(req("GET",wsA),s,wsA);expect(l.headers.get("cache-control")).toContain("no-store");expect((await l.json()).offers.find((x:StackRecord)=>x.id===o.id)).toEqual(o);
   expect((await review(alice,wsA,o,"approve","a".repeat(64))).status).toBe(409);
   const r=await review(alice,wsA,o);expect(r.status).toBe(200);expect((await r.json()).offer).toMatchObject({status:"approved",reviewed_by:alice,review_checklist:stackChecks});
   expect((await review(alice,wsA,o)).status).toBe(409);
   await sql("reset role");expect((await db.query<{event_type:string}>("select event_type from security_audit_events where target_id=$1 order by created_at",[o.id])).rows.map(x=>x.event_type)).toEqual(["stack_created","stack_approved"]);
 });
 it("blocks approval in SQL when any paid level fails the exact margin threshold",async()=>{
   const o=await create(alice,wsA,{...stackInput,entryCostPaise:19000});
   expect((await review(alice,wsA,o)).status).toBe(422);
   await asUser(alice);const r=await db.query<{status:string}>("select status from stack_offer_versions where id=$1",[o.id]);expect(r.rows[0].status).toBe("pending_review");
 });
 it("enforces role and tenant access, with audit on denied operations",async()=>{
   const ob=await create(bob,wsB);expect((await review(bob,wsB,ob)).status).toBe(404);
   expect((await review(alice,wsA,ob)).status).toBe(404);
   for(const [user,w] of [[alice,wsB],[alice,wsA2],[viewer,wsA]])expect((await stackRequest(req("GET",w),await session(user),w)).status).toBe(404);
   await asUser(alice);expect((await db.query("select id from stack_offer_versions where workspace_id=$1",[wsB])).rows).toEqual([]);
   await sql("reset role");expect((await db.query("select id from private.workspace_access_denials where operation in ('stack_read','stack_review')")).rows.length).toBeGreaterThanOrEqual(5);
 });
 it("rejects direct writes, malformed SQL payloads, unchecked approvals, and missing privacy ack",async()=>{
   const o=await create();await asUser(alice);
   await expect(db.query("update stack_offer_versions set status='approved' where id=$1",[o.id])).rejects.toThrow();
   await expect(db.query("delete from stack_offer_versions where id=$1",[o.id])).rejects.toThrow();
   await expect(db.query("select public.create_stack_offer($1,$2,true)",[wsA,JSON.stringify({...stackInput,tiers:[stackInput.tiers[2],stackInput.tiers[1],stackInput.tiers[0]]})])).rejects.toThrow();
   await expect(db.query("select public.create_stack_offer($1,$2,false)",[wsA,JSON.stringify(stackInput)])).rejects.toThrow();
   await expect(db.query("select public.review_stack_offer($1,$2,$3,'approve',$4)",[wsA,o.id,o.payload_hash,JSON.stringify({...stackChecks,honestPricing:false})])).rejects.toThrow();
 });
 it("rejects cross-origin, spoofing, and anonymous requests; rejection is irreversible",async()=>{
   const o=await create();expect((await review(alice,wsA,o,"reject")).status).toBe(200);expect((await review(alice,wsA,o)).status).toBe(409);
   const s=await session(alice);
   expect((await stackRequest(req("POST",wsA,{operation:"create",input:{...stackInput,agencyId:agencyB},privacyReviewed:true}),s,wsA)).status).toBe(400);
   expect((await stackRequest(req("POST",wsA,{operation:"create",input:stackInput,privacyReviewed:true},"https://evil.test"),s,wsA)).status).toBe(403);
   expect((await stackRequest(req("GET",wsA),{kind:"unauthenticated"},wsA)).status).toBe(401);
 });
});

describe("US-3.3 approved offer to immutable PATH blueprint",()=>{
 async function session(user:string):Promise<PathSession>{
   await asUser(user);
   const rpc=async<T>(q:string,args:unknown[])=>(await db.query<{r:T|null}>(q,args)).rows[0].r;
   return {kind:"ready",list:w=>rpc<PathState>("select public.list_path_blueprints($1) r",[w]),generate:(w,x)=>rpc<PathMutation>("select public.create_path_blueprint($1,$2,true) r",[w,JSON.stringify(x)])};
 }
 async function offerVersion(w=wsA,user=alice,approved=true,entryPrice=9900){
   await asUser(user);const x={...stackInput,entryPricePaise:entryPrice,entryCostPaise:1000};
   const made=(await db.query<{r:{offer:StackRecord}}>("select public.create_stack_offer($1,$2,true) r",[w,JSON.stringify(x)])).rows[0].r.offer;
   if(!approved)return made;
   const r=(await db.query<{r:{offer:StackRecord}}>("select public.review_stack_offer($1,$2,$3,'approve',$4) r",[w,made.id,made.payload_hash,JSON.stringify(stackChecks)])).rows[0].r.offer;
   expect(r.status).toBe("approved");return r;
 }
 function req(method:string,w:string,body?:unknown,origin="https://app.test"){return new Request("https://app.test/api/workspaces/"+w+"/path",{method,headers:{"origin":origin,"content-type":"application/json"},...(body?{body:JSON.stringify(body)}:{})});}
 async function gen(o:StackRecord,user=alice,w=wsA,overrides:Partial<typeof pathInput>={}){return pathRequest(req("POST",w,{operation:"generate",privacyReviewed:true,input:{...pathInput,offerId:o.id,offerHash:o.payload_hash,...overrides}}),await session(user),w);}
 it("persists approved linkage, SQL and TS math parity, scenario and exact source hash with metadata audit",async()=>{
   const o=await offerVersion(),r=await gen(o);expect(r.status).toBe(201);const b=(await r.json()).blueprint as PathRecord;
   expect(b).toMatchObject({offer_id:o.id,offer_hash:o.payload_hash,template_version:1,funnel_type:"direct",recommendation:"direct",result_json:{basePaise:200000,checkoutPaise:202500,projectedPaise:207500}});
   const l=await pathRequest(req("GET",wsA),await session(alice),wsA);expect(l.headers.get("cache-control")).toContain("no-store");const state=await l.json() as PathState;
   const option=state.offers.find(x=>x.id===o.id)!;expect(option).not.toHaveProperty("offerDoc");expect(state.blueprints.find(x=>x.id===b.id)).toEqual(b);expect(buildBlueprint(b.input_json,option).aov).toEqual(b.result_json);
   await sql("reset role");expect((await db.query("select event_type from security_audit_events where target_id=$1",[b.id])).rows).toEqual([{event_type:"path_created"}]);
 });
 it("rejects pending offer or stale hash; lists only approved offers",async()=>{
   const o=await offerVersion(wsA,alice,false);expect((await gen(o)).status).toBe(409);
   const l=await pathRequest(req("GET",wsA),await session(alice),wsA);expect((await l.json()).offers.some((x:{id:string})=>x.id===o.id)).toBe(false);
   const approved=await offerVersion();expect((await gen(approved,alice,wsA,{offerHash:"f".repeat(64)})).status).toBe(409);
 });
 it("enforces approved ₹99 entry for workshop and preserves manual override",async()=>{
   const o=await offerVersion();const r=await gen(o,alice,wsA,{selection:"workshop",tier:"entry"});expect(r.status).toBe(201);expect((await r.json()).blueprint).toMatchObject({funnel_type:"workshop",recommendation:"direct",result_json:{basePaise:9900}});
   expect((await gen(o,alice,wsA,{selection:"workshop",tier:"better"})).status).toBe(422);
   const o2=await offerVersion(wsA,alice,true,20000);expect((await gen(o2,alice,wsA,{selection:"workshop",tier:"entry"})).status).toBe(422);
 });
 it("denies foreign and unassigned workspaces, foreign offer ID, viewer access, and audits denials",async()=>{
   const o=await offerVersion();expect((await gen(o,bob,wsB)).status).toBe(404);
   expect((await gen(o,alice,wsB)).status).toBe(404);expect((await gen(o,viewer,wsA)).status).toBe(404);
   expect((await pathRequest(req("GET",wsA2),await session(alice),wsA2)).status).toBe(404);
   await asUser(bob);expect((await db.query("select id from path_blueprints where workspace_id=$1",[wsA])).rows).toEqual([]);
   await sql("reset role");expect((await db.query("select id from private.workspace_access_denials where operation in ('path_create','path_read')")).rows.length).toBeGreaterThanOrEqual(4);
 });
 it("rejects direct writes, forged preselected options and spoofed requests",async()=>{
   const o=await offerVersion(),r=await gen(o);const b=(await r.json()).blueprint as PathRecord;
   await asUser(alice);await expect(db.query("update path_blueprints set result_json='{}' where id=$1",[b.id])).rejects.toThrow();
   await expect(db.query("delete from path_blueprints where id=$1",[b.id])).rejects.toThrow();
   await expect(db.query("select public.create_path_blueprint($1,$2,true)",[wsA,JSON.stringify({...pathInput,offerId:o.id,offerHash:o.payload_hash,bump:{...pathInput.bump,defaultSelected:true}})])).rejects.toThrow();
   const s=await session(alice);expect((await pathRequest(req("POST",wsA,{operation:"generate",privacyReviewed:true,input:{...pathInput,offerId:o.id,offerHash:o.payload_hash,basePaise:1}}),s,wsA)).status).toBe(400);
   expect((await pathRequest(req("POST",wsA,{operation:"generate",privacyReviewed:true,input:pathInput},"https://evil.test"),s,wsA)).status).toBe(403);
   expect((await pathRequest(req("GET",wsA),{kind:"unauthenticated"},wsA)).status).toBe(401);
 });
 it("SQL independently matches half-up rounding and all six recommendation types",async()=>{
   const o=await offerVersion();const e={label:"Optional",pricePaise:1,takeRateBps:5000,defaultSelected:false as const};
   for(const [goal,type] of [["sale","direct"],["email_lead","lead_magnet"],["workshop","workshop"],["conversation","whatsapp"],["consultation","call_booking"],["cart","ecommerce"]] as const){
     const r=await gen(o,alice,wsA,{goal,tier:"entry",bump:e,upsell:e});expect(r.status).toBe(201);expect((await r.json()).blueprint).toMatchObject({funnel_type:type,recommendation:type,result_json:{basePaise:9900,checkoutPaise:9901,projectedPaise:9901}});
   }
 });
});

describe("US-4.1 immutable landing draft, scoped source linkage and review",()=>{
 async function session(user:string):Promise<Extract<LandingSession,{kind:"ready"}>>{
   await asUser(user);const rpc=async<T>(q:string,args:unknown[])=>(await db.query<{r:T|null}>(q,args)).rows[0].r;
   return {kind:"ready",list:w=>rpc<LandingState>("select public.list_landing_studio($1) r",[w]),generate:(w,x)=>rpc<LandingMutation>("select public.create_landing_draft($1,$2,true) r",[w,JSON.stringify(x)]),review:(w,id,hash,checks)=>rpc<LandingMutation>("select public.record_landing_draft_review($1,$2,$3,$4,true) r",[w,id,hash,checks])};
 }
 function req(method:string,w:string,body?:unknown,origin="https://app.test"){return new Request("https://app.test/api/workspaces/"+w+"/landing",{method,headers:{"origin":origin,"content-type":"application/json"},...(body?{body:JSON.stringify(body)}:{})});}
 async function source(){const s=await session(alice),state=await s.list(wsA);expect(state?.brain).toBeTruthy();const p=state!.paths.find(p=>p.funnel_type==="direct")!;expect(p).toBeTruthy();return {...landingInput,pathId:p.id,pathHash:p.payload_hash,brainId:state!.brain!.id,brainHash:state!.brain!.content_hash};}
 async function generate(user=alice,w=wsA,input?:typeof landingInput){const x=input??await source();return landingRequest(req("POST",w,{operation:"generate",input:x,privacyReviewed:true}),await session(user),w);}
 async function newDraft(){const r=await generate();expect(r.status).toBe(201);return (await r.json()).draft as LandingDraft;}
 it("links exact scoped PATH and active Brain, seeds Brain fields, locks headline and exports inert draft",async()=>{
   const input=await source(),d=await newDraft(),s=await session(alice),r=await landingRequest(req("GET",wsA),s,wsA);expect(r.headers.get("cache-control")).toContain("no-store");const state=await r.json() as LandingState;
   expect(state.brain?.audience).toBeTruthy();expect(state.brain).not.toHaveProperty("sop_delivery");
   const p=state.paths.find(p=>p.id===d.path_id)!;expect(d).toMatchObject({path_hash:p.payload_hash,brain_id:input.brainId,brain_hash:input.brainHash,context_json:{headline:p.headline,basePaise:p.basePaise,copy:input.copy}});
   expect(renderLanding(d).launchAllowed).toBe(false);expect(state.drafts.find(x=>x.id===d.id)).toEqual(d);
   await sql("reset role");expect((await db.query("select event_type from security_audit_events where target_id=$1",[d.id])).rows).toEqual([{event_type:"landing_draft_created"}]);
 });
 it("rejects stale hashes, incompatible format, and missing or foreign source IDs",async()=>{
   const x=await source();expect((await generate(alice,wsA,{...x,pathHash:"f".repeat(64)})).status).toBe(409);
   expect((await generate(alice,wsA,{...x,brainHash:"f".repeat(64)})).status).toBe(409);
   expect((await generate(alice,wsA,{...x,format:"workshop"})).status).toBe(422);
   expect((await generate(alice,wsA,{...x,pathId:"60000000-0000-0000-0000-000000000099"})).status).toBe(404);
 });
 it("requires an active Brain rather than archived versions",async()=>{
   const x=await source();await asUser(alice);const archival=(await db.query<{id:string;content_hash:string}>("select id,content_hash from brain_releases where status='archived' and workspace_id=$1 limit 1",[wsA])).rows[0];
   expect(archival).toBeTruthy();expect((await generate(alice,wsA,{...x,brainId:archival.id,brainHash:archival.content_hash})).status).toBe(409);
 });
 it("records manual attestation only with exact draft hash and reviewer role; no manual override of hard blockers",async()=>{
   const d=await newDraft(),body={operation:"review",draftId:d.id,expectedHash:d.payload_hash,confirmedIds:[5,6],acknowledged:true};
   const s=await session(alice);expect((await landingRequest(req("POST",wsA,{...body,expectedHash:"f".repeat(64)}),s,wsA)).status).toBe(409);
   const r=await landingRequest(req("POST",wsA,body),s,wsA);expect(r.status).toBe(201);expect(await r.json()).toMatchObject({outcome:"reviewed",launchAllowed:false,receipt:{draft_id:d.id,confirmed_ids:[5,6]}});
   expect((await landingRequest(req("POST",wsA,{...body,confirmedIds:[20]}),s,wsA)).status).toBe(400);
   await expect(db.query("select public.record_landing_draft_review($1,$2,$3,array[20],true)",[wsA,d.id,d.payload_hash])).rejects.toThrow();
   expect((await landingRequest(req("POST",wsA,body),await session(viewer),wsA)).status).toBe(404);
 });
 it("denies cross-workspace source and reads, direct mutations and anonymous/cross-origin requests",async()=>{
   const x=await source(),d=await newDraft();expect((await generate(bob,wsB,x)).status).toBe(404);
   expect((await generate(alice,wsB,x)).status).toBe(404);expect((await landingRequest(req("GET",wsA2),await session(alice),wsA2)).status).toBe(404);
   const s=await session(alice);await expect(db.query("update landing_drafts set context_json='{}' where id=$1",[d.id])).rejects.toThrow();await expect(db.query("delete from landing_draft_reviews")).rejects.toThrow();
   expect((await landingRequest(req("POST",wsA,{operation:"generate",input:x,privacyReviewed:true},"https://evil.test"),s,wsA)).status).toBe(403);expect((await landingRequest(req("GET",wsA),{kind:"unauthenticated"},wsA)).status).toBe(401);
   await sql("reset role");expect((await db.query("select id from private.workspace_access_denials where operation like 'landing_%'")).rows.length).toBeGreaterThanOrEqual(4);
 });
});

describe("US-4.2 exact SQL cases, hand verification and gated embed export",()=>{
 async function session(user:string):Promise<Extract<MicroSession,{kind:"ready"}>>{
   await asUser(user);const rpc=async<T>(q:string,args:unknown[])=>(await db.query<{r:T|null}>(q,args)).rows[0].r;
   return {kind:"ready",list:w=>rpc<MicroState>("select public.list_micro_tools($1) r",[w]),create:(w,x)=>rpc<MicroMutation>("select public.create_micro_tool($1,$2) r",[w,JSON.stringify(x)]),review:(w,id,h,d,v)=>rpc<MicroMutation>("select public.review_micro_tool($1,$2,$3,$4,$5,true) r",[w,id,h,d,v]),export:(w,id,h)=>rpc<MicroMutation>("select public.export_micro_tool($1,$2,$3) r",[w,id,h])};
 }
 function req(method:string,w:string,body?:unknown,origin="https://app.test"){return new Request("https://app.test/api/workspaces/"+w+"/micro",{method,headers:{"origin":origin,"content-type":"application/json"},...(body?{body:JSON.stringify(body)}:{})});}
 async function create(k:Kind="emi",user=alice,w=wsA){const r=await microRequest(req("POST",w,{operation:"create",logic:microLogic(k)}),await session(user),w);expect(r.status).toBe(201);return (await r.json()).tool as ToolRecord;}
 async function exportTool(t:ToolRecord,user=alice,w=wsA){return microRequest(req("POST",w,{operation:"export",id:t.id,expectedHash:t.payload_hash}),await session(user),w);}
 async function verify(t:ToolRecord,user=alice,w=wsA,manual=t.test_cases_json.map(c=>c.expected),hash=t.payload_hash){return microRequest(req("POST",w,{operation:"review",id:t.id,expectedHash:hash,decision:"verify",manualResults:manual,acknowledged:true}),await session(user),w);}
 it("generates independent SQL cases for every supported kind, exact TS parity and scoped no-store list",async()=>{
   for(const k of ["emi","roi","fee","package","quiz"] as const){const t=await create(k);expect(t.status).toBe("pending_review");expect(casesMatch(t)).toBe(true);expect(t.test_cases_json).toHaveLength(3);}
   const r=await microRequest(req("GET",wsA),await session(alice),wsA);expect(r.headers.get("cache-control")).toContain("no-store");expect((await r.json()).tools.length).toBeGreaterThanOrEqual(5);
 });
 it("rejects export before verification, wrong arithmetic or stale hash; verifies exact version and audits export",async()=>{
   const t=await create();expect((await exportTool(t)).status).toBe(409);
   expect((await verify(t,alice,wsA,[0,0,0])).status).toBe(422);
   expect((await verify(t,alice,wsA,t.test_cases_json.map(c=>c.expected),"a".repeat(64))).status).toBe(409);
   const r=await verify(t);expect(r.status).toBe(200);const v=(await r.json()).tool as ToolRecord;expect(v.status).toBe("verified");expect(v.manual_results).toEqual(t.test_cases_json.map(c=>c.expected));
   const exp=await exportTool(v);expect(exp.status).toBe(200);expect(await exp.json()).toMatchObject({launchAllowed:false,embed:{payloadHash:t.payload_hash,launchAllowed:false}});
   expect((await verify(t)).status).toBe(409);
   await sql("reset role");expect((await db.query<{event_type:string}>("select event_type from security_audit_events where target_id=$1 order by created_at",[t.id])).rows.map(x=>x.event_type)).toEqual(["micro_created","micro_verified","micro_export_authorized"]);
 });
 it("rejects reviewer editor role, cross-tenant version export, unassigned and viewer access",async()=>{
   const b=await create("roi",bob,wsB);expect((await verify(b,bob,wsB)).status).toBe(404);
   const a=await create("fee");expect((await verify(a)).status).toBe(200);expect((await exportTool(a,bob,wsB)).status).toBe(404);expect((await exportTool(a,viewer,wsA)).status).toBe(404);
   expect((await microRequest(req("GET",wsA2),await session(alice),wsA2)).status).toBe(404);
   await asUser(bob);expect((await db.query("select id from micro_tool_versions where workspace_id=$1",[wsA])).rows).toEqual([]);
   await sql("reset role");expect((await db.query("select id from private.workspace_access_denials where operation like 'micro_%'")).rows.length).toBeGreaterThanOrEqual(4);
 });
 it("rejects direct mutation and SQL-injected custom rules, pre-verification exports and missing ack",async()=>{
   const t=await create("quiz");await asUser(alice);
   await expect(db.query("update micro_tool_versions set status='verified' where id=$1",[t.id])).rejects.toThrow();
   await expect(db.query("delete from micro_tool_versions where id=$1",[t.id])).rejects.toThrow();
   await expect(db.query("select public.create_micro_tool($1,$2)",[wsA,JSON.stringify({...microLogic("quiz"),rule:"arbitrary"})])).rejects.toThrow();
   await expect(db.query("select public.review_micro_tool($1,$2,$3,'verify',$4,false)",[wsA,t.id,t.payload_hash,[1,2,3]])).rejects.toThrow();
   const r=await db.query<{r:{outcome:string}}>("select public.export_micro_tool($1,$2,$3) r",[wsA,t.id,t.payload_hash]);expect(r.rows[0].r.outcome).toBe("conflict");
 });
 it("rejects irreversible version and cross-origin/anonymous requests",async()=>{
   const t=await create("package"),s=await session(alice),body={operation:"review",id:t.id,expectedHash:t.payload_hash,decision:"reject",manualResults:null,acknowledged:true};
   expect((await microRequest(req("POST",wsA,body),s,wsA)).status).toBe(200);expect((await verify(t)).status).toBe(409);expect((await exportTool(t)).status).toBe(409);
   expect((await microRequest(req("POST",wsA,{operation:"create",logic:microLogic("fee")},"https://evil.test"),s,wsA)).status).toBe(403);expect((await microRequest(req("GET",wsA),{kind:"unauthenticated"},wsA)).status).toBe(401);
 });
});

describe("US-4.3 database-derived audit, authorization and fail-closed exact-version prerequisite",()=>{
 async function session(user:string):Promise<Extract<import("../lib/compliance/http").Session,{kind:"ready"}>>{
   await asUser(user);const rpc=async<T>(q:string,args:unknown[])=>(await db.query<{r:T|null}>(q,args)).rows[0].r;
   return {kind:"ready",list:w=>rpc<import("../lib/compliance/model").State>("select public.list_compliance_audits($1) r",[w]),create:(w,x)=>rpc<import("../lib/compliance/model").Mutation>("select public.create_compliance_audit($1,$2) r",[w,JSON.stringify(x)]),review:(w,id,h,d)=>rpc<import("../lib/compliance/model").Mutation>("select public.review_compliance_audit($1,$2,$3,$4,true) r",[w,id,h,d]),gate:(w,id,h)=>rpc<import("../lib/compliance/model").Gate>("select public.check_compliance_gate($1,$2,$3) r",[w,id,h])};
 }
 function req(method:string,w:string,body?:unknown,origin="https://app.test"){return new Request("https://app.test/api/workspaces/"+w+"/compliance",{method,headers:{origin,"content-type":"application/json"},...(body?{body:JSON.stringify(body)}:{})});}
 async function create(x:import("../lib/compliance/model").Input=cleanCompliance(),user=alice,w=wsA){const r=await complianceRequest(req("POST",w,{operation:"create",input:x}),await session(user),w);expect(r.status).toBe(201);return (await r.json()).audit as Audit;}
 async function review(a:Audit,user=alice,w=wsA,hash=a.payload_hash,decision="clear"){return complianceRequest(req("POST",w,{operation:"review",id:a.id,expectedHash:hash,decision,acknowledged:true}),await session(user),w);}
 async function gate(a:Audit,user=alice,w=wsA,hash=a.payload_hash){return complianceRequest(req("POST",w,{operation:"gate",id:a.id,expectedHash:hash}),await session(user),w);}
 it("catalog and database rules match and flag all thirteen classes using deterministic signals",async()=>{
   await sql("reset role");const dbRules=(await db.query<{id:string;framework:string;pattern:string}>("select id,framework,pattern from private.compliance_rules() order by id")).rows;expect(dbRules).toEqual(RULES.map(({id,framework,pattern})=>({id,framework,pattern})).sort((a,b)=>a.id.localeCompare(b.id)));
   const copy="Resetting timer. Pre-ticked order bump. No, I prefer to stay poor. Must install. Cannot cancel. Hide the decline button. Advertised offer unavailable. Hidden GST. Hide the sponsored label. Repeat the popup after decline. Uncheck to not. Charge after cancellation. Your device is infected.";
   const a=await create({...cleanCompliance(),copy});expect(a.findings.filter(f=>f.state==="blocked").map(f=>f.id).sort()).toEqual(RULES.filter(r=>r.framework==="CCPA").map(r=>r.id).sort());expect((await review(a)).status).toBe(422);expect((await gate(a)).status).toBe(422);
 });
 it("finds missing policy links and channel wording, income, health and personal attributes",async()=>{
   const a=await create({...cleanCompliance(),kind:"checkout",copy:"Guaranteed income. Miracle cure. Are you diabetic? Contact us via WhatsApp or email."});
   for(const id of ["policy_links","whatsapp_consent","email_consent","income_claim","health_claim","personal_attributes"])expect(a.findings.find(f=>f.id===id)?.state).toBe("blocked");
   expect((await review(a)).status).toBe(422);
 });
 it("no signals is not a pass; all unknown and observed issues block",async()=>{
   const a=await create({...cleanCompliance(),observations:initialObservations()});expect(a.findings.every(f=>f.state==="unknown")).toBe(true);expect((await review(a)).status).toBe(422);
   const b=await create({...cleanCompliance(),observations:{...cleanCompliance().observations,subscription_trap:"issue"}});expect(b.findings.find(f=>f.id==="subscription_trap")?.state).toBe("blocked");expect((await review(b)).status).toBe(422);
 });
 it("allows only exact hash reviewer clearance, refuses replay or altered hash; actual launch remains off",async()=>{
   const a=await create();expect((await gate(a)).status).toBe(422);expect((await review(a,alice,wsA,"a".repeat(64))).status).toBe(409);
   const r=await review(a);expect(r.status).toBe(200);expect((await r.json()).audit.status).toBe("cleared");
   const g=await gate(a);expect(g.status).toBe(200);expect(await g.json()).toMatchObject({complianceCleared:true,launchAllowed:false,payloadHash:a.payload_hash});
   expect((await gate(a,alice,wsA,"b".repeat(64))).status).toBe(422);expect((await review(a)).status).toBe(409);
   await sql("reset role");expect((await db.query("select event_type from security_audit_events where target_id=$1 order by created_at",[a.id])).rows).toEqual([{event_type:"compliance_audit_created"},{event_type:"compliance_audit_cleared"}]);
 });
 it("forces saved landing placeholder issues and checks exact linked source hash",async()=>{
   await asUser(alice);const d=(await db.query<{id:string;payload_hash:string}>("select id,payload_hash from landing_drafts where workspace_id=$1 limit 1",[wsA])).rows[0];expect(d).toBeDefined();
   const x={...cleanCompliance(),kind:"landing" as const,copy:"",landingId:d.id,landingHash:d.payload_hash};const a=await create(x);
   expect(a.landing_hash).toBe(d.payload_hash);for(const id of ["proof","policy_links","email_consent","whatsapp_consent","privacy_notice"])expect(a.findings.find(f=>f.id===id)?.state).toBe("blocked");
   expect((await review(a)).status).toBe(422);expect((await complianceRequest(req("POST",wsA,{operation:"create",input:{...x,landingHash:"a".repeat(64)}}),await session(alice),wsA)).status).toBe(409);
 });
 it("denies editors clearance, other tenants, direct writes, cross-origin and anonymous",async()=>{
   const b=await create(cleanCompliance(),bob,wsB);expect((await review(b,bob,wsB)).status).toBe(404);const a=await create();
   expect((await gate(a,bob,wsB)).status).toBe(404);expect((await review(a,viewer,wsA)).status).toBe(404);
   await asUser(bob);expect((await db.query("select id from compliance_audits where workspace_id=$1",[wsA])).rows).toEqual([]);
   await asUser(alice);await expect(db.query("update compliance_audits set status='cleared' where id=$1",[a.id])).rejects.toThrow();
   await expect(db.query("delete from compliance_audits where id=$1",[a.id])).rejects.toThrow();
   expect((await complianceRequest(req("POST",wsA,{operation:"create",input:cleanCompliance()},"https://evil.test"),await session(alice),wsA)).status).toBe(403);
   expect((await complianceRequest(req("GET",wsA),{kind:"unauthenticated"},wsA)).status).toBe(401);
   await sql("reset role");expect((await db.query("select id from private.workspace_access_denials where operation like 'compliance_%'")).rows.length).toBeGreaterThanOrEqual(3);
 });
});

describe("US-5.1 Meta plan source binding, phased allocation, creative and central human gate",()=>{
 async function session(user:string):Promise<Extract<MetaSession,{kind:"ready"}>>{
   await asUser(user);const rpc=async<T>(q:string,args:unknown[])=>(await db.query<{r:T|null}>(q,args)).rows[0].r;
   return {kind:"ready",list:w=>rpc<MetaState>("select public.list_meta_studio($1) r",[w]),create:(w,x)=>rpc<MetaMutation>("select public.create_meta_plan($1,$2) r",[w,JSON.stringify(x)]),submit:(w,id,h)=>rpc<MetaSubmit>("select public.submit_meta_plan($1,$2,$3) r",[w,id,h]),gate:(w,id,h)=>rpc<MetaGate>("select public.check_meta_plan_gate($1,$2,$3) r",[w,id,h])};
 }
 function req(method:string,w:string,body?:unknown,origin="https://app.test"){return new Request("https://app.test/api/workspaces/"+w+"/meta",{method,headers:{origin,"content-type":"application/json"},...(body?{body:JSON.stringify(body)}:{})});}
 async function sources(approved=true,econ=sample,w=wsA,user=alice){await asUser(user);
   const o=(await db.query<{r:{offer:StackRecord}}>("select public.create_stack_offer($1,$2,true) r",[w,JSON.stringify(stackInput)])).rows[0].r.offer;
   if(approved)await db.query("select public.review_stack_offer($1,$2,$3,'approve',$4)",[w,o.id,o.payload_hash,JSON.stringify(stackChecks)]);
   const e=(await db.query<{r:Sheet}>("select public.save_workspace_economics($1,$2) r",[w,JSON.stringify(econ)])).rows[0].r;
   return {...metaInput,offerId:o.id,offerHash:o.payload_hash,economicsId:e.id};
 }
 async function create(input:MetaInput,user=alice,w=wsA){const r=await metaRequest(req("POST",w,{operation:"create",input}),await session(user),w);expect(r.status).toBe(201);return (await r.json()).plan as MetaPlan;}
 async function op(p:MetaPlan,operation:"submit"|"gate",user=alice,w=wsA,h=p.payload_hash){return metaRequest(req("POST",w,{operation,id:p.id,expectedHash:h}),await session(user),w);}
 it("builds exact approved sources, six distinct briefs, named ads, safe zones and screened neutral copy",async()=>{
   const x=await sources(),p=await create(x),r=p.result_json;
   expect(p.offer_hash).toBe(x.offerHash);expect(p.economics_id).toBe(x.economicsId);expect(r).toMatchObject(metaAllocation(x.dailyBudgetPaise,x.structure,r.eventCeilingPaise));
   expect(r.macPaise).toBe(calculateSheet(sample).mac);expect(r.eventCeilingPaise).toBe(calculateSheet(sample).maxLeadCost);
   expect(r.concepts).toHaveLength(6);expect(r.concepts.map(c=>c.key)).toEqual(META_CONCEPTS.map(c=>c.key));expect(r.concepts.every(c=>!/\b(you|your|diabetic|guaranteed income)\b/i.test(c.primaryText))).toBe(true);
   expect(r.copySignals.map(s=>s.id)).toEqual(expect.arrayContaining(["personal_attributes","income_claim","second_person"]));
   expect(r.adSets.find(s=>s.key==="testing")?.ads).toHaveLength(6);expect(r.utm).toContain("{{campaign.id}}");expect(r.utm).toContain("{{ad.id}}");expect(r.safeZones.map(s=>s.ratio)).toEqual(["9:16","4:5"]);expect(r.launchAllowed).toBe(false);
 });
 it("uses alternate cold phases and mutually exclusive intended warm/cold audience maps in both structures",async()=>{
   const x=await sources();
   for(const structure of ["three_ad_sets","two_campaigns"] as const){const p=await create({...x,structure,event:"purchase"}),r=p.result_json;
     expect(r).toMatchObject(metaAllocation(x.dailyBudgetPaise,structure,r.eventCeilingPaise));expect(r.eventCeilingPaise).toBe(calculateSheet(sample).maxNetMediaCpa);
     for(const phase of ["test","scale_only"] as const)expect(r.adSets.filter(s=>s.phase===phase||s.phase==="both").reduce((acc,s)=>acc+s.budgetPaise,0)).toBe(x.dailyBudgetPaise);
     expect(r.adSets.filter(s=>s.key!=="retargeting").every(s=>["buyers_180d","leads_30d","engaged_30d"].every(a=>s.exclude.includes(a)))).toBe(true);expect(r.adSets.find(s=>s.key==="winners")?.phase).toBe("scale_only");
     expect(r.campaigns.length).toBe(structure==="two_campaigns"?2:1);
   }
 });
 it("blocks pending or mismatched offers, foreign workspace and invalid payloads",async()=>{
   const x=await sources(false);expect((await metaRequest(req("POST",wsA,{operation:"create",input:x}),await session(alice),wsA)).status).toBe(409);
   const y=await sources();expect((await metaRequest(req("POST",wsA,{operation:"create",input:{...y,offerHash:"f".repeat(64)}}),await session(alice),wsA)).status).toBe(409);
   expect((await metaRequest(req("POST",wsB,{operation:"create",input:y}),await session(bob),wsB)).status).toBe(404);
   await asUser(alice);await expect(db.query("select public.create_meta_plan($1,$2)",[wsA,JSON.stringify({...y,live:true})])).rejects.toThrow();
 });
 it("submits idempotent exact envelope to central queue; verifies human review but not compliance or launch",async()=>{
   const p=await create(await sources());expect((await op(p,"gate")).status).toBe(422);expect((await op(p,"submit",alice,wsA,"b".repeat(64))).status).toBe(409);
   const s=await op(p,"submit");expect(s.status).toBe(200);const q=(await s.json()).entry as Approval;expect(q.payload_json.after).toContain(p.payload_hash);expect(q.payload_json.targetRef).toBe("meta:"+p.id);
   expect((await (await op(p,"submit")).json()).entry.id).toBe(q.id);expect((await op(p,"gate")).status).toBe(422);
   await asUser(alice);const approved=(await db.query<{r:{entry:Approval}}>("select public.decide_workspace_approval($1,$2,'approve',$3) r",[wsA,q.id,q.payload_hash])).rows[0].r.entry;expect(approved.status).toBe("approved");
   const g=await op(p,"gate");expect(g.status).toBe(200);expect(await g.json()).toMatchObject({humanApprovalRecorded:true,complianceVerified:false,launchAllowed:false});
   expect((await op(p,"gate",alice,wsA,"b".repeat(64))).status).toBe(422);
 });
 it("rejects spoofed central approval envelope and blocks economics with no event ceiling",async()=>{
   const p=await create(await sources());await asUser(alice);
   const fake=(await db.query<{r:{entry:Approval}}>("select public.submit_workspace_approval($1,$2,true,'publish_ad',$3) r",[wsA,p.id,JSON.stringify({targetRef:"meta:"+p.id,before:"None",after:"unrelated approval"})])).rows[0].r.entry;
   await db.query("select public.decide_workspace_approval($1,$2,'approve',$3)",[wsA,fake.id,fake.payload_hash]);expect((await op(p,"gate")).status).toBe(422);expect((await op(p,"submit")).status).toBe(409);
   const blocked=await create(await sources(true,{...sample,desiredProfit:200000}));expect(blocked.result_json.eventCeilingPaise).toBe(0);expect((await op(blocked,"submit")).status).toBe(422);
 });
 it("denies other workspaces and viewers, direct mutations, anonymous and cross-origin calls",async()=>{
   const p=await create(await sources());expect((await op(p,"submit",bob,wsB)).status).toBe(404);expect((await op(p,"gate",viewer,wsA)).status).toBe(404);
   await asUser(bob);expect((await db.query("select id from meta_campaign_plans where workspace_id=$1",[wsA])).rows).toEqual([]);
   await asUser(alice);await expect(db.query("update meta_campaign_plans set payload_hash=$1 where id=$2",["a".repeat(64),p.id])).rejects.toThrow();
   expect((await metaRequest(req("POST",wsA,{operation:"submit",id:p.id,expectedHash:p.payload_hash},"https://evil.test"),await session(alice),wsA)).status).toBe(403);
   expect((await metaRequest(req("GET",wsA),{kind:"unauthenticated"},wsA)).status).toBe(401);
   await sql("reset role");expect((await db.query("select id from private.workspace_access_denials where operation like 'meta_%'")).rows.length).toBeGreaterThanOrEqual(3);
 });
});

describe("US-5.2 Google Ads SQL keyword planner, validated creative, and gated paused CSV exports",()=>{
 async function session(user:string):Promise<Extract<GoogleSession,{kind:"ready"}>>{
   await asUser(user);const rpc=async<T>(q:string,args:unknown[])=>(await db.query<{r:T|null}>(q,args)).rows[0].r;
   return {kind:"ready",list:w=>rpc<GoogleState>("select public.list_google_ads_studio($1) r",[w]),create:(w,x)=>rpc<GoogleMutation>("select public.create_google_ads_plan($1,$2) r",[w,JSON.stringify(x)]),submit:(w,id,h)=>rpc<GoogleSubmit>("select public.submit_google_ads_plan($1,$2,$3) r",[w,id,h]),export:(w,id,h)=>rpc<GoogleExport>("select public.export_google_ads_plan($1,$2,$3) r",[w,id,h])};
 }
 function req(method:string,w:string,body?:unknown,origin="https://app.test"){return new Request("https://app.test/api/workspaces/"+w+"/google-ads",{method,headers:{origin,"content-type":"application/json"},...(body?{body:JSON.stringify(body)}:{})});}
 async function create(x:GoogleInput=googleInput,user=alice,w=wsA){const r=await googleRequest(req("POST",w,{operation:"create",input:x}),await session(user),w);expect(r.status).toBe(201);return (await r.json()).plan as GooglePlan;}
 async function op(p:GooglePlan,operation:"submit"|"export",user=alice,w=wsA,h=p.payload_hash){return googleRequest(req("POST",w,{operation,id:p.id,expectedHash:h}),await session(user),w);}
 it("normalizes/deduplicates, tightly clusters lexical buying-intent terms and retains reasons for every held seed",async()=>{
   const p=await create(),r=p.result_json;expect(r.duplicatesRemoved).toBe(2);expect(r.uniqueTerms).toBe(11);expect(r.terms.length).toBe(11);
   expect(r.groups.map(g=>g.theme)).toEqual(["accounting software","crm software"]);expect(r.groups.find(g=>g.theme==="crm software")?.keywords.map(k=>k.term)).toEqual(["buy crm software","crm software demo","crm software pricing"]);
   expect(r.held.find(t=>t.term==="crm software jobs")?.state).toBe("negative_conflict");expect(r.held.find(t=>t.term==="crm software muft")?.negative).toBe("muft");expect(r.held.find(t=>t.term==="what is crm")?.state).toBe("research_or_support");expect(r.held.find(t=>t.term==="crm")?.state).toBe("intent_unverified");expect(r.held.find(t=>t.term==="your crm software")?.state).toBe("policy_review");
   expect(r.groups.every(g=>g.keywords.every(k=>k.matchTypes.join()==="Phrase,Exact"))).toBe(true);expect(r.launchAllowed).toBe(false);
 });
 it("SQL catalog matches UI, optional negative categories and custom phrases never silently include a conflict",async()=>{
   await sql("reset role");const dbRows=(await db.query<{category:string;term:string}>("select * from private.google_negative_catalog() order by category,term")).rows;expect(dbRows).toEqual(Object.entries(GOOGLE_NEGATIVES).flatMap(([category,terms])=>terms.map(term=>({category,term}))).sort((a,b)=>a.category.localeCompare(b.category)||a.term.localeCompare(b.term)));
   const a=await create({...googleInput,seeds:["training services pricing","crm software pricing","crm software demo"],negativeCategories:[],customNegatives:["crm software"]});
   expect(a.result_json.negativeKeywords).toEqual([{term:"crm software",categories:["custom"],matchType:"Negative phrase"}]);expect(a.result_json.groups.map(g=>g.theme)).toEqual(["training services"]);expect(a.result_json.held.length).toBe(2);
 });
 it("generates unique bounded RSAs and separate incomplete PMax themes/assets plus ValueTrack",async()=>{
   const a=await create({...googleInput,seeds:["software services pricing","service details pricing","consulting company with very very long descriptive niche pricing"]});const r=a.result_json;
   expect(r.groups).toHaveLength(3);
   for(const g of r.groups){expect(validRSA(g.rsa)).toBe(true);expect(g.pmax.headlines.some(v=>v.length<=15)).toBe(true);expect(g.pmax.longHeadlines.every(v=>v.length<=90)).toBe(true);expect(g.pmax.searchThemes.length).toBeLessThanOrEqual(50);expect(g.pmax.ready).toBe(false);expect(g.rsa.sitelinkSuggestions.every(v=>v.url===null)).toBe(true);}
   expect(r.suffix).toContain("{campaignid}");expect(r.suffix).toContain("{adgroupid}");expect(r.suffix).toContain("{keyword}");expect(r.suffix).toContain("{matchtype}");
 });
 it("requires central exact approval prior to server-side paused Editor and empty offline template export",async()=>{
   const p=await create();expect((await op(p,"export")).status).toBe(422);expect((await op(p,"submit",alice,wsA,"b".repeat(64))).status).toBe(409);
   const s=await op(p,"submit");expect(s.status).toBe(200);const q=(await s.json()).entry as Approval;expect(q.payload_json.after).toContain(p.payload_hash);expect(q.payload_json.targetRef).toBe("google:"+p.id);
   expect((await (await op(p,"submit")).json()).entry.id).toBe(q.id);expect((await op(p,"export")).status).toBe(422);
   await asUser(alice);const approved=(await db.query<{r:{entry:Approval}}>("select public.decide_workspace_approval($1,$2,'approve',$3) r",[wsA,q.id,q.payload_hash])).rows[0].r.entry;expect(approved.status).toBe("approved");
   const e=await op(p,"export");expect(e.status).toBe(200);const b=await e.json();expect(b).toMatchObject({payloadHash:p.payload_hash,launchAllowed:false,complianceVerified:false,approvalId:q.id});expect(b.files).toHaveLength(6);
   const k=b.files.find((f:{name:string})=>f.name==="google-search-keywords.csv").content;expect(k).toContain('"phrase","Paused"');expect(k).toContain('"exact","Paused"');expect(k).not.toContain("crm software jobs");
   const a=b.files.find((f:{name:string})=>f.name==="google-search-rsa.csv").content;expect(a).toContain('"Headline 15"');expect(a).toContain('"Description 4"');expect(a).toContain('"Paused"');expect(a).toContain(p.result_json.landingUrl);
   expect(b.files.find((f:{name:string})=>f.name==="weekly-qualified-lead-template.csv").content).toContain("Parameters:TimeZone=+0530");
   expect((await op(p,"export",alice,wsA,"a".repeat(64))).status).toBe(422);
   await sql("reset role");expect((await db.query("select event_type from security_audit_events where target_id=$1 order by created_at",[p.id])).rows).toEqual([{event_type:"google_plan_created"},{event_type:"google_draft_export_authorized"}]);
 });
 it("rejects unrelated central envelope even when approved; no eligible seeds cannot submit",async()=>{
   const p=await create();await asUser(alice);const fake=(await db.query<{r:{entry:Approval}}>("select public.submit_workspace_approval($1,$2,true,'publish_ad',$3) r",[wsA,p.id,JSON.stringify({targetRef:"google:"+p.id,before:"None",after:"unrelated approval"})])).rows[0].r.entry;
   await db.query("select public.decide_workspace_approval($1,$2,'approve',$3)",[wsA,fake.id,fake.payload_hash]);expect((await op(p,"export")).status).toBe(422);expect((await op(p,"submit")).status).toBe(409);
   const b=await create({...googleInput,seeds:["crm","crm jobs","crm free"]});expect(b.result_json.groups).toHaveLength(0);expect((await op(b,"submit")).status).toBe(422);
 });
 it("denies foreign workspace/viewer, direct SQL tampering, anonymous and cross-origin",async()=>{
   const p=await create();expect((await op(p,"submit",bob,wsB)).status).toBe(404);expect((await op(p,"export",viewer,wsA)).status).toBe(404);
   await asUser(bob);expect((await db.query("select id from google_ads_plans where workspace_id=$1",[wsA])).rows).toEqual([]);
   await asUser(alice);await expect(db.query("update google_ads_plans set payload_hash=$1 where id=$2",["a".repeat(64),p.id])).rejects.toThrow();await expect(db.query("select public.create_google_ads_plan($1,$2)",[wsA,JSON.stringify({...googleInput,landingUrl:"http://example.test"})])).rejects.toThrow();
   expect((await googleRequest(req("POST",wsA,{operation:"submit",id:p.id,expectedHash:p.payload_hash},"https://evil.test"),await session(alice),wsA)).status).toBe(403);
   expect((await googleRequest(req("GET",wsA),{kind:"unauthenticated"},wsA)).status).toBe(401);
   await sql("reset role");expect((await db.query("select id from private.workspace_access_denials where operation like 'google_%'")).rows.length).toBeGreaterThanOrEqual(2);
 });
});

describe("US-5.3 scoped diagnostics source and recommendation-only CSV API",()=>{
 async function session(user:string):Promise<Extract<DiagSession,{kind:"ready"}>>{
   await asUser(user);const rpc=async<T>(q:string,args:unknown[])=>(await db.query<{r:T|null}>(q,args)).rows[0].r;
   return {kind:"ready",list:w=>rpc<DiagAccess>("select public.list_diagnostics_context($1) r",[w]),source:(w,id)=>rpc<DiagSource>("select public.get_diagnostics_economics($1,$2) r",[w,id])};
 }
 function req(method:string,w:string,body?:unknown,origin="https://app.test"){return new Request("https://app.test/api/workspaces/"+w+"/diagnostics",{method,headers:{origin,"content-type":"application/json"},...(body?{body:JSON.stringify(body)}:{})});}
 async function sourceId(){await asUser(alice);return (await db.query<{r:Sheet}>("select public.save_workspace_economics($1,$2) r",[wsA,JSON.stringify(sample)])).rows[0].r.id;}
 it("lists authorized saved economics and independently validates exact source before report",async()=>{
   const id=await sourceId(),s=await session(alice),l=await diagnosticsRequest(req("GET",wsA),s,wsA);expect(l.status).toBe(200);expect(l.headers.get("cache-control")).toContain("no-store");expect((await l.json()).economics.some((e:{id:string})=>e.id===id)).toBe(true);
   const r=await diagnosticsRequest(req("POST",wsA,{...diagInput(),economicsId:id}),s,wsA);expect(r.status).toBe(200);const b=await r.json();expect(b.autoSpendAllowed).toBe(false);expect(b.report.source).toMatchObject({id,macPaise:calculateSheet(sample).mac,maxLeadCostPaise:calculateSheet(sample).maxLeadCost});expect(b.report.source.hash).toMatch(/^[a-f0-9]{64}$/);expect(b.report.rawDataPersisted).toBe(false);expect(b.report.fatigue[0].status).toBe("flagged");
 });
 it("denies cross-workspace source ID, viewer, unassigned, malformed and anonymous requests",async()=>{
   const id=await sourceId(),x={...diagInput(),economicsId:id};
   expect((await diagnosticsRequest(req("POST",wsB,x),await session(bob),wsB)).status).toBe(404);
   expect((await diagnosticsRequest(req("GET",wsA),await session(viewer),wsA)).status).toBe(404);
   expect((await diagnosticsRequest(req("POST",wsA,x),await session(bob),wsA)).status).toBe(404);
   expect((await diagnosticsRequest(req("POST",wsA,x,"https://evil.test"),await session(alice),wsA)).status).toBe(403);
   expect((await diagnosticsRequest(req("POST",wsA,{...x,autoSpend:true}),await session(alice),wsA)).status).toBe(400);
   expect((await diagnosticsRequest(req("POST",wsA,{...x,metaCsv:"bad"}),await session(alice),wsA)).status).toBe(400);
   expect((await diagnosticsRequest(req("GET",wsA),{kind:"unauthenticated"},wsA)).status).toBe(401);
   await sql("reset role");expect((await db.query("select id from private.workspace_access_denials where operation like 'diagnostics_%'")).rows.length).toBeGreaterThanOrEqual(3);
 });
});

describe("US-6.1 SEO audit access and client review role",()=>{
 it("permits assigned editors to prepare but not review; denies viewer, foreign and anonymous",async()=>{
   const access=async(user:string,id:string,review:boolean)=>{await asUser(user);return (await db.query<{r:{role:string}|null}>("select public.seo_workspace_access($1,$2) r",[id,review])).rows[0].r;};
   expect(await access(alice,wsA,true)).toMatchObject({role:"owner"});
   expect(await access("30000000-0000-0000-0000-000000000004",wsA,true)).toMatchObject({role:"admin"});
   expect(await access("30000000-0000-0000-0000-000000000005",wsA,true)).toMatchObject({role:"manager"});
   expect(await access(bob,wsB,false)).toMatchObject({role:"editor"});
   expect(await access(bob,wsB,true)).toBeNull();expect(await access(bob,wsA,false)).toBeNull();expect(await access(viewer,wsA,false)).toBeNull();expect(await access(alice,wsA2,false)).toBeNull();
   await asUser("","anon");await expect(db.query("select public.seo_workspace_access($1,false)",[wsA])).rejects.toThrow();
   await sql("reset role");expect((await db.query("select id from private.workspace_access_denials where operation in ('seo_read','seo_review')")).rows.length).toBe(4);
 });
});

describe("US-6.2 GEO content draft and reviewer authorization",()=>{
 it("allows assigned content editors and privileged reviewers; denies viewer, foreign and anonymous",async()=>{
   const access=async(user:string,id:string,review:boolean)=>{await asUser(user);return (await db.query<{r:{role:string}|null}>("select public.geo_workspace_access($1,$2) r",[id,review])).rows[0].r;};
   expect(await access(alice,wsA,true)).toMatchObject({role:"owner"});
   expect(await access("30000000-0000-0000-0000-000000000004",wsA,true)).toMatchObject({role:"admin"});
   expect(await access("30000000-0000-0000-0000-000000000005",wsA,true)).toMatchObject({role:"manager"});
   expect(await access(bob,wsB,false)).toMatchObject({role:"editor"});
   expect(await access(bob,wsB,true)).toBeNull();expect(await access(bob,wsA,false)).toBeNull();expect(await access(viewer,wsA,false)).toBeNull();expect(await access(alice,wsA2,false)).toBeNull();
   await asUser("","anon");await expect(db.query("select public.geo_workspace_access($1,false)",[wsA])).rejects.toThrow();
   await sql("reset role");expect((await db.query("select id from private.workspace_access_denials where operation in ('geo_read','geo_review')")).rows.length).toBe(4);
 });
});

describe("US-6.3 mother content, exact brand release and internal calendar",()=>{
 async function getBrand(){await asUser(alice);const v=(await db.query<{r:import("../lib/content/model").State}>("select public.list_content_factory($1) r",[wsA])).rows[0].r;expect(v.brand).not.toBeNull();return v.brand!;}
 const input=async(key:string)=>{const {contentInput}=await import("./content-fixture");return contentInput(await getBrand(),"60000000-0000-0000-0000-"+key.padStart(12,"0"));};
 type P=import("../lib/content/model").Package;
 type M=import("../lib/content/model").Mutation;
 async function create(x:import("../lib/content/model").Input,user=alice,w=wsA){await asUser(user);return (await db.query<{r:M|null}>("select public.create_content_package($1,$2::jsonb) r",[w,JSON.stringify(x)])).rows[0].r;}
 async function valid(key:string){const x=await input(key);const r=await create(x);expect(r?.outcome).toBe("ok");if(r?.outcome!=="ok")throw Error("create failed");return {x,p:r.package};}
 async function review(p:P,decision="approve",user=alice,h=p.payload_hash,checked=true){await asUser(user);return (await db.query<{r:M|null}>("select public.review_content_package($1,$2,$3,$4,$5) r",[wsA,p.id,h,decision,checked])).rows[0].r;}
 async function schedule(p:P,user=alice,h=p.payload_hash){await asUser(user);return (await db.query<{r:M|null}>("select public.schedule_content_package($1,$2,$3,current_date+1) r",[wsA,p.id,h])).rows[0].r;}
 it("creates exactly twelve unique calendar assets plus internal anchor, uses supplied facts and active brand",async()=>{
   const {p}=await valid("1");
   const {TYPES,DEFAULT_BANNED}=await import("../lib/content/model");
   expect(p.status).toBe("draft");expect(p.result_json.assets.map(a=>a.kind)).toEqual([...TYPES]);expect(p.calendar).toHaveLength(12);expect(p.calendar.every(c=>c.status==="draft"&&c.planned_for===null)).toBe(true);
   expect(new Set(p.result_json.assets.map(a=>a.hook)).size).toBe(12);expect(p.result_json.assets.every(a=>a.hook&&a.cta&&a.reason&&a.script.includes(a.cta))).toBe(true);expect(p.result_json.gaps).toEqual([]);
   expect(p.result_json.brandGuidance.tone).toBe((await getBrand()).tone);expect(p.brand_hash).toBe((await getBrand()).hash);
   const reels=p.result_json.assets.filter(a=>a.kind.startsWith("reel_"));expect(reels.every(a=>a.script.endsWith("Loop back: "+a.hook))).toBe(true);
   expect(p.result_json.assets[0].script).toContain("12 example items");expect(p.result_json.assets.find(a=>a.kind==="carousel")?.script).toContain("Slide 6");expect(p.result_json.assets.find(a=>a.kind==="story_sequence")?.script).toContain("Frame 5");
   expect(p.result_json.bannedTerms).toEqual(expect.arrayContaining([...DEFAULT_BANNED,"magic trick"]));
   const time=p.result_json.estimatedTimeline;expect(time[1].sourceStartSec).toBe(10);expect(time[1].sourceEndSec).toBe(24);expect(time.every((v,i)=>v.endSec>v.startSec&&(i===0?v.startSec===0:v.startSec===time[i-1].endSec))).toBe(true);
   await asUser(alice);expect((await db.query("select id from public.content_calendar where package_id=$1",[p.id])).rows).toHaveLength(13);
 });
 it("idempotent request, conflict on changed input and stale or foreign brand",async()=>{
   const {x,p}=await valid("2");const retry=await create(x);expect(retry?.outcome==="ok"&&retry.package.id).toBe(p.id);
   expect(await create({...x,topic:"Changed"})).toMatchObject({outcome:"conflict"});
   expect(await create({...x,requestKey:"60000000-0000-0000-0000-000000000003",brandHash:"a".repeat(64)})).toMatchObject({outcome:"conflict"});
   expect(await create({...x,requestKey:"60000000-0000-0000-0000-000000000004",brandId:"60000000-0000-0000-0000-000000000099"})).toMatchObject({outcome:"conflict"});
 });
 it("topic-only and hype-containing source drafts save twelve but cannot approve; no prohibited public wording",async()=>{
   const x=await input("5");const bare=await create({...x,segments:[],sourceRef:"",mode:"brief"});expect(bare?.outcome).toBe("ok");
   if(bare?.outcome!=="ok")throw Error("draft failed");expect(bare.package.calendar).toHaveLength(12);expect(bare.package.result_json.gaps).not.toHaveLength(0);expect(await review(bare.package)).toMatchObject({outcome:"blocked"});
   const y=await input("6");y.segments[0].text="This is a guaranteed miracle and magic trick.";const r=await create(y);expect(r?.outcome).toBe("ok");if(r?.outcome!=="ok")throw Error("draft failed");
   expect(r.package.result_json.assets.every(a=>!/guaranteed|miracle|magic trick/i.test(a.script))).toBe(true);expect(r.package.result_json.gaps).not.toHaveLength(0);expect(await review(r.package)).toMatchObject({outcome:"blocked"});
   expect(await create({...await input("7"),topic:"Guaranteed results"})).toMatchObject({outcome:"invalid"});
 });
 it("rejects private data, invalid timing and direct forged payloads",async()=>{
   const x=await input("8");x.segments[0].text="Contact fake@example.test to ask.";expect(await create(x)).toMatchObject({outcome:"invalid"});
   const y=await input("9");y.segments[1].startSec=11;expect(await create(y)).toMatchObject({outcome:"invalid"});
   expect(await create({...await input("10"),authorized:false} as unknown as import("../lib/content/model").Input)).toMatchObject({outcome:"invalid"});
 });
 it("exact owner/manager review before internal date planning, no external schedule for editing plan or mother",async()=>{
   const {p}=await valid("11");expect(await schedule(p)).toMatchObject({outcome:"blocked"});expect(await review(p,"approve",alice,"b".repeat(64))).toMatchObject({outcome:"conflict"});expect(await review(p,"approve",alice,p.payload_hash,false)).toMatchObject({outcome:"invalid"});
   const a=await review(p,"approve","30000000-0000-0000-0000-000000000005");expect(a?.outcome).toBe("ok");if(a?.outcome!=="ok")throw Error("review failed");expect(a.package.calendar.every(c=>c.status==="approved")).toBe(true);
   expect(await review(p)).toMatchObject({outcome:"conflict"});
   const r=await schedule(a.package);expect(r?.outcome).toBe("ok");if(r?.outcome!=="ok")throw Error("planning failed");
   expect(r.package.status).toBe("scheduled");expect(r.package.calendar.filter(c=>c.status==="scheduled")).toHaveLength(11);expect(r.package.calendar.find(c=>c.asset_type==="edit_plan")).toMatchObject({status:"approved",planned_for:null});expect(new Set(r.package.calendar.filter(c=>c.planned_for).map(c=>c.planned_for)).size).toBe(7);
   expect(await schedule(r.package)).toMatchObject({outcome:"blocked"});
 });
 it("denies unauthorized roles and cross-workspace reads/writes; verifies child row tamper gate and immutable package",async()=>{
   const {x,p}=await valid("12");
   expect(await create(x,bob,wsA)).toBeNull();expect(await review(p,"approve",viewer)).toBeNull();expect(await schedule(p,bob)).toBeNull();
   await asUser(bob);expect((await db.query("select id from content_packages where id=$1",[p.id])).rows).toEqual([]);expect((await db.query("select id from content_calendar where package_id=$1",[p.id])).rows).toEqual([]);
   await asUser(viewer);expect((await db.query("select id from content_calendar where package_id=$1",[p.id])).rows).toEqual([]);
   await asUser(alice);await expect(db.query("update content_calendar set script='tampered' where package_id=$1",[p.id])).rejects.toThrow();await expect(db.query("update content_packages set status='approved' where id=$1",[p.id])).rejects.toThrow();
   await sql("reset role");await expect(db.query("update content_packages set input_json='{}' where id=$1",[p.id])).rejects.toThrow();
   await db.query("update content_calendar set script='tampered' where package_id=$1 and asset_type='reel_1'",[p.id]);expect(await review(p)).toMatchObject({outcome:"conflict"});
 });
 it("assigned editor creates and reads drafts but cannot approve or plan dates",async()=>{
   const x=await input("16");await sql("reset role");
   await db.query("insert into public.workspace_members(agency_id,workspace_id,user_id,role) values($1,$2,$3,'editor')",[agencyA,wsA,bob]);
   try{const r=await create(x,bob);expect(r?.outcome).toBe("ok");if(r?.outcome!=="ok")throw Error("editor draft failed");
     expect((await db.query("select id from content_calendar where package_id=$1",[r.package.id])).rows).toHaveLength(13);
     expect(await review(r.package,"approve",bob)).toBeNull();expect(await schedule(r.package,bob)).toBeNull();
   }finally{await sql("reset role");await db.query("delete from public.workspace_members where workspace_id=$1 and user_id=$2",[wsA,bob]);}
 });
 it("rejects exact draft and does not schedule; new active release invalidates old approvals",async()=>{
   const {p}=await valid("13");const r=await review(p,"reject");expect(r?.outcome==="ok"&&r.package.status).toBe("rejected");expect(await schedule(p)).toMatchObject({outcome:"blocked"});
   const {p:old}=await valid("14");const a=await review(old);expect(a?.outcome).toBe("ok");
   await asUser(alice);const b=(await db.query<{answers:Answers}>("select answers from brain_releases where workspace_id=$1 and status='active'",[wsA])).rows[0].answers;
   const submitted=(await db.query<{r:BrainMutation}>("select public.submit_workspace_brain($1,$2::jsonb) r",[wsA,JSON.stringify({...b,brand_tone:"Friendly and conversational, with plain language."})])).rows[0].r;expect(submitted.outcome).toBe("ok");if(submitted.outcome!=="ok")throw Error("brand submit failed");
   const next=(await db.query<{r:BrainMutation}>("select public.review_workspace_brain($1,$2,'publish',$3) r",[wsA,submitted.release.id,submitted.release.content_hash])).rows[0].r;expect(next.outcome).toBe("ok");
   expect(await schedule(old)).toMatchObject({outcome:"conflict"});
   const {p:fresh}=await valid("15");expect(fresh.result_json.voiceMode).toBe("conversational");expect(fresh.brand_id).not.toBe(old.brand_id);
 });
});

describe("US-6.4 local GBP review workflow",()=>{
 const key=()=>crypto.randomUUID();
 const profile={mode:"storefront",name:"Fictional Studio",address:"Demo Lane",phone:"+12025550100",description:"Appointment-based studio.",services:["Consultation"],qa:[{question:"Appointments?",answer:"Contact the studio."}],directories:[{directory:"Directory A",name:"fictional studio",address:"Demo Lane",phone:"+12025550100"}],photos:[],reviewLink:"https://g.page/r/demo-review/review",publicOnly:true};
 const job={kind:"job",ref:"job-demo",rating:null,topic:"",optIn:true,consentRef:"consent-demo"};
 const review={kind:"review",ref:"review-demo",rating:2,topic:"service",optIn:false,consentRef:""};
 const save=async(x:unknown,expected:string|null=null,k=key(),w=wsA)=>(await db.query<{r:{outcome:string}|null}>("select public.save_gbp_profile($1,$2,$3,$4::jsonb) r",[w,k,expected,JSON.stringify(x)])).rows[0].r;
 const log=async(x:unknown,h:string,k=key(),w=wsA)=>(await db.query<{r:{outcome:string}|null}>("select public.log_gbp_event($1,$2,$3,$4::jsonb) r",[w,k,h,JSON.stringify(x)])).rows[0].r;
 const state=async(w=wsA)=>(await db.query<{r:import("../lib/gbp/model").State|null}>("select public.list_gbp($1) r",[w])).rows[0].r;
 let h:string;
 it("saves immutable manually observed profile and checks current-month photos and NAP",async()=>{
  await asUser(alice);const date=(await db.query<{d:string}>("select ((now() at time zone 'Asia/Kolkata')::date)::text d")).rows[0].d;
  const k=key(),x={...profile,photos:[date]};expect(await save(x,null,k)).toEqual({outcome:"ok"});expect(await save(x,null,k)).toEqual({outcome:"ok"});
  const s=await state();expect(s?.profile?.score.completed).toBe(7);expect(s?.profile?.score.directories[0].status).toBe("match");h=s!.profile!.payload_hash;
  await expect(db.query("update gbp_profiles set version=99")).rejects.toThrow();
 });
 it("rejects oversized description, hidden address, hostile review link and future photos",async()=>{
  await asUser(alice);
  for(const x of [{...profile,description:"x".repeat(751)},{...profile,mode:"service_area"},{...profile,reviewLink:"https://g.page.evil.test/r/demo/review"},{...profile,photos:["9999-01-01"]},{...profile,publicOnly:false},{...profile,description:"https://example.test"}])expect(await save(x,h)).toEqual({outcome:"invalid"});
 });
 it("tracks missing and inconsistent directory evidence, rejects stale updates",async()=>{
  await asUser(alice);const x={...profile,directories:[{...profile.directories[0],phone:"+12025550101"},{...profile.directories[0],directory:"Unknown",phone:""}]};expect(await save(x,h)).toEqual({outcome:"ok"});expect(await save(profile,h)).toEqual({outcome:"conflict"});
  const s=await state();expect(s?.profile?.score.directories.map(v=>v.status)).toEqual(["mismatch","unknown"]);expect(s?.profile?.score.checks.directoryConsistency).toBe(false);h=s!.profile!.payload_hash;
 });
 it("records no-consent job as blocked, rejects missing consent or malformed rating",async()=>{
  await asUser(alice);expect(await log({...job,ref:"job-no-consent",optIn:false,consentRef:""},h)).toEqual({outcome:"ok"});
  const e=(await state())!.events.find(v=>v.event_ref==="job-no-consent")!;expect(e.draft).toBeNull();expect(e.approval_id).toBeNull();
  expect(await log({...job,consentRef:""},h)).toEqual({outcome:"invalid"});expect(await log({...review,rating:6},h)).toEqual({outcome:"invalid"});
 });
 it("queues exact neutral request and short review reply once; disallows generic queue bypass",async()=>{
  await asUser(alice);const k=key();expect(await log(job,h,k)).toEqual({outcome:"ok"});expect(await log(job,h,k)).toEqual({outcome:"ok"});expect(await log(job,h)).toEqual({outcome:"ok"});expect(await log({...job,consentRef:"changed-ref"},h)).toEqual({outcome:"conflict"});
  expect(await log(review,h)).toEqual({outcome:"ok"});const events=(await state())!.events;expect(events.filter(v=>v.event_ref===job.ref)).toHaveLength(1);
  const j=events.find(v=>v.event_ref===job.ref)!;expect(j.draft).toContain(profile.reviewLink);expect(j.draft).toContain("honest");expect(j.approvalStatus).toBe("pending");
  const r=events.find(v=>v.event_ref===review.ref)!;expect(r.draft!.split(/\s+/).length).toBeLessThan(80);expect(r.approvalStatus).toBe("pending");
  await expect(db.query("select public.submit_workspace_approval($1,$2,true,'gbp_review_reply',$3::jsonb)",[wsA,key(),JSON.stringify({targetRef:"fake",before:"",after:"fake"})])).rejects.toThrow();
 });
 it("enforces owner-only approval, exact hash and simulated execution",async()=>{
  await asUser(alice);const events=(await state())!.events;
  const r=events.find(v=>v.event_ref===review.ref)!;const q=(await db.query<{payload_hash:string;payload_json:{after:string}}>("select payload_hash,payload_json from approval_queue where id=$1",[r.approval_id])).rows[0];
  expect(q.payload_json.after).toBe(r.draft);
  const decide=async(op:string,hash=q.payload_hash)=>(await db.query<{r:MutationResult|null}>("select public.decide_workspace_approval($1,$2,$3,$4) r",[wsA,r.approval_id,op,hash])).rows[0].r;
  for(const user of ["30000000-0000-0000-0000-000000000004","30000000-0000-0000-0000-000000000005",bob]){await asUser(user);expect(await decide("approve")).toBeNull();}
  await asUser(alice);expect(await decide("approve","f".repeat(64))).toEqual({outcome:"conflict"});expect(await decide("approve")).toMatchObject({outcome:"ok",entry:{status:"approved"}});
  await asUser("30000000-0000-0000-0000-000000000005");expect(await decide("simulate")).toBeNull();
  await asUser(alice);expect(await decide("simulate")).toMatchObject({outcome:"ok",entry:{status:"simulated"}});expect(await decide("simulate")).toEqual({outcome:"conflict"});
 });
 it("blocks cross-tenant and viewer access, direct writes, and stale event profile",async()=>{
  await asUser(bob);expect(await state()).toBeNull();expect(await log({...job,ref:"intrusion"},h)).toBeNull();expect((await db.query("select * from gbp_events")).rows).toEqual([]);
  await asUser(viewer);expect(await state()).toBeNull();expect(await save(profile,h)).toBeNull();
  await asUser(alice);expect(await log({...job,ref:"stale-job"},"f".repeat(64))).toEqual({outcome:"conflict"});await expect(db.query("delete from gbp_events")).rejects.toThrow();
 });
});

describe("US-7.1 webhook CRM and internal alerts",()=>{
 const secret="ab".repeat(32),secret2="cd".repeat(32);
 const hash=async(s:string)=>(await db.query<{h:string}>("select encode(sha256(convert_to($1,'UTF8')),'hex') h",[s])).rows[0].h;
 const configure=async(w:string,h:string|null,src:string[])=>(await db.query<{r:{outcome:string}|null}>("select public.configure_crm($1,$2,$3::text[]) r",[w,h,src])).rows[0].r;
 const ingest=async(x:unknown,s=secret,w=wsA)=>(await db.query<{r:{outcome:string}}>("select public.ingest_crm($1,$2,$3::jsonb) r",[w,s,JSON.stringify(x)])).rows[0].r;
 const state=async(w=wsA)=>(await db.query<{r:import("../lib/crm/model").State|null}>("select public.list_crm($1) r",[w])).rows[0].r;
 const sample={source:"website",eventId:"demo-job-1",phone:"98765 43210",email:"Demo-CRM@EXAMPLE.TEST",intent:"quote",escalation:"none",utm_source:"demo-campaign",gclid:"fictional-gclid"};
 it("disabled by default; only owner can configure and no secret exposed in state",async()=>{
  await asUser(bob,"anon");expect(await ingest(sample)).toEqual({outcome:"unauthorized"});
  await asUser("30000000-0000-0000-0000-000000000004");expect(await configure(wsA,await hash(secret),["website"])).toBeNull();
  await asUser(alice);expect(await configure(wsA,await hash(secret),["website","meta","whatsapp","razorpay"])).toEqual({outcome:"ok"});
  const s=await state();expect(s?.config).toMatchObject({enabled:true,sources:["website","meta","whatsapp","razorpay"]});expect(JSON.stringify(s)).not.toContain(await hash(secret));
  await expect(db.query("select * from private.crm_config")).rejects.toThrow();
 });
 it("rejects wrong secret, malformed phone, unexpected fields and source",async()=>{
  await asUser(bob,"anon");expect(await ingest(sample,secret2)).toEqual({outcome:"unauthorized"});expect(await ingest(sample,secret,wsB)).toEqual({outcome:"unauthorized"});
  expect(await ingest({...sample,source:"other"})).toEqual({outcome:"unauthorized"});
  for(const x of [{...sample,phone:"+447000000000"},{...sample,email:"bad"},{...sample,phone:null,email:null},{...sample,workspaceId:wsB},{...sample,intent:"paid"}])expect(await ingest(x)).toEqual({outcome:"invalid"});
 });
 it("creates a normalized lead, scoring JSON, attribution and alert in same transaction",async()=>{
  await asUser(bob,"anon");expect(await ingest(sample)).toEqual({outcome:"created"});await expect(db.query("select * from public.leads")).rejects.toThrow();
  await asUser(alice);const s=await state();const lead=s!.leads.find(l=>l.email==="demo-crm@example.test")!;
  expect(lead).toMatchObject({phone:"+919876543210",score:"hot",stage:"new",utm_source:"demo-campaign",gclid:"fictional-gclid",crm_score_json:{rating:"HOT",points:80,ruleVersion:1},crm_assignee:alice});
  const event=s!.events.find(e=>e.event_ref===sample.eventId)!;expect(event.outcome).toBe("created");
  const alert=s!.alerts.find(a=>a.lead_id===lead.id)!;expect(alert.kind).toBe("new_lead");expect(alert.created_at).toBe(event.created_at);
 });
 it("replay is idempotent, conflicting event payload rejected, multiple sources deduplicate without losing attribution",async()=>{
  await asUser(bob,"anon");expect(await ingest(sample)).toEqual({outcome:"duplicate"});expect(await ingest({...sample,intent:"unknown"})).toEqual({outcome:"replay_conflict"});
  expect(await ingest({...sample,source:"meta",eventId:"meta-demo",phone:"+919876543210",email:"demo-crm@example.test",intent:"consultation",utm_source:"different-campaign"})).toEqual({outcome:"updated"});
  await asUser(alice);const s=await state();expect(s!.leads.filter(l=>l.phone==="+919876543210")).toHaveLength(1);const lead=s!.leads.find(l=>l.phone==="+919876543210")!;
  expect(lead).toMatchObject({score:"warm",utm_source:"demo-campaign",crm_assignee:alice,crm_last_source:"meta"});
  expect(s!.events.find(e=>e.event_ref==="meta-demo")?.attribution.utm_source).toBe("different-campaign");
  expect(s!.events.filter(e=>e.event_ref===sample.eventId)).toHaveLength(1);
 });
 it("round-robin assigns different eligible members; anger/refund calls for human review without contacting anyone",async()=>{
  await asUser(bob,"anon");expect(await ingest({...sample,source:"whatsapp",eventId:"wa-demo",phone:"09876543211",email:null,intent:"information",escalation:"anger"})).toEqual({outcome:"created"});
  expect(await ingest({...sample,source:"razorpay",eventId:"rz-demo",phone:null,email:"third-crm@example.test",intent:"unknown",escalation:"refund"})).toEqual({outcome:"created"});
  await asUser(alice);const s=await state();const a=s!.leads.find(l=>l.phone==="+919876543211")!,b=s!.leads.find(l=>l.email==="third-crm@example.test")!;
  expect(a.crm_assignee).toBe("30000000-0000-0000-0000-000000000004");expect(b.crm_assignee).toBe("30000000-0000-0000-0000-000000000005");expect(a.crm_needs_human).toBe(true);expect(b.score).toBe("cold");expect(s!.alerts.find(v=>v.lead_id===a.id)?.kind).toBe("human_escalation");
  expect((await db.query("select opted_in_whatsapp,opted_in_email from public.leads where id=$1",[a.id])).rows[0]).toEqual({opted_in_whatsapp:false,opted_in_email:false});
 });
 it("does not merge conflicting identities or overwrite a known identifier",async()=>{
  await asUser(bob,"anon");expect(await ingest({...sample,eventId:"conflict-two",phone:"+919876543211"})).toEqual({outcome:"identity_conflict"});expect(await ingest({...sample,eventId:"conflict-two",phone:"+919876543211"})).toEqual({outcome:"identity_conflict"});
  expect(await ingest({...sample,eventId:"conflict-email",email:"other-crm@example.test"})).toEqual({outcome:"identity_conflict"});
  await asUser(alice);const s=await state();expect(s!.alerts.filter(v=>v.kind==="identity_conflict")).toHaveLength(2);expect(s!.leads.find(l=>l.phone==="+919876543210")?.email).toBe("demo-crm@example.test");
 });
 it("tenant-scoped pipeline movement and alert acknowledgement; direct writes prohibited",async()=>{
  await asUser(alice);const s=await state();const lead=s!.leads.find(l=>l.phone==="+919876543210")!,alert=s!.alerts.find(a=>a.lead_id===lead.id)!;
  const move=async(expected:string)=>(await db.query<{r:unknown}>("select public.move_crm_lead($1,$2,$3,'contacted') r",[wsA,lead.id,expected])).rows[0].r;
  const ack=async()=>(await db.query<{r:unknown}>("select public.ack_crm_alert($1,$2) r",[wsA,alert.id])).rows[0].r;
  await asUser(bob);expect(await state()).toBeNull();expect(await move("new")).toBeNull();expect(await ack()).toBeNull();expect((await db.query("select * from crm_ingest_events")).rows).toEqual([]);
  await asUser(viewer);expect(await state()).toBeNull();
  await asUser(alice);expect(await move("new")).toEqual({outcome:"ok"});expect(await move("new")).toEqual({outcome:"conflict"});expect(await ack()).toEqual({outcome:"ok"});expect(await ack()).toEqual({outcome:"ok"});
  await expect(db.query("update public.leads set stage='won'")).rejects.toThrow();
 });
 it("rotates and revokes secrets, rejects disabled sources",async()=>{
  await asUser(alice);expect(await configure(wsA,await hash(secret2),["website"])).toEqual({outcome:"ok"});
  await asUser(bob,"anon");expect(await ingest(sample,secret)).toEqual({outcome:"unauthorized"});expect(await ingest({...sample,source:"meta"},secret2)).toEqual({outcome:"unauthorized"});expect(await ingest(sample,secret2)).toEqual({outcome:"duplicate"});
  await asUser(alice);expect(await configure(wsA,null,[])).toEqual({outcome:"ok"});await asUser(bob,"anon");expect(await ingest(sample,secret2)).toEqual({outcome:"unauthorized"});
 });
});

describe("US-7.2 sandbox omnichannel drip and front desk",()=>{
 const key=()=>crypto.randomUUID(),secret="ef".repeat(32);
 const plan={name:"Fictional follow-up",emailAuthRef:"sandbox-auth-evidence",authorized:true,steps:[0,24,48,72,120,168,240].map((offsetHours,i)=>{const channel=["whatsapp","email","sms"][i%3];return {offsetHours,channel,category:"marketing",body:channel==="email"?"Review our information. Unsubscribe: {{unsubscribe_url}}":"Review our information. Reply STOP to opt out.",templateRef:"demo-template-"+i,evidenceRef:"demo-evidence-"+i,entityId:channel==="sms"?"123456":"",header:channel==="sms"?"DEMO":"",contentId:channel==="sms"?"654321":""};})};
 const consent={whatsapp:"consent-wa-demo",email:"consent-email-demo",sms:"consent-sms-demo"};
 const state=async(w=wsA)=>(await db.query<{r:import("../lib/drip/model").State|null}>("select public.list_drip($1) r",[w])).rows[0].r;
 const create=async(x:unknown,k=key(),w=wsA)=>(await db.query<{r:{outcome:string}|null}>("select public.create_drip_template($1,$2,$3::jsonb) r",[w,k,JSON.stringify(x)])).rows[0].r;
 let t:string,h:string;
 const review=async(hash=h,decision="approve",checked=true)=>(await db.query<{r:{outcome:string}|null}>("select public.review_drip_template($1,$2,$3,$4,$5) r",[wsA,t,hash,decision,checked])).rows[0].r;
 const newLead=async(n:number)=>{
  await sql("reset role");const l=key();await db.query("insert into public.leads(id,agency_id,workspace_id,phone,email,crm_assignee) values($1,$2,$3,$4,$5,$6)",[l,agencyA,wsA,"+919000001"+String(n).padStart(3,"0"),"drip-demo-"+n+"@example.test",alice]);await asUser(alice);return l;
 };
 const enroll=async(l:string,c:unknown=consent)=>(await db.query<{r:{outcome:string}|null}>("select public.enroll_drip($1,$2,$3,$4,$5::jsonb) r",[wsA,l,t,h,JSON.stringify(c)])).rows[0].r;
 const simulate=async(d:string,n:number)=>(await db.query<{r:{outcome:string}|null}>("select public.simulate_drip_touch($1,$2,$3) r",[wsA,d,n])).rows[0].r;
 const exit=async(l:string,ref:string,kind:string,ch:string)=>(await db.query<{r:{outcome:string}|null}>("select public.record_drip_exit($1,$2,$3,$4,$5) r",[wsA,l,ref,kind,ch])).rows[0].r;
 const sequence=async(l:string)=>(await state())!.sequences.find(s=>s.lead_id===l)!;
 it("requires seven spaced touches with all channels, template/evidence IDs, DLT fields and opt-out instructions",async()=>{
  await asUser(alice);
  for(const x of [{...plan,authorized:false},{...plan,emailAuthRef:""},{...plan,steps:plan.steps.slice(0,6)},{...plan,steps:plan.steps.map((s,i)=>i===1?{...s,offsetHours:1}:s)},{...plan,steps:plan.steps.map((s,i)=>i===2?{...s,contentId:""}:s)},{...plan,steps:plan.steps.map((s,i)=>i===0?{...s,body:"No opt out"}:s)},{...plan,steps:plan.steps.map((s,i)=>i===1?{...s,body:"No unsubscribe"}:s)}])expect(await create(x)).toEqual({outcome:"invalid"});
  const k=key();expect(await create(plan,k)).toEqual({outcome:"ok"});expect(await create(plan,k)).toEqual({outcome:"ok"});expect(await create({...plan,name:"Changed"},k)).toEqual({outcome:"conflict"});
  const saved=(await state())!.templates.find(v=>v.input_json.name===plan.name)!;t=saved.id;h=saved.payload_hash;expect(saved.status).toBe("pending");
 });
 it("requires owner approval of exact hash and explicit attestation before enrollment",async()=>{
  const l=await newLead(1);expect(await enroll(l)).toEqual({outcome:"blocked"});await asUser("30000000-0000-0000-0000-000000000004");expect(await review()).toBeNull();await asUser(alice);expect(await review("f".repeat(64))).toEqual({outcome:"conflict"});expect(await review(h,"approve",false)).toEqual({outcome:"invalid"});expect(await review()).toEqual({outcome:"ok"});expect(await review()).toEqual({outcome:"conflict"});
  expect(await enroll(l,{...consent,sms:""})).toEqual({outcome:"invalid"});expect(await enroll(l)).toEqual({outcome:"ok"});expect(await enroll(l)).toEqual({outcome:"blocked"});await expect(db.query("update drip_templates set input_json='{}'")).rejects.toThrow();
 });
 it("simulates one due touch, prevents duplicate, checks future schedule, reply halts immediately",async()=>{
  await asUser(alice);const l=(await state())!.leads.find(l=>l.email==="drip-demo-1@example.test")!.id,d=await sequence(l);
  expect(await simulate(d.id,0)).toEqual({outcome:"ok"});expect(await simulate(d.id,0)).toEqual({outcome:"conflict"});expect(await simulate(d.id,1)).toEqual({outcome:"not_due"});
  expect(await exit(l,"reply-demo","reply","whatsapp")).toEqual({outcome:"ok"});expect(await exit(l,"reply-demo","reply","whatsapp")).toEqual({outcome:"duplicate"});expect(await exit(l,"reply-demo","stop","whatsapp")).toEqual({outcome:"conflict"});
  expect(await simulate(d.id,1)).toEqual({outcome:"blocked"});const s=await state();expect((await sequence(l))).toMatchObject({status:"halted",exit_reason:"reply",next_due_at:null,touch_count:1});expect(s!.leads.find(v=>v.id===l)?.service_window_open).toBe(true);expect(s!.messages.filter(v=>v.drip_id===d.id)).toHaveLength(1);
 });
 it("SMS STOP suppresses all channels and blocks future enrollment and touches",async()=>{
  const l=await newLead(2);expect(await enroll(l)).toEqual({outcome:"ok"});const d=await sequence(l);
  expect(await exit(l,"stop-demo","stop","sms")).toEqual({outcome:"ok"});expect(await simulate(d.id,0)).toEqual({outcome:"blocked"});
  expect((await db.query("select opted_in_whatsapp,opted_in_email,opted_in_sms,unsubscribed_at is not null as stopped from leads where id=$1",[l])).rows[0]).toEqual({opted_in_whatsapp:false,opted_in_email:false,opted_in_sms:false,stopped:true});
  expect(await enroll(l)).toEqual({outcome:"blocked"});
 });
 it("normalized authorized adapter stops for payment without creating a payment or changing stage",async()=>{
  const l=await newLead(3);expect(await enroll(l)).toEqual({outcome:"ok"});const d=await sequence(l);
  const h=(await db.query<{h:string}>("select encode(sha256(convert_to($1,'UTF8')),'hex') h",[secret])).rows[0].h;
  await db.query("select public.configure_crm($1,$2,array['razorpay','whatsapp'])",[wsA,h]);await asUser(bob,"anon");
  const event={source:"razorpay",eventId:"payment-demo",leadId:l,kind:"payment"};
  const hook=async(s:string,x:unknown=event,w=wsA)=>(await db.query<{r:{outcome:string}}>("select public.ingest_drip_exit($1,$2,$3::jsonb) r",[w,s,JSON.stringify(x)])).rows[0].r;
  expect(await hook("00".repeat(32))).toEqual({outcome:"unauthorized"});expect(await hook(secret,event,wsB)).toEqual({outcome:"unauthorized"});expect(await hook(secret,{...event,kind:"reply"})).toEqual({outcome:"invalid"});expect(await hook(secret)).toEqual({outcome:"ok"});expect(await hook(secret)).toEqual({outcome:"duplicate"});
  await asUser(alice);expect(await simulate(d.id,0)).toEqual({outcome:"blocked"});expect((await sequence(l)).exit_reason).toBe("payment");expect((await db.query("select stage from leads where id=$1",[l])).rows[0]).toEqual({stage:"new"});expect((await db.query("select id from payments where lead_id=$1",[l])).rows).toEqual([]);
 });
 it("anger/refund routes human handoff and only assignee/owner may acknowledge",async()=>{
  const l=await newLead(4);expect(await enroll(l)).toEqual({outcome:"ok"});expect(await exit(l,"anger-demo","anger","whatsapp")).toEqual({outcome:"ok"});const s=await state(),e=s!.exits.find(v=>v.event_ref==="anger-demo")!;
  expect(e.assigned_to).toBe(alice);expect(s!.leads.find(v=>v.id===l)?.crm_needs_human).toBe(true);
  const ack=async()=>(await db.query<{r:unknown}>("select public.ack_drip_handoff($1,$2) r",[wsA,e.id])).rows[0].r;
  await asUser("30000000-0000-0000-0000-000000000004");expect(await ack()).toBeNull();await asUser(alice);expect(await ack()).toEqual({outcome:"ok"});expect((await state())!.exits.find(v=>v.id===e.id)?.handoff_ack_at).not.toBeNull();
  expect(await simulate((await sequence(l)).id,0)).toEqual({outcome:"blocked"});
 });
 it("checks consent and paid status before a due touch even if no exit event was received",async()=>{
  const l=await newLead(5);expect(await enroll(l)).toEqual({outcome:"ok"});const d=await sequence(l);
  await sql("reset role");await db.query("update leads set opted_in_email=false where id=$1",[l]);await asUser(alice);
  expect(await simulate(d.id,0)).toEqual({outcome:"blocked"});expect((await sequence(l)).exit_reason).toBe("consent_revoked");
  const l2=await newLead(6);expect(await enroll(l2)).toEqual({outcome:"ok"});const d2=await sequence(l2);
  await sql("reset role");await db.query("insert into payments(agency_id,workspace_id,lead_id,razorpay_order_id,amount_paise,gst_amount_paise,status) values($1,$2,$3,'demo-paid-drip',10000,0,'paid')",[agencyA,wsA,l2]);await asUser(alice);expect(await simulate(d2.id,0)).toEqual({outcome:"blocked"});expect((await sequence(l2)).exit_reason).toBe("closed_or_paid");
 });
 it("all seven simulated touches complete exactly once and no catch-up burst",async()=>{
  const l=await newLead(7);expect(await enroll(l)).toEqual({outcome:"ok"});const d=await sequence(l);
  for(let i=0;i<7;i++){if(i>0){expect(await simulate(d.id,i)).toEqual({outcome:"not_due"});await sql("reset role");await db.query("update drip_sequences set next_due_at=now()-interval '1 minute' where id=$1",[d.id]);await asUser(alice);}expect(await simulate(d.id,i)).toEqual({outcome:"ok"});}
  expect((await sequence(l))).toMatchObject({status:"completed",touch_count:7,next_due_at:null});expect(await simulate(d.id,6)).toEqual({outcome:"blocked"});expect((await state())!.messages.filter(v=>v.drip_id===d.id)).toHaveLength(7);
 });
 it("normalized WhatsApp refund exit and strict 24-hour sandbox service-window expiry",async()=>{
  const l=await newLead(8);expect(await enroll(l)).toEqual({outcome:"ok"});const d=await sequence(l);
  await asUser(bob,"anon");expect((await db.query<{r:{outcome:string}}>("select public.ingest_drip_exit($1,$2,$3::jsonb) r",[wsA,secret,JSON.stringify({source:"whatsapp",eventId:"refund-wa-demo",leadId:l,kind:"refund"})])).rows[0].r).toEqual({outcome:"ok"});
  await asUser(alice);expect((await sequence(l)).exit_reason).toBe("refund");expect(await simulate(d.id,0)).toEqual({outcome:"blocked"});expect((await state())!.leads.find(v=>v.id===l)?.service_window_open).toBe(true);
  await sql("reset role");await db.query("update leads set drip_last_whatsapp_reply=now()-interval '24 hours' where id=$1",[l]);await asUser(alice);expect((await state())!.leads.find(v=>v.id===l)?.service_window_open).toBe(false);
 });
 it("cross-tenant and viewer cannot list or mutate drip, anonymous config inaccessible",async()=>{
  await asUser(alice);const l=(await state())!.leads.find(l=>l.email==="drip-demo-1@example.test")!.id,d=await sequence(l);
  await asUser(bob);expect(await state()).toBeNull();expect(await simulate(d.id,1)).toBeNull();expect(await exit(l,"intrusion","stop","sms")).toBeNull();expect((await db.query("select * from drip_exit_events")).rows).toEqual([]);
  await asUser(viewer);expect(await state()).toBeNull();await expect(db.query("update drip_sequences set status='active'")).rejects.toThrow();
  await asUser(alice);await db.query("select public.configure_crm($1,null,array[]::text[])",[wsA]);
 });
});

describe("US-7.3 signed test payment reconciliation",()=>{
 const key=()=>crypto.randomUUID(),secret="fictional-test-webhook-secret-1234567890",account="acc_fictional";
 const cfg={orderRef:"order_demoPay01",netPaise:10001,gstBps:1800,supplierState:"19",supplyState:"19",description:"Fictional service",sellerLabel:"Demo supplier",analyticsConsentRef:"analytics-demo",testAttested:true,checkoutKind:"checkout"};
 let leadId:string,orderId:string,stamp:number;
 const state=async(w=wsA)=>(await db.query<{r:import("../lib/payments/model").State|null}>("select public.list_test_payments($1) r",[w])).rows[0].r;
 const register=async(l:string,x:unknown,k=key(),w=wsA)=>(await db.query<{r:{outcome:string}|null}>("select public.register_test_order($1,$2,$3,$4::jsonb) r",[w,l,k,JSON.stringify(x)])).rows[0].r;
 const newLead=async(n:number)=>{
  await sql("reset role");const l=key();await db.query("insert into public.leads(id,agency_id,workspace_id,phone,email,fbp,fbc,crm_assignee) values($1,$2,$3,$4,$5,'fb.1.1234567890000.12345','fb.1.1234567890000.demoClick',$6)",[l,agencyA,wsA,"+919000002"+String(n).padStart(3,"0"),"pay-demo-"+n+"@example.test",alice]);await asUser(alice);return l;
 };
 const payload=(order="order_demoPay01",payment="pay_demoCapture01",amount=11801,extra:Record<string,unknown>={})=>JSON.stringify({account_id:account,event:"payment.captured",created_at:stamp,payload:{payment:{entity:{entity:"payment",id:payment,order_id:order,amount,currency:"INR",status:"captured",captured:true,...extra}}}});
 const ingest=async(raw:string,ref:string,sec=secret,w=wsA)=>{const {createHmac}=await import("node:crypto");const sig=createHmac("sha256",sec).update(raw).digest("hex");return (await db.query<{r:{outcome:string}}>("select public.reconcile_test_capture($1,$2,$3,$4) r",[w,raw,sig,ref])).rows[0].r;};
 it("starts disabled without private TEST key, owner-only order registration with exact paise",async()=>{
  stamp=(await db.query<{n:number}>("select floor(extract(epoch from now()))::bigint n")).rows[0].n;stamp=Number(stamp);
  await asUser(bob,"anon");expect(await ingest(payload(),"no-key")).toEqual({outcome:"unauthorized"});
  leadId=await newLead(1);
  await asUser("30000000-0000-0000-0000-000000000004");expect(await register(leadId,cfg)).toBeNull();
  await asUser(alice);for(const x of [{...cfg,testAttested:false},{...cfg,netPaise:1.5},{...cfg,gstBps:111},{...cfg,orderRef:"live-foo"},{...cfg,supplyState:"XX"}])expect(await register(leadId,x)).toEqual({outcome:"invalid"});
  const k=key();expect(await register(leadId,cfg,k)).toEqual({outcome:"ok"});expect(await register(leadId,cfg,k)).toEqual({outcome:"ok"});expect(await register(leadId,{...cfg,description:"Changed"},k)).toEqual({outcome:"conflict"});
  const o=(await state())!.orders.find(o=>o.razorpay_order_id===cfg.orderRef)!;orderId=o.id;expect(o).toMatchObject({amount_paise:11801,gst_amount_paise:1800,status:"pending",payment_mode:"test",artifact:null});await expect(db.query("select * from private.payment_test_keys")).rejects.toThrow();
  await sql("reset role");await db.query("insert into private.payment_test_keys(agency_id,workspace_id,account_id,secret) values($1,$2,$3,convert_to($4,'UTF8'))",[agencyA,wsA,account,secret]);
 });
 it("rejects wrong signature, wrong tenant/account, unsigned changes, amount or currency mismatch and unknown orders",async()=>{
  await asUser(bob,"anon");expect(await ingest(payload(),"wrong-key","invalid-secret")).toEqual({outcome:"unauthorized"});expect(await ingest(payload(),"wrong-tenant",secret,wsB)).toEqual({outcome:"unauthorized"});
  expect(await ingest(payload().replace(account,"acc_other"),"wrong-account")).toEqual({outcome:"unauthorized"});
  expect(await ingest(payload("order_demoPay01","pay_demoCapture01",11800),"wrong-amount")).toEqual({outcome:"conflict"});
  expect(await ingest(payload("order_demoPay01","pay_demoCapture01",11801,{currency:"USD"}),"wrong-currency")).toEqual({outcome:"invalid"});
  expect(await ingest(payload("order_unknown1"),"unknown-order")).toEqual({outcome:"conflict"});
  expect(await ingest(payload().replace("payment.captured","payment.authorized"),"ignored-event")).toEqual({outcome:"ignored"});
  await asUser(alice);expect((await state())!.orders.find(o=>o.id===orderId)?.status).toBe("pending");
 });
 it("verified captured event atomically marks CRM won, generates exact drafts and stops drip",async()=>{
  // Use previously approved sandbox template, enroll the test lead before capture.
  const t=(await db.query<{id:string;payload_hash:string}>("select id,payload_hash from drip_templates where workspace_id=$1 and status='approved' limit 1",[wsA])).rows[0];
  expect((await db.query<{r:{outcome:string}}>("select public.enroll_drip($1,$2,$3,$4,$5::jsonb) r",[wsA,leadId,t.id,t.payload_hash,JSON.stringify({whatsapp:"wa-pay",email:"email-pay",sms:"sms-pay"})])).rows[0].r).toEqual({outcome:"ok"});
  await asUser(bob,"anon");expect(await ingest(payload(),"capture-1")).toEqual({outcome:"ok"});
  await asUser(alice);const o=(await state())!.orders.find(o=>o.id===orderId)!,a=o.artifact!;
  expect(o).toMatchObject({status:"paid",razorpay_payment_id:"pay_demoCapture01",capi_sent_at:null});
  expect(a.invoice_draft).toMatchObject({netPaise:10001,gstPaise:1800,cgstPaise:900,sgstPaise:900,igstPaise:0,totalPaise:11801});
  const {createHash}=await import("node:crypto"),sha=(s:string)=>createHash("sha256").update(s).digest("hex");
  expect(a.capi_payload).toMatchObject({event_name:"Purchase",event_id:o.capi_event_id,user_data:{em:[sha("pay-demo-1@example.test")],ph:[sha("919000002001")],fbp:"fb.1.1234567890000.12345",fbc:"fb.1.1234567890000.demoClick"},custom_data:{currency:"INR",value:118.01}});
  expect(JSON.stringify(a.capi_payload)).not.toContain("pay-demo-1@example.test");
  expect((await db.query("select stage,drip_status from leads where id=$1",[leadId])).rows[0]).toEqual({stage:"won",drip_status:"halted"});
  expect((await db.query("select status,exit_reason from drip_sequences where lead_id=$1",[leadId])).rows[0]).toEqual({status:"halted",exit_reason:"payment"});
 });
 it("deduplicates same event and repeated capture under new event header; conflicts cannot mutate paid order",async()=>{
  await asUser(bob,"anon");expect(await ingest(payload(),"capture-1")).toEqual({outcome:"duplicate"});expect(await ingest(payload(),"capture-2")).toEqual({outcome:"duplicate"});expect(await ingest(payload().replace("11801","11802"),"capture-1")).toEqual({outcome:"conflict"});expect(await ingest(payload("order_demoPay01","pay_demoCapture99"),"capture-3")).toEqual({outcome:"conflict"});
  await asUser(alice);expect((await db.query("select id from payment_artifacts where payment_id=$1",[orderId])).rows).toHaveLength(1);
 });
 it("owner-only exact hash rehearsal and no CAPI sent timestamp",async()=>{
  await asUser(alice);const a=(await state())!.orders.find(o=>o.id===orderId)!.artifact!;
  const rehearse=async(h=a.payload_hash,checked=true)=>(await db.query<{r:{outcome:string}|null}>("select public.rehearse_test_payment($1,$2,$3,$4) r",[wsA,orderId,h,checked])).rows[0].r;
  await asUser("30000000-0000-0000-0000-000000000005");expect(await rehearse()).toBeNull();await asUser(alice);expect(await rehearse("f".repeat(64))).toEqual({outcome:"conflict"});expect(await rehearse(a.payload_hash,false)).toEqual({outcome:"invalid"});expect(await rehearse()).toEqual({outcome:"ok"});expect(await rehearse()).toEqual({outcome:"conflict"});expect((await state())!.orders.find(o=>o.id===orderId)).toMatchObject({capi_sent_at:null,artifact:{rehearsal_state:"simulated"}});
 });
 it("inter-state draft tax and missing analytics consent produce no hashed purchase payload",async()=>{
  const l=await newLead(2);expect(await register(l,{...cfg,orderRef:"order_demoPay02",supplyState:"27",analyticsConsentRef:""})).toEqual({outcome:"ok"});
  await asUser(bob,"anon");expect(await ingest(payload("order_demoPay02","pay_demoCapture02"),"capture-no-consent")).toEqual({outcome:"ok"});
  await asUser(alice);const o=(await state())!.orders.find(o=>o.razorpay_order_id==="order_demoPay02")!;expect(o.artifact?.invoice_draft).toMatchObject({cgstPaise:0,sgstPaise:0,igstPaise:1800});expect(o.artifact?.capi_payload).toBeNull();expect(o.artifact?.capi_blocked_reason).toContain("consent");
 });
 it("same payment ID cannot settle another order and opt-out blocks analytics rehearsal",async()=>{
  const l=await newLead(3);expect(await register(l,{...cfg,orderRef:"order_demoPay03"})).toEqual({outcome:"ok"});
  await asUser(bob,"anon");expect(await ingest(payload("order_demoPay03","pay_demoCapture01"),"capture-reuse")).toEqual({outcome:"conflict"});expect(await ingest(payload("order_demoPay03","pay_demoCapture03"),"capture-unique")).toEqual({outcome:"ok"});
  await asUser(alice);const o=(await state())!.orders.find(o=>o.razorpay_order_id==="order_demoPay03")!;
  await db.query("select public.record_drip_exit($1,$2,'pay-stop-demo','stop','sms')",[wsA,l]);expect((await db.query<{r:{outcome:string}}>("select public.rehearse_test_payment($1,$2,$3,true) r",[wsA,o.id,o.artifact!.payload_hash])).rows[0].r).toEqual({outcome:"blocked"});
 });
 it("tenant isolation and direct write denial",async()=>{
  await asUser(bob);expect(await state()).toBeNull();expect(await register(leadId,cfg)).toBeNull();expect((await db.query("select * from payment_artifacts")).rows).toEqual([]);
  await asUser(viewer);expect(await state()).toBeNull();await asUser(alice);await expect(db.query("update payments set status='refunded'")).rejects.toThrow();await expect(db.query("update payment_artifacts set rehearsal_state='simulated'")).rejects.toThrow();
 });
});
