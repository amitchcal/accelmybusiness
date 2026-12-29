import {reply,sameOrigin} from "../workspaces/http";
import {parseBrainCommand,type Answers,type BrainState,type BrainMutation,type Evidence,type StressReport,type BrainCommand} from "./model";
export type BrainSession={kind:"ready";list(w:string):Promise<BrainState|null>;submit(w:string,x:Answers):Promise<BrainMutation|null>;review(w:string,id:string,operation:"publish"|"reject",hash:string):Promise<BrainMutation|null>;search(w:string,q:string):Promise<Evidence[]|null>;stress(w:string):Promise<StressReport|null>}|{kind:"unauthenticated"|"unconfigured"};
export async function brainRequest(req:Request,s:BrainSession,w:string){
 if(s.kind==="unconfigured")return reply({error:"Workspace service is not configured."},503);
 if(s.kind!=="ready")return reply({error:"Sign in required."},401);
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(w))return reply({error:"Business Brain not found."},404);
 try{
   if(req.method==="GET"){const r=await s.list(w);return r?reply(r):reply({error:"Business Brain not found."},404);}
   if(req.method!=="POST")return reply({error:"Method not allowed."},405);
   if(!sameOrigin(req))return reply({error:"Invalid request origin."},403);
   if(!req.headers.get("content-type")?.startsWith("application/json"))return reply({error:"Expected JSON."},415);
   let c:BrainCommand;
   try{const body=await req.text();if(body.length>140000)return reply({error:"Interview is too large."},413);c=parseBrainCommand(JSON.parse(body));}
   catch(e){return reply({error:e instanceof SyntaxError?"Invalid JSON.":e instanceof Error?e.message:"Invalid request."},400);}
   if(c.operation==="search"){const evidence=await s.search(w,c.query);return evidence?reply({evidence,mode:"local_lexical",gap:evidence.length===0}):reply({error:"Business Brain not found."},404);}
   if(c.operation==="stress"){const report=await s.stress(w);return report?reply({report,mode:"deterministic"}):reply({error:"Business Brain not found."},404);}
   const result=c.operation==="submit"?await s.submit(w,c.answers):await s.review(w,c.releaseId,c.operation,c.expectedHash);
   if(!result)return reply({error:"Business Brain not found."},404);
   if(result.outcome==="conflict")return reply({error:"Pending version exists or review is stale. Refresh and review the current version."},409);
   return reply({release:result.release},c.operation==="submit"?201:200);
 }catch{return reply({error:"Business Brain service unavailable."},503);}
}
