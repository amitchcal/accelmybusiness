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
 await sql(`insert into auth.users values ('${alice}'),('${bob}'),('${viewer}');
 insert into public.agencies(id,name) values ('${agencyA}','Agency A'),('${agencyB}','Agency B');
 insert into public.workspaces(id,agency_id,name) values ('${wsA}','${agencyA}','Workspace A'),('${wsB}','${agencyB}','Workspace B'),('${wsA2}','${agencyA}','Another client');
 insert into public.workspace_members(agency_id,workspace_id,user_id,role) values ('${agencyA}','${wsA}','${alice}','owner'),('${agencyB}','${wsB}','${bob}','editor'),('${agencyA}','${wsA}','${viewer}','client_viewer');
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
 beforeAll(async()=>{
   await sql("reset role");
   await sql(`insert into auth.users values ('${admin}'),('${manager}'); insert into workspace_members(agency_id,workspace_id,user_id,role) values ('${agencyA}','${wsA}','${admin}','admin'),('${agencyA}','${wsA}','${manager}','manager');`);
 });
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
