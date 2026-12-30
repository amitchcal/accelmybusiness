import {reply,sameOrigin} from "../workspaces/http";
import {uuid} from "../approvals/model";
import {parseCommand,type Command,type Mutation,type State} from "./model";
export type Session={kind:"ready";list(w:string):Promise<State|null>;mutate(w:string,c:Command):Promise<Mutation|null>}|{kind:"unauthenticated"|"unconfigured"};
export type ExitStore={ingest(w:string,secret:string,input:unknown):Promise<Mutation>};
async function json(req:Request,limit:number){
 if(Number(req.headers.get("content-length"))>limit)return {status:413 as const};
 const reader=req.body?.getReader();if(!reader)return {status:400 as const};
 const dec=new TextDecoder("utf-8",{fatal:true});let text="",n=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>limit){await reader.cancel();return {status:413 as const};}text+=dec.decode(value,{stream:true});}return {value:JSON.parse(text+dec.decode()) as unknown};}catch{return {status:400 as const};}finally{reader.releaseLock();}
}
export async function exitRequest(req:Request,w:string,store:ExitStore|null){
 if(!store)return reply({error:"Sandbox exit receiver disabled."},503);
 if(req.method!=="POST")return reply({error:"Method not allowed."},405);
 const secret=req.headers.get("x-webhook-secret");if(!uuid.test(w)||!secret||!/^[a-f0-9]{64}$/.test(secret))return reply({error:"Unauthorized."},401);
 if(req.headers.get("content-type")?.split(";")[0].trim().toLowerCase()!=="application/json")return reply({error:"Expected JSON."},415);
 try{const b=await json(req,2000);if("status" in b)return reply({error:"Invalid request."},b.status);const r=await store.ingest(w,secret,b.value);if(r.outcome==="unauthorized")return reply({error:"Unauthorized."},401);if(r.outcome==="not_found"||r.outcome==="invalid")return reply({error:"Invalid event or lead."},400);if(r.outcome==="conflict")return reply({error:"Event conflict."},409);if(!["ok","duplicate"].includes(r.outcome))return reply({error:"Unavailable."},503);return reply({accepted:true,outcome:r.outcome,externalDelivery:false});}catch{return reply({error:"Unavailable."},503);}
}
export async function dripRequest(req:Request,s:Session,w:string){
 if(s.kind==="unconfigured")return reply({error:"Workspace service is not configured."},503);
 if(s.kind!=="ready")return reply({error:"Sign in required."},401);
 if(!uuid.test(w))return reply({error:"Workspace not found."},404);
 try{
 if(req.method==="GET"){const r=await s.list(w);return r?reply({...r,externalDelivery:false}):reply({error:"Workspace not found."},404);}
 if(req.method!=="POST")return reply({error:"Method not allowed."},405);
 if(!sameOrigin(req))return reply({error:"Invalid origin."},403);
 if(req.headers.get("content-type")?.split(";")[0].trim().toLowerCase()!=="application/json")return reply({error:"Expected JSON."},415);
 const b=await json(req,16000);if("status" in b)return reply({error:"Invalid request."},b.status);
 let c;try{c=parseCommand(b.value);}catch{return reply({error:"Invalid command."},400);}
 const r=await s.mutate(w,c);if(!r||r.outcome==="not_found")return reply({error:"Workspace or resource not found."},404);
 if(r.outcome==="invalid")return reply({error:"Invalid template, evidence or command."},400);
 if(r.outcome==="conflict")return reply({error:"State changed; reload."},409);
 if(r.outcome==="blocked"||r.outcome==="not_due")return reply({error:r.outcome==="not_due"?"Next touch is not due.":"Exit or compliance gate blocked the operation."},422);
 if(!["ok","duplicate"].includes(r.outcome))return reply({error:"Unavailable."},503);
 return reply({...r,externalDelivery:false});
 }catch{return reply({error:"Drip service unavailable."},503);}
}
