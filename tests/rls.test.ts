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
