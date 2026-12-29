import {describe,it,expect} from "vitest";
import {ACTIONS,parseDecision,parseSubmission} from "../lib/approvals/model";
const key="50000000-0000-0000-0000-000000000001";
const base={requestKey:key,requiresApproval:true,actionType:"publish_ad",payload:{targetRef:"fictional-ad",before:"",after:"Draft proposed text"}};
describe("approval envelope parsing",()=>{
 it("accepts all five high-risk action kinds",()=>{for(const actionType of ACTIONS){expect(parseSubmission({...base,actionType,payload:actionType==="change_budget"?{targetRef:"demo",before:10000,after:20000}:base.payload}).actionType).toBe(actionType);}});
 it("fails closed when approval flag is absent or false",()=>{expect(()=>parseSubmission({...base,requiresApproval:false})).toThrow();expect(()=>parseSubmission({...base,requiresApproval:undefined})).toThrow();});
 it("rejects actor, status, hash and tenant spoofing",()=>{for(const extra of [{status:"approved"},{actor_id:key},{agency_id:key},{payloadHash:"a".repeat(64)}])expect(()=>parseSubmission({...base,...extra})).toThrow();});
 it("rejects unknown targets, oversized payloads and unsupported action types",()=>{for(const x of [{...base,actionType:"send_now"},{...base,payload:{...base.payload,targetRef:"https://example.test"}},{...base,payload:{...base.payload,after:"x".repeat(4001)}},{...base,payload:{...base.payload,secret:"fake"}}])expect(()=>parseSubmission(x)).toThrow();});
 it("accepts only integer paise budgets",()=>{for(const v of [-1,1.5,5000000001,"100"])expect(()=>parseSubmission({...base,actionType:"change_budget",payload:{targetRef:"demo",before:0,after:v}})).toThrow();});
 it("requires exact valid hash and explicit supported decision",()=>{const hash="a".repeat(64);expect(parseDecision({operation:"approve",expectedHash:hash})).toEqual({operation:"approve",expectedHash:hash});for(const x of [{operation:"execute",expectedHash:hash},{operation:"approve",expectedHash:"bad"},{operation:"approve",expectedHash:hash,actor_id:key}])expect(()=>parseDecision(x)).toThrow();});
});
