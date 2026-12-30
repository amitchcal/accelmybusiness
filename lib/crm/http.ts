import {reply,sameOrigin} from "../workspaces/http";
import {uuid} from "../approvals/model";
import {parseCommand,type Command,type Mutation,type State} from "./model";
export type Session={kind:"ready";list(w:string):Promise<State|null>;mutate(w:string,c:Command):Promise<Mutation|null>}|{kind:"unauthenticated"|"unconfigured"};
export type WebhookStore={ingest(w:string,secret:string,payload:unknown):Promise<Mutation>};
async function limitedJson(req:Request){
 const limit=16000;
 if(Number(req.headers.get("content-length"))>limit)return {error:413 as const};
 const reader=req.body?.getReader();if(!reader)return {error:400 as const};const decoder=new TextDecoder("utf-8",{fatal:true});let text="",bytes=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>limit){await reader.cancel();return {error:413 as const};}text+=decoder.decode(value,{stream:true});}text+=decoder.decode();return {value:JSON.parse(text) as unknown};}catch{return {error:400 as const};}finally{reader.releaseLock();}
}
export async function webhookRequest(req:Request,w:string,store:WebhookStore|null){
 if(!store)return reply({error:"Webhook service is disabled or unconfigured."},503);
 if(req.method!=="POST")return reply({error:"Method not allowed."},405);
 const secret=req.headers.get("x-webhook-secret");
 if(!uuid.test(w)||!secret||!/^[a-f0-9]{64}$/.test(secret))return reply({error:"Unauthorized."},401);
 if(req.headers.get("content-type")?.split(";")[0].trim().toLowerCase()!=="application/json")return reply({error:"Expected JSON."},415);
 try{
 const data=await limitedJson(req);if("error" in data)return reply({error:"Invalid or oversized request."},data.error);
 const r=await store.ingest(w,secret,data.value);
 if(r.outcome==="unauthorized")return reply({error:"Unauthorized."},401);
 if(r.outcome==="invalid")return reply({error:"Invalid normalized lead payload."},400);
 if(r.outcome==="replay_conflict"||r.outcome==="identity_conflict")return reply({error:"Event or identity conflict. Manual review required."},409);
 if(!["created","updated","duplicate"].includes(r.outcome))return reply({error:"Webhook unavailable."},503);
 return reply({accepted:true,outcome:r.outcome,externalDelivery:false},r.outcome==="created"?201:200);
 }catch{return reply({error:"Webhook unavailable."},503);}
}
export async function crmRequest(req:Request,s:Session,w:string){
 if(s.kind==="unconfigured")return reply({error:"Workspace service is not configured."},503);
 if(s.kind!=="ready")return reply({error:"Sign in required."},401);
 if(!uuid.test(w))return reply({error:"Workspace not found."},404);
 try{
 if(req.method==="GET"){const r=await s.list(w);return r?reply({...r,externalDelivery:false}):reply({error:"Workspace not found."},404);}
 if(req.method!=="POST")return reply({error:"Method not allowed."},405);
 if(!sameOrigin(req))return reply({error:"Invalid request origin."},403);
 if(req.headers.get("content-type")?.split(";")[0].trim().toLowerCase()!=="application/json")return reply({error:"Expected JSON."},415);
 const raw=await limitedJson(req);if("error" in raw)return reply({error:"Invalid or oversized request."},raw.error);
 let c;try{c=parseCommand(raw.value);}catch{return reply({error:"Invalid command."},400);}
 const r=await s.mutate(w,c);if(!r)return reply({error:"Workspace or resource not found."},404);
 if(r.outcome==="invalid")return reply({error:"Invalid command."},400);
 if(r.outcome==="conflict")return reply({error:"Lead stage changed; reload."},409);
 if(r.outcome!=="ok")return reply({error:"CRM unavailable."},503);
 return reply(r);
 }catch{return reply({error:"CRM unavailable."},503);}
}
