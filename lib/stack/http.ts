import {reply,sameOrigin} from "../workspaces/http";
import {uuid} from "../privacy/model";
import {parseStackCommand,type StackState,type StackMutation,type StackInput,type Checklist} from "./model";
export type StackSession={kind:"ready";list(w:string):Promise<StackState|null>;create(w:string,input:StackInput):Promise<StackMutation|null>;review(w:string,id:string,hash:string,decision:"approve"|"reject",checks:Checklist|null):Promise<StackMutation|null>}|{kind:"unauthenticated"|"unconfigured"};
export async function stackRequest(req:Request,s:StackSession,w:string){
 if(s.kind==="unconfigured")return reply({error:"Workspace service is not configured."},503);
 if(s.kind!=="ready")return reply({error:"Sign in required."},401);
 if(!uuid.test(w))return reply({error:"Offer workspace not found."},404);
 try{
   if(req.method==="GET"){const r=await s.list(w);return r?reply({...r,externalInference:false}):reply({error:"Offer workspace not found."},404);}
   if(req.method!=="POST")return reply({error:"Method not allowed."},405);
   if(!sameOrigin(req))return reply({error:"Invalid request origin."},403);
   if(!req.headers.get("content-type")?.startsWith("application/json"))return reply({error:"Expected JSON."},415);
   let c;try{const body=await req.text();if(body.length>250000)return reply({error:"Offer request too large."},413);c=parseStackCommand(JSON.parse(body));}catch(e){return reply({error:e instanceof SyntaxError?"Invalid JSON.":e instanceof Error?e.message:"Invalid offer request."},400);}
   const r=c.operation==="create"?await s.create(w,c.input):await s.review(w,c.id,c.expectedHash,c.decision,c.checklist);
   if(!r)return reply({error:"Offer workspace or version not found."},404);
   if(r.outcome==="margin_blocked")return reply({error:"At least one paid level misses the estimated contribution-margin target. Revise and submit a new version."},422);
   if(r.outcome==="conflict")return reply({error:"Offer already reviewed or content changed. Reload the exact version."},409);
   return reply({offer:r.offer,externalInference:false},c.operation==="create"?201:200);
 }catch{return reply({error:"Offer service unavailable."},503);}
}
