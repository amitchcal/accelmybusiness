import {reply,sameOrigin} from "../workspaces/http";
import {uuid} from "../privacy/model";
import {parseCommand,type Input,type Mutation,type State} from "./model";
export type Session={kind:"ready";list(w:string):Promise<State|null>;create(w:string,x:Input):Promise<Mutation|null>;review(w:string,id:string,h:string,decision:"approve"|"reject",checked:true):Promise<Mutation|null>;schedule(w:string,id:string,h:string,date:string):Promise<Mutation|null>}|{kind:"unconfigured"|"unauthenticated"};
export async function contentRequest(req:Request,s:Session,w:string){
 if(s.kind==="unconfigured")return reply({error:"Workspace service is not configured."},503);
 if(s.kind!=="ready")return reply({error:"Sign in required."},401);
 if(!uuid.test(w))return reply({error:"Content workspace not found."},404);
 try{
   if(req.method==="GET"){const r=await s.list(w);return r?reply({...r,outboundAllowed:false,externalInference:false}):reply({error:"Content workspace not found."},404);}
   if(req.method!=="POST")return reply({error:"Method not allowed."},405);
   if(!sameOrigin(req))return reply({error:"Invalid request origin."},403);
   if(!req.headers.get("content-type")?.startsWith("application/json"))return reply({error:"Expected JSON."},415);
   let c;try{const raw=await req.text();if(Buffer.byteLength(raw)>64000)return reply({error:"Request too large."},413);c=parseCommand(JSON.parse(raw));}catch(e){return reply({error:e instanceof Error?e.message:"Invalid command."},400);}
   const r=c.operation==="generate"?await s.create(w,c.input):c.operation==="schedule"?await s.schedule(w,c.id,c.expectedHash,c.startDate):await s.review(w,c.id,c.expectedHash,c.operation,c.checked);
   if(!r)return reply({error:"Content workspace or package not found."},404);
   if(r.outcome==="invalid")return reply({error:"Input or wording conflicts with content rules, may contain private data, or schedule date is invalid."},400);
   if(r.outcome==="conflict")return reply({error:"Brand release, package, or request changed. Reload and create a new draft."},409);
   if(r.outcome==="blocked")return reply({error:"Resolve evidence gaps and obtain approval of the exact package before planning dates."},422);
   return reply({...r,outboundAllowed:false,externalInference:false},c.operation==="generate"?201:200);
 }catch{return reply({error:"Content factory unavailable."},503);}
}
