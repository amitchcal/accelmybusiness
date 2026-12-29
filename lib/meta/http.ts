import {reply,sameOrigin} from "../workspaces/http";
import {uuid} from "../privacy/model";
import {parseCommand,type Input,type Mutation,type State,type Submit,type Gate} from "./model";
export type Session={kind:"ready";list(w:string):Promise<State|null>;create(w:string,x:Input):Promise<Mutation|null>;submit(w:string,id:string,h:string):Promise<Submit|null>;gate(w:string,id:string,h:string):Promise<Gate|null>}|{kind:"unauthenticated"|"unconfigured"};
export async function metaRequest(req:Request,s:Session,w:string){
 if(s.kind==="unconfigured")return reply({error:"Workspace service is not configured."},503);
 if(s.kind!=="ready")return reply({error:"Sign in required."},401);
 if(!uuid.test(w))return reply({error:"Meta workspace not found."},404);
 try{
 if(req.method==="GET"){const r=await s.list(w);return r?reply({...r,launchAllowed:false}):reply({error:"Meta workspace not found."},404);}
 if(req.method!=="POST")return reply({error:"Method not allowed."},405);
 if(!sameOrigin(req))return reply({error:"Invalid request origin."},403);
 if(!req.headers.get("content-type")?.startsWith("application/json"))return reply({error:"Expected JSON."},415);
 let c;try{const raw=await req.text();if(raw.length>16000)return reply({error:"Request too large."},413);c=parseCommand(JSON.parse(raw));}catch(e){return reply({error:e instanceof SyntaxError?"Invalid JSON.":e instanceof Error?e.message:"Invalid request."},400);}
 const r=c.operation==="create"?await s.create(w,c.input):c.operation==="submit"?await s.submit(w,c.id,c.expectedHash):await s.gate(w,c.id,c.expectedHash);
 if(!r)return reply({error:"Meta workspace or plan not found."},404);
 if(r.outcome==="conflict")return reply({error:"Exact version or request conflict."},409);
 if(r.outcome==="economics_blocked")return reply({error:"Economics do not support a positive event cost ceiling."},422);
 if(r.outcome==="blocked")return reply({...r,error:"No matching approved human-review record.",launchAllowed:false},422);
 return reply({...r,launchAllowed:false,externalInference:false},c.operation==="create"?201:200);
 }catch{return reply({error:"Meta planning service unavailable."},503);}
}
