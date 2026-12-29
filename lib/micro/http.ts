import {reply,sameOrigin} from "../workspaces/http";
import {uuid} from "../privacy/model";
import {parseCommand,type Logic,type MicroState,type Mutation} from "./model";
import {exportMicro} from "./embed";
export type MicroSession={kind:"ready";list(w:string):Promise<MicroState|null>;create(w:string,logic:Logic):Promise<Mutation|null>;review(w:string,id:string,hash:string,decision:"verify"|"reject",results:number[]|null):Promise<Mutation|null>;export(w:string,id:string,hash:string):Promise<Mutation|null>}|{kind:"unauthenticated"|"unconfigured"};
export async function microRequest(req:Request,s:MicroSession,w:string){
 if(s.kind==="unconfigured")return reply({error:"Workspace service is not configured."},503);
 if(s.kind!=="ready")return reply({error:"Sign in required."},401);
 if(!uuid.test(w))return reply({error:"Micro-tool workspace not found."},404);
 try{
   if(req.method==="GET"){const r=await s.list(w);return r?reply({...r,launchAllowed:false}):reply({error:"Micro-tool workspace not found."},404);}
   if(req.method!=="POST")return reply({error:"Method not allowed."},405);
   if(!sameOrigin(req))return reply({error:"Invalid request origin."},403);
   if(!req.headers.get("content-type")?.startsWith("application/json"))return reply({error:"Expected JSON."},415);
   let c;try{const raw=await req.text();if(raw.length>16000)return reply({error:"Tool request too large."},413);c=parseCommand(JSON.parse(raw));}catch(e){return reply({error:e instanceof SyntaxError?"Invalid JSON.":e instanceof Error?e.message:"Invalid tool request."},400);}
   const r=c.operation==="create"?await s.create(w,c.logic):c.operation==="review"?await s.review(w,c.id,c.expectedHash,c.decision,c.manualResults):await s.export(w,c.id,c.expectedHash);
   if(!r)return reply({error:"Micro-tool workspace or version not found."},404);
   if(r.outcome==="conflict")return reply({error:"Reload the exact pending or verified tool version."},409);
   if(r.outcome==="mismatch")return reply({error:"Manual results do not match all three deterministic cases. Recalculate before verification."},422);
   if(c.operation==="export")return reply({embed:exportMicro(r.tool),launchAllowed:false});
   return reply({tool:r.tool,launchAllowed:false},c.operation==="create"?201:200);
 }catch{return reply({error:"Micro-tool service unavailable."},503);}
}
