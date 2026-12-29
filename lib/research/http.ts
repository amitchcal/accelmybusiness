import {reply,sameOrigin} from "../workspaces/http";
import {uuid} from "../privacy/model";
import {parseResearchInput,type ResearchAccess} from "./model";
import {buildResearch} from "./pipeline";
export type ResearchSession={kind:"ready";access(w:string,operation:"research_read"|"research_run"):Promise<ResearchAccess|null>}|{kind:"unauthenticated"|"unconfigured"};
export async function researchRequest(req:Request,s:ResearchSession,w:string){
 if(s.kind==="unconfigured")return reply({error:"Workspace service is not configured."},503);
 if(s.kind!=="ready")return reply({error:"Sign in required."},401);
 if(!uuid.test(w))return reply({error:"Research workspace not found."},404);
 if(req.method!=="GET"&&req.method!=="POST")return reply({error:"Method not allowed."},405);
 if(req.method==="POST"&&!sameOrigin(req))return reply({error:"Invalid request origin."},403);
 if(req.method==="POST"&&!req.headers.get("content-type")?.startsWith("application/json"))return reply({error:"Expected JSON."},415);
 try{
   const access=await s.access(w,req.method==="GET"?"research_read":"research_run");
   if(!access)return reply({error:"Research workspace not found."},404);
   if(req.method==="GET")return reply({...access,externalInference:false});
   let parsed;
   try{const raw=await req.text();if(raw.length>1_600_000)return reply({error:"Research input too large."},413);parsed=parseResearchInput(JSON.parse(raw));}
   catch(e){return reply({error:e instanceof SyntaxError?"Invalid JSON.":e instanceof Error?e.message:"Invalid research input."},400);}
   return reply({report:buildResearch(parsed)});
 }catch{return reply({error:"Research service unavailable."},503);}
}
