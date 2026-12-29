import {reply,sameOrigin} from "../workspaces/http";
import {uuid} from "../privacy/model";
import {parseCommand,type LandingInput,type LandingState,type LandingMutation} from "./model";
export type LandingSession={kind:"ready";list(w:string):Promise<LandingState|null>;generate(w:string,x:LandingInput):Promise<LandingMutation|null>;review(w:string,id:string,hash:string,checks:number[]):Promise<LandingMutation|null>}|{kind:"unauthenticated"|"unconfigured"};
export async function landingRequest(req:Request,s:LandingSession,w:string){
 if(s.kind==="unconfigured")return reply({error:"Workspace service is not configured."},503);
 if(s.kind!=="ready")return reply({error:"Sign in required."},401);
 if(!uuid.test(w))return reply({error:"Landing workspace not found."},404);
 try{
   if(req.method==="GET"){const r=await s.list(w);return r?reply({...r,launchAllowed:false}):reply({error:"Landing workspace not found."},404);}
   if(req.method!=="POST")return reply({error:"Method not allowed."},405);
   if(!sameOrigin(req))return reply({error:"Invalid request origin."},403);
   if(!req.headers.get("content-type")?.startsWith("application/json"))return reply({error:"Expected JSON."},415);
   let c;try{const raw=await req.text();if(raw.length>80000)return reply({error:"Landing request too large."},413);c=parseCommand(JSON.parse(raw));}catch(e){return reply({error:e instanceof SyntaxError?"Invalid JSON.":e instanceof Error?e.message:"Invalid landing request."},400);}
   const r=c.operation==="generate"?await s.generate(w,c.input):await s.review(w,c.draftId,c.expectedHash,c.confirmedIds);
   if(!r)return reply({error:"Landing workspace or source not found."},404);
   if(r.outcome==="conflict")return reply({error:"Select the exact PATH and current active Brain, or reload the exact draft."},409);
   if(r.outcome==="incompatible")return reply({error:"Choose a page format compatible with the PATH funnel."},422);
   return reply({...r,launchAllowed:false,externalInference:false},201);
 }catch{return reply({error:"Landing service unavailable."},503);}
}
