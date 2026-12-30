import {describe,it,expect} from "vitest";
import {gbpRequest,type Session} from "../lib/gbp/http";
import {parseCommand} from "../lib/gbp/model";
import {parseSubmission} from "../lib/approvals/model";
const id="20000000-0000-0000-0000-000000000001",url="http://localhost/api/workspaces/"+id+"/gbp";
const command={operation:"profile",requestKey:id,expectedHash:null,input:{}};
const post=(body:unknown,origin="http://localhost")=>new Request(url,{method:"POST",headers:{"Content-Type":"application/json",Origin:origin},body:JSON.stringify(body)});
describe("GBP HTTP guard",()=>{
 it("rejects injected envelope fields and malformed references",()=>{for(const x of [{...command,workspaceId:id},{...command,expectedHash:"bad"},{...command,operation:"send"}])expect(()=>parseCommand(x)).toThrow();});
 it("rejects manually submitted GBP actions",()=>{expect(()=>parseSubmission({requestKey:id,requiresApproval:true,actionType:"gbp_review_reply",payload:{targetRef:"review-demo",before:"",after:"text"}})).toThrow();});
 it("fails closed without configuration or authentication",async()=>{expect((await gbpRequest(new Request(url),{kind:"unconfigured"},id)).status).toBe(503);expect((await gbpRequest(new Request(url),{kind:"unauthenticated"},id)).status).toBe(401);});
 it("rejects foreign origin and returns local-only mutation",async()=>{const s:Session={kind:"ready",list:async()=>null,mutate:async()=>({outcome:"ok"})};expect((await gbpRequest(post(command,"https://evil.test"),s,id)).status).toBe(403);const r=await gbpRequest(post(command),s,id);expect(r.status).toBe(201);expect(await r.json()).toMatchObject({outboundAllowed:false});});
});
