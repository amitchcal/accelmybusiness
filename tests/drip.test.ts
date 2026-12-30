import {describe,it,expect} from "vitest";
import {dripRequest,exitRequest,type Session,type ExitStore} from "../lib/drip/http";
import {parseCommand} from "../lib/drip/model";
const w="20000000-0000-0000-0000-000000000001",url="http://localhost/api/webhooks/"+w+"/drip-exit",secret="ab".repeat(32);
const post=(body:unknown,token=secret,origin="http://localhost")=>new Request(url,{method:"POST",headers:{"Content-Type":"application/json","X-Webhook-Secret":token,Origin:origin},body:JSON.stringify(body)});
const store:ExitStore={ingest:async()=>({outcome:"ok"})};
describe("drip API guards",()=>{
 it("fails closed when no configuration or wrong secret shape",async()=>{expect((await exitRequest(post({}),w,null)).status).toBe(503);expect((await exitRequest(post({},"bad"),w,store)).status).toBe(401);});
 it("limits bytes and returns no external delivery",async()=>{expect((await exitRequest(post({x:"x".repeat(2001)}),w,store)).status).toBe(413);const r=await exitRequest(post({}),w,store);expect(await r.json()).toEqual({accepted:true,outcome:"ok",externalDelivery:false});});
 it("rejects spoofed command fields and invalid approval",()=>{expect(()=>parseCommand({operation:"review",template:w,hash:"a".repeat(64),decision:"approve",checked:false})).toThrow();expect(()=>parseCommand({operation:"simulate",sequence:w,expected:0,workspaceId:w})).toThrow();});
 it("rejects foreign origins and maps blocked to 422",async()=>{const s:Session={kind:"ready",list:async()=>null,mutate:async()=>({outcome:"blocked"})};expect((await dripRequest(post({},"", "https://evil.test"),s,w)).status).toBe(403);expect((await dripRequest(post({operation:"simulate",sequence:w,expected:0}),s,w)).status).toBe(422);});
});
