import {describe,it,expect} from "vitest";
import {webhookRequest,crmRequest,type WebhookStore,type Session} from "../lib/crm/http";
import {parseCommand} from "../lib/crm/model";
const id="20000000-0000-0000-0000-000000000001",url="http://localhost/api/webhooks/"+id,secret="ab".repeat(32);
const post=(body:unknown,token=secret)=>new Request(url,{method:"POST",headers:{"Content-Type":"application/json","X-Webhook-Secret":token},body:JSON.stringify(body)});
const store:WebhookStore={ingest:async()=>({outcome:"created"})};
describe("CRM webhook HTTP boundary",()=>{
 it("fails closed if disabled or missing secret",async()=>{expect((await webhookRequest(post({}),id,null)).status).toBe(503);expect((await webhookRequest(post({},"bad"),id,store)).status).toBe(401);});
 it("rejects oversized payload before ingest and supports normalized acknowledgement",async()=>{
  expect((await webhookRequest(post({x:"a".repeat(16001)}),id,store)).status).toBe(413);
  const r=await webhookRequest(post({source:"website"}),id,store);expect(r.status).toBe(201);expect(await r.json()).toEqual({accepted:true,outcome:"created",externalDelivery:false});
 });
 it("maps database authorization, conflict and validation, no sensitive response",async()=>{
  for(const [outcome,status] of [["unauthorized",401],["invalid",400],["replay_conflict",409],["identity_conflict",409],["duplicate",200]] as const){const r=await webhookRequest(post({}),id,{ingest:async()=>({outcome})});expect(r.status).toBe(status);expect(await r.text()).not.toContain(secret);}
 });
 it("validates owner configuration command shape and blocks cross-origin mutations",async()=>{
  expect(()=>parseCommand({operation:"configure",sources:["website","website"]})).toThrow();expect(()=>parseCommand({operation:"configure",sources:["website"],secret})).toThrow();
  const s:Session={kind:"ready",list:async()=>null,mutate:async()=>({outcome:"ok"})};expect((await crmRequest(post({operation:"disable"}),s,id)).status).toBe(403);
 });
});
