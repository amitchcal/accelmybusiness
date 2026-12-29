import {reply,sameOrigin} from "../workspaces/http";
import {uuid} from "../privacy/model";
import {parsePathCommand,type PathInput,type PathState,type PathMutation} from "./model";
export type PathSession={kind:"ready";list(w:string):Promise<PathState|null>;generate(w:string,x:PathInput):Promise<PathMutation|null>}|{kind:"unauthenticated"|"unconfigured"};
export async function pathRequest(req:Request,s:PathSession,w:string){
 if(s.kind==="unconfigured")return reply({error:"Workspace service is not configured."},503);
 if(s.kind!=="ready")return reply({error:"Sign in required."},401);
 if(!uuid.test(w))return reply({error:"Funnel workspace not found."},404);
 try{
   if(req.method==="GET"){const r=await s.list(w);return r?reply({...r,externalInference:false}):reply({error:"Funnel workspace not found."},404);}
   if(req.method!=="POST")return reply({error:"Method not allowed."},405);
   if(!sameOrigin(req))return reply({error:"Invalid request origin."},403);
   if(!req.headers.get("content-type")?.startsWith("application/json"))return reply({error:"Expected JSON."},415);
   let x;try{const raw=await req.text();if(raw.length>100000)return reply({error:"Funnel request too large."},413);x=parsePathCommand(JSON.parse(raw));}catch(e){return reply({error:e instanceof SyntaxError?"Invalid JSON.":e instanceof Error?e.message:"Invalid blueprint request."},400);}
   const r=await s.generate(w,x);
   if(!r)return reply({error:"Funnel workspace or offer not found."},404);
   if(r.outcome==="conflict")return reply({error:"Select the exact approved STACK offer version."},409);
   if(r.outcome==="workshop_price")return reply({error:"The ₹99 workshop requires an approved ₹99 STACK entry tier. Create and approve the matching offer first."},422);
   return reply({blueprint:r.blueprint,externalInference:false},201);
 }catch{return reply({error:"Funnel service unavailable."},503);}
}
